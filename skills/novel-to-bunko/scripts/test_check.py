"""点検がちゃんと NG を出すかの確かめ。わざと壊した入力を作り、NG になることを見る(絵の生成なし。Chrome は使う)。

  python3 test_check.py [作業フォルダ]      (既定はこのスキルのフォルダの _test/。終わったら消してよい)
"""
import json, shutil, sys, zipfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bunko, check, text as T

work = Path(sys.argv[1] if len(sys.argv) > 1 else HERE.parent / '_test').resolve(); work.mkdir(parents=True, exist_ok=True)
fails = []


def expect(name, cond):
    print(('通過 ' if cond else '失敗 ') + name)
    if not cond: fails.append(name)


def html_of(pages):
    js = (HERE / 'measure.js').read_text()
    p = work / 't.html'
    p.write_text(f'<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><style>{bunko.css()}</style></head><body>{"".join(pages)}<script>{js}</script></body></html>')
    return p


def ng(R, key):
    return [x for x in R if key in x['item'] and not x['ok']]


def front():
    return [bunko.page('full cover', ''), bunko.page('kuchie', ''), bunko.page('kuchie', ''), bunko.page('tobira', '')]   # 場所 0〜3。本文は 4(見開きの左)から


def text_page(lines, n=1, extra=''):
    body = ''.join(f'<div class="l j">{l}</div>' for l in lines)
    return bunko.page('text ' + ('odd' if n % 2 else 'even'), f'<div class="han">{body}</div>{extra}', n)


Image.new('L', (100, 140), 128).save(work / 'g.jpg')
book = {'illusts': [{'id': 'i1'}]}
ok_line = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらり'   # 40 字
ill = bunko.page('full illust', '<img src="g.jpg" data-illust="i1">')

# 1 正しい組み:NG なし
M = check.measure(work, html_of(front() + [text_page([f'<span data-anchor="i1">{ok_line}</span>'] + [ok_line] * 15, 1), text_page([ok_line], 2), ill]))
R = check.check_measure(M, book)
expect('正しい 16 行のページは NG なし', not [x for x in R if not x['ok']] or print([x for x in R if not x['ok']]))

# 2 行頭の「、」
M = check.measure(work, html_of(front() + [text_page([ok_line, '、' + ok_line[:39]] + [ok_line] * 2), ill]))
expect('行頭の「、」を禁則 NG にする', ng(check.check_measure(M, book), '禁則(行頭)'))

# 3 行末の「「」
M = check.measure(work, html_of(front() + [text_page([ok_line[:39] + '「', ok_line]), ill]))
expect('行末の「「」を禁則 NG にする', ng(check.check_measure(M, book), '禁則(行末)'))

# 4 「……」を行で分ける
M = check.measure(work, html_of(front() + [text_page([ok_line[:39] + '…', '…' + ok_line[:39]]), ill]))
expect('「……」が 2 行に分かれたら NG', ng(check.check_measure(M, book), '分けない'))

# 5 はみ出し(18 行)と 1 行 45 字
M = check.measure(work, html_of(front() + [text_page([ok_line] * 18), ill]))
R = check.check_measure(M, book)
expect('18 行のページをはみ出し NG にする', ng(R, 'はみ出し') and ng(R, '行数'))
M = check.measure(work, html_of(front() + [text_page([ok_line + 'わをんあい']), ill]))
expect('45 字の行をはみ出し NG にする', ng(check.check_measure(M, book), 'はみ出し'))

# 6 挿絵の抜け・遠すぎる・ページ順
M = check.measure(work, html_of(front() + [text_page([ok_line])]))
expect('挿絵のページがないと NG', ng(check.check_measure(M, {'illusts': [{'id': 'i1'}]}), '挿絵 i1'))
pages = front() + [text_page([f'<span data-anchor="i1">{ok_line}</span>'], 1)] + [text_page([ok_line], k) for k in range(2, 7)] + [ill]
M = check.measure(work, html_of(pages))
expect('場面から 6 ページ離れた挿絵を NG にする', ng(check.check_measure(M, book), '場所'))
M = check.measure(work, html_of([bunko.page('tobira', ''), bunko.page('full cover', ''), bunko.page('kuchie', ''), text_page([ok_line]), ill]))
expect('扉が表紙より前なら NG', ng(check.check_measure(M, book), 'ページの順'))

