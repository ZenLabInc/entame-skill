// 動く漫画を書き出す。作品のフォルダと engine/ を 127.0.0.1 で配信し、ヘッドレス Chrome で 1 コマずつ PNG にして ffmpeg で MP4 にする。
// 依存パッケージなし(Node 22 以上・Chrome か Chromium・ffmpeg)。
//
//   node render.mjs <作品のフォルダ>                    MP4 を書き出す(out/<フォルダ名>.mp4。build/mix.wav があれば音付き)
//   node render.mjs <作品のフォルダ> --jobs 4           区間に分けて同時に書き出す(既定 4)
//   node render.mjs <作品のフォルダ> --stills 1.0 2.5   確認用の静止画(out/stills/tNNNN.NN.png)
//   node render.mjs <作品のフォルダ> --sheet [fps]      全体の一覧画像(out/sheet.png)
//   node render.mjs <作品のフォルダ> --check            吹き出し・描き文字の重なりを調べ、置き場所の報告を build/check.json に書く
//   node render.mjs <作品のフォルダ> --preview          ブラウザで再生して確認(Ctrl+C で終了)
//   --draft  まだない絵(灰色の仮画像)や文字の重なりがあっても書き出す
// Chrome の場所は環境変数 CHROME で変えられる。
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'engine');
const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find(p => existsSync(p));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wav': 'audio/wav', '.json': 'application/json' };

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const flag = k => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const JOBS = Math.max(1, Number(opt('--jobs', 4)));
const SEGMENT = opt('--segment', null);          // 子プロセス用 "i/N"
const DRAFT = flag('--draft');
const [projArg, mode = '--video', ...rest] = argv;
if (!projArg) { console.error('使い方: node render.mjs <作品のフォルダ> [--stills t..|--sheet [fps]|--check|--preview] [--jobs N] [--draft]'); process.exit(1); }
const proj = path.resolve(projArg);
if (!existsSync(path.join(proj, 'build', 'timeline.json'))) { console.error(`build/timeline.json がありません(先に comic.py timeline を走らせる): ${proj}`); process.exit(1); }
if (!CHROME) { console.error('Chrome が見つかりません。Chrome か Chromium を入れるか、環境変数 CHROME に実行ファイルの場所を書いてください'); process.exit(1); }
if (mode === '--video' && spawnSync('ffmpeg', ['-version']).status !== 0) { console.error('ffmpeg が見つかりません(macOS: brew install ffmpeg)'); process.exit(1); }
const outDir = path.join(proj, 'out'); mkdirSync(outDir, { recursive: true });

// ---- /engine/ と /p/(作品のフォルダ)だけを配信する静的サーバー
const server = createServer(async (req, res) => {
  try {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const [root, rel] = u.startsWith('/engine/') ? [ENGINE, u.slice(8)] : u.startsWith('/p/') ? [proj, u.slice(3)] : [null, ''];
    const p = root && path.resolve(root, rel);
    if (!p || !p.startsWith(root) || !(await stat(p)).isFile()) throw 0;
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(p));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const playerUrl = `http://127.0.0.1:${server.address().port}/engine/player.html`;

if (mode === '--preview') {
  console.log(`プレビュー: ${playerUrl}\n(Ctrl+C で終了)`);
  spawn(process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open', [playerUrl]);
  await new Promise(() => {});
}

// ---- ヘッドレス Chrome を DevTools Protocol で操作
const profile = mkdtempSync(path.join(tmpdir(), 'motion-comic-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--window-size=1920,1080', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, ng) => {
  let buf = ''; chrome.stderr.on('data', d => { buf += d; const m = buf.match(/ws:\/\/[^\s]+/); if (m) ok(m[0]); });
  setTimeout(() => ng(new Error('Chrome が起動しません')), 20000);
});
const browserWs = new WebSocket(wsUrl);
await new Promise(r => browserWs.addEventListener('open', r));
let id = 0; const pending = new Map();
browserWs.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; pending.set(i, r); browserWs.send(JSON.stringify({ id: i, method, params, sessionId })); });
const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
const evaluate = async expr => {
  const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sessionId);
  if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || JSON.stringify(m.result.exceptionDetails));
  return m.result.result.value;
};
const cleanup = async () => {
  browserWs.close(); server.close();
  const exited = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([exited, new Promise(r => setTimeout(r, 5000))]);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* 一時フォルダなので残っても害はない */ }
};
const die = async (msg, code = 1) => { if (msg) console.error(msg); await cleanup(); process.exit(code); };

