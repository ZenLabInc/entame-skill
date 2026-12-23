"""本の予想図と、ページがめくれる動画。numpy だけの小さな 3D 描画(奥行きつきの三角形+紙の曲がり+やわらかい影)。
実物の写真ではない。本の寸法・ページの中身・綴じの向き・束の厚みは、入稿データと同じ数字を使う。"""
import math
import os
import shutil
import subprocess
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

LIGHT = np.array([-0.46, 0.50, 0.95])                 # 左奥の窓(x 右・y 奥・z 上)
LIGHT = LIGHT / np.linalg.norm(LIGHT)
G = {}


# ---------------------------------------------------------------- カメラと描画
class Cam:
    def __init__(self, target, dist, tilt, yaw, fov, size):
        """tilt=真上からの傾き(度)、yaw=机のまわりの回り込み(度)"""
        t, y = math.radians(tilt), math.radians(yaw)
        back = np.array([math.sin(y) * math.sin(t), -math.cos(y) * math.sin(t), math.cos(t)])
        self.eye = np.asarray(target, float) + back * dist
        self.f = -back
        r = np.cross(self.f, [0, 0, 1.0]) if t > 0.02 else np.array([math.cos(y), math.sin(y), 0])
        self.r = r / np.linalg.norm(r)
        self.u = np.cross(self.r, self.f)
        self.w, self.h = size
        self.k = self.h / 2 / math.tan(math.radians(fov) / 2)

    def project(self, p, jit=(0, 0)):
        q = p - self.eye
        z = q @ self.f
        return np.stack([self.w / 2 + self.k * (q @ self.r) / z + jit[0], self.h / 2 - self.k * (q @ self.u) / z + jit[1], z], -1)


def fit(points, tilt, yaw, fov, size, fh, fw):
    """本の角が画面の高さの fh・幅の fw に収まる、いちばん近いカメラの位置。"""
    target, dist = points.mean(0), 800.0
    for _ in range(14):
        q = Cam(target, dist, tilt, yaw, fov, size).project(points)
        x0, x1, y0, y1 = q[:, 0].min(), q[:, 0].max(), q[:, 1].min(), q[:, 1].max()
        dist *= max((y1 - y0) / (fh * size[1]), (x1 - x0) / (fw * size[0]))
        cam = Cam(target, dist, tilt, yaw, fov, size)
        mx, my = (x0 + x1) / 2 - size[0] / 2, (y0 + y1) / 2 - size[1] / 2
        ground = lambda v: v * np.array([1, 1, 0])
        target = target + ground(cam.r) * mx * dist / cam.k - ground(cam.u) * my * dist / cam.k
    return target, dist


def corners(x0, x1, H, t):
    return np.array([(x, y, z) for x in (x0, x1) for y in (-H / 2, H / 2) for z in (0, t)], float)


def desk_rays(cam, jit):
    xs, ys = np.meshgrid(np.arange(cam.w) + 0.5 - jit[0] - cam.w / 2, cam.h / 2 - (np.arange(cam.h) + 0.5 - jit[1]))
    d = cam.f[None, None] * cam.k + xs[..., None] * cam.r + ys[..., None] * cam.u
    t = -cam.eye[2] / np.minimum(d[..., 2], -1e-6)
    return cam.eye[0] + d[..., 0] * t, cam.eye[1] + d[..., 1] * t


def sample(tex, u, v):
    """u,v=0..1。双線形。"""
    h, w = tex.shape[:2]
    x = np.clip(u * w - 0.5, 0, w - 1.001).astype(np.float32)
    y = np.clip(v * h - 0.5, 0, h - 1.001).astype(np.float32)
    x0, y0 = x.astype(np.int32), y.astype(np.int32)
    fx, fy = (x - x0)[..., None].astype(np.float32), (y - y0)[..., None].astype(np.float32)
    x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
    return (tex[y0, x0] * (1 - fx) + tex[y0, x1] * fx) * (1 - fy) + (tex[y1, x0] * (1 - fx) + tex[y1, x1] * fx) * fy


