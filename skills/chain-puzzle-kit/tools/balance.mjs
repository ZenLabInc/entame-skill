#!/usr/bin/env node
/* chain-puzzle-kit / tools/balance.mjs — let the AI play hundreds of games and print the balance as tables (MIT)
 * AI に何百回も遊ばせて、1 回の長さ・連鎖の分布・詰みの早さ・色数や速さを変えたときの難しさを表にし、
 * 「平均 3 分で終わる」などの目標に合う設定を探す。Node 18+、依存なし。
 *
 *   node tools/balance.mjs                                   3 つの遊びを強さ 1〜4 で点検(合否つき)
 *   node tools/balance.mjs --mode drop --runs 300            1 つの遊びだけ
 *   node tools/balance.mjs --mode drop --set colors=5 --set pressure.everyMs=9000
 *   node tools/balance.mjs --mode drop --sweep colors=3,4,5 --sweep fallMs=900,700,500 --level 2
 *   node tools/balance.mjs --mode trace --target 180         平均 180 秒になる設定を探す
 *   node tools/balance.mjs --selftest                        わざと壊した設定を、点検が見つけられるか確かめる
 *   オプション: --lib <cpk-*.js のフォルダ>  --json  --level N  --levels 1,2,3,4  --min 120 --max 300(長さの合格範囲・秒)
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf('--' + name); return i >= 0 && i + 1 < args.length ? args[i + 1] : def; }
function opts(name) { const out = []; args.forEach((a, i) => { if (a === '--' + name && i + 1 < args.length) out.push(args[i + 1]); }); return out; }
const flag = n => args.includes('--' + n);

let lib = opt('lib', null);
if (!lib) lib = [path.join(here, '../reference'), path.join(here, '../lib'), path.join(here, '..'), process.cwd()].find(d => fs.existsSync(path.join(d, 'cpk-core.js')));
if (!lib) { console.error('cpk-core.js が見つかりません。--lib <フォルダ> で場所を渡してください / pass --lib <dir with cpk-*.js>'); process.exit(2); }
lib = path.resolve(lib);
const CPK = require(path.join(lib, 'cpk-core.js'));
for (const f of ['cpk-drop.js', 'cpk-trace.js', 'cpk-merge.js']) require(path.join(lib, f));

const CAP_MS = 20 * 60 * 1000;      // これより長い回は「終わらない」とみなして打ち切る
const EARLY_MS = 45 * 1000;         // これより早く終わった回は「早すぎる詰み」

const MODES = {
  drop: {
    label: '落ちもの連鎖 drop-chain', Game: () => CPK.DropChain, ai: () => CPK.dropAI, runs: 200, chainName: '連鎖 chain',
    moves: g => g.pieces, peak: g => g.maxChain,
    grid: { 'pressure.everyMs': [8000, 11000, 15000, 20000, 26000], 'pressure.grow': [0.3, 0.5, 0.8], fallMs: [850, 700, 550] }
  },
  trace: {
    label: 'なぞってコンボ trace-combo', Game: () => CPK.TraceCombo, ai: () => CPK.traceAI, runs: 200, chainName: 'コンボ combo',
    moves: g => g.turn, peak: g => g.maxCombo,
    grid: { drain: [7, 9, 11, 13, 16], drainGrow: [0.3, 0.55, 0.9, 1.4], heal: [3.5, 4.5, 5.5] }
  },
  merge: {
    label: '落として合体 merge-drop', Game: () => CPK.MergeDrop, ai: () => CPK.mergeAI, runs: 80, chainName: '連鎖 chain',
    moves: g => g.drops, peak: g => g.maxChain,
    grid: { r0: [18, 20, 22], growth: [1.17, 1.2, 1.23], spawnTiers: [3, 4, 5] }
  }
};

function setKey(obj, key, val) {
  const ks = key.split('.'); let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = val;
}
function parseVal(s) { if (s === 'null') return null; if (s === 'true') return true; if (s === 'false') return false; const n = Number(s); return Number.isNaN(n) ? s : n; }
function withCfg(base, pairs) {
  const c = JSON.parse(JSON.stringify(base || {}));
  for (const [k, v] of pairs) setKey(c, k, v);
  return c;
}

function playOne(modeName, cfg, level, seed) {
  const M = MODES[modeName], Game = M.Game(), ai = M.ai();
  const c = JSON.parse(JSON.stringify(cfg || {})); c.seed = seed;
  const g = new Game(c), r = CPK.rng(seed * 7919 + level);
  let guard = 0;
  while (!g.over && g.time < CAP_MS && guard++ < 200000) ai.step(g, level, r);
  return g;
}

function quant(a, q) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }

function measure(modeName, cfg, level, runs, seed0) {
  const M = MODES[modeName], times = [], hist = [];
  let score = 0, moves = 0, early = 0, capped = 0, peak = 0;
  for (let i = 0; i < runs; i++) {
    const g = playOne(modeName, cfg, level, (seed0 || 1000) + i);
    times.push(g.time / 1000); score += g.score; moves += M.moves(g);
    if (!g.over) capped++; else if (g.time < EARLY_MS) early++;
    if (M.peak(g) > peak) peak = M.peak(g);
    g.hist.forEach((v, k) => { hist[k] = (hist[k] || 0) + v; });
  }
  const withChain = hist.slice(1).reduce((a, b) => a + b, 0) || 1;
  const share = k => (k >= 5 ? hist.slice(5).reduce((a, b) => a + b, 0) : (hist[k] || 0)) / withChain;
  return {
    mode: modeName, level, runs, mean: times.reduce((a, b) => a + b, 0) / runs, median: quant(times, 0.5), p10: quant(times, 0.1), p90: quant(times, 0.9),
    early: early / runs, capped: capped / runs, score: score / runs, moves: moves / runs, peak,
    c1: share(1), c2: share(2), c3: share(3), c4: share(4), c5: share(5), chain2plus: 1 - share(1)
  };
}

const pct = v => (v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0) + '%';
function table(rows, cols) {
  const w = cols.map(c => Math.max(dispLen(c[0]), ...rows.map(r => dispLen(String(c[1](r))))));
  const line = cells => cells.map((s, i) => pad(String(s), w[i])).join('  ');
  console.log(line(cols.map(c => c[0])));
  console.log(w.map(n => '-'.repeat(n)).join('  '));
  rows.forEach(r => console.log(line(cols.map(c => c[1](r)))));
}
function dispLen(s) { let n = 0; for (const ch of s) n += ch.charCodeAt(0) > 0x2e7f ? 2 : 1; return n; }
function pad(s, n) { return s + ' '.repeat(Math.max(0, n - dispLen(s))); }

const COLS = [
  ['強さ lv', r => r.label || ('L' + r.level)],
  ['回数 runs', r => r.runs],
  ['平均秒 mean', r => r.mean.toFixed(0)],
  ['中央 med', r => r.median.toFixed(0)],
  ['p10', r => r.p10.toFixed(0)],
  ['p90', r => r.p90.toFixed(0)],
  ['早い詰み <45s', r => pct(r.early)],
  ['打切 >20m', r => pct(r.capped)],
  ['手数 moves', r => r.moves.toFixed(0)],
  ['点 score', r => Math.round(r.score)],
  ['1', r => pct(r.c1)], ['2', r => pct(r.c2)], ['3', r => pct(r.c3)], ['4', r => pct(r.c4)], ['5+', r => pct(r.c5)],
  ['最大 max', r => r.peak]
];

/* ---- checks 合否 ---- */
function runChecks(modeName, cfg, rows, lim) {
  const out = [], by = {}; rows.forEach(r => { by[r.level] = r; });
  const a = playOne(modeName, cfg, 2, 4242), b = playOne(modeName, cfg, 2, 4242);
  out.push({ name: 'determinism 同じ種なら同じ結果', ok: a.score === b.score && a.time === b.time, info: a.score + ' / ' + b.score });
  if (by[1] && by[2] && by[3] && by[4]) {
    const ok = by[2].score >= by[1].score * 0.95 && by[3].score >= by[2].score * 0.95 && by[4].score >= by[3].score * 0.95 && by[4].score > by[1].score * 1.2;
    out.push({ name: 'levels 強い AI ほど点が高い', ok, info: [1, 2, 3, 4].map(l => Math.round(by[l].score)).join(' < ') });
  }
  const ref = by[lim.level];
  if (ref) {
    out.push({ name: `early 早すぎる詰み(L${lim.level})が ${pct(lim.early)} 以下`, ok: ref.early <= lim.early, info: pct(ref.early) });
    out.push({ name: `length 平均の長さ(L${lim.level})が ${lim.min}〜${lim.max} 秒`, ok: ref.mean >= lim.min && ref.mean <= lim.max, info: ref.mean.toFixed(0) + 's' });
    out.push({ name: `endless 終わらない回(L${lim.level})が 5% 以下`, ok: ref.capped <= 0.05, info: pct(ref.capped) });
    out.push({ name: `chains 2 連鎖以上(L${lim.level})が 5% 以上ある`, ok: ref.chain2plus >= 0.05, info: pct(ref.chain2plus) });
  }
  return out;
}
function printChecks(list) {
  list.forEach(c => console.log((c.ok ? '  PASS  ' : '  FAIL  ') + c.name + '  [' + c.info + ']'));
  return list.every(c => c.ok);
}

