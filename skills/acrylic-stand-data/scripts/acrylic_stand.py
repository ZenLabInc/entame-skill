#!/usr/bin/env python3
"""推しの絵 1 枚から、アクリルスタンド/アクリルフィギュアの入稿データを作る。

使い方:
  python3 acrylic_stand.py 絵.png 出力フォルダ [--height-mm 100] [--dpi 350]
                           [--matte auto|alpha|border|birefnet] [--base ellipse|rounded]

要るもの:Python 3・Pillow・numpy(無料)。BiRefNet は任意(--matte birefnet)。
書き出すもの(出力フォルダ):
  acrylic.svg   レイヤー名つき(表面デザイン/ホワイト版/カットパス)。mm 単位
  acrylic.psd   レイヤーつき PSD(同じ 3 レイヤー+パス)
  front.png / white.png / cut.png / base_cut.png   各レイヤーの PNG(350dpi)
  check.md / check.json   入稿の決まりのチェック(OK/NG)
  layers.png    確かめる絵(ホワイト版+カットパス/絵+カットパス)
  clear_check.png  絵の中が抜けていないかの図(赤=外形の内側の透明)
  layout.json   予想図のための寸法の控え(mm)
  preview.png   仕上がりの予想図(preview.py)
"""
import argparse, json, math, os, sys, base64, io, subprocess, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
MIN_SRC_DPI = 250      # 元の絵の解像度の目安(仕上がりでの dpi 相当)。SKILL.md と同じ数字
sys.path.insert(0, HERE)

# ---------------------------------------------------------------- 形のたたみこみ(numpy の FFT だけ)

def _disk(r):
    n = int(math.ceil(r))
    y, x = np.mgrid[-n:n + 1, -n:n + 1]
    return (x * x + y * y <= r * r + 1e-6).astype(np.float32)


def _fftconv(a, k):
    H, W = a.shape
    kh, kw = k.shape
    sh, sw = H + kh, W + kw
    fa = np.fft.rfft2(a, (sh, sw))
    fk = np.fft.rfft2(k, (sh, sw))
    out = np.fft.irfft2(fa * fk, (sh, sw))
    oy, ox = kh // 2, kw // 2
    return out[oy:oy + H, ox:ox + W]


def dilate(m, r):
    if r <= 0:
        return m.copy()
    return _fftconv(m.astype(np.float32), _disk(r)) > 0.5


def erode(m, r):
    if r <= 0:
        return m.copy()
    return ~dilate(~m, r)


def close_(m, r):
    pad = int(math.ceil(r)) + 2
    p = np.pad(m, pad)
    return erode(dilate(p, r), r)[pad:-pad, pad:-pad]


def open_(m, r):
    return dilate(erode(m, r), r)


# ---------------------------------------------------------------- 連結成分(行ごとの区間で数える)

def label(mask):
    """4 近傍の連結成分。戻り値 (labels int32, 個数)"""
    H, W = mask.shape
    runs = []           # (y, s, e)
    parent = []
    prev = []           # 前の行の run の番号
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for y in range(H):
        row = mask[y]
        if not row.any():
            prev = []
            continue
        d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
        st = np.flatnonzero(d == 1); en = np.flatnonzero(d == -1)
        cur = []
        j = 0
        for s, e in zip(st.tolist(), en.tolist()):
            idx = len(runs); runs.append((y, s, e)); parent.append(idx); cur.append(idx)
            while j < len(prev) and runs[prev[j]][2] <= s:
                j += 1
            k = j
            while k < len(prev) and runs[prev[k]][1] < e:
                a, b = find(idx), find(prev[k])
                if a != b:
                    parent[max(a, b)] = min(a, b)
                k += 1
        prev = cur
    lab = np.zeros((H, W), np.int32)
    roots = {}
    for i, (y, s, e) in enumerate(runs):
        r = find(i)
        if r not in roots:
            roots[r] = len(roots) + 1
        lab[y, s:e] = roots[r]
    return lab, len(roots)


def holes_of(mask):
    """mask の穴(外とつながらない背景)を成分ごとに返す"""
    lab, n = label(~mask)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist())
    return lab, [i for i in range(1, n + 1) if i not in border]


# ---------------------------------------------------------------- 輪郭(マーチングスクエア → 閉じた折れ線)

def contours(mask):
    """前景の境界を、閉じた折れ線(x, y のピクセル座標)の一覧で返す。前景が進行方向の左"""
    m = np.pad(mask.astype(np.uint8), 1)
    tl, tr, bl, br = m[:-1, :-1], m[:-1, 1:], m[1:, :-1], m[1:, 1:]
    case = tl * 8 + tr * 4 + br * 2 + bl
    ys, xs = np.nonzero((case > 0) & (case < 15))
    # 辺の点(2 倍座標の整数):T=(2x+1,2y) R=(2x+2,2y+1) B=(2x+1,2y+2) L=(2x,2y+1)
    nxt = {}
    order = [('T', 8, 4), ('R', 4, 2), ('B', 2, 1), ('L', 1, 8)]   # 時計回り:辺, 始点の角, 終点の角
    for y, x, c in zip(ys.tolist(), xs.tolist(), case[ys, xs].tolist()):
        pts = {'T': (2 * x + 1, 2 * y), 'R': (2 * x + 2, 2 * y + 1), 'B': (2 * x + 1, 2 * y + 2), 'L': (2 * x, 2 * y + 1)}
        cross = []
        for e, a, b in order:
            ia, ib = bool(c & a), bool(c & b)
            if ia != ib:
                cross.append((e, 'in' if ib else 'out'))
        # 入る点から、時計回りで次の出る点へ
        for i, (e, kind) in enumerate(cross):
            if kind == 'in':
                for j in range(1, len(cross) + 1):
                    e2, k2 = cross[(i + j) % len(cross)]
                    if k2 == 'out':
                        nxt[pts[e]] = pts[e2]
                        break
    loops = []
    seen = set()
    for start in list(nxt.keys()):
        if start in seen:
            continue
        loop = []
        p = start
        while p not in seen and p in nxt:
            seen.add(p); loop.append(p); p = nxt[p]
        if len(loop) >= 3:
            a = np.array(loop, np.float64) / 2.0 - 0.5   # pad の 1 を戻し、ピクセル中心の座標に
            loops.append(a)
    return loops


