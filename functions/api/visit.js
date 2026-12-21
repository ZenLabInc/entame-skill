// POST /api/visit {id, from} … 動画の概要欄のリンク(?from=yt-game など)から来た印(回数を数えるだけ。個人を追わない)
import { json, recordVisit } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'body' }, 400); }
  const ok = await recordVisit(env, request, String((b && b.id) || ''), String((b && b.from) || ''));
  return ok ? json({ ok: true }) : json({ error: 'id' }, 400);
}
