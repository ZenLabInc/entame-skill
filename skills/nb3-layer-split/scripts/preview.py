#!/usr/bin/env python3
"""2 層アクスタ(後ろの板=背景、前の板=キャラ)の仕上がりの予想図を、斜めから見た形で描く。Pillow と numpy だけ。

使い方: python3 preview.py 出力フォルダ   (split.py が書いた front.png と back.png を読む)
        [--gap 0.18](板のすき間。絵の高さに対する割合) [--yaw 28](斜めの角度)
書き出すもの: preview.png
"""
import argparse, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--gap", type=float, default=0.18)
ap.add_argument("--yaw", type=float, default=32)
ap.add_argument("--pitch", type=float, default=16)
ap.add_argument("--width", type=int, default=1600)
a = ap.parse_args()

front = Image.open(os.path.join(a.out, "front.png")).convert("RGBA")
back = Image.open(os.path.join(a.out, "back.png")).convert("RGBA")
W, H = back.size
T = max(4, round(H * 0.012))           # 板の厚み(絵の画素で)
GAP = H * a.gap
MARGIN = max(6, round(W * 0.02))        # 前の板の、絵のまわりの透明な縁

# ---- 3D から画面へ(右に回して上から見下ろす。透視あり)
yaw, pitch = math.radians(a.yaw), math.radians(a.pitch)
D = H * 2.4                              # 近いほど遠近が強い
CW, CH = a.width, round(a.width * 0.8)
FIT = [1.0, 0.0, 0.0]                    # 画面に収める倍率とずらし(下で決める)


def proj_raw(X, Y, Z):
    x = X * math.cos(yaw) + Z * math.sin(yaw)
    z = -X * math.sin(yaw) + Z * math.cos(yaw)
    y = Y * math.cos(pitch) - z * math.sin(pitch)
    z = Y * math.sin(pitch) + z * math.cos(pitch)
    s = D / (D + z)
    return (x * s, -y * s)


def proj(X, Y, Z):
    x, y = proj_raw(X, Y, Z)
    return (x * FIT[0] + FIT[1], y * FIT[0] + FIT[2])


def coeffs(dst, src):
    """画面の 4 点 dst → 板の画像の 4 点 src の射影変換の係数(PIL の PERSPECTIVE 用)。"""
    A, B = [], []
    for (x, y), (u, v) in zip(dst, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); B.append(v)
    return np.linalg.lstsq(np.array(A, float), np.array(B, float), rcond=None)[0]


def plate_to_screen(img, z):
    """img(幅 W・高さ H の板)を奥行き z に立てて画面に写す。"""
    w, h = img.size
    corners_world = [(-w / 2, h, z), (w / 2, h, z), (w / 2, 0, z), (-w / 2, 0, z)]
    dst = [proj(*p) for p in corners_world]
    src = [(0, 0), (w, 0), (w, h), (0, h)]
    return img.transform((CW, CH), Image.PERSPECTIVE, tuple(coeffs(dst, src)), Image.BICUBIC)


def with_edge(img, z, tint):
    """板の厚み:縁の形を少しずつ奥へずらして重ねる。"""
    al = img.getchannel("A")
    edge = Image.new("RGBA", img.size, tint); edge.putalpha(al.point(lambda v: 255 if v > 20 else 0))
    layer = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    for k in range(6, 0, -1):
        layer.alpha_composite(plate_to_screen(edge, z + T * k / 6))
    layer.alpha_composite(plate_to_screen(img, z))
    return layer


def grow(mask, r):
    """形を r 画素ふくらませる(ぼかして閾値。角が丸くなり、カクカクしない)。"""
    return mask.filter(ImageFilter.GaussianBlur(r)).point(lambda v: 255 if v > 18 else 0).filter(ImageFilter.GaussianBlur(1))


