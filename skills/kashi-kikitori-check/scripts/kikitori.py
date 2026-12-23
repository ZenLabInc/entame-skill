#!/usr/bin/env python3
"""できた歌を書き起こし、元の歌詞と行ごとに比べて「一致率」を出す。

使い方:
  python kikitori.py song.flac --lyrics lyrics.txt --out check/song1
  python kikitori.py song.flac --lyrics lyrics.txt --out check/song1 --mode raw   # ボーカルを分けない(比べる用)

出るもの(--out が check/song1 のとき):
  check/song1.json   行ごとの一致率・聞こえた読み・歌われた時刻・捨てた幻覚・全体の数字
  check/song1.md     人が読む表
  check/song1_vocals.wav  分けたボーカル(--mode raw のときは出ない)

比べ方:歌詞も書き起こしも「読みのひらがな」にそろえ、文字単位で並べて(編集距離)、
歌詞の各行の文字のうち、書き起こしに同じ順で出てきた割合を一致率にする。
"""
import argparse, json, os, re, subprocess, sys, unicodedata

TAG = re.compile(r"^\s*\[.*\]\s*$")

# Whisper が歌・無音・伴奏だけの所で出しやすい、歌にない定番の文
HALLUCINATION = re.compile(
    r"(作詞|作曲|編曲|初音ミク|ご視聴|ご清聴|チャンネル登録|高評価|字幕|翻訳|提供|"
    r"おやすみなさい$|ありがとうございました$|最後までご覧|by\s*[A-Za-z]|www\.|http|♪+$|^\W*$)",
    re.I,
)


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def duration(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path])
    return float(r.stdout.strip())


# ---------- 読みのひらがなにそろえる ----------
_tagger = None


def tagger():
    global _tagger
    if _tagger is None:
        import fugashi
        _tagger = fugashi.Tagger()
    return _tagger


def kata2hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def is_kana(s):
    return all(("ぁ" <= c <= "ゖ") or ("ァ" <= c <= "ヺ") or c in "ーっッ" for c in s)


# 辞書が歌と違う読みを返しやすい語(書き起こしの漢字を読みに戻すときに使う)
OVERRIDE = {"私": "わたし", "君": "きみ", "明日": "あした", "今日": "きょう", "昨日": "きのう", "僕": "ぼく",
            "空": "そら", "一人": "ひとり", "二人": "ふたり", "夜": "よる",
            "音": "おと", "風": "かぜ", "街": "まち", "瞳": "ひとみ", "涙": "なみだ", "明日は": "あしたは"}


# 辞書が読み違える「数+時・人」など(同じ文字数のかなに置き換えてから読む)
PRE = {"四時": "よじ", "九時": "くじ", "七時": "しちじ", "一人": "ひとり", "二人": "ふたり", "二十歳": "はたち"}


def num2kanji(m):
    """書き起こしの算用数字(4時・100回)を漢数字にして、辞書が読めるようにする。"""
    n = int(m.group(0))
    if n == 0:
        return "零"
    if n >= 10000:
        return "".join("〇一二三四五六七八九"[int(c)] for c in m.group(0))
    out = ""
    for unit, name in ((1000, "千"), (100, "百"), (10, "十")):
        d, n = divmod(n, unit)
        if d:
            out += ("" if d == 1 else "一二三四五六七八九"[d - 1]) + name
    return out + ("一二三四五六七八九"[n - 1] if n else "")


def tokens_kana(text, lex=None):
    """[(表記の始まり, 表記の終わり, 読みのひらがな)] を返す。かなだけの語は表記をそのまま使う。
    lex は歌詞から作った「表記→読み」。書き起こしに同じ表記が出たら、歌詞と同じ読みにそろえる。"""
    out, pos = [], 0
    text0, text = text, re.sub(r"\d+", num2kanji, unicodedata.normalize("NFKC", text))
    for k, v in PRE.items():
        text = text.replace(k, v)
    scale = len(text0) / max(1, len(text))  # 時刻を引くための、元の文での位置への換算
    for w in tagger()(text):
        surf = w.surface
        i = text.find(surf, pos)
        if i < 0:
            i = pos
        pos = i + len(surf)
        if is_kana(surf):
            kana = surf
        elif lex and surf in lex:
            kana = lex[surf]
        elif surf in OVERRIDE:
            kana = OVERRIDE[surf]
        else:
            kana = getattr(w.feature, "kana", None) or getattr(w.feature, "pron", None) or surf
            if kana == "*":
                kana = surf
        out.append((int(i * scale), int(pos * scale), kata2hira(kana)))
    return out


