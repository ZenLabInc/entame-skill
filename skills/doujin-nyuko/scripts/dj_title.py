"""表紙の題とサークル名の組み。字間を詰め、絵の静かな場所を探して大きく置く。静かな場所がなければ、札(題簽)に載せる。"""
import colorsys
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from dj_common import MM, ROTATE, SHIFT, SMALL, TITLE_POS, font

KANA = re.compile(r"[ぁ-ゖァ-ヺー]")


def _glyph(ch, kind, size, vert):
    """1 字の形(余白を切ったもの)と、字面の中での位置。"""
    s = size * (0.93 if KANA.match(ch) else 1.0)                  # かなは漢字より少し小さく
    f = font(s, kind)
    p = int(size * 0.4)
    im = Image.new("L", (int(size) + 2 * p,) * 2, 0)
    ImageDraw.Draw(im).text((im.width / 2, im.height / 2), ch, font=f, fill=255, anchor="mm")
    if vert and ch in ROTATE:
        im = im.rotate(-90)
        if ch == "ー":
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
    box = im.getbbox() or (p, p, p + int(size / 3), p + int(size / 3))
    return im.crop(box), box[0] - p, box[1] - p


def line(s, kind, size, vert, track=0.085):
    """1 行を、形と形のあいだをそろえて詰めて組む(仮名の空きが目立たない)。"""
    items, pos, gap = [], 0.0, size * track
    for ch in s:
        if not ch.strip():
            pos += size * 0.32
            continue
        g, ox, oy = _glyph(ch, kind, size, vert)
        ex = 0.0
        if vert:
            if ch in SHIFT:
                ox += size * 0.55
            elif ch in SMALL:
                ox += size * 0.08
            items.append((g, ox, pos))
            pos += max(g.height, size * 0.30) + gap + ex
        else:
            items.append((g, pos, oy))
            pos += max(g.width, size * 0.30) + gap
    n = int(pos - gap) + 1
    m = int(size * 0.25)
    out = Image.new("L", (int(size) + 2 * m, n) if vert else (n, int(size) + 2 * m), 0)
    for g, x, y in items:
        x, y = (int(round(x + m)), int(round(y))) if vert else (int(round(x)), int(round(y + m)))
        out.paste(Image.new("L", g.size, 255), (x, y), g)
    return out.crop(out.getbbox())


def splits(title):
    """意味の切れ目で 1〜3 行に分ける案。空白・かなから漢字(カタカナ)への変わり目で切る。"""
    parts = []
    for w in re.split(r"[\s ]+", title.strip()):
        cur = ""
        for i, ch in enumerate(w):
            if cur and re.match(r"[ぁ-ゖー、。]", w[i - 1]) and not re.match(r"[ぁ-ゖー、。]", ch):
                parts.append(cur)
                cur = ""
            cur += ch
        parts.append(cur)
    out = [[" ".join(title.split())]]
    n = len(parts)
    for a in range(1, n):
        out.append(["".join(parts[:a]), "".join(parts[a:])])
    for a in range(1, n - 1):
        for b in range(a + 1, n):
            out.append(["".join(parts[:a]), "".join(parts[a:b]), "".join(parts[b:])])
    longest = min(max(len(x) for x in o) for o in out)
    good = [o for o in out if len(o) == 1 or (min(len(x) for x in o) >= 2 and max(len(x) for x in o) <= longest + 2)]
    return good