def raster(cam, buf, verts, attrs, front, back, jit):
    """格子の面を描く。verts=(m,n,3)、attrs=(m,n,k) は画素ごとに補間する値(u,v,明るさ,受ける影の高さ…)。
    front/back(attr, 表か) は色を返す関数。buf=(色, 奥行き)。"""
    img, zb = buf
    m, n = verts.shape[:2]
    P = cam.project(verts.reshape(-1, 3), jit).reshape(m, n, 3)
    A = attrs / P[..., 2:3]
    inv = 1 / P[..., 2]
    H, W = zb.shape
    for i in range(m - 1):
        for j in range(n - 1):
            quad = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            q = [P[a] for a in quad]
            xs, ys = [a[0] for a in q], [a[1] for a in q]
            x0, x1 = max(0, int(min(xs))), min(W, int(max(xs)) + 2)
            y0, y1 = max(0, int(min(ys))), min(H, int(max(ys)) + 2)
            if x0 >= x1 or y0 >= y1:
                continue
            gx, gy = np.arange(x0, x1, dtype=np.float32)[None] + 0.5, np.arange(y0, y1, dtype=np.float32)[:, None] + 0.5
            for tri in ((0, 1, 2), (0, 2, 3)):
                a, b, c = (q[t] for t in tri)
                den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
                if abs(den) < 1e-9:
                    continue
                wa = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
                wb = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
                wc = 1 - wa - wb
                e = -1e-4
                ok = (wa >= e) & (wb >= e) & (wc >= e)
                if not ok.any():
                    continue
                ia, ib, ic = (quad[t] for t in tri)
                iz = wa * inv[ia] + wb * inv[ib] + wc * inv[ic]
                z = 1 / np.where(iz > 1e-9, iz, 1e-9)
                sub = zb[y0:y1, x0:x1]
                ok &= z < sub
                if not ok.any():
                    continue
                at = (wa[ok][:, None] * A[ia] + wb[ok][:, None] * A[ib] + wc[ok][:, None] * A[ic]) * z[ok][:, None]
                col = (front if den < 0 else back)(at)
                sub[ok] = z[ok]
                img[y0:y1, x0:x1][ok] = col


# ---------------------------------------------------------------- 紙の形
def ease(x):
    x = min(1.0, max(0.0, x))
    return x * x * x * (x * (6 * x - 15) + 10)


def rest_angle(s, W, spring):
    """開いた面の、のどから小口への傾き(rad)。のどで立ち上がり、なだらかに下がる。"""
    return spring * (1.05 * np.exp(-s / (W * 0.055)) + 0.16 * np.exp(-s / (W * 0.30)) - 0.045 * (s / W))


def leaf(W, H, t, spring, n=34, m=13, stiff=0.0, z0=0.0):
    """t=0 で左、1 で右に倒れる 1 枚。右綴じで、左の束から右の束へめくる形。返り値 頂点(m,n,3)と s(のどからの長さ)。"""
    s = W * (np.linspace(0, 1, n) ** 1.35)                          # のど側を細かく刻む(曲がりが急なため)
    ys = np.linspace(0, 1, m)                                    # 0=天 1=地
    verts = np.zeros((m, n, 3))
    r = rest_angle(s, W, spring)
    for i, y in enumerate(ys):
        tt = t - 0.055 * (1 - stiff) * (0.5 - y) * math.sin(math.pi * t) * 2        # 地の側の角が先に動く
        u = s / W
        bend = (1 - stiff) * math.sin(math.pi * tt) ** 0.8
        lead = 0.92 * math.cos(math.pi * min(1, tt * 1.12)) * bend                   # 始めは小口が先、終わりは遅れる
        phi = math.pi * ease(tt) + lead * (u ** 0.9 - 0.42)
        lo, hi = r, math.pi - r
        mixw = ease(tt * 6) * ease((1 - tt) * 6)
        phi = np.clip(phi, 0, math.pi)
        flat = lo + (hi - lo) * ease(tt)
        phi = flat * (1 - mixw) + phi * mixw
        mid = (phi[1:] + phi[:-1]) / 2
        ds = np.diff(s)
        x = np.concatenate([[0], np.cumsum(-np.cos(mid) * ds)])
        z = np.concatenate([[0], np.cumsum(np.sin(mid) * ds)])
        verts[i, :, 0], verts[i, :, 1], verts[i, :, 2] = x, H * (0.5 - y), z0 + np.maximum(z, 0)
    return verts, s


def normals(v):
    a = np.gradient(v, axis=1)
    b = np.gradient(v, axis=0)
    n = np.cross(a, b)
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)


