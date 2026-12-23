#!/usr/bin/env python3
"""台本(story.yaml)1 つから、動く漫画の MP4 を作る。絵は Anima、声は Irodori-TTS。全部手元の PC で動く。

  python3 comic.py doctor                 道具がそろっているかを確かめる
  python3 comic.py refs   <作品のフォルダ>   キャラの基準の絵(refs/<id>.png)と基準の声(refs/<id>.wav)を作る。--force で絵を、--force-voice で声を全部作り直す
  python3 comic.py draw   <作品のフォルダ>   コマの絵を描く(panels/<コマid>.png)。--only p3 p5 でそのコマだけ、--seed 2 で種を変えて描き直す
  python3 comic.py voice  <作品のフォルダ>   台詞の声を作る(voice/<台詞id>.wav)。--only p3_1 でその台詞だけ
  python3 comic.py timeline <作品のフォルダ> 声の長さから、コマと吹き出しの時刻を割り付ける(build/timeline.json)
  python3 comic.py mix    <作品のフォルダ>   声を時刻どおりに並べた音(build/mix.wav)を作る
  python3 comic.py check  <作品のフォルダ>   書き出しの前の検査(文字の重なり・吹き出しが顔にかかる・キャラの色)。結果は build/check_report.json
  python3 comic.py fix    <作品のフォルダ>   検査で引っかかったコマだけを、種を変えて描き直す(--tries 3)
  python3 comic.py sheet  <作品のフォルダ>   基準の絵とコマの絵を 1 枚に並べる(out/panels_sheet.jpg。顔がそろっているかを目で見る)
  python3 comic.py stills <作品のフォルダ>   コマごとの静止画(out/stills/)。--at 3.5 12 で時刻を指定
  python3 comic.py read   <作品のフォルダ>   画面に出る文字だけを順に並べる(build/balloon_read.md。これだけで話が分かるかを確かめる)
  python3 comic.py render <作品のフォルダ>   MP4 を書き出す(out/<フォルダ名>.mp4)
  python3 comic.py all    <作品のフォルダ>   上を順に全部(できている絵・声は作り直さない)

作品のフォルダには story.yaml を置く(書き方は story.example.yaml)。
GPU を使うのは refs・draw・voice・fix・all だけ。timeline・mix・check・sheet・stills・read・render は使わない。
環境変数:ANIMA_DIR(ComfyUI のフォルダ)・COMFY_URL・IRODORI_DIR(Irodori-TTS のフォルダ)。anima.py と voice.py の先頭を参照。
"""
import argparse, json, math, os, re, shutil, subprocess, sys, time, wave
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
# コマ割りの型(engine/manga.js の LAYOUTS と同じ)。値は読む順(右上 → 左下)の [x0, y0, x1, y1](ページの中の割合)
SLOTS = {
    '1': [[0, 0, 1, 1]], '1f': [[0, 0, 1, 1]],
    '2': [[0.5, 0, 1, 1], [0, 0, 0.5, 1]], '2w': [[0, 0, 1, 0.5], [0, 0.5, 1, 1]],
    '3': [[0.56, 0, 1, 1], [0, 0, 0.56, 0.5], [0, 0.5, 0.56, 1]], '3l': [[0.44, 0, 1, 0.5], [0.44, 0.5, 1, 1], [0, 0, 0.44, 1]],
    '3w': [[0, 0, 1, 0.52], [0.5, 0.52, 1, 1], [0, 0.52, 0.5, 1]], '4': [[0.5, 0, 1, 0.5], [0, 0, 0.5, 0.5], [0.5, 0.5, 1, 1], [0, 0.5, 0.5, 1]],
}
LAYOUTS = {k: len(v) for k, v in SLOTS.items()}
DEFAULT_LAYOUT = {1: '1', 2: '2', 3: '3', 4: '4'}
# 絵の大きさの候補(横, 縦)。コマの形にいちばん近いものを選ぶ。極端な横長・縦長は絵が崩れやすいので 2.4:1 までにし、足りない分は上下・左右を切る
SIZES = [(832, 1216), (896, 1152), (1024, 1024), (1152, 896), (1216, 832), (1344, 768), (1536, 640)]
MAX_PANEL = 8.0                                     # 1 コマの上限(秒)。これより長いと絵が止まって見えるので、コマを分ける
CAMS = ('still', 'in', 'out', 'left', 'right', 'up', 'down')
FXS = ('focus', 'focus-white', 'speed', 'flash', 'shine', 'impact', 'mono', 'memory', 'dark', 'zoom')
BUBBLES = ('say', 'shout', 'think', 'whisper', 'narr', 'none')
LEAD, GAP, TAIL, MIN_PANEL = 0.4, 0.4, 0.7, 2.0     # コマの頭の間・台詞同士の間・終わりの間・台詞のないコマの長さ(秒)
FPS = 24
TITLE_CARD = 2.4                                    # 頭に出す題の札の長さ(秒)
REF_POSE = 'upper body, looking at viewer, neutral expression, simple background, white background'
REF_POSE_THING = 'full body, no humans, simple background, white background'      # 人でない登場者(動物・小物)の基準の絵


def is_person(c):
    """登場者が人か(kind: animal / thing と書いたものは人でない)"""
    return str((c or {}).get('kind') or 'person') == 'person'


