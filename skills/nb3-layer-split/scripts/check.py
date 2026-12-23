#!/usr/bin/env python3
"""split.py の結果を数えて、「この分解はアクスタに使えるか」を OK/注意 の表で出す。

使い方: python3 check.py 出力フォルダ   (split.py と同じフォルダ。元の絵は split.json から読む)
書き出すもの: check.md(表)・check.json(数字)・check.png(元 | 重ね直し | 違う所。赤=消えた影らしい所)

数えるのは API が返した層そのもの(layers/)。仕上げ(元の画素に戻す)の前の素の出来を見るため。
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

BIG = 40          # 1 画素の色の差がこれより大きければ「別の絵になった」と数える(0〜255)

out = sys.argv[1]
meta = json.load(open(os.path.join(out, "split.json")))
src = Image.open(meta["input"]).convert("RGB")
ld = os.path.join(out, "layers")
names = sorted((f for f in os.listdir(ld) if f.endswith(".png")), key=lambda f: int("".join(c for c in f if c.isdigit()) or 0))
L = [Image.open(os.path.join(ld, f)).convert("RGBA") for f in names]
# API が返した大きさで数える(元の大きさに引き伸ばしたぼけを「描き直し」と数えないため)
sc = min(1.0, meta.get("raw_size", src.size)[0] / meta.get("padded_size", src.size)[0])
if sc < 0.999:
    ms = (round(src.width * sc), round(src.height * sc))
    src = src.resize(ms, Image.LANCZOS)
    L = [x.resize(ms, Image.LANCZOS) for x in L]
orig = np.asarray(src, dtype=np.float32)
A = [np.asarray(x, dtype=np.float32) for x in L]
rows = []


def row(name, value, ok, note):
    rows.append({"項目": name, "値": value, "判定": "OK" if ok else "注意", "意味": note})


def near_diff(X, o):
    """色の差。1 画素のずれは許す(細い線・柵・葉が、ずれただけで「描き直し」と数えられないように)。"""
    best = None
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            d = np.abs(X - np.roll(np.roll(o, dy, 0), dx, 1)).max(axis=2)
            best = d if best is None else np.minimum(best, d)
    return best


def changed(i):
    """層 i の不透明な所で、元の絵と大きく違う画素の割合(%)と、色の差の平均。
    隠れていて AI が描き足した所(キャラの後ろの小物の続き・小物の後ろの手など)も数に入る。"""
    m = A[i][..., 3] > 230
    if not m.any():
        return 0.0, 0.0
    d = near_diff(A[i][..., :3], orig)[m]
    return float((d > BIG).mean() * 100), float(d.mean())


# 1. 層の数
if meta.get("layers_asked"):
    row("層の数", f"{len(L)} / 頼んだ {meta['layers_asked']}", len(L) == meta["layers_asked"],
        "頼んだ数と違う。少ないと小物がキャラに混ざる・無い。多いと小物や効果の線が別の層に分かれた(前の板では全部重ねるので困らないことが多い)")
else:
    row("層の数", f"{len(L)}(頼んだ数は不明)", len(L) >= 2, "2 未満だとキャラが分かれていない")

# 前の板(layer1 以降)の形と、そのまわり
fa = np.zeros(orig.shape[:2], np.float32)
for x in A[1:]:
    fa = np.maximum(fa, x[..., 3] / 255)
fmask = Image.fromarray(((fa > 0.5) * 255).astype(np.uint8))
k = max(3, (min(src.size) // 100) * 2 + 1)
rim = np.asarray(fmask.filter(ImageFilter.MaxFilter(k))) > 0     # 前の板+縁の数画素
inner = np.asarray(fmask.filter(ImageFilter.MinFilter(k))) > 0
ys, xs = np.nonzero(fa > 0.5)

# 2. キャラの描き直し
if len(A) > 1:
    p, mad = changed(1)
    row("キャラの描き直し", f"大きく違う画素 {p:.1f}%(色の差の平均 {mad:.1f})", p <= 8,
        "8% 以下ならほぼ元の絵のまま(髪の縁の色が変わる程度)。大きいと顔・服・持ち物が描き直されている")

# 3. 背景の描き直し(キャラと小物の外で、背景の層が元の絵と大きく違う所)
outside = ~rim
if outside.any():
    d0 = np.abs(A[0][..., :3] - orig).max(axis=2)
    bgp = float((d0[outside] > BIG).mean() * 100)
    row("背景の描き直し", f"大きく違う画素 {bgp:.1f}%", bgp <= 5,
        "大きいと、背景の線がずれた・物が描き変わった・影が消えた(split.py の仕上げで、キャラの外は元の絵に戻せる)")

# 4. 影が消えたか:キャラの外(縁を除く)で、全部重ねると元より明るくなる所
comp = L[0].copy()
for x in L[1:]:
    comp.alpha_composite(x)
lum = np.array([0.299, 0.587, 0.114], np.float32)
brighter = ((np.asarray(comp.convert("RGB"), np.float32) @ lum) - (orig @ lum) > 12) & ~rim
if len(ys):
    bbox_area = (ys.max() - ys.min() + 1) * (xs.max() - xs.min() + 1)
    sh = float(brighter.sum() / bbox_area * 100)
    row("消えた影", f"{sh:.1f}%(キャラの箱に対して)", sh <= 1.0,
        "大きいと、足元の影・落ち影がどの層にも無い(check.png の赤)。暗い壁・床が明るく描き替えられた所も数に入る。"
        "仕上げで、前の板から離れた所は後ろの板に元の絵が戻る")

# 5. 背景の層にキャラが残っていないか
if inner.any():
    ghost = float(np.abs(A[0][..., :3][inner] - orig[inner]).mean())
    row("背景の層に残ったキャラ", f"色の差 {ghost:.1f}", ghost >= 15,
        "小さいと、キャラが背景の層から消えていない(後ろの板にもキャラが写る)")

# 6. 小物
for i in range(2, len(A)):
    area = float((A[i][..., 3] > 128).mean() * 100)
    if area < 0.05:
        row(f"小物 layer{i}", f"面積 {area:.2f}%", False, "ほとんど空(小物が見つからなかった・ごく小さい物だけ)")
        continue
    p, mad = changed(i)
    row(f"小物 layer{i} の描き直し", f"大きく違う画素 {p:.1f}%(面積 {area:.1f}%)", p <= 8,
        "大きいと、小物の形・大きさ・向き・色が変わった(元の絵の場所に重ならない)")

diff = np.abs(np.asarray(comp.convert("RGB"), dtype=np.float32) - orig).max(axis=2)
ok = all(r["判定"] == "OK" for r in rows)
res = {"rows": rows, "recompose_big_pct": round(float((diff > BIG).mean() * 100), 2), "all_ok": ok}
json.dump(res, open(os.path.join(out, "check.json"), "w"), ensure_ascii=False, indent=1)
md = "| 項目 | 値 | 判定 | 意味 |\n|---|---|---|---|\n" + "".join(
    f"| {r['項目']} | {r['値']} | {r['判定']} | {r['意味']} |\n" for r in rows)
open(os.path.join(out, "check.md"), "w").write(md)
print(md)
print("まとめ:", "全部 OK" if ok else "注意あり(表の『意味』を読んで、使うか作り直すか決める)")

# 見る用の画像
h = 400; w = round(src.width * h / src.height)
heat = np.stack([np.clip(diff * 3, 0, 255)] * 3, -1).astype(np.uint8)
heat[brighter] = [255, 60, 60]
sheet = Image.new("RGB", (w * 3, h), "white")
for j, im in enumerate([src, comp.convert("RGB"), Image.fromarray(heat)]):
    sheet.paste(im.resize((w, h)), (j * w, 0))
sheet.save(os.path.join(out, "check.png"))
