#!/usr/bin/env python3
"""セル重ね撮影:背景 1 枚+キャラのセル(透過 PNG。1 枚か、連番 PNG のフォルダ)を、タイムシート(JSON)に沿って
カメラを動かしながら重ね、撮影処理(セル処理 → ライティング)をかけて mp4 に書き出す。

  python3 compose.py --bg bg.png --cel chara.png --sheet sheet.json --out cut.mp4 [--audio voice.wav] [--stills 0.5,3,6]
  python3 compose.py --bg bg.png --cel chara.png --sheet sheet.json --out cut.mp4 --preview 0,4,8   # その秒の絵だけ(cut_preview_00.00s.png …)

撮影は 2 段:
  セル処理   … セルの縁を整える・線の黒をやわらげる・色を背景の光に寄せる・光の側の縁を光らせる(リム)・
               光と反対の側を落とす(影のグラデーション)・背景の明るさを縁ににじませる(回り込み)
  ライティング … 背景のぼけ(奥行き)・入射光・明るい所のにじみ(グロー)・全体のうすいにじみ(ディフュージョン)・
               画面の隅を落とす(パラ・周辺減光)・粒子
カメラ:寄り(zoom)とパン(x, y)。背景はセルより少なく動かす(密着マルチ。bg.depth)。
要るもの: Python 3、Pillow、numpy、ffmpeg
"""
import argparse, hashlib, json, subprocess, sys, time
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

DEFAULT = {
    'size': [1920, 1080], 'fps': 24, 'duration': 6.0,
    'bg': {'blur': 5, 'depth': 0.6, 'flip': False},
    'cel': {'x': 0.5, 'bottom': 1.0, 'height': 1.0, 'breath': 0.004, 'breath_period': 3.6},
    'camera': [{'t': 0, 'zoom': 1.0, 'x': 0.5, 'y': 0.5}],
    'camera_ease': 'inout',
    'cel_process': {'choke': 0.5, 'soft': 0.5, 'line': 0.4, 'tint': 0.7, 'dim': 0.2,
                    'rim': 1.0, 'rim_width': 5, 'light_gain': 0.14, 'shade': 0.7, 'shade_color': '#8f7fb0', 'shade_at': [0.5, 0.4], 'shade_width': 0.35, 'auto': True, 'wrap': 0.3},
    'lighting': {'light': 'auto', 'flare': 0.2, 'glow': 0.3, 'diffusion': 0.18, 'para': 0.3, 'vignette': 0.25, 'grain': 0.012},
}
CAM0 = {'zoom': 1.0, 'x': 0.5, 'y': 0.5}


def merge(base, over):
    out = dict(base)
    for k, v in over.items():
        out[k] = merge(base[k], v) if isinstance(v, dict) and isinstance(base.get(k), dict) else v
    return out


def ease(u, kind):
    return u * u * (3 - 2 * u) if kind == 'inout' else u


def camera_at(keys, t, kind):
    keys = sorted(keys, key=lambda k: k['t'])
    full = []
    last = dict(CAM0)
    for k in keys:
        last = {**last, **{n: k[n] for n in CAM0 if n in k}}; full.append({'t': k['t'], **last})
    if t <= full[0]['t']: return full[0]
    for a, b in zip(full, full[1:]):
        if t <= b['t']:
            u = ease((t - a['t']) / max(1e-6, b['t'] - a['t']), kind)
            return {n: a[n] * (1 - u) + b[n] * u for n in CAM0}
    return full[-1]


def view(img, W, H, zoom, cx, cy, s, ox, oy, ys=1.0):
    """世界(画面と同じ大きさの座標)に置いた絵を、カメラ越しに W×H へ写す。s=絵の拡大率、ox,oy=絵の左上の世界座標"""
    sy = s * ys                                               # ys=縦だけの伸び縮み(呼吸)。下の端を止めて上が動く
    oy = oy + img.height * (s - sy)
    a = 1 / (zoom * s); e = 1 / (zoom * sy)
    c = (cx * W - W / 2 / zoom - ox) / s
    f = (cy * H - H / 2 / zoom - oy) / sy
    return img.transform((W, H), Image.AFFINE, (a, 0, c, 0, e, f), resample=Image.BICUBIC)


