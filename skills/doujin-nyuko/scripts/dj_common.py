"""doujin-nyuko の共通部:判型・紙の厚さ・設定の読み込み・フォント・文字を置く・字らしいものを探す。"""
import difflib
import json
import math
import os
import re
import sys
import unicodedata
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

Image.MAX_IMAGE_PIXELS = None
MM = 25.4
SIZES = {"B5": (182, 257), "A5": (148, 210), "A6": (105, 148), "B6": (128, 182), "A4": (210, 297)}
SHEETS = {"B5": ("B4", 364, 257), "A5": ("A4", 297, 210), "A6": ("A5", 210, 148),
          "B6": ("B5", 257, 182), "A4": ("A3", 420, 297)}
IMG_EXT = {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".bmp"}
NOTICE = "締切・規格は印刷所ごとに違う。入稿前に必ず、出す印刷所の公式の案内とテンプレートで確かめる。この点検は印刷所の受理を保証しない。"

SRC_NEKO = "https://www.shippo.co.jp/neko/calc_thick.shtml"
SRC_EIKO = "https://www.eikou.com/making/printglossary/backwidth/"
# 紙 1 枚の厚さ(mm)。2026-12-21 に公式のページで確かめた値。印刷所で違い、同じ紙でも 3〜5% ほどぶれる
PAPERS = {
    "上質70kg": (0.095, SRC_NEKO), "上質90kg": (0.121, SRC_NEKO), "上質110kg": (0.150, SRC_NEKO),
    "淡クリームキンマリ72.5kg": (0.097, SRC_NEKO), "書籍紙": (0.124, SRC_NEKO),
    "コート90kg": (0.080, SRC_NEKO), "コート110kg": (0.098, SRC_NEKO), "コート135kg": (0.128, SRC_NEKO),
    "マットコート90kg": (0.099, SRC_NEKO), "マットコート110kg": (0.126, SRC_NEKO),
    "マットコート135kg": (0.158, SRC_NEKO),
    "ホワイトポスト180kg": (0.200, SRC_NEKO), "ホワイトポスト180kg+PP": (0.230, SRC_NEKO),
    "上質135kg": (0.195, SRC_NEKO), "色上質最厚口": (0.185, SRC_NEKO),
    "栄光:上質70kg": (0.091, SRC_EIKO), "栄光:上質90kg": (0.117, SRC_EIKO),
    "栄光:コート110kg": (0.102, SRC_EIKO), "栄光:コート135kg": (0.127, SRC_EIKO),
    "栄光:マットコート90kg": (0.100, SRC_EIKO), "栄光:スターアートボード19.5kg": (0.250, SRC_EIKO),
    "栄光:上質135kg": (0.180, SRC_EIKO), "栄光:コート90kg": (0.080, SRC_EIKO),
    "栄光:書籍用紙淡クリーム90kg": (0.118, SRC_EIKO), "栄光:書籍用紙淡クリーム62kg": (0.089, SRC_EIKO),
    "しこくてんれい135kg": (0.210, SRC_NEKO), "ペルーラ135kg": (0.200, SRC_NEKO), "マーメイド白": (0.270, SRC_NEKO),
    "新・星物語": (0.210, SRC_NEKO), "タント": (0.220, SRC_NEKO), "ソフトバルキー": (0.153, SRC_NEKO),
    "ラフクリーム": (0.107, SRC_NEKO), "色上質特厚口": (0.140, SRC_NEKO), "HSスノーフォース105kg": (0.158, SRC_NEKO),
    "栄光:モデラトーンGA160kg": (0.260, SRC_EIKO), "栄光:マーメイド153kg": (0.270, SRC_EIKO),
    "栄光:しこくてんれい180kg": (0.290, SRC_EIKO), "栄光:ミラックスV220kg": (0.300, SRC_EIKO),
    "栄光:色上質最厚口": (0.180, SRC_EIKO), "栄光:色上質超厚口": (0.240, SRC_EIKO),
}
# 表にない紙の名前の時に、止めずに計算だけ進めるための仮の値。その紙の厚さではない
TENTATIVE = {"表紙": ("ホワイトポスト180kg", 0.200), "本文": ("上質90kg", 0.121)}

