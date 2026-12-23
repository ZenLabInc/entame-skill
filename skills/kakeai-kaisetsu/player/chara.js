// 立ち絵:どの絵も「口を消した絵・目を閉じた絵・半目の絵」をそろえ、ベクターの口を重ねる
import { BUILTIN } from './chibi.js'
const load = src => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error('画像を読めません: ' + src.slice(0, 80))); i.src = src })
const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const copy = im => { const c = cv(im.naturalWidth || im.width, im.naturalHeight || im.height); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c }

function erase(c, cx, cy, rx, ry) {
  const g = c.getContext('2d', { willReadFrequently: true }), m = 10, x0 = Math.max(0, cx - rx - m | 0), y0 = Math.max(0, cy - ry - m | 0), w = Math.min(c.width, Math.ceil(cx + rx + m)) - x0, h = Math.min(c.height, Math.ceil(cy + ry + m)) - y0
  const d = g.getImageData(x0, y0, w, h), p = d.data, N = w * h, inside = new Uint8Array(N), ring = []
  for (let i = 0; i < N; i++) { const u = (x0 + i % w + 0.5 - cx) / rx, v = (y0 + (i / w | 0) + 0.5 - cy) / ry, q = u * u + v * v; inside[i] = q <= 1 ? 1 : 0; if (q > 1 && q < 1.35 && p[i * 4 + 3] > 250) ring.push(i) }
  const lum = i => p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2]; ring.sort((a, b) => lum(b) - lum(a))
  const bins = new Map(); for (const i of ring) { const k = (p[i * 4] >> 4) + '|' + (p[i * 4 + 1] >> 4) + '|' + (p[i * 4 + 2] >> 4); bins.set(k, [...(bins.get(k) || []), i]) }
  const top = [...bins.values()].sort((a, b) => b.length - a.length)[0] || [], skin = [0, 1, 2].map(k => top.reduce((a, i) => a + p[i * 4 + k], 0) / Math.max(1, top.length))
  const ok = i => p[i * 4 + 3] > 250 && Math.hypot(p[i * 4] - skin[0], p[i * 4 + 1] - skin[1], p[i * 4 + 2] - skin[2]) < 46
  const f = new Float32Array(N * 3), use = new Uint8Array(N); for (let i = 0; i < N; i++) { use[i] = inside[i] || ok(i) ? 1 : 0; for (let k = 0; k < 3; k++) f[i * 3 + k] = inside[i] ? skin[k] : p[i * 4 + k] }
  for (let it = 0; it < 260; it++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!inside[i]) continue; let n = 0, a = 0, b = 0, e = 0
    for (const j of [i - 1, i + 1, i - w, i + w]) if (use[j]) { n++; a += f[j * 3]; b += f[j * 3 + 1]; e += f[j * 3 + 2] }
    if (n) { f[i * 3] = a / n; f[i * 3 + 1] = b / n; f[i * 3 + 2] = e / n }
  }
  for (let i = 0; i < N; i++) if (inside[i]) { for (let k = 0; k < 3; k++) p[i * 4 + k] = f[i * 3 + k]; p[i * 4 + 3] = 255 }
  g.putImageData(d, x0, y0)
}
const white = (p, i, m = 222) => p[i * 4 + 3] > 120 && Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) > m
function flood(p, W, H, s, test, seen) { const q = [s], o = []; seen[s] = 1; while (q.length) { const i = q.pop(), x = i % W; o.push(i); for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j] && test(j)) { seen[j] = 1; q.push(j) } } return o }
export function islands(im, p) {
  const c = copy(im), W = c.width, H = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, seen = new Uint8Array(W * H), o = []
  for (const e of [...(p.eyes || []), ...(p.mouth ? [p.mouth] : [])]) for (let y = (e[1] - (e[3] || 0.05) * 0.65) * H | 0; y < (e[1] + (e[3] || 0.05) * 0.65) * H; y++) for (let x = (e[0] - e[2] * 0.65) * W | 0; x < (e[0] + e[2] * 0.65) * W; x++) seen[y * W + x] = 1
  for (let i = 0; i < W * H; i++) if (!seen[i] && white(d, i)) { const q = flood(d, W, H, i, j => white(d, j), seen); if (q.length < W * H * 0.00005) continue; const mx = q.reduce((a, k) => a + k % W, 0) / q.length, my = q.reduce((a, k) => a + (k / W | 0), 0) / q.length; const k = q.reduce((a, b) => Math.hypot(b % W - mx, (b / W | 0) - my) < Math.hypot(a % W - mx, (a / W | 0) - my) ? b : a); o.push({ x: +((k % W + 0.5) / W).toFixed(4), y: +(((k / W | 0) + 0.5) / H).toFixed(4), n: q.length }) }
  return o.sort((a, b) => b.n - a.n)
}
function prep(im, p, st, air) {
  const c = copy(im), W = c.width, H = c.height, g = c.getContext('2d', { willReadFrequently: true })
  if (p.erase?.length) {
    const d = g.getImageData(0, 0, W, H), a = d.data, seen = new Uint8Array(W * H)
    for (const [ex, ey] of p.erase) { let s = -1; for (let r = 0; r < 9 && s < 0; r++) for (let y = -r; y <= r && s < 0; y++) for (let x = -r; x <= r; x++) { const k = Math.round(ey * H - 0.5 + y) * W + Math.round(ex * W - 0.5 + x); if (white(a, k, 200)) { s = k; break } } if (s < 0 || seen[s]) continue
      const q = flood(a, W, H, s, j => white(a, j, 200), seen); for (const i of q) { a[i * 4 + 3] = 0; for (const j of [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]) if (!seen[j] && white(a, j, 60)) a[j * 4 + 3] = 0 } }
    g.putImageData(d, 0, 0)
  }
  const t = (st.thin || 0) * W / 1024; if (t) { const k = copy(c); g.globalCompositeOperation = 'destination-in'; for (let i = 0; i < 12; i++) g.drawImage(k, Math.cos(i / 12 * 6.283) * t, Math.sin(i / 12 * 6.283) * t); g.globalCompositeOperation = 'source-over' }
  return tone(c, air)
}
function tone(c, air) {
  if (!air) return c; const g = c.getContext('2d'), W = c.width, H = c.height; g.save(); g.globalCompositeOperation = 'source-atop'
  const a = g.createRadialGradient(W * 0.3, H * 0.12, 0, W * 0.3, H * 0.12, W * 0.75); a.addColorStop(0, '#fff6dc4a'); a.addColorStop(1, '#fff6dc00'); g.fillStyle = a; g.fillRect(0, 0, W, H)
  const b = g.createLinearGradient(0, H * 0.42, 0, H); b.addColorStop(0, air + '00'); b.addColorStop(1, air + '38'); g.fillStyle = b; g.fillRect(0, 0, W, H); g.restore(); return c
}
const stroke = (g, w, col) => { g.lineWidth = w; g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; g.stroke() }

