#!/usr/bin/env python3
"""歌なしの BGM を「継ぎ目の分からないループ」にして、音量をそろえ、10 分・1 時間などの長さに書き出す。

使い方(どれも、このファイルの場所を付けて呼ぶ):
  python3 bgm_loop.py check  曲.wav                         ただ繰り返したときの継ぎ目を測る(何も作らない)
  python3 bgm_loop.py make   曲.wav -o out/bgm --minutes 10  ループの区間を見つけ、10 分の BGM を書き出す
  python3 bgm_loop.py make   曲.wav -o out/bgm --minutes 60 --format m4a

make が出すもの(-o out/bgm のとき):
  out/bgm_10min.wav        書き出した BGM(--format で wav・flac・mp3・m4a)
  out/bgm_loop.wav         ループ 1 周ぶん(終わりから頭へ、そのまま繰り返せる。配信ソフトのループ再生用)
  out/bgm_seam.wav         継ぎ目の前後 8 秒(耳で確かめる用)
  out/bgm_report.json      BPM・ループの位置・継ぎ目の点検値・最終の音量
  out/bgm_report.txt       同じ内容をやさしい文で

要るもの:ffmpeg と ffprobe、Python 3.9 以上、numpy(pip install numpy)。ほかのライブラリは使わない。
"""
import argparse
import json
import math
import os
import shutil
import subprocess
import sys

try:
    import numpy as np
except ImportError:
    sys.exit("numpy が入っていません。`python3 -m pip install numpy` で入れてください。")

SR = 48000          # 書き出しの標本化周波数
ASR = 22050         # 拍を調べるときの標本化周波数
HOP = 256           # 拍を調べるときのコマの間隔(約 11.6 ミリ秒)
NFFT = 1024


def _js(o):
    """numpy の値を JSON に書けるふつうの値にする。"""
    if isinstance(o, np.bool_):
        return bool(o)
    if isinstance(o, np.integer):
        return int(o)
    if isinstance(o, np.floating):
        return float(o)
    if isinstance(o, np.ndarray):
        return o.tolist()
    raise TypeError(str(type(o)))


def die(msg):
    sys.exit("エラー: " + msg)


def need_tools():
    for t in ("ffmpeg", "ffprobe"):
        if not shutil.which(t):
            die(f"{t} が見つかりません。Mac は `brew install ffmpeg`、Windows は `winget install Gyan.FFmpeg`、"
                "Ubuntu は `sudo apt install ffmpeg` で入れてください。")


# ---------- 読み込み ----------

def decode(path, sr, ch):
    """ffmpeg で読み、float32 の配列にする(ch=2 なら (標本数, 2)、ch=1 なら (標本数,))。"""
    if not os.path.isfile(path):
        die(f"曲のファイルが見つかりません: {path}(いまのフォルダ: {os.getcwd()})")
    r = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", path, "-vn", "-f", "f32le", "-ac", str(ch),
                        "-ar", str(sr), "-"], capture_output=True)
    if r.returncode != 0 or len(r.stdout) < 4 * ch * sr:
        die(f"曲を読めませんでした(1 秒より短いか、音声のファイルではありません): {path}\n"
            + r.stderr.decode("utf-8", "replace")[-400:])
    a = np.frombuffer(r.stdout, dtype=np.float32)
    return a.reshape(-1, ch).copy() if ch > 1 else a.copy()


# ---------- 拍を調べる ----------

def mel_filters(n_mels=40, fmin=30.0, fmax=ASR / 2):
    def hz2mel(f):
        return 2595.0 * np.log10(1.0 + f / 700.0)

    def mel2hz(m):
        return 700.0 * (10.0 ** (m / 2595.0) - 1.0)
    pts = mel2hz(np.linspace(hz2mel(fmin), hz2mel(fmax), n_mels + 2))
    freqs = np.fft.rfftfreq(NFFT, 1.0 / ASR)
    fb = np.zeros((n_mels, len(freqs)), dtype=np.float32)
    for m in range(n_mels):
        lo, ce, hi = pts[m], pts[m + 1], pts[m + 2]
        up = (freqs - lo) / max(ce - lo, 1e-6)
        dn = (hi - freqs) / max(hi - ce, 1e-6)
        fb[m] = np.clip(np.minimum(up, dn), 0, None)
    return fb, pts[1:-1]


def chroma_map():
    freqs = np.fft.rfftfreq(NFFT, 1.0 / ASR)
    cm = np.zeros((12, len(freqs)), dtype=np.float32)
    for k, f in enumerate(freqs):
        if 60.0 <= f <= 2000.0:
            pc = int(round(12 * math.log2(f / 440.0))) % 12
            cm[pc, k] = 1.0
    return cm


def spectra(y):
    """コマごとの、メルの強さ(対数)・クロマ(和音の成分)・音量(dB)。コマ t の中心は t*HOP 標本。"""
    pad = NFFT // 2
    yp = np.concatenate([np.zeros(pad, np.float32), y, np.zeros(pad, np.float32)])
    n = 1 + (len(yp) - NFFT) // HOP
    win = np.hanning(NFFT).astype(np.float32)
    fb, centers = mel_filters()
    cm = chroma_map()
    mel = np.empty((n, fb.shape[0]), np.float32)
    chroma = np.empty((n, 12), np.float32)
    rms = np.empty(n, np.float32)
    step = 2048
    for a in range(0, n, step):
        b = min(n, a + step)
        idx = (np.arange(a, b) * HOP)[:, None] + np.arange(NFFT)[None, :]
        fr = yp[idx]
        rms[a:b] = np.sqrt(np.mean(fr * fr, axis=1) + 1e-12)
        mag = np.abs(np.fft.rfft(fr * win, axis=1)).astype(np.float32)
        p = mag * mag
        mel[a:b] = np.log1p(1000.0 * (p @ fb.T))
        chroma[a:b] = p @ cm.T
    return mel, chroma, 20 * np.log10(rms + 1e-9), centers


def onset_envelope(mel, centers):
    d = np.diff(mel, axis=0, prepend=mel[:1])
    d = np.clip(d, 0, None)
    env = d.sum(axis=1)
    low = d[:, centers < 160.0].sum(axis=1)
    env = env - np.median(env)
    env = np.clip(env, 0, None)
    s = env.std() + 1e-9
    return (env / s).astype(np.float32), low.astype(np.float32)


