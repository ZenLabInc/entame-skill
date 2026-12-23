"""小説の原稿(テキスト)を読み、章・段落・ルビ・縦中横に分ける。

原稿の書き方:
- 1 行目が題(「第一章」より前の行)。章の見出しは「第〇章 …」か「# …」で始まる行
- 段落は 1 行ずつ。行頭の全角の空白は字下げ(なくても地の文は 1 字下げる。かぎかっこで始まる行は下げない)
- ルビ:カクヨム・なろうの記法 `|漢字《かんじ》`(| は全角・半角どちらでも)と `漢字《かんじ》`(直前の漢字の続きに付く)
- 縦中横:半角の 2 桁の数字(`23`)と `!?` `!!` `?!`(全角でもよい)。3 桁以上の数字は 1 字ずつ全角にする
"""
import re
import unicodedata

KANJI = r'[\u3400-\u9fff\uf900-\ufaff々〆ヶ〇]'
HEAD_NG = set('、。,.・:;?!゛゜ヽヾゝゞ々ー)]}〕〉》」』】〙〗〟’”ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ)』」')  # 「…」「―」は行頭に来てよい(2 つ続きを分けないのは別に見る)
TAIL_NG = set('([{〔〈《「『【〘〖〝‘“(')
PAIRS = ('……', '――', '‥‥', '——')


def zen(s):
    """半角の英数字・記号を全角にする(縦書きで横に寝ないように)"""
    out = []
    for ch in s:
        o = ord(ch)
        if 0x21 <= o <= 0x7e: out.append(chr(o + 0xfee0))
        elif ch == ' ': out.append('\u3000')
        else: out.append(ch)
    return ''.join(out)


def units(line):
    """段落 1 つ → 組む単位の列。単位は {'k': 'ch'|'ruby'|'tcy', 't': 文字, 'r': ルビ, 'w': 字数(何字ぶんの長さか)}"""
    line = line.replace('—', '―')          # ダッシュは全角の水平線にそろえる(縦で 1 本につながる)
    U = []
    i = 0
    pat_ruby1 = re.compile(r'[|｜]([^|｜《》]+?)《([^《》]+)》')
    pat_ruby2 = re.compile(r'(' + KANJI + r'+)《([^《》]+)》')
    pat_tcy = re.compile(r'(?<![0-9])([0-9]{2})(?![0-9])|(!\?|!!|\?!|！？|！！|？！)')
    while i < len(line):
        m = pat_ruby1.match(line, i)
        if m:
            U.append({'k': 'ruby', 't': zen(m.group(1)), 'r': m.group(2), 'w': max(len(m.group(1)), len(m.group(2)) / 2)}); i = m.end(); continue
        m = pat_ruby2.match(line, i)
        if m and (i == 0 or not re.match(KANJI, line[i - 1])):
            U.append({'k': 'ruby', 't': m.group(1), 'r': m.group(2), 'w': max(len(m.group(1)), len(m.group(2)) / 2)}); i = m.end(); continue
        m = pat_tcy.match(line, i)
        if m:
            t = unicodedata.normalize('NFKC', m.group(0)); U.append({'k': 'tcy', 't': t, 'w': 1}); i = m.end(); continue
        ch = line[i]
        # 漢字の連なりの途中から《》が始まる場合(例:久遠透《くおんとおる》の「久」の位置で上の判定に入らなかった)
        U.append({'k': 'ch', 't': zen(ch), 'w': 1}); i += 1
    return U


def parse(src):
    """原稿 → {'title': 題, 'blocks': [{'k': 'chapter', 't': 見出し} | {'k': 'para', 'u': 単位の列, 'raw': 元の文}]}"""
    lines = [l.rstrip('\n').rstrip() for l in src.splitlines()]
    title, blocks = None, []
    gap = False
    for l in lines:
        s = l.strip()
        if not s:
            gap = True; continue
        if gap and blocks and blocks[-1]['k'] == 'para' and not re.match(r'^(#\s*|第[一二三四五六七八九十百〇0-9０-９]+[章話])', s):
            blocks.append({'k': 'blank'})          # 段落と段落のあいだの空行 = 場面の区切り(1 行あける)
        gap = False
        if re.match(r'^(#\s*|第[一二三四五六七八九十百〇0-9０-９]+[章話])', s):
            blocks.append({'k': 'chapter', 't': re.sub(r'^#\s*', '', s)}); continue
        if title is None and not blocks:
            title = s; continue
        body = l.lstrip(' \u3000')
        indent = not body.startswith(('「', '『', '(', '(', '——', '――'))
        U = units(body)
        blocks.append({'k': 'para', 'u': U, 'raw': body, 'indent': indent})
    return {'title': title or '', 'blocks': blocks}


def plain(U):
    return ''.join(u['t'] for u in U)


def html_units(U):
    """単位の列 → HTML(ルビ・縦中横)"""
    from html import escape
    out = []
    for u in U:
        if u['k'] == 'ruby': out.append(f'<ruby>{escape(u["t"])}<rt>{escape(u["r"])}</rt></ruby>')
        elif u['k'] == 'tcy': out.append(f'<span class="tcy">{escape(u["t"])}</span>')
        elif u['t'] == '―': out.append('<span class="dash">―</span>')     # ダッシュは字の形でなく線で描く(2 つ続きでも切れ目が出ない)
        else: out.append(escape(u['t']))
    return ''.join(out).replace('―</span><span class="dash">―', '――')
