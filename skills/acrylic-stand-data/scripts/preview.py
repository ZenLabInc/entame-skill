"""仕上がりの予想図(preview.png)。入稿データ(layout.json・front.png・white.png)から、
机の上で台座に差したアクリルスタンドを、少し斜め上から見た絵を描く。Pillow と numpy だけ。

- 板と台座と机を同じ 3D のカメラで描く(横に 28〜34°、上から 16°。角度・机の種類(木目 3 種か布)・光の向きは絵ごとに変わる。--yaw で指定もできる)
- 板の絵のない所(カットの余白)は透明:後ろの机や壁が、縁に近いほど大きくゆがんで(屈折)透けて見える
- 厚み 3mm の側面の帯と、その外側の縁の光、斜めの光の筋 2 本、カットの縁の光
- 台座には溝(差し込み口)があり、ツメが溝に刺さって手前の台座ごしにうっすら見える。台座の下・板の底・机に落ちる板の影

使い方: python3 preview.py 出力フォルダ [preview.png] [--yaw 30] [--pitch 16]
"""
import json, math, os, sys, zlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def _mask_from_mm(loops_outer, loops_holes, off, px, W, H):
    im = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(im)
    for l in loops_outer:
        dr.polygon([((x - off[0]) * px, (y - off[1]) * px) for x, y in l], fill=255)
    for l in loops_holes:
        dr.polygon([((x - off[0]) * px, (y - off[1]) * px) for x, y in l], fill=0)
    return im


class Cam:
    def __init__(self, yaw, pitch, dist):
        self.cy, self.sy = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        self.cp, self.sp = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
        self.dist = dist; self.k = 1.0; self.ox = 0.0; self.oy = 0.0

    def raw(self, P):
        P = np.atleast_2d(np.asarray(P, np.float64))
        X, Y, Z = P[:, 0], P[:, 1], P[:, 2]
        x1 = self.cy * X + self.sy * Z; z1 = -self.sy * X + self.cy * Z
        y2 = self.cp * Y - self.sp * z1; z2 = self.sp * Y + self.cp * z1
        f = self.dist / (self.dist - z2)
        return np.stack([x1 * f, -y2 * f], 1)

    def __call__(self, P):
        q = self.raw(P)
        return np.stack([q[:, 0] * self.k + self.ox, q[:, 1] * self.k + self.oy], 1)


def _homography(src, dst):
    A = []; b = []
    for (x, y), (u, v) in zip(dst, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); b.append(v)
    return np.linalg.solve(np.array(A, np.float64), np.array(b, np.float64)).tolist()


def _warp(img, quad_dst, size):
    w, h = img.size
    co = _homography([(0, 0), (w, 0), (w, h), (0, h)], [tuple(p) for p in quad_dst])
    return img.transform(size, Image.PERSPECTIVE, co, Image.BICUBIC)


def _clip_front(pts, zf):
    """台座の輪郭(x, z の並び)のうち、z >= zf(手前)の部分の多角形"""
    out = []
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        ina, inb = a[1] >= zf, b[1] >= zf
        if ina:
            out.append(a)
        if ina != inb:
            t = (zf - a[1]) / (b[1] - a[1])
            out.append((a[0] + t * (b[0] - a[0]), zf))
    return out