DEFAULTS = {
    "題": "", "サークル名": "", "判型": "B5", "綴じ": "右綴じ", "製本": "無線綴じ", "色": "グレー",
    "塗り足しmm": 3, "解像度dpi": 0, "安全な範囲mm": 5, "ノドの余裕mm": 10, "トンボ": "なし",
    "フォント": "", "フォント太字": "",
    "本文": {"フォルダ": "pages", "並び": [], "元の絵の塗り足しmm": "自動", "合わせ方": "自動",
           "ページごと": {}, "白ページで埋める": "自動"},
    "ノンブル": {"始まり": "自動", "見える": True, "隠し": True, "位置": "外側"},
    "表紙": {"表1": "", "表2": "", "表3": "", "表4": "", "元の絵の塗り足しmm": "自動", "合わせ方": "自動",
           "題を載せる": False, "題の位置": "自動", "題の組み": "自動", "題の大きさmm": "自動", "題の色": "自動",
           "題の下地": "自動", "題の中心mm": None, "背の字": "自動", "背の色": "自動"},
    "紙": {"表紙": "ホワイトポスト180kg+PP", "本文": "上質90kg", "表紙の厚さmm": None, "本文の厚さmm": None,
          "厚さの出どころ": "", "背幅mm": None},
    "奥付": {"作る": True, "発行日": "", "発行者": "", "連絡先": "", "印刷所": "", "ひとこと": "",
           "注意書き": "本書の無断転載・複製・配信を禁じます。"},
    "お品書き": {"作る": True, "見出し": "お品書き", "イベント": "", "日付": "", "場所": "", "スペース": "", "ひとこと": "", "色": "自動",
             "品": [], "見本のページ": []},
    "点検": {"字を見ない": []},
}
FREE_KEYS = {"ページごと"}
CHOICES = {"綴じ": ["右綴じ", "左綴じ"], "製本": ["無線綴じ", "中綴じ", "コピー本"], "色": ["グレー", "カラー", "2値"],
           "判型": list(SIZES), "トンボ": ["なし", "あり", "両方"]}
TITLE_POS = ["左上", "上", "右上", "左", "中央", "右", "左下", "下", "右下"]
FITS = ["自動", "拡大", "鏡", "収める"]


class Stop(Exception):
    """使う人に直してもらう間違い(スタックトレースを出さない)"""


def px(mm, dpi):
    return int(round(mm * dpi / MM))


def merge(base, over, where=""):
    out = json.loads(json.dumps(base))
    for k, v in over.items():
        if k.startswith("_"):
            continue
        if k not in base:
            near = difflib.get_close_matches(k, base.keys(), 1, 0.3)
            raise Stop(f"設定に知らない項目「{where}{k}」があります。"
                       + (f"「{near[0]}」のことですか?" if near else f"使える項目:{'・'.join(base)}"))
        if isinstance(base[k], dict) and k not in FREE_KEYS:
            if not isinstance(v, dict):
                raise Stop(f"設定の「{where}{k}」は {{ }} で書いてください。")
            out[k] = merge(base[k], v, f"{where}{k}.")
        else:
            out[k] = v
    return out


def load_config(path):
    path = Path(path).expanduser().resolve()
    if not path.exists():
        raise Stop(f"設定ファイルがありません:{path}")
    text = path.read_text(encoding="utf-8-sig")
    if path.suffix.lower() in (".yaml", ".yml"):
        try:
            import yaml
        except ImportError:
            raise Stop("yaml の設定を読むには pip install pyyaml が要ります(json なら要りません)。")
        raw = yaml.safe_load(text)
    else:
        try:
            raw = json.loads(text)
        except json.JSONDecodeError as e:
            raise Stop(f"設定の json が読めません({e.lineno} 行目 {e.colno} 文字目:{e.msg})")
    c = merge(DEFAULTS, raw)
    for k, opts in CHOICES.items():
        if c[k] not in opts:
            raise Stop(f"「{k}」は {'・'.join(opts)} のどれかにしてください(いま:{c[k]})")
    for f in [c["本文"]["合わせ方"], c["表紙"]["合わせ方"], *c["本文"]["ページごと"].values()]:
        if f not in FITS:
            raise Stop(f"「合わせ方」は {'・'.join(FITS)} のどれかにしてください(いま:{f})")
    c["塗り足しmm"] = float(c["塗り足しmm"])
    if not 0 < c["塗り足しmm"] <= 10:
        raise Stop("「塗り足しmm」は 3 か 5 にしてください(0 より大きく 10 以下)。")
    if not c["解像度dpi"]:
        c["解像度dpi"] = 600 if c["色"] == "2値" else 350
    v = c["表紙"]
    if v["題の位置"] == "縦":                                     # 前の版の書き方
        v["題の位置"], v["題の組み"] = "右上", "縦"
    for k, opts in (("題の位置", ["自動", *TITLE_POS]), ("題の組み", ["自動", "縦", "横"]), ("題の下地", ["自動", "なし", "札"])):
        if v[k] not in opts:
            raise Stop(f"「表紙.{k}」は {'・'.join(opts)} のどれかにしてください(いま:{v[k]})")
    c["お品書き"]["場所"] = c["お品書き"]["スペース"] or c["お品書き"]["場所"]
    c["_dir"] = str(path.parent)
    c["_raw"] = raw
    return c


