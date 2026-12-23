// /sitemap.xml(検索エンジンに全部のページを知らせる。スキルがまだ無いジャンルは入れない)
import { CATS, GENRES, SITE, listSkills, headOf } from './_lib.js';
export async function onRequestGet({ env }) {
  const rows = await listSkills(env, { limit: 500 });
  const d = (t) => new Date(t).toISOString().slice(0, 10);
  const last = rows.reduce((m, r) => Math.max(m, r.updated_at), 0) || Date.now();
  const has = new Set(rows.flatMap((r) => r.genres));
  const cats = new Set(rows.map((r) => r.category));
  const { results: us } = await env.DB.prepare('SELECT DISTINCT creator_id AS id FROM skills WHERE hidden = 0 AND reviewed = 1').all();
  const urls = [
    [SITE + '/', d(last), '1.0'], [SITE + '/genre/', d(last), '0.8'], [SITE + '/mcp-guide/', '2026-12-23', '0.5'], [SITE + '/join', '2026-12-23', '0.5'],
    ...Object.keys(CATS).filter((c) => cats.has(c)).map((c) => [`${SITE}/category/${c}`, d(last), '0.8']),
    ...GENRES.filter((g) => has.has(g.id)).map((g) => [`${SITE}/genre/${g.id}`, d(last), '0.7']),
    [SITE + '/en/', d(last), '0.9'],
    ...GENRES.filter((g) => g.en && rows.some((r) => r.title_en && r.genres.includes(g.id))).map((g) => [`${SITE}/en/genre/${g.id}`, d(last), '0.7']),
    ...rows.map((r) => [`${SITE}/s/${r.id}`, d(r.updated_at), '0.9']),
    ...rows.filter((r) => r.title_en).map((r) => [`${SITE}/en/s/${r.id}`, d(r.updated_at), '0.9']),
    ...(us || []).map((u) => [`${SITE}/u/${u.id}`, d(last), '0.4']),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, m, p]) => `<url><loc>${u}</loc><lastmod>${m}</lastmod><priority>${p}</priority></url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' } });
}

export const onRequestHead = headOf(onRequestGet);
