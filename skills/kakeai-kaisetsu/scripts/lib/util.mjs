// 共通の小さな道具(外のライブラリは使わない。Node 22 以上だけで動く)
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'
import { spawn, spawnSync } from 'node:child_process'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'

export const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export class Stop extends Error {}
export const stop = m => { throw new Stop(m) }
export const log = (...a) => console.error(...a)
export const sha = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16)
export const readJson = f => {
  let s; try { s = fs.readFileSync(f, 'utf8') } catch { stop(`ファイルが見つかりません: ${f}`) }
  try { return JSON.parse(s.replace(/^\uFEFF/, '')) } catch (e) {
    const p = /position (\d+)/.exec(e.message)
    const near = p ? `(${s.slice(0, +p[1]).split('\n').length} 行目のあたり: …${s.slice(Math.max(0, p[1] - 30), +p[1] + 20).replace(/\n/g, '⏎')}…)` : ''
    stop(`JSON の書き方がまちがっています: ${f} ${e.message}${near}`)
  }
}
export const writeJson = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1)) }
export const has = c => { const r = spawnSync(c, ['-version'], { stdio: 'ignore' }); return !r.error }
export function ff(args, opt = {}) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 28, ...opt })
  if (r.error) stop('ffmpeg が見つかりません。SKILL.md の「入れる物」を見て入れてください')
  if (r.status) throw new Error('ffmpeg が失敗しました: ' + String(r.stderr).split('\n').slice(-8).join('\n'))
  return r
}
export function probe(f) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,r_frame_rate,duration,nb_frames', '-of', 'json', f], { encoding: 'utf8' })
  if (r.error || r.status) stop(`ffprobe で読めません: ${f}`)
  return JSON.parse(r.stdout)
}
export function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const h = os.homedir(), L = process.env.LOCALAPPDATA || '', P = process.env['PROGRAMFILES'] || 'C:\\Program Files', P8 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)'
  const c = process.platform === 'darwin'
    ? ['/Applications', h + '/Applications'].flatMap(d => ['Google Chrome', 'Chromium', 'Microsoft Edge'].map(n => `${d}/${n}.app/Contents/MacOS/${n}`))
    : process.platform === 'win32'
      ? [P, P8, L].flatMap(d => [`${d}\\Google\\Chrome\\Application\\chrome.exe`, `${d}\\Microsoft\\Edge\\Application\\msedge.exe`])
      : ['/usr/bin', '/usr/local/bin', '/snap/bin', '/opt/google/chrome'].flatMap(d => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'chrome'].map(n => `${d}/${n}`))
  return c.find(f => fs.existsSync(f)) || null
}
const temps = new Set()
export const tempDir = k => { const d = fs.mkdtempSync(path.join(os.tmpdir(), k)); temps.add(d); return d }
export const dropDir = d => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); temps.delete(d) } catch {} }
process.on('exit', () => { for (const d of temps) dropDir(d) })
export { fs, path, os, spawn, spawnSync }