def resolve(c, p):
    p = Path(str(p)).expanduser()
    return p if p.is_absolute() else Path(c["_dir"]) / p


def natural(p):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", Path(p).name)]


def body_files(c):
    b = c["本文"]
    folder = resolve(c, b["フォルダ"])
    if b["並び"]:
        files = [folder / f for f in b["並び"]]
    else:
        if not folder.is_dir():
            raise Stop(f"本文のフォルダがありません:{folder}")
        cov = {str(resolve(c, c["表紙"][k]).resolve()) for k in ("表1", "表2", "表3", "表4") if c["表紙"][k]}
        skip = {str(resolve(c, i.get("絵", "")).resolve()) for i in c["お品書き"]["品"] if i.get("絵")}
        files = sorted((p for p in folder.iterdir() if p.suffix.lower() in IMG_EXT and not p.name.startswith(".")
                        and str(p.resolve()) not in cov | skip), key=natural)
    miss = [str(f) for f in files if not f.exists()]
    if miss:
        raise Stop("本文の絵がありません:" + "、".join(miss[:5]) + (f" ほか {len(miss) - 5} 枚" if len(miss) > 5 else ""))
    if not files:
        raise Stop(f"本文の絵が 1 枚もありません:{folder}")
    return files


def plan(c):
    """本の中身の並び。phys=本の中での本当の順番(表紙が 1)、label=ノンブルの数字。"""
    files = body_files(c)
    copy = c["製本"] == "コピー本"
    cov = c["表紙"]
    pages = [dict(kind="絵", src=str(f), name=f.stem) for f in files]
    if c["奥付"]["作る"]:
        pages.append(dict(kind="奥付", src=None, name="奥付"))
    if copy:
        head = [dict(kind="表1", src=str(resolve(c, cov["表1"])), name="表1")] if cov["表1"] else []
        if head and cov["表2"]:
            head.append(dict(kind="表2", src=str(resolve(c, cov["表2"])), name="表2"))
        tail = [dict(kind="表4", src=str(resolve(c, cov["表4"])), name="表4")] if cov["表4"] else []
        if tail and cov["表3"]:
            tail.insert(0, dict(kind="表3", src=str(resolve(c, cov["表3"])), name="表3"))
        extra = len(head) + len(tail)
    else:
        head, tail, extra = [], [], 4
    fill = c["本文"]["白ページで埋める"]
    need = -(len(pages) + extra) % 4
    if need and (fill is True or (fill == "自動" and copy)):
        at = len(pages) - (1 if c["奥付"]["作る"] else 0)
        pages[at:at] = [dict(kind="白", src=None, name=f"白ページ{i + 1}") for i in range(need)]
    first = len(head) + 1 if copy else 3
    start = c["ノンブル"]["始まり"]
    start = first if start == "自動" else int(start)
    for i, p in enumerate(pages):
        p["phys"], p["label"] = first + i, start + i
    for i, p in enumerate(head):
        p["phys"], p["label"] = i + 1, None
    for i, p in enumerate(tail):
        p["phys"], p["label"] = first + len(pages) + i, None
    for p in head + tail:
        if not Path(p["src"]).exists():
            raise Stop(f"表紙の絵がありません:{p['src']}")
    return dict(body=pages, all=head + pages + tail, copy=copy, body_n=len(pages),
                total=len(pages) + extra, need4=need)


def gutter(phys, binding):
    """ページのノド(綴じ側)が、紙面の左右どちらか。右綴じは奇数ページが見開きの左=ノドは右。"""
    odd = phys % 2 == 1
    return ("right" if odd else "left") if binding == "右綴じ" else ("left" if odd else "right")


