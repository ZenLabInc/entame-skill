#!/usr/bin/env node
// pixel-character-maker / test.js — 自分を確かめる:良い絵は通り、わざと壊した絵は見つかること
// Self-test: good sheets pass, and deliberately broken sheets are caught by the matching check.
//   node test.js
'use strict';
const PC = require('./index.js'), png = require('./png.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('  FAIL ' + msg); } };
const SPECS = [
  { id: 'fisher', hair: 'short', hairColor: 'brown', skin: 'tan', outfit: 'fisher', hat: 'straw', weapon: 'rod', acc: ['basket'] },
  { id: 'knight', hair: 'short', outfit: 'armor', hat: 'helmet', weapon: 'sword', acc: ['cape'] },
  { id: 'miko', hair: 'hime', hairColor: 'black', outfit: 'miko', weapon: 'gohei' },
  { id: 'robot', species: 'robot', weapon: 'wrench' },
  { id: 'kid', age: 'child', hair: 'spiky', outfit: 'happi', hat: 'hachimaki' },
  { id: 'fox', species: 'fox', hair: 'bob', hairColor: 'orange', outfit: 'postman', hat: 'cap', weapon: 'letter' }
];
const clone = s => ({ image: { w: s.image.w, h: s.image.h, data: new Uint8ClampedArray(s.image.data) }, frames: s.frames.map(f => Object.assign({}, f)), anims: JSON.parse(JSON.stringify(s.anims)), pivot: s.pivot });
const has = (r, c) => r.errors.some(e => e.check === c);
const frameOf = (s, name) => s.frames.find(f => f.name === name);
function shiftFrame(s, name, dx, dy) {
  const f = frameOf(s, name), d = s.image.data, W = s.image.w, cp = new Uint8ClampedArray(f.w * f.h * 4);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const i = ((f.y + y) * W + f.x + x) * 4; for (let k = 0; k < 4; k++) { cp[(y * f.w + x) * 4 + k] = d[i + k]; d[i + k] = 0; } }
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= f.w || yy >= f.h) continue; const i = ((f.y + yy) * W + f.x + xx) * 4; for (let k = 0; k < 4; k++) d[i + k] = cp[(y * f.w + x) * 4 + k]; }
}

console.log('1. 良い絵が通る / good sheets pass');
const sheets = [];
for (const sp of SPECS) for (const st of ['chibi', 'tall']) {
  const s = PC.makeSheet(sp, st), r = PC.checkSheet(s); sheets.push(s);
  ok(r.ok, sp.id + ' ' + st + ': ' + r.errors.map(e => e.check + ' ' + e.frame).slice(0, 3).join('; '));
}
const tall = sheets[1], chibi = sheets[0];

