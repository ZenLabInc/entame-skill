// koikoi-cards-balance — AI 同士を N 戦させて、先手の勝率・役(コンボ)の出やすさ・札ごとの効き方を数え、直す案を出す
// 画面なしの純粋な JS(Node でもブラウザでも動く)。ルールは「ルールとの口」(game)で渡すので、こいこい以外のカードゲームにも使える。
// game = { init(rng, opts) → state, current(state) → 0|1, moves(state) → [手], apply(state, 手), done(state) → bool,
//          result(state) → { winner: 0|1|-1, scores: [a, b], combos: [{ name, player, points }], tags: [[…], […]] }, tagName(tag)(省ける) }
// agent = (state, rng) → 手
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CardBalance = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  // 'points.hanami' のような点つきの名前で opts を書きかえた写しを作る
  function withKnob(opts, key, value) {
    var o = JSON.parse(JSON.stringify(opts || {})), parts = key.split('.'), t = o;
    for (var i = 0; i < parts.length - 1; i++) { if (typeof t[parts[i]] !== 'object' || !t[parts[i]]) t[parts[i]] = {}; t = t[parts[i]]; }
    t[parts[parts.length - 1]] = value; return o;
  }
  function emptyStats(n) {
    return { n: n, played: 0, wins: [0, 0], draws: 0, scoreSum: [0, 0], plies: 0, maxPlies: 0, combos: {}, tags: {}, history: [], ms: 0, errors: [],
      firstWinRate: 0, firstShare: 0, drawRate: 0, ci95: 0, avgScore: [0, 0], avgMargin: 0 };
  }
  function finalize(st) {
    var dec = st.wins[0] + st.wins[1], n = Math.max(1, st.played);
    st.firstWinRate = dec ? st.wins[0] / dec : 0;                 // 勝ち負けがついた局のうち先手が勝った割合
    st.firstShare = st.wins[0] / n; st.secondShare = st.wins[1] / n; st.drawRate = st.draws / n;
    st.ci95 = dec ? 1.96 * Math.sqrt(st.firstWinRate * (1 - st.firstWinRate) / dec) : 0;   // 95% の誤差の幅(±)
    st.avgScore = [st.scoreSum[0] / n, st.scoreSum[1] / n]; st.avgMargin = st.avgScore[0] - st.avgScore[1];
    st.avgPlies = st.plies / n;
    return st;
  }
  // 少しずつ進められる走らせ方(画面で数字を育てるとき用)。r.step(何局) を呼ぶ
  function runner(cfg) {
    var game = cfg.game, agents = cfg.agents, n = cfg.n || 1000, seed = cfg.seed == null ? 1 : cfg.seed, opts = cfg.opts || {};
    var maxPlies = cfg.maxPlies || 2000, st = emptyStats(n), every = Math.max(1, Math.floor(n / 100));
    if (!game || !agents || agents.length < 2) throw new Error('CardBalance: game and agents (two of them) are required (game と agents(2 つ)が要る)');
    var self = {
      stats: st, done: false, last: null,
      step: function (k) {
        var t0 = now();
        for (var c = 0; c < k && st.played < n; c++) {
          var i = st.played, r = rng(seed * 100003 + i * 7919 + 17), state = game.init(r, opts), plies = 0, bad = null;
          while (!game.done(state)) {
            var mv = agents[game.current(state)](state, r);
            if (mv == null) { bad = 'agent returned no move: 0 legal moves but the game is not done (手が返らない。合法手 0 のまま終局していない)'; break; }
            game.apply(state, mv);
            if (++plies > maxPlies) { bad = 'not finished after ' + maxPlies + ' moves (' + maxPlies + ' 手を超えても終わらない)'; break; }
          }
          st.played++; st.plies += plies; if (plies > st.maxPlies) st.maxPlies = plies;
          if (bad) { if (st.errors.length < 20) st.errors.push({ game: i, error: bad }); st.draws++; continue; }
          var res = game.result(state); self.last = res;
          if (res.winner === 0 || res.winner === 1) st.wins[res.winner]++; else st.draws++;
          st.scoreSum[0] += res.scores[0] || 0; st.scoreSum[1] += res.scores[1] || 0;
          var seen = {}, cb = res.combos || [];
          for (var j = 0; j < cb.length; j++) {
            var e = st.combos[cb[j].name] || (st.combos[cb[j].name] = { name: cb[j].name, games: 0, count: 0, points: 0, by: [0, 0] });
            e.count++; e.points += cb[j].points || 0; if (cb[j].player === 0 || cb[j].player === 1) e.by[cb[j].player]++;
            if (!seen[cb[j].name]) { seen[cb[j].name] = 1; e.games++; }
          }
          if (res.tags) for (var p = 0; p < 2; p++) for (var q = 0; q < res.tags[p].length; q++) {
            var tg = res.tags[p][q], te = st.tags[tg] || (st.tags[tg] = { tag: tg, held: 0, won: 0, lost: 0 });
            te.held++; if (res.winner === p) te.won++; else if (res.winner === 1 - p) te.lost++;
          }
          if (st.played % every === 0) { var d = st.wins[0] + st.wins[1]; st.history.push(d ? st.wins[0] / d : 0.5); }
        }
        st.ms += now() - t0; finalize(st);
        if (st.played >= n) self.done = true;
        return st;
      }
    };
    return self;
  }
  function run(cfg) { var r = runner(cfg); r.step(cfg.n || 1000); return r.stats; }

  // 役(コンボ)の表:出やすさ(局のうち何 % で上がりの役に入ったか)と平均の点
  function comboRows(st) {
    return Object.keys(st.combos).map(function (k) { var e = st.combos[k]; return { name: e.name, rate: e.games / Math.max(1, st.played), avgPoints: e.points / Math.max(1, e.count), first: e.by[0], second: e.by[1], games: e.games }; })
      .sort(function (a, b) { return b.rate - a.rate; });
  }
  // 札(タグ)の効き方:その札を持っていた側が勝った割合 −(引き分けを除いた)全体の平均 0.5。持たれた回数が少ない札は外す
  function tagRows(st, game, minHeld) {
    minHeld = minHeld == null ? Math.max(20, st.played * 0.05) : minHeld;
    return Object.keys(st.tags).map(function (k) { var e = st.tags[k], d = e.won + e.lost; return { tag: e.tag, name: game && game.tagName ? game.tagName(e.tag) : String(e.tag), held: e.held, winRate: d ? e.won / d : 0.5, lift: d ? e.won / d - 0.5 : 0 }; })
      .filter(function (r) { return r.held >= minHeld; }).sort(function (a, b) { return b.lift - a.lift; });
  }
  function pct(x, d) { return (x * 100).toFixed(d == null ? 1 : d) + '%'; }
  // 文字の表(Markdown)。コンソールや記録に貼れる
  // 表に出る文字。report(st, game, { lang: 'en' })・suggestReport(res, { lang: 'en' })・suggester({ lang: 'en' }) で英語(既定は日本語。CardBalance.lang = 'en' でまとめて変えられる)
  // English: pass { lang: 'en' } to report / suggestReport / suggest(er), or set CardBalance.lang = 'en' once. Override single strings with { labels: { … } }.
  var LABELS = {
    ja: { item: '項目', value: '値', games: '局数', firstRate: '先手の勝率(勝ち負けがついた局)', wld: '先手の勝ち / 後手の勝ち / 引き分け', avgScore: '平均の得点(先手 / 後手)', avgPlies: '1 局の平均の手数', time: 'かかった時間', sec: ' 秒',
      unfinished: '終わらなかった局', eg: '(例:', egEnd: ')', combo: '役', rate: '出やすさ', avgPoints: '平均の点', firstSecond: '先手 / 後手', tag: '札(効く順)', tagWin: '持った側の勝率', tagHeld: '持たれた回数',
      current: '(いまのルール)', plan: '案', change: '変化', miss: '50% との差', significant: '誤差より大きい変化か', yes: 'はい', no: 'いいえ(たまたまかも)' },
    en: { item: 'Item', value: 'Value', games: 'Games', firstRate: 'First-player win rate (decided games)', wld: 'First wins / second wins / draws', avgScore: 'Average score (first / second)', avgPlies: 'Average moves per game', time: 'Time', sec: ' s',
      unfinished: 'Unfinished games', eg: ' (e.g. ', egEnd: ')', combo: 'Combo', rate: 'Frequency', avgPoints: 'Avg points', firstSecond: 'First / second', tag: 'Card (most impactful first)', tagWin: 'Win rate of the holder', tagHeld: 'Times held',
      current: '(current rules)', plan: 'Change', change: 'Delta', miss: 'Distance from 50%', significant: 'Beyond the error margin?', yes: 'yes', no: 'no (could be chance)' }
  };
  function labelsOf(o) { o = o || {}; var b = LABELS[o.lang || api.lang] || LABELS.ja, r = {}, k; for (k in b) r[k] = b[k]; for (k in o.labels || {}) r[k] = o.labels[k]; return r; }
  function report(st, game, o) {
    o = o || {}; var L = [], top = o.top || 8, T = labelsOf(o);
    L.push('| ' + T.item + ' | ' + T.value + ' |', '|---|---|');
    L.push('| ' + T.games + ' | ' + st.played + ' |');
    L.push('| ' + T.firstRate + ' | ' + pct(st.firstWinRate) + ' ±' + pct(st.ci95) + ' |');
    L.push('| ' + T.wld + ' | ' + st.wins[0] + ' / ' + st.wins[1] + ' / ' + st.draws + ' |');
    L.push('| ' + T.avgScore + ' | ' + st.avgScore[0].toFixed(2) + ' / ' + st.avgScore[1].toFixed(2) + ' |');
    L.push('| ' + T.avgPlies + ' | ' + st.avgPlies.toFixed(1) + ' |');
    L.push('| ' + T.time + ' | ' + (st.ms / 1000).toFixed(2) + T.sec + ' |');
    if (st.errors.length) L.push('| ' + T.unfinished + ' | ' + st.errors.length + T.eg + st.errors[0].error + T.egEnd + ' |');
    L.push('', '| ' + T.combo + ' | ' + T.rate + ' | ' + T.avgPoints + ' | ' + T.firstSecond + ' |', '|---|---|---|---|');
    comboRows(st).forEach(function (r) { L.push('| ' + r.name + ' | ' + pct(r.rate) + ' | ' + r.avgPoints.toFixed(2) + ' | ' + r.first + ' / ' + r.second + ' |'); });
    var tr = tagRows(st, game);
    if (tr.length) {
      L.push('', '| ' + T.tag + ' | ' + T.tagWin + ' | ' + T.tagHeld + ' |', '|---|---|---|');
      tr.slice(0, top).forEach(function (r) { L.push('| ' + r.name + ' | ' + pct(r.winRate) + ' | ' + r.held + ' |'); });
      L.push('| … | | |');
      tr.slice(-Math.min(3, tr.length)).forEach(function (r) { L.push('| ' + r.name + ' | ' + pct(r.winRate) + ' | ' + r.held + ' |'); });
    }
    return L.join('\n');
  }
  // 直す案:つまみ(knobs)を 1 つずつ変えて同じ配り(同じ seed)で N 戦し、先手の勝率が target に近い順に並べる
  // knobs = [{ key: 'points.hanami', label: '花見で一杯を 3 点に', values: [3] }, …]。game.knobs があればそれを使う
  function suggest(cfg) {
    var s = suggester(cfg); while (!s.done) s.step(1e9); return s.result;
  }
  function suggester(cfg) {
    var game = cfg.game, knobs = cfg.knobs || game.knobs || [], target = cfg.target == null ? 0.5 : cfg.target, n = cfg.n || 1000;
    var list = [{ label: labelsOf(cfg).current, key: null, opts: cfg.opts || {} }];
    knobs.forEach(function (k) { (k.values || []).forEach(function (v) { list.push({ label: k.label || (k.key + ' = ' + v), key: k.key, value: v, opts: withKnob(cfg.opts, k.key, v) }); }); });
    var idx = 0, cur = null, paired = false, out = { base: null, candidates: [], best: null, target: target, n: n };
    var self = {
      result: out, done: false, total: list.length, index: 0, progress: 0,
      step: function (k) {
        if (self.done) return out;
        if (!cur) cur = runner({ game: game, agents: cfg.agents, n: n, seed: cfg.seed, opts: list[idx].opts, maxPlies: cfg.maxPlies });
        cur.step(k);
        self.progress = (idx + cur.stats.played / n) / list.length;
        if (cur.done) {
          var c = list[idx]; c.stats = cur.stats; c.rate = cur.stats.firstWinRate; c.miss = Math.abs(c.rate - target);
          if (idx === 0) out.base = c; else {
            c.delta = c.rate - out.base.rate;
            // 差が誤差の幅(両方の ±)より大きいか。小さければ「たまたま」かもしれない
            c.significant = Math.abs(c.delta) > Math.sqrt(c.stats.ci95 * c.stats.ci95 + out.base.stats.ci95 * out.base.stats.ci95);
            c.improves = c.miss < out.base.miss;
            out.candidates.push(c);
          }
          idx++; self.index = idx; cur = null;
          // 2 段目:1 つでは行きすぎる・足りないことが多いので、動きの大きかった案を 2 つ組み合わせても試す(pairs: false で止める)
          if (idx >= list.length && !paired && cfg.pairs !== false) {
            paired = true;
            var topc = out.candidates.slice().sort(function (a, b) { return Math.abs(b.delta) - Math.abs(a.delta); }).slice(0, cfg.pairTop || 4);
            for (var a = 0; a < topc.length; a++) for (var b = a + 1; b < topc.length; b++) {
              if (topc[a].key === topc[b].key) continue;
              list.push({ label: topc[a].label + ' + ' + topc[b].label, key: topc[a].key + '+' + topc[b].key, pair: true, opts: withKnob(topc[a].opts, topc[b].key, topc[b].value) });
            }
            self.total = list.length;
          }
          if (idx >= list.length) {
            out.candidates.sort(function (a, b) { return a.miss - b.miss; });
            out.best = out.candidates.length && out.candidates[0].improves ? out.candidates[0] : null;
            self.done = true; self.progress = 1;
          }
        }
        return out;
      }
    };
    return self;
  }
  function suggestReport(res, o) {
    var T = labelsOf(o), L = ['| ' + T.plan + ' | ' + T.firstRate.replace(/[((].*$/, '').trim() + ' | ' + T.change + ' | ' + T.miss + ' | ' + T.significant + ' |', '|---|---|---|---|---|'];
    L.push('| ' + res.base.label + ' | ' + pct(res.base.rate) + ' ±' + pct(res.base.stats.ci95) + ' | — | ' + pct(res.base.miss) + ' | — |');
    res.candidates.forEach(function (c) { L.push('| ' + c.label + ' | ' + pct(c.rate) + ' | ' + (c.delta >= 0 ? '+' : '') + pct(c.delta) + ' | ' + pct(c.miss) + ' | ' + (c.significant ? T.yes : T.no) + ' |'); });
    return L.join('\n');
  }
  // どのゲームにも使える AI:でたらめ / 1 手読み(game.evaluate(state, 手, …) が要る)/ 先読み(game.determinize と clone が要る)
  var agents = {
    random: function (game) { return function (s, r) { var m = game.moves(s); return m[Math.floor(r() * m.length)]; }; },
    oneStep: function (game, style) { return function (s, r) { var m = game.moves(s), b = null, bv = -1e18; for (var i = 0; i < m.length; i++) { var v = game.evaluate(s, m[i], style) + r() * 1e-6; if (v > bv) { bv = v; b = m[i]; } } return b; }; },
    rollout: function (game, base, samples) {
      return function (s, r) {
        var m = game.moves(s); if (m.length === 1) return m[0];
        var p = game.current(s), tot = [], n = samples || 12;
        for (var i = 0; i < m.length; i++) tot.push(0);
        for (var k = 0; k < n; k++) {
          var det = game.determinize ? game.determinize(s, p, r) : game.clone(s);
          for (var j = 0; j < m.length; j++) {
            var c = game.clone(det); game.apply(c, m[j]); var guard = 0;
            while (!game.done(c) && guard++ < 5000) game.apply(c, base(c, r));
            var res = game.result(c); tot[j] += (res.scores[p] || 0) - (res.scores[1 - p] || 0) + (res.winner === p ? 0.5 : res.winner === 1 - p ? -0.5 : 0);
          }
        }
        var bi = 0; for (var q = 1; q < m.length; q++) if (tot[q] > tot[bi]) bi = q; return m[bi];
      };
    }
  };
  var api = { run: run, runner: runner, suggest: suggest, suggester: suggester, report: report, suggestReport: suggestReport, comboRows: comboRows, tagRows: tagRows, withKnob: withKnob, agents: agents, rng: rng, pct: pct, lang: 'ja', LABELS: LABELS };
  return api;
});
