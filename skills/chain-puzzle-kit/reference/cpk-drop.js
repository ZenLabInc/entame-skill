/* chain-puzzle-kit / cpk-drop.js — falling-set chain puzzle: logic + AI (MIT)
 * 落ちてくる組を積み、同じ色を minGroup 個つなげて消し、落ちた先でまた消えると連鎖になる。
 * 絵と音は持たない(cpk-view.js が描く)。Node でもそのまま動く。
 *
 * Own twists (自分の工夫): 3 個組(trio)・どの色にもつながる星(wild)・時間で降る石(pressure)。
 * Real time:  game.update(dtMs); game.move(-1|1); game.rotate(1|-1); game.softDrop(true); game.hardDrop();
 * Instant:    game.place(x, rot)  → { chain, points }   (AI・点検用。演出の待ち時間は game.time に足される)
 */
(function (root) {
  'use strict';
  var CPK = root.CPK || (typeof require !== 'undefined' ? require('./cpk-core.js') : (root.CPK = {}));
  var WILD = 7, STONE = 8;
  var SHAPES = { pair: [[0, 0], [0, -1]], trio: [[0, 0], [0, -1], [1, 0]] };

  var DEF = {
    cols: 7, rows: 12,        // 盤の大きさ board size
    colors: 4,                // 色数 1..6
    minGroup: 4,              // 何個つながると消えるか
    trioRate: 0.12,           // 3 個組が出る割合
    wildRate: 0.04,           // 星(どの色にもつながる)が入る割合
    seed: 1,
    fallMs: 650,              // 1 マス落ちる時間(最初)
    fallMin: 110,             // いちばん速いとき
    speedEvery: 10,           // 何組ごとに速くなるか
    speedMul: 0.9,            // 速くなる倍率
    lockMs: 450,              // 着地してから固まるまで
    softMs: 40,               // 下を押しているときの 1 マスの時間
    tameMs: 260,              // 消える前のため(演出の待ち)
    popMs: 110,               // 消えてから落ち始めるまで
    pressure: { everyMs: 15000, count: 2, grow: 0.8 },   // 時間で降る石。null で無し
    maxPieces: 0,             // 0 = 無制限。1 日 1 問では組数を決める
    attackDiv: 90,            // 何点で相手に石 1 個
    spawnCol: 3
  };

  function rotCell(c, rot) { var x = c[0], y = c[1], t; for (var i = 0; i < rot; i++) { t = x; x = -y; y = t; } return [x, y]; }

  function gravity(grid, cols, rows, moves) {
    var maxD = 0;
    for (var x = 0; x < cols; x++) {
      var w = rows - 1;
      for (var y = rows - 1; y >= 0; y--) {
        var i = y * cols + x, c = grid[i];
        if (c) {
          if (w !== y) {
            grid[w * cols + x] = c; grid[i] = 0;
            if (moves) moves.push({ from: i, to: w * cols + x, c: c, dist: w - y });
            if (w - y > maxD) maxD = w - y;
          }
          w--;
        }
      }
    }
    return maxD;
  }

  var _seen = null, _stamp = null, _stack = null, _stampN = 0;
  function buf(n) { if (!_seen || _seen.length < n) { _seen = new Uint8Array(n); _stamp = new Int32Array(n); _stack = new Int32Array(n * 4 + 8); } }

  /* flood from one cell: returns the cells of the group that contains idx (wild joins any colour) */
  function floodFrom(grid, cols, rows, idx, color, out, seen) {
    var sp = 0, n = 0; _stampN++;
    _stack[sp++] = idx; if (seen) seen[idx] = 1; _stamp[idx] = _stampN;
    while (sp) {
      var p = _stack[--sp]; out[n++] = p;
      var x = p % cols, y = (p - x) / cols;
      for (var d = 0; d < 4; d++) {
        var q = d === 0 ? (x > 0 ? p - 1 : -1) : d === 1 ? (x < cols - 1 ? p + 1 : -1) : d === 2 ? (y > 0 ? p - cols : -1) : (y < rows - 1 ? p + cols : -1);
        if (q < 0 || _stamp[q] === _stampN) continue;
        var g = grid[q];
        if (g === color) { _stamp[q] = _stampN; if (seen) seen[q] = 1; _stack[sp++] = q; }
        else if (g === WILD) { _stamp[q] = _stampN; _stack[sp++] = q; }
      }
    }
    return n;
  }

  var _out = new Int32Array(512);
  function findGroups(grid, cols, rows, minGroup) {
    var n = cols * rows, groups = [];
    buf(n); _seen.fill(0, 0, n);
    for (var i = 0; i < n; i++) {
      var c = grid[i];
      if (c < 1 || c > 6 || _seen[i]) continue;
      var k = floodFrom(grid, cols, rows, i, c, _out, _seen);
      if (k >= minGroup) groups.push({ color: c, cells: Array.prototype.slice.call(_out, 0, k) });
    }
    return groups;
  }

  function tri(n) { return n * (n + 1) / 2; }

  /* remove groups (and stones next to them); returns { popped, stones:[idx], points } */
  function popGroups(grid, cols, rows, groups, chain, minGroup) {
    var popped = 0, stones = [], points = 0, i, j;
    for (i = 0; i < groups.length; i++) {
      var cells = groups[i].cells;
      for (j = 0; j < cells.length; j++) {
        var p = cells[j];
        if (grid[p] === 0) continue;          // a wild star shared by two groups
        grid[p] = 0; popped++;
      }
      points += 20 * Math.max(0, cells.length - minGroup);
    }
    for (i = 0; i < groups.length; i++) {
      cells = groups[i].cells;
      for (j = 0; j < cells.length; j++) {
        p = cells[j]; var x = p % cols, y = (p - x) / cols;
        if (x > 0 && grid[p - 1] === STONE) { grid[p - 1] = 0; stones.push(p - 1); }
        if (x < cols - 1 && grid[p + 1] === STONE) { grid[p + 1] = 0; stones.push(p + 1); }
        if (y > 0 && grid[p - cols] === STONE) { grid[p - cols] = 0; stones.push(p - cols); }
        if (y < rows - 1 && grid[p + cols] === STONE) { grid[p + cols] = 0; stones.push(p + cols); }
      }
    }
    points += 10 * popped * tri(chain) + (groups.length > 1 ? 30 * (groups.length - 1) : 0);
    return { popped: popped, stones: stones, points: points };
  }

  /* instant resolve on a bare grid (AI が先読みに使う) */
  function resolveGrid(grid, cols, rows, minGroup) {
    var chain = 0, points = 0, popped = 0;
    for (;;) {
      var groups = findGroups(grid, cols, rows, minGroup);
      if (!groups.length) break;
      chain++;
      var r = popGroups(grid, cols, rows, groups, chain, minGroup);
      points += r.points; popped += r.popped;
      gravity(grid, cols, rows, null);
    }
    return { chain: chain, points: points, popped: popped };
  }

  /* drop a rigid set onto a bare grid. Returns false when it cannot be placed or sticks out of the top. */
  function dropSet(grid, cols, rows, piece, x, rot) {
    var cs = [], i, c, y = 0;
    for (i = 0; i < piece.shape.length; i++) { c = rotCell(piece.shape[i], rot); cs.push(c); if (x + c[0] < 0 || x + c[0] >= cols) return false; }
    function fits(yy) {
      for (var k = 0; k < cs.length; k++) { var cy = yy + cs[k][1], cx = x + cs[k][0]; if (cy >= rows) return false; if (cy >= 0 && grid[cy * cols + cx]) return false; }
      return true;
    }
    if (!fits(0)) return false;
    while (fits(y + 1)) y++;
    for (i = 0; i < cs.length; i++) { if (y + cs[i][1] < 0) return false; }
    for (i = 0; i < cs.length; i++) grid[(y + cs[i][1]) * cols + x + cs[i][0]] = piece.colors[i];
    gravity(grid, cols, rows, null);
    return true;
  }

  function DropChain(cfg) {
    this.cfg = CPK.assign({}, DEF, cfg);
    if (cfg && cfg.pressure) this.cfg.pressure = CPK.assign({}, DEF.pressure, cfg.pressure);
    var c = this.cfg;
    if (c.spawnCol >= c.cols) c.spawnCol = c.cols >> 1;
    this.rng = CPK.rng(c.seed);                 // 石の降る場所など
    this.pieceRng = CPK.rng(c.seed ^ 0x5bd1e995); // 組の並び(対戦で同じ種なら同じ並び)
    this.grid = new Uint8Array(c.cols * c.rows);
    this.queue = [this._gen(), this._gen(), this._gen()];
    this.score = 0; this.pieces = 0; this.time = 0; this.chain = 0; this.lastChain = 0; this.maxChain = 0;
    this.pending = 0; this.attackCarry = 0; this.pressT = 0; this.pressN = 0;
    this.hist = [0, 0, 0, 0, 0, 0, 0, 0];       // hist[n] = n 連鎖で終わった手の数(7 は 7 以上)
    this.over = false; this.reason = '';
    this.phase = 'fall'; this.timer = 0; this.fallT = 0; this.lockT = 0; this.soft = false; this._afterStones = false;
    this.onEvent = null;
    this._spawn();
  }
  DropChain.WILD = WILD; DropChain.STONE = STONE; DropChain.DEFAULTS = DEF;
  DropChain.findGroups = findGroups; DropChain.gravity = gravity; DropChain.resolveGrid = resolveGrid; DropChain.dropSet = dropSet;

  var P = DropChain.prototype;
  P.emit = function (type, data) { if (this.onEvent) { data = data || {}; data.type = type; this.onEvent(data); } };

  P._gen = function () {
    var c = this.cfg, r = this.pieceRng, shape = r() < c.trioRate ? SHAPES.trio : SHAPES.pair, colors = [];
    for (var i = 0; i < shape.length; i++) colors.push(1 + r.int(c.colors));
    if (r() < c.wildRate) colors[r.int(colors.length)] = WILD;
    return { shape: shape, colors: colors };
  };

  P.fallInterval = function () {
    var c = this.cfg;
    return Math.max(c.fallMin, c.fallMs * Math.pow(c.speedMul, Math.floor(this.pieces / c.speedEvery)));
  };
  P.level = function () { return 1 + Math.floor(this.pieces / this.cfg.speedEvery); };

  P.cells = function (x, y, rot) {
    var p = this.piece, out = [];
    if (x == null) { x = p.x; y = p.y; rot = p.rot; }
    for (var i = 0; i < p.shape.length; i++) { var c = rotCell(p.shape[i], rot); out.push({ x: x + c[0], y: y + c[1], c: p.colors[i] }); }
    return out;
  };
  P._fits = function (x, y, rot) {
    var p = this.piece, c = this.cfg;
    for (var i = 0; i < p.shape.length; i++) {
      var r = rotCell(p.shape[i], rot), cx = x + r[0], cy = y + r[1];
      if (cx < 0 || cx >= c.cols || cy >= c.rows) return false;
      if (cy >= 0 && this.grid[cy * c.cols + cx]) return false;
    }
    return true;
  };
  P.ghostY = function () { var p = this.piece, y = p.y; while (this._fits(p.x, y + 1, p.rot)) y++; return y; };

  P._spawn = function () {
    var c = this.cfg, q = this.queue.shift();
    this.queue.push(this._gen());
    this.piece = { shape: q.shape, colors: q.colors, x: c.spawnCol, y: 0, rot: 0 };
    this.fallT = 0; this.lockT = 0; this.soft = false; this.phase = 'fall';
    if (!this._fits(this.piece.x, 0, 0)) { this.piece = null; return this._over('full'); }
    this.emit('spawn');
  };

  P.move = function (dx) {
    if (this.over || this.phase !== 'fall') return false;
    var p = this.piece;
    if (!this._fits(p.x + dx, p.y, p.rot)) return false;
    p.x += dx; this.lockT = Math.min(this.lockT, this.cfg.lockMs * 0.5);
    this.emit('move'); return true;
  };
  P.rotate = function (dir) {
    if (this.over || this.phase !== 'fall') return false;
    var p = this.piece, rot = (p.rot + (dir < 0 ? 3 : 1)) & 3, kicks = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1]];
    for (var i = 0; i < kicks.length; i++) {
      if (this._fits(p.x + kicks[i][0], p.y + kicks[i][1], rot)) {
        p.x += kicks[i][0]; p.y += kicks[i][1]; p.rot = rot;
        this.lockT = Math.min(this.lockT, this.cfg.lockMs * 0.5);
        this.emit('rotate'); return true;
      }
    }
    return false;
  };
  P.softDrop = function (on) { this.soft = !!on; };
  P.hardDrop = function () {
    if (this.over || this.phase !== 'fall') return false;
    var y = this.ghostY(), d = y - this.piece.y;
    this.piece.y = y; this.score += d;
    this._lock(d); return true;
  };

  P.receive = function (n) { if (n > 0 && !this.over) { this.pending += n; this.emit('warn', { pending: this.pending }); } };

  P._tick = function (dt) {
    this.time += dt;
    var pr = this.cfg.pressure;
    if (pr) {
      this.pressT += dt;
      while (this.pressT >= pr.everyMs) {
        this.pressT -= pr.everyMs;
        this.pending += Math.floor(pr.count + pr.grow * this.pressN); this.pressN++;
        this.emit('warn', { pending: this.pending });
      }
    }
  };

  P.update = function (dt) {
    if (this.over) return;
    this._tick(dt);
    if (this.phase === 'fall') {
      var p = this.piece, c = this.cfg, iv = this.soft ? Math.min(c.softMs, this.fallInterval()) : this.fallInterval();
      if (this._fits(p.x, p.y + 1, p.rot)) {
        this.fallT += dt; this.lockT = 0;
        while (this.fallT >= iv) {
          this.fallT -= iv;
          if (this._fits(p.x, p.y + 1, p.rot)) { p.y++; if (this.soft) this.score++; } else { this.fallT = 0; break; }
        }
      } else {
        this.fallT = 0; this.lockT += dt * (this.soft ? 3 : 1);
        if (this.lockT >= c.lockMs) this._lock(0);
      }
    } else {
      this.timer -= dt;
      if (this.timer <= 0) this._advance();
    }
  };

  /* how far the falling set is between two cells (0..1) — the view uses it for smooth motion */
  P.fallProgress = function () {
    if (this.phase !== 'fall' || !this.piece) return 0;
    var p = this.piece; if (!this._fits(p.x, p.y + 1, p.rot)) return 0;
    var iv = this.soft ? Math.min(this.cfg.softMs, this.fallInterval()) : this.fallInterval();
    return Math.min(1, this.fallT / iv);
  };

  P._lock = function (hardDist) {
    var c = this.cfg, cs = this.cells(), out = false, locked = [];
    for (var i = 0; i < cs.length; i++) {
      if (cs[i].y < 0) { out = true; continue; }
      this.grid[cs[i].y * c.cols + cs[i].x] = cs[i].c; locked.push(cs[i].y * c.cols + cs[i].x);
    }
    this.piece = null; this.pieces++; this.chain = 0;
    this.emit('lock', { cells: locked, hard: hardDist || 0 });
    if (out) return this._over('top');
    this._beginSettle();
  };
  P._settleMs = function (d) { return d > 0 ? 90 * Math.sqrt(d) + 70 : 0; };
  P._beginSettle = function () {
    var c = this.cfg, moves = [], d = gravity(this.grid, c.cols, c.rows, moves);
    if (d > 0) { this.emit('settle', { moves: moves }); this.phase = 'drop'; this.timer = this._settleMs(d); }
    else this._check();
  };
  P._check = function () {
    var c = this.cfg, groups = findGroups(this.grid, c.cols, c.rows, c.minGroup);
    if (groups.length) {
      this.chain++; this._groups = groups;
      this.phase = 'tame'; this.timer = c.tameMs;
      this.emit('tame', { groups: groups, chain: this.chain, ms: c.tameMs });
    } else this._endTurn();
  };
  P._pop = function () {
    var c = this.cfg, groups = this._groups, r = popGroups(this.grid, c.cols, c.rows, groups, this.chain, c.minGroup);
    this._groups = null;
    this.score += r.points;
    if (this.chain > this.maxChain) this.maxChain = this.chain;
    this.emit('pop', { groups: groups, stones: r.stones, chain: this.chain, points: r.points, popped: r.popped });
    var atk = this.attackCarry + r.points / c.attackDiv, n = Math.floor(atk);
    this.attackCarry = atk - n;
    if (n > 0) {
      var cancel = Math.min(n, this.pending);
      if (cancel) { this.pending -= cancel; n -= cancel; this.emit('warn', { pending: this.pending, cancel: cancel }); }
      if (n > 0) this.emit('attack', { amount: n, chain: this.chain });
    }
    this.phase = 'pop'; this.timer = c.popMs;
  };
  P._advance = function () {
    if (this.phase === 'drop') this._check();
    else if (this.phase === 'tame') this._pop();
    else if (this.phase === 'pop') this._beginSettle();
  };
  P._endTurn = function () {
    var c = this.cfg;
    if (!this._afterStones) {
      this.lastChain = this.chain; this.hist[Math.min(7, this.chain)]++;
      this.emit('turn', { chain: this.chain });
      this.chain = 0;
      if (this.pending > 0) { this._afterStones = true; if (this._deliver()) return; }
    }
    this._afterStones = false;
    if (c.maxPieces && this.pieces >= c.maxPieces) return this._over('done');
    this._spawn();
  };
  /* stones fall from the top, spread over the columns 石を上から降らせる */
  P._deliver = function () {
    var c = this.cfg, n = Math.min(this.pending, c.cols * 2), moves = [], order = [], i, x, placed = 0, maxD = 0;
    for (i = 0; i < c.cols; i++) order.push(i);
    for (i = c.cols - 1; i > 0; i--) { var j = this.rng.int(i + 1), t = order[i]; order[i] = order[j]; order[j] = t; }
    for (i = 0; i < n; i++) {
      x = order[i % c.cols];
      var y = -1;
      for (var yy = 0; yy < c.rows; yy++) { if (this.grid[yy * c.cols + x]) break; y = yy; }
      if (y < 1 && x === c.spawnCol) continue;                 // 出口はふさがない(理不尽な負けを作らない)
      if (y < 0) continue;
      this.grid[y * c.cols + x] = STONE; placed++;
      moves.push({ from: -1, to: y * c.cols + x, c: STONE, dist: y + 2 });
      if (y + 2 > maxD) maxD = y + 2;
    }
    this.pending -= n;
    this.emit('warn', { pending: this.pending });
    if (!placed) return false;
    this.emit('stones', { moves: moves });
    this.phase = 'drop'; this.timer = this._settleMs(maxD);
    return true;
  };
  P._over = function (reason) {
    if (this.over) return;
    this.over = true; this.reason = reason; this.phase = 'over';
    this.emit('over', { reason: reason });
  };

  /* ---- instant play (AI / balance tool) ---- */
  P.place = function (x, rot, costMs) {
    if (this.over || this.phase !== 'fall') return null;
    var p = this.piece, before = this.score;
    if (!this._fits(x, p.y, rot)) { if (!this._fits(p.x, p.y, rot)) rot = p.rot; x = p.x; }
    p.x = x; p.rot = rot;
    this._tick(costMs || 0);
    this.hardDrop();
    while (!this.over && this.phase !== 'fall') { this._tick(Math.max(0, this.timer)); this.timer = 0; this._advance(); }
    return { chain: this.lastChain, points: this.score - before };
  };

  /* ---- save / restore 続きから(落下中の組の出はじめの状態で保存する) ---- */
  P.toJSON = function () {
    return {
      v: 1, cfg: this.cfg, grid: Array.prototype.slice.call(this.grid), piece: this.piece ? { shape: this.piece.shape, colors: this.piece.colors } : null,
      queue: this.queue, score: this.score, pieces: this.pieces, time: this.time, pending: this.pending, maxChain: this.maxChain,
      hist: this.hist, pressT: this.pressT, pressN: this.pressN, rng: this.rng.get(), pieceRng: this.pieceRng.get(), carry: this.attackCarry
    };
  };
  DropChain.restore = function (o) {
    var g = new DropChain(o.cfg);
    g.grid.set(o.grid); g.queue = o.queue; g.score = o.score; g.pieces = o.pieces; g.time = o.time; g.pending = o.pending;
    g.maxChain = o.maxChain; g.hist = o.hist; g.pressT = o.pressT; g.pressN = o.pressN; g.attackCarry = o.carry || 0;
    g.rng.set(o.rng); g.pieceRng.set(o.pieceRng);
    if (o.piece) g.piece = { shape: o.piece.shape, colors: o.piece.colors, x: g.cfg.spawnCol, y: 0, rot: 0 };
    g.over = false; g.phase = 'fall';
    return g;
  };

  /* ================= AI (4 levels) ================= */
  var AI = [null,
    { react: 520, move: 230, think: 900, noise: 0.5, depth: 0, fire: 1 },
    { react: 380, move: 170, think: 600, noise: 0.15, depth: 1, fire: 1 },
    { react: 260, move: 110, think: 350, noise: 0.05, depth: 2, fire: 3 },
    { react: 140, move: 60, think: 150, noise: 0, depth: 3, fire: 4 }];

  function colHeights(grid, cols, rows) {
    var h = [];
    for (var x = 0; x < cols; x++) { var y = 0; while (y < rows && !grid[y * cols + x]) y++; h.push(rows - y); }
    return h;
  }

  /* best chain you would get by adding one more single piece somewhere 次の 1 個で何連鎖できるか */
  var _tmp = null;
  function potential(grid, cfg) {
    var cols = cfg.cols, rows = cfg.rows, n = cols * rows, best = 0;
    if (!_tmp || _tmp.length !== n) _tmp = new Uint8Array(n);
    buf(n);
    for (var x = 0; x < cols; x++) {
      var y = 0; while (y < rows && !grid[y * cols + x]) y++;
      y--; if (y < 1) continue;
      var idx = y * cols + x;
      for (var c = 1; c <= cfg.colors; c++) {
        grid[idx] = c;
        var k = floodFrom(grid, cols, rows, idx, c, _out, null);
        if (k >= cfg.minGroup) {
          _tmp.set(grid);
          var r = resolveGrid(_tmp, cols, rows, cfg.minGroup);
          if (r.chain > best) best = r.chain;
        }
        grid[idx] = 0;
      }
    }
    return best;
  }

  function evalBoard(grid, res, game, A) {
    var cfg = game.cfg, cols = cfg.cols, rows = cfg.rows, h = colHeights(grid, cols, rows), v = 0, maxH = 0, x, y;
    for (x = 0; x < cols; x++) { v -= h[x] * h[x] * 1.5; if (h[x] > maxH) maxH = h[x]; if (x) v -= Math.abs(h[x] - h[x - 1]) * 2; }
    var sp = cfg.spawnCol, hs = h[sp];
    if (hs >= rows - 1) return -1e9;
    v -= Math.pow(Math.max(0, hs - (rows - 6)), 2) * 30;
    for (y = 0; y < rows; y++) for (x = 0; x < cols; x++) {
      var c = grid[y * cols + x];
      if (!c) continue;
      if (c === STONE) { v -= 6; continue; }
      if (x < cols - 1 && grid[y * cols + x + 1] === c) v += 7;
      if (y < rows - 1 && grid[(y + 1) * cols + x] === c) v += 7;
    }
    var danger = maxH >= rows - 4 || game.pending > 2;
    if (A.depth <= 1) v += res.points * 1.2;
    else {
      var pot = potential(grid, cfg);
      v += pot * pot * 45;
      if (res.chain >= A.fire || danger) v += res.points * 2;
      else if (res.chain > 0) v += res.points * 0.2 - 90;
    }
    return v;
  }

  CPK.dropAI = {
    params: AI,
    /* placements the player can reach before the set lands, given its reaction and finger speed */
    reachable: function (game, A, unlimited) {
      var cfg = game.cfg, cols = cfg.cols, rows = cfg.rows, g = game.grid, p = game.piece, sp = p.x, list = [], y = 0;
      while (y < rows && !g[y * cols + sp]) y++;
      var land = game.fallInterval() * Math.max(1, y - 1 - p.y);
      var budget = unlimited ? 99 : Math.max(0, Math.floor((land - A.react) / A.move));
      for (var rot = 0; rot < 4; rot++) {
        for (var x = 0; x < cols; x++) {
          var ok = true, i, lo = x, hi = x;
          for (i = 0; i < p.shape.length; i++) { var c = rotCell(p.shape[i], rot), cx = x + c[0]; if (cx < 0 || cx >= cols) ok = false; if (cx < lo) lo = cx; if (cx > hi) hi = cx; }
          if (!ok) continue;
          lo = Math.min(lo, sp); hi = Math.max(hi, sp);
          for (i = lo; i <= hi; i++) if (g[p.y * cols + i]) { ok = false; break; }   // 高い山は越えられない
          if (!ok) continue;
          var cost = Math.abs(x - sp) + [0, 1, 2, 1][rot];
          if (cost <= budget) list.push({ x: x, rot: rot, cost: cost, land: land });
        }
      }
      return list;
    },
    choose: function (game, level, rng) {
      var A = AI[level] || AI[2], cfg = game.cfg, cols = cfg.cols, rows = cfg.rows, p = game.piece;
      var list = this.reachable(game, A), n = cols * rows, i, best = null;
      if (!list.length) return { x: p.x, rot: p.rot, cost: 0, ms: A.think };
      var cand = [];
      for (i = 0; i < list.length; i++) {
        var g2 = new Uint8Array(game.grid), m = list[i];
        if (!dropSet(g2, cols, rows, p, m.x, m.rot)) { m.v = -1e9; m.g = null; }
        else { var r = resolveGrid(g2, cols, rows, cfg.minGroup); m.v = evalBoard(g2, r, game, A); m.g = g2; }
        if (A.depth === 0 && m.v > -1e8) m.v = m.v * 0.3;
        m.v += (rng() - 0.5) * A.noise * 900;
        cand.push(m);
      }
      cand.sort(function (a, b) { return b.v - a.v; });
      if (A.depth >= 3) {                      // look one more set ahead for the best few
        var nx = game.queue[0], top = Math.min(5, cand.length), fake = { cfg: cfg, pending: game.pending };
        for (i = 0; i < top; i++) {
          var m1 = cand[i]; if (!m1.g) continue;
          var b2 = -1e9;
          for (var rot = 0; rot < 4; rot++) for (var x = 0; x < cols; x++) {
            var g3 = new Uint8Array(m1.g);
            if (!dropSet(g3, cols, rows, nx, x, rot)) continue;
            var r3 = resolveGrid(g3, cols, rows, cfg.minGroup), v3 = evalBoard(g3, r3, fake, A);
            if (v3 > b2) b2 = v3;
          }
          m1.v = m1.v * 0.4 + b2 * 0.6;
        }
        cand.sort(function (a, b) { return b.v - a.v; });
      }
      best = cand[0];
      var ms = Math.min(best.land, A.react + best.cost * A.move + A.think) + 60;
      return { x: best.x, rot: best.rot, cost: best.cost, ms: ms };
    },
    /* play one set instantly; returns false when the game is over */
    step: function (game, level, rng) {
      if (game.over) return false;
      var m = this.choose(game, level, rng);
      game.place(m.x, m.rot, m.ms);
      return !game.over;
    }
  };

  CPK.DropChain = DropChain;
  if (typeof module !== 'undefined' && module.exports) module.exports = CPK;
})(typeof globalThis !== 'undefined' ? globalThis : this);
