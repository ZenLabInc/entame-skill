/* chain-puzzle-kit / cpk-juice.js — the "feels good" parts, each with its own strength number (MIT)
 * 気持ちよさの部品。どれも独立していて、強さを数で決められる(0 = 無し、1 = 標準、2 = 強め)。
 *
 *   var juice = new CPK.Juice({ tame: 1, squash: 1, pitch: 1, numbers: 1, shake: 1, stop: 1, volume: 0.6 });
 *   var gameDt = juice.step(dtMs);        // 止め(ヒットストップ)の間は 0 が返る。ゲームにはこの値を渡す
 *   juice.squash(key, 0.3);               // つぶれと伸び(ばね)。描くとき juice.scale(key) → { sx, sy }
 *   CPK.Juice.tameCurve(p, k);            // 消える前のため。p = 0..1 → 大きさの倍率
 *   juice.note(n);                        // 連鎖ごとに上がる音(n = 0, 1, 2, ...)
 *   juice.number(x, y, '+120', opts);     // 数字が飛ぶ。juice.drawNumbers(ctx)
 *   juice.shake(4); juice.offset();       // 軽い揺れ
 *   juice.stop(60);                       // 止め(ms)
 *   juice.chain(n, x, y, opts);           // 上を連鎖の数に合わせてまとめて鳴らす
 */
