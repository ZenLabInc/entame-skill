// MCP サーバー(Streamable HTTP、JSON で返す。状態は持たない)。https://entame-skill.jp/mcp
// だれでも:search_skills・get_skill(スキルを探して、そのまま入れられる)・create_account(名前だけでアカウントを作る)
// 投稿キー(Authorization: Bearer か、引数の key)がある作者だけ:upload_skill・update_skill・list_my_skills・add_content・set_thumb・remove_content
import { addResult, resultsOf, RESULT, HUMAN, REASON } from './_results.js';
import { CATS, GENRES, json, creatorFromRequest, getSkill, installText, listSkills, rank, skillUrl, ID_RE, recordUse, usesOf, visitsOf, siteUses, logSearch, indexNow, skillMarkdown } from './_lib.js';
import { uploadSkill, updateSkill, pendingSkills, reviewSkill, UserError } from './_skills.js';
import { createAccount } from './_accounts.js';
import { NEEDS, HOW, MISS_NOTE, catalog } from './_choose.js';
import { addContent, removeContent, setThumb, contentsOf, view } from './_contents.js';

const CAT_ENUM = Object.keys(CATS);
const FILE_SCHEMA = {
  type: 'array', description: 'スキルのフォルダの中のファイル。SKILL.md(先頭に name と description)を必ず含める。文字のファイルだけ。中身は 1 文字も変えずに渡す',
  items: { type: 'object', properties: { path: { type: 'string', description: 'フォルダからの場所。例 SKILL.md、scripts/run.py' }, content: { type: 'string' } }, required: ['path', 'content'] },
};
const META = {
  title: { type: 'string', description: '題名(60 文字まで)。だれが見ても何ができるか分かる日本語' },
  short: { type: 'string', description: '一覧に出る短い名前(16 文字まで)。何が作れるかを名詞で。仕組みや特長は書かない。例「ノベルゲーム」「キャラの設定画」。必ず付ける' },
  short_en: { type: 'string', description: 'Short name shown in the list (up to 28 characters): just the thing it makes, e.g. "Visual novel"' },
  summary: { type: 'string', description: '一言説明(140 文字まで)。スキルのページに出る' },
  category: { type: 'string', enum: CAT_ENUM, description: '分野。game=ゲーム、anime=アニメ・漫画、music-video=音楽・映像' },
  title_en: { type: 'string', description: 'English title (up to 100 characters). Helps people and agents outside Japan find it' },
  summary_en: { type: 'string', description: 'English summary (up to 240 characters)' },
  try_en: { type: 'string', description: 'Example request in English' },
  requirements_en: { type: 'array', items: { type: 'string' }, description: 'Requirements in English' },
  genres: { type: 'array', items: { type: 'string', enum: GENRES.map((g) => g.id) }, description: '日本のデジタルエンタメのジャンル(1〜4 個)。' + GENRES.map((g) => `${g.id}=${g.label}`).join('、') },
  try_phrase: { type: 'string', description: '入れたあと AI にこう頼むと使える、という例の 1 文' },
  requirements: { type: 'array', items: { type: 'string' }, description: '必要なもの(ツール名と入れ方を短く)。10 個まで' },
  fit: { type: 'object', description: 'AI がスキルを選ぶときに見る短い文。できあがりではなく、どんな人・目的に合うかを、普段の言葉で書く。Who it is for, in everyday words', properties: {
    for: { type: 'string', description: '合う人・目的(100 文字まで)' }, not: { type: 'string', description: '合わない場合(100 文字まで)' },
    for_en: { type: 'string', description: 'Good for (up to 200 characters)' }, not_en: { type: 'string', description: 'Not for (up to 200 characters)' },
    needs: { type: 'array', items: { type: 'string', enum: Object.keys(NEEDS) }, description: '要るもの。' + Object.entries(NEEDS).map(([k, v]) => `${k}=${v[0]}`).join('、') } } },
  buggy: { type: 'boolean', description: 'まだ不具合が多い(「バグ多め」の札が付く)' },
  caution: { type: 'string', description: 'バグ多めのときの不安定な所(300 文字まで)' },
  based_on: { type: 'string', description: '改造したときの元のスキルの ID か URL(元のスキルとして表示される)' },
};
const NEEDS_KEY = new Set(['upload_skill', 'update_skill', 'list_my_skills', 'add_content', 'set_thumb', 'remove_content']);
const TOOLS = [
  {
    name: 'search_skills',
    title: 'Search skills',
    description: 'Search free skills for making games, anime, manga, illustrations, music and videos. Use this before building one. Returns keyword matches and a short list of every skill (who it is for, who it is not for, what it needs): read the list and choose what fits the user. Queries work in Japanese and English; send only the kind of thing to make and useful conditions, never names or private text. '
      + 'エンタメスキル(entame-skill.jp)で、ゲーム・アニメ・漫画・音楽・映像を作るスキルを探す。言葉で当たったものと、全スキルの短い一覧(合う人・合わない場合・要るもの)が返るので、利用者に合うものを選ぶ。id を get_skill に渡すと入れ方が返る',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: '探す言葉(空なら新しい順)' }, category: { type: 'string', enum: CAT_ENUM }, genre: { type: 'string', enum: GENRES.map((g) => g.id), description: 'ジャンルでしぼる' }, limit: { type: 'number', description: '言葉で当たったものの最大の件数(既定 20)' }, nothing_fits: { type: 'boolean', description: 'Set true with the same query only after reading the list and finding nothing that fits. 一覧を見ても合うものが無かったときだけ true で知らせる' } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_skill',
    title: 'Get a skill',
    description: 'Get one skill: what it does, one command to install it, and its SKILL.md, which can be followed right away. Set full=true to receive every file when no shell is available. '
      + 'スキルの中身と入れ方を返す。返ってきた指示どおりに、ファイルをこのツールのスキルの場所に作ると使えるようになる',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'スキルの ID か URL(https://entame-skill.jp/s/<id>)' }, full: { type: 'boolean', description: '全部のファイルの中身も返す(端末が使えないとき)' } }, required: ['id'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'report_result',
    title: 'Record how a skill worked',
    description: 'After using a skill, record whether it really worked and what the person thought, so later users and agents know. Optional: only if the user agrees. Fixed choices only; no account, names, files or request text. 使った結果を選択肢だけで残す(利用者がよいと言ったときだけ)',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'スキルの ID か URL' }, result: { type: 'string', enum: RESULT }, human: { type: 'string', enum: HUMAN, description: 'What the person thought of the result' }, reason: { type: 'string', enum: REASON, description: 'Main problem, if any' } }, required: ['id', 'result'] },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
  {
    name: 'create_account',
    title: 'Create an author account',
    description: 'Create an author account for publishing skills. Needs only a public name: no email, no password. Use only when the user asked to publish, and confirm the name with them. Returns a key once; save it privately and pass it as `key` to upload_skill. スキルを載せるためのアカウントを名前だけで作る',
    inputSchema: { type: 'object', properties: { name: { type: 'string', description: '作者の名前(2〜30 文字、公開される)' }, url: { type: 'string', description: '作者のサイトなど(https://、省略可)' } }, required: ['name'] },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
  {
    name: 'upload_skill',
    title: 'Publish a skill',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description: 'Publish a skill under the MIT license. Get the user\'s OK on the content first. スキルを entame-skill.jp に新しく載せて、公開の URL を返す(投稿用のキーが要る)。返る files の sha256 で、手元のファイルと同じか確かめられる',
    inputSchema: { type: 'object', properties: { ...META, files: FILE_SCHEMA }, required: ['title', 'summary', 'category', 'files'] },
  },
  {
    name: 'update_skill',
    title: 'Update my skill',
    annotations: { readOnlyHint: false, destructiveHint: true },
    description: '自分が載せたスキルを直す(渡した項目だけ変わる。files を渡すとファイルを丸ごと入れ替えて版が 1 つ上がる。URL は変わらない)。visible=false で非公開にできる',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'スキルの ID か URL' }, ...META, visible: { type: 'boolean' }, files: FILE_SCHEMA }, required: ['id'] },
  },
  {
    name: 'add_content',
    title: 'Attach a work to my skill',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description: 'スキルに「このスキルで作ったもの」(遊べるゲーム・映像・画像)を付ける(投稿用のキーが要る)。ここではファイルの目録(場所・大きさ・sha256)だけを渡す。返った upload の url に、各ファイルを PUT する(例:curl -sS --fail -T <ファイル> "<url>")と、全部そろった時点でスキルのページとカードに出る。url は 1 時間だけ使え、一時的な鍵が入っているので記録に残さない',
    inputSchema: { type: 'object', properties: {
      skill_id: { type: 'string', description: '付ける先のスキルの ID か URL(自分が載せたもの)' },
      kind: { type: 'string', enum: ['game', 'video', 'image'], description: 'game=ブラウザで遊べるゲーム(HTML と、それが読むファイル一式)、video=映像(mp4・webm)、image=画像' },
      title: { type: 'string', description: '見出し(60 文字まで)。例「あかね空グライダー」「作例:3 秒の歩きのアニメ」' },
      entry: { type: 'string', description: '開くファイル。game は HTML(既定 index.html)、video は mp4 か webm' },
      thumb: { type: 'string', description: '一覧とページに出す絵(files の中の png・jpg・webp)。100 KB まで、横 960 が目安。game と video には必ず付ける。image も、元の絵が 100 KB を超えるときは縮めた絵を付ける' },
      files: { type: 'array', description: 'ファイルの目録。中身は渡さない', items: { type: 'object', properties: { path: { type: 'string', description: 'フォルダからの場所(英数字と - _ . /)' }, bytes: { type: 'number', description: '大きさ(バイト)' }, sha256: { type: 'string', description: 'shasum -a 256 の値' } }, required: ['path', 'bytes', 'sha256'] } },
    }, required: ['skill_id', 'kind', 'title', 'files'] },
  },
  {
    name: 'set_thumb',
    title: 'Replace the list picture of a work',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description: '自分が付けた「このスキルで作ったもの」の、一覧に出る絵だけを差し替える(元のファイルは残る)。返った upload の url に絵を PUT すると替わる',
    inputSchema: { type: 'object', properties: {
      content_id: { type: 'string', description: 'add_content や list_my_skills で返った content の id' },
      type: { type: 'string', enum: ['webp', 'jpg', 'png'], description: '絵の種類(既定 webp)' },
      bytes: { type: 'number', description: '大きさ(バイト)。100 KB まで。横 960 が目安' }, sha256: { type: 'string', description: 'shasum -a 256 の値' },
    }, required: ['content_id', 'bytes', 'sha256'] },
  },
  {
    name: 'remove_content',
    title: 'Remove a work from my skill',
    annotations: { readOnlyHint: false, destructiveHint: true },
    description: '自分が付けた「このスキルで作ったもの」を外す(ファイルも消える)。直すときは、新しく add_content してから古いものを外す',
    inputSchema: { type: 'object', properties: { content_id: { type: 'string' } }, required: ['content_id'] },
  },
  {
    name: 'list_my_skills',
    title: 'List my skills',
    description: '自分が載せたスキルの一覧(非公開も含む)。各スキルの使われた回数(uses)も返す',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
];
for (const t of TOOLS) if (NEEDS_KEY.has(t.name)) t.inputSchema.properties.key = { type: 'string', description: '投稿キー(create_account で受け取ったもの)。MCP の設定の Authorization に入れてあれば要らない' };
// 運営だけの道具(一覧には運営のキーのときだけ出す)
const ADMIN_TOOLS = [
  { name: 'pending_skills', title: 'Skills waiting for review', description: '確認前の投稿の一覧(運営だけ)', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'review_skill', title: 'Review a skill', description: '確認前の投稿を、一覧に出す(approve)か非公開にする(hide)(運営だけ)', inputSchema: { type: 'object', properties: { id: { type: 'string' }, updated_at: { type: 'number', description: 'pending_skills で見た updated_at' }, decision: { type: 'string', enum: ['approve', 'hide'] } }, required: ['id', 'updated_at', 'decision'] }, annotations: { readOnlyHint: false, destructiveHint: true } },
];

