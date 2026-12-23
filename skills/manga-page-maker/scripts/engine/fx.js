// 効果線(SVG のパス)と描き文字(canvas で字を変形して墨の字にする)。すべて手続きで描く。画像の素材は使わない。
import { rng, pathOf, covers } from './balloon.js';
import { bbox } from './layout.js';
import { FAMILY, isJa } from './text.js';
const f1 = n => n.toFixed(1);

export const FX = {
  focus: '集中線。視線を 1 点へ集める(at・r・density・color)',
  speed: '流線。速さと向き(angle・density・clear)',
  flash: 'ベタフラッシュ。黒い地に白い閃光(at・r)',
  burst: '白い閃光。絵の上に白いトゲを外から差す(at・r)',
  gloom: '縦線。どんより・青ざめ(level・from)',
  hatch: 'カケアミ。重い空気・不安(from・level)',
  tone: '網点(level 0〜1・area)', grad: 'グラデーションの網点(from・level)', sand: '砂目。土ぼこり・回想(level)',
  sparkle: '光の粒と点描。ときめき・ごちそう(density)', snow: '雪(density)',
};
export const CANVAS_FX = ['tone', 'grad', 'sand'];

export function drawFx(f, poly, faceAt, seed, dir) {
  const R = rng(seed), b = bbox(poly), col = f.color || '#111', at = !f.at || f.at === 'face' ? (faceAt && [faceAt.x, faceAt.y]) || [b.x + b.w / 2, b.y + b.h / 2] : [b.x + f.at[0] * b.w, b.y + f.at[1] * b.h];
  const far = Math.max(...poly.map(p => Math.hypot(p[0] - at[0], p[1] - at[1]))) * 1.03, base = Math.min(b.w, b.h), den = f.density ?? 1;
  const r = f.r ? (Array.isArray(f.r) ? [f.r[0] * b.w, f.r[1] * b.h] : [f.r * base, f.r * base]) : faceAt && (!f.at || f.at === 'face') ? [Math.max(faceAt.rx * 1.25, b.w * 0.26), Math.max(faceAt.ry * 1.35, b.h * 0.34)] : [b.w * 0.34, b.h * 0.36];
  const edge = t => 1 / Math.hypot(Math.cos(t) / r[0], Math.sin(t) / r[1]);
  const wedge = (t, r0, r1, w) => { const c = Math.cos(t), s = Math.sin(t); return `M${f1(at[0] + c * r0)} ${f1(at[1] + s * r0)}L${f1(at[0] + c * r1 - s * w)} ${f1(at[1] + s * r1 + c * w)}L${f1(at[0] + c * r1 + s * w)} ${f1(at[1] + s * r1 - c * w)}Z`; };
  if (f.type === 'focus' || f.type === 'burst') {
    let d = '', t = R(); const end = t + Math.PI * 2, wm = f.type === 'burst' ? 2.1 : 1;
    while (t < end) {                                              // 束にする:細い線の群れ + ときどき太い線 + すき間
      const n = 3 + Math.floor(R() * 7); for (let i = 0; i < n; i++) { const big = R() < 0.18, k = edge(t) * (big ? 0.96 + R() * 0.2 : 1.0 + R() * 0.55); if (k < far) d += wedge(t, k, far * 1.05, (big ? 7 + R() * 9 : 1.8 + R() * 3.4) * wm * far / 900); t += (0.006 + R() * 0.016) / den; }
      t += (0.012 + R() * 0.05) / den;
    }
    return `<path d="${d}" fill="${f.type === 'burst' && !f.color ? '#fff' : col}"/>`;
  }
  if (f.type === 'flash') {                                        // 黒地に、長短のある白いトゲ
    const n = Math.round(120 * den), pts = []; for (let i = 0; i < n; i++) { const t = (i + R() * 0.5) / n * Math.PI * 2, t2 = (i + 0.5 + R() * 0.3) / n * Math.PI * 2; pts.push([at[0] + Math.cos(t) * edge(t) * (0.93 + R() * 0.07), at[1] + Math.sin(t) * edge(t) * (0.93 + R() * 0.07)]); const k = edge(t2) * (R() < 0.2 ? 1.5 + R() * 0.6 : 1.08 + R() * 0.32); pts.push([at[0] + Math.cos(t2) * k, at[1] + Math.sin(t2) * k]); }
    let thin = ''; for (let i = 0; i < 260 * den; i++) { const t = R() * Math.PI * 2, k = edge(t); thin += wedge(t, k * (0.80 + R() * 0.14), k * 1.12, 1 + R() * 1.6); }
    return `<path fill-rule="evenodd" d="${pathOf(poly)}${pathOf(pts)}" fill="${col}"/><path d="${thin}" fill="${col}"/>`;
  }
  if (f.type === 'speed') {
    const a = (f.angle ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), L = Math.hypot(b.w, b.h), cx = b.x + b.w / 2, cy = b.y + b.h / 2, [c0, c1] = f.clear || [0.3, 0.7]; let d = '';
    for (let v = -L / 2; v < L / 2;) {
      const n = 2 + Math.floor(R() * 6); for (let i = 0; i < n; i++) {
        const k = v / L + 0.5, mid = k > c0 && k < c1; v += (4 + R() * 9) / den; if (mid) continue;
        const u0 = -L / 2 + R() * L * 0.25 - L * 0.05, len = L * (0.35 + R() * 0.75), w = R() < 0.14 ? 4 + R() * 6 : 1 + R() * 2.2, fl = R() < 0.5 ? 1 : -1;
        const P = (u, q) => [cx + (u * fl) * c - q * s, cy + (u * fl) * s + q * c], A = P(u0, v - w), B = P(u0, v + w), C = P(u0 + len, v); d += `M${f1(A[0])} ${f1(A[1])}L${f1(C[0])} ${f1(C[1])}L${f1(B[0])} ${f1(B[1])}Z`;
      } v += (8 + R() * 34) / den;
    }
    return `<path d="${d}" fill="${col}"/>`;
  }
  if (f.type === 'gloom') { let d = ''; const lv = f.level ?? 0.55, up = f.from === 'bottom'; for (let x = b.x; x < b.x + b.w; x += (6 + R() * 7) / den) { const l = b.h * lv * (0.55 + R() * 0.55), y = up ? b.y + b.h : b.y, w = 1.1 + R() * 1.7; d += `M${f1(x - w)} ${f1(y)}L${f1(x)} ${f1(y + (up ? -l : l))}L${f1(x + w)} ${f1(y)}Z`; } return `<path d="${d}" fill="${col}"/>`; }
  if (f.type === 'hatch') {                                        // 3 方向の短い線の束を、濃い側から薄い側へ
    let d = ''; const lv = f.level ?? 0.5, from = f.from || 'top', st = 46; for (let y = b.y; y < b.y + b.h + st; y += st * 0.8) for (let x = b.x; x < b.x + b.w + st; x += st * 0.8) { const u = (x - b.x) / b.w, v = (y - b.y) / b.h, k = 1 - { top: v, bottom: 1 - v, left: u, right: 1 - u }[from] / lv; if (k < 0) continue; for (let g = 0; g < Math.min(3, 1 + Math.floor(k * 3)); g++) { const a = [0.75, 2.3, 1.5][g] + (R() - 0.5) * 0.5, c = Math.cos(a), s = Math.sin(a), ox = x + (R() - 0.5) * 16, oy = y + (R() - 0.5) * 16; for (let i = -3; i <= 3; i++) { const q = i * 7, h = st * (0.5 + R() * 0.12); d += `M${f1(ox - c * h - s * q)} ${f1(oy - s * h + c * q)}L${f1(ox + c * h - s * q)} ${f1(oy + s * h + c * q)}`; } } }
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  if (f.type === 'sparkle' || f.type === 'snow') {
    let s = ''; const n = Math.round((f.type === 'snow' ? b.w * b.h / 9000 : b.w * b.h / 16000) * den), w = f.color || '#fff', ok = f.type === 'snow' ? () => true : p => Math.hypot((p[0] - at[0]) / r[0], (p[1] - at[1]) / r[1]) > 0.95;
    for (let i = 0; i < n; i++) { const p = [b.x + R() * b.w, b.y + R() * b.h]; if (!ok(p)) continue; const k = R() * R();
      if (f.type === 'snow' || R() < 0.7) s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(2 + k * (f.type === 'snow' ? 11 : 15))}" fill="${w}"${f.type === 'sparkle' ? ` stroke="${col === w ? '#111' : col}" stroke-width="1.2"` : ''}/>`;
      else { const q = 16 + k * 46, e = q * 0.1; s += `<path d="M${f1(p[0])} ${f1(p[1] - q)}Q${f1(p[0] + e)} ${f1(p[1] - e)} ${f1(p[0] + q * 0.7)} ${f1(p[1])}Q${f1(p[0] + e)} ${f1(p[1] + e)} ${f1(p[0])} ${f1(p[1] + q)}Q${f1(p[0] - e)} ${f1(p[1] + e)} ${f1(p[0] - q * 0.7)} ${f1(p[1])}Q${f1(p[0] - e)} ${f1(p[1] - e)} ${f1(p[0])} ${f1(p[1] - q)}Z" fill="${w}" stroke="#111" stroke-width="1.6"/>`; } }
    return s;
  }
  return '';
}

