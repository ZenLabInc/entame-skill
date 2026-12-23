"""1 ページの組み立て:絵を塗り足しまで広げる・白い余白のページを収める・ノンブル・奥付。"""
import numpy as np
from PIL import Image, ImageDraw

from dj_common import (MM, all_text, drop_weak, edge_ink, fit_font, font, gutter, load_image, px, resolve, text_w, wrap)


def source_bleed(size, W, H, setting):
    """元の絵に塗り足しが入っているか。仕上がりと塗り足し込みの、縦横比と「よくある解像度でのピクセル数」で見分ける。"""
    if setting not in ("自動", None):
        return float(setting), "設定"
    w, h = size
    for dpi in (350, 600, 300, 400, 1200, 144, 150, 200):
        for b in (0, 3, 5):
            if abs(w - px(W + 2 * b, dpi)) <= 2 and abs(h - px(H + 2 * b, dpi)) <= 2:
                return float(b), f"大きさが {dpi}dpi の" + (f"塗り足し {b}mm 込みと同じ" if b else "仕上がりと同じ")
    err = {b: abs(w / h / ((W + 2 * b) / (H + 2 * b)) - 1) for b in (0, 3, 5)}
    best = min(err, key=err.get)
    if best and err[best] < 0.0012 and err[0] > 0.004:
        return float(best), f"縦横比が塗り足し {best}mm 込みと同じ"
    return 0.0, "縦横比から、塗り足しなしと見た"


def _extend(arr, before, after, boxes, axis):
    """絵を外へ伸ばす。端の絵を鏡に写す。字がある列(行)だけは、字にかからない幅で折り返す。
    boxes=絵の px での字の四角。axis=1 なら左右、0 なら天地。"""
    if axis == 1:
        t = [(y0, x0, y1, x1) for x0, y0, x1, y1 in boxes]
        return np.swapaxes(_extend(np.swapaxes(arr, 0, 1), before, after, t, 0), 0, 1)
    n, w = arr.shape[:2]
    parts = []
    for count, far in ((before, False), (after, True)):
        if count <= 0:
            parts.append(arr[:0])
            continue
        room = np.full(w, max(1, n - 1))
        for x0, y0, x1, y1 in boxes:
            r = max(2, int((n - y1 if far else y0) - 3))
            more = 4 + int((y1 - y0) * 2.5 if x1 - x0 > y1 - y0 else 0)      # 字の列の先に、拾えなかった字があるかもしれない
            lo, hi = max(0, int(x0) - more), min(w, int(x1) + more)
            room[lo:hi] = np.minimum(room[lo:hi], r)
        k = np.arange(count)[:, None] if far else np.arange(count)[::-1][:, None]
        t = k % (2 * room[None])
        idx = np.where(t < room, t, 2 * room - 1 - t)
        idx = n - 1 - idx if far else idx
        parts.append(np.take_along_axis(arr, idx[..., None] if arr.ndim == 3 else idx, axis=0))
    return np.concatenate([parts[0], arr, parts[1]], axis=0)


def margins(boxes, W, H):
    """字らしいものから仕上がり線までの、いちばん近い距離(mm)。マイナスは線の外=切れる。"""
    if not boxes:
        return dict(left=99.0, right=99.0, top=99.0, bottom=99.0)
    b = np.array(boxes)
    return dict(left=float(b[:, 0].min()), top=float(b[:, 1].min()),
                right=float(W - b[:, 2].max()), bottom=float(H - b[:, 3].max()))


def _frame_line(a, side, limit):
    """絵のいちばん外に引いてある枠線の太さ(px)。鏡に写すと太い線が見えるので、写す前に外す。"""
    v = {"left": a, "right": a[:, ::-1], "top": a.T, "bottom": a.T[:, ::-1]}[side][:, :limit + 2]
    dark = (v < 90).mean(axis=0)
    n = 0
    while n < limit and dark[n] > 0.90:
        n += 1
    return n if 0 < n < limit and dark[min(n + 1, v.shape[1] - 1)] < 0.75 else 0


