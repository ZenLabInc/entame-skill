// 画面の本体。seek(t) を呼ぶと、その時刻の画面になる(同じ t なら必ず同じ絵)
import { loadChara, drawChara, mouthShape, blink } from './chara.js'
import { build, fit, rich, esc, phrases } from './figures.js'
import { background, burst, MARK } from './scene.js'
import { icon } from './icons.js'
import { COLORS } from './spec.js'
const $ = s => document.querySelector(s), cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), out = x => 1 - (1 - cl(x)) ** 3
const back = x => { x = cl(x); return 1 + 2.1 * (x - 1) ** 3 + 1.1 * (x - 1) ** 2 }, mid = (a, b, x) => a + (b - a) * x
const BW = 430, BH = 452, TOP = 846, SINK = 0.11
const GHOST = ['bullets', 'steps', 'versus', 'table', 'timeline', 'bar']
const SPEED = []
let D, ids, C = {}, F = {}, LINE = []

const dark = (h, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')
function shrink(e, a, b, ok) { for (let s = a; s >= b; s--) { e.style.fontSize = s + 'px'; if (ok()) return s } return 0 }

async function setup() {
  D = await (await fetch('/data.json')).json(); await document.fonts.ready; const c = COLORS[D.color], r = document.documentElement.style; c.forEach((v, i) => r.setProperty('--c' + i, v))
  $('#bg').innerHTML = background(D.scene, c); ids = [D.left, ...Object.keys(D.cast).filter(k => k !== D.left)]
  for (const [i, k] of ids.entries()) {
    const ch = C[k] = await loadChara(D.cast[k], c[1]), [x0, y0, x1, y1] = ch.box, cw = (x1 - x0) * ch.aspect, hh = y1 - y0
    const sink = D.cast[k].hide ?? (ch.kind === 'builtin' ? 0.17 : null) ?? (hh / cw > 1.3 ? 0.3 : SINK), H = Math.min(BW * 0.95 / cw, BH / (hh * (1 - sink))), W = H * ch.aspect, cx = i ? 1920 - 22 - BW / 2 : 22 + BW / 2, e = $('#c' + i)
    ch.H = H; ch.W = W; ch.x = cx - (x0 + x1) / 2 * W; ch.y = TOP + hh * H * sink - y1 * H; ch.el = e; ch.side = i; ch.cx = cx; ch.seed = i * 3 + 1.3
    Object.assign(e, { width: Math.round(W), height: Math.round(H) }); Object.assign(e.style, { left: ch.x + 'px', top: ch.y + 'px', width: W + 'px', height: H + 'px', transformOrigin: `${(x0 + x1) / 2 * 100}% ${y1 * 100}%` }); ch.g = e.getContext('2d')
    const n = $('#n' + i); n.textContent = ch.name; n.style.webkitTextStroke = '7px ' + dark(ch.color, 0.62); shrink(n, 32, 16, () => n.scrollWidth <= 186); ch.np = n; ch.mk = $('#m' + i)
    ch.gl = $('#g' + i); Object.assign(ch.gl.style, { left: cx + 'px', top: ch.y + (y0 + hh * 0.45) * H + 'px' })
  }
  $('#sl').innerHTML = `<h4>${icon(D.icon)}今日のテーマ</h4><div class="ttl">${rich(D.title)}</div><div class="now"></div>`; const tt = $('#sl .ttl'); shrink(tt, 42, 24, () => tt.offsetHeight <= 190 && tt.scrollWidth <= 390)
  const ch = D.chapters.filter(c => !c.opening); $('#sr').innerHTML = `<h4>${icon('book')}もくじ</h4><ol>${ch.map(c => `<li><i>${c.no}</i><span>${rich(c.title)}</span></li>`).join('')}</ol>`
  const ol = $('#sr ol'); for (let s = 28; s >= 17; s--) { for (const li of ol.children) li.style.fontSize = s + 'px'; if ([...ol.children].every(l => l.scrollWidth <= l.clientWidth) && $('#sr').offsetHeight <= 292) break }
  const bd = $('#figs')
  for (const [k, f] of Object.entries(D.figs)) { const e = build(k, f); bd.append(e); e.style.display = 'block'; await Promise.all([...e.querySelectorAll('img')].map(i => i.decode().catch(() => { throw new Error('図の画像を読めません: ' + k) }))); F[k] = { e, f, fit: fit(e), items: [...e.querySelectorAll('[data-i]')].map(x => ({ x, i: +x.dataset.i })) }; e.style.display = '' }
  D.chapters.forEach((c, i) => { const e = document.createElement('div'); e.className = 'fig chap'; e.innerHTML = `<svg class="ry">${burst(26, 40, 900, '#ffffff22', 2)}</svg><div class="ci">${icon(c.icon || D.icon)}${c.no ? `<b>${c.no}</b>` : ''}</div><div class="bn"><h1>${rich(c.opening ? D.title : c.title)}</h1></div><div class="dots">${c.no ? ch.map(x => `<i class="${x.no <= c.no ? 'on' : ''}"></i>`).join('') : ''}</div>`; bd.append(e); e.style.display = 'flex'; const h = e.querySelector('h1'); h.style.whiteSpace = c.opening ? '' : 'nowrap'; shrink(h, 108, 40, () => h.offsetHeight <= 270 && h.scrollWidth <= 905 && h.offsetWidth <= 905); e.style.display = ''; F['@ch' + i] = { e, f: {}, fit: { ok: true, head: true, size: 50 }, items: [], chap: true } })
  const en = document.createElement('div'); en.className = 'fig chap fin'; en.innerHTML = `<div class="ci">${icon(D.icon)}</div><h1>${rich(D.title)}</h1><dl>${D.sources.length ? `<dt>参考にした資料</dt>${D.sources.map(s => `<dd>${rich(s.name)}</dd>`).join('')}` : ''}${D.credits.length ? `<dt>クレジット</dt><dd>${D.credits.map(esc).join(' / ')}</dd>` : ''}</dl>`
  bd.append(en); en.style.display = 'flex'; const dl = en.querySelector('dl'); if (!dl.children.length) dl.remove(); else shrink(dl, 32, 19, () => en.scrollHeight <= en.clientHeight && dl.offsetHeight < 400); en.style.display = ''; F['@end'] = { e: en, f: {}, fit: { ok: true, head: true, size: 50 }, items: [], chap: true }
  $('#tc').style.display = 'block'; const h = $('#tc h1'), sp = $('#tc p'), he = $('#tc .hero'); h.innerHTML = rich(D.title); sp.innerHTML = rich(D.subtitle); if (!D.subtitle) sp.remove()
  if (D.hero) { he.innerHTML = `<img src="${D.hero}" alt="">`; await he.firstChild.decode() } else he.innerHTML = icon(D.icon)
  shrink(h, 190, 60, () => h.offsetHeight <= 440 && h.scrollWidth <= 1780); if (D.subtitle) { shrink(sp, 48, 22, () => sp.offsetWidth <= 760); sp.style.marginLeft = -sp.offsetWidth / 2 + 'px' } $('#tc').style.display = ''
  for (const im of document.querySelectorAll('.t-svg image')) { const q = new Image(); q.src = im.href.baseVal; await q.decode().catch(() => { throw new Error('図の中の画像を読めません') }) }
  for (const k in F) if (F[k].f.type === 'svg') {
    const e = F[k].e, sv = e.querySelector('.t-svg svg'); e.style.display = 'block'; const B = sv.getBoundingClientRect(); let A = 0
    for (const x of sv.querySelectorAll('path,rect,circle,ellipse,image,text,polygon,line,polyline')) if (!x.closest('[data-i],defs')) { const q = x.getBoundingClientRect(); A += q.width * q.height } F[k].faint = A < B.width * B.height * 0.15; e.style.display = ''
  }
  SPEED.push(...[1, 2, 3].map(k => burst(64, 430, 1500, '#2b2440', k * 1.7) + burst(40, 560, 1500, '#fff', k * 2.9)))
  $('#tc svg.ray').innerHTML = burst(28, 60, 1300, '#ffffff38', 2)
  const p = $('#sub p'), fits = (base, low, max) => shrink(p, base, low, () => p.offsetHeight <= parseFloat(p.style.fontSize) * (max === 1 ? 1.5 : 2.95) && p.offsetHeight <= 196 && p.scrollWidth <= 1448 && p.offsetWidth <= 1448)
  END = { text: D.end, who: ids[0], a: 0 }; for (const l of [...D.lines, END]) {
    const base = 76; cur = 0; paint(l); l.fs = l.text.includes('\n') ? 0 : fits(base, 64, 1); if (!l.fs) { l.two = split(l.text); cur = 0; paint(l); l.fs = fits(base, 44, 2) } if (!l.fs) { l.two = null; cur = 0; paint(l); l.fs = fits(base, 44, 2) }
  }
  paint(null)
  for (const l of D.lines.filter(l => l.tk)) {
    const bare = l.text.replace(/[{}]/g, ''), e = document.createElement('div'), at = new Map(); e.className = 'lt'; e.dataset.l = l.i; let best = null, n = 0
    for (const p of phrases(bare, true)) { n += p.length; at.set(n, 1) }
    n = 0; for (const { segment: w } of new Intl.Segmenter('ja', { granularity: 'word' }).segment(bare)) { n += w.length; if (/^(は|が|を|に|で|も|って|じゃ|から|まで)$/.test(w)) at.set(n, w === 'じゃ' ? 0.7 : 1) }
    n = 0; for (const c of l.text) { if ('{}'.includes(c)) at.set(n, 1.2); else n += c.length }
    const ok = k => k >= 2 && bare.slice(k).replace(/[!?!?。…]/g, '').length >= 3; for (const k of [...at.keys()]) if (!ok(k)) at.delete(k)
    if (!at.size && bare.length > 5) at.set(Math.ceil(bare.length / 2), 0.8)
    const ks = [...at.keys()].sort((a, b) => a - b), brk = [[]]; ks.forEach((x, i) => { brk.push([x]); for (const y of ks.slice(i + 1)) if (y - x >= 2) brk.push([x, y]) })
    $('#big').append(e); const html = B => { let i = 0, h = ''; for (const c of l.text) { if (c === '{') h += '<b class="em">'; else if (c === '}') h += '</b>'; else { if (B.includes(i)) h += '<br>'; h += esc(c); i += c.length } } return h }
    for (const B of brk) { e.innerHTML = `<p>${html(B)}</p>`; e.style.fontSize = '100px'; const q = e.firstChild, f = Math.min(300, 1060 / q.offsetWidth * 100, 470 / q.offsetHeight * 100), v = f * (B.length ? Math.min(...B.map(k => at.get(k))) : 1); if (!best || v > best[2] * 1.02) best = [f, e.innerHTML, v] }
    e.innerHTML = best[1].replace('<p>', '<p class="bk">') + best[1]; e.style.fontSize = Math.floor(best[0]) + 'px'; const s = C[l.who].side; e.style.left = (s ? 612 : 1308) + 'px'; e.style.setProperty('--rt', s ? '-5deg' : '4deg'); e.style.display = 'none'; l.fs = l.big = Math.floor(best[0])
  }
}
function split(text) {
  if (text.includes('\n')) return text; const bare = text.replace(/[{}]/g, ''), P = phrases(bare), wid = s => [...s].reduce((a, c) => a + (/[ -~]/.test(c) ? 0.6 : /[、。「」()!?!?…]/.test(c) ? 0.6 : 1), 0), W = wid(bare); let best = null, n = 0, k = ''
  for (const p of P.slice(0, -1)) { k += p; n += p.length; const d = Math.abs(wid(k) * 2 - W) / W, sh = Math.min(wid(k), W - wid(k)), c = d * d * 2.2 + (sh < 5 ? 0.6 : 0) - (/[、。!?!?…]$/.test(p) ? 0.35 : 0) - (/[はがをにでと]$/.test(p) ? 0.04 : 0); const o = bare.slice(0, n).split('「').length > bare.slice(0, n).split('」').length ? 0.4 : 0; if (!best || c + o < best[0]) best = [c + o, n] }
  if (!best) return text; let i = 0, h = ''; for (const c of text) { if (!'{}'.includes(c) && i === best[1]) { h += '\n'; i = -1e9 } h += c; if (!'{}'.includes(c)) i += c.length } return h
}
let cur = 0, END = null
function paint(l) { const p = $('#sub p'); if (cur === l) return p; cur = l; if (!l) { p.innerHTML = ''; return p } p.innerHTML = rich(l.two || l.text); const col = l.tk ? '#d81f3c' : dark(D.cast[l.who].color, 0.82); p.style.webkitTextStroke = `${l.tk ? 20 : 17}px ${col}`; p.style.fontSize = (l.fs || 64) + 'px'; $('#sub').className = l.tk ? 'tk' : ''; return p }

const state = t => { const i = D.lines.findLastIndex(l => t >= l.a - 1e-6), l = D.lines[i]; return { i, l: l && t < l.e + 0.15 ? l : null, last: l } }
export function faceOf(k, t) {
  const card = D.cards.find(c => t >= c.a && t < c.b), { i, last } = state(t); if (card) return { f: C[k].pose.happy ? 'happy' : 'normal', from: card.a }
  if (!last) return { f: D.lines.find(l => l.who === k)?.face || 'normal', from: 0 }
  if (last.who === k) return { f: last.face, from: last.a }
  if (last.listener) return { f: last.listener, from: last.a + 0.12 }
  const p = D.lines[i - 1]; if (p && p.who === k && t < last.a + 0.5) return { f: p.face, from: p.a }; return { f: 'normal', from: p && p.who === k ? last.a + 0.5 : last.a }
}
const facing = (c, P) => (c.flip ? -1 : 1) * (P.points && (P.points === 'right') === !!c.side ? -1 : 1) * (c.flip && P.points ? -1 : 1)
const env = (l, t) => { let s = 0; for (let k = -8; k <= 2; k++) s += +(l.g[Math.floor((t - l.a) * 100) + k] ?? 0); return s / 99 }
const box = { }

window.seek = t => seekFrame(Math.round(t * 30))          // どこから呼ばれても、時刻は必ず整数のコマ番号から作る(書き出しと点検で同じ絵になる)
// 切り替わりの先:題名の画面・ツッコミの画面のすぐあとに見せる状態の時刻。title = すぐ題名の画面が来る
const after = l => {
  const ti = D.cards.find(c => c.kind === 'title' && c.a >= l.b - 0.2 && c.a < l.e + 0.3); if (ti) return { title: ti }
  const n = D.lines[l.i + 1]; if (!n) { const e = D.cards.find(c => c.kind === 'end'); return { t: e.a, end: e } } return { t: n.ci === l.ci ? n.a : D.chapters[n.ci].a }
}
window.seekFrame = fr => {
  const t = fr / 30
  const { i, l, last } = state(t), card = D.cards.find(c => t >= c.a && t < c.b), talk = !card && l && t < l.b ? l : null
  // 題名・ツッコミの画面が消え始める前に、下の板・目次・札を次の状態にしておく(前の図を見せない)。vt = 見せる状態の時刻
  const tk = last?.tk ? last : null, nx = tk && after(tk), tc0 = D.cards.find(c => c.kind === 'title' && t >= c.a + 0.2 && t < c.b + 0.6), tn = tc0 && D.chapters.find(c => c.a >= tc0.b - 1e-6)
  let vt = t, endv = card?.kind === 'end' ? card : null; if (tn && t < tn.a) vt = tn.a; else if (nx?.t && t >= tk.e - 0.14 && t < nx.t) { vt = nx.t; endv ??= nx.end }
  const sc = endv ? { fig: '@end', a: endv.a, b: endv.b + 9 } : D.scenes.findLast(s => vt >= s.a - 1e-6) || D.scenes[0], on = F[sc.fig]
  const near = (a, b) => Math.abs(a - b) < 1e-3, join = D.lines.some(x => x.tk && near(after(x).t ?? -9, sc.a)) || D.cards.some(c => c.kind === 'title' && near(D.chapters.find(h => h.a >= c.b - 1e-6)?.a ?? -9, sc.a))   // 切り替わりに直接つながる場面は、もう置いてある形で始める
  for (const k in F) F[k].e.style.display = F[k] === on ? (on.chap ? 'flex' : 'block') : 'none'
  const u = vt - sc.a, e0 = out(u / 0.28), still = sc.a < 0.5 || join; on.e.style.opacity = still ? 1 : cl(u / 0.12); on.e.style.transform = still ? '' : `translateX(${(1 - e0) * 120}px)`
  const rv = D.reveal[sc.fig] || []
  for (const { x, i } of on.items) {
    const t0 = rv[i - 1] ?? 1e9, v = join && t0 <= sc.a + 0.08 ? 9 : vt - t0, svg = x.ownerSVGElement, ty = on.f.type, gh = v < 0 && !svg && (GHOST.includes(ty) || /^(P|CITE)$/.test(x.tagName)); x.classList.toggle('gh', gh); x.style.opacity = gh ? 1 : cl(v / +(x.dataset.in || 0.1)); if (gh) { x.style.transform = ''; continue } if (svg) { if (on.faint) { x.style.opacity = Math.max(0.13, x.style.opacity); x.style.filter = v < 0 ? 'grayscale(1)' : '' } continue }
    const k = back(v / 0.32); x.style.transform = v >= 0.34 ? '' : ty === 'timeline' || ty === 'bullets' ? `translateX(${(1 - k) * -60}px)` : ty === 'table' ? `translateY(${(1 - k) * 24}px)` : `scale(${mid(0.72, 1, k)})`
    if (ty === 'bar') { x.style.transform = ''; x.querySelector('.fl').style.transform = `scaleX(${out(v / 0.6)})` }
  }
  if (on.f.type === 'svg') for (const x of on.e.querySelectorAll('[data-anim]')) {
    const k = x.dataset.anim, a = +(x.dataset.amp || 1), sp = +(x.dataset.speed || 1), w = t * 6.283 * sp, h = (+x.dataset.seed || 0) * 2.1; x.style.transformBox = 'fill-box'; x.style.transformOrigin = 'center'
    if (k === 'flow') x.style.strokeDashoffset = -(t * 60 * sp) % 1000; else x.style.transform = k === 'shake' ? `translate(${Math.sin(w * 5 + h) * 4 * a}px,${Math.cos(w * 6.1 + h) * 4 * a}px) rotate(${Math.sin(w * 4 + h) * 7 * a}deg)` : k === 'rise' ? (x.style.opacity = Math.sin((t * 0.45 * sp + h * 0.16) % 1 * Math.PI), `translateY(${(0.5 - (t * 0.45 * sp + h * 0.16) % 1) * 46 * a}px)`) : k === 'pulse' ? `scale(${1 + 0.05 * a * Math.sin(w + h)})` : k === 'float' ? `translateY(${Math.sin(w * 0.6 + h) * 7 * a}px)` : `rotate(${t * 60 * sp}deg)`
  }
  if (on.f.type === 'quiz') { const v = t - (rv[1] ?? 1e9); for (const c of on.e.querySelectorAll('.ch>div')) { const ok = c.className === 'ok'; c.style.background = v >= 0 && ok ? '#ffe45c' : '#fff'; c.style.opacity = v >= 0 && !ok ? mid(1, 0.35, cl(v / 0.2)) : 1; c.style.transform = v >= 0 && ok ? `scale(${1 + 0.035 * Math.sin(cl(v / 0.3) * Math.PI)})` : ''; c.style.boxShadow = v >= 0 && ok ? 'inset 0 0 0 6px #e0263f' : '' } }
  const ci = D.chapters.findLastIndex(c => vt >= c.a - 1e-6), ch = D.chapters[Math.max(0, ci)], now = $('#sl .now'), nt = endv ? 'まとめ' : ch.opening ? 'オープニング' : `その ${ch.no} ${ch.title}`
  if (now.dataset.t !== nt) { now.dataset.t = nt; now.textContent = nt; shrink(now, 29, 17, () => now.scrollWidth <= now.clientWidth) }
  ;[...$('#sr ol').children].forEach((li, k) => { const n = k + 1, c = ch.no || 0; li.className = endv || n < c ? 'done' : n === c ? 'on' : '' })
  const tc = $('#tc'); if (card?.kind === 'title') { const v = t - card.a, w = card.b - t; tc.style.display = 'block'; tc.style.opacity = Math.min(cl(v / 0.15), cl(w / 0.2)); $('#tc .ray').style.transform = `rotate(${v * 9}deg)`; $('#tc .tt').style.transform = `scale(${mid(0.6, 1, back(v / 0.4)) * (1 + v * 0.006)})`; $('#tc .hero').style.transform = `translateY(${Math.sin(v * 3) * 7}px) scale(${mid(0.3, 1, back((v - 0.15) / 0.4))})` } else tc.style.display = 'none'
  $('#board').style.visibility = $('#sl').style.visibility = $('#sr').style.visibility = card?.kind === 'title' && t - card.a > 0.15 && card.b - t > 0.2 ? 'hidden' : ''
  const tf = card?.kind === 'title' ? Math.min(out((t - card.a) / 0.22), out((card.b - t) / 0.22)) : 0
  // すぐ題名の画面が来るときは、題名が完全にかぶさるまで集中線の画面を残す(あいだに図を挟まない)
  const hold = nx?.title, cut = tk && t < (hold ? hold.a + 0.17 : tk.e) && (!card || hold) ? tk : null, cv = cut ? t - cut.a : 0, gone = cut ? (hold ? 1 : out((cut.e - t) / 0.11)) : 0, ck = cut ? Math.min(out(cv / 0.13), hold ? 1 - tf : out((cut.e - t) / 0.13)) : 0, cu = $('#cut'); cu.style.display = cut ? 'block' : 'none'; window.CUT = cut && !card ? ck : 0
  if (cut) {
    const s = C[cut.who].side, X = s ? 1330 : 590; cu.style.setProperty('--cc', D.cast[cut.who].color); cu.style.setProperty('--cd', dark(D.cast[cut.who].color, 0.5)); cu.style.clipPath = gone >= 1 ? '' : `circle(${gone * 1700}px at ${X}px 520px)`
    const n = Math.floor(Math.max(0, fr - Math.ceil(cut.a * 30 - 1e-6)) / 3) % 3, e = cu.querySelector('.sl'); if (e.dataset.n !== n + '') { e.dataset.n = n; e.innerHTML = `<g transform="translate(960 440)" opacity=".85">${SPEED[n]}</g>` }
  }
  const bg = $('#big'); for (const e of bg.children) e.style.display = cut && +e.dataset.l === cut.i ? 'block' : 'none'
  if (cut) { const sh = cl(1 - cv / 0.5) * 9; bg.style.transform = `translate(${(Math.sin(cv * 71) * sh).toFixed(1)}px,${(Math.cos(cv * 87) * sh).toFixed(1)}px) scale(${mid(1.55, 1, cl(back(cv / 0.2)))})`; bg.style.opacity = Math.min(cl(cv / 0.06 + 0.3), cl(((hold ? hold.a : cut.e - 0.12) - t) / 0.06)) }   // 描き文字は、下が見え始める前に消し終える
  const low = hold && cut && cv > 0.13 ? 1 : Math.max(tf, ck); window.SW = { fig: sc.fig, cut: !!cut, gone, big: cut ? +bg.style.opacity : 0, title: card?.kind === 'title' ? +tc.style.opacity : 0 }; $('#desk').style.transform = low ? `translateY(${low * 250}px)` : ''
  for (const k of ids) {
    const c = C[k], me = talk?.who === k, { f, from } = faceOf(k, t), P = c.pose[f] || c.pose.normal, v = t - from
    const sinceTalk = last && last.who === k ? t - last.a : 9, tail = last && last.who === k ? cl((t - last.b) / 0.25) : 1, act = card ? 0.6 : last?.who === k ? Math.min(out(sinceTalk / 0.18), 1 - out(tail) * 0.8) : 0
    const loud = me ? env(talk, t) : 0, br = Math.sin(t * 2.1 + c.seed), sw = Math.sin(t * 0.9 + c.seed * 2), pop = v < 0.4 && v >= 0 && t > 0.5 ? Math.sin(cl(v / 0.4) * Math.PI) * (1 - v / 0.4) : 0, tk = me && talk.tk ? cl(1 - (t - talk.a) / 0.55) : 0
    let nod = 0; if (!me && last && last.who !== k && !card) for (const o of [0.62, 0.8]) { const w = (t - (last.a + (last.b - last.a) * o)) / 0.36; if (last.b - last.a > 1.6 && w > 0 && w < 1) nod += Math.sin(w * Math.PI) * (o < 0.7 ? 1 : 0.5) }
    const jump = tk ? Math.abs(Math.sin((t - talk.a) * 11)) * 20 * tk : 0, dy = -loud * 9 - jump + nod * 10 - (card ? Math.abs(Math.sin((t - card.a) * 5)) * 10 : 0), s = mid(0.94, 1, act) * 1;let sy = s * (1 + br * 0.006 + pop * 0.045 - nod * 0.012), sx = s * (1 - br * 0.004 - pop * 0.035), rot = sw * 0.5 + (me ? Math.sin(t * 5.2) * 0.5 * loud : 0) + nod * (c.side ? -0.8 : 0.8)
    const fl = facing(c, P), dir = c.side ? -1 : 1, tell = cut?.who === k, hit = ck * (1 - 0.25 * cl((cv - 0.2) / 0.5))
    const Z = (1 + tf * 0.25) * (tell ? 1 + 0.58 * ck : 1 + 0.04 * ck), TX = cut ? dir * (tell ? 122 : 92) * ck + dir * 38 * tf : dir * 38 * tf, RT = cut && !tell ? -dir * 9 * hit : cut ? dir * 3 * ck : 0, TY = dy + low * 234; sx *= Z; sy *= Z; rot += RT
    c.el.style.transform = `translate(${TX.toFixed(2)}px,${TY.toFixed(2)}px) rotate(${rot.toFixed(3)}deg) scale(${(sx * fl).toFixed(4)},${sy.toFixed(4)})`; c.gl.style.opacity = tf || cut ? 0 : act * 0.95; c.gl.style.transform = `scale(${0.8 + act * 0.25})`; c.el.style.filter = `drop-shadow(${c.side ? -9 : 9}px 8px 7px #2b24404d)`
    const own = !card && last?.who === k && t < last.e, m = own ? mouthShape(last, t - last.a) : null; drawChara(c.g, P, 0, { lid: window.NOBLINK || f === 'surprise' && v < 0.6 ? 0 : blink(t, c.seed), mouth: m, face: f, style: c.style })
    const q = P.box, h0 = c.y + q[3] * c.H, a = Math.abs(rot) * Math.PI / 180, w2 = (q[2] - q[0]) * c.W * sx / 2, hh = (c.box[3] - q[1]) * c.H * sy, cx = c.x + c.W * (c.box[0] + c.box[2]) / 2 + ((q[0] + q[2]) / 2 - (c.box[0] + c.box[2]) / 2) * c.W * Math.abs(sx) * fl + TX, lean = Math.sin(rot * Math.PI / 180) * hh; box[k] = [cx - w2 + Math.min(0, lean), c.y + c.box[3] * c.H - hh + TY - w2 * a, cx + w2 + Math.max(0, lean), low ? 1080 : TOP]
    const mk = cut ? (tell && !card && t < cut.e - 0.1 ? cut.mark || 'anger' : null) : !card && l && !l.tk && l.mark && l.who === k ? l.mark : null, mv = mk ? t - l.a : 0; if (mk) { if (c.mk.dataset.k !== mk) { c.mk.dataset.k = mk; c.mk.innerHTML = MARK[mk] } const bw = box[k][2] - box[k][0], y = cut ? box[k][1] + 70 : Math.max(388, box[k][1] - 62), x = cut ? (c.side ? box[k][2] - bw * 0.26 : box[k][0] + bw * 0.26) - 52 : c.side ? 1496 : 320; Object.assign(c.mk.style, { opacity: 1, left: x + 'px', top: y + 'px', transform: `scale(${back(mv / 0.25) * (cut ? 1.45 : 1)}) rotate(${Math.sin(t * 7) * 5}deg)` }) } else c.mk.style.opacity = 0
    const hot = !card && last?.who === k && t < last.e; c.np.style.background = hot || card ? c.color : '#cfcad9'; c.np.style.transform = hot ? `scale(${1 + 0.06 * Math.sin(cl((t - last.a) / 0.25) * Math.PI)})` : ''
  }
  const fin = card?.kind === 'end', show = fin ? END : !card && !cut && l && !l.tk ? l : null, p = paint(show); if (show) { const v = t - (fin ? card.a : show.a), k = show.tk ? back(v / 0.22) : 1, sh = show.tk ? cl(1 - v / 0.45) * 7 : 0; p.style.opacity = cl(v / 0.07 + 0.35); p.style.transform = show.tk ? `translate(${Math.sin(v * 75) * sh}px,${Math.cos(v * 91) * sh}px) scale(${mid(1.28, 1, cl(k))}) rotate(-1deg)` : `translateY(${(1 - out(v / 0.14)) * 14}px)` }
  window.SW.sub = !!(last?.tk && $('#sub p').textContent && !cut && cur === last)
  const q = cut ? cl(1 - cv / 0.45) : 0; $('#cam').style.transform = q ? `translate(${(Math.sin(cv * 97) * 13 * q).toFixed(1)}px,${(Math.cos(cv * 83) * 9 * q).toFixed(1)}px) scale(1.018)` : ''
}
// 点検:切り替わりの前後の全コマで、前の図が見えていないか(題名・集中線の画面が完全にかぶさっている間は見えない)
window.switchCheck = () => {
  const o = [], old = (a, b, next, name) => { let n = 0, f0 = 0; for (let fr = Math.ceil(a * 30); fr <= b * 30; fr++) { seekFrame(fr); const w = window.SW, cover = w.title >= 1 || w.cut && w.gone >= 1; if (!cover && w.fig !== next) { n++; f0 ||= fr } if (w.cut && w.gone < 1 && w.big > 0.02 || w.sub) { n++; f0 ||= fr } } if (n) o.push(`${name}が消えるとき、前の図か描き文字が ${n} コマ見えています(${(f0 / 30).toFixed(2)} 秒から)`) }
  const at = t => D.scenes.findLast(s => t >= s.a - 1e-6).fig
  for (const c of D.cards.filter(c => c.kind === 'title')) { const n = D.chapters.find(h => h.a >= c.b - 1e-6); if (n) old(c.a + 0.2, n.a + 0.2, at(n.a), '題名の画面') }
  for (const l of D.lines.filter(l => l.tk)) { const n = after(l); if (n.title) old(l.a + 0.04, n.title.a + 0.3, '', `台詞 ${l.i + 1} のツッコミ`); else old(l.a + 0.04, n.t + 0.2, n.end ? '@end' : at(n.t), `台詞 ${l.i + 1} のツッコミ`) } return o
}
window.mouthTrack = () => { const o = []; for (let i = 0; i < D.dur * 100; i++) { const t = i / 100, { last } = state(t), card = D.cards.find(c => t >= c.a && t < c.b); o.push(!card && last && t < last.e ? Math.min(9, Math.round(mouthShape(last, t - last.a)[1] * 10)) : 0) } return o.join('') }
window.KAKEAI = { get D() { return D }, get F() { return F }, get C() { return C }, box, $, ids: () => ids }
setup().then(async () => { await import('./measure.js'); seek(0); window.READY = true }).catch(e => { window.FAILED = e.stack || String(e) })
