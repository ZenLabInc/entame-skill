// 時刻 t を渡すと、いつも同じ絵になる描画。seekFrame(i) で i コマ目を描く
let D, WD, W, H, cv, X, acc, AX, BT, noise, FPS = 30
const TAU = Math.PI * 2, idx = a => t => { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; a[m] <= t ? l = m + 1 : h = m } return l - 1 }
const fontOf = c => s => c.font || (JA.test(s) ? WD.big : WD.latin), beatI = t => idx(D.beats)(t), beatAge = t => { const i = beatI(t); return i < 0 ? 9 : t - D.beats[i] }
const barAge = t => { let i = beatI(t); if (i < 0) return 9; i -= ((i - D.downbeat) % 4 + 4) % 4; return i < 0 ? 9 : t - D.beats[i] }
const levelAt = t => { const k = t * 10, i = Math.floor(k); return mix(D.level[i] ?? 0, D.level[i + 1] ?? 0, k - i) }
function palOf(c, k) {
  let p = Array.isArray(c.pal) ? c.pal : (c.energy < .4 ? WD.quiet : WD.pals)[(c.pal || 0) % (c.energy < .4 ? WD.quiet : WD.pals).length]
  if (k !== undefined && k % 2 && c.flip !== false) p = [p[1], p[0], p[2] === p[0] ? p[1] : p[2], p[3] === p[1] ? p[0] : p[3]]; return p
}
const lumi = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
const con = (a, b) => { const [x, y] = [lumi(a), lumi(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }, readable = (bg, ...cs) => cs.find(c => con(bg, c) >= 3) || cs.sort((a, b) => con(bg, b) - con(bg, a))[0]
const blend = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('')
const rect = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h) }
const circ = (c, x, y, r, f, s) => { if (r <= 0) return; c.beginPath(); c.arc(x, y, r, 0, TAU); if (s) { c.strokeStyle = f; c.lineWidth = s; c.stroke() } else { c.fillStyle = f; c.fill() } }
function star(c, x, y, r, rot, f, n = 5, k = .5) { if (r <= 0) return; c.beginPath(); for (let i = 0; i < n * 2; i++) { const q = i % 2 ? r * k : r, a = rot + i * Math.PI / n - Math.PI / 2; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) } c.closePath(); c.lineJoin = 'round'; c.lineWidth = r * .18; c.strokeStyle = c.fillStyle = f; c.stroke(); c.fill() }

