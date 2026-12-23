/* visual-novel-kit / sound.js — 音のファイルなしで鳴らす BGM・効果音・環境音(WebAudio)。MIT License.
   Synthesised music, effects and ambience. No audio files needed. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VNSound = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /* 曲は文字で書く。melody は 8 分音符 8 つで 1 小節。「-」のばす「.」休み。chords は 1 小節に 1 つ */
  const SONGS = {
    calm:    { bpm: 72, inst: 'piano', chords: 'Fmaj7 G Em7 Am', melody: 'A4 - C5 - E5 - D5 C5 | B4 - - D5 - - . . | G4 - B4 - E5 - D5 B4 | C5 - - - - - . .' },
    warm:    { bpm: 84, inst: 'bell',  chords: 'C Am7 F G', melody: 'E5 - G5 - E5 D5 C5 - | C5 - E5 - D5 - . . | A4 - C5 - F5 - E5 - | D5 - - - B4 - . .' },
    night:   { bpm: 60, inst: 'pad',   chords: 'Am7 Fmaj7 Dm7 Em7', melody: 'E5 - - - - - C5 - | A4 - - - - - . . | F4 - A4 - C5 - - - | B4 - - - - - . .' },
    tension: { bpm: 96, inst: 'pluck', chords: 'Am Am F E', melody: 'A3 . A3 C4 . A3 . E4 | A3 . A3 C4 . D4 C4 . | F3 . F3 A3 . F3 . C4 | E3 . E3 G#3 . B3 . .' },
    cheerful:{ bpm: 116, inst: 'pluck', chords: 'C F G C', melody: 'G4 . C5 . E5 . C5 . | F5 . E5 D5 . C5 . . | D5 . B4 . G4 . B4 D5 | C5 - - . G4 . . .' }
  };
  const SES = ['click', 'choice', 'door', 'bell', 'paper', 'tape', 'train', 'phone', 'heart', 'step', 'chime', 'can', 'hit'], AMBS = ['rain', 'sea', 'room', 'crickets'];
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = n => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return m ? 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : null; };
  const chord = c => { const m = /^([A-G])([#b]?)(maj7|m7|sus4|m|7|)$/.exec(c); if (!m) return null; const r = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); return { maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m: [0, 3, 7], 7: [0, 4, 7, 10], sus4: [0, 5, 7], '': [0, 4, 7] }[m[3]].map(x => x + r); };
  /* 曲の書き方を調べる(検査でも使う)/ validate a song; returns a list of problems */
  function lint(s) {
    const out = [], ch = (s.chords || '').split(/\s+/).filter(Boolean), me = (s.melody || '').replace(/\|/g, ' ').split(/\s+/).filter(Boolean);
    ch.forEach(c => { if (!chord(c)) out.push('知らない和音 / unknown chord: ' + c); });
    me.forEach(x => { if (x !== '-' && x !== '.' && midi(x) == null) out.push('読めない音 / bad note: ' + x); });
    if (me.length !== ch.length * 8) out.push(`melody は和音の数×8 = ${ch.length * 8} 個のはずが ${me.length} 個 / melody needs ${ch.length * 8} steps, has ${me.length}`);
    return out;
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function create() {
    let ac, bus, seBus, noise, bgm = null, amb = null, vol = { bgm: .6, se: .7 };
    const songs = Object.assign({}, SONGS);
    const ready = () => ac && ac.state === 'running';
    function unlock() {   // ブラウザの決まりで、最初の操作のあとでないと音は出せない
      if (!ac) {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C();
        const cp = ac.createDynamicsCompressor(); cp.connect(ac.destination);
        bus = ac.createGain(); seBus = ac.createGain(); bus.connect(cp); seBus.connect(cp); setVolume(vol);
        const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = b;
      }
      if (ac.state === 'suspended') ac.resume();
      if (bgm && !bgm.on) startBgm(bgm.id); if (amb && !amb.on) startAmb(amb.id);
    }
    function setVolume(v) { vol = Object.assign(vol, v); if (bus) { bus.gain.setTargetAtTime(vol.bgm * .55, ac.currentTime, .05); seBus.gain.setTargetAtTime(vol.se * .8, ac.currentTime, .05); } }
    function tone(out, t, f, dur, g, type, atk) { const o = ac.createOscillator(), a = ac.createGain(); o.type = type || 'sine'; o.frequency.value = f; a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + (atk || .008)); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(a); a.connect(out); o.start(t); o.stop(t + dur + .05); return o; }
    function hiss(out, t, dur, g, f, q, type) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type || 'bandpass'; b.frequency.value = f; b.Q.value = q || 1; a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + Math.min(.03, dur / 3)); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(a); a.connect(out); s.start(t); s.stop(t + dur + .05); return b; }
    const INST = {
      bell: (o, t, m, d) => { tone(o, t, hz(m), Math.max(1.3, d * 1.6), .2); tone(o, t, hz(m) * 3.01, .5, .045); tone(o, t, hz(m) * 2, .9, .05); },
      piano: (o, t, m, d) => { tone(o, t, hz(m), Math.max(1, d * 1.5), .22, 'triangle'); tone(o, t, hz(m) * 2, .6, .05); },
      pad: (o, t, m, d) => { tone(o, t, hz(m), d + .9, .13, 'triangle', .18); tone(o, t, hz(m) * 1.004, d + .9, .09, 'sine', .22); },
      pluck: (o, t, m, d) => { tone(o, t, hz(m), .34, .2, 'triangle'); tone(o, t, hz(m) * 2, .12, .06, 'square'); }
    };
    function startBgm(id) {
      const s = songs[id]; if (!s || !ready()) return; const g = ac.createGain(); g.gain.value = .0001; g.gain.exponentialRampToValueAtTime(1, ac.currentTime + 1.2); g.connect(bus);
      const ch = s.chords.trim().split(/\s+/).map(chord), me = s.melody.replace(/\|/g, ' ').trim().split(/\s+/), st = 30 / s.bpm, I = INST[s.inst] || INST.bell;
      let i = 0, t = ac.currentTime + .12; bgm = { id, on: true, g };
      const me0 = bgm;
      me0.timer = setInterval(() => {
        if (t < ac.currentTime - 1) t = ac.currentTime + .1;   // タブが眠っていたあとに一気に鳴らさない
        while (t < ac.currentTime + .7) {
          const k = i % me.length, c = ch[k >> 3], b = k % 8; let L = 1; while (me[k + L] === '-') L++;
          if (me[k] !== '-' && me[k] !== '.') I(g, t, midi(me[k]), L * st);
          if (c) { if (b === 0) { tone(g, t, hz(36 + c[0]), st * 7, .2, 'sine', .02); c.forEach(n => tone(g, t, hz(48 + n), st * 8, .042, 'triangle', .25)); } if (s.inst !== 'pad' && (b === 2 || b === 4 || b === 6)) tone(g, t, hz(60 + c[(b / 2) % c.length]), st * 2.4, .038, 'triangle', .02); }
          i++; t += st;
          if (i >= me.length && s.loop === 'no') { clearInterval(me0.timer); break; }
        }
      }, 120);
    }
    const stop = x => { if (x && x.on) { clearInterval(x.timer); x.g.gain.cancelScheduledValues(ac.currentTime); x.g.gain.setTargetAtTime(0.0001, ac.currentTime, .3); (x.src || []).forEach(s => s.stop(ac.currentTime + 2)); const g = x.g; setTimeout(() => g.disconnect(), 2500); } };
    function playBgm(id) { if (bgm && bgm.id === id) return; stop(bgm); bgm = id ? { id } : null; if (id) startBgm(id); }
    function startAmb(id) {
      if (!ready()) return; const g = ac.createGain(); g.gain.value = .0001; g.gain.exponentialRampToValueAtTime(1, ac.currentTime + 1.5); g.connect(seBus); amb = { id, on: true, g, src: [] };
      const lay = (type, f, q, v, lfo) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = v; s.connect(b); b.connect(a); a.connect(g); s.start(0, Math.random()); amb.src.push(s); if (lfo) { const o = ac.createOscillator(), d = ac.createGain(); o.frequency.value = lfo; d.gain.value = v * .7; o.connect(d); d.connect(a.gain); o.start(); amb.src.push(o); } };
      if (id === 'rain') { lay('highpass', 2600, .3, .035); lay('bandpass', 700, .5, .05); }
      if (id === 'sea') { lay('lowpass', 520, .4, .12, .11); lay('bandpass', 1500, .4, .022, .11); }
      if (id === 'room') lay('lowpass', 180, .5, .09);
      if (id === 'crickets') amb.timer = setInterval(() => { const t = ac.currentTime; for (let i = 0; i < 4; i++) tone(g, t + i * .07, 4300, .05, .03); }, 900);
    }
    function playAmb(id) { if (amb && amb.id === id) return; stop(amb); amb = id ? { id } : null; if (id) startAmb(id); }
    const SE = {
      click: t => tone(seBus, t, 900, .05, .05, 'triangle'),
      choice: t => { tone(seBus, t, 660, .18, .12, 'triangle'); tone(seBus, t + .07, 990, .3, .12, 'triangle'); },
      door: t => { hiss(seBus, t, .5, .12, 500, 1).frequency.linearRampToValueAtTime(240, t + .5); tone(seBus, t + .5, 90, .22, .4); hiss(seBus, t + .5, .08, .25, 900, 1); },
      bell: t => { tone(seBus, t, 2093, 1.4, .16); tone(seBus, t, 5280, .5, .06); },
      paper: t => { hiss(seBus, t, .16, .14, 4200, .8); hiss(seBus, t + .17, .24, .1, 3000, .8); },
      tape: t => { hiss(seBus, t, .04, .5, 1400, 2); tone(seBus, t, 130, .09, .4, 'triangle'); hiss(seBus, t + .16, .05, .35, 2100, 2); hiss(seBus, t + .3, 1.4, .025, 5200, .5); },
      train: t => { hiss(seBus, t, 3.2, .16, 240, .6, 'lowpass'); for (let i = 0; i < 4; i++) { tone(seBus, t + .3 + i * .7, 82, .12, .3); tone(seBus, t + .44 + i * .7, 74, .12, .3); } },
      phone: t => { for (let i = 0; i < 2; i++) { tone(seBus, t + i * 1.5, 400, .95, .1, 'sine', .03); tone(seBus, t + i * 1.5, 416, .95, .1, 'sine', .03); } },
      heart: t => { tone(seBus, t, 58, .2, .7); tone(seBus, t + .24, 50, .26, .6); },
      step: t => { for (let i = 0; i < 4; i++) { hiss(seBus, t + i * .42, .07, .14, 420 + i % 2 * 90, 1.4); tone(seBus, t + i * .42, 105, .07, .14); } },
      chime: t => [76, 72, 74, 67].forEach((m, i) => { tone(seBus, t + i * .36, hz(m), 1.3, .15); tone(seBus, t + i * .36, hz(m) * 2, .7, .04); }),
      can: t => { tone(seBus, t, 170, .16, .5, 'triangle'); hiss(seBus, t, .1, .35, 1200, 1.4); tone(seBus, t + .19, 210, .1, .25, 'triangle'); },
      hit: t => { tone(seBus, t, 70, .4, .8); hiss(seBus, t, .22, .5, 600, .7); }
    };
    const se = id => { if (ready() && SE[id]) SE[id](ac.currentTime + .01); };
    return { unlock, setVolume, bgm: playBgm, amb: playAmb, se, addSongs: s => Object.assign(songs, s), state: () => ({ ctx: ac ? ac.state : 'none', bgm: bgm && bgm.id, amb: amb && amb.id, on: !!(bgm && bgm.on) }) };
  }
  return { create, lint, SONGS: Object.keys(SONGS), SES, AMBS };
});
