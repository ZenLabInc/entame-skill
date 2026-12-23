"""話した動画の「間(無音)」を切り、文字起こしして、字幕を焼き込む。ffmpeg と Whisper だけで、手元の PC で完結する(無料)。

  python3 jetcut.py cut   <入力.mp4> <出力_cut.mp4> [--noise -35] [--min 0.6] [--pad 0.15]
  python3 jetcut.py srt   <動画.mp4> <出力.srt> [--model mlx-community/whisper-large-v3-turbo] [--max 18]
  python3 jetcut.py burn  <動画.mp4> <字幕.srt> <出力.mp4> [--font "Hiragino Maru Gothic ProN"] [--size 0]

cut  : ffmpeg の silencedetect で無音を探し、話している所だけをつなぐ(前後に --pad 秒の余白を残す)
srt  : Whisper で文字起こしし、1 枚 --max 文字までに分けた SRT を書く(Mac は mlx-whisper、ほかは faster-whisper)
burn : SRT を、白い太字+濃い縁取りで画面の下に焼き込む
"""
import argparse, json, re, subprocess, sys, tempfile
from pathlib import Path


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def duration(p):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)]).stdout.strip())


def has_audio(p):
    return bool(run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", str(p)]).stdout.strip())


# ---------- cut ----------
def cut(a):
    total = duration(a.src)
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(a.src), "-af", f"silencedetect=noise={a.noise}dB:d={a.min}", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", log)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
    if len(ends) < len(starts): ends.append(total)
    # 話している区間 = 無音のすきま。前後に pad を残す
    keep, cur = [], 0.0
    for s, e in zip(starts, ends):
        if s > cur: keep.append([cur, s])
        cur = e
    if cur < total: keep.append([cur, total])
    keep = [[max(0, s - a.pad), min(total, e + a.pad)] for s, e in keep if e - s > 0.05]
    merged = []
    for s, e in keep:  # 余白で重なったら 1 つにする
        if merged and s <= merged[-1][1]: merged[-1][1] = max(merged[-1][1], e)
        else: merged.append([s, e])
    if not merged: sys.exit("話している所が見つかりませんでした(--noise を -45 などに下げてみてください)")
    audio = has_audio(a.src)
    parts, labels = [], ""
    for i, (s, e) in enumerate(merged):
        parts.append(f"[0:v]trim=start={s:.3f}:end={e:.3f},setpts=PTS-STARTPTS[v{i}];")
        if audio: parts.append(f"[0:a]atrim=start={s:.3f}:end={e:.3f},asetpts=PTS-STARTPTS[a{i}];")
        labels += f"[v{i}]" + (f"[a{i}]" if audio else "")
    parts.append(f"{labels}concat=n={len(merged)}:v=1:a={1 if audio else 0}[v]" + ("[a]" if audio else ""))
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False) as f:
        f.write("\n".join(parts)); script = f.name
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(a.src), "-filter_complex_script", script, "-map", "[v]"]
    if audio: cmd += ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"]
    cmd += ["-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", str(a.dst)]
    run(cmd)
    kept = sum(e - s for s, e in merged)
    info = {"before_sec": round(total, 2), "after_sec": round(kept, 2), "cut_sec": round(total - kept, 2), "segments": len(merged),
            "keep": [[round(s, 2), round(e, 2)] for s, e in merged]}
    Path(str(a.dst) + ".cut.json").write_text(json.dumps(info, ensure_ascii=False, indent=1))
    print(json.dumps({k: v for k, v in info.items() if k != "keep"}, ensure_ascii=False))


# ---------- srt ----------
def transcribe(path, model):
    try:
        import mlx_whisper  # Apple シリコンの Mac
        r = mlx_whisper.transcribe(str(path), path_or_hf_repo=model, language="ja", word_timestamps=True)
        return [{"start": s["start"], "end": s["end"], "text": s["text"],
                 "words": [{"start": w["start"], "end": w["end"], "word": w["word"]} for w in s.get("words", [])]} for s in r["segments"]]
    except ImportError:
        from faster_whisper import WhisperModel  # Windows・Intel Mac・Linux
        name = "large-v3-turbo" if "turbo" in model else "large-v3"
        segs, _ = WhisperModel(name, device="auto", compute_type="int8").transcribe(str(path), language="ja", word_timestamps=True)
        return [{"start": s.start, "end": s.end, "text": s.text,
                 "words": [{"start": w.start, "end": w.end, "word": w.word} for w in (s.words or [])]} for s in segs]


