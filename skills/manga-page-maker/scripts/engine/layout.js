// コマ割り。ブラウザでも Node でも動く純粋な計算だけ。
// 座標は「読み始めの側」を左(u=0)として計算し、右開き(rtl)では最後に左右を反転する。
// 単位:紙の本は 1 = 0.1mm、Webtoon は 1 = 1px。原点は仕上がり(断裁後)の左上。

export const SIZES = {
  b5:      { w: 1820, h: 2570, bleed: 30, margin: [115, 100, 115, 100], text: 43, minText: 25, line: 7, rowGap: 60, cellGap: 34, tone: 6.2, unit: 'mm' },
  a5:      { w: 1480, h: 2100, bleed: 30, margin: [95, 85, 95, 85], text: 35, minText: 24, line: 7, rowGap: 50, cellGap: 28, tone: 5.6, unit: 'mm' },
  b6:      { w: 1280, h: 1820, bleed: 30, margin: [85, 75, 85, 75], text: 32, minText: 23, line: 6, rowGap: 44, cellGap: 25, tone: 5.2, unit: 'mm' },
  us:      { w: 1683, h: 2604, bleed: 32, margin: [110, 95, 110, 95], text: 39, minText: 25, line: 7, rowGap: 42, cellGap: 34, tone: 6.0, unit: 'mm' },
  yonkoma: { w: 1000, h: 2830, bleed: 30, margin: [60, 60, 60, 60], text: 40, minText: 26, line: 7, rowGap: 34, cellGap: 20, tone: 5.6, unit: 'mm' },
  webtoon: { w: 800,  h: 0,    bleed: 0,  margin: [0, 0, 0, 0], text: 33, minText: 22, line: 4, rowGap: 0, cellGap: 0, tone: 5, unit: 'px' },
};

