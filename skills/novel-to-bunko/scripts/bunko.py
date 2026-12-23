"""小説の原稿から文庫本(表紙・口絵・扉・縦書きの本文と挿絵)の PDF と EPUB を作る。

  python3 bunko.py env                                   道具がそろっているかを見る
  python3 bunko.py chara book.json --out DIR [--seeds 1 2] [--only ID]  人物の基準の絵の候補を描く
  python3 bunko.py pick  book.json --out DIR --chara ID --seed N      選んだ候補を基準の絵にする
  python3 bunko.py art   book.json --out DIR [--only cover i1] [--seed N]   表紙・口絵・挿絵の絵を描く(--seed は book.json の seed より優先)
  python3 bunko.py grid  book.json --out DIR                          絵に目盛りを重ねる(fix の箱を読むため)
  python3 bunko.py face  book.json --out DIR [--only i2] [--seed N]   fix に書いた所だけをマスクで描き直す
  python3 bunko.py build book.json --out DIR             組版して bunko.pdf・book.epub・ページの PNG を作る
  python3 bunko.py check book.json --out DIR             点検(check.py)
  python3 bunko.py stills book.json --out DIR            1920×1080 の見開きの静止画

絵は gen.py(ローカルの Anima)で描く。環境変数は gen.py の先頭を見る。
書体:環境変数 BUNKO_FONT(書体の名前かファイルの場所)。既定はヒラギノ明朝 → Noto Serif CJK の順に探す。
Chrome:環境変数 CHROME(実行ファイルの場所)。既定は macOS の Google Chrome、Linux の google-chrome / chromium。
"""
import argparse, html, json, os, re, shutil, subprocess, sys, time, uuid, zipfile
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import text as T

# 版面(文庫判 A6 105×148mm)
PAGE_W, PAGE_H = 105, 148
CHARS, LINES = 40, 16
FONT_MM, PITCH_MM = 3.0, 5.4
TOP_MM = 13            # 版面の上。下はページの高さ − 13 − 120 = 15mm(ノンブルと柱はその中)
HAN_W, HAN_H = LINES * PITCH_MM, CHARS * FONT_MM
RIGHT_MM = (PAGE_W - HAN_W) / 2
ILLUST_REF = 'color'     # 挿絵の参照に渡す基準の絵(color = カラー / gray = 白黒)。v7 の見比べで、カラーのほうが髪の明るさ・形がそろった
STYLE = 'anime illustration, light novel illustration, clean lineart, detailed eyes, soft shading'
MONO = 'monochrome, greyscale, manga illustration, clean ink lineart, screentone shading, black and white'
COLORS = r'\b(?:light |dark |deep |pale |bright )?(?:red|auburn|crimson|orange|yellow|mustard|gold|golden|amber|green|lime|olive|teal|blue|navy|cyan|purple|violet|pink|brown|chestnut|beige|khaki|cream|gray|grey|silver)(?: blue| green| brown)?\b'


def nocolor(s):
    """白黒の挿絵の言葉から色の名前を外す(色の言葉があると、人物だけ色が付いて出る)。黒・白は残す"""
    return re.sub(r'\s{2,}', ' ', re.sub(COLORS, '', s, flags=re.I)).replace(' ,', ',')


def load(p):
    b = json.loads(Path(p).read_text()); b['_dir'] = Path(p).resolve().parent
    for k in ('title', 'author', 'genko', 'characters', 'cover', 'illusts'):
        if not b.get(k): sys.exit(f'{p} に {k} がありません(SKILL.md の「1. 原稿を読んで book.json を書く」を見る)')
    return b


def chrome():
    c = os.environ.get('CHROME')
    cands = [c] if c else ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
                           shutil.which('google-chrome') or '', shutil.which('chromium') or '', shutil.which('chromium-browser') or '',
                           r'C:\Program Files\Google\Chrome\Application\chrome.exe']
    for x in cands:
        if x and Path(x).exists(): return x
    sys.exit('Chrome が見つかりません。Google Chrome を入れるか、環境変数 CHROME に実行ファイルの場所を書いてください')


def run_chrome(out, args, timeout=120):
    prof = out / '_chrome'; prof.mkdir(exist_ok=True)
    cmd = [chrome(), '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
           '--allow-file-access-from-files', f'--user-data-dir={prof}'] + args
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    return r


FONT_FILES = ['/System/Library/Fonts/ヒラギノ明朝 ProN.ttc', '/System/Library/Fonts/Hiragino Mincho ProN.ttc',
              '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc', '/usr/share/fonts/noto-cjk/NotoSerifCJK-Regular.ttc',
              '/opt/homebrew/share/fonts/NotoSerifCJK-Regular.ttc', 'C:/Windows/Fonts/yumin.ttf']


def font_css():
    f = os.environ.get('BUNKO_FONT', '')
    if f and Path(f).exists():
        return f'@font-face{{font-family:"BunkoUser";src:url("{Path(f).resolve().as_uri()}")}}\n', '"BunkoUser", serif'
    fam = (f'"{f}", ' if f else '') + '"Hiragino Mincho ProN", "ヒラギノ明朝 ProN", "Noto Serif CJK JP", "Noto Serif JP", "Source Han Serif JP", "Yu Mincho", "YuMincho", serif'
    return '', fam


def font_found():
    f = os.environ.get('BUNKO_FONT')
    if f: return f
    for x in FONT_FILES:
        if Path(x).exists(): return x
    try:
        r = subprocess.run(['fc-list', ':lang=ja'], capture_output=True, text=True)
        for l in r.stdout.splitlines():
            if 'Serif CJK' in l or 'Mincho' in l: return l.split(':')[0]
    except Exception: pass
    return None


