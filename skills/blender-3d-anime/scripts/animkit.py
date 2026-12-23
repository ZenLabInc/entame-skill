"""animkit — Blender で短い 3D アニメを作るための小さな道具箱(blender-3d-anime スキル用)。

場面のスクリプト(scene.py)の先頭で読み込んで使う:

    import sys, os; sys.path.insert(0, os.environ["ANIMKIT_DIR"])
    from animkit import *
    setup(seconds=8, fps=24, size=(1920, 1080), sky="#ede9fe")
    ground("#c4b4fc")
    body = ball("body", (0, 0, 1), r=1, color="#a78bfa")
    key(body, "location", {1: (0, 0, 1), 48: (0, 0, 3), 96: (0, 0, 1)})
    camera(loc=(8, -8, 5), look=(0, 0, 1))
    sun()

動かし方:render.py が Blender を背景モードで呼ぶ(scene.py 単体では動かさない)。
Blender 4.2〜5.x で確かめた。
"""
import math
import bpy

FPS = 24


# ---------- 場面 ----------

def hexcol(h, a=1.0):
    """'#rrggbb' → Blender の色(リニア)"""
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


def setup(seconds=8, fps=24, size=(1920, 1080), sky="#dbeafe", sky_strength=1.0):
    """空の場面にして、長さ・大きさ・空の色・レンダラ(EEVEE)を決める"""
    global FPS
    FPS = fps
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = fps
    sc.frame_start, sc.frame_end = 1, int(seconds * fps)
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    try:
        sc.view_settings.view_transform = "Standard"   # 色がくすまないように
    except TypeError:
        pass
    w = bpy.data.worlds.new("World")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = hexcol(sky)
    bg.inputs[1].default_value = sky_strength
    return sc


def sec(t):
    """秒 → フレーム番号(1 から)"""
    return int(round(t * FPS)) + 1


# ---------- 材質 ----------

_mats = {}


def mat(color, rough=0.5, metal=0.0, glow=0.0):
    """色の材質。glow>0 で自分で光る"""
    k = (color, rough, metal, glow)
    if k in _mats:
        return _mats[k]
    m = bpy.data.materials.new(f"m{len(_mats)}")
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = hexcol(color)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if glow:
        p.inputs["Emission Color"].default_value = hexcol(color)
        p.inputs["Emission Strength"].default_value = glow
    _mats[k] = m
    return m


def paint(obj, color, **kw):
    obj.data.materials.clear()
    obj.data.materials.append(mat(color, **kw))
    return obj


# ---------- 形 ----------

def _done(obj, name, color, parent, smooth, **kw):
    obj.name = name
    if color:
        paint(obj, color, **kw)
    if smooth and obj.type == "MESH":
        for poly in obj.data.polygons:
            poly.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def ball(name, loc, r=1.0, color=None, parent=None, scale=(1, 1, 1), **kw):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=48, ring_count=24)
    o = bpy.context.object
    o.scale = scale
    return _done(o, name, color, parent, True, **kw)


def box(name, loc, size=(1, 1, 1), color=None, parent=None, bevel=0.0, **kw):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = size
    if bevel:
        bpy.ops.object.transform_apply(scale=True)
        b = o.modifiers.new("bevel", "BEVEL")
        b.width, b.segments = bevel, 4
    return _done(o, name, color, parent, bool(bevel), **kw)


def tube(name, loc, r=0.5, depth=1.0, color=None, parent=None, rot=(0, 0, 0), **kw):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=48)
    return _done(bpy.context.object, name, color, parent, True, **kw)


def cone(name, loc, r=0.5, depth=1.0, color=None, parent=None, rot=(0, 0, 0), **kw):
    bpy.ops.mesh.primitive_cone_add(radius1=r, depth=depth, location=loc, rotation=rot, vertices=48)
    return _done(bpy.context.object, name, color, parent, True, **kw)


def ring(name, loc, r=1.0, thick=0.15, color=None, parent=None, rot=(0, 0, 0), **kw):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, location=loc, rotation=rot)
    return _done(bpy.context.object, name, color, parent, True, **kw)


def star(name, loc, r=0.6, color="#fde047", parent=None, depth=0.25, **kw):
    """5 つの角の星(立体)"""
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.45
        pts.append(bm.verts.new((rr * math.cos(a), 0, rr * math.sin(a))))
    f = bm.faces.new(pts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return _done(o, name, color, parent, False, **kw)


def ground(color="#c4b4fc", size=400, z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, z))
    return _done(bpy.context.object, "ground", color, None, False, rough=0.9)


def text3d(name, body, loc, size=1.0, color="#0f172a", depth=0.1, rot=(math.radians(90), 0, 0), font=None, **kw):
    """立体の文字。日本語を出すときは font に日本語の字体のファイル(.ttf/.otf/.ttc)を渡す"""
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.data.body = body
    o.data.size = size
    o.data.extrude = depth
    o.data.align_x = "CENTER"
    if font:
        o.data.font = bpy.data.fonts.load(font)
    return _done(o, name, color, None, False, **kw)


def empty(name, loc=(0, 0, 0), parent=None):
    """見えない親(まとめて動かすための取っ手)"""
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = loc
    if parent:
        o.parent = parent
    return o


# ---------- 動き ----------

