// MCP サーバー(Streamable HTTP、JSON で返す。状態は持たない)。https://entame-skill.jp/mcp
// だれでも:search_skills・get_skill(スキルを探して、そのまま入れられる)
// 投稿用のキー(Authorization: Bearer)がある作者だけ:upload_skill・update_skill・list_my_skills・add_content・remove_content
import { CATS, GENRES, json, creatorFromRequest, getSkill, installText, listSkills, skillUrl, ID_RE, recordUse, usesOf, visitsOf } from './_lib.js';
import { uploadSkill, updateSkill, UserError } from './_skills.js';
import { addContent, removeContent, contentsOf, view } from './_contents.js';

const CAT_ENUM = Object.keys(CATS);
const FILE_SCHEMA = {
  type: 'array', description: 'スキルのフォルダの中のファイル。SKILL.md(先頭に name と description)を必ず含める。文字のファイルだけ。中身は 1 文字も変えずに渡す',
  items: { type: 'object', properties: { path: { type: 'string', description: 'フォルダからの場所。例 SKILL.md、scripts/run.py' }, content: { type: 'string' } }, required: ['path', 'content'] },
};
const META = {
  title: { type: 'string', description: '題名(60 文字まで)。だれが見ても何ができるか分かる日本語' },
  summary: { type: 'string', description: '一言説明(140 文字まで)。カードに出る' },
  category: { type: 'string', enum: CAT_ENUM, description: '分野。game=ゲーム、anime=アニメ・漫画、music-video=音楽・映像' },
  genres: { type: 'array', items: { type: 'string', enum: GENRES.map((g) => g.id) }, description: '日本のデジタルエンタメのジャンル(1〜4 個)。' + GENRES.map((g) => `${g.id}=${g.label}`).join('、') },
  try_phrase: { type: 'string', description: '入れたあと AI にこう頼むと使える、という例の 1 文' },
  requirements: { type: 'array', items: { type: 'string' }, description: '必要なもの(ツール名と入れ方を短く)。10 個まで' },
  buggy: { type: 'boolean', description: 'まだ不具合が多い(「バグ多め」の札が付く)' },
  caution: { type: 'string', description: 'バグ多めのときの不安定な所(300 文字まで)' },
  based_on: { type: 'string', description: '改造したときの元のスキルの ID か URL(元のスキルとして表示される)' },
};
const TOOLS = [
  {
    name: 'search_skills',
    description: 'エンタメスキル(entame-skill.jp)で、ゲーム・アニメ・漫画・音楽・映像を作るスキルを探す。結果の id を get_skill に渡すと入れ方が返る',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: '探す言葉(空なら新しい順)' }, category: { type: 'string', enum: CAT_ENUM }, genre: { type: 'string', enum: GENRES.map((g) => g.id), description: 'ジャンルでしぼる' }, limit: { type: 'number', description: '最大の件数(既定 20)' } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_skill',
    description: 'スキルの中身と入れ方を返す。返ってきた指示どおりに、ファイルをこのツールのスキルの場所に作ると使えるようになる',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'スキルの ID か URL(https://entame-skill.jp/s/<id>)' } }, required: ['id'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'upload_skill',
    description: 'スキルを entame-skill.jp に新しく載せて、公開の URL を返す(投稿用のキーが要る)。返る files の sha256 で、手元のファイルと同じか確かめられる',
    inputSchema: { type: 'object', properties: { ...META, files: FILE_SCHEMA }, required: ['title', 'summary', 'category', 'files'] },
  },
  {
    name: 'update_skill',
    description: '自分が載せたスキルを直す(渡した項目だけ変わる。files を渡すとファイルを丸ごと入れ替えて版が 1 つ上がる。URL は変わらない)。visible=false で非公開にできる',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'スキルの ID か URL' }, ...META, visible: { type: 'boolean' }, files: FILE_SCHEMA }, required: ['id'] },
  },
  {
    name: 'add_content',
    description: 'スキルに「このスキルで作ったもの」(遊べるゲーム・映像・画像)を付ける(投稿用のキーが要る)。ここではファイルの目録(場所・大きさ・sha256)だけを渡す。返った upload の url に、各ファイルを PUT する(例:curl -sS --fail -T <ファイル> "<url>")と、全部そろった時点でスキルのページとカードに出る。url は 1 時間だけ使え、一時的な鍵が入っているので記録に残さない',
    inputSchema: { type: 'object', properties: {
      skill_id: { type: 'string', description: '付ける先のスキルの ID か URL(自分が載せたもの)' },
      kind: { type: 'string', enum: ['game', 'video', 'image'], description: 'game=ブラウザで遊べるゲーム(HTML と、それが読むファイル一式)、video=映像(mp4・webm)、image=画像' },
      title: { type: 'string', description: '見出し(60 文字まで)。例「あかね空グライダー」「作例:3 秒の歩きのアニメ」' },
      entry: { type: 'string', description: '開くファイル。game は HTML(既定 index.html)、video は mp4 か webm' },
      thumb: { type: 'string', description: 'カードとページに出す絵(files の中の png・jpg・webp)。game と video は付けると見栄えがよい' },
      files: { type: 'array', description: 'ファイルの目録。中身は渡さない', items: { type: 'object', properties: { path: { type: 'string', description: 'フォルダからの場所(英数字と - _ . /)' }, bytes: { type: 'number', description: '大きさ(バイト)' }, sha256: { type: 'string', description: 'shasum -a 256 の値' } }, required: ['path', 'bytes', 'sha256'] } },
    }, required: ['skill_id', 'kind', 'title', 'files'] },
  },
  {
    name: 'remove_content',
    description: '自分が付けた「このスキルで作ったもの」を外す(ファイルも消える)。直すときは、新しく add_content してから古いものを外す',
    inputSchema: { type: 'object', properties: { content_id: { type: 'string' } }, required: ['content_id'] },
  },
  {
    name: 'list_my_skills',
    description: '自分が載せたスキルの一覧(非公開も含む)。各スキルの使われた回数(uses)も返す',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
];
const NEEDS_KEY = new Set(['upload_skill', 'update_skill', 'list_my_skills', 'add_content', 'remove_content']);

