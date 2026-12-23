/* danmaku-draw.js — Canvas 2D renderer. Everything is drawn by code (no image files). MIT.
 * 絵づくり。夜の川・桜・金の雲・水に映る月。弾は先に小さな絵にしておき、本番は drawImage で並べるだけ(速い)。
 */
(function (root, factory) { root.DanmakuDraw = factory(root.Danmaku); })(typeof globalThis !== 'undefined' ? globalThis : this, function (D) {
  'use strict';
  const TAU = Math.PI * 2, FONT = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif CJK JP",Georgia,serif';
  // [芯, 地, ふち]
  const PAL = {
    sakura: ['#fff1f5', '#f79ab8', '#b83a6a'], ake: ['#ffe3d6', '#f0573f', '#8f1a26'], yamabuki: ['#fff8d6', '#f8b62f', '#a65c08'],
    wakatake: ['#effff0', '#6bd3a0', '#17694c'], sora: ['#effcff', '#6cc6f0', '#1d5c9c'], fuji: ['#f8f0ff', '#b795f0', '#5a37a0'],
    shiro: ['#ffffff', '#f1f1fb', '#6a72a8'], ai: ['#e2e9ff', '#5a78e6', '#1f2c78'],
  };
  const C = D.COLORS.map(n => PAL[n]);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const rnd = seed => D.makeRng(seed);

  // ---------- small shapes ----------
  function petalPath(x, L, W) {              // 右向きの桜の花びら(先が割れている)
    x.beginPath(); x.moveTo(-L, 0);
    x.bezierCurveTo(-L * 0.4, -W * 1.05, L * 0.55, -W * 1.1, L, -W * 0.34);
    x.lineTo(L * 0.72, 0); x.lineTo(L, W * 0.34);
    x.bezierCurveTo(L * 0.55, W * 1.1, -L * 0.4, W * 1.05, -L, 0); x.closePath();
  }
  function blossom(x, R, c0, c1, c2, rot) {
    for (let i = 0; i < 5; i++) {
      x.save(); x.rotate((rot || 0) + i * TAU / 5); x.translate(R * 0.55, 0); petalPath(x, R * 0.5, R * 0.42);
      const g = x.createLinearGradient(-R * 0.5, 0, R * 0.5, 0); g.addColorStop(0, c2); g.addColorStop(0.45, c1); g.addColorStop(1, c0);
      x.fillStyle = g; x.fill(); x.restore();
    }
    x.fillStyle = '#fff3b8'; x.beginPath(); x.arc(0, 0, R * 0.16, 0, TAU); x.fill();
  }
  // すやり霞(金の雲):丸い端の帯を重ねる
  function mist(x, cx, cy, w, h, fill, line) {
    const r = h / 2, bars = [[0, 0, 1], [w * 0.18, h * 0.86, 0.66], [-w * 0.2, -h * 0.86, 0.56]];
    x.beginPath();
    for (const [dx, dy, k] of bars) { const L = cx + dx - w * k / 2, R = cx + dx + w * k / 2; x.moveTo(L, cy + dy - r); x.lineTo(R, cy + dy - r); x.arc(R, cy + dy, r, -Math.PI / 2, Math.PI / 2); x.lineTo(L, cy + dy + r); x.arc(L, cy + dy, r, Math.PI / 2, -Math.PI / 2); x.closePath(); }
    if (line) { x.strokeStyle = line; x.lineWidth = 2; x.stroke(); }
    x.fillStyle = fill; x.fill();
  }
  function seigaiha(x, W, H, r, style) {     // 青海波
    x.strokeStyle = style; x.lineWidth = 1;
    for (let j = 0, y = 0; y < H + r; y += r / 2, j++) for (let i = (j % 2 ? 0 : -r); i < W + r; i += r * 2)
      for (const k of [1, 0.7, 0.4]) { x.beginPath(); x.arc(i + r, y, r * k, Math.PI, TAU); x.stroke(); }
  }

  // ---------- bullet sprites ----------
  const CELL = 48;
  function bakeBullets(S) {
    const c = mk(CELL * S * D.COLORS.length, CELL * S * D.SHAPE_NAMES.length), x = c.getContext('2d');
    D.SHAPE_NAMES.forEach((name, r) => D.COLORS.forEach((_, q) => {
      const [core, mid, edge] = C[q], z = D.SHAPES[name].size;
      x.save(); x.scale(S, S); x.translate(q * CELL + CELL / 2, r * CELL + CELL / 2);
      const halo = x.createRadialGradient(0, 0, z * 0.5, 0, 0, z * 1.75); halo.addColorStop(0, mid + '88'); halo.addColorStop(0.45, mid + '3c'); halo.addColorStop(1, mid + '00');
      x.fillStyle = halo; x.beginPath(); x.arc(0, 0, z * 1.75, 0, TAU); x.fill();
      const ball = (R, inner) => {
        x.fillStyle = edge; x.beginPath(); x.arc(0, 0, R + 1.1, 0, TAU); x.fill();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
        const g = x.createRadialGradient(-R * 0.2, -R * 0.25, R * 0.1, 0, 0, R); g.addColorStop(0, inner || core); g.addColorStop(0.5, mid); g.addColorStop(1, edge);
        x.fillStyle = g; x.beginPath(); x.arc(0, 0, R - 1.1, 0, TAU); x.fill();
      };
      const outline = (path, fill) => { path(); x.lineJoin = 'round'; x.strokeStyle = edge; x.lineWidth = 3.6; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 1.8; x.stroke(); x.fillStyle = fill; x.fill(); };
      if (name === 'bead') { ball(5.6); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 2.3, 0, TAU); x.fill(); }
      else if (name === 'orb') { ball(9.6); x.fillStyle = '#ffffffd8'; x.beginPath(); x.ellipse(-3, -3.4, 2.8, 1.8, -0.7, 0, TAU); x.fill(); }
      else if (name === 'ring') { x.strokeStyle = edge; x.lineWidth = 6.4; x.beginPath(); x.arc(0, 0, 7.2, 0, TAU); x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 4.6; x.stroke(); x.strokeStyle = mid; x.lineWidth = 2.6; x.stroke(); x.fillStyle = core; x.beginPath(); x.arc(0, 0, 2, 0, TAU); x.fill(); }
      else if (name === 'petal') { const g = x.createLinearGradient(-9, 0, 9, 0); g.addColorStop(0, edge); g.addColorStop(0.4, mid); g.addColorStop(1, core); outline(() => petalPath(x, 9, 5.6), g); }
      else if (name === 'grain') { const g = x.createLinearGradient(-8, 0, 8, 0); g.addColorStop(0, mid); g.addColorStop(1, core); outline(() => { x.beginPath(); x.ellipse(0, 0, 8, 3.2, 0, 0, TAU); }, g); }
      else if (name === 'shard') { const g = x.createLinearGradient(-8, 0, 10, 0); g.addColorStop(0, edge); g.addColorStop(0.5, mid); g.addColorStop(1, core); outline(() => { x.beginPath(); x.moveTo(10, 0); x.lineTo(-7, -6); x.lineTo(-3, 0); x.lineTo(-7, 6); x.closePath(); }, g); }
      else if (name === 'blossom') { x.fillStyle = edge; for (let i = 0; i < 5; i++) { x.save(); x.rotate(i * TAU / 5); x.translate(6.8, 0); x.scale(1.2, 1.25); petalPath(x, 6, 5.1); x.fill(); x.restore(); } x.save(); x.scale(1.06, 1.06); blossom(x, 11.4, '#fff', core, mid); x.restore(); }
      else if (name === 'lantern') {
        const g = x.createRadialGradient(0, 2, 1, 0, 0, 16); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.45, mid); g.addColorStop(1, edge);
        outline(() => { x.beginPath(); x.ellipse(0, 0, 15, 14, 0, 0, TAU); }, g);
        x.strokeStyle = edge + 'aa'; x.lineWidth = 0.9; for (const h of [-8, -3, 3, 8]) { x.beginPath(); x.ellipse(0, h, Math.sqrt(225 - h * h * 1.1), 2, 0, 0, Math.PI); x.stroke(); }
        x.fillStyle = '#2b2148'; x.fillRect(-6, -16, 12, 3); x.fillRect(-6, 13, 12, 3);
      }
      x.restore();
    }));
    return c;
  }

  // ---------- characters (vector, drawn each frame) ----------
  function crane(x, t, bank, s) {            // 折り鶴。上が前
    x.save(); x.scale(s || 1, s || 1); const f = 1 - 0.1 * Math.sin(t * 0.16), L = f * (1 - bank * 0.06), R = f * (1 + bank * 0.06);
    const tri = (c, ...p) => { x.fillStyle = c; x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); x.fill(); };
    for (const [q, w, c0, c1, c2, c3] of [[-1, L, '#ffffff', '#dcd9f0', '#e8483f', '#f8c24c'], [1, R, '#eeecfa', '#bfbbe0', '#cc3440', '#e8a52c']]) {
      const X = v => q * v * w;               // 翼:前縁・折り目・千代紙の帯・先端
      tri('rgba(16,14,48,.4)', q * 2, -5, X(30), 5, q * 3, 17);
      tri(c0, 0, -9, X(29), -5, X(12), 7, 0, 11); tri(c1, 0, 2, X(12), 7, 0, 12);
      tri(c2, X(11), -7.4, X(17.5), -6.6, X(13.4), 5.6, X(9.4), 7.6); tri(c3, X(20), -6.2, X(29), -5, X(20.4), 0.9);
    }
    tri('#fff', -1, -3, -3.4, -9, -1.2, -21, 0.6, -21, 1, -3); tri('#cfcbe8', 0.4, -3, 0.6, -21, 3.4, -9); tri('#e8483f', -1.2, -21, 0.6, -21, 4.6, -16.5, 1, -17.4);
    tri('#fff', -4, 7, 0, 23, 0, 7); tri('#cfcbe8', 4, 7, 0, 23, 0, 7); tri('#fff', 0, -9, -4, 1, 0, 11); tri('#d6d2ec', 0, -9, 4, 1, 0, 11); x.restore();
  }
  function goldfish(x, t, lean) {            // 上から見た金魚。下が前
    const w = (k, p) => Math.sin(t * 0.07 + k * 1.1 + p);
    x.save(); x.rotate((lean || 0) * 0.08 + Math.sin(t * 0.03) * 0.05);
    const veil = (side, len, spread, c0, c1, ph) => {
      x.beginPath(); x.moveTo(side * 3, -16);
      x.bezierCurveTo(side * (spread * 0.9 + w(0, ph) * 5), -28, side * (spread + 14 + w(1, ph) * 8), -len * 0.62, side * (spread + 6 + w(2, ph) * 13), -len);
      x.bezierCurveTo(side * (spread * 0.72 + w(2.4, ph) * 10), -len * 0.8, side * (spread * 0.5 + w(2.2, ph) * 8), -len * 1.05, side * (spread * 0.3 + w(2, ph) * 8), -len * 0.96);
      x.bezierCurveTo(side * (6 + w(1.6, ph) * 6), -len * 0.7, side * 1, -40, 0, -17); x.closePath();
      const g = x.createLinearGradient(0, -14, side * spread * 0.4, -len); g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, 'rgba(255,236,226,.35)'); x.fillStyle = g; x.fill();
      x.strokeStyle = 'rgba(255,246,236,.38)'; x.lineWidth = 0.8;
      for (let i = 1; i < 6; i++) { const u = i / 6; x.beginPath(); x.moveTo(side * 2, -18); x.quadraticCurveTo(side * (spread * u * 0.8 + w(1, ph) * 5), -len * 0.5, side * (spread * u + 6 * u + w(2, ph) * 11), -len * (0.86 + 0.08 * Math.sin(i * 2))); x.stroke(); }
    };
    for (const s of [-1, 1]) { veil(s, 98, 58, '#e8432f', 'rgba(244,110,84,.85)', s); veil(s, 82, 28, '#f05a3c', 'rgba(250,150,116,.85)', s + 2); }
    for (const s of [-1, 1]) {               // 胸びれ
      x.save(); x.translate(s * 17, 8); x.rotate(s * (0.35 + Math.sin(t * 0.13) * 0.28)); x.beginPath(); x.moveTo(0, -5); x.bezierCurveTo(s * 20, -16, s * 34, -6, s * 33, 6); x.bezierCurveTo(s * 20, 6, s * 8, 8, 0, 5); x.closePath();
      const g = x.createLinearGradient(0, 0, s * 34, 0); g.addColorStop(0, '#ec4c36'); g.addColorStop(1, 'rgba(255,226,212,.55)'); x.fillStyle = g; x.fill(); x.restore();
    }
    const g = x.createRadialGradient(-5, 2, 3, 0, 4, 34); g.addColorStop(0, '#ff9468'); g.addColorStop(0.5, '#ea4632'); g.addColorStop(1, '#a01a28');
    x.fillStyle = g; x.beginPath(); x.moveTo(0, -24); x.bezierCurveTo(20, -20, 25, 6, 17, 22); x.bezierCurveTo(12, 33, -12, 33, -17, 22); x.bezierCurveTo(-25, 6, -20, -20, 0, -24); x.fill();
    x.save(); x.clip(); x.fillStyle = '#fff6ee'; x.beginPath(); x.ellipse(-7, -7, 9, 12, 0.5, 0, TAU); x.fill(); x.beginPath(); x.ellipse(10, 9, 8, 7, -0.4, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,220,170,.5)'; x.lineWidth = 0.9; for (let j = -3; j < 3; j++) for (let i = -3; i < 4; i++) { x.beginPath(); x.arc(i * 7 + (j & 1) * 3.5, j * 6, 4, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); } x.restore();
    x.fillStyle = '#f7c14d'; x.beginPath(); x.moveTo(0, -20); x.quadraticCurveTo(4 + w(0, 0) * 3, -6, 0, 8); x.quadraticCurveTo(-4 + w(0, 0) * 3, -6, 0, -20); x.fill();
    for (const s of [-1, 1]) { x.fillStyle = '#ffd98a'; x.beginPath(); x.arc(s * 14, 20, 5.4, 0, TAU); x.fill(); x.fillStyle = '#1d1636'; x.beginPath(); x.arc(s * 15, 21, 3.2, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(s * 14, 19.6, 1.1, 0, TAU); x.fill(); }
    x.restore();
  }
  function moth(x, t, lean) {                // 月の蛾。羽の紋は満ち欠けする月
    const f = 0.84 + 0.16 * Math.sin(t * 0.075); x.save(); x.rotate((lean || 0) * 0.05);
    for (const s of [-1, 1]) {
      x.save(); x.scale(s * f, 1);
      let g = x.createLinearGradient(0, 0, 40, 92); g.addColorStop(0, '#cdeedd'); g.addColorStop(0.5, '#8fd6c4'); g.addColorStop(1, '#8f86d8');
      const q = Math.sin(t * 0.05 + 1) * 5; x.fillStyle = g; x.beginPath(); x.moveTo(3, 2); x.bezierCurveTo(34, -2, 56, 14, 46, 36); x.bezierCurveTo(40, 50, 34 + q, 66, 44 + q * 1.6, 96); x.bezierCurveTo(26 + q, 84, 22, 60, 20, 44); x.bezierCurveTo(12, 34, 5, 24, 3, 2); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.65)'; x.lineWidth = 1.2; x.stroke();
      g = x.createLinearGradient(0, 0, 84, -44); g.addColorStop(0, '#f6fff2'); g.addColorStop(0.55, '#b4ead2'); g.addColorStop(1, '#6fb9c6');
      x.fillStyle = g; x.beginPath(); x.moveTo(2, 4); x.bezierCurveTo(14, -30, 52, -58, 88, -52); x.bezierCurveTo(84, -34, 76, -20, 72, -6); x.bezierCurveTo(66, 12, 30, 20, 2, 8); x.closePath(); x.fill();
      x.strokeStyle = '#8b4a7e'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(3, 0); x.bezierCurveTo(14, -32, 52, -59, 88, -52); x.stroke();
      x.strokeStyle = 'rgba(60,120,130,.35)'; x.lineWidth = 0.8; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(5, 2); x.quadraticCurveTo(34, -20 + i * 5, 80 - i * 3, -46 + i * 10); x.stroke(); }
      for (const [mx, my, r] of [[52, -22, 9.5], [33, 24, 7.5]]) {
        x.fillStyle = '#5a3f86'; x.beginPath(); x.arc(mx, my, r + 2, 0, TAU); x.fill(); x.fillStyle = '#ffe9a6'; x.beginPath(); x.arc(mx, my, r, 0, TAU); x.fill();
        x.fillStyle = '#35306e'; x.beginPath(); x.arc(mx + Math.sin(t * 0.012) * r * 1.3, my, r * 0.92, 0, TAU); x.save(); x.beginPath(); x.arc(mx, my, r, 0, TAU); x.clip(); x.beginPath(); x.arc(mx + r * (0.75 + 0.6 * Math.sin(t * 0.012)), my, r * 0.95, 0, TAU); x.fill(); x.restore();
      }
      x.restore();
    }
    const b = x.createLinearGradient(-8, 0, 8, 0); b.addColorStop(0, '#d8cdee'); b.addColorStop(0.45, '#fff'); b.addColorStop(1, '#b6a5da');
    x.fillStyle = b; x.beginPath(); x.ellipse(0, 12, 6.5, 24, 0, 0, TAU); x.fill(); x.strokeStyle = 'rgba(120,90,170,.45)'; x.lineWidth = 1; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(-6, 10 + i * 5); x.quadraticCurveTo(0, 13 + i * 5, 6, 10 + i * 5); x.stroke(); }
    x.fillStyle = '#fffdf6'; x.beginPath(); x.arc(0, -8, 9.5, 0, TAU); x.fill(); x.fillStyle = '#3a2b62'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 4.6, -11.5, 2.6, 3.4, s * 0.4, 0, TAU); x.fill(); }
    x.strokeStyle = '#f4c862'; x.lineWidth = 1.5; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 3, -16); x.quadraticCurveTo(s * 12, -30, s * 24, -32); x.stroke(); for (let i = 1; i < 6; i++) { const u = i / 6, ax = s * (3 + 21 * u), ay = -16 - 19 * u + 3 * u * u; x.beginPath(); x.moveTo(ax, ay); x.lineTo(ax + s * 1, ay - 5 * (1 - u * 0.5)); x.moveTo(ax, ay); x.lineTo(ax + s * 3, ay + 4 * (1 - u * 0.5)); x.stroke(); } }
    x.restore();
  }
  function butterfly(x, t) {
    const f = Math.abs(Math.sin(t * 0.18)) * 0.75 + 0.25;
    for (const s of [-1, 1]) { x.save(); x.scale(s * f, 1); const g = x.createLinearGradient(0, 0, 18, 0); g.addColorStop(0, '#eaf6ff'); g.addColorStop(0.5, '#79b9f2'); g.addColorStop(1, '#4b4fb8'); x.fillStyle = g;
      x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(4, -16, 20, -18, 19, -5); x.bezierCurveTo(18, 2, 8, 3, 0, 1); x.fill(); x.beginPath(); x.moveTo(0, 1); x.bezierCurveTo(12, 2, 15, 10, 10, 14); x.bezierCurveTo(5, 16, 1, 8, 0, 1); x.fill(); x.fillStyle = '#fff3b8'; x.beginPath(); x.arc(13, -8, 2, 0, TAU); x.fill(); x.restore(); }
    x.fillStyle = '#2b2350'; x.beginPath(); x.ellipse(0, 1, 1.8, 8, 0, 0, TAU); x.fill();
  }
  function pinwheel(x, t) {
    x.save(); x.rotate(t * 0.09); const cs = ['#ee5a48', '#fff4e6', '#f6b83c', '#fff4e6', '#5fc4b0', '#fff4e6'];
    for (let i = 0; i < 6; i++) { x.save(); x.rotate(i * TAU / 6); x.fillStyle = cs[i]; x.beginPath(); x.moveTo(0, 0); x.lineTo(22, -3); x.quadraticCurveTo(18, 11, 6, 9); x.closePath(); x.fill(); x.fillStyle = 'rgba(40,20,70,.28)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(22, -3); x.lineTo(10, 3); x.closePath(); x.fill(); x.restore(); }
    x.restore(); x.fillStyle = '#f6c752'; x.beginPath(); x.arc(0, 0, 4, 0, TAU); x.fill();
  }
  function lantern(x, t) {
    x.save(); x.rotate(Math.sin(t * 0.05) * 0.07); let g = x.createRadialGradient(0, 0, 6, 0, 0, 56); g.addColorStop(0, 'rgba(255,190,90,.5)'); g.addColorStop(1, 'rgba(255,150,70,0)'); x.fillStyle = g; x.fillRect(-56, -56, 112, 112);
    g = x.createRadialGradient(0, 4, 2, 0, 0, 26); g.addColorStop(0, '#fff6cf'); g.addColorStop(0.5, '#fba64a'); g.addColorStop(1, '#d23c30'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 22, 25, 0, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(120,20,30,.45)'; x.lineWidth = 1; for (let i = -3; i <= 3; i++) { const h = i * 6.6; x.beginPath(); x.ellipse(0, h, 22 * Math.sqrt(1 - (h / 25) ** 2), 2.6, 0, 0, Math.PI); x.stroke(); }
    x.save(); x.scale(0.9, 0.9); blossom(x, 11, '#fff', '#fff3ee', '#f7b0a0'); x.restore();
    x.fillStyle = '#2b2148'; x.fillRect(-10, -29, 20, 6); x.fillRect(-10, 23, 20, 6); x.strokeStyle = '#e8453a'; x.lineWidth = 2; for (const d of [-4, 0, 4]) { x.beginPath(); x.moveTo(d, 29); x.quadraticCurveTo(d + Math.sin(t * 0.09) * 5, 38, d + Math.sin(t * 0.09 + 1) * 7, 46); x.stroke(); } x.restore();
  }
  // 自分の絵を足すところ:sprites.名前 = (ctx, 時間, 傾き) => { 原点を中心に描く }
  const sprites = { crane, goldfish, moth, butterfly, pinwheel, lantern };

  // ---------- backgrounds ----------
  function bakeGround(W, H, S) {             // 流れる川(上下がつながる)
    const T = 960, c = mk(W * S, T * S), x = c.getContext('2d'); x.scale(S, S);
    x.fillStyle = '#232a63'; x.fillRect(0, 0, W, T);
    const R = rnd(11), wrap = fn => { for (const o of [-T, 0, T]) { x.save(); x.translate(0, o); fn(); x.restore(); } };
    seigaiha(x, W, T, 32, 'rgba(150,170,255,.10)');
    for (let i = 0; i < 26; i++) { const y = R() * T, px = R() * W, l = 40 + R() * 130, a = 0.04 + R() * 0.08; wrap(() => { x.strokeStyle = `rgba(190,205,255,${a})`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px, y); x.bezierCurveTo(px + l * 0.3, y - 8, px + l * 0.6, y + 8, px + l, y); x.stroke(); }); }
    const tree = (px, y, r, n) => {          // 上から見た夜桜
      const pts = []; for (let i = 0; i < n; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r; pts.push([px + Math.cos(a) * d, y + Math.sin(a) * d, 6 + R() * 13, R()]); }
      wrap(() => { x.fillStyle = 'rgba(18,16,56,.5)'; for (const p of pts) { x.beginPath(); x.arc(p[0] + 7, p[1] + 10, p[2], 0, TAU); x.fill(); }
        for (const p of pts) { x.fillStyle = ['#5d3f7c', '#7b4b8a', '#98608f', '#b77a9c'][Math.floor(p[3] * 4)]; x.beginPath(); x.arc(p[0], p[1], p[2], 0, TAU); x.fill(); }
        for (const p of pts) { x.fillStyle = p[3] > 0.5 ? 'rgba(238,176,200,.5)' : 'rgba(255,214,226,.32)'; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(p[0] + Math.sin(k * 2.4 + p[3] * 9) * p[2] * 0.6 - 2, p[1] + Math.cos(k * 1.9 + p[3] * 7) * p[2] * 0.6 - 2, 1.6, 0, TAU); x.fill(); } } });
    };
    for (let i = 0; i < 9; i++) { const l = i % 2; tree(l ? -6 + R() * 26 : W + 6 - R() * 26, i * T / 9 + R() * 40, 40 + R() * 26, 56); }
    for (let i = 0; i < 8; i++) { const px = i % 2 ? 62 + R() * 30 : W - 62 - R() * 30, y = i * T / 8 + 50; wrap(() => { const g = x.createRadialGradient(px, y, 1, px, y, 30); g.addColorStop(0, 'rgba(255,214,130,.75)'); g.addColorStop(0.2, 'rgba(255,180,90,.35)'); g.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = g; x.fillRect(px - 30, y - 30, 60, 60); }); }
    return c;
  }
  function bakeMoon() {                      // 水面に落ちた月
    const c = mk(660, 660), x = c.getContext('2d'); x.scale(1.5, 1.5); x.translate(220, 220);
    let g = x.createRadialGradient(0, 0, 80, 0, 0, 218); g.addColorStop(0, 'rgba(255,214,160,.34)'); g.addColorStop(1, 'rgba(255,200,170,0)'); x.fillStyle = g; x.fillRect(-220, -220, 440, 440);
    g = x.createRadialGradient(-20, -30, 10, 0, 0, 96); g.addColorStop(0, 'rgba(255,236,190,.8)'); g.addColorStop(0.92, 'rgba(252,200,136,.66)'); g.addColorStop(1, 'rgba(250,190,140,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 96, 0, TAU); x.fill(); return c;
  }
  function bakeClouds(W, S) {
    const T = 1100, c = mk(W * S, T * S), x = c.getContext('2d'), R = rnd(5); x.scale(S, S);
    for (let i = 0; i < 6; i++) { const y = 90 + i * T / 6, cx = i % 2 ? W * 0.06 : W * 0.94, w = 150 + R() * 70; const g = x.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); g.addColorStop(0, 'rgba(232,176,84,.62)'); g.addColorStop(1, 'rgba(206,104,112,.40)'); mist(x, cx, y, w, 20, g, 'rgba(255,240,200,.35)');
      x.fillStyle = 'rgba(255,240,190,.7)'; for (let k = 0; k < 14; k++) x.fillRect(cx + (R() - 0.5) * w, y + (R() - 0.5) * 50, 1.6, 1.6); }
    return c;
  }
  function bakeBackdrop(W, H, f, S) {        // 画面全体の夜景(遊ぶ場所の外)
    const c = mk(W * S, H * S), x = c.getContext('2d'), R = rnd(3); x.scale(S, S);
    let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b2157'); g.addColorStop(0.42, '#4b3f86'); g.addColorStop(0.7, '#a7668f'); g.addColorStop(0.86, '#eba08c'); g.addColorStop(1, '#f6cf9f'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 5200; i++) { const y = R() * H * 0.6; x.fillStyle = `rgba(255,248,226,${(0.25 + R() * 0.7) * (1 - y / H / 0.7)})`; x.beginPath(); x.arc(R() * W, y, 0.4 + R() * 1.1, 0, TAU); x.fill(); }
    if (f.x > 120) {
      const mx = f.x + f.w + (W - f.x - f.w) * 0.56, my = H * 0.24, r = Math.min(92, f.x * 0.26);
      g = x.createRadialGradient(mx, my, r * 0.8, mx, my, r * 3); g.addColorStop(0, 'rgba(255,236,190,.42)'); g.addColorStop(1, 'rgba(255,226,190,0)'); x.fillStyle = g; x.fillRect(mx - r * 3, my - r * 3, r * 6, r * 6);
      g = x.createRadialGradient(mx - r * 0.3, my - r * 0.3, r * 0.1, mx, my, r); g.addColorStop(0, '#fffdf0'); g.addColorStop(1, '#ffe3ae'); x.fillStyle = g; x.beginPath(); x.arc(mx, my, r, 0, TAU); x.fill();
      x.fillStyle = 'rgba(226,186,140,.25)'; for (const [a, b, q] of [[-0.3, 0.1, 0.3], [0.25, -0.25, 0.22], [0.2, 0.4, 0.18]]) { x.beginPath(); x.arc(mx + a * r, my + b * r, q * r, 0, TAU); x.fill(); }
    }
    const ridge = (y, a, col, sd) => { const q = rnd(sd), p = [q() * 9, q() * 9, q() * 9]; x.fillStyle = col; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W + 6; i += 6) x.lineTo(i, y - a * (Math.sin(i * 0.004 + p[0]) + 0.5 * Math.sin(i * 0.011 + p[1]) + 0.22 * Math.sin(i * 0.027 + p[2]))); x.lineTo(W + 6, H); x.fill(); };
    ridge(H * 0.72, 46, '#8c5f97', 21); ridge(H * 0.8, 34, '#654a86', 22); ridge(H * 0.89, 26, '#41356f', 23);
    g = x.createLinearGradient(0, H * 0.93, 0, H); g.addColorStop(0, '#2c2a62'); g.addColorStop(1, '#1f2152'); x.fillStyle = g; x.fillRect(0, H * 0.93, W, H * 0.07);
    x.save(); x.beginPath(); x.rect(0, H * 0.93, W, H); x.clip(); x.translate(0, H * 0.93); seigaiha(x, W, H * 0.07, 24, 'rgba(255,214,190,.28)'); x.restore();
    const gold = (cx, cy, w, h) => { const q = x.createLinearGradient(cx - w / 2, cy, cx + w / 2, cy); q.addColorStop(0, 'rgba(247,205,112,.92)'); q.addColorStop(1, 'rgba(240,170,120,.7)'); mist(x, cx, cy, w, h, q, 'rgba(255,246,214,.8)'); x.fillStyle = 'rgba(255,250,220,.9)'; for (let k = 0; k < 26; k++) x.fillRect(cx + (R() - 0.5) * w * 1.1, cy + (R() - 0.5) * h * 3, 1.5, 1.5); };
    if (f.x > 120) { gold(f.x * 0.2, H * 0.66, f.x * 0.8, 20); gold(W - f.x * 0.12, H * 0.56, f.x * 0.7, 20); gold(f.x * 0.86, H * 0.83, f.x * 0.6, 16); gold(W - f.x * 0.78, H * 0.77, f.x * 0.7, 16); }
    // しだれ桜
    const bough = (px, py, ang, len, w, depth) => {
      const ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len; x.strokeStyle = '#2a1f4a'; x.lineCap = 'round'; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo((px + ex) / 2, (py + ey) / 2 - len * 0.12, ex, ey); x.stroke();
      if (depth > 0) { bough(ex, ey, ang + 0.35 + R() * 0.3, len * 0.72, w * 0.62, depth - 1); bough(ex, ey, ang - 0.45 - R() * 0.25, len * 0.62, w * 0.55, depth - 1); }
      const n = depth > 2 ? 3 : 7; for (let i = 0; i < n; i++) { const u = R(), s = 4 + R() * 6.5; x.save(); x.translate(px + (ex - px) * u + (R() - 0.5) * 26, py + (ey - py) * u + (R() - 0.5) * 24); const v = R(); blossom(x, s, '#fff', v > 0.5 ? '#fbd3de' : '#f6b3c8', v > 0.5 ? '#f08fb0' : '#d8688f', R() * 6); x.restore(); }
    };
    if (f.x > 120) { bough(-10, 40, 0.28, f.x * 0.3, 11, 4); x.save(); x.translate(W, 0); x.scale(-1, 1); bough(-10, H * 0.44, 0.1, f.x * 0.2, 7, 3); x.restore(); }
    return c;
  }

  // ---------- view ----------
  function createView(canvas, game0) {
    const x = canvas.getContext('2d', { alpha: false }); let g = game0, W = 0, H = 0, S = 1, f = { x: 0, y: 0, w: 480, h: 640, k: 1 }, portrait = false;
    let bulletsImg, ground, clouds, backdrop, moonImg, petalsImg, sharp = 2; const parts = []; let shake = 0, flash = 0, banner = null, toast = null, t = 0, lang = 'ja', ghost = [];
    const air = []; { const R = rnd(9); for (let i = 0; i < 34; i++) air.push({ x: R(), y: R(), s: 0.5 + R() * 0.8, p: R() * 6, v: 0.3 + R() * 0.6 }); }
    const view = { field: f, sprites, set lang(v) { lang = v; }, set game(v) { g = v; parts.length = 0; banner = null; toast = null; shake = 0; flash = 0; }, get portrait() { return portrait; }, hud: true, record: true, hi: 0, label: '', resize, draw, events, sharp(v) { sharp = v; resize(); }, toast(s) { toast = { s, t: 0 }; } };
    function resize() {
      W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; const dpr = Math.min(sharp, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); portrait = W < H * 0.95;
      let k, top = 14; if (portrait) { top = 58; k = Math.min(W / g.W, (H - top - 74) / g.H); } else k = (H - 28) / g.H;
      f.k = k; f.w = g.W * k; f.h = g.H * k; f.x = Math.round((W - f.w) / 2); f.y = portrait ? top : 14; S = dpr;
      const q = Math.min(3, k * dpr); view.bs = q; bulletsImg = bakeBullets(q); ground = bakeGround(g.W, g.H, Math.min(2, q)); clouds = bakeClouds(g.W, Math.min(2, q)); backdrop = bakeBackdrop(W, H, f, dpr); moonImg = bakeMoon();
      petalsImg = mk(40 * 4, 40); const p = petalsImg.getContext('2d'); [['#fff', '#f9b9cc'], ['#fff3f6', '#f38fb0'], ['#fff6d8', '#f6bd4a'], ['#f3f0ff', '#b9a2ee']].forEach((c, i) => { p.save(); p.translate(20 + i * 40, 20); petalPath(p, 15, 9); const gr = p.createLinearGradient(-15, 0, 15, 0); gr.addColorStop(0, c[1]); gr.addColorStop(1, c[0]); p.fillStyle = gr; p.fill(); p.restore(); });
    }
    const add = o => { if (parts.length < 1400) parts.push(o); };
    const CI = [1, 1, 2, 0, 3, 3, 0, 3];
    function events(ev) {                    // 計算側の出来事 → 絵の粒
      for (const e of ev) {
        if (e.type === 'hit') { if (Math.random() < 0.35) add({ k: 's', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, t: 0, l: 10, c: '#ffe9b0' }); }
        else if (e.type === 'graze') add({ k: 's', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, t: 0, l: 14, c: '#ffffff' });
        else if (e.type === 'cancel') { const n = e.pts.length / 3, st = Math.max(1, Math.ceil(n / 700)); for (let i = 0; i < n; i += st) add({ k: 'p', x: e.pts[i * 3], y: e.pts[i * 3 + 1], vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3 - 1, t: -Math.random() * 8, l: 80, c: CI[e.pts[i * 3 + 2]], home: 22 + Math.random() * 24, r: Math.random() * 6 }); }
        else if (e.type === 'kill') burst(e.x, e.y, e.big ? 46 : 16, e.big ? 5 : 3.2);
        else if (e.type === 'phaseend') { burst(e.x, e.y, 60, 6); shake = 8; add({ k: 'o', x: e.x, y: e.y, t: 0, l: 34, R: 260 }); if (e.name) toast = { s: e.bonus ? (lang === 'ja' ? '舞を見切った ' : 'Dance captured ') + '+' + e.bonus.toLocaleString() : (lang === 'ja' ? '見切りならず' : 'Bonus missed'), t: 0 }; }
        else if (e.type === 'bossdown') { for (let i = 0; i < 5; i++) burst(e.x + (Math.random() - 0.5) * 120, e.y + (Math.random() - 0.5) * 90, 50, 4 + i); shake = 22; flash = 0.8; add({ k: 'o', x: e.x, y: e.y, t: 0, l: 50, R: 520 }); }
        else if (e.type === 'phase') banner = e.name ? { name: e.name, t: 0, i: e.index } : null;
        else if (e.type === 'boss') toast = { s: e.boss.name[lang] || e.boss.name.en, t: 0 };
        else if (e.type === 'section' && e.name) toast = { s: e.name[lang] || e.name.en, t: 0 };
        else if (e.type === 'reward') toast = { s: lang === 'ja' ? '残機 +1  花火 +1' : 'Extra life +1  Bloom +1', t: 0 };
        else if (e.type === 'struck') { flash = 0.35; shake = 10; }
        else if (e.type === 'miss') { burst(e.x, e.y, 60, 6); add({ k: 'o', x: e.x, y: e.y, t: 0, l: 26, R: 210 }); shake = 16; }
        else if (e.type === 'bomb') { shake = 14; flash = 0.5; }
      }
    }
    function burst(px, py, n, v) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = v * (0.3 + Math.random()); add({ k: 'p', x: px, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, l: 40 + Math.random() * 40, c: i % 4, r: Math.random() * 6, home: 0 }); } }

    function draw() {
      t++; x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(backdrop, 0, 0);
      const k = f.k * S; let sx = 0, sy = 0; if (shake > 0.3) { sx = (Math.random() - 0.5) * shake * 0.5; sy = (Math.random() - 0.5) * shake * 0.5; shake *= 0.88; }
      const ox = f.x * S + sx * S, oy = f.y * S + sy * S, base = () => x.setTransform(k, 0, 0, k, ox, oy);
      x.save(); base(); x.beginPath(); x.rect(0, 0, g.W, g.H); x.clip();
      const gy = (g.tick * 0.8) % 960; x.drawImage(ground, 0, gy - 960, g.W, 960); x.drawImage(ground, 0, gy, g.W, 960); if (gy + 0 < g.H - 960) x.drawImage(ground, 0, gy + 960, g.W, 960);
      // 水に映る月
      const mx = g.W / 2, my = 176; x.drawImage(moonImg, mx - 220, my - 220, 440, 440);
      x.save(); x.beginPath(); x.arc(mx, my, 96, 0, TAU); x.clip(); x.fillStyle = '#2a2f6c'; for (let i = 0; i < 15; i++) { const h = -30 + i * i * 0.35 + i * 4.2, w = 26 + 60 * Math.abs(Math.sin(i * 2.1 + t * 0.012)), d = Math.sin(t * 0.02 + i * 1.9) * 60; x.globalAlpha = 0.16 + i * 0.02; x.beginPath(); x.ellipse(mx + d, my + h, w, 1 + i * 0.14, 0, 0, TAU); x.fill(); } x.restore(); x.globalAlpha = 1;
      const boss = g.boss, spell = boss && boss.phase >= 0 && boss.def.phases[boss.phase].name && boss.state !== 'break';
      veil += ((spell ? 0.36 : 0.18) - veil) * 0.05; x.fillStyle = `rgba(24,20,66,${veil})`; x.fillRect(0, 0, g.W, g.H);
      const cy = (g.tick * 1.7) % 1100; x.globalAlpha = 0.8; x.drawImage(clouds, 0, cy - 1100, g.W, 1100); x.drawImage(clouds, 0, cy, g.W, 1100); x.globalAlpha = 1;
      if (spell) mandala(boss);
      if (banner && banner.t < 96) cutin();
      // 敵
      for (const e of g.enemies) { if (e.t < 0) continue; x.save(); x.translate(e.x, e.y); if (sprites[e.w.sprite]) sprites[e.w.sprite](x, t + e.i * 9, 0); if (e.hit) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.35; x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, e.r + 3, 0, TAU); x.fill(); } x.restore(); }
      if (boss && !boss.dead) drawBoss(boss);
      // 自機の弾
      x.globalAlpha = 0.62; for (const s of g.shots) { if (s.k) { x.fillStyle = '#bfe6ff'; x.fillRect(s.x - 1.5, s.y - 8, 3, 20); } else { x.fillStyle = '#fff4cf'; x.fillRect(s.x - 2, s.y - 14, 4, 26); x.fillStyle = '#f6b545'; x.fillRect(s.x - 2, s.y + 10, 4, 12); } } x.globalAlpha = 1;
      if (g.player.bomb) bloom(g.player);
      drawParts(true);
      if (!g.opt.hidePlayer) drawPlayer(g.player);
      drawLasers(); base(); drawBullets(k, ox, oy); base(); drawParts(false);
      if (!g.opt.hidePlayer && !g.over) hitDot(g.player);
      if (flash > 0.02) { x.globalAlpha = flash; x.fillStyle = '#fff3e4'; x.fillRect(0, 0, g.W, g.H); x.globalAlpha = 1; flash *= 0.86; }
      if (view.hud) fieldHud(boss, spell);
      x.restore(); frame(); if (view.hud) hud();
      x.setTransform(S, 0, 0, S, 0, 0); airPetals();
    }
    let veil = 0.18;
    function mandala(b) {                    // 舞の間だけ現れる紋
      x.save(); x.translate(b.x, b.y); x.rotate(t * 0.004); x.globalAlpha = 0.26; x.strokeStyle = '#ffd99a'; x.lineWidth = 1.2;
      for (let r = 0; r < 3; r++) { const R = 86 + r * 34; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.stroke(); }
      for (let i = 0; i < 16; i++) { x.save(); x.rotate(i * TAU / 16 * 1); x.beginPath(); x.moveTo(86, 0); x.bezierCurveTo(108, -22, 136, -18, 154, 0); x.bezierCurveTo(136, 18, 108, 22, 86, 0); x.stroke(); x.restore(); }
      x.rotate(-t * 0.009); for (let i = 0; i < 10; i++) { x.save(); x.rotate(i * TAU / 10); x.translate(104, 0); x.globalAlpha = 0.3; x.drawImage(petalsImg, (i % 4) * 40, 0, 40, 40, -12, -12, 24, 24); x.restore(); } x.restore();
    }
    function cutin() {
      const b = banner, u = b.t / 96, a = Math.min(1, u * 5, (1 - u) * 4), y = 300, e = 1 - Math.pow(1 - Math.min(1, u * 2.2), 3); b.t++;
      x.save(); x.globalAlpha = a * 0.5; x.translate(g.W * (0.78 - 0.12 * u), y - 30); x.scale(2.7, 2.7); if (g.boss && sprites[g.boss.def.sprite]) sprites[g.boss.def.sprite](x, t, 0); x.restore();
      x.save(); x.globalAlpha = a; x.translate(0, y); x.rotate(-0.05); const q = x.createLinearGradient(0, 0, g.W, 0); q.addColorStop(0, 'rgba(190,40,60,.94)'); q.addColorStop(0.7, 'rgba(214,82,86,.8)'); q.addColorStop(1, 'rgba(240,160,120,0)'); x.fillStyle = q;
      x.beginPath(); x.moveTo(-20, -24); x.lineTo(g.W * e + 30, -30); x.lineTo(g.W * e + 10, 22); x.lineTo(-20, 28); x.fill(); x.fillStyle = 'rgba(255,220,150,.9)'; x.fillRect(-20, -29, (g.W + 40) * e, 1.6); x.fillRect(-20, 31, (g.W + 40) * e, 1.6);
      fit(b.name[lang] || b.name.en, 24 - 30 * (1 - e), 9, lang === 'ja' ? 27 : 23, g.W - 48, '#fff8ea'); x.restore();
    }
    function fit(s, px, py, size, max, col, align) { x.font = `600 ${size}px ${FONT}`; const w = x.measureText(s).width; if (w > max) { size *= max / w; x.font = `600 ${size}px ${FONT}`; } x.textAlign = align || 'left'; x.fillStyle = col; x.fillText(s, px, py); }
    function drawBoss(b) {
      x.save(); x.translate(b.x, b.y + Math.sin(t * 0.04) * 4); const gl = x.createRadialGradient(0, 0, 10, 0, 0, 110); gl.addColorStop(0, 'rgba(255,226,190,.34)'); gl.addColorStop(1, 'rgba(255,220,200,0)'); x.fillStyle = gl; x.fillRect(-110, -110, 220, 220);
      x.save(); x.scale(1.28, 1.28); if (sprites[b.def.sprite]) sprites[b.def.sprite](x, t, 0); x.restore(); if (b.hit) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.16; x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, b.r + 6, 0, TAU); x.fill(); } x.restore();
      if (b.state === 'fight' || b.state === 'declare') { const u = Math.max(0, b.hp / b.hpMax) * (b.state === 'declare' ? Math.min(1, b.t / 40) : 1); x.lineCap = 'butt'; x.strokeStyle = 'rgba(30,22,70,.5)'; x.lineWidth = 5; x.beginPath(); x.arc(b.x, b.y, 84, 0, TAU); x.stroke(); x.strokeStyle = u > 0.3 ? '#ffd88a' : '#ff8f78'; x.lineWidth = 3; x.beginPath(); x.arc(b.x, b.y, 84, -Math.PI / 2, -Math.PI / 2 + TAU * u); x.stroke(); }
    }
    function drawPlayer(P) {
      if (g.over && !g.cleared) return; if (P.dying) { x.save(); x.translate(P.x, P.y); x.globalAlpha = 0.6; x.scale(1.3, 1.3); crane(x, t, 0); x.restore(); return; }
      if (P.inv && (t >> 2) & 1 && !P.bomb) return; x.save(); x.translate(P.x, P.y); x.rotate(Math.max(-0.35, Math.min(0.35, P.vx * 0.05))); crane(x, t, P.vx, 1.05); x.restore();
    }
    function hitDot(P) {
      if (P.dying) return; const R = D.PLAYER.hit;
      if (P.focus) { x.save(); x.translate(P.x, P.y); x.rotate(t * 0.03); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1.3; x.setLineDash([7, 6]); x.beginPath(); x.arc(0, 0, D.PLAYER.graze, 0, TAU); x.stroke(); x.setLineDash([]); x.restore(); }
      x.fillStyle = '#fff'; x.beginPath(); x.arc(P.x, P.y, R + (P.focus ? 2.4 : 1.4), 0, TAU); x.fill(); x.fillStyle = '#e0263f'; x.beginPath(); x.arc(P.x, P.y, R, 0, TAU); x.fill();
    }
    function drawBullets(k, ox, oy) {
      const B = g.bullets, q = view.bs, c = CELL * q, kk = k / q, half = c / 2, turns = D.SHAPE_NAMES.map(n => D.SHAPES[n].turns), spin = D.SHAPE_NAMES.map(n => n === 'blossom');
      x.imageSmoothingEnabled = true; const { x: X, y: Y, a: A, shape, color, age } = B;
      for (let i = 0, n = B.n; i < n; i++) {
        const s = shape[i], sc = age[i] < 9 ? kk * (1.54 - age[i] * 0.06) : kk; if (age[i] < 9) x.globalAlpha = 0.12 + age[i] * 0.09;
        if (turns[s]) { const a = spin[s] ? age[i] * 0.03 + i : A[i], cs = Math.cos(a) * sc, sn = Math.sin(a) * sc; x.setTransform(cs, sn, -sn, cs, ox + X[i] * k, oy + Y[i] * k); }
        else x.setTransform(sc, 0, 0, sc, ox + X[i] * k, oy + Y[i] * k);
        x.drawImage(bulletsImg, color[i] * c, s * c, c, c, -half, -half, c, c); if (age[i] < 9) x.globalAlpha = 1;
      }
    }
    function drawLasers() {
      for (const L of g.lasers) {
        const [c0, c1, c2] = C[L.color] || C[4], on = L.t >= L.warn && L.t <= L.warn + L.live; x.save(); x.translate(L.x, L.y); x.rotate(L.a);
        if (!on && L.t < L.warn) { const u = L.t / L.warn; x.globalAlpha = 0.6 + 0.4 * u; x.strokeStyle = c1; x.lineWidth = 2.2; x.setLineDash([10, 8]); x.lineDashOffset = -L.t * 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(L.len, 0); x.stroke(); x.setLineDash([]); x.globalAlpha = 0.1 + 0.16 * u; x.fillStyle = c1; x.fillRect(0, -L.w / 2, L.len, L.w); }
        else { const o = on ? Math.min(1, (L.t - L.warn) / 6) : Math.max(0, 1 - (L.t - L.warn - L.live) / 12), w = L.w * o * (1 + Math.sin(L.t * 0.5) * 0.05); const g2 = x.createLinearGradient(0, -w, 0, w); g2.addColorStop(0, c1 + '00'); g2.addColorStop(0.24, c1 + '99'); g2.addColorStop(0.32, c2); g2.addColorStop(0.38, c1); g2.addColorStop(0.5, '#ffffff'); g2.addColorStop(0.62, c1); g2.addColorStop(0.68, c2); g2.addColorStop(0.76, c1 + '99'); g2.addColorStop(1, c1 + '00'); x.fillStyle = g2; x.fillRect(0, -w, L.len, w * 2); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, w * 0.7, 0, TAU); x.fill(); }
        x.restore();
      }
    }
    function bloom(P) {                      // ボム:夜空いっぱいの菊花火
      const u = 1 - P.bomb / 130, e = 1 - Math.pow(1 - u, 3), a = Math.min(1, (1 - u) * 2.2); x.save(); x.translate(P.bx, P.by); const gl = x.createRadialGradient(0, 0, 10, 0, 0, 560 * e + 20); gl.addColorStop(0, `rgba(255,248,220,${0.75 * a})`); gl.addColorStop(0.4, `rgba(255,186,150,${0.4 * a})`); gl.addColorStop(1, 'rgba(255,150,170,0)'); x.fillStyle = gl; x.fillRect(-700, -700, 1400, 1400);
      for (let r = 0; r < 4; r++) { const n = 14 + r * 6, R = (110 + r * 125) * e; for (let i = 0; i < n; i++) { const th = i * TAU / n + r * 0.2 + u * (r % 2 ? 0.5 : -0.5), px = Math.cos(th) * R, py = Math.sin(th) * R + u * u * 40; x.strokeStyle = ['#ffe2a0', '#ff9fb8', '#fff0f4', '#ffc070'][r]; x.globalAlpha = a * 0.55; x.lineWidth = 2; x.beginPath(); x.moveTo(px * 0.72, py * 0.72); x.lineTo(px, py); x.stroke(); x.globalAlpha = a; const z = (22 + r * 5) * (0.5 + e * 0.6); x.save(); x.translate(px, py); x.rotate(th + u * 3); x.drawImage(petalsImg, ((i + r) % 4) * 40, 0, 40, 40, -z, -z, z * 2, z * 2); x.restore(); } }
      x.restore();
    }
    function drawParts(back) {
      if (back) { let w = 0; for (let i = 0; i < parts.length; i++) { const p = parts[i]; p.t++; if (p.t > p.l) continue; if (p.t > 0 && p.k !== 'o') { if (p.home && p.t > p.home && !g.over) { const dx = g.player.x - p.x, dy = g.player.y - p.y, d = Math.hypot(dx, dy) || 1; p.vx += (dx / d * 13 - p.vx) * 0.16; p.vy += (dy / d * 13 - p.vy) * 0.16; if (d < 16) continue; } else { p.vx *= 0.95; p.vy = p.vy * 0.95 + (p.k === 'p' ? 0.03 : 0); } p.x += p.vx; p.y += p.vy; } parts[w++] = p; } parts.length = w; return; }
      for (const p of parts) {
        if (p.t <= 0) continue; const a = 1 - p.t / p.l;
        if (p.k === 'p') { x.globalAlpha = Math.min(0.9, a * 2) * (p.home ? 0.75 : 1); const r = p.r + p.t * 0.12, z = 7.5, c = Math.cos(r), s = Math.sin(r); x.save(); x.transform(c, s, -s * 0.8, c * 0.8, p.x, p.y); x.drawImage(petalsImg, p.c * 40, 0, 40, 40, -z, -z, z * 2, z * 2); x.restore(); }
        else if (p.k === 's') { x.globalAlpha = a; x.strokeStyle = p.c; x.lineWidth = 1.6; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.4); x.stroke(); }
        else { const e = 1 - a * a; x.globalAlpha = a * 0.8; x.strokeStyle = '#fff0d0'; x.lineWidth = 6 * a + 1; x.beginPath(); x.arc(p.x, p.y, p.R * e, 0, TAU); x.stroke(); }
      } x.globalAlpha = 1;
    }
    function fieldHud(b, spell) {
      x.textBaseline = 'alphabetic';
      if (b && b.phase >= 0 && !b.dead) {
        const ph = b.def.phases, u = Math.max(0, b.hp / b.hpMax), sec = Math.max(0, Math.ceil(b.time / 60));
        x.fillStyle = 'rgba(20,16,56,.55)'; x.fillRect(10, 9, g.W - 58, 6); const q = x.createLinearGradient(10, 0, g.W - 48, 0); q.addColorStop(0, '#f6b443'); q.addColorStop(1, '#ffe7b0'); x.fillStyle = q; x.fillRect(10, 9, (g.W - 58) * u, 6);
        for (let i = 0; i < ph.length - 1 - b.phase; i++) { x.save(); x.translate(18 + i * 15, 25); x.rotate(-Math.PI / 2); x.drawImage(petalsImg, 80, 0, 40, 40, -6, -6, 12, 12); x.restore(); }
        x.textAlign = 'right'; x.font = `700 21px ${FONT}`; x.fillStyle = sec <= 5 ? '#ffb0a0' : '#fff6e2'; x.fillText(String(sec), g.W - 12, 24);
        if (spell && (!banner || banner.t > 70)) { const nm = b.def.phases[b.phase].name[lang] || b.def.phases[b.phase].name.en; x.font = `600 15px ${FONT}`; const nw = Math.min(330, x.measureText(nm).width); x.fillStyle = 'rgba(150,32,52,.82)'; x.fillRect(g.W - 24 - nw, 33, nw + 24, 21); fit(nm, g.W - 12, 49, 15, 330, '#fff6e2', 'right'); }
      }
      if (toast) { const u = toast.t++ / 130; if (u >= 1) toast = null; else { x.save(); x.globalAlpha = Math.min(1, u * 6, (1 - u) * 5); x.shadowColor = 'rgba(20,10,60,.9)'; x.shadowBlur = 8 * S; fit(toast.s, g.W / 2, 252, 23, g.W - 50, '#fff6e0', 'center'); x.fillStyle = '#f6c667'; x.fillRect(g.W / 2 - 70, 266, 140, 1.4); x.restore(); } }
      if (b && !b.dead) { x.fillStyle = '#ffd88a'; x.beginPath(); x.moveTo(b.x, g.H - 9); x.lineTo(b.x - 7, g.H); x.lineTo(b.x + 7, g.H); x.fill(); }   // 敵の位置の目印
    }
    function frame() {
      x.setTransform(S, 0, 0, S, 0, 0); x.strokeStyle = '#f3cf86'; x.lineWidth = 2; x.strokeRect(f.x - 2, f.y - 2, f.w + 4, f.h + 4); if (!portrait) { x.strokeStyle = 'rgba(255,236,190,.5)'; x.lineWidth = 1; x.strokeRect(f.x - 6.5, f.y - 6.5, f.w + 13, f.h + 13); }
    }
    const icon = (px, py, on, kind) => { x.save(); x.translate(px, py); x.globalAlpha = on ? 1 : 0.22; if (kind) blossom(x, 9.5, '#fff', '#fbd0dc', '#ee86a8', -Math.PI / 2); else crane(x, 0, 0, 0.42); x.restore(); };
    function hud() {
      const P = g.player, ja = lang === 'ja'; x.textBaseline = 'alphabetic';
      if (portrait) {
        x.fillStyle = 'rgba(26,22,68,.72)'; x.fillRect(0, 0, W, f.y - 4); fit(g.score.toLocaleString(), 14, 27, 21, W * 0.46, '#fff8e8'); fit((ja ? '最高 ' : 'HI ') + (view.record ? Math.max(view.hi, g.score) : view.hi).toLocaleString() + '   ' + (ja ? 'かすり ' : 'GRAZE ') + g.graze, 14, 45, 11.5, W * 0.5, '#e6d8f6');
        for (let i = 0; i < Math.min(6, P.lives); i++) icon(W - 66 - i * 22, 18, true, 0); for (let i = 0; i < Math.min(6, P.bombs); i++) icon(W - 66 - i * 22, 41, true, 1); return;
      }
      const px = f.x + f.w + 34, w = W - px - 24; if (w < 90) return; let y = H * 0.47;
      x.fillStyle = 'rgba(28,24,72,.62)'; rr(px - 16, y - 34, w + 16, 236, 12); x.fill(); x.strokeStyle = 'rgba(247,214,142,.55)'; x.lineWidth = 1; x.stroke();
      const row = (l, v, s) => { fit(l, px, y, 12.5, w, '#d9cdf2'); fit(v, px + w - 16, y + s * 0.95, s, w - 20, '#fff8e8', 'right'); y += s + 19; };
      row(ja ? '得点' : 'SCORE', g.score.toLocaleString(), 27); row(ja ? '最高' : 'HIGH', (view.record ? Math.max(view.hi, g.score) : view.hi).toLocaleString(), 17); row(ja ? 'かすり' : 'GRAZE', String(g.graze), 17);
      fit(ja ? '残機' : 'LIVES', px, y + 4, 12.5, 60, '#d9cdf2'); for (let i = 0; i < Math.min(7, P.lives); i++) icon(px + 66 + i * 25, y, true, 0); y += 31;
      fit(ja ? '花火' : 'BLOOMS', px, y + 4, 12.5, 60, '#d9cdf2'); for (let i = 0; i < Math.min(7, P.bombs); i++) icon(px + 66 + i * 25, y, true, 1);
      fit(view.label, px, H * 0.47 + 190, 13.5, w - 16, '#ffd98f');
      if (f.x > 230 && view.help) { let hy = H * 0.72; x.fillStyle = 'rgba(28,24,72,.62)'; rr(30, hy - 28, 200, view.help.length * 25 + 22, 12); x.fill(); for (const [a, b] of view.help) { fit(a, 48, hy, 14, 74, '#ffd98f'); fit(b, 126, hy, 13.5, 98, '#fff8e8'); hy += 25; } }
      // 左:縦書きの題
      if (f.x > 170) { const s = g.stage.title.ja, z = Math.min(46, f.x * 0.14); x.save(); x.shadowColor = 'rgba(30,14,60,.75)'; x.shadowBlur = 10 * S; x.textAlign = 'center'; x.fillStyle = '#fff8ea'; x.font = `700 ${z}px ${FONT}`; [...s].forEach((ch, i) => x.fillText(ch, f.x - 58, H * 0.17 + i * z * 1.16)); if (!ja) { x.translate(f.x - 98, H * 0.12); x.rotate(Math.PI / 2); fit(g.stage.title.en, 0, 0, 16, 380, '#ffe9c8'); } x.restore(); }
    }
    function rr(a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
    function airPetals() { for (const p of air) { p.y += 0.0011 * p.v; p.x += 0.0006 * p.v + Math.sin(t * 0.02 + p.p) * 0.0004; if (p.y > 1.03) { p.y = -0.03; } if (p.x > 1.03) p.x = -0.03; const px = p.x * W, py = p.y * H; if (px > f.x - 6 && px < f.x + f.w + 6) continue; const r = t * 0.02 * p.v + p.p, c = Math.cos(r) * p.s * S, s = Math.sin(r) * p.s * S; x.setTransform(c, s, -s * 0.7, c * 0.7, px * S, py * S); x.globalAlpha = 0.85; x.drawImage(petalsImg, (p.p * 10 | 0) % 2 * 40, 0, 40, 40, -12, -12, 24, 24); } x.globalAlpha = 1; }
    return view;
  }
  return { createView, sprites, PAL, blossom, petalPath, FONT };
});
