// ジャンルのページ(/genre/<id>)と分野のページ(/category/<id>)の共通の作り。検索エンジンに読ませるため、カードはサーバーで作る
import { CATS, GENRES, GENRE, SITE, esc, page, listSkills, cardHtml, jsonLd } from './_lib.js';

const HD = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' };

function genreLinks(cat, current) {
  return GENRES.filter((g) => !cat || g.cat === cat).map((g) => `<a class="chip-link"${g.id === current ? ' aria-current="page"' : ''} href="/genre/${g.id}">${esc(g.label)}</a>`).join('');
}
function crumbs(items) {
  return jsonLd({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })) });
}
function itemList(rows) {
  return jsonLd({ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/s/${r.id}`, name: r.title })) });
}

export async function genrePage(env, id) {
  const g = GENRE[id];
  if (!g) return null;
  const cat = CATS[g.cat];
  const rows = await listSkills(env, { genre: id });
  const title = `AI で作る${g.label}のスキル`;
  const desc = `${g.label}(${g.ex})を、Claude Code・Codex・Cursor などの AI で作るためのスキル(Agent Skills・SKILL.md)。コピーして AI に貼るだけで使えます。`;
  const body = `<div class="wrap"><section class="dhero list-hero" style="--acc:${cat.acc}">
<p class="kicker">${esc(cat.label)} × AI スキル</p><h1>${esc(title)}</h1><p class="lead">${esc(desc)}</p></section>
<div class="grid">${rows.map((r) => cardHtml(r)).join('') || `<p class="find-msg">まだありません。${esc(g.label)}のスキルを作ったら、<a href="/mcp-guide/">MCP で載せて</a>ください。</p>`}</div>
<section class="genre-nav"><h2>${esc(cat.label)}のほかのジャンル</h2><div class="chip-links">${genreLinks(g.cat, id)}</div>
<p class="more-link"><a href="/genre/">ジャンルの一覧</a> · <a href="/category/${g.cat}">${esc(cat.label)}のスキル</a></p></section></div>
${crumbs([['エンタメスキル', '/'], [cat.label, '/category/' + g.cat], [g.label, '/genre/' + id]])}${rows.length ? itemList(rows) : ''}`;
  return new Response(page({ title, desc, path: '/genre/' + id, alt: g.en ? { ja: '/genre/' + id, en: '/en/genre/' + id } : null, body, acc: cat.acc, noindex: !rows.length }), { headers: HD });
}

export async function categoryPage(env, id) {
  const cat = CATS[id];
  if (!cat) return null;
  const rows = await listSkills(env, { category: id });
  const title = `AI で作る${cat.label}のスキル`;
  const ex = GENRES.filter((g) => g.cat === id).slice(0, 6).map((g) => g.label).join('・');
  const desc = `${cat.label}(${ex} など)を、Claude Code・Codex・Cursor などの AI で作るためのスキル(Agent Skills)の一覧。無料で、コピーして貼るだけで使えます。`;
  const body = `<div class="wrap"><section class="dhero list-hero" style="--acc:${cat.acc}">
<p class="kicker">AI スキル</p><h1>${esc(title)}</h1><p class="lead">${esc(desc)}</p>
<div class="chip-links">${genreLinks(id)}</div></section>
<div class="grid">${rows.map((r) => cardHtml(r, { showCat: false })).join('') || '<p class="find-msg">準備中です</p>'}</div></div>
${crumbs([['エンタメスキル', '/'], [cat.label, '/category/' + id]])}${rows.length ? itemList(rows) : ''}`;
  return new Response(page({ title, desc, path: '/category/' + id, body, acc: cat.acc, noindex: !rows.length }), { headers: HD });
}

export async function genreIndex(env) {
  const rows = await listSkills(env, {});
  const n = {}; for (const r of rows) for (const g of r.genres) n[g] = (n[g] || 0) + 1;
  const title = '日本のデジタルエンタメのジャンルから AI スキルを探す';
  const desc = 'VTuber・ボカロ・ゆっくり解説・ノベルゲーム・ガチャ・音ゲー・漫画など、日本のデジタルエンタメのジャンルごとに、AI で作るためのスキルを探せます。';
  const sec = Object.entries(CATS).map(([cid, c]) => `<section class="genre-nav" style="--acc:${c.acc}"><h2><a href="/category/${cid}">${esc(c.label)}</a></h2><div class="chip-links">${GENRES.filter((g) => g.cat === cid).map((g) => `<a class="chip-link" href="/genre/${g.id}">${esc(g.label)}${n[g.id] ? `<b>${n[g.id]}</b>` : ''}</a>`).join('')}</div></section>`).join('');
  const body = `<div class="wrap"><section class="dhero list-hero"><p class="kicker">GENRE</p><h1>${esc(title)}</h1><p class="lead">${esc(desc)}</p></section>${sec}</div>${crumbs([['エンタメスキル', '/'], ['ジャンル', '/genre/']])}`;
  return new Response(page({ title, desc, path: '/genre/', body }), { headers: HD });
}
