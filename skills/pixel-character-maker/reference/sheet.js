// pixel-character-maker / sheet.js — スプライトシートと、コマの場所の一覧(JSON)を作る
// Build sprite sheets and the frame-list JSON (Aseprite / TexturePacker style array, Godot SpriteFrames, Tiled tileset).
(function (root) {
  'use strict';
  const PC = root.PixelChar;

  // style: 'chibi'(32x32、4 方向 × 4 コマ)| 'tall'(64x64、6 つの動き)
  // 戻り値 {image, cell, cols, rows, frames, anims, palette, spec, style}
  function makeSheet(spec, style, opt) {
    opt = opt || {};
    spec = PC.normalize(spec);
    style = style || spec.style || 'chibi';
    const pal = PC.buildPalette(spec.colors);
    const fr = style === 'tall' ? PC.tallFrames(spec) : PC.chibiFrames(spec);
    const cw = style === 'tall' ? PC.TALL.W : PC.CHIBI.W, ch = style === 'tall' ? PC.TALL.H : PC.CHIBI.H;
    const cols = Math.max(...fr.map(f => f.col)) + 1, rows = Math.max(...fr.map(f => f.row)) + 1;
    let image = PC.newImage(cols * cw, rows * ch);
    const frames = [], anims = {};
    for (const f of fr) {
      PC.blitImage(image, f.grid.toImage(pal), f.col * cw, f.row * ch);
      const name = f.anim + '_' + f.index;
      frames.push({ name, anim: f.anim, index: f.index, x: f.col * cw, y: f.row * ch, w: cw, h: ch, feet: f.grid.meta ? f.grid.meta.feet : undefined });
      if (!anims[f.anim]) {
        const A = style === 'tall' ? PC.TALL.ANIMS[f.anim] : { fps: 6, loop: true };
        anims[f.anim] = { fps: A.fps, loop: !!A.loop, frames: [] };
        const floats = !!(PC.SPECIES[PC.normalize(spec).species] || {}).legless;   // 足のない種族は浮いている:接地と滑りを見ない
        if (floats) anims[f.anim].float = true;
        if (A.speed) anims[f.anim][floats ? 'moveSpeed' : 'speed'] = A.speed;          // 1 コマあたりに進む px(足が滑らない速さ)
      }
      anims[f.anim].frames.push(name);
    }
    // 色数の上限(既定 32)。超えたら、いちばん近い色どうしをまとめる
    const maxColors = opt.colors || 32;
    if (listColors(image).length > maxColors) image = limitColors(image, maxColors);
    return { image, cell: { w: cw, h: ch }, cols, rows, frames, anims, style, spec, palette: listColors(image),
      pivot: { x: style === 'tall' ? 34.5 / cw : 0.5, y: style === 'tall' ? 69 / ch : 47 / ch } };
  }

  // 使っている色の一覧(透明をのぞく)/ list of opaque colors
  function listColors(img) {
    const m = new Map();
    for (let i = 0; i < img.w * img.h; i++) { if (img.data[i * 4 + 3] === 0) continue; const k = (img.data[i * 4] << 16) | (img.data[i * 4 + 1] << 8) | img.data[i * 4 + 2]; m.set(k, (m.get(k) || 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ hex: '#' + k.toString(16).padStart(6, '0'), count: n }));
  }
  // 色数を n 色までしぼる:いちばん近い 2 色を、多く使っているほうへまとめるのをくり返す
  function limitColors(img, n) {
    let cols = listColors(img).map(c => ({ rgb: PC.hexToRgb(c.hex), count: c.count, to: null }));
    const alive = cols.slice();
    while (alive.length > n) {
      let bi = 0, bj = 1, bd = Infinity;
      for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) { const d = PC.colorDist(alive[i].rgb, alive[j].rgb); if (d < bd) { bd = d; bi = i; bj = j; } }
      const a = alive[bi], b = alive[bj]; const keep = a.count >= b.count ? a : b, drop = keep === a ? b : a;
      drop.to = keep; keep.count += drop.count; alive.splice(alive.indexOf(drop), 1);
    }
    const map = new Map();
    for (const c of cols) { let t = c; while (t.to) t = t.to; map.set((c.rgb[0] << 16) | (c.rgb[1] << 8) | c.rgb[2], t.rgb); }
    const out = PC.newImage(img.w, img.h);
    for (let i = 0; i < img.w * img.h; i++) { if (img.data[i * 4 + 3] === 0) continue; const t = map.get((img.data[i * 4] << 16) | (img.data[i * 4 + 1] << 8) | img.data[i * 4 + 2]); out.data[i * 4] = t[0]; out.data[i * 4 + 1] = t[1]; out.data[i * 4 + 2] = t[2]; out.data[i * 4 + 3] = 255; }
    return out;
  }

  // ---- 書き出し / exporters -------------------------------------------------
  // Aseprite の「JSON (Array)」と同じ形。Phaser 3 の load.atlas / load.aseprite が読む形(Phaser での読み込みは未確認)。
  function toAtlasJSON(sheet, imageName) {
    const frames = sheet.frames.map(f => ({
      filename: f.name, frame: { x: f.x, y: f.y, w: f.w, h: f.h }, rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: f.w, h: f.h }, sourceSize: { w: f.w, h: f.h },
      duration: Math.round(1000 / sheet.anims[f.anim].fps), pivot: { x: sheet.pivot.x, y: sheet.pivot.y }
    }));
    const frameTags = []; let at = 0;
    for (const name of Object.keys(sheet.anims)) { const n = sheet.anims[name].frames.length; frameTags.push({ name, from: at, to: at + n - 1, direction: 'forward' }); at += n; }
    return {
      frames,
      meta: {
        app: 'pixel-character-maker (https://entame-skill.jp)', version: '1.0', image: imageName, format: 'RGBA8888',
        size: { w: sheet.image.w, h: sheet.image.h }, scale: '1', frameTags,
        // ここから下はこのスキル独自の欄 / custom fields
        cell: sheet.cell, columns: sheet.cols, rows: sheet.rows, style: sheet.style, pivot: sheet.pivot,
        anims: sheet.anims, colors: sheet.palette.map(c => c.hex), spec: sheet.spec
      }
    };
  }
  // Godot 4 の SpriteFrames(.tres)。AnimatedSprite2D の Sprite Frames に入れる(未確認:Godot で開いていない)
  function toGodotTres(sheet, imageName) {
    const L = [];
    L.push('[gd_resource type="SpriteFrames" load_steps=' + (sheet.frames.length + 2) + ' format=3]', '');
    L.push('[ext_resource type="Texture2D" path="res://' + imageName + '" id="1"]', '');
    sheet.frames.forEach((f, i) => { L.push('[sub_resource type="AtlasTexture" id="a' + i + '"]', 'atlas = ExtResource("1")', 'region = Rect2(' + f.x + ', ' + f.y + ', ' + f.w + ', ' + f.h + ')', ''); });
    L.push('[resource]');
    const anims = Object.keys(sheet.anims).map(name => {
      const A = sheet.anims[name];
      const fr = A.frames.map(fn => '{\n"duration": 1.0,\n"texture": SubResource("a' + sheet.frames.findIndex(f => f.name === fn) + '")\n}').join(', ');
      return '{\n"frames": [' + fr + '],\n"loop": ' + (A.loop ? 'true' : 'false') + ',\n"name": &"' + name + '",\n"speed": ' + A.fps.toFixed(1) + '\n}';
    });
    L.push('animations = [' + anims.join(', ') + ']', '');
    return L.join('\n');
  }
  // Tiled のタイルセット(.tsj)。キャラのシートは、動き付きのタイルとして入る(未確認:Tiled で開いていない)
  function toTiledTSJ(sheet, imageName, name) {
    const tiles = [];
    for (const an of Object.keys(sheet.anims)) {
      const A = sheet.anims[an];
      const ids = A.frames.map(fn => { const f = sheet.frames.find(q => q.name === fn); return (f.y / sheet.cell.h) * sheet.cols + (f.x / sheet.cell.w); });
      tiles.push({ id: ids[0], type: an, animation: ids.map(id => ({ tileid: id, duration: Math.round(1000 / A.fps) })) });
    }
    return { type: 'tileset', version: '1.10', tiledversion: '1.10.2', name: name || 'character', image: imageName, imagewidth: sheet.image.w, imageheight: sheet.image.h,
      tilewidth: sheet.cell.w, tileheight: sheet.cell.h, columns: sheet.cols, tilecount: sheet.cols * sheet.rows, margin: 0, spacing: 0, tiles };
  }
  // Unity 用の覚え書き(スライスの数字)。未確認:Unity で読み込んでいない
  function toUnityNote(sheet, imageName) {
    return {
      image: imageName, note: 'Texture Type: Sprite (2D and UI) / Sprite Mode: Multiple / Pixels Per Unit: ' + sheet.cell.h / 2 + ' / Filter Mode: Point (no filter) / Compression: None. Sprite Editor > Slice > Grid By Cell Size.',
      gridByCellSize: { x: sheet.cell.w, y: sheet.cell.h }, pivot: { x: sheet.pivot.x, y: 1 - sheet.pivot.y }, pivotNote: 'Unity の pivot は下が 0 / Unity pivot Y is measured from the bottom',
      sprites: sheet.frames.map(f => ({ name: f.name, rect: { x: f.x, y: sheet.image.h - f.y - f.h, width: f.w, height: f.h } })),
      animations: Object.keys(sheet.anims).map(n => ({ name: n, sampleRate: sheet.anims[n].fps, loop: sheet.anims[n].loop, sprites: sheet.anims[n].frames }))
    };
  }
  // 試し見のコマ(背景つき・拡大)。GIF にするときに使う
  function previewFrames(sheet, animName, opt) {
    opt = opt || {};
    const k = opt.scale || 4, A = sheet.anims[animName], out = [];
    for (const fn of A.frames) {
      const f = sheet.frames.find(q => q.name === fn);
      const cell = PC.cropImage(sheet.image, f.x, f.y, f.w, f.h);
      const bg = PC.fillImage(PC.newImage(f.w, f.h), opt.bg || '#8fb7a0');
      if (opt.ground !== false) { const gy = Math.round(sheet.pivot.y * f.h); for (let y = gy; y < f.h; y++) for (let x = 0; x < f.w; x++) { const i = (y * f.w + x) * 4, c = PC.hexToRgb(y === gy ? '#5f8f6a' : '#7aa784'); bg.data[i] = c[0]; bg.data[i + 1] = c[1]; bg.data[i + 2] = c[2]; } }
      PC.blitImage(bg, cell, 0, 0);
      out.push(PC.scaleImage(bg, k));
    }
    return { frames: out, delay: Math.round(100 / A.fps) };
  }
  // 全部の動きを順に並べた試し見 / all animations in one strip
  function previewAll(sheet, opt) {
    const frames = [], delays = [];
    for (const name of Object.keys(sheet.anims)) {
      const p = previewFrames(sheet, name, opt); const rep = sheet.anims[name].loop ? Math.max(2, Math.round(12 / p.frames.length)) : 1;
      for (let r = 0; r < rep; r++) p.frames.forEach((f, i) => { frames.push(f); delays.push(p.delay); });
      if (!sheet.anims[name].loop) delays[delays.length - 1] = 50;
    }
    return { frames, delays };
  }

  Object.assign(PC, { makeSheet, listColors, limitColors, toAtlasJSON, toGodotTres, toTiledTSJ, toUnityNote, previewFrames, previewAll });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