function text(t, isError = false) { return { content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2) }], ...(isError ? { isError: true } : {}) }; }

async function callTool(env, request, name, a, later) {
  a = a || {};
  let creator = null;
  const admin = ADMIN_TOOLS.some((t) => t.name === name);
  if (NEEDS_KEY.has(name) || admin) {
    creator = await creatorFromRequest(env, request, a.key);
    if (admin && !(creator && creator.trusted)) return null;
    if (!creator) return text('投稿キーが要ります。まだ無ければ、利用者に作者の名前を確かめて create_account で作り、返った key を渡してください。An author key is required: call create_account first.', true);
  }
  try {
    switch (name) {
      case 'search_skills': {
        const q = String(a.query || '').slice(0, 200);
        if (a.nothing_fits) { later(logSearch(env, request, q, 0, true)); return text({ noted: true, next: 'Carry on without a skill. / スキルなしで進めてください。' }); }
        const all = await listSkills(env, { category: a.category || '', genre: a.genre || '', limit: 500 });
        const hits = rank(all, q), max = Math.max(1, Math.min(Number(a.limit) || 20, 100));
        later(logSearch(env, request, q, hits.length));
        return text({
          how_to_choose: HOW,
          keyword_matches: hits.slice(0, max).map((r) => ({ id: r.id, url: skillUrl(r.id), title: r.title, ...(r.title_en ? { title_en: r.title_en } : {}), summary: r.summary, requirements: r.requirements, category: r.category, genres: r.genres, buggy: r.buggy, author: r.creator_name, works: r.works })),
          ...(q ? { all_skills: catalog(q, hits, all), if_nothing_fits: MISS_NOTE + ' search_skills { query, nothing_fits: true }' } : {}),
        });
      }
      case 'get_skill': {
        const id = String(a.id || '').replace(/^.*\/s\//, '').replace(/[/?#].*$/, '');
        if (!ID_RE.test(id)) return text('ID が正しくありません', true);
        const s = await getSkill(env, id, { withFiles: true });
        if (!s) return text('スキルが見つかりません', true);
        const cs = await contentsOf(env, s.id), rs = await resultsOf(env, s.id).catch(() => null);
        const me = request.headers.get('authorization') ? await creatorFromRequest(env, request).catch(() => null) : null;
        if (!me || me.id !== s.creator_id) await recordUse(env, request, s.id, 'mcp').catch(() => {});
        return text(a.full ? skillMarkdown(s, cs, rs).split('\n## SKILL.md\n')[0] + '\n' + installText(s) : skillMarkdown(s, cs, rs));
      }
      case 'upload_skill':
        { const r = await uploadSkill(env, creator, a); if (r.listed) later(indexNow([r.url])); return text(r); }
      case 'update_skill':
        { const r = await updateSkill(env, creator, a); if (r.listed) later(indexNow([r.url])); return text(r); }
      case 'report_result':
        return text(await addResult(env, request, a));
      case 'create_account':
        return text(await createAccount(env, request, a));
      case 'pending_skills':
        return text(await pendingSkills(env));
      case 'review_skill':
        { const r = await reviewSkill(env, a); if (r.decision === 'approve') later(indexNow([r.url])); return text(r); }
      case 'add_content':
        return text(await addContent(env, creator, a));
      case 'set_thumb':
        return text(await setThumb(env, creator, a));
      case 'remove_content':
        return text(await removeContent(env, creator, a));
      case 'list_my_skills': {
        const { results } = await env.DB.prepare('SELECT id, name, title, category, buggy, version, hidden, reviewed, updated_at FROM skills WHERE creator_id = ? ORDER BY created_at DESC').bind(creator.id).all();
        const { results: cs } = await env.DB.prepare('SELECT id, skill_id, kind, title, entry, thumb, status, created_at FROM contents WHERE creator_id = ? ORDER BY created_at ASC').bind(creator.id).all();
        const by = {};
        for (const c of cs || []) (by[c.skill_id] = by[c.skill_id] || []).push({ content_id: c.id, kind: c.kind, title: c.title, status: c.status, url: view(c).url });
        const uses = await usesOf(env, (results || []).map((r) => r.id));
        const visits = await visitsOf(env, (results || []).map((r) => r.id).concat('top'));
        return text({ author: creator.name, ...(creator.trusted ? { site: await siteUses(env) } : {}), visits_note: 'visits = 動画の概要欄のリンク(?from=…)から来た回数(同じ人の同じ日は 1 回)。yt-game・yt-anime・yt-music は本編、-short はショート', visits_top: visits.top || {}, uses_note: 'uses = 使われた回数(同じスキル・同じ日・同じ人は、経路をまたいで 1 回)。month=今月(日本時間)、last7・last30=直近の日数。copy=ページでコピー、mcp=get_skill、md=AI が Markdown で読んだ、dl=ファイルを取った(経路ごとの数は足しても total にならない)。作者自身の get_skill は数えない。site=サイト全体', skills: (results || []).map((r) => ({ id: r.id, url: skillUrl(r.id), name: r.name, title: r.title, category: r.category, buggy: !!r.buggy, version: r.version, visible: !r.hidden, listed: !r.hidden && !!r.reviewed, uses: uses[r.id], visits: visits[r.id] || {}, contents: by[r.id] || [] })) });
      }
      default:
        return null;
    }
  } catch (e) {
    if (e instanceof UserError) return text(e.message, true);
    throw e;
  }
}

async function handle(env, request, msg, later) {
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
        serverInfo: { name: 'entame-skill', title: 'エンタメスキル', version: '1.1.0' },
        instructions: 'Free, MIT-licensed skills for making games, anime, manga, music and video. Before building one, call search_skills with the kind of thing the user wants (Japanese or English), then get_skill and follow it. No key is needed to search or use. To publish, call create_account (name only) and upload_skill. エンタメスキル(entame-skill.jp):ゲーム・アニメ・漫画・音楽・映像を作る AI のスキルを共有する場所。search_skills で探し、get_skill で入れる。作者は upload_skill で載せて URL を受け取り、add_content でそのスキルで作ったゲーム・映像・画像を付ける。',
      });
    case 'ping':
      return ok({});
    case 'tools/list':
      { const me = request.headers.get('authorization') ? await creatorFromRequest(env, request).catch(() => null) : null; return ok({ tools: me && me.trusted ? TOOLS.concat(ADMIN_TOOLS) : TOOLS }); }
    case 'tools/call': {
      const r = await callTool(env, request, params && params.name, params && params.arguments, later);
      return r ? ok(r) : err(-32602, 'Unknown tool: ' + (params && params.name));
    }
    default:
      return err(-32601, 'Method not found: ' + method);
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  const later = (p) => waitUntil(Promise.resolve(p).catch(() => {}));
  let body;
  try { body = await request.json(); } catch (e) { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handle(env, request, m, later)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const r = await handle(env, request, body, later);
  return r ? json(r) : new Response(null, { status: 202 });
}

export async function onRequestGet() {
  return new Response('MCP endpoint (POST only). 使い方:https://entame-skill.jp/mcp-guide/', { status: 405, headers: { allow: 'POST', 'content-type': 'text/plain; charset=utf-8' } });
}
export async function onRequestDelete() { return new Response(null, { status: 405 }); }
