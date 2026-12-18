// POST /api/works/:id/report … 「スキルと関係ない・よくない動画」の知らせ。1 件でも来たら、すぐ隠す(運営が見て戻す)
import { json, who, REPORT_PER_DAY } from '../../../_lib.js';

export async function onRequestPost({ request, env, params }) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'id' }, 400);
  const me = await who(request);
  const since = Date.now() - 24 * 3600 * 1000;
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE who = ? AND created_at > ?').bind(me, since).first();
  if (n && n.n >= REPORT_PER_DAY) return json({ error: 'limit' }, 429);
  const w = await env.DB.prepare('SELECT id FROM works WHERE id = ?').bind(id).first();
  if (!w) return json({ error: 'id' }, 404);
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO reports (work_id, who, created_at) VALUES (?, ?, ?)').bind(id, me, Date.now()),
    env.DB.prepare('UPDATE works SET hidden = 1 WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
}
