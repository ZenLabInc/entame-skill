"""1 枚の絵と表情の差分(目・口)を、切らずに全体をなめらかに歪めて動かす(Live2D 風)。
  python3 warp_rig.py rig.json motion.json out.mp4 [--frames-dir DIR] [--stills t1,t2,...]
パーツに切らないので、継ぎ目・穴・埋め跡が原理的に出ない。動きは「顔の丸みの視差・首かしげ・遅れて揺れる髪・呼吸・まばたき(差分の入れ替え)・口パク(差分の入れ替え)」。
"""
import json, sys, os, math, argparse, subprocess, wave
import numpy as np
from PIL import Image, ImageFilter
from multiprocessing import Pool

def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)

def _grow(seed, allow):
    """seed から allow の中だけを広げる(つながっている所を取る)"""
    from PIL import ImageChops
    cur = Image.fromarray((seed & allow).astype(np.uint8) * 255); A = Image.fromarray(allow.astype(np.uint8) * 255)
    for _ in range(4000):
        nxt = ImageChops.multiply(cur.filter(ImageFilter.MaxFilter(3)), A)
        if np.array_equal(np.asarray(nxt), np.asarray(cur)): break
        cur = nxt
    return np.asarray(cur) > 0

def border_alpha(img, lo, hi, protect=None):
    """地の色(縁の色)を抜いてアルファを作る。
    ・縁からつながる地は、半透明の縁ごと抜く
    ・髪と腕のすき間などに閉じこめられた地は、地の色そのもの(a≈0)のかたまりだけを抜き、縁 2 画素だけなじませる
    ・顔のまわり(protect の楕円)の中は抜かない(白目・明るい黒目を守る)"""
    h, w, _ = img.shape
    edge = np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]])
    bg = np.median(edge, 0)
    d = np.sqrt(((img - bg) ** 2).sum(2))
    a = np.clip((d - lo) / (hi - lo), 0, 1)
    soft = a < 1; pure = a <= 0.02
    border = np.zeros((h, w), bool); border[0] = border[-1] = border[:, 0] = border[:, -1] = True
    reach = _grow(border, soft)
    if protect is not None:
        yy, xx = np.mgrid[0:h, 0:w]
        cx, cy, rx, ry = protect
        far = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 > 1
        inner = _grow(pure & far, pure)
        big = np.asarray(Image.fromarray(inner.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0
        reach = reach | (big & soft)
    alpha = np.where(reach, a ** 1.6, 1.0).astype(np.float32)
    return alpha, bg

def unmix(img, alpha, bg):
    """半透明の縁を、内側(不透明な所)の色で塗る。地の色のふち・白いふちが出ないように。縁の主線は暗いので、近くの暗い色を取る"""
    inner = np.where(alpha[..., None] >= 0.9, img, 255.0)
    dark = np.stack([np.asarray(Image.fromarray(inner[..., c].astype(np.uint8)).filter(ImageFilter.MinFilter(3))) for c in range(3)], 2).astype(np.float32)
    return np.where(alpha[..., None] < 0.9, dark, img).astype(np.float32)

def diff_mask(base, var, thr=18, grow=5, blur=3):
    d = np.abs(var - base).max(2) > thr
    m = Image.fromarray(d.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(grow)).filter(ImageFilter.GaussianBlur(blur))
    return (np.asarray(m).astype(np.float32) / 255)[..., None]

def sample(img, sx, sy):
    h, w = img.shape[:2]
    sx = np.clip(sx, 0, w - 1.001); sy = np.clip(sy, 0, h - 1.001)
    x0 = sx.astype(np.int32); y0 = sy.astype(np.int32); fx = (sx - x0)[..., None]; fy = (sy - y0)[..., None]
    a = img[y0, x0]; b = img[y0, x0 + 1]; c = img[y0 + 1, x0]; d = img[y0 + 1, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def interp_keys(keys, t):
    """keys: [[t, v], ...] を ease-in-out でつなぐ"""
    if t <= keys[0][0]: return keys[0][1]
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t <= t1:
            u = (t - t0) / max(t1 - t0, 1e-6); u = u * u * (3 - 2 * u); return v0 + (v1 - v0) * u
    return keys[-1][1]

def spring(drive, fps, freq, damp):
    """drive(時系列)に遅れてついていくばね。揺れ戻りが出る"""
    x = v = 0.0; out = []; w = 2 * math.pi * freq; dt = 1 / fps
    for d in drive:
        a = w * w * (d - x) - 2 * damp * w * v
        v += a * dt; x += v * dt; out.append(x)
    return np.array(out)

def wav_env(path, fps, n):
    with wave.open(path) as f:
        sr = f.getframerate(); ch = f.getnchannels(); raw = f.readframes(f.getnframes()); sw = f.getsampwidth()
    a = np.frombuffer(raw, dtype={2: np.int16, 4: np.int32}[sw]).astype(np.float32)
    a = a.reshape(-1, ch).mean(1); a /= (np.abs(a).max() + 1e-6)
    hop = sr / fps; env = np.array([np.sqrt((a[int(i * hop):int((i + 1) * hop)] ** 2).mean() + 1e-12) if int(i * hop) < len(a) else 0 for i in range(n)])
    return env / (env.max() + 1e-6)

G = {}

def setup(rig, motion):
    base = load(rig['base'])
    h, w, _ = base.shape
    hd0 = rig['head']; fc0 = hd0.get('face', [hd0['cx'], hd0['cy'], hd0['rx'], hd0['ry']])
    alpha, bgc = border_alpha(base, *rig.get('key', [28, 70]), protect=(fc0[0], fc0[1], fc0[2] * 1.3, fc0[3] * 1.4))
    base = unmix(base, alpha, bgc)
    G.update(rig=rig, motion=motion, base=base, alpha=alpha, h=h, w=w, bgc=bgc)
    G['var'] = {}
    for k in ('eye_half', 'eye_closed'):
        if rig.get(k):
            v = load(rig[k]); G['var'][k] = (unmix(v, alpha, bgc), diff_mask(base, unmix(v, alpha, bgc)))
    G['mouths'] = []
    for p in rig.get('mouths') or [rig[k] for k in ('mouth_small', 'mouth_open') if rig.get(k)]:
        v = unmix(load(p), alpha, bgc); G['mouths'].append((v, diff_mask(base, v)))
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    G['xx'], G['yy'] = xx, yy
    hd = rig['head']; cx, cy, rx, ry = hd['cx'], hd['cy'], hd['rx'], hd['ry']
    # 頭の重み:頭の楕円の中は 1、首の付け根(neck_y)に向けて 0
    r = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    whead = 1 - smoothstep(0.85, 1.35, r)
    whead = np.maximum(whead, (1 - smoothstep(cy, hd['neck_y'], yy)) * (np.abs(xx - cx) < rx * 1.6))
    whead = np.asarray(Image.fromarray((whead * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(25))).astype(np.float32) / 255
    G['whead'] = whead
    # 顔の丸み(真ん中ほど大きく動く山)
    fc = hd.get('face', [cx, cy + ry * 0.25, rx * 0.75, ry * 0.7])
    u = (xx - fc[0]) / fc[2]; v = (yy - fc[1]) / fc[3]
    G['bulge'] = np.clip(1 - u * u - v * v, 0, 1) ** 1.2
    # 髪の重み:髪の色で取り、大きくぼかす(なめらかなので裂けない)。頭より下ほど大きく揺れる
    hc = np.array(rig.get('hair_rgb', [40, 40, 70]), np.float32)
    dh = np.sqrt(((base - hc) ** 2).sum(2))
    hm = (dh < rig.get('hair_tol', 60)).astype(np.uint8) * 255
    hm = np.asarray(Image.fromarray(hm).filter(ImageFilter.GaussianBlur(18))).astype(np.float32) / 255
    L = rig.get('hair_len', h - cy)
    depth = np.clip((yy - cy) / L, 0, 1)
    G['whair_mid'] = hm * smoothstep(0.0, 0.5, depth) * (1 - smoothstep(0.5, 1.0, depth) * 0.5)
    G['whair_tip'] = hm * smoothstep(0.35, 1.0, depth)
    # 呼吸:肩より下
    sh = rig.get('shoulder_y', hd['neck_y'] + 40)
    G['wbody'] = smoothstep(sh - 60, sh + 40, yy) * (1 - smoothstep(sh + 150, h, yy) * 0.6) * (1 - whead)
    G['wtorso'] = smoothstep(sh - 80, sh + 200, yy) * (1 - whead)

def frame(i):
    rig, m = G['rig'], G['motion']; fps = m['fps']; t = i / fps
    P = G['params'][i]
    base = G['base'].copy()
    # 表情の差分を入れ替える(切らない。変わった所だけを、ぼかした範囲で重ねる)
    eye = P['eye']
    if eye >= 1.5 and 'eye_closed' in G['var']:
        v, mk = G['var']['eye_closed']; base = base * (1 - mk) + v * mk
    elif eye >= 0.5 and 'eye_half' in G['var']:
        v, mk = G['var']['eye_half']; base = base * (1 - mk) + v * mk
    mo = int(P['mouth'])
    if mo > 0 and G['mouths']:
        v, mk = G['mouths'][min(mo, len(G['mouths'])) - 1]; base = base * (1 - mk) + v * mk
    img = np.concatenate([base, G['alpha'][..., None] * 255], 2)
    hd = rig['head']; cx, cy, rx, ry = hd['cx'], hd['cy'], hd['rx'], hd['ry']
    xx, yy, wh = G['xx'], G['yy'], G['whead']
    yaw, pitch, roll = P['yaw'], P['pitch'], P['roll']
    # 後ろから引く(出力の画素 → 元の画素)。dx は出力での移動量
    k = rig.get('turn', 1.0)
    dx = wh * (yaw * rx * 0.035 * k) + G['bulge'] * yaw * rx * 0.26 * k + G['wtorso'] * yaw * rx * 0.03 * k
    dy = wh * (pitch * ry * 0.025 * k) + G['bulge'] * pitch * ry * 0.10 * k
    # 首かしげ:首の付け根を中心に回す
    ang = math.radians(roll * 7) * wh
    px, py = cx, hd['neck_y']
    rxp, ryp = xx - px, yy - py
    dxr = rxp * (np.cos(ang) - 1) - ryp * np.sin(ang)
    dyr = rxp * np.sin(ang) + ryp * (np.cos(ang) - 1)
    dx = dx + dxr; dy = dy + dyr
    # 髪の遅れ
    dx = dx + G['whair_mid'] * P['hair_mid'] + G['whair_tip'] * P['hair_tip']
    # 呼吸
    # 呼吸:肩が上がり、胸が少しふくらむ(肩の線のあたりがいちばん上下する)
    dy = dy - G['wbody'] * P['breath'] * rig.get('breath_px', 6)
    out = sample(img, xx - dx, yy - dy)
    return out

def build_params(rig, m, n):
    fps = m['fps']; ts = np.arange(n) / fps
    yaw = np.array([interp_keys(m['yaw'], t) for t in ts]); pitch = np.array([interp_keys(m['pitch'], t) for t in ts])
    roll = np.array([interp_keys(m['roll'], t) for t in ts])
    # 髪:頭の横の動き(横向き+かしげ)にばねで遅れてつく。動いた分の逆へ残り、止まると揺れ戻る
    hd = rig['head']
    drive = yaw * hd['rx'] * 0.30 + roll * hd['ry'] * 0.30
    mid = spring(drive, fps, 1.4, 0.35); tip = spring(drive, fps, 0.9, 0.22)
    amp = rig.get('hair_amp', 1.0)
    hair_mid = (mid - drive) * 0.9 * amp + np.sin(ts * 1.3) * 3.0 * amp
    hair_tip = (tip - drive) * 1.8 * amp + np.sin(ts * 1.1 + 1) * 6.0 * amp
    breath = np.sin(ts * 2 * math.pi / m.get('breath_sec', 3.6))
    # まばたき:開→半→閉→閉→半→開(2 コマずつ。アニメの作画と同じ間)
    eye = np.zeros(n)
    has_half = bool(rig.get('eye_half'))
    seq = ([1, 2, 2, 2, 1] if has_half else [2, 2, 2, 2]) if fps >= 24 else [2]
    for bt in m.get('blinks', []):
        s = int(bt * fps)
        for k, e in enumerate(seq):
            if 0 <= s + k < n: eye[s + k] = e
    mouth = np.zeros(n)
    if m.get('voice'):
        env = wav_env(m['voice'], fps, n)
        env = np.convolve(env, np.ones(2) / 2, 'same')
        nm = max(1, len(rig.get('mouths') or [k for k in ('mouth_small', 'mouth_open') if rig.get(k)]))
        th = m.get('mouth_thresholds') or [0.12 + (0.6 - 0.12) * i / max(nm - 1, 1) for i in range(nm)]
        raw = np.zeros(n, int)
        for i, t in enumerate(th): raw[env > t] = i + 1
        # 口の形は最低 hold コマは保つ(アニメの口パクの間。0.1 秒ごとのパクパクを防ぐ)。
        # いちばん大きい口は、声がとくに大きい所だけ
        hold = m.get('mouth_hold', 3)
        i = 0
        while i < n:
            v = raw[i]; raw[i:i + hold] = v; i += hold
        mouth = raw
    return [dict(yaw=yaw[i], pitch=pitch[i], roll=roll[i], hair_mid=hair_mid[i], hair_tip=hair_tip[i], breath=breath[i], eye=eye[i], mouth=mouth[i]) for i in range(n)]

def compose(i):
    m = G['motion']; W, H = m.get('size', [1920, 1080])
    fr = frame(i)
    ch = Image.fromarray(np.clip(fr, 0, 255).astype(np.uint8), 'RGBA')
    sc = m.get('scale', 1.0); cw, chh = int(ch.width * sc), int(ch.height * sc)
    ch = ch.resize((cw, chh), Image.LANCZOS)
    bg = G['bgimg'].copy()
    off = m.get('offset', [0, 0])
    bg.alpha_composite(ch, ((W - cw) // 2 + off[0], off[1]))
    return bg.convert('RGB')

def work(args):
    i, d = args
    compose(i).save(f'{d}/f{i:05d}.png', compress_level=1)

def init(rig, m, n):
    setup(rig, m); G['params'] = build_params(rig, m, n)
    W, H = m.get('size', [1920, 1080])
    if m.get('bg'):
        b = Image.open(m['bg']).convert('RGB')
        s = max(W / b.width, H / b.height); b = b.resize((int(b.width * s) + 1, int(b.height * s) + 1), Image.LANCZOS)
        b = b.crop(((b.width - W) // 2, (b.height - H) // 2, (b.width - W) // 2 + W, (b.height - H) // 2 + H)).filter(ImageFilter.GaussianBlur(m.get('bg_blur', 2.5)))
    else:
        b = Image.new('RGB', (W, H), (235, 235, 240))
    G['bgimg'] = b.convert('RGBA')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('rig'); ap.add_argument('motion'); ap.add_argument('out')
    ap.add_argument('--frames-dir', default=None); ap.add_argument('--stills', default=''); ap.add_argument('-j', type=int, default=8)
    a = ap.parse_args()
    rig = json.load(open(a.rig)); m = json.load(open(a.motion))
    base_dir = os.path.dirname(os.path.abspath(a.rig))
    for k in ('base', 'eye_half', 'eye_closed', 'mouth_small', 'mouth_open'):
        if rig.get(k): rig[k] = os.path.join(base_dir, rig[k])
    if rig.get('mouths'): rig['mouths'] = [os.path.join(base_dir, p) for p in rig['mouths']]
    mdir = os.path.dirname(os.path.abspath(a.motion))
    for k in ('voice', 'bg'):
        if m.get(k): m[k] = os.path.join(mdir, m[k])
    n = int(m['duration'] * m['fps'])
    if a.stills:
        init(rig, m, n)
        os.makedirs(a.out, exist_ok=True)
        for t in a.stills.split(','):
            compose(int(float(t) * m['fps'])).save(f'{a.out}/{t}.jpg', quality=92)
        sys.exit()
    d = a.frames_dir or a.out + '_frames'; os.makedirs(d, exist_ok=True)
    with Pool(a.j, initializer=init, initargs=(rig, m, n)) as p:
        p.map(work, [(i, d) for i in range(n)], chunksize=4)
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(m['fps']), '-i', f'{d}/f%05d.png']
    if m.get('voice'): cmd += ['-i', m['voice'], '-af', 'apad', '-c:a', 'aac', '-b:a', '192k', '-t', str(m['duration'])]   # 声が短くても duration の長さで出す
    cmd += ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', a.out]
    subprocess.run(cmd, check=True)
    if not a.frames_dir:
        import shutil; shutil.rmtree(d)   # 途中のコマは消す(残したいときは --frames-dir)
    print('ok', a.out, n, 'frames')
