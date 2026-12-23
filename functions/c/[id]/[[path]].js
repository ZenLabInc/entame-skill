// GET /c/<id>/<path> … 「このスキルで作ったもの」のファイルを R2 から配る
// ゲームの HTML は CSP の sandbox で、サイトとは別の出どころとして動かす(サイトのクッキー・画面・保存に触れない)
import { ID_RE } from '../../_lib.js';
import { mimeOf, isHtml } from '../../_contents.js';

export async function onRequestGet({ params, env, request }) {
  const id = params.id, path = (params.path || []).join('/');
  if (!env.FILES || !ID_RE.test(id) || !path) return new Response('not found', { status: 404 });
  const c = await env.DB.prepare(
    "SELECT c.kind, c.entry, c.status, c.hidden, s.hidden AS skill_hidden FROM contents c JOIN skills s ON s.id = c.skill_id WHERE c.id = ?"
  ).bind(id).first();
  if (!c || c.status !== 'ready' || c.hidden || c.skill_hidden) return new Response('not found', { status: 404 });
  const range = request.headers.get('range');
  const obj = await env.FILES.get(`c/${id}/${path}`, range ? { range: request.headers } : {});
  if (!obj) return new Response('not found', { status: 404 });
  const h = new Headers();
  h.set('content-type', mimeOf(path));
  h.set('x-content-type-options', 'nosniff');
  h.set('accept-ranges', 'bytes');
  h.set('etag', obj.httpEtag);
  h.set('cache-control', 'public, max-age=86400');
  if (c.kind === 'game') {
    // 別の出どころ(opaque origin)で動くので、同じゲームの中のファイルを読めるように CORS を開ける
    h.set('access-control-allow-origin', '*');
    if (isHtml(path)) h.set('content-security-policy', 'sandbox allow-scripts allow-pointer-lock allow-popups' + (path === c.entry ? "; frame-ancestors 'self'" : ''));   // 入口以外は、見本の中の iframe から開ける(親が opaque origin なので 'self' に合わない)
  } else if (isHtml(path)) {
    return new Response('not found', { status: 404 });
  }
  let status = 200;
  if (range && obj.range) {
    const r = obj.range, start = r.offset ?? 0, len = r.length ?? (obj.size - start);
    h.set('content-range', `bytes ${start}-${start + len - 1}/${obj.size}`);
    h.set('content-length', String(len));
    status = 206;
  } else {
    h.set('content-length', String(obj.size));
  }
  return new Response(obj.body, { status, headers: h });
}
export async function onRequestHead(ctx) {
  const r = await onRequestGet(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
}