# ---------------------------------------------------------------- 影
class Shade:
    """机や下のページに落ちる影。高さで 4 段に分け、高いほどぼかす。mm の平面の地図で持つ。"""
    K = 2.2                                                       # 1 マスの mm

    def __init__(self, x0, y0, x1, y1):
        self.o = (x0, y0)
        self.s = (int((x1 - x0) / self.K), int((y1 - y0) / self.K))
        self.h = [2.0, 12.0, 42.0, 110.0]
        self.maps = [Image.new("L", self.s, 0) for _ in self.h]

    def add(self, verts, base):
        from PIL import ImageDraw
        dr = [ImageDraw.Draw(m) for m in self.maps]
        z = np.maximum(verts[..., 2] - base, 0)
        px = (verts[..., 0] - LIGHT[0] / LIGHT[2] * z - self.o[0]) / self.K
        py = (verts[..., 1] - LIGHT[1] / LIGHT[2] * z - self.o[1]) / self.K
        m, n = px.shape
        for i in range(m - 1):
            for j in range(n - 1):
                zz = z[i:i + 2, j:j + 2].mean()
                if zz < 0.25:
                    continue
                poly = [(px[i, j], py[i, j]), (px[i, j + 1], py[i, j + 1]), (px[i + 1, j + 1], py[i + 1, j + 1]), (px[i + 1, j], py[i + 1, j])]
                f = float(np.interp(zz, self.h, range(len(self.h))))   # となり合う 2 段に分けて、段の境目を出さない
                lo = min(int(f), len(self.h) - 2)
                for lv, w in ((lo, 1 - (f - lo)), (lo + 1, f - lo)):
                    if w > 0.02:
                        dr[lv].polygon(poly, fill=int(255 * w))

    def bake(self, power=0.62):
        out = np.ones((self.s[1], self.s[0]), np.float32)
        for hz, m in zip(self.h, self.maps):
            a = np.asarray(m.filter(ImageFilter.GaussianBlur(max(0.9, hz * 0.17 / self.K)))).astype(np.float32) / 255
            out *= 1 - power * a / (1 + hz / 150)
        self.a = out[..., None]
        return self

    def at(self, x, y):
        return sample(self.a, (x - self.o[0]) / self.K / self.s[0], (y - self.o[1]) / self.K / self.s[1])[..., 0]


# ---------------------------------------------------------------- 場面
def to_tex(im, h):
    w = max(8, int(im.width * h / im.height))
    a = np.asarray(im.convert("RGB").resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    return (a ** 2.2).astype(np.float32)


PAPER = np.array([0.965, 0.950, 0.915], np.float32)               # 紙の地の色(少しだけ暖かい白)


def _smooth_noise(n, cells, rng):
    """端がつながる、なめらかな乱数の面。"""
    t = Image.fromarray((rng.random((cells, cells)) * 255).astype(np.uint8))
    w = Image.new("L", (cells * 3, cells * 3))
    for i in range(3):
        for j in range(3):
            w.paste(t, (i * cells, j * cells))
    return np.asarray(w.resize((n * 3, n * 3), Image.BICUBIC).crop((n, n, 2 * n, 2 * n))).astype(np.float32) / 255


CLOTH = 220.0                                                      # 布の絵 1 枚が受け持つ mm(端がつながる)


def cloth():
    """麻布の面。糸 1 本ごとの太さと濃さのむら・織り目の凹凸まで作る。"""
    n, pitch = 1760, 8                                              # 8px=1mm に糸 1 本
    rng = np.random.default_rng(11)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    k = n // pitch
    wob = (_smooth_noise(n, 30, rng) - 0.5) * 3.0
    u, v = (x + wob) / pitch, (y + wob.T) / pitch
    iu, iv = np.floor(u).astype(int) % k, np.floor(v).astype(int) % k
    fu, fv = u - np.floor(u) - 0.5, v - np.floor(v) - 0.5
    over = (iu + iv) % 2 == 0                                      # 平織り:たて糸とよこ糸が交互に上へ
    tone_u, tone_v = rng.normal(0, 1, k), rng.normal(0, 1, k)
    slub_u, slub_v = _smooth_noise(n, 44, rng), _smooth_noise(n, 44, rng).T
    wu, wv = 0.40 + 0.09 * slub_u, 0.40 + 0.09 * slub_v
    hu = np.clip(1 - (fu / wu) ** 2, 0, 1) ** 0.5 * (0.72 + 0.28 * np.cos(fv * math.pi))
    hv = np.clip(1 - (fv / wv) ** 2, 0, 1) ** 0.5 * (0.72 + 0.28 * np.cos(fu * math.pi))
    hgt = np.where(over, np.maximum(hu, hv * 0.62), np.maximum(hv, hu * 0.62))
    tone_ = np.where(over == (hu >= hv * 0.62), tone_u[iu], tone_v[iv])
    fib = rng.normal(0, 1, (n, n)).astype(np.float32)
    fib = (np.asarray(Image.fromarray(fib).resize((n, n))) + np.roll(fib, 1, 0) + np.roll(fib, 1, 1)) / 3
    lit = hgt + 0.35 * (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) + 0.35 * (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0))
    g = 0.60 + 0.40 * lit + 0.045 * tone_ + 0.035 * fib
    g *= 0.93 + 0.14 * _smooth_noise(n, 7, rng)
    base = np.array([0.375, 0.335, 0.285], np.float32)
    return (base * g[..., None]).astype(np.float32)


