// pixel-character-maker / core.js
// 素材の番号と明るさの段で絵を持つ小さなキャンバス、色の段(ランプ)、影と輪郭の自動付け。
// Material-indexed pixel grid, hue-shifted color ramps, automatic shading and outlines.
// MIT License. No dependencies. Works in Node and in the browser.
(function (root) {
  'use strict';
  const PC = root.PixelChar = root.PixelChar || {};

  // ---- 色 / colors -------------------------------------------------------
  function hexToRgb(hex) {
    let h = String(hex).replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d > 0) {
      if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, mx === 0 ? 0 : d / mx, mx];
  }
  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); v = Math.max(0, Math.min(1, v));
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }
  // 色相を target へ deg だけ寄せる / rotate hue toward a target
  function hueToward(h, target, deg) {
    let d = ((target - h + 540) % 360) - 180;
    if (Math.abs(d) <= deg) return target;
    return h + Math.sign(d) * deg;
  }
  // 基本色 1 つから 4 段を作る:[線, 影, 基本, 光]。
  // 影は青紫へ色相を寄せて彩度を上げ、光は黄へ寄せて彩度を下げる(ドット絵の定石)。
  // One base color -> [line, shadow, base, light], with hue shifting.
  function makeRamp(hex) {
    const [r, g, b] = hexToRgb(hex);
    const [h, s, v] = rgbToHsv(r, g, b);
    const gray = s < 0.08;
    const mk = (hh, ss, vv) => rgbToHex(...hsvToRgb(hh, ss, vv));
    const hs = gray ? 250 : hueToward(h, 255, 16), hl = gray ? 50 : hueToward(h, 52, 10);
    const line = mk(gray ? 250 : hueToward(h, 265, 26), Math.min(1, s * 1.1 + 0.22), Math.max(0.13, v * 0.40));
    const dark = mk(hs, Math.min(1, s * 1.12 + 0.07), v * 0.72);
    const light = mk(hl, v > 0.92 ? s * 0.55 : s * 0.82, Math.min(1, v * 1.16 + 0.04));
    return [line, dark, rgbToHex(r, g, b), light];
  }
  // 色どうしの差(見た目に近い重み付き)/ perceptual-ish distance
  function colorDist(a, b) {
    const rm = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
  }

  // ---- 素材 / materials --------------------------------------------------
  // 1 人のキャラが使う素材の枠。色は spec.colors で変える。
  const MATS = ['', 'skin', 'hair', 'eye', 'c1', 'c2', 'c3', 'hat', 'metal', 'leather', 'wood', 'gold', 'white', 'red', 'fx', 'ink', 'item'];
  const MI = {}; MATS.forEach((m, i) => { MI[m] = i; });
  const DEFAULT_COLORS = {
    skin: '#f6c9a4', hair: '#5a3a2e', eye: '#3d6fb5', c1: '#3f7fd0', c2: '#7b5a3c', c3: '#e8c14a', hat: '#c9a25a',
    metal: '#aeb9c6', leather: '#8a5a3a', wood: '#9a6b42', gold: '#f2c744', white: '#f4f1ea', red: '#d9463e', fx: '#ffffff', ink: '#2b2233', item: '#6fb7c9'
  };
  // ほおの赤み・口など、ランプ以外の決め打ち色は skin の影から作る。
  function buildPalette(colors) {
    const c = Object.assign({}, DEFAULT_COLORS, colors || {});
    const pal = [];
    for (let i = 0; i < MATS.length; i++) {
      const name = MATS[i];
      if (!name) { pal.push(null); continue; }
      if (name === 'ink') { pal.push([c.ink, c.ink, c.ink, c.ink]); continue; }
      if (name === 'fx') { pal.push([c.fx, c.fx, c.fx, c.fx]); continue; }
      let ramp = Array.isArray(c[name]) ? c[name].slice(0, 4) : makeRamp(c[name]);
      if (name === 'white') { // 白は光をそのまま、影は青みの灰
        ramp = [makeRamp(c.white)[0], makeRamp(c.white)[1], c.white, c.white];
      }
      pal.push(ramp);
    }
    return pal;
  }

  // ---- グリッド / grid ---------------------------------------------------
  // m: 素材番号(0 = 透明) s: 段(0 線,1 影,2 基本,3 光) p: 部品の番号(大きいほど手前) f: 旗(1 = 自動の影を付けない)
  class Grid {
    constructor(w, h) {
      this.w = w; this.h = h; const n = w * h;
      this.m = new Uint8Array(n); this.s = new Uint8Array(n); this.p = new Uint16Array(n); this.f = new Uint8Array(n);
      this.part = 1; this.ox = 0; this.oy = 0; this.bx = 0; this.by = 0; this.lock = 0; this.parts = [null, { name: 'base' }];
    }
    // 新しい部品を始める。後に始めた部品ほど手前。opts.flat = 自動の影なし、opts.rim = 上の縁に光
    begin(name, opts) {
      this.part = this.parts.length; this.parts.push(Object.assign({ name }, opts || {}));
      this.lock = opts && opts.flat ? 1 : 0;
      return this;
    }
    at(ox, oy) { this.ox = (ox | 0) + this.bx; this.oy = (oy | 0) + this.by; return this; }
    // 全体の原点をずらす(コマの中の余白)/ base offset for everything drawn afterwards
    base(bx, by) { this.bx = bx | 0; this.by = by | 0; this.ox = this.bx; this.oy = this.by; return this; }
    px(x, y, mat, sh) {
      x = (x + this.ox) | 0; y = (y + this.oy) | 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = y * this.w + x;
      if (mat === 0 || mat === '' || mat === null) { this.m[i] = 0; return; }
      this.m[i] = typeof mat === 'number' ? mat : MI[mat];
      this.s[i] = sh === undefined ? 2 : sh; this.p[i] = this.part;
      this.f[i] = (sh !== undefined && sh !== 2) || this.lock ? 1 : 0;
    }
    // 明るさだけを変える(すでに同じ部品が塗ってある所だけ)/ change the shade only where this material is
    tone(x, y, sh, mat) {
      x = (x + this.ox) | 0; y = (y + this.oy) | 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = y * this.w + x;
      if (!this.m[i]) return;
      if (mat !== undefined && this.m[i] !== (typeof mat === 'number' ? mat : MI[mat])) return;
      this.s[i] = sh; this.f[i] = 1;
    }
    get(x, y) { x += this.ox; y += this.oy; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0; return this.m[y * this.w + x]; }
    rect(x, y, w, h, mat, sh) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, mat, sh); }
    hline(x0, x1, y, mat, sh) { if (x1 < x0) { const t = x0; x0 = x1; x1 = t; } for (let x = x0; x <= x1; x++) this.px(x, y, mat, sh); }
    vline(x, y0, y1, mat, sh) { if (y1 < y0) { const t = y0; y0 = y1; y1 = t; } for (let y = y0; y <= y1; y++) this.px(x, y, mat, sh); }
    // 行ごとの [左, 右] で形を塗る。null の行は飛ばす / fill by row spans
    rows(x, y, spans, mat, sh) {
      for (let j = 0; j < spans.length; j++) { const sp = spans[j]; if (!sp) continue; for (let i = sp[0]; i <= sp[1]; i++) this.px(x + i, y + j, mat, sh); }
    }
    // 文字の絵を置く。key: {文字: [素材, 段]}。'.' と ' ' は透明
    art(x, y, lines, key) {
      for (let j = 0; j < lines.length; j++) {
        const ln = lines[j];
        for (let i = 0; i < ln.length; i++) { const k = key[ln[i]]; if (k) this.px(x + i, y + j, k[0], k[1]); }
      }
    }
    // 太さ t の線(1 = 1 点、2 = 2x2、3 = 3x3 の角を落とした筆)
    line(x0, y0, x1, y1, mat, sh, t) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;
      for (;;) {
        this.brush(x0, y0, mat, sh, t);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x0 += sx; }
        if (e2 < dx) { err += dx; y0 += sy; }
      }
    }
    brush(x, y, mat, sh, t) {
      t = t || 1;
      if (t === 1) this.px(x, y, mat, sh);
      else if (t === 2) this.rect(x, y, 2, 2, mat, sh);
      else if (t === 3) this.rect(x - 1, y - 1, 3, 3, mat, sh);
      else if (t === 4) this.rect(x - 2, y - 1, 4, 3, mat, sh);
      else { const r = t / 2; for (let j = -Math.ceil(r); j <= Math.ceil(r); j++) for (let i = -Math.ceil(r); i <= Math.ceil(r); i++) if (i * i + j * j <= r * r + 0.3) this.px(x + i, y + j, mat, sh); }
    }
    // 楕円(中心は半ピクセルも可)/ filled ellipse
    ell(cx, cy, rx, ry, mat, sh) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.01), dy = (y - cy) / (ry + 0.01);
        if (dx * dx + dy * dy <= 1.0) this.px(x, y, mat, sh);
      }
    }
    // 多角形の塗り(点は [x, y] の並び)/ polygon fill, scanline at pixel centers
    poly(pts, mat, sh) {
      let y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
        const xs = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
        }
        xs.sort((p, q) => p - q);
        for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x <= Math.round(xs[i + 1]); x++) this.px(x, y, mat, sh);
      }
    }
    // 別のグリッドを重ねる。rot: 0 | 1(時計回りに 90 度)| 2 | 3、flip: 左右反転
    blit(src, dx, dy, opt) {
      opt = opt || {};
      const rot = opt.rot || 0, base = this.parts.length; let maxp = 0;
      for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
        const i = y * src.w + x; if (!src.m[i]) continue;
        let sx = opt.flip ? src.w - 1 - x : x, sy = y, tx, ty;
        if (rot === 1) { tx = src.h - 1 - sy; ty = sx; } else if (rot === 2) { tx = src.w - 1 - sx; ty = src.h - 1 - sy; }
        else if (rot === 3) { tx = sy; ty = src.w - 1 - sx; } else { tx = sx; ty = sy; }
        tx += dx + this.ox; ty += dy + this.oy;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        const o = ty * this.w + tx;
        this.m[o] = src.m[i]; this.s[o] = src.s[i]; this.f[o] = opt.keepShade ? 1 : src.f[i]; this.p[o] = base + src.p[i];
        if (src.p[i] > maxp) maxp = src.p[i];
      }
      for (let k = 0; k <= maxp; k++) this.parts.push(src.parts[k] || { name: 'blit' });
      this.part = this.parts.length; this.parts.push({ name: 'after-blit' });
    }
    flipX() {
      const w = this.w, h = this.h;
      for (const arr of [this.m, this.s, this.p, this.f]) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w >> 1; x++) {
          const a = y * w + x, b = y * w + (w - 1 - x), t = arr[a]; arr[a] = arr[b]; arr[b] = t;
        }
      }
      return this;
    }

    // ---- 影を自動で付ける / automatic shading ---------------------------
    // 光は左上から。右と下の縁に影、手前の部品の右下に落ち影、同じ色の部品の境目に線。
    // 手で段を決めた点(f = 1)は変えない。
    shade(opts) {
      opts = opts || {};
      const w = this.w, h = this.h, m = this.m, s = this.s, p = this.p, f = this.f;
      const out = new Uint8Array(s);
      const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? -1 : y * w + x;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (!m[i]) continue;
        const pi = p[i], part = this.parts[pi] || {};
        const R = at(x + 1, y), D = at(x, y + 1), L = at(x - 1, y), U = at(x, y - 1);
        const nb = [R, D, L, U];
        // 同じ素材で手前の部品が隣にある → 境目の線(手で段を決めた点にも付ける)
        let sep = false;
        for (const j of nb) if (j >= 0 && m[j] && p[j] > pi && m[j] === m[i] && !(this.parts[p[j]] || {}).nosep && !part.nosep) sep = true;
        if (sep) { out[i] = part.softsep ? 1 : 0; continue; }
        if (f[i]) continue;
        let v = 2;
        // 上か左に手前の部品 → 落ち影
        let cast = false;
        for (const j of [U, L]) if (j >= 0 && m[j] && p[j] > pi && !(this.parts[p[j]] || {}).nocast) cast = true;
        // 右か下が外 → 縁の影
        const rimShadow = (R < 0 || !m[R]) || (D < 0 || !m[D]);
        // 下が別の部品(自分より奥)→ 部品の下の縁
        const lowerEdge = D >= 0 && m[D] && p[D] !== pi && p[D] < pi && part.edge;
        if (cast || rimShadow || lowerEdge) v = 1;
        else if (part.rim && ((U < 0 || !m[U]) || (U >= 0 && p[U] !== pi && p[U] < pi))) v = 3;
        out[i] = v;
      }
      this.s.set(out);
      return this;
    }
    // ---- 輪郭 / outline ---------------------------------------------------
    // 透明で、上下左右のどれかが塗ってある点を輪郭にする(斜めは見ない → 階段が 1 点ずつでつながる)。
    // mode 'ink' = 1 色、'tinted' = 隣の素材の線の色
    outline(mode) {
      const w = this.w, h = this.h, m = this.m;
      const add = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (m[i]) continue;
        let src = -1;
        if (y + 1 < h && m[i + w]) src = i + w; else if (y > 0 && m[i - w]) src = i - w;
        else if (x + 1 < w && m[i + 1]) src = i + 1; else if (x > 0 && m[i - 1]) src = i - 1;
        if (src >= 0 && !(this.parts[this.p[src]] || {}).noline) add.push([i, src]);
      }
      const pid = this.parts.length; this.parts.push({ name: 'outline' });
      for (const [i, src] of add) {
        if (mode === 'tinted' && m[src] !== MI.fx) { this.m[i] = m[src]; this.s[i] = 0; } else { this.m[i] = MI.ink; this.s[i] = 0; }
        this.p[i] = pid; this.f[i] = 1;
      }
      return this;
    }
    // RGBA の画像にする / to RGBA image {w, h, data}
    toImage(pal) {
      const data = new Uint8ClampedArray(this.w * this.h * 4);
      const cache = {};
      for (let i = 0; i < this.m.length; i++) {
        const mi = this.m[i]; if (!mi) continue;
        const key = mi * 4 + this.s[i];
        let c = cache[key]; if (!c) c = cache[key] = hexToRgb(pal[mi][this.s[i]]);
        data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; data[i * 4 + 3] = 255;
      }
      return { w: this.w, h: this.h, data };
    }
  }

  // ---- RGBA 画像の道具 / image helpers -----------------------------------
  function newImage(w, h) { return { w, h, data: new Uint8ClampedArray(w * h * 4) }; }
  function blitImage(dst, src, dx, dy) {
    for (let y = 0; y < src.h; y++) {
      const ty = y + dy; if (ty < 0 || ty >= dst.h) continue;
      for (let x = 0; x < src.w; x++) {
        const tx = x + dx; if (tx < 0 || tx >= dst.w) continue;
        const si = (y * src.w + x) * 4; if (!src.data[si + 3]) continue;
        const di = (ty * dst.w + tx) * 4;
        dst.data[di] = src.data[si]; dst.data[di + 1] = src.data[si + 1]; dst.data[di + 2] = src.data[si + 2]; dst.data[di + 3] = src.data[si + 3];
      }
    }
    return dst;
  }
  function cropImage(src, x, y, w, h) {
    const out = newImage(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const sx = x + i, sy = y + j; if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      const si = (sy * src.w + sx) * 4, di = (j * w + i) * 4;
      out.data[di] = src.data[si]; out.data[di + 1] = src.data[si + 1]; out.data[di + 2] = src.data[si + 2]; out.data[di + 3] = src.data[si + 3];
    }
    return out;
  }
  // 整数倍に、にじませずに拡大 / nearest-neighbor integer upscale
  function scaleImage(src, k) {
    const out = newImage(src.w * k, src.h * k);
    for (let y = 0; y < out.h; y++) { const sy = (y / k) | 0; for (let x = 0; x < out.w; x++) { const si = (sy * src.w + ((x / k) | 0)) * 4, di = (y * out.w + x) * 4; out.data[di] = src.data[si]; out.data[di + 1] = src.data[si + 1]; out.data[di + 2] = src.data[si + 2]; out.data[di + 3] = src.data[si + 3]; } }
    return out;
  }
  function flipImage(src) {
    const out = newImage(src.w, src.h);
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const si = (y * src.w + x) * 4, di = (y * src.w + (src.w - 1 - x)) * 4; for (let k = 0; k < 4; k++) out.data[di + k] = src.data[si + k]; }
    return out;
  }
  function fillImage(img, hex) { const c = hexToRgb(hex); for (let i = 0; i < img.w * img.h; i++) { img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255; } return img; }

  // 決まった乱数(同じ種なら同じ結果)/ seeded random
  function rng(seed) { let a = (seed >>> 0) || 1; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  Object.assign(PC, { hexToRgb, rgbToHex, rgbToHsv, hsvToRgb, makeRamp, colorDist, MATS, MI, DEFAULT_COLORS, buildPalette, Grid, newImage, blitImage, cropImage, scaleImage, flipImage, fillImage, rng });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
