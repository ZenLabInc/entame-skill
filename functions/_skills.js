// スキルを載せる・直す(MCP の upload_skill / update_skill が使う)
import { CATS, GENRE, LIMITS, newId, sha256hex, skillUrl } from './_lib.js';
import { NEEDS } from './_choose.js';

export class UserError extends Error {}
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

function str(v, max, field, required) {
  if (v == null || v === '') { if (required) throw new UserError(`${field} がありません`); return null; }
  if (typeof v !== 'string') throw new UserError(`${field} は文字で渡してください`);
  const t = v.trim();
  if (required && !t) throw new UserError(`${field} がありません`);
  if (t.length > max) throw new UserError(`${field} は ${max} 文字までです(いま ${t.length} 文字)`);
  return t;
}

function frontmatter(md) {
  if (!md.startsWith('---\n')) return {};
  const end = md.indexOf('\n---', 4);
  if (end < 0) return {};
  const out = {};
  for (const line of md.slice(4, end).split('\n')) {
    const m = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
  }
  return out;
}

function checkFiles(files) {
  if (!Array.isArray(files) || !files.length) throw new UserError('files がありません(SKILL.md を含むファイルの一覧)');
  if (files.length > LIMITS.files) throw new UserError(`ファイルは ${LIMITS.files} 個までです`);
  const seen = new Set(); let total = 0;
  const out = files.map((f) => {
    const path = String((f && f.path) || '').replace(/\\/g, '/').replace(/^\.\//, '');
    if (!path || path.startsWith('/') || path.split('/').some((p) => !p || p === '..' || p === '.') || path.length > 200 || !/^[\w.\-\/ ]+$/.test(path))
      throw new UserError(`ファイルの場所が正しくありません:${path || '(空)'}`);
    if (seen.has(path)) throw new UserError(`同じ場所のファイルが 2 つあります:${path}`);
    seen.add(path);
    if (typeof f.content !== 'string') throw new UserError(`${path} の中身は文字で渡してください(画像などのファイルは載せられません)`);
    total += new TextEncoder().encode(f.content).length;
    return { path, content: f.content };
  });
  if (total > LIMITS.bytes) throw new UserError(`ファイルの合計は 1 MB までです`);
  const md = out.find((f) => f.path === 'SKILL.md');
  if (!md) throw new UserError('SKILL.md がありません(フォルダの直下に置いてください)');
  const fm = frontmatter(md.content);
  if (!fm.name || !NAME_RE.test(fm.name)) throw new UserError('SKILL.md の先頭に name(英小文字・数字・ハイフン)を書いてください');
  if (!fm.description) throw new UserError('SKILL.md の先頭に description を書いてください');
  return { files: out, name: fm.name, description: fm.description.slice(0, LIMITS.description) };
}

function fields(a, partial) {
  const f = {};
  const t = str(a.title, LIMITS.title, 'title(題名)', !partial); if (t != null) f.title = t;
  const s = str(a.summary, LIMITS.summary, 'summary(一言説明)', !partial); if (s != null) f.summary = s;
  if (a.category != null || !partial) {
    if (!CATS[a.category]) throw new UserError('category は game・anime・music-video のどれかです');
    f.category = a.category;
  }
  for (const [k, max] of [['title_en', 100], ['summary_en', 240], ['short', 16], ['short_en', 28]]) { const v = str(a[k], max, k, false); if (v != null || !partial) f[k] = v || ''; }
  const te = str(a.try_en, 240, 'try_en', false); if (te != null || !partial) f.try_en = te || '';
  if (a.requirements_en != null || !partial) {
    const r = a.requirements_en || [];
    if (!Array.isArray(r) || r.length > 12 || r.some((x) => typeof x !== 'string' || x.length > 240)) throw new UserError('requirements_en は 240 文字までの文の一覧(12 個まで)です');
    f.requirements_en = JSON.stringify(r);
  }
  const tp = str(a.try_phrase, LIMITS.try_phrase, 'try_phrase(お願いの例)', false); if (tp != null || !partial) f.try_phrase = tp || '';
  if (a.requirements != null || !partial) {
    const r = a.requirements == null ? [] : a.requirements;
    if (!Array.isArray(r) || r.length > LIMITS.req || r.some((x) => typeof x !== 'string' || x.length > LIMITS.reqLen))
      throw new UserError(`requirements は ${LIMITS.req} 個までの文字の一覧です`);
    f.requirements = JSON.stringify(r.map((x) => x.trim()).filter(Boolean));
  }
  if (a.genres != null || !partial) {
    const g = a.genres == null ? [] : a.genres;
    if (!Array.isArray(g) || g.length > 4 || g.some((x) => !GENRE[x]))
      throw new UserError('genres は決まったジャンルの ID を 4 個まで(一覧は MCP の upload_skill の説明、または https://entame-skill.jp/genre/)');
    f.genres = JSON.stringify([...new Set(g)]);
  }
  if (a.fit != null || !partial) {   // AI が選ぶときに見る、合う人・合わない場合・要るもの
    const v = a.fit == null ? {} : a.fit, o = {};
    if (typeof v !== 'object' || Array.isArray(v)) throw new UserError('fit は { for, not, for_en, not_en, needs } の形です');
    for (const [k, max] of [['for', 100], ['not', 100], ['for_en', 200], ['not_en', 200]]) { const t = str(v[k], max, 'fit.' + k, false); if (t) o[k] = t; }
    if (v.needs != null) {
      if (!Array.isArray(v.needs) || v.needs.some((x) => !Object.hasOwn(NEEDS, x))) throw new UserError('fit.needs は次から選んでください:' + Object.keys(NEEDS).join(', '));
      o.needs = [...new Set(v.needs)];
    }
    f.fit = JSON.stringify(o);
  }
  if (a.buggy != null || !partial) f.buggy = a.buggy ? 1 : 0;
  const c = str(a.caution, LIMITS.caution, 'caution(不安定な所)', false); if (c != null || !partial) f.caution = c || '';
  return f;
}

async function saveFiles(env, id, files) {
  const stmts = [env.DB.prepare('DELETE FROM skill_files WHERE skill_id = ?').bind(id)];
  const report = [];
  for (const f of files) {
    const h = await sha256hex(f.content);
    stmts.push(env.DB.prepare('INSERT INTO skill_files (skill_id, path, content, sha256) VALUES (?, ?, ?, ?)').bind(id, f.path, f.content, h));
    report.push({ path: f.path, bytes: new TextEncoder().encode(f.content).length, sha256: h });
  }
  return { stmts, report };
}

async function basedOn(env, v) {
  if (v == null || v === '') return null;
  const m = /([A-Za-z0-9]{10})\/?$/.exec(String(v));
  if (!m) throw new UserError('based_on は元のスキルの ID か URL です');
  const row = await env.DB.prepare('SELECT id FROM skills WHERE id = ?').bind(m[1]).first();
  if (!row) throw new UserError('based_on のスキルが見つかりません');
  return row.id;
}

export async function uploadSkill(env, creator, a) {
  const f = fields(a, false);
  const { files, name, description } = checkFiles(a.files);
  const base = await basedOn(env, a.based_on);
  const reviewed = creator.trusted ? 1 : 0;
  if (!creator.trusted) {
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM skills WHERE creator_id = ? AND created_at > ?').bind(creator.id, Date.now() - 86400000).first();
    if (n.n >= 10) throw new UserError('1 日に載せられるのは 10 個までです。明日もう一度ためしてください');
  }
  let id;
  for (let i = 0; i < 5; i++) { id = newId(); if (!(await env.DB.prepare('SELECT 1 FROM skills WHERE id = ?').bind(id).first())) break; }
  const now = Date.now();
  const { stmts, report } = await saveFiles(env, id, files);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO skills (id, creator_id, name, title, summary, description, category, genres, try_phrase, requirements, buggy, caution, based_on, version, created_at, updated_at, hidden, reviewed, title_en, summary_en, try_en, requirements_en, fit, short, short_en)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, creator.id, name, f.title, f.summary, description, f.category, f.genres, f.try_phrase, f.requirements, f.buggy, f.caution, base, now, now, reviewed, f.title_en, f.summary_en, f.try_en, f.requirements_en, f.fit, f.short, f.short_en),
    ...stmts,
  ]);
  return { id, url: skillUrl(id), name, version: 1, license: 'MIT', listed: !!reviewed, english: f.title_en ? undefined : '英語の題名と説明がまだです。海外の人と AI にも見つかるよう、update_skill で title_en・summary_en・try_en・requirements_en を入れてください / Please add English fields with update_skill.', fit_note: f.fit !== '{}' ? undefined : 'だれに合うスキルかがまだです。AI に選ばれやすくなるよう、update_skill で fit を入れてください / Please add fit (who it is for) with update_skill.', note: reviewed ? undefined : 'URL はすぐ使えます。検索と一覧には、運営が中身を見てから出ます / The URL works now. It appears in search after review.', files: report };
}

