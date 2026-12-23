// アカウント(2026-12-23 代表:手順は可能なかぎり少なく、だれでも・AI でも作れてログインできること)
// 作るのに要るのは名前だけ。メールもパスワードも取らない。返る「投稿キー」がログインの代わり。サイトにはハッシュだけを置く。
import { newId, sha256hex, jstDay, SITE } from './_lib.js';
import { UserError } from './_skills.js';

const PER_DAY = 3, ALL_PER_DAY = 300;
const RESERVED = /zen\s*lab|ゼンラボ|エンタメスキル|entame[\s-]*skill|anthropic|openai|運営|公式|official|admin/i;

export async function createAccount(env, request, a) {
  const name = String((a && a.name) || '').normalize('NFKC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 30) throw new UserError('name(作者の名前)は 2〜30 文字です / name must be 2-30 characters');
  if (RESERVED.test(name)) throw new UserError('その名前は使えません / this name is reserved');
  const url = String((a && a.url) || '').trim();
  if (url && (url.length > 200 || !/^https:\/\/[^\s<>"]+$/.test(url))) throw new UserError('url は https:// で始まる 200 文字までです / url must start with https://');
  if (await env.DB.prepare('SELECT 1 FROM creators WHERE lower(name) = lower(?)').bind(name).first()) throw new UserError('その名前はもう使われています。別の名前にしてください / name already taken');
  const day = jstDay();
  const who = (await sha256hex(`entame-skill-signup:${day}:` + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
  const mine = await env.DB.prepare('INSERT INTO signups (day, who, n) VALUES (?, ?, 1) ON CONFLICT(day, who) DO UPDATE SET n = n + 1 RETURNING n').bind(day, who).first();
  const all = await env.DB.prepare('SELECT SUM(n) AS n FROM signups WHERE day = ?').bind(day).first();
  if (mine.n > PER_DAY || all.n > ALL_PER_DAY) throw new UserError('今日はこれ以上アカウントを作れません。明日もう一度ためしてください / too many accounts today, try again tomorrow');
  const id = newId(), key = 'es_' + newId(40), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO creators (id, name, url, created_at, trusted) VALUES (?, ?, ?, ?, 0)').bind(id, name, url || null, now),
    env.DB.prepare('INSERT INTO tokens (hash, creator_id, label, created_at) VALUES (?, ?, ?, ?)').bind(await sha256hex(key), id, 'signup', now),
  ]);
  return { creator_id: id, name, page: `${SITE}/u/${id}`, key, note: 'key はこの 1 回だけ表示します。なくすと再発行できません。人に見せず、公開の場所に置かないでください。Shown once and cannot be recovered. Keep it private.' };
}