def paper(c, which):
    p = c["紙"]
    if p[f"{which}の厚さmm"]:
        return float(p[f"{which}の厚さmm"]), p["厚さの出どころ"] or "設定で指定した値(出どころの記入なし)"
    name = p[which]
    if name not in PAPERS:
        key = re.sub(r"[\s ]", "", unicodedata.normalize("NFKC", str(name)))
        for k, v in PAPERS.items():                               # 空白・全角の違いだけなら同じ紙と見る
            if unicodedata.normalize("NFKC", k) == key:
                return v
        like, t = TENTATIVE[which]
        return t, f"未確定:「{name}」の厚さは表にない。仮に {like} の {t}mm で計算した"
    return PAPERS[name]


def paper_unknown(c):
    """厚さが決まっていない紙。[(表紙か本文, 紙の名前, 仮の値)]"""
    return [(w, c["紙"][w], paper(c, w)[0]) for w in ("表紙", "本文") if paper(c, w)[1].startswith("未確定")]


def spine_mm(c, body_n):
    """背幅 = 表紙の紙×2 + 本文ページ数÷2×本文の紙。中綴じは背がない(0)。"""
    tc, _ = paper(c, "表紙")
    tb, _ = paper(c, "本文")
    calc = tc * 2 + body_n / 2 * tb
    if c["紙"]["背幅mm"] is not None:
        return float(c["紙"]["背幅mm"]), calc
    return (calc if c["製本"] == "無線綴じ" else 0.0), calc


# ---------------------------------------------------------------- フォント
def _font_dirs():
    home = Path.home()
    if sys.platform == "darwin":
        return ["/System/Library/Fonts", "/Library/Fonts", home / "Library/Fonts", "/System/Library/AssetsV2"]
    if os.name == "nt":
        w = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
        return [w, Path(os.environ.get("LOCALAPPDATA", home)) / "Microsoft/Windows/Fonts"]
    return ["/usr/share/fonts", "/usr/local/share/fonts", home / ".fonts", home / ".local/share/fonts"]


# (ファイル名, ttc の中の番号) を、良い順に
FONTS = {
    "regular": [("ヒラギノ角ゴシック W3.ttc", 0), ("YuGothM.ttc", 0), ("YuGothR.ttc", 0), ("BIZ-UDGothicR.ttc", 0),
                ("NotoSansCJK-Regular.ttc", 0), ("NotoSansCJKjp-Regular.otf", 0), ("NotoSansJP-Regular.otf", 0),
                ("NotoSansJP-Regular.ttf", 0), ("NotoSansJP-VF.ttf", 0), ("meiryo.ttc", 0), ("ipaexg.ttf", 0),
                ("ipag.ttf", 0), ("TakaoPGothic.ttf", 0), ("msgothic.ttc", 0)],
    "bold": [("ヒラギノ角ゴシック W7.ttc", 0), ("ヒラギノ角ゴシック W6.ttc", 0), ("YuGothB.ttc", 0), ("BIZ-UDGothicB.ttc", 0),
             ("NotoSansCJK-Bold.ttc", 0), ("NotoSansCJKjp-Bold.otf", 0), ("NotoSansJP-Bold.otf", 0),
             ("NotoSansJP-Bold.ttf", 0), ("meiryob.ttc", 0)],
    "mincho": [("ヒラギノ明朝 ProN.ttc", 2), ("yumindb.ttf", 0), ("yumin.ttf", 0), ("BIZ-UDMinchoM.ttc", 0),
               ("NotoSerifCJK-Bold.ttc", 0), ("NotoSerifCJKjp-Bold.otf", 0), ("NotoSerifJP-Bold.otf", 0),
               ("NotoSerifCJK-Regular.ttc", 0), ("ipaexm.ttf", 0)],
}
_index, _paths, _user = None, {}, {}


def _find(name):
    global _index
    import unicodedata
    if _index is None:
        _index = {}
        for d in _font_dirs():
            for root, _, files in os.walk(d):
                for f in files:
                    if f.lower().endswith((".ttf", ".ttc", ".otf")):
                        _index.setdefault(unicodedata.normalize("NFC", f).lower(), os.path.join(root, f))
    return _index.get(unicodedata.normalize("NFC", name).lower())


