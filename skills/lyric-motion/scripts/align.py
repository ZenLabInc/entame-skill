#!/usr/bin/env python3
"""曲と歌詞から、1 語ずつの時刻・拍・盛り上がりを測って timing.json に書く(Apple シリコンの Mac 用)。
  python align.py song.wav lyrics.txt 出力フォルダ [--lang ja|en] [--bpm 160]
渡した歌詞が正。聞き取りは時刻を取るためだけに使う。"""
import argparse, hashlib, json, os, re, subprocess, sys, unicodedata
import numpy as np

SR = 16000
HOP = 160  # 10 ミリ秒
TAG = re.compile(r"^\s*[\[【(〔](.*?)[\])】〕]\s*$")
JA = re.compile(r"[ぁ-ゖァ-ヺ一-鿿々〆]")
say = lambda *a: print(*a, file=sys.stderr, flush=True)


# ---------- 歌詞を語に分ける ----------
_tagger = None
def tagger():
    global _tagger
    if _tagger is None:
        import fugashi
        _tagger = fugashi.Tagger()
    return _tagger

hira = lambda s: "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)
READ = {"私": "わたし", "君": "きみ", "明日": "あした", "今日": "きょう", "昨日": "きのう", "僕": "ぼく", "空": "そら", "一人": "ひとり",
        "二人": "ふたり", "夜": "よる", "音": "おと", "風": "かぜ", "街": "まち", "瞳": "ひとみ", "涙": "なみだ", "歌": "うた", "声": "こえ"}

def morphs(text):
    """[(表記, 読みのかな, 品詞, 品詞の細分類)]"""
    out = []
    for w in tagger()(text):
        s, f = w.surface, w.feature
        k = READ.get(s) or (hira(s) if re.fullmatch(r"[ぁ-ゖァ-ヺー]+", s) else hira(getattr(f, "kana", None) or getattr(f, "pron", None) or s))
        out.append((s, k if k != "*" else s, f.pos1 or "", f.pos2 or ""))
    return out

FORMAL = re.compile(r"^(ふり|まま|こと|もの|とき|時|ところ|わけ|はず|ため|よう|ほう|くせ|だけ|つもり)$")

def split_words(line):
    """歌詞の 1 行 → [(表記, 読み, 前に空白があるか)]。空白は必ず切れ目。日本語は文節で切り、言葉の途中では切らない。"""
    out = []
    for part in line.split():
        if not JA.search(part):
            if re.search(r"\w", part) or not out: out.append((part, part.lower(), True))
            else: out[-1] = (out[-1][0] + part, *out[-1][1:])
            continue
        cur, prev, pf, first = None, None, "", True
        for s, k, p, p2 in morphs(part):
            n = len(cur[0]) + len(s) if cur else 0; kata = lambda x: re.fullmatch(r"[ァ-ヺー]+", x)
            glue = cur is not None and (p in ("助詞", "助動詞", "接尾辞", "補助記号", "記号") or prev == "接頭辞" or p2 == "非自立可能" and prev in ("助詞", "動詞", "助動詞") and p in ("動詞", "形容詞")
                or p == "名詞" and prev == "名詞" and (n <= 5 or kata(cur[0]) and kata(s))        # 複合語
                or p == "動詞" and prev == "名詞" and re.match(r"^(する|し|すれ|せ|さ)$", s)          # 〜する
                or len(cur[0]) == 1 and not re.match(r"[一-鿿]", cur[0])                          # 「か/そくする」のような読み違え
                or n <= 8 and FORMAL.match(s) and prev in ("動詞", "助動詞", "形容詞", "連体詞", "助詞")   # 「見ないふり」「そのまま」
                or n <= 8 and FORMAL.match(pf) and p in ("動詞", "形容詞") and p2 == "非自立可能")          # 「ふりして」「ままでいい」
            if glue: cur = (cur[0] + s, cur[1] + k, cur[2])
            else:
                if cur: out.append(cur)
                cur = (s, k, first); first = False
            prev, pf = p, s
        if cur: out.append(cur)
    return out

def read_lyrics(path):
    lines, sec, block = [], "", 0
    for raw in open(path, encoding="utf-8-sig"):
        s = unicodedata.normalize("NFC", raw.strip())
        m = TAG.match(s)
        if m: sec, block = m.group(1).strip(), block + 1; continue
        if not s: block += 1; continue
        w = split_words(s)
        if w: lines.append({"text": s, "section": sec, "block": block, "words": w})
    return lines

VOWEL = {c: v for row, v in (("あかさたなはまやらわがざだばぱぁゃゎ", "あ"), ("いきしちにひみりぎじぢびぴぃ", "い"), ("うくすつぬふむゆるぐずづぶぷぅゅっ", "う"),
                             ("えけせてねへめれげぜでべぺぇ", "え"), ("おこそとのほもよろをごぞどぼぽぉょ", "お")) for c in row}
def norm(k):
    """音で比べるための形(かな。長音は母音に。英字は小文字の英数字だけ)"""
    out = []
    for c in unicodedata.normalize("NFKC", hira(k)).lower():
        if c == "ー":
            if out and out[-1] in VOWEL: out.append(VOWEL[out[-1]])
        elif "ぁ" <= c <= "ゖ":
            c = {"を": "お", "ぢ": "じ", "づ": "ず", "ゎ": "わ"}.get(c, c)
            pv = VOWEL.get(out[-1]) if out else None
            out.append("お" if c == "う" and pv == "お" else "え" if c == "い" and pv == "え" else c)
        elif c.isascii() and c.isalnum(): out.append(c)
    return "".join(out)


# ---------- 音 ----------
def load(path, sr=SR, ch=1):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", str(ch), "-ar", str(sr), "-"], capture_output=True)
    if r.returncode: sys.exit("音声を読めません: " + r.stderr.decode()[-300:])
    x = np.frombuffer(r.stdout, np.float32)
    return x.reshape(-1, ch).T if ch > 1 else x