export const SFX = { heavy: '重い音(ドン・ゴゴゴ)', hollow: '白抜き(中くらいの音・コミカル)', sharp: '鋭い音(ガッ・キン)', shake: '震え・恐れ(ブルブル)', soft: '小さく柔らかい音(ほかほか・シーン)' };
// 描き文字。1 文字ずつ大きさ・傾きを変え、輪郭をゆがめる。返り値は紙の座標での置き場所つきの画像
export async function drawSfx(s, S, seed) {
  const R = rng(seed), txt = [...String(s.text)], n = txt.length, style = s.style || 'heavy', ja = isJa(s.text), fam = ja ? (style === 'soft' ? FAMILY.sfxsoft : FAMILY.sfxja) : style === 'soft' ? FAMILY.enBold : FAMILY.sfxen, z = s.size, q = Math.min(2.4, 4000 / (z * n + 1)) * S, grow = s.grow ?? (style === 'soft' ? 1 : 1.28), jit = { heavy: 0.10, hollow: 0.12, sharp: 0.07, shake: 0.16, soft: 0.05 }[style] ?? 0.1;
  const g = document.createElement('canvas').getContext('2d'); g.font = `900 100px ${fam}`; const vert = !!s.vertical && ja;
  let u = 0; const pos = txt.map((ch, i) => { const k = 1 + (grow - 1) * (n > 1 ? i / (n - 1) : 0.5), sc = k * (1 + (R() - 0.5) * jit), m = g.measureText(ch), adv = (vert ? (/[ーッっャュョァィゥェォ…]/.test(ch) ? 0.72 : 0.94) : ja ? Math.max(0.6, /[ッっャュョァィゥェォ…]/.test(ch) ? 0.84 : 0.98) : m.width / 100 * 1.02) * sc; const p = { ch, sc, u: u + adv / 2, r: (R() - 0.5) * jit * 1.7, o: (R() - 0.5) * jit * 0.8 }; u += adv; return p; });
  const pad = 0.55, Lw = (vert ? 1.35 * grow : u) + pad * 2, Lh = (vert ? u : 1.3 * grow) + pad * 2, W = Math.ceil(Lw * z * q), H = Math.ceil(Lh * z * q);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }; const m = mk(), x = m.getContext('2d', { willReadFrequently: true }); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = style === 'soft' ? 'round' : 'miter'; x.miterLimit = 3;
  for (const p of pos) { x.save(); x.scale(z * q, z * q); vert ? x.translate(Lw / 2 + p.o, pad + p.u) : x.translate(pad + p.u, Lh / 2 + p.o); if (vert && p.ch === 'ー') x.rotate(Math.PI / 2); x.rotate(p.r); x.transform(1, 0, style === 'sharp' ? -0.26 : style === 'soft' ? 0 : -0.08, 1, 0, 0); x.scale(p.sc, p.sc * (style === 'sharp' ? 1.16 : 1.05)); x.font = `900 1px ${fam}`; x.scale(0.01, 0.01); x.font = `900 100px ${fam}`; x.lineWidth = style === 'soft' ? 9 : 1.6; if (ja || style === 'soft') x.strokeText(p.ch, 0, ja ? 0 : 6); x.fillText(p.ch, 0, ja ? 0 : 6); x.restore(); }
  // 輪郭をゆがめる(なめらかな揺れ + 細かい角)
  const src = x.getImageData(0, 0, W, H), dst = x.createImageData(W, H), gn = (sz => { const w = Math.ceil(W / sz) + 2, h = Math.ceil(H / sz) + 2, v = Array.from({ length: w * h }, () => R() * 2 - 1); return (a, b) => { const X = a / sz, Y = b / sz, i = X | 0, j = Y | 0, fx = X - i, fy = Y - j; return (v[j * w + i] * (1 - fx) + v[j * w + i + 1] * fx) * (1 - fy) + (v[(j + 1) * w + i] * (1 - fx) + v[(j + 1) * w + i + 1] * fx) * fy; }; });
  const e = z * q, [A, B] = { heavy: [0.03, 0.005], hollow: [0.035, 0.003], sharp: [0.022, 0.007], shake: [0.02, 0.042], soft: [0.015, 0] }[style] || [0.03, 0.01], n1 = gn(e * 0.33), n2 = gn(e * 0.33), n3 = gn(e * 0.055), n4 = gn(e * 0.055);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = Math.round(i + (n1(i, j) * A + n3(i, j) * B) * e), b = Math.round(j + (n2(i, j) * A + n4(i, j) * B) * e); if (a >= 0 && b >= 0 && a < W && b < H) { const k = (j * W + i) * 4; dst.data[k + 3] = src.data[(b * W + a) * 4 + 3]; } }
  x.putImageData(dst, 0, 0);
  const tint = (col, src2 = m) => { const c = mk(), y = c.getContext('2d'); y.drawImage(src2, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, W, H); return c; };
  const out = mk(), o = out.getContext('2d'), fat = (c, r) => { const k = 28; for (let i = 0; i < k; i++) o.drawImage(c, Math.cos(i / k * 6.2832) * r, Math.sin(i / k * 6.2832) * r); o.drawImage(c, 0, 0); };
  const ink = s.color || '#111', paper = s.outline || '#fff';
  if (style === 'hollow') { fat(tint(paper), e * 0.075); fat(tint(ink), e * 0.042); o.drawImage(tint(s.fill || paper), 0, 0); }
  else { fat(tint(paper), e * 0.05); o.drawImage(tint(ink), 0, 0); }
  const url = URL.createObjectURL(await new Promise(r => out.toBlob(r))), a = (s.angle || 0) * Math.PI / 180, iw = W / q, ih = H / q, tw = vert ? 1.05 * grow * z : u * z, th = vert ? u * z : 1.05 * grow * z;
  const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, r2]) => [s.x + p * tw / 2 * Math.cos(a) - r2 * th / 2 * Math.sin(a), s.y + p * tw / 2 * Math.sin(a) + r2 * th / 2 * Math.cos(a)]);
  return { svg: `<image href="${url}" x="${f1(s.x - iw / 2)}" y="${f1(s.y - ih / 2)}" width="${f1(iw)}" height="${f1(ih)}" transform="rotate(${s.angle || 0} ${f1(s.x)} ${f1(s.y)})"/>`, poly: corner, url };
}
