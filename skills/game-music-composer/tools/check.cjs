#!/usr/bin/env node
/* game-music-composer: 点検 / checker (Node だけで動く。依存なし)
 *   node tools/check.cjs                         見本の 12 曲を点検
 *   node tools/check.cjs my-songs.js             自分の曲のファイル(GMC_SONGS.push({...}) の形)を点検
 *   node tools/check.cjs my-songs.js --style all  4 つの音の作りすべてで音を点検(既定は曲の style)
 *   node tools/check.cjs --wav out/town.wav       書き出した WAV を点検(ループ位置は smpl チャンクから読む)
 *   --only town,battle   --lufs -16   --avoid avoid.txt(似てはいけない旋律を 1 行 1 つの譜面の文字で)   --json   --no-audio
 *   --fast(ループの一致の点検を省く)   --bpm 120 --beats 4(--wav のとき:ループの長さが小節ちょうどかも見る)
 * WAV だけの点検で分かるのは、音割れ・大きさ・継ぎ目の段差(プツッという音)・長さ。響きが継ぎ目で切れていないかは、曲のデータからの点検(ループの一致)でだけ分かる。
 * 終了コード:NG が 1 つでもあれば 1。 Exit code 1 when any row is NG.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const REF = path.join(__dirname, '..', 'reference');
function loadLib(extra) {
  vm.runInThisContext(fs.readFileSync(path.join(REF, 'gmc.js'), 'utf8'), { filename: 'gmc.js' });
  globalThis.GMC_SONGS = [];
  (extra && extra.length ? extra : [path.join(REF, 'songs.js')]).forEach(f => vm.runInThisContext(fs.readFileSync(f, 'utf8'), { filename: f }));
  return { GMC: globalThis.GMC, SONGS: globalThis.GMC_SONGS };
}

// ---------------------------------------------------------------- 譜面の点検 / score checks
function melodySig(notes) {   // 音程と長さの比の列(移調しても同じになる)
  const out = [];
  for (let i = 1; i < notes.length; i++) out.push((notes[i].m - notes[i - 1].m) + ':' + Math.round(notes[i].d / notes[i - 1].d * 4) / 4);
  return out;
}
function longestCommonRun(a, b) {
  let best = 0, prev = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j++) if (a[i - 1] === b[j - 1]) { cur[j] = prev[j - 1] + 1; if (cur[j] > best) best = cur[j]; }
    prev = cur;
  }
  return best;
}
function scoreCheck(song, GMC) {
  const C = GMC.compile(song), r = { id: song.id, errors: C.errors, flags: [], ng: false };
  if (C.errors.length) { r.ng = true; r.flags.push('譜面の誤り score error'); return r; }
  const scale = GMC.SCALES[song.mode] || GMC.SCALES.major, keyPc = GMC.notePc(song.key ? song.key[0] : 'C', song.key ? song.key[1] : '');
  const inScale = pc => scale.indexOf(((pc - keyPc) % 12 + 12) % 12) >= 0;
  const chordAt = t => { let c = C.chords[0]; for (const x of C.chords) { if (x.t <= t + 1e-6) c = x; else break; } return c; };
  const bt = C.barTicks, strongStep = C.meter[0] % 2 === 0 ? bt / 2 : bt, lead = C.tracks.lead, bars = C.totalTicks / bt;
  r.bars = bars; r.notes = lead.length;
  if (!lead.length) { r.flags.push('旋律なし no lead'); r.ng = true; return r; }
  let strong = 0, strongChord = 0, out = 0; const harsh = [];
  for (const n of lead) {
    const pc = n.m % 12, segs = [[chordAt(n.t), n.d]], nx = C.chords.find(c => c.t > n.t + 1e-6 && c.t < n.t + n.d - 1e-6);
    if (nx) { segs[0][1] = nx.t - n.t; segs.push([nx, n.t + n.d - nx.t]); }
    const ch = segs[0][0], isChord = ch.pcs.indexOf(pc) >= 0;
    if (Math.abs(n.t / strongStep - Math.round(n.t / strongStep)) < 1e-6 && n.d >= 24) { strong++; if (isChord) strongChord++; }
    for (const [c, d] of segs) {
      const inC = c.pcs.indexOf(pc) >= 0;
      if (!inC && d >= 48 && c.pcs.indexOf((pc + 11) % 12) >= 0) harsh.push('bar ' + (Math.floor(n.t / bt) + 1) + ' (' + c.name + ')');
      if (!inC && !inScale(pc) && d >= 24) out++;
    }
  }
  r.strongChord = strong ? strongChord / strong : 1; r.harsh = harsh; r.outOfScale = out;
  // 旋律と、対旋律・低音のぶつかり(短 2 度・短 9 度が、対旋律とは 8 分音符以上、低音とは 4 分音符以上重なる)
  const clash = [];
  for (const role of ['counter', 'bass']) for (const b of C.tracks[role]) {
    if (Array.isArray(b.m)) continue;
    for (const n of lead) {
      const ov = Math.min(n.t + n.d, b.t + b.d) - Math.max(n.t, b.t); if (ov < (role === 'bass' ? 48 : 24)) continue;
      const hi = Math.max(n.m, b.m), lo = Math.min(n.m, b.m); if ((hi - lo) % 12 === 1) clash.push(role + ' bar ' + (Math.floor(Math.max(n.t, b.t) / bt) + 1));
    }
  }
  r.clash = clash;
  // 単調さ
  const ms = lead.map(n => n.m), lo = Math.min(...ms), hi = Math.max(...ms);
  r.range = hi - lo; r.distinct = new Set(ms).size; r.rhythmKinds = new Set(lead.map(n => n.d)).size;
  let run = 1, maxRun = 1, leaps = 0, steps = 0;
  for (let i = 1; i < ms.length; i++) { if (ms[i] === ms[i - 1]) { run++; maxRun = Math.max(maxRun, run); } else run = 1; const iv = Math.abs(ms[i] - ms[i - 1]); if (iv > 7) leaps++; if (iv <= 2) steps++; }
  r.sameRun = maxRun; r.leap = leaps / Math.max(1, ms.length - 1); r.step = steps / Math.max(1, ms.length - 1);
  const full = new Set(), rh = new Set(); let used = 0;
  for (let b = 0; b < bars; b++) {
    const ns = lead.filter(n => n.t >= b * bt - 1e-6 && n.t < (b + 1) * bt - 1e-6); if (!ns.length) continue; used++;
    rh.add(ns.map(n => (n.t - b * bt) + '/' + n.d).join(' ')); full.add(ns.map(n => (n.t - b * bt) + '/' + n.d + '/' + (n.m - ns[0].m)).join(' '));
  }
  r.barRepeat = used ? 1 - full.size / used : 0; r.rhythmRepeat = used ? 1 - rh.size / used : 0;
  const peaks = lead.filter(n => n.m === hi); r.peakCount = peaks.length; r.peakPos = peaks[0].t / C.totalTicks; r.peakShare = peaks.length / lead.length;
  const rest = 1 - lead.reduce((s, n) => s + n.d, 0) / C.totalTicks; r.rest = rest;
  r.sig = melodySig(lead);
  if (harsh.length) r.flags.push('和音とぶつかる長い音 ' + harsh.length + ' clash: ' + harsh.slice(0, 4).join(', '));
  if (harsh.length > Math.max(2, bars / 8)) r.ng = true;
  if (clash.length) { r.flags.push('声部どうしの短 2 度 ' + clash.length + ' minor 2nd: ' + clash.slice(0, 3).join(', ')); if (clash.length > Math.max(2, bars / 8)) r.ng = true; }
  if (out) r.flags.push('音階にも和音にもない音 ' + out + ' out of scale');
  if (r.strongChord < 0.5) r.flags.push('強い拍が和音の音でない weak strong beats');
  if (r.barRepeat > 0.75 || r.distinct < 4 || r.sameRun >= 7 || r.rhythmKinds < 2) { r.flags.push('単調 monotonous'); r.ng = true; }
  else if (r.rhythmRepeat < 0.12 && bars >= 8) r.flags.push('くり返す動機が見えない no repeated motif');
  if (r.leap > 0.45) r.flags.push('跳躍が多すぎる too many leaps');
  if (r.range < 7) r.flags.push('音域が狭い narrow range'); if (r.range > 28) r.flags.push('音域が広すぎる wide range');
  if (r.peakShare > 0.12 || (r.peakCount === 1 && r.peakPos < 0.15)) r.flags.push('山場がはっきりしない no clear climax');
  if (rest < 0.02 && bars >= 8) r.flags.push('休みがない no rests');
  return r;
}
function similarity(rows, avoid, GMC) {
  const TH = 8;
  rows.forEach(a => {
    if (!a.sig) return; a.similar = 0; a.similarTo = '';
    rows.forEach(b => { if (a === b || !b.sig) return; const n = longestCommonRun(a.sig, b.sig); if (n > a.similar) { a.similar = n; a.similarTo = b.id; } });
    avoid.forEach((mml, i) => { const p = GMC.parseMML(mml, 0, 'avoid'), n = longestCommonRun(a.sig, melodySig(p.notes)); if (n > a.similar) { a.similar = n; a.similarTo = 'avoid#' + (i + 1); } });
    if (a.similar >= TH) { a.flags.push('旋律が似すぎ too similar to ' + a.similarTo + ' (' + (a.similar + 1) + ' notes)'); a.ng = true; }
  });
}

// ---------------------------------------------------------------- 音の点検 / audio checks
function pitchOf(x, from, len, sr, fExp) {   // 自己相関で音の高さを出す
  const maxLag = Math.min(len >> 1, Math.ceil(sr / (fExp / 2.6))), minLag = Math.max(2, Math.floor(sr / (fExp * 2.6)));
  const ac = new Float64Array(maxLag + 2); let e0 = 0;
  for (let i = 0; i < len - maxLag; i++) e0 += x[from + i] * x[from + i];
  if (e0 < 1e-7) return 0;
  for (let lag = minLag; lag <= maxLag + 1; lag++) { let s = 0; for (let i = 0; i < len - maxLag; i++) s += x[from + i] * x[from + i + lag]; ac[lag] = s / e0; }
  let mx = -1; for (let lag = minLag + 1; lag <= maxLag; lag++) if (ac[lag] > mx && ac[lag] >= ac[lag - 1] && ac[lag] >= ac[lag + 1]) mx = ac[lag];
  for (let lag = minLag + 1; lag <= maxLag; lag++) if (ac[lag] >= 0.9 * mx && ac[lag] >= ac[lag - 1] && ac[lag] >= ac[lag + 1]) {
    const a = ac[lag - 1], b = ac[lag], c = ac[lag + 1], d = (a - c) / (2 * (a - 2 * b + c) || 1); return sr / (lag + d);
  }
  return 0;
}
function pitchCheck(song, style, GMC, sr, role) {
  role = role || 'lead';
  const st = GMC.resolveStyle(style, song), rp = st.roles[role]; if (!rp) return null;
  const res = GMC.renderSong(song, { style, sampleRate: sr, solo: [role], fx: false, normalize: false }), x = GMC.mixStems(res).L;
  const C = GMC.compile(song), oct = ((rp.oct || 0) + ((song.octaves && song.octaves[role]) || 0)) * 12; let ok = 0, n = 0, sum = 0;
  for (const nt of C.tracks[role]) {
    if (Array.isArray(nt.m)) continue;
    const i0 = Math.round(res.tickToSample(nt.t)), i1 = Math.round(res.tickToSample(nt.t + nt.d * nt.g)), len = i1 - i0; if (len < 0.11 * sr) continue;
    const f = GMC.mtof(nt.m + oct), from = i0 + Math.round(len * 0.4), w = Math.min(Math.round(len * 0.5), 4096), got = pitchOf(x, from, w, sr, f);
    n++; if (!got) continue; const cents = 1200 * Math.log2(got / f); sum += Math.abs(cents); if (Math.abs(cents) < 35) ok++;
  }
  return { ratio: n ? ok / n : 1, n, meanCents: n ? sum / n : 0 };
}
function spectralCentroid(x, sr) {   // 明るさの目安(重心の周波数)。8192 点の FFT を 16 か所で平均
  const N = 8192, hop = Math.max(N, Math.floor((x.length - N) / 16)); let num = 0, den = 0;
  for (let s = 0; s + N <= x.length; s += hop) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
    for (let len = 2; len <= N; len <<= 1) { const ang = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(ang * k), sn = Math.sin(ang * k), a = i + k, b = a + len / 2, tr = re[b] * c - im[b] * sn, ti = re[b] * sn + im[b] * c; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
    for (let k = 1; k < N / 2; k++) { const p = re[k] * re[k] + im[k] * im[k]; num += p * k * sr / N; den += p; }
  }
  return den ? num / den : 0;
}
function audioRow(an, target, extra) {
  const flags = []; let ng = false;
  if (an.clipped > 0 || an.peakDb > -0.3) { flags.push('音割れ clipping'); ng = true; }
  if (Math.abs(an.lufs - target) > 1.5) flags.push('大きさが目標から外れている loudness off target');
  if (!an.seamOk) { flags.push('継ぎ目に段差 seam click'); ng = true; }
  if (Math.abs(an.dc) > 0.01) flags.push('直流のずれ DC offset');
  return Object.assign({ flags, ng }, an, extra || {});
}
function audioCheck(song, style, GMC, opt) {
  const sr = opt.sampleRate || 44100, res = GMC.renderSong(song, Object.assign({ style, sampleRate: sr, lufs: opt.target }, opt.renderOpt || {})), mix = GMC.mixStems(res);
  const an = GMC.analyze(mix.L, mix.R, sr, { loopStart: res.loopStart, loopEnd: res.loopEnd });
  an.lufs = GMC.lufs(mix.L.subarray(res.loopStart), mix.R.subarray(res.loopStart), sr);
  const row = audioRow(an, opt.target, { id: song.id, style, sec: res.length / sr, loopSec: res.loopSamples / sr, centroid: spectralCentroid(mix.L, sr) });
  const pc = pitchCheck(song, style, GMC, sr); row.pitch = pc;
  if (opt.fidelity !== false) { row.fid = loopFidelity(song, style, GMC, sr, opt.renderOpt); if (!row.fid.ok) { row.flags.push('ループの継ぎ目で響きが切れる loop tail mismatch'); row.ng = true; } }
  if (pc && pc.n && pc.ratio < 0.9) { row.flags.push('旋律の音程が譜面と合わない lead out of tune'); row.ng = true; }
  return row;
}
// ループの一致:くり返したときの音が「切らずに 2 周続けて計算した音」と同じか。響きの尻尾の扱いの誤りを見つける
function loopFidelity(song, style, GMC, sr, ropt) {
  const o = Object.assign({ style, sampleRate: sr, normalize: false }, ropt || {});
  let mx = 0, pk = 1e-9;
  if (song.intro && song.intro.length) {   // 前奏つき:ループの終わりの直前と、ループの頭の直前が同じ音なら、飛んでも続きになる
    const r = GMC.renderSong(song, o), m = GMC.mixStems(r), n = Math.min(8192, r.loopStart);
    for (let i = 1; i <= n; i++) { mx = Math.max(mx, Math.abs(m.L[r.loopStart - i] - m.L[r.loopEnd - i])); pk = Math.max(pk, Math.abs(m.L[r.loopEnd - i])); }
    for (let i = 0; i < r.length; i++) pk = Math.max(pk, Math.abs(m.L[i]));
  } else {
    const a = GMC.renderSong(song, o), A = GMC.mixStems(a), b = GMC.renderSong(Object.assign({}, song, { intro: song.loop || Object.keys(song.sections) }), Object.assign({}, o, { wrapTail: true })), B = GMC.mixStems(b);
    if (a.length !== b.loopEnd - b.loopStart) return { db: 0, ok: false };
    for (let i = 0; i < a.length; i++) { mx = Math.max(mx, Math.abs(A.L[i] - B.L[b.loopStart + i]), Math.abs(A.R[i] - B.R[b.loopStart + i])); pk = Math.max(pk, Math.abs(B.L[b.loopStart + i])); }
  }
  const db = 20 * Math.log10(Math.max(mx, 1e-9) / pk);
  return { db, ok: db < -40 };
}
function readWav(file) {
  const b = fs.readFileSync(file), v = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = 12, fmt = null, data = null, loop = null;
  while (p + 8 <= b.length) {
    const id = b.toString('latin1', p, p + 4), sz = v.getUint32(p + 4, true);
    if (id === 'fmt ') fmt = { tag: v.getUint16(p + 8, true), ch: v.getUint16(p + 10, true), sr: v.getUint32(p + 12, true), bits: v.getUint16(p + 22, true) };
    else if (id === 'data') data = { off: p + 8, len: Math.min(sz, b.length - p - 8) };
    else if (id === 'smpl' && v.getUint32(p + 36, true) > 0) loop = { start: v.getUint32(p + 52, true), end: v.getUint32(p + 56, true) + 1 };
    p += 8 + sz + (sz & 1);
  }
  if (!fmt || !data || fmt.tag !== 1 || fmt.bits !== 16) throw new Error('16bit PCM の WAV だけ読めます / only 16-bit PCM WAV: ' + file);
  const n = Math.floor(data.len / (2 * fmt.ch)), L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = v.getInt16(data.off + i * 2 * fmt.ch, true) / 32768; R[i] = fmt.ch > 1 ? v.getInt16(data.off + i * 2 * fmt.ch + 2, true) / 32768 : L[i]; }
  return { L, R, sr: fmt.sr, loop };
}

// ---------------------------------------------------------------- 表 / table
const wlen = s => { let n = 0; for (const c of String(s)) n += c.charCodeAt(0) > 0x2e7f ? 2 : 1; return n; };
const pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - wlen(s)));
function table(head, rows) {
  const w = head.map((h, i) => Math.max(wlen(h), ...rows.map(r => wlen(r[i]))));
  const line = r => r.map((c, i) => pad(c, w[i])).join('  ');
  console.log(line(head)); console.log(w.map(n => '-'.repeat(n)).join('  ')); rows.forEach(r => console.log(line(r)));
}
const pct = x => Math.round(x * 100) + '%';

function main() {
  const args = process.argv.slice(2), files = [], o = { style: null, only: null, target: -16, avoid: [], wav: [], json: false, audio: true };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--style') o.style = args[++i]; else if (a === '--only') o.only = args[++i].split(','); else if (a === '--lufs') o.target = +args[++i];
    else if (a === '--avoid') o.avoid = fs.readFileSync(args[++i], 'utf8').split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#');
    else if (a === '--wav') o.wav.push(args[++i]); else if (a === '--fast') o.fidelity = false; else if (a === '--bpm') o.bpm = +args[++i]; else if (a === '--beats') o.beats = +args[++i]; else if (a === '--json') o.json = true; else if (a === '--no-audio') o.audio = false;
    else if (a === '--help' || a === '-h') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); return; }
    else files.push(a);
  }
  const { GMC, SONGS } = loadLib(files);
  let ng = 0; const outJson = {};
  if (o.wav.length) {
    const rows = o.wav.map(f => {
      const w = readWav(f), an = GMC.analyze(w.L, w.R, w.sr, w.loop ? { loopStart: w.loop.start, loopEnd: w.loop.end } : {});
      const r = audioRow(an, o.target, { file: path.basename(f), sec: w.L.length / w.sr, loop: !!w.loop });
      if (o.bpm) { const len = ((w.loop ? w.loop.end - w.loop.start : w.L.length) / w.sr) * o.bpm / 60 / (o.beats || 4); r.bars = len; if (Math.abs(len - Math.round(len)) > 0.004) { r.flags.push('ループの長さが小節ちょうどでない loop is not a whole number of bars (' + len.toFixed(3) + ')'); r.ng = true; } }
      if (r.ng) ng++; return r;
    });
    outJson.wav = rows;
    if (!o.json) { console.log('\n■ WAV の点検 / WAV check(大きさの目標 target ' + o.target + ' LUFS)'); table(['ファイル file', '秒 sec', 'ピーク dBFS', '音割れ clipped', 'LUFS(近い値)', '継ぎ目の段差比 seam', '判定'], rows.map(r => [r.file, r.sec.toFixed(1), r.peakDb.toFixed(2), r.clipped, r.lufs.toFixed(1), r.seam.ratio.toFixed(2) + (r.loop ? '' : '(頭と尻)'), r.ng ? 'NG ' + r.flags.join(' / ') : (r.flags.length ? '注意 ' + r.flags.join(' / ') : 'OK')])); }
    if (!files.length) { if (o.json) console.log(JSON.stringify(outJson, null, 1)); process.exitCode = ng ? 1 : 0; return; }
  }
  const songs = SONGS.filter(s => !o.only || o.only.indexOf(s.id) >= 0);
  if (!songs.length) { console.error('曲がありません / no songs'); process.exitCode = 1; return; }
  const srows = songs.map(s => scoreCheck(s, GMC)); similarity(srows, o.avoid, GMC);
  srows.forEach(r => { if (r.ng) ng++; });
  outJson.score = srows.map(r => { const c = Object.assign({}, r); delete c.sig; return c; });
  if (!o.json) {
    console.log('\n■ 譜面の点検 / score check');
    table(['曲 song', '小節', '音数', '音域(半音)', '強拍が和音の音', '長いぶつかり', '声部の短2度', '音階外', '小節の再現', 'リズムの再現', '同音連続', '跳躍', '山(回数@位置)', '他と同じ並び', '判定'],
      srows.map(r => r.errors.length ? [r.id, '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', 'NG 譜面の誤り'] :
        [r.id, r.bars, r.notes, r.range, pct(r.strongChord), r.harsh.length, r.clash.length, r.outOfScale, pct(r.barRepeat), pct(r.rhythmRepeat), r.sameRun, pct(r.leap), r.peakCount + '@' + pct(r.peakPos), r.similar + 1, r.ng ? 'NG' : (r.flags.length ? '注意' : 'OK')]));
    srows.forEach(r => { r.errors.forEach(e => console.log('  ' + r.id + ': ' + e)); r.flags.forEach(f => console.log('  ' + r.id + ': ' + f)); });
  }
  if (o.audio) {
    const arows = [];
    songs.forEach((s, i) => {
      if (srows[i].errors.length) return;
      const styles = o.style === 'all' ? Object.keys(GMC.STYLES) : [o.style || s.style || '8bit'];
      styles.forEach(st => { const r = audioCheck(s, st, GMC, o); if (r.ng) ng++; arows.push(r); });
    });
    outJson.audio = arows;
    if (!o.json) {
      console.log('\n■ 音の点検 / audio check(大きさの目標 target ' + o.target + ' LUFS)');
      table(['曲 song', '音の作り style', 'ループ秒', 'ピーク dBFS', '音割れ', 'LUFS(近い値)', '継ぎ目の段差比', 'ループの一致 dB', '旋律の音程一致', '平均ずれ(セント)', '明るさ Hz', '判定'],
        arows.map(r => [r.id, r.style, r.loopSec.toFixed(1), r.peakDb.toFixed(2), r.clipped, r.lufs.toFixed(1), r.seam.ratio.toFixed(2), r.fid ? r.fid.db.toFixed(0) : '-', r.pitch ? pct(r.pitch.ratio) + ' (' + r.pitch.n + ')' : '-', r.pitch ? r.pitch.meanCents.toFixed(1) : '-', Math.round(r.centroid), r.ng ? 'NG ' + r.flags.join(' / ') : (r.flags.length ? '注意 ' + r.flags.join(' / ') : 'OK')]));
    }
  }
  if (o.json) console.log(JSON.stringify(outJson, null, 1));
  else console.log('\n' + (ng ? 'NG が ' + ng + ' 件あります / ' + ng + ' NG row(s)' : 'NG なし / no NG') + '。耳では聴いていません:最後は人が聴いて確かめてください / Not listened to: have a person listen before shipping.');
  process.exitCode = ng ? 1 : 0;   // process.exit は使わない(Node 25 で終了時に止まることがあった)
}
module.exports = { loadLib, scoreCheck, similarity, audioCheck, pitchCheck, loopFidelity, readWav, melodySig, longestCommonRun, spectralCentroid };
if (require.main === module) main();