def use_fonts(c):
    for key, kinds in (("フォント", ("regular", "bold", "mincho")), ("フォント太字", ("bold", "mincho"))):
        if c[key]:
            p = resolve(c, c[key])
            if not p.exists():
                raise Stop(f"「{key}」のファイルがありません:{p}")
            for k in kinds:
                _user[k] = (str(p), 0)
    _paths.clear()


def font_path(kind="regular"):
    if kind in _user:
        return _user[kind]
    if kind not in _paths:
        for name, idx in FONTS[kind]:
            p = _find(name)
            if p:
                _paths[kind] = (p, idx)
                break
        else:
            if kind != "regular":
                return font_path("regular" if kind == "bold" else "bold")
            raise Stop("日本語のフォントが見つかりません。設定の「フォント」に .ttf / .otf / .ttc の場所を書いてください"
                       "(無料なら Noto Sans JP など)。")
    return _paths[kind]


def font(size, kind="regular"):
    p, i = font_path(kind)
    return ImageFont.truetype(p, max(1, int(round(size))), index=i)


def text_w(s, f):
    return f.getlength(s)


def fit_font(s, kind, size, width):
    while size > 6 and text_w(s, font(size, kind)) > width:
        size *= 0.96
    return font(size, kind)


NO_HEAD = "、。，．・:;:;!?!?)」』】]ーぁぃぅぇぉっゃゅょァィゥェォッャュョ々…"


def wrap(s, f, width):
    out = []
    for para in str(s).split("\n"):
        cur = ""
        for word in re.findall(r"[A-Za-z0-9@._:/#+\-]+|.", para):
            if cur and text_w(cur + word, f) > width and word not in NO_HEAD:
                out.append(cur)
                cur = ""
            while text_w(word, f) > width and len(word) > 1:
                k = len(word) - 1
                while k > 1 and text_w(word[:k], f) > width:
                    k -= 1
                out.append(word[:k])
                word = word[k:]
            cur += word
        out.append(cur)
    return out


ROTATE = set("ー-–—―~〜~…‥()()「」『』【】[]〈〉《》<>==:;:;|")
SHIFT = set("、。，．")
SMALL = set("ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ")


def vertical_text(s, kind, size, fill, stroke=0, stroke_fill=None, gap=0.06):
    """縦書きの 1 行を透明な絵にして返す(レイアウトのライブラリを使わない)。"""
    f = font(size, kind)
    cells = re.findall(r"(?<![0-9A-Za-z])[0-9A-Za-z]{2}(?![0-9A-Za-z])|.", s)
    pad = int(stroke + size * 0.2)
    step = size * (1 + gap)
    im = Image.new("RGBA", (int(size) + pad * 2, int(step * len(cells)) + pad * 2), (0, 0, 0, 0))
    y = pad
    for ch in cells:
        if ch.strip():
            cell = Image.new("RGBA", (int(size) + pad * 2,) * 2, (0, 0, 0, 0))
            d = ImageDraw.Draw(cell)
            ff = fit_font(ch, kind, size, size) if len(ch) == 2 else f
            mid = pad + size / 2
            d.text((mid, mid), ch, font=ff, fill=fill, anchor="mm", stroke_width=int(stroke), stroke_fill=stroke_fill)
            dx = dy = 0
            if ch in ROTATE:
                cell = cell.rotate(-90)
                if ch == "ー":
                    cell = ImageOps.mirror(cell)
            elif ch in SHIFT:
                dx, dy = size * 0.6, -size * 0.6
            elif ch in SMALL:
                dx, dy = size * 0.1, -size * 0.1
            im.alpha_composite(cell, (max(0, int(dx)), max(0, int(y - pad + dy))))
        y += step
    return im


# ---------------------------------------------------------------- 絵の読み込みと、字らしいもの
def load_image(path, mode="RGB"):
    im = ImageOps.exif_transpose(Image.open(path))
    if im.mode in ("RGBA", "LA", "PA") or "transparency" in im.info:
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, "white")
        im = Image.alpha_composite(bg, im)
    elif im.mode.startswith("I"):
        im = Image.fromarray((np.asarray(im).astype(float) / 257).clip(0, 255).astype(np.uint8))
    return im.convert(mode)