function levelRuns(modeName, level, runs) { return modeName === 'merge' && level >= 3 ? Math.max(8, Math.round(runs / 4)) : (modeName === 'drop' && level >= 4 ? Math.max(20, Math.round(runs / 3)) : runs); }

function report(modeName, cfg, levels, runs, lim, quiet) {
  const rows = levels.map(l => measure(modeName, cfg, l, levelRuns(modeName, l, runs)));
  if (!quiet) {
    console.log('\n== ' + MODES[modeName].label + ' ==  ' + (Object.keys(cfg).length ? JSON.stringify(cfg) : '(既定の設定 defaults)'));
    table(rows, COLS);
    console.log('  1〜5+ の列 = ' + MODES[modeName].chainName + ' の分布(消えた手のうち、その数で終わった割合)');
  }
  const checks = runChecks(modeName, cfg, rows, lim);
  const ok = quiet ? checks.every(c => c.ok) : printChecks(checks);
  return { rows, checks, ok };
}

function cartesian(grid) {
  let list = [[]];
  for (const k of Object.keys(grid)) { const next = []; for (const base of list) for (const v of grid[k]) next.push(base.concat([[k, v]])); list = next; }
  return list;
}

/* ---- self test: deliberately broken setups must be caught わざと壊して、見つけられるか ---- */
function selftest(lim) {
  let allOk = true;
  const expectFail = (title, modeName, cfg, checkPrefix, patch) => {
    let undo = null; if (patch) undo = patch();
    const r = report(modeName, cfg, [1, 2, 3, 4], 24, lim, true);
    if (undo) undo();
    const c = r.checks.find(k => k.name.startsWith(checkPrefix));
    const caught = c && !c.ok;
    console.log((caught ? '  PASS  ' : '  FAIL  ') + title + ' → ' + (caught ? '見つけた caught' : '見逃した MISSED') + '  [' + (c ? c.info : 'no check') + ']');
    if (!caught) allOk = false;
  };
  console.log('\n== selftest: 壊した設定を点検が見つけられるか ==');
  expectFail('乱数を Math.random にする(再現できない)', 'drop', {}, 'determinism', () => {
    const orig = CPK.rng; CPK.rng = () => { const f = () => Math.random(); f.int = n => Math.floor(Math.random() * n); f.pick = a => a[f.int(a.length)]; f.range = (a, b) => a + Math.random() * (b - a); f.get = () => 1; f.set = () => {}; return f; };
    return () => { CPK.rng = orig; };
  });
  expectFail('AI の強さ 1 と 4 を入れ替える', 'trace', {}, 'levels', () => {
    const p = CPK.traceAI.params, t = p[1]; p[1] = p[4]; p[4] = t; return () => { const u = p[1]; p[1] = p[4]; p[4] = u; };
  });
  expectFail('落ちものを速すぎ・石を多すぎにする', 'drop', { fallMs: 60, fallMin: 40, pressure: { everyMs: 2500, count: 6, grow: 2 } }, 'early');
  expectFail('お茶が冷めないようにする(終わらない)', 'trace', { drain: 0, drainGrow: 0 }, 'endless');
  expectFail('7 個つながないと消えない(連鎖が起きない)', 'drop', { minGroup: 7, colors: 6 }, 'chains');
  expectFail('箱を小さくしすぎる(すぐあふれる)', 'merge', { width: 150, height: 260 }, 'length');
  console.log('\n== selftest: 既定の設定は合格するか ==');
  for (const m of Object.keys(MODES)) {
    const r = report(m, {}, [1, 2, 3, 4], 40, lim, true);
    console.log((r.ok ? '  PASS  ' : '  FAIL  ') + MODES[m].label + (r.ok ? '' : '  ' + r.checks.filter(c => !c.ok).map(c => c.name + ' [' + c.info + ']').join(' / ')));
    if (!r.ok) allOk = false;
  }
  return allOk;
}

