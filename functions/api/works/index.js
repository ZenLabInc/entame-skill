// GET  /api/works?skill=<スキルの ID> … そのスキルで作られた作品(新しい順、最大 60)
// POST /api/works {skill, url} … YouTube の動画を作品として載せる
import { json, who, videoId, oembed, POST_PER_DAY, ID_RE } from '../../_lib.js';

async function skillKey(env, v) {
  const id = String(v || '');
  if (!ID_RE.test(id)) return null;
  const r = await env.DB.prepare('SELECT id FROM skills WHERE id = ? AND hidden = 0').bind(id).first();
  return r ? { key: r.id } : null;
}

export async function onRequestGet({ request, env }) {
  const sk = await skillKey(env, new URL(request.url).searchParams.get('skill'));
  if (!sk) return json({ error: 'skill' }, 400);
  const { results } = await env.DB.prepare(
    'SELECT id, video_id, title, author, author_url, created_at FROM works WHERE skill = ? AND hidden = 0 ORDER BY created_at DESC LIMIT 60'
  ).bind(sk.key).all();
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM works WHERE skill = ? AND hidden = 0').bind(sk.key).first();
  return json({ skill: sk.key, count: c ? c.n : 0, works: results || [] });
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'body', message: 'うまく送れませんでした。' }, 400); }
  const sk = await skillKey(env, body && body.skill);
  if (!sk) return json({ error: 'skill', message: 'このスキルは見つかりませんでした。' }, 400);
  const id = videoId(body && body.url);
  if (!id) return json({ error: 'url', message: 'YouTube の動画のリンクを貼ってください。' }, 400);
  const me = await who(request);
  const since = Date.now() - 24 * 3600 * 1000;
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM works WHERE who = ? AND created_at > ?').bind(me, since).first();
  if (n && n.n >= POST_PER_DAY) return json({ error: 'limit', message: '今日はこれ以上載せられません。また明日どうぞ。' }, 429);
  const dup = await env.DB.prepare('SELECT hidden FROM works WHERE skill = ? AND video_id = ?').bind(sk.key, id).first();
  if (dup) return json({ error: 'dup', message: dup.hidden ? 'この動画は載せられません。' : 'この動画は、もうのっています。' }, 409);
  const meta = await oembed(id);
  if (!meta) return json({ error: 'video', message: '動画が見つかりませんでした。公開(または限定公開)の動画にしてください。' }, 400);
  await env.DB.prepare('INSERT INTO works (skill, video_id, title, author, author_url, created_at, who) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(sk.key, id, meta.title, meta.author, meta.author_url, Date.now(), me).run();
  return json({ ok: true }, 201);
}
