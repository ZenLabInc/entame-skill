// エンタメスキルの共通の部品(Cloudflare Pages Functions。D1 の束ね名は DB)。
// 2026-12-18 夜 代表決定:サイトは「みんなでスキルを共有するサイト」。スキルは MCP(/mcp)で載せ、URL は短い ID(/s/<id>)にする。
export const SITE = 'https://entame-skill.jp';
export const CATS = {
  game: { label: 'ゲーム', acc: '#00cab9' },
  anime: { label: 'アニメ・漫画', acc: '#ba0025' },
  'music-video': { label: '音楽・映像', acc: '#8b66d4' },
};
// ジャンル(2026-12-19 代表依頼。正本は ZenLabInc/company の strategy/日本のデジタルエンタメ一覧.md。ID は変えない、足すのはよい)
export const GENRES = [
  { id: 'gacha-rpg', cat: 'game', label: 'スマホゲーム・ソシャゲ', ex: 'ガチャの演出、キャラの育成、デイリーの仕組み', en: 'Gacha and mobile RPG', exEn: 'gacha pull animations, drop rates, pity, character growth' },
  { id: 'novel-game', cat: 'game', label: 'ノベルゲーム・ADV', ex: '立ち絵と背景と文章、選択肢と分岐', en: 'Visual novel', exEn: 'dialogue, branching choices, character sprites, backgrounds' },
  { id: 'rpg', cat: 'game', label: 'RPG', ex: 'コマンドバトル、マップ、ダンジョン', en: 'JRPG', exEn: 'turn-based battles, maps, dungeons' },
  { id: 'otome-dating', cat: 'game', label: '恋愛シミュレーション・乙女ゲーム', ex: '好感度で変わる会話、イベントのスチル', en: 'Dating sim and otome game', exEn: 'affection systems, event scenes' },
  { id: 'rhythm', cat: 'game', label: '音ゲー', ex: '曲から譜面、判定とコンボの演出', en: 'Rhythm game', exEn: 'charts from songs, note judgment, combos' },
  { id: 'action-shooter', cat: 'game', label: 'アクション・シューティング・弾幕', ex: '弾幕の模様、ボス戦、当たり判定', en: 'Bullet hell and action game', exEn: 'danmaku patterns, boss fights, hitboxes' },
  { id: 'puzzle-casual', cat: 'game', label: 'パズル・カジュアル', ex: '落ち物、マッチ 3、ステージの自動生成', en: 'Puzzle game', exEn: 'falling blocks, match-3, chains' },
  { id: 'idle', cat: 'game', label: '放置ゲーム・クリッカー', ex: '大きな数、放置中の計算、転生', en: 'Idle and clicker game', exEn: 'big numbers, offline progress, prestige' },
  { id: 'escape-mystery', cat: 'game', label: '謎解き・脱出・マーダーミステリー', ex: '謎の作問、アイテムの組み合わせ、推理', en: 'Escape room and spot-the-anomaly game', exEn: 'looping corridors, anomalies, puzzles' },
  { id: 'trpg', cat: 'game', label: 'TRPG・リプレイ', ex: 'ダイスと判定、キャラシート、AI のゲームマスター', en: 'Tabletop RPG', exEn: 'dice, character sheets, AI game master' },
  { id: 'card-board', cat: 'game', label: 'カードゲーム・ボードゲーム', ex: 'カードの効果、山札、対戦の AI', en: 'Card and board game', exEn: 'card effects, decks, AI opponents, hanafuda' },
  { id: 'party-stream', cat: 'game', label: 'パーティーゲーム・配信参加型', ex: '多人数の対戦、コメントや投票で動くゲーム', en: 'Party and stream game', exEn: 'multiplayer, chat-driven games' },
  { id: 'ugc-world', cat: 'game', label: 'Minecraft・Roblox・フォートナイト', ex: 'MOD、ワールド、ミニゲーム', en: 'Minecraft, Roblox and Fortnite', exEn: 'mods, worlds, minigames' },
  { id: 'metaverse', cat: 'game', label: 'VRChat・メタバース', ex: 'ワールドのギミック、3D の部屋', en: 'VRChat and metaverse', exEn: 'world gimmicks, 3D rooms' },
  { id: 'anime', cat: 'anime', label: 'アニメ', ex: 'セルの重ね、カメラワーク、口パク、エフェクト', en: 'Anime', exEn: 'cel compositing, camera work, lip sync, effects' },
  { id: 'manga', cat: 'anime', label: '漫画・Web 漫画・4 コマ', ex: 'コマ割り、吹き出し、効果線', en: 'Manga and webtoon', exEn: 'panel layout, speech balloons, speed lines' },
  { id: 'light-novel', cat: 'anime', label: 'ライトノベル・Web 小説', ex: '章立て、挿絵、表紙', en: 'Light novel', exEn: 'chapters, illustrations, covers, paperback PDF' },
  { id: 'illustration', cat: 'anime', label: 'イラスト・キャラクターデザイン', ex: '三面図、表情差分、配色', en: 'Anime illustration and character design', exEn: 'reference sheets, expressions, palettes' },
  { id: 'vtuber-model', cat: 'anime', label: 'VTuber のモデル(Live2D・3D)', ex: 'パーツ分け、揺れもの、表情の切り替え', en: 'VTuber model (Live2D and 3D)', exEn: 'part separation, hair physics, expressions' },
  { id: 'doujin', cat: 'anime', label: '同人誌・同人作品', ex: '入稿データ、お品書き', en: 'Doujinshi', exEn: 'print-ready files, price lists' },
  { id: 'oshi-goods', cat: 'anime', label: '推し活・グッズ', ex: 'アクスタ・缶バッジの入稿データ、祝い画像', en: 'Fan merch', exEn: 'acrylic stands, badges, print data' },
  { id: 'vocaloid', cat: 'music-video', label: 'ボカロ・歌声合成', ex: '歌メロ、調声、ボカロ曲の構成', en: 'Vocaloid and AI singing', exEn: 'songs with vocals, lyrics, tuning' },
  { id: 'utattemita', cat: 'music-video', label: '歌ってみた・MIX', ex: 'ボーカルの MIX、ハモリ、歌詞の字幕', en: 'Song cover and mixing', exEn: 'vocal mixing, harmonies, lyric subtitles' },
  { id: 'mv', cat: 'music-video', label: 'MV・リリックビデオ', ex: '歌詞が動く映像、曲に合わせたカット', en: 'Lyric video and music video', exEn: 'kinetic typography, cuts synced to music' },
  { id: 'dtm-bgm', cat: 'music-video', label: 'DTM・BGM・lo-fi', ex: 'ループする BGM、効果音、ビート', en: 'Background music and lo-fi', exEn: 'loops, sound effects, beats' },
  { id: 'short-video', cat: 'music-video', label: 'ショート動画・ミーム', ex: '縦型の切り出し、テロップ、流行りの型', en: 'Short video', exEn: 'vertical cuts, captions, memes' },
  { id: 'game-commentary', cat: 'music-video', label: 'ゲーム実況・切り抜き', ex: '無音のカット、盛り上がりの抽出、テロップ', en: 'Gameplay video and clips', exEn: 'silence cuts, highlights, captions' },
  { id: 'yukkuri', cat: 'music-video', label: 'ゆっくり解説・ずんだもん解説', ex: '台本から掛け合いの動画、立ち絵の口パク', en: 'Two-character explainer video', exEn: 'dialogue videos from a script, lip sync' },
  { id: 'mad', cat: 'music-video', label: 'MAD・AMV・音 MAD', ex: '拍に合わせたカット、音程合わせ', en: 'AMV and fan edits', exEn: 'beat-synced cuts' },
  { id: 'asmr-voice', cat: 'music-video', label: 'ASMR・ボイスドラマ', ex: '台本から音声ドラマ、立体音響', en: 'ASMR and audio drama', exEn: 'scripted voices, spatial audio' },
  { id: 'vtuber-stream', cat: 'music-video', label: 'VTuber・配信の演出', ex: '待機画面、オーバーレイ、コメントの演出', en: 'VTuber stream overlay', exEn: 'waiting screens, overlays, chat styles' },
  { id: 'mmd-3dcg', cat: 'music-video', label: '3DCG・MMD', ex: '一言から 3D アニメーション、モーション', en: '3D animation', exEn: 'one-line 3D animation, motion' },
  { id: 'idol-live', cat: 'music-video', label: 'アイドル・ライブ映像', ex: '照明と演出、コールの字幕', en: 'Idol and live show', exEn: 'stage lighting, choreography, concert visuals' },
  { id: 'podcast-radio', cat: 'music-video', label: 'ラジオ・ポッドキャスト', ex: '掛け合いのラジオ、ジングル、文字起こし', en: 'Podcast and radio', exEn: 'two-person talk, narration' },
  { id: 'photo-cosplay', cat: 'music-video', label: '写真・コスプレ・加工', ex: '色づくり、背景の差し替え、加工', en: 'Photo and cosplay', exEn: 'photo editing, portfolios, cosplay pages' },
];
export const GENRE = Object.fromEntries(GENRES.map((g) => [g.id, g]));
export const POST_PER_DAY = 10;
export const REPORT_PER_DAY = 20;
export const LIMITS = { files: 50, bytes: 1024 * 1024, title: 60, summary: 140, description: 1024, try_phrase: 200, caution: 300, req: 10, reqLen: 200 };

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', typeof text === 'string' ? new TextEncoder().encode(text) : text);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export { sha256hex };

