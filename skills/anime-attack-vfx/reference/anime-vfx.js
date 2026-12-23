/*! anime-vfx.js v1.0.0 — hand-drawn style 2D attack effects in plain Canvas 2D. MIT License.
 *  https://entame-skill.jp  (skill: anime-attack-vfx)
 *  日本のアニメ・格闘ゲーム・RPG の「技の演出」を、コードだけで描く。依存なし。
 */
(function (root) {
'use strict';

var TAU = Math.PI * 2, DEG = Math.PI / 180, KOMA = 24; // 1 koma = 1/24 s

// ───────────────────────── 乱数 / seeded random ─────────────────────────
function mulberry(a) {
  a >>>= 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0; var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function mix(a, b) {
  a = Math.imul((a ^ (b + 0x9E3779B9 + (a << 6) + (a >>> 2))) >>> 0, 0x85EBCA6B);
  a ^= a >>> 13; a = Math.imul(a, 0xC2B2AE35);
  return (a ^ (a >>> 16)) >>> 0;
}
// r() 0..1 / r(a) 0..a / r(a,b) a..b / r.pm(a) -a..a / r.i(n) 0..n-1 / r.s() ±1
function Rand(seed) {
  var f = mulberry(seed);
  var r = function (a, b) { return a === undefined ? f() : b === undefined ? f() * a : a + f() * (b - a); };
  r.pm = function (a) { return (f() * 2 - 1) * a; };
  r.i = function (n) { return Math.floor(f() * n); };
  r.s = function () { return f() < 0.5 ? -1 : 1; };
  return r;
}

// ───────────────────────── 数式 / math ─────────────────────────
function clamp(v, a, b) { return v < (a === undefined ? 0 : a) ? (a === undefined ? 0 : a) : v > (b === undefined ? 1 : b) ? (b === undefined ? 1 : b) : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function eo(t) { t = clamp(t); return 1 - (1 - t) * (1 - t) * (1 - t); }          // ease-out
function ei(t) { t = clamp(t); return t * t * t; }                                // ease-in
function eio(t) { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function back(t) { t = clamp(t); var c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } // overshoot
function fract(v) { return v - Math.floor(v); }

// ───────────────────────── 形 / shapes ─────────────────────────
// 点の列を、なめらかな閉じた形にする。同じ点を 2 回続けると、そこが尖る(先細りの先に使う)
// Smooth closed path. Repeat a point twice to make a sharp tip.
function pathSmooth(c, pts) {
  var n = pts.length; if (n < 3) return;
  var a = pts[n - 1], b = pts[0];
  c.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  for (var i = 0; i < n; i++) {
    var p = pts[i], q = pts[(i + 1) % n];
    c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  c.closePath();
}
function pathPoly(c, pts) {
  var n = pts.length; if (n < 3) return;
  c.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < n; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
}
function fillPts(c, pts, col, smooth) {
  if (!pts || pts.length < 3) return;
  c.beginPath(); (smooth ? pathSmooth : pathPoly)(c, pts); c.fillStyle = col; c.fill();
}
// 背骨の点と太さの式から、先細りの帯を作る / tapered ribbon from a spine and a half-width function
function ribbon(sp, wf) {
  var L = [], Rr = [], n = sp.length;
  for (var i = 0; i < n; i++) {
    var a = sp[Math.max(0, i - 1)], b = sp[Math.min(n - 1, i + 1)];
    var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy) || 1;
    var w = wf(i / (n - 1), i);
    L.push([sp[i][0] - dy / d * w, sp[i][1] + dx / d * w]);
    Rr.push([sp[i][0] + dy / d * w, sp[i][1] - dx / d * w]);
  }
  return L.concat(Rr.reverse());
}
// 三日月(弧の帯)。bias 1 で外側に、0 で内側に厚みが付く / crescent band along an arc
function crescent(R, a0, a1, wf, bias, n) {
  n = n || 18; var out = [], inn = [];
  for (var i = 0; i <= n; i++) {
    var u = i / n, a = a0 + (a1 - a0) * u, w = wf(u);
    var ro = R + w * bias, ri = R - w * (1 - bias), ca = Math.cos(a), sa = Math.sin(a);
    out.push([ca * ro, sa * ro]); inn.push([ca * ri, sa * ri]);
  }
  return out.concat(inn.reverse());
}
// とげの星 / spiky star. rf(i) は i 番目のとげの長さ
function star(n, r0, rf, rot) {
  var pts = [];
  for (var i = 0; i < n; i++) {
    var a = rot + i / n * TAU, b = a + TAU / n / 2, r1 = rf(i);
    pts.push([Math.cos(a) * r1, Math.sin(a) * r1]);
    pts.push([Math.cos(b) * r0, Math.sin(b) * r0]);
  }
  return pts;
}
// 細いかけら(ひし形)/ thin sliver pointing along ang
function sliver(c, x, y, ang, len, w, col) {
  var ca = Math.cos(ang), sa = Math.sin(ang), mx = x + ca * len * 0.3, my = y + sa * len * 0.3;
  c.beginPath();
  c.moveTo(x - ca * len * 0.5, y - sa * len * 0.5);
  c.lineTo(mx - sa * w, my + ca * w);
  c.lineTo(x + ca * len * 0.5, y + sa * len * 0.5);
  c.lineTo(mx + sa * w, my - ca * w);
  c.closePath(); c.fillStyle = col; c.fill();
}
// でこぼこの丸(パスに足すだけ)/ lumpy circle sub-path
function lump(c, x, y, r, rb, n) {
  n = n || 9; var pts = [], a0 = rb() * TAU;
  for (var i = 0; i < n; i++) {
    var a = a0 + i / n * TAU, rr = r * (0.9 + rb() * 0.2);
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  pathSmooth(c, pts);
}
function disc(c, x, y, r, col) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fillStyle = col; c.fill(); }
// 穴で食い破る(煙や墨が消えるとき)。このあと描くものが、穴の外だけに出る。c.save()/restore() で囲むこと
// Erosion: after this, drawing only appears outside the holes. Wrap in save()/restore().
function erode(c, holes, rb) {
  for (var i = 0; i < holes.length; i++) {
    var h = holes[i]; if (h[2] <= 0.5) continue;
    c.beginPath(); c.rect(-4000, -4000, 8000, 8000); lump(c, h[0], h[1], h[2], rb, 8); c.clip('evenodd');
  }
}
// 炎の形:下が丸く、上に尖った舌が何本か立つ / flame silhouette: round base, pointed licks on top
function flameBlob(rb, w, h, tips, sway) {
  var pts = [], i;
  pts.push([-w * 0.32, h * 0.04]); pts.push([-w * 0.54, -h * 0.1]); pts.push([-w * 0.5, -h * 0.3]);
  for (i = 0; i < tips; i++) {
    var u = (i + 0.5) / tips, mid = 1 - Math.abs(u - 0.5) * 2;
    var x = lerp(-w * 0.42, w * 0.42, u) + rb.pm(w * 0.06);
    var hh = h * (0.42 + 0.58 * Math.pow(mid, 0.7)) * (0.8 + rb() * 0.28);
    var curl = (rb() < 0.5 ? -1 : 1) * w * 0.09, sx = sway * hh;
    if (i > 0) pts.push([x - w * 0.42 / tips + sx * 0.4, -hh * (0.36 + rb() * 0.16)]);   // 谷 / valley
    pts.push([x - curl + sx * 0.6, -hh * 0.72]);
    pts.push([x + curl + sx, -hh]); pts.push([x + curl + sx, -hh]);                      // 尖った先 / sharp tip
    pts.push([x + w * 0.5 / tips + sx * 0.5, -hh * 0.6]);
  }
  pts.push([w * 0.5, -h * 0.3]); pts.push([w * 0.54, -h * 0.1]); pts.push([w * 0.32, h * 0.04]); pts.push([0, h * 0.09]);
  return pts;
}

// ───────────────────────── 属性の色 / element palettes ─────────────────────────
// dark(影)・main(基本)・light(明るい面)・core(芯の白)の 3〜4 階調。煙は s1〜s3
var ELEMENTS = {
  plain:   { dark: '#8a93a8', main: '#e3e9f2', light: '#ffffff', core: '#ffffff', ja: '無', en: 'Plain' },
  fire:    { dark: '#d7301a', main: '#ff8a1c', light: '#ffd640', core: '#fff7dc', ja: '炎', en: 'Fire' },
  thunder: { dark: '#f0a400', main: '#ffe24a', light: '#fff9b0', core: '#ffffff', ja: '雷', en: 'Thunder' },
  ice:     { dark: '#3d7ed2', main: '#8fd2f6', light: '#d8f3ff', core: '#ffffff', ja: '氷', en: 'Ice' },
  water:   { dark: '#1a5cc4', main: '#2f9cea', light: '#92def9', core: '#f2fdff', ja: '水', en: 'Water' },
  wind:    { dark: '#2c9a6c', main: '#7ddc9e', light: '#d6f7d0', core: '#fbfff2', ja: '風', en: 'Wind' },
  light:   { dark: '#e8a11c', main: '#ffe57a', light: '#fff6c4', core: '#ffffff', ja: '光', en: 'Light' },
  dark:    { dark: '#17101c', main: '#3d1f47', light: '#c22f5c', core: '#ffd3de', ja: '闇', en: 'Dark' },
  earth:   { dark: '#5c3b20', main: '#aa753a', light: '#e2ba72', core: '#fff1d2', ja: '土', en: 'Earth' },
  sakura:  { dark: '#d9578a', main: '#ff9dbd', light: '#ffd5e2', core: '#fff7f9', ja: '桜', en: 'Sakura' },
  sumi:    { dark: '#111114', main: '#1d1d22', light: '#6d6d74', core: '#f1ede2', ja: '墨', en: 'Ink' }
};
var SMOKE = { s1: '#3a3136', s2: '#6b5c5b', s3: '#a39184' };
var MONO1 = { dark: '#000', main: '#000', light: '#fff', core: '#fff', s1: '#000', s2: '#000', s3: '#fff', ink: '#000', paper: '#fff' }; // 白地に黒
var MONO2 = { dark: '#fff', main: '#fff', light: '#000', core: '#000', s1: '#fff', s2: '#fff', s3: '#000', ink: '#fff', paper: '#000' }; // 黒地に白
function palette(el) {
  var b = typeof el === 'string' ? (ELEMENTS[el] || ELEMENTS.plain) : (el || ELEMENTS.plain);
  if (b._p) return b._p;
  var p = { dark: b.dark, main: b.main, light: b.light || b.main, core: b.core || '#fff',
            s1: b.s1 || SMOKE.s1, s2: b.s2 || SMOKE.s2, s3: b.s3 || SMOKE.s3, ink: b.ink || '#0d0d12', paper: '#fff' };
  try { Object.defineProperty(b, '_p', { value: p, enumerable: false }); } catch (e) {}
  return p;
}

// ───────────────────────── 舞台 / stage ─────────────────────────
var FX = {};      // 部品の表 / effect registry
var MOVES = {};   // 技の表 / move registry

function Stage(o) {
  o = o || {};
  this.w = o.width || (o.canvas && o.canvas.width) || 1280;
  this.h = o.height || (o.canvas && o.canvas.height) || 720;
  this.seed = (o.seed === undefined ? 1 : o.seed) >>> 0;
  this.step = o.step || 2;                 // コマ打ち:1・2・3 / animate on 1s, 2s, 3s
  this.element = o.element || 'plain';
  this.impactScene = o.impactScene || 'filter'; // 'filter'(下の絵を白黒に)・'fill'(塗りつぶす)・'none'
  this.screenFx = o.screenFx !== false;    // false で揺れ・白黒コマ・集中線・白い光を描かない(書き出し用)
  this.onEvent = o.onEvent || null;
  this.budgetMs = o.budgetMs || 4;         // 1 フレームに使ってよい描画時間(60fps の 16.6ms のうち)
  this.Tk = 0; this.RTk = 0;               // 世界の時計・実時間の時計(コマ)/ world clock, real clock (koma)
  this.hitstopK = 0;
  this.list = []; this.pending = []; this.count = 0; this.moveCount = 0;
  this.screen = { shakeX: 0, shakeY: 0, impact: 0, flash: 0, flashColor: '#fff', frozen: false };
  this._st = { n: 0, sum: 0, max: 0, over: 0, last: 0 };
}
Stage.prototype = {
  // 1 行で呼ぶ / one-line call:  vfx.play('slash', { x, y, dir, element, power })
  play: function (name, o) {
    var def = FX[name];
    if (!def) throw new Error('AnimeVFX: unknown effect "' + name + '". Known: ' + Object.keys(FX).join(', '));
    o = o || {};
    var id = this.count++;
    var seed = o.seed !== undefined ? mix(o.seed >>> 0, hashStr(name)) : mix(mix(this.seed, id), hashStr(name));
    var power = o.power === undefined ? 1 : o.power;
    var inst = {
      name: name, def: def, o: o, seed: seed, power: power, done: false, stopK: -1,
      real: def.clock === 'real', step: o.step || def.step || 0,
      scale: (o.scale === undefined ? 1 : o.scale) * Math.pow(Math.max(0.05, power), 0.4),
      dir: (o.dir || 0) * DEG, pal: palette(o.element || this.element),
      k0: 0, dur: 0, loop: !!o.loop, started: false
    };
    inst.dur = o.dur || (def.duration ? def.duration(o, inst) : def.dur) || 12;
    inst.k0 = (inst.real ? this.RTk : this.Tk) + (o.delay || 0);
    var st = this;
    inst.stop = function () { if (inst.stopK < 0) inst.stopK = (inst.real ? st.RTk : st.Tk); };
    this.list.push(inst);
    return inst;
  },
  // 技(部品の組み合わせ)を再生する / play a move (a data-defined combination)
  playMove: function (move, o) {
    var def = typeof move === 'string' ? MOVES[move] : move;
    if (!def) throw new Error('AnimeVFX: unknown move "' + move + '". Known: ' + Object.keys(MOVES).join(', '));
    o = o || {};
    var from = o.from || { x: this.w * 0.25, y: this.h * 0.6 }, to = o.to || { x: this.w * 0.7, y: this.h * 0.6 };
    var facing = to.x >= from.x ? 1 : -1;
    var mseed = o.seed !== undefined ? (o.seed >>> 0) : mix(this.seed, 7777 + this.moveCount);
    this.moveCount++;
    var power = o.power === undefined ? 1 : o.power;
    var aim = Math.atan2(to.y - from.y, to.x - from.x) / DEG, dist = Math.sqrt(Math.pow(to.x - from.x, 2) + Math.pow(to.y - from.y, 2));
    var tracks = def.tracks || [], last = 0;
    for (var i = 0; i < tracks.length; i++) {
      var tr = tracks[i], opt = {}, key;
      for (key in tr) if (key !== 't' && key !== 'fx' && key !== 'at' && key !== 'dx' && key !== 'dy' && key !== 'event' && key !== 'pw') opt[key] = tr[key];
      var a = tr.at || 'to', foot = o.foot === undefined ? 70 : o.foot;
      var base = a === 'from' ? from : a === 'to' ? to : a === 'mid' ? { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
        : a === 'toFoot' ? { x: to.x, y: to.y + foot } : a === 'fromFoot' ? { x: from.x, y: from.y + foot }
        : a === 'screen' ? { x: this.w / 2, y: this.h / 2 } : a;
      opt.x = base.x + (tr.dx || 0) * facing; opt.y = base.y + (tr.dy || 0);
      if (tr.dir === 'aim') opt.dir = aim; else if (typeof tr.dir === 'number') opt.dir = facing > 0 ? tr.dir : 180 - tr.dir;
      if (tr.len === 'aim') opt.len = dist - Math.abs(tr.dx || 0);
      if (facing < 0 && tr.flip !== undefined) opt.flip = -tr.flip; else if (facing < 0 && tr.fx && FX[tr.fx] && FX[tr.fx].mirror) opt.flip = -1;
      opt.element = tr.element || o.element || def.element || this.element;
      opt.power = power * (tr.pw === undefined ? 1 : tr.pw);
      opt.seed = mix(mseed, i + 1);
      if (o.step && !tr.step) opt.step = FX[tr.fx] && FX[tr.fx].step === 1 ? 1 : o.step;
      if (o.skip && tr.fx && o.skip[tr.fx]) continue;                 // 例:{ skip: { hitstop: true, impact: true } }
      this.pending.push({ k: this.Tk + (tr.t || 0), fx: tr.fx, event: tr.event, o: opt, move: def });
      last = Math.max(last, tr.t || 0);
    }
    return { name: def.id, lastKoma: last };
  },
  // dt は秒。画面の更新ごとに 1 回 / call once per frame with seconds
  update: function (dt) {
    var dk = (dt === undefined ? 1 / 60 : dt) * KOMA;
    this.RTk += dk;
    if (this.hitstopK > 0) { this.hitstopK -= dk; if (this.hitstopK < 0) { this.Tk -= this.hitstopK; this.hitstopK = 0; } }
    else this.Tk += dk;
    this._sync();
  },
  _sync: function () {
    var i, e = 1e-4;
    // 予約された部品を出す / fire scheduled tracks
    if (this.pending.length) {
      var rest = [];
      for (i = 0; i < this.pending.length; i++) {
        var q = this.pending[i];
        if (q.k <= this.Tk + e) {
          if (q.event) { if (this.onEvent) this.onEvent(q.event, q.o); }
          else {
            var inst = this.play(q.fx, q.o);
            inst.k0 = inst.real ? this.RTk : q.k;   // 予約した時刻にそろえる / align to the scheduled koma
          }
        } else rest.push(q);
      }
      this.pending = rest;
    }
    var s = this.screen; s.shakeX = 0; s.shakeY = 0; s.impact = 0; s.flash = 0;
    var alive = [];
    for (i = 0; i < this.list.length; i++) {
      var it = this.list[i], now = it.real ? this.RTk : this.Tk, K = Math.floor(now - it.k0 + e);
      if (K < 0) { alive.push(it); continue; }
      if (!it.started) { it.started = true; if (it.def.start) it.def.start(it, this); }
      var step = it.step || this.step, k = K - (K % step);
      if (it.loop) {                       // ループ:p を 0.5 で止めたまま、絵だけ描き替え続ける。stop() で残りを流す
        it.k = k; it.kAbs = k;
        if (it.stopK < 0) it.p = Math.min(0.5, k / it.dur);
        else { var sk = Math.floor(now - it.stopK + e); sk -= sk % step; it.p = Math.min(0.5, (it.stopK - it.k0) / it.dur) + sk / it.dur; if (it.p >= 1) { it.done = true; continue; } }
      } else { if (K >= it.dur) { it.done = true; continue; } it.k = k; it.kAbs = k; it.p = Math.min(1, (k + step * 0.5) / it.dur); }
      it.di = Math.floor(it.kAbs / step);
      if (it.def.screen) it.def.screen(it, this);
      alive.push(it);
    }
    this.list = alive;
    s.frozen = this.hitstopK > 0;
  },
  // 描く。layer は 'back'(キャラの後ろ)・'front'(前)。省くと両方 / draw; omit layer to draw both
  render: function (ctx, layer) {
    var t0 = now();
    var s = this.screen, i, mono = this.screenFx ? s.impact : 0;
    if (mono && layer !== 'front') this._impactBack(ctx, mono, layer === 'back' ? 'fill' : this.impactScene);
    for (i = 0; i < this.list.length; i++) {
      var it = this.list[i], def = it.def;
      if (!def.draw || it.k === undefined || !it.started) continue;
      if (def.screenOnly && !this.screenFx) continue;
      var L = def.layer || 'front';
      if (layer && L !== 'both' && L !== layer) continue;
      var E = it.E || (it.E = { o: it.o, stage: this, inst: it });
      E.c = ctx; E.k = it.k; E.dur = it.dur; E.p = clamp(it.p); E.di = it.di; E.kAbs = it.kAbs;
      E.dir = it.dir; E.pw = it.power; E.S = it.scale; E.seed = it.seed; E.step = it.step || this.step;
      E.pal = mono === 1 ? MONO1 : mono === 2 ? MONO2 : it.pal; E.mono = mono; E.layer = layer || 'all';
      E.rs = rsOf; E.rb = rbOf;
      ctx.save();
      if (!def.screenSpace) { ctx.translate(it.o.x || 0, it.o.y || 0); ctx.scale(it.scale, it.scale); }
      def.draw(E);
      ctx.restore();
    }
    if (this.screenFx && s.flash > 0 && layer !== 'back' && !mono) {      // 白黒コマの間は白い光を重ねない
      ctx.save(); ctx.globalAlpha = s.flash; ctx.fillStyle = s.flashColor;
      ctx.fillRect(-this.w, -this.h, this.w * 3, this.h * 3); ctx.restore();
    }
    var ms = now() - t0, st = this._st;
    if (layer === 'back') { st.part = ms; return; }
    if (layer === 'front' && st.part) { ms += st.part; st.part = 0; }
    st.last = ms; st.n++; st.sum += ms; if (ms > st.max) st.max = ms; if (ms > this.budgetMs) st.over++;
  },
  // 白黒コマ:すでに描いてある絵を、色を抜いて明暗を強くする(filter)か、白か黒で塗りつぶす(fill)
  _impactBack: function (ctx, mono, mode) {
    if (mode === 'none') return;
    var cv = ctx.canvas, W = cv ? cv.width : this.w, H = cv ? cv.height : this.h;
    ctx.save(); if (cv) ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (mode === 'filter') {
      ctx.globalCompositeOperation = 'saturation';
      if (ctx.globalCompositeOperation === 'saturation') {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);                               // 色を抜く / desaturate
        // 黒地のコマは暗く沈め、白地のコマは白く飛ばす(下の絵の明るさに関係なく、技が必ず読める)
        // mode 2: sink the scene toward black; mode 1: wash it toward white, so effects always read
        if (mono === 2) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#3a3a3a'; }
        else { ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = '#c8c8c8'; }
        ctx.fillRect(0, 0, W, H);
        ctx.restore(); return;
      }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = mono === 1 ? '#fff' : '#000'; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  },
  // 揺れを掛けて描く / draw your scene with the shake applied:  vfx.shaken(ctx, () => { drawScene(); vfx.render(ctx); })
  shaken: function (ctx, fn) { ctx.save(); ctx.translate(Math.round(this.screen.shakeX), Math.round(this.screen.shakeY)); fn(); ctx.restore(); },
  busy: function () { return this.list.length + this.pending.length > 0; },
  clear: function () { this.list = []; this.pending = []; this.hitstopK = 0; var s = this.screen; s.shakeX = s.shakeY = s.impact = s.flash = 0; s.frozen = false; },
  // 負荷の数字(ミリ秒)/ draw-time stats in ms
  stats: function (reset) {
    var st = this._st, r = { frames: st.n, avgMs: st.n ? st.sum / st.n : 0, maxMs: st.max, lastMs: st.last, overBudget: st.over, budgetMs: this.budgetMs, active: this.list.length };
    if (reset) this._st = { n: 0, sum: 0, max: 0, over: 0, last: 0 };
    return r;
  }
};
function rsOf() { return Rand(mix(this.seed, 0x51ed)); }                 // 形の骨組み(毎コマ同じ)/ structure: same every drawing
function rbOf(n) { return Rand(mix(this.seed, 1000 + this.di + (n || 0) * 7919)); } // 描くたびに変わる揺らぎ / boil: changes per drawing
function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

// ═════════════════════════ 部品 / effects ═════════════════════════
// どの部品も draw(E) で描く。E.p は進み具合 0〜1(コマ打ちで段になる)、E.k は始まってからのコマ、
// E.pal は色、E.rs() は形の骨組みの乱数(毎コマ同じ)、E.rb() は描くたびに変わる乱数(線のゆらぎ)。
// 座標は (x, y) が原点、scale と power で拡大済み。
// Every effect draws in local space: origin = (x, y), already scaled. E.p = progress quantized to drawings.

function crescent2(R, a0, a1, fo, fi, n) {
  n = n || 20; var out = [], inn = [];
  for (var i = 0; i <= n; i++) {
    var u = i / n, a = a0 + (a1 - a0) * u, ca = Math.cos(a), sa = Math.sin(a), ro = R + fo(u), ri = R - fi(u);
    out.push([ca * ro, sa * ro]); inn.push([ca * ri, sa * ri]);
  }
  return out.concat(inn.reverse());
}
function scalePts(pts, s, cx, cy, dx, dy) {
  cx = cx || 0; cy = cy || 0; var r = [];
  for (var i = 0; i < pts.length; i++) r.push([cx + (pts[i][0] - cx) * s + (dx || 0), cy + (pts[i][1] - cy) * s + (dy || 0)]);
  return r;
}

// ── 斬撃の弧 / slash arc ──  opts: r(半径), span(度), flip(1/-1 振る向き)
function slashWidth(p, R, cuts) {
  var T = R * 0.34 * (p < 0.15 ? 0.5 + 0.5 * p / 0.15 : Math.pow(1 - (p - 0.15) / 0.85, 0.8));
  var g = clamp((p - 0.42) / 0.4);
  return function (u) {
    var m = 1;
    if (g > 0) for (var i = 0; i < cuts.length; i++) m *= clamp((Math.abs(u - cuts[i]) - (g * 0.1 - 0.03)) / 0.05);
    return T * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.5)), 0.75) * m;
  };
}
function slashAngles(p, span) {
  return [-span / 2 + span * ei((p - 0.15) / 0.85), -span / 2 + span * eo(p / 0.25)];
}
FX.slash = { dur: 10, mirror: true, draw: function (E) {
  var c = E.c, P = E.pal, o = E.o, p = E.p, R = o.r || 150, span = (o.span || 150) * DEG, rs = E.rs();
  c.rotate(E.dir); c.scale(1, o.flip || 1); c.translate(-R, 0);
  var cuts = [rs(0.24, 0.36), rs(0.5, 0.6), rs(0.74, 0.84)];
  // 残像:1 つ前の絵を薄く / afterimage of the previous drawing
  if (E.k >= E.step && p < 0.6) {
    var pp = (E.k - E.step) / E.dur, A = slashAngles(pp, span), W = slashWidth(pp, R, cuts);
    if (A[1] - A[0] > 0.03) { c.globalAlpha = 0.28; fillPts(c, crescent2(R, A[0] - 0.12, A[1], function (u) { return W(u) * 0.5; }, function (u) { return W(u) * 0.75; }, 24), P.main, true); c.globalAlpha = 1; }
  }
  var a = slashAngles(p, span), w = slashWidth(p, R, cuts);
  if (a[1] - a[0] < 0.03) return;
  // 流線 / whoosh lines
  if (p > 0.04 && p < 0.7) for (var i = 0; i < 3; i++) {
    var rr = R * [0.84, 1.09, 0.93][i], t0 = a[0] - 0.3 - i * 0.12, t1 = a[1] - 0.08 * i;
    if (t1 > t0) fillPts(c, crescent(rr, t0, t1, function (u) { return R * 0.016 * Math.sin(Math.PI * u); }, 0.5, 12), P.light, true);
  }
  fillPts(c, crescent2(R, a[0], a[1], function (u) { return w(u) * 0.32; }, function (u) { return w(u) * 0.68; }, 26), P.dark, true);
  fillPts(c, crescent2(R, a[0], a[1], function (u) { return w(u) * 0.27; }, function (u) { return w(u) * 0.3; }, 26), P.main, true);
  fillPts(c, crescent2(R, a[0], a[1], function (u) { return w(u) * 0.2 * clamp((u - 0.12) / 0.2); }, function (u) { return w(u) * 0.06 * clamp((u - 0.12) / 0.2); }, 26), P.core, true);
} };

// ── 一閃(まっすぐな切れ目)/ straight cut line ──  opts: len
FX.cut = { dur: 12, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, L = E.o.len || 560, rs = E.rs(), xs = rs.pm(L * 0.18), wj = rs(0.85, 1.2);
  c.rotate(E.dir + rs.pm(0.012));
  var x1 = -L / 2 + L * eo(p / 0.12), x0 = -L / 2 + L * eio((p - 0.45) / 0.55);
  if (x1 - x0 < 4) return;
  var w = 6.5 * wj * (p < 0.12 ? 1.5 : 1 - 0.7 * (p - 0.12) / 0.88), d = p > 0.4 ? 14 * (p - 0.4) : 0;
  function seg(xa, xb, y, ww, col) {
    if (xb - xa < 4) return; var sp = [];
    for (var i = 0; i <= 8; i++) sp.push([lerp(xa, xb, i / 8), y]);
    fillPts(c, ribbon(sp, function (u) { return ww * Math.pow(Math.sin(Math.PI * u), 0.5); }), col, false);
  }
  if (d > 0) { seg(x0, Math.min(xs, x1), -d, w * 2.1, P.main); seg(Math.max(xs, x0), x1, d, w * 2.1, P.main); seg(x0, Math.min(xs, x1), -d, w, P.core); seg(Math.max(xs, x0), x1, d, w, P.core); }
  else { seg(x0, x1, 0, w * 2.1, P.main); seg(x0, x1, 0, w, P.core); }
} };

// ── 当たりの火花 / hit spark ──  opts: r
FX.hit = { dur: 8, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, R = E.o.r || 90, rb = E.rb(), i, a;
  if (p < 0.25) {
    var n = 7 + rb.i(3), pts = star(n, R * 0.2, function () { return R * (0.55 + rb() * 0.8); }, rb() * TAU);
    fillPts(c, scalePts(pts, 1.16), P.dark, false); fillPts(c, pts, P.main, false); fillPts(c, scalePts(pts, 0.6), P.core, false);
  } else if (p < 0.55) {
    for (i = 0; i < 10; i++) { a = (i + rb()) / 10 * TAU; var d = R * (0.85 + rb() * 0.3), l = R * (0.5 + rb() * 0.7); sliver(c, Math.cos(a) * d, Math.sin(a) * d, a, l, R * 0.075, i % 2 ? P.core : P.main); }
    fillPts(c, star(6, R * 0.1, function () { return R * (0.25 + rb() * 0.2); }, rb() * TAU), P.core, false);
  } else {
    var q = (p - 0.55) / 0.45;
    for (i = 0; i < 9; i++) { a = (i + rb()) / 9 * TAU; var dd = R * (1.15 + 0.9 * q) * (0.7 + rb() * 0.5); sliver(c, Math.cos(a) * dd, Math.sin(a) * dd, a, R * 0.4 * (1 - q) + 4, R * 0.04 * (1 - q) + 0.8, i % 3 ? P.main : P.light); }
  }
} };

// ── 炎 / flame ──  opts: w, h, lean
FX.flame = { dur: 26, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, w = o.w || 120, h = o.h || 220, rb = E.rb(), rs = E.rs(), i;
  var g = back(p / 0.16), d = p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1;
  if (d <= 0.03 || g <= 0.02) return;
  var hh = h * g * (0.3 + 0.7 * Math.pow(d, 0.7)), ww = w * (0.5 + 0.5 * g) * (0.2 + 0.8 * d), sway = rb.pm(0.07) + (o.lean || 0);
  fillPts(c, flameBlob(rb, ww, hh, 5, sway), P.dark, true);
  fillPts(c, flameBlob(rb, ww * 0.74, hh * 0.72, 4, sway), P.main, true);
  fillPts(c, flameBlob(rb, ww * 0.48, hh * 0.46, 3, sway), P.light, true);
  fillPts(c, flameBlob(rb, ww * 0.25, hh * 0.2, 2, sway), P.core, true);
  // ちぎれた炎と火の粉 / detached licks and embers
  for (i = 0; i < 5; i++) {
    var bx = rs.pm(0.36), ph = rs(), sz = rs(0.07, 0.15), q = fract(E.kAbs / 9 + ph);
    var x = bx * ww + sway * hh, y = -hh * (0.72 + 0.5 * q), s = ww * sz * (1 - q);
    if (s > 1.5) fillPts(c, [[x + rb.pm(2), y - s * 1.9], [x + rb.pm(2), y - s * 1.9], [x + s * 0.75, y], [x, y + s * 0.7], [x - s * 0.75, y]], i % 2 ? P.main : P.dark, true);
  }
  for (i = 0; i < 6; i++) {
    var ex = rs.pm(0.7), eph = rs(), eq = fract(E.kAbs / 7 + eph);
    sliver(c, ex * ww * (1 + eq * 0.4), -hh * (0.25 + 1.05 * eq), -Math.PI / 2 + ex * 0.5, 9 * (1 - eq) + 3, 2.2, i % 2 ? P.light : P.main);
  }
} };

