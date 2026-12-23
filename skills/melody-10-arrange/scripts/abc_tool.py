#!/usr/bin/env python3
"""ABC 譜を ACE Music が読める形にそろえる。

  python3 abc_tool.py check melody.abc                 書き方を点検する(声部・小節の長さ)
  python3 abc_tool.py norm  melody.abc -o fixed.abc    音の長さの単位を L:1/16 に直す(L:1/16・1/32 はそのまま)
  python3 abc_tool.py tempo melody.abc 72 -o slow.abc  テンポ(Q:)だけを書き換える

2026-12-22 に分かったこと:L:1/8 で書いた譜を渡すと、音の長さが半分(2 倍の速さ)で歌われた。L:1/16 に直すと譜どおりになった。
ACE Music 自身が書き出す譜は L:1/16 か L:1/32 で、どちらも譜どおりに歌われた。
"""
import argparse, re, sys
from fractions import Fraction

TOKEN = re.compile(r'("[^"]*")|(![^!]*!)|((?:\^\^|__|\^|_|=)?[A-Ga-g][,\']*|[zx])(\d*)(/*)(\d*)|(Z\d*)')


def header(lines, key):
    for l in lines:
        if l.startswith(key + ":"):
            return l.split(":", 1)[1].strip()
    return None


def is_music(line):
    s = line.strip()
    return s and not re.match(r"^[A-Za-z]:", s) and not s.startswith("%")


def scale_line(line, f):
    out, pos = [], 0
    for m in TOKEN.finditer(line):
        out.append(line[pos:m.start()])
        if m.group(3):
            num = int(m.group(4)) if m.group(4) else 1
            slashes, den = m.group(5), m.group(6)
            d = Fraction(num)
            if slashes:
                d /= int(den) if den else 2 ** len(slashes)
            d *= f
            s = m.group(3)
            if d.denominator == 1:
                s += "" if d.numerator == 1 else str(d.numerator)
            else:
                s += (str(d.numerator) if d.numerator != 1 else "") + "/" + str(d.denominator)
            out.append(s)
        else:
            out.append(m.group(0))
        pos = m.end()
    out.append(line[pos:])
    return "".join(out)


def norm(text):
    """L:1/16・L:1/32(ACE Music が自分で書き出す単位)はそのまま。ほかは L:1/16 に、割り切れなければ L:1/32 に直す。"""
    lines = text.splitlines()
    L = header(lines, "L") or "1/8"
    if Fraction(L) in (Fraction(1, 16), Fraction(1, 32)):
        return text, 1
    for target in (16, 32):
        f = Fraction(L) / Fraction(1, target)
        res = []
        for l in lines:
            if l.startswith("L:"):
                res.append(f"L:1/{target}")
            elif is_music(l):
                res.append(scale_line(l, f))
            else:
                res.append(l)
        if not any("/" in re.sub(r'"[^"]*"', "", l) for l in res if is_music(l)):
            break
    return "\n".join(res) + "\n", f


def set_tempo(text, bpm):
    if re.search(r"^Q:", text, re.M):
        return re.sub(r"^Q:.*$", f"Q:1/4={bpm}", text, flags=re.M)
    return re.sub(r"^(K:.*)$", f"Q:1/4={bpm}\n\\1", text, count=1, flags=re.M)


def check(text):
    lines = text.splitlines()
    probs = []
    for k in ("M", "L", "Q", "K"):
        if not header(lines, k):
            probs.append(f"{k}: がありません")
    if not re.search(r"^V:\s*Vocal", text, re.M):
        probs.append("V: Vocal の声部がありません(歌のメロディは V: Vocal に書く)")
    L = Fraction(header(lines, "L") or "1/8")
    M = header(lines, "M") or "4/4"
    bar = Fraction(M) if "/" in M else Fraction(int(M), 4)
    for i, l in enumerate(lines, 1):
        if not is_music(l):
            continue
        for j, b in enumerate([x for x in re.split(r"\|+", re.sub(r'"[^"]*"', "", l)) if x.strip()]):
            if re.fullmatch(r"\s*Z\d*\s*", b):
                continue
            tot = Fraction(0)
            for m in TOKEN.finditer(b):
                if m.group(3):
                    num = int(m.group(4)) if m.group(4) else 1
                    d = Fraction(num)
                    if m.group(5):
                        d /= int(m.group(6)) if m.group(6) else 2 ** len(m.group(5))
                    tot += d * L
            if tot != bar:
                probs.append(f"{i} 行目の {j + 1} 小節目の長さが {tot}(拍子は {bar})")
    return probs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["check", "norm", "tempo"])
    ap.add_argument("abc")
    ap.add_argument("bpm", nargs="?", type=int)
    ap.add_argument("-o", "--out")
    a = ap.parse_args()
    text = open(a.abc, encoding="utf-8").read()
    if a.cmd == "check":
        p = check(text)
        print("問題なし" if not p else "\n".join(p))
        sys.exit(1 if p else 0)
    if a.cmd == "norm":
        text, f = norm(text)
        print(f"音の長さを {f} 倍にして L:1/16(または 1/32)にしました" if f != 1 else "もとから L:1/16 か 1/32 です", file=sys.stderr)
    if a.cmd == "tempo":
        if not a.bpm:
            sys.exit("テンポ(BPM)を書いてください")
        text = set_tempo(text, a.bpm)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text)
    else:
        sys.stdout.write(text)


if __name__ == "__main__":
    main()
