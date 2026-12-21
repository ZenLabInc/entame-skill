// エンタメスキルの共通の部品(Cloudflare Pages Functions。D1 の束ね名は DB)。
// 2026-12-18 夜 代表決定:サイトは「みんなでスキルを共有するサイト」。スキルは MCP(/mcp)で載せ、URL は短い ID(/s/<id>)にする。
export const SITE = 'https://entame-skill.jp';
export const CATS = {
  game: { label: 'ゲーム', acc: '#00cab9' },
  anime: { label: 'アニメ・漫画', acc: '#ba0025' },
  'music-video': { label: '音楽・映像', acc: '#8b66d4' },
};
// ジャンル(2026-12-19 代表依頼。正本は ZenLabInc/company の strategy/日本のデジタルエンタメ一覧.md。ID は変えない、足すのはよい)
export const GENRES = [
  { id: 'gacha-rpg', cat: 'game', label: 'スマホゲーム・ソシャゲ', ex: 'ガチャの演出、キャラの育成、デイリーの仕組み' },
  { id: 'novel-game', cat: 'game', label: 'ノベルゲーム・ADV', ex: '立ち絵と背景と文章、選択肢と分岐' },
  { id: 'rpg', cat: 'game', label: 'RPG', ex: 'コマンドバトル、マップ、ダンジョン' },
  { id: 'otome-dating', cat: 'game', label: '恋愛シミュレーション・乙女ゲーム', ex: '好感度で変わる会話、イベントのスチル' },
  { id: 'rhythm', cat: 'game', label: '音ゲー', ex: '曲から譜面、判定とコンボの演出' },
  { id: 'action-shooter', cat: 'game', label: 'アクション・シューティング・弾幕', ex: '弾幕の模様、ボス戦、当たり判定' },
  { id: 'puzzle-casual', cat: 'game', label: 'パズル・カジュアル', ex: '落ち物、マッチ 3、ステージの自動生成' },
  { id: 'idle', cat: 'game', label: '放置ゲーム・クリッカー', ex: '大きな数、放置中の計算、転生' },
  { id: 'escape-mystery', cat: 'game', label: '謎解き・脱出・マーダーミステリー', ex: '謎の作問、アイテムの組み合わせ、推理' },
  { id: 'trpg', cat: 'game', label: 'TRPG・リプレイ', ex: 'ダイスと判定、キャラシート、AI のゲームマスター' },
  { id: 'card-board', cat: 'game', label: 'カードゲーム・ボードゲーム', ex: 'カードの効果、山札、対戦の AI' },
  { id: 'party-stream', cat: 'game', label: 'パーティーゲーム・配信参加型', ex: '多人数の対戦、コメントや投票で動くゲーム' },
  { id: 'ugc-world', cat: 'game', label: 'Minecraft・Roblox・フォートナイト', ex: 'MOD、ワールド、ミニゲーム' },
  { id: 'metaverse', cat: 'game', label: 'VRChat・メタバース', ex: 'ワールドのギミック、3D の部屋' },
  { id: 'anime', cat: 'anime', label: 'アニメ', ex: 'セルの重ね、カメラワーク、口パク、エフェクト' },
  { id: 'manga', cat: 'anime', label: '漫画・Web 漫画・4 コマ', ex: 'コマ割り、吹き出し、効果線' },
  { id: 'light-novel', cat: 'anime', label: 'ライトノベル・Web 小説', ex: '章立て、挿絵、表紙' },
  { id: 'illustration', cat: 'anime', label: 'イラスト・キャラクターデザイン', ex: '三面図、表情差分、配色' },
  { id: 'vtuber-model', cat: 'anime', label: 'VTuber のモデル(Live2D・3D)', ex: 'パーツ分け、揺れもの、表情の切り替え' },
  { id: 'doujin', cat: 'anime', label: '同人誌・同人作品', ex: '入稿データ、お品書き' },
  { id: 'oshi-goods', cat: 'anime', label: '推し活・グッズ', ex: 'アクスタ・缶バッジの入稿データ、祝い画像' },
  { id: 'vocaloid', cat: 'music-video', label: 'ボカロ・歌声合成', ex: '歌メロ、調声、ボカロ曲の構成' },
  { id: 'utattemita', cat: 'music-video', label: '歌ってみた・MIX', ex: 'ボーカルの MIX、ハモリ、歌詞の字幕' },
  { id: 'mv', cat: 'music-video', label: 'MV・リリックビデオ', ex: '歌詞が動く映像、曲に合わせたカット' },
  { id: 'dtm-bgm', cat: 'music-video', label: 'DTM・BGM・lo-fi', ex: 'ループする BGM、効果音、ビート' },
  { id: 'short-video', cat: 'music-video', label: 'ショート動画・ミーム', ex: '縦型の切り出し、テロップ、流行りの型' },
  { id: 'game-commentary', cat: 'music-video', label: 'ゲーム実況・切り抜き', ex: '無音のカット、盛り上がりの抽出、テロップ' },
  { id: 'yukkuri', cat: 'music-video', label: 'ゆっくり解説・ずんだもん解説', ex: '台本から掛け合いの動画、立ち絵の口パク' },
  { id: 'mad', cat: 'music-video', label: 'MAD・AMV・音 MAD', ex: '拍に合わせたカット、音程合わせ' },
  { id: 'asmr-voice', cat: 'music-video', label: 'ASMR・ボイスドラマ', ex: '台本から音声ドラマ、立体音響' },
  { id: 'vtuber-stream', cat: 'music-video', label: 'VTuber・配信の演出', ex: '待機画面、オーバーレイ、コメントの演出' },
  { id: 'mmd-3dcg', cat: 'music-video', label: '3DCG・MMD', ex: '一言から 3D アニメーション、モーション' },
  { id: 'idol-live', cat: 'music-video', label: 'アイドル・ライブ映像', ex: '照明と演出、コールの字幕' },
  { id: 'podcast-radio', cat: 'music-video', label: 'ラジオ・ポッドキャスト', ex: '掛け合いのラジオ、ジングル、文字起こし' },
  { id: 'photo-cosplay', cat: 'music-video', label: '写真・コスプレ・加工', ex: '色づくり、背景の差し替え、加工' },
];
export const GENRE = Object.fromEntries(GENRES.map((g) => [g.id, g]));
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
export async function listSkills(env, { q = '', category = '', creator = '', genre = '', limit = 200 } = {}) {
  const where = ['s.hidden = 0'], args = [];
  if (category && CATS[category]) { where.push('s.category = ?'); args.push(category); }
  if (creator) { where.push('s.creator_id = ?'); args.push(creator); }
  if (genre && GENRE[genre]) { where.push("s.genres LIKE ?"); args.push('%"' + genre + '"%'); }
  for (const w of String(q).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)) {
    where.push("lower(s.title || ' ' || s.summary || ' ' || s.description || ' ' || s.name) LIKE ?"); args.push('%' + w.replace(/[%_]/g, '') + '%');
  }
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.name, s.title, s.summary, s.category, s.genres, s.buggy, s.updated_at, s.created_at, c.id AS creator_id, c.name AS creator_name,
            (SELECT COUNT(*) FROM works w WHERE w.skill = s.id AND w.hidden = 0) AS works,
            (SELECT ct.id || '|' || ct.kind || '|' || ct.entry || '|' || ifnull(ct.thumb, '') FROM contents ct
              WHERE ct.skill_id = s.id AND ct.status = 'ready' AND ct.hidden = 0 ORDER BY ct.created_at ASC LIMIT 1) AS pv,
            (SELECT COUNT(*) FROM contents ct WHERE ct.skill_id = s.id AND ct.status = 'ready' AND ct.hidden = 0) AS contents
       FROM skills s JOIN creators c ON c.id = s.creator_id
      WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC LIMIT ?`
  ).bind(...args, Math.min(Number(limit) || 200, 500)).all();
  return (results || []).map(({ pv, ...r }) => ({ ...r, genres: parseGenres(r.genres), buggy: !!r.buggy, url: '/s/' + r.id, category_label: (CATS[r.category] || {}).label || '', preview: preview(pv) }));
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

export function parseGenres(v) {
  try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a.filter((x) => GENRE[x]) : []; } catch (e) { return []; }
}

// サーバーで作るカード(トップ・ジャンル・分野・作者のページ。site.js の card() と同じ形)
const CAT_EN = { game: 'GAME', anime: 'ANIME / MANGA', 'music-video': 'MUSIC / VIDEO' };
const PV_LABEL = { game: '▶ 遊べる', video: '▶ 映像', image: '画像' };
export function cardHtml(r, { showCat = true } = {}) {
  const cat = CATS[r.category] || { label: '', acc: '#4f46e5' };
  const pv = r.preview && r.preview.img ? r.preview : null;
  const media = pv ? `<img class="tile-media" src="${esc(pv.img)}" alt="" loading="lazy"><span class="tile-kind">${PV_LABEL[pv.kind] || ''}</span>` : '';
  const g = (r.genres || []).map((id) => `<a class="g-tag" href="/genre/${id}">${esc(GENRE[id].label)}</a>`).join('');
  return `<article class="card${r.buggy ? ' is-buggy' : ''}" style="--acc:${cat.acc}"><div class="tile${pv ? ' has-media' : ''}" data-cat="${CAT_EN[r.category] || ''}">${media}<h3 class="tile-t"><a href="/s/${r.id}">${esc(r.title)}</a></h3></div><div class="card-body">${r.buggy ? '<span class="badge-bug">⚠ バグ多め</span>' : ''}<p class="desc">${esc(r.summary)}</p><span class="by">${showCat ? esc(cat.label) : ''}${r.creator_name ? ' · ' + esc(r.creator_name) : ''}${r.works ? `<span class="works-n">作品 ${r.works}</span>` : ''}</span>${g ? `<span class="g-tags">${g}</span>` : ''}</div></article>`;
}
export function jsonLd(obj) { return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`; }