async function pngPose(p, st, air) {
  const raw = await load(p.img), im = prep(raw, p, st, air), W = im.width, H = im.height, ld = async f => prep(await load(f), p, st, air), px = e => [e[0] * W, e[1] * H, e[2] * W, (e[3] ?? e[2] * 0.6) * H]
  const R = { W, H, raw, orig: im, imgs: null, base: im, half: null, closed: null, mouth: null }
  if (p.mouth_open) { R.imgs = { open: await ld(p.mouth_open), half: p.mouth_half ? await ld(p.mouth_half) : null, closed: p.mouth_closed ? await ld(p.mouth_closed) : im } } else {
    const [x, y, w, h] = px(p.mouth), c = copy(im); erase(c, x, y, w * 0.5 + W * 0.011, h * 0.5 + H * 0.011); R.base = c; R.mouth = { smile: p.smile, x, y: y + (p.mouth_dy || 0) * H, w: (p.mouth_size || st.mouth_size || 0.075) * W }
  }
  if (p.eyes_closed) { const e = await ld(p.eyes_closed); R.closed = { full: e } } else if (p.eyes?.length) {
    const mk = half => {
      const src = copy(R.base), er = copy(R.base)
      for (const e of p.eyes) { const [x, y, w, h] = px(e); erase(er, x, y, w / 2 + W * 0.006, h / 2 + H * 0.006) }
      const g = src.getContext('2d')
      for (const [k, e] of p.eyes.entries()) {
        const [x, y, w, h] = px(e), lw = w * 0.11, u = x < W / 2 === (k === 0) ? (k ? 1 : -1) : (x < W / 2 ? -1 : 1), ly = half ? y + h * 0.02 : y + h * 0.16
        g.save(); g.beginPath(); g.rect(x - w, y - h, w * 2, half ? ly - (y - h) : h * 2); g.clip(); g.drawImage(er, 0, 0); g.restore()
        g.beginPath(); g.moveTo(x - w * 0.46, ly); g.quadraticCurveTo(x, ly + (half ? h * 0.05 : h * 0.3), x + w * 0.46, ly); stroke(g, lw, st.eye_line || '#2b1c2e')
        g.beginPath(); g.moveTo(x + u * w * 0.46, ly); g.lineTo(x + u * w * 0.6, ly - h * 0.03); if (!half) { g.moveTo(x + u * w * 0.36, ly + h * 0.11); g.lineTo(x + u * w * 0.5, ly + h * 0.15) } stroke(g, lw * 0.62, st.eye_line || '#2b1c2e')
      }
      return src
    }
    R.half = mk(true); R.closed = mk(false)
  }
  return R
}
async function builtinPose(b, face, air) {
  const im = async k => tone(copy(await load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(b.svg(face, k)))), air)
  const [base, half, closed] = await Promise.all([im('open'), im('half'), im('closed')]), W = 1000
  return { W, H: W, orig: null, base, half: face === 'happy' ? null : half, closed: face === 'happy' ? null : closed, mouth: { x: b.mouth[0] * W, y: b.mouth[1] * W, w: b.mouth[2] * W } }
}

