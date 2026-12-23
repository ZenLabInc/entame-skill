"""組んだ本を点検する。文字の位置は、Chrome で実際に描いた結果から測る。

  python3 check.py book.json --out DIR      (bunko.py check と同じ)

見る所:はみ出し(版面・ページの外の字)/禁則(行頭の「、。」』)ー…」・行末の「「『(」)/1 ページの行数/ルビがページの外/
ノンブル/ページの順(表紙 → 口絵 → 扉 → 本文)/挿絵の抜けと場所(場面から 3 ページ以内)/挿絵が白黒か/PDF のページ数/EPUB の必須ファイル。
機械で見切れないもの(顔が同じ人か・絵の崩れ・字の形)は OK と言わず、最後に「目で見ること」を出す。
"""
import html as H, json, re, sys, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import text as T

EYES = '''目で見ること(機械では見切れない):
- {out}/pages/ の表紙・口絵・挿絵で、主人公が同じ人に見えるか(髪型・髪の色・目の色・服)
- 絵の指・手・顔の崩れ、絵の中に字や印のような模様が出ていないか
- 三点リーダー「…」とダッシュ「―」が縦向きに描かれているか(本文のページの絵を拡大して見る)'''


def measure(out, page_html):
    import bunko
    r = bunko.run_chrome(out, ['--virtual-time-budget=15000', '--dump-dom', Path(page_html).resolve().as_uri() + '#measure'], timeout=180)
    m = re.search(r'<pre id="measure">(.*?)</pre>', r.stdout, re.S)
    if not m: raise RuntimeError('Chrome で位置を測れませんでした: ' + r.stderr[-800:])
    return json.loads(H.unescape(m.group(1)))


def columns(chars, tol=2.0):
    """字の位置 → 行(縦の列)。右の列から順に、上から並べる"""
    cols = []
    for c in sorted(chars, key=lambda c: -(c['l'] + c['r']) / 2):
        x = (c['l'] + c['r']) / 2
        if cols and abs(cols[-1]['x'] - x) <= tol + (c['r'] - c['l']) * .3: cols[-1]['c'].append(c)
        else: cols.append({'x': x, 'c': [c]})
    for col in cols: col['c'].sort(key=lambda c: c['t'])
    return cols


