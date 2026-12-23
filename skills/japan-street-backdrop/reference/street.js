// street.js — 日本の街角(踏切・電柱と電線・小さな駅のホーム・自販機・家並み・田んぼ・山)の 3D 情景を、コードだけで作る部品。
// 画像ファイルは 0 枚。質感は canvas にノイズで描いて作る。three.js(本体 + BufferGeometryUtils)を先に読み込んでおく。
// 使い方:
//   const street = JSB.createStreet(THREE, scene, { seed: 7, stationName: 'ゆうなぎ' });
//   street.update(1 / 60, sky.state);   // 遮断機・警報灯・電車・草のゆれ・夜の灯り。sky.state がなければ { lamp: 0〜1, time: 秒 } を渡す
//   street.ring();                      // 踏切を鳴らして電車を通す
//   street.shots                        // 構図(カメラの位置と向き)の一覧。novel.js が使う。crossing・platform・vending・street・wide・sign(駅名標)
// dt は実際の経過秒(上限 0.05)。seed で変わるのは遠くの家・木・草と、窓や小物の並び。近くの家の位置・大きさ・壁と屋根は固定
(function (root) {
  'use strict';
  const JSB = root.JSB = root.JSB || {};
  const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif';

  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
  const fnoise = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.3 + vnoise(x * 4.3 + 9.1, y * 4.3 + 7.7) * 0.15;
  // くり返しても継ぎ目の出ないノイズ(size×size)
  function fbm(size, f0, oct, R) { const out = new Float32Array(size * size); let amp = 1, tot = 0, f = f0;
    for (let o = 0; o < oct && f <= size; o++) { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = R(); const s = f / size;
      for (let y = 0; y < size; y++) { const fy = y * s, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % f) * f, yb = ((y0 + 1) % f) * f;
        for (let x = 0; x < size; x++) { const fx = x * s, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % f, xb = (x0 + 1) % f;
          const a = g[ya + xa], b = g[ya + xb], c = g[yb + xa], d = g[yb + xb]; out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy); } }
      tot += amp; amp *= 0.5; f *= 2; }
    for (let i = 0; i < out.length; i++) out[i] /= tot; return out; }

  JSB.createStreet = function (THREE, scene, opt) {
    opt = Object.assign({ seed: 7, stationName: 'ゆうなぎ', stationRoman: 'Yunagi', prevName: 'こもれび', nextName: 'しおかぜ', shopName: 'ひなた商店', grass: 1, detail: 1 }, opt || {});
    const R = rng(opt.seed), rr = (a, b) => a + (b - a) * R(), pick = a => a[Math.floor(R() * a.length)];
    const M4 = THREE.Matrix4, V3 = THREE.Vector3, C = THREE.Color;
    const root = new THREE.Group(); root.name = 'japan-street'; scene.add(root);
    const RAIL_Y = 0.335, BAL_Y = 0.16, PH = 1.12, PI = Math.PI;

    // ---------- 質感(canvas に描く) ----------
    const px = [0, 0, 0];
    function mkTex(size, pix, after, srgb) { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
      if (pix) { const im = g.createImageData(size, size), d = im.data; for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) { pix(x, y, y * size + x); d[i] = px[0]; d[i + 1] = px[1]; d[i + 2] = px[2]; d[i + 3] = 255; } g.putImageData(im, 0, 0); }
      if (after) after(g, size); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
    function drawTex(w, h, fn, srgb) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
    const S = 512, nA = fbm(S, 4, 6, R), nB = fbm(S, 8, 5, R), nC = fbm(S, 64, 3, R), nD = fbm(S, 2, 4, R);
    const sp = () => R() - 0.5;
    const set = (r, g, b, k) => { px[0] = r * k; px[1] = g * k; px[2] = b * k; };
    const tAsph = mkTex(S, (x, y, i) => { const k = 0.82 + nA[i] * 0.3 + sp() * 0.2 + (nC[i] - 0.5) * 0.25; set(64, 63, 68, k); }, (g) => {
      g.strokeStyle = 'rgba(20,20,22,0.55)'; g.lineWidth = 1.2; for (let k = 0; k < 5; k++) { let x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 14; j++) { x += sp() * 46; y += sp() * 46; g.lineTo(x, y); } g.stroke(); }
      g.fillStyle = 'rgba(30,30,34,0.3)'; g.fillRect(60, 300, 150, 90); g.strokeStyle = 'rgba(16,16,18,0.6)'; g.lineWidth = 2; g.strokeRect(60, 300, 150, 90); g.fillStyle = 'rgba(96,94,96,0.22)'; g.fillRect(330, 80, 110, 160); g.strokeRect(330, 80, 110, 160);
      for (let k = 0; k < 1500; k++) { g.fillStyle = R() < 0.5 ? 'rgba(150,148,146,0.5)' : 'rgba(24,24,26,0.5)'; g.fillRect(R() * S, R() * S, 1.5, 1.5); } g.strokeStyle = 'rgba(12,12,14,0.5)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 200); g.bezierCurveTo(150, 190, 300, 230, S, 200); g.stroke(); });
    const tAsphB = mkTex(S, (x, y, i) => { const k = 0.5 + sp() * 0.7 + (nC[i] - 0.5) * 0.8; set(128, 128, 128, k + 0.5); }, null, false);
    const tConc = mkTex(S, (x, y, i) => { const k = 0.86 + nA[i] * 0.24 + sp() * 0.06 + (nC[i] - 0.5) * 0.08; set(158, 153, 144, k); }, (g) => {
      for (let k = 0; k < 26; k++) { const x = R() * S, w = 2 + R() * 9, hgt = 60 + R() * 300; const gr = g.createLinearGradient(0, 0, 0, hgt); gr.addColorStop(0, 'rgba(40,36,30,0.22)'); gr.addColorStop(1, 'rgba(40,36,30,0)'); g.fillStyle = gr; g.fillRect(x, 0, w, hgt); } });
    const tBlock = mkTex(S, (x, y, i) => { const k = 0.84 + nA[i] * 0.26 + sp() * 0.1; set(150, 147, 140, k); }, (g) => {
      const bw = S / 4, bh = S / 8; for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) { const x = c * bw - (r % 2) * bw / 2, y = r * bh; g.fillStyle = `rgba(${R() < 0.5 ? '20,20,20' : '255,255,255'},${R() * 0.07})`; g.fillRect(x, y, bw, bh);
        g.strokeStyle = 'rgba(55,52,48,0.8)'; g.lineWidth = 3; g.strokeRect(x, y, bw, bh); g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1; g.strokeRect(x + 3, y + 3, bw - 6, bh - 6); }
      for (let k = 0; k < 14; k++) { const x = R() * S, hgt = 80 + R() * 260; const gr = g.createLinearGradient(0, 0, 0, hgt); gr.addColorStop(0, 'rgba(30,34,26,0.3)'); gr.addColorStop(1, 'rgba(30,34,26,0)'); g.fillStyle = gr; g.fillRect(x, 0, 4 + R() * 12, hgt); } });
    const stone = (() => { const G = 72, cs = S / G, pts = []; for (let i = 0; i < G * G; i++) pts.push([(i % G + 0.15 + R() * 0.7) * cs, ((i / G | 0) + 0.15 + R() * 0.7) * cs, R(), R()]); const f = new Float32Array(S * S), id = new Float32Array(S * S), tn = new Float32Array(S * S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const gx = x / cs | 0, gy = y / cs | 0; let d1 = 1e9, d2 = 1e9, best = null; for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const cx = (gx + ox + G) % G, cy = (gy + oy + G) % G, q = pts[cy * G + cx]; let dx = Math.abs(x - q[0]), dy = Math.abs(y - q[1]); if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy; const d = Math.pow(Math.pow(dx, 1.4) + Math.pow(dy, 1.4), 1.43); if (d < d1) { d2 = d1; d1 = d; best = q; } else if (d < d2) d2 = d; }
        const e = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / (cs * 0.5)); f[y * S + x] = e; id[y * S + x] = best[2]; tn[y * S + x] = best[3]; } return { f, id, tn }; })();
    const tBallast = mkTex(S, (x, y, i) => { const e = stone.f[i], k = (0.62 + Math.min(1, e * 3.0) * 0.2 + stone.id[i] * 0.22 + sp() * 0.16) * (0.8 + nA[i] * 0.4), ru = stone.tn[i] * 0.6 + nB[i] * 0.6; set(140 + ru * 26, 128 + ru * 4, 116 - ru * 14, k); });
    const tBallastB = mkTex(S, (x, y, i) => { set(255, 255, 255, Math.min(1, stone.f[i] * 1.6) * (0.6 + stone.id[i] * 0.4)); }, null, false);
    const tGrass = mkTex(S, (x, y, i) => { const a = nA[i], b = nB[i], k = 0.75 + nC[i] * 0.5 + sp() * 0.16; let r = 92, g = 108, bl = 52; const dry = Math.max(0, Math.min(1, (b - 0.42) * 5)), dirt = Math.max(0, Math.min(1, (a - 0.6) * 6));
      r += (150 - r) * dry * 0.6; g += (138 - g) * dry * 0.6; bl += (78 - bl) * dry * 0.6; r += (112 - r) * dirt * 0.7; g += (94 - g) * dirt * 0.7; bl += (70 - bl) * dirt * 0.7; set(r, g, bl, k); }, (g) => { g.lineWidth = 1.3; for (let k = 0; k < 9000; k++) { const x = R() * S, y = R() * S, a = sp() * 1.2, l = 4 + R() * 9, v = R(); g.strokeStyle = v < 0.5 ? `rgba(${60 + R() * 40 | 0},${100 + R() * 50 | 0},${36 + R() * 20 | 0},0.55)` : v < 0.8 ? 'rgba(150,150,80,0.4)' : 'rgba(34,54,24,0.5)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); } });
    const tField = mkTex(S, (x, y, i) => { const row = Math.sin(x / S * PI * 2 * 16), k = 0.62 + (row * 0.5 + 0.5) * 0.45 + sp() * 0.2 + nA[i] * 0.2; set(176, 146, 70, k); });
    const tTin = mkTex(S, (x, y, i) => { const c = Math.sin(x / S * PI * 2 * 12), k = 0.76 + c * 0.13 + sp() * 0.05; const ru = Math.max(0, nD[(y * 0.25 | 0) * S + x] * 1.6 - 0.75) * (0.4 + nA[i]); let r = 205, g = 208, b = 212; r += (126 - r) * ru; g += (72 - g) * ru; b += (44 - b) * ru; set(r, g, b, k); }, (g) => {
      });
    const tTinB = mkTex(S, (x) => { set(255, 255, 255, 0.5 + 0.5 * Math.sin(x / S * PI * 2 * 12)); }, null, false);
    const tWood = mkTex(S, (x, y, i) => { const pl = Math.floor(x / (S / 8)), pv = h2(pl, 3.3), gr = Math.sin((y + nA[i] * 40) * 0.35 + pv * 40) * 0.5 + 0.5, k = 0.74 + pv * 0.26 + gr * 0.07 + sp() * 0.06; set(138, 104, 72, k); }, (g) => {
      g.fillStyle = 'rgba(18,12,8,0.75)'; for (let k = 0; k < 8; k++) g.fillRect(k * S / 8 - 1.5, 0, 3, S); });
    const tKawara = mkTex(S, (x, y, i) => { const cw = S / 6, rh = S / 6, cx = (x % cw) / cw, ry = (y % rh) / rh, id = h2(Math.floor(x / cw), Math.floor(y / rh));
      const k = 0.62 + Math.sin(cx * PI) * 0.3 + ry * 0.22 + (ry > 0.9 ? 0.2 : 0) - (ry < 0.08 ? 0.3 : 0) + id * 0.12 + sp() * 0.05 + nA[i] * 0.12; set(70, 74, 84, k); });
    const tKawaraB = mkTex(S, (x, y) => { const cw = S / 6, rh = S / 6, cx = (x % cw) / cw, ry = (y % rh) / rh; set(255, 255, 255, Math.sin(cx * PI) * 0.6 + ry * 0.4); }, null, false);
    const tPlaster = mkTex(S, (x, y, i) => { const k = 0.9 + nA[i] * 0.16 + sp() * 0.035 + (nC[i] - 0.5) * 0.04; set(240, 234, 222, k); }, (g) => {
      for (let k = 0; k < 16; k++) { const x = R() * S, hgt = 50 + R() * 240; const gr = g.createLinearGradient(0, 0, 0, hgt); gr.addColorStop(0, 'rgba(70,62,50,0.16)'); gr.addColorStop(1, 'rgba(70,62,50,0)'); g.fillStyle = gr; g.fillRect(x, 0, 5 + R() * 18, hgt); }
      const gb = g.createLinearGradient(0, S * 0.82, 0, S); gb.addColorStop(0, 'rgba(60,56,44,0)'); gb.addColorStop(1, 'rgba(60,56,44,0.2)'); g.fillStyle = gb; g.fillRect(0, S * 0.82, S, S * 0.18); });
    const tSiding = mkTex(S, (x, y, i) => { const ry = (y % (S / 8)) / (S / 8), k = 0.78 + ry * 0.2 - (ry < 0.07 ? 0.25 : 0) + nA[i] * 0.12 + sp() * 0.04; set(232, 228, 220, k); });
    const tSeam = mkTex(S, (x, y, i) => { const cx = (x % (S / 4)) / (S / 4), k = 0.8 + (cx < 0.06 ? 0.25 : cx < 0.12 ? -0.2 : 0) + nA[i] * 0.18 + sp() * 0.04; set(200, 204, 210, k); });
    const tStripe = drawTex(64, 256, (g, w, h) => { for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#15140f' : '#f2c21a'; g.fillRect(0, k * h / 8, w, h / 8 + 1); } }); tStripe.wrapS = tStripe.wrapT = THREE.RepeatWrapping;
    const tLeaf = drawTex(256, 256, (g, w) => { g.clearRect(0, 0, w, w); for (let tw = 0; tw < 9; tw++) { const a0 = tw / 9 * PI * 2 + R(), L = 70 + R() * 50; for (let k = 2; k < 15; k++) { const t = k / 15, bx = 128 + Math.cos(a0 + t * 0.4) * L * t, by = 128 + Math.sin(a0 + t * 0.4) * L * t; for (const sd of [-1, 1]) { g.save(); g.translate(bx, by); g.rotate(a0 + sd * (0.9 + R() * 0.5)); const v = 150 + R() * 105 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(11, 0, 11 + R() * 5, 4.5 + R() * 2.5, 0, 0, PI * 2); g.fill(); g.restore(); } } } });
    function drawWin(g, em) {   // 窓の 4 種(カーテン・障子・半開き・玄関の格子)。em は夜に光る側の絵
      const cs = 256; const cell = (cx, cy, fn) => { g.save(); g.translate(cx * cs, cy * cs); g.beginPath(); g.rect(0, 0, cs, cs); g.clip(); fn(); g.restore(); };
      const frame = em ? '#1c1408' : '#3a3d44', mull = (n, m) => { g.fillStyle = frame; for (let k = 1; k < n; k++) g.fillRect(k * cs / n - 4, 0, 8, cs); for (let k = 1; k < m; k++) g.fillRect(0, k * cs / m - 3, cs, 6); g.lineWidth = 14; g.strokeStyle = frame; g.strokeRect(0, 0, cs, cs); };
      cell(0, 0, () => { g.fillStyle = em ? '#ffd9a0' : '#a9a698'; g.fillRect(0, 0, cs, cs); for (let x = 0; x < cs; x += 9) { g.fillStyle = em ? `rgba(120,70,10,${0.1 + R() * 0.25})` : `rgba(60,60,70,${0.05 + R() * 0.2})`; g.fillRect(x, 0, 4, cs); } mull(2, 1); });
      cell(1, 0, () => { g.fillStyle = em ? '#ffe9bc' : '#b4b0a2'; g.fillRect(0, 0, cs, cs); g.fillStyle = em ? 'rgba(90,60,20,0.8)' : 'rgba(90,78,60,0.9)'; for (let k = 1; k < 6; k++) g.fillRect(k * cs / 6 - 2, 0, 3, cs); for (let k = 1; k < 5; k++) g.fillRect(0, k * cs / 5 - 2, cs, 3); mull(2, 1); });
      cell(0, 1, () => { g.fillStyle = em ? '#ffe2ae' : '#232a36'; g.fillRect(0, 0, cs, cs); if (em) { g.fillStyle = 'rgba(70,40,14,0.55)'; g.fillRect(30, 150, 70, 106); g.fillRect(118, 96, 30, 160); g.fillStyle = 'rgba(255,255,230,0.9)'; g.fillRect(60, 30, 44, 10); } else { const gr = g.createLinearGradient(0, 0, cs, cs); gr.addColorStop(0, 'rgba(150,180,220,0.35)'); gr.addColorStop(0.5, 'rgba(150,180,220,0.02)'); g.fillStyle = gr; g.fillRect(0, 0, cs, cs); }
        g.fillStyle = em ? '#e8b878' : '#a8a292'; g.fillRect(150, 0, 106, cs); for (let x = 150; x < cs; x += 10) { g.fillStyle = em ? 'rgba(110,60,10,0.3)' : 'rgba(60,60,70,0.22)'; g.fillRect(x, 0, 4, cs); } mull(2, 1); });
      cell(1, 1, () => { g.fillStyle = em ? '#ffdca8' : '#c9c8bc'; g.fillRect(0, 0, cs, cs); g.fillStyle = em ? 'rgba(60,34,10,0.9)' : 'rgba(58,46,36,0.95)'; for (let k = 0; k <= 14; k++) g.fillRect(k * cs / 14 - 3, 0, 6, cs); for (let k = 0; k <= 3; k++) g.fillRect(0, k * cs / 3 - 5, cs, 10); g.fillRect(cs / 2 - 8, 0, 16, cs); });
    }
    const tWin = drawTex(512, 512, g => drawWin(g, false)), tWinE = drawTex(512, 512, g => drawWin(g, true));

    const mats = [];
    function M(o, uvm, cast) { const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.9, metalness: 0 }, o)); m.userData.uvm = uvm || 1; if (cast === false) m.userData.cast = false; mats.push(m); return m; }
    const mGround = M({ map: tGrass, roughness: 1 }, 7, false), mField = M({ map: tField, roughness: 1 }, 5.12, false);
    const mAsph = M({ map: tAsph, bumpMap: tAsphB, bumpScale: 0.3, roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, 5, false);
    const mPaint = M({ color: '#e9e6dc', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, 1, false);
    const mPaintY = M({ color: '#e0b02a', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, 1, false);
    const mConc = M({ map: tConc, roughness: 0.92 }, 3), mBlock = M({ map: tBlock, roughness: 0.95 }, [1.6, 1.6]);
    const mBallast = M({ map: tBallast, bumpMap: tBallastB, bumpScale: 2.0, roughness: 1 }, 2.9, false);
    const mTin = M({ map: tTin, roughness: 0.72, metalness: 0.12 }, 0.9), mSeam = M({ map: tSeam, roughness: 0.66, metalness: 0.15 }, 1.6);
    const mWood = M({ map: tWood, roughness: 0.88 }, 1.3), mKawara = M({ map: tKawara, bumpMap: tKawaraB, bumpScale: 2.2, roughness: 0.62, metalness: 0.06 }, 1.5);
    const mGuard = M({ map: tConc, color: '#e4e4e0', roughness: 0.9, metalness: 0.0 }, 2.2);
    const mPlaster = M({ map: tPlaster, roughness: 0.95 }, 3.4), mSiding = M({ map: tSiding, roughness: 0.8 }, 1.6);
    const mSteel = M({ color: '#8d9197', roughness: 0.45, metalness: 0.7 }), mDark = M({ color: '#25262b', roughness: 0.6, metalness: 0.3 }), mRust = M({ color: '#6a4a38', roughness: 0.85, metalness: 0.3 });
    const mRail = M({ color: '#a39c94', roughness: 0.62, metalness: 0.3 }), mWhite = M({ color: '#cfcdc6', roughness: 0.75, metalness: 0.0 }), mPlastic = M({ color: '#ffffff', roughness: 0.4 });
    const mStripe = M({ map: tStripe, roughness: 0.6 }, [0.5, 1.6]), mWire = M({ color: '#17181c', roughness: 0.6, metalness: 0.2, vertexColors: false }, 1, false);
    const mFoliage = M({ color: '#ffffff', roughness: 0.95 }), mWater = M({ color: '#26343a', roughness: 0.3, metalness: 0.1 }, 1, false), mMirror = M({ color: '#dfe6ee', roughness: 0.05, metalness: 1 });
    const mGlassDark = M({ map: tWin, color: '#8a94a4', roughness: 0.4, metalness: 0.1 }, 1, false);
    const glassCols = ['#ffa850', '#ffc070', '#ff9038', '#b8d0ff'];
    const mGlassLit = glassCols.map(c => M({ map: tWin, emissiveMap: tWinE, emissive: c, emissiveIntensity: 0, roughness: 0.42, metalness: 0.1 }, 1, false));
    const mLampWarm = M({ color: '#fff0d8', emissive: '#ffd49a', emissiveIntensity: 0, roughness: 0.4, vertexColors: false }, 1, false);
    const mLampCool = M({ color: '#f4f8ff', emissive: '#e6f0ff', emissiveIntensity: 0, roughness: 0.4, vertexColors: false }, 1, false);
    const mTube = M({ color: '#f6fff4', emissive: '#e8ffe6', emissiveIntensity: 0, roughness: 0.4, vertexColors: false }, 1, false);

    // ---------- 組み立ての道具(同じ質感のものを 1 つの形にまとめ、描く回数を減らす) ----------
    const bins = new Map(), I4 = new M4(), tmpC = new C(), stack = [new M4()];
    let cur = stack[0];
    const xf = (x, y, z, rx, ry, rz) => new M4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), new V3(1, 1, 1));
    function push(x, y, z, ry) { cur = new M4().multiplyMatrices(cur, xf(x, y, z, 0, ry || 0, 0)); stack.push(cur); }
    function pop() { stack.pop(); cur = stack[stack.length - 1]; }
    function add(mat, geo, m, col) {
      const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(new M4().multiplyMatrices(cur, m || I4));
      const n = g.attributes.position.count, out = new THREE.BufferGeometry();
      out.setAttribute('position', g.attributes.position); out.setAttribute('normal', g.attributes.normal); out.setAttribute('uv', g.attributes.uv || new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      let ca = g.attributes.color; if (!ca) { ca = new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3); }
      if (col) { tmpC.set(col); const a = ca.array; for (let i = 0; i < a.length; i += 3) { a[i] *= tmpC.r; a[i + 1] *= tmpC.g; a[i + 2] *= tmpC.b; } }
      out.setAttribute('color', ca); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(out);
    }
    const uvm = (mat, k) => { const u = mat.userData.uvm; return Array.isArray(u) ? u[k] : u; };
    function box(mat, w, h, d, x, y0, z, o) { o = o || {}; const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dm = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], sx = uvm(mat, 0), sy = uvm(mat, 1);
      const ox = o.uo === undefined ? h2(x * 3.1 + z, y0 + w) : o.uo, oy = o.uo === undefined ? h2(z * 1.7, x + d) : 0;
      for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dm[f][0] / sx + ox, uv.getY(k) * dm[f][1] / sy + oy); }
      add(mat, g, xf(x, y0 + h / 2, z, o.rx, o.ry, o.rz), o.col); }
    function cyl(mat, rt, rb, h, x, y0, z, o) { o = o || {}; const g = new THREE.CylinderGeometry(rt, rb, h, o.seg || 10, 1, !!o.open), uv = g.attributes.uv, sx = uvm(mat, 0), sy = uvm(mat, 1);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * PI * Math.max(rt, rb) / sx, uv.getY(i) * h / sy); add(mat, g, xf(x, y0 + h / 2, z, o.rx, o.ry, o.rz), o.col); }
    const Yax = new V3(0, 1, 0);
    function beam(mat, r, a, b, o) { o = o || {}; const A = new V3(a[0], a[1], a[2]), B = new V3(b[0], b[1], b[2]), d = B.clone().sub(A), L = d.length(); const g = new THREE.CylinderGeometry(r, o.r2 || r, L, o.seg || 6, 1);
      const m = new M4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Yax, d.normalize()), new V3(1, 1, 1)); add(mat, g, m, o.col); }
    function plane(mat, w, h, x, y, z, o) { o = o || {}; const g = new THREE.PlaneGeometry(w, h); if (o.uv) { const uv = g.attributes.uv, r = o.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1])); } add(mat, g, xf(x, y, z, o.rx, o.ry, o.rz), o.col); }
    // 地面・道のような面(x,z の格子。高さは yfn、色のむらは頂点の色で付ける)
    function surf(mat, x0, x1, nx, z0, z1, nz, yfn, o) { o = o || {}; const pos = [], uvs = [], cols = [], idx = [], sx = uvm(mat, 0), sy = uvm(mat, 1), cv = o.cv === undefined ? 0.14 : o.cv, cf = o.cf || 0.09;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz; pos.push(x, yfn ? yfn(x, z) : (o.y || 0), z); uvs.push(x / sx, z / sy);
        const k = 1 + (fnoise(x * cf + 3.3, z * cf + 8.1) - 0.5) * 2 * cv; if (o.tint) { const t = o.tint(x, z); cols.push(t[0] * k, t[1] * k, t[2] * k); } else cols.push(k, k, k); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals(); add(mat, g, null, o.col); }
    const blocks = [];   // 草を生やさない場所 [x0,x1,z0,z1]
    const free = (x, z) => { for (const b of blocks) if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) return false; return true; };
    const wires = [], dyn = {}, lampSpots = [];
    function wire(a, b, sag, r) { wires.push([a, b, sag, r || 0.012]); }
    function wirePts(a, b, sag, n) { const pts = [], k = 1.3, ck = Math.cosh(k) - 1; for (let i = 0; i <= n; i++) { const t = i / n, s = (Math.cosh(k * (2 * t - 1)) - 1) / ck; pts.push(new V3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * (1 - s), a[2] + (b[2] - a[2]) * t)); } return pts; }

    // ---------- 地面・道・線路 ----------
    const FX0 = 10.6, FX1 = 58, FZ0 = -58, FZ1 = -13.5;   // 田んぼ
    surf(mGround, -800, 800, 110, -900, 700, 110, null, { y: 0, cv: 0.22, cf: 0.012, tint: (x, z) => { const a = fnoise(x * 0.006 + 1.7, z * 0.006 + 4.2); return a > 0.56 ? [1.12, 1.02, 0.72] : a < 0.4 ? [0.82, 0.95, 0.78] : [1, 1, 1]; } });
    surf(mGround, -70, 80, 75, -140, 50, 95, null, { y: 0.012, cv: 0.2, cf: 0.11 });
    surf(mField, FX0, FX1, 12, FZ0, FZ1, 12, null, { y: 0.05, cv: 0.12 }); blocks.push([FX0 - 0.3, FX1 + 0.3, FZ0 - 0.3, FZ1 + 0.3]);
    surf(mField, 12, 96, 10, -150, -64, 10, null, { y: 0.04, cv: 0.2, cf: 0.05, col: '#d8cfa0' }); surf(mField, 100, 170, 8, -190, -30, 10, null, { y: 0.04, cv: 0.2, cf: 0.05, col: '#b9c890' }); surf(mField, -110, -52, 8, -260, -160, 8, null, { y: 0.04, cv: 0.2, cf: 0.05, col: '#c8c890' });
    // 線路ぞいの道(A)と、踏切をわたる道(B)
    const ROAD_Y = 0.045, deckY = RAIL_Y - 0.012;
    const roadBy = x => { const ax = Math.abs(x); return ax < 2.3 ? deckY : ax < 5.2 ? deckY + (ROAD_Y - deckY) * ((ax - 2.3) / 2.9) ** 1 : ROAD_Y; };
    surf(mAsph, 4.0, 8.2, 4, -420, 300, 360, null, { y: ROAD_Y, cv: 0.26, cf: 0.35 }); blocks.push([3.8, 8.4, -420, 300]);
    surf(mAsph, -260, 260, 360, -2.6, 2.6, 2, (x) => roadBy(x) + (Math.abs(x) < 2.3 ? 0.004 : 0.002), { cv: 0.1 }); blocks.push([-260, 260, -2.9, 2.9]);
    for (const x of [4.18, 8.02]) for (const seg of [[-420, -2.6], [2.6, 300]]) surf(mPaint, x - 0.07, x + 0.07, 1, seg[0], seg[1], 60, null, { y: ROAD_Y + 0.004, cv: 0.25, cf: 0.9 });
    for (const z of [-2.42, 2.42]) { surf(mPaint, -260, -5.2, 80, z - 0.07, z + 0.07, 1, null, { y: ROAD_Y + 0.006, cv: 0.25, cf: 0.9 }); surf(mPaint, 8.2, 260, 80, z - 0.07, z + 0.07, 1, null, { y: ROAD_Y + 0.006, cv: 0.25, cf: 0.9 });
      surf(mPaintY, -5.2, 4.0, 24, z - 0.08, z + 0.08, 1, x => roadBy(x) + 0.008, { cv: 0.2, cf: 0.9 }); }
    surf(mPaint, 3.3, 3.75, 1, -2.3, 2.3, 4, x => roadBy(x) + 0.008, { cv: 0.2, cf: 0.9 }); surf(mPaint, -3.75, -3.3, 1, -2.3, 2.3, 4, x => roadBy(x) + 0.008, { cv: 0.2, cf: 0.9 });   // 停止線
    for (const pch of [[4.6, 6.3, -16, -11], [6.0, 7.9, -33, -24], [4.3, 5.5, -47, -38], [5.2, 7.2, 14, 21], [-22, -14, -1.9, 0.2], [14, 23, -0.4, 2.0], [4.4, 7.8, -70, -62]]) surf(mAsph, pch[0], pch[1], 2, pch[2], pch[3], 3, null, { y: ROAD_Y + 0.006, cv: 0.1, col: R() < 0.5 ? '#a0a0a6' : '#d2d2d6', });
    for (const wx of [5.05, 7.15]) surf(mAsph, wx - 0.28, wx + 0.28, 1, -200, 120, 80, null, { y: ROAD_Y + 0.003, cv: 0.3, cf: 0.3, col: '#c2c2c6' });
    // 道床(砂利)・まくら木・レール
    surf(mBallast, -1.6, 1.6, 2, -700, 520, 300, null, { y: BAL_Y, cv: 0.14, cf: 0.2 });
    surf(mBallast, -2.5, -1.6, 1, -700, 520, 300, x => BAL_Y * (x + 2.5) / 0.9, { cv: 0.14, cf: 0.2 }); surf(mBallast, 1.6, 2.5, 1, -700, 520, 300, x => BAL_Y * (2.5 - x) / 0.9, { cv: 0.14, cf: 0.2 });
    blocks.push([-2.35, 2.35, -700, 520]);
    for (const sx of [-0.5335, 0.5335]) { box(mRail, 0.066, 0.05, 1220, sx, RAIL_Y - 0.05, -90); box(mRust, 0.022, 0.1, 1220, sx, RAIL_Y - 0.15, -90); box(mRust, 0.13, 0.025, 1220, sx, RAIL_Y - 0.165, -90); }
    {
      const g = new THREE.BoxGeometry(2.0, 0.16, 0.24), n = 1500, im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: tConc, color: '#cfc8bc', roughness: 0.95 }), n), m = new M4(), cc = new C();
      for (let i = 0; i < n; i++) { const z = 300 - i * 0.62; m.makeRotationY(sp() * 0.012); m.setPosition(sp() * 0.03, BAL_Y - 0.035, z); im.setMatrixAt(i, m); const k = 0.7 + R() * 0.4; im.setColorAt(i, cc.setRGB(k, k * 0.97, k * 0.92));
        if (z < 40 && z > -120) for (const sx of [-0.5335, 0.5335]) { box(mRust, 0.2, 0.03, 0.13, sx, BAL_Y + 0.044, z, { col: '#8a6a58' }); for (const s2 of [-0.075, 0.075]) cyl(mDark, 0.016, 0.016, 0.03, sx + s2, BAL_Y + 0.072, z, { seg: 5, col: '#5a4a40' }); } } im.receiveShadow = true; im.castShadow = false; root.add(im);
    }
    { // 手前の砂利は石の粒を並べる(カメラの近くだけ)
      const g = new THREE.IcosahedronGeometry(1, 0), list = [], cols = [], q = new THREE.Quaternion(), e = new THREE.Euler();
      const put = (x, z, sc) => { const ax = Math.abs(x), y = ax < 1.6 ? BAL_Y : BAL_Y * (2.5 - ax) / 0.9; e.set(R() * 6, R() * 6, R() * 6); q.setFromEuler(e); list.push(new M4().compose(new V3(x, y + sc * 0.25, z), q, new V3(sc * rr(0.7, 1.3), sc * rr(0.45, 0.8), sc * rr(0.7, 1.3)))); const k = 0.3 + R() * 0.4, ru = R(); cols.push(k * (0.62 + ru * 0.14), k * (0.55 + ru * 0.02), k * (0.48 - ru * 0.08)); };
      for (let i = 0; i < 42000 * opt.detail; i++) { const x = rr(-2.45, 2.45), z = 2.7 + Math.pow(R(), 1.6) * 16; if (Math.abs(Math.abs(x) - 0.5335) < 0.05) continue; put(x, z, rr(0.016, 0.036)); }
      for (let i = 0; i < 16000 * opt.detail; i++) { const x = rr(-1.7, 2.45), z = rr(-48, -30); if (Math.abs(Math.abs(x) - 0.5335) < 0.05) continue; put(x, z, rr(0.025, 0.05)); }
      const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), list.length), c = new C(); list.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, c.setRGB(cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2])); }); im.receiveShadow = true; root.add(im); }
    // 踏切の板(レールのあいだと外側)
    box(mAsph, 0.9, 0.2, 5.2, 0, deckY - 0.2, 0, { col: '#6a6a70' }); for (const s of [-1, 1]) box(mAsph, 1.66, 0.2, 5.2, s * 1.47, deckY - 0.2, 0, { col: '#77777c' });
    // 用水路(道 A の右)
    box(mConc, 0.14, 0.2, 380, 8.42, 0, -150); box(mConc, 0.14, 0.2, 380, 9.1, 0, -150); surf(mWater, 8.49, 9.03, 1, -340, -4, 8, null, { y: 0.06, cv: 0 }); blocks.push([8.3, 9.2, -340, 40]);
    // ガードレール(道 A と線路のあいだ)
    for (const seg of [[-90, -5.5], [6, 60]]) { for (let z = seg[0]; z <= seg[1]; z += 2) { cyl(mGuard, 0.055, 0.055, 0.8, 3.8, 0, z, { seg: 10 }); cyl(mGuard, 0.062, 0.062, 0.02, 3.8, 0.8, z, { seg: 10 }); box(mSteel, 0.03, 0.05, 0.05, 3.9, 0.55, z); } const L = seg[1] - seg[0], zc = (seg[0] + seg[1]) / 2; box(mGuard, 0.025, 0.1, L, 3.86, 0.42, zc); box(mGuard, 0.06, 0.07, L, 3.89, 0.5, zc); box(mGuard, 0.025, 0.06, L, 3.86, 0.565, zc); box(mGuard, 0.06, 0.07, L, 3.89, 0.62, zc); box(mGuard, 0.025, 0.06, L, 3.86, 0.685, zc); }

    // ---------- 架線柱と架線 ----------
    let prevC = null;
    for (let z = 440; z >= -650; z -= 45) {
      const px0 = 2.85, zz = z - 10;
      cyl(mConc, 0.13, 0.17, 8.3, px0, 0, zz, { seg: 12, col: '#b9b4aa' });
      beam(mSteel, 0.04, [px0, 6.95, zz], [0, 6.62, zz]); beam(mSteel, 0.035, [px0, 5.35, zz], [0.25, 5.4, zz]); beam(mSteel, 0.03, [px0, 5.4, zz], [0.5, 6.66, zz]);
      for (const y of [6.95, 5.35]) for (let k = 0; k < 4; k++) cyl(mPlastic, 0.075, 0.075, 0.035, px0 - 0.32 - k * 0.07, y - 0.02 - (y > 6 ? k * 0.008 : 0), zz, { seg: 8, rz: PI / 2, col: '#a8744a' });
      box(mSteel, 1.3, 0.07, 0.07, px0, 7.85, zz); for (const s of [-0.55, 0.55]) cyl(mPlastic, 0.05, 0.06, 0.16, px0 + s, 7.92, zz, { seg: 6, col: '#e9e4d8' });
      box(mDark, 0.3, 0.2, 0.04, px0, 1.6, zz + 0.16, { col: '#e8e8e0' });
      const c = { m: [0, 6.58, zz], c: [0.14 * (Math.round(z / 45) % 2 ? 1 : -1), 5.18, zz], f1: [px0 - 0.55, 8.1, zz], f2: [px0 + 0.55, 8.1, zz], g: [px0, 8.32, zz] };
      if (prevC) { wire(prevC.m, c.m, 0.95, 0.013); wire(prevC.c, c.c, 0.02, 0.014); wire(prevC.f1, c.f1, 0.7); wire(prevC.f2, c.f2, 0.75); wire(prevC.g, c.g, 0.5, 0.009);
        const mp = wirePts(prevC.m, c.m, 0.95, 8), cp = wirePts(prevC.c, c.c, 0.02, 8); for (let k = 1; k < 8; k++) beam(mWire, 0.006, [mp[k].x, mp[k].y, mp[k].z], [cp[k].x, cp[k].y, cp[k].z], { seg: 3 }); }
      prevC = c;
    }

    // ---------- 電柱と電線 ----------
    function upole(x, z, rys, o) { o = o || {}; const h = o.h || 11.2, outs = [];
      cyl(mConc, 0.1, 0.165, h, x, 0, z, { seg: 12, col: '#aaa69c' }); cyl(mStripe, 0.172, 0.172, 1.5, x, 0.25, z, { seg: 12 });
      for (let k = 0; k < 9; k++) cyl(mSteel, 0.012, 0.012, 0.2, x + (k % 2 ? 0.2 : -0.2), 2.4 + k * 0.45, z, { seg: 4, rz: PI / 2 });
      box(mWhite, 0.02, 0.28, 0.12, x - 0.165, 1.9, z, { col: '#d8d8d0' });
      rys.forEach((ry, n) => { push(x, 0, z, ry); const a = {}, y1 = h - 0.45 - n * 0.55, y2 = h - 2.0 - n * 0.3;
        box(mSteel, 1.9, 0.075, 0.075, 0, y1, 0.1); box(mSteel, 1.3, 0.07, 0.07, 0, y2, 0.1); beam(mSteel, 0.014, [-0.6, y1, 0.1], [0, y1 - 0.5, 0.1]); beam(mSteel, 0.014, [0.6, y1, 0.1], [0, y1 - 0.5, 0.1]);
        a.hv = [-0.82, 0.12, 0.82].map(px => { cyl(mPlastic, 0.035, 0.055, 0.2, px, y1 + 0.075, 0.1, { seg: 6, col: '#e8e2d2' }); return new V3(px, y1 + 0.3, 0.1).applyMatrix4(cur).toArray(); });
        a.lv = [-0.55, 0, 0.55].map(px => { cyl(mPlastic, 0.03, 0.04, 0.12, px, y2 + 0.07, 0.1, { seg: 6, col: '#e8e2d2' }); return new V3(px, y2 + 0.2, 0.1).applyMatrix4(cur).toArray(); });
        a.cm = [[0.17, 6.2], [0.17, 5.75]].map(p => { box(mDark, 0.12, 0.06, 0.06, p[0] - 0.05, p[1] - 0.04, 0); return new V3(p[0], p[1], 0).applyMatrix4(cur).toArray(); });
        pop(); outs.push(a); });
      if (o.trans) { push(x, 0, z, rys[0]); cyl(mSteel, 0.27, 0.27, 0.72, 0.1, h - 3.6, -0.46, { seg: 14, col: '#9a9ea4' }); cyl(mSteel, 0.29, 0.29, 0.04, 0.1, h - 2.9, -0.46, { seg: 14 }); box(mSteel, 0.5, 0.06, 0.5, 0.1, h - 3.68, -0.3);
        for (const s of [-0.12, 0.12]) cyl(mPlastic, 0.03, 0.045, 0.2, 0.1 + s, h - 2.86, -0.46, { seg: 6, col: '#e8e2d2' }); pop(); }
      if (o.lamp !== undefined) { push(x, 0, z, o.lamp); beam(mSteel, 0.045, [0, 4.7, 0.1], [0, 5.5, 1.3], { col: '#9a9ca0' }); box(mSteel, 0.24, 0.1, 0.6, 0, 5.46, 1.5, { col: '#b0b2b6' }); const g = new THREE.BoxGeometry(0.15, 0.03, 0.42); add(mLampCool, g, xf(0, 5.45, 1.5));
        lampSpots.push(new V3(0, 5.42, 1.5).applyMatrix4(cur)); pop(); }
      blocks.push([x - 0.25, x + 0.25, z - 0.25, z + 0.25]);
      return outs; }
    function span(a, b) { for (let k = 0; k < 3; k++) { wire(a.hv[k], b.hv[k], rr(0.55, 0.8), 0.014); if (k !== 1) wire(a.lv[k], b.lv[k], rr(0.75, 1.0), 0.014); } wire(a.cm[0], b.cm[0], rr(1.0, 1.2), 0.024); wire(a.cm[1], b.cm[1], rr(1.1, 1.35), 0.019);
      const p = wirePts(a.cm[0], b.cm[0], 1.1, 10)[3 + (R() * 4 | 0)]; push(p.x, p.y - 0.13, p.z, Math.atan2(b.cm[0][0] - a.cm[0][0], b.cm[0][2] - a.cm[0][2])); cyl(mDark, 0.07, 0.07, 0.6, 0, -0.07, 0, { seg: 8, rx: PI / 2 }); pop(); }
    const PX = 9.5; let prevA = null, corner = null;
    for (let k = -14; k <= 9; k++) { const z = -3.35 + k * 27.5, isC = k === 0; const o = upole(PX + sp() * 0.1, z, isC ? [0, PI / 2] : [0], { trans: k % 3 === 0, lamp: Math.abs(k) <= 4 ? -PI / 2 : undefined, h: 11.2 + sp() * 0.5 });
      if (prevA) span(prevA, o[0]); prevA = o[0]; if (isC) corner = o[1]; }
    { let p = corner; for (const x of [-9.2, -37, -66, -96, -128]) { const o = upole(x, -3.35 + sp() * 0.2, [PI / 2], { trans: x === -37, lamp: x > -70 ? 0 : undefined, h: 10.8 + sp() * 0.6 }); span(p, o[0]); p = o[0]; }
      p = corner; for (const x of [38, 67, 97, 130]) { const o = upole(x, -3.35 + sp() * 0.2, [PI / 2], { trans: x === 67, lamp: x < 70 ? 0 : undefined }); span(p, o[0]); p = o[0]; } }

    // ---------- 踏切(警報機・遮断機) ----------
    const mRedA = new THREE.MeshStandardMaterial({ color: '#3a0606', emissive: '#ff1a08', emissiveIntensity: 0, roughness: 0.3 }), mRedB = mRedA.clone();
    const xbar = drawTex(256, 64, (g, w, h) => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#15140f'; for (let k = -1; k < 8; k++) { g.beginPath(); g.moveTo(k * 40, 0); g.lineTo(k * 40 + 20, 0); g.lineTo(k * 40 + 52, h); g.lineTo(k * 40 + 32, h); g.fill(); } });
    const mX = M({ map: xbar, roughness: 0.55 }, 1);
    function signal(x, z, ry) { push(x, 0, z, ry);
      cyl(mStripe, 0.065, 0.065, 3.9, 0, 0, 0, { seg: 10 }); box(mConc, 0.5, 0.18, 0.5, 0, 0, 0);
      for (const rz of [PI / 4, -PI / 4]) { const g = new THREE.BoxGeometry(1.25, 0.17, 0.035); add(mX, g, xf(0, 3.35, 0.09, 0, 0, rz)); }
      for (const s of [1, -1]) { push(0, 0, 0, s > 0 ? 0 : PI); box(mDark, 1.0, 0.46, 0.05, 0, 2.3, 0.1);
        for (const lx of [-0.27, 0.27]) { cyl(mDark, 0.2, 0.2, 0.16, lx, 2.45, 0.19, { seg: 16, rx: PI / 2, open: true }); const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10, 0, PI * 2, 0, PI / 2), lx * s < 0 ? mRedA : mRedB); lamp.applyMatrix4(new M4().multiplyMatrices(cur, xf(lx, 2.53, 0.13, PI / 2, 0, 0))); root.add(lamp); }
        pop(); }
      box(mDark, 0.5, 0.2, 0.07, 0, 1.78, 0.1, { col: '#f0f0e8' }); cyl(mSteel, 0.09, 0.13, 0.25, 0, 3.9, 0, { seg: 10, col: '#d8d8d8' }); box(mSteel, 0.3, 0.42, 0.22, 0, 1.0, -0.17, { col: '#b9bcc0' });
      const pl = new THREE.PointLight('#ff2a10', 0, 14, 2); pl.position.copy(new V3(0, 2.5, 0.5).applyMatrix4(cur)); root.add(pl); (dyn.sigLights = dyn.sigLights || []).push(pl);
      pop(); }
    signal(3.05, 3.3, PI / 4); signal(-3.05, -3.3, PI / 4 + PI);
    function gate(x, z, dir) { push(x, 0, z, 0); box(mStripe, 0.34, 1.05, 0.34, 0, 0, 0); box(mSteel, 0.4, 0.34, 0.44, 0, 0.78, 0, { col: '#e2b820' }); box(mConc, 0.6, 0.14, 0.6, 0, 0, 0); pop();
      const arm = new THREE.Group(); arm.position.set(x - 0.24 * Math.sign(x), 0.95, z); const L = 4.7;
      const g = new THREE.CylinderGeometry(0.036, 0.055, L, 10); g.rotateX(PI / 2 * -dir); g.translate(0, 0, -dir * (L / 2 - 0.3)); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 6.5);
      const bar = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tStripe, roughness: 0.5 })); bar.castShadow = true; arm.add(bar);
      const cw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.5), mDark); cw.position.z = dir * 0.42; arm.add(cw);
      for (let k = 1; k <= 0; k++) { const tag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.2), new THREE.MeshStandardMaterial({ color: '#e8e8e0', emissive: '#ff2a10', emissiveIntensity: 0.0 })); tag.position.set(0, -0.16, -dir * k * 1.25); arm.add(tag); }
      arm.userData.dir = dir; root.add(arm); (dyn.arms = dyn.arms || []).push(arm); }
    gate(2.75, 2.78, 1); gate(-2.75, -2.78, -1);
    blocks.push([-3.6, 3.6, -3.8, 3.8]);

    // ---------- 駅のホーム ----------
    const PXE = -1.74, PXB = -5.4, PZ0 = -52, PZ1 = -12, pcx = (PXE + PXB) / 2, pw = PXE - PXB;
    box(mConc, pw - 0.16, PH - 0.1, PZ1 - PZ0, pcx - 0.08, 0, (PZ0 + PZ1) / 2, { col: '#a9a59c' });
    box(mConc, pw + 0.04, 0.1, PZ1 - PZ0 + 0.04, pcx, PH - 0.1, (PZ0 + PZ1) / 2, { col: '#c9c5ba' });
    surf(mConc, PXB + 0.1, PXE - 0.02, 6, PZ0 + 0.05, PZ1 - 0.05, 60, null, { y: PH + 0.004, cv: 0.2, cf: 0.5, col: '#a8a49c' });
    for (let z = PZ0 + 2; z < PZ1; z += 2) box(mDark, pw - 0.2, 0.004, 0.025, pcx, PH + 0.004, z, { col: '#55524c' });
    { const tDot = drawTex(128, 128, (g) => { g.fillStyle = '#d9a81e'; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(90,60,0,0.6)'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128); for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { g.fillStyle = 'rgba(80,56,0,0.55)'; g.beginPath(); g.arc(16 + a * 24 + 2, 16 + b * 24 + 2, 8, 0, PI * 2); g.fill(); g.fillStyle = '#f2c63a'; g.beginPath(); g.arc(16 + a * 24, 16 + b * 24, 7.5, 0, PI * 2); g.fill(); } }); tDot.wrapS = tDot.wrapT = THREE.RepeatWrapping;
      const mDot = M({ map: tDot, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, 0.3, false); surf(mDot, PXE - 1.1, PXE - 0.8, 1, PZ0 + 0.1, PZ1 - 0.1, 80, null, { y: PH + 0.012, cv: 0.2, cf: 1.2 }); } surf(mPaint, PXE - 0.36, PXE - 0.27, 1, PZ0 + 0.1, PZ1 - 0.1, 40, null, { y: PH + 0.012, cv: 0.2, cf: 1.2 });
    for (let z = PZ0 + 1; z < PZ1; z += 2.5) box(mConc, 0.1, PH - 0.2, 0.3, PXE - 0.05, 0, z, { col: '#8f8b82' });
    { // スロープ
      const g = new THREE.BufferGeometry(), x0 = PXB + 0.3, x1 = PXE - 0.4, z0 = PZ1, z1 = PZ1 + 7.5;
      g.setAttribute('position', new THREE.Float32BufferAttribute([x0, PH, z0, x1, PH, z0, x0, 0.02, z1, x1, PH, z0, x1, 0.02, z1, x0, 0.02, z1, x1, PH, z0, x1, 0, z0, x1, 0.02, z1, x0, PH, z0, x0, 0.02, z1, x0, 0, z0], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 2, 1, 0, 1, 2, 0, 2, 0, 0.3, 0, 0, 2, 0, 0, 0.3, 2, 0, 0, 0], 2)); g.computeVertexNormals(); add(mConc, g, null, '#b8b4aa');
      for (const x of [x0 + 0.05, x1 - 0.05]) { for (let k = 0; k <= 3; k++) { const z = z0 + k * 2.4, y = PH - (PH - 0.02) * (k * 2.4 / 7.5); cyl(mSteel, 0.022, 0.022, 0.95, x, y, z, { seg: 6, col: '#d0d2d4' }); } beam(mSteel, 0.022, [x, PH + 0.95, z0], [x, 0.02 + 0.95 + (PH - 0.02) * (1 - 7.2 / 7.5), z0 + 7.2], { col: '#d0d2d4' }); }
    }
    blocks.push([PXB - 0.2, PXE + 0.1, PZ0 - 0.2, PZ1 + 7.8]);
    // 上屋(屋根)
    const RZ0 = -41, RZ1 = -22;
    for (let z = RZ0 + 1; z <= RZ1 - 1; z += 4.25) { box(mSteel, 0.11, 2.75, 0.11, PXB + 0.45, PH, z, { col: '#5d7a74' }); beam(mSteel, 0.045, [PXB + 0.45, PH + 2.7, z], [PXE - 0.3, PH + 3.02, z], { col: '#5d7a74' }); beam(mSteel, 0.03, [PXB + 0.45, PH + 2.0, z], [PXB + 1.6, PH + 2.82, z], { col: '#5d7a74' }); }
    box(mSeam, pw + 0.5, 0.05, RZ1 - RZ0, pcx + 0.1, PH + 2.88, (RZ0 + RZ1) / 2, { rz: 0.088, col: '#8fa3aa' }); box(mSteel, 0.06, 0.16, RZ1 - RZ0, PXE + 0.28, PH + 2.98, (RZ0 + RZ1) / 2, { col: '#4c6660' }); box(mSteel, 0.06, 0.16, RZ1 - RZ0, PXB - 0.1, PH + 2.62, (RZ0 + RZ1) / 2, { col: '#4c6660' });
    for (let z = RZ0 + 0.4; z < RZ1; z += 0.95) beam(mSteel, 0.03, [PXB - 0.1, PH + 2.63, z], [PXE + 0.3, PH + 2.97, z], { col: '#4c6660', seg: 4 }); for (const fx of [0.25, 0.6]) beam(mSteel, 0.035, [PXB + pw * fx, PH + 2.62 + 0.34 * fx, RZ0], [PXB + pw * fx, PH + 2.62 + 0.34 * fx, RZ1], { col: '#43584f', seg: 4 });
    for (const y of [0.35, 1.2, 2.25]) box(mWood, 0.05, 0.09, RZ1 - RZ0 - 2, PXB + 0.41, PH + y, (RZ0 + RZ1) / 2, { col: '#6a5038' });
    box(mWood, 0.06, 2.3, RZ1 - RZ0 - 2, PXB + 0.36, PH + 0.1, (RZ0 + RZ1) / 2, { col: '#b9a184' });
    for (const z of [-27, -32.5, -38]) { const g = new THREE.BoxGeometry(0.07, 0.05, 1.25); add(mTube, g, xf(pcx + 0.2, PH + 2.74, z)); box(mWhite, 0.14, 0.05, 1.35, pcx + 0.2, PH + 2.775, z); }
    // ベンチ
    for (const z of [-29.5, -35.5]) { push(PXB + 0.95, PH, z, 0); for (let k = 0; k < 4; k++) { const col = k % 2 ? '#3f8f8a' : '#b9b29c'; box(mPlastic, 0.42, 0.05, 0.44, 0, 0.42, -0.75 + k * 0.5, { col }); box(mPlastic, 0.05, 0.36, 0.44, -0.2, 0.52, -0.75 + k * 0.5, { rz: 0.16, col }); box(mPlastic, 0.3, 0.012, 0.32, 0.02, 0.47, -0.75 + k * 0.5, { col: k % 2 ? '#357a76' : '#cfc8b4' }); }
      box(mSteel, 0.06, 0.06, 2.0, 0, 0.36, 0, { col: '#55585c' }); for (const s of [-0.8, 0.8]) { box(mSteel, 0.05, 0.36, 0.05, 0, 0, s, { col: '#55585c' }); box(mSteel, 0.4, 0.04, 0.05, 0, 0, s, { col: '#55585c' }); } pop(); }
    // 駅名標(架空の駅名。ひらがな)
    const tSign = drawTex(1024, 512, (g, w, h) => { g.fillStyle = '#f7f6f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#16787a'; g.fillRect(0, 300, w, 46); g.fillStyle = '#e8a23a'; g.fillRect(w / 2 - 46, 300, 92, 46);
      g.fillStyle = '#1b1d22'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 168px ' + FONT; g.fillText(opt.stationName, w / 2, 150, w - 110); g.font = '600 46px ' + FONT; g.fillText(opt.stationRoman, w / 2, 262, w - 160);
      g.font = 'bold 62px ' + FONT; g.textAlign = 'left'; g.fillText(opt.prevName, 60, 420, w / 2 - 100); g.textAlign = 'right'; g.fillText(opt.nextName, w - 60, 420, w / 2 - 100); g.fillStyle = '#16787a'; g.font = 'bold 44px ' + FONT; g.textAlign = 'left'; g.fillText('◀', 16, 322 + 100); g.textAlign = 'right'; g.fillText('▶', w - 16, 322 + 100);
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); });
    const mSign = new THREE.MeshStandardMaterial({ map: tSign, emissiveMap: tSign, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 });
    function stationSign(x, z, ry, y0) { const grp = new THREE.Group(); grp.position.set(x, y0, z); grp.rotation.y = ry; const b = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.95, 0.09), [mWhite, mWhite, mWhite, mWhite, mSign, mSign]); b.position.y = 1.55; b.castShadow = true; grp.add(b); root.add(grp);
      push(x, y0, z, ry); for (const s of [-0.85, 0.85]) cyl(mSteel, 0.035, 0.035, 2.05, s, 0, 0, { seg: 8, col: '#e2e2de' }); box(mSteel, 2.0, 0.05, 0.12, 0, 2.03, 0, { col: '#e2e2de' }); pop(); }
    stationSign(PXB + 0.55, -17.5, PI / 2, PH); stationSign(PXB + 0.55, -46.5, PI / 2, PH);
    // 柵・ホームの灯り
    for (const seg of [[PZ0, RZ0], [RZ1, PZ1]]) { for (let z = seg[0] + 0.2; z <= seg[1]; z += 1.8) box(mWhite, 0.07, 1.15, 0.07, PXB + 0.12, PH, z); for (const y of [0.35, 0.72, 1.1]) box(mWhite, 0.04, 0.07, seg[1] - seg[0], PXB + 0.12, PH + y, (seg[0] + seg[1]) / 2); }
    for (const z of [-15, -47]) { cyl(mSteel, 0.045, 0.06, 3.6, PXB + 0.3, PH, z, { seg: 8, col: '#5d7a74' }); beam(mSteel, 0.03, [PXB + 0.3, PH + 3.55, z], [PXB + 1.3, PH + 3.7, z], { col: '#5d7a74' }); add(mTube, new THREE.BoxGeometry(0.5, 0.05, 0.14), xf(PXB + 1.35, PH + 3.64, z)); box(mWhite, 0.6, 0.05, 0.2, PXB + 1.35, PH + 3.67, z); }
    // 時刻表の板・ごみ箱
    box(mWhite, 0.05, 1.0, 1.3, PXB + 0.42, PH + 0.95, -24.2); { const tt = drawTex(256, 192, (g) => { g.fillStyle = '#f2efe2'; g.fillRect(0, 0, 256, 192); g.fillStyle = '#16787a'; g.fillRect(0, 0, 256, 26); g.fillStyle = '#333'; for (let r = 0; r < 12; r++) { g.fillRect(8, 36 + r * 13, 18, 7); for (let c = 0; c < 9; c++) if (R() < 0.6) g.fillRect(36 + c * 24, 37 + r * 13, 13, 5); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(4, 46 + r * 13, 248, 1); g.fillStyle = '#333'; } }); const tm = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.82), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.6 })); tm.position.set(PXB + 0.452, PH + 1.45, -24.2); tm.rotation.y = PI / 2; root.add(tm); } box(mSteel, 0.4, 0.75, 0.4, PXB + 0.8, PH, -25.4, { col: '#5c6f86' }); box(mDark, 0.3, 0.02, 0.3, PXB + 0.8, PH + 0.75, -25.4);
    { const pal = [['#27496e', '#f2b25a', '#f6e6c0'], ['#7a2f3a', '#f0c8a0', '#fbeedd'], ['#2f5f4a', '#e8d27a', '#f6f0d0'], ['#3a4a7a', '#e88a6a', '#f4e4d8']]; [-27.6, -30.9, -33.6, -36.9].forEach((z, i) => { const t = drawTex(256, 360, (g) => { const c = pal[i], sk = g.createLinearGradient(0, 0, 0, 250); sk.addColorStop(0, c[0]); sk.addColorStop(1, c[1]); g.fillStyle = sk; g.fillRect(0, 0, 256, 360);
          g.fillStyle = c[2]; g.beginPath(); g.arc(70 + i * 40, 110, 26, 0, PI * 2); g.fill(); for (let L = 0; L < 3; L++) { g.fillStyle = `rgba(20,24,40,${0.3 + L * 0.22})`; g.beginPath(); g.moveTo(0, 360); g.lineTo(0, 200 + L * 26); for (let x = 0; x <= 256; x += 16) g.lineTo(x, 190 + L * 28 - fnoise(x * 0.02 + i * 3 + L * 9, L) * 60); g.lineTo(256, 360); g.fill(); }
          g.fillStyle = c[2]; g.fillRect(0, 286, 256, 74); g.fillStyle = c[0]; g.font = 'bold 34px ' + FONT; g.textAlign = 'center'; g.fillText(['ゆうなぎの夏', 'しおかぜ線', 'こもれび谷', '海まで三駅'][i], 128, 328); g.fillRect(40, 342, 176, 3); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 356); });
        const pmat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6 }); (dyn.posters = dyn.posters || []).push(pmat); const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.88), pmat); pm.position.set(PXB + 0.4, PH + 1.55, z); pm.rotation.y = PI / 2; root.add(pm); box(mSteel, 0.03, 0.96, 0.7, PXB + 0.385, PH + 1.07, z, { col: '#d8d8d4' }); }); }
    // 待合の小屋(ホームの手前)
    function hut(x, z) { push(x, 0, z, 0); box(mConc, 3.3, 0.18, 2.9, 0, 0, 0); box(mWood, 3.1, 2.45, 2.7, 0, 0.18, 0, { col: '#8c6a4c' }); box(mTin, 3.9, 0.06, 3.5, 0, 2.72, 0, { rx: 0.14, col: '#6f7f8c' }); box(mDark, 1.0, 1.95, 0.06, -0.7, 0.2, 1.36, { col: '#0c0d10' });
      plane(mGlassLit[1], 1.1, 0.8, 0.85, 1.55, 1.365, { uv: [0.5, 0.5, 1, 1] }); box(mWood, 1.26, 0.07, 0.07, 0.85, 1.1, 1.38, { col: '#4a3626' }); box(mWood, 1.26, 0.07, 0.07, 0.85, 1.97, 1.38, { col: '#4a3626' });
      add(mLampWarm, new THREE.SphereGeometry(0.09, 10, 8), xf(-0.7, 2.3, 1.5)); box(mWhite, 0.6, 0.9, 0.04, 1.2, 0.9, 1.39, { col: '#e9e4d2' }); pop(); blocks.push([x - 1.8, x + 1.8, z - 1.6, z + 1.9]); }
    hut(-7.6, -9.2);

    // ---------- 自販機(架空の飲み物)と角の商店 ----------
    function vendTex(body, accent, em) { return drawTex(512, 1024, (g, w, h) => {
      const r2 = rng(body.charCodeAt(1) * 7 + 3);
      g.fillStyle = em ? '#000' : body; g.fillRect(0, 0, w, h);
      const bg = g.createLinearGradient(0, 30, 0, 506); bg.addColorStop(0, em ? '#d6d0b8' : '#f6f4e8'); bg.addColorStop(1, em ? '#a8a28c' : '#e6e2d2'); g.fillStyle = bg; g.fillRect(28, 30, w - 56, 476);
      const cols = ['#d9443a', '#2f6fb7', '#e8b23a', '#3f9a5c', '#8a5a3a', '#e88a2a', '#5a4a9a', '#22222a', '#cfc8b4', '#3aa6a6', '#c85a8a', '#6a8a2a'];
      for (let row = 0; row < 0; row++) { const y = 44 + row * 154; const sh = g.createLinearGradient(0, y - 12, 0, y + 20); sh.addColorStop(0, 'rgba(60,56,40,0.35)'); sh.addColorStop(1, 'rgba(60,56,40,0)'); g.fillStyle = sh; g.fillRect(28, y - 12, w - 56, 32);
        g.fillStyle = em ? '#b9b4a0' : '#a9a594'; g.fillRect(28, y + 112, w - 56, 34); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(28, y + 112, w - 56, 3);
        for (let k = 0; k < 8; k++) { const x = 46 + k * 54, c = cols[r2() * cols.length | 0], c2 = cols[r2() * cols.length | 0], kind = r2();
          g.fillStyle = 'rgba(40,36,24,0.25)'; g.beginPath(); g.ellipse(x + 20, y + 110, 19, 4, 0, 0, PI * 2); g.fill();
          if (kind < 0.45) { g.fillStyle = c; g.beginPath(); g.roundRect(x + 5, y + 30, 30, 80, 8); g.fill(); g.beginPath(); g.moveTo(x + 9, y + 34); g.lineTo(x + 14, y + 12); g.lineTo(x + 26, y + 12); g.lineTo(x + 31, y + 34); g.fill(); g.fillStyle = '#f0ede2'; g.fillRect(x + 13, y + 4, 14, 10); g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(x + 5, y + 52, 30, 30); g.fillStyle = c2; g.beginPath(); g.arc(x + 20, y + 67, 9, 0, PI * 2); g.fill(); }
          else if (kind < 0.8) { g.fillStyle = c; g.beginPath(); g.roundRect(x + 4, y + 44, 32, 66, 4); g.fill(); g.fillStyle = '#c9ccd0'; g.fillRect(x + 4, y + 42, 32, 6); g.fillRect(x + 4, y + 104, 32, 5); g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.moveTo(x + 4, y + 64); g.lineTo(x + 36, y + 56); g.lineTo(x + 36, y + 84); g.lineTo(x + 4, y + 92); g.fill(); g.fillStyle = c2; g.fillRect(x + 12, y + 70, 16, 6); }
          else { g.fillStyle = c; g.beginPath(); g.roundRect(x + 7, y + 22, 26, 88, 6); g.fill(); g.fillStyle = '#f4f4ee'; g.fillRect(x + 11, y + 12, 18, 12); g.fillStyle = c2; g.fillRect(x + 7, y + 50, 26, 36); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(x + 11, y + 60, 18, 5); g.fillRect(x + 11, y + 70, 12, 4); }
          const hl2 = g.createLinearGradient(x + 5, 0, x + 35, 0); hl2.addColorStop(0, 'rgba(255,255,255,0)'); hl2.addColorStop(0.25, 'rgba(255,255,255,0.45)'); hl2.addColorStop(0.45, 'rgba(255,255,255,0)'); hl2.addColorStop(1, 'rgba(0,0,0,0.2)'); g.fillStyle = hl2; g.fillRect(x + 4, y + 12, 32, 98);
          const hot = r2() < 0.35; g.fillStyle = hot ? '#c8362a' : '#2a62c8'; g.beginPath(); g.roundRect(x + 4, y + 118, 32, 22, 4); g.fill(); g.fillStyle = em ? '#ffffff' : '#f4f4f4'; g.beginPath(); g.arc(x + 20, y + 129, 6, 0, PI * 2); g.fill(); } }
      if (!em) { g.fillStyle = accent; g.fillRect(0, 520, w, 30); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, 520, w, 4);
        g.fillStyle = accent; g.beginPath(); g.moveTo(40, 580); g.lineTo(310, 580); g.lineTo(250, 800); g.lineTo(40, 800); g.fill(); g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(150, 690, 62, 0, PI * 2); g.fill(); g.fillStyle = accent; g.beginPath(); g.arc(172, 674, 50, 0, PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.9)'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(70 + k * 9, 770 - k * 3, 3, 0, PI * 2); g.fill(); }
        for (let k = 0; k < 40; k++) { const gr = g.createLinearGradient(0, 520, 0, 1000); gr.addColorStop(0, 'rgba(40,36,30,0)'); gr.addColorStop(1, `rgba(40,36,30,${R() * 0.1})`); g.fillStyle = gr; g.fillRect(R() * w, 520, 4 + R() * 20, 500); } }
      else { g.fillStyle = '#39ff88'; g.fillRect(372, 640, 60, 16); g.fillStyle = '#ff5a3a'; g.fillRect(372, 664, 22, 8); }
    }); }
    const vendFronts = [];
    const mCan = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0 }); mats.push(mCan); mCan.userData.uvm = 1;
    function vending(x, z, ry, body, accent) { const mf = new THREE.MeshStandardMaterial({ map: vendTex(body, accent, false), emissiveMap: vendTex(body, accent, true), emissive: '#ffffff', emissiveIntensity: 0.7, roughness: 0.35 }); vendFronts.push(mf);
      const mb = new THREE.MeshStandardMaterial({ color: body, roughness: 0.45, metalness: 0.2 }); const m = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.83, 0.72), [mb, mb, mb, mb, mf, mb]); m.position.set(x, 0.07 + 0.915, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; root.add(m);
      push(x, 0, z, ry); box(mConc, 1.1, 0.07, 0.8, 0, 0, 0); box(mDark, 1.04, 0.035, 0.78, 0, 1.9, 0);
      for (const sx of [-0.485, 0.485]) box(mSteel, 0.045, 0.92, 0.1, sx, 0.955, 0.4, { col: '#c9ccd0' }); box(mSteel, 1.015, 0.045, 0.1, 0, 1.83, 0.4, { col: '#c9ccd0' }); box(mSteel, 1.015, 0.045, 0.1, 0, 0.935, 0.4, { col: '#c9ccd0' });
      { const r3 = rng((x * 31 + z * 7) | 0), cc = ['#d9443a', '#2f6fb7', '#e8b23a', '#3f9a5c', '#8a5a3a', '#e88a2a', '#5a4a9a', '#22222a', '#e8e2d0', '#3aa6a6', '#c85a8a', '#f2f0ea'];
        for (let row = 0; row < 3; row++) { const y = 1.0 + row * 0.275; box(mSteel, 0.93, 0.018, 0.075, 0, y - 0.005, 0.4, { col: '#e2e0d6' }); box(mPlastic, 0.93, 0.05, 0.012, 0, y - 0.058, 0.44, { col: '#d8d4c6' });
          for (let k = 0; k < 8; k++) { const cx2 = -0.4 + k * 0.114, c1 = cc[r3() * cc.length | 0], kind = r3(), hot = r3() < 0.3;
            if (kind < 0.5) { cyl(mCan, 0.027, 0.03, 0.15, cx2, y + 0.013, 0.405, { seg: 12, col: c1 }); cyl(mCan, 0.012, 0.024, 0.04, cx2, y + 0.163, 0.405, { seg: 10, col: c1 }); cyl(mCan, 0.013, 0.013, 0.018, cx2, y + 0.2, 0.405, { seg: 8, col: '#f2f0ea' }); cyl(mCan, 0.0305, 0.0305, 0.05, cx2, y + 0.06, 0.405, { seg: 12, col: '#f4f2ea' }); }
            else { cyl(mCan, 0.028, 0.028, 0.115, cx2, y + 0.013, 0.405, { seg: 12, col: c1 }); cyl(mCan, 0.0265, 0.0265, 0.006, cx2, y + 0.128, 0.405, { seg: 12, col: '#c9ccd0' }); cyl(mCan, 0.0285, 0.0285, 0.035, cx2, y + 0.05, 0.405, { seg: 12, col: cc[r3() * cc.length | 0] }); }
            box(mCan, 0.05, 0.026, 0.006, cx2, y - 0.046, 0.447, { col: hot ? '#c8362a' : '#2a62c8' }); } } }
      box(mDark, 0.8, 0.2, 0.03, 0, 0.2, 0.37, { col: '#3a3d44' }); box(mDark, 0.72, 0.13, 0.02, 0, 0.235, 0.39, { col: '#15171c' }); box(mSteel, 0.26, 0.38, 0.03, 0.31, 0.5, 0.37, { col: '#8a8e96' }); box(mDark, 0.12, 0.02, 0.03, 0.31, 0.79, 0.378); box(mDark, 0.07, 0.1, 0.03, 0.31, 0.56, 0.378, { col: '#15171c' }); cyl(mSteel, 0.02, 0.02, 0.03, 0.4, 0.74, 0.378, { seg: 10, rx: PI / 2, col: '#d8d8d8' }); box(mSteel, 1.03, 0.04, 0.74, 0, 0.07, 0, { col: '#5a5c60' }); pop();
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.86), new THREE.MeshStandardMaterial({ color: '#cfe0f0', transparent: true, opacity: 0.07, roughness: 0.5, metalness: 0.0 })); gl.position.set(x, 1.41, z); gl.rotation.y = ry; gl.translateZ(0.385); root.add(gl); }
    vending(11.75, -3.2, 0, '#f1f1ec', '#1f6fb0'); vending(12.85, -3.2, 0, '#1c3f7a', '#e8b23a'); vending(PXB + 0.75, -22.9, PI / 2, '#b9b7b0', '#c8442f');
    push(13.75, 0, -3.15, 0); box(mPlastic, 0.5, 0.85, 0.42, 0, 0, 0, { col: '#3a78b8' }); box(mPlastic, 0.54, 0.05, 0.46, 0, 0.85, 0, { col: '#2c5c90' });  box(mDark, 0.5, 0.04, 0.42, 0, 0, 0); for (const s of [-0.11, 0.11]) cyl(mDark, 0.065, 0.065, 0.012, s, 0.895, 0, { seg: 16 }); pop();
    { // 商店(トタンの古い店。看板は架空の店名)
      const x0 = 10.9, x1 = 17.6, z0 = -10.4, z1 = -3.72, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      box(mConc, w + 0.1, 0.25, d + 0.1, cx, 0, cz); box(mTin, w, 3.0, d, cx, 0.25, cz, { col: '#8fa3ad' }); box(mWood, w + 0.02, 0.9, 0.05, cx, 0.25, z1 + 0.012, { col: '#6c5642' });
      box(mTin, w + 0.9, 0.06, d + 1.0, cx, 3.6, cz, { rx: -0.2, col: '#93705a' }); box(mTin, w, 0.75, 0.05, cx, 3.25, z1 - 0.3, { col: '#8fa3ad' });
      box(mTin, w - 0.5, 0.05, 1.7, cx + 0.35, 2.55, z1 + 0.8, { rx: 0.22, col: '#b9b2a2' }); beam(mSteel, 0.02, [x0 + 0.2, 3.1, z1], [x0 + 0.2, 2.42, z1 + 1.5], { col: '#7a7468' }); beam(mSteel, 0.02, [x1 - 0.2, 3.1, z1], [x1 - 0.2, 2.42, z1 + 1.5], { col: '#7a7468' });
      const tShop = drawTex(1024, 160, (g, ww, hh) => { g.fillStyle = '#e6dcc4'; g.fillRect(0, 0, ww, hh); g.fillStyle = '#a23a2a'; g.fillRect(ww - 210, 0, 210, hh); g.fillStyle = '#f4ecd8'; g.font = 'bold 64px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('たばこ', ww - 105, 84);
        g.fillStyle = '#2a2622'; g.font = 'bold 104px ' + FONT; g.fillText(opt.shopName, 400, 84, 740); for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(110,90,60,${R() * 0.16})`; g.fillRect(R() * ww, 0, 3 + R() * 26, hh); } });
      const sb = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.8, 0.06), [mWhite, mWhite, mWhite, mWhite, new THREE.MeshStandardMaterial({ map: tShop, roughness: 0.8 }), mWhite]); sb.position.set(cx + 0.5, 3.15, z1 + 0.06); sb.castShadow = true; root.add(sb);
      plane(mGlassLit[0], 2.2, 1.5, x1 - 1.7, 1.95, z1 + 0.03, { uv: [0.5, 0, 1, 0.5] }); box(mWood, 2.36, 0.08, 0.08, x1 - 1.7, 1.15, z1 + 0.04, { col: '#4a3a2c' }); box(mWood, 2.36, 0.08, 0.08, x1 - 1.7, 2.7, z1 + 0.04, { col: '#4a3a2c' });
      plane(mGlassDark, 1.6, 1.0, x0 - 0.012, 1.9, cz, { ry: -PI / 2, uv: [0, 0.5, 0.5, 1] }); box(mSteel, 0.5, 0.7, 0.28, x0 - 0.2, 0.3, cz + 1.9, { col: '#d9d9d2' });
      blocks.push([x0 - 0.3, x1 + 0.3, z0 - 0.3, z1 + 2]);
    }
    // 角の小物:郵便ポスト・カーブミラー・止まれ・コーン
    push(9.9, 0, 3.4, 0); cyl(mPlastic, 0.2, 0.2, 0.95, 0, 0.35, 0, { seg: 14, col: '#c23a2a' }); cyl(mPlastic, 0.1, 0.12, 0.35, 0, 0, 0, { seg: 10, col: '#c23a2a' }); cyl(mPlastic, 0.05, 0.22, 0.1, 0, 1.3, 0, { seg: 14, col: '#c23a2a' }); box(mDark, 0.2, 0.03, 0.02, 0, 1.08, 0.195); pop();
    push(3.6, 0, -3.5, 0); cyl(mPlastic, 0.04, 0.04, 2.9, 0, 0, 0, { seg: 8, col: '#e2742a' }); cyl(mPlastic, 0.36, 0.36, 0.05, 0.1, 2.5, 0.1, { seg: 20, rx: PI / 2, ry: 0.6, col: '#e2742a' }); cyl(mMirror, 0.31, 0.31, 0.055, 0.1, 2.5, 0.1, { seg: 20, rx: PI / 2, ry: 0.6 }); pop();
    { const tStop = drawTex(256, 256, (g) => { g.clearRect(0, 0, 256, 256); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(8, 20); g.lineTo(248, 20); g.lineTo(128, 240); g.fill(); g.fillStyle = '#c8261e'; g.beginPath(); g.moveTo(26, 30); g.lineTo(230, 30); g.lineTo(128, 220); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 62px ' + FONT; g.textAlign = 'center'; g.fillText('止まれ', 128, 108); });
      const ms = new THREE.MeshStandardMaterial({ map: tStop, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 }); const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), ms); m.position.set(8.32, 2.25, 6.6); m.castShadow = true; root.add(m); cyl(mSteel, 0.03, 0.03, 2.6, 8.32, 0, 6.57, { seg: 8, col: '#d0d0cc' }); }
    for (const p of [[10.15, -2.85], [10.75, -3.0]]) { cyl(mPlastic, 0.02, 0.13, 0.6, p[0], 0.03, p[1], { seg: 10, col: '#e0541e' }); box(mPlastic, 0.34, 0.03, 0.34, p[0], 0, p[1], { col: '#e0541e' }); cyl(mPlastic, 0.07, 0.09, 0.1, p[0], 0.3, p[1], { seg: 10, col: '#f2f2f2' }); }

    { const tTomare = drawTex(256, 512, (g) => { g.clearRect(0, 0, 256, 512); g.fillStyle = '#ebe8de'; g.font = 'bold 150px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.scale(1, 1.25); ['止', 'ま', 'れ'].forEach((c, i) => g.fillText(c, 128, 68 + i * 134)); g.restore(); g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${R() * 0.6})`; g.fillRect(R() * 256, R() * 512, 2 + R() * 5, 2 + R() * 5); } });
      const mt = new THREE.MeshStandardMaterial({ map: tTomare, transparent: true, alphaTest: 0.3, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.2), mt); m.rotation.x = -PI / 2; m.position.set(6.1, ROAD_Y + 0.01, 6.9); m.receiveShadow = true; root.add(m);
      const tMan = drawTex(128, 128, (g) => { g.clearRect(0, 0, 128, 128); g.fillStyle = '#4a4744'; g.beginPath(); g.arc(64, 64, 62, 0, PI * 2); g.fill(); g.strokeStyle = '#2a2826'; g.lineWidth = 5; for (const r of [56, 40, 22]) { g.beginPath(); g.arc(64, 64, r, 0, PI * 2); g.stroke(); } for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(64 + Math.cos(k * PI / 6) * 22, 64 + Math.sin(k * PI / 6) * 22); g.lineTo(64 + Math.cos(k * PI / 6) * 56, 64 + Math.sin(k * PI / 6) * 56); g.stroke(); } });
      const mm = new THREE.MeshStandardMaterial({ map: tMan, transparent: true, alphaTest: 0.3, roughness: 0.6, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); for (const p of [[5.6, -8.5], [6.6, -41], [-9, 0.8], [18, -0.6]]) { const m2 = new THREE.Mesh(new THREE.CircleGeometry(0.33, 20), mm); m2.rotation.x = -PI / 2; m2.position.set(p[0], ROAD_Y + 0.012, p[1]); m2.receiveShadow = true; root.add(m2); } }
    // 踏切で電車を待つ人影(逆光で影絵になる。顔は作らない。opt.figure = false で消せる)
    if (opt.figure === true) { const fg = new THREE.Group(), mk = (geo, col, x, y, z, rx, rz) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 })); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz; m.castShadow = true; m.receiveShadow = true; fg.add(m); return m; };
      const navy = '#1c2746', skin = '#e6c2a6', hair = '#241a18', white = '#efede6';
      const lathe = (pts, col, y, sz) => { const m = mk(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 28), col, 0, y, 0); m.scale.z = sz || 1; m.material.side = THREE.DoubleSide; return m; };
      for (const s of [-1, 1]) { const leg = new THREE.Group(); leg.position.set(s * 0.068, 0, s * 0.015); leg.rotation.z = s * 0.02; fg.add(leg); const lm = (geo, col, y, z, rx) => { const m = mk(geo, col, 0, y, z || 0, rx); leg.add(m); return m; };
        lm(new THREE.LatheGeometry([[0.03, 0.26], [0.042, 0.36], [0.047, 0.44], [0.04, 0.5], [0.05, 0.6], [0.058, 0.7]].map(p => new THREE.Vector2(p[0], p[1])), 14), skin, 0); lm(new THREE.LatheGeometry([[0.03, 0.07], [0.033, 0.16], [0.043, 0.3], [0.046, 0.36]].map(p => new THREE.Vector2(p[0], p[1])), 14), navy, 0);
        lm(new THREE.CapsuleGeometry(0.036, 0.13, 4, 10), '#2c1e18', 0.04, 0.035, PI / 2).scale.y = 1;
        const arm = new THREE.Group(); arm.position.set(s * 0.165, 1.365, 0); arm.rotation.set(-0.3, 0, s * 0.2); fg.add(arm); const up = mk(new THREE.CapsuleGeometry(0.036, 0.2, 4, 10), white, 0, -0.13, 0); arm.add(up);
        const fore = new THREE.Group(); fore.position.set(0, -0.27, 0); fore.rotation.set(-0.5, 0, -s * 0.62); arm.add(fore); const fa = mk(new THREE.CapsuleGeometry(0.029, 0.2, 4, 10), skin, 0, -0.12, 0); fore.add(fa); const cuff = mk(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 10), white, 0, -0.01, 0); fore.add(cuff); }
      { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([0.275 - 0.16 * Math.pow(t, 0.75), 0.56 + t * 0.44]); } const sk = lathe(pts, navy, 0, 0.9); const p = sk.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const yy = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 16) * 0.04 * (1 - (yy - 0.56) / 0.44); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } sk.geometry.computeVertexNormals(); }
      lathe([[0.112, 0.98], [0.116, 1.06], [0.132, 1.2], [0.146, 1.3], [0.15, 1.36], [0.13, 1.41], [0.06, 1.445], [0.04, 1.5]], white, 0, 0.68);
      lathe([[0.155, 1.345], [0.154, 1.39], [0.11, 1.43], [0.06, 1.452]], navy, 0, 0.7); mk(new THREE.CylinderGeometry(0.036, 0.04, 0.07, 10), skin, 0, 1.5, 0); mk(new THREE.ConeGeometry(0.035, 0.12, 8), '#b8322a', 0, 1.31, 0.105, PI);
      const hd = mk(new THREE.SphereGeometry(0.104, 24, 16), skin, 0, 1.625, 0.008); hd.scale.set(0.94, 1.08, 1);
      const h1 = mk(new THREE.SphereGeometry(0.117, 24, 16, 0, PI * 2, 0, PI * 0.6), hair, 0, 1.64, -0.008); h1.scale.set(1, 1.05, 1.05);
      const bk = lathe([[0.004, 1.0], [0.075, 1.02], [0.105, 1.12], [0.118, 1.3], [0.122, 1.5], [0.118, 1.62], [0.1, 1.7]], hair, 0, 0.5); bk.position.z = -0.062; bk.geometry.translate(0, 0, 0);
      for (const s of [-1, 1]) { const sd = mk(new THREE.CapsuleGeometry(0.03, 0.2, 4, 8), hair, s * 0.098, 1.52, 0.03); sd.scale.z = 0.6; }
      const bag = mk(new THREE.BoxGeometry(0.36, 0.25, 0.08), '#4a3020', 0, 0.82, 0.15); mk(new THREE.BoxGeometry(0.36, 0.09, 0.085), '#3c2618', 0, 0.9, 0.152); mk(new THREE.TorusGeometry(0.07, 0.011, 6, 14, PI), '#3a2418', 0, 0.945, 0.15); fg.rotation.z = 0.0;
      fg.position.set(-4.7, 0.07, 1.5); fg.rotation.y = PI / 2 - 0.25; root.add(fg); dyn.figure = fg; }
    // ---------- 家(形・色・屋根を変えて建てる) ----------
    const WALLS = [[mPlaster, '#e2dac8'], [mPlaster, '#d8cab2'], [mSiding, '#d9d2c2'], [mSiding, '#b9c2c4'], [mWood, '#7d6046'], [mTin, '#7f97a6'], [mPlaster, '#d6c7ae'], [mSiding, '#e9e2d0'], [mWood, '#5e4838']];
    const ROOFS = [[mKawara, '#ffffff'], [mKawara, '#c9a48a'], [mKawara, '#8fa3c0'], [mSeam, '#5a6470'], [mSeam, '#7a4a3a'], [mSeam, '#3f5a4a'], [mTin, '#8a6a5a']];
    const cellUV = (cx, cy) => [cx / 2, 1 - (cy + 1) / 2, (cx + 1) / 2, 1 - cy / 2];
    function gableRoof(mat, col, w, d, top, pitch, ov) { const run = d / 2 + ov, a = Math.atan(pitch), L = run / Math.cos(a), cy = top + pitch * (d / 2 - ov) / 2 + 0.03;
      for (const s of [1, -1]) { box(mat, w + ov * 2, 0.09, L, 0, cy - 0.045, s * run / 2, { rx: s * a, col }); box(mWhite, w + ov * 2 + 0.04, 0.1, 0.09, 0, top - ov * pitch - 0.02, s * (run + 0.02), { col: '#cfcbc0' }); }
      box(mat, w + ov * 2 + 0.06, 0.13, 0.3, 0, top + pitch * d / 2 + 0.02, 0, { col }); return a; }
    function house(o) {
      const w = o.w, d = o.d, f = o.f || 1, h = f * 2.7 + 0.1, base = 0.38, top = base + h, wall = o.wall || pick(WALLS), roof = o.roof || pick(ROOFS), frame = o.frame || pick(['#3a3d44', '#e8e6e0', '#5a4636']), lod = !!o.lod, pitch = o.pitch || rr(0.38, 0.55), ov = 0.55;
      push(o.x, 0, o.z, o.ry || 0);
      box(mConc, w + 0.08, base, d + 0.08, 0, 0, 0); box(wall[0], w, h, d, 0, base, 0, { col: wall[1] });
      if (f === 2 && !lod) box(wall[0], w + 0.03, 0.12, d + 0.03, 0, base + 2.7, 0, { col: '#8a8478' });
      // 屋根(棟の向きを家ごとに変える)
      const rz = o.ridge === 'z'; push(0, 0, 0, rz ? PI / 2 : 0); const rw = rz ? d : w, rd = rz ? w : d;
      if (o.shed) { box(roof[0], rw + 1.0, 0.08, rd + 1.1, 0, top + 0.28, 0, { rx: 0.16, col: roof[1] }); }
      else { gableRoof(roof[0], roof[1], rw, rd, top, pitch, ov);
        for (const s of [1, -1]) { const sh = new THREE.Shape(); sh.moveTo(-rd / 2, 0); sh.lineTo(rd / 2, 0); sh.lineTo(0, pitch * rd / 2); const g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv, u0 = uvm(wall[0], 0), u1 = uvm(wall[0], 1); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / u0, uv.getY(i) / u1);
          add(wall[0], g, xf(s * rw / 2, top, 0, 0, s * PI / 2, 0), wall[1]); if (!lod) { box(mWood, 0.04, 0.16, rd / 2 / Math.cos(Math.atan(pitch)) + ov + 0.3, s * (rw / 2 + ov - 0.01), top + pitch * (rd / 2 - ov) / 2 - 0.12, (rd / 2 + ov) / 2, { rx: Math.atan(pitch), col: '#4a3a2e' }); box(mWood, 0.04, 0.16, rd / 2 / Math.cos(Math.atan(pitch)) + ov + 0.3, s * (rw / 2 + ov - 0.01), top + pitch * (rd / 2 - ov) / 2 - 0.12, -(rd / 2 + ov) / 2, { rx: -Math.atan(pitch), col: '#4a3a2e' }); } } }
      pop();
      // 壁ごとに窓・戸
      const sides = [[0, d / 2, 0, w], [w / 2, 0, PI / 2, d], [0, -d / 2, PI, w], [-w / 2, 0, -PI / 2, d]];
      sides.forEach((sd, si) => { push(sd[0], 0, sd[1], sd[2]); const len = sd[3];
        for (let fl = 0; fl < f; fl++) { const y0 = base + fl * 2.7; const nb = Math.max(1, Math.floor(len / (lod ? 3.6 : 2.6)));
          for (let b = 0; b < nb; b++) { const bx = -len / 2 + (b + 0.5) * len / nb; if (R() < (lod ? 0.35 : 0.16)) continue;
            if (si === 0 && fl === 0 && b === (o.doorBay || 0) % nb) { if (lod) continue; // 玄関
              box(mWood, 1.9, 2.2, 0.07, bx, y0, 0.02, { col: '#4a3a2e' }); plane(pick(mGlassLit), 1.66, 1.92, bx, y0 + 1.06, 0.062, { uv: cellUV(1, 1) }); box(mConc, 2.2, 0.14, 0.9, bx, 0.24 - 0.0, 0.45);
              box(roof[0], 2.5, 0.06, 1.1, bx, y0 + 2.34, 0.5, { rx: 0.22, col: roof[1] }); add(mLampWarm, new THREE.SphereGeometry(0.075, 10, 8), xf(bx + 1.1, y0 + 2.0, 0.12)); continue; }
            const big = !lod && fl === 0 && R() < 0.4, small = R() < 0.18, ww = small ? 0.7 : big ? 1.75 : rr(1.3, 1.7), wh = small ? 0.7 : big ? 1.85 : rr(0.95, 1.15), wy = y0 + (big ? 0.18 : small ? 1.5 : 0.95);
            const lit = R() < 0.5, gm = lit ? mGlassLit[(R() * 3.6) | 0] : mGlassDark, cell = cellUV(...pick([[0, 0], [0, 0], [1, 0], [0, 1], [0, 1]]));
            if (!lod) { box(mSteel, ww + 0.12, wh + 0.12, 0.07, bx, wy - 0.06, 0.02, { col: frame }); box(mSteel, ww + 0.2, 0.04, 0.12, bx, wy - 0.08, 0.05, { col: frame });
              if (R() < 0.4 && !small) box(mSteel, 0.55, wh + 0.1, 0.09, bx + ww / 2 + 0.36, wy - 0.05, 0.03, { col: '#b9b6ac' });
              if (R() < 0.45) box(roof[0], ww + 0.5, 0.04, 0.5, bx, wy + wh + 0.16, 0.24, { rx: 0.3, col: roof[1] });
              if (small) for (let k = 0; k < 5; k++) box(mSteel, 0.02, wh + 0.1, 0.02, bx - ww / 2 + (k + 0.5) * ww / 5, wy - 0.05, 0.1, { col: '#c9c9c4' }); }
            plane(gm, ww, wh, bx, wy + wh / 2, 0.062, { uv: cell }); } }
        if (!lod) { if (R() < 0.6) { const ax = rr(-len / 2 + 0.7, len / 2 - 0.7); box(mWhite, 0.8, 0.58, 0.3, ax, 0.1, 0.3, { col: '#dcdcd4' }); cyl(mDark, 0.2, 0.2, 0.02, ax - 0.12, 0.39, 0.455, { seg: 14, rx: PI / 2 }); beam(mWhite, 0.02, [ax + 0.3, 0.6, 0.12], [ax + 0.3, 2.3, 0.04], { col: '#dcdcd4' }); }
          cyl(mWhite, 0.035, 0.035, h - 0.1, len / 2 - 0.12, base, 0.06, { seg: 6, col: '#b0aca0' }); }
        pop(); });
      if (!lod) {
        if (f === 2 && R() < 0.75) { const bw = Math.min(w * 0.6, 4.2), bxx = rr(-(w - bw) / 2, (w - bw) / 2); box(mConc, bw, 0.12, 1.1, bxx, base + 2.62, d / 2 + 0.55); box(o.balc || mSiding, bw, 0.95, 0.05, bxx, base + 2.74, d / 2 + 1.08, { col: pick(['#d9d4c6', '#8a8f96', '#b9a184']) });
          for (const s of [-1, 1]) box(o.balc || mSiding, 0.05, 0.95, 1.1, bxx + s * bw / 2, base + 2.74, d / 2 + 0.55, { col: '#c9c4b6' }); beam(mSteel, 0.014, [bxx - bw / 2 + 0.1, base + 4.55, d / 2 + 0.85], [bxx + bw / 2 - 0.1, base + 4.55, d / 2 + 0.85]);
          if (R() < 0.7) for (let k = 0; k < 3 + R() * 3; k++) box(mPlastic, rr(0.35, 0.7), rr(0.5, 0.8), 0.02, bxx - bw / 2 + 0.5 + k * 0.75, base + 3.7 + R() * 0.1, d / 2 + 0.85, { col: pick(['#f2f2ee', '#f2f2ee', '#9ab6d0', '#e8c8c0', '#d8d8a8']) }); }
        if (R() < 0.6) { const ax = rr(-w / 3, w / 3), ay = top + pitch * (rz ? w : d) / 2; cyl(mSteel, 0.015, 0.015, 2.2, ax, ay, 0, { seg: 5 }); beam(mSteel, 0.01, [ax - 0.7, ay + 2.0, 0], [ax + 0.7, ay + 2.0, 0]); for (let k = 0; k < 6; k++) beam(mSteel, 0.006, [ax - 0.6 + k * 0.24, ay + 2.0, -0.3 + k * 0.03], [ax - 0.6 + k * 0.24, ay + 2.0, 0.3 - k * 0.03], { seg: 3 }); }
        // 塀(ブロック塀か生け垣)
        if (o.fence !== false) { const fz = d / 2 + (o.yard || 2.2), gx = rr(-w / 4, w / 4), fl = w + 2.4;
          if (o.fence === 'hedge') { hedge(-fl / 2, gx - 0.9, fz); hedge(gx + 0.9, fl / 2, fz); }
          else { const hh = 1.2; for (const sg of [[-fl / 2, gx - 0.9], [gx + 0.9, fl / 2]]) { const L = sg[1] - sg[0]; box(mBlock, L, hh, 0.12, (sg[0] + sg[1]) / 2, 0, fz); box(mConc, L + 0.04, 0.05, 0.18, (sg[0] + sg[1]) / 2, hh, fz, { col: '#b8b4a8' }); }
            for (const s of [-0.9, 0.9]) { box(mBlock, 0.3, 1.45, 0.3, gx + s, 0, fz); box(mConc, 0.36, 0.06, 0.36, gx + s, 1.45, fz); } add(mLampWarm, new THREE.BoxGeometry(0.16, 0.2, 0.06), xf(gx + 0.9, 1.15, fz + 0.16));
            box(mBlock, 0.12, hh, o.yard || 2.2, -fl / 2 + 0.06, 0, d / 2 + (o.yard || 2.2) / 2); box(mBlock, 0.12, hh, o.yard || 2.2, fl / 2 - 0.06, 0, d / 2 + (o.yard || 2.2) / 2); } }
      }
      if (!lod && o.wing !== false && R() < 0.6) { const ww = rr(2.6, 3.6), wd = rr(3.2, Math.min(d - 0.6, 4.6)), sx3 = R() < 0.5 ? -1 : 1, cx3 = sx3 * (w / 2 + ww / 2), cz3 = rr(-(d - wd) / 2, (d - wd) / 2); box(mConc, ww + 0.06, base, wd + 0.06, cx3, 0, cz3); box(wall[0], ww, 2.5, wd, cx3, base, cz3, { col: wall[1] }); box(roof[0], ww + 0.5, 0.08, wd + 0.9, cx3 + sx3 * 0.1, base + 2.62, cz3, { rz: -sx3 * 0.22, col: roof[1] });
        box(mSteel, 1.42, 1.02, 0.07, cx3, base + 0.94, cz3 + wd / 2 + 0.02, { col: frame }); plane(mGlassLit[1], 1.3, 0.9, cx3, base + 1.45, cz3 + wd / 2 + 0.062, { uv: cellUV(1, 0) }); blocks.push([o.x - w - 4, o.x + w + 4, o.z - d, o.z + d]); }
      if (!lod) { // ガスのボンベ・植木鉢・物置
        if (R() < 0.75) { const gx = rr(-w / 2 + 0.6, w / 2 - 0.9); for (const k of [0, 0.36]) { cyl(mSteel, 0.14, 0.15, 0.95, gx + k, base * 0.2, -d / 2 - 0.2, { seg: 12, col: '#aab0b4' }); cyl(mSteel, 0.06, 0.12, 0.12, gx + k, base * 0.2 + 0.95, -d / 2 - 0.2, { seg: 10, col: '#8a9094' }); } box(mConc, 0.8, 0.06, 0.4, gx + 0.18, 0, -d / 2 - 0.2); }
        const np = 2 + (R() * 4 | 0); for (let k = 0; k < np; k++) { const px2 = rr(-w / 2 + 0.3, w / 2 - 0.3), pz2 = d / 2 + rr(0.35, 0.7), pr = rr(0.1, 0.17); cyl(mPlastic, pr, pr * 0.75, pr * 1.5, px2, 0, pz2, { seg: 10, col: pick(['#a8553a', '#8a4a34', '#d8d2c4', '#5a6a7a']) }); blob(px2, pr * 1.5 + pr * 1.3, pz2, pr * 1.7, pick(GREENS), 14); }
        if (R() < 0.4) { const sx2 = (R() < 0.5 ? -1 : 1) * (w / 2 + 0.95); box(mSeam, 1.5, 1.85, 0.9, sx2, 0.05, -d / 2 + 0.6, { col: pick(['#b9c0c4', '#8a9a8a', '#c9c0a8']) }); box(mSteel, 1.6, 0.05, 1.0, sx2, 1.9, -d / 2 + 0.6, { col: '#7a8084' }); box(mDark, 0.02, 1.6, 0.03, sx2, 0.15, -d / 2 + 1.06, { col: '#5a6064' }); }
        box(mConc, w + 0.5, 0.02, 0.5, 0, 0.012, d / 2 + 0.3, { col: '#9a968c' }); }
      const hw = (Math.abs(Math.sin(o.ry || 0)) > 0.7 ? d : w) / 2 + 1.4, hd = (Math.abs(Math.sin(o.ry || 0)) > 0.7 ? w : d) / 2 + 1.4 + (o.fence !== false && !lod ? 1.6 : 0); blocks.push([o.x - hw, o.x + hw, o.z - hd, o.z + hd]);
      pop();
    }
    // 木(幹 + 葉のかたまり + 葉の板)と生け垣
    const cards = [], cardCols = [];
    function blob(x, y, z, r, col, n) { const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const ax = p.getX(i) / r, ay = p.getY(i) / r, az = p.getZ(i) / r, k = 0.62 + fnoise(ax * 1.9 + x * 0.7 + az * 1.3, ay * 1.9 + z * 0.7 - az * 0.9) * 0.75; p.setXYZ(i, p.getX(i) * k * 0.86, p.getY(i) * k * 0.7, p.getZ(i) * k * 0.86); } { const nn = g.attributes.normal, v = new V3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize(); nn.setXYZ(i, v.x, v.y, v.z); } }
      add(mFoliage, g, xf(x, y, z), '#' + new C(col).multiplyScalar(0.42).getHexString());
      const base = new C(col), wp = new V3(x, y, z).applyMatrix4(cur), q = new THREE.Quaternion(), zax = new V3(0, 0, 1);
      for (let i = 0; i < n; i++) { const u = R() * 2 - 1, th = R() * PI * 2, s = Math.sqrt(1 - u * u), dir = new V3(s * Math.cos(th), u * 0.85 + 0.12, s * Math.sin(th)).normalize(), rad = r * rr(0.6, 1.25), sc = r * rr(0.3, 0.5);
        q.setFromUnitVectors(zax, dir.clone().add(new V3(sp() * 0.5, 0.25, sp() * 0.5)).normalize()); cards.push(new M4().compose(new V3(wp.x + dir.x * rad, wp.y + dir.y * rad * 0.85, wp.z + dir.z * rad), q, new V3(sc, sc, sc)));
        const k = 0.55 + (dir.y * 0.5 + 0.5) * 0.45 + R() * 0.25; cardCols.push(base.r * k, base.g * k * (0.95 + R() * 0.1), base.b * k * 0.9); } }
    const GREENS = ['#4f7a34', '#5c8a3a', '#3f6a30', '#6a8f3e', '#4a7440', '#7a8f3a'];
    function tree(x, z, hgt, o) { o = o || {}; const col = o.col || pick(GREENS), tall = o.tall, lod = o.lod, tr = hgt * (tall ? 0.035 : 0.06), th = hgt * (tall ? 0.5 : 0.42), lean = sp() * 0.1;
      cyl(mWood, tr * 0.62, tr * 1.25, th, x, 0, z, { seg: 9, col: '#4a3a2c', rz: lean }); cyl(mWood, tr * 1.25, tr * 1.7, hgt * 0.05, x, 0, z, { seg: 9, col: '#43352a' });
      const nb = lod ? 6 : tall ? 9 : 13, cr = hgt * (tall ? 0.2 : 0.34), tx = x - Math.sin(lean) * th;
      for (let i = 0; i < nb; i++) { const t = i / (nb - 1), a = i * 2.4 + R(), off = tall ? cr * 0.3 * R() : cr * Math.sqrt(0.08 + R() * 0.92) * (i ? 1 : 0), y = tall ? hgt * (0.36 + t * 0.62) : hgt * (0.56 + R() * 0.36) - off * 0.25, r = tall ? cr * (1.05 - t * 0.7) : cr * rr(0.42, 0.72), bx = tx + Math.cos(a) * off, bz = z + Math.sin(a) * off;
        if (!lod && !tall && i) beam(mWood, tr * 0.16, [tx, th * 0.92, z], [bx, y - r * 0.2, bz], { r2: tr * 0.4, col: '#4a3a2c', seg: 5 });
        blob(bx, y, bz, r, col, lod ? 26 : 110); }
      blocks.push([x - 0.5, x + 0.5, z - 0.5, z + 0.5]); }
    function hedge(xa, xb, z) { const L = xb - xa; if (L < 0.6) return; box(mFoliage, L, 1.05, 0.55, (xa + xb) / 2, 0, z, { col: '#2c4a24' }); const wp = new V3(), q = new THREE.Quaternion(), zax = new V3(0, 0, 1), base = new C('#4c7a36');
      for (let i = 0; i < L * 44; i++) { const fx = xa + R() * L, face = R(); let pos, dir; if (face < 0.4) { pos = [fx, 0.15 + R() * 0.95, z + 0.3]; dir = new V3(sp() * 0.6, 0.3, 1); } else if (face < 0.8) { pos = [fx, 0.15 + R() * 0.95, z - 0.3]; dir = new V3(sp() * 0.6, 0.3, -1); } else { pos = [fx, 1.1, z + sp() * 0.5]; dir = new V3(sp() * 0.6, 1, sp() * 0.6); }
        wp.set(pos[0], pos[1], pos[2]).applyMatrix4(cur); q.setFromUnitVectors(zax, dir.transformDirection(cur).normalize()); const sc = rr(0.22, 0.36); cards.push(new M4().compose(wp.clone(), q, new V3(sc, sc, sc))); const k = 0.65 + R() * 0.5; cardCols.push(base.r * k, base.g * k, base.b * k); } }

    // 家の置き場所。左(ホームの裏)は日の当たる側、右の奥は田んぼの向こう
    const H = (x, z, w, d, f, ry, o) => house(Object.assign({ x, z, w, d, f, ry }, o || {}));
    H(-12.5, -9.4, 7.2, 6.2, 2, 0, { wall: WALLS[0], roof: ROOFS[0], yard: 2.0, doorBay: 1 }); H(-22.5, -10, 8.6, 6.8, 1, 0, { wall: WALLS[4], roof: ROOFS[1], ridge: 'x', fence: 'hedge' }); H(-33, -9.6, 7, 6.4, 2, 0, { wall: WALLS[3], roof: ROOFS[3], ridge: 'z' });
    H(-14.2, -23, 6.4, 7.6, 2, PI / 2, { wall: WALLS[2], roof: ROOFS[2], ridge: 'z', fence: false }); H(-14.8, -36, 7.4, 6.4, 1, PI / 2, { wall: WALLS[6], roof: ROOFS[0], fence: false }); H(-14.4, -48.5, 6.6, 7, 2, PI / 2, { wall: WALLS[7], roof: ROOFS[4], fence: false });
    H(-24, -27, 8, 6.6, 2, 0, { wall: WALLS[1], roof: ROOFS[5], ridge: 'x' }); H(-25, -44, 9, 7, 1, 0, { wall: WALLS[8], roof: ROOFS[0], fence: 'hedge' }); H(-37, -30, 7, 7, 2, PI / 2, { wall: WALLS[0], roof: ROOFS[2] }); H(-38, -47, 8, 6, 1, 0, { wall: WALLS[5], roof: ROOFS[6], shed: true });
    H(-13, 11.5, 7.6, 6.4, 2, PI, { wall: WALLS[7], roof: ROOFS[1], yard: 2.2 }); H(-24.5, 12, 8.4, 6.6, 1, PI, { wall: WALLS[2], roof: ROOFS[0], fence: 'hedge' }); H(-11.8, 26, 6.6, 7.2, 2, PI / 2, { wall: WALLS[4], roof: ROOFS[3], fence: false });
    H(15.5, 11.2, 8, 6.6, 2, PI, { wall: WALLS[1], roof: ROOFS[2], yard: 2.0 }); H(27, 11.6, 7.2, 6.4, 1, PI, { wall: WALLS[6], roof: ROOFS[4] }); H(14.6, 25, 7, 7.4, 2, -PI / 2, { wall: WALLS[3], roof: ROOFS[0], fence: false }); H(13.8, 40, 6.6, 6.6, 1, -PI / 2, { wall: WALLS[8], roof: ROOFS[5], fence: false });
    H(24, -8.6, 7.4, 6.2, 2, 0, { wall: WALLS[7], roof: ROOFS[0], yard: 1.9 }); H(35, -8.4, 8.2, 6.4, 1, 0, { wall: WALLS[4], roof: ROOFS[1], fence: 'hedge' }); H(46.5, -8.8, 7, 6.6, 2, 0, { wall: WALLS[2], roof: ROOFS[3], ridge: 'z' });
    const sunLane = (x, z) => z < -55 && x > -z * 0.08 - 14 && x < -z * 0.46 + 16;
    // 遠くの家(作りを省いた形)
    for (let i = 0; i < 190; i++) { let x, z; const zone = R(); if (zone < 0.25) { x = rr(4, 190); z = rr(-260, -66); } else if (zone < 0.55) { x = rr(-220, -44); z = rr(-240, 60); } else if (zone < 0.75) { x = rr(-60, -14); z = rr(-240, -60); } else { x = rr(-160, 190); z = rr(46, 230); }
      if (Math.abs(x) < 9 || (x > 3 && x < 10) || !free(x, z) || sunLane(x, z)) continue; house({ x, z, w: rr(6, 9.5), d: rr(5.5, 7.5), f: R() < 0.55 ? 2 : 1, ry: pick([0, PI / 2, PI, -PI / 2]) + sp() * 0.1, ridge: R() < 0.5 ? 'x' : 'z', lod: true, fence: false }); }
    // 木
    for (const t of [[-19.5, -16.5, 7], [-30, -19, 9], [-18, -41, 6.5], [-31, -38, 8.5, 1], [-44, -12, 10], [-19, 18.5, 7.5], [-32, 20, 9, 1], [21, 19, 8], [33, 21, 7], [20.5, -12.6, 5.5], [41, -12.4, 6.5], [64, -20, 7], [70, -4, 8], [-46, -34, 11, 1], [-45, -52, 9]]) tree(t[0], t[1], t[2], { tall: !!t[3] });
    for (let i = 0; i < 230; i++) { const zone = R(); let x, z; if (zone < 0.4) { x = rr(-300, 300); z = rr(-380, -100); } else if (zone < 0.7) { x = rr(-300, -50); z = rr(-110, 220); } else { x = rr(62, 300); z = rr(-110, 220); } if (!free(x, z) || Math.abs(x) < 6 || sunLane(x, z)) continue; tree(x, z, rr(7, 12), { lod: true }); }

    // ---------- 草・すすき・稲(たくさん並べる。風でゆれる) ----------
    const uTime = { value: 0 }, uBack = { value: new C(0, 0, 0) };
    function sway(mat, amt) { mat.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.uniforms.uBack = uBack;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3][0] * 0.6 + instanceMatrix[3][2] * 0.8; float sw = position.y * position.y * ${amt.toFixed(3)};
        transformed.x += (sin(uTime * 1.5 + ph) + sin(uTime * 2.7 + ph * 1.7) * 0.4) * sw; transformed.z += cos(uTime * 1.2 + ph * 1.3) * sw * 0.6;
        #endif`);
      sh.fragmentShader = 'uniform vec3 uBack;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uBack * diffuseColor.rgb;'); }; }
    function bladeGeo(nb, spread, lean, wid) { const pos = [], nor = [], col = [], uv = [];
      for (let b = 0; b < nb; b++) { const a = b / nb * PI * 2 + R(), bx = Math.cos(a) * spread * R(), bz = Math.sin(a) * spread * R(), hh = 0.6 + R() * 0.4, lx = Math.cos(a) * lean * (0.4 + R()), lz = Math.sin(a) * lean * (0.4 + R()), px2 = -Math.sin(a) * wid, pz2 = Math.cos(a) * wid;
        const P = (t, s) => [bx + lx * t * t + px2 * s * (1 - t * 0.85), hh * t, bz + lz * t * t + pz2 * s * (1 - t * 0.85)];
        for (const seg of [[0, 0.5], [0.5, 1]]) { const q = [P(seg[0], -1), P(seg[0], 1), P(seg[1], -1), P(seg[1], 1)]; for (const k of [0, 1, 2, 1, 3, 2]) { pos.push(...q[k]); nor.push(lx * 0.3, 1, lz * 0.3); const t = k < 2 ? seg[0] : seg[1], c = 0.45 + t * 0.6; col.push(c, c, c); uv.push(0, t); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g; }
    function instanced(geo, mat, list, colors) { const im = new THREE.InstancedMesh(geo, mat, list.length), c = new C(); for (let i = 0; i < list.length; i++) { im.setMatrixAt(i, list[i]); im.setColorAt(i, c.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2])); } im.receiveShadow = true; im.castShadow = false; im.instanceMatrix.needsUpdate = true; root.add(im); return im; }
    {
      const list = [], cols = [], q = new THREE.Quaternion(), m = (x, z, hgt, c, wd) => { q.setFromAxisAngle(Yax, R() * PI * 2); list.push(new M4().compose(new V3(x, 0.01, z), q, new V3(wd || hgt * 1.1, hgt, wd || hgt * 1.1))); cols.push(c[0], c[1], c[2]); };
      const gc = () => { const k = 0.65 + R() * 0.45, dry = R(); return dry < 0.35 ? [0.34 * k, 0.31 * k, 0.13 * k] : [0.17 * k, 0.26 * k, 0.09 * k]; };
      const N = Math.round(52000 * opt.grass);
      for (let i = 0; i < N; i++) { let x, z; const zone = R(); if (zone < 0.24) { x = (R() < 0.5 ? -1 : 1) * rr(2.35, 3.9); z = rr(-160, 70); } else if (zone < 0.38) { x = pick([3.85, 8.3, 9.3, 9.9]) + sp() * 0.5; z = rr(-130, 60); } else if (zone < 0.5) { x = rr(-70, 70); z = pick([-2.9, 2.9]) + sp() * 0.6 + (R() < 0.5 ? 0.3 : -0.3); if (Math.abs(x) < 3.7) continue; }
        else if (zone < 0.78) { x = rr(-26, 30); z = rr(-60, 30); if (fnoise(x * 0.3, z * 0.3) < 0.4) continue; } else { x = rr(-62, 72); z = rr(-135, 48); if (fnoise(x * 0.16, z * 0.16) < 0.45) continue; }
        if (zone >= 0.24 && !free(x, z)) continue; if (zone < 0.24 && Math.abs(z) < 3.2) continue; if (zone < 0.24 && x < 0 && z < PZ1 + 7.8 && z > PZ0 && x < PXE + 0.4) continue; m(x, z, rr(0.22, 0.6), gc()); }
      for (let x = FX0 + 0.3; x < FX1 - 0.2; x += 0.34) for (let z = FZ0 + 0.3; z < FZ1 - 0.2; z += 0.31) { const k = 0.75 + R() * 0.4; m(x + sp() * 0.06, z + sp() * 0.08, rr(0.62, 0.8), [0.5 * k, 0.37 * k, 0.1 * k], 0.5); }
      const gm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); sway(gm, 0.1); dyn.grass = [0, 1, 2].map(v => { const l2 = list.filter((_, i) => i % 3 === v), c2 = []; for (let i = v; i < list.length; i += 3) c2.push(cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2]); return instanced(bladeGeo(8 + v * 3, 0.14 + v * 0.05, 0.25 + v * 0.14, 0.017 + v * 0.004), gm, l2, c2); });
      // すすき
      const sl = [], sc = [];
      for (let i = 0; i < 300 * opt.grass; i++) { let x, z; const zone = R(); if (zone < 0.5) { x = (R() < 0.5 ? -1 : 1) * rr(2.7, 3.7); z = rr(-150, 60); if (Math.abs(z) < 3.6 || (x < 0 && z < PZ1 + 8 && z > PZ0)) continue; } else if (zone < 0.8) { x = rr(9.4, 10.3); z = rr(-120, -12); } else { x = rr(-60, 70); z = rr(-120, 45); if (!free(x, z)) continue; }
        if (z > 3.5 && Math.abs(x) < 7) continue; q.setFromAxisAngle(Yax, R() * PI * 2); const hgt = rr(1.0, 1.7); sl.push(new M4().compose(new V3(x, 0, z), q, new V3(hgt * 0.8, hgt, hgt * 0.8))); const k = 0.6 + R() * 0.35; sc.push(0.4 * k, 0.35 * k, 0.18 * k); }
      const sg = bladeGeo(13, 0.1, 0.6, 0.009), plume = bladeGeo(7, 0.06, 0.45, 0.022); { const p = plume.attributes.position, c2 = plume.attributes.color; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.55) p.setXYZ(i, p.getX(i) * 0.2, y, p.getZ(i) * 0.2); c2.setXYZ(i, y < 0.55 ? 0.6 : 1.2, y < 0.55 ? 0.55 : 1.08, y < 0.55 ? 0.35 : 0.8); } }
      const sm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); sway(sm, 0.16); dyn.susuki = instanced(THREE.BufferGeometryUtils.mergeGeometries([sg, plume]), sm, sl, sc);
    }

    // ---------- 山(霞む稜線を 3 重に) ----------
    {
      const sunAz = Math.atan2(0.225, 0.96);
      [[430, 30, 5.0, '#34503a'], [620, 62, 3.6, '#3f5a48'], [900, 105, 2.6, '#4a6258'], [1350, 150, 1.9, '#566a6a']].forEach((L, li) => { const n = 360, pos = [], idx = [], mc = [], muv = []; for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, az = Math.atan2(Math.sin(a), -Math.cos(a)); let da = Math.abs(az - sunAz); const dip = 0.28 + 0.72 * Math.min(1, da / 0.6);
        const ca = Math.cos(a), sa = Math.sin(a), hh = L[1] * dip * (0.25 + 1.0 * fnoise(ca * L[2] + li * 7.7, sa * L[2] + li * 3.1) + 0.22 * vnoise(ca * L[2] * 5 + 1.1, sa * L[2] * 5 + li) + 0.07 * vnoise(ca * L[2] * 19, sa * L[2] * 19)); const x = Math.sin(a) * L[0], z = -Math.cos(a) * L[0]; pos.push(x, -6, z, x * 0.985, hh, z * 0.985); muv.push(i / n * 90, 0, i / n * 90, hh / 40); { const k = 0.75 + vnoise(ca * 40, sa * 40) * 0.35; mc.push(1.12, 1.1, 1.0, k, k, k * 1.02); } if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(muv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: new C(L[3]).multiplyScalar(2.2), map: tGrass, side: THREE.DoubleSide, vertexColors: true })); root.add(m); });
    }

    // ---------- まとめて形にする ----------
    for (const [mat, list] of bins) { const g = THREE.BufferGeometryUtils.mergeGeometries(list, false); const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mat.userData.cast !== false; mesh.receiveShadow = true; root.add(mesh); }
    { // 葉の板
      const mat = new THREE.MeshStandardMaterial({ map: tLeaf, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, vertexColors: false }); sway(mat, 0.0); const im = instanced(new THREE.PlaneGeometry(1.6, 1.6), mat, cards, cardCols); im.castShadow = true; dyn.cards = im; }
    { // 電線(たるみはカテナリー曲線)。細すぎて影に写らないので、影だけを落とす太い線を別に持つ
      const gs = [], sh = []; for (const w of wires) { const near = Math.abs((w[0][2] + w[1][2]) / 2 + 20) < 150; const pts = wirePts(w[0], w[1], w[2], near ? 16 : 8); const cv = new THREE.CatmullRomCurve3(pts); gs.push(new THREE.TubeGeometry(cv, near ? 16 : 8, w[3], 4, false).toNonIndexed()); if (near && w[3] > 0.01) sh.push(new THREE.TubeGeometry(cv, 12, 0.03, 3, false).toNonIndexed()); }
      const wm = new THREE.Mesh(THREE.BufferGeometryUtils.mergeGeometries(gs, false), mWire); wm.castShadow = false; root.add(wm);
      const sm = new THREE.Mesh(THREE.BufferGeometryUtils.mergeGeometries(sh, false), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); sm.castShadow = true; root.add(sm); }

    // ---------- 電車(架空の 2 両) ----------
    const train = new THREE.Group(); train.visible = false; root.add(train);
    {
      const CL = 18.6, CW = 2.8, CH = 2.45, FLOOR = RAIL_Y + 0.78;
      const side = (em) => drawTex(2048, 256, (g, w, h) => { const ppm = w / CL; g.fillStyle = em ? '#000' : '#e4dcc6'; g.fillRect(0, 0, w, h); if (!em) { g.fillStyle = '#1d6f6c'; g.fillRect(0, 160, w, 76); g.fillStyle = '#f0ead8'; g.fillRect(0, 154, w, 6); for (let k = 0; k < 420; k++) { g.fillStyle = 'rgba(60,54,44,0.5)'; g.beginPath(); g.arc(k * w / 420, 12, 1.3, 0, PI * 2); g.fill(); g.beginPath(); g.arc(k * w / 420, 150, 1.3, 0, PI * 2); g.fill(); } g.fillStyle = '#1d6f6c'; g.fillRect(0, 168, w, 30); g.fillStyle = '#e8a23a'; g.fillRect(0, 198, w, 7); g.fillStyle = '#5a5d62'; g.fillRect(0, 236, w, 20); g.fillStyle = 'rgba(0,0,0,0.1)'; for (let k = 0; k < 24; k++) g.fillRect(k * w / 24, 0, 2, h); for (let k = 0; k < 90; k++) { const x = R() * w, gr = g.createLinearGradient(0, 0, 0, 200 + R() * 56); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, `rgba(60,50,40,${0.05 + R() * 0.16})`); g.fillStyle = gr; g.fillRect(x, 0, 4 + R() * 14, h); } g.fillStyle = 'rgba(40,36,30,0.25)'; g.fillRect(0, 224, w, 12); g.fillStyle = '#2a2d32'; g.font = 'bold 22px ' + FONT; g.fillText('ユ 204', 1880, 226); }
        const win = (x, ww, y, hh) => { g.fillStyle = em ? '#cdb98e' : '#1a2028'; g.fillRect(x, y, ww, hh); if (em) { g.save(); g.beginPath(); g.rect(x, y, ww, hh); g.clip(); g.filter = 'blur(3px)'; g.fillStyle = '#0e1630'; for (let k = 0, xx = x + 6; xx < x + ww; k++) { const wd2 = 30 + R() * 40; g.fillRect(xx, y + 22, wd2, hh * 0.36); xx += wd2 + 8 + R() * 14; } g.fillStyle = '#4f8a84'; g.fillRect(x, y + hh * 0.66, ww, hh * 0.34); g.fillStyle = '#e8e4d8'; for (let k = 0; k < ww / 20; k++) { g.beginPath(); g.arc(x + 10 + k * 20, y + 20, 3.5, 0, PI * 2); g.fill(); } g.save(); g.beginPath(); g.rect(x, y, ww, hh); g.clip(); g.filter = 'blur(2.5px)'; g.fillStyle = 'rgba(60,44,30,0.6)'; for (let k = 0; k < ww / 40; k++) if (R() < 0.3) { const px2 = x + 14 + k * 40 + R() * 10; g.beginPath(); g.arc(px2, y + hh * 0.56, 7, 0, PI * 2); g.fill(); g.fillRect(px2 - 10, y + hh * 0.64, 20, hh * 0.4); } g.fillStyle = 'rgba(80,70,60,0.5)'; for (let k = 1; k < ww / 22; k++) g.fillRect(x + k * 22, y + 8, 1.5, 12); g.filter = 'none'; g.restore(); g.filter = 'none'; g.restore(); g.fillStyle = '#000'; g.fillRect(x + ww / 2 - 3, y, 6, hh); g.strokeStyle = '#000'; g.lineWidth = 5; g.strokeRect(x, y, ww, hh); } else { g.strokeStyle = '#8a8d92'; g.lineWidth = 3; g.strokeRect(x, y, ww, hh); const gr = g.createLinearGradient(x, y, x + ww, y + hh); gr.addColorStop(0, 'rgba(160,190,220,0.35)'); gr.addColorStop(0.6, 'rgba(160,190,220,0)'); g.fillStyle = gr; g.fillRect(x, y, ww, hh); } };
        for (const dx of [3.1, 9.3, 15.5]) { const x = dx * ppm; if (!em) { g.fillStyle = '#d6cfba'; g.fillRect(x - 72, 22, 144, 214); g.strokeStyle = '#6a6a66'; g.lineWidth = 2; g.strokeRect(x - 72, 22, 144, 214); g.beginPath(); g.moveTo(x, 22); g.lineTo(x, 236); g.stroke(); } win(x - 60, 50, 56, 84); win(x + 10, 50, 56, 84); }
        for (const wx of [0.5, 5.1, 6.9, 11.3, 13.1, 17.0]) win(wx * ppm - 0, 1.45 * ppm, 60, 88); });
      const front = (em, tail) => drawTex(512, 512, (g, w, h) => { g.fillStyle = em ? '#000' : '#e9e3d0'; g.fillRect(0, 0, w, h); if (!em) { g.fillStyle = '#1d7a76'; g.fillRect(0, 330, w, 70); g.fillStyle = '#e8a23a'; g.fillRect(0, 400, w, 14); g.fillStyle = '#4a4d52'; g.fillRect(0, 470, w, 42); g.fillStyle = '#14181e'; g.fillRect(40, 110, 180, 180); g.fillRect(292, 110, 180, 180); g.fillStyle = '#d6cfba'; g.fillRect(226, 70, 60, 400); g.fillStyle = '#14181e'; g.fillRect(234, 110, 44, 150); g.fillStyle = '#111'; g.fillRect(150, 28, 212, 50); }
        g.fillStyle = em ? '#ffb040' : '#e89a30'; g.font = 'bold 36px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ふつう', 256, 54);
        for (const x of [78, 434]) { g.fillStyle = em ? (tail ? '#110' : '#fffbe8') : '#f4f0dc'; g.beginPath(); g.arc(x, 436, 24, 0, PI * 2); g.fill(); g.fillStyle = em ? (tail ? '#ff2010' : '#100') : '#7a1410'; g.beginPath(); g.arc(x + (x < 256 ? 52 : -52), 436, 14, 0, PI * 2); g.fill(); } if (em) { for (const x0 of [44, 296]) { const gr = g.createLinearGradient(0, 114, 0, 286); gr.addColorStop(0, '#3a3424'); gr.addColorStop(1, '#0c0c10'); g.fillStyle = gr; g.fillRect(x0, 114, 172, 172); } g.fillStyle = '#16140f'; g.beginPath(); g.arc(380, 250, 30, 0, PI * 2); g.fill(); g.fillRect(346, 262, 68, 30); } });
      const mSide = new THREE.MeshStandardMaterial({ map: side(false), emissiveMap: side(true), emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.45 });
      const mFront = new THREE.MeshStandardMaterial({ map: front(false), emissiveMap: front(true), emissive: '#ffffff', emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.2 });
      const mBody = new THREE.MeshStandardMaterial({ color: '#cfc9b6', roughness: 0.5, metalness: 0.2 }), mUnder = new THREE.MeshStandardMaterial({ color: '#5a5c62', roughness: 0.75, metalness: 0.2, emissive: '#20242c', emissiveIntensity: 0.5 });
      const mTail = new THREE.MeshStandardMaterial({ map: mFront.map, emissiveMap: front(true, true), emissive: '#ffffff', emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.2 });
      dyn.trainMats = [mSide, mFront];
      for (const s of [-1, 1]) { const car = new THREE.Group(); car.position.z = s * (CL / 2 + 0.25); if (s > 0) car.rotation.y = PI;
        const body = new THREE.Mesh(new THREE.BoxGeometry(CW, CH, CL), [mSide, mSide, mBody, mUnder, mBody, s > 0 ? mFront : mTail]); body.position.y = FLOOR + CH / 2; car.add(body);
        const roofG = new THREE.CylinderGeometry(CW / 2, CW / 2, CL - 0.02, 24, 1); roofG.rotateX(PI / 2); roofG.scale(0.995, 0.24, 1); const roof = new THREE.Mesh(roofG, mBody); roof.position.y = FLOOR + CH; car.add(roof);
        for (const z of [-5.4, 5.4]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.5, 3.0), mUnder); b.position.set(0, RAIL_Y + 0.36, z); car.add(b); for (const wz of [-0.95, 0.95]) for (const wx of [-0.5335, 0.5335]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16), mUnder); wh.rotation.z = PI / 2; wh.position.set(wx, RAIL_Y + 0.4, z + wz); car.add(wh); } }
        for (const ez of [-2.4, -0.6, 1.0, 2.6]) for (const ex of [-0.85, 0.85]) { const ub = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42 + (ez + 3) * 0.03, 1.3), mUnder); ub.position.set(ex, FLOOR - 0.27, ez); car.add(ub); }
        const mTrim = new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.4, metalness: 0.6 });
        for (const sx of [-1, 1]) { const gt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, CL), mTrim); gt.position.set(sx * (CW / 2 + 0.01), FLOOR + CH - 0.03, 0); car.add(gt); const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, CL), mTrim); bl.position.set(sx * (CW / 2 + 0.008), FLOOR + 0.82, 0); car.add(bl);
          for (const dz of [3.1, 9.3, 15.5]) for (const e of [-0.68, 0.68]) { const df = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.95, 0.05), mTrim); df.position.set(sx * (CW / 2 + 0.01), FLOOR + 1.12, -sx * (dz - CL / 2) + e); car.add(df); }
          { const gs = [], fr = (zc, ww, y0, hh) => { for (const e of [-ww / 2, ww / 2]) { const b = new THREE.BoxGeometry(0.03, hh + 0.05, 0.045); b.translate(0, y0 + hh / 2, zc + e); gs.push(b); } for (const yy of [y0, y0 + hh]) { const b = new THREE.BoxGeometry(0.03, 0.045, ww + 0.045); b.translate(0, yy, zc); gs.push(b); } const b = new THREE.BoxGeometry(0.02, hh, 0.03); b.translate(0, y0 + hh / 2, zc); gs.push(b); };
            for (const wx of [0.5, 5.1, 6.9, 11.3, 13.1, 17.0]) fr(-sx * (wx + 0.725 - CL / 2), 1.45, 0.92, 0.84); const fm = new THREE.Mesh(THREE.BufferGeometryUtils.mergeGeometries(gs), mTrim); fm.position.set(sx * (CW / 2 + 0.012), FLOOR, 0); car.add(fm); }
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, CL - 1), mUnder); st.position.set(sx * (CW / 2 - 0.02), FLOOR - 0.03, 0); car.add(st); } const sk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 0.5), mUnder); sk.position.set(0, FLOOR - 0.28, -CL / 2 + 0.3); car.add(sk);
        { const zf = -CL / 2, fb = (w2, h2, d2, x2, y2, z2, m2) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), m2); b.position.set(x2, FLOOR + y2, zf + z2); car.add(b); return b; };
          for (const fx of [-0.71, 0.71]) { fb(1.0, 0.05, 0.06, fx, 1.94, -0.02, mTrim); fb(1.0, 0.05, 0.06, fx, 1.06, -0.02, mTrim); for (const e of [-0.5, 0.5]) fb(0.05, 0.9, 0.06, fx + e, 1.5, -0.02, mTrim); }
          fb(1.2, 0.3, 0.08, 0, 2.2, -0.03, mUnder); fb(0.5, 0.26, 0.5, 0, -0.42, -0.2, mUnder); fb(2.3, 0.1, 0.25, 0, -0.62, -0.12, mUnder); fb(0.04, 0.5, 0.03, -0.5, 1.3, -0.06, mUnder).rotation.z = 0.5; }
        for (const z of [-4, 3.5]) { const ac = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 3.2), mBody); ac.position.set(0, FLOOR + CH + 0.42, z); car.add(ac); }
        if (s < 0) { const pm = new THREE.MeshStandardMaterial({ color: '#3a3c40', roughness: 0.5, metalness: 0.6 }); const mk = (a, b) => { const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, d.length(), 5), pm); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(Yax, d.normalize()); car.add(m); };
          const y0 = FLOOR + CH + 0.6, yt = 5.14; mk([-0.5, y0, 5.2], [0, (y0 + yt) / 2, 6.3]); mk([0.5, y0, 5.2], [0, (y0 + yt) / 2, 6.3]); mk([0, (y0 + yt) / 2, 6.3], [0, yt, 5.4]); mk([-0.7, yt, 5.4], [0.7, yt, 5.4]); }
        car.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); train.add(car); }
      const hl = new THREE.SpotLight('#fff2d0', 0, 90, 0.32, 0.7, 1.6); hl.position.set(0, 2.2, CL + 0.4); hl.target.position.set(0, 0.4, CL + 30); train.add(hl); train.add(hl.target); dyn.headLight = hl;
      dyn.cabinLight = [-2.7, 2.7].map(x => { const il = new THREE.PointLight('#ffe2b0', 0, 14, 2); il.position.set(x, 1.6, 0); train.add(il); return il; });
    }

    // ---------- 夜の灯り(本物の光は少しだけ。あとは光る面とブルーム) ----------
    const lights = [];
    const pl = (col, x, y, z, k, dist) => { const l = new THREE.PointLight(col, 0, dist, 2); l.position.set(x, y, z); root.add(l); lights.push([l, k]); return l; };
    pl('#eaf2ff', 12.3, 0.9, -1.6, 3, 8); pl('#eaffea', pcx - 0.3, PH + 2.0, -29, 2.2, 13); pl('#eaffea', pcx - 0.3, PH + 2.0, -37, 2.0, 12); pl('#ffe2b0', -8.3, 2.2, -7.4, 3, 7);
    lampSpots.sort((a, b) => a.distanceTo(new V3(6, 0, -10)) - b.distanceTo(new V3(6, 0, -10))).slice(0, 5).forEach(p => { const l = new THREE.SpotLight('#ffeccc', 0, 22, 0.95, 0.7, 1.5); l.position.copy(p); l.target.position.set(p.x, 0, p.z); root.add(l); root.add(l.target); lights.push([l, 26]); });
    // 街灯の下の光のたまり(足した光の絵)
    { const tg = drawTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }, false);
      const pm = new THREE.MeshBasicMaterial({ map: tg, color: '#ffe6bc', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }); dyn.pool = pm;
      lampSpots.slice(5).forEach(p => { const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), pm); m.rotation.x = -PI / 2; m.position.set(p.x, 0.09, p.z); root.add(m); }); }

    // ---------- 動き ----------
    const cross = { on: false, T: 0, arm: 0, flash: 0, trainZ: -230, phase: 'idle' };
    const STOP_Z = -31, START_Z = -230, T_TRAIN = 3, T_RUN = 12, T_DWELL = 5;
    function ring() { if (cross.phase !== 'idle') return false; cross.phase = 'run'; cross.T = 0; cross.on = true; return true; }
    function update(dt, st) {
      st = st || { lamp: 0, time: 0 }; const lamp = st.lamp || 0; uTime.value = st.time || (uTime.value + dt);
      if (st.sunColor) uBack.value.copy(st.sunColor).multiplyScalar(0.007 * (st.evening || 0));
      const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      mGlassLit.forEach((m, i) => { m.emissiveIntensity = sm(0.12 + i * 0.2, 0.4 + i * 0.2, lamp) * (0.14 + lamp * 0.95 + i * 0.12); });
      mCan.emissiveIntensity = 0.0; mLampWarm.emissiveIntensity = sm(0.2, 0.5, lamp) * 3; mLampCool.emissiveIntensity = sm(0.32, 0.6, lamp) * 3.5; mTube.emissiveIntensity = sm(0.25, 0.6, lamp) * 1.5; mSign.emissiveIntensity = sm(0.2, 0.6, lamp) * 0.6;
      dyn.posters.forEach(m => { m.emissiveIntensity = sm(0.4, 0.9, lamp) * 0.45; }); vendFronts.forEach(m => { m.emissiveIntensity = 0.42 + lamp * 0.36; });
      const ln = sm(0.3, 0.9, lamp); for (const l of lights) l[0].intensity = l[1] * ln; dyn.pool.opacity = ln * 0.5;
      // 踏切と電車
      let trainNear = false;
      if (cross.phase !== 'idle') { cross.T += dt; const T = cross.T; let z;
        if (T < T_TRAIN) z = START_Z; else if (T < T_TRAIN + T_RUN) { const u = (T - T_TRAIN) / T_RUN; z = START_Z + (STOP_Z - START_Z) * (1 - Math.pow(1 - u, 1.8)); } else if (T < T_TRAIN + T_RUN + T_DWELL) z = STOP_Z; else { const u = T - T_TRAIN - T_RUN - T_DWELL; z = STOP_Z + 0.55 * u * u; }
        cross.trainZ = z; train.visible = T >= T_TRAIN - 0.1; train.position.z = z; trainNear = Math.abs(z - 12) < 24;
        cross.on = z < 24; if (z > 520) { cross.phase = 'idle'; train.visible = false; cross.trainZ = START_Z; cross.on = false; }
        cross.phase = cross.phase === 'idle' ? 'idle' : T < T_TRAIN + T_RUN ? 'run' : T < T_TRAIN + T_RUN + T_DWELL ? 'stop' : 'leave'; }
      const want = cross.on && cross.T > 1.6 ? 1 : 0; cross.arm += Math.max(-dt / 2.6, Math.min(dt / 3.0, want - cross.arm));
      const e = cross.arm * cross.arm * (3 - 2 * cross.arm), bounce = want && cross.arm > 0.97 ? Math.sin(cross.T * 9) * 0.006 : 0;
      for (const a of dyn.arms) a.rotation.x = a.userData.dir * (1 - e) * 1.36 + bounce;
      cross.flash = cross.on ? Math.floor(cross.T * 2.2) % 2 : -1; mRedA.emissiveIntensity = cross.flash === 0 ? 7 : 0.02; mRedB.emissiveIntensity = cross.flash === 1 ? 7 : 0.02;
      dyn.sigLights.forEach((l) => { l.intensity = cross.on ? 3 + lamp * 6 : 0; });
      dyn.trainMats[0].emissiveIntensity = 0.35 + lamp * 0.75; dyn.headLight.intensity = train.visible ? 40 + lamp * 260 : 0; dyn.cabinLight.forEach(l => { l.intensity = train.visible ? lamp * 2.2 : 0; });
      api.trainNear = trainNear;
    }
    // 構図(カメラの位置・見る先・画角・ゆっくり動く向き)
    const shots = {
      crossing: { pos: [2.95, 1.6, 13.6], look: [0.3, 2.5, -40], fov: 50, move: [-0.1, 0.03, -1.6], label: '踏切', labelEn: 'Crossing' },
      platform: { pos: [-3.7, PH + 1.5, -43.2], look: [-2.9, 2.3, -10], fov: 50, move: [0.0, 0.0, 1.3], label: 'ホーム', labelEn: 'Platform' },
      vending: { pos: [15.3, 1.3, 0.7], look: [9.6, 1.6, -3.8], fov: 44, move: [-0.5, 0.03, -0.15], label: '自販機', labelEn: 'Vending machines' },
      street: { pos: [6.9, 1.5, -24], look: [-1.5, 2.7, 8], fov: 50, move: [-0.2, 0.02, 1.4], label: '通り', labelEn: 'Street' },
      wide: { pos: [-6.5, 9.5, 30], look: [3, 2.2, -30], fov: 42, move: [0.8, -0.3, -1.6], label: '全景', labelEn: 'Wide' },
      sign: { pos: [-2.25, PH + 1.5, -14.4], look: [-4.85, PH + 1.5, -17.9], fov: 46, move: [0.0, 0.0, -0.5], label: '駅名標', labelEn: 'Station sign' }
    };
    if (opt.lang === 'en') for (const k in shots) shots[k].label = shots[k].labelEn;   // createStreet(THREE, scene, { lang: 'en' }):構図の名前を英語に / English shot labels
    const api = { root, update, ring, shots, cross, train, trainNear: false, shadowBox: { min: [-50, -1, -120], max: [50, 14, 30] }, materials: mats, options: opt };
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