await send('Runtime.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);
await send('Page.navigate', { url: playerUrl + '?render=1' }, sessionId);
let okLoad = false;
for (let i = 0; i < 100; i++) { if (await evaluate('typeof window.renderFrame === "function"').catch(() => false)) { okLoad = true; break; } await new Promise(r => setTimeout(r, 200)); }
if (!okLoad) await die('プレイヤーを読み込めませんでした(build/timeline.json の中身か engine/ のファイルを確かめる)');
await evaluate('window.ready.then(() => document.fonts.ready).then(() => 1)');
const DURATION = await evaluate('DURATION'), FPS = await evaluate('FPS');
const MISSING = await evaluate('window.MISSING || []');
const OVERLAPS = await evaluate('window.OVERLAPS || []');
const REPORT = await evaluate('window.REPORT || {}');
if (mode === '--check') {
  writeFileSync(path.join(proj, 'build', 'check.json'), JSON.stringify({ overlaps: OVERLAPS, missing: MISSING, ...REPORT }, null, 1));
  for (const o of OVERLAPS) console.error(`文字が重なる: ${o}`);
  if (MISSING.length) console.log(`まだない絵: ${MISSING.join(', ')}`);
  console.log(OVERLAPS.length ? `重なり ${OVERLAPS.length} か所` : '重なりなし');
  await die(null, OVERLAPS.length ? 1 : 0);
}
if (mode === '--video' && !DRAFT && !SEGMENT) {
  if (MISSING.length) await die(`まだない絵があります(--draft で仮画像のまま書き出せる): ${MISSING.join(', ')}`);
  if (OVERLAPS.length) { for (const o of OVERLAPS) console.error(`文字が重なる: ${o}`); await die('story.yaml の描き文字の x/y か、台詞の pos を直す(--draft なら重なったまま書き出せる)'); }
}
const frame = async t => Buffer.from((await evaluate(`(renderFrame(${t}), document.getElementById('c').toDataURL('image/png'))`)).split(',')[1], 'base64');

async function encode(a, b, file, label) {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-g', String(FPS * 2), file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = a; i < b; i++) {
    const buf = await frame(i / FPS);
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((i - a) % (FPS * 10) === 0) console.log(`${label}frame ${i - a}/${b - a}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
}

try {
  if (mode === '--stills') {
    const dir = path.join(outDir, 'stills'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });      // 古い静止画は消す(前の版の絵と混ざらないように)
    for (const t of rest) { const f = path.join(dir, `t${Number(t).toFixed(2).padStart(7, '0')}.png`); writeFileSync(f, await frame(Number(t))); console.log(f); }
  } else if (mode === '--sheet') {
    const fps = Number(rest[0] || 1), dir = path.join(outDir, 'sheet'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    let i = 0; for (let t = 0.5 / fps; t < DURATION; t += 1 / fps) writeFileSync(path.join(dir, `f${String(i++).padStart(4, '0')}.png`), await frame(t));
    const cols = 8, rows = Math.ceil(i / cols);
    spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, 'f%04d.png'), '-vf', `scale=320:-1,tile=${cols}x${rows}`, '-frames:v', '1', path.join(outDir, 'sheet.png')], { stdio: 'inherit' });
    rmSync(dir, { recursive: true, force: true });
    console.log(path.join(outDir, 'sheet.png'));
  } else if (SEGMENT) {
    const [i, N] = SEGMENT.split('/').map(Number), n = Math.round(DURATION * FPS);
    await encode(Math.floor(i * n / N), Math.floor((i + 1) * n / N), path.join(outDir, `seg_${i}.mp4`), `[${i + 1}/${N}] `);
  } else {
    const n = Math.round(DURATION * FPS), silent = path.join(outDir, 'video_silent.mp4'), t0 = Date.now();
    if (JOBS > 1) {
      // 区間ごとに子プロセス(それぞれ Chrome を持つ)を同時に走らせて、最後につなぐ
      const me = fileURLToPath(import.meta.url);
      await Promise.all(Array.from({ length: JOBS }, (_, i) => new Promise((ok, ng) => {
        const c = spawn(process.execPath, [me, proj, '--video', '--segment', `${i}/${JOBS}`, ...(DRAFT ? ['--draft'] : [])], { stdio: ['ignore', 'inherit', 'inherit'] });
        c.on('close', code => (code ? ng(new Error(`区間 ${i} が失敗`)) : ok()));
      })));
      const list = path.join(outDir, 'segments.txt');
      writeFileSync(list, Array.from({ length: JOBS }, (_, i) => `file 'seg_${i}.mp4'`).join('\n') + '\n');
      spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', silent], { stdio: 'inherit' });
      for (let i = 0; i < JOBS; i++) rmSync(path.join(outDir, `seg_${i}.mp4`), { force: true });
      rmSync(list, { force: true });
    } else await encode(0, n, silent, '');
    console.log(`映像 ${n} コマ: ${((Date.now() - t0) / 1000).toFixed(0)} 秒(${JOBS} 並列)`);
    const mix = path.join(proj, 'build', 'mix.wav'), final = path.join(outDir, `${path.basename(proj)}.mp4`);
    if (existsSync(mix)) {
      spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', mix, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', '-shortest', final], { stdio: 'inherit' });
      rmSync(silent, { force: true });
      console.log(`書き出し: ${final}`);
    } else console.log(`書き出し(音なし。comic.py mix で build/mix.wav を作ると音付きになる): ${silent}`);
  }
} finally { await cleanup(); }
process.exit(0);
