// PUT /api/upload/<id>/<path>?t=<鍵> … MCP の add_content が返した URL に、ファイルを 1 つずつ送る
import { receiveUpload } from '../../../_contents.js';

export async function onRequestPut({ params, env, request }) {
  const path = (params.path || []).map(decodeURIComponent).join('/');
  const t = new URL(request.url).searchParams.get('t') || '';
  const [status, body] = await receiveUpload(env, params.id, path, t, request);
  return new Response(body, { status, headers: { 'content-type': status === 200 ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
