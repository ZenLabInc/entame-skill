#!/usr/bin/env python3
"""曲の確認用のリリックビデオ(1920×1080 の mp4)を ffmpeg だけで作る。

使い方:
  python3 preview_video.py song.wav --lyrics lyrics.txt --title "曲名" -o preview.mp4
  python3 preview_video.py song.wav --lyrics lyrics.txt --title "曲名" --check check/song1.json -o preview.mp4
  python3 preview_video.py ... --still 40 -o frame.png      # 40 秒の 1 コマだけ出す(先に見た目を確かめる)

--check に kashi-kikitori-check の結果(JSON)を渡すと、歌われた時刻に合わせて歌詞の行を出す。
渡さないと、札([Verse] など)ごとに歌詞をまとめて、曲の長さを等分して出す(時刻は合わない)。
画面:薄いラベンダーの背景に光の粒、下からのぼる円と音に合わせて伸び縮みする放射状の棒、
歌詞(段の幅いっぱいに組み、1 文字ずつ現れる。サビは大きく中央に、背景が朝焼けの色に開く)。
絵の素材は使わず、背景・光・波は全部 ffmpeg がその場で作る。
"""
import argparse, json, os, re, subprocess, sys, tempfile

W, H = 1920, 1080
TAG = re.compile(r"^\s*\[(.*)\]\s*$")
SECTION = {"Intro": "INTRO", "Verse": "VERSE", "Pre-Chorus": "PRE-CHORUS", "Chorus": "CHORUS", "Bridge": "BRIDGE",
           "Outro": "OUTRO", "Instrumental": "INST"}
SECTION_JA = {"Intro": "イントロ", "Verse": "Aメロ", "Pre-Chorus": "Bメロ", "Chorus": "サビ", "Bridge": "Cメロ",
              "Outro": "アウトロ", "Instrumental": "間奏"}


def dur(path):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                                capture_output=True, text=True).stdout.strip())


def default_font():
    if sys.platform == "darwin":
        return "Hiragino Sans"
    if sys.platform.startswith("win"):
        return "Yu Gothic UI"
    return "Noto Sans CJK JP"


def bgr(hexrgb, alpha=0):
    h = hexrgb.lstrip("#")
    return f"&H{alpha:02X}{h[4:6]}{h[2:4]}{h[0:2]}".upper()


def ts(t):
    t = max(0.0, t)
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


def read_lines(lyrics, check, total):
    """[{text, tag, start, end}] を返す。時刻は check があればそれを使い、無い所は前後から埋める。"""
    rows, cur = [], ""
    for l in open(lyrics, encoding="utf-8"):
        m = TAG.match(l)
        if m:
            cur = m.group(1).strip()
        elif l.strip():
            rows.append({"text": l.strip(), "tag": cur, "start": None, "end": None})
    timed = False
    if check:
        d = json.load(open(check, encoding="utf-8"))
        if len(d["lines"]) == len(rows):
            timed = True
            for r, c in zip(rows, d["lines"]):
                if c.get("rate", 0) >= 0.5:
                    r["start"], r["end"] = c["start"], c["end"]
    if not timed:
        n = len(rows)
        for i, r in enumerate(rows):
            r["start"] = total * (0.08 + 0.86 * i / n)
            r["end"] = total * (0.08 + 0.86 * (i + 1) / n) - 0.2
        return rows, False
    # 時刻が取れなかった行を、前後の行の間に等分で置く
    i = 0
    while i < len(rows):
        if rows[i]["start"] is None:
            j = i
            while j < len(rows) and rows[j]["start"] is None:
                j += 1
            a = rows[i - 1]["end"] + 0.3 if i > 0 else 1.0
            b = rows[j]["start"] - 0.3 if j < len(rows) else total - 2.0
            step = max(0.5, (b - a) / (j - i))
            for k in range(i, j):
                rows[k]["start"] = a + step * (k - i)
                rows[k]["end"] = a + step * (k - i + 1) - 0.2
            i = j
        else:
            i += 1
    for i, r in enumerate(rows):  # 順番がおかしい時刻を直す
        if i and r["start"] < rows[i - 1]["start"] + 0.3:
            r["start"] = rows[i - 1]["start"] + 0.3
        r["end"] = max(r["end"], r["start"] + 0.8)
    return rows, True


