/* chain-puzzle-kit / cpk-trace.js — trace-and-swap combo puzzle: logic + AI (MIT)
 * 玉を 1 つつまんで盤の上をなぞると、通った玉と入れ替わる。離すと、縦か横に minLine 個そろった所が
 * 消え、上から降ってきてまたそろうとコンボが続く。
 *
 * Own twist (自分の工夫): お茶の温度(gauge)。1 手ごとに冷め、コンボで温まる。0 になると終わり。
 * Real time:  game.grab(idx); game.dragTo(idx); game.release(); game.update(dtMs);
 * Instant:    game.play(startIdx, [idx, idx, ...], thinkMs) → result   (AI・点検用)
 */
(function (root) {
  'use strict';
  var CPK = root.CPK || (typeof require !== 'undefined' ? require('./cpk-core.js') : (root.CPK = {}));

  var DEF = {
    cols: 6, rows: 6,
    colors: 5,               // 色数 3..6
    minLine: 3,              // 何個並ぶと消えるか
    diagonal: true,          // 斜めにも動かせる
    moveMs: 6000,            // 1 手でなぞっていられる時間(最初の入れ替えから数える)
    seed: 1,
    gauge: 100,              // お茶の温度(最初と上限)
    drain: 9,                // 1 手ごとに冷める量
    drainGrow: 0.9,          // 手数が進むほど冷めやすくなる量
    heal: 4.5,               // 1 コンボで温まる量
    maxTurns: 0,             // 0 = 無制限。1 日 1 問では手数を決める
    tameMs: 150,             // 消える前のため(1 コンボごと)
    popMs: 90,
    attackPer: 2.5           // 2 コンボ目から、1 コンボごとに相手を冷ます量
  };

  /* find combos on a bare board. Returns [{ color, cells:[idx] }] */
  var _mark = null, _seen = null, _stk = null;
  function findCombos(b, cols, rows, minLine) {
    var n = cols * rows, x, y, i, k, c, run;
    if (!_mark || _mark.length < n) { _mark = new Uint8Array(n); _seen = new Uint8Array(n); _stk = new Int32Array(n); }
    _mark.fill(0, 0, n); _seen.fill(0, 0, n);
    for (y = 0; y < rows; y++) {
      run = 1;
      for (x = 1; x <= cols; x++) {
        if (x < cols && b[y * cols + x] && b[y * cols + x] === b[y * cols + x - 1]) run++;
        else { if (run >= minLine) for (k = 1; k <= run; k++) _mark[y * cols + x - k] = 1; run = 1; }
      }
    }
    for (x = 0; x < cols; x++) {
      run = 1;
      for (y = 1; y <= rows; y++) {
        if (y < rows && b[y * cols + x] && b[y * cols + x] === b[(y - 1) * cols + x]) run++;
        else { if (run >= minLine) for (k = 1; k <= run; k++) _mark[(y - k) * cols + x] = 1; run = 1; }
      }
    }
    var combos = [];
    for (i = 0; i < n; i++) {
      if (!_mark[i] || _seen[i]) continue;
      c = b[i]; var sp = 0, cells = [];
      _stk[sp++] = i; _seen[i] = 1;
      while (sp) {
        var p = _stk[--sp]; cells.push(p);
        x = p % cols; y = (p - x) / cols;
        if (x > 0 && _mark[p - 1] && !_seen[p - 1] && b[p - 1] === c) { _seen[p - 1] = 1; _stk[sp++] = p - 1; }
        if (x < cols - 1 && _mark[p + 1] && !_seen[p + 1] && b[p + 1] === c) { _seen[p + 1] = 1; _stk[sp++] = p + 1; }
        if (y > 0 && _mark[p - cols] && !_seen[p - cols] && b[p - cols] === c) { _seen[p - cols] = 1; _stk[sp++] = p - cols; }
        if (y < rows - 1 && _mark[p + cols] && !_seen[p + cols] && b[p + cols] === c) { _seen[p + cols] = 1; _stk[sp++] = p + cols; }
      }
      combos.push({ color: c, cells: cells });
    }
    return combos;
  }

  function TraceCombo(cfg) {
    this.cfg = CPK.assign({}, DEF, cfg);
    var c = this.cfg, n = c.cols * c.rows;
    this.rng = CPK.rng(c.seed);
    this.board = new Uint8Array(n);
    for (var i = 0; i < n; i++) {               // 最初からそろっている所を作らない
      var x = i % c.cols, y = (i - x) / c.cols, v, guard = 0;
      do { v = 1 + this.rng.int(c.colors); guard++; }
      while (guard < 20 && ((x >= 2 && this.board[i - 1] === v && this.board[i - 2] === v) || (y >= 2 && this.board[i - c.cols] === v && this.board[i - 2 * c.cols] === v)));
      this.board[i] = v;
    }
    this.score = 0; this.turn = 0; this.time = 0; this.gauge = c.gauge; this.maxCombo = 0; this.lastCombo = 0;
    this.hist = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];   // hist[n] = n コンボだった手の数(10 は 10 以上)
    this.phase = 'idle'; this.held = -1; this.steps = 0; this.moveLeft = 0; this.timer = 0;
    this.over = false; this.reason = ''; this.onEvent = null;
  }
  TraceCombo.DEFAULTS = DEF; TraceCombo.findCombos = findCombos;
  var P = TraceCombo.prototype;
  P.emit = function (type, data) { if (this.onEvent) { data = data || {}; data.type = type; this.onEvent(data); } };

  P.adjacent = function (a, b) {
    var cols = this.cfg.cols, dx = Math.abs(a % cols - b % cols), dy = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
    if (dx + dy === 0) return false;
    return this.cfg.diagonal ? (dx <= 1 && dy <= 1) : (dx + dy === 1);
  };
  P.grab = function (idx) {
    if (this.over || this.phase !== 'idle' || idx < 0 || idx >= this.board.length) return false;
    this.phase = 'drag'; this.held = idx; this.steps = 0; this.moveLeft = this.cfg.moveMs;
    this.emit('grab', { idx: idx }); return true;
  };
  P.dragTo = function (idx) {
    if (this.phase !== 'drag' || idx < 0 || idx >= this.board.length || !this.adjacent(this.held, idx)) return false;
    var b = this.board, t = b[idx]; b[idx] = b[this.held]; b[this.held] = t;
    var from = this.held; this.held = idx; this.steps++;
    this.emit('swap', { from: from, to: idx, steps: this.steps }); return true;
  };
  P.release = function () {
    if (this.phase !== 'drag') return null;
    var held = this.held; this.held = -1;
    if (this.steps === 0) { this.phase = 'idle'; this.emit('cancel', { idx: held }); return null; }   // 動かさずに離したら 1 手に数えない
    return this._resolve();
  };

  P._resolve = function () {
    var c = this.cfg, cols = c.cols, rows = c.rows, b = this.board, steps = [], comboN = 0, points = 0, ms = 0;
    for (;;) {
      var combos = findCombos(b, cols, rows, c.minLine);
      if (!combos.length) break;
      var step = { before: new Uint8Array(b), combos: combos, falls: [], spawns: [] }, i, j;
      for (i = 0; i < combos.length; i++) {
        comboN++; combos[i].n = comboN;
        combos[i].points = Math.round(50 * combos[i].cells.length * (1 + 0.25 * (comboN - 1)));
        points += combos[i].points;
        for (j = 0; j < combos[i].cells.length; j++) b[combos[i].cells[j]] = 0;
      }
      var maxD = 0;
      for (var x = 0; x < cols; x++) {
        var w = rows - 1;
        for (var y = rows - 1; y >= 0; y--) {
          var p = y * cols + x;
          if (b[p]) { if (w !== y) { b[w * cols + x] = b[p]; b[p] = 0; step.falls.push({ from: p, to: w * cols + x, dist: w - y }); if (w - y > maxD) maxD = w - y; } w--; }
        }
        for (y = w; y >= 0; y--) { b[y * cols + x] = 1 + this.rng.int(c.colors); step.spawns.push({ idx: y * cols + x, c: b[y * cols + x], dist: w + 1 }); if (w + 1 > maxD) maxD = w + 1; }
      }
      step.after = new Uint8Array(b);
      step.ms = combos.length * (c.tameMs + c.popMs) + 90 * Math.sqrt(maxD) + 90;
      ms += step.ms; steps.push(step);
    }
    var all = (steps.length && steps[0].combos.reduce(function (s, k) { return s + k.cells.length; }, 0) === cols * rows);
    if (all) points += 5000;
    this.score += points; this.lastCombo = comboN; if (comboN > this.maxCombo) this.maxCombo = comboN;
    this.hist[Math.min(10, comboN)]++;
    var cost = c.drain + c.drainGrow * this.turn, healed = c.heal * comboN;
    this.gauge = Math.min(c.gauge, this.gauge + healed) - cost;
    this.turn++;
    var res = { steps: steps, combos: comboN, points: points, ms: ms, healed: healed, cost: cost };
    this.phase = 'resolve'; this.timer = ms + 120;
    this.emit('resolve', res);
    if (comboN > 1) this.emit('attack', { amount: (comboN - 1) * c.attackPer, chain: comboN });
    return res;
  };
  P.receive = function (n) { if (!this.over && n > 0) { this.gauge -= n; this.emit('warn', { amount: n }); if (this.gauge <= 0 && this.phase === 'idle') this._over('cold'); } };

  P._endTurn = function () {
    this.phase = 'idle';
    if (this.gauge <= 0) return this._over('cold');
    if (this.cfg.maxTurns && this.turn >= this.cfg.maxTurns) return this._over('done');
    this.emit('turn', { combos: this.lastCombo });
  };
  P._over = function (reason) { if (this.over) return; this.over = true; this.reason = reason; this.phase = 'over'; this.emit('over', { reason: reason }); };

  P.update = function (dt) {
    if (this.over) return;
    this.time += dt;
    if (this.phase === 'drag' && this.steps > 0) {
      this.moveLeft -= dt;
      if (this.moveLeft <= 0) { this.emit('timeup'); this.release(); }
    } else if (this.phase === 'resolve') {
      this.timer -= dt;
      if (this.timer <= 0) this._endTurn();
    }
  };

  /* instant turn (AI / balance tool) */
  P.play = function (start, path, thinkMs, stepMs) {
    if (this.over || this.phase !== 'idle') return null;
    this.grab(start);
    for (var i = 0; i < path.length; i++) this.dragTo(path[i]);
    this.time += (thinkMs || 0) + this.steps * (stepMs || 0);
    var r = this.release();
    if (!r) return null;
    this.time += this.timer; this.timer = 0;
    this._endTurn();
    return r;
  };

  P.toJSON = function () {
    return { v: 1, cfg: this.cfg, board: Array.prototype.slice.call(this.board), score: this.score, turn: this.turn, time: this.time, gauge: this.gauge, maxCombo: this.maxCombo, hist: this.hist, rng: this.rng.get() };
  };
  TraceCombo.restore = function (o) {
    var g = new TraceCombo(o.cfg);
    g.board.set(o.board); g.score = o.score; g.turn = o.turn; g.time = o.time; g.gauge = o.gauge; g.maxCombo = o.maxCombo; g.hist = o.hist; g.rng.set(o.rng);
    return g;
  };

  /* ================= AI (4 levels): beam search over the path なぞる道を幅を決めて探す ================= */
  var AI = [null,
    { stepMs: 520, think: 1500, cap: 5, beam: 2, starts: 4, noise: 120 },
    { stepMs: 360, think: 1200, cap: 9, beam: 5, starts: 10, noise: 40 },
    { stepMs: 230, think: 900, cap: 18, beam: 24, starts: 36, noise: 8 },
    { stepMs: 140, think: 600, cap: 30, beam: 70, starts: 36, noise: 0 }];

  function scoreBoard(b, cols, rows, minLine) {
    var combos = findCombos(b, cols, rows, minLine), cells = 0;
    for (var i = 0; i < combos.length; i++) cells += combos[i].cells.length;
    return combos.length * 100 + cells * 3;
  }

  CPK.traceAI = {
    params: AI,
    choose: function (game, level, rng) {
      var A = AI[level] || AI[2], cfg = game.cfg, cols = cfg.cols, rows = cfg.rows, n = cols * rows;
      var maxSteps = Math.max(1, Math.min(A.cap, Math.floor(cfg.moveMs / A.stepMs)));
      var beam = [], i, s, best = null;
      var starts = [];
      for (i = 0; i < n; i++) starts.push(i);
      for (i = n - 1; i > 0; i--) { var j = rng.int(i + 1), t = starts[i]; starts[i] = starts[j]; starts[j] = t; }
      starts.length = Math.min(n, A.starts);
      for (i = 0; i < starts.length; i++) beam.push({ b: game.board, pos: starts[i], prev: -1, start: starts[i], path: [], v: 0 });
      for (s = 0; s < maxSteps; s++) {
        var next = [];
        for (i = 0; i < beam.length; i++) {
          var st = beam[i], x = st.pos % cols, y = (st.pos - x) / cols;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            if (!cfg.diagonal && dx && dy) continue;
            var nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            var q = ny * cols + nx;
            if (q === st.prev) continue;
            var b2 = new Uint8Array(st.b), tt = b2[q]; b2[q] = b2[st.pos]; b2[st.pos] = tt;
            var v = scoreBoard(b2, cols, rows, cfg.minLine) - (s + 1) * 0.5 + (A.noise ? (rng() - 0.5) * A.noise : 0);
            var ns = { b: b2, pos: q, prev: st.pos, start: st.start, path: st.path.concat(q), v: v };
            next.push(ns);
            if (!best || v > best.v) best = ns;
          }
        }
        next.sort(function (a, b) { return b.v - a.v; });
        if (next.length > A.beam) next.length = A.beam;
        beam = next;
      }
      return { start: best.start, path: best.path, think: A.think, stepMs: A.stepMs };
    },
    step: function (game, level, rng) {
      if (game.over) return false;
      var m = this.choose(game, level, rng);
      game.play(m.start, m.path, m.think, m.stepMs);
      return !game.over;
    }
  };

  CPK.TraceCombo = TraceCombo;
  if (typeof module !== 'undefined' && module.exports) module.exports = CPK;
})(typeof globalThis !== 'undefined' ? globalThis : this);
