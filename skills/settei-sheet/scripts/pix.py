"""絵を測る・切り抜く道具(Pillow と numpy だけ)。ほかのスクリプトから呼ぶ。"""
import numpy as np
from PIL import Image


def rgb(path):
    return np.asarray(Image.open(path).convert('RGB'), dtype=np.float32)


def lab(a):
    """sRGB(0〜255)→ CIE Lab"""
    c = np.asarray(a, dtype=np.float32) / 255
    c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]], dtype=np.float32)
    x = c @ m.T / np.array([.95047, 1, 1.08883], dtype=np.float32)
    f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def hex2rgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def rgb2hex(c):
    return '#%02x%02x%02x' % tuple(int(round(float(min(255, max(0, v))))) for v in c)


def de(a, b):
    """2 つの色(#番号)の見た目の差(ΔE76)。10 を超えると並べて違う色に見える"""
    return float(np.linalg.norm(lab(hex2rgb(a)) - lab(hex2rgb(b))))


def _runs(mask):
    """行ごとの連なりの番号(mask の外は 0)"""
    start = mask.copy(); start[:, 1:] &= ~mask[:, :-1]
    return np.where(mask, np.cumsum(start.ravel()).reshape(mask.shape), 0)


def label(mask):
    """つながった島に番号を付ける(4 近傍)。0 は島でない所"""
    if not mask.any(): return np.zeros(mask.shape, int)
    h, w = mask.shape
    lab_ = np.where(mask, np.arange(1, h * w + 1).reshape(h, w), 0)
    rh, rv = _runs(mask), _runs(mask.T)
    while True:
        old = lab_
        for r, t in ((rh, False), (rv, True)):
            x = lab_.T if t else lab_
            best = np.zeros(r.max() + 1, int); np.maximum.at(best, r.ravel(), x.ravel()); best[0] = 0
            x = best[r]; lab_ = x.T if t else x
        if (lab_ == old).all(): break
    ids, inv = np.unique(lab_, return_inverse=True)
    inv = inv.reshape(h, w)
    return inv if ids[0] == 0 else inv + 1


def background(a):
    """縁の画素の真ん中の色"""
    e = np.concatenate([a[:4].reshape(-1, 3), a[:, :4].reshape(-1, 3), a[:, -4:].reshape(-1, 3)])
    return np.median(e, 0)


def cut(a, hole=.00006):
    """無地の背景を抜いて RGBA(0〜255 の float)を返す。
    縁からつながる背景と、腕と体の間などの「背景と同じ色の穴」を抜き、境目は半透明にして背景の色を引く"""
    bg = background(a); d = np.abs(a - bg).max(-1); h, w = d.shape
    near = d < 14
    lb = label(near)
    edge = np.unique(np.concatenate([lb[0], lb[-1], lb[:, 0], lb[:, -1]])); edge = edge[edge > 0]
    out = np.isin(lb, edge)
    n = np.bincount(lb.ravel()); s = np.bincount(lb.ravel(), weights=d.ravel())
    for i in range(1, len(n)):                       # 囲まれた穴:広くて、色が背景とほぼ同じ
        if i in edge or n[i] < h * w * hole: continue
        if s[i] / n[i] < 1.6: out |= lb == i
    # 影・地面の薄い灰色(足元):背景につながる、色味のない明るい所
    sat = a.max(-1) - a.min(-1); pale = (sat < 26) & (a.min(-1) > 150)
    yy = np.arange(h)[:, None]; fg = ~out; ys = np.where(fg.sum(1) > w * .004)[0]
    if len(ys):
        foot = yy > ys[0] + (ys[-1] - ys[0]) * .90
        lb2 = label(out | (pale & foot)); e2 = np.unique(lb2[0]); out |= np.isin(lb2, e2[e2 > 0]) & foot
    # 境目:背景の隣 2 画素だけ、背景からの離れ具合で半透明にする
    ring = np.zeros_like(out); g = out.copy()
    for _ in range(2):
        n2 = g.copy(); n2[1:] |= g[:-1]; n2[:-1] |= g[1:]; n2[:, 1:] |= g[:, :-1]; n2[:, :-1] |= g[:, 1:]
        ring |= n2 & ~g; g = n2
    al = np.where(out, 0., 1.)
    al = np.where(ring, np.clip(d / 150, 0, 1), al)
    c = np.where(ring[..., None] & (al[..., None] > .02), (a - (1 - al[..., None]) * bg) / np.maximum(al[..., None], .02), a)
    return np.dstack([np.clip(c, 0, 255), al * 255])


