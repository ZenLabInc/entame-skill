"""点検そのものの確かめ:正しい入力で全部 OK になり、わざと壊した入力で狙った項目が NG になるか。

  python3 test_tenken.py      (絵の生成は要らない。図形で作った人形を使う。約 10 秒)
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
import pix, tenken

PARTS = [{'name': '髪', 'color': '#c86a30', 'y': [0, .25], 'hair': True, 'length': True}, {'name': '肌', 'color': '#fbdcc0', 'y': [0, .2], 'skin': True, 'views': ['front', 'side']},
         {'name': '上着', 'color': '#1f6f78', 'y': [.15, .65], 'length': True}, {'name': 'ズボン', 'color': '#b88a20', 'y': [.45, .95], 'length': True}, {'name': 'くつ', 'color': '#553322', 'y': [.9, 1]}]


def doll(d, x, y, H, view, coat='#1f6f78', hem=.55, hair=.17, face=True, sleeve=False):
    k = lambda a, b, c, e, f: d.rectangle((x + a * H, y + b * H, x + c * H, y + e * H), f, '#201810', 2)
    n = {'front': 1, 'side': .7, 'back': 1}[view]
    k(-.05, .88, -.005, 1, '#553322'); k(.005, .88, .05, 1, '#553322'); k(-.1 * n, .5, .1 * n, .92, '#b88a20'); k(-.13 * n, .17, .13 * n, hem, coat)
    if sleeve: k(-.095 * n, .17, .095 * n, hem, '#b88a20')      # 背中が消えて、そでだけ残った絵
    d.ellipse((x - .07 * H, y, x + .07 * H, y + hair * H), '#c86a30', '#201810', 2)
    if face and view != 'back': d.ellipse((x - .05 * H, y + .05 * H, x + (.05 if view == 'front' else .01) * H, y + .15 * H), '#fbdcc0', '#201810', 2)


def wide(**kw):
    """3 方向の横長。kw = {'back': {...}} で 1 向きだけ壊す"""
    W = Image.new('RGB', (1500, 1000), 'white'); d = ImageDraw.Draw(W)
    for x, v in ((300, 'front'), (750, 'side'), (1200, 'back')):
        o = {'y': 40, 'H': 900, **kw.get(v, {})}; doll(d, x, o.pop('y'), o.pop('H'), o.pop('view', v), **o)
    return W, d


def face(hair='#c86a30', skin='#fbdcc0', k=1., dy=0):
    I = Image.new('RGB', (400, 400), 'white'); d = ImageDraw.Draw(I); d.rectangle((60, 300, 340, 400), '#1f6f78', '#201810', 2)
    d.ellipse((200 - 130 * k, 40 + dy, 200 + 130 * k, 40 + dy + 270 * k), hair, '#201810', 2); d.ellipse((130, 110, 270, 270), skin, '#201810', 2); return I


def rows(I):
    a = np.asarray(I.convert('RGB'), np.float32); P = pix.people(pix.cut(a)); return tenken.views([p[b[1]:b[3], b[0]:b[2]] for b, p in P], PARTS, [b for b, _ in P], I.size)


def frows(F):
    return tenken.faces({k: pix.cut(np.asarray(i, np.float32)) for k, i in F.items()}, PARTS, {k: k for k in F})


bad = 0


def expect(title, r, want):
    global bad; ng = [x['item'] for x in r if not x['ok']]; ok = (not ng) if want is None else any(want in i for i in ng); bad += not ok
    print(('通過 ' if ok else '失敗 ') + f'{title} … NG={ng or "なし"}' + ('' if want is None else f'(狙い「{want}」)'))


if __name__ == '__main__':
    expect('正しい 3 方向', rows(wide()[0]), None)
    expect('後ろの上着の色が違う', rows(wide(back={'coat': '#7a3f78'})[0]), '上着の色')
    expect('後ろの上着の色が少し違う', rows(wide(back={'coat': '#2f8f98'})[0]), '上着の色')
    expect('横の上着の丈が長い', rows(wide(side={'hem': .68})[0]), '上着の丈')
    expect('後ろの上着が、そでだけ', rows(wide(back={'sleeve': True})[0]), '上着の背中')
    expect('後ろの髪が長い', rows(wide(back={'hair': .25})[0]), '髪の丈')
    expect('横だけ背が低い', rows(wide(side={'y': 130, 'H': 810})[0]), '背の高さ')
    expect('足が切れている', rows(wide(front={'y': 110}, side={'y': 110}, back={'y': 110})[0]), '切れ')
    I, d = wide(); doll(d, 1420, 40, 900, 'side'); expect('4 人いる', rows(I), '人数')
    expect('後ろに顔がある', rows(wide(back={'view': 'front'})[0]), '向き')
    N = {k: face() for k in ('普通', '喜', '怒', '哀', '驚', '照')}
    expect('正しい表情 6 つ', frows(N), None)
    expect('怒だけ髪の色が違う', frows({**N, '怒': face(hair='#7a4a90')}), '髪の色')
    expect('照だけ顔全体が赤い', frows({**N, '照': face(skin='#e88878')}), '肌の色')
    expect('驚だけ頭が大きい', frows({**N, '驚': face(k=1.25, dy=-20)}), '頭の大きさ')
    expect('哀だけ頭が切れている', frows({**N, '哀': face(dy=-60)}), '頭の切れ')
    print('全部通過' if not bad else f'失敗 {bad} 件'); sys.exit(bool(bad))
