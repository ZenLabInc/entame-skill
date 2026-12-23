#!/usr/bin/env python3
"""漫画・イラストのページの絵から、同人誌の入稿データ一式を作る。

  python3 doujin.py init  本.json              設定のひな形を書く
  python3 doujin.py build 本.json 出力フォルダ   PDF・お品書き・確認用の絵・点検まで全部
  python3 doujin.py check 出力フォルダ           出来た PDF を読み戻して点検だけする
  python3 doujin.py preview 出力フォルダ         予想図だけ描き直す
  python3 doujin.py video 出力フォルダ           ページがめくれる動画だけ作る
"""
import argparse
import json
import shutil
import sys
import time
from pathlib import Path

try:
    import numpy  # noqa: F401
    import PIL  # noqa: F401
    import pypdf  # noqa: F401
except ImportError as e:
    sys.exit(f"道具が足りません({e.name})。 python3 -m pip install pillow numpy pypdf を実行してください。")

from PIL import Image, ImageDraw

import dj_common as dc
from dj_common import MM, SHEETS, SIZES, Stop, gutter, load_config, paper, plan, px, resolve, save_json, spine_mm
from dj_cover import build_cover, cover_guide, edge_bands, guides, impose
from dj_menu import make_menu
from dj_pages import blank, colophon, colophon_missing, compose, draw_nombre, finish
from dj_pdf import write_pdf

TEMPLATE = {
    "題": "本の題", "サークル名": "サークル名", "判型": "B5", "綴じ": "右綴じ", "製本": "無線綴じ", "色": "グレー", "塗り足しmm": 3,
    "本文": {"フォルダ": "pages"},
    "表紙": {"表1": "cover1.png", "表4": "cover4.png", "題を載せる": False},
    "紙": {"表紙": "ホワイトポスト180kg+PP", "本文": "上質90kg"},
    "奥付": {"発行日": "", "発行者": "", "連絡先": "", "印刷所": ""},
    "お品書き": {"イベント": "", "日付": "", "スペース": "", "ひとこと": "",
             "品": [{"種類": "新刊", "題": "本の題", "値段": None, "説明": ""}], "見本のページ": []},
}


def trim_of(im, W, H, b, dpi):
    x, y = px(b, dpi), px(b, dpi)
    return im.crop((x, y, x + px(W, dpi), y + px(H, dpi)))


