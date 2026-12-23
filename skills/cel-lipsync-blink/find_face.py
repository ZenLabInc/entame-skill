#!/usr/bin/env python3
"""キャラの絵(透過 PNG。正面〜やや斜め、口を閉じ、目を開けた顔)から、両目と口の場所を見つけて face.json に書く。

  python3 find_face.py chara.png --out face.json --preview face_preview.png

見つけ方:肌の色のいちばん大きなかたまりを顔とし、その中の「肌でない所」のうち左右に並ぶ 2 つを目の芯とする。
目の枠は、芯の近くの黒い所(まつげ)まで広げる。口は、目の下の決まった範囲にある細い線の切れはしを全部まとめる。
自動は外れることがある。必ず face_preview.png(目盛りつき)を見て、枠がずれていたら face.json の数字を直す。
  eye_l = 画面で左の目、eye_r = 画面で右の目、mouth = 口。どれも [左, 上, 右, 下](元の絵の画素)
  目の枠:上まつげの上の端〜下まつげの下の端、目頭〜目尻(まつげのはねも入れる。眉は入れない)
  口の枠:閉じた口の線の端から端まで(線の太さ+上下 2〜3 画素)
要るもの: Python 3、Pillow、numpy
"""
import argparse, json
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from celutil import load_rgba, hsv, label, dilate


def union(boxes):
    b = np.array(boxes)
    return [int(b[:, 0].min()), int(b[:, 1].min()), int(b[:, 2].max()), int(b[:, 3].max())]


