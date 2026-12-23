// /en/genre/<id> … ジャンルごとの英語のページ(検索と AI に見つけてもらうため)
import { CATS, GENRES, GENRE, SITE, esc, page, listSkills, jsonLd, headOf } from '../../_lib.js';
import { cardEn, CAT_LABEL } from '../index.js';
export async function onRequestGet({ params, env }) {
  const g = GENRE[params.id];
  if (!g || !g.en) return Response.redirect(SITE + '/en/', 302);
  const all = (await listSkills(env, {})).filter((r) => r.title_en), rows = all.filter((r) => r.genres.includes(params.id));
  const has = new Set(all.flatMap((r) => r.genres));
  const title = `${g.en} skills for AI agents`;
  const body = `<div class="wrap"><section class="dhero list-hero" style="--acc:${CATS[g.cat].acc}"><p class="kicker">${esc(CAT_LABEL[g.cat])}</p><h1>${esc(title)}</h1>
<p class="lead">${rows.length} free ${rows.length === 1 ? 'skill' : 'skills'} for ${esc(g.exEn)}. Works with Claude Code, Codex and Cursor.</p></section>
<div class="grid">${rows.map(cardEn).join('') || '<p class="find-msg">Nothing here yet.</p>'}</div>
<section class="genre-nav"><h2>Other genres</h2><div class="chip-links">${GENRES.filter((x) => x.en && x.id !== params.id && has.has(x.id)).map((x) => `<a class="chip-link" href="/en/genre/${x.id}">${esc(x.en)}</a>`).join('')}</div></section></div>
${jsonLd({ '@context': 'https://schema.org', '@type': 'ItemList', name: title, itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/en/s/${r.id}`, name: r.title_en })) })}`;
  return new Response(page({ lang: 'en', title, desc: `Free, MIT-licensed agent skills (SKILL.md) for ${g.exEn}. Each one comes with files your AI agent can use right away in Claude Code, Codex or Cursor.`, path: '/en/genre/' + params.id, alt: { ja: '/genre/' + params.id, en: '/en/genre/' + params.id }, body, acc: CATS[g.cat].acc, noindex: !rows.length }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
export const onRequestHead = headOf(onRequestGet);
