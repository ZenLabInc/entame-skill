"""お品書きの画像(縦長 1500×2000・横長 1920×1080)。表紙の色から取った濃い地に、表紙・題・値段を主役に置く。決まっていない所は「未記入」と分かる形で出す。"""
import colorsys
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from dj_common import fit_font, font, load_image, resolve, text_w, wrap

INK, SUB, LINE = (32, 34, 44), (98, 102, 116), (214, 216, 224)
WARN = (196, 60, 46)


def accent(cover):
    """表紙の中の、広くて鮮やかな色を 1 つ選び、白い字がのる濃さにする。"""
    q = np.asarray(cover.convert("RGB").resize((90, 120)).quantize(24).convert("RGB")).reshape(-1, 3)
    cols, n = np.unique(q, axis=0, return_counts=True)
    best, top = (60, 70, 110), 0
    for col, m in zip(cols, n):
        h, l, s = colorsys.rgb_to_hls(*(col / 255))
        sat = s * (1 - abs(2 * l - 1))
        score = sat ** 1.3 * m ** 0.5 * (1 if l < 0.85 else 0.2)
        if score > top:
            best, top = tuple(col), score
    h, l, s = colorsys.rgb_to_hls(*(np.array(best) / 255))
    s = min(0.72, max(0.30, s)) if top > 1e-6 else 0
    l = min(l, 0.42)
    while True:
        rgb = colorsys.hls_to_rgb(h, l, s)
        lum = sum(w * ((v / 12.92) if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4) for w, v in zip((0.2126, 0.7152, 0.0722), rgb))
        if 1.05 / (lum + 0.05) >= 5.2 or l < 0.08:
            break
        l -= 0.02
    tint = colorsys.hls_to_rgb(h, 0.955, min(0.42, s * 0.8))
    mid = colorsys.hls_to_rgb(h, 0.86, min(0.40, s * 0.75))
    f = lambda c: tuple(int(round(v * 255)) for v in c)
    return f(rgb), f(tint), f(mid)


def price_text(v):
    if v in (None, "", "未定"):
        return None
    if isinstance(v, (int, float)) or str(v).replace(",", "").isdigit():
        n = int(str(v).replace(",", ""))
        return f"{n:,}円" if n else "無料"
    return str(v)


def items_of(c, pl):
    """品の一覧。この本と同じ題の品(または最初の、絵のない新刊)には、表紙と仕様を自動で入れる。"""
    raw = [dict(i) for i in c["お品書き"]["品"]]
    kind = {"コピー本": "コピー本", "中綴じ": "中綴じ", "無線綴じ": "無線綴じ"}[c["製本"]]
    spec = f"{c['判型']} / {pl['total']}ページ / {kind}"
    if not any(i.get("題") in (c["題"], None, "") or i.get("この本") for i in raw):
        raw.insert(0, {"種類": "新刊", "題": c["題"]})
    out, ask = [], []
    for i in raw:
        own = i.get("題") in (c["題"], None, "") or i.get("この本")
        if own:
            i["題"] = i.get("題") or c["題"]
            i["絵"] = i.get("絵") or c["表紙"]["表1"]
            i["仕様"] = i.get("仕様") or spec
            i["own"] = True
        i.setdefault("種類", "新刊" if own else "既刊")
        if price_text(i.get("値段")) is None:
            ask.append(f"「{i.get('題') or '題なし'}」の値段")
        out.append(i)
    out.sort(key=lambda i: (not i.get("own"), i["種類"] != "新刊"))
    for k, n in (("イベント", "頒布するイベントの名前"), ("日付", "頒布する日付"), ("場所", "スペースの番号(頒布の場所)")):
        if not c["お品書き"][k]:
            ask.append(n)
    return out, ask


def shadow(canvas, box, blur, alpha, dy=0, r=0):
    x0, y0, x1, y1 = [int(v) for v in box]
    m = int(blur * 3)
    s = Image.new("L", (x1 - x0 + 2 * m, y1 - y0 + 2 * m), 0)
    ImageDraw.Draw(s).rounded_rectangle([m, m, m + x1 - x0, m + y1 - y0], radius=r, fill=alpha)
    s = s.filter(ImageFilter.GaussianBlur(blur))
    canvas.paste(Image.new("RGB", s.size, (30, 28, 45)), (x0 - m, int(y0 - m + dy)), s)


