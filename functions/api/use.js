// POST /api/use {id} … スキルのページで「コピーする」が押された印(回数を数えるだけ。個人を追わない)
import { json, recordUse } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  let id = '';
  try { id = String((await request.json()).id || ''); } catch (e) { return json({ error: 'body' }, 400); }
  const ok = await recordUse(env, request, id, 'copy');
  return ok ? json({ ok: true }) : json({ error: 'id' }, 400);
}
