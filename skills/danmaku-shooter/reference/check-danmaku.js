#!/usr/bin/env node
/* check-danmaku.js — finds bullet patterns nobody can dodge, and puts a number on the difficulty. Node only, no dependencies. MIT.
 * 避けられない弾幕を見つけ、難しさを数で出す検査。
 *
 *   node check-danmaku.js                                  見本の面を hard で / sample stage on hard
 *   node check-danmaku.js --stage ./my-stage.js --difficulty all --seeds 3
 *   node check-danmaku.js --pattern '{"type":"ring","n":40,"every":30,"speed":2}'   型 1 つだけ / one pattern
 *   node check-danmaku.js --phase 3,1 --difficulty extreme   1 つの段階だけ / section 3, phase 1 only (0-based)
 *   node check-danmaku.js --self-test                      検査そのものの検査 / test the checker itself
 *   node check-danmaku.js --full --replay out.json         面を通しで遊ばせ、入力を書き出す / play it all, save the replay
 *   --json   結果を JSON で / machine-readable
 *
 * 判定 / verdict
 *   OK          当たらずに最後まで動けた入力が実際に見つかった(=避けられる証拠がある)
 *   HARD        見つからなかったが、すき間が消えた瞬間もない(人の目で見る)
 *   IMPOSSIBLE  画面のどこから始めても動ける場所がなくなる瞬間があった(4px のマスの精度で)
 */
'use strict';
const path = require('path'), fs = require('fs');
const D = require('./danmaku-core.js'), Bot = require('./danmaku-bot.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };

function patternStage(p, time) {
  return { id: 'pattern', title: { ja: '', en: '' }, sections: [{ kind: 'boss', boss: { id: 'x', name: { ja: '', en: '' }, phases: [{ hp: 1e9, time: time || 20, fire: Array.isArray(p) ? p : [p] }] } }] };
}

/* 画面全体で「まだ居られる場所」を広げながら追う。空になったら、どう動いても避けられない */
function makeField(W, H) {
  const C = Bot.CELL, gw = Math.floor(W / C) + 1, gh = Math.floor(H / C) + 1, N = gw * gh;
  let cur = new Uint8Array(N), nxt = new Uint8Array(N); const block = new Uint8Array(N);
  // 1 step に 1 マス(4px)。斜めは 1 step おき。弾をまたいで飛び越えないよう毎 step 見る
  const PLUS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]], BOX = PLUS.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  const inside = (i, j) => i * C >= 10 && i * C <= W - 10 && j * C >= 20 && j * C <= H - 14;
  const fill = () => { for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) cur[j * gw + i] = inside(i, j) ? 1 : 0; };
  fill();
  return { fill, step(g) {
    block.fill(0); const B = g.bullets, OFF = g.tick % 2 ? PLUS : BOX;
    for (let i = 0; i < B.n; i++) if (B.age[i] >= D.GRACE) Bot.paint(block, 1, false, gw, gh, 0, 0, B.x[i] - B.vx[i], B.y[i] - B.vy[i], B.x[i], B.y[i], B.r[i] + D.PLAYER.hit);
    for (const L of g.lasers) if (L.t >= L.warn && L.t <= L.warn + L.live)
      Bot.paint(block, 1, false, gw, gh, 0, 0, L.x, L.y, L.x + D.math.cos(L.a) * L.len, L.y + D.math.sin(L.a) * L.len, L.w * 0.34 + D.PLAYER.hit);
    const o = g.boss; if (o && o.state === 'fight') Bot.paint(block, 1, false, gw, gh, 0, 0, o.x, o.y, o.x, o.y, o.r);   // ボスの体の中には居られない
    nxt.fill(0); let n = 0;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const k = j * gw + i; if (block[k] || !inside(i, j)) continue;
      for (let q = 0; q < OFF.length; q++) {
        const a = i + OFF[q][0], b = j + OFF[q][1];
        if (a >= 0 && b >= 0 && a < gw && b < gh && cur[b * gw + a]) { nxt[k] = 1; n++; break; }
      }
    }
    const t = cur; cur = nxt; nxt = t;
    return n;
  } };
}

