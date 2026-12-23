// gacha-rates.js — ガチャの抽選(提供割合の表・ピックアップ・天井・記録・自己点検)。見た目に依らない素の JS。
// 使い方:
//   const gacha = GachaRates.create({ seed: 1234, rarities: [...], pool: [...], pickupShare: 0.5, pity: { rarity: 'rainbow', count: 80 } });
//   const r = gacha.draw();            // { item, rarity, pity: 天井で出たか, index: 通算何回目か, pityCount: 引く前の数え }
//   const list = gacha.drawMulti(10);  // 10 連
//   gacha.table();                     // 画面に出す提供割合の表(レア度ごと・キャラごと・天井込みの実際の割合)
//   gacha.verify(100000);              // 別の乱数で n 回引き、表示した割合どおりに出るかを点検した表を返す
//   gacha.verifyText(100000, { lang: 'en' });   // 点検の表を文字で(既定は日本語。create({ lang: 'en' }) でも英語になる)
// English: plain JS, no dependencies, works in the browser (window.GachaRates) and in Node (require). Item names/labels are your own data;
//   the only built-in text is verifyText() — pass { lang: 'en' } (or create({ lang: 'en' })) for English. Error messages are English + Japanese.
(function (root) {
  'use strict';

  // 種つき乱数(mulberry32)。同じ種なら同じ結果になる
  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    const f = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.state = () => a; f.setState = s => { a = s >>> 0; };
    return f;
  }

  function create(cfg) {
    const rarities = cfg.rarities.map(r => Object.assign({}, r));       // 並びは「珍しい順」に書く
    const pool = cfg.pool.map(p => Object.assign({ weight: 1 }, p));
    const pickupShare = cfg.pickupShare == null ? 0.5 : cfg.pickupShare; // 同じレア度の中でピックアップが占める割合
    const pity = cfg.pity && cfg.pity.count > 0 ? { rarity: cfg.pity.rarity, count: cfg.pity.count | 0 } : null;

    // --- 設定の点検(割合の合計が 1 でない・中身のないレア度、を最初に止める) ---
    const sum = rarities.reduce((s, r) => s + r.rate, 0);
    if (Math.abs(sum - 1) > 1e-9) throw new Error('GachaRates: rarity rates must sum to 1, got ' + sum + ' (割合の合計が 1 になっていない)');
    const byRarity = {};
    for (const r of rarities) {
      const items = pool.filter(p => p.rarity === r.id);
      if (!items.length && r.rate > 0) throw new Error('GachaRates: rarity "' + r.id + '" has no items in pool (レア度に中身がない)');
      const picks = items.filter(p => p.pickup), others = items.filter(p => !p.pickup);
      const share = picks.length ? (others.length ? pickupShare : 1) : 0;
      const wP = picks.reduce((s, p) => s + p.weight, 0), wO = others.reduce((s, p) => s + p.weight, 0);
      // レア度の中での取り分(合計 1)。表に出す数字と抽選で使う数字を、同じこの配列から作る
      const parts = items.map(p => ({ item: p, part: p.pickup ? share * p.weight / wP : (1 - share) * p.weight / wO }));
      byRarity[r.id] = { def: r, parts };
    }
    if (pity && !byRarity[pity.rarity]) throw new Error('GachaRates: pity rarity "' + pity.rarity + '" is not in rarities (天井のレア度が表にない)');

    let rng = makeRng(cfg.seed == null ? (Date.now() & 0x7fffffff) : cfg.seed);
    const st = { total: 0, sincePity: 0, counts: {}, items: {}, history: [] };
    const HISTORY_MAX = cfg.historyMax || 500;

    function pickRarity(u) {
      let acc = 0;
      for (const r of rarities) { acc += r.rate; if (u < acc) return r.id; }
      return rarities[rarities.length - 1].id;   // 丸めの誤差で外れたら最後(いちばん出やすい)にする
    }
    function pickItem(rid, u) {
      const parts = byRarity[rid].parts; let acc = 0;
      for (const p of parts) { acc += p.part; if (u < acc) return p.item; }
      return parts[parts.length - 1].item;
    }
    // 1 回引く。乱数は必ず 2 つ使う(レア度・中身)。天井で確定した回も同じ数だけ使うので、種からの再現がずれない
    function drawWith(rand, s, keep) {
      const u1 = rand(), u2 = rand();
      const before = s.sincePity;
      let rid = pickRarity(u1), forced = false;
      if (pity && rid !== pity.rarity && s.sincePity >= pity.count - 1) { rid = pity.rarity; forced = true; }
      const item = pickItem(rid, u2);
      s.total++;
      if (pity) s.sincePity = rid === pity.rarity ? 0 : s.sincePity + 1;
      s.counts[rid] = (s.counts[rid] || 0) + 1;
      s.items[item.id] = (s.items[item.id] || 0) + 1;
      const res = { item, rarity: rid, pity: forced, index: s.total, pityCount: before, isNew: s.items[item.id] === 1 };
      if (keep) { s.history.push({ index: s.total, id: item.id, rarity: rid, pity: forced }); if (s.history.length > HISTORY_MAX) s.history.shift(); }
      return res;
    }

    // --- 天井込みの「実際の割合」(式で出す)。天井があると、いちばん上のレア度は表示の基本の割合より多く出る ---
    function effective() {
      const out = {};
      if (!pity) { for (const r of rarities) out[r.id] = r.rate; return out; }
      const p = byRarity[pity.rarity].def.rate, N = pity.count;
      const L = p > 0 ? (1 - Math.pow(1 - p, N)) / p : N;          // 1 つ出るまでの平均の回数
      const forced = Math.pow(1 - p, N - 1) / L;                    // 全体のうち天井で確定した回の割合
      for (const r of rarities) out[r.id] = r.id === pity.rarity ? 1 / L : (1 - forced) * r.rate;
      return out;
    }

    function table() {
      const eff = effective();
      return {
        pity: pity ? { rarity: pity.rarity, count: pity.count } : null,
        rarities: rarities.map(r => ({ id: r.id, label: r.label || r.id, rate: r.rate, effective: eff[r.id] })),
        items: pool.map(p => {
          const part = byRarity[p.rarity].parts.find(x => x.item === p).part;
          return { id: p.id, name: p.name, rarity: p.rarity, pickup: !!p.pickup, rate: byRarity[p.rarity].def.rate * part, effective: eff[p.rarity] * part };
        }),
      };
    }

    // --- 自己点検:本番の状態と乱数を触らず、別の乱数で n 回引いて、式の割合と比べる ---
    function verify(n, opt) {
      n = n || 10000; opt = opt || {};
      const rand = makeRng(opt.seed == null ? 20261222 : opt.seed);
      const s = { total: 0, sincePity: 0, counts: {}, items: {}, history: [] };
      let maxGap = 0, forcedCount = 0;
      for (let i = 0; i < n; i++) { const r = drawWith(rand, s, false); if (r.pity) forcedCount++; if (r.pityCount + 1 > maxGap && r.rarity === (pity && pity.rarity)) maxGap = r.pityCount + 1; }
      const t = table(), Z = opt.z || 4;   // 4σ:正しい実装が運だけで落ちるのは 1 万回に 1 回もない
      const row = (label, kind, shown, expected, count) => {
        const actual = count / n, sd = Math.sqrt(Math.max(expected * (1 - expected), 1e-12) / n);
        const z = (actual - expected) / sd;
        return { label, kind, shown, expected, actual, count, z, ok: Math.abs(z) <= Z };
      };
      const rows = t.rarities.map(r => row(r.label, 'rarity', r.rate, r.effective, s.counts[r.id] || 0))
        .concat(t.items.map(it => row(it.name, 'item', it.rate, it.effective, s.items[it.id] || 0)));
      const pityOk = !pity || maxGap <= pity.count;
      return { n, rows, pity: pity ? { count: pity.count, maxGap, forced: forcedCount, ok: pityOk } : null, ok: rows.every(r => r.ok) && pityOk };
    }

    const pct = (x, d) => (x * 100).toFixed(d == null ? 2 : d) + '%';
    // 点検の表を文字で出す(コンソール・ログ用)
    // 言葉:create({ lang: 'en' }) か verifyText(n, { lang: 'en' }) で英語。既定は日本語 / Language: 'ja' (default) or 'en'
    function verifyText(n, opt) {
      const v = verify(n, opt), L = [], en = ((opt && opt.lang) || cfg.lang) === 'en';
      if (en) {
        L.push('Self-test with ' + v.n + ' pulls … ' + (v.ok ? 'PASS' : 'FAIL'));
        for (const r of v.rows) L.push((r.ok ? '○ ' : '× ') + r.label + '  shown ' + pct(r.shown, 3) + '  with pity ' + pct(r.expected, 3) + '  actual ' + pct(r.actual, 3) + ' (' + r.count + ' pulls)');
        if (v.pity) L.push((v.pity.ok ? '○ ' : '× ') + 'pity ' + v.pity.count + ': longest gap ' + v.pity.maxGap + ' pulls, forced by pity ' + v.pity.forced + ' times');
        return L.join('\n');
      }
      L.push(v.n + ' 回引いた点検 … ' + (v.ok ? '合格' : '不合格'));
      for (const r of v.rows) L.push((r.ok ? '○ ' : '× ') + r.label + '  表示 ' + pct(r.shown, 3) + '  天井込み ' + pct(r.expected, 3) + '  実際 ' + pct(r.actual, 3) + '(' + r.count + ' 回)');
      if (v.pity) L.push((v.pity.ok ? '○ ' : '× ') + '天井 ' + v.pity.count + ' 回:いちばん長かった間 ' + v.pity.maxGap + ' 回、天井で確定 ' + v.pity.forced + ' 回');
      return L.join('\n');
    }

    return {
      draw: () => drawWith(rng, st, true),
      drawMulti: n => { const a = []; for (let i = 0; i < (n || 10); i++) a.push(drawWith(rng, st, true)); return a; },
      // 天井まであと何回か(次の 1 回が確定なら 1)。天井がなければ null
      pityLeft: () => pity ? pity.count - st.sincePity : null,
      table, effective, verify, verifyText, pct,
      stats: () => ({ total: st.total, sincePity: st.sincePity, counts: Object.assign({}, st.counts), items: Object.assign({}, st.items) }),
      history: () => st.history.slice(),
      // 保存と復元(localStorage などに JSON で入れる)。乱数の位置も入るので、続きから同じ結果になる
      save: () => JSON.stringify({ total: st.total, sincePity: st.sincePity, counts: st.counts, items: st.items, history: st.history, rng: rng.state() }),
      load: json => { const o = typeof json === 'string' ? JSON.parse(json) : json; st.total = o.total | 0; st.sincePity = o.sincePity | 0; st.counts = o.counts || {}; st.items = o.items || {}; st.history = o.history || []; if (o.rng != null) rng.setState(o.rng); },
      reseed: seed => { rng = makeRng(seed); },
    };
  }

  const api = { create, makeRng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GachaRates = api;
})(typeof window !== 'undefined' ? window : globalThis);
