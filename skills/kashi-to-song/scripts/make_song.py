#!/usr/bin/env python3
"""歌詞と曲の説明から、ACE Music V1 Flash(acemusic)で 1 曲作る。

使い方:
  python3 make_song.py --lyrics lyrics.txt --desc "Bright J-pop, 128 BPM, Japanese-language vocals, ..." \
      --duration 120 --seed 1 --out out/song1

出るもの(--out が out/song1 のとき):
  out/song1.flac       作ったままの音(48kHz ステレオ)
  out/song1.wav        音量をそろえた音(-14 LUFS・山 -1 dBTP・48kHz)
  out/song1.mp3        同じ音の mp3(192kbps。聞く・送る用)
  out/song1.json       かかった秒数・できた長さ・モデルが立てた計画(BPM・調)・seed
標準のライブラリだけで動く。acemusic は PATH か、環境変数 ACEMUSIC_BIN で場所を渡す。
"""
import argparse, json, os, shutil, subprocess, sys, time


def find_acemusic():
    p = os.environ.get("ACEMUSIC_BIN") or shutil.which("acemusic")
    if not p:
        for c in ("~/.local/bin/acemusic", "~/.acemusic/bin/acemusic"):
            c = os.path.expanduser(c)
            if os.path.exists(c):
                p = c
                break
    if not p:
        sys.exit("acemusic が見つかりません。SKILL.md の「入れ方」を見て入れるか、ACEMUSIC_BIN に場所を入れてください。")
    return p


def service_busy(ace):
    """サービスがほかの曲を作っている最中なら True。止まっている・分からないときは False。"""
    try:
        r = subprocess.run([ace, "ps", "--json", "-q"], capture_output=True, text=True, timeout=30)
        d = json.loads(r.stdout[r.stdout.index("{"):])
        return bool(d.get("busy") or d.get("generating"))
    except Exception:
        return False


def wait_idle(ace, limit=900):
    """ほかの曲を作っている間は待つ(作っている最中に投げると失敗し、依頼が待ち行列に残るため)。"""
    t0, told = time.time(), 0
    while service_busy(ace):
        waited = time.time() - t0
        if waited > limit:
            sys.exit(f"ほかの曲が {int(limit // 60)} 分たっても終わりません。`acemusic ps` で状態を見て、終わってからもう一度実行してください。")
        if waited >= told:
            print(f"ほかの曲を作っています。待っています({int(waited)} 秒)", file=sys.stderr, flush=True)
            told += 30
        time.sleep(5)
    if time.time() - t0 > 1:
        time.sleep(3)  # 前の曲の後片付けを少し待つ


def tail_is_abrupt(src):
    """曲の最後 0.3 秒が、中ほどと同じくらい大きい音のまま終わっていたら True(ぶつ切り)。"""
    def vol(args):
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats"] + args + ["-af", "volumedetect", "-f", "null", "-"],
                           capture_output=True, text=True).stderr
        i = r.find("mean_volume:")
        return float(r[i:].split()[1]) if i >= 0 else -99.0
    return vol(["-sseof", "-0.3", "-i", src]) > vol(["-i", src]) - 12


