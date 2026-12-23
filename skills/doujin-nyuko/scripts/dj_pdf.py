"""PDF を書く・読み戻す(pypdf)。絵は 1 ページ 1 枚で、字も絵の中に入れる(フォントの埋め込み忘れが起きない)。"""
import io
import math
import zlib

import numpy as np
from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.generic import (ArrayObject, DecodedStreamObject, DictionaryObject, FloatObject, NameObject, NumberObject,
                           RectangleObject, StreamObject)

from dj_common import MM

PT = 72 / MM


def _xobject(im, bilevel=False, jpeg=True):
    """グレーと 2 値は劣化なし。カラーは JPEG 品質 95(色を間引かない)。"""
    s = StreamObject()
    n = NameObject
    s.update({n("/Type"): n("/XObject"), n("/Subtype"): n("/Image"), n("/Width"): NumberObject(im.width),
              n("/Height"): NumberObject(im.height), n("/BitsPerComponent"): NumberObject(8)})
    if bilevel:
        s[n("/ColorSpace")], s[n("/BitsPerComponent")] = n("/DeviceGray"), NumberObject(1)
        data, filt = zlib.compress(im.convert("L").point(lambda v: 255 if v > 127 else 0).convert("1").tobytes(), 9), "/FlateDecode"
    elif im.mode == "L":
        s[n("/ColorSpace")] = n("/DeviceGray")
        a = np.asarray(im)
        up = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.uint8)).astype(np.uint8)
        rows = np.concatenate([np.full((a.shape[0], 1), 2, np.uint8), up], axis=1)    # PNG の Up フィルタ
        data, filt = zlib.compress(rows.tobytes(), 6), "/FlateDecode"
        s[n("/DecodeParms")] = DictionaryObject({n("/Predictor"): NumberObject(15), n("/Colors"): NumberObject(1),
                                                 n("/BitsPerComponent"): NumberObject(8), n("/Columns"): NumberObject(im.width)})
    else:
        s[n("/ColorSpace")] = n("/DeviceRGB")
        buf = io.BytesIO()
        im.convert("RGB").save(buf, "JPEG", quality=95, subsampling=0)
        data, filt = buf.getvalue(), "/DCTDecode"
    s[n("/Filter")] = n(filt)
    s._data = data
    return s


def _marks(W, H, b, m):
    """日本式の二重トンボ(角と中央)。線は塗り足しの外側だけに引く。座標は mm、左下が原点。"""
    out, L = [], 9.0
    x0, x1, y0, y1 = m, m + W, m, m + H
    line = lambda *p: out.append("{:.3f} {:.3f} m {:.3f} {:.3f} l S".format(*(v * PT for v in p)))
    for x, sx in ((x0, -1), (x1, 1)):
        for y, sy in ((y0, -1), (y1, 1)):
            line(x + sx * b, y, x + sx * (b + L), y)                       # 仕上がりの線
            line(x, y + sy * b, x, y + sy * (b + L))
            line(x + sx * b, y + sy * b, x + sx * (b + L), y + sy * b)     # 塗り足しの線
            line(x + sx * b, y + sy * b, x + sx * b, y + sy * (b + L))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for y, sy in ((y0, -1), (y1, 1)):
        line(cx, y + sy * (b + 1), cx, y + sy * (b + L))
        line(cx - 12, y + sy * (b + 4), cx + 12, y + sy * (b + 4))
    for x, sx in ((x0, -1), (x1, 1)):
        line(x + sx * (b + 1), cy, x + sx * (b + L), cy)
        line(x + sx * (b + 4), cy - 12, x + sx * (b + 4), cy + 12)
    return out


def write_pdf(path, pages, title="", bilevel=False):
    """pages: [dict(image, W, H, b, marks, folds, rtl)] W,H=仕上がり mm、b=塗り足し mm。"""
    w = PdfWriter()
    n = NameObject
    for p in pages:
        W, H, b = p["W"], p["H"], p["b"]
        m = b + 10 if p.get("marks") else b
        page = w.add_blank_page((W + 2 * m) * PT, (H + 2 * m) * PT)
        box = lambda e: RectangleObject([FloatObject(round(v * PT, 4)) for v in (m - e, m - e, m + W + e, m + H + e)])
        page[n("/TrimBox")], page[n("/BleedBox")], page[n("/ArtBox")] = box(0), box(b), box(0)
        del page["/ArtBox"]
        ref = w._add_object(_xobject(p["image"], bilevel and p["image"].mode == "L"))
        page[n("/Resources")] = DictionaryObject({n("/XObject"): DictionaryObject({n("/Im0"): ref})})
        ops = ["q {:.4f} 0 0 {:.4f} {:.4f} {:.4f} cm /Im0 Do Q".format((W + 2 * b) * PT, (H + 2 * b) * PT, (m - b) * PT, (m - b) * PT)]
        if p.get("marks"):
            ops += ["0 G 0.3 w"] + _marks(W, H, b, m)
            for fx in p.get("folds") or []:                                 # 背の折り位置
                for y0, y1 in ((m - b - 9, m - b - 1), (m + H + b + 1, m + H + b + 9)):
                    ops.append("{:.3f} {:.3f} m {:.3f} {:.3f} l S".format(*(v * PT for v in (m + fx, y0, m + fx, y1))))
        st = DecodedStreamObject()
        st.set_data("\n".join(ops).encode())
        page[n("/Contents")] = w._add_object(st)
    if pages and pages[0].get("rtl"):
        w._root_object[n("/ViewerPreferences")] = DictionaryObject({n("/Direction"): n("/R2L")})
    w.add_metadata({"/Title": title, "/Producer": "doujin-nyuko"})
    with open(path, "wb") as f:
        w.write(f)