# ---------- 絵 ----------

def gen(jobs, out, name):
    for j in jobs:                                   # 描き直す前の絵を <名前>_prev.png に残す(見比べ用)
        o = Path(j['out'])
        if o.exists(): shutil.copy(o, o.with_name(o.stem + '_prev' + o.suffix))
        if name == 'art':                            # 絵を描き直したら、前の絵をマスクで直した版(_fixed)は使わない
            fx = o.with_name(o.stem + '_fixed' + o.suffix)
            if fx.exists(): fx.rename(o.with_name(o.stem + '_fixed_old' + o.suffix))
    f = out / f'jobs_{name}.json'; f.write_text(json.dumps(jobs, ensure_ascii=False, indent=1))
    r = subprocess.run([sys.executable, str(HERE / 'gen.py'), '--batch', str(f)])
    if r.returncode: sys.exit('絵の生成で止まりました(上の文を見てください)')


def chars_of(b, ids):
    C = {c['id']: c for c in b['characters']}
    return [C[i] for i in ids if i in C]


def desc(c):
    return f'{c["who"]}, {c["look"]}, {c["outfit"]}'


def ref_of(out, ids, gray=False):
    """基準の絵(chara/<id>.png)。なければ None(言葉だけで描く)"""
    R = []
    for i in ids:
        p = out / f'chara/{i}{"_gray" if gray else ""}.png'
        if p.exists(): R.append(str(p))
    return R or None


def cmd_chara(b, a, out):
    """人物ごとの基準の絵(全身・正面・白い背景)の候補を描き、見比べる絵 miru_chara.png を作る"""
    (out / 'chara/cand').mkdir(parents=True, exist_ok=True); jobs = []
    for c in b['characters']:
        if a.only and c['id'] not in a.only: continue
        for sd in a.seeds:
            jobs.append({'prompt': f'{desc(c)}, solo, full body, standing, front view, facing viewer, arms at sides, simple white background, {STYLE}',
                         'out': str(out / f'chara/cand/{c["id"]}_{sd}.png'), 'size': [832, 1216], 'seed': sd})
    gen(jobs, out, 'chara')
    board([(f.stem, Image.open(f)) for f in sorted((out / 'chara/cand').glob('*.png'))], out / 'miru_chara.png')
    print(f'見る絵: {out / "miru_chara.png"}  → 人物ごとによいものを選び pick --chara ID --seed N')


