#!/usr/bin/env python3
"""曲の音を数字で確かめる(耳で聞く前の点検)。ffmpeg だけを使う。

使い方: python3 song_stats.py song.flac [--json]
出す数字:長さ・音量(LUFS)・いちばん大きい山(dBTP)・振り切れた標本の数・無音の区間・終わり方
"""
import json, re, subprocess, sys


def ff(args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats"] + args + ["-f", "null", "-"],
                          capture_output=True, text=True).stderr


def stats(path):
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                             capture_output=True, text=True).stdout.strip())
    e = ff(["-i", path, "-af", "ebur128=peak=true"])
    summ = e[e.rfind("Summary:"):]
    I = float(re.search(r"I:\s+(-?[\d.]+) LUFS", summ).group(1))
    lra = float(re.search(r"LRA:\s+(-?[\d.]+) LU", summ).group(1))
    tp = float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", summ).group(1).replace("-inf", "-99"))
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", "48000", "-"],
                         capture_output=True).stdout
    import array
    a = array.array("h")
    a.frombytes(raw[:len(raw) // 2 * 2])
    clipped = sum(1 for x in a if x >= 32760 or x <= -32760)
    s = ff(["-i", path, "-af", "silencedetect=noise=-50dB:d=1.0"])
    st = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", s)]
    en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", s)] + [d]
    sil = [[round(max(0, x), 1), round(y, 1)] for x, y in zip(st, en)]
    mid = [x for x in sil if x[0] > 1 and x[1] < d - 1]

    def rms(t0, t1):
        seg = a[int(t0 * 48000):int(t1 * 48000)]
        if not seg:
            return -99.0
        import math
        m = sum(x * x for x in seg) / len(seg)
        return round(10 * math.log10(m / 32768 ** 2 + 1e-12), 1)
    tail, body = rms(d - 0.3, d), rms(d * 0.25, d * 0.75)
    return {"seconds": round(d, 1), "lufs": I, "lra": lra, "true_peak_db": tp, "clipped_samples": clipped,
            "silence_mid": mid, "tail_rms_db": tail, "body_rms_db": body,
            "abrupt_end": tail > body - 12}


if __name__ == "__main__":
    import os
    if len(sys.argv) < 2:
        sys.exit("使い方: python3 song_stats.py 曲のファイル(wav・flac・mp3) [--json]")
    if not os.path.isfile(sys.argv[1]):
        sys.exit(f"曲のファイルが見つかりません: {sys.argv[1]}(いまのフォルダ: {os.getcwd()})。曲を作るのに失敗していないか、場所が合っているか見てください。")
    try:
        r = stats(sys.argv[1])
    except Exception as e:
        sys.exit(f"この音を読めませんでした: {sys.argv[1]}({type(e).__name__})。ffmpeg で開けるファイルか見てください。")
    if "--json" in sys.argv:
        print(json.dumps(r, ensure_ascii=False))
    else:
        print(f"長さ {r['seconds']} 秒 / 音量 {r['lufs']} LUFS / 山 {r['true_peak_db']} dBTP / 振り切れ {r['clipped_samples']} 標本 / "
              f"途中の無音 {r['silence_mid'] or 'なし'} / 終わり {'ぶつ切り' if r['abrupt_end'] else '静かに終わる'}"
              f"(最後 0.3 秒 {r['tail_rms_db']} dB・中ほど {r['body_rms_db']} dB)")
