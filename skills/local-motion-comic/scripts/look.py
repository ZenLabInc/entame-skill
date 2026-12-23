"""コマの絵を見て、吹き出しの置き場所と検査に使う数字を出す(Pillow と numpy だけ。学習済みモデルは使わない)。

- faces(path)       顔らしい所(肌の色のかたまり)の枠。絵の中の割合 [x0, y0, x1, y1] を大きい順に
- busy(path)        絵の「込み具合」の格子(線が多い所・肌の色の所が大きい値)。吹き出しは値の小さい所に置く
- skin_tone(path, box)  肌の色(基準の絵とコマの絵で比べて、同じキャラの肌の色が変わっていないかを見る)
- seam(path)        2 人の絵が、左右 2 枚に割れていないか(真ん中の縦の境目の強さ)
- palette(path)     基準の絵(白い背景)から、髪・服の主な色を 3 つまで
- color_share(path, colors)  コマの絵の中に、その色がどれだけあるか(割合)

肌の色で顔を探すので、外れることがある(肌色の壁・腕・手を顔と取り違える、暗い場面で見つからない)。
外れたコマは、story.yaml のコマに face: [[x0, y0, x1, y1]] を書くと、そちらを使う。

  python3 look.py <絵.png> [--preview out.png]     見つけた顔の枠と込み具合を絵に重ねて確かめる
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

GRID = 48          # 込み具合の格子の横の数
VERSION = 12        # 見つけ方を変えたら上げる(comic.py が取っておいた結果を作り直す)


def _load(path, width=192):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    small = im.resize((width, max(1, round(width * h / w))), Image.BILINEAR)
    return np.asarray(small).astype(np.float32) / 255.0, (w, h)


def _hsv(rgb):
    mx, mn = rgb.max(-1), rgb.min(-1); d = mx - mn
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.zeros_like(mx); m = d > 1e-6
    hr = (((g - b) / np.where(m, d, 1)) % 6); hg = ((b - r) / np.where(m, d, 1)) + 2; hb = ((r - g) / np.where(m, d, 1)) + 4
    h = np.where(mx == r, hr, np.where(mx == g, hg, hb)) * 60.0
    h = np.where(m, h, 0.0)
    return h, np.where(mx > 0, d / np.where(mx > 0, mx, 1), 0.0), mx


def skin_mask(rgb):
    """アニメ絵の肌の色(明るい橙〜桃。木の机・砂・夕焼けの壁も入ることがある)"""
    h, s, v = _hsv(rgb)
    return ((h < 42) | (h > 340)) & (s > 0.07) & (s < 0.56) & (v > 0.62)      # 日焼けした肌・暖かい光の肌も入るように広め


def _components(mask):
    """つながったかたまりごとに {area, box:(x0,y0,x1,y1)}(4 近傍)"""
    H, W = mask.shape; seen = np.zeros_like(mask, bool); out = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]: continue
        stack = [(y0, x0)]; seen[y0, x0] = True; n = 0; bx0 = bx1 = x0; by0 = by1 = y0
        while stack:
            y, x = stack.pop(); n += 1
            bx0, bx1, by0, by1 = min(bx0, x), max(bx1, x), min(by0, y), max(by1, y)
            for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= yy < H and 0 <= xx < W and mask[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True; stack.append((yy, xx))
        out.append({'area': n, 'box': (int(bx0), int(by0), int(bx1) + 1, int(by1) + 1)})
    return out


def faces(path, limit=3, detail=False):
    """顔らしい肌のかたまりの枠(絵の中の割合)。顔らしい順(大きい・上にある・目の濃い線がある)。髪・あごの分だけ少し広げる。手も入ることがある"""
    rgb, _ = _load(path)
    H, W = rgb.shape[:2]; m = skin_mask(rgb)
    out = []
    for c in _components(m):
        x0, y0, x1, y1 = c['box']; w, h = x1 - x0, y1 - y0
        if c['area'] < 0.0025 * W * H or w < 4 or h < 4: continue
        if w > 1.6 * h: continue                              # 横に長いもの(組んだ腕・机の縁)は顔ではない
        if h > 1.25 * w:                                      # 縦に長いもの(顔+首+胸元)は、上の正方形のあたりを顔とする
            y1 = y0 + int(round(w * 1.15)); h = y1 - y0
            cols = np.nonzero(m[y0:y1, x0:x1].any(0))[0]
            if len(cols) < 4: continue
            x0, x1 = x0 + int(cols[0]), x0 + int(cols[-1]) + 1; w = x1 - x0
        part = m[y0:y1, x0:x1]
        if part.mean() < 0.4 or part.sum() < 0.002 * W * H: continue      # すかすかのもの・小さいもの
        inner = rgb[y0:y1, x0:x1]; dark = (inner.max(-1) < 0.45).mean()
        ih_, is_, iv_ = _hsv(inner); eye = ((is_ > 0.3) & (iv_ < 0.9) & ~skin_mask(inner)).mean()      # 瞳らしい、色のある所(目の色が薄いキャラは濃い線が少ない)
        if dark < 0.004 and eye < 0.01: continue              # 目・口・眉の濃い線も、瞳の色もない肌色(壁・腕)は顔ではない
        score = float(part.sum()) * (1.3 - (y0 + y1) / 2 / H) ** 2 * (1 + 8 * min(dark, 0.08))      # 大きい・上にある・濃い線(目)が多いものほど顔らしい
        px, up, down = w * 0.08, h * 0.25, h * 0.1         # 前髪・おでこの分だけ上に広げる(広げすぎると吹き出しの置き場所がなくなる)
        out.append((score, float(part.sum()) / (W * H), (y0 + y1) / 2 / H, [round(max(0, x0 - px) / W, 3), round(max(0, y0 - up) / H, 3), round(min(W, x1 + px) / W, 3), round(min(H, y1 + down) / H, 3)]))
    out.sort(key=lambda t: -t[0])
    return out[:limit] if detail else [b for *_, b in out[:limit]]


def busy(path):
    """込み具合の格子 {cols, rows, data}(0〜1。行ごとに左から)。線の多さ+肌の色"""
    rgb, _ = _load(path, 384)
    H, W = rgb.shape[:2]; g = rgb.mean(-1)
    e = np.zeros_like(g); e[:, 1:] += np.abs(np.diff(g, axis=1)); e[1:, :] += np.abs(np.diff(g, axis=0))
    e = np.clip(e / max(1e-6, float(np.percentile(e, 97))), 0, 1)
    val = np.clip(e * 0.6 + skin_mask(rgb) * 0.8, 0, 1)
    cols = GRID; rows = max(1, round(GRID * H / W))
    ys = np.linspace(0, H, rows + 1).astype(int); xs = np.linspace(0, W, cols + 1).astype(int)
    data = [round(float(val[ys[r]:ys[r + 1], xs[c]:xs[c + 1]].mean()), 3) for r in range(rows) for c in range(cols)]
    return {'cols': cols, 'rows': rows, 'data': data}


def skin_tone(path, box=None):
    """肌の色([r, g, b]。0〜255)。box(絵の中の割合 [x0, y0, x1, y1])があればその中だけ。影を除くため、明るいほう 6 割の真ん中の値。肌が見つからなければ None"""
    rgb, _ = _load(path, 256)
    H, W = rgb.shape[:2]
    if box: rgb = rgb[int(box[1] * H):max(int(box[3] * H), int(box[1] * H) + 1), int(box[0] * W):max(int(box[2] * W), int(box[0] * W) + 1)]
    m = skin_mask(rgb)
    if m.sum() < 20: return None
    px = rgb[m]; v = px.max(-1); px = px[v >= np.percentile(v, 40)]
    return [int(x) for x in np.median(px, 0) * 255]


def head_count(path):
    """顔らしいものの数(同じ人が 2 人・3 人描かれていないかを見る)。いちばん顔らしいものと、それに近い大きさ(55% 以上)で、絵の上のほう(上から 62% まで)にあり、
    瞳らしい濃い色があるものを数える。手・腕は、小さいか・下にあるか・瞳がないので数えない(瞳の色がとても薄いキャラは数え落とす)"""
    f = faces(path, limit=6, detail=True)
    if not f: return 0
    rgb, _ = _load(path); H, W = rgb.shape[:2]; n = 1
    for _, area, cy, b in f[1:]:
        if area < 0.55 * f[0][1] or cy >= 0.62: continue
        inner = rgb[int(b[1] * H):int(b[3] * H), int(b[0] * W):int(b[2] * W)]
        h, s, v = _hsv(inner)
        if ((s > 0.45) & (v < 0.85) & ~skin_mask(inner)).mean() >= 0.15: n += 1
    return n


def seam(path):
    """絵が左右 2 枚に割れていないか。真ん中あたり(横の 40〜60%)で、上から下まで続く縦の境目の強さ 0〜1(0.65 を超えると割れていることが多い)"""
    rgb, _ = _load(path, 256)
    g = rgb.mean(-1); W = g.shape[1]
    frac = (np.abs(np.diff(g, axis=1)) > 0.06).mean(0)
    return round(float(frac[int(W * 0.4):int(W * 0.6)].max()), 2)


def palette(path, n=3):
    """基準の絵(白い背景・胸から上)から、髪・服の主な色を n 個まで [[r, g, b], …](0〜255)"""
    rgb, _ = _load(path)
    h, s, v = _hsv(rgb)
    skinish = ((h < 42) | (h > 340)) & (s < 0.6) & (v > 0.45)             # 肌と、肌の影
    keep = ~((v > 0.9) & (s < 0.08)) & ~skinish & (v > 0.22)             # 背景の白・肌・線の黒を外す
    px = rgb[keep]
    if len(px) < 50: return []
    q = np.floor(px * 5.999).astype(int); key = q[:, 0] * 36 + q[:, 1] * 6 + q[:, 2]      # 1 色 6 段に丸めて数える
    out = []
    for k in np.argsort(-np.bincount(key, minlength=216)):
        sel = key == k
        if sel.sum() < 0.05 * len(px): break
        c = px[sel].mean(0) * 255
        if all(np.abs(c - np.array(o)).sum() > 110 for o in out): out.append([int(round(x)) for x in c])
        if len(out) >= n: break
    return out


def color_share(path, colors, tol=58):
    """絵の中で、各色に近い画素の割合"""
    rgb, _ = _load(path)
    px = rgb.reshape(-1, 3) * 255
    return [round(float((np.sqrt(((px - np.array(c)) ** 2).sum(-1)) < tol).mean()), 4) for c in colors]


if __name__ == '__main__':
    if len(sys.argv) < 2: print(__doc__); sys.exit()
    p = sys.argv[1]; fs = faces(p); b = busy(p)
    print('顔らしい所:', fs)
    if '--preview' in sys.argv:
        im = Image.open(p).convert('RGB'); W, H = im.size; d = ImageDraw.Draw(im, 'RGBA')
        for r in range(b['rows']):
            for c in range(b['cols']):
                v = b['data'][r * b['cols'] + c]
                d.rectangle([c * W / b['cols'], r * H / b['rows'], (c + 1) * W / b['cols'], (r + 1) * H / b['rows']], fill=(255, 0, 0, int(150 * v)))
        for x0, y0, x1, y1 in fs: d.rectangle([x0 * W, y0 * H, x1 * W, y1 * H], outline=(0, 255, 255, 255), width=5)
        out = sys.argv[sys.argv.index('--preview') + 1]; im.save(out); print(out)
