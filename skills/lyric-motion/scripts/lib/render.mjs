// 書き出し:カットの切れ目で区切って並列に撮り、つないで音を付ける。前に撮った区切りは使い回す
import { Stop, fs, path, os, spawn, ff, probe, log, sha, SKILL } from './util.mjs'
import { openPage } from './browser.mjs'

function chunks(D, F, from, to) { // 3 秒くらいずつ、カットの頭で区切る
  const out = []; let a = Math.round(from * F); const B = Math.round(to * F)
  for (const c of [...D.cuts.map(c => Math.ceil(c.a * F - 1e-6)), B]) if (c > a && c <= B && (c - a >= F * 2.5 || c === B)) { for (let s = a; s < c; s += F * 8) out.push([s, Math.min(c, s + F * 8)]); a = c }
  return out
}
export async function renderVideo(url, D, page, size, file, { workers, from = 0, to, cache, crf = 17 }) {
  const F = D.fps || 30, code = ['engine.js', 'layouts.js', 'index.html'].map(f => fs.readFileSync(path.join(SKILL, 'player', f), 'utf8')).join(''); fs.mkdirSync(cache, { recursive: true })
  const L = chunks(D, F, from, to).map(([a, b]) => { const near = D.cuts.filter((c, i) => c.b > a / F - .1 && c.a < b / F + .1 || D.cuts[i + 1]?.b > a / F - .1 && D.cuts[i + 1]?.a < b / F); return { a, b, f: path.join(cache, sha(JSON.stringify([code, near, page.world, page.grain, page.blur, F, size, a, b, crf, page.beats[0], page.beats.length])) + '.mp4') } })
  const todo = L.filter(c => !fs.existsSync(c.f)), n = todo.reduce((s, c) => s + c.b - c.a, 0), w = Math.max(1, Math.min(workers, todo.length)), t0 = Date.now(); let done = 0, last = t0; if (L.length > todo.length) log(`  変わっていない ${L.length - todo.length} 区切りは前のものを使います`)
  const q = [...todo]; await Promise.all(Array.from({ length: todo.length ? w : 0 }, async () => {
    let pg = null, tries = 0
    try {
      while (q.length) {
        const c = q.shift(), tmp = c.f + '.part.mp4'; let local = 0, enc
        try {
          pg ??= await openPage(`${url}/p/index.html?w=${size.w}&h=${size.h}`, size)
          enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(F), '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-g', String(F * 2), '-threads', '2', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-r', String(F), tmp], { stdio: ['pipe', 'ignore', 'pipe'] })
          let err = ''; enc.stderr.on('data', d => err += d); enc.stdin.on('error', () => {}); const end = new Promise(r => enc.on('close', r))
          for (let i = c.a; i < c.b; i++) {
            await pg.run(`seekFrame(${i})`); const j = await pg.shot(); if (enc.exitCode !== null) throw new Error('ffmpeg が止まりました: ' + err)
            if (!enc.stdin.write(j)) await Promise.race([new Promise(r => enc.stdin.once('drain', r)), end]); local++; done++
            if (Date.now() - last > 15000) { last = Date.now(); const s = (last - t0) / 1000; log(`  書き出し ${Math.round(done / n * 100)}%(${s.toFixed(0)} 秒、残り約 ${Math.round(s / done * (n - done))} 秒)`) }
          }
          enc.stdin.end(); if (await end) throw new Error('ffmpeg が止まりました: ' + err); if (pg.errs.length) throw new Error('画面のエラー: ' + pg.errs[0]); fs.renameSync(tmp, c.f)
        } catch (e) { done -= local; enc?.kill(); fs.rmSync(tmp, { force: true }); await pg?.close(); pg = null; if (++tries > 3 || e instanceof Stop) throw e; log(`  1 区切りをやり直します(${e.message.split('\n')[0]})`); q.push(c) }
      }
    } finally { await pg?.close() }
  }))
  const list = path.join(cache, `list-${process.pid}.txt`); fs.writeFileSync(list, L.map(c => `file '${c.f.replace(/'/g, "'\\''")}'`).join('\n')); ff(['-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', file]); fs.rmSync(list)
  const old = Date.now() - 7 * 864e5; for (const f of fs.readdirSync(cache)) { const p = path.join(cache, f); if (fs.statSync(p).mtimeMs < old) fs.rmSync(p) }
  return { frames: L.at(-1).b - L[0].a, fresh: n, sec: (Date.now() - t0) / 1000, workers: w }
}
export function mux(video, song, file, { from = 0, dur }) {
  const tmp = file + '.part.mp4'; ff(['-v', 'error', '-i', video, '-ss', String(from), '-t', String(dur), '-i', song, '-map', '0:v', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', tmp]); fs.renameSync(tmp, file); return probe(file)
}
