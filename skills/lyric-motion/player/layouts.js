// 文字の配置。どの配置も「時刻 t の文字の並び」を返すだけ。動きは engine.js が付ける
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, p) => a + (b - a) * p
const E = { out: p => 1 - (1 - clamp(p, 0, 1)) ** 4, in: p => clamp(p, 0, 1) ** 3, io: p => (p = clamp(p, 0, 1), p < .5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2), back: p => (p = clamp(p, 0, 1) - 1, 1 + 2.6 * p ** 3 + 1.6 * p * p), lin: p => clamp(p, 0, 1) }
const rnd = (...k) => { let h = 2166136261; for (const c of k.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296 }
const JA = /[ぁ-ゖァ-ヺ一-鿿々〆ー]/, SMALL = /[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/, LIGHT = /^(代|事|時|方|様|為|中|上|下|前|後|今|何|誰|私|僕|君|来|行|見|言|思|出|入|居|有|無|少|一|二|三|手)(?![一-鿿])/, NOHEAD = /[んぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮー、。,.!?!?)」』]/, KANJI = /[一-鿿々]/
const MC = document.createElement('canvas').getContext('2d'), mcache = new Map()
function met(ch, font) { // 100px のときの字の寸法
  const k = font + ch; let m = mcache.get(k); if (m) return m
  MC.font = `100px "${font}"`; const q = MC.measureText(ch)
  m = { w: q.width, l: -q.actualBoundingBoxLeft, r: q.actualBoundingBoxRight, u: q.actualBoundingBoxAscent, d: q.actualBoundingBoxDescent }; mcache.set(k, m); return m
}
const chars = s => [...s]
function runMet(text, font, tr = 0) { // 1 行の寸法(インクの端まで)
  let x = 0, l = 1e9, r = -1e9, u = -1e9, d = -1e9; const pos = []
  for (const ch of chars(text)) { const m = met(ch, font); pos.push({ ch, x: x + m.w / 2, w: m.w }); if (ch.trim()) { l = Math.min(l, x + m.l); r = Math.max(r, x + m.r); u = Math.max(u, m.u); d = Math.max(d, m.d) } x += m.w + tr }
  if (JA.test(text)) { u = Math.max(u, 78); d = Math.max(d, 4) }
  return { pos, l, r, u, d, w: r - l, h: u + d }
}
// 縦横の伸ばしの上限。画数の多い漢字がある語は、つぶれないようにほとんど伸ばさない
const LIM = (s, big) => KANJI.test(s) ? (big ? [.76, 1.22] : [.8, 1.18]) : JA.test(s) ? (big ? [.5, 1.5] : [.64, 1.42]) : big ? [.4, 1.6] : [.5, 1.45], BIG = s => LIM(s, 1)
// 1 行を箱いっぱいに広げる(縦横の伸ばしすぎは lim で止める)
function fit(text, font, b, o = {}) {
  const tr = o.tr ?? (JA.test(text) ? -4 : 0), m = runMet(text, font, tr), lim = (o.lim ?? LIM(text)).map(v => /Maru|Potta|Mochiy|Shippori/.test(font) ? Math.min(1.3, Math.max(.76, v)) : v)   // 丸い字・筆の字・明朝は、伸ばすと線の太さが崩れる
  let sx = b.w / m.w, sy = b.h / m.h; if (sx / sy > lim[1]) sx = sy * lim[1]; if (sx / sy < lim[0]) sy = sx / lim[0]
  if (o.max && sy > o.max) { sx *= o.max / sy; sy = o.max }
  const w = m.w * sx, h = m.h * sy, x0 = b.x + (b.w - w) * (o.ax ?? .5), y0 = b.y + (b.h - h) * (o.ay ?? .5)
  return Object.assign(m.pos.map((p, i) => ({ ch: p.ch, c: i, x: x0 + (p.x - m.l) * sx, y: y0 + h / 2, sx, sy, r: 0, hw: p.w / 2, oy: (m.u - m.d) / 2, font })), { box: { x: x0, y: y0, w, h } })
}
// 1 語を箱いっぱいに広げる。語の途中では折らず、横 1 行と縦 1 列のうち大きく出せる方にする。題名だけは語の切れ目(parts)で折る
function fitRows(text, font, b, o = {}) {
  const cs = chars(text), n = cs.length, ja = JA.test(text); let rows = [text]
  if (o.parts?.length > 1) { let best = 1e9; const P = o.parts, go = (k, r) => { if (k === P.length) { const m = r.map(x => runMet(x, font, -4)), mx = Math.max(...m.map(v => v.w)), sz = Math.min(b.w / mx, b.h * .92 / r.length / m[0].h), sc = -Math.log(sz) + m.reduce((a, v) => a + Math.log(mx / v.w), 0) * .12; if (sc < best) { best = sc; rows = r } return } for (let e = k + 1; e <= P.length && r.length < 4; e++) go(e, [...r, P.slice(k, e).join(ja ? '' : ' ')]) }; go(0, []) }
  else if (ja && n > 1 && b.h > b.w * .8) { const it = fit(text, font, b, o), cell = Math.min(b.h / n, b.w); const wide = clamp(b.w * .92 / cell, 1, KANJI.test(text) ? 1.12 : 1.35); if (cell * wide * cell * n > it.box.w * it.box.h * .9) { return column(text, font, b.x + b.w / 2, b.y + (b.h - cell * n) / 2, cell).map(i => i.r ? { ...i, sy: i.sy * wide } : { ...i, sx: i.sx * wide }) } }
  const gap = b.h * .03, h = (b.h - gap * (rows.length - 1)) / rows.length; let c = 0; const out = [], u = Math.max(...rows.map(x => fit(x, font, { x: 0, y: 0, w: b.w, h }, o).box.h)), y0 = b.y + (b.h - u * rows.length - gap * (rows.length - 1)) / 2
  rows.forEach((x, i) => { for (const it of fit(x, font, { x: b.x, y: y0 + i * (u + gap), w: b.w, h: u }, o)) out.push({ ...it, c: c++ }) }); return out
}
// 縦書き 1 列。(x,y) は列の中心の上端
function column(text, font, x, y, fs, tr = 0) {
  const s = fs / 100; return chars(text).map((ch, i) => {
    const turn = /[ー〜…「」()()\-—A-Za-z]/.test(ch), sm = SMALL.test(ch), pu = /[、。]/.test(ch), m = met(ch, font)
    return { ch, c: i, x: x + (sm ? fs * .1 : pu ? fs * .55 : 0), y: y + (i + .5) * fs * (1 + tr) - (sm ? fs * .08 : pu ? fs * .55 : 0), sx: s, sy: s, r: turn ? Math.PI / 2 : 0, hw: m.w / 2, oy: turn ? 34 : 38, font }
  })
}
// 語が出そろったあとは、拍 2 つごとに目立たせる段を移す
const idleN = (t, a) => { const b = D.beats, i = beatI(t), j = beatI(a); return Math.floor((i - j) / 2) }, idleHot = (t, a, k) => ((k - idleN(t, a)) % (k + 1) + k + 1) % (k + 1), idleT = (t, a) => { const n = idleN(t, a); return n ? D.beats[beatI(a) + n * 2] : -9 }
const cur = (c, t) => { let k = 0; c.words.forEach((w, i) => { if (t >= w.t - .05) k = i }); return k }
const safe = (W, H) => W > H ? { x: W * .06, y: H * .09, w: W * .88, h: H * .82 } : { x: W * .07, y: H * .1, w: W * .86, h: H * .74 }
// 語の間。日本語は、歌詞に空白がある所だけあける
const sepOf = (words, i) => !JA.test(words[i].text) ? ' ' : words[i].gap ? '\u2005' : '', joinOf = (words, r) => { let tx = ''; const own = []; r.forEach((wi, j) => { const g = j ? sepOf(words, wi) : ''; if (g) { tx += g; own.push(null) } chars(words[wi].text).forEach((ch, c) => { tx += ch; own.push([wi, c]) }) }); return { tx, own } }
const lenOf = w => JA.test(w.text) ? chars(w.text).length : chars(w.text).length * .42 + .25
// 1 行の文を、語の切れ目だけで折る。行の長さをそろえ、1 語だけ次の行に落とさない
function wrap(words, maxChars) {
  const n = words.length, w = words.map(lenOf); let k = 1, x = 0; for (const v of w) { if (x && x + v > maxChars) { k++; x = 0 } x += v } const memo = new Map()
  const go = (i, r) => { if (i === n) return r ? { c: 1e6, L: [] } : { c: 0, L: [] }; if (!r) return { c: 1e9, L: [] }; const q = i * 99 + r; if (memo.has(q)) return memo.get(q); let best = { c: 1e9, L: [] }, sum = 0; for (let j = i; j < n; j++) { sum += w[j]; const z = go(j + 1, r - 1), c = (sum > maxChars && j > i ? 8 + (sum - maxChars) ** 2 * 12 : 0) + (sum - maxChars * .8) ** 2 + (j + 1 < n && JA.test(words[j + 1].text) && !words[j + 1].gap && words.some(w => w.gap) ? 9 : 0) + z.c; if (c < best.c) best = { c, L: [Array.from({ length: j - i + 1 }, (_, t) => i + t), ...z.L] } } memo.set(q, best); return best }; return [k - 1, k, k + 1].filter(q => q > 0 && q <= n).map(q => ({ ...go(0, q), q })).sort((a, b) => a.c + a.q * 3 - b.c - b.q * 3)[0].L
}
// 折った行を同じ字の大きさで並べる
function lineUp(words, rows, font, fs, x, y, lh, ax = 0, tr = 0) {
  const s = fs / 100, out = []; rows.forEach((r, k) => {
    const { tx, own } = joinOf(words, r)
    const m = runMet(tx, font, tr), x0 = x - m.w * s * ax
    m.pos.forEach((p, i) => { if (own[i]) out.push({ ch: p.ch, w: own[i][0], c: own[i][1], x: x0 + (p.x - m.l) * s, y: y + k * lh, sx: s, sy: s, r: 0, hw: p.w / 2, oy: 36, font }) })
  }); return out
}
const widest = (words, rows, font, tr = 0) => Math.max(...rows.map(r => runMet(joinOf(words, r).tx, font, tr).w))

// 主役が来るまでは先の語を大きく見せ、主役が来たら縮んで決まった場所へ寄る
function bigFirst(P, t, at, W, H) {
  if (!P.length || t > at + .3) return; const r = i => i.sx * 52, u0 = Math.min(...P.map(i => i.x - r(i))), u1 = Math.max(...P.map(i => i.x + r(i))), u = Math.min(...P.map(i => i.y - r(i))), d = Math.max(...P.map(i => i.y + r(i))), K = Math.max(1, Math.min(W * .84 / (u1 - u0), H * .66 / (d - u), 3.4)), e = E.out((t - at + .26) / .2), z = mix(K, 1, e), cy = H * (W > H ? .5 : .45)
  for (const i of P) { i.x = mix(W / 2 + (i.x - (u0 + u1) / 2) * K, i.x, e); i.y = mix(cy + (i.y - (u + d) / 2) * K, i.y, e); i.sx *= z; i.sy *= z }
}

// 字を同じ大きさのます目に 1 字ずつ置く(回しても隣に当たらない)
function cells(text, font, b) {
  const cs = chars(text), n = cs.length, v = b.h > b.w * 1.05 && n > 2, two = !v && n > 6 && b.h > b.w * .7, q = two ? Math.ceil(n / 2) : n, z = v ? Math.min(b.h / n, b.w) : Math.min(b.w / q, b.h / (two ? 2 : 1)), s = z / 100 / 1.24
  return cs.map((ch, i) => { const r = two && i >= q ? 1 : 0, k = two ? (r ? i - q : i) : i, m = two && r ? n - q : q; return { ch, c: i, x: v ? b.x + b.w / 2 : b.x + b.w / 2 + (k - (m - 1) / 2) * z, y: v ? b.y + b.h / 2 + (i - (n - 1) / 2) * z : b.y + b.h / 2 + (two ? (r - .5) * z : 0), sx: s, sy: s, r: 0, hw: met(ch, font).w / 2, oy: 38, font } })
}

const LAYOUT = {
  // 特大の 1 語。語が変わるたびに入れ替わり、色も入れ替わる
  slam(c, t, W, H, F) { const k = cur(c, t), b = safe(W, H); return { items: fitRows(c.words[k].text, F(c.words[k].text), b, { lim: BIG(c.words[k].text) }).map(i => ({ ...i, w: k })), only: k } },
  // 特大の 1 語が斜めに割れる
  split(c, t, W, H, F) { const k = cur(c, t), s = safe(W, H), q = W > H ? { x: s.x + W * .03, y: s.y + H * .07, w: s.w - W * .06, h: s.h - H * .14 } : { x: s.x + W * .075, y: s.y + H * .08, w: s.w - W * .15, h: s.h - H * .16 }; return { items: fitRows(c.words[k].text, F(c.words[k].text), q, { lim: BIG(c.words[k].text) }).map(i => ({ ...i, w: k })), only: k, split: c.words[k].t } },
  // 語が来るたびに、大きさを変えて積み重なる
  stack(c, t, W, H, F) {
    const b = safe(W, H), gap = H * .018, G = []; for (const r of wrap(c.words, W > H ? 5 : 3.4)) JA.test(c.words[r[0]].text) ? G.push(...r.map(i => [i])) : G.push(r)
    const R = G.map(r => { const tx = r.map(i => c.words[i].text), own = []; r.forEach((i, j) => { if (j) own.push(null); chars(c.words[i].text).forEach((_, z) => own.push([i, z])) }); const s = tx.join(JA.test(tx[0]) ? '' : ' '), m = runMet(s, F(s), -4), ja = JA.test(s); return { s, own: ja ? own.filter(Boolean) : own, t: c.words[r[0]].t, hi: b.w / m.w * m.h / LIM(s)[0] } })
    let k = 0; R.forEach((r, i) => { if (t >= r.t - .2) k = i })
    const plan = q => { const wt = R.map((_, i) => i > q ? 0 : i === q ? (W > H ? 1.9 : 1.6) : 1 - .12 * ((q - i) % 2)), s = wt.reduce((a, v) => a + v, 0), g = gap * q, hs = wt.map((v, i) => i > q ? 0 : Math.min(v / s * (b.h - g), R[i].hi)), tot = hs.reduce((a, v) => a + v, 0) + g; let y = b.y + (b.h - tot) / 2; return hs.map((h, i) => { const r = { y, h }; if (i <= q) y += h + gap; return r }) }
    const A = plan(Math.max(0, k - 1)), B = plan(k), p = k ? E.out((t - R[k].t + .2) / .2) : 1, out = [], rows = [], last = c.words.at(-1).t + .4, hs = t > last && k ? idleHot(t, last, k) : k
    for (let i = 0; i <= k; i++) {
      const a = i === k && k ? B[i] : A[i], y = mix(a.y, B[i].y, p), h = Math.max(4, mix(a.h, B[i].h, p)); fit(R[i].s, F(R[i].s), { x: b.x, y, w: b.w, h }, { ax: i % 2 }).forEach((q, z) => R[i].own[z] && out.push({ ...q, w: R[i].own[z][0], c: R[i].own[z][1], hot: i === hs && k > 0 }))
      if (i === hs && k) rows.push({ y, h, i, t: hs === k && t <= last ? R[i].t : idleT(t, last) })
    } return { items: out, rows }
  },
  // 縦書き。右から左へ、語ごとに列を変える
  tate(c, t, W, H, F, fT) {
    if (c.words.some(w => !JA.test(w.text))) return LAYOUT.yohaku(c, t, W, H, F, fT) // 英語は縦に並べると読めない
    const f = c.heavy ? F('あ') : fT, L = W > H, ws = c.words, cap = Math.max(4, ...ws.map(w => chars(w.text).length), L ? 6 : 8), cols = c.heavy && ws.length < 5 ? ws.map((_, i) => [i]) : wrap(ws, cap)
    const len = Math.max(...cols.map(r => r.reduce((a, i) => a + chars(ws[i].text).length, 0) + r.filter((i, j) => j && ws[i].gap).length * .3)), tr = c.heavy ? .02 : .06, step = c.heavy ? 1.2 : 1.6
    const fs = Math.min(H * (L ? .78 : .62) / (len * (1 + tr) + (cols.length - 1) * (c.heavy ? .3 : .7)), W * (L ? .62 : .74) / (cols.length * step), H * (c.heavy ? .3 : L ? .15 : .09)), span = (cols.length - 1) * fs * step
    const hx = c.heavy ? .5 : c.pos ?? [.72, .32, .6][Math.floor(rnd(c.id, 'x') * 3)], x0 = clamp(W * hx + span / 2, fs * .5 + W * .07 + span, W * .93 - fs * .5), tall = fs * (1 + tr) * len + (cols.length - 1) * fs * (c.heavy ? .3 : .7), y0 = (H - tall) / 2, out = []
    cols.forEach((r, k) => { let y = y0 + k * fs * (c.heavy ? .3 : .7); r.forEach((i, j) => { if (j && ws[i].gap) y += fs * .3; const col = column(ws[i].text, f, x0 - k * fs * step, y, fs, tr); out.push(...col.map(q => ({ ...q, w: i }))); y += col.length * fs * (1 + tr) }) })
    return { items: out, soft: !c.heavy }
  },
  // 広い余白に小さく 1 行
  yohaku(c, t, W, H, F, fT) {
    const L = W > H, rows = wrap(c.words, L ? 14 : 7.5), tr = 8, w = widest(c.words, rows, fT, tr), fs = Math.min(W * (L ? .72 : .8) / w * 100, H * (L ? .125 : .068)), lh = fs * 1.6, k = c.pos ?? Math.floor(rnd(c.id, 'p') * 3)
    const y = H * (L ? [.7, .36, .56] : [.62, .36, .5])[k % 3] - (rows.length - 1) * lh / 2, right = k % 3 === 1, x = right ? W * (L ? .9 : .9) : W * (L ? .1 : .1)
    return { items: lineUp(c.words, rows, fT, fs, x, y, lh, right ? 1 : 0, tr), soft: true }
  },
  // 反復。まん中の 1 行だけが塗りで、上下は輪郭の繰り返しが流れる
  hanpuku(c, t, W, H, F) {
    const k = cur(c, t), w = c.words[k], b = safe(W, H), f = F(w.text), L = W > H, q = L ? 2 : 4, mh = H * (L ? .48 : .26), rh = (H - mh) / 2 / q, main = fit(w.text, f, { x: b.x, y: H / 2 - mh * .42, w: b.w, h: mh * .84 }, { lim: BIG(w.text) }), out = [], sy = rh * .74 / runMet(w.text, f, -4).h
    for (let r = 0; r < q * 2; r++) { const rm = runMet(w.text, f, -4), pw = (rm.w + 40) * sy, off = ((t - c.a) * W * .16 * (r % 2 ? 1 : -1)) % pw, y = rh * (r + .5) + (r < q ? 0 : mh); for (let x = -pw * 2 + off; x < W + pw; x += pw) rm.pos.forEach((p, i) => out.push({ ch: p.ch, w: k, c: i, x: x + p.x * sy, y, sx: sy, sy, r: 0, hw: p.w / 2, oy: 37, font: f, deco: true, line: true })) }
    return { items: [...out, ...main.map(q => ({ ...q, w: k }))], only: k }
  },
  // 斜めの帯に乗せる
  naname(c, t, W, H, F) {
    const L = W > H, rows = wrap(c.words, L ? 7 : 4.6), n = rows.length, ang = (c.tilt ?? (rnd(c.id, 'r') < .5 ? -1 : 1) * (L ? 7 : 9)) * Math.PI / 180, bw = W * (L ? .8 : .8), bh = Math.min(H * (L ? .7 : .6) / n, H * (L ? .36 : .2)), gap = bh * .12, out = [], bands = []
    const C = Math.cos(ang), S = Math.sin(ang), put = (x, y) => [W / 2 + x * C - y * S, H * (L ? .5 : .48) + x * S + y * C]
    rows.forEach((r, k) => {
      const y = (k - (n - 1) / 2) * bh, { tx: full, own } = joinOf(c.words, r), f = F(full), its = fit(full, f, { x: -bw / 2, y: y - bh / 2 + gap * 1.6, w: bw, h: bh - gap * 3.2 }, { ax: n > 1 ? k % 2 : .5 })
      its.forEach((it, z) => { if (!own[z]) return; const [x, yy] = put(it.x, it.y); out.push({ ...it, x, y: yy, r: ang, w: own[z][0], c: own[z][1], band: k }) }); bands.push({ y, h: bh - gap, t: c.words[r[0]].t, ang, k, x0: its.box.x, w: its.box.w })
    }); return { items: out, bands, cy: H * (L ? .5 : .48) }
  },
  // 漢字は大きく、かなは小さく。行ごとに幅いっぱい
  chirashi(c, t, W, H, F) {
    const L = W > H, b = safe(W, H), rows = wrap(c.words, L ? 7 : 4.6), hs = [], out = []; let tot = 0
    const g = rows.map((r, k) => { let x = 0; const a = []; r.forEach((i, j) => { if (j && sepOf(c.words, i)) x += JA.test(c.words[i].text) ? 34 : 26; const cs = chars(c.words[i].text); cs.forEach((ch, z) => { const s = !JA.test(ch) ? 1 : KANJI.test(ch) ? 1.42 : (z === 0 && !cs.some(q => KANJI.test(q)) ? 1.2 : .92 + .12 * ((z + k) % 2)), f = F(c.words[i].text), m = met(ch, f), tight = JA.test(ch) && !KANJI.test(ch), aw = tight ? Math.min(m.w, m.r - m.l + 13) : m.w; a.push({ ch, w: i, c: z, s, x: x + (tight ? m.w / 2 - m.l + 6 : m.w / 2) * s, hw: m.w / 2, font: f }); x += aw * s * (tight ? 1 : .97) }) }); return { a, w: x } })
    g.forEach(q => { q.s = Math.min(b.w / q.w, H * (L ? .4 : .17) / 135); hs.push(q.s * 142); tot += q.s * 142 }); const z = Math.min(1, b.h / tot); let y = b.y + (b.h - tot * z) / 2
    g.forEach((q, k) => { const s = q.s * z, x0 = b.x + (b.w - q.w * s) * (k % 2); for (const p of q.a) out.push({ ch: p.ch, w: p.w, c: p.c, x: x0 + p.x * s, y: y + hs[k] * z - (p.s * 88 / 2 + 8) * s, sx: p.s * s, sy: p.s * s, r: 0, hw: p.hw, oy: 38, font: p.font }); y += hs[k] * z }); return { items: out }
  },
  // 円。まわりを歌詞の行が回り、まん中に今の語
  wa(c, t, W, H, F) {
    const k = cur(c, t), w = c.words[k], M = Math.min(W, H), R = M * .41, f = F(w.text), cx = W / 2, cy = H * (W > H ? .5 : .47), a = R * 1.5, out = cells(w.text, f, { x: cx - a / 2, y: cy - a / 2, w: a, h: a }).map(i => ({ ...i, w: k, r: spin(t, i.c) }))
    const tx = chars(c.words.map(x => x.text).join('・') + '・'), fs = M * .08, Q = M * .439, m = Math.max(1, Math.round(2 * Math.PI * Q / (fs * 1.06) / tx.length)), n = tx.length * m
    for (let i = 0; i < n; i++) { const g = i / n * Math.PI * 2 - Math.PI / 2 + (t - c.a) * .9 + E.out((t - c.a) / .6) * 1.6; out.push({ ch: tx[i % tx.length], w: k, c: i, x: cx + Math.cos(g) * Q, y: cy + Math.sin(g) * Q, sx: fs / 100, sy: fs / 100, r: g + Math.PI / 2, hw: met(tx[i % tx.length], f).w / 2, oy: 37, font: f, deco: true, ring: true }) }
    return { items: out, only: k, disc: { x: cx, y: cy, r: M * .488 } }
  },
  // 漢字を画面いっぱいに。かなは小さく、そばに縦に添える
  kanji(c, t, W, H, F) {
    const L = W > H, ws = c.words, out = [], slots = []; let pre = []
    ws.forEach((w, i) => { const cs = chars(w.text), a = LIGHT.test(w.text) ? -1 : cs.findIndex(x => KANJI.test(x)); if (a < 0 || slots.length > 1) { (slots.length && (slots.length > 1 || !ws.slice(i).some(x => KANJI.test(x.text) && !LIGHT.test(x.text))) ? slots.at(-1).tail : pre).push(...cs.map((ch, z) => ({ ch, w: i, c: z }))); return } let e = a; while (e < cs.length && KANJI.test(cs[e]) && e - a < 2) e++; slots.push({ pre: [...pre, ...cs.slice(0, a).map((ch, z) => ({ ch, w: i, c: z }))], big: cs.slice(a, e).map((ch, z) => ({ ch, w: i, c: a + z })), tail: cs.slice(e).map((ch, z) => ({ ch, w: i, c: e + z })) }); pre = [] })
    if (!slots.length) return LAYOUT.chirashi(c, t, W, H, F); const n = slots.length, bw = W * (L ? .88 : .8) / (L ? n : 1), bh = H * (L ? .88 : .74) / (L ? 1 : n)
    slots.forEach((s, k) => {
      const x = L ? W * .06 + bw * k : W * .1, y = L ? H * .06 : H * .1 + bh * k, f = F('漢'), r = s.big.length, tl = s.tail.length, sm = Math.min(bh * .15, bw * .13), up = s.pre.length ? sm * 1.15 : 0, big = Math.min((bh - up) * .98, (bw - (tl ? sm * 1.25 : 0)) / r * .98), ks = Math.min(sm, tl ? big / tl * .98 : sm), w = big * r + (tl ? ks * 1.15 : 0), x0 = x + (bw - w) / 2, y0 = y + up + (bh - up - big) / 2
      const put = (p, cx, cy, z) => { const m = met(p.ch, f); out.push({ ...p, x: cx, y: cy, sx: z / 100, sy: z / 100, r: 0, hw: m.w / 2, oy: 38, font: f }) }, ps = Math.min(sm, w / Math.max(1, s.pre.length))
      const g = s.big.map(p => met(p.ch, f)), topI = y0 + big / 2 + (38 - Math.max(...g.map(m => m.u))) / 100 * big, end = x0 + big * (r - .5) + (g[r - 1].r - g[r - 1].w / 2) / 100 * big, bot = y0 + big / 2 + (38 + Math.max(...g.map(m => m.d))) / 100 * big; s.pre.forEach((p, i) => put(p, x0 + big * .5 + (g[0].l - g[0].w / 2) / 100 * big + ps * (i + .5), topI - ps * .62, ps)); s.big.forEach((p, i) => put(p, x0 + big * (i + .5), y0 + big / 2, big)); if (tl) { const col = column(s.tail.map(p => p.ch).join(''), f, Math.min(end + ks * .62, W - ks * .6), Math.min(bot, y0 + big) - ks * tl, ks); col.forEach((q, i) => out.push({ ...q, w: s.tail[i].w, c: s.tail[i].c })) }
    }); const w0 = slots[0].big[0].w; bigFirst(out.filter(i => i.w < w0), t, ws[w0].t - .12, W, H); return { items: out, soft: !!c.soft }
  },
  // 波に乗って流れる
  nami(c, t, W, H, F) {
    const L = W > H, rows = wrap(c.words, L ? 6.5 : 5), n = rows.length, f = F(c.words[0].text), w = widest(c.words, rows, f), fs = Math.min(W * .84 / w * 100, H * (L ? .8 : .56) / n / 1.3), its = lineUp(c.words, rows, f, fs, W / 2, H * (L ? .5 : .47) - (n - 1) * fs * .68, fs * 1.36, .5)
    return { items: its.map(i => { const p = i.x / W * 7 - (t - c.a) * 4.2; return { ...i, y: i.y + Math.sin(p) * fs * .13, r: Math.cos(p) * .1 } }) }
  },
  // 主役の 1 語を画面の半分以上に。ほかの語は小さく添える(side で置き場所を変える)。act(意味の動き)があれば、主役の字そのものが動く
  imi(c, t, W, H, F) {
    const L = W > H, each = c.hero === -1, h = each ? cur(c, t) : c.hero ?? c.words.length - 1, w = c.words[h], f = F(w.text), q = t - w.t, M = Math.min(W, H), act = c.act, out = [], all = c.words.map((_, i) => i), pre = each ? [] : all.slice(0, h), post = each ? [] : all.slice(h + 1), fs = H * (L ? .13 : .056), sub = ids => ids.map(i => c.words[i])
    const side = (ids, y, ax, up) => { const W0 = sub(ids), rows = wrap(W0, L ? 10 : 6.5), f = F(W0[0].text), z = Math.min(fs, W * .84 / widest(W0, rows, f) * 100), lh = z * 1.12; out.push(...lineUp(W0, rows, f, z, W * (ax ? .93 : .07), up ? y - (rows.length - 1) * lh : y, lh, ax).map(i => ({ ...i, w: ids[i.w] }))); return rows.length * lh }
    const top = H * (L ? .15 : .15), bot = H * (L ? .86 : .8), sd = post.length && c.side === 'br' ? 'tr' : c.side === 'lv' && !(L && sub(pre).every(w => JA.test(w.text)) && sub(pre).every(w => chars(w.text).length < 8) && pre.length < 3) ? 'tl' : c.side || 'tl'; let y0 = H * (L ? .08 : .12), y1 = H * (L ? .92 : .82), x0 = W * .07
    if (pre.length) { if (sd === 'br') y1 = bot + fs / 2 - side(pre, bot, 1, 1) - H * .03; else if (sd === 'lv') { const m = Math.max(...sub(pre).map(w => chars(w.text).length)), z = Math.min(H * .13, H * .8 / m); pre.forEach((i, k) => out.push(...column(c.words[i].text, F(c.words[i].text), W * .07 + z * (.5 + (pre.length - 1 - k) * 1.2), H * .1 + k * z * .5, z).map(q => ({ ...q, w: i })))); x0 += z * (pre.length * 1.2 + .25) } else y0 = top - fs / 2 + side(pre, top, sd === 'tr' ? 1 : 0) + H * .03 }
    if (post.length) y1 = bot + fs / 2 - side(post, bot, 1, 1) - H * .03
    if (pre.length) bigFirst(out.filter(i => i.w < h), t, w.t, W, H)
    let b = { x: x0, y: y0, w: W * .93 - x0, h: y1 - y0 }; const inset = (x, y) => ({ x: b.x + b.w * x, y: b.y + b.h * y, w: b.w * (1 - 2 * x), h: b.h * (1 - 2 * y) }), n = chars(w.text).length, put = a => out.push(...a.map(i => ({ ...i, w: h, hero: true })))
    if (act === 'tobu') { // 小さい字から大きい字へ、右上へ駆け上がる。最後は残像を引いて画面の外へ突き抜ける
      const ex = Math.min(.5, c.b - w.t - .75), e0 = c.b - ex, wt = i => .72 + .6 * i / Math.max(1, n - 1), tot = chars(w.text).reduce((a, _, i) => a + wt(i), 0), z = Math.min(b.w / tot * (L ? 1.02 : 1.05), b.h / wt(n - 1) * .8), W1 = tot * z, by = Math.min(b.h, L ? b.h : z * 3.4), k = ex > .2 ? E.in((t - e0) / (ex * .9)) : 0; let x = b.x + (b.w - W1) / 2
      const it = chars(w.text).map((ch, i) => { const s = wt(i) * z, v = i / Math.max(1, n - 1), m = met(ch, f), r = { ch, c: i, x: x + s / 2, y: b.y + (b.h + by) / 2 - wt(0) * z / 2 - (by - wt(0) * z / 2 - wt(n - 1) * z / 2) * v + Math.sin(t * 5 + i) * M * .003, sx: s / 100, sy: s / 100, r: -.1, hw: m.w / 2, oy: 38, font: f }; x += s; return r })
      const fly = (i, k) => ({ ...i, x: i.x + k * W * 1.25, y: i.y - k * H * 1.05, sx: i.sx * (1 + k * .8), sy: i.sy * (1 + k * .8), r: -.1 - k * .25, leave: k > 0 }); if (k > 0) for (let g = 4; g > 0; g--) out.push(...it.map(i => ({ ...fly(i, Math.max(0, k - g * .045)), w: h, deco: true, trail: .5 - g * .1 }))); put(it.map(i => fly(i, k)))
    }
    else if (act === 'ochi') put(fitRows(w.text, f, inset(.02, .06), { lim: BIG(w.text) }).map(i => ({ ...i, sx: i.sx * .93, sy: i.sy * .93, r: (rnd(c.id, i.c, 'o') - .5) * .3, y: i.y + (rnd(c.id, i.c, 'p') - .5) * b.h * .05 })))
    else if (act === 'kasane') { const m = fitRows(w.text, f, { x: b.x, y: b.y, w: b.w * .94, h: b.h - M * .06 }, { lim: BIG(w.text) }); for (let k = 1; k > 0; k--) { const d = W * .4 * (1 - E.out((q + .05) / .35)) * (k % 2 ? 1 : -1); out.push(...m.map(i => ({ ...i, w: h, x: i.x + M * .042 * k + d, y: i.y + M * .042 * k, deco: true, copy: k }))) } put(m) }
    else if (act === 'hashi') { const m = fitRows(w.text, f, inset(.09, .04), { lim: BIG(w.text) }), v = Math.sin(t * 38) * M * .004; for (let k = 4; k > 0; k--) out.push(...m.map(i => ({ ...i, w: h, x: i.x - W * .036 * k * (1 + .35 * Math.sin(t * 16 + k)), sk: -.2, deco: true, trail: .62 - k * .12 }))); put(m.map(i => ({ ...i, x: i.x + W * .04, y: i.y + v, sk: -.2 }))) }
    else if (act === 'yure') put(fitRows(w.text, f, inset(.05, .07), { lim: BIG(w.text) }).map(i => ({ ...i, sx: i.sx * .92, sy: i.sy * .92, r: Math.sin(t * 9 + i.c * 1.1) * .12, y: i.y + Math.cos(t * 9 + i.c * 1.1) * M * .012 })))
    else if (act === 'doki') { const k = 1 + .15 * Math.exp(-beatAge(t) * 6), m = fitRows(w.text, f, inset(.09, .1), { lim: BIG(w.text) }), cx = b.x + b.w / 2, cy = b.y + b.h / 2; put(m.map(i => ({ ...i, x: cx + (i.x - cx) * k, y: cy + (i.y - cy) * k, sx: i.sx * k, sy: i.sy * k }))) }
    else if (act === 'mawaru') put(cells(w.text, f, b).map(i => ({ ...i, r: spin(t, i.c, n) })))
    else if (act === 'tomare') { const k = q > .3 ? 0 : -.3 * Math.exp(-Math.max(0, q) * 11) * Math.cos(q * 34); put(fitRows(w.text, f, inset(.03, .03), { lim: BIG(w.text) }).map(i => ({ ...i, sk: k }))) }
    else if (act === 'dekai') put(fitRows(w.text, f, b, { lim: BIG(w.text) }).map(i => ({ ...i, zx: b.x + b.w / 2, zy: b.y + b.h / 2 }))) // 画面からはみ出す大きさから引いて、読める所で止まる
    else put(fitRows(w.text, f, b, { lim: BIG(w.text) }))
    return { items: out, only: each ? h : undefined }
  }
}
// 拍 2 つごとに、字が順番に 1 回転する
const spin = (t, i, n) => { const j = beatI(t), a = beatAge(t) + (((j % 2) + 2) % 2) * (60 / D.bpm); return Math.PI * 2 * E.io((a - i * .05) / .42) }
