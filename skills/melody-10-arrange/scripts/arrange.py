#!/usr/bin/env python3
"""1 つのメロディ(ABC 譜)を、ACE Music(https://acemusic.ai)で違う曲調に順に作り替え、
メロディが残ったかを数字で点検し、残った版だけを並べた一覧と、聞き比べ用につないだ 1 本を出す。

使い方:
  python3 arrange.py --score melody.abc --lyrics lyrics.txt --styles all --out arr/
  python3 arrange.py --song <ACE Music のライブラリの曲 ID か題名> --lyrics lyrics.txt --styles rock,jazz,chip --out arr/
  python3 arrange.py --score melody.abc --styles all --out arr/          (歌詞なし=楽器だけ)

出るもの(--out のフォルダ):
  <曲調>.flac / .mp3     作り替えた曲(mp3 は音量を -14 LUFS にそろえたもの)
  report.json / report.md  1 曲ずつの時間・メロディの一致率・判定・崩れ
  compare.mp3            残った版だけ、同じ区間(元の譜の --from 秒から --len 秒)をつないだ聞き比べ
"""
import argparse, json, os, re, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
V = "Japanese-language vocals"
# 曲調の見本(テンポは書かない。テンポは元の譜に合わせて足す)
STYLES = {  # 名前: (日本語, 説明, その曲調でよくあるテンポ)
    "rock": ("ロック", "Hard-driving J-rock, {v}, powerful voice, distorted electric guitars, bass, live drums", 0),
    "ballad": ("ピアノバラード", "Emotional piano ballad, {v}, soft gentle voice, solo grand piano and warm strings, no drums", 72),
    "lofi": ("ローファイ", "Lo-fi hip hop, {v}, relaxed soft voice, dusty laid-back drums, mellow electric piano, vinyl crackle", 85),
    "edm": ("EDM", "Energetic EDM, {v}, bright voice, supersaw synth leads, four-on-the-floor kick, sidechain pumping", 128),
    "jazz": ("ジャズ", "Swing jazz, {v}, smooth voice, upright bass, brushed drums, jazz piano, muted trumpet", 140),
    "wafu": ("和風", "Japanese min'yo folk rock, {v}, strong voice, tsugaru shamisen, shinobue, wadaiko drums, Edo period Japan", 0),
    "orch": ("オーケストラ", "Cinematic orchestral, {v}, soaring voice, full string section, french horns, timpani", 0),
    "acoustic": ("アコギ弾き語り", "Acoustic singer-songwriter, {v}, warm intimate voice, solo acoustic guitar only", 95),
    "chip": ("8bit", "8-bit chiptune, {v}, cute voice, square wave lead, NES style triangle bass, noise drums", 150),
    "bossa": ("ボサノバ", "Bossa nova, {v}, whispery soft voice, nylon string guitar, light shaker, soft upright bass", 0),
}
# テンポが 0 の曲調は、元の譜のテンポのまま作る
INST = "instrumental, no vocals, the lead instrument plays the main melody"


def find_acemusic():
    p = os.environ.get("ACEMUSIC_BIN") or shutil.which("acemusic")
    if not p:
        for c in ("~/.local/bin/acemusic", "~/.acemusic/bin/acemusic"):
            c = os.path.expanduser(c)
            if os.path.exists(c):
                return c
        sys.exit("acemusic が見つかりません。SKILL.md の「入れ方」を見て入れるか、ACEMUSIC_BIN に場所を入れてください。")
    return p


def busy(ace):
    try:
        r = subprocess.run([ace, "ps", "--json", "-q"], capture_output=True, text=True, timeout=30)
        d = json.loads(r.stdout[r.stdout.index("{"):])
        return bool(d.get("busy") or d.get("generating"))
    except Exception:
        return False


