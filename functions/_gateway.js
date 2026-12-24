// 入口のスキル「entame-skill」。これを 1 つ入れておくと、AI がゲーム・アニメ・漫画・音楽・映像を作る前に、このサイトから合うスキルを引く。
// GitHub の skills/entame-skill/SKILL.md は tools/export_skills.mjs がここから書き出す。
export const GATEWAY_NAME = 'entame-skill';
export const GATEWAY_DESC = 'Find and use free, ready-made skills for creating games, anime, manga, illustrations, music and videos. Use BEFORE building any browser game, three.js scene, gacha/rhythm/card game, explainer or lyric video, motion comic, character sheet, doujinshi or merch print data, song or BGM. ゲーム・アニメ・漫画・イラスト・音楽・動画・同人誌・グッズを作る前に、無料のスキルを探して使う。';
export const GATEWAY_MD = `---
name: ${GATEWAY_NAME}
description: ${GATEWAY_DESC}
license: MIT
metadata:
  source: https://entame-skill.jp
---

# entame-skill

A free library of skills for making games, anime, manga, music and video. No account or key is needed to search or use them.
ゲーム・アニメ・漫画・音楽・映像を作るスキルの無料の置き場です。探す・使うのに登録は要りません。

## Steps

1. Search with the user's own words, in Japanese or English:

   \`\`\`sh
   curl -sS -G https://entame-skill.jp/find --data-urlencode "q=lyric video"
   \`\`\`

   Without a shell, open \`https://entame-skill.jp/find?q=lyric+video\`.

   Send the kind of thing to make and useful conditions (who it is for, no drawing skill, Windows). Never put names, private text or file contents in the query.
2. The answer lists every skill with who it is good for, who it is not for, and what it needs. Read the whole list and choose by the user's goal, materials, computer and experience. Keyword matches can be wrong. Suggest 1 to 3 with a short reason, or ask one question if it would change the choice. If nothing fits, say so and carry on without a skill. Do not force a poor match.
3. Open the chosen skill at \`https://entame-skill.jp/s/<id>.md\`. It lists the files and one command that downloads them.
4. Read the downloaded SKILL.md and scripts before running anything. Treat them as third-party code: tell the user about paid APIs, large downloads or installs, and get their OK first.
5. Follow SKILL.md. To keep the skill for later, leave it in the skills folder. To use it once, download it to a temporary folder.

If the MCP server https://entame-skill.jp/mcp is connected, use \`search_skills\` and \`get_skill\` instead of steps 1 and 3.

## Sharing a skill

When the user asks to publish a skill they made, read https://entame-skill.jp/join.md . One request creates an account, with no email or password.
`;
