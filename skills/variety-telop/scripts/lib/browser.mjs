// 画面を出さない Chrome を、npm の部品なしで直接動かす(Node 22 以上の WebSocket を使う)
// Drives headless Chrome over the DevTools protocol with no npm packages (uses the WebSocket built into Node 22+).
import http from 'node:http'
import { fs, path, spawn, findChrome, stop, Stop, log, SKILL, tempDir, dropDir } from './util.mjs'

const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpg': 'image/jpeg', '.png': 'image/png' }

// 手元だけで開く小さな配信(player/・字体のフォルダ・一時の絵) / local-only server for the player, a font folder and temp frames
export function serve({ fontDir = null, frameDir = null } = {}) {
  const roots = { p: path.join(SKILL, 'player'), f: fontDir, t: frameDir }
  const s = http.createServer((q, r) => {
    const m = /^\/([pft])\/(.+)$/.exec(decodeURIComponent(q.url.split('?')[0])); let f = null
    if (m && roots[m[1]]) { const root = path.resolve(roots[m[1]]); f = path.resolve(root, m[2]); if (!f.startsWith(root + path.sep)) f = null }
    if (!f || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end() }
    r.writeHead(200, { 'content-type': TYPE[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }); fs.createReadStream(f).pipe(r)
  })
  return new Promise(ok => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => { s.closeAllConnections?.(); s.close() } })))
}

