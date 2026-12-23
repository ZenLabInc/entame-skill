// 切り替えの演出を、背景が透明な動画に書き出す(OBS のトランジション「スティンガー」に入れる)
// 使い方: node export-stinger.mjs [出力 stinger.webm] [--theme kissa] [--fps 60] [--mov] [--frames フォルダ]
//   ffmpeg が要る(--frames なら要らない:透明な PNG の連番だけを書く)。--mov は ProRes 4444(ファイルは大きい)
import { openChrome, alphaOf } from './chrome.mjs';
import { spawnSync } from 'node:child_process'; import { mkdirSync, mkdtempSync, rmSync, writeFileSync, statSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? '' : a[i + 1]; }, fps = +opt('fps') || 60, mov = a.includes('--mov'), keep = opt('frames'), out = resolve(a[0] && !a[0].startsWith('--') ? a[0] : mov ? 'stinger.mov' : 'stinger.webm');
if (!keep && spawnSync('ffmpeg', ['-version']).error) { console.error('ffmpeg がない。--frames <フォルダ> で PNG の連番だけ書ける / ffmpeg not found, use --frames'); process.exit(1); }
const dir = join(dirname(fileURLToPath(import.meta.url)), '../overlay'), tmp = keep ? resolve(keep) : mkdtempSync(join(tmpdir(), 'stinger-')); mkdirSync(tmp, { recursive: true });
const b = await openChrome(); let cut = 0;
try {
  const p = await b.page(); await p.go(pathToFileURL(join(dir, 'stinger.html')) + (opt('theme') ? '?theme=' + opt('theme') : '')); await p.run('StreamOverlay.stinger(true)');
  const { STING, CUT } = await p.run('({STING:StreamOverlay.STING,CUT:StreamOverlay.CUT})'), n = Math.round(STING / 1000 * fps); cut = CUT;
  for (let i = 0; i <= n; i++) { const ms = i * 1000 / fps; await p.run(`StreamOverlay.stingerSeek(${ms})`); const png = await p.shot(); if (Math.abs(ms - CUT) < 500 / fps && alphaOf(png).solid < 1) { console.error('× 切り替わる瞬間に画面が隠れきっていない'); process.exitCode = 1; } writeFileSync(join(tmp, `f${String(i).padStart(4, '0')}.png`), png); }
  if (p.errors.length) throw new Error(p.errors.join('\n'));
} finally { await b.close(); }
if (keep) console.log(`PNG の連番を書いた: ${tmp}`);
else {
  const enc = mov ? ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16'] : ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '24', '-auto-alt-ref', '0', '-row-mt', '1'];
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(fps), '-i', join(tmp, 'f%04d.png'), ...enc, out], { stdio: 'inherit' }); rmSync(tmp, { recursive: true, force: true }); if (r.status) process.exit(1);
  console.log(`${out}  ${(statSync(out).size / 1e6).toFixed(2)} MB`);
}
console.log(`OBS の「トランジションポイント」は 時間(ミリ秒)で ${cut} / Transition point: ${cut} ms`);
