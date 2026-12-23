// POST /api/account {name, url?} … アカウントを作り、投稿キーを返す(メールもパスワードも要らない)
import { json } from '../_lib.js';
import { UserError } from '../_skills.js';
import { createAccount } from '../_accounts.js';
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch (e) { return json({ error: 'JSON で {"name": "作者の名前"} を送ってください' }, 400); }
  try { return json(await createAccount(env, request, b), 201, { 'cache-control': 'no-store' }); }
  catch (e) { if (e instanceof UserError) return json({ error: e.message }, 400); throw e; }
}
