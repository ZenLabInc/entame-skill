#!/usr/bin/env python3
"""キャラの絵 1 枚と face.json から、口パク 3 枚(閉・中・開)とまばたき 3 枚(開・半・閉)の差し替え用のセルを作る。

  python3 make_cels.py chara.png --face face.json --out cels/

元の絵は「口=閉」「目=開」としてそのまま使う。ほかは、元の口・目を肌の色で埋めてから、コードで描く。
できた 6 通りを cels/cels_sheet.png に並べるので、必ず見て確かめる。
要るもの: Python 3、Pillow、numpy
"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageChops, ImageFilter
from celutil import load_rgba, fill, dilate, feather_alpha, label

SS = 4   # 描くときの拡大(縁のギザギザを減らす)


def patch_rect(box, padx, pady, W, H):
    return [max(0, int(box[0] - padx)), max(0, int(box[1] - pady)), min(W, int(box[2] + padx)), min(H, int(box[3] + pady))]


def skin_dist(p, skin):
    """肌の色からの距離。skin が色の並び(明るい肌と、影の肌)なら、近いほうまでの距離"""
    tones = np.array(skin, np.float32).reshape(-1, 3)
    return np.min([np.sqrt(((p - t) ** 2).sum(-1)) for t in tones], axis=0)


def shadow_skin(rgb, face, op):
    """顔の中の「影の肌」の色を探す(肌と色あいが近くて暗い、平らな色)。無ければ None"""
    x0, y0, x1, y1 = face['face_box']; skin = np.array(face['skin'], np.float32)
    p = rgb[y0:y1, x0:x1]; o = op[y0:y1, x0:x1]
    d = np.sqrt(((p - skin) ** 2).sum(-1))
    ratio = p / np.maximum(skin, 1)                               # 影=肌に 0.55〜0.9 倍をかけた色
    m = o & (d > 40) & (ratio.max(-1) < 0.95) & (ratio.min(-1) > 0.45) & ((ratio.max(-1) - ratio.min(-1)) < 0.22)
    if m.sum() < 0.01 * o.sum(): return None
    q = (p[m] // 8).astype(np.int32); keys = q[:, 0] * 1024 + q[:, 1] * 32 + q[:, 2]
    vals, cnt = np.unique(keys, return_counts=True)
    top = vals[np.argmax(cnt)]
    return [float(v) for v in np.median(p[m][keys == top], axis=0)]


def erase(rgb, rect, box, skin, thr=40, grow=2, seeded=False, op=None):
    """rect の中で、box の中の「肌でない所」を周りの肌で埋める。返り値: 埋めた絵(rect の大きさ)と、埋めた所。
    seeded=True のときは、box の中央とつながっている所だけを埋める(枠に入りこんだ髪や耳の線を消さないため)"""
    x0, y0, x1, y1 = rect
    p = rgb[y0:y1, x0:x1].copy()
    d = skin_dist(p, skin)
    bx0, by0, bx1, by1 = max(0, box[0] - x0), max(0, box[1] - y0), box[2] - x0, box[3] - y0
    inbox = np.zeros(p.shape[:2], bool); inbox[by0:by1, bx0:bx1] = True
    # 白目(白に近く色みのない所)は、肌の色に近くても肌ではない(肌として残すと、閉じた目に白い跡が残る)
    whiteish = (p.min(-1) > 232) & ((p.max(-1) - p.min(-1)) < 24)
    d = np.where(whiteish, np.maximum(d, thr + 30), d)
    hole = (d > thr) & inbox
    opq = np.ones(p.shape[:2], bool) if op is None else op[y0:y1, x0:x1]
    hole &= ~dilate(~opq, 4)                       # 透明な所と、顔の輪郭の線(透明な所から 4 画素)は埋めない(横顔に近い絵で輪郭が消えるのを防ぐ)
    if seeded:
        # 枠を上下に突き抜ける「肌でない所」(髪・顔の輪郭)は目ではないので、埋めない
        nons = d > thr
        for x in range(bx0, min(bx1, p.shape[1])):
            col_ = nons[:, x]
            if col_[0]:
                e = np.argmin(col_) if not col_.all() else len(col_)
                hole[:e, x] = False
            if col_[-1]:
                e = np.argmin(col_[::-1]) if not col_.all() else len(col_)
                hole[len(col_) - e:, x] = False
        seed = np.zeros_like(inbox)
        w, h = bx1 - bx0, by1 - by0
        seed[by0 + int(h * 0.2):by1 - int(h * 0.2), bx0 + int(w * 0.25):bx1 - int(w * 0.25)] = True
        lab, comps = label(hole)
        keep = set(np.unique(lab[seed & hole])) - {0}
        hole = np.isin(lab, list(keep))
    lab, comps = label(~hole)                      # 目の中に囲まれた肌に近い色(白目の影など)も埋める
    H, W = hole.shape
    for c in comps:
        bx = c['box']
        if bx[0] > 0 and bx[1] > 0 and bx[2] < W and bx[3] < H: hole |= lab == c['id']
    hole = dilate(hole, grow)
    src = (d <= min(thr, 26)) & ~hole & opq          # 埋める色のもとは、肌の色にごく近い所だけ(白目の影の灰色を拾わない)
    if src.sum() < 20: src = (d <= thr) & ~hole & opq
    out = fill(p, hole, src)
    tones = np.array(skin, np.float32).reshape(-1, 3)
    if len(tones) > 1:
        # 影のある顔:埋めた所を「明るい肌」か「影の肌」の近いほうへそろえる(2 色がにじんで混ざると、汚れに見える)。境目は 1 画素だけぼかす
        dd = np.stack([np.sqrt(((out - t) ** 2).sum(-1)) for t in tones])
        snap = tones[np.argmin(dd, axis=0)]
        sm = np.asarray(Image.fromarray(snap.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))).astype(np.float32)
        out[hole] = (out[hole] * 0.15 + sm[hole] * 0.85)
    return out, hole


def draw_layer(w, h, fn):
    im = Image.new('RGBA', (w * SS, h * SS), (0, 0, 0, 0))
    fn(ImageDraw.Draw(im), im)
    return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32)


def over(base_rgb, layer):
    a = layer[..., 3:4] / 255.0
    return base_rgb * (1 - a) + layer[..., :3] * a


def col(c, a=255):
    return tuple(int(max(0, min(255, v))) for v in c) + (a,)


def mouth_cels(rgb, face, D, neutral_closed=True, op=None):
    """口:元の線を肌で埋め、開いた口を描く。中と開は同じ描き方(線+口の中の色)で、閉 < 中 < 開 の順に大きくする。
    口の中心=枠の中心、開く向き=下(上あごは動かない)。neutral_closed=True なら「閉」も一文字の線で描き直す"""
    H, W = rgb.shape[:2]
    mb = face['mouth']; mw = mb[2] - mb[0]; mx = (mb[0] + mb[2]) / 2
    rect = patch_rect(mb, 0.12 * D, 0.34 * D, W, H)
    # 口の線と、そのすぐ下の唇の光の点(白い点)も一緒に消す(残ると塗り残しに見える)
    base, hole = erase(rgb, rect, [mb[0], mb[1], mb[2], int(mb[3] + 0.07 * D)], face['skin'], thr=24, op=op)
    orig = rgb[rect[1]:rect[3], rect[0]:rect[2]]
    # 線の色と太さは顔の線に合わせる(顔の中のいちばん暗い色。口だけ線が薄いと、貼ったシールに見える)
    x0f, y0f, x1f, y1f = face['face_box']
    fp = rgb[y0f:y1f, x0f:x1f].reshape(-1, 3); fl = fp.mean(-1)
    line = fp[fl <= np.percentile(fl, 3)].mean(0)
    line = np.minimum(line * 0.6 + np.array([60, 25, 25]) * 0.4, np.array([70, 45, 45]))   # 少し赤みのある濃い色
    skin = np.array(face['skin'], np.float32).reshape(-1, 3)[0]
    inner = np.array([62, 20, 24]); tongue = np.array([196, 96, 92])
    w, h = rect[2] - rect[0], rect[3] - rect[1]
    cx = mx - rect[0]; top = mb[1] + (mb[3] - mb[1]) * 0.5 - rect[1]    # 閉じた口の線の高さ。中・開の上の線もここ(下だけ開く)
    a_open = float(np.clip(0.32 * mw, 0.10 * D, 0.165 * D))      # 口の半分の幅(閉・中・開で同じ)
    lw = max(int(2.2 * SS), int(0.016 * D * SS))
    # 顔の向き:左右の目の幅の差から、奥の側(幅が狭い目の側)を見分け、口の奥の側の半分を短くする
    wl = face['eye_l'][2] - face['eye_l'][0]; wr = face['eye_r'][2] - face['eye_r'][0]
    asym = (wr - wl) / max(1, wr + wl)                           # +=画面の左が奥、-=右が奥
    kl = float(np.clip(1 - max(0, asym) * 1.6, 0.55, 1)); kr = float(np.clip(1 - max(0, -asym) * 1.6, 0.55, 1))
    # 口のまわりの肌が影の色なら、口の色も同じだけ暗くする(顔の影が口にもかかる)
    bl = np.asarray(Image.fromarray(base.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(max(2, 0.03 * D)))).astype(np.float32)
    shade = np.clip(bl.mean(-1) / max(1.0, skin.mean()), 0.45, 1.0)[..., None]

    def lip(u):                                                  # 上の線(上唇):端から端へ、真ん中がわずかに上
        return (cx + a_open * u * (kr if u > 0 else kl), top - 0.008 * D * (1 - u * u))

    out = {}
    for name, hh in (('mid', 0.075 * D), ('open', 0.2 * D)):     # 中は、開を縦につぶした同じ形
        def fn(d, im, hh=hh):
            up = [lip(u) for u in np.linspace(-1, 1, 40)]
            dn = [(cx + a_open * u * (kr if u > 0 else kl), top + hh * (1 - abs(u) ** 2.2) ** 0.5) for u in np.linspace(1, -1, 60)]
            pts = [(x * SS, y * SS) for x, y in up + dn]
            d.polygon(pts, fill=col(inner))
            m = Image.new('L', im.size, 0); ImageDraw.Draw(m).polygon(pts, fill=255)
            tm = Image.new('L', im.size, 0)                      # 舌(下のほう)
            ImageDraw.Draw(tm).ellipse([(cx - a_open * 0.62) * SS, (top + hh * 0.5) * SS, (cx + a_open * 0.62) * SS, (top + hh * 1.6) * SS], fill=255)
            im.paste(Image.new('RGBA', im.size, col(tongue)), (0, 0), ImageChops.multiply(m, tm))
            d.line(pts + pts[:2], fill=col(line), width=lw, joint='curve')
            d.line([(x * SS, y * SS) for x, y in up], fill=col(line), width=int(lw * 1.3), joint='curve')   # 上唇の線は少し太く
        lay = draw_layer(w, h, fn); lay[..., :3] *= shade
        out[name] = over(base, lay)
    if neutral_closed:
        def fn(d, im):
            d.line([(x * SS, y * SS) for x, y in [lip(u * 0.95) for u in np.linspace(-1, 1, 30)]], fill=col(line), width=int(lw * 1.1), joint='curve')
        lay = draw_layer(w, h, fn); lay[..., :3] *= shade
        out['closed'] = over(base, lay)
    return rect, out


def brow_shift(rgb, face, key, D, dy):
    """目の上の範囲(眉のあたり)を、なめらかに dy 画素下げた絵を返す。眉を探さず、範囲の真ん中ほど大きく・縁では 0 になるように
    全体をずらすので、髪の影とつながった眉でも動き、継ぎ目が出ない。返り値: 矩形と絵"""
    H, W = rgb.shape[:2]
    eb = face[key]
    rect = [max(0, int(eb[0] - 0.1 * D)), max(0, int(eb[1] - 0.4 * D)), min(W, int(eb[2] + 0.1 * D)), max(1, eb[1] - 1)]
    h, w = rect[3] - rect[1], rect[2] - rect[0]
    if h < 8 or w < 8: return None, None
    p = rgb[rect[1]:rect[3], rect[0]:rect[2]]
    wx = np.sin(np.pi * (np.arange(w) + 0.5) / w) ** 2
    wy = np.sin(np.pi * (np.arange(h) + 0.5) / h) ** 1.5
    shift = dy * np.outer(wy, wx)                                # その画素を何画素下げるか
    yy = np.arange(h)[:, None] - shift                           # 元の絵のどの高さを見るか
    y0 = np.clip(np.floor(yy).astype(int), 0, h - 1); y1 = np.clip(y0 + 1, 0, h - 1); f = (yy - np.floor(yy))[..., None]
    xs = np.arange(w)[None, :].repeat(h, 0)
    return rect, p[y0, xs] * (1 - f) + p[y1, xs] * f


def eye_cels(rgb, face, key, D, outer_left, op=None):
    """目:閉=元の目を肌で埋めて、ほぼまっすぐのまぶたの線を描く(笑った目に見えないよう、弧を浅くする)。
    半=元の上まぶたの形のまま、目の高さの 4 割ぶん下げる(線より上は肌、下は元の目)"""
    H, W = rgb.shape[:2]
    eb = face[key]; ew = eb[2] - eb[0]; eh = eb[3] - eb[1]
    rect = patch_rect(eb, 0.3 * eh, 0.35 * eh, W, H)
    base, hole = erase(rgb, rect, eb, face['skin'], seeded=True, op=op)
    orig = rgb[rect[1]:rect[3], rect[0]:rect[2]]
    # 消し残しをなくす:目の近くの白い点(光・白目のかけら)と、目のすぐ上の二重の線(細い線)も埋める
    dsk = skin_dist(orig, face['skin'])
    near = dilate(hole, max(2, int(0.05 * D)))
    white = (orig.min(-1) > 235) & (dsk > 30) & near
    lab_, comps_ = label((dsk > 40) & ~hole)
    crease = np.zeros_like(hole)
    hh_, ww_ = hole.shape; ytop_box = eb[1] - rect[1]
    for c in comps_:
        bx = c['box']
        thin = (bx[3] - bx[1]) < 0.07 * D and (bx[2] - bx[0]) > 0.08 * D
        inside = bx[0] > 0 and bx[1] > 0 and bx[2] < ww_ and bx[3] < hh_
        # 二重の線=目の枠の上の端のすぐ近く(上へ 14%・下へ 12% まで)にある細い線。眉はもっと上にあるので入らない
        if thin and inside and bx[1] >= ytop_box - 0.14 * D and bx[3] <= ytop_box + 0.12 * D: crease |= lab_ == c['id']
    extra = dilate(white | crease, 2) & ~hole
    if extra.any():
        base = fill(base, extra, (dsk <= 26) & ~extra & ~hole)
    hole_draw = hole | extra
    px = orig[hole]; lum = px.mean(-1)
    lash = px[lum <= np.percentile(lum, 10)].mean(0)
    w, h = rect[2] - rect[0], rect[3] - rect[1]
    x0 = eb[0] - rect[0]; y0 = eb[1] - rect[1]
    xs = np.flatnonzero(hole.any(0)); ex0, ex1 = (xs[0], xs[-1]) if len(xs) else (x0, x0 + ew)
    # 目の上の輪郭(列ごとのいちばん上)と下の端。ならしてから使う
    cols_ = np.arange(ex0, ex1 + 1)
    ytop = np.array([np.flatnonzero(hole[:, x])[0] if hole[:, x].any() else np.nan for x in cols_], np.float32)
    ybot_all = np.array([np.flatnonzero(hole[:, x])[-1] if hole[:, x].any() else np.nan for x in cols_], np.float32)
    ok = ~np.isnan(ytop); ytop_raw = ytop.copy()
    ytop = np.interp(cols_, cols_[ok], ytop[ok]); ybot = float(np.nanpercentile(ybot_all, 85))
    k = max(3, int(len(cols_) * 0.15)) | 1                    # ならしは弱く(目尻のはね上げの形を残す)
    pad = np.pad(ytop, k // 2, mode='edge')
    ytop = np.array([np.median(pad[i:i + k]) for i in range(len(cols_))])
    ytop = np.convolve(np.pad(ytop, k // 2, mode='edge'), np.ones(k) / k, mode='valid')
    ytop_min = float(ytop.min())

    def band(curve, tmax):
        def fn(d, im):
            up, dn = [], []
            n = len(curve)
            for i, (x, y) in enumerate(curve):
                u = i / max(1, n - 1); uo = u if outer_left else 1 - u          # 0=目尻 1=目頭
                t = tmax * (0.45 + 0.55 * np.sin(np.pi * min(1, uo * 0.8 + 0.2)) ** 0.7)
                up.append((x * SS, (y - t * 0.5) * SS)); dn.append((x * SS, (y + t * 0.5) * SS))
            d.polygon(up + dn[::-1], fill=col(lash))
        return fn

    # 閉:下まぶたの少し上に、浅くたわんだ線(たわみは目の高さの 6%)。目尻に短いまつげ 2 本
    yl = y0 + 0.74 * eh
    us = np.linspace(0.04, 0.96, 50)
    # 目の傾き(顔が傾いた絵):目の上下の真ん中の高さが、左右でどれだけ違うかから求め、閉じた線も同じだけ傾ける
    mid_y = (ytop + np.interp(cols_, cols_[ok], np.nan_to_num(ybot_all[ok], nan=ybot))) / 2 if ok.sum() > 4 else None
    slope = float(np.clip(np.polyfit(cols_[ok], ((ytop_raw[ok] + ybot_all[ok]) / 2), 1)[0], -0.4, 0.4)) if ok.sum() > 8 else 0.0
    xc = (ex0 + ex1) / 2
    ccurve = [(ex0 + u * (ex1 - ex0), yl + slope * (ex0 + u * (ex1 - ex0) - xc) + 0.06 * eh * (1 - (2 * u - 1) ** 2)) for u in us]

    shadow = np.array(face['skin'], np.float32).reshape(-1, 3)[0] * np.array([0.86, 0.76, 0.76])    # まぶたの影の色(肌を少し暗く赤く)

    def closed(d, im):
        # まぶたのふくらみ:線の上に、うすい影の帯(上へ向かって消える)
        up = [(x * SS, (y - 0.10 * eh) * SS) for x, y in ccurve]; dn = [(x * SS, y * SS) for x, y in ccurve]
        d.polygon(up + dn[::-1], fill=col(shadow, 90))
        band(ccurve, max(2.5, 0.024 * D))(d, im)
        sgn = -1 if outer_left else 1
        for u, ln in ((0.05, 0.11), (0.17, 0.08)):
            uu = u if outer_left else 1 - u
            x, y = ccurve[int(uu * (len(ccurve) - 1))]
            d.line([x * SS, y * SS, (x + sgn * ln * eh * 0.7) * SS, (y + ln * eh) * SS], fill=col(lash), width=int(max(2, 0.012 * D) * SS))
    cbase = base
    tones = np.array(face['skin'], np.float32).reshape(-1, 3)
    if len(tones) > 1:
        # 開いた目のための影(まぶたの上下・目頭の影)が、閉じた目に残らないようにする:
        # 目の枠のまわり(両目の間隔の 8%)の中に収まっている「影の肌」のかたまりを、目のすぐ下の肌の色にそろえる。
        # 枠の外まで続く大きな影(顔の半分の影・髪の影)はそのまま
        dl = np.sqrt(((base - tones[0]) ** 2).sum(-1)); ds = np.sqrt(((base - tones[1]) ** 2).sum(-1))
        shadow_m = (ds < dl) & (ds < 45)
        g = int(0.08 * D)
        zone = np.zeros_like(hole); zone[max(0, y0 - g):y0 + eh + g, max(0, x0 - g):x0 + ew + g] = True
        strip = base[min(h - 1, y0 + eh + 2):min(h, y0 + eh + 2 + max(3, g // 2)), x0:x0 + ew].reshape(-1, 3)
        if len(strip):
            below = tones[int(np.argmin([np.sqrt(((np.median(strip, axis=0) - t) ** 2).sum()) for t in tones]))]
            lab_s, comps_s = label(shadow_m)
            fix = np.zeros_like(hole)
            for c in comps_s:
                m = lab_s == c['id']
                bx = c['box']; inside = bx[0] > 0 and bx[1] > 0 and bx[2] < w and bx[3] < h      # この切り出しの外まで続く影は触らない
                if inside and (m & zone).sum() >= 0.85 * m.sum() and (m & near).any(): fix |= dilate(m, 2)
            if fix.any() and not np.allclose(below, tones[1]):
                fm = np.asarray(Image.fromarray((fix * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))).astype(np.float32)[..., None] / 255.0
                cbase = base * (1 - fm) + below * fm
    out = {'closed': over(cbase, draw_layer(w, h, closed))}

    # 半:元の上まぶたの形を、そのまま下へ(下の端は越えない)
    shift = 0.42 * (ybot - ytop_min)
    hcurve = [(float(x), float(min(y + shift, ybot - 2))) for x, y in zip(cols_, ytop)]
    hcurve = [(hcurve[0][0] - 3, hcurve[0][1])] + hcurve + [(hcurve[-1][0] + 3, hcurve[-1][1])]

    def above(d, im):
        d.polygon([(0, 0)] + [(x * SS, y * SS) for x, y in hcurve] + [(w * SS, 0)], fill=(255, 255, 255, 255))
    m = draw_layer(w, h, above)[..., 3:4] / 255.0
    half = orig * (1 - m) + base * m
    out['half'] = over(half, draw_layer(w, h, band(hcurve[1:-1], max(2.5, 0.024 * D))))
    return rect, out


def save_patch(arr, rect, path, f=3):
    h, w = arr.shape[:2]
    a = feather_alpha(h, w, f) * 255
    Image.fromarray(np.dstack([arr, a]).clip(0, 255).astype(np.uint8), 'RGBA').save(path)


def apply(base, cels, cdir, mouth='closed', eye='open'):
    """元の絵(RGBA の PIL)に、口と目(と眉)のセルを貼った 1 枚を返す"""
    im = base.copy()
    parts = [('mouth', mouth), ('eye_l', eye), ('eye_r', eye)] + [(k, eye) for k in ('brow_l', 'brow_r') if k in cels]
    for part, state in parts:
        f = cels[part]['files'].get(state)
        if f:
            p = Image.open(Path(cdir) / f).convert('RGBA')
            x, y = cels[part]['rect'][:2]
            tmp = Image.new('RGBA', im.size, (0, 0, 0, 0)); tmp.paste(p, (x, y))
            a0 = im.getchannel('A')
            im = Image.alpha_composite(im, tmp); im.putalpha(a0)     # 元の絵の輪郭(アルファ)は変えない
    return im


def sheet(base, cels, cdir, face, out):
    D = face['eye_r'][0] - face['eye_l'][0]
    cx = (face['eye_l'][0] + face['eye_r'][2]) // 2; cy = (face['eye_l'][1] + face['eye_l'][3]) // 2
    crop = (max(0, int(cx - 1.1 * D)), max(0, int(cy - 0.8 * D)), min(base.width, int(cx + 1.1 * D)), min(base.height, int(cy + 1.5 * D)))
    combos = [('closed', 'open'), ('mid', 'open'), ('open', 'open'), ('closed', 'half'), ('closed', 'closed'), ('open', 'closed')]
    tw = 400; th = int(tw * (crop[3] - crop[1]) / (crop[2] - crop[0]))
    sh = Image.new('RGB', (tw * 3, (th + 22) * 2), 'white'); d = ImageDraw.Draw(sh)
    for i, (m, e) in enumerate(combos):
        im = Image.new('RGBA', base.size, (255, 255, 255, 255)); im.alpha_composite(apply(base, cels, cdir, m, e))
        x, y = (i % 3) * tw, (i // 3) * (th + 22)
        sh.paste(im.crop(crop).resize((tw, th), Image.LANCZOS).convert('RGB'), (x, y + 22))
        d.text((x + 6, y + 4), f'mouth={m} eye={e}', fill=(0, 0, 0))
    sh.save(out)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('image'); ap.add_argument('--face', default='face.json'); ap.add_argument('--out', default='cels')
    ap.add_argument('--keep-closed', action='store_true', help='「閉」の口を元の絵のままにする(既定は、中・開と同じ線で一文字に描き直す)')
    ap.add_argument('--no-shadow-skin', action='store_true', help='顔の影の色を肌として扱わない(影の色の見分けが外れて、髪や頬が茶色く埋まるとき)')
    ap.add_argument('--no-brow', action='store_true', help='目を閉じるコマで眉を下げない')
    a = ap.parse_args()
    face = json.load(open(a.face))
    im = load_rgba(a.image); rgb = im[..., :3]
    D = (face['eye_r'][0] + face['eye_r'][2]) / 2 - (face['eye_l'][0] + face['eye_l'][2]) / 2
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    for pat in ('mouth_*.png', 'eye_[lr]_*.png', 'brow_[lr]_*.png'):   # 前に作ったセルだけ消す(ほかの絵は消さない)
        for old in out.glob(pat): old.unlink()
    cels = {}
    op = im[..., 3] > 128
    sh = None if a.no_shadow_skin else shadow_skin(rgb, face, op)
    if sh is not None:
        # 髪の色と近いなら、影の肌ではなく髪を拾っている(薄茶・金の髪)。髪を肌として埋めると崩れるので使わない
        fx0, fy0, fx1, fy1 = face['face_box']; band = max(8, int(0.15 * (fy1 - fy0)))
        hp = rgb[max(0, fy0 - band):max(1, fy0), fx0:fx1][op[max(0, fy0 - band):max(1, fy0), fx0:fx1]]
        if len(hp) > 50 and np.sqrt(((np.median(hp, axis=0) - np.array(sh)) ** 2).sum()) < 50:
            print(f'影の肌らしい色 RGB={tuple(int(v) for v in sh)} は髪の色に近いので使いません(髪を肌として埋めないため)'); sh = None                           # 顔に影の形がある絵:影の肌の色も「肌」として扱う(影の中の目を明るい肌色で埋めない)
    if sh is not None:
        print(f'影の肌の色を見つけました RGB={tuple(int(v) for v in sh)}(目・口を埋めるとき、影の所は影の色で埋めます)')
        face = dict(face, skin=[list(face['skin']), sh])
    rect, m = mouth_cels(rgb, face, D, not a.keep_closed, op)
    cels['mouth'] = {'rect': rect, 'files': {'closed': 'mouth_closed.png' if 'closed' in m else None, 'mid': 'mouth_mid.png', 'open': 'mouth_open.png'}}
    for k, v in m.items(): save_patch(v, rect, out / f'mouth_{k}.png')
    for key, ol in (('eye_l', True), ('eye_r', False)):
        rect, e = eye_cels(rgb, face, key, D, ol, op)
        cels[key] = {'rect': rect, 'files': {'open': None, 'half': f'{key}_half.png', 'closed': f'{key}_closed.png'}}
        for k, v in e.items(): save_patch(v, rect, out / f'{key}_{k}.png')
        if not a.no_brow:                                    # 閉じるコマで眉のあたりをわずかに下げる(半=1 段、閉=2 段)
            bk = key.replace('eye', 'brow'); files = {'open': None}
            step = max(1.0, 0.014 * D)
            for st, dy in (('half', step), ('closed', 2 * step)):
                tmp = rgb.copy(); tmp[rect[1]:rect[3], rect[0]:rect[2]] = e[st]      # その状態の目を貼った絵から作る(目のセルの上の端と食い違わない)
                br, bimg = brow_shift(tmp, face, key, D, dy)
                if br is None: break
                save_patch(bimg, br, out / f'{bk}_{st}.png', f=1); files[st] = f'{bk}_{st}.png'
            if len(files) == 3: cels[bk] = {'rect': br, 'files': files}
    if ('brow_l' in cels) != ('brow_r' in cels):             # 片方の眉だけ動くと変なので、両方見つかったときだけ動かす
        cels.pop('brow_l', None); cels.pop('brow_r', None)
    json.dump(cels, open(out / 'cels.json', 'w'), indent=1)
    sheet(Image.open(a.image).convert('RGBA'), cels, out, face, out / 'cels_sheet.png')
    print(f'セルと cels.json → {out}/  確かめる絵 {out}/cels_sheet.png')