# ---------------------------------------------------------------- 台本を読む
def load(proj):
    """story.yaml を読み、台詞に id(<コマid>_<番号>)を振り、誤りがあれば止める"""
    f = proj / 'story.yaml'
    if not f.exists(): sys.exit(f'story.yaml がありません: {proj}')
    s = yaml.safe_load(f.read_text()) or {}
    chars, panels, err = s.get('characters') or {}, s.get('panels') or [], []
    things = s.get('things') or {}
    if not panels: err.append('panels(コマ)が 1 つもない')
    seen = set()
    for p in panels:
        pid = str(p.get('id', ''))
        if not pid or pid in seen: err.append(f'コマの id がないか、重複している: {pid!r}')
        seen.add(pid); p['id'] = pid
        if not p.get('prompt'): err.append(f'{pid}: prompt(絵の内容。英語のタグと短い文)がない')
        for name in re.findall(r'\{(\w+)\}', str(p.get('prompt') or '')):
            if name not in things: err.append(f'{pid}: prompt の {{{name}}} が things にない')
        p['who'] = [p['who']] if isinstance(p.get('who'), str) else list(p.get('who') or [])
        if len(p['who']) > 2: err.append(f'{pid}: 1 コマに描く人は 2 人まで(3 人以上は混ざる)')
        if sum(1 for w in p['who'] if is_person(chars.get(w))) == 2 and not p.get('two_shot'): err.append(f'{pid}: 1 コマに 2 人を描くと、絵が左右 2 枚に割れたり 2 人が混ざったりしやすい。1 人ずつのコマに分けて同じ page に並べる。それでも 2 人を 1 枚に描くなら、コマに two_shot: true を書く')
        for w in p['who']:
            if w not in chars: err.append(f'{pid}: who の {w} が characters にない')
        if p.get('layout') is not None and str(p['layout']) not in LAYOUTS: err.append(f'{pid}: layout は {list(LAYOUTS)} のどれか')
        if p.get('cam') and p['cam'] not in CAMS: err.append(f'{pid}: cam は {CAMS} のどれか')
        for x in p.get('fx') or []:
            if x not in FXS: err.append(f'{pid}: fx の {x} は {FXS} のどれでもない')
        p['lines'] = list(p.get('lines') or [])
        if len(p['lines']) > 2: err.append(f'{pid}: 台詞は 1 コマ 2 つまで({len(p["lines"])} つある。コマを分ける)')
        for i, l in enumerate(p['lines'], 1):
            l['id'] = f'{pid}_{i}'
            if not l.get('text'): err.append(f"{l['id']}: text がない")
            if l.get('char') not in chars: err.append(f"{l['id']}: char の {l.get('char')} が characters にない")
            if l.get('bubble') and l['bubble'] not in BUBBLES: err.append(f"{l['id']}: bubble は {BUBBLES} のどれか")
            n = len(''.join(ch for ch in str(l.get('show') or l.get('text') or '') if ch not in '、。 \n'))
            if n > 25: err.append(f"{l['id']}: 吹き出しの文が {n} 文字(25 文字まで。コマを分けるか、短くする)")
    for cid, c in chars.items():
        if not c.get('voice') and any(l.get('char') == cid for p in panels for l in p['lines']): err.append(f'characters.{cid}: voice(声の説明。日本語)がない')
        if not c.get('look') and any(cid in p['who'] for p in panels): err.append(f'characters.{cid}: look(見た目と服。英語のタグ)がない')
        if c.get('kind') and c['kind'] not in ('person', 'animal', 'thing'): err.append(f'characters.{cid}: kind は person / animal / thing のどれか')
        if c.get('look') and is_person(c) and 'skin' not in str(c['look']): err.append(f'characters.{cid}: look に肌の色を書く(fair skin / tan skin / dark skin など)。書かないと、コマごとに肌の色が変わる')
    for e in err: print('誤り:', e)
    if err: sys.exit(1)
    return s


def pages(story):
    """同じ page が続くコマを 1 ページにまとめる(manga.js と同じ決まり)"""
    out = []
    for p in story['panels']:
        if p.get('page') and out and out[-1]['key'] == p['page']: out[-1]['panels'].append(p)
        else: out.append({'key': p.get('page'), 'layout': p.get('layout'), 'panels': [p]})
    for pg in out:
        n = len(pg['panels'])
        if n > 4: sys.exit(f"{pg['panels'][0]['id']} からのページにコマが {n} つある(1 ページ 4 コマまで)")
        if pg['layout'] is not None and LAYOUTS[str(pg['layout'])] != n: sys.exit(f"{pg['panels'][0]['id']}: layout {pg['layout']} は {LAYOUTS[str(pg['layout'])]} コマの型だが、このページは {n} コマ")
        lay = str(pg['layout'] or DEFAULT_LAYOUT[n])
        for p, (x0, y0, x1, y1) in zip(pg['panels'], SLOTS[lay]):
            W, H = (1920, 1080) if lay == '1' else (1860, 1020)
            p['_slot'] = ((x1 - x0) * W, (y1 - y0) * H)      # コマの枠の大きさ(px)
    return out


def panel_size(p):
    """コマの枠の形にいちばん近い絵の大きさ。story.yaml のコマに size: [横, 縦] があればそれ"""
    if p.get('size'): return tuple(p['size'])
    w, h = p['_slot']
    return min(SIZES, key=lambda s: abs(math.log((s[0] / s[1]) / (w / h))))


