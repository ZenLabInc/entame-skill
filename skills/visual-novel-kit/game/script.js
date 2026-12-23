/* visual-novel-kit / script.js — 台本を読む部分。画面にも検査にも同じものを使う。MIT License.
   Parses the story text. Shared by the player (browser) and the checker (Node). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VNScript = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 条件と計算 / expressions ----------
     数・"文字"・変数・+ - * / %・== != > >= < <=・and or not・( )。eval は使わない */
  function compile(src) {
    const tk = []; const re = /\s*(?:(\d+(?:\.\d+)?)|"([^"]*)"|([A-Za-z_]\w*)|(==|!=|>=|<=|&&|\|\||[-+*/%()<>!]))/y;
    let i = 0; src = src.trim();
    while (i < src.length) {
      re.lastIndex = i; const m = re.exec(src); if (!m) throw new Error('読めない式 / bad expression: ' + src);
      i = re.lastIndex;
      if (m[1] != null) tk.push(['n', +m[1]]); else if (m[2] != null) tk.push(['n', m[2]]);
      else if (m[3]) { const w = m[3]; tk.push(w === 'true' ? ['n', true] : w === 'false' ? ['n', false] : ({ and: 1, or: 1, not: 1 })[w] ? ['o', { and: '&&', or: '||', not: '!' }[w]] : ['v', w]); }
      else tk.push(['o', m[4]]);
    }
    const names = tk.filter(t => t[0] === 'v').map(t => t[1]);
    const P = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
    const F = { '||': (a, b) => a || b, '&&': (a, b) => a && b, '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b };
    let p = 0; const bad = () => { throw new Error('読めない式 / bad expression: ' + src); };
    function atom() {
      const t = tk[p++] || bad();
      if (t[0] === 'n') return () => t[1];
      if (t[0] === 'v') return v => v[t[1]];
      if (t[1] === '(') { const e = bin(0); if (!tk[p] || tk[p++][1] !== ')') bad(); return e; }
      if (t[1] === '!') { const e = bin(2); return v => !e(v); }
      if (t[1] === '-') { const e = atom(); return v => -e(v); }
      bad();
    }
    function bin(min) { let l = atom(); while (tk[p] && tk[p][0] === 'o' && P[tk[p][1]] > min) { const op = tk[p++][1], r = bin(P[op]), a = l; l = v => F[op](a(v), r(v)); } return l; }
    const fn = bin(0); if (p < tk.length) bad();
    return { fn, names, src };
  }
  function compileSet(src) {
    const m = /^\s*([A-Za-z_]\w*)\s*(=|\+=|-=)\s*(.+)$/.exec(src); if (!m || /^=/.test(m[3])) throw new Error('代入は「名前 = 式」「名前 += 式」/ bad assignment: ' + src);
    const e = compile(m[3]); return { name: m[1], op: m[2], fn: e.fn, names: e.names, src };
  }
  const assign = (vars, sets) => { const v = Object.assign({}, vars); for (const s of sets) { const x = s.fn(v); v[s.name] = s.op === '=' ? x : s.op === '+=' ? v[s.name] + x : v[s.name] - x; } return v; };

  /* ---------- 行を分ける / splitting ---------- */
  function split(s, ch) {   // { } と " " の中は分けない
    const out = []; let d = 0, q = false, cur = '';
    for (const c of s) { if (c === '"') q = !q; if (!q) { if (c === '{') d++; if (c === '}') d--; } if (c === ch && d <= 0 && !q) { out.push(cur.trim()); cur = ''; } else cur += c; }
    out.push(cur.trim()); return out;
  }
  const splitText = s => { const out = []; let d = 0, cur = ''; for (const c of s) { if (c === '{') d++; if (c === '}') d--; if (c === '|' && d <= 0) { out.push(cur.trim()); cur = ''; } else cur += c; } out.push(cur.trim()); return out; };
  function opts(s) {        // name=value name="a b" を取り出し、残りの文字と分ける
    const o = {}; const rest = s.replace(/(?:^|\s)([a-z]+)=(?:"([^"]*)"|(\S+))/g, (_, k, a, b) => { o[k] = a != null ? a : b; return ''; });
    return [o, rest.trim()];
  }
  const kv = s => { const w = s.trim().split(/\s+/), o = {}; for (const x of w) { const i = x.indexOf('='); if (i > 0) { const v = x.slice(i + 1).replace(/_/g, ' '); o[x.slice(0, i)] = /^-?\d+(\.\d+)?$/.test(v) ? +v : v; } } return o; };
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

  /* 文字の中の印 / inline marks:{漢字|かんじ} {^傍点} {w0.5} {=変数} → 部品の配列 */
  function inline(text, vars) {
    const out = []; let last = 0; const re = /\{([^{}]*)\}/g; let m;
    const push = s => { if (s) out.push({ t: 'text', s }); };
    while ((m = re.exec(text))) {
      push(text.slice(last, m.index)); last = re.lastIndex; const b = m[1];
      if (/^w\d*\.?\d+$/.test(b)) out.push({ t: 'wait', s: +b.slice(1) });
      else if (b[0] === '^') out.push({ t: 'dot', s: b.slice(1) });
      else if (b[0] === '=') push(String((vars || {})[b.slice(1).trim()]));
      else if (b.includes('|')) { const i = b.indexOf('|'); out.push({ t: 'ruby', s: b.slice(0, i), r: b.slice(i + 1) }); }
      else push(m[0]);
    }
    push(text.slice(last)); return out;
  }
  const plain = (text, vars) => inline(text || '', vars).filter(p => p.t !== 'wait').map(p => p.s).join('');

  const FX_BG = ['fade', 'cut', 'wipe', 'iris', 'black', 'white'], FX_CH = ['fade', 'slide', 'cut'], WEATHER = ['none', 'rain', 'snow', 'petals'];

  function parse(src) {
    const S = { title: ['Untitled'], langs: ['ja'], id: '', theme: 'paper', screen: {}, chars: {}, bgs: {}, faces: {}, vars: {}, songs: {}, endings: {}, ops: [], labels: {}, problems: [], hash: hash(src) };
    const bad = (line, msg, level) => S.problems.push({ line, level: level || 'error', msg });
    const ifs = []; let last = null, cur = null, alias = {};
    const add = (op, line) => { op.line = line; op.scene = cur; S.ops.push(op); return op; };
    const tr = (line, a) => ({ line, a });
    const lines = src.replace(/\r/g, '').split('\n');
    lines.forEach((raw, i) => {
      const n = i + 1, s = raw.trim();
      if (!s || s.startsWith('//')) return;
      try {
        if (s[0] === '|') {   // 上の行の次の言語 / next language of the line above
          if (!last) return bad(n, '「|」の行の上に、訳す文字がない / "|" line has nothing above it to translate');
          last.a.push(...splitText(s.slice(1))); return;
        }
        if (s.startsWith('==')) {
          const id = s.replace(/^=+\s*|\s*=+$/g, ''); last = null;
          if (!/^\w+$/.test(id)) return bad(n, `場面の名前は英数字と _ だけ / scene names use letters, digits and _ : ${id}`);
          if (id in S.labels) return bad(n, `場面「${id}」が 2 つある / duplicate scene: ${id}`);
          if (ifs.length) bad(n, '@if が @end で閉じないまま場面が変わった / @if not closed before new scene');
          S.labels[id] = S.ops.length; cur = id; return;
        }
        if (s[0] === '*') return choice(s.slice(1).trim(), n);
        if (s[0] === '@') return command(s.slice(1), n);
        // 台詞か地の文 / speech or narration
        const m = /^([^\s::()\[\]「」、。]+)(?:[((]([^))]*)[))])?(?:\[(\w+)\])?\s*[::]\s*(.+)$/.exec(s), who = m && (S.chars[m[1]] ? m[1] : alias[m[1]]);
        if (m && !who && (/^[a-z_]\w*$/.test(m[1]) || m[3])) bad(n, `「${m[1]}」という登場人物はいない。@char で決める / unknown character: ${m[1]}`);
        const a = splitText(who ? m[4] : s), op = add({ t: 'say', who: who || '', as: who && m[2] ? splitText(m[2]) : null, face: who ? m[3] || '' : '', text: a }, n);
        last = tr(n, op.text);
      } catch (e) { bad(n, e.message); }
    });
    if (ifs.length) bad(ifs[ifs.length - 1].n, '@if が @end で閉じていない / @if without @end');

    function choice(s, n) {
      const k = s.lastIndexOf('->'); if (k < 0) return bad(n, '選択肢には「-> 場面名」が要る(続けるなら -> next)/ a choice needs "-> scene" (or "-> next")');
      const parts = split(s.slice(k + 2), ';'), it = { text: splitText(s.slice(0, k).trim()), to: parts.shift(), sets: [], cond: null, line: n };
      for (const p of parts) if (p) { if (/^if\s/.test(p)) it.cond = compile(p.slice(3)); else it.sets.push(compileSet(p)); }
      const prev = S.ops[S.ops.length - 1];
      const op = prev && prev.t === 'choice' && prev.open && prev.scene === cur ? prev : add({ t: 'choice', items: [], open: true }, n);
      op.items.push(it); last = tr(n, it.text);
    }
    function command(s, n) {
      const m = /^(\w+)\s*(.*)$/.exec(s); if (!m) return bad(n, '読めない命令 / bad command');
      const c = m[1], arg = m[2].replace(/\s+\/\/.*$/, ''), w = arg.split(/\s+/).filter(Boolean); last = null;
      const [o, rest] = opts(arg);
      const def = (box, id, v) => { if (!/^\w+$/.test(id || '')) return bad(n, `名前は英数字と _ だけ / ids use letters, digits and _ : ${id}`); if (box[id]) bad(n, `「${id}」を 2 回決めている / defined twice: ${id}`); v.line = n; box[id] = v; };
      const head = r => { const k = r.search(/\s/); return k < 0 ? [r, ''] : [r.slice(0, k), r.slice(k + 1).trim()]; };
      switch (c) {
        // --- 最初に書く決めごと / definitions
        case 'title': S.title = splitText(arg); last = tr(n, S.title); return;
        case 'langs': S.langs = w; return;
        case 'id': S.id = arg; return;
        case 'theme': S.theme = arg; return;
        case 'titlescreen': S.screen = o; S.screen.line = n; return;
        case 'char': { const [id, nm] = head(rest), a = splitText(nm || id); def(S.chars, id, { name: a, color: o.color || '#5b6b9a', look: o.look != null ? kv(o.look) : null }); a.forEach(x => { alias[x] = id; }); last = tr(n, a); return; }
        case 'bg': if (o.draw || o.file || o.color) { const d = (o.draw || '').split(/\s+/); def(S.bgs, w[0], { draw: d[0], opt: kv(o.draw || ''), file: o.file, color: o.color, cg: o.cg === '1', alt: splitText(o.alt || '') }); return; } break;
        case 'face': { const k = w[0] + '/' + w[1]; if (!S.chars[w[0]]) bad(n, `@face の「${w[0]}」がいない / unknown character: ${w[0]}`); if (!o.file) return bad(n, '@face には file= が要る / @face needs file='); S.faces[k] = { file: o.file, blink: o.blink, talk: o.talk, line: n }; return; }
        case 'var': { const e = compile(arg.replace(/^\w+\s*=?\s*/, '') || '0'); def(S.vars, w[0], { value: e.fn({}) }); return; }
        case 'ending': if (rest.includes(' ')) { const [id, nm] = head(rest), a = splitText(nm); def(S.endings, id, { name: a, hint: splitText(o.hint || '') }); last = tr(n, a); return; } add({ t: 'ending', id: w[0] }, n); return;
        case 'song': def(S.songs, w[0], Object.assign({ bpm: 90, inst: 'bell' }, o)); return;
        // --- 舞台 / stage
        case 'show': { const op = { t: 'show', who: w[0], face: '', pos: null, fx: 'fade' }; for (const x of w.slice(1)) { const P = { left: 24, center: 50, right: 76 }; if (x in P) op.pos = P[x]; else if (/^\d+$/.test(x)) op.pos = +x; else if (FX_CH.includes(x)) op.fx = x; else op.face = x; } add(op, n); return; }
        case 'hide': add({ t: 'hide', who: w[0] || 'all', fx: w[1] || 'fade' }, n); return;
        case 'shake': add({ t: 'shake', power: w[0] === 'big' ? 2 : 1 }, n); return;
        case 'flash': add({ t: 'flash' }, n); return;
        case 'fade': add({ t: 'fade', out: w[0] !== 'in', color: w[1] || 'black' }, n); return;
        case 'wait': add({ t: 'wait', sec: +w[0] || 1 }, n); return;
        case 'weather': if (!WEATHER.includes(w[0])) bad(n, `天気は ${WEATHER.join(' / ')} だけ / unknown weather: ${w[0]}`); add({ t: 'weather', id: w[0] }, n); return;
        case 'bgm': add({ t: 'bgm', id: w[0] === 'stop' ? '' : w[0] }, n); return;
        case 'amb': add({ t: 'amb', id: w[0] === 'stop' ? '' : w[0] }, n); return;
        case 'se': add({ t: 'se', id: w[0] }, n); return;
        case 'chapter': { const op = add({ t: 'chapter', text: splitText(arg) }, n); last = tr(n, op.text); return; }
        // --- 流れ / flow
        case 'set': add({ t: 'set', sets: split(arg, ';').filter(Boolean).map(compileSet) }, n); return;
        case 'jump': add({ t: 'jump', to: w[0] }, n); return;
        case 'if': { const k = arg.indexOf('->'); if (k >= 0) { add({ t: 'br', cond: compile(arg.slice(0, k)), no: S.ops.length + 2 }, n); add({ t: 'jump', to: arg.slice(k + 2).trim() }, n); return; } ifs.push({ n, br: add({ t: 'br', cond: compile(arg), no: -1 }, n), outs: [] }); return; }
        case 'elif': case 'else': { const f = ifs[ifs.length - 1]; if (!f || !f.br) return bad(n, `@if のない @${c} / @${c} without @if`); f.outs.push(add({ t: 'goto', ip: -1 }, n)); f.br.no = S.ops.length; f.br = c === 'elif' ? add({ t: 'br', cond: compile(arg), no: -1 }, n) : null; return; }
        case 'end': { const f = ifs.pop(); if (!f) return bad(n, '@if のない @end / @end without @if'); if (f.br) f.br.no = S.ops.length; f.outs.forEach(g => { g.ip = S.ops.length; }); add({ t: 'nop' }, n); return; }
      }
      if (c === 'bg') { const op = { t: 'bg', id: w[0], fx: 'fade', sec: .8 }; for (const x of w.slice(1)) { if (FX_BG.includes(x)) op.fx = x; else if (+x >= 0) op.sec = +x; else bad(n, `背景の切り替え方は ${FX_BG.join(' / ')} / unknown transition: ${x}`); } add(op, n); return; }
      bad(n, `知らない命令 / unknown command: @${c}`);
    }
    if (!('start' in S.labels)) bad(1, '最初の場面「== start」がない / no "== start" scene');
    S.id = S.id || hash(S.title.join());
    return S;
  }

  /* 舞台の状態を 1 つ進める(セーブと同じ形)/ apply a stage op to the serialisable stage state */
  const newStage = () => ({ bg: '', chars: [], bgm: '', amb: '', weather: 'none', dim: '' });
  function applyStage(st, op) {
    const s = Object.assign({}, st, { chars: st.chars.map(c => Object.assign({}, c)) });
    const ch = id => s.chars.find(c => c.id === id);
    if (op.t === 'bg') { s.bg = op.id; s.dim = ''; }
    if (op.t === 'show') { const c = ch(op.who); if (c) { if (op.face) c.face = op.face; if (op.pos != null) c.pos = op.pos; } else s.chars.push({ id: op.who, face: op.face || 'normal', pos: op.pos == null ? 50 : op.pos }); }
    if (op.t === 'hide') s.chars = op.who === 'all' ? [] : s.chars.filter(c => c.id !== op.who);
    if (op.t === 'say' && op.face) { const c = ch(op.who); if (c) c.face = op.face; }
    if (op.t === 'bgm') s.bgm = op.id; if (op.t === 'amb') s.amb = op.id; if (op.t === 'weather') s.weather = op.id;
    if (op.t === 'fade') s.dim = op.out ? op.color : '';
    return s;
  }
  const initVars = S => { const v = {}; for (const k in S.vars) v[k] = S.vars[k].value; return v; };
  return { parse, inline, plain, applyStage, newStage, initVars, assign, hash, FX_BG, WEATHER };
});