def islands(rgba, small=.0004):
    """小さなごみを消した前景の島 [(番号, 箱 x0 y0 x1 y1, 画素数)] と番号の絵"""
    m = rgba[..., 3] > 40; lb = label(m); n = np.bincount(lb.ravel()); out = []
    for i in range(1, len(n)):
        if n[i] < m.size * small: continue
        ys, xs = np.where(lb == i); out.append((i, (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1), int(n[i])))
    return out, lb


def people(rgba):
    """1 枚に並んだ人を左から [(箱, その人だけの RGBA)]。人=絵の高さの 45% 以上ある島"""
    isl, lb = islands(rgba); H = rgba.shape[0]
    big = sorted([i for i in isl if i[1][3] - i[1][1] > H * .45], key=lambda i: i[1][0]); out = []
    for i, b, _ in big:
        ids = [i] + [j for j, c, _ in isl if j != i and c[3] - c[1] <= H * .45 and b[0] - 8 <= (c[0] + c[2]) / 2 <= b[2] + 8]
        p = rgba.copy(); p[..., 3] = np.where(np.isin(lb, ids), p[..., 3], 0)
        out.append((bbox(p), p))
    return out


def bbox(rgba):
    m = rgba[..., 3] > 40; ys = np.where(m.sum(1) > 2)[0]; xs = np.where(m.sum(0) > 2)[0]
    return (int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1) if len(ys) and len(xs) else (0, 0, 1, 1)


