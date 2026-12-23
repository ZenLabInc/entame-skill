"""設定画の機械の点検。色・広さ・丈・人数・切れだけを測る。髪型や服の形・指・表情の中身は分からないので EYES に回す。"""
import numpy as np
import pix

NAME = ('正面', '横', '後ろ')
EYES = '''AI が目で見る項目(機械では分からない。1 つずつ、絵を開いて OK / 描き直し を決める)
 {out}/miru_views.png(3 方向を同じ線にそろえた絵)
  1. 髪型:分け目・長さ・毛先・結び目が 3 方向で同じ人のものか
  2. 服の形:えり・丈・そで・ボタンや飾りの数と場所・靴の形が合うか(ズボンがスカートになっていないか)
  3. 向き:横が真横か。後ろに顔・前のボタンが描かれていないか
  4. 手足:指の数と向き、腕や足の本数、靴の左右
  5. 余計な物:文字・落書き・持ち物・もう 1 人の一部
 {out}/miru_faces.png(表情 6 つ)
  6. 6 つとも同じ人か(髪型・目の色)。胸元の服の形(えり・前の合わせ・ボタン)が 3 方向の正面と同じか。目・鼻・口が抜けていないか
  7. 札の言葉どおりの表情に見えるか。普通と怒、哀と驚が見分けられるか'''


def lean(p, parts):
    """頭の中で肌が左右どちらに寄っているか(頭の幅を 1 として。正面は 0 に近く、真横は大きい)"""
    sk = next(q for q in parts if q.get('skin')); h = int(len(p) * .2); q = p[:h]; t = pix.lab(pix.hex2rgb(sk['color'])); L = pix.lab(q[..., :3])
    m = (np.sqrt(((L[..., 0] - t[0]) * .45) ** 2 + (L[..., 1] - t[1]) ** 2 + (L[..., 2] - t[2]) ** 2) < 14) & (q[..., 3] > 200)
    xs = np.where((p[:int(len(p) * .1), :, 3] > 40).any(0))[0]
    return abs(np.where(m)[1].mean() - (xs[0] + xs[-1]) / 2) / (xs[-1] - xs[0]) if m.sum() > 50 else 0.


def add(r, item, ok, value, fix):
    r.append({'item': item, 'ok': bool(ok), 'value': value, 'fix': fix})


def views(v, parts, boxes=None, size=None):
    """v = 足元と頭で切りそろえた 3 方向の RGBA(正面・横・後ろ)"""
    r = []; again = '候補を増やす(draw --seeds に別の数)か、別の候補を pick する'
    add(r, '人数', len(v) == 3, f'{len(v)} 人(3 人のはず)', again)
    if len(v) != 3: return r
    v = [p[::2, ::2] if len(p) > 700 else p for p in v]      # 測るのは半分の大きさで足りる(速くする)
    if boxes and size:
        W, H = size; bad = [n for n, b in zip(NAME, boxes) if b[0] <= 2 or b[1] <= 2 or b[2] >= W - 2 or b[3] >= H - 2]
        add(r, '頭と足の切れ', not bad, '切れなし' if not bad else '・'.join(bad) + ' が絵の端に当たっている', again)
        hs = [b[3] - b[1] for b in boxes]; d = (max(hs) - min(hs)) / max(hs)
        add(r, '背の高さのそろい', d < .035, f'差 {d * 100:.1f}%(3.5% 未満)', again)
    orig = {q['name']: q['color'] for q in parts}; parts = pix.refine(parts, v[0])
    M = [pix.measure(p, parts, (0, 0, p.shape[1], p.shape[0])) for p in v]
    for q in parts:
        n = q['name']; see = [i for i in range(3) if ('front', 'side', 'back')[i] in q.get('views', ('front', 'side', 'back'))]
        gone = [NAME[i] for i in see if M[i][n]['base'] is None]
        if gone:
            add(r, f'{n}の色', False, '・'.join(gone) + ' に見つからない', f'chara.json の {n} の color(目安の色)と y(場所)を絵に合わせて直す。絵に本当にないなら outfit に {n} をはっきり書いて draw')
            continue
        if len(see) < 2: continue
        big = max(M[i][n]['area'] for i in see); ds = []
        for i in see[1:]:                         # 少ししか見えない向き(そで口だけなど)は影の色だけのことがあるので、ほかの向きの影の色とも比べる
            ok = [M[see[0]][n]['base']] + ([M[j][n][k] for j in see if j != i for k in ('base', 'shade') if M[j][n][k]] if M[i][n]['area'] < big * .5 else [])
            ds.append(min(pix.de(M[i][n]['base'], o) for o in ok))
        add(r, f'{n}の色', max(ds) < 10, f'{NAME[see[0]]}との差 最大 {max(ds):.1f}(10 未満)', again)
        if q.get('length'):                      # 丈を比べる部位(髪・上着・ズボンなど)
            b = [M[i][n]['bottom'] for i in see]; d = max(b) - min(b)
            lim = .07 if q.get('hair') else .045    # 髪は、正面(耳の横まで)と後ろ(えり足まで)で下端が少し違うのが自然
            add(r, f'{n}の丈', d < lim, f'下端のずれ 身長の {d * 100:.1f}%({lim * 100:.1f}% 未満)', again)
        if q.get('length') and 0 in see and 2 in see:      # 後ろには前と同じかそれ以上に見えるはず(羽織り物の背中が消える失敗を拾う)
            k = M[2][n]['area'] / M[0][n]['area']
            add(r, f'{n}の背中', k > .7, f'後ろの広さは正面の {k * 100:.0f}%(70% より上)', again + '。前を開けて羽織る服なら、前を閉めた服に変える')
    hint = 'chara.json の parts の color(目安)と y(場所)を、pick が出した「絵に多い色」に合わせて直す(描き直しは要らない)'
    B = {q['name']: next((M[i][q['name']]['base'] for i in range(3) if M[i][q['name']]['base']), None) for q in parts}
    far = [q['name'] for q in parts if B[q['name']] and pix.de(B[q['name']], orig[q['name']]) >= 30]
    add(r, '色見本と目安の色', not far, '合っている' if not far else '・'.join(far) + ' が目安の色から離れている', hint)
    ns = [n for n in B if B[n]]; same = [f'{a}と{b}' for i, a in enumerate(ns) for b in ns[i + 1:] if pix.de(B[a], B[b]) < 4]
    add(r, '色見本の取り違え', not same, 'なし' if not same else '・'.join(same) + ' がほぼ同じ色(片方がもう片方の色を拾っている。本当に同じ色なら無視してよい)', hint)
    sk = next((q for q in parts if q.get('skin')), None)
    if sk:                                       # 頭の中の肌の量:後ろ向きなら耳と首だけなので少ない
        a = [pix.measure(p[:int(len(p) * .2)], [{**sk, 'y': [0, 1]}] + [{**q, 'y': [0, 1]} for q in parts if q is not sk and q.get('y', [0, 1])[0] < .2],
                         (0, 0, p.shape[1], int(len(p) * .2)))[sk['name']]['area'] for p in v]
        add(r, '後ろの向き(頭の肌の量)', a[2] < a[0] * .55, f'後ろは正面の {a[2] / max(a[0], 1e-6) * 100:.0f}%(55% 未満なら OK)', again)
        f, g = lean(v[0], parts), lean(v[1], parts)
        add(r, '正面と横の向き', f < .1 and g > f + .03, f'顔の左右の寄り 正面 {f:.2f}(0.10 未満)・横 {g:.2f}(正面より 0.03 以上大きい)', again)
    return r