// ---- 雪・灯り(静かな世界観)。手前は大きくぼけ、奥は小さくはっきり。字には重ねない ----
function snow(g, c, t, p, box) {
  const M = Math.min(W, H); for (let i = 0; i < 64; i++) {
    const z = rnd('n', i, 'z') ** 2.2, r = M * (.0016 + .024 * z), x = ((rnd('n', i, 'x') + Math.sin(t * .35 + i) * .015 + t * .012 * z) % 1.1 - .05) * W, y = ((rnd('n', i, 'y') + t * (.02 + .11 * z)) % 1.12 - .06) * H; if (box && x + r * 2 > box[0] && x - r * 2 < box[2] && y + r * 2 > box[1] && y - r * 2 < box[3]) continue
    if (z < .25) { circ(g, x, y, r, p[3]); continue } const q = r * (1 + z), h = g.createRadialGradient(x, y, q * .25, x, y, q); h.addColorStop(0, p[3] + (z > .6 ? '70' : 'a0')); h.addColorStop(1, p[3] + '00'); circ(g, x, y, q, h)
  }
}
// ---- 歌のない所の絵。拍と音量で動く図形 ----
const MA = {
  rings(g, c, t, p) { const i = beatI(t), M = Math.hypot(W, H) / 2, cols = [p[1], p[2], p[0]], b = D.beats; for (let k = 9; k >= 0; k--) { const j = i - k; if (j < 0) continue; const q = (t - b[j]) / ((b[i + 1] ?? t + .4) - b[i] || .4) / 9; circ(g, W / 2, H / 2, M * E.out(q * .55) * 1.05, cols[((j % 3) + 3) % 3]) } },
  bars(g, c, t, p) { const n = W > H ? 24 : 13, w = W / n, i = beatI(t); for (let k = 0; k < n; k++) { const v = levelAt(t - Math.abs(k - (n - 1) / 2) * .06), h = H * (.12 + 1.05 * v * (.3 + .7 * rnd(c.id, k, i >> 1)) * (.6 + .4 * Math.exp(-beatAge(t) * 4))); rect(g, k * w + w * .14, (H - h) / 2, w * .72, h, k % 5 === i % 5 ? p[2] : p[1]) } },
  burst(g, c, t, p) { // 星(または四角)のトンネル。拍ごとに 1 枚ずつ奥から来る
    const i = beatI(t), M = Math.hypot(W, H), cols = [p[1], p[2], p[0]], b = D.beats, st = WD.motif === 'star'; for (let k = 11; k >= 0; k--) { const j = i - k; if (j < 0) continue; const q = (t - b[j]) / ((b[i + 1] ?? t + .4) - b[i] || .4) / 11, r = M * (st ? 1.35 : 1) * E.in(.22 + q * .85), f = cols[((j % 3) + 3) % 3]; star(g, W / 2, H / 2, r, t * .35 + j * .06, f, st ? 5 : 4, st ? .56 : .72) } },
  zoom(g, c, t, p) { // 1 字の中から引いていくと、言葉の壁が見えてくる
    const w = c.word || D.hook, f = fontOf(c)(w), m = runMet(w, f, -4), u = clamp((t - c.a) / (c.b - c.a), 0, 1), rh = H / (W > H ? 5 : 9), sy = rh * .8 / m.h, pw = (m.w + 34) * sy, z = Math.exp(Math.log(W > H ? 15 : 22) * (1 - sm(u * 1.12))), k = Math.exp(-beatAge(t) * 8), on = ((beatI(t) % 5) + 5) % 5 - 2, c0 = m.pos[0]; g.save(); g.translate(W / 2, H / 2); g.rotate(-.5 * (1 - sm(u * 1.1))); g.scale(z * (1 + .015 * k), z * (1 + .015 * k)); g.translate(-((c0.x - c0.w * .22) - m.l) * sy, 0); const vis = Math.hypot(W, H) / 2 / z + pw
    for (let r = -8; r <= 8; r++) { if (Math.abs(r) * rh - rh > vis) continue; const hot = z < 2.2 && r === on; if (hot) rect(g, -W * 2, r * rh - rh / 2, W * 4, rh, p[1]); const x0 = r % 2 ? -pw * .5 : 0; for (let q = -6; q <= 6; q++) { const x = x0 + q * pw; if (Math.abs(x) - pw * 1.2 > vis) continue; for (const a of m.pos) glyph(g, { ch: a.ch, x: x + (a.x - m.l) * sy, y: r * rh, sx: sy, sy, r: 0, hw: a.w / 2, oy: (m.u - m.d) / 2, font: f, c: 0 }, ID, hot ? readable(p[1], p[2], p[0]) : r % 2 ? readable(p[0], p[2], p[1]) : p[1]) } } g.restore()
  },
  umi(g, c, t, p) { // 静かな曲の間。月(日)が昇り、層になった波が歌の音量でゆっくりうねる
    const M = Math.min(W, H), u = clamp((t - c.a) / (c.b - c.a), 0, 1), n = 6, lv = levelAt(t); circ(g, W * mix(.36, .62, u), H * mix(.72, .26, sm(u * 1.1)), M * .15, WD.motif === 'snow' && lumi(p[0]) > .5 ? p[3] : p[2]); for (let i = 0; i < n; i++) { const y0 = H * (.58 + i * .075), am = H * (.018 + .05 * lv) * (1 - i * .08); g.beginPath(); g.moveTo(-9, H + 9); for (let x = -9; x <= W + 24; x += 24) g.lineTo(x, y0 + Math.sin(x / W * (5 + i) + t * (.9 + i * .16) * (i % 2 ? 1 : -1) + i * 1.7) * am + Math.sin(x / W * 13 + t * 1.3 + i) * am * .3); g.lineTo(W + 24, H + 9); g.closePath(); g.fillStyle = blend(p[0], p[3], .22 + .13 * i); g.fill() }
  },
  hush(g, c, t, p) { // 歌の言葉が、語のまま 1 つずつ浮かび、ゆっくり動いて消える
    const w = D.hooks?.length ? D.hooks : [D.hook], L = W > H, nx = L ? 2 : 1, ny = L ? 3 : 5, sw = W * .86 / nx, sh = H * .8 / ny, T = 4.6; for (let i = 0; i < Math.min(nx * ny, w.length); i++) {
      const u = (t - c.a) / T + (i * .37) % 1, n = Math.floor(u), v = u % 1, x = w[i], f = fontOf(c)(x), m = runMet(x, f, 2), z = Math.min(sw * .72 / m.w, sh * (.4 + .3 * rnd(c.id, i, n)) / 100), a = Math.min(1, Math.sin(v * Math.PI) * 1.6) * clamp((c.b - t) / .5, 0, 1), cx = W * .07 + sw * (i % nx + .5) + (v - .5) * sw * .16, cy = H * .1 + sh * (Math.floor(i / nx) + .5); if (w.length > 3 && (i + n) % 3 === 2) continue
      for (const q of m.pos) glyph(g, { ch: q.ch, x: cx + (q.x - m.l - m.w / 2) * z, y: cy, sx: z, sy: z, r: 0, hw: q.w / 2, oy: 38, font: f, c: 0 }, { ...ID, a }, i % 4 === 1 ? readable(p[0], p[2], p[1]) : blend(p[0], p[1], .45 + .4 * rnd(c.id, i, 'q'))) }
  }
}
// ---- 1 字の出方。q は語が歌われてからの秒 ----
function enter(it, c, q, n) {
  const st = Math.min(.03, .16 / Math.max(1, n)) * (it.c || 0), M = Math.min(W, H), o = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, a: 1 }; let k = c.anim || 'pop'; if (it.soft) k = 'soft'
  if (c.layout === 'split' && it.w) return o
  if (it.hero && c.act === 'tomare') { o.x = (1 - clamp((q + .13) / .13, 0, 1)) * (c.words.length > 1 ? M * .07 : W * 1.2); o.a = q > -.13 ? 1 : 0; return o }
  if (it.zx !== undefined) { const k = q < -.06 ? 3 : 1 + (c.words.length > 1 ? .22 : 1.7) * (1 - E.out((q + .06) / .42)); o.a = q > -.06 ? 1 : 0; o.s = k; o.x = (it.x - it.zx) * (k - 1); o.y = (it.y - it.zy) * (k - 1); return o }
  if (it.hero && /dekai|doki|mawaru|kasane/.test(c.act || '')) { o.a = q > -.06 ? 1 : 0; return o }
  if (k === 'soft' && it.w === c.hero && c.act) { const w = c.words[it.w], p = clamp((q + .12 - it.c * .05) / clamp((c.b - (c.out || 0) - w.t) * .5, .3, 1.3), 0, 1); o.a = clamp(p * 6, 0, 1); if (c.act === 'ochi') { o.y = -((1 - p) ** 2) * M * .16; o.r = Math.sin(p * 7) * (1 - p) * .3 } else o.r = Math.sin(q * 3.4 + it.c * .6) * .13 * Math.exp(-Math.max(0, q) * .5); return o }
  if (k === 'soft' && c.re) { o.s = .95 + .05 * E.out(q / .5); return o } // 同じ語の見せ直しは、間をあけずに
  if (k === 'soft') { const z = clamp((c.b - (c.words[it.w]?.t ?? c.a)) / 1.8, .45, 1), k = q + .16 - it.c * .035 * z, p = E.out(k / (.7 * z)); o.a = clamp(k / (.3 * z), 0, 1); o.y = (1 - p) * M * .03; return o }
  const p = q + .07 - st, sh = c.words.length > 1 && c.hero !== -1 && !/slam|split|hanpuku|wa/.test(c.layout), far = sh ? .05 : 0; if (p <= 0) { o.a = 0; return o }
  if (k === 'slam') { const e = E.out(p / .2); o.s = 1 + (1 - e) * (sh ? .16 : 1.5); o.r = (1 - e) * (sh ? .03 : .12) * (it.w % 2 ? 1 : -1) }
  else if (k === 'rise') { const e = E.back(p / .3); o.y = (1 - e) * M * (far || .28); o.sy = 1 + (1 - E.out(p / .3)) * (sh ? -.6 : .9); o.sx = .6 + .4 * E.out(p / .2) }
  else if (k === 'drop') { const e = p < .12 ? (p / .12) ** 2 : 1, b = p > .12 ? Math.exp(-(p - .12) * 14) * Math.cos((p - .12) * 34) : 0; o.y = -(1 - e) * M * (far || .24); o.sy = 1 - b * .28; o.sx = 1 + b * .2; o.y += b * M * .02 }
  else if (k === 'slide') { const e = E.out(p / .26), d = it.w % 2 ? 1 : -1; o.x = (1 - e) * (sh ? M * .05 : W * .55) * d; o.sx = 1 + (1 - e) * (sh ? -.5 : .7) }
  else if (k === 'spin') { const e = E.back(p / .32); o.r = (1 - e) * -2.4; o.s = Math.max(.01, e) }
  else if (k === 'burst') { const e = E.back(p / .3), a = rnd(c.id, it.w, it.c, 'a') * TAU; o.x = (1 - e) * Math.cos(a) * M * (far || .4); o.y = (1 - e) * Math.sin(a) * M * (far || .4); o.r = (1 - e) * 1.6 * (rnd(c.id, it.c) - .5); o.s = Math.max(.01, .3 + .7 * e) }
  else { const e = E.back(p / .26); o.s = Math.max(.01, e); o.sy = 1 + Math.exp(-p * 12) * .3 * Math.sin(p * 30) }
  return o
}
const sm = p => (p = clamp(p, 0, 1), p * p * (3 - 2 * p))
const ID = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, a: 1 }
// 出そろったあとも止まって見えないよう、拍ごとに 1 語ずつ小さく跳ねる
function hop(o, c, it, t) { if (it.deco || it.hero && c.act || c.energy < .45 || t - c.words[it.w].t < .35) return o; const n = c.words.length, i = beatI(t), a = beatAge(t); if (n > 1 && ((i % n) + n) % n !== it.w) return o; const k = Math.exp(-a * 9) * Math.sin(Math.min(1, a * 14) * Math.PI / 2); return { ...o, sy: o.sy * (1 + .09 * k), sx: o.sx * (1 - .03 * k) } }
function glyph(g, it, o, fill, stroke, sw) {
  g.save(); g.translate(it.x + o.x, it.y + o.y); if (it.r + o.r) g.rotate(it.r + o.r); g.scale(it.sx * o.s * o.sx, it.sy * o.s * o.sy); if (it.sk) g.transform(1, 0, it.sk, 1, 0, 0); if (o.a < 1) g.globalAlpha *= o.a; g.font = `100px "${it.font}"`; g.lineJoin = 'round'
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw; g.strokeText(it.ch, -it.hw, it.oy) } if (fill) { g.fillStyle = fill; g.fillText(it.ch, -it.hw, it.oy) } g.restore()
}
const outP = (c, t) => c.out ? clamp((t - (c.b - c.out)) / c.out, 0, 1) : 0
function camera(c, t) {
  if (c.act === 'tomare') return { z: 1, x: 0, y: 0, r: 0 }
  const q = clamp((t - c.a) / Math.max(.4, c.b - c.a), 0, 1), e = c.energy, bp = Math.exp(-beatAge(t) * 9), br = Math.exp(-barAge(t) * 7), z = c.cam ?? (c.energy < .4 ? .035 : .045), d = rnd(c.id, 'cam') < .5 ? 1 : -1
  let sh = 0; if (c.energy > .7) for (const w of c.words) if (t >= w.t) sh = Math.exp(-(t - w.t) * 13); const M = Math.min(W, H)
  return { z: 1 - z / 2 + z * (d > 0 ? q : 1 - q) + (e > .4 ? bp * .012 * e + br * .012 * e : 0) - (e > .4 ? .012 : 0), x: (q - .5) * W * (e < .4 ? .012 : .006) * d + Math.sin(t * 91) * sh * M * .007, y: Math.cos(t * 77) * sh * M * .007, r: (q - .5) * .012 * d * (e > .4 ? 1 : 0) }
}
function layout(c, t) {
  if (c.layout === 'ma' || c.layout === 'title') return { items: [] }; const L = { ...LAYOUT[c.layout](c, t, W, H, fontOf(c), WD.thin), ...(c.soft ? { soft: true } : {}) }, I = L.items
  if (c.yoru && t > c.yoru && I.length) { // 長く残る語は、途中で寄る(もう大きければ引く)
    const r = i => i.sx * 52, [l, q, u, d] = [Math.min(...I.map(i => i.x - r(i))), Math.max(...I.map(i => i.x + r(i))), Math.min(...I.map(i => i.y - i.sy * 52)), Math.max(...I.map(i => i.y + i.sy * 52))], K = Math.min(W * .84 / (q - l), H * .72 / (d - u), 1.7), k = K > 1.14 ? K : .8, e = E.io((t - c.yoru) / .5), z = mix(1, k, e), x = (l + q) / 2, y = (u + d) / 2, X = mix(x, W / 2, e), Y = mix(y, H * (W > H ? .5 : .46), e)
    L.items = I.map(i => ({ ...i, x: X + (i.x - x) * z, y: Y + (i.y - y) * z, sx: i.sx * z, sy: i.sy * z }))
  } return L
}
const camOn = (g, m) => { g.translate(W / 2 + m.x, H / 2 + m.y); g.rotate(m.r); g.scale(m.z, m.z); g.translate(-W / 2, -H / 2) }