def label(mask):
    """つながった黒のかたまり(8 近傍)。(x0,y0,x1,y1,面積) の配列を返す。numpy だけで、行の「走り」をつなぐ。"""
    h, w = mask.shape
    padm = np.zeros((h, w + 2), np.int8)
    padm[:, 1:-1] = mask
    d = np.diff(padm, axis=1)
    ry, rs = np.nonzero(d == 1)
    _, re_ = np.nonzero(d == -1)
    n = len(ry)
    if n == 0:
        return np.zeros((0, 5), int)
    parent = list(range(n))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    starts = np.searchsorted(ry, np.arange(h + 1))
    S, E = rs.tolist(), re_.tolist()
    for y in range(1, h):
        i, i1 = int(starts[y - 1]), int(starts[y])
        j, j1 = i1, int(starts[y + 1])
        while i < i1 and j < j1:
            if S[i] <= E[j] and S[j] <= E[i]:
                a, b = find(i), find(j)
                if a != b:
                    parent[max(a, b)] = min(a, b)
            if E[i] < E[j]:
                i += 1
            else:
                j += 1
    roots = np.array([find(i) for i in range(n)])
    _, inv = np.unique(roots, return_inverse=True)
    k = inv.max() + 1
    out = np.zeros((k, 5), int)
    out[:, 0], out[:, 1] = w, h
    np.minimum.at(out[:, 0], inv, rs)
    np.minimum.at(out[:, 1], inv, ry)
    np.maximum.at(out[:, 2], inv, re_)
    np.maximum.at(out[:, 3], inv, ry + 1)
    np.add.at(out[:, 4], inv, re_ - rs)
    return out


def _runs(m):
    """1 行あたりの「走り」の数の平均。字は線が交わるので多く、星・点・四角は 1 に近い。"""
    f = lambda q: (np.diff(np.pad(q.astype(np.int8), ((0, 0), (1, 0))), axis=1) == 1).sum(1)
    r, c = f(m), f(m.T)
    return (r[r > 0].mean() + c[c > 0].mean()) / 2 if m.any() else 0.0


def _ring(dark, light, comps, r_in, r_out, w, h):
    """かたまりの形のまわり(r_in〜r_out px)が、どれだけ地の色だけか。返り値 (割合, 帯にかかった別の黒の場所)"""
    x0, y0 = max(0, comps[:, 0].min() - r_out - 1), max(0, comps[:, 1].min() - r_out - 1)
    x1, y1 = min(w, comps[:, 2].max() + r_out + 1), min(h, comps[:, 3].max() + r_out + 1)
    m = np.zeros((y1 - y0, x1 - x0), np.uint8)
    for a, b, c, d in comps[:, :4]:
        m[b - y0:d - y0, a - x0:c - x0] |= dark[b:d, a:c].astype(np.uint8)
    im = Image.fromarray(m * 255)
    big = np.asarray(im.filter(ImageFilter.MaxFilter(2 * r_out + 1))) > 0
    near = np.asarray(im.filter(ImageFilter.MaxFilter(2 * r_in + 1))) > 0
    ring = big & ~near
    return float(light[y0:y1, x0:x1][ring].mean()) if ring.any() else 0.0