def signed_area(p):
    x, y = p[:, 0], p[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def rdp(p, eps):
    """閉じた折れ線を Ramer-Douglas-Peucker で間引く"""
    if len(p) < 8:
        return p
    # いちばん遠い 2 点で 2 つに分けて開いた線として間引く
    i0 = 0
    d = ((p - p[0]) ** 2).sum(1); i1 = int(np.argmax(d))
    def _rdp(q):
        keep = np.zeros(len(q), bool); keep[0] = keep[-1] = True
        stack = [(0, len(q) - 1)]
        while stack:
            a, b = stack.pop()
            if b <= a + 1:
                continue
            pa, pb = q[a], q[b]
            seg = pb - pa; L = math.hypot(*seg)
            pts = q[a + 1:b]
            if L < 1e-9:
                dist = np.hypot(*(pts - pa).T)
            else:
                dist = np.abs(seg[0] * (pts[:, 1] - pa[1]) - seg[1] * (pts[:, 0] - pa[0])) / L
            k = int(np.argmax(dist))
            if dist[k] > eps:
                m = a + 1 + k; keep[m] = True
                stack += [(a, m), (m, b)]
        return q[keep]
    A = _rdp(np.vstack([p[i0:i1 + 1]]))
    B = _rdp(np.vstack([p[i1:], p[:1]]))
    return np.vstack([A[:-1], B[:-1]])


def poly_to_mask(polys, shape, holes=()):
    im = Image.new('L', (shape[1], shape[0]), 0)
    dr = ImageDraw.Draw(im)
    for p in polys:
        dr.polygon([tuple(v) for v in p.tolist()], fill=255)
    for p in holes:
        dr.polygon([tuple(v) for v in p.tolist()], fill=0)
    return np.asarray(im) > 127


def min_dist(pa, pb):
    """点の集まり pa から、閉じた折れ線 pb の辺までの最短距離(ピクセル)"""
    a0 = pb; a1 = np.roll(pb, -1, axis=0)
    best = np.inf
    for i in range(0, len(pa), 512):
        P = pa[i:i + 512][:, None, :]
        v = (a1 - a0)[None]; w = P - a0[None]
        t = np.clip((w * v).sum(-1) / np.maximum((v * v).sum(-1), 1e-12), 0, 1)
        d = np.hypot(*(w - t[..., None] * v).transpose(2, 0, 1))
        best = min(best, float(d.min()))
    return best


def densify(p, step=1.0):
    out = []
    q = np.vstack([p, p[:1]])
    for a, b in zip(q[:-1], q[1:]):
        n = max(1, int(math.hypot(*(b - a)) / step))
        for k in range(n):
            out.append(a + (b - a) * k / n)
    return np.array(out)


# ---------------------------------------------------------------- 背景抜き

def floor_shadow(im, bgm, d, tol, lum, blum):
    """床の影:背景より暗く、色の濃すぎない(彩度 0.35 未満)かたまり。青い水たまりのような影・紫みのある影も拾う。
    白い靴や服の灰色の陰を消さないよう、次の全部を満たすかたまりだけを影とみなす:
    絵の下 35% にある・画像の 0.1% 以上の広さ・まわりの 35% 以上が背景に接している
    (靴の陰はまわりのほとんどが靴の線や白に接している)"""
    H, W = bgm.shape
    mx = im.max(-1); sat = (mx - im.min(-1)) / np.maximum(mx, 1)
    rows = np.arange(H)[:, None] >= int(H * 0.65)
    sc = rows & (sat < 0.35) & (lum < blum - 6) & (lum > blum * 0.4) & ~bgm
    lab, n = label(sc)
    if n == 0:
        return np.zeros_like(bgm)
    # かたまりのすぐ外側の画素に、そのかたまりの番号を配る(上下左右に 1px ずつ)
    ring_lab = np.zeros_like(lab)
    for dy, dx in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
        sh = np.roll(np.roll(lab, dy, 0), dx, 1)
        ring_lab = np.where((lab == 0) & (sh > 0), sh, ring_lab)
    tot = np.bincount(ring_lab.ravel(), minlength=n + 1)
    onbg = np.bincount(ring_lab.ravel(), weights=bgm.ravel().astype(np.float64), minlength=n + 1)
    area = np.bincount(lab.ravel(), minlength=n + 1)
    ok = (area >= H * W * 0.001) & (onbg >= 0.35 * np.maximum(tot, 1)); ok[0] = False
    return ok[lab]


def matte_border(rgb, tol=None, drop_shadow=True, enclosed='auto', clear_at=(), clear_gap=(), info=None, prob=None):
    """縁の色(単色背景)で抜く。v4:縁から塗りつぶした背景だけを抜く。
    - 色の幅はせまく(背景の色から tol 以内。既定は縁のばらつきから決め、8〜16)
    - 背景の候補を半径 3px 削ってから縁から塗りつぶし、あとで 4px だけ戻す。
      幅 7px より細いすき間(髪の線の切れ目・服の線の切れ目)から中へ流れ込まない
    - 囲まれた所は既定では抜かない。enclosed='auto' は、背景が白・黒でない(灰色・色つき)ときだけ、
      画像の 0.15% 以上の広さで、背景の色との差の平均 5 未満・明るさのばらつき 2.5 未満の所を抜く
      (白い背景では白い服・白目・色白の肌と見分けられないので抜かない)。'on' で白い背景でも同じ条件で抜く、'off' で抜かない
    戻り値:RGBA、背景の色、抜いた囲まれた背景のマスク"""
    im = rgb.astype(np.float32)
    H, W, _ = im.shape
    edge = np.concatenate([im[:4].reshape(-1, 3), im[-4:].reshape(-1, 3), im[:, :4].reshape(-1, 3), im[:, -4:].reshape(-1, 3)])
    bg = np.median(edge, axis=0)
    ed = np.sqrt(((edge - bg) ** 2).sum(-1))
    if tol is None:
        tol = float(np.clip(np.percentile(ed, 95) * 2 + 6, 8, 16))
    d = np.sqrt(((im - bg) ** 2).sum(-1))
    cand = d < tol
    lum = im.mean(-1); blum = bg.mean()
    seed = erode(cand, 3)
    lab, n = label(seed)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    border = border[border > 0]
    bgm = dilate(np.isin(lab, border), 4) & cand
    if drop_shadow:
        bgm |= floor_shadow(im, bgm, d, tol, lum, blum)
    enc = np.zeros_like(bgm)
    white_or_black = blum > 235 or blum < 30
    if prob is not None and enclosed != 'off':
        # v6:BiRefNet があるとき。囲まれた所のうち「背景の色に近く、かつ BiRefNet が前景と見ない(確からしさ 0.35 未満)」所を抜く。
        # 白い服・白い髪・白目は BiRefNet が前景と見るので残る。小さなすき間(髪と首のあいだ)も 12px から拾う
        low = (d < tol * 1.3) & (prob < 0.35) & ~bgm
        lab2, n2 = label(low)
        if n2:
            cnt = np.bincount(lab2.ravel(), minlength=n2 + 1)
            sp = np.bincount(lab2.ravel(), weights=prob.ravel().astype(np.float64), minlength=n2 + 1)
            ok = (cnt >= 12) & (sp / np.maximum(cnt, 1) < 0.25); ok[0] = False
            enc = ok[lab2]
            bgm |= enc
        # 縁から塗りつぶした背景が、白い髪の明るい所へ流れ込んでいたら戻す(BiRefNet が強く前景と見る所。縁の 1px は除く)
        back = bgm & ~enc & (prob > 0.9)
        back = open_(back, 1.5)
        bgm &= ~back
    elif enclosed == 'on' or (enclosed == 'auto' and not white_or_black):
        tight = (d < min(tol, 10)) & ~bgm
        lab2, n2 = label(tight)
        if n2:
            cnt = np.bincount(lab2.ravel(), minlength=n2 + 1)
            sd = np.bincount(lab2.ravel(), weights=d.ravel(), minlength=n2 + 1)
            sl = np.bincount(lab2.ravel(), weights=lum.ravel(), minlength=n2 + 1)
            sl2 = np.bincount(lab2.ravel(), weights=(lum ** 2).ravel(), minlength=n2 + 1)
            c = np.maximum(cnt, 1)
            mean_d = sd / c; std_l = np.sqrt(np.maximum(sl2 / c - (sl / c) ** 2, 0))
            ok = (cnt >= H * W * 0.0015) & (mean_d < 5) & (std_l < 2.5); ok[0] = False
            enc = ok[lab2]
            bgm |= enc
    # ---- 残った白のすき間の候補(v5):縁とつながらない、背景の色のかたまり。番号をつけて gaps.png と check.md に出す。
    # まわり(1〜3px 外)が明るい灰色の陰で囲まれているものは、白い服・白い髪の面かもしれない(見立て「白い服・髪かも」)
    tight = (d < min(tol, 10)) & ~bgm
    lab3, n3 = label(tight)
    cands = []
    if n3:
        cnt = np.bincount(lab3.ravel(), minlength=n3 + 1); cnt[0] = 0
        mx = im.max(-1); sat = (mx - im.min(-1)) / np.maximum(mx, 1)
        shade = (d >= 10) & (lum > 195) & (sat < 0.15)
        for k in np.argsort(-cnt)[:40].tolist():
            if cnt[k] < max(H * W * 0.0003, 60):
                break
            m = lab3 == k
            ring = dilate(m, 3.5) & ~dilate(m, 0.5)
            ls = float((ring & shade).sum() / max(1, ring.sum()))
            yy, xx = np.nonzero(m)
            c = int(np.argmin((xx - xx.mean()) ** 2 + (yy - yy.mean()) ** 2))   # かたまりの中で、重心にいちばん近い点
            cands.append(dict(no=len(cands) + 1, label=int(k), x=int(xx[c]), y=int(yy[c]), area_px=int(cnt[k]),
                              light_shade=round(ls, 2),
                              kind=('白い服・髪かも' if ls >= 0.45 else '背景のすき間かも') if prob is None
                              else ('白い服・髪かも' if float(prob[m].mean()) >= 0.5 else '背景のすき間かも')))
    cleared = []
    def _clear(k, how):
        m = lab3 == k
        cleared.append(dict(label=int(k), how=how, area_px=int(m.sum()),
                            light_shade=next((c['light_shade'] for c in cands if c['label'] == k), None)))
        return m
    for no in clear_gap:
        c = next((c for c in cands if c['no'] == int(no)), None)
        if c is None:
            print(f'--clear-gap {no}:その番号の候補はない(gaps.png の番号を見る)')
            continue
        m = _clear(c['label'], f'番号 {no}'); enc |= m; bgm |= m
    # --clear-at で指した点(元の絵のピクセル座標)から、背景の色に近い所だけを塗りつぶして抜く
    for (x, y) in clear_at:
        x, y = int(round(x)), int(round(y))
        if 0 <= y < H and 0 <= x < W and lab3[y, x] > 0:
            m = _clear(int(lab3[y, x]), f'点 {x},{y}'); enc |= m; bgm |= m
        else:
            print(f'--clear-at {x},{y}:そこは背景の色ではない(抜かなかった)')
    # 抜いた所の注意:まわりが明るい灰色の陰(白い服・髪の面に流れ込んだおそれ)、またはほかの抜いた所より飛び抜けて広い
    warns = []
    if cleared:
        areas = [c['area_px'] for c in cleared]
        for i_, c in enumerate(cleared):
            others = [a_ for j_, a_ in enumerate(areas) if j_ != i_] or [c['area_px']]
            why = []
            if c['light_shade'] is not None and c['light_shade'] >= 0.45:
                why.append(f"まわりの {c['light_shade'] * 100:.0f}% が明るい灰色の陰(白い服・白い髪の面に流れ込んだかもしれない)")
            if len(cleared) >= 3 and c['area_px'] > 4 * np.median(others) and c['area_px'] > H * W * 0.004:
                why.append('ほかの抜いた所より 4 倍以上広い')
            if why:
                warns.append(dict(how=c['how'], area_px=c['area_px'], why='・'.join(why)))
    if info is not None:
        info.update(cands=cands, cleared=cleared, warns=warns, lab=lab3)
    # 背景との境の 2px だけ、背景の色からの距離でやわらかく(白い髪の縁を削りすぎないよう、幅はせまく)
    band = dilate(bgm, 2.0) & ~bgm
    a = np.where(bgm, 0.0, 1.0)
    soft_a = np.clip((d - tol * 0.35) / (tol * 1.2), 0, 1)
    a = np.where(band, soft_a, a).astype(np.float32)
    aa = np.maximum(a, 1e-3)[..., None]
    col = np.where(a[..., None] > 0, (im - (1 - aa) * bg) / aa, im)
    col = np.clip(col, 0, 255)
    return np.dstack([col, a * 255]).astype(np.uint8), bg, enc


def matte_birefnet(path, python=None, model=None):
    """BiRefNet(任意)。torch などを入れた Python(python)で、このフォルダの birefnet_cut.py を動かす"""
    import tempfile
    tmpd = tempfile.mkdtemp()
    out = os.path.join(tmpd, 'birefnet.png')
    cmd = [python or sys.executable, os.path.join(HERE, 'birefnet_cut.py'), path, out]
    if model:
        cmd += ['--model', model]
    subprocess.run(cmd, check=True)
    a = np.asarray(Image.open(out).convert('RGBA')).copy()
    os.remove(out); os.rmdir(tmpd)
    return a


def birefnet_settings(bpy, bmodel):
    """BiRefNet を使う設定(引数か環境変数 ACRYLIC_BIREFNET_PYTHON / ACRYLIC_BIREFNET_MODEL)。無ければ None"""
    bpy = bpy or os.environ.get('ACRYLIC_BIREFNET_PYTHON')
    bmodel = bmodel or os.environ.get('ACRYLIC_BIREFNET_MODEL')
    if not bpy and not bmodel:
        return None
    return bpy, bmodel


def load_rgba(path, matte, bpy=None, bmodel=None, drop_shadow=True, enclosed='auto', clear_at=(), clear_gap=(), info=None):
    """戻り値 (RGBA, 抜き方, わざと透明にした所のマスク)"""
    src = Image.open(path)
    bset = birefnet_settings(bpy, bmodel)
    if matte == 'auto':
        if src.mode in ('RGBA', 'LA') or 'transparency' in src.info:
            al = np.asarray(src.convert('RGBA'))[..., 3]
            matte = 'alpha' if (al < 250).mean() > 0.02 else 'border'
        else:
            matte = 'border+birefnet' if bset else 'border'
    if matte == 'alpha':
        r = np.asarray(src.convert('RGBA')).copy()
        r[..., :3] = np.where(r[..., 3:4] > 0, r[..., :3], 0)
        return r, 'alpha', r[..., 3] < 128           # 元から透明な所は「わざと透明」
    if matte == 'border+birefnet':
        if not bset:
            raise SystemExit('BiRefNet の設定がない(--birefnet-python か 環境変数 ACRYLIC_BIREFNET_PYTHON)')
        prob = matte_birefnet(path, bset[0], bset[1])[..., 3].astype(np.float32) / 255
        rgba, _, enc = matte_border(np.asarray(src.convert('RGB')), drop_shadow=drop_shadow, enclosed=enclosed, clear_at=clear_at,
                                     clear_gap=clear_gap, info=info, prob=prob)
        return rgba, 'border+birefnet', enc
    if matte == 'birefnet':
        bset = bset or (None, None)
        r = matte_birefnet(path, bset[0], bset[1])
        return r, 'birefnet', r[..., 3] < 128
    rgba, _, enc = matte_border(np.asarray(src.convert('RGB')), drop_shadow=drop_shadow, enclosed=enclosed, clear_at=clear_at,
                                 clear_gap=clear_gap, info=info)
    return rgba, 'border', enc


def resize_rgba(rgba, scale):
    """不透明度を掛けてから拡大縮小し、縁に背景色がにじまないようにする"""
    a = rgba[..., 3:4].astype(np.float32) / 255
    pre = np.dstack([rgba[..., :3].astype(np.float32) * a, a * 255])
    H, W = rgba.shape[:2]
    nw, nh = max(1, round(W * scale)), max(1, round(H * scale))
    chans = [np.asarray(Image.fromarray(pre[..., i].astype(np.float32), 'F').resize((nw, nh), Image.LANCZOS)) for i in range(4)]
    al = np.clip(chans[3], 0, 255)
    am = np.maximum(al / 255, 1e-4)
    rgb = np.dstack([np.clip(c / am, 0, 255) for c in chans[:3]])
    rgb = np.where((al > 0)[..., None], rgb, 0)
    return np.dstack([rgb, al]).astype(np.uint8)


# ---------------------------------------------------------------- 本体

def clean_edge(rgba):
    """v5:縁の 1px に残る背景の色(灰色・白のふち)を消す。
    (1) 絵の縁を 1px 内側に削る(不透明度を、1px 削った形をぼかしたものと比べて小さいほうに)
    (2) 残った縁の 2px の色を、3×3 のまわりでいちばん暗い絵の色にする(主線のある絵は主線の色、白い髪は白のまま)"""
    a = rgba[..., 3].astype(np.float32) / 255
    fg = a > 0.5
    if not fg.any():
        return rgba
    core = erode(fg, 1.0)
    a2 = np.asarray(Image.fromarray((core * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32) / 255
    a_new = np.minimum(a, a2)
    edge = (a_new > 0) & ~erode(fg, 2.0)
    rgb = rgba[..., :3].astype(np.float32)
    lum = np.where(core, rgb.mean(-1), 1e9)
    H, W = a.shape
    best_l = np.full((H, W), 1e9, np.float32); best = rgb.copy()
    lp = np.pad(lum, 1, constant_values=1e9); rp = np.pad(rgb, ((1, 1), (1, 1), (0, 0)))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            l_ = lp[1 + dy:1 + dy + H, 1 + dx:1 + dx + W]
            r_ = rp[1 + dy:1 + dy + H, 1 + dx:1 + dx + W]
            take = l_ < best_l
            best_l = np.where(take, l_, best_l); best = np.where(take[..., None], r_, best)
    out = rgba.copy()
    use = edge & (best_l < 1e8)
    out[..., :3] = np.where(use[..., None], best, rgb).astype(np.uint8)
    out[..., 3] = (a_new * 255).astype(np.uint8)
    return out


def write_gaps_png(path, rgb, info):
    """残った白のすき間の候補を、番号つきで元の絵に重ねる(水色=背景のすき間かも、だいだい=白い服・髪かも、緑=抜いた)"""
    from PIL import ImageFont
    cands = info.get('cands', [])
    lab = info.get('lab')
    H, W = rgb.shape[:2]
    v = rgb.astype(np.float32) * 0.75 + 255 * 0.25
    cleared = {c['label'] for c in info.get('cleared', [])}
    for c in cands:
        m = lab == c['label']
        col = (0, 170, 60) if c['label'] in cleared else ((255, 140, 0) if c['kind'] == '白い服・髪かも' else (0, 160, 230))
        v[m] = v[m] * 0.35 + np.array(col) * 0.65
    im = Image.fromarray(v.astype(np.uint8))
    sc = 1600 / max(H, W) if max(H, W) < 1600 else 1.0
    if sc != 1.0:
        im = im.resize((int(W * sc), int(H * sc)), Image.LANCZOS)
    dr = ImageDraw.Draw(im)
    try:
        font = ImageFont.load_default(size=max(18, int(im.size[1] / 45)))
    except TypeError:
        font = ImageFont.load_default()
    for c in cands:
        x, y = c['x'] * sc, c['y'] * sc
        t = str(c['no'])
        bb = dr.textbbox((x, y), t, font=font, anchor='mm')
        dr.rectangle([bb[0] - 4, bb[1] - 3, bb[2] + 4, bb[3] + 3], fill=(255, 255, 255), outline=(15, 23, 42), width=2)
        dr.text((x, y), t, fill=(15, 23, 42), font=font, anchor='mm')
    if not cands:
        dr.text((10, 10), 'no candidates', fill=(15, 23, 42), font=font)
    im.save(path)


def thin_parts(m, r, min_px=4):
    """m のうち、半径 r の円が入らない細い所(4px 以上のかたまりだけ。角の欠けは数えない)"""
    t = m & ~open_(m, r)
    lab, n = label(t)
    if n == 0:
        return t
    cnt = np.bincount(lab.ravel(), minlength=n + 1); cnt[0] = 0
    return (cnt >= min_px)[lab]


def build(args):
    t0 = time.time()
    px = args.dpi / 25.4                      # 1mm のピクセル数
    os.makedirs(args.out, exist_ok=True)
    minfo = {}
    gaps_no = [int(v) for g in args.clear_gap for v in g.split(',') if v.strip()]
    rgba, how, enc = load_rgba(args.image, args.matte, args.birefnet_python, args.birefnet_model, not args.keep_shadow,
                               args.enclosed_bg, [tuple(map(float, p.split(','))) for p in args.clear_at], gaps_no, minfo)
    _s = Image.open(args.image).convert('RGBA')
    src_rgb = np.asarray(_s)[..., :3]
    if how in ('alpha', 'birefnet'):
        # 透過の絵:しま模様の上に重ねる。候補は出さない(元から透明な所は、わざと透明とみなす)
        _a = (rgba[..., 3:4].astype(np.float32) / 255)
        _H, _W = _a.shape[:2]
        _st = (((np.indices((_H, _W)).sum(0)) // 12) % 2 * 40 + 190)[..., None]
        src_rgb = (rgba[..., :3] * _a + _st * (1 - _a)).astype(np.uint8)
        minfo = {}
    rgba = clean_edge(rgba)
    alpha = rgba[..., 3].astype(np.float32) / 255
    vis = alpha > 0.02
    lab, n = label(vis)
    if n == 0:
        raise SystemExit('絵が見つからない(全部透明)')
    # 小さなゴミ(全体の 0.2% 未満の島)を消す
    sizes = np.bincount(lab.ravel())
    keep = np.zeros(n + 1, bool); keep[1:] = sizes[1:] >= sizes[1:].max() * 0.002
    rgba[..., 3] = np.where(keep[lab], rgba[..., 3], 0)
    ys, xs = np.nonzero(rgba[..., 3] > 5)
    rgba = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    enc = enc[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

    # 仕上がりの高さ(ツメを含む)から、絵の高さを決める
    art_h_mm = args.height_mm - 2 * (args.offset_mm + 0.35) - args.tab_h_mm
    scale = art_h_mm * px / rgba.shape[0]
    src_dpi = args.dpi / scale
    cur_h = int(rgba.shape[0])
    mm2_per_srcpx = (scale / px) ** 2
    write_gaps_png(os.path.join(args.out, 'gaps.png'), src_rgb, minfo)
    rgba = resize_rgba(rgba, scale)
    enc = np.asarray(Image.fromarray(enc.astype(np.uint8) * 255).resize((rgba.shape[1], rgba.shape[0]), Image.NEAREST)) > 127
    pad = int((args.offset_mm + args.tab_h_mm + 6) * px)
    canvas = np.zeros((rgba.shape[0] + 2 * pad, rgba.shape[1] + 2 * pad, 4), np.uint8)
    canvas[pad:pad + rgba.shape[0], pad:pad + rgba.shape[1]] = rgba
    encc = np.zeros(canvas.shape[:2], bool); encc[pad:pad + rgba.shape[0], pad:pad + rgba.shape[1]] = enc
    H, W = canvas.shape[:2]
    a = canvas[..., 3].astype(np.float32) / 255

    # ---- ホワイト版
    halfpt = 0.5 / 72 * 25.4 * px                    # 0.5pt のピクセル数(350dpi で 2.43)
    # v5:縁のギザギザを減らすため、不透明度を 0.7px ぼかしてから切る
    a_s = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
    white = a_s >= args.white_threshold
    r = halfpt / 2 + 0.3
    near_art = dilate(a > 0.02, 0.1 * px)
    # v4:外形の内側はベタで埋める(主線・目・口の中に穴を作らない)。
    # 残すのは、わざと透明にした所だけ:囲まれた背景として抜いた所、透過 PNG・BiRefNet で 1.5mm 角以上まるごと透明な所
    lab_h, hs = holes_of(white)
    hsz = np.bincount(lab_h.ravel())
    hen = np.bincount(lab_h.ravel(), weights=encc.ravel().astype(np.float64), minlength=len(hsz))
    hal = np.bincount(lab_h.ravel(), weights=a.ravel().astype(np.float64), minlength=len(hsz))
    filled_pins = 0
    big_clear = (1.5 * px) ** 2
    for h in hs:
        keep_hole = hen[h] > 0.5 * hsz[h] or (how != 'border' and hal[h] / hsz[h] < 0.02 and hsz[h] >= big_clear)
        if not keep_hole:
            white[lab_h == h] = True; filled_pins += 1
    for _ in range(2):
        thin = thin_parts(white, r)                   # 0.5pt より細い線(角の 1〜3px の欠けは数えない)
        # 細い所を太らせる。絵の外へは 0.1mm までだけ出す(それ以上出ると透明な所に白い縁が見える)
        white = white | (dilate(thin, r + 0.5) & near_art)
    white = close_(white, r)                          # 0.5pt より細いすき間を埋める
    white &= near_art                                 # すき間埋めで絵の外へ出た分を戻す
    # 太らせても 0.5pt に届かない線(絵の縁に沿った髪の先など)は、刷っても出ないので消す
    rest = thin_parts(white, halfpt / 2)
    _, thin_removed = label(rest)
    white &= ~rest
    # 0.8mm² より小さな白の島(袖の紐の先など)は消す
    lab_w, nw = label(white)
    wsz = np.bincount(lab_w.ravel(), minlength=nw + 1); wsz[0] = 1 << 30
    small = wsz < 0.8 * px * px
    islands_removed = int(small[1:].sum())
    white &= ~small[lab_w]
    if args.white_choke_mm > 0:
        white = erode(white, args.white_choke_mm * px)

    # ---- カットパス
    art = a > 0.02
    off = args.offset_mm * px
    gap_r = args.gap_mm / 2 * px
    sm_r = max(args.smooth_mm, args.gap_mm / 2) * px   # v4:大きな丸み(既定 4mm)で切れ込みを埋める
    ys, xs = np.nonzero(art)
    ybot = ys.max()
    foot = art[int(ybot - (ybot - ys.min()) * 0.08):ybot + 1]
    fx = np.nonzero(foot)[1]
    # v6:ツメは足もと(下 8%)の左右の端の真ん中に置く(重心の中央値だと、片足に寄ることがあった)
    cx = float(fx.min() + fx.max()) / 2
    extra = 0.35 * px
    notches_filled = 0
    for attempt in range(4):
        body = dilate(art, off + extra)
        body = close_(body, sm_r)
        cut_bot = np.nonzero(body.any(1))[0].max()
        if not args.no_flat_bottom:
            # 足もとを平らに:両足(下 8%)の横幅いっぱいを、いちばん低い所まで埋めて底をまっすぐにする
            fx0, fx1 = fx.min(), fx.max()
            flat = np.zeros_like(body)
            yb0 = int(ybot - (ybot - ys.min()) * 0.04)
            # ツメの左右に 3mm 以上の肩が残るよう、平らな底の幅をツメの幅+6mm 以上にする
            half = max((fx1 - fx0) / 2 + off, (args.tab_w_mm / 2 + 3 + args.offset_mm) * px)
            flat[yb0:cut_bot + 1, int(cx - half):int(cx + half) + 1] = True
            flat = open_(flat, gap_r)
            body = close_(body | flat, gap_r)
            # v5:足もとの角を丸く(絵を広げた幅の円で開く。絵のまわりの形は変えない)
            body = open_(body, off + extra - 1)
        # 深く細い切り込み(脚のあいだなど):幅 12mm 未満で、深さが幅の 2 倍より深いものは埋める(折れやすい)
        notch = close_(body, 8 * px) & ~body
        lab_n, nn = label(notch)
        notches_filled = 0
        for k in range(1, nn + 1):
            m = lab_n == k
            yy, xx = np.nonzero(m)
            depth = max(yy.max() - yy.min(), xx.max() - xx.min()) + 1
            width = m.sum() / depth
            if width < 12 * px and depth > 2 * width and m.sum() > (1.0 * px) ** 2:
                body |= m; notches_filled += 1
        # 内側の穴:直径 --hole-min-mm(5mm)の円が入る穴だけくり抜き。ほかは埋める
        lab_c, chs = holes_of(body)
        for h in chs:
            hm = lab_c == h
            if args.no_holes or not open_(hm, args.hole_min_mm / 2 * px).any():
                body[hm] = True
        # 毛先のギザギザを拾わないよう、0.6mm でぼかして 0.5 で切る
        body = np.asarray(Image.fromarray(body.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(px * 0.6))) > 127
        if not (art & ~erode(body, off)).any():
            break
        extra += 0.25 * px                            # ぼかしで絵に近づいた所があれば、広げ直す
    cut_bot = np.nonzero(body.any(1))[0].max()
    # ツメ:ぼかしたあとに、まっすぐな四角を足す(左右の縦線に段差を作らない)。付け根だけ 1mm で丸める
    tw, th = args.tab_w_mm * px, args.tab_h_mm * px
    tab = np.zeros_like(body)
    x0, x1 = int(round(cx - tw / 2)), int(round(cx + tw / 2))
    y0, y1 = int(cut_bot - 3 * px), int(round(cut_bot + th))
    tab[y0:y1, x0:x1] = True
    cut = close_(body | tab, 1.0 * px)
    cutf = cut
    loops = contours(cutf)
    loops = [rdp(l, 0.35) for l in loops]
    outer = [l for l in loops if signed_area(l) < 0]
    holes = [l for l in loops if signed_area(l) > 0]
    outer.sort(key=lambda l: -abs(signed_area(l)))
    holes = [h for h in holes if abs(signed_area(h)) > (args.gap_mm * px) ** 2]
    # くり抜き同士・外形との間が 3mm 未満なら、そのくり抜きはやめる(埋める)
    keep = []
    for h in sorted(holes, key=lambda l: -abs(signed_area(l))):
        dh = densify(h, 1.0)
        if all(min_dist(dh, o) >= args.gap_mm * px for o in outer + keep):
            keep.append(h)
    holes = keep

    # ---- 台座
    fig_w = (xs.max() - xs.min()) / px + 2 * args.offset_mm
    bw = args.base_w_mm or float(np.clip(fig_w * 0.95, max(30, args.height_mm * 0.5, args.tab_w_mm + 12), 110))
    bd = args.base_d_mm or float(np.clip(bw * 0.62, 22, 65))
    if args.base == 'circle':
        bd = bw = args.base_w_mm or float(np.clip(fig_w * 0.8, max(30, args.height_mm * 0.45, args.tab_w_mm + 12), 100))
    slot_w = args.tab_w_mm + args.slot_clear_mm
    slot_h = args.thickness_mm + args.slot_clear_mm
    base_outer = base_shape(args.base, bw, bd)                  # mm、中心 0
    slot = np.array([[-slot_w / 2, -slot_h / 2], [slot_w / 2, -slot_h / 2], [slot_w / 2, slot_h / 2], [-slot_w / 2, slot_h / 2]])
    slot = slot + [0, args.slot_offset_mm]

    # ---- 並べ方(mm):絵の右に台座
    fig_outer_mm = [l / px for l in outer]
    fig_holes_mm = [l / px for l in holes]
    allp = np.vstack(fig_outer_mm)
    margin = 5.0
    fx0, fy0 = allp.min(0); fx1, fy1 = allp.max(0)
    shift = np.array([margin - fx0, margin - fy0])
    fig_outer_mm = [l + shift for l in fig_outer_mm]
    fig_holes_mm = [l + shift for l in fig_holes_mm]
    img_off = shift                                      # 画像(キャンバス)の左上の mm 位置
    bx = margin + (fx1 - fx0) + args.layout_gap_mm + bw / 2
    by = margin + (fy1 - fy0) - bd / 2
    base_mm = base_outer + [bx, by]
    slot_mm = slot + [bx, by]
    art_w = bx + bw / 2 + margin
    art_hh = margin + (fy1 - fy0) + margin

    # ---- 書き出し
    out = args.out
    Image.fromarray(canvas).save(os.path.join(out, 'front.png'), dpi=(args.dpi, args.dpi))
    wimg = np.zeros((H, W, 4), np.uint8); wimg[white, 3] = 255
    Image.fromarray(wimg).save(os.path.join(out, 'white.png'), dpi=(args.dpi, args.dpi))
    cimg = Image.new('RGBA', (W, H), (0, 0, 0, 0)); dr = ImageDraw.Draw(cimg)
    for l in outer + holes:
        dr.line([tuple(v) for v in np.vstack([l, l[:1]]).tolist()], fill=(230, 0, 18, 255), width=max(1, int(px * 0.25)))
    cimg.save(os.path.join(out, 'cut.png'), dpi=(args.dpi, args.dpi))
    bimg_w, bimg_h = int((bw + 4) * px), int((bd + 4) * px)
    bimg = Image.new('RGBA', (bimg_w, bimg_h), (0, 0, 0, 0)); dr = ImageDraw.Draw(bimg)
    for l in (base_outer, slot):
        q = (l + [bw / 2 + 2, bd / 2 + 2]) * px
        dr.line([tuple(v) for v in np.vstack([q, q[:1]]).tolist()], fill=(230, 0, 18, 255), width=max(1, int(px * 0.25)))
    bimg.save(os.path.join(out, 'base_cut.png'), dpi=(args.dpi, args.dpi))

    write_layers_png(os.path.join(out, 'layers.png'), canvas, white, outer + holes, px)
    data = dict(px_per_mm=px, img_off=img_off.tolist(), canvas_wh=[W, H], artboard=[art_w, art_hh],
                fig_outer=[l.tolist() for l in fig_outer_mm], fig_holes=[l.tolist() for l in fig_holes_mm],
                base=base_mm.tolist(), slot=slot_mm.tolist(), base_wd=[bw, bd], slot_wh=[slot_w, slot_h],
                tab=[(x0 / px + shift[0]), (y1 / px + shift[1]), args.tab_w_mm, args.tab_h_mm],
                thickness=args.thickness_mm)
    write_svg(os.path.join(out, 'acrylic.svg'), canvas, white, data)
    psd_note = ''
    try:
        import psd_write
        psd_write.write(os.path.join(out, 'acrylic.psd'), canvas, white, outer + holes, args.dpi,
                        base_mm=None)
    except Exception as e:  # PSD は書けなくても他は出す
        psd_note = f'PSD を書けなかった: {e}'

    # ---- チェック
    clear_info = inner_clear_check(os.path.join(out, 'clear_check.png'), canvas, encc, px)
    checks = run_checks(args, px, canvas, art, white, outer, holes, fig_outer_mm, fig_holes_mm, base_mm, slot_mm,
                        halfpt, src_dpi, how, cx, x0, x1, y0, cur_h)
    big = clear_info['big']
    for c in minfo.get('cands', []):
        c['area_mm2'] = round(c['area_px'] * mm2_per_srcpx, 1)
        c['cleared'] = any(cl['label'] == c['label'] for cl in minfo.get('cleared', []))
    checks.insert(0, dict(name='絵の中が抜けていない', result='OK' if not big and clear_info['ratio'] <= 0.025 else 'NG',
        value=(f"外形の内側の透明 {clear_info['ratio'] * 100:.2f}%・2.5mm 角以上の抜け {len(big)} か所"
               + (' ' + ' '.join(f"(x{b['at_mm'][0]},y{b['at_mm'][1]}mm に {b['area_mm2']}mm²)" for b in big[:5]) if big else '')
               + ((f"・元から透明な所 {clear_info['enc_mm2']}mm²(数えない)" if how in ('alpha', 'birefnet') else f"・わざと抜いた囲まれた背景 {clear_info['enc_mm2']}mm²(数えない)") if clear_info['enc_mm2'] else '')),
        rule='外形の内側の透明が 2.5% 以下で、2.5mm 角以上の抜けがない(顔・白い服・白目。clear_check.png の赤)'))
    if minfo.get('warns'):
        checks.insert(1, dict(name='抜いた所の注意', result='注意',
            value=' / '.join(f"{w['how']}(広さ {w['area_px'] * mm2_per_srcpx:.1f}mm²):{w['why']}" for w in minfo['warns']),
            rule='layers.png と clear_check.png の青で、服や髪が透明になっていないか見る。なっていたらその番号・点を外す'))
    res = dict(input=os.path.basename(args.image), matte=how,
               gaps=[{k: v for k, v in c.items() if k != 'label'} for c in minfo.get('cands', [])], height_mm=args.height_mm, dpi=args.dpi,
               figure_mm=[round(float(fx1 - fx0), 1), round(float(fy1 - fy0), 1)], base_mm=[round(bw, 1), round(bd, 1)],
               pinholes_filled=filled_pins, thin_removed=int(thin_removed), islands_removed=islands_removed,
               notches_filled=notches_filled, seconds=round(time.time() - t0, 1), checks=checks, psd_note=psd_note)
    json.dump(res, open(os.path.join(out, 'check.json'), 'w'), ensure_ascii=False, indent=1)
    write_check_md(os.path.join(out, 'check.md'), res)
    json.dump(data, open(os.path.join(out, 'layout.json'), 'w'))
    if not args.no_preview:
        import preview
        preview.render(out, os.path.join(out, 'preview.png'))
    ng = [c for c in checks if c['result'] == 'NG']
    print(f"done {out}  {res['seconds']}s  matte={how}  figure {res['figure_mm']}mm  NG={len(ng)}")
    for c in checks:
        print(f"  [{c['result']}] {c['name']}: {c['value']}")
    return res


def write_layers_png(path, canvas, white, loops, px):
    """確かめるための絵:左=ホワイト版(青地に白)+カットパス、右=表面デザイン(しま模様=透明)+カットパス"""
    H, W = canvas.shape[:2]
    lw = max(2, int(px * 0.3))
    def lines(im):
        dr = ImageDraw.Draw(im)
        for l in loops:
            dr.line([tuple(v) for v in np.vstack([l, l[:1]]).tolist()], fill=(230, 0, 18, 255), width=lw)
        return im
    a = Image.new('RGBA', (W, H), (120, 170, 210, 255))
    a.paste((255, 255, 255, 255), (0, 0), Image.fromarray((white * 255).astype(np.uint8)))
    yy, xx = np.indices((H, W))
    st = ((xx + yy) // max(8, int(px)) % 2).astype(np.uint8)
    b = Image.fromarray(np.dstack([180 + 50 * st] * 3 + [np.full((H, W), 255, np.uint8)]).astype(np.uint8))
    b.alpha_composite(Image.fromarray(canvas))
    sheet = Image.new('RGB', (W * 2, H), 'white')
    sheet.paste(lines(a).convert('RGB'), (0, 0)); sheet.paste(lines(b).convert('RGB'), (W, 0))
    sheet.thumbnail((2000, 2000))
    sheet.save(path)


def base_shape(kind, w, d, n=180):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    if kind in ('ellipse', 'circle'):
        return np.stack([w / 2 * np.cos(t), d / 2 * np.sin(t)], 1)
    # 角丸の長方形(角の半径は短い辺の 1/4)
    r = min(w, d) / 4
    pts = []
    for cx, cy, a0 in [(w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)]:
        for k in range(16):
            a = math.radians(a0 + 90 * k / 15)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(pts)


def path_d(loops):
    s = []
    for l in loops:
        l = np.asarray(l)
        s.append('M' + ' L'.join(f'{x:.3f},{y:.3f}' for x, y in l.tolist()) + ' Z')
    return ' '.join(s)


def png_b64(arr):
    b = io.BytesIO(); Image.fromarray(arr).save(b, 'PNG', optimize=True)
    return base64.b64encode(b.getvalue()).decode()


def write_svg(path, canvas, white, d):
    px = d['px_per_mm']; W, H = d['canvas_wh']; ox, oy = d['img_off']
    aw, ah = d['artboard']
    wimg = np.zeros((H, W, 4), np.uint8); wimg[white, 3] = 255
    fig = path_d(d['fig_outer'] + d['fig_holes'])
    base = path_d([d['base'], d['slot']])
    svg = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     width="{aw:.3f}mm" height="{ah:.3f}mm" viewBox="0 0 {aw:.3f} {ah:.3f}">
  <g id="カットパス" inkscape:groupmode="layer" inkscape:label="カットパス">
    <path id="figure-cut" d="{fig}" fill="none" stroke="#E60012" stroke-width="0.1" fill-rule="evenodd"/>
    <path id="base-cut" d="{base}" fill="none" stroke="#E60012" stroke-width="0.1" fill-rule="evenodd"/>
  </g>
  <g id="ホワイト版" inkscape:groupmode="layer" inkscape:label="ホワイト版">
    <image x="{ox:.3f}" y="{oy:.3f}" width="{W / px:.3f}" height="{H / px:.3f}" xlink:href="data:image/png;base64,{png_b64(wimg)}"/>
  </g>
  <g id="表面デザイン" inkscape:groupmode="layer" inkscape:label="表面デザイン">
    <image x="{ox:.3f}" y="{oy:.3f}" width="{W / px:.3f}" height="{H / px:.3f}" xlink:href="data:image/png;base64,{png_b64(canvas)}"/>
  </g>
</svg>
'''
    open(path, 'w').write(svg)


def inner_clear_check(path, canvas, encc, px):
    """中身が抜けていないかを調べる。絵の外形(幅 1mm より細いすき間はふさぐ)の内側で透明な所を数え、図にする。
    図:灰色=絵、赤=外形の内側なのに透明(抜けすぎのおそれ)、青=囲まれた背景としてわざと抜いた所"""
    a = canvas[..., 3].astype(np.float32) / 255
    op = a >= 0.5
    sol = close_(op, 0.5 * px)
    lab_h, hs = holes_of(sol)
    if hs:
        sol = sol | np.isin(lab_h, hs)
    clear = sol & ~op & ~encc
    # 細いすき間(髪の毛のあいだ)は数えず、2.5mm 角以上のかたまりで、0.75mm より太い所があるものを数える
    lab, n = label(clear)
    sz = np.bincount(lab.ravel(), minlength=n + 1); sz[0] = 0
    big = []
    for k in np.flatnonzero(sz >= (2.5 * px) ** 2).tolist():
        m = lab == k
        if open_(m, 0.75 * px).any():
            yy, xx = np.nonzero(m)
            big.append(dict(area_mm2=round(float(m.sum() / px / px), 1), at_mm=[round(float(xx.mean() / px), 1), round(float(yy.mean() / px), 1)]))
    H, W = a.shape
    vis = np.full((H, W, 3), 255, np.uint8)
    vis[op] = (200, 200, 200)
    vis[clear] = (230, 0, 18)
    vis[encc & sol & ~op] = (79, 70, 229)
    im = Image.fromarray(vis); im.thumbnail((1200, 1200)); im.save(path)
    return dict(ratio=float(clear.sum() / max(1, sol.sum())), big=big, enc_mm2=round(float((encc & sol & ~op).sum() / px / px), 1))


def run_checks(args, px, canvas, art, white, outer, holes, fig_outer_mm, fig_holes_mm, base_mm, slot_mm,
               halfpt, src_dpi, how, cx, x0, x1, y0, cur_h):
    C = []
    def add(name, ok, value, rule):
        C.append(dict(name=name, result='OK' if ok else 'NG', value=value, rule=rule))
    # 閉じたパス・1 本
    add('カットパスが閉じた 1 本', len(outer) == 1, f'外形 {len(outer)} 本・くり抜き {len(holes)} 本(全部閉じたパス)',
        '外形は 1 本の閉じたパス')
    # 絵とカットパスの距離
    artl = contours(art)
    pts = np.vstack(artl) if artl else np.zeros((0, 2))
    dmin = min(min_dist(pts, l) for l in outer + holes) / px if len(pts) else 99
    add('絵からカットパスまで', dmin >= args.offset_mm - 0.05, f'最短 {dmin:.2f}mm', f'{args.offset_mm}mm 以上')
    # パス同士
    dd = [99.0]
    for h in fig_holes_mm:
        dd.append(min_dist(densify(np.asarray(h), 0.2), np.asarray(fig_outer_mm[0])))
    for i, h in enumerate(fig_holes_mm):
        for g in fig_holes_mm[i + 1:]:
            dd.append(min_dist(densify(np.asarray(h), 0.2), np.asarray(g)))
    dd.append(min_dist(densify(np.asarray(slot_mm), 0.2), np.asarray(base_mm)))
    allf = np.vstack(fig_outer_mm)
    dd.append(min_dist(densify(np.asarray(base_mm), 0.5), allf))
    # 同じパスの中の細いくびれ(向かい合う辺が 3mm 未満)
    neck = neck_width(outer, px)
    add('パス同士の間隔', min(dd) >= args.gap_mm - 0.05, f'最短 {min(dd):.2f}mm', f'{args.gap_mm}mm 以上')
    add('カットパスのくびれ', neck >= args.gap_mm - 0.1, f'最も細い所 {neck:.1f}mm' if neck < 5.9 else '最も細い所 6mm 以上', f'{args.gap_mm}mm 以上(折れやすさの目安)')
    # 1 パーツ 20×20mm
    fw = float(allf[:, 0].max() - allf[:, 0].min()); fh = float(allf[:, 1].max() - allf[:, 1].min())
    bw = float(base_mm[:, 0].max() - base_mm[:, 0].min()); bh = float(base_mm[:, 1].max() - base_mm[:, 1].min())
    add('1 パーツの大きさ', min(fw, fh, bw, bh) >= 20, f'本体 {fw:.1f}×{fh:.1f}mm・台座 {bw:.1f}×{bh:.1f}mm', '20×20mm 以上')
    # ホワイト版の最小線幅
    r = halfpt / 2
    thinw = thin_parts(white, r)
    _, n_comp = label(thinw)
    n_thin = int(thinw.sum())
    add('ホワイト版の細い線', n_comp == 0, f'0.5pt 未満の線 {n_comp} か所({n_thin}px)',
        '0.5pt(0.18mm)未満の線がない(角の 1〜3px の欠けは数えない)')
    # ホワイト版が絵からはみ出していないか
    a = dilate(canvas[..., 3] > 5, 0.1 * px + 0.5)
    out_w = int((white & ~a).sum())
    add('ホワイト版が絵の外に出ていない', out_w == 0, f'絵の縁から 0.1mm より外 {out_w}px', '絵の外に白が出ない(細い線を太らせた 0.1mm までは可)')
    # ツメ
    # v6:できたカットパスで測る。足もとの左右の端の真ん中とツメの中心の差、ツメの付け根の左右に残る肩の幅
    allf = np.vstack(outer)
    yj = int(round(y0 + 1 * px))                                   # ツメの付け根から 1mm 上の行
    row = np.zeros(int(allf[:, 0].max()) + 4, bool)
    xs_r = []
    for l in outer:
        q = np.vstack([l, l[:1]])
        for (xa, ya), (xb, yb) in zip(q[:-1], q[1:]):
            if (ya - yj) * (yb - yj) < 0:
                xs_r.append(xa + (yj - ya) * (xb - xa) / (yb - ya))
    xs_r = sorted(xs_r)
    seg = next(((xs_r[k], xs_r[k + 1]) for k in range(0, len(xs_r) - 1, 2) if xs_r[k] <= (x0 + x1) / 2 <= xs_r[k + 1]), (x0, x1))
    sh_l, sh_r = (x0 - seg[0]) / px, (seg[1] - x1) / px
    dcx = ((x0 + x1) / 2 - cx) / px
    add('ツメの位置', abs(dcx) <= 0.5 and min(sh_l, sh_r) >= 2.0,
        f'足もとの左右の真ん中から {dcx:+.1f}mm・ツメの左の肩 {sh_l:.1f}mm・右の肩 {sh_r:.1f}mm・幅 {args.tab_w_mm}mm・差し込み口 {args.tab_w_mm + args.slot_clear_mm:.1f}×{args.thickness_mm + args.slot_clear_mm:.1f}mm',
        'ツメが足もとの左右の真ん中(0.5mm 以内)・左右に 2mm 以上の肩・差し込み口がツメより少し大きい')
    # 解像度
    need_h = int(math.ceil((args.height_mm - 2 * (args.offset_mm + 0.35) - args.tab_h_mm) / 25.4 * MIN_SRC_DPI))
    add('元の絵の解像度', src_dpi >= MIN_SRC_DPI,
        f'仕上がりで {src_dpi:.0f}dpi 相当。元の絵の中で、人物(背景を除いた頭のてっぺんから足の先まで)が縦 {cur_h}px あり、この仕上がりの高さなら {need_h}px 以上あれば足りる',
        f'{MIN_SRC_DPI}dpi 相当以上(下回ると粗く見える)')
    return C


def neck_width(outer, px):
    """外形の中で、いちばん細いところの幅(mm)。外形を塗った形を少しずつ削って、2 つに割れる太さを探す"""
    m = poly_to_mask(outer, (int(max(l[:, 1].max() for l in outer)) + 4, int(max(l[:, 0].max() for l in outer)) + 4))
    _, n0 = label(m)
    lo, hi = 0.0, 6.0
    for _ in range(7):
        mid = (lo + hi) / 2
        e = erode(m, mid / 2 * px)
        lab, n = label(e)
        if n == 0:
            hi = mid; continue
        sizes = np.bincount(lab.ravel())[1:]
        big = (sizes > (px * 1.0) ** 2).sum()
        if big > n0:
            hi = mid
        else:
            lo = mid
    return lo


def write_check_md(path, r):
    L = [f"# 入稿データのチェック:{r['input']}", '',
         f"- 背景抜き:{r['matte']} / 高さ {r['height_mm']}mm(ツメを含む)/ {r['dpi']}dpi",
         f"- 本体の外形 {r['figure_mm'][0]}×{r['figure_mm'][1]}mm・台座 {r['base_mm'][0]}×{r['base_mm'][1]}mm",
         f"- ホワイト版:内側の穴を埋めた {r['pinholes_filled']} 個・太らせても 0.5pt に届かず消した細い線 {r['thin_removed']} か所・消した小さな白の島 {r['islands_removed']} 個",
         f"- カットパス:埋めた深く細い切り込み {r['notches_filled']} 個 / かかった時間 {r['seconds']} 秒",
         '- 図:layers.png(ホワイト版とカットパス)・clear_check.png(赤=絵の中の透明・青=抜いた所)・gaps.png(すき間の候補の番号)・preview.png(予想図)', '',
         '| 項目 | 結果 | 値 | 基準 |', '|---|---|---|---|']
    for c in r['checks']:
        L.append(f"| {c['name']} | {c['result']} | {c['value']} | {c['rule']} |")
    if not any(c['name'] == '抜いた所の注意' for c in r['checks']):
        L += ['', '「抜いた所の注意」の行がないのは、--clear-gap・--clear-at で抜いた所がない(調べる物がない)か、抜いた所に気になる点がなかったため。']
    if r.get('gaps'):
        L += ['', '## 背景色のすき間の候補(gaps.png の番号)', '',
              ('BiRefNet を使った(背景抜き:border+birefnet)ので、背景のすき間は既定で抜けている。ここの候補は選ばなくてよい(残っているのは BiRefNet が人物と見た所)。layers.png でまだ背景が残っていたときだけ、番号を `--clear-gap 1,3` のように渡す。'
               if r['matte'] == 'border+birefnet' else
               '脚・腕・髪のあいだに背景の色が残っていたら、gaps.png で番号を選び `--clear-gap 1,3` のように渡して作り直す。'),
              '見立ての「白い服・髪かも」には、肌(顔・手・脚の明るい所)も入ることがある。抜く前に gaps.png で確かめる。', '',
              '| 番号 | 座標(元の絵 px) | 広さ | 見立て | 抜いた |', '|---|---|---|---|---|']
        for g in r['gaps']:
            L.append(f"| {g['no']} | {g['x']},{g['y']} | {g['area_mm2']}mm² | {g['kind']} | {'抜いた' if g['cleared'] else ''} |")
    if r.get('psd_note'):
        L += ['', r['psd_note']]
    L += ['', '入稿の前に、印刷所の最新の入稿規定(テンプレートの寸法・ツメの型)と見比べること。']
    open(path, 'w').write('\n'.join(L) + '\n')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('image'); ap.add_argument('out')
    ap.add_argument('--height-mm', type=float, default=100, help='仕上がりの高さ(ツメを含む)')
    ap.add_argument('--dpi', type=int, default=350)
    ap.add_argument('--matte', default='auto', choices=['auto', 'alpha', 'border', 'border+birefnet', 'birefnet'])
    ap.add_argument('--birefnet-python', default=None, help='torch などを入れた Python(仮想環境の python)')
    ap.add_argument('--birefnet-model', default=None, help='モデルの名前かフォルダ(既定 ZhengPeng7/BiRefNet)')
    ap.add_argument('--keep-shadow', action='store_true', help='床の影を抜かない')
    ap.add_argument('--offset-mm', type=float, default=2.0, help='絵からカットパスまで')
    ap.add_argument('--gap-mm', type=float, default=3.0, help='パス同士の間隔')
    ap.add_argument('--white-threshold', type=float, default=0.5, help='ホワイト版にする不透明度')
    ap.add_argument('--white-choke-mm', type=float, default=0.0)
    ap.add_argument('--pinhole-mm', type=float, default=0.5, help='これより小さい穴はホワイト版で埋める(一辺)')
    ap.add_argument('--smooth-mm', type=float, default=4.0, help='カットパスの丸み(これより小さい切れ込みは埋める)')
    ap.add_argument('--enclosed-bg', default='auto', choices=['auto', 'on', 'off'],
                    help='囲まれた背景(腕と体のあいだ等)を抜くか。auto=灰色・色つきの背景のときだけ')
    ap.add_argument('--clear-at', action='append', default=[], metavar='X,Y',
                    help='元の絵のこの点(ピクセル)につながる背景色の所を抜く。何度でも指定できる')
    ap.add_argument('--clear-gap', action='append', default=[], metavar='N,N',
                    help='gaps.png の番号のすき間を抜く(例 1,3)')
    ap.add_argument('--no-flat-bottom', action='store_true', help='足もとを平らにしない')
    ap.add_argument('--hole-min-mm', type=float, default=5.0, help='くり抜きにする穴の最小の幅')
    ap.add_argument('--no-holes', action='store_true', help='内側のくり抜きを作らず全部埋める')
    ap.add_argument('--tab-w-mm', type=float, default=15)
    ap.add_argument('--tab-h-mm', type=float, default=5)
    ap.add_argument('--thickness-mm', type=float, default=3)
    ap.add_argument('--slot-clear-mm', type=float, default=0.2)
    ap.add_argument('--slot-offset-mm', type=float, default=0.0, help='差し込み口の位置(台座の中心から奥へ+)')
    ap.add_argument('--base', default='ellipse', choices=['ellipse', 'rounded', 'circle'])
    ap.add_argument('--base-w-mm', type=float, default=0)
    ap.add_argument('--base-d-mm', type=float, default=0)
    ap.add_argument('--layout-gap-mm', type=float, default=6)
    ap.add_argument('--no-preview', action='store_true')
    build(ap.parse_args())


if __name__ == '__main__':
    main()
