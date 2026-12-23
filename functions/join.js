// /join … スキルを載せる(名前を入れるだけでアカウントができ、AI に貼る文が出る)
import { page, esc, headOf } from './_lib.js';
import { RULES, JOIN_MD } from './_join.js';
export async function onRequestGet({ request }) {
  if ((request.headers.get('accept') || '').includes('text/markdown')) return new Response(JOIN_MD, { headers: { 'content-type': 'text/markdown; charset=utf-8', vary: 'accept' } });
  const body = `<div class="wrap narrow guide">
<section class="dhero"><h1>スキルを載せる</h1><p class="lead">AI にこの文を貼るだけ。アカウント作りから投稿まで、AI が進めます。メールもパスワードも要りません。</p></section>
<pre id="ask">作ったスキルを、エンタメスキルに載せてください。
https://entame-skill.jp/join.md を読んで、そのとおりに進めてください。
作者の名前と、載せる内容は、先に私に確かめてください。</pre>
<p><button type="button" class="btn btn-primary btn-xl" data-copy="#ask"><span data-label>コピーする</span></button> <span class="copy-msg" data-copy-msg role="status" aria-live="polite"></span></p>
<h2>自分でアカウントを作る</h2>
<form id="join"><p><label for="jn">作者の名前(2〜30 文字。みんなに見えます)</label></p>
<p class="join-row"><input id="jn" name="name" required minlength="2" maxlength="30" autocomplete="off"><button class="btn btn-primary">作る</button></p></form>
<div id="done" hidden><p>できました。<b>投稿キーは今しか出ません。</b>大事な所に保存してください。</p><pre id="key"></pre><p><button type="button" class="btn btn-primary" data-copy="#key"><span data-label>キーをコピー</span></button> <a id="mypage">作者のページ</a></p></div>
<p id="err" role="alert"></p>
<h2>載せたあと</h2><p>URL はすぐ使えます。検索と一覧には、運営が中身を見てから出ます。</p>
<h2>約束</h2><ul>${RULES.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
</div>
<style>.guide pre+p{margin-top:16px}.guide label{display:block;margin-bottom:8px}.join-row{display:flex;gap:8px;flex-wrap:wrap}.join-row input{flex:1 1 220px;min-width:0;font:inherit;padding:12px 14px;border:2px solid #0f172a;border-radius:12px}#key{word-break:break-all;white-space:pre-wrap}#err{color:#b91c1c}</style>
<script>
document.getElementById('join').addEventListener('submit', async function (e) {
  e.preventDefault(); var b = this.querySelector('button'), er = document.getElementById('err'); b.disabled = true; er.textContent = '';
  try {
    var r = await fetch('/api/account', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: this.name.value }) }), d = await r.json();
    if (!r.ok) throw new Error(d.error);
    document.getElementById('key').textContent = d.key; document.getElementById('mypage').href = d.page; document.getElementById('done').hidden = false; this.hidden = true;
  } catch (x) { er.textContent = x.message || 'うまくいきませんでした。もう一度ためしてください'; b.disabled = false; }
});
</script>`;
  return new Response(page({ title: 'スキルを載せる', desc: 'ゲーム・アニメ・漫画・音楽・映像を AI で作るスキルを載せる方法。メールもパスワードも要りません。', path: '/join', md: '/join.md', body }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', vary: 'accept' } });
}
export const onRequestHead = headOf(onRequestGet);
