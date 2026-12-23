"""絵を並べて 1 枚に組む(設定画と、見比べるための絵)。"""
import glob, os, unicodedata
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import pix

INK, SUB, LINE, HAIR, PANEL = '#263043', '#6b7588', '#c9cfda', '#e4e8ee', '#f5f7fa'
FONTS = {'b': ['ヒラギノ角ゴシック W6.ttc', 'NotoSansCJK-Bold.ttc', 'NotoSansJP-Bold.*', 'YuGothB.ttc', 'meiryob.ttc'],
         'm': ['ヒラギノ角ゴシック W4.ttc', 'NotoSansCJK-Medium.ttc', 'NotoSansCJK-Regular.ttc', 'NotoSansJP-Medium.*', 'NotoSansJP-Regular.*', 'YuGothM.ttc', 'meiryo.ttc'],
         'l': ['ヒラギノ角ゴシック W3.ttc', 'NotoSansCJK-Regular.ttc', 'NotoSansJP-Regular.*', 'YuGothR.ttc', 'meiryo.ttc']}
DIRS = ['/System/Library/Fonts', '/Library/Fonts', os.path.expanduser('~/Library/Fonts'), '/usr/share/fonts/**', os.path.expanduser('~/.fonts/**'), 'C:/Windows/Fonts']
_f = {}


def font(w, size):
    """その PC にある日本語の書体(環境変数 SETTEI_FONT で 1 つに決められる)"""
    if w not in _f:
        found = os.environ.get('SETTEI_FONT')
        for n in ([] if found else FONTS[w]):
            for d in DIRS:
                h = [p for form in ('NFC', 'NFD') for p in glob.glob(f'{d}/{unicodedata.normalize(form, n)}', recursive=True)]
                if h: found = h[0]; break
            if found: break
        if not found: raise SystemExit('日本語の書体が見つかりません。環境変数 SETTEI_FONT に .ttc / .otf / .ttf の場所を書いてください')
        i = 0                                    # .ttc の中の日本語の字形(JP)を選ぶ
        if 'CJK' in found:
            for k in range(20):
                try:
                    if 'JP' in ImageFont.truetype(found, 20, index=k).getname()[0]: i = k; break
                except OSError: break
        _f[w] = (found, i)
    return ImageFont.truetype(_f[w][0], int(size), index=_f[w][1])


def fit(text, w, size, width, low=20):
    """幅に入る大きさの書体(low より小さくなるなら末尾を … にする)"""
    while size > low and font(w, size).getlength(text) > width: size -= 2
    f = font(w, size)
    if f.getlength(text) > width:
        while text and f.getlength(text + '…') > width: text = text[:-1]
        text += '…'
    return f, text


def wrap(text, f, width):
    out, cur = [], ''
    for ch in text:
        if f.getlength(cur + ch) > width and ch not in '、。)」・ー': out.append(cur); cur = ''
        cur += ch
    return out + [cur] if cur else out


def clean(rgba):
    return Image.fromarray(np.clip(rgba + .5, 0, 255).astype(np.uint8), 'RGBA')


def scaled(rgba, k):
    """半透明の縁に背景の色が混ざらないよう、色に濃さを掛けてから大きさを変える"""
    a = rgba[..., 3:] / 255; pre = np.dstack([rgba[..., :3] * a, rgba[..., 3]]); h, w = rgba.shape[:2]; size = (max(1, round(w * k)), max(1, round(h * k)))
    ch = [np.asarray(Image.fromarray(pre[..., i].astype(np.float32)).resize(size, Image.LANCZOS)) for i in range(4)]
    al = np.clip(ch[3], 0, 255); c = np.stack(ch[:3], -1) / np.maximum(al[..., None] / 255, 1 / 255)
    return clean(np.dstack([np.clip(c, 0, 255), al]))


def board(items, path, cols=3, w=800, bar=64):
    """[(札, 絵)] を同じ幅で並べる(目で見る用)"""
    ims = [(t, i.convert('RGB').resize((w, round(i.height * w / i.width)), Image.LANCZOS)) for t, i in items]
    rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]; H = sum(max(i.height for _, i in r) + bar for r in rows)
    B = Image.new('RGB', (cols * (w + 12), H), PANEL); d = ImageDraw.Draw(B); y = 0
    for r in rows:
        for k, (t, i) in enumerate(r): d.text((k * (w + 12) + 12, y + 12), t, INK, font('b', 36)); B.paste(i, (k * (w + 12), y + bar))
        y += max(i.height for _, i in r) + bar
    B.save(path)