def window(x, y):
    """窓から入る光。桟の影がやわらかく机と本にかかる。"""
    a = x * 0.82 + y * 0.57
    b = -x * 0.57 + y * 0.82

    def bar(v, c, w, soft):
        return 1 / (1 + np.exp(-np.clip((v - c + w) / soft, -50, 50))) * (1 - 1 / (1 + np.exp(-np.clip((v - c - w) / soft, -50, 50))))
    lit = bar(b, 10, 215, 20)
    lit = lit * (1 - 0.40 * bar(b, 142, 6, 6)) * (1 - 0.40 * bar(a, -232, 6, 7)) * (1 - 0.40 * bar(a, 226, 6, 7))
    return 0.62 + 0.50 * lit


def desk_at(x, y):
    """机の面(布)と窓の光。布の絵は 1 回だけ作って、くり返し敷く。"""
    if "cloth" not in G:
        G["cloth"] = cloth()
    if "win" not in G:
        gx, gy = np.meshgrid(np.arange(0, 1280, 1.6) - 640, np.arange(0, 1240, 1.6) - 560)
        G["win"] = window(gx, gy).astype(np.float32)[..., None]
    t = G["cloth"]
    n = t.shape[0]
    c, s_ = math.cos(0.33), math.sin(0.33)                          # 布目を少し斜めに(画面の格子と重なって縞になるのを防ぐ)
    u, v = ((x * c + y * s_) / CLOTH) % 1.0 * n, ((y * c - x * s_) / CLOTH) % 1.0 * n
    x0, y0 = u.astype(np.int32) % n, v.astype(np.int32) % n
    fx, fy = (u - np.floor(u)).astype(np.float32)[..., None], (v - np.floor(v)).astype(np.float32)[..., None]
    x1, y1 = (x0 + 1) % n, (y0 + 1) % n
    col = (t[y0, x0] * (1 - fx) + t[y0, x1] * fx) * (1 - fy) + (t[y1, x0] * (1 - fx) + t[y1, x1] * fx) * fy
    return col * win_at(x, y)[..., None]


def win_at(x, y):
    return sample(G["win"], (x + 640.0) / 1280, (y + 560.0) / 1240)[..., 0]


def half_up(a, cam):
    return np.asarray(Image.fromarray(a.astype(np.float32)).resize((cam.w, cam.h), Image.BILINEAR))


def tone(c):
    c = np.clip(c, 0, None) * 1.04
    k = 0.72                                                       # これより明るい所は、飛ばさずになだらかに丸める
    hi = np.maximum(c - k, 0)
    c = np.minimum(c, k) + (1 - k) * (1 - np.exp(-hi / (1 - k)))
    return np.clip(c, 0, 1) ** (1 / 2.2)


class Book:
    """textures: leaves=[(奇数側の絵, 偶数側の絵)] を表紙から順に。右綴じは左から右へめくる。左綴じは全体を鏡にして描き、絵だけ鏡に戻す。"""

    def __init__(self, W, H, leaves, rtl, sheet, cover_t, spring=None):
        self.W, self.H, self.rtl = W, H, rtl
        self.leaves, self.sheet, self.cover_t = leaves, sheet, cover_t
        t = sheet * (len(leaves) - 2) + cover_t * 2                # 薄い本ほど、開いた時に平らになる
        self.spring = spring if spring is not None else min(1.0, 0.36 + t * 0.07)

    def tex(self, i, side):
        return self.leaves[i][side]

    def stack(self, count_inner, covers):
        return count_inner * self.sheet + covers * self.cover_t


class Layer:
    """1 コマの中で使い回す物(机・影・動かない本の絵)。"""

    def __init__(self):
        self.desk, self.still, self.sh, self.shp = None, None, None, None


