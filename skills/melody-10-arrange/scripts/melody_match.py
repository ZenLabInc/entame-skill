#!/usr/bin/env python3
"""作り替えた曲に、元のメロディが残っているかを数字で確かめる。

使い方:
  python3 melody_match.py 元の譜.abc 作り替え1.wav [作り替え2.wav ...] [--json out.json]
  python3 melody_match.py 元の曲.wav 作り替え1.wav ...      (元が音のとき。譜があるなら譜のほうが確か)

やること:
  1. 元のメロディ:ABC 譜なら譜から音の高さの列を作る(歌の声部。歌が休みの小節は楽器の声部)。音なら 2 と同じ
  2. 作り替えた曲:demucs で歌の声だけを取り出し、librosa の pyin で音の高さの列を取る
     (歌のない曲は --no-vocals:全体の音から打楽器を弱めて、いちばん目立つ音の高さを取る)
  3. 0.1 秒ごとの列にし、音の名前(ドレミの 12 個。オクターブは無視)で比べる。移調は 12 通り試す
  4. テンポの違い(0.4〜2.5 倍)と始まりのずれ(±15 秒)を探して重ね(前後 0.2 秒のずれは許す)、
     両方に音がある所のうち、半音の半分以内で合っている割合 = 一致率
  5. 作り替えた曲の列を逆さにしたもの(同じ音の使い方で、順番だけ壊したもの)と比べた一致率 = 偶然の基準
  6. 判定:一致率 60% 以上 かつ 差(一致率 − 基準)+20 ポイント以上 → 残った /
     (残ったでも、音が取れた割合が 50% 未満なら「根拠が少なめ」と添える)
     一致率 45% 以上 かつ 差 +10 以上 → 一部だけ / それ未満 → 残っていない / 音が取れた割合 30% 未満 → 判定できない
     (2026-12-22 に、元の曲どうし・関係ない曲どうしで測って決めた基準。SKILL.md の「判定の基準」)
"""
import argparse, json, re, sys
import numpy as np

try:
    import librosa
except ImportError:
    sys.exit("librosa がありません。SKILL.md の「入れ方」の分析の道具を入れてください(pip install librosa soundfile)。")

SR = 22050
HOP = 256
STEP = 0.1  # 秒
TOL = 0.5   # 半音


# ---------- ABC 譜から ----------
NOTE = re.compile(r"(\^\^|__|\^|_|=)?([A-Ga-g])([,']*)(\d*)(/?\d*)(-?)")
BASE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
KEYSIG = {  # 調号で上げ下げする音
    "C": {}, "G": {"F": 1}, "D": {"F": 1, "C": 1}, "A": {"F": 1, "C": 1, "G": 1}, "E": {"F": 1, "C": 1, "G": 1, "D": 1},
    "B": {"F": 1, "C": 1, "G": 1, "D": 1, "A": 1}, "F#": {"F": 1, "C": 1, "G": 1, "D": 1, "A": 1, "E": 1},
    "F": {"B": -1}, "Bb": {"B": -1, "E": -1}, "Eb": {"B": -1, "E": -1, "A": -1}, "Ab": {"B": -1, "E": -1, "A": -1, "D": -1},
    "Db": {"B": -1, "E": -1, "A": -1, "D": -1, "G": -1},
}
REL_MINOR = {"Am": "C", "Em": "G", "Bm": "D", "F#m": "A", "C#m": "E", "Dm": "F", "Gm": "Bb", "Cm": "Eb", "Fm": "Ab", "Bbm": "Db"}


