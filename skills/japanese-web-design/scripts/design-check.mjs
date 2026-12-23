#!/usr/bin/env node
// design-check.mjs — a design linter for one HTML page. No dependencies (Node 18+; Node 22+ for the Chrome part).
// デザインの点検:色の数・コントラスト・字の種類と大きさの段・AI っぽい印・和文の組み・375px のはみ出しを表で出す。
//
//   node design-check.mjs page.html                 static checks + rendered checks (if Chrome is found)
//   node design-check.mjs page.html --shot out/     also save screenshots (375px and 1280px) to look at
//   node design-check.mjs page.html --json          machine-readable result
//   node design-check.mjs page.html --no-chrome     static checks only
//   options: --chrome <path>  --width <px, default 375>  --desktop <px, default 1280>  --strict (WARN also fails)
//
// Exit code: 0 = no FAIL, 1 = at least one FAIL (or WARN with --strict), 2 = could not run.
// Chrome is found from --chrome, $CHROME_PATH, or the usual install paths. Without it the rendered rows say SKIP.

import { readFileSync, existsSync, mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const target = argv.find((a, i) => !a.startsWith('--') && !['--chrome', '--width', '--desktop', '--shot'].includes(argv[i - 1]));
if (!target || flag('--help')) { console.error('usage: node design-check.mjs <page.html | url> [--shot dir] [--json] [--no-chrome] [--chrome path] [--width 375] [--desktop 1280] [--strict]'); process.exit(2); }
const MOBILE_W = +opt('--width', 375), DESKTOP_W = +opt('--desktop', 1280);
const isUrl = /^https?:\/\//.test(target);
const pageUrl = isUrl ? target : pathToFileURL(resolve(target)).href;
if (!isUrl && !existsSync(target)) { console.error('not found: ' + target); process.exit(2); }

// ---------------------------------------------------------------- colour maths (sRGB -> OKLCH, WCAG contrast)
const NAMED = { white: '#fff', black: '#000', red: '#f00', blue: '#00f', green: '#008000', yellow: '#ff0', orange: '#ffa500', purple: '#800080', gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', teal: '#008080', pink: '#ffc0cb', gold: '#ffd700', indigo: '#4b0082', violet: '#ee82ee', crimson: '#dc143c', tomato: '#ff6347', ivory: '#fffff0', beige: '#f5f5dc', brown: '#a52a2a', maroon: '#800000', olive: '#808000', lime: '#0f0', aqua: '#0ff', cyan: '#0ff', magenta: '#f0f', fuchsia: '#f0f' };
function parseColor(s) {
  s = s.trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
  let m;
  if ((m = s.match(/^#([0-9a-f]{3,8})$/))) {
    let h = m[1]; if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  if ((m = s.match(/^rgba?\(([^)]+)\)$/))) {
    const p = m[1].split(/[\s,\/]+/).filter(Boolean); if (p.length < 3) return null;
    const ch = v => v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v);
    const a = p[3] === undefined ? 1 : p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    const c = [ch(p[0]), ch(p[1]), ch(p[2]), a]; return c.some(Number.isNaN) ? null : c;
  }
  if ((m = s.match(/^hsla?\(([^)]+)\)$/))) {
    const p = m[1].split(/[\s,\/]+/).filter(Boolean); if (p.length < 3) return null;
    const h = ((parseFloat(p[0]) % 360) + 360) % 360, sat = parseFloat(p[1]) / 100, l = parseFloat(p[2]) / 100;
    const a = p[3] === undefined ? 1 : p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    const k = n => (n + h / 30) % 12, f = n => l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    const c = [f(0) * 255, f(8) * 255, f(4) * 255, a]; return c.some(Number.isNaN) ? null : c;
  }
  return null;
}
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
function oklch([r, g, b]) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360, A, B };
}
const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const isPurple = c => { const o = oklch(c); return o.C >= 0.09 && o.H >= 270 && o.H <= 330; };
const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|hsla?\([^()]*\)/g;