def estimate_period(env, bpm_hint=None):
    """拍の間隔(コマ数)。自己相関の山から決める。bpm_hint があればその近くだけを見る。"""
    fps = ASR / HOP
    e = env - env.mean()
    n = len(e)
    size = 1 << int(math.ceil(math.log2(2 * n)))
    f = np.fft.rfft(e, size)
    ac = np.fft.irfft(f * np.conj(f))[: n // 2]
    ac = ac / (ac[0] + 1e-9)
    lo_bpm, hi_bpm = (bpm_hint * 0.92, bpm_hint * 1.08) if bpm_hint else (50.0, 180.0)
    lags = np.arange(int(fps * 60 / hi_bpm), int(fps * 60 / lo_bpm) + 1)
    lags = lags[(lags > 2) & (lags < len(ac) // 4)]
    if len(lags) == 0:
        die("曲が短すぎて拍を調べられません(30 秒以上の曲を渡してください)。")
    # 1 拍・2 拍・4 拍の間隔の山を合わせて見る(裏拍に引っぱられにくい)
    score = ac[lags] + 0.5 * ac[np.minimum(lags * 2, len(ac) - 1)] + 0.25 * ac[np.minimum(lags * 4, len(ac) - 1)]
    if not bpm_hint:
        bpm = 60.0 * fps / lags
        score = score * np.exp(-0.5 * (np.log2(bpm / 90.0) / 0.7) ** 2)
    k = int(np.argmax(score))
    lag = float(lags[k])
    if 0 < k < len(lags) - 1:  # 山の頂上を補間する
        a, b, c = score[k - 1], score[k], score[k + 1]
        den = a - 2 * b + c
        if abs(den) > 1e-9:
            lag += 0.5 * (a - c) / den
    return lag, float(ac[int(round(lag))])


def track_beats(env, period, tight=100.0):
    """拍の位置(コマの番号)を、動的計画法で決める(Ellis の方法)。"""
    n = len(env)
    cum = env.astype(np.float64).copy()
    back = np.full(n, -1, dtype=np.int64)
    lo, hi = int(round(period * 2)), int(round(period / 2))
    offs = np.arange(-lo, -hi + 1)
    pen = -tight * (np.log(-offs / period) ** 2)
    for t in range(hi, n):
        a = t + offs
        ok = a >= 0
        if not ok.any():
            continue
        sc = cum[a[ok]] + pen[ok]
        j = int(np.argmax(sc))
        cum[t] = env[t] + sc[j]
        back[t] = a[ok][j]
    t = int(np.argmax(cum[max(0, n - int(period)):])) + max(0, n - int(period))
    beats = []
    while t >= 0:
        beats.append(t)
        t = back[t]
    return np.array(beats[::-1], dtype=np.int64)


def analyze(path, bpm_hint=None):
    y = decode(path, ASR, 1)
    dur = len(y) / ASR
    if dur < 30:
        die(f"曲が短すぎます({dur:.1f} 秒)。30 秒以上の BGM を渡してください。")
    if dur > 1800:
        die(f"曲が長すぎます({dur / 60:.0f} 分)。30 分までの曲を渡してください(ループの元にするのは 1〜5 分の曲がおすすめ)。")
    mel, chroma, rms_db, centers = spectra(y)
    env, low = onset_envelope(mel, centers)
    period, strength = estimate_period(env, bpm_hint)
    beats = track_beats(env, period)
    if len(beats) < 24:
        die("拍が見つかりませんでした。ドラムなど拍のはっきりした BGM を渡してください。")
    # 拍の間隔を、見つけた拍の並びから決め直す(直線を当てる)
    k = np.arange(len(beats))
    slope = np.polyfit(k, beats, 1)[0]
    T = slope * HOP / ASR
    bt = beats * HOP / ASR
    # 拍ごとの特徴(次の拍までの平均)
    nb = len(beats) - 1
    f_mel = np.empty((nb, mel.shape[1]), np.float32)
    f_chr = np.empty((nb, 12), np.float32)
    f_rms = np.empty(nb, np.float32)
    f_low = np.empty(nb, np.float32)
    for i in range(nb):
        a, b = beats[i], max(beats[i + 1], beats[i] + 1)
        f_mel[i] = mel[a:b].mean(axis=0)
        c = chroma[a:b].mean(axis=0)
        f_chr[i] = c / (np.linalg.norm(c) + 1e-9)
        p = 10 ** (rms_db[a:b] / 10)
        f_rms[i] = 10 * np.log10(p.mean() + 1e-12)
        f_low[i] = low[max(0, a - 2):a + 4].max()
    # 小節の頭(4 拍子と仮定):低い音(キック)の立ち上がりと、和音の変わり目が強い位相
    nov = np.zeros(nb, np.float32)
    nov[1:] = 1.0 - np.sum(f_chr[1:] * f_chr[:-1], axis=1)

    def z(v):
        return (v - v.mean()) / (v.std() + 1e-9)
    sc = z(f_low) + z(nov)
    ph = [float(sc[p::4].mean()) for p in range(4)]
    order = np.argsort(ph)[::-1]
    phase = int(order[0])
    conf = float(ph[order[0]] - ph[order[1]])
    return {"path": path, "duration": dur, "bpm": 60.0 / T, "period": T, "beat_strength": strength,
            "beats": bt, "f_mel": f_mel, "f_chr": f_chr, "f_rms": f_rms, "phase": phase, "phase_conf": conf}


# ---------- ループの区間を選ぶ ----------

def beat_distance(an):
    """拍 i と拍 j の鳴り方の遠さ(0 が同じ。1 くらいが「でたらめな 2 か所」)。"""
    m, c, r = an["f_mel"], an["f_chr"], an["f_rms"]
    ms = (m - m.mean(axis=0)) / (m.std(axis=0).mean() + 1e-9)
    g = ms @ ms.T
    sq = np.diag(g)
    d_mel = np.sqrt(np.clip(sq[:, None] + sq[None, :] - 2 * g, 0, None) / m.shape[1])
    d_chr = 1.0 - c @ c.T
    d_rms = np.abs(r[:, None] - r[None, :]) / 6.0
    d = d_mel / (np.median(d_mel) + 1e-9) + d_chr / (np.median(d_chr) + 1e-9) + d_rms
    return d / (np.median(d) + 1e-9)


def candidates(an, min_len, select="best", ctx=8, top=24):
    """ループの候補(始まりの拍 i・終わりの拍 j)を、良い順に返す。"""
    bt, T = an["beats"], an["period"]
    nb = len(an["f_rms"])
    out = []
    if select == "whole":  # 2 版のやり方:最初の小節の頭から最後の小節の頭まで
        firsts = [i for i in range(1, nb) if i % 4 == an["phase"]]
        if not firsts:
            die("小節の頭が見つかりませんでした。")
        i = firsts[0]
        j = i + ((nb - 1 - i) // 4) * 4
        if j <= i:
            die("曲が短すぎてループを作れません。")
        return [{"i": i, "j": j, "beats": j - i, "ctx": None, "score": 0.0}]
    D = beat_distance(an)
    w = np.array([1.0 / (1 + abs(d + 0.5) / 4.0) for d in range(-ctx, ctx)])
    w /= w.sum()
    S = np.zeros((nb, nb), np.float32)
    valid = np.zeros((nb, nb), bool)
    valid[ctx:nb - ctx, ctx:nb - ctx] = True
    for k, d in enumerate(range(-ctx, ctx)):
        sh = np.full((nb, nb), 4.0, np.float32)
        a0, a1 = max(0, -d), min(nb, nb - d)
        sh[a0:a1, a0:a1] = D[a0 + d:a1 + d, a0 + d:a1 + d]
        S += w[k] * sh
    max_beats = max(4, ((nb - 2 * ctx) // 4) * 4)
    for i in range(ctx, nb - ctx):
        for n in range(4, nb - ctx - i, 4):
            j = i + n
            if not valid[i, j]:
                continue
            L = bt[j] - bt[i]
            if L < min_len:
                continue
            if abs(L - n * T) > 0.35 * T:  # 拍の数え間違いがある区間は使わない
                continue
            pen = 0.25 * (1.0 - n / max_beats)                      # 長いループを少し優先(聞き飽きにくい)
            pen += 0.0 if n % 32 == 0 else (0.04 if n % 16 == 0 else 0.10)  # 8 小節・4 小節の倍数を優先
            pen += 0.0 if i % 4 == an["phase"] else 0.06             # 小節の頭を優先
            out.append({"i": i, "j": j, "beats": n, "ctx": float(S[i, j]), "score": float(S[i, j] + pen)})
    out.sort(key=lambda c: c["score"])
    # 似た候補ばかりにならないよう、始まりと終わりの両方が近いものは 1 つにする
    picked = []
    for c in out:
        if all(abs(c["i"] - p["i"]) > 1 or abs(c["j"] - p["j"]) > 1 for p in picked):
            picked.append(c)
        if len(picked) >= top:
            break
    return picked


def envelope_1k(mono):
    """1 ミリ秒ごとの音の大きさ(立ち上がりの位置合わせ用)。"""
    n = len(mono) // 48
    return np.abs(mono[:n * 48]).reshape(n, 48).mean(axis=1)


def fine_lag(env1k, ta, tb, T, max_ms=40):
    """拍 ta と拍 tb の前後で、立ち上がりがいちばん重なるずれ(ミリ秒。tb を何ミリ秒動かすか)。"""
    h = int(T * 500)
    a0, b0 = int(ta * 1000), int(tb * 1000)
    if a0 - h < 0 or b0 - h - max_ms < 0 or b0 + h + max_ms >= len(env1k) or a0 + h >= len(env1k):
        return 0
    A = env1k[a0 - h:a0 + h]
    A = np.diff(A, prepend=A[:1]).clip(0)
    best, best_l = -1.0, 0
    for l in range(-max_ms, max_ms + 1):
        B = env1k[b0 + l - h:b0 + l + h]
        B = np.diff(B, prepend=B[:1]).clip(0)
        c = float(np.dot(A, B) / (np.linalg.norm(A) * np.linalg.norm(B) + 1e-9))
        c -= 0.002 * abs(l)
        if c > best:
            best, best_l = c, l
    return best_l if best > 0.25 else 0


def crossfade(tail, head):
    """等パワーのクロスフェード。2 つの音が似ている(相関がある)ぶんだけ、ふくらみを割り引く。"""
    n = len(tail)
    if n == 0:
        return tail.copy(), 0.0
    th = (np.arange(n, dtype=np.float32) + 0.5) / n * (np.pi / 2)
    a, b = np.cos(th), np.sin(th)
    ta, hb = tail.mean(axis=1), head.mean(axis=1)
    r = float(np.dot(ta, hb) / (np.linalg.norm(ta) * np.linalg.norm(hb) + 1e-9))
    r = min(max(r, 0.0), 1.0)
    norm = 1.0 / np.sqrt(1.0 + 2.0 * r * a * b)
    return (tail * (a * norm)[:, None] + head * (b * norm)[:, None]).astype(np.float32), r


def build_unit(x, s_cut, e_cut, xf):
    """ループ 1 周ぶん。x[s_cut:e_cut-xf] のあとに、終わり xf 標本と頭の手前 xf 標本のクロスフェードを置く。"""
    c, r = crossfade(x[e_cut - xf:e_cut], x[s_cut - xf:s_cut])
    return np.concatenate([x[s_cut:e_cut - xf], c]), r


# ---------- 継ぎ目の点検 ----------

def band_spectrum(seg):
    n = len(seg)
    sp = np.abs(np.fft.rfft(seg * np.hanning(n))) ** 2
    fr = np.fft.rfftfreq(n, 1.0 / SR)
    edges = np.geomspace(50, 16000, 25)
    out = np.empty(24)
    for k in range(24):
        m = (fr >= edges[k]) & (fr < edges[k + 1])
        out[k] = 10 * np.log10(sp[m].mean() + 1e-12) if m.any() else -120.0
    return out


def beat_phase(mono, T):
    """区間の中の拍の位相(秒)。立ち上がりの強さを拍の間隔で重ねて、いちばん強い位置。"""
    hop = 96  # 2 ミリ秒
    n = len(mono) // hop
    e = np.abs(mono[:n * hop]).reshape(n, hop).mean(axis=1)
    e = np.convolve(e, np.ones(5) / 5, mode="same")
    d = np.diff(e, prepend=e[:1]).clip(0)
    per = T * SR / hop
    bins = int(round(per))
    acc = np.zeros(bins)
    idx = (np.arange(n) % per / per * bins).astype(int) % bins
    np.add.at(acc, idx, d)
    acc = np.convolve(np.concatenate([acc[-4:], acc, acc[:4]]), np.ones(9) / 9, mode="same")[4:-4]
    return float(np.argmax(acc)) / bins * T


def measure_at(mono, p, T, zone):
    """位置 p(標本)の継ぎ目の点検値。zone は継ぎ目の加工がかかっている幅(標本。p の手前)。"""
    w = int(4 * T * SR)   # 継ぎ目の前の 1 小節と、後ろの 1 小節を比べる
    d = np.abs(np.diff(mono))
    # 段差:つないだ点(クロスフェードの始まりと終わり。クロスフェードなしなら切った点)の前後 0.5 ミリ秒の
    # いちばん大きい動きを、そのすぐ外側 10 ミリ秒ずつのいちばん大きい動きと比べる。1 倍を超えると「プツッ」になりやすい
    step, ratio = 0.0, 0.0
    for j in ([p] if zone <= 0 else [p - zone, p]):
        a0, a1 = max(0, j - 24), min(len(d), j + 24)
        here = float(d[a0:a1].max()) if a1 > a0 else 0.0
        out = np.concatenate([d[max(0, a0 - 480):a0], d[a1:min(len(d), a1 + 480)]])
        ref = max(float(out.max()) if len(out) else 0.0, 0.002)   # 0.002(-54 dB)より小さい段差は聞こえないので数えない
        if here / ref >= ratio:
            step, ratio = here, here / ref
    before, after = mono[max(0, p - w):p], mono[p:p + w]

    def rms(v):
        return math.sqrt(float(np.mean(v * v)) + 1e-12)
    rms_jump = 20 * math.log10(rms(after) / rms(before))
    spec = float(np.sqrt(np.mean((band_spectrum(after) - band_spectrum(before)) ** 2)))
    h = int(0.05 * SR)

    def rms_track(a, b):
        a, b = max(0, a), min(len(mono), b)
        n = (b - a) // h
        v = mono[a:a + n * h].reshape(n, h)
        return 10 * np.log10(np.mean(v * v, axis=1) + 1e-12)
    near = rms_track(p - SR // 2, p + SR // 2)
    wide = rms_track(p - 4 * SR, p + 4 * SR)
    dip = float(near.min() - np.median(wide))
    span = int(8 * T * SR)
    ph = None
    if p - span >= 0 and p + span <= len(mono):
        # 半拍の間隔で重ねる(裏拍が強い所でも位相が半拍ずれて出ないように)。半拍ちょうどのずれは見えない
        H = T / 2
        a = beat_phase(mono[p - span:p], H)
        b = beat_phase(mono[p:p + span], H)
        # 手前の区間は p-span から、後ろの区間は p から数えた位相。span は 8 拍ちょうどなので、そのまま比べられる
        df = (b - a + H / 2) % H - H / 2
        ph = abs(df) * 1000
    return {"step": step, "step_ratio": ratio, "rms_jump_db": rms_jump, "spec_diff_db": spec,
            "dip_db": dip, "beat_shift_ms": ph}


def judge(seam, refs):
    """継ぎ目の値を、曲の中のふつうの小節の変わり目(refs)と比べて合否を決める。"""
    def pct(key, q, absval=True):
        v = [abs(r[key]) if absval else r[key] for r in refs if r[key] is not None]
        return float(np.percentile(v, q)) if len(v) >= 3 else None
    lim = {}
    p = pct("rms_jump_db", 75)
    lim["rms_jump_db"] = min(3.0, max(1.5, 1.25 * p)) if p is not None else 2.0
    p = pct("spec_diff_db", 75)
    lim["spec_diff_db"] = min(8.0, max(4.0, 1.25 * p)) if p is not None else 6.0
    p = pct("dip_db", 10, absval=False)
    lim["dip_db"] = min(-3.0, p - 3.0) if p is not None else -6.0
    lim["step_ratio"] = 1.0
    lim["beat_shift_ms"] = 35.0
    ok = {
        "step": seam["step_ratio"] <= lim["step_ratio"],
        "rms": abs(seam["rms_jump_db"]) <= lim["rms_jump_db"],
        "spec": seam["spec_diff_db"] <= lim["spec_diff_db"],
        "dip": seam["dip_db"] >= lim["dip_db"],
        "beat": seam["beat_shift_ms"] is None or seam["beat_shift_ms"] <= lim["beat_shift_ms"],
    }
    return ok, lim


def seam_check(unit_mono, T, zone, bar_positions):
    """ループ 1 周ぶん(unit)を 2 回つないだときの継ぎ目を測り、周の中の小節の変わり目と比べる。"""
    w = min(len(unit_mono), int(max(4.5, 8 * T + 0.5) * SR))
    joined = np.concatenate([unit_mono[-w:], unit_mono[:w]])
    seam = measure_at(joined, w, T, zone)
    refs = []
    for p in bar_positions:
        m = int(max(4.0, 4 * T) * SR) + 1
        if p - m >= 0 and p + m <= len(unit_mono):
            refs.append(measure_at(unit_mono, int(p), T, zone))
    ok, lim = judge(seam, refs)
    ref_sum = {}
    for k in ("step_ratio", "rms_jump_db", "spec_diff_db", "dip_db", "beat_shift_ms"):
        v = [abs(r[k]) if k != "dip_db" else r[k] for r in refs if r[k] is not None]
        ref_sum[k] = {"median": float(np.median(v)), "max": float(np.max(v)), "min": float(np.min(v))} if v else None
    return {"seam": seam, "limits": lim, "ok": ok, "pass": all(ok.values()), "ref_count": len(refs),
            "ref_bars": ref_sum}, joined, w


# ---------- 音量 ----------

def _between_samples(n_phase=4, half=16):
    """標本と標本の間の値を求める短いフィルター(窓をかけた sinc)。標本の間を n_phase 等分する。"""
    k = np.arange(-half + 1, half + 1, dtype=np.float64)
    out = []
    for q in range(1, n_phase):
        t = k - q / n_phase
        out.append(np.sinc(t) * (0.5 + 0.5 * np.cos(np.pi * t / half)))
    return out


def true_abs(x):
    """標本ごとに、その標本と次の標本までの間(4 等分)の、いちばん大きい絶対値。標本の間にできる山(true peak)を見るため。"""
    pk = np.abs(x).max(axis=1).astype(np.float32)
    if len(x) < 64:
        return pk
    for h in _between_samples():
        for c in range(x.shape[1]):
            y = np.convolve(x[:, c].astype(np.float64), h[::-1], mode="same")
            np.maximum(pk, np.abs(y).astype(np.float32), out=pk)
    return pk


def limit_peaks(head, unit, ceil):
    """山(標本の間の山も含む)が ceil を超える所だけ、なめらかに音量を下げる。unit は繰り返す前提で、端もつながるように扱う。"""
    blk = 48                       # 1 ミリ秒ごとに見る
    pad = 4800                     # 端の前後 100 ミリ秒をつないで計算する
    info = {"used": False, "max_reduction_db": 0.0, "limited_percent": 0.0}

    def gain_curve(x):
        n = len(x) // blk
        pk = true_abs(x)[:n * blk].reshape(n, blk).max(axis=1) if n else np.zeros(0)
        need = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
        if n == 0 or need.min() >= 1.0:
            return None
        k = 10                     # 山の前後 10 ミリ秒は下げたままにする
        ext = np.concatenate([np.ones(k), need, np.ones(k)])
        held = np.min(np.stack([ext[i:i + n] for i in range(2 * k + 1)]), axis=0)
        sm = 21                    # 20 ミリ秒かけて下げ、20 ミリ秒かけて戻す
        ext = np.concatenate([np.full(sm, held[0]), held, np.full(sm, held[-1])])
        # なめらかにした後も、必要な下げ幅より上がらないようにする
        smooth = np.minimum(np.convolve(ext, np.ones(sm) / sm, mode="same")[sm:-sm], held)
        g = np.interp(np.arange(len(x)), (np.arange(n) + 0.5) * blk, smooth)
        return np.minimum(g, 1.0).astype(np.float32), float(np.mean(smooth < 0.999))

    cyc = np.concatenate([unit[-pad:], unit, unit[:pad]])
    r = gain_curve(cyc)
    unit2 = unit
    if r is not None:
        g = r[0][pad:pad + len(unit)]
        unit2 = (unit * g[:, None]).astype(np.float32)
        info = {"used": True, "max_reduction_db": round(float(-20 * np.log10(g.min())), 2),
                "limited_percent": round(100 * float(np.mean(g < 0.999)), 2)}
    head2 = head
    if len(head):
        hx = np.concatenate([head, unit[:pad]])
        r = gain_curve(hx)
        if r is not None:
            g = r[0][:len(head)]
            head2 = (head * g[:, None]).astype(np.float32)
            info["used"] = True
            info["max_reduction_db"] = max(info["max_reduction_db"], round(float(-20 * np.log10(g.min())), 2))
    return head2.astype(np.float32), unit2.astype(np.float32), info


def ebur128_of_stream(chunks):
    """float32 ステレオの流れの、音量(LUFS)と山(dBTP)を測る。"""
    p = subprocess.Popen(["ffmpeg", "-hide_banner", "-nostats", "-nostdin", "-f", "f32le", "-ac", "2", "-ar", str(SR),
                          "-i", "-", "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"],
                         stdin=subprocess.PIPE, stderr=subprocess.PIPE, stdout=subprocess.DEVNULL)
    import threading
    buf = []
    th = threading.Thread(target=lambda: buf.append(p.stderr.read()))
    th.start()
    try:
        for c in chunks:
            p.stdin.write(np.ascontiguousarray(c, dtype=np.float32).tobytes())
        p.stdin.close()
    except BrokenPipeError:
        pass
    p.wait()
    th.join()
    return parse_ebur128(buf[0].decode("utf-8", "replace"))


def ebur128_of_file(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-nostdin", "-i", path, "-vn", "-af",
                        "ebur128=peak=true:framelog=quiet", "-f", "null", "-"], capture_output=True)
    return parse_ebur128(r.stderr.decode("utf-8", "replace"))


def peak_spots(path, limit_db, max_spots):
    """書き出したファイルを読み直し、山(標本の間の山も含む)が limit_db を超える所を探す。
    返すのは [(位置の標本, 超えた dB)]。0.1 秒以内の山は 1 か所にまとめる。max_spots を超えたら数えるのをやめる。"""
    lim = 10 ** (limit_db / 20)
    screen = lim * 0.7             # 標本の値がここまで来ていない所は、標本の間でも上限を超えない
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-nostdin", "-i", path, "-vn", "-f", "f32le", "-ac", "2",
                          "-ar", str(SR), "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    spots, base, keep = [], 0, np.zeros((0, 2), dtype=np.float32)
    n_chunk, edge = SR * 10, 64
    while len(spots) <= max_spots:
        raw = p.stdout.read(n_chunk * 8)
        if not raw:
            break
        x = np.concatenate([keep, np.frombuffer(raw[:len(raw) // 8 * 8], dtype=np.float32).reshape(-1, 2)])
        hot = np.where(np.abs(x).max(axis=1) > screen)[0]
        if len(hot):
            for grp in np.split(hot, np.where(np.diff(hot) > edge)[0] + 1):
                i0, i1 = max(0, grp[0] - edge), min(len(x), grp[-1] + edge)
                t = true_abs(x[i0:i1])
                k = int(np.argmax(t))
                if t[k] > lim:
                    pos, ov = base - len(keep) + i0 + k, 20 * math.log10(float(t[k]) / lim)
                    if spots and pos - spots[-1][0] < SR // 10:
                        if ov > spots[-1][1]:
                            spots[-1] = (pos, ov)
                    else:
                        spots.append((pos, ov))
        base += len(x) - len(keep)
        keep = x[-edge:]
    p.stdout.close()
    p.wait()
    return spots


def parse_ebur128(text):
    i = text.rfind("Summary:")
    if i < 0:
        die("音量を測れませんでした(ffmpeg の ebur128 が動きません)。\n" + text[-400:])
    s = text[i:]

    def grab(label):
        k = s.find(label)
        return float(s[k + len(label):].split()[0]) if k >= 0 else None
    return {"lufs": grab("I:"), "lra": grab("LRA:"), "true_peak": grab("Peak:")}


# ---------- 書き出し ----------

DUCK_HOLD = int(0.05 * SR)   # 一点だけ下げるとき、前後 50 ミリ秒は下げたままにする
DUCK_RAMP = int(0.02 * SR)   # その外側 20 ミリ秒ずつで、なめらかに下げて戻す


def stream(head, unit, total, fade, gain=1.0, ducks=()):
    """head のあと unit を繰り返し、total 標本で終える。最後の fade 標本はフェードアウト。
    ducks は (位置の標本, 倍率) の並び。その位置の前後だけ、音量をなめらかに下げる。"""
    pos = 0
    fade = min(fade, total)

    def shaped(c):
        nonlocal pos
        c = c[: total - pos]
        a, b = pos, pos + len(c)
        if gain != 1.0 or b > total - fade:
            c = c * gain
            if b > total - fade:
                k = np.arange(a, b, dtype=np.float64)
                g = np.clip((total - k) / max(fade, 1), 0, 1)
                g = np.sin(g * np.pi / 2) ** 2
                c = c * g[:, None]
        for center, dg in ducks:
            lo, hi = max(a, center - DUCK_HOLD - DUCK_RAMP), min(b, center + DUCK_HOLD + DUCK_RAMP + 1)
            if hi <= lo:
                continue
            d = np.abs(np.arange(lo, hi, dtype=np.float64) - center)
            w = 0.5 + 0.5 * np.cos(np.pi * np.clip((d - DUCK_HOLD) / DUCK_RAMP, 0, 1))
            c = np.array(c, dtype=np.float32)
            c[lo - a:hi - a] *= (1.0 - (1.0 - dg) * w).astype(np.float32)[:, None]
        pos = b
        return c.astype(np.float32)
    if len(head):
        yield shaped(head)
    while pos < total:
        yield shaped(unit)


CODECS = {"wav": ["-c:a", "pcm_s16le"], "flac": ["-c:a", "flac"], "mp3": ["-c:a", "libmp3lame", "-b:a", "192k"],
          "m4a": ["-c:a", "aac", "-b:a", "256k"]}
# m4a を 256k にしている理由:ffmpeg の aac は、音の詰まった曲を 192k にすると山が 2.5〜4.4 dB も上がり、
# しかも音量を 0.2 dB 変えただけで上がり方が変わった(2026-12-19 に 1 時間の書き出しで測った)。256k では 0.7〜1.3 dB
# (まれに 1 か所だけ 2 dB を超える。そのときは下の書き直しで、そこだけ下げる)。mp3(192k)は 0.7 dB まで。このぶんを前もって見込み、圧縮する前の音の山を「上限 − この値」に収める
LOSSY_MARGIN_DB = {"mp3": 1.0, "m4a": 1.5}
MAX_LIMIT_DB = 5.0     # 山を抑える量の上限。これより深く下げない(足りないぶんは、全体の音量を下げる)
LUFS_TOL = 0.5         # 音量は、目標から ±0.5 LU 以内なら合格
MAX_ENCODES = 4        # mp3・m4a を書き出す回数の上限(山が上限を超えたら、そこだけ、または全体を少し下げて書き直す)


def write_stream(chunks, path):
    fmt = path.rsplit(".", 1)[-1].lower()
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-"] \
        + CODECS[fmt] + [path]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        for c in chunks:
            p.stdin.write(np.ascontiguousarray(c, dtype=np.float32).tobytes())
        p.stdin.close()
    except BrokenPipeError:
        pass
    err = p.stderr.read().decode("utf-8", "replace")
    if p.wait() != 0:
        die(f"書き出しに失敗しました: {path}\n{err[-400:]}")


def fmt_time(sec):
    m, s = divmod(sec, 60)
    return f"{int(m)}:{s:05.2f}"


# ---------- コマンド ----------

def naive_report(path, bpm_hint):
    """ただ繰り返したとき(曲の終わり → 曲の頭)の継ぎ目を測る。"""
    an = analyze(path, bpm_hint)
    x = decode(path, SR, 2)
    mono = x.mean(axis=1)
    T = an["period"]
    bars = [int(an["beats"][i] * SR) for i in range(len(an["beats"])) if i % 4 == an["phase"]]
    chk, joined, w = seam_check(mono, T, 0, bars)
    L = len(mono) / SR
    nbeats = L / T
    off_bar = abs(nbeats / 4 - round(nbeats / 4)) * 4 * T * 1000
    chk["length_off_bar_ms"] = off_bar
    return an, x, chk, joined, w


def cmd_check(a):
    need_tools()
    an, x, chk, joined, w = naive_report(a.input, a.bpm)
    s = chk["seam"]
    rep = {"input": a.input, "mode": "ただ繰り返す(加工なし)", "duration_sec": round(an["duration"], 3),
           "bpm": round(an["bpm"], 2), "seam": s, "limits": chk["limits"], "ok": chk["ok"], "pass": chk["pass"],
           "ref_bars": chk["ref_bars"], "length_off_bar_ms": round(chk["length_off_bar_ms"], 1)}
    if a.out:
        os.makedirs(os.path.dirname(os.path.abspath(a.out)) or ".", exist_ok=True)
        seg = np.concatenate([x[-4 * SR:], x[:4 * SR]])
        write_stream([seg], a.out + "_seam.wav")
        with open(a.out + "_report.json", "w", encoding="utf-8") as f:
            json.dump(rep, f, ensure_ascii=False, indent=1, default=_js)
    print(json.dumps(rep, ensure_ascii=False, indent=1, default=_js))
    print(plain_seam("ただ繰り返したときの継ぎ目(曲の終わり → 曲の頭)", s, chk), file=sys.stderr)


def plain_seam(title, s, chk):
    lim, ok = chk["limits"], chk["ok"]

    def mark(k):
        return "○" if ok[k] else "×"
    lines = [title,
             f"  {mark('step')} 波形の段差: {s['step']:.4f}(すぐ隣の音の動きの {s['step_ratio']:.2f} 倍。1.00 倍以下なら「プツッ」にならない)",
             f"  {mark('rms')} 音量の差: {s['rms_jump_db']:+.1f} dB(曲の中の小節の変わり目から決めた目安 ±{lim['rms_jump_db']:.1f} dB)",
             f"  {mark('spec')} 音色の差: {s['spec_diff_db']:.1f} dB(目安 {lim['spec_diff_db']:.1f} dB 以下)",
             f"  {mark('dip')} 音の途切れ: {s['dip_db']:+.1f} dB(目安 {lim['dip_db']:.1f} dB より上)"]
    if s["beat_shift_ms"] is not None:
        lines.append(f"  {mark('beat')} 拍のずれ: {s['beat_shift_ms']:.0f} ミリ秒(目安 {lim['beat_shift_ms']:.0f} ミリ秒以下)")
    lines.append("  → " + ("合格(数字の上では継ぎ目は目立たない)" if chk["pass"] else "不合格(継ぎ目が分かる)"))
    return "\n".join(lines)


def cmd_make(a):
    need_tools()
    fmt = a.format.lower()
    if fmt not in CODECS:
        die("--format は wav・flac・mp3・m4a のどれかにしてください。")
    minutes = a.minutes
    if minutes <= 0 or minutes > 600:
        die("--minutes は 0 より大きく 600 以下にしてください。")
    an = analyze(a.input, a.bpm)
    T = an["period"]
    x = decode(a.input, SR, 2)
    mono = x.mean(axis=1)
    env1k = envelope_1k(mono)
    xf = int(a.xfade_ms / 1000 * SR)
    pre = int(0.030 * SR)   # 拍の立ち上がりの 30 ミリ秒手前でつなぐ
    min_len = a.min_loop if a.min_loop else max(16 * T, min(60.0, 0.3 * an["duration"]))
    cands = candidates(an, min_len, a.select)
    if not cands:
        cands = candidates(an, 8 * T, a.select)
    if not cands:
        die("ループにできる区間が見つかりませんでした。もっと長い曲(1 分半以上)か、同じ調子が続く曲を渡してください。")
    bt = an["beats"]
    results = []
    for c in cands:
        ts, te = bt[c["i"]], bt[c["j"]]
        lag = fine_lag(env1k, ts, te, T) if a.select == "best" else 0
        s_cut = int(ts * SR) - pre
        e_cut = int((te + lag / 1000.0) * SR) - pre
        if s_cut - xf < 0 or e_cut > len(x) or e_cut - s_cut < 4 * SR:
            continue
        unit, r = build_unit(x, s_cut, e_cut, xf)
        um = unit.mean(axis=1)
        bar = 4 * T * SR
        bars = [k * bar for k in range(1, int(len(um) / bar))]
        chk, joined, w = seam_check(um, T, xf, bars)
        s, lim = chk["seam"], chk["limits"]
        # 目安に対してどれだけ余裕があるか(1 が目安ちょうど)。余裕のある候補を優先する
        ratios = [abs(s["rms_jump_db"]) / lim["rms_jump_db"], s["spec_diff_db"] / lim["spec_diff_db"], s["step_ratio"],
                  s["dip_db"] / lim["dip_db"] if s["dip_db"] < 0 else 0.0]
        if s["beat_shift_ms"] is not None:
            ratios.append(s["beat_shift_ms"] / lim["beat_shift_ms"])
        worst = max(ratios)
        tier = 0 if (chk["pass"] and worst <= 0.8) else (1 if chk["pass"] else 2)
        results.append({"c": c, "s_cut": s_cut, "e_cut": e_cut, "lag_ms": lag, "corr": r, "chk": chk, "tier": tier,
                        "final": c["score"] + 0.5 * worst + 0.15 * sum(ratios) / len(ratios)})
    if not results:
        die("ループにできる区間が見つかりませんでした(曲の頭と終わりに余白が足りません)。")
    results.sort(key=lambda r: (r["tier"], r["final"]))
    best = results[0]
    c, s_cut, e_cut, chk = best["c"], best["s_cut"], best["e_cut"], best["chk"]
    unit, r = build_unit(x, s_cut, e_cut, xf)

    # 頭:曲の頭からループの始まりまで(--start loop ならループの始まりから)
    head = x[:s_cut].copy() if a.start == "intro" else x[s_cut:s_cut].copy()
    if len(head):
        fi = min(len(head), int(0.02 * SR))
        head[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)[:, None]
    total = int(minutes * 60 * SR)
    fade = int(a.fade * SR)

    # 音量:まず測り、同じ倍率を全体にかける(曲の中の強弱は変えない)。山が上限を超えるときだけ、山を抑える
    out_base = a.out
    os.makedirs(os.path.dirname(os.path.abspath(out_base)) or ".", exist_ok=True)
    out_main = f"{out_base}_{minutes:g}min.{fmt}"
    m1 = ebur128_of_stream(stream(head, unit, total, fade))
    if m1["lufs"] is None or m1["lufs"] < -60:
        die("曲の音がほとんど入っていません(無音に近い)。")
    lossy = fmt in LOSSY_MARGIN_DB
    pre_peak = a.peak - LOSSY_MARGIN_DB.get(fmt, 0.0)   # 圧縮する前の音の、山の上限(dBTP)
    ceil_db = pre_peak - 0.15       # 山の上限(標本の間の山も見て抑える。測り方の違いのぶん、0.15 dB の余裕を持つ)
    raw_peak_db = 20 * math.log10(max(float(true_abs(unit).max()), float(true_abs(head).max()) if len(head) else 0.0, 1e-9))
    gain_db = a.lufs - m1["lufs"]
    lim_info = {"used": False, "max_reduction_db": 0.0, "limited_percent": 0.0}
    capped = False                  # 山を抑える量が上限に当たり、全体の音量を下げたか
    m2 = None
    # 1) 圧縮する前の音で合わせる(ここは書き出さないので速い)。山を抑えると音量が少し下がるので、数回くり返す
    for attempt in range(5):
        gain_cap = ceil_db + MAX_LIMIT_DB - raw_peak_db   # これより上げると、山を MAX_LIMIT_DB より深く下げることになる
        if gain_db > gain_cap:
            gain_db, capped = gain_cap, True
        g = 10 ** (gain_db / 20)
        head2, unit2, lim_info = limit_peaks(head * g, unit * g, 10 ** (ceil_db / 20))
        m2 = ebur128_of_stream(stream(head2, unit2, total, fade))
        err = a.lufs - m2["lufs"]
        over = m2["true_peak"] - pre_peak
        if os.environ.get("BGM_LOOP_DEBUG"):
            print(f"[debug] {attempt}: gain {gain_db:+.2f} dB, ceil {ceil_db:.2f}, raw peak {raw_peak_db:.2f} -> "
                  f"{m2['lufs']} LUFS, {m2['true_peak']} dBTP, {lim_info}", file=sys.stderr)
        if over > 0.0:
            ceil_db -= over + 0.1
            continue
        if abs(err) < 0.05 or (err > 0 and gain_db >= gain_cap - 1e-6):
            break
        gain_db += err
    m_pre = dict(m2)
    # 2) 書き出す。mp3・m4a は圧縮で山と音量が動くので、書き出したファイルを測り直す。山が上限を超えていたら、
    #    山の抑え方は変えずに書き直す。超えた所が数えるほどなら(圧縮がまれに作る、数標本だけの山)その前後 0.1 秒だけを下げ、
    #    あちこちで超えているなら全体を少しだけ下げる(音量が合格の幅に残る範囲で)
    trim_db, encodes, tries, ducks = 0.0, 0, [], []
    max_spots = max(10, int(30 * minutes / 60))
    while True:
        write_stream(stream(head2, unit2, total, fade, gain=10 ** (trim_db / 20), ducks=ducks), out_main)
        encodes += 1
        if not lossy:
            break                   # wav・flac は、測った音がそのままファイルになる
        m2 = ebur128_of_file(out_main)
        tries.append({"trim_db": round(trim_db, 2), "spots_lowered": len(ducks),
                      "lufs": m2["lufs"], "true_peak_dbtp": m2["true_peak"]})
        over = m2["true_peak"] - a.peak
        if over <= 0.0 or encodes >= MAX_ENCODES:
            break
        spots = peak_spots(out_main, a.peak, max_spots)
        if os.environ.get("BGM_LOOP_DEBUG"):
            print(f"[debug] 書き出し {encodes} 回目: {m2['lufs']} LUFS, {m2['true_peak']} dBTP, 超えた所 "
                  + ", ".join(f"{q / SR:.2f}s(+{ov:.1f})" for q, ov in spots[:12]), file=sys.stderr)
        if 0 < len(spots) <= max_spots:
            ducks += [(q, 10 ** (-(ov + 1.0) / 20)) for q, ov in spots]
            continue
        room = m2["lufs"] - (a.lufs - LUFS_TOL + 0.1)   # あとどれだけ下げても、音量が合格の幅に残るか
        step = min(over + 0.2, room)
        if step < 0.05:
            break
        trim_db -= step
    if trim_db != 0.0:
        k = np.float32(10 ** (trim_db / 20))
        head2, unit2 = head2 * k, unit2 * k
        gain_db += trim_db
    write_stream([unit2], f"{out_base}_loop.wav")
    w = min(len(unit2), 4 * SR)
    write_stream([np.concatenate([unit2[-w:], unit2[:w]])], f"{out_base}_seam.wav")
    # 音量をそろえた後の音で、継ぎ目をもう一度測る(報告するのはこの値)
    um = unit2.mean(axis=1)
    bar = 4 * T * SR
    chk, _, _ = seam_check(um, T, xf, [k * bar for k in range(1, int(len(um) / bar))])

    s = chk["seam"]
    loop_sec = len(unit) / SR
    rep = {
        "input": a.input, "select": a.select, "duration_sec": round(an["duration"], 3),
        "bpm": round(an["bpm"], 2), "beat_sec": round(T, 5), "beats_found": int(len(bt)),
        "downbeat_guess_confidence": round(an["phase_conf"], 2),
        "loop": {"start_sec": round(s_cut / SR, 4), "end_sec": round(e_cut / SR, 4), "length_sec": round(loop_sec, 4),
                 "beats": c["beats"], "bars": c["beats"] / 4, "starts_on_guessed_downbeat": bool(c["i"] % 4 == an["phase"]),
                 "context_distance": None if c["ctx"] is None else round(c["ctx"], 3),
                 "fine_align_ms": best["lag_ms"], "crossfade_ms": a.xfade_ms, "crossfade_correlation": round(r, 3),
                 "candidates_tested": len(results), "candidates_passed": sum(1 for q in results if q["chk"]["pass"])},
        "seam": {k: (None if v is None else round(v, 4)) for k, v in s.items()},
        "seam_limits": {k: round(v, 3) for k, v in chk["limits"].items()},
        "seam_ok": chk["ok"], "seam_pass": chk["pass"], "ref_bars": chk["ref_bars"],
        "output": {"file": out_main, "minutes": minutes, "repeats": round((total - len(head)) / len(unit), 2),
                   "start": a.start, "fade_out_sec": a.fade,
                   "lufs": m2["lufs"], "true_peak_dbtp": m2["true_peak"], "lra": m2["lra"],
                   "lufs_before": m1["lufs"], "true_peak_before": m1["true_peak"], "gain_db": round(gain_db, 2),
                   "limiter_used": lim_info["used"], "limiter_max_reduction_db": lim_info["max_reduction_db"],
                   "limiter_touched_percent": lim_info["limited_percent"], "target_lufs": a.lufs, "target_peak": a.peak,
                   "limiter_max_allowed_db": MAX_LIMIT_DB, "limiter_capped": capped,
                   "before_compress": {"lufs": m_pre["lufs"], "true_peak_dbtp": m_pre["true_peak"],
                                       "target_peak": round(pre_peak, 2)} if lossy else None,
                   "encodes": encodes, "trim_db": round(trim_db, 2), "spots_lowered": len(ducks),
                   "spots_lowered_sec": [round(q / SR, 2) for q, _ in ducks], "encode_tries": tries,
                   "lufs_tolerance": LUFS_TOL,
                   "loudness_ok": bool(abs(m2["lufs"] - a.lufs) <= LUFS_TOL + 1e-6 and m2["true_peak"] <= a.peak + 1e-6)},
        "loop_file": f"{out_base}_loop.wav", "seam_file": f"{out_base}_seam.wav",
    }
    with open(f"{out_base}_report.json", "w", encoding="utf-8") as f:
        json.dump(rep, f, ensure_ascii=False, indent=1, default=_js)
    o = rep["output"]
    txt = [
        f"元の曲: {a.input}({fmt_time(an['duration'])}、{rep['bpm']:.1f} BPM)",
        f"ループの区間: {fmt_time(s_cut / SR)} 〜 {fmt_time(e_cut / SR)}({loop_sec:.1f} 秒・{c['beats'] // 4} 小節)",
        f"  候補 {len(results)} 個を実際につないで測り、{rep['loop']['candidates_passed']} 個が合格。いちばん良いものを選んだ",
        plain_seam(f"継ぎ目の点検(つなぎは {a.xfade_ms:g} ミリ秒のクロスフェード)", s, chk),
        f"書き出し: {out_main}({minutes:g} 分。ループを {o['repeats']:.1f} 回。最後の {a.fade:g} 秒はフェードアウト)",
        f"音量: {o['lufs']:.1f} LUFS(目標 {a.lufs:g})、山 {o['true_peak_dbtp']:.1f} dBTP(上限 {a.peak:g})"
        + (f"、山を抑えた(いちばん大きい所で {o['limiter_max_reduction_db']:.1f} dB、曲の {o['limiter_touched_percent']:.1f}%)" if o["limiter_used"] else "")
        + (f" → 合格(音量は目標 ±{LUFS_TOL:g} 以内、山は上限以下)" if o["loudness_ok"] else " → 目標から外れています"),
        f"ループ 1 周ぶん: {rep['loop_file']} / 継ぎ目の前後 8 秒: {rep['seam_file']}",
    ]
    if not chk["pass"]:
        txt.append("注意: この曲では、合格する継ぎ目が見つかりませんでした。いちばんましな区間で書き出しています。"
                   "曲を長め(3 分くらい)に作り直すか、同じ調子が続く曲を使ってください。")
    if total <= len(head) + len(unit):
        txt.append(f"メモ: 書き出しが短いので、継ぎ目まで届いていません(継ぎ目が出るのは {fmt_time((len(head) + len(unit)) / SR)} から)。")
    if capped:
        txt.append(f"メモ: 山を抑える量は {MAX_LIMIT_DB:g} dB までにしています(それより深く下げると音がつぶれるため)。"
                   "この曲は山と音量の差が大きいので、そのぶん全体の音量を目標より小さくしました。")
    if lossy:
        b = o["before_compress"]
        txt.append(f"メモ: {fmt} は圧縮で山が上がるので、圧縮する前の音は山 {b['target_peak']:g} dBTP 以下にしています"
                   f"(圧縮する前: {b['lufs']:.1f} LUFS・山 {b['true_peak_dbtp']:.1f} dBTP)。上の数字は、書き出したファイルを測り直した値です。"
                   + (f"書き出しは {encodes} 回(1 回目は山が {tries[0]['true_peak_dbtp']:.1f} dBTP だったので、"
                      + "、".join(([f"圧縮でできた山 {len(ducks)} か所の前後 0.1 秒だけを下げ"] if ducks else [])
                                  + ([f"全体を {-trim_db:.1f} dB 下げ"] if trim_db else []))
                      + "て書き直した)。" if encodes > 1 else ""))
    if not o["loudness_ok"]:
        why = []
        if o["true_peak_dbtp"] > a.peak:
            why.append(f"山が上限を {o['true_peak_dbtp'] - a.peak:.1f} dB 超えています")
        if abs(o["lufs"] - a.lufs) > LUFS_TOL:
            why.append(f"音量が目標から {o['lufs'] - a.lufs:+.1f} LU ずれています")
        txt.append("注意: " + "。".join(why) + "。直し方: `--lufs` を 1〜2 小さくする(例: `--lufs -16`)か、"
                   "mp3・m4a なら `--format wav`・`flac` で書き出す。")
    text = "\n".join(txt)
    with open(f"{out_base}_report.txt", "w", encoding="utf-8") as f:
        f.write(text + "\n")
    print(json.dumps(rep, ensure_ascii=False, indent=1, default=_js))
    print(text, file=sys.stderr)
    if not (chk["pass"] and o["loudness_ok"]):
        sys.exit(2)     # 継ぎ目か音量のどちらかが目安から外れた(ファイルは出ている)


def main():
    ap = argparse.ArgumentParser(description="BGM を継ぎ目の分からないループにして、音量をそろえて長く書き出す")
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check", help="ただ繰り返したときの継ぎ目を測る")
    c.add_argument("input")
    c.add_argument("--bpm", type=float, default=None, help="テンポが分かっているとき(倍・半分に間違えるのを防ぐ)")
    c.add_argument("-o", "--out", default=None, help="継ぎ目の音と結果を保存する名前(拡張子なし)")
    c.set_defaults(fn=cmd_check)
    m = sub.add_parser("make", help="ループの区間を見つけて書き出す")
    m.add_argument("input")
    m.add_argument("-o", "--out", required=True, help="出力の名前(拡張子なし。例: out/bgm)")
    m.add_argument("--minutes", type=float, default=10, help="書き出す長さ(分)。既定 10")
    m.add_argument("--format", default="wav", help="wav・flac・mp3・m4a。既定 wav")
    m.add_argument("--bpm", type=float, default=None, help="テンポが分かっているとき")
    m.add_argument("--lufs", type=float, default=-14.0, help="音量の目標(LUFS)。既定 -14")
    m.add_argument("--peak", type=float, default=-1.0, help="山の上限(dBTP)。既定 -1")
    m.add_argument("--fade", type=float, default=8.0, help="最後のフェードアウト(秒)。既定 8")
    m.add_argument("--xfade-ms", type=float, default=100.0, help="継ぎ目のクロスフェード(ミリ秒)。既定 100")
    m.add_argument("--min-loop", type=float, default=None, help="ループのいちばん短い長さ(秒)。既定は曲の 3 割(上限 60 秒)")
    m.add_argument("--start", choices=["intro", "loop"], default="intro", help="intro=曲の頭から始める(既定)/loop=ループの頭から")
    m.add_argument("--select", choices=["best", "whole"], default="best",
                   help="best=曲の中から似た小節どうしを探す(既定)/whole=最初の小節から最後の小節まで(比べる用)")
    m.set_defaults(fn=cmd_make)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
