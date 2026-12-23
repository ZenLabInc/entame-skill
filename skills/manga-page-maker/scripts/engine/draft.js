// ネーム(下書き)の人形。絵がなくても、誰がどこでどんな顔をしているかが読めるようにする。
import { rng } from './balloon.js';
const f1 = n => n.toFixed(1);
// 関節の位置(頭の半径 = 1。頭の中心が原点。x の + は「向いている側」)。[ひじ, 手] ×2、[ひざ, 足] ×2
export const POSES = {
  stand:  { arm: [[-1.75, 3.7], [-1.7, 5.4], [1.75, 3.7], [1.7, 5.4]], leg: [[-0.75, 8.6], [-0.8, 11.8], [0.75, 8.6], [0.8, 11.8]] },
  run:    { lean: 0.9, arm: [[-2.5, 3.2], [-1.4, 4.4], [1.6, 3.8], [3.1, 2.7]], leg: [[-1.6, 8.0], [-4.3, 8.6], [2.0, 7.4], [2.2, 10.6]] },
  reach:  { lean: 0.6, arm: [[-1.9, 3.8], [-1.6, 5.4], [2.8, 2.2], [4.8, 1.7]], leg: [[-1.2, 8.6], [-2.2, 11.6], [1.4, 8.3], [1.6, 11.6]] },
  point:  { arm: [[-1.8, 3.7], [-1.0, 5.0], [2.7, 2.1], [4.6, 1.9]], leg: [[-0.8, 8.6], [-0.9, 11.8], [0.8, 8.6], [1.0, 11.8]] },
  sit:    { arm: [[-1.7, 3.7], [-0.3, 5.2], [1.7, 3.7], [1.6, 5.4]], leg: [[1.6, 6.4], [1.5, 9.6], [2.7, 6.5], [2.7, 9.7]] },
  think:  { arm: [[-1.7, 3.7], [0.9, 4.0], [1.6, 3.6], [0.5, 1.5]], leg: [[-0.75, 8.6], [-0.8, 11.8], [0.75, 8.6], [0.8, 11.8]] },
  cross:  { arm: [[-1.9, 3.5], [0.8, 3.9], [1.9, 3.5], [-0.8, 3.6]], leg: [[-0.9, 8.6], [-1.0, 11.8], [0.9, 8.6], [1.0, 11.8]] },
  cheer:  { arm: [[-2.5, 0.9], [-2.6, -1.6], [2.5, 0.9], [2.6, -1.6]], leg: [[-0.8, 8.6], [-0.9, 11.8], [0.8, 8.6], [0.9, 11.8]] },
  hold:   { arm: [[-1.9, 3.6], [-1.2, 3.4], [1.9, 3.6], [1.2, 3.4]], leg: [[-0.8, 8.6], [-0.9, 11.8], [0.8, 8.6], [0.9, 11.8]] },
  shrug:  { arm: [[-1.9, 3.6], [-3.2, 2.5], [1.9, 3.6], [3.2, 2.5]], leg: [[-0.8, 8.6], [-0.9, 11.8], [0.8, 8.6], [0.9, 11.8]] },
};
export const FACES = ['calm', 'smile', 'laugh', 'angry', 'surprise', 'sad', 'cry', 'blank', 'shy', 'determined'];
export const HAIR = ['none', 'short', 'long', 'bun', 'spiky', 'slick', 'bald', 'cap'];
const SHOT = { full: 0.068, knee: 0.095, bust: 0.17, close: 0.27 };

