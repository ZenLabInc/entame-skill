// 吹き出しの大きさ・形・尾。大きさは文字の量から決める(文字に合わせて箱を作る。箱に文字を押し込まない)。
export const rng = seed => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const f1 = n => n.toFixed(1);
export const pathOf = (pts, close = true) => 'M' + pts.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + (close ? 'Z' : '');
export const smooth = pts => { const n = pts.length; let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`; for (let i = 0; i < n; i++) { const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]; d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`; } return d + 'Z'; };

export const TYPES = { normal: '普通', shout: '叫び', thought: '心の声(雲)', inner: '心の声(枠なし・白フチ)', flash: '衝撃の心の声(ウニ)', narration: '語り(四角)', whisper: 'ささやき(破線)', electric: '電話・機械の声', title: '題字' };
const N = 2.35;   // 楕円と角丸の間の形

// 1 つの文字のかたまり → 必要な半径。kind: 'ell' | 'box'
export function sizeLobe(c, fs, type, vertical) {
  const w = (vertical ? c.across : c.long) * fs, h = (vertical ? c.long : c.across) * fs, pad = fs * ({ narration: 0.55, inner: 0.15, title: 0.1, shout: 0.62, flash: 0.75 }[type] ?? 0.62);
  if (['narration', 'inner', 'title'].includes(type)) return { kind: 'box', a: w / 2 + pad, b: h / 2 + pad * (vertical ? 1.15 : 0.85), w, h };
  const hw = w / 2 + pad, hh = h / 2 + pad; let k = 0; const n = c.lines.length;
  c.lens.forEach((l, i) => {
    const mid = ((n - 1) / 2 - i) * c.lh * fs, L = l * fs;
    const pts = vertical ? [-1, 1].flatMap(s => [[Math.abs(mid + s * fs / 2) + pad * 0.7, h / 2 + pad * 0.75], [Math.abs(mid + s * fs / 2) + pad * 0.7, Math.abs(-h / 2 + L) + pad * 0.75]]) : [-1, 1].map(s => [L / 2 + pad * 0.8, Math.abs(mid + s * fs * 0.42) + pad * 0.6]);
    for (const [x, y] of pts) k = Math.max(k, ((x / hw) ** N + (y / hh) ** N) ** (1 / N));
  });
  k = Math.max(k, 0.9); let a = hw * k, b = hh * k;
  if (vertical) { a = Math.max(a, b * 0.42, fs * 1.35); b = Math.max(b, a * 0.86); } else { b = Math.max(b, a * 0.4); a = Math.max(a, b * 1.02); }
  return { kind: 'ell', a, b, w, h };
}
// 複数のかたまり(つながった吹き出し)を並べる。次のかたまりは読み終わり側・下へずらす
export function joinLobes(lobes, rtl) {
  let x = 0, y = 0; const o = lobes.map((l, i) => { if (i) { const p = lobes[i - 1]; x += (rtl ? -1 : 1) * (p.a + l.a) * 0.80; y += Math.min(p.b, l.b) * 0.62; } return { ...l, x, y }; });
  const x0 = Math.min(...o.map(l => l.x - l.a)), x1 = Math.max(...o.map(l => l.x + l.a)), y0 = Math.min(...o.map(l => l.y - l.b)), y1 = Math.max(...o.map(l => l.y + l.b));
  o.forEach(l => { l.x -= (x0 + x1) / 2; l.y -= (y0 + y1) / 2; }); return { lobes: o, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 };
}
export const onEdge = (l, t, grow = 1) => { const c = Math.cos(t), s = Math.sin(t); if (l.kind === 'box') { const k = 1 / Math.max(Math.abs(c) / l.a, Math.abs(s) / l.b); return [l.x + c * k * grow, l.y + s * k * grow]; } const k = 1 / ((Math.abs(c) / l.a) ** N + (Math.abs(s) / l.b) ** N) ** (1 / N); return [l.x + c * k * grow, l.y + s * k * grow]; };
export const covers = (l, x, y, m = 0) => { const dx = Math.abs(x - l.x), dy = Math.abs(y - l.y); return l.kind === 'box' ? dx < l.a + m && dy < l.b + m : (dx / (l.a + m)) ** N + (dy / (l.b + m)) ** N < 1; };

