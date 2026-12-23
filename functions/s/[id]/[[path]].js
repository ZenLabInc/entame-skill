// /s/<id>/files/<path> … スキルの中のファイル 1 つ / /s/<id>/.well-known/agent-skills/index.json … このスキルだけの索引
import { getSkill, withSource, headOf, recordUse } from '../../_lib.js';
import { onRequestGet as skillPage } from '../[id].js';
import { skillIndex } from '../../_index.js';
// この道は /s/<id> そのもの(後ろに何も付かないとき)も受けるので、そのときはスキルのページに渡す
export async function onRequestGet(ctx) {
  const { params, env, request, waitUntil } = ctx;
  const p = (params.path || []).map(decodeURIComponent).join('/');
  if (!p) return skillPage(ctx);
  const s = await getSkill(env, params.id, { withFiles: true });
  if (s && p === '.well-known/agent-skills/index.json') return skillIndex(env, s);
  const f = s && p.startsWith('files/') && s.files.find((x) => x.path === p.slice(6));
  if (!f) return new Response('not found', { status: 404 });
  if (request.method === 'GET') waitUntil(recordUse(env, request, s.id, 'dl').catch(() => {}));
  // 投稿されたファイルは、どの種類でもただの文字として返す(サイトの中でページとして動かさない)
  return new Response(withSource(s.id, f.path, f.content), { headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "sandbox; default-src 'none'", 'cache-control': 'public, max-age=60' } });
}
export const onRequestHead = headOf(onRequestGet);
