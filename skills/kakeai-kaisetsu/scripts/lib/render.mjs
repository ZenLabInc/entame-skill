// 書き出し:動画を区切って並列に撮り、つないで、音を付け、できた mp4 を測り直す
import { Stop, fs, path, os, spawn, ff, probe, log, stop } from './util.mjs'
import { openPage } from './browser.mjs'
import { mix, bgm, readWav, writeWav, loudness, envelope, SR } from './audio.mjs'
export const FPS = 30

export function makeAudio(TL, S, voices, out) {
  const kind = S.doc.bgm ?? 'pop', b = kind === 'off' ? null : S.bgmFile ? (() => { const x = readWav(S.bgmFile); return [x, x] })() : bgm(kind, TL.dur)
  const m = mix({ dur: TL.dur, voices: S.engine === 'none' ? [] : TL.lines.map(l => ({ t: l.a, x: readWav(voices[l.i].file) })), sfx: TL.sfx, bgmBuf: b, bgmDb: S.doc.bgm_db ?? -21 })
  writeWav(path.join(out, 'voice.wav'), [m.voice]); const raw = path.join(out, 'mix_raw.wav'); let pk = 0; for (const c of m.out) for (const v of c) pk = Math.max(pk, Math.abs(v))
  const k = pk > 0.98 ? 0.98 / pk : 1; writeWav(raw, k === 1 ? m.out : m.out.map(c => c.map(v => v * k)))
  const L = loudness(raw); let g = -14 - L.lufs, f
  for (let i = 0; i < 4; i++) {
    f = path.join(out, 'mix.wav'); ff(['-v', 'error', '-i', raw, '-af', `volume=${g.toFixed(2)}dB,aresample=192000,alimiter=limit=${10 ** (-2 / 20)}:attack=4:release=60:level=false,aresample=48000`, '-c:a', 'pcm_s16le', f])
    const q = loudness(f); if (Math.abs(q.lufs + 14) < 0.2) break; g += -14 - q.lufs
  }
  fs.rmSync(raw); return f
}

export async function renderVideo(url, dur, file, { workers = 3, from = 0, to = dur, tmp }) {
  const A = Math.round(from * FPS), B = Math.round(to * FPS), n = B - A, w = Math.max(1, Math.min(workers, Math.ceil(n / 60))), parts = []
  let done = 0; const t0 = Date.now(); let last = t0
  const tick = () => { done++; if (Date.now() - last > 15000 || done === n) { last = Date.now(); const s = (last - t0) / 1000; log(`  書き出し ${Math.round(done / n * 100)}%(${done}/${n} コマ、${s.toFixed(0)} 秒${s > 8 && done > n * 0.05 && done < n ? `、残り約 ${Math.round(s / done * (n - done))} 秒` : ''})`) } }
  await Promise.all(Array.from({ length: w }, async (_, k) => {
    const a = A + Math.round(n * k / w), b = A + Math.round(n * (k + 1) / w), p = path.join(tmp, `part${k}.mp4`); parts[k] = p
    for (let tries = 0; ; tries++) {
      let pg, enc, local = 0
      try {
        pg = await openPage(url); enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-g', '60', '-threads', '2', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-r', String(FPS), p], { stdio: ['pipe', 'ignore', 'pipe'] })
        let err = ''; enc.stderr.on('data', d => err += d); enc.stdin.on('error', () => {}); const end = new Promise(r => enc.on('close', r))
        for (let i = a; i < b; i++) {
          await pg.run(`seekFrame(${i})`); const j = await pg.shot(); if (enc.exitCode !== null) throw new Error('ffmpeg が止まりました: ' + err)
          if (!enc.stdin.write(j)) await Promise.race([new Promise(r => enc.stdin.once('drain', r)), end]); local++; tick()
        }
        enc.stdin.end(); if (await end) throw new Error('ffmpeg が止まりました: ' + err)
        if (pg.errs.length) throw new Error('画面のエラー: ' + pg.errs[0]); break
      } catch (e) { done -= local; enc?.kill(); if (tries >= 2 || e instanceof Stop) throw e; log(`  区切り ${k + 1} をやり直します(${e.message.split('\n')[0]})`) } finally { await pg?.close() }
    }
  }))
  const list = path.join(tmp, 'list.txt'); fs.writeFileSync(list, parts.map(p => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'))
  ff(['-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', file]); return { frames: n, sec: (Date.now() - t0) / 1000, workers: w }
}

export function mux(video, audio, file, { from = 0, dur }) {
  const tmp = file + '.part.mp4'
  for (let cut = 0, i = 0; ; i++, cut += 0.7) {
    ff(['-v', 'error', '-i', video, '-ss', String(from), '-t', String(dur), '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...(cut ? ['-af', `volume=-${cut}dB`] : []), '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', tmp])
    const L = loudness(tmp); if (L.peak <= -0.8 || i >= 3) { fs.renameSync(tmp, file); return L }
  }
}