// rows: 上から。cells: 読む順(右開きなら右から)。h / w は比。
// 行の slant = その行の下の線の傾き(＋で読み終わり側が下がる)。セルの slant = そのセルの終わり側の線の傾き(＋で上が読み終わり側へ倒れる)。
// bleed = 紙の端まで広げる辺(top / bottom / start / end)。
const all = ['top', 'bottom', 'start', 'end'];
export const LAYOUTS = {
  'splash':        { n: 1, ja: '一枚絵。登場・決めの一瞬・章の始まり', en: 'Full page. Entrance, decisive moment, chapter opening', rows: [{ cells: [{ bleed: all }] }] },
  'two-reveal':    { n: 2, ja: '間を置いてから見せる(上は静か、下で見せる)', en: 'Pause, then reveal', rows: [{ h: 0.62, cells: [{}] }, { h: 1.6, cells: [{ bleed: ['bottom', 'start', 'end'] }] }] },
  'three-steps':   { n: 3, ja: '横長 3 段。静かな時間・風景・余韻', en: 'Three wide rows. Quiet time, scenery, afterglow', rows: [{ h: 1, cells: [{}] }, { h: 1, cells: [{}] }, { h: 1.15, cells: [{}] }] },
  'three-hit':     { n: 3, ja: '小さく 2 つ溜めて、大ゴマで当てる', en: 'Two small beats, one big hit', rows: [{ h: 0.8, slant: 0.05, cells: [{ w: 1.25, slant: 0.1 }, { w: 1 }] }, { h: 1.7, cells: [{ bleed: ['bottom', 'start', 'end'] }] }] },
  'four-intro':    { n: 4, ja: '場所 → 人 → 物 → 事件。話の始まり', en: 'Place, person, object, incident. Story opening', rows: [{ h: 1, slant: 0.0, cells: [{ bleed: ['top', 'start', 'end'] }] }, { h: 1.12, slant: -0.045, cells: [{ w: 1.45, slant: 0.14 }, { w: 1 }] }, { h: 1.02, cells: [{ bleed: ['bottom', 'start', 'end'] }] }] },
  'four-calm':     { n: 4, ja: '2・2 の段(縦の線をずらす)。ふつうの会話', en: 'Two over two, staggered. Ordinary talk', rows: [{ cells: [{ w: 1.3 }, { w: 1 }] }, { cells: [{ w: 1 }, { w: 1.4 }] }] },
  'four-chase':    { n: 4, ja: '全部斜め。追う・走る・戦う', en: 'All slanted. Chase, run, fight', rows: [{ h: 1, slant: 0.08, cells: [{ w: 1, bleed: ['top', 'start', 'end'] }] }, { h: 0.95, slant: -0.07, cells: [{ w: 1, slant: 0.2 }, { w: 1.2 }] }, { h: 1.15, cells: [{ bleed: ['bottom', 'start', 'end'] }] }] },
  'five-standard': { n: 5, ja: '迷ったらこれ。横長 1 → 2 → 2', en: 'The default. One wide, two, two', rows: [{ h: 1, cells: [{}] }, { h: 1, cells: [{ w: 1.35 }, { w: 1 }] }, { h: 1.05, cells: [{ w: 1 }, { w: 1.3 }] }] },
  'five-build':    { n: 5, ja: '小さいコマを刻んで緊張を上げ、最後に大きく', en: 'Short beats that build to a large last panel', rows: [{ h: 0.8, cells: [{ w: 1 }, { w: 1.15 }] }, { h: 0.62, slant: 0.04, cells: [{ w: 1.3, slant: 0.08 }, { w: 1 }] }, { h: 1.45, cells: [{ bleed: ['bottom', 'start', 'end'] }] }] },
  'six-talk':      { n: 6, ja: '2・2・2(縦の線を毎段ずらす)。長い会話', en: 'Three staggered rows of two. Long dialogue', rows: [{ cells: [{ w: 1.3 }, { w: 1 }] }, { cells: [{ w: 1 }, { w: 1.25 }] }, { cells: [{ w: 1.45 }, { w: 1 }] }] },
  'pillar-start':  { n: 4, ja: '読み始めの側に縦長 1 本 + 3 段。人物の全身を見せる(ぶち抜きに向く)', en: 'A tall panel first, then a stack of three. Show a full figure', rows: [{ cells: [{ w: 0.95, bleed: ['top', 'bottom', 'start'] }, { w: 1.2, rows: [{ h: 1, cells: [{}] }, { h: 0.8, cells: [{}] }, { h: 1.1, cells: [{}] }] }] }] },
  'three-warm':    { n: 3, ja: '見せる → 反応 → 余韻の大ゴマ。オチと締め', en: 'Show, react, large closing panel. Punchline and ending', rows: [{ h: 1.15, cells: [{}] }, { h: 0.72, slant: 0.03, cells: [{}] }, { h: 1.2, cells: [{ bleed: ['bottom', 'start', 'end'] }] }] },
  'four-punch':    { n: 4, ja: '見せる → 小さい反応 2 つ → 余韻の大ゴマ。オチのページ', en: 'Show, two small reactions, large closing panel. Punchline page', rows: [{ h: 1.12, cells: [{}] }, { h: 0.66, slant: -0.035, cells: [{ w: 1, slant: 0.1 }, { w: 1.12 }] }, { h: 1.12, cells: [{ bleed: ['bottom', 'start', 'end'] }] }] },
  'spread-clash':  { n: 5, spread: true, ja: '見開き。上段ぶち抜きの対決 + 下段は各ページ 2 コマ', en: 'Double page. A clash across the top, two panels per page below', rows: [{ h: 1.18, slant: 0, cells: [{ bleed: ['top', 'start', 'end'] }] }, { h: 1, cells: [{ w: 1, fold: true, rows: [{ cells: [{ w: 1.15, slant: 0.1 }, { w: 1 }] }] }, { w: 1, rows: [{ cells: [{ w: 1, slant: 0.1 }, { w: 1.15 }] }] }] }] },
  'spread-vista':  { n: 3, spread: true, ja: '見開き 1 枚絵 + 重ねた小コマ 2 つ。世界を見せる', en: 'Double page vista with two inset panels', rows: [{ cells: [{ bleed: all, inset: [{ at: [0.04, 0.7, 0.18, 0.25] }, { at: [0.78, 0.7, 0.18, 0.25] }] }] }] },
  'yonkoma':       { n: 4, ja: '4 コマ。起・承・転・結', en: 'Four-panel gag: setup, follow, turn, punchline', rows: [{ cells: [{}] }, { cells: [{}] }, { cells: [{}] }, { cells: [{}] }] },
};
export const DEFAULT_BY_COUNT = { 1: 'splash', 2: 'two-reveal', 3: 'three-hit', 4: 'four-intro', 5: 'five-standard', 6: 'six-talk' };

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
export const bbox = p => { const x = p.map(q => q[0]), y = p.map(q => q[1]); const x0 = Math.min(...x), y0 = Math.min(...y); return { x: x0, y: y0, w: Math.max(...x) - x0, h: Math.max(...y) - y0 }; };
export const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
// 凸多角形どうしの重なり(Sutherland–Hodgman)
export function clip(sub, clipper) {
  let out = sub; const cx = clipper.reduce((s, p) => s + p[0], 0) / clipper.length, cy = clipper.reduce((s, p) => s + p[1], 0) / clipper.length;
  for (let i = 0; i < clipper.length && out.length; i++) {
    const a = clipper[i], b = clipper[(i + 1) % clipper.length];
    const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const s = Math.sign(side([cx, cy])) || 1, inp = out; out = [];
    inp.forEach((p, k) => { const q = inp[(k + 1) % inp.length], dp = side(p) * s, dq = side(q) * s; if (dp >= 0) out.push(p); if (dp * dq < 0) out.push(lerp(p, q, dp / (dp - dq))); });
  }
  return out;
}
function meet(p, d, q, e) { const k = d[0] * e[1] - d[1] * e[0]; if (Math.abs(k) < 1e-9) return q; const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / k; return [p[0] + d[0] * t, p[1] + d[1] * t]; }
// 四角形 [始上, 終上, 終下, 始下] の各辺 [上, 終, 下, 始] を内側へ ins だけ寄せる(負なら外へ)
export function insetQuad(q, ins) {
  const L = q.map((a, i) => { const b = q[(i + 1) % 4], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, n = [-d[1] / l, d[0] / l]; return { p: [a[0] + n[0] * ins[i], a[1] + n[1] * ins[i]], d }; });
  return [0, 1, 2, 3].map(i => meet(L[(i + 3) % 4].p, L[(i + 3) % 4].d, L[i].p, L[i].d));
}