def measure(rgba, parts, box=None):
    """部位ごとに 色(base・shade)・広さ(身長の 2 乗あたり)・上端と下端(身長を 1 とした位置)を測る。
    parts = [{"name", "color":"#目安", "y":[上,下]}]。画素は、位置が合う部位のうち目安の色にいちばん近いものに入れる"""
    x0, y0, x1, y1 = box or bbox(rgba); p = rgba[y0:y1, x0:x1]; H = y1 - y0
    L = lab(p[..., :3]); ok = p[..., 3] > 250
    yy = (np.arange(H) / H)[:, None] * np.ones((1, x1 - x0))
    ds, band = [], []
    for q in parts:
        t = lab(hex2rgb(q['color'])); a, b = q.get('y', [0, 1])
        d = np.sqrt(((L[..., 0] - t[0]) * .45) ** 2 + (L[..., 1] - t[1]) ** 2 + (L[..., 2] - t[2]) ** 2)
        inn = (yy >= a) & (yy <= b); band.append(inn); ds.append(np.where(inn | bool(q.get('skin')), d, 999))   # 肌は手や足にもあるので、場所の外でもほかの部位に入れない
    ds = np.stack(ds); who = ds.argmin(0); best = ds.min(0); res = {}
    for k, q in enumerate(parts):
        t = lab(hex2rgb(q['color'])); dark = t[0] < 28
        m = ok & band[k] & (who == k) & (best < q.get('tol', 24)) & ((L[..., 0] > 20) | dark)
        n = int(m.sum()); r = {'area': n / H ** 2, 'base': None, 'shade': None, 'top': None, 'bottom': None}
        if n > max(30, H * H * .00004):
            c = p[..., :3][m]; bins = (c // 10).astype(int); key = bins[:, 0] * 900 + bins[:, 1] * 30 + bins[:, 2]
            u, inv, cnt = np.unique(key, return_inverse=True, return_counts=True); inv = inv.ravel()
            i = cnt.argmax(); base = np.median(c[inv == i], 0); r['base'] = rgb2hex(base)
            bl = lab(base); where = ok & (band[k] | (bool(q.get('skin')) & (yy < .62)))      # 肌の影は首や手からも拾う
            r['shade'] = shade(L, p, where & ((who == k) | (best > 10) & ~near_skin(ds, parts, k)), bl, n, q.get('skin'))
            rows = m.sum(1); ys = np.where(rows >= max(3, rows.max() * (.03 if q.get('hair') else .15)))[0]      # 靴の影など、似た色の小さな点を丈に数えない
            if len(ys):
                if q.get('hair'):                              # 髪は、いちばん幅のある所から、とぎれずに続く範囲だけ(似た色の服を拾わない)
                    seg = np.split(ys, np.where(np.diff(ys) > H * .012)[0] + 1); w = int(rows.argmax()); ys = next((g for g in seg if g[0] <= w <= g[-1]), ys)
                r['top'], r['bottom'] = float(ys[0] / H), float((ys[-1] + 1) / H)
        res[q['name']] = r
    return res


def refine(parts, rgba):
    """目安の色を、正面の絵に本当にある色へ寄せる。
    1) 部位の場所に多い色のうち、目安に近くて広いものを選ぶ(近い部位から決め、同じ色を 2 つの部位に使わない)
    2) 測り直して中心をそろえる(肌を先に決めると、手の肌を袖の色と取り違えない)"""
    ps = [dict(q) for q in parts]; cs = colors(rgba); pairs = []
    for k, q in enumerate(ps):
        a, b = q.get('y', [0, 1])
        for i, (h, w, _, _, y) in enumerate(cs):
            here = w * float(((y >= a) & (y <= b)).mean()); d = de(h, q['color'])
            if here > .12 and d < 36: pairs.append((d - 3.5 * np.log(here), k, i))
    used_k, used_i = set(), set()
    for _, k, i in sorted(pairs):
        if k in used_k or i in used_i: continue
        used_k.add(k); used_i.add(i); ps[k]['color'] = cs[i][0]
    for only_skin in (True, False):
        m = measure(rgba, ps)
        for q in ps:
            b = m[q['name']]['base']
            if b and (q.get('skin') or not only_skin) and de(b, q['color']) < 12: q['color'] = b
    return ps


def near_skin(ds, parts, k):
    i = next((i for i, q in enumerate(parts) if q.get('skin')), None)
    return ds[i] < 14 if i is not None and i != k else np.zeros(ds.shape[1:], bool)


def shade(L, p, area, bl, n, skin=False):
    """影の色:地の色と同じ色合いで、地の色より暗い色のうち、いちばん広いもの。なければ None"""
    ch = np.hypot(L[..., 1], L[..., 2]); hue = np.degrees(np.arctan2(L[..., 2], L[..., 1])); bh = np.degrees(np.arctan2(bl[2], bl[1])); bc = float(np.hypot(bl[1], bl[2]))
    dh = np.abs((hue - bh + 180) % 360 - 180); same = (dh < 24) & (ch > bc * .3) if bc > 10 else ch < bc + 6
    if skin: same &= (hue - bh < 4) & (ch < bc + 34)              # 肌の影は赤みに寄る。黄色い髪の光を拾わない
    m = area & same & (L[..., 0] < bl[0] - 5) & (L[..., 0] > max(7, bl[0] * .3 if bl[0] < 78 else bl[0] - (40 if skin else 27)))   # 明るい色の影は、暗くてもひと回りまで
    if m.sum() < n * .02: return None
    c = p[..., :3][m]; b = (c // 10).astype(int); u, inv, cnt = np.unique(b[:, 0] * 900 + b[:, 1] * 30 + b[:, 2], return_inverse=True, return_counts=True); i = cnt.argmax()
    return rgb2hex(np.median(c[inv.ravel() == i], 0)) if cnt[i] > n * (.025 if skin else .012) else None


def colors(rgba, top=20):
    """絵に多い色 [(#番号, 広さ%, 上端, 下端, 全画素の高さ)]。chara.json の parts の目安の色と場所を決めるのに使う"""
    x0, y0, x1, y1 = bbox(rgba); p = rgba[y0:y1, x0:x1]; m = p[..., 3] > 250; c = p[..., :3][m]; yy = np.where(m)[0] / (y1 - y0)
    b = (c // 16).astype(int); u, inv, cnt = np.unique(b[:, 0] * 256 + b[:, 1] * 16 + b[:, 2], return_inverse=True, return_counts=True); inv = inv.ravel(); out = []
    for i in np.argsort(-cnt):
        h = rgb2hex(np.median(c[inv == i], 0)); y = yy[inv == i]
        if lab(hex2rgb(h))[0] < 14 or any(de(h, o[0]) < 7 for o in out): continue
        out.append((h, cnt[i] / len(c) * 100, float(np.percentile(y, 1)), float(np.percentile(y, 99)), y))
        if len(out) == top: break
    return out


def save(rgba, path):
    Image.fromarray(np.clip(rgba + .5, 0, 255).astype(np.uint8), 'RGBA').save(path)
