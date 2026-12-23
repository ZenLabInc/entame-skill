#!/usr/bin/env node
/* game-music-composer: 下書き / draft a song (Node だけで動く。依存なし)
 *   node tools/sketch.cjs --scene battle --seed 7 > my-battle.js
 *   --scene town|field|battle|boss|cave|victory|sad|shop|title|deadline|festival|night
 *   --seed 数(同じ数なら同じ曲)  --key A  --bpm 160  --style 8bit|16bit|lofi|wa  --id 名前
 * 譜面の点検で NG になる種は飛ばして、次の種を使う(使った種は stderr に出す)。
 * 出てくるのは下書き。SKILL.md の「旋律を直す手順」で動機と山場を直してから使う。
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const REF = path.join(__dirname, '..', 'reference');
const args = process.argv.slice(2), o = { scene: 'town', seed: 1 };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--help' || a === '-h') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); process.exit(0); }
  if (a.slice(0, 2) === '--') { const v = args[++i]; o[a.slice(2)] = (a === '--seed' || a === '--bpm') ? +v : v; }
}
for (const f of ['gmc.js', 'gmc-sketch.js']) vm.runInThisContext(fs.readFileSync(path.join(REF, f), 'utf8'), { filename: f });
const GMC = globalThis.GMC, chk = require('./check.cjs');
let song = null;
for (let k = 0; k < 20; k++) {
  const s = GMC.sketch(Object.assign({}, o, { seed: o.seed + k })), r = chk.scoreCheck(s, GMC);
  if (!r.ng) { song = s; if (k) console.error('seed ' + o.seed + ' は点検で NG だったので seed ' + (o.seed + k) + ' を使いました / used seed ' + (o.seed + k)); if (r.flags.length) console.error('注意 / warnings: ' + r.flags.join(' ; ')); break; }
}
if (!song) { console.error('点検に通る下書きが作れませんでした / no draft passed the check'); process.exit(1); }
process.stdout.write(GMC.songToSource(song));