def chunks(seg, mx):
    """1 つの区間を、mx 文字までの字幕に分ける。句読点か、単語の切れ目で分ける"""
    words = seg["words"] or [{"start": seg["start"], "end": seg["end"], "word": seg["text"]}]
    out, cur = [], None
    for w in words:
        t = w["word"].strip()
        if not t: continue
        if cur and len(cur["text"]) + len(t) > mx:
            out.append(cur); cur = None
        if cur is None: cur = {"start": w["start"], "end": w["end"], "text": ""}
        cur["text"] += t; cur["end"] = w["end"]
        if re.search(r"[。!?！？]$", t) or (re.search(r"[、,]$", t) and len(cur["text"]) >= mx * 0.6):
            out.append(cur); cur = None
    if cur: out.append(cur)
    # 「います」「ません」のような短い切れ端は、前の字幕にくっつける(一瞬だけ出て消えるのを防ぐ)
    merged = []
    for c in out:
        if merged and len(c["text"]) <= 4 and not re.search(r"[。!?！？]$", merged[-1]["text"]):
            merged[-1]["text"] += c["text"]; merged[-1]["end"] = c["end"]
        else:
            merged.append(c)
    out = merged
    for c in out: c["text"] = re.sub(r"[、。,]$", "", c["text"])
    return [c for c in out if c["text"]]


def ts(t):
    ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def srt(a):
    subs = [c for s in transcribe(a.src, a.model) for c in chunks(s, a.max)]
    for i in range(len(subs) - 1):  # 次の字幕と重ならず、短すぎる隙間は詰める
        if subs[i + 1]["start"] - subs[i]["end"] < 0.3: subs[i]["end"] = subs[i + 1]["start"]
    body = "".join(f"{i}\n{ts(c['start'])} --> {ts(c['end'])}\n{c['text']}\n\n" for i, c in enumerate(subs, 1))
    Path(a.dst).write_text(body)
    print(f"{len(subs)} 枚の字幕を書きました → {a.dst}")


# ---------- burn ----------
def burn(a):
    h = int(run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=height", "-of", "csv=p=0", str(a.src)]).stdout.strip())
    w = int(run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width", "-of", "csv=p=0", str(a.src)]).stdout.strip())
    # libass は高さ 288 を基準に大きさを測る。横長は高さの 1/12、縦長は横幅の 1/12 くらいの字
    size = a.size or round(288 / h * (min(w, h) / 12))
    style = (f"FontName={a.font},Fontsize={size},Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H002A170F,BackColour=&H00000000,"
             f"BorderStyle=1,Outline={max(1, round(size * 0.12))},Shadow=0,Alignment=2,MarginV={round(288 * 0.07)}")
    sub = str(Path(a.srt).resolve()).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(a.src), "-vf", f"subtitles='{sub}':force_style='{style}'",
           "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "copy", str(a.dst)]
    run(cmd)
    print(f"字幕を焼き込みました → {a.dst}")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = p.add_subparsers(dest="cmd", required=True)
    c = sp.add_parser("cut"); c.add_argument("src"); c.add_argument("dst")
    c.add_argument("--noise", type=float, default=-35); c.add_argument("--min", type=float, default=0.6); c.add_argument("--pad", type=float, default=0.15)
    s = sp.add_parser("srt"); s.add_argument("src"); s.add_argument("dst")
    s.add_argument("--model", default="mlx-community/whisper-large-v3-turbo"); s.add_argument("--max", type=int, default=18)
    b = sp.add_parser("burn"); b.add_argument("src"); b.add_argument("srt"); b.add_argument("dst")
    b.add_argument("--font", default="Hiragino Maru Gothic ProN"); b.add_argument("--size", type=int, default=0)
    a = p.parse_args()
    {"cut": cut, "srt": srt, "burn": burn}[a.cmd](a)