// ── 雷 / lightning bolt ──  opts: len, from{x,y}(画面の座標), w
function boltPath(rb, ax, ay, bx, by, depth, jag) {
  var pts = [[ax, ay], [bx, by]];
  for (var d = 0; d < depth; d++) {
    var np = [pts[0]];
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], off = rb.pm(jag);
      np.push([(a[0] + b[0]) / 2 - dy * off, (a[1] + b[1]) / 2 + dx * off]); np.push(b);
    }
    pts = np; jag *= 0.82;
  }
  return pts;
}
FX.bolt = { dur: 12, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, L = o.len || 520, w = o.w || 9, rs = E.rs(), rb = E.rb(), i;
  var fx = o.from ? (o.from.x - (o.x || 0)) / E.S : rs.pm(L * 0.22), fy = o.from ? (o.from.y - (o.y || 0)) / E.S : -L;
  var ph = p < 0.1 ? 0 : p < 0.42 ? 1 : p < 0.52 ? 2 : p < 0.8 ? 3 : 4, wm = [0.35, 1, 0.28, 0.62, 0.3][ph];
  var pts = boltPath(rb, fx, fy, 0, 0, 5, 0.26), ws = [];
  for (i = 0; i < pts.length; i++) ws.push(0.55 + rb() * 0.45);
  function strand(sp, wid, col, taper) {
    fillPts(c, ribbon(sp, function (u, j) { return wid * (ws[j % ws.length]) * (taper ? 1 - u * 0.95 : (0.45 + 0.55 * Math.min(1, u * 3))); }), col, false);
  }
  function tri(sp, ww, taper) { if (ph === 1 || ph === 3) strand(sp, ww * 2.2, P.dark, taper); if (ph !== 2) { strand(sp, ww * 1.3, P.main, taper); strand(sp, ww * 0.55, P.core, taper); } else strand(sp, ww * 1.6, P.dark, taper); }
  if (ph === 4) { for (i = 0; i < pts.length - 4; i += 9) tri(pts.slice(i + rb.i(3), i + 5 + rb.i(3)), w * wm, true); return; }
  if (ph === 1 || ph === 3) for (i = 0; i < (ph === 1 ? 3 : 1); i++) {       // 枝 / branches
    var si = 3 + rb.i(Math.floor(pts.length * 0.65)), s0 = pts[si];
    tri(boltPath(rb, s0[0], s0[1], s0[0] + rb.pm(L * 0.32), s0[1] + rb(L * 0.1, L * 0.32), 3, 0.3), w * wm * 0.6, true);
  }
  tri(pts, w * wm, false);
  if (ph === 1) {                                                             // 落ちた所 / strike point
    var st = star(7, w * 1.3, function () { return w * (3.5 + rb() * 5); }, rb() * TAU);
    fillPts(c, scalePts(st, 1.4), P.main, false); fillPts(c, st, P.core, false);
    for (i = -1; i <= 1; i += 2) tri(boltPath(rb, 0, 0, i * rb(70, 150), rb.pm(14), 3, 0.3), w * 0.45, true);
  }
} };

