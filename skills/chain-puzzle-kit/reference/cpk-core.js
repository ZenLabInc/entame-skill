/* chain-puzzle-kit / cpk-core.js — shared parts (MIT)
 * 共通の部品:種つきの乱数・1 日 1 問の種・保存・日英の文言・入力(キーボードとタッチ)
 * Works in browsers (window.CPK) and Node (require / globalThis.CPK). No dependencies.
 */
(function (root) {
  'use strict';
  var CPK = root.CPK || (root.CPK = {});
  CPK.version = '1.0.0';

  /* ---- seeded random 種つきの乱数(同じ種なら同じ並び) ---- */
  CPK.rng = function (seed) {
    var s = (seed >>> 0) || 1;
    function f() {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    f.int = function (n) { return Math.floor(f() * n); };
    f.pick = function (a) { return a[f.int(a.length)]; };
    f.range = function (a, b) { return a + f() * (b - a); };
    f.get = function () { return s; };
    f.set = function (v) { s = v >>> 0; };
    return f;
  };

  CPK.hash = function (str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  /* ---- daily seed 1 日 1 問:日付から種を作る ----
   * The day changes at 00:00 in UTC+9 by default, so everyone in the world gets the same puzzle. */
  CPK.dateKey = function (date, offsetHours) {
    var d = new Date((date ? +date : Date.now()) + (offsetHours == null ? 9 : offsetHours) * 3600000);
    var m = d.getUTCMonth() + 1, day = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  };
  CPK.dailySeed = function (salt, date, offsetHours) {
    return CPK.hash(CPK.dateKey(date, offsetHours) + '|' + (salt || '')) || 1;
  };

  /* ---- storage 保存(続きから・設定・今日の記録)。localStorage が無ければメモリに置く ---- */
  CPK.store = function (prefix) {
    var mem = {}, ls = null;
    try { ls = root.localStorage; var k = prefix + '__t'; ls.setItem(k, '1'); ls.removeItem(k); } catch (e) { ls = null; }
    return {
      get: function (key, fallback) {
        try { var v = ls ? ls.getItem(prefix + key) : mem[key]; return v == null ? fallback : JSON.parse(v); }
        catch (e) { return fallback; }
      },
      set: function (key, value) {
        var v = JSON.stringify(value);
        try { if (ls) ls.setItem(prefix + key, v); else mem[key] = v; } catch (e) { mem[key] = v; }
      },
      del: function (key) { try { if (ls) ls.removeItem(prefix + key); } catch (e) {} delete mem[key]; }
    };
  };

  /* ---- words 日英の文言 ---- t('score') / t('chain', {n: 3}) / t.set('en') */
  CPK.i18n = function (dict, lang) {
    function t(key, vars) {
      var s = (dict[t.lang] && dict[t.lang][key]);
      if (s == null) s = (dict.en && dict.en[key]);
      if (s == null) return key;
      if (vars) for (var k in vars) s = s.split('{' + k + '}').join(vars[k]);
      return s;
    }
    t.lang = lang || CPK.detectLang();
    t.set = function (l) { t.lang = l; };
    t.dict = dict;
    return t;
  };
  CPK.detectLang = function () {
    try { return /^ja/i.test(root.navigator.language || '') ? 'ja' : 'en'; } catch (e) { return 'en'; }
  };

  /* ---- pointer 指とマウス:キャンバスの中の座標(CSS ピクセル)で受け取る ---- */
  CPK.pointer = function (canvas, h) {
    var active = null;
    function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp, type: e.pointerType }; }
    function down(e) {
      if (active !== null) return;
      active = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      if (h.down) h.down(pos(e));
      e.preventDefault();
    }
    function move(e) {
      if (active === null) { if (h.hover && e.pointerType === 'mouse') h.hover(pos(e)); return; }
      if (e.pointerId !== active) return;
      if (h.move) h.move(pos(e));
      e.preventDefault();
    }
    function up(e) {
      if (e.pointerId !== active) return;
      active = null;
      if (h.up) h.up(pos(e), e.type === 'pointercancel');
    }
    canvas.style.touchAction = 'none';            // 指でなぞってもページが動かないようにする
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    return function () {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    };
  };

  /* ---- keys キーボード:押しっぱなしの連続入力(repeat に入れたキーだけ) ----
   * map: { ArrowLeft: 'left', ... }  handler(action, isRepeat)  release(action) */
  CPK.keys = function (target, map, handler, opts) {
    opts = opts || {};
    var first = opts.delay || 170, rate = opts.rate || 55, rep = opts.repeat || [], held = {}, timers = {};
    function kd(e) {
      var a = map[e.code] || map[e.key];
      if (!a) return;
      e.preventDefault();
      if (held[a]) return;
      held[a] = true;
      handler(a, false);
      if (rep.indexOf(a) >= 0) {
        timers[a] = setTimeout(function tick() { if (!held[a]) return; handler(a, true); timers[a] = setTimeout(tick, rate); }, first);
      }
    }
    function ku(e) {
      var a = map[e.code] || map[e.key];
      if (!a) return;
      held[a] = false; clearTimeout(timers[a]);
      if (opts.release) opts.release(a);
    }
    function blur() { for (var a in held) { if (held[a] && opts.release) opts.release(a); held[a] = false; clearTimeout(timers[a]); } }
    target.addEventListener('keydown', kd);
    target.addEventListener('keyup', ku);
    root.addEventListener && root.addEventListener('blur', blur);
    return function () {
      blur();
      target.removeEventListener('keydown', kd);
      target.removeEventListener('keyup', ku);
      root.removeEventListener && root.removeEventListener('blur', blur);
    };
  };

  CPK.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  CPK.assign = function (a) { for (var i = 1; i < arguments.length; i++) { var b = arguments[i]; if (b) for (var k in b) a[k] = b[k]; } return a; };

  /* level names 強さ 4 段階 */
  CPK.LEVELS = [null, { ja: 'やさしい', en: 'Easy' }, { ja: 'ふつう', en: 'Normal' }, { ja: 'つよい', en: 'Hard' }, { ja: '名人', en: 'Master' }];

  if (typeof module !== 'undefined' && module.exports) module.exports = CPK;
})(typeof globalThis !== 'undefined' ? globalThis : this);