def key(obj, prop, frames, ease="BEZIER"):
    """frames = {フレーム: 値}。prop は "location" "rotation_euler" "scale" など。
    ease は "BEZIER"(なめらか)/"LINEAR"(一定)/"BOUNCE"・"ELASTIC"・"BACK"(弾む)"""
    for f, v in sorted(frames.items()):
        setattr(obj, prop, v)
        obj.keyframe_insert(data_path=prop, frame=f)
    ad = obj.animation_data
    if ad and ad.action:
        for fc in _fcurves(ad.action):
            if fc.data_path != prop:
                continue
            for kp in fc.keyframe_points:
                if ease in ("BOUNCE", "ELASTIC", "BACK"):
                    kp.interpolation = ease
                    kp.easing = "EASE_OUT"
                else:
                    kp.interpolation = ease
    return obj


def _fcurves(action):
    """Blender 4.4 以降(レイヤーつきの action)と前の両方で F カーブを返す"""
    if hasattr(action, "fcurves") and len(action.fcurves):
        return list(action.fcurves)
    out = []
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            for bag in getattr(strip, "channelbags", []):
                out.extend(bag.fcurves)
    return out


def spin(obj, turns=1.0, start=1, end=None, axis=2):
    """start〜end の間に turns 回まわす(一定の速さ)"""
    end = end or bpy.context.scene.frame_end
    r0 = list(obj.rotation_euler)
    r1 = list(r0)
    r1[axis] += turns * 2 * math.pi
    return key(obj, "rotation_euler", {start: tuple(r0), end: tuple(r1)}, ease="LINEAR")


def hop(obj, times=3, height=1.0, start=1, end=None, squash=True):
    """その場で times 回はねる(着地でつぶれる)"""
    end = end or bpy.context.scene.frame_end
    x, y, z = obj.location
    sx, sy, sz = obj.scale
    step = (end - start) / times
    loc, scl = {}, {}
    for i in range(times):
        f0 = int(start + i * step)
        loc[f0] = (x, y, z)
        loc[int(f0 + step / 2)] = (x, y, z + height)
        if squash:
            scl[f0] = (sx * 1.15, sy * 1.15, sz * 0.8)
            scl[int(f0 + step * 0.15)] = (sx * 0.92, sy * 0.92, sz * 1.12)
            scl[int(f0 + step * 0.5)] = (sx, sy, sz)
    loc[end] = (x, y, z)
    key(obj, "location", loc)
    if squash:
        scl[end] = (sx, sy, sz)
        key(obj, "scale", scl)
    return obj


def pop_in(obj, at=1, dur=0.5):
    """at フレームで 0 から弾んで出てくる"""
    s = tuple(obj.scale)
    key(obj, "scale", {max(1, at - 1): (0, 0, 0), at: (0.01, 0.01, 0.01)})
    key(obj, "scale", {at + int(dur * FPS): s}, ease="BACK")
    return obj


def path(obj, points, start=1, end=None, face=False):
    """points を順に通って動く(均等に割り振る)。face=True で進む向きを向く"""
    end = end or bpy.context.scene.frame_end
    n = len(points) - 1
    frames = {int(start + (end - start) * i / n): p for i, p in enumerate(points)}
    key(obj, "location", frames)
    if face:
        rots = {}
        for i, (f, p) in enumerate(sorted(frames.items())):
            q = points[min(i + 1, n)] if i < n else points[n]
            pp = points[i - 1] if i == n else p
            dx, dy = q[0] - pp[0], q[1] - pp[1]
            rots[f] = (0, 0, math.atan2(dy, dx) - math.pi / 2)
        key(obj, "rotation_euler", rots)
    return obj


# ---------- カメラと光 ----------

def camera(loc=(8, -8, 5), look=(0, 0, 1), lens=40, orbit=0.0, dof=False):
    """look を見つめるカメラ。orbit=0.25 なら全体の長さで 1/4 周まわり込む"""
    tgt = empty("cam_target", look)
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.object
    cam.data.lens = lens
    c = cam.constraints.new("TRACK_TO")
    c.target = tgt
    c.track_axis, c.up_axis = "TRACK_NEGATIVE_Z", "UP_Y"
    bpy.context.scene.camera = cam
    if orbit:
        rig = empty("cam_rig", look)
        cam.parent = rig
        cam.location = (loc[0] - look[0], loc[1] - look[1], loc[2] - look[2])
        spin(rig, turns=orbit)
    if dof:
        cam.data.dof.use_dof = True
        cam.data.dof.focus_object = tgt
        cam.data.dof.aperture_fstop = 2.8
    return cam


def sun(strength=3.0, angle=(50, 0, 30), color="#ffffff"):
    bpy.ops.object.light_add(type="SUN", rotation=tuple(math.radians(a) for a in angle))
    l = bpy.context.object
    l.data.energy = strength
    l.data.color = hexcol(color)[:3]
    return l


def lamp(loc, power=120, color="#ffffff", size=3.0):
    """やわらかい面の光(キャラの横や後ろから当てる)"""
    bpy.ops.object.light_add(type="AREA", location=loc)
    l = bpy.context.object
    l.data.energy = power
    l.data.color = hexcol(color)[:3]
    l.data.size = size
    c = l.constraints.new("TRACK_TO")
    c.target = bpy.data.objects.get("cam_target") or empty("light_target")
    c.track_axis, c.up_axis = "TRACK_NEGATIVE_Z", "UP_Y"
    return l