// ── 氷 / ice spikes ──  opts: len, count
function iceSpike(c, P, len, wid) {
  fillPts(c, [[-wid * 0.55, 0], [-wid, -len * 0.22], [0, -len], [wid * 0.85, -len * 0.28], [wid * 0.5, 0]], P.main, false);
  fillPts(c, [[wid * 0.1, 0], [wid * 0.2, -len * 0.3], [0, -len], [wid * 0.85, -len * 0.28], [wid * 0.5, 0]], P.dark, false);
  fillPts(c, [[-wid * 0.55, 0], [-wid, -len * 0.22], [0, -len], [-wid * 0.34, -len * 0.26]], P.light, false);
  fillPts(c, [[-wid * 0.78, -len * 0.3], [-wid * 0.3, -len * 0.74], [-wid * 0.42, -len * 0.42]], P.core, false);
}
FX.ice = { dur: 24, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, L = o.len || 190, n = o.count || 6, rs = E.rs(), rb = E.rb(), i, j;
  var sp = [];
  for (i = 0; i < n; i++) {
    var u = n > 1 ? i / (n - 1) : 0.5, mid = 1 - Math.abs(u - 0.5) * 2;
    var s = { ang: (lerp(-56, 56, u) + rs.pm(8)) * DEG, len: L * (0.45 + 0.55 * Math.pow(mid, 0.8)) * rs(0.82, 1.1), delay: (1 - mid) * 0.1 + rs(0, 0.03), sh: [] };
    s.wid = s.len * rs(0.12, 0.18);
    for (j = 0; j < 4; j++) s.sh.push({ t: rs(0.15, 0.95), v: rs(3, 10), lat: rs.pm(5), rot: rs.pm(0.5), sz: rs(0.1, 0.2), a0: rs(TAU) });
    sp.push(s);
  }
  sp.sort(function (a, b) { return a.len - b.len; });
  var sh = clamp((p - 0.62) / 0.38), tk = (p - 0.62) * E.dur;
  // 冷気 / mist
  for (i = 0; i < 5; i++) {
    var mx = rs.pm(L * 0.55), mr = L * rs(0.1, 0.17) * eo(p / 0.25) * (1 - clamp((p - 0.25) / 0.25));
    if (p < 0.5 && mr > 1) { c.beginPath(); lump(c, mx, -mr * 0.4, mr, rb); c.fillStyle = P.light; c.fill(); c.beginPath(); lump(c, mx - mr * 0.15, -mr * 0.55, mr * 0.6, rb); c.fillStyle = P.core; c.fill(); }
  }
  for (i = 0; i < n; i++) {
    var S = sp[i], g = back((p - S.delay) / 0.1);
    if (sh <= 0) {
      if (g <= 0.02) continue;
      c.save(); c.rotate(S.ang); iceSpike(c, P, S.len * g, S.wid * (0.7 + 0.3 * g)); c.restore();
    } else {
      var ca = Math.sin(S.ang), sa = -Math.cos(S.ang);   // 軸の向き / axis direction
      for (j = 0; j < 4; j++) {
        var q = S.sh[j], bx = ca * S.len * q.t, by = sa * S.len * q.t;
        var x = bx + (ca * q.v + sa * q.lat) * tk, y = by + (sa * q.v - ca * q.lat) * tk + 0.42 * tk * tk;
        var z = S.len * q.sz * Math.pow(1 - sh, 0.6) * 1.5, r = q.a0 + q.rot * tk;
        if (z < 1.5) continue;
        var p0 = [x + Math.cos(r) * z, y + Math.sin(r) * z], p1 = [x + Math.cos(r + 2.3) * z * 0.7, y + Math.sin(r + 2.3) * z * 0.7], p2 = [x + Math.cos(r + 4) * z * 0.8, y + Math.sin(r + 4) * z * 0.8];
        fillPts(c, [p0, p1, p2], P.main, false); fillPts(c, [p0, [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2], p2], j % 2 ? P.dark : P.light, false);
      }
    }
  }
  if (sh > 0 && sh < 0.25) { var st = star(8, L * 0.1, function () { return L * (0.35 + rb() * 0.4); }, rb() * TAU); c.save(); c.translate(0, -L * 0.3); fillPts(c, st, P.core, false); c.restore(); }
  // きらめき / sparkles
  if (p > 0.12) for (i = 0; i < 6; i++) {
    var kx = rs.pm(L * 0.75), ky = -rs(L * 0.1, L * 1.0), ksz = rs(7, 15) * (1 - sh * 0.5);
    if ((E.di + i) % 3 === 0) { c.save(); c.translate(kx, ky); fillPts(c, star(4, ksz * 0.16, function () { return ksz; }, 0), P.core, false); c.restore(); }
  }
} };

