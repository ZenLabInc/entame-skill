#!/usr/bin/env python3
"""単色の背景で描いたキャラの絵から背景を抜き、透過 PNG(セル)にする。

  python3 key_bg.py in.png out.png [--lo 28 --hi 70] [--no-holes] [--choke 1] [--check check.png]

背景の色は画像の縁から拾う(緑でも青でも灰色でもよい。キャラに使っていない色にする)。
- 縁とつながった背景を抜く。髪と首のあいだのような「囲まれた背景」も、背景の色にごく近ければ抜く(--no-holes で止める)
- 縁を 1 画素内側へ削る(--choke 0 で止める。細い髪の先は少しやせる)
- 縁の半透明の所は、混ざった背景の色を引いて元の色に戻す(抜け残りの色を減らす)
- --check を付けると、赤紫の地に重ねた絵を書き出す。抜け残り・抜けすぎを目で確かめる
要るもの: Python 3、Pillow、numpy
"""
import argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def key(src, dst, lo=28.0, hi=70.0, holes=True, choke=1):
    im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    H, W = im.shape[:2]
    edge = np.concatenate([im[:6].reshape(-1, 3), im[-6:].reshape(-1, 3),
                           im[:, :6].reshape(-1, 3), im[:, -6:].reshape(-1, 3)])
    bg = np.median(edge, axis=0)
    d = np.sqrt(((im - bg) ** 2).sum(-1))            # 背景の色からの距離
    soft = np.clip((d - lo) / (hi - lo), 0, 1)       # 0=背景 1=人物
    m = Image.fromarray(((d < hi) * 255).astype(np.uint8)).copy()
    seeds = [(x, 0) for x in range(0, W, 8)] + [(x, H - 1) for x in range(0, W, 8)] + \
            [(0, y) for y in range(0, H, 8)] + [(W - 1, y) for y in range(0, H, 8)]
    if holes:                                        # 囲まれた背景:背景の色に近い画素が 3×3 でまとまっている所から広げる(髪の束のすき間の細い所も)
        core = np.asarray(Image.fromarray(((d < lo * 1.3) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 0
        ys, xs = np.nonzero(core[::2, ::2])
        seeds += [(int(x) * 2, int(y) * 2) for x, y in zip(xs, ys)]
    for x, y in seeds:
        if m.getpixel((x, y)) == 255:
            ImageDraw.floodfill(m, (x, y), 128, thresh=0)
    conn = np.asarray(m) == 128                      # 背景とみなす範囲
    a = Image.fromarray((np.where(conn, soft, 1.0) * 255).astype(np.uint8))
    for _ in range(choke):                           # 縁を 1 画素ずつ内側へ削る(輪郭の線に混ざった背景の色を落とす)
        a = a.filter(ImageFilter.MinFilter(3))
    a = np.asarray(a.filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255.0
    # 縁のすぐ内側(3 画素)に残った、背景の色に近い画素を消す(髪のまとまりの境目などに残る細い筋)
    out_m = Image.fromarray(((a < 0.5) * 255).astype(np.uint8))
    for _ in range(3): out_m = out_m.filter(ImageFilter.MaxFilter(3))
    band = (np.asarray(out_m) > 0) & (a >= 0.5)
    a = np.where(band, a * np.clip((d - lo) / (hi * 1.6 - lo), 0, 1), a)
    # 半透明の縁から背景の色を引く(見えている色 = 元の色×a + 背景×(1-a))
    aa = np.clip(a, 0.25, 1)[..., None]
    rgb = np.where(a[..., None] < 0.999, (im - bg * (1 - aa)) / aa, im).clip(0, 255)
    out = np.dstack([rgb, a[..., None] * 255]).clip(0, 255).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(dst)
    return bg, float((a > 0.5).mean())


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='単色の背景を抜いて透過 PNG にする')
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--lo', type=float, default=28, help='これより背景の色に近い所は完全に抜く')
    ap.add_argument('--hi', type=float, default=70, help='これより遠い所は完全に残す')
    ap.add_argument('--no-holes', action='store_true', help='囲まれた背景(髪と首のあいだ等)を抜かない')
    ap.add_argument('--choke', type=int, default=1, help='縁を内側へ削る画素数')
    ap.add_argument('--check', help='赤紫の地に重ねた確かめ用の絵を書き出す')
    a = ap.parse_args()
    bg, cover = key(a.src, a.dst, a.lo, a.hi, not a.no_holes, a.choke)
    if max(bg) - min(bg) < 40:
        print('注意: 背景が白・灰色・黒に近い色です。白目・光の点・白い服・銀髪が一緒に抜けたり、髪のすき間に背景が残ったりします。'
              'キャラに使っていない濃い色(緑・青・赤紫)の単色背景で描き直すのが確実です')
    print(f'背景の色 RGB={tuple(int(v) for v in bg)}  人物が占める割合={cover:.0%}  → {a.dst}')
    if a.check:
        im = Image.open(a.dst); base = Image.new('RGBA', im.size, (255, 0, 255, 255)); base.alpha_composite(im)
        base.convert('RGB').save(a.check); print(f'確かめる絵 → {a.check}')