def board(items, path, w=420):
    ims = [(t, i.convert('RGB').resize((w, round(i.height * w / i.width)), Image.LANCZOS)) for t, i in items]
    if not ims: return
    from PIL import ImageDraw
    cols = min(4, len(ims)); rows = (len(ims) + cols - 1) // cols; hh = max(i.height for _, i in ims) + 40
    bg = Image.new('RGB', (cols * (w + 10) + 10, rows * hh + 10), 'white'); d = ImageDraw.Draw(bg)
    for k, (t, i) in enumerate(ims):
        x, y = 10 + (k % cols) * (w + 10), 10 + (k // cols) * hh; bg.paste(i, (x, y + 30)); d.text((x, y + 6), t, fill='black')
    bg.save(path)


def cmd_pick(b, a, out):
    src = out / f'chara/cand/{a.chara}_{a.seed}.png'
    if not src.exists(): sys.exit(f'{src} がありません')
    im = Image.open(src).convert('RGB'); im.save(out / f'chara/{a.chara}.png'); im.convert('L').convert('RGB').save(out / f'chara/{a.chara}_gray.png')
    print(f'基準の絵: {out / f"chara/{a.chara}.png"}')


def cmd_art(b, a, out):
    (out / 'art').mkdir(parents=True, exist_ok=True); jobs = []; seed = a.seed or 1
    pick_seed = lambda e: a.seed if a.seed is not None else e.get('seed', 1)      # コマンドの --seed を book.json の seed より優先する
    want = lambda k: not a.only or k in a.only
    lack = [c['id'] for c in b['characters'] if not (out / f'chara/{c["id"]}.png').exists()]
    if lack: print(f'注意: 基準の絵がない人物 {lack}。言葉だけで描くので、表紙・口絵・挿絵で別人になりやすい(先に chara と pick)')
    cv = b['cover']
    if want('cover'):
        who = ', '.join(desc(c) for c in chars_of(b, cv.get('chars', [])))
        solo = 'solo, only one person, ' if len(cv.get('chars', [])) == 1 else ''
        j = {'prompt': f'{solo}{who}. {cv["prompt"]}, {STYLE}, colorful', 'out': str(out / 'art/cover.png'), 'size': [896, 1280], 'seed': pick_seed(cv)}
        r = ref_of(out, cv.get('ref', cv.get('chars', [])[:1]))
        if r: j['ref'] = r
        jobs.append(j)
    for c in b['characters'][:2]:                       # 口絵に出るのは最初の 2 人
        k = 'kuchie_' + c['id']
        if want(k):
            j = {'prompt': f'{desc(c)}, solo, cowboy shot, from the waist up, upper body portrait, looking at viewer, {c.get("pose", "gentle smile")}, simple pale background, {STYLE}',
                 'out': str(out / f'art/{k}.png'), 'size': [768, 1152], 'seed': pick_seed(c)}
            r = ref_of(out, [c['id']])
            if r: j['ref'] = r
            jobs.append(j)
    for il in b['illusts']:
        if want(il['id']):
            who = ', '.join(nocolor(desc(c)) for c in chars_of(b, il.get('chars', [])))
            # 挿絵は最初から白黒の線画+トーンの絵として描かせる(白黒の言葉を先頭に、色の名前は外す)
            j = {'prompt': f'{MONO}, {who}. {nocolor(il["prompt"])}', 'out': str(out / f'art/{il["id"]}.png'), 'size': [896, 1280], 'seed': pick_seed(il)}
            r = ref_of(out, il.get('ref', il.get('chars', [])[:1]), gray=b.get('illust_ref', ILLUST_REF) == 'gray')
            if r: j['ref'] = r
            jobs.append(j)
    if jobs: gen(jobs, out, 'art')
    names = ['cover'] + [f'kuchie_{c["id"]}' for c in b['characters'][:2]] + [il['id'] for il in b['illusts']]
    board([(n, Image.open(out / f'art/{n}.png')) for n in names if (out / f'art/{n}.png').exists()], out / 'miru_art.png', w=360)
    print(f'見る絵: {out / "miru_art.png"}')



def face_crop(out, cid):
    """基準の絵(全身)から頭のまわりを正方形に切る。chara/<id>_face.png と _face_gray.png"""
    im = Image.open(out / f'chara/{cid}.png').convert('RGB'); a = np.asarray(im, np.int16)
    ink = (a.min(2) < 235); ys, xs = np.where(ink)
    if not len(ys): sys.exit(f'chara/{cid}.png に人物が見つかりません')
    top, bot = ys.min(), ys.max(); hh = (bot - top) / 6.5
    row = ink[top:int(top + hh * 1.2)]; cx = int(np.where(row.any(0))[0].mean())
    side = int(hh * 2.0); y0 = max(0, int(top - hh * .2)); x0 = max(0, cx - side // 2)
    f = im.crop((x0, y0, x0 + side, y0 + side)).resize((768, 768), Image.LANCZOS)
    f.save(out / f'chara/{cid}_face.png'); f.convert('L').convert('RGB').save(out / f'chara/{cid}_face_gray.png')
    return out / f'chara/{cid}_face.png', out / f'chara/{cid}_face_gray.png'


def targets(b):
    """描き直す所の一覧:(絵の名前, 項目, 白黒か, fix)。fix は {"chara": 人物, "box": [左, 上, 右, 下](0〜1), "prompt": 描く物}"""
    T_ = [('cover', b['cover'], False)] + [(f'kuchie_{c["id"]}', c, False) for c in b['characters'][:2]] + [(il['id'], il, True) for il in b['illusts']]
    return [(k, e, mono, f) for k, e, mono in T_ for f in e.get('fix', [])]


def big_font(n):
    from PIL import ImageFont
    for f in ['/System/Library/Fonts/Helvetica.ttc', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'C:/Windows/Fonts/arial.ttf']:
        if Path(f).exists(): return ImageFont.truetype(f, n)
    try: return ImageFont.load_default(n)
    except TypeError: return ImageFont.load_default()


def cmd_grid(b, a, out):
    """絵に 10% ごとの目盛りを重ねる。AI がこれを見て、直したい所の箱(左・上・右・下を 0〜1)を book.json の fix に書く"""
    from PIL import ImageDraw
    names = a.only or ['cover'] + [il['id'] for il in b['illusts']]
    for k in names:
        p = out / f'art/{k}.png'
        if not p.exists(): continue
        im = Image.open(p).convert('RGB'); d = ImageDraw.Draw(im); W, H = im.size
        for i in range(1, 10):
            x, y = W * i // 10, H * i // 10
            d.line([(x, 0), (x, H)], fill=(255, 0, 0), width=2); d.line([(0, y), (W, y)], fill=(255, 0, 0), width=2)
            fnt = big_font(28)
            d.text((x + 4, 4), f'.{i}', fill=(255, 0, 0), font=fnt, stroke_width=3, stroke_fill='white'); d.text((4, y + 4), f'.{i}', fill=(255, 0, 0), font=fnt, stroke_width=3, stroke_fill='white')
        im.save(out / f'art/{k}_grid.png'); print(out / f'art/{k}_grid.png')


def cmd_face(b, a, out):
    """絵の中の変えたい所(顔・頭)だけを、その人の基準の絵を参照にマスクで描き直す(ほかはそのまま)。
    1 枚に直す所が 2 つ以上あれば、順に重ねて直す。描き直した絵は art/<id>_fixed.png"""
    from PIL import ImageDraw, ImageFilter
    T_ = [t for t in targets(b) if not a.only or t[0] in a.only]
    if not T_: sys.exit('book.json の cover か illusts に "fix" がありません。先に grid の絵を見て書く(SKILL.md の 3)')
    done = {}; cnt = {}
    for k, e, mono, f in T_:
        n = cnt.get(k, 0); cnt[k] = n + 1
        cid = f['chara']; c = chars_of(b, [cid])[0]; fc, fg = face_crop(out, cid)
        src = done.get(k, out / f'art/{k}.png'); im = Image.open(src); W, H = im.size
        x0, y0, x1, y1 = f['box']; mx, my = (x1 - x0) * .08, (y1 - y0) * .08
        m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).ellipse([(x0 - mx) * W, (y0 - my) * H, (x1 + mx) * W, (y1 + my) * H], fill=255)
        mp = out / f'art/{k}_mask{n}.png'; m.convert('RGB').save(mp)
        ref = [str(fc), str(out / f'chara/{cid}.png')]     # 白黒の挿絵でもカラーの参照を渡す(灰色の参照だと肌が灰色に塗られた)
        raw = out / f'art/{k}_fix{n}_raw.png'
        gen([{'prompt': f'{desc(c)}, {f.get("prompt", "")}, {e.get("prompt", "upper body portrait")}, {MONO if mono else STYLE}', 'out': str(raw), 'size': [W, H],
              'seed': a.seed if a.seed is not None else f.get('seed', 1), 'ref': ref, 'init': str(src), 'mask': str(mp), 'denoise': f.get('denoise', a.denoise)}], out, f'fix_{k}_{n}')
        base = Image.open(src).convert('RGB'); new = Image.open(raw).convert('RGB').resize(base.size)
        mk = Image.open(mp).convert('L').filter(ImageFilter.GaussianBlur(4))
        dst = out / f'art/{k}_fixed.png'; Image.composite(new, base, mk).save(dst); done[k] = dst
        bx = Image.open(mp).convert('L').getbbox(); pad = 60
        bx = (max(0, bx[0] - pad), max(0, bx[1] - pad), min(W, bx[2] + pad), min(H, bx[3] + pad))
        board([('before', Image.open(out / f'art/{k}.png').crop(bx)), ('after', Image.open(dst).crop(bx)), ('reference', Image.open(fc))], out / f'miru_fix_{k}_{n}.png', w=360)
        print(f'{dst}  見比べる絵: {out / f"miru_fix_{k}_{n}.png"}')


# ---------- 組版 ----------

def crop_to(im, ratio):
    """縦横比 ratio(幅/高さ)に、上寄りで切る"""
    w, h = im.size
    if w / h > ratio:
        nw = int(h * ratio); x = (w - nw) // 2; return im.crop((x, 0, x + nw, h))
    nh = int(w / ratio); y = int((h - nh) * .3); return im.crop((0, y, w, y + nh))


def prep_images(b, out):
    """組版に使う絵を、ページの縦横比に切って img/ に置く"""
    d = out / 'img'; d.mkdir(exist_ok=True); r = PAGE_W / PAGE_H
    cv = out / 'art/cover_fixed.png'
    if not b['cover'].get('fix'): cv = out / 'art/_none.png'              # fix を消したら元の絵に戻す
    crop_to(Image.open(cv if cv.exists() else out / 'art/cover.png').convert('RGB'), r).save(d / 'cover.jpg', quality=92)
    for c in b['characters'][:2]:
        kp = out / f'art/kuchie_{c["id"]}_fixed.png'
        if not kp.exists() or not c.get('fix'): kp = out / f'art/kuchie_{c["id"]}.png'
        Image.open(kp).convert('RGB').save(d / f'kuchie_{c["id"]}.jpg', quality=92)        # 切らずに置き、ページの上にそろえる(頭が切れない)
    for il in b['illusts']:
        p = out / f'art/{il["id"]}_fixed.png'
        if not p.exists() or not il.get('fix'): p = out / f'art/{il["id"]}.png'
        mono(crop_to(Image.open(p).convert('RGB'), r)).save(d / f'{il["id"]}.jpg', quality=92)


TONES = [(225, 255), (170, 215), (115, 160), (55, 105), (0, 25)]     # (この明るさより上なら, この灰色にする)


def mono(im):
    """カラーで出た挿絵を、白黒の挿絵らしくする:
    明るさは「色の明るさ」と「いちばん明るい色の値」の間を取る(赤い髪が黒い髪と同じ黒につぶれない)→ 5 段の灰色(トーン)にまとめる → 輪郭の線を黒く立てる"""
    from PIL import ImageFilter
    a = np.asarray(im.convert('RGB'), np.float32)
    L = a @ np.array([.299, .587, .114], np.float32)
    if (a.max(2) - a.min(2)).mean() < 10:          # もともと白黒の線画+トーンで描けた絵は、段に分けず、暗い所が黒くつぶれないよう持ち上げるだけ
        lo, hi = np.percentile(L, 1), np.percentile(L, 99.5)
        x = ((L - lo) / max(1, hi - lo)).clip(0, 1) ** .8                     # 暗い所を少し明るく
        return Image.fromarray((14 + x * 241).astype(np.uint8))              # 真っ黒(0)にしない
    g = .5 * L + .5 * a.max(2)
    g = np.asarray(Image.fromarray(g.clip(0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)), np.float32)
    o = np.zeros_like(g)
    for th, v in reversed(TONES): o[g >= th] = v
    o[g < TONES[-2][0]] = TONES[-1][1]
    Lb = np.asarray(Image.fromarray(L.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)), np.float32)
    gx = np.abs(np.diff(Lb, axis=1, prepend=Lb[:, :1])); gy = np.abs(np.diff(Lb, axis=0, prepend=Lb[:1]))
    o[(gx + gy) > 38] = 18
    return Image.fromarray(o.astype(np.uint8))


