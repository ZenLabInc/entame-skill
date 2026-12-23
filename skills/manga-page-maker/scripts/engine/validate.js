// 台本の読み取りと、書き間違いの検出(Chrome を立てる前に分かるもの)。
import { SIZES, LAYOUTS, DEFAULT_BY_COUNT } from './layout.js';
const BALLOONS = ['normal', 'shout', 'thought', 'inner', 'flash', 'narration', 'whisper', 'electric', 'title'];
const FXS = ['focus', 'speed', 'flash', 'burst', 'gloom', 'hatch', 'tone', 'grad', 'sand', 'sparkle', 'snow'];
const SFXS = ['heavy', 'hollow', 'sharp', 'shake', 'soft'];
const KEYS = {
  script: ['title', 'lang', 'direction', 'size', 'color', 'style', 'pages', 'fonts', 'note', 'cast', 'width'],
  style: ['text', 'rowGap', 'cellGap', 'line', 'tone', 'caps', 'margin'],
  page: ['layout', 'title', 'spread', 'panels', 'paper', 'bg', 'head', 'note', 'rowGap', 'cellGap'],
  panel: ['art', 'bg', 'draft', 'figures', 'props', 'fx', 'sfx', 'text', 'frame', 'burst', 'note', 'height', 'gap', 'width', 'faces'],
  art: ['src', 'focus', 'anchor', 'zoom', 'flip', 'faces', 'tone', 'cutout', 'tol', 'avoid'],
  burst: ['src', 'at', 'h', 'flip', 'faces', 'tone', 'open', 'tol', 'halo'],
  text: ['who', 'text', 'type', 'at', 'tail', 'size', 'box', 'dark', 'heavy', 'zone', 'vertical', 'align', 'color'],
  sfx: ['text', 'at', 'size', 'angle', 'style', 'vertical', 'grow', 'color', 'outline', 'fill', 'back'],
  fx: ['type', 'at', 'r', 'density', 'color', 'angle', 'clear', 'level', 'from', 'area', 'length', 'back'],
};
const isLoc = o => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length && Object.keys(o).every(k => /^(ja|en|zh|ko|fr|es|de|it|pt|id|th|vi)$/.test(k));
export function localize(o, lang) {
  if (Array.isArray(o)) return o.map(v => localize(v, lang)).filter(v => v !== null);
  if (isLoc(o)) return localize(lang in o ? o[lang] : o.en ?? Object.values(o)[0], lang);
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, localize(v, lang)]));
  return o;
}
export const countCells = L => L.free ? L.free.length : (function n(o) { let c = 0; if (o.rows) for (const r of o.rows) c += n({ cells: r.cells || [{}] }); else if (o.cells) for (const x of o.cells) c += x.rows || x.cells ? n(x) : 1 + (x.inset?.length || 0); return c; })(L);