def parse_abc(path):
    """ACE Music の書き方の ABC(V: Vocal / V: Ins の 2 声部)から、主旋律を (秒, 長さ, midi) の並びにする。"""
    head, voices, cur = {}, {}, None
    for line in open(path, encoding="utf-8"):
        line = line.split("%")[0].rstrip()
        if not line:
            continue
        m = re.match(r"^([A-Za-z]):\s*(.*)$", line)
        if m and m.group(1) in "XTMLQK" and cur is None or (m and m.group(1) == "K"):
            head[m.group(1)] = m.group(2).strip()
            continue
        m2 = re.match(r"^V:\s*(\S+)", line)
        if m2:
            cur = m2.group(1)
            voices.setdefault(cur, [])
            continue
        if cur is None and m:
            head[m.group(1)] = m.group(2).strip()
            continue
        if cur is None:
            cur = "Vocal"
            voices.setdefault(cur, [])
        voices[cur].append(line)
    L = head.get("L", "1/8").split("/")
    unit = int(L[0]) / int(L[1])
    q = re.match(r"(\d+)/(\d+)=(\d+)", head.get("Q", "1/4=120"))
    beat, bpm = (int(q.group(1)) / int(q.group(2)), int(q.group(3))) if q else (0.25, 120)
    sec_per_whole = 60.0 / bpm / beat
    msig = head.get("M", "4/4").split("/")
    bar_len = int(msig[0]) / int(msig[1]) if len(msig) == 2 else 1.0
    k = head.get("K", "C").split()[0]
    sig = KEYSIG.get(REL_MINOR.get(k, k), {})

    def bars(lines):
        txt = " ".join(lines)
        txt = re.sub(r'"[^"]*"', "", txt)      # コード名
        txt = re.sub(r"![^!]*!", "", txt)      # 飾り
        return [b for b in re.split(r"\|+", txt) if b.strip() != ""]

    def bar_notes(b):
        out, t = [], 0.0
        s = b.strip()
        mZ = re.fullmatch(r"Z(\d*)", s)
        if mZ:
            return None, int(mZ.group(1) or 1)
        pos = 0
        while pos < len(s):
            c = s[pos]
            if c == "z" or c == "x":
                mm = re.match(r"[zx](\d*)(/?\d*)", s[pos:])
                t += dur(mm.group(1), mm.group(2))
                pos += len(mm.group(0))
                continue
            mm = NOTE.match(s, pos)
            if mm:
                acc, letter, octs, num, den, tie = mm.groups()
                p = BASE[letter.upper()] + (12 if letter.islower() else 0) + 60
                p += 12 * octs.count("'") - 12 * octs.count(",")
                if acc:
                    p += {"^": 1, "^^": 2, "_": -1, "__": -2, "=": 0}[acc]
                else:
                    p += sig.get(letter.upper(), 0)
                d = dur(num, den)
                out.append([t, d, p, bool(tie)])
                t += d
                pos = mm.end()
                continue
            pos += 1
        return out, 1

    def dur(num, den):
        n = int(num) if num else 1
        if den:
            dd = den.replace("/", "")
            n = n / (int(dd) if dd else 2)
        return n * unit

    # 声部ごとに小節の列にする
    vb = {}
    for name, lines in voices.items():
        seq = []
        for b in bars(lines):
            notes, count = bar_notes(b)
            seq += [notes or []] * count if notes is None else [notes]
        vb[name] = seq
    names = list(vb)
    vocal = next((n for n in names if n.lower().startswith("voc")), names[0])
    ins = next((n for n in names if n != vocal), None)
    nb = max(len(v) for v in vb.values())
    events = []
    for i in range(nb):
        v = vb[vocal][i] if i < len(vb[vocal]) else []
        if not v and ins and i < len(vb[ins]):
            v = vb[ins][i]
        for t, d, p, tie in v:
            events.append([(i * bar_len + t) * sec_per_whole, d * sec_per_whole, p, tie])
    # タイをつなぐ
    merged = []
    for e in events:
        if merged and merged[-1][3] and merged[-1][2] == e[2]:
            merged[-1][1] += e[1]
            merged[-1][3] = e[3]
        else:
            merged.append(e)
    total = nb * bar_len * sec_per_whole
    return merged, total


# ---------- 音から ----------
def separate_vocals(path, cache_dir):
    """demucs(MIT ライセンス・無料)で歌の声だけを取り出す。取り出せなければ元の音のまま。"""
    import os, subprocess
    name = os.path.splitext(os.path.basename(path))[0]
    out = os.path.join(cache_dir, "htdemucs", name, "vocals.wav")
    if os.path.exists(out):
        return out
    r = subprocess.run([sys.executable, "-m", "demucs", "--two-stems", "vocals", "-n", "htdemucs", "-d", "cpu",
                        "-o", cache_dir, path], capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(out):
        print(f"注意: 歌の声を取り出せませんでした(demucs)。元の音のまま測ります: {path}", file=sys.stderr)
        return path
    return out


def contour_from_audio(path, max_sec=None, vocals=False, cache_dir=None):
    tmp = None
    if vocals and not cache_dir:
        import tempfile
        tmp = cache_dir = tempfile.mkdtemp(prefix="melody_")
    src = separate_vocals(path, cache_dir) if vocals else path
    y, _ = librosa.load(src, sr=SR, mono=True, duration=max_sec)
    if tmp:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)
    if not vocals:
        y = librosa.effects.harmonic(y, margin=2.0)
    f0, vflag, vprob = librosa.pyin(y, fmin=80, fmax=1200, sr=SR, hop_length=HOP, frame_length=2048)
    midi = librosa.hz_to_midi(f0)
    midi[~(vflag & (vprob > 0.25))] = np.nan
    per = max(1, int(round(STEP * SR / HOP)))
    n = len(midi) // per
    seq = np.full(n, np.nan)
    for i in range(n):
        seg = midi[i * per:(i + 1) * per]
        seg = seg[~np.isnan(seg)]
        if len(seg) >= per / 2:
            seq[i] = np.median(seg)
    return seq, n * STEP


