/* 絵を描くための小さな道具(SVG の文字列を作る) */
window.OVERLAY_THEMES = window.OVERLAY_THEMES || {};
window.Art = (function () {
  const n = v => Math.round(v * 10) / 10;
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const rect = (x, y, w, h, f, x2 = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}" ${x2}/>`;
  const circle = (x, y, r, f, x2 = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}" ${x2}/>`;
  const ellipse = (x, y, a, b, f, x2 = '') => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(a)}" ry="${n(b)}" fill="${f}" ${x2}/>`;
  const path = (d, f = 'none', x2 = '') => `<path d="${d}" fill="${f}" ${x2}/>`;
  const line = (d, s, w = 2, x2 = '') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x2}/>`;
  const g = (body, x2 = '') => `<g ${x2}>${body}</g>`;
  const lin = (id, stops, dir = [0, 0, 0, 1]) => `<linearGradient id="${id}" x1="${dir[0]}" y1="${dir[1]}" x2="${dir[2]}" y2="${dir[3]}">${stops.map(s => `<stop offset="${s[0]}" stop-color="${s[1]}" ${s[2] !== undefined ? `stop-opacity="${s[2]}"` : ''}/>`).join('')}</linearGradient>`;
  const rad = (id, stops) => `<radialGradient id="${id}">${stops.map(s => `<stop offset="${s[0]}" stop-color="${s[1]}" ${s[2] !== undefined ? `stop-opacity="${s[2]}"` : ''}/>`).join('')}</radialGradient>`;
  const svg = (w, h, body, x2 = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${x2}>${body}</svg>`;
  // 文字列のドット絵。1 文字 = 1 マス。pal に色を書く
  const pixels = (rows, pal, s = 1) => rows.map((r, y) => [...r].map((ch, x) => pal[ch] ? rect(x * s, y * s, s + .05, s + .05, pal[ch]) : '').join('')).join('');
  // 滑らかな線(山・波・雲の上の端)
  const smooth = p => p.reduce((d, a, i) => { if (!i) return `M${n(a[0])} ${n(a[1])}`; const b = p[i - 1], m = (a[0] + b[0]) / 2; return d + `C${n(m)} ${n(b[1])} ${n(m)} ${n(a[1])} ${n(a[0])} ${n(a[1])}`; }, '');
  return { n, rng, rect, circle, ellipse, path, line, g, lin, rad, svg, pixels, smooth };
})();
