// 花札 48 枚の絵を canvas に描く(画像ファイル 0 枚)。昔からある 12 か月の図柄の型に沿って、形は全部ここのコードで描く。
// HanafudaArt.face(id, w, h) → { face: canvas, foil: canvas }(foil は R = ホロの強さ、G = 金箔の強さ)
// id = 月(0〜11)×4 + 番号(0〜3)。koikoi-cards-rules の札の id と同じ。
(function (root) {
  'use strict';
  var C = { paper: '#efe5cc', paper2: '#e3d5b4', sumi: '#1a1512', red: '#c4291c', red2: '#8f1710', gold: '#e2a82b', gold2: '#f6d77a', ai: '#3f3a86', ai2: '#6a62b8', green: '#35583a', green2: '#1f3527', pink: '#eba3a4', white: '#fbf7ea', brown: '#80592f' };
  function rng(seed) { var a = seed >>> 0 || 1; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var LW = 7; function lw() { LW = (LW * 16807) % 2147483647; return 0.5 + (LW / 2147483647) * 0.6; }
  // 版画ふうに塗る:色の版を少しずらし(版ずれ)、墨の輪郭を太さにゆらぎをつけて重ねる
  function fill(g, d, c, noLine) {
    var p = typeof d === 'string' ? new Path2D(d) : d; g.save(); g.translate(0.32, 0.22); g.fillStyle = c; g.fill(p);
    if (c !== C.sumi) { g.clip(p); var bk = g.createLinearGradient(-6, -26, 8, 30); bk.addColorStop(0, 'rgba(255,246,220,0.16)'); bk.addColorStop(0.5, 'rgba(0,0,0,0)'); bk.addColorStop(1, 'rgba(60,14,4,0.26)'); g.fillStyle = bk; g.fillRect(-200, -200, 400, 400); }   // 版画のぼかし
    g.restore();
    if (!noLine && c !== C.sumi) { g.strokeStyle = C.sumi; g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 0.5; g.stroke(p); g.save(); g.translate(0.42, 0.34); g.stroke(p); g.restore(); }   // 墨の輪郭:斜めにずらして 2 度ひく(向きで太さが変わる。全札で同じ決まり)
  }
  function stroke(g, d, c, w) { var p = typeof d === 'string' ? new Path2D(d) : d; g.strokeStyle = c; g.lineWidth = (w || 1) * 0.7; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(p); g.save(); g.translate(0.36 * Math.min(1.4, w || 1), 0.3 * Math.min(1.4, w || 1)); g.stroke(p); g.restore(); }
  function circ(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x + 0.25, y + 0.2, r, 0, 6.2832); g.fill(); if (r > 2.4 && c !== C.sumi && c !== C.paper) { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.strokeStyle = C.sumi; g.lineWidth = 0.7; g.stroke(); } }
  function ell(g, x, y, rx, ry, rot, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x + 0.25, y + 0.2, rx, ry, rot || 0, 0, 6.2832); g.fill(); if (rx > 2.4 && c !== C.sumi) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, 6.2832); g.strokeStyle = C.sumi; g.lineWidth = 0.7; g.stroke(); } }
  function at(g, x, y, rot, s, fn) { g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (s != null) g.scale(s, Math.abs(s)); fn(); g.restore(); }

  // ---- 草木 ----
  function branch(g, pts, w, c) { g.strokeStyle = c || C.sumi; g.lineCap = 'round'; g.lineJoin = 'round'; for (var i = 0; i < pts.length - 1; i++) { g.lineWidth = w * (1 - i / pts.length * 0.6); g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke(); } }
  function pineTuft(g, x, y, r, R) {   // 松:扇の形の葉むら
    at(g, x, y, (R() - 0.5) * 0.5, 1, function () {
      g.fillStyle = C.sumi; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, Math.PI * 1.08, Math.PI * 1.92); g.closePath(); g.fill();
      g.fillStyle = C.green2; g.beginPath(); g.moveTo(0, -r * 0.1); g.arc(0, -r * 0.1, r * 0.78, Math.PI * 1.12, Math.PI * 1.88); g.closePath(); g.fill();
      g.strokeStyle = C.paper; g.lineWidth = 0.55; for (var i = 0; i < 9; i++) { var a = Math.PI * (1.14 + 0.72 * i / 8); g.beginPath(); g.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2); g.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); g.stroke(); }
    });
  }
  function pine(g, R, dense) {
    branch(g, [[50 + (R() - 0.5) * 30, 160], [44 + R() * 12, 128], [50 + (R() - 0.5) * 20, 100]], 5, C.sumi);
    var n = dense ? 9 : 7; for (var i = 0; i < n; i++) { var t = i / (n - 1), y = 152 - t * (dense ? 92 : 70), x = 50 + Math.sin(i * 2.4 + R() * 2) * (36 - t * 14); pineTuft(g, x, y, 17 + R() * 9 - t * 4, R); }
  }
  function blossom(g, x, y, r, c, c2, R, notch) {   // 5 枚の花びら(梅は丸、桜は先に切れ目)
    at(g, x, y, R() * 6.28, 1, function () {
      for (var i = 0; i < 5; i++) { g.save(); g.rotate(i * 1.2566); g.fillStyle = c; g.beginPath(); g.ellipse(0, -r * 0.58, r * 0.46, r * 0.52, 0, 0, 6.2832); g.fill(); g.strokeStyle = C.sumi; g.lineWidth = 0.45; g.stroke(); if (notch) { g.fillStyle = C.paper; g.beginPath(); g.moveTo(-r * 0.12, -r * 1.14); g.lineTo(0, -r * 0.86); g.lineTo(r * 0.12, -r * 1.14); g.fill(); } g.restore(); }
      circ(g, 0, 0, r * 0.3, c2); g.fillStyle = C.gold; for (var k = 0; k < 6; k++) { g.beginPath(); g.arc(Math.cos(k * 1.047) * r * 0.42, Math.sin(k * 1.047) * r * 0.42, r * 0.07, 0, 6.2832); g.fill(); }
    });
  }
  function plum(g, R, lush) {
    var x0 = 20 + R() * 60, pts = [[x0, 160], [x0 + (R() - 0.5) * 20, 120], [50 + (R() - 0.5) * 40, 86], [50 + (R() - 0.5) * 50, 50], [50 + (R() - 0.5) * 50, 20]];
    branch(g, pts, 6, C.sumi); branch(g, [pts[1], [pts[1][0] + 30 * (R() > 0.5 ? 1 : -1), 96], [pts[1][0] + 38 * (R() > 0.5 ? 1 : -1), 70]], 3.4, C.sumi);
    branch(g, [pts[2], [pts[2][0] - 26, 62], [pts[2][0] - 30, 38]], 2.6, C.sumi);
    var n = lush ? 9 : 7; for (var i = 0; i < n; i++) { var p = pts[1 + (i % 4)], bx = p[0] + (R() - 0.5) * 46, by = p[1] + (R() - 0.5) * 34; if (R() < 0.3) { circ(g, bx, by, 3.2, C.red); circ(g, bx, by + 2.4, 1.6, C.sumi); } else blossom(g, bx, by, 8.5 + R() * 3, i % 3 === 2 ? C.white : C.red, i % 3 === 2 ? C.red : C.red2, R, false); }
  }
  function sakura(g, R, top) {
    var y0 = top ? 6 : 14, n = top ? 13 : 17;
    branch(g, [[R() * 100, top ? 4 : 160], [50 + (R() - 0.5) * 30, top ? 30 : 110], [50 + (R() - 0.5) * 50, top ? 52 : 60]], 3.5, C.sumi);
    for (var i = 0; i < n; i++) { var x = 12 + R() * 76, y = y0 + R() * (top ? 58 : 126); blossom(g, x, y, 9 + R() * 4, i % 4 === 0 ? C.pink : C.red, i % 4 === 0 ? C.red : C.red2, R, true); }
    for (var k = 0; k < 6; k++) at(g, 10 + R() * 80, y0 + R() * (top ? 60 : 130), R() * 6, 1, function () { fill(g, 'M0 0 Q4 -5 9 0 Q4 4 0 0Z', C.green); });
  }
  function leaflet(g, x, y, rot, s, c) { at(g, x, y, rot, s, function () { fill(g, 'M0 0 Q5 -4.2 11 0 Q5 4.2 0 0Z', c); }); }
  function wisteria(g, R, n) {
    branch(g, [[0, 10 + R() * 14], [34, 6 + R() * 10], [70, 14 + R() * 10], [100, 8 + R() * 14]], 3.4, C.sumi);
    for (var i = 0; i < n; i++) {
      var x = 12 + (i + R() * 0.6) * (80 / n), len = 62 + R() * 62, sway = (R() - 0.5) * 16, y0 = 12 + R() * 8;
      g.strokeStyle = C.green2; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + sway, y0 + len * 0.5, x + sway * 0.4, y0 + len); g.stroke();
      for (var k = 0; k < 13; k++) { var t = k / 12, px = x + sway * (2 * t * (1 - t) + t * t * 0.4), py = y0 + 8 + t * (len - 8), r = 5.2 * (1 - t * 0.72); ell(g, px - r * 0.8, py, r, r * 0.72, 0.5, k % 3 ? C.ai : C.ai2); ell(g, px + r * 0.8, py + 1.5, r, r * 0.72, -0.5, k % 3 === 1 ? C.ai2 : C.ai); circ(g, px, py + 0.5, r * 0.22, C.white); }
    }
    for (var j = 0; j < 7; j++) { var lx = 6 + R() * 88, ly = 8 + R() * 22; for (var q = 0; q < 4; q++) { leaflet(g, lx, ly + q * 4.2, 0.5, 0.85, C.green); leaflet(g, lx, ly + q * 4.2, 2.64, 0.85, C.green2); } }
  }
  function iris(g, R, n) {
    for (var i = 0; i < n + 4; i++) { var x = 10 + R() * 80, h = 60 + R() * 70, lean = (R() - 0.5) * 22; fill(g, 'M' + (x - 3) + ' 160 Q' + (x + lean * 0.5 - 3) + ' ' + (160 - h * 0.6) + ' ' + (x + lean) + ' ' + (160 - h) + ' Q' + (x + lean * 0.5 + 4) + ' ' + (160 - h * 0.5) + ' ' + (x + 4) + ' 160Z', i % 2 ? C.green : C.green2); }
    for (var k = 0; k < n; k++) {
      at(g, 18 + (k + R() * 0.5) * (66 / n), 34 + R() * 52, (R() - 0.5) * 0.5, 0.9 + R() * 0.35, function () {
        stroke(g, 'M0 14 L0 44', C.green2, 2.2);
        fill(g, 'M0 8 Q-6 -8 0 -20 Q6 -8 0 8Z', C.ai2); fill(g, 'M0 6 Q-22 2 -20 18 Q-8 20 0 6Z', C.ai); fill(g, 'M0 6 Q22 2 20 18 Q8 20 0 6Z', C.ai);
        fill(g, 'M0 6 Q-7 16 0 26 Q7 16 0 6Z', C.ai2); stroke(g, 'M-12 12 L-5 9 M12 12 L5 9 M0 12 L0 20', C.gold, 1.3);
      });
    }
  }
  function peonyFlower(g, x, y, r, R) {
    at(g, x, y, R() * 6.28, 1, function () {
      for (var ring = 0; ring < 3; ring++) { var rr = r * (1 - ring * 0.28), n = 9 - ring * 2; for (var i = 0; i < n; i++) { var a = i / n * 6.2832 + ring * 0.4; ell(g, Math.cos(a) * rr * 0.62, Math.sin(a) * rr * 0.62, rr * 0.44, rr * 0.36, a, ring === 1 ? C.red2 : C.red); } }
      g.strokeStyle = C.white; g.lineWidth = 0.6; for (var k = 0; k < 14; k++) { var b = k / 14 * 6.2832; g.beginPath(); g.moveTo(Math.cos(b) * r * 0.34, Math.sin(b) * r * 0.34); g.lineTo(Math.cos(b) * r * 0.9, Math.sin(b) * r * 0.9); g.stroke(); }
      circ(g, 0, 0, r * 0.26, C.gold); circ(g, 0, 0, r * 0.12, C.gold2);
    });
  }
  function bigLeaf(g, x, y, rot, s, c) { at(g, x, y, rot, s, function () { fill(g, 'M0 0 Q4 -9 12 -7 Q13 -12 20 -8 Q24 -12 30 -2 Q24 6 18 4 Q14 9 9 5 Q4 8 0 0Z', c); stroke(g, 'M2 0 L26 -3 M10 -1 L13 -7 M17 -2 L21 -7 M12 -1 L14 4', C.paper, 0.5); }); }
  function peony(g, R, n) {
    branch(g, [[50 + (R() - 0.5) * 50, 160], [50 + (R() - 0.5) * 30, 110], [50 + (R() - 0.5) * 30, 60]], 3, C.green2);
    for (var i = 0; i < 9; i++) bigLeaf(g, 12 + R() * 70, 50 + R() * 104, R() * 6.28, 0.9 + R() * 0.5, i % 2 ? C.green : C.green2);
    for (var k = 0; k < n; k++) peonyFlower(g, 24 + R() * 52, 30 + k * (100 / n) + R() * 18, 17 + R() * 6, R);
  }
  function hagi(g, R, n) {
    for (var i = 0; i < n; i++) {
      var x0 = 30 + R() * 40, dir = i % 2 ? 1 : -1, top = 14 + R() * 60, span = (30 + R() * 30) * dir, pts = [];
      for (var k = 0; k <= 12; k++) { var t = k / 12; pts.push([x0 + span * t * t, 160 - (160 - top) * Math.sin(t * 1.45) / Math.sin(1.45)]); }
      branch(g, pts, 1.5, C.green2);
      for (var j = 2; j <= 12; j++) { var p = pts[j], a = Math.atan2(p[1] - pts[j - 1][1], p[0] - pts[j - 1][0]); leaflet(g, p[0], p[1], a + 1.2, 0.5, C.green); leaflet(g, p[0], p[1], a - 1.2, 0.5, C.green2); if (j % 2) { circ(g, p[0] + 3 * dir, p[1] + 4, 2.1, C.red); circ(g, p[0] - 2 * dir, p[1] + 6, 1.5, C.sumi); } }
    }
  }
  function susuki(g, R, sky) {
    if (sky) { g.fillStyle = sky; g.fillRect(0, 0, 100, 162); }
    g.fillStyle = C.sumi; g.beginPath(); g.ellipse(50 + (R() - 0.5) * 16, 170, 74, 92 + R() * 10, 0, 0, 6.2832); g.fill();
    g.strokeStyle = C.paper2; g.lineWidth = 0.55; for (var i = 0; i < 90; i++) { var x = R() * 100, y = 96 + R() * 62, l = 9 + R() * 12, b = (R() - 0.5) * 8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b * 0.3, y - l * 0.6, x + b, y - l); g.stroke(); }
  }
  function kikuFlower(g, x, y, r, R, c, c2) {
    at(g, x, y, R() * 6.28, 1, function () {
      for (var ring = 0; ring < 2; ring++) { var n = ring ? 10 : 16, rr = r * (ring ? 0.62 : 1); for (var i = 0; i < n; i++) { g.save(); g.rotate(i / n * 6.2832 + ring * 0.3); g.fillStyle = ring ? c2 : c; g.beginPath(); g.ellipse(0, -rr * 0.58, rr * 0.16, rr * 0.44, 0, 0, 6.2832); g.fill(); g.strokeStyle = C.red2; g.lineWidth = 0.45; g.stroke(); g.restore(); } }
      circ(g, 0, 0, r * 0.2, C.red);
    });
  }
  function kiku(g, R, n) {
    branch(g, [[50 + (R() - 0.5) * 40, 160], [50 + (R() - 0.5) * 30, 100], [50 + (R() - 0.5) * 30, 40]], 2.4, C.green2);
    for (var i = 0; i < 8; i++) bigLeaf(g, 14 + R() * 66, 70 + R() * 84, R() * 6.28, 0.8 + R() * 0.4, i % 2 ? C.green2 : C.green);
    for (var k = 0; k < n; k++) kikuFlower(g, 24 + R() * 52, 28 + k * (104 / n) + R() * 16, 15 + R() * 6, R, k % 2 ? C.gold : C.gold2, k % 2 ? C.gold2 : C.gold);
  }
  function mapleLeaf(g, x, y, r, rot, c) {
    at(g, x, y, rot, r / 10, function () { var d = 'M0 2'; var lobes = [[-2.6, 9], [-2.1, 8], [-1.5, 9.5], [-0.9, 8.5], [-0.3, 11], [0.3, 8.5], [0.9, 9.5]]; for (var i = 0; i < 7; i++) { var a = -Math.PI / 2 + (i - 3) * 0.62, a0 = a - 0.31; d += ' L' + (Math.cos(a0) * 3.4).toFixed(2) + ' ' + (Math.sin(a0) * 3.4).toFixed(2) + ' L' + (Math.cos(a) * lobes[i][1]).toFixed(2) + ' ' + (Math.sin(a) * lobes[i][1]).toFixed(2); } d += ' L' + (Math.cos(1.72) * 3.2).toFixed(2) + ' ' + (Math.sin(1.72 - 3.14) * 3.2).toFixed(2) + 'Z'; fill(g, d, c); stroke(g, 'M0 3 L0 -9 M0 0 L-6 -5 M0 0 L6 -5 M0 1 L-8 1 M0 1 L8 1', C.paper, 0.45); stroke(g, 'M0 2 L0 7', C.sumi, 0.8); });
  }
  function momiji(g, R, n) {
    branch(g, [[R() * 100, 0], [50 + (R() - 0.5) * 40, 46], [50 + (R() - 0.5) * 50, 96], [50 + (R() - 0.5) * 60, 140]], 3, C.sumi);
    var cols = [C.red, C.gold, C.sumi, C.red2, C.red];
    for (var i = 0; i < n; i++) mapleLeaf(g, 12 + R() * 76, 12 + R() * 138, 11 + R() * 6, R() * 6.28, cols[i % 5]);
  }
  function willow(g, R, n) {
    branch(g, [[R() * 30, 0], [30 + R() * 30, 12], [70 + R() * 30, 6]], 4, C.sumi);
    for (var i = 0; i < n; i++) {
      var x = 4 + (i + R()) * (92 / n), len = 80 + R() * 70, sw = (R() - 0.5) * 22, pts = [];
      for (var k = 0; k <= 14; k++) { var t = k / 14; pts.push([x + sw * t * t, 4 + len * t]); }
      branch(g, pts, 1, i % 3 ? C.green2 : C.sumi);
      for (var j = 1; j <= 14; j++) { leaflet(g, pts[j][0], pts[j][1], 1.1, 0.42, i % 3 ? C.green : C.sumi); leaflet(g, pts[j][0], pts[j][1], 2.1, 0.42, i % 2 ? C.green2 : C.green); }
    }
  }
  function kiri(g, R, n, groundCol) {
    if (groundCol) { g.fillStyle = groundCol; g.fillRect(0, 118, 100, 44); }
    for (var i = 0; i < 3; i++) at(g, 50 + (i - 1) * 27 + (R() - 0.5) * 6, 122 + (i === 1 ? -14 : 0) + R() * 8, (i - 1) * 0.35, 1.25 + R() * 0.25, function () {
      fill(g, 'M0 22 Q-20 16 -18 -2 Q-12 -6 -8 -1 Q-6 -16 0 -20 Q6 -16 8 -1 Q12 -6 18 -2 Q20 16 0 22Z', i === 1 ? C.sumi : C.green2); stroke(g, 'M0 20 L0 -16 M0 8 L-13 0 M0 8 L13 0 M0 -2 L-6 -9 M0 -2 L6 -9', C.paper, 0.6);
    });
    for (var k = 0; k < n; k++) at(g, 22 + k * (56 / Math.max(1, n - 1)) + (R() - 0.5) * 8, 86 - (k % 2) * 16 - R() * 8, (R() - 0.5) * 0.3, 1 + R() * 0.2, function () {
      stroke(g, 'M0 14 L0 -52', C.sumi, 1.4);
      for (var q = 0; q < 6; q++) { var y = -q * 9, s = 1 - q * 0.1; ell(g, -5 * s, y, 5.4 * s, 3.4 * s, -0.5, q % 2 ? C.ai2 : C.ai); ell(g, 5 * s, y - 4, 5.4 * s, 3.4 * s, 0.5, q % 2 ? C.ai : C.ai2); circ(g, 0, y - 2, 1.3 * s, C.gold); }
    });
  }
  // ---- 生きもの・道具 ----
  function sun(g, x, y, r) { circ(g, x, y, r, C.red); g.strokeStyle = C.gold; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r - 1.6, 0, 6.2832); g.stroke(); }
  function crane(g) {
    at(g, 52, 78, 0, 1, function () {
      fill(g, 'M-26 30 Q-34 6 -12 -4 Q10 -12 24 4 Q34 18 22 34 Q0 44 -26 30Z', C.white);                    // 体
      fill(g, 'M-26 30 Q-40 34 -46 50 Q-30 46 -18 38 Q-6 44 6 40 Q-10 36 -26 30Z', C.sumi);                 // 尾
      stroke(g, 'M-20 8 Q-4 16 14 10 M-22 16 Q-4 26 18 20 M-20 24 Q-2 34 18 30', C.paper2, 1);
      fill(g, 'M12 2 Q22 -26 10 -44 Q6 -52 14 -56 Q24 -56 24 -46 Q30 -22 26 6Z', C.white);                   // 首
      fill(g, 'M12 2 Q20 -20 13 -36 Q18 -34 21 -38 Q27 -18 24 4Z', C.sumi);
      fill(g, 'M10 -52 Q14 -62 22 -56 Q18 -50 10 -52Z', C.red);                                             // 頭の赤
      fill(g, 'M22 -52 L42 -46 L23 -46Z', C.gold); circ(g, 18, -50, 1.4, C.sumi);
      stroke(g, 'M-2 40 L-4 64 M8 40 L10 64 M-4 64 L-10 67 M-4 64 L2 67 M10 64 L4 67 M10 64 L16 67', C.sumi, 1.6);
    });
  }
  function smallBird(g, x, y, s, body, belly, flip) {
    at(g, x, y, 0, flip ? -s : s, function () {
      fill(g, 'M-14 2 Q-10 -9 2 -9 Q10 -14 16 -8 Q18 -4 14 0 Q8 10 -4 8 Q-14 10 -28 14 Q-20 6 -14 2Z', body);
      fill(g, 'M-6 6 Q4 10 12 1 Q6 4 -2 2Z', belly); fill(g, 'M-12 0 Q-2 -6 6 0 Q-2 6 -14 6Z', C.sumi); stroke(g, 'M-10 2 Q-2 -1 4 2', body, 0.8);
      fill(g, 'M16 -8 L24 -6 L16 -4Z', C.gold); circ(g, 12, -7, 1.3, C.sumi); circ(g, 12.4, -7.3, 0.4, C.white);
      stroke(g, 'M-2 8 L-3 14 M3 8 L3 14', C.sumi, 1);
    });
  }
  function curtain(g) {
    var y0 = 74, cols = [C.red, C.white, C.ai, C.white, C.red, C.white, C.ai, C.white];
    stroke(g, 'M0 ' + (y0 - 3) + ' Q50 ' + (y0 + 5) + ' 100 ' + (y0 - 3), C.gold, 2.4);
    for (var i = 0; i < 8; i++) { var x = i * 12.5, sag = Math.sin((i + 0.5) / 8 * Math.PI) * 6; fill(g, 'M' + x + ' ' + (y0 - 2 + sag * 0.5) + ' L' + (x + 12.5) + ' ' + (y0 - 2 + sag * 0.5) + ' L' + (x + 12.5) + ' 150 Q' + (x + 6.2) + ' ' + (156 + sag * 0.3) + ' ' + x + ' 150Z', cols[i]); stroke(g, 'M' + x + ' ' + (y0 - 2) + ' L' + x + ' 150', C.sumi, 0.7); }
    for (var k = 0; k < 4; k++) at(g, 12.5 + k * 25 + 6.2, 108 + (k % 2) * 14, 0, 1, function () { for (var p = 0; p < 5; p++) { g.save(); g.rotate(p * 1.2566); ell(g, 0, -3.4, 2.5, 3, 0, k % 2 ? C.gold : C.white); g.restore(); } circ(g, 0, 0, 1.3, C.red); });
    g.fillStyle = C.gold; g.fillRect(0, 86, 100, 2.2); g.fillStyle = C.sumi; g.fillRect(0, 148, 100, 1.2);
  }
  function cuckoo(g) {
    g.fillStyle = C.red; g.beginPath(); g.arc(70, 34, 17, 0, 6.2832); g.fill(); circ(g, 62, 30, 15, C.paper);   // 赤い三日月
    at(g, 42, 60, -0.35, 1.15, function () {
      fill(g, 'M-4 0 Q-26 -22 -40 -12 Q-24 -8 -16 6Z', C.sumi); fill(g, 'M4 -2 Q20 -30 40 -24 Q26 -14 16 4Z', C.sumi);
      fill(g, 'M-16 4 Q0 -8 18 -2 Q24 0 20 6 Q4 14 -30 22 Q-22 12 -16 4Z', C.gold); fill(g, 'M12 -2 Q22 -6 24 2 Q18 6 12 4Z', C.white);
      fill(g, 'M24 0 L33 1 L24 4Z', C.red); circ(g, 20, 0, 1.2, C.sumi); stroke(g, 'M-34 -11 L-18 0 M-28 -13 L-12 -2 M30 -22 L16 -4 M24 -24 L10 -6', C.paper2, 0.6);
    });
  }
  function bridge(g) {
    at(g, 0, 0, 0, 1, function () {
      var p = [[2, 128], [34, 112], [30, 100], [64, 86], [60, 74], [98, 58]];
      for (var i = 0; i < 3; i++) { var a = p[i * 2], b = p[i * 2 + 1]; fill(g, 'M' + a[0] + ' ' + a[1] + ' L' + b[0] + ' ' + b[1] + ' L' + (b[0] + 4) + ' ' + (b[1] + 12) + ' L' + (a[0] + 4) + ' ' + (a[1] + 12) + 'Z', C.gold); stroke(g, 'M' + (a[0] + 1) + ' ' + (a[1] + 4) + ' L' + (b[0] + 1) + ' ' + (b[1] + 4) + ' M' + (a[0] + 2.5) + ' ' + (a[1] + 8) + ' L' + (b[0] + 2.5) + ' ' + (b[1] + 8), C.brown, 0.6); g.fillStyle = C.sumi; g.fillRect(a[0] + 4, a[1] + 8, 3, 22); g.fillRect(b[0] - 4, b[1] + 8, 3, 22); }
    });
  }
  function butterfly(g, x, y, rot, s, c1, c2) {
    at(g, x, y, rot, s, function () {
      fill(g, 'M0 0 Q-16 -22 -24 -8 Q-24 4 0 2Z', c1); fill(g, 'M0 0 Q16 -22 24 -8 Q24 4 0 2Z', c1); fill(g, 'M0 2 Q-14 6 -14 16 Q-4 18 0 4Z', c2); fill(g, 'M0 2 Q14 6 14 16 Q4 18 0 4Z', c2);
      circ(g, -15, -8, 2.6, C.sumi); circ(g, 15, -8, 2.6, C.sumi); circ(g, -8, 10, 1.6, C.white); circ(g, 8, 10, 1.6, C.white);
      ell(g, 0, 3, 1.7, 8, 0, C.sumi); stroke(g, 'M0 -4 Q-4 -12 -8 -13 M0 -4 Q4 -12 8 -13', C.sumi, 0.7);
    });
  }
  function boar(g) {
    at(g, 48, 112, -0.06, 1.12, function () {
      fill(g, 'M-22 12 L-38 22 L-35 28 L-15 19Z', C.brown); fill(g, 'M8 13 L22 25 L17 29 L3 18Z', C.brown);                      // うしろ足・まえ足(走る)
      fill(g, 'M-38 3 Q-42 -12 -28 -22 Q-10 -33 12 -26 Q26 -22 34 -11 L44 -3 Q47 3 41 6 L30 8 Q24 16 12 16 Q-4 20 -20 16 Q-36 14 -38 3Z', C.brown);
      fill(g, 'M-12 15 L-20 28 L-14 30 L-4 18Z', C.brown); fill(g, 'M14 15 L10 29 L16 30 L21 16Z', C.brown);
      fill(g, 'M-32 -19 L-27 -30 L-22 -23 L-15 -35 L-10 -27 L-2 -37 L2 -28 L10 -35 L13 -26 L21 -29 L23 -21 Q0 -30 -32 -19Z', C.sumi);   // たてがみ
      stroke(g, 'M-26 -8 L-21 -14 M-17 -4 L-12 -11 M-7 -2 L-2 -9 M3 -3 L8 -9 M-22 4 L-17 -2 M-11 7 L-6 1 M0 8 L5 2 M12 5 L16 0', C.sumi, 0.9);
      fill(g, 'M17 -24 L21 -37 L28 -23Z', C.brown); fill(g, 'M33 2 Q35 -9 40 -9 Q38 -2 38 5Z', C.white);                         // 耳・牙
      circ(g, 43.5, 1.5, 2.6, C.sumi); circ(g, 27, -10, 1.8, C.sumi); circ(g, 27.5, -10.5, 0.55, C.white);
      stroke(g, 'M-38 0 Q-46 -4 -44 -12 Q-42 -15 -40 -12', C.sumi, 1.4);
      for (var i = 0; i < 4; i++) { var hx = [-36.5, 19.5, -17, 13][i], hy = [25, 27, 29, 29.5][i]; circ(g, hx, hy, 1.9, C.sumi); }
    });
  }
  function moon(g, x, y, r) { circ(g, x, y, r, C.white); g.strokeStyle = C.gold2; g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, r - 1.4, 0, 6.2832); g.stroke(); }
  function goose(g, x, y, s, rot) {
    at(g, x, y, rot, s, function () {
      fill(g, 'M-2 0 Q-14 -20 -30 -14 Q-18 -8 -12 6Z', C.sumi); fill(g, 'M4 -2 Q14 -24 30 -22 Q20 -12 14 4Z', C.sumi);
      fill(g, 'M-14 4 Q0 -6 14 -2 Q26 -6 30 2 Q22 6 14 6 Q0 12 -22 14 Q-18 8 -14 4Z', C.gold); fill(g, 'M30 0 L38 2 L30 4Z', C.red); circ(g, 26, 0, 1.1, C.sumi);
      stroke(g, 'M-26 -13 L-12 0 M26 -20 L14 -3', C.paper2, 0.6);
    });
  }
  function sakeCup(g) {
    at(g, 50, 116, 0, 1, function () {
      fill(g, 'M-8 16 L8 16 L12 24 L-12 24Z', C.red2); ell(g, 0, 24, 12, 2.6, 0, C.sumi);
      fill(g, 'M-34 -8 Q-30 14 0 18 Q30 14 34 -8Z', C.red2); ell(g, 0, -8, 34, 11, 0, C.red); ell(g, 0, -8, 34, 11, 0, C.red);
      g.strokeStyle = C.gold; g.lineWidth = 1.4; g.beginPath(); g.ellipse(0, -8, 33, 10.2, 0, 0, 6.2832); g.stroke();
      g.save(); g.translate(0, -8); g.scale(1, 0.42); g.fillStyle = C.gold; g.font = '900 30px "Hiragino Mincho ProN","Yu Mincho",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('寿', 0, 1); g.restore();
    });
  }
  function deer(g) {
    at(g, 50, 108, 0, 1.12, function () {
      fill(g, 'M-26 -6 Q-24 -18 -6 -18 Q10 -19 22 -14 Q30 -10 30 0 Q30 8 23 9 L24 34 L19.5 34 L17 12 Q10 14 5 13 L3 34 L-1.5 34 L-3 12 Q-12 12 -17 9 L-21 34 L-25.5 34 L-24.5 6 Q-28 2 -26 -6Z', C.brown);   // 体と足
      fill(g, 'M10 12 L13 33 L9 33 L5 13Z', C.brown);
      fill(g, 'M14 -13 Q17 -30 9 -40 Q5 -47 -4 -47 L-15 -42 Q-17 -38 -10 -36.5 L-2 -36 Q4 -30 2 -15Z', C.brown);              // 首と、ふり返った頭
      fill(g, 'M6 -45 L13 -54 L13 -42Z', C.brown); fill(g, 'M30 -5 Q37 -9 36 0 Q33 5 29 2Z', C.white);                        // 耳・尾
      fill(g, 'M-6 8 Q6 12 18 8 Q8 15 -4 12Z', C.white);                                                                       // 腹
      stroke(g, 'M4 -47 Q7 -59 1 -68 M5 -55 L13 -61 M3 -61 L-5 -66 M9 -46 Q17 -55 16 -66 M14 -57 L21 -61', C.sumi, 1.7);        // 角
      circ(g, -2.5, -42.5, 1.5, C.sumi); circ(g, -14.5, -40, 1.6, C.sumi);
      for (var i = 0; i < 11; i++) { g.fillStyle = C.white; g.beginPath(); g.arc(-20 + (i % 6) * 8.4 + (i > 5 ? 4 : 0), -11 + (i > 5 ? 7.5 : 0), 1.35, 0, 6.2832); g.fill(); }
      for (var k = 0; k < 4; k++) circ(g, [-23.2, 0.8, 11, 21.8][k], 34.5, 1.7, C.sumi);
    });
  }
  function rainScene(g, R) {   // 柳に雨:人物は描かず、大きな傘と蛙と雨で表す
    g.strokeStyle = C.ai; g.lineWidth = 0.8; for (var i = 0; i < 26; i++) { var x = R() * 100, y = R() * 150; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 12); g.stroke(); }
    at(g, 54, 78, 0.16, 1, function () {
      stroke(g, 'M0 -4 L0 52 Q0 60 -7 58', C.sumi, 2.2);
      fill(g, 'M-40 2 Q-36 -30 0 -34 Q36 -30 40 2 Q30 -6 20 2 Q10 -6 0 2 Q-10 -6 -20 2 Q-30 -6 -40 2Z', C.gold);
      fill(g, 'M-20 2 Q-18 -22 0 -34 Q-6 -16 -10 -2 Q-15 -3 -20 2Z', C.red); fill(g, 'M20 2 Q18 -22 0 -34 Q6 -16 10 -2 Q15 -3 20 2Z', C.red);
      stroke(g, 'M0 -34 L-40 2 M0 -34 L-20 2 M0 -34 L0 2 M0 -34 L20 2 M0 -34 L40 2', C.sumi, 0.7); circ(g, 0, -35, 2.2, C.sumi);
    });
    fill(g, 'M0 150 Q24 138 50 146 Q76 154 100 142 L100 162 L0 162Z', C.ai); stroke(g, 'M6 152 Q20 146 34 152 M52 154 Q68 148 84 154', C.white, 0.9);
    at(g, 26, 136, -0.2, 1.1, function () {   // 蛙
      fill(g, 'M-12 6 Q-14 -6 0 -8 Q14 -6 12 6 Q0 10 -12 6Z', C.green); fill(g, 'M-12 4 Q-20 0 -18 10 L-8 8Z', C.green2); fill(g, 'M12 4 Q20 0 18 10 L8 8Z', C.green2);
      circ(g, -5, -8, 3, C.green); circ(g, 5, -8, 3, C.green); circ(g, -5, -8.5, 1.4, C.sumi); circ(g, 5, -8.5, 1.4, C.sumi); stroke(g, 'M-5 0 Q0 3 5 0', C.sumi, 0.8); fill(g, 'M-6 4 Q0 8 6 4 Q0 6 -6 4Z', C.gold2);
    });
  }
  function swallow(g) {
    at(g, 50, 96, -0.5, 1.25, function () {
      fill(g, 'M-2 0 Q-16 -26 -36 -22 Q-22 -12 -14 8Z', C.sumi); fill(g, 'M6 -2 Q18 -24 38 -26 Q28 -12 18 4Z', C.sumi);
      fill(g, 'M-14 6 Q2 -8 20 -2 Q28 -2 26 4 Q10 14 -8 14 L-34 30 L-22 14 L-40 22 Q-24 10 -14 6Z', C.gold);
      fill(g, 'M14 -2 Q24 -6 27 2 Q20 6 14 4Z', C.red); fill(g, 'M27 0 L35 2 L27 4Z', C.sumi); circ(g, 22, 0, 1.2, C.sumi);
    });
  }
  function phoenix(g) {
    at(g, 46, 60, 0, 1.12, function () {
      fill(g, 'M6 4 Q40 -6 48 30 Q50 44 44 52 Q42 24 8 14Z', C.gold); fill(g, 'M4 8 Q32 12 34 46 Q34 58 28 62 Q28 34 2 18Z', C.red); fill(g, 'M0 12 Q20 24 16 54 Q14 66 8 68 Q10 40 -6 20Z', C.ai);   // 長い尾 3 本
      circ(g, 45, 46, 3.4, C.white); circ(g, 45, 46, 1.7, C.red); circ(g, 29.5, 57, 3.4, C.white); circ(g, 29.5, 57, 1.7, C.ai); circ(g, 9.5, 63, 3.4, C.white); circ(g, 9.5, 63, 1.7, C.gold);
      stroke(g, 'M12 8 Q36 6 44 36 M8 14 Q26 20 30 48 M0 18 Q12 32 11 54', C.sumi, 0.5);
      fill(g, 'M-8 -8 Q-6 -40 24 -46 Q14 -32 18 -20 Q8 -22 6 -6Z', C.red);                                 // 上げた翼
      stroke(g, 'M-2 -12 Q2 -32 18 -42 M2 -10 Q8 -26 16 -30 M-5 -14 Q-4 -30 8 -42', C.gold2, 0.8);
      fill(g, 'M-20 -6 Q-10 -18 6 -10 Q16 -2 10 12 Q-2 22 -16 12 Q-24 4 -20 -6Z', C.gold);                 // 体
      stroke(g, 'M-12 2 Q-4 8 6 2 M-12 8 Q-4 14 4 9', C.red2, 0.7);
      fill(g, 'M-16 -2 Q-31 -12 -29 -30 Q-29 -41 -20 -43 Q-11 -43 -11 -34 Q-18 -32 -18 -24 Q-16 -14 -7 -8Z', C.gold2);   // 首と頭
      fill(g, 'M-23 -42 Q-28 -55 -19 -50 Q-19 -60 -12 -50 Q-5 -55 -9 -41Z', C.red);                        // とさか
      fill(g, 'M-28 -35 L-41 -31 L-27 -28Z', C.gold); circ(g, -21, -35.5, 1.5, C.sumi);
      stroke(g, 'M-6 16 L-8 31 M2 17 L4 31 M-8 31 L-13 33 M-8 31 L-4 34 M4 31 L0 34 M4 31 L9 33', C.sumi, 1.3);
    });
  }
  function tanzaku(g, kind, text, R) {
    at(g, 50 + (R() - 0.5) * 6, 84, (R() - 0.5) * 0.12, 1, function () {
      var c = kind === 'ao' ? C.ai : C.red;
      g.fillStyle = 'rgba(20,14,10,0.28)'; g.fillRect(-11.5, -50, 26, 106);
      g.fillStyle = c; g.fillRect(-13, -52, 26, 106); g.fillStyle = kind === 'ao' ? C.ai2 : '#dd4a34'; g.fillRect(-13, -52, 4, 106);
      g.strokeStyle = C.gold; g.lineWidth = 0.9; g.strokeRect(-10.6, -49.6, 21.2, 101.2); g.strokeStyle = C.sumi; g.lineWidth = 0.8; g.strokeRect(-13, -52, 26, 106);
      g.fillStyle = C.paper; g.beginPath(); g.arc(0, -45.5, 1.6, 0, 6.2832); g.fill(); g.strokeStyle = C.gold; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -45.5); g.quadraticCurveTo(-6, -60, 3, -66); g.moveTo(0, -45.5); g.quadraticCurveTo(7, -58, -2, -64); g.stroke();   // 短冊の穴と紐
      if (text) { g.fillStyle = C.sumi; g.font = '900 15px "Hiragino Mincho ProN","Yu Mincho",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (var i = 0; i < text.length; i++) g.fillText(text[i], 1, -38 + i * (84 / Math.max(1, text.length - 1)) * (text.length > 1 ? 1 : 0)); }
    });
  }
  // ---- 1 枚を描く ----
  var PLANT = [
    function (g, R, k) { pine(g, R, k > 0); }, function (g, R, k) { plum(g, R, k > 1); }, function (g, R, k) { sakura(g, R, k === 9); },
    function (g, R, k) { wisteria(g, R, k > 1 ? 5 : 4); }, function (g, R, k) { iris(g, R, k > 1 ? 4 : 3); }, function (g, R, k) { peony(g, R, k > 1 ? 3 : 2); },
    function (g, R, k) { hagi(g, R, k > 1 ? 6 : 5); }, function (g, R, k) { susuki(g, R, k === 9 ? C.red : null); }, function (g, R, k) { kiku(g, R, k > 1 ? 4 : 3); },
    function (g, R, k) { momiji(g, R, k > 1 ? 15 : 11); }, function (g, R, k) { willow(g, R, k > 1 ? 9 : 7); }, function (g, R, k) { kiri(g, R, k > 1 ? 4 : 3, null); }
  ];
  function drawCard(g, id) {
    var mo = id >> 2, ix = id & 3, R = rng(id * 977 + 13);
    var grd = g.createLinearGradient(0, 0, 0, 162); grd.addColorStop(0, C.paper); grd.addColorStop(1, C.paper2); g.fillStyle = grd; g.fillRect(0, 0, 100, 162);
    var kinds = [['H', 'R', 'K', 'K'], ['T', 'R', 'K', 'K'], ['H', 'R', 'K', 'K'], ['T', 'R', 'K', 'K'], ['T', 'R', 'K', 'K'], ['T', 'R', 'K', 'K'], ['T', 'R', 'K', 'K'], ['H', 'T', 'K', 'K'], ['T', 'R', 'K', 'K'], ['T', 'R', 'K', 'K'], ['H', 'T', 'R', 'K'], ['H', 'K', 'K', 'K']][mo], kd = kinds[ix];
    g.save(); g.beginPath(); g.rect(3.5, 3.5, 93, 155); g.clip();
    if (ix % 2 && kd === 'K') { g.translate(100, 0); g.scale(-1, 1); }   // かすの 2 枚目は左右を返し、乱数もちがう(同じ絵の複製にしない)
    if (mo === 0 && ix === 0) { sun(g, 30, 34, 19); pine(g, R, false); g.restore(); g.save(); g.beginPath(); g.rect(5, 5, 90, 152); g.clip(); crane(g); }
    else if (mo === 2 && ix === 0) { sakura(g, R, true); curtain(g); }
    else if (mo === 7 && ix === 0) { susuki(g, R, C.red); moon(g, 52, 50, 27); }
    else if (mo === 7 && ix === 1) { susuki(g, R, C.red2); goose(g, 30, 36, 0.62, -0.2); goose(g, 62, 52, 0.7, 0.1); goose(g, 40, 76, 0.56, -0.05); }
    else if (mo === 10 && ix === 0) { willow(g, R, 6); rainScene(g, R); }
    else if (mo === 10 && ix === 3) { g.fillStyle = C.red2; g.fillRect(0, 0, 100, 162); g.fillStyle = C.sumi; g.fillRect(0, 0, 100, 60); stroke(g, 'M0 60 L16 78 L30 58 L46 80 L62 56 L78 80 L100 60', C.gold, 2); willow(g, R, 6); circ(g, 54, 118, 18, C.sumi); circ(g, 54, 118, 12, C.red); stroke(g, 'M54 106 L54 130 M42 118 L66 118', C.gold, 1.2); }
    else if (mo === 11 && ix === 0) { kiri(g, R, 3, null); phoenix(g); }
    else if (mo === 11 && ix === 3) { kiri(g, R, 4, C.gold); }
    else {
      PLANT[mo](g, R, kd === 'K' ? ix : kd === 'R' ? 1 : 0);
      if (kd === 'T') {
        if (mo === 1) smallBird(g, 54, 70, 1.25, C.green, C.gold2, false);
        if (mo === 3) cuckoo(g);
        if (mo === 4) bridge(g);
        if (mo === 5) { butterfly(g, 34, 34, -0.4, 0.8, C.gold, C.red); butterfly(g, 68, 60, 0.5, 0.62, C.gold2, C.ai); }
        if (mo === 6) boar(g);
        if (mo === 8) sakeCup(g);
        if (mo === 9) deer(g);
        if (mo === 10) swallow(g);
      }
      if (kd === 'R') tanzaku(g, mo === 5 || mo === 8 || mo === 9 ? 'ao' : 'aka', mo === 0 || mo === 1 ? 'あかよろし' : mo === 2 ? 'みよしの' : '', R);
    }
    g.restore();
    // 紙の繊維と刷りのむら
    for (var b2 = 0; b2 < 26; b2++) { var bx = R() * 100, by = R() * 162, br = 14 + R() * 30, bg = g.createRadialGradient(bx, by, 0, bx, by, br); bg.addColorStop(0, R() > 0.5 ? 'rgba(120,84,40,0.07)' : 'rgba(255,248,228,0.08)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = bg; g.fillRect(bx - br, by - br, br * 2, br * 2); }
    for (var i = 0; i < 520; i++) { var x = R() * 100, y = R() * 162, l = 1.5 + R() * 7, a = R() * 6.28; g.strokeStyle = R() > 0.5 ? 'rgba(255,250,235,0.13)' : 'rgba(70,45,20,0.09)'; g.lineWidth = 0.25 + R() * 0.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (R() - 0.5) * 2, y + Math.sin(a) * l * 0.5 + (R() - 0.5) * 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    g.fillStyle = 'rgba(239,229,204,0.5)'; for (var q = 0; q < 380; q++) { var sx = R() * 100, sy = R() * 162, ss = 0.15 + R() * R() * 0.9; g.fillRect(sx, sy, ss, ss * (0.5 + R())); }   // 刷りのかすれ
    // 裏紙を折り返した黒い縁
    g.strokeStyle = C.sumi; g.lineWidth = 4.4; g.strokeRect(1.8, 1.8, 96.4, 158.4);
    
    return kd;
  }
  var RANK = { H: [0.42, 0.7], T: [0.06, 0.85], R: [0.04, 0.6], K: [0.0, 0.14] };
  function face(id, w, h) {
    w = w || 400; h = h || Math.round(w * 1.62);
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var g = cv.getContext('2d'); g.scale(w / 100, h / 162);
    var kd = drawCard(g, id);
    // 箔の地図:色から作る(黒は光らせない・金と朱は強く)。R = ホロ、G = 金箔
    var fw = w >> 1, fh = h >> 1, fc = document.createElement('canvas'); fc.width = fw; fc.height = fh; var fg = fc.getContext('2d'); fg.drawImage(cv, 0, 0, fw, fh);
    var im = fg.getImageData(0, 0, fw, fh), d = im.data, rk = RANK[kd];
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0, dark = mx < 70 ? 0 : 1;
      var gold = (r > 180 && gg > 130 && b < 140 && r - b > 80) ? 1 : 0;
      var redish = (r > 140 && gg < 95 && b < 95) ? 0.12 : 1; d[i] = Math.min(255, 255 * dark * redish * (rk[0] + rk[1] * (gold ? 1 : sat * 0.3)));   // ホロは地と金のところ。朱や藍の絵は色を変えない d[i + 1] = 255 * gold; d[i + 2] = 0; d[i + 3] = 255;
    }
    fg.putImageData(im, 0, 0);
    return { face: cv, foil: fc, kind: kd };
  }
  root.HanafudaArt = { face: face, draw: drawCard, colors: C };
})(typeof self !== 'undefined' ? self : this);
