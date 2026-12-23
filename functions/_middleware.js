// /.well-known/agent-skills/index.json(スキルの索引。`npx skills add https://entame-skill.jp` などが読む。仕様:agent-skills-discovery 0.2.0)
// フォルダ名が点で始まる道は functions/ に置けるか分からないので、ここで受ける
import { rootIndex } from './_index.js';
export async function onRequest(ctx) {
  const p = new URL(ctx.request.url).pathname;
  if (p === '/.well-known/agent-skills/index.json' && ['GET', 'HEAD'].includes(ctx.request.method)) return rootIndex(ctx.env);
  // 公式の MCP Registry(registry.modelcontextprotocol.io)に、このドメインの持ち主だと示す公開鍵。秘密の鍵はリポジトリに置かない
  if (p === '/.well-known/mcp-registry-auth') return new Response('v=MCPv1; k=ed25519; p=6I5iDC2Y0GeK1F1pXYtWUN1GJ48g/5g0x+rVCQcbMxQ=\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return ctx.next();
}