def book(canvas, im, box, rtl=True, thick=5):
    """表紙の絵を、箱の中にいっぱいの大きさで、本らしい影つきで置く。"""
    x0, y0, x1, y1 = box
    s = min((x1 - x0) / im.width, (y1 - y0) / im.height)
    w, h = int(im.width * s), int(im.height * s)
    x, y = int((x0 + x1 - w) / 2), int((y0 + y1 - h) / 2)
    v = np.asarray(im.convert("RGB").resize((w, h), Image.LANCZOS)).astype(float)
    if thick:
        t = np.arange(w) if not rtl else np.arange(w)[::-1]          # 背の側の、折り筋の陰
        g = 1 - 0.16 * np.exp(-((t - w * 0.022) / (w * 0.008)) ** 2) - 0.10 * np.exp(-t / (w * 0.012))
        v = v * g[None, :, None]
    v = Image.fromarray(v.clip(0, 255).astype(np.uint8))
    shadow(canvas, (x + 4, y + 6, x + w - 2, y + h), max(6, w * 0.035), 120, w * 0.03)
    shadow(canvas, (x, y, x + w, y + h), 3, 110, 2)
    if thick:
        d = ImageDraw.Draw(canvas)
        for i in range(thick, 0, -1):
            col = 236 - (i % 2) * 22
            q = -i if rtl else i
            d.rectangle([x + q, y + i, x + w + q, y + h + i], fill=(col, col - 2, col - 8))
    canvas.paste(v, (x, y))
    return x, y, w, h


def dash(d, box, col, w):
    x0, y0, x1, y1 = box
    for x in np.arange(x0, x1, 16):
        for y in (y0, y1):
            d.line([x, y, min(x + 9, x1), y], fill=col, width=w)
    for y in np.arange(y0, y1, 16):
        for x in (x0, x1):
            d.line([x, y, x, min(y + 9, y1)], fill=col, width=w)


def badge(d, x, y, s, size, bg, fg, right=False):
    f = font(size, "bold")
    w, h = text_w(s, f) + size * 1.2, size * 1.7
    x = x - w if right else x
    d.rectangle([x, y, x + w, y + h], fill=bg)
    d.text((x + w / 2, y + h / 2), s, font=f, fill=fg, anchor="mm")
    return w, h


def face(c, i, covers):
    if i.get("own") and "表1" in covers:
        return covers["表1"]
    if i.get("絵"):
        return load_image(resolve(c, i["絵"]))
    return None


def palette(cover, want=None):
    """(濃い地の色, 目立たせる色, 地の上の字の色)。want を渡すと、その色を地にする。"""
    from dj_title import lum, ratio
    if want:
        bg = want
        cream = (255, 250, 238) if lum(bg) < 0.3 else (28, 26, 30)
    else:
        r, g, b = accent(cover)[0]
        h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if np.asarray(cover.convert("HSV").resize((60, 80)))[..., 1].mean() < 16:      # 白黒の表紙は、色を作らず墨色に
            h, s = 0.62, 0.16
        bg = tuple(int(v * 255) for v in colorsys.hls_to_rgb(h, 0.155, min(s, 0.62)))
        cream = (255, 250, 238)
    q = np.asarray(cover.convert("RGB").resize((180, 240), Image.BOX).quantize(48).convert("RGB")).reshape(-1, 3)      # 細い物の色も残す
    cols, n = np.unique(q, axis=0, return_counts=True)
    hb = colorsys.rgb_to_hls(*(np.array(bg) / 255))[0]
    best, top = None, 0
    for col, m in zip(cols, n):
        h, l, s = colorsys.rgb_to_hls(*(col / 255))
        sat = s * (1 - abs(2 * l - 1))
        far = min(abs(h - hb), 1 - abs(h - hb)) * 2
        score = sat ** 1.5 * m ** 0.25 * (0.10 + far)
        if sat > 0.22 and score > top:
            best, top = (h, l, s), score
    if best is None:
        return bg, (244, 214, 140) if lum(bg) < 0.3 else (150, 40, 30), cream
    h, l, s = best
    l, s = max(l, 0.60), max(0.80, min(s, 0.95))
    rgb = lambda: tuple(int(v * 255) for v in colorsys.hls_to_rgb(h, l, s))
    if lum(bg) < 0.3:
        while ratio(lum(rgb()), lum(bg)) < 6.5 and l < 0.9:
            l += 0.02
    else:
        l = 0.4
        while ratio(lum(rgb()), lum(bg)) < 5 and l > 0.05:
            l -= 0.02
    return bg, rgb(), cream


