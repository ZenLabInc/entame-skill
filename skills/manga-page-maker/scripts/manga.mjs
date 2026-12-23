#!/usr/bin/env node
// 台本(JSON)1 つから漫画のページを作る。npm の依存なし。Node 22 以上と、手元の Chrome / Chromium / Edge だけ。
//   node manga.mjs init    <台本.json> [--kind page|yonkoma|webtoon]   台本のひな形(絵なしのネームで動く)
//   node manga.mjs build   <台本.json> [-o 出力フォルダ] [--lang en] [--draft] [--width 1600] [--split] [--bleed] [--slice 1280] [--no-pdf]
//   node manga.mjs check   <台本.json> [--lang en] [--draft]           点検の表だけ
//   node manga.mjs layouts [-o 出力フォルダ] [--lang en]               割りの見本(全部の型を絵で)
//   node manga.mjs tone    <絵> <出力.png> [--ink 0.5] [--bright 0] [--levels 4] [--dot 5.5] [--width 1200]
//   node manga.mjs fonts   [--lang en]                                 この PC で選ばれる字体
// 終了コード:0 = 問題なし(注意だけは 0)、2 = NG あり、1 = 動かなかった
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare } from './engine/validate.js';
import { LAYOUTS, SIZES } from './engine/layout.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; }, flag = k => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const die = m => { console.error(m); process.exit(1); };
const lang = opt('--lang'), out = opt('-o', opt('--out')), draft = flag('--draft'), split = flag('--split'), bleed = flag('--bleed'), noPdf = flag('--no-pdf'), kind = opt('--kind', 'page'), num = (k, d) => { const v = opt(k); if (v === undefined) return d; if (!Number.isFinite(+v)) die(`${k} は数で書く: ${v}`); return +v; };
const width = num('--width'), slice = num('--slice'), tone = { ink: num('--ink', 0.5), bright: num('--bright', 0), levels: num('--levels', 4), dot: num('--dot', 5.5), width }; const [cmd, file, file2] = argv;
const bad = argv.find(a => a.startsWith('--')); if (bad) die(`知らないオプション: ${bad}`);
if (!['init', 'build', 'check', 'layouts', 'tone', 'fonts'].includes(cmd)) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 10).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(cmd ? 1 : 0); }
if (+process.versions.node.split('.')[0] < 22) die(`Node.js 22 以上が要る(いまは ${process.version})`);

if (cmd === 'init') {
  if (!file) die('台本のファイル名を書く'); if (existsSync(file)) die(`もうある(上書きしない): ${file}`); const src = path.join(HERE, '..', 'examples', `${kind}.json`); if (!existsSync(src)) die('--kind は page・yonkoma・webtoon');
  mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); writeFileSync(file, readFileSync(src)); console.log(`${file} を書いた。次: node ${path.relative(process.cwd(), fileURLToPath(import.meta.url))} build ${file}`); process.exit(0);
}
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find(p => existsSync(p));
if (!CHROME || !existsSync(CHROME)) die('Chrome が見つからない。Chrome・Chromium・Edge のどれかを入れるか、環境変数 CHROME に実行ファイルの場所を書く');

// ---- engine と、台本に書かれた絵だけを 127.0.0.1 に出す
const files = {}; const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
const server = createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); let p = files[u]; if (!p && /^\/[a-z]+\.(js|html)$/.test(u)) p = path.join(HERE, 'engine', u.slice(1)); try { const d = readFileSync(p); r.writeHead(200, { 'Content-Type': TYPE[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); } catch { r.writeHead(404); r.end(); } });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
const prof = mkdtempSync(path.join(tmpdir(), 'manga-page-')); let chrome;
const stop = async () => { try { if (chrome && chrome.exitCode === null) { const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, new Promise(r => setTimeout(r, 4000))]); if (chrome.exitCode === null) chrome.kill('SIGKILL'); } } catch { /* もう止まっている */ } server.close(); server.closeAllConnections?.(); for (let i = 0; i < 5; i++) try { rmSync(prof, { recursive: true, force: true }); break; } catch { await new Promise(r => setTimeout(r, 300)); } };
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await stop(); process.exit(1); });

let code = 0; try { code = await main(); } catch (e) { console.error(e.message || e); code = 1; } await stop(); process.exit(code);