(function (root) {
  'use strict';
  var CPK = root.CPK || (root.CPK = {});

  function Juice(k) {
    this.k = { tame: 1, squash: 1, pitch: 1, numbers: 1, shake: 1, stop: 1, particles: 1, volume: 0.6 };
    for (var key in k) this.k[key] = k[key];
    this.t = 0; this.stopLeft = 0; this.amp = 0; this.ox = 0; this.oy = 0;
    this.springs = new Map(); this.nums = []; this.sparks = []; this.rings = [];
    this.ac = null; this.master = null; this.muted = false; this.lastThud = 0;
    this.font = 'bold {px}px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", Georgia, serif';
    this.ink = '#3b2a24'; this.paper = '#fffaf0';
  }

  /* 消える前のため: 0..0.55 で少し縮み、最後にふくらむ。k は強さ */
  Juice.tameCurve = function (p, k) {
    if (k == null) k = 1;
    if (p <= 0) return 1;
    if (p < 0.55) return 1 - 0.13 * k * Math.sin(Math.PI * p / 0.55);
    var q = Math.min(1, (p - 0.55) / 0.45);
    return 1 + 0.24 * k * q * q;
  };

  var P = Juice.prototype;

  /* advance effects with real time; returns the time the game should advance (0 while stopped) */
  P.step = function (dt) {
    var s = dt / 1000, self = this;
    this.t += dt;
    this.amp *= Math.exp(-dt / 110);
    if (this.amp < 0.05) this.amp = 0;
    this.ox = this.amp * Math.sin(this.t * 0.083) * Math.cos(this.t * 0.031);
    this.oy = this.amp * Math.cos(this.t * 0.097);
    this.springs.forEach(function (sp, key) {
      var n = Math.max(1, Math.ceil(s / 0.008)), h = s / n;
      for (var i = 0; i < n; i++) { sp.v += (-520 * sp.x - 24 * sp.v) * h; sp.x += sp.v * h; }
      if (Math.abs(sp.x) < 0.002 && Math.abs(sp.v) < 0.02) self.springs.delete(key);
    });
    var i, o;
    for (i = this.nums.length - 1; i >= 0; i--) { o = this.nums[i]; o.t += dt; if (o.t >= o.life) this.nums.splice(i, 1); }
    for (i = this.sparks.length - 1; i >= 0; i--) {
      o = this.sparks[i]; o.t += dt;
      if (o.t >= o.life) { this.sparks.splice(i, 1); continue; }
      o.vy += o.g * s; o.vx *= 1 - 1.6 * s; o.x += o.vx * s; o.y += o.vy * s; o.rot += o.vr * s;
    }
    for (i = this.rings.length - 1; i >= 0; i--) { o = this.rings[i]; o.t += dt; if (o.t >= o.life) this.rings.splice(i, 1); }
    if (this.stopLeft > 0) { this.stopLeft -= dt; return 0; }
    return dt;
  };

  /* ---- 止め hit stop ---- */
  P.stop = function (ms) { ms *= this.k.stop; if (ms > this.stopLeft) this.stopLeft = Math.min(ms, 220); };
  /* ---- 揺れ shake ---- */
  P.shake = function (px) { px *= this.k.shake; if (px > this.amp) this.amp = Math.min(px, 14); };
  P.offset = function () { return { x: this.ox, y: this.oy }; };

  /* ---- つぶれと伸び squash & stretch (spring). amount > 0 = つぶれる(横に広がる) ---- */
  P.squash = function (key, amount) {
    if (!this.k.squash) return;
    var sp = this.springs.get(key);
    if (!sp) { sp = { x: 0, v: 0 }; this.springs.set(key, sp); }
    sp.x = CPK.clamp(sp.x + amount * this.k.squash, -0.45, 0.45);
  };
  P.scale = function (key) {
    var sp = this.springs.get(key);
    if (!sp) return ONE;
    var x = sp.x;
    return { sx: 1 + x, sy: 1 - x * 0.85 };
  };
  var ONE = { sx: 1, sy: 1 };

  /* ---- 数字の飛び方 flying numbers ---- */
  P.number = function (x, y, text, o) {
    if (!this.k.numbers) return;
    o = o || {};
    this.nums.push({ x: x, y: y, text: String(text), size: (o.size || 22) * (0.75 + 0.25 * this.k.numbers), color: o.color || this.ink, t: -(o.delay || 0), life: o.life || 900, rise: (o.rise == null ? 46 : o.rise) * this.k.numbers, tilt: o.tilt || 0 });
    if (this.nums.length > 40) this.nums.shift();
  };
  P.drawNumbers = function (ctx) {
    for (var i = 0; i < this.nums.length; i++) {
      var o = this.nums[i]; if (o.t < 0) continue;
      var p = o.t / o.life, pop = p < 0.16 ? 0.5 + 0.8 * Math.sin(p / 0.16 * Math.PI / 2) : 1.3 - 0.3 * Math.min(1, (p - 0.16) / 0.14);
      var a = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1, y = o.y - o.rise * (1 - Math.pow(1 - p, 3));
      ctx.save();
      ctx.globalAlpha = a; ctx.translate(o.x, y); ctx.rotate(o.tilt * (1 - p)); ctx.scale(pop, pop);
      ctx.font = this.font.replace('{px}', Math.round(o.size)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, o.size * 0.22); ctx.strokeStyle = this.paper; ctx.strokeText(o.text, 0, 0);
      ctx.fillStyle = o.color; ctx.fillText(o.text, 0, 0);
      ctx.restore();
    }
  };

  /* ---- かけら particles ---- */
  P.burst = function (x, y, o) {
    o = o || {};
    var n = Math.round((o.count || 8) * this.k.particles), sp = o.speed || 140;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = sp * (0.35 + Math.random() * 0.8);
      this.sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, g: o.gravity == null ? 520 : o.gravity, t: 0, life: (o.life || 520) * (0.7 + Math.random() * 0.6), size: (o.size || 5) * (0.6 + Math.random() * 0.8), color: o.color || '#fff', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, petal: !!o.petal });
    }
    if (this.sparks.length > 400) this.sparks.splice(0, this.sparks.length - 400);
  };
  P.ring = function (x, y, r, color) { if (this.k.particles) this.rings.push({ x: x, y: y, r: r, color: color || '#fff', t: 0, life: 380 }); };
  P.drawSparks = function (ctx) {
    var i, o, p;
    for (i = 0; i < this.rings.length; i++) {
      o = this.rings[i]; p = o.t / o.life;
      ctx.globalAlpha = (1 - p) * 0.7; ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(1, o.r * 0.12 * (1 - p));
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (0.6 + 0.9 * (1 - Math.pow(1 - p, 3))), 0, 6.283); ctx.stroke();
    }
    for (i = 0; i < this.sparks.length; i++) {
      o = this.sparks[i]; p = o.t / o.life;
      ctx.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1; ctx.fillStyle = o.color;
      if (o.petal) { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot); ctx.beginPath(); ctx.ellipse(0, 0, o.size, o.size * 0.55, 0, 0, 6.283); ctx.fill(); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(o.x, o.y, o.size * (1 - p * 0.5), 0, 6.283); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  };

  /* ---- 音 sound (Web Audio で合成。音のファイルは要らない) ---- */
  P.unlock = function () {
    if (this.ac || this.muted) { if (this.ac && this.ac.state === 'suspended') this.ac.resume(); return; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      this.ac = new AC(); this.master = this.ac.createGain(); this.master.gain.value = this.k.volume;
      var comp = this.ac.createDynamicsCompressor(); this.master.connect(comp); comp.connect(this.ac.destination);
    } catch (e) { this.ac = null; }
  };
  P.setVolume = function (v) { this.k.volume = v; if (this.master) this.master.gain.value = v; };
  P._tone = function (freq, dur, type, gain, when, slideTo) {
    if (!this.ac || this.muted || this.k.volume <= 0) return;
    var ac = this.ac, t = ac.currentTime + (when || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  };
  var SCALE = [0, 2, 5, 7, 9];       // 陽音階(日本の五音) yo scale
  /* 連鎖ごとに上がる音。n = 0 から。pitch の強さで上がり幅が変わる */
  P.note = function (n, o) {
    o = o || {};
    var idx = Math.max(0, Math.min(16, Math.round(n * this.k.pitch))), semi = 12 * Math.floor(idx / 5) + SCALE[idx % 5];
    var f = (o.base || 392) * Math.pow(2, semi / 12), g = o.gain || 0.3;
    this._tone(f, 0.34, 'triangle', g, o.when);
    this._tone(f * 2, 0.16, 'sine', g * 0.45, o.when);
    this._tone(f * 3.01, 0.07, 'sine', g * 0.15, o.when);
  };
  P.tick = function (f, gain) { this._tone(f || 950, 0.045, 'sine', gain || 0.12); };
  P.thud = function (power) {
    if (this.t - this.lastThud < 45) return; this.lastThud = this.t;
    var p = CPK.clamp(power == null ? 0.5 : power, 0.05, 1);
    this._tone(150 - 40 * p, 0.13, 'sine', 0.12 + 0.3 * p, 0, 55);
  };
  P.fanfare = function () { for (var i = 0; i < 5; i++) this.note(i * 2 + 2, { when: i * 0.09, gain: 0.26 }); };
  P.fail = function () { this._tone(330, 0.3, 'triangle', 0.22, 0, 247); this._tone(220, 0.5, 'triangle', 0.22, 0.25, 147); };

  /* ---- まとめ: n 連鎖目の気持ちよさ ---- */
  P.chain = function (n, x, y, o) {
    o = o || {};
    this.note(n - 1);
    this.stop(26 + 13 * Math.min(n, 8));
    if (n >= 2) this.shake(1.2 + 1.1 * Math.min(n, 8));
    if (o.color) { this.burst(x, y, { color: o.color, count: 6 + 2 * Math.min(n, 6), petal: true, size: o.size || 5 }); this.ring(x, y, o.radius || 30, o.color); }
    if (o.points) this.number(x, y, '+' + o.points, { size: 17 + Math.min(n, 8) * 2 });
    if (n >= 2 && o.label) this.number(x, y - 30, n + ' ' + o.label, { size: 22 + Math.min(n, 8) * 2.6, color: o.accent || '#c8402d', life: 900, rise: 60, tilt: -0.08 });
  };

  CPK.Juice = Juice;
  if (typeof module !== 'undefined' && module.exports) module.exports = CPK;
})(typeof globalThis !== 'undefined' ? globalThis : this);