function outline(l, type, R, quiet) {   // quiet = 尾の向き。その近くはトゲを伸ばさない(顔に刺さるため)
  if (type === 'narration') return pathOf([[l.x - l.a, l.y - l.b], [l.x + l.a, l.y - l.b], [l.x + l.a, l.y + l.b], [l.x - l.a, l.y + l.b]]);
  if (type === 'shout' || type === 'electric') {
    const per = 2 * Math.PI * Math.sqrt((l.a ** 2 + l.b ** 2) / 2), step = type === 'shout' ? 74 : 46, n = Math.max(12, Math.round(per / step)); let d = '', first;
    const t0 = R() * 6; const an = i => t0 + (i + (R() - 0.5) * 0.45) / n * Math.PI * 2; const inn = Array.from({ length: n }, (_, i) => onEdge(l, an(i), 1.015));
    for (let i = 0; i < n; i++) {
      const p = inn[i], q = inn[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = mx - l.x, dy = my - l.y, dl = Math.hypot(dx, dy) || 1;
      const H = type === 'shout' ? (R() < 0.28 ? 1.5 : 0.8) * step * (0.45 + R() * 0.3) : step * 0.34, near = quiet !== undefined && Math.cos(Math.atan2(dy, dx) - quiet) > 0.8 ? 0.4 : 1, tx = mx + dx / dl * H * near, ty = my + dy / dl * H * near;
      if (!i) { first = p; d = `M${f1(p[0])} ${f1(p[1])}`; }
      if (type === 'shout') { const c1 = [(p[0] + tx) / 2 * 0.5 + (mx) * 0.5, (p[1] + ty) / 2 * 0.5 + (my) * 0.5], c2 = [(q[0] + tx) / 2 * 0.5 + mx * 0.5, (q[1] + ty) / 2 * 0.5 + my * 0.5]; d += `Q${f1(c1[0])} ${f1(c1[1])} ${f1(tx)} ${f1(ty)}Q${f1(c2[0])} ${f1(c2[1])} ${f1(q[0])} ${f1(q[1])}`; }
      else d += `L${f1(tx)} ${f1(ty)}L${f1(q[0])} ${f1(q[1])}`;
    }
    return d + 'Z';
  }
  if (type === 'thought') {
    const per = 2 * Math.PI * Math.sqrt((l.a ** 2 + l.b ** 2) / 2), n = Math.max(9, Math.round(per / 105)), t0 = R() * 6; const p = Array.from({ length: n }, (_, i) => onEdge(l, t0 + (i + (R() - 0.5) * 0.3) / n * Math.PI * 2, 1.03)); let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
    for (let i = 0; i < n; i++) { const q = p[(i + 1) % n], r = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) * 0.56; d += `A${f1(r)} ${f1(r)} 0 0 1 ${f1(q[0])} ${f1(q[1])}`; } return d + 'Z';
  }
  const p1 = R() * 6, p2 = R() * 6; return smooth(Array.from({ length: 26 }, (_, i) => { const t = i / 26 * Math.PI * 2; return onEdge(l, t, 1 + 0.010 * Math.sin(2 * t + p1) + 0.007 * Math.sin(3 * t + p2)); }));
}
// 尾。口の手前で止め、少し曲げる
function tailPath(l, to, stop, R, type) {
  const dx = to[0] - l.x, dy = to[1] - l.y, D = Math.hypot(dx, dy), t = Math.atan2(dy, dx), e = onEdge(l, t, 0.97), de = Math.hypot(e[0] - l.x, e[1] - l.y), room = D - de - stop;
  const len = Math.min(Math.max(room, 26), type === 'shout' ? 150 : 105), ux = dx / D, uy = dy / D, w = Math.max(13, Math.min(26, Math.min(l.a, l.b) * 0.2)) * (type === 'shout' ? 1.25 : 1);
  const tip = [e[0] + ux * len, e[1] + uy * len], bend = (R() < 0.5 ? -1 : 1) * len * 0.12, b = [e[0] - ux * w * 0.9, e[1] - uy * w * 0.9], P = [-uy, ux];
  if (type === 'thought') return { dots: [0.2, 0.55, 0.86].map((k, i) => [e[0] + ux * (len * k + 12), e[1] + uy * (len * k + 12), [15, 10, 6][i]]), tip };
  const m = [e[0] + ux * len * 0.45 + P[0] * bend, e[1] + uy * len * 0.45 + P[1] * bend];
  return { d: `M${f1(b[0] + P[0] * w)} ${f1(b[1] + P[1] * w)}Q${f1(m[0] + P[0] * w * 0.35)} ${f1(m[1] + P[1] * w * 0.35)} ${f1(tip[0])} ${f1(tip[1])}Q${f1(m[0] - P[0] * w * 0.55)} ${f1(m[1] - P[1] * w * 0.55)} ${f1(b[0] - P[0] * w)} ${f1(b[1] - P[1] * w)}Z`, tip };
}
// 描く。b: {type, lobes(位置は紙の座標), tailTo, stop}
export function drawBalloon(b, seed, lw, style = {}) {
  const R = rng(seed), type = b.type; if (type === 'inner' || type === 'title') return { svg: '', shapes: [] };
  const dark = b.dark, fill = dark ? '#111' : style.fill || '#fff', ink = dark ? '#fff' : style.ink || '#111'; let s = ''; const last = b.lobes.at(-1), shapes = b.lobes.map(l => outline(l, type, R, b.tailTo && l === last ? Math.atan2(b.tailTo[1] - l.y, b.tailTo[0] - l.x) : undefined));
  if (type === 'flash') {                                          // 細い線を放射状に並べ、内側を白で抜く
    let d = ''; for (const l of b.lobes) { const n = Math.round((l.a + l.b) * 0.95); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2 + R() * 0.01, k = 0.93 + R() * 0.05, o = 1.16 + R() * 0.24, p = onEdge(l, t, k), q = onEdge(l, t, o), w = 1.6 + R() * 2.2, nx = -Math.sin(t) * w, ny = Math.cos(t) * w; d += `M${f1(p[0])} ${f1(p[1])}L${f1(q[0] + nx)} ${f1(q[1] + ny)}L${f1(q[0] - nx)} ${f1(q[1] - ny)}Z`; } }
    return { svg: b.lobes.map(l => `<ellipse cx="${f1(l.x)}" cy="${f1(l.y)}" rx="${f1(l.a * 1.13)}" ry="${f1(l.b * 1.13)}" fill="${fill}"/>`).join('') + `<path d="${d}" fill="${ink}"/>`, shapes: b.lobes.map(l => smooth(Array.from({ length: 24 }, (_, i) => onEdge(l, i / 24 * Math.PI * 2, 1.08)))) };
  }
  const tail = b.tailTo ? tailPath(b.lobes.at(-1), b.tailTo, b.stop || 0, R, type) : null, T = tail?.d || '';
  const sw = type === 'shout' ? lw * 1.15 : type === 'narration' ? lw * 0.75 : lw * 0.85, dash = type === 'whisper' ? ` stroke-dasharray="${lw * 2.4} ${lw * 1.7}"` : '';
  const dd = [...shapes, T].filter(Boolean);
  if (dash) s += dd.map(d => `<path d="${d}" fill="${fill}"/>`).join('') + dd.map(d => `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${sw}"${dash}/>`).join('');
  else s += dd.map(d => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f1(sw * 2)}" stroke-linejoin="${d === T ? 'round' : 'miter'}" stroke-miterlimit="14"/>`).join('');
  if (!dash) s += dd.map(d => `<path d="${d}" fill="${fill}"/>`).join(''); else s += b.lobes.map(l => `<path d="${smooth(Array.from({ length: 24 }, (_, i) => onEdge(l, i / 24 * Math.PI * 2, 0.965)))}" fill="${fill}"/>`).join('');
  if (tail?.dots) s += tail.dots.map(([x, y, r]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${fill}" stroke="${ink}" stroke-width="${f1(sw)}"/>`).join('');
  return { svg: s, shapes, tip: tail?.tip };
}