def loudnorm(src, out_base, lufs=-14.0, tp=-1.0, fade=0.0):
    """音量を 2 回測ってそろえる(ffmpeg の loudnorm)。wav と mp3 を出す。fade は最後のフェードアウトの秒数。"""
    f1 = f"loudnorm=I={lufs}:TP={tp}:LRA=11:print_format=json"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", src, "-af", f1, "-f", "null", "-"],
                       capture_output=True, text=True)
    m = json.loads(r.stderr[r.stderr.rindex("{"):r.stderr.rindex("}") + 1])
    f2 = (f"loudnorm=I={lufs}:TP={tp}:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
          f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    if fade:
        d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src],
                                 capture_output=True, text=True).stdout.strip())
        f2 += f",afade=t=out:st={max(0, d - fade):.2f}:d={fade}"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-af", f2, "-ar", "48000", "-c:a", "pcm_s16le",
                    out_base + ".wav"], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", out_base + ".wav", "-c:a", "libmp3lame", "-b:a", "192k",
                    out_base + ".mp3"], check=True)
    return float(m["input_i"]), float(m["input_tp"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lyrics", required=True, help="歌詞のファイル(UTF-8)")
    ap.add_argument("--desc", required=True, help="曲の説明(英語)")
    ap.add_argument("--duration", type=int, default=0, help="長さ(秒)。0 か省くとモデルが歌詞の量から決める(おすすめ)")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--out", required=True, help="出力の名前(拡張子なし)")
    ap.add_argument("--wait", type=int, default=900, help="ほかの曲を作っているとき、空くのを待つ上限(秒)")
    ap.add_argument("--bpm", type=int, default=None, help="テンポを固定する(説明に書くだけだと、倍の速さになることがある)")
    ap.add_argument("--language", default="ja", help="歌の言語を固定する(ja・en など。空文字で固定しない)")
    a = ap.parse_args()

    TAGS = ("[Intro]", "[Verse]", "[Pre-Chorus]", "[Chorus]", "[Bridge]", "[Outro]", "[Instrumental]")
    if not os.path.isfile(a.lyrics):
        sys.exit(f"歌詞のファイルが見つかりません: {a.lyrics}(いまのフォルダ: {os.getcwd()})")
    text = open(a.lyrics, encoding="utf-8").read()
    used = [l.strip() for l in text.splitlines() if l.strip().startswith("[")]
    if not used:
        print("注意: 歌詞に [Verse] [Chorus] などの札がありません。札を付けると構成が決まりやすくなります。", file=sys.stderr)
    for u in used:
        if u not in TAGS:
            print(f"注意: 札 {u} は決まった書き方ではありません({' '.join(TAGS)})", file=sys.stderr)

    ace = find_acemusic()
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    flac = a.out + ".flac"
    cmd = [ace, "run", a.desc, "--lyrics-file", os.path.abspath(a.lyrics), "--seed", str(a.seed), "--json", "-q",
           "-o", os.path.abspath(flac)]
    if a.duration:
        cmd += ["--duration", str(a.duration)]
    plan_lines = []
    if a.bpm:
        plan_lines.append(f"bpm: {a.bpm}")
    if a.language:
        plan_lines.append(f"language: {a.language}")
    if plan_lines:
        plan = a.out + ".plan.txt"
        with open(plan, "w", encoding="utf-8") as f:
            f.write("\n".join(plan_lines) + "\n")
        cmd += ["--plan", os.path.abspath(plan)]
    wait_idle(ace, a.wait)
    t0 = time.time()
    r = subprocess.run(cmd, capture_output=True, text=True)
    sec = time.time() - t0
    if r.returncode != 0 or not os.path.exists(flac):
        err = (r.stderr or "").strip()
        sys.stderr.write(err[-2000:] + "\n")
        if "os error 2" in err or "No such file or directory" in err:
            sys.exit("acemusic が失敗しました。考えられる理由:(1) サービスがほかの曲を作っている最中だった"
                     "(このときの依頼はサービスの待ち行列に残り、あとで作られることがあります。`acemusic ps` で NOW が idle になるのを待ち、"
                     "`acemusic list` で同じ題名の曲が増えていないか見てください)(2) 歌詞や出力先のファイルの場所が違う。"
                     "すぐにもう一度投げないでください。")
        sys.exit("acemusic が失敗しました(上のメッセージを見てください)。`acemusic ps` でサービスの状態を確かめてください。")
    try:
        res = json.loads(r.stdout[r.stdout.index("{"):])
    except Exception:
        res = {}
    abrupt = tail_is_abrupt(flac)
    in_i, in_tp = loudnorm(flac, a.out, fade=2.5 if abrupt else 0.0)
    if abrupt:
        print("注意: 曲が大きい音のまま途中で切れています(ぶつ切り)。最後の 2.5 秒をフェードアウトにしました。"
              "歌詞が最後まで入っていなければ、--duration を 15 秒ほど長くして作り直してください。", file=sys.stderr)
    meta = {"file": flac, "wav": a.out + ".wav", "mp3": a.out + ".mp3", "lufs_before": in_i, "true_peak_before": in_tp, "abrupt_end": abrupt, "gen_seconds": round(sec, 1), "seconds": res.get("seconds"),
            "seed": a.seed, "bpm_fixed": a.bpm, "language_fixed": a.language or None, "desc": a.desc, "lyrics": a.lyrics, "plan": res.get("plan"), "id": res.get("id")}
    with open(a.out + ".json", "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    p = meta["plan"] or {}
    print(f"音量: {in_i} LUFS → -14 LUFS にそろえた({a.out}.wav / .mp3)")
    print(f"できた: {flac}  生成 {meta['gen_seconds']} 秒 / 長さ {meta['seconds']} 秒 / 計画 {p.get('bpm')} BPM・{p.get('keyscale')}")


if __name__ == "__main__":
    main()
