// 音:元の声を変えずに効果音を足す・書き出したあとに確かめる / add sounds without touching the voice, then verify
import { run, probe, fmt } from './util.mjs'
import { SR } from './sfx.mjs'

const LAY = { mono: ['FC'], stereo: ['FL', 'FR'], '2.1': ['FL', 'FR', 'LFE'], quad: ['FL', 'FR', 'BL', 'BR'], '5.1': ['FL', 'FR', 'FC', 'LFE', 'BL', 'BR'], '5.1(side)': ['FL', 'FR', 'FC', 'LFE', 'SL', 'SR'], '7.1': ['FL', 'FR', 'FC', 'LFE', 'BL', 'BR', 'SL', 'SR'] }
async function astream(file) { return JSON.parse((await run('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_streams', '-of', 'json', file])).toString()).streams[0] || null }
export async function layoutOf(file) { const a = await astream(file), l = LAY[a.channel_layout] ? a.channel_layout : a.channels === 1 ? 'mono' : 'stereo'; return { layout: l, names: LAY[l], rate: +a.sample_rate || 48000 } }

async function pcm(file, from, dur, ch = null, rate = SR) { const b = await run('ffmpeg', ['-v', 'error', ...(from ? ['-ss', String(from)] : []), '-i', file, ...(dur ? ['-t', String(dur)] : []), '-map', '0:a:0', ...(ch ? ['-ac', String(ch)] : []), '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + Math.floor(b.length / 4) * 4)) }

export async function fitSfx(video, from, dur, fx) { // 声と重なって割れる所は、声ではなく効果音のほうを下げる / where the sum would clip, turn the effect down, never the voice
  const { names } = await layoutOf(video), n = names.length, v = await pcm(video, from, dur, n), hop = Math.round(SR * .01), N = Math.ceil(fx.length / hop), g = new Float32Array(N + 1).fill(1)
  for (let k = 0; k < N; k++) { let pv = 0, ps = 0; for (let i = k * hop; i < Math.min(fx.length, (k + 1) * hop); i++) { ps = Math.max(ps, Math.abs(fx[i])); for (let c = 0; c < n; c++) pv = Math.max(pv, Math.abs(v[i * n + c] || 0)) } if (ps > 0 && pv + ps > .9) g[k] = Math.max(.12, (.9 - pv) / ps) }
  const s = g.map((_, k) => Math.min(...g.subarray(Math.max(0, k - 3), k + 4))); for (let i = 0; i < fx.length; i++) { const k = Math.floor(i / hop), f = i / hop - k; fx[i] *= s[k] * (1 - f) + s[Math.min(N, k + 1)] * f }
  return fx
}

export async function verify(src, out, o) { // 元と書き出しを比べる / compare the source with the render
  const [p, q, a, b] = await Promise.all([probe(src), probe(out), astream(src), astream(out)]), rows = [], from = o?.from || 0, dur = o?.dur || p.duration
  const add = (name, x, y, ok) => rows.push([ok ? 'OK' : 'FAIL', name, x, y])
  add('大きさ size', `${p.w}x${p.h}`, `${q.w}x${q.h}`, p.w === q.w && p.h === q.h); add('コマ数 fps', fmt(p.fps, 3), fmt(q.fps, 3), Math.abs(p.fps - q.fps) < .01); add('長さ length', fmt(dur), fmt(q.duration), Math.abs(dur - q.duration) < .15)
  if (a) {
    add('音のチャンネル channels', a.channels, b ? b.channels : 0, !!b && a.channels === b.channels); add('音の細かさ rate', a.sample_rate, b ? b.sample_rate : 0, !!b && a.sample_rate === b.sample_rate)
    if (b && a.channels === b.channels) { // 効果音が鳴っていない所だけで、左右それぞれの大きさを比べる / per-channel level where no effect is playing
      const n = a.channels, X = await pcm(src, from, dur, null, 16000), Y = await pcm(out, 0, null, null, 16000), hop = 800, d = Array.from({ length: n }, () => [])
      for (let k = 0; (k + 1) * hop * n <= Math.min(X.length, Y.length); k++) { const t = k * hop / 16000; if (o?.quiet?.some(([x, y]) => t + .06 > x && t < y)) continue
        for (let c = 0; c < n; c++) { let e = 0, f = 0; for (let i = k * hop; i < (k + 1) * hop; i++) { e += X[i * n + c] ** 2; f += Y[i * n + c] ** 2 } if (e / hop > 1e-5) d[c].push(10 * Math.log10((f + 1e-12) / e)) } }
      for (let c = 0; c < n; c++) if (d[c].length > 5) { d[c].sort((x, y) => x - y); const m = d[c][Math.floor(d[c].length / 2)]; add(`声の大きさ voice level ch${c + 1}`, '0.0 dB', `${m >= 0 ? '+' : ''}${fmt(m, 1)} dB`, Math.abs(m) <= .5) }
    }
  }
  const ok = rows.every(r => r[0] === 'OK')
  return { ok, rows, text: `\n| 結果 | 書き出しの確認 / render check | 元 source | 出力 output |\n|---|---|---|---|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}` }
}