def block(lines, circle, size, vert, kind="mincho"):
    """題(複数行)とサークル名を 1 つの形にまとめる。返り値 (マスク, 題だけの高さか幅)"""
    ls = [line(s, kind, size, vert) for s in lines]
    lead = size * (0.42 if vert else 0.26)
    cs = max(size * 0.26, 6)
    ci = line(circle, "bold", cs, vert, 0.13) if circle else None
    if vert:
        w = sum(i.width for i in ls) + lead * (len(ls) - 1)
        step = size * 0.55
        h = max(i.height + (step * k if len(ls) > 1 else 0) for k, i in enumerate(ls))
        extra = (ci.width + size * 0.34) if ci else 0
        if ci:
            h = max(h, ci.height)
        out = Image.new("L", (int(w + extra) + 1, int(h) + 1), 0)
        x = out.width
        for k, i in enumerate(ls):                                  # 右の行から。次の行は少し下げる
            x -= i.width
            out.paste(i, (int(x), int(step * k if len(ls) > 1 else 0)))
            x -= lead
        if ci:
            out.paste(ci, (0, int(h - ci.height)))
    else:
        w = max([i.width for i in ls] + ([ci.width] if ci else []))
        h = sum(i.height for i in ls) + lead * (len(ls) - 1) + (ci.height + size * 0.40 if ci else 0)
        out = Image.new("L", (int(w) + 1, int(h) + 1), 0)
        y = 0
        for i in ls:
            out.paste(i, (int((w - i.width) / 2), int(y)))
            y += i.height + lead
        if ci:
            out.paste(ci, (int((w - ci.width) / 2), int(h - ci.height)))
    return out.crop(out.getbbox())


def deep(im):
    """表紙の中の色から取った、濃い色(札の地の色)。"""
    from dj_menu import accent
    r, g, b = accent(im)[0]
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    return tuple(int(v * 255) for v in colorsys.hls_to_rgb(h, min(l, 0.17), min(s, 0.55)))


