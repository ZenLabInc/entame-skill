// 2 人で遊ぶゲームの、招待リンクの受付(2026-12-25 代表)。
// 2 人のブラウザを直接つなぐ(WebRTC)ために、最初のあいさつ(SDP)だけを預かる。つながった後の通信はここを通らない。
// 遊ぶ人が書いた言葉は受け取らない。預かったものは、相手に渡したら消し、渡らなくても 15 分で読めなくする(次に部屋が作られたときに消す)。
//   POST /api/room              {game, offer}  → {code, key, ttl}   部屋を作る。key は作った人だけの合言葉
//   POST /api/room/<code>       {}             → {game, offer}      招待された人が読む
//   POST /api/room/<code>       {answer}       → {ok}               最初の 1 人だけ入れる。2 人目は 409
//   POST /api/room/<code>       {key}          → {answer}           作った人が待つ。最長 20 秒待って、まだなら {wait:true}
// ゲームは sandbox(出どころが null)で動くので CORS を開ける。Cookie は使わない。前もっての問い合わせ(OPTIONS)を減らすため、本文は text/plain で送ってよい
import { ID_RE, newId, sha256hex } from './_lib.js';

export const TTL = 15 * 60 * 1000;
const MAX_BODY = 12000, MAX_SDP = 8000, OPEN_MAX = 500, DAY_MAX = 40, WAIT_MS = 20000, STEP_MS = 2000;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const DDL = [
  'CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, game TEXT NOT NULL, key_hash TEXT NOT NULL, offer TEXT NOT NULL, answer TEXT, expires INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS rooms_expires ON rooms (expires)',
  'CREATE TABLE IF NOT EXISTS room_day (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who))',
];

const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const err = (status, error) => out({ error }, status);
// あいさつの形だけを通す(好きな文を置く場所にさせない)
const sdpOk = (s) => typeof s === 'string' && s.length <= MAX_SDP && s.startsWith('v=0\r\n') && /\r\na=fingerprint:/.test(s) && /\r\nm=application /.test(s) && !/\r\nm=(audio|video) /.test(s);

async function body(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY) return null;
  const t = await request.text();
  if (t.length > MAX_BODY) return null;
  try { const o = JSON.parse(t || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; }
}

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export async function createRoom({ request, env }) {
  const b = await body(request);
  if (!b || typeof b.game !== 'string' || !ID_RE.test(b.game) || !sdpOk(b.offer)) return err(400, 'bad_request');
  const db = env.DB, now = Date.now(), day = new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
  const g = await db.prepare("SELECT 1 AS ok FROM contents c JOIN skills s ON s.id = c.skill_id WHERE c.id = ? AND c.kind = 'game' AND c.status = 'ready' AND c.hidden = 0 AND s.hidden = 0").bind(b.game).first();
  if (!g) return err(404, 'no_game');
  await db.batch(DDL.map((q) => db.prepare(q)));
  // 人の印は、その日だけの塩をかけた IP のハッシュ(日をまたいで追えない)
  const who = (await sha256hex(`entame-skill-room:${day}:` + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
  await db.batch([db.prepare('DELETE FROM rooms WHERE expires < ?').bind(now), db.prepare('DELETE FROM room_day WHERE day < ?').bind(day)]);
  const mine = await db.prepare('INSERT INTO room_day (day, who, n) VALUES (?, ?, 1) ON CONFLICT (day, who) DO UPDATE SET n = n + 1 RETURNING n').bind(day, who).first();
  if (mine.n > DAY_MAX) return err(429, 'too_many');
  if ((await db.prepare('SELECT COUNT(*) AS n FROM rooms').first()).n >= OPEN_MAX) return err(503, 'busy');
  const code = newId(12), key = newId(32);
  await db.prepare('INSERT INTO rooms (code, game, key_hash, offer, expires) VALUES (?, ?, ?, ?, ?)').bind(code, b.game, await sha256hex(key), b.offer, now + TTL).run();
  return out({ code, key, ttl: TTL });
}

export async function useRoom({ request, env, params }, { wait = WAIT_MS, step = STEP_MS } = {}) {
  const code = params.code, b = await body(request);
  if (!b || !/^[A-Za-z0-9_-]{12}$/.test(code)) return err(400, 'bad_request');
  const db = env.DB;
  const get = async () => { try { return await db.prepare('SELECT game, key_hash, offer, answer FROM rooms WHERE code = ? AND expires >= ?').bind(code, Date.now()).first(); } catch (e) { if (/no such table/.test(String(e))) return null; throw e; } };
  let r = await get();
  if (!r) return err(404, 'expired');
  if (b.key !== undefined) {                     // 作った人が、相手を待つ
    if (typeof b.key !== 'string' || (await sha256hex(b.key)) !== r.key_hash) return err(403, 'bad_key');
    for (const end = Date.now() + wait; !r.answer && Date.now() + step <= end;) { await new Promise((f) => setTimeout(f, step)); r = await get(); if (!r) return err(404, 'expired'); }
    if (!r.answer) return out({ wait: true });
    await db.prepare('DELETE FROM rooms WHERE code = ?').bind(code).run();
    return out({ answer: r.answer });
  }
  if (b.answer !== undefined) {                  // 招待された人が、返事を置く
    if (!sdpOk(b.answer)) return err(400, 'bad_request');
    const w = await db.prepare('UPDATE rooms SET answer = ? WHERE code = ? AND answer IS NULL AND expires >= ?').bind(b.answer, code, Date.now()).run();
    return w.meta.changes ? out({ ok: true }) : err(409, 'full');
  }
  return r.answer ? err(409, 'full') : out({ game: r.game, offer: r.offer });
}
