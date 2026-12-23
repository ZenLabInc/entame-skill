// 文字組み:字体の選択、縦書き・ルビ・縦中横、行の折り方(言葉の途中で折らない)。
// 字体は同梱しない。手元にあるものを上から順に探す。入れていない字体は飛ばす。
export const FONT_CHOICES = {
  // かな(アンチック体の代わりに太い明朝)と漢字(ゴシック)を混ぜるのが、日本の漫画の台詞の字
  kana: ['GenEiAntiqueNv5-M', '源暎アンチック v5 Medium', 'ShipporiAntiqueB1-Regular', 'Shippori Antique B1', 'ShipporiAntique-Regular', 'Shippori Antique', 'HiraMinProN-W6', 'Hiragino Mincho ProN W6', 'Noto Serif JP Bold', 'NotoSerifJP-Bold', 'Noto Serif CJK JP Bold', 'NotoSerifCJKjp-Bold', 'YuMincho Demibold', 'Yu Mincho Demibold', 'BIZ UDMincho', 'IPAexMincho', 'MS Mincho'],
  kanji: ['HiraginoSans-W6', 'Hiragino Sans W6', 'Noto Sans JP Bold', 'NotoSansJP-Bold', 'Noto Sans CJK JP Bold', 'NotoSansCJKjp-Bold', 'Yu Gothic Bold', 'YuGothic-Bold', 'BIZ UDGothic Bold', 'Meiryo Bold', 'IPAexGothic', 'MS Gothic'],
  heavy: ['HiraginoSans-W8', 'Hiragino Sans W8', 'Noto Sans JP Black', 'NotoSansJP-Black', 'Noto Sans CJK JP Black', 'NotoSansCJKjp-Black', 'BIZ UDPGothic Bold', 'Yu Gothic Bold', 'YuGothic-Bold', 'Meiryo Bold', 'IPAexGothic'],
  mincho: ['HiraMinProN-W6', 'Hiragino Mincho ProN W6', 'Noto Serif JP SemiBold', 'Noto Serif JP Bold', 'NotoSerifJP-Bold', 'Noto Serif CJK JP Bold', 'NotoSerifCJKjp-Bold', 'YuMincho Demibold', 'Yu Mincho Demibold', 'BIZ UDMincho', 'IPAexMincho', 'MS Mincho'],
  sfxja: ['Dela Gothic One', 'DelaGothicOne-Regular', 'Potta One', 'PottaOne-Regular', 'Reggae One', 'HiraginoSans-W9', 'Hiragino Sans W9', 'Noto Sans JP Black', 'NotoSansJP-Black', 'Noto Sans CJK JP Black', 'NotoSansCJKjp-Black', 'Yu Gothic Bold', 'YuGothic-Bold', 'Meiryo Bold'],
  sfxsoft: ['Potta One', 'HiraMaruProN-W4', 'Hiragino Maru Gothic ProN W4', 'Kosugi Maru', 'Noto Sans JP Bold', 'NotoSansJP-Bold', 'Yu Gothic Bold', 'Meiryo Bold'],
  comic: ['Anime Ace 2.0 BB', 'Anime Ace', 'CCWildWords-Regular', 'Comic Neue Bold', 'ComicNeue-Bold', 'Chalkboard SE Bold', 'ChalkboardSE-Bold', 'Comic Sans MS Bold', 'ComicSansMS-Bold', 'Comic Sans MS'],
  comicbold: ['Anime Ace 2.0 BB Bold', 'CCWildWords-BoldItalic', 'Comic Neue Bold', 'ComicNeue-Bold', 'Chalkboard SE Bold', 'ChalkboardSE-Bold', 'Comic Sans MS Bold', 'ComicSansMS-Bold'],
  sfxen: ['Bangers', 'Bangers-Regular', 'Badaboom BB', 'Dela Gothic One', 'Impact', 'Anton', 'Anton-Regular', 'Arial Black', 'Arial-Black', 'DejaVu Sans Bold'],
};
const FALLBACK = { kana: 'serif', mincho: 'serif', kanji: 'sans-serif', heavy: 'sans-serif', sfxja: 'sans-serif', sfxsoft: 'sans-serif', comic: 'cursive', comicbold: 'cursive', sfxen: 'sans-serif' };
const KANA_RANGE = 'U+3040-30FF,U+31F0-31FF,U+2026,U+2014,U+2015,U+301C,U+FF5E';
export const fontsUsed = {}, fontsMissing = [];
export async function loadFonts(custom = {}) {
  for (const [role, list] of Object.entries(FONT_CHOICES)) {
    const names = [...[custom[role] || []].flat(), ...list]; let hit = null;
    for (const n of names) {
      const f = new FontFace('m-' + role, `local("${n.replace(/["\\]/g, '')}")`, role === 'kana' ? { unicodeRange: KANA_RANGE } : {});
      try { await f.load(); document.fonts.add(f); hit = n; break; } catch { /* 入っていない */ }
    }
    fontsUsed[role] = hit; if (!hit) fontsMissing.push(role);
  }
}
const fam = (...r) => r.map(x => `m-${x}`).join(',') + ',' + FALLBACK[r[r.length - 1]];
export const FAMILY = { ja: fam('kana', 'kanji'), jaHeavy: fam('heavy'), jaMincho: fam('mincho'), en: fam('comic', 'kanji'), enBold: fam('comicbold', 'kanji'), sfxja: fam('sfxja', 'heavy'), sfxen: fam('sfxen', 'sfxja', 'heavy'), sfxsoft: fam('sfxsoft', 'heavy') };

