// /llms.txt(AI のアシスタントや検索がこのサイトを読むための案内。https://llmstxt.org/ の形)
import { CATS, GENRES, SITE, listSkills, headOf } from './_lib.js';
export async function onRequestGet({ env }) {
  const rows = await listSkills(env, { limit: 500 });
  const t = `# エンタメスキル(entame-skill.jp)

> ゲーム・アニメ・漫画・音楽・映像を AI で作るための「スキル」(Agent Skills・SKILL.md)を、無料で共有するサイト。Claude Code・Codex・Cursor などの AI のコーディングツールに、ボタンでコピーして貼るだけで入る。VTuber・ボカロ・ゆっくり解説・ノベルゲーム・ガチャ・音ゲーなど、日本のデジタルエンタメのジャンルで探せる。運営は株式会社ZenLab。

- スキルを探す・入れる:MCP サーバー ${SITE}/mcp(search_skills・get_skill。キー不要)。設定の仕方は ${SITE}/mcp-guide/
- 各スキルのページ(${SITE}/s/<id>)は、Accept: text/markdown で開くと、入れ方の指示を Markdown で返す
- ジャンルの一覧:${SITE}/genre/

## 分野
${Object.entries(CATS).map(([id, c]) => `- [${c.label}のスキル](${SITE}/category/${id})`).join('\n')}

## ジャンル
${GENRES.map((g) => `- [${g.label}](${SITE}/genre/${g.id}):${g.ex}`).join('\n')}

## スキル
${rows.map((r) => `- [${r.title}](${SITE}/s/${r.id}):${r.summary}${r.buggy ? '(バグ多め)' : ''}`).join('\n')}
`;
  return new Response(t, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=600' } });
}

export const onRequestHead = headOf(onRequestGet);
