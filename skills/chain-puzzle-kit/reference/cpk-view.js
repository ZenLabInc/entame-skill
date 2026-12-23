/* chain-puzzle-kit / cpk-view.js — canvas views, input, AI opponents, daily puzzle, save & resume (MIT)
 * 3 つの遊びを Canvas 2D に描き、キーボードとタッチで操作し、AI と対戦し、続きから遊べるようにする。
 *
 *   var session = CPK.play(canvas, { mode: 'drop', variant: 'solo' });   // これだけで遊べる
 *   mode: 'drop' | 'trace' | 'merge'      variant: 'solo' | 'versus' | 'daily' | 'watch'(AI が遊ぶのを見せる)
 *   level: 1..4(対戦・watch の AI の強さ)  skin: CPK.skins.wagashi など   lang: 'ja' | 'en'
 *   juice: { tame, squash, pitch, numbers, shake, stop, volume }   shapes: true(形の印を強める)
 *   resume: true(続きから)   onEnd: function (result) {}
 */
(function (root) {
  'use strict';
  var CPK = root.CPK;
  var TAU = Math.PI * 2;

  CPK.WORDS = {
    ja: { score: 'てん', best: 'さいこう', chain: 'れんさ', combo: 'コンボ', next: 'つぎ', level: 'はやさ', turn: 'て', left: 'のこり', nudge: 'とんとん', you: 'あなた', tea: 'お茶', paused: 'ひとやすみ', over: 'おしまい', win: 'かち', lose: 'まけ', done: 'できあがり', maxChain: '最大', stones: '石' },
    en: { score: 'SCORE', best: 'BEST', chain: 'chain', combo: 'combo', next: 'NEXT', level: 'SPEED', turn: 'TURN', left: 'LEFT', nudge: 'Shake', you: 'You', tea: 'Tea', paused: 'Paused', over: 'Game over', win: 'You win', lose: 'You lose', done: 'Finished', maxChain: 'max', stones: 'stones' }
  };

  /* ---------- a plain skin (色と形だけ)。自分の絵にするときは、この形のオブジェクトを作って渡す ---------- */
  var PLAIN = ['#e8718d', '#7fb347', '#e9a23b', '#8e4b4f', '#56a9cf', '#efe6d6', '#f2c230', '#6b625c'];
  var BALLS = ['#f2d16b', '#e8718d', '#7fb347', '#e9a23b', '#efe6d6', '#b9772f', '#f09aae', '#8a4b22', '#f6e7a6'];
  function shapePath(ctx, kind, r) {
    ctx.beginPath();
    if (kind === 1 || kind === 6) ctx.ellipse(0, 0, r, kind === 6 ? r * 0.78 : r, 0, 0, TAU);
    else if (kind === 4) { var q = r * 0.86; ctx.rect(-q, -q, q * 2, q * 2); }
    else {
      var n = kind === 2 ? 3 : kind === 3 ? 4 : kind === 5 ? 6 : kind === 7 ? 10 : 8;
      for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + i * TAU / n, rr = (kind === 7 && i % 2) ? r * 0.55 : r * (kind === 2 ? 1.1 : 1); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr + (kind === 2 ? r * 0.15 : 0)); }
      ctx.closePath();
    }
  }
  CPK.skins = CPK.skins || {};
  CPK.skins.plain = {
    font: 'bold {px}px system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif',
    ink: '#0f172a', paper: '#ffffff', accent: '#4f46e5', dim: '#64748b',
    background: function (ctx, W, H) { ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, W, H); },
    tray: function (ctx, x, y, w, h) { ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 10); ctx.fill(); ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill(); },
    color: function (c) { return PLAIN[c - 1] || '#999'; },
    ballColor: function (t) { return t < 0 ? '#6b625c' : BALLS[t % BALLS.length]; },
    link: function (ctx, c, x1, y1, x2, y2, size) { ctx.strokeStyle = PLAIN[c - 1]; ctx.lineWidth = size * 0.42; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); },
    piece: function (ctx, c, x, y, size, st) {
      ctx.save(); ctx.translate(x, y); ctx.scale(st.sx || 1, st.sy || 1); ctx.globalAlpha *= st.alpha == null ? 1 : st.alpha;
      shapePath(ctx, c, size * 0.43); ctx.fillStyle = PLAIN[c - 1] || '#999'; ctx.fill();
      ctx.lineWidth = st.shapes ? 3 : 1.5; ctx.strokeStyle = 'rgba(15,23,42,' + (st.shapes ? 0.9 : 0.35) + ')'; ctx.stroke();
      ctx.restore();
    },
    ball: function (ctx, tier, x, y, r, st) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(st.angle || 0); ctx.scale(st.sx || 1, st.sy || 1); ctx.globalAlpha *= st.alpha == null ? 1 : st.alpha;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = this.ballColor(tier); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(15,23,42,0.4)'; ctx.stroke();
      if (tier >= 0) { ctx.fillStyle = 'rgba(15,23,42,0.75)'; ctx.font = 'bold ' + Math.round(r * 0.9) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tier + 1, 0, r * 0.05); }
      ctx.restore();
    }
  };

  /* ---------- falling animation shared by the grid views 落ちる動き ---------- */
  function Faller(n) { this.off = new Float32Array(n); this.vel = new Float32Array(n); this.busy = false; }
  Faller.prototype.set = function (i, d) { this.off[i] = -d; this.vel[i] = 0; this.busy = true; };
  Faller.prototype.update = function (dt, onLand) {
    if (!this.busy) return;
    var s = dt / 1000, any = false, off = this.off, vel = this.vel;
    for (var i = 0; i < off.length; i++) {
      if (off[i] < 0) {
        vel[i] += 247 * s; off[i] += vel[i] * s;
        if (off[i] >= 0) { off[i] = 0; if (onLand) onLand(i, vel[i]); vel[i] = 0; } else any = true;
      }
    }
    this.busy = any;
  };

  function drawLabel(ctx, skin, text, x, y, px, color, align) {
    ctx.font = skin.font.replace('{px}', Math.round(px)); ctx.fillStyle = color || skin.ink; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, x, y);
  }

  /* =====================================================================
   *  DropView — falling-set chain 落ちもの連鎖
   * ===================================================================== */
  function DropView(game, env) {
    this.g = game; this.env = env; this.j = env.juice;
    var n = game.cfg.cols * game.cfg.rows;
    this.fall = new Faller(n); this.tame = new Float32Array(n).fill(-1); this.tameMs = 260; this.col = new Uint8Array(n);
    this.pops = []; this.cell = 30; this.bx = 0; this.by = 0; this.vx = null; this.ptr = null; this.landed = 0; this.warnT = 0;
  }
  DropView.prototype.layout = function (r) {
    var c = this.g.cfg, side = this.env.mini ? 0 : 1.9;
    this.cell = Math.max(4, Math.floor(Math.min(r.w / (c.cols + side), r.h / (c.rows + 0.45))));
    var w = this.cell * (c.cols + side), h = this.cell * (c.rows + 0.45);
    this.bx = Math.round(r.x + (r.w - w) / 2); this.by = Math.round(r.y + (r.h - h) / 2 + this.cell * 0.45);
    this.rect = { x: this.bx, y: this.by, w: this.cell * c.cols, h: this.cell * c.rows };
  };
  DropView.prototype.center = function (idx) { var c = this.g.cfg, x = idx % c.cols, y = (idx - x) / c.cols; return { x: this.bx + (x + 0.5) * this.cell, y: this.by + (y + 0.5) * this.cell }; };
  DropView.prototype.on = function (e) {
    var j = this.j, g = this.g, skin = this.env.skin, self = this, i, k;
    if (e.type === 'spawn') { this.vx = null; if (this.ptr) { this.ptr.x0 = this.ptr.lastX; this.ptr.px = g.piece.x; } }
    else if (e.type === 'move') j.tick(880, 0.05);
    else if (e.type === 'rotate') { j.tick(1040, 0.06); j.squash('p', 0.14); }
    else if (e.type === 'lock') {
      for (i = 0; i < e.cells.length; i++) j.squash('d' + e.cells[i], 0.2 + Math.min(0.2, e.hard * 0.02));
      j.thud(0.22 + Math.min(0.5, e.hard * 0.04)); if (e.hard > 3) j.shake(1.6);
    } else if (e.type === 'settle' || e.type === 'stones') {
      for (i = 0; i < e.moves.length; i++) if (e.moves[i].from >= 0) { this.fall.off[e.moves[i].from] = 0; this.fall.vel[e.moves[i].from] = 0; }
      for (i = 0; i < e.moves.length; i++) this.fall.set(e.moves[i].to, e.moves[i].dist);
    } else if (e.type === 'tame') {
      this.tameMs = e.ms;
      for (i = 0; i < e.groups.length; i++) for (k = 0; k < e.groups[i].cells.length; k++) { var q = e.groups[i].cells[k]; this.tame[q] = 0; this.col[q] = g.grid[q]; }
      j.tick(560 + 50 * e.chain, 0.07);
    } else if (e.type === 'pop') {
      var big = null;
      e.groups.forEach(function (gr) {
        var cx = 0, cy = 0;
        gr.cells.forEach(function (q) { var p = self.center(q); cx += p.x; cy += p.y; self.tame[q] = -1; self.pops.push({ idx: q, c: self.col[q] || gr.color, t: 0 }); });
        gr.cx = cx / gr.cells.length; gr.cy = cy / gr.cells.length;
        if (!big || gr.cells.length > big.cells.length) big = gr;
        if (gr !== e.groups[0]) { j.burst(gr.cx, gr.cy, { color: skin.color(gr.color), count: 8, petal: true }); j.ring(gr.cx, gr.cy, self.cell, skin.color(gr.color)); }
      });
      var first = e.groups[0];
      j.chain(e.chain, first.cx, first.cy, { color: skin.color(first.color), label: this.env.t('chain'), points: this.env.mini ? 0 : e.points, radius: this.cell, accent: skin.accent, size: this.cell * 0.14 });
      e.stones.forEach(function (q) { var p = self.center(q); j.burst(p.x, p.y, { color: skin.color(8), count: 5, size: 3 }); });
    } else if (e.type === 'warn') this.warnT = 400;
    else if (e.type === 'over') j.fail();
  };
  DropView.prototype.update = function (dt) {
    var j = this.j, self = this, i;
    this.landed = 0;
    this.fall.update(dt, function (idx, v) { j.squash('d' + idx, Math.min(0.3, 0.08 + v * 0.018)); self.landed++; });
    if (this.landed) j.thud(Math.min(0.5, 0.12 + this.landed * 0.05));
    for (i = 0; i < this.tame.length; i++) if (this.tame[i] >= 0) this.tame[i] += dt;
    for (i = this.pops.length - 1; i >= 0; i--) { this.pops[i].t += dt; if (this.pops[i].t > 190) this.pops.splice(i, 1); }
    if (this.warnT > 0) this.warnT -= dt;
    var p = this.g.piece;
    if (p) { if (this.vx == null) this.vx = p.x; this.vx += (p.x - this.vx) * Math.min(1, dt / 38); }
  };
  DropView.prototype.draw = function (ctx) {
    var g = this.g, c = g.cfg, cell = this.cell, bx = this.bx, by = this.by, env = this.env, skin = env.skin, j = this.j, shapes = env.shapes(), W = c.cols * cell, H = c.rows * cell, i, x, y, cc;
    skin.tray(ctx, bx, by, W, H, { cell: cell, kind: 'drop', cols: c.cols, rows: c.rows, mini: env.mini });
    // 出口の印 spawn column mark
    ctx.fillStyle = skin.accent; ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.moveTo(bx + (c.spawnCol + 0.5) * cell - cell * 0.16, by - cell * 0.02); ctx.lineTo(bx + (c.spawnCol + 0.5) * cell + cell * 0.16, by - cell * 0.02); ctx.lineTo(bx + (c.spawnCol + 0.5) * cell, by + cell * 0.14); ctx.fill();
    ctx.globalAlpha = 1;
    // 降ってくる石の予告 pending stones
    if (g.pending > 0) {
      var show = Math.min(g.pending, c.cols), bump = this.warnT > 0 ? 1 + 0.25 * Math.sin(this.warnT * 0.05) : 1;
      for (i = 0; i < show; i++) skin.piece(ctx, 8, bx + (i + 0.5) * cell * 0.5, by - cell * 0.3, cell * 0.46, { sx: bump, sy: bump, shapes: shapes });
      if (g.pending > show) drawLabel(ctx, skin, '+' + (g.pending - show), bx + (show + 0.3) * cell * 0.5, by - cell * 0.14, cell * 0.38, skin.accent);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(bx, by, W, H); ctx.clip();
    var grid = g.grid, off = this.fall.off;
    for (i = 0; i < grid.length; i++) {             // つながり links
      cc = grid[i]; if (cc < 1 || cc > 6 || off[i] !== 0 || this.tame[i] >= 0) continue;
      x = i % c.cols; y = (i - x) / c.cols;
      var px = bx + (x + 0.5) * cell, py = by + (y + 0.5) * cell;
      if (x < c.cols - 1 && grid[i + 1] === cc && off[i + 1] === 0) skin.link(ctx, cc, px, py, px + cell, py, cell);
      if (y < c.rows - 1 && grid[i + c.cols] === cc && off[i + c.cols] === 0) skin.link(ctx, cc, px, py, px, py + cell, cell);
    }
    var st = { sx: 1, sy: 1, mood: 'idle', shapes: shapes, alpha: 1 };
    for (i = 0; i < grid.length; i++) {
      cc = grid[i]; if (!cc) continue;
      x = i % c.cols; y = (i - x) / c.cols;
      var sc = j.scale('d' + i), s = 1, dx = 0;
      st.mood = 'idle';
      if (this.tame[i] >= 0) { var p = Math.min(1, this.tame[i] / this.tameMs); s = CPK.Juice.tameCurve(p, j.k.tame); st.mood = 'tame'; dx = Math.sin(this.tame[i] * 0.09) * p * cell * 0.05 * j.k.tame; }
      st.sx = sc.sx * s; st.sy = sc.sy * s;
      skin.piece(ctx, cc, bx + (x + 0.5) * cell + dx, by + (y + 0.5 + off[i]) * cell + (sc.sy < 1 ? (1 - sc.sy) * cell * 0.45 : 0), cell, st);
    }
    for (i = 0; i < this.pops.length; i++) {
      var o = this.pops[i], q = o.t / 190, pc = this.center(o.idx);
      st.sx = st.sy = 1.24 + 0.5 * q; st.alpha = 1 - q; st.mood = 'pop';
      skin.piece(ctx, o.c, pc.x, pc.y, cell, st);
    }
    st.alpha = 1;
    if (g.piece && g.phase === 'fall') {
      var cs = g.cells(), gy = g.ghostY(), prog = g.fallProgress(), vx = (this.vx == null ? g.piece.x : this.vx) - g.piece.x, ps = j.scale('p');
      if (!env.mini && gy > g.piece.y) {
        st.sx = st.sy = 0.8; st.alpha = 0.26; st.mood = 'idle';
        for (i = 0; i < cs.length; i++) skin.piece(ctx, cs[i].c, bx + (cs[i].x + 0.5) * cell, by + (cs[i].y + gy - g.piece.y + 0.5) * cell, cell, st);
      }
      st.alpha = 1; st.sx = ps.sx; st.sy = ps.sy; st.mood = 'fall';
      for (i = 0; i < cs.length; i++) skin.piece(ctx, cs[i].c, bx + (cs[i].x + vx + 0.5) * cell, by + (cs[i].y + prog + 0.5) * cell, cell, st);
    }
    ctx.restore();
    if (!env.mini) {                                // つぎ next sets
      var sx = bx + W + cell * 0.95, sy = by + cell * 0.2;
      drawLabel(ctx, skin, env.t('next'), sx, sy + cell * 0.25, Math.max(10, cell * 0.36), skin.dim, 'center');
      for (var k = 0; k < 2; k++) {
        var nx = g.queue[k], z = k ? 0.62 : 0.84, oy = sy + cell * (k ? 3.75 : 1.9);
        st.sx = st.sy = 1; st.mood = 'idle';
        for (i = 0; i < nx.shape.length; i++) skin.piece(ctx, nx.colors[i], sx + (nx.shape[i][0] - (nx.shape.length > 2 ? 0.5 : 0)) * cell * z, oy + nx.shape[i][1] * cell * z, cell * z, st);
      }
    }
    j.drawSparks(ctx); j.drawNumbers(ctx);
  };
  DropView.prototype.bind = function (canvas) {
    var g = this.g, self = this, j = this.j;
    var un1 = CPK.keys(root, { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'cw', KeyX: 'cw', KeyZ: 'ccw', Space: 'hard', KeyA: 'left', KeyD: 'right', KeyS: 'down', KeyW: 'cw' }, function (a) {
      j.unlock();
      if (self.env.locked()) return;
      if (a === 'left') g.move(-1); else if (a === 'right') g.move(1); else if (a === 'cw') g.rotate(1); else if (a === 'ccw') g.rotate(-1);
      else if (a === 'hard') g.hardDrop(); else if (a === 'down') g.softDrop(true);
    }, { repeat: ['left', 'right'], release: function (a) { if (a === 'down') g.softDrop(false); } });
    var un2 = CPK.pointer(canvas, {
      down: function (p) { j.unlock(); if (self.env.locked()) return; self.ptr = { x0: p.x, y0: p.y, t0: p.t, px: g.piece ? g.piece.x : 0, lastX: p.x, moved: false, soft: false }; },
      move: function (p) {
        var s = self.ptr; if (!s || !g.piece || self.env.locked()) return;
        s.lastX = p.x;
        var dx = p.x - s.x0, dy = p.y - s.y0, target = s.px + Math.round(dx / (self.cell * 0.9)), guard = 0;
        while (g.piece && g.piece.x < target && guard++ < 12 && g.move(1)) {}
        while (g.piece && g.piece.x > target && guard++ < 12 && g.move(-1)) {}
        if (Math.abs(dx) > self.cell * 0.4) s.moved = true;
        if (dy > self.cell * 0.9 && Math.abs(dy) > Math.abs(dx)) { g.softDrop(true); s.soft = true; s.moved = true; }
        else if (s.soft && dy < self.cell * 0.4) { g.softDrop(false); s.soft = false; }
      },
      up: function (p) {
        var s = self.ptr; self.ptr = null; g.softDrop(false);
        if (!s || self.env.locked()) return;
        var dt = p.t - s.t0, dy = p.y - s.y0;
        if (dy > self.cell * 2 && dt < 280) g.hardDrop();                       // 下へはじく = 一気に落とす
        else if (!s.moved && dt < 400) g.rotate(p.x < self.bx + self.rect.w * 0.3 ? -1 : 1);   // 軽くたたく = 回す
      }
    });
    return function () { un1(); un2(); };
  };

  function DropBot(game, level, rng) { this.g = game; this.level = level; this.rng = rng; this.plan = null; this.wait = 0; }
  DropBot.prototype.update = function (dt) {
    var g = this.g, A = CPK.dropAI.params[this.level];
    if (g.over || g.phase !== 'fall' || !g.piece) { this.plan = null; return; }
    if (this.plan && this.plan.piece !== g.piece) this.plan = null;      // 次の組に替わった
    if (!this.plan) { this.plan = CPK.dropAI.choose(g, this.level, this.rng); this.plan.piece = g.piece; this.wait = A.react; }
    this.wait -= dt;
    if (this.wait > 0 || this.plan.done) return;
    var p = g.piece;
    if (p.rot !== this.plan.rot) { if (!g.rotate(1)) this.plan.rot = p.rot; this.wait = A.move; }
    else if (p.x !== this.plan.x) { if (!g.move(this.plan.x > p.x ? 1 : -1)) this.plan.x = p.x; this.wait = A.move; }
    else { this.plan.done = true; if (this.level >= 2) g.hardDrop(); else g.softDrop(true); }
  };

  /* =====================================================================
   *  TraceView — trace-and-swap combo なぞってコンボ
   * ===================================================================== */
  function TraceView(game, env) {
    this.g = game; this.env = env; this.j = env.juice;
    var n = game.board.length;
    this.vis = new Uint8Array(game.board); this.fall = new Faller(n); this.ox = new Float32Array(n); this.oy = new Float32Array(n);
    this.tame = new Float32Array(n).fill(-1); this.pops = []; this.tl = []; this.tlT = 0; this.held = -1; this.finger = null; this.cursor = -1;
    this.cell = 40; this.bx = 0; this.by = 0; this.band = 30; this.dispGauge = game.gauge; this.landed = 0;
  }
  TraceView.prototype.layout = function (r) {
    var c = this.g.cfg;
    this.band = this.env.mini ? Math.max(5, r.h * 0.08) : 40;
    this.cell = Math.max(4, Math.floor(Math.min(r.w / c.cols, (r.h - this.band) / c.rows)));
    var w = this.cell * c.cols, h = this.cell * c.rows + this.band;
    this.bx = Math.round(r.x + (r.w - w) / 2); this.by = Math.round(r.y + (r.h - h) / 2 + this.band);
    this.rect = { x: this.bx, y: this.by, w: w, h: this.cell * c.rows };
  };
  TraceView.prototype.center = function (idx) { var cols = this.g.cfg.cols, x = idx % cols, y = (idx - x) / cols; return { x: this.bx + (x + 0.5) * this.cell, y: this.by + (y + 0.5) * this.cell }; };
  TraceView.prototype.cellAt = function (p, clampIn) {
    var c = this.g.cfg, x = Math.floor((p.x - this.bx) / this.cell), y = Math.floor((p.y - this.by) / this.cell);
    if (clampIn) { x = CPK.clamp(x, 0, c.cols - 1); y = CPK.clamp(y, 0, c.rows - 1); }
    else if (x < 0 || y < 0 || x >= c.cols || y >= c.rows) return -1;
    return y * c.cols + x;
  };
  TraceView.prototype.on = function (e) {
    var j = this.j, g = this.g, self = this, cols = g.cfg.cols, skin = this.env.skin, env = this.env;
    if (e.type === 'grab') { this.held = e.idx; j.squash('t' + e.idx, -0.2); j.tick(660, 0.08); }
    else if (e.type === 'swap') {
      this.vis.set(g.board);
      this.ox[e.from] = (e.to % cols) - (e.from % cols); this.oy[e.from] = Math.floor(e.to / cols) - Math.floor(e.from / cols);
      this.held = e.to; j.tick(700 + Math.min(e.steps, 26) * 16, 0.06); j.squash('t' + e.from, 0.12);
    } else if (e.type === 'cancel') this.held = -1;
    else if (e.type === 'timeup') j.tick(300, 0.15);
    else if (e.type === 'resolve') {
      this.held = -1; this.finger = null; this.tl = []; this.tlT = 0;
      var T = 0, tl = this.tl, tm = g.cfg.tameMs, pm = g.cfg.popMs;
      e.steps.forEach(function (step) {
        tl.push({ t: T, fn: function () { self.vis.set(step.before); } });
        step.combos.forEach(function (cb) {
          tl.push({ t: T, fn: function () { cb.cells.forEach(function (q) { self.tame[q] = 0; }); j.tick(560 + 40 * cb.n, 0.06); } });
          tl.push({ t: T + tm, fn: function () {
            var cx = 0, cy = 0;
            cb.cells.forEach(function (q) { var p = self.center(q); cx += p.x; cy += p.y; self.tame[q] = -1; self.pops.push({ idx: q, c: cb.color, t: 0 }); self.vis[q] = 0; });
            cx /= cb.cells.length; cy /= cb.cells.length;
            j.chain(cb.n, cx, cy, { color: skin.color(cb.color), label: env.t('combo'), points: env.mini ? 0 : cb.points, radius: self.cell * 0.8, accent: skin.accent, size: self.cell * 0.11 });
          } });
          T += tm + pm;
        });
        var maxD = 0;
        tl.push({ t: T, fn: function () {
          self.vis.set(step.after);
          step.falls.forEach(function (f) { self.fall.set(f.to, f.dist); });
          step.spawns.forEach(function (s) { self.fall.set(s.idx, s.dist); });
        } });
        step.falls.forEach(function (f) { if (f.dist > maxD) maxD = f.dist; }); step.spawns.forEach(function (s) { if (s.dist > maxD) maxD = s.dist; });
        T += 90 * Math.sqrt(maxD) + 90;
      });
      tl.push({ t: T, fn: function () { self.vis.set(g.board); } });
    } else if (e.type === 'over') j.fail();
  };
  TraceView.prototype.update = function (dt) {
    var j = this.j, self = this, i, k = Math.exp(-dt / 38);
    this.landed = 0;
    this.fall.update(dt, function (idx, v) { j.squash('t' + idx, Math.min(0.28, 0.08 + v * 0.016)); self.landed++; });
    if (this.landed) j.thud(Math.min(0.4, 0.1 + this.landed * 0.03));
    for (i = 0; i < this.ox.length; i++) {
      if (this.ox[i]) { this.ox[i] *= k; if (Math.abs(this.ox[i]) < 0.01) this.ox[i] = 0; }
      if (this.oy[i]) { this.oy[i] *= k; if (Math.abs(this.oy[i]) < 0.01) this.oy[i] = 0; }
      if (this.tame[i] >= 0) this.tame[i] += dt;
    }
    for (i = this.pops.length - 1; i >= 0; i--) { this.pops[i].t += dt; if (this.pops[i].t > 190) this.pops.splice(i, 1); }
    if (this.tl.length) { this.tlT += dt; while (this.tl.length && this.tl[0].t <= this.tlT) this.tl.shift().fn(); }
    this.dispGauge += (Math.max(0, this.g.gauge) - this.dispGauge) * Math.min(1, dt / 160);
  };
  TraceView.prototype.draw = function (ctx) {
    var g = this.g, c = g.cfg, cell = this.cell, bx = this.bx, by = this.by, env = this.env, skin = env.skin, j = this.j, shapes = env.shapes(), W = c.cols * cell, H = c.rows * cell, i, x, y, cc;
    // お茶の温度 gauge
    var gh = env.mini ? Math.max(3, this.band * 0.5) : 12, gy = by - this.band + (env.mini ? 1 : 10), gx = bx + (env.mini ? 0 : 30), gw = W - (env.mini ? 0 : 30), ratio = CPK.clamp(this.dispGauge / c.gauge, 0, 1);
    if (!env.mini && skin.icon) skin.icon(ctx, 'tea', bx + 12, gy + 6, 13, ratio);
    ctx.fillStyle = 'rgba(60,40,30,0.14)'; ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, gh / 2); ctx.fill();
    if (ratio > 0) { ctx.fillStyle = ratio < 0.25 ? skin.accent : (skin.gauge || '#c98a2b'); ctx.beginPath(); ctx.roundRect(gx, gy, Math.max(gh, gw * ratio), gh, gh / 2); ctx.fill(); }
    if (!env.mini && g.phase === 'drag' && g.steps > 0) {      // なぞれる残り時間
      var tr = CPK.clamp(g.moveLeft / c.moveMs, 0, 1);
      ctx.fillStyle = tr < 0.3 ? skin.accent : skin.ink; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.roundRect(gx, gy + gh + 5, gw * tr, 4, 2); ctx.fill(); ctx.globalAlpha = 1;
    }
    skin.tray(ctx, bx, by, W, H, { cell: cell, kind: 'trace', cols: c.cols, rows: c.rows, mini: env.mini });
    ctx.save(); ctx.beginPath(); ctx.rect(bx, by, W, H); ctx.clip();
    var st = { sx: 1, sy: 1, mood: 'idle', shapes: shapes, alpha: 1 }, vis = this.vis, off = this.fall.off;
    for (i = 0; i < vis.length; i++) {
      cc = vis[i]; if (!cc) continue;
      x = i % c.cols; y = (i - x) / c.cols;
      var sc = j.scale('t' + i), s = 1;
      st.mood = 'idle'; st.alpha = 1;
      if (i === this.held) { if (this.finger) { st.alpha = 0.25; } else continue; }
      if (this.tame[i] >= 0) { s = CPK.Juice.tameCurve(Math.min(1, this.tame[i] / c.tameMs), j.k.tame); st.mood = 'tame'; }
      st.sx = sc.sx * s; st.sy = sc.sy * s;
      skin.piece(ctx, cc, bx + (x + 0.5 + this.ox[i]) * cell, by + (y + 0.5 + this.oy[i] + off[i]) * cell, cell, st);
    }
    st.alpha = 1;
    for (i = 0; i < this.pops.length; i++) {
      var o = this.pops[i], q = o.t / 190, pc = this.center(o.idx);
      st.sx = st.sy = 1.2 + 0.5 * q; st.alpha = 1 - q; st.mood = 'pop';
      skin.piece(ctx, o.c, pc.x, pc.y, cell, st);
    }
    ctx.restore();
    st.alpha = 1;
    if (this.cursor >= 0 && !env.mini) {             // キーボードのカーソル
      var cp = this.center(this.cursor);
      ctx.strokeStyle = skin.paper; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -j.t * 0.02;
      ctx.beginPath(); ctx.arc(cp.x, cp.y, cell * 0.47, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    if (this.held >= 0 && vis[this.held]) {          // つまんでいる玉(指の下に大きく描く)
      var hp = this.finger ? { x: CPK.clamp(this.finger.x, bx + cell * 0.3, bx + W - cell * 0.3), y: CPK.clamp(this.finger.y, by + cell * 0.3, by + H - cell * 0.3) - cell * 0.12 } : this.center(this.held);
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(hp.x, hp.y + cell * 0.42, cell * 0.36, cell * 0.12, 0, 0, TAU); ctx.fill();
      var hs = j.scale('t' + this.held); st.sx = 1.16 * hs.sx; st.sy = 1.16 * hs.sy; st.mood = 'fall';
      skin.piece(ctx, vis[this.held], hp.x, hp.y, cell, st);
    }
    j.drawSparks(ctx); j.drawNumbers(ctx);
  };
  TraceView.prototype._walkTo = function (target) {
    var g = this.g, c = g.cfg, guard = 0;
    while (g.phase === 'drag' && g.held !== target && guard++ < 14) {
      var hx = g.held % c.cols, hy = Math.floor(g.held / c.cols), tx = target % c.cols, ty = Math.floor(target / c.cols);
      var sx = Math.sign(tx - hx), sy = Math.sign(ty - hy);
      if (!c.diagonal && sx && sy) { if (Math.abs(tx - hx) >= Math.abs(ty - hy)) sy = 0; else sx = 0; }
      if (!g.dragTo((hy + sy) * c.cols + hx + sx)) break;
    }
  };
  TraceView.prototype.bind = function (canvas) {
    var g = this.g, self = this, j = this.j, c = g.cfg;
    var un1 = CPK.pointer(canvas, {
      down: function (p) { j.unlock(); if (self.env.locked()) return; var idx = self.cellAt(p); self.cursor = -1; if (idx >= 0 && g.grab(idx)) self.finger = p; },
      move: function (p) { if (g.phase !== 'drag' || !self.finger) return; self.finger = p; self._walkTo(self.cellAt(p, true)); },
      up: function () { if (self.finger) { self.finger = null; g.release(); } }
    });
    var un2 = CPK.keys(root, { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', Space: 'ok', Enter: 'ok', KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd', KeyZ: 'ok' }, function (a) {
      j.unlock();
      if (self.env.locked() || self.finger) return;
      if (self.cursor < 0) self.cursor = g.held >= 0 ? g.held : Math.floor(c.rows / 2) * c.cols + Math.floor(c.cols / 2);
      if (a === 'ok') { if (g.phase === 'idle') g.grab(self.cursor); else if (g.phase === 'drag') g.release(); return; }
      var x = self.cursor % c.cols, y = Math.floor(self.cursor / c.cols);
      if (a === 'l') x--; else if (a === 'r') x++; else if (a === 'u') y--; else y++;
      if (x < 0 || y < 0 || x >= c.cols || y >= c.rows) return;
      var q = y * c.cols + x;
      if (g.phase === 'drag') { if (g.dragTo(q)) self.cursor = q; } else { self.cursor = q; j.tick(880, 0.04); }
    }, { repeat: ['l', 'r', 'u', 'd'], delay: 200, rate: 90 });
    return function () { un1(); un2(); };
  };

  function TraceBot(game, level, rng) { this.g = game; this.level = level; this.rng = rng; this.plan = null; this.wait = 600; this.i = 0; }
  TraceBot.prototype.update = function (dt) {
    var g = this.g;
    if (g.over) return;
    if (g.phase === 'idle') {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.plan = CPK.traceAI.choose(g, this.level, this.rng); this.i = 0;
      g.grab(this.plan.start); this.wait = this.plan.stepMs;
    } else if (g.phase === 'drag' && this.plan) {
      this.wait -= dt;
      if (this.wait > 0) return;
      if (this.i < this.plan.path.length) { g.dragTo(this.plan.path[this.i++]); this.wait = this.plan.stepMs; }
      else { g.release(); this.wait = this.plan.think; this.plan = null; }
    }
  };

  /* =====================================================================
   *  MergeView — drop-and-merge 落として合体
   * ===================================================================== */
  function MergeView(game, env) {
    this.g = game; this.env = env; this.j = env.juice; this.s = 1; this.bx = 0; this.by = 0; this.dispAim = game.aimX; this.btn = null; this.aiming = false; this.readyT = 999;
  }
  MergeView.prototype.layout = function (r) {
    var c = this.g.cfg;
    var foot = this.env.mini || this.env.watch ? 0 : 46;         // 対戦の相手の箱も同じ高さにそろえる         // 下に「とんとん」のボタンを置く
    this.s = Math.min(r.w / c.width, (r.h - foot) / c.height);
    this.bx = Math.round(r.x + (r.w - c.width * this.s) / 2); this.by = Math.round(r.y + (r.h - foot - c.height * this.s) / 2);
    this.rect = { x: this.bx, y: this.by, w: c.width * this.s, h: c.height * this.s };
  };
  MergeView.prototype.on = function (e) {
    var j = this.j, g = this.g, s = this.s, skin = this.env.skin, env = this.env;
    if (e.type === 'drop') { j.tick(520, 0.08); j.squash('m' + e.body.id, -0.16); }
    else if (e.type === 'ready') this.readyT = 0;
    else if (e.type === 'hit') { var pw = Math.min(1, e.power / 900); j.squash('m' + e.body.id, 0.06 + 0.22 * pw); if (pw > 0.28) j.thud(pw * 0.55); }
    else if (e.type === 'fuse') j.tick(820, 0.05);
    else if (e.type === 'merge') {
      var X = this.bx + e.x * s, Y = this.by + e.y * s, col = skin.ballColor(Math.min(e.tier, g.cfg.tiers - 1)), R = (e.body ? e.body.r : 60) * s;
      j.chain(e.chain, X, Y, { color: col, label: env.t('chain'), points: env.mini ? 0 : e.points, radius: R * 1.1, accent: skin.accent, size: 3 + R * 0.08 });
      if (e.body) j.squash('m' + e.body.id, -0.34);
      if (e.top) { j.fanfare(); j.burst(X, Y, { count: 46, color: col, speed: 300, petal: true, size: 7 }); j.shake(8); }
      for (var i = 0; i < e.stones.length; i++) j.burst(this.bx + e.stones[i].x * s, this.by + e.stones[i].y * s, { color: skin.ballColor(-1), count: 5, size: 3 });
    } else if (e.type === 'nudge') { j.shake(7); j.thud(0.9); }
    else if (e.type === 'bonus') { if (!env.mini) j.number(this.bx + 60 * s, this.by + 60 * s, '+1 ' + env.t('nudge'), { size: 16, color: skin.accent }); }
    else if (e.type === 'over') j.fail();
  };
  MergeView.prototype.update = function (dt) {
    var g = this.g;
    this.dispAim += (g.clampX(g.aimX) - this.dispAim) * Math.min(1, dt / 40);
    this.readyT += dt;
  };
  MergeView.prototype.draw = function (ctx) {
    var g = this.g, c = g.cfg, s = this.s, bx = this.bx, by = this.by, env = this.env, skin = env.skin, j = this.j, shapes = env.shapes(), W = c.width * s, H = c.height * s, i, b;
    skin.tray(ctx, bx, by, W, H, { kind: 'merge', mini: env.mini, cell: 34 * s });
    var dz = g.danger(), ly = by + c.lineY * s;
    ctx.save();
    ctx.strokeStyle = skin.accent; ctx.globalAlpha = dz > 0 ? 0.55 + 0.45 * Math.sin(j.t * 0.02) : 0.4; ctx.lineWidth = Math.max(1, 2 * s); ctx.setLineDash([8 * s, 7 * s]);
    ctx.beginPath(); ctx.moveTo(bx + 6, ly); ctx.lineTo(bx + W - 6, ly); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(bx, by, W, H); ctx.clip();
    var st = { sx: 1, sy: 1, angle: 0, mood: 'idle', shapes: shapes, alpha: 1 };
    if (!g.over && !(c.maxDrops && g.drops >= c.maxDrops)) {
      var tier = g.current(), r = g.radii[tier], ax = bx + this.dispAim * s, ay = by + c.dropY * s, can = g.canDrop();
      if (can && env.player) {                       // 落ちる場所の目印
        var top = c.height;
        for (i = 0; i < g.bodies.length; i++) { b = g.bodies[i]; if (Math.abs(b.x - this.dispAim) < b.r + r * 0.6) top = Math.min(top, b.y - b.r); }
        ctx.strokeStyle = skin.paper; ctx.globalAlpha = 0.35; ctx.lineWidth = 2; ctx.setLineDash([3, 7]);
        ctx.beginPath(); ctx.moveTo(ax, ay + r * s); ctx.lineTo(ax, by + top * s); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
      var pop = can ? Math.min(1, this.readyT / 140) : 0;
      if (pop > 0) { st.sx = st.sy = 0.6 + 0.4 * (1 + 0.3 * Math.sin(pop * Math.PI)) * pop; st.alpha = 1; st.angle = 0; skin.ball(ctx, tier, ax, ay, r * s, st); }
    }
    for (i = 0; i < g.bodies.length; i++) {
      b = g.bodies[i];
      var sc = j.scale('m' + b.id), k = b.fuse ? 1 + 0.07 * j.k.tame * (1 + Math.sin(j.t * 0.07)) : 1;
      st.sx = sc.sx * k; st.sy = sc.sy * k; st.angle = b.a; st.mood = b.fuse ? 'tame' : 'idle'; st.alpha = 1;
      skin.ball(ctx, b.tier, bx + b.x * s, by + b.y * s, b.r * s, st);
    }
    ctx.restore();
    if (!env.mini) {
      var nt = g.queue[1], nr = Math.min(g.radii[nt] * s * 0.62, 17), nxp = bx + W - 26, nyp = by + 30;
      drawLabel(ctx, skin, env.t('next'), nxp, by + 62, 11, skin.paper, 'center');
      st.sx = st.sy = 1; st.angle = 0; st.mood = 'idle';
      skin.ball(ctx, nt, nxp, nyp, nr, st);
      if (env.player) {                              // とんとんのボタン(箱の下)
        var bw = 132, bh = 34; this.btn = { x: bx + W / 2 - bw / 2, y: by + H + 14, w: bw, h: bh };
        ctx.globalAlpha = g.nudges > 0 ? 1 : 0.4;
        ctx.fillStyle = skin.ink; ctx.beginPath(); ctx.roundRect(this.btn.x, this.btn.y, bw, bh, 17); ctx.fill();
        drawLabel(ctx, skin, env.t('nudge') + '  ×' + g.nudges, this.btn.x + bw / 2, this.btn.y + 23, 15, skin.paper, 'center');
        ctx.globalAlpha = 1;
      }
    }
    j.drawSparks(ctx); j.drawNumbers(ctx);
  };
  MergeView.prototype.bind = function (canvas) {
    var g = this.g, self = this, j = this.j;
    function toX(p) { return (p.x - self.bx) / self.s; }
    function inBtn(p) { var b = self.btn; return b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }
    var un1 = CPK.pointer(canvas, {
      down: function (p) { j.unlock(); if (self.env.locked()) return; if (inBtn(p)) { g.nudge(); return; } self.aiming = true; g.aimX = toX(p); },
      move: function (p) { if (self.aiming) g.aimX = toX(p); },
      hover: function (p) { if (!self.env.locked()) g.aimX = toX(p); },
      up: function (p, cancelled) { if (!self.aiming) return; self.aiming = false; if (!cancelled && !self.env.locked()) { g.aimX = toX(p); g.drop(g.aimX); } }
    });
    var un2 = CPK.keys(root, { ArrowLeft: 'l', ArrowRight: 'r', Space: 'drop', ArrowDown: 'drop', Enter: 'drop', KeyA: 'l', KeyD: 'r', KeyS: 'drop', KeyX: 'nudge', ArrowUp: 'nudge' }, function (a) {
      j.unlock();
      if (self.env.locked()) return;
      if (a === 'l') g.aimX = g.clampX(g.aimX - 12); else if (a === 'r') g.aimX = g.clampX(g.aimX + 12);
      else if (a === 'drop') g.drop(g.aimX); else if (a === 'nudge') g.nudge();
    }, { repeat: ['l', 'r'], delay: 140, rate: 28 });
    return function () { un1(); un2(); };
  };

  function MergeBot(game, level, rng) { this.g = game; this.level = level; this.rng = rng; this.x = null; this.wait = 500; this.since = 9999; }
  MergeBot.prototype.update = function (dt) {
    var g = this.g;
    this.since += dt;
    if (g.over || !g.canDrop()) return;
    if (this.x == null) {
      if (!g.settled() && this.since < 1800) return;        // 人と同じく、落ち着くのを見てから考える
      this.wait -= dt;
      if (this.wait > 0) return;
      this.x = CPK.mergeAI.choose(g, this.level, this.rng).x;
      if (this.level >= 3 && g.danger() > 0.45 && g.nudges > 0) g.nudge();
    }
    var d = this.x - g.aimX, step = 0.6 * dt;
    if (Math.abs(d) <= step + 1) { g.aimX = this.x; g.drop(this.x); this.x = null; this.since = 0; this.wait = CPK.mergeAI.params[this.level].think; }
    else g.aimX += Math.sign(d) * step;
  };

  /* =====================================================================
   *  daily puzzle 1 日 1 問
   * ===================================================================== */
  CPK.MODES = {
    drop: { Game: function () { return CPK.DropChain; }, View: DropView, Bot: DropBot, ai: function () { return CPK.dropAI; }, daily: { maxPieces: 30, pressure: null, speedEvery: 9999, fallMs: 900 }, aspect: 0.62 },
    trace: { Game: function () { return CPK.TraceCombo; }, View: TraceView, Bot: TraceBot, ai: function () { return CPK.traceAI; }, daily: { maxTurns: 8, drain: 0, drainGrow: 0 }, aspect: 0.9 },
    merge: { Game: function () { return CPK.MergeDrop; }, View: MergeView, Bot: MergeBot, ai: function () { return CPK.mergeAI; }, daily: { maxDrops: 40 }, aspect: 0.77 }
  };
  CPK.daily = function (mode, date) {
    var cfg = CPK.assign({}, CPK.MODES[mode].daily), key = CPK.dateKey(date);
    cfg.seed = CPK.dailySeed(mode, date);
    return { mode: mode, key: key, seed: cfg.seed, cfg: cfg };
  };
  /* medal lines = what the AI of level 1 / 2 / 3 scores on the same puzzle. done([bronze, silver, gold]) */
  CPK.dailyTargets = function (mode, date, done) {
    var d = CPK.daily(mode, date), M = CPK.MODES[mode], out = [], lv = 1, g = null, r = null, guard = 0;
    function chunk() {
      var t0 = Date.now();
      for (;;) {
        if (!g) { g = new (M.Game())(d.cfg); r = CPK.rng(d.seed + lv); guard = 0; }
        while (!g.over && guard++ < 5000) { M.ai().step(g, lv, r); if (done && Date.now() - t0 > 10) return setTimeout(chunk, 0); }
        out.push(g.score); g = null; lv++;
        if (lv > 3) { out.sort(function (a, b) { return a - b; }); if (done) done(out); return out; }
      }
    }
    return chunk();
  };

  /* =====================================================================
   *  Session — one call to play 一言で遊べるようにするまとめ役
   * ===================================================================== */
  function Session(canvas, o) {
    var self = this;
    o = o || {};
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.o = o;
    this.mode = o.mode || 'drop'; this.variant = o.variant || 'solo'; this.level = o.level || 2;
    this.M = CPK.MODES[this.mode];
    this.skin = o.skin || CPK.skins.wagashi || CPK.skins.plain;
    this.t = o.t || CPK.i18n(CPK.WORDS, o.lang);
    this.store = o.store || CPK.store('cpk.');
    this.shapes = !!o.shapes;
    this.juice = o.juice instanceof CPK.Juice ? o.juice : new CPK.Juice(o.juice);
    this.juice.font = this.skin.font; this.juice.ink = this.skin.ink; this.juice.paper = this.skin.paper;
    if (this.variant === 'watch' || o.mute) this.juice.muted = true;
    this.paused = false; this.ended = false; this.endT = 0; this.result = null; this.dead = false; this.frameMs = 0; this.frameMax = 0; this.frames = 0;
    this._start(!!o.resume);
    this._resize = function () { self.layout(); };
    if (root.ResizeObserver) { this.ro = new root.ResizeObserver(this._resize); this.ro.observe(canvas); }
    root.addEventListener('resize', this._resize);
    this._vis = function () { if (root.document.hidden && self.variant !== 'watch' && !self.ended) { self.setPaused(true); if (o.onPause) o.onPause(); } };
    root.document.addEventListener('visibilitychange', this._vis);
    this.last = 0;
    this._loop = function (now) {
      if (self.dead) return;
      self.raf = root.requestAnimationFrame(self._loop);
      var dt = self.last ? Math.min(50, now - self.last) : 16; self.last = now;
      var t0 = root.performance.now();
      self.frame(dt);
      var ms = root.performance.now() - t0;
      self.frameMs = self.frameMs * 0.95 + ms * 0.05; if (ms > self.frameMax) self.frameMax = ms; self.frames++;
    };
    this.layout();
    this.raf = root.requestAnimationFrame(this._loop);
  }
  Session.prototype._start = function (resume) {
    var self = this, o = this.o, M = this.M, Game = M.Game(), cfg = CPK.assign({}, o.cfg), saved = null;
    if (this.unbind) { this.unbind(); this.unbind = null; }
    if (this.variant === 'daily') { this.dailyInfo = CPK.daily(this.mode, o.date); cfg = CPK.assign(cfg, this.dailyInfo.cfg); }
    else if (cfg.seed == null) cfg.seed = o.seed != null ? o.seed : ((Date.now() ^ (Math.random() * 1e9)) >>> 0) || 1;
    if (this.variant === 'versus' && this.mode === 'drop' && cfg.pressure === undefined) cfg.pressure = null;   // 対戦では石は相手から来る
    if (resume && this.variant === 'solo') saved = this.store.get('save.' + this.mode, null);
    try { this.game = saved ? Game.restore(saved) : new Game(cfg); } catch (e) { this.game = new Game(cfg); }
    this.resumed = !!saved;
    var env = function (juice, mini, player) { return { juice: juice, skin: self.skin, t: self.t, mini: mini, player: player, watch: self.variant === 'watch', shapes: function () { return self.shapes; }, locked: function () { return self.paused || self.ended; } }; };
    this.view = new M.View(this.game, env(this.juice, false, this.variant !== 'watch'));
    this.foe = null; this.foeView = null; this.bots = [];
    this.botRng = CPK.rng((cfg.seed || 1) + 99);
    if (this.variant === 'versus') {
      this.foe = new Game(CPK.assign({}, cfg));
      this.foeJuice = new CPK.Juice({ stop: 0, shake: 0, numbers: 0.6, volume: 0 }); this.foeJuice.muted = true;
      this.foeJuice.font = this.skin.font; this.foeJuice.ink = this.skin.ink; this.foeJuice.paper = this.skin.paper;
      this.foeView = new M.View(this.foe, env(this.foeJuice, false, false));
      this.bots.push(new M.Bot(this.foe, this.level, this.botRng));
      this.foe.onEvent = function (e) {
        self.foeView.on(e);
        if (e.type === 'attack') self.game.receive(e.amount);
        if (e.type === 'over' && !self.ended) self._end(e.reason === 'done' ? (self.game.score >= self.foe.score) : true, e.reason);
      };
    }
    if (this.variant === 'watch') this.bots.push(new M.Bot(this.game, this.level, this.botRng));
    else this.unbind = this.view.bind(this.canvas);
    this.game.onEvent = function (e) {
      self.view.on(e);
      if (e.type === 'attack' && self.foe) self.foe.receive(e.amount);
      if (e.type === 'over' && !self.ended) self._end(self.foe ? (e.reason === 'done' && self.game.score >= self.foe.score) : null, e.reason);
      if (self.variant === 'solo' && (e.type === 'spawn' || e.type === 'turn' || e.type === 'ready')) self._save();
      if (o.onEvent) o.onEvent(e, self);
    };
    this.dispScore = this.game.score; this.ended = false; this.endT = 0; this.result = null; this.saveT = 0; this.restartT = 0;
    this.best = this.store.get('best.' + this.mode, 0);
    if (this.view.rect || this.W) this.layout();
  };
  Session.prototype._save = function () {
    var now = Date.now();
    if (this.game.over || now - this.saveT < 800) return;
    if (this.mode === 'merge' && !this.game.settled()) return;
    this.saveT = now;
    this.store.set('save.' + this.mode, this.game.toJSON());
  };
  Session.prototype._end = function (win, reason) {
    var self = this, g = this.game;
    this.ended = true; this.endT = 0;
    if (this.variant === 'solo') {
      this.store.del('save.' + this.mode);
      if (g.score > this.best) { this.best = g.score; this.store.set('best.' + this.mode, g.score); }
    }
    this.result = { mode: this.mode, variant: this.variant, level: this.level, score: g.score, best: this.best, win: win, reason: reason, timeMs: g.time, maxChain: g.maxChain != null ? g.maxChain : g.maxCombo, foeScore: this.foe ? this.foe.score : null };
    if (this.variant === 'daily') {
      var key = this.dailyInfo.key, prev = this.store.get('daily.' + this.mode + '.' + key, 0);
      this.result.date = key; this.result.dailyBest = Math.max(prev, g.score);
      this.store.set('daily.' + this.mode + '.' + key, this.result.dailyBest);
    }
    if (win === true && this.variant === 'versus') this.juice.fanfare();
    if (this.variant === 'watch') { this.restartT = 1600; return; }
    if (this.o.onEnd) setTimeout(function () { if (!self.dead) self.o.onEnd(self.result); }, 900);
  };
  Session.prototype.restart = function (resume) { this._start(!!resume); };
  Session.prototype.setPaused = function (b) { this.paused = !!b; };
  Session.prototype.setShapes = function (b) { this.shapes = !!b; };
  Session.prototype.setLang = function (l) { this.t.set(l); };
  Session.prototype.destroy = function () {
    this.dead = true;
    root.cancelAnimationFrame(this.raf);
    if (this.unbind) this.unbind();
    if (this.ro) this.ro.disconnect();
    root.removeEventListener('resize', this._resize);
    root.document.removeEventListener('visibilitychange', this._vis);
  };
  Session.prototype.layout = function () {
    var cv = this.canvas, dpr = Math.min(2.5, root.devicePixelRatio || 1), W = cv.clientWidth || 320, H = cv.clientHeight || 480;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    this.W = W; this.H = H; this.dpr = dpr;
    var watch = this.variant === 'watch', pad = watch ? 6 : 10;
    this.wide = !!this.foe && W > H * 1.15;
    this.hud = watch ? 0 : (this.foe && !this.wide ? 118 : 62);
    var area = { x: pad, y: this.hud + (watch ? pad : 2), w: W - pad * 2, h: H - this.hud - pad - (watch ? pad : 2) };
    if (!this.foe) this.view.layout(area);
    else if (this.wide) {
      var half = (area.w - 28) / 2;
      this.view.layout({ x: area.x, y: area.y + 4, w: half, h: area.h - 4 });
      this.foeView.env.mini = false;
      this.foeView.layout({ x: area.x + half + 28, y: area.y + 4, w: half, h: area.h - 4 });
    } else {
      this.view.layout(area);
      var mh = this.hud - 20, mw = Math.min(W * 0.34, mh * this.M.aspect + 4);
      this.foeView.env.mini = true;
      this.foeView.layout({ x: W - pad - mw, y: 8, w: mw, h: mh });
    }
  };
  Session.prototype.frame = function (dt) {
    var ctx = this.ctx, g = this.game, skin = this.skin, t = this.t, W = this.W, H = this.H, i;
    var gdt = this.juice.step(dt);
    if (this.foeJuice) this.foeJuice.step(dt);
    if (!this.paused) {
      if (!this.ended) {
        for (i = 0; i < this.bots.length; i++) this.bots[i].update(gdt);
        g.update(gdt);
        if (this.foe && !this.ended) this.foe.update(gdt);
      } else {
        this.endT += dt;
        if (this.restartT > 0) { this.restartT -= dt; if (this.restartT <= 0) { this.o.seed = null; if (this.o.cfg) this.o.cfg.seed = null; this._start(false); } }
      }
      var vdt = this.ended ? dt : gdt;
      this.view.update(vdt);
      if (this.foeView) this.foeView.update(vdt);
    }
    g = this.game;
    this.dispScore += (g.score - this.dispScore) * Math.min(1, dt / 110);
    if (Math.abs(g.score - this.dispScore) < 1) this.dispScore = g.score;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    skin.background(ctx, W, H, this.juice.t);
    var off = this.juice.offset();
    ctx.save(); ctx.translate(off.x, off.y);
    this.view.draw(ctx);
    ctx.restore();
    if (this.foeView) this.foeView.draw(ctx);
    if (this.variant !== 'watch') this.drawHud(ctx);
    if (this.ended && this.result && this.variant !== 'watch') this.veil(ctx, this.result.win === true ? t('win') : this.result.win === false ? t('lose') : (this.result.reason === 'done' ? t('done') : t('over')), Math.min(1, this.endT / 400));
    else if (this.paused) this.veil(ctx, t('paused'), 1);
  };
  Session.prototype.veil = function (ctx, text, a) {
    var r = this.view.rect, skin = this.skin;
    ctx.save(); ctx.globalAlpha = 0.55 * a; ctx.fillStyle = skin.paper; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.globalAlpha = a; var px = Math.min(44, r.w * 0.13);
    ctx.font = skin.font.replace('{px}', Math.round(px)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = px * 0.2; ctx.lineJoin = 'round'; ctx.strokeStyle = skin.paper; ctx.strokeText(text, r.x + r.w / 2, r.y + r.h * 0.42);
    ctx.fillStyle = skin.ink; ctx.fillText(text, r.x + r.w / 2, r.y + r.h * 0.42);
    ctx.restore();
  };
  function fmt(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  Session.prototype.drawHud = function (ctx) {
    var skin = this.skin, t = this.t, W = this.W, x = 14, foeName = CPK.LEVELS[this.level][t.lang] || CPK.LEVELS[this.level].en;
    if (this.wide) {
      var a = this.view.rect, b = this.foeView.rect;
      drawLabel(ctx, skin, t('you'), a.x, 22, 13, skin.dim); drawLabel(ctx, skin, fmt(this.dispScore), a.x, 52, 28, skin.ink);
      drawLabel(ctx, skin, foeName, b.x, 22, 13, skin.dim); drawLabel(ctx, skin, fmt(this.foe.score), b.x, 52, 28, skin.ink);
      this.hudStat(ctx, a.x + 150, 52);
      return;
    }
    drawLabel(ctx, skin, t('score'), x, 22, 12, skin.dim);
    drawLabel(ctx, skin, fmt(this.dispScore), x, 52, 30, skin.ink);
    this.hudStat(ctx, x + Math.max(120, Math.min(170, W * 0.36)), 52);
    if (this.foe) {
      var r = this.foeView.rect;
      drawLabel(ctx, skin, 'vs ' + foeName, r.x - 10, 86, 12, skin.dim, 'right');
      drawLabel(ctx, skin, fmt(this.foe.score), r.x - 10, 104, 15, skin.ink, 'right');
    }
  };
  Session.prototype.hudStat = function (ctx, x, y) {
    var g = this.game, skin = this.skin, t = this.t, c = g.cfg, a = '', b = '';
    if (this.mode === 'drop') { if (c.maxPieces) { a = t('left'); b = String(c.maxPieces - g.pieces); } else { a = t('level'); b = String(g.level()); } }
    else if (this.mode === 'trace') { if (c.maxTurns) { a = t('left'); b = String(c.maxTurns - g.turn); } else { a = t('turn'); b = String(g.turn + 1); } }
    else { if (c.maxDrops) { a = t('left'); b = String(c.maxDrops - g.drops); } else { a = t('best'); b = fmt(Math.max(this.best, g.score)); } }
    drawLabel(ctx, skin, a, x, y - 30, 12, skin.dim); drawLabel(ctx, skin, b, x, y - 4, 20, skin.ink);
  };

  CPK.Session = Session;
  CPK.play = function (canvas, opts) { return new Session(canvas, opts); };
  CPK.hasSave = function (mode, store) { return (store || CPK.store('cpk.')).get('save.' + mode, null) != null; };
  CPK.views = { DropView: DropView, TraceView: TraceView, MergeView: MergeView, DropBot: DropBot, TraceBot: TraceBot, MergeBot: MergeBot, Faller: Faller };
})(typeof globalThis !== 'undefined' ? globalThis : this);