VOWEL = {}
for row, v in (("あかさたなはまやらわがざだばぱぁゃ", "あ"), ("いきしちにひみりぎじぢびぴぃ", "い"),
               ("うくすつぬふむゆるぐずづぶぷぅゅっ", "う"), ("えけせてねへめれげぜでべぺぇ", "え"),
               ("おこそとのほもよろをごぞどぼぽぉょ", "お")):
    for c in row:
        VOWEL[c] = v
SAME = {"を": "お", "ぢ": "じ", "づ": "ず", "ゎ": "わ"}


def norm(kana):
    """比べるための正規化:かな以外を捨て、長音を前の母音に、「おう→おお」「えい→ええ」にそろえる。"""
    s = unicodedata.normalize("NFKC", kata2hira(kana))
    out = []
    for c in s:
        if c == "ー":
            if out and out[-1] in VOWEL:
                out.append(VOWEL[out[-1]])
            continue
        if not ("ぁ" <= c <= "ゖ"):
            continue
        c = SAME.get(c, c)
        if out:
            pv = VOWEL.get(out[-1])
            if c == "う" and pv == "お":
                c = "お"
            elif c == "い" and pv == "え":
                c = "え"
        out.append(c)
    return "".join(out)


EQUIV = [set("はわ"), set("へえ")]  # 助詞の「は」「へ」は同じ音として数える


def same(a, b):
    return a == b or any(a in e and b in e for e in EQUIV)


def text_to_chars(text, char_time=None, lex=None):
    """文 → [(正規化したかな 1 文字, 時刻 or None)]。char_time は表記の文字ごとの時刻。"""
    out = []
    for i, j, kana in tokens_kana(text, lex):
        t = char_time[i] if char_time and i < len(char_time) else None
        for c in norm(kana):
            out.append((c, t))
    return out


# ---------- ボーカルを分ける(Demucs) ----------
def separate(song, out_wav):
    import numpy as np, torch
    from demucs.pretrained import get_model
    from demucs.apply import apply_model
    torch.manual_seed(0)  # 毎回同じ分け方になるように
    model = get_model("htdemucs")
    model.eval()
    sr = model.samplerate
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", song, "-f", "f32le", "-ac", "2", "-ar", str(sr), "-"],
                         capture_output=True).stdout
    wav = torch.from_numpy(np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy())
    ref = wav.mean(0)
    x = (wav - ref.mean()) / (ref.std() + 1e-8)
    dev = "mps" if torch.backends.mps.is_available() else ("cuda" if torch.cuda.is_available() else "cpu")
    try:
        with torch.no_grad():
            src = apply_model(model, x[None], device=dev, split=True, overlap=0.25, progress=False)[0]
    except Exception:
        with torch.no_grad():
            src = apply_model(model, x[None], device="cpu", split=True, overlap=0.25, progress=False)[0]
    voc = src[model.sources.index("vocals")] * (ref.std() + 1e-8) + ref.mean()
    pcm = voc.T.cpu().numpy().astype(np.float32).tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(sr), "-i", "-", out_wav],
                   input=pcm, check=True)


def silences(wav, noise_db=-35, d=0.6):
    r = run(["ffmpeg", "-hide_banner", "-i", wav, "-af", f"silencedetect=noise={noise_db}dB:d={d}", "-f", "null", "-"])
    st = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    if len(en) < len(st):
        en.append(duration(wav))
    return list(zip(st, en))


def voiced_ratio(s, e, sil):
    if e <= s:
        return 0.0
    q = sum(max(0.0, min(e, b) - max(s, a)) for a, b in sil)
    return 1.0 - q / (e - s)


