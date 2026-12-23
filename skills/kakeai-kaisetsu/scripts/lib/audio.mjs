// 音:wav の読み書き、声の区間、BGM と効果音の合成(自前の計算だけ。素材は使わない)、まとめ、音量
import { fs, path, ff, stop } from './util.mjs'
export const SR = 48000

export function readWav(file) {
  const r = ff(['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], { encoding: 'buffer' })
  const b = r.stdout; return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)))
}
export function writeWav(file, ch) {
  const n = ch[0].length, c = ch.length, b = Buffer.alloc(44 + n * c * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22)
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40)
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < c; k++, o += 2) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(ch[k][i] * 32767))), o)
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b)
}
export const HOP = SR / 100
export function envelope(x) {
  const n = Math.ceil(x.length / HOP), e = new Float32Array(n), w = Math.round(SR * 0.0125)
  for (let i = 0; i < n; i++) {
    const c = i * HOP + HOP / 2, a = Math.max(0, c - w | 0), b = Math.min(x.length, c + w | 0); let s = 0
    for (let j = a; j < b; j++) s += x[j] * x[j]
    e[i] = 10 * Math.log10(s / Math.max(1, b - a) + 1e-10)
  }
  return e
}
export function voiced(env) {
  const top = [...env].sort((a, b) => b - a)[Math.floor(env.length * 0.08)] ?? -90, thr = Math.max(-55, top - 30), seg = []
  let s = -1
  for (let i = 0; i <= env.length; i++) {
    const on = i < env.length && env[i] > thr
    if (on && s < 0) s = i
    if (!on && s >= 0) { seg.push([s / 100, i / 100]); s = -1 }
  }
  const m = []
  for (const g of seg) { if (m.length && g[0] - m.at(-1)[1] < 0.09) m.at(-1)[1] = g[1]; else m.push([...g]) }
  return { seg: m.filter(g => g[1] - g[0] > 0.04), thr, top }
}
export function tidy(x, target = -19) {
  const v = voiced(envelope(x)); if (!v.seg.length) return null
  const a = Math.max(0, Math.round((v.seg[0][0] - 0.03) * SR)), b = Math.min(x.length, Math.round((v.seg.at(-1)[1] + 0.06) * SR)), y = x.slice(a, b)
  let s = 0, n = 0
  for (const [p, q] of v.seg) for (let i = Math.round(p * SR); i < Math.min(x.length, q * SR); i++) { s += x[i] * x[i]; n++ }
  const g = 10 ** ((target - 10 * Math.log10(s / n + 1e-12)) / 20), f = Math.round(SR * 0.008)
  for (let i = 0; i < y.length; i++) {
    let k = g; if (i < f) k *= i / f; if (y.length - i < f) k *= (y.length - i) / f
    const z = y[i] * k; y[i] = Math.abs(z) < 0.6 ? z : Math.sign(z) * (0.6 + 0.35 * Math.tanh((Math.abs(z) - 0.6) / 0.35))
  }
  return y
}

