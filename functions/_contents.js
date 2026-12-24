// 「このスキルで作ったもの」(2026-12-19 代表:スキルを載せるとき、そのスキルで作ったゲーム・映像・画像も載せ、サイトで遊べて見られるようにする)
// ファイルの中身は R2(束ね名 FILES)に置き、目録は D1 の contents / content_files に置く。
// 載せ方:MCP の add_content で目録を作る → 返った 1 時間だけ使える URL に、ファイルを 1 つずつ PUT する → 全部そろうと公開される。
// 見せ方:/c/<id>/<path> で配る。ゲームのファイルは CSP の sandbox で、サイトとは別の出どころとして動かす(サイトのクッキーや画面に触れない)。
import { newId, sha256hex, ID_RE, SITE } from './_lib.js';
import { UserError } from './_skills.js';

export const KINDS = {
  game: { label: 'ゲーム', verb: '遊べる' },
  video: { label: '映像', verb: '映像' },
  image: { label: '画像', verb: '画像' },
};
const MB = 1024 * 1024;
export const CLIMITS = { perSkill: 12, files: 200, fileBytes: 95 * MB, total: { game: 60 * MB, video: 95 * MB, image: 30 * MB }, title: 60, ttl: 60 * 60 * 1000, thumbBytes: 100 * 1024 };
// 一覧には何十枚も並ぶので、一覧に出る絵は軽いものだけを受け取る(2026-12-24 代表)
const SHRINK = 'ffmpeg -i <元の絵> -vf scale=960:-2 -quality 75 thumb.webp(webp が使えなければ ffmpeg -i <元の絵> -vf scale=640:-2 -q:v 5 thumb.jpg)';

const TYPES = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4',
  mp4: 'video/mp4', webm: 'video/webm',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', wasm: 'application/wasm',
  woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf',
};
const IMG = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'];
const ALLOW = {
  game: Object.keys(TYPES),
  video: ['mp4', 'webm', ...IMG],
  image: IMG,
};
const ext = (p) => (/\.([a-z0-9]+)$/i.exec(p) || [, ''])[1].toLowerCase();
export const mimeOf = (p) => TYPES[ext(p)] || 'application/octet-stream';
export const isHtml = (p) => ['html', 'htm'].includes(ext(p));
export const contentUrl = (id, path) => `${SITE}/c/${id}/${String(path).split('/').map(encodeURIComponent).join('/')}`;