def _inward(lo, hi, span, target):
    """1 方向の、縮める率と置く場所。lo・hi=字から両端まで(mm)、span=長さ。
    絵は必ず仕上がりの中へ向かって動く(どの物も、元の位置より外へ出ない)。"""
    if lo >= target and hi >= target:
        return 1.0, None
    x0, x1 = lo, span - hi
    if lo >= target:
        return (span - target) / x1, 0.0                          # 下(右)だけ近い:反対の端を基準に縮める
    if hi >= target:
        return (span - target) / (span - x0), 1.0
    return min(1.0, (span - 2 * target) / max(1e-6, x1 - x0)), 0.5


def compose(path, W, H, b, dpi, mode, how="自動", src_bleed="自動", safe=5.0, gut=None, shape=None):
    """絵を、塗り足し込みの紙面(画像)にする。返り値 (画像, 報告)。
    shape=(左の塗り足し, 右の塗り足し) を渡すと、背に接する側の塗り足しを 0 にできる(表紙用)。"""
    im = load_image(path, "L" if mode == "L" else "RGB")
    sw, sh = im.size
    sb, why = source_bleed((sw, sh), W, H, src_bleed)
    bl, br = shape or (b, b)
    out_w, out_h = px(W + bl + br, dpi), px(H + 2 * b, dpi)
    gray = im.convert("L")
    need = max(b, bl, br)
    cover = max((W + 2 * sb) / sw, (H + 2 * sb) / sh)             # 仕上がりを覆う大きさ
    inside = min((W + 2 * sb) / sw, (H + 2 * sb) / sh)            # 仕上がりの中に丸ごと入る大きさ
    aspect = cover / inside - 1
    ink = edge_ink(gray)
    reach = [k for k in ("left", "right", "top", "bottom") if ink[k] > 0.02]
    found = all_text(gray, sw * cover)
    if reach:
        found = drop_weak(found)[0]
    raw = [tuple(v / cover for v in q) for q in found]                # 元の絵の px での四角
    place = lambda sc, ox, oy: [(x0 * sc + ox, y0 * sc + oy, x1 * sc + ox, y1 * sc + oy) for x0, y0, x1, y1 in raw]
    mid = lambda sc: ((W - sw * sc) / 2, (H - sh * sc) / 2)
    scale = cover if sb else inside
    ox, oy = mid(scale)
    before = margins(place(scale, ox, oy), W, H)
    near0 = min(before.values())
    note, chosen = "", how
    if how == "自動":
        if aspect > 0.035:
            chosen, note = "収める", f"絵の縦横比が判型と {aspect * 100:.1f}% 違う。"
        elif sb >= need:
            chosen = "そのまま"
        else:
            chosen = "鏡" if reach else "収める"
    base = scale
    if chosen == "拡大":
        scale = max((W + 2 * need) / sw, (H + 2 * need) / sh)
        ox, oy = mid(scale)
    elif chosen == "鏡":
        # 大きさは変えない。字が端に近い時だけ、字が 5mm 内側に入るまで、内側へ向けて最大 5% 縮める
        if raw and near0 < safe:
            kx, ax = _inward(before["left"], before["right"], W, safe + 0.1)
            ky, ay = _inward(before["top"], before["bottom"], H, safe + 0.1)
            k = max(0.95, min(kx, ky))
            gw, gh = sw * scale, sh * scale
            scale *= k
            # 縮めてできた余りは、字が目安の内側に入る範囲で、なるべく両側に分ける
            m2 = margins(place(scale, ox, oy), W, H)

            def share(free, lo, hi):                              # lo=余りを全部右(下)に置いた時の左(上)のゆとり
                a0, a1 = max(0.0, safe + 0.1 - lo), min(free, hi - (safe + 0.1))
                a1 = max(a1, 0.0)
                return free / 2 if a0 > a1 + 0.05 else min(max(free / 2, a0), a1)
            ox += share(gw * (1 - k), m2["left"], m2["right"])
            oy += share(gh * (1 - k), m2["top"], m2["bottom"])
    elif chosen == "収める":
        a = np.asarray(gray)
        ys, xs = np.nonzero(a < 240)
        if len(xs) and not (aspect > 0.035 and reach):
            far = (max(sw / 2 - xs.min(), xs.max() + 1 - sw / 2) * scale, max(sh / 2 - ys.min(), ys.max() + 1 - sh / 2) * scale)
            scale *= min(1.0, (W / 2 - safe) / max(far[0], 1e-6), (H / 2 - safe) / max(far[1], 1e-6))
        ox, oy = mid(scale)
    pw, ph = max(1, int(round(sw * scale * dpi / MM))), max(1, int(round(sh * scale * dpi / MM)))
    big = im.resize((pw, ph), Image.LANCZOS) if (pw, ph) != (sw, sh) else im
    x, y = int(round((bl + ox) * dpi / MM)), int(round((b + oy) * dpi / MM))
    frame = frame_cut = 0.0
    if chosen == "収める" and aspect > 0.035 and reach:
        canvas = Image.new(im.mode, (out_w, out_h), "white")
        canvas.paste(big, (x, y))
        frame = max(ox, oy)
    elif x > 0 or y > 0 or x + pw < out_w or y + ph < out_h:
        l, t, r, bt = max(0, x), max(0, y), max(0, out_w - x - pw), max(0, out_h - y - ph)
        arr = np.asarray(big)
        g2 = np.asarray(big.convert("L"))
        lim = px(1.5, dpi)
        vis = dict(left=ox, top=oy, right=W - ox - sw * scale, bottom=H - oy - sh * scale)
        cut = {s: (_frame_line(g2, s, lim) if chosen == "鏡" else 0) for s in vis}
        frame_cut = max(cut.values()) * MM / dpi
        arr = arr[cut["top"]:ph - cut["bottom"], cut["left"]:pw - cut["right"]]
        l, r, t, bt = l + cut["left"], r + cut["right"], t + cut["top"], bt + cut["bottom"]
        z = scale * dpi / MM
        bx = [(q[0] * z - cut["left"], q[1] * z - cut["top"], q[2] * z - cut["left"], q[3] * z - cut["top"]) for q in raw]
        arr = _extend(arr, l, r, bx, 1)
        bx = [(q[0] + l, q[1], q[2] + l, q[3]) for q in bx]
        arr = _extend(arr, t, bt, bx, 0)
        x0, y0 = max(0, -x), max(0, -y)
        canvas = Image.fromarray(arr[y0:y0 + out_h, x0:x0 + out_w])
    else:
        canvas = big.crop((-x, -y, -x + out_w, -y + out_h))
    placed = place(scale, ox, oy)
    sides = dict(左=-ox, 右=ox + sw * scale - W, 天=-oy, 地=oy + sh * scale - H)      # 正=切れる、負=内側
    cut_s = "・".join(f"{k} {v:.1f}mm" for k, v in sides.items() if v > 0.15)
    in_s = "・".join(f"{k} {-v:.1f}mm" for k, v in sides.items() if v < -0.15)
    pct = scale / base * 100
    if chosen == "拡大":
        note += f"{pct:.1f}% に拡大して塗り足しまで埋めた。絵の端が {cut_s} 切れる。端の字や物も同じだけ外へ寄る"
    elif chosen == "鏡":
        note += "大きさはそのまま" if pct > 99.9 else f"端に近い字を内側に入れるため {pct:.1f}% にした"
        note += f"。絵の外周の枠線(太さ {frame_cut:.1f}mm)は、切る位置のずれで目立つので外した" if frame_cut else ""
        note += "。塗り足しは端の絵を鏡に写して作った" + (f"。仕上がりの内側にも、写した絵が {in_s} 見える" if in_s else "")
    elif chosen == "収める":
        note += f"{pct:.1f}% の大きさで、仕上がりの内側に収めた(切れる所なし)" + (f"。まわりに白い余白が最大 {frame:.1f}mm できる" if frame else "")
    else:
        note += f"元の絵の塗り足し({sb:g}mm)をそのまま使った"
    rep = dict(src=str(path), src_px=[sw, sh], src_bleed_mm=sb, src_bleed_why=why, fit=chosen, scale_mm_per_px=scale,
               offset_mm=[round(ox, 3), round(oy, 3)], pct=round(pct, 2), eff_dpi=round(MM / scale, 1), reaches=reach,
               text_mm=[[round(v, 1) for v in q] for q in placed],
               text_before=round(near0, 2) if raw else None,
               text_after=round(min(margins(placed, W, H).values()), 2) if raw else None, note=note)
    return canvas, rep