console.log('2. 壊した絵が見つかる / broken sheets are caught');
const rnd = PC.rng(3);
function noise(s, p) { const d = s.image.data; const pal = PC.listColors(s.image).map(c => PC.hexToRgb(c.hex)); for (let i = 0; i < d.length; i += 4) if (d[i + 3] && rnd() < p) { const c = pal[(rnd() * pal.length) | 0]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } }
const cases = {
  // にじみ:半分に縮めて戻す(半透明と中間色ができる)
  'blur -> alpha': ['alpha', s => { const d = s.image.data, W = s.image.w, H = s.image.h, cp = new Uint8ClampedArray(d); for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) for (let k = 0; k < 4; k++) { const i = (y * W + x) * 4 + k; d[i] = (cp[i] + cp[i + 4] + cp[i + W * 4] + cp[i + W * 4 + 4]) / 4; } }],
  'blur -> colors': ['colors', s => cases['blur -> alpha'][1](s)],
  // 色のごみ:体の中の 8% の点を別の色にする(これより少ないごみは、ボタンや目の光と区別できず、見のがすことがある)
  'noise 8% -> orphans': ['orphans', s => noise(s, 0.08)],
  // 輪郭のがたつき:輪郭の外側に 1 点ずつ足す
  'edge bumps -> jaggies': ['jaggies', s => { const d = s.image.data, W = s.image.w, H = s.image.h, add = []; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = (y * W + x) * 4; if (d[i + 3]) continue; const nb = [i - 4, i + 4, i - W * 4, i + W * 4].filter(j => d[j + 3]); if (nb.length === 1 && rnd() < 0.3) add.push([i, nb[0]]); } for (const [i, j] of add) for (let k = 0; k < 4; k++) d[i + k] = d[j + k]; }],
  // 浮いた点:体から離れた所に点を置く
  'stray dots -> islands': ['islands', s => { const d = s.image.data, W = s.image.w; for (const f of s.frames) { const i = ((f.y + 3) * W + f.x + 3) * 4; d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = 255; } }],
  // コマのずれ:走りの 1 コマを横に 3px
  'frame shifted 3px -> wobble': ['wobble', s => shiftFrame(s, 'run_2', 3, 0)],
  'frame shifted 3px -> footslide': ['footslide', s => shiftFrame(s, 'run_2', 3, 0)],
  // 足元の高さ:1 コマを 2px 上へ
  'frame raised 2px -> ground': ['ground', s => shiftFrame(s, 'run_1', 0, -2)],
  // 進む速さのまちがい:4px のはずを 6px と書く
  'wrong speed -> footslide': ['footslide', s => { s.anims.run.speed = 6; }],
  // 色が多い:なめらかな階調を足す
  'gradient -> colors': ['colors', s => { const d = s.image.data, W = s.image.w; for (let x = 0; x < 60; x++) { const i = (8 * W + 10 + x) * 4; d[i] = 40 + x * 3; d[i + 1] = 90; d[i + 2] = 200 - x * 2; d[i + 3] = 255; } }],
  // 1 コマだけの色
  'one-frame colors -> flicker': ['flicker', s => { const f = frameOf(s, 'run_3'), d = s.image.data, W = s.image.w; let n = 0; for (let y = 0; y < f.h && n < 6; y++) for (let x = 0; x < f.w && n < 6; x++) { const i = ((f.y + y) * W + f.x + x) * 4; if (d[i + 3] && d[i + 4 + 3] && d[i - 4 + 3] && x % 3 === 0) { d[i] = 250 - n * 30; d[i + 1] = 10 + n * 40; d[i + 2] = 250; n++; } } }],
  // 端で切れる
  'pushed to the edge -> clip': ['clip', s => shiftFrame(s, 'idle_0', -40, 0)],
  // 空のコマ
  'erased frame -> empty': ['empty', s => shiftFrame(s, 'idle_1', 200, 0)]
};
for (const name of Object.keys(cases)) {
  const [check, breakIt] = cases[name]; const s = clone(tall); breakIt(s);
  const r = PC.checkSheet(s);
  ok(has(r, check), name + ' was NOT caught (errors: ' + r.errors.map(e => e.check).join(',') + ')');
}
{ // 2 頭身でも:歩きの 1 コマを 3px ずらす
  const s = clone(chibi); shiftFrame(s, 'walk_down_1', 3, 0); ok(has(PC.checkSheet(s), 'wobble'), 'chibi shifted frame was NOT caught');
  const s2 = clone(chibi); shiftFrame(s2, 'walk_left_3', 0, -2); ok(has(PC.checkSheet(s2), 'ground'), 'chibi raised frame was NOT caught');
}

console.log('3. 出力の形 / export shapes');
{
  const s = tall, j = PC.toAtlasJSON(s, 'a.png');
  ok(Array.isArray(j.frames) && j.frames.length === s.frames.length && j.meta.frameTags.length === Object.keys(s.anims).length, 'atlas JSON frames / frameTags');
  ok(j.frames.every(f => f.frame.w === 80 && f.frame.h === 72 && f.frame.x + f.frame.w <= s.image.w && f.frame.y + f.frame.h <= s.image.h), 'atlas frame rects inside the image');
  const back = PC.sheetFromAtlas(png.decodePNG(png.encodePNG(s.image)), JSON.parse(JSON.stringify(j)));
  ok(PC.checkSheet(back).ok && back.anims.run.speed === 4, 'PNG + JSON round trip passes the check');
  const tres = PC.toGodotTres(s, 'a.png');
  ok(tres.startsWith('[gd_resource type="SpriteFrames"') && (tres.match(/AtlasTexture/g) || []).length >= s.frames.length, 'Godot .tres has one AtlasTexture per frame');
  const tsj = PC.toTiledTSJ(s, 'a.png', 'a'); ok(tsj.tilewidth === 80 && tsj.tilecount === 36 && tsj.columns === 6 && tsj.tiles.some(t => t.animation), 'Tiled .tsj tile size / animations');
  const gif = PC.encodeGIF([s.image, s.image], [100, 100]); ok(String.fromCharCode(gif[0], gif[1], gif[2], gif[3], gif[4], gif[5]) === 'GIF89a' && gif[gif.length - 1] === 0x3b, 'GIF header / trailer');
  const p = png.decodePNG(png.encodePNG(s.image)); let same = p.w === s.image.w; for (let i = 0; same && i < p.data.length; i++) if (p.data[i] !== s.image.data[i]) same = false; ok(same, 'PNG encode / decode is lossless');
}