def draw(cam, book, turns, samples, layer=None, loose=()):
    """turns=各葉の t(0=左/まだ、1=右/めくった後)。samples=画素の中のずらし方の一覧(平均して縁をなめらかにする)。
    layer を渡すと、机・影・動かない束は最初の 1 回だけ描いて使い回し、めくっている紙だけを毎回描く。
    loose=いまは止まっていても、このコマの中で動く葉(束から外しておく)。"""
    layer = layer or Layer()
    W, H = book.W, book.H
    n = len(book.leaves)
    left = [i for i in range(n) if turns[i] <= 0 and i not in loose]
    right = [i for i in range(n) if turns[i] >= 1 and i not in loose]
    move = [i for i in range(n) if 0 < turns[i] < 1 or i in loose]
    th = lambda ids: sum(book.cover_t if i in (0, n - 1) else book.sheet for i in ids)
    tl, tr = max(th(left), 0.0), max(th(right), 0.0)
    frac = [turns[i] for i in range(n)]
    opened = min(1.0, frac[0] * 1.0) * (1 - frac[-1])
    spr = book.spring * ease(opened)
    vl, s = leaf(W, H, 0.0, spr, 34, 9, z0=0)
    vr, _ = leaf(W, H, 1.0, spr, 34, 9, z0=0)
    def grow(t):
        """のど(背)の所の高さの出方。開いた本はゆるく立ち上がり、閉じた本は紙の厚みの分だけ丸く折れる。"""
        r = max(1.2, t * 1.5)
        rnd = np.sqrt(np.clip(1 - (1 - np.minimum(s / r, 1)) ** 2, 0, 1))
        op = 1 - np.exp(-s / (W * 0.02))
        o = min(1.0, spr / max(1e-6, book.spring))
        return rnd * (1 - o) + op * o
    vl[..., 2] += tl * grow(tl)
    vr[..., 2] += tr * grow(tr)
    base = max(tl, tr)
    first = layer.sh is None
    sh = Shade(-W * 2.1, -H * 1.5, W * 2.1, H * 1.5) if first else layer.sh
    movers = []
    for i in move:
        stiff = 0.80 if i in (0, n - 1) else 0.0
        z0 = min(tl, tr) + 0.15 + (tl * (1 - turns[i]) + tr * turns[i] - min(tl, tr)) * 1.0
        v, _ = leaf(W, H, turns[i], spr if i not in (0, n - 1) else spr * 0.6, 34, 13, stiff, z0=z0)
        # 下に敷かれたページより沈まないようにする(のどの近くで、下の紙の曲がりに乗る)
        on_l, on_r = sum(j > i for j in move), sum(j < i for j in move)
        zl = np.interp(-v[..., 0], -vl[0, :, 0], vl[0, :, 2]) + 0.12 + 0.25 * on_l
        zr = np.interp(v[..., 0], vr[0, :, 0], vr[0, :, 2]) + 0.12 + 0.25 * on_r
        v[..., 2] = np.maximum(v[..., 2], np.where(v[..., 0] < 0, zl, zr))
        movers.append((i, v))
    if first:
        for v in [v for _, v in movers] + ([vl] if left else []) + ([vr] if right else []):
            sh.add(v, 0.0)
        shp = Shade(-W * 2.1, -H * 1.5, W * 2.1, H * 1.5)
        for _, v in movers:
            shp.add(v, base)
        layer.sh, layer.shp = sh.bake(), shp.bake(0.55)
    sh, shp = layer.sh, layer.shp
    if layer.desk is None:
        x, y = desk_rays(cam, (0, 0))
        q = np.stack([x - cam.eye[0], y - cam.eye[1], np.full_like(x, -cam.eye[2])], -1) @ cam.f
        hx, hy = x[::2, ::2], y[::2, ::2]
        # 接地の暗がり(本の足もと)
        bx0, bx1 = (-W if left else 0), (W if right else 0)
        dx = np.maximum(np.maximum(bx0 - hx, hx - bx1), 0)
        dy = np.maximum(np.maximum(-H / 2 - hy, hy - H / 2), 0)
        ao = 1 - 0.62 * np.exp(-np.hypot(dx, dy) / 1.9) - 0.20 * np.exp(-np.hypot(dx, dy) / 13)
        col = desk_at(x.astype(np.float32), y.astype(np.float32)) * half_up(sh.at(hx, hy) * ao, cam)[..., None]
        layer.desk = (col.astype(np.float32), np.where(q > 0, q, 1e9).astype(np.float32))

    def paint(buf, jit, what):
        def skin(tex, other, flip, cover, resting):
            """tex の u は左端 0・右端 1(読者から見た向き)。flip=のどが左にある面。"""
            def f(at):
                s01, v, lam, spec, X, Y, ga = at.T
                u = s01 if flip else 1 - s01
                if not book.rtl:
                    u = 1 - u
                col = sample(tex, u, v)
                if other is not None:                              # 裏のページがうっすら透ける
                    o = sample(other, 1 - u, v)
                    col = col * (0.945 + 0.055 * o)
                if not cover:
                    col = col * PAPER
                light = lam * win_at(X, Y)
                if resting:
                    light = light * shp.at(X, Y)
                light = light * ga
                out = col * light[:, None]
                if cover:
                    out = out + spec[:, None]
                return out.astype(np.float32)
            return f

        def attrs(v, up, cover):
            nn = normals(v) * up
            lam = np.clip(nn @ LIGHT, 0, 1)
            lamb = 0.42 + 0.72 * lam
            lamb = lamb + 0.16 * np.clip(-(nn @ LIGHT), 0, 1)       # 紙を透けてくる光
            view = cam.eye - v
            view /= np.linalg.norm(view, axis=-1, keepdims=True)
            half = view + LIGHT
            half /= np.linalg.norm(half, axis=-1, keepdims=True)
            spec = 0.07 * np.clip((nn * half).sum(-1), 0, 1) ** 26
            if cover:                                              # PP のつやに、窓がうっすら映る
                r = 2 * (nn * view).sum(-1, keepdims=True) * nn - view
                hit = v + r * (620 / np.maximum(r[..., 2:3], 0.15))
                q = hit[..., 0] * 0.9 - hit[..., 1] * 0.35
                glow = np.exp(-((q + 150) / 95) ** 2) + 0.55 * np.exp(-((q - 120) / 60) ** 2)
                spec = spec + 0.050 * glow * (r[..., 2] > 0) + 0.006
            m, n2 = v.shape[:2]
            s01 = np.broadcast_to(s / W, (m, n2))
            vv = np.broadcast_to(np.linspace(0, 1, m)[:, None], (m, n2))
            return np.stack([s01, vv, lamb, spec, v[..., 0], v[..., 1], np.ones((m, n2))], -1)

        def crease(a, cover):
            """表紙の、折り筋の陰。"""
            if cover:
                a[..., 6] *= 1 - 0.22 * np.exp(-((a[..., 0] - 0.028) / 0.012) ** 2) - 0.14 * np.exp(-a[..., 0] / 0.012)
            return a

        def gutter_dark(a, amount):
            a[..., 6] = 1 - amount * (0.42 * np.exp(-a[..., 0] / 0.022) + 0.16 * np.exp(-a[..., 0] / 0.10))
            return a

        def side(v, ids, sgn):
            """束の小口と地の側面。紙の線を、枚数の分だけ入れる。"""
            t_all = th(ids)
            if t_all < 0.05:
                return
            rows = max(2, len(ids))

            def f(dark):
                def g(at):
                    q, X, Y = at.T
                    line = 0.5 + 0.5 * np.cos(q * rows * 2 * math.pi)
                    c = np.array([0.80, 0.775, 0.725])[None] * (dark - 0.20 * line)[:, None]
                    return (c * win_at(X, Y)[:, None] * shp.at(X, Y)[:, None]).astype(np.float32)
                return g
            e = v[:, -1]                                            # 小口
            a = np.stack([e, e * [1, 1, 0]], 0)
            at = np.stack([np.stack([np.zeros(len(e)), np.ones(len(e))], 0), a[..., 0], a[..., 1]], -1)
            raster(cam, buf, a, at, f(0.62 if sgn > 0 else 0.92), f(0.62 if sgn > 0 else 0.92), jit)
            e = v[-1]                                               # 地
            a = np.stack([e, e * [1, 1, 0]], 0)
            at = np.stack([np.stack([np.zeros(len(e)), np.ones(len(e))], 0), a[..., 0], a[..., 1]], -1)
            raster(cam, buf, a, at, f(0.60), f(0.60), jit)

        amount = ease(opened)
        if what != "movers" and left:
            i = left[0]
            cov = i in (0, n - 1)
            side(vl, left, -1)
            fn = skin(book.tex(i, 0), None if cov else book.tex(i, 1), False, cov, True)
            raster(cam, buf, vl, crease(gutter_dark(attrs(vl, 1, cov), amount), cov and amount < 0.5), fn, fn, jit)
        if what != "movers" and right:
            i = right[-1]
            cov = i in (0, n - 1)
            side(vr, right, 1)
            fn = skin(book.tex(i, 1), None if cov else book.tex(i, 0), True, cov, True)
            raster(cam, buf, vr, crease(gutter_dark(attrs(vr, -1, cov), amount), cov and amount < 0.5), fn, fn, jit)
        for i, v in (movers if what != "still" else []):
            cov = i in (0, n - 1)
            # 表=奇数側(左に倒れている時に上を向く面)
            fa = skin(book.tex(i, 0), None if cov else book.tex(i, 1), False, cov, False)
            fb = skin(book.tex(i, 1), None if cov else book.tex(i, 0), True, cov, False)
            at, at2 = crease(attrs(v, 1, cov), i == 0), attrs(v, -1, cov)
            full = np.concatenate([at, at2[..., 2:4]], -1)

            def front(a, fa=fa):
                return fa(a[:, :7])

            def rear(a, fb=fb):
                b2 = a[:, :7].copy()
                b2[:, 2:4] = a[:, 7:9]
                return fb(b2)
            raster(cam, buf, v, full, front, rear, jit)

    col, z = layer.desk
    if layer.still is None:
        acc, zs = None, None
        for jit in (samples if len(samples) > 4 else JIT[:4]):
            buf = (col.copy(), z.copy())
            paint(buf, jit, "still")
            acc = buf[0] if acc is None else acc + buf[0]
            zs = buf[1] if zs is None else zs
        layer.still = (acc / (len(samples) if len(samples) > 4 else 4), zs)
    if not movers:
        return layer.still[0]
    acc = None
    for jit in samples:
        buf = (layer.still[0].copy(), layer.still[1].copy())
        paint(buf, jit, "movers")
        acc = buf[0] if acc is None else acc + buf[0]
    return acc / len(samples)


