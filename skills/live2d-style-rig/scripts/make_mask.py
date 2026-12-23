"""描き直す範囲の白黒のマスクを作る(楕円をいくつでも)。
  python3 make_mask.py base.png out_mask.png x0,y0,x1,y1 [x0,y0,x1,y1 ...]
目なら両目を 1 つずつ(まつげの上の端から下まぶたの少し下まで。眉は入れない)、口なら口のまわりを 1 つ。
"""
import sys
from PIL import Image, ImageDraw
w, h = Image.open(sys.argv[1]).size
m = Image.new('L', (w, h), 0); d = ImageDraw.Draw(m)
for b in sys.argv[3:]:
    d.ellipse(tuple(float(v) for v in b.split(',')), fill=255)
m.save(sys.argv[2]); print('ok', sys.argv[2])
