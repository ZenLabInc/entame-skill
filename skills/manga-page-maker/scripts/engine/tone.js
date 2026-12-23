// カラーや灰色の絵を、漫画の印刷物の見え方(主線の墨・ベタ・網点)に変える。スクリーントーンもここ。
// 網点は出力の画素に合わせて打つ(拡大縮小すると縞(モアレ)が出るため、必ず出力の大きさで作る)。
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 45 度の網点。c = 濃さ 0〜1、per = 点の間隔(画素)。返り値 0(墨)〜1(紙)
const R2 = Math.SQRT1_2;
export function dot(x, y, c, per) {
  if (c <= 0.015) return 1; if (c >= 0.97) return 0;
  const u = (x + y) * R2 / per, v = (x - y) * R2 / per; let inv = c > 0.5, k = inv ? 1 - c : c; const du = u - Math.floor(u) - (inv ? 0 : 0.5), dv = v - Math.floor(v) - (inv ? 0 : 0.5);
  const e = inv ? Math.hypot(du > 0.5 ? du - 1 : du, dv > 0.5 ? dv - 1 : dv) : Math.hypot(du, dv), r = Math.sqrt(k / Math.PI), a = Math.min(1, Math.max(0, (r - e) * per + 0.5)) * Math.min(1, r * per / 0.75); return inv ? a : 1 - a;
}
function boxBlur(src, W, H, r, n = 2) { let a = src, b = new Float32Array(W * H); r = Math.max(1, Math.round(r)); for (let k = 0; k < n; k++) { for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let i = -r; i <= r; i++) s += a[o + Math.min(W - 1, Math.max(0, i))]; for (let x = 0; x < W; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } } const c = new Float32Array(W * H); for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[Math.min(H - 1, Math.max(0, i)) * W + x]; for (let y = 0; y < H; y++) { c[y * W + x] = s / (2 * r + 1); s += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x]; } } a = c; } return a; }

// ink: 線とベタの量(0.5 が標準)。bright: 明るさ(-0.3〜0.3)。levels: トーンの種類の数
export function mangaTone(ctx, W, H, { ink = 0.5, bright = 0, levels = 4, tones = true } = {}, per, ox = 0, oy = 0) {
  const im = ctx.getImageData(0, 0, W, H), d = im.data, N = W * H, L = new Float32Array(N), hist = new Uint32Array(256); let cnt = 0;
  for (let i = 0; i < N; i++) { const v = (0.30 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255; L[i] = v; if (d[i * 4 + 3] > 128) { hist[v * 255 | 0]++; cnt++; } }
  let lo = 0, hi = 255, a = 0; for (let i = 0; i < 256; i++) { a += hist[i]; if (a < cnt * 0.01) lo = i; if (a < cnt * 0.97) hi = i; } hi = Math.max(hi, lo + 60);
  for (let i = 0; i < N; i++) L[i] = Math.min(1, Math.max(0, (L[i] * 255 - lo) / (hi - lo))) + bright;
  const rr = Math.max(2, W / 420), wt = new Float32Array(N), wl = new Float32Array(N); for (let i = 0; i < N; i++) { const w = L[i] > 0.24 ? 1 : 0.02; wt[i] = w; wl[i] = w * L[i]; }
  const bw = boxBlur(wt, W, H, rr), bl = boxBlur(wl, W, H, rr), near = boxBlur(L, W, H, 1, 1);   // 主線を除いた「面の明るさ」
  const cut = 0.10 + ink * 0.16, wh = 0.80, tab = Array.from({ length: levels }, (_, i) => 0.10 + 0.52 * i / Math.max(1, levels - 1));
  for (let i = 0; i < N; i++) {
    const base = bl[i] / bw[i], x = i % W, y = (i / W) | 0; let g = 1;
    if (tones && base < wh) { const t = (wh - base) / (wh - 0.16) * levels, k = Math.min(levels - 1, t | 0); g = dot(x + ox, y + oy, tab[k], per); }
    const rel = L[i] / Math.max(0.2, base), line = Math.min(sm(cut - 0.07, cut + 0.10, L[i]), sm(0.36 + ink * 0.18, 0.62 + ink * 0.18, rel) + (base < 0.3 ? 1 : 0)); // 地の色より急に暗い所 = 線
    let v = Math.min(g, line); if (near[i] > 0.93 + bright && L[i] > 0.9) v = 1; const c = Math.round((0.07 + 0.93 * Math.min(1, v)) * 255); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = c;
  }
  ctx.putImageData(im, 0, 0);
}
// 上に重ねるトーン(tone / grad / sand)。透明な地に墨の点だけを打つ
export function overlayTone(ctx, W, H, f, per, ox, oy, R) {
  const im = ctx.createImageData(W, H), d = im.data, lv = f.level ?? (f.type === 'grad' ? 0.6 : 0.2), [ax, ay, aw, ah] = f.area || [0, 0, 1, 1], from = f.from || 'top', len = f.length ?? 0.8, hex = f.color || '#111111', C = [1, 3, 5].map(i => parseInt(hex.length === 4 ? hex[(i + 1) / 2].repeat(2) : hex.slice(i, i + 2), 16));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H; if (u < ax || v < ay || u > ax + aw || v > ay + ah) continue; let c = lv, a;
    if (f.type === 'grad') c = lv * Math.max(0, 1 - { top: v, bottom: 1 - v, left: u, right: 1 - u }[from] / len);
    if (f.type === 'sand') a = R() < c * 0.55 ? 1 : 0; else a = 1 - dot(x + ox, y + oy, c, per);
    if (a > 0) { const k = (y * W + x) * 4; d[k] = C[0]; d[k + 1] = C[1]; d[k + 2] = C[2]; d[k + 3] = a * 255; }
  }
  ctx.putImageData(im, 0, 0);
}
// 無地の背景を抜く(ふちから、角の色に近い所だけを塗りつぶしで広げる)。halo = 白いフチの太さ(画素)
export function cutout(cv, tol = 26) {
  const W = cv.width, H = cv.height, c = cv.getContext('2d', { willReadFrequently: true }), im = c.getImageData(0, 0, W, H), d = im.data, seen = new Uint8Array(W * H), st = []; const px = i => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
  const corners = [0, W - 1].map(px), bg = corners.reduce((a, b) => a[0] + a[1] + a[2] > b[0] + b[1] + b[2] ? a : b), near = i => Math.max(Math.abs(d[i * 4] - bg[0]), Math.abs(d[i * 4 + 1] - bg[1]), Math.abs(d[i * 4 + 2] - bg[2])) <= tol;
  const push = i => { if (!seen[i] && near(i)) { seen[i] = 1; st.push(i); } }; for (let x = 0; x < W; x++) push(x); for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  let n = 0; while (st.length) { const i = st.pop(), x = i % W; n++; if (x) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N1(W, H)) push(i + W); }
  for (let i = 0; i < W * H; i++) if (seen[i]) d[i * 4 + 3] = 0; c.putImageData(im, 0, 0); return n / (W * H);
}
const N1 = (W, H) => W * H - W;