def check_measure(M, b, lines=16):
    R = []
    add = lambda item, ok, value, fix='': R.append({'item': item, 'ok': bool(ok), 'value': value, 'fix': fix})
    P = M['pages']
    kinds = [('cover' if 'cover' in p['cls'] else 'kuchie' if 'kuchie' in p['cls'] else 'blank' if 'blank' in p['cls'] else 'tobira' if 'tobira' in p['cls'] else 'illust' if 'illust' in p['cls'] else 'text' if 'text' in p['cls'] else '?') for p in P]
    first_text = kinds.index('text') if 'text' in kinds else -1
    ft = [k for k in kinds[:first_text]] if first_text > 0 else kinds
    ok_order = bool(ft) and ft[0] == 'cover' and 'kuchie' in ft and ft[-1] == 'tobira' and all(k in ('kuchie', 'blank') for k in ft[1:-1]) and first_text == 4
    add('ページの順(表紙 → 口絵 → 扉 → 本文)', ok_order, ' '.join(kinds[:6]) + ' …', '表紙・口絵・扉の順に並べ、本文は 5 ページ目(場所 4 = 見開きの左)から')
    ob = P[0].get('obi') if P else None
    if ob:
        bad = [h for h in ob['heads'][1:] if h in T.HEAD_NG]
        add('帯の文句(2 行まで・小さな文句に重ならない・行頭の禁則)', ob['lines'] <= 2 and not ob['overlap'] and not bad,
            f'{ob["lines"]} 行' + ('・小さな文句に重なる' if ob['overlap'] else '') + (f'・行頭に「{"".join(bad)}」' if bad else ''), '帯の文句を 1 行 16 字まで・2 行までに縮める(改行は \\n)')
    kb = [f'p{i + 1}「{h}」' for i, p in enumerate(P) for k in p.get('kin', []) for h in k['heads'][1:] if h in T.HEAD_NG]
    add('表紙・口絵の横書きの禁則(行頭)', not kb, f'{len(kb)} か所' + (' … ' + ' '.join(kb[:5]) if kb else ''), '帯・紹介文の言い回しを変えるか短くする')
    found, hidden = 0, []
    for i, p in enumerate(P):
        ls = p.get('ls', [])
        for j, c in enumerate(ls):
            if 'sep' not in c.split(): continue
            found += 1
            if 'mark' not in c.split() and (j == 0 or j == len(ls) - 1 or j >= lines - 1): hidden.append(f'p{i + 1}')
    exp = M.get('seps', 0)
    add('場面の区切り(空行)が読者に見える', found == exp and not hidden, f'原稿 {exp} か所 / 本 {found} か所' + (f'・ページの頭か終わりの空行 {" ".join(hidden)}' if hidden else ''),
        'ページの頭か終わりに当たる区切りには「◇」を置く')
    thin = [f'p{i + 1}' for i, p in enumerate(P) for w in p.get('lw', []) if w < 5]
    add('空の行(場面の区切り)にも 1 行ぶんの幅がある', not thin, f'幅のない行 {len(thin)}' + (' … ' + ' '.join(thin[:5]) if thin else ''), '空の行に全角の空白を入れる')
    over, head, tail, many, rubyout, pairs = [], [], [], [], [], []
    nombres = []
    for i, p in enumerate(P):
        if kinds[i] != 'text': continue
        hn = p.get('han'); W, Hh = p['w'], p['h']
        for c in p['chars']:
            outside_page = c['l'] < -.5 or c['t'] < -.5 or c['r'] > W + .5 or c['b'] > Hh + .5
            outside_han = hn and (c['l'] < hn['l'] - 1.5 or c['r'] > hn['r'] + 1.5 or c['t'] < hn['t'] - 1.5 or c['b'] > hn['b'] + 1.5)
            if outside_page or outside_han: over.append(f'p{i + 1}「{c["c"]}」')
        body = [c for c in p['chars'] if not c.get('h2')]
        cols = columns(body)
        if len(cols) > lines: many.append(f'p{i + 1}: {len(cols)} 行')
        for j, col in enumerate(cols):
            f, l = col['c'][0]['c'], col['c'][-1]['c']
            if j + 1 < len(cols) and l in '…―‥' and cols[j + 1]['c'][0]['c'] == l and (len(col['c']) < 2 or col['c'][-2]['c'] != l):
                pairs.append(f'p{i + 1}「{l}|{l}」')
            if f[0] in T.HEAD_NG: head.append(f'p{i + 1}「{"".join(x["c"] for x in col["c"][:4])}…」')
            if l[-1] in T.TAIL_NG: tail.append(f'p{i + 1}「…{"".join(x["c"] for x in col["c"][-4:])}」')
        for r in p['rts']:
            if r['l'] < 0 or r['r'] > W or r['t'] < 0 or r['b'] > Hh: rubyout.append(f'p{i + 1}「{r["c"]}」')
        if 'chap' not in p['cls']: nombres.append((i, p['nombre']))      # 章の始まりのページは隠しノンブル
    add('はみ出し(版面・ページの外の字)', not over, f'{len(over)} 字' + (' … ' + ' '.join(over[:6]) if over else ''), '1 ページに入れる行を減らす(組み方の行送り・字数を見直す)')
    add('1 ページの行数', not many, '全ページ ' + str(lines) + ' 行以内' if not many else ' / '.join(many[:6]), '1 ページの行数を守ってページを分ける')
    add('禁則(行頭)', not head, f'{len(head)} か所' + (' … ' + ' '.join(head[:5]) if head else ''), '行頭に来た約物の前の字を次の行へ送る(追い出し)')
    add('禁則(行末)', not tail, f'{len(tail)} か所' + (' … ' + ' '.join(tail[:5]) if tail else ''), '行末の始め括弧を次の行へ送る')
    add('禁則(「……」「――」を行で分けない)', not pairs, f'{len(pairs)} か所' + (' … ' + ' '.join(pairs[:5]) if pairs else ''), '2 つ続きの約物は同じ行に入れる')
    add('ルビがページの外', not rubyout, f'{len(rubyout)} か所' + (' … ' + ' '.join(rubyout[:5]) if rubyout else ''))
    bad = [f'p{i + 1}' for i, nb in nombres if not nb or not nb['t'].strip() or nb['l'] < 0 or nb['b'] > P[i]['h']]
    nums = [int(nb['t']) for i, nb in nombres if nb and nb['t'].strip().isdigit()]
    seq = all(b2 > a2 for a2, b2 in zip(nums, nums[1:]))
    add('ノンブル', not bad and seq and nums, f'本文 {len(nombres)} ページ中 抜け {len(bad)}' + ('' if seq else '・順番が乱れている'), '本文の全ページにページ番号を入れる')
    # 挿絵
    pos = {}
    for i, p in enumerate(P):
        for im in p['imgs']:
            if im.get('illust'): pos[im['illust']] = (i, im['ok'])
    anc = {a: i for i, p in enumerate(P) for a in p['anchors']}
    for il in b['illusts']:
        k = il['id']
        if k not in pos: add(f'挿絵 {k}', False, 'ページにない', '組版で挿絵のページを入れる'); continue
        i, ok = pos[k]
        if not ok: add(f'挿絵 {k}', False, f'p{i + 1} の絵が読めない', 'img/ に絵があるかを見る'); continue
        if k not in anc: add(f'挿絵 {k} の場所', False, f'p{i + 1}。場面の段落(after の文)が本文に見つからない', 'book.json の after を本文の字どおりに書く'); continue
        d = i - anc[k]
        spread = lambda j: (j + 1) // 2                               # 場所 1・2 が見開き 1(奇数が右、偶数が左)
        add(f'挿絵 {k} の場所', 1 <= d <= 4 and spread(i) > spread(anc[k]), f'場面は p{anc[k] + 1}、挿絵は p{i + 1}' + ('(同じ見開き:場面の文より先に絵が見える)' if spread(i) == spread(anc[k]) else ''),
            '場面の見開きを読み終えた後の見開きに入れる')
        add(f'挿絵 {k} が見開きの左', i % 2 == 0, '左' if i % 2 == 0 else '右', '次の見開きの左のページに入れる')
        if 'illust' not in P[i]['cls']: add(f'挿絵 {k} が 1 ページ全面', False, P[i]['cls'])
    for i, p in enumerate(P):
        for im in p['imgs']:
            if not im['ok']: add(f'p{i + 1} の絵', False, f'{im["src"]} が読めない', '絵のファイルがあるかを見る')
    return R