class Sigs:
    """何から作ったか(プロンプト・台詞など)の控え。台本を直した所だけを作り直すために使う。控えがまだない物は、いまの台本から作ったものとして扱う"""
    def __init__(self, f): self.f = f; self.d = json.loads(f.read_text()) if f.exists() else {}
    def stale(self, key, sig, exists): return not exists or (key in self.d and self.d[key] != sig)
    def set(self, key, sig): self.d[key] = sig
    def save(self): self.f.parent.mkdir(parents=True, exist_ok=True); self.f.write_text(json.dumps(self.d, ensure_ascii=False, indent=1))


def wav_len(p):
    with wave.open(str(p)) as w:
        return w.getnframes() / w.getframerate()


def run(cmd, **kw):
    r = subprocess.run([str(c) for c in cmd], **kw)
    if r.returncode: sys.exit(r.returncode)
    return r


# ---------------------------------------------------------------- 絵
def panel_prompt(story, p):
    chars = story['characters']
    parts = [str(story.get('style') or '').strip()]
    if len(p['who']) == 2 and all(is_person(chars[w]) for w in p['who']):      # 2 人のコマ:who の並びは絵の左から右。誰が左・右かを文で書く(参照の絵も同じ並びでつなぐ)
        a, b = (str(chars[w]['look']).strip() for w in p['who'])
        parts.append(f'2 characters together in one scene, one continuous background, on the left: {a}. on the right: {b}.')
    else:
        parts += [str(chars[w]['look']).strip() for w in p['who']]
    things = story.get('things') or {}
    parts.append(re.sub(r'\{(\w+)\}', lambda m: str(things[m.group(1)]).strip(), str(p['prompt']).strip()))      # {名前} は things の文に置き換える(同じ物を同じ言葉で描く)
    return ', '.join(x for x in parts if x)


def panel_refs(proj, p, chars=None):
    refs = [proj / 'refs' / f'{w}.png' for w in p['who'] if (proj / 'refs' / f'{w}.png').exists()]
    if len(refs) == 2 and p.get('two_shot'):          # 2 人のコマ:基準の絵を左右につないだ 1 枚を参照にする
        from PIL import Image
        ims = [Image.open(r).convert('RGB').resize((768, 768)) for r in refs]
        sheet = Image.new('RGB', (1536, 768), 'white'); sheet.paste(ims[0], (0, 0)); sheet.paste(ims[1], (768, 0))
        out = proj / 'build' / f"ref_{'_'.join(p['who'])}.png"; out.parent.mkdir(exist_ok=True); sheet.save(out)
        return [str(out)]
    return [str(r) for r in refs]


def cmd_refs(proj, a):
    """キャラの基準の絵と声。まだない物と、台本の look・style・seed(絵)/ voice・voice_seed(声)を変えた物だけを作る。--force で絵を全部、--force-voice で声を全部作り直す"""
    story = load(proj); chars = story['characters']
    import anima
    sigs = Sigs(proj / 'build' / 'ref_sigs.json')
    isig = lambda c: json.dumps([str(story.get('style') or ''), str(chars[c]['look']), int(chars[c].get('seed', 1))], ensure_ascii=False)
    vsig = lambda c: json.dumps([str(chars[c]['voice']), int(chars[c].get('voice_seed', 1)), str(chars[c].get('voice_sample') or '')], ensure_ascii=False)
    todo = [c for c in chars if chars[c].get('look') and (a.force or sigs.stale(c + '.png', isig(c), (proj / 'refs' / f'{c}.png').exists()))]
    vtodo = [c for c in chars if chars[c].get('voice') and (a.force_voice or sigs.stale(c + '.wav', vsig(c), (proj / 'refs' / f'{c}.wav').exists()))]
    if todo:
        proc = anima.start()
        try:
            for c in todo:
                prompt = ', '.join(x for x in [str(story.get('style') or '').strip(), str(chars[c]['look']).strip(), str(chars[c].get('ref_pose') or (REF_POSE if is_person(chars[c]) else REF_POSE_THING))] if x)
                anima.run(prompt, str(proj / 'refs' / f'{c}.png'), (1024, 1024), int(chars[c].get('seed', 1)))
        finally: anima.stop(proc)
    jobs = [{'out': str(proj / 'refs' / f'{c}.wav'), 'text': str(chars[c].get('voice_sample') or 'はじめまして。今日はいい天気ですね。よろしくお願いします。'),
             'voice': chars[c]['voice'], 'seed': int(chars[c].get('voice_seed', 1))} for c in vtodo]
    tts(proj, jobs)
    for c in chars:
        if chars[c].get('look') and (proj / 'refs' / f'{c}.png').exists(): sigs.set(c + '.png', isig(c))
        if chars[c].get('voice') and (proj / 'refs' / f'{c}.wav').exists(): sigs.set(c + '.wav', vsig(c))
    sigs.save()
    print(f'基準の絵 {len(todo)} 枚・基準の声 {len(jobs)} 本を作った(refs/)。見て・聞いて、違うなら story.yaml の look・voice・seed・voice_seed を変えて、もう一度 refs')