export function solveLayout(spec, size, { rtl, spread, rowGap, cellGap }) {
  const W = size.w * (spread ? 2 : 1), H = size.h, [mt, me, mb, ms] = size.margin, B = size.bleed;
  const RG = rowGap ?? size.rowGap, CG = cellGap ?? size.cellGap;
  const out = [], notes = [];
  const head = spec.head || 0;                                     // 題の帯(4 コマなど)
  const root = [[ms, mt + head], [W - me, mt + head], [W - me, H - mb], [ms, H - mb]];
  const edges = { t: 'out', e: 'out', b: 'out', s: 'out' };
  const offs = (e, side, bleed) => e === 'out' ? (bleed ? -({ t: mt + head, e: me, b: mb, s: ms }[side] + B) : 0) : e === 'row' ? RG / 2 : e === 'fold' ? size.margin[1] * 0.62 : CG / 2;
  const leaf = (q, ed, cell) => {
    const bl = new Set(cell.bleed === true ? all : cell.bleed || []);
    const name = { t: 'top', e: 'end', b: 'bottom', s: 'start' };
    for (const k of 'tebs') if (bl.has(name[k]) && ed[k] !== 'out') notes.push(`bleed:${name[k]}`);
    const poly = insetQuad(q, ['t', 'e', 'b', 's'].map(k => offs(ed[k], k, bl.has(name[k]))));
    const id = out.push({ poly, bleed: [...bl].filter(b => ed[Object.keys(name).find(k => name[k] === b)] === 'out') }) - 1;
    for (const ins of cell.inset || []) { const b = { x: ms, y: mt, w: W - ms - me, h: H - mt - mb }, [x, y, w, h] = ins.at; const X = b.x + x * b.w, Y = b.y + y * b.h, w2 = w * b.w, h2 = h * b.h; out.push({ poly: [[X, Y], [X + w2, Y], [X + w2, Y + h2], [X, Y + h2]], insetOf: id, bleed: [] }); }
  };
  const doCell = (q, ed, cell) => cell.rows ? doRows(q, ed, cell.rows) : cell.cells ? doCells(q, ed, cell.cells) : leaf(q, ed, cell);
  function doRows(q, ed, rows) {
    const T = rows.reduce((s, r) => s + (r.h || 1), 0); let acc = 0, pl = 0, pr = 0;
    rows.forEach((r, i) => {
      acc += (r.h || 1) / T; const last = i === rows.length - 1, sl = last ? 0 : (r.slant || 0);
      const nl = last ? 1 : acc - sl / 2, nr = last ? 1 : acc + sl / 2;
      const sub = [lerp(q[0], q[3], pl), lerp(q[1], q[2], pr), lerp(q[1], q[2], nr), lerp(q[0], q[3], nl)];
      const ed2 = { ...ed, t: i ? 'row' : ed.t, b: last ? ed.b : 'row' };
      const cells = (r.cells || [{}]).map(c => r.bleed ? { bleed: r.bleed, ...c } : c);
      doCells(sub, ed2, cells); pl = nl; pr = nr;
    });
  }
  function doCells(q, ed, cells) {
    const T = cells.reduce((s, c) => s + (c.w || 1), 0); let acc = 0, pt = 0, pb = 0, prevFold = false;
    cells.forEach((c, i) => {
      acc += (c.w || 1) / T; const last = i === cells.length - 1, sl = last ? 0 : (c.slant || 0);
      const nt = last ? 1 : acc + sl / 2, nb = last ? 1 : acc - sl / 2;
      const sub = [lerp(q[0], q[1], pt), lerp(q[0], q[1], nt), lerp(q[3], q[2], nb), lerp(q[3], q[2], pb)];
      doCell(sub, { ...ed, s: i ? (prevFold ? 'fold' : 'cell') : ed.s, e: last ? ed.e : (c.fold ? 'fold' : 'cell') }, c); pt = nt; pb = nb; prevFold = !!c.fold;
    });
  }
  if (spec.free) for (const f of spec.free) {                      // 自由配置:ページの余白の内側を 0〜1 とする。x は読み始めの側から
    const X = x => ms + x * (W - ms - me), Y = y => mt + y * (H - mt - mb);
    const poly = f.poly ? f.poly.map(([x, y]) => [X(x), Y(y)]) : (([x, y, w, h]) => [[X(x), Y(y)], [X(x + w), Y(y)], [X(x + w), Y(y + h)], [X(x), Y(y + h)]])(f.at);
    out.push({ poly, bleed: [], free: true, insetOf: f.insetOf });
  } else doRows(root, edges, spec.rows || [{ cells: spec.cells || [{}] }]);
  if (rtl) for (const p of out) p.poly = p.poly.length === 4 ? [1, 0, 3, 2].map(i => [W - p.poly[i][0], p.poly[i][1]]) : p.poly.map(([x, y]) => [W - x, y]).reverse();
  return { W, H, panels: out, notes };
}