def split_rows(text, limit=11):
    """長い行は、空白の所で 2 段に分ける。"""
    parts = [p for p in text.replace("　", " ").split(" ") if p]
    if len(parts) < 2 or len("".join(parts)) <= limit:
        return ["".join(parts)]
    best, bi = 10 ** 9, 1
    for i in range(1, len(parts)):
        a, b = "".join(parts[:i]), "".join(parts[i:])
        if abs(len(a) - len(b)) < best:
            best, bi = abs(len(a) - len(b)), i
    return ["".join(parts[:bi]), "".join(parts[bi:])]


EM = 0.76  # 字幕の「文字の大きさ」に対する、全角 1 文字の幅の割合(ヒラギノ 0.76・Noto Sans CJK 0.69・游ゴシック 0.75 くらい)


TRACK = 0.05


def adv(c, fs):
    """1 文字の送り幅(全角は 1 文字分、半角はその 0.58 倍。少しだけ字間を空ける)。"""
    return fs * EM * (0.58 if ord(c) < 0x2E80 else 1.0) + fs * EM * TRACK


def sections_of(rows, total):
    out = []
    for r in rows:
        if not out or out[-1]["tag"] != r["tag"] or r["start"] - out[-1]["end"] > 6:
            out.append({"tag": r["tag"], "start": r["start"], "end": r["end"]})
        else:
            out[-1]["end"] = r["end"]
    for i, sc in enumerate(out):
        nxt = out[i + 1]["start"] - 0.3 if i + 1 < len(out) else total
        sc["show_end"] = min(nxt, sc["end"] + 3.5)
    return out


# 札ごとの見せ方:1 段の幅(この幅いっぱいに文字を広げる)・文字の大きさの上限・そろえ方・縦の中心
LOOK = {"Chorus": {"block": 1500, "max": 260, "align": "center", "cy": 400},
        "Pre-Chorus": {"block": 900, "max": 150, "align": "left", "cy": 540},
        "Bridge": {"block": 900, "max": 150, "align": "left", "cy": 540}}
LOOK_DEFAULT = {"block": 820, "max": 124, "align": "left", "cy": 540}
# 背景に絵を敷いたときの置き方
LOOK_PIC = {"Chorus": {"block": 1500, "max": 118, "align": "center", "cy": 830}}
LOOK_PIC_DEFAULT = {"block": 1100, "max": 88, "align": "left", "cy": 850}
TRACK_PIC = 0.16   # 絵の上では字間を広めに
# 絵の見せ方(寄り具合・中心の横と縦)。始まり → 終わりへゆっくり動く
CAMERA = {"intro": [((1.16, 0.5, 0.5), (1.06, 0.5, 0.5))],
          "Verse": [((1.30, 0.42, 0.60), (1.38, 0.46, 0.58)), ((1.36, 0.60, 0.58), (1.28, 0.55, 0.60))],
          "Pre-Chorus": [((1.24, 0.5, 0.58), (1.32, 0.5, 0.48))],
          "Bridge": [((1.40, 0.5, 0.45), (1.30, 0.5, 0.5))],
          "Chorus": [((1.03, 0.5, 0.5), (1.12, 0.5, 0.47)), ((1.12, 0.5, 0.46), (1.03, 0.5, 0.5))]}