def ground(cover, bg, size):
    """地:表紙を大きくぼかして、濃い色に沈めたもの。べた塗りより奥行きが出る。"""
    w, h = size
    s = max(w / cover.width, h / cover.height) * 1.15
    im = cover.convert("RGB").resize((max(2, int(cover.width * s / 24)), max(2, int(cover.height * s / 24))), Image.BOX).filter(ImageFilter.GaussianBlur(3.2))
    im = im.resize((int(cover.width * s), int(cover.height * s)), Image.BICUBIC)
    x, y = (im.width - w) // 2, (im.height - h) // 3
    a = np.asarray(im.crop((x, y, x + w, y + h))).astype(np.float32) / 255
    g = np.array(bg, np.float32) / 255
    out = g * (0.80 + 0.75 * a.mean(-1, keepdims=True)) * 0.86 + a * g.max() * 0.28
    n = np.random.default_rng(5).normal(0, 0.006, (h, w, 1))
    return Image.fromarray(((out + n).clip(0, 1) * 255).astype(np.uint8))


def phrase(s, f, width):
    """説明の文を、ことばの切れ目で折り返し、行の長さをそろえる。"""
    chunks = re.findall(r"[^ぁ-ゖ、。!?!?」)\s]+[ぁ-ゖー]*[、。!?!?」)]*\s?|[ぁ-ゖー]+[、。!?!?」)]*\s?|.", s.strip())

    def lay(w):
        out, cur = [], ""
        for c in chunks:
            if cur and text_w(cur + c.rstrip(), f) > w:
                out.append(cur)
                cur = ""
            cur += c
        return out + [cur]
    if any(text_w(c, f) > width for c in chunks):
        return wrap(s, f, width)
    n, w = len(lay(width)), width
    while w > width * 0.5 and len(lay(w * 0.97)) == n:
        w *= 0.97
    return [t.strip() for t in lay(w)]


def blankbox(d, x, y, s, size, right=False, center=False):
    f = font(size, "bold")
    w, h = text_w(s, f) + size * 1.1, size * 1.75
    x = x - w if right else x - w / 2 if center else x
    d.rectangle([x, y, x + w, y + h], fill=(255, 255, 255))
    dash(d, [x, y, x + w, y + h], WARN, 3)
    d.text((x + w / 2, y + h / 2), s, font=f, fill=WARN, anchor="mm")
    return w, h


def price_w(v, size):
    s = price_text(v)
    if s is None:
        return size * 2.6
    if s.endswith("円") and s[0].isdigit():
        return text_w(s[:-1], font(size, "bold")) + size * 0.06 + text_w("円", font(size * 0.42, "bold"))
    return text_w(s, font(size * 0.62, "bold"))


def price(d, x, base, v, size, col, width, right=False):
    """値段。base=字の下の線。width に入る大きさまで小さくする。"""
    s = price_text(v)
    while size > 20 and price_w(v, size) > width:
        size *= 0.96
    w = price_w(v, size)
    x = x - w if right else x
    if s is None:
        blankbox(d, x, base - size * 0.80, "値段 未記入", size * 0.36)
    elif s.endswith("円") and s[0].isdigit():
        f = font(size, "bold")
        d.text((x, base), s[:-1], font=f, fill=col, anchor="ls")
        d.text((x + text_w(s[:-1], f) + size * 0.06, base), "円", font=font(size * 0.42, "bold"), fill=col, anchor="ls")
    else:
        d.text((x, base), s, font=font(size * 0.62, "bold"), fill=col, anchor="ls")
    return size


def title_mask(title, vert, wmax, hmax, smax):
    """題の組み。入る中でいちばん大きくなる行の分け方を選ぶ。"""
    from dj_title import line, splits
    best = None
    for ls in splits(title or "(題が未記入)"):
        ms = [line(s, "mincho", 100, vert) for s in ls]
        lead = 40 if vert else 30
        w = sum(m.width for m in ms) + lead * (len(ms) - 1) if vert else max(m.width for m in ms)
        h = max(m.height + (50 * k if len(ms) > 1 else 0) for k, m in enumerate(ms)) if vert else sum(m.height for m in ms) + lead * (len(ms) - 1)
        size = min(smax, 100 * wmax / w, 100 * hmax / h)
        if best is None or size > best[0] * 1.12:
            best = (size, ls)
    size, ls = best
    ms = [line(s, "mincho", size, vert) for s in ls]
    lead = size * (0.40 if vert else 0.30)
    if vert:
        W = sum(m.width for m in ms) + lead * (len(ms) - 1)
        H = max(m.height + (size * 0.5 * k if len(ms) > 1 else 0) for k, m in enumerate(ms))
        out = Image.new("L", (int(W) + 2, int(H) + 2), 0)
        x = out.width
        for k, m in enumerate(ms):
            x -= m.width
            out.paste(m, (int(x), int(size * 0.5 * k) if len(ms) > 1 else 0))
            x -= lead
    else:
        out = Image.new("L", (int(max(m.width for m in ms)) + 2, int(sum(m.height for m in ms) + lead * (len(ms) - 1)) + 2), 0)
        y = 0
        for m in ms:
            out.paste(m, (0, int(y)))
            y += m.height + lead
    return out