// ── 水 / water splash ──  opts: h
FX.water = { dur: 26, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, H = o.h || 200, rs = E.rs(), rb = E.rb(), i, j, tk = p * E.dur, G = H * 0.0048;
  // 足もとの輪 / base ripple
  c.save(); c.scale(1, 0.3);
  var rr = H * 0.85 * eo(p), rw = H * 0.05 * (1 - p);
  if (rw > 0.5) fillPts(c, crescent(rr, 0, TAU, function () { return rw; }, 0.5, 30), P.light, true);
  c.restore();
  // 柱 / column
  var colH = H * 1.25 * Math.sin(Math.PI * Math.pow(p, 0.6)), colW = H * 0.5 * (1 - 0.45 * p);
  if (colH > 6) {
    var j1 = rb.pm(0.08), j2 = rb.pm(0.08), j3 = rb.pm(0.08);                 // 丸い頭が並ぶ水の柱 / column with round lobes
    var pts = [[-colW * 0.5, colH * 0.03], [-colW * 0.6, -colH * 0.32], [-colW * (0.42 + j1), -colH * (0.74 + j1)], [-colW * 0.2, -colH * (0.6 + j2)],
      [-colW * 0.2, -colH * 0.98], [colW * (0.16 + j2), -colH], [colW * 0.24, -colH * (0.7 + j3)], [colW * (0.4 + j3), -colH * (0.84 + j1)], [colW * 0.58, -colH * 0.36], [colW * 0.5, colH * 0.03], [0, colH * 0.08]];
    fillPts(c, pts, P.dark, true); fillPts(c, scalePts(pts, 0.8, 0, 0, -colW * 0.03, -colH * 0.03), P.main, true);
    fillPts(c, scalePts(pts, 0.45, 0, 0, -colW * 0.12, -colH * 0.1), P.light, true);
    for (i = 0; i < 4; i++) { c.beginPath(); lump(c, colW * (-0.36 + i * 0.24) + rb.pm(colW * 0.05), -colH * (0.86 + (i % 2) * 0.08), colW * (0.13 + rb() * 0.05), rb); c.fillStyle = P.core; c.fill(); }   // 白い泡 / foam
  }
  // しぶきの帯 / tendrils: tadpole shapes on ballistic paths
  for (i = 0; i < 7; i++) {
    var u = i / 6, ang = (-90 + lerp(-64, 64, u) + rs.pm(6)) * DEG, v = H * rs(0.075, 0.105), w0 = H * 0.062 * rs(0.7, 1.2) * (1 - 0.5 * p);
    var vx = Math.cos(ang) * v, vy = Math.sin(ang) * v, th = tk, tt = Math.max(Math.max(0, tk - 5), (tk - 8) * 1.5);
    if (th - tt < 0.4) continue;
    var spn = [];
    for (j = 0; j <= 8; j++) { var t = lerp(tt, th, j / 8); spn.push([vx * t, vy * t + G * t * t / 2]); }
    var wf = function (m, add) { return function (uu) { var cap = uu > 0.84 ? Math.sqrt(Math.max(0, 1 - Math.pow((uu - 0.84) / 0.16, 2))) : 1; return (w0 * m * (0.2 + 0.8 * Math.pow(uu, 1.5)) + add) * cap * Math.min(1, uu * 5); }; };
    fillPts(c, ribbon(spn, wf(1, 2.6)), P.dark, true); fillPts(c, ribbon(spn, wf(1, 0)), P.main, true);
    fillPts(c, ribbon(spn.slice(4), wf(0.42, 0)), P.light, true);
    disc(c, spn[7][0] - w0 * 0.2, spn[7][1] - w0 * 0.25, w0 * 0.22, P.core);
  }
  // しずく / droplets
  for (i = 0; i < 12; i++) {
    var da = (-90 + rs.pm(75)) * DEG, dv = H * rs(0.05, 0.12), dl = rs(0, 5), dr = rs(2.5, 7), t2 = tk - dl;
    if (t2 <= 0) continue;
    var dx = Math.cos(da) * dv * t2, dy = Math.sin(da) * dv * t2 + G * t2 * t2 / 2, r2 = dr * (1 - p * 0.7);
    if (dy > 10) continue;
    disc(c, dx, dy, r2 + 1.8, P.dark); disc(c, dx, dy, r2, P.main); disc(c, dx - r2 * 0.3, dy - r2 * 0.3, r2 * 0.35, P.core);
  }
} };

// ── 風 / wind blades ──  opts: flip
FX.wind = { dur: 16, mirror: true, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, rs = E.rs(), i;
  c.rotate(E.dir); c.scale(1, o.flip || 1);
  for (i = 0; i < 6; i++) {
    var y = rs.pm(80), R = rs(55, 150), delay = i ? rs(0, 0.25) : 0, sg = rs.s(), x0 = rs.pm(50), sp = rs(100, 150) * DEG;
    var q = clamp((p - delay) / (1 - delay));
    if (q <= 0 || q >= 1) continue;
    var x = x0 + lerp(-130, 170, eo(q)), a = [-sp / 2 + sp * eio((q - 0.2) / 0.8), -sp / 2 + sp * eo(q / 0.5)];
    if (a[1] - a[0] < 0.04) continue;
    var w = R * 0.13 * Math.pow(Math.sin(Math.PI * q), 0.6), wf = function (u) { return w * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.4)), 0.8); };
    c.save(); c.translate(x - R, y); c.scale(1, sg);
    fillPts(c, crescent2(R, a[0], a[1], function (u) { return wf(u) * 0.4; }, function (u) { return wf(u) * 0.6; }, 18), P.main, true);
    fillPts(c, crescent2(R, a[0], a[1], function (u) { return wf(u) * 0.3; }, function (u) { return wf(u) * 0.02; }, 18), P.core, true);
    c.restore();
  }
  for (i = 0; i < 7; i++) {
    var ly = rs.pm(95), lph = rs(), lq = fract(p * 1.6 + lph), lx = lerp(-160, 220, lq);
    if (p < 0.9) sliver(c, lx, ly + Math.sin(lq * 9 + i) * 10, Math.sin(lq * 12 + i) * 0.6, 20 * (1 - lq) + 6, 2.6, i % 2 ? P.light : P.dark);
  }
} };

// ── 竜巻 / tornado ──  opts: h
FX.tornado = { dur: 32, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, H = o.h || 260, n = 9, rb = E.rb(), rs = E.rs(), j, i;
  var grow = eo(p / 0.2), die = clamp((p - 0.72) / 0.28), K = E.kAbs;
  for (var pass = 0; pass < 2; pass++) for (j = 0; j < n; j++) {
    var v = j / (n - 1); if (v > grow) continue;
    var rx = lerp(20, 125, Math.pow(v, 1.3)) * (1 - die * 0.65), cx = Math.sin(K * 0.35 + j * 0.7) * 16 * v, w = rx * 0.24 * (1 - die) + 1;
    c.save(); c.translate(cx, -H * v); c.scale(1, 0.3);
    for (i = 0; i < 2; i++) {
      var a0 = K * 0.85 + j * 1.1 + i * Math.PI, len = i ? 2.0 : 2.5, front = Math.sin(a0 + len / 2) > 0;
      if (front !== (pass === 1)) continue;
      var wf = function (u) { return w * Math.pow(Math.sin(Math.PI * u), 0.6); };
      if (front) { fillPts(c, crescent(rx, a0, a0 + len, wf, 0.5, 14), P.main, true); fillPts(c, crescent(rx, a0 + 0.2, a0 + len - 0.5, function (u) { return wf(u) * 0.4; }, 0.9, 12), P.core, true); }
      else fillPts(c, crescent(rx, a0, a0 + len, wf, 0.5, 14), P.dark, true);
    }
    c.restore();
  }
  for (i = 0; i < 8; i++) {
    var ph = rs(TAU), rr = rs(40, 150), hy = rs(0, 0.9), a = K * 0.5 + ph;
    if (die < 0.8 && grow > hy) sliver(c, Math.cos(a) * rr * (0.4 + hy), -H * hy + Math.sin(a) * rr * 0.25, a + 1.6, 16, 2.4, i % 2 ? P.light : P.main);
  }
} };

// ── オーラ / aura ──  opts: rx, ry, loop。(x, y) は足もと / (x, y) = feet
FX.aura = { dur: 30, layer: 'both', draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, rx = o.rx || 62, ry = o.ry || 100, rb = E.rb(), rs = E.rs(), i;
  var sc = back((E.k + E.step) / 5) * (0.35 + 0.65 * clamp((1 - p) / 0.3)), out = clamp((1 - p) / 0.3);
  if (sc <= 0.02) return;
  if (E.layer !== 'front') {
    var N = 22, pts = [];
    for (i = 0; i < N; i++) {
      var th = i / N * TAU + 0.14, sx = Math.cos(th), sy = Math.sin(th), up = Math.max(0, -sy);
      var f = 1.04 + rb() * 0.1 + up * (0.12 + rb() * 0.4), x = sx * rx * f * sc, y = -ry + sy * ry * f * sc;
      if (i % 2 === 0 && up > 0.12) { y -= ry * (0.2 + 0.5 * rb()) * up * sc; x += rb.pm(7); pts.push([x, y]); pts.push([x, y]); }
      else pts.push([x, y]);
    }
    var hole = scalePts(pts, 0.6, 0, -ry * 0.72), ring = function (s, cy, col) { c.beginPath(); pathSmooth(c, s === 1 ? pts : scalePts(pts, s, 0, cy)); pathSmooth(c, hole); c.fillStyle = col; c.fill('evenodd'); };
    c.globalAlpha = 0.3; fillPts(c, hole, P.light, true); c.globalAlpha = 1;      // 内側は薄く / faint inside
    ring(1, 0, P.dark); ring(0.88, -ry * 0.86, P.main); ring(0.75, -ry * 0.78, P.light);
  }
  if (E.layer !== 'back' && out > 0.3) for (i = 0; i < 8; i++) {
    var bx = rs.pm(rx * 1.3), ph = rs(), q = fract(E.kAbs / 8 + ph);
    sliver(c, bx, ry * 0.1 - ry * 2.2 * q, -Math.PI / 2, ry * 0.42 * (1 - q * 0.5), 3.2, i % 2 ? P.light : P.core);
  }
} };

// ── 溜め / charge ──  opts: r
FX.charge = { dur: 24, endsBright: true, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, R = E.o.r || 170, rs = E.rs(), rb = E.rb(), i, j, K = E.kAbs;
  for (j = 0; j < 2; j++) {
    var q = fract(K / 11 + j * 0.5), r = R * (1 - q) * 0.95 + 8, w = 1.5 + 5 * q, rot = K * 0.3 + j * 2;
    for (i = 0; i < 3; i++) fillPts(c, crescent(r, rot + i * TAU / 3, rot + i * TAU / 3 + 1.5, function (u) { return w * Math.pow(Math.sin(Math.PI * u), 0.5); }, 0.5, 10), P.main, true);
  }
  var ro = (6 + 30 * eo(p)) * (E.di % 2 ? 1 : 1.14);
  for (i = 0; i < 18; i++) {
    var ang = rs(TAU), ph = rs(), spd = rs(0.8, 1.3), q2 = fract(K / 8 * spd + ph);
    if (i / 18 > 0.35 + 0.65 * p) continue;
    var rr = R * (1 - q2 * q2) + ro, ln = R * 0.3 * (1 - q2) + 8;
    sliver(c, Math.cos(ang) * (rr + ln / 2), Math.sin(ang) * (rr + ln / 2), ang + Math.PI, ln, 2.2 + 2.2 * (1 - q2), i % 3 ? P.light : P.core);
  }
  if (p > 0.88) { fillPts(c, star(8, R * 0.08, function () { return R * (0.3 + rb() * 0.35); }, rb() * TAU), P.core, false); return; }
  fillPts(c, star(8, ro * 1.05, function () { return ro * (1.5 + rb() * 0.9); }, rb() * TAU), P.main, false);
  c.beginPath(); lump(c, 0, 0, ro * 1.2, rb); c.fillStyle = P.dark; c.fill();
  c.beginPath(); lump(c, 0, 0, ro * 0.95, rb); c.fillStyle = P.light; c.fill();
  c.beginPath(); lump(c, 0, 0, ro * 0.62, rb); c.fillStyle = P.core; c.fill();
} };

// ── もくもくの塊(爆発と煙で使う)/ lump cloud shared by explosion and smoke ──
function cloudUnion(c, L, s, rise, shrink, rb, k, dx, dy, col) {
  c.beginPath();
  for (var i = 0; i < L.length; i++) {
    var l = L[i], r = l.r * s * shrink * k;
    if (r > 1) lump(c, Math.cos(l.a) * l.d * s + dx * l.r * s, Math.sin(l.a) * l.d * s - rise + dy * l.r * s, r, rb);
  }
  c.fillStyle = col; c.fill();
}
function cloudLumps(rs, n) {
  var L = [{ a: 0, d: 0, r: 0.6 }];
  for (var i = 0; i < n; i++) L.push({ a: i / n * TAU + rs.pm(0.3), d: rs(0.4, 0.64), r: rs(0.3, 0.47) });
  return L;
}

// ── 爆発 / explosion ──  opts: r
FX.explosion = { dur: 30, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, R = E.o.r || 170, rs = E.rs(), rb = E.rb(), i;
  var L = cloudLumps(rs, 9), holes = [];
  for (i = 0; i < 8; i++) holes.push([rs.pm(R * 0.8), rs.pm(R * 0.8), rs(0.5, 1)]);
  if (p < 0.07) {                                              // 最初の閃光 / first flash
    var st = star(10, R * 0.25, function () { return R * (0.7 + rb() * 0.7); }, rb() * TAU);
    fillPts(c, scalePts(st, 1.25), P.main, false); fillPts(c, st, P.core, false); return;
  }
  var s = R * (0.45 + 0.55 * eo((p - 0.07) / 0.2)) * (1 + 0.2 * p), smoke = clamp((p - 0.2) / 0.25), die = clamp((p - 0.5) / 0.5);
  var rise = R * 0.3 * die, fs = 1 - smoke * 0.5 - die * 0.9;
  // 飛び散る破片 / debris spikes
  if (p < 0.5) for (i = 0; i < 12; i++) {
    var a = (i + rs()) / 12 * TAU, q = p / 0.5, d = R * (0.6 + 1.5 * eo(q)) * rs(0.7, 1.2);
    sliver(c, Math.cos(a) * d, Math.sin(a) * d, a, R * 0.42 * (1 - q) + 6, R * 0.035 * (1 - q) + 1, i % 2 ? P.light : P.main);
  }
  if (smoke > 0) {                                             // 煙(穴が開いて消える)/ smoke, eaten away by holes
    c.save();
    if (die > 0) { var hs = []; for (i = 0; i < holes.length; i++) hs.push([holes[i][0], holes[i][1] - rise, R * holes[i][2] * (0.06 + 0.95 * die)]); erode(c, hs, rb); }
    var sk = 1 - die * 0.5;
    cloudUnion(c, L, s, rise, sk, rb, 1, 0, 0, P.s1);
    cloudUnion(c, L, s, rise, sk, rb, 0.8, -0.12, -0.15, P.s2);
    cloudUnion(c, L, s, rise, sk, rb, 0.45, -0.3, -0.36, P.s3);
    c.restore();
  }
  if (fs > 0.05) {                                             // 火の玉(3 階調)/ fireball in 3 tones
    cloudUnion(c, L, s, rise * 0.5, fs, rb, 1, 0, 0, P.dark);
    cloudUnion(c, L, s, rise * 0.5, fs, rb, 0.78, -0.1, -0.12, P.main);
    cloudUnion(c, L, s, rise * 0.5, fs, rb, 0.5, -0.22, -0.26, P.light);
    c.beginPath(); lump(c, 0, -rise * 0.5, s * 0.36 * fs, rb); c.fillStyle = P.core; c.fill();
  }
} };

