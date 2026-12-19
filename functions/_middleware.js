// HEAD で聞かれたら、GET と同じ答えの頭だけを返す(Pages Functions は onRequestGet だけだと HEAD に 404 を返すため)。
// リンクの確認やリンクのプレビューを作る仕組みの一部が HEAD を使う。
export async function onRequest(ctx) {
  if (ctx.request.method !== 'HEAD') return ctx.next();
  const res = await ctx.next(new Request(ctx.request.url, { method: 'GET', headers: ctx.request.headers }));
  return new Response(null, { status: res.status, statusText: res.statusText, headers: res.headers });
}