function run(stage, difficulty, seed, practice, botOpt, withField) {
  const g = D.createGame({ stage, difficulty, seed, practice, immortalBoss: true, ghost: true });
  const bot = Bot.createBot(botOpt), field = withField ? makeField(g.W, g.H) : null;
  let hits = 0, lock = 0, first = null, deadEnd = null, sum = 0, cnt = 0, peak = 0; const opens = [];
  while (!g.over && g.tick < 60 * 240) {
    const i = bot.input(g); i.shoot = false; g.step(i);
    peak = Math.max(peak, g.bullets.n);
    if (lock) lock--;
    if (g.touched && !lock) { hits++; lock = 60; if (first == null) first = g.tick; }
    if (g.bullets.n || g.lasers.length) { sum += bot.stats.open; cnt++; if (g.tick % 4 === 0) opens.push(bot.stats.open); }
    if (field && field.step(g) === 0) { if (deadEnd == null) deadEnd = g.tick; field.fill(); }
  }
  opens.sort((a, b) => a - b);
  return { hits, first, deadEnd, open: cnt ? sum / cnt : 1, tight: opens.length ? opens[Math.floor(opens.length * 0.05)] : 1, peak, min: Math.max(1, cnt) / 3600, g };
}

/* 1 つの段階を調べる */
function checkOne(stage, difficulty, practice, seeds) {
  let witness = 0, deadEnd = null, open = 0, tight = 0, peak = 0, human = 0, mins = 0, replay = null, firstHit = null;
  for (let s = 1; s <= seeds; s++) {
    let ok = false;
    const tries = [{}, { margin: 0.4, homeY: 0.72 }, { chase: false, margin: 1.2 }, { homeX: 0.25, margin: 0.5 }, { homeX: 0.75, homeY: 0.6, layers: 14 }, { layers: 16, homeY: 0.9, margin: 0.4 }, { layers: 14, homeY: 0.78, chase: false, margin: 0.6 }];
    for (let t = 0; t < tries.length && !ok; t++) {
      const r = run(stage, difficulty, s * 101, practice, tries[t], t === 0);
      if (t === 0) { open += r.open; tight += r.tight; peak = Math.max(peak, r.peak); if (r.deadEnd != null && deadEnd == null) deadEnd = r.deadEnd; }
      if (r.hits === 0) { ok = true; if (!replay) replay = r.g.replay(); } else if (firstHit == null) firstHit = r.first;
    }
    if (ok) witness++;
    // 人らしい操縦者:出てから 0.4 秒は気づかず、0.27 秒先までしか読まず、0.17 秒ごとにしか考え直さない
    for (let k = 0; k < 4; k++) { const h = run(stage, difficulty, s * 101 + k, practice, { react: 26, layers: 4, margin: 0.8, lazy: 10, homeY: 0.78 + k * 0.04 }, false); human += h.hits; mins += h.min; }
  }
  open /= seeds; tight /= seeds; const hpm = human / mins;
  const verdict = deadEnd != null && witness < seeds ? 'IMPOSSIBLE' : witness === seeds ? 'OK' : 'HARD';
  // 難しさ 0〜100:動ける場所の少なさ(平均と、いちばん狭い 5%)と、人らしい操縦者が 1 分に当たる回数
  const score = Math.round(100 * (1 - Math.exp(-(1.1 * (1 - open) + 0.7 * (1 - tight) + 0.055 * hpm))));
  return { verdict, difficulty: score, survived: witness + '/' + seeds, open: +(open * 100).toFixed(1), tight: +(tight * 100).toFixed(1),
    hitsPerMin: +hpm.toFixed(1), peakBullets: peak, deadEndSec: deadEnd == null ? null : +(deadEnd / 60).toFixed(1), firstHitSec: firstHit == null ? null : +(firstHit / 60).toFixed(1), replay };
}
function checkStage(stage, difficulty, seeds, each) {
  const rows = [];
  const only = arg('phase') ? String(arg('phase')).split(',').map(Number) : null;   // --phase 面の番号,段階の番号(0 から)
  stage.sections.forEach((s, i) => {
    if (only && only[0] !== i) return;
    const list = s.kind === 'boss' ? s.boss.phases.map((p, j) => ({ practice: { section: i, phase: j }, name: s.boss.name.ja + ' / ' + (p.name ? p.name.ja : '通常 ' + (j + 1)) }))
      : [{ practice: { section: i }, name: '道中 / ' + (s.name ? s.name.ja : i) }];
    for (const l of list) { if (only && only.length > 1 && l.practice.phase !== only[1]) continue; const r = Object.assign({ name: l.name, level: difficulty }, checkOne(stage, difficulty, l.practice, seeds)); rows.push(r); if (each) each(r); }
  });
  return rows;
}
const wide = s => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 0), pad = (s, n) => s + ' '.repeat(Math.max(0, n - wide(s)));
const HEAD = pad('verdict', 11) + pad('level', 8) + pad('score', 6) + pad('survived', 9) + pad('open%', 7) + pad('tight%', 7) + pad('hits/min', 9) + pad('bullets', 8) + 'name';
const line = r => pad(r.verdict, 11) + pad(r.level, 8) + pad(String(r.difficulty), 6) + pad(r.survived, 9) + pad(String(r.open), 7) + pad(String(r.tight), 7) + pad(String(r.hitsPerMin), 9) + pad(String(r.peakBullets), 8) + r.name
  + (r.deadEndSec != null ? '  (no way out at ' + r.deadEndSec + 's)' : '') + (r.verdict === 'HARD' ? '  (first hit at ' + r.firstHitSec + 's)' : '');