def build(args):
    t0 = time.time()
    c = load_config(args.config)
    dc.use_fonts(c)
    W, H = SIZES[c["判型"]]
    b, dpi = c["塗り足しmm"], int(c["解像度dpi"])
    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    pl = plan(c)
    mode = "RGB" if c["色"] == "カラー" else "L"
    notes, asks = [], []
    print(f"{c['題'] or '(題なし)'}:{c['判型']} {c['綴じ']} {c['製本']} 全{pl['total']}ページ(本文 {pl['body_n']})")
    # ---- 1. 本文とノンブル・奥付
    pdir = out / "pages"
    if pdir.exists():
        for f in pdir.glob("p[0-9][0-9][0-9].png"):
            f.unlink()
    pdir.mkdir(exist_ok=True)
    records, trims, shown, guide_items = [], {}, {}, []
    title_rep = title_mask = None
    for p in pl["all"]:
        g = gutter(p["phys"], c["綴じ"])
        rep = {}
        m = mode if p["kind"] not in ("表1", "表2", "表3", "表4") else "RGB"
        if p["src"]:
            cover = p["kind"].startswith("表")
            how = c["表紙"]["合わせ方"] if cover else c["本文"]["ページごと"].get(p["name"], c["本文"]["合わせ方"])
            im, rep = compose(p["src"], W, H, b, dpi, m, how,
                              c["表紙" if cover else "本文"]["元の絵の塗り足しmm"], float(c["安全な範囲mm"]), g)
        elif p["kind"] == "奥付":
            im = colophon(c, p["phys"], W, H, b, dpi, m)
        else:
            im = blank(W, H, b, dpi, m)
        p["rep"] = rep
        if p["kind"] == "表1" and c["表紙"]["題を載せる"] and c["題"]:      # 実際に刷る絵(ページ・一覧・面付け)を全部同じにする
            from dj_title import set_title
            im, title_rep, mk = set_title(im, c, W, H, b, b, dpi)
            title_mask = (mk, 0)
        clean = im
        if p["label"] is not None:
            clean = draw_nombre(im.copy(), c, p, W, H, b, dpi, hidden=False)   # 予想図とお品書き用(隠しノンブルなし)
            im = draw_nombre(im, c, p, W, H, b, dpi)
        if m == "L":
            im, clean = finish(im, c), finish(clean, c)
        shown[p["phys"]] = trim_of(clean, W, H, b, dpi)
        im.save(pdir / f"p{p['phys']:03d}.png", dpi=(dpi, dpi))
        p.update(gutter=g, file=f"pages/p{p['phys']:03d}.png")
        records.append(p)
        trims[p["phys"]] = trim_of(im, W, H, b, dpi)
        guide_items.append((p["phys"], f"{p['label'] if p['label'] is not None else p['name']}", im, rep.get("text_mm", [])))
        if rep:
            print(f"  {p['name']}:{rep['fit']} {rep['note']}(実効 {rep['eff_dpi']:.0f}dpi)")
    images = {p["phys"]: im for (p, (_, _, im, _)) in zip(pl["all"], guide_items)}
    rtl = c["綴じ"] == "右綴じ"
    bil = c["色"] == "2値"
    body_pages = lambda marks: [dict(image=images[p["phys"]], W=W, H=H, b=b, marks=marks, rtl=rtl) for p in pl["body"]]
    files = {}
    if not pl["copy"]:
        if c["トンボ"] != "あり":
            write_pdf(out / "honbun.pdf", body_pages(False), c["題"], bil)
            files["本文"] = "honbun.pdf"
        if c["トンボ"] != "なし":
            write_pdf(out / "honbun_tombo.pdf", body_pages(True), c["題"], bil)
            files["本文(トンボあり)"] = "honbun_tombo.pdf"
    # ---- 2. 表紙
    covers, cov_rep = {}, None
    if c["表紙"]["表1"] or c["表紙"]["表4"]:
        for k in ("表1", "表2", "表3", "表4"):
            if c["表紙"][k] and not resolve(c, c["表紙"][k]).exists():
                raise Stop(f"表紙の絵がありません:{resolve(c, c['表紙'][k])}")
    if pl["copy"]:
        for p in pl["all"]:
            if p["kind"] in ("表1", "表2", "表3", "表4"):
                covers[p["kind"]] = shown[p["phys"]]
        seq = [shown[i] for i in sorted(shown)]
    else:
        if c["表紙"]["表1"] or c["表紙"]["表4"]:
            dcov = max(350, dpi if dpi < 600 else 350)
            im, cov_rep = build_cover(c, W, H, b, dcov, pl["body_n"])
            title_rep = cov_rep.get("title")
            title_mask = cov_rep.pop("_mask", None)
            k = dcov / MM
            sheets = [(im, cov_rep)]
            if c["表紙"]["表2"] or c["表紙"]["表3"]:
                sheets.append(build_cover(c, W, H, b, dcov, pl["body_n"], inside=True))
            for mk, name in ((False, "hyoshi.pdf"), (True, "hyoshi_tombo.pdf")):
                if (mk and c["トンボ"] != "なし") or (not mk and c["トンボ"] != "あり"):
                    write_pdf(out / name, [dict(image=i, W=r["W"], H=H, b=b, marks=mk, folds=r["folds"]) for i, r in sheets], c["題"])
                    files["表紙(トンボあり)" if mk else "表紙"] = name
            im.save(out / "hyoshi.png", dpi=(dcov, dcov))
            cover_guide(c, im, cov_rep, W, H, b, out / "guide_cover.png")
            for i, r in sheets:
                for q, name in ((0, r["order"][0]), (1, r["order"][2])):
                    x = (b + q * (W + r["spine_mm"])) * k
                    covers[name] = i.crop((int(round(x)), px(b, dcov), int(round(x)) + px(W, dcov), px(b, dcov) + px(H, dcov)))
            sp, calc = spine_mm(c, pl["body_n"])
            print(f"  表紙:左から {'・'.join(cov_rep['order'])}/背幅 {sp:.2f}mm")
            if cov_rep.get("spine_note"):
                notes.append(cov_rep["spine_note"])
        else:
            notes.append("表1・表4 の絵が指定されていないので、表紙の PDF は作っていない")
        white = Image.new("RGB", trims[min(trims)].size, "white")
        seq = [covers.get("表1", white), covers.get("表2", white)] + [shown[i] for i in sorted(shown)] + \
              [covers.get("表3", white), covers.get("表4", white)]
        if len(seq) % 2:
            seq.insert(-2, white)
    # ---- 3. コピー本の面付け
    if pl["copy"]:
        name, sw, sh = SHEETS[c["判型"]]
        for long_edge, fn in ((False, "mentsuke_tanpen.pdf"), (True, "mentsuke_chohen.pdf")):
            sheets = impose(c, trims, W, H, dpi, long_edge)
            write_pdf(out / fn, [dict(image=i, W=W * 2, H=H, b=0) for i, *_ in sheets], c["題"])
        files["面付け(短辺綴じ)"], files["面付け(長辺綴じ)"] = "mentsuke_tanpen.pdf", "mentsuke_chohen.pdf"
        (out / "insatsu_tebiki.md").write_text(copy_guide(c, name, sheets), encoding="utf-8")
    # ---- 4. 聞くこと
    for which, name, t in dc.paper_unknown(c):
        asks.append(f"{which}の紙「{name}」の厚さ(仮に {t}mm で計算している。出す印刷所の案内の数字を「紙.{which}の厚さmm」に書く)")
    if c["奥付"]["作る"]:
        miss = colophon_missing(c)
        if miss:
            asks.append("奥付の " + "・".join(miss) + "(コピー本なら印刷所は「自家製本」と出る)" if pl["copy"] else "奥付の " + "・".join(miss))
    # ---- 5. 確認用の一覧
    files["確認の一覧"] = [Path(f).name for f in guides(c, guide_items, W, H, b, out)]
    full = [(f"{p['label']}ページ" if p["label"] is not None else p["name"], images[p["phys"]]) for p in pl["all"]
            if p["rep"] and p["rep"]["reaches"]]
    for f in out.glob("hashi_check*.png"):
        f.unlink()
    files["端の確認"] = [Path(f).name for f in edge_bands(c, full, W, H, b, out)] if full else []
    # ---- 6. お品書き
    if c["お品書き"]["作る"]:
        f, a = make_menu(c, pl, covers, shown, out)
        asks += a
        files["お品書き"] = [Path(x).name for x in f]
    work = out / ".work"
    if work.exists():
        shutil.rmtree(work)
    (work / "seq").mkdir(parents=True)
    if title_mask:
        title_mask[0].save(work / "title_mask.png")
        title_rep["mask_x"], title_rep["mask_dpi"] = title_mask[1], dpi if pl["copy"] else dcov
    h = 1500
    for i, im in enumerate(seq):
        im.convert("RGB").resize((int(W / H * h), h), Image.LANCZOS).save(work / "seq" / f"{i:03d}.jpg", quality=95, subsampling=0)
    conf = {k: v for k, v in c.items() if k != "_raw"}
    tc, tb = paper(c, "表紙"), paper(c, "本文")
    save_json(out / "build.json", dict(config=conf, pages=records, body_n=pl["body_n"], total=pl["total"], need4=pl["need4"],
                                       cover=cov_rep, title=title_rep, paper=dict(表紙=tc, 本文=tb), files=files, notes=notes, asks=asks, dpi=dpi,
                                       seconds=round(time.time() - t0, 1)))
    print(f"  データができた({time.time() - t0:.0f} 秒)。点検する", flush=True)
    res = run_check(out)
    if not args.no_preview:
        run_preview(out)
    if args.video:
        run_video(out, args)
    return res


