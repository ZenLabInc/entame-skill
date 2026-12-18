// 「このスキルで作られた作品」の共通の部品(Cloudflare Pages Functions。D1 の束ね名は DB)。
// 受け付けるのは YouTube の動画のリンクだけ。題名・チャンネル名・サムネイルは YouTube の oEmbed から取り、
// 投稿した人が書いた文字はサイトに出さない(YouTube の審査を通った公開動画だけが並ぶ)。
// 個人情報は取らない。連投と重複の通報を防ぐため、IP を一方向に変換した値(who)だけを残す。
export const CATS = ['game', 'anime', 'music-video'];
export const POST_PER_DAY = 10;
export const REPORT_PER_DAY = 20;

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function who(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('entame-skill:' + ip));
  return [...new Uint8Array(buf)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// "anime/cel-lipsync-blink" の形か
export function parseSkill(s) {
  const m = /^([a-z-]+)\/([a-z0-9][a-z0-9-]{0,63})$/.exec(String(s || ''));
  return m && CATS.includes(m[1]) ? { cat: m[1], slug: m[2], key: m[1] + '/' + m[2] } : null;
}

// 公開しているスキルか(各分野の skills.json にあるか)
export async function skillExists(env, request, sk) {
  try {
    const u = new URL('/' + sk.cat + '/skills.json', request.url);
    const r = await env.ASSETS.fetch(u);
    if (!r.ok) return false;
    const d = await r.json();
    return Array.isArray(d.skills) && d.skills.some((x) => x.slug === sk.slug);
  } catch (e) {
    return false;
  }
}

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
