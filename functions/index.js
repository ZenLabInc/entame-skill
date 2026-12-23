// トップ(/)。静的な index.html に、カードとジャンルの切り替えをサーバーで差し込む(検索エンジンが JavaScript を待たずに読めるように)
import { GENRES, listSkills, cardHtml, esc, headOf } from './_lib.js';
import { onRequestGet as llms } from './llms.txt.js';
export async function onRequestGet({ request, env }) {
  if ((request.headers.get('accept') || '').includes('text/markdown')) return llms({ env });   // AI には、文字だけの案内を返す
  const res = await env.ASSETS.fetch(new URL('/index.html', request.url));
  let html = await res.text();
  try {
    const rows = await listSkills(env, {});
    html = html.replace('<!--SSR_CARDS-->', rows.map((r) => cardHtml(r)).join(''))
      .replace('</body>', `<script>window.GENRE_LABELS=${JSON.stringify(Object.fromEntries(GENRES.map((g) => [g.id, g.label])))}</script>\n</body>`)
      .replace('<!--GENRE_CHIPS-->', GENRES.map((g) => `<button type="button" data-g="${g.id}" data-g-cat="${g.cat}" aria-pressed="false" hidden>${esc(g.label)}</button>`).join(''));
  } catch (e) { /* 失敗しても静的なページを返す(カードは site.js が作る) */ }
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', vary: 'accept' } });
}

export const onRequestHead = headOf(onRequestGet);