export function prepare(raw, { lang, draft } = {}) {
  const out = [], add = (level, code, where, ja, en) => out.push({ level, code, where, ja, en });
  lang = lang || raw.lang || 'ja'; const s = localize(raw, lang); s.lang = lang;
  const keys = (o, kind, w) => { for (const k of Object.keys(o || {})) if (!KEYS[kind].includes(k)) add('NG', 'S1', w, `知らない項目「${k}」。使えるのは ${KEYS[kind].join('・')}`, `unknown key "${k}". Allowed: ${KEYS[kind].join(', ')}`); };
  const num = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
  keys(s, 'script', '-'); keys(s.style, 'style', 'style');
  s.size = s.size || 'b5'; if (!SIZES[s.size]) { add('NG', 'S2', '-', `size「${s.size}」はない。${Object.keys(SIZES).join('・')}`, `size must be one of ${Object.keys(SIZES).join(', ')}`); return { s, issues: out, fatal: true }; }
  s.direction = s.direction || (lang === 'ja' ? 'rtl' : 'ltr'); s.color = s.color || (s.size === 'webtoon' ? 'color' : 'mono');
  if (!['rtl', 'ltr'].includes(s.direction)) { add('NG', 'S2', '-', 'direction は rtl(右開き)か ltr(左開き)', 'direction must be rtl or ltr'); s.direction = 'rtl'; }
  if (!Array.isArray(s.pages) || !s.pages.length) { add('NG', 'S2', '-', 'pages がない', 'pages is missing'); return { s, issues: out, fatal: true }; }
  let fatal = false;
  s.pages.forEach((p, i) => {
    const w = `p${i + 1}`; keys(p, 'page', w); p.panels = p.panels || [];
    if (s.size !== 'webtoon') {
      if (!p.layout) p.layout = s.size === 'yonkoma' ? 'yonkoma' : DEFAULT_BY_COUNT[p.panels.length] || 'six-talk';
      const L = typeof p.layout === 'string' ? LAYOUTS[p.layout] : p.layout;
      if (!L) { add('NG', 'S2', w, `割り「${p.layout}」はない。使えるのは ${Object.keys(LAYOUTS).join('・')}`, `unknown layout "${p.layout}"`); fatal = true; return; }
      p.spec = { ...L, head: p.head ?? L.head }; if (L.spread && p.spread === undefined) p.spread = true; p.layoutName = typeof p.layout === 'string' ? p.layout : 'custom';
      const n = countCells(L); if (n !== p.panels.length) { add('NG', 'S3', w, `割りは ${n} コマ、台本は ${p.panels.length} コマ。数をそろえる`, `layout has ${n} panels but the script has ${p.panels.length}`); if (p.panels.length > n) fatal = true; while (p.panels.length < n) p.panels.push({}); }
    }
    p.panels.forEach((c, j) => {
      const at = `${w}-${j + 1}`; keys(c, 'panel', at); if (draft) { delete c.art; delete c.burst; }
      if (c.art) { if (typeof c.art === 'string') c.art = { src: c.art }; keys(c.art, 'art', at); if (!c.art.src) { add('NG', 'S2', at, 'art に src がない', 'art.src is missing'); delete c.art; } }
      if (c.burst) keys(c.burst, 'burst', at);
      for (const o of [c.art, c.burst, c]) for (const [id, v] of Object.entries(o?.faces || {})) if (!num(v, 3) || v.some(x => x > 1.5)) { add('NG', 'S2', at, `faces.${id} は [横, 縦, 半径](絵の幅・高さを 1 とした数)`, `faces.${id} must be [x, y, radius] as fractions of the image`); delete o.faces[id]; }
      c.text = (Array.isArray(c.text) ? c.text : c.text ? [c.text] : []).map(t => typeof t === 'string' ? { text: t } : t).filter(t => t.text?.length);
      c.text.forEach((t, k) => { const q = `${at} 台詞${k + 1}`; keys(t, 'text', q); t.type = t.type || 'normal'; if (!BALLOONS.includes(t.type)) { add('NG', 'S2', q, `吹き出し「${t.type}」はない。${BALLOONS.join('・')}`, `unknown balloon type "${t.type}"`); t.type = 'normal'; } if (t.at && !num(t.at, 2)) { add('NG', 'S2', q, 'at は [横, 縦]', 'at must be [x, y]'); delete t.at; } });
      c.sfx = [c.sfx || []].flat().filter(x => x.text); c.sfx.forEach((f, k) => { const q = `${at} 描き文字${k + 1}`; keys(f, 'sfx', q); if (f.style && !SFXS.includes(f.style)) { add('NG', 'S2', q, `描き文字の style「${f.style}」はない。${SFXS.join('・')}`, `unknown sfx style "${f.style}"`); delete f.style; } });
      c.fx = [c.fx || []].flat().map(f => typeof f === 'string' ? { type: f } : f).filter((f, k) => { keys(f, 'fx', `${at} 効果${k + 1}`); if (FXS.includes(f.type)) return true; add('NG', 'S2', `${at} 効果${k + 1}`, `効果「${f.type}」はない。${FXS.join('・')}`, `unknown effect "${f.type}"`); return false; });
    });
  });
  return { s, issues: out, fatal };
}