# ---------------------------------------------------------------- ノンブル
VIS_MM, HID_MM = 2.9, 2.3       # 数字の高さ


def digit_font(h_mm, dpi):
    target = h_mm * dpi / MM
    size = target / 0.7
    for _ in range(4):
        x0, y0, x1, y1 = font(size, "bold").getbbox("0123456789")
        size *= target / (y1 - y0)
    return font(size, "bold")


def nombre_spots(c, phys, W, H):
    """見えるノンブルと隠しノンブルの、数字の中心(仕上がり線の左上から mm)。"""
    g = gutter(phys, c["綴じ"])
    safe = max(5.0, float(c["安全な範囲mm"]))
    vy = H - safe - VIS_MM / 2
    if c["ノンブル"]["位置"] == "中央":
        vx = W / 2
    else:
        vx = safe + 4 if g == "right" else W - safe - 4
    hx = W - 2.4 if g == "right" else 2.4
    return (vx, vy), (hx, H * 0.86), g


def draw_nombre(im, c, page, W, H, b, dpi, visible=True, hidden=True):
    """見えるノンブルと隠しノンブルを入れる。隠しノンブルは、台詞にかかるなら上へずらす。"""
    s = str(page["label"])
    (vx, vy), (hx, hy), g = nombre_spots(c, page["phys"], W, H)
    w2 = VIS_MM * 0.42 * len(s) + 1.2                              # 見えるノンブルも、字にかかるなら場所を変える
    side = 1 if vx < W / 2 else -1
    tries = [vx, W / 2] + [vx + side * v for v in (10, 18, 26, 34, 42, 50)]
    hit = lambda x: any(x0 < x + w2 and x1 > x - w2 and y0 < vy + 2.6 and y1 > vy - 2.6 for x0, y0, x1, y1 in (page.get("rep") or {}).get("text_mm") or [])
    vx = next((x for x in tries if not hit(x)), vx)
    page["visible_x_mm"] = round(vx, 1)
    half = (HID_MM + 0.55) * len(s) / 2 + 1.2
    boxes = (page.get("rep") or {}).get("text_mm") or []
    for f in (0.86, 0.80, 0.74, 0.68, 0.60, 0.50, 0.40, 0.30, 0.22, 0.14):
        if not any(x0 < hx + 2.6 and x1 > hx - 2.6 and y0 < H * f + half and y1 > H * f - half for x0, y0, x1, y1 in boxes):
            hy = H * f
            break
    page["hidden_y_mm"] = round(hy, 1)
    d = ImageDraw.Draw(im)
    white, black = (255, 0) if im.mode == "L" else ((255,) * 3, (0,) * 3)
    k = dpi / MM
    if c["ノンブル"]["見える"] and visible:
        f = digit_font(VIS_MM, dpi)
        x, y = (vx + b) * k, (vy + b) * k
        d.text((x, y), s, font=f, fill=black, anchor="mm", stroke_width=max(3, int(0.55 * k)), stroke_fill=white)
    if c["ノンブル"]["隠し"] and hidden:
        # ノド側に縦積み。白い下地に黒。仕上がり線より内側、数字の高さ 2.3mm
        f = digit_font(HID_MM, dpi)
        step = (HID_MM + 0.55) * k
        x, top = (hx + b) * k, (hy + b) * k - step * (len(s) - 1) / 2
        hw, pad = 1.25 * k, 0.5 * k
        d.rectangle([x - hw, top - HID_MM / 2 * k - pad, x + hw, top + step * (len(s) - 1) + HID_MM / 2 * k + pad], fill=white)
        for i, ch in enumerate(s):
            d.text((x, top + step * i), ch, font=f, fill=black, anchor="mm")
    return im


