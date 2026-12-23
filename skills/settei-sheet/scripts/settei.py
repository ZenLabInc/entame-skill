"""キャラの設定画(正面・横・後ろ・表情 6 つ・色見本・身長の目盛り)を 1 枚に組む。

  python3 settei.py draw  chara.json --out DIR [--seeds 1 2 3]   横長 1 枚に 3 方向を描いた候補を作り、点検して並べる
  python3 settei.py pick  chara.json --out DIR --seed 2          選んだ候補を 3 方向に切り分ける
  python3 settei.py faces chara.json --out DIR [--only sad shy --seed 7]   表情を描く(--only で描き直し)
  python3 settei.py check chara.json --out DIR                   機械の点検と、AI が目で見る絵 miru_*.png
  python3 settei.py sheet chara.json --out DIR                   設定画 sheet.png(3840×2160)
  python3 settei.py scene chara.json --out DIR --scenes scenes.json [--only cafe --seed 5]   同じキャラで場面の絵

絵は gen.py(ローカルの Anima と SnapRef)で描く。環境変数は gen.py の先頭を見る。
"""
import argparse, itertools, json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import pix, tenken
import kumi

HERE = Path(__file__).resolve().parent
STYLE = 'flat color, clean lineart, simple white background'
VIEWS = ('front', 'side', 'back')
FACES = {'normal': ('普通', 'gentle calm face, relaxed eyebrows, soft closed-mouth smile, looking at viewer'),
         'joy': ('喜', 'happy, big smile, open mouth, raised eyebrows, looking at viewer'),
         'anger': ('怒', 'angry, frowning, v-shaped eyebrows, glaring, mouth tightly closed, looking at viewer'),
         'sad': ('哀', 'sad, crying, tears on cheeks, raised inner eyebrows, frown, closed mouth, looking at viewer'),
         'surprise': ('驚', 'surprised, wide-eyed, small pupils, raised eyebrows, open mouth, looking at viewer'),
         'shy': ('照', 'shy, light pink blush on cheeks, small wavy smile, looking to the side, slightly raised eyebrows')}


def load(p):
    c = json.loads(Path(p).read_text()); c['_dir'] = Path(p).resolve().parent
    for k in ('name', 'height_cm', 'who', 'look', 'outfit', 'parts'):
        if not c.get(k): sys.exit(f'{p} に {k} がありません(SKILL.md の「キャラのファイル」を見る)')
    return c


def gen(jobs, out, name):
    f = out / f'jobs_{name}.json'; f.write_text(json.dumps(jobs, ensure_ascii=False, indent=1))
    r = subprocess.run([sys.executable, str(HERE / 'gen.py'), '--batch', str(f)])
    if r.returncode: sys.exit('絵の生成で止まりました(上の文を見てください)')


def source(c):
    return [str((c['_dir'] / c['image']).resolve())] if c.get('image') else None


def turn_prompt(c):
    return ('character turnaround, reference sheet, multiple views, front view, side view, back view, full body, standing straight, feet together, arms at sides, '
            f'same character, same outfit, {STYLE}, {c["who"]}, {c["look"]}, {c["outfit"]}. '
            'Three full-body views of the same person side by side: front view on the left, side profile view in the middle, back view on the right.')


def split(path, parts):
    """横長の 1 枚 → 切り抜いた 3 方向(左から正面・横・後ろ)と箱。
    同じ向きが余分に描かれて 4〜5 人になることがある。そのときは、点検の NG がいちばん少ない 3 人の組を使う"""
    P = pix.people(pix.cut(pix.rgb(path))); size = Image.open(path).size
    v, b = [p[b[1]:b[3], b[0]:b[2]] for b, p in P], [b for b, _ in P]
    if 3 < len(P) < 6:
        def rank(t):
            ng = [x['item'] for x in tenken.views([v[i] for i in t], parts, [b[i] for i in t], size) if not x['ok']]
            return sum('向き' in i for i in ng), len(ng)      # 正面・横・後ろがそろう組が先
        best = min(itertools.combinations(range(len(P)), 3), key=rank)
        print(f'{Path(path).name}: {len(P)} 人描かれている。左から {"・".join(str(i + 1) for i in best)} 人目を使う'); v, b = [v[i] for i in best], [b[i] for i in best]
    return v, b, size


def tidy(rgba, pad=24):
    """足元と頭に余白を付けた透過の絵"""
    h, w = rgba.shape[:2]; o = np.zeros((h + pad * 2, w + pad * 2, 4), np.float32); o[pad:pad + h, pad:pad + w] = rgba; return o