def find(path):
    im = load_rgba(path); rgb = im[..., :3]; op = im[..., 3] > 128
    H, W = op.shape
    h, s, v = hsv(rgb)
    cand = op & ((h < 50) | (h > 345)) & (s > 0.06) & (s < 0.5) & (v > 0.7)
    if cand.sum() < 100: raise SystemExit('肌の色が見つかりません。face.json を手で書いてください(このファイルの先頭の説明)')
    # 肌の候補のうち明るいほうの 3 割から肌の色を決める(薄茶・金の髪は肌と色あいが近く、広いので、全体の中央値だと髪を肌と取り違える)
    vv = v[cand]; skin = np.median(rgb[cand][vv >= np.percentile(vv, 70)], axis=0)
    dist = np.sqrt(((rgb - skin) ** 2).sum(-1))
    skinm = op & (dist < 45)
    lab, comps = label(skinm)
    face = max(comps, key=lambda c: c['area'])
    fm = lab == face['id']
    x0, y0, x1, y1 = face['box']
    # 顔の範囲=肌のかたまりを、行ごと・列ごとに端から端まで塗ったものの重なり
    rows = np.zeros_like(fm); cols = np.zeros_like(fm)
    for y in range(y0, y1):
        xs = np.flatnonzero(fm[y])
        if len(xs): rows[y, xs[0]:xs[-1] + 1] = True
    for x in range(x0, x1):
        ys = np.flatnonzero(fm[:, x])
        if len(ys): cols[ys[0]:ys[-1] + 1, x] = True
    # 目尻のまつげの高さでは、目の外側に肌が無い行がある(髪がかぶる)。上下 ±8% の行の端まで広げて顔の範囲に入れる
    k = max(2, int(0.08 * (y1 - y0)))
    xl = np.full(H, W, np.int32); xr = np.full(H, -1, np.int32)
    for y in range(y0, y1):
        xs = np.flatnonzero(fm[y])
        if len(xs): xl[y], xr[y] = xs[0], xs[-1]
    rows2 = np.zeros_like(fm)
    for y in range(y0, y1):
        a_, b_ = xl[max(0, y - k):y + k + 1].min(), xr[max(0, y - k):y + k + 1].max()
        if b_ >= a_: rows2[y, a_:b_ + 1] = True
    kx = max(2, int(0.08 * (x1 - x0)))
    yt = np.full(W, H, np.int32); yb = np.full(W, -1, np.int32)
    for x in range(x0, x1):
        ys = np.flatnonzero(fm[:, x])
        if len(ys): yt[x], yb[x] = ys[0], ys[-1]
    cols2 = np.zeros_like(fm)
    for x in range(x0, x1):
        a_, b_ = yt[max(0, x - kx):x + kx + 1].min(), yb[max(0, x - kx):x + kx + 1].max()
        if b_ >= a_: cols2[a_:b_ + 1, x] = True
    region = rows2 & cols2
    feat = region & ~fm & op
    flab, fc = label(feat)
    fw = x1 - x0
    def eyeish(c):
        # 目らしい=大きすぎず、黒(まつげ・瞳)と白(白目・光)の両方がある
        bw_, bh_ = c['box'][2] - c['box'][0], c['box'][3] - c['box'][1]
        if bw_ > 0.45 * fw or bh_ > 0.35 * fw: return False
        m = flab == c['id']
        return (v[m] < 0.45).mean() > 0.05 and ((s[m] < 0.15) & (v[m] > 0.85)).mean() > 0.03
    big = [c for c in sorted([c for c in fc if c['area'] > 0.0015 * face['area']], key=lambda c: -c['area'])[:20] if eyeish(c)]
    best = None
    for a in big:
        for b in big:
            if a['cx'] >= b['cx']: continue
            dx = b['cx'] - a['cx']; dy = abs(b['cy'] - a['cy'])
            if not (0.2 * fw < dx < 0.8 * fw) or dy > 0.2 * dx: continue
            sc = min(a['area'], b['area']) / max(a['area'], b['area']) * (a['area'] + b['area'])
            if best is None or sc > best[0]: best = (sc, a, b)
    if best is None:
        # 目が見つからない:顔の肌の範囲から見当で枠を置く(必ず手で直す)
        fh = min(y1 - y0, int(1.2 * fw)); cy_ = y0 + 0.5 * fh; cx_ = (x0 + x1) / 2; D = 0.45 * fw
        bx = lambda cx, cy, w, h: [int(cx - w / 2), int(cy - h / 2), int(cx + w / 2), int(cy + h / 2)]
        return {'image_size': [W, H], 'skin': [int(x) for x in skin], 'face_box': [int(x0), int(y0), int(x1), int(y1)],
                'eye_l': bx(cx_ - D / 2, cy_, 0.3 * fw, 0.2 * fw), 'eye_r': bx(cx_ + D / 2, cy_, 0.3 * fw, 0.2 * fw),
                'mouth': bx(cx_, cy_ + 0.7 * D, 0.2 * fw, 0.05 * fw), 'eyes_found': False, 'mouth_found': False}
    _, el, er = best
    D = er['cx'] - el['cx']; ex = (el['cx'] + er['cx']) / 2; ey = (el['cy'] + er['cy']) / 2

    # 目の枠を、芯の近くの黒い所(まつげ)まで広げる。髪の輪郭の線へ伸びないよう、縦に長い黒(髪の線)は除き、芯のまわりの窓の中だけ見る
    black = op & (v < 0.3)
    k = None
    run = np.zeros((H, W), np.int32)                       # その画素を含む、縦の黒の連なりの長さ
    cnt = np.zeros(W, np.int32); start = np.zeros(W, np.int32)
    for y in range(H + 1):
        row = black[y] if y < H else np.zeros(W, bool)
        ended = (~row) & (cnt > 0)
        for x in np.flatnonzero(ended):
            run[start[x]:y, x] = cnt[x]
        start = np.where(row & (cnt == 0), y, start)
        cnt = np.where(row, cnt + 1, 0)
    lashm = black & (run < 0.09 * D)
    eyes = []
    for c in (el, er):
        bx = c['box']
        wx0, wy0 = max(0, int(bx[0] - 0.14 * D)), max(0, int(bx[1] - 0.12 * D))
        wx1, wy1 = min(W, int(bx[2] + 0.14 * D)), min(H, int(bx[3] + 0.08 * D))
        core = np.zeros((wy1 - wy0, wx1 - wx0), bool)
        core[bx[1] - wy0:bx[3] - wy0, bx[0] - wx0:bx[2] - wx0] = True
        blab, bc = label(lashm[wy0:wy1, wx0:wx1])
        touch = set(np.unique(blab[dilate(core, 2)])) - {0}
        boxes = [bx] + [[k['box'][0] + wx0, k['box'][1] + wy0, k['box'][2] + wx0, k['box'][3] + wy0] for k in bc if k['id'] in touch]
        e = union(boxes); g = int(0.04 * D)                  # まつげで広げるのは芯から 4% まで(髪や耳へ伸びすぎない)
        e = [max(e[0], bx[0] - g), max(e[1], bx[1] - g), min(e[2], bx[2] + g), min(e[3], bx[3] + g)]
        eyes.append([e[0] - 2, e[1] - 2, e[2] + 2, e[3] + 2])

    # 左右の目の上下の幅を、小さいほうにそろえる(片方だけ眉や髪まで入って大きくなるのを防ぐ。+3 画素の余裕)
    top = max(e[1] - c['cy'] for e, c in zip(eyes, (el, er))); bot = min(e[3] - c['cy'] for e, c in zip(eyes, (el, er)))
    for e, c in zip(eyes, (el, er)):
        e[1] = int(round(c['cy'] + top)) - 3; e[3] = int(round(c['cy'] + bot)) + 3

    # 口:鼻の下〜あごの上の範囲にある、肌より濃い細い切れはしのうち、いちばん横に長い線と同じ高さのものをまとめる
    mx0, mx1 = int(ex - 0.5 * D), int(ex + 0.5 * D); my0, my1 = int(ey + 0.35 * D), int(ey + 1.2 * D)
    mx0, my0, mx1, my1 = max(0, mx0), max(0, my0), min(W, mx1), min(H, my1)
    win = (dist[my0:my1, mx0:mx1] > 28) & op[my0:my1, mx0:mx1] & (v[my0:my1, mx0:mx1] < 0.97)
    win &= ~dilate(~op, 6)[my0:my1, mx0:mx1]            # 顔の輪郭の線(透明な所のすぐ内側)は口ではない
    mlab, mc = label(win)
    bw = lambda c: c['box'][2] - c['box'][0]
    bh = lambda c: c['box'][3] - c['box'][1]
    parts = [c for c in mc if c['area'] >= 6 and c['box'][0] > 0 and c['box'][1] > 0 and c['box'][2] < mx1 - mx0 and c['box'][3] < my1 - my0
             and bh(c) < 0.3 * D]
    lines = [c for c in parts if bw(c) >= 2 * bh(c) and bw(c) > 0.08 * D and c['cy'] + my0 > ey + 0.5 * D]
    found = bool(lines)
    if found:
        main = max(lines, key=bw)
        parts = [c for c in parts if abs(c['cy'] - main['cy']) < 0.1 * D and bh(c) < 0.15 * D]
        mb = union([c['box'] for c in parts])
        mbox = [mb[0] + mx0 - 2, mb[1] + my0 - 2, mb[2] + mx0 + 2, mb[3] + my0 + 2]
    else:
        mbox = [int(ex - 0.2 * D), int(ey + 0.7 * D), int(ex + 0.2 * D), int(ey + 0.76 * D)]
    return {'image_size': [W, H], 'skin': [int(x) for x in skin], 'face_box': [int(x0), int(y0), int(x1), int(y1)],
            'eye_l': [int(x) for x in eyes[0]], 'eye_r': [int(x) for x in eyes[1]], 'mouth': [int(x) for x in mbox], 'eyes_found': True, 'mouth_found': found}


