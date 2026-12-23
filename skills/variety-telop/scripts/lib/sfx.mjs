// 効果音を計算で作る(音のファイルは持たない。全部このコードが生む波形)
// Sound effects synthesized from scratch. No audio files are shipped; every waveform is computed here.
export const SR = 48000
const TAU = Math.PI * 2
function seeded(s) { return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 * 2 - 1 } }

// 部品 / building blocks
function make(dur, fn) { const n = Math.round(dur * SR), a = new Float32Array(n); fn(a, n); return a }
function tone(a, { f0, f1 = f0, t0 = 0, dur, gain = 1, shape = 'sine', att = .004, curve = 4, vib = 0, vibHz = 6 }) { // 音程が f0 → f1 へ動く音 / pitch glide
  const s = Math.round(t0 * SR), n = Math.min(a.length - s, Math.round(dur * SR)); let ph = 0
  for (let i = 0; i < n; i++) {
    const p = i / n, t = i / SR, f = f0 * Math.pow(f1 / f0, p) * (1 + vib * Math.sin(TAU * vibHz * t)); ph += TAU * f / SR
    const w = shape === 'sine' ? Math.sin(ph) : shape === 'tri' ? Math.asin(Math.sin(ph)) * (2 / Math.PI) : shape === 'saw' ? ((ph / TAU) % 1) * 2 - 1 : Math.sign(Math.sin(ph)) * .7
    a[s + i] += w * gain * Math.min(1, t / att) * Math.exp(-curve * p) * Math.min(1, (n - i) / (SR * .004))
  }
}
function noise(a, { t0 = 0, dur, gain = 1, lp0 = 8000, lp1 = lp0, hp = 0, att = .002, curve = 5, seed = 1 }) { // 色を付けた雑音 / filtered noise
  const s = Math.round(t0 * SR), n = Math.min(a.length - s, Math.round(dur * SR)), r = seeded(seed); let y = 0, hy = 0, hx = 0
  const kh = hp > 0 ? Math.exp(-TAU * hp / SR) : 0
  for (let i = 0; i < n; i++) {
    const p = i / n, k = 1 - Math.exp(-TAU * (lp0 * Math.pow(lp1 / lp0, p)) / SR); y += k * (r() - y)
    let v = y; if (hp > 0) { hy = kh * (hy + v - hx); hx = v; v = hy }
    a[s + i] += v * gain * Math.min(1, (i / SR) / att) * Math.exp(-curve * p) * Math.min(1, (n - i) / (SR * .004))
  }
}