def camera_expr(secs, total):
    """札ごとに絵の切り取り方を変える式(zoompan 用)を作る。"""
    cuts = [(0.0, "intro")] + [(max(0.0, sc["start"] - 0.3), sc["tag"]) for sc in secs]
    used, zs, xs, ys = {}, [], [], []
    for i, (t0, tag) in enumerate(cuts):
        t1 = cuts[i + 1][0] if i + 1 < len(cuts) else total + 1
        if t1 <= t0:
            continue
        opts = CAMERA.get(tag, CAMERA["Verse"])
        (z0, x0, y0), (z1, x1, y1) = opts[used.get(tag, 0) % len(opts)]
        used[tag] = used.get(tag, 0) + 1
        gate, u = f"gte(on/30,{t0:.2f})*lt(on/30,{t1:.2f})", f"(on/30-{t0:.2f})/{t1 - t0:.2f}"
        zs.append(f"{gate}*({z0}+({z1 - z0:.3f})*{u})")
        xs.append(f"{gate}*({x0}+({x1 - x0:.3f})*{u})")
        ys.append(f"{gate}*({y0}+({y1 - y0:.3f})*{u})")
    return "+".join(zs), "+".join(xs), "+".join(ys)


def build_ass(rows, secs, timed, total, title, sub, font, path, on_picture=False):
    ink, accent = "#0f172a", "#7c5cd6"
    look_all, look_default = LOOK, LOOK_DEFAULT
    halo = ""
    if on_picture:  # 絵の上:白い文字に、暗い色のやわらかい縁。A メロは左下に置いて絵を見せる
        ink, accent = "#ffffff", "#ffffff"
        look_all, look_default = LOOK_PIC, LOOK_PIC_DEFAULT
        halo = f"\\bord4\\blur7\\3c{bgr('#120e2b')}\\3a&H55&"
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Ch,{font},96,{bgr(ink)},{bgr(ink)},{bgr(ink)},{bgr('#000000', 255)},-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Title,{font},150,{bgr(ink)},{bgr(ink)},{bgr('#ffffff')},{bgr('#000000', 255)},{0 if on_picture else -1},0,0,0,100,100,{22 if on_picture else 4},0,1,0,0,5,0,0,0,1
Style: Sub,{font},30,{bgr(accent)},{bgr(accent)},{bgr('#ffffff')},{bgr('#000000', 255)},0,0,0,0,100,100,14,0,1,0,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    ev = []

    def add(layer, s, e, style, text):
        if e > s:
            ev.append(f"Dialogue: {layer},{ts(s)},{ts(e)},{style},,0,0,0,,{text}")

    # 曲名:歌い出しの前だけ、中央に大きく出す(歌が始まったら消える)
    first = rows[0]["start"] if rows else total
    t_end = max(2.5, min(first - 0.6, 7.0))
    tfs = int(min(120 if on_picture else 170, 1500 / (len(title) * EM * 1.08)))
    add(5, 0.3, t_end, "Title", f"{{{halo}\\fs{tfs}\\fad(700,500)\\pos({W // 2},{820 if on_picture else 380})\\fscx104\\fscy104\\t(0,{int(t_end * 1000)},\\fscx100\\fscy100)}}{title}")
    if sub:
        add(5, 0.7, t_end, "Sub", f"{{\\fad(700,500)\\pos({W // 2},{380 + tfs * 0.62:.0f})}}{sub}")
    # 歌詞:段ごとに幅いっぱいまで文字を広げて組む。まだ歌っていない文字は薄く(サビは輪郭だけ)、
    # 歌った文字は 1 文字ずつ下から上がって濃くなる
    for i, r in enumerate(rows):
        nxt = rows[i + 1] if i + 1 < len(rows) else None
        look = look_all.get(r["tag"], look_default)
        chorus = r["tag"] == "Chorus"
        s = r["start"] - 0.3
        e = min(nxt["start"] - 0.3, r["end"] + 2.5) if nxt else min(total, r["end"] + 3.0)
        parts = split_rows(r["text"])
        sizes = [int(min(look["max"], look["block"] / sum(adv(c, 1.0) for c in p))) for p in parts]
        heights = [int(fs * 0.9) for fs in sizes]
        y = look["cy"] - sum(heights) // 2
        sing = max(0.8, r["end"] - r["start"])
        n_all = sum(len(p) for p in parts)
        k = 0
        for p, fs, hgt in zip(parts, sizes, heights):
            wrow = sum(adv(c, fs) for c in p)
            x = (W - wrow) / 2 if look["align"] == "center" else 170
            ghost = (f"\\1a&H8C&\\bord3\\blur6\\3c{bgr('#120e2b')}\\3a&H80&" if on_picture else "\\alpha&HB8&")
            for c in p:
                tc = r["start"] + sing * k / n_all
                if not on_picture:  # 絵の上では、まだ歌っていない文字は出さない
                    add(2, s, min(e, tc + 0.02), "Ch", f"{{\\fs{fs}\\pos({x:.0f},{y})\\fad(250,0){ghost}}}{c}")
                add(3, tc, e, "Ch", f"{{\\fs{fs}\\move({x:.0f},{y + max(14, fs // 7)},{x:.0f},{y},0,180)\\fad(" + ("220,400" if on_picture else "90,260") + ")" + (halo if on_picture else "\\blur5\\t(0,180,\\blur0)") + f"}}{c}")
                x += adv(c, fs)
                k += 1
            y += hgt
    with open(path, "w", encoding="utf-8") as f:
        f.write(head + "\n".join(ev) + "\n")


