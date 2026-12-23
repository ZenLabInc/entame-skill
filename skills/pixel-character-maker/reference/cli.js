#!/usr/bin/env node
// pixel-character-maker / cli.js — コマンドの入口(Node 18 以上、追加のインストールなし)
// Command line entry. Node 18+, no npm install.
//   node cli.js make  --words "麦わら帽子の釣り人" --out out/fisher
//   node cli.js make  --spec my.json --style both --out out/hero --scale 4
//   node cli.js words "a fox-eared postman, not a shrine maiden"
//   node cli.js check out/fisher/fisher_tall.png out/fisher/fisher_tall.json
//   node cli.js dotify my.png --height 48 --colors 16 --out out/my_dot.png
//   node cli.js tiles --theme meadow --out out/tiles
//   node cli.js parts
'use strict';
const fs = require('fs'), path = require('path');
const PC = require('./index.js'), png = require('./png.js');

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } } else o._.push(a); }
  return o;
}
const safe = s => String(s || 'character').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'character';
function writeJSON(f, o) { fs.writeFileSync(f, JSON.stringify(o, null, 1)); }
function printCheck(r, label) {
  const s = r.stats;
  console.log((r.ok ? 'OK ' : 'NG ') + label + '  colors=' + s.colors + ' softAlpha=' + s.softAlpha + ' orphans<=' + s.maxOrphans + ' strays<=' + s.maxIslands + ' jaggies<=' + s.maxJaggies);
  for (const n of Object.keys(s.anims)) { const a = s.anims[n]; console.log('   ' + n.padEnd(11) + ' frames=' + a.frames + ' shiftX<=' + a.maxShiftX + ' top<=' + a.maxShiftTop + (a.footSlide === null ? '' : ' footSlide=' + a.footSlide + 'px')); }
  for (const e of r.errors) console.log('   NG [' + e.check + '] ' + (e.frame || e.anim || '') + ' ' + e.msg);
}

