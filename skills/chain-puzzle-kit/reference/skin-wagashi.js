/* chain-puzzle-kit / skin-wagashi.js — a hand-drawn "Japanese sweets" skin, no image files (MIT)
 * 和菓子の見た目(画像ファイル 0 枚、全部 Canvas で描く)。漆のお盆に、桜・抹茶・栗・ようかん・琥珀糖・大福。
 * 色だけでなく形も全部ちがう(色の見分けにくい人のため)。st.shapes = true で印と輪郭を強める。
 * 自分の題材に替えるときは、このファイルを写して PIECES / BALLS の絵を描き替える(SKILL.md の「見た目を替える」)。
 */
(function (root) {
  'use strict';
  var CPK = root.CPK, TAU = Math.PI * 2;
  var FILL = ['#f5a9bb', '#9fbe5c', '#ecb44c', '#93504f', '#7cc3dd', '#fbf5ea', '#ffd45a', '#8b7669'];
  var DARK = ['#d77f95', '#73933c', '#b98225', '#6b3336', '#4a97b5', '#cbb9a2', '#d9a520', '#54443c'];
  var LITE = ['#fdd6de', '#c9df92', '#f9dc93', '#b97b75', '#bfe6f1', '#ffffff', '#fff2b0', '#b5a397'];
  var INK = '#4a2f27', CREAM = '#f9ecd6';
  var BALL = ['#ffe08a', '#f5a9bb', '#9fbe5c', '#f3dc9a', '#fbf5ea', '#b9772f', '#f3a2b5', '#7a3f1c', '#f8ebb0'];
  var BALL_DARK = ['#d9a520', '#d77f95', '#73933c', '#b9691f', '#cbb9a2', '#8f5320', '#d77f95', '#55270f', '#d8c26a'];

  var cache = new Map();
  function sprite(key, size, draw) {
    var dpr = Math.min(2.5, root.devicePixelRatio || 1), px = Math.max(4, Math.ceil(size * dpr)), k = key + '|' + px, c = cache.get(k);
    if (!c) {
      if (cache.size > 400) cache.clear();
      c = root.document.createElement('canvas'); c.width = c.height = px;
      var g = c.getContext('2d'); g.scale(px / 2, px / 2); g.translate(1, 1); g.lineJoin = 'round'; g.lineCap = 'round';
      draw(g); cache.set(k, c);
    }
    return c;
  }

  function grad(g, R, lite, fill, dark) {
    var gr = g.createRadialGradient(-0.35 * R, -0.45 * R, 0.05 * R, 0, 0, 1.25 * R);
    gr.addColorStop(0, lite); gr.addColorStop(0.5, fill); gr.addColorStop(1, dark);
    return gr;
  }
  function shadow(g, R, w) { g.fillStyle = 'rgba(15,8,4,0.3)'; g.beginPath(); g.ellipse(0, R * 0.97, R * (w || 0.78), R * 0.17, 0, 0, TAU); g.fill(); }
  function gloss(g, R, x, y) { g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(x == null ? -0.34 * R : x, y == null ? -0.5 * R : y, 0.2 * R, 0.1 * R, -0.5, 0, TAU); g.fill(); }
  function face(g, R, mood, col, y, s) {
    s = s || 1; y = y || 0;
    var ex = 0.27 * R * s, er = 0.075 * R * s;
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.055 * R * s;
    if (mood === 'tame' || mood === 'pop') {
      g.beginPath(); g.moveTo(-ex - er, y - er); g.lineTo(-ex + er, y); g.lineTo(-ex - er, y + er); g.stroke();
      g.beginPath(); g.moveTo(ex + er, y - er); g.lineTo(ex - er, y); g.lineTo(ex + er, y + er); g.stroke();
      g.beginPath(); g.ellipse(0, y + 0.2 * R * s, 0.06 * R * s, 0.075 * R * s, 0, 0, TAU); g.fill();
    } else if (mood === 'calm') {
      g.beginPath(); g.arc(-ex, y, er * 1.3, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.beginPath(); g.arc(ex, y, er * 1.3, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.beginPath(); g.arc(0, y + 0.13 * R * s, 0.09 * R * s, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    } else if (mood === 'grump') {
      g.beginPath(); g.moveTo(-ex - er * 1.3, y); g.lineTo(-ex + er * 1.3, y); g.stroke();
      g.beginPath(); g.moveTo(ex - er * 1.3, y); g.lineTo(ex + er * 1.3, y); g.stroke();
      g.beginPath(); g.arc(0, y + 0.3 * R * s, 0.09 * R * s, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke();
    } else {
      g.beginPath(); g.arc(-ex, y, er, 0, TAU); g.fill(); g.beginPath(); g.arc(ex, y, er, 0, TAU); g.fill();
      g.beginPath();
      if (mood === 'fall') { g.arc(0, y + 0.13 * R * s, 0.085 * R * s, 0, Math.PI); g.fill(); }
      else { g.arc(0, y + 0.1 * R * s, 0.1 * R * s, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke(); }
    }
  }
  function cheeks(g, R, y, a) {
    g.fillStyle = 'rgba(236,110,120,' + (a || 0.36) + ')';
    g.beginPath(); g.ellipse(-0.45 * R, (y || 0) + 0.15 * R, 0.11 * R, 0.07 * R, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(0.45 * R, (y || 0) + 0.15 * R, 0.11 * R, 0.07 * R, 0, 0, TAU); g.fill();
  }
  function outline(g, R, col, strong) { g.strokeStyle = strong ? '#2a1a14' : col; g.lineWidth = (strong ? 0.11 : 0.055) * R; g.stroke(); }
  function dots(g, n, R, col, seed, r, yMin, yMax) {
    var rnd = CPK.rng(seed); g.fillStyle = col;
    for (var i = 0; i < n; i++) { var a = rnd() * TAU, d = Math.sqrt(rnd()) * R * 0.8, x = Math.cos(a) * d, y = Math.sin(a) * d; if (yMin != null && (y < yMin || y > yMax)) continue; g.beginPath(); g.arc(x, y, r * (0.6 + rnd() * 0.8), 0, TAU); g.fill(); }
  }
  /* 形の印(色の見分けにくい人のため) */
  function badge(g, R, kind, text) {
    var x = 0.6 * R, y = 0.6 * R, r = 0.3 * R;
    g.fillStyle = '#fffdf8'; g.strokeStyle = '#2a1a14'; g.lineWidth = 0.05 * R;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#2a1a14';
    if (text != null) { g.font = 'bold ' + (r * 1.5) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + r * 0.08); return; }
    var q = r * 0.58; g.beginPath();
    if (kind === 1) g.arc(x, y, q * 0.8, 0, TAU);
    else if (kind === 4) g.rect(x - q * 0.75, y - q * 0.75, q * 1.5, q * 1.5);
    else if (kind === 6) g.rect(x - q, y - q * 0.28, q * 2, q * 0.56);
    else if (kind === 8) { g.lineWidth = 0.07 * R; g.moveTo(x - q * 0.7, y - q * 0.7); g.lineTo(x + q * 0.7, y + q * 0.7); g.moveTo(x + q * 0.7, y - q * 0.7); g.lineTo(x - q * 0.7, y + q * 0.7); g.stroke(); return; }
    else {
      var n = kind === 2 ? 3 : kind === 3 ? 4 : kind === 5 ? 6 : 10;
      for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + i * TAU / n, rr = (kind === 7 && i % 2) ? q * 0.5 : q; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr + (kind === 2 ? q * 0.15 : 0)); }
      g.closePath();
    }
    g.fill();
  }

  function kuriPath(g, R) {
    g.beginPath(); g.moveTo(0, -1.04 * R);
    g.bezierCurveTo(0.42 * R, -0.8 * R, 1.02 * R, -0.3 * R, 0.97 * R, 0.3 * R); g.bezierCurveTo(0.92 * R, 0.86 * R, 0.4 * R, 0.95 * R, 0, 0.95 * R);
    g.bezierCurveTo(-0.4 * R, 0.95 * R, -0.92 * R, 0.86 * R, -0.97 * R, 0.3 * R); g.bezierCurveTo(-1.02 * R, -0.3 * R, -0.42 * R, -0.8 * R, 0, -1.04 * R); g.closePath();
  }
  /* ---------- grid pieces 盤の玉(1..6 の色・7 = 星・8 = おこげ) ---------- */
  var PIECES = [null,
    function (g, R, mood, strong) {            // 1 桜:五弁の花
      var i, a, c = 0;
      shadow(g, R);
      g.beginPath();
      for (i = 0; i < 5; i++) { a = -Math.PI / 2 + i * TAU / 5; g.moveTo(Math.cos(a) * 0.5 * R + 0.52 * R, Math.sin(a) * 0.5 * R); g.arc(Math.cos(a) * 0.5 * R, Math.sin(a) * 0.5 * R, 0.52 * R, 0, TAU); }
      outline(g, R, DARK[c], strong); g.lineWidth = (strong ? 0.2 : 0.1) * R; g.stroke();
      g.fillStyle = grad(g, R, LITE[c], FILL[c], DARK[c]); g.fill();
      g.beginPath(); g.arc(0, 0, 0.55 * R, 0, TAU); g.fill();
      g.strokeStyle = DARK[c]; g.lineWidth = 0.045 * R;
      for (i = 0; i < 5; i++) { a = -Math.PI / 2 + i * TAU / 5; g.beginPath(); g.moveTo(Math.cos(a) * 0.98 * R, Math.sin(a) * 0.98 * R); g.lineTo(Math.cos(a) * 0.78 * R, Math.sin(a) * 0.78 * R); g.stroke(); }
      gloss(g, R, -0.3 * R, -0.62 * R); cheeks(g, R, 0.02 * R); face(g, R, mood, INK, 0.02 * R);
    },
    function (g, R, mood, strong) {            // 2 抹茶:まるい草だんご
      var c = 1; shadow(g, R);
      g.beginPath(); g.arc(0, 0, 0.93 * R, 0, TAU); g.fillStyle = grad(g, R, LITE[c], FILL[c], DARK[c]); g.fill(); outline(g, R, DARK[c], strong);
      dots(g, 16, R, 'rgba(90,120,40,0.35)', 11, 0.035 * R);
      g.fillStyle = '#5f8a2e'; g.beginPath(); g.ellipse(0.3 * R, -0.62 * R, 0.25 * R, 0.11 * R, -0.5, 0, TAU); g.fill();
      g.strokeStyle = '#c9df92'; g.lineWidth = 0.03 * R; g.beginPath(); g.moveTo(0.1 * R, -0.52 * R); g.lineTo(0.5 * R, -0.72 * R); g.stroke();
      gloss(g, R); cheeks(g, R, 0.05 * R); face(g, R, mood, INK, 0.05 * R);
    },
    function (g, R, mood, strong) {            // 3 栗:とがった栗の形
      var c = 2; shadow(g, R, 0.85);
      kuriPath(g, R);
      g.fillStyle = grad(g, R, LITE[c], FILL[c], DARK[c]); g.fill();
      g.save(); g.clip(); g.fillStyle = '#a8702a'; g.beginPath(); g.ellipse(0, 1.05 * R, 1.3 * R, 0.55 * R, 0, 0, TAU); g.fill();
      g.fillStyle = '#fbe9c0'; for (var i = -3; i <= 3; i++) { g.beginPath(); g.arc(i * 0.2 * R, 0.72 * R + Math.abs(i) * 0.012 * R, 0.035 * R, 0, TAU); g.fill(); }
      g.restore();
      kuriPath(g, R); outline(g, R, DARK[c], strong); gloss(g, R, -0.3 * R, -0.42 * R); cheeks(g, R, 0.08 * R); face(g, R, mood, INK, 0.08 * R);
    },
    function (g, R, mood, strong) {            // 4 あずき:四角いようかん
      var c = 3, q = 0.86 * R; shadow(g, R, 0.9);
      g.beginPath(); g.roundRect(-q, -q, q * 2, q * 2, 0.28 * R); g.fillStyle = grad(g, R, LITE[c], FILL[c], DARK[c]); g.fill();
      g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(0, -1.1 * R, 1.2 * R, 0.6 * R, 0, 0, TAU); g.fill(); g.restore();
      g.beginPath(); g.roundRect(-q, -q, q * 2, q * 2, 0.28 * R); outline(g, R, DARK[c], strong);
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.roundRect(-0.62 * R, -0.68 * R, 0.5 * R, 0.1 * R, 0.05 * R); g.fill();
      face(g, R, mood, CREAM, 0.08 * R);
    },
    function (g, R, mood, strong) {            // 5 琥珀糖:六角の水色
      var c = 4, i, a; shadow(g, R, 0.8);
      g.beginPath(); for (i = 0; i < 6; i++) { a = -Math.PI / 2 + i * TAU / 6; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.98 * R, Math.sin(a) * 0.98 * R); } g.closePath();
      g.fillStyle = grad(g, R, LITE[c], FILL[c], DARK[c]); g.fill(); outline(g, R, DARK[c], strong);
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.035 * R; g.fillStyle = 'rgba(255,255,255,0.2)';
      g.beginPath(); for (i = 0; i < 6; i++) { a = -Math.PI / 2 + i * TAU / 6; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.66 * R, Math.sin(a) * 0.66 * R); } g.closePath(); g.fill(); g.stroke();
      for (i = 0; i < 6; i++) { a = -Math.PI / 2 + i * TAU / 6; g.beginPath(); g.moveTo(Math.cos(a) * 0.66 * R, Math.sin(a) * 0.66 * R); g.lineTo(Math.cos(a) * 0.96 * R, Math.sin(a) * 0.96 * R); g.stroke(); }
      face(g, R, mood, '#1f4d63', 0.03 * R, 0.92);
    },
    function (g, R, mood, strong) {            // 6 白:ひらたい大福
      var c = 5; shadow(g, R, 0.92);
      g.beginPath(); g.ellipse(0, 0.12 * R, 1.0 * R, 0.8 * R, 0, 0, TAU); g.fillStyle = grad(g, R, '#ffffff', FILL[c], DARK[c]); g.fill(); outline(g, R, DARK[c], strong);
      dots(g, 10, R, 'rgba(203,185,162,0.5)', 5, 0.03 * R, -0.5 * R, 0.6 * R);
      cheeks(g, R, 0.14 * R, 0.5); face(g, R, mood, INK, 0.14 * R);
    },
    function (g, R, mood, strong) {            // 7 星(こんぺいとう):どの色にもつながる
      var c = 6, i, a; shadow(g, R, 0.75);
      g.beginPath(); for (i = 0; i <= 72; i++) { a = i * TAU / 72; var rr = R * (0.84 + 0.14 * Math.cos(a * 8)); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath();
      g.fillStyle = grad(g, R, LITE[c], FILL[c], DARK[c]); g.fill(); outline(g, R, DARK[c], strong);
      var cols = [FILL[0], FILL[4], FILL[1], '#fffdf8'];
      for (i = 0; i < 8; i++) { a = i * TAU / 8; g.fillStyle = cols[i % 4]; g.beginPath(); g.arc(Math.cos(a) * 0.86 * R, Math.sin(a) * 0.86 * R, 0.1 * R, 0, TAU); g.fill(); }
      gloss(g, R, -0.28 * R, -0.42 * R); face(g, R, mood === 'idle' ? 'fall' : mood, INK, 0.02 * R);
    },
    function (g, R, mood, strong) {            // 8 おこげ:邪魔な石
      var c = 7; shadow(g, R);
      g.beginPath(); g.arc(0, 0, 0.9 * R, 0, TAU); g.fillStyle = grad(g, R, LITE[c], FILL[c], DARK[c]); g.fill(); outline(g, R, DARK[c], strong);
      g.strokeStyle = 'rgba(30,20,15,0.55)'; g.lineWidth = 0.04 * R;
      g.beginPath(); g.moveTo(-0.6 * R, -0.5 * R); g.lineTo(-0.3 * R, -0.3 * R); g.lineTo(-0.4 * R, -0.05 * R); g.moveTo(0.5 * R, 0.6 * R); g.lineTo(0.3 * R, 0.4 * R); g.lineTo(0.55 * R, 0.2 * R); g.stroke();
      face(g, R, mood === 'idle' ? 'grump' : mood, CREAM, -0.02 * R);
    }];

  /* ---------- merge balls 合体する和菓子(小さい順)。-1 = 小石 ---------- */
  function circle(g, R, c) { g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = grad(g, R, '#ffffff', BALL[c], BALL_DARK[c]); g.fill(); }
  var BALLS_DRAW = [
    function (g, R, mood, strong) {            // 0 こんぺいとう
      g.beginPath(); for (var i = 0; i <= 64; i++) { var a = i * TAU / 64, rr = R * (0.9 + 0.1 * Math.cos(a * 8)); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath();
      g.fillStyle = grad(g, R, '#fffbe0', BALL[0], BALL_DARK[0]); g.fill(); outline(g, R, BALL_DARK[0], strong); face(g, R, mood, INK, 0.02 * R, 1.25);
    },
    function (g, R, mood, strong) { circle(g, R, 1); outline(g, R, BALL_DARK[1], strong); gloss(g, R); cheeks(g, R, 0.04 * R); face(g, R, mood, INK, 0.04 * R, 1.1); },   // 1 さくら団子
    function (g, R, mood, strong) {            // 2 草だんご
      circle(g, R, 2); outline(g, R, BALL_DARK[2], strong); dots(g, 14, R, 'rgba(90,120,40,0.35)', 3, 0.035 * R);
      g.fillStyle = '#5f8a2e'; g.beginPath(); g.ellipse(0.3 * R, -0.62 * R, 0.25 * R, 0.11 * R, -0.5, 0, TAU); g.fill();
      gloss(g, R); cheeks(g, R, 0.05 * R); face(g, R, mood, INK, 0.05 * R, 1.05);
    },
    function (g, R, mood, strong) {            // 3 みたらし:たれがかかっている
      circle(g, R, 3);
      g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
      g.fillStyle = '#b9691f'; g.beginPath(); g.moveTo(-R, -R); g.lineTo(R, -R); g.lineTo(R, -0.2 * R);
      g.bezierCurveTo(0.75 * R, 0.05 * R, 0.6 * R, -0.3 * R, 0.4 * R, -0.12 * R); g.bezierCurveTo(0.25 * R, 0.1 * R, 0.1 * R, -0.3 * R, -0.1 * R, -0.15 * R);
      g.bezierCurveTo(-0.3 * R, 0.08 * R, -0.5 * R, -0.3 * R, -0.65 * R, -0.1 * R); g.bezierCurveTo(-0.8 * R, 0.0, -0.9 * R, -0.2 * R, -R, -0.25 * R); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,230,170,0.55)'; g.beginPath(); g.ellipse(-0.3 * R, -0.62 * R, 0.26 * R, 0.09 * R, -0.4, 0, TAU); g.fill();
      g.restore();
      g.beginPath(); g.arc(0, 0, R, 0, TAU); outline(g, R, BALL_DARK[3], strong); cheeks(g, R, 0.3 * R); face(g, R, mood, INK, 0.3 * R, 0.95);
    },
    function (g, R, mood, strong) {            // 4 いちご大福:いちごが透けている
      circle(g, R, 4);
      g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
      var gr = g.createRadialGradient(0, -0.5 * R, 0, 0, -0.5 * R, 0.6 * R); gr.addColorStop(0, 'rgba(236,84,96,0.85)'); gr.addColorStop(0.7, 'rgba(240,120,130,0.5)'); gr.addColorStop(1, 'rgba(240,120,130,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, -0.5 * R, 0.6 * R, 0, TAU); g.fill();
      g.fillStyle = '#6fa23c'; g.beginPath(); g.ellipse(-0.1 * R, -0.86 * R, 0.14 * R, 0.06 * R, 0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0.1 * R, -0.86 * R, 0.14 * R, 0.06 * R, -0.5, 0, TAU); g.fill();
      g.restore();
      g.beginPath(); g.arc(0, 0, R, 0, TAU); outline(g, R, BALL_DARK[4], strong); cheeks(g, R, 0.22 * R, 0.5); face(g, R, mood, INK, 0.22 * R, 0.95);
    },
    function (g, R, mood, strong) {            // 5 どら焼き
      g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = '#ecc983'; g.fill();
      g.beginPath(); g.arc(0, 0, 0.86 * R, 0, TAU); g.fillStyle = grad(g, R, '#d79a4b', BALL[5], BALL_DARK[5]); g.fill();
      g.beginPath(); g.arc(0, 0, R, 0, TAU); outline(g, R, BALL_DARK[5], strong);
      g.fillStyle = 'rgba(255,235,190,0.4)'; g.beginPath(); g.ellipse(-0.3 * R, -0.48 * R, 0.24 * R, 0.1 * R, -0.5, 0, TAU); g.fill();
      face(g, R, mood, CREAM, 0.04 * R, 0.95);
    },
    function (g, R, mood, strong) {            // 6 桜餅:葉っぱの帯
      circle(g, R, 6); dots(g, 40, R, 'rgba(215,127,149,0.5)', 9, 0.03 * R);
      g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
      g.fillStyle = '#5f8a2e'; g.beginPath(); g.moveTo(-R, 0.22 * R); g.quadraticCurveTo(0, 0.02 * R, R, 0.22 * R); g.lineTo(R, 0.74 * R); g.quadraticCurveTo(0, 0.96 * R, -R, 0.74 * R); g.closePath(); g.fill();
      g.strokeStyle = '#8fb558'; g.lineWidth = 0.035 * R; g.beginPath(); g.moveTo(-R, 0.5 * R); g.quadraticCurveTo(0, 0.52 * R, R, 0.5 * R); g.stroke();
      for (var i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 0.25 * R, 0.5 * R); g.lineTo(i * 0.25 * R + 0.1 * R, 0.3 * R); g.moveTo(i * 0.25 * R, 0.5 * R); g.lineTo(i * 0.25 * R + 0.1 * R, 0.7 * R); g.stroke(); }
      g.restore();
      g.beginPath(); g.arc(0, 0, R, 0, TAU); outline(g, R, BALL_DARK[6], strong); gloss(g, R); cheeks(g, R, -0.2 * R); face(g, R, mood, INK, -0.2 * R, 0.9);
    },
    function (g, R, mood, strong) {            // 7 栗まんじゅう:つやのある焼き色
      g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = '#ecb44c'; g.fill();
      g.save(); g.clip();
      g.fillStyle = grad(g, R, '#b0672c', BALL[7], BALL_DARK[7]); g.beginPath(); g.ellipse(0, -0.35 * R, 1.25 * R, 0.95 * R, 0, 0, TAU); g.fill();
      g.fillStyle = '#fbe9c0'; for (var i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(i * 0.13 * R, -0.68 * R + Math.abs(i) * 0.02 * R, 0.035 * R, 0.05 * R, i * 0.3, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(255,220,170,0.35)'; g.beginPath(); g.ellipse(-0.42 * R, -0.5 * R, 0.2 * R, 0.08 * R, -0.6, 0, TAU); g.fill();
      g.restore();
      g.beginPath(); g.arc(0, 0, R, 0, TAU); outline(g, R, BALL_DARK[7], strong); face(g, R, mood, CREAM, -0.08 * R, 0.85);
    },
    function (g, R, mood, strong) {            // 8 満月:いちばん大きい
      circle(g, R, 8);
      g.fillStyle = 'rgba(190,160,70,0.2)';
      g.beginPath(); g.ellipse(-0.45 * R, -0.35 * R, 0.22 * R, 0.17 * R, 0.4, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0.5 * R, 0.4 * R, 0.2 * R, 0.14 * R, -0.3, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(0.38 * R, -0.55 * R, 0.1 * R, 0.08 * R, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-0.3 * R, 0.62 * R, 0.13 * R, 0.09 * R, 0, 0, TAU); g.fill();
      g.beginPath(); g.arc(0, 0, R, 0, TAU); outline(g, R, BALL_DARK[8], strong); cheeks(g, R, 0.05 * R, 0.4); face(g, R, mood === 'idle' ? 'calm' : mood, INK, 0.02 * R, 0.8);
    }];

  var bgCache = new Map();
  function bgCanvas(W, H) {
    var k = W + 'x' + H, c = bgCache.get(k);
    if (c) return c;
    if (bgCache.size > 8) bgCache.clear();
    c = root.document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), r = 26, row = 0, x, y;
    g.fillStyle = '#f5eddd'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(186,150,98,0.17)'; g.lineWidth = 1.2;              // 青海波 seigaiha waves
    for (y = H + r; y > -r; y -= r * 0.5, row++) for (x = (row % 2) * r - r; x < W + r; x += r * 2) for (var k2 = 1; k2 <= 3; k2++) { g.beginPath(); g.arc(x, y, r * k2 / 3, Math.PI, TAU); g.stroke(); }
    var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,252,244,0.75)'); gr.addColorStop(0.45, 'rgba(255,252,244,0.25)'); gr.addColorStop(1, 'rgba(240,226,200,0.35)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    bgCache.set(k, c); return c;
  }

  CPK.skins = CPK.skins || {};
  CPK.skins.wagashi = {
    name: { ja: '和菓子', en: 'Wagashi' },
    font: 'bold {px}px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "Songti SC", Georgia, serif',
    ink: '#3b2a24', paper: '#fffaf0', accent: '#c8402d', dim: '#8a7565', gauge: '#c98a2b',
    pieceNames: [null, { ja: '桜', en: 'Sakura' }, { ja: '抹茶', en: 'Matcha' }, { ja: '栗', en: 'Chestnut' }, { ja: 'ようかん', en: 'Yokan' }, { ja: '琥珀糖', en: 'Kohakuto' }, { ja: '大福', en: 'Daifuku' }, { ja: '星', en: 'Star' }, { ja: 'おこげ', en: 'Burnt' }],
    ballNames: [{ ja: 'こんぺいとう', en: 'Konpeito' }, { ja: 'さくら団子', en: 'Sakura dango' }, { ja: '草だんご', en: 'Kusa dango' }, { ja: 'みたらし', en: 'Mitarashi' }, { ja: 'いちご大福', en: 'Ichigo daifuku' }, { ja: 'どら焼き', en: 'Dorayaki' }, { ja: '桜餅', en: 'Sakura mochi' }, { ja: '栗まんじゅう', en: 'Kuri manju' }, { ja: '満月', en: 'Full moon' }],
    color: function (c) { return c === 4 ? '#b8706b' : FILL[c - 1] || '#fff'; },
    ballColor: function (t) { return t < 0 ? FILL[7] : (t === 7 ? '#c98a4a' : BALL[t % BALL.length]); },
    background: function (ctx, W, H) { ctx.drawImage(bgCanvas(Math.ceil(W), Math.ceil(H)), 0, 0); },
    /* 漆のお盆 lacquer tray */
    tray: function (ctx, x, y, w, h, o) {
      var f = o.mini ? 2.5 : Math.max(5, Math.min(11, (o.cell || 30) * 0.24)), r = o.mini ? 4 : 12, g;
      if (!o.mini) { ctx.fillStyle = 'rgba(70,40,20,0.16)'; ctx.beginPath(); ctx.roundRect(x - f - 1, y - f + 5, w + 2 * f + 2, h + 2 * f + 2, r + 3); ctx.fill(); }
      g = ctx.createLinearGradient(0, y - f, 0, y + h + f); g.addColorStop(0, '#9a3a2c'); g.addColorStop(1, '#6a231b');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - f, y - f, w + 2 * f, h + 2 * f, r); ctx.fill();
      if (!o.mini) { ctx.strokeStyle = 'rgba(232,196,120,0.75)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(x - f * 0.42, y - f * 0.42, w + f * 0.84, h + f * 0.84, r * 0.6); ctx.stroke(); }
      g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#352a27'); g.addColorStop(1, '#231b19');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, w, h, o.mini ? 2 : 5); ctx.fill();
      if (o.mini) return;
      ctx.fillStyle = 'rgba(255,240,220,0.035)';
      if (o.kind === 'drop') { for (var i = 0; i < o.cols; i += 2) ctx.fillRect(x + i * o.cell, y, o.cell, h); }
      else if (o.kind === 'trace') { for (var yy = 0; yy < o.rows; yy++) for (var xx = (yy % 2); xx < o.cols; xx += 2) ctx.fillRect(x + xx * o.cell, y + yy * o.cell, o.cell, o.cell); }
    },
    link: function (ctx, c, x1, y1, x2, y2, size) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = DARK[c - 1]; ctx.lineWidth = size * 0.46; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = FILL[c - 1]; ctx.lineWidth = size * 0.36; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    },
    piece: function (ctx, c, x, y, size, st) {
      var mood = st.mood || 'idle', strong = !!st.shapes, box = Math.round(size * 1.3), fn = PIECES[c] || PIECES[8];
      var img = sprite('p' + c + mood + (strong ? 's' : ''), box, function (g) { fn(g, 0.66, mood, strong); if (strong) badge(g, 0.66, c); });
      var sx = st.sx == null ? 1 : st.sx, sy = st.sy == null ? 1 : st.sy, a = st.alpha == null ? 1 : st.alpha;
      if (a < 1) ctx.globalAlpha = a;
      ctx.drawImage(img, x - box * sx / 2, y - box * sy / 2, box * sx, box * sy);
      if (a < 1) ctx.globalAlpha = 1;
    },
    ball: function (ctx, tier, x, y, r, st) {
      var mood = st.mood || 'idle', strong = !!st.shapes, box = Math.max(6, Math.round(r * 2.6)), R = 2 / 2.6;
      var img = tier < 0 ? sprite('stone', box, function (g) { g.translate(0, 0); PIECES[8](g, R * 1.08, 'idle', strong); })
        : sprite('b' + tier + mood + (strong ? 's' : ''), box, function (g) { BALLS_DRAW[tier % BALLS_DRAW.length](g, R, mood, strong); if (strong) badge(g, R, 0, tier + 1); });
      var sx = st.sx == null ? 1 : st.sx, sy = st.sy == null ? 1 : st.sy, a = st.alpha == null ? 1 : st.alpha;
      ctx.save(); ctx.translate(x, y); if (st.angle) ctx.rotate(st.angle); if (a < 1) ctx.globalAlpha = a;
      ctx.drawImage(img, -box * sx / 2, -box * sy / 2, box * sx, box * sy);
      ctx.restore();
    },
    icon: function (ctx, name, x, y, s, ratio) {
      if (name !== 'tea') return;
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = '#40507c'; ctx.beginPath(); ctx.moveTo(-s * 0.8, -s * 0.45); ctx.lineTo(s * 0.8, -s * 0.45); ctx.lineTo(s * 0.6, s * 0.7); ctx.quadraticCurveTo(0, s * 0.9, -s * 0.6, s * 0.7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8fae4e'; ctx.beginPath(); ctx.ellipse(0, -s * 0.45, s * 0.8, s * 0.2, 0, 0, TAU); ctx.fill();
      if (ratio > 0.3) { ctx.strokeStyle = 'rgba(120,100,90,' + (0.25 + ratio * 0.4) + ')'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; for (var i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.moveTo(i * s * 0.3, -s * 0.8); ctx.quadraticCurveTo(i * s * 0.55, -s * 1.1, i * s * 0.3, -s * 1.4); ctx.stroke(); } }
      ctx.restore();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