def on_white(rgba):
    a = rgba[..., 3:] / 255; return Image.fromarray((rgba[..., :3] * a + 255 * (1 - a)).astype(np.uint8))


def cmd_draw(c, a, out):
    (out / 'cand').mkdir(parents=True, exist_ok=True); jobs = []
    for s in a.seeds:
        j = {'prompt': turn_prompt(c), 'out': str(out / f'cand/{s}.png'), 'size': [1536, 1024], 'seed': s}
        if source(c): j['ref'] = source(c)
        jobs.append(j)
    gen(jobs, out, 'draw'); rows = []
    for f in sorted((out / 'cand').glob('[0-9]*.png'), key=lambda p: int(p.stem)):
        v, boxes, size = split(f, c['parts']); r = tenken.views(v, c['parts'], boxes, size); rows.append((f, r))
        ng = [x for x in r if not x['ok']]
        print(f'候補 {f.stem}: ' + ('機械の点検は全部 OK' if not ng else f'NG {len(ng)} 件 … ' + ' / '.join(x['item'] + ' ' + x['value'] for x in ng)))
    kumi.board([(f'候補 {f.stem}  NG {sum(not x["ok"] for x in r)}', Image.open(f)) for f, r in rows], out / 'miru_cand.png', cols=2, w=1200)
    print(f'見る絵: {out / "miru_cand.png"}  → よいものを選び pick --seed N')


def face_ref(c, f, out):
    """表情の参照にする、頭から胸までの絵。服の色も移るよう、頭の高さの 2.3 倍を切り出す(子どもは頭が大きいので、身長の割合では決めない)"""
    H = f.shape[0]; hd = kumi.head_of(f, pix.refine(c['parts'], f)) or 1 / 7
    if c.get('heads'): hd = 1 / c['heads']
    s = int(H * min(.27, max(.125, hd)) * 2.3); pad = int(s * .16); al = f[:int(H * .1), :, 3] > 40; xs = np.where(al.any(0))[0]; cx = int((xs[0] + xs[-1]) / 2)
    I = Image.new('RGB', (s, s), 'white'); I.paste(on_white(f), (s // 2 - cx, pad)); I.resize((896, 896), Image.LANCZOS).save(out / 'face_ref.png')


def cmd_pick(c, a, out):
    big = out / 'turn.png'; Image.open(out / f'cand/{a.seed}.png').save(big)
    v, boxes, size = split(big, c['parts'])
    if len(v) != 3: sys.exit(f'{len(v)} 人に分かれました。別の候補で pick し直してください')
    big.with_name('views.json').write_text(json.dumps({'seed': a.seed, 'boxes': boxes, 'size': size}))
    (out / 'cut').mkdir(exist_ok=True)
    for n, p in zip(VIEWS, v): pix.save(tidy(p), out / f'cut/{n}.png')
    face_ref(c, v[0], out)
    print(f'3 方向: {out}/cut/front.png side.png back.png\n正面の絵に多い色(chara.json の parts の color と y を、この色と場所に合わせて直す)')
    for h, w, t, b, _ in pix.colors(v[0], 14): print(f'  {h}  広さ {w:4.1f}%  上から {t:.2f}〜{b:.2f}')


def dist(a, h):
    """絵の各画素と色 h の見た目の差(暗さの差は軽く見る)"""
    L, t = pix.lab(a), pix.lab(pix.hex2rgb(h)); return np.sqrt(((L[..., 0] - t[0]) * .5) ** 2 + (L[..., 1] - t[1]) ** 2 + (L[..., 2] - t[2]) ** 2)


def grow(m, r):
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(r * 2 + 1))) > 127


