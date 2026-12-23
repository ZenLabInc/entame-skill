// pixel-character-maker / dotify.js — 自分の絵(RGBA)を、にじみのないドット絵に変える
// Turn any picture into crisp pixel art: find the pixel grid, shrink by the dominant color, limit the palette,
// remove soft alpha and stray pixels, optionally add an outline.
(function (root) {
  'use strict';
  const PC = root.PixelChar;

  // AI が描いた「ドット絵風」の絵の、1 ドットの大きさ(px)を見つける。見つからなければ 0。
  // 縦と横の色の変わり目が、何 px おきに並ぶかを調べる。
  function detectGrid(img, maxSize) {
    const { w, h, data } = img; maxSize = maxSize || 48;
    const lum = (i) => data[i + 3] < 128 ? -40 : (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11);
    const ex = new Float64Array(w), ey = new Float64Array(h);
    for (let y = 0; y < h; y++) for (let x = 1; x < w; x++) { ex[x] += Math.abs(lum((y * w + x) * 4) - lum((y * w + x - 1) * 4)); }
    for (let y = 1; y < h; y++) for (let x = 0; x < w; x++) { ey[y] += Math.abs(lum((y * w + x) * 4) - lum(((y - 1) * w + x) * 4)); }
    // 自己相関:変わり目の並びを s だけずらして重ねたとき、どれだけ重なるか
    const ac = (e, n) => {
      let m = 0; for (let i = 0; i < n; i++) m += e[i]; m /= n;
      let v = 0; for (let i = 0; i < n; i++) v += (e[i] - m) * (e[i] - m);
      const r = new Float64Array(maxSize + 2);
      if (!v) return r;
      for (let s = 1; s <= maxSize + 1 && s < n / 3; s++) { let a = 0; for (let i = 0; i + s < n; i++) a += (e[i] - m) * (e[i + s] - m); r[s] = a / v * n / (n - s); }
      return r;
    };
    const rx = ac(ex, w), ry = ac(ey, h), r = new Float64Array(maxSize + 2);
    for (let s = 0; s < r.length; s++) r[s] = (rx[s] + ry[s]) / 2;
    let top = 0; for (let s = 2; s <= maxSize; s++) if (r[s] > r[s - 1] && r[s] >= r[s + 1] && r[s] > top) top = r[s];
    if (top < 0.1) return { size: 0, score: top, phaseX: 0, phaseY: 0 };
    let size = 0;
    for (let s = 2; s <= maxSize; s++) if (r[s] > r[s - 1] && r[s] >= r[s + 1] && r[s] >= top * 0.7) { size = s; break; }   // いちばん小さい山 = 1 ドットの大きさ
    if (!size) return { size: 0, score: top, phaseX: 0, phaseY: 0 };
    // 半分ずらした所が谷になっていなければ、格子ではない(なめらかな絵)
    if (r[size] - r[Math.max(1, Math.round(size / 2))] < 0.15) return { size: 0, score: +r[size].toFixed(3), phaseX: 0, phaseY: 0 };
    // 山の両どなりから、小数の大きさを見積もる
    const a = r[size - 1], b = r[size], c = r[size + 1], den = a - 2 * b + c;
    let fsize = size + (den < 0 ? 0.5 * (a - c) / den : 0);
    // 画像の幅をその大きさで割ったときに整数に近ければ、そちらに合わせる
    if (w % size === 0 && h % size === 0) fsize = size;   // 幅も高さも割り切れるなら整数
    else for (const n of [w, h]) { const k = Math.round(n / fsize); if (k > 0 && Math.abs(n / k - fsize) < 0.35) { fsize = n / k; break; } }
    const phase = (e, n) => { let best = -1, bp = 0; for (let p = 0; p < fsize; p += 0.5) { let on = 0; for (let k = p; k < n; k += fsize) { const i = Math.round(k); if (i < n) on += e[i]; } if (on > best) { best = on; bp = p; } } return bp; };
    return { size: +fsize.toFixed(3), score: +r[size].toFixed(3), phaseX: phase(ex, w), phaseY: phase(ey, h) };
  }

  // 背景を透明にする:四すみが同じような色なら、ふちからつながる同じ色を消す
  function removeBackground(img, tol) {
    const { w, h, data } = img; tol = tol === undefined ? 28 : tol;
    let hasAlpha = false; for (let i = 3; i < data.length; i += 4) if (data[i] < 250) { hasAlpha = true; break; }
    if (hasAlpha) return { image: img, removed: false };
    const c = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4].map(i => [data[i], data[i + 1], data[i + 2]]);
    for (let i = 1; i < 4; i++) if (PC.colorDist(c[0], c[i]) > tol * 2) return { image: img, removed: false };
    const out = { w, h, data: new Uint8ClampedArray(data) };
    const seen = new Uint8Array(w * h), st = [];
    for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); } for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
    while (st.length) { const p = st.pop(); if (seen[p]) continue; seen[p] = 1; const i = p * 4;
      if (PC.colorDist([data[i], data[i + 1], data[i + 2]], c[0]) > tol * 2.2) continue;
      out.data[i + 3] = 0; const x = p % w, y = (p / w) | 0;
      if (x > 0) st.push(p - 1); if (x < w - 1) st.push(p + 1); if (y > 0) st.push(p - w); if (y < h - 1) st.push(p + w); }
    return { image: out, removed: true };
  }

  // 色を n 色にしぼる(中央値で分けてから、平均でならす)。戻り値は [r,g,b] の並び
  function quantize(pixels, n) {
    if (!pixels.length) return [];
    let boxes = [pixels.slice()];
    while (boxes.length < n) {
      let bi = -1, br = 0, bc = 0;
      boxes.forEach((b, i) => { if (b.length < 2) return; for (let c = 0; c < 3; c++) { let mn = 255, mx = 0; for (const p of b) { if (p[c] < mn) mn = p[c]; if (p[c] > mx) mx = p[c]; } const rng = (mx - mn) * (c === 1 ? 1.2 : 1) * Math.sqrt(b.length); if (rng > br) { br = rng; bi = i; bc = c; } } });
      if (bi < 0 || br === 0) break;
      const b = boxes[bi].sort((p, q) => p[bc] - q[bc]); const mid = b.length >> 1;
      boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid));
    }
    let cents = boxes.map(b => { const s = [0, 0, 0]; for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return s.map(v => v / b.length); });
    for (let it = 0; it < 6; it++) {
      const sum = cents.map(() => [0, 0, 0, 0]);
      for (const p of pixels) { let bi = 0, bd = Infinity; for (let i = 0; i < cents.length; i++) { const d = PC.colorDist(p, cents[i]); if (d < bd) { bd = d; bi = i; } } const s = sum[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
      cents = cents.map((c, i) => sum[i][3] ? [sum[i][0] / sum[i][3], sum[i][1] / sum[i][3], sum[i][2] / sum[i][3]] : c);
    }
    return cents.map(c => c.map(Math.round));
  }

  // 本体。opt: height(できあがりの高さ px)| grid('auto' か 1 ドットの px)| colors(色数)| palette(色の一覧にそろえる)
  //   alpha(透明の境、既定 128)| bg('auto' = 単色の背景を消す)| clean(孤立した点を消す、既定 true)| outline(色。'auto' で一番暗い色)
  // 戻り値 {image, palette:[hex], grid, removedBg, cleaned}
  function dotify(src, opt) {
    opt = opt || {};
    let img = src, removedBg = false;
    if (opt.bg === 'auto' || opt.bg === undefined) { const r = removeBackground(img, opt.bgTolerance); img = r.image; removedBg = r.removed; }
    const { w, h, data } = img;
    let cell, px = 0, py = 0, grid = null;
    if (opt.grid === 'auto') { grid = detectGrid(src);   // 背景を消す前の絵で見る(消した後は、ぼけた縁が格子とずれる)
      if (grid.size) { cell = grid.size; px = grid.phaseX % cell; py = grid.phaseY % cell; } }
    else if (typeof opt.grid === 'number') cell = opt.grid;
    if (!cell) cell = h / (opt.height || 48);
    if (cell < 1) cell = 1;
    const ow = Math.max(1, Math.round((w - px) / cell)), oh = Math.max(1, Math.round((h - py) / cell));
    const at = opt.alpha === undefined ? 128 : opt.alpha;
    // 1. 縮める:マスの中でいちばん多い色(にじんだ中間色ではなく、もとの色が残る)
    const out = PC.newImage(ow, oh); const cols = [];
    for (let oy = 0; oy < oh; oy++) for (let ox = 0; ox < ow; ox++) {
      const x0 = px + ox * cell, y0 = py + oy * cell, n = Math.max(1, Math.min(6, Math.ceil(cell)));
      const bins = new Map(); let opaque = 0, total = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const sx = Math.min(w - 1, Math.max(0, Math.floor(x0 + (i + 0.5) * cell / n))), sy = Math.min(h - 1, Math.max(0, Math.floor(y0 + (j + 0.5) * cell / n)));
        const k = (sy * w + sx) * 4; total++;
        if (data[k + 3] < at) continue; opaque++;
        const key = ((data[k] >> 4) << 8) | ((data[k + 1] >> 4) << 4) | (data[k + 2] >> 4);
        const wgt = (i > 0 && i < n - 1 && j > 0 && j < n - 1) ? 2 : 1;      // マスのまん中を重く見る(ふちのにじみを避ける)
        let b = bins.get(key); if (!b) { b = [0, 0, 0, 0]; bins.set(key, b); }
        b[0] += data[k] * wgt; b[1] += data[k + 1] * wgt; b[2] += data[k + 2] * wgt; b[3] += wgt;
      }
      if (opaque * 2 < total) continue;
      let best = null; bins.forEach(b => { if (!best || b[3] > best[3]) best = b; });
      const o = (oy * ow + ox) * 4; out.data[o] = best[0] / best[3]; out.data[o + 1] = best[1] / best[3]; out.data[o + 2] = best[2] / best[3]; out.data[o + 3] = 255;
      cols.push([out.data[o], out.data[o + 1], out.data[o + 2]]);
    }
    // 2. 色をしぼる
    let pal = opt.palette ? opt.palette.map(PC.hexToRgb) : quantize(cols, opt.colors || 16);
    const near = (r, g, b) => { let bi = 0, bd = Infinity; for (let i = 0; i < pal.length; i++) { const d = PC.colorDist([r, g, b], pal[i]); if (d < bd) { bd = d; bi = i; } } return bi; };
    const idx = new Int16Array(ow * oh).fill(-1);
    for (let i = 0; i < ow * oh; i++) if (out.data[i * 4 + 3]) idx[i] = near(out.data[i * 4], out.data[i * 4 + 1], out.data[i * 4 + 2]);
    // 3. 孤立した点を消す:まわり 8 つに同じ色がなく、7 つ以上が同じ別の色なら、その色にする。体から離れた 2 点以下のかたまりは消す
    let cleaned = 0;
    if (opt.clean !== false) {
      for (let pass = 0; pass < 2; pass++) {
        const cp = new Int16Array(idx);
        for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
          const k = cp[y * ow + x]; const cnt = {}; let same = 0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const xx = x + i, yy = y + j; const q = (xx < 0 || yy < 0 || xx >= ow || yy >= oh) ? -1 : cp[yy * ow + xx]; if (q === k) same++; else cnt[q] = (cnt[q] || 0) + 1; }
          if (same) continue;
          let mk = null, mx = 0; for (const c in cnt) if (cnt[c] > mx) { mx = cnt[c]; mk = +c; }
          if (mx >= 7) { idx[y * ow + x] = mk; cleaned++; }
        }
      }
      const seen = new Uint8Array(ow * oh);
      for (let s = 0; s < ow * oh; s++) { if (idx[s] < 0 || seen[s]) continue; const comp = [], st = [s]; seen[s] = 1;
        while (st.length) { const p = st.pop(); comp.push(p); const x = p % ow, y = (p / ow) | 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= ow || yy >= oh) continue; const q = yy * ow + xx; if (idx[q] >= 0 && !seen[q]) { seen[q] = 1; st.push(q); } } }
        if (comp.length <= 2) { for (const p of comp) idx[p] = -1; cleaned += comp.length; } }
    }
    // 4. 輪郭(たのんだときだけ)
    if (opt.outline) {
      let oc;
      if (opt.outline === 'auto' || opt.outline === true) { let d = pal[0] || [0, 0, 0]; for (const c of pal) if (c[0] + c[1] + c[2] < d[0] + d[1] + d[2]) d = c; oc = [Math.round(d[0] * 0.5), Math.round(d[1] * 0.45), Math.round(d[2] * 0.6)]; }
      else oc = PC.hexToRgb(opt.outline);
      pal = pal.concat([oc]); const oi = pal.length - 1, add = [];
      for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { if (idx[y * ow + x] >= 0) continue; if ((x > 0 && idx[y * ow + x - 1] >= 0) || (x < ow - 1 && idx[y * ow + x + 1] >= 0) || (y > 0 && idx[(y - 1) * ow + x] >= 0) || (y < oh - 1 && idx[(y + 1) * ow + x] >= 0)) add.push(y * ow + x); }
      for (const p of add) idx[p] = oi;
    }
    const res = PC.newImage(ow, oh);
    for (let i = 0; i < ow * oh; i++) { if (idx[i] < 0) continue; const c = pal[idx[i]]; res.data[i * 4] = c[0]; res.data[i * 4 + 1] = c[1]; res.data[i * 4 + 2] = c[2]; res.data[i * 4 + 3] = 255; }
    return { image: res, palette: PC.listColors(res).map(c => c.hex), grid, cell, removedBg, cleaned };
  }
  Object.assign(PC, { dotify, detectGrid, removeBackground, quantize });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
