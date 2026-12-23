#!/usr/bin/env python3
"""歌なしの BGM を、手元の無料のモデル ACE Music V1 Flash(acemusic)で 1 曲作る。曲を持っていないとき用。

使い方:
  python3 make_lofi.py --bpm 78 --seconds 180 --seed 1 -o song/lofi1
  python3 make_lofi.py --desc "Instrumental chill lo-fi jazz, 84 BPM, ..." --bpm 84 --seconds 180 -o song/jazz1

出るもの(-o song/lofi1 のとき):
  song/lofi1.flac   作ったままの音(48kHz ステレオ)
  song/lofi1.json   かかった秒数・長さ・モデルが決めた BPM と調・seed
標準のライブラリだけで動く。acemusic は環境変数 ACEMUSIC_BIN、なければ PATH から探す。
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import time

DEFAULT_DESC = ("Instrumental lo-fi hip hop for studying, {bpm} BPM, warm dusty Rhodes electric piano chords, "
                "soft boom-bap drums with swing, mellow upright-style bass, gentle vinyl crackle, "
                "calm cozy steady mood with no big build-ups, no vocals")


def find_acemusic():
    p = os.environ.get("ACEMUSIC_BIN") or shutil.which("acemusic")
    if not p:
        for c in ("~/.local/bin/acemusic", "~/.acemusic/bin/acemusic"):
            c = os.path.expanduser(c)
            if os.path.exists(c):
                p = c
                break
    if not p or not os.path.exists(p):
        sys.exit("acemusic が見つかりません。SKILL.md の「曲がないとき」を見て入れるか、環境変数 ACEMUSIC_BIN に場所を入れてください。")
    return p


def status(ace):
    try:
        r = subprocess.run([ace, "ps", "--json", "-q"], capture_output=True, text=True, timeout=30)
        return json.loads(r.stdout[r.stdout.index("{"):])
    except Exception:
        return {}


def wait_idle(ace, limit):
    """サービスが止まっていれば起動し、ほかの曲を作っている間は待つ(作っている最中に投げると失敗するため)。"""
    st = status(ace)
    if not st.get("running"):
        print("作曲のサービスを起動します(最初は 1 分ほど)", file=sys.stderr, flush=True)
        subprocess.run([ace, "service", "start"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        st = status(ace)
        if not st.get("running"):
            sys.exit("作曲のサービスを起動できませんでした。`acemusic service start` を実行して、出たメッセージを見てください。")
    t0, told = time.time(), 0
    while True:
        st = status(ace)
        if not (st.get("busy") or st.get("generating")):
            break
        waited = time.time() - t0
        if waited > limit:
            sys.exit(f"ほかの曲が {int(limit // 60)} 分たっても終わりません。`acemusic ps` で状態を見て、終わってからもう一度実行してください。")
        if waited >= told:
            print(f"ほかの曲を作っています。待っています({int(waited)} 秒)", file=sys.stderr, flush=True)
            told += 30
        time.sleep(5)
    if time.time() - t0 > 1:
        time.sleep(3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--desc", default=None, help="曲の説明(英語)。省くと lo-fi hip hop の説明を使う")
    ap.add_argument("--bpm", type=int, default=78, help="テンポ。既定 78")
    ap.add_argument("--seconds", type=int, default=180, help="長さ(秒)。既定 180(ループの区間は曲の中ほどから取るので、長めに作る)")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--key", default=None, help='調を決めたいとき(例: "F major")')
    ap.add_argument("-o", "--out", required=True, help="出力の名前(拡張子なし)")
    ap.add_argument("--wait", type=int, default=900, help="ほかの曲を作っているとき、空くのを待つ上限(秒)")
    a = ap.parse_args()
    if not 30 <= a.seconds <= 600:
        sys.exit("--seconds は 30〜600 にしてください。")

    ace = find_acemusic()
    desc = a.desc or DEFAULT_DESC.format(bpm=a.bpm)
    out = os.path.abspath(a.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    flac = out + ".flac"
    plan = out + ".plan.txt"
    with open(plan, "w", encoding="utf-8") as f:
        f.write(f"bpm: {a.bpm}\n")
        if a.key:
            f.write(f"keyscale: {a.key}\n")
    # 歌なしの指定:歌詞を [Instrumental] の 1 行だけにする
    cmd = [ace, "run", desc, "--lyrics", "[Instrumental]", "--plan", plan, "--duration", str(a.seconds),
           "--seed", str(a.seed), "--json", "-q", "-o", flac]
    wait_idle(ace, a.wait)
    t0 = time.time()
    r = subprocess.run(cmd, capture_output=True, text=True)
    sec = time.time() - t0
    if r.returncode != 0 or not os.path.exists(flac):
        err = (r.stderr or "").strip()
        sys.stderr.write(err[-2000:] + "\n")
        if "os error 2" in err or "No such file or directory" in err:
            sys.exit("acemusic が失敗しました。サービスがほかの曲を作っている最中だった可能性があります。"
                     "すぐに投げ直さず、`acemusic ps` で NOW が idle になってからもう一度実行してください。")
        sys.exit("acemusic が失敗しました(上のメッセージを見てください)。`acemusic ps` でサービスの状態を確かめてください。")
    try:
        res = json.loads(r.stdout[r.stdout.index("{"):])
    except Exception:
        res = {}
    p = res.get("plan") or {}
    meta = {"file": a.out + ".flac", "gen_seconds": round(sec, 1), "seconds": res.get("seconds"), "seed": a.seed,
            "bpm": a.bpm, "desc": desc, "plan_bpm": p.get("bpm"), "plan_key": p.get("keyscale"), "id": res.get("id")}
    with open(out + ".json", "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    try:
        os.remove(plan)
    except OSError:
        pass
    print(json.dumps(meta, ensure_ascii=False, indent=1))
    print(f"できた: {a.out}.flac(作るのに {meta['gen_seconds']} 秒 / 長さ {meta['seconds']} 秒 / {p.get('bpm')} BPM・{p.get('keyscale')})",
          file=sys.stderr)


if __name__ == "__main__":
    main()