def face_mask(c, base, front):
    """お手本の絵の中で、描き替えてよい所(顔の肌・目・まゆ・口)。髪・えり・耳は入れない"""
    ps = pix.refine(c['parts'], front); sk = next((q['color'] for q in ps if q.get('skin')), None); hr = next((q['color'] for q in ps if q.get('hair')), None)
    if not sk: sys.exit('parts に肌("skin": true)がありません')
    S = base.shape[0]; top, hh = S * .16, S / 2.3; chin = top + hh; yy, xx = np.mgrid[:S, :S]
    cx = S / 2; el = ((xx - cx) / (hh * .40)) ** 2 + ((yy - (chin - hh * .36)) / (hh * .42)) ** 2 < 1
    skin = (dist(base, sk) < 15) & el; skin &= ~(dist(base, hr) < dist(base, sk)) if hr else True; m = np.zeros((S, S), bool)
    for y in np.where(skin.sum(1) > S * .02)[0]: x = np.where(skin[y])[0]; m[y, x[0]:x[-1] + 1] = True      # 目・口・まゆは、肌にはさまれた所
    m = ~grow(~grow(m, 8), 8) & el                    # まゆの線などで途切れた行をつなぐ
    chinhair = False
    if hr:
        h = (dist(base, hr) < 14) & (dist(base, hr) < dist(base, sk)); core = ~grow(~h, 4); lb = pix.label(core); n = np.bincount(lb.ravel()); n[0] = 0      # 細い線(まつげ・りんかく)でのつながりを切ってから、いちばん大きい島を髪とみなす
        if n.any():
            hair = grow(np.isin(lb, np.where(n > n.max() * .08)[0]), 5) & h; chinhair = h[int(chin - hh * .30):int(chin), int(cx - hh * .15):int(cx + hh * .15)].mean() > .25
            if chinhair: hair &= yy < chin - hh * .55; m |= el & (np.abs(xx - cx) < hh * .28) & (yy > chin - hh * .5) & (yy < chin - hh * .02)                                                       # ひげは口と一緒に描き替える
            eye = (np.abs(yy - (chin - hh * .37)) < hh * .13) & (np.abs(np.abs(xx - cx) - hh * .19) < hh * .13); m &= ~(grow(hair, 3) & ~(eye & ~grow(core & hair, 5)))
    for q in ps:                                                                                          # あごの下の、えり・服
        if not q.get('skin') and not q.get('hair') and q.get('y', [0, 1])[0] < .3: m &= ~(grow((dist(base, q['color']) < 9) & (dist(base, q['color']) < dist(base, sk)) & (yy > chin - hh * .05), 3) & (yy > chin - hh * .12))
    low = yy > chin - hh * .21                                                                             # あごのりんかく線と首は、お手本のまま残す
    dark = pix.lab(base)[..., 0] < 50; lb = pix.label(dark & (yy > chin - hh * .5)); line = np.zeros_like(m)
    for k in np.unique(lb[(lb > 0) & low]):
        q = lb == k; x = np.where(q)[1]
        if x.max() - x.min() > hh * .3 and (np.abs(x - cx) > hh * .2).any(): line |= q
    if not (hr and chinhair): m &= ~(grow(line, 3) & low)
    lb = pix.label(m); n = np.bincount(lb.ravel()); n[0] = 0
    return lb == n.argmax() if n.any() else m


def put_face(base, new, m, sk):
    """描いた絵から顔の中だけを、肌の色をお手本に合わせて貼る"""
    def main(a):
        x = a[m & (dist(a, sk) < 30)]
        if len(x) < 50: return None
        g = (x // 8).astype(int); _, i, n = np.unique(g[:, 0] * 1024 + g[:, 1] * 32 + g[:, 2], return_inverse=True, return_counts=True); return np.median(x[i.ravel() == n.argmax()], 0)
    a, b = main(base), main(new)
    if a is not None and b is not None: new = np.clip(new + (a - b) * np.exp(-(dist(new, pix.rgb2hex(b)) / 14) ** 2)[..., None], 0, 255)
    k = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), np.float32)[..., None] / 255
    return Image.fromarray((base * (1 - k) + new * k).astype(np.uint8))


def cmd_faces(c, a, out):
    """お手本(正面の頭から胸)の、顔の中だけを描き替える。髪と服はお手本のままなので、3 方向とずれない"""
    if not (out / 'cut/front.png').exists(): sys.exit('先に pick を実行してください')
    bad = [k for k in a.only or [] if k not in FACES]
    if bad: sys.exit(f'表情の名前が違います: {bad}。使えるのは {" ".join(FACES)}')
    (out / 'faces').mkdir(exist_ok=True); jobs = []; f = kumi.crop(read(out / 'cut/front.png')); face_ref(c, f, out)
    base = pix.rgb(out / 'face_ref.png'); m = face_mask(c, base, f); sk = next(q['color'] for q in pix.refine(c['parts'], f) if q.get('skin'))
    Image.fromarray((grow(m, 6) * 255).astype(np.uint8)).convert('RGB').save(out / 'face_mask.png')
    for k in a.only or FACES:
        jobs.append({'prompt': f'{c["who"]}, {c["look"]}, {c.get("outfit_top") or c["outfit"]}, portrait, head and shoulders, front view, facing viewer, {(c.get("faces") or {}).get(k) or FACES[k][1]}, {STYLE}',
                     'out': str(out / f'faces/{k}_raw.png'), 'size': [896, 896], 'seed': a.seed or 1, 'ref': [str(out / 'face_ref.png')],
                     'init': str(out / 'face_ref.png'), 'mask': str(out / 'face_mask.png'), 'denoise': a.denoise})
    gen(jobs, out, 'faces')
    for k in a.only or FACES:
        put_face(base, pix.rgb(out / f'faces/{k}_raw.png'), m, sk).save(out / f'faces/{k}.png'); pix.save(pix.cut(pix.rgb(out / f'faces/{k}.png')), out / f'cut/face_{k}.png')