// ── 煙 / smoke puff ──  opts: r
FX.smoke = { dur: 22, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, R = E.o.r || 70, rs = E.rs(), rb = E.rb(), i;
  var L = cloudLumps(rs, 6), holes = [];
  for (i = 0; i < 6; i++) holes.push([rs.pm(R * 0.8), rs.pm(R * 0.8), rs(0.5, 1)]);
  var s = R * (0.4 + 0.6 * eo(p / 0.3)) * (1 + 0.25 * p), die = clamp((p - 0.4) / 0.6), rise = R * 0.5 * p;
  c.save();
  if (die > 0) { var hs = []; for (i = 0; i < holes.length; i++) hs.push([holes[i][0], holes[i][1] - rise, R * holes[i][2] * (0.05 + 0.95 * die)]); erode(c, hs, rb); }
  cloudUnion(c, L, s, rise, 1 - die * 0.3, rb, 1, 0, 0, P.s1);
  cloudUnion(c, L, s, rise, 1 - die * 0.3, rb, 0.8, -0.12, -0.15, P.s2);
  cloudUnion(c, L, s, rise, 1 - die * 0.3, rb, 0.45, -0.3, -0.36, P.s3);
  c.restore();
} };

// ── 衝撃波の輪 / shockwave ring ──  opts: r, tilt(1=正面の円, 0.3=地面の輪)
FX.shockwave = { dur: 10, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, R = o.r || 220, rs = E.rs(), i, j;
  c.scale(1, o.tilt || 1);
  for (j = 0; j < 2; j++) {
    var pj = clamp(p * (j ? 0.8 : 1) - j * 0.08, 0, 1); if (pj <= 0) continue;
    var r = R * (j ? 0.7 : 1) * eo(pj), w = R * 0.15 * Math.pow(1 - pj, 1.4) + 1, gap = clamp((pj - 0.35) / 0.65), n = 5, rot = rs(TAU);
    for (i = 0; i < n; i++) {
      var a0 = rot + i / n * TAU + rs.pm(0.2), spn = TAU / n * (1 - gap * 0.75);
      var wf = function (u) { return w * (gap > 0 ? Math.min(1, Math.sin(Math.PI * u) * 2.2) : 1); };
      if (gap <= 0) {
        if (i) continue;
        c.beginPath(); c.arc(0, 0, r + w / 2, 0, TAU); c.arc(0, 0, Math.max(0, r - w / 2), 0, TAU, true); c.fillStyle = j ? P.light : P.main; c.fill();
        if (!j) { c.beginPath(); c.arc(0, 0, r + w * 0.05, 0, TAU); c.arc(0, 0, Math.max(0, r - w * 0.4), 0, TAU, true); c.fillStyle = P.core; c.fill(); }
        continue;
      }
      fillPts(c, crescent(r, a0, a0 + spn, wf, 0.5, 12), j ? P.light : P.main, true);
      if (!j) fillPts(c, crescent(r, a0, a0 + spn, function (u) { return wf(u) * 0.45; }, 0.1, 12), P.core, true);
    }
  }
} };

// ── 光線 / beam ──  opts: len, w, hold(太いままのコマ数)
FX.beam = { duration: function (o) { return 5 + (o.hold === undefined ? 12 : o.hold) + 6; }, draw: function (E) {
  var c = E.c, P = E.pal, o = E.o, k = E.k, W = o.w || 64, L = o.len || 1500, hold = E.dur - 11, rb = E.rb(), i, f, br = 0, K = E.kAbs;
  c.rotate(E.dir);
  if (E.p >= 0.5 && E.inst.loop) k = 5 + hold + (E.p - 0.5) * 12;          // ループを止めたあと / after a loop is stopped
  if (k < 2) {
    fillPts(c, [[0, -2.5], [L, -1], [L, 1], [0, 2.5]], P.core, false);
    fillPts(c, star(6, W * 0.1, function () { return W * (0.3 + rb() * 0.3); }, rb() * TAU), P.core, false); return;
  }
  if (k < 5) f = 1.32; else if (k < 5 + hold) f = 1 + rb.pm(0.06); else { br = clamp((k - 5 - hold) / 6); f = Math.pow(1 - br, 1.3); }
  var seg = 78, off = (K * 41) % seg;
  function body(xa, xb, Wh, amp, col, smooth, pointed) {
    var top = [], bot = [], x, a = 0;
    for (x = xa + seg * 0.5 - off * 0.5; x < xb; x += seg * 0.5) {
      if (x <= xa) continue;
      var e = Math.min(1, (x - xa) / (W * 0.8)), ee = pointed ? Math.min(1, (xb - x) / (W * 1.2)) : 1;
      top.push([x, -Wh * f * e * ee * (1 + amp * (a % 2 ? 1 : -0.5) * (0.5 + rb() * 0.5))]);
      bot.push([x, Wh * f * e * ee * (1 + amp * (a % 2 ? -0.5 : 1) * (0.5 + rb() * 0.5))]);
      a++;
    }
    if (top.length < 2) return;
    var pts = [[xa, 0]].concat(top);
    if (pointed) pts.push([xb, 0]); else { pts.push([xb, -Wh * f]); pts.push([xb, Wh * f]); }
    fillPts(c, pts.concat(bot.reverse()), col, smooth);
  }
  var ends = [];
  if (br > 0) { var nd = 5; for (i = 0; i < nd; i++) { var a0 = L * i / nd, ln = L / nd * (1 - br * 0.7); ends.push([a0 + (L / nd - ln) * 0.5, a0 + (L / nd - ln) * 0.5 + ln, true]); } }
  else ends.push([0, L, !o.len ? false : false]);
  for (i = 0; i < ends.length; i++) { body(ends[i][0], ends[i][1], W * 0.5, 0.3, P.dark, false, ends[i][2]); }
  for (i = 0; i < ends.length; i++) { body(ends[i][0], ends[i][1], W * 0.37, 0.2, P.main, false, ends[i][2]); }
  for (i = 0; i < ends.length; i++) { body(ends[i][0], ends[i][1], W * 0.2, 0.1, P.core, true, ends[i][2]); }
  if (br < 0.6) {
    // まわりを走る輪 / rings travelling along the beam
    for (i = 0; i < 2; i++) {
      var rx = W * 1.2 + ((K * 44 + i * 260) % 520);
      if (rx < L - W) { c.save(); c.translate(rx, 0); c.scale(0.24, 1); fillPts(c, crescent(W * 0.86 * f, 0, TAU, function () { return W * 0.09; }, 0.5, 20), P.light, true); c.restore(); }
    }
    // 根もとの光 / muzzle flare
    fillPts(c, star(8, W * 0.5 * f, function () { return W * f * (0.85 + rb() * 0.75); }, rb() * TAU), P.main, false);
    c.beginPath(); lump(c, 0, 0, W * 0.72 * f, rb); c.fillStyle = P.dark; c.fill();
    c.beginPath(); lump(c, 0, 0, W * 0.56 * f, rb); c.fillStyle = P.light; c.fill();
    c.beginPath(); lump(c, 0, 0, W * 0.36 * f, rb); c.fillStyle = P.core; c.fill();
    if (o.len) {                                              // 当たった先のしぶき / splash at the far end
      for (i = 0; i < 9; i++) { var an = Math.PI + (i % 2 ? 1 : -1) * rb(0.35, 1.4), ll = W * f * rb(1, 2.4); sliver(c, L + Math.cos(an) * ll * 0.55, Math.sin(an) * ll * 0.55, an, ll, W * 0.1 * f, i % 3 ? P.main : P.core); }
      c.beginPath(); lump(c, L, 0, W * 0.8 * f, rb); c.fillStyle = P.main; c.fill();
      c.beginPath(); lump(c, L, 0, W * 0.52 * f, rb); c.fillStyle = P.core; c.fill();
    }
  }
} };

// ── 花びら / petals ──  opts: count, r
FX.petals = { dur: 40, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, n = Math.round((o.count || 28) * Math.min(2, Math.max(0.5, E.pw))), R = o.r || 150, rs = E.rs(), i, tk = p * E.dur;
  var wd = E.dir || 0.35, wx = Math.cos(wd), wy = Math.sin(wd);
  for (i = 0; i < n; i++) {
    var th = rs(TAU), dist = R * rs(0.3, 1.2), sp = rs(1.5, 4), ph = rs(TAU), sz = rs(8, 15), rot = rs.pm(0.5), delay = rs(0, 8), tone = rs.i(3), life = rs(0.75, 1);
    var t = tk - delay; if (t <= 0) continue;
    var end = clamp((life - p) / 0.15); if (end <= 0) continue;
    var b = eo(t / 12), x = Math.cos(th + t * 0.05) * dist * b + wx * sp * t + Math.sin(t * 0.33 + ph) * 9, y = Math.sin(th + t * 0.05) * dist * b * 0.8 + wy * sp * t + Math.cos(t * 0.27 + ph) * 6 + 0.012 * t * t;
    var flipv = Math.cos(t * 0.45 + ph), sy = Math.max(0.16, Math.abs(flipv)), s = sz * Math.min(1, t / 2) * end;
    c.save(); c.translate(x, y); c.rotate(ph + rot * t); c.scale(1, sy);
    fillPts(c, [[0, s], [0, s], [s * 0.62, s * 0.05], [s * 0.36, -s * 0.85], [0, -s * 0.5], [0, -s * 0.5], [-s * 0.36, -s * 0.85], [-s * 0.62, s * 0.05]], flipv > 0 ? (tone ? P.main : P.light) : (tone === 2 ? P.dark : P.light), true);
    fillPts(c, [[0, s * 0.9], [s * 0.12, s * 0.2], [0, -s * 0.2], [-s * 0.12, s * 0.2]], flipv > 0 ? P.dark : P.main, false);
    c.restore();
  }
} };

// ── 墨の筆の弧 / ink brush stroke ──  opts: r, span, flip
FX.ink = { dur: 20, mirror: true, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, o = E.o, R = o.r || 160, span = (o.span || 150) * DEG, rs = E.rs(), rb = E.rb(), i, n = 28;
  c.rotate(E.dir); c.scale(1, o.flip || 1); c.translate(-R, 0);
  var a0 = -span / 2, head = a0 + span * eo(p / 0.22), dry = clamp((p - 0.5) / 0.5), T = R * 0.32 * (1 - dry * 0.82);
  if (head - a0 < 0.05) return;
  var jo = [], ji = [];
  for (i = 0; i <= n; i++) { jo.push(rs(0.82, 1.18)); ji.push(rs(0.8, 1.2)); }
  var frac = (head - a0) / span;
  var wf = function (u) { var uu = u * frac; return T * Math.min(1, uu * 9 + 0.15) * (uu < 0.55 ? 1 : 1 - 0.6 * (uu - 0.55) / 0.45); };
  var shape = function (m) { return crescent2(R, a0, head, function (u) { return wf(u) * 0.45 * m * jo[Math.round(u * n)]; }, function (u) { return wf(u) * 0.55 * m * ji[Math.round(u * n)]; }, n); };
  // にじみ / wash
  c.globalAlpha = 0.4 * (1 - dry); fillPts(c, shape(1.3), P.light, true); c.globalAlpha = 1;
  c.save();
  // かすれ:細い弧で食い破る / dry-brush streaks eaten out along the arc
  var ks = [rs(-0.4, -0.2), rs(-0.12, 0.05), rs(0.15, 0.3), rs(0.34, 0.44)];
  for (i = 0; i < 4; i++) {
    var kw = R * 0.32 * (0.035 + 0.1 * dry) * rs(0.6, 1.3), ka = a0 + span * frac * rs(0.2, 0.5);
    c.beginPath(); c.rect(-4000, -4000, 8000, 8000);
    pathSmooth(c, crescent(R + T * ks[i], ka, head + 0.3, function (u) { return kw * Math.min(1, u * 3); }, 0.5, 12)); c.clip('evenodd');
  }
  fillPts(c, shape(1), P.dark, true);
  c.restore();
  // 穂先のばらけ / bristles at the tip
  for (i = 0; i < 6; i++) {
    var br = R + T * lerp(-0.45, 0.4, i / 5) * 0.8, bl = rs(0.08, 0.3) * (frac > 0.9 ? 1 : 0.4);
    fillPts(c, crescent(br, head - 0.15, head + bl, function (u) { return T * 0.045 * Math.sin(Math.PI * Math.min(1, u * 1.3 + 0.2)); }, 0.5, 8), P.dark, true);
  }
  // 飛び散り / splatter
  var hx = Math.cos(head) * R, hy = Math.sin(head) * R, tx = -Math.sin(head), ty = Math.cos(head);
  if (p > 0.12) for (i = 0; i < 14; i++) {
    var d = rs(10, 150), nn = rs.pm(55), r = rs(1.5, 7) * (1 - dry * 0.6), pop = Math.min(1, (p - 0.12) * 8);
    disc(c, hx + tx * d * pop + (hx / R) * nn, hy + ty * d * pop + (hy / R) * nn, r, P.dark);
  }
} };