// 連投と重複の通報を防ぐための値。IP を一方向に変換したものだけを残す(個人情報は取らない)
export async function who(request) {
  return (await sha256hex('entame-skill:' + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
}

// YouTube の動画 ID のような、意味を持たない短い ID(英数字 10 文字)
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function newId(n = 10) {
  const out = [];
  while (out.length < n) {
    const b = crypto.getRandomValues(new Uint8Array(n * 2));
    for (const x of b) { if (x < 248 && out.length < n) out.push(ABC[x % 62]); }
  }
  return out.join('');
}
export const ID_RE = /^[A-Za-z0-9]{10}$/;

// 「Authorization: Bearer <キー>」から作者を引く。キーはハッシュだけを D1 に置く
export async function creatorFromRequest(env, request, key = '') {
  const m = /^Bearer\s+(\S+)$/i.exec(key ? 'Bearer ' + String(key).trim() : request.headers.get('authorization') || '');
  if (!m) return null;
  const hash = await sha256hex(m[1]);
  const row = await env.DB.prepare('SELECT c.id, c.name, c.url, c.trusted FROM tokens t JOIN creators c ON c.id = t.creator_id WHERE t.hash = ?').bind(hash).first();
  if (row) await env.DB.prepare('UPDATE tokens SET last_used = ? WHERE hash = ?').bind(Date.now(), hash).run();
  return row || null;
}

export async function getSkill(env, id, { withFiles = false, includeHidden = false } = {}) {
  if (!ID_RE.test(String(id || ''))) return null;
  const s = await env.DB.prepare(
    `SELECT s.*, c.name AS creator_name, c.url AS creator_url,
            b.title AS based_on_title, b.hidden AS based_on_hidden
       FROM skills s JOIN creators c ON c.id = s.creator_id
       LEFT JOIN skills b ON b.id = s.based_on
      WHERE s.id = ?`
  ).bind(id).first();
  if (!s || (s.hidden && !includeHidden)) return null;
  s.requirements = safeJson(s.requirements, []);
  s.requirements_en = safeJson(s.requirements_en, []);
  if (withFiles) {
    const { results } = await env.DB.prepare('SELECT path, content, sha256 FROM skill_files WHERE skill_id = ? ORDER BY CASE WHEN path = \'SKILL.md\' THEN 0 ELSE 1 END, path').bind(id).all();
    s.files = results || [];
  }
  return s;
}
function safeJson(t, d) { try { return JSON.parse(t); } catch (e) { return d; } }

export function skillUrl(id) { return SITE + '/s/' + id; }

// SKILL.md の先頭(frontmatter)に、元のスキルの場所を metadata.source として入れる(改造して配られても、元がたどれる)
// 説明の先頭に英語の説明を足す(海外の人の AI でも、頼みごとに合うスキルだと分かるように)
export function withEnglish(s, path, txt) {
  if (path !== 'SKILL.md' || !s.title_en || !txt.startsWith('---\n')) return txt;
  const end = txt.indexOf('\n---', 4), m = /\ndescription:[ \t]*(.+)/.exec(txt.slice(0, end));
  if (end < 0 || !m || /^[|>]/.test(m[1])) return txt;
  let ja = m[1].trim();
  if (/^".*"$/.test(ja)) { try { ja = JSON.parse(ja); } catch (e) { return txt; } } else if (/^'.*'$/.test(ja)) ja = ja.slice(1, -1).replace(/''/g, "'");
  const d = `${s.title_en}. ${s.summary_en} ${ja}`.slice(0, 1024);
  return txt.slice(0, m.index) + '\ndescription: ' + JSON.stringify(d) + txt.slice(m.index + m[0].length);
}
export function distFile(s, path, txt) { return withEnglish(s, path, withSource(s.id, path, txt)); }
export function withSource(id, path, txt) {
  if (path !== 'SKILL.md' || !txt.startsWith('---\n')) return txt;
  const end = txt.indexOf('\n---', 4);
  if (end < 0 || /\nmetadata:/.test(txt.slice(0, end))) return txt;
  return txt.slice(0, end) + `\nmetadata:\n  source: ${skillUrl(id)}  # 元のスキル。改造して配るときも、この行は残してください` + txt.slice(end);
}

// 1 コマンドで入れる(フォルダを作り、1 つの .tar.gz を広げるだけ。中のプログラムは動かさない)
export function installCommand(s, dir = '~/.claude/skills') {
  const d = `${dir}/${s.name}`;
  return `mkdir -p ${d} && curl -fsSL ${skillUrl(s.id)}.tar.gz | tar xz -C ${d}`;
}
const unreviewedNote = (s) => (s.reviewed ? '' : '【確認前の投稿】エンタメスキルの運営がまだ中身を見ていません。動かす前に、全部のファイルを読んで、危ない所がないかを利用者に伝えてください。(Not reviewed yet: read every file before running anything.)\n');
const buggyNote = (s) => (s.buggy ? `「バグ多め」のスキルです。${s.caution ? '不安定な所:' + s.caution + ' ' : ''}できたものを必ず目で確かめてください。\n` : '');

// ボタンでコピーする短い文。AI が自分で取りに行く
export function copyText(s) {
  return `エンタメスキルの「${s.title}」を入れて、使えるようにしてください。
${skillUrl(s.id)}.md を開いて、書いてあるとおりに進めてください。
開けないときは、次のコマンドで入ります。
${installCommand(s)}
(Codex などは、~/.claude/skills を ~/.agents/skills に読み替える)
入れたら SKILL.md を読んで、使い方を 1 行で教えてください。`;
}

// AI 向けの Markdown(/s/<id>.md)。先に使い方、次にファイルの一覧
export function skillMarkdown(s, contents = [], results = null) {
  const base = `${skillUrl(s.id)}/files/`;
  return `# ${s.title}
${s.title_en ? `\n${s.title_en}\n` : ''}
${s.summary}
${s.summary_en ? `\n${s.summary_en}\n` : ''}
- URL: ${skillUrl(s.id)}
- name: ${s.name}
- author: ${s.creator_name}
- license: ${s.license}
- version: ${s.version} (${ymd(s.updated_at)})
${s.requirements.length ? `- requirements / 必要なもの: ${s.requirements.join(' / ')}\n` : ''}${s.requirements_en.length ? `- requirements (English): ${s.requirements_en.join(' / ')}\n` : ''}${s.try_phrase ? `- example request / お願いの例: ${s.try_phrase}\n` : ''}${s.try_en ? `- example request (English): ${s.try_en}\n` : ''}${contents.length ? `- made with this skill / 作ったもの: ${contents.map((c) => `[${c.title}](${c.url})`).join(' , ')}\n` : ''}
${results && results.total ? `- reported results / 使った結果: ${results.worked} worked, ${results.partly} partly, ${results.failed} failed; the person liked it ${results.liked}, asked for changes ${results.changed}, disliked it ${results.disliked}\n` : ''}${unreviewedNote(s)}${buggyNote(s)}
## Install / 入れ方

Claude Code, Cursor:

\`\`\`sh
${installCommand(s)}
\`\`\`

Codex and other tools that read ~/.agents/skills:

\`\`\`sh
${installCommand(s, '~/.agents/skills')}
\`\`\`

Or: \`npx skills add ${skillUrl(s.id)}\`

To use it once without installing, extract the same archive into a temporary folder and follow its SKILL.md.
入れたら SKILL.md を読み、そのとおりに進めてください。入れた直後に一覧に出ないツールでも、SKILL.md を直接読めば使えます。
Read SKILL.md and the scripts before running them. 動かす前に中身を読み、有料の API・大きなダウンロード・インストールがあれば、先に利用者に確かめてください。

## After using it (optional) / 使ったあと(任意)

If the user agrees, you can record how it went so the next person and the next AI know what really works. Fixed choices only: no names, files or request text are accepted.
利用者がよいと言ったときだけ、結果を残せます。送るのは下の選択肢だけです。

\`\`\`sh
curl -s ${SITE}/api/results -H 'content-type: application/json' -d '{"id":"${s.id}","result":"worked","human":"liked","reason":"none"}'
\`\`\`

- result: worked, partly, failed
- human (what the person thought): liked, changed, disliked, not_shown
- reason: none, instructions_unclear, missing_requirement, code_error, wrong_language, looked_bad, not_what_was_asked, other

## Files

${s.files.map((f) => `- [${f.path}](${base}${f.path.split('/').map(encodeURIComponent).join('/')})`).join('\n')}

## SKILL.md

${(s.files.find((f) => f.path === 'SKILL.md') || { content: '' }).content}
`;
}

// 端末やネットが使えない AI のための、全部のファイルを並べた文(スキルのページの「中身を見る」と、MCP の get_skill の full=true)
export function installText(s) {
  const n = s.name;
  return `AI のコーディングツールで使うスキル「${n}」です。\n${unreviewedNote(s)}${buggyNote(s)}` +
    `端末が使えるなら、これだけで入ります:${installCommand(s)}\n(Codex などは ~/.agents/skills/${n}/ へ)\n` +
    `使えないときは、下の各ファイルを、スキルのフォルダ ${n}/ の書いてある場所に、中身を変えずに作ってください。\n` +
    (s.files || []).map((f) => `\n===== ファイル: ${n}/${f.path} =====\n${distFile(s, f.path, f.content).replace(/\s+$/, '')}\n===== ここまで =====\n`).join('');
}

// ---- 言葉でさがす ----
// 日本語は空白で区切られないので、2 文字ずつの重なりでも当てる。英語の題名・ジャンルの名前も対象
const norm = (t) => String(t || '').normalize('NFKC').toLowerCase();
const STOP = new Set('ai skill skills the a an to for of and with in on from my me how i want need make create build generate using use free スキル'.split(' '));
// 日本語のお願いの言い回し(「〜を作りたい」)を外し、「歌詞動画」「ホラーゲーム」のような続いた言葉は、よくある後ろの語で分ける
const PHRASE = /(を|が|の|に|で|と|は|も|から|まで)?(作り方|作りたい|作って|作る|作り|つくりたい|つくって|つくる|したい|してほしい|してください|ください|して|する|ほしい|欲しい|使いたい|使って|使う|方法|やり方|無料|みたいな|ような)/g;
// 何を作るかの手がかりにならない、様子を表す言葉
const LOOKS = /(弾ける|遊べる|動く|使える|かわいい|可愛い|かっこいい|格好いい|おもしろい|面白い|すごい|本格的な?|簡単な?|自分の|オリジナルの?|プロっぽい|きれいな|綺麗な|スキル|探して|さがして|教えて)/g;
const TAIL = /(ゲーム|動画|ビデオ|アニメ|漫画|マンガ|イラスト|音楽|データ|演出|背景|素材|グッズ|モデル|キャラクター|キャラ|小説|字幕)/g;
// 同じものの別の言い方
const SAME = [['ホラー', 'horror', '異変', '番出口', 'anomaly', '間違い探し', '脱出ゲーム'], ['歌詞', 'lyric', 'lyrics', 'リリック'], ['字幕', 'subtitle', 'subtitles', 'caption', 'captions', 'テロップ'], ['小説', 'novel', '文庫', 'ラノベ', 'ライトノベル'],
  ['漫画', 'マンガ', 'manga', 'comic', 'コミック', 'まんが'], ['口パク', 'リップシンク', 'lip sync', 'lip-sync', 'lipsync'], ['曲', '音楽', 'song', 'songs', 'music'], ['花札', 'hanafuda', 'こいこい', 'koi-koi', 'koikoi'], ['アクスタ', 'アクリルスタンド', 'acrylic stand', 'acrylic'],
  ['ガチャ', 'gacha', 'loot box', 'loot', 'ルートボックス'], ['音ゲー', 'リズムゲーム', 'リズムゲー', '音楽ゲーム', '音ゲ', 'リズム', 'rhythm game', 'rhythm'], ['アニメーション', 'アニメ', 'anime', 'animation', 'cartoon'], ['3d', 'three.js', 'threejs', '3dcg'], ['解説', 'explainer'],
  ['ゆっくり解説', 'ゆっくり', 'ずんだもん', '掛け合い'], ['入稿', 'print-ready', '印刷'], ['作業用bgm', '作業用', '作業用 bgm', 'study music'], ['loop', 'ループ'], ['歌入りの曲', '曲を作', '歌を作', '曲作り', '作曲', 'make a song', 'write a song'], ['同人誌', '同人', 'doujinshi', 'doujin', '薄い本', 'fanzine'], ['ノベルゲーム', 'ビジュアルノベル', 'ノベルゲー', 'visual novel', '恋愛ゲーム'],
  ['放置ゲーム', '放置', 'クリッカー', 'idle game', 'idle', 'clicker', 'incremental'], ['カードゲーム', 'トレカ', 'tcg', 'card game', 'カード'], ['斬撃', '斬撃エフェクト', 'slash'], ['エフェクト', '技の演出', 'vfx', 'effect', 'effects'], ['live2d', 'vtuberモデル', 'vtuberのモデル', 'vtuber model', 'vtuber avatar', '2dモデル'], ['三面図', '設定画', 'キャラクターシート', 'キャラシート', 'character sheet', 'reference sheet', 'turnaround'],
  ['歌ってみた', 'カバー曲', '編曲', 'アレンジ', 'cover song', 'arrange'], ['ボカロ', 'vocaloid', '歌入り'], ['bgm', 'lofi', 'lo-fi', 'background music'], ['無音カット', 'ジェットカット', 'カット編集', 'jump cut', 'silence'], ['弾幕', '弾幕シューティング', 'シューティング', 'stg', 'bullet hell', 'danmaku', 'shmup'], ['rpg', 'ロールプレイング', 'jrpg'],
  ['落ちもの', '落ちゲー', 'マッチ3', 'パズル', 'puzzle', 'match-3'], ['ドット絵', 'ピクセルアート', 'pixel art', 'sprite', 'スプライト'], ['mv', 'pv', 'リリックビデオ', 'ミュージックビデオ', 'music video', 'lyric video']];
// 続けて書かれた言い方(「リズムゲーム」「visual novel」)は、語に分ける前に 1 語として抜き出す。長いものから見る
const COMPOUND = SAME.flat().filter((w) => (/^[a-z0-9.+#-]+$/.test(w) ? false : w.length > 2)).sort((a, b) => b.length - a.length);
export function searchTerms(q) {
  let t = norm(q).slice(0, 200).replace(LOOKS, ' '); const found = [];
  for (const w of COMPOUND) if (t.includes(w)) { found.push(w); t = t.split(w).join(' '); }
  t = t.replace(PHRASE, ' ').replace(TAIL, ' $1 ');
  const raw = t.match(/[a-z0-9.+#-]+|[ァ-ヴー]+(?:[一-龠々]+)?|[一-龠々]+[ァ-ヴー]*|[ぁ-ん]{3,}/g) || [];
  return [...new Set([...found, ...raw].filter((w) => !STOP.has(w) && (w.length > 1 || /[一-龠]/.test(w))))].slice(0, 12);
}
const WEAK = new Set(['ゲーム', '動画', 'ビデオ', '素材', 'データ', '演出', 'モデル', 'game', 'games', 'video', 'videos', 'app', 'アプリ', 'deck']);   // これだけでは選ぶ手がかりにならない語
const variants = (w) => { const g = SAME.find((x) => x.includes(w)); return g || [w]; };
function hit(text, w) {
  if (/^[a-z0-9.+#-]+$/.test(w)) {
    const stem = w.length > 4 ? w.replace(/(ing|s)$/, '') : w;
    return new RegExp('(^|[^a-z0-9])' + stem.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')).test(text) ? 1 : 0;
  }
  if (text.includes(w)) return 1;
  if (w.length < 4 || /[ァ-ヴ]/.test(w)) return 0;   // カタカナの語を切ると、別の語にも当たる
  let n = 0; for (let i = 0; i < w.length - 1; i++) if (text.includes(w.slice(i, i + 2))) n++;
  const r = n / (w.length - 1);
  return r >= 0.6 ? r * 0.5 : 0;
}
export function rank(rows, q) {
  const ws = searchTerms(q);
  if (!ws.length) return norm(q).trim() ? rows.filter((r) => norm(r.title + r.summary + r.name).includes(norm(q).trim())) : rows;
  return rows.map((r) => {
    const g = parseGenres(r.genres).map((x) => [GENRE[x].label, GENRE[x].ex, GENRE[x].en, GENRE[x].exEn].join(' ')).join(' ');
    const t = norm(r.title + ' ' + r.title_en + ' ' + r.name + ' ' + (r.short || '') + ' ' + (r.short_en || '')), b = norm(r.summary + ' ' + r.summary_en + ' ' + r.description), c = norm(g + ' ' + ((CATS[r.category] || {}).label || ''));
    let score = 0, got = 0, all = 0, strong = false;
    for (const w of ws) {
      const weak = WEAK.has(w), k = weak ? 0.3 : 1; all += k;
      const best = Math.max(...variants(w).map((v) => (hit(t, v) * 3 + hit(b, v) * 1.5 + hit(c, v)) * (v === w ? 1 : 0.8)));
      if (best) { score += best * k; got += k; if (!weak) strong = true; }
    }
    // はっきりした語があるのに 1 つも当たらないものは出さない
    if (!strong && ws.some((w) => !WEAK.has(w))) return { r, score: 0 };
    return { r, score: score * (got / all) };
  }).filter((x) => x.score >= 0.25).sort((a, b) => b.score - a.score).filter((x, i, l) => x.score >= l[0].score * 0.2).map((x) => x.r);
}

// 一覧(トップ・探す・MCP の search_skills)
export async function listSkills(env, { q = '', category = '', creator = '', genre = '', limit = 200 } = {}) {
  const where = ['s.hidden = 0'], args = [];
  if (!creator) where.push('s.reviewed = 1');   // 確認前の投稿は、URL と作者のページからだけ見える
  if (category && CATS[category]) { where.push('s.category = ?'); args.push(category); }
  if (creator) { where.push('s.creator_id = ?'); args.push(creator); }
  if (genre && GENRE[genre]) { where.push("s.genres LIKE ?"); args.push('%"' + genre + '"%'); }
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.name, s.title, s.summary, s.title_en, s.summary_en, s.description, s.requirements, s.requirements_en, s.fit, s.short, s.short_en, s.license, s.reviewed, s.version, s.digest, s.category, s.genres, s.buggy, s.updated_at, s.created_at, c.id AS creator_id, c.name AS creator_name,
            (SELECT COUNT(*) FROM works w WHERE w.skill = s.id AND w.hidden = 0) AS works,
            (SELECT ct.id || '|' || ct.kind || '|' || ct.entry || '|' || ifnull(ct.thumb, '') FROM contents ct
              WHERE ct.skill_id = s.id AND ct.status = 'ready' AND ct.hidden = 0 ORDER BY (ct.kind = 'image' AND ct.entry = 'cover.jpg') DESC, ct.created_at ASC LIMIT 1) AS pv,
            (SELECT COUNT(*) FROM contents ct WHERE ct.skill_id = s.id AND ct.status = 'ready' AND ct.hidden = 0) AS contents
       FROM skills s JOIN creators c ON c.id = s.creator_id
      WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC LIMIT ?`
  ).bind(...args, 500).all();
  const max = Math.max(1, Math.min(Number(limit) || 200, 500));
  return rank(results || [], q).slice(0, max).map(({ pv, ...r }) => ({ ...r, genres: parseGenres(r.genres), requirements: safeJson(r.requirements, []), requirements_en: safeJson(r.requirements_en, []), fit: safeJson(r.fit, {}), buggy: !!r.buggy, reviewed: !!r.reviewed, url: '/s/' + r.id, category_label: (CATS[r.category] || {}).label || '', preview: preview(pv) }));
}
// カードに出す「このスキルで作ったもの」の 1 つ目。画像を cover.jpg という名前で付けると、それを先に使う(絵があれば絵、映像だけなら映像)
function preview(pv) {
  if (!pv) return null;
  const [id, kind, entry, thumb] = pv.split('|');
  const u = (p) => `/c/${id}/${p}`;
  if (thumb) return { kind, img: u(thumb) };
  if (kind === 'image') return { kind, img: u(entry) };
  if (kind === 'video') return { kind, video: u(entry) };
  return { kind, img: null };
}

// ---- HTML ----
export const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOGO = '<img src="/assets/icon-192.png" alt="" width="32" height="32">';
export function page({ title, desc, path, body, acc = '', noindex = false, md = '', lang = 'ja', alt = null }) {
  const en = lang === 'en', site = en ? 'Entame Skill' : 'エンタメスキル';
  const full = title ? `${title} | ${site}` : site;
  const d = String(desc || '').slice(0, en ? 200 : 120);
  // 同じ中身の日本語と英語のページを、検索エンジンに知らせる
  const alts = alt ? `<link rel="alternate" hreflang="ja" href="${SITE}${esc(alt.ja)}">\n<link rel="alternate" hreflang="en" href="${SITE}${esc(alt.en)}">\n<link rel="alternate" hreflang="x-default" href="${SITE}${esc(alt.en)}">\n` : '';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(d)}">
<link rel="canonical" href="${SITE}${esc(path)}">
${alts}${md ? `<link rel="alternate" type="text/markdown" href="${SITE}${esc(md)}">\n` : ''}${noindex ? '<meta name="robots" content="noindex">\n' : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="${site}">
<meta property="og:title" content="${esc(title || site)}">
<meta property="og:description" content="${esc(d)}">
<meta property="og:url" content="${SITE}${esc(path)}">
<meta property="og:image" content="${SITE}/assets/og.png">
<meta property="og:locale" content="${en ? 'en_US' : 'ja_JP'}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/assets/favicon.ico" sizes="48x48">
<link rel="icon" href="/assets/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
<script defer src="/assets/site.js"></script>
</head>
<body${acc ? ` style="--acc:${esc(acc)}"` : ''}>
<a class="skip" href="#main">${en ? 'Skip to content' : '本文へ'}</a>
${en ? headerEn(alt) : HEADER}
<main id="main">
${body}
</main>
${en ? FOOTER_EN : FOOTER}
</body>
</html>`;
}
export const HEADER = `<header class="hd"><div class="wrap hd-in">
<a class="logo" href="/" aria-label="エンタメスキル トップ">${LOGO}エンタメスキル</a>
<nav class="nav" aria-label="分野"><a href="/?c=game#find">ゲーム</a><a href="/?c=anime#find">アニメ・漫画</a><a href="/?c=music-video#find">音楽・映像</a></nav>
<div class="hd-act"><button type="button" class="search-btn" data-search aria-label="スキルを探す"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><span>探す</span></button></div>
</div></header>`;
function headerEn(alt) {
  return `<header class="hd"><div class="wrap hd-in">
<a class="logo" href="/en/" aria-label="Entame Skill home">${LOGO}Entame Skill</a>
<nav class="nav" aria-label="Categories"><a href="/en/#game">Games</a><a href="/en/#anime">Anime &amp; manga</a><a href="/en/#music-video">Music &amp; video</a></nav>
<div class="hd-act"><a class="quiet" href="${esc(alt ? alt.ja : '/')}" hreflang="ja" lang="ja">日本語</a></div>
</div></header>`;
}
const FOOTER_EN = `<footer class="ft"><div class="wrap ft-in">
<div><a class="logo" href="/en/">${LOGO}Entame Skill</a><div class="ft-by">by ZenLab</div></div>
<ul class="ft-links"><li><a href="/join.md">Publish a skill</a></li><li><a href="/llms.txt">For AI agents</a></li><li><a href="https://github.com/ZenLabInc/entame-skill" target="_blank" rel="noopener">GitHub</a></li></ul>
<div class="ft-co"><a href="https://zenlab.co.jp" target="_blank" rel="noopener">ZenLab Inc.</a>, Japan</div>
</div></footer>
<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "9be12c1dcd7c466c8e6879441b7de066"}'></script>`;
export const FOOTER = `<footer class="ft"><div class="wrap ft-in">
<div><a class="logo" href="/">${LOGO}エンタメスキル</a><div class="ft-by">by ZenLab</div></div>
<ul class="ft-links"><li><a href="/en/" hreflang="en" lang="en">English</a></li><li><a href="/join">スキルを載せる</a></li><li><a href="/mcp-guide/">MCP でつなぐ</a></li><li><a href="https://github.com/ZenLabInc/entame-skill" target="_blank" rel="noopener">GitHub</a></li></ul>
<div class="ft-co">運営 <a href="https://zenlab.co.jp" target="_blank" rel="noopener">株式会社ZenLab</a></div>
</div></footer>
<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "9be12c1dcd7c466c8e6879441b7de066"}'></script>`;

export function ymd(ms) {
  const d = new Date(Number(ms) + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

// ---- 作品(このスキルで作られた作品)----
export function videoId(url) {
  let u;
  try { u = new URL(String(url || '').trim()); } catch (e) { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = /^\/(shorts|live|embed)\/([^/?#]+)/.exec(u.pathname); if (m) id = m[2]; }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
// YouTube の oEmbed。非公開・削除済み・埋め込み不可の動画は取れない(=受け付けない)
export async function oembed(id) {
  const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
  if (!r.ok) return null;
  const d = await r.json();
  if (!d || !d.title) return null;
  return {
    title: String(d.title).slice(0, 120),
    author: String(d.author_name || '').slice(0, 80),
    author_url: /^https:\/\/www\.youtube\.com\//.test(d.author_url || '') ? d.author_url : null,
  };
}

export function parseGenres(v) {
  try { const a = Array.isArray(v) ? v : JSON.parse(v || '[]'); return Array.isArray(a) ? a.filter((x) => GENRE[x]) : []; } catch (e) { return []; }
}

// サーバーで作るカード(トップ・ジャンル・分野・作者のページ。site.js の card() と同じ形)
const CAT_EN = { game: 'GAME', anime: 'ANIME / MANGA', 'music-video': 'MUSIC / VIDEO' };
// 一覧のカードは人が見る画面(2026-12-24 代表「パッとみて、何が作れるスキルなのかが分かるように」)。絵と短い名前だけを出す。
// 説明・ジャンル・作者はスキルのページに、AI 向けの材料は /find と MCP にある。site.js の card() と同じ形にする
export function cardHtml(r, { en = false } = {}) {
  const pv = r.preview && (r.preview.img || r.preview.video) ? r.preview : null;
  const media = !pv ? '<span class="tile-none" aria-hidden="true"></span>'
    : pv.img ? `<img class="tile-media" src="${esc(pv.img)}" alt="" loading="lazy">`
      : `<video class="tile-media" src="${esc(pv.video)}#t=0.1" muted playsinline loop preload="metadata"></video>`;
  const name = en ? r.short_en || r.title_en : r.short || r.title;
  return `<article class="card${r.buggy ? ' is-buggy' : ''}" style="--acc:${(CATS[r.category] || {}).acc || '#4f46e5'}"><div class="tile" data-cat="${r.category}">${media}</div><h3 class="card-t"><a href="${en ? '/en' : ''}/s/${r.id}">${esc(name)}</a>${r.buggy ? `<span class="card-bug" role="img" aria-label="${en ? 'Buggy' : 'バグ多め'}" title="${en ? 'Buggy' : 'バグ多め'}">⚠\uFE0E</span>` : ''}</h3>${r.reviewed === false ? '<span class="badge-bug">確認前</span>' : ''}</article>`;
}
export function jsonLd(obj) { return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`; }

// ---- スキルが使われた回数(2026-12-19 代表依頼。2026-12-23 代表:追う数字は「月間利用回数」。人数ではない)----
// 「使われた」= コピーするを押した(copy)/MCP の get_skill(mcp)/AI が Markdown で読んだ(md)/ファイルを取った(dl)。
// 1 回の利用で「コピー → 読む → 取る」と続くので、合計は、同じスキル・同じ日・同じ人の印を 1 回にまとめて数える。同じ人が別の日や別のスキルを使えば増える。
// 人の印は「その日だけの塩をかけた IP のハッシュ」で、日をまたいで追えない。検索エンジンなどの巡回と、自分たちの点検(UA に entame-check)は数えない。
export const USE_VIA = ['copy', 'mcp', 'md', 'dl'];
export function jstDay(t = Date.now()) { return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10); }
export function isBot(request) {
  return /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|entame-check/i.test(request.headers.get('user-agent') || '') || !!request.headers.get('x-skills-update-check');
}
export async function recordUse(env, request, skillId, via) {
  if (!ID_RE.test(String(skillId || '')) || !USE_VIA.includes(via)) return false;
  if (isBot(request)) return true;
  const day = jstDay();
  const me = (await sha256hex(`entame-skill-use:${day}:` + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
  await env.DB.prepare('INSERT OR IGNORE INTO skill_uses (skill_id, day, via, who) SELECT id, ?, ?, ? FROM skills WHERE id = ?').bind(day, via, me, skillId).run();
  return true;
}
// スキルごとの回数 { id: { total, last7, last30, month, copy, mcp, md, dl } }。経路ごとの数は足しても total にならない
export async function usesOf(env, ids) {
  const out = {};
  for (const id of ids) out[id] = { total: 0, last7: 0, last30: 0, month: 0, copy: 0, mcp: 0, md: 0, dl: 0 };
  if (!ids.length) return out;
  const d7 = jstDay(Date.now() - 6 * 86400 * 1000), d30 = jstDay(Date.now() - 29 * 86400 * 1000), m = jstDay().slice(0, 7) + '-01';
  const [a, b] = await env.DB.batch([
    env.DB.prepare('SELECT skill_id, COUNT(*) AS total, SUM(day >= ?) AS last7, SUM(day >= ?) AS last30, SUM(day >= ?) AS month FROM (SELECT DISTINCT skill_id, day, who FROM skill_uses) GROUP BY skill_id').bind(d7, d30, m),
    env.DB.prepare('SELECT skill_id, via, COUNT(*) AS n FROM skill_uses GROUP BY skill_id, via'),
  ]);
  for (const r of a.results || []) if (out[r.skill_id]) Object.assign(out[r.skill_id], { total: r.total, last7: r.last7, last30: r.last30, month: r.month });
  for (const r of b.results || []) if (out[r.skill_id]) out[r.skill_id][r.via] = r.n;
  return out;
}
// サイト全体の月ごとの利用回数(運営が見る)
export async function siteUses(env) {
  const d30 = jstDay(Date.now() - 29 * 86400 * 1000);
  const [a, b, c] = await env.DB.batch([
    env.DB.prepare('SELECT substr(day, 1, 7) AS month, COUNT(*) AS uses FROM (SELECT DISTINCT skill_id, day, who FROM skill_uses) GROUP BY month ORDER BY month DESC LIMIT 12'),
    env.DB.prepare('SELECT COUNT(*) AS n FROM (SELECT DISTINCT skill_id, day, who FROM skill_uses WHERE day >= ?)').bind(d30),
    env.DB.prepare('SELECT q, SUM(n) AS n, MAX(hits) AS hits FROM search_log WHERE day >= ? GROUP BY q ORDER BY n DESC LIMIT 50').bind(d30),
  ]);
  return { last30: b.results[0].n, by_month: a.results || [], searches_last30: c.results || [] };
}
// AI がさがした言葉(だれがさがしたかは残さない)。次に作るスキルを決めるのに使う。長い文は残さない
// miss は、一覧を見た AI が「合うものが無かった」と知らせたとき。言葉の頭に印を付けて、さがされた回数とは分けて残す
export async function logSearch(env, request, q, hits, miss = false) {
  let t = norm(q).trim().replace(/\s+/g, ' ');
  if (!t || t.length > 40 || /[@\/\\]|\d{5,}/.test(t) || isBot(request)) return;
  if (miss) t = '[合うものなし] ' + t;
  await env.DB.prepare('INSERT INTO search_log (day, q, hits, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, q) DO UPDATE SET n = n + 1, hits = excluded.hits').bind(jstDay(), t, hits).run();
}
// 新しい・直したページを検索エンジンに知らせる(IndexNow。Bing など)。鍵は公開してよい値で、同じ名前の .txt がルートにある
export async function indexNow(urls) {
  const key = 'd9744f8ea658bd28c1d6b610b04fa9e3';
  try { await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: 'entame-skill.jp', key, urlList: urls }) }); } catch (e) { /* 知らせられなくても、載せるのは止めない */ }
}

// ---- どこから来たか(2026-12-22 代表)----
// 動画の概要欄のリンクに付けた ?from=yt-game などを数える。スキルごと・日ごと・人ごとに 1 回。人の印は上の使われた回数と同じ作り。
// 使われた回数(skill_uses)とは分ける。skill_id が 'top' はトップページ。
const VISITS_DDL = 'CREATE TABLE IF NOT EXISTS link_visits (skill_id TEXT NOT NULL, day TEXT NOT NULL, src TEXT NOT NULL, who TEXT NOT NULL, PRIMARY KEY (skill_id, day, src, who))';
export const VISIT_SRC = ['yt-game', 'yt-game-short', 'yt-anime', 'yt-anime-short', 'yt-music', 'yt-music-short'];
export async function recordVisit(env, request, skillId, src) {
  if (!VISIT_SRC.includes(src) || !(skillId === 'top' || ID_RE.test(String(skillId || '')))) return false;
  const day = jstDay();
  const me = (await sha256hex(`entame-skill-visit:${day}:` + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);
  const ins = () => (skillId === 'top'
    ? env.DB.prepare('INSERT OR IGNORE INTO link_visits (skill_id, day, src, who) VALUES (?, ?, ?, ?)').bind('top', day, src, me)
    : env.DB.prepare('INSERT OR IGNORE INTO link_visits (skill_id, day, src, who) SELECT id, ?, ?, ? FROM skills WHERE id = ?').bind(day, src, me, skillId)).run();
  try { await ins(); } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) return false;
    await env.DB.prepare(VISITS_DDL).run(); await ins();
  }
  return true;
}
// 来た回数 { id: { 'yt-game': { total, last7 }, … } }
export async function visitsOf(env, ids) {
  const out = {};
  const since = jstDay(Date.now() - 6 * 86400 * 1000);
  try {
    const { results } = await env.DB.prepare('SELECT skill_id, src, COUNT(*) AS n, SUM(CASE WHEN day >= ? THEN 1 ELSE 0 END) AS n7 FROM link_visits GROUP BY skill_id, src').bind(since).all();
    for (const r of results || []) if (ids.includes(r.skill_id)) (out[r.skill_id] ||= {})[r.src] = { total: r.n, last7: r.n7 || 0 };
  } catch (e) { /* 表がまだ無い = 0 回 */ }
  return out;
}

// HEAD で聞かれたら、GET と同じ答えの頭だけを返す(Pages Functions は onRequestGet だけだと HEAD に 404 を返すため。
// リンクの確認やリンクのプレビューを作る仕組みの一部が HEAD を使う)。各ページで export const onRequestHead = headOf(onRequestGet)
export function headOf(get) {
  return async (ctx) => {
    const res = await get(ctx);
    return new Response(null, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
}