const SHAPE = { a: [0.98, 0.86, 0.75], i: [1.1, 0.3, 0.8], u: [0.5, 0.36, 0], e: [1.02, 0.52, 0.8], o: [0.66, 0.72, 0.05], N: [0.8, 0, 0.6], Q: [0.8, 0.02, 0.6], '-': [0.86, 0, 0.6] }
const SMILE = { happy: 1, normal: 0.75, point: 0.75, surprise: 0.35, think: 0.15, trouble: -0.5, angry: -0.7 }
export function mouthShape(line, tl) {
  const R = SHAPE['-'], M = line.m, G = line.g, T = tl + 0.015; if (T < 0 || T > line.b - line.a + 0.05) return R
  const at = t => { for (const m of M) if (t >= m[1] && t < m[2]) { const s = SHAPE[m[0]] || R; return m[3] && t - m[1] < 0.055 ? SHAPE['-'] : s } return R }
  let w = 0, h = 0, f = 0; const K = [-0.03, -0.015, 0, 0.015, 0.03]; for (const k of K) { const s = at(T + k); w += s[0]; h += s[1]; f += s[2] }
  let g = 0; for (const k of [-1, 0, 1]) g = Math.max(g, +(G[Math.floor(tl * 100) + k] ?? 0)); g = Math.min(1, g / 6)
  const x = line.tk ? 1.2 : 1; return [w / 5 * (0.9 + 0.1 * x), h / 5 * g * x, f / 5]
}
export function drawMouth(g, m, [w, h, flat], face, st = {}) {
  const W = m.w * w / 2, H = m.w * h, s = m.smile ?? SMILE[face] ?? 0.6, lw = m.w * (st.mouth_line_w || 0.085), col = st.mouth_line || '#6b2233'
  g.save(); g.translate(m.x, m.y); g.beginPath()
  if (h < 0.09) { const k = m.w * 0.2 * s; g.moveTo(-W * 0.92, -k * 0.5); g.quadraticCurveTo(0, k * 1.5 + H, W * 0.92, -k * 0.5); stroke(g, lw, col); g.restore(); return }
  const t = -H * 0.42, up = (1 - flat) * H * 0.62, cor = t + up * 0.75 - flat * s * m.w * 0.05, b = H * 0.62, rd = 0.62 + 0.3 * (1 - flat)
  const o = new Path2D(); o.moveTo(-W, cor); o.bezierCurveTo(-W * rd, t - up * 0.55 + flat * s * m.w * 0.07, W * rd, t - up * 0.55 + flat * s * m.w * 0.07, W, cor)
  o.bezierCurveTo(W * 0.98, b * 0.82 + cor * 0.1, W * 0.55, b * 1.06, 0, b * 1.06); o.bezierCurveTo(-W * 0.55, b * 1.06, -W * 0.98, b * 0.82 + cor * 0.1, -W, cor); o.closePath()
  g.fillStyle = st.mouth_in || '#a8324a'; g.fill(o); g.save(); g.clip(o)
  g.fillStyle = st.tongue || '#f58b8f'; g.beginPath(); g.ellipse(0, b * 1.12, W * 0.74, H * 0.46, 0, 0, 7); g.fill()
  if (flat > 0.4 && h > 0.2) { g.fillStyle = '#fff'; g.beginPath(); g.rect(-W * 0.72, t - H, W * 1.44, H + H * 0.16 + m.w * 0.03); g.fill() }
  g.restore(); g.lineWidth = lw; g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; g.stroke(o); g.restore()
}

