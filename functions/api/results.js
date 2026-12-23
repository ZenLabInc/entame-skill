// GET  /api/results?id=<スキルの ID> … 使ってどうなったかの集計(だれでも読める)
// POST /api/results {id, result, human?, reason?} … 使った結果を残す(アカウント不要。選択肢だけ)
import { json, ID_RE } from '../_lib.js';
import { UserError } from '../_skills.js';
import { addResult, resultsOf } from '../_results.js';
export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  return ID_RE.test(id) ? json({ id, ...(await resultsOf(env, id)) }) : json({ error: 'id' }, 400);
}
export async function onRequestPost({ request, env }) {
  let a; try { a = JSON.parse((await request.text()).slice(0, 2000)); } catch (e) { return json({ error: 'body' }, 400); }
  try { return json(await addResult(env, request, a), 201); } catch (e) { if (e instanceof UserError) return json({ error: 'input', message: e.message }, 400); throw e; }
}
