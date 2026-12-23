// Chrome を裏で開いて操作する小さな道具(依存なし。Node 22 以上の WebSocket を使う)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const PLACES = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function openChrome() {
  if (typeof WebSocket === 'undefined') throw new Error('Node 22 以上が必要 / needs Node 22+');
  const exe = PLACES.find(p => p && existsSync(p)); if (!exe) throw new Error('Chrome が見つからない。環境変数 CHROME に場所を書く / set CHROME to your Chrome or Edge path');
  const dir = mkdtempSync(join(tmpdir(), 'overlay-chrome-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 150 && !(existsSync(portFile) && readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
  const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`); await new Promise((ok, ng) => { ws.onopen = ok; ws.onerror = ng; });
  let id = 0; const wait = new Map(), hear = new Set();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); } else hear.forEach(f => f(d)); };
  const send = (method, params = {}, sessionId) => new Promise((ok, ng) => { wait.set(++id, [ok, ng]); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  async function page(w = 1920, h = 1080, mobile = false) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const errors = [], s = (m, p) => send(m, p, sessionId);
    hear.add(d => { if (d.sessionId !== sessionId) return; if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value || a.description).join(' ')); if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(d.params.entry.text + ' ' + (d.params.entry.url || '')); });
    await s('Page.enable'); await s('Runtime.enable'); await s('Log.enable');
    await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); await s('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const run = async e => { const r = await s('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    return {
      s, run, errors,
      async go(url) { await s('Page.navigate', { url }); for (let i = 0; i < 100; i++) { await sleep(60); if (await run('document.readyState==="complete" && document.documentElement.dataset.ready==="1"').catch(() => 0)) return; } throw new Error('画面が出ない / not ready: ' + url + ' ' + errors.join(' | ')); },
      shot: async (o = {}) => Buffer.from((await s('Page.captureScreenshot', { format: 'png', ...o })).data, 'base64'),
      close: () => send('Target.closeTarget', { targetId })
    };
  }
  return { page, send, async close() { try { await send('Browser.close'); } catch { } ws.close(); await new Promise(r => { if (proc.exitCode !== null) return r(); proc.once('exit', r); setTimeout(() => { proc.kill(); r(); }, 3000); }); await sleep(200); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
}

// PNG(8bit の RGB か RGBA)を読む。clear=完全に透明な割合、solid=完全に不透明な割合、at=透明度、rgb=色
export function alphaOf(png) {
  let p = 8, w, h, ct; const idat = [];
  while (p < png.length) { const n = png.readUInt32BE(p), t = png.toString('ascii', p + 4, p + 8); if (t === 'IHDR') { w = png.readUInt32BE(p + 8); h = png.readUInt32BE(p + 12); ct = png[p + 17]; } if (t === 'IDAT') idat.push(png.subarray(p + 8, p + 8 + n)); p += 12 + n; }
  if (ct !== 6 && ct !== 2) throw new Error('PNG の形式が想定と違う: ' + ct);
  const k = ct === 6 ? 4 : 3, row = w * k, raw = inflateSync(Buffer.concat(idat)), out = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], o = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= k ? out[o + x - k] : 0, b = y ? out[o - row + x] : 0, c = x >= k && y ? out[o - row + x - k] : 0; let q = 0;
      if (f === 1) q = a; else if (f === 2) q = b; else if (f === 3) q = (a + b) >> 1;
      else if (f === 4) { const e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c); q = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = raw[y * (row + 1) + 1 + x] + q;
    }
  }
  let clear = 0, solid = 0; if (k === 3) solid = w * h; else for (let i = 3; i < out.length; i += 4) { if (out[i] === 0) clear++; else if (out[i] === 255) solid++; }
  return { w, h, clear: clear / (w * h), solid: solid / (w * h), at: (x, y) => k === 3 ? 255 : out[y * row + x * 4 + 3], rgb: (x, y) => [0, 1, 2].map(i => out[y * row + x * k + i]) };
}
