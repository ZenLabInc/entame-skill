#!/usr/bin/env python3
"""声(wav など)の大きさから、口のタイムシート(コマごとに 閉・中・開)を作り、まばたきを入れて CSV に書く。

  python3 timesheet.py voice.wav --out sheet.csv [--fps 24 --step 3 --seed 1 --tail 0.5]
  python3 timesheet.py voice.wav --check sheet.csv        # 手で直した CSV と声のずれを測るだけ

CSV の列: frame,time,mouth,eye(mouth = closed/mid/open、eye = open/half/closed)。手で直してよい。
- 3 コマ撮り(--step 3):口は 3 フレームごとにしか変わらない(24fps なら 1 秒に 8 枚)。2 コマ撮りは --step 2
- 口の決め方:コマの中でいちばん大きい音量が、声全体の大きいほう(95% 点)の hi 倍より上=開、lo 倍より上=中、下=閉。
  開が 3 コマ以上続いたら、音量の谷のコマを中にする(口が音に合わせて動いて見える)。声の切れ目の最後の 1 コマは中にして閉じる
- まばたき:半(2 フレーム)→ 閉(3 フレーム)→ 半(2 フレーム)。2.4〜4.2 秒おき。台詞の切れ目が近ければそこへ寄せる
- 最後に、声と口のずれを測って書く(声の出だしと口が開くコマの差、声があるのに口が閉じている時間)
要るもの: Python 3、numpy、ffmpeg(声を読むのに使う)
"""
import argparse, csv, random, subprocess, sys
import numpy as np

SR = 16000


def read_audio(path):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True)
    if r.returncode != 0: sys.exit('声を読めません: ' + r.stderr.decode()[:300])
    return np.frombuffer(r.stdout, np.int16).astype(np.float32) / 32768.0


def frame_rms(x, fps):
    hop = SR / fps
    n = int(np.ceil(len(x) / hop))
    return np.array([np.sqrt(np.mean(x[int(i * hop):int((i + 1) * hop)] ** 2) + 1e-12) for i in range(n)])


def mouth_track(rms, step, lo=0.10, hi=0.40):
    ref = np.percentile(rms, 95)
    ks = [rms[k:k + step].max() / ref for k in range(0, len(rms), step)]
    st = ['open' if m > hi else 'mid' if m > lo else 'closed' for m in ks]
    i = 0
    while i < len(st):                                   # 開が続く所は 1 コマおきに中をはさむ
        if st[i] == 'open':
            j = i
            while j < len(st) and st[j] == 'open': j += 1
            if j - i >= 3:                               # 音量の谷(音の切れ目)を中にする。谷が無ければ 1 コマおき
                dips = [k for k in range(i + 1, j - 1) if ks[k] < ks[k - 1] and ks[k] <= ks[k + 1]]
                if j - i >= 4 and not dips: dips = list(range(i + 1, j - 1, 2))
                last = -9
                for k in dips:
                    if k - last >= 2: st[k] = 'mid'; last = k
                k = i                                     # それでも開が 3 コマ続く所は真ん中を中にする
                while k < j:
                    if st[k] == 'open' and k + 2 < j and st[k + 1] == 'open' and st[k + 2] == 'open': st[k + 1] = 'mid'
                    k += 1
            i = j
        else: i += 1
    for i in range(1, len(st) - 1):                      # 開 → 閉 と急に閉じる所は、最後の開を中にする(2 コマ以上開いていたとき)
        if st[i] == 'open' and st[i + 1] == 'closed' and st[i - 1] != 'closed': st[i] = 'mid'
    out = []
    for s in st: out += [s] * step
    return out[:len(rms)]


def blink_track(mouth, fps, seed, first=(0.8, 1.6), every=(2.4, 4.2)):
    n = len(mouth); rnd = random.Random(seed)
    eye = ['open'] * n
    # 台詞の切れ目(口が 0.25 秒以上閉じている所の始まり)
    gaps = [i for i in range(1, n) if mouth[i] == 'closed' and mouth[i - 1] != 'closed'
            and all(m == 'closed' for m in mouth[i:i + int(0.25 * fps)])]
    t = rnd.uniform(*first)
    while t < n / fps - 0.5:
        f = int(t * fps)
        near = [g for g in gaps if abs(g - f) <= 0.5 * fps]
        if near: f = min(near, key=lambda g: abs(g - f)) + 1
        for i, s in enumerate(['half'] * 2 + ['closed'] * 3 + ['half'] * 2):
            if f + i < n: eye[f + i] = s
        t = f / fps + rnd.uniform(*every)
    return eye