def contour_from_abc_full(path):
    ev, total = parse_abc(path)
    n = int(round(total / STEP))
    seq = np.full(n, np.nan)
    for t, d, p, _ in ev:
        a, b = int(round(t / STEP)), int(round((t + d) / STEP))
        seq[a:max(b - 1, a + 1)] = p  # 音の切れ目を 0.1 秒あける
    return seq, total


def contour(path, max_sec=None, vocals=False, cache_dir=None):
    if path.lower().endswith(".abc"):
        return contour_from_abc_full(path)
    return contour_from_audio(path, max_sec, vocals, cache_dir)


# ---------- 比べる ----------
SLACK = 2  # 前後 0.2 秒のずれまで許す


def align(r, x):
    """元の列 r を、作り替えの列 x に、テンポ a 倍(0.4〜2.5)・ずれ b・移調 s で重ねる。
    合った数がいちばん多い重ね方を探す。返り値:一致率・両方に音がある割合・a・b(秒)・s"""
    ri = np.where(~np.isnan(r))[0]
    if len(ri) < 20 or np.sum(~np.isnan(x)) < 20:
        return None
    rv = r[ri]
    xv = np.nan_to_num(x, nan=-100.0)
    m = len(x)
    has = ~np.isnan(x)
    # 前後 SLACK の窓で「音がある」
    has_w = np.zeros(m, bool)
    for k in range(-SLACK, SLACK + 1):
        has_w |= np.roll(has, k)
    best = None
    tempos = np.round(np.arange(0.4, 2.501, 0.02), 3)
    offs = np.arange(-int(15 / STEP), int(15 / STEP) + 1)
    for s in range(12):
        d = np.abs((rv[:, None] - xv[None, :] - s) % 12)
        hit = (np.minimum(d, 12 - d) <= TOL) & has[None, :]
        hit_w = np.zeros_like(hit)
        for k in range(-SLACK, SLACK + 1):
            hit_w |= np.roll(hit, k, axis=1)
        for a in tempos:
            J = np.round(ri * a).astype(int)[None, :] + offs[:, None]   # (ずれ, 元の音)
            ok = (J >= 0) & (J < m)
            Jc = np.clip(J, 0, m - 1)
            hits = (hit_w[np.arange(len(ri))[None, :], Jc] & ok).sum(1)
            both = (has_w[Jc] & ok).sum(1)
            k = int(np.argmax(hits))
            if best is None or hits[k] > best[0]:
                best = (int(hits[k]), int(both[k]), float(a), float(offs[k] * STEP), s)
    hits, both, a, b, s = best
    return {"match": round(hits / max(1, both), 3), "coverage": round(both / len(ri), 3),
            "tempo_ratio": a, "offset_sec": round(b, 1), "shift_semitones": s, "hits": hits}


def compare(ref, cov):
    r = align(ref, cov)
    if r is None:
        return None
    rev = align(ref, cov[::-1].copy())
    r["baseline"] = rev["match"] if rev else 0.0
    r["margin"] = round(r["match"] - r["baseline"], 3)
    return r


def verdict(r):
    if r is None or r["coverage"] < 0.3:
        return "判定できない(歌・旋律の音の高さがほとんど取れない)"
    if r["match"] >= 0.6 and r["margin"] >= 0.2:
        return "残った" if r["coverage"] >= 0.5 else "残った(根拠が少なめ。人が聞いて確かめる)"
    if r["match"] >= 0.45 and r["margin"] >= 0.1:
        return "一部だけ"
    return "残っていない"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ref", help="元のメロディ(ABC 譜か音)")
    ap.add_argument("covers", nargs="+", help="作り替えた曲(wav・flac・mp3)")
    ap.add_argument("--no-vocals", action="store_true", help="歌を取り出さずに全体の音で測る(歌のない曲)")
    ap.add_argument("--max-sec", type=float, default=None, help="頭から何秒までを比べるか(省くと全部)")
    ap.add_argument("--json")
    a = ap.parse_args()
    voc = not a.no_vocals
    ref, ref_len = contour(a.ref, a.max_sec, voc)
    print(f"元: {a.ref}  長さ {ref_len:.1f} 秒")
    out = {"ref": a.ref, "results": []}
    for c in a.covers:
        seq, ln = contour(c, a.max_sec, voc)
        r = compare(ref, seq) or {}
        r.update({"file": c, "seconds": round(ln, 1)})
        r["verdict"] = verdict(r if "match" in r else None)
        out["results"].append(r)
        if "match" in r:
            print(f"{c}: 一致率 {r['match']:.0%} / 偶然の基準 {r['baseline']:.0%} / 差 {r['margin'] * 100:+.0f} ポイント / "
                  f"音が取れた割合 {r['coverage']:.0%} / テンポ {r['tempo_ratio']:.2f} 倍・ずれ {r['offset_sec']} 秒・移調 {r['shift_semitones']} → {r['verdict']}")
        else:
            print(f"{c}: {r['verdict']}")
    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