// ---------------------------------------------------------------- load HTML + CSS
async function readText(u) { if (/^https?:/.test(u)) { const r = await fetch(u); return r.ok ? await r.text() : ''; } try { return readFileSync(u.startsWith('file:') ? fileURLToPath(u) : u, 'utf8'); } catch { return ''; } }
const html = await readText(isUrl ? target : resolve(target));
let css = '';
for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) css += m[1] + '\n';
for (const m of html.matchAll(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi)) {
  const h = m[0].match(/href=["']?([^"'\s>]+)/); if (!h) continue;
  let u; try { u = new URL(h[1], pageUrl).href; } catch { continue; }
  if (!isUrl && !u.startsWith('file:')) continue;                // a local page: do not fetch the network for CSS
  css += await readText(u) + '\n';
}
for (const m of html.matchAll(/\sstyle=("([^"]*)"|'([^']*)')/gi)) css += `x{${m[2] ?? m[3]}}\n`;
css = css.replace(/\/\*[\s\S]*?\*\//g, '');
// resolve var(--x) textually so colours hidden behind custom properties are seen
const vars = {};
for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) if (!(m[1] in vars)) vars[m[1]] = m[2].trim();
const resolveVars = s => { for (let i = 0; i < 6 && s.includes('var('); i++) s = s.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (_, n, fb) => vars[n] ?? (fb || '').trim()); return s; };
const cssR = resolveVars(css).replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, 'url()');   // drop data URIs before scanning colours
const bodyText = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ');
const hasJa = /[\u3040-\u30ff\u3400-\u9fff]/.test(bodyText);

// ---------------------------------------------------------------- result rows
const rows = [];
const add = (group, check, value, verdict, note = '') => rows.push({ group, check, value: String(value), verdict, note });

// ---------------------------------------------------------------- static: colours
{
  const found = [];
  for (const m of cssR.matchAll(COLOR_RE)) { const c = parseColor(m[0]); if (c && c[3] > 0.05) found.push(c); }
  const clusters = [];                                             // merge near-identical colours (alpha variants, tiny tweaks)
  for (const c of found) { const o = oklch(c); const hit = clusters.find(k => Math.hypot(k.o.L - o.L, k.o.A - o.A, k.o.B - o.B) < 0.045); if (hit) hit.n++; else clusters.push({ c, o, n: 1 }); }
  const hues = [];                                                 // chromatic clusters grouped into hue families (28° apart)
  for (const k of clusters.filter(k => k.o.C >= 0.045)) { const hit = hues.find(h => Math.min(Math.abs(h.H - k.o.H), 360 - Math.abs(h.H - k.o.H)) < 28); if (hit) hit.list.push(k); else hues.push({ H: k.o.H, list: [k] }); }
  const neutrals = clusters.length - hues.reduce((n, h) => n + h.list.length, 0);
  add('Colour 色', 'distinct colours', `${clusters.length} (${neutrals} neutral)`, clusters.length <= 12 ? 'PASS' : 'WARN', clusters.length <= 12 ? '' : 'trim to a named palette: paper, ink, 1–3 accents');
  add('Colour 色', 'hue families', `${hues.length}: ${hues.map(h => hex(h.list.sort((a, b) => b.n - a.n)[0].c)).join(' ')}`, hues.length <= 4 ? 'PASS' : 'WARN', hues.length <= 4 ? '' : 'fine only when colour is a code (lines, categories); otherwise cut');

  // ---- AI tells that can be read from CSS
  const grads = [];
  for (let i = 0; (i = cssR.indexOf('-gradient(', i)) >= 0; i += 10) { let d = 1, j = i + 10; while (j < cssR.length && d) { if (cssR[j] === '(') d++; else if (cssR[j] === ')') d--; j++; } grads.push(cssR.slice(i + 10, j - 1)); }
  const purpleGrad = grads.filter(g => { const cs = (g.match(COLOR_RE) || []).map(parseColor).filter(c => c && c[3] > 0.3 && oklch(c).C >= 0.07); return cs.length >= 2 && cs.some(isPurple); });
  add('AI tells AI っぽい印', 'purple/indigo gradient', purpleGrad.length, purpleGrad.length ? 'FAIL' : 'PASS', purpleGrad.length ? 'the #1 tell. Use flat inks from the direction\'s palette' : '');
  const glass = (cssR.match(/backdrop-filter\s*:\s*[^;}]*blur/g) || []).length;
  add('AI tells AI っぽい印', 'glass (backdrop blur)', glass, glass ? 'FAIL' : 'PASS', glass ? 'replace with solid paper/ink surfaces and rules' : '');
  const gradText = /background-clip\s*:\s*text/.test(cssR);
  add('AI tells AI っぽい印', 'gradient-filled text', gradText ? 'yes' : 'no', gradText ? 'WARN' : 'PASS', gradText ? 'use one solid ink' : '');
  let glow = 0;
  for (const m of cssR.matchAll(/(?:box|text)-shadow\s*:\s*([^;}]+)/g)) for (const part of m[1].split(/,(?![^(]*\))/)) {
    const col = (part.match(COLOR_RE) || []).map(parseColor).find(Boolean); const px = (part.replace(COLOR_RE, '').match(/-?[\d.]+(?:px|rem|em)?/g) || []).map(parseFloat);
    if (col && px.length >= 3 && px[2] >= 10 && oklch(col).C >= 0.12 && col[3] >= 0.4) glow++;
  }
  add('AI tells AI っぽい印', 'neon glow shadows', glow, glow ? 'WARN' : 'PASS', glow ? 'coloured blur glow; use hard offset shadows or none' : '');
  const emojiRe = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/u;
  const heads = [...html.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map(m => m[2].replace(/<[^>]+>/g, '')).filter(t => emojiRe.test(t));
  add('AI tells AI っぽい印', 'emoji in headings', heads.length, heads.length ? 'FAIL' : 'PASS', heads.length ? `e.g. "${heads[0].trim().slice(0, 24)}" — draw an SVG mark or use type alone` : '');
  const emojiAll = (bodyText.match(new RegExp(emojiRe.source, 'gu')) || []).length;
  add('AI tells AI っぽい印', 'emoji used as icons', emojiAll, emojiAll > 3 ? 'WARN' : 'PASS', emojiAll > 3 ? 'emoji render differently everywhere; draw icons in SVG' : '');
  const cliche = (bodyText.match(/[⛩🌸🎌🗾🏯🎎🍣🥢🎏]/gu) || []).length + (/(torii|sakura|cherry-?blossom|rising-?sun|geisha|ninja|samurai)/i.test(css + html.replace(/<[^>]+>/g, m => m)) ? 1 : 0);
  add('AI tells AI っぽい印', '"Japan" clichés', cliche, cliche ? 'WARN' : 'PASS', cliche ? 'torii / sakura / red sun / ninja: keep only if the subject itself is that' : '');

  // ---- static: type
  const fams = new Map();
  for (const m of cssR.matchAll(/font(?:-family)?\s*:\s*([^;}]+)/g)) {
    let v = m[1]; if (!m[0].startsWith('font-family')) { const k = v.match(/(?:[\d.]+(?:px|rem|em|%|vw)|\))\s*(?:\/\s*[\d.a-z%]+\s*)?((?:["']?[A-Za-z\u3040-\u9fff][^,;]*["']?\s*,?\s*)+)$/); if (!k) continue; v = k[1]; }
    const first = v.split(',')[0].trim().replace(/^["']|["']$/g, ''); if (!first || /^(inherit|initial|unset|var\()/.test(first)) continue;
    fams.set(first, (fams.get(first) || 0) + 1);
  }
  const GENERIC = /^(inter|roboto|arial|helvetica|helvetica neue|system-ui|-apple-system|blinkmacsystemfont|segoe ui|sans-serif|noto sans jp|noto sans|open sans|poppins|montserrat|ui-sans-serif)$/i;
  const list = [...fams.keys()];
  add('Type 字', 'font families (first in stack)', `${list.length}: ${list.slice(0, 6).join(', ')}${list.length > 6 ? '…' : ''}`, list.length <= 3 ? 'PASS' : list.length <= 5 ? 'WARN' : 'FAIL', list.length <= 3 ? '' : 'a direction needs 1 display + 1 text (+1 Latin) face');
  const onlyGeneric = list.length > 0 && list.every(f => GENERIC.test(f));
  add('AI tells AI っぽい印', 'default font only', onlyGeneric || !list.length ? 'yes' : 'no', onlyGeneric || !list.length ? 'WARN' : 'PASS', onlyGeneric || !list.length ? 'Inter / Noto Sans / system only: pick the direction\'s display face' : '');

  // ---- static: Japanese typesetting
  if (hasJa) {
    const lang = (html.match(/<html\b[^>]*\blang=["']?([\w-]+)/i) || [])[1];
    add('Japanese 和文', '<html lang>', lang || 'missing', lang && /^ja/i.test(lang) ? 'PASS' : 'FAIL', lang && /^ja/i.test(lang) ? '' : 'set lang="ja": glyph choice, line breaking and auto-phrase depend on it');
    const breakAll = /word-break\s*:\s*break-all/.test(cssR);
    add('Japanese 和文', 'word-break: break-all', breakAll ? 'yes' : 'no', breakAll ? 'WARN' : 'PASS', breakAll ? 'breaks kinsoku; use line-break:strict + overflow-wrap:anywhere' : '');
    const strict = /line-break\s*:\s*strict/.test(cssR);
    add('Japanese 和文', 'line-break: strict', strict ? 'yes' : 'no', strict ? 'PASS' : 'WARN', strict ? '' : 'add to html{}: keeps small kana and ー off line starts');
  }
}

// ---------------------------------------------------------------- rendered checks (headless Chrome over CDP)
function findChrome() {
  const c = [opt('--chrome'), process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium',
    process.env.PROGRAMFILES && join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'), process.env['PROGRAMFILES(X86)'] && join(process.env['PROGRAMFILES(X86)'], 'Google/Chrome/Application/chrome.exe'), process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe')];
  return c.find(p => p && existsSync(p));
}

// Runs inside the page. Returns plain data.
function probe(W) {
  // W = the width we asked for. On a phone, a page that is too wide makes the layout viewport grow, so innerWidth cannot be trusted.
  const vw = Math.min(W, innerWidth), de = document.documentElement, JA = /[\u3040-\u30ff\u3400-\u9fff]/;
  const name = el => { let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; else if (el.classList && el.classList.length) s += '.' + [...el.classList].slice(0, 2).join('.'); return s; };
  const path = el => { const a = []; for (let e = el; e && e !== document.body && a.length < 3; e = e.parentElement) a.unshift(name(e)); return a.join(' > '); };
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true }); const cache = new Map();
  const rgba = s => { if (cache.has(s)) return cache.get(s); cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; const v = [d[0], d[1], d[2], d[3] / 255]; cache.set(s, v); return v; };
  const over = (f, b) => { const a = f[3]; return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hx = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const COL = /rgba?\([^()]*\)|color\([^()]*\)|ok(?:lch|lab)\([^()]*\)|hsla?\([^()]*\)|#[0-9a-f]{3,8}\b/gi;
  // every colour that may sit behind an element: walk root -> element, compositing backgrounds; gradients add each stop
  const bgMemo = new Map();
  function backs(el) {
    if (!el || el === document) return { list: [[255, 255, 255, 1]], image: false };
    if (bgMemo.has(el)) return bgMemo.get(el);
    const up = backs(el.parentElement); const cs = getComputedStyle(el); let list = up.list, image = up.image;
    const bc = rgba(cs.backgroundColor); if (bc[3] > 0) { list = list.map(c => over(bc, c)); if (bc[3] === 1) image = false; }
    const bi = cs.backgroundImage;
    if (bi && bi !== 'none') {
      if (/url\(/.test(bi) && !/url\("?data:image\/svg/.test(bi)) image = true;
      const all = /gradient\(/.test(bi) ? (bi.match(COL) || []).map(rgba) : [], stops = all.filter(c => c[3] > 0.02);
      if (all.length) { const next = []; for (const s of stops) for (const c of list) next.push(over(s, c)); if (all.some(s => s[3] < 1) || /transparent/.test(bi)) next.push(...list); list = next.length ? next : list; }
    }
    const seen = new Set(); list = list.filter(c => { const k = hx(c); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 16);
    const r = { list, image }; bgMemo.set(el, r); return r;
  }
  const opac = el => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
  const shown = el => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; } const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2; };

  // is the text painted over an SVG shape, <img>, <canvas> or <video>? (their colours cannot be read from CSS)
  const onPicture = el => { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); const r = el.getBoundingClientRect(); const st = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2); const i = st.findIndex(e => e === el || el.contains(e)); return i >= 0 && st.slice(i + 1).some(e => e instanceof SVGElement || /^(IMG|CANVAS|VIDEO|PICTURE)$/.test(e.tagName)); };
  const texts = []; const seenEl = new Set();
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) { const el = n.parentElement; if (!el || seenEl.has(el) || !n.nodeValue.trim()) continue; if (el.closest('svg,script,style,noscript,template,rt,rp')) continue; /* ruby text is half size by rule */ seenEl.add(el); if (shown(el)) texts.push(el); }

  const out = { vw, texts: texts.length, contrast: [], outlined: 0, onImage: 0, sizes: {}, fams: {}, lowLH: [], longLine: [], italic: [], tiny: 0, tightLS: [], paltBody: [], centered: 0, blocks: 0 };
  for (const el of texts) {
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue).join('').trim(), all = el.textContent.trim();
    const px = Math.round(fs * 2) / 2; out.sizes[px] = (out.sizes[px] || 0) + 1;
    const fam = cs.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, ''); out.fams[fam] = (out.fams[fam] || 0) + 1;
    // contrast
    const fgRaw = rgba(cs.color), bk = backs(el), o = opac(el);
    if (fgRaw[3] === 0 || cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)') { /* gradient text etc.: not judged */ }
    else if (bk.image || onPicture(el)) out.onImage++;
    else if (parseFloat(cs.webkitTextStrokeWidth) > 0 || /\b0px(?:\s|$)/.test((cs.textShadow.match(/(-?[\d.]+px)\s+(-?[\d.]+px)\s+(-?[\d.]+px)/) || [])[3] || 'x')) out.outlined++;
    else {
      let worst = 99, wb = null, wf = null;
      for (const b of bk.list) { const f = over([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * o], b); const r = ratio(f, b); if (r < worst) { worst = r; wb = b; wf = f; } }
      const large = fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight) >= 700), need = large ? 3 : 4.5;
      if (worst < need) out.contrast.push({ sel: path(el), text: own.slice(0, 18), ratio: +worst.toFixed(2), need, fg: hx(wf), bg: hx(wb), px: fs });
    }
    // Japanese typesetting
    if (JA.test(own)) {
      if (fs < 10) out.tiny++;
      if (cs.fontStyle !== 'normal') out.italic.push(path(el));
      const vertical = cs.writingMode.startsWith('vertical'), r = el.getBoundingClientRect(), lh = cs.lineHeight === 'normal' ? NaN : parseFloat(cs.lineHeight);
      const measure = (vertical ? r.height : r.width) / fs, lines = (vertical ? r.width : r.height) / (lh || fs * 1.5);
      const jaShare = (own.match(/[\u3040-\u30ff\u3400-\u9fff]/g) || []).length / own.length;
      if (own.length >= 40 && jaShare > 0.5 && lines >= 1.8 && cs.display !== 'inline') {
        if (!(lh / fs >= 1.49)) out.lowLH.push({ sel: path(el), v: lh ? +(lh / fs).toFixed(2) : 'normal' });
        if (measure > (vertical ? 56 : 46)) out.longLine.push({ sel: path(el), v: Math.round(measure) });
        if (parseFloat(cs.letterSpacing) / fs < -0.03) out.tightLS.push(path(el));
        if (all.length >= 80 && /p(alt|kna|wid)/.test(cs.fontFeatureSettings)) out.paltBody.push(path(el));
      }
    }
    if (own.length >= 6) { out.blocks++; if (cs.textAlign === 'center') out.centered++; }
  }
  out.contrast.sort((a, b) => a.ratio - b.ratio);

  // overflow
  out.scrollW = de.scrollWidth; out.offenders = [];
  if (de.scrollWidth > vw + 1) for (const el of document.body.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.right > vw + 1 && r.width > 0 && r.width <= de.scrollWidth && getComputedStyle(el).position !== 'fixed') { out.offenders.push({ sel: path(el), right: Math.round(r.right) }); if (out.offenders.length >= 40) break; } }
  out.offenders = out.offenders.sort((a, b) => b.right - a.right).filter((o, i, a) => !a.slice(0, i).some(p => o.sel.startsWith(p.sel))).slice(0, 4);
  out.clippedText = 0;
  if (/hidden|clip/.test(getComputedStyle(de).overflowX + getComputedStyle(document.body).overflowX)) for (const el of texts) { const r = el.getBoundingClientRect(); if (r.right > vw + 2 || r.left < -2) out.clippedText++; }

  // three (or more) identical rounded cards in one row
  out.cards = [];
  for (const p of document.body.querySelectorAll('*')) {
    if (p.children.length < 3 || p.closest('svg')) continue; const groups = {};
    for (const c of p.children) { const cs = getComputedStyle(c), r = c.getBoundingClientRect(), rad = parseFloat(cs.borderTopLeftRadius); if (r.width < 110 || r.height < 60 || !(rad >= 8) || rad > r.height / 2.2) continue; if (cs.boxShadow === 'none' && !(parseFloat(cs.borderTopWidth) > 0) && rgba(cs.backgroundColor)[3] === 0) continue; if (!c.textContent.trim()) continue; const k = [Math.round(r.width / 4), Math.round(r.top / 4), rad, cs.backgroundColor].join('|'); (groups[k] = groups[k] || []).push(c); }
    for (const k in groups) if (groups[k].length >= 3) out.cards.push({ sel: path(groups[k][0]), n: groups[k].length, radius: k.split('|')[2] });
  }
  out.glass = [...document.body.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== 'none') || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none'); }).length;
  out.smallTap = [...document.querySelectorAll('button,[role=button],[role=tab],select,input:not([type=hidden]),a[href]')].filter(e => { const s = getComputedStyle(e); if (s.display === 'inline') return false; const r = e.getBoundingClientRect(); return r.width > 0 && Math.min(r.width, r.height) < 40; }).length;
  return out;
}

async function rendered() {
  const chrome = findChrome();
  if (flag('--no-chrome')) return { skip: '--no-chrome' };
  if (!chrome) return { skip: 'Chrome not found (set CHROME_PATH or --chrome)' };
  if (typeof WebSocket === 'undefined') return { skip: 'needs Node 22+ (global WebSocket)' };
  const dir = mkdtempSync(join(tmpdir(), 'design-check-'));
  const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-gpu', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const cleanup = () => { try { proc.kill(); } catch {} try { rmSync(dir, { recursive: true, force: true }); } catch {} };
  try {
    const wsUrl = await new Promise((res, rej) => { let buf = ''; const t = setTimeout(() => rej(new Error('Chrome did not start')), 20000); proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } }); proc.on('exit', () => rej(new Error('Chrome exited'))); });
    const ws = new WebSocket(wsUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('cannot connect to Chrome')); });
    let id = 0; const pending = new Map(), waiters = [], errors = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); return; }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 120));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text.slice(0, 120));
      for (const w of waiters.splice(0)) (w.method === m.method ? w.res() : waiters.push(w)); };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
    const result = { errors };
    const shotDir = opt('--shot'); if (shotDir) mkdirSync(shotDir, { recursive: true });
    for (const [key, w, h, mobile] of [['mobile', MOBILE_W, 812, true], ['desktop', DESKTOP_W, 800, false]]) {
      await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
      const loaded = new Promise(res => { waiters.push({ method: 'Page.loadEventFired', res }); setTimeout(res, 15000); });
      await S('Page.navigate', { url: pageUrl }); await loaded;
      await S('Runtime.evaluate', { expression: 'document.fonts.ready.then(()=>new Promise(r=>setTimeout(r,400)))', awaitPromise: true });
      const r = await S('Runtime.evaluate', { expression: `(${probe.toString()})(${w})`, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('probe failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      result[key] = r.result.value;
      if (shotDir) { const m = await S('Page.getLayoutMetrics'); const s = await S('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(m.cssContentSize.height, 6000), scale: 1 } }); writeFileSync(join(shotDir, `${key}-${w}.png`), Buffer.from(s.data, 'base64')); }
    }
    try { await send('Browser.close'); } catch {}
    await new Promise(r => setTimeout(r, 200));
    return result;
  } catch (e) { return { skip: e.message }; } finally { cleanup(); }
}

const R = await rendered();
if (R.skip) {
  for (const c of ['overflow at ' + MOBILE_W + 'px', 'contrast (WCAG AA)', 'type size steps', '3 identical rounded cards']) add('Rendered 実際の表示', c, '—', 'SKIP', R.skip);
} else {
  const M = R.mobile, D = R.desktop;
  add('Rendered 実際の表示', 'console errors', R.errors.length, R.errors.length ? 'FAIL' : 'PASS', R.errors[0] || '');
  for (const [v, label] of [[M, MOBILE_W], [D, DESKTOP_W]]) {
    const ov = v.scrollW > v.vw + 1;
    add('Rendered 実際の表示', `overflow at ${label}px`, ov ? `${v.scrollW}px wide` : 'none', ov ? 'FAIL' : 'PASS', ov ? 'widest: ' + v.offenders.map(o => `${o.sel} (→${o.right}px)`).join(', ') : '');
    if (v.clippedText) add('Rendered 実際の表示', `text clipped at ${label}px`, v.clippedText, 'WARN', 'overflow-x:hidden hides text that runs off the side');
  }
  const worst = [...M.contrast.map(c => ({ ...c, at: MOBILE_W })), ...D.contrast.map(c => ({ ...c, at: DESKTOP_W }))].sort((a, b) => a.ratio - b.ratio);
  const uniq = worst.filter((c, i, a) => a.findIndex(x => x.sel === c.sel && x.fg === c.fg && x.bg === c.bg) === i);
  add('Rendered 実際の表示', 'contrast (WCAG AA)', `${uniq.length} low of ${Math.max(M.texts, D.texts)} texts`, uniq.length ? 'FAIL' : 'PASS', uniq.slice(0, 3).map(c => `${c.ratio}:1 (need ${c.need}) ${c.fg} on ${c.bg} “${c.text}” ${c.sel}`).join(' ; ') + (D.outlined || D.onImage ? `${uniq.length ? ' ; ' : ''}not judged: ${D.outlined} outlined/hard-shadow, ${D.onImage} on images — check by eye` : ''));
  const steps = a => a.reduce((s, v) => (s.length && v / s[s.length - 1] < 1.07 ? s : [...s, v]), []);   // sizes within 7% count as one step
  const sizes = steps(Object.keys(D.sizes).map(Number).sort((a, b) => a - b)), mSizes = Object.keys(M.sizes).map(Number).sort((a, b) => a - b);
  const body = +Object.entries(D.sizes).sort((a, b) => b[1] - a[1])[0][0], big = Math.max(...Object.keys(D.sizes).map(Number));
  add('Type 字', `size steps at ${DESKTOP_W}px`, `${sizes.length}: ${sizes.join(' ')}`, sizes.length <= 9 ? 'PASS' : 'WARN', sizes.length <= 9 ? '' : 'too many sizes; snap to a scale (e.g. ×1.25 or ×1.5 steps)');
  add('Type 字', 'largest ÷ most common size', `${(big / body).toFixed(1)}× (${big}px / ${body}px)`, big / body >= 3 ? 'PASS' : 'WARN', big / body >= 3 ? '' : 'nothing is big: give the page one dominant element (≥3×)');
  add('Type 字', `smallest text at ${MOBILE_W}px`, `${mSizes[0]}px`, mSizes[0] >= 10 ? 'PASS' : 'WARN', mSizes[0] >= 10 ? '' : 'below 10px is unreadable on a phone');
  add('AI tells AI っぽい印', '3+ identical rounded cards in a row', D.cards.length ? `${D.cards[0].n} × radius ${D.cards[0].radius}px` : 'none', D.cards.length ? 'FAIL' : 'PASS', D.cards.length ? `${D.cards[0].sel}: vary size/weight, or set as a ruled table or list` : '');
  if (D.glass && !rows.some(r => r.check.startsWith('glass') && r.verdict === 'FAIL')) add('AI tells AI っぽい印', 'glass (rendered)', D.glass, 'FAIL', 'backdrop-filter in use');
  const cen = D.blocks ? D.centered / D.blocks : 0;
  add('AI tells AI っぽい印', 'centred text blocks', `${Math.round(cen * 100)}%`, cen > 0.6 && D.blocks >= 6 ? 'WARN' : 'PASS', cen > 0.6 && D.blocks >= 6 ? 'everything centred: pick an edge or an axis and align to it' : '');
  if (hasJa) {
    const lh = [...D.lowLH, ...M.lowLH]; add('Japanese 和文', 'body line-height ≥ 1.5', lh.length ? `${lh.length} low (${lh[0].v})` : 'ok', lh.length ? 'WARN' : 'PASS', lh.length ? `${lh[0].sel}: Japanese body wants 1.7–2.0` : '');
    const ll = D.longLine; add('Japanese 和文', 'line length', ll.length ? `${ll[0].v} chars/line` : 'ok', ll.length ? 'WARN' : 'PASS', ll.length ? `${ll[0].sel}: keep ≤ 40 (horizontal) / ≤ 52 (vertical); set max-inline-size in em` : '');
    add('Japanese 和文', 'italic on Japanese', D.italic.length, D.italic.length ? 'WARN' : 'PASS', D.italic.length ? `${D.italic[0]}: Japanese fonts have no italic (it is faked). Use weight, 圏点 or 「」` : '');
    add('Japanese 和文', 'palt / tight tracking on body', D.paltBody.length + D.tightLS.length, D.paltBody.length + D.tightLS.length ? 'WARN' : 'PASS', D.paltBody.length + D.tightLS.length ? `${(D.paltBody[0] || D.tightLS[0])}: proportional kana is for headings, not long text` : '');
    add('Japanese 和文', `Japanese text under 10px at ${MOBILE_W}px`, M.tiny, M.tiny ? 'WARN' : 'PASS', M.tiny ? 'kanji strokes fill in; raise to 10px+ (11px+ for body)' : '');
  }
  add('Rendered 実際の表示', `tap targets under 40px at ${MOBILE_W}px`, M.smallTap, M.smallTap ? 'WARN' : 'PASS', M.smallTap ? 'make buttons and links at least 44px tall' : '');
  if (opt('--shot')) add('Rendered 実際の表示', 'screenshots', opt('--shot'), 'INFO', 'open them and look before you decide the page is done');
}

// ---------------------------------------------------------------- report
const fails = rows.filter(r => r.verdict === 'FAIL').length, warns = rows.filter(r => r.verdict === 'WARN').length;
const bad = fails > 0 || (flag('--strict') && warns > 0);
if (flag('--json')) console.log(JSON.stringify({ page: target, fails, warns, ok: !bad, rows }, null, 2));
else {
  const wide = s => [...s].reduce((n, c) => n + (/[\u1100-\u115f\u2e80-\u9fff\uac00-\ud7a3\uff00-\uff60]/.test(c) ? 2 : 1), 0), pad = (s, n) => s + ' '.repeat(Math.max(0, n - wide(s)));
  const w1 = Math.max(...rows.map(r => wide(r.check))), w2 = Math.min(46, Math.max(...rows.map(r => wide(r.value))));
  console.log(`\ndesign-check  ${target}\n`);
  const order = [...new Set(rows.map(r => r.group))]; rows.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  let g = '';
  for (const r of rows) { if (r.group !== g) { g = r.group; console.log(`— ${g}`); } console.log(`  ${pad(r.verdict, 5)} ${pad(r.check, w1)}  ${pad(r.value.length > 46 ? r.value.slice(0, 45) + '…' : r.value, w2)}  ${r.note}`); }
  console.log(`\n${fails} FAIL, ${warns} WARN, ${rows.filter(r => r.verdict === 'PASS').length} PASS${R.skip ? '  (rendered checks skipped: ' + R.skip + ')' : ''}`);
  console.log(bad ? 'Fix every FAIL, then read each WARN and either fix it or be able to say why it is intended.\n' : 'No FAIL. Now look at the screenshots yourself: the script cannot see whether the page has a point of view.\n');
}
process.exit(bad ? 1 : 0);
