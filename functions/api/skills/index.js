// GET /api/skills?q=&category=&genre=&limit= … 公開中のスキルの一覧(トップのカードと「探す」、AI がさがすとき)
// POST /api/skills(Authorization: Bearer <投稿キー>)… スキルを載せる。中身は MCP の upload_skill と同じ
import { json, listSkills, headOf, logSearch, creatorFromRequest, indexNow } from '../../_lib.js';
import { uploadSkill, UserError } from '../../_skills.js';

export async function onRequestGet({ request, env, waitUntil }) {
  const u = new URL(request.url), g = (k) => u.searchParams.get(k) || '';
  const rows = await listSkills(env, { q: g('q'), category: g('category'), genre: g('genre'), limit: g('limit') || 200 });
  if (g('q') && request.method === 'GET') waitUntil(logSearch(env, request, g('q'), rows.length).catch(() => {}));
  return json({ skills: rows.map(({ digest, description, ...r }) => ({ ...r, page: 'https://entame-skill.jp' + r.url, markdown: `https://entame-skill.jp${r.url}.md` })) }, 200, { 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' });
}
export const onRequestHead = headOf(onRequestGet);

export async function onRequestPost({ request, env, waitUntil }) {
  const c = await creatorFromRequest(env, request);
  if (!c) return json({ error: '投稿キーが要ります(Authorization: Bearer)。作り方:https://entame-skill.jp/join.md' }, 401);
  let b; try { b = await request.json(); } catch (e) { return json({ error: 'JSON で送ってください' }, 400); }
  try { const r = await uploadSkill(env, c, b); if (r.listed) waitUntil(indexNow([r.url])); return json(r, 201); }
  catch (e) { if (e instanceof UserError) return json({ error: e.message }, 400); throw e; }
}