def copy_guide(c, sheet, sheets):
    rows = "\n".join(f"| {s} 枚目 | {side} | {l} | {r} |" for _, s, side, l, r in sheets)
    n = len(sheets) // 2
    return f"""# コピー本の刷り方({c['判型']}・{c['綴じ']}・{n * 4} ページ → {sheet} 両面 {n} 枚)

| 紙 | 面 | 左 | 右 |
|---|---|---|---|
{rows}

1. 用紙は **{sheet}**、向きは横。倍率は **100%(実際のサイズ)**。「用紙に合わせる」にしない
2. 両面の設定で、使うファイルが変わる
   - 「**短辺綴じ**」(短辺とじ・左右にめくる)→ `mentsuke_tanpen.pdf`
   - 「**長辺綴じ**」しか選べない → `mentsuke_chohen.pdf`(うらの面を 180 度回してある)
3. まず 1 部だけ刷り、二つ折りにして重ねる。1 枚目が外側。ページ順と、うらの上下が逆さになっていないかを見る
4. 合っていたら部数分を刷り、折り目を中綴じ用のホチキスで 2 か所留める
5. 家やお店のコピー機は紙の端の 3〜5mm ほどが刷れない。端まで絵がある頁は白い縁が出る。気になるなら、一回り大きな紙に刷って切る

{dc.NOTICE}
"""