const cmds = {
  // キャラを作る:スプライトシート(PNG)・場所の一覧(JSON)・試し見(GIF)・点検の結果
  make(a) {
    let spec, info = null;
    if (a.spec) spec = JSON.parse(fs.readFileSync(a.spec, 'utf8'));
    else if (a.words) { info = PC.fromWords(a.words); spec = info.spec; }
    else throw new Error('--words "言葉" か --spec file.json が要ります / give --words or --spec');
    const out = a.out || 'out'; fs.mkdirSync(out, { recursive: true });
    const name = safe(a.name || spec.id || (a.spec ? path.basename(a.spec, '.json').replace(/\.spec$/, '') : path.basename(out)));
    const styles = (a.style || 'both') === 'both' ? ['chibi', 'tall'] : [a.style];
    const scale = +(a.scale || 4);
    if (info) { console.log('words: ' + a.words); console.log('  matched: ' + (info.matched.join(', ') || '(none)') + (info.dropped.length ? '   dropped (negated): ' + info.dropped.join(', ') : '')); info.notes.forEach(n => console.log('  note: ' + n)); }
    writeJSON(path.join(out, name + '.spec.json'), spec);
    let allOk = true;
    for (const st of styles) {
      const sheet = PC.makeSheet(spec, st, { colors: a.colors ? +a.colors : undefined });
      const base = name + '_' + st, f = n => path.join(out, n);
      png.writePNG(f(base + '.png'), sheet.image);
      writeJSON(f(base + '.json'), PC.toAtlasJSON(sheet, base + '.png'));
      fs.writeFileSync(f(base + '.tres'), PC.toGodotTres(sheet, base + '.png'));
      writeJSON(f(base + '.tsj'), PC.toTiledTSJ(sheet, base + '.png', base));
      writeJSON(f(base + '.unity.json'), PC.toUnityNote(sheet, base + '.png'));
      const p = PC.previewAll(sheet, { scale });
      fs.writeFileSync(f(base + '_preview.gif'), PC.encodeGIF(p.frames, p.delays));
      png.writePNG(f(base + '_x' + scale + '.png'), PC.scaleImage(sheet.image, scale));
      const r = PC.checkSheet(sheet); allOk = allOk && r.ok;
      printCheck(r, base + '.png ' + sheet.image.w + 'x' + sheet.image.h);
      writeJSON(f(base + '.check.json'), r);
    }
    console.log('wrote ' + out + '/' + name + '_*.{png,json,tres,tsj,unity.json,gif}');
    console.log('次に:' + name + '_*_x' + scale + '.png を自分の目で見る / Next: look at the enlarged PNG yourself.');
    if (!allOk) process.exitCode = 1;
  },
  words(a) { const r = PC.fromWords(a._.join(' ') || a.words || ''); console.log(JSON.stringify(r, null, 1)); },
  // 点検:PNG と JSON(このスキルの形か Aseprite の JSON Array / Hash)
  check(a) {
    const img = png.readPNG(a._[0]);
    let r;
    if (a._[1]) { const sheet = PC.sheetFromAtlas(img, JSON.parse(fs.readFileSync(a._[1], 'utf8'))); if (a.speed) for (const n of String(a.anim || 'run').split(',')) if (sheet.anims[n]) sheet.anims[n].speed = +a.speed; r = PC.checkSheet(sheet, a.colors ? { maxColors: +a.colors } : null); }
    else if (a.cell) { const [cw, ch] = String(a.cell).split('x').map(Number); const frames = [], anims = {}; for (let y = 0; y * ch < img.h; y++) { const names = []; for (let x = 0; x * cw < img.w; x++) { const n = 'row' + y + '_' + x; const f = { name: n, anim: 'row' + y, x: x * cw, y: y * ch, w: cw, h: ch }; if (PC.frameStats(img, f).area) { frames.push(f); names.push(n); } } if (names.length) anims['row' + y] = { frames: names, loop: !a.noloop }; } r = PC.checkSheet({ image: img, frames, anims }, a.colors ? { maxColors: +a.colors } : null); }
    else r = PC.checkImage(img, a.colors ? { maxColors: +a.colors } : null);
    printCheck(r, a._[0]);
    if (!r.ok) process.exitCode = 1;
  },
  // 自分の絵をドット絵に / picture → pixel art
  dotify(a) {
    const src = png.readPNG(a._[0]);
    const opt = { colors: +(a.colors || 16), clean: !a.noclean, bg: a.keepbg ? 'keep' : 'auto' };
    if (a.grid) opt.grid = a.grid === 'auto' ? 'auto' : +a.grid; if (a.height) opt.height = +a.height; if (!a.grid && !a.height) opt.grid = 'auto';
    if (a.palette) opt.palette = String(a.palette).split(',').map(s => s[0] === '#' ? s : '#' + s);
    if (a.outline) opt.outline = a.outline === true ? 'auto' : a.outline;
    const r = PC.dotify(src, opt);
    const out = a.out || a._[0].replace(/\.png$/i, '') + '_dot.png'; fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    png.writePNG(out, r.image);
    const k = +(a.scale || Math.max(1, Math.round(512 / Math.max(r.image.w, r.image.h))));
    png.writePNG(out.replace(/\.png$/i, '') + '_x' + k + '.png', PC.scaleImage(r.image, k));
    console.log('in ' + src.w + 'x' + src.h + ' (' + PC.listColors(src).length + ' colors) -> out ' + r.image.w + 'x' + r.image.h + ' (' + r.palette.length + ' colors)  1 dot = ' + (+r.cell.toFixed(2)) + 'px' + (r.grid ? (r.grid.size ? '  grid found' : '  grid not found: used --height ' + (opt.height || 48)) : '') + (r.removedBg ? '  background removed' : '') + '  cleaned ' + r.cleaned + ' px');
    printCheck(PC.checkImage(r.image, { maxColors: opt.colors + (opt.outline ? 1 : 0) }), out);
  },
  // 地面のタイル / ground tiles
  tiles(a) {
    const out = a.out || 'out'; fs.mkdirSync(out, { recursive: true });
    const th = a.theme || 'meadow', t = PC.makeTiles(th, a.seed ? +a.seed : undefined), f = n => path.join(out, n);
    png.writePNG(f('ground_' + th + '.png'), t.image);
    writeJSON(f('ground_' + th + '.tsj'), PC.tilesToTSJ(t, 'ground_' + th + '.png'));
    writeJSON(f('ground_' + th + '.json'), { image: 'ground_' + th + '.png', tile: t.tile, columns: t.columns, rows: t.rows, names: t.names });
    const map = PC.sampleMap(24, 8); writeJSON(f('sample_' + th + '.tmj'), PC.mapToTMJ(map, 'ground_' + th + '.tsj'));
    png.writePNG(f('sample_' + th + '_x3.png'), PC.scaleImage(PC.renderMap(t, map, '#bfe3f2'), 3));
    console.log('wrote ' + out + '/ground_' + th + '.{png,tsj,json}, sample_' + th + '.tmj  (' + t.columns * t.rows + ' tiles, ' + PC.listColors(t.image).length + ' colors)');
  },
  // 部品の一覧 / parts catalog
  parts() {
    const L = (t, o) => console.log(t.padEnd(9) + Object.keys(o).join(' '));
    L('outfit', PC.OUTFITS); L('species', PC.SPECIES); L('hair', PC.HAIR_STYLES); L('eyes', Object.assign({}, PC.EYES, { screen: 1, visor: 1, cyclops: 1, shades: 1 })); L('hat', PC.HATS); L('weapon', PC.ITEMS);
    console.log('acc      scarf cape glasses mask bag basket backpack quiver swordback');
    console.log('age      child adult elder        beard  true mustache goatee');
    L('skin', PC.SKIN); L('hairColor', PC.HAIRC); L('colors', PC.COLORS);
    console.log('tiles    ' + Object.keys(PC.TILE_THEMES).join(' '));
  }
};
if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmds[cmd]) { console.log('usage: node cli.js <make|words|check|dotify|tiles|parts> ...  (see the top of cli.js)'); process.exit(cmd ? 1 : 0); }
  try { cmds[cmd](args(rest)); } catch (e) { console.error('error: ' + e.message); process.exit(1); }
}
module.exports = cmds;
