"""点検。作った PDF を開き直し、置かれた絵の画素と箱の数字から測る(設定の値を写して OK にしない)。
設定から使うのは「こうなっているはず」の側だけ。"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import dj_common as dc
from dj_common import MM, NOTICE, SIZES, all_text, drop_weak, gutter, label, load_image, paper, save_json
from dj_pages import HID_MM, VIS_MM, digit_font, nombre_spots
from dj_pdf import PT, read_pdf
from dj_title import measure_title

TOL = 0.15                                                     # 寸法の許し幅(mm)


def trim_box(p, w, h):
    """仕上がりの箱(pt)。TrimBox がなく、紙面が仕上がりより大きければ、中央に置いてあると見る。"""
    if p.trim:
        return p.trim
    mw, mh = mm_box(p.media)
    ex, ey = max(0, (mw - w) / 2) * PT, max(0, (mh - h) / 2) * PT
    return [p.media[0] + ex, p.media[1] + ey, p.media[2] - ex, p.media[3] - ey] if max(ex, ey) < 12 * PT else p.media


class Report:
    def __init__(self):
        self.rows = []

    def add(self, item, level, got, want="", pages=None):
        self.rows.append({"項目": item, "結果": level, "測った値": got, "基準": want, "ページ": pages or []})

    def each(self, item, bad, ok, want, n):
        """bad=[(ページ, 結果, 説明)]"""
        if not bad:
            self.add(item, "OK", ok, want)
            return
        lv = "NG" if any(b[1] == "NG" for b in bad) else "注意"
        head = "/".join(f"{p}:{t}" for p, _, t in bad[:8]) + (f" ほか {len(bad) - 8} ページ" if len(bad) > 8 else "")
        self.add(item, lv, head, want, [b[0] for b in bad])


def mm_box(r):
    return (r[2] - r[0]) / PT, (r[3] - r[1]) / PT


def thumb(im, n=40):
    a = np.asarray(im.convert("L").resize((n, int(n * 1.414)), Image.BOX)).astype(float)
    return a


def corr(a, b):
    a, b = a - a.mean(), b - b.mean()
    d = np.sqrt((a * a).sum() * (b * b).sum())
    if d < 1e-6:
        return 1.0 if abs(a.std() - b.std()) < 1 else 0.0
    return float((a * b).sum() / d)


def measure(page, W, H, src, dpi=90, span=(0.90, 1.12), seek=False, bilevel=False, hint=None, skip=None):
    """出来た紙面(仕上がりの大きさ)と元の絵を重ね、どの倍率・どのずれで置かれているかを探す。
    返り値 (1px が何 mm か, 左右のずれ mm, 天地のずれ mm, 一致度)"""
    k = dpi / MM
    a = np.asarray(page.convert("L").resize((int(W * k), int(H * k)), Image.LANCZOS)).astype(np.float32)
    g = load_image(src, "L")
    if bilevel:                                                   # 2 値の本は、元の絵も白黒にしてから比べる
        g = g.point(lambda v: 255 if v >= 128 else 0)
    base = max(W / g.width, H / g.height)
    small = min(1.0, 3 * W * k / g.width)                         # 先に 3 倍の細かさまで縮めておく(何度も縮め直すため)
    if small < 1:
        full = g.width
        g = g.resize((int(round(g.width * small)), int(round(g.height * small))), Image.LANCZOS)
        small = g.width / full
    ch, cw = int(a.shape[0] * 0.33), int(a.shape[1] * 0.33)
    cy, cx = a.shape[0] // 2, a.shape[1] // 2
    win = a[cy - ch:cy + ch, cx - cw:cx + cw]
    best = (-2, 1, 0, 0)
    if skip:                                                       # 題を載せた所は、元の絵と違うので比べない
        sx0, sy0, sx1, sy1 = [int(v * k) for v in skip]
        ya, yb = max(0, sy0 - cy + ch - 4), max(0, sy1 - cy + ch + 4)
        xa, xb = max(0, sx0 - cx + cw - 4), max(0, sx1 - cx + cw + 4)
        keep = np.ones(win.shape, bool)
        keep[ya:yb, xa:xb] = False
        if keep.mean() < 0.25:
            keep[:] = True
    else:
        keep = None

    def score(s, reach, step, ox=0, oy=0):
        nonlocal best
        z = g.resize((max(8, int(round(g.width * base / small * s * k))), max(8, int(round(g.height * base / small * s * k)))), Image.LANCZOS)
        m = np.full((a.shape[0] + 80, a.shape[1] + 80), 255, np.float32)
        z = np.asarray(z).astype(np.float32)
        y, x = (m.shape[0] - z.shape[0]) // 2, (m.shape[1] - z.shape[1]) // 2
        sy, sx = max(0, -y), max(0, -x)
        part = z[sy:sy + m.shape[0], sx:sx + m.shape[1]]
        m[max(0, y):max(0, y) + part.shape[0], max(0, x):max(0, x) + part.shape[1]] = part
        my, mx = m.shape[0] // 2, m.shape[1] // 2
        for dy in range(-reach + oy, reach + oy + 1, step):
            for dx in range(-reach + ox, reach + ox + 1, step):
                p = m[my + dy - ch:my + dy + ch, mx + dx - cw:mx + dx + cw]
                if p.shape == win.shape:
                    c = corr(p[::2, ::2], win[::2, ::2]) if keep is None else corr(p[keep], win[keep])
                    if c > best[0]:
                        best = (c, s, dx, dy)
    if hint:                                                       # 置いたはずの場所から探し始める(合っているかは画素で決まる)
        hs, hx, hy = hint
        for q in (0.995, 1.0, 1.005):
            score(hs / base * q, 2, 1, int(round(-hx * k)), int(round(-hy * k)))
    for s in np.arange(span[0], span[1], 0.01):
        score(s, 0, 1)
    if best[0] < 0.9:
        for s in np.arange(0.55, 1.3, 0.025):
            score(s, 0, 1)
        score(best[1], 14, 2)
    if seek:                                                      # 似た色が続く絵は、ずれていても一致度が高いので、ずれも必ず探す
        score(best[1], 16, 2)
        for q in (best[1] - 0.02, best[1] + 0.02):
            score(q, 3, 1, best[2], best[3])
    s0 = best[1]
    for s in np.arange(s0 - 0.01, s0 + 0.0101, 0.0025):
        score(s, 1, 1, best[2], best[3])
    c, s, dx, dy = best
    return base * s, -dx / k, -dy / k, c


# ---------------------------------------------------------------- ノンブルを画素から読む
_T = {}


def _shape(a):
    return np.asarray(Image.fromarray(a.astype(np.uint8) * 255).resize((14, 22), Image.BOX)).astype(float) / 255


def _templates():
    if not _T:
        f = digit_font(8, 300)
        for ch in "0123456789":
            x0, y0, x1, y1 = f.getbbox(ch)
            im = Image.new("L", (x1 - x0 + 8, y1 - y0 + 8), 0)
            ImageDraw.Draw(im).text((4 - x0, 4 - y0), ch, font=f, fill=255)
            a = np.asarray(im) > 127
            ys, xs = np.nonzero(a)
            a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
            _T[ch] = (_shape(a), a.shape[1] / a.shape[0])
    return _T


def digits(gray, box, k, hmin, hmax):
    """box(mm)の中の、白に囲まれた数字の形を探す。[(字, x, y, 高さ mm, 一致度)]"""
    x0, y0 = int(max(0, box[0]) * k), int(max(0, box[1]) * k)
    a = np.asarray(gray)[y0:int(box[3] * k), x0:int(box[2] * k)]
    if a.size == 0:
        return []
    dark = a < 118
    out = []
    for bx0, by0, bx1, by1, n in label(dark):
        h, w = (by1 - by0) / k, (bx1 - bx0) / k
        if not hmin <= h <= hmax or not 0.15 * h <= w <= 1.05 * h:
            continue
        r = max(1, int(0.22 * k))
        ring = a[max(0, by0 - r):by1 + r, max(0, bx0 - r):bx1 + r]
        inner = (by1 - by0) * (bx1 - bx0)
        if (ring > 190).sum() < (ring.size - inner) * 0.80:
            continue
        s = dark[by0:by1, bx0:bx1]
        z = _shape(s)
        best = max(((1 - np.abs(z - t).mean() * 2 - abs(w / h - r2) * 0.8, ch) for ch, (t, r2) in _templates().items()))
        if best[0] > 0.60:
            out.append((best[1], (x0 + (bx0 + bx1) / 2) / k, (y0 + (by0 + by1) / 2) / k, h, best[0]))
    return out


def read_nombre(gray, W, H, k, c, phys, label_):
    """(見えるノンブル, 隠しノンブル)。それぞれ (文字列, 高さ, 仕上がり線までの mm) か None。"""
    (vx, vy), (hx, hy), g = nombre_spots(c, phys, W, H)
    ds = [d for d in digits(gray, (3, vy - 5, W - 3, H), k, 2.2, 3.8)]
    vis = None
    if ds:
        rows = []
        for d in ds:
            for r in rows:
                if abs(r[0][2] - d[2]) < 0.5 and min(abs(q[1] - d[1]) for q in r) < 3.4:
                    r.append(d)
                    break
            else:
                rows.append([d])
        for r in rows:
            r.sort(key=lambda q: q[1])
        row = max(rows, key=lambda r: ("".join(q[0] for q in r) == str(label_), np.mean([q[4] for q in r]) - abs(r[0][2] - vy) * 0.2))
        vis = ("".join(q[0] for q in row), min(q[3] for q in row), H - max(q[2] + q[3] / 2 for q in row), float(np.mean([q[1] for q in row])), float(np.mean([q[2] for q in row])))
    # 隠しノンブル:ノド側の幅 7mm を天から地まで探す(どこに置いたかは、設定から写さない)
    hb = (W - 7, 4, W, H - 4) if g == "right" else (0, 4, 7, H - 4)
    ds = sorted(digits(gray, hb, k, 1.2, 3.4), key=lambda q: q[2])
    runs = []
    for q in ds:
        for r in runs:
            if abs(r[-1][1] - q[1]) < 0.8 and 0 < q[2] - r[-1][2] < 1.9 * r[-1][3]:
                r.append(q)
                break
        else:
            runs.append([q])
    hid = None
    if runs:
        want = str(label_)
        def rank(r):                                              # 数字の形・大きさ・ページの数字との一致
            return ("".join(q[0] for q in r) == want, np.mean([q[4] for q in r]) - abs(r[0][3] - HID_MM) * 0.2)
        col = max(runs, key=rank)
        edge = min((W - q[1] if g == "right" else q[1]) for q in col) - 0.8
        if np.mean([q[4] for q in col]) > 0.66:
            hid = ("".join(q[0] for q in col), min(q[3] for q in col), edge, np.mean([q[1] for q in col]), np.mean([q[2] for q in col]))
    return vis, hid


# ---------------------------------------------------------------- 本文 1 ページずつ
def _hint(rep, W, H):
    if not rep or "offset_mm" not in rep:
        return None
    s, (ox, oy), (w, h) = rep["scale_mm_per_px"], rep["offset_mm"], rep["src_px"]
    return s, ox + w * s / 2 - W / 2, oy + h * s / 2 - H / 2


def check_pages(rp, sheets, pages, c, W, H, b, has_bleed, where, title_box=None):
    """sheets=[読み戻した紙面(塗り足し込み)]、pages=build の記録(並びの期待値)"""
    full = 349 / (1 + 2 * max(b, 3) / min(W, H) + 0.002)              # 仕上がり 350dpi の絵を、塗り足しまで拡大した時の値
    use_vis, use_hid = c["ノンブル"]["見える"], c["ノンブル"]["隠し"]
    skip = set(c["点検"]["字を見ない"])
    safe = float(c["安全な範囲mm"])
    srcs = {p["phys"]: thumb(load_image(p["src"], "L")) for p in pages if p["src"]}
    order, bleed, nb, hb, dpi_bad, text_bad, gut_bad, dpis, cuts = [], [], [], [], [], [], [], [], []
    read = []
    for im, p in zip(sheets, pages):
        name = f"{p['label']}ページ" if p["label"] is not None else p["name"]
        k = im.width / (W + 2 * b)
        t = im.crop([int(round(v * k)) for v in (b, b, b + W, b + H)])
        gray = t.convert("L")
        # 並び:いちばん似ている元の絵が、そこに来るはずの絵か
        if p["src"]:
            th = thumb(gray)
            sc = {q: corr(th, s) for q, s in srcs.items()}
            top = max(sc, key=sc.get)
            if sc[p["phys"]] < sc[top] - 0.01 or sc[p["phys"]] < 0.45:
                other = next(q for q in pages if q["phys"] == top)
                order.append((name, "NG", f"「{p['name']}」のはずが「{other['name']}」に見える(一致 {sc[p['phys']]:.2f} と {sc[top]:.2f})"))
            else:
                s, dx, dy, cc = measure(t, W, H, p["src"], bilevel=c["色"] == "2値" and p["kind"] == "絵",
                                        hint=_hint(p["rep"], W, H), skip=title_box if p["kind"] == "表1" else None)
                e = MM / s
                if cc <= 0.8:
                    order.append((name, "注意", f"元の絵とぴったり重ならない(一致 {cc:.2f})。一覧の絵で見る"))
                else:
                    dpis.append((e, name))
                    if e < full:
                        dpi_bad.append((name, "NG" if e < 150 else "注意", f"{e:.0f}dpi"))
                    sw, sh = load_image(p["src"], "L").size
                    cuts.append((name, sw * s / 2 - W / 2 + abs(dx), sh * s / 2 - H / 2 + abs(dy)))
        elif p["kind"] == "白" and np.asarray(gray)[: int(gray.height * 0.7), int(gray.width * .2):int(gray.width * .8)].min() < 200:
            order.append((name, "NG", "白ページのはずなのに絵がある"))
        # 塗り足し:仕上がり線のすぐ内側に絵があるのに、塗り足しの外の端が白い所
        if has_bleed:
            a = np.asarray(im.convert("L"))
            w1, w0, e = max(2, int(0.8 * k)), int(round(b * k)), max(2, int(0.5 * k))
            for side, arr in (("左", a), ("右", a[:, ::-1]), ("天", a.T), ("地", a.T[:, ::-1])):
                inner = arr[w0:-w0, w0 + 1:w0 + 1 + w1].min(1) < 225
                outer = arr[w0:-w0, :e].min(1) > 246
                if (inner & outer).mean() > 0.04 and (inner & outer).sum() / inner.sum() > 0.5:
                    bleed.append((name, "NG", f"{side}の塗り足しが白い({(inner & outer).mean() * 100:.0f}%)"))
        # ノンブル
        if p["label"] is not None:
            vis, hid = read_nombre(gray, W, H, k, c, p["phys"], p["label"])
            want = str(p["label"])
            read.append((want, vis and vis[0], hid and hid[0]))
            if use_vis and (not vis or vis[0] != want):
                nb.append((name, "NG", "読めない・ない" if not vis else f"「{vis[0]}」と読めた"))
            elif use_vis and vis[2] < 2.9:
                nb.append((name, "注意", f"仕上がり線まで {vis[2]:.1f}mm"))
            if use_hid and (not hid or hid[0] != want):
                hb.append((name, "NG", "読めない・ない" if not hid else f"「{hid[0]}」と読めた"))
            elif use_hid and hid[1] < 1.95:
                hb.append((name, "NG", f"高さ {hid[1]:.1f}mm"))
            elif use_hid and hid[2] < 0.2:
                hb.append((name, "NG", "仕上がり線にかかる"))
        # 字らしいもの(ノンブルの所は、白にも黒にも見えない灰色で消してから探す)
        if p["kind"] == "白":
            continue
        z = im.convert("L")
        if p["label"] is not None:
            d = ImageDraw.Draw(z)
            (vx, vy), _, g = nombre_spots(c, p["phys"], W, H)
            n = len(str(p["label"]))
            if use_vis and vis:
                vx, vy = vis[3], vis[4]
                d.rectangle([(b + vx - 1.5 * n) * k, (b + vy - 2.2) * k, (b + vx + 1.5 * n) * k, (b + vy + 2.2) * k], fill=160)
            if use_hid and hid:
                hx, hy = hid[3], hid[4]
                d.rectangle([(b + hx - 1.4) * k, (b + hy - 1.7 * n - 0.6) * k, (b + hx + 1.4) * k, (b + hy + 1.7 * n + 0.6) * k], fill=160)
        g = gutter(p["phys"], c["綴じ"])
        worst, gw = {}, 99
        art = _edge_art(im, W, H, b)
        boxes = all_text(z, W + 2 * b)
        strong, weak = drop_weak(boxes) if art else (boxes, [])
        for x0, y0, x1, y1 in weak:                                # 絵の中の小さな 1 つの形は、字と言い切れない
            if min(x0 - b, W + b - x1, y0 - b, H + b - y1) < 2.9 and 0 < (x0 + x1) / 2 - b < W and 0 < (y0 + y1) / 2 - b < H and p["name"] not in skip:
                text_bad.append((name, "注意", "端に小さな形がある(字でなければよい)"))
                break
        for x0, y0, x1, y1 in strong:
            x0, x1, y0, y1 = x0 - b, x1 - b, y0 - b, y1 - b
            if not (0 < (x0 + x1) / 2 < W and 0 < (y0 + y1) / 2 < H):
                continue
            for s, v in (("左", x0), ("右", W - x1), ("天", y0), ("地", H - y1)):
                worst[s] = min(worst.get(s, 99), v)
        gs = "右" if g == "right" else "左"
        for s, v in worst.items():
            if v < safe - 0.05:
                lv = "NG" if v < 2.9 else "注意"
                if p["name"] in skip:
                    lv = "注意"
                t2 = f"{s}の線の外へ {-v:.1f}mm 出る=切れる" if v < 0 else f"{s}の線まで {v:.1f}mm"
                text_bad.append((name, lv, t2 + ("(人が見て外した)" if p["name"] in skip else "")))
            if s == gs and safe - 0.05 <= v < float(c["ノドの余裕mm"]) and c["製本"] == "無線綴じ":
                gut_bad.append((name, "注意", f"ノドまで {v:.1f}mm"))
    n = len(sheets)
    rp.each(f"{where}のページの順番", order, f"{len(srcs)} 枚とも、元の絵と同じ順", "出来た紙面と元の絵を見比べて一致", n)
    if has_bleed:
        rp.each("塗り足しに絵があるか", bleed, f"{n} ページとも、端まで絵がある所は塗り足しまで続いている", f"四辺 {b:g}mm", n)
    labels = [r[0] for r in read]
    rng = f"{labels[0]}〜{labels[-1]}" if labels else "なし"
    if use_vis:
        rp.each("見えるノンブル", nb, f"{len(read)} ページの数字を読み取り、{rng} の連番", "全ページ・連番・仕上がり線の内側", n)
    if use_hid:
        rp.each("隠しノンブル", hb, f"{len(read)} ページの数字を読み取り、{rng} の連番(ノド側・高さ 2mm 以上・線の内側)", "全ページ・黒・高さ 2mm 以上・仕上がり線の内側", n)
    if not (use_vis or use_hid):
        rp.add("ノンブル", "NG", "見える・隠しの両方が切ってある", "全ページに必要(ノンブルのない本は受けない印刷所が多い)")
    if dpis:
        lo, hi = min(dpis), max(dpis)
        rp.each("元の絵の実効解像度", dpi_bad, f"{lo[0]:.0f}〜{hi[0]:.0f}dpi",
                "350dpi 以上(塗り足しへの拡大で下がる約 3% は見込む。150dpi 未満はこのスキルの目安で NG)。紙面は引きのばして解像度をそろえているが、細かさは元の絵のまま", n)
    rp.each("字らしいものと仕上がり線", text_bad, "見つけた字の中に、端に近いものはない(見つけきれない字がある)", f"{safe:g}mm 以上内側(3mm 未満は NG)。OCR ではないので一覧の絵でも見る", n)
    full_art = [f"{p['label']}ページ" if p["label"] is not None else p["name"] for im, p in zip(sheets, pages)
                if p["kind"] not in ("白", "奥付") and _edge_art(im, W, H, b)]
    if full_art:
        rp.add("端まで絵があるページの字", "注意", "・".join(full_art) + " は、絵に重なった字を機械では見つけきれない。hashi_check.png で、端から 5mm の中に字・顔がないかを目で見る",
               "人の目で確かめる(この行は、見つからなくても必ず出す)", full_art)
    if gut_bad:
        rp.each("字らしいものとノド", gut_bad, "", f"ノドから {c['ノドの余裕mm']:g}mm 以上(厚い本ほど、開いても読みにくい)", n)
    return cuts


def _edge_art(im, W, H, b):
    """仕上がり線のすぐ内側まで、白でない絵が来ているか(出来た紙面で見る)。"""
    a = np.asarray(im.convert("L"))
    k = im.width / (W + 2 * b)
    t = a[int(round(b * k)):int(round((b + H) * k)), int(round(b * k)):int(round((b + W) * k))]
    e = max(2, int(0.8 * k))
    return max((t[:, :e].min(1) < 235).mean(), (t[:, -e:].min(1) < 235).mean(), (t[:e].min(0) < 235).mean(), (t[-e:].min(0) < 235).mean()) > 0.03


def check_title(rp, out, m, im, dpi, x0=0.0, y0=0.0):
    """表紙に載せた題。出来た PDF の画素で、字と、字のすぐまわりの明るさの比を測る。im は塗り足し込みの表紙。"""
    f = out / ".work" / "title_mask.png"
    if not m.get("title") or not f.exists():
        return
    mask = Image.open(f)
    off = m["title"]["mask_x"]
    if im.size[1] != mask.size[1]:
        im = im.resize((int(round(im.width * mask.height / im.height)), mask.height), Image.LANCZOS)
    part = im.crop((off, 0, off + mask.width, mask.height))
    r = measure_title(part, mask, m["title"]["mask_dpi"])
    if r:
        lo, mid = r
        lv = "OK" if lo >= 4.5 else "注意" if lo >= 3 else "NG"
        t = m["title"]
        rp.add("表紙の題の読みやすさ", lv, f"字とまわりの明るさの比 いちばん低い所で {lo:.1f}・まん中 {mid:.1f}(字の大きさ {t['size_mm']}mm・{'縦' if t['vertical'] else '横'}組み{'・札つき' if t['plate'] else ''})",
               "4.5 以上(3 未満は背景に溶けて読めない)")


def check_boxes(rp, name, ps, want_w, want_h, b, marks):
    bad = []
    for i, p in enumerate(ps, 1):
        mw, mh = mm_box(p.media)
        if p.rotate:
            bad.append((f"{i}枚目", "NG", f"{p.rotate} 度の回転がついている"))
        if p.trim is None:
            bad.append((f"{i}枚目", "NG" if min(abs(mw - want_w - 2 * b), abs(mw - want_w)) > TOL or (b and mw < want_w + 2 * b - TOL) else "注意", f"TrimBox がない(紙面 {mw:.1f}×{mh:.1f}mm)"))
            continue
        tw, th = mm_box(p.trim)
        if abs(tw - want_w) > TOL or abs(th - want_h) > TOL:
            bad.append((f"{i}枚目", "NG", f"仕上がり {tw:.2f}×{th:.2f}mm"))
        bl = p.bleed or p.media
        sides = [(p.trim[0] - bl[0]) / PT, (p.trim[1] - bl[1]) / PT, (bl[2] - p.trim[2]) / PT, (bl[3] - p.trim[3]) / PT]
        if min(sides) < b - TOL or max(sides) > b + TOL:
            bad.append((f"{i}枚目", "NG", f"塗り足しの箱 {min(sides):.2f}mm"))
        if not marks and (abs(mw - want_w - 2 * b) > TOL or abs(mh - want_h - 2 * b) > TOL):
            bad.append((f"{i}枚目", "NG", f"紙面 {mw:.2f}×{mh:.2f}mm"))
        if marks and p.paths < 8:
            bad.append((f"{i}枚目", "NG", "トンボの線がない"))
        for m, x in p.images:                                   # 絵が塗り足しの箱を覆っているか
            x0, x1 = sorted((m[4], m[4] + m[0] + m[2]))
            y0, y1 = sorted((m[5], m[5] + m[1] + m[3]))
            if x0 > bl[0] + 0.4 or y0 > bl[1] + 0.4 or x1 < bl[2] - 0.4 or y1 < bl[3] - 0.4:
                bad.append((f"{i}枚目", "NG", "絵が塗り足しの端まで届いていない"))
        if not p.images:
            bad.append((f"{i}枚目", "NG", "絵が入っていない"))
    ok = f"{len(ps)} 枚とも 仕上がり {want_w:.2f}×{want_h:g}mm" + (f"+塗り足し {b:g}mm(紙面 {mm_box(ps[0].media)[0]:.2f}×{mm_box(ps[0].media)[1]:.2f}mm)" if b else "")
    rp.each(f"{name}の寸法", bad, ok + ("・トンボの線あり" if marks else ""), f"仕上がり {want_w:.2f}×{want_h:g}mm・塗り足し {b:g}mm", len(ps))


def check_common(rp, name, ps, reader, want_color, want_dpi, home=False):
    fonts = [f for p in ps for f in p.fonts]
    miss = sorted({f[0] for f in fonts if not f[1]})
    rp.add(f"{name}のフォント", "NG" if miss else "OK", "埋め込みなし:" + "・".join(miss) if miss else
           ("フォントは使っていない(字も絵の中に入れてある)" if not fonts else f"{len(set(fonts))} 種類とも埋め込みあり"), "全部埋め込み、または使わない")
    cols = set().union(*[p.color() for p in ps]) if ps else set()
    if home:                                                      # 家や店の機械で刷る物なので、印刷所の色の決まりは関係ない
        pass
    elif want_color == "カラー":
        rp.add(f"{name}の色", "注意" if "RGB" in cols else "OK", "・".join(sorted(cols)) +
               ("。印刷は CMYK なので、鮮やかな青・緑・ピンクはくすむ。RGB のまま受けるかは印刷所に確かめる" if "RGB" in cols else ""), "印刷所の指定(RGB か CMYK)")
    else:
        rp.add(f"{name}の色", "OK" if cols <= {want_color} else "NG", "・".join(sorted(cols)), want_color)
    d = [v for p in ps for v in p.image_dpi()]
    if d:
        rp.add(f"{name}の紙面の解像度", "OK" if min(d) >= want_dpi - 2 else "NG", f"{min(d):.0f}dpi で並べてある", f"{want_dpi}dpi 以上")
    if reader.is_encrypted:
        rp.add(f"{name}の鍵", "NG", "パスワードがかかっている", "かけない")


# ---------------------------------------------------------------- 表紙
def check_cover(rp, out, m, c, W, H, b, body_count):
    if not m["cover"]:
        rp.add("表紙", "注意", "表紙の絵の指定がないので、表紙の PDF を作っていない", "表1・背・表4 を 1 枚")
        return
    tc, tb = paper(c, "表紙")[0], paper(c, "本文")[0]
    want = c["紙"]["背幅mm"]
    if want is None:
        want = tc * 2 + body_count / 2 * tb if c["製本"] == "無線綴じ" else 0.0
    for fn, marks in (("hyoshi.pdf", False), ("hyoshi_tombo.pdf", True)):
        if fn not in m["files"].values():
            continue
        if not (out / fn).exists():
            rp.add("表紙の PDF", "NG", f"{fn} がない", "")
            continue
        ps, rd = read_pdf(out / fn)
        tag = "表紙(トンボあり)" if marks else "表紙"
        box = trim_box(ps[0], 2 * W + want, H)
        spine = mm_box(box)[0] - 2 * W
        how = f"{tc}×2+{body_count}÷2×{tb}" if c["製本"] == "無線綴じ" and c["紙"]["背幅mm"] is None else ("中綴じなので背なし" if c["製本"] == "中綴じ" else "指定")
        rp.add(f"{tag}の背幅", "OK" if abs(spine - want) <= TOL else "NG", f"{spine:.2f}mm(表紙の幅 {mm_box(box)[0]:.2f}mm から逆算)",
               f"{want:.2f}mm({how})")
        check_boxes(rp, tag, ps, 2 * W + want, H, b, marks)
        if marks and "hyoshi.pdf" in m["files"].values():
            continue
        check_common(rp, tag, ps, rd, "カラー", 350)
        dpi = 150
        im = ps[0].render(box, dpi)
        k = dpi / MM
        order = ["表1", "表4"] if c["綴じ"] == "右綴じ" else ["表4", "表1"]
        check_title(rp, out, m, ps[0].render(ps[0].bleed or ps[0].media), 350)
        src = {n: str(dc.resolve(c, c["表紙"][n])) for n in ("表1", "表4") if c["表紙"][n]}
        bad, shift = [], []
        for i, n in enumerate(order):
            x = 0 if i == 0 else W + want
            face = im.crop([int(round(v * k)) for v in (x, 0, x + W, H)])
            if n not in src:
                bad.append((n, "注意", "絵の指定がなく白いまま"))
                continue
            sc = {q: corr(thumb(face), thumb(load_image(s, "L"))) for q, s in src.items()}
            if sc[n] < max(sc.values()) - 0.005 or sc[n] < 0.35:
                bad.append((n, "NG", f"{'左' if i == 0 else '右'}に {max(sc, key=sc.get)} が来ている"))
                continue
            s, dx, dy, cc = measure(face, W, H, src[n], seek=True, hint=_hint((m["cover"]["faces"] or {}).get(n), W, H),
                                    skip=m["title"]["box_mm"] if n == "表1" and m.get("title") else None)
            if cc <= 0.8:
                bad.append((n, "注意", "元の絵と重ならず、ずれを測れない"))
            else:
                shift.append((n, dx, MM / s))
                if abs(dx) > 1.0:
                    bad.append((n, "NG", f"横に {dx:+.1f}mm ずれている(背の幅が合っていない)"))
        rp.each("表1・背・表4 の並び", bad, f"左から {order[0]}・背・{order[1]}({c['綴じ']})" +
                ("、横のずれ " + "・".join(f"{n} {d:+.1f}mm" for n, d, _ in shift) if shift else ""),
                "右綴じは左が表1、左綴じは左が表4。面の中心が合う", 2)
        for n, _, e in shift:
            if e < 349 / (1 + 6 / W + 0.002):
                rp.add(f"{n}の絵の実効解像度", "NG" if e < 150 else "注意", f"{e:.0f}dpi", "350dpi 以上")
        if want > 0.2:
            full = ps[0].render(box, 350).convert("L")
            kk = 350 / MM
            a = np.asarray(full.crop((int((W + 0.15) * kk), 0, max(int((W + 0.15) * kk) + 2, int((W + want - 0.15) * kk)), full.height))).astype(float)
            q = np.abs(np.diff(a, axis=0))
            busy = float((q > 45).mean()) * 100
            if want < 3:
                rp.add("背の字", "NG" if busy > 0.25 else "OK", f"背に字らしい形が{'ある' if busy > 0.25 else 'ない'}(急な明暗 {busy:.2f}%)", "背幅 3mm 未満は、背に字を入れない")
            else:
                cols = np.nonzero((q > 45).mean(0) > 0.002)[0]
                if len(cols):
                    l, r = cols.min() / kk + 0.15, want - cols.max() / kk - 0.15
                    rp.add("背の字", "OK" if min(l, r) > 0.4 else "注意", f"字から折り目まで 左 {l:.1f}mm・右 {r:.1f}mm", "左右に余裕(背は 1mm ほどずれることがある)")
                else:
                    rp.add("背の字", "注意", "背に字がない", f"背幅 {want:.1f}mm なので字を入れられる(任意)")
        z = im.convert("L")
        near = []
        for i, n in enumerate(order):
            x = 0 if i == 0 else W + want
            f = z.crop([int(round(v * k)) for v in (x, 0, x + W, H)])
            v = min([min(x0, y0, W - x1, H - y1) for x0, y0, x1, y1 in drop_weak(all_text(f, W))[0]] or [99])
            if v < float(c["安全な範囲mm"]) - 0.05 and n not in c["点検"]["字を見ない"]:
                near.append((n, "NG" if v < 2.9 else "注意", f"線まで {max(0, v):.1f}mm"))
        rp.each("表紙の字らしいもの", near, "端に近い字らしいものはない", "5mm 以上内側(3mm 未満は NG)", 2)


# ---------------------------------------------------------------- コピー本:実際に折る順に並べ直す
def fold(ps, W, H, binding, long_edge, dpi=350):
    """両面に刷って重ね、二つ折りにした時に、めくって出てくる順の絵を返す。"""
    sides = []
    for i, p in enumerate(ps):
        im = p.render(p.trim or p.media, dpi)
        if long_edge and i % 2:
            im = im.transpose(Image.ROTATE_180)                 # 長辺でひっくり返すと、うらは上下が逆に付く
        h = im.width // 2
        sides.append((im.crop((0, 0, h, im.height)), im.crop((im.width - h, 0, im.width, im.height))))
    sheets = [(sides[i], sides[i + 1]) for i in range(0, len(sides) - 1, 2)]
    a = []
    r = binding == "右綴じ"
    for f, bk in sheets:                                         # 外の紙から中へ
        a += [f[0], bk[1]] if r else [f[1], bk[0]]
    for f, bk in sheets[::-1]:                                   # 中の紙から外へ
        a += [bk[0], f[1]] if r else [bk[1], f[0]]
    return a


def check(out):
    out = Path(out)
    m = json.loads((out / "build.json").read_text(encoding="utf-8"))
    c = m["config"]
    dc.use_fonts(c)
    _T.clear()
    W, H = SIZES[c["判型"]]
    b = float(c["塗り足しmm"])
    rp = Report()
    copy = c["製本"] == "コピー本"
    pages = m["pages"]
    files = m["files"]
    cuts = []
    if copy:
        for fn, long_edge in (("mentsuke_tanpen.pdf", False), ("mentsuke_chohen.pdf", True)):
            if not (out / fn).exists():
                rp.add("面付け", "NG", f"{fn} がない", "")
                continue
            ps, rd = read_pdf(out / fn)
            tag = "面付け(長辺綴じ用)" if long_edge else "面付け(短辺綴じ用)"
            got = len(ps)
            rp.add(f"{tag}の枚数", "OK" if got % 2 == 0 and got * 2 == len(pages) else "NG", f"{got // 2} 枚({got} 面・{got * 2} ページ分)", f"{len(pages)} ページ=両面 {-(-len(pages) // 4)} 枚")
            check_boxes(rp, tag, ps, W * 2, H, 0, False)
            seq = fold(ps, W, H, c["綴じ"], long_edge)
            if long_edge:
                srcs = {p["phys"]: thumb(Image.open(out / p["file"]).convert("L")) for p in pages}
                bad = []
                for im, p in zip(seq, pages):
                    if p["kind"] == "白":                          # 白ページ同士は見分けられないので、白いことだけ見る
                        if thumb(im).mean() < 250:
                            bad.append((p["name"], "NG", "白ページのはずなのに絵がある"))
                        continue
                    sc = {q: corr(thumb(im), s) for q, s in srcs.items()}
                    if sc[p["phys"]] < max(sc.values()) - 0.02:
                        bad.append((p["name"], "NG", "折った時の順が違う"))
                rp.each("折った時のページ順(長辺綴じ)", bad, f"{len(seq)} ページとも順どおり・上下も合う", "1 から順に並ぶ", len(seq))
            else:
                check_common(rp, tag, ps, rd, "カラー" if any("RGB" in p.color() for p in ps) else c["色"], 350, home=True)
                if len(seq) == len(pages):
                    k0 = seq[0].width / W                             # 題を測る形は塗り足し込みなので、同じ大きさの紙に置く
                    full = Image.new("RGB", (int(round((W + 2 * b) * k0)), int(round((H + 2 * b) * k0))), "white")
                    full.paste(seq[0], (int(round(b * k0)), int(round(b * k0))))
                    check_title(rp, out, m, full, 350)
                    cuts = check_pages(rp, seq, pages, c, W, H, 0, False, "折った時",
                                       (m.get("title") or {}).get("box_mm"))
        total = len(pages)
        rp.add("ページ数", "OK" if total % 4 == 0 else "NG", f"全 {total} ページ", "4 の倍数(二つ折りの紙 1 枚で 4 ページ)")
    else:
        body_count = None
        for fn, marks in (("honbun.pdf", False), ("honbun_tombo.pdf", True)):
            if fn not in files.values():
                continue
            if not (out / fn).exists():
                rp.add("本文の PDF", "NG", f"{fn} がない", "")
                continue
            ps, rd = read_pdf(out / fn)
            tag = "本文(トンボあり)" if marks else "本文"
            check_boxes(rp, tag, ps, W, H, b, marks)
            check_common(rp, tag, ps, rd, c["色"], c["解像度dpi"])
            if body_count is None:
                body_count = len(ps)
                tot = body_count + 4
                exp = len(pages)
                if body_count != exp:
                    rp.add("本文の枚数", "NG", f"{body_count} 枚", f"{exp} 枚")
                if c["製本"] == "中綴じ":
                    lv, w = ("OK" if tot % 4 == 0 else "NG"), "中綴じは 4 の倍数"
                else:
                    lv = "NG" if tot % 2 else "注意" if tot % 4 or tot < 20 else "OK"
                    w = "偶数。4 の倍数だけの印刷所もある。無線綴じは 20 ページ未満に向かない"
                add = f"(あと {-tot % 4} ページで 4 の倍数)" if tot % 4 else ""
                rp.add("ページ数", lv, f"総 {tot} ページ(表紙 4+本文 {body_count}){add}", w)
                sh = [p.render(p.bleed or p.media) for p in ps]
                # 塗り足しの箱がない PDF でも、紙面の大きさから余白を測って、同じ目盛りで見る
                cuts = check_pages(rp, [pad_to(s, W, H, b, p) for s, p in zip(sh, ps)], pages, c, W, H, b, True, "本文")
        check_cover(rp, out, m, c, W, H, b, body_count or len(pages))
    first = [p for p in pages if p["label"] is not None]
    if first:
        want = first[0]["phys"]
        if first[0]["label"] % 2 != want % 2:
            rp.add("ノンブルの始まり", "注意", f"本文の 1 枚目が {first[0]['label']}", "右綴じ・左綴じとも、本文の 1 枚目は奇数がふつう(表紙を 1〜2 と数えて 3 から)")
    col = [p for p in pages if p["kind"] == "奥付"]
    if not col:
        rp.add("奥付", "注意", "奥付のページを作っていない(絵の中にあるなら問題なし)", "発行日・発行者・連絡先・印刷所")
    else:
        miss = [k for k in ("発行日", "発行者", "連絡先", "印刷所") if not str(c["奥付"][k]).strip() and not (k == "印刷所" and copy)]
        miss += [] if c["題"] else ["題"]
        rp.add("奥付", "注意" if miss else "OK", "未記入:" + "・".join(miss) if miss else f"{col[0]['label']} ページ。発行日・発行者・連絡先・印刷所がそろっている", "頒布の前に埋める")
    for which, name, t in dc.paper_unknown(c):
        hard = c["製本"] == "無線綴じ" and c["紙"]["背幅mm"] is None
        if copy:
            continue
        rp.add(f"{which}の紙の厚さ", "NG" if hard else "注意", f"「{name}」の厚さは未確定。仮の {t}mm で計算した" + ("ので、背幅は仮の値" if hard else "(中綴じなので背幅には使わない)" if c["製本"] == "中綴じ" else ""),
               f"出す印刷所の数字を「紙.{which}の厚さmm」か「紙.背幅mm」に書く")
    res = dict(rows=rp.rows, count={k: sum(r["結果"] == k for r in rp.rows) for k in ("OK", "注意", "NG")},
               cuts=[dict(ページ=n, 左右mm=round(x, 2), 天地mm=round(y, 2)) for n, x, y in cuts], notice=NOTICE)
    save_json(out / "report.json", res)
    (out / "report.md").write_text(markdown(m, c, res), encoding="utf-8")
    return res


def pad_to(im, W, H, b, p):
    """読み戻した紙面を「仕上がり+塗り足し b」の大きさに置き直す。塗り足しが足りない分は白。"""
    box = p.bleed or p.media
    t = trim_box(p, W, H)
    k = im.width / ((box[2] - box[0]) / PT)
    want = int(round((W + 2 * b) * k)), int(round((H + 2 * b) * k))
    ox, oy = b * k - (t[0] - box[0]) / PT * k, b * k - (box[3] - t[3]) / PT * k
    if abs(ox) < 1.5 and abs(oy) < 1.5 and abs(im.width - want[0]) <= 2 and abs(im.height - want[1]) <= 2:
        return im
    o = Image.new(im.mode, want, "white")
    o.paste(im, (int(round(ox)), int(round(oy))))
    return o


def markdown(m, c, res):
    n = res["count"]
    mark = {"OK": "OK", "注意": "**注意**", "NG": "**NG**"}
    esc = lambda s: str(s).replace("|", "/").replace("\n", " ")
    L = [f"# 点検:{c['題'] or '(題なし)'}", "", f"OK {n['OK']}・注意 {n['注意']}・NG {n['NG']}(出来た PDF を開き直して測った値)", "",
         "| 項目 | 結果 | 測った値 | 基準 |", "|---|---|---|---|"]
    order = {"NG": 0, "注意": 1, "OK": 2}
    for r in sorted(res["rows"], key=lambda r: order[r["結果"]]):
        L.append(f"| {esc(r['項目'])} | {mark[r['結果']]} | {esc(r['測った値'])} | {esc(r['基準'])} |")
    if m["asks"]:
        L += ["", "## 決まっていないこと(作り手に聞く。こちらで決めない)", ""] + [f"- {a}" for a in m["asks"]]
    if m["notes"]:
        L += ["", "## お知らせ", ""] + [f"- {a}" for a in m["notes"]]
    cut = {r["ページ"]: r for r in res["cuts"]}
    L += ["", "## ページごとの、絵の置き方", "", "「切れる幅」は、出来た PDF と元の絵を重ねて測った値(マイナスは内側に余白)。", "",
          "| ページ | 元の絵 | 置き方 | 切れる幅 左右/天地 | 説明 |", "|---|---|---|---|---|"]
    for p in m["pages"]:
        name = f"{p['label']}ページ" if p["label"] is not None else p["name"]
        r = p["rep"]
        q = cut.get(name)
        L.append(f"| {name} | {esc(p['name'])} | {r.get('fit', p['kind'])} | " + (f"{q['左右mm']:.1f} / {q['天地mm']:.1f}mm" if q else "—") + f" | {esc(r.get('note', ''))} |")
    L += ["", "## 紙の厚さの出どころ", ""]
    for k, (t, s) in m["paper"].items():
        L.append(f"- {k}:{c['紙'][k] if not c['紙'][k + 'の厚さmm'] else '指定'} {t}mm — {s}")
    L += ["", f"> {NOTICE}", ""]
    return "\n".join(L)