def css():  # noqa
    fdef, fam = font_css()
    return fdef + f'''
@page {{ size: {PAGE_W}mm {PAGE_H}mm; margin: 0 }}
html, body {{ margin: 0; padding: 0; background: #fff }}
body {{ font-family: {fam}; -webkit-print-color-adjust: exact; print-color-adjust: exact }}
.page {{ position: relative; width: {PAGE_W}mm; height: {PAGE_H}mm; overflow: hidden; background: #fff; break-after: page; page-break-after: always }}
.han {{ position: absolute; top: {TOP_MM}mm; right: {RIGHT_MM:.2f}mm; width: {HAN_W:.2f}mm; height: {HAN_H:.2f}mm;
       writing-mode: vertical-rl; font-size: {FONT_MM}mm; line-height: {PITCH_MM}mm; line-break: strict; text-align: justify; color: #111 }}
.han .l {{ height: {HAN_H:.2f}mm; white-space: nowrap; text-align: start }}
.han .l.j {{ text-align: justify; text-align-last: justify }}
.han .l.h {{ font-size: 1.5em; font-weight: 600; width: {PITCH_MM * 3}mm; line-height: {PITCH_MM * 3}mm; padding-top: 2em; box-sizing: border-box; margin-left: {PITCH_MM}mm }}
rt {{ font-size: .5em }}
.tcy {{ text-combine-upright: all; -webkit-text-combine: horizontal }}
.dash {{ color: transparent; background: linear-gradient(to right, transparent 47%, #111 47%, #111 53%, transparent 53%) }}
.nombre {{ position: absolute; bottom: 6mm; font-size: 2.4mm; color: #333 }}
.odd .nombre {{ left: 9mm }}
.even .nombre {{ right: 9mm }}
.hashira {{ position: absolute; bottom: 6.1mm; left: 16mm; font-size: 2.2mm; color: #555; letter-spacing: .08em }}
.full img {{ position: absolute; left: -1mm; top: -1mm; width: calc(100% + 2mm); height: calc(100% + 2mm); object-fit: cover }}
.cover img {{ height: calc(100% - 26mm); object-position: 50% var(--y, 0%) }}
.logo {{ position: absolute; top: 6mm; right: 5mm; writing-mode: vertical-rl; padding: 3mm 2.2mm; border-radius: 1.5mm;
         background: linear-gradient(to left, rgba(8,12,28,.55), rgba(8,12,28,.25)); border-right: .6mm solid rgba(232,210,160,.9) }}
.logo .title {{ font-size: 9.6mm; font-weight: 800; color: #fff; letter-spacing: .02em; line-height: 1.05;
               -webkit-text-stroke: .5mm #121a33; paint-order: stroke fill; text-shadow: 0 0 1.4mm rgba(5,8,20,.8) }}
.logo .title .k {{ font-size: .68em }}
.logo .author {{ font-size: 3.4mm; color: #f3ead8; letter-spacing: .18em; margin-right: 2mm; padding-top: 2mm; text-shadow: 0 0 .8mm rgba(5,8,20,.95) }}
.obi {{ position: absolute; left: 0; right: 0; bottom: 0; height: 27mm; background: #1a1f33; border-top: .5mm solid rgba(232,210,160,.9) }}
.obi .catch {{ white-space: pre-line; position: absolute; top: 5mm; left: 6mm; right: 6mm; font-size: 4.4mm; font-weight: 700; color: #f6efe0; line-height: 1.5; text-align: center }}
.obi .sub {{ position: absolute; bottom: 4.5mm; left: 6mm; right: 6mm; font-size: 2.5mm; color: #cfc6b4; text-align: center; letter-spacing: .1em }}
.kuchie {{ background: #f6f1e6 }}
.kuchie img.bg {{ position: absolute; left: -1mm; top: -1mm; width: calc(100% - 34mm); height: calc(100% + 2mm); object-fit: cover; object-position: 50% 0 }}
.kuchie .band {{ position: absolute; top: 0; bottom: 0; right: 0; width: 35mm; background: #f6f1e6; border-left: .4mm solid #c9b99a }}
.kuchie .txt {{ position: absolute; top: 10mm; right: 6mm; writing-mode: vertical-rl; color: #1d1a16 }}
.kuchie .nm {{ font-size: 6.6mm; font-weight: 700; letter-spacing: .12em; line-height: 1.1 }}
.kuchie .kn {{ font-size: 2.4mm; color: #7a6a55; letter-spacing: .3em; margin-left: 1.5mm; line-height: 1.4 }}
.kin {{ line-break: strict }}
.kuchie .it {{ font-size: 2.9mm; line-height: 1.75; margin-right: 3mm; margin-top: 12mm; color: #2a2520 }}
.l.mark {{ text-align: center !important; color: #666 }}
.nw {{ white-space: nowrap }}
.tobira .t {{ position: absolute; top: 30mm; right: 40mm; writing-mode: vertical-rl; font-size: 7.5mm; font-weight: 600; letter-spacing: .15em }}
.tobira .a {{ position: absolute; top: 70mm; right: 58mm; writing-mode: vertical-rl; font-size: 3.6mm; letter-spacing: .3em }}
span.sp {{ display: inline-block; height: .5em }}
@media screen {{ body.one .page {{ display: none }} body.one .page.on {{ display: block; width: 397px; height: 560px }} }}
'''