def check_images(b, out):
    R = []
    add = lambda item, ok, value, fix='': R.append({'item': item, 'ok': bool(ok), 'value': value, 'fix': fix})
    for il in b['illusts']:
        p = out / f'img/{il["id"]}.jpg'
        if not p.exists(): add(f'挿絵 {il["id"]} の絵', False, 'ない'); continue
        a = np.asarray(Image.open(p).convert('RGB'), np.float32); sat = (a.max(2) - a.min(2)).mean()
        add(f'挿絵 {il["id"]} が白黒', sat < 6, f'色の濃さ {sat:.1f}(6 未満で白黒)', '挿絵は白黒にする')
    p = out / 'img/cover.jpg'
    if p.exists():
        a = np.asarray(Image.open(p).convert('RGB'), np.float32); sat = (a.max(2) - a.min(2)).mean()
        add('表紙がカラー', sat > 20, f'色の濃さ {sat:.1f}')
    return R


def check_edges(paths):
    """全面の絵のページ(表紙・口絵・挿絵)の縁に、白い線(絵が届いていない所)がないか。縁の 2 列のうち 9 割以上が白で、
    その内側(6〜12 画素)は白くないなら、白い線とみなす"""
    bad = []
    for p in paths:
        a = np.asarray(Image.open(p).convert('L'), np.int16)
        for name, edge, inner in (('下', a[-2:], a[-12:-6]), ('上', a[:2], a[6:12]), ('右', a[:, -2:].T, a[:, -12:-6].T), ('左', a[:, :2].T, a[:, 6:12].T)):
            if (edge >= 250).mean() > .9 and (inner >= 250).mean() < .6: bad.append(f'{Path(p).name} の{name}')
    return [{'item': '全面の絵のページの縁に白い線がない', 'ok': not bad, 'value': f'{len(paths)} ページ中 {len(bad)} か所' + (' … ' + ' '.join(bad[:5]) if bad else ''),
             'fix': '絵をページより少し大きく敷く(はみ出しは切れる)'}]


def pdf_pages(path):
    d = Path(path).read_bytes()
    n = len(re.findall(rb'/Type\s*/Page(?![a-zA-Z])', d))
    if n == 0:
        m = re.findall(rb'/Count\s+(\d+)', d); n = max(int(x) for x in m) if m else 0
    return n


def check_pdf(path, n):
    R = []
    if not Path(path).exists(): return [{'item': 'PDF', 'ok': False, 'value': 'ない', 'fix': 'build を実行する'}]
    k = pdf_pages(path)
    R.append({'item': 'PDF のページ数', 'ok': k == n, 'value': f'PDF {k} ページ / 組んだページ {n}', 'fix': '1 ページが 2 枚に割れていないか(版面の大きさ)を見る'})
    return R