def find_text(gray, mm_w, dpi=110):
    """字らしいものを探す(白地に黒・黒地に白)。gray=紙面の絵(L)、mm_w=その幅の mm。返り値は mm の四角の一覧。
    見分け方:小さな形が寄り集まり、そのまわりに地の色だけの帯がある(吹き出し・四角の枠・余白の字)。
    編み目・瓦・星くずは、まわりにも同じ形が続くので外れる。OCR ではない。"""
    k = dpi / MM
    w = max(8, int(mm_w * k))
    h = max(8, int(gray.height * w / gray.width))
    a = np.asarray(gray.resize((w, h), Image.LANCZOS)).astype(np.int16)
    found = []
    for flip in (False, True):
        g = 255 - a if flip else a
        dark, light = g < 128, g > 190
        boxes = label(dark)
        if not len(boxes):
            continue
        size = np.maximum(boxes[:, 2] - boxes[:, 0], boxes[:, 3] - boxes[:, 1]) / k
        ok = (size <= 13) & (boxes[:, 4] >= 3)
        cand = boxes[ok]
        if not len(cand):
            continue
        for grp in _cluster(cand, lambda A, B: _near(A, B, 1.15 * k)):
            m = cand[grp]
            bx0, by0, bx1, by1 = m[:, 0].min(), m[:, 1].min(), m[:, 2].max(), m[:, 3].max()
            bw, bh = (bx1 - bx0) / k, (by1 - by0) / k
            if max(bw, bh) < 2.2 or min(bw, bh) < 1.2 or bw * bh > 60 * 90 or len(m) > 900:
                continue
            ink = m[:, 4].sum() / max(1, (bx1 - bx0) * (by1 - by0))
            if not 0.08 <= ink <= 0.66:
                continue
            s = np.maximum(m[:, 2] - m[:, 0], m[:, 3] - m[:, 1]) / k
            heavy = m[:, 4][s >= 0.9].sum() / m[:, 4].sum()           # 点の集まり(網点・星くず)を外す
            if heavy < 0.80 or (flip and (heavy < 0.93 or (s >= 1.8).sum() < 2)):
                continue
            ring = _ring(dark, light, m, 1, max(3, int(0.85 * k)), w, h)
            if ring < (0.975 if flip else 0.955):
                continue
            part = dark[by0:by1, bx0:bx1]
            if _runs(part) < (1.5 if flip else 1.35):
                continue
            if flip and (_ring(dark, light, m, 1, int(1.6 * k), w, h) < 0.965 or g[by0:by1, bx0:bx1][part].mean() > 45):
                continue                                              # 窓明かり・木の葉・火花を外す(白い字は、まわりが広く黒い)
            if len(m) <= 3 and not flip:                              # 1〜2 字だけ:もっと広く、まわりに何もないこと
                if max(bw, bh) < 2.6 or _ring(dark, light, m, 1, int(1.3 * k), w, h) < 0.985:
                    continue
            found.append(tuple(float(v / k) for v in (bx0, by0, bx1, by1)))
    return found


def find_outlined(gray, mm_w, dpi=150):
    """縁取りの字(白い字に濃い縁、黒い字に白い縁)を探す。絵に重なっていても、字のすぐまわりは縁の色で囲まれている。"""
    k = dpi / MM
    w = max(8, int(mm_w * k))
    h = max(8, int(gray.height * w / gray.width))
    a = np.asarray(gray.resize((w, h), Image.LANCZOS)).astype(np.int16)
    out = []
    for white in (True, False):
        core = a > 205 if white else a < 70
        rim = a < 125 if white else a > 195
        boxes = label(core)
        if not len(boxes):
            continue
        bw, bh = boxes[:, 2] - boxes[:, 0], boxes[:, 3] - boxes[:, 1]
        big = np.maximum(bw, bh) / k
        good, maybe = [], []
        for b in boxes[(big >= 0.7) & (big <= 22) & (boxes[:, 4] >= 5)]:
            m = (core[b[1]:b[3], b[0]:b[2]]).astype(np.uint8)
            pad = 4
            q = Image.fromarray(np.pad(m, pad) * 255)
            band = (np.asarray(q.filter(ImageFilter.MaxFilter(5))) > 0) & ~(np.asarray(q.filter(ImageFilter.MaxFilter(3))) > 0)
            y0, x0 = b[1] - pad, b[0] - pad
            ys, xs = np.nonzero(band)
            ys, xs = ys + y0, xs + x0
            ok = (ys >= 0) & (ys < h) & (xs >= 0) & (xs < w)
            if not ok.sum() or rim[ys[ok], xs[ok]].mean() <= 0.50:
                continue
            maybe.append(b)                                       # 縁が一部とぎれた形(字の列の続きかもしれない)
            if rim[ys[ok], xs[ok]].mean() <= 0.90:
                continue
            inner = a[b[1]:b[3], b[0]:b[2]][m > 0]                # 字は塗りが均一で、縁の色もそろっている
            edge = a[ys[ok], xs[ok]]
            if (np.median(inner) < 232 if white else np.median(inner) > 45) or edge.std() > 48:
                continue
            good.append(b)
        if len(good) < 2:
            continue
        good = np.array(good)
        for g in _cluster(good, lambda A, B: _near(A, B, 2.4 * k)):
            m = good[g]
            s = np.maximum(m[:, 2] - m[:, 0], m[:, 3] - m[:, 1]) / k
            x0, y0, x1, y1 = m[:, 0].min(), m[:, 1].min(), m[:, 2].max(), m[:, 3].max()
            dx, dy = (x1 - x0) / k, (y1 - y0) / k
            long, short = max(dx, dy), min(dx, dy)
            thin = np.minimum(m[:, 2] - m[:, 0], m[:, 3] - m[:, 1]) / k
            if ((s >= 1.9) & (thin >= 1.3)).sum() < 2 or short < 2.1 or long < 1.5 * short or short > 24:
                continue
            if m[:, 4][s >= 1.2].sum() < 0.85 * m[:, 4].sum():
                continue
            # 大きい形が 1 列に並んでいるか(列からのずれが、字の大きさの 4 割まで)
            big1 = m[s >= 1.9]
            c = (big1[:, 1] + big1[:, 3]) / 2 if dx > dy else (big1[:, 0] + big1[:, 2]) / 2
            if np.abs(c - np.median(c)).max() > 0.42 * short * k:
                continue
            fill = m[:, 4].sum() / ((x1 - x0) * (y1 - y0))
            if not 0.18 <= fill <= 0.68 or _runs(core[y0:y1, x0:x1]) < (1.25 if len(big1) >= 3 else 1.5):
                continue
            # 見つけた列の前後に、同じ高さの形が続いていれば、それも同じ字の列に入れる
            wide = dx > dy
            c0, c1, unit = (y0, y1, short * k) if wide else (x0, x1, short * k)
            more = True
            while more:
                more = False
                for e in maybe:
                    lo, hi = (e[1], e[3]) if wide else (e[0], e[2])
                    ln = (e[2] - e[0]) if wide else (e[3] - e[1])
                    gap = max(e[0] - x1, x0 - e[2]) if wide else max(e[1] - y1, y0 - e[3])
                    t = 0.15 * unit
                    if -0.2 * unit < gap < max(2.4 * k, 0.6 * unit) and lo > c0 - t and hi < c1 + t and ln < 1.5 * unit:
                        old = (x0, y0, x1, y1)
                        if wide:
                            x0, x1 = min(x0, e[0]), max(x1, e[2])
                        else:
                            y0, y1 = min(y0, e[1]), max(y1, e[3])
                        more |= old != (x0, y0, x1, y1)           # 広がった時だけ、もう一度まわす
            r = 0.55                                              # 縁の太さの分も字の範囲に入れる
            out.append((max(0.0, float(x0 / k) - r), max(0.0, float(y0 / k) - r), min(mm_w, float(x1 / k) + r), float(y1 / k) + r))
    return out