# 6.5 挿絵が場面と同じ見開き・見開きの右
M = check.measure(work, html_of(front()[:3] + [text_page([f'<span data-anchor="i1">{ok_line}</span>'], 1), ill]))      # 場面が場所 3(右)、挿絵が 4(左)= 同じ見開き
expect('場面と同じ見開きの挿絵を NG にする(場面の文より先に絵が見える)', ng(check.check_measure(M, book), 'i1 の場所'))
M = check.measure(work, html_of(front() + [text_page([f'<span data-anchor="i1">{ok_line}</span>'], 1), ill]))          # 挿絵が場所 5(右)
expect('見開きの右に来た挿絵を NG にする', ng(check.check_measure(M, book), '見開きの左'))

# 6.6 全面の絵のページの縁の白い線
import numpy as np
a = np.full((300, 200), 90, np.uint8); Image.fromarray(a).save(work / 'e_ok.png')
a2 = a.copy(); a2[-2:] = 255; Image.fromarray(a2).save(work / 'e_bottom.png')
a3 = a.copy(); a3[:, -2:] = 255; Image.fromarray(a3).save(work / 'e_right.png')
expect('縁まで絵のあるページは NG なし', not ng(check.check_edges([work / 'e_ok.png']), '白い線'))
expect('下の端に 2 画素の白い線があると NG', ng(check.check_edges([work / 'e_bottom.png']), '白い線'))
expect('右の端に 2 画素の白い線があると NG', ng(check.check_edges([work / 'e_right.png']), '白い線'))

# 7 ノンブルの抜け
M = check.measure(work, html_of(front() + [bunko.page('text odd', f'<div class="han"><div class="l">{ok_line}</div></div>'), ill]))
expect('ノンブルがないと NG', ng(check.check_measure(M, book), 'ノンブル'))

# 8 禁則の組み方そのもの(行の頭に「。」が来る文を、追い出しでよける)
U = T.units('あ' * 39 + 'い。う')
L = bunko.break_lines(U, 40, indent=False)
expect('組み方:40 字目のあとの「。」を行頭に置かない', all(l[0]['t'][0] not in T.HEAD_NG for l in L[1:]) and all(sum(u['w'] for u in l) <= 40 for l in L))
U = T.units('あ' * 39 + '「いう」')
L = bunko.break_lines(U, 40, indent=False)
expect('組み方:行末に「「」を残さない', all(l[-1]['t'][-1] not in T.TAIL_NG for l in L))
U = T.units('|縞木《しまき》と|懐中時計《かいちゅうどけい》、23時51分!?')
kinds = [u['k'] for u in U]
expect('ルビ 2 つと縦中横 3 つを読み取る', kinds.count('ruby') == 2 and kinds.count('tcy') == 3)

# 8.5 帯の文句(長すぎて折り返す)
def cover_with(obi):
    return bunko.page('full cover', f'<div class="obi"><div class="catch">{obi}</div><div class="sub">小さな文句</div></div>')
M = check.measure(work, html_of([cover_with('短い帯の文句')] + front()[1:] + [text_page([ok_line]), ill]))
expect('短い帯は NG なし', not ng(check.check_measure(M, {'illusts': []}), '帯'))
M = check.measure(work, html_of([cover_with('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんあいうえお')] + front()[1:] + [text_page([ok_line]), ill]))
expect('3 行に折り返す帯を NG にする', ng(check.check_measure(M, {'illusts': []}), '帯'))

# 8.6 空行(場面の区切り)を読み取る
d = T.parse('題\n\n第一章 あ\n\n 一つ目の段落。\n\n 二つ目の段落。\n 三つ目。\n')
expect('段落のあいだの空行を場面の区切りとして残す', [x['k'] for x in d['blocks']] == ['chapter', 'para', 'blank', 'para', 'para'])

# 8.7 空の行に幅があるか(中身のない行は縦書きで幅 0 になり、場面の区切りが消える)
M = check.measure(work, html_of(front() + [bunko.page('text odd', f'<div class="han"><div class="l">{ok_line}</div><div class="l"></div><div class="l">{ok_line}</div></div>', 1), ill]))
expect('中身のない空の行を NG にする', ng(check.check_measure(M, {'illusts': []}), '空の行'))
M = check.measure(work, html_of(front() + [bunko.page('text odd', f'<div class="han"><div class="l">{ok_line}</div><div class="l">\u3000</div><div class="l">{ok_line}</div></div>', 1), ill]))
expect('全角の空白の入った空の行は NG なし', not ng(check.check_measure(M, {'illusts': []}), '空の行'))

