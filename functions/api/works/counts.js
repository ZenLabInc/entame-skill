// GET /api/works/counts … スキルごとの作品の数 {"anime/cel-lipsync-blink": 3, ...}(トップのカードに出す)
import { json } from '../../_lib.js';

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare('SELECT skill, COUNT(*) AS n FROM works WHERE hidden = 0 GROUP BY skill').all();
  const out = {};
  (results || []).forEach((r) => { out[r.skill] = r.n; });
  return new Response(JSON.stringify(out), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
  });
}
