#!/usr/bin/env python3
"""作り替えた曲の「伴奏」のテンポ・音の明るさ・打楽器の多さを測り、
モデルが作る前に書いた曲の説明(計画)に、頼んだ楽器の言葉があるかを見る。

使い方:
  python3 style_check.py arr/            (arrange.py の出力フォルダ。report.json の計画も読む)
  python3 style_check.py 曲1.flac 曲2.flac [--want "piano,strings"]

分かること・分からないこと:
  - テンポ:伴奏(demucs で歌を抜いた音)の拍から測る。倍・半分に数えることがある(ピアノだけ・ジャズ・弾き語りで起きた)
  - 楽器:計画(モデルの自己申告)に言葉があるかだけを見る。実際に鳴っているかは音から確かめていない
    (AI は音を聞けない)。人が聞いて確かめる
"""
import argparse, glob, json, os, shutil, subprocess, sys, tempfile
import numpy as np
import librosa

# arrange.py の曲調ごとに、計画に出てきてほしい言葉
WANT = {
    "rock": ["guitar", "rock"], "ballad": ["piano", "ballad"], "lofi": ["lo-fi", "vinyl"], "edm": ["synth", "four-on-the-floor"],
    "jazz": ["jazz", "upright bass"], "wafu": ["shamisen", "japanese"], "orch": ["orchestra", "string"],
    "acoustic": ["acoustic guitar", "guitar"], "chip": ["8-bit", "chiptune"], "bossa": ["bossa", "nylon"],
}


def accompaniment(path, cache):
    name = os.path.splitext(os.path.basename(path))[0]
    out = os.path.join(cache, "htdemucs", name, "no_vocals.wav")
    if not os.path.exists(out):
        subprocess.run([sys.executable, "-m", "demucs", "--two-stems", "vocals", "-n", "htdemucs", "-d", "cpu", "-o", cache, path],
                       capture_output=True)
    return out if os.path.exists(out) else path


def measure(path, cache):
    y, sr = librosa.load(accompaniment(path, cache), sr=22050, mono=True)
    tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
    cent = float(np.median(librosa.feature.spectral_centroid(y=y, sr=sr)))
    perc = librosa.effects.percussive(y)
    return {"tempo_bpm": round(float(np.atleast_1d(tempo)[0]), 1), "centroid_hz": round(cent),
            "percussive_ratio": round(float(np.sum(perc ** 2) / max(1e-9, np.sum(y ** 2))), 3)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+", help="arrange.py の出力フォルダ、または曲のファイル")
    ap.add_argument("--want", default="", help="計画に出てきてほしい言葉(英語、コンマ区切り)。曲のファイルを渡すとき")
    a = ap.parse_args()
    jobs = []  # (ファイル, 計画の説明, 頼んだテンポ, 見る言葉)
    for x in a.inputs:
        if os.path.isdir(x):
            rep = os.path.join(x, "report.json")
            if os.path.exists(rep):
                for r in json.load(open(rep, encoding="utf-8"))["results"]:
                    f = os.path.join(x, r["style"] + ".flac")
                    if os.path.exists(f):
                        jobs.append((f, (r.get("plan") or {}).get("caption", ""), r.get("bpm"), WANT.get(r["style"], [])))
            else:
                jobs += [(f, "", None, []) for f in sorted(glob.glob(os.path.join(x, "*.flac")))]
        else:
            jobs.append((x, "", None, [w.strip() for w in a.want.split(",") if w.strip()]))
    cache = tempfile.mkdtemp(prefix="style_")
    try:
        print("| 曲 | 頼んだテンポ | 測ったテンポ | 音の明るさ | 打楽器の多さ | 計画に出た言葉 |")
        print("|---|---|---|---|---|---|")
        for f, cap, bpm, want in jobs:
            m = measure(f, cache)
            found = [w for w in want if w.lower() in cap.lower()]
            miss = [w for w in want if w not in found]
            note = ("、".join(found) or "なし") + (f"(出なかった:{'、'.join(miss)})" if miss and cap else "") + ("" if cap else "(計画なし)")
            print(f"| {os.path.basename(f)} | {bpm or '-'} | {m['tempo_bpm']} | {m['centroid_hz']} Hz | {m['percussive_ratio']} | {note} |")
    finally:
        shutil.rmtree(cache, ignore_errors=True)


if __name__ == "__main__":
    main()