# ---------- 書き起こし ----------
def transcribe(wav, engine, model):
    """[{start,end,text,no_speech_prob,compression_ratio,avg_logprob,words:[{word,start,end}]}]"""
    if engine == "auto":
        try:
            import mlx_whisper  # noqa
            engine = "mlx"
        except Exception:
            engine = "faster"
    segs = []
    if engine == "mlx":
        import mlx_whisper
        try:  # 同じ音なら毎回同じ書き起こしになるように、乱数を固定する
            import mlx.core as mx
            mx.random.seed(0)
        except Exception:
            pass
        r = mlx_whisper.transcribe(wav, path_or_hf_repo=model or "mlx-community/whisper-large-v3-turbo",
                                   language="ja", word_timestamps=True, condition_on_previous_text=False,
                                   verbose=None)
        for s in r["segments"]:
            segs.append({"start": s["start"], "end": s["end"], "text": s["text"].strip(),
                         "no_speech_prob": s.get("no_speech_prob", 0), "compression_ratio": s.get("compression_ratio", 0),
                         "avg_logprob": s.get("avg_logprob", 0),
                         "words": [{"word": w["word"], "start": w["start"], "end": w["end"]} for w in s.get("words", [])]})
    else:
        from faster_whisper import WhisperModel
        m = WhisperModel(model or "large-v3-turbo", device="auto", compute_type="auto")
        # 音はファイル名でなく数の列で渡す(faster-whisper の音の読み込みが PyAV の版によって落ちるため)
        import numpy as np, wave
        with wave.open(wav, "rb") as wf:
            audio = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
        it, _ = m.transcribe(audio, language="ja", word_timestamps=True, condition_on_previous_text=False)
        for s in it:
            segs.append({"start": s.start, "end": s.end, "text": s.text.strip(), "no_speech_prob": s.no_speech_prob,
                         "compression_ratio": s.compression_ratio, "avg_logprob": s.avg_logprob,
                         "words": [{"word": w.word, "start": w.start, "end": w.end} for w in (s.words or [])]})
    return segs, engine


def seg_char_times(seg):
    """表記の文字ごとの時刻(語の時刻を文字数で割り振る)。"""
    text, times = seg["text"], []
    ws = seg.get("words") or []
    joined = "".join(w["word"] for w in ws).strip()
    if ws and joined == text:
        lead = True
        for w in ws:
            word = w["word"].lstrip() if lead else w["word"]
            lead = False
            n = max(1, len(word))
            for k in range(len(word)):
                times.append(w["start"] + (w["end"] - w["start"]) * k / n)
    if len(times) != len(text):
        n = max(1, len(text))
        times = [seg["start"] + (seg["end"] - seg["start"]) * k / n for k in range(len(text))]
    return times


# ---------- 並べる(編集距離) ----------
def align(ref, hyp):
    """ref・hyp は文字の列。ref の各位置について、合った hyp の位置(合わなければ None)を返す。"""
    n, m = len(ref), len(hyp)
    INF = 10 ** 9
    D = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        D[i][0] = i
    for j in range(1, m + 1):
        D[0][j] = j
    for i in range(1, n + 1):
        Di, Dp, ri = D[i], D[i - 1], ref[i - 1]
        for j in range(1, m + 1):
            c = Dp[j - 1] + (0 if same(ri, hyp[j - 1]) else 1)
            d = Dp[j] + 1
            e = Di[j - 1] + 1
            Di[j] = c if c <= d and c <= e else (d if d <= e else e)
    match = [None] * n          # 合った hyp の位置
    near = [None] * n           # 合わなくても対応した hyp の位置(置き換え)
    ins_before = [0] * (n + 1)  # ref の i 文字目の前に入った余分な文字の数
    i, j = n, m
    while i > 0 or j > 0:
        if i > 0 and j > 0 and D[i][j] == D[i - 1][j - 1] + (0 if same(ref[i - 1], hyp[j - 1]) else 1):
            if same(ref[i - 1], hyp[j - 1]):
                match[i - 1] = j - 1
            near[i - 1] = j - 1
            i, j = i - 1, j - 1
        elif i > 0 and D[i][j] == D[i - 1][j] + 1:
            i -= 1
        else:
            ins_before[i] += 1
            j -= 1
    return match, near, ins_before, D[n][m]


