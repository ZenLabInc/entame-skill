"""パーツ分けで使う小さな画像の道具(Pillow と numpy だけ)。"""
import numpy as np
from PIL import Image, ImageFilter


def lab(rgb):
    """sRGB(0〜255)→ Lab。色の近さを人の目に近い物差しで測るため。"""
    c = np.asarray(rgb, np.float32) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]], np.float32)
    xyz = c @ M.T / np.array([0.9505, 1.0, 1.089], np.float32)
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def _pil(mask):
    return Image.fromarray((np.asarray(mask) > 0).astype(np.uint8) * 255)


def dilate(mask, r):
    if r <= 0: return np.asarray(mask) > 0
    im = _pil(mask)
    while r > 0:                       # 大きい半径は 3 画素ずつ(速さのため)
        s = min(r, 3); im = im.filter(ImageFilter.MaxFilter(2 * s + 1)); r -= s
    return np.asarray(im) > 0


def erode(mask, r):
    if r <= 0: return np.asarray(mask) > 0
    im = _pil(mask)
    while r > 0:
        s = min(r, 3); im = im.filter(ImageFilter.MinFilter(2 * s + 1)); r -= s
    return np.asarray(im) > 0


def closing(mask, r):
    p = r + 1
    m = np.pad(np.asarray(mask) > 0, p)
    return erode(dilate(m, r), r)[p:-p, p:-p]


def opening(mask, r):
    return dilate(erode(mask, r), r)


def blur(a, r):
    """0〜1 の絵をぼかす(0〜1 で返す)。"""
    im = Image.fromarray((np.clip(np.asarray(a, np.float32), 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255.0


def label(mask):
    """つながった画素のかたまりに番号を付ける(8 方向)。返り値: 番号の絵(0=なし)、かたまりの数。"""
    mask = np.asarray(mask) > 0
    H, W = mask.shape
    out = np.zeros((H, W), np.int32)
    parent = [0]

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i

    prev = []
    for y in range(H):
        row = mask[y]
        if not row.any():
            prev = []; continue
        d = np.diff(np.concatenate(([0], row.astype(np.int8), [0])))
        st = np.nonzero(d == 1)[0]; en = np.nonzero(d == -1)[0]
        cur = []; j0 = 0
        for a, b in zip(st.tolist(), en.tolist()):
            i = 0
            while j0 < len(prev) and prev[j0][1] < a: j0 += 1
            j = j0
            while j < len(prev) and prev[j][0] <= b:
                r = find(prev[j][2])
                if i == 0: i = r
                elif r != i: parent[r] = i
                j += 1
            if i == 0:
                parent.append(len(parent)); i = len(parent) - 1
            out[y, a:b] = i; cur.append((a, b, i))
        prev = cur
    roots = np.array([find(i) for i in range(len(parent))], np.int32)
    uniq, inv = np.unique(roots, return_inverse=True)
    remap = inv.astype(np.int32)
    if uniq[0] != 0: remap += 1
    return remap[out], int(len(uniq) - (1 if uniq[0] == 0 else 0))


def comps(mask, min_area=1):
    """かたまりの一覧: (面積, x0, y0, x1, y1, 番号) を大きい順に。番号の絵も返す。"""
    lb, n = label(mask)
    res = []
    if n == 0: return res, lb
    ys, xs = np.nonzero(lb)
    ids = lb[ys, xs]
    area = np.bincount(ids, minlength=n + 1)
    x0 = np.full(n + 1, 10 ** 9); y0 = np.full(n + 1, 10 ** 9); x1 = np.full(n + 1, -1); y1 = np.full(n + 1, -1)
    np.minimum.at(x0, ids, xs); np.minimum.at(y0, ids, ys); np.maximum.at(x1, ids, xs); np.maximum.at(y1, ids, ys)
    for i in range(1, n + 1):
        if area[i] >= min_area:
            res.append((int(area[i]), int(x0[i]), int(y0[i]), int(x1[i]) + 1, int(y1[i]) + 1, i))
    res.sort(reverse=True)
    return res, lb


def fill_holes(mask):
    """かたまりの中に空いた穴を埋める。"""
    m = np.pad(np.asarray(mask) > 0, 1)
    lb, n = label(~m)
    outside = lb == lb[0, 0]
    return (~outside)[1:-1, 1:-1]


def pushpull(rgb, w):
    """分かっている所(w>0)の色から、分からない所をなめらかに埋める(粗い絵へ縮めて戻す方法)。"""
    rgb = np.asarray(rgb, np.float32); w = np.asarray(w, np.float32)
    H, W = w.shape
    if H <= 2 or W <= 2:
        s = w.sum()
        mean = (rgb * w[..., None]).sum((0, 1)) / s if s > 0 else np.zeros(rgb.shape[-1], np.float32)
        return rgb * w[..., None] + mean * (1 - w[..., None])
    H2, W2 = (H + 1) // 2 * 2, (W + 1) // 2 * 2
    rp = np.zeros((H2, W2, rgb.shape[-1]), np.float32); wp = np.zeros((H2, W2), np.float32)
    rp[:H, :W] = rgb * w[..., None]; wp[:H, :W] = w
    cs = rp.reshape(H2 // 2, 2, W2 // 2, 2, -1).sum((1, 3)); ws = wp.reshape(H2 // 2, 2, W2 // 2, 2).sum((1, 3))
    lo = cs / np.maximum(ws, 1e-6)[..., None]
    lo = pushpull(lo, np.minimum(ws, 1.0))
    up = np.stack([np.asarray(Image.fromarray(lo[..., c], 'F').resize((W2, H2), Image.BILINEAR)) for c in range(lo.shape[-1])], -1)[:H, :W]
    return rgb * w[..., None] + up * (1 - w[..., None])


def convex_hull_mask(mask):
    """かたまりを輪ゴムで囲んだ形(凸包)を塗った絵を返す。"""
    from PIL import ImageDraw
    m = np.asarray(mask) > 0
    H, W = m.shape
    pts = []
    for y in np.nonzero(m.any(1))[0]:
        xs = np.nonzero(m[y])[0]
        pts.append((int(xs[0]), int(y))); pts.append((int(xs[-1]), int(y)))
    pts = sorted(set(pts))
    if len(pts) < 3: return m.copy()

    def half(ps):
        out = []
        for p in ps:
            while len(out) >= 2 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out
    hull = half(pts)[:-1] + half(pts[::-1])[:-1]
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).polygon(hull, fill=255, outline=255)
    return np.asarray(im) > 0
