// リポジトリの skills/ は GitHub で配るための写し。サイトではスキルのページへ送る
export function onRequest() { return Response.redirect('https://entame-skill.jp/', 302); }