def all_text(gray, mm_w):
    """字らしいもの全部(地の上の字+縁取りの字)。"""
    return find_text(gray, mm_w) + find_outlined(gray, mm_w)


def drop_weak(boxes):
    """絵の中にぽつんとある小さな形(葉・しずくなど)を、字の候補から外す。返り値 (残り, 外した物)"""
    keep, weak = [], []
    for i, q in enumerate(boxes):
        alone = not any(j != i and q[0] - 4 < r[2] and q[2] + 4 > r[0] and q[1] - 4 < r[3] and q[3] + 4 > r[1] for j, r in enumerate(boxes))
        (weak if alone and max(q[2] - q[0], q[3] - q[1]) < 5.5 else keep).append(q)
    return keep, weak


def _near(a, B, gap):
    return ((np.maximum(a[0], B[:, 0]) - np.minimum(a[2], B[:, 2]) <= gap)
            & (np.maximum(a[1], B[:, 1]) - np.minimum(a[3], B[:, 3]) <= gap))


def _inside(a, b):
    return a[0] >= b[0] and a[1] >= b[1] and a[2] <= b[2] and a[3] <= b[3]


def _cluster(boxes, near):
    left = np.ones(len(boxes), bool)
    out = []
    while left.any():
        seed = int(np.argmax(left))
        left[seed] = False
        group, todo = [seed], [seed]
        while todo:
            i = todo.pop()
            hit = np.nonzero(left & near(boxes[i], boxes))[0]
            left[hit] = False
            group += hit.tolist()
            todo += hit.tolist()
        out.append(group)
    return out


def edge_ink(gray, depth_frac=0.006):
    """四辺それぞれ、端の細い帯に「白でない」所が何割あるか。"""
    a = np.asarray(gray)
    h, w = a.shape
    dx, dy = max(2, int(w * depth_frac)), max(2, int(h * depth_frac))
    f = lambda s, ax: float((s.min(axis=ax) < 240).mean())
    return dict(left=f(a[:, :dx], 1), right=f(a[:, -dx:], 1), top=f(a[:dy], 0), bottom=f(a[-dy:], 0))


def save_json(path, data):
    Path(path).write_text(json.dumps(data, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
