// GET /api/skills?q=&category= … 公開中のスキルの一覧(トップのカードと「さがす」)
import { json, listSkills } from '../_lib.js';

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const rows = await listSkills(env, { q: u.searchParams.get('q') || '', category: u.searchParams.get('category') || '' });
  return json({ skills: rows }, 200, { 'cache-control': 'public, max-age=60' });
}