/* ---- main ---- */
const lim = { level: Number(opt('level', 2)), min: Number(opt('min', 120)), max: Number(opt('max', 300)), early: Number(opt('early', 0.05)) };
const modeArg = opt('mode', 'all');
const modes = modeArg === 'all' ? Object.keys(MODES) : [modeArg];
if (modes.some(m => !MODES[m])) { console.error('--mode は drop / trace / merge / all'); process.exit(2); }
const levels = opt('levels', '1,2,3,4').split(',').map(Number);
const sets = opts('set').map(s => { const i = s.indexOf('='); return [s.slice(0, i), parseVal(s.slice(i + 1))]; });
const sweeps = opts('sweep');
const t0 = Date.now();
let exitOk = true;

if (flag('selftest')) {
  exitOk = selftest(lim);
} else if (opt('target', null) != null) {
  const target = Number(opt('target'));
  for (const m of modes) {
    const M = MODES[m], runs = Number(opt('runs', M.runs));
    let grid = M.grid;
    if (sweeps.length) { grid = {}; sweeps.forEach(s => { const i = s.indexOf('='); grid[s.slice(0, i)] = s.slice(i + 1).split(',').map(parseVal); }); }
    const combos = cartesian(grid), coarse = Math.max(12, Math.round(runs / 6));
    console.log(`\n== ${M.label} == 目標 target: 平均 ${target} 秒(強さ L${lim.level})  ${combos.length} 通りを ${coarse} 回ずつ → 上位 5 つを ${runs} 回で測り直す`);
    let rows = combos.map(pairs => Object.assign(measure(m, withCfg({}, sets.concat(pairs)), lim.level, coarse), { pairs }));
    rows = rows.filter(r => r.capped <= 0.05).sort((a, b) => Math.abs(a.mean - target) - Math.abs(b.mean - target)).slice(0, 5);
    rows = rows.map(r => Object.assign(measure(m, withCfg({}, sets.concat(r.pairs)), lim.level, runs, 5000), { pairs: r.pairs }));
    rows.sort((a, b) => (a.early > lim.early) - (b.early > lim.early) || Math.abs(a.mean - target) - Math.abs(b.mean - target));
    rows.forEach(r => { r.label = r.pairs.map(p => p[0] + '=' + p[1]).join(' '); });
    table(rows, [['設定 settings', r => r.label]].concat(COLS.slice(1)));
    const best = rows[0];
    if (best) console.log('→ いちばん近い設定 best: ' + JSON.stringify(withCfg({}, sets.concat(best.pairs))) + `  (平均 ${best.mean.toFixed(0)} 秒, 早い詰み ${pct(best.early)})`);
    if (flag('json')) console.log(JSON.stringify(rows));
  }
} else if (sweeps.length) {
  const grid = {}; sweeps.forEach(s => { const i = s.indexOf('='); grid[s.slice(0, i)] = s.slice(i + 1).split(',').map(parseVal); });
  for (const m of modes) {
    const M = MODES[m], runs = Number(opt('runs', M.runs));
    console.log(`\n== ${M.label} == 設定を変えたときの難しさ(強さ L${lim.level}、${levelRuns(m, lim.level, runs)} 回ずつ)`);
    const rows = cartesian(grid).map(pairs => Object.assign(measure(m, withCfg({}, sets.concat(pairs)), lim.level, levelRuns(m, lim.level, runs)), { label: pairs.map(p => p[0] + '=' + p[1]).join(' ') }));
    table(rows, [['設定 settings', r => r.label]].concat(COLS.slice(1)));
    if (flag('json')) console.log(JSON.stringify(rows));
  }
} else {
  for (const m of modes) {
    const r = report(m, withCfg({}, sets), levels, Number(opt('runs', MODES[m].runs)), lim, false);
    if (!r.ok) exitOk = false;
    if (flag('json')) console.log(JSON.stringify(r.rows));
  }
}
console.log(`\n${exitOk ? 'OK' : 'NG(FAIL の行を直してください / fix the FAIL lines)'}  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(exitOk ? 0 : 1);
