#!/usr/bin/env python3
"""単色の地に描いた 1 枚のキャラの絵を、動かすためのパーツ(透過 PNG)に分ける。

  python3 split_parts.py chara.png parts/ [--landmarks landmarks.json] [--skin R,G,B] [--hair R,G,B]

書き出すもの(どれも元の絵と同じ大きさ。順に重ねると元の絵に戻る):
  hair_back.png  後ろ髪(顔の後ろは髪の色で埋める)
  body.png       体と首(髪・あごで隠れていた所は埋める)
  face.png       顔の肌(目・眉・口・前髪を抜いた穴は肌の色で埋める。耳・鼻・ほおはここ)
  eye_white_l/r.png 白目   iris_l/r.png 黒目   lash_l/r.png まつげ・まぶたの線
  brow_l/r.png   眉       mouth.png 口(閉じた線)
  hair_side_l/r.png 横髪  hair_front.png 前髪
  rig.json       パーツの重ね順・奥行き・目や口の場所(リグの下書き)
  landmarks.json 見つけた場所(数字で直して --landmarks で渡し直せる)
  check_grid.jpg 目盛りと見つけた枠を描いた確かめ用の絵
  parts_sheet.png パーツの一覧    recomposed.png 重ね直した絵

l / r は「絵の中で左 / 右」(キャラ本人の左右ではない)。
要るもの: Python 3、Pillow、numpy
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from imgops import lab, dilate, erode, closing, opening, blur, comps, fill_holes, pushpull, convex_hull_mask  # noqa: E402


# ---------- 1. 地の色を抜く ----------
def key_bg(im, lo=28.0, hi=70.0):
    """縁の色を地の色とみなして抜く。返り値: 透け具合(0〜1)、地の色を引いた RGB、地の色。"""
    H, W = im.shape[:2]
    edge = np.concatenate([im[:6].reshape(-1, 3), im[-6:].reshape(-1, 3), im[:, :6].reshape(-1, 3), im[:, -6:].reshape(-1, 3)])
    bg = np.median(edge, axis=0)
    d = np.sqrt(((im - bg) ** 2).sum(-1))
    soft = np.clip((d - lo) / (hi - lo), 0, 1)
    cs, lb = comps(d < hi, 4)
    core = erode(d < lo * 1.3, 1)
    is_bg = np.zeros(lb.max() + 1, bool)
    border = np.unique(np.concatenate([lb[0], lb[-1], lb[:, 0], lb[:, -1]]))
    is_bg[border] = True
    is_bg[np.unique(lb[core])] = True          # 囲まれた地(髪と首のあいだ など)
    is_bg[0] = False
    conn = is_bg[lb]
    a = np.where(conn, soft, 1.0).astype(np.float32)
    a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)), np.float32) / 255.0
    a = blur(a, 0.7)
    aa = np.clip(a, 0.25, 1)[..., None]
    rgb = np.where(a[..., None] < 0.999, (im - bg * (1 - aa)) / aa, im).clip(0, 255)
    return a, rgb.astype(np.float32), bg


# ---------- 2. 色で「髪・肌・暗い線・白」に分ける ----------
def hue_diff(h, h0):
    return np.abs((h - h0 + 180) % 360 - 180)


def classify(rgb, fg, skin_rgb=None, hair_rgb=None):
    LAB = lab(rgb)
    L = LAB[..., 0]; C = np.hypot(LAB[..., 1], LAB[..., 2]); Hh = np.degrees(np.arctan2(LAB[..., 2], LAB[..., 1]))
    ys, xs = np.nonzero(fg)
    top, bot = ys.min(), ys.max()
    fh = bot - top + 1
    dark = fg & (L < 10)
    # 髪の色: 頭のてっぺんの色(--hair で指定もできる)
    if hair_rgb is None:
        band = fg & ~dark
        band[top + max(10, int(fh * 0.05)):] = False
        seed = LAB[band]
        h0 = np.median(seed, 0)
    else:
        h0 = lab(np.array(hair_rgb, np.float32))
    hC = float(np.hypot(h0[1], h0[2])); hH = float(np.degrees(np.arctan2(h0[2], h0[1])))
    if hC >= 14:
        hair_c = fg & (hue_diff(Hh, hH) < 16) & (C >= 0.3 * hC) & (L < h0[0] + 35)
    else:                                   # 黒・灰・白の髪は色あいが使えないので明るさで見る
        hair_c = fg & (C < 14) & (np.abs(L - h0[0]) < 22)
    # 肌の色: 頭のあたりで、髪でも線でもない、いちばん多い色(--skin で指定もできる)
    if skin_rgb is None:
        cand = fg & ~hair_c & ~dark & (L > 45)
        cand[top + int(fh * 0.5):] = False
        P = LAB[cand]
        if len(P) < 50:
            raise SystemExit('肌の色が見つかりません。--skin R,G,B で指定してください')
        rng = np.random.default_rng(0)
        P = P[rng.choice(len(P), min(len(P), 40000), replace=False)]
        Cn = P[rng.choice(len(P), 6, replace=False)]
        for _ in range(20):
            idx = np.argmin(((P[:, None] - Cn[None]) ** 2).sum(-1), 1)
            Cn = np.array([P[idx == k].mean(0) if (idx == k).any() else Cn[k] for k in range(6)])
        cnt = np.bincount(idx, minlength=6).astype(np.float32)
        cc = np.hypot(Cn[:, 1], Cn[:, 2]); ch = np.degrees(np.arctan2(Cn[:, 2], Cn[:, 1]))
        prior = np.where((ch > 20) & (ch < 95) & (cc > 6) & (cc < 45), 1.0, 0.2)   # 肌らしい色あい(だいだい〜うす茶)を少し優先
        s0 = Cn[int(np.argmax(cnt * prior))]
    else:
        s0 = lab(np.array(skin_rgb, np.float32))
    sC = float(np.hypot(s0[1], s0[2])); sH = float(np.degrees(np.arctan2(s0[2], s0[1])))
    skin_c = fg & ~dark & (hue_diff(Hh, sH) < 14) & (C > 0.45 * sC) & (C < 2.3 * sC) & (L > s0[0] - 25)
    both = skin_c & hair_c                   # 両方に当てはまる所は、色あいが近いほうへ
    to_skin = both & (hue_diff(Hh, sH) <= hue_diff(Hh, hH))
    hair_c &= ~to_skin; skin_c &= ~(both & ~to_skin)
    white = fg & ~skin_c & (C < max(6.0, 0.6 * sC)) & (L > 55)      # 白目(影の付いた灰色っぽい白も入れる)
    # 広めの肌: 影の肌・ほお紅も含む(首を探す・眉や口の線を探すときに使う)
    skin_wide = skin_c | (fg & ~dark & ~hair_c & ~white & (L > 40) & (hue_diff(Hh, sH) < 50) & (C > 3) & (C < 3.5 * sC + 12))
    # 首の肌: 影の付いた肌まで(服の色を拾わないように、色あいと鮮やかさをしぼる)
    skin_neck = skin_c | (fg & ~dark & ~hair_c & ~white & (L > 50) & (hue_diff(Hh, sH) < 25) & (C > 3) & (C < 3.0 * sC + 8))
    return dict(LAB=LAB, L=L, C=C, dark=dark, hair_c=hair_c, skin_c=skin_c, skin_wide=skin_wide, skin_neck=skin_neck, white=white, hair_lab=h0, skin_lab=s0,
                hue_gap=float(hue_diff(np.float32(hH), sH)), hair_chroma=hC,
                top=int(top), bot=int(bot))


def box_of(mask):
    ys, xs = np.nonzero(mask)
    return [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]


def in_box(shape, b):
    m = np.zeros(shape, bool); m[max(0, b[1]):b[3], max(0, b[0]):b[2]] = True
    return m


# ---------- 3. 髪・顔・目・眉・口を見つける ----------
def hair_mask(cl, fg, H0, inside, keep_out):
    """髪の色(と暗い線)のかたまりのうち、髪らしいものを集める。inside の中だけで閉じているもの(眉)は入れない。"""
    Hh = H0 & ~keep_out
    cs, lb = comps(opening(Hh, 2), 150)                    # 細い線(顔や服の輪郭)でつながらないように
    main = np.zeros(fg.shape, bool)
    core_bottom = None; later = []
    for area, x0, y0, x1, y1, i in cs:                       # 大きい順。いちばん大きいかたまりを頭の髪とみなす
        m = lb == i
        if cl['hair_c'][m].mean() >= 0.5 and (inside is None or (m & ~inside).sum() >= 0.05 * area):
            if core_bottom is None: core_bottom = y1
            elif y0 >= core_bottom: later.append(m); continue
            main |= m
    for _ in range(2):                                        # 頭の髪より下で始まるかたまりは、髪のすぐそば(絵の 2.5%)にあるものだけ髪にする
        near = dilate(main, max(8, int(0.025 * max(fg.shape))))   # (服の、髪に似た色の影を拾わないため)
        for m in later:
            if (m & near).any(): main |= m
    cg, lg = comps((dilate(main, 3) & Hh) | main, 1)
    return np.isin(lg, np.unique(lg[main]))


def find_regions(cl, fg, lm_in):
    H, W = fg.shape
    notes = []
    H0 = (cl['hair_c'] | cl['dark']) & fg
    main0 = hair_mask(cl, fg, H0, None, np.zeros((H, W), bool))
    # 顔の肌: 髪でない肌色のいちばん大きいかたまり
    sk = cl['skin_c'] & ~dilate(main0, 1)
    cs, lb = comps(sk, 200)
    fgh = cl['bot'] - cl['top']
    cs = [c for c in cs if (c[2] + c[4]) / 2 < cl['top'] + 0.6 * fgh]
    if not cs:
        raise SystemExit('顔の肌が見つかりません。--skin R,G,B で肌の色を指定してください')
    face_skin = lb == cs[0][5]
    hull = convex_hull_mask(face_skin) & fg                # 顔のだいたいの範囲(耳まで含む)
    fb = box_of(face_skin)
    if 'face_box' in lm_in: fb = lm_in['face_box']
    chin_y = lm_in.get('chin_y', fb[3])
    fw, fhh = fb[2] - fb[0], fb[3] - fb[1]
    fcx = (fb[0] + fb[2]) / 2
    thick_hair = dilate(erode(cl['hair_c'], 4), 4)         # 太い髪の束(細い赤い線=下まつげ などは入らない)
    # 目: 白目(白いかたまり)から探す。髪の束と、その輪郭の線(3 画素)は目に入れない
    eyes = {}
    hcc, hcl = comps(cl['hair_c'], 1)                       # 太い束とつながった髪色の画素(目にかかる細い毛先も)は目に入れない
    hair_conn = np.isin(hcl, np.unique(hcl[thick_hair & (hcl > 0)]))
    cand_px = fg & ~face_skin & ~dilate(thick_hair, 3) & ~hair_conn & ~(dilate(hair_conn, 2) & cl['dark'])
    wc, wl = comps(cl['white'] & hull, 12)
    for side in ('l', 'r'):
        key = 'eye_' + side
        if key in lm_in:
            win = in_box((H, W), lm_in[key])
            seed = cl['white'] & win & hull
            if not seed.any(): seed = cand_px & win
        else:
            cand = [c for c in wc if abs((c[1] + c[3]) / 2 - fcx) > 0.07 * fw and (((c[1] + c[3]) / 2 < fcx) == (side == 'l'))
                    and fb[1] + 0.15 * fhh < (c[2] + c[4]) / 2 < fb[1] + 0.75 * fhh and fb[0] < (c[1] + c[3]) / 2 < fb[2]]
            if not cand:
                notes.append(f'{key}: 白目が見つからない(--landmarks で eye_{side} の枠を渡す)'); continue
            big = cand[0]
            cand = [c for c in cand if c[0] >= 0.12 * big[0] and abs((c[2] + c[4]) / 2 - (big[2] + big[4]) / 2) < 0.6 * (big[4] - big[2]) + 4
                    and abs((c[1] + c[3]) / 2 - (big[1] + big[3]) / 2) < 0.3 * fw]
            seed = np.isin(wl, [c[5] for c in cand])
            sb = box_of(seed); w, h = sb[2] - sb[0], sb[3] - sb[1]
            win = in_box((H, W), [int(sb[0] - 0.45 * w), int(sb[1] - 0.9 * h), int(sb[2] + 0.45 * w), int(sb[3] + 0.5 * h)])
        ec, el = comps(cand_px & win, 4)
        ids = [c[5] for c in ec if (seed & (el == c[5])).any()]
        if not ids:
            notes.append(f'{key}: 目のかたまりが取れない'); continue
        eyes[side] = dict(all=np.isin(el, ids), seed=seed & np.isin(el, ids), hairish=dilate(hair_conn | thick_hair, 3), hair_conn=hair_conn | thick_hair)
    used = np.zeros((H, W), bool)
    for e in eyes.values(): used |= e['all']
    main = hair_mask(cl, fg, H0, hull, dilate(used, 1))
    face_fill = fill_holes(closing(face_skin | used, 10))
    nonskin = (hull | face_fill) & fg & ~face_skin & ~main
    # 眉・口は細い線のことが多いので、「まわりより暗い画素」と「肌でない画素」の両方から探す
    Lb = blur(cl['L'] / 100.0, 5) * 100.0
    line = fg & ((Lb - cl['L'] > 6) | (nonskin & ~cl['skin_wide']))
    near_hair = dilate(main, 2)
    # 眉: 目の上にある、髪に触れていない細長いかたまり
    brows = {}
    for side, e in eyes.items():
        key = 'brow_' + side
        eb = box_of(e['all']); ew, eh = eb[2] - eb[0], eb[3] - eb[1]
        win = in_box((H, W), lm_in[key]) if key in lm_in else in_box((H, W), [eb[0] - int(0.2 * ew), eb[1] - int(1.3 * eh), eb[2] + int(0.2 * ew), eb[1] - 1])
        bc, bl = comps(closing(line & ~used & ~main & win & (hull | face_fill), 1), 20)
        bc = [c for c in bc if (c[3] - c[1]) >= 0.35 * ew and (c[3] - c[1]) > 1.5 * (c[4] - c[2])]
        hit = [c for c in bc if (near_hair & (bl == c[5])).sum() > 0.2 * c[0]]
        bc = [c for c in bc if c not in hit]
        if bc:
            brows[side] = bl == bc[0][5]
        elif hit:
            notes.append(f'{key}: 眉らしい線が前髪に触れている(前髪の切れはしと区別できないので、パーツにせず顔に残す。枠を渡しても同じ)')
        else:
            notes.append(f'{key}: 眉が見つからない(前髪に隠れている・髪と同じ色でつながっている絵では分けられない。顔か前髪に残る)')
    for b in brows.values(): used |= b
    # 口: 目より下・顔のまん中にある、いちばん横に長い線。同じ高さに並ぶ切れはし(「へ」の字の左右)もまとめる
    mouth = None
    if eyes:
        eye_bot = max(box_of(e['all'])[3] for e in eyes.values())
        if 'mouth' in lm_in:
            win = in_box((H, W), lm_in['mouth'])
        else:
            win = in_box((H, W), [int(fcx - 0.3 * fw), int(eye_bot + 0.3 * (chin_y - eye_bot)), int(fcx + 0.3 * fw), int(chin_y - 0.06 * fhh)])
        mm = line & ~used & ~main & win
        mc, ml = comps(mm, 6)
        if mc:
            mc.sort(key=lambda c: -(c[3] - c[1]))
            w0 = mc[0]; band = max(4.0, 0.035 * fhh)
            ids = [c[5] for c in mc if abs((c[2] + c[4]) / 2 - (w0[2] + w0[4]) / 2) <= band + (w0[4] - w0[2]) / 2 and (c[3] - c[1]) >= 0.1 * (w0[3] - w0[1])
                   and (c[4] - c[2]) <= max(6, 0.8 * (c[3] - c[1])) and abs((c[1] + c[3]) / 2 - fcx) < 0.24 * fw]
            mouth = np.isin(ml, ids)
            if (box_of(mouth)[2] - box_of(mouth)[0]) < 0.12 * fw:
                notes.append('mouth: 口の線が短い(顔の幅の 12% 未満)。線の一部しか取れていないかもしれない。mouth の枠を渡すか、そのまま伝える')
        else:
            notes.append('mouth: 口が見つからない(--landmarks で mouth の枠を渡す)')
    return dict(main=main, face_skin=face_skin, face_fill=face_fill, hull=hull, face_box=fb, chin_y=int(chin_y), eyes=eyes, brows=brows,
                mouth=mouth, notes=notes)


def smooth_curve(xs, ys, x_all, tol=5.0):
    """ばらつきのある点列から、外れ値を除いたなめらかな曲線を作る。"""
    xs = np.asarray(xs, np.float32); ys = np.asarray(ys, np.float32)
    keep = np.ones(len(xs), bool)
    for _ in range(3):
        if keep.sum() < 4: break
        co = np.polyfit(xs[keep], ys[keep], 2)
        keep = np.abs(np.polyval(co, xs) - ys) <= tol
    if keep.sum() < 4: keep[:] = True
    y = np.interp(x_all, xs[keep], ys[keep])
    k = 7
    y = np.convolve(np.pad(y, k // 2, mode='edge'), np.ones(k, np.float32) / k, mode='valid')
    return y


def envelope_points(xs, ys, tol):
    """点列 (xs, ys) を上から輪ゴムで押さえたとき、輪ゴムから tol 以内にある点を True で返す(y が小さい側)。"""
    order = np.argsort(xs)
    hull = []
    for i in order:
        while len(hull) >= 2:
            (x1, y1), (x2, y2) = (xs[hull[-2]], ys[hull[-2]]), (xs[hull[-1]], ys[hull[-1]])
            if (x2 - x1) * (ys[i] - y1) - (y2 - y1) * (xs[i] - x1) <= 0: hull.pop()
            else: break
        hull.append(i)
    env = np.interp(xs, xs[hull], ys[hull])
    return ys - env <= tol


def split_eye(rgb, cl, e):
    """目のかたまりを「白目(目の開いている範囲)・黒目・まつげ」に分ける。"""
    E = e['all']
    b = box_of(E); x0, y0, x1, y1 = b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3
    Ec = E[y0:y1, x0:x1]
    D = (cl['L'][y0:y1, x0:x1] < 18) & Ec
    Hc = cl['hair_c'][y0:y1, x0:x1] & Ec
    seed = e['seed'][y0:y1, x0:x1] & Ec
    h, w = Ec.shape
    eh = b[3] - b[1]
    sys_, sxs = np.nonzero(seed)
    if len(sxs) < 8: return None
    sx0, sx1 = sxs.min(), sxs.max() + 1
    smid = sys_.mean()
    # 黒目のある列を先に決める: 白目の高さの範囲で、暗い画素(瞳・黒目の縁)が縦に多い列の、いちばん長い並び。
    # 黒目の中の明るい所(うすい色の黒目・光の点)を白目とまちがえないように、この列の白はまぶたの線に使わない
    Lc0 = cl['L'][y0:y1, x0:x1]
    r0, r1 = int(sys_.min()), int(sys_.max()) + 1
    dcount = ((Lc0[r0:r1] < 35) & Ec[r0:r1]).sum(0)
    isdark = dcount >= 0.25 * (r1 - r0)
    isdark[:sx0] = False; isdark[sx1:] = False
    dd = np.diff(np.concatenate(([0], isdark.astype(np.int8), [0])))
    mid_ = (sx0 + sx1) / 2; half_ = max(1.0, (sx1 - sx0) / 2)      # 目尻の太いまつげを瞳とまちがえないように、まん中に近い並びを優先する
    runs_ = sorted(((float(dcount[a_:b_].sum()) * max(0.15, 1 - 1.3 * abs((a_ + b_) / 2 - mid_) / half_), a_, b_)
                    for a_, b_ in zip(np.nonzero(dd == 1)[0], np.nonzero(dd == -1)[0]) if b_ - a_ >= 3), reverse=True)
    icols = np.zeros(w, bool)
    if runs_:
        # 瞳だけが暗い(黒目の色がうすい)絵では暗い列がせまいので、黒目の幅は「白目の高さの 0.96 倍」より小さくしない
        xp = (runs_[0][1] + runs_[0][2] - 1) / 2; half = max((runs_[0][2] - runs_[0][1]) / 2, 0.48 * (r1 - r0))
        icols[max(0, int(round(xp - half))):int(round(xp + half)) + 1] = True
    seed_all = seed
    seed = seed & ~icols[None, :]
    if seed.sum() < 8: seed = seed_all; icols[:] = False
    # 白目の上の端・下の端の点から、まぶたの線を放物線で求める。
    # 黒目の列は白目がとぎれる(黒目の上半分は影で暗く、まつげと色で見分けられない)ので、左右の白目の端をなめらかにつなぐ。
    # 黒目の下に細く見える白(三日月)は上の線の点に使わない(点列を輪ゴムで囲んだ外側の点だけを使う)
    wx, wt, wb = [], [], []
    for x in range(sx0, sx1):
        sc = np.nonzero(seed[:, x])[0]
        if len(sc) >= 2: wx.append(x); wt.append(sc[0]); wb.append(sc[-1] + 1)
    if len(wx) < 6: return None
    wx = np.array(wx, np.float32); wt = np.array(wt, np.float32); wb = np.array(wb, np.float32)
    pad = max(2, int(0.06 * (sx1 - sx0)))
    xa = np.arange(max(0, sx0 - pad), min(w, sx1 + pad))

    def lid(ys, sign):
        near = envelope_points(wx, ys * sign, 1.5)
        span = wx[near].max() - wx[near].min()
        deg = 2 if span > 0.5 * (sx1 - sx0) and near.sum() >= 8 else 1
        return np.polyval(np.polyfit(wx[near], ys[near], deg), xa)
    top = lid(wt, 1.0); bot = lid(wb, -1.0)
    for i, x in enumerate(xa):
        sc = np.nonzero(seed[:, x])[0]
        if len(sc) >= 2:
            top[i] = min(top[i], sc[0]); bot[i] = max(bot[i], sc[-1] + 1)
        elif icols[x]:                         # 黒目の列の下の端: 下まぶたの線(髪色の線)を飛ばした所まで
            col = np.nonzero(Ec[:, x] & ~cl['skin_wide'][y0:y1, x0:x1][:, x])[0]
            if len(col):
                bt = col[-1]; n = 0
                while bt > smid and Hc[bt, x] and n < 0.2 * eh: bt -= 1; n += 1
                if bot[i] < bt + 1 <= bot[i] + 0.25 * eh: bot[i] = bt + 1
    # 黒目の列: 左右の白目を結んだ線より、本当のまぶたは上にふくらんでいる。上まつげの「上の縁」は肌との境目で
    # はっきり分かるので、そこから「白目の列で測ったまつげの太さ」だけ下がった所を、まぶたの線にする
    Lc = cl['L'][y0:y1, x0:x1]
    D2 = Ec & ((Lc < 50) | cl['white'][y0:y1, x0:x1])       # まつげ・黒目・光の点(肌の影の色は入れない)
    lash_top = np.zeros(len(xa)); thick = np.full(len(xa), np.nan); has_w = np.zeros(len(xa), bool)
    for i, x in enumerate(xa):
        sc = np.nonzero(seed[:, x])[0]
        has_w[i] = len(sc) >= 2 and sc[0] <= top[i] + 3
        if has_w[i]:
            y = int(sc[0]); n = 0                             # 白目の上の「影の付いた白目」も目の開きに入れる(暗いまつげに当たるまで上へ)
            while y > 0 and Ec[y - 1, x] and Lc[y - 1, x] >= 30 and n < 0.3 * eh: y -= 1; n += 1
            top[i] = min(top[i], y)
            yl = y
            while yl > 0 and Ec[yl - 1, x] and Lc[yl - 1, x] < 30: yl -= 1
            lash_top[i] = yl
            if 1 <= y - yl <= 0.4 * eh: thick[i] = y - yl
        else:
            y = min(max(int(round(top[i])), 0), h - 1)
            while y > 0 and D2[y, x]: y -= 1
            lash_top[i] = y + 1
    okk = np.isfinite(thick)
    if okk.sum() >= 3:
        idx = np.arange(len(xa))
        thick_i = np.interp(idx, idx[okk], thick[okk])
        alt = lash_top + thick_i
        ap = np.pad(alt, 4, mode='edge')
        alt = np.median(np.stack([ap[j:j + len(alt)] for j in range(9)]), 0)
        inner = (xa >= sx0) & (xa < sx1) & ~has_w              # 太さが片側でしか測れなかったときは、その値をそのまま使う
        top = np.where(inner, np.minimum(top, np.maximum(alt, top - 0.2 * eh)), top)   # 上げすぎない(前髪の線がまつげに重なる絵で、開きがとがるのを防ぐ)
    k = 5
    top = np.convolve(np.pad(top, k // 2, mode='edge'), np.ones(k) / k, mode='valid')
    bot = np.convolve(np.pad(bot, k // 2, mode='edge'), np.ones(k) / k, mode='valid')
    yy = np.arange(h)[:, None]
    op = np.zeros((h, w), bool)
    op[:, xa] = (yy >= np.round(top)[None, :]) & (yy < np.round(bot)[None, :])
    op &= dilate(fill_holes(closing(Ec, 3)), 1)
    oc, ol = comps(op, 8)
    if not oc: return None
    op = fill_holes(closing(ol == oc[0][5], 2))
    Wh = cl['white'][y0:y1, x0:x1] & op
    oys = np.nonzero(op.any(1))[0]; oxs = np.nonzero(op.any(0))[0]
    if icols.any():
        # 黒目 = 黒目の列の幅の、縦長の丸。白目 = その外の白
        ix = np.nonzero(icols)[0]; icx = (ix[0] + ix[-1]) / 2; irx = (ix[-1] - ix[0]) / 2 + 1
        iry = max(irx, (oys[-1] - oys[0]) / 2) * 1.2; icy = oys[-1] + 1 - min(iry, irx * 1.1)
        yy_, xx_ = np.mgrid[0:h, 0:w]
        ir = op & (((xx_ - icx) / irx) ** 2 + ((yy_ - icy) / iry) ** 2 <= 1)
        scl = Wh & ~ir
    else:
        wc, wl = comps(Wh, 3)
        rim = op & ~erode(op, 3)
        low = np.zeros((h, w), bool); low[int((oys[0] + oys[-1]) / 2):] = True
        big = wc[0][0] if wc else 0
        scl = np.zeros((h, w), bool)
        for c in wc:                              # 白目 = 大きい白と、下の縁に触れている白。黒目の中の白(光の点)は黒目に残す
            m = wl == c[5]
            if c[0] >= 0.2 * big or (m & rim & low).any(): scl |= m
        ir = opening(op & ~dilate(scl, 1), max(2, int(0.07 * (oxs[-1] - oxs[0]))))   # 細い帯(白目の影)は黒目に入れない
        ic, il = comps(ir, 6)
        if not ic: return None
        ir = closing(fill_holes(il == ic[0][5]), 2)
        ir = dilate(ir, 1) & op
    # まつげ・まぶたの線 = 目のまわり(開きの高さの半分まで)の、肌よりはっきり暗い画素と髪色の線。肌の影は顔に残す
    oh = oys[-1] - oys[0]
    reach = int(0.5 * oh) + 4
    line = Ec & ((cl['L'][y0:y1, x0:x1] < cl['skin_lab'][0] - 30) | Hc)
    # まつげは、目の開きのすぐまわり(開きの高さの 0.3 倍+3 画素)まで。それより遠い線は前髪の毛先の線のことが多い
    lash = line & dilate(op, int(0.3 * oh) + 3) & ~erode(op, 1)
    lc, ll = comps(lash | op, 1)                # 目とつながっていない線(離れたほくろ など)は入れない
    lash &= ll == ll[op][0]
    # 上まつげは太い所と、そこから 2 画素以内の線だけにする。それより細く離れた線(二重の線・まつげの先・前髪の毛先の線)は
    # 別のパーツ(lid)にして、目を閉じるとき、下げながら消す(閉じた目の上に取り残さない)
    upper = np.zeros((h, w), bool); upper[:int((oys[0] + oys[-1]) / 2)] = True
    core = opening(lash & upper, 1)
    keep = (dilate(core, 2) & lash) | (lash & ~upper)
    if core.any():                            # 上まつげより明るい画素(まつげに重なった前髪の色)は、まつげに入れない
        keep &= (Lc < float(np.median(Lc[core])) + 18) | ~upper
    cand = (line & dilate(op, reach) & ~op & upper) & ~keep
    lash = keep
    lid = cand & ~dilate(lash, 1)
    hairish = e['hairish'][y0:y1, x0:x1]
    dc, dl = comps(lid, 1)
    for c in dc:                              # 髪に触れている線(前髪の毛先)は lid に入れない(顔に残す)
        m = dl == c[5]
        if (m & hairish).any(): lid &= ~m
    return dict(box=[x0, y0, x1, y1], open=op, sclera=scl & ~ir, iris=ir, lash=lash, lid=lid)

def mirror_fill(rgb, known, hole, fallback):
    """穴(hole)を、同じ行の穴のすぐ外の模様を折り返して写して埋める(編み目などの模様を残すため)。"""
    out = fallback.copy()
    H, W = hole.shape
    for y in np.nonzero(hole.any(1))[0]:
        d = np.diff(np.concatenate(([0], hole[y].astype(np.int8), [0])))
        for a, b in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]):
            n = b - a
            xs = np.arange(a, b)
            dl = xs - a + 1; dr = b - xs
            sl = a - dl; sr = b - 1 + dr
            okl = (sl >= 0) & known[y, np.clip(sl, 0, W - 1)]; okr = (sr < W) & known[y, np.clip(sr, 0, W - 1)]
            wl = np.where(okl, 1.0 / dl, 0.0); wr = np.where(okr, 1.0 / dr, 0.0)
            tot = wl + wr
            use_l = wl >= wr
            src = np.where(use_l, np.clip(sl, 0, W - 1), np.clip(sr, 0, W - 1))
            ok = tot > 0
            # 近いほうの縁から写し、穴のまん中では両側をなだらかに混ぜる
            cl_ = rgb[y, np.clip(sl, 0, W - 1)]; cr_ = rgb[y, np.clip(sr, 0, W - 1)]
            mix = (cl_ * wl[:, None] ** 2 + cr_ * wr[:, None] ** 2) / np.maximum(wl ** 2 + wr ** 2, 1e-9)[:, None]
            out[y, xs[ok]] = mix[ok]
    return out


def soft(mask, r=0.6):
    return np.clip(blur(np.asarray(mask, np.float32), r), 0, 1)


def rgba(rgb, a):
    return np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1)[..., None] * 255]).astype(np.uint8)


def save(path, arr):
    arr = arr.copy(); arr[arr[..., 3] == 0] = 0          # 透明な所の色は消す(ファイルが小さくなる)
    Image.fromarray(arr, 'RGBA').save(path, optimize=True)


# ---------- 4. パーツを書き出す ----------
def build(src, out, lm_in, skin_rgb, hair_rgb, lo, hi):
    os.makedirs(out, exist_ok=True)
    im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    H, W = im.shape[:2]
    alpha, rgb, bg = key_bg(im, lo, hi)
    fg = alpha > 0.5
    fc, fl = comps(fg, 1)                                    # キャラから離れた小さなかけら(絵の 0.05% 未満)は捨てる
    if len(fc) > 1:
        drop = np.isin(fl, [c[5] for c in fc[1:] if c[0] < 0.0005 * H * W])
        alpha[dilate(drop, 2) & ~(fl == fc[0][5])] = 0.0; fg = alpha > 0.5
    cl = classify(rgb, fg, skin_rgb, hair_rgb)
    R = find_regions(cl, fg, lm_in)
    inside = erode(R['face_fill'], 2) & (alpha < 0.99)
    if inside.sum() > 0:                                     # 顔の中で地の色に近い所(灰緑の目 など)が抜けていたら戻して、やり直す
        alpha[inside] = 1.0; rgb[inside] = im[inside]; fg = alpha > 0.5
        cl = classify(rgb, fg, skin_rgb, hair_rgb)
        R = find_regions(cl, fg, lm_in)
        R['notes'].append(f'顔の中で地の色に近い画素 {int(inside.sum())} 個を、地として抜かずに戻した(目や光の点が地の色に近い)')
    main, face_fill, face_skin = R['main'], R['face_fill'], R['face_skin']
    fb, chin_y = R['face_box'], R['chin_y']
    fw, fhh = fb[2] - fb[0], fb[3] - fb[1]
    fcx = (fb[0] + fb[2]) / 2
    yy, xx = np.mgrid[0:H, 0:W]
    parts = {}
    lm = dict(face_box=fb, chin_y=chin_y)

    # 目
    eye_info = {}
    holes = np.zeros((H, W), bool)
    for side, e in R['eyes'].items():
        s = split_eye(rgb, cl, e)
        if s is None:
            R['notes'].append(f'eye_{side}: 白目と黒目に分けられなかった(目は顔に残す)'); continue
        x0, y0, x1, y1 = s['box']
        full = lambda m: np.pad(m, ((y0, H - y1), (x0, W - x1)))
        op, scl, ir, la = full(s['open']), full(s['sclera']), full(s['iris']), full(s['lash'])
        # 目の開きの上にかかった前髪(髪の束とつながった髪色の画素)は、目のパーツではなく前髪に入れる
        # (目のパーツに入れると、目を閉じたとき前髪が欠けて、埋めた肌が斑に見える)
        over_eye = dilate(e['hair_conn'], 1) & (op | la) & (cl['hair_c'] | cl['dark']) & dilate(e['hair_conn'] & ~dilate(op | la, 1), 6)
        if over_eye.sum() > 8:
            main |= over_eye; la = la & ~over_eye
            R['notes'].append(f'eye_{side}: 目にかかった前髪 {int(over_eye.sum())} 画素を前髪のパーツに入れた(その下の白目・黒目は、まわりの色で埋めた)')
        wrgb = rgb.copy()
        wrgb[y0:y1, x0:x1] = pushpull(rgb[y0:y1, x0:x1], erode(s['sclera'], 1).astype(np.float32))
        parts[f'eye_white_{side}'] = rgba(wrgb, soft(op))
        # 黒目: まぶたに隠れている上の部分を、上へのばして足す(目線を下げても欠けないように)
        ib = box_of(ir); ext = int(0.3 * (ib[3] - ib[1]))
        irgb = rgb.copy(); ia = ir.copy()
        if (ir & over_eye).any():
            irgb[y0:y1, x0:x1] = pushpull(rgb[y0:y1, x0:x1], (ir & ~dilate(over_eye, 1))[y0:y1, x0:x1].astype(np.float32))
            keep_ = (ir & ~dilate(over_eye, 1)); irgb[keep_] = rgb[keep_]
        tops = {x: np.nonzero(ir[:, x])[0][0] for x in range(ib[0], ib[2]) if ir[:, x].any()}
        if tops:                                             # 足す色は、黒目の上の端の色を横にならしたもの(列ごとに写すと縦じまになる)
            xs_ = np.array(sorted(tops)); cols_ = np.stack([rgb[min(tops[x] + 1, H - 1), x] for x in xs_])
            k = 9; cp = np.pad(cols_, ((k // 2, k // 2), (0, 0)), mode='edge')
            cols_ = np.stack([cp[j:j + len(xs_)] for j in range(k)]).mean(0)
            for x, c in zip(xs_, cols_):
                t0 = tops[x]
                if t0 - ext >= 0: irgb[t0 - ext:t0, x] = c; ia[t0 - ext:t0, x] = True
        parts[f'iris_{side}'] = rgba(irgb, soft(ia))
        parts[f'lash_{side}'] = rgba(rgb, soft(dilate(la, 1) & ~erode(op, 1)))
        ld = full(s['lid'])
        if ld.sum() > 12:
            parts[f'lid_{side}'] = rgba(rgb, soft(dilate(ld, 1) & ~dilate(la, 1)))
            la = la | ld
        holes |= dilate(op | la, 2)
        eye_info[side] = dict(box=box_of(op | la), open=box_of(op), iris=ib)
        lm[f'eye_{side}'] = eye_info[side]['box']
    for side, b in R['brows'].items():
        parts[f'brow_{side}'] = rgba(rgb, soft(dilate(b, 1)))
        holes |= dilate(b, 3)
        lm[f'brow_{side}'] = box_of(b)
    mouth_info = None
    if R['mouth'] is not None:
        m = R['mouth']
        parts['mouth'] = rgba(rgb, soft(dilate(m, 1)))
        holes |= dilate(m, 3)
        mb = box_of(m)
        line = rgb[m & (cl['L'] <= np.percentile(cl['L'][m], 30))].mean(0)
        mouth_info = dict(box=mb, line_color=[int(v) for v in line])
        lm['mouth'] = mb

    # 顔: 肌のかたまり+輪郭の線。目・眉・口・前髪の下は肌で埋める
    eye_y = int(np.mean([(v['box'][1] + v['box'][3]) / 2 for v in eye_info.values()])) if eye_info else int(fb[1] + 0.45 * fhh)
    cut_y = int(lm_in.get('hair_cut_y', eye_y))
    lm['hair_cut_y'] = cut_y
    # あごの輪郭の線(顔のすぐ外の 4 画素の、肌よりはっきり暗い画素)は顔に持たせる。
    # 線の外側の髪が影の色(暗い)なら後ろ髪なので、線は赤みのある画素ごと顔へ移し、髪からは外す
    # (両方に入れると、髪がゆれたとき線が二重になる。画素ごとに決めると点線になるので、あたりの多数決で決める)
    Lm = blur(np.where(main, cl['L'] / 100.0, 0), 4) / np.maximum(blur(main.astype(np.float32), 4), 1e-3) * 100.0
    behind_dark = blur((Lm < 0.6 * float(cl['hair_lab'][0])).astype(np.float32), 6) > 0.5
    band = dilate(face_fill, 4) & fg & ~face_fill & (cl['L'] < cl['skin_lab'][0] - 25) & (yy > cut_y)
    outline = band & (~cl['hair_c'] | behind_dark)
    main &= ~(outline & behind_dark)
    # 髪が顔・体の「前にかかる」絵か、「後ろに流れる」絵かを決める(目の高さより下の髪のうち、顔や体に重なっている割合)
    rest0 = fg & ~main & ~face_fill & (yy > chin_y)
    rowfill0 = np.zeros((H, W), bool)
    for y in range(chin_y, H):
        xs = np.nonzero(rest0[y])[0]
        if len(xs): rowfill0[y, xs[0]:xs[-1] + 1] = True
    side_all = main & (yy >= cut_y)
    over = side_all & (dilate(face_fill, 2) | rowfill0)
    hair_in_front = bool(lm_in.get('hair_in_front', over.sum() > 0.12 * max(1, side_all.sum())))
    lm['hair_in_front'] = hair_in_front
    front = (main & (yy < cut_y + 2)) if hair_in_front else ((main & (yy < cut_y + 2)) | (main & dilate(face_fill, 1)))
    # 髪の下へ肌を広げるのは、顔の前にかかる髪の下だけ(後ろへ流れる髪の所へ広げると、輪郭の外に肌色の段が見える)
    under_hair = dilate(face_fill, 10) & (main if hair_in_front else front)
    face_mask = (face_fill & ~main) | outline | under_hair | (face_fill & main)
    known = (face_skin | (cl['skin_wide'] & face_fill)) & ~dilate(holes | main, 2)      # 影の付いた肌も埋める色のもとにする(埋めた所だけ明るい斑になるのを防ぐ)
    frgb = rgb.copy()
    fill_zone = (holes | (main & face_mask) | under_hair) & ~outline
    b = box_of(face_mask); x0, y0, x1, y1 = max(0, b[0] - 8), max(0, b[1] - 8), min(W, b[2] + 8), min(H, b[3] + 8)
    filled = pushpull(rgb[y0:y1, x0:x1], known[y0:y1, x0:x1].astype(np.float32))
    z = fill_zone[y0:y1, x0:x1]
    sub = frgb[y0:y1, x0:x1]; sub[z] = filled[z]

    # 体: 髪でも顔でもない所のうち、下の端につながるかたまり
    rest = fg & ~main & ~face_mask
    rc, rl = comps(rest, 30)
    body0 = np.zeros((H, W), bool)
    if rc:
        bottom_ids = [c[5] for c in rc if c[4] >= H - 2 or c[4] >= cl['bot'] - 2]
        body0 = np.isin(rl, bottom_ids if bottom_ids else [rc[0][5]])
    leftover = rest & ~body0 & (yy < chin_y + 0.15 * fhh)      # 耳飾りなど、頭のまわりの残り
    lc, ll = comps(leftover, 1)
    near_face = dilate(face_fill | outline, 6); near_hair = dilate(main, 3)
    to_face = np.zeros((H, W), bool)
    for c in lc:                                               # 顔に触れているものは顔へ、髪の縁のかけらは髪へ
        m = ll == c[5]
        if (m & near_face).any() or not (m & near_hair).any(): to_face |= m
        else: main |= m
    face_mask |= to_face
    parts['face'] = rgba(frgb, soft(face_mask, 0.8) * np.maximum(alpha, face_mask & ~dilate(~fg, 2)))
    body0 |= rest & ~leftover

    # 首: あごのすぐ下から始まる肌(影の肌も含む)。体とは別のパーツにして、頭と体の動きの差をここで吸収する
    ext = int(0.14 * fhh)
    sw = cl['skin_neck'] & body0 & (yy > chin_y - 2) & (yy < chin_y + 1.2 * fhh)
    nc, nl = comps(closing(sw, 3) & body0, 80)
    neck0 = np.zeros((H, W), bool)
    for c in nc:
        if c[2] <= chin_y + 0.12 * fhh and c[1] < fb[2] and c[3] > fb[0] and c[0] > 0.01 * fw * fhh and (c[3] - c[1]) <= 1.6 * fw:
            neck0 |= nl == c[5]
    neck0 = fill_holes(neck0) & body0
    has_neck = neck0.sum() > 0.02 * fw * fhh
    under_face = np.zeros((H, W), bool)                        # あごの下へ少しのばす所(顔のパーツに隠れている範囲だけ)
    src0 = neck0 if has_neck else body0
    ny = min(H - 1, chin_y + 4)
    xs = np.nonzero(src0[ny])[0]
    if len(xs):                                                # 首の幅から、上へ行くほど左右に広げる(いちばん上で顔の幅の 2 割ずつ)。
        wd = 0.2 * fw if has_neck else 0.0                     # 首を振る・上を向くと見える、あごの下と首の両脇を、髪ではなく首の影の肌にする
        y_top = max(0, chin_y - int(0.22 * fhh))               # (四角く広げると、角が階段に見える)
        for y in range(y_top, ny + 1):
            k = (ny - y) / max(1, ny - y_top)
            under_face[y, max(0, int(xs[0] - wd * k)):int(xs[-1] + 1 + wd * k)] = True
    under_face &= face_mask & ~to_face
    if has_neck:
        body0 &= ~neck0
        neck_mask = neck0 | under_face | (dilate(neck0, 10) & body0)      # 下は体のパーツの下へ 10 画素もぐらせる
        known = neck0 & ~dilate(main | face_mask, 2)
        nrgb = pushpull(rgb, erode(known, 1).astype(np.float32))
        nrgb[known] = rgb[known]
        parts['neck'] = rgba(nrgb, soft(neck_mask, 1.2) * np.maximum(alpha, neck_mask & ~dilate(~fg, 2)))

    rowfill = np.zeros((H, W), bool)
    for y in range(H):
        xs = np.nonzero((body0 | neck0)[y])[0]
        if len(xs): rowfill[y, xs[0]:xs[-1] + 1] = True

    # 髪の縁の掃除: 縁の 2 画素にある「髪よりずっと明るく、髪の色でもない画素」(地の色・肌の色の混ざり)は透明にし、
    # 縁の 1 画素の色は、内側の髪の色に置き換える(動かしたとき、髪の輪郭に白い点や毛羽が出ないように)
    hair_L = float(cl['hair_lab'][0])
    edge_bad = main & ~erode(main, 2) & ~cl['hair_c'] & (cl['L'] > hair_L + 30)
    hcore = erode(main, 1) & ~edge_bad
    hair_rgb = pushpull(rgb, hcore.astype(np.float32)); hair_rgb[hcore] = rgb[hcore]
    edge_ok = 1.0 - soft(edge_bad, 0.5)

    if hair_in_front:
        # 前にかかる髪: 前髪(目の高さより上)・横髪(下、左右。体の前)・後ろ髪(顔の後ろを埋めた写し)。髪の下の体は埋める
        body_mask = body0 | (rowfill & fg & (yy > chin_y) & ~neck0) | (under_face if not has_neck else False)
        known = body0 & ~dilate(main | (face_mask & ~to_face), 3)       # 髪や顔の輪郭の線が残らないように 3 画素ひかえる
        brgb = pushpull(rgb, known.astype(np.float32))
        brgb = mirror_fill(rgb, known, body_mask & ~known, brgb)
        brgb[known] = rgb[known]
        parts['hair_front'] = rgba(hair_rgb, soft(front) * alpha * edge_ok)
        for side, m in (('l', xx < fcx + 2), ('r', xx >= fcx - 2)):
            sm = main & (yy >= cut_y - 2) & m
            if sm.sum() > 50: parts[f'hair_side_{side}'] = rgba(hair_rgb, soft(sm) * alpha * edge_ok)
        back_bottom = int(chin_y + 0.08 * fhh)
        behind = dilate(face_fill, 4) & fg
        back_mask = (main & (yy <= back_bottom)) | behind
        hk = erode(main, 1) & (yy <= back_bottom + 20)
    else:
        # 後ろに流れる髪: 前髪(目の高さより上と、顔にかかる毛)と、後ろ髪(髪の全部。顔・首・体の後ろへ広げて埋める)
        body_mask = body0 | (under_face if not has_neck else False)
        brgb = rgb.copy()
        if not has_neck:
            brgb = pushpull(rgb, erode(body0, 1).astype(np.float32)); brgb[body0] = rgb[body0]
        parts['hair_front'] = rgba(hair_rgb, soft(front) * alpha * edge_ok)
        # 体・首・顔の後ろへ 90 画素まで広げる(髪が揺れても、埋めた所の端が体の外へ出ないように)
        behind = (dilate(face_fill, 4) | (dilate(main, 90) & (body_mask | neck0 | face_mask))) & fg
        back_mask = main | behind
        hk = erode(main, 1)
    parts['body'] = rgba(brgb, soft(body_mask) * np.maximum(alpha, body_mask & ~dilate(~fg, 2)))
    b = box_of(back_mask); x0, y0, x1, y1 = max(0, b[0] - 8), max(0, b[1] - 8), min(W, b[2] + 8), min(H, b[3] + 8)
    # 埋める色: 横の髪の模様を折り返して写す(のっぺりした暗い板にしない)。届かない所は、まわりの髪の色でなめらかに
    hole = behind & ~hcore
    fallback = pushpull(rgb, (hk & hcore).astype(np.float32))
    hrgb = mirror_fill(rgb, hk & hcore, hole, fallback)
    hrgb[hcore] = rgb[hcore]
    outer_bad = edge_bad & dilate(~fg, 3)                      # 外の輪郭の明るい縁だけ透明にする(内側は埋めた色で隠れる)
    parts['hair_back'] = rgba(hrgb, soft(back_mask & ~outer_bad) * np.maximum(alpha, back_mask & ~dilate(~fg, 2)))

    order = ['hair_back', 'neck', 'body', 'face', 'eye_white_l', 'iris_l', 'lash_l', 'lid_l', 'eye_white_r', 'iris_r', 'lash_r', 'lid_r',
             'brow_l', 'brow_r', 'mouth', 'hair_side_l', 'hair_side_r', 'hair_front']
    order = [n for n in order if n in parts]
    for n in order: save(os.path.join(out, n + '.png'), parts[n])

    # 重ね直して元の絵と比べる
    comp = np.zeros((H, W, 4), np.float32)
    for n in order:
        p = parts[n].astype(np.float32) / 255.0
        a = p[..., 3:4]
        comp[..., :3] = p[..., :3] * a + comp[..., :3] * (1 - a); comp[..., 3:] = a + comp[..., 3:] * (1 - a)
    base = np.full((H, W, 3), bg / 255.0, np.float32)
    rec = comp[..., :3] * comp[..., 3:] + base * (1 - comp[..., 3:])
    Image.fromarray((rec * 255).clip(0, 255).astype(np.uint8)).save(os.path.join(out, 'recomposed.png'))
    diff = np.abs(rec * 255 - im).mean(-1)
    err = dict(mean=float(diff[fg].mean()), over30_px=int((diff > 30).sum()))

    hair_bot = int(np.nonzero(main.any(1))[0].max())
    # 前髪の毛先の高さ(顔の幅の中で、目の高さより上にある髪のいちばん下)
    bx0, bx1 = int(fb[0] + 0.12 * fw), int(fb[2] - 0.12 * fw)
    tips = [np.nonzero(front[:cut_y + 2, x])[0].max() for x in range(bx0, bx1) if front[:cut_y + 2, x].any()]
    bang = dict(tip_y=int(np.percentile(tips, 80)) if tips else cut_y, x_range=[bx0, bx1], x_soft=int(0.1 * fw))
    # ほおの幅(耳を入れない顔の幅): 目とあごのあいだの高さで測る
    ry_ = int(eye_y + 0.5 * (chin_y - eye_y))                 # 耳より下、口のあたりの高さ
    xs = np.nonzero(erode(face_fill, 0)[ry_] & ~main[ry_])[0]
    runs = np.split(xs, np.nonzero(np.diff(xs) > 3)[0] + 1) if len(xs) else []
    cheek = max(runs, key=len) if runs else np.array([fb[0], fb[2]])
    geo = dict(cheek=(int(cheek[0]), int(cheek[-1]) + 1), neck_bottom=int(np.nonzero(neck0.any(1))[0].max()) if has_neck else None,
               hair_in_front=hair_in_front)
    rig = make_rig(W, H, order, fb, chin_y, cut_y, hair_bot, eye_info, mouth_info, cl, body0, bang, geo)
    json.dump(rig, open(os.path.join(out, 'rig.json'), 'w'), ensure_ascii=False, indent=1)
    json.dump(lm, open(os.path.join(out, 'landmarks.json'), 'w'), ensure_ascii=False, indent=1)
    check_grid(im, lm, eye_info, os.path.join(out, 'check_grid.jpg'))
    sheet(parts, order, os.path.join(out, 'parts_sheet.png'))
    info = dict(skin=[int(v) for v in rgb[face_skin].mean(0)], hair=[int(v) for v in np.median(rgb[erode(main, 2) & cl['hair_c']], 0)] if (erode(main, 2) & cl['hair_c']).any() else None,
                hue_gap=cl['hue_gap'], hair_chroma=cl['hair_chroma'], fg_box=box_of(fg))
    return order, lm, R['notes'], err, info


def make_rig(W, H, order, fb, chin_y, cut_y, hair_bot, eye_info, mouth_info, cl, body0, bang, geo):
    c0, c1 = geo['cheek']; cw = c1 - c0
    fcx = (c0 + c1) / 2
    if len(eye_info) == 2:
        fcx = (sum(v['box'][0] + v['box'][2] for v in eye_info.values())) / 4
    eye_y = np.mean([(v['box'][1] + v['box'][3]) / 2 for v in eye_info.values()]) if eye_info else fb[1] + 0.45 * (fb[3] - fb[1])
    cy = eye_y + 0.35 * (chin_y - eye_y)
    ys = np.nonzero(body0.any(1))[0]
    widths = body0.sum(1)
    sh = int(ys[np.argmax(widths[ys] > 0.7 * widths.max())]) if len(ys) else chin_y + 60
    rig = {
        'canvas': [W, H],
        # 顔の丸み: 中心は両目のあいだの少し下。横の半径は口の高さで測った顔の幅の 0.68 倍(輪郭が山のすそに来る)、縦はあごが山の中ほどに来る大きさ
        'head': {'center': [round(fcx, 1), round(float(cy), 1)], 'radius': [round(0.68 * cw, 1), round((chin_y - cy) / 0.62, 1)],
                 'pivot': [round(fcx, 1), chin_y + 6], 'chin_y': chin_y, 'turn': 0.75, 'base': 0.03},
        'body': {'shoulder_y': sh, 'bottom_y': H, 'breath': 3.0, 'center_x': round(fcx, 1), 'half_width': round(float(widths.max()) / 2, 1), 'depth': 0.2},
        'physics': {
            'side': {'root_y': cut_y, 'tip_y': hair_bot, 'freq': 1.2, 'damping': 0.22, 'amount': 2.6 if geo['hair_in_front'] else 1.5, 'hang': 0.5, 'strand': 0.3},
            'front': {'root_y': fb[1], 'tip_y': bang['tip_y'], 'x_range': bang['x_range'], 'x_soft': bang['x_soft'],
                      'freq': 2.4, 'damping': 0.32, 'amount': 0.9, 'hang': 0.25, 'strand': 0.0},
        },
        'parts': [],
    }
    if geo['neck_bottom']: rig['neck'] = {'bottom_y': geo['neck_bottom']}
    # 髪は全部、顔と同じ奥行き(z=1)にする(前髪・横髪・後ろ髪の境目に段を作らないため)
    Z = {'hair_back': 1.0, 'face': 1.0, 'brow': 1.08, 'mouth': 1.06, 'hair_side': 1.0, 'hair_front': 1.0}
    done = set()
    for n in order:
        if n == 'body':
            rig['parts'].append({'name': 'body', 'file': 'body.png', 'group': 'body'})
        elif n == 'neck':
            rig['parts'].append({'name': 'neck', 'file': 'neck.png', 'group': 'neck'})
        elif n == 'hair_back':
            rig['parts'].append({'name': n, 'file': n + '.png', 'group': 'head', 'z': Z[n], 'physics': 'side'})
        elif n == 'face':
            rig['parts'].append({'name': n, 'file': n + '.png', 'group': 'head', 'z': Z[n]})
        elif n.startswith(('eye_white_', 'iris_', 'lash_', 'lid_')):
            side = n[-1]
            if side in done or side not in eye_info: continue
            done.add(side)
            e = {'name': 'eye_' + side, 'role': 'eye', 'group': 'head', 'z': 1.06,
                 'white': f'eye_white_{side}.png', 'iris': f'iris_{side}.png', 'lash': f'lash_{side}.png'}
            if f'lid_{side}' in order: e['lid'] = f'lid_{side}.png'
            rig['parts'].append(e)
        elif n.startswith('brow_'):
            rig['parts'].append({'name': n, 'file': n + '.png', 'group': 'head', 'z': Z['brow'], 'role': 'brow'})
        elif n == 'mouth':
            p = {'name': n, 'role': 'mouth', 'file': n + '.png', 'group': 'head', 'z': Z['mouth']}
            mw = mouth_info['box'][2] - mouth_info['box'][0]
            p.update({'line_color': mouth_info['line_color'], 'inner_color': [126, 52, 56], 'tongue_color': [226, 120, 118],
                      'open_height': round(max(0.42 * mw, 0.09 * cw), 1)})        # 口の線が短い絵でも、ほおの幅の 9% は開く
            rig['parts'].append(p)
        elif n.startswith('hair_side_'):
            rig['parts'].append({'name': n, 'file': n + '.png', 'group': 'head', 'z': Z['hair_side'], 'physics': 'side'})
        elif n == 'hair_front':
            rig['parts'].append({'name': n, 'file': n + '.png', 'group': 'head', 'z': Z[n], 'physics': 'front' if geo['hair_in_front'] else ['front', 'side']})
    return rig


def check_grid(im, lm, eye_info, path):
    H, W = im.shape[:2]
    s = 2 if max(H, W) <= 1200 else 1
    pic = Image.fromarray(im.astype(np.uint8)).resize((W * s, H * s), Image.LANCZOS)
    d = ImageDraw.Draw(pic)
    for v in range(0, max(H, W), 50):
        c = (255, 255, 255) if v % 100 == 0 else (200, 200, 200)
        if v < W:
            d.line([(v * s, 0), (v * s, H * s)], fill=c, width=1)
            if v % 100 == 0: d.text((v * s + 3, 2), str(v), fill=(255, 255, 0))
        if v < H:
            d.line([(0, v * s), (W * s, v * s)], fill=c, width=1)
            if v % 100 == 0: d.text((2, v * s + 2), str(v), fill=(255, 255, 0))
    col = {'face_box': (0, 255, 255), 'eye': (0, 255, 0), 'brow': (255, 128, 0), 'mouth': (255, 0, 255)}
    for k, b in lm.items():
        if isinstance(b, list) and len(b) == 4:
            c = col.get(k.split('_')[0] if k != 'face_box' else k, (255, 255, 255))
            d.rectangle([b[0] * s, b[1] * s, b[2] * s, b[3] * s], outline=c, width=2)
            d.text((b[0] * s, b[3] * s + 2), f'{k} {b}', fill=c)
    for k in ('chin_y', 'hair_cut_y'):
        if k in lm:
            d.line([(0, lm[k] * s), (W * s, lm[k] * s)], fill=(255, 0, 0), width=2); d.text((W * s - 180, lm[k] * s + 2), f'{k} {lm[k]}', fill=(255, 0, 0))
    pic.save(path, quality=90)


def sheet(parts, order, path, cell=300):
    cols = 5; rows = (len(order) + cols - 1) // cols
    pic = Image.new('RGB', (cols * cell, rows * (cell + 22)), (40, 40, 46))
    d = ImageDraw.Draw(pic)
    for i, n in enumerate(order):
        p = parts[n]
        ys, xs = np.nonzero(p[..., 3] > 8)
        if not len(ys): continue
        x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        crop = Image.fromarray(p[y0:y1, x0:x1], 'RGBA')
        k = min((cell - 16) / crop.width, (cell - 16) / crop.height, 6.0)
        crop = crop.resize((max(1, int(crop.width * k)), max(1, int(crop.height * k))), Image.LANCZOS)
        ox, oy = (i % cols) * cell, (i // cols) * (cell + 22)
        chk = Image.new('RGB', (cell, cell), (255, 0, 255))        # 赤紫の地(抜け残り・埋め残しが見える)
        chk.paste(crop, ((cell - crop.width) // 2, (cell - crop.height) // 2), crop)
        pic.paste(chk, (ox, oy))
        d.text((ox + 4, oy + cell + 4), f'{n}  [{x0},{y0},{x1},{y1}]', fill=(255, 255, 255))
    pic.save(path)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='1 枚のキャラの絵を、動かすためのパーツに分ける')
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--landmarks', help='場所を数字で直した landmarks.json(書いたキーだけ使う)')
    ap.add_argument('--skin', help='肌の色 R,G,B(自動で外れたとき)')
    ap.add_argument('--hair', help='髪の色 R,G,B(自動で外れたとき)')
    ap.add_argument('--lo', type=float, default=28); ap.add_argument('--hi', type=float, default=70)
    a = ap.parse_args()
    lm_in = json.load(open(a.landmarks)) if a.landmarks else {}
    rgbarg = lambda s: [float(v) for v in s.split(',')] if s else None
    order, lm, notes, err, info = build(a.src, a.out, lm_in, rgbarg(a.skin), rgbarg(a.hair), a.lo, a.hi)
    print('書き出したパーツ:', ' '.join(order))
    print(f"見つけた色: 肌 RGB={info['skin']}  髪 RGB={info['hair']}(色あいの差 {info['hue_gap']:.0f} 度)")
    print('見つけた場所:', json.dumps(lm, ensure_ascii=False))
    print('髪の重なり方:', '顔・体の前にかかる(横髪を前に置く)' if lm['hair_in_front'] else '後ろへ流れる(後ろ髪を体の後ろに置く)', '← 違っていたら landmarks の hair_in_front に true / false')
    print(f"重ね直した絵と元の絵の差: 平均 {err['mean']:.2f}(0〜255)、差が 30 を超える画素 {err['over30_px']} 個")
    print('check_grid.jpg は、1200 画素以下の絵では 2 倍に拡大して描いてある(目盛りの数字は元の絵の画素)')
    # 肌と髪の取り違えの手がかり
    fbx = lm['face_box']; gx0, gy0, gx1, gy1 = info['fg_box']
    fcx_ = (fbx[0] + fbx[2]) / 2; asp = (fbx[2] - fbx[0]) / max(1, fbx[3] - fbx[1])
    odd = []
    if info['hair_chroma'] >= 14 and info['hue_gap'] < 28: odd.append(f"肌と髪の色あいが近い(差 {info['hue_gap']:.0f} 度)")
    if not (gx0 + 0.25 * (gx1 - gx0) < fcx_ < gx0 + 0.75 * (gx1 - gx0)): odd.append('顔の枠がキャラのまん中から外れている')
    if asp < 0.55 or asp > 1.6: odd.append(f'顔の枠の形が顔らしくない(横÷縦 = {asp:.2f})')
    if not any(k.startswith('eye_') for k in lm): odd.append('目が 1 つも見つからない')
    if odd:
        print('注意: 肌と髪を取り違えているかもしれない →', '/'.join(odd))
        print('      check_grid.jpg の水色の枠(face_box)が顔に合っているか見る。外れていたら、絵から「影でもハイライトでもない基本の色」を読んで')
        print('      --skin R,G,B と --hair R,G,B の両方を渡す(影の色を渡すと全体が崩れる)。金髪・薄茶の髪は、渡しても髪のハイライトが肌に入りやすい')
    for n in notes: print('注意:', n)
    want = ['hair_back', 'body', 'face', 'eye_white_l', 'iris_l', 'lash_l', 'eye_white_r', 'iris_r', 'lash_r', 'brow_l', 'brow_r', 'mouth', 'hair_front']
    miss = [n for n in want if n not in order]
    if miss: print('取れなかったパーツ:', ' '.join(miss), '→ check_grid.jpg を見て、目・口は landmarks の枠を数字で直して --landmarks で渡し直す')
