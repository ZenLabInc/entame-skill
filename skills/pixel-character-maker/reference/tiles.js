// pixel-character-maker / tiles.js — 地面のタイルの最小の組(16x16、8 列 × 3 段)
// A minimal ground tileset: side-view terrain and platforms (rows 0-1) and top-down ground (row 2).
(function (root) {
  'use strict';
  const PC = root.PixelChar;
  const TS = 16, COLS = 8, ROWS = 3;
  // 色の組:g 草 / d 土 / s 石 / w 水 / k 木。それぞれ [影, 基本, 光]
  const THEMES = {
    meadow: { g: ['#3f8f5a', '#5fb562', '#9bd86b'], d: ['#7a4b3a', '#a56a48', '#c88d5e'], s: ['#6d7285', '#9aa0ac', '#c6cbd3'], w: ['#3c6fc4', '#58a0e0', '#a7dcf2'], k: ['#6e4a35', '#9a6b42', '#c79a62'], ink: '#2b2233', flower: ['#f08fb0', '#f2c744'] },
    snow:   { g: ['#a9c3df', '#e4eef7', '#ffffff'], d: ['#5b6b8c', '#7f93b2', '#a5b8d0'], s: ['#59607a', '#8b93ab', '#bcc4d6'], w: ['#3a67b0', '#5b93d6', '#b5def5'], k: ['#5e4638', '#86654a', '#b08a66'], ink: '#27233a', flower: ['#6cbbe6', '#ffffff'] },
    desert: { g: ['#c9953f', '#e8bf62', '#f7e08f'], d: ['#9c5b33', '#c47d44', '#e0a465'], s: ['#8a6a55', '#b89478', '#dcc2a0'], w: ['#2f8f96', '#4fc0b8', '#b2ece0'], k: ['#6e4a35', '#9a6b42', '#c79a62'], ink: '#3a2430', flower: ['#d9463e', '#f2c744'] },
    night:  { g: ['#255a5c', '#357f72', '#5fb08a'], d: ['#3a3355', '#554a78', '#77699c'], s: ['#3b3f5c', '#5c6285', '#8a90b0'], w: ['#27407f', '#3a63b0', '#7fa8e0'], k: ['#4a3545', '#6b4d5a', '#94707a'], ink: '#191628', flower: ['#f2c744', '#fff4b0'] }
  };
  const NAMES = ['top_left', 'top', 'top_right', 'platform_left', 'platform', 'platform_right', 'tuft', 'flower',
    'left', 'fill', 'right', 'block', 'stone', 'crate', 'rock', 'sign',
    'td_grass', 'td_grass2', 'td_path', 'td_water', 'td_stone', 'td_bush', 'td_flowers', 'td_path_edge'];

  function makeTiles(theme, seed) {
    const T = typeof theme === 'object' ? theme : (THEMES[theme] || THEMES.meadow);
    const img = PC.newImage(TS * COLS, TS * ROWS);
    const rnd = PC.rng(seed || 11);
    const put = (t, x, y, hex) => { if (x < 0 || y < 0 || x >= TS || y >= TS || !hex) return; const c = PC.hexToRgb(hex), i = (((t / COLS | 0) * TS + y) * img.w + (t % COLS) * TS + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; };
    const clr = (t, x, y) => { const i = (((t / COLS | 0) * TS + y) * img.w + (t % COLS) * TS + x) * 4; img.data[i + 3] = 0; };
    const fill = (t, hex, x0, y0, w, h) => { for (let y = y0 || 0; y < (y0 || 0) + (h || TS); y++) for (let x = x0 || 0; x < (x0 || 0) + (w || TS); x++) put(t, x, y, hex); };
    // 土:2 点の短い線をまばらに(1 点のごみにしない)
    const dirt = (t, y0) => { fill(t, T.d[1], 0, y0, TS, TS - y0); for (let k = 0; k < 5; k++) { const x = 1 + (rnd() * 12 | 0), y = y0 + 2 + (rnd() * (TS - y0 - 4) | 0), c = rnd() < 0.5 ? T.d[0] : T.d[2]; put(t, x, y, c); put(t, x + 1, y, c); if (c === T.d[0]) put(t, x + 1, y + 1, c); } };
    // 草の帯:上 1 行が光、下の縁はぎざぎざ
    const grass = (t, teeth) => { fill(t, T.g[1], 0, 0, TS, 4); for (let x = 0; x < TS; x++) { put(t, x, 0, T.g[2]); const n = teeth[x % teeth.length]; for (let y = 4; y < 4 + n; y++) put(t, x, y, T.g[1]); put(t, x, 3 + n, T.g[0]); } put(t, 3, 1, T.g[2]); put(t, 4, 1, T.g[2]); put(t, 10, 2, T.g[0]); put(t, 11, 2, T.g[0]); };
    const teeth = [1, 1, 2, 2, 1, 0, 0, 1, 2, 1, 1, 0, 1, 2, 2, 1];
    // 0-2 上の段、8-10 中の段
    for (const [t, side] of [[0, -1], [1, 0], [2, 1]]) { dirt(t, 0); grass(t, teeth); if (side) { const x = side < 0 ? 0 : TS - 1; for (let y = 1; y < TS; y++) put(t, x, y, y < 5 ? T.g[0] : T.d[0]); clr(t, x, 0); put(t, x + (side < 0 ? 1 : -1), 0, T.g[2]); } }
    for (const [t, side] of [[8, -1], [9, 0], [10, 1]]) { dirt(t, 0); if (side) { const x = side < 0 ? 0 : TS - 1; for (let y = 0; y < TS; y++) put(t, x, y, T.d[0]); } }
    // 3-5 うすい足場(木の板、上 6 行)
    for (const [t, side] of [[3, -1], [4, 0], [5, 1]]) { fill(t, T.k[1], 0, 0, TS, 5); fill(t, T.k[2], 0, 0, TS, 1); fill(t, T.k[0], 0, 4, TS, 1); fill(t, T.ink, 0, 5, TS, 1); put(t, 7, 1, T.k[0]); put(t, 7, 2, T.k[0]); put(t, 7, 3, T.k[0]); if (side) { const x = side < 0 ? 0 : TS - 1; for (let y = 0; y < 6; y++) put(t, x, y, T.ink); put(t, x + (side < 0 ? 1 : -1), 2, T.k[2]); put(t, x + (side < 0 ? 2 : -2), 2, T.k[2]); } else { put(t, 2, 2, T.k[2]); put(t, 3, 2, T.k[2]); put(t, 11, 2, T.k[2]); put(t, 12, 2, T.k[2]); } }
    // 6 草むら、7 花(透明の上に)
    for (const [x, hgt] of [[3, 4], [4, 6], [5, 3], [8, 5], [9, 7], [10, 4], [12, 3]]) for (let y = 0; y < hgt; y++) put(6, x + (y > 4 ? 1 : 0), TS - 1 - y, y === hgt - 1 ? T.g[2] : (x % 2 ? T.g[1] : T.g[0]));
    for (let y = 9; y < TS; y++) put(7, 8, y, T.g[0]); put(7, 7, 12, T.g[1]); put(7, 6, 11, T.g[1]); put(7, 9, 13, T.g[1]); put(7, 10, 12, T.g[1]);
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1]]) put(7, 8 + dx, 7 + dy, T.flower[0]); put(7, 8, 7, T.flower[1]); put(7, 7, 6, T.flower[0]); put(7, 9, 8, T.flower[0]); put(7, 7, 8, T.flower[0]);
    // 11 1 マスの足場(草つき)
    dirt(11, 0); grass(11, teeth); for (let y = 1; y < TS; y++) { put(11, 0, y, y < 5 ? T.g[0] : T.d[0]); put(11, TS - 1, y, y < 5 ? T.g[0] : T.d[0]); } clr(11, 0, 0); clr(11, TS - 1, 0); fill(11, T.d[0], 0, TS - 1, TS, 1); clr(11, 0, TS - 1); clr(11, TS - 1, TS - 1);
    // 12 石のブロック、20 石の床
    const bricks = (t) => { fill(t, T.s[1]); for (let y = 0; y < TS; y += 8) { fill(t, T.s[2], 0, y, TS, 1); fill(t, T.s[0], 0, y + 7, TS, 1); const off = y % 16 ? 8 : 0; for (let yy = y; yy < y + 8; yy++) { put(t, off, yy, T.s[0]); put(t, (off + 15) % 16, yy, T.s[0]); } } put(t, 4, 3, T.s[2]); put(t, 5, 3, T.s[2]); put(t, 11, 12, T.s[0]); put(t, 12, 12, T.s[0]); };
    bricks(12); bricks(20);
    // 13 木箱
    fill(13, T.k[1]); for (let i = 0; i < TS; i++) { put(13, i, 0, T.ink); put(13, i, TS - 1, T.ink); put(13, 0, i, T.ink); put(13, TS - 1, i, T.ink); } for (let i = 1; i < TS - 1; i++) { put(13, i, 1, T.k[2]); put(13, i, TS - 2, T.k[0]); put(13, 1, i, T.k[2]); put(13, TS - 2, i, T.k[0]); } for (let i = 3; i < TS - 3; i++) { put(13, i, i, T.k[0]); put(13, i + 1, i, T.k[0]); put(13, TS - 1 - i, i, T.k[0]); put(13, TS - 2 - i, i, T.k[0]); }
    // 14 岩、15 立て札(透明の上に)
    const rock = [[5, 10], [3, 12], [2, 13], [2, 13], [1, 14], [1, 14]];
    rock.forEach((sp, j) => { for (let x = sp[0]; x <= sp[1]; x++) put(14, x, 10 + j, j === 0 ? T.s[2] : (x > sp[1] - 3 || j === 5 ? T.s[0] : T.s[1])); }); put(14, 4, 12, T.s[2]); put(14, 5, 12, T.s[2]); put(14, 4, 11, T.s[2]);
    fill(15, T.k[1], 2, 3, 12, 7); fill(15, T.k[2], 2, 3, 12, 1); fill(15, T.k[0], 2, 9, 12, 1); fill(15, T.k[0], 7, 10, 2, 6); for (const x of [4, 5, 6, 7, 8, 9, 10, 11]) put(15, x, 5, T.ink); for (const x of [4, 5, 6, 7, 8, 9]) put(15, x, 7, T.ink);
    // 16-23 上から見た地面
    const tdGrass = (t, tufts) => { fill(t, T.g[1]); for (let k = 0; k < 4; k++) { const x = 1 + (rnd() * 12 | 0), y = 1 + (rnd() * 13 | 0), c = k % 2 ? T.g[2] : T.g[0]; put(t, x, y, c); put(t, x + 1, y, c); } if (tufts) for (const [x, y] of [[3, 4], [11, 9]]) { put(t, x, y, T.g[2]); put(t, x - 1, y + 1, T.g[2]); put(t, x + 1, y + 1, T.g[2]); put(t, x, y + 1, T.g[0]); put(t, x, y + 2, T.g[0]); } };
    tdGrass(16, false); tdGrass(17, true);
    fill(18, T.d[2]); for (let k = 0; k < 5; k++) { const x = 1 + (rnd() * 12 | 0), y = 1 + (rnd() * 13 | 0); put(18, x, y, T.d[1]); put(18, x + 1, y, T.d[1]); if (k < 2) put(18, x, y + 1, T.d[1]); }
    fill(19, T.w[1]); for (const [x, y, n] of [[2, 3, 4], [9, 6, 5], [4, 10, 3], [10, 13, 4]]) { for (let i = 0; i < n; i++) put(19, x + i, y, T.w[2]); put(19, x + 1, y + 1, T.w[0]); put(19, x + 2, y + 1, T.w[0]); }
    // 21 しげみ:丸を 3 つ合わせた形を 1 つのかたまりとして塗る(左上が光、右下が影、下に濃い線)
    tdGrass(21, false);
    { const inB = (x, y) => [[8, 8, 5.2], [4.5, 9.5, 3.2], [11.5, 9.5, 3.2], [7, 5.5, 3.4]].some(([cx, cy, r]) => (x - cx) * (x - cx) + (y - cy) * (y - cy) * 1.25 <= r * r);
      for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { if (!inB(x, y)) continue; const low = !inB(x, y + 1), hi = !inB(x, y - 1) || !inB(x - 1, y - 1); put(21, x, y, low ? T.ink : (hi && x < 11 ? T.g[2] : (x + y > 19 || !inB(x + 1, y + 1) ? T.g[0] : T.g[1]))); }
      for (const [x, y] of [[6, 8], [7, 8], [9, 10], [10, 10]]) put(21, x, y, T.g[0]); }
    tdGrass(22, false); for (const [x, y, c] of [[4, 4, 0], [11, 6, 1], [6, 11, 1], [12, 12, 0]]) { put(22, x, y - 1, T.flower[c]); put(22, x - 1, y, T.flower[c]); put(22, x + 1, y, T.flower[c]); put(22, x, y + 1, T.flower[c]); put(22, x, y, T.flower[1 - c]); }
    tdGrass(23, false); for (let y = 0; y < TS; y++) { const e = 7 + [0, 1, 1, 0, -1, -1, 0, 1][y % 8]; for (let x = e; x < TS; x++) put(23, x, y, T.d[2]); put(23, e, y, T.d[1]); put(23, e - 1, y, T.g[0]); }
    return { image: img, tile: TS, columns: COLS, rows: ROWS, names: NAMES.slice(), theme: T };
  }
  // Tiled のタイルセット(.tsj)/ Tiled tileset JSON(未確認:Tiled で開いていない)
  function tilesToTSJ(tiles, imageName) {
    return { type: 'tileset', version: '1.10', tiledversion: '1.10.2', name: 'ground', image: imageName, imagewidth: tiles.image.w, imageheight: tiles.image.h, tilewidth: TS, tileheight: TS, columns: COLS, tilecount: COLS * ROWS, margin: 0, spacing: 0,
      tiles: tiles.names.map((n, id) => ({ id, type: n })) };
  }
  // 見本の地形(横から見た 1 画面ぶん)。数字はタイルの番号 + 1、0 は空(Tiled の gid と同じ)
  function sampleMap(w, h) {
    w = w || 24; h = h || 8; const d = new Array(w * h).fill(0); const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = t + 1; };
    for (let x = 0; x < w; x++) { set(x, h - 2, x === 0 ? 0 : (x === w - 1 ? 2 : 1)); set(x, h - 1, x === 0 ? 8 : (x === w - 1 ? 10 : 9)); }
    for (const [x, y, n] of [[5, h - 5, 4], [15, h - 6, 3]]) for (let i = 0; i < n; i++) set(x + i, y, i === 0 ? 3 : (i === n - 1 ? 5 : 4));
    for (const [x, t] of [[2, 6], [9, 7], [12, 14], [19, 6], [21, 15]]) set(x, h - 3, t);
    return { width: w, height: h, data: d };
  }
  function mapToTMJ(map, tsjName) {
    return { type: 'map', version: '1.10', tiledversion: '1.10.2', orientation: 'orthogonal', renderorder: 'right-down', infinite: false, width: map.width, height: map.height, tilewidth: TS, tileheight: TS, nextlayerid: 2, nextobjectid: 1,
      tilesets: [{ firstgid: 1, source: tsjName }], layers: [{ id: 1, name: 'ground', type: 'tilelayer', x: 0, y: 0, width: map.width, height: map.height, opacity: 1, visible: true, data: map.data }] };
  }
  function renderMap(tiles, map, bg) {
    const img = PC.newImage(map.width * TS, map.height * TS); if (bg) PC.fillImage(img, bg);
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) { const t = map.data[y * map.width + x]; if (!t) continue; PC.blitImage(img, PC.cropImage(tiles.image, ((t - 1) % COLS) * TS, ((t - 1) / COLS | 0) * TS, TS, TS), x * TS, y * TS); }
    return img;
  }
  Object.assign(PC, { makeTiles, tilesToTSJ, sampleMap, mapToTMJ, renderMap, TILE_THEMES: THEMES, TILE_NAMES: NAMES });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
