// 作者のページ /u/<id>(その作者が載せたスキルの一覧)
import { esc, page, listSkills, cardHtml, headOf } from '../_lib.js';
import { notFound } from '../s/[id].js';

export async function onRequestGet({ params, env }) {
  if (!/^[A-Za-z0-9]{10}$/.test(params.id)) return notFound();
  const c = await env.DB.prepare('SELECT id, name, url FROM creators WHERE id = ?').bind(params.id).first();
  if (!c) return notFound();
  const rows = await listSkills(env, { creator: c.id });
  const works = rows.reduce((n, r) => n + (r.works || 0), 0);
  const link = c.url && /^https:\/\//.test(c.url) ? `<p class="lead"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url.replace(/^https:\/\//, '').replace(/\/$/, ''))}</a></p>` : '';
  const cards = rows.map((r) => cardHtml(r)).join('');
  const body = `<div class="wrap"><section class="dhero"><h1>${esc(c.name)}</h1>${link}<p class="stats"><b>${rows.length}</b> スキル<b>${works}</b> 作品</p></section>
<div class="grid">${cards || '<p class="find-msg">まだスキルはありません。</p>'}</div></div>`;
  return new Response(page({ title: c.name, desc: `${c.name} が載せたスキル`, path: '/u/' + c.id, body, noindex: !rows.some((r) => r.reviewed) }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60' } });
}

export const onRequestHead = headOf(onRequestGet);