def cmd_draw(proj, a):
    story = load(proj); pages(story)
    import anima
    sigs = Sigs(proj / 'build' / 'panel_sigs.json')
    sig = lambda p: json.dumps([panel_prompt(story, p), list(panel_size(p)), int(p.get('seed', 1)), str(p.get('neg') or ''), [int(story['characters'][w].get('seed', 1)) for w in p['who']]], ensure_ascii=False)
    memo = Sigs(proj / 'build' / 'seeds.json')      # fix が残した絵の種。台本の prompt を変えて描き直すときも、前に引っかかった種からやり直さない
    # 絵がまだないコマと、台本の prompt・look・seed を変えたコマを描く
    todo = [p for p in story['panels'] if (p['id'] in a.only if a.only else sigs.stale(p['id'], sig(p), (proj / 'panels' / f"{p['id']}.png").exists()))]
    for p in story['panels']:      # 控えがまだない絵は、いまの台本から描いたものとして控える
        if not sigs.stale(p['id'], sig(p), (proj / 'panels' / f"{p['id']}.png").exists()): sigs.set(p['id'], sig(p))
    sigs.save()
    if not todo: print('描くコマはない(描き直すなら --only <コマid>)'); return
    t0, proc = time.time(), anima.start()
    try:
        for p in todo:
            seed = a.seed if a.seed is not None else int(p['seed']) if 'seed' in p else int(memo.d.get(p['id'], 1))
            if a.seed is not None: memo.set(p['id'], seed); memo.save()
            refs = panel_refs(proj, p)
            cur = proj / 'panels' / f"{p['id']}.png"
            if cur.exists(): (proj / 'panels' / '_old').mkdir(exist_ok=True); shutil.copy(cur, proj / 'panels' / '_old' / f"{p['id']}_before.png")      # 描き直す前の絵を取っておく
            anima.run(panel_prompt(story, p), str(proj / 'panels' / f"{p['id']}.png"), panel_size(p), seed, str(p.get('neg') or ''), **({'ref': refs} if refs else {}))
            sigs.set(p['id'], sig(p)); sigs.save()
    finally: anima.stop(proc)
    print(f'絵 {len(todo)} 枚: {time.time() - t0:.0f} 秒(1 枚 {(time.time() - t0) / len(todo):.0f} 秒)')


# ---------------------------------------------------------------- 声
def tts(proj, jobs):
    if not jobs: return
    (proj / 'build').mkdir(exist_ok=True)
    f = proj / 'build' / 'voice_jobs.json'
    f.write_text(json.dumps(jobs, ensure_ascii=False, indent=1))
    run([sys.executable, HERE / 'voice.py', '--batch', f])


def cmd_voice(proj, a):
    story = load(proj); chars = story['characters']
    jobs, sigs = [], Sigs(proj / 'build' / 'voice_sigs.json')
    for p in story['panels']:
        for l in p['lines']:
            out = proj / 'voice' / f"{l['id']}.wav"
            sig = json.dumps([l['char'], str(l['text']), l.get('style'), int(l.get('seed', 1))], ensure_ascii=False)
            stale = sigs.stale(l['id'], sig, out.exists())
            redo = (l['id'] in a.only) if a.only else stale                                      # 声がまだない台詞と、台本の文・演技を変えた台詞
            if redo or not stale: sigs.set(l['id'], sig)
            if redo:
                ref = proj / 'refs' / f"{l['char']}.wav"
                j = {'out': str(out), 'text': str(l['text']), 'style': l.get('style'), 'seed': int(l.get('seed', 1))}
                j.update({'ref': str(ref)} if ref.exists() else {'voice': chars[l['char']]['voice']})
                jobs.append(j)
    if not jobs: sigs.save(); print('作る声はない(作り直すなら --only <台詞id>)'); return
    t0 = time.time(); tts(proj, jobs); sigs.save()
    print(f'声 {len(jobs)} 本: {time.time() - t0:.0f} 秒')


# ---------------------------------------------------------------- 絵を見る(顔らしい所・込み具合・色)
FACE_MAX = 0.05      # 吹き出しが顔の芯にかかってよい割合の上限
COLOR_MIN = 0.012    # キャラの髪・服の目立つ色が、コマの絵に占める割合の下限
SEAM_MAX = 0.65      # 2 人の絵の真ん中に、上から下まで続く縦の境目がある割合の上限(参照の絵を左右につなぐので、絵も 2 枚に割れることがある)
SKIN_MAX = 40        # 基準の絵とコマの絵の、顔の肌の色の差(RGB の距離)の上限。これより離れると、日焼けしたように別人に見える