# 8.75 場面の区切りがページの頭・終わりに当たって見えない
def sep_html(lines_html, seps):
    pg = html_of(front() + [bunko.page('text odd', f'<div class="han">{lines_html}</div>', 1), ill])
    pg.write_text(pg.read_text().replace('<body>', f'<body data-seps="{seps}">')); return pg
M = check.measure(work, sep_html(f'<div class="l sep">\u3000</div><div class="l">{ok_line}</div>', 1))
expect('ページの頭の空行の区切りを NG にする', ng(check.check_measure(M, {'illusts': []}), '区切り'))
M = check.measure(work, sep_html(f'<div class="l sep mark">◇</div><div class="l">{ok_line}</div>', 1))
expect('ページの頭でも「◇」の区切りは NG なし', not ng(check.check_measure(M, {'illusts': []}), '区切り'))
M = check.measure(work, sep_html(f'<div class="l">{ok_line}</div><div class="l">{ok_line}</div>', 1))
expect('区切りが本から消えていたら NG', ng(check.check_measure(M, {'illusts': []}), '区切り'))
M = check.measure(work, sep_html(f'<div class="l">{ok_line}</div><div class="l sep">\u3000</div><div class="l">{ok_line}</div>', 1))
expect('ページの途中の空行の区切りは NG なし', not ng(check.check_measure(M, {'illusts': []}), '区切り'))

# 8.8 ルビの記号つきの after でも挿絵の場面を見つける
bl = T.parse('題\n第一章 あ\n 私は|懐中時計《かいちゅうどけい》を開いた。\n')['blocks'][1]
bk = {'illusts': [{'id': 'a', 'after': '懐中時計を開いた'}, {'id': 'b', 'after': '|懐中時計《かいちゅうどけい》を'}]}
expect('after はルビの記号があってもなくても見つかる', bunko.anchor_of(bk, bl) == 'a' and bunko.anchor_of({'illusts': bk['illusts'][1:]}, bl) == 'b')

# 9 EPUB
def mk_epub(path, mimetype_first=True, rtl=True, nav=True):
    with zipfile.ZipFile(path, 'w') as z:
        if mimetype_first: z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
        z.writestr('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        items = '<item id="c" href="c.xhtml" media-type="application/xhtml+xml"/>' + ('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' if nav else '')
        z.writestr('OEBPS/package.opf', f'<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="b"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="b">x</dc:identifier><dc:title>t</dc:title><dc:language>ja</dc:language></metadata><manifest>{items}</manifest><spine{" page-progression-direction=\"rtl\"" if rtl else ""}><itemref idref="c"/></spine></package>')
        z.writestr('OEBPS/c.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>a</p></body></html>')
        if nav: z.writestr('OEBPS/nav.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><body><nav/></body></html>')
        if not mimetype_first: z.writestr('mimetype', 'application/epub+zip')
        z.writestr('OEBPS/s.css', 'html{writing-mode:vertical-rl}')
mk_epub(work / 'ok.epub')
expect('正しい EPUB は NG なし', not [x for x in check.check_epub(work / 'ok.epub') if not x['ok']])
mk_epub(work / 'b1.epub', mimetype_first=False)
expect('mimetype が先頭にない EPUB を NG にする', ng(check.check_epub(work / 'b1.epub'), 'mimetype'))
mk_epub(work / 'b2.epub', rtl=False, nav=False)
R = check.check_epub(work / 'b2.epub')
expect('右開きでない・目次がない EPUB を NG にする', ng(R, '右開き') and ng(R, '目次'))

# 10 PDF のページ数
(work / 'x.pdf').write_bytes(b'%PDF-1.4\n1 0 obj<</Type /Page>>endobj\n2 0 obj<</Type /Page>>endobj\n3 0 obj<</Type /Pages /Count 2>>endobj\n')
expect('PDF のページ数が組んだ数と違うと NG', ng(check.check_pdf(work / 'x.pdf', 5), 'PDF'))

print(f'\n{"全部通過" if not fails else f"失敗 {len(fails)} 件"}')
sys.exit(1 if fails else 0)