def separate(song, out):
    import torch
    from demucs.pretrained import get_model
    from demucs.apply import apply_model
    import random; random.seed(0); torch.manual_seed(0)  # 同じ曲なら毎回同じ分け方になるように
    m = get_model("htdemucs").eval()
    wav = torch.from_numpy(load(song, m.samplerate, 2).copy()); ref = wav.mean(0); s = ref.std() + 1e-8
    x = ((wav - ref.mean()) / s)[None]; y = None
    for dev in (["mps"] if torch.backends.mps.is_available() else []) + ["cpu"]:
        try:
            with torch.no_grad(): y = apply_model(m, x, device=dev, split=True, overlap=0.25, progress=False)[0]
            break
        except Exception as e: say("  ", dev, "で分けられなかったので別の方法で試します:", str(e)[:80])
    v = (y[m.sources.index("vocals")] * s).cpu().numpy().T.astype(np.float32)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(m.samplerate), "-i", "-", out], input=v.tobytes(), check=True)

def spec(x, n=512):
    x = np.pad(x, (n // 2, n)); k = (len(x) - n) // HOP
    fr = np.lib.stride_tricks.sliding_window_view(x, n)[::HOP][:k]
    return np.abs(np.fft.rfft(fr * np.hanning(n), axis=1))

def flux(S, lag=2):
    L = np.log1p(200 * S / (np.percentile(S, 99.5) + 1e-9)); d = np.zeros(len(L))
    d[lag:] = np.maximum(0, L[lag:] - L[:-lag]).mean(1)
    return d

def smooth(x, n): return np.convolve(x, np.hanning(n + 2)[1:-1] / np.hanning(n + 2).sum(), "same")

def onsets(voc):
    """ボーカルの音の立ち上がり [(秒, 強さ)]。強さは 0〜1"""
    S = spec(voc); f = smooth(flux(S), 5); th = smooth(f, 61) * 1.15 + 0.02 * f.max(); lv = S.mean(1); gate = np.percentile(lv, 95) * 0.04
    out = [(i / 100, f[i]) for i in range(3, len(f) - 3) if f[i] == f[i - 3:i + 4].max() and f[i] > th[i] and lv[i:i + 8].max() > gate]
    m = np.percentile([v for _, v in out], 95) if out else 1
    return [(t - 0.01, min(1.0, v / m)) for t, v in out]


# ---------- 拍 ----------
def beats(mix, bpm=None):
    fixed = bool(bpm)
    S = spec(mix); f = flux(S); low = flux(S[:, :8]); e = f / (f.std() + 1e-9) + low / (low.std() + 1e-9); e = np.maximum(0, e - smooth(e, 101)); n = len(e)
    E = np.fft.rfft(e - e.mean(), 2 * n); ac = np.fft.irfft(np.abs(E) ** 2)[:n]
    def comb(b):  # その速さで等間隔に並べたときの立ち上がりの強さ
        p = 6000 / b; i = np.arange(1, 9) * p; i = i[i < n - 1]; return np.interp(i, np.arange(n), ac).mean()
    if not bpm:
        cand = np.arange(62, 200, 0.5); sc = np.array([comb(b) * np.exp(-0.5 * (np.log2(b / 125) / 0.7) ** 2) for b in cand]); bpm = float(cand[sc.argmax()])
    fine = np.arange(bpm - 1.2, bpm + 1.2, 0.02); g = smooth(e, 5)
    def grid(b):
        p = 6000 / b; ph = np.arange(0, p, 1.0); k = int(n / p) - 1; idx = ph[:, None] + np.arange(k) * p; v = np.interp(idx, np.arange(n), g).mean(1); j = v.argmax(); return v[j], ph[j]
    best = max(((*grid(b), b) for b in fine), key=lambda r: r[0]); bpm = float(best[2]); p = 6000 / bpm
    def track(p):  # 少しずつずれる曲にも合うよう、動的計画法で拍を追う
        D = g / (g.std() + 1e-9); C = D.copy(); B = np.full(n, -1); w = np.arange(int(p * 0.7), int(p * 1.4) + 1); pen = 300 * np.log(w / p) ** 2
        for i in range(w[-1], n): c = C[i - w] - pen; j = c.argmax(); C[i] += c[j]; B[i] = i - w[j]
        i = n - int(p) + C[-int(p):].argmax(); bt = []
        while i >= 0: bt.append(i / 100); i = B[i]
        bt = bt[::-1]
        while bt and bt[0] > p / 100: bt.insert(0, bt[0] - p / 100)
        return bt
    at = lambda x, ts: np.array([x[max(0, int(t * 100) - 3):int(t * 100) + 4].max() for t in ts if t * 100 < n - 4] or [0.0])
    bt = track(p); fe = feel(mix, S)
    if not fixed and bpm > 118:  # ゆるい曲は 2 倍に数えやすい。拍の裏に音がない・やわらかい音で 1 拍おきに強い なら半分にする
        back = at(f, [(x + y) / 2 for x, y in zip(bt, bt[1:])]).mean() / at(f, bt).mean(); a, b = at(f, bt[::2]).mean(), at(f, bt[1::2]).mean()
        if back < .35 or fe["bright"] < 850 and min(a, b) / max(a, b) < .75: bpm /= 2; bt = bt[::2] if a >= b else bt[1::2]
    db = int(np.argmax([at(low, bt[k::4]).mean() for k in range(4)]))
    return round(bpm, 2), [round(t, 3) for t in bt], db, fe

def feel(mix, S):
    """曲の感じ:bright 音の明るさ(Hz)、air 高い音の割合、noise ざらつき、busy 1 秒の立ち上がりの数"""
    P = S ** 2; tot = P.sum(1) + 1e-9; q = tot > np.percentile(tot, 40); fr = np.arange(P.shape[1]) * SR / 512
    return {"bright": round(float(((P * fr).sum(1) / tot)[q].mean())), "air": round(float((P[:, 64:].sum(1) / tot)[q].mean()), 3), "noise": round(float(np.median((np.exp(np.log(P + 1e-9).mean(1)) / (P.mean(1) + 1e-9))[q])), 4), "busy": round(len(onsets(mix)) / len(mix) * SR, 2)}


# ---------- 並べる ----------
same = lambda a, b: a == b or {a, b} in ({"は", "わ"}, {"へ", "え"})

def match(ref, hyp):
    """ref の各文字に対応する hyp の位置(合わない所は None)。編集距離"""
    n, m = len(ref), len(hyp); D = np.zeros((n + 1, m + 1), np.int32); D[:, 0] = np.arange(n + 1); D[0] = np.arange(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1): D[i, j] = min(D[i - 1, j - 1] + (0 if same(ref[i - 1], hyp[j - 1]) else 1), D[i - 1, j] + 1, D[i, j - 1] + 1)
    out, i, j = [None] * n, n, m
    while i and j:
        s = same(ref[i - 1], hyp[j - 1])
        if D[i, j] == D[i - 1, j - 1] + (0 if s else 1):
            if s: out[i - 1] = j - 1
            i, j = i - 1, j - 1
        elif D[i, j] == D[i - 1, j] + 1: i -= 1
        else: j -= 1
    return out

def learn(lines):
    """歌詞の漢字の読みを覚える(「叫ぬ」と聞き違えても「叫=さけ」と読めるように)"""
    for l in lines:
        for s, k, _, _ in morphs(l["text"]):
            m = re.match(r"^([一-鿿々]+)([ぁ-ゖ]*)$", s)
            if m and k.endswith(m[2]) and len(k) > len(m[2]): READ.setdefault(m[1], k[:len(k) - len(m[2])])
        KATA.extend(norm(x) for x in re.findall(r"[ァ-ヺー]{3,}", l["text"]))

KATA = []
ROW = {c: r[-1] for r in "かきくけこk さしすせそs たちつてとt なにぬねのn はひふへほh まみむめもm やゆよy らりるれろr わw がぎぐげごg ざじずぜぞz だぢづでどd ばびぶべぼb ぱぴぷぺぽp んn".split() for c in r[:-1]}
def kata(en):
    """英字で聞き取った語 → 歌詞にあるカタカナ語のうち、子音の並びが似ているものの読み(なければ None)"""
    import difflib
    e = re.sub("gh|[aeiou]", "", en.lower()).replace("sh", "s").replace("ch", "t").replace("th", "s").translate(str.maketrans("lvcq", "rbkk"))
    r = max(((difflib.SequenceMatcher(None, e, "".join(ROW.get(c, "") for c in k)).ratio(), k) for k in KATA), default=(0, None))
    return r[1] if len(e) > 1 and r[0] >= .6 else None

def heard_chars(words, ja):
    """聞き取った語 → [(音の文字, 秒, 文の頭の語か, 遅い側のゆとり)]。文の頭や息つぎのあとの語は、時刻が手前の無音まで早まりやすい"""
    out = []
    for seg in words:
        if ja:  # 語の切れ目が漢字の途中に来るので、全部つないでから読みに直す
            seg = [{**w, "word": re.sub(r"\d", lambda m: NUM[m[0]], unicodedata.normalize("NFKC", w["word"]))} for w in seg]
            txt = "".join(w["word"] for w in seg); ts = [w["start"] + (w["end"] - w["start"]) * k / max(1, len(w["word"])) for w in seg for k in range(len(w["word"]))]; sl = [max(0, (w["end"] - w["start"]) * (1 - k / max(1, len(w["word"])))) for w in seg for k in range(len(w["word"]))]; head = len(seg[0]["word"]); pos = 0
            for m in reversed(list(re.finditer(r"[A-Za-z]+", txt))):
                k = kata(m[0]); a, b = m.span()
                if k: ix = [a + (b - a) * q // len(k) for q in range(len(k))]; txt = txt[:a] + k + txt[b:]; ts[a:b] = [ts[i] for i in ix]; sl[a:b] = [sl[i] for i in ix]; head = max(head, a + len(k)) if a < head else head  # 読み替えた語の中の時刻は当てにならないので、頭の語なら丸ごと頭として扱う
            for s, k, _, _ in morphs(txt):
                i = txt.find(s, pos); i = pos if i < 0 else i; pos = i + len(s); nk = norm(k); a, b = ts[min(i, len(ts) - 1)], ts[min(pos, len(ts) - 1)]
                out += [(c, a + (b - a) * q / max(1, len(nk)), i + len(s) * q / max(1, len(nk)) < head, sl[min(i, len(sl) - 1)] if q == 0 else sl[min(i, len(sl) - 1)] * .5) for q, c in enumerate(nk)]
        else:
            for wi, w in enumerate(seg): k = norm(w["word"]); out += [(c, w["start"] + (w["end"] - w["start"]) * q / max(1, len(k)), wi == 0, max(0, (w["end"] - w["start"]) * (1 - q / max(1, len(k))))) for q, c in enumerate(k)]
    return out


def steady(m, i):
    """前後 3 文字のうち、続けて同じ間隔で合っている数(ばらばらに合った 1 文字は偶然が多い)"""
    return sum(m[j] is not None and m[i] is not None and m[j] - m[i] == j - i for j in range(max(0, i - 3), min(len(m), i + 4)))

def infix(ref, hyp):
    """hyp のどこかに ref が丸ごと入っているとみて、一番似ている場所を探す → (合った割合, 始まり, 終わり)"""
    n, m = len(ref), len(hyp); D = np.zeros((n + 1, m + 1), np.int32); D[:, 0] = np.arange(n + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1): D[i, j] = min(D[i - 1, j - 1] + (not same(ref[i - 1], hyp[j - 1])), D[i - 1, j] + 1, D[i, j - 1] + 1)
    j = e = int(D[n].argmin()); i = n; hit = 0
    while i and j:
        if D[i, j] == D[i - 1, j - 1] + (not same(ref[i - 1], hyp[j - 1])): hit += same(ref[i - 1], hyp[j - 1]); i, j = i - 1, j - 1
        elif D[i, j] == D[i - 1, j] + 1: i -= 1
        else: j -= 1
    return hit / max(1, n), j, e

def find_repeats(lines, hyp):
    """歌詞に書いていないのに歌われた繰り返しを見つけて足す(自動作曲の曲でよくある)。行の丸ごとと、行の中の続いた語(4 音以上。ほぼそのまま聞こえたときだけ)"""
    L = [norm("".join(w[1] for w in l["words"])) for l in lines]; full = "".join(L); own = [i for i, x in enumerate(L) for _ in x]; hc = "".join(h[0] for h in hyp)
    mt = match(full, hc); used = {j: own[i] for i, j in enumerate(mt) if j is not None and steady(mt, i) >= 3}; add = []; cand = {}; loose = set()
    for i, l in enumerate(lines):
        nw = len(l["words"])
        for p in range(nw):
            for q in range(nw, p, -1):
                x = norm("".join(w[1] for w in l["words"][p:q])); whole = q - p == nw
                if len(x) >= (5 if whole else 4) and (whole or not x.isascii()): cand.setdefault(x, (i, p, q, .6 if whole else 1))
    for i, x in enumerate(L):  # もとの行が離れた繰り返しにまたがって合ったら、いちばん似た 1 か所にまとめる
        js = sorted(j for j, o in used.items() if o == i)
        if js and js[-1] - js[0] >= len(x) + 4:
            r = infix(x, hc[js[0]:js[-1] + 1]); r[0] < .8 and loose.add(i); used = {j: o for j, o in used.items() if o != i}; used.update((j, i) for j in range(js[0] + r[1], js[0] + r[2]))
    js = sorted(used); ok = lambda r: r[0] >= cand[r[3]][3]  # 行の丸ごとは 6 割合えばよい。行の一部はそのまま聞こえたときだけ
    def dig(a, b, after):
        if b - a < 4: return
        best = max(((*infix(x, hc[a:b]), x) for x in cand), default=None, key=lambda r: (r[0] * len(r[3]) * ok(r), r[0]))
        if not best or not ok(best): return
        dig(a, a + best[1], after); add.append((after, a + best[1], cand[best[3]][:3], (hyp[a + best[1]][1], hyp[a + best[2] - 1][1]))); dig(a + best[2], b, after)
    for a, b in zip([-1] + js, js + [len(hc)]): dig(a + 1, b, used.get(a, -1))
    out = []
    for i in range(-1, len(lines)):
        ts = [hyp[j][1] for j, o in used.items() if o == i]
        if i >= 0: out.append({**lines[i], "at0": (min(ts), max(ts)), "loose": i in loose} if ts and add else lines[i])
        for _, _, (k, p, q), at in sorted(q for q in add if q[0] == i):
            ws = lines[k]["words"][p:q]; out.append({**lines[k], "words": ws, "text": "".join((" " if w[2] and j else "") + w[0] for j, w in enumerate(ws)) if q - p < len(lines[k]["words"]) else lines[k]["text"], "repeat": True, "at": at, "block": f"{lines[k]['block']}+{i}"})
    return out

def ctc_probs(srcs, ja):
    """渡した音ごとに (音の確からしさ, 無音の確からしさ, 文字の表)。20 ミリ秒ごと"""
    import torch
    from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
    from transformers.utils import logging; logging.set_verbosity_error(); logging.disable_progress_bar()
    name = "vumichien/wav2vec2-large-xlsr-japanese-hiragana" if ja else "facebook/wav2vec2-base-960h"
    P = Wav2Vec2Processor.from_pretrained(name); dev = "mps" if torch.backends.mps.is_available() else "cpu"; M = Wav2Vec2ForCTC.from_pretrained(name).eval().to(dev)
    v = P.tokenizer.get_vocab(); b = P.tokenizer.pad_token_id; L = []
    for a in srcs:
        x = np.pad(a, (2 * SR, 22 * SR)); out = []
        for i in range(0, len(a), 16 * SR):
            with torch.no_grad(): out.append(M(P(x[i:i + 20 * SR], sampling_rate=SR, return_tensors="pt").input_values.to(dev)).logits[0].log_softmax(-1).cpu().numpy()[100:900])
        L.append(np.concatenate(out)[:len(a) // 320])
    return [(q, np.logaddexp(q[:, b], q[:, v["|"]]) if "|" in v else q[:, b], v) for q in L]

def ctc_align(lp, blank, vocab, chars, lineof, win, quiet=None, sure=None, hint=None):
    """歌詞の音を順に並べ、それぞれをどの時刻で歌ったかを求める(ビタビ)。行の間には「歌詞にない声」を挟める。返り値:文字ごとの (秒, 確からしさ)"""
    T = len(lp); em, kind = [], []; sure = lp if sure is None else sure
    any_ = np.maximum(lp.max(1), blank) - 1.2
    for i, c in enumerate(chars):
        if i == 0 or lineof[i] != lineof[i - 1]: em.append(np.maximum(any_, blank)); kind.append(-2)
        else: em.append(blank); kind.append(-1)
        k = vocab.get(c, vocab.get(c.upper())); e = lp[:, k].copy() if k is not None else np.full(T, -6.0); e = np.maximum(e, -9)
        a, b = win[lineof[i]]; t = np.arange(T) / 50; e -= 3 * np.maximum(0, np.maximum(a - t, t - b)); e = e if quiet is None else e - 5 * quiet
        if hint and hint[i]:  # Whisper が聞いた時刻から離れるほど点を下げる(文の頭は早めに出がちなので、遅い側を広く許す)
            h, lo, hi = hint[i]; e = e - np.minimum(24, 12 * np.maximum(0, np.maximum(h - lo - t, t - h - hi)))
        em.append(e); kind.append(i)
    em.append(np.maximum(any_, blank)); kind.append(-2); E = np.stack(em, 1); S = E.shape[1]; V = np.full(S, -1e9); V[0] = E[0, 0]; V[1] = E[0, 1]; B = np.zeros((T, S), np.int8)
    skip = np.array([s >= 2 and kind[s] >= 0 and chars[kind[s]] != chars[kind[s] - 1] and kind[s - 1] == -1 for s in range(S)])
    for t in range(1, T):
        a = V; b = np.r_[-1e9, V[:-1]]; c = np.where(skip, np.r_[-1e9, -1e9, V[:-2]], -1e9); q = np.stack([a, b, c]); B[t] = q.argmax(0); V = q.max(0) + E[t]
    s = S - 1 if V[S - 1] >= V[S - 2] else S - 2; first, pr = {}, {}
    for t in range(T - 1, -1, -1):
        if kind[s] >= 0: first[kind[s]] = t; pr[kind[s]] = max(pr.get(kind[s], -99), sure[t, vocab.get(chars[kind[s]], vocab.get(chars[kind[s]].upper(), 0))])
        s -= int(B[t, s])
    return [(first.get(i, 0) / 50, float(np.exp(pr.get(i, -9)))) for i in range(len(chars))]

NUM = {"1": "いち", "2": "に", "3": "さん", "4": "よん", "5": "ご", "6": "ろく", "7": "なな", "8": "はち", "9": "きゅう", "0": "ぜろ"}

def hints(full, hyps, ja):
    """歌詞の音ごとに、Whisper が聞いた時刻と許す幅 (秒, 早い側, 遅い側) を決める"""
    out = [None] * len(full); M = [match(full, [h[0] for h in hyp]) for hyp in hyps]
    for i in range(len(full)):
        c = [hyps[k][m[i]] for k, m in enumerate(M) if m[i] is not None]
        if not c: continue
        ok = max(steady(m, i) for m in M)
        if ok < 3: continue
        body = [x for x in c if not x[2]]; t = [x[1] for x in body or c]; w = max(t) - min(t)
        if w > 1.2: continue
        out[i] = ((min(t) + max(t)) / 2, .22 + w / 2 + (0 if body else .1), (.4 if ja else .6) + w / 2 + (max(x[3] for x in body) if body else 2))
    return out

def place(lines, hyps, em, env, on, ja):
    """歌詞の全部の語の時刻を決める。返り値:行ごとの [秒, 終わり, 食い違い]、行の確からしさ、聞き取れた割合"""
    kana = [norm("".join(w[1] for w in l["words"])) for l in lines]; full = "".join(kana); own = [i for i, x in enumerate(kana) for _ in x]; rough = {}
    mts = []
    for hyp in hyps:
        mt = match(full, [h[0] for h in hyp]); mts.append((mt, hyp))
        for li in range(len(lines)):
            ok = [hyp[mt[i]] for i in range(len(full)) if own[i] == li and mt[i] is not None]; rate = len(ok) / max(1, len(kana[li])); bd = [x[1] for x in ok if not x[2]]; ok = bd if len(bd) > 2 else [x[1] for x in ok]  # 文の頭の語は時刻が早まりやすいので、ほかの語があればそれで行の場所を決める
            if ok and rate > rough.get(li, (0,))[0]: rough[li] = (rate, float(np.percentile(ok, 5)), float(np.percentile(ok, 95)))
    at = [(li, l["at"][0]) for li, l in enumerate(lines) if "at" in l]
    for li, l in enumerate(lines):  # 足した繰り返しは、見つけた時刻に置く。もとの行の時刻がそれと前後するなら、繰り返しを見つけた聞き取りでの時刻にする
        if "at" in l: rough[li] = (.5, *l["at"])
        elif li in rough and (rough[li][1] < max([t for i, t in at if i < li], default=-9) - .5 or rough[li][1] > min([t for i, t in at if i > li], default=1e9) + .5):
            rough[li] = (.5, *l["at0"]) if "at0" in l else (0,)
    good = [li for li in range(len(lines)) if rough.get(li, (0,))[0] >= 0.5]
    if not good: sys.exit("歌詞と歌がまったく合いません。歌詞と曲の組み合わせを確かめてください")
    st = np.interp(range(len(lines)), good, [rough[g][1] for g in good]); en = np.interp(range(len(lines)), good, [rough[g][2] for g in good]); win = []
    for li in range(len(lines)): m = 1.8 if li in good else 6; win.append((st[li] - m, max(en[li], st[li] + 1) + m))
    loud = np.percentile(env, 95); T = len(em[0][0]); ev = env[np.minimum(np.arange(T) * 2 + 3, len(env) - 1)]; quiet = (np.maximum(ev, np.r_[ev[4:], ev[-4:]]) < loud * 0.05).astype(float); hint = [h if h and win[own[i]][0] <= h[0] <= win[own[i]][1] else None for i, h in enumerate(hints(full, hyps, ja))]
    use = em if ja else em[:1]  # 日本語は 3 通りの音の平均、英語は歌声だけがいちばん合った
    al = ctc_align(np.mean([e[0] for e in use], 0), np.mean([e[1] for e in use], 0), em[0][2], full, own, win, quiet, em[0][0], hint); free, free2 = (ctc_align(*e[:3], full, own, win, quiet) for e in em[:2])
    ot = np.array([t for t, _ in on] or [0.0]); ov = np.array([v for _, v in on] or [0.0]); W, prob, pos, last, pend = [], [], 0, 0.0, 0.0
    for li, l in enumerate(lines):
        row, pr = [], []
        for w in l["words"]:
            n = len(norm(w[1])); seg = al[pos:pos + n]
            if not seg: row.append([last + .3, last + .5, 0, last + .3]); last += .3; continue
            raw = seg[0][0]; d = ot - raw; c = np.where((d > -0.20) & (d < 0.06) & (ot > last + 0.06))[0]; t = float(ot[c[np.argmax(ov[c] - np.abs(d[c] + 0.06) * 3.0)]]) if len(c) else raw  # モデルは少し遅れて反応するので、手前の立ち上がりにそろえる
            if t - last > .25:  # 息つぎのあとの語は、声が出はじめた所が頭(や・ゆ・わ行や母音は、モデルの反応が遅れる)
                j = int(t * 100) - 4; g = next((k for k in range(j, max(int((t - 1.2) * 100), int(pend * 100), 12), -1) if env[k - 11:k + 1].max() < loud * .11), None)
                if g is not None: g = next((k for k in range(g, j) if env[k] > loud * .25), j)
                if g is not None and g < j - 5: v = g / 100 - .03; near = ot[(ot > v - .06) & (ot < v + .16)]; st = lambda x: ov[np.abs(ot - x) < .02].max(initial=0); t = (float(near[0]) if len(near) else v) if t - v < .8 or len(near) and st(near[0]) >= st(t) else t  # 0.8 秒より前まで戻るのは、そこの立ち上がりのほうが強いときだけ
            if n > 1 and norm(w[1])[1] != "っ":  # 前の語から声が続いたまま頭が来て、すぐあとで声が 0.2 秒以上切れ、CTC の 2 通りも切れ目のあとなら、声が戻った所が頭(語の長さが半分より縮むなら動かさない)
                k = int(t * 100); g = next((j for j in range(k + 5, min(k + 45, len(env) - 120)) if env[j:j + 20].max() < loud * .15), None); r = g and next((j for j in range(g + 20, g + 100) if env[j] > loud * .25), None)
                if r and k > 30 and env[k - 30:k].min() > loud * .11 and (pos + n >= len(al) or al[pos + n][0] - r / 100 > (al[pos + n][0] - t) / 2) and min(free[pos][0], free2[pos][0]) >= r / 100 - .1: near = ot[(ot > r / 100 - .08) & (ot < r / 100 + .1)]; t = float(near[0]) if len(near) else r / 100 - .03
            pend = seg[-1][0] - .1; t = max(t, last + 0.06); last = t; h = hint[pos]; far = [abs(free[pos][0] - .04 - t)] + ([max(0, h[0] - h[1] + .2 - t, t - h[0] - h[2] + .2)] if h else [])
            row.append([t, seg[-1][0] + 0.12, max(min(far) if h else far[0] * .5, 0 if h and h[2] < 1.5 else min(abs(f[pos][0] - .04 - t) for f in (free, free2)) * .9), raw]); pr += [p for _, p in seg]; pos += n
        W.append(row); prob.append(float(np.mean(pr)) if pr else 0)
    # 検算:同じ「前の語→この語」の間隔がほかの回と大きく違うなら、ほかの回の間隔に合わせる
    flat = [(li, wi, norm(w[1])) for li, l in enumerate(lines) for wi, w in enumerate(l["words"])]; at, c = [], 0
    for _, _, k in flat: at.append(c); c += len(k)
    T0 = lambda i: W[flat[i][0]][flat[i][1]][0]
    for i, (li, wi, k) in enumerate(flat):  # 多数決:Whisper の 2 通りと歌声だけの CTC が 0.4 秒の幅でそろい、いまの値だけが離れていれば、そろった側の近くの立ち上がりにする
        p = at[i]; r = W[li][wi]; wh = [hy[m[p]] for m, hy in mts if k and m[p] is not None and steady(m, p) >= 3]; f = free[p][0] - .04; c = sorted([x[1] for x in wh] + [f]); v = None
        if len(c) == 3 and c[2] - c[0] <= .4 and abs(r[0] - c[1]) >= .4 and min(abs(r[0] - x) for x in c) >= .3: v = c[1]
        elif len(c) == 3 and min(abs(r[0] - x) for x in c) >= .4: r[2] = max(r[2], abs(r[0] - c[1]))  # どの聞き方とも合わない → 自信がない
        elif k and all(x[2] for x in wh) and abs(f - free2[p][0] + .04) <= .06 and .15 <= abs(f - r[0]) <= .5 and np.abs(ot - f).min() < .07: v = f  # 文の頭で Whisper が当てにならず、CTC の 2 通りと立ち上がりがそろう
        if v is None: continue
        near = ot[np.abs(ot - v) < .17]; v = float(near[np.argmin(np.abs(near - v))]) if len(near) else v
        if (T0(i - 1) + .06 if i else 0) < v < (T0(i + 1) - .06 if i + 1 < len(flat) else 1e9): r[0], r[2] = v, 0
    pairs = {}
    for i in range(1, len(flat)):
        if flat[i][0] == flat[i - 1][0]: pairs.setdefault((flat[i - 1][2], flat[i][2]), []).append(i)
    mute = lambda i: env[int(T0(i) * 100):int(T0(i) * 100) + 50].mean() < loud * .15; M = {}; mv = set()
    for idx in pairs.values():  # 同じ並びの間隔のうち、いちばん多い値(2 回以上そろったもの)
        gap = [T0(i) - T0(i - 1) for i in idx]; m = max(gap, key=lambda g: sum(abs(x - g) < .1 for x in gap))
        k = sum(abs(x - m) < .1 for x in gap)
        if k > 1: M.update((i, (m, k)) for i in idx)
        else: M.update((i, (min(gap), 3)) for i, g in zip(idx, gap) if g > 3 * min(gap))  # そろう回がなくても、ほかの回の 3 倍を超えて離れていたら寄せる
    far = lambda i: abs(T0(i) - T0(i - 1) - M[i][0]) >= max(.3, M[i][0] * (.5 if M[i][1] > 2 else 1))  # 2 回しかそろっていないときは、2 倍離れたものだけ
    for i in sorted(M)[::-1]:  # 声のない所に置かれた前の語は、声のある後ろの語のほうへ寄せる
        v = T0(i) - M[i][0]
        if far(i) and mute(i - 1) and (i in mv or not mute(i)) and (i < 2 or v > T0(i - 2) + .06): W[flat[i - 1][0]][flat[i - 1][1]][0::2] = v, 0; mv.add(i - 1)
    for i in sorted(M):  # 後ろの語を、前の語からいつもの間隔の所へ(そこに立ち上がりか Whisper の時刻があるか、いまの場所に声がないとき)
        if not far(i): continue
        v = T0(i - 1) + M[i][0]; near = ot[np.abs(ot - v) < .16]; h = hint[at[i]] if flat[i][2] else None; nx = T0(i + 1) if i + 1 < len(flat) else 1e9
        if (len(near) or h and abs(h[0] - v) < .35 or mute(i)) and v < nx - .1: W[flat[i][0]][flat[i][1]][0::2] = float(near[np.argmin(np.abs(near - v))]) if len(near) else v, 0
    return W, prob, [rough.get(li, (0,))[0] for li in range(len(lines))]

def finish(lines, W, prob, heard, env, dur):
    loud = np.percentile(env, 95); out = [{"text": l["text"], "section": l["section"], "block": l["block"], **({"repeat": True} if l.get("repeat") else {}), "words": [{"text": w[0], "kana": w[1], "t": round(r[0], 3), "raw": round(float(r[3]), 3), **({"gap": True} if w[2] and wi else {}), **({"doubt": round(float(r[2]), 2)} if r[2] > .35 else {})} for wi, (w, r) in enumerate(zip(l["words"], W[li]))], "heard": round(heard[li], 2), "prob": round(prob[li], 3)} for li, l in enumerate(lines)]
    allw = [(w, r) for l, row in zip(out, W) for w, r in zip(l["words"], row)]
    for i, (w, r) in enumerate(allw):  # 終わり:次の語の頭か、声が小さくなった所。伸ばしても最後の音から 3 秒まで
        nx = allw[i + 1][0]["t"] if i + 1 < len(allw) else dur; e = min(nx, max(r[1], w["t"] + 0.15)); j = int(e * 100); lim = min(len(env) - 1, int(nx * 100), int((e + 3) * 100))
        while j < lim and env[j] > loud * 0.16: j += 1
        a = int(w["t"] * 100) + 15; q = next((k for k in range(a, min(j, len(env) - 50)) if env[k:k + 50].max() < loud * .12), None)  # 途中で 0.5 秒以上声が切れたら、そこが終わり
        w["e"] = round(min(nx, max(e, j / 100) if q is None else q / 100 + .05, dur), 3)
    for l in out: l["guess"] = l["heard"] < 0.5 and l["prob"] < 0.35; l["weak"] = l["prob"] < .085 or any("doubt" in w for w in l["words"])  # 時刻に自信がない行
    for l, o in zip(out, lines):
        for w in l["words"]:
            if env[int(w["t"] * 100):int(w["t"] * 100) + 50].mean() < loud * .15: w["mute"] = True  # 語の頭から 0.5 秒、声がほぼない
        l["weak"] = l["weak"] or bool(o.get("loose")) or any("mute" in w for w in l["words"])
    out = [l for l in out if not (l.get("repeat") and all("mute" in w for w in l["words"]))]  # 声のない所の繰り返しは足さない
    return out

def hear(out, a, b):
    """timing.json の区間(省けば △ の行と unsung)の歌声を Whisper にかけ直し、画面の語・聞こえた言葉・声の立ち上がり・声のある所を並べて出す"""
    import glob, mlx_whisper
    T = json.load(open(os.path.join(out, "timing.json"), encoding="utf-8")); voc = load(glob.glob(os.path.join(out, "vocals-*.wav"))[0]); env = smooth(np.sqrt(np.convolve(voc ** 2, np.ones(HOP) / HOP, "same")[::HOP]), 9); on = env > np.percentile(env, 95) * .15
    R = [(a, b)] if b else [(l["words"][0]["t"] - .5, l["words"][-1]["e"] + .5) for l in T["lines"] if l["weak"]] + [tuple(u) for u in T.get("unsung", [])]
    for a, b in sorted(R):
        a = max(0, a - .3); b += .3; r = mlx_whisper.transcribe(voc[int(a * SR):int(b * SR)], path_or_hf_repo="mlx-community/whisper-large-v3-turbo", language=T["lang"], word_timestamps=True, condition_on_previous_text=False, verbose=None)
        v = [i / 100 for i in range(int(a * 100) + 1, min(len(on), int(b * 100))) if on[i] != on[i - 1]]; v = ([a] if on[int(a * 100)] else []) + v + ([b] if len(v) % 2 != on[int(a * 100)] else [])
        print(f"== {a:.1f}〜{b:.1f} 秒 ==\n画面: " + " / ".join(f'{w["t"]:.2f} {w["text"]}' for l in T["lines"] for w in l["words"] if a <= w["t"] <= b) + "\n聞こえた: " + " / ".join(f'{w["start"] + a:.2f} {w["word"].strip()}' for s in r["segments"] for w in s.get("words", []))
              + "\n立ち上がり(強さ): " + " ".join(f"{t:.2f}({x})" for t, x in T["onsets"] if a <= t <= b and x >= .4) + "\n声あり: " + " ".join(f"{p:.2f}〜{q:.2f}" for p, q in zip(v[::2], v[1::2]) if q - p > .08))

def main():
    if sys.argv[1:2] == ["--hear"]: f = lambda k: float(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else 0; return hear(sys.argv[2], f("--from"), f("--to"))
    if sys.argv[1:2] == ["--words"]: return print(json.dumps([w[0] for w in (split_words(sys.argv[2]) if not JA.search(sys.argv[2]) else [(s,) for p in sys.argv[2].split() for s, *_ in morphs(p)])], ensure_ascii=False))
    ap = argparse.ArgumentParser(); ap.add_argument("song"); ap.add_argument("lyrics"); ap.add_argument("out")
    ap.add_argument("--lang"); ap.add_argument("--bpm", type=float); ap.add_argument("--model", default="mlx-community/whisper-large-v3-turbo"); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True); lines = read_lyrics(a.lyrics)
    if not lines: sys.exit("歌詞が空です")
    ja = a.lang == "ja" if a.lang else bool(JA.search("".join(l["text"] for l in lines)))
    key = hashlib.sha256(open(a.song, "rb").read()).hexdigest()[:12]; vf = os.path.join(a.out, f"vocals-{key}.wav")
    mix = load(a.song); dur = len(mix) / SR
    if not os.path.exists(vf): say("1/4 歌声を分けています…"); separate(a.song, vf + ".tmp.wav"); os.replace(vf + ".tmp.wav", vf)
    voc = load(vf); voc = np.pad(voc, (0, max(0, len(mix) - len(voc))))[:len(mix)]
    say("2/4 拍を測っています…"); bpm, bt, db, fe = beats(mix, a.bpm)
    say("3/4 歌を聞き取っています…"); on = onsets(voc); env = smooth(np.sqrt(np.convolve(voc ** 2, np.ones(HOP) / HOP, "same")[::HOP]), 9); loud = np.percentile(env, 95)
    import mlx_whisper, mlx.core as mx
    lang = "ja" if ja else "en"
    hyps, hall = [], []; ja and learn(lines)
    for src in (voc, mix):  # 分けた歌声と元の音の両方で聞き、行ごとに取れた方を使う
        mx.random.seed(0)
        r = mlx_whisper.transcribe(src, path_or_hf_repo=a.model, language=lang, word_timestamps=True, condition_on_previous_text=False, verbose=None)
        hyps.append(heard_chars([s["words"] for s in r["segments"] if s.get("words") and s.get("compression_ratio", 0) < 3], ja))
        # 同じ言葉が続く区間は聞き違いの堂々めぐりが多いので時刻合わせには使わないが、本当の繰り返しのこともある。声が出ている語だけ残して、繰り返し探しに使う
        hall.append(heard_chars([w for w in ([x for x in s.get("words", []) if s.get("compression_ratio", 0) < 3 or env[int(x["start"] * 100):int(x["end"] * 100) + 1].max(initial=0) > loud * .1] for s in r["segments"]) if w], ja))
    given = len(lines); lines = max((find_repeats(lines, h) for h in hall), key=len)
    say("4/4 歌詞を歌に合わせています…")
    W, prob, heard = place(lines, hyps, ctc_probs([voc, voc + 0.35 * mix, mix], ja), env, on, ja); out = finish(lines, W, prob, heard, env, dur)
    cov = np.zeros(len(env), bool); un = []; i = 0
    for w in (w for l in out for w in l["words"]): cov[max(0, int(w["t"] * 100) - 30):int(w["e"] * 100) + 30] = True
    v = (smooth(env, 31) > loud * .2) & ~cov
    while i < len(v):
        j = i
        while j < len(v) and (v[j] or v[j:j + 40].any()): j += 1
        if v[i:j].sum() >= 120: un.append([round(i / 100, 1), round(j / 100, 1)])
        i = j + 1
    rms = np.sqrt(np.convolve(mix ** 2, np.ones(SR) / SR, "same")[::SR // 10]); rms = rms / (np.percentile(rms, 98) + 1e-9)
    json.dump({"song": os.path.abspath(a.song), "dur": round(dur, 3), "lang": lang, "bpm": bpm, "feel": fe, "beats": bt, "downbeat": db, "level": [round(float(min(1, v)), 3) for v in rms], "onsets": [[round(t, 3), round(float(v), 2)] for t, v in on], "unsung": un, "lines": out},
              open(os.path.join(a.out, "timing.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    wk = [f'{l["words"][0]["t"]:.1f} 秒「{l["text"]}」' + "".join(f'({w["text"]} {w["t"]:.1f} 秒。{w["doubt"]:.1f} 秒ちがうかも)' for w in l["words"] if "doubt" in w) + "".join(f'({w["text"]} {w["t"]:.1f} 秒。声が聞こえません)' for w in l["words"] if "mute" in w) for l in out if l["weak"] and not l["guess"]]
    if wk: say("時刻に自信がない行(歌とずれていないか見てください):" + " / ".join(wk))
    g = [l["text"] for l in out if l["guess"]]
    allw = [w for l in out for w in l["words"]]
    if un: say("歌声があるのに歌詞が当たっていない所(歌詞にない言葉か、見つけられなかった繰り返し。画面には何も出ません):" + " / ".join(f"{a}〜{b} 秒" for a, b in un))
    r = [l["text"] for l in out if l.get("repeat")]
    if r: say(f"歌詞に書かれていない繰り返しを {len(r)} 行見つけたので足しました:" + " / ".join(r))
    say(f"できました:{len(out)} 行・{len(allw)} 語、{bpm} BPM。聞き取れず前後から補った行 {len(g)}" + ("".join("\n   " + x for x in g)))

if __name__ == "__main__": main()