COLS = {'eye_l': (255, 0, 0), 'eye_r': (0, 90, 255), 'mouth': (0, 160, 0)}


def font(size):
    try: return ImageFont.load_default(size=size)
    except TypeError: return ImageFont.load_default()      # 古い Pillow


def panel(img, face, crop, width, step, every, names):
    """crop の範囲を width 画素の幅に広げ、目盛り(元の絵の画素)と枠を描く"""
    k = width / (crop[2] - crop[0])
    pv = img.crop(crop).resize((width, int((crop[3] - crop[1]) * k)), Image.LANCZOS)
    d = ImageDraw.Draw(pv); f = font(15)
    for gx in range(-(-crop[0] // step) * step, crop[2], step):
        X = (gx - crop[0]) * k; major = gx % every == 0
        d.line([X, 0, X, pv.height], fill=(0, 0, 0) if major else (160, 160, 160), width=1)
        if major: d.rectangle([X + 2, 1, X + 32, 18], fill=(255, 255, 255)); d.text((X + 4, 1), str(gx), fill=(0, 0, 0), font=f)
    for gy in range(-(-crop[1] // step) * step, crop[3], step):
        Y = (gy - crop[1]) * k; major = gy % every == 0
        d.line([0, Y, pv.width, Y], fill=(0, 0, 0) if major else (160, 160, 160), width=1)
        if major and Y > 20: d.rectangle([1, Y + 2, 31, Y + 19], fill=(255, 255, 255)); d.text((3, Y + 2), str(gy), fill=(0, 0, 0), font=f)
    for name in names:
        b = face[name]
        d.rectangle([(b[0] - crop[0]) * k, (b[1] - crop[1]) * k, (b[2] - crop[0]) * k, (b[3] - crop[1]) * k], outline=COLS[name], width=3)
    return pv


def preview(path, face, out):
    """out:顔の全体(細い線 10 画素、黒い線と数字は 50 ごと)。
    out の名前に _zoom を足した絵:左目・右目・口の拡大(細い線 5 画素、黒い線と数字は 20 ごと)"""
    im = Image.open(path).convert('RGBA')
    img = Image.new('RGBA', im.size, (255, 255, 255, 255)); img.alpha_composite(im); img = img.convert('RGB')
    D = (face['eye_r'][0] + face['eye_r'][2]) / 2 - (face['eye_l'][0] + face['eye_l'][2]) / 2
    cx = (face['eye_l'][0] + face['eye_r'][2]) / 2; cy = (face['eye_l'][1] + face['eye_l'][3]) / 2
    clip = lambda c: (max(0, int(c[0])), max(0, int(c[1])), min(im.width, int(c[2])), min(im.height, int(c[3])))
    if not face.get('eyes_found', True) and not face.get('fixed'):
        # 目が見つからなかった:見当の枠で切り出すと顔が外れるので、絵の全体に目盛りを付けて出す(細い線 10 画素、数字は 50 ごと)
        panel(img, face, (0, 0, im.width, im.height), 1600, 10, 50, COLS).save(out)
        zp = Path(out).with_name(Path(out).stem + '_zoom.png')
        if face.get('face_box'):                              # 肌のかたまりの上半分を拡大(顔のことが多い)
            x0, y0, x1, y1 = face['face_box']; fw = x1 - x0
            panel(img, face, clip((x0 - 0.1 * fw, y0, x1 + 0.1 * fw, y0 + 1.1 * fw)), 1400, 5, 20, COLS).save(zp)
        return zp
    panel(img, face, clip((cx - 1.0 * D, cy - 0.6 * D, cx + 1.0 * D, cy + 1.1 * D)), 1400, 10, 50, COLS).save(out)
    zooms = []
    for name in ('eye_l', 'eye_r', 'mouth'):
        b = face[name]; c = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
        z = panel(img, face, clip((c[0] - 0.42 * D, c[1] - 0.3 * D, c[0] + 0.42 * D, c[1] + 0.3 * D)), 700, 5, 20, [name])
        d = ImageDraw.Draw(z); d.rectangle([0, z.height - 22, 330, z.height], fill=(255, 255, 255))
        d.text((6, z.height - 20), f'{name} {b}', fill=COLS[name], font=font(15))
        zooms.append(z)
    hz = max(z.height for z in zooms)
    sheet = Image.new('RGB', (1400 + 8, hz * 2 + 8), 'white')
    for i, z in enumerate(zooms): sheet.paste(z, ((i % 2) * 708, (i // 2) * (hz + 8)))
    zp = Path(out).with_name(Path(out).stem + '_zoom.png')
    sheet.save(zp)
    return zp


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('image'); ap.add_argument('--out', default='face.json'); ap.add_argument('--preview', default='face_preview.png')
    ap.add_argument('--redraw', action='store_true', help='探し直さず、いまの face.json の枠で確かめる絵だけ描き直す(手で直したあとに使う)')
    a = ap.parse_args()
    if a.redraw:
        f = json.load(open(a.out)); f['fixed'] = True       # 手で直した枠:枠のまわりを切り出して描く
    else:
        f = find(a.image)
        json.dump(f, open(a.out, 'w'), ensure_ascii=False, indent=1)
    zp = preview(a.image, f, a.preview)
    print(json.dumps(f, ensure_ascii=False))
    if not f.get('eyes_found', True): print('注意: 目が自動で見つからず、3 つの枠を見当で置きました。確かめる絵の目盛りを読んで、face.json の eye_l・eye_r・mouth を書き直してください')
    elif not f.get('mouth_found', True): print('注意: 口の線が見つからず、目の位置から見当で置きました。確かめる絵を見て直してください')
    print(f'→ {a.out} / 確かめる絵 {a.preview}(全体)と {zp}(拡大)。必ず見る。ずれていたら face.json を直して --redraw')
