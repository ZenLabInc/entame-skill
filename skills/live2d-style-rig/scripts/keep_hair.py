"""差分の絵(目を閉じた絵など)で、目にかかった前髪が描き変わってしまった所を、元の絵の前髪に戻す。
  python3 keep_hair.py base.png variant.png mask.png out.png [--hair 58,58,85] [--tol 60] [--keep x0,y0,x1,y1 ...]
--hair は髪の色(R,G,B)。暗い青・黒以外の髪(金・ピンク・茶など)では必ず渡す。
--keep は、描き直しで変わってほしくない小さな印(ほくろ・そばかす・傷・ピアスなど)の範囲。元の絵の画素に戻す。
mask.png は描き直した範囲(白)。元の絵で「髪の色」かつ「範囲の外の髪とつながっている」画素だけを戻す(黒目のような、範囲の中に閉じた暗い所は戻さない)。
"""
import argparse
import numpy as np
from PIL import Image, ImageFilter, ImageChops
ap = argparse.ArgumentParser(); ap.add_argument('base'); ap.add_argument('variant'); ap.add_argument('mask'); ap.add_argument('out')
ap.add_argument('--hair', default=None); ap.add_argument('--tol', type=float, default=60); ap.add_argument('--keep', nargs='*', default=[])
a = ap.parse_args()
S = Image.open(a.base).convert('RGB'); V = Image.open(a.variant).convert('RGB')
s = np.asarray(S).astype(np.float32)
if a.hair:
    hc = np.array([float(v) for v in a.hair.split(',')])
    hair = np.sqrt(((s - hc) ** 2).sum(2)) < a.tol
else:
    lum = s.mean(2); hair = (lum < 95) & (s[..., 2] > s[..., 0] + 5)
M = Image.open(a.mask).convert('L')
inside = np.asarray(M.filter(ImageFilter.MaxFilter(9))) > 0
H = Image.fromarray(hair.astype(np.uint8) * 255)
cur = Image.fromarray((hair & ~inside).astype(np.uint8) * 255)
for _ in range(200):
    nxt = ImageChops.multiply(cur.filter(ImageFilter.MaxFilter(3)), H)
    if np.array_equal(np.asarray(nxt), np.asarray(cur)): break
    cur = nxt
prot = cur.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
out = Image.composite(S, V, prot)
from PIL import ImageDraw
for b in a.keep:
    km = Image.new('L', S.size, 0); ImageDraw.Draw(km).ellipse(tuple(float(v) for v in b.split(',')), fill=255)
    out = Image.composite(S, out, km.filter(ImageFilter.GaussianBlur(2)))
out.save(a.out); print('ok', a.out)
