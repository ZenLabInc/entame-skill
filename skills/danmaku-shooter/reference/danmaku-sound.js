/* danmaku-sound.js — music and effects made with WebAudio, no audio files. MIT.
 * 音は全部その場で合成。箏は「はじいた弦」の計算(Karplus-Strong)で作り、都節の音階で弾く。
 * const s = DanmakuSound.create(); s.start()(最初の操作のときに呼ぶ); s.play('bomb'); s.music('stage' | 'boss' | null)
 */
(function (root, factory) { root.DanmakuSound = factory(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // 都節音階:レ ミ♭ ソ ラ シ♭
  const SCALE = [0, 1, 5, 7, 8], note = d => 62 + Math.floor(d / 5) * 12 + SCALE[((d % 5) + 5) % 5], hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // 1 文字 = 16 分音符。数字・英字 = 音の高さ(0 = レ、5 で 1 オクターブ)、. = 休み
  const SONGS = {
    stage: { bpm: 126, lead: ['5..7..8.7.5.4...', '5..7..8.a.8.7...', '8.7.5.4.5...3...', '2.3.5.4.3.2.0...'], back: ['0.2.3.2.0.2.3.2.', '1.3.4.3.1.3.4.3.'], drum: 'x...o...x..xo...', bass: ['0.......0...0...', '1.......1...3...'] },
    boss: { bpm: 152, lead: ['5.5.7.8.a.8.7.5.', '8.8.a.c.a.8.7.8.', '7.8.7.5.4.5.4.3.', '2.3.5.7.8.7.5...'], back: ['0235023502350235', '1346134613461346'], drum: 'x..xo.x.x.xxo.xo', bass: ['0..0..0.0..0..0.', '1..1..1.3..3..3.'] },
  };
  function create(opt) {
    let ac = opt && opt.context || null, master, mus, fx, noise, vol = 0.7, timer = 0, song = null, step = 0, next = 0; const koto = new Map(), last = {};
    function build() {
      master = ac.createGain(); master.gain.value = vol; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; master.connect(lim); lim.connect(ac.destination);
      mus = ac.createGain(); mus.gain.value = 0.5; mus.connect(master); fx = ac.createGain(); fx.gain.value = 0.8; fx.connect(master);
      const d = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(); d.delayTime.value = 0.27; fb.gain.value = 0.3; wet.gain.value = 0.22; mus.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(master);
      const n = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), a = n.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; noise = n;
    }
    function start() { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); } if (!master) build(); if (!(opt && opt.context) && ac.state === 'suspended') ac.resume(); }
    function string(m) {                     // はじいた弦
      if (koto.has(m)) return koto.get(m); const sr = ac.sampleRate, N = Math.max(2, Math.round(sr / hz(m))), L = Math.floor(sr * 1.5), b = ac.createBuffer(1, L, sr), y = b.getChannelData(0); let p = 0;
      for (let i = 0; i < N; i++) { const w = Math.random() * 2 - 1; p = p * 0.45 + w * 0.55; y[i] = p; } for (let i = N; i < L; i++) y[i] = (y[i - N] * 0.52 + y[i - N + (i > N ? -1 : 0)] * 0.48) * 0.9965;
      let mx = 0; for (let i = 0; i < L; i++) mx = Math.max(mx, Math.abs(y[i])); for (let i = 0; i < L; i++) y[i] *= (1 - i / L) / mx; koto.set(m, b); return b;
    }
    function pluck(m, t, g, out) { const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = string(m); v.gain.value = g; s.connect(v); v.connect(out || mus); s.start(t); }
    function tone(o) { const s = ac.createOscillator(), v = ac.createGain(), t = o.t || ac.currentTime; s.type = o.w || 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + o.d); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(o.g, t + (o.a || 0.004)); v.gain.exponentialRampToValueAtTime(0.0001, t + o.d); s.connect(v); v.connect(o.out || fx); s.start(t); s.stop(t + o.d + 0.02); }
    function hiss(o) { const s = ac.createBufferSource(), v = ac.createGain(), q = ac.createBiquadFilter(), t = o.t || ac.currentTime; s.buffer = noise; s.loop = true; q.type = o.type || 'bandpass'; q.frequency.setValueAtTime(o.f, t); if (o.f2) q.frequency.exponentialRampToValueAtTime(o.f2, t + o.d); q.Q.value = o.q || 1; v.gain.setValueAtTime(o.g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + o.d); s.connect(q); q.connect(v); v.connect(o.out || fx); s.start(t, Math.random() * 0.5); s.stop(t + o.d + 0.02); }
    const taiko = (t, g, hi) => { tone({ t, f: hi ? 210 : 120, f2: hi ? 120 : 46, d: hi ? 0.14 : 0.32, g, out: mus }); hiss({ t, f: hi ? 1800 : 500, d: 0.05, g: g * 0.35, out: mus }); };
    const FX = {
      shot: () => hiss({ f: 3400, f2: 1800, d: 0.04, g: 0.13, q: 2 }), hit: () => tone({ f: 900, f2: 500, d: 0.03, g: 0.09, w: 'triangle' }), graze: () => tone({ f: 2300, f2: 3100, d: 0.06, g: 0.2, w: 'triangle' }), fire: () => tone({ f: 640, f2: 420, d: 0.05, g: 0.06, w: 'triangle' }),
      laser: () => { tone({ f: 180, f2: 740, d: 0.7, g: 0.13, w: 'sawtooth' }); }, kill: () => { hiss({ f: 1600, f2: 300, d: 0.24, g: 0.6 }); pluck(note(9), ac.currentTime, 0.4, fx); },
      phase: () => { const t = ac.currentTime; taiko(t, 0.7); taiko(t + 0.16, 0.5); [0, 2, 4, 5, 7, 9].forEach((d, i) => pluck(note(d), t + 0.12 + i * 0.05, 0.34, fx)); },
      phaseend: () => { hiss({ f: 900, f2: 5000, d: 0.7, g: 0.2 }); [9, 7, 5, 4, 2, 0].forEach((d, i) => pluck(note(d + 5), ac.currentTime + i * 0.045, 0.28, fx)); },
      bomb: () => { const t = ac.currentTime; tone({ f: 300, f2: 1500, d: 0.22, g: 0.07 }); tone({ t: t + 0.2, f: 110, f2: 30, d: 1, g: 0.8 }); hiss({ t: t + 0.2, f: 1400, f2: 160, d: 1.3, g: 0.45 }); hiss({ t: t + 0.55, f: 6000, f2: 3000, d: 0.9, g: 0.1, q: 3 }); },
      struck: () => { tone({ f: 1100, f2: 120, d: 0.3, g: 0.6, w: 'square' }); }, miss: () => { hiss({ f: 1800, f2: 120, d: 0.7, g: 0.9 }); tone({ f: 330, f2: 44, d: 0.8, g: 0.8, w: 'triangle' }); },
      boss: () => { const t = ac.currentTime; for (let i = 0; i < 6; i++) taiko(t + i * (0.24 - i * 0.022), 0.3 + i * 0.08); }, bossdown: () => { FX.bomb(); FX.phaseend(); }, reward: () => [5, 7, 9, 10].forEach((d, i) => pluck(note(d), ac.currentTime + i * 0.09, 0.4, fx)),
      clear: () => [0, 2, 4, 5, 7, 9, 10, 12, 14].forEach((d, i) => pluck(note(d), ac.currentTime + i * 0.11, 0.42, fx)), gameover: () => [7, 5, 4, 2, 1, 0].forEach((d, i) => pluck(note(d), ac.currentTime + i * 0.24, 0.4, fx)), ui: () => pluck(note(7), ac.currentTime, 0.7, fx),
    };
    const GAP = { shot: 0.09, hit: 0.05, graze: 0.035, fire: 0.05, kill: 0.04, laser: 0.2 };   // 同じ音の鳴らしすぎを防ぐ
    function play(n) { if (!ac || !master || !FX[n] || vol === 0) return; const t = ac.currentTime; if (GAP[n] && t - (last[n] || -1) < GAP[n]) return; last[n] = t; FX[n](); }
    const at = (s, i) => { const c = s[i % s.length]; return c === '.' ? null : parseInt(c, 36); };
    function schedule(until) {
      const S = SONGS[song]; if (!S) return; const sp = 60 / S.bpm / 4;
      while (next < until) {
        const bar = Math.floor(step / 16), i = step % 16, L = at(S.lead[bar % S.lead.length], i), K = at(S.back[(bar >> 1) % S.back.length], i), Q = at(S.bass[(bar >> 1) % S.bass.length], i), R = S.drum[i];
        if (L != null && (bar % 8 > 1 || song === 'boss')) pluck(note(L), next, 0.5); if (K != null) pluck(note(K), next, 0.17); if (Q != null) tone({ t: next, f: hz(note(Q) - 24), d: sp * 3, g: 0.34, w: 'triangle', out: mus });
        if (R === 'x') taiko(next, 0.5); if (R === 'o') taiko(next, 0.26, true); next += sp; step++;
      }
    }
    function music(n) { if (song === n) return; song = n; step = 0; if (!ac || !master) return; next = ac.currentTime + 0.1; clearInterval(timer); if (n && !(opt && opt.context)) timer = setInterval(() => { if (next < ac.currentTime) next = ac.currentTime + 0.05; schedule(ac.currentTime + 0.25); }, 80); }
    return { start() { const n = song, first = !master; start(); if (first && n) { song = null; music(n); } }, play, music, schedule, volume(v) { vol = v; if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.02); }, pause(p) { if (ac && ac.suspend) p ? ac.suspend() : ac.resume(); }, names: Object.keys(FX) };
  }
  return { create, SONGS };
});