def blur(arr01, r):
    """0〜1 の配列(H×W か H×W×3)をぼかす"""
    im = Image.fromarray((np.clip(arr01, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255.0


def lum(rgb):
    return rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114


def light_color(bg_small, lx, ly):
    """光の色:光の場所のまわり(大きくぼかした背景)の色あい。芯は白く飛んでいることが多いので、まわりのにじみから取り、彩度を 1.5 倍にする"""
    a = np.asarray(bg_small.filter(ImageFilter.GaussianBlur(bg_small.width / 6))).astype(np.float32) / 255.0
    y = min(a.shape[0] - 1, max(0, int(ly * a.shape[0]))); x = min(a.shape[1] - 1, max(0, int(lx * a.shape[1])))
    c = a[y, x]; g = c.mean()
    c = np.clip(g + (c - g) * 1.5, 0.02, None)
    return c / c.max()


def find_light(bg_small):
    """背景でいちばん明るい所(ぼかしてから探す)と、その色"""
    a = np.asarray(bg_small.filter(ImageFilter.GaussianBlur(bg_small.width / 16))).astype(np.float32) / 255.0
    l = lum(a); y, x = np.unravel_index(np.argmax(l), l.shape)
    lx, ly = (x + 0.5) / bg_small.width, (y + 0.5) / bg_small.height
    return lx, ly, light_color(bg_small, lx, ly)


def prep_cel(path, P, amb):
    """セル処理のうち、セルの絵だけで決まる所(縁・線・色)。セル 1 枚につき 1 回"""
    im = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255.0
    rgb, a = im[..., :3].copy(), im[..., 3].copy()
    if P['choke'] > 0:                      # 縁を少し内側へ削り、抜け残りの色を消す
        a_in = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255.0
        # 縁の色は置き換えない(輪郭の黒い線が消えて、切り抜いた跡に見えるため。v4)
        a = blur(a_in * P['choke'] + a * (1 - P['choke']), 0.6)
    if P['line'] > 0:                       # 線の黒をやわらげる(近くの色の暗い版に寄せる)
        l = lum(rgb)
        near = blur(rgb, 6)
        m = (np.clip((0.3 - l) / 0.2, 0, 1) * P['line'])[..., None]
        rgb = rgb * (1 - m) + (near * 0.45 + rgb * 0.55) * m
    t = P['tint']                           # 色を背景の光に寄せる
    mult = (1 - t) + t * amb / max(1e-6, amb.max())      # amb=背景の平均の色と光の色を半分ずつ混ぜた色
    rgb = rgb * mult * (1 - P['dim'])
    if P['soft'] > 0:                       # セルのくっきりしすぎをほんの少しやわらげる
        pm = blur(rgb * a[..., None], P['soft']); pa = blur(a, P['soft'])
        rgb = pm / np.maximum(pa[..., None], 1e-3); a = pa
    return Image.fromarray((np.dstack([rgb, a]).clip(0, 1) * 255).astype(np.uint8), 'RGBA')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bg', required=True, help='背景の絵(人物なし)')
    ap.add_argument('--cel', required=True, help='キャラのセル。透過 PNG 1 枚か、連番 PNG のフォルダ(1 フレーム 1 枚)')
    ap.add_argument('--sheet', required=True, help='タイムシート(JSON)')
    ap.add_argument('--out', required=True)
    ap.add_argument('--audio', help='声や音(mp4 に入れる)')
    ap.add_argument('--stills', default='', help='静止画を書き出す時刻(秒、カンマ区切り)')
    ap.add_argument('--crf', type=int, default=20, help='mp4 の画質(小さいほどきれいで大きい。18〜23)')
    ap.add_argument('--preview', help='この時刻(秒。カンマ区切りで複数)の絵だけ書き出す(mp4 は作らない)。例: --preview 0,4,8')
    a = ap.parse_args()
    for what, f in (('背景', a.bg), ('セル', a.cel), ('タイムシート', a.sheet)) + ((('声', a.audio),) if a.audio else ()):
        if not Path(f).exists(): sys.exit(f'{what}が見つかりません: {f}')
    S = merge(DEFAULT, json.loads(Path(a.sheet).read_text()))
    W, H = S['size']; fps = S['fps']; n = int(round(S['duration'] * fps))
    P, L = S['cel_process'], S['lighting']
    t0 = time.time()

    bg = Image.open(a.bg).convert('RGB')
    if S['bg'].get('flip'): bg = bg.transpose(Image.FLIP_LEFT_RIGHT)   # 背景を左右反転(絵の影の向きと光の向きを合わせる)
    bs = max(W / bg.width, H / bg.height)                     # 画面いっぱいに敷く
    bg_ox = (W - bg.width * bs) / 2; bg_oy = (H - bg.height * bs) / 2
    small = bg.resize((160, max(1, round(160 * bg.height / bg.width))))
    amb = np.asarray(small).reshape(-1, 3).mean(0).astype(np.float32) / 255.0
    if L['light'] == 'auto': lx, ly, lcol = find_light(small)
    else:
        lx, ly = L['light'][:2]; lcol = light_color(small, lx, ly)
    if 'light_color' in L: lcol = np.array([int(L['light_color'][i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255.0
    amb_mix = 0.5 * amb / max(1e-6, amb.max()) + 0.5 * lcol   # セルの色を寄せる先(背景の平均の色+光の色)
    # 光の場所を世界座標へ(背景の絵の中の割合 → 画面の割合)
    lwx = (bg_ox + lx * bg.width * bs) / W; lwy = (bg_oy + ly * bg.height * bs) / H
    bright = float(lum(np.asarray(small).astype(np.float32) / 255.0).mean())      # 背景の明るさ(0〜1)
    if P.get('auto', True):
        # 昼の明るい背景では、暗くする量・色の寄せ・縁の光・影を弱める(強いままだと、肌や白い服が青灰色に沈み、輪郭に白い線が出る)
        k = float(np.clip((0.62 - bright) / 0.27, 0, 1))
        P = dict(P, dim=P['dim'] * k, tint=P['tint'] * (0.3 + 0.7 * k), rim=P['rim'] * (0.2 + 0.8 * k),
                 wrap=P['wrap'] * (0.3 + 0.7 * k), shade=P['shade'] * (0.4 + 0.6 * k), light_gain=P['light_gain'] * k)
        print(f'背景の明るさ {bright:.2f} → セル処理の強さ {k:.2f} 倍(1=夕方・夜の強さ、0=昼の弱さ。止めるには cel_process.auto を false)')
    bg_wrap = bg.filter(ImageFilter.GaussianBlur(24 / bs))    # 回り込み用(大きくぼかした背景)
    if S['bg']['blur']: bg = bg.filter(ImageFilter.GaussianBlur(S['bg']['blur'] / bs))

    cp = Path(a.cel)
    cels = sorted(cp.glob('*.png')) if cp.is_dir() else [cp]
    if not cels: sys.exit(f'セルが見つかりません: {a.cel}')
    cache = {}

    def cel_at(i):
        p = cels[min(i, len(cels) - 1)]
        key = hashlib.md5(p.read_bytes()).hexdigest()         # 同じ絵のコマは 1 回だけ処理する
        if key not in cache: cache[key] = prep_cel(p, P, amb_mix)
        return cache[key]

    c0 = cel_at(0)
    cs = S['cel']['height'] * H / c0.height
    c_ox = S['cel']['x'] * W - c0.width * cs / 2; c_oy = S['cel']['bottom'] * H - c0.height * cs

    # 絵の端で切れているセル(頭のてっぺんが画像の上端で切れている等)の切り口が、画面の中に写るか(画面の外にある切り口は数えない)
    a0 = np.asarray(c0.getchannel('A')) > 128
    ch, cw = a0.shape
    def seen(rows_or_cols, along_x):
        idx = np.flatnonzero(rows_or_cols)
        if len(idx) < 3: return False
        pos = (c_ox + idx * cs) if along_x else (c_oy + idx * cs)
        return bool(((pos > 2) & (pos < (W if along_x else H) - 2)).sum() >= 3)
    cuts = (('上', seen(a0[:3].any(0), True) and 1 < c_oy < H - 1),
            ('左', seen(a0[:, :3].any(1), False) and 1 < c_ox < W - 1),
            ('右', seen(a0[:, -3:].any(1), False) and 1 < c_ox + cw * cs < W - 1))
    for name, hit in cuts:
        if hit:
            print(f'注意: セルの絵が{name}の端で切れていて、その切り口が画面の中に写ります(まっすぐな切り口が見える)。'
                  f'cel の height を大きくするか bottom・x を動かして、切れた端を画面の外へ出してください')

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    vig = 1 - L['vignette'] * np.clip((((xx / W - 0.5) ** 2 + (yy / H - 0.5) ** 2) ** 0.5 - 0.35) / 0.4, 0, 1)
    q = 4; qy, qx = np.mgrid[0:H // q, 0:W // q].astype(np.float32); qx = (qx + 0.5) * q; qy = (qy + 0.5) * q
    diag = (W * W + H * H) ** 0.5
    shade_col = np.array([int(P['shade_color'][i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255.0

    def up(arr):                                               # 1/4 の大きさで作った絵を画面の大きさへ
        im = Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)
        return np.asarray(im).astype(np.float32) / 255.0

    def frame(i):
        t = i / fps
        cam = camera_at(S['camera'], t, S['camera_ease'])
        z, cx, cy = cam['zoom'], cam['x'], cam['y']
        d = S['bg']['depth']
        zb = 1 + (z - 1) * d                                   # 背景はセルより少なく動く(奥にあるように見える)
        hb = 0.5 / zb
        cxb = min(max(0.5 + (cx - 0.5) * d, hb), 1 - hb); cyb = min(max(0.5 + (cy - 0.5) * d, hb), 1 - hb)
        B = np.asarray(view(bg, W, H, zb, cxb, cyb, bs, bg_ox, bg_oy)).astype(np.float32) / 255.0
        # 呼吸:セルを縦にほんの少し伸び縮みさせる(下の端は動かない。止め絵に見えないための小さな動き)
        br = 1 + S['cel']['breath'] * np.sin(2 * np.pi * t / max(0.5, S['cel']['breath_period']))
        C = np.asarray(view(cel_at(i), W, H, z, cx, cy, cs, c_ox, c_oy, br)).astype(np.float32) / 255.0
        crgb, ca = C[..., :3], C[..., 3]
        # 光の場所(画面の画素)
        sx = ((lwx - cxb) * zb + 0.5) * W; sy = ((lwy - cyb) * zb + 0.5) * H
        dist = np.sqrt((xx - sx) ** 2 + (yy - sy) ** 2)
        # --- セル処理(光との関係で決まる所) ---
        csx = ((c_ox + c0.width * cs / 2) / W - cx) * z * W + W / 2          # セルの中心(画面の画素)
        csy = ((c_oy + c0.height * cs * 0.4) / H - cy) * z * H + H / 2
        vx, vy = sx - csx, sy - csy
        nrm = max(1e-6, (vx * vx + vy * vy) ** 0.5)
        if P['shade'] > 0:                                     # 光と反対の側に影の色を乗せる(顔にも光の側と影の側の差が出る)
            # 影の境目は shade_at(セルの絵の中の割合。顔の中心に合わせると、顔に光の側と影の側ができる)を通る
            fx, fy = P['shade_at']
            px = ((c_ox + c0.width * cs * fx) / W - cx) * z * W + W / 2
            py = ((c_oy + c0.height * cs * fy) / H - cy) * z * H + H / 2
            R = max(1.0, c0.width * cs * z * P['shade_width'])
            proj = ((xx - px) * vx + (yy - py) * vy) / nrm / R         # 光の側が +、反対の側が -
            t = np.clip(0.5 - proj, 0, 1); t = t * t * (3 - 2 * t)
            crgb = crgb * (1 - (P['shade'] * t)[..., None] * (1 - shade_col))
            if P['light_gain'] > 0:                            # 光の側には、光の色をうすく足す(照り返し)
                crgb = 1 - (1 - crgb) * (1 - ((1 - t) * P['light_gain'])[..., None] * lcol)
        if P['rim'] > 0:                                       # 光の側の縁を光らせる
            w = P['rim_width'] * z
            sh = np.asarray(Image.fromarray((ca * 255).astype(np.uint8)).transform(
                (W, H), Image.AFFINE, (1, 0, vx / nrm * w, 0, 1, vy / nrm * w), resample=Image.BILINEAR)).astype(np.float32) / 255.0
            # 光の側に人物がたくさんある所(髪の束のすき間・光と反対の側の縁)には付けない。外側の輪郭だけ光らせる
            far = np.asarray(Image.fromarray((ca * 255).astype(np.uint8)).resize((W // q, H // q), Image.BILINEAR).transform(
                (W // q, H // q), Image.AFFINE, (1, 0, vx / nrm * 16 * z, 0, 1, vy / nrm * 16 * z), resample=Image.BILINEAR)
                .filter(ImageFilter.GaussianBlur(5)).resize((W, H), Image.BILINEAR)).astype(np.float32) / 255.0
            lit = np.clip(1 - far * 1.6, 0, 1) ** 2
            # 画面の端:光の側へずらして見た先が画面の外だと「外は透明」と数えてしまい、画面の縁に沿って光の線が出る。そこには付けない
            dx_, dy_ = vx / nrm * w, vy / nrm * w
            ins = np.ones((H, W), np.float32)
            if dx_ > 0: ins[:, W - int(np.ceil(dx_)) - 1:] = 0
            if dx_ < 0: ins[:, :int(np.ceil(-dx_)) + 1] = 0
            if dy_ > 0: ins[H - int(np.ceil(dy_)) - 1:, :] = 0
            if dy_ < 0: ins[:int(np.ceil(-dy_)) + 1, :] = 0
            lit = lit * ins
            # 輪郭の黒い線の上には乗せない(線の内側の色の所だけ光らせる)
            rim = blur(np.clip(ca - sh, 0, 1), 0.8) * ca * P['rim'] * lit
            # 暗い髪・黒い服の縁でも見えるように、光の色をそのまま足す(明るい所は飛ばないようスクリーンと半々)
            add = rim[..., None] * lcol
            crgb = 0.5 * np.clip(crgb + add * 0.8, 0, 1) + 0.5 * (1 - (1 - crgb) * (1 - add))
        if P['wrap'] > 0:                                      # 背景の明るさを縁ににじませる(回り込み)
            Bw = np.asarray(view(bg_wrap, W, H, zb, cxb, cyb, bs, bg_ox, bg_oy)).astype(np.float32) / 255.0
            edge = np.clip(1 - blur(ca, 14 * z), 0, 1) * ca
            if P['rim'] <= 0:
                lit = 1.0
            Bl = Bw * 0.3 + lum(Bw)[..., None] * lcol * 0.7      # にじませる色は光の色に寄せる(背景の紫や灰色がそのまま乗ると、切り抜きのにじみに見える)
            crgb = 1 - (1 - crgb) * (1 - Bl * (edge * P['wrap'] * lit)[..., None])   # 光の側だけ(反対の側に付くと白い縁取りに見える)
        f = B * (1 - ca[..., None]) + crgb * ca[..., None]
        # --- ライティング ---
        if L['flare'] > 0:                                     # 入射光
            dq = np.sqrt((qx - sx) ** 2 + (qy - sy) ** 2) / diag
            fl = np.clip(1 - dq / 0.75, 0, 1) ** 2.2 * L['flare']
            f = 1 - (1 - f) * (1 - up(fl[..., None] * lcol))
        if L['para'] > 0:                                      # 光と反対の隅を落とす(パラ)
            dq = np.sqrt((qx - sx) ** 2 + (qy - sy) ** 2) / diag
            f = f * (1 - L['para'] * up(np.clip((dq - 0.45) / 0.6, 0, 1)))[..., None]
        if L['glow'] > 0:                                      # 明るい所をにじませる
            sm = Image.fromarray((np.clip((f - 0.6) / 0.4, 0, 1) * 255).astype(np.uint8)).resize((W // q, H // q), Image.BILINEAR)
            g = np.asarray(sm.filter(ImageFilter.GaussianBlur(10)).resize((W, H), Image.BILINEAR)).astype(np.float32) / 255.0
            f = 1 - (1 - f) * (1 - L['glow'] * g)
        if L['diffusion'] > 0:                                 # 全体をうすくにじませる(ディフュージョン)
            sm = Image.fromarray((np.clip(f, 0, 1) * 255).astype(np.uint8)).resize((W // q, H // q), Image.BILINEAR)
            g = np.asarray(sm.filter(ImageFilter.GaussianBlur(5)).resize((W, H), Image.BILINEAR)).astype(np.float32) / 255.0
            f = f * (1 - L['diffusion']) + (1 - (1 - f) * (1 - g * 0.6)) * L['diffusion']
        f = f * vig[..., None]
        if L['grain'] > 0:
            f = f + np.random.default_rng(1000 + i).normal(0, L['grain'], (H, W, 1)).astype(np.float32)
        return (f.clip(0, 1) * 255).astype(np.uint8)

    out = Path(a.out)
    if a.preview is not None:
        for ts in [float(x) for x in str(a.preview).split(',') if x.strip() != '']:
            p = out.with_name(f'{out.stem}_preview_{ts:05.2f}s.png')
            Image.fromarray(frame(min(n - 1, int(round(ts * fps))))).save(p)
            print(p)
        print(f'光の場所(背景の中の割合)x={lx:.2f} y={ly:.2f}  {time.time() - t0:.0f} 秒かかった'); return
    stills = [float(x) for x in a.stills.split(',') if x]
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-']
    if a.audio: cmd += ['-i', a.audio, '-c:a', 'aac', '-b:a', '192k']
    cmd += ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', str(a.crf), '-movflags', '+faststart', '-t', f'{n / fps:.3f}', str(out)]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        b = frame(i)
        ff.stdin.write(b.tobytes())
        for st in stills:
            if int(round(st * fps)) == i:
                Image.fromarray(b).save(out.with_name(f'still_{st:05.2f}s.png'))
    ff.stdin.close()
    if ff.wait() != 0: sys.exit('ffmpeg が失敗しました')
    mb = out.stat().st_size / 1e6
    print(f'{out}  {mb:.1f}MB  {W}x{H} {fps}fps {n} コマ {n / fps:.2f} 秒  光の場所 x={lx:.2f} y={ly:.2f}  {time.time() - t0:.0f} 秒かかった')


if __name__ == '__main__':
    main()
