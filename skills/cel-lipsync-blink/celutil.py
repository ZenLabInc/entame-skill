"""cel-lipsync-blink の共通の関数(Pillow と numpy だけ)。"""
import numpy as np
from PIL import Image


def load_rgba(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)


def hsv(rgb):
    """rgb(0〜255)→ 色相(度)・彩度・明度(0〜1)"""
    c = rgb / 255.0
    mx = c.max(-1); mn = c.min(-1); d = mx - mn
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.zeros_like(mx)
    m = d > 1e-6
    hr = (((g - b) / np.where(m, d, 1)) % 6); hg = ((b - r) / np.where(m, d, 1)) + 2; hb = ((r - g) / np.where(m, d, 1)) + 4
    h = np.where(mx == r, hr, np.where(mx == g, hg, hb)) * 60
    h = np.where(m, h, 0)
    s = np.where(mx > 1e-6, d / np.where(mx > 1e-6, mx, 1), 0)
    return h, s, mx


def label(mask):
    """つながった領域に番号を振る(4 近傍)。返り値: ラベルの絵(0=なし)と、領域の一覧"""
    H, W = mask.shape
    lab = np.zeros((H, W), np.int32)
    parent = [0]

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x

    prev = []
    for y in range(H):
        row = mask[y]
        d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
        starts = np.flatnonzero(d == 1); ends = np.flatnonzero(d == -1)
        cur = []
        for s, e in zip(starts, ends):
            l = 0
            for ps, pe, pl in prev:
                if ps < e and pe > s:
                    r = find(pl)
                    if l == 0: l = r
                    elif r != l: parent[max(r, l)] = min(r, l); l = min(r, l)
            if l == 0:
                l = len(parent); parent.append(l)
            lab[y, s:e] = l; cur.append((s, e, l))
        prev = cur
    roots = np.array([find(i) for i in range(len(parent))], np.int32)
    lab = roots[lab]
    comps = []
    for l in np.unique(lab):
        if l == 0: continue
        ys, xs = np.nonzero(lab == l)
        comps.append({'id': int(l), 'area': int(len(ys)), 'box': [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1],
                      'cx': float(xs.mean()), 'cy': float(ys.mean())})
    return lab, comps


def box3(a):
    """3×3 の平均(端は折り返さず 0 を足す)"""
    p = np.pad(a, [(1, 1), (1, 1)] + [(0, 0)] * (a.ndim - 2))
    H, W = a.shape[:2]
    out = np.zeros_like(a)
    for dy in range(3):
        for dx in range(3):
            out += p[dy:dy + H, dx:dx + W]
    return out


def fill(rgb, hole, src, smooth=30):
    """hole(埋めたい所)を、src(使ってよい周りの画素)から内側へ広げて埋める。hole でも src でもない所は触らない"""
    img = rgb.copy(); w = src.astype(np.float32)
    img[~src] = 0
    todo = hole & ~src
    for _ in range(max(rgb.shape[:2])):
        if not todo.any(): break
        num = box3(img * w[..., None]); den = box3(w)
        new = todo & (den > 0)
        if not new.any(): break
        img[new] = num[new] / den[new][:, None]
        w[new] = 1; todo &= ~new
    ok = (src | hole).astype(np.float32)
    for _ in range(smooth):
        num = box3(img * ok[..., None]); den = np.maximum(box3(ok), 1e-6)
        sm = num / den[..., None]
        img[hole] = sm[hole]
    out = rgb.copy(); out[hole] = img[hole]
    return out


def dilate(mask, r=1):
    m = mask.copy()
    for _ in range(r):
        m = box3(m.astype(np.float32)) > 0
    return m


def feather_alpha(h, w, f):
    """縁へ向かって f 画素で 0 になる矩形のアルファ"""
    y = np.minimum(np.arange(h), np.arange(h)[::-1]); x = np.minimum(np.arange(w), np.arange(w)[::-1])
    return np.clip(np.minimum.outer(y, x).astype(np.float32) / max(1, f), 0, 1)
