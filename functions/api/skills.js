// GET /api/skills?q=&category= … 公開中のスキルの一覧(トップのカードと「探す」)
import { json, listSkills, headOf } from '../_lib.js';

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const rows = await listSkills(env, { q: u.searchParams.get('q') || '', category: u.searchParams.get('category') || '', genre: u.searchParams.get('genre') || '' });
  return json({ skills: rows }, 200, { 'cache-control': 'public, max-age=60' });
}

export const onRequestHead = headOf(onRequestGet);