def looks(proj, story):
    """コマの絵ごとに、顔らしい所(faces)・話者の顔の中心(face_of)・込み具合(busy)・切り抜きの中心(pic_at)・色の検査(colors)を出す。
    絵を描き直すまで結果を build/look.json に取っておく。story.yaml のコマに face: [[x0, y0, x1, y1], …] があれば、顔はそちらを使う"""
    import look
    from PIL import Image
    cache_f = proj / 'build' / 'look.json'; (proj / 'build').mkdir(exist_ok=True)
    cache = json.loads(cache_f.read_text()) if cache_f.exists() else {}
    pal, tone = {}, {}
    for c, v in story['characters'].items():
        r = proj / 'refs' / f'{c}.png'
        if r.exists() and v.get('look'): tone[c] = look.skin_tone(str(r))
        if r.exists():   # 検査に使うのは、はっきりした色(彩度が高い色)だけ。灰色・白・黒は背景にもあるので使わない
            pal[c] = [col for col in look.palette(str(r)) if (max(col) - min(col)) / max(1, max(col)) > 0.35 and max(col) > 76]
    out = {}
    for p in story['panels']:
        f = proj / 'panels' / f"{p['id']}.png"
        if not f.exists(): continue
        key = f'{look.VERSION}b:{json.dumps(tone)}:{f.stat().st_mtime_ns}:{json.dumps(p.get("face"))}:{",".join(p["who"])}:{p["_slot"]}'
        if cache.get(p['id'], {}).get('key') == key: out[p['id']] = cache[p['id']]; continue
        iw, ih = Image.open(f).size
        people = [w for w in p['who'] if is_person(story['characters'][w])]
        faces = [list(b) for b in p['face']] if p.get('face') else (look.faces(str(f)) if people else [])
        d = {'key': key, 'iw': iw, 'ih': ih, 'faces': faces, 'busy': look.busy(str(f)), 'face_of': {}, 'colors': {}, 'skin': {}, 'people': len(people),
             'heads_seen': 0 if p.get('face') or not people else look.head_count(str(f))}
        if len(people) == 2: d['seam'] = look.seam(str(f))
        heads = sorted(faces[:len(people)], key=lambda b: b[0])            # 顔らしい順に人数ぶん → 左から。who の並びは絵の左から右
        d['heads'] = heads
        if len(heads) == len(people):
            d['face_of'] = {w: [round((b[0] + b[2]) / 2, 3), round((b[1] + b[3]) / 2, 3)] for w, b in zip(people, heads)}
            for w, b in zip(people, heads):      # 顔の肌の色を、基準の絵と比べる
                s = look.skin_tone(str(f), b)
                if s and tone.get(w): d['skin'][w] = [s, round(math.dist(s, tone[w]))]
        if heads and abs(math.log((iw / ih) / (p['_slot'][0] / p['_slot'][1]))) > 0.1:   # 絵と枠の形が違う:顔が切れないように、顔を中心に切る
            d['pic_at'] = [round(sum((b[0] + b[2]) / 2 for b in heads) / len(heads), 3), round(sum((b[1] + b[3]) / 2 for b in heads) / len(heads), 3), 1]
        for w in people:      # 色の検査は人だけ(小物・動物は絵の中で小さく、色の割合では測れない)
            if pal.get(w): d['colors'][w] = [[col, s] for col, s in zip(pal[w], look.color_share(str(f), pal[w]))]
        out[p['id']] = d
    cache_f.write_text(json.dumps(out, ensure_ascii=False))
    return out


# ---------------------------------------------------------------- 時刻の割り付け
def cmd_timeline(proj, a):
    story = load(proj); pages(story)
    t, cuts, panel, lines, say, est, warn = 0.0, {}, {}, {}, {}, 0, []
    seen = looks(proj, story)
    title_card = float(story.get('title_card', TITLE_CARD)) if story.get('title') else 0.0
    t = title_card                                  # 頭に題の札(story.yaml の title_card: 0 で出さない)
    for p in story['panels']:
        start = t; x = start + float(p.get('lead', LEAD))
        for l in p['lines']:
            f = proj / 'voice' / f"{l['id']}.wav"
            if f.exists(): d = wav_len(f)
            else: d = 0.45 + 0.17 * len(str(l['text'])); est += 1      # 声がまだないときは文字数から見積もる(実際の声で ±1 割ほど変わる)
            say[l['id']] = {k: v for k, v in {'char': l['char'], 'text': str(l.get('show') or l['text']), 'at': round(x, 3), 'len': round(d, 3), 'bubble': l.get('bubble'), 'pos': l.get('pos'), 'tail': l.get('tail'), 'size': l.get('size')}.items() if v is not None}
            x += d + GAP
        end = x - GAP + float(p.get('tail', TAIL)) if p['lines'] else start
        end = max(end, start + float(p.get('min', MIN_PANEL)))
        end = round(end * FPS) / FPS                       # コマの境目を映像の 1 コマに合わせる
        cuts[p['id']] = [round(start, 4), round(end, 4)]
        if end - start > float(p.get('max', MAX_PANEL)): warn.append(f"{p['id']} が長い({end - start:.1f} 秒)。絵が止まって見えるので、台詞を分けてコマを足す")
        panel[p['id']] = {'pic': p['id'], 'who': p['who'], 'props': sum(1 for w in p['who'] if not is_person(story['characters'][w])), **{k: p[k] for k in ('page', 'layout', 'cam', 'amount', 'fx', 'focus_at', 'shake', 'kaki', 'balloon', 'tint', 'pic_at') if k in p}}
        if 'layout' in panel[p['id']]: panel[p['id']]['layout'] = str(panel[p['id']]['layout'])
        lk = seen.get(p['id'])
        if lk:      # 絵から見つけた、顔らしい所・話者の顔・込み具合(吹き出しの置き場所としっぽに使う)
            panel[p['id']].update({k: lk[k] for k in ('iw', 'ih', 'faces', 'heads', 'face_of', 'busy')})
            if p.get('keep'): panel[p['id']]['keep'] = [list(b) for b in p['keep']]      # 吹き出しで隠したくない所(絵の中の割合)
            if 'pic_at' not in p and lk.get('pic_at'): panel[p['id']]['pic_at'] = lk['pic_at']
            elif 'pic_at' not in p and p['who'] and (lk['iw'] / lk['ih']) < (p['_slot'][0] / p['_slot'][1]) * 0.9: panel[p['id']]['pic_at'] = [0.5, 0.36, 1]   # 顔が見つからないときは上寄り
        if p['lines']: lines[p['id']] = [l['id'] for l in p['lines']]
        t = end
    tl = {'title': str(story.get('title') or ''), 'title_card': title_card, 'duration': round(t + 0.6, 2), 'cuts': cuts, 'panel': panel, 'lines': lines, 'say': say}
    (proj / 'build').mkdir(exist_ok=True)
    (proj / 'build' / 'timeline.json').write_text(json.dumps(tl, ensure_ascii=False, indent=1))
    print(f"尺 {tl['duration']:.1f} 秒 / コマ {len(cuts)} / 台詞 {len(say)} 本" + (f'(うち {est} 本は声がまだなく、長さは見積もり)' if est else ''))
    for w in warn: print('注意:', w)
    return tl