def filter_segs(segs, sil, no_filter):
    kept, dropped = [], []
    for s in segs:
        why = None
        if not no_filter:
            if not s["text"].strip():
                continue
            if HALLUCINATION.search(s["text"]):
                why = "定番の幻覚の文"
            elif sil is not None and voiced_ratio(s["start"], s["end"], sil) < 0.2:
                why = "歌声のない所"
            elif s["no_speech_prob"] > 0.8 and s["avg_logprob"] < -1.0:
                why = "声なしの確率が高い"
            elif s["compression_ratio"] > 3.0:
                why = "同じ音の繰り返し(書き起こしの暴走)"
        (dropped if why else kept).append({**s, "why": why})
    return kept, dropped


def score(lines, tags, kept, threshold):
    """歌詞の行と、残した書き起こしを並べて、行ごとの一致率を出す。"""
    lex = {}
    for l in lines:
        for i, j, kana in tokens_kana(l):
            surf = unicodedata.normalize("NFKC", l)[i:j]
            if surf and not is_kana(surf) and not re.search(r"\d", l):
                lex[surf] = kana
    hyp = []
    for s in kept:
        hyp += text_to_chars(s["text"], seg_char_times(s), lex)
    ref, owner = [], []
    for k, l in enumerate(lines):
        cs = text_to_chars(l)
        ref += [c for c, _ in cs]
        owner += [k] * len(cs)
    hc = [c for c, _ in hyp]
    match, near, ins_before, dist = align(ref, hc)
    rows = []
    for k, l in enumerate(lines):
        idx = [i for i, o in enumerate(owner) if o == k]
        ok = [i for i in idx if match[i] is not None]
        js = [near[i] for i in idx if near[i] is not None]
        heard = "".join(hc[min(js):max(js) + 1]) if js else ""
        ts = [hyp[match[i]][1] for i in ok if hyp[match[i]][1] is not None]
        rate = len(ok) / len(idx) if idx else 0.0
        rows.append({"no": k + 1, "tag": tags[k], "lyric": l, "kana": "".join(ref[i] for i in idx), "heard": heard,
                     "chars": len(idx), "hit": len(ok), "rate": round(rate, 3),
                     "start": round(min(ts), 2) if ts else None, "end": round(max(ts), 2) if ts else None,
                     "ok": rate >= threshold})
    total = sum(r["hit"] for r in rows) / max(1, len(ref))
    return rows, round(total, 3), sum(ins_before), len(ref)


def read_lyrics(path):
    lines, tags, cur = [], [], ""
    for l in open(path, encoding="utf-8"):
        if TAG.match(l):
            cur = l.strip()
        elif l.strip():
            lines.append(l.strip())
            tags.append(cur)
    return lines, tags


