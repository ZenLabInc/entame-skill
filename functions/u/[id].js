// 作者のページ /u/<id>(その作者が載せたスキルの一覧)
import { CATS, esc, page, listSkills } from '../_lib.js';
import { notFound } from '../s/[id].js';

export async function onRequestGet({ params, env }) {
  if (!/^[A-Za-z0-9]{10}$/.test(params.id)) return notFound();
  const c = await env.DB.prepare('SELECT id, name, url FROM creators WHERE id = ?').bind(params.id).first();
  if (!c) return notFound();
  const rows = await listSkills(env, { creator: c.id });
  const works = rows.reduce((n, r) => n + (r.works || 0), 0);
  const link = c.url && /^https:\/\//.test(c.url) ? `<p class="lead"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url.replace(/^https:\/\//, '').replace(/\/$/, ''))}</a></p>` : '';
  const cards = rows.map((r) => {
    const cat = CATS[r.category] || { label: '', acc: '#4f46e5' };
    return `<article class="card${r.buggy ? ' is-buggy' : ''}" style="--acc:${cat.acc}"><div class="tile${r.preview && r.preview.img ? ' has-media' : ''}" data-cat="${({game:'GAME',anime:'ANIME / MANGA','music-video':'MUSIC / VIDEO'})[r.category]||''}">${r.preview && r.preview.img ? `<img class="tile-media" src="${esc(r.preview.img)}" alt="" loading="lazy"><span class="tile-kind">${({game:'▶ 遊べる',video:'▶ 映像',image:'画像'})[r.preview.kind]||''}</span>` : ''}<h3 class="tile-t"><a href="/s/${r.id}">${esc(r.title)}</a></h3></div><div class="card-body">${r.buggy ? '<span class="badge-bug">⚠ バグ多め</span>' : ''}<p class="desc">${esc(r.summary)}</p><span class="by">${esc(cat.label)}${r.works ? `<span class="works-n">作品 ${r.works}</span>` : ''}</span></div></article>`;
  }).join('');
  const body = `<div class="wrap"><section class="dhero"><h1>${esc(c.name)}</h1>${link}<p class="stats"><b>${rows.length}</b> スキル<b>${works}</b> 作品</p></section>
<div class="grid">${cards || '<p class="find-msg">まだスキルはありません。</p>'}</div></div>`;
  return new Response(page({ title: c.name, desc: `${c.name} が載せたスキル`, path: '/u/' + c.id, body }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60' } });
}
