/* danmaku-bot.js — a pilot that reads bullets and looks for gaps. Used by the checker and by "watch the AI". MIT.
 * 弾の少し先を予測し、動ける場所を 4px のマスで広げて、いちばん楽な道を選ぶ。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./danmaku-core.js'));
  else root.DanmakuBot = factory(root.Danmaku);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D) {
  'use strict';
  const CELL = 4, HOP = 4;                              // 4px のマス、4 step ごとに 1 手
  const MOVES = [[0, 0]];
  for (const [f, d] of [[4, 3], [2, 1]]) MOVES.push([f, 0], [-f, 0], [0, f], [0, -f], [d, d], [-d, d], [d, -d], [-d, -d]);
  MOVES.push([1, 0], [-1, 0], [0, 1], [0, -1]);        // ちょん押し / a tap of the key

  /* 太さのある線分(1 発の動き)を マスに塗る */
  function paint(grid, val, add, gw, gh, ox, oy, x0, y0, x1, y1, R) {
    const l = Math.max(0, Math.ceil((Math.min(x0, x1) - R - ox) / CELL)), r = Math.min(gw - 1, Math.floor((Math.max(x0, x1) + R - ox) / CELL));
    const t = Math.max(0, Math.ceil((Math.min(y0, y1) - R - oy) / CELL)), b = Math.min(gh - 1, Math.floor((Math.max(y0, y1) + R - oy) / CELL));
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9, R2 = R * R;
    for (let j = t; j <= b; j++) for (let i = l; i <= r; i++) {
      const px = ox + i * CELL - x0, py = oy + j * CELL - y0;
      let u = (px * dx + py * dy) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const ex = px - dx * u, ey = py - dy * u, d2 = ex * ex + ey * ey;
      if (d2 < R2) { const k = j * gw + i; if (add) grid[k] += val * (1 - Math.sqrt(d2) / R); else grid[k] = val; }
    }
  }
  function paintLaser(grid, val, gw, gh, ox, oy, L, a, extra) {
    const c = D.math.cos(a), s = D.math.sin(a);
    paint(grid, val, false, gw, gh, ox, oy, L.x, L.y, L.x + c * L.len, L.y + s * L.len, L.w * 0.34 + D.PLAYER.hit + extra);
  }

  /* opt: layers = 何手先まで見るか, react = 出てから気づくまでの step, lazy = 考え直す間隔(どちらも人らしさ), margin = 余白 px, homeX/homeY = 好む場所 */
  function createBot(opt) {
    const o = Object.assign({ layers: 11, react: 0, margin: 0.8, homeX: null, homeY: 0.82, bomb: false, chase: true, lazy: 4 }, opt);
    const HW = o.layers * 4, G = HW * 2 + 1, N = G * G;
    const pool = new D.BulletPool(4096);
    const hard = [], cost = [], from = [];
    for (let k = 0; k <= o.layers * 2; k++) hard.push(new Uint8Array(N));
    for (let k = 0; k <= o.layers; k++) { cost.push(new Float32Array(N)); from.push(new Int8Array(N)); }
    const soft = new Float32Array(N);
    let plan = null, left = 0;
    const st = { open: 1, trapped: false, x0: 0 };

    function think(g) {
      const P = g.player, ox = P.x - HW * CELL, oy = P.y - HW * CELL, W = g.W, H = g.H, reach = HW * CELL + 40;
      pool.n = 0; const B = g.bullets, src = B.list, dst = pool.list;
      for (let i = 0; i < B.n; i++) {
        if (B.age[i] < o.react) continue;
        const dx = Math.abs(B.x[i] - P.x), dy = Math.abs(B.y[i] - P.y), far = reach + B.s[i] * o.layers * HOP + 30;
        if (dx > far || dy > far) continue;
        for (let k = 0; k < src.length; k++) dst[k][pool.n] = src[k][i];
        pool.n++;
      }
      const boss = g.boss, tx = o.homeX != null ? o.homeX * W : (o.chase && boss ? Math.max(50, Math.min(W - 50, boss.x)) : W / 2), ty = o.homeY * H;
      cost[0].fill(1e9); cost[0][HW * G + HW] = 0;
      hard[0].fill(0);
      const px = new Float64Array(pool.n), py = new Float64Array(pool.n);
      const m = D.PLAYER.hit + o.margin;
      let open = 0, free = 0, best = -1;
      for (let layer = 1; layer <= o.layers; layer++) {
        soft.fill(0);
        for (let half = 0; half < 2; half++) {
          const h = hard[(layer - 1) * 2 + half + 1]; h.fill(0);
          for (let s = 0; s < HOP / 2; s++) {
            const n0 = pool.n;
            for (let i = 0; i < n0; i++) { px[i] = pool.x[i]; py[i] = pool.y[i]; }
            pool.step(W, H, P.x, P.y, g.scripts, null);
            const same = pool.n === n0;
            for (let i = 0; i < pool.n; i++) {
              if (pool.age[i] < D.GRACE) continue;
              const x = pool.x[i], y = pool.y[i];
              if (Math.abs(x - P.x) > reach || Math.abs(y - P.y) > reach) continue;
              paint(h, 1, false, G, G, ox, oy, same ? (px[i] + x) / 2 : x, same ? (py[i] + y) / 2 : y, x, y, pool.r[i] + m);
              if (half && s) paint(soft, 1, true, G, G, ox, oy, x, y, x, y, pool.r[i] + 17);
            }
          }
          const T = ((layer - 1) * 2 + half + 1) * HOP / 2;
          for (const L of g.lasers) {
            const t = L.t + T; if (t < L.warn - 4 || t > L.warn + L.live + 2) continue;
            let mv = 0; for (let q = L.t + 1; q <= t; q++) if (q >= L.warn * 0.7) mv++;
            paintLaser(h, 1, G, G, ox, oy, L, L.a + L.av * mv, 2.5 + o.margin);
          }
          if (boss && boss.state !== 'break') paint(h, 1, false, G, G, ox, oy, boss.x, boss.y, boss.x, boss.y, boss.r + 6);
        }
        const c0 = cost[layer - 1], c1 = cost[layer], fr = from[layer], h1 = hard[layer * 2 - 1], h2 = hard[layer * 2];
        c1.fill(1e9); const lo = Math.max(0, HW - (layer - 1) * 4), hi = Math.min(G - 1, HW + (layer - 1) * 4);
        for (let j = lo; j <= hi; j++) for (let i = lo; i <= hi; i++) {
          const c = c0[j * G + i]; if (c >= 1e9) continue;
          for (let q = 0; q < MOVES.length; q++) {
            const a = i + MOVES[q][0], b = j + MOVES[q][1], k = b * G + a;
            if (h2[k]) continue;
            const X = ox + a * CELL, Y = oy + b * CELL;
            if (X < 10 || X > W - 10 || Y < 20 || Y > H - 14) continue;
            const mid = ((j + b) >> 1) * G + ((i + a) >> 1); if (h1[mid]) continue;
            const v = c + soft[k] * 3 + (q ? 0.12 : 0) + (q > 8 ? 0 : q ? 0.1 : 0) + (Math.abs(X - tx) * 0.004 + Math.abs(Y - ty) * 0.006);
            if (v < c1[k]) { c1[k] = v; fr[k] = q; }
          }
        }
      }
      const last = cost[o.layers]; let bc = 1e9;
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const X = ox + i * CELL, Y = oy + j * CELL;
        if (X < 10 || X > W - 10 || Y < 20 || Y > H - 14) continue;
        const a = Math.abs(i - HW), b = Math.abs(j - HW); if (Math.max(a, b) + Math.min(a, b) / 3 > HW) continue;
        free++; const k = j * G + i;
        if (last[k] < 1e9) { open++; if (last[k] < bc) { bc = last[k]; best = k; } }
      }
      st.open = free ? open / free : 0; st.trapped = best < 0;
      let L = o.layers;
      if (best < 0) {                                   // 出口なし:いちばん長く生きられる道を行く
        for (L = o.layers - 1; L > 0 && best < 0; L--) { bc = 1e9; for (let k = 0; k < N; k++) if (cost[L][k] < bc) { bc = cost[L][k]; best = k; } if (best >= 0) break; }
        if (best < 0) return MOVES[0];
      }
      let k = best, q = 0;
      for (; L > 0; L--) { q = from[L][k]; k -= MOVES[q][1] * G + MOVES[q][0]; }
      return MOVES[q];
    }
    return {
      stats: st,
      input(g) {
        if (left <= 0 || !plan) { plan = think(g); left = o.lazy; }
        left--;
        const fast = Math.abs(plan[0]) + Math.abs(plan[1]) > 2;
        return { mx: plan[0], my: plan[1], focus: !fast, shoot: true, bomb: o.bomb && (g.player.dying > 0 || false) };
      },
    };
  }
  return { createBot, paint, CELL };
});
