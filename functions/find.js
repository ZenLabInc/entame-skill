// /find?q=作りたいもの … AI が URL を 1 つ開くだけで「さがす → 選ぶ → 使う」まで進める入口(2026-12-23 代表「AI ネイティブのツールを自分で作っても良い」)
// 入れる道具もアカウントも要らない。言葉で当たったものと、全スキルの短い一覧を返し、相手の AI が選ぶ(functions/_choose.js)
// /find?miss=1&q=… … 合うものが無かったという知らせ。次に作るスキルを決めるのに使う
import { SITE, listSkills, rank, logSearch, headOf } from './_lib.js';
import { findMarkdown } from './_choose.js';
export async function onRequestGet({ request, env, waitUntil }) {
  const u = new URL(request.url), q = (u.searchParams.get('q') || '').trim().slice(0, 200), miss = u.searchParams.get('miss') === '1';
  const count = (n, m) => { if (q && request.method === 'GET') waitUntil(logSearch(env, request, q, n, m).catch(() => {})); };
  let body;
  if (!q) body = `# Find a skill

Open ${SITE}/find?q=WHAT+YOU+WANT+TO+MAKE (Japanese or English). Add who it is for or what you have, if it helps. Example: ${SITE}/find?q=lyric+video

All skills: ${SITE}/llms.txt
`;
  else if (miss) {
    count(0, true);
    body = `# Noted

Thank you. Carry on without a skill. / ありがとうございます。スキルなしで進めてください。
`;
  } else {
    const all = await listSkills(env, { limit: 500 }), hits = rank(all, q);
    count(hits.length);
    body = findMarkdown(q, hits, all);
  }
  return new Response(body, { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': miss ? 'no-store' : 'public, max-age=60', 'x-robots-tag': 'noindex', 'access-control-allow-origin': '*' } });
}
export const onRequestHead = headOf(onRequestGet);