def report(x, mouth, fps):
    """声と口のずれを測る。10 ミリ秒ごとの音量で「声がある」を決め、口のコマと比べる"""
    hop = SR // 100
    r = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2) + 1e-12) for i in range(0, len(x) - hop, hop)])
    voiced = r > 0.1 * np.percentile(r, 95)
    onsets = [i for i in range(len(voiced)) if voiced[i] and not voiced[max(0, i - 20):i].any()]
    diffs = []
    for i in onsets:
        # 声の出だしのコマで口がもう開いていれば、その開きの始まり。閉じていれば、そのあと最初に開くコマ。
        # 前の文の終わりの口(0.15 秒より前から開いたままのもの)は拾わない
        t = i * 0.01; f = min(len(mouth) - 1, int(t * fps))
        if mouth[f] != 'closed':
            g = f
            while g > 0 and mouth[g - 1] != 'closed': g -= 1
            if t - g / fps > 0.15:                       # 前から開いたまま:次に閉じて開く所ではなく「ずれなし」と数える
                diffs.append(0.0); continue
            diffs.append(g / fps - t)
        else:
            g = next((j for j in range(f, len(mouth)) if mouth[j] != 'closed'), None)
            diffs.append(g / fps - t if g is not None else float('nan'))
    mo = np.array([mouth[min(len(mouth) - 1, int(i * 0.01 * fps))] != 'closed' for i in range(len(voiced))])
    print('声と口のずれ:')
    for i, d in zip(onsets, diffs): print(f'  声の出だし {i * 0.01:.2f} 秒 → 口が開く {i * 0.01 + d:.3f} 秒(差 {d:+.3f} 秒)')
    worst = max((abs(d) for d in diffs if d == d), default=0)
    print(f'  出だしの差のいちばん大きい値 {worst:.3f} 秒(0.2 秒を超えたら見て分かるずれ)')
    print(f'  声があるのに口が閉じている {np.sum(voiced & ~mo) * 0.01:.2f} 秒 / 声がないのに口が開いている {np.sum(~voiced & mo) * 0.01:.2f} 秒 / 声がある時間 {voiced.sum() * 0.01:.2f} 秒')
    return worst


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('audio'); ap.add_argument('--out', default='sheet.csv')
    ap.add_argument('--fps', type=int, default=24); ap.add_argument('--step', type=int, default=3, help='何コマ撮りか(3=1 秒 8 枚)')
    ap.add_argument('--seed', type=int, default=1, help='まばたきの時刻の種')
    ap.add_argument('--tail', type=float, default=0.0, help='声のあとに足す秒数')
    ap.add_argument('--lo', type=float, default=0.10); ap.add_argument('--hi', type=float, default=0.40)
    ap.add_argument('--no-blink', action='store_true')
    ap.add_argument('--check', help='この CSV と声のずれを測るだけ(CSV は書き換えない)')
    a = ap.parse_args()
    x = read_audio(a.audio)
    if a.check:
        rows = list(csv.DictReader(open(a.check)))
        report(x, [r['mouth'] for r in rows], a.fps); sys.exit(0)
    rms = frame_rms(x, a.fps)
    rms = np.concatenate([rms, np.full(int(a.tail * a.fps), 1e-6)])
    mouth = mouth_track(rms, a.step, a.lo, a.hi)
    eye = ['open'] * len(mouth) if a.no_blink else blink_track(mouth, a.fps, a.seed)
    with open(a.out, 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['frame', 'time', 'mouth', 'eye'])
        for i, (m, e) in enumerate(zip(mouth, eye)): w.writerow([i, f'{i / a.fps:.3f}', m, e])
    nb = sum(1 for i in range(1, len(eye)) if eye[i] == 'closed' and eye[i - 1] != 'closed')
    print(f'{len(mouth)} フレーム {len(mouth) / a.fps:.2f} 秒  開={mouth.count("open")} 中={mouth.count("mid")} 閉={mouth.count("closed")}  まばたき {nb} 回  → {a.out}')
    report(x, mouth, a.fps)
