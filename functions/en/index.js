// /en/ … 英語のトップ(中身は日本のエンタメ、届ける相手は世界。2026-12-23)
import { CATS, GENRES, SITE, esc, page, listSkills, cardHtml, jsonLd, headOf } from '../_lib.js';
import { onRequestGet as llms } from '../llms.txt.js';
export const CAT_LABEL = { game: 'Games', anime: 'Anime & manga', 'music-video': 'Music & video' };
export const cardEn = (r) => cardHtml(r, { en: true });
export async function onRequestGet({ request, env }) {
  if ((request.headers.get('accept') || '').includes('text/markdown')) return llms({ env });
  const rows = (await listSkills(env, {})).filter((r) => r.title_en);
  const body = `<div class="wrap"><section class="dhero list-hero"><p class="kicker">ENTAME SKILL</p>
<h1>Make Japanese-style games, anime and music with your AI agent</h1>
<p class="lead">${rows.length} free skills for Claude Code, Codex and Cursor. Gacha reveals, visual novels, doujinshi, VTuber parts, lyric videos and more. Play or watch what each one makes, then hand it to your agent. No account needed.</p></section>
<div class="narrow guide"><p>To let your agent find the right skill by itself, run this once:</p><pre id="t">npx skills add ZenLabInc/entame-skill --skill entame-skill</pre>
<p style="margin-top:16px"><button type="button" class="btn btn-primary" data-copy="#t"><span data-label>Copy</span></button></p></div>
${Object.keys(CATS).map((c) => `<section class="genre-nav" id="${c}"><h2>${esc(CAT_LABEL[c])}</h2><div class="grid">${rows.filter((r) => r.category === c).map(cardEn).join('')}</div></section>`).join('')}
<section class="genre-nav"><h2>Browse by genre</h2><div class="chip-links">${GENRES.filter((g) => g.en && rows.some((r) => r.genres.includes(g.id))).map((g) => `<a class="chip-link" href="/en/genre/${g.id}">${esc(g.en)}</a>`).join('')}</div></section></div>
${jsonLd({ '@context': 'https://schema.org', '@type': 'ItemList', name: 'AI agent skills for Japanese-style games, anime, manga, music and video', itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/en/s/${r.id}`, name: r.title_en })) })}`;
  return new Response(page({ lang: 'en', title: 'Free AI skills for Japanese-style games, anime, manga and music', desc: 'Free, MIT-licensed agent skills (SKILL.md) for Claude Code, Codex and Cursor: gacha animation, visual novels, rhythm games, doujinshi, Live2D parts, lyric videos and more, each with a demo.', path: '/en/', alt: { ja: '/', en: '/en/' }, md: '/llms.txt', body }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', vary: 'accept' } });
}
export const onRequestHead = headOf(onRequestGet);