const cv = document.createElement('canvas').getContext('2d');
const wid = (s, font, sp = 0) => { cv.font = font; return cv.measureText(s).width / 100 + sp * [...s].length; };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const isJa = s => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);
export const plain = s => String(s).replace(/\{([^|{}]+)\|[^{}]*\}/g, '$1').replace(/\*([^*\n]+)\*/g, '$1');

const NO_HEAD = /^[、。，．,.!?！？…‥・:;：；)\]）」』】〕〉》ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶーゝゞ々〜～―—]/;
const NO_TAIL = /[(\[（「『【〔〈《]$/;
const AUX = /^(いただ|くださ|くだせ|くれ|しま|もら|あげ|ほし|おく|おい|みた|みる|みせ|きた|きま|くる|いく|いっ)/;
// 文字 i の前で折るときの罰点。0 に近いほど文節の切れ目。99 は禁止(行頭・行末の禁則)
function foldPenalty(t, i, seg, hira, kata) {
  const a = t[i - 1], b = t[i], z = t[i - 2] || ''; if (NO_HEAD.test(b) || NO_TAIL.test(a)) return 99; if (/[、。！？!?…」』\s]/.test(a)) return 0;
  const ha = hira.test(a), hb = hira.test(b);
  if (ha && !hb) return /[おご]/.test(a) && !hira.test(z) ? 99 : 0.5;                  // 「離して|会社」
  if (/^(です|でし|だよ|だね|だろ|だっ|ます|まし|ませ|ない|なの|よね)/.test(t.slice(i)) && ha) return 14;   // 「帰れたん|です」と折らない
  if (ha && hb) { if (/[てで]/.test(a)) return AUX.test(t.slice(i)) ? 1.2 : seg.has(i) ? 5 : 9; if (/[はをにのへ]/.test(a) && !hira.test(z)) return 1.5; return seg.has(i) ? 5 : 9; }
  if (hb) return 20;                                                                     // 送りがな・助詞の前
  if (kata.test(a) && kata.test(b)) return 12; return seg.has(i) ? 2.6 : 9;
}

// 文字列を、折ってよい所つきの部品の列にする。pen = その部品の「前」で折るときの罰点
function unitsJa(src) {
  const parts = []; const re = /\{([^|{}]+)\|([^{}]*)\}|\*([^*\n]+)\*/g; let i = 0, m;
  while ((m = re.exec(src))) { if (m.index > i) parts.push({ s: src.slice(i, m.index) }); parts.push(m[1] ? { s: m[1], ruby: m[2] } : { s: m[3], em: 1 }); i = re.lastIndex; }
  if (i < src.length) parts.push({ s: src.slice(i) });
  const text = parts.map(p => p.s).join(''), breaks = new Map();
  const seg = new Set([...new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)].map(g => g.index)), hira = /[\u3040-\u309f]/, kata = /[\u30a0-\u30ff]/;
  for (let i = 0; i < text.length; i++) breaks.set(i, i ? foldPenalty(text, i, seg, hira, kata) : 0);
  const out = []; let pos = 0;
  for (const p of parts) {
    if (p.ruby && !/^[・﹅●]+$/.test(p.ruby)) { const n = [...p.s].length, r = [...p.ruby].length * 0.5; out.push({ s: p.s, ruby: p.ruby, len: Math.max(n, r * 1.02), pen: breaks.get(pos) ?? 99 }); pos += p.s.length; continue; }
    const toks = p.s.match(/[!?！？]{2}(?![!?！？])|\d{1,2}(?!\d)(?<!\d\d\d)|[A-Za-z0-9'.\-&]+|[\s\S]/gu) || [];
    for (const t of toks) {
      const tcy = /^([!?！？]{2}|\d{1,2})$/.test(t), latin = !tcy && /^[A-Za-z0-9'.\-&]+$/.test(t);
      let pen = breaks.get(pos) ?? 9; if (NO_HEAD.test(t) || (out.length && NO_TAIL.test(out.at(-1).s))) pen = 99;
      out.push({ s: t, tcy, latin, em: p.em, dot: !!p.ruby, len: tcy || t === ' ' || t === '　' ? (t.trim() ? 1 : 0.5) : latin && t.length === 1 ? 1 : latin ? null : 1, pen }); pos += t.length;
    }
  }
  if (out[0]) out[0].pen = 0; return out;
}
function unitsEn(src, caps) {
  const out = []; let em = 0;
  for (const w of src.split(/\s+/).filter(Boolean)) {
    let s = w; const open = s.startsWith('*'); if (open) { em = 1; s = s.slice(1); } const close = /\*[.,!?…"']*$/.test(s); if (close) s = s.replace('*', '');
    out.push({ s: caps ? s.toUpperCase() : s, em, pen: 0 }); if (close) em = 0;
  }
  return out;
}
// 1 行の長さ L 以内で折る。折る所の罰点と、行の長さのばらつきを小さくする
function wrap(us, L, gap, en) {
  const n = us.length, best = Array(n + 1).fill(null); best[n] = { c: 0, next: null };
  for (let i = n - 1; i >= 0; i--) {
    let len = 0; for (let j = i; j < n; j++) {
      len += us[j].len + (j > i ? gap : 0); if (len > L + 0.01 && j > i) break;
      const b = best[j + 1]; if (!b || (j + 1 < n && us[j + 1].pen >= 99)) continue;
      const lack = (L - Math.min(len, L)) / L, last = j + 1 === n;
      const c = b.c + (j + 1 < n ? us[j + 1].pen * 0.6 : 0) + (last ? lack * lack * 0.35 + (j === i && n > 2 && len < L * 0.3 ? 0.5 : 0) : lack * lack * (en ? 1.1 : 0.8)) + (len > L ? 4 : 0);
      if (!best[i] || c < best[i].c) best[i] = { c, next: j + 1 };
    }
    if (!best[i]) best[i] = { c: best[i + 1] ? best[i + 1].c + 5 : 5, next: i + 1 };
  }
  const lines = []; for (let i = 0; i < n;) { const k = best[i].next; lines.push(us.slice(i, k)); i = k; }
  return { lines, cost: best[0]?.c || 0 };
}

// 台詞の組み方の候補を返す。長さの単位は em(文字の大きさ = 1)
export function compose(src, { vertical, caps = true, heavy, mincho, spacing = 0 }) {
  src = String(src).replace(/\r/g, ''); if (vertical) src = src.replace(/(?<![!?！？])[!?](?![!?！？])/g, c => c === '!' ? '！' : '？'); const ja = vertical || isJa(src);
  const family = ja ? (heavy ? FAMILY.jaHeavy : mincho ? FAMILY.jaMincho : FAMILY.ja) : (heavy ? FAMILY.enBold : FAMILY.en);
  const ruby = /\{[^|{}]+\|(?![・﹅●]+\})[^{}]*\}/.test(src);
  const lh = ja ? (ruby ? 1.62 : 1.3) : 1.12, gap = ja ? 0 : wid(' ', `100px ${family}`);
  const paras = src.split('\n').map(p => ja ? unitsJa(p) : unitsEn(p, caps)).filter(p => p.length);
  for (const p of paras) for (const u of p) if (u.len == null) u.len = wid(u.s, `100px ${ja ? family : u.em ? FAMILY.enBold : family}`) + (u.em && !ja ? 0.05 : 0);
  const total = paras.map(p => p.reduce((s, u) => s + u.len + gap, -gap)), longest = Math.max(...total, 1);
  const keep = ja && paras.length > 1 ? Math.max(0, ...total.filter(x => x <= 10)) : 0;   // 自分で行を分けた短い行は、もう折らない
  const minL = Math.max(...paras.flat().map(u => u.len), 1), seen = new Set(), out = [];
  const Ls = []; for (let L = Math.max(minL, ja ? 2 : 2.2); L < longest + 0.5; L += ja ? 1 : 0.7) Ls.push(L); Ls.push(longest + 0.01);
  for (const L of Ls) {
    if (L < keep) continue;
    if (paras.length > 1 && longest > L) { if (L < longest * 0.5 - 0.5) continue; }
    const ws = paras.map(p => wrap(p, L, gap, !ja)), lines = ws.flatMap(w => w.lines), cost = ws.reduce((s, w) => s + w.cost, 0) + (paras.length > 1 ? (lines.length - paras.length) * 1.3 : 0);
    const key = lines.map(l => l.length).join(); if (seen.has(key)) continue; seen.add(key);
    const lens = lines.map(l => l.reduce((s, u) => s + u.len, 0) + gap * (l.length - 1));
    out.push({ lines, lens, cost, long: Math.max(...lens), across: (lines.length - 1) * lh + 1 + (ruby ? 0.5 : 0), lh, family, ja, vertical, ruby, gap });
  }
  return out;
}
export function toHTML(c) {
  const u1 = u => {
    let h = esc(u.s); if (c.ja && u.latin && u.s.length === 1 && c.vertical) h = `<span style="text-orientation:upright">${h}</span>`;
    if (u.tcy && c.vertical) h = `<span style="text-combine-upright:all">${esc(u.s.replace(/！/g, '!').replace(/？/g, '?'))}</span>`;
    if (u.ruby) h = `<ruby>${h}<rt>${esc(u.ruby)}</rt></ruby>`;
    if (u.dot) h = `<span style="text-emphasis:filled sesame">${h}</span>`;
    if (u.em) h = c.ja ? `<span style="font-family:${FAMILY.jaHeavy};font-size:1.12em">${h}</span>` : `<span style="font-family:${FAMILY.enBold};font-style:italic;-webkit-text-stroke:.025em currentColor">${h}</span>`;
    return h;
  };
  return c.lines.map(l => `<div class="ln">${l.map(u1).join(c.ja ? '' : ' ')}</div>`).join('');
}
