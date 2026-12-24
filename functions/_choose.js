// AI が、利用者に合うスキルを選ぶための材料(2026-12-24 代表「AI が自分に合うスキルを選べる検索方式」)。
// 選ぶのは相手の AI。このサイトでは AI を動かさない。/find と MCP の search_skills が同じものを返す
import { SITE } from './_lib.js';

// 要るもの(短い札)。スキルの requirements を、選ぶときに見比べられる形にしたもの
export const NEEDS = {
  browser: ['ブラウザで見られる', 'result opens in a browser'],
  node: ['Node.js', 'Node.js'],
  python: ['Python', 'Python'],
  ffmpeg: ['ffmpeg', 'ffmpeg'],
  chrome: ['Google Chrome', 'Google Chrome'],
  whisper: ['文字起こしのモデル(約 1.6GB)', 'speech-to-text model (about 1.6 GB)'],
  voice: ['声のソフト(無料)', 'free voice software'],
  blender: ['Blender', 'Blender'],
  obs: ['OBS Studio', 'OBS Studio'],
  'image-ai': ['画像生成 AI か手描きの差分', 'image AI or hand-drawn variations'],
  'local-ai': ['大きな無料の AI モデル(数 GB〜)', 'large free AI models (several GB or more)'],
  mac: ['Apple シリコンの Mac(ほかは未確認)', 'Apple silicon Mac (others untested)'],
  'paid-api': ['有料の API', 'paid API'],
};
export const CATALOG_MAX = 150;   // 一度に渡す一覧の上限。超えたら、言葉で当たったものと新しいものを優先する

const isJa = (q) => /[ぁ-んァ-ヴ一-龠]/.test(q);
const one = (t) => String(t || '').replace(/\s+/g, ' ').trim();
// 一覧の 1 件分。日本語でさがされたら日本語、ほかは英語
export function brief(r, ja) {
  const f = r.fit || {}, needs = (f.needs || []).map((n) => (NEEDS[n] ? NEEDS[n][ja ? 0 : 1] : '')).filter(Boolean);
  return {
    id: r.id, title: one(ja ? r.title : r.title_en || r.title),
    good_for: one(ja ? f.for : f.for_en) || one(ja ? r.summary : r.summary_en || r.summary),
    not_for: one(ja ? f.not : f.not_en), needs, ...(r.buggy ? { buggy: true } : {}),
  };
}
export function catalog(q, hits, all) {
  const seen = new Set(hits.map((r) => r.id));
  return [...hits, ...all.filter((r) => !seen.has(r.id))].slice(0, CATALOG_MAX).map((r) => brief(r, isJa(q)));
}
export const HOW = [
  'Read the whole list, not only the keyword matches. Keyword matches can be wrong. / 言葉で当たったものだけでなく、一覧の全部を読む。',
  'Choose by what the user wants to end up with, who it is for, what they already have (pictures, a song, footage), their computer, budget and experience. / できあがり・だれのためか・手元の素材・パソコン・予算・経験で選ぶ。',
  'Drop any skill whose "not for" matches the request. A part is not a finished work: do not offer a part to someone who wants the whole thing. / 「合わない」に当たるものは外す。部品を、完成品がほしい人に勧めない。',
  'Suggest 1 to 3 skills with one plain sentence each on why. If one detail would change the choice, ask only that one question. / 1〜3 個を、理由を 1 文ずつ添えて勧める。決め手が足りないときだけ、1 つ質問する。',
  'A vague request is not "nothing fits". Offer 2 or 3 different kinds of result from the list and ask which is closest. / 希望が漠然としているだけなら「無い」とせず、一覧から種類の違うものを 2〜3 個見せて、どれが近いか聞く。',
  'If nothing really fits, say so and carry on without a skill. / 本当に合うものがなければ、無いと伝えて、スキルなしで進める。',
];
const missUrl = (q) => `${SITE}/find?miss=1&q=${encodeURIComponent(q)}`;
export const MISS_NOTE = 'If nothing fits, you may report it so that the missing skill can be made. Only the kind of thing is kept, never who asked. / 合うものが無かったことを知らせると、次に作るスキルの参考になる(だれが探したかは残らない)。';

export function findMarkdown(q, hits, all) {
  const t = one(q).replace(/[`<>[\]]/g, ' '), ja = isJa(q), list = catalog(q, hits, all), top = hits.slice(0, 5);
  return `# Choose a skill for "${t}"

## How to choose / 選び方

${HOW.map((h, i) => `${i + 1}. ${h}`).join('\n')}

Then open ${SITE}/s/<id>.md for the chosen skill and follow it. No install or account is needed.
選んだら ${SITE}/s/<id>.md を開いて、そのとおりに進めてください。

## Keyword matches / 言葉で当たったもの

${top.length ? top.map((r) => `- ${r.id} ${one(ja ? r.title : r.title_en || r.title)}`).join('\n') : 'None. This does not mean nothing fits. / なし。合うものが無いという意味ではありません。'}

## All skills${list.length < all.length ? ` (${list.length} of ${all.length}; search again with other words for the rest)` : ''} / 一覧

${list.map((b) => `- ${b.id} | ${b.title}${b.buggy ? (ja ? '(バグ多め)' : ' (buggy)') : ''}\n  ${ja ? '合う' : 'Good for'}: ${b.good_for}${b.not_for ? `\n  ${ja ? '合わない' : 'Not for'}: ${b.not_for}` : ''}${b.needs.length ? `\n  ${ja ? '要るもの' : 'Needs'}: ${b.needs.join(', ')}` : ''}`).join('\n')}

## Nothing fits? / 合うものが無いとき

${MISS_NOTE}
${missUrl(q)}
`;
}