def miru_views(v, path, H=1500):
    """3 方向を頭と足でそろえ、10% ごとに横線を引いた絵(丈・肩・すその高さを見比べる)"""
    ims = [scaled(p, H / p.shape[0]) for p in v]; W = sum(i.width for i in ims) + 80 * 4
    B = Image.new('RGB', (W, H + 160), 'white'); d = ImageDraw.Draw(B)
    for k in range(11): y = 80 + H * k // 10; d.line((0, y, W, y), '#9db4e8', 2); d.text((6, y - 30), f'{100 - k * 10}%', '#5b78bd', font('l', 24))
    x = 80
    for i, n in zip(ims, ('正面', '横', '後ろ')): B.paste(i, (x, 80), i); d.text((x + i.width // 2 - 30, 20), n, INK, font('b', 36)); x += i.width + 80
    B.save(path)


def head_of(front, parts):
    """正面の絵から、頭のてっぺん〜あごの高さ(身長を 1 として)。肌の幅が急に狭くなる所をあごとみなす"""
    sk = next((q for q in parts if q.get('skin')), None)
    if not sk: return None
    H, W = front.shape[:2]; h = int(H * .3); L = pix.lab(front[:h, :, :3]); t = pix.lab(pix.hex2rgb(sk['color']))
    d = np.sqrt(((L[..., 0] - t[0]) * .6) ** 2 + (L[..., 1] - t[1]) ** 2 + (L[..., 2] - t[2]) ** 2); m = (d < 14) & (front[:h, :, 3] > 200)
    al = front[:int(H * .1), :, 3] > 40; xs = np.where(al.any(0))[0]; cx = (xs[0] + xs[-1]) // 2; r = int(H * .07); m[:, :max(0, cx - r)] = 0; m[:, cx + r:] = 0
    n = m.sum(1).astype(float); n = np.convolve(n, np.ones(7) / 7, 'same'); k = int(n.argmax()); low = np.where(n[k:] < n[k] * .42)[0]
    return (k + int(low[0])) / H if len(low) else None


def tint(p, parts, meas):
    """表情の絵の色を、3 方向の絵から測った色に寄せる(表情は 1 枚ずつ描くので、同じ服でも少し違う色に出る)。
    部位ごとに、いちばん広い色を探し、その色に近い画素だけを差の分ずらす。線や目の色は動かさない"""
    o = p.copy(); L = pix.lab(p[..., :3]); ok = p[..., 3] > 200; T = []
    for q in parts:
        b = next((meas[n][q['name']]['base'] for n in meas if meas[n][q['name']]['base']), None)
        if b: T.append((q, pix.lab(pix.hex2rgb(b)), pix.hex2rgb(b)))
    D = np.stack([np.sqrt(((L[..., 0] - t[0]) * .6) ** 2 + (L[..., 1] - t[1]) ** 2 + (L[..., 2] - t[2]) ** 2) for _, t, _ in T]); who = D.argmin(0)
    for k, (q, t, b) in enumerate(T):
        m = ok & (who == k) & (D[k] < 26)
        if m.sum() < ok.sum() * .02 or q.get('y', [0, 1])[0] > .3: continue      # 腰から下の物は、表情の絵に写らない
        c = p[..., :3][m]; g = (c // 8).astype(int); _, inv, cnt = np.unique(g[:, 0] * 1024 + g[:, 1] * 32 + g[:, 2], return_inverse=True, return_counts=True)
        f = np.median(c[inv.ravel() == cnt.argmax()], 0); fl = pix.lab(f)
        if fl[0] < 9 and np.hypot(fl[1], fl[2]) < 8: continue                       # 黒い線を、暗い服と取り違えない
        d = np.sqrt(((L[..., 0] - fl[0]) * .6) ** 2 + (L[..., 1] - fl[1]) ** 2 + (L[..., 2] - fl[2]) ** 2)
        o[..., :3] += (b - f) * (np.exp(-(d / 16) ** 2) * (who == k))[..., None]
    o[..., :3] = np.clip(o[..., :3], 0, 255); return o


def sheet(c, views, faces, path):
    W, H = 3840, 2160; S = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(S)
    c = {**c, 'parts': pix.refine(c['parts'], views['front'])}
    meas = {n: pix.measure(p, c['parts']) for n, p in views.items()}
    faces = [(t, tint(p, c['parts'], meas)) for t, p in faces]
    acc = next((q for q in c['parts'] if q['name'] == c.get('accent')), None) or next((q for q in c['parts'] if not q.get('skin') and not q.get('hair')), c['parts'][0])
    acc = next((meas[n][acc['name']]['base'] for n in views if meas[n][acc['name']]['base']), acc['color'])
    M = 110; RX = 2590; RW = W - M - RX
    # 見出し
    d.rectangle((M, 104, M + 12, 236), acc)
    info = [('身長', f'{c["height_cm"]} cm')] + [(k, str(v)) for k, v in (c.get('info') or {}).items()]
    x = W - M - 380
    for k, v in reversed(info[:4]):
        fv, v = fit(v, 'm', 42, 520, 28); w = max(fv.getlength(v), font('l', 26).getlength(k)); x -= w
        d.text((x, 122), k, SUB, font('l', 26), anchor='lm'); d.text((x, 180), v, INK, fv, anchor='lm'); x -= 56; d.line((x + 28, 108, x + 28, 208), LINE, 2)
    room = x - (M + 44) - 10                      # 名前と読み:横に並ばなければ、読みを名前の下に置く
    f, t = fit(c['name'], 'b', 92, room, 40); kana = c.get('kana') or ''; fk = font('l', 34); beside = f.getlength(t) + 36 + fk.getlength(kana) <= room
    if beside or not kana:
        d.text((M + 44, 172), t, INK, f, anchor='lm')
        if kana: d.text((M + 44 + f.getlength(t) + 36, 196), kana, SUB, fk, anchor='lm')
    else:
        f, t = fit(c['name'], 'b', 76, room, 40); d.text((M + 44, 146), t, INK, f, anchor='lm'); fk, kana = fit(kana, 'l', 32, room, 22); d.text((M + 46, 212), kana, SUB, fk, anchor='lm')
    d.text((W - M, 130), 'キャラクター設定', INK, font('m', 34), anchor='rm'); d.text((W - M, 182), c.get('title') or 'CHARACTER SHEET', SUB, font('l', 26), anchor='rm')
    d.line((M, 262, W - M, 262), LINE, 2)
    # 3 方向:頭と足を同じ線にそろえる
    top, foot = 420, 1960; body = foot - top; P = {}
    for n, p in views.items():
        b = pix.bbox(p); q = p[b[1]:b[3], b[0]:b[2]]; P[n] = scaled(q, body / q.shape[0])
    L, R = M + 150, RX - 170; tot = sum(i.width for i in P.values()); gap = (R - L - tot) / 3
    if gap < 40: k = (R - L - 120) / tot; P = {n: i.resize((round(i.width * k), round(i.height * k)), Image.LANCZOS) for n, i in P.items()}; body = round(body * k); top = foot - body; tot = sum(i.width for i in P.values()); gap = (R - L - tot) / 3
    cm = c['height_cm']; px = body / cm; m = 0
    while m <= cm + 5:                            # 目盛り:10cm ごと。20cm ごとに数字と横線
        y = foot - m * px; big = m % 20 == 0
        if big: d.line((L - 20, y, R + 20, y), HAIR, 2)
        d.line((L - (44 if big else 32), y, L - 20, y), SUB, 2)
        if big: d.text((L - 56, y), str(m), SUB, font('l', 26), anchor='rm')
        m += 10
    d.line((L - 20, foot - (m - 10) * px, L - 20, foot), SUB, 2); d.text((L - 56, foot + 34), 'cm', SUB, font('l', 24), anchor='rm')
    d.line((L - 20, top, R + 20, top), acc, 2); d.line((L - 20, foot, R + 20, foot), INK, 3)
    d.text((R + 34, top), f'{cm} cm', INK, font('m', 28), anchor='lm')
    hd = 1 / c['heads'] if c.get('heads') else head_of(np.asarray(clean(crop(views['front']))).astype(np.float32), c['parts'])
    if hd and not c.get('heads') and not 1 / 8.6 < hd < 1 / 2.5: print('あごの高さが見つからない(ひげ・えりなど)。chara.json に "heads": 7 のように頭身を書くと線が出る'); hd = None
    if hd:                                        # 頭身:頭 1 つ分ごとの点線
        k = 1
        while k * hd < .985:
            y = top + k * hd * body
            for xx in range(int(L - 20), int(R + 20), 18): d.line((xx, y, xx + 6, y), '#aab4c4', 2)
            if foot - y > 30 and y - top > 30: d.text((R + 34, y), f'頭 {k}', SUB, font('l', 24), anchor='lm')
            k += 1
        d.text((R + 34, foot), f'{1 / hd:.1f} 頭身', INK, font('m', 28), anchor='lm')
    x = L + gap / 2; ja = {'front': '正面', 'side': '横', 'back': '後ろ'}
    for n, i in P.items(): S.paste(i, (round(x), foot - i.height), i); d.text((x + i.width / 2, foot + 58), ja[n], INK, font('m', 34), anchor='mm'); x += i.width + gap
    # 右:表情
    y = 300; d.text((RX, y + 18), '表情', INK, font('m', 34), anchor='lm'); y += 58; g = 20; cw = (RW - g * 2) // 3; ch = cw
    for k, (t, p) in enumerate(faces):
        cx, cy = RX + (k % 3) * (cw + g), y + (k // 3) * (ch + 62); cell = Image.new('RGB', (cw, ch), PANEL)
        b = pix.bbox(p); i = scaled(p[b[1]:, :], (cw * 1.32) / p.shape[1]); ox = (cw - i.width) // 2; oy = max(14, ch - i.height)      # 顔が見えるように、頭と肩まで寄せる
        cell.paste(i, (ox, oy), i); S.paste(cell, (cx, cy)); d.rectangle((cx, cy, cx + cw - 1, cy + ch - 1), outline=LINE, width=2)
        d.text((cx + cw / 2, cy + ch + 28), t, INK, font('m', 28), anchor='mm')
    y += 2 * (ch + 62) + 26
    # 右:色見本(絵から測った色。左が地の色、右下が影の色)
    d.line((RX, y - 14, W - M, y - 14), LINE, 2); d.text((RX, y + 22), '色見本', INK, font('m', 34), anchor='lm'); y += 60
    ps = c['parts'][:8]; cw = (RW - 30) // 2; rows = (len(ps) + 1) // 2; bh = 104 if rows > 3 else 136 if len(c.get('memo') or []) < 5 else 116
    for k, q in enumerate(ps):
        cx, cy = RX + (k % 2) * (cw + 30), y + (k // 2) * (bh + 20); r = next((meas[n][q['name']] for n in views if meas[n][q['name']]['base']), None)
        if not r: continue
        d.rectangle((cx, cy, cx + 176, cy + bh), r['base'], LINE, 2)
        if r['shade']: d.rectangle((cx + 116, cy + 2, cx + 174, cy + bh - 2), r['shade'])
        f, t = fit(q['name'], 'm', 34, cw - 200, 20); d.text((cx + 198, cy + bh * .21), t, INK, f, anchor='lm')
        d.text((cx + 198, cy + bh * .56), r['base'].upper(), INK, font('l', 28), anchor='lm')
        if r['shade']: d.text((cx + 198, cy + bh * .87), '影 ' + r['shade'].upper(), SUB, font('l', 24), anchor='lm')
    y += rows * (bh + 20) + 16
    # 右:メモ
    if c.get('memo') and y < H - 190:
        d.line((RX, y, W - M, y), LINE, 2); d.text((RX, y + 38), 'メモ', INK, font('m', 34), anchor='lm'); y += 78; f = font('l', 30); cut_memo = False
        for m in c['memo']:
            for j, l in enumerate(wrap(m, f, RW - 34)):
                if y > H - 96: cut_memo = True; break
                if not j: d.ellipse((RX + 4, y + 12, RX + 14, y + 22), acc)
                d.text((RX + 32, y), l, INK, f); y += 47
        if cut_memo: print('メモが下にはみ出すので途中で切った。memo を短くするか行を減らして組み直す')
    S.save(path)


def crop(p):
    b = pix.bbox(p); return p[b[1]:b[3], b[0]:b[2]]