# ---- 前の板:絵のまわりに透明な縁を足し、下に台座へ差す足を付ける
fa = front.getchannel("A").point(lambda v: 255 if v > 40 else 0)
clear = grow(fa, MARGIN)
bb = fa.getbbox() or (0, 0, W, H)
tab = Image.new("L", (W, H), 0)
cx = (bb[0] + bb[2]) / 2; tw = (bb[2] - bb[0]) * 0.35
ImageDraw.Draw(tab).rectangle((cx - tw / 2, bb[3] - MARGIN, cx + tw / 2, H), fill=255)
clear = Image.fromarray(np.maximum(np.asarray(clear), np.asarray(tab)))
fplate = Image.new("RGBA", (W, H), (235, 245, 250, 40)); fplate.putalpha(clear.point(lambda v: v * 40 // 255))
fplate.alpha_composite(front)

# ---- 後ろの板:背景の絵+透明な縁
ba = back.getchannel("A")
bclear = grow(ba.point(lambda v: 255 if v > 128 else 0), MARGIN // 2)
bplate = Image.new("RGBA", (W, H), (235, 245, 250, 40)); bplate.putalpha(bclear.point(lambda v: v * 40 // 255))
bplate.alpha_composite(back)

# ---- 描く
bg = Image.new("RGBA", (CW, CH), (246, 247, 250, 255))
d = ImageDraw.Draw(bg)
for i in range(CH):   # うすいグラデーション
    c = int(250 - 18 * i / CH); d.line([(0, i), (CW, i)], fill=(c, c, c + 3, 255))

zb, zf = GAP / 2, -GAP / 2    # 後ろの板が奥(z が大きい)
# 台座
bw, bh, bd0, bd1 = W * 0.9, H * 0.06, zb + T * 2 + H * 0.05, zf - H * 0.08
# 全部の角が画面の 8 割に収まるように倍率とずらしを決める
pts = [proj_raw(x, y, z) for x in (-W / 2, W / 2) for y in (-bh, H) for z in (bd0, bd1)]
xs_, ys_ = [p[0] for p in pts], [p[1] for p in pts]
FIT[0] = min(CW * 0.84 / (max(xs_) - min(xs_)), CH * 0.86 / (max(ys_) - min(ys_)))
FIT[1] = CW / 2 - (max(xs_) + min(xs_)) / 2 * FIT[0]
FIT[2] = CH / 2 - (max(ys_) + min(ys_)) / 2 * FIT[0] - CH * 0.01
top = [proj(-bw / 2, 0, bd0), proj(bw / 2, 0, bd0), proj(bw / 2, 0, bd1), proj(-bw / 2, 0, bd1)]
frontface = [proj(-bw / 2, 0, bd1), proj(bw / 2, 0, bd1), proj(bw / 2, -bh, bd1), proj(-bw / 2, -bh, bd1)]
side = [proj(bw / 2, 0, bd1), proj(bw / 2, 0, bd0), proj(bw / 2, -bh, bd0), proj(bw / 2, -bh, bd1)]
sh = Image.new("L", (CW, CH), 0)
ImageDraw.Draw(sh).polygon([(x + 25, y + 30) for x, y in top + frontface], fill=120)
bg.paste((0, 0, 0, 255), (0, 0), sh.filter(ImageFilter.GaussianBlur(28)).point(lambda v: int(v * 0.45)))
d = ImageDraw.Draw(bg)
d.polygon(top, fill=(226, 236, 242, 255), outline=(190, 205, 215, 255))
d.polygon(frontface, fill=(200, 214, 224, 255))
d.polygon(side, fill=(185, 200, 212, 255))

bg.alpha_composite(with_edge(bplate, zb, (200, 225, 235, 255)))
# 前の板の影を後ろの板に落とす(光は左上の手前から)
shadow = plate_to_screen(Image.merge("RGBA", [fa.point(lambda v: 0)] * 3 + [fa]), zb - 1)
shadow = shadow.transform(shadow.size, Image.AFFINE, (1, 0, -GAP * 0.10, 0, 1, -GAP * 0.06))
shA = shadow.getchannel("A").filter(ImageFilter.GaussianBlur(8)).point(lambda v: int(v * 0.35))
backmask = plate_to_screen(back, zb).getchannel("A")
shA = Image.fromarray(np.minimum(np.asarray(shA), np.asarray(backmask)))
bg.paste((20, 25, 40, 255), (0, 0), shA)
bg.alpha_composite(with_edge(fplate, zf, (200, 225, 235, 255)))
bg.convert("RGB").save(os.path.join(a.out, "preview.png"))
print("書き出した:", os.path.join(a.out, "preview.png"))
