// 共通の道具 / shared helpers
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

export { fs, os, path, spawn, spawnSync }
export const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const DATA = createRequire(import.meta.url)(path.join(SKILL, 'player', 'styles.js'))

export class Stop extends Error {}
export const stop = m => { throw new Stop(m) }
export const log = (...a) => process.stderr.write(a.join(' ') + '\n')

export function findChrome() {
  const env = process.env.CHROME_PATH
  if (env && fs.existsSync(env)) return env
  const list = process.platform === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser']
    : process.platform === 'win32'
      ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap(d => [path.join(d, 'Google/Chrome/Application/chrome.exe'), path.join(d, 'Microsoft/Edge/Application/msedge.exe')])
      : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/usr/bin/microsoft-edge']
  return list.find(f => fs.existsSync(f)) || null
}
export const tempDir = pre => fs.mkdtempSync(path.join(os.tmpdir(), pre))
export const dropDir = d => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }) } catch {} }

export function run(cmd, args, opt = {}) { // 外の命令を動かして、出力を受け取る / run a command and collect its output
  return new Promise((ok, ng) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opt }), out = [], err = []
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => { err.push(d); if (err.length > 400) err.splice(0, 200) })
    p.on('error', e => ng(e.code === 'ENOENT' ? new Stop(`${cmd} が見つかりません / ${cmd} not found. Install it first (macOS: brew install ffmpeg, Windows: winget install Gyan.FFmpeg)`) : e))
    p.on('close', c => c === 0 ? ok(Buffer.concat(out)) : ng(new Error(`${cmd} が失敗しました (exit ${c})\n` + Buffer.concat(err).toString().slice(-1500))))
  })
}

export async function probe(file) { // 動画の大きさ・長さ・音の有無 / size, duration, fps, has audio
  if (!fs.existsSync(file)) stop(`動画がありません / video not found: ${file}`)
  const j = JSON.parse((await run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file])).toString())
  const v = j.streams.find(s => s.codec_type === 'video'); if (!v) stop(`映像が入っていません / no video stream: ${file}`)
  const a = j.streams.find(s => s.codec_type === 'audio')
  let w = v.width, h = v.height
  const rot = Math.abs(+(v.side_data_list?.find(s => s.rotation != null)?.rotation ?? v.tags?.rotate ?? 0))
  if (rot === 90 || rot === 270) [w, h] = [h, w]
  const [n, d] = (v.avg_frame_rate && v.avg_frame_rate !== '0/0' ? v.avg_frame_rate : v.r_frame_rate || '30/1').split('/').map(Number)
  return { w, h, fps: d ? n / d : 30, fpsStr: d ? `${n}/${d}` : '30', duration: +(j.format.duration || v.duration || 0), audio: !!a, frames: +v.nb_frames || 0 }
}

export function args(argv, bools = []) { // 命令の引数を読む / parse CLI arguments
  const o = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) { const k = a.slice(2); if (bools.includes(k) || i + 1 >= argv.length || argv[i + 1].startsWith('--')) o[k] = true; else o[k] = argv[++i] }
    else if (a === '-o') o.out = argv[++i]
    else o._.push(a)
  }
  return o
}
export const readJson = f => { if (!fs.existsSync(f)) stop(`ファイルがありません / file not found: ${f}`); try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { stop(`JSON として読めません / invalid JSON: ${f}\n${e.message}`) } }
export const fmt = (v, n = 2) => (Math.round(v * 10 ** n) / 10 ** n).toFixed(n)