export async function updateSkill(env, creator, a) {
  const id = String(a.id || '').replace(/^.*\/s\//, '').replace(/\/$/, '');
  const cur = await env.DB.prepare('SELECT * FROM skills WHERE id = ?').bind(id).first();
  if (!cur) throw new UserError('スキルが見つかりません');
  if (cur.creator_id !== creator.id) throw new UserError('自分が載せたスキルだけ直せます');
  const f = fields(a, true);
  const sets = [], args = [];
  for (const [k, v] of Object.entries(f)) { sets.push(`${k} = ?`); args.push(v); }
  if (a.based_on !== undefined) { sets.push('based_on = ?'); args.push(await basedOn(env, a.based_on)); }
  if (a.visible != null) { sets.push('hidden = ?'); args.push(a.visible ? 0 : 1); }
  let report = null, stmts = [];
  if (a.files != null) {
    const c = checkFiles(a.files);
    if (c.name !== cur.name) throw new UserError(`SKILL.md の name は「${cur.name}」のままにしてください(名前を変えるなら新しく載せる)`);
    sets.push('description = ?'); args.push(c.description);
    ({ stmts, report } = await saveFiles(env, id, c.files));
    sets.push('version = version + 1');
  }
  // 確認のあとに中身や説明を差し替えられないよう、直したらもう一度確かめる
  if (!creator.trusted && (a.files != null || Object.keys(f).length)) {
    sets.push('reviewed = 0');
  }
  sets.push('updated_at = ?'); args.push(Date.now());
  await env.DB.batch([env.DB.prepare(`UPDATE skills SET ${sets.join(', ')} WHERE id = ?`).bind(...args, id), ...stmts]);
  const row = await env.DB.prepare('SELECT version, hidden, reviewed FROM skills WHERE id = ?').bind(id).first();
  return { id, url: skillUrl(id), version: row.version, visible: !row.hidden, listed: !row.hidden && !!row.reviewed, files: report };
}

// 確認(運営だけ):確認前の一覧と、出す・非公開にする
export async function pendingSkills(env) {
  const { results } = await env.DB.prepare('SELECT s.id, s.name, s.title, s.summary, s.category, s.version, s.updated_at, c.id AS creator_id, c.name AS creator FROM skills s JOIN creators c ON c.id = s.creator_id WHERE s.reviewed = 0 AND s.hidden = 0 ORDER BY s.updated_at').all();
  return (results || []).map((r) => ({ ...r, url: skillUrl(r.id) }));
}
export async function reviewSkill(env, a) {
  const id = String(a.id || '').replace(/^.*\/s\//, '');
  if (!['approve', 'hide'].includes(a.decision)) throw new UserError('decision は approve か hide です');
  // 見たあとに直された版を通さないよう、見た版の番号と時刻を渡してもらう
  const r = await env.DB.prepare(`UPDATE skills SET ${a.decision === 'approve' ? 'reviewed = 1' : 'hidden = 1'} WHERE id = ? AND updated_at = ?`).bind(id, Number(a.updated_at)).run();
  if (!r.meta.changes) throw new UserError('見つからないか、見たあとに直されています。もう一度 pending から見てください');
  return { id, decision: a.decision, url: skillUrl(id) };
}