def load_build(out):
    out = Path(out).expanduser().resolve()
    f = out / "build.json"
    if not f.exists():
        raise Stop(f"{out} に build.json がありません。先に build を実行してください。")
    return out, json.loads(f.read_text(encoding="utf-8"))


def run_check(out):
    from dj_check import check
    res = check(out)
    n = res["count"]
    print(f"  点検:OK {n['OK']}・注意 {n['注意']}・NG {n['NG']} → {out / 'report.md'}")
    for r in res["rows"]:
        if r["結果"] != "OK":
            print(f"    [{r['結果']}] {r['項目']}:{r['測った値']}")
    return res


def _seq(out, m):
    fs = sorted((out / ".work" / "seq").glob("*.jpg"))
    if not fs:
        raise Stop("予想図の元の絵がありません。build からやり直してください。")
    tc, tb = m["paper"]["表紙"][0], m["paper"]["本文"][0]
    if m["config"]["製本"] == "コピー本":
        tc = tb
    return [Image.open(f).convert("RGB") for f in fs], tb, tc


def run_preview(out, spread=0):
    from dj_render import stills
    out, m = load_build(out)
    c = m["config"]
    seq, tb, tc = _seq(out, m)
    W, H = SIZES[c["判型"]]
    n = len(seq) // 2
    spread = min(n - 1, max(1, spread or n // 2))
    print("  予想図:" + "・".join(Path(f).name for f in stills(c, seq, W, H, tb, tc, spread, out)))


def last_leaf(m):
    """動画の最後に見せる見開きまでの葉の数。奥付や白ページの見開きでなく、絵のある見開きで止める。"""
    art = [p["phys"] for p in m["pages"] if p["kind"] == "絵"]
    return max(2, max(art) // 2) if art else None


def run_video(out, args):
    from dj_render import video
    out, m = load_build(out)
    c = m["config"]
    seq, tb, tc = _seq(out, m)
    W, H = SIZES[c["判型"]]
    t = time.time()
    work = out / ".work" / "frames"
    f, n = video(c, seq, W, H, tb, tc, out / "mekuri.mp4", work, args.seconds, jobs=args.jobs, last=last_leaf(m))
    if f:
        shutil.rmtree(work)
        print(f"  動画:{f}({time.time() - t:.0f} 秒で書き出し)" + (f"。{n} 枚の紙のうち 11 枚だけをめくる" if n > 11 else ""))
    else:
        print(f"  ffmpeg がないので mp4 にできない。コマの絵は {work} にある")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("init")
    p.add_argument("config")
    p = sp.add_parser("build")
    p.add_argument("config")
    p.add_argument("out")
    p.add_argument("--video", action="store_true", help="ページがめくれる mp4 も作る(1〜数分)")
    p.add_argument("--no-preview", action="store_true", help="予想図を描かない")
    for q in (p, sp.add_parser("video")):
        if q is not p:
            q.add_argument("out")
        q.add_argument("--seconds", type=float, default=10)
        q.add_argument("--jobs", type=int, default=0, help="同時に描くコマの数(既定は CPU の半分)")
    p = sp.add_parser("check")
    p.add_argument("out")
    p = sp.add_parser("preview")
    p.add_argument("out")
    p.add_argument("--spread", type=int, default=0, help="開いて見せる場所(めくった紙の枚数)")
    a = ap.parse_args()
    try:
        if a.cmd == "init":
            f = Path(a.config)
            if f.exists():
                raise Stop(f"もうあります(上書きしません):{f}")
            f.write_text(json.dumps(TEMPLATE, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"書きました:{f}(空の所を埋めてから build)")
        elif a.cmd == "build":
            r = build(a)
            sys.exit(2 if r["count"]["NG"] else 0)
        elif a.cmd == "check":
            r = run_check(load_build(a.out)[0])
            sys.exit(2 if r["count"]["NG"] else 0)
        elif a.cmd == "preview":
            run_preview(a.out, a.spread)
        elif a.cmd == "video":
            run_video(a.out, a)
    except Stop as e:
        sys.exit(f"止まりました:{e}")


if __name__ == "__main__":
    main()