SPEC_H = 300   # 棒の絵の高さ
# 円の置き方:サビと歌い出し前は「大」(下からのぼる大きな円)、ほかは「小」(右に浮かぶ円)
BIG = {"cx": W // 2, "cy": H + 90, "r0": 440, "len": 300, "nb": 112, "a0": -1.45, "a1": 1.45}
SMALL = {"cx": 1440, "cy": 540, "r0": 170, "len": 170, "nb": 112, "a0": -3.14159, "a1": 3.14159}


def make_textures(tmp):
    """背景に使う光の粒・ふちの影・サビの光・円・円に曲げるための地図を、ffmpeg で 1 枚ずつ作る。"""
    def gen(expr, name):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", expr, "-frames:v", "1",
                        os.path.join(tmp, name)], check=True)

    def rgba(color, mask_expr, name, alpha=1.0):
        """色 1 色に、白黒の絵を透明度として付けた絵を作る。"""
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={color}:s={W}x{H}", "-f", "lavfi",
                        "-i", mask_expr, "-filter_complex",
                        f"[1:v]format=gray[m];[0:v][m]alphamerge,colorchannelmixer=aa={alpha}", "-frames:v", "1",
                        os.path.join(tmp, name)], check=True)

    base = f"nullsrc=s={W}x{H},format=gray"
    edge = "*gt(X,5)*lt(X,W-6)*gt(Y,4)*lt(Y,H-5)"   # 端には粒を置かない(流したときに継ぎ目が出ないように)
    def dots(wd, ht, seed, thr, sigma):
        return (f"nullsrc=s={wd}x{ht},format=gray,geq=lum='255*gt(abs(mod(sin(X*{seed[0]}+Y*{seed[1]})*{seed[2]},1)),{thr}){edge}',"
                f"scale={W}:{H}:flags=bilinear,gblur=sigma={sigma}")
    rgba("white", dots(320, 180, (12.9898, 78.233, 43758.5453), 0.9975, 2.2), "dots_far.png", 0.75)
    rgba("white", dots(160, 90, (39.3468, 11.135, 24634.6345), 0.994, 7), "dots_mid.png", 0.9)
    rgba("white", dots(48, 27, (93.989, 67.345, 13758.123), 0.975, 42), "dots_near.png", 0.85)
    rgba("0x9d86e6", f"color=white:s={W}x{H},format=gray,drawbox=x=300:y=220:w=1320:h=640:c=black:t=fill,gblur=sigma=240", "vig.png", 0.7)
    rgba("0xf7b0cc", f"color=black:s={W}x{H},format=gray,drawbox=x=-100:y=420:w=2120:h=900:c=white:t=fill,gblur=sigma=170", "glow_pink.png", 0.85)
    rgba("0xffb98f", f"color=black:s={W}x{H},format=gray,drawbox=x=120:y=700:w=1680:h=700:c=white:t=fill,gblur=sigma=150", "glow_orange.png", 0.95)
    out = {}
    for key, L in (("big", BIG), ("small", SMALL)):
        r = f"hypot(X-{L['cx']},Y-{L['cy']})"
        rgba("white", f"{base},geq=lum='255*lt({r},{L['r0'] + L['len'] * 0.9})',gblur=sigma={L['len'] * 0.45:.0f}", f"halo_{key}.png", 0.8)
        rgba("0xfcfaff", f"{base},geq=lum='255*lt({r},{L['r0'] - 14})',gblur=sigma=3", f"disc_{key}.png", 1.0)
        # 円の中の、同心の細い輪
        ring = "+".join(f"lt(abs({r}-{L['r0'] * f:.0f}),1.6)" for f in (0.42, 0.62, 0.8))
        rgba("0x8b66d4", f"{base},geq=lum='255*min(1,{ring})',gblur=sigma=0.8", f"rings_{key}.png", 0.45)
        # 棒の絵(横=音の高さ、縦=大きさ)を円のまわりに並べるための地図。低い音から高い音へ、ぐるりと 1 回
        ang = f"atan2(X-{L['cx']},{L['cy']}-Y)"
        idx = f"(({ang}-({L['a0']}))/({L['a1']}-({L['a0']}))*{L['nb']}*0.9999)"
        inside = (f"gte({r},{L['r0']})*lt({r},{L['r0'] + L['len']})*gte({idx},0)*lt({idx},{L['nb']})"
                  f"*lt({idx}-floor({idx}),0.5)")
        gen(f"nullsrc=s={W}x{H},format=gray16le,geq=lum='if({inside},1+floor({idx}),0)'", f"xmap_{key}.pgm")
        gen(f"nullsrc=s={W}x{H},format=gray16le,geq=lum='if({inside},{SPEC_H}-({r}-{L['r0']})*{SPEC_H / L['len']:.4f},0)'", f"ymap_{key}.pgm")
        # 棒の色:根元から先へ色が変わる(ふだんは indigo→薄い紫、サビは橙→黄)
        tt = f"clip(({r}-{L['r0']})/{L['len']},0,1)"
        for cname, c0, c1 in (("cool", (79, 70, 229), (196, 180, 252)), ("warm", (242, 110, 80), (255, 209, 102))):
            ex = [f"{c0[i]}+({c1[i]}-{c0[i]})*{tt}" for i in range(3)]
            gen(f"nullsrc=s={W}x{H},format=rgb24,geq=r='{ex[0]}':g='{ex[1]}':b='{ex[2]}'", f"barcol_{key}_{cname}.png")
    return tmp


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("song")
    ap.add_argument("--lyrics", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--sub", default="", help="曲名の下の小さな 1 行(最初の数秒だけ出る)")
    ap.add_argument("--check", default=None, help="kashi-kikitori-check の結果の JSON(歌詞の時刻に使う)")
    ap.add_argument("--font", default=None, help="書体の名前(省くと、ゴシック。背景の絵があるときは明朝)")
    ap.add_argument("--em", type=float, default=None, help="全角 1 文字の幅の割合(文字が重なる・離れるときに直す)")
    ap.add_argument("--bg", default=None, help="背景に敷く絵(自分で描いた絵・撮った写真など)。渡すと、絵がゆっくり動く背景になる")
    ap.add_argument("--still", type=float, default=None, help="この秒の 1 コマだけ PNG で出す")
    ap.add_argument("-o", "--output", required=True)
    a = ap.parse_args()

    global EM, TRACK
    if a.bg and a.font is None:  # 絵の上は明朝
        a.font = {"Hiragino Sans": "Hiragino Mincho ProN", "Yu Gothic UI": "Yu Mincho", "Noto Sans CJK JP": "Noto Serif CJK JP"}[default_font()]
    a.font = a.font or default_font()
    EM = a.em or (0.69 if "Noto" in a.font else 0.76)
    if a.bg:
        TRACK = TRACK_PIC
    total = dur(a.song)
    rows, timed = read_lines(a.lyrics, a.check, total)
    secs = sections_of(rows, total)
    tmp = tempfile.mkdtemp(prefix="kashi_preview_")
    ass = os.path.join(tmp, "t.ass")
    build_ass(rows, secs, timed, total, a.title, a.sub, a.font, ass, on_picture=bool(a.bg))
    esc = ass.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
    make_textures(tmp)
    T = f"{total:.2f}"
    chor = [(max(0, sc["start"] - 0.3), sc["show_end"]) for sc in secs if sc["tag"] == "Chorus"]
    first = rows[0]["start"] if rows else total
    big = [(0.0, max(0.5, first - 0.35))] + chor      # 「大」の円を出す区間
    big_en = "+".join(f"between(t,{x:.2f},{y:.2f})" for x, y in big)
    small_en = f"not({big_en})"
    chor_en = "+".join(f"between(t,{x:.2f},{y:.2f})" for x, y in chor) or "0"

    inputs, n_in = ["-i", a.song], [1]

    def img(name):
        inputs.extend(["-loop", "1", "-framerate", "30", "-i", os.path.join(tmp, name)])
        n_in[0] += 1
        return f"{n_in[0] - 1}:v"

    if a.bg:
        # --- 背景に絵を敷く:絵を大きくしてから、札ごとに切り取り方を変えてゆっくり動かす ---
        big_bg = os.path.join(tmp, "bg_big.png")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.bg, "-vf",
                        "scale=3840:2160:force_original_aspect_ratio=increase:flags=lanczos,crop=3840:2160", big_bg], check=True)
        inputs.extend(["-i", big_bg])
        n_in[0] += 1
        bg_in = f"{n_in[0] - 1}:v"
        nfr = int(total * 30) + 2
        # 絵のいちばん明るい所(朝日・光の差す所)と、絵の平均の色を調べる
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.bg, "-vf", "scale=32:18,gblur=sigma=1.5,format=rgb24", "-f", "rawvideo", "-"],
                             capture_output=True).stdout
        px = [(raw[i], raw[i + 1], raw[i + 2]) for i in range(0, 32 * 18 * 3, 3)]
        k = max(range(len(px)), key=lambda i: sum(px[i]))
        lx, ly = (k % 32 + 0.5) / 32, (k // 32 + 0.5) / 18
        tint = "0x" + "".join(f"{int(255 - (255 - c) * 0.45):02x}" for c in px[k])   # 光の粒の色(明るい所の色を白に寄せる)
        # サビは、明るい所へ向かってゆっくり寄る
        tx, ty = min(0.62, max(0.38, 0.5 + (lx - 0.5) * 0.6)), min(0.58, max(0.40, 0.5 + (ly - 0.5) * 0.6))
        CAMERA["Chorus"] = [((1.10, 0.5, 0.5), (1.30, tx, ty)), ((1.30, tx, ty), (1.12, 0.5, 0.5))]
        zx, cx, cy = camera_expr(secs, total)
        # 暗くする層:まわりを少し落とす層と、文字を置く下の帯のグラデーション
        def shade(name, mask, alpha):
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=0x120e2b:s={W}x{H}", "-f", "lavfi", "-i",
                            mask, "-filter_complex", f"[1:v]format=gray[m];[0:v][m]alphamerge,colorchannelmixer=aa={alpha}",
                            "-frames:v", "1", os.path.join(tmp, name)], check=True)
        shade("shade_edge.png", f"color=c=white:s={W}x{H},format=gray,drawbox=x=260:y=160:w=1400:h=760:c=black:t=fill,gblur=sigma=220", 0.5)
        shade("shade_bottom.png", f"gradients=s={W}x{H}:c0=black:c1=white:nb_colors=2:x0={W // 2}:y0=620:x1={W // 2}:y1=1010:speed=0.00001:d=1,format=gray", 0.72)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={tint}:s={W}x{H},format=rgba,colorchannelmixer=aa=0.10",
                        "-frames:v", "1", os.path.join(tmp, "warm.png")], check=True)
        for nm, al in (("dots_near.png", 0.42), ("dots_mid.png", 0.38)):
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={tint}:s={W}x{H}", "-i", os.path.join(tmp, nm),
                            "-filter_complex", f"[1:v]alphaextract[m];[0:v][m]alphamerge,colorchannelmixer=aa={al}", "-frames:v", "1",
                            os.path.join(tmp, "pic_" + nm)], check=True)
        fc = [f"[{bg_in}]zoompan=z='{zx}':x='({cx})*iw-iw/zoom/2':y='({cy})*ih-ih/zoom/2':d={nfr}:s={W}x{H}:fps=30,format=rgb24[bg]"]
        cur = "bg"
        step = [0]

        def over(src, extra=""):
            nonlocal cur
            step[0] += 1
            fc.append(f"[{cur}][{src}]overlay=shortest=1{extra}[s{step[0]}]")
            cur = f"s{step[0]}"

        over(img("shade_edge.png"), f":enable='not({chor_en})'")       # A メロ・B メロはまわりを落とす
        over(img("warm.png"), f":enable='{chor_en}'")                  # サビは落とさず、明るい所の色を薄く重ねる
        over(img("shade_bottom.png"))
        # 光の粒は少なく、絵の明るい所の色で
        for name, h, v in (("pic_dots_near.png", -0.0004, -0.0007), ("pic_dots_mid.png", 0.00025, -0.0004)):
            fc.append(f"[{img(name)}]scroll=h={h}:v={v}[{name[:-4]}]")
            over(name[:-4])
        # サビの頭の一瞬だけ白く光る
        for i, (cs, ce) in enumerate(chor):
            fc.append(f"color=c=white:s={W}x{H}:r=30:d={T},format=rgba,colorchannelmixer=aa=0.7,"
                      f"fade=t=out:st={cs + 0.02:.2f}:d=0.5:alpha=1[fl{i}]")
            over(f"fl{i}", f":enable='between(t,{cs:.2f},{cs + 0.55:.2f})'")
        fc.append(f"[{cur}]noise=alls=4:allf=t+u[gr]")
        cur = "gr"
        fc.append(f"[{cur}]ass='{esc}'[v]")
    else:
        fc = [f"gradients=s={W}x{H}:c0=0xe2d9fc:c1=0xf4f1ff:nb_colors=2:x0={W // 2}:y0=0:x1={W // 2}:y1={H}:speed=0.00001:r=30:d={T},format=rgb24[bg]"]
        cur = "bg"
        step = [0]

        def over(src, extra=""):
            nonlocal cur
            step[0] += 1
            fc.append(f"[{cur}][{src}]overlay=shortest=1{extra}[s{step[0]}]")
            cur = f"s{step[0]}"

        over(img("vig.png"))                                             # ふちを少し濃く
        # 光の粒 3 層(奥は小さく遅く、手前は大きくぼけて速く)
        for name, h, v in (("dots_far.png", 0.00012, -0.00018), ("dots_near.png", -0.0004, -0.0009), ("dots_mid.png", 0.00028, -0.0005)):
            fc.append(f"[{img(name)}]scroll=h={h}:v={v}[{name[:-4]}]")
            over(name[:-4])
        # サビ:ラベンダー → ピンク → 橙 と、下から朝焼けの色が開く
        for i, (cs, ce) in enumerate(chor):
            for g in ("glow_pink.png", "glow_orange.png"):
                lab = f"{g[5:-4]}{i}"
                fc.append(f"[{img(g)}]fade=t=in:st={cs:.2f}:d=0.5:alpha=1,fade=t=out:st={ce:.2f}:d=1.0:alpha=1[{lab}]")
                over(lab, f":enable='between(t,{cs:.2f},{ce + 1.1:.2f})'")
        # 円のまわりの光
        over(img("halo_big.png"), f":enable='{big_en}'")
        over(img("halo_small.png"), f":enable='{small_en}'")
        # 音の高さごとの棒を円のまわりに並べる(音に合わせて伸び縮みする)
        nb = BIG["nb"]
        fc.append(f"[0:a]aformat=channel_layouts=mono,volume=5dB,showfreqs=s={nb + 40}x{SPEC_H}:mode=bar:ascale=cbrt:fscale=log:"
                  f"win_size=4096:averaging=2:colors=white:r=30,format=gray,crop={nb}:{SPEC_H}:8:0,"
                  f"pad={nb + 2}:{SPEC_H + 2}:1:1:black,split=3[spA][spB][spC]")
        for key, sp, col, en in (("big", "spA", "cool", f"({big_en})*not({chor_en})"), ("big", "spB", "warm", chor_en),
                                 ("small", "spC", "cool", small_en)):
            lab = f"ring_{key}_{col}"
            fc.append(f"[{img(f'xmap_{key}.pgm')}]format=gray16le[xm{lab}];[{img(f'ymap_{key}.pgm')}]format=gray16le[ym{lab}];"
                      f"[{sp}][xm{lab}][ym{lab}]remap,format=gray[m{lab}];[{img(f'barcol_{key}_{col}.png')}][m{lab}]alphamerge"
                      f"{',colorchannelmixer=aa=0.7' if key == 'big' else ''}[{lab}]")
            over(lab, f":enable='{en}'")
        for key, en in (("big", big_en), ("small", small_en)):
            over(img(f"disc_{key}.png"), f":enable='{en}'")
            over(img(f"rings_{key}.png"), f":enable='{en}'")
        # サビの頭の一瞬だけ白く光る
        for i, (cs, ce) in enumerate(chor):
            fc.append(f"color=c=white:s={W}x{H}:r=30:d={T},format=rgba,colorchannelmixer=aa=0.65,"
                      f"fade=t=out:st={cs + 0.02:.2f}:d=0.45:alpha=1[fl{i}]")
            over(f"fl{i}", f":enable='between(t,{cs:.2f},{cs + 0.5:.2f})'")
        # 細かい粒のざらつきを足して、グラデーションの段差を消す。最後に文字
        fc.append(f"[{cur}]noise=alls=5:allf=t+u[vn];[vn]ass='{esc}'[v]")
    graph = ";".join(fc)
    if a.still is not None:
        cmd = ["ffmpeg", "-v", "error", "-y"] + inputs + ["-filter_complex", graph, "-map", "[v]", "-ss", f"{a.still}",
                                                         "-frames:v", "1", a.output]
    else:
        cmd = ["ffmpeg", "-v", "error", "-y"] + inputs + ["-filter_complex", graph, "-map", "[v]", "-map", "0:a",
               "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30",
               "-c:a", "aac", "-b:a", "192k", "-t", T, "-movflags", "+faststart", a.output]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stderr.write(r.stderr[-3000:])
        sys.exit("ffmpeg が失敗しました")
    print(f"できた: {a.output}(歌詞の時刻:{'書き起こしに合わせた' if timed else '等分(合っていない)'})")


if __name__ == "__main__":
    main()