async function open() {
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--force-color-profile=srgb', '--force-device-scale-factor=1', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((ok, ng) => { let b = ''; chrome.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); chrome.once('exit', () => ng(new Error('Chrome がすぐ終わった'))); setTimeout(() => ng(new Error('Chrome が 30 秒で起動しない')), 30000).unref(); });
  const S = new WebSocket(ws); await new Promise((r, ng) => { S.onopen = r; S.onerror = () => ng(new Error('Chrome につながらない')); }); let id = 0; const wait = new Map(), logs = [];
  S.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const raw = (method, params = {}, sessionId) => new Promise((ok, ng) => { wait.set(++id, [ok, ng]); S.send(JSON.stringify({ id, method, params, sessionId })); });
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank' }), { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true }), send = (m, p) => raw(m, p, sessionId);
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1200, deviceScaleFactor: 1, mobile: false }); await send('Page.navigate', { url: base + '/page.html' });
  for (let i = 0; ; i++) { if (await ev('!!window.mangaReady').catch(() => false)) break; if (logs.length) throw new Error(logs[0]); if (i > 150) throw new Error('ページが読み込めない'); await new Promise(r => setTimeout(r, 100)); } return { send, ev };
}
function table(rows, en) { if (!rows.length) return en ? 'No problems found.' : '問題は見つからなかった。'; const H = en ? ['Level', 'Code', 'Where', 'What'] : ['判定', '番号', '場所', '内容'], lv = l => en ? (l === 'NG' ? 'NG' : 'note') : l; return [`| ${H.join(' | ')} |`, '|---|---|---|---|', ...rows.map(r => `| ${lv(r.level)} | ${r.code} | ${(en ? r.where.replace(/台詞(?=\d)/g, 'text ').replace(/描き文字(?=\d)/g, 'sfx ').replace(/ と /g, ' & ').replace(/ の /g, ' panels ').replace(/ コマ$/, '').replace(/効果(?=\d)/g, 'fx ') : r.where).replace(/\|/g, '/')} | ${(en ? r.en : r.ja).replace(/\|/g, '/')} |`)].join('\n'); }