const TAU = Math.PI * 2, mtof = m => 440 * 2 ** ((m - 69) / 12)
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
function tone(buf, t, f, d, g, { h = [1], att = 0.004, dec = 4, f2 = f, pan = 0 } = {}) {
  const a = Math.round(t * SR), n = Math.round(d * SR), L = g * Math.SQRT1_2 * Math.sqrt(1 - pan), R = g * Math.SQRT1_2 * Math.sqrt(1 + pan); let ph = 0
  for (let i = 0; i < n && a + i < buf[0].length; i++) {
    const u = i / n; ph += TAU * (f + (f2 - f) * u) / SR
    let s = 0; for (let k = 0; k < h.length; k++) s += h[k] * Math.sin(ph * (k + 1))
    const e = Math.min(1, i / (att * SR)) * Math.exp(-dec * u) * Math.min(1, (n - i) / (0.01 * SR)); if (a + i < 0) continue
    buf[0][a + i] += s * e * L; buf[1][a + i] += s * e * R
  }
}
function noise(buf, t, d, g, { lp = 1, hp = 0, dec = 5, rise = false } = {}) {
  const a = Math.round(t * SR), n = Math.round(d * SR); let l = 0, q = 0
  for (let i = 0; i < n && a + i < buf[0].length; i++) {
    const w = rnd(); l += lp * (w - l); q += hp * (l - q); const u = i / n
    const e = (rise ? Math.sin(Math.PI * u) ** 2 : Math.exp(-dec * u)) * Math.min(1, i / 60); if (a + i < 0) continue
    const s = (hp ? l - q : l) * e * g; buf[0][a + i] += s; buf[1][a + i] += s
  }
}
export const SFX = {
  pop: (b, t) => { tone(b, t, 620, 0.09, 0.26, { f2: 1150, dec: 3 }) },
  swish: (b, t) => noise(b, t, 0.26, 0.3, { lp: 0.35, hp: 0.06, rise: true }),
  chapter: (b, t) => [67, 72, 76, 79].forEach((m, i) => tone(b, t + i * 0.075, mtof(m), 0.6, 0.2, { h: [1, 0.35, 0.12], dec: 5, pan: (i - 1.5) / 4 })),
  title: (b, t) => { [60, 64, 67, 72, 76, 79].forEach((m, i) => tone(b, t + i * 0.06, mtof(m), 1.3, 0.16, { h: [1, 0.4, 0.15], dec: 4, pan: (i - 2.5) / 5 })); noise(b, t, 0.9, 0.06, { hp: 0.5, dec: 4 }) },
  hit: (b, t) => { tone(b, t, 210, 0.22, 0.7, { f2: 55, h: [1, 0.3], dec: 5 }); noise(b, t, 0.16, 0.42, { lp: 0.6, hp: 0.05, dec: 7 }) },
  surprise: (b, t) => { tone(b, t, 520, 0.2, 0.22, { f2: 1250, h: [1, 0.25], dec: 2 }) },
  question: (b, t) => { tone(b, t, mtof(76), 0.16, 0.2, { h: [1, 0.3] }); tone(b, t + 0.13, mtof(81), 0.42, 0.22, { h: [1, 0.3] }) },
  correct: (b, t) => { [[76, 0], [72, 0.12], [76, 0.3], [72, 0.42]].forEach(([m, d]) => tone(b, t + d, mtof(m + 7), 0.42, 0.22, { h: [1, 0.35, 0.1], dec: 4 })) },
  wrong: (b, t) => { [0, 0.16].forEach(d => tone(b, t + d, 150, 0.13, 0.3, { h: [1, 0.6, 0.5, 0.4, 0.3], dec: 1 })) },
}
const SONG = {
  pop: { bpm: 112, ch: [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [67, 71, 74, 77]], drum: 1 },
  calm: { bpm: 84, ch: [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 67]], drum: 0.35 },
  tech: { bpm: 118, ch: [[57, 60, 64, 67], [53, 57, 60, 64], [60, 64, 67, 71], [55, 59, 62, 64]], drum: 0.8 },
}
export function bgm(kind, sec) {
  const N = Math.ceil(sec * SR), b = [new Float32Array(N), new Float32Array(N)], s = SONG[kind], q = 60 / s.bpm, bar = q * 4; seed = 11
  const arp = [[0, 0], [0.75, 2], [1.5, 1], [2, 3], [2.75, 2], [3.5, 1]], alt = [[0, 3], [0.5, 2], [1.5, 0], [2.5, 1], [3, 2]]
  for (let k = 0, t = 0; t < sec; k++, t += bar) {
    const c = s.ch[k % 4], part = Math.floor(k / 4) % 4
    for (const [m, i] of c.map((m, i) => [m, i])) tone(b, t, mtof(m), bar * 0.98, 0.05, { h: [1, 0.2], att: 0.12, dec: 1.2, pan: (i - 1.5) / 3 })
    for (const [p, i] of (k % 2 ? alt : arp)) if (part !== 2 || p % 1 === 0) tone(b, t + p * q, mtof(c[i] + 12), 0.5, 0.13, { h: [1, 0.05, 0, 0.18], dec: 6, pan: p % 2 ? 0.35 : -0.35 })
    for (const [p, o] of [[0, 0], [1.5, 0], [2, 7], [3, 0]]) tone(b, t + p * q, mtof(c[0] - 24 + o), q * 0.8, 0.2, { h: [1, 0.4, 0.1], dec: 3 })
    for (let i = 0; i < 8; i++) noise(b, t + i * q / 2, 0.05, (i % 2 ? 0.07 : 0.04) * s.drum, { hp: 0.6, dec: 6 })
    for (const p of [0, 2]) tone(b, t + p * q, 120, 0.16, 0.3 * s.drum, { f2: 48, dec: 4 })
    for (const p of [1, 3]) noise(b, t + p * q, 0.1, 0.13 * s.drum, { lp: 0.7, hp: 0.12, dec: 6 })
  }
  return b
}
export function mix({ dur, voices, sfx, bgmBuf, bgmDb = -21 }) {
  const N = Math.round(dur * SR), v = new Float32Array(N), out = [new Float32Array(N), new Float32Array(N)], fx = [new Float32Array(N), new Float32Array(N)]
  for (const { t, x } of voices) { const a = Math.round(t * SR); for (let i = 0; i < x.length && a + i < N; i++) v[a + i] += x[i] }
  for (const { t, k } of sfx) SFX[k]?.(fx, t)
  let s = 0; if (bgmBuf) for (let i = 0; i < Math.min(N, bgmBuf[0].length); i++) s += bgmBuf[0][i] ** 2
  const base = bgmBuf ? 10 ** ((bgmDb + 5 - 10 * Math.log10(s / N + 1e-12)) / 20) : 0
  let duck = 1, env = 0
  for (let i = 0; i < N; i++) {
    env = Math.max(Math.abs(v[i]), env * 0.99994); const want = env > 0.02 ? 0.5 : 1; duck += (want - duck) * (want < duck ? 0.0006 : 0.00006)
    const fade = Math.min(1, i / (SR * 0.4), (N - i) / (SR * 1.6)), m = bgmBuf ? i % bgmBuf[0].length : 0
    for (let c = 0; c < 2; c++) out[c][i] = v[i] + fx[c][i] * 0.42 + (bgmBuf ? bgmBuf[c][m] * base * duck * fade : 0)
  }
  return { out, voice: v }
}
export function loudness(file) {
  const r = ff(['-i', file, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr, t = r.slice(r.lastIndexOf('Summary:'))
  const I = /I:\s+(-?[\d.]+|-inf) LUFS/.exec(t), P = /Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(t)
  if (!I) stop('音量を測れませんでした: ' + file)
  return { lufs: +I[1], peak: +P[1] }
}
