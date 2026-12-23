/* chain-puzzle-kit / cpk-merge.js — drop-and-merge physics puzzle: logic + light physics + AI (MIT)
 * 丸い物を箱に落とす。同じ物どうしが触れると吸い寄せられてくっつき、1 段大きな物になる。
 * 線を越えたまま積み上がると終わり。物理は自前の軽い円どうしの計算(外部ライブラリなし)。
 *
 * Own twists (自分の工夫): 続けてくっつくと連鎖として点が伸びる・いちばん大きい物どうしは消える・
 * 箱を「とんとん」と揺らせる(回数に限り)・対戦では小石を相手に送る。
 * Real time:  game.update(dtMs); game.drop(x); game.nudge();
 * Instant:    game.dropAndSettle(x, thinkMs) → { merges, points }   (AI・点検用)
 */
(function (root) {
  'use strict';
  var CPK = root.CPK || (typeof require !== 'undefined' ? require('./cpk-core.js') : (root.CPK = {}));

  var DEF = {
    width: 340, height: 440,   // 箱の内側の大きさ(論理単位)
    lineY: 110,                // この線より上に物が残ると危ない
    dropY: 48,                 // 落とす高さ
    tiers: 9,                  // 何段階まで育つか
    r0: 21, growth: 1.2,       // 半径 = r0 * growth^段
    spawnTiers: 4,             // 落ちてくる物の種類(小さい方から何段)
    seed: 1,
    gravity: 1500, restitution: 0.12, friction: 0.25,
    fuseMs: 70,                // くっつく前に吸い寄せられる時間(ため)
    chainMs: 900,              // この時間内に次がくっつくと連鎖
    dropCooldown: 420,         // 次を落とせるまで
    overflowMs: 1600,          // 線を越えたまま何 ms で終わりか
    nudges: 2,                 // とんとんの回数(3 連鎖以上で 1 回増える)
    maxDrops: 0,               // 0 = 無制限。1 日 1 問では個数を決める
    dropTimerMs: 0,            // 0 = 無し。時間内に落とさないと勝手に落ちる(速さ)
    hz: 120, iters: 4
  };

  function MergeDrop(cfg) {
    this.cfg = CPK.assign({}, DEF, cfg);
    var c = this.cfg;
    this.rng = CPK.rng(c.seed);
    this.pieceRng = CPK.rng(c.seed ^ 0x5bd1e995);
    this.radii = []; this.tierPoints = [];
    for (var i = 0, rr = c.r0; i < c.tiers; i++, rr *= c.growth) { this.radii.push(rr); this.tierPoints.push(10 << i); }   // Math.pow を使わない(どの端末でも同じ値にする)
    this.bodies = []; this.fusing = []; this.nextId = 1;
    this.queue = [this._gen(), this._gen()];
    this.aimX = c.width / 2;
    this.score = 0; this.drops = 0; this.merges = 0; this.time = 0; this.acc = 0;
    this.chain = 0; this.maxChain = 0; this.lastMergeT = -1e9; this.maxTier = 0;
    this.hist = [0, 0, 0, 0, 0, 0, 0, 0];      // hist[n] = n 連鎖まで伸びた回数(7 は 7 以上)
    this.cooldown = 0; this.overT = 0; this.nudges = c.nudges; this.pending = 0; this.idleT = 0; this.stillT = 0;
    this.over = false; this.reason = ''; this.onEvent = null;
  }
  MergeDrop.DEFAULTS = DEF;
  var P = MergeDrop.prototype;
  P.emit = function (type, data) { if (this.onEvent) { data = data || {}; data.type = type; this.onEvent(data); } };
  P._gen = function () { return this.pieceRng.int(Math.min(this.cfg.spawnTiers, this.cfg.tiers)); };
  P.current = function () { return this.queue[0]; };
  P.canDrop = function () { return !this.over && this.cooldown <= 0 && !(this.cfg.maxDrops && this.drops >= this.cfg.maxDrops); };
  P.clampX = function (x, tier) { var r = this.radii[tier == null ? this.queue[0] : tier]; return CPK.clamp(x, r + 1, this.cfg.width - r - 1); };

  P._add = function (tier, x, y, neutral) {
    var r = neutral ? 11 : this.radii[tier];
    var b = { id: this.nextId++, tier: neutral ? -1 : tier, x: x, y: y, vx: 0, vy: 0, r: r, a: 0, w: 0, age: 0, fuse: 0 };
    this.bodies.push(b); return b;
  };

  P.drop = function (x) {
    if (!this.canDrop()) return null;
    var c = this.cfg, tier = this.queue.shift();
    this.queue.push(this._gen());
    x = this.clampX(x == null ? this.aimX : x, tier);
    var b = this._add(tier, x, c.dropY);
    b.a = this.rng.range(-0.4, 0.4);
    this.drops++; this.cooldown = c.dropCooldown; this.idleT = 0; this.stillT = 0;
    while (this.pending > 0) {                 // 相手から来た小石も一緒に降る
      this.pending--;
      var s = this._add(0, this.rng.range(14, c.width - 14), c.dropY - 20 - this.rng() * 30, true);
      s.vx = this.rng.range(-30, 30);
      this.emit('stone', { body: s });
    }
    this.emit('drop', { body: b });
    return b;
  };

  P.nudge = function () {
    if (this.over || this.nudges <= 0) return false;
    this.nudges--;
    for (var i = 0; i < this.bodies.length; i++) { var b = this.bodies[i]; b.vy -= 330; b.vx += this.rng.range(-90, 90); }
    this.stillT = 0;
    this.emit('nudge', { left: this.nudges }); return true;
  };
  P.receive = function (n) { if (!this.over && n > 0) { this.pending += Math.round(n); this.emit('warn', { pending: this.pending }); } };

  P.update = function (dt) {
    if (this.over) return;
    var h = 1 / this.cfg.hz;
    this.acc += Math.min(dt, 100) / 1000;
    while (this.acc >= h && !this.over) { this.acc -= h; this._step(h); }
  };

  P._step = function (h) {
    var c = this.cfg, bs = this.bodies, n = bs.length, i, j, b, W = c.width, H = c.height, e = c.restitution, hms = h * 1000;
    this.time += hms;
    if (this.cooldown > 0) { this.cooldown -= hms; if (this.cooldown <= 0) this.emit('ready'); }
    if (c.dropTimerMs && this.canDrop()) { this.idleT += hms; if (this.idleT >= c.dropTimerMs) this.drop(this.aimX); }
    var maxV2 = 0;
    for (i = 0; i < n; i++) {
      b = bs[i];
      b.vy += c.gravity * h; b.vx *= 0.999;
      b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h; b.w *= 0.985; b.age += hms;
    }
    for (var it = 0; it < c.iters; it++) {
      for (i = 0; i < n; i++) {
        b = bs[i];
        if (b.x < b.r) { b.x = b.r; if (b.vx < 0) { if (b.vx < -160) this.emit('hit', { body: b, power: -b.vx }); b.vx = -b.vx * e; } }
        else if (b.x > W - b.r) { b.x = W - b.r; if (b.vx > 0) { if (b.vx > 160) this.emit('hit', { body: b, power: b.vx }); b.vx = -b.vx * e; } }
        if (b.y > H - b.r) {
          b.y = H - b.r;
          if (b.vy > 0) { if (b.vy > 220) this.emit('hit', { body: b, power: b.vy }); b.vy = b.vy > 60 ? -b.vy * e : 0; }
          b.vx *= 0.985; b.w = b.w * 0.8 + (b.vx / b.r) * 0.2;
        }
      }
      for (i = 0; i < n; i++) {
        var a = bs[i];
        for (j = i + 1; j < n; j++) {
          b = bs[j];
          var dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
          if (dx > min || dx < -min || dy > min || dy < -min) continue;
          var d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          var d = Math.sqrt(d2) || 0.001, nx = dx / d, ny = dy / d, ov = min - d;
          var ma = a.r * a.r, mb = b.r * b.r, ia = 1 / ma, ib = 1 / mb, k = ov * 0.8 / (ia + ib);
          a.x -= nx * k * ia; a.y -= ny * k * ia; b.x += nx * k * ib; b.y += ny * k * ib;
          var rvx = b.vx - a.vx, rvy = b.vy - a.vy, vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            if (it === 0 && vn < -240) this.emit('hit', { body: a.r < b.r ? a : b, power: -vn });
            var jn = -(1 + e) * vn / (ia + ib);
            a.vx -= jn * ia * nx; a.vy -= jn * ia * ny; b.vx += jn * ib * nx; b.vy += jn * ib * ny;
            var tx = -ny, ty = nx, vt = rvx * tx + rvy * ty, jt = -vt * c.friction / (ia + ib);
            a.vx -= jt * ia * tx; a.vy -= jt * ia * ty; b.vx += jt * ib * tx; b.vy += jt * ib * ty;
            a.w += vt * 0.02 / a.r * 6; b.w -= vt * 0.02 / b.r * 6;
          }
          if (it === 0 && a.tier === b.tier && a.tier >= 0 && !a.fuse && !b.fuse && a.age > 60 && b.age > 60) {
            a.fuse = b.fuse = 1;
            this.fusing.push({ a: a, b: b, t: c.fuseMs });
            this.emit('fuse', { a: a, b: b, ms: c.fuseMs });
          }
        }
      }
    }
    if (this.fusing.length) {
      for (i = this.fusing.length - 1; i >= 0; i--) {
        var f = this.fusing[i]; f.t -= hms;
        var mx = (f.a.x + f.b.x) / 2, my = (f.a.y + f.b.y) / 2, pull = Math.min(1, h * 14);
        f.a.vx += (mx - f.a.x) * pull * 20; f.a.vy += (my - f.a.y) * pull * 20; f.b.vx += (mx - f.b.x) * pull * 20; f.b.vy += (my - f.b.y) * pull * 20;
        if (f.t <= 0) { this.fusing.splice(i, 1); this._merge(f.a, f.b); }
      }
      n = bs.length;
    }
    var over = false;
    for (i = 0; i < n; i++) {
      b = bs[i];
      var v2 = b.vx * b.vx + b.vy * b.vy; if (v2 > maxV2) maxV2 = v2;
      if (b.age > 1100 && !b.fuse && b.y - b.r < c.lineY) over = true;
    }
    if (maxV2 < 30 * 30 && !this.fusing.length) this.stillT += hms; else this.stillT = 0;
    if (over) { this.overT += hms; if (this.overT >= c.overflowMs) return this._over('overflow'); }
    else this.overT = Math.max(0, this.overT - hms * 2);
    if (c.maxDrops && this.drops >= c.maxDrops && this.stillT > 500 && this.time - this.lastMergeT > c.chainMs) this._over('done');
  };

  P.settled = function () { return this.stillT > 220; };
  P.danger = function () { return Math.min(1, this.overT / this.cfg.overflowMs); };

  P._merge = function (a, b) {
    var c = this.cfg, bs = this.bodies, i;
    i = bs.indexOf(a); if (i >= 0) bs.splice(i, 1);
    i = bs.indexOf(b); if (i >= 0) bs.splice(i, 1);
    if (this.time - this.lastMergeT <= c.chainMs) this.chain++; else { this._closeChain(); this.chain = 1; }
    this.lastMergeT = this.time; this.merges++;
    if (this.chain > this.maxChain) this.maxChain = this.chain;
    var x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, tier = a.tier + 1, points, nb = null, R;
    if (tier >= c.tiers) { points = 5000 * this.chain; R = a.r * 1.4; }      // いちばん大きい物どうしは消える
    else {
      nb = this._add(tier, x, y); nb.vx = (a.vx + b.vx) / 2; nb.vy = (a.vy + b.vy) / 2; nb.a = a.a; nb.w = (a.w + b.w) / 2; nb.age = 61;
      nb.x = CPK.clamp(nb.x, nb.r, c.width - nb.r); nb.y = Math.min(nb.y, c.height - nb.r);
      points = this.tierPoints[tier] * this.chain; R = nb.r;
      if (tier > this.maxTier) this.maxTier = tier;
    }
    this.score += points;
    var gone = [];
    for (i = bs.length - 1; i >= 0; i--) {      // そばの小石は一緒に消える
      var s = bs[i];
      if (s.tier === -1) { var dx = s.x - x, dy = s.y - y, rr = R + s.r + 8; if (dx * dx + dy * dy < rr * rr) { gone.push(s); bs.splice(i, 1); } }
    }
    if (this.chain === 3) { this.nudges++; this.emit('bonus', { nudges: this.nudges }); }
    this.emit('merge', { x: x, y: y, tier: tier, body: nb, from: [a, b], chain: this.chain, points: points, stones: gone, top: tier >= c.tiers });
    if (this.chain >= 2) this.emit('attack', { amount: 1, chain: this.chain });
  };
  P._closeChain = function () { if (this.chain > 0) { this.hist[Math.min(7, this.chain)]++; this.emit('turn', { chain: this.chain }); this.chain = 0; } };
  P._over = function (reason) { if (this.over) return; this._closeChain(); this.over = true; this.reason = reason; this.emit('over', { reason: reason }); };

  /* ---- instant play (AI / balance tool): drop, then run the physics until everything rests ---- */
  P.dropAndSettle = function (x, thinkMs, maxMs) {
    if (this.over) return null;
    var h = 1 / this.cfg.hz, s0 = this.score, m0 = this.merges, t0 = this.time, guard = 0;
    if (this.cfg.maxDrops && this.drops >= this.cfg.maxDrops) {       // 最後の 1 個のあとは、止まるまで進めて終わる
      while (!this.over && guard++ < 3000) this._step(h);
      if (!this.over) this._over('done');
      return null;
    }
    while (!this.canDrop() && !this.over && guard++ < 2000) this._step(h);
    if (thinkMs) this.time += thinkMs;
    if (!this.drop(x)) return null;
    maxMs = maxMs || 5000;
    var t1 = this.time;
    while (!this.over && this.time - t1 < maxMs) {
      this._step(h);
      if (this.time - t1 > 300 && this.stillT > 220) break;
    }
    return { merges: this.merges - m0, points: this.score - s0, ms: this.time - t0 };
  };

  P.clone = function (coarse) {
    var g = Object.create(MergeDrop.prototype), k;
    for (k in this) if (Object.prototype.hasOwnProperty.call(this, k)) g[k] = this[k];
    g.cfg = coarse ? CPK.assign({}, this.cfg, { hz: 60, iters: 3 }) : this.cfg;
    g.rng = CPK.rng(1); g.rng.set(this.rng.get()); g.pieceRng = CPK.rng(1); g.pieceRng.set(this.pieceRng.get());
    g.bodies = this.bodies.map(function (b) { var o = {}; for (var q in b) o[q] = b[q]; o.fuse = 0; return o; });
    g.fusing = []; g.queue = this.queue.slice(); g.hist = this.hist.slice(); g.onEvent = null;
    return g;
  };

  P.toJSON = function () {
    return {
      v: 1, cfg: this.cfg, queue: this.queue, score: this.score, drops: this.drops, merges: this.merges, time: this.time, maxChain: this.maxChain,
      maxTier: this.maxTier, hist: this.hist, nudges: this.nudges, nextId: this.nextId, rng: this.rng.get(), pieceRng: this.pieceRng.get(),
      bodies: this.bodies.map(function (b) { return [b.tier, Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10, Math.round(b.a * 100) / 100, b.id]; })
    };
  };
  MergeDrop.restore = function (o) {
    var g = new MergeDrop(o.cfg);
    g.queue = o.queue; g.score = o.score; g.drops = o.drops; g.merges = o.merges; g.time = o.time; g.maxChain = o.maxChain; g.maxTier = o.maxTier;
    g.hist = o.hist; g.nudges = o.nudges; g.rng.set(o.rng); g.pieceRng.set(o.pieceRng);
    o.bodies.forEach(function (q) { var b = g._add(q[0] < 0 ? 0 : q[0], q[1], q[2], q[0] < 0); b.a = q[3]; b.id = q[4]; b.age = 2000; });
    g.nextId = o.nextId;
    return g;
  };

  /* ================= AI (4 levels) ================= */
  var AI = [null,
    { think: 1100, noise: 26, mode: 0 },
    { think: 800, noise: 10, mode: 1 },
    { think: 550, noise: 4, mode: 2, cands: 9 },
    { think: 350, noise: 1, mode: 3, cands: 13 }];

  function exposedSame(game, tier) {       // 上に何も乗っていない、同じ段の物
    var out = [], bs = game.bodies;
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i]; if (b.tier !== tier) continue;
      var free = true;
      for (var j = 0; j < bs.length; j++) { var o = bs[j]; if (o !== b && o.y < b.y && Math.abs(o.x - b.x) < o.r + game.radii[tier] * 0.7) { free = false; break; } }
      if (free) out.push(b);
    }
    return out;
  }
  function surfaceY(game, x, r) {
    var y = game.cfg.height, bs = game.bodies;
    for (var i = 0; i < bs.length; i++) { var b = bs[i]; if (Math.abs(b.x - x) < b.r + r) y = Math.min(y, b.y - b.r); }
    return y;
  }
  /* how good a resting box is: points so far, how compact it is, pairs waiting to meet, small ones trapped under big ones */
  function evalState(g) {
    var c = g.cfg, bs = g.bodies, v = g.score, top = c.height, i, j, near = [];
    if (g.over) return -1e9;
    for (i = 0; i < bs.length; i++) {
      var b = bs[i]; if (b.y - b.r < top) top = b.y - b.r;
      v -= b.r * b.r * 0.16;                                     // 場所を取るほど悪い(合体すると減る)
      if (b.tier < 0) { v -= 40; continue; }
      var best = 1e9;
      for (j = 0; j < bs.length; j++) {
        if (j === i) continue;
        var o = bs[j]; if (o.tier < 0) continue;
        var dx = o.x - b.x, dy = o.y - b.y, gap = Math.sqrt(dx * dx + dy * dy) - o.r - b.r;
        if (o.tier === b.tier && gap < best) best = gap;
        if (gap < 4 && j > i) { var dt = Math.abs(o.tier - b.tier); if (dt === 1) v += 14; }
        if (gap < 4 && o.tier >= b.tier + 2 && o.y < b.y - b.r * 0.3) v -= 45 + 10 * b.tier;   // 小さい物が大きい物の下敷き
      }
      if (best < 1e8) v += (10 << b.tier) * 0.6 * Math.max(0, 1 - best / 110);                 // 同じ物が近くにある
      v += b.tier * b.tier * (b.y / c.height) * 1.5;                                          // 大きい物は下に
    }
    var room = top - c.lineY;
    if (room < 110) v -= (110 - room) * (110 - room) * 0.6;
    return v;
  }

  var COARSE = false;   // true にすると先読みが粗く速くなる(弱くなる)
  CPK.mergeAI = {
    params: AI,
    choose: function (game, level, rng) {
      var A = AI[level] || AI[2], c = game.cfg, tier = game.current(), r = game.radii[tier], x, i;
      var noise = function () { return (rng() + rng() + rng() - 1.5) * A.noise * 1.3; };
      if (A.mode === 0 && rng() < 0.6) return { x: game.clampX(rng.range(r, c.width - r), tier), think: A.think };
      var same = exposedSame(game, tier);
      if (same.length) { same.sort(function (a, b) { return b.y - a.y; }); x = same[0].x; }       // 同じ物の真上へ
      else { var bestY = -1; x = c.width / 2; for (i = 0; i < 9; i++) { var cx = r + (c.width - 2 * r) * i / 8, sy = surfaceY(game, cx, r); if (sy > bestY) { bestY = sy; x = cx; } } }   // なければ、いちばん低い所へ
      if (A.mode <= 1) return { x: game.clampX(x + noise(), tier), think: A.think };
      var xs = [x].concat(same.map(function (b) { return b.x; })), n = A.cands;
      for (i = 0; i < n; i++) xs.push(r + 1 + (c.width - 2 * r - 2) * i / (n - 1));
      var best = null, scored = [];
      for (i = 0; i < xs.length; i++) {
        var g = game.clone(COARSE);
        g.dropAndSettle(xs[i], 0, 1800);
        var v = evalState(g);
        scored.push({ x: xs[i], v: v + (i === 0 ? 8 : 0), g: g });
      }
      scored.sort(function (a, b) { return b.v - a.v; });
      if (A.mode >= 3) {
        for (i = 0; i < Math.min(4, scored.length); i++) {
          var s = scored[i]; if (s.g.over) continue;
          var t2 = s.g.current(), r2 = s.g.radii[t2], xs2 = exposedSame(s.g, t2).map(function (b) { return b.x; }), b2 = -1e9;
          for (var k = 0; k < 7; k++) xs2.push(r2 + 1 + (c.width - 2 * r2 - 2) * k / 6);
          for (k = 0; k < xs2.length; k++) { var g2 = s.g.clone(COARSE); g2.dropAndSettle(xs2[k], 0, 1600); var v2 = evalState(g2); if (v2 > b2) b2 = v2; }
          s.v = s.v * 0.3 + b2 * 0.7 + 1e6;                      // 2 手先まで見た候補を優先する
        }
        scored.sort(function (a, b) { return b.v - a.v; });
      }
      best = scored[0];
      return { x: game.clampX(best.x + noise(), tier), think: A.think };
    },
    step: function (game, level, rng) {
      if (game.over) return false;
      var m = this.choose(game, level, rng), T = game.cfg.dropTimerMs, x = m.x, think = m.think;
      if (T && think > T) { x = game.aimX + (m.x - game.aimX) * (T / think); think = T; }   // 考え終わる前に落ちてしまう
      game.aimX = x;
      game.dropAndSettle(x, think);
      return !game.over;
    }
  };

  CPK.MergeDrop = MergeDrop;
  if (typeof module !== 'undefined' && module.exports) module.exports = CPK;
})(typeof globalThis !== 'undefined' ? globalThis : this);
