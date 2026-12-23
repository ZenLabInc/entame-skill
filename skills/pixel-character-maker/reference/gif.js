// pixel-character-maker / gif.js — 依存なしの GIF 書き出し(256 色まで・透明つき・くり返し)
// Dependency-free animated GIF encoder (up to 256 colors, transparency, looping).
(function (root) {
  'use strict';
  const PC = root.PixelChar;
  // frames: [{w, h, data(RGBA)}](同じ大きさ) delays: 1/100 秒(数か配列) 戻り値 Uint8Array
  function encodeGIF(frames, delays, opt) {
    opt = opt || {};
    const w = frames[0].w, h = frames[0].h;
    const map = new Map(), pal = [];
    let hasAlpha = false;
    for (const f of frames) for (let i = 0; i < w * h; i++) {
      if (f.data[i * 4 + 3] < 128) { hasAlpha = true; continue; }
      const k = (f.data[i * 4] << 16) | (f.data[i * 4 + 1] << 8) | f.data[i * 4 + 2];
      if (!map.has(k)) { if (pal.length >= (hasAlpha ? 255 : 256) - 1) continue; map.set(k, pal.length); pal.push(k); }
    }
    const trans = hasAlpha ? pal.length : -1;
    const n = pal.length + (hasAlpha ? 1 : 0);
    let bits = 1; while ((1 << bits) < n) bits++;
    const size = 1 << bits;
    const out = [];
    const b = v => out.push(v & 255), w16 = v => { b(v); b(v >> 8); };
    'GIF89a'.split('').forEach(c => b(c.charCodeAt(0)));
    w16(w); w16(h); b(0x80 | ((bits - 1) << 4) | (bits - 1)); b(0); b(0);
    for (let i = 0; i < size; i++) { const k = pal[i] || 0; b(k >> 16); b(k >> 8); b(k); }
    b(0x21); b(0xFF); b(11); 'NETSCAPE2.0'.split('').forEach(c => b(c.charCodeAt(0))); b(3); b(1); w16(opt.loop === undefined ? 0 : opt.loop); b(0);
    const nearest = k => { let best = 0, bd = Infinity; const r = k >> 16, g = (k >> 8) & 255, bl = k & 255; for (let i = 0; i < pal.length; i++) { const p = pal[i], d = (r - (p >> 16)) ** 2 + (g - ((p >> 8) & 255)) ** 2 + (bl - (p & 255)) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
    frames.forEach((f, fi) => {
      const delay = Array.isArray(delays) ? delays[fi] : (delays || 10);
      b(0x21); b(0xF9); b(4); b((hasAlpha ? 1 : 0) | (2 << 2)); w16(delay); b(hasAlpha ? trans : 0); b(0);
      b(0x2C); w16(0); w16(0); w16(w); w16(h); b(0);
      const idx = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        if (f.data[i * 4 + 3] < 128) { idx[i] = trans; continue; }
        const k = (f.data[i * 4] << 16) | (f.data[i * 4 + 1] << 8) | f.data[i * 4 + 2];
        let v = map.get(k); if (v === undefined) { v = nearest(k); map.set(k, v); } idx[i] = v;
      }
      const minCode = Math.max(2, bits); b(minCode);
      const lz = lzw(idx, minCode);
      for (let p = 0; p < lz.length; p += 255) { const nn = Math.min(255, lz.length - p); b(nn); for (let i = 0; i < nn; i++) b(lz[p + i]); }
      b(0);
    });
    b(0x3B);
    return new Uint8Array(out);
  }
  function lzw(idx, minCode) {
    const clear = 1 << minCode, eoi = clear + 1; const out = [];
    let cur = 0, nbits = 0, codeSize = minCode + 1, next = eoi + 1, dict = new Map();
    const emit = c => { cur |= c << nbits; nbits += codeSize; while (nbits >= 8) { out.push(cur & 255); cur >>>= 8; nbits -= 8; } };
    emit(clear);
    let prev = idx[0];
    for (let i = 1; i < idx.length; i++) {
      const c = idx[i], key = prev * 256 + c;
      const got = dict.get(key);
      if (got !== undefined) { prev = got; continue; }
      emit(prev);
      if (next < 4096) { dict.set(key, next++); if (next > (1 << codeSize) && codeSize < 12) codeSize++; }
      else { emit(clear); dict = new Map(); codeSize = minCode + 1; next = eoi + 1; }
      prev = c;
    }
    emit(prev); emit(eoi);
    if (nbits > 0) out.push(cur & 255);
    return out;
  }
  Object.assign(PC, { encodeGIF });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
