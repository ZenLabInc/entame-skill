// /.well-known/agent-skills/index.json(スキルの索引。`npx skills add https://entame-skill.jp` などが読む。仕様:agent-skills-discovery 0.2.0)
// フォルダ名が点で始まる道は functions/ に置けるか分からないので、ここで受ける
import { rootIndex } from './_index.js';
export async function onRequest(ctx) {
  const p = new URL(ctx.request.url).pathname;
  if (p === '/.well-known/agent-skills/index.json' && ['GET', 'HEAD'].includes(ctx.request.method)) return rootIndex(ctx.env);
  return ctx.next();
}
