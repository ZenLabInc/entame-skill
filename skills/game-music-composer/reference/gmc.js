/*! game-music-composer (GMC) v1.0.0 — MIT License — https://entame-skill.jp
 *  Dependency-free game music + SFX synthesizer. Same code runs in the browser (WebAudio plays the
 *  rendered buffers) and in Node (WAV export). 依存なし。ブラウザでも Node でも同じ計算で音を作る。
 *
 *  GMC.compile(song)            譜面 → 音符の列(誤りは errors に入る)
 *  GMC.renderSong(song, opt)    → { sampleRate, stems:[{L,R}x3], loopStart, loopEnd, length, lufs, peakDb }
 *  GMC.renderSongAsync(song, opt, onProgress)   ブラウザ用(途中で画面に処理を返す)
 *  GMC.renderSfx(name, opt)     → Float32Array(モノラル)
 *  GMC.mixStems(r, [1,1,1])     → { L, R }
 *  GMC.analyze(L, R, sr, opt)   → 音割れ・LUFS の近い値・継ぎ目の段差
 *  GMC.encodeWav(L, R, sr, opt) → Uint8Array(16bit PCM。ループ位置を smpl チャンクに書く)
 */
(function (root, factory) {
  var G = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = G;
  root.GMC = G;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var GMC = { version: '1.0.0' };
  var TAU = Math.PI * 2;
  var TPQ = 48;            // ticks per quarter note / 4 分音符 = 48 ティック
  var WHOLE = TPQ * 4;

  // ------------------------------------------------------------------ theory / 音階と和音
  var PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  var SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    yonanukiMajor: [0, 2, 4, 7, 9],   // ヨナ抜き長音階(ド レ ミ ソ ラ)
    yonanukiMinor: [0, 2, 3, 7, 8],   // ヨナ抜き短音階(ラ シ ド ミ ファ)
    miyakobushi: [0, 1, 5, 7, 8],     // 都節(ミ ファ ラ シ ド)
    minyo: [0, 3, 5, 7, 10],          // 民謡音階(ラ ド レ ミ ソ)
    ritsu: [0, 2, 5, 7, 9],           // 律音階
    ryukyu: [0, 4, 5, 7, 11]          // 琉球音階
  };
  var CHORDS = {
    '': [0, 4, 7], 'M': [0, 4, 7], 'm': [0, 3, 7], '5': [0, 7], '7': [0, 4, 7, 10], 'M7': [0, 4, 7, 11], 'maj7': [0, 4, 7, 11],
    'm7': [0, 3, 7, 10], 'mM7': [0, 3, 7, 11], 'dim': [0, 3, 6], 'dim7': [0, 3, 6, 9], 'm7b5': [0, 3, 6, 10], 'aug': [0, 4, 8],
    'sus4': [0, 5, 7], 'sus2': [0, 2, 7], '7sus4': [0, 5, 7, 10], '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], 'add9': [0, 4, 7, 14],
    '9': [0, 4, 7, 10, 14], 'M9': [0, 4, 7, 11, 14], 'm9': [0, 3, 7, 10, 14], '69': [0, 4, 7, 9, 14]
  };
  function notePc(letter, acc) { return (PC[letter.toLowerCase()] + (acc === '#' || acc === '+' ? 1 : acc === 'b' || acc === '-' ? -1 : 0) + 12) % 12; }
  function parseChord(name) {
    var m = /^([A-G])([#b]?)([^\/]*)(?:\/([A-G])([#b]?))?$/.exec(name);
    if (!m) return null;
    var iv = CHORDS[m[3]]; if (!iv) return null;
    var rootPc = notePc(m[1], m[2]);
    return { name: name, root: rootPc, iv: iv, pcs: iv.map(function (x) { return (rootPc + x) % 12; }), bass: m[4] ? notePc(m[4], m[5]) : rootPc, quality: m[3] };
  }
  function parseChords(line, barTicks) {
    var out = [], errors = [], bars = String(line || '').split('|').map(function (s) { return s.trim(); }).filter(function (s) { return s.length; });
    bars.forEach(function (bar, bi) {
      var toks = bar.split(/\s+/), n = toks.length;
      toks.forEach(function (tk, i) {
        var d = barTicks / n, t = bi * barTicks + i * d;
        if (tk === '.' || tk === '%') { if (out.length) out[out.length - 1].d += d; else errors.push('chords bar ' + (bi + 1) + ': nothing to hold'); return; }
        var c = parseChord(tk);
        if (!c) { errors.push('chords bar ' + (bi + 1) + ': unknown chord "' + tk + '"'); return; }
        c.t = t; c.d = d; out.push(c);
      });
    });
    return { chords: out, bars: bars.length, errors: errors };
  }

  // ------------------------------------------------------------------ MML / 譜面の文字
  // c d e f g a b(+ # で半音上、- で半音下) r(休み) 数字=長さ(4=4分, 8=8分, 12=3連8分) .=付点
  // ^長さ=タイ  o4=オクターブ  > 上へ  < 下へ  l8=既定の長さ  v0-15=強さ  q1-8=音の切り方  |=小節線  [ ... ]2=繰り返し
  function expandRepeats(s) {
    var guard = 0, re = /\[([^\[\]]*)\](\d+)/;
    while (re.test(s) && guard++ < 200) s = s.replace(re, function (_, body, n) { var o = ''; for (var i = 0; i < +n; i++) o += body + ' '; return o; });
    return s;
  }
  function parseMML(src, barTicks, label) {
    var s = expandRepeats(String(src || '')), notes = [], errors = [], pos = 0, oct = 4, len = WHOLE / 8, vol = 12, q = 7, bar = 1, i = 0, last = null;
    var re = /([a-gr])([+#\-]?)(\d*)(\.*)|\^(\d*)(\.*)|o(\d)|l(\d+)(\.*)|v(\d+)|q(\d)|([<>|])|(\s+)/y;
    function dur(numStr, dots, base) {
      var d = numStr ? WHOLE / +numStr : base, add = d;
      for (var k = 0; k < dots.length; k++) { add /= 2; d += add; }
      return d;
    }
    while (i < s.length) {
      re.lastIndex = i; var m = re.exec(s);
      if (!m) { errors.push((label || 'mml') + ': cannot read "' + s.slice(i, i + 8) + '" (bar ' + bar + ')'); break; }
      i = re.lastIndex;
      if (m[1]) {
        var d = dur(m[3], m[4], len);
        if (Math.abs(d - Math.round(d)) > 1e-6) errors.push((label || 'mml') + ': length ' + m[3] + ' is not supported (bar ' + bar + ')');
        if (m[1] === 'r') last = null;
        else { last = { t: pos, d: d, m: (oct + 1) * 12 + PC[m[1]] + (m[2] === '+' || m[2] === '#' ? 1 : m[2] === '-' ? -1 : 0), v: vol / 15, g: q >= 8 ? 1 : q / 8, bar: bar }; notes.push(last); }
        pos += d;
      } else if (m[0][0] === '^') { var e = dur(m[5], m[6], len); if (last) last.d += e; pos += e; }
      else if (m[7] !== undefined) oct = +m[7];
      else if (m[8] !== undefined) len = dur(m[8], m[9], len);
      else if (m[10] !== undefined) vol = Math.min(15, +m[10]);
      else if (m[11] !== undefined) q = Math.max(1, Math.min(8, +m[11]));
      else if (m[12] === '>') oct++;
      else if (m[12] === '<') oct--;
      else if (m[12] === '|') {
        if (barTicks && Math.abs(pos - bar * barTicks) > 1e-6) {
          errors.push((label || 'mml') + ': bar ' + bar + ' is ' + fmtBeats(pos - (bar - 1) * barTicks) + ' beats, expected ' + fmtBeats(barTicks));
          pos = bar * barTicks; last = null;
        }
        bar++;
      }
    }
    return { notes: notes, ticks: pos, errors: errors };
  }
  function fmtBeats(t) { return Math.round(t / TPQ * 1000) / 1000; }

  // ------------------------------------------------------------------ patterns / 和音から伴奏を作る型
  // rhythm: 1 音ごとの長さ(ティック。48 = 4 分音符。0 = 和音の長さいっぱい)を順に繰り返す。
  // seq: 和音の何番目の音か(0 = いちばん下)。配列 = 同時、null = 休み
  var HARMONY = {
    pad: { rhythm: [0], seq: [[0, 1, 2, 3]], gate: 0.98 },
    pulse4: { rhythm: [48], seq: [[0, 1, 2]], gate: 0.55 },
    pulse8: { rhythm: [24], seq: [[0, 1, 2]], gate: 0.5 },
    stab: { rhythm: [24], seq: [null, [0, 1, 2]], gate: 0.5 },
    offbeat: { rhythm: [48], seq: [null, [0, 1, 2]], gate: 0.45 },
    arp8: { rhythm: [24], seq: [0, 1, 2, 1], gate: 0.9 },
    arpUp8: { rhythm: [24], seq: [0, 1, 2, 3], gate: 0.9 },
    broken8: { rhythm: [24], seq: [0, 2, 1, 2], gate: 0.9 },
    arp16: { rhythm: [12], seq: [0, 1, 2, 3, 2, 1], gate: 0.85 },
    arpUp16: { rhythm: [12], seq: [0, 1, 2, 3], gate: 0.8 },
    strum: { rhythm: [96], seq: [[0, 1, 2, 3]], gate: 0.95, strum: 4 },
    waltz: { rhythm: [48], seq: [null, [0, 1, 2], [0, 1, 2]], gate: 0.6 },
    waltzArp: { rhythm: [24], seq: [0, 1, 2, 3, 2, 1], gate: 0.95 },
    gallop: { rhythm: [24, 12, 12], seq: [[0, 1, 2], [0, 1, 2], [0, 1, 2]], gate: 0.6 },
    koto: { rhythm: [72, 24, 48, 48], seq: [[0, 2], 1, 3, 2], gate: 1, strum: 5 },
    dotted: { rhythm: [72, 72, 48], seq: [[0, 1, 2], [0, 1, 2], [0, 1, 2]], gate: 0.7 }
  };
  // bass seq: 0=根音 3=3度 5=5度 7=7度(なければ6度) 8=オクターブ上 'a'=次の和音へ半音で近づく音 null=休み
  var BASS = {
    long: { rhythm: [0], seq: [0], gate: 0.98 },
    root2: { rhythm: [96], seq: [0], gate: 0.9 },
    root4: { rhythm: [48], seq: [0], gate: 0.8 },
    root8: { rhythm: [24], seq: [0], gate: 0.75 },
    root16: { rhythm: [12], seq: [0], gate: 0.7 },
    octave8: { rhythm: [24], seq: [0, 8], gate: 0.7 },
    rootfifth: { rhythm: [48], seq: [0, 5], gate: 0.8 },
    bounce: { rhythm: [72, 24, 48, 48], seq: [0, 0, 5, 8], gate: 0.8 },
    walk: { rhythm: [48], seq: [0, 3, 5, 'a'], gate: 0.9 },
    gallop: { rhythm: [24, 12, 12], seq: [0, 0, 0], gate: 0.7 },
    sync: { rhythm: [72, 72, 48], seq: [0, 0, 5], gate: 0.8 },
    waltz: { rhythm: [144], seq: [0], gate: 0.85 },
    waltz2: { rhythm: [96, 48], seq: [0, 5], gate: 0.85 },
    pedal8: { rhythm: [24], seq: [0, 0, 8, 0], gate: 0.6 }
  };
  function voiceChord(ch, base) {   // 和音の音を base から 1 オクターブの窓に集める(和音が替わっても動きが小さくなる)
    var out = ch.pcs.map(function (pc) { return base + ((pc - base) % 12 + 12) % 12; });
    out.sort(function (a, b) { return a - b; });
    return out.filter(function (x, i) { return i === 0 || x !== out[i - 1]; });
  }
  function toneAt(tones, idx) { var n = tones.length; return tones[((idx % n) + n) % n] + 12 * Math.floor(idx / n); }
  function genHarmony(pat, chords, base, vel) {
    var ev = [];
    chords.forEach(function (ch) {
      var tones = voiceChord(ch, base), t = 0, k = 0;
      while (t < ch.d - 1e-6) {
        var r = pat.rhythm[k % pat.rhythm.length] || ch.d, d = Math.min(r, ch.d - t), s = pat.seq[k % pat.seq.length];
        if (s !== null && s !== undefined) {
          var m;
          if (Array.isArray(s)) {
            m = s.filter(function (x) { return x < tones.length; }).map(function (x) { return toneAt(tones, x); });
            if (m.length === 1) m = m[0];
          } else m = toneAt(tones, s);
          ev.push({ t: ch.t + t, d: d, m: m, v: vel, g: pat.gate || 0.9, strum: pat.strum || 0 });
        }
        t += r; k++;
      }
    });
    return ev;
  }
  function genBass(pat, chords, base, vel) {
    var ev = [];
    chords.forEach(function (ch, ci) {
      var rootN = base + ((ch.bass - base) % 12 + 12) % 12, t = 0, k = 0;
      function above(pc) { return rootN + ((pc - rootN) % 12 + 12) % 12; }
      var third = above(ch.root + ch.iv[1]), fifth = above(ch.root + (ch.iv[2] !== undefined ? ch.iv[2] : 7)), sev = above(ch.root + (ch.iv[3] !== undefined ? ch.iv[3] : 9));
      var nx = chords[(ci + 1) % chords.length], nxRoot = base + ((nx.bass - base) % 12 + 12) % 12;
      while (t < ch.d - 1e-6) {
        var r = pat.rhythm[k % pat.rhythm.length] || ch.d, d = Math.min(r, ch.d - t), s = pat.seq[k % pat.seq.length], m = null;
        if (s === 0) m = rootN; else if (s === 3) m = third; else if (s === 5) m = fifth; else if (s === 7) m = sev; else if (s === 8) m = rootN + 12;
        else if (s === 'a') m = nxRoot === rootN ? fifth : (nxRoot > rootN ? nxRoot - 1 : nxRoot + 1);
        if (m !== null) ev.push({ t: ch.t + t, d: d, m: m, v: vel, g: pat.gate || 0.8 });
        t += r; k++;
      }
    });
    return ev;
  }
  function genDrums(def, fill, bars, barTicks) {
    var ev = [];
    if (!def) return ev;
    for (var b = 0; b < bars; b++) {
      var d = (b === bars - 1 && fill) ? Object.assign({}, def, fill) : def;
      Object.keys(d).forEach(function (k) {
        var str = String(d[k] || '').replace(/[\s|]/g, ''), n = str.length; if (!n) return;
        for (var i = 0; i < n; i++) {
          var c = str[i], v = c === 'X' ? 1 : c === 'x' ? 0.78 : c === 'o' ? 0.42 : 0;
          if (v) ev.push({ t: b * barTicks + i * barTicks / n, d: barTicks / n, k: k, v: v });
        }
      });
    }
    return ev;
  }

  // ------------------------------------------------------------------ compile / 譜面 → 音符の列
  var ROLES = ['lead', 'counter', 'harmony', 'bass', 'extra', 'drums', 'drums2'];
  var DEFAULT_LAYERS = { lead: 0, harmony: 0, bass: 0, drums: 1, counter: 1, extra: 2, drums2: 2 };
  function compile(song) {
    var meter = song.meter || [4, 4], barTicks = WHOLE * meter[0] / meter[1], errors = [];
    var intro = song.intro || [], loop = song.loop || Object.keys(song.sections || {});
    var tracks = {}, chordsAll = [], sections = [], t0 = 0, defs = song.defaults || {};
    ROLES.forEach(function (r) { tracks[r] = []; });
    if (!song.sections) errors.push('song.sections is missing');
    if (!(song.bpm > 20 && song.bpm < 400)) errors.push('song.bpm must be 20-400');
    intro.concat(loop).forEach(function (name, si) {
      var sec = song.sections && song.sections[name];
      if (!sec) { errors.push('section "' + name + '" is not defined'); return; }
      var pc = parseChords(sec.chords, barTicks), bars = sec.bars || pc.bars;
      pc.errors.forEach(function (e) { errors.push('[' + name + '] ' + e); });
      if (!pc.chords.length) { errors.push('[' + name + '] chords are empty'); return; }
      pc.chords.forEach(function (c) { var cc = Object.assign({}, c); cc.t += t0; cc.section = name; chordsAll.push(cc); });
      ['lead', 'counter', 'harmony', 'bass', 'extra'].forEach(function (role) {
        var src = sec[role] !== undefined ? sec[role] : defs[role];
        if (src === undefined || src === null || src === '' || src === false) return;
        var ev, dict = role === 'bass' ? BASS : HARMONY, opt = typeof src === 'object' ? src : null, pname = opt ? opt.pattern : src;
        var pat = (opt && opt.rhythm) ? opt : dict[pname];
        if (pat) {
          var base = (opt && opt.base) || (role === 'bass' ? 36 : role === 'extra' ? 69 : 57), vel = (opt && opt.vel) || (role === 'bass' ? 0.85 : 0.7);
          ev = role === 'bass' ? genBass(pat, pc.chords, base, vel) : genHarmony(pat, pc.chords, base, vel);
        } else if (typeof src === 'string') {
          var r = parseMML(src, barTicks, '[' + name + '] ' + role);
          r.errors.forEach(function (e) { errors.push(e); });
          if (Math.abs(r.ticks - bars * barTicks) > 1e-6 && !r.errors.length) errors.push('[' + name + '] ' + role + ': total is ' + fmtBeats(r.ticks) + ' beats, the section is ' + fmtBeats(bars * barTicks) + ' beats (' + bars + ' bars)');
          ev = r.notes;
        } else { errors.push('[' + name + '] ' + role + ': unknown pattern'); return; }
        ev.forEach(function (n) { var x = Object.assign({}, n); x.t += t0; x.section = name; tracks[role].push(x); });
      });
      ['drums', 'drums2'].forEach(function (role) {
        var d = sec[role] !== undefined ? sec[role] : defs[role];
        if (!d) return;
        var fill = role === 'drums' ? (sec.fill !== undefined ? sec.fill : defs.fill) : null;
        genDrums(d, fill, bars, barTicks).forEach(function (n) { n.t += t0; n.section = name; tracks[role].push(n); });
      });
      sections.push({ name: name, t: t0, bars: bars, intro: si < intro.length });
      t0 += bars * barTicks;
    });
    var introTicks = 0; sections.forEach(function (s) { if (s.intro) introTicks += s.bars * barTicks; });
    return {
      barTicks: barTicks, meter: meter, introTicks: introTicks, loopTicks: t0 - introTicks, totalTicks: t0, tracks: tracks, chords: chordsAll,
      sections: sections, errors: errors, layers: Object.assign({}, DEFAULT_LAYERS, song.layers || {})
    };
  }

  // ------------------------------------------------------------------ dsp helpers / 計算の部品
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash3(a, b, c) { var h = 2166136261; h = Math.imul(h ^ (a | 0), 16777619); h = Math.imul(h ^ (b | 0), 16777619); h = Math.imul(h ^ (c | 0), 16777619); return (h ^ (h >>> 13)) >>> 0; }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function biquad(type, fc, q, sr) {
    fc = Math.max(20, Math.min(fc, sr * 0.45));
    var w = TAU * fc / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al, b0, b1, b2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: -2 * c / a0, a2: (1 - al) / a0 };
  }
  function blep(t, dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }
  var WT = {};   // 16 ビット機風の小さな波形(32 点) / tiny 32-sample waves
  (function () {
    function mk(h) { var t = new Float32Array(32), mx = 0, i, k; for (i = 0; i < 32; i++) { for (k = 0; k < h.length; k++) t[i] += h[k] * Math.sin(TAU * (k + 1) * i / 32); mx = Math.max(mx, Math.abs(t[i])); } for (i = 0; i < 32; i++) t[i] /= mx; return t; }
    WT.strings = mk([1, 0.55, 0.36, 0.26, 0.2, 0.14, 0.1, 0.07]);
    WT.flute = mk([1, 0.32, 0.1, 0.05]);
    WT.organ = mk([1, 0.6, 0, 0.4, 0, 0.2]);
    WT.harp = mk([1, 0.45, 0.2, 0.3, 0.1, 0.12]);
    WT.choir = mk([1, 0.2, 0.45, 0.1, 0.15]);
  })();
  var WAVE = { pulse: 0, tri: 1, saw: 2, sine: 3, wt: 4, fm: 5 };

  // 汎用の声:矩形波・三角波・のこぎり波・正弦波・小さな波形・2 オペレータ FM
  function vOsc(b, i0, ng, freq, vel, C, p) {
    var sr = C.sr, a = (p.a || 0.003) * sr, d = (p.d || 0.05) * sr, s = p.s === undefined ? 0.7 : p.s, r = (p.r || 0.05) * sr;
    var n = Math.min(b.length - i0, (ng + r) | 0); if (n <= 0) return;
    var w = WAVE[p.wave] | 0, duty = p.duty || 0.5, ph = 0, ph2 = 0, phd = 0, tb = w === 4 ? WT[p.table || 'strings'] : null;
    var tauK = p.tau ? Math.exp(-1 / (p.tau * sr)) : 1, hold = 1;
    var arp = Array.isArray(freq) ? freq : null, f = arp ? arp[0] : freq, arpN = arp ? sr / (p.arpRate || 30) : 0;
    var vib = p.vib, vr = vib ? TAU * vib.rate / sr : 0, vd = vib ? vib.depth * 0.0005777 : 0, vdel = vib ? (vib.delay || 0) * sr : 0, vfade = 0.15 * sr;
    var bend = p.bend, bv = bend ? bend.semi * 0.05946 : 0, bk = bend ? Math.exp(-1 / (bend.time * sr)) : 1;
    var det = p.det ? Math.pow(2, p.det / 1200) : 0, dmix = p.detMix === undefined ? 0.5 : p.detMix;
    var ratio = p.ratio || 1, index = p.index || 0, iSus = p.iSus === undefined ? 1 : p.iSus, ik = p.idecay ? Math.exp(-1 / (p.idecay * sr)) : 1, ie = 1;
    var lpk = p.lp ? 1 - Math.exp(-TAU * Math.min(p.lp, sr * 0.45) / sr) : 0, ly = 0, ly2 = 0;
    var trem = p.trem, tr = trem ? TAU * (C.loopSec ? Math.max(1, Math.round(trem.rate * C.loopSec)) / C.loopSec : trem.rate) / sr : 0, td = trem ? trem.depth : 0;
    var nes = !!p.nes, wow = C.wow, relStart = -1, e = 0, x, fm, dt, i, k, pos, ii, fr;
    for (i = 0; i < n; i++) {
      if (arp) f = arp[((i / arpN) | 0) % arp.length];
      fm = f;
      if (bend) { fm *= 1 + bv; bv *= bk; }
      if (vib && i > vdel) { k = (i - vdel) / vfade; fm *= 1 + vd * (k < 1 ? k : 1) * Math.sin(vr * (i - vdel)); }
      if (wow) fm *= 1 + C.wowD * Math.sin(C.wowR * (i0 + i));
      dt = fm / sr; ph += dt; if (ph >= 1) ph -= 1;
      switch (w) {
        case 0: x = (ph < duty ? 1 : -1) + blep(ph, dt); pos = ph - duty; if (pos < 0) pos += 1; x -= blep(pos, dt); x -= 2 * duty - 1; break;
        case 1: x = 4 * Math.abs(ph - 0.5) - 1; if (nes) x = Math.round((x + 1) * 7.5) / 7.5 - 1; break;
        case 2: x = 2 * ph - 1 - blep(ph, dt); break;
        case 3: x = Math.sin(TAU * ph); if (p.h2) x += p.h2 * Math.sin(2 * TAU * ph); break;
        case 4: pos = ph * 32; ii = pos | 0; fr = pos - ii; x = tb[ii] + (tb[(ii + 1) & 31] - tb[ii]) * fr; break;
        default: ph2 += dt * ratio; if (ph2 >= 1) ph2 -= Math.floor(ph2); x = Math.sin(TAU * ph + index * (iSus + (1 - iSus) * ie) * Math.sin(TAU * ph2)); ie *= ik;
      }
      if (det) {
        phd += dt * det; if (phd >= 1) phd -= 1;
        if (w === 4) { pos = phd * 32; ii = pos | 0; fr = pos - ii; x = x * (1 - dmix) + (tb[ii] + (tb[(ii + 1) & 31] - tb[ii]) * fr) * dmix; }
        else if (w === 2) x = x * (1 - dmix) + (2 * phd - 1 - blep(phd, dt * det)) * dmix;
        else if (w === 3) x = x * (1 - dmix) + Math.sin(TAU * phd) * dmix;
      }
      if (i < a) e = i / a; else if (i < a + d) e = 1 - (1 - s) * ((i - a) / d); else { e = s * hold; hold *= tauK; }
      if (i >= ng) { if (relStart < 0) relStart = e; e = relStart * (1 - (i - ng) / r); if (e < 0) e = 0; }
      if (trem) e *= 1 - td * (0.5 + 0.5 * Math.sin(tr * (i0 + i)));
      x *= e * vel;
      if (lpk) { ly += lpk * (x - ly); ly2 += lpk * (ly - ly2); x = ly2; }
      b[i0 + i] += x;
    }
  }

  // 弦をはじく音(Karplus-Strong 法の物理の計算):箏・三味線・低い箏
  function vPluck(b, i0, ng, f, vel, C, p, seed) {
    var sr = C.sr, rnd = rng(seed), period = sr / f, s = p.damp === undefined ? 0.2 : p.damp;
    var N = Math.floor(period - s - 0.1); if (N < 2) return;
    var dfr = period - s - N, ap = (1 - dfr) / (1 + dfr);
    var t60 = (p.t60 || 2.5) * Math.pow(220 / f, p.t60Track === undefined ? 0.35 : p.t60Track), g = Math.pow(10, -3 / (f * t60)), gr = Math.pow(10, -3 / (f * (p.rel || 0.12)));
    var total = Math.min(b.length - i0, (ng + (p.rel || 0.12) * 2.2 * sr) | 0, (t60 * 1.3 * sr) | 0); if (total <= 0) return;
    var ring = new Float32Array(N), i, lp = 0, exk = 1 - Math.exp(-TAU * Math.min(sr * 0.45, (p.exLp || 5000) * (0.5 + 0.6 * vel)) / sr), pick = Math.max(1, Math.round(N * (p.pick || 0.2)));
    var tmp = new Float32Array(N), mx = 0;
    for (i = 0; i < N; i++) { lp += exk * ((rnd() * 2 - 1) - lp); tmp[i] = lp; }
    for (i = 0; i < N; i++) { ring[i] = tmp[i] - tmp[(i - pick + N) % N]; mx = Math.max(mx, Math.abs(ring[i])); }
    for (i = 0; i < N; i++) ring[i] /= mx || 1;
    var idx = 0, xp = 0, ax = 0, ay = 0, x, y, o, buzz = p.buzz || 0, att = Math.max(1, (0.0015 * sr) | 0), th = 1, thk = Math.exp(-1 / (0.012 * sr)), thv = p.thump || 0, thph = 0, fadeN = Math.min(total, (0.01 * sr) | 0);
    for (i = 0; i < total; i++) {
      x = ring[idx];
      y = (1 - s) * x + s * xp; xp = x;
      o = ap * y + ax - ap * ay; ax = y; ay = o;
      ring[idx] = o * (i >= ng ? gr : g);
      idx++; if (idx >= N) idx = 0;
      if (buzz) x = x + buzz * Math.tanh(4 * x);
      if (i < att) x *= i / att;
      if (thv) { thph += 190 / sr; x += thv * Math.sin(TAU * thph) * th; th *= thk; }
      if (total - i < fadeN) x *= (total - i) / fadeN;
      b[i0 + i] += x * vel * 0.55;
    }
  }

  // 笛(篠笛ふう):正弦波 + 倍音 + 息の音、音の出だしのずり上げ、遅れて掛かるゆれ
  function vFlute(b, i0, ng, f, vel, C, p, seed) {
    var sr = C.sr, rnd = rng(seed), a = (p.a || 0.05) * sr, r = (p.r || 0.07) * sr, n = Math.min(b.length - i0, (ng + r) | 0); if (n <= 0) return;
    var bq = biquad('bp', Math.min(f * 2, sr * 0.4), 3, sr), x1 = 0, x2 = 0, y1 = 0, y2 = 0, ph = 0;
    var vr = TAU * (p.vibRate || 5.2) / sr, vd = (p.vibDepth === undefined ? 12 : p.vibDepth) * 0.0005777, vdel = (p.vibDelay || 0.22) * sr, vf = 0.2 * sr;
    var sc = (p.scoop === undefined ? -40 : p.scoop) * 0.0005777, sck = Math.exp(-1 / ((p.scoopT || 0.04) * sr)), scv = 1;
    var h2 = p.h2 === undefined ? 0.28 : p.h2, h3 = p.h3 === undefined ? 0.1 : p.h3, breath = p.breath === undefined ? 0.5 : p.breath, bk = Math.exp(-1 / (0.03 * sr)), be = 2.5;
    var wow = C.wow, i, fm, k, x, wn, y, e;
    for (i = 0; i < n; i++) {
      fm = f * (1 + sc * scv); scv *= sck;
      if (i > vdel) { k = (i - vdel) / vf; fm *= 1 + vd * (k < 1 ? k : 1) * Math.sin(vr * (i - vdel)); }
      if (wow) fm *= 1 + C.wowD * Math.sin(C.wowR * (i0 + i));
      ph += fm / sr; if (ph >= 1) ph -= 1;
      x = Math.sin(TAU * ph) + h2 * Math.sin(2 * TAU * ph) + h3 * Math.sin(3 * TAU * ph);
      wn = rnd() * 2 - 1; y = bq.b0 * wn + bq.b1 * x1 + bq.b2 * x2 - bq.a1 * y1 - bq.a2 * y2; x2 = x1; x1 = wn; y2 = y1; y1 = y;
      e = i < a ? 0.5 - 0.5 * Math.cos(Math.PI * i / a) : 1;
      if (i >= ng) e *= Math.max(0, 1 - (i - ng) / r);
      b[i0 + i] += (x * 0.7 + y * breath * (1 + be)) * e * vel; be *= bk;
    }
  }
  var VOICE = { osc: vOsc, pluck: vPluck, flute: vFlute };

  // 太鼓の部品 / drum building blocks
  function dTone(b, i0, C, o) {
    var sr = C.sr, n = Math.min(b.length - i0, (o.dur * sr) | 0), ph = 0, a = (o.a || 0.001) * sr, w = o.wave | 0, i, t, f, x, e, rem;
    for (i = 0; i < n; i++) {
      t = i / sr; f = o.f1 + (o.f0 - o.f1) * Math.exp(-t / o.tp); ph += f / sr; if (ph >= 1) ph -= 1;
      x = w === 0 ? Math.sin(TAU * ph) : w === 1 ? 4 * Math.abs(ph - 0.5) - 1 : (ph < (o.duty || 0.5) ? 1 : -1);
      e = Math.exp(-t / o.tau); if (i < a) e *= i / a; rem = n - i; if (rem < 96) e *= rem / 96;
      b[i0 + i] += x * e * o.v;
    }
  }
  function dNoise(b, i0, C, o, rnd) {
    var sr = C.sr, n = Math.min(b.length - i0, (o.dur * sr) | 0), bq = o.type ? biquad(o.type, o.fc, o.q || 0.8, sr) : null, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    var acc = 1, held = 0, step = o.rate ? o.rate / sr : 1, a = (o.a || 0.0008) * sr, i, t, w, y, e, rem, metal = o.metal ? new Float32Array(93) : null, mi = 0;
    if (metal) for (i = 0; i < 93; i++) metal[i] = rnd() < 0.5 ? -1 : 1;
    for (i = 0; i < n; i++) {
      t = i / sr;
      if (o.rate) { acc += step; if (acc >= 1) { acc -= 1; held = metal ? metal[mi++ % 93] : (rnd() < 0.5 ? -1 : 1); } w = held; } else w = rnd() * 2 - 1;
      if (bq) {
        if (o.fc1 && (i & 31) === 0) bq = biquad(o.type, o.fc * Math.pow(o.fc1 / o.fc, i / n), o.q || 0.8, sr);
        y = bq.b0 * w + bq.b1 * x1 + bq.b2 * x2 - bq.a1 * y1 - bq.a2 * y2; x2 = x1; x1 = w; y2 = y1; y1 = y; w = y;
      }
      e = Math.exp(-t / o.tau); if (i < a) e *= i / a; rem = n - i; if (rem < 96) e *= rem / 96;
      b[i0 + i] += w * e * o.v;
    }
  }
  var KITS = {
    '8bit': {
      k: function (b, i, v, C, r) { dTone(b, i, C, { wave: 1, f0: 170, f1: 44, tp: 0.03, dur: 0.16, tau: 0.07, v: v }); dNoise(b, i, C, { rate: 900, dur: 0.03, tau: 0.012, v: v * 0.3 }, r); },
      s: function (b, i, v, C, r) { dNoise(b, i, C, { rate: 7000, dur: 0.16, tau: 0.055, v: v * 0.7 }, r); dTone(b, i, C, { wave: 1, f0: 260, f1: 170, tp: 0.02, dur: 0.06, tau: 0.03, v: v * 0.4 }); },
      h: function (b, i, v, C, r) { dNoise(b, i, C, { rate: 20000, dur: 0.035, tau: 0.012, v: v * 0.38 }, r); },
      o: function (b, i, v, C, r) { dNoise(b, i, C, { rate: 20000, dur: 0.2, tau: 0.07, v: v * 0.36 }, r); },
      t: function (b, i, v, C) { dTone(b, i, C, { wave: 1, f0: 190, f1: 85, tp: 0.05, dur: 0.22, tau: 0.09, v: v * 0.9 }); },
      m: function (b, i, v, C) { dTone(b, i, C, { wave: 1, f0: 300, f1: 150, tp: 0.05, dur: 0.2, tau: 0.08, v: v * 0.8 }); },
      c: function (b, i, v, C, r) { dNoise(b, i, C, { rate: 14000, dur: 0.7, tau: 0.22, v: v * 0.5 }, r); },
      r: function (b, i, v, C, r) { dNoise(b, i, C, { rate: 9000, metal: 1, dur: 0.05, tau: 0.016, v: v * 0.5 }, r); },
      p: function (b, i, v, C, r) { dNoise(b, i, C, { rate: 5000, dur: 0.02, tau: 0.01, v: v * 0.5 }, r); dNoise(b, i + ((0.018 * C.sr) | 0), C, { rate: 5000, dur: 0.1, tau: 0.035, v: v * 0.5 }, r); }
    },
    '16bit': {
      k: function (b, i, v, C, r) { dTone(b, i, C, { f0: 155, f1: 47, tp: 0.035, dur: 0.3, tau: 0.13, v: v }); dNoise(b, i, C, { type: 'lp', fc: 3000, dur: 0.012, tau: 0.004, v: v * 0.5 }, r); },
      s: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'bp', fc: 1900, q: 0.6, dur: 0.22, tau: 0.075, v: v * 1.1 }, r); dTone(b, i, C, { f0: 230, f1: 175, tp: 0.02, dur: 0.1, tau: 0.045, v: v * 0.5 }); },
      h: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'hp', fc: 7500, dur: 0.05, tau: 0.016, v: v * 0.42 }, r); },
      o: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'hp', fc: 6500, dur: 0.3, tau: 0.1, v: v * 0.4 }, r); },
      t: function (b, i, v, C) { dTone(b, i, C, { f0: 150, f1: 82, tp: 0.07, dur: 0.35, tau: 0.14, v: v * 0.9 }); },
      m: function (b, i, v, C) { dTone(b, i, C, { f0: 240, f1: 140, tp: 0.07, dur: 0.3, tau: 0.12, v: v * 0.8 }); },
      c: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'hp', fc: 4200, dur: 1.4, tau: 0.42, v: v * 0.5 }, r); },
      r: function (b, i, v, C, r) { dTone(b, i, C, { f0: 820, f1: 780, tp: 0.01, dur: 0.06, tau: 0.02, v: v * 1.0 }); dNoise(b, i, C, { type: 'bp', fc: 2600, q: 2, dur: 0.03, tau: 0.01, v: v * 1.4 }, r); },
      p: function (b, i, v, C, r) { for (var k = 0; k < 3; k++) dNoise(b, i + ((k * 0.011 * C.sr) | 0), C, { type: 'bp', fc: 1300, q: 1.2, dur: k === 2 ? 0.16 : 0.012, tau: k === 2 ? 0.05 : 0.006, v: v * 0.9 }, r); }
    },
    lofi: {
      k: function (b, i, v, C) { dTone(b, i, C, { f0: 105, f1: 43, tp: 0.045, dur: 0.38, tau: 0.16, v: v * 1.05, a: 0.003 }); },
      s: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'lp', fc: 3400, q: 0.7, dur: 0.2, tau: 0.065, v: v * 0.75, a: 0.002 }, r); dTone(b, i, C, { f0: 200, f1: 180, tp: 0.02, dur: 0.09, tau: 0.04, v: v * 0.35 }); },
      h: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'bp', fc: 6000, q: 1.2, dur: 0.04, tau: 0.013, v: v * 0.5 }, r); },
      o: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'bp', fc: 5500, q: 1, dur: 0.16, tau: 0.055, v: v * 0.45 }, r); },
      t: function (b, i, v, C) { dTone(b, i, C, { f0: 130, f1: 80, tp: 0.07, dur: 0.3, tau: 0.13, v: v * 0.8 }); },
      m: function (b, i, v, C) { dTone(b, i, C, { f0: 200, f1: 130, tp: 0.07, dur: 0.26, tau: 0.11, v: v * 0.7 }); },
      c: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'bp', fc: 5000, q: 0.5, dur: 1.0, tau: 0.3, v: v * 0.3, a: 0.02 }, r); },
      r: function (b, i, v, C, r) { dTone(b, i, C, { f0: 640, f1: 600, tp: 0.01, dur: 0.06, tau: 0.02, v: v * 0.9 }); dNoise(b, i, C, { type: 'bp', fc: 1800, q: 2, dur: 0.03, tau: 0.01, v: v * 1.2 }, r); },
      p: function (b, i, v, C, r) { for (var k = 0; k < 3; k++) dNoise(b, i + ((k * 0.012 * C.sr) | 0), C, { type: 'bp', fc: 1100, q: 1, dur: k === 2 ? 0.14 : 0.012, tau: k === 2 ? 0.045 : 0.006, v: v * 0.6 }, r); }
    },
    wa: {   // k=大太鼓(ドン) s=締太鼓(テン) h=鉦(チ) o=鉦(チャン) r=ふち打ち(カ) t,m=桶胴 c=大太鼓+鉦 p=拍子木
      k: function (b, i, v, C, r) { dTone(b, i, C, { f0: 96, f1: 57, tp: 0.05, dur: 0.9, tau: 0.3, v: v, a: 0.002 }); dTone(b, i, C, { f0: 153, f1: 91, tp: 0.05, dur: 0.4, tau: 0.12, v: v * 0.35 }); dNoise(b, i, C, { type: 'lp', fc: 500, q: 0.7, dur: 0.06, tau: 0.02, v: v * 1.2 }, r); },
      s: function (b, i, v, C, r) { dTone(b, i, C, { f0: 345, f1: 300, tp: 0.02, dur: 0.2, tau: 0.065, v: v * 0.7 }); dTone(b, i, C, { f0: 548, f1: 478, tp: 0.02, dur: 0.12, tau: 0.035, v: v * 0.3 }); dNoise(b, i, C, { type: 'bp', fc: 2600, q: 1, dur: 0.05, tau: 0.014, v: v * 0.7 }, r); },
      h: function (b, i, v, C) { dTone(b, i, C, { f0: 2350, f1: 2350, tp: 1, dur: 0.07, tau: 0.02, v: v * 0.2 }); dTone(b, i, C, { f0: 3320, f1: 3320, tp: 1, dur: 0.06, tau: 0.016, v: v * 0.14 }); },
      o: function (b, i, v, C) { dTone(b, i, C, { f0: 2350, f1: 2350, tp: 1, dur: 0.5, tau: 0.14, v: v * 0.2 }); dTone(b, i, C, { f0: 3320, f1: 3320, tp: 1, dur: 0.4, tau: 0.1, v: v * 0.14 }); dTone(b, i, C, { f0: 5480, f1: 5480, tp: 1, dur: 0.2, tau: 0.05, v: v * 0.07 }); },
      r: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'bp', fc: 1150, q: 5, dur: 0.06, tau: 0.016, v: v * 5 }, r); dNoise(b, i, C, { type: 'bp', fc: 2500, q: 5, dur: 0.04, tau: 0.01, v: v * 2.6 }, r); },
      t: function (b, i, v, C, r) { dTone(b, i, C, { f0: 160, f1: 112, tp: 0.04, dur: 0.5, tau: 0.16, v: v * 0.85 }); dNoise(b, i, C, { type: 'lp', fc: 900, q: 0.7, dur: 0.04, tau: 0.012, v: v * 0.8 }, r); },
      m: function (b, i, v, C, r) { dTone(b, i, C, { f0: 215, f1: 165, tp: 0.04, dur: 0.4, tau: 0.12, v: v * 0.8 }); dNoise(b, i, C, { type: 'lp', fc: 1200, q: 0.7, dur: 0.04, tau: 0.012, v: v * 0.7 }, r); },
      c: function (b, i, v, C, r) { KITS.wa.k(b, i, v, C, r); KITS.wa.o(b, i, v * 0.9, C, r); },
      p: function (b, i, v, C, r) { dNoise(b, i, C, { type: 'bp', fc: 1500, q: 7, dur: 0.08, tau: 0.02, v: v * 6 }, r); dNoise(b, i, C, { type: 'bp', fc: 3100, q: 6, dur: 0.05, tau: 0.012, v: v * 2.8 }, r); }
    }
  };

  // ------------------------------------------------------------------ styles / 音の作り
  // roles: 役ごとの楽器。oct=オクターブずらし、vol=大きさ、pan=左右(-1〜1)、echo / rev=響きへ送る量
  var STYLES = {
    '8bit': {
      label: { ja: '8 ビット風', en: '8-bit' }, tail: 2.4, chordAsArp: true,
      echo: { beats: 0.75, fb: 0.2, lp: 6000 },
      roles: {
        lead: { fn: 'osc', wave: 'pulse', duty: 0.25, a: 0.002, d: 0.07, s: 0.72, r: 0.04, vib: { rate: 6, depth: 13, delay: 0.2 }, vol: 0.5, pan: 0, echo: 0.22 },
        counter: { fn: 'osc', wave: 'pulse', duty: 0.5, a: 0.002, d: 0.1, s: 0.55, r: 0.05, vol: 0.3, pan: 0.35, echo: 0.1 },
        harmony: { fn: 'osc', wave: 'pulse', duty: 0.125, a: 0.002, d: 0.09, s: 0.5, r: 0.03, arpRate: 28, vol: 0.34, pan: -0.35 },
        bass: { fn: 'osc', wave: 'tri', nes: true, a: 0.001, d: 0.02, s: 1, r: 0.012, vol: 0.48, pan: 0 },
        extra: { fn: 'osc', wave: 'pulse', duty: 0.125, a: 0.001, d: 0.05, s: 0.35, r: 0.03, vol: 0.27, pan: 0.5, echo: 0.15 },
        drums: { kit: '8bit', vol: 0.85, pan: 0 }, drums2: { kit: '8bit', vol: 0.62, pan: -0.2 }
      }
    },
    '16bit': {
      label: { ja: '16 ビット風', en: '16-bit' }, tail: 4.2,
      echo: { beats: 0.75, fb: 0.42, lp: 3200 }, reverb: { t60: 1.1, damp: 0.45 },
      roles: {
        lead: { fn: 'osc', wave: 'fm', ratio: 1, index: 1.9, iSus: 0.55, idecay: 0.12, a: 0.012, d: 0.1, s: 0.8, r: 0.09, vib: { rate: 5.5, depth: 11, delay: 0.22 }, vol: 0.42, pan: 0, echo: 0.28, rev: 0.12 },
        counter: { fn: 'osc', wave: 'wt', table: 'strings', det: 8, a: 0.07, d: 0.1, s: 0.9, r: 0.2, lp: 3600, vol: 0.34, pan: 0.3, echo: 0.12, rev: 0.25 },
        harmony: { fn: 'osc', wave: 'fm', ratio: 1, index: 1.5, iSus: 0.22, idecay: 0.25, a: 0.003, d: 0.02, s: 1, tau: 0.9, r: 0.2, vol: 0.22, pan: -0.3, echo: 0.14, rev: 0.15 },
        bass: { fn: 'osc', wave: 'fm', ratio: 1, index: 2.6, iSus: 0.25, idecay: 0.07, a: 0.003, d: 0.1, s: 0.8, r: 0.05, vol: 0.32, pan: 0 },
        extra: { fn: 'osc', wave: 'fm', ratio: 3.5, index: 2.0, iSus: 0.12, idecay: 0.2, a: 0.002, d: 0.02, s: 1, tau: 0.35, r: 0.25, vol: 0.08, pan: 0.45, echo: 0.3, rev: 0.2 },
        drums: { kit: '16bit', vol: 0.55, pan: 0, rev: 0.08 }, drums2: { kit: '16bit', vol: 0.6, pan: -0.15, rev: 0.1 }
      }
    },
    lofi: {
      label: { ja: 'ローファイ', en: 'Lo-fi' }, tail: 4.0, tempoMul: 0.9, swingAdd: 0.1, stemLp: 5200, crackle: 0.012, wow: 0.0016,
      echo: { beats: 0.5, fb: 0.28, lp: 2400 }, reverb: { t60: 1.4, damp: 0.6 },
      roles: {
        lead: { fn: 'osc', wave: 'fm', ratio: 1, index: 1.1, iSus: 0.2, idecay: 0.3, a: 0.006, d: 0.02, s: 1, tau: 1.3, r: 0.12, trem: { rate: 4.2, depth: 0.14 }, lp: 3000, oct: -1, vol: 0.5, pan: 0.05, echo: 0.16, rev: 0.22 },
        counter: { fn: 'osc', wave: 'sine', h2: 0.12, a: 0.05, d: 0.1, s: 0.85, r: 0.16, vib: { rate: 5, depth: 9, delay: 0.12 }, vol: 0.2, pan: 0.35, echo: 0.2, rev: 0.3 },
        harmony: { fn: 'osc', wave: 'fm', ratio: 1, index: 0.9, iSus: 0.2, idecay: 0.3, a: 0.008, d: 0.02, s: 1, tau: 1.1, r: 0.3, trem: { rate: 4.2, depth: 0.2 }, lp: 2000, vol: 0.26, pan: -0.25, rev: 0.25 },
        bass: { fn: 'osc', wave: 'fm', ratio: 1, index: 0.7, iSus: 0.3, idecay: 0.1, a: 0.008, d: 0.1, s: 0.85, r: 0.08, lp: 900, vol: 0.34, pan: 0 },
        extra: { fn: 'osc', wave: 'fm', ratio: 4, index: 0.9, iSus: 0.1, idecay: 0.15, a: 0.003, d: 0.02, s: 1, tau: 0.5, r: 0.3, lp: 4200, vol: 0.12, pan: 0.45, echo: 0.3, rev: 0.3 },
        drums: { kit: 'lofi', vol: 0.55, pan: 0, rev: 0.08 }, drums2: { kit: 'lofi', vol: 0.55, pan: -0.15, rev: 0.12 }
      }
    },
    wa: {
      label: { ja: '和楽器風', en: 'Wagakki' }, tail: 5.0,
      echo: { beats: 0.75, fb: 0.2, lp: 3000 }, reverb: { t60: 1.8, damp: 0.4 },
      roles: {
        lead: { fn: 'flute', a: 0.045, r: 0.07, breath: 0.5, vol: 0.4, pan: 0, echo: 0.1, rev: 0.3 },                                                  // 篠笛
        counter: { fn: 'pluck', damp: 0.14, t60: 1.3, pick: 0.12, exLp: 7000, buzz: 0.35, thump: 0.25, rel: 0.1, vol: 0.5, pan: 0.3, rev: 0.18 },     // 三味線
        harmony: { fn: 'pluck', damp: 0.2, t60: 3.2, pick: 0.2, exLp: 5200, rel: 0.5, vol: 0.7, pan: -0.3, rev: 0.25 },                                // 箏
        bass: { fn: 'pluck', damp: 0.38, t60: 2.2, pick: 0.3, exLp: 2600, rel: 0.2, vol: 1.0, pan: 0, rev: 0.08 },                                    // 十七絃(低い箏)
        extra: { fn: 'pluck', damp: 0.16, t60: 2.4, pick: 0.15, exLp: 6500, rel: 0.4, vol: 0.45, pan: 0.45, echo: 0.2, rev: 0.25 },                    // 高い箏
        drums: { kit: 'wa', vol: 0.36, pan: 0, rev: 0.2 }, drums2: { kit: 'wa', vol: 0.4, pan: -0.15, rev: 0.22 }
      }
    }
  };
  function resolveStyle(name, song) {
    var base = typeof name === 'object' ? name : STYLES[name];
    if (!base) throw new Error('GMC: unknown style "' + name + '" (use ' + Object.keys(STYLES).join(', ') + ')');
    var st = Object.assign({}, base), ov = song && song.styleOverrides && typeof name === 'string' && song.styleOverrides[name];
    st.roles = {}; Object.keys(base.roles).forEach(function (r) { st.roles[r] = Object.assign({}, base.roles[r], ov && ov.roles && ov.roles[r] || {}); });
    if (ov) Object.keys(ov).forEach(function (k) { if (k !== 'roles') st[k] = ov[k]; });
    return st;
  }

  // ------------------------------------------------------------------ fx / 響き
  function fxEcho(send, L, R, D, fb, lpHz, sr) {
    var n = send.length, wl = new Float32Array(n), wr = new Float32Array(n), k = 1 - Math.exp(-TAU * lpHz / sr), yl = 0, i, x;
    for (i = D; i < n; i++) { x = send[i - D] + fb * wr[i - D]; yl += k * (x - yl); wl[i] = yl; wr[i] = wl[i - D] * 0.85; }
    for (i = 0; i < n; i++) { L[i] += wl[i]; R[i] += wr[i]; }
  }
  function fxReverb(send, L, R, t60, damp, sr) {
    var n = send.length, combs = [0.0297, 0.0371, 0.0411, 0.0437], aps = [0.005, 0.0017], ch, c, i;
    for (ch = 0; ch < 2; ch++) {
      var acc = new Float32Array(n), out = ch ? R : L;
      for (c = 0; c < 4; c++) {
        var D = Math.round(combs[c] * sr) + ch * 23, g = Math.pow(10, -3 * (D / sr) / t60), buf = new Float32Array(n), lp = 0;
        for (i = D; i < n; i++) { lp += (1 - damp) * (buf[i - D] - lp); buf[i] = send[i - D] + g * lp; acc[i] += buf[i]; }
      }
      for (c = 0; c < 2; c++) {
        var Da = Math.round(aps[c] * sr) + ch * 7, y = new Float32Array(n);
        for (i = 0; i < n; i++) { var xd = i >= Da ? acc[i - Da] : 0, yd = i >= Da ? y[i - Da] : 0; y[i] = -0.5 * acc[i] + xd + 0.5 * yd; }
        acc = y;
      }
      for (i = 0; i < n; i++) out[i] += acc[i] * 0.25;
    }
  }
  function onePole2(x, hz, sr) { var k = 1 - Math.exp(-TAU * hz / sr), a = 0, b = 0, i; for (i = 0; i < x.length; i++) { a += k * (x[i] - a); b += k * (a - b); x[i] = b; } }

  // ------------------------------------------------------------------ render / 曲を音にする
  function* renderGen(song, opt) {
    opt = opt || {};
    var styleName = opt.style || song.style || '8bit', st = resolveStyle(styleName, song), sr = opt.sampleRate || 44100;
    var C0 = compile(song); if (C0.errors.length) throw new Error('GMC: score errors / 譜面の誤り\n' + C0.errors.join('\n'));
    var bpm = song.bpm * (st.tempoMul || 1), swing = Math.min(0.5, (song.swing || 0) + (st.swingAdd || 0)) * 24, spt = 60 / (bpm * TPQ);
    function tsec(t) { var q = Math.floor(t / TPQ), p = t - q * TPQ; p = p < 24 ? p * (24 + swing) / 24 : 24 + swing + (p - 24) * (24 - swing) / 24; return (q * TPQ + p) * spt; }
    var I = C0.introTicks, Lp = C0.loopTicks, introN = Math.round(tsec(I) * sr), loopN = Math.round(tsec(Lp) * sr), passes = I > 0 ? 2 : 1;
    var bodyN = introN + loopN * passes, tailN = Math.round((st.tail || 2) * sr), N = bodyN + tailN;
    var useFx = opt.fx !== false, solo = opt.solo || null, loopSec = loopN / sr;
    var C = { sr: sr, loopSec: loopSec, wow: !!st.wow, wowD: st.wow || 0, wowR: TAU * (Math.max(1, Math.round(0.55 * loopSec)) / loopSec) / sr };
    var stems = [0, 1, 2].map(function () { return { L: new Float32Array(N), R: new Float32Array(N), e: new Float32Array(N), r: new Float32Array(N), used: false }; });
    var roleList = ROLES.filter(function (r) { return C0.tracks[r].length && st.roles[r] && (!solo || solo.indexOf(r) >= 0); }), done = 0;
    for (var ri = 0; ri < roleList.length; ri++) {
      var role = roleList[ri], rp = st.roles[role], evs = C0.tracks[role], tb = new Float32Array(N), isDrum = role === 'drums' || role === 'drums2';
      var kit = isDrum ? KITS[rp.kit] : null, fn = isDrum ? null : VOICE[rp.fn || 'osc'], octShift = ((rp.oct || 0) + ((song.octaves && song.octaves[role]) || 0)) * 12, roleId = ROLES.indexOf(role);
      for (var pass = 0; pass < passes; pass++) {
        for (var ei = 0; ei < evs.length; ei++) {
          var ev = evs[ei]; if (pass === 1 && ev.t < I) continue;
          var rel = ev.t < I ? ev.t : ev.t - I;   // ループの中の位置で計算する(前奏の有無で 1 サンプルずれないように)
          var i0 = ev.t < I ? Math.round(tsec(rel) * sr) : introN + pass * loopN + Math.round(tsec(rel) * sr);
          var seed = hash3(roleId * 7919 + 13, Math.round((ev.t < I ? ev.t : ev.t - I) * 16) + (ev.t < I ? 1 : 0), isDrum ? ev.k.charCodeAt(0) : (Array.isArray(ev.m) ? ev.m[0] : ev.m));
          if (isDrum) { var df = kit[ev.k]; if (df) df(tb, i0, ev.v, C, rng(seed)); continue; }
          var ng = Math.max(64, Math.round((tsec(rel + ev.d * ev.g) - tsec(rel)) * sr));
          if (Array.isArray(ev.m)) {
            if (st.chordAsArp) fn(tb, i0, ng, ev.m.map(function (m) { return mtof(m + octShift); }), ev.v, C, rp, seed);
            else for (var ci = 0; ci < ev.m.length; ci++) { var off = Math.round(ci * (ev.strum || 0) * spt * sr); fn(tb, i0 + off, Math.max(64, ng - off), mtof(ev.m[ci] + octShift), ev.v * (ev.m.length > 2 ? 0.75 : 0.85), C, rp, seed + ci * 101); }
          } else fn(tb, i0, ng, mtof(ev.m + octShift), ev.v, C, rp, seed);
        }
      }
      var sm = stems[Math.max(0, Math.min(2, C0.layers[role] | 0))], pan = rp.pan || 0, gl = rp.vol * Math.cos((pan + 1) * Math.PI / 4) * 1.414, gr = rp.vol * Math.sin((pan + 1) * Math.PI / 4) * 1.414, ge = rp.vol * (rp.echo || 0), gv = rp.vol * (rp.rev || 0), i, x;
      sm.used = true;
      for (i = 0; i < N; i++) { x = tb[i]; if (x !== 0) { sm.L[i] += x * gl; sm.R[i] += x * gr; if (ge) sm.e[i] += x * ge; if (gv) sm.r[i] += x * gv; } }
      done++; yield done / (roleList.length + 2);
    }
    if (st.crackle && !solo) {   // レコードのぱちぱち(ループの中の位置で決まるので、継ぎ目でも同じになる)
      var rc = rng(song.seed || 20261223), cr = new Float32Array(loopN), cl = 0, hiss = 0, j;
      for (j = 0; j < loopN; j++) { var w = rc(); hiss += 0.25 * ((rc() * 2 - 1) - hiss); cl *= 0.72; if (w < 0.00035) cl = (rc() * 2 - 1) * 9; cr[j] = (hiss * 0.5 + cl) * st.crackle; }
      for (j = 0; j < bodyN; j++) { var q = j < introN ? j % loopN : (j - introN) % loopN; stems[0].L[j] += cr[q]; stems[0].R[j] += cr[(q + 977) % loopN]; }
      stems[0].used = true;
    }
    for (var si = 0; si < 3; si++) {
      var s = stems[si];
      if (s.used) {
        if (useFx && st.echo) fxEcho(s.e, s.L, s.R, Math.max(1, Math.round(st.echo.beats * 60 / bpm * sr)), st.echo.fb, st.echo.lp || 4000, sr);
        if (useFx && st.reverb) fxReverb(s.r, s.L, s.R, st.reverb.t60, st.reverb.damp, sr);
        if (st.stemLp) { onePole2(s.L, st.stemLp, sr); onePole2(s.R, st.stemLp, sr); }
        if (passes === 1 && opt.wrapTail !== false) for (var k = 0; k < tailN; k++) { s.L[k % bodyN] += s.L[bodyN + k]; s.R[k % bodyN] += s.R[bodyN + k]; }
      }
      s.L = s.L.subarray(0, bodyN); s.R = s.R.subarray(0, bodyN); s.e = s.r = null;
    }
    yield (roleList.length + 1) / (roleList.length + 2);
    var loopStart = I > 0 ? introN + loopN : 0, res = {
      sampleRate: sr, style: styleName, stems: stems.map(function (s) { return { L: s.L, R: s.R, used: s.used }; }), length: bodyN,
      introSamples: introN, loopSamples: loopN, loopStart: loopStart, loopEnd: bodyN, bpm: bpm, secPerTick: spt, introTicks: I, loopTicks: Lp, gain: 1,
      tickToSample: function (t) { return t < I ? tsec(t) * sr : introN + (tsec(t) - tsec(I)) * sr; }
    };
    var mix = mixStems(res), an = analyze(mix.L.subarray(loopStart), mix.R.subarray(loopStart), sr), target = opt.lufs === undefined ? -16 : opt.lufs, ceil = opt.ceiling === undefined ? -1.5 : opt.ceiling;
    var pk = analyze(mix.L, mix.R, sr, { quick: true }).peakDb;
    if (opt.normalize !== false && isFinite(an.lufs)) {
      var gdb = Math.min(target - an.lufs, ceil - pk), g = Math.pow(10, gdb / 20);
      res.stems.forEach(function (s) { for (var i = 0; i < s.L.length; i++) { s.L[i] *= g; s.R[i] *= g; } });
      res.gain = g; res.lufs = an.lufs + gdb; res.peakDb = pk + gdb;
    } else { res.lufs = an.lufs; res.peakDb = pk; }
    return res;
  }
  function renderSong(song, opt) { var g = renderGen(song, opt), r; while (!(r = g.next()).done); return r.value; }
  function renderSongAsync(song, opt, onProgress) {
    return new Promise(function (resolve, reject) {
      var g; try { g = renderGen(song, opt); } catch (e) { reject(e); return; }
      (function step() {
        try {
          var r = g.next(); if (r.done) { resolve(r.value); return; }
          if (onProgress) onProgress(r.value);
          setTimeout(step, 0);
        } catch (e) { reject(e); }
      })();
    });
  }
  function mixStems(res, gains) {
    var n = res.length, L = new Float32Array(n), R = new Float32Array(n);
    res.stems.forEach(function (s, k) { var g = gains ? gains[k] : 1; if (!g || !s.used) return; for (var i = 0; i < n; i++) { L[i] += s.L[i] * g; R[i] += s.R[i] * g; } });
    return { L: L, R: R };
  }

  // ------------------------------------------------------------------ analysis / 音の点検
  function kWeight(x, sr) {   // ITU-R BS.1770 の K 特性(2 段のフィルタ)
    var out = new Float32Array(x.length), K = Math.tan(Math.PI * 1681.974450955533 / sr), Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416), Q = 0.7071752369554196;
    var a0 = 1 + K / Q + K * K, b0 = (Vh + Vb * K / Q + K * K) / a0, b1 = 2 * (K * K - Vh) / a0, b2 = (Vh - Vb * K / Q + K * K) / a0, a1 = 2 * (K * K - 1) / a0, a2 = (1 - K / Q + K * K) / a0;
    var K2 = Math.tan(Math.PI * 38.13547087602444 / sr), Q2 = 0.5003270373238773, c0 = 1 + K2 / Q2 + K2 * K2, c1 = 2 * (K2 * K2 - 1) / c0, c2 = (1 - K2 / Q2 + K2 * K2) / c0;
    var x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0, i, y, v;
    for (i = 0; i < x.length; i++) {
      y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
      v = y - 2 * u1 + u2 - c1 * v1 - c2 * v2; u2 = u1; u1 = y; v2 = v1; v1 = v; out[i] = v;
    }
    return out;
  }
  function lufs(L, R, sr) {
    var kl = kWeight(L, sr), kr = R ? kWeight(R, sr) : null, blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr), z = [], i, j, s;
    if (L.length < blk) return -Infinity;
    for (i = 0; i + blk <= L.length; i += hop) { s = 0; for (j = i; j < i + blk; j++) s += kl[j] * kl[j] + (kr ? kr[j] * kr[j] : 0); z.push(s / blk); }
    function mean(a) { var t = 0; a.forEach(function (v) { t += v; }); return a.length ? t / a.length : 0; }
    var g1 = z.filter(function (v) { return -0.691 + 10 * Math.log10(v + 1e-20) > -70; }); if (!g1.length) return -Infinity;
    var rel = -0.691 + 10 * Math.log10(mean(g1)) - 10, g2 = g1.filter(function (v) { return -0.691 + 10 * Math.log10(v) > rel; });
    return -0.691 + 10 * Math.log10(mean(g2.length ? g2 : g1));
  }
  function analyze(L, R, sr, o) {
    o = o || {}; R = R || L;
    var n = L.length, pk = 0, clip = 0, dc = 0, sq = 0, i, a;
    for (i = 0; i < n; i++) { a = Math.abs(L[i]); if (a > pk) pk = a; if (a >= 0.999) clip++; a = Math.abs(R[i]); if (a > pk) pk = a; if (a >= 0.999) clip++; dc += L[i] + R[i]; sq += L[i] * L[i] + R[i] * R[i]; }
    var res = { peak: pk, peakDb: 20 * Math.log10(pk + 1e-12), clipped: clip, dc: dc / (2 * n), rmsDb: 10 * Math.log10(sq / (2 * n) + 1e-20) };
    if (o.quick) return res;
    res.lufs = lufs(L, R, sr);
    // 継ぎ目:終わりの 1 点から始まりの 1 点への飛びを、その近くのふつうの 1 点ごとの動きと比べる
    var ls = o.loopStart || 0, le = o.loopEnd || n, W = Math.min(2048, (le - ls) >> 2), worst = { step: 0, ref: 0, ratio: 0 };
    [L, R].forEach(function (x) {
      var d = [], k; for (k = le - W; k < le - 1; k++) d.push(Math.abs(x[k + 1] - x[k])); for (k = ls; k < ls + W - 1; k++) d.push(Math.abs(x[k + 1] - x[k]));
      d.sort(function (p, q) { return p - q; });
      var ref = d[Math.floor(d.length * 0.99)] || 1e-9, step = Math.abs(x[ls] - x[le - 1]), ratio = step / Math.max(ref, 1e-6);
      if (ratio > worst.ratio) worst = { step: step, ref: ref, ratio: ratio };
    });
    res.seam = worst; res.seamOk = !(worst.ratio > 3 && worst.step > 0.01);
    return res;
  }
  function encodeWav(L, R, sr, o) {
    o = o || {}; var n = L.length, ch = R ? 2 : 1, hasLoop = o.loopEnd > 0, dataLen = n * ch * 2, smplLen = hasLoop ? 68 : 0, buf = new ArrayBuffer(44 + dataLen + smplLen), v = new DataView(buf), p = 0, i;
    function str(s) { for (var k = 0; k < s.length; k++) v.setUint8(p++, s.charCodeAt(k)); } function u32(x) { v.setUint32(p, x >>> 0, true); p += 4; } function u16(x) { v.setUint16(p, x, true); p += 2; }
    str('RIFF'); u32(36 + dataLen + smplLen); str('WAVE'); str('fmt '); u32(16); u16(1); u16(ch); u32(sr); u32(sr * ch * 2); u16(ch * 2); u16(16); str('data'); u32(dataLen);
    for (i = 0; i < n; i++) { var a = Math.max(-1, Math.min(1, L[i])); v.setInt16(p, Math.round(a * 32767), true); p += 2; if (R) { a = Math.max(-1, Math.min(1, R[i])); v.setInt16(p, Math.round(a * 32767), true); p += 2; } }
    if (hasLoop) { str('smpl'); u32(60); u32(0); u32(0); u32(Math.round(1e9 / sr)); u32(60); u32(0); u32(0); u32(0); u32(1); u32(0); u32(0); u32(0); u32(o.loopStart || 0); u32(o.loopEnd - 1); u32(0); u32(0); }
    return new Uint8Array(buf);
  }

  // ------------------------------------------------------------------ sfx / 効果音 30 種
  function sTone(b, t0, C, o) {   // f0→f1 へ動く音。steps=半音の階段(速いアルペジオ)
    var sr = C.sr, i0 = Math.round((t0 + (o.t || 0)) * sr), n = Math.min(b.length - i0, Math.round(o.dur * sr)); if (n <= 0) return;
    var w = WAVE[o.wave || 'pulse'], duty = o.duty || 0.5, ph = 0, a = (o.a || 0.002) * sr, r = Math.min(n, (o.r || 0.01) * sr), ratio = (o.f1 || o.f0) / o.f0, cv = o.curve || 1, pm = Math.pow(2, (C.pitch || 0) / 12);
    var vr = o.vib ? TAU * o.vib.rate / sr : 0, vd = o.vib ? o.vib.depth * 0.05946 : 0, stN = o.steps ? sr / (o.stepRate || 30) : 0, lpk = o.lp ? 1 - Math.exp(-TAU * o.lp / sr) : 0, ly = 0, i, f, dt, x, e, pos, u;
    for (i = 0; i < n; i++) {
      u = i / n; f = o.f0 * pm * Math.pow(ratio, Math.pow(u, cv));
      if (o.steps) f *= Math.pow(2, o.steps[((i / stN) | 0) % o.steps.length] / 12);
      if (vr) f *= 1 + vd * Math.sin(vr * i);
      dt = f / sr; ph += dt; if (ph >= 1) ph -= 1;
      if (w === 0) { x = (ph < duty ? 1 : -1) + blep(ph, dt); pos = ph - duty; if (pos < 0) pos += 1; x -= blep(pos, dt); x -= 2 * duty - 1; }
      else if (w === 1) x = 4 * Math.abs(ph - 0.5) - 1; else if (w === 2) x = 2 * ph - 1 - blep(ph, dt); else x = Math.sin(TAU * ph);
      e = o.tau ? Math.exp(-(i / sr) / o.tau) : 1; if (i < a) e *= i / a; if (n - i < r) e *= (n - i) / r;
      x *= e * o.v; if (lpk) { ly += lpk * (x - ly); x = ly; }
      b[i0 + i] += x;
    }
  }
  function sNoise(b, t0, C, o, rnd) { dNoise(b, Math.round((t0 + (o.t || 0)) * C.sr), C, Object.assign({ tau: 0.05 }, o), rnd); }
  function sSeq(b, t0, C, o) {
    var r = parseMML(o.mml, 0, 'sfx'), spt = 60 / (o.bpm * TPQ), p = Object.assign({ fn: 'osc', wave: 'pulse', duty: 0.25, a: 0.002, d: 0.05, s: 0.6, r: 0.05 }, o.inst || {});
    r.notes.forEach(function (nn, k) { VOICE[p.fn](b, Math.round((t0 + (o.t || 0) + nn.t * spt) * C.sr), Math.round(nn.d * nn.g * spt * C.sr), mtof(nn.m + (C.pitch || 0)), nn.v * (o.v || 0.5), C, p, 1000 + k); });
  }
  // 各効果音:len=長さ(秒)、parts=部品(tone / noise / seq)
  var SFX = {
    ok: { ja: '決定', en: 'OK', len: 0.28, parts: [{ k: 'tone', wave: 'pulse', duty: 0.25, f0: 988, dur: 0.06, v: 0.4 }, { k: 'tone', wave: 'pulse', duty: 0.25, f0: 1480, t: 0.06, dur: 0.2, tau: 0.07, v: 0.4 }] },
    cancel: { ja: '取り消し', en: 'Cancel', len: 0.26, parts: [{ k: 'tone', wave: 'pulse', duty: 0.5, f0: 660, dur: 0.07, v: 0.36 }, { k: 'tone', wave: 'pulse', duty: 0.5, f0: 440, t: 0.07, dur: 0.17, tau: 0.07, v: 0.36 }] },
    cursor: { ja: 'カーソル', en: 'Cursor', gain: 0.75, len: 0.07, parts: [{ k: 'tone', wave: 'pulse', duty: 0.125, f0: 880, dur: 0.045, tau: 0.03, v: 0.32 }] },
    coin: { ja: 'コイン', en: 'Coin', len: 0.5, parts: [{ k: 'tone', wave: 'pulse', duty: 0.5, f0: 1175, dur: 0.07, v: 0.34 }, { k: 'tone', wave: 'pulse', duty: 0.5, f0: 1760, t: 0.07, dur: 0.4, tau: 0.12, v: 0.34 }, { k: 'tone', wave: 'sine', f0: 3520, t: 0.07, dur: 0.3, tau: 0.08, v: 0.1 }] },
    jump: { ja: '跳ぶ', en: 'Jump', len: 0.24, parts: [{ k: 'tone', wave: 'pulse', duty: 0.25, f0: 260, f1: 760, curve: 0.7, dur: 0.2, tau: 0.25, v: 0.4 }] },
    land: { ja: '着地', en: 'Land', len: 0.14, parts: [{ k: 'tone', wave: 'tri', f0: 150, f1: 55, dur: 0.1, tau: 0.04, v: 0.7 }, { k: 'noise', type: 'lp', fc: 900, dur: 0.07, tau: 0.02, v: 0.5 }] },
    slash: { ja: '斬る', en: 'Slash', len: 0.24, parts: [{ k: 'noise', type: 'bp', fc: 7000, fc1: 1400, q: 1.6, dur: 0.2, tau: 0.07, v: 1.3, a: 0.012 }, { k: 'tone', wave: 'saw', f0: 2400, f1: 600, dur: 0.09, tau: 0.03, v: 0.12 }] },
    hit: { ja: '当たる', en: 'Hit', len: 0.2, parts: [{ k: 'noise', type: 'lp', fc: 2600, dur: 0.12, tau: 0.035, v: 0.9 }, { k: 'tone', wave: 'tri', f0: 240, f1: 70, dur: 0.14, tau: 0.05, v: 0.8 }] },
    hurt: { ja: 'ダメージ', en: 'Hurt', len: 0.3, parts: [{ k: 'tone', wave: 'pulse', duty: 0.5, f0: 420, f1: 140, dur: 0.26, tau: 0.2, v: 0.4, vib: { rate: 38, depth: 1.2 } }, { k: 'noise', rate: 3000, dur: 0.08, tau: 0.03, v: 0.3 }] },
    guard: { ja: 'はじく', en: 'Guard', len: 0.22, parts: [{ k: 'tone', wave: 'pulse', duty: 0.5, f0: 1245, dur: 0.16, tau: 0.045, v: 0.25 }, { k: 'tone', wave: 'pulse', duty: 0.25, f0: 1865, dur: 0.18, tau: 0.05, v: 0.22 }, { k: 'noise', type: 'hp', fc: 5000, dur: 0.03, tau: 0.008, v: 0.5 }] },
    levelup: { ja: 'レベルアップ', en: 'Level up', len: 1.25, parts: [{ k: 'seq', bpm: 168, mml: 'o5 l16 q7 c e g > c e g > c8 ^4', v: 0.4, inst: { duty: 0.25, vib: { rate: 7, depth: 16, delay: 0.25 }, r: 0.12 } }, { k: 'seq', bpm: 168, mml: 'o4 l16 q7 e g > c e g > c e8 ^4', v: 0.22, inst: { duty: 0.5, r: 0.12 } }] },
    chest: { ja: '宝箱', en: 'Chest', len: 1.1, parts: [{ k: 'tone', wave: 'saw', f0: 70, f1: 120, dur: 0.26, v: 0.3, vib: { rate: 24, depth: 2 }, lp: 900, a: 0.03, r: 0.05 }, { k: 'noise', type: 'lp', fc: 500, t: 0.26, dur: 0.06, tau: 0.02, v: 0.8 }, { k: 'seq', bpm: 200, t: 0.34, mml: 'o6 l16 q8 d f+ a > d4', v: 0.3, inst: { wave: 'tri', s: 0.8, r: 0.25 } }, { k: 'seq', bpm: 200, t: 0.34, mml: 'o5 l16 q8 a > d f+ a4', v: 0.2, inst: { duty: 0.5, r: 0.25 } }] },
    item: { ja: 'アイテム', en: 'Item', len: 0.42, parts: [{ k: 'seq', bpm: 220, mml: 'o5 l16 q7 g > c e8.', v: 0.38, inst: { duty: 0.25, r: 0.1 } }] },
    heal: { ja: '回復', en: 'Heal', len: 0.95, parts: [{ k: 'seq', bpm: 150, mml: 'o5 l16 q8 c e g > c e g4', v: 0.3, inst: { wave: 'sine', h2: 0.2, a: 0.02, s: 0.9, r: 0.3, vib: { rate: 6, depth: 12, delay: 0.05 } } }, { k: 'tone', wave: 'sine', f0: 1568, f1: 3136, t: 0.3, dur: 0.5, tau: 0.3, v: 0.07, vib: { rate: 9, depth: 0.3 }, a: 0.1 }] },
    powerup: { ja: 'パワーアップ', en: 'Power up', len: 0.62, parts: [{ k: 'tone', wave: 'pulse', duty: 0.25, f0: 330, f1: 1320, dur: 0.55, steps: [0, 4, 7, 12], stepRate: 22, v: 0.36, r: 0.08 }] },
    powerdown: { ja: 'パワーダウン', en: 'Power down', len: 0.62, parts: [{ k: 'tone', wave: 'pulse', duty: 0.25, f0: 990, f1: 247, dur: 0.55, steps: [0, -3, -7, -12], stepRate: 18, v: 0.34, r: 0.08 }] },
    explosion: { ja: '爆発', en: 'Explosion', len: 1.0, parts: [{ k: 'noise', type: 'lp', fc: 3200, fc1: 180, dur: 0.95, tau: 0.3, v: 1.1 }, { k: 'tone', wave: 'sine', f0: 95, f1: 28, dur: 0.7, tau: 0.25, v: 0.8 }, { k: 'noise', rate: 1200, dur: 0.3, tau: 0.1, v: 0.3 }] },
    shot: { ja: 'ショット', en: 'Shot', len: 0.16, parts: [{ k: 'tone', wave: 'pulse', duty: 0.25, f0: 1900, f1: 320, curve: 0.6, dur: 0.14, tau: 0.09, v: 0.34 }] },
    magic: { ja: '魔法', en: 'Magic', len: 0.85, parts: [{ k: 'tone', wave: 'sine', f0: 520, f1: 2080, dur: 0.7, tau: 0.4, v: 0.22, vib: { rate: 14, depth: 0.7 }, a: 0.04 }, { k: 'tone', wave: 'tri', f0: 1040, f1: 1040, dur: 0.7, steps: [0, 7, 12, 19, 24, 19], stepRate: 26, tau: 0.35, v: 0.2 }, { k: 'noise', type: 'bp', fc: 3000, fc1: 9000, q: 3, dur: 0.6, tau: 0.3, v: 0.5, a: 0.08 }] },
    door: { ja: 'ドア', en: 'Door', len: 0.55, parts: [{ k: 'tone', wave: 'saw', f0: 62, f1: 84, dur: 0.33, v: 0.32, vib: { rate: 17, depth: 1.6 }, lp: 700, a: 0.04, r: 0.06 }, { k: 'noise', type: 'lp', fc: 420, t: 0.36, dur: 0.12, tau: 0.03, v: 1.1 }, { k: 'tone', wave: 'sine', f0: 110, f1: 60, t: 0.36, dur: 0.14, tau: 0.04, v: 0.6 }] },
    step: { ja: '足音', en: 'Step', gain: 0.6, len: 0.07, parts: [{ k: 'noise', type: 'bp', fc: 700, q: 1.2, dur: 0.05, tau: 0.014, v: 0.7 }] },
    error: { ja: 'だめ', en: 'Error', len: 0.34, parts: [{ k: 'tone', wave: 'pulse', duty: 0.5, f0: 147, dur: 0.11, v: 0.34 }, { k: 'tone', wave: 'pulse', duty: 0.5, f0: 139, dur: 0.11, v: 0.2 }, { k: 'tone', wave: 'pulse', duty: 0.5, f0: 147, t: 0.15, dur: 0.16, v: 0.34 }, { k: 'tone', wave: 'pulse', duty: 0.5, f0: 139, t: 0.15, dur: 0.16, v: 0.2 }] },
    blip: { ja: '会話の送り', en: 'Text blip', gain: 0.6, len: 0.04, parts: [{ k: 'tone', wave: 'pulse', duty: 0.25, f0: 830, dur: 0.022, v: 0.26, r: 0.006 }] },
    pause: { ja: 'ポーズ', en: 'Pause', len: 0.34, parts: [{ k: 'seq', bpm: 240, mml: 'o5 l16 q5 f+ b f+ > d+8', v: 0.34, inst: { wave: 'tri', s: 0.9, r: 0.06 } }] },
    save: { ja: 'セーブ', en: 'Save', len: 0.95, parts: [{ k: 'seq', bpm: 132, mml: 'o5 l8 q8 c g e > c4', v: 0.3, inst: { wave: 'fm', ratio: 3.5, index: 1.4, iSus: 0.1, idecay: 0.2, s: 1, tau: 0.3, r: 0.3 } }] },
    warp: { ja: 'ワープ', en: 'Warp', len: 0.8, parts: [{ k: 'tone', wave: 'sine', f0: 300, f1: 2400, curve: 1.6, dur: 0.75, v: 0.26, vib: { rate: 22, depth: 1.5 }, a: 0.05, r: 0.15 }, { k: 'tone', wave: 'pulse', duty: 0.125, f0: 600, f1: 4800, curve: 1.6, dur: 0.75, v: 0.08, steps: [0, 5, 0, 7], stepRate: 40, a: 0.05, r: 0.15 }] },
    defeat: { ja: 'やられた', en: 'Defeat', len: 1.9, parts: [{ k: 'seq', bpm: 104, mml: 'o5 l8 q7 e d c < b- a2', v: 0.36, inst: { duty: 0.5, vib: { rate: 5.5, depth: 22, delay: 0.25 }, r: 0.3 } }, { k: 'seq', bpm: 104, mml: 'o4 l8 q7 a g f e d2', v: 0.22, inst: { wave: 'tri', s: 0.9, r: 0.3 } }] },
    clear: { ja: 'クリア', en: 'Clear', len: 2.2, parts: [{ k: 'seq', bpm: 152, mml: 'o5 l16 q6 g > c e g r8 < b- > d f b- r8 > c2', v: 0.36, inst: { duty: 0.25, vib: { rate: 6.5, depth: 15, delay: 0.3 }, r: 0.25 } }, { k: 'seq', bpm: 152, mml: 'o5 l16 q6 e g > c e r8 < f b- > d f r8 g2', v: 0.22, inst: { duty: 0.5, r: 0.25 } }, { k: 'seq', bpm: 152, mml: 'o3 l4 q7 c. < b-. > c2', v: 0.5, inst: { wave: 'tri', nes: true, s: 1, r: 0.2 } }] },
    secret: { ja: '発見', en: 'Secret', len: 0.95, parts: [{ k: 'seq', bpm: 190, mml: 'o5 l16 q8 c e- f+ a > c e- f+4', v: 0.3, inst: { wave: 'tri', s: 0.9, r: 0.3 } }, { k: 'seq', bpm: 190, t: 0.04, mml: 'o6 l16 q8 c e- f+ a > c e- f+4', v: 0.1, inst: { duty: 0.125, r: 0.3 } }] },
    tick: { ja: '秒読み', en: 'Tick', len: 0.09, parts: [{ k: 'noise', type: 'bp', fc: 1500, q: 7, dur: 0.07, tau: 0.016, v: 3 }, { k: 'noise', type: 'bp', fc: 3100, q: 6, dur: 0.05, tau: 0.01, v: 1.4 }] }
  };
  function renderSfx(name, opt) {
    opt = opt || {}; var def = typeof name === 'object' ? name : SFX[name]; if (!def) throw new Error('GMC: unknown sfx "' + name + '"');
    var sr = opt.sampleRate || 44100, b = new Float32Array(Math.ceil((def.len + 0.02) * sr)), C = { sr: sr, pitch: opt.pitch || 0 }, rnd = rng(opt.seed || 7), pk = 0, i;
    def.parts.forEach(function (p) { if (p.k === 'tone') sTone(b, 0, C, p); else if (p.k === 'noise') sNoise(b, 0, C, p, rnd); else sSeq(b, 0, C, p); });
    var fade = Math.min(b.length, Math.round(0.006 * sr)); for (i = 0; i < fade; i++) b[b.length - 1 - i] *= i / fade;
    for (i = 0; i < b.length; i++) pk = Math.max(pk, Math.abs(b[i]));
    if (opt.normalize !== false) {   // 大きさをそろえる:実効値 0.2 を目標に、ピークは 0.8 まで
      var sq = 0; for (i = 0; i < b.length; i++) sq += b[i] * b[i];
      var g = Math.min((opt.peak || 0.8) / (pk || 1), (opt.rms || 0.2) / (Math.sqrt(sq / b.length) || 1)) * (def.gain || 1);
      for (i = 0; i < b.length; i++) b[i] *= g;
    }
    return b;
  }

  GMC.TPQ = TPQ; GMC.SCALES = SCALES; GMC.CHORDS = CHORDS; GMC.HARMONY = HARMONY; GMC.BASS = BASS; GMC.STYLES = STYLES; GMC.KITS = KITS; GMC.SFX = SFX; GMC.ROLES = ROLES; GMC.VOICE = VOICE;
  GMC.notePc = notePc; GMC.parseChord = parseChord; GMC.parseChords = parseChords; GMC.parseMML = parseMML; GMC.compile = compile; GMC.mtof = mtof; GMC.rng = rng;
  GMC.resolveStyle = resolveStyle; GMC.renderSong = renderSong; GMC.renderSongAsync = renderSongAsync; GMC.mixStems = mixStems; GMC.renderSfx = renderSfx;
  GMC.analyze = analyze; GMC.lufs = lufs; GMC.encodeWav = encodeWav;
  return GMC;
});