def wait_idle(ace, limit=900):
    t0, told = time.time(), 10
    while busy(ace):
        w = time.time() - t0
        if w > limit:
            sys.exit("ほかの曲がずっと作られています。`acemusic ps` で状態を見て、終わってからもう一度実行してください。")
        if w >= told:
            print(f"  ほかの曲を作っています。空くのを待っています({int(w)} 秒)", file=sys.stderr, flush=True)
            told += 30
        time.sleep(5)
    if time.time() - t0 > 1:
        time.sleep(3)


def abc_header(path, key):
    for line in open(path, encoding="utf-8"):
        if line.startswith(key + ":"):
            return line.split(":", 1)[1].strip()
    return None


def audio_checks(path):
    """長さと、曲の途中の無音(2 秒以上。曲の終わりまで続く無音は数えない)を ffmpeg で数える。"""
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                             capture_output=True, text=True).stdout.strip() or 0)
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "silencedetect=n=-45dB:d=2", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    sil, start = [], None
    for line in r.splitlines():
        if "silence_start:" in line:
            start = float(line.split("silence_start:")[1].split()[0])
        elif "silence_end:" in line and start is not None:
            end = float(line.split("silence_end:")[1].split()[0])
            if start > 1.0 and end < d - 0.5:   # 頭の無音・終わりまで続く無音は除く
                sil.append(round(start, 1))
            start = None
    return {"seconds": round(d, 1), "silence_mid": sil}