def cmd_mix(proj, a):
    tl = json.loads((proj / 'build' / 'timeline.json').read_text())
    ins, filt, names = [], [], []
    for i, (lid, s) in enumerate(tl['say'].items()):
        f = proj / 'voice' / f'{lid}.wav'
        if not f.exists(): sys.exit(f'声がない: {f}(comic.py voice を先に)')
        ins += ['-i', f]; ms = int(round(s['at'] * 1000))
        filt.append(f'[{i}:a]aresample=48000,adelay={ms}:all=1[a{i}]'); names.append(f'[a{i}]')
    out = proj / 'build' / 'mix.wav'
    if not names:
        run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', tl['duration'], out]); return
    filt.append(f"{''.join(names)}amix=inputs={len(names)}:normalize=0,apad,atrim=0:{tl['duration']}[m]")
    run(['ffmpeg', '-y', '-loglevel', 'error', *ins, '-filter_complex', ';'.join(filt), '-map', '[m]', '-ar', '48000', '-ac', '1', out])
    print(f'音: {out}({wav_len(out):.1f} 秒)')


# ---------------------------------------------------------------- 検査・書き出し
def node(proj, *args, check=True):
    r = subprocess.run(['node', str(HERE / 'render.mjs'), str(proj), *[str(x) for x in args]])
    if check and r.returncode: sys.exit(r.returncode)
    return r.returncode


def cmd_check(proj, a, quiet=False):
    """書き出しの前の検査。文字の重なり・吹き出しが顔にかかる・キャラの色が出ていない、を調べて build/check_report.json に書く。
    戻り値は {コマid: [理由, …]}(直すべきもの)"""
    cmd_timeline(proj, a)
    node(proj, '--check', check=False)
    story = load(proj); pages(story); seen = looks(proj, story)
    chk = json.loads((proj / 'build' / 'check.json').read_text())
    bad, soft, note = {}, {}, {}      # 直す / 確かめる(描き直すと変わるもの)/ 確かめる(台本を直すもの)
    for o in chk.get('overlaps') or []: bad.setdefault(o.split(':')[0].split('/')[0], []).append('文字が重なる: ' + o)
    for m in chk.get('missing') or []: bad.setdefault(m, []).append('絵がまだない')
    for b in chk.get('balloons') or []:
        if b['face'] > FACE_MAX: bad.setdefault(b['pid'], []).append(f"{'描き文字' if b.get('kaki') else '吹き出し'} {b['id']} が顔にかかる({b['face'] * 100:.0f}%)")
        if b.get('order'): note.setdefault(b['pid'], []).append(f"吹き出し {b['id']} が、前の吹き出しより先に読める場所(右か上)にある。読む順は右から左・上から下。台詞に pos: [横, 縦] を書くか、コマを分ける")
        if b.get('wrong'): note.setdefault(b['pid'], []).append(f"吹き出し {b['id']} が、話者よりほかの人の顔に近い。静止画を見て、誰の台詞か分かりにくければ台詞に pos: [横, 縦] を書く")
    for p in story['panels']:
        lk = seen.get(p['id'])
        if not lk: continue
        if len(p['who']) == 2 and len(p['lines']) == 2: note.setdefault(p['id'], []).append('2 人のコマに台詞が 2 つある。顔と吹き出しで絵が埋まりやすい。静止画を見て、込んでいたら台詞を 1 つにするか、1 人ずつのコマに分ける')
        n = lk.get('people', len(p['who']))
        if n and len(lk['faces']) < n: soft.setdefault(p['id'], []).append(f"顔らしい所が {len(lk['faces'])} つしか見つからない(描く人は {n} 人)。絵を見て、人数と顔が合っているか確かめる")
        if n and lk.get('heads_seen', 0) > n: bad.setdefault(p['id'], []).append(f"顔が {lk['heads_seen']} つある(描く人は {n} 人)。同じ人が何人も描かれているかもしれない。prompt に時間の順(〜してから〜)や、2 つの表情を書いていないか確かめる")
        if lk.get('seam', 0) > SEAM_MAX: soft.setdefault(p['id'], []).append(f"絵が左右 2 枚に割れているかもしれない(真ん中の縦の境目 {lk['seam']})。2 人が同じ場所にいる 1 枚の絵になっているか確かめる")
        for w, (s, dist) in (lk.get('skin') or {}).items():
            if dist > SKIN_MAX: soft.setdefault(p['id'], []).append(f'{w} の顔の肌の色 rgb{tuple(s)} が基準の絵と違う(差 {dist})。日焼けしたように別人に見えるかもしれない')
        for w, cols in lk['colors'].items():
            for col, share in cols:
                if share < COLOR_MIN: soft.setdefault(p['id'], []).append(f'{w} の色 rgb{tuple(col)} がほとんど出ていない({share * 100:.1f}%)。髪か服が基準の絵と違うかもしれない')
    rep = {'bad': bad, 'soft': soft, 'note': note}
    (proj / 'build' / 'check_report.json').write_text(json.dumps(rep, ensure_ascii=False, indent=1))
    if not quiet:
        for k, v in bad.items():
            for x in v: print(f'直す: {k}: {x}')
        for k, v in list(soft.items()) + list(note.items()):
            for x in v: print(f'確かめる: {k}: {x}')
        print(f'検査: 直す {sum(map(len, bad.values()))} 件 / 確かめる {sum(map(len, soft.values())) + sum(map(len, note.values()))} 件(build/check_report.json)')
    return rep


