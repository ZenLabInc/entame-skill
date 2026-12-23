// 使ってどうなったかの記録(2026-12-23 代表「超知能の AI が登場した時にでも必要とされるプラットフォームに」)。
// 作り方は AI が自分で考えられるようになっても、「実際に動いたか・人が気に入ったか」は現実で起きないと分からない。それをスキルの版(digest)ごとに残す。
// 受け取るのは決まった選択肢だけ。自由な文・名前・ファイル・頼みごとの中身は受け取らない。同じ人・同じ日・同じスキルは 1 件(後のもので上書き)
import { ID_RE, jstDay, sha256hex, isBot } from './_lib.js';
import { UserError } from './_skills.js';
export const RESULT = ['worked', 'partly', 'failed'];
export const HUMAN = ['liked', 'changed', 'disliked', 'not_shown'];
export const REASON = ['none', 'instructions_unclear', 'missing_requirement', 'code_error', 'wrong_language', 'looked_bad', 'not_what_was_asked', 'other'];
const pick = (v, list, name, def) => { const x = v == null || v === '' ? def : String(v); if (!list.includes(x)) throw new UserError(`${name} は ${list.join('・')} のどれかです / ${name} must be one of: ${list.join(', ')}`); return x; };
export async function addResult(env, request, a) {
  const id = String((a && a.id) || '').replace(/^.*\/s\//, '').replace(/[/?#.].*$/, '');
  const s = ID_RE.test(id) && await env.DB.prepare('SELECT id, version FROM skills WHERE id = ? AND hidden = 0').bind(id).first();
  if (!s) throw new UserError('スキルが見つかりません(id)/ Skill not found (id)');
  const result = pick(a.result, RESULT, 'result'), human = pick(a.human, HUMAN, 'human', 'not_shown'), reason = pick(a.reason, REASON, 'reason', 'none');
  if (isBot(request)) return { ok: true, counted: false };
  const day = jstDay();
  const who = (await sha256hex(`entame-skill-result:${day}:` + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
  await env.DB.prepare('INSERT INTO skill_results (skill_id, version, day, who, result, human, reason) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(skill_id, day, who) DO UPDATE SET version = excluded.version, result = excluded.result, human = excluded.human, reason = excluded.reason')
    .bind(id, s.version, day, who, result, human, reason).run();
  return { ok: true, counted: true };
}
// スキルごとの集計 { worked, partly, failed, liked, changed, disliked, reasons }
export async function resultsOf(env, id) {
  const { results } = await env.DB.prepare('SELECT version, result, human, reason, COUNT(*) AS n FROM skill_results WHERE skill_id = ? GROUP BY version, result, human, reason').bind(id).all();
  const o = { total: 0, worked: 0, partly: 0, failed: 0, liked: 0, changed: 0, disliked: 0, reasons: {}, by_version: {} };
  for (const r of results || []) {
    o.total += r.n; o[r.result] += r.n; if (r.human !== 'not_shown') o[r.human] += r.n;
    if (r.reason !== 'none') o.reasons[r.reason] = (o.reasons[r.reason] || 0) + r.n;
    const v = o.by_version[r.version] = o.by_version[r.version] || { worked: 0, partly: 0, failed: 0 }; v[r.result] += r.n;
  }
  return o;
}
