// rhythm-lane-chart — 曲の音声をブラウザだけで解析して、4 レーンの譜面(JSON)を作る部品。
// 外部ライブラリなし(FFT も自前)。three.js もいらない。<script src="chart.js"></script> で window.RhythmChart に入る(Node では require)。
//
//   const chart = await RhythmChart.fromArrayBuffer(arrayBuffer, { difficulty: 'normal' });   // mp3・wav など(decodeAudioData が読めるもの)
//   const chart = RhythmChart.fromAudioBuffer(audioBuffer, { difficulty: 'hard' });           // もう AudioBuffer があるとき(同期)
//   const an = RhythmChart.analyze(float32, sampleRate);  const chart = RhythmChart.makeChart(an, { difficulty: 'easy' });  // 解析は 1 回、難易度だけ変える
//
// 譜面: { format, version, lanes:4, difficulty, duration, bpm, offset, beats:[秒…], barStart, tempo:[{t,bpm}], sections:[{t0,t1,kind,energy}],
//         notes:[{t, lane, dur, kind, beat, power}], bands:{rate, low:[0..99…], mid:[…], high:[…]}, energy:{rate, v:[0..99…]} }
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RhythmChart = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERSION = 1;
  // ---- つまみ(既定値)----
  const DEFAULTS = {
    difficulty: 'normal',     // easy / normal / hard
    lanes: 4,
    minBpm: 70, maxBpm: 190,  // この範囲でテンポを探す(倍・半分の取り違えはこの範囲に寄せる)
    bpm: 0,                   // 分かっているなら入れる(0 なら自動)
    offsetMs: 0,              // 譜面ぜんたいを前後にずらす(正で遅く)
    holds: true,              // 長押しノーツを作る
    seed: 1,
  };
  const DIFF = {
    //        格子(1 拍を何等分)  1 秒あたりのノーツの上限  同時押し  同じレーンの連打の上限  長押しの最短(拍)
    easy:   { div: 1, rate: 1.9, chord: 1, jack: 2, holdMin: 1.5, climaxDiv: 2 },
    normal: { div: 2, rate: 3.6, chord: 2, jack: 2, holdMin: 1.5, climaxDiv: 2 },
    hard:   { div: 4, rate: 6.5, chord: 2, jack: 3, holdMin: 1.5, climaxDiv: 4 },
  };
  const SR = 22050, N = 1024, HOP = 256;
  const BANDS = { low: [30, 170], mid: [190, 2200], high: [4500, 10500] };

  // ---- 音を 1 本(モノラル・約 22kHz)にする ----
  function monoOf(audioBuffer) {
    const n = audioBuffer.length, ch = audioBuffer.numberOfChannels, x = new Float32Array(n);
    for (let c = 0; c < ch; c++) { const d = audioBuffer.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / ch; }
    return x;
  }
  function toRate(x, sr) {
    if (Math.abs(sr - SR) < 1) return { x, sr };
    const k = sr / SR;
    if (k > 1.5 && Math.abs(k - Math.round(k)) < 0.01) {   // 44.1k・88.2k:平均してから間引く
      const q = Math.round(k), n = Math.floor(x.length / q), y = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < q; j++) s += x[i * q + j]; y[i] = s / q; }
      return { x: y, sr: sr / q };
    }
    if (sr < SR * 1.2) return { x, sr };                    // 16k〜24k はそのまま(時刻は実際のレートで計算する)
    const n = Math.floor(x.length / k), y = new Float32Array(n), w = Math.max(1, Math.floor(k));  // 48k など:ならしてから線形に取り直す
    for (let i = 0; i < n; i++) { const p = i * k, i0 = Math.floor(p); let s = 0, c = 0; for (let j = 0; j < w && i0 + j < x.length; j++) { s += x[i0 + j]; c++; } y[i] = s / c; }
    return { x: y, sr: SR };
  }

  // ---- FFT(2 のべき。自前)----
  function makeFFT(n) {
    const rev = new Uint32Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
    for (let i = 0, bits = Math.log2(n); i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    return function (re, im) {
      for (let i = 0; i < n; i++) { const r = rev[i]; if (r > i) { let t = re[i]; re[i] = re[r]; re[r] = t; t = im[i]; im[i] = im[r]; im[r] = t; } }
      for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1, step = n / size;
        for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = i + j, b = a + half, tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    };
  }
  const median = a => { const b = Array.from(a).sort((p, q) => p - q); return b.length ? b[b.length >> 1] : 0; };
  const quant = (a, q) => { const b = Array.from(a).sort((p, r) => p - r); return b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : 0; };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function rngOf(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  // ---- 解析(少しずつ進められる形。進み具合を yield する)----
  function* analyzeGen(samples, sampleRate, opt) {
    opt = Object.assign({}, DEFAULTS, opt || {});
    const r = toRate(samples, sampleRate), x = r.x, sr = r.sr;
    const frames = Math.max(1, Math.floor((x.length - N) / HOP) + 1), fps = sr / HOP;
    const fft = makeFFT(N), win = new Float32Array(N), re = new Float32Array(N), im = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    const bin = hz => clamp(Math.round(hz * N / sr), 1, N / 2 - 1);
    const names = ['low', 'mid', 'high'], edge = names.map(k => [bin(BANDS[k][0]), bin(BANDS[k][1])]);
    const flux = names.map(() => new Float32Array(frames)), eng = names.map(() => new Float32Array(frames));
    const rms = new Float32Array(frames), pitch = new Float32Array(frames), pmag = new Float32Array(frames);
    const half = N / 2, prev = new Float32Array(half), mag = new Float32Array(half);
    const pb0 = bin(200), pb1 = bin(2100), PW = pb1 - pb0 + 3, spec = new Float32Array(frames * PW);
    // 1) 短い窓でスペクトルを取り、帯域ごとの「立ち上がり」(前のコマより大きくなった分)を足す
    for (let f = 0; f < frames; f++) {
      const o = f * HOP; let e = 0;
      for (let i = 0; i < N; i++) { const v = x[o + i] || 0; re[i] = v * win[i]; im[i] = 0; e += v * v; }
      rms[f] = Math.sqrt(e / N);
      fft(re, im);
      for (let k = 1; k < half; k++) mag[k] = Math.log(1 + 60 * Math.sqrt(re[k] * re[k] + im[k] * im[k]));
      for (let b = 0; b < 3; b++) {
        let s = 0, en = 0;
        for (let k = edge[b][0]; k <= edge[b][1]; k++) { const d = mag[k] - prev[k]; if (d > 0) s += d; en += mag[k]; }
        flux[b][f] = s / (edge[b][1] - edge[b][0] + 1); eng[b][f] = en / (edge[b][1] - edge[b][0] + 1);
      }
      // いちばん強い音の高さ(メロディの帯域)。レーンを振るのに使う
      let pk = pb0, pv = 0; for (let k = pb0; k <= pb1; k++) if (mag[k] > pv) { pv = mag[k]; pk = k; }
      const a = mag[pk - 1], c = mag[pk + 1], den = a - 2 * pv + c, sh = den ? 0.5 * (a - c) / den : 0;
      pitch[f] = (pk + clamp(sh, -0.5, 0.5)) * sr / N; pmag[f] = pv;
      for (let k = 0; k < PW; k++) spec[f * PW + k] = mag[pb0 - 1 + k];
      prev.set(mag);
      if (f % 400 === 399) yield { step: 'spectrum', progress: 0.8 * f / frames, frame: f, frames, time: f / fps };
    }
    flux.forEach(a => { a[0] = 0; });
    const timeOf = f => frameTime(f, sr);
    // 2) 立ち上がりの線をならす(まわりの平均を引く)
    const env = flux.map(a => {
      const o = new Float32Array(frames), w = Math.round(fps * 0.12); let s = 0;
      for (let i = 0; i < frames; i++) { s += a[i]; if (i >= 2 * w + 1) s -= a[i - 2 * w - 1]; const c = i - w; if (c >= 0) o[c] = Math.max(0, a[c] - s / Math.min(i + 1, 2 * w + 1)); }
      const q = quant(o, 0.98) || 1; for (let i = 0; i < frames; i++) o[i] = Math.min(3, o[i] / q);
      return o;
    });
    const total = new Float32Array(frames);
    for (let i = 0; i < frames; i++) total[i] = env[0][i] + env[1][i] + 0.6 * env[2][i];
    // ドラムらしさ:低い音(キック)+ 中と高が同時に立つ音(スネア)。拍の表と裏・小節の頭を決めるのに使う
    const drum = new Float32Array(frames);
    for (let i = 0; i < frames; i++) drum[i] = env[0][i] + Math.min(env[1][i], env[2][i]);
    yield { step: 'tempo', progress: 0.82 };
    // 3) テンポと拍の位相
    const tempo = segmentTempo(total, drum, fps, frames, opt);
    // 表と裏・小節の頭:8 分音符 8 個ぶんの候補のうち、「その前後で和音(スペクトルの形)がいちばん変わる」位置を小節の頭にする。
    // キックが裏に多い曲は、低い音だけで決めると半拍ずれる(試作 1 で起きた)
    for (const sg of tempo) {
      const per = 60 / sg.bpm, sc = new Float32Array(8), a = new Float32Array(PW), b2 = new Float32Array(PW);
      const t0 = frameTime(sg.f0, sr), t1 = frameTime(sg.f1 - 1, sr), fr = t => clamp(Math.round((t - ONSET_BIAS) * fps - N * 0.5 / HOP), 0, frames - 1);
      for (let j = 0; j < 8; j++) {
        let n = 0, sum = 0;
        for (let t = sg.phase + Math.ceil((t0 + per - sg.phase) / per) * per + j * per / 2; t < t1 - per; t += 4 * per) {
          a.fill(0); b2.fill(0); const fa0 = fr(t - per * 0.45), fa1 = fr(t - 0.03), fb0 = fr(t + 0.05), fb1 = fr(t + per * 0.45);
          for (let f = fa0; f < fa1; f++) for (let k = 0; k < PW; k++) a[k] += spec[f * PW + k] / Math.max(1, fa1 - fa0);
          for (let f = fb0; f < fb1; f++) for (let k = 0; k < PW; k++) b2[k] += spec[f * PW + k] / Math.max(1, fb1 - fb0);
          let d = 0, m = 0; for (let k = 0; k < PW; k++) { d += Math.abs(a[k] - b2[k]); m += a[k] + b2[k]; }
          sum += d / (m || 1); n++;
        }
        sc[j] = n ? sum / n : 0;
      }
      let bj = 0; for (let j = 1; j < 8; j++) if (sc[j] > sc[bj]) bj = j;
      let be = 0; for (let j = 2; j < 8; j += 2) if (sc[j] > sc[be]) be = j;
      if (bj % 2 === 1 && sc[bj] > 1.08 * sc[be]) { sg.phase += per / 2; sg.bar = (bj - 1) / 2; sg.flipped = true; } else sg.bar = be / 2;
      sg.barScore = Array.from(sc, v => +v.toFixed(4));
    }
    const grid = tempo.reduce((p, c) => (c.f1 - c.f0 > p.f1 - p.f0 ? c : p));   // いちばん長い区間のテンポを曲のテンポとして返す
    yield { step: 'beats', progress: 0.9, bpm: grid.bpm };
    // 4) 拍の時刻(区間ごとに、その区間のテンポと位相で並べる)
    const beats = [], beatSeg = [], beatInBar = [];
    tempo.forEach((sg, si) => {
      const per = 60 / sg.bpm, tEnd = si + 1 < tempo.length ? frameTime(tempo[si + 1].f0, sr) : x.length / sr, tStart = si === 0 ? 0 : frameTime(sg.f0, sr);
      const first = sg.phase + Math.ceil((frameTime(sg.f0, sr) + per - sg.phase) / per) * per;   // 小節の番号を数え始めた拍
      let k = Math.ceil((tStart - first) / per - 1e-6), t = first + k * per;
      for (; t < tEnd - per * 0.3; t += per, k++) { if (beats.length && t - beats[beats.length - 1] < per * 0.6) continue; beats.push(t); beatSeg.push(si); beatInBar.push((((k - sg.bar) % 4) + 4) % 4); }
    });
    // 5) 立ち上がりを拾う(帯域ごと)
    const onsets = [];
    for (let b = 0; b < 3; b++) {
      const e = env[b], w = Math.round(fps * 0.4), gap = Math.round(fps * 0.05);
      let last = -99;
      for (let i = 2; i < frames - 2; i++) {
        const v = e[i]; if (v < 0.12 || v < e[i - 1] || v < e[i + 1] || v < e[i - 2] || v <= e[i + 2]) continue;
        let m = 0, c = 0; for (let j = Math.max(0, i - w); j < Math.min(frames, i + w); j += 2) { m += e[j]; c++; }
        if (v < 1.6 * m / c + 0.08) continue;
        if (i - last < gap) continue; last = i;
        const a = e[i - 1], cc = e[i + 1], den = a - 2 * v + cc, sh = den ? clamp(0.5 * (a - cc) / den, -0.5, 0.5) : 0;
        onsets.push({ t: timeOf(i + sh), f: i, band: names[b], power: Math.min(1, v / 1.5) });
      }
    }
    onsets.sort((p, q) => p.t - q.t);
    // 音の高さ(立ち上がりの少しあと)と、のびている長さ
    for (const o of onsets) {
      if (o.band !== 'mid') continue;
      const f0 = Math.min(frames - 1, o.f + 3); o.pitch = pitch[f0];
      // のびの長さ:その高さの成分(となりの 1 本ずつを含む)が、頭の大きさの半分を保っているあいだ
      const kb = clamp(Math.round(o.pitch * N / sr) - (pb0 - 1), 1, PW - 2), at = q => Math.max(spec[q * PW + kb - 1], spec[q * PW + kb], spec[q * PW + kb + 1]);
      const lvl = at(f0); let f = f0 + 1, weak = 0;
      const lin = v => Math.exp(v) - 1, l0 = lin(lvl);   // 対数のままだと、ほかの楽器の小さい音でも「のびている」ことになった(試作 2)。元の大きさで半分を切ったら終わり
      let mn = l0;   // 同じ高さの音がもう一度鳴った(下がってからまた大きくなった)ら、そこまで
      while (f < frames) { const v = lin(at(f)); if (f > f0 + 3 && v > mn * 1.6 + 0.002) break; if (v < mn) mn = v; if (v > l0 * 0.5) weak = 0; else if (++weak > 2) break; f++; }
      f -= weak;
      o.sustain = (f - o.f) / fps;
    }
    yield { step: 'sections', progress: 0.95 };
    // 6) 盛り上がり(拍ごとの音量と音の数)
    const nb = beats.length, be = new Float32Array(nb), bd = new Float32Array(nb);
    for (let k = 0; k < nb; k++) {
      const t0 = beats[k], t1 = k + 1 < nb ? beats[k + 1] : t0 + 60 / grid.bpm;
      const f0 = clamp(Math.round(t0 * fps), 0, frames - 1), f1 = clamp(Math.round(t1 * fps), f0 + 1, frames);
      let s = 0; for (let f = f0; f < f1; f++) s += rms[f] * rms[f] + 0.0 * eng[2][f]; be[k] = Math.sqrt(s / (f1 - f0));
      let h = 0; for (let f = f0; f < f1; f++) h += eng[2][f]; bd[k] = h / (f1 - f0);
    }
    const smooth = (a, w) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(a.length - 1, i + w); j++) { s += a[j]; c++; } o[i] = s / c; } return o; };
    const norm = a => { const lo = quant(a, 0.05), hi = quant(a, 0.95) || 1; return Array.from(a, v => clamp((v - lo) / Math.max(1e-6, hi - lo), 0, 1)); };
    const e1 = norm(smooth(be, 4)), e2 = norm(smooth(bd, 4)), energy = e1.map((v, i) => 0.7 * v + 0.3 * e2[i]);
    const sections = [];
    { const hiCut = 0.5 * (median(energy) + quant(energy, 0.95)), kindOf = v => v >= Math.max(0.6, hiCut) ? 'climax' : v <= 0.3 ? 'calm' : 'normal'; let s = 0;
      const raw = energy.map(kindOf);
      // 短すぎる切れ目(4 拍未満)は前の区間にまとめる
      for (let i = 1; i <= nb; i++) if (i === nb || raw[i] !== raw[s]) { if (i - s < 4 && sections.length) sections[sections.length - 1].b1 = i; else sections.push({ b0: s, b1: i, kind: raw[s] }); s = i; }
      for (let i = sections.length - 1; i > 0; i--) if (sections[i].kind === sections[i - 1].kind) { sections[i - 1].b1 = sections[i].b1; sections.splice(i, 1); }
      for (const sc of sections) { let s2 = 0; for (let k = sc.b0; k < sc.b1; k++) s2 += energy[k]; sc.energy = +(s2 / (sc.b1 - sc.b0)).toFixed(3); sc.t0 = +beats[sc.b0].toFixed(3); sc.t1 = +(sc.b1 < nb ? beats[sc.b1] : x.length / sr).toFixed(3); }
      if (sections.length) sections[0].t0 = 0;
    }
    // 7) 小節の頭(上で決めた)。barStart は最初の「1 拍目」の拍の番号
    const barStart = Math.max(0, beatInBar.indexOf(0)), downbeats = beats.filter((t, k) => beatInBar[k] === 0);
    // 8) 光の輪・ステージ用の帯域の線(1 秒 30 個・0〜99)
    const rate = 30, nOut = Math.ceil(x.length / sr * rate), bandsOut = {};
    names.forEach((k, b) => { const hi = quant(eng[b], 0.97) || 1, lo = quant(eng[b], 0.1), o = new Array(nOut);
      for (let i = 0; i < nOut; i++) { const f = clamp(Math.round(i / rate * fps), 0, frames - 1); const v = clamp((eng[b][f] - lo) / Math.max(1e-6, hi - lo), 0, 1), p = Math.min(1, env[b][f] / 1.2); o[i] = Math.round(99 * clamp(0.45 * v + 0.75 * p, 0, 1)); }
      bandsOut[k] = o; });
    const energyOut = new Array(nOut); for (let i = 0; i < nOut; i++) { const t = i / rate; let k = 0; while (k + 1 < nb && beats[k + 1] <= t) k++; energyOut[i] = Math.round(99 * (energy[k] || 0)); }
    let debug; if (opt.debug) { const pkAt = (e, t) => { const f = clamp(Math.round((t - ONSET_BIAS) * fps - N * 0.5 / HOP), 1, frames - 2); return Math.max(e[f - 1], e[f], e[f + 1]); };
      const on = [0, 0, 0], off = [0, 0, 0]; for (let k = 0; k + 1 < nb; k++) for (let b = 0; b < 3; b++) { on[b] += pkAt(env[b], beats[k]); off[b] += pkAt(env[b], (beats[k] + beats[k + 1]) / 2); }
      debug = { bar: tempo.map(sg => ({ bar: sg.bar, flipped: !!sg.flipped, sc: sg.barScore })), on: on.map(v => +(v / nb).toFixed(2)), off: off.map(v => +(v / nb).toFixed(2)), windows: tempo.windows, e1: e1.map(v => +v.toFixed(2)).join(','), e2: e2.map(v => +v.toFixed(2)).join(',') }; }
    return { debug, version: VERSION, duration: x.length / sr, sampleRate: sr, fps, bpm: grid.bpm, offset: beats.length ? beats[0] : 0, beats, beatSeg, beatInBar, barStart, downbeats,
      tempo: tempo.map(sg => ({ t: sg.f0 === 0 ? 0 : +timeOf(sg.f0).toFixed(3), bpm: +sg.bpm.toFixed(2) })), tempoWindows: tempo.windows || [], sections, onsets, energyPerBeat: energy,
      bands: Object.assign({ rate }, bandsOut), energy: { rate, v: energyOut }, score: grid.score };
  }
  // 立ち上がりの時刻の補正(秒)。合成した曲の正解と比べて決めた値(窓の真ん中より少し前に音の頭がある)
  const ONSET_BIAS = 0.0075;
  function frameTime(f, sr) { return (f * HOP + N * 0.5) / sr + ONSET_BIAS; }

  // ある区間の立ち上がりの線を、1 拍の長さで折りたたんで重ね、いちばんそろうテンポと位相を探す
  function foldScore(total, low, fps, f0, f1, bpm, BINS) {
    const per = fps * 60 / bpm, acc = new Float32Array(BINS), accLow = new Float32Array(BINS);
    for (let f = f0; f < f1; f++) { const p = (f / per) % 1, b = Math.min(BINS - 1, Math.floor(p * BINS)); acc[b] += total[f]; accLow[b] += low[f]; }
    return { acc, accLow, per };
  }
  function fitGrid(total, low, fps, f0, f1, bpmLo, bpmHi) {
    const BINS = 48; let best = null;
    const step = Math.max(0.02, (bpmHi - bpmLo) / 400);
    for (let bpm = bpmLo; bpm <= bpmHi + 1e-9; bpm += step) {
      const r = foldScore(total, low, fps, f0, f1, bpm, BINS);
      // 拍・裏拍(半分)に集まっているほど高い点。3 つとなりまでをまとめて見る
      let sum = 0; for (let b = 0; b < BINS; b++) sum += r.acc[b];
      let top = 0, tb = 0;
      for (let b = 0; b < BINS; b++) { const v = r.acc[b] + 0.6 * (r.acc[(b + 1) % BINS] + r.acc[(b + BINS - 1) % BINS]) + 0.5 * (r.acc[(b + BINS / 2) % BINS]); if (v > top) { top = v; tb = b; } }
      const score = top / (sum || 1);
      if (!best || score > best.score) best = { bpm, score, tb, r };
      if (bpmHi === bpmLo) break;
    }
    // 位相:いちばん集まる位置。表と裏は、低い音(キック)の多いほうを表にする
    const r = best.r, B = 48; let tb = best.tb;
    const wsum = (a, b) => a[b] + a[(b + 1) % B] + a[(b + B - 1) % B];
    const alt = (tb + B / 2) % B;
    if (wsum(r.accLow, alt) > 1.15 * wsum(r.accLow, tb)) tb = alt;   // low にはドラムらしさの線を渡している
    // 位置を重心で細かくする
    let num = 0, den = 0; for (let d = -2; d <= 2; d++) { const v = r.acc[(tb + d + B) % B]; num += d * v; den += v; }
    const frac = (tb + 0.5 + (den ? num / den : 0)) / B;
    const phaseFrames = frac * r.per;                     // 0 コマ目から数えた、最初の拍の位置(コマ)
    const phase = frameTime(phaseFrames, fps * HOP);
    return { bpm: best.bpm, phase, score: best.score };
  }
  function findTempo(total, low, fps, f0, f1, minBpm, maxBpm) {
    // 自己相関で候補を出し、折りたたみで細かく決める
    const n = f1 - f0, lagLo = Math.floor(fps * 60 / maxBpm), lagHi = Math.ceil(fps * 60 / minBpm);
    let mean = 0; for (let f = f0; f < f1; f++) mean += total[f]; mean /= n || 1;
    const cands = [];
    const ac = new Float32Array(lagHi + 2);
    for (let lag = lagLo; lag <= lagHi; lag++) { let s = 0; for (let f = f0; f + lag < f1; f++) s += (total[f] - mean) * (total[f + lag] - mean); ac[lag] = s / (n - lag); }
    for (let lag = lagLo + 1; lag < lagHi; lag++) if (ac[lag] > ac[lag - 1] && ac[lag] >= ac[lag + 1]) {
      const bpm = fps * 60 / lag, prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 128) / 0.55, 2));
      cands.push({ bpm, v: ac[lag] * (0.5 + 0.5 * prior) });
    }
    cands.sort((a, b) => b.v - a.v);
    let best = null;
    for (const c of cands.slice(0, 4)) {
      const g = fitGrid(total, low, fps, f0, f1, c.bpm * 0.97, c.bpm * 1.03);
      const g2 = fitGrid(total, low, fps, f0, f1, g.bpm - 0.4, g.bpm + 0.4);
      g2.rank = g2.score * (0.5 + 0.5 * Math.exp(-0.5 * Math.pow(Math.log2(g2.bpm / 128) / 0.55, 2)));
      if (!best || g2.rank > best.rank) best = g2;
    }
    return best || { bpm: 120, phase: 0, score: 0 };
  }

  // テンポが途中で変わる曲:8 秒の窓を 2 秒ずつずらしてテンポを測り、ちがうテンポが続く所で区間を分ける
  function segmentTempo(total, drum, fps, frames, opt) {
    const g = opt.bpm > 0 ? fitGrid(total, drum, fps, 0, frames, opt.bpm, opt.bpm) : findTempo(total, drum, fps, 0, frames, opt.minBpm, opt.maxBpm);
    const one = [{ f0: 0, f1: frames, bpm: g.bpm, phase: g.phase, score: g.score }];
    const W = Math.round(fps * 8), H = Math.round(fps * 2);
    if (opt.bpm > 0 || opt.tempoChanges === false || frames < W * 2) return one;
    const same = (a, b) => { const r = a / b; return Math.abs(r - 1) < 0.02 || Math.abs(r - 2) < 0.04 || Math.abs(r - 0.5) < 0.01; };
    const wins = [];
    for (let f0 = 0; f0 + W <= frames; f0 += H) wins.push({ f0, f1: f0 + W, bpm: findTempo(total, drum, fps, f0, f0 + W, opt.minBpm, opt.maxBpm).bpm });
    let groups = [];
    for (const w of wins) { const l = groups[groups.length - 1]; if (l && same(w.bpm, l.bpm)) { l.f1 = w.f1; l.list.push(w.bpm); } else groups.push({ f0: w.f0, f1: w.f1, bpm: w.bpm, list: [w.bpm] }); }
    groups = groups.filter(q => q.list.length >= 2);          // 1 窓だけのものは、変わり目で 2 つのテンポが混ざった窓
    for (let i = groups.length - 1; i > 0; i--) if (same(groups[i].bpm, groups[i - 1].bpm)) { groups[i - 1].f1 = groups[i].f1; groups[i - 1].list = groups[i - 1].list.concat(groups[i].list); groups.splice(i, 1); }
    one.windows = wins.map(w => +w.bpm.toFixed(1));
    if (groups.length < 2) return one;
    // 区間ごとに、混ざっていない真ん中の部分でテンポと位相を決め直す
    groups.forEach((q, i) => {
      const a = q.f0 + (i === 0 ? 0 : W >> 1), b = q.f1 - (i === groups.length - 1 ? 0 : W >> 1), med = q.list.slice().sort((x, y) => x - y)[q.list.length >> 1];
      const r = fitGrid(total, drum, fps, a, Math.max(a + W >> 1, b), med * 0.985, med * 1.015), r2 = fitGrid(total, drum, fps, a, Math.max(a + W >> 1, b), r.bpm - 0.3, r.bpm + 0.3);
      q.bpm = r2.bpm; q.phase = r2.phase; q.score = r2.score;
    });
    // 変わり目:強い立ち上がりが、前のテンポの格子と後ろのテンポの格子のどちらに乗るかで、ずれの合計がいちばん小さい所
    const thr = quant(total, 0.8);
    for (let i = 0; i + 1 < groups.length; i++) {
      const A = groups[i], B = groups[i + 1], lo = Math.max(A.f0 + H, A.f1 - W - H), hi = Math.min(B.f1 - H, B.f0 + W + H), pk = [];
      const miss = (q, f) => { const per = 15 / q.bpm, d = (((frameTime(f, fps * HOP) - q.phase) / per) % 1 + 1) % 1; return Math.min(d, 1 - d) * per > 0.022 ? 1 : 0; };   // 16 分の格子に ±22ms で乗らなければ 1
      for (let f = lo + 1; f < hi - 1; f++) if (total[f] > thr && total[f] >= total[f - 1] && total[f] > total[f + 1]) pk.push(f);
      let best = (lo + hi) >> 1, bv = 1e9, sa = 0, sb = 0; for (const f of pk) sb += miss(B, f);
      for (let k = 0; k <= pk.length; k++) { if (sa + sb < bv) { bv = sa + sb; best = k < pk.length ? pk[k] - 2 : hi; } if (k < pk.length) { sa += miss(A, pk[k]); sb -= miss(B, pk[k]); } }
      A.f1 = best; B.f0 = best;
    }
    groups[0].f0 = 0; groups[groups.length - 1].f1 = frames;
    const out = groups.map(q => ({ f0: q.f0, f1: q.f1, bpm: q.bpm, phase: q.phase, score: q.score })); out.windows = one.windows;
    return out;
  }

  // ---- 譜面を作る ----
  function makeChart(an, opt) {
    opt = Object.assign({}, DEFAULTS, opt || {});
    const D = DIFF[opt.difficulty] || DIFF.normal, L = opt.lanes, rnd = rngOf(opt.seed), beats = an.beats, nb = beats.length;
    if (nb < 2) return wrap(an, opt, []);
    const kindAt = t => { for (const s of an.sections) if (t >= s.t0 && t < s.t1) return s.kind; return 'normal'; };
    // 拍の格子(盛り上がりの区間は、やさしい難易度でも格子を細かくする)
    const slots = [];
    for (let k = 0; k < nb; k++) {
      const t0 = beats[k], t1 = k + 1 < nb ? beats[k + 1] : t0 + (t0 - beats[k - 1]);
      const div = kindAt(t0) === 'climax' ? Math.max(D.div, D.climaxDiv) : D.div;
      for (let j = 0; j < div; j++) slots.push({ t: t0 + (t1 - t0) * j / div, beat: k + j / div, step: (t1 - t0) / div, low: 0, mid: 0, high: 0, o: null });
    }
    // 立ち上がりを、いちばん近い格子に吸着させる
    let si = 0;
    for (const o of an.onsets) {
      while (si + 1 < slots.length && Math.abs(slots[si + 1].t - o.t) <= Math.abs(slots[si].t - o.t)) si++;
      const s = slots[si], tol = Math.min(0.07, s.step * 0.5);
      if (Math.abs(s.t - o.t) > tol) continue;
      if (o.power > s[o.band]) { s[o.band] = o.power; if (o.band === 'mid') s.o = o; }
    }
    // 格子ごとの強さ(メロディ>キック>ハイハット)。数が多すぎたら弱いものから落とす
    for (const s of slots) s.w = Math.max(s.mid * 1.0, s.low * 0.8, s.high * 0.45) + (Number.isInteger(s.beat) ? 0.08 : 0);
    const maxN = Math.floor(an.duration * D.rate);
    let keep = maxN, notes = [];
    for (let pass = 0; pass < 6; pass++) {
      const ws = slots.map(q => q.w0 === undefined ? (q.w0 = q.w) : q.w0).filter(v => v > 0.1).sort((p, q) => q - p), cut = ws.length > keep ? ws[keep] : 0.1;
      for (const q of slots) q.w = q.w0 > cut ? q.w0 : 0;
      notes = assign();
      if (notes.length <= maxN) break;
      keep = Math.floor(keep * maxN / notes.length * 0.98);
    }
    notes.sort((a, b) => a.t - b.t || a.lane - b.lane);
    return wrap(an, opt, notes);
    function assign() {
    // レーンを振る:メロディは音の高さの動き(上がれば右・下がれば左)、キックは外側、ハイハットは内側
    const notes = [], rnd = rngOf(opt.seed); let lane = Math.floor(L / 2), lastPitch = 0, flip = 0, hflip = 0;
    const busyUntil = new Array(L).fill(-1), lastT = new Array(L).fill(-9), run = new Array(L).fill(0);
    const free = (ln, t) => busyUntil[ln] < t - 0.02;
    function place(want, t, s, kind, dur) {
      let ln = clamp(want, 0, L - 1);
      const fast = Math.max(0.21, s.step * 1.05);
      const ok = c => c >= 0 && c < L && free(c, t) && lastT[c] < t - 0.01 && !(t - lastT[c] <= fast && run[c] >= D.jack);
      if (!ok(ln)) { const order = [ln + 1, ln - 1, ln + 2, ln - 2, ln + 3, ln - 3]; if (rnd() < 0.5) order.reverse(); ln = order.find(ok); if (ln === undefined) return -1; }
      run[ln] = t - lastT[ln] <= fast ? run[ln] + 1 : 1; lastT[ln] = t; if (dur > 0) busyUntil[ln] = t + dur;
      notes.push({ t: +(t + opt.offsetMs / 1000).toFixed(4), lane: ln, dur: +dur.toFixed(4), kind, beat: +s.beat.toFixed(3), power: +Math.max(s.low, s.mid, s.high).toFixed(2) });
      return ln;
    }
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]; if (!s.w) continue;
      const t = s.t, active = busyUntil.filter(b => b >= t - 0.02).length;
      let room = D.chord - active; if (room <= 0) continue;
      const melodic = s.mid >= 0.2 && s.mid >= s.low * 0.6;
      if (melodic) {
        const p = s.o && s.o.pitch || 0;
        if (lastPitch && p) { const st = 12 * Math.log2(p / lastPitch); if (st > 0.7) lane += st > 6 ? 2 : 1; else if (st < -0.7) lane -= st < -6 ? 2 : 1; }
        if (lane < 0) lane = 1; if (lane > L - 1) lane = L - 2;       // 端で折り返す
        if (p) lastPitch = p;
        // 長押し:音がのびていて、次の立ち上がりまで間がある
        let dur = 0;
        if (opt.holds && s.o && s.o.sustain) {
          const beatLen = s.step * (D.div === 1 && kindAt(t) === 'climax' ? D.climaxDiv : (kindAt(t) === 'climax' ? Math.max(D.div, D.climaxDiv) : D.div));
          const sus = s.o.sustain;
          if (sus >= D.holdMin * beatLen * 0.85) { dur = Math.max(D.holdMin * beatLen, Math.round((sus - 0.03) / s.step) * s.step); dur = Math.min(dur, 4 * beatLen); }
        }
        const got = place(lane, t, s, 'mid', dur); if (got >= 0) { lane = got; room--; }
      }
      if (room > 0 && s.low >= 0.3 && (!melodic || (D.chord > 1 && Number.isInteger(s.beat) && s.low > 0.55))) {
        flip ^= 1; place(flip ? 0 : L - 1, t, s, 'low', 0); room--;
      } else if (room > 0 && !melodic && s.high >= 0.25) {
        hflip ^= 1; place(hflip ? 1 : L - 2, t, s, 'high', 0);
      }
    }
    return notes;
    }
  }
  function wrap(an, opt, notes) {
    const r3 = v => +v.toFixed(3);
    return { format: 'rhythm-lane-chart', version: VERSION, lanes: opt.lanes, difficulty: opt.difficulty, title: opt.title || '', duration: r3(an.duration), bpm: +an.bpm.toFixed(2), offset: r3(an.offset + opt.offsetMs / 1000),
      beats: an.beats.map(t => r3(t + opt.offsetMs / 1000)), barStart: an.barStart, tempo: an.tempo, sections: an.sections.map(s => ({ t0: s.t0, t1: s.t1, kind: s.kind, energy: s.energy })),
      notes, bands: an.bands, energy: an.energy };
  }

  function analyze(samples, sampleRate, opt) { const g = analyzeGen(samples, sampleRate, opt); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
  function fromAudioBuffer(audioBuffer, opt) { const an = analyze(monoOf(audioBuffer), audioBuffer.sampleRate, opt); return makeChart(an, opt); }
  function decode(arrayBuffer) {
    const AC = (typeof OfflineAudioContext !== 'undefined' && OfflineAudioContext) || (typeof webkitOfflineAudioContext !== 'undefined' && webkitOfflineAudioContext);
    if (!AC) return Promise.reject(new Error('Web Audio (OfflineAudioContext) is not available in this environment (この環境には Web Audio がありません)'));
    const ctx = new AC(1, 2, 44100);
    return new Promise((res, rej) => { const p = ctx.decodeAudioData(arrayBuffer.slice(0), res, rej); if (p && p.catch) p.catch(rej); });
  }
  function fromArrayBuffer(arrayBuffer, opt) { return decode(arrayBuffer).then(ab => fromAudioBuffer(ab, opt)); }
  // 譜面の数を数える(確かめ用)
  function summary(chart) {
    const per = [0, 0, 0, 0]; let holds = 0, chords = 0; const n = chart.notes;
    for (let i = 0; i < n.length; i++) { per[n[i].lane]++; if (n[i].dur > 0) holds++; if (i && Math.abs(n[i].t - n[i - 1].t) < 0.005) chords++; }
    return { notes: n.length, holds, chords, perLane: per, perSec: +(n.length / Math.max(1, chart.duration)).toFixed(2), bpm: chart.bpm, sections: chart.sections.map(s => s.kind + ' ' + s.t0.toFixed(1) + '-' + s.t1.toFixed(1)) };
  }
  return { VERSION, DEFAULTS, DIFF, monoOf, analyze, analyzeGen, makeChart, fromAudioBuffer, fromArrayBuffer, decode, summary };
});
