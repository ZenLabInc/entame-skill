#!/usr/bin/env node
/* game-music-composer: WAV 書き出し / WAV export (Node だけで動く。依存なし)
 *   node tools/render.cjs --out out                      見本の全曲を、曲ごとの音の作りで書き出す
 *   node tools/render.cjs my-songs.js --only town --style wa --out out
 *   --style 8bit|16bit|lofi|wa|all    --rate 44100    --lufs -16
 *   --stems      層ごとのファイルも書く(<id>_<style>_L0.wav, _L1, _L2。同時に鳴らすと全体になる)
 *   --split      前奏つきの曲を <id>_<style>_intro.wav(1 回だけ)と _loop.wav(くり返す)に分ける
 *   --preview 2  試聴用:前奏 + ループ 2 回 + 3 秒のフェードアウトを 1 本に(_preview.wav)
 *   --sfx        効果音 30 種を out/sfx/<name>.wav に
 * 書くもの:<id>_<style>.wav(ループ位置を smpl チャンクに入れた 16bit ステレオ)と manifest.json(ループ位置・BPM・大きさ)
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const REF = path.join(__dirname, '..', 'reference');
const args = process.argv.slice(2), files = [], o = { out: 'out', style: null, only: null, rate: 44100, lufs: -16, stems: false, split: false, preview: 0, sfx: false };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--out') o.out = args[++i]; else if (a === '--style') o.style = args[++i]; else if (a === '--only') o.only = args[++i].split(',');
  else if (a === '--rate') o.rate = +args[++i]; else if (a === '--lufs') o.lufs = +args[++i]; else if (a === '--stems') o.stems = true; else if (a === '--split') o.split = true;
  else if (a === '--preview') o.preview = +args[++i] || 2; else if (a === '--sfx') o.sfx = true;
  else if (a === '--help' || a === '-h') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); process.exit(0); }
  else files.push(a);
}
vm.runInThisContext(fs.readFileSync(path.join(REF, 'gmc.js'), 'utf8'), { filename: 'gmc.js' });
globalThis.GMC_SONGS = [];
(files.length ? files : [path.join(REF, 'songs.js')]).forEach(f => vm.runInThisContext(fs.readFileSync(f, 'utf8'), { filename: f }));
const GMC = globalThis.GMC, songs = globalThis.GMC_SONGS.filter(s => !o.only || o.only.indexOf(s.id) >= 0);
fs.mkdirSync(o.out, { recursive: true });
const manifest = [], w = (name, L, R, sr, loop) => { fs.writeFileSync(path.join(o.out, name), GMC.encodeWav(L, R, sr, loop)); return name; };
if (!(o.sfx && o.only && !songs.length)) for (const s of songs) {
  const styles = o.style === 'all' ? Object.keys(GMC.STYLES) : [o.style || s.style || '8bit'];
  for (const st of styles) {
    const t0 = Date.now(), r = GMC.renderSong(s, { style: st, sampleRate: o.rate, lufs: o.lufs }), m = GMC.mixStems(r), base = s.id + '_' + st, sr = r.sampleRate;
    const e = { id: s.id, style: st, file: w(base + '.wav', m.L, m.R, sr, { loopStart: r.loopStart, loopEnd: r.loopEnd }), sampleRate: sr, loopStart: r.loopStart, loopEnd: r.loopEnd, loopStartSec: r.loopStart / sr, loopEndSec: r.loopEnd / sr, bpm: r.bpm, lufs: +r.lufs.toFixed(2), peakDb: +r.peakDb.toFixed(2) };
    if (o.stems) e.stems = r.stems.map((x, k) => x.used ? w(base + '_L' + k + '.wav', x.L, x.R, sr, { loopStart: r.loopStart, loopEnd: r.loopEnd }) : null);
    if (o.split && r.loopStart > 0) { e.intro = w(base + '_intro.wav', m.L.subarray(0, r.loopStart), m.R.subarray(0, r.loopStart), sr); e.loop = w(base + '_loop.wav', m.L.subarray(r.loopStart), m.R.subarray(r.loopStart), sr, { loopStart: 0, loopEnd: r.loopEnd - r.loopStart }); }
    if (o.preview) {
      const lp = r.loopEnd - r.loopStart, fade = Math.min(lp, 3 * sr), n = r.loopStart + lp * o.preview + fade, L = new Float32Array(n), R = new Float32Array(n);
      for (let i = 0; i < n; i++) { const j = i < r.loopEnd ? i : r.loopStart + (i - r.loopStart) % lp, g = i > n - fade ? (n - i) / fade : 1; L[i] = m.L[j] * g; R[i] = m.R[j] * g; }
      e.preview = w(base + '_preview.wav', L, R, sr);
    }
    manifest.push(e);
    console.log(base + '.wav  ' + (r.length / sr).toFixed(1) + 's  loop ' + e.loopStartSec.toFixed(3) + '-' + e.loopEndSec.toFixed(3) + 's  ' + e.lufs + ' LUFS  peak ' + e.peakDb + ' dBFS  (' + (Date.now() - t0) + ' ms)');
  }
}
if (o.sfx) {
  fs.mkdirSync(path.join(o.out, 'sfx'), { recursive: true });
  Object.keys(GMC.SFX).forEach(k => fs.writeFileSync(path.join(o.out, 'sfx', k + '.wav'), GMC.encodeWav(GMC.renderSfx(k, { sampleRate: o.rate }), null, o.rate)));
  console.log('sfx: ' + Object.keys(GMC.SFX).length + ' files -> ' + path.join(o.out, 'sfx'));
}
fs.writeFileSync(path.join(o.out, 'manifest.json'), JSON.stringify(manifest, null, 1));
