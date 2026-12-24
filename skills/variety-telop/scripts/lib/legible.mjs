// 背景の上で読めるかを、実際の絵で測る。スマホで見る大きさ(短い辺 240px。横の動画を縦持ちで見る幅)に縮め、字の塗りと、そのすぐ外の輪の色の差を見る
// Measures real pixels: shrink the frame to phone size (short side 240 px), then compare the glyph fill with the ring right around it.
import { run, path, fs } from './util.mjs'

export const READ = { warn: 4.5, fail: 2.4, diff: 70, big: 30 } // 差 ÷ ばらつき、と、差そのもの(0〜441) / separation and raw color distance. big px より大きい字は、そのぶん甘く見る / larger text gets slack

export async function legible(ctx, video, only = null) {
  const out = [], short = Math.min(ctx.W, ctx.H), k = 240 / short, bg = path.join(ctx.frameDir, 'lg.jpg'), A = path.join(ctx.frameDir, 'la.png'), B = path.join(ctx.frameDir, 'lb.png')
  for (const it of ctx.info.items) {
    if (it.type !== 'text' || (only && !only.includes(it.i))) continue
    const a = it.start + it.inDur + .05, b = it.end - it.outDur - .05, ts = b - a > .5 ? [a + (b - a) * .15, a + (b - a) * .8] : [Math.max(it.start + .05, (Math.min(a, b) + b) / 2)]
    let worst = null
    for (const t of ts) {
      const S = ctx.scale, pad = it.em * .3, x = Math.max(0, Math.floor(it.rect[0] - pad)), y = Math.max(0, Math.floor(it.rect[1] - pad)), w = Math.min(ctx.cw - x, Math.ceil(it.rect[2] + pad * 2)), h = Math.min(ctx.ch - y, Math.ceil(it.rect[3] + pad * 2)); if (w < 8 || h < 8) continue
      const clip = { x, y, width: w, height: h, scale: 1 }, w2 = Math.max(4, Math.round(w * S * k)), h2 = Math.max(4, Math.round(h * S * k))
      await run('ffmpeg', ['-v', 'error', '-y', '-ss', t.toFixed(3), '-i', video, '-frames:v', '1', '-q:v', '3', bg])
      await ctx.page.run(`Telop.background(${JSON.stringify(`${ctx.srv.url}/t/lg.jpg?${it.i}-${t}`)})`); await ctx.page.run(`Telop.seek(${t})`)
      fs.writeFileSync(A, await ctx.page.shot('png', clip)); await ctx.page.run(`Telop.mask(${it.i})`); fs.writeFileSync(B, await ctx.page.shot('png', clip)); await ctx.page.run('Telop.mask(null)')
      const px = await run('ffmpeg', ['-v', 'error', '-i', A, '-i', B, '-filter_complex', `[0:v]format=rgb24,scale=${w2}:${h2}:flags=area[a];[1:v]format=rgba,alphaextract,scale=${w2}:${h2}:flags=area,format=rgb24[b];[a][b]vstack`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 })
      const m = measure(px, w2, h2, it.em * S * k); if (m && (!worst || m.sep < worst.sep)) worst = { ...m, t }
    }
    if (worst) out.push({ i: it.i, ...worst, raw: worst.sep, sep: Math.round(worst.sep * Math.max(1, it.em * ctx.scale * k / READ.big) * 100) / 100 })
  }
  await ctx.page.run('Telop.background(null)')
  return out
}

function measure(px, w, h, em) { // 字の幅ぶんのます目ごとに測り、悪いほうから 1/4 の所を取る / per cell of one character, then the lower quartile
  const N = w * h, M = new Float32Array(N), r = Math.max(2, Math.ceil(em * .17)); for (let i = 0; i < N; i++) M[i] = px[(N + i) * 3] / 255
  // 字の縁からの近さで、3 つの輪に分ける。どれか 1 つでも、色がそろっていて字と差があれば読める / three bands around the glyph; one clean contrasting band is enough
  const B = [[0, .07], [.05, .12], [.1, .17]].map(([a, b]) => [em * a, Math.max(em * b, em * a + 1.05)])
  const cell = Math.max(6, Math.round(em * 1.1)), res = []
  for (let cy = 0; cy < h; cy += cell) for (let cx = 0; cx < w; cx += cell) {
    const F = [], G = [[], [], []]
    for (let y = cy; y < Math.min(h, cy + cell); y++) for (let x = cx; x < Math.min(w, cx + cell); x++) {
      const i = y * w + x, v = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]
      if (M[i] > .5) { F.push(v); continue }
      if (M[i] > .25) continue
      let near = 99; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && M[Y * w + X] > .5) near = Math.min(near, Math.hypot(a, b) - .5) }
      B.forEach(([p, q], k) => { if (near >= p && near < q) G[k].push(v) })
    }
    if (F.length < Math.max(4, em * em * .03)) continue
    const mean = L => [0, 1, 2].map(c => L.reduce((s, v) => s + v[c], 0) / L.length), f = mean(F); let best = null
    for (const L of G) { if (L.length < Math.max(4, em * em * .03)) continue
      const g = mean(L), d = f.map((v, c) => v - g[c]), len = Math.hypot(...d) || 1, u = d.map(v => v / len)
      const sd = (Q, m) => Math.sqrt(Q.reduce((s, v) => { const p = (v[0] - m[0]) * u[0] + (v[1] - m[1]) * u[1] + (v[2] - m[2]) * u[2]; return s + p * p }, 0) / Q.length)
      const q = { sep: len / Math.sqrt((sd(F, f) ** 2 + sd(L, g) ** 2) / 2 + 36), diff: len }; if (!best || q.sep > best.sep) best = q }
    if (best) res.push(best)
  }
  if (!res.length) return null
  res.sort((a, b) => a.sep - b.sep); const q = res[Math.floor(res.length / 4)], ds = res.map(r => r.diff).sort((a, b) => a - b)
  return { sep: Math.round(q.sep * 100) / 100, diff: Math.round(ds[Math.floor(ds.length / 4)]) }
}