# ---------------------------------------------------------------- 読み戻し
def _mul(a, b):
    return (a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
            a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5])


class Page:
    """読み戻した 1 ページ。box は pt、絵は置かれた場所つき。"""

    def __init__(self, page):
        self.page = page
        f = lambda r: [float(v) for v in (r.left, r.bottom, r.right, r.top)]
        self.media = f(page.mediabox)
        self.trim = f(page.trimbox) if "/TrimBox" in page else None
        self.bleed = f(page.bleedbox) if "/BleedBox" in page else None
        self.rotate = int(page.get("/Rotate", 0) or 0) % 360
        self.fonts = self._fonts()
        self.images, self.text_ops, self.paths = [], 0, 0
        self._walk()

    def _fonts(self):
        out = []
        res = self.page.get("/Resources")
        fonts = res.get_object().get("/Font") if res else None
        for k, v in (fonts.get_object() if fonts else {}).items():
            v = v.get_object()
            base = v
            if "/DescendantFonts" in v:
                base = v["/DescendantFonts"].get_object()[0].get_object()
            d = base.get("/FontDescriptor")
            d = d.get_object() if d else {}
            ok = any(x in d for x in ("/FontFile", "/FontFile2", "/FontFile3")) or v.get("/Subtype") == "/Type3"
            out.append((str(v.get("/BaseFont", k)), ok))
        return out

    def _walk(self):
        cont = self.page.get_contents()
        if cont is None:
            return
        res = self.page.get("/Resources")
        xo = res.get_object().get("/XObject") if res else None
        xo = xo.get_object() if xo else {}
        ctm, stack = (1, 0, 0, 1, 0, 0), []
        for args, op in cont.operations:
            if op == b"q":
                stack.append(ctm)
            elif op == b"Q":
                ctm = stack.pop() if stack else ctm
            elif op == b"cm":
                ctm = _mul(tuple(float(v) for v in args), ctm)
            elif op in (b"Tj", b"TJ", b"'", b'"'):
                self.text_ops += 1
            elif op in (b"S", b"f", b"F", b"B", b"f*"):
                self.paths += 1
            elif op == b"Do" and args[0] in xo:
                x = xo[args[0]].get_object()
                if x.get("/Subtype") == "/Image":
                    self.images.append((ctm, x))

    @staticmethod
    def decode(x):
        im = None
        if x.get("/Filter") == "/DCTDecode":
            im = Image.open(io.BytesIO(x._data))
            im.load()
        elif x.get("/Filter") == "/FlateDecode" and x.get("/ColorSpace") in ("/DeviceGray", "/DeviceRGB"):
            raw, size = x.get_data(), (int(x["/Width"]), int(x["/Height"]))
            if x.get("/BitsPerComponent") == 1 and x["/ColorSpace"] == "/DeviceGray":
                im = Image.frombytes("1", size, raw).convert("L")
            elif x.get("/BitsPerComponent") == 8:
                im = Image.frombytes("L" if x["/ColorSpace"] == "/DeviceGray" else "RGB", size, raw)
        return im if im is not None else x.decode_as_image()

    def color(self):
        out = set()
        for _, x in self.images:
            cs = x.get("/ColorSpace")
            cs = cs.get_object() if cs is not None else "?"
            if isinstance(cs, ArrayObject):
                cs = {1: "/DeviceGray", 3: "/DeviceRGB", 4: "/DeviceCMYK"}.get(
                    int(cs[1].get_object().get("/N", 0)), str(cs[0])) if cs[0] == "/ICCBased" else str(cs[0])
            out.add("2値" if cs == "/DeviceGray" and x.get("/BitsPerComponent") == 1 else
                    {"/DeviceGray": "グレー", "/DeviceRGB": "RGB", "/DeviceCMYK": "CMYK"}.get(str(cs), str(cs)))
        return out

    def render(self, box, dpi=None):
        """box(pt)の範囲の絵を、実際に置かれた場所から組み立て直す。dpi を省くと、置かれた絵そのままの解像度。"""
        res = self.image_dpi()
        dpi = dpi or (max(res) if res else 150)
        k = dpi / 72
        w, h = int(round((box[2] - box[0]) * k)), int(round((box[3] - box[1]) * k))
        out = Image.new("RGB", (w, h), "white")
        gray = True
        for m, x in self.images:
            if abs(m[1]) + abs(m[2]) > 1e-3 and abs(m[0]) + abs(m[3]) > 1e-3:
                raise ValueError("斜めに置かれた絵は読めません")
            im = self.decode(x)
            gray &= im.mode in ("L", "1")
            im = im.convert("RGB")
            if abs(m[0]) > 1e-3:
                x0, x1, y0, y1 = m[4], m[4] + m[0], m[5], m[5] + m[3]
                if m[0] < 0 and m[3] < 0:
                    im = im.transpose(Image.ROTATE_180)
                x0, x1, y0, y1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
            else:
                im = im.transpose(Image.ROTATE_90 if m[1] > 0 else Image.ROTATE_270)
                x0, x1 = sorted((m[4], m[4] + m[2]))
                y0, y1 = sorted((m[5], m[5] + m[1]))
            size = max(1, int(round((x1 - x0) * k))), max(1, int(round((y1 - y0) * k)))
            if size != im.size:
                im = im.resize(size, Image.LANCZOS)
            out.paste(im, (int(round((x0 - box[0]) * k)), int(round((box[3] - y1) * k))))
        return out.convert("L") if gray else out

    def image_dpi(self):
        out = []
        for m, x in self.images:
            wpt = math.hypot(m[0], m[1])
            if wpt > 0:
                out.append(int(x["/Width"]) / wpt * 72)
        return out


def read_pdf(path):
    r = PdfReader(str(path))
    return [Page(p) for p in r.pages], r