// ---- スキルが使われた回数(2026-12-19 代表依頼)----
// 「使われた」= スキルのページで「コピーする」を押した(copy)/MCP の get_skill で入れた(mcp)/AI が Markdown で入れ方を読んだ(md)。
// 同じ人の同じ日・同じ経路は 1 回と数える。人の印は「その日だけの塩をかけた IP のハッシュ」なので、日をまたいで同じ人を追えない。
// 作者が自分のキーで get_skill したときは数えない(自分の試しを混ぜない)。
const USES_DDL = 'CREATE TABLE IF NOT EXISTS skill_uses (skill_id TEXT NOT NULL, day TEXT NOT NULL, via TEXT NOT NULL, who TEXT NOT NULL, PRIMARY KEY (skill_id, day, via, who))';
export const USE_VIA = ['copy', 'mcp', 'md'];
function jstDay(t = Date.now()) { return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10); }
export async function recordUse(env, request, skillId, via) {
  if (!ID_RE.test(String(skillId || '')) || !USE_VIA.includes(via)) return false;
  const day = jstDay();
  const me = (await sha256hex(`entame-skill-use:${day}:` + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
  const ins = () => env.DB.prepare('INSERT OR IGNORE INTO skill_uses (skill_id, day, via, who) SELECT id, ?, ?, ? FROM skills WHERE id = ?').bind(day, via, me, skillId).run();
  try { await ins(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) return false;
    await env.DB.prepare(USES_DDL).run(); await ins();
  }
  return true;
}
// スキルごとの回数 { id: { total, last7, copy, mcp, md } }
export async function usesOf(env, ids) {
  const out = {};
  if (!ids.length) return out;
  for (const id of ids) out[id] = { total: 0, last7: 0, copy: 0, mcp: 0, md: 0 };
  const since = jstDay(Date.now() - 6 * 86400 * 1000);
  try {
    const { results } = await env.DB.prepare(`SELECT skill_id, via, COUNT(*) AS n, SUM(CASE WHEN day >= ? THEN 1 ELSE 0 END) AS n7 FROM skill_uses WHERE skill_id IN (${ids.map(() => '?').join(',')}) GROUP BY skill_id, via`).bind(since, ...ids).all();
    for (const r of results || []) { const o = out[r.skill_id]; if (!o) continue; o[r.via] = r.n; o.total += r.n; o.last7 += r.n7 || 0; }
  } catch (e) { /* 表がまだ無い = 0 回 */ }
  return out;
}

// ---- どこから来たか(2026-12-22 代表)----
// 動画の概要欄のリンクに付けた ?from=yt-game などを数える。スキルごと・日ごと・人ごとに 1 回。人の印は上の使われた回数と同じ作り。
// 使われた回数(skill_uses)とは分ける。skill_id が 'top' はトップページ。
const VISITS_DDL = 'CREATE TABLE IF NOT EXISTS skill_visits (skill_id TEXT NOT NULL, day TEXT NOT NULL, src TEXT NOT NULL, who TEXT NOT NULL, PRIMARY KEY (skill_id, day, src, who))';
export const VISIT_SRC = ['yt-game', 'yt-game-short', 'yt-anime', 'yt-anime-short', 'yt-music', 'yt-music-short'];
export async function recordVisit(env, request, skillId, src) {
  if (!VISIT_SRC.includes(src) || !(skillId === 'top' || ID_RE.test(String(skillId || '')))) return false;
  const day = jstDay();
  const me = (await sha256hex(`entame-skill-visit:${day}:` + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
  const ins = () => (skillId === 'top'
    ? env.DB.prepare('INSERT OR IGNORE INTO skill_visits (skill_id, day, src, who) VALUES (?, ?, ?, ?)').bind('top', day, src, me)
    : env.DB.prepare('INSERT OR IGNORE INTO skill_visits (skill_id, day, src, who) SELECT id, ?, ?, ? FROM skills WHERE id = ?').bind(day, src, me, skillId)).run();
  try { await ins(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) return false;
    await env.DB.prepare(VISITS_DDL).run(); await ins();
  }
  return true;
}
// 来た回数 { id: { 'yt-game': { total, last7 }, … } }
export async function visitsOf(env, ids) {
  const out = {};
  const since = jstDay(Date.now() - 6 * 86400 * 1000);
  try {
    const { results } = await env.DB.prepare('SELECT skill_id, src, COUNT(*) AS n, SUM(CASE WHEN day >= ? THEN 1 ELSE 0 END) AS n7 FROM skill_visits GROUP BY skill_id, src').bind(since).all();
    for (const r of results || []) if (ids.includes(r.skill_id)) (out[r.skill_id] ||= {})[r.src] = { total: r.n, last7: r.n7 || 0 };
  } catch (e) { /* 表がまだ無い = 0 回 */ }
  return out;
}

// HEAD で聞かれたら、GET と同じ答えの頭だけを返す(Pages Functions は onRequestGet だけだと HEAD に 404 を返すため。
// リンクの確認やリンクのプレビューを作る仕組みの一部が HEAD を使う)。各ページで export const onRequestHead = headOf(onRequestGet)
export function headOf(get) {
  return async (ctx) => {
    const res = await get(ctx);
    return new Response(null, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
}