JIT = [((i * 0.7548776662) % 1 - 0.5, (i * 0.5698402909) % 1 - 0.5) for i in range(1, 65)]


def mirror_if(a, rtl):
    return a if rtl else a[:, ::-1]


def grade(acc, rtl, size):
    a = tone(mirror_if(acc, rtl))
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2))
    a = a * (1 - 0.20 * np.clip(r - 0.55, 0, 1) ** 1.5)[..., None]
    rng = np.random.default_rng(7)
    a = a + rng.normal(0, 0.004, a.shape[:2])[..., None]
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    return im if im.size == size else im.resize(size, Image.LANCZOS)


# ---------------------------------------------------------------- 予想図(静止画)
def _tex(i, side):
    return G["book"].leaves[i][side]


THIN = 2.0


def make_book(c, seq, W, H, sheet, cover_t, tex_h, limit=None):
    """seq=[phys 順の仕上がりの絵]。2 ページで 1 葉。limit 枚より多い本は、途中の葉をまとめて抜く(厚みは合わせる)。"""
    leaves = [(seq[i], seq[i + 1]) for i in range(0, len(seq), 2)]
    total = len(leaves)
    if limit and total > limit:
        head = leaves[:limit - 3]
        leaves = head + leaves[-3:]
    tex = [tuple(to_tex(a, tex_h) for a in lf) for lf in leaves]
    inner = max(1, len(leaves) - 2)
    sheet = sheet * max(1, total - 2) / inner
    thick = sheet * inner + cover_t * 2
    k = max(1.0, THIN / thick)                                     # とても薄い本は、束が見えるよう 2mm まで厚く描く
    return Book(W, H, tex, c["綴じ"] == "右綴じ", sheet * k, cover_t * k), total