// ── 墨のしぶき / ink splat ──  opts: r
FX.inksplat = { dur: 18, draw: function (E) {
  var c = E.c, P = E.pal, p = E.p, R = E.o.r || 85, rs = E.rs(), rb = E.rb(), i, n = 11, pts = [];
  var dry = clamp((p - 0.45) / 0.5), g = back(p / 0.14) * (1 - dry * 0.3);
  if (g <= 0.02) return;
  for (i = 0; i < n; i++) {
    var a = i / n * TAU + rs.pm(0.15), len = R * rs(0.55, 1.5) * g, hw = rs(0.05, 0.11);
    pts.push([Math.cos(a - TAU / n / 2) * R * 0.4 * g, Math.sin(a - TAU / n / 2) * R * 0.4 * g]);
    pts.push([Math.cos(a - hw) * len, Math.sin(a - hw) * len]); pts.push([Math.cos(a + hw) * len, Math.sin(a + hw) * len]);
  }
  var holes = [];
  for (i = 0; i < 6; i++) holes.push([rs.pm(R * 0.7), rs.pm(R * 0.7), R * rs(0.45, 0.95) * dry]);
  c.globalAlpha = 0.4 * (1 - dry); fillPts(c, scalePts(pts, 1.18), P.light, true); c.globalAlpha = 1;
  c.save(); if (dry > 0) erode(c, holes, rb); fillPts(c, pts, P.dark, true); c.restore();
  for (i = 0; i < 12; i++) { var da = rs(TAU), dd = R * rs(1.1, 2.3) * g, dr = rs(2, 8) * (1 - dry); disc(c, Math.cos(da) * dd, Math.sin(da) * dd, dr, P.dark); }
} };

// ═════════════ 画面の演出 / screen effects(実時間で進む・ヒットストップ中も動く)═════════════

// ── 集中線 / concentration lines ──  opts: r(中の空き), count, color
FX.lines = { dur: 12, clock: 'real', screenSpace: true, screenOnly: true, draw: function (E) {
  var c = E.c, o = E.o, st = E.stage, x = o.x === undefined ? st.w / 2 : o.x, y = o.y === undefined ? st.h / 2 : o.y, rb = E.rb();
  var r0 = (o.r || Math.min(st.w, st.h) * 0.36), n = o.count || 70, far = Math.sqrt(st.w * st.w + st.h * st.h), out = clamp((1 - E.p) / 0.25);
  c.fillStyle = E.mono ? E.pal.ink : (o.color || '#0d0d12'); c.beginPath();
  for (var i = 0; i < n; i++) {
    var a = (i + rb()) / n * TAU, hw = rb(0.004, 0.02), ri = r0 * (1 + rb() * rb() * 1.1), keep = rb();
    if (keep > out + 0.1) continue;
    c.moveTo(x + Math.cos(a) * ri * 1.3, y + Math.sin(a) * ri * 0.82);
    c.lineTo(x + Math.cos(a - hw) * far, y + Math.sin(a - hw) * far); c.lineTo(x + Math.cos(a + hw) * far, y + Math.sin(a + hw) * far); c.closePath();
  }
  c.fill();
} };

// ── 平行のスピード線 / parallel speed lines ──  opts: dir, count, gap, color
FX.speedlines = { dur: 10, clock: 'real', screenSpace: true, screenOnly: true, draw: function (E) {
  var c = E.c, o = E.o, st = E.stage, rb = E.rb(), n = o.count || 46, far = Math.sqrt(st.w * st.w + st.h * st.h), gap = o.gap === undefined ? 70 : o.gap;
  c.translate(st.w / 2, o.y === undefined ? st.h / 2 : o.y); c.rotate(E.dir);
  c.fillStyle = E.mono ? E.pal.ink : (o.color || '#ffffff'); c.beginPath();
  for (var i = 0; i < n; i++) {
    var yy = rb.pm(st.h * 0.7); yy += yy < 0 ? -gap : gap;
    var len = far * rb(0.35, 1), xx = rb.pm(far * 0.5), w = rb(1, 6.5);
    c.moveTo(xx - len / 2, yy); c.lineTo(xx + len * 0.15, yy - w); c.lineTo(xx + len / 2, yy); c.lineTo(xx + len * 0.15, yy + w); c.closePath();
  }
  c.fill();
} };

// ── 白い光 / screen flash ──  opts: alpha, color
FX.flash = { dur: 6, clock: 'real', screen: function (it, st) {
  var a = [1, 0.55, 0.25][Math.min(2, it.di)] * (it.o.alpha === undefined ? 0.85 : it.o.alpha);
  if (a > st.screen.flash) { st.screen.flash = a; st.screen.flashColor = it.o.color || it.pal.core; }
} };

// ── 画面の揺れ / screen shake ──  opts: amp, axis('x'|'y')
FX.shake = { dur: 10, clock: 'real', step: 1, screen: function (it, st) {
  var rb = Rand(mix(it.seed, 1000 + it.di)), amp = (it.o.amp || 12) * Math.pow(it.power, 0.6) * Math.pow(1 - it.k / it.dur, 1.3);
  var x = (it.di % 2 ? 1 : -1) * amp * rb(0.6, 1), y = rb.pm(amp * 0.7);
  if (it.o.axis === 'x') y = 0; if (it.o.axis === 'y') { y = x; x = 0; }
  st.screen.shakeX += x; st.screen.shakeY += y;
} };

// ── ヒットストップ(世界の時計を止める)/ hit stop: freezes the world clock ──  opts: dur(コマ)
FX.hitstop = { dur: 4, clock: 'real', step: 1, start: function (it, st) { st.hitstopK = Math.max(st.hitstopK, it.dur); } };

// ── インパクトの白黒コマ / impact frames ──  opts: pattern([2,1] = 黒地→白地), hold(1 枚のコマ数)
FX.impact = { clock: 'real', step: 1, duration: function (o) { return (o.pattern || [2, 1]).length * (o.hold || 2); },
  screen: function (it, st) { var pt = it.o.pattern || [2, 1]; st.screen.impact = pt[Math.min(pt.length - 1, Math.floor(it.k / (it.o.hold || 2)))]; } };

// ═════════════════════════ 技(部品の組み合わせ)/ moves as data ═════════════════════════
// t はコマ(1/24 秒)。at は 'to'(的)・'from'(撃つ側)・'mid'・'screen'・'toFoot'・'fromFoot'。
// dir は度(0 = 右、90 = 下)。撃つ側が右にいるときは自動で左右が反転する。'aim' で的の方向。
// event は onEvent に届く合図(ダメージを与える瞬間など)。
MOVES.slash = { ja: '一文字斬り', en: 'Single Slash', element: 'plain', tracks: [
  { t: 0, fx: 'slash', at: 'to', dir: 20, r: 170 },
  { t: 2, event: 'hit' }, { t: 2, fx: 'hit', at: 'to' }, { t: 2, fx: 'hitstop', dur: 4 }, { t: 2, fx: 'shake', amp: 10 }
] };
MOVES.iai = { ja: '居合・一閃', en: 'Iai Flash', element: 'plain', tracks: [
  { t: 0, fx: 'charge', at: 'from', dur: 14, r: 120 }, { t: 0, fx: 'lines', at: 'to', dur: 14 },
  { t: 14, fx: 'cut', at: 'to', dir: -8, len: 900 }, { t: 14, fx: 'impact', pattern: [2, 1, 2], hold: 2 }, { t: 14, fx: 'hitstop', dur: 8 },
  { t: 16, event: 'hit' }, { t: 16, fx: 'slash', at: 'to', dir: -8, r: 200, span: 170 }, { t: 16, fx: 'hit', at: 'to', pw: 1.4 },
  { t: 16, fx: 'shake', amp: 16 }, { t: 18, fx: 'shockwave', at: 'to' }
] };
MOVES.flurry = { ja: '乱れ斬り', en: 'Blade Flurry', element: 'plain', tracks: [
  { t: 0, fx: 'slash', at: 'to', dir: 20, r: 150 }, { t: 1, event: 'hit' }, { t: 1, fx: 'hit', at: 'to', dx: -20, dy: -30, pw: 0.6 },
  { t: 3, fx: 'slash', at: 'to', dir: 160, r: 140, flip: -1 }, { t: 4, event: 'hit' }, { t: 4, fx: 'hit', at: 'to', dx: 25, dy: 10, pw: 0.6 },
  { t: 6, fx: 'slash', at: 'to', dir: -60, r: 160 }, { t: 7, event: 'hit' }, { t: 7, fx: 'hit', at: 'to', dx: -10, dy: 35, pw: 0.6 },
  { t: 9, fx: 'slash', at: 'to', dir: 110, r: 150, flip: -1 }, { t: 10, event: 'hit' }, { t: 10, fx: 'hit', at: 'to', dx: 15, dy: -25, pw: 0.6 },
  { t: 0, fx: 'shake', amp: 5, dur: 14 },
  { t: 16, fx: 'slash', at: 'to', dir: -15, r: 220, span: 170, pw: 1.3 }, { t: 18, event: 'hit' }, { t: 18, fx: 'impact', pattern: [1], hold: 2 },
  { t: 18, fx: 'hitstop', dur: 6 }, { t: 18, fx: 'hit', at: 'to', pw: 1.5 }, { t: 18, fx: 'shake', amp: 16 }, { t: 19, fx: 'shockwave', at: 'to' }
] };
MOVES.pillar = { ja: '炎柱', en: 'Flame Pillar', element: 'fire', tracks: [
  { t: 0, fx: 'charge', at: 'toFoot', dur: 12, r: 130 },
  { t: 12, fx: 'flame', at: 'toFoot', w: 200, h: 400 }, { t: 12, fx: 'shockwave', at: 'toFoot', tilt: 0.3, r: 260 }, { t: 12, event: 'hit' },
  { t: 12, fx: 'flash', alpha: 0.6 }, { t: 12, fx: 'hitstop', dur: 3 }, { t: 12, fx: 'shake', amp: 12, dur: 18 },
  { t: 15, fx: 'flame', at: 'toFoot', dx: -105, w: 90, h: 180 }, { t: 17, fx: 'flame', at: 'toFoot', dx: 110, w: 100, h: 200 },
  { t: 32, fx: 'smoke', at: 'to', dy: -70, r: 80 }
] };
MOVES.thunder = { ja: '落雷', en: 'Thunderbolt', element: 'thunder', tracks: [
  { t: 0, fx: 'bolt', at: 'toFoot', len: 640, w: 11 }, { t: 0, fx: 'flash', alpha: 0.8 },
  { t: 1, event: 'hit' }, { t: 1, fx: 'impact', pattern: [1], hold: 2 }, { t: 1, fx: 'hitstop', dur: 3 }, { t: 1, fx: 'hit', at: 'to', pw: 1.2 },
  { t: 2, fx: 'shockwave', at: 'toFoot', tilt: 0.3 }, { t: 2, fx: 'shake', amp: 14, dur: 14 },
  { t: 6, fx: 'bolt', at: 'toFoot', dx: -80, len: 640, pw: 0.7 }, { t: 9, fx: 'bolt', at: 'toFoot', dx: 90, len: 640, pw: 0.7 },
  { t: 12, fx: 'smoke', at: 'toFoot', dy: -30, r: 60 }
] };
MOVES.icelance = { ja: '氷槍', en: 'Ice Lance', element: 'ice', tracks: [
  { t: 0, fx: 'ice', at: 'toFoot', len: 250 }, { t: 2, event: 'hit' }, { t: 2, fx: 'hitstop', dur: 5 }, { t: 2, fx: 'shake', amp: 9 },
  { t: 2, fx: 'hit', at: 'to', pw: 0.9 }, { t: 15, fx: 'shockwave', at: 'toFoot', tilt: 0.3, r: 200 }
] };
MOVES.geyser = { ja: '水柱', en: 'Geyser', element: 'water', tracks: [
  { t: 0, fx: 'water', at: 'toFoot', h: 270 }, { t: 2, event: 'hit' }, { t: 1, fx: 'shake', amp: 8, dur: 12, axis: 'y' },
  { t: 2, fx: 'shockwave', at: 'toFoot', tilt: 0.3, r: 240 }
] };
MOVES.whirl = { ja: '旋風', en: 'Whirlwind', element: 'wind', tracks: [
  { t: 0, fx: 'wind', at: 'mid', dir: 0 }, { t: 5, fx: 'tornado', at: 'toFoot', h: 300 },
  { t: 8, event: 'hit' }, { t: 8, fx: 'hit', at: 'to', pw: 0.6, dx: -20 }, { t: 15, event: 'hit' }, { t: 15, fx: 'hit', at: 'to', pw: 0.6, dx: 20, dy: -30 },
  { t: 22, event: 'hit' }, { t: 22, fx: 'hit', at: 'to', pw: 0.7, dy: 20 }, { t: 6, fx: 'shake', amp: 5, dur: 26 }
] };
MOVES.beam = { ja: '気光砲', en: 'Spirit Cannon', element: 'light', tracks: [
  { t: 0, fx: 'aura', at: 'fromFoot', dur: 40 }, { t: 0, fx: 'charge', at: 'from', dx: 60, dur: 18, r: 150 }, { t: 8, fx: 'lines', at: 'from', dur: 10 },
  { t: 18, fx: 'beam', at: 'from', dx: 60, dir: 'aim', len: 'aim', hold: 14, w: 70 }, { t: 18, fx: 'flash', alpha: 0.7 },
  { t: 20, event: 'hit' }, { t: 20, fx: 'impact', pattern: [2, 1], hold: 2 }, { t: 20, fx: 'hitstop', dur: 4 }, { t: 20, fx: 'shake', amp: 11, dur: 24 },
  { t: 36, fx: 'explosion', at: 'to', r: 150 }, { t: 37, fx: 'shockwave', at: 'to', r: 260 }
] };
MOVES.blast = { ja: '大爆発', en: 'Big Blast', element: 'fire', tracks: [
  { t: 0, fx: 'charge', at: 'to', dur: 12, r: 210 },
  { t: 12, fx: 'impact', pattern: [2, 1, 2], hold: 2 }, { t: 12, fx: 'hitstop', dur: 6 }, { t: 12, fx: 'lines', at: 'to', dur: 10 },
  { t: 12, fx: 'explosion', at: 'to', r: 215 }, { t: 12, event: 'hit' }, { t: 13, fx: 'shockwave', at: 'to', r: 340 }, { t: 12, fx: 'shake', amp: 22, dur: 18 }
] };
MOVES.sakura = { ja: '桜花乱舞', en: 'Blossom Dance', element: 'sakura', tracks: [
  { t: 0, fx: 'cut', at: 'to', dir: -25, len: 520 }, { t: 1, event: 'hit' }, { t: 3, fx: 'cut', at: 'to', dir: 32, len: 520 }, { t: 4, event: 'hit' },
  { t: 6, fx: 'cut', at: 'to', dir: -82, len: 480 }, { t: 7, event: 'hit' }, { t: 4, fx: 'petals', at: 'to', count: 22 },
  { t: 12, fx: 'slash', at: 'to', dir: 10, r: 200, span: 165 }, { t: 14, event: 'hit' }, { t: 14, fx: 'impact', pattern: [1], hold: 2 }, { t: 14, fx: 'hitstop', dur: 5 },
  { t: 14, fx: 'hit', at: 'to', pw: 1.2 }, { t: 14, fx: 'shake', amp: 12 }, { t: 15, fx: 'petals', at: 'to', count: 44, r: 190 }
] };
MOVES.sumi = { ja: '墨一文字', en: 'Ink Stroke', element: 'sumi', tracks: [
  { t: 0, fx: 'ink', at: 'to', dir: 15, r: 200 }, { t: 3, event: 'hit' }, { t: 3, fx: 'impact', pattern: [1], hold: 3 }, { t: 3, fx: 'hitstop', dur: 6 },
  { t: 4, fx: 'inksplat', at: 'to', dx: 20, dy: 10 }, { t: 4, fx: 'shake', amp: 12 }, { t: 5, fx: 'hit', at: 'to', element: 'plain', pw: 0.9 }
] };
MOVES.awaken = { ja: '覚醒', en: 'Awakening', element: 'light', tracks: [
  { t: 0, fx: 'charge', at: 'from', dur: 16, r: 190 }, { t: 14, fx: 'flash', alpha: 0.7 },
  { t: 16, fx: 'aura', at: 'fromFoot', dur: 44, rx: 78, ry: 118 }, { t: 16, fx: 'shockwave', at: 'fromFoot', tilt: 0.3, r: 320 },
  { t: 16, fx: 'lines', at: 'from', dur: 14 }, { t: 16, fx: 'shake', amp: 8, dur: 16 }, { t: 16, event: 'buff' }
] };
MOVES.punch = { ja: '正拳突き', en: 'Straight Punch', element: 'plain', tracks: [
  { t: 0, fx: 'speedlines', at: 'to', dir: 0, dur: 10 }, { t: 4, event: 'hit' }, { t: 4, fx: 'hit', at: 'to', pw: 1.7 }, { t: 4, fx: 'impact', pattern: [1], hold: 2 },
  { t: 4, fx: 'hitstop', dur: 6 }, { t: 4, fx: 'shockwave', at: 'to', r: 270 }, { t: 4, fx: 'shake', amp: 18, axis: 'x' }, { t: 7, fx: 'smoke', at: 'to', dx: 70, r: 60 }
] };
(function () { for (var id in MOVES) MOVES[id].id = id; })();

