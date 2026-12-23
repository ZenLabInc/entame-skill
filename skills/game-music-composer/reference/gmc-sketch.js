/*! game-music-composer sketch — MIT License — needs gmc.js
 *  場面の名前と乱数の種から、曲の下書き(譜面のデータ)を作る。旋律は乱数と決まりから作るので、既存の曲の記憶から出てこない。
 *  下書きは「直す前の材料」。点検(tools/check.cjs)に通してから、SKILL.md の手順で動機と山場を自分で直す。
 *  GMC.sketch({ scene: 'battle', seed: 7 }) → song    GMC.songToSource(song) → 'GMC_SONGS.push({...})' の文字
 *  GMC.SCENES: 場面ごとの速さ・旋法・和音の進み・伴奏の型の表(SKILL.md の表と同じもの)
 */
(function (root) {
  'use strict';
  var GMC = root.GMC; if (!GMC) throw new Error('gmc-sketch.js: load gmc.js first');
  var ROCK = { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
  // prog: ローマ数字(I=主和音。b は半音下げ)。A=前半 8 小節、B=後半 8 小節
  var SCENES = {
    town: { ja: '町', en: 'Town', style: '8bit', bpm: [102, 116], keys: ['F', 'G', 'C', 'D'], mode: 'major', feel: 'medium', feelB: 'calm',
      A: ['I V/VII VIm IIIm IV I/III IIm7 V7', 'I VIm IV V I VIm IIm7 V7'], B: ['IV V IIIm7 VIm IIm7 V7 I V7sus4', 'IV V IIIm VIm IV V I I'],
      harmony: 'arp8', bass: 'bounce', extra: 'arp16', drums: ROCK, fill: { s: '....x.......x.xx' }, drums2: { r: '..x...x...x..x..', p: '....x.......x...' } },
    field: { ja: '野原', en: 'Field', style: '16bit', bpm: [124, 138], keys: ['C', 'D', 'G', 'A'], mode: 'major', feel: 'medium', feelB: 'calm', leap: 0.3,
      A: ['I V/VII VIm IIIm IV I/III IIm7 V', 'I V VIm IV I V bVI bVII'], B: ['IV V IIIm7 VIm IV V I V', 'IV V VIm VIm IV V bVII V'],
      harmony: 'gallop', bass: 'gallop', extra: 'arpUp16', drums: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' }, fill: { s: '....x.......x.xx' }, drums2: { p: '....x.......x...', o: '..x...x...x...x.' } },
    battle: { ja: '戦闘', en: 'Battle', style: '8bit', bpm: [150, 170], keys: ['A', 'E', 'D', 'G'], mode: 'minor', feel: 'busy', feelB: 'medium',
      A: ['Im bVI bVII Vm Im bVI bVII V', 'Im bVII bVI V Im bVII bVI V'], B: ['bVI bVII Im Im bVI bVII V7sus4 V7', 'IVm bVII bIII bVI IVm V Im V'],
      harmony: 'stab', bass: 'octave8', extra: 'arp16', drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, fill: { s: '....x.....x.xxxx' }, drums2: { o: '..x...x...x...x.', t: '..............xx' } },
    boss: { ja: 'ボス', en: 'Boss', style: '16bit', bpm: [140, 156], keys: ['D', 'E', 'C', 'A'], mode: 'phrygian', feel: 'medium', feelB: 'busy', low: true,
      A: ['Im Im bII Im Im bVI IVm V7', 'Im bII Im bVII bVI bVI V7sus4 V7'], B: ['bVI bVII Im Im bVI IIdim V7sus4 V7', 'IVm IVm Im Im bII bII V7 V7'],
      harmony: 'pulse8', bass: 'pedal8', extra: 'arp16', drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, fill: { s: '....x.......xxxx' }, drums2: { t: 'x.....x.....x...', m: '...x.....x.....x' } },
    cave: { ja: '洞窟', en: 'Cave', style: '16bit', bpm: [76, 92], keys: ['E', 'D', 'A', 'B'], mode: 'dorian', feel: 'sparse', feelB: 'calm',
      A: ['Im7 Im7 IV Im7 bVIM7 Vm7 IVm7 V7sus4', 'Im7 IV Im7 IV bIIIM7 IV Im7 Im7'], B: ['IVm7 Vm7 bVIM7 bVII IVm7 Vm7 Im Im', 'bVIM7 bVII Im7 Im7 bVIM7 bVII V7sus4 V7sus4'],
      harmony: 'arpUp8', bass: 'long', extra: 'arpUp16', drums: { k: 'x.........x.....', r: '....x.......x...', h: '..x...x...x...x.' }, drums2: { h: 'x.xxx.xxx.xxx.xx' } },
    victory: { ja: '勝利', en: 'Victory', style: '8bit', bpm: [132, 148], keys: ['C', 'D', 'F', 'Bb'], mode: 'major', feel: 'medium', feelB: 'medium', leap: 0.25,
      A: ['I VIm7 IV V I VIm7 IIm7 V', 'I IV V I VIm IV bVII V'], B: ['IV V IIIm VIm IIm7 V I I', 'bVI bVII I I bVI bVII I V'],
      harmony: 'stab', bass: 'bounce', extra: 'arp16', drums: { k: 'x...x...x...x...', s: '....x.......x...', o: '..x...x...x...x.' }, fill: { s: '....x.......x.xx' }, drums2: { p: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' } },
    sad: { ja: '悲しい場面', en: 'Sad scene', style: 'lofi', bpm: [66, 80], keys: ['A', 'D', 'E', 'G'], mode: 'minor', mel: 'yonanukiMinor', feel: 'calm', feelB: 'calm',
      A: ['Im Im/bVII bVIM7 V7 Im Im/bVII IVm V7', 'Im Vm bVIM7 bIII IVm Im IIm7b5 V7'], B: ['bVIM7 bVII Vm7 Im IVm7 bVII bIIIM7 V7', 'IVm7 bVII bIIIM7 bVIM7 IVm7 V7 Im Im'],
      harmony: 'arp8', bass: 'root2', extra: { pattern: 'pad', base: 69, vel: 0.5 }, drums: { k: 'x...............', h: '....o.......o...' } },
    shop: { ja: 'お店', en: 'Shop', style: '8bit', bpm: [112, 124], keys: ['G', 'F', 'C', 'Bb'], mode: 'major', feel: 'medium', feelB: 'calm', swing: 0.18,
      A: ['I6 VI7 IIm7 V7 I6 VI7 IIm7 V7', 'I6 I6 IIm7 V7 IIIm7 VI7 IIm7 V7'], B: ['IV #IVdim7 I/V VI7 IIm7 V7 I6 V7', 'IV IVm I6 VI7 IIm7 V7 I6 V7'],
      harmony: 'stab', bass: 'rootfifth', extra: 'arp8', drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x...x.x.x...x.x.' }, drums2: { p: '....x.......x...', r: '..x...x...x.x...' } },
    title: { ja: 'タイトル', en: 'Title', style: '16bit', bpm: [86, 100], keys: ['D', 'C', 'Eb', 'G'], mode: 'major', feel: 'calm', feelB: 'medium', leap: 0.25,
      A: ['I V/VII VIm7 IIIm7 IV I/III IIm7 V7sus4', 'I IIIm7 IV V VIm7 IV IIm7 V'], B: ['IV V IIIm7 VIm7 IV V bVII I', 'IV V VIm VIm IV V bVI bVII'],
      harmony: 'arp8', bass: 'root2', extra: 'arp16', drums: ROCK, fill: { s: '....x.......x.xx' }, drums2: { o: '..x...x...x...x.' } },
    deadline: { ja: '締め切り前', en: 'Deadline', style: '8bit', bpm: [166, 184], keys: ['E', 'A', 'D', 'B'], mode: 'minor', feel: 'nag', feelB: 'busy',
      A: ['Im Im bVI bVII Im Im bVI V7', 'Im bVII bVI V7 Im bVII bVI V7'], B: ['IVm V7 Im I7 IVm V7 bVI V7', 'IVm IVm Im Im bVI bVII V7 V7'],
      harmony: 'pulse8', bass: 'octave8', extra: 'arpUp16', drums: { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', r: 'x...x...x...x...' }, fill: { s: '....x...x.x.xxxx' }, drums2: { o: '..x...x...x...x.', t: '..........x.x.xx' } },
    festival: { ja: '祭り', en: 'Festival', style: 'wa', bpm: [116, 132], keys: ['D', 'E', 'A', 'G'], mode: 'minyo', feel: 'busy', feelB: 'medium',
      A: ['Im Im bVII Im bIII bVII Im Im', 'Im bVII Im Im bIII bVII Im Im'], B: ['bIII bVII Im Im bIII bVII Im Im', 'bVII bVII Im Im bIII bVII Im Im'],
      harmony: 'koto', bass: 'rootfifth', extra: 'arp16', drums: { k: 'x...x...x...x...', s: '..xx..xx..xx..x.', o: 'x.......x.......', h: '..x.xx....x.xx..' }, fill: { k: 'x...x...x.x.x.xx' }, drums2: { t: 'x..x..x.x..x..x.', p: '............x...' } },
    night: { ja: '夜', en: 'Night', style: 'lofi', bpm: [66, 78], keys: ['C', 'F', 'Eb', 'G'], mode: 'major', feel: 'calm', feelB: 'calm',
      A: ['IVM7 III7 VIm7 I7 IVM7 III7 VIm7 VIm7', 'IM7 VIm7 IIm7 V7 IM7 VIm7 IVM7 V7'], B: ['IIm7 V7 IM7 VI7 IIm7 V7 IM7 I7', 'IVM7 V7 IIIm7 VIm7 IIm7 V7 IM7 IM7'],
      harmony: 'strum', bass: 'root2', extra: 'arpUp8', drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xo' }, drums2: { r: '..x.......x.....', o: '..............x.' } }
  };
  // 1 小節のリズムの型(ティック。48=4 分音符。負の数=休み)
  var CELLS = {
    sparse: [[24, 24, -48, 24, 24, -48], [24, 24, -48, 48, 48], [48, -48, 24, 24, -48], [72, 24, -96]],
    calm: [[72, 24, 96], [96, 48, 48], [48, 48, 96], [72, 24, 48, 48], [48, 48, 72, 24]],
    medium: [[24, 24, 48, 24, 24, 48], [72, 24, 48, 24, 24], [48, 24, 24, 48, 48], [24, 24, 48, 48, 48], [72, 24, 24, 24, 48]],
    busy: [[24, 24, 12, 12, 24, 24, 24, 24, 24], [24, 24, 24, 24, 24, 24, 48], [48, 24, 24, 24, 24, 48], [24, 24, 24, 24, 48, 48], [24, 12, 12, 24, 24, 48, 48]],
    nag: [[24, 24, -24, 24, 24, 24, 48], [24, 24, -24, 24, 48, 48], [24, 24, -24, 24, 24, 24, 24, 24]],
    cadence: [[72, 24, 48, -48], [96, 48, -48], [144, -48], [48, 48, 48, -48]]
  };
  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var DEG = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };
  function roman(tok, keyPc, flat) {   // 'bVIM7' 'V/VII' → 和音の名前
    function one(t) { var m = /^([b#]?)(VII|VI|IV|V|III|II|I)(.*)$/.exec(t); if (!m) throw new Error('GMC.sketch: bad roman "' + t + '"'); var pc = (keyPc + DEG[m[2]] + (m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0) + 12) % 12; return [(flat || m[1] === 'b') && m[1] !== '#' ? FLAT[pc] : SHARP[pc], m[3]]; }
    var p = tok.split('/'), a = one(p[0]); return a[0] + a[1] + (p[1] ? '/' + one(p[1])[0] : '');
  }
  function sketch(o) {
    o = o || {}; var sc = SCENES[o.scene]; if (!sc) throw new Error('GMC.sketch: unknown scene "' + o.scene + '" (use ' + Object.keys(SCENES).join(', ') + ')');
    var seed = o.seed === undefined ? 1 : o.seed, rnd = GMC.rng(seed * 2654435761 + o.scene.length * 97 + o.scene.charCodeAt(0));
    function pick(a) { return a[Math.floor(rnd() * a.length)]; }
    var key = o.key || pick(sc.keys), keyPc = GMC.notePc(key[0], key[1]), minorish = sc.mode !== 'major', flat = /b/.test(key) || key === 'F' || (minorish && 'DGCF'.indexOf(key[0]) >= 0 && key.length === 1);
    var bpm = o.bpm || Math.round(sc.bpm[0] + rnd() * (sc.bpm[1] - sc.bpm[0])), scale = GMC.SCALES[sc.mel || sc.mode], bt = 192;
    var tonic = 72 + keyPc - (keyPc > 6 ? 12 : 0), loLim = tonic - (sc.low ? 12 : 5), hiLim = tonic + 17;
    var ladder = []; for (var m = loLim - 12; m <= hiLim + 12; m++) if (scale.indexOf(((m - keyPc) % 12 + 12) % 12) >= 0) ladder.push(m);
    function near(arr, x) { var b = arr[0]; arr.forEach(function (v) { if (Math.abs(v - x) < Math.abs(b - x)) b = v; }); return b; }
    function chordTones(ch, lo, hi) { var a = []; for (var m = lo; m <= hi; m++) if (ch.pcs.indexOf(m % 12) >= 0) a.push(m); return a; }
    function chordsOf(line) { return line.split(/\s+/).map(function (t) { return roman(t, keyPc, flat); }); }
    var peak = -1, state = { last: tonic + (sc.low ? -5 : 4) };
    function makeSection(prog, feel, isB) {
      var names = chordsOf(prog), parsed = GMC.parseChords(names.join(' | '), bt).chords, cellA = pick(CELLS[feel]), cellB = pick(CELLS[feel].filter(function (c) { return c !== cellA; })), steps = [], k;
      for (k = 0; k < 12; k++) { var r = rnd(); steps.push(r < (sc.leap || 0.15) ? (rnd() < 0.5 ? 3 : -3) : r < 0.55 ? 1 : r < 0.9 ? -1 : (rnd() < 0.5 ? 2 : -2)); }
      if (steps.slice(0, 4).every(function (s) { return s < 0; })) steps[1] = 2;
      var form = isB ? ['c', 'c', 'd', 'cad', 'c', 'up', 'peak', 'end'] : ['a', 'a', 'b', 'cad', 'a', 'up', 'b', 'end'], bars = [], startBase = state.last;
      form.forEach(function (kind, bi) {
        var ch = parsed[bi], cell = kind === 'cad' || kind === 'end' ? pick(CELLS.cadence) : (kind === 'b' || kind === 'd' || kind === 'peak') ? cellB : cellA, notes = [], t = 0;
        var target = kind === 'up' ? startBase + 4 : kind === 'peak' ? Math.min(hiLim, Math.max(peak, startBase) + 3) : kind === 'a' || kind === 'c' ? startBase + (bi === 1 ? (rnd() < 0.5 ? -2 : 2) : 0) : state.last;
        target = Math.max(loLim + 2, Math.min(hiLim - 3, target));
        var cur = near(chordTones(ch, loLim, hiLim), target), li = ladder.indexOf(near(ladder, cur)), si = 0;
        cell.forEach(function (d, ni) {
          if (d < 0) { t += -d; return; }
          var mm;
          if (ni === 0) mm = cur;
          else { li += (kind === 'b' || kind === 'd') ? -steps[(si++) % 12] : steps[(si++) % 12]; li = Math.max(0, Math.min(ladder.length - 1, li)); mm = ladder[li]; if (mm > hiLim - 2) { li -= 2; mm = ladder[li]; } if (mm < loLim) { li += 2; mm = ladder[li]; } }
          var strong = t % 96 === 0, last = ni === cell.length - 1 || (cell[ni + 1] < 0 && ni === cell.length - 2);
          if ((strong || d >= 48 || ((kind === 'cad' || kind === 'end') && last)) && ch.pcs.indexOf(mm % 12) < 0) { mm = near(chordTones(ch, loLim, hiLim), mm); li = ladder.indexOf(near(ladder, mm)); }
          if (kind === 'peak' && ni === (cell.length > 2 ? 1 : 0)) { var cand = chordTones(ch, Math.max(peak + 1, tonic + 9), hiLim + 2); if (cand.length) { mm = cand[0]; li = ladder.indexOf(near(ladder, mm)); } }
          if (kind !== 'peak' && isB === false && mm >= tonic + 14) { mm = near(chordTones(ch, loLim, tonic + 12), mm - 5); li = ladder.indexOf(near(ladder, mm)); }
          if (notes.length && notes[notes.length - 1].m === mm && notes.length > 1 && notes[notes.length - 2].m === mm && feel !== 'nag') { li += steps[si % 12] > 0 ? 1 : -1; li = Math.max(0, Math.min(ladder.length - 1, li)); if (d < 48 && !strong) mm = ladder[li]; }
          notes.push({ t: t, d: d, m: mm }); if (mm > peak) peak = mm; t += d;
        });
        if (notes.length) state.last = notes[notes.length - 1].m;
        if (kind === 'a' && bi === 0) startBase = notes[0].m;
        bars.push({ cell: cell, notes: notes, ch: ch });
      });
      return { names: names, bars: bars };
    }
    var NAME = flat ? ['c', 'd-', 'd', 'e-', 'e', 'f', 'g-', 'g', 'a-', 'a', 'b-', 'b'] : ['c', 'c+', 'd', 'd+', 'e', 'f', 'f+', 'g', 'g+', 'a', 'a+', 'b'], LEN = { 192: '1', 144: '2.', 96: '2', 72: '4.', 48: '4', 36: '8.', 24: '8', 12: '16' };
    function mmlOf(bars) {
      return bars.map(function (b) {
        var out = [], oct = null, ni = 0;
        b.cell.forEach(function (d) {
          if (d < 0) { out.push('r' + LEN[-d]); return; }
          var n = b.notes[ni++], o2 = Math.floor(n.m / 12) - 1;
          if (oct === null) { out.push('o' + o2); oct = o2; } else { while (oct < o2) { out.push('>'); oct++; } while (oct > o2) { out.push('<'); oct--; } }
          out.push(NAME[n.m % 12] + LEN[d]);
        });
        return out.join(' ');
      }).join(' | ');
    }
    function counterOf(bars) {   // 旋律が伸びる・休む後半で答え、ほかは 2 分音符で支える
      return bars.map(function (b) {
        var tones = chordTones(b.ch, 57, 69), late = b.notes.filter(function (n) { return n.t >= 96; }), quiet = !late.length || (late.length === 1 && late[0].d >= 72) || b.notes.some(function (n) { return n.t < 96 && n.t + n.d >= 192; });
        function ok(m, t0, t1) { return !b.notes.some(function (n) { return n.t < t1 && n.t + n.d > t0 && (Math.abs(n.m - m) % 12 === 1 || Math.abs(n.m - m) % 12 === 11); }); }
        function best(t0, t1, pref) { var c = tones.filter(function (m) { return ok(m, t0, t1); }); if (!c.length) return null; return near(c, pref); }
        var a = best(0, 96, 60 + (b.ch.root + b.ch.iv[1]) % 12), out = [];
        out.push(a === null ? 'r2' : 'o' + (Math.floor(a / 12) - 1) + ' ' + NAME[a % 12] + '2');
        if (quiet && tones.length >= 3) {
          var seq = [tones[0], tones[1], tones[2], tones[1]].filter(function (m, i) { return ok(m, 96 + i * 24, 120 + i * 24); });
          if (seq.length === 4) { out.push(seq.map(function (m, i) { return (i === 0 ? 'o' + (Math.floor(m / 12) - 1) + ' ' : '') + (i > 0 && Math.floor(m / 12) !== Math.floor(seq[i - 1] / 12) ? (m > seq[i - 1] ? '> ' : '< ') : '') + NAME[m % 12] + '8'; }).join(' ')); return out.join(' '); }
        }
        var c2 = best(96, 192, a === null ? 64 : a + 3);
        out.push(c2 === null ? 'r2' : 'o' + (Math.floor(c2 / 12) - 1) + ' ' + NAME[c2 % 12] + '2');
        return out.join(' ');
      }).join(' | ');
    }
    var A = makeSection(pick(sc.A), sc.feel, false), B = makeSection(pick(sc.B), sc.feelB, true);
    var song = {
      id: o.id || o.scene + '-' + seed, scene: o.scene, title: o.title || { ja: sc.ja + 'の下書き ' + seed, en: sc.en + ' sketch ' + seed }, style: o.style || sc.style,
      bpm: bpm, key: key, mode: sc.mode, loop: ['A', 'B'],
      memo: { ja: 'GMC.sketch が作った下書き(種 ' + seed + ')。動機と山場を見直してから使う', en: 'Draft made by GMC.sketch (seed ' + seed + '). Revise the motif and the climax before use' },
      defaults: { harmony: sc.harmony, bass: sc.bass, extra: sc.extra, drums: sc.drums },
      sections: {
        A: { chords: A.names.join(' | '), lead: mmlOf(A.bars), counter: counterOf(A.bars) },
        B: { chords: B.names.join(' | '), lead: mmlOf(B.bars), counter: counterOf(B.bars) }
      }
    };
    if (sc.swing) song.swing = sc.swing; if (sc.fill) song.defaults.fill = sc.fill; if (sc.drums2) song.defaults.drums2 = sc.drums2;
    return song;
  }
  function songToSource(song) {
    var j = JSON.stringify(song, null, 2);
    return '(function (g) {\n  (g.GMC_SONGS = g.GMC_SONGS || []).push(' + j.replace(/\n/g, '\n  ') + ');\n})(typeof window !== \'undefined\' ? window : globalThis);\n';
  }
  GMC.SCENES = SCENES; GMC.CELLS = CELLS; GMC.roman = roman; GMC.sketch = sketch; GMC.songToSource = songToSource;
})(typeof window !== 'undefined' ? window : globalThis);
