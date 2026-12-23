#!/usr/bin/env python3
"""聞き取れなかった行から後ろだけを作り直す(acemusic retake)。前の部分はそのまま残る。

使い方:
  python fix_lines.py --id <曲の ID> --lyrics lyrics.txt --check check/song1.json --out fix/song1 [--tries 3]

やること:いちばん前の「聞き取れない行」の少し手前までを残し、後ろを別の seed で作り直して、もう一度チェックする。
聞き取れない行が減った(同じなら全体の一致率が上がった)ものだけ採用し、次の聞き取れない行へ進む。
出るもの:fix/song1.flac(いちばん良かった曲)・fix/song1.json(試した記録)・fix/song1_check.md(最後のチェック)
曲の ID は、曲を作ったときの JSON の "id"(acemusic list でも見える)。
"""
import argparse, json, os, shutil, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kikitori


def find_acemusic():
    p = os.environ.get("ACEMUSIC_BIN") or shutil.which("acemusic")
    if not p:
        sys.exit("acemusic が見つかりません(PATH に入れるか、ACEMUSIC_BIN に場所を入れる)")
    return p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True)
    ap.add_argument("--lyrics", required=True)
    ap.add_argument("--check", required=True, help="kikitori.py が出した JSON")
    ap.add_argument("--out", required=True)
    ap.add_argument("--tries", type=int, default=3, help="作り直す回数の上限(全部で)")
    ap.add_argument("--mode", default="both")
    a = ap.parse_args()
    ace = find_acemusic()
    cur = json.load(open(a.check, encoding="utf-8"))
    cur_id, cur_file, log, seed = a.id, cur["song"], [], 100
    done_before = 0  # ここより前の行はもう触らない
    for n in range(a.tries):
        bad = [r for r in cur["lines"] if not r["ok"] and r["no"] > done_before]
        if not bad:
            break
        r = bad[0]
        prev_end = max([x["end"] for x in cur["lines"] if x["no"] < r["no"] and x["end"] is not None], default=0.0)
        at = max(prev_end + 0.2, (r["start"] - 0.5) if r["start"] is not None else 0)
        if r["start"] is not None and at > r["start"]:
            at = max(0.0, r["start"] - 0.1)
        seed += 1
        cand = f"{a.out}_try{n + 1}.flac"
        t0 = time.time()
        p = subprocess.run([ace, "retake", cur_id, "--at", f"{at:.1f}", "--seed", str(seed), "--json", "-q", "-o", cand],
                           capture_output=True, text=True)
        sec = round(time.time() - t0, 1)
        if p.returncode != 0 or not os.path.exists(cand):
            log.append({"try": n + 1, "line": r["no"], "at": at, "error": p.stderr[-300:]})
            continue
        new_id = json.loads(p.stdout[p.stdout.index("{"):]).get("id")
        res = kikitori.check(cand, a.lyrics, f"{a.out}_try{n + 1}", a.mode, quiet=True)
        better = (len(res["bad_lines"]), -res["match_rate"]) < (len(cur["bad_lines"]), -cur["match_rate"])
        log.append({"try": n + 1, "line": r["no"], "lyric": r["lyric"], "at": round(at, 1), "seed": seed, "seconds": sec,
                    "before": {"rate": cur["match_rate"], "bad": cur["bad_lines"]},
                    "after": {"rate": res["match_rate"], "bad": res["bad_lines"]}, "adopted": better})
        print(f"{n + 1} 回目:行 {r['no']}「{r['lyric']}」の手前 {at:.1f} 秒から作り直し({sec} 秒)→ 一致率 "
              f"{cur['match_rate'] * 100:.1f}% → {res['match_rate'] * 100:.1f}%、聞き取れない行 {cur['bad_lines']} → {res['bad_lines']}"
              f"{'(採用)' if better else '(不採用)'}")
        if better:
            cur, cur_id, cur_file = res, new_id, cand
            if r["no"] not in res["bad_lines"]:
                done_before = r["no"]
    shutil.copyfile(cur_file, a.out + ".flac")
    final = kikitori.check(a.out + ".flac", a.lyrics, a.out + "_check", a.mode, quiet=True)
    json.dump({"id": cur_id, "file": a.out + ".flac", "match_rate": final["match_rate"], "bad_lines": final["bad_lines"],
               "tries": log}, open(a.out + ".json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"結果:{a.out}.flac  一致率 {final['match_rate'] * 100:.1f}%  聞き取れない行 {final['bad_lines']}  曲の ID {cur_id}")


if __name__ == "__main__":
    main()