def stills(c, seq, W, H, sheet, cover_t, spread, out, quick=False):
    """本の予想図 2 枚(閉じた本を斜めから・開いた見開き)。"""
    size = (1920, 1080)
    bk, _ = make_book(c, seq, W, H, sheet, cover_t, 1300)
    n = len(bk.leaves)
    k = H / 257
    files = []
    js = JIT[:6 if quick else 20]
    tk = bk.stack(n - 2, 2)
    tgt, dist = fit(corners(-W, 0, H, tk), 40, -17, 22, size, 0.86, 0.80)
    cam = Cam(tgt, dist, 40, -17, 22, size)
    a = draw(cam, bk, [0.0] * n, js)
    f = out / "yosouzu_cover.png"
    grade(a, bk.rtl, size).save(f)
    files.append(str(f))
    t = [1.0 if i < spread else 0.0 for i in range(n)]
    tgt, dist = fit(corners(-W, W, H, tk / 2), 33, 7, 24, size, 0.84, 0.82)
    cam = Cam(tgt, dist, 33, 7, 24, size)
    a = draw(cam, bk, t, js)
    f = out / "yosouzu_open.png"
    grade(a, bk.rtl, size).save(f)
    files.append(str(f))
    return files


# ---------------------------------------------------------------- 動画
def schedule(n, T, close):
    """各葉が動き始める時刻と長さ。n=めくる葉の数。close=最後に閉じて裏表紙を見せる(ページの少ない本)。
    1 コマ目から、もう動いている。止まっている時間が、どの見開きでも同じくらいになるように配る。"""
    start, first = -0.30, 2.0
    if n == 1:
        return [(start, first)]
    tail, last = (1.1, 1.7) if close else (1.5, 1.5)
    slot = (T - tail - last - start) / (n - 1)                     # 動き始めの間隔
    dur = min(1.5, max(0.75, slot * (0.62 if slot > 1.6 else 1.45 if slot < 1.0 else 1.0)))
    out = [(start, min(first, max(1.8, slot * 0.85)))]             # 表紙はゆっくり
    for i in range(1, n):
        out.append((start + slot * i, last if i == n - 1 else dur))
    return out


