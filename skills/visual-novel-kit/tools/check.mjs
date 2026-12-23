#!/usr/bin/env node
/* visual-novel-kit / tools/check.mjs — 台本の検査。全部の分岐をたどる。依存なし(Node 18 以上)。MIT License.
   Usage: node tools/check.mjs [game/story.js] [--json] [--lang-optional]
   exit code: 0 = no errors, 1 = errors found, 2 = could not run */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), flag = f => args.includes(f);
const file = resolve(args.find(a => !a.startsWith('--')) || join(here, '../game/story.js'));
if (!existsSync(file)) { console.error('台本がない / story not found: ' + file); process.exit(2); }
const req = createRequire(import.meta.url), base = dirname(file), kit = existsSync(join(base, 'script.js')) ? base : join(here, '../game');
const P = req(join(kit, 'script.js')), A = req(join(kit, 'art.js')), SND = req(join(kit, 'sound.js'));

const raw = readFileSync(file, 'utf8'); let src = raw; const probs = [];
const add = (level, line, msg) => probs.push({ level, line, msg });
if (/\.js$/.test(file)) {   // window.VN_STORY = String.raw` … `; の中身だけを取り出す。行番号は元のまま
  const a = raw.indexOf('`'), b = raw.lastIndexOf('`');
  if (!/VN_STORY\s*=\s*String\.raw\s*`/.test(raw) || b <= a) { console.error('story.js は「window.VN_STORY = String.raw`」で始め「`;」で終える / story.js must wrap the text in String.raw`…`;'); process.exit(2); }
  src = '\n'.repeat(raw.slice(0, a).split('\n').length - 1) + raw.slice(a + 1, b);
  src.split('\n').forEach((l, i) => { if (l.includes('`') || l.includes('${')) add('error', i + 1, '台本の中に ` や ${ は書けない(ページが動かなくなる)/ ` and ${ break the page'); });
}
const S = P.parse(src); S.problems.forEach(p => add(p.level, p.line, p.msg));
const ops = S.ops, L = S.langs, INF = Infinity;

/* ---------- 1. 書いてあるものが全部あるか / static checks ---------- */
const used = { chars: new Set(), bgs: new Set(), songs: new Set(), ends: new Set(), vars: new Set(), faces: new Set(), read: new Set() };
const isFile = f => /^(https?:)?\/\//.test(f) ? null : existsSync(isAbsolute(f) ? f : join(base, f));
const image = (f, line, what) => { const r = isFile(f); if (r === null) add('warn', line, `外の URL の絵。つながらないと出ない / remote image: ${f}`); else if (!r) add('error', line, `絵のファイルがない(${what})/ image not found: ${f}`); else if (statSync(join(base, f)).size > 1.5e6) add('warn', line, `絵が大きい(1.5MB 超)。縮めると速い / large image: ${f}`); };
for (const [id, b] of Object.entries(S.bgs)) {
  if (b.file) image(b.file, b.line, '背景 ' + id); else if (b.draw && !A.SCENES.includes(b.draw)) add('error', b.line, `背景の部品「${b.draw}」はない。あるのは ${A.SCENES.join(' ')} / unknown scene part`);
  if (b.opt && b.opt.time && !A.TIMES.includes(b.opt.time)) add('error', b.line, `時間は ${A.TIMES.join(' ')} / unknown time: ${b.opt.time}`);
  if (!b.alt.filter(Boolean).length) add('warn', b.line, `背景「${id}」に alt がない(読み上げに使う)/ background has no alt text`);
}
for (const [k, f] of Object.entries(S.faces)) for (const x of [f.file, f.blink, f.talk]) if (x) image(x, f.line, k);
for (const [id, c] of Object.entries(S.chars)) if (c.look) {
  for (const [k, list] of [['hair', A.HAIRS], ['outfit', A.OUTFITS], ['type', ['f', 'm']]]) if (c.look[k] && !list.includes(c.look[k])) add('error', c.line, `${id} の ${k}=${c.look[k]} はない。あるのは ${list.join(' ')} / unknown ${k}`);
  for (const k of Object.keys(c.look)) if (!(k in A.LOOK)) add('error', c.line, `${id} の look に知らない項目 / unknown look option: ${k}`); else if (/color|skin|inner|accent|streak/i.test(k) && c.look[k] && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.look[k])) add('error', c.line, `${id} の ${k} は #rrggbb で / colour must be #rrggbb: ${c.look[k]}`);
}
for (const [id, s] of Object.entries(S.songs)) SND.lint(s).forEach(m => add('error', s.line, `曲「${id}」/ song: ${m}`));
const face = (who, f, line) => {
  if (!S.chars[who]) return add('error', line, `登場人物「${who}」を @char で決めていない / unknown character`); used.chars.add(who); if (!f) return; used.faces.add(who + '/' + f);
  if (S.faces[who + '/' + f]) return; if (!S.chars[who].look) return add('error', line, `無い絵:${who} の「${f}」に @face も look もない / no picture for this face`);
  if (!A.FACES.includes(f)) add('error', line, `無い絵:表情「${f}」。部品にあるのは ${A.FACES.join(' ')} / unknown face`);
};
const vr = (e, line) => { for (const v of e.names) { used.read.add(v); if (!(v in S.vars)) add('error', line, `決めていない変数「${v}」。@var ${v} 0 を足す / undefined variable`); } };
const vs = (s, line) => { used.vars.add(s.name); if (!(s.name in S.vars)) add('error', line, `決めていない変数「${s.name}」に代入 / assignment to undefined variable`); vr(s, line); };
const LIMIT = { ja: 80, zh: 80, ko: 100 };
const text = (a, line, max) => {
  if (a.length > L.length) add('error', line, `言語の数(${L.length})より「|」が多い / more "|" parts than @langs`);
  L.forEach((l, i) => { if (!a[i]) { if (!flag('--lang-optional')) add('warn', line, `${l} の文がない / missing ${l} text`); return; } const n = P.plain(a[i], {}).length, m = LIMIT[l] || 170; if (max && n > m) add('warn', line, `${l} の文が長い(${n} 字。目安 ${m})。2 行に分ける / long line`);
    for (const x of a[i].matchAll(/\{=\s*(\w*)\s*\}/g)) vr({ names: [x[1]] }, line); if ((a[i].match(/\{/g) || []).length !== (a[i].match(/\}/g) || []).length) add('error', line, '{ と } の数が合わない / unbalanced { }'); });
};
const SCREEN = S.screen; if (SCREEN.bg && !S.bgs[SCREEN.bg]) add('error', SCREEN.line, `@titlescreen の背景「${SCREEN.bg}」がない / unknown background`); if (SCREEN.char) face(SCREEN.char, SCREEN.face, SCREEN.line); used.bgs.add(SCREEN.bg);
const song = (id, line) => { if (!id) return; used.songs.add(id); if (!S.songs[id] && !SND.SONGS.includes(id)) add('error', line, `曲「${id}」がない。部品にあるのは ${SND.SONGS.join(' ')} / unknown song`); }; song(SCREEN.bgm, SCREEN.line);
for (const op of ops) {
  const n = op.line;
  if (op.t === 'say') { text(op.text, n, true); if (op.who) face(op.who, op.face, n); }
  if (op.t === 'bg') { used.bgs.add(op.id); if (!S.bgs[op.id]) add('error', n, `無い絵:背景「${op.id}」を @bg で決めていない / undefined background`); }
  if (op.t === 'show') face(op.who, op.face || 'normal', n);
  if (op.t === 'hide' && op.who !== 'all' && !S.chars[op.who]) add('error', n, `登場人物「${op.who}」がいない / unknown character`);
  if (op.t === 'bgm') song(op.id, n);
  if (op.t === 'se' && !SND.SES.includes(op.id)) add('error', n, `効果音「${op.id}」はない。あるのは ${SND.SES.join(' ')} / unknown effect`);
  if (op.t === 'amb' && op.id && !SND.AMBS.includes(op.id)) add('error', n, `環境音「${op.id}」はない。あるのは ${SND.AMBS.join(' ')} / unknown ambience`);
  if (op.t === 'jump' && !(op.to in S.labels)) add('error', n, `行き先の場面「${op.to}」がない / missing scene`);
  if (op.t === 'br') vr(op.cond, n);
  if (op.t === 'set') op.sets.forEach(s => vs(s, n));
  if (op.t === 'chapter') text(op.text, n);
  if (op.t === 'ending') { used.ends.add(op.id); if (!S.endings[op.id]) add('error', n, `結末「${op.id}」を最初に決めていない(@ending ${op.id} 名前)/ undefined ending`); }
  if (op.t === 'choice') for (const it of op.items) { text(it.text, it.line); if (it.to !== 'next' && !(it.to in S.labels)) add('error', it.line, `行き先の場面「${it.to}」がない / missing scene`); if (it.cond) vr(it.cond, it.line); it.sets.forEach(s => vs(s, it.line)); }
}
for (const v in S.vars) if (!used.read.has(v)) add('warn', S.vars[v].line, `変数「${v}」は、どの条件でも使われていない / variable never read`);
for (const b in S.bgs) if (!used.bgs.has(b)) add('warn', S.bgs[b].line, `使っていない背景「${b}」/ unused background`);
for (const c in S.chars) if (!used.chars.has(c)) add('warn', S.chars[c].line, `使っていない登場人物「${c}」/ unused character`);
for (const c in S.songs) if (!used.songs.has(c)) add('warn', S.songs[c].line, `使っていない曲「${c}」/ unused song`);

/* ---------- 2. 全部の分岐をたどる / explore every state (position + variables) ---------- */
const CAP = 200000, nodes = new Map(), list = []; let capped = false;
const len = op => P.plain(op.text[0], {}).length, key = (ip, v) => ip + '|' + JSON.stringify(v);
const node = (ip, v, from, pick) => { const k = key(ip, v); let n = nodes.get(k); if (!n) { if (list.length >= CAP) { capped = true; return null; } n = { ip, v, out: [], in: [], from, pick, end: null, st: from ? P.applyStage(from.st, ops[from.ip]) : P.newStage() }; nodes.set(k, n); list.push(n); } if (from) { from.out.push([n, pick]); n.in.push(from); } return n; };
const shows = new Set(), visited = new Set(), taken = new Map(); let fatal = !('start' in S.labels);
if (!fatal) {
  node(S.labels.start, P.initVars(S), null, null);
  for (let q = 0; q < list.length; q++) {
    const n = list[q], op = ops[n.ip];
    if (!op) { n.dead = '台本が結末なしで終わる / story runs out without @ending'; continue; }
    visited.add(n.ip); let v = n.v;
    if (op.t === 'show' && !shows.has(n.ip)) { shows.add(n.ip); const c = P.applyStage(n.st, op).chars, me = c.find(x => x.id === op.who), hit = c.find(x => x !== me && Math.abs(x.pos - me.pos) < 14); if (hit) add('warn', op.line, `${op.who} が ${hit.id} と同じ位置に重なる。前の人を @hide し忘れていないか / overlaps ${hit.id}; missing @hide?`); }
    if (op.t === 'say' && op.face && S.chars[op.who] && !n.st.chars.some(c => c.id === op.who)) add('warn', op.line, `${op.who} は舞台にいないので表情 [${op.face}] は見えない。先に @show / face has no effect, character is not on stage`);
    try {
      if (op.t === 'ending') { n.end = op.id; continue; }
      if (op.t === 'choice') {
        const open = op.items.map((it, i) => [it, i]).filter(([it]) => !it.cond || it.cond.fn(v));
        if (!open.length) { n.none = true; node(n.ip + 1, v, n); continue; }
        for (const [it, i] of open) { taken.set(it, true); const to = it.to === 'next' ? n.ip + 1 : S.labels[it.to]; if (to == null) n.broken = true; else node(to, P.assign(v, it.sets), n, { line: it.line, text: P.plain(it.text[0], v) }); } continue;
      }
      let to = n.ip + 1; if (op.t === 'set') v = P.assign(v, op.sets); if (op.t === 'jump') { to = S.labels[op.to]; if (to == null) { n.broken = true; continue; } } if (op.t === 'goto') to = op.ip; if (op.t === 'br' && !op.cond.fn(v)) to = op.no;
      node(to, v, n);
    } catch (e) { n.broken = true; add('error', op.line, '計算できない / cannot evaluate: ' + e.message); }
  }
}
const noneLines = new Set(list.filter(n => n.none).map(n => ops[n.ip].line)); noneLines.forEach(l => add('error', l, '選べる選択肢がひとつもない場合がある / no choice available in some states'));
const dead = new Set(list.filter(n => n.dead).map(n => n.from && ops[n.from.ip] ? ops[n.from.ip].line : 0)); dead.forEach(l => add('error', l, 'このあと @ending も @jump もなく台本が終わる / the story runs out here without @ending'));
// 結末から逆にたどり、どうやっても結末に着けない状態を見つける
const ok = new Set(list.filter(n => n.end || n.dead || n.broken)); { const st = [...ok]; while (st.length) for (const p of st.pop().in) if (!ok.has(p)) { ok.add(p); st.push(p); } }
if (!capped) { const stuck = new Map(); for (const n of list) if (!ok.has(n)) { const o = ops[n.ip]; if (o && o.scene && !stuck.has(o.scene)) stuck.set(o.scene, { line: o.line, n }); }
  for (const [sc, x] of stuck) add('error', x.line, `終わらない輪:場面「${sc}」に入ると、どう選んでも結末に着けない / endless loop, no ending reachable from here`); }
// 台詞も選択肢もない輪は画面が固まる
{ const color = new Map(); for (const s of list) { if (color.get(s)) continue; const st = [[s, 0]]; color.set(s, 1); while (st.length) { const t = st[st.length - 1], n = t[0], o = ops[n.ip], silent = o && !['say', 'choice', 'ending'].includes(o.t); const e = silent && n.out[t[1]++]; if (!e) { color.set(n, 2); st.pop(); continue; } const m = e[0], mo = ops[m.ip]; if (!mo || ['say', 'choice', 'ending'].includes(mo.t)) continue; const c = color.get(m); if (c === 1) add('error', mo.line, '台詞のない輪。画面が固まる / loop with no text; the game would hang'); else if (!c) { color.set(m, 1); st.push([m, 0]); } } } }
if (capped) add('warn', 0, `状態が ${CAP} を超えたので途中でやめた。輪の中で変数を増やし続けていないか / too many states; a loop may keep changing a variable`);

/* 場面ごとの表・結末ごとの表 / per-scene and per-ending tables */
const scenes = Object.keys(S.labels).map(id => { const a = S.labels[id], own = ops.map((o, i) => i).filter(i => ops[i].scene === id); return { id, line: own.length ? ops[own[0]].line : 0, lines: own.filter(i => ops[i].t === 'say').length, choices: own.filter(i => ops[i].t === 'choice').length, reached: !own.length ? list.some(n => n.ip === a) : own.some(i => visited.has(i)), missed: own.filter(i => !visited.has(i) && !['goto', 'nop'].includes(ops[i].t)).map(i => ops[i].line) }; });
if (!fatal && !capped) {
  for (const s of scenes) if (!s.reached) add('error', s.line, `行けない場面「${s.id}」/ unreachable scene`); else if (s.missed.length) add('warn', s.missed[0], `場面「${s.id}」に、どう選んでも通らない行がある(${s.missed.slice(0, 5).join(', ')} 行)/ lines never reached`);
  for (const o of ops) if (o.t === 'choice' && visited.has(ops.indexOf(o))) for (const it of o.items) if (!taken.get(it)) add('warn', it.line, `いつも隠れている選択肢「${it.text[0]}」/ choice is never available`);
}
// 結末までの道の数と、いちばん短い選び方(from は幅優先なので最短)
const topo = (() => { const deg = new Map(list.map(n => [n, n.in.length])), q = list.filter(n => !deg.get(n)), out = []; while (q.length) { const n = q.pop(); out.push(n); for (const [m] of n.out) { deg.set(m, deg.get(m) - 1); if (!deg.get(m)) q.push(m); } } return out.length === list.length ? out : null; })();
const ways = new Map(), mn = new Map(), mx = new Map(); if (topo && list.length) { ways.set(list[0], 1); mn.set(list[0], 0); mx.set(list[0], 0); for (const n of topo) { const o = ops[n.ip], c = o && o.t === 'say' ? len(o) : 0; for (const [m] of n.out) { ways.set(m, (ways.get(m) || 0) + (ways.get(n) || 0)); mn.set(m, Math.min(mn.has(m) ? mn.get(m) : INF, mn.get(n) + c)); mx.set(m, Math.max(mx.get(m) || 0, mx.get(n) + c)); } } }
const cpm = { ja: 400, zh: 400, ko: 500 }[L[0]] || 1100;
const ends = Object.keys(S.endings).map(id => {
  const hit = list.filter(n => n.end === id), route = []; let best = null; for (const n of hit) { let c = 0, p = n; while (p.from) { if (p.pick) c++; p = p.from; } if (!best || c < best.c) best = { n, c }; }
  if (best) { let p = best.n; while (p.from) { if (p.pick) route.unshift(p.pick); p = p.from; } }
  if (!hit.length && !fatal && !capped) add('error', S.endings[id].line, `到達できない結末「${id}」/ unreachable ending`);
  return { id, name: S.endings[id].name[0], reached: hit.length > 0, ways: topo ? hit.reduce((a, n) => a + (ways.get(n) || 0), 0) : null, chars: topo && hit.length ? [Math.min(...hit.map(n => mn.get(n))), Math.max(...hit.map(n => mx.get(n)))] : null, route };
});
if (!Object.keys(S.endings).length) add('error', 1, '結末がひとつも決められていない / no endings defined');

/* ---------- 3. 結果 / report ---------- */
const seen = new Set(), out = probs.filter(p => { const k = p.level + p.line + p.msg; return !seen.has(k) && seen.add(k); }).sort((a, b) => (a.level > b.level) - (a.level < b.level) || a.line - b.line);
const E = out.filter(p => p.level === 'error').length, W = out.length - E;
if (flag('--json')) console.log(JSON.stringify({ file, errors: E, warnings: W, problems: out, scenes, endings: ends, states: list.length }, null, 1));
else {
  const w = s => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f || /[…「」]/.test(c) ? 2 : 1), 0), pad = (s, n) => s + ' '.repeat(Math.max(0, n - w(s)));
  const table = (h, rows) => { const W = h.map((x, i) => Math.max(w(x), ...rows.map(r => w(r[i])))); const f = r => r.map((c, i) => pad(String(c), W[i])).join('  ').trimEnd(); console.log(f(h)); console.log(W.map(n => '-'.repeat(n)).join('  ')); rows.forEach(r => console.log(f(r))); console.log(''); };
  console.log(`\n■ 台本 / story: ${S.title[0]}  (${file})\n`);
  table(['場面 scene', '行 line', '台詞 lines', '選択 menus', '行ける reachable'], scenes.map(s => [s.id, s.line, s.lines, s.choices, s.reached ? 'yes' : 'NO']));
  table(['結末 ending', '名前 name', '着ける reachable', '道の数 routes', '読む字数 chars', '目安の分 min'], ends.map(e => [e.id, e.name, e.reached ? 'yes' : 'NO', e.ways == null ? '(輪あり loop)' : e.ways, e.chars ? e.chars.join('–') : '-', e.chars ? e.chars.map(c => (c / cpm).toFixed(1)).join('–') : '-']));
  console.log('■ 結末への選び方(いちばん短い例)/ shortest route to each ending'); ends.forEach(e => console.log(`  ${e.id}: ${e.reached ? e.route.map(r => r.text).join(' → ') || '(選択なし / no choices)' : '着けない / unreachable'}`)); console.log('');
  if (out.length) table(['種類 level', '行 line', '内容 message'], out.map(p => [p.level === 'error' ? 'ERROR' : 'warn', p.line || '-', p.msg]));
  console.log(`${E ? '✗ 誤り' : '✓ 誤り'} ${E} 件・注意 ${W} 件 / ${E} errors, ${W} warnings (${list.length} states explored)\n`);
}
process.exit(E ? 1 : 0);