def read(p):
    return np.asarray(Image.open(p).convert('RGBA'), dtype=np.float32)


def cmd_check(c, a, out):
    v = []
    for n in VIEWS:
        p = read(out / f'cut/{n}.png'); b = pix.bbox(p); v.append(p[b[1]:b[3], b[0]:b[2]])
    q = json.loads((out / 'views.json').read_text()); r = tenken.views(v, c['parts'], q['boxes'], q['size'])
    F = {k: read(out / f'cut/face_{k}.png') for k in FACES if (out / f'cut/face_{k}.png').exists()}
    r += tenken.faces(F, c['parts'], {k: FACES[k][0] for k in F}, v[0])
    (out / 'check.json').write_text(json.dumps(r, ensure_ascii=False, indent=1)); ng = [x for x in r if not x['ok']]
    for x in r: print(('OK ' if x['ok'] else 'NG ') + x['item'] + ' … ' + x['value'] + ('' if x['ok'] else f'  → {x["fix"]}'))
    kumi.miru_views(v, out / 'miru_views.png')
    if F: kumi.board([(FACES[k][0], on_white(F[k])) for k in F], out / 'miru_faces.png', cols=3, w=620)
    print(f'\n機械の点検: {len(r)} 項目中 NG {len(ng)}\n' + tenken.EYES.format(out=out)); sys.exit(1 if ng else 0)


def cmd_sheet(c, a, out):
    lack = [f'{n}.png' for n in (*VIEWS, *(f'face_{k}' for k in FACES)) if not (out / f'cut/{n}.png').exists()]
    if lack: sys.exit(f'{out}/cut に {" ".join(lack)} がありません(先に pick と faces を実行する)')
    v = {n: read(out / f'cut/{n}.png') for n in VIEWS}; F = {k: read(out / f'cut/face_{k}.png') for k in FACES}
    kumi.sheet(c, v, [(FACES[k][0], F[k]) for k in FACES], out / 'sheet.png'); print(out / 'sheet.png')


def cmd_scene(c, a, out):
    S = json.loads(Path(a.scenes).read_text()); (out / 'scenes').mkdir(exist_ok=True); jobs = []
    for n in VIEWS: on_white(read(out / f'cut/{n}.png')).save(out / f'scene_ref_{n}.png')
    for s in S:
        if a.only and s['id'] not in a.only: continue
        jobs.append({'prompt': f'{c["who"]}, solo, {c["look"]}, {c["outfit"]}. {s["prompt"]}', 'out': str(out / f'scenes/{s["id"]}.png'),
                     'size': s.get('size', [1216, 832]), 'seed': a.seed or s.get('seed', 1), 'ref': [str(out / f'scene_ref_{n}.png') for n in s.get('views', ['front'])]})
    gen(jobs, out, 'scene')
    base = Image.new('RGB', (1216, 832), 'white'); x = 60
    for n in ('front', 'back'): i = Image.open(out / f'scene_ref_{n}.png'); i = i.resize((round(i.width * 800 / i.height), 800), Image.LANCZOS); base.paste(i, (x, 16)); x += 580
    kumi.board([('設定画', base)] + [(s['id'], Image.open(out / f'scenes/{s["id"]}.png')) for s in S if (out / f'scenes/{s["id"]}.png').exists()], out / 'miru_scenes.png', cols=3, w=800)
    print(f'見る絵: {out / "miru_scenes.png"}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['draw', 'pick', 'faces', 'check', 'sheet', 'scene']); ap.add_argument('chara')
    ap.add_argument('--out', required=True); ap.add_argument('--seeds', nargs='*', type=int, default=[1, 2, 3]); ap.add_argument('--seed', type=int)
    ap.add_argument('--only', nargs='*'); ap.add_argument('--scenes'); ap.add_argument('--denoise', type=float, default=.95)
    a = ap.parse_args(); out = Path(a.out).resolve(); out.mkdir(parents=True, exist_ok=True)
    if a.cmd == 'pick' and a.seed is None: ap.error('pick には --seed(選んだ候補の番号)')
    if a.cmd == 'scene' and not a.scenes: ap.error('scene には --scenes')
    globals()['cmd_' + a.cmd](load(a.chara), a, out)