def check_epub(path):
    R = []
    add = lambda item, ok, value, fix='': R.append({'item': item, 'ok': bool(ok), 'value': value, 'fix': fix})
    if not Path(path).exists(): add('EPUB', False, 'ない'); return R
    try: z = zipfile.ZipFile(path)
    except zipfile.BadZipFile: add('EPUB', False, 'zip として開けない'); return R
    names = z.namelist(); info = z.infolist()
    add('EPUB の mimetype(先頭・無圧縮)', names and names[0] == 'mimetype' and info[0].compress_type == zipfile.ZIP_STORED and z.read('mimetype') == b'application/epub+zip',
        names[0] if names else '空', 'mimetype を最初に無圧縮で入れる')
    if 'META-INF/container.xml' not in names: add('EPUB の container.xml', False, 'ない'); return R
    ns = {'c': 'urn:oasis:names:tc:opendocument:xmlns:container', 'o': 'http://www.idpf.org/2007/opf'}
    try:
        opf_path = ET.fromstring(z.read('META-INF/container.xml')).find('.//c:rootfile', ns).get('full-path')
        opf = ET.fromstring(z.read(opf_path))
    except Exception as e:
        add('EPUB の package.opf', False, f'読めない: {e}'); return R
    base = opf_path.rsplit('/', 1)[0] + '/' if '/' in opf_path else ''
    items = opf.findall('.//o:manifest/o:item', ns)
    miss = [i.get('href') for i in items if base + i.get('href') not in names]
    add('EPUB の中身がそろう', not miss, f'{len(items)} 件中 抜け {len(miss)}' + (' … ' + ' '.join(miss[:4]) if miss else ''))
    add('EPUB の目次(nav)', any('nav' in (i.get('properties') or '') for i in items), '')
    sp = opf.find('.//o:spine', ns)
    add('EPUB が右開き', sp is not None and sp.get('page-progression-direction') == 'rtl', sp.get('page-progression-direction') if sp is not None else 'spine がない', 'spine に page-progression-direction="rtl"')
    meta = {m.tag.split('}')[1]: (m.text or '') for m in opf.find('.//o:metadata', ns)}
    add('EPUB の書誌(identifier・title・language)', all(meta.get(k) for k in ('identifier', 'title', 'language')), ' '.join(f'{k}={meta.get(k, "")[:12]}' for k in ('title', 'language')))
    bad = []
    for i in items:
        if i.get('media-type') == 'application/xhtml+xml':
            try: ET.fromstring(z.read(base + i.get('href')))
            except Exception as e: bad.append(f'{i.get("href")}: {e}')
    add('EPUB の XHTML が正しい', not bad, '全部読める' if not bad else ' / '.join(bad[:3]))
    css = ''.join(z.read(n).decode('utf-8', 'ignore') for n in names if n.endswith('.css'))
    add('EPUB が縦書き', 'vertical-rl' in css, 'writing-mode: vertical-rl' if 'vertical-rl' in css else 'ない')
    return R


def main(b, out, page_html=None):
    out = Path(out); page_html = page_html or out / 'book.html'
    M = measure(out, page_html)
    full = [out / f'pages/p{i + 1:03d}.png' for i, p in enumerate(M['pages']) if any(k in p['cls'] for k in ('cover', 'kuchie', 'illust'))]
    R = check_measure(M, b) + check_images(b, out) + check_edges([f for f in full if f.exists()]) + check_pdf(out / 'bunko.pdf', len(M['pages'])) + check_epub(out / 'book.epub')
    (out / 'check.json').write_text(json.dumps(R, ensure_ascii=False, indent=1))
    ng = [x for x in R if not x['ok']]
    lines = [('OK ' if x['ok'] else 'NG ') + x['item'] + ' … ' + x['value'] + ('' if x['ok'] or not x['fix'] else f'  → {x["fix"]}') for x in R]
    lines.append(f'\n機械の点検: {len(R)} 項目中 NG {len(ng)}(全 {len(M["pages"])} ページ)\n' + EYES.format(out=out))
    (out / 'check.txt').write_text('\n'.join(lines) + '\n'); print('\n'.join(lines))
    return 1 if ng else 0


if __name__ == '__main__':
    import argparse, bunko
    ap = argparse.ArgumentParser(); ap.add_argument('book'); ap.add_argument('--out', required=True); a = ap.parse_args()
    sys.exit(main(bunko.load(a.book), Path(a.out).resolve()))