const alive = new Set()
process.on('exit', () => { for (const p of alive) try { p.kill('SIGKILL') } catch {} })
for (const g of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(g, () => process.exit(130))
const sleep = ms => new Promise(r => setTimeout(r, ms))

export async function openPage(url, size) { // 起動の一時的な失敗は、やり直す / retry transient launch failures
  if (typeof WebSocket === 'undefined') stop('Node 22 以上が要ります / Node 22 or newer is required (node -v)')
  for (let i = 0; ; i++) {
    try { return await openOnce(url, size) } catch (e) {
      if (e instanceof Stop || e.page || i >= 2) throw e
      log(`  Chrome の起動をやり直します / retrying Chrome launch (${i + 1}/2): ${e.message.split('\n')[0]}`); await sleep(1000 * 2 ** i)
    }
  }
}

async function openOnce(url, { w = 1920, h = 1080, scale = 1 } = {}) {
  const exe = findChrome() || stop('Chrome が見つかりません。Google Chrome を入れるか、環境変数 CHROME_PATH に場所を書いてください / Chrome not found. Install Google Chrome or set CHROME_PATH')
  const prof = tempDir('variety-telop-'), logf = path.join(prof, 'chrome.log'), fd = fs.openSync(logf, 'w')
  // partial-raster・tile・raster-threads・lcd-text:画面を小さな板に分けて、変わった所だけ並列で塗り直すのをやめる(塗る順で字の縁の画素がわずかに変わり、毎回同じ絵にならないため)
  // Paint the whole frame at once in one thread: partial, tiled, parallel repaint changed a few edge pixels from run to run
  const p = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-features=MacAppCodeSignClone', '--disable-breakpad', '--disable-crash-reporter', '--disable-default-apps', '--disable-sync', '--mute-audio', '--disable-gpu', '--disable-partial-raster', '--default-tile-width=4096', '--default-tile-height=4096', '--num-raster-threads=1', '--disable-lcd-text', '--hide-scrollbars', '--force-color-profile=srgb', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', `--window-size=${w},${h}`, 'about:blank'], { stdio: ['ignore', fd, fd] })
  fs.closeSync(fd); alive.add(p); let dead = null; p.on('error', e => { dead = e.message }); p.on('exit', c => { dead ??= `exit ${c}`; alive.delete(p) })
  let ws, id = 0; const wait = new Map(), errs = []
  const close = async () => {
    if (dead === null && ws?.readyState === 1) try { ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' })) } catch {}
    for (let i = 0; i < 40 && dead === null; i++) await sleep(50)
    if (dead === null) { p.kill('SIGKILL'); for (let i = 0; i < 20 && dead === null; i++) await sleep(50) }
    for (const f of wait.values()) clearTimeout(f.tm); wait.clear(); try { ws?.close() } catch {}
    dropDir(prof)
  }
  try {
    let port = 0
    for (const t0 = Date.now(); !port;) {
      if (dead !== null || Date.now() - t0 > 40000) { let e = ''; try { e = fs.readFileSync(logf, 'utf8').slice(-500) } catch {} throw new Error((dead !== null ? `Chrome が起動できませんでした / Chrome failed to start (${dead})` : 'Chrome が 40 秒たっても起動しません / Chrome did not start in 40 s') + '\n' + e) }
      try { port = +fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0] } catch {}
      if (!port) await sleep(40)
    }
    let tgt; for (let i = 0; i < 100 && !tgt; i++) { try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page') } catch {} if (!tgt) await sleep(50) }
    if (!tgt) throw new Error('Chrome につながりません / cannot connect to Chrome')
    ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((ok, ng) => { ws.onopen = ok; ws.onerror = () => ng(new Error('Chrome につながりません / cannot connect to Chrome')) })
    ws.onmessage = m => {
      const d = JSON.parse(m.data)
      if (d.id) { const f = wait.get(d.id); wait.delete(d.id); f && (clearTimeout(f.tm), d.error ? f.ng(new Error(d.error.message)) : f.ok(d.result)) }
      else if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text)
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errs.push('console.error: ' + d.params.args.map(a => a.value ?? a.description ?? '').join(' '))
    }
    ws.onclose = () => { for (const f of wait.values()) { clearTimeout(f.tm); f.ng(new Error('Chrome との接続が切れました / lost connection to Chrome')) } wait.clear() }
    const send = (method, params = {}, ms = 90000) => new Promise((ok, ng) => { const i = ++id; wait.set(i, { ok, ng, tm: setTimeout(() => { wait.delete(i); ng(new Error(`Chrome の返事がありません / no reply from Chrome (${method})`)) }, ms) }); ws.send(JSON.stringify({ id: i, method, params })) })
    const evalJs = async js => { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Object.assign(new Error('画面のエラー / page error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)), { page: true }); return r.result.value }
    await send('Page.enable'); await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: false })
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }) // 透明の背景 / transparent background
    await send('Page.navigate', { url })
    for (const t0 = Date.now(); ;) {
      const v = await evalJs('window.READY === true ? "ok" : ""').catch(() => '')
      if (v === 'ok') break
      if (errs.length || Date.now() - t0 > 30000) throw Object.assign(new Error('画面を用意できませんでした / page did not load: ' + (errs.join('\n') || 'timeout')), { page: true })
      await sleep(40)
    }
    const shot = async (type = 'png', clip) => Buffer.from((await send('Page.captureScreenshot', type === 'png' ? { format: 'png', optimizeForSpeed: true, ...(clip ? { clip } : {}) } : { format: 'jpeg', quality: 90, optimizeForSpeed: true })).data, 'base64')
    return { run: evalJs, shot, close, errs, send }
  } catch (e) { await close(); throw e }
}

// 字体のフォルダの中身を @font-face にする / turn a folder of font files into font faces
export function fontFaces(fontDir, base) {
  if (!fontDir) return []
  if (!fs.existsSync(fontDir)) stop(`字体のフォルダがありません / font folder not found: ${fontDir}`)
  const out = []
  for (const f of fs.readdirSync(fontDir)) {
    if (!/\.(ttf|otf|woff2?)$/i.test(f)) continue
    // ファイル名から字体の名前を作る: "DelaGothicOne-Regular.ttf" → "Dela Gothic One" / family name from the file name
    const stem = f.replace(/\.[^.]+$/, '').replace(/[-_](Regular|Bold|Black|ExtraBold|Heavy|Medium|SemiBold|Light|Thin|VariableFont.*|\[.*\])$/i, '').replace(/\[.*\]$/, '')
    const family = stem.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/([0-9])([A-Za-z])/g, '$1$2').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim()
    const wm = /[-_](Thin|Light|Regular|Medium|SemiBold|Bold|ExtraBold|Black|Heavy)\./i.exec(f), W = { thin: 100, light: 300, regular: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900, heavy: 900 }
    out.push({ family, url: `${base}/f/${encodeURIComponent(f)}`, weight: wm && !/One$/.test(family) ? String(W[wm[1].toLowerCase()]) : '100 900', file: f })
  }
  return out
}