function cleanPath(p) {
  const path = String(p || '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!path || path.startsWith('/') || path.length > 200 || path.split('/').some((x) => !x || x === '.' || x === '..') || !/^[\w.\-\/]+$/.test(path))
    throw new UserError(`ファイルの場所が正しくありません:${path || '(空)'}(英数字と - _ . / だけ)`);
  return path;
}

// add_content:目録を作り、ファイルごとの PUT の URL を返す
export async function addContent(env, creator, a) {
  if (!env.FILES) throw new UserError('作ったものを置く場所(R2)を準備中です。準備ができるまで、スキルだけを載せてください。');
  const skillId = String(a.skill_id || '').replace(/^.*\/s\//, '').replace(/[/?#].*$/, '');
  const skill = ID_RE.test(skillId) && await env.DB.prepare('SELECT id, creator_id FROM skills WHERE id = ?').bind(skillId).first();
  if (!skill) throw new UserError('スキルが見つかりません(skill_id)');
  if (skill.creator_id !== creator.id) throw new UserError('自分が載せたスキルにだけ付けられます');
  if (!creator.trusted && !(await env.DB.prepare('SELECT 1 FROM skills WHERE id = ? AND reviewed = 1').bind(skillId).first())) throw new UserError('作ったものは、スキルが運営の確認を通ってから付けられます');
  const kind = String(a.kind || '');
  if (!KINDS[kind]) throw new UserError('kind は game・video・image のどれかです');
  const title = String(a.title || '').trim();
  if (!title || title.length > CLIMITS.title) throw new UserError(`title は 1〜${CLIMITS.title} 文字です`);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM contents WHERE skill_id = ?').bind(skillId).first();
  if (n.n >= CLIMITS.perSkill) throw new UserError(`1 つのスキルに付けられるのは ${CLIMITS.perSkill} 個までです。remove_content で古いものを外してください`);

  const files = Array.isArray(a.files) ? a.files : [];
  if (!files.length || files.length > CLIMITS.files) throw new UserError(`files は 1〜${CLIMITS.files} 個です`);
  const seen = new Set(); let total = 0;
  const list = files.map((f) => {
    const path = cleanPath(f && f.path);
    if (seen.has(path)) throw new UserError(`同じ場所のファイルが 2 つあります:${path}`);
    seen.add(path);
    if (!ALLOW[kind].includes(ext(path))) throw new UserError(`${path}:${KINDS[kind].label}には ${ALLOW[kind].join('・')} のファイルだけ載せられます`);
    const bytes = Number(f.bytes);
    if (!Number.isInteger(bytes) || bytes <= 0 || bytes > CLIMITS.fileBytes) throw new UserError(`${path}:bytes(ファイルの大きさ)が正しくありません(1 ファイル ${CLIMITS.fileBytes / MB} MB まで)`);
    const sha = String(f.sha256 || '').toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sha)) throw new UserError(`${path}:sha256 が正しくありません(shasum -a 256 の値)`);
    total += bytes;
    return { path, bytes, sha };
  });
  if (total > CLIMITS.total[kind]) throw new UserError(`${KINDS[kind].label}は合わせて ${CLIMITS.total[kind] / MB} MB までです`);

  const pick = (v, test, msg) => { if (v == null || v === '') return null; const p = cleanPath(v); if (!seen.has(p) || !test(p)) throw new UserError(msg); return p; };
  let entry = pick(a.entry, () => true, 'entry は files の中のファイルを指してください');
  if (kind === 'game') {
    entry = entry || (seen.has('index.html') ? 'index.html' : null);
    if (!entry || !isHtml(entry)) throw new UserError('ゲームは、開く HTML を entry で指してください(既定は index.html)');
  } else if (kind === 'video') {
    entry = entry || (list.find((f) => ['mp4', 'webm'].includes(ext(f.path))) || {}).path;
    if (!entry || !['mp4', 'webm'].includes(ext(entry))) throw new UserError('映像は mp4 か webm を entry で指してください');
  } else {
    entry = entry || list[0].path;
  }
  const thumb = pick(a.thumb, (p) => IMG.includes(ext(p)), 'thumb は files の中の画像(png・jpg・webp など)を指してください')
    || (kind === 'image' ? entry : null);
  const tf = thumb && list.find((f) => f.path === thumb);
  if (tf && tf.bytes > CLIMITS.thumbBytes) throw new UserError(`${thumb}:一覧に出る絵は ${CLIMITS.thumbBytes / 1024} KB までです(いま ${Math.ceil(tf.bytes / 1024)} KB)。縮めた絵を files に足し、thumb で指してください${kind === 'image' ? '(元の絵は entry のまま、大きくてもかまいません)' : ''}。縮め方の例:${SHRINK}`);

  const id = newId();
  const token = newId(32);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO contents (id, skill_id, creator_id, kind, title, entry, thumb, status, total_bytes, upload_hash, upload_expires, created_at, hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)')
      .bind(id, skillId, creator.id, kind, title, entry, thumb, 'uploading', total, await sha256hex(token), now + CLIMITS.ttl, now),
    ...list.map((f) => env.DB.prepare('INSERT INTO content_files (content_id, path, mime, bytes, sha256, done) VALUES (?, ?, ?, ?, ?, 0)').bind(id, f.path, mimeOf(f.path), f.bytes, f.sha)),
  ]);
  return {
    content_id: id,
    status: 'uploading',
    how: 'それぞれのファイルを、upload の url に PUT してください(例:curl -sS --fail -T <ファイル> "<url>")。全部そろうと公開され、スキルのページに出ます。url は 1 時間だけ使えます。url には一時的な鍵が入っているので、記録やログに残さないでください。',
    expires_at: new Date(now + CLIMITS.ttl).toISOString(),
    upload: list.map((f) => ({ path: f.path, bytes: f.bytes, url: `${SITE}/api/upload/${id}/${f.path.split('/').map(encodeURIComponent).join('/')}?t=${token}` })),
    url_when_ready: contentUrl(id, entry),
    ...(thumb ? {} : { note: `一覧に出る絵(thumb)がありません。人は絵を見て選ぶので、画面の絵を thumb に付けて載せ直すことを勧めます。縮め方の例:${SHRINK}` }),
  };
}

