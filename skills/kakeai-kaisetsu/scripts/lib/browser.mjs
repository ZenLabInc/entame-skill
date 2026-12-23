// 画面を出さない Chrome を直接操作する(npm の部品は使わない。Node 22 以上に入っている WebSocket を使う)
import http from 'node:http'
import { fs, path, spawn, findChrome, stop, Stop, log, SKILL, tempDir, dropDir } from './util.mjs'
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2' }

export function serve(files, data) {
  const s = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]); let f = null
    if (u === '/data.json') { r.writeHead(200, { 'content-type': TYPE['.json'] }); return r.end(JSON.stringify(data())) }
    if (u.startsWith('/p/')) { f = path.resolve(SKILL, 'player', u.slice(3)); if (!f.startsWith(path.resolve(SKILL, 'player') + path.sep)) f = null }
    else if (u.startsWith('/f/')) f = files[+u.slice(3)]
    if (!f || !fs.existsSync(f)) { r.writeHead(404); return r.end() }
    r.writeHead(200, { 'content-type': TYPE[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r)
  })
  return new Promise(ok => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => { s.closeAllConnections?.(); s.close() } })))
}

const alive = new Set()
process.on('exit', () => { for (const p of alive) try { p.kill('SIGKILL') } catch {} })
for (const g of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(g, () => process.exit(130))
const sleep = ms => new Promise(r => setTimeout(r, ms))

export async function openPage(url, size) {               // 起動だけの失敗(Mac の署名の確認など、一時的なもの)は、新しいプロファイルでやり直す
  for (let i = 0; ; i++) {
    try { return await openOnce(url, size) } catch (e) {
      if (e instanceof Stop || e.page) throw e
      if (i >= 3) stop(`Chrome を 4 回試しても起動できませんでした。もう一度同じ命令を実行してください(作った声は使い回されます)。続くときは、パソコンの Chrome を更新するか、再起動してから実行します\n${e.message}`)
      log(`  Chrome の起動に失敗したので、${2 ** i} 秒待ってやり直します(${i + 1}/3): ${e.message.split('\n')[0]}`); await sleep(1000 * 2 ** i)
    }
  }
}
async function openOnce(url, { w = 1920, h = 1080 } = {}) {
  const exe = findChrome() || stop('Chrome が見つかりません。Google Chrome を入れるか、環境変数 CHROME_PATH に場所を書いてください')
  const prof = tempDir('kakeai-'), logf = path.join(prof, 'chrome.log'), fd = fs.openSync(logf, 'w')
  const p = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-features=MacAppCodeSignClone', '--disable-breakpad', '--disable-crash-reporter', '--disable-default-apps', '--disable-sync', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb', '--force-device-scale-factor=1', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', `--window-size=${w},${h}`, ...(process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', fd, fd] })
  fs.closeSync(fd); p.unref(); alive.add(p); let dead = null; p.on('error', e => { dead = e.message }); p.on('exit', c => { dead ??= `終了コード ${c}`; alive.delete(p) })
  let ws, id = 0; const wait = new Map(), errs = []
  const close = async () => {
    if (dead === null && ws?.readyState === 1) try { ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' })) } catch {}
    for (let i = 0; i < 30 && dead === null; i++) await sleep(50)
    if (dead === null) { p.kill('SIGKILL'); for (let i = 0; i < 20 && dead === null; i++) await sleep(50) }
    for (const f of wait.values()) clearTimeout(f.tm); wait.clear(); try { ws?.close() } catch {}
    dropDir(prof)
  }
  try {
    let port = 0; for (const t0 = Date.now(); !port;) {
      if (dead !== null || Date.now() - t0 > 40000) { let e = ''; try { e = fs.readFileSync(logf, 'utf8').slice(-500) } catch {} throw new Error((dead !== null ? `Chrome が起動できませんでした(${dead})` : 'Chrome が 40 秒たっても起動しません') + '\n' + e) }
      try { port = +fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0] } catch {} if (!port) await sleep(40)
    }
    let tgt; for (let i = 0; i < 100 && !tgt; i++) { try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page') } catch {} if (!tgt) await sleep(50) } if (!tgt) throw new Error('Chrome につながりません')
    ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((ok, ng) => { ws.onopen = ok; ws.onerror = () => ng(new Error('Chrome につながりません')) })
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const f = wait.get(d.id); wait.delete(d.id); f && (clearTimeout(f.tm), d.error ? f.ng(new Error(d.error.message)) : f.ok(d.result)) } else if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text) }
    ws.onclose = () => { for (const f of wait.values()) { clearTimeout(f.tm); f.ng(new Error('Chrome との接続が切れました')) } wait.clear() }
    const send = (method, params = {}, ms = 90000) => new Promise((ok, ng) => { const i = ++id; wait.set(i, { ok, ng, tm: setTimeout(() => { wait.delete(i); ng(new Error(`Chrome の返事がありません(${method})`)) }, ms) }); ws.send(JSON.stringify({ id: i, method, params })) })
    const run = async (js) => { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('画面のエラー: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value }
    await send('Page.enable'); await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url })
    for (const t0 = Date.now(); ;) { const v = await run('window.READY === true ? "ok" : (window.FAILED || "")').catch(() => ''); if (v === 'ok') break; if (v || Date.now() - t0 > 60000) throw Object.assign(new Error('画面を用意できませんでした: ' + (v || errs.join('\n') || '時間切れ')), { page: true }); await new Promise(r => setTimeout(r, 40)) }
    const shot = async (type = 'jpeg') => Buffer.from((await send('Page.captureScreenshot', type === 'png' ? { format: 'png' } : { format: 'jpeg', quality: 95, optimizeForSpeed: true })).data, 'base64')
    return { run, shot, close, errs }
  } catch (e) { await close(); throw e }
}
