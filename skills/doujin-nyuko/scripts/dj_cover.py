"""表紙(表1・背・表4 を 1 枚)・コピー本の面付け・確認用の一覧。"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from dj_common import MM, SHEETS, fit_font, font, gutter, px, resolve, spine_mm, text_w, vertical_text
from dj_pages import compose, margins
from dj_title import set_title


def cover_order(binding, inside=False):
    """表紙を開いて外側から見た時の、左からの並び。
    右綴じの本は、表1 を正面に見ると背が右にある。背の向こうへ開くので、右隣が表4。"""
    out = ["表1", "背", "表4"] if binding == "右綴じ" else ["表4", "背", "表1"]
    if inside:                                  # 裏返して内側から見ると左右が逆になる
        out = [{"表1": "表2", "表4": "表3", "背": "背"}[k] for k in out[::-1]]
    return out


def hex_rgb(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def build_cover(c, W, H, b, dpi, body_n, inside=False):
    """返り値 (画像, 報告)。画像の幅 = 仕上がり幅×2+背幅+塗り足し×2。"""
    cv = c["表紙"]
    names = ("表2", "表3") if inside else ("表1", "表4")
    spine, calc = spine_mm(c, body_n)
    total = W * 2 + spine
    mode = "RGB"
    canvas = Image.new(mode, (px(total + 2 * b, dpi), px(H + 2 * b, dpi)), "white")
    order = cover_order(c["綴じ"], inside)
    rep = dict(order=order, spine_mm=round(spine, 3), spine_calc_mm=round(calc, 3), faces={}, spine_text=False)
    k = dpi / MM
    edges = {}
    xs = [0.0, b + W, b + W + spine, total + 2 * b]
    for i, name in ((0, order[0]), (2, order[2])):
        left = i == 0
        shape = (b, 0) if left else (0, b)
        w_px = int(round(xs[i + 1] * k)) - int(round(xs[i] * k))
        if cv[name]:
            im, r = compose(resolve(c, cv[name]), W, H, b, dpi, mode, cv["合わせ方"], cv["元の絵の塗り足しmm"],
                            float(c["安全な範囲mm"]), shape=shape)
            rep["faces"][name] = r
            if name == "表1" and cv["題を載せる"] and c["題"]:
                im, rep["title"], m = set_title(im, c, W, H, shape[0], b, dpi)
                rep["_mask"] = (m, int(round(xs[i] * k)))
        else:
            im = Image.new(mode, (px(W + b, dpi), px(H + 2 * b, dpi)), "white")
            rep["faces"][name] = None
        if im.size != (w_px, canvas.height):
            im = im.resize((w_px, canvas.height), Image.LANCZOS)
        canvas.paste(im, (int(round(xs[i] * k)), 0))
        a = np.asarray(im)
        strip = a[:, -max(2, px(1.0, dpi)):] if left else a[:, :max(2, px(1.0, dpi))]
        edges[i] = strip.mean(axis=1)
    if spine > 0:
        p0, p1 = int(round(xs[1] * k)), int(round(xs[2] * k))
        if cv["背の色"] == "自動":                   # 両どなりの端の色を、縦にならしてつなぐ
            def smooth(v):
                n = max(3, px(8, dpi))
                q = np.pad(v, ((n, n), (0, 0)), "edge").cumsum(0)
                return (q[2 * n:] - q[:-2 * n]) / (2 * n)
            t = np.linspace(0, 1, max(1, p1 - p0))[None, :, None]
            sp = smooth(edges[0])[:, None] * (1 - t) + smooth(edges[2])[:, None] * t
            sp = Image.fromarray(sp.clip(0, 255).astype(np.uint8))
        else:
            sp = Image.new(mode, (max(1, p1 - p0), canvas.height), hex_rgb(cv["背の色"]))
        canvas.paste(sp, (p0, 0))
        want = cv["背の字"]
        if not inside and want not in ("なし", False) and c["題"]:
            if spine < 3:
                rep["spine_note"] = f"背幅 {spine:.2f}mm は 3mm より細いので、背に字を入れない"
            else:
                lum = np.asarray(sp.convert("L")).mean()
                col = (255, 255, 255) if lum < 150 else (28, 28, 36)
                size = min(spine * 0.62, 6.5) * k
                top, bottom = (b + H * 0.08) * k, (b + H * 0.93) * k
                cap = vertical_text(c["サークル名"], "bold", size * 0.62, col + (255,)) if c["サークル名"] else None
                room = bottom - top - (cap.height + size if cap else 0)
                while len(c["題"]) * size * 1.06 > room:
                    size *= 0.95
                t = vertical_text(c["題"], "bold", size, col + (255,))
                cx = (p0 + p1) / 2
                canvas.paste(t, (int(round(cx - t.width / 2)), int(top)), t)
                if cap:
                    canvas.paste(cap, (int(round(cx - cap.width / 2)), int(bottom - cap.height)), cap)
                rep["spine_text"] = True
    rep["W"], rep["folds"] = total, ([W, W + spine] if spine > 0 else [W])
    return canvas, rep


# ---------------------------------------------------------------- コピー本の面付け
def imposition(n, binding):
    """中綴じの面付け。[(紙, 面, 左のページ, 右のページ)]。n は 4 の倍数。"""
    out = []
    for s in range(n // 4):
        lo, hi = 2 * s + 1, n - 2 * s
        front, back = (lo, hi), (hi - 1, lo + 1)                    # 右綴じ
        if binding == "左綴じ":
            front, back = front[::-1], back[::-1]
        out += [(s + 1, "おもて", *front), (s + 1, "うら", *back)]
    return out


def impose(c, trims, W, H, dpi, long_edge=False):
    """trims[phys]=仕上がりの大きさの画像。返り値 [(画像, 紙, 面, 左, 右)]"""
    n = max(trims)
    out = []
    for s, side, l, r in imposition(n, c["綴じ"]):
        a, b2 = trims[l], trims[r]
        mode = "L" if a.mode == b2.mode == "L" else "RGB"
        sheet = Image.new(mode, (px(W * 2, dpi), px(H, dpi)), "white")
        sheet.paste(a.convert(mode), (0, 0))
        sheet.paste(b2.convert(mode), (sheet.width - b2.width, 0))
        if long_edge and side == "うら":
            sheet = sheet.transpose(Image.ROTATE_180)
        out.append((sheet, s, side, l, r))
    return out


# ---------------------------------------------------------------- 確認用の一覧
C_TRIM, C_BLEED, C_SAFE, C_TEXT = (226, 40, 60), (40, 130, 220), (20, 160, 90), (245, 150, 0)


def _dash(d, box, col, w):
    x0, y0, x1, y1 = box
    n = 7 * w
    for x in np.arange(x0, x1, n * 1.7):
        for y in (y0, y1):
            d.line([x, y, min(x + n, x1), y], fill=col, width=w)
    for y in np.arange(y0, y1, n * 1.7):
        for x in (x0, x1):
            d.line([x, y, x, min(y + n, y1)], fill=col, width=w)


def guide_page(im, W, H, b, safe, width, left_b=None, right_b=None, lines=2, text=()):
    """塗り足し込みの絵に、仕上がり線・塗り足し・安全な範囲・字らしいものを重ねる。"""
    lb, rb = b if left_b is None else left_b, b if right_b is None else right_b
    k = width / (W + lb + rb)
    v = im.convert("RGB").resize((width, int(round((H + 2 * b) * k))), Image.LANCZOS)
    trim = (lb * k, b * k, (lb + W) * k, (b + H) * k)
    veil = Image.new("L", v.size, 95)
    ImageDraw.Draw(veil).rectangle(trim, fill=0)
    v.paste(Image.new("RGB", v.size, (190, 215, 245)), (0, 0), veil)
    d = ImageDraw.Draw(v)
    for x0, y0, x1, y1 in text:
        bad = min(x0, y0, W - x1, H - y1) < 3
        d.rectangle([(lb + x0) * k, (b + y0) * k, (lb + x1) * k, (b + y1) * k], outline=C_TRIM if bad else C_TEXT, width=lines)
    d.rectangle([0, 0, v.width - 1, v.height - 1], outline=C_BLEED, width=lines)
    d.rectangle(trim, outline=C_TRIM, width=lines)
    _dash(d, ((lb + safe) * k, (b + safe) * k, (lb + W - safe) * k, (b + H - safe) * k), C_SAFE, max(1, lines - 1) if lines > 2 else lines)
    return v


def legend(d, x, y, size, title, text=True):
    d.text((x, y), title, font=font(size * 1.25, "bold"), fill=(30, 34, 48), anchor="lm")
    x += text_w(title, font(size * 1.25, "bold")) + size * 2
    for col, s in ((C_BLEED, "塗り足しの端"), (C_TRIM, "仕上がり線(ここで切る)"), (C_SAFE, "安全な範囲"), (C_TEXT, "字らしいもの(赤=端に近すぎる)"))[:4 if text else 3]:
        d.line([x, y, x + size * 1.6, y], fill=col, width=max(3, int(size / 5)))
        d.text((x + size * 2, y), s, font=font(size), fill=(60, 64, 78), anchor="lm")
        x += size * 2 + text_w(s, font(size)) + size * 1.5


def guides(c, items, W, H, b, out, per=12):
    """items: [(phys, 見出し, 画像)]。見開きの並び(右綴じなら右が先)で一覧にする。"""
    safe = float(c["安全な範囲mm"])
    rtl = c["綴じ"] == "右綴じ"
    by = {p: (n, im, t) for p, n, im, t in items}
    spreads, p = [], min(by) - (min(by) % 2)
    while p <= max(by):
        spreads.append((p, p + 1))                                  # 偶数が先(右綴じなら右)
        p += 2
    files, cols, pw = [], 3, 300
    rows_per = max(1, per // 2 // cols)
    chunk = cols * rows_per
    ph = int(round((H + 2 * b) * pw / (W + 2 * b)))
    for s in range(0, len(spreads), chunk):
        part = spreads[s:s + chunk]
        rows = -(-len(part) // cols)
        sw = pw * 2 + 8
        im = Image.new("RGB", (cols * sw + (cols + 1) * 36, 84 + rows * (ph + 52) + 16), (240, 242, 247))
        d = ImageDraw.Draw(im)
        legend(d, 36, 42, 17, "見開きで確認")
        for i, (a, z) in enumerate(part):
            col = i % cols
            col = cols - 1 - col if rtl else col
            x, y = 36 + col * (sw + 36), 84 + i // cols * (ph + 52)
            for q in (a, z):
                right = (q == a) == rtl
                qx = x + (pw + 8 if right else 0)
                if q in by:
                    n, page, txt = by[q]
                    im.paste(guide_page(page, W, H, b, safe, pw, text=txt), (qx, y))
                    d.text((qx + pw / 2, y + ph + 18), n, font=font(16, "bold"), fill=(50, 54, 70), anchor="mm")
        f = out / f"guide_{s // chunk + 1:02d}.png"
        im.save(f)
        files.append(str(f))
    return files


def cover_guide(c, im, rep, W, H, b, path, label="表紙(外側)"):
    tot = rep["W"]
    k = 1500 / (tot + 2 * b)
    v = im.convert("RGB").resize((1500, int((H + 2 * b) * k)), Image.LANCZOS)
    out = Image.new("RGB", (1640, v.height + 190), (240, 242, 247))
    d0 = ImageDraw.Draw(v)
    d0.rectangle([0, 0, v.width - 1, v.height - 1], outline=C_BLEED, width=2)
    d0.rectangle([b * k, b * k, (b + tot) * k, (b + H) * k], outline=C_TRIM, width=2)
    safe = float(c["安全な範囲mm"])
    sp = rep["spine_mm"]
    for x in (0, W + sp):
        _dash(d0, ((b + x + safe) * k, (b + safe) * k, (b + x + W - safe) * k, (b + H - safe) * k), C_SAFE, 2)
    out.paste(v, (70, 80))
    d = ImageDraw.Draw(out)
    legend(d, 70, 40, 17, label, False)
    y = 80 + v.height
    for name, x0, x1 in ((rep["order"][0], 0, W), (rep["order"][1], W, W + sp), (rep["order"][2], W + sp, tot)):
        a, z = 70 + (b + x0) * k, 70 + (b + x1) * k
        if name == "背":
            if sp > 0:
                for q in (a, z):
                    d.line([q, 66, q, y + 12], fill=(120, 60, 200), width=2)
            d.text(((a + z) / 2, y + 72), f"背 {sp:.2f}mm" if sp > 0 else "折り目(背なし)", font=font(21, "bold"), fill=(120, 60, 200), anchor="mm")
            d.line([(a + z) / 2, y + 16, (a + z) / 2, y + 56], fill=(120, 60, 200), width=2)
        else:
            d.text(((a + z) / 2, y + 34), f"{name}  {W:g}mm", font=font(22, "bold"), fill=(30, 34, 48), anchor="mm")
    out.save(path)


def edge_bands(c, items, W, H, b, out):
    """hashi_check.png:端まで絵があるページの、四辺の帯だけを大きく並べた絵。字や大事な物が切れないかを目で見るため。"""
    deep, width = 13.0, 1640                                       # 仕上がり線から内側へ見せる幅(mm)
    files, rows = [], []
    for name, im in items:
        kx, ky = im.width / (W + 2 * b), im.height / (H + 2 * b)
        v = im.convert("RGB")
        band = [("天(上)", v.crop((0, 0, v.width, int((b + deep) * ky))), W, 0),
                ("地(下)", v.crop((0, v.height - int((b + deep) * ky), v.width, v.height)), W, 1),
                ("左(右へ90度回した)", v.crop((0, 0, int((b + deep) * kx), v.height)).transpose(Image.ROTATE_270), H, 0),
                ("右(右へ90度回した)", v.crop((v.width - int((b + deep) * kx), 0, v.width, v.height)).transpose(Image.ROTATE_270), H, 1)]
        rows.append((name, band))
    per = 4
    for s in range(0, len(rows), per):
        part = rows[s:s + per]
        cell = (width - 3 * 30) // 2
        hs = [max(int(t.height * cell / t.width) for _, t, _, _ in r[1][:2]) + max(int(t.height * cell / t.width) for _, t, _, _ in r[1][2:]) + 130 for r in part]
        im = Image.new("RGB", (width, 78 + sum(hs)), (240, 242, 247))
        d = ImageDraw.Draw(im)
        d.text((30, 40), "端の確認", font=font(24, "bold"), fill=(30, 34, 48), anchor="lm")
        x = 160
        for col, t in ((C_TRIM, "ここで切れる"), (C_SAFE, "5mm 内側。字・顔・大事な物は、緑の線より内側にあるか")):
            d.line([x, 40, x + 34, 40], fill=col, width=4)
            d.text((x + 44, 40), t, font=font(19), fill=(60, 64, 78), anchor="lm")
            x += 70 + text_w(t, font(19))
        y = 78
        for (name, band), hh in zip(part, hs):
            d.text((30, y + 18), name, font=font(24, "bold"), fill=(30, 34, 48), anchor="lm")
            yy = y + 36
            for r in (0, 2):
                top = yy
                for q in (0, 1):
                    label, t, length, far = band[r + q]
                    h = int(t.height * cell / t.width)
                    t = t.resize((cell, h), Image.LANCZOS)
                    k = cell / (length + 2 * b)
                    dd = ImageDraw.Draw(t)
                    # 帯の中で、紙の外がどちら側か(上の帯と、90 度回した右の辺…)
                    outer_top = far == 0
                    for mm, col, lw in ((b, C_TRIM, 3), (b + 5, C_SAFE, 2)):
                        v = mm * k if outer_top else h - mm * k
                        dd.line([0, v, cell, v], fill=col, width=lw)
                        for u in (mm * k, cell - mm * k):
                            dd.line([u, 0, u, h], fill=col, width=lw)
                    X = 30 + q * (cell + 30)
                    d.text((X, top + 10), label, font=font(15), fill=(96, 100, 116), anchor="lm")
                    im.paste(t, (X, top + 22))
                    yy = max(yy, top + 22 + h + 10)
            y += hh
        f = out / ("hashi_check.png" if s == 0 else f"hashi_check_{s // per + 1}.png")
        im.save(f)
        files.append(str(f))
    return files