// set_thumb:載せてあるものの、一覧に出る絵だけを差し替える。元のファイルは消さない。絵が届くまでは、いまの絵のまま
export async function setThumb(env, creator, a) {
  if (!env.FILES) throw new UserError('作ったものを置く場所(R2)を準備中です');
  const id = String(a.content_id || '');
  const c = ID_RE.test(id) && await env.DB.prepare('SELECT id, creator_id, status FROM contents WHERE id = ?').bind(id).first();
  if (!c) throw new UserError('見つかりません(content_id)');
  if (c.creator_id !== creator.id) throw new UserError('自分が載せたものだけ直せます');
  if (c.status !== 'ready') throw new UserError('まだファイルがそろっていません。先に add_content のファイルを全部送ってください');
  const e = String(a.type || 'webp').toLowerCase(), bytes = Number(a.bytes), sha = String(a.sha256 || '').toLowerCase();
  if (!IMG.includes(e)) throw new UserError(`type は ${IMG.join('・')} のどれかです`);
  if (!Number.isInteger(bytes) || bytes <= 0 || bytes > CLIMITS.thumbBytes) throw new UserError(`一覧に出る絵は ${CLIMITS.thumbBytes / 1024} KB までです。縮め方の例:${SHRINK}`);
  if (!/^[0-9a-f]{64}$/.test(sha)) throw new UserError('sha256 が正しくありません(shasum -a 256 の値)');
  const path = `thumb-${sha.slice(0, 12)}.${e}`, token = newId(32), until = Date.now() + CLIMITS.ttl;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM content_files WHERE content_id = ? AND (done = 0 OR path = ?)').bind(id, path),
    env.DB.prepare('INSERT INTO content_files (content_id, path, mime, bytes, sha256, done) VALUES (?, ?, ?, ?, ?, 0)').bind(id, path, mimeOf(path), bytes, sha),
    env.DB.prepare('UPDATE contents SET upload_hash = ?, upload_expires = ? WHERE id = ?').bind(await sha256hex(token), until, id),
  ]);
  return { content_id: id, how: '絵を upload の url に PUT してください(curl -sS --fail -T <絵> "<url>")。届くと、一覧の絵が替わります。url は 1 時間だけ使え、一時的な鍵が入っているので記録に残さないでください。',
    upload: [{ path, bytes, url: `${SITE}/api/upload/${id}/${path}?t=${token}` }] };
}

// PUT /api/upload/<id>/<path>?t=<鍵>
export async function receiveUpload(env, id, path, token, request) {
  if (!env.FILES) return [503, '準備中です'];
  if (!ID_RE.test(id) || !token) return [404, 'not found'];
  const c = await env.DB.prepare('SELECT * FROM contents WHERE id = ?').bind(id).first();
  if (!c || c.upload_hash !== await sha256hex(token)) return [403, '鍵が正しくありません'];
  if (Date.now() > c.upload_expires) return [410, '鍵の期限(1 時間)が切れました。add_content からやり直してください'];
  const f = await env.DB.prepare('SELECT * FROM content_files WHERE content_id = ? AND path = ?').bind(id, path).first();
  if (!f) return [404, `${path} は目録にありません`];
  const buf = await request.arrayBuffer();
  if (buf.byteLength !== f.bytes) return [400, `${path}:大きさが目録と違います(目録 ${f.bytes}・届いた ${buf.byteLength})`];
  const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (sha !== f.sha256) return [400, `${path}:sha256 が目録と違います`];
  await env.FILES.put(`c/${id}/${path}`, buf, { httpMetadata: { contentType: f.mime } });
  await env.DB.prepare('UPDATE content_files SET done = 1 WHERE content_id = ? AND path = ?').bind(id, path).run();
  const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM content_files WHERE content_id = ? AND done = 0').bind(id).first();
  if (!left.n && c.status === 'ready') await env.DB.prepare('UPDATE contents SET thumb = ?, upload_hash = NULL WHERE id = ?').bind(path, id).run();   // set_thumb の絵が届いた
  else if (!left.n) await env.DB.prepare("UPDATE contents SET status = 'ready', upload_hash = NULL WHERE id = ?").bind(id).run();
  return [200, JSON.stringify({ path, sha256: sha, left: left.n, ready: !left.n, url: !left.n ? contentUrl(id, c.entry) : undefined })];
}

// remove_content:外す(ファイルも消す)
export async function removeContent(env, creator, a) {
  const id = String(a.content_id || '');
  const c = ID_RE.test(id) && await env.DB.prepare('SELECT * FROM contents WHERE id = ?').bind(id).first();
  if (!c) throw new UserError('見つかりません(content_id)');
  if (c.creator_id !== creator.id) throw new UserError('自分が載せたものだけ外せます');
  const { results } = await env.DB.prepare('SELECT path FROM content_files WHERE content_id = ?').bind(id).all();
  if (env.FILES && results && results.length) await env.FILES.delete(results.map((r) => `c/${id}/${r.path}`));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM content_files WHERE content_id = ?').bind(id),
    env.DB.prepare('DELETE FROM contents WHERE id = ?').bind(id),
  ]);
  return { removed: id };
}

// スキルに付いた、公開中のもの(並びは載せた順)
export async function contentsOf(env, skillId) {
  const { results } = await env.DB.prepare("SELECT id, kind, title, entry, thumb, created_at FROM contents WHERE skill_id = ? AND status = 'ready' AND hidden = 0 ORDER BY created_at ASC").bind(skillId).all();
  return (results || []).map(view);
}
export function view(r) {
  return { id: r.id, kind: r.kind, title: r.title, url: contentUrl(r.id, r.entry), thumb: r.thumb ? contentUrl(r.id, r.thumb) : null, path: `/c/${r.id}/${r.entry}`, thumb_path: r.thumb ? `/c/${r.id}/${r.thumb}` : null };
}