// 目が進む順を、コマの場所だけから推定する(段 → 列の再帰)。迷う所は amb に入れる
export function guessOrder(boxes, rtl) {
  const amb = [];
  const rec = ids => {
    if (ids.length < 2) return ids;
    const cut = axis => {                                          // 切れ目(どのコマも横切らない線)で分ける
      const lo = i => axis === 'y' ? boxes[i].y : boxes[i].x, hi = i => axis === 'y' ? boxes[i].y + boxes[i].h : boxes[i].x + boxes[i].w;
      const ext = i => axis === 'y' ? boxes[i].h : boxes[i].w;
      const s = [...ids].sort((a, b) => lo(a) - lo(b)), groups = [[s[0]]]; let end = hi(s[0]);
      for (const i of s.slice(1)) { if (lo(i) > end - Math.min(ext(i), 400) * 0.16) groups.push([i]); else groups.at(-1).push(i); end = Math.max(end, hi(i)); }
      return groups;
    };
    const ys = cut('y'), xs = cut('x');
    if (ys.length > 1) {
      if (xs.length > 1) amb.push(ids);                            // 縦にも横にも切れる = 十字
      return ys.flatMap(rec);
    }
    if (xs.length > 1) return (rtl ? xs.reverse() : xs).flatMap(rec);
    amb.push(ids);
    return [...ids].sort((a, b) => (boxes[a].y - boxes[b].y) || (rtl ? boxes[b].x - boxes[a].x : boxes[a].x - boxes[b].x));
  };
  return { order: rec(boxes.map((_, i) => i)), amb };
}
