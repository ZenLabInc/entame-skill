#!/usr/bin/env python3
"""1 枚の絵を Nano Banana 3(Gemini API)のレイヤー分解で「背景」「キャラ」「小物」に分け、
2 層アクスタ(後ろの板=背景、前の板=キャラ+小物)の素材にする。

使い方:
  python3 split.py 絵.png 出力フォルダ                 # 見込みの費用を出して止まる(API は呼ばない)
  python3 split.py 絵.png 出力フォルダ --yes           # 実際に API を呼ぶ(有料)
  python3 split.py 絵.png 出力フォルダ --from-dir 既存の層のフォルダ   # API を呼ばず後処理だけ

オプション: --layers 3(背景+キャラ+小物。2 なら背景+キャラだけ) --size 1K|2K
            --frame rounded|circle|rect(後ろの板の形) --thinking high|low

要るもの: Python 3・Pillow・numpy。API を呼ぶときは環境変数 GEMINI_API_KEY(有料のキー)。
"""
import argparse, base64, json, os, sys, time, urllib.request, urllib.error
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# 料金(2026-12 時点の公表値。変わることがある。呼ぶ前に Google の料金ページで確かめる)
# 表示する費用はすべて、この単価と返った枚数・トークン数から出した目安(請求額ではない)
PER_IMG = {"1K": 0.0336, "2K": 0.0504}
THOUGHT_PER_TOKEN = 7.50 / 1_000_000
INPUT_PER_TOKEN = 1.50 / 1_000_000
EST_THOUGHT_TOKENS = 12000   # 試した 2 回で 9,380・10,155 だった
EST_INPUT_TOKENS = 1300
YEN_PER_USD = 155            # 見せるための目安

ASPECTS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"]
API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"


def pick_aspect(w, h):
    r = w / h
    return min(ASPECTS, key=lambda a: abs(np.log(r / (int(a.split(":")[0]) / int(a.split(":")[1])))))


def edge_color(im):
    a = np.asarray(im.convert("RGB"))
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    return tuple(int(v) for v in np.median(border, axis=0))