def cmd_fix(proj, a):
    """検査で引っかかったコマだけを、種を変えて描き直す(最大 --tries 回。既定 3)。前の絵は panels/_old/ に取っておき、いちばん引っかかりの少ない絵を残す"""
    import anima
    score = lambda rep, pid: 10 * len(rep['bad'].get(pid, [])) + len(rep['soft'].get(pid, []))
    rep = cmd_check(proj, a, quiet=True)
    story = load(proj); pages(story); P = {p['id']: p for p in story['panels']}
    todo = [k for k in list(rep['bad']) + list(rep['soft']) if k in P and (proj / 'panels' / f'{k}.png').exists()]
    todo = list(dict.fromkeys(todo))
    if not todo: print('描き直すコマはない'); return cmd_check(proj, a)
    old = proj / 'panels' / '_old'; old.mkdir(exist_ok=True)
    memo = Sigs(proj / 'build' / 'seeds.json')
    base = {k: int(P[k]['seed']) if 'seed' in P[k] else int(memo.d.get(k, 1)) for k in todo}      # いまの絵の種
    log = {k: {'reasons': rep['bad'].get(k, []) + rep['soft'].get(k, []), 'tries': []} for k in todo}
    for k in todo:
        for x in log[k]['reasons']: print(f'描き直す理由: {k}: {x}')
    best = {}                                                    # コマ → (点, 取っておいた絵, 種)
    for k in todo:
        shutil.copy(proj / 'panels' / f'{k}.png', old / f'{k}_s{base[k]}.png'); best[k] = (score(rep, k), old / f'{k}_s{base[k]}.png', base[k])
    n_drawn, proc = 0, None
    try:
        for r in range(1, a.tries + 1):
            cur = [k for k in todo if best[k][0] > 0]
            if not cur: break
            if proc is None: proc = anima.start()
            for k in cur:
                refs = panel_refs(proj, P[k])
                anima.run(panel_prompt(story, P[k]), str(proj / 'panels' / f'{k}.png'), panel_size(P[k]), base[k] + r, str(P[k].get('neg') or ''), **({'ref': refs} if refs else {}))
                shutil.copy(proj / 'panels' / f'{k}.png', old / f'{k}_s{base[k] + r}.png'); n_drawn += 1
            rep = cmd_check(proj, a, quiet=True)
            for k in cur:
                s = score(rep, k)
                print(f"描き直し {r} 回目: {k} 種 {base[k] + r} → 引っかかり {s}(それまでの最少 {best[k][0]})" + ''.join(f'\n    残り: {x}' for x in rep['bad'].get(k, []) + rep['soft'].get(k, [])))
                log[k]['tries'].append({'seed': base[k] + r, 'score': s, 'left': rep['bad'].get(k, []) + rep['soft'].get(k, [])})
                if s < best[k][0]: best[k] = (s, old / f'{k}_s{base[k] + r}.png', base[k] + r)
    finally: anima.stop(proc)
    for k in todo:
        shutil.copy(best[k][1], proj / 'panels' / f'{k}.png'); memo.set(k, best[k][2]); log[k]['kept_seed'] = best[k][2]      # いちばん引っかかりの少ない絵を残す
    memo.save(); (proj / 'build' / 'fix_log.json').write_text(json.dumps(log, ensure_ascii=False, indent=1))
    print(f'描き直した絵 {n_drawn} 枚。残した絵: ' + ', '.join(f'{k}={best[k][1].stem}' for k in todo) + '(理由と結果は build/fix_log.json)')
    return cmd_check(proj, a)