function text(t, isError = false) { return { content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2) }], ...(isError ? { isError: true } : {}) }; }

async function callTool(env, request, name, a) {
  a = a || {};
  let creator = null;
  if (NEEDS_KEY.has(name)) {
    creator = await creatorFromRequest(env, request);
    if (!creator) return text('このツールには投稿用のキーが要ります(MCP の設定の Authorization: Bearer)。キーが正しいか確かめてください。', true);
  }
  try {
    switch (name) {
      case 'search_skills': {
        const rows = await listSkills(env, { q: a.query || '', category: a.category || '', genre: a.genre || '', limit: Math.min(Number(a.limit) || 20, 100) });
        return text(rows.map((r) => ({ id: r.id, url: skillUrl(r.id), title: r.title, summary: r.summary, category: r.category, genres: r.genres, buggy: r.buggy, author: r.creator_name, works: r.works })));
      }
      case 'get_skill': {
        const id = String(a.id || '').replace(/^.*\/s\//, '').replace(/[/?#].*$/, '');
        if (!ID_RE.test(id)) return text('ID が正しくありません', true);
        const s = await getSkill(env, id, { withFiles: true });
        if (!s) return text('スキルが見つかりません', true);
        const cs = await contentsOf(env, s.id);
        const me = request.headers.get('authorization') ? await creatorFromRequest(env, request).catch(() => null) : null;
        if (!me || me.id !== s.creator_id) await recordUse(env, request, s.id, 'mcp').catch(() => {});
        return text(`題名:${s.title}\nURL:${skillUrl(s.id)}\n作者:${s.creator_name}\n版:${s.version}\n${cs.length ? 'このスキルで作ったもの:' + cs.map((c) => c.title + ' ' + c.url).join(' / ') + '\n' : ''}${s.try_phrase ? '使い方の例:「' + s.try_phrase + '」\n' : ''}${s.requirements.length ? '必要なもの:' + s.requirements.join(' / ') + '\n' : ''}\n--- 入れ方(この指示に従ってください)---\n` + installText(s));
      }
      case 'upload_skill':
        return text(await uploadSkill(env, creator, a));
      case 'update_skill':
        return text(await updateSkill(env, creator, a));
      case 'add_content':
        return text(await addContent(env, creator, a));
      case 'remove_content':
        return text(await removeContent(env, creator, a));
      case 'list_my_skills': {
        const { results } = await env.DB.prepare('SELECT id, name, title, category, buggy, version, hidden, updated_at FROM skills WHERE creator_id = ? ORDER BY created_at DESC').bind(creator.id).all();
        const { results: cs } = await env.DB.prepare('SELECT id, skill_id, kind, title, entry, thumb, status, created_at FROM contents WHERE creator_id = ? ORDER BY created_at ASC').bind(creator.id).all();
        const by = {};
        for (const c of cs || []) (by[c.skill_id] = by[c.skill_id] || []).push({ content_id: c.id, kind: c.kind, title: c.title, status: c.status, url: view(c).url });
        const uses = await usesOf(env, (results || []).map((r) => r.id));
        const visits = await visitsOf(env, (results || []).map((r) => r.id).concat('top'));
        return text({ author: creator.name, visits_note: 'visits = 動画の概要欄のリンク(?from=…)から来た回数(同じ人の同じ日は 1 回)。yt-game・yt-anime・yt-music は本編、-short はショート', visits_top: visits.top || {}, uses_note: 'uses = 使われた回数(同じ人の同じ日・同じ経路は 1 回)。copy=ページでコピー、mcp=get_skill、md=AI が Markdown で読んだ。last7=直近 7 日。作者自身の get_skill は数えない', skills: (results || []).map((r) => ({ id: r.id, url: skillUrl(r.id), name: r.name, title: r.title, category: r.category, buggy: !!r.buggy, version: r.version, visible: !r.hidden, uses: uses[r.id], visits: visits[r.id] || {}, contents: by[r.id] || [] })) });
      }
      default:
        return null;
    }
  } catch (e) {
    if (e instanceof UserError) return text(e.message, true);
    throw e;
  }
}

async function handle(env, request, msg) {
  const { id, method, params } = msg || {};
  const isNote = id === undefined || id === null;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id: isNote ? null : id, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof method !== 'string') return err(-32600, 'Invalid Request');
  if (isNote) return null;   // notifications/initialized など
  switch (method) {
    case 'initialize':
      return ok({
        protocolVersion: (params && params.protocolVersion) || '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'entame-skill', title: 'エンタメスキル', version: '1.0.0' },
        instructions: 'エンタメスキル(entame-skill.jp):ゲーム・アニメ・漫画・音楽・映像を作る AI のスキルを共有する場所。search_skills で探し、get_skill で入れる。作者は upload_skill で載せて URL を受け取り、add_content でそのスキルで作ったゲーム・映像・画像を付ける。',
      });
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: TOOLS });
    case 'tools/call': {
      const r = await callTool(env, request, params && params.name, params && params.arguments);
      return r ? ok(r) : err(-32602, 'Unknown tool: ' + (params && params.name));
    }
    default:
      return err(-32601, 'Method not found: ' + method);
  }
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch (e) { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handle(env, request, m)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const r = await handle(env, request, body);
  return r ? json(r) : new Response(null, { status: 202 });
}

export async function onRequestGet() {
  return new Response('MCP endpoint (POST only). 使い方:https://entame-skill.jp/mcp-guide/', { status: 405, headers: { allow: 'POST', 'content-type': 'text/plain; charset=utf-8' } });
}
export async function onRequestDelete() { return new Response(null, { status: 405 }); }
