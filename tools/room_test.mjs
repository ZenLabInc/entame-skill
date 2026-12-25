// 招待リンクの受付(functions/_room.js)を、手元の SQLite で動かして確かめる。
//   node tools/room_test.mjs           点検
//   node tools/room_test.mjs serve 8791  手元の受付を立てる(ゲームを載せる前に、2 つの窓で試すため。どの game も通す)
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import { createRoom, useRoom, preflight, TTL } from '../functions/_room.js';

function env() {
  const s = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...b) => st(q, b), first: async () => s.prepare(q).get(...a) ?? null, run: async () => ({ meta: { changes: Number(s.prepare(q).run(...a).changes) } }) });
  s.exec("CREATE TABLE skills (id TEXT, hidden INT); CREATE TABLE contents (id TEXT, skill_id TEXT, kind TEXT, status TEXT, hidden INT); INSERT INTO skills VALUES ('S', 0); INSERT INTO contents VALUES ('Game000001','S','game','ready',0), ('Hide000001','S','game','ready',1), ('Imag000001','S','image','ready',0)");
  return { raw: s, DB: { prepare: (q) => st(q), batch: async (l) => { for (const x of l) await x.run(); } } };
}
const req = (b, ip = '1.1.1.1') => new Request('http://x/', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { 'cf-connecting-ip': ip } });
const SDP = (x) => `v=0\r\no=- ${x} 2 IN IP4 127.0.0.1\r\ns=-\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 AA\r\n`;

if (process.argv[2] === 'serve') {
  const e = env();
  http.createServer(async (q, r) => {
    let t = ''; for await (const c of q) t += c;
    const m = /^\/api\/room(?:\/([^/?]+))?$/.exec(q.url); let a;
    if (q.method === 'OPTIONS') a = preflight();
    else if (!m || q.method !== 'POST') a = new Response('{}', { status: 404 });
    else {
      if (!m[1]) try { const g = JSON.parse(t).game; if (/^[A-Za-z0-9]{10}$/.test(g)) e.raw.prepare("INSERT INTO contents SELECT ?, 'S', 'game', 'ready', 0 WHERE NOT EXISTS (SELECT 1 FROM contents WHERE id = ?)").run(g, g); } catch { /* 下で断る */ }
      a = m[1] ? await useRoom({ request: req(t), env: e, params: { code: m[1] } }) : await createRoom({ request: req(t), env: e });
    }
    r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(await a.text());
  }).listen(Number(process.argv[3]) || 8791, '127.0.0.1', () => console.log('http://localhost:' + (process.argv[3] || 8791) + '/api/room'));
} else {
  let bad = 0; const ok = (n, c) => { console.log((c ? 'OK  ' : 'NG  ') + n); if (!c) bad++; };
  const e = env(), T = { wait: 60, step: 20 };
  const mk = async (b, ip) => { const r = await createRoom({ request: req(b, ip), env: e }); return [r.status, await r.json(), r]; };
  const us = async (c, b, t = T) => { const r = await useRoom({ request: req(b), env: e, params: { code: c } }, t); return [r.status, await r.json()]; };
  ok('表がまだ無いときに読むと期限切れ', (await us('abcdefghijkl', {}))[0] === 404);
  const [s0, room, r0] = await mk({ game: 'Game000001', offer: SDP(1) }); const c = room.code;
  ok('部屋を作れる', s0 === 200 && c.length === 12 && room.key.length === 32 && r0.headers.get('access-control-allow-origin') === '*');
  ok('合言葉をそのまま残さない', e.raw.prepare('SELECT key_hash k FROM rooms').get().k !== room.key);
  ok('まだ来ていなければ待て', (await us(c, { key: room.key }))[1].wait === true);
  ok('違う合言葉は断る', (await us(c, { key: 'x' }))[0] === 403);
  ok('招待された人が読める', (await us(c, {}))[1].offer === SDP(1));
  ok('ただの文は置けない', (await us(c, { answer: 'hello' }))[0] === 400);
  const w = us(c, { key: room.key }, { wait: 2000, step: 20 });
  const two = await Promise.all([us(c, { answer: SDP(2) }), us(c, { answer: SDP(3) })]);
  ok('同時に来ても入れるのは 1 人', two.map((x) => x[0]).sort().join() === '200,409');
  ok('待っている人に返事が届く', [SDP(2), SDP(3)].includes((await w)[1].answer));
  ok('渡したら消える', e.raw.prepare('SELECT COUNT(*) n FROM rooms').get().n === 0 && (await us(c, {}))[0] === 404);
  for (const [n, b, st] of [['無いゲーム', { game: 'None000001', offer: SDP(1) }, 404], ['隠したゲーム', { game: 'Hide000001', offer: SDP(1) }, 404], ['絵', { game: 'Imag000001', offer: SDP(1) }, 404], ['ただの文', { game: 'Game000001', offer: 'hello' }, 400], ['映像つき', { game: 'Game000001', offer: SDP(1) + 'm=video 9 X\r\n' }, 400], ['大きすぎ', { game: 'Game000001', offer: SDP(1) + 'a'.repeat(9000) }, 400], ['壊れた JSON', '{', 400]]) ok(n + 'は断る', (await mk(b, '2.2.2.2'))[0] === st);
  const [, old] = await mk({ game: 'Game000001', offer: SDP(1) }, '3.3.3.3'); e.raw.prepare('UPDATE rooms SET expires = ?').run(Date.now() - 1);
  ok('期限が切れたら読めない', (await us(old.code, {}))[0] === 404);
  await mk({ game: 'Game000001', offer: SDP(1) }, '3.3.3.3'); ok('切れた部屋は次に作るとき消える', e.raw.prepare('SELECT COUNT(*) n FROM rooms').get().n === 1 && TTL === 900000);
  let last; for (let i = 0; i < 41; i++) last = await mk({ game: 'Game000001', offer: SDP(1) }, '4.4.4.4'); ok('同じ所から 1 日 40 部屋まで', last[0] === 429);
  const ins = e.raw.prepare('INSERT INTO rooms VALUES (?,?,?,?,NULL,?)'); for (let i = 0; i < 500; i++) ins.run('f' + i, 'g', 'k', 'o', Date.now() + 1e6);
  ok('開いている部屋が 500 で止まる', (await mk({ game: 'Game000001', offer: SDP(1) }, '5.5.5.5'))[0] === 503);
  console.log(bad ? `${bad} 件だめ` : '全部 OK'); process.exit(bad ? 1 : 0);
}