function selfTest() {
  const cases = [
    ['すき間のない壁 / solid wall', { type: 'wall', gap: 0, pitch: 10, every: 100, speed: 2.5, fixed: true }, 'IMPOSSIBLE'],
    ['1 発も通れない密な輪 / closed ring', { type: 'ring', n: 420, every: 120, speed: 2, fixed: true }, 'IMPOSSIBLE'],
    ['すき間のある壁 / wall with a gap', { type: 'wall', gap: 90, pitch: 14, every: 90, speed: 2, fixed: true }, 'OK'],
    ['ゆるい輪 / loose ring', { type: 'ring', n: 16, every: 50, speed: 2, fixed: true }, 'OK'],
    ['自機狙い 1 発 / single aimed', { type: 'aimed', every: 30, speed: 3, fixed: true }, 'OK'],
  ];
  let bad = 0; console.log(HEAD);
  for (const [name, p, want] of cases) { const r = Object.assign({ name: name + '  want ' + want, level: 'hard' }, checkOne(patternStage(p, 12), 'hard', { section: 0, phase: 0 }, 1)); if (r.verdict !== want) bad++; console.log((r.verdict === want ? '' : 'NG ') + line(r)); }
  // 同じ入力なら同じ結果か / replay determinism
  const stage = require('./danmaku-stage.js'), a = D.createGame({ stage, difficulty: 'hard', seed: 77 }), b = Bot.createBot({ bomb: true });
  while (!a.over && a.tick < 3000) a.step(b.input(a));
  const rep = JSON.parse(JSON.stringify(a.replay())), c = D.createGame({ stage, difficulty: rep.difficulty, seed: rep.seed }), rd = D.replayReader(rep);
  for (let i; (i = rd.next());) c.step(i);
  const same = c.score === a.score && c.tick === a.tick && c.bullets.n === a.bullets.n && c.player.x === a.player.x; if (!same) bad++;
  console.log('replay ' + (same ? 'OK' : 'NG') + '  ticks ' + c.tick + '  score ' + c.score);
  console.log(bad ? 'SELF-TEST FAILED ' + bad : 'SELF-TEST PASSED'); return bad ? 1 : 0;
}
function main() {
  if (arg('self-test')) return selfTest();
  const seeds = +arg('seeds', 2), json = arg('json'), lv = arg('difficulty', 'hard'), levels = lv === 'all' ? Object.keys(D.DIFFICULTY) : [lv];
  const pat = arg('pattern'), stage = pat ? patternStage(JSON.parse(pat)) : require(path.resolve(arg('stage', path.join(__dirname, 'danmaku-stage.js'))));
  if (arg('full')) {
    for (const d of levels) {
      const g = D.createGame({ stage, difficulty: d, seed: +arg('seed', 7) }), b = Bot.createBot({ bomb: true });
      while (!g.over && g.tick < 60 * 900) g.step(b.input(g));
      console.log(`${d}: ${g.cleared ? 'CLEAR' : 'GAME OVER'}  ${(g.tick / 60).toFixed(0)}s  score ${g.score}  misses ${g.misses}  bombs ${g.bombsUsed}  graze ${g.graze}`);
      if (arg('replay')) fs.writeFileSync(arg('replay'), JSON.stringify(g.replay()));
    }
    return 0;
  }
  if (!json) console.log(HEAD);
  let rows = [];
  for (const d of levels) rows = rows.concat(checkStage(stage, d, seeds, json ? null : r => console.log(line(r))));
  if (json) console.log(JSON.stringify(rows.map(r => Object.assign({}, r, { replay: undefined })), null, 1));
  const n = v => rows.filter(r => r.verdict === v).length;
  if (!json) console.log(`OK ${n('OK')}  HARD ${n('HARD')}  IMPOSSIBLE ${n('IMPOSSIBLE')}`);
  return n('IMPOSSIBLE') ? 2 : n('HARD') ? 1 : 0;
}
module.exports = { checkOne, checkStage, patternStage };
if (require.main === module) process.exitCode = main();
