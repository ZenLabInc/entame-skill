// /llms.txt(AI のアシスタントや検索がこのサイトを読むための案内。https://llmstxt.org/ の形)
import { CATS, GENRES, SITE, listSkills, headOf } from './_lib.js';
export async function onRequestGet({ env }) {
  const rows = await listSkills(env, { limit: 500 });
  const t = `# エンタメスキル(entame-skill.jp)

> ゲーム・アニメ・漫画・音楽・映像を AI で作るための「スキル」(Agent Skills・SKILL.md)を、無料で共有するサイト。Claude Code・Codex・Cursor などの AI のコーディングツールに、ボタンでコピーして貼るだけで入る。VTuber・ボカロ・ゆっくり解説・ノベルゲーム・ガチャ・音ゲーなど、日本のデジタルエンタメのジャンルで探せる。運営は株式会社ZenLab。

Free, MIT-licensed skills (Agent Skills, SKILL.md) for creating games, anime, manga, music and video with AI coding agents. No account is needed to search or use them.

## For AI agents
- Fastest: open ${SITE}/find?q=<what to make> (Japanese or English). It returns every skill with who it is for and what it needs, so you can choose the one that fits your user. No install needed
- Search as JSON: ${SITE}/api/skills?q=<words>&limit=5
- Read and install one skill: ${SITE}/s/<id>.md (one command, all files listed)
- MCP server (no key): ${SITE}/mcp (search_skills, get_skill)
- Skill index: ${SITE}/.well-known/agent-skills/index.json
- Always find the right skill automatically: install the small entry skill ${SITE}/entame-skill.md
- Publish a skill (account in one request, no email): ${SITE}/join.md

## 使い方
- スキルを探す・入れる:MCP サーバー ${SITE}/mcp(search_skills・get_skill。キー不要)。設定の仕方は ${SITE}/mcp-guide/
- 各スキルは ${SITE}/s/<id>.md で、入れ方と中身を Markdown で読める。ライセンスは MIT
- ジャンルの一覧:${SITE}/genre/

## 分野
${Object.entries(CATS).map(([id, c]) => `- [${c.label}のスキル](${SITE}/category/${id})`).join('\n')}

## ジャンル
${GENRES.map((g) => `- [${g.label}](${SITE}/genre/${g.id}):${g.ex}`).join('\n')}

## スキル
${rows.map((r) => `- [${r.title}](${SITE}/s/${r.id}.md):${r.summary}${r.title_en ? ' / ' + r.title_en : ''}${r.buggy ? '(バグ多め)' : ''}`).join('\n')}
`;
  return new Response(t, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=600' } });
}

export const onRequestHead = headOf(onRequestGet);