def vname(s):
    """縦書きの名前。姓と名のあいだの空白を、半字ぶんのすき間にする"""
    return re.sub(r'[ \u3000]+', '<span class="sp"></span>', html.escape(s))


def page(cls, inner, n=None):
    nb = f'<div class="nombre">{n}</div>' if n else ''
    return f'<div class="page {cls}">{inner}{nb}</div>'


def logo_title(t):
    """題字:漢字を大きく、かなと記号を小さくして強弱を付ける"""
    return ''.join(f'<span class="k">{html.escape(ch)}</span>' if re.match(r'[\u3040-\u30ff、。・ー!?！？]', ch) else html.escape(ch) for ch in t)


def nobreak_nums(s):
    """「六十七歳」「二十一時」のような数+助数詞を、途中で折り返さないようにまとめる"""
    s = re.sub(r'([〇一二三四五六七八九十百千0-9０-９]+[歳才年月日時分秒人本枚回度階番か所]?|[ァ-ヴー]{2,8})', r'<span class="nw">\1</span>', html.escape(s))
    return s                                     # カタカナの語も途中で折り返さない


def front_pages(b, doc):
    """表紙(絵を全面に敷き、題字のロゴと帯を重ねる)→ 口絵(1 人 1 ページ、絵を全面に敷き、名前と紹介を縦書きで重ねる)→ 扉。
    口絵が 1 人のときは白いページを足して 4 ページにそろえ、見開きの左右を崩さない"""
    e = html.escape
    y = b['cover'].get('y', 0)                         # 表紙の絵の縦の位置(0 = 上をそろえる、100 = 下をそろえる)。帯の上に見える範囲が変わる
    P = [page('full cover', f'<img src="img/cover.jpg" style="--y:{y}%"><div class="logo"><div class="title">{logo_title(b["title"])}</div><div class="author">{vname(b["author"])}</div></div>'
                            f'<div class="obi"><div class="catch kin">{e(b.get("obi", ""))}</div><div class="sub">{e(b.get("obi_sub", ""))}</div></div>')]
    for c in b['characters'][:2]:
        it = c.get('intro', ''); n = len(it); m = 33                     # 1 行 33 字まで。最後の行が 1〜2 字にならないよう、行の字数をならす
        per = -(-n // max(1, -(-n // m))) if n else m
        P.append(page('kuchie', f'<img class="bg" src="img/kuchie_{c["id"]}.jpg"><div class="band"></div><div class="txt"><div class="nm">{vname(c["name"])}</div>'
                                f'<div class="kn">{e(c.get("kana", ""))}</div><div class="it kin" style="height:{per + 1.2:.1f}em">{nobreak_nums(it)}</div></div>'))
    if len(b['characters'][:2]) < 2: P.append(page('blank', ''))
    P.append(page('tobira', f'<div class="t">{e(b["title"])}</div><div class="a">{vname(b["author"])}</div>'))
    return P


def anchor_of(b, bl):
    """段落 bl に挿絵の after の文があればその挿絵の id。ルビの記号を書いても書かなくても見つける"""
    plain = T.plain(bl['u']); raw = bl['raw']
    for il in b['illusts']:
        a = il.get('after')
        if a and (a in raw or T.plain(T.units(a)) in plain): return il['id']
    return None


def ok_break(prev, nxt):
    """prev と nxt のあいだで行を分けてよいか(禁則)"""
    if nxt['t'][0] in T.HEAD_NG: return False                  # 行頭に来てはいけない字
    if prev['t'][-1] in T.TAIL_NG: return False                # 行末に来てはいけない字
    if prev['t'] == nxt['t'] and prev['t'] in ('…', '―', '‥'): return False   # 「……」「――」を分けない
    return True


def break_lines(U, width=CHARS, indent=True):
    """段落 → 行の列。字数で詰め、禁則に当たるときは前の字ごと次の行へ送る(追い出し)"""
    U = ([{'k': 'ch', 't': '\u3000', 'w': 1}] if indent else []) + list(U)
    lines, cur, w = [], [], 0.0
    for u in U:
        if w + u['w'] <= width + 1e-6:
            cur.append(u); w += u['w']; continue
        nxt = u; k = len(cur)
        while k > 1 and not ok_break(cur[k - 1], cur[k] if k < len(cur) else nxt): k -= 1
        lines.append(cur[:k]); cur = cur[k:] + [u]; w = sum(x['w'] for x in cur)
    if cur: lines.append(cur)
    return lines


def body_pages(b, doc, front):
    """行を自分で決めて組む。1 ページ LINES 行。章は新しいページから(そのページはノンブルを隠す)。
    ページの場所(0 = 表紙)は、1・2 が最初の見開き(奇数が右、偶数が左)。ノンブル = 場所 − 3(本文の 1 ページ目が 1、左のページが奇数)。
    挿絵は、場面の段落があるページの見開きを読み終えた後の、次の見開きの左のページに入れる(右開きでは右のページが先に読まれ、
    同じ見開きに挿絵があると場面の文より先に絵が見えるため)"""
    P = []; cur = []; used = 0; pend = []; chap = ''; chap_page = False

    def idx(): return front + len(P)

    def put_due():
        while pend and idx() >= pend[0][1]:
            i, _ = pend.pop(0); P.append(page('full illust', f'<img src="img/{i}.jpg" data-illust="{i}">'))

    def flush():
        nonlocal cur, used, chap_page
        if not cur: return
        put_due()
        i = idx(); n = i - 3; side = 'even' if i % 2 else 'odd'          # 奇数の場所 = 右 = 偶数のノンブル
        hs = f'<div class="hashira">{html.escape(chap)}</div>' if side == 'odd' and not chap_page else ''
        P.append(page(f'text {side}' + (' chap' if chap_page else ''), f'<div class="han">{"".join(cur)}</div>{hs}', None if chap_page else n))
        cur = []; used = 0; chap_page = False
        put_due()

    for bl in doc['blocks']:
        if bl['k'] == 'chapter':
            flush(); chap = bl['t']; chap_page = True; cur.append(f'<div class="l h">{html.escape(bl["t"])}</div>'); used = 4; continue
        if bl['k'] == 'blank':
            if 0 < used < LINES - 1: cur.append('<div class="l sep">\u3000</div>'); used += 1      # 場面の区切り = 1 行あける
            else:                                                                               # ページの頭・終わりに当たると空きが見えないので「◇」を置く
                if used >= LINES: flush()
                cur.append('<div class="l sep mark">◇</div>'); used += 1
            continue
        anc = anchor_of(b, bl)
        L = break_lines(bl['u'], CHARS, bl['indent'])
        for j, ln in enumerate(L):
            if used >= LINES: flush()
            last = j == len(L) - 1
            attr = f' data-anchor="{anc}"' if anc and last else ''
            cur.append(f'<div class="l{"" if last else " j"}"{attr}>{T.html_units(ln)}</div>'); used += 1
        if anc:
            i = idx(); end = i + 1 if i % 2 else i          # 場面のページ i の見開きの終わり
            pend.append((anc, end + 2))                     # 次の見開きの左
    flush()
    for i, t in pend:                                        # 本文が先に終わったら、白いページを足して挿絵を次の見開きの左に置く
        while idx() < t: P.append(page('blank', ''))
        P.append(page('full illust', f'<img src="img/{i}.jpg" data-illust="{i}">'))
    return P


def cmd_build(b, a, out):
    t0 = time.time()
    doc = T.parse((b['_dir'] / b['genko']).read_text())
    prep_images(b, out)
    for ln in b.get('obi', '').split('\n'):
        if len(ln) > 16: print(f'注意: 帯の文句の 1 行「{ln}」が {len(ln)} 字。1 行 16 字までにしないと折り返して小さな文句に重なる(check で NG になる)')
    P = front_pages(b, doc)
    P += body_pages(b, doc, len(P))
    js = (HERE / 'measure.js').read_text(); seps = sum(1 for x in doc['blocks'] if x['k'] == 'blank')
    H = f'<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>{html.escape(b["title"])}</title><style>{css()}</style></head>' \
        f'<body data-seps="{seps}">{"".join(P)}<script>{js}</script></body></html>'
    (out / 'book.html').write_text(H)
    pdf = out / 'bunko.pdf'
    if pdf.exists(): pdf.unlink()
    r = run_chrome(out, ['--no-pdf-header-footer', '--print-to-pdf-no-header', f'--print-to-pdf={pdf}', (out / 'book.html').as_uri()])
    if not pdf.exists(): sys.exit('PDF を作れませんでした:\n' + r.stderr[-1500:])
    print(f'{pdf}  {len(P)} ページ')
    shots(out, len(P))
    epub(b, doc, out)
    print(f'組版 {time.time() - t0:.0f} 秒')


def shots(out, n):
    d = out / 'pages'; d.mkdir(exist_ok=True)
    for f in d.glob('p*.png'): f.unlink()
    for i in range(n):
        run_chrome(out, [f'--screenshot={d / f"p{i + 1:03d}.png"}', '--window-size=397,560', '--force-device-scale-factor=3',
                         (out / 'book.html').as_uri() + f'#p{i + 1}'])
    print(f'ページの絵: {d}/p001.png …')


def epub(b, doc, out):
    e = html.escape; uid = 'urn:uuid:' + str(uuid.uuid5(uuid.NAMESPACE_URL, b['title'] + b['author']))
    xh = lambda title, body, cls='': (f'<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="ja" lang="ja">'
                                      f'<head><meta charset="UTF-8"/><title>{e(title)}</title><link rel="stylesheet" href="style.css"/></head><body class="{cls}">{body}</body></html>')
    files = {}; spine = []; items = []
    files['OEBPS/cover.xhtml'] = xh(b['title'], '<div class="pic"><img src="img/cover.png" alt="表紙"/></div>', 'pic'); spine.append('cover')
    nk = len(b['characters'][:2])
    for k in range(nk):
        files[f'OEBPS/kuchie{k + 1}.xhtml'] = xh('口絵', f'<div class="pic"><img src="img/kuchie{k + 1}.png" alt="口絵"/></div>', 'pic'); spine.append(f'kuchie{k + 1}')
    files['OEBPS/tobira.xhtml'] = xh(b['title'], f'<h1>{e(b["title"])}</h1><p class="au">{e(b["author"])}</p>', 'tobira'); spine.append('tobira')
    chs = []; cur = None
    for bl in doc['blocks']:
        if bl['k'] == 'chapter': cur = [f'<h2>{e(bl["t"])}</h2>']; chs.append((bl['t'], cur)); continue
        if bl['k'] == 'blank':
            if cur is not None: cur.append('<p class="blank">\u3000</p>')
            continue
        if cur is None: cur = []; chs.append(('本文', cur))
        cur.append(f'<p class="{"ind" if bl["indent"] else ""}">{T.html_units(bl["u"])}</p>')
        anc = anchor_of(b, bl)
        if anc: cur.append(f'<div class="illust"><img src="img/{anc}.jpg" alt="挿絵"/></div>')
    nav = []
    for i, (t, body) in enumerate(chs, 1):
        files[f'OEBPS/ch{i}.xhtml'] = xh(t, ''.join(body)); spine.append(f'ch{i}'); nav.append(f'<li><a href="ch{i}.xhtml">{e(t)}</a></li>')
    files['OEBPS/nav.xhtml'] = xh('目次', f'<nav epub:type="toc" id="toc"><h1>目次</h1><ol>{"".join(nav)}</ol></nav>')
    fdef, fam = font_css()
    files['OEBPS/style.css'] = (f'html{{writing-mode:vertical-rl;-epub-writing-mode:vertical-rl;-webkit-writing-mode:vertical-rl}}'
                                f'body{{font-family:{fam};line-height:1.75;margin:0}} p{{margin:0}} p.ind{{text-indent:1em}} h2{{font-size:1.4em;margin:0 0 0 2em;padding-top:3em}}'
                                f'rt{{font-size:.5em}} .dash{{color:transparent;background:linear-gradient(to right,transparent 47%,#111 47%,#111 53%,transparent 53%)}} .tcy{{text-combine-upright:all;-webkit-text-combine:horizontal;-epub-text-combine:horizontal}}'
                                f'.illust{{page-break-before:always;page-break-after:always;height:100%;text-align:center}} .illust img{{height:100%;max-width:100%}}'
                                f'body.pic{{margin:0}} .pic{{height:100%;text-align:center}} .pic img{{height:100%;max-width:100%}}'
                                f'body.tobira h1{{font-size:2em;margin-top:3em}} body.tobira .au{{margin-top:8em}}')
    imgs = {'img/cover.png': out / 'pages/p001.png'}
    for k in range(nk): imgs[f'img/kuchie{k + 1}.png'] = out / f'pages/p{k + 2:03d}.png'
    for il in b['illusts']: imgs[f'img/{il["id"]}.jpg'] = out / f'img/{il["id"]}.jpg'
    for k, v in imgs.items():
        mt = 'image/png' if k.endswith('.png') else 'image/jpeg'; iid = k.replace('/', '_').replace('.', '_')
        items.append(f'<item id="{iid}" href="{k}" media-type="{mt}"{" properties=\"cover-image\"" if k == "img/cover.png" else ""}/>')
    for s in spine: items.append(f'<item id="{s}" href="{s}.xhtml" media-type="application/xhtml+xml"/>')
    items.append('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>')
    items.append('<item id="css" href="style.css" media-type="text/css"/>')
    mod = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    opf = (f'<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="ja">'
           f'<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">{uid}</dc:identifier><dc:title>{e(b["title"])}</dc:title>'
           f'<dc:creator>{e(b["author"])}</dc:creator><dc:language>ja</dc:language><meta property="dcterms:modified">{mod}</meta>'
           f'<meta property="rendition:layout">reflowable</meta></metadata><manifest>{"".join(items)}</manifest>'
           f'<spine page-progression-direction="rtl">{"".join(f"<itemref idref=\"{s}\"/>" for s in spine)}</spine></package>')
    files['OEBPS/package.opf'] = opf
    files['META-INF/container.xml'] = ('<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
                                       '<rootfiles><rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    p = out / 'book.epub'
    with zipfile.ZipFile(p, 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
        for k, v in files.items(): z.writestr(k, v, compress_type=zipfile.ZIP_DEFLATED)
        for k, v in imgs.items(): z.write(v, 'OEBPS/' + k, compress_type=zipfile.ZIP_DEFLATED)
    print(p)


def cmd_check(b, a, out):
    import check
    sys.exit(check.main(b, out))


def cmd_stills(b, a, out):
    """見開き(右が先のページ)を 1920×1080 に並べる。表紙と口絵は 1 枚ずつ"""
    d = out / 'stills'; d.mkdir(exist_ok=True); P = sorted((out / 'pages').glob('p*.png'))
    def one(imgs, name):
        bg = Image.new('RGB', (1920, 1080), (226, 224, 218)); h = 1000
        ims = [Image.open(p).convert('RGB') for p in imgs]; ims = [i.resize((round(i.width * h / i.height), h), Image.LANCZOS) for i in ims]
        W = sum(i.width for i in ims); x = (1920 - W) // 2
        for i in reversed(ims): bg.paste(i, (x, 40)); x += i.width            # 右開き:先のページを右に
        bg.save(d / name); return d / name
    one([P[0]], 'cover.png'); one(P[1:3], 'kuchie.png')            # 1・2 が最初の見開き(口絵)
    rest = P[3:]
    for i in range(0, len(rest), 2):
        one(rest[i:i + 2], f'spread_{i // 2 + 1:02d}.png')
    print(f'静止画: {d}')


def cmd_env(b, a, out):
    ok = True
    print('Python', sys.version.split()[0], '/ Pillow', Image.__version__, '/ numpy', np.__version__)
    try: print('Chrome:', chrome())
    except SystemExit as e: print('NG', e); ok = False
    f = font_found(); print('明朝体:', f or 'NG 見つからない(環境変数 BUNKO_FONT に書体のファイルの場所)'); ok &= bool(f)
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['env', 'chara', 'pick', 'art', 'grid', 'face', 'build', 'check', 'stills']); ap.add_argument('book', nargs='?')
    ap.add_argument('--out'); ap.add_argument('--only', nargs='*'); ap.add_argument('--seed', type=int); ap.add_argument('--seeds', nargs='*', type=int, default=[1, 2]); ap.add_argument('--chara'); ap.add_argument('--denoise', type=float, default=.75)
    a = ap.parse_args()
    if a.cmd == 'env': cmd_env(None, a, None)
    if not a.book or not a.out: ap.error('book.json と --out が要ります')
    out = Path(a.out).resolve(); out.mkdir(parents=True, exist_ok=True)
    if a.cmd == 'pick' and (not a.chara or a.seed is None): ap.error('pick には --chara と --seed')
    globals()['cmd_' + a.cmd](load(a.book), a, out)