export function drawFigure(f, b, seed) {
  const R = rng(seed), H = b.h, r = (f.size || SHOT[f.shot || 'bust']) * H, [x0, y0] = f.at || [0.5, { full: 0.12, knee: 0.18, bust: 0.36, close: 0.5 }[f.shot || 'bust']], X = b.x + x0 * b.w, Y = b.y + y0 * b.h, look = f.look ?? 0, dir = look < 0 ? -1 : 1, P = POSES[f.pose || 'stand'] || POSES.stand, lean = P.lean || 0;
  const p = (x, y) => [X + (x - lean * Math.min(1, y / 6) * 0.9) * dir * r, Y + y * r], s = (a, w = 1) => `<path d="M${a.map(q => q.map(f1).join(' ')).join('L')}" fill="none" stroke="#fff" stroke-width="${f1(w * r)}" stroke-linecap="round" stroke-linejoin="round"/>`, o = (a, w = 1) => s(a, w).replace('#fff', '#333').replace(/stroke-width="[^"]+"/, `stroke-width="${f1(w * r + Math.max(5, r * 0.09))}"`);
  const limb = (...a) => { const w = a.pop(); return o(a, w) + s(a, w); }, lw = Math.max(3.2, r * 0.055); let g = '';
  const sh = [p(-1.35, 2.0), p(1.35, 2.0)], hp = [p(-0.7, 5.7), p(0.7, 5.7)], A = P.arm.map(q => p(...q)), L = P.leg.map(q => p(...q));
  g += limb(sh[0], A[0], A[1], 0.62) + limb(hp[0], L[0], L[1], 0.8) + limb(hp[1], L[2], L[3], 0.8);
  g += limb(p(0, 0.6), p(0, 1.9), 0.62);
  const T = [p(-1.55, 1.75), p(1.55, 1.75), p(1.05, 5.9), p(-1.05, 5.9)]; g += `<path d="M${T.map(q => q.map(f1).join(' ')).join('L')}Z" fill="${f.suit || '#fff'}" stroke="#333" stroke-width="${f1(lw)}" stroke-linejoin="round"/>`;
  g += limb(sh[1], A[2], A[3], 0.62) + `<circle cx="${f1(A[1][0])}" cy="${f1(A[1][1])}" r="${f1(r * 0.4)}" fill="#fff" stroke="#333" stroke-width="${f1(lw)}"/><circle cx="${f1(A[3][0])}" cy="${f1(A[3][1])}" r="${f1(r * 0.4)}" fill="#fff" stroke="#333" stroke-width="${f1(lw)}"/>`;
  // 頭:卵形 + 当たりの十字
  const hx = look * 0.34, q = (x, y) => `${f1(X + x * r)} ${f1(Y + y * r)}`, st = `fill="none" stroke="#222" stroke-width="${f1(lw)}" stroke-linecap="round" stroke-linejoin="round"`;
  const hair = f.hair || 'short', dark = '#3a3a3a'; if (hair === 'long') g += `<path d="M${q(-1.15, -0.3)}C${q(-1.3, -1.7)} ${q(1.3, -1.7)} ${q(1.15, -0.3)}L${q(1.25, 2.3)}L${q(-1.25, 2.3)}Z" fill="${dark}"/>`; if (hair === 'bun') g += `<circle cx="${f1(X - hx * r)}" cy="${f1(Y - 1.35 * r)}" r="${f1(r * 0.45)}" fill="${dark}"/>`;
  g += `<path d="M${q(-0.92, -0.25)}C${q(-0.95, -1.35)} ${q(0.95, -1.35)} ${q(0.92, -0.25)}C${q(0.92, 0.55)} ${q(0.4, 1.12)} ${q(0 + hx * 0.3, 1.12)}C${q(-0.4, 1.12)} ${q(-0.92, 0.55)} ${q(-0.92, -0.25)}Z" fill="#fff" stroke="#222" stroke-width="${f1(lw)}"/>`;
  g += `<path d="M${q(-0.9, 0.02)}Q${q(hx, 0.2)} ${q(0.9, 0.02)}M${q(hx * 0.6, -1)}Q${q(hx * 1.7, 0)} ${q(hx * 0.6, 1.1)}" fill="none" stroke="#7aa7d8" stroke-width="${f1(lw * 0.6)}"/>`;
  const top = { short: `M${q(-1.02, 0.15)}C${q(-1.2, -1.7)} ${q(1.2, -1.7)} ${q(1.02, 0.15)}L${q(0.8, -0.4)}L${q(0.35, -0.55)}L${q(0.1, -0.3)}L${q(-0.3, -0.6)}L${q(-0.8, -0.35)}Z`, spiky: `M${q(-1.05, 0)}L${q(-1.35, -0.8)}L${q(-0.85, -0.85)}L${q(-0.8, -1.55)}L${q(-0.25, -1.15)}L${q(0.15, -1.75)}L${q(0.45, -1.1)}L${q(1.05, -1.4)}L${q(0.95, -0.7)}L${q(1.4, -0.5)}L${q(1.05, 0)}L${q(0.7, -0.5)}L${q(-0.6, -0.55)}Z`, slick: `M${q(-0.98, -0.1)}C${q(-1.1, -1.5)} ${q(1.1, -1.5)} ${q(0.98, -0.1)}C${q(0.8, -0.8)} ${q(-0.7, -0.95)} ${q(-0.98, -0.1)}Z`, cap: `M${q(-1.1, -0.45)}C${q(-1.6, -1.9)} ${q(1.6, -1.9)} ${q(1.1, -0.45)}Z` }; top.long = top.short; top.bun = top.slick;
  if (top[hair]) g += `<path d="${top[hair]}" fill="${hair === 'cap' ? '#fff' : hair === 'slick' ? '#bbb' : dark}" stroke="#222" stroke-width="${f1(lw * 0.8)}" stroke-linejoin="round"/>`;
  const E = [[-0.38 + hx, 0.05], [0.38 + hx, 0.05]], face = f.face || 'calm', eye = (x, y, w, h, fill = '#222') => `<ellipse cx="${f1(X + x * r)}" cy="${f1(Y + y * r)}" rx="${f1(w * r)}" ry="${f1(h * r)}" fill="${fill}" stroke="#222" stroke-width="${f1(lw * 0.7)}"/>`; const arc = (x, y, w, h) => `M${q(x - w, y)}Q${q(x, y + h)} ${q(x + w, y)}`;
  const line = d => `<path d="${d}" ${st}/>`, M = [hx, 0.62], brow = (a, y = -0.28) => line(`M${q(E[0][0] - 0.2, y - a)}L${q(E[0][0] + 0.2, y + a)}M${q(E[1][0] + 0.2, y - a)}L${q(E[1][0] - 0.2, y + a)}`), closed = h => line(arc(...E[0], 0.19, h) + arc(...E[1], 0.19, h)), open = (w, h, fill) => E.map(e => eye(...e, w, h, fill)).join('');
  g += { calm: () => open(0.08, 0.15) + brow(0) + line(arc(...M, 0.18, 0.04)), smile: () => open(0.08, 0.15) + brow(-0.03) + line(arc(...M, 0.3, 0.26)), laugh: () => closed(-0.26) + `<path d="${arc(M[0], M[1] - 0.08, 0.36, 0.75)}Z" fill="#222"/>`, angry: () => open(0.09, 0.12) + brow(0.13, -0.2) + line(`M${q(M[0] - 0.25, M[1] + 0.1)}Q${q(M[0], M[1] - 0.12)} ${q(M[0] + 0.25, M[1] + 0.1)}`), determined: () => open(0.09, 0.14) + brow(0.1, -0.22) + line(`M${q(M[0] - 0.22, M[1])}L${q(M[0] + 0.22, M[1])}`), surprise: () => E.map(e => eye(...e, 0.2, 0.25, '#fff') + eye(...e, 0.05, 0.06)).join('') + brow(0, -0.45) + eye(M[0], M[1] + 0.05, 0.13, 0.2), sad: () => open(0.08, 0.14) + brow(-0.11) + line(arc(M[0], M[1] + 0.1, 0.22, -0.16)), cry: () => closed(0.2) + brow(-0.12) + line(arc(M[0], M[1] + 0.12, 0.26, -0.22) + `M${q(E[0][0], 0.18)}L${q(E[0][0] - 0.03, 0.75)}M${q(E[1][0], 0.18)}L${q(E[1][0] + 0.03, 0.75)}`), blank: () => E.map(e => eye(...e, 0.2, 0.2, '#fff')).join('') + line(`M${q(M[0] - 0.12, M[1])}L${q(M[0] + 0.12, M[1])}`), shy: () => open(0.08, 0.14) + brow(-0.08) + line(arc(...M, 0.16, 0.1) + `M${q(E[0][0] - 0.2, 0.32)}l${f1(r * 0.08)} ${f1(-r * 0.1)}M${q(E[0][0] - 0.05, 0.32)}l${f1(r * 0.08)} ${f1(-r * 0.1)}M${q(E[1][0] + 0.02, 0.32)}l${f1(r * 0.08)} ${f1(-r * 0.1)}M${q(E[1][0] + 0.17, 0.32)}l${f1(r * 0.08)} ${f1(-r * 0.1)}`) }[face]?.() || '';
  return { svg: g, face: [X, Y, r * 1.12] };
}
// 背景の当たり:遠近の線と、書き込みのメモ
export function drawBackdrop(d, b, fs) {
  let s = ''; const c = '#9bb8d6', w = 'fill="none" stroke="' + c + '" stroke-width="3"'; const hz = b.y + (d.horizon ?? 0.45) * b.h, vx = b.x + (d.vanish ?? 0.5) * b.w;
  if (d.scene === 'room' || d.scene === 'street') { for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 1], [0, 0.6], [1, 0.6]]) { const X = b.x + x * b.w, Y = b.y + y * b.h; s += `<path d="M${f1(X)} ${f1(Y)}L${f1(X + (vx - X) * 0.72)} ${f1(Y + (hz - Y) * 0.72)}" ${w}/>`; } const q = (x, y) => [x + (vx - x) * 0.72, y + (hz - y) * 0.72], A = q(b.x, b.y), B = q(b.x + b.w, b.y + b.h); s += `<rect x="${f1(A[0])}" y="${f1(A[1])}" width="${f1(B[0] - A[0])}" height="${f1(B[1] - A[1])}" ${w}/>`; }
  if (d.scene === 'sky') s += `<path d="M${f1(b.x)} ${f1(hz)}H${f1(b.x + b.w)}" ${w}/>`;
  if (d.scene === 'city') { const R = rng(7); let x = b.x, p = `M${f1(x)} ${f1(hz)}`; while (x < b.x + b.w) { const W = b.w * (0.06 + R() * 0.08), h = b.h * (0.08 + R() * 0.28); p += `V${f1(hz - h)}H${f1(x + W)}V${f1(hz)}`; x += W; } s += `<path d="${p}" ${w}/>`; }
  if (d.note) s += `<text x="${f1(Math.max(b.x + 16, 60))}" y="${f1(b.y + b.h - (d.lift || 60))}" font-size="${f1(fs * 0.72)}" fill="#5b86b3" font-family="sans-serif">${String(d.note).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
  return s;
}
export function drawProp(p, b, fs) { const x = b.x + p.at[0] * b.w, y = b.y + p.at[1] * b.h, w = (p.size?.[0] || 0.2) * b.w, h = (p.size?.[1] || 0.2) * b.h, k = `fill="#fff" stroke="#333" stroke-width="6"`; return (p.shape === 'round' ? `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w / 2)}" ry="${f1(h / 2)}" ${k}/>` : `<rect x="${f1(x - w / 2)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${f1(h)}" rx="6" ${k}/>`) + (p.name ? `<text x="${f1(x)}" y="${f1(y + fs * 0.25)}" text-anchor="middle" font-size="${f1(fs * 0.75)}" fill="#5b86b3" font-family="sans-serif">${String(p.name).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>` : ''); }
