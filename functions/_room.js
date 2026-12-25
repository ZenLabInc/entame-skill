// 1〜4 人で遊ぶゲームの、招待リンクの受付(2026-12-25 代表)。1 本のリンクで、部屋を作った人のほかに 3 人まで入れる。
// 部屋を作った人と、それぞれの相手のブラウザを直接つなぐ(WebRTC)ために、最初のあいさつ(SDP)だけを預かる。つながった後の通信はここを通らない。
// 遊ぶ人が書いた言葉は受け取らない。預かったものは、相手に渡したら消し、渡らなくても 15 分で読めなくする(次に部屋が作られたときに消す)。
//   POST /api/room         {game, offers:[1〜3 個]} → {code, key, ttl}         部屋を作る。offers は席の数だけ(席ごとに別の接続)。key は作った人だけの合言葉
//   POST /api/room/<code>  {}                       → {game, slot, offer, seats}  招待された人が、空いている席を読む(読んだだけでは席は埋まらない)
//   POST /api/room/<code>  {slot, answer}           → {ok, slot}                  席に着く。先に取られたら 409 taken → もう一度 {} から
//   POST /api/room/<code>  {key, got:[受け取った席]} → {answers:[{slot, answer}]}  作った人が待つ。最長 20 秒。まだなら {wait:true}、全員ぶん受け取ったら {done:true}
//   POST /api/room/<code>  {key, close:true}        → {ok}                        受付を閉じる(途中参加を止める)
//   満員は 409 full、期限切れは 404 expired
// ゲームは sandbox(出どころが null)で動くので CORS を開ける。Cookie は使わない。前もっての問い合わせ(OPTIONS)を減らすため、本文は text/plain で送ってよい
import { ID_RE, newId, sha256hex } from './_lib.js';

export const TTL = 15 * 60 * 1000;
const SEATS = 3, MAX_BODY = 28000, MAX_SDP = 8000, OPEN_MAX = 500, DAY_MAX = 40, WAIT_MS = 20000, STEP_MS = 2000;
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
  if (!b || typeof b.game !== 'string' || !ID_RE.test(b.game) || !Array.isArray(b.offers) || b.offers.length < 1 || b.offers.length > SEATS || !b.offers.every(sdpOk)) return err(400, 'bad_request');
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
  await db.prepare('INSERT INTO rooms (code, game, key_hash, offer, expires) VALUES (?, ?, ?, ?, ?)').bind(code, b.game, await sha256hex(key), JSON.stringify(b.offers), now + TTL).run();
  return out({ code, key, ttl: TTL });
}

export async function useRoom({ request, env, params }, { wait = WAIT_MS, step = STEP_MS } = {}) {
  const code = params.code, b = await body(request);
  if (!b || !/^[A-Za-z0-9]{12}$/.test(code)) return err(400, 'bad_request');
  const db = env.DB;
  const get = async () => {
    try {
      const r = await db.prepare('SELECT game, key_hash, offer, answer FROM rooms WHERE code = ? AND expires >= ?').bind(code, Date.now()).first();
      return r && { ...r, offers: JSON.parse(r.offer), answers: JSON.parse(r.answer || '{}') };
    } catch (e) { if (/no such table/.test(String(e))) return null; throw e; }
  };
  let r = await get();
  if (!r) return err(404, 'expired');
  if (b.key !== undefined) {                     // 作った人:待つ・閉じる
    if (typeof b.key !== 'string' || (await sha256hex(b.key)) !== r.key_hash) return err(403, 'bad_key');
    const del = () => db.prepare('DELETE FROM rooms WHERE code = ?').bind(code).run();
    if (b.close === true) { await del(); return out({ ok: true }); }
    const got = new Set((Array.isArray(b.got) ? b.got : []).map(Number));
    const fresh = () => Object.entries(r.answers).map(([k, answer]) => ({ slot: Number(k.slice(1)), answer })).filter((x) => !got.has(x.slot));
    if (r.offers.every((_, i) => got.has(i))) { await del(); return out({ answers: [], done: true }); }   // 全員ぶん受け取った
    for (const end = Date.now() + wait; !fresh().length && Date.now() + step <= end;) { await new Promise((f) => setTimeout(f, step)); r = await get(); if (!r) return err(404, 'expired'); }
    return out(fresh().length ? { answers: fresh() } : { wait: true });
  }
  if (b.answer !== undefined) {                  // 招待された人が、返事を置く。同じ席に 2 人来たら、先の 1 人だけ
    if (!Number.isInteger(b.slot) || b.slot < 0 || b.slot >= r.offers.length || !sdpOk(b.answer)) return err(400, 'bad_request');
    const at = `$.s${b.slot}`;
    const w = await db.prepare("UPDATE rooms SET answer = json_set(COALESCE(answer, '{}'), ?, ?) WHERE code = ? AND json_extract(COALESCE(answer, '{}'), ?) IS NULL AND expires >= ?").bind(at, b.answer, code, at, Date.now()).run();
    return w.meta.changes ? out({ ok: true, slot: b.slot }) : err(409, 'taken');
  }
  const slot = r.offers.findIndex((_, i) => !r.answers[`s${i}`]);
  return slot < 0 ? err(409, 'full') : out({ game: r.game, slot, offer: r.offers[slot], seats: r.offers.length });
}