def check(song, lyrics, out, mode="both", no_filter=False, engine="auto", model=None, threshold=0.7, quiet=False):
    """mode: both=ボーカルを分けた音と元の音の両方を書き起こし、行ごとに良い方を取る / separate / raw"""
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    lines, tags = read_lyrics(lyrics)
    sil, passes, dropped_all = None, {}, []
    targets = []
    if mode in ("both", "separate"):
        voc = out + "_vocals.wav"
        separate(song, voc)
        sil = silences(voc)
        targets.append(("separate", voc))
    if mode in ("both", "raw"):
        targets.append(("raw", song))
    used_engine = engine
    for name, target in targets:
        wav16 = out + "_16k.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", target, "-ac", "1", "-ar", "16000", wav16], check=True)
        segs, used_engine = transcribe(wav16, engine, model)
        os.remove(wav16)
        kept, dropped = filter_segs(segs, sil, no_filter)
        rows, total, extra, nref = score(lines, tags, kept, threshold)
        passes[name] = {"rows": rows, "match_rate": total, "extra_chars": extra, "kept": kept}
        dropped_all += [{"pass": name, "start": round(d["start"], 2), "end": round(d["end"], 2), "text": d["text"][:60],
                         "why": d["why"]} for d in dropped]
    first = targets[0][0]
    rows = []
    for k in range(len(lines)):
        cands = [(passes[n]["rows"][k], n) for n, _ in targets]
        best, src = max(cands, key=lambda c: c[0]["rate"])  # 同じなら先(分けた方)
        rows.append({**best, "from": src})
    nref = sum(r["chars"] for r in rows)
    total = sum(r["hit"] for r in rows) / max(1, nref)
    extra = passes[first]["extra_chars"]
    t_first = min([r["start"] for r in rows if r["start"] is not None], default=None)
    t_last = max([r["end"] for r in rows if r["end"] is not None], default=None)
    gaps = []
    if sil is not None and t_first is not None:
        # 歌が消えた所:最初の歌詞から最後の歌詞までの間で、歌声が 12 秒以上ない区間
        gaps = [[round(x, 1), round(y, 1)] for x, y in sil if y - x >= 12 and x > t_first and y < t_last]
    res = {"song": song, "lyrics": lyrics, "engine": used_engine, "mode": mode, "filtered": not no_filter,
           "match_rate": round(total, 3),
           "match_rate_separate": passes.get("separate", {}).get("match_rate"),
           "match_rate_raw": passes.get("raw", {}).get("match_rate"),
           "lyric_chars": nref, "extra_chars": extra, "first_vocal": t_first, "last_vocal": t_last,
           "vocal_gaps": gaps, "seconds": round(duration(song), 1), "threshold": threshold,
           "bad_lines": [r["no"] for r in rows if not r["ok"]], "lines": rows, "dropped": dropped_all,
           "transcript": {n: [{"start": round(s["start"], 2), "end": round(s["end"], 2), "text": s["text"]}
                              for s in passes[n]["kept"]] for n, _ in targets}}
    with open(out + ".json", "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
    pct = lambda v: "—" if v is None else f"{v * 100:.1f}%"
    md = [f"# 聞き取りチェック:{os.path.basename(song)}", "",
          f"- 一致率(全体):**{pct(total)}**(歌詞 {nref} 文字のうち {sum(r['hit'] for r in rows)} 文字)",
          f"- 内訳:ボーカルを分けた音 {pct(res['match_rate_separate'])} / 元の音のまま {pct(res['match_rate_raw'])}(行ごとに良い方を取る) / 書き起こし:{used_engine}",
          f"- 歌詞にない余分な文字:{extra} 文字 / 捨てた幻覚:{len(dropped_all)} 件",
          f"- 歌い出し:{t_first} 秒 / 最後の歌詞:{t_last} 秒 / 歌が 12 秒以上消えた所:{gaps or 'なし'}", "",
          "| 行 | 札 | 歌詞 | 聞こえた読み | 一致率 | 時刻 | 判定 |", "|---|---|---|---|---|---|---|"]
    for r in rows:
        t = f"{r['start']:.1f}–{r['end']:.1f}" if r["start"] is not None else "—"
        md.append(f"| {r['no']} | {r['tag']} | {r['lyric']} | {r['heard']} | {r['rate'] * 100:.0f}% | {t} | {'○' if r['ok'] else '× 作り直す'} |")
    if dropped_all:
        md += ["", "## 捨てた文(幻覚)", ""] + [f"- {d['start']:.1f}–{d['end']:.1f} 秒「{d['text']}」({d['why']}・{d['pass']})" for d in dropped_all]
    with open(out + ".md", "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")
    if not quiet:
        print(f"一致率 {pct(total)}(分けた音 {pct(res['match_rate_separate'])}・元の音 {pct(res['match_rate_raw'])})  "
              f"聞き取れない行 {res['bad_lines']}  余分 {extra} 文字  捨てた幻覚 {len(dropped_all)} 件 → {out}.md")
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("song")
    ap.add_argument("--lyrics", required=True)
    ap.add_argument("--out", required=True, help="出力の名前(拡張子なし)")
    ap.add_argument("--mode", default="both", choices=["both", "separate", "raw"],
                    help="both=分けた音と元の音の両方(既定) / separate=分けた音だけ / raw=元の音だけ")
    ap.add_argument("--no-filter", action="store_true", help="幻覚を捨てない(比べる用)")
    ap.add_argument("--engine", default="auto", choices=["auto", "mlx", "faster"])
    ap.add_argument("--model", default=None)
    ap.add_argument("--threshold", type=float, default=0.7, help="これ未満の行を「聞き取れない」にする")
    a = ap.parse_args()
    check(a.song, a.lyrics, a.out, a.mode, a.no_filter, a.engine, a.model, a.threshold)


if __name__ == "__main__":
    main()