// ═════════════════════════ 書き出し / export ═════════════════════════
function makeCanvas(w, h) {
  if (typeof document !== 'undefined') { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  throw new Error('AnimeVFX: no canvas here. Run this in a browser (or headless Chrome).');
}
function specStage(spec, opt, W, H, screen) {
  return new Stage({ width: W, height: H, seed: opt.seed === undefined ? 1 : opt.seed, step: opt.step || 2, element: opt.element || 'plain', screenFx: screen, impactScene: 'fill' });
}
function specPlay(st, spec, opt) {
  var seed = opt.seed === undefined ? 1 : opt.seed;
  if (spec.move) {
    var mo = { from: opt.from || { x: st.w * 0.25, y: st.h * 0.6 }, to: opt.to || { x: st.w * 0.68, y: st.h * 0.6 }, power: opt.power, seed: seed, step: opt.step, skip: opt.skip, foot: opt.foot };
    if (opt.element) mo.element = opt.element;
    st.playMove(spec.move, mo);
  } else {
    var o = {}, k; for (k in spec) if (k !== 'fx') o[k] = spec[k];
    if (o.x === undefined) o.x = opt.origin ? opt.origin.x : st.w / 2;
    if (o.y === undefined) o.y = opt.origin ? opt.origin.y : st.h / 2;
    if (o.seed === undefined) o.seed = seed;
    if (o.power === undefined && opt.power !== undefined) o.power = opt.power;
    if (!o.element && opt.element) o.element = opt.element;
    o.loop = false;
    st.play(spec.fx, o);
  }
}
function fnv(u32) { var h = 2166136261; for (var i = 0; i < u32.length; i++) { h = Math.imul(h ^ u32[i], 16777619); } return h >>> 0; }

// 連番のコマを作る。spec は { fx:'slash', ...opts } か { move:'iai' }。
// Render frames offline. Returns { frames:[{canvas,duration}], sequence, w, h, anchor, ... }.
function renderFrames(spec, opt) {
  opt = opt || {};
  if (typeof spec === 'string') spec = FX[spec] ? { fx: spec } : { move: spec };
  var W = opt.width || (spec.move ? 1280 : 1024), H = opt.height || (spec.move ? 720 : 1024), sc = opt.scale || 1;
  var overlay = opt.screen === 'overlay', maxK = opt.maxKoma || 240, pad = opt.pad === undefined ? 2 : opt.pad;
  var cw = Math.round(W * sc), ch = Math.round(H * sc);
  var cv = makeCanvas(cw, ch), ctx = cv.getContext('2d', { willReadFrequently: true });
  var events = [], screen = [], per = [], koma = 0, i;
  // 1 回目:範囲と、同じ絵の続き(止め)を調べる / pass 1: bounds and held drawings
  var st = specStage(spec, opt, W, H, overlay);
  st.onEvent = function (type, d) { events.push({ k: Math.round(st.Tk), type: type, x: d.x, y: d.y }); };
  specPlay(st, spec, opt); st.update(0);
  var x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (koma = 0; koma < maxK; koma++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cw, ch); ctx.setTransform(sc, 0, 0, sc, 0, 0);
    st.render(ctx);
    var d = ctx.getImageData(0, 0, cw, ch), u = new Uint32Array(d.data.buffer), a = d.data;
    var fx0 = cw, fy0 = ch, fx1 = -1, fy1 = -1, cov = 0, x, y, row;
    for (y = 0; y < ch; y++) { row = y * cw; for (x = 0; x < cw; x++) if (u[row + x] >>> 24) { cov++; if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; if (y < fy0) fy0 = y; if (y > fy1) fy1 = y; } }
    var s = st.screen, full = overlay && (s.impact || s.flash > 0);
    var corners = (a[3] > 250) + (a[(cw - 1) * 4 + 3] > 250) + (a[(cw * (ch - 1)) * 4 + 3] > 250) + (a[(cw * ch - 1) * 4 + 3] > 250);
    var touch = fx1 >= 0 && (fx0 === 0 || fy0 === 0 || fx1 === cw - 1 || fy1 === ch - 1);
    per.push({ hash: fnv(u), cov: cov, touch: touch && !full && !overlay, full: !!full, corners: corners, blank: fx1 < 0 });
    if (fx1 >= 0 && !full) { if (fx0 < x0) x0 = fx0; if (fy0 < y0) y0 = fy0; if (fx1 > x1) x1 = fx1; if (fy1 > y1) y1 = fy1; }
    if (s.shakeX || s.shakeY || s.impact || s.flash || s.frozen) screen.push({ k: koma, shake: [Math.round(s.shakeX * 10) / 10, Math.round(s.shakeY * 10) / 10], impact: s.impact, flash: Math.round(s.flash * 100) / 100, hitstop: s.frozen });
    st.update(1 / KOMA);
    if (!st.busy()) { koma++; break; }
  }
  var total = koma, truncated = st.busy();
  while (total > 1 && per[total - 1].blank) total--;                      // 末尾の空コマを落とす / trim trailing blanks
  if (x1 < 0 || opt.crop === false || overlay) { x0 = 0; y0 = 0; x1 = cw - 1; y1 = ch - 1; }
  else { x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(cw - 1, x1 + pad); y1 = Math.min(ch - 1, y1 + pad); }
  var fw = x1 - x0 + 1, fh = y1 - y0 + 1;
  // 2 回目:同じ種でもう一度描き、切り出した大きさで残す / pass 2: re-render (same seed) into cropped cells
  var st2 = specStage(spec, opt, W, H, overlay), frames = [], sequence = [], prev = null;
  specPlay(st2, spec, opt); st2.update(0);
  for (koma = 0; koma < total; koma++) {
    if (prev !== null && per[koma].hash === prev && opt.dedupe !== false) { frames[frames.length - 1].duration++; }
    else {
      var fc = makeCanvas(fw, fh), fctx = fc.getContext('2d');
      fctx.setTransform(sc, 0, 0, sc, -x0, -y0); st2.render(fctx);
      frames.push({ canvas: fc, duration: 1, koma: koma, stat: per[koma] });
    }
    prev = per[koma].hash; sequence.push(frames.length - 1);
    st2.update(1 / KOMA);
  }
  var ox = spec.move ? 0 : ((spec.x === undefined ? (opt.origin ? opt.origin.x : W / 2) : spec.x) * sc - x0);
  var oy = spec.move ? 0 : ((spec.y === undefined ? (opt.origin ? opt.origin.y : H / 2) : spec.y) * sc - y0);
  return {
    name: opt.name || (spec.move ? (typeof spec.move === 'string' ? spec.move : (spec.move.id || 'move')) : spec.fx),
    spec: spec, seed: opt.seed === undefined ? 1 : opt.seed, step: opt.step || 2, fps: KOMA, element: opt.element || null,
    frames: frames, sequence: sequence, komaCount: total, w: fw, h: fh,
    anchor: { x: ox, y: oy }, bbox: { x: x0, y: y0, w: fw, h: fh }, source: { w: cw, h: ch }, scale: sc,
    events: events, screen: screen, overlay: overlay, truncated: truncated, per: per.slice(0, total)
  };
}

// スプライトシートにまとめる / pack into a uniform-grid sprite sheet
function makeSheet(res, opt) {
  opt = opt || {};
  var n = res.frames.length, cols = opt.cols || Math.max(1, Math.min(n, Math.round(Math.sqrt(n * res.h / res.w)))), rows = Math.ceil(n / cols);
  var cv = makeCanvas(cols * res.w, rows * res.h), ctx = cv.getContext('2d'), rects = [];
  for (var i = 0; i < n; i++) {
    var x = (i % cols) * res.w, y = Math.floor(i / cols) * res.h;
    ctx.drawImage(res.frames[i].canvas, x, y); rects.push({ x: x, y: y, w: res.w, h: res.h });
  }
  return { canvas: cv, cols: cols, rows: rows, cellW: res.w, cellH: res.h, count: n, rects: rects, w: cv.width, h: cv.height };
}
function pad4(i) { return ('0000' + i).slice(-4); }
function buildMeta(res, sheet) {
  var nm = res.name, ms = 1000 / KOMA, frames = [], hash = {};
  for (var i = 0; i < res.frames.length; i++) {
    var f = res.frames[i], r = sheet ? sheet.rects[i] : null;
    frames.push({ index: i, koma: f.koma, duration: f.duration, ms: Math.round(f.duration * ms * 100) / 100, sheet: r });
    if (r) hash[nm + '_' + pad4(i)] = { frame: { x: r.x, y: r.y, w: r.w, h: r.h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w: r.w, h: r.h }, sourceSize: { w: r.w, h: r.h }, duration: Math.round(f.duration * ms) };
  }
  var meta = { generator: 'anime-attack-vfx ' + VERSION + ' (https://entame-skill.jp)', name: nm, seed: res.seed, step: res.step, fps: KOMA, komaCount: res.komaCount,
    frame: { w: res.w, h: res.h }, anchor: { x: Math.round(res.anchor.x * 100) / 100, y: Math.round(res.anchor.y * 100) / 100 },
    sequenceFiles: nm + '_%04d.png (' + res.komaCount + ' files, ' + KOMA + ' fps)', frames: frames, sequence: res.sequence, events: res.events, screen: res.screen };
  if (sheet) meta.sheet = { file: nm + '_sheet.png', w: sheet.w, h: sheet.h, cols: sheet.cols, rows: sheet.rows, cellW: sheet.cellW, cellH: sheet.cellH, count: sheet.count };
  var atlas = sheet ? { frames: hash, meta: { app: 'anime-attack-vfx', version: VERSION, image: nm + '_sheet.png', format: 'RGBA8888', size: { w: sheet.w, h: sheet.h }, scale: '1' } } : null;
  return { meta: meta, atlas: atlas };
}