def faces(F, parts, names, front=None):
    """表情どうしの、頭の大きさ・髪と肌の色"""
    r = []; hair = next((q for q in parts if q.get('hair')), None); skin = next((q for q in parts if q.get('skin')), None)
    if not F: return r
    if front is not None: parts = pix.refine(parts, front); hair = next((q for q in parts if q.get('hair')), None); skin = next((q for q in parts if q.get('skin')), None)
    ps = [{**q, 'y': [0, 1]} for q in (hair, skin) if q] + [{**q, 'y': [.45, 1]} for q in parts if q not in (hair, skin)]
    M = {k: pix.measure(p, ps, (0, 0, p.shape[1], p.shape[0])) for k, p in F.items()}; ks = list(F)
    fix = 'その表情だけ描き直す:faces --only <名前> --seed <別の数>'
    for q in (hair, skin):
        if not q: continue
        n = q['name']; base = [M[k][n]['base'] for k in ks]
        if None in base: add(r, f'表情の{n}の色', False, names[ks[base.index(None)]] + ' に見つからない', fix); continue
        L = np.stack([pix.lab(pix.hex2rgb(b)) for b in base]); mid = np.median(L, 0); d = np.linalg.norm(L - mid, axis=1)
        bad = [names[ks[i]] for i in range(len(ks)) if d[i] >= 11]
        add(r, f'表情の{n}の色', not bad, f'真ん中の色との差 最大 {d.max():.1f}(11 未満)' + (' NG=' + '・'.join(bad) if bad else ''), fix)
    if hair:                                     # 頭の大きさ:髪の島の幅
        ws = []
        for k in ks:
            p = F[k]; b = pix.bbox(p); top = p[b[1]:b[1] + int((p.shape[0] - b[1]) * .5)]; xs = np.where((top[..., 3] > 40).sum(0) > 2)[0]; ws.append((xs[-1] - xs[0]) / p.shape[1])
        m = float(np.median(ws)); d = [abs(x / m - 1) for x in ws]; bad = [names[ks[i]] for i in range(len(ks)) if d[i] >= .14]
        add(r, '表情の頭の大きさ', not bad, f'真ん中との差 最大 {max(d) * 100:.0f}%(14% 未満)' + (' NG=' + '・'.join(bad) if bad else ''), fix)
    if front is not None:                        # 胸から上に見える服の色が、正面の絵と同じか
        for q in parts:
            if q in (hair, skin) or not q.get('length') or q.get('y', [0, 1])[0] >= .3: continue
            t = pix.lab(pix.hex2rgb(q['color'])); lo = []
            for k in ks:
                p = F[k][int(F[k].shape[0] * .6)::2, ::2]; m = p[..., 3] > 250; d = np.linalg.norm(pix.lab(p[..., :3]) - t, axis=-1); lo.append(float((m & (d < 20)).sum() / max(1, m.sum())))
            bad = [names[ks[i]] for i in range(len(ks)) if lo[i] < .08]
            add(r, f'表情の{q["name"]}の色', not bad, f'胸から下の絵のうち正面と同じ色の広さ 最小 {min(lo) * 100:.0f}%(8% 以上)' + (' NG=' + '・'.join(bad) if bad else ''), fix + '。どれも NG なら outfit_top の色の言葉を絵に合わせる')
    top = [names[k] for k in ks if pix.bbox(F[k])[1] <= 1]
    add(r, '表情の頭の切れ', not top, '切れなし' if not top else '・'.join(top) + ' の頭が切れている', fix)
    return r