def cmd_sheet(proj, a):
    """基準の絵とコマの絵を名前つきで 1 枚に並べる(out/panels_sheet.jpg)。同じキャラの顔・髪・服がそろっているかを目で確かめる"""
    from PIL import Image, ImageDraw
    story = load(proj)
    fs = [proj / 'refs' / f'{c}.png' for c in story['characters']] + [proj / 'panels' / f"{p['id']}.png" for p in story['panels']]
    fs = [f for f in fs if f.exists()]
    if not fs: sys.exit('まだ絵がない')
    W, H, cols = 480, 360, 4
    sheet = Image.new('RGB', (W * cols, (H + 28) * ((len(fs) + cols - 1) // cols)), 'white'); d = ImageDraw.Draw(sheet)
    for k, f in enumerate(fs):
        im = Image.open(f).convert('RGB'); im.thumbnail((W - 8, H - 8))
        x, y = (k % cols) * W, (k // cols) * (H + 28)
        sheet.paste(im, (x + (W - im.width) // 2, y + 28 + (H - im.height) // 2))
        d.text((x + 8, y + 6), ('ref: ' if f.parent.name == 'refs' else '') + f.stem, fill='black')
    (proj / 'out').mkdir(exist_ok=True); out = proj / 'out' / 'panels_sheet.jpg'; sheet.save(out, quality=88); print(out)


def cmd_read(proj, a):
    """画面に出る文字(吹き出し・語りの四角・描き文字)だけを、出る順に並べる(build/balloon_read.md)。
    話者の名前も絵の説明も入れない。これだけを読んで話が分かるかを確かめる(読む人に筋が伝わるかの検査)"""
    story = load(proj); out = ['# 画面に出る文字だけ(出る順)', '']
    n = 0
    for p in story['panels']:
        for l in p['lines']:
            if l.get('bubble') == 'none': continue
            n += 1; out.append(f"{n}. {'〔語り〕' if l.get('bubble') == 'narr' else ''}{str(l.get('show') or l['text'])}")
        for k in p.get('kaki') or []: out.append(f"   〔描き文字〕{k['text']}")
    (proj / 'build').mkdir(exist_ok=True); f = proj / 'build' / 'balloon_read.md'; f.write_text('\n'.join(out) + '\n')
    print('\n'.join(out)); print(f'→ {f}')


def cmd_stills(proj, a):
    """コマごとに 1 枚ずつ(吹き出しが全部出たあと)の静止画を out/stills/ に書く。--at 秒 … で時刻を指定"""
    tl = cmd_timeline(proj, a)
    ts = a.at or [round(s + (e - s) * 0.9, 2) for s, e in tl['cuts'].values()]
    node(proj, '--stills', *ts)


def cmd_render(proj, a):
    rep = cmd_check(proj, a)
    if rep['bad'] and not a.draft: sys.exit('直す所が残っている(--draft ならそのまま書き出せる)')
    cmd_mix(proj, a)
    t0 = time.time()
    node(proj, *(['--draft'] if a.draft else []), '--jobs', a.jobs)
    print(f'書き出し: {time.time() - t0:.0f} 秒')


def cmd_all(proj, a):
    cmd_refs(proj, a); cmd_draw(proj, a); cmd_voice(proj, a)
    rep = cmd_fix(proj, a)
    if rep['bad']: sys.exit('直す所が残っている(上の「直す」)。story.yaml を直して(台詞を短くする・pos を書く・絵の prompt を変える)から、もう一度 all')
    cmd_render(proj, a)


def cmd_doctor(a):
    ok = True
    def say(good, name, note=''):
        nonlocal ok; ok = ok and good
        print(('ある  ' if good else 'ない  ') + name + (f'  … {note}' if note and not good else ''))
    for m in ('yaml', 'PIL', 'numpy'):
        try: __import__(m); say(True, f'Python の {m}')
        except ImportError: say(False, f'Python の {m}', 'pip install pyyaml pillow numpy')
    v = subprocess.run(['node', '-v'], capture_output=True, text=True).stdout.strip() if shutil.which('node') else ''
    say(bool(v) and int(v.lstrip('v').split('.')[0]) >= 22, f'Node 22 以上({v or "なし"})', 'macOS: brew install node')
    say(bool(shutil.which('ffmpeg')), 'ffmpeg', 'macOS: brew install ffmpeg')
    say(bool(shutil.which('uv')), 'uv(Irodori-TTS を動かす)', 'macOS: brew install uv')
    sys.path.insert(0, str(HERE)); import anima
    d = anima.comfy_dir()
    say(anima.up() or bool(d and (d / 'main.py').exists()), f'ComfyUI({anima.URL} で動いているか、ANIMA_DIR にある)', '環境変数 ANIMA_DIR に ComfyUI のフォルダを書く')
    if anima.up(): say(anima.has_snapref(), '参照アダプタ SnapRef のノード(なくても動くが、顔がそろいにくい)')
    r = os.environ.get('IRODORI_DIR')
    say(bool(r) and (Path(r).expanduser() / 'pyproject.toml').exists(), 'Irodori-TTS(IRODORI_DIR)', '環境変数 IRODORI_DIR に Irodori-TTS のフォルダを書く')
    print('そろっている' if ok else 'ないものを入れてから進む')
    sys.exit(0 if ok else 1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['doctor', 'refs', 'draw', 'voice', 'timeline', 'mix', 'check', 'fix', 'sheet', 'stills', 'read', 'render', 'all'])
    ap.add_argument('project', nargs='?')
    ap.add_argument('--only', nargs='+', default=[]); ap.add_argument('--seed', type=int)
    ap.add_argument('--force', action='store_true'); ap.add_argument('--force-voice', action='store_true'); ap.add_argument('--draft', action='store_true'); ap.add_argument('--jobs', type=int, default=4)
    ap.add_argument('--tries', type=int, default=3); ap.add_argument('--at', nargs='+', type=float)
    a = ap.parse_args()
    sys.path.insert(0, str(HERE))
    sys.stdout.reconfigure(line_buffering=True)
    if a.cmd == 'doctor': return cmd_doctor(a)
    if not a.project: ap.error('作品のフォルダを書く')
    proj = Path(a.project).resolve()
    globals()['cmd_' + a.cmd](proj, a)


if __name__ == '__main__':
    main()