def _state(fr, fps, plan, n):
    t = fr / fps
    return [min(1.0, max(0.0, (t - plan[i][0]) / plan[i][1])) if i < len(plan) else 0.0 for i in range(n)]


def _frame(args):
    fr, path = args
    bk, plan, fps, total, size, sub, cams = (G[k] for k in ("book", "plan", "fps", "total", "size", "sub", "cams"))
    n = len(bk.leaves)
    q = fr / total
    p = ease(fr / fps / 1.9 + 0.10)                               # 閉じた本 → 開いた本
    z = ease((fr / fps - plan[-1][0]) / plan[-1][1]) if cams[2] is not None else 0.0      # → 閉じた裏表紙
    (t0, d0), (t1, d1) = cams[0], cams[1]
    tgt, dist = t0 * (1 - p) + t1 * p, d0 * (1 - p) + d1 * p
    if z > 0:
        tgt, dist = tgt * (1 - z) + cams[2][0] * z, dist * (1 - z) + cams[2][1] * z
    cam = Cam(tgt, dist * (1.02 - 0.04 * q), 40 - 7 * ease(q * 1.05), -13 + 18 * ease(q), 24, size)
    times = [fr + (s / sub - 0.5) * 0.30 for s in range(sub)]     # シャッターが開いている間のぶれ
    states = [_state(f, fps, plan, n) for f in times]
    loose = [i for i in range(n) if len({st[i] for st in states}) > 1]
    layer = Layer()
    draw(cam, bk, _state(fr, fps, plan, n), [(0, 0)], layer, loose)      # 動かない物と影は、まん中の時刻で 1 回だけ
    if loose:
        acc = None
        for s in range(sub):
            a = draw(cam, bk, states[s], [JIT[s]], layer, loose)
            acc = a if acc is None else acc + a
        acc = acc / sub
    else:
        acc = layer.still[0]
    grade(acc, bk.rtl, size).save(path, compress_level=1)
    return fr


def _init(g):
    G.update(g)


def video(c, seq, W, H, sheet, cover_t, out_mp4, work, seconds=10, fps=30, size=(1920, 1080), jobs=0, sub=6, frames=None, last=None):
    """ページがめくれる mp4。ffmpeg がなければコマの png だけを残す。last=最後に見せる所までの葉の数。"""
    bk, total_leaves = make_book(c, seq, W, H, sheet, cover_t, int(size[1] * 0.95), limit=11)
    n = len(bk.leaves)
    close = total_leaves <= 5                                     # 10 ページほどまでの本は、最後に閉じて裏表紙を見せる
    n = n if close else max(1, (n - (total_leaves - last) if last is not None else n - 1))
    tk = bk.stack(len(bk.leaves) - 2, 2)
    cams = [fit(corners(-W, 0, H, tk), 40, -13, 24, size, 0.78, 0.8), fit(corners(-W, W, H, tk / 2), 35, 0, 24, size, 0.80, 0.80),
            fit(corners(0, W, H, tk), 33, 5, 24, size, 0.80, 0.8) if close else None]
    total = int(seconds * fps)
    g = dict(cams=cams, book=bk, plan=schedule(n, seconds, close), fps=fps, total=total, size=size, sub=sub)
    work.mkdir(parents=True, exist_ok=True)
    todo = [(f, str(work / f"f{f:04d}.png")) for f in (range(total) if frames is None else frames)]
    jobs = jobs or max(1, min(4, (os.cpu_count() or 2) // 2))
    with ProcessPoolExecutor(jobs, initializer=_init, initargs=(g,)) as ex:
        for i, _ in enumerate(ex.map(_frame, todo, chunksize=2)):
            if i % 60 == 59:
                print(f"  動画のコマ {i + 1}/{len(todo)}", flush=True)
    if frames is not None:
        return None, total_leaves
    ff = shutil.which("ffmpeg")
    if not ff:
        return None, total_leaves
    subprocess.run([ff, "-y", "-loglevel", "error", "-framerate", str(fps), "-i", str(work / "f%04d.png"), "-c:v", "libx264",
                    "-crf", "16", "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out_mp4)], check=True)
    return str(out_mp4), total_leaves