def head(cv, d, c, x0, x1, y, pop, cream):
    """上の段:イベント・日付は左、スペースは右に大きく。返り値=段の下の y"""
    m = c["お品書き"]
    sp = m["場所"]
    sw = 0
    d.text((x1, y + 14), "スペース", font=font(25, "bold"), fill=cream, anchor="rm")
    if sp:
        f = fit_font(str(sp), "bold", 100, (x1 - x0) * 0.46)
        d.text((x1, y + 126), str(sp), font=f, fill=pop, anchor="rs")
        sw = text_w(str(sp), f)
    else:
        sw, _ = blankbox(d, x1, y + 44, "未記入", 46, right=True)
    room = x1 - x0 - max(sw, 140) - 60
    if m["イベント"]:
        d.text((x0, y + 52), m["イベント"], font=fit_font(m["イベント"], "bold", 50, room), fill=cream, anchor="ls")
    else:
        blankbox(d, x0, y, "イベント 未記入", 30)
    if m["日付"]:
        d.text((x0, y + 122), m["日付"], font=fit_font(m["日付"], "bold", 46, room), fill=cream, anchor="ls")
    else:
        blankbox(d, x0, y + 72, "日付 未記入", 30)
    d.rectangle([x0, y + 154, x1, y + 156], fill=pop)
    return y + 156


def samples(cv, d, c, pages, x0, x1, top, bottom, cream, left=False):
    """見本のページを 2 枚、大きく。右綴じなら右から並べる。返り値=使った左端の x"""
    rtl = c["綴じ"] == "右綴じ"
    pages = pages[:2]
    if not pages:
        return x1
    gap = 26
    r = pages[0].width / pages[0].height
    h = bottom - top
    w = min(h * r, (x1 - x0 - gap * (len(pages) - 1)) / len(pages))
    h = w / r
    total = w * len(pages) + gap * (len(pages) - 1)
    xs = x0 if left else x1 - total
    for i, im in enumerate(pages):
        j = len(pages) - 1 - i if rtl else i
        x = int(xs + j * (w + gap))
        shadow(cv, (x, top, x + w, top + h), 12, 150, 7)
        cv.paste(im.convert("RGB").resize((int(w), int(h)), Image.LANCZOS), (x, int(top)))
    return xs