async function main() {
  if (cmd === 'tone') { if (!file || !file2) throw new Error('使い方: tone <絵> <出力.png>'); if (!existsSync(file)) throw new Error(`絵がない: ${file}`); files['/img/0'] = path.resolve(file); const { ev } = await open(); writeFileSync(file2, Buffer.from(await ev(`mangaToneFile('/img/0',${JSON.stringify(tone)})`), 'base64')); console.log(file2); return 0; }
  let raw, dir = process.cwd(), name = 'manga';
  if (cmd === 'fonts') raw = { lang: lang || 'ja', pages: [{ layout: 'splash', panels: [{}] }] };
  else if (cmd === 'layouts') raw = { lang: lang || 'ja', size: 'b5', style: { text: 74 }, pages: Object.entries(LAYOUTS).filter(([k]) => k !== 'yonkoma').map(([k, L]) => ({ layout: k, panels: Array.from({ length: (function c(o) { return o.rows ? o.rows.reduce((s, r) => s + (r.cells || [{}]).reduce((t, x) => t + (x.rows ? c(x) : 1 + (x.inset?.length || 0)), 0), 0) : 1; })(L) }, (_, i) => ({ bg: ['#e8e8e8', '#d6d6d6', '#f2f2f2'][i % 3], text: [{ text: String(i + 1), type: 'title', size: 1.3, at: [0.5, 0.5], vertical: false }] })) })) };
  else { if (!file || !existsSync(file)) throw new Error(`台本がない: ${file || ''}`); try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new Error(`台本が JSON として読めない: ${e.message}`); } dir = path.dirname(path.resolve(file)); name = path.basename(file).replace(/\.json$/i, ''); }
  const { s, issues, fatal } = prepare(raw, { lang, draft }), en = s.lang !== 'ja'; if (fatal) { console.log(table(issues, en)); return 2; }
  const images = {}; let n = 0; for (const p of s.pages) for (const c of p.panels) for (const a of [c.art, c.burst]) if (a?.src && !(a.src in images)) { const f = path.resolve(dir, a.src), ok = existsSync(f) && statSync(f).isFile() && /\.(png|jpe?g|webp|gif|svg)$/i.test(f); if (ok) files[`/img/${n}`] = f; images[a.src] = ok ? `/img/${n++}` : null; }
  const { send, ev } = await open(); await ev(`void(window.MANGA=${JSON.stringify({ script: s, images, width }).replace(/</g, '\\u003c')})`); const R = await ev('mangaBuild()'); issues.push(...R.issues); issues.sort((a, b) => (a.level === 'NG' ? 0 : 1) - (b.level === 'NG' ? 0 : 1)); const ng = issues.filter(i => i.level === 'NG').length;
  if (cmd === 'fonts') { console.log(Object.entries(R.fonts).map(([k, v]) => `${k}: ${v || '(なし。システムの代わりの字)'}`).join('\n')); return 0; }
  if (cmd === 'check') { console.log(table(issues, en)); console.log(en ? `\nNG ${ng} / notes ${issues.length - ng}` : `\nNG ${ng} 件・注意 ${issues.length - ng} 件`); return ng ? 2 : 0; }
  const O = path.resolve(out || path.join(dir, `${cmd === 'layouts' ? 'layouts' : name}_${s.lang}${draft ? '_draft' : ''}`)); mkdirSync(O, { recursive: true }); const made = [], pad = v => String(v).padStart(2, '0');
  const shot = async (p, f, guide, rect) => { await ev(`mangaShow(${p.i},${!!guide})`); const b = bleed && !rect ? p.B : 0, [x, y, w, h] = rect || [0, 0, p.w, p.h], big = Math.max(p.w, p.h) + p.B * 2; await send('Emulation.setDeviceMetricsOverride', { width: Math.min(p.w + p.B * 2, 8000), height: Math.min(h + p.B * 2, 8000), deviceScaleFactor: 1, mobile: false }); const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: p.B - b + x, y: p.B - b + y, width: w + b * 2, height: h + b * 2, scale: guide ? Math.min(1, 1100 / w) : 1 } }); writeFileSync(path.join(O, f), Buffer.from(data, 'base64')); made.push(f); return big; };
  for (const p of R.pages) {
    const tag = cmd === 'layouts' ? s.pages[p.i].layoutName : p.first === p.last ? pad(p.first) : `${pad(p.first)}-${pad(p.last)}`, too = p.h > 16000;
    if (!too) await shot(p, `page_${tag}.png`); if (cmd !== 'layouts' && !too) await shot(p, `guide_${tag}.png`, true);
    if (split && p.spread) for (const k of [0, 1]) await shot(p, `page_${pad(p.first + k)}.png`, false, [((s.direction === 'rtl') === (k === 0) ? p.w / 2 : 0), 0, p.w / 2, p.h]);
    const sl = slice || (too ? 8000 : 0); if (sl && !p.mm) { let y = 0, k = 1; while (y < p.h) { let e = Math.min(p.h, y + sl); if (e < p.h) { let t = e; const hit = v => p.solid.some(([a, b]) => v > a && v < b); while (t > y + sl * 0.35 && hit(t)) t--; if (hit(t)) { t = e; const bal = p.solid.slice(s.pages[p.i].panels.length); while (t > y + sl * 0.35 && bal.some(([a, b]) => v2(t, a, b))) t--; } e = t; } await shot(p, `slice_${pad(p.first)}_${pad(k++)}.png`, false, [0, y, p.w, e - y]); y = e; } }
  }
  if (!noPdf && cmd === 'build') { await ev(`mangaPrint({split:${split},bleed:${bleed}})`); const { data } = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 }); writeFileSync(path.join(O, 'book.pdf'), Buffer.from(data, 'base64')); made.push('book.pdf'); }
  if (cmd === 'build') { const md = `# ${name} (${s.lang} / ${s.direction})\n\n${table(issues, en)}\n\n## ${en ? 'Reading order' : '読む順(コマ.台詞)'}\n\n${R.pages.map(p => `### p${p.first}${p.last > p.first ? '-' + p.last : ''}\n\n${p.reading.map(l => '- ' + l).join('\n')}`).join('\n\n')}\n\n## ${en ? 'Fonts used' : '使った字体'}\n\n${Object.entries(R.fonts).map(([k, v]) => `- ${k}: ${v || 'system fallback'}`).join('\n')}\n`; writeFileSync(path.join(O, 'report.md'), md); writeFileSync(path.join(O, 'report.json'), JSON.stringify({ lang: s.lang, direction: s.direction, issues, fonts: R.fonts, pages: R.pages }, null, 1)); made.push('report.md', 'report.json'); }
  console.log(table(issues, en)); console.log(en ? `\nNG ${ng} / notes ${issues.length - ng}\n${O}\n  ${made.join('\n  ')}` : `\nNG ${ng} 件・注意 ${issues.length - ng} 件\n${O}\n  ${made.join('\n  ')}`); return ng ? 2 : 0;
}
function v2(v, a, b) { return v > a && v < b; }