// 名前 → 波形 / name → waveform
export const SFX = {
  pashi: () => make(.22, a => { noise(a, { dur: .16, gain: 1.5, lp0: 9000, lp1: 2500, hp: 900, curve: 9 }); tone(a, { f0: 420, f1: 180, dur: .09, gain: .5, curve: 8 }) }),
  don: () => make(.7, a => { tone(a, { f0: 150, f1: 42, dur: .6, gain: 1.25, curve: 5 }); noise(a, { dur: .12, gain: .9, lp0: 2500, lp1: 300, curve: 9 }); tone(a, { f0: 75, f1: 38, dur: .65, gain: .6, shape: 'tri', curve: 4 }) }),
  dodon: () => make(1.0, a => { for (const [t, g] of [[0, .9], [.16, 1.2]]) { tone(a, { f0: 170, f1: 55, t0: t, dur: .55, gain: g, curve: 5.5 }); noise(a, { t0: t, dur: .08, gain: .8 * g, lp0: 3000, lp1: 400, curve: 9 }) } }),
  zuba: () => make(.5, a => { noise(a, { dur: .4, gain: 1.3, lp0: 12000, lp1: 700, hp: 300, curve: 6 }); tone(a, { f0: 220, f1: 50, dur: .35, gain: .9, curve: 6 }) }),
  shu: () => make(.3, a => { noise(a, { dur: .28, gain: 1.2, lp0: 900, lp1: 9000, hp: 500, att: .08, curve: 2.5 }) }),
  pon: () => make(.25, a => { tone(a, { f0: 520, f1: 980, dur: .07, gain: .9, curve: 2 }); tone(a, { f0: 980, f1: 900, t0: .06, dur: .16, gain: .7, curve: 7 }) }),
  boyon: () => make(.55, a => { tone(a, { f0: 180, f1: 420, dur: .5, gain: .9, curve: 3.5, vib: .22, vibHz: 13 }); tone(a, { f0: 360, f1: 840, dur: .5, gain: .25, curve: 4.5, vib: .22, vibHz: 13 }) }),
  hate: () => make(.45, a => { tone(a, { f0: 330, f1: 330, dur: .12, gain: .7, shape: 'tri', curve: 3 }); tone(a, { f0: 392, f1: 660, t0: .13, dur: .3, gain: .8, shape: 'tri', curve: 3 }) }),
  kira: () => make(.9, a => { [1568, 2093, 2637, 3136, 4186].forEach((f, i) => { tone(a, { f0: f, t0: i * .055, dur: .55, gain: .34, curve: 6 }); tone(a, { f0: f * 2.01, t0: i * .055, dur: .3, gain: .1, curve: 8 }) }) }),
  poron: () => make(.8, a => { [784, 988, 1175].forEach((f, i) => { tone(a, { f0: f, t0: i * .09, dur: .6, gain: .45, curve: 6 }); tone(a, { f0: f * 4, t0: i * .09, dur: .12, gain: .1, curve: 9 }) }) }),
  pi: () => make(.16, a => { tone(a, { f0: 1320, dur: .13, gain: .45, curve: 3 }); tone(a, { f0: 2640, dur: .08, gain: .1, curve: 5 }) }),
  shakin: () => make(.7, a => { noise(a, { dur: .09, gain: .7, lp0: 14000, lp1: 6000, hp: 3000, curve: 6 }); [2217, 3323, 4699, 6271, 7919].forEach((f, i) => tone(a, { f0: f, f1: f * .995, t0: .03, dur: .62, gain: .22 / (1 + i * .3), curve: 5 + i })) }),
  shun: () => make(.7, a => { tone(a, { f0: 620, f1: 240, dur: .65, gain: .6, shape: 'tri', curve: 2.5, vib: .012, vibHz: 5 }) }),
  hyuu: () => make(1.3, a => { tone(a, { f0: 370, f1: 300, dur: 1.25, gain: .4, att: .3, curve: 1.6, vib: .03, vibHz: 4.5 }); tone(a, { f0: 523, f1: 440, dur: 1.25, gain: .28, att: .35, curve: 1.6, vib: .03, vibHz: 5.3 }); noise(a, { dur: 1.2, gain: .25, lp0: 700, lp1: 1500, hp: 300, att: .4, curve: 1.5, seed: 7 }) }),
  gogo: () => make(.9, a => { noise(a, { dur: .85, gain: 2.2, lp0: 160, lp1: 90, att: .05, curve: 2.2, seed: 3 }); tone(a, { f0: 55, f1: 48, dur: .85, gain: .7, shape: 'saw', att: .03, curve: 2.4, vib: .05, vibHz: 17 }) }),
  gaan: () => make(1.3, a => { for (const f of [65.4, 98, 155.6, 185]) { tone(a, { f0: f, dur: 1.25, gain: .55, shape: 'tri', curve: 3 }); tone(a, { f0: f * 2, dur: .9, gain: .22, curve: 4.5 }) } noise(a, { dur: .05, gain: .6, lp0: 2000, lp1: 500, curve: 6 }) }),
  pafu: () => make(.5, a => { tone(a, { f0: 370, dur: .16, gain: .5, shape: 'saw', att: .015, curve: 1.2 }); tone(a, { f0: 277, t0: .19, dur: .28, gain: .55, shape: 'saw', att: .015, curve: 2 }) ; let y = 0; for (let i = 0; i < a.length; i++) { y += .25 * (a[i] - y); a[i] = y * 1.6 } }),
  puru: () => make(.6, a => { tone(a, { f0: 300, f1: 340, dur: .55, gain: .7, curve: 2.2, vib: .12, vibHz: 22 }); for (let i = 0; i < a.length; i++) a[i] *= .6 + .4 * Math.sin(TAU * 22 * i / SR) })
}
export const SFX_NAMES = Object.keys(SFX)

// 時刻に合わせて 1 本にまとめる / lay sounds on a timeline → Float32Array (mono)
export function mixTrack(events, duration, gain = .5) {
  const out = new Float32Array(Math.ceil((duration + .2) * SR)), cache = {}
  for (const e of events) {
    if (!SFX[e.name]) continue
    const w = cache[e.name] ||= SFX[e.name](), s = Math.round(Math.max(0, e.t) * SR), g = gain * (e.gain ?? 1)
    for (let i = 0; i < w.length && s + i < out.length; i++) out[s + i] += w[i] * g
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.1) / 1.1 // やわらかく頭を抑える / soft limit
  return out
}
export function wav(f32) { // 16bit モノラルの WAV / 16-bit mono WAV
  const n = f32.length, b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f32[i])) * 32767), 44 + i * 2)
  return b
}