export async function loadChara(c, air) {
  const b = c.kind === 'builtin' ? BUILTIN[c.key] : null, out = { ...c, pose: {} }
  for (const f of c.faces) out.pose[f] = b ? await builtinPose(b, f, air) : await pngPose(c.poses[f], c.style, air); for (const f of c.faces) out.pose[f].points = b ? (f === 'point' ? 'right' : null) : c.poses[f].points || null
  let x0 = 1, x1 = 0, y0 = 1, y1 = 0
  for (const f of c.faces) {
    const P = out.pose[f], t = cv(200, 200), g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(P.base, 0, 0, 200, 200); const d = g.getImageData(0, 0, 200, 200).data; let a = 200, e = -1, s = 200, u = -1
    for (let i = 0; i < 40000; i++) if (d[i * 4 + 3] > 24) { const x = i % 200, y = i / 200 | 0; a = Math.min(a, x); e = Math.max(e, x); s = Math.min(s, y); u = Math.max(u, y) }
    P.box = [a / 200, s / 200, (e + 1) / 200, (u + 1) / 200]; x0 = Math.min(x0, P.box[0]); y0 = Math.min(y0, P.box[1]); x1 = Math.max(x1, P.box[2]); y1 = Math.max(y1, P.box[3])
  }
  out.box = [x0, y0, x1, y1]; const n = out.pose.normal; out.aspect = n.W / n.H; return out
}
export function drawChara(g, P, size, { lid = 0, mouth = null, face = 'normal', style } = {}) {
  const W = g.canvas.width, H = g.canvas.height; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'
  if (P.imgs && mouth) { const h = mouth[1], im = h > 0.42 ? P.imgs.open : h > 0.1 ? (P.imgs.half || P.imgs.open) : P.imgs.closed; g.drawImage(im, 0, 0, W, H); return }
  let im = P.base; if (lid && P.closed) im = lid === 1 && P.half ? P.half : (P.closed.full || P.closed)
  if (!mouth && P.orig && !lid) { g.drawImage(P.orig, 0, 0, W, H); return }
  g.drawImage(im, 0, 0, W, H); if (!P.mouth) return
  g.setTransform(W / P.W, 0, 0, H / P.H, 0, 0); drawMouth(g, P.mouth, mouth || SHAPE['-'], face, style)
}
export const blink = (t, seed) => {
  for (let k = Math.floor(t / 3.1) - 1; k <= Math.floor(t / 3.1) + 1; k++) { const r = Math.abs(Math.sin((k + 1) * 78.233 + seed * 37.7) * 43758.5) % 1, s = k * 3.1 + r * 2.2; for (const o of r > 0.78 ? [0, 0.3] : [0]) { const u = t - s - o; if (u >= 0 && u < 0.17) return u < 0.035 || u > 0.125 ? 1 : 2 } }
  return 0
}
