#!/usr/bin/env python3
"""曲からサビだけを切り出す(前後に短いフェード)。ffmpeg だけを使う。

使い方:
  python3 cut_chorus.py song.wav --start 47.0 --end 62.0 -o chorus.wav        # 秒で指定
  python3 cut_chorus.py song.wav --check check/song1.json -o chorus.wav        # kashi-kikitori-check の結果から、最初の [Chorus] の行の時刻で切る
  python3 cut_chorus.py song.wav --auto 20 -o chorus.wav                       # いちばん音が大きい 20 秒を切る(目安)
"""
import argparse, array, json, subprocess, sys


def loudest(path, sec):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", "8000", "-"],
                         capture_output=True).stdout
    a = array.array("h")
    a.frombytes(raw[:len(raw) // 2 * 2])
    hop = 4000
    e = [sum(x * x for x in a[i:i + hop]) for i in range(0, len(a) - hop, hop)]
    n = int(sec * 2)
    if len(e) <= n:
        return 0.0, len(a) / 8000
    cur = sum(e[:n])
    best, bi = cur, 0
    for i in range(1, len(e) - n):
        cur += e[i + n - 1] - e[i - 1]
        if cur > best:
            best, bi = cur, i
    return bi / 2, bi / 2 + sec


def from_check(path):
    d = json.load(open(path, encoding="utf-8"))
    block, started = [], False
    for r in d["lines"]:
        if r["tag"] == "[Chorus]":
            started = True
            block.append(r)
        elif started:
            break
    ts = [r["start"] for r in block if r["start"] is not None] + [r["end"] for r in block if r["end"] is not None]
    if not ts:
        sys.exit("[Chorus] の行の時刻が取れませんでした。--start と --end で指定してください。")
    return max(0.0, min(ts) - 0.4), max(ts) + 1.5


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("song")
    ap.add_argument("-o", "--output", required=True)
    ap.add_argument("--start", type=float)
    ap.add_argument("--end", type=float)
    ap.add_argument("--check")
    ap.add_argument("--auto", type=float)
    a = ap.parse_args()
    if a.check:
        s, e = from_check(a.check)
    elif a.auto:
        s, e = loudest(a.song, a.auto)
    elif a.start is not None and a.end is not None:
        s, e = a.start, a.end
    else:
        sys.exit("--start と --end、--check、--auto のどれかを指定してください。")
    d = e - s
    af = f"afade=t=in:st=0:d=0.05,afade=t=out:st={max(0, d - 0.6):.2f}:d=0.6"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{s:.2f}", "-t", f"{d:.2f}", "-i", a.song, "-af", af, a.output],
                   check=True)
    print(f"サビ {s:.1f}–{e:.1f} 秒({d:.1f} 秒)→ {a.output}")


if __name__ == "__main__":
    main()
