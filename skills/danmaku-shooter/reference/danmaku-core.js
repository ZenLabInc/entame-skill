/* danmaku-core.js — bullet-hell simulation. No DOM, no dependencies. MIT.
 * 弾幕の計算だけを持つ部品。画面にも音にも触らないので、ブラウザでも Node でも同じ結果になる。
 *
 * Units / 単位: 1 step = 1/60 s. Distance = px of the field (480x640). Speed = px per step.
 * Angles = degrees, clockwise on screen: 0 = right, 90 = down, 180 = left, 270 = up.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Danmaku = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------- portable math: only + - * / sqrt, so replays match on every browser ----------
  const PI = 3.141592653589793, TAU = PI * 2, DEG = PI / 180;
  function sin(x) {
    x -= TAU * Math.round(x / TAU);
    if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
    const q = x * x;
    return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156))))));
  }
  const cos = x => sin(x + PI / 2);
  function atan01(t) {                       // |t| <= 1
    let base = 0;
    if (t > 0.41421356) { base = PI / 4; t = (t - 1) / (t + 1); }
    else if (t < -0.41421356) { base = -PI / 4; t = (t + 1) / (1 - t); }
    const q = t * t;
    return base + t * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q * (1 / 13 - q / 15)))))));
  }
  function atan2(y, x) {
    if (x === 0 && y === 0) return PI / 2;
    const ax = Math.abs(x), ay = Math.abs(y);
    if (ax >= ay) { const a = atan01(y / x); return x > 0 ? a : (y >= 0 ? a + PI : a - PI); }
    return (y > 0 ? PI / 2 : -PI / 2) - atan01(x / y);
  }
  const dist = (x, y) => Math.sqrt(x * x + y * y);
  function makeRng(seed) {                   // mulberry32
    let s = seed >>> 0;
    const f = () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (a, b) => a + (b - a) * f();
    return f;
  }

  // ---------- tables ----------
  // hit = 当たりの半径。絵(size)より必ず小さくする / hit radius, always smaller than the drawing
  const SHAPES = {
    bead:    { hit: 3.0, size: 7,  turns: false },
    orb:     { hit: 5.5, size: 11, turns: false },
    petal:   { hit: 2.8, size: 9,  turns: true },
    grain:   { hit: 2.4, size: 8,  turns: true },
    blossom: { hit: 5.5, size: 12, turns: true },
    lantern: { hit: 9.0, size: 17, turns: false },
    shard:   { hit: 2.6, size: 9,  turns: true },
    ring:    { hit: 5.0, size: 10, turns: false },
  };
  const SHAPE_NAMES = Object.keys(SHAPES);
  const COLORS = ['sakura', 'ake', 'yamabuki', 'wakatake', 'sora', 'fuji', 'shiro', 'ai'];

  // 難しさ。n = 弾の数, speed = 速さ, every = 撃つ間隔 への掛け算
  const DIFFICULTY = {
    easy:    { n: 0.55, speed: 0.74, every: 1.35, lives: 5, bombs: 4, score: 0.6 },
    normal:  { n: 0.76, speed: 0.88, every: 1.12, lives: 4, bombs: 3, score: 1 },
    hard:    { n: 1.0,  speed: 1.0,  every: 1.0,  lives: 3, bombs: 3, score: 1.6 },
    extreme: { n: 1.25, speed: 1.12, every: 0.86, lives: 3, bombs: 3, score: 2.4 },
  };
  const PLAYER = { hit: 2.5, graze: 22, fast: 4.4, slow: 2.0, maxStep: 12, deathBomb: 8 };

  // ---------- bullet pool (structure of arrays; nothing is allocated while playing) ----------
  const F32 = ['x', 'y', 'a', 's', 'vx', 'vy', 'to', 'ac', 'av', 'r'];
  class BulletPool {
    constructor(cap) {
      this.cap = cap; this.n = 0;
      for (const k of F32) this[k] = new Float64Array(cap);
      this.age = new Int32Array(cap); this.script = new Int16Array(cap); this.sp = new Uint8Array(cap);
      this.shape = new Uint8Array(cap); this.color = new Uint8Array(cap); this.grazed = new Uint8Array(cap);
      this.list = F32.map(k => this[k]).concat([this.age, this.script, this.sp, this.shape, this.color, this.grazed]);
      this.dropped = 0;
    }
    add(x, y, a, s, o) {
      if (this.n >= this.cap) { this.dropped++; return -1; }
      const i = this.n++;
      this.x[i] = x; this.y[i] = y; this.a[i] = a; this.s[i] = s;
      this.vx[i] = cos(a) * s; this.vy[i] = sin(a) * s;
      this.to[i] = o.to == null ? s : o.to; this.ac[i] = o.accel || 0; this.av[i] = o.curve || 0;
      this.r[i] = o.r; this.age[i] = 0; this.script[i] = o.script == null ? -1 : o.script; this.sp[i] = 0;
      this.shape[i] = o.shape; this.color[i] = o.color; this.grazed[i] = 0;
      return i;
    }
    move(from, to) { const l = this.list; for (let k = 0; k < l.length; k++) l[k][to] = l[k][from]; }
    copyFrom(o) {
      this.n = o.n;
      for (let k = 0; k < this.list.length; k++) this.list[k].set(o.list[k].subarray(0, o.n));
    }
    /* 1 step 進める。scripts = 「時間差で曲がる」命令の表 */
    step(W, H, px, py, scripts, onSplit) {
      const { x, y, a, s, vx, vy, to, ac, av, age, script, sp } = this;
      const M = 48; let w = 0;
      for (let i = 0, n = this.n; i < n; i++) {
        let turn = av[i] !== 0, dead = false;
        age[i]++;
        if (script[i] >= 0) {
          const ops = scripts[script[i]];
          while (sp[i] < ops.length && ops[sp[i]].at <= age[i]) {
            const op = ops[sp[i]++];
            if (op.aim) a[i] = atan2(py - y[i], px - x[i]);
            if (op.angle != null) a[i] = op.angle * DEG;
            if (op.turn) a[i] += op.turn * DEG;
            if (op.speed != null) { s[i] = op.speed; to[i] = op.speed; }
            if (op.to != null) to[i] = op.to;
            if (op.accel != null) ac[i] = op.accel;
            if (op.curve != null) av[i] = op.curve * DEG;
            if (op.colorId != null) this.color[i] = op.colorId;
            if (op.shapeId != null) { this.shape[i] = op.shapeId; this.r[i] = op.hit; }
            if (op.split) { if (onSplit) onSplit(op.split, x[i], y[i], a[i]); if (!op.keep) dead = true; }
            if (op.die) dead = true;
            turn = true;
          }
        }
        if (s[i] !== to[i]) {
          const d = to[i] - s[i], st = ac[i] || 0.05;
          s[i] = Math.abs(d) <= st ? to[i] : s[i] + (d > 0 ? st : -st);
          turn = true;
        }
        if (turn) { a[i] += av[i]; vx[i] = cos(a[i]) * s[i]; vy[i] = sin(a[i]) * s[i]; }
        x[i] += vx[i]; y[i] += vy[i];
        if (dead || x[i] < -M || x[i] > W + M || y[i] < -M || y[i] > H + M || age[i] > 1500) continue;
        if (w !== i) this.move(i, w);
        w++;
      }
      this.n = w;
    }
  }
  const GRACE = 8;                            // 出てから当たりが付くまで / steps before a new bullet can hit

  // ---------- pattern types: handler(emit, p, c) ----------
  // emit(angleDeg, speed, {x, y, ...}) で 1 発。p = 型のデータ, c = { k: 何回目, x, y, aim, rng, base, W, H, laser() }
  const TYPES = {};
  function definePattern(name, fn) { TYPES[name] = fn; }

  definePattern('ring', (emit, p, c) => {
    for (let i = 0; i < p.n; i++) emit(c.base + i * 360 / p.n, p.speed);
  });
  definePattern('aimed', (emit, p, c) => {
    for (let i = 0; i < (p.n || 1); i++) emit(c.aim + (p.angle || 0), p.speed + i * (p.step || 0.35));
  });
  definePattern('nway', (emit, p, c) => {
    const mid = p.angle != null ? c.base : c.aim, n = p.n, sp = p.spread == null ? 60 : p.spread;
    for (let i = 0; i < n; i++) emit(mid + (n === 1 ? 0 : (i / (n - 1) - 0.5) * sp), p.speed);
  });
  definePattern('spiral', (emit, p, c) => {
    for (let i = 0; i < p.n; i++) emit(c.base + i * 360 / p.n, p.speed);
  });
  definePattern('flower', (emit, p, c) => {   // 花:向きで速さを変えると、広がる輪が花びらの形になる
    const f = p.petals || 5, d = p.depth == null ? 0.35 : p.depth;
    const n = Math.max(f * 3, Math.round(p.n / f) * f);
    for (let i = 0; i < n; i++) {
      const t = i / n * 360;
      emit(c.base + t, p.speed * (1 - d + d * Math.abs(cos(t * f / 2 * DEG))));
    }
  });
  definePattern('laser', (emit, p, c) => {
    const n = p.n || 1, full = p.spread == null;
    const mid = p.aim ? c.aim : c.base;
    for (let i = 0; i < n; i++) c.laser(full ? mid + i * 360 / n : mid + (n === 1 ? 0 : (i / (n - 1) - 0.5) * p.spread), p);
  });
  definePattern('rain', (emit, p, c) => {
    for (let i = 0; i < p.n; i++)
      emit((p.angle == null ? 90 : p.angle) + c.rng.range(-1, 1) * (p.jitter || 0), p.speed * c.rng.range(0.8, 1.2),
        { x: c.rng() * c.W, y: -12 });
  });
  definePattern('wall', (emit, p, c) => {     // 横一列。gap = すき間の幅(px)。0 にすると避けられない
    const gap = p.gap == null ? 80 : p.gap, pitch = p.pitch || 16;
    const gx = c.rng.range(gap / 2 + 20, c.W - gap / 2 - 20);
    for (let x = pitch / 2; x < c.W + pitch; x += pitch) if (gap <= 0 || Math.abs(x - gx) > gap / 2) emit(90, p.speed, { x, y: -12 });
  });

  // ---------- compile data -> emitters ----------
  const isMul = v => typeof v === 'number';
  function resolve(p, diff, D) {
    const q = Object.assign({}, p, (p.diff && p.diff[diff]) || {});
    if (!q.fixed) {
      const o = (p.diff && p.diff[diff]) || {};
      if (isMul(q.n) && o.n == null && q.type !== 'laser') q.n = Math.max(1, Math.round(q.n * D.n));
      if (isMul(q.speed) && o.speed == null) q.speed *= D.speed;
      if (isMul(q.to) && o.to == null) q.to *= D.speed;
      if (isMul(q.every) && o.every == null) q.every = Math.max(1, Math.round(q.every * D.every));
      if (isMul(q.rest) && o.rest == null) q.rest = Math.round(q.rest * D.every);
    }
    return q;
  }

  class Game {
    constructor(opt) {
      const o = this.opt = Object.assign({ difficulty: 'normal', seed: 1, w: 480, h: 640, cap: 4096 }, opt);
      if (!o.stage) throw new Error('stage is required');
      if (!DIFFICULTY[o.difficulty]) throw new Error('unknown difficulty: ' + o.difficulty);
      this.W = o.w; this.H = o.h; this.D = DIFFICULTY[o.difficulty];
      this.stage = o.stage; this.seed = o.seed >>> 0; this.rng = makeRng(this.seed);
      this.bullets = new BulletPool(o.cap); this.lasers = []; this.scripts = [];
      this.shots = []; this.enemies = []; this.emitters = []; this.boss = null;
      this.events = []; this.tick = 0; this.over = false; this.cleared = false;
      this.score = 0; this.graze = 0; this.misses = 0; this.bombsUsed = 0; this.captured = 0; this.kills = 0;
      this.player = { x: this.W / 2, y: this.H * 0.85, lives: o.lives || this.D.lives, bombs: this.D.bombs, inv: 90, dying: 0,
        focus: false, shooting: false, bomb: 0, bx: 0, by: 0, shotT: 0, vx: 0 };
      this.log = []; this.section = -1; this.sectionT = 0; this.wave = 0; this.wait = 0;
      this._scriptCache = new Map(); this._resolved = new Map(); this._splits = [];
      if (o.practice) { this.section = o.practice.section - 1; }
      this._nextSection();
    }
    emit(type, data) { this.events.push(Object.assign({ type }, data)); }

    // ----- patterns -----
    _script(then) {
      let id = this._scriptCache.get(then);
      if (id != null) return id;
      const sp = this.D.speed;
      const ops = then.map(op => {
        const q = Object.assign({}, op);
        if (q.speed != null) q.speed *= sp;
        if (q.to != null) q.to *= sp;
        if (q.color) q.colorId = COLORS.indexOf(q.color);
        if (q.shape) { q.shapeId = SHAPE_NAMES.indexOf(q.shape); q.hit = SHAPES[q.shape].hit; }
        return q;
      }).sort((a, b) => a.at - b.at);
      id = this.scripts.push(ops) - 1; this._scriptCache.set(then, id);
      return id;
    }
    _add(p, owner) {
      if (Array.isArray(p)) { for (const q of p) this._add(q, owner); return; }
      if (p.type === 'combo') { for (const q of p.list) this._add(q, owner); return; }
      if (!TYPES[p.type]) throw new Error('unknown pattern type: ' + p.type);
      this.emitters.push({ p: resolve(p, this.opt.difficulty, this.D), owner, t: 0, k: 0, b: 0, next: p.start || 0 });
      if (p.mirror) {
        const m = Object.assign({}, p, { mirror: false });
        if (p.at) m.at = [-p.at[0], p.at[1]];
        if (p.spin) m.spin = -p.spin; if (p.spin2) m.spin2 = -p.spin2; if (p.curve) m.curve = -p.curve;
        if (p.angle != null) m.angle = 180 - p.angle; if (p.sweep) m.sweep = -p.sweep;
        this.emitters.push({ p: resolve(m, this.opt.difficulty, this.D), owner, t: 0, k: 0, b: 0, next: p.start || 0 });
      }
    }
    _fire(p, x, y, k, angle0, near) {
      const P = this.player, b = p.bullet || {};
      near = p.minDist == null ? (near == null ? 44 : near) : p.minDist;   // ザコは近すぎると撃たない(ボスは撃つ)
      const name = b.shape || 'bead', shape = SHAPE_NAMES.indexOf(name);
      if (shape < 0) throw new Error('unknown bullet shape: ' + name);
      const col = Array.isArray(b.color) ? b.color[k % b.color.length] : (b.color || 'sakura');
      const o = { shape, color: COLORS.indexOf(col), r: b.r || SHAPES[name].hit, to: p.to, accel: p.accel,
        curve: (p.curve || 0) * DEG * (p.alt && k % 2 ? -1 : 1), script: p.then ? this._script(p.then) : -1 };
      if (o.color < 0) throw new Error('unknown color: ' + col);
      const layers = p.layers || 1, ls = p.layerSpeed == null ? 0.4 : p.layerSpeed;
      const spots = p.orbit ? p.orbit.n || 1 : 1;
      for (let j = 0; j < spots; j++) {
        let ox = x, oy = y;
        if (p.orbit) {
          const th = (j * 360 / spots + (p.orbit.speed || 0) * k + (p.orbit.angle || 0)) * DEG;
          ox += cos(th) * p.orbit.r; oy += sin(th) * p.orbit.r;
        }
        const dx = P.x - ox, dy = P.y - oy;
        if (dx * dx + dy * dy < near * near && p.type !== 'laser') continue;
        const aim = atan2(dy, dx) / DEG;
        const base = (p.aim ? aim : 0) + (p.angle || 0) + (angle0 || 0) + (p.spin || 0) * k + (p.spin2 || 0) * k * k / 2;
        const c = { k, x: ox, y: oy, aim, base, rng: this.rng, W: this.W, H: this.H, owner: null,
          laser: (deg, q) => this._laser(ox, oy, deg, q, o.color) };
        const jit = p.jitter && p.type !== 'rain' ? p.jitter : 0;
        TYPES[p.type]((deg, sp, e) => {
          if (jit) deg += this.rng.range(-jit, jit);
          for (let l = 0; l < layers; l++)
            this.bullets.add(e && e.x != null ? e.x : ox, e && e.y != null ? e.y : oy, deg * DEG, sp + l * ls,
              p.layers && p.to != null ? Object.assign({}, o, { to: p.to + l * ls }) : o);
        }, p, c);
      }
      this.emit('fire', { x, y, kind: p.type });
    }
    _laser(x, y, deg, p, color) {
      if (this.lasers.length >= 48) return;
      this.lasers.push({ x, y, a: deg * DEG, av: (p.sweep || 0) * DEG, len: p.length || 900, w: p.width || 14,
        warn: p.warn == null ? 60 : p.warn, live: p.live || 60, t: 0, color, graze: 0 });
      this.emit('laser', { x, y });
    }
    _emitters() {
      let w = 0; const E = this.emitters;
      for (let i = 0; i < E.length; i++) {
        const e = E[i];
        if (e.owner && e.owner.dead) continue;
        const p = e.p;
        if (e.t >= e.next && (p.times == null || e.k < p.times)) {
          const at = p.at || [0, 0];
          const ox = p.pos ? p.pos[0] : e.owner.x + at[0], oy = p.pos ? p.pos[1] : e.owner.y + at[1];
          if (oy < this.H * 0.8 || p.pos) this._fire(p, ox, oy, e.k, 0, e.owner && e.owner === this.boss ? 0 : 44);
          e.k++; e.b++;
          if (p.burst && e.b >= p.burst) { e.b = 0; e.next = e.t + (p.rest || 60); }
          else e.next = e.t + (p.every || 60);
        }
        e.t++;
        E[w++] = e;
      }
      E.length = w;
    }
    /* 型を 1 回だけ撃つ(試しやゲーム側の演出から) / fire a pattern once */
    fireOnce(p, x, y) { this._fire(resolve(p, this.opt.difficulty, this.D), x, y, 0, 0); }

    // ----- stage -----
    _nextSection() {
      this.section++; this.sectionT = 0; this.wave = 0;
      const s = this.stage.sections[this.section];
      if (!s || (this.opt.practice && this.section > this.opt.practice.section)) { this._clear(); return; }
      if (s.kind === 'boss') {
        const d = s.boss, h = d.home || [this.W / 2, 140];
        this.boss = { def: d, x: h[0], y: -90, hx: h[0], hy: h[1], sx: h[0], sy: -90, r: d.r || 28, phase: -1, state: 'enter', t: 0, hp: 1, hpMax: 1,
          time: 0, clean: true, dead: false, hit: 0, hop: null };
        if (this.opt.practice && this.opt.practice.phase != null) this.boss.phase = this.opt.practice.phase - 1;
        this.emit('boss', { boss: d });
      } else this.emit('section', { name: s.name });
    }
    _clear() {
      if (this.over) return;
      this.over = true; this.cleared = true;
      this.score += Math.round((this.player.lives * 100000 + this.player.bombs * 30000) * this.D.score);
      this.emit('clear', {});
    }
    _director() {
      const s = this.stage.sections[this.section]; if (!s || this.over) return;
      if (s.kind === 'boss') return this._boss(this.boss);
      while (this.wave < s.waves.length && s.waves[this.wave].at <= this.sectionT) {
        const w = s.waves[this.wave++];
        for (let i = 0; i < (w.count || 1); i++) this.enemies.push({ w, i, t: -i * (w.gap || 0), x: -99, y: -99, hp: w.hp || 20, dead: false,
          r: w.r || 14, armed: false, hit: 0 });
      }
      this.sectionT++;
      if (this.sectionT > s.length && this.enemies.length === 0 && this.wave >= s.waves.length) this._nextSection();
    }
    _boss(b) {
      const ph = b.def.phases[b.phase]; b.t++; if (b.hit) b.hit--;
      if (b.state === 'enter') {
        const u = Math.min(1, b.t / 80), e = 1 - (1 - u) * (1 - u) * (1 - u);
        b.x = b.sx + (b.hx - b.sx) * e; b.y = b.sy + (b.hy - b.sy) * e;
        if (u >= 1) this._phase(b, b.phase + 1);
        return;
      }
      if (b.state === 'declare') {
        const h = ph.home || [b.hx, b.hy];
        b.x += (h[0] - b.x) * 0.07; b.y += (h[1] - b.y) * 0.07;
        if (b.t >= (ph.name ? 80 : 40)) { b.state = 'fight'; b.t = 0; b.cx = h[0]; b.cy = h[1]; b.hop = null; for (const p of ph.fire) this._add(p, b); }
        return;
      }
      if (b.state === 'fight') {
        const m = ph.move || {};
        if (m.sway) {
          const T = TAU * b.t / (m.period || 360), k = Math.min(1, b.t / 60);
          b.x += (b.cx + sin(T) * m.sway[0] - b.x) * 0.08 * k; b.y += (b.cy + sin(T * 2) * m.sway[1] - b.y) * 0.08 * k;
        } else if (m.hop) {
          if (b.t % m.hop === 0) {
            const A = m.area || [100, 90, this.W - 100, 190];
            b.hop = [this.rng.range(A[0], A[2]), this.rng.range(A[1], A[3])];
          }
          if (b.hop) { b.x += (b.hop[0] - b.x) * 0.06; b.y += (b.hop[1] - b.y) * 0.06; }
        } else { b.x += (b.cx - b.x) * 0.06; b.y += (b.cy - b.y) * 0.06; }
        b.time--;
        if (b.hp <= 0 || b.time <= 0) this._endPhase(b, ph, b.hp <= 0);
        return;
      }
      if (b.state === 'break' && b.t >= 50) {
        const last = b.phase >= b.def.phases.length - 1 || (this.opt.practice && this.opt.practice.phase != null);
        if (!last) this._phase(b, b.phase + 1);
        else {
          b.dead = true; this.boss = null; this.wait = 110;
          if (b.def.reward && !this.opt.practice) {
            this.player.lives += b.def.reward.lives || 0; this.player.bombs += b.def.reward.bombs || 0;
            this.emit('reward', b.def.reward);
          }
          this.emit('bossdown', { x: b.x, y: b.y });
        }
      }
    }
    _phase(b, i) {
      const ph = b.def.phases[i];
      b.phase = i; b.state = 'declare'; b.t = 0; b.clean = true;
      b.hpMax = b.hp = ph.hp; b.time = b.timeMax = Math.round((ph.time || 40) * 60);
      this.emit('phase', { name: ph.name || null, index: i, x: b.x, y: b.y });
    }
    _endPhase(b, ph, killed) {
      this.emitters = this.emitters.filter(e => e.owner !== b);
      this.cancelAll(b.x, b.y);
      let bonus = 0;
      if (ph.name && b.clean && (killed || ph.survive)) {
        bonus = Math.round((ph.bonus || 200000) * (0.4 + 0.6 * Math.max(0, b.time) / b.timeMax) * this.D.score);
        this.score += bonus; this.captured++;
      }
      this.emit('phaseend', { name: ph.name || null, killed, bonus, x: b.x, y: b.y });
      b.state = 'break'; b.t = 0;
    }
    _enemies() {
      let w = 0; const E = this.enemies;
      for (let i = 0; i < E.length; i++) {
        const e = E[i], d = e.w; e.t++; if (e.hit) e.hit--;
        if (e.t < 0) { E[w++] = e; continue; }
        const T = e.t, flip = d.mirror && e.i % 2 ? -1 : 1, off = (d.dx || 0) * e.i;
        const X = v => (flip < 0 ? this.W - v : v) + off * flip;
        const inT = d.inT || 70, hold = d.hold || 0, outT = d.outT || 120;
        if (T <= inT) { const u = T / inT, k = 1 - (1 - u) * (1 - u); e.x = X(d.from[0] + (d.to[0] - d.from[0]) * k); e.y = d.from[1] + (d.to[1] - d.from[1]) * k; }
        else if (T <= inT + hold) { e.x = X(d.to[0]) + sin((T - inT) * 0.03) * 8; e.y = d.to[1]; }
        else { const u = (T - inT - hold) / outT, k = u * u; e.x = X(d.to[0] + (d.exit[0] - d.to[0]) * k) + sin(hold * 0.03) * 8 * (hold ? 1 - k : 0); e.y = d.to[1] + (d.exit[1] - d.to[1]) * k; if (u >= 1) e.dead = true; }
        if (!e.armed && T >= (d.armAt == null ? inT * 0.7 : d.armAt)) { e.armed = true; if (d.fire) this._add(d.fire, e); }
        if (e.dead) continue;
        if (e.hp <= 0) {
          e.dead = true; this.kills++; this.score += Math.round((d.score || 1000) * this.D.score);
          this.emit('kill', { x: e.x, y: e.y, sprite: d.sprite, big: e.r > 20 });
          if (d.clears) this.cancelAll(e.x, e.y);
          continue;
        }
        E[w++] = e;
      }
      E.length = w;
    }
    /* 弾を全部消して点にする / turn every bullet into score */
    cancelAll(x, y) {
      const B = this.bullets, pts = [];
      for (let i = 0; i < B.n; i++) pts.push(B.x[i], B.y[i], B.color[i]);
      this.score += Math.round(B.n * 120 * this.D.score);
      this.emit('cancel', { pts, x, y }); B.n = 0; this.lasers.length = 0;
    }
    _cancelNear(x, y, R) {
      const B = this.bullets, pts = []; let w = 0;
      for (let i = 0; i < B.n; i++) {
        const dx = B.x[i] - x, dy = B.y[i] - y;
        if (dx * dx + dy * dy < R * R) { pts.push(B.x[i], B.y[i], B.color[i]); continue; }
        if (w !== i) B.move(i, w); w++;
      }
      B.n = w;
      if (pts.length) { this.score += Math.round(pts.length / 3 * 60 * this.D.score); this.emit('cancel', { pts, x, y, small: true }); }
    }

    // ----- player -----
    _player(inp) {
      const P = this.player, W = this.W, H = this.H;
      let mx = inp.mx || 0, my = inp.my || 0; const len = Math.sqrt(mx * mx + my * my);
      if (len > PLAYER.maxStep) { mx *= PLAYER.maxStep / len; my *= PLAYER.maxStep / len; }
      P.focus = !!inp.focus; P.shooting = !!inp.shoot && !this.over; P.vx += (mx - P.vx) * 0.25;
      if (P.inv) P.inv--;
      if (!P.dying) { P.x = Math.min(W - 10, Math.max(10, P.x + mx)); P.y = Math.min(H - 14, Math.max(20, P.y + my)); }
      if (inp.bomb && !P.bomb && P.bombs > 0 && !(this.boss && this.boss.state === 'enter')) {
        P.bombs--; P.bomb = 130; P.bx = P.x; P.by = P.y; P.inv = Math.max(P.inv, 190); P.dying = 0; this.bombsUsed++;
        if (this.boss) this.boss.clean = false;
        this.emit('bomb', { x: P.x, y: P.y });
      }
      if (P.bomb) {
        P.bomb--; const R = Math.min(720, (130 - P.bomb) * 9);
        this._cancelNear(P.bx, P.by, R); if (R > 260) this.lasers.length = 0;
        for (const e of this.enemies) if (e.t > 0 && dist(e.x - P.bx, e.y - P.by) < R) e.hp -= 3;
        if (this.boss && this.boss.state === 'fight' && !this.opt.immortalBoss) { this.boss.hp -= this.boss.hpMax * 0.0016; this.boss.hit = 3; }
      }
      if (P.dying && --P.dying === 0) this._miss();
      if (P.shooting && P.shotT <= 0 && !P.dying) {
        P.shotT = 4; const S = this.shots;
        if (S.length < 160) {
          const f = P.focus;
          S.push({ x: P.x - 6, y: P.y - 14, vx: 0, vy: -15, d: 6, k: 0 }, { x: P.x + 6, y: P.y - 14, vx: 0, vy: -15, d: 6, k: 0 });
          const o = f ? 14 : 20, v = f ? 0 : 1.5;
          S.push({ x: P.x - o, y: P.y - 4, vx: -v, vy: -14, d: f ? 5 : 4, k: 1 }, { x: P.x + o, y: P.y - 4, vx: v, vy: -14, d: f ? 5 : 4, k: 1 });
          if (!f) S.push({ x: P.x - o, y: P.y, vx: -3.4, vy: -13, d: 3, k: 1 }, { x: P.x + o, y: P.y, vx: 3.4, vy: -13, d: 3, k: 1 });
        }
        this.emit('shot', {});
      }
      P.shotT--;
    }
    _miss() {
      const P = this.player;
      this.misses++; P.lives--; this.emit('miss', { x: P.x, y: P.y });
      this._cancelNear(P.x, P.y, 200); this.lasers.length = 0;
      if (this.boss) this.boss.clean = false;
      if (P.lives <= 0) { this.over = true; this.emit('gameover', {}); return; }
      P.bombs = Math.max(P.bombs, this.D.bombs); P.inv = 170; P.x = this.W / 2; P.y = this.H * 0.88;
    }
    _shots() {
      const S = this.shots, b = this.boss; let w = 0;
      for (let i = 0; i < S.length; i++) {
        const s = S[i]; s.x += s.vx; s.y += s.vy;
        if (s.y < -20 || s.x < -20 || s.x > this.W + 20) continue;
        let hit = false;
        for (const e of this.enemies) {
          if (e.t < 0 || e.hp <= 0) continue;
          const dx = s.x - e.x, dy = s.y - e.y, R = e.r + 7;
          if (dx * dx + dy * dy < R * R) { e.hp -= s.d; e.hit = 3; hit = true; break; }
        }
        if (!hit && b && !b.dead && b.state !== 'enter') {
          const dx = s.x - b.x, dy = s.y - b.y, R = b.r + 8;
          if (dx * dx + dy * dy < R * R) { hit = true; b.hit = 3; if (b.state === 'fight' && !this.opt.immortalBoss) b.hp -= s.d; }
        }
        if (hit) { this.score += 10; this.emit('hit', { x: s.x, y: s.y }); continue; }
        S[w++] = s;
      }
      S.length = w;
    }
    _collide() {
      const P = this.player, B = this.bullets, { x, y, r, age, grazed } = B;
      const safe = P.inv > 0 || P.dying > 0 || this.over || this.opt.ghost; let hit = false, gz = 0;
      for (let i = 0, n = B.n; i < n; i++) {
        const dx = x[i] - P.x, dy = y[i] - P.y, d2 = dx * dx + dy * dy, R = r[i] + PLAYER.graze;
        if (d2 > R * R || age[i] < GRACE) continue;
        const h = r[i] + PLAYER.hit;
        if (d2 < h * h) { hit = true; if (!safe) { B.age[i] = 9999; } }
        else if (!grazed[i] && !P.dying) { grazed[i] = 1; gz++; this.emit('graze', { x: (x[i] + P.x) / 2, y: (y[i] + P.y) / 2 }); }
      }
      for (const L of this.lasers) {
        if (L.t < L.warn || L.t > L.warn + L.live) continue;
        const d = laserDist(L, P.x, P.y), h = L.w * 0.34 + PLAYER.hit;
        if (d < h) hit = true;
        else if (d < h + 16 && --L.graze <= 0) { L.graze = 8; gz++; this.emit('graze', { x: P.x, y: P.y }); }
      }
      if (gz && !this.over) { this.graze += gz; this.score += Math.round(gz * 500 * this.D.score); }
      if (this.boss && !this.boss.dead && this.boss.state === 'fight' && dist(this.boss.x - P.x, this.boss.y - P.y) < this.boss.r) hit = true;
      this.touched = hit;                     // 無敵でも「触れたか」は残す(検査で使う)
      if (hit && !safe) { P.dying = PLAYER.deathBomb; this.emit('struck', { x: P.x, y: P.y }); }
    }

    /* 1/60 秒進める。input = { mx, my, focus, shoot, bomb } */
    step(input) {
      this.events.length = 0;
      if (this.over) return this;
      const q = quantize(input || {});
      this._record(q); this.tick++;
      if (this.wait > 0 && --this.wait === 0) this._nextSection();
      if (this.wait === 0) this._director();
      this._enemies(); this._emitters();
      const P = this.player;
      this._splits.length = 0;
      this.bullets.step(this.W, this.H, P.x, P.y, this.scripts, (s, x, y, a) => this._splits.push(s, x, y, a));
      for (let i = 0; i < this._splits.length; i += 4) {
        const s = this._splits[i]; let r = this._resolved.get(s);
        if (!r) { r = resolve(s, this.opt.difficulty, this.D); this._resolved.set(s, r); }
        this._fire(r, this._splits[i + 1], this._splits[i + 2], 0, r.follow ? this._splits[i + 3] / DEG : 0);
      }
      let w = 0;
      for (const L of this.lasers) { L.t++; if (L.t >= L.warn * 0.7) L.a += L.av; if (L.t <= L.warn + L.live + 12) this.lasers[w++] = L; }
      this.lasers.length = w;
      this._player(q); this._shots(); this._collide();
      return this;
    }

    // ----- replay -----
    _record(q) {
      const f = (q.focus ? 1 : 0) | (q.shoot ? 2 : 0) | (q.bomb ? 4 : 0), a = Math.round(q.mx * 8), b = Math.round(q.my * 8);
      const L = this.log, e = L[L.length - 1];
      if (e && e[1] === a && e[2] === b && e[3] === f) e[0]++; else L.push([1, a, b, f]);
    }
    replay() {
      return { v: 1, stage: this.stage.id, difficulty: this.opt.difficulty, seed: this.seed, practice: this.opt.practice || null,
        score: this.score, ticks: this.tick, inputs: this.log.map(e => e.slice()) };
    }
  }
  function quantize(i) {
    return { mx: Math.round((i.mx || 0) * 8) / 8, my: Math.round((i.my || 0) * 8) / 8, focus: !!i.focus, shoot: !!i.shoot, bomb: !!i.bomb };
  }
  function laserDist(L, px, py) {
    const c = cos(L.a), s = sin(L.a), dx = px - L.x, dy = py - L.y;
    const t = Math.max(0, Math.min(L.len, dx * c + dy * s));
    return Math.sqrt((dx - c * t) ** 2 + (dy - s * t) ** 2);
  }
  /* リプレイの入力を 1 step ずつ取り出す / next() returns the input for each step, null at the end */
  function replayReader(rep) {
    let i = 0, n = 0;
    return { next() {
      if (i >= rep.inputs.length) return null;
      const e = rep.inputs[i]; if (++n >= e[0]) { i++; n = 0; }
      return { mx: e[1] / 8, my: e[2] / 8, focus: !!(e[3] & 1), shoot: !!(e[3] & 2), bomb: !!(e[3] & 4) };
    } };
  }
  /* キーの向き(-1/0/1)から 1 step の移動量へ。斜めは速くならない */
  function moveFromKeys(dx, dy, focus) {
    const v = focus ? PLAYER.slow : PLAYER.fast, k = dx && dy ? 0.70710678 : 1;
    return { mx: dx * v * k, my: dy * v * k };
  }

  return { createGame: o => new Game(o), Game, BulletPool, definePattern, TYPES, SHAPES, SHAPE_NAMES, COLORS, DIFFICULTY, PLAYER, GRACE,
    makeRng, replayReader, moveFromKeys, laserDist, math: { sin, cos, atan2 } };
});