# ---------------------------------------------------------------- 奥付
COLO_ITEMS = ["発行日", "発行者", "連絡先", "印刷所"]


def colophon_missing(c):
    o = c["奥付"]
    miss = [k for k in COLO_ITEMS if not str(o[k]).strip()]
    if not c["題"]:
        miss.insert(0, "題")
    return miss


def colophon(c, phys, W, H, b, dpi, mode):
    """奥付の 1 ページ。足りない項目は「(未記入)」と枠で分かるように出す。"""
    k = dpi / MM
    im = Image.new("RGB", (px(W + 2 * b, dpi), px(H + 2 * b, dpi)), "white")
    d = ImageDraw.Draw(im)
    g = gutter(phys, c["綴じ"])
    u = W / 182                                        # 判型に合わせた大きさ
    L = (b + (20 if g == "left" else 15) * u) * k
    R = (b + W - (20 if g == "right" else 15) * u) * k
    o = c["奥付"]
    rows = [("発行日", o["発行日"]), ("サークル", c["サークル名"] or None), ("発行者", o["発行者"]), ("連絡先", o["連絡先"]),
            ("印刷所", o["印刷所"])]
    rows = [r for r in rows if r[1] is not None]
    if c["製本"] == "コピー本" and not o["印刷所"]:
        rows = rows[:-1] + [("印刷", "自家製本(コピー本)")]
    fs = max(2.9, 3.5 * u) * k
    ink, sub = (25, 25, 28), (110, 110, 116)
    lab = font(fs * 0.86, "bold")
    val = font(fs, "regular")
    lw = max(text_w(r[0], lab) for r in rows) + 7 * u * k
    laid = [(a, wrap(v, val, R - L - lw) if str(v).strip() else None) for a, v in rows]
    line_h, gap = fs * 1.55, fs * 0.75
    body_h = sum((len(v) if v else 1) * line_h + gap for _, v in laid)
    title = c["題"] or "(題が未記入)"
    tf = fit_font(title, "mincho", 8.2 * u * k, R - L)
    words = wrap(o["ひとこと"], val, R - L) if o["ひとこと"] else []
    foot = wrap(o["注意書き"], font(fs * 0.8), R - L) if o["注意書き"] else []
    total = tf.size * 1.5 + 5 * u * k + body_h + 4 * u * k + len(foot) * fs * 1.3
    y = (b + H - 24 * u) * k - total
    if words:
        wy = (b + 34 * u) * k
        for w in words:
            d.text((L, wy), w, font=val, fill=ink, anchor="lt")
            wy += fs * 1.9
        if wy > y:
            y = wy + fs
    d.text((L, y), title, font=tf, fill=ink, anchor="lt")
    y += tf.size * 1.5
    d.line([L, y, R, y], fill=ink, width=max(1, int(0.35 * k)))
    y += 5 * u * k
    for a, v in laid:
        d.text((L, y + fs * 0.07), a, font=lab, fill=sub, anchor="lt")
        if v is None:
            d.rounded_rectangle([L + lw, y - fs * 0.3, L + lw + fs * 7, y + fs * 1.25], radius=fs * 0.2, outline=(200, 60, 50),
                                width=max(1, int(0.25 * k)))
            d.text((L + lw + fs * 3.5, y + fs * 0.48), "(未記入)", font=val, fill=(200, 60, 50), anchor="mm")
            y += line_h + gap
            continue
        for s in v:
            d.text((L + lw, y), s, font=val, fill=ink, anchor="lt")
            y += line_h
        y += gap
    d.line([L, y, R, y], fill=(170, 170, 175), width=max(1, int(0.15 * k)))
    y += 4 * u * k
    for s in foot:
        d.text((L, y), s, font=font(fs * 0.8), fill=sub, anchor="lt")
        y += fs * 1.3
    return im.convert(mode)


def blank(W, H, b, dpi, mode):
    return Image.new(mode, (px(W + 2 * b, dpi), px(H + 2 * b, dpi)), "white")


def finish(im, c):
    """2 値なら白黒だけにする(誤差拡散ではなく、しきい値。線と字をくっきり)。"""
    return im.convert("L").point(lambda v: 255 if v >= 128 else 0) if c["色"] == "2値" else im
