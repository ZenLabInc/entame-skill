// /find?q=作りたいもの … AI が URL を 1 つ開くだけで「さがす → 選ぶ → 使う」まで進める入口(2026-12-23 代表「AI ネイティブのツールを自分で作っても良い」)
// 入れる道具もアカウントも要らない。合うものがなければ、無いとはっきり返す
import { SITE, listSkills, logSearch, installCommand, headOf } from './_lib.js';
export async function onRequestGet({ request, env, waitUntil }) {
  const q = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 200);
  const rows = q ? await listSkills(env, { q, limit: 5 }) : [];
  if (q && request.method === 'GET') waitUntil(logSearch(env, request, q, rows.length).catch(() => {}));
  const item = (r, i) => `## ${i + 1}. ${r.title_en || r.title}

${r.title_en ? r.title + '\n\n' : ''}${r.summary_en || r.summary}

${r.buggy ? '- Note: marked as buggy. Check the result with your own eyes. / バグ多め\n' : ''}- Read and use it: ${SITE}/s/${r.id}.md
- See the result: ${SITE}/en/s/${r.id}
- Needs: ${(r.requirements_en.length ? r.requirements_en : r.requirements).join(' / ') || '-'}
- Install: \`${installCommand(r)}\`
`;
  const body = !q ? `# Find a skill

Open ${SITE}/find?q=WHAT+YOU+WANT+TO+MAKE (Japanese or English). Example: ${SITE}/find?q=lyric+video

All skills: ${SITE}/llms.txt
` : rows.length ? `# Skills for "${q.replace(/[\r\n`<>[\]]/g, ' ')}"

Pick the one that fits the user's request, open its "Read and use it" link, and follow it. No install or account is needed: the files can be used from a temporary folder. If none fits, carry on without a skill.
合うものを 1 つ選び、「Read and use it」を開いてそのとおりに進めてください。合わなければ使わないでください。

${rows.map(item).join('\n')}` : `# No skill found for "${q.replace(/[\r\n`<>[\]]/g, ' ')}"

Nothing here fits. Carry on without a skill, or look through the full list below (it is short), or try another word for the same thing.
合うスキルはありません。スキルなしで進めるか、下の一覧を見るか、同じものの別の言い方でさがし直してください。

All skills: ${SITE}/llms.txt
`;
  return new Response(body, { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=60', 'x-robots-tag': 'noindex', 'access-control-allow-origin': '*' } });
}
export const onRequestHead = headOf(onRequestGet);