console.log('4. 言葉から部品 / words to parts');
{
  const w = t => PC.fromWords(t).spec;
  let s = w('麦わら帽子の釣り人'); ok(s.hat === 'straw' && s.outfit === 'fisher' && s.weapon === 'rod', '麦わら帽子の釣り人');
  s = w('狐の耳の巫女ではなく郵便屋'); ok(s.species === 'fox' && s.outfit === 'postman' && s.weapon !== 'gohei', '狐の耳の巫女ではなく郵便屋');
  s = w('a fox-eared postman, not a shrine maiden'); ok(s.species === 'fox' && s.outfit === 'postman', 'not a shrine maiden');
  s = w('赤い髪の騎士'); ok(s.outfit === 'armor' && s.hairColor === PC.HAIRC.red, '赤い髪の騎士');
  s = w('old wizard with a blue robe'); ok(s.age === 'elder' && s.outfit === 'mage' && s.colors && s.colors.c1 === PC.COLORS.blue, 'old wizard with a blue robe');
  ok(JSON.stringify(w('河童の侍')) === JSON.stringify(w('河童の侍')), 'same words give the same spec');
  ok(PC.fromWords('zzz').notes.length === 1, 'unknown words leave a note');
  for (const t of ['ロボットの料理人', '猫の獣人の商人', 'ghost with a lantern', '鬼の子ども', '天狗', 'skeleton knight']) { const r1 = PC.checkSheet(PC.makeSheet(w(t), 'chibi')), r2 = PC.checkSheet(PC.makeSheet(w(t), 'tall')); ok(r1.ok && r2.ok, t + ': ' + r1.errors.concat(r2.errors).map(e => e.check + ' ' + e.frame).slice(0, 3).join('; ')); }
}

console.log('5. 絵をドット絵に / picture to pixel art');
{
  // 見本の絵を 8 倍にして、にじませる → もとの大きさ・16 色以下・半透明なしに戻ること
  const sp = SPECS[2], pal = PC.buildPalette(PC.normalize(sp).colors), small = PC.cropImage(PC.drawChibi(sp, 'down', 0).toImage(pal), 4, 10, 40, 38);
  const big = PC.fillImage(PC.newImage(320, 304), '#ffffff'); PC.blitImage(big, PC.scaleImage(small, 8), 0, 0);
  const d = big.data, cp = new Uint8ClampedArray(d);
  for (let pass2 = 0; pass2 < 2; pass2++) { cp.set(d); for (let y = 1; y < 303; y++) for (let x = 1; x < 319; x++) for (let k = 0; k < 3; k++) { let v = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) v += cp[((y + j) * 320 + x + i) * 4 + k]; d[(y * 320 + x) * 4 + k] = v / 9; } }
  ok(PC.listColors(big).length > 500, 'the blurred source should have many colors');
  const r = PC.dotify(big, { grid: 'auto', colors: 16 });
  ok(r.grid.size === 8, 'grid size found (got ' + r.grid.size + ')');
  ok(r.image.w === 40 && r.image.h === 38, 'output size 40x38 (got ' + r.image.w + 'x' + r.image.h + ')');
  ok(r.palette.length <= 16 && r.removedBg, 'colors <= 16 and background removed');
  let diff = 0; for (let i = 0; i < 40 * 38; i++) if ((small.data[i * 4 + 3] > 0) !== (r.image.data[i * 4 + 3] > 0)) diff++;
  ok(diff <= 15, 'silhouette differs by ' + diff + ' px of 1520 (<= 15)'); console.log('   silhouette difference after blur and back: ' + diff + ' / 1520 px');
  ok(PC.checkImage(r.image).ok, 'dotified image passes the check');
  const smooth = PC.newImage(200, 200); for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) { const i = (y * 200 + x) * 4, v = 128 + 80 * Math.sin(x / 37) + 40 * Math.cos(y / 23); smooth.data[i] = v; smooth.data[i + 1] = v * 0.8; smooth.data[i + 2] = 255 - v; smooth.data[i + 3] = 255; }
  ok(PC.detectGrid(smooth).size === 0, 'no grid is reported for a smooth picture');
  const r2 = PC.dotify(smooth, { height: 32, colors: 8, bg: 'keep' }); ok(r2.image.h === 32 && r2.palette.length <= 8, 'height / colors options');
}

console.log('6. タイル / tiles');
for (const th of Object.keys(PC.TILE_THEMES)) { const t = PC.makeTiles(th); ok(t.image.w === 128 && t.image.h === 48 && PC.listColors(t.image).length <= 24 && t.names.length === 24, 'tiles ' + th); }
{ const t = PC.makeTiles('meadow'), d = t.image.data; let seam = 0; for (const id of [1, 9, 16, 17, 18, 19]) { const tx = (id % 8) * 16, ty = (id / 8 | 0) * 16; for (let y = 0; y < 16; y++) if (!d[((ty + y) * 128 + tx) * 4 + 3] || !d[((ty + y) * 128 + tx + 15) * 4 + 3]) seam++; } ok(seam === 0, 'repeating tiles have no transparent seam'); }

console.log(fail ? ('\nNG  ' + fail + ' failed, ' + pass + ' passed') : ('\nOK  ' + pass + ' checks passed'));
process.exit(fail ? 1 : 0);