def cards(cv, d, c, its, covers, box, pop, bg, size, cols):
    """ほかの品(既刊・グッズ)。"""
    x0, y0, x1, y1 = box
    rows = -(-len(its) // cols)
    gap = size * 0.7
    w, h = (x1 - x0 - gap * (cols - 1)) / cols, (y1 - y0 - gap * (rows - 1)) / rows
    paper = (252, 248, 238)
    for n, i in enumerate(its):
        x, y = x0 + (n % cols) * (w + gap), y0 + (n // cols) * (h + gap)
        shadow(cv, (x, y, x + w, y + h), 12, 90, 5)
        d.rectangle([x, y, x + w, y + h], fill=paper)
        p = size * 0.5
        im = face(c, i, covers)
        iw = min((h - 2 * p) * 0.72, w * 0.36)
        if im is not None:
            book(cv, im, (x + p, y + p, x + p + iw, y + h - p), c["綴じ"] == "右綴じ", 2)
        else:
            dash(d, [x + p, y + p, x + p + iw, y + h - p], WARN, 2)
            d.text((x + p + iw / 2, y + h / 2), "絵なし", font=font(size * 0.5), fill=WARN, anchor="mm")
        tx, right = x + p * 2 + iw, x + w - p
        _, bh = badge(d, tx, y + p, i["種類"], size * 0.46, bg, (255, 255, 255))
        yy = y + p + bh + size * 0.28
        ps = min(size * 1.9, h * 0.36)
        room = y + h - p - ps - yy - size * 0.2
        f = font(size * 0.92, "mincho")
        ls = wrap(i.get("題") or "(題が未記入)", f, right - tx)
        while f.size > 12 and (len(ls) > 2 or len(ls) * f.size * 1.25 > room or (len(ls) == 2 and len(ls[-1]) == 1)):
            f = font(f.size * 0.94, "mincho")
            ls = wrap(i["題"] or "(題が未記入)", f, right - tx)
        for s in ls:
            d.text((tx, yy), s, font=f, fill=INK, anchor="lt")
            yy += f.size * 1.25
        if i.get("仕様") and yy + size * 0.6 < y + h - p - ps:
            f = fit_font(i["仕様"], "regular", size * 0.46, right - tx)
            d.text((tx, yy + size * 0.08), i["仕様"], font=f, fill=SUB, anchor="lt")
        if cols == 1:                                               # 1 品だけなら横に広いので、値段を右に大きく
            price(d, right - size * 0.4, y + h / 2 + size * 0.95, i.get("値段"), size * 2.6, bg, (right - tx) * 0.45, right=True)
        else:
            price(d, tx, y + h - p, i.get("値段"), ps, bg, right - tx)


def text_block(d, i, x0, x1, y0, y1, size, cream, pop):
    """仕様と説明。箱の中で縦のまん中に置く。"""
    while True:
        f, g = font(size), fit_font(i.get("仕様") or "", "bold", size * 0.84, x1 - x0)
        ls = phrase(i["説明"], f, x1 - x0) if i.get("説明") else []
        h = (size * 1.6 if i.get("仕様") else 0) + len(ls) * size * 1.72
        if h <= y1 - y0 or size < 18:
            break
        size *= 0.94
    y = y0 + max(0, (y1 - y0 - h) / 2)
    if i.get("仕様"):
        d.text((x0, y), i["仕様"], font=g, fill=pop, anchor="lt")
        y += size * 1.75
    for s in ls:
        if y + size > y1 + 4:
            break
        d.text((x0, y), s, font=f, fill=cream, anchor="lt")
        y += size * 1.72


def make_menu(c, pl, covers, trims, out):
    its, ask = items_of(c, pl)
    m = c["お品書き"]
    hero, rest = its[0], its[1:]
    rtl = c["綴じ"] == "右綴じ"
    hi = face(c, hero, covers)
    ref = hi or (trims[min(trims)] if trims else Image.new("RGB", (71, 100), "#667"))
    want = None
    if m["色"] != "自動":
        from dj_cover import hex_rgb
        want = hex_rgb(m["色"])
    bg, pop, cream = palette(ref, want)
    by = {p["name"]: p["phys"] for p in pl["all"]}
    names = [str(n) for n in m["見本のページ"]]
    lost = [n for n in names if n not in by]
    if lost:
        ask.append(f"見本のページ「{'・'.join(lost)}」が本文の中に見つからない(絵のファイル名から拡張子を取った名前で書く)")
    pick = [by[n] for n in names if n in by] or [p["phys"] for p in pl["body"] if p["kind"] == "絵"][:2]
    pages = [trims[p] for p in pick]
    if len(pages) > 2:
        ask.append("見本のページは大きく見せるため、はじめの 2 枚だけを載せた")
    files = []
    title = hero.get("題")
    for name, (Wd, Hd) in (("oshinagaki_tate.png", (1500, 2000)), ("oshinagaki_yoko.png", (1920, 1080))):
        cv = ground(ref, bg, (Wd, Hd))
        d = ImageDraw.Draw(cv)
        tall = Hd > Wd
        M = 70 if tall else 60
        foot = 66 if m["ひとこと"] else 0
        bottom = Hd - M - foot
        if tall:
            top = head(cv, d, c, M, Wd - M, 62, pop, cream) + 44
            n = min(len(rest), 4)
            card_h = (236 if n <= 3 else 440) if n else 0
            samp_h = (560 if hero.get("説明") or len(pages) > 1 else 440) if not n else 400 if n <= 3 else 330
            y1 = bottom - (card_h + 40 if n else 0) - samp_h - 44       # 表紙の下の端
            hb = (M, top, M + 850, y1)
            if hi is not None:
                s = min((hb[2] - hb[0]) / hi.width, (hb[3] - hb[1]) / hi.height)
                bx = book(cv, hi, (M, top, M + hi.width * s, top + hi.height * s), rtl, 7)
                cx, cb = bx[0] + bx[2], bx[1] + bx[3]
            else:
                blankbox(d, (hb[0] + hb[2]) / 2, (hb[1] + hb[3]) / 2, "表紙の絵がありません", 34, center=True)
                cx, cb = hb[2], hb[3]
            # 右の列:札・題(縦組み)・値段
            L, R = cx + 56, Wd - M
            bw, bh = badge(d, L, top, hero["種類"], 42, pop, bg)
            ps = 190
            ty = top + bh + 34
            tm = title_mask(title, True, R - L, cb - ps - 60 - ty, 200)
            cv.paste(Image.new("RGB", tm.size, cream), (int(R - tm.width - max(0, (R - L - tm.width) / 2)), int(ty)), tm)
            price(d, R, cb, hero.get("値段"), ps, pop, R - L, right=True)
            # 下の段:見本 2 枚と、仕様・説明
            y2 = cb + 48
            sb = bottom - (card_h + 40 if n else 0)
            xs = samples(cv, d, c, pages, M, Wd - M, y2, sb, cream)
            if xs - M > 260:
                d.text((M, y2), c["サークル名"], font=fit_font(c["サークル名"] or " ", "bold", 46, xs - M - 50), fill=cream, anchor="lt")
                text_block(d, hero, M, xs - 46, y2 + 84, sb - 44, 35, cream, pop)
                if pages:
                    d.text((M, sb - 4), "中身の見本(右から読みます)" if rtl else "中身の見本(左から読みます)", font=font(23), fill=cream, anchor="lb")
            if n:
                cards(cv, d, c, rest[:n], covers, (M, bottom - card_h, Wd - M, bottom), pop, bg, 40 if n != 3 else 34, n if n <= 3 else 2)
        else:
            n = min(len(rest), 3)
            hb = (M, M, M + 700, bottom)
            if hi is not None:
                s = min((hb[2] - hb[0]) / hi.width, (hb[3] - hb[1]) / hi.height)
                bx = book(cv, hi, (M, M, M + hi.width * s, M + hi.height * s), rtl, 7)
                cx = bx[0] + bx[2]
            else:
                blankbox(d, (hb[0] + hb[2]) / 2, (hb[1] + hb[3]) / 2, "表紙の絵がありません", 34, center=True)
                cx = hb[2]
            L, R = cx + 64, Wd - M
            top = head(cv, d, c, L, R, M - 8, pop, cream) + 36
            card_h = 236 if n else 0
            low = bottom - (card_h + 36 if n else 0)
            # 見本 2 枚を右に、左に札・題・説明・値段
            r = pages[0].width / pages[0].height if pages else 0.7
            k2 = min(2, max(1, len(pages)))
            share_w = (0.62 if not n else 0.50) if k2 == 2 else (0.44 if not n else 0.30)
            sh = min(low - top, ((R - L) * share_w - 26 * (k2 - 1)) / k2 / r)
            xs = samples(cv, d, c, pages, L + (R - L) * (1 - share_w), R, top, top + sh, cream)
            rr = xs - 44
            _, bh = badge(d, L, top, hero["種類"], 34, pop, bg)
            if c["サークル名"]:
                d.text((rr, top + bh / 2), c["サークル名"], font=fit_font(c["サークル名"], "bold", 30, rr - L - 150), fill=cream, anchor="rm")
            tm = title_mask(title, False, rr - L, (low - top) * (0.40 if not n else 0.36), 150 if not n else 112)
            ty = top + bh + 30
            cv.paste(Image.new("RGB", tm.size, cream), (int(L), int(ty)), tm)
            ps = 170 if not n else 130
            base = low
            ps = price(d, L, base, hero.get("値段"), ps, pop, rr - L)
            text_block(d, hero, L, rr, ty + tm.height + 26, base - ps - 10, 31, cream, pop)
            if n:
                cards(cv, d, c, rest[:n], covers, (L, bottom - card_h, R, bottom), pop, bg, 36 if n < 3 else 29, n)
        if m["ひとこと"]:
            d.text((Wd / 2, Hd - M + 8 - 14), m["ひとこと"], font=fit_font(m["ひとこと"], "regular", 27, Wd - 2 * M), fill=cream, anchor="mm")
        cv.save(out / name)
        files.append(str(out / name))
    if len(rest) > 4:
        ask.append(f"品が {len(its)} 個ある。縦長は 5 個、横長は 4 個までしか載らないので、分けて作るか減らす")
    return files, ask