// ── ZIP(圧縮なし)/ store-only ZIP ──
var CRC = null;
function crc32(b) {
  if (!CRC) { CRC = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  var r = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) r = CRC[(r ^ b[i]) & 255] ^ (r >>> 8);
  return (r ^ 0xFFFFFFFF) >>> 0;
}
function utf8(s) { if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s); var o = []; s = unescape(encodeURIComponent(s)); for (var i = 0; i < s.length; i++) o.push(s.charCodeAt(i)); return new Uint8Array(o); }
function zipStore(files) {   // files: [{ name, data: Uint8Array }]
  var parts = [], central = [], off = 0, i;
  function hdr(n) { return new DataView(new ArrayBuffer(n)); }
  for (i = 0; i < files.length; i++) {
    var f = files[i], nm = utf8(f.name), crc = crc32(f.data), h = hdr(30);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nm, f.data);
    var c = hdr(46);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nm);
    off += 30 + nm.length + f.data.length;
  }
  var csize = 0; for (i = 0; i < central.length; i++) csize += central[i].length;
  var e = hdr(22); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  var all = parts.concat(central, [new Uint8Array(e.buffer)]), total = 0;
  for (i = 0; i < all.length; i++) total += all[i].length;
  var out = new Uint8Array(total), p = 0;
  for (i = 0; i < all.length; i++) { out.set(all[i], p); p += all[i].length; }
  return out;
}
function canvasPng(cv) {
  return new Promise(function (ok, ng) {
    if (cv.convertToBlob) cv.convertToBlob({ type: 'image/png' }).then(function (b) { return b.arrayBuffer(); }).then(function (ab) { ok(new Uint8Array(ab)); }, ng);
    else cv.toBlob(function (b) { if (!b) return ng(new Error('toBlob failed')); b.arrayBuffer().then(function (ab) { ok(new Uint8Array(ab)); }, ng); }, 'image/png');
  });
}
var README_TXT = [
  'anime-attack-vfx export / 書き出し',
  '',
  'seq/NAME_0000.png ...  transparent PNG sequence, 24 fps (held drawings are repeated) / 透明 PNG の連番(24fps。止めのコマは同じ絵が続く)',
  'sheet/NAME_sheet.png   sprite sheet, uniform grid, one cell per drawing / スプライトシート(同じ大きさのマス、絵 1 枚につき 1 マス)',
  'sheet/NAME_sheet.json  cell size, anchor (effect origin inside the cell), per-drawing duration in koma (1/24 s), events, screen track',
  'sheet/NAME_atlas.json  TexturePacker-style JSON Hash for Phaser: this.load.atlas(key, png, json)',
  '',
  'Video (alpha):  ffmpeg -framerate 24 -i seq/NAME_%04d.png -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le NAME.mov',
  'WebM (alpha):   ffmpeg -framerate 24 -i seq/NAME_%04d.png -c:v libvpx-vp9 -pix_fmt yuva420p NAME.webm',
  'Unity:  import the sheet, Sprite Mode = Multiple, slice by Cell Size (cellW x cellH), Alpha Is Transparency = on. Pivot = anchor / cell size (flip y).',
  'Godot:  Sprite2D/AnimatedSprite2D with hframes = cols, vframes = rows. Use each drawing\'s duration (koma / 24 s).',
  'Colors are straight (non-premultiplied) alpha. MIT License.'
].join('\n');

// ZIP にまとめる(連番+シート+JSON)/ returns Promise<{ blob, bytes, files, meta, atlas, sheet, check }>
function exportZip(res, opt) {
  opt = opt || {};
  var nm = res.name, sheet = opt.sheet === false ? null : makeSheet(res, opt), mm = buildMeta(res, sheet), files = [];
  var jobs = res.frames.map(function (f) { return canvasPng(f.canvas); });
  if (sheet) jobs.push(canvasPng(sheet.canvas));
  return Promise.all(jobs).then(function (pngs) {
    if (opt.sequence !== false) for (var k = 0; k < res.sequence.length; k++) files.push({ name: nm + '/seq/' + nm + '_' + pad4(k) + '.png', data: pngs[res.sequence[k]] });
    if (sheet) {
      files.push({ name: nm + '/sheet/' + nm + '_sheet.png', data: pngs[pngs.length - 1] });
      files.push({ name: nm + '/sheet/' + nm + '_sheet.json', data: utf8(JSON.stringify(mm.meta, null, 1)) });
      files.push({ name: nm + '/sheet/' + nm + '_atlas.json', data: utf8(JSON.stringify(mm.atlas)) });
    }
    files.push({ name: nm + '/README.txt', data: utf8(README_TXT.replace(/NAME/g, nm)) });
    if (opt._tamper) opt._tamper(files, res);                                          // 点検の点検用 / for testing the checker
    var bytes = zipStore(files), check = checkExport(res, sheet, files);
    return { bytes: bytes, blob: typeof Blob !== 'undefined' ? new Blob([bytes], { type: 'application/zip' }) : null, files: files.map(function (f) { return { name: f.name, size: f.data.length }; }), meta: mm.meta, atlas: mm.atlas, sheet: sheet, check: check };
  });
}
function download(blob, filename) {
  var a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
}

// ── 書き出しの抜けの点検 / export check ──
// 切れ・背景が抜けていない・空のコマ・連番の欠け・マスの大きさ・シートの大きさ・終わりの切れ を調べる。
function checkExport(res, sheet, files) {
  var issues = [], per = res.per, i, n = res.frames.length;
  function add(level, code, ja, en) { issues.push({ level: level, code: code, ja: ja, en: en }); }
  var blankAll = true, peak = 0, touch = 0, opaque = 0;
  for (i = 0; i < per.length; i++) { if (!per[i].blank) blankAll = false; if (per[i].cov > peak) peak = per[i].cov; if (per[i].touch) touch++; if (!res.overlay && per[i].corners === 4 && per[i].cov > res.source.w * res.source.h * 0.97) opaque++; }
  if (!n || blankAll) add('error', 'empty', '何も描かれていない', 'Nothing was drawn');
  if (touch) add('error', 'clipped', touch + ' コマで絵が枠の端に届いている(切れている)。width/height を大きくするか、len・r・scale を小さくする', touch + ' frame(s) touch the canvas edge (clipped). Use a larger width/height, or a smaller len/r/scale');
  if (opaque) add('error', 'opaque', opaque + ' コマで背景が抜けていない(全面が不透明)', opaque + ' frame(s) are fully opaque (background is not transparent)');
  if (res.truncated) add('error', 'truncated', 'maxKoma に達して途中で切れた', 'Hit maxKoma before the effect finished');
  var sum = 0; for (i = 0; i < n; i++) { sum += res.frames[i].duration; if (res.frames[i].canvas.width !== res.w || res.frames[i].canvas.height !== res.h) add('error', 'cell', '絵 ' + i + ' の大きさがそろっていない', 'Drawing ' + i + ' has a different size'); }
  if (sum !== res.komaCount || res.sequence.length !== res.komaCount) add('error', 'count', 'コマ数が合わない(' + sum + ' / ' + res.sequence.length + ' / ' + res.komaCount + ')', 'Frame counts disagree');
  for (i = 0; i < res.sequence.length; i++) if (res.sequence[i] < 0 || res.sequence[i] >= n || (i && res.sequence[i] - res.sequence[i - 1] > 1)) { add('error', 'sequence', '連番が飛んでいる(' + i + ')', 'Sequence skips a drawing at ' + i); break; }
  var run = 0, maxRun = 0, seen = false;
  for (i = 0; i < per.length; i++) { if (per[i].blank) { if (seen) run++; } else { seen = true; if (run > maxRun) maxRun = run; run = 0; } }
  if (maxRun >= 6) add('warn', 'gap', '途中に空のコマが ' + maxRun + ' コマ続く', maxRun + ' blank frames in the middle');
  if (per.length && peak && per[per.length - 1].cov > peak * 0.3 && !res.overlay && !(res.spec.fx && FX[res.spec.fx] && FX[res.spec.fx].endsBright)) add('warn', 'tail', '最後のコマにまだ大きく絵が残っている(消え切る前に終わっている)', 'The last frame still shows a lot (cut off before it fades)');
  if (sheet) {
    if (sheet.count !== n || sheet.rects.length !== n) add('error', 'sheetCount', 'シートのマスの数が絵の数と合わない', 'Sheet cell count does not match');
    if (sheet.w > 8192 || sheet.h > 8192) add('error', 'sheetSize', 'シートが 8192px を超える(' + sheet.w + '×' + sheet.h + ')。scale を下げる', 'Sheet is larger than 8192px. Lower the scale');
    else if (sheet.w > 4096 || sheet.h > 4096) add('warn', 'sheetSize', 'シートが 4096px を超える(' + sheet.w + '×' + sheet.h + ')。スマホで読めないことがある。scale を下げる', 'Sheet is larger than 4096px; some mobile GPUs cannot load it. Lower the scale');
  }
  if (files) {                                             // 連番の欠けと PNG の中身 / missing numbers and PNG headers
    var seq = files.filter(function (f) { return /\/seq\//.test(f.name); });
    if (seq.length && seq.length !== res.komaCount) add('error', 'missing', '連番の枚数が合わない(' + seq.length + ' / ' + res.komaCount + ')', 'Sequence file count mismatch (' + seq.length + ' / ' + res.komaCount + ')');
    for (i = 0; i < seq.length; i++) {
      var d = seq[i].data, okName = seq[i].name.slice(-8) === pad4(i) + '.png';
      var sig = d && d.length > 26 && d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4E && d[3] === 0x47;
      var w = sig ? ((d[16] << 24) | (d[17] << 16) | (d[18] << 8) | d[19]) : 0, h = sig ? ((d[20] << 24) | (d[21] << 16) | (d[22] << 8) | d[23]) : 0, ct = sig ? d[25] : -1;
      if (!okName) { add('error', 'missing', '連番の番号が欠けている(' + seq[i].name + ')', 'Sequence numbering is broken at ' + seq[i].name); break; }
      if (!sig || w !== res.w || h !== res.h) { add('error', 'png', seq[i].name + ' が正しい PNG でない・大きさが違う', seq[i].name + ' is not a valid PNG of the cell size'); break; }
      if (ct !== 6) { add('error', 'alpha', seq[i].name + ' に透明の情報がない(RGBA でない)', seq[i].name + ' has no alpha channel'); break; }
    }
  }
  var errs = issues.filter(function (x) { return x.level === 'error'; }).length;
  return { ok: errs === 0, errors: errs, warnings: issues.length - errs, issues: issues,
    stats: { drawings: n, koma: res.komaCount, seconds: Math.round(res.komaCount / KOMA * 100) / 100, cell: res.w + 'x' + res.h, sheet: sheet ? sheet.w + 'x' + sheet.h : null } };
}

// ── 60fps の負荷の点検 / performance check ──
// 指定の部品か技を繰り返し再生して、1 フレームの描画時間(ミリ秒)を測る。
function bench(spec, opt) {
  opt = opt || {};
  if (typeof spec === 'string') spec = FX[spec] ? { fx: spec } : { move: spec };
  var W = opt.width || 1280, H = opt.height || 720, frames = opt.frames || 180, budget = opt.budgetMs || 4, dpr = opt.dpr || 1;
  var cv = opt.canvas || makeCanvas(Math.round(W * dpr), Math.round(H * dpr)), ctx = cv.getContext('2d', { willReadFrequently: true }), st = specStage(spec, opt, W, H, true), times = [], n = 0, i;   // CPU で描いて測る(GPU より遅い側の見積もり)/ measured with CPU rasterization
  for (i = 0; i < frames; i++) {
    if (!st.busy()) { var o2 = {}; for (var k in opt) o2[k] = opt[k]; o2.seed = (opt.seed || 1) + n++; specPlay(st, spec, o2); }
    st.update(1 / 60);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var t0 = now(); st.render(ctx);
    if (opt.flush !== false) ctx.getImageData(0, 0, 1, 1);                 // 描画を確定させてから測る / force rasterization
    times.push(now() - t0);
  }
  times.sort(function (a, b) { return a - b; });
  var sum = 0; for (i = 0; i < times.length; i++) sum += times[i];
  var r = { name: spec.move ? (spec.move.id || spec.move) : spec.fx, frames: frames, avgMs: sum / frames, p95Ms: times[Math.floor(frames * 0.95)], maxMs: times[frames - 1], budgetMs: budget };
  r.ok = r.p95Ms <= budget;
  return r;
}

// ═════════════════════════ 公開する API / public API ═════════════════════════
var VERSION = '1.0.0';
var AnimeVFX = {
  version: VERSION, KOMA: KOMA,
  create: function (o) { return new Stage(o); },
  Stage: Stage, effects: FX, moves: MOVES, elements: ELEMENTS,
  // 自分の部品を足す / add your own effect:  AnimeVFX.register('myfx', { dur: 12, draw(E) { ... } })
  register: function (name, def) { FX[name] = def; return def; },
  // 自分の技を足す / add your own move:  AnimeVFX.defineMove('mymove', { ja, en, element, tracks: [...] })
  defineMove: function (id, def) { def.id = id; MOVES[id] = def; return def; },
  // 自分の属性の色を足す / add your own element colors
  defineElement: function (id, colors) { ELEMENTS[id] = colors; return colors; },
  palette: palette,
  renderFrames: renderFrames, makeSheet: makeSheet, buildMeta: buildMeta, exportZip: exportZip, download: download, checkExport: checkExport, bench: bench,
  util: { Rand: Rand, mix: mix, hashStr: hashStr, clamp: clamp, lerp: lerp, eo: eo, ei: ei, eio: eio, back: back, fract: fract,
    pathSmooth: pathSmooth, pathPoly: pathPoly, fillPts: fillPts, ribbon: ribbon, crescent: crescent, crescent2: crescent2, star: star, sliver: sliver,
    lump: lump, disc: disc, erode: erode, flameBlob: flameBlob, scalePts: scalePts, zipStore: zipStore, crc32: crc32 }
};
if (typeof module !== 'undefined' && module.exports) module.exports = AnimeVFX;
else root.AnimeVFX = AnimeVFX;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
