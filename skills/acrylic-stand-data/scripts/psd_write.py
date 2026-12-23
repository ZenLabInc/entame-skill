"""レイヤーつき PSD を、ライブラリなし(struct と numpy だけ)で書く。

- レイヤー:下から「ホワイト版」(黒+不透明度)・「表面デザイン」(絵)・「カットパス」(赤い線)
- パス:「Cut Path」(作業用パスでなく保存されたパス。Photoshop のパスパネルに出る)
- 色は RGB・8bit・RLE(PackBits)圧縮。解像度を dpi で入れる
"""
import struct
import numpy as np


def _pascal(name_ascii, pad):
    b = name_ascii.encode('ascii', 'replace')[:255]
    s = bytes([len(b)]) + b
    while len(s) % pad:
        s += b'\0'
    return s


def _unicode_block(name):
    u = name.encode('utf-16-be')
    data = struct.pack('>I', len(name)) + u
    while len(data) % 4:
        data += b'\0'
    return b'8BIM' + b'luni' + struct.pack('>I', len(data)) + data


def _packbits_row(row):
    """1 行を PackBits で縮める。同じ値が 3 つ以上続く所だけ繰り返しにし、ほかはそのまま写す"""
    n = len(row)
    out = bytearray()
    if n == 0:
        return bytes(out)
    ch = np.flatnonzero(np.diff(row) != 0) + 1
    starts = np.concatenate([[0], ch]); lens = np.diff(np.concatenate([starts, [n]]))
    big = lens >= 3
    rs, rl = starts[big].tolist(), lens[big].tolist()
    b = row.tobytes()
    pos = 0
    def lit(a, z):
        while a < z:
            k = min(128, z - a)
            out.append(k - 1); out.extend(b[a:a + k]); a += k
    for st, ln in zip(rs, rl):
        lit(pos, st)
        v = b[st]
        while ln > 0:
            k = min(128, ln)
            if k < 3:
                lit(st, st + k)
            else:
                out.append(257 - k); out.append(v)
            st += k; ln -= k
        pos = st
    lit(pos, n)
    return bytes(out)


def _rle_channel(ch):
    rows = [_packbits_row(np.ascontiguousarray(r)) for r in ch]
    return struct.pack('>H', 1) + b''.join(struct.pack('>H', len(r)) for r in rows) + b''.join(rows)


def _fixed824(v):
    return struct.pack('>i', int(round(v * (1 << 24))))


def _path_resource(loops, W, H):
    """閉じた折れ線(ピクセル座標)の一覧 → Photoshop のパスのデータ(26 バイトの記録の並び)"""
    recs = [struct.pack('>H', 6) + b'\0' * 24, struct.pack('>H', 8) + b'\0' * 24]
    for l in loops:
        recs.append(struct.pack('>HH', 0, len(l)) + b'\0' * 22)
        for x, y in l:
            pt = _fixed824(y / H) + _fixed824(x / W)
            recs.append(struct.pack('>H', 1) + pt + pt + pt)   # 直線の角(制御点 = 角)
    return b''.join(recs)


def _resource(rid, data, name=''):
    b = b'8BIM' + struct.pack('>H', rid) + _pascal(name, 2) + struct.pack('>I', len(data)) + data
    if len(data) % 2:
        b += b'\0'
    return b


def write(path, canvas, white, loops, dpi, base_mm=None, paths=None):
    H, W = canvas.shape[:2]
    rgb = canvas[..., :3]; a = canvas[..., 3]
    wl = np.zeros((H, W, 4), np.uint8); wl[..., 3] = np.where(white, 255, 0)
    cut = np.zeros((H, W, 4), np.uint8)
    from PIL import Image, ImageDraw
    ci = Image.new('RGBA', (W, H)); dr = ImageDraw.Draw(ci)
    for l in loops:
        dr.line([tuple(v) for v in np.vstack([l, l[:1]]).tolist()], fill=(230, 0, 18, 255), width=max(1, int(dpi / 25.4 * 0.25)))
    cut = np.asarray(ci)
    layers = [('ホワイト版', 'White', wl), ('表面デザイン', 'Design', canvas), ('カットパス', 'CutPath', cut)]

    # ---- 画像の資源(解像度とパス)
    res = struct.pack('>IHHIHH', int(dpi * 65536), 1, 1, int(dpi * 65536), 1, 1)
    resources = _resource(1005, res)
    paths = paths or [('Cut Path', loops)]
    for i, (nm, lp) in enumerate(paths):
        resources += _resource(2000 + i, _path_resource(lp, W, H), nm)

    # ---- レイヤー
    recs = b''; chans = b''
    for jp, ascii_name, img in layers:
        ys, xs = np.nonzero(img[..., 3] > 0)
        if len(ys) == 0:
            t, l_, b, r = 0, 0, 1, 1
        else:
            t, l_, b, r = int(ys.min()), int(xs.min()), int(ys.max()) + 1, int(xs.max()) + 1
        crop = img[t:b, l_:r]
        cdata = []
        for cid, ch in [(-1, 3), (0, 0), (1, 1), (2, 2)]:
            raw = _rle_channel(crop[..., ch])
            cdata.append((cid, raw))
        rec = struct.pack('>iiiiH', t, l_, b, r, 4)
        for cid, raw in cdata:
            rec += struct.pack('>hI', cid, len(raw))
        extra = struct.pack('>I', 0) + struct.pack('>I', 0) + _pascal(ascii_name, 4) + _unicode_block(jp)
        rec += b'8BIM' + b'norm' + struct.pack('>BBBB', 255, 0, 0, 0) + struct.pack('>I', len(extra)) + extra
        recs += rec
        chans += b''.join(raw for _, raw in cdata)
    linfo = struct.pack('>h', len(layers)) + recs + chans
    if len(linfo) % 4:
        linfo += b'\0' * (4 - len(linfo) % 4)
    lmi = struct.pack('>I', len(linfo)) + linfo + struct.pack('>I', 0)

    # ---- 合成した絵(白い紙の上)
    af = a[..., None].astype(np.float32) / 255
    comp = (rgb * af + 255 * (1 - af)).astype(np.uint8)
    rows = [_packbits_row(np.ascontiguousarray(comp[y, :, c])) for c in range(3) for y in range(H)]
    img = struct.pack('>H', 1) + b''.join(struct.pack('>H', len(r)) for r in rows) + b''.join(rows)

    with open(path, 'wb') as f:
        f.write(b'8BPS' + struct.pack('>H', 1) + b'\0' * 6 + struct.pack('>HIIHH', 3, H, W, 8, 3))
        f.write(struct.pack('>I', 0))
        f.write(struct.pack('>I', len(resources)) + resources)
        f.write(struct.pack('>I', len(lmi)) + lmi)
        f.write(img)