function drawCut(g, c, t) {
  const L = layout(c, t), k = L.only ?? 0, p = palOf(c, L.only), e = c.energy, op = outP(c, t), n = c.words.length; g.save(); rect(g, 0, 0, W, H, p[0])
  if (c.layout === 'ma') { g.save(); camOn(g, camera(c, t)); MA[c.fig] ? MA[c.fig](g, c, t, p) : drawCut(g, { ...c, layout: c.fig, flip: false, words: [{ text: c.word || D.hook, t: c.a, e: c.b }] }, t); g.restore(); if (WD.motif === 'snow' && c.fig === 'umi' && c.motif !== 'none') snow(g, c, t, p); g.restore(); return }
  if (WD.motif === 'snow' && c.motif !== 'none' && L.items.length) { let b = [1e9, 1e9, 0, 0]; for (const i of L.items) { const s = i.sx * 75; b = [Math.min(b[0], i.x - s), Math.min(b[1], i.y - s), Math.max(b[2], i.x + s), Math.max(b[3], i.y + s)] } snow(g, c, t, p, b) }
  if (c.layout === 'title') { const i = Math.floor((beatI(t) - beatI(c.a + .9)) / 2), z = t > c.a + .9 && !c.end && e >= .4 && i % 2 ? palOf(c, 1) : p; if (z !== p) rect(g, 0, 0, W, H, z[0]); title(g, c, t, z); g.restore(); return }
  if (WD.motif !== 'snow' && c.motif !== 'none' && (L.soft || e < .4) && L.items.length) { // 静かな所は、かけらが 1 つだけ静かに落ちていく
    const M = Math.min(W, H), free = [.2, .8, .3, .7, .1, .9].map(v => v * W).find(x => L.items.every(i => Math.abs(i.x - x) > i.sx * 62 + M * .12)), d = Math.max(3, c.b - c.a), u = (t - c.a) / d, x = free + Math.sin(u * 7) * M * .05, y = mix(H * .06, H * .9, u), r = M * .034; g.save(); g.translate(free === undefined ? -999 : x, y); g.rotate(u * 5 + 1); g.fillStyle = p[2]; g.beginPath(); g.moveTo(-r, -r * .5); g.lineTo(r * 1.1, -r * .2); g.lineTo(-r * .1, r); g.closePath(); g.fill(); g.restore()
  }
  camOn(g, camera(c, t))
  if (L.disc) circ(g, L.disc.x, L.disc.y, L.disc.r * E.back((t - c.a) / .35), p[2]), circ(g, L.disc.x, L.disc.y, L.disc.r * .8 * E.back((t - c.a - .05) / .35), p[0])
  if (L.bands) for (const b of L.bands) { const s = E.out((t - b.t + .1) / .22); if (s <= 0) continue; g.save(); g.translate(W / 2, L.cy); g.rotate(b.ang); const w = Math.hypot(W, H) * 1.3; rect(g, b.k % 2 ? w / 2 - w * s : -w / 2, b.y - b.h / 2, w * s, b.h, b.k % 2 ? p[2] : p[1]); g.restore() }
  const hit = L.only !== undefined ? c.words[k].t : null
  if (hit !== null && e > .55 && !L.split && t - hit < .32 && c.layout === 'slam') { const q = E.out((t - hit) / .32); circ(g, W / 2, H / 2, Math.hypot(W, H) * .55 * q, p[2], Math.max(1, Math.min(W, H) * .22 * (1 - q))) }
  const its = L.items.map(it => { const w = c.words[it.w], q = t - w.t; let o; if (it.deco) o = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, a: q > -.05 ? 1 : 0 }; else o = hop(enter({ ...it, soft: L.soft }, c, q, chars(w.text).length), c, it, t); if (op) { if (L.soft || c.end) o.a *= 1 - op; else { const z = E.in(op * 1.25 - it.c * .02); o.s *= 1 - z; o.y += z * H * .1 } } return { it, o } })
  const hotBox = L.rows && n > 1 && con(p[0], p[2]) < 3 // 差し色が背景に負けるときは、帯を敷いて白黒を逆にする
  const col = it => {
    if (it.line) return null; if (c.words[it.w].color && !it.deco) return c.words[it.w].color; if (it.ring) return readable(p[2], p[0], p[1])
    if (L.bands) return readable(it.band % 2 ? p[2] : p[1], p[0], p[2], p[1])
    if (it.hot && n > 1) return hotBox ? readable(p[1], p[2], p[0]) : p[2]; return (c.words[it.w].em || it.hero && c.act !== 'hashi') && n > 1 ? readable(p[0], p[2], p[1]) : p[1]
  }
  if (hotBox) for (const r of L.rows) { const s = E.out((t - r.t + .08) / .16); if (s > 0) rect(g, r.i % 2 ? W * 1.1 - W * 1.2 * s : -W * .1, r.y - H * .009, W * 1.2 * s, r.h + H * .018, p[1]) }
  const paint = (g, A = p[0], B = null) => { for (const { it, o } of its) { if (o.a <= 0) continue; if (it.copy) glyph(g, it, o, WD.over && con(p[0], WD.over) > 1.12 ? WD.over : p[1]); else if (it.trail) glyph(g, it, { ...o, a: it.trail }, p[2]); else if (it.line) glyph(g, it, o, null, readable(p[0], p[2], p[1]), 2.4); else if (c.act === 'kasane' && it.hero && !L.soft) { g.save(); g.globalCompositeOperation = lumi(p[0]) > .4 ? 'multiply' : 'source-over'; glyph(g, it, o, readable(p[0], p[2], p[1])); g.restore() } else glyph(g, it, o, B || col(it)) } }
  if (L.split === undefined || t < breakAt(c, k)) { paint(g); g.restore(); return }
  // 割れる:画面ごと斜めのひびで 2 つに分かれ、下半分は白黒が逆になってずれる。割れ口の字のかけらが飛ぶ
  const M = Math.min(W, H), q = t - breakAt(c, k), z = E.out(q / .2) + q * .1; const I = L.items, h0 = Math.max(1, Math.ceil(I.length / 2)), A0 = I[h0 - 1], B1 = I[h0] || A0, tall = Math.abs(B1.y - A0.y) > Math.abs(B1.x - A0.x), a = tall ? -.13 : -1.4, R = Math.hypot(W, H), dx = Math.cos(a), dy = Math.sin(a), cx = (A0.x + B1.x) / 2 - (tall ? 0 : M * .05), cy = (A0.y + B1.y) / 2, P = (u, v) => [cx + u * dx - v * dy, cy + u * dy + v * dx], N = 15, zig = Array.from({ length: N + 1 }, (_, i) => [(i / N * 2 - 1) * R * .62, (i % 2 ? 1 : -1) * M * (.008 + .018 * rnd(c.id, i, 'z'))]), B0 = p[1], I0 = readable(p[1], p[0], p[2])
  const T = Array.from({ length: 9 }, (_, i) => { const u = (i / 8 - .5) * (Math.abs(dy) > .7 ? H * .72 : W * .78), v = (i % 2 ? 1 : -1) * M * .02, r = M * (.014 + .016 * rnd(c.id, i, 'r')); return { u, v, s: v < 0 ? -1 : 1, pts: [0, 1, 2].map(k => { const g = k * 2.09 + rnd(c.id, i, k) * 1.2; return P(u + Math.cos(g) * r * 1.3, v + Math.sin(g) * r) }), at: P(u, v), i } })
  for (const s of [-1, 1]) { g.save(); g.translate((dx * s * .1 - dy * s * .02) * M * z, (dy * s * .1 + dx * s * .02) * M * z); const half = () => { g.beginPath(); zig.forEach(([u, v], i) => i ? g.lineTo(...P(u, v)) : g.moveTo(...P(-R * 1.5, v))); g.lineTo(...P(R * 1.5, 0)); g.lineTo(...P(R * 1.5, R * s * 1.5)); g.lineTo(...P(-R * 1.5, R * s * 1.5)); g.closePath() }; half(); if (s > 0) { g.fillStyle = B0; g.fill() } g.clip(); g.beginPath(); g.rect(-R, -R, R * 3, R * 3); for (const f of T) { f.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath() } g.clip('evenodd'); paint(g, null, s > 0 ? I0 : null); g.restore() }
  for (const f of T) { const d = E.out(q / .55), v = f.s * (.05 + .42 * rnd(c.id, f.i, 'd')) * M * d, w = (rnd(c.id, f.i, 'w') - .35) * M * .3 * d, m = Math.max(0, 1 - q / .75); if (!m) continue; g.save(); g.translate(f.at[0] + dx * w - dy * v, f.at[1] + dy * w + dx * v + q * q * M * .5); g.rotate(f.s * q * 7 * (rnd(c.id, f.i, 'q') + .3)); g.scale(m, m); g.translate(-f.at[0], -f.at[1]); g.beginPath(); f.pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.clip(); rect(g, f.at[0] - M, f.at[1] - M, M * 2, M * 2, f.i % 3 ? 'rgba(0,0,0,0)' : p[2]); paint(g, null, f.s > 0 ? I0 : null); g.restore() }
  g.restore()
}
const breakAt = (c, k) => c.splitAt ? c.splitAt : c.words[k + 1]?.text === c.words[k].text ? 1e9 : k && c.words[k - 1].text === c.words[k].text ? c.words[k].t : c.words[k].t + clamp(60 / D.bpm, .5, Math.max(.5, c.b - c.words[k].t - .45))
function title(g, c, t, p) {
  camOn(g, camera(c, t)); g.globalAlpha *= 1 - outP(c, t); const L = W > H, b = safe(W, H), s = c.title || '', f = fontOf(c)(s), q = E.out((t - c.a) / .5), its = fitRows(s, f, { x: b.x, y: L ? H * .2 : H * .15, w: b.w, h: L ? H * .5 : H * .56 }, { max: L ? H * .0045 : H * .0032, parts: c.parts })
  its.forEach((it, i) => glyph(g, it, enter({ ...it, w: 0, soft: c.energy < .4 }, { ...c, anim: 'rise' }, t - c.a - (c.a ? .2 : .3), its.length), p[1])); if (c.artist) { const m = runMet(c.artist, WD.thin, 8), z = Math.min(H * .05 / 100, W * .7 / m.w); fit(c.artist, WD.thin, { x: b.x, y: L ? H * .78 : H * .72, w: b.w, h: 100 * z }, { ax: 0, max: z, tr: 8 }).forEach(it => glyph(g, it, { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, a: q }, p[1])) }
}
// ---- 切り替わり。新しい絵を、図形の形で前の絵の上に開いていく ----
function reveal(g, c, t, prev) {
  const d = c.td ?? .26, q = (t - c.a) / d, p = palOf(c, 0), R = Math.hypot(W, H), kind = c.trans || 'cut'
  if (!prev || kind === 'cut' || q >= 1) return drawCut(g, c, t)
  if (kind === 'fade') { drawCut(g, prev, t); g.save(); X2.setTransform(1, 0, 0, 1, 0, 0); drawCut(X2, c, t); g.globalAlpha = E.io(q); g.drawImage(cv2, 0, 0); g.restore(); return }
  if (kind === 'push') { const e = E.io(q), v = rnd(c.id, 'd') < .5; g.save(); g.translate(v ? -W * e : 0, v ? 0 : -H * e); g.beginPath(); g.rect(0, 0, W, H); g.clip(); drawCut(g, prev, t); g.restore(); g.save(); g.translate(v ? W * (1 - e) : 0, v ? 0 : H * (1 - e)); g.beginPath(); g.rect(0, 0, W, H); g.clip(); drawCut(g, c, t); g.restore(); return }
  drawCut(g, prev, t); const shape = (e) => { g.beginPath(); if (kind === 'iris') g.arc(W / 2, H / 2, R * .52 * e, 0, TAU); else if (kind === 'bars') { const n = 7; for (let i = 0; i < n; i++) { const z = E.io(clamp(e * 1.7 - i * .1, 0, 1)); W > H ? g.rect(W * i / n - 1, i % 2 ? H * (1 - z) : 0, W / n + 2, H * z) : g.rect(i % 2 ? W * (1 - z) : 0, H * i / n - 1, W * z, H / n + 2) } } else { const x = mix(-R * .25, R * 1.05, e), k = H * .3; g.moveTo(-R, 0); g.lineTo(x + k, 0); g.lineTo(x - k, H); g.lineTo(-R, H); g.closePath() } }
  const lay = (e, f) => { if (e <= 0) return; g.save(); shape(e); g.clip(); f(); g.restore() }, ac = p[2] === p[0] ? p[1] : p[2]
  lay(E.io(q * 1.35), () => rect(g, 0, 0, W, H, ac)); lay(E.io(q * 1.35 - .17), () => rect(g, 0, 0, W, H, p[1])); lay(E.io(q * 1.35 - .35), () => drawCut(g, c, t))
}
let cv2, X2
const cutAt = t => { let k = 0; for (let i = 0; i < D.cuts.length; i++) if (D.cuts[i].a <= t + 1e-6) k = i; return k }
function drawAt(g, t) { const k = cutAt(t); g.save(); reveal(g, D.cuts[k], t, D.cuts[k - 1]); g.restore() }
function busy(t) { const c = D.cuts[cutAt(t)]; if (t - c.a < .3 || (c.out && c.b - t < c.out)) return true; if (c.energy < .4) return false; for (const w of c.words) if (t > w.t - .1 && t < w.t + .45) return true; return false }
window.drawTime = (t, blur = D.blur ?? 7) => {
  const n = busy(t) ? blur : 1, C = D.cuts[cutAt(t)], ca = C.a, cb = C.b - 1e-4
  if (n <= 1) drawAt(X, t); else { for (let i = 0; i < n; i++) { AX.globalAlpha = 1; drawAt(AX, Math.min(cb, Math.max(ca, t + (i / n - .5) * .55 / FPS))); X.globalAlpha = 1 / (i + 1); X.drawImage(acc, 0, 0) } X.globalAlpha = 1 }
  if (D.grain !== 0) { X.globalAlpha = D.grain ?? .05; X.fillStyle = noise; X.fillRect(0, 0, W, H); X.globalAlpha = 1 }
}
window.seekFrame = i => drawTime(i / FPS)
// ---- 点検:時刻 t に出ている主役の字の、画面上の四隅 ----
window.audit = t => {
  if (t < 0) return { cut: null, items: [] }
  const c = D.cuts[cutAt(t)]; if (c.layout === 'ma' || c.layout === 'title') return { cut: c.id, items: [] }
  const L = layout(c, t), m = camera(c, t), C = Math.cos(m.r) * m.z, S = Math.sin(m.r) * m.z, op = outP(c, t), n = {}
  const P = palOf(c, L.only), inks = c.words.map(w => w.color).filter(Boolean).map(x => [P[0], x]); const pairs = L.bands ? L.bands.map(b => { const q = b.k % 2 ? P[2] : P[1]; return [q, readable(q, P[0], P[2], P[1])] }) : [[P[0], P[1]]]; return { cut: c.id, pad: L.split === undefined || t < breakAt(c, L.only ?? 0) ? 0 : Math.min(W, H) * .125, inks: [...pairs, ...inks], op, items: L.items.filter(i => !i.deco && i.ch.trim()).map(it => { const w = c.words[it.w], o = hop(enter({ ...it, soft: L.soft }, c, t - w.t, chars(w.text).length), c, it, t), q = met(it.ch, it.font), r = it.r + o.r, a = Math.cos(r), b = Math.sin(r), sx = it.sx * o.s * o.sx, sy = it.sy * o.s * o.sy
    const pts = [[q.l, -q.u], [q.r, -q.u], [q.r, q.d], [q.l, q.d]].map(([u, v]) => { const x = (u - it.hw + (it.sk || 0) * (v + it.oy)) * sx, y = (v + it.oy) * sy, X0 = it.x + o.x + x * a - y * b - W / 2, Y0 = it.y + o.y + x * b + y * a - H / 2; return [W / 2 + m.x + X0 * C - Y0 * S, H / 2 + m.y + X0 * S + Y0 * C] })
    return { w: it.w, c: it.c, ch: it.ch, leave: it.leave, a: o.a, s: o.s, pts, d: Math.hypot(o.x, o.y) } }) }
}
window.setSize = (w, h) => { W = w; H = h; const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c }; cv = document.getElementById('c'); cv.width = W; cv.height = H; X = cv.getContext('2d', { alpha: false }); acc = mk(); AX = acc.getContext('2d', { alpha: false }); cv2 = mk(); X2 = cv2.getContext('2d', { alpha: false }); const nc = document.createElement('canvas'); nc.width = nc.height = 256; const nx = nc.getContext('2d'), im = nx.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = rnd('g', i) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255 } nx.putImageData(im, 0, 0); noise = X.createPattern(nc, 'repeat') }
;(async () => {
  D = await (await fetch('/data.json')).json(); WD = D.world; FPS = D.fps || 30; const q = new URLSearchParams(location.search)
  await Promise.all(D.fonts.map(async f => { const ff = new FontFace(f, `url(/f/${f}.ttf)`); await ff.load(); document.fonts.add(ff) })); setSize(+q.get('w') || 1920, +q.get('h') || 1080); window.READY = true
})().catch(e => { window.FAILED = String(e.stack || e) })