def _smooth_noise(h, w, cell, rng):
    small = rng.random((h // cell + 3, w // cell + 3)).astype(np.float32)
    im = Image.fromarray((small * 255).astype(np.uint8)).resize((w + 3 * cell, h + 3 * cell), Image.BICUBIC)
    return np.asarray(im).astype(np.float32)[:h, :w] / 255


def _desk_texture(kind, rng, W=2400, H=1600):
    """机の天板(木目)か布の模様。kind: oak / ash / walnut / linen"""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if kind == 'linen':
        base = np.array([236, 231, 222], np.float32)
        n = _smooth_noise(H, W, 6, rng) * 0.5 + _smooth_noise(H, W, 40, rng) * 0.5
        weave = (np.sin(xx * 1.9) * np.sin(yy * 1.9)) * 0.5 + 0.5
        v = 0.93 + 0.05 * n + 0.025 * weave
        return np.clip(base * v[..., None], 0, 255).astype(np.uint8)
    cols = {'oak': ((214, 182, 140), (190, 152, 108)), 'ash': ((226, 214, 196), (204, 188, 166)),
            'walnut': ((176, 136, 100), (146, 106, 74))}[kind]
    c1, c2 = np.array(cols[0], np.float32), np.array(cols[1], np.float32)
    # 木目:板ごとに少しずつ流れる細い線(うねりは小さく)
    warp = _smooth_noise(H, W, 300, rng) * 2.2 + _smooth_noise(H, W, 60, rng) * 0.35 + xx / W * 0.8
    period = 11.0
    g = 0.5 + 0.5 * np.sin((yy / period + warp) * 2 * np.pi)
    g = g ** 4
    fine = _smooth_noise(H, W, 2, rng)
    streak = _smooth_noise(H, W // 8, 4, rng)
    streak = np.asarray(Image.fromarray((streak * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
    t = np.clip(g * 0.40 + fine * 0.10 + streak * 0.20, 0, 1)
    tex = c1 * (1 - t[..., None]) + c2 * t[..., None]
    plank = 260
    seam = (np.abs((yy % plank) - plank / 2) > plank / 2 - 1.5)
    tex[seam] *= 0.82
    return np.clip(tex, 0, 255).astype(np.uint8)


def _scene(size, cam, seed):
    """壁(やわらかい窓の光)と、机の天板(木目か布)。絵ごとに天板の種類と光の向きを変える"""
    rng = np.random.default_rng(seed)
    kind = ['oak', 'ash', 'linen', 'walnut'][seed % 4]
    light_left = (seed // 4) % 2 == 0
    g = np.linspace(0, 1, size)[:, None, None]
    wall = np.array([247, 245, 241]) * (1 - g) + np.array([228, 226, 222]) * g
    wall = np.repeat(wall, size, 1)
    xx = np.linspace(0, 1, size)[None, :]
    lx = 0.15 if light_left else 0.85
    glow = np.exp(-((xx - lx) / 0.45) ** 2) * 10
    wall = wall + glow[..., None]
    img = Image.fromarray(np.clip(wall, 0, 255).astype(np.uint8)).convert('RGBA')
    tex = Image.fromarray(_desk_texture(kind, rng)).convert('RGBA')
    X0, X1, Zb, Zf = -420, 420, -300, 420
    quad = cam([[X0, 0, Zb], [X1, 0, Zb], [X1, 0, Zf], [X0, 0, Zf]])
    desk = _warp(tex, quad, (size, size))
    # 天板にも光の向き(奥ほど少し暗く)
    da = np.asarray(desk).astype(np.float32)
    shade = (0.9 + 0.1 * (np.linspace(0, 1, size)[:, None])) * (1 + 0.06 * (np.exp(-((xx - lx) / 0.5) ** 2)))
    da[..., :3] *= shade[..., None]
    img.alpha_composite(Image.fromarray(np.clip(da, 0, 255).astype(np.uint8)))
    edge = cam([[X0, 0, Zb], [X1, 0, Zb]])
    ImageDraw.Draw(img).line([tuple(p) for p in edge.tolist()], fill=(120, 100, 80, 120), width=2)
    return img, light_left, kind


def render(folder, out_path, size=1600, yaw=None, pitch=16):
    d = json.load(open(os.path.join(folder, 'layout.json')))
    px = d['px_per_mm']; W, H = d['canvas_wh']; off = d['img_off']
    seed = zlib.crc32(json.dumps(d['fig_outer'][0][:20]).encode())
    if yaw is None:
        yaw = [-32, 28, -28, 34][seed % 4]                       # 絵ごとに角度を変える(側面が見える 28〜34°)
    front = Image.open(os.path.join(folder, 'front.png')).convert('RGBA')
    white = Image.open(os.path.join(folder, 'white.png')).split()[3]
    cut = _mask_from_mm(d['fig_outer'], d['fig_holes'], off, px, W, H)
    tab_x0, tab_bot, tab_w, tab_h = d['tab']
    bb = cut.getbbox()
    t = d['thickness']; bt = t                                  # 台座の厚み = 板の厚み
    sink = min(tab_h, bt - 0.3)                                 # ツメが溝に入る深さ(台座の底は抜けない)
    bb = (bb[0], bb[1], bb[2], int(round(bb[3] - (tab_h - sink) * px)))
    front, white, cut = front.crop(bb), white.crop(bb), cut.crop(bb)
    s = 1200 / cut.size[1]
    fw, fh = max(1, int(cut.size[0] * s)), 1200
    front = front.resize((fw, fh), Image.LANCZOS); white = white.resize((fw, fh), Image.LANCZOS)
    cut = cut.resize((fw, fh), Image.LANCZOS)
    mm = 1 / (px * s)
    bw, bd = d['base_wd']
    tcx = ((tab_x0 + tab_w / 2 - off[0]) * px - bb[0]) * s * mm
    sc = np.array(d['slot']).mean(0); bc = np.array(d['base']).mean(0)
    slot_dz = -(sc[1] - bc[1])
    sw, sh_ = d['slot_wh']
    # 板の下端(ツメの先)が溝の底。ツメの付け根が台座の上面にそろう
    tip_y = bt - sink

    def fig_pt(u, v, z):
        return [u * mm - tcx, tip_y + (fh - v) * mm, z + slot_dz]

    cam = Cam(yaw, pitch, dist=650)
    corners = [fig_pt(0, 0, t / 2), fig_pt(fw, 0, t / 2), fig_pt(0, fh, t / 2), fig_pt(fw, fh, t / 2),
               [-bw / 2, 0, bd / 2], [bw / 2, 0, bd / 2], [-bw / 2, 0, -bd / 2], [bw / 2, 0, -bd / 2]]
    q = cam.raw(corners)
    span = max(q[:, 0].max() - q[:, 0].min(), q[:, 1].max() - q[:, 1].min())
    cam.k = size * 0.78 / span
    cam.ox = size / 2 - (q[:, 0].max() + q[:, 0].min()) / 2 * cam.k
    cam.oy = size * 0.49 - (q[:, 1].max() + q[:, 1].min()) / 2 * cam.k

    img, light_left, desk_kind = _scene(size, cam, seed)
    sdx = 1 if light_left else -1                               # 影は光と反対へ
    base = np.array(d['base']) - bc
    ring_xz = [(x, -z) for x, z in base]
    ring = lambda y, k=1.0, pts=None: [[x * k, y, z * k] for x, z in (pts or ring_xz)]
    P = lambda pts3: [tuple(p) for p in cam(pts3).tolist()]

    # ---- 机の上の影(台座の下):広くやわらかい影+接地の濃い影
    sh = Image.new('L', (size, size), 0); ds = ImageDraw.Draw(sh)
    ds.polygon(P([[x * 1.1 + 7 * sdx, 0, z * 1.12 - 4] for x, z in ring_xz]), fill=165)
    sh = sh.filter(ImageFilter.GaussianBlur(size * 0.02))
    sh2 = Image.new('L', (size, size), 0)
    ImageDraw.Draw(sh2).polygon(P(ring(0, 1.015)), fill=190)
    sh2 = sh2.filter(ImageFilter.GaussianBlur(size * 0.003))
    # 板の影が机に落ちる(光と反対の奥へ、長くうすく)
    plate_w = fw * mm
    sh3 = Image.new('L', (size, size), 0)
    ImageDraw.Draw(sh3).polygon(P([[-plate_w * 0.45, 0, -bd * 0.3], [plate_w * 0.45, 0, -bd * 0.3],
                                   [plate_w * 0.45 + 40 * sdx, 0, -bd * 0.3 - fh * mm * 0.55], [-plate_w * 0.45 + 40 * sdx, 0, -bd * 0.3 - fh * mm * 0.55]]), fill=95)
    sh3 = sh3.filter(ImageFilter.GaussianBlur(size * 0.022))
    img.paste(Image.new('RGBA', (size, size), (15, 23, 42, 255)), (0, 0), sh3)
    dark = Image.new('RGBA', (size, size), (15, 23, 42, 255))
    img.paste(dark, (0, 0), sh); img.paste(dark, (0, 0), sh2)

    def draw_base_side(pts, alpha=255):
        lay = Image.new('RGBA', (size, size), (0, 0, 0, 0)); dl = ImageDraw.Draw(lay)
        n = 16
        for k in range(n + 1):
            y = bt * k / n
            sh_ = 0.80 + 0.12 * k / n
            dl.polygon(P(ring(y, pts=pts)), fill=(int(205 * sh_), int(222 * sh_), int(234 * sh_), alpha))
        return lay

    # ---- 台座:側面 → 上面 → 溝
    img.alpha_composite(draw_base_side(None))
    top = Image.new('RGBA', (size, size), (0, 0, 0, 0)); dt = ImageDraw.Draw(top)
    dt.polygon(P(ring(bt)), fill=(240, 245, 250, 255))
    tp = P(ring(bt)); dt.line(tp + tp[:1], fill=(255, 255, 255, 255), width=3)
    img.alpha_composite(top)
    zf, zb = slot_dz + sh_ / 2, slot_dz - sh_ / 2
    groove = [[-sw / 2, bt + 0.01, zf], [sw / 2, bt + 0.01, zf], [sw / 2, bt + 0.01, zb], [-sw / 2, bt + 0.01, zb]]
    ImageDraw.Draw(img).polygon(P(groove), fill=(120, 136, 156, 255))
    # 溝の奥の壁(暗い)
    wall = [[-sw / 2, bt, zb], [sw / 2, bt, zb], [sw / 2, bt - 1.2, zb], [-sw / 2, bt - 1.2, zb]]
    ImageDraw.Draw(img).polygon(P(wall), fill=(95, 110, 130, 255))
    # 板の付け根の影(台座の上面に、板の後ろへのびるやわらかい影)
    ao = Image.new('L', (size, size), 0)
    ImageDraw.Draw(ao).polygon(P([[-fw * mm * 0.42, bt, zb - 1], [fw * mm * 0.42, bt, zb - 1],
                                  [fw * mm * 0.30, bt, zb - bd * 0.35], [-fw * mm * 0.30, bt, zb - bd * 0.35]]), fill=60)
    ao = ao.filter(ImageFilter.GaussianBlur(size * 0.01))
    img.paste(dark, (0, 0), ao)

    # ---- 板
    cm = np.asarray(cut).astype(np.float32) / 255
    wm = np.asarray(white).astype(np.float32) / 255
    fa = np.asarray(front).astype(np.float32)
    a_art = fa[..., 3:4] / 255
    rgb = fa[..., :3] * a_art + 255 * wm[..., None] * (1 - a_art)
    opaque = np.maximum(wm, a_art[..., 0])                       # 白か絵がある所は不透明
    quad = lambda z: cam([fig_pt(0, 0, z), fig_pt(fw, 0, z), fig_pt(fw, fh, z), fig_pt(0, fh, z)])
    cutL = cut.point(lambda v: 255 if v > 127 else 0)
    # 側面(厚み):裏から表へ重ね、あとで半透明でのせる
    side = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    steps = 12
    for k in range(steps + 1):
        z = -t / 2 + t * k / steps
        m = _warp(cutL, quad(z), (size, size))
        lum = 0.86 + 0.14 * k / steps
        side.paste(Image.new('RGBA', (size, size), (int(190 * lum), int(222 * lum), int(236 * lum), 255)), (0, 0), m)
    sa = np.asarray(side).astype(np.float32)
    behind = np.asarray(img).astype(np.float32)
    # 側面の帯(表の面からはみ出す所)は、ガラスの縁のように濃く、外側の縁に明るい光の線
    frontm0 = np.asarray(_warp(cutL, quad(t / 2), (size, size))).astype(np.float32) / 255
    sidem = np.clip(sa[..., 3] / 255 - frontm0, 0, 1)
    al = (sa[..., 3:4] / 255) * 0.45 + sidem[..., None] * 0.45
    comp = behind[..., :3] * (1 - al) + sa[..., :3] * al
    um = Image.fromarray(sa[..., 3].astype(np.uint8))
    uedge = np.clip(sa[..., 3] / 255 - np.asarray(um.filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255, 0, 1) * sidem.clip(0, 1) ** 0.3
    comp = comp * (1 - uedge[..., None] * 0.85) + 255 * uedge[..., None] * 0.85
    # 裏の面の輪郭(透明な板ごしに薄く見える)
    backm = np.asarray(_warp(cutL, quad(-t / 2), (size, size))).astype(np.float32) / 255
    backrim = np.clip(backm - np.asarray(Image.fromarray((backm * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255, 0, 1)
    comp = comp * (1 - backrim[..., None] * 0.35) + 255 * backrim[..., None] * 0.35
    # 表の面:透明な所は、後ろ(壁・台座・側面)を少しずらして(屈折)薄く色をのせる
    fq = quad(t / 2)
    fmask = np.asarray(_warp(cutL, fq, (size, size))).astype(np.float32) / 255
    op = np.asarray(_warp(Image.fromarray((opaque * 255).astype(np.uint8)), fq, (size, size))).astype(np.float32) / 255
    face = np.asarray(_warp(Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)), fq, (size, size))).astype(np.float32)
    # 屈折:板の縁に近いほど大きく、後ろをゆがめて透かす(縁の内側へ引き込む)
    bl = np.asarray(Image.fromarray((fmask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
    gy, gx = np.gradient(bl)
    yy0, xx0 = np.mgrid[0:size, 0:size]
    sy = np.clip(yy0 - gy * 260 + 3, 0, size - 1).astype(np.int32)
    sx = np.clip(xx0 - gx * 260 + 4, 0, size - 1).astype(np.int32)
    shift = comp[sy, sx]
    clear = shift * 0.84 + np.array([236, 246, 252]) * 0.16
    plate = clear * (1 - op[..., None]) + face * op[..., None]
    comp = comp * (1 - fmask[..., None]) + plate * fmask[..., None]
    # 光の筋(斜め 2 本)とカットの縁の光
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    x0, y0 = fq[:, 0].min(), fq[:, 1].min(); x1, y1 = fq[:, 0].max(), fq[:, 1].max()
    band = ((xx - x0) * 1.1 + (yy - y0)) / ((x1 - x0) * 1.1 + (y1 - y0))
    gl = np.exp(-((band - 0.30) / 0.05) ** 2) * 0.38 + np.exp(-((band - 0.40) / 0.016) ** 2) * 0.30
    gl += np.exp(-((band - 0.74) / 0.025) ** 2) * 0.14
    gl *= 1 - op * 0.45                                         # 絵の上では少し弱く
    er = np.asarray(Image.fromarray((fmask * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))).astype(np.float32) / 255
    rim = np.clip(fmask - er, 0, 1)
    light = np.clip(gl * fmask + rim * 0.8, 0, 1)
    comp = comp * (1 - light[..., None]) + 255 * light[..., None]
    img = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8)).convert('RGBA')

    # ---- 溝より手前の台座を描き直して、ツメを隠す(台座もアクリルなので、少し透ける)
    front_pts = _clip_front(ring_xz, zf)
    if len(front_pts) >= 3:
        img.alpha_composite(draw_base_side(front_pts, 215))
        tf = Image.new('RGBA', (size, size), (0, 0, 0, 0)); dtf = ImageDraw.Draw(tf)
        dtf.polygon(P(ring(bt, pts=front_pts)), fill=(240, 245, 250, 200))
        img.alpha_composite(tf)
        # 手前の縁の光
        ImageDraw.Draw(img).line(P([[x, bt, z] for x, z in front_pts if z > zf + 0.5]), fill=(255, 255, 255, 255), width=3)
        # 板の底が台座に接する所の影(板の底の幅いっぱい、手前へやわらかく)
        cmv = np.asarray(cut) > 127
        row = int(round(fh - sink / mm)) - 2
        xs_ = np.nonzero(cmv[max(0, row)])[0]
        if len(xs_):
            xl, xr = xs_.min() * mm - tcx, xs_.max() * mm - tcx
            cs = Image.new('L', (size, size), 0)
            ImageDraw.Draw(cs).polygon(P([[xl, bt + 0.02, zf - 0.2], [xr, bt + 0.02, zf - 0.2], [xr, bt + 0.02, zf + 2.2], [xl, bt + 0.02, zf + 2.2]]), fill=120)
            cs = cs.filter(ImageFilter.GaussianBlur(size * 0.004))
            img.paste(Image.new('RGBA', (size, size), (15, 23, 42, 255)), (0, 0), cs)
        # 溝の口(ツメが刺さる所)を濃い線で
        ImageDraw.Draw(img).line(P([[-sw / 2 - 0.4, bt + 0.02, zf], [sw / 2 + 0.4, bt + 0.02, zf]]), fill=(70, 82, 100, 255), width=4)
    img.convert('RGB').save(out_path)
    return out_path


if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument('folder'); ap.add_argument('out', nargs='?')
    ap.add_argument('--yaw', type=float, default=None); ap.add_argument('--pitch', type=float, default=16)
    a = ap.parse_args()
    render(a.folder, a.out or os.path.join(a.folder, 'preview.png'), yaw=a.yaw, pitch=a.pitch)