def lum(rgb):
    v = np.asarray(rgb, float) / 255
    v = np.where(v <= 0.03928, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    return v @ np.array([0.2126, 0.7152, 0.0722])


def ratio(a, b):
    a, b = np.maximum(a, b), np.minimum(a, b)
    return (a + 0.05) / (b + 0.05)


def set_title(im, c, W, H, off_x, b, dpi):
    """表1 の絵(塗り足し込み)に題を載せる。返り値 (画像, 報告, 字の形)。off_x=左の塗り足し mm"""
    cv = c["表紙"]
    k = dpi / MM
    title, circle = c["題"], c["サークル名"]
    copy = c["製本"] == "コピー本"                                  # コピー機で潰れないよう、太い字と硬い縁にする
    kind = "bold" if copy else "mincho"
    # ---- 絵の「うるささ」の地図(1px=0.6mm)
    q = 1 / 0.6
    face = im.crop([int(v * k) for v in (off_x, b, off_x + W, b + H)]).convert("RGB")
    sm = face.resize((int(W * q), int(H * q)), Image.BOX)
    L = np.asarray(sm.convert("L")).astype(np.float32)
    det = np.asarray(face.convert("L").resize((int(W * q * 2), int(H * q * 2)), Image.BOX)).astype(np.float32)
    gx, gy = np.abs(np.diff(det, axis=1, append=det[:, -1:])), np.abs(np.diff(det, axis=0, append=det[-1:]))
    g = np.minimum(gx + gy, 90)
    g = np.asarray(Image.fromarray(g).resize(sm.size, Image.BOX))
    g = np.asarray(Image.fromarray(g.clip(0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(3))).astype(np.float32)
    sat = np.asarray(sm.convert("HSV"))[..., 1].astype(np.float32) * np.asarray(sm.convert("HSV"))[..., 2] / 255
    integ = lambda a: np.pad(a.astype(np.float64).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    Ig, IL, IL2, Is = integ(g), integ(L), integ(L * L), integ(sat)
    Ih = integ(g > 14)

    def stat(x, y, w, h):
        x0, y0, x1, y1 = [int(round(v * q)) for v in (x, y, x + w, y + h)]
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(L.shape[1], x1), min(L.shape[0], y1)
        n = max(1, (x1 - x0) * (y1 - y0))
        s = lambda I: (I[y1, x1] - I[y0, x1] - I[y1, x0] + I[y0, x0]) / n
        m = s(IL)
        return s(Ig), m, max(0.0, s(IL2) - m * m) ** 0.5, s(Is), s(Ih)
    safe = max(9.0, W * 0.065)
    orient = {"縦": [True], "横": [False]}.get(cv["題の組み"], [True, False])
    sizes = [W * f for f in (0.215, 0.19, 0.17, 0.15, 0.132, 0.116, 0.102)]
    if cv["題の大きさmm"] != "自動":
        sizes = [float(cv["題の大きさmm"])]
    place = cv["題の位置"]

    def spots(w, h, dense):
        if cv["題の中心mm"]:
            cx, cy = cv["題の中心mm"]
            return [(cx - w / 2, cy - h / 2)]
        xs = np.linspace(safe, W - safe - w, dense)
        ys = np.linspace(safe, H - safe - h, dense + 6)
        if place != "自動":
            i = TITLE_POS.index(place)
            return [([xs[0], (W - w) / 2, xs[-1]][i % 3], [ys[0], (H - h) / 2, ys[-1]][i // 3])]
        return [(x, y) for x in xs for y in ys]
    shapes = {}

    def shape(ls, size, vert):                                     # 大きさに比例するので、形は 1 度だけ作る
        key = (tuple(ls), vert)
        if key not in shapes:
            shapes[key] = block(ls, circle, 100, vert, kind)
        m = shapes[key]
        return m.width * size / 100, m.height * size / 100
    best, plate = None, cv["題の下地"] == "札"
    if not plate:
        for size in sizes:
            for vert in orient:
                for ls in splits(title):
                    w, h = shape(ls, size, vert)
                    if w > W - 2 * safe or h > H * (0.78 if vert else 0.5):
                        continue
                    for x, y in spots(w, h, 9):
                        gm, m, sd, _, busy = stat(x - 2, y - 2, w + 4, h + 4)
                        mid = np.exp(-(((y + h / 2) / H - 0.60) / 0.16) ** 2 - (((x + w / 2) / W - 0.5) / 0.3) ** 2)
                        cost = gm / 9 + sd / 42 + busy * 3.0 + mid * 0.5 + (y / H) * 0.35 + (0 if not vert else -0.08)
                        score = cost - 2.2 * (size / W) * (len(title) ** 0.25)
                        if best is None or score < best[0]:
                            best = (score, cost, size, vert, ls, x, y, w, h, m, busy, sd)
        fixed = place != "自動" or cv["題の中心mm"]
        if best is None or (cv["題の下地"] == "自動" and (best[10] > 0.16 or best[1] > 1.25)):
            plate = True
    if plate:
        best = None
        for size in (sizes if cv["題の大きさmm"] != "自動" else [W * 0.128, W * 0.117, W * 0.106, W * 0.095, W * 0.085]):
            for vert in orient:
                for ls in splits(title):
                    w, h = shape(ls, size, vert)
                    pad = size * 0.42
                    w2, h2 = w + 2 * pad, h + 2 * pad
                    if w2 > W - 2 * safe or h2 > H * (0.62 if vert else 0.34):
                        continue
                    for x, y in spots(w2, h2, 9):
                        gm, m, sd, s, busy = stat(x, y, w2, h2)
                        mid = np.exp(-(((y + h2 / 2) / H - 0.58) / 0.22) ** 2 - (((x + w2 / 2) / W - 0.5) / 0.45) ** 2)
                        cost = s / 62 + mid * 1.3 + (y / H) * 0.5 + w2 * h2 / W / H * 1.0 - 3.0 * size / W
                        if best is None or cost < best[0]:
                            best = (cost, cost, size, vert, ls, x, y, w2, h2, m, busy, sd)
            if best is not None and best[1] < 0.95:
                break
    if best is None:                                              # とても長い題など。いちばん小さい大きさで上に
        size = W * 0.06
        ls = splits(title)[-1]
        w, h = shape(ls, size, False)
        best = (9, 9, size, False, ls, (W - w) / 2, safe, w, h, 128, 1, 50)
        plate = False
    _, _, size, vert, ls, x, y, w, h, m, busy, sd = best
    mask = block(ls, circle, size * k, vert, kind)
    out = im.convert("RGB")
    dark = deep(face)
    X, Y = (off_x + x) * k, (b + y) * k
    want = cv["題の色"]
    col = None if want == "自動" else tuple(int(want.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
    if plate:
        pw, ph = int(w * k), int(h * k)
        light = m < 120                                            # 下の絵が暗ければ明るい札、明るければ濃い札
        bg = (251, 247, 236) if light else dark
        col = col or (dark if light else (253, 249, 238))
        sh = Image.new("L", out.size, 0)
        ImageDraw.Draw(sh).rectangle([X, Y + 0.5 * k, X + pw, Y + ph + 0.7 * k], fill=120)
        out.paste(Image.new("RGB", out.size, (12, 10, 14)), (0, 0), sh.filter(ImageFilter.GaussianBlur(1.1 * k)))
        d = ImageDraw.Draw(out)
        d.rectangle([X, Y, X + pw, Y + ph], fill=bg)
        e, t = size * 0.13 * k, max(1, int(0.22 * k))
        line_c = tuple(int(bg[i] * 0.45 + col[i] * 0.55) for i in range(3))
        d.rectangle([X + e, Y + e, X + pw - e, Y + ph - e], outline=line_c, width=t)
        mx, my = X + (pw - mask.width) / 2, Y + (ph - mask.height) / 2
    else:
        mx, my = X, Y
        col = col or ((255, 255, 255) if m < 132 else dark)
        dark_text = lum(col) < 0.25
        # 背景と同じ向きに、やわらかく明るさを寄せる(縁取りを見せずに、差だけ作る)
        pad = Image.new("L", out.size, 0)
        pad.paste(mask, (int(mx), int(my)))
        near = pad.filter(ImageFilter.MaxFilter(2 * max(1, int(0.35 * k)) + 1)).filter(ImageFilter.GaussianBlur(0.55 * k))
        wide = pad.filter(ImageFilter.GaussianBlur(size * 0.16 * k))
        strength = min(1.0, 0.35 + sd / 40 + busy * 2)
        a = np.maximum(np.asarray(near) * 0.75 * strength, np.minimum(np.asarray(wide) * 1.6, 255) * 0.62 * strength)
        glow = (255, 253, 246) if dark_text else tuple(int(v * 0.45) for v in dark)
        if copy:
            rim = pad.filter(ImageFilter.MaxFilter(2 * max(2, int(0.75 * k)) + 1))
            out.paste(Image.new("RGB", out.size, (255, 255, 255) if dark_text else (0, 0, 0)), (0, 0), rim)
        else:
            out.paste(Image.new("RGB", out.size, glow), (0, 0), Image.fromarray(a.clip(0, 255).astype(np.uint8)))
    full = Image.new("L", out.size, 0)
    full.paste(mask, (int(round(mx)), int(round(my))))
    out.paste(Image.new("RGB", out.size, col), (0, 0), full)
    rep = dict(lines=ls, vertical=vert, size_mm=round(size, 1), plate=plate, color="#%02x%02x%02x" % col,
               box_mm=[round((mx / k - off_x), 1), round(my / k - b, 1), round((mx + mask.width) / k - off_x, 1), round((my + mask.height) / k - b, 1)],
               busy=round(float(busy), 3))
    return out, rep, full


def measure_title(page, mask, dpi):
    """出来た紙面で、字の部分と、字のすぐまわり(0.3〜1.5mm)の明るさの比を、場所ごとに測る。返り値 (いちばん低い比, 中央値)"""
    k = dpi / MM
    a = lum(np.asarray(page.convert("RGB")))
    m = np.asarray(mask) > 200
    im = mask.point(lambda v: 255 if v > 20 else 0)
    odd = lambda v: 2 * max(1, int(round(v))) + 1
    near = np.asarray(im.filter(ImageFilter.MaxFilter(odd(0.3 * k)))) > 0
    far = np.asarray(im.filter(ImageFilter.MaxFilter(odd(1.5 * k)))) > 0
    ring = far & ~near
    ys, xs = np.nonzero(m)
    if not len(ys):
        return None
    step = max(4, int(5 * k))
    out = []
    for y in range(ys.min(), ys.max() + 1, step):
        for x in range(xs.min(), xs.max() + 1, step):
            t, r = m[y:y + step, x:x + step], ring[y:y + step, x:x + step]
            if t.sum() > step * step * 0.03 and r.sum() > step * step * 0.05:
                v = a[y:y + step, x:x + step]
                out.append(float(ratio(v[t].mean(), v[r].mean())))
    return (float(np.percentile(out, 5)), float(np.median(out))) if out else None
