// エンタメスキルの共通の部品(Cloudflare Pages Functions。D1 の束ね名は DB)。
// 2026-12-18 夜 代表決定:サイトは「みんなでスキルを共有するサイト」。スキルは MCP(/mcp)で載せ、URL は短い ID(/s/<id>)にする。
export const SITE = 'https://entame-skill.jp';
export const CATS = {
  game: { label: 'ゲーム', acc: '#00cab9' },
  anime: { label: 'アニメ・漫画', acc: '#ba0025' },
  'music-video': { label: '音楽・映像', acc: '#8b66d4' },
};
export const POST_PER_DAY = 10;
export const REPORT_PER_DAY = 20;
export const LIMITS = { files: 50, bytes: 1024 * 1024, title: 60, summary: 140, description: 1024, try_phrase: 200, caution: 300, req: 10, reqLen: 200 };

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export { sha256hex };

// 連投と重複の通報を防ぐための値。IP を一方向に変換したものだけを残す(個人情報は取らない)
export async function who(request) {
  return (await sha256hex('entame-skill:' + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
}

// YouTube の動画 ID のような、意味を持たない短い ID(英数字 10 文字)
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function newId(n = 10) {
  const out = [];
  while (out.length < n) {
    const b = crypto.getRandomValues(new Uint8Array(n * 2));
    for (const x of b) { if (x < 248 && out.length < n) out.push(ABC[x % 62]); }
  }
  return out.join('');
}
export const ID_RE = /^[A-Za-z0-9]{10}$/;

// 「Authorization: Bearer <キー>」から作者を引く。キーはハッシュだけを D1 に置く
export async function creatorFromRequest(env, request) {
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') || '');
  if (!m) return null;
  const hash = await sha256hex(m[1]);
  const row = await env.DB.prepare('SELECT c.id, c.name, c.url FROM tokens t JOIN creators c ON c.id = t.creator_id WHERE t.hash = ?').bind(hash).first();
  if (row) await env.DB.prepare('UPDATE tokens SET last_used = ? WHERE hash = ?').bind(Date.now(), hash).run();
  return row || null;
}

export async function getSkill(env, id, { withFiles = false, includeHidden = false } = {}) {
  if (!ID_RE.test(String(id || ''))) return null;
  const s = await env.DB.prepare(
    `SELECT s.*, c.name AS creator_name, c.url AS creator_url,
            b.title AS based_on_title, b.hidden AS based_on_hidden
       FROM skills s JOIN creators c ON c.id = s.creator_id
       LEFT JOIN skills b ON b.id = s.based_on
      WHERE s.id = ?`
  ).bind(id).first();
  if (!s || (s.hidden && !includeHidden)) return null;
  s.requirements = safeJson(s.requirements, []);
  if (withFiles) {
    const { results } = await env.DB.prepare('SELECT path, content, sha256 FROM skill_files WHERE skill_id = ? ORDER BY CASE WHEN path = \'SKILL.md\' THEN 0 ELSE 1 END, path').bind(id).all();
    s.files = results || [];
  }
  return s;
}
function safeJson(t, d) { try { return JSON.parse(t); } catch (e) { return d; } }

export function skillUrl(id) { return SITE + '/s/' + id; }

// SKILL.md の先頭(frontmatter)に、元のスキルの場所を metadata.source として入れる(改造して配られても、元がたどれる)
export function withSource(id, path, txt) {
  if (path !== 'SKILL.md' || !txt.startsWith('---\n')) return txt;
  const end = txt.indexOf('\n---', 4);
  if (end < 0 || /\nmetadata:/.test(txt.slice(0, end))) return txt;
  return txt.slice(0, end) + `\nmetadata:\n  source: ${skillUrl(id)}  # 元のスキル。改造して配るときも、この行は残してください` + txt.slice(end);
}

// ボタンでコピーする文。どの AI のツールでも入るように、置き場所をツールごとに書く(共通規格 Agent Skills)
export function installText(s) {
  const n = s.name;
  const note = s.buggy ? `(このスキルは「バグ多め」です。${s.caution ? '不安定な所:' + s.caution + ' ' : ''}使うときは、できたものを必ず目で確かめてください。)\n` : '';
  const head =
    `AI のコーディングツール(Claude Code・Codex・Cursor など)で使うスキル「${n}」を作ってください。\n` +
    `スキルのフォルダ ${n}/ を、あなた(このツール)がスキルを読み込む場所に作ってください。\n` +
    `- Claude Code:~/.claude/skills/${n}/\n` +
    `- Codex:~/.agents/skills/${n}/(古い版の Codex は ~/.codex/skills/${n}/)\n` +
    `- Cursor:~/.claude/skills/${n}/(Cursor はこの場所も読みます)\n` +
    `- そのほか:そのツールが SKILL.md を読み込む場所。分からなければ ~/.agents/skills/${n}/\n` +
    note +
    `下の各ファイルを、そのフォルダの中の書いてある場所に、そのままの内容で作ってください(中身を変えない)。\n` +
    `作り終えたら、作った場所とファイルの一覧と、このスキルの使い方を 1 行で教えてください。\n`;
  return head + (s.files || []).map((f) => `\n===== ファイル: ${n}/${f.path} =====\n${withSource(s.id, f.path, f.content).replace(/\s+$/, '')}\n===== ここまで =====\n`).join('');
}

// 一覧(トップ・探す・MCP の search_skills)
export async function listSkills(env, { q = '', category = '', creator = '', limit = 200 } = {}) {
  const where = ['s.hidden = 0'], args = [];
  if (category && CATS[category]) { where.push('s.category = ?'); args.push(category); }
  if (creator) { where.push('s.creator_id = ?'); args.push(creator); }
  for (const w of String(q).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)) {
    where.push("lower(s.title || ' ' || s.summary || ' ' || s.description || ' ' || s.name) LIKE ?"); args.push('%' + w.replace(/[%_]/g, '') + '%');
  }
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.name, s.title, s.summary, s.category, s.buggy, s.updated_at, s.created_at, c.id AS creator_id, c.name AS creator_name,
            (SELECT COUNT(*) FROM works w WHERE w.skill = s.id AND w.hidden = 0) AS works,
            (SELECT ct.id || '|' || ct.kind || '|' || ct.entry || '|' || ifnull(ct.thumb, '') FROM contents ct
              WHERE ct.skill_id = s.id AND ct.status = 'ready' AND ct.hidden = 0 ORDER BY ct.created_at ASC LIMIT 1) AS pv,
            (SELECT COUNT(*) FROM contents ct WHERE ct.skill_id = s.id AND ct.status = 'ready' AND ct.hidden = 0) AS contents
       FROM skills s JOIN creators c ON c.id = s.creator_id
      WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC LIMIT ?`
  ).bind(...args, Math.min(Number(limit) || 200, 500)).all();
  return (results || []).map(({ pv, ...r }) => ({ ...r, buggy: !!r.buggy, url: '/s/' + r.id, category_label: (CATS[r.category] || {}).label || '', preview: preview(pv) }));
}
// カードに出す「このスキルで作ったもの」の 1 つ目(絵があれば絵、映像だけなら映像)
function preview(pv) {
  if (!pv) return null;
  const [id, kind, entry, thumb] = pv.split('|');
  const u = (p) => `/c/${id}/${p}`;
  if (thumb) return { kind, img: u(thumb) };
  if (kind === 'image') return { kind, img: u(entry) };
  if (kind === 'video') return { kind, video: u(entry) };
  return { kind, img: null };
}

// ---- HTML ----
export const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOGO = '<img src="/assets/icon-192.png" alt="" width="32" height="32">';
export function page({ title, desc, path, body, acc = '', noindex = false }) {
  const full = title ? `${title} | エンタメスキル` : 'エンタメスキル';
  const d = String(desc || '').slice(0, 120);
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(d)}">
<link rel="canonical" href="${SITE}${esc(path)}">
${noindex ? '<meta name="robots" content="noindex">\n' : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="エンタメスキル">
<meta property="og:title" content="${esc(title || 'エンタメスキル')}">
<meta property="og:description" content="${esc(d)}">
<meta property="og:url" content="${SITE}${esc(path)}">
<meta property="og:image" content="${SITE}/assets/og.png">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/assets/favicon.ico" sizes="48x48">
<link rel="icon" href="/assets/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
<script defer src="/assets/site.js"></script>
</head>
<body${acc ? ` style="--acc:${esc(acc)}"` : ''}>
<a class="skip" href="#main">本文へ</a>
${HEADER}
<main id="main">
${body}
</main>
${FOOTER}
</body>
</html>`;
}
export const HEADER = `<header class="hd"><div class="wrap hd-in">
<a class="logo" href="/" aria-label="エンタメスキル トップ">${LOGO}エンタメスキル</a>
<nav class="nav" aria-label="分野"><a href="/?c=game#find">ゲーム</a><a href="/?c=anime#find">アニメ・漫画</a><a href="/?c=music-video#find">音楽・映像</a></nav>
<div class="hd-act"><button type="button" class="search-btn" data-search aria-label="スキルを探す"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><span>探す</span></button></div>
</div></header>`;
export const FOOTER = `<footer class="ft"><div class="wrap ft-in">
<div><a class="logo" href="/">${LOGO}エンタメスキル</a><div class="ft-by">by ZenLab</div></div>
<ul class="ft-links"><li><a href="/mcp-guide/">MCP でつなぐ</a></li></ul>
<div class="ft-co">運営 <a href="https://zenlab.co.jp" target="_blank" rel="noopener">株式会社ZenLab</a></div>
</div></footer>
<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "9be12c1dcd7c466c8e6879441b7de066"}'></script>`;

export function ymd(ms) {
  const d = new Date(Number(ms) + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

// ---- 作品(このスキルで作られた作品)----
export function videoId(url) {
  let u;
  try { u = new URL(String(url || '').trim()); } catch (e) { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = /^\/(shorts|live|embed)\/([^/?#]+)/.exec(u.pathname); if (m) id = m[2]; }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
// YouTube の oEmbed。非公開・削除済み・埋め込み不可の動画は取れない(=受け付けない)
export async function oembed(id) {
  const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
  if (!r.ok) return null;
  const d = await r.json();
  if (!d || !d.title) return null;
  return {
    title: String(d.title).slice(0, 120),
    author: String(d.author_name || '').slice(0, 80),
    author_url: /^https:\/\/www\.youtube\.com\//.test(d.author_url || '') ? d.author_url : null,
  };
}