def pad_to_aspect(im, aspect):
    """足りない側を縁の色で足して API の比にそろえる。戻り値:足した絵と、元の絵のいる箱。"""
    w, h = im.size
    rw, rh = map(int, aspect.split(":"))
    if w / h < rw / rh:
        tw, th = round(h * rw / rh), h
    else:
        tw, th = w, round(w * rh / rw)
    pad = Image.new("RGB", (tw, th), edge_color(im))
    box = ((tw - w) // 2, (th - h) // 2)
    pad.paste(im.convert("RGB"), box)
    return pad, (box[0], box[1], box[0] + w, box[1] + h)


def make_prompt(n):
    p = (f"Split this illustration into {n} separate full-canvas registered layers, same size and position as the original. "
         "Layer 0: the background only, with the character and props removed and the hidden area filled in naturally. "
         "Layer 1: the main character only, on a transparent background, including every hair strand tip. ")
    if n > 2:
        p += f"Layers 2 to {n-1}: each separate prop or foreground object on its own transparent layer. "
    p += "Do not redraw, resize or restyle anything; keep the exact pixels of the original."
    return p


def estimate_usd(layers, size):
    return PER_IMG[size] * layers + EST_THOUGHT_TOKENS * THOUGHT_PER_TOKEN + EST_INPUT_TOKENS * INPUT_PER_TOKEN


def call_api(png_path, aspect, layers, size, thinking, raw_dir):
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        sys.exit("環境変数 GEMINI_API_KEY がない(有料の Gemini API キーを入れる。キーはファイルに書かない)")
    data = base64.b64encode(open(png_path, "rb").read()).decode()
    body = {"model": "gemini-nano-banana-3",
            "input": [{"type": "image", "mime_type": "image/png", "data": data},
                      {"type": "text", "text": make_prompt(layers)}],
            "generation_config": {"thinking_level": thinking},
            "response_format": {"type": "image", "aspect_ratio": aspect, "mime_type": "image/png", "image_size": size}}
    req = urllib.request.Request(API_URL, data=json.dumps(body).encode(),
                                 headers={"x-goog-api-key": key, "Content-Type": "application/json",
                                          "Api-Revision": "2026-05-20"})
    t0 = time.time()
    try:
        r = json.load(urllib.request.urlopen(req, timeout=600))
    except urllib.error.HTTPError as e:
        sys.exit(f"API のエラー HTTP {e.code}: {e.read().decode()[:600]}")
    dt = time.time() - t0
    os.makedirs(raw_dir, exist_ok=True)
    n = 0
    for st in r.get("steps", []):
        for c in st.get("content", []) or []:
            if c.get("type") == "image" and c.get("data"):
                open(os.path.join(raw_dir, f"layer{n}.png"), "wb").write(base64.b64decode(c["data"]))
                n += 1
    u = r.get("usage", {})
    cost = n * PER_IMG[size] + u.get("total_thought_tokens", 0) * THOUGHT_PER_TOKEN + u.get("total_input_tokens", 0) * INPUT_PER_TOKEN
    info = {"seconds": round(dt, 1), "images": n, "usage": u, "cost_usd_est": round(cost, 4), "status": r.get("status")}
    json.dump(info, open(os.path.join(raw_dir, "usage.json"), "w"), ensure_ascii=False, indent=1)
    return info


def redraw_pct(L, src, sc=1.0):
    """層 L の不透明な所で、元の絵 src と大きく(40 より)違う画素の割合(%)。
    sc<1 のときは API が返した大きさに縮めて数える(引き伸ばしたぼけを数えない。check.py と同じ数え方)。"""
    if sc < 0.999:
        size = (round(src.width * sc), round(src.height * sc))
        L, src = L.resize(size, Image.LANCZOS), src.resize(size, Image.LANCZOS)
    a = np.asarray(L, np.float32)
    o = np.asarray(src, np.float32)
    m = a[..., 3] > 230
    if not m.any():
        return 0.0
    d = None
    for dy in (-1, 0, 1):          # 1 画素のずれは許す(細い線がずれただけで数えない)
        for dx in (-1, 0, 1):
            e = np.abs(a[..., :3] - np.roll(np.roll(o, dy, 0), dx, 1)).max(axis=2)
            d = e if d is None else np.minimum(d, e)
    return float((d[m] > 40).mean() * 100)


def frame_mask(size, kind, inset_ratio=0.03):
    w, h = size
    m = Image.new("L", (w * 4, h * 4), 0)
    d = ImageDraw.Draw(m)
    i = int(min(w, h) * inset_ratio) * 4
    box = (i, i, w * 4 - i, h * 4 - i)
    if kind == "circle":
        r = min(w, h) * 2 - i
        cx, cy = w * 2, h * 2
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    elif kind == "rect":
        d.rectangle(box, fill=255)
    else:
        d.rounded_rectangle(box, radius=int(min(w, h) * 0.08) * 4, fill=255)
    return m.resize((w, h), Image.LANCZOS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inp"); ap.add_argument("out")
    ap.add_argument("--layers", type=int, default=None, help="頼む層の数(既定 3)。--from-dir のときは、その層を作ったときに頼んだ数")
    ap.add_argument("--size", default="1K", choices=list(PER_IMG))
    ap.add_argument("--frame", default="rounded", choices=["rounded", "circle", "rect"])
    ap.add_argument("--thinking", default="high")
    ap.add_argument("--props", default="auto", choices=["auto", "front", "back"],
                    help="小物を前の板と後ろの板のどちらに載せるか。auto=元の絵でキャラより手前に写っている物(手に持つ物など)は前、それ以外(家具・柵・床など)は後ろ")
    ap.add_argument("--no-restore", action="store_true", help="仕上げ(元の絵の画素に戻す)をしない。API が返した層をそのまま使う")
    ap.add_argument("--from-dir")
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()

    asked = a.layers if a.layers else (None if a.from_dir else 3)
    os.makedirs(a.out, exist_ok=True)
    src = Image.open(a.inp).convert("RGB")
    aspect = pick_aspect(*src.size)
    pad, box = pad_to_aspect(src, aspect)
    pad.save(os.path.join(a.out, "input_padded.png"))
    print(f"入力 {src.size[0]}x{src.size[1]} → 比 {aspect} にそろえた {pad.size[0]}x{pad.size[1]}")

    info = {}
    if a.from_dir:
        raw = a.from_dir
        print(f"API を呼ばず、{raw} の層を使う")
        u = os.path.join(raw, "usage.json")
        if os.path.exists(u):
            info = json.load(open(u))
    else:
        est = estimate_usd(asked, a.size)
        worst = estimate_usd(asked + 2, a.size)
        print(f"見込みの費用:約 ${est:.3f}(約 {est * YEN_PER_USD:.0f} 円)。"
              f"頼んだより多い層が返ると最大で約 ${worst:.3f}(約 {worst * YEN_PER_USD:.0f} 円)。料金は変わることがある")
        if not a.yes:
            print("API はまだ呼んでいない。費用に納得したら --yes を付けてもう一度実行する")
            return
        raw = os.path.join(a.out, "raw")
        info = call_api(os.path.join(a.out, "input_padded.png"), aspect, asked, a.size, a.thinking, raw)

    files = sorted((f for f in os.listdir(raw) if f.startswith("layer") and f.endswith(".png")),
                   key=lambda f: int("".join(c for c in f if c.isdigit()) or 0))   # layer10 を layer2 より後に
    if not files:
        sys.exit(f"{raw} に layer*.png がない(API が絵を返さなかった。usage.json の status を見る)")
    layers = []
    raw_size = Image.open(os.path.join(raw, files[0])).size
    print(f"返ってきた層の大きさ {raw_size[0]}x{raw_size[1]}(元の大きさに戻す)")
    ld = os.path.join(a.out, "layers"); os.makedirs(ld, exist_ok=True)
    for f in os.listdir(ld):   # 前の回の残り(層の数が違うと混ざる)を消す
        if f.endswith(".png"):
            os.remove(os.path.join(ld, f))
    for i, f in enumerate(files):
        L = Image.open(os.path.join(raw, f)).convert("RGBA").resize(pad.size, Image.LANCZOS).crop(box)
        L.save(os.path.join(ld, f"layer{i}.png"))
        layers.append(L)
    print(f"層の数 {len(layers)}(頼んだ数 {asked if asked else '不明'})")
    # 背景 = いちばん不透明な面積が広い層(ふつうは先頭。違ったら並べ替える)
    cover = [float((np.asarray(L.getchannel("A")) > 200).mean()) for L in layers]
    bi = int(np.argmax(cover))
    if bi != 0:
        print(f"注意:先頭の層が背景ではなかった(layer{bi} が背景らしい)。並べ替えた")
        layers.insert(0, layers.pop(bi))
        for i, L in enumerate(layers):
            L.save(os.path.join(ld, f"layer{i}.png"))
    if cover[bi] < 0.95:
        print(f"注意:背景の層に透明な所がある(不透明 {cover[bi]*100:.0f}%)。後ろの板に穴があく")

    # 小物を前と後ろに振り分ける(auto:元の絵でキャラより手前に写っている物だけ前の板へ)
    o = np.asarray(src, np.float32)
    C = np.asarray(layers[1], np.float32) if len(layers) > 1 else None
    to_front, to_back = layers[1:2], []
    for i, L in enumerate(layers[2:], start=2):
        P = np.asarray(L, np.float32)
        if a.props == "front":
            to_front.append(L); continue
        if a.props == "back":
            to_back.append(L); continue
        ov = (P[..., 3] > 200) & (C[..., 3] > 200)
        if ov.sum() < 30:
            where, why = "back", "キャラと重なっていない"
        else:
            dp = np.abs(P[..., :3] - o).max(axis=2)[ov]
            dc = np.abs(C[..., :3] - o).max(axis=2)[ov]
            front_share = float((dp < dc).mean())
            where = "front" if front_share > 0.5 else "back"
            why = f"重なる所の {front_share * 100:.0f}% で元の絵が小物のほうに近い" if where == "front" else \
                  f"重なる所で元の絵がキャラのほうに近い(小物はキャラの後ろ。小物の色の近さ {front_share * 100:.0f}%)"
        (to_front if where == "front" else to_back).append(L)
        if where == "back" and ov.sum() > 0.05 * max((P[..., 3] > 200).sum(), 1) and redraw_pct(L, src) > 8:
            print(f"注意:layer{i} はキャラと重なるのに、元の絵と大きく違う(描き直された持ち物かもしれない)。"
                  "手に持つ物なら --props front を試すか、作り直す")
        print(f"layer{i} → {'前' if where == 'front' else '後ろ'}の板({why}。--props front/back で変えられる)")

    front = Image.new("RGBA", src.size, (0, 0, 0, 0))
    for L in to_front:
        front.alpha_composite(L)
    back = layers[0].copy()
    for L in to_back:
        back.alpha_composite(L)

    if not a.no_restore:
        # 仕上げ 1:前の板の色を、元の絵とほぼ同じ所だけ元の画素に戻す(1K で返った絵のぼけを取る。描き直された所は戻さない)
        f = np.asarray(front, np.float32)
        same = (np.abs(f[..., :3] - o).max(axis=2) < 40) & (f[..., 3] > 230)
        w = np.asarray(Image.fromarray((same * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)), np.float32)[..., None] / 255
        f[..., :3] = f[..., :3] * (1 - w) + o * w
        # 仕上げ 0:透明な所に残る、ほぼ透明な点(透明度 1〜23)を 0 にする(カットパスを作る道具が拾わないように)
        faint = (f[..., 3] > 0) & (f[..., 3] < 24)
        f[..., 3][faint] = 0
        front = Image.fromarray(f.astype(np.uint8), "RGBA")
        print(f"仕上げ:前の板の、ほぼ透明な点 {int(faint.sum())} 画素を透明にした")
        # 仕上げ 2:後ろの板は、前の板から少し離れた外側だけ元の絵に戻す(消えた影・描き直された背景が戻る)。
        # 前の板の裏とそのまわりは API が埋めた絵を使う(元の絵のキャラの縁が後ろの板に写らないように)
        sc = min(1.0, raw_size[0] / pad.size[0])
        redrawn = [i for i, L in enumerate(to_front, start=1) if redraw_pct(L, src, sc) > 8]
        if redrawn:
            print("仕上げ 2 はしない:前の板の物が描き直されていて(元の絵と大きく違う画素が 8% より多い)、"
                  "元の絵に戻すと後ろの板に元の形が写るため")
        else:
            fa = Image.fromarray(((np.asarray(front.getchannel("A")) > 40) * 255).astype(np.uint8))
            r = max(4, min(src.size) // 60)
            hole = fa.filter(ImageFilter.GaussianBlur(r * 2)).point(lambda v: 255 if v > 4 else 0)   # 2r ほど広げる
            hole = hole.filter(ImageFilter.GaussianBlur(r))                                          # 境目をぼかす
            hw = np.asarray(hole, np.float32)[..., None] / 255
            b = np.asarray(back.convert("RGB"), np.float32)
            back = Image.fromarray(np.clip(b * hw + o * (1 - hw), 0, 255).astype(np.uint8)).convert("RGBA")
        print(f"仕上げ:前の板の {same.mean() / max((f[..., 3] > 230).mean(), 1e-6) * 100:.0f}% を元の画素に戻した"
              + ("" if redrawn else "。後ろの板は前の板から離れた所を元の絵に戻した") + "(--no-restore で止められる)")

    front.save(os.path.join(a.out, "front.png"))
    back.putalpha(frame_mask(src.size, a.frame))
    back.save(os.path.join(a.out, "back.png"))

    u = info.get("usage", {})
    if info:
        print(f"かかった秒数 {info.get('seconds')} / 思考トークン {u.get('total_thought_tokens')} / "
              f"入力トークン {u.get('total_input_tokens')}")
        print(f"費用の目安 約 ${info.get('cost_usd_est')}(約 {float(info.get('cost_usd_est') or 0) * YEN_PER_USD:.0f} 円)"
              "。返った絵の枚数とトークン数から出した目安で、実際の請求額ではない(実際の請求は Google の画面で確認する)")
    json.dump({"input": os.path.abspath(a.inp), "aspect": aspect, "box": box, "padded_size": pad.size, "raw_size": raw_size, "layers_asked": asked,
               "layers_got": len(layers), "frame": a.frame, "props": a.props, "props_back": len(to_back), "restore": not a.no_restore, "api": info},
              open(os.path.join(a.out, "split.json"), "w"), ensure_ascii=False, indent=1)
    print("書き出した:front.png(前の板)・back.png(後ろの板)・layers/・split.json")


if __name__ == "__main__":
    main()
