"""rig.json の数字が絵に合っているかを見るための絵を作る。
  python3 preview_rig.py rig.json preview.png
赤:頭の楕円(head の cx・cy・rx・ry)/黄:顔の丸み(head.face)/水色の横線:首の付け根(neck_y)と肩(shoulder_y)
緑がかった所:髪として揺れる所(hair_rgb・hair_tol)/右半分:抜いた後のアルファ(白が残る所)
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import warp_rig as W

rig = json.load(open(sys.argv[1])); d = os.path.dirname(os.path.abspath(sys.argv[1]))
for k in ('base', 'eye_half', 'eye_closed', 'mouth_small', 'mouth_open'):
    if rig.get(k): rig[k] = os.path.join(d, rig[k])
# 差分の絵がまだ無くても確かめられるように、無いものは外す
if rig.get('mouths'):
    rig['mouths'] = [m if os.path.isabs(m) else os.path.join(d, m) for m in rig['mouths']]
    rig['mouths'] = [m for m in rig['mouths'] if os.path.exists(m)]
for k in ('eye_half', 'eye_closed', 'mouth_small', 'mouth_open'):
    if rig.get(k) and not os.path.exists(rig[k]): rig.pop(k)
W.setup(rig, {})
base = Image.open(rig['base']).convert('RGB')
hair = W.G['whair_mid'] + W.G['whair_tip']
ov = np.asarray(base).astype(np.float32)
ov = ov * (1 - np.clip(hair, 0, 1)[..., None] * 0.5) + np.array([60, 255, 120]) * np.clip(hair, 0, 1)[..., None] * 0.5
im = Image.fromarray(ov.clip(0, 255).astype(np.uint8)); dr = ImageDraw.Draw(im)
hd = rig['head']; cx, cy, rx, ry = hd['cx'], hd['cy'], hd['rx'], hd['ry']
dr.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), outline=(255, 0, 0), width=4)
f = hd.get('face', [cx, cy + ry * 0.25, rx * 0.75, ry * 0.7])
dr.ellipse((f[0] - f[2], f[1] - f[3], f[0] + f[2], f[1] + f[3]), outline=(255, 220, 0), width=4)
for y in (hd['neck_y'], rig.get('shoulder_y', hd['neck_y'] + 40)):
    dr.line((0, y, im.width, y), fill=(0, 200, 255), width=3)
a = Image.fromarray((W.G['alpha'] * 255).astype(np.uint8)).convert('RGB')
out = Image.new('RGB', (im.width * 2, im.height)); out.paste(im, (0, 0)); out.paste(a, (im.width, 0))
out.save(sys.argv[2]); print('ok', sys.argv[2])