def loud_mp3(src, dst):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-af", "loudnorm=I=-14:TP=-1:LRA=11", "-ar", "48000",
                    "-c:a", "libmp3lame", "-b:a", "192k", dst], check=True)


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--score", help="元のメロディの ABC 譜")
    g.add_argument("--song", help="ACE Music で楽譜つきで作った曲(ライブラリの ID・題名)")
    ap.add_argument("--lyrics", help="歌詞(UTF-8)。省くと楽器だけの作り替え")
    ap.add_argument("--styles", default="all", help="曲調の名前をコンマで(" + ",".join(STYLES) + ")。all で 10 通り")
    ap.add_argument("--custom", action="append", default=[], help="自分で書く曲調 名前=英語の説明(何回でも)")
    ap.add_argument("--keep-tempo", action="store_true", help="どの曲調も元の譜のテンポのまま作る(既定は曲調ごとのテンポに書き換える)")
    ap.add_argument("--seed", type=int, default=11)
    ap.add_argument("--duration", type=int, default=0, help="長さ(秒)。0 なら譜の長さ+8 秒")
    ap.add_argument("--from", dest="cmp_from", type=float, default=None, help="聞き比べの区間の始まり(元の譜の秒)。省くとサビの頭あたり")
    ap.add_argument("--len", dest="cmp_len", type=float, default=15.0)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    ace = find_acemusic()
    os.makedirs(a.out, exist_ok=True)
    out = os.path.abspath(a.out)
    if a.song:
        if os.path.isfile(a.song):
            sys.exit("録音のファイルは作り替えに使いません。楽譜のない録音を作り替えるには、ACE Music が別配布の SheetSage2 で"
                     "採譜しますが、SheetSage2 の重みは CC BY-NC 4.0(非商用)なので、このスキルでは使いません。"
                     "ABC 譜を書くか、ACE Music で `--abc` を付けて作った曲を渡してください。")
        score = os.path.join(out, "source.abc")
        r = subprocess.run([ace, "score", a.song, "-o", score, "-q"], capture_output=True, text=True)
        if r.returncode != 0 or not os.path.exists(score):
            sys.exit("その曲の楽譜を取り出せませんでした。ACE Music で `--abc` を付けて作った曲か確かめてください。\n" + r.stderr[-800:])
    else:
        score = os.path.abspath(a.score)
        if not os.path.isfile(score):
            sys.exit(f"譜が見つかりません: {a.score}")
    lyrics = os.path.abspath(a.lyrics) if a.lyrics else None
    if lyrics and not os.path.isfile(lyrics):
        sys.exit(f"歌詞が見つかりません: {a.lyrics}")

    sys.path.insert(0, HERE)
    import melody_match as mm
    global abc_tool
    import abc_tool
    probs = abc_tool.check(open(score, encoding="utf-8").read())
    if probs:
        print("注意: 譜の書き方に気になる所があります:\n  " + "\n  ".join(probs), file=sys.stderr)
    norm_text, f = abc_tool.norm(open(score, encoding="utf-8").read())
    if f != 1:
        print(f"譜の音の長さの単位を L:1/16 に直して使います(L:1/8 などのままだと 2 倍の速さで歌われたため)", file=sys.stderr)
    ref, ref_len = mm.contour(score)
    q = abc_header(score, "Q") or "1/4=120"
    bpm = int(q.split("=")[-1])

    names = list(STYLES) if a.styles == "all" else [s.strip() for s in a.styles.split(",") if s.strip()]
    jobs = []
    for n in names:
        if n not in STYLES:
            sys.exit(f"曲調 {n} はありません。使えるのは {', '.join(STYLES)} と --custom です。")
        jp, desc, sb = STYLES[n]
        jobs.append((n, jp, desc.format(v=V if lyrics else INST), sb))
    for c in a.custom:
        n, desc = c.split("=", 1)
        m = re.search(r"(\d{2,3})\s*BPM", desc)
        jobs.append((n.strip(), n.strip(), re.sub(r",?\s*\d{2,3}\s*BPM", "", desc.strip()), int(m.group(1)) if m else 0))

    results = []
    for n, jp, desc, sb in jobs:
        tempo = bpm if (a.keep_tempo or not sb) else sb
        sc = os.path.join(out, n + ".abc")
        with open(sc, "w", encoding="utf-8") as f:
            f.write(abc_tool.set_tempo(norm_text, tempo))
        desc = f"{desc}, {tempo} BPM"
        flac = os.path.join(out, n + ".flac")
        plan = os.path.join(out, n + ".plan.txt")
        with open(plan, "w", encoding="utf-8") as f:
            f.write(f"bpm: {tempo}\n" + ("language: ja\n" if lyrics else ""))
        d = a.duration or int(ref_len * bpm / tempo + 8)
        cmd = [ace, "run", desc, "--score", sc, "--seed", str(a.seed), "--duration", str(d), "--json", "-q", "-o", flac,
               "--plan", plan]
        if lyrics:
            cmd += ["--lyrics-file", lyrics]
        print(f"[{jp}] 作っています…", flush=True)
        wait_idle(ace)
        t0 = time.time()
        r = subprocess.run(cmd, capture_output=True, text=True)
        sec = round(time.time() - t0, 1)
        row = {"style": n, "name": jp, "desc": desc, "bpm": tempo, "gen_seconds": sec, "ok": r.returncode == 0 and os.path.exists(flac)}
        if not row["ok"]:
            row["error"] = (r.stderr or "")[-500:]
            print(f"  失敗しました: {row['error'][-200:]}", file=sys.stderr)
            results.append(row)
            continue
        try:
            row["plan"] = json.loads(r.stdout[r.stdout.index("{"):]).get("plan")
        except Exception:
            pass
        row.update(audio_checks(flac))
        loud_mp3(flac, os.path.join(out, n + ".mp3"))
        # 歌の声部を取り出して測る(楽器だけの曲でも、主旋律の楽器がこちらに入ることが多い)。
        # 楽器だけの曲は、全体の音でも測り、合ったほうを使う
        seq, _ = mm.contour(flac, vocals=True, cache_dir=os.path.join(out, "_sep"))
        m = mm.compare(ref, seq)
        if m:
            m["measured_on"] = "歌の声部"
        if not lyrics:
            seq2, _ = mm.contour(flac, vocals=False)
            m2 = mm.compare(ref, seq2)
            if m2 and (not m or m2["hits"] > m["hits"]):
                m2["measured_on"] = "全体の音"
                m = m2
        row["melody"] = m
        row["verdict"] = mm.verdict(m)
        print(f"  {sec} 秒で完成 / 一致率 {m['match']:.0%}(偶然 {m['baseline']:.0%})→ {row['verdict']}" if m else f"  {row['verdict']}", flush=True)
        results.append(row)
        os.remove(plan)
        os.remove(sc)

    # 聞き比べ:残った版の、同じ区間
    keep = [r for r in results if str(r.get("verdict", "")).startswith("残った")]
    t_from = a.cmp_from if a.cmp_from is not None else chorus_start(score, ref_len)
    parts = []
    for r in keep:
        m = r["melody"]
        st = max(0.0, m["tempo_ratio"] * t_from + m["offset_sec"])
        part = os.path.join(out, f"_part_{r['style']}.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{st:.2f}", "-t", str(a.cmp_len), "-i", os.path.join(out, r["style"] + ".mp3"),
                        "-af", f"afade=t=in:d=0.3,afade=t=out:st={a.cmp_len - 0.8}:d=0.8,apad=pad_dur=0.6", "-ar", "48000", "-ac", "2", part], check=True)
        parts.append(part)
        r["compare_from_sec"] = round(st, 1)
    if parts:
        lst = os.path.join(out, "_parts.txt")
        with open(lst, "w") as f:
            f.writelines(f"file '{p}'\n" for p in parts)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c:a", "libmp3lame", "-b:a", "192k",
                        os.path.join(out, "compare.mp3")], check=True)
        for p in parts + [lst]:
            os.remove(p)
    shutil.rmtree(os.path.join(out, "_sep"), ignore_errors=True)

    with open(os.path.join(out, "report.json"), "w", encoding="utf-8") as f:
        json.dump({"score": score, "bpm": bpm, "compare_from_sec_in_score": t_from, "results": results}, f, ensure_ascii=False, indent=1)
    lines = ["| 曲調 | テンポ | 作る時間 | 長さ | 一致率 | 偶然の基準 | 差 | 音が取れた割合 | 元の譜に対する速さ | 判定 | 途中の無音 |",
             "|---|---|---|---|---|---|---|---|---|---|---|"]
    for r in results:
        m = r.get("melody") or {}
        lines.append(f"| {r['name']} | {r.get('bpm', '-')} | {r['gen_seconds']} 秒 | {r.get('seconds', '-')} 秒 | {m.get('match', 0):.0%} | {m.get('baseline', 0):.0%} | "
                     f"{m.get('margin', 0) * 100:+.0f} | {m.get('coverage', 0):.0%} | {m.get('tempo_ratio', 0):.2f} 倍 | {r.get('verdict', '失敗')} | {', '.join(map(str, r.get('silence_mid', []))) or 'なし'} |")
    with open(os.path.join(out, "report.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n\n聞き比べ(compare.mp3)の順:" + "、".join(r["name"] for r in keep) + "\n")
    print("\n".join(lines))
    print(f"\n残った版 {len(keep)} / {len(results)}。聞き比べ: {os.path.join(out, 'compare.mp3') if parts else 'なし'}")


def chorus_start(score, total):
    """譜の % chorus の印の位置(秒)。なければ全体の 3 割の所。"""
    import melody_match as mm
    ev, _ = mm.parse_abc(score)
    # 印の小節を数える
    bars, seen, cur = 0, None, None
    L = abc_header(score, "L") or "1/8"
    for line in open(score, encoding="utf-8"):
        s = line.strip()
        if s.lower().startswith("% chorus") and seen is None:
            seen = bars
        if s.startswith("V:"):
            cur = s
            continue
        if cur and "voc" in cur.lower() and not s.startswith("%"):
            import re
            t = re.sub(r'"[^"]*"', "", s)
            for b in [x for x in re.split(r"\|+", t) if x.strip()]:
                mZ = re.fullmatch(r"Z(\d*)", b.strip())
                bars += int(mZ.group(1) or 1) if mZ else 1
    if seen is None or not bars:
        return round(total * 0.3, 1)
    return round(total * seen / bars, 1)


if __name__ == "__main__":
    main()
