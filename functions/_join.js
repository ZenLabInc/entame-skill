// スキルの載せ方(/join は人向け、/join.md は AI 向け)
import { SITE, CATS, GENRES } from './_lib.js';
import { NEEDS } from './_choose.js';
export const RULES = [
  '自分で作ったもの、または配ってよいものだけを載せる',
  '載せたスキルは MIT ライセンスになり、だれでも無料で使い、直し、配れる',
  'パスワードやキー、個人情報を入れない。人の PC やデータを傷つけるものを載せない',
  '運営は、問題のあるものを断りなく非公開にすることがある',
];
export const JOIN_MD = `# Publish a skill on entame-skill.jp / スキルを載せる

One request creates an account. No email, no password, no browser. An AI agent may do this when its user asked for it.
名前だけでアカウントを作れます。メールもパスワードも要りません。AI が代わりに作ってもかまいません(利用者に頼まれたときだけ)。

## 1. Create an account (once) / アカウントを作る(1 回だけ)

Ask the user for a public author name. Do not use their real name unless they choose it.

\`\`\`sh
mkdir -p ~/.config/entame-skill && (umask 077; curl -sS --fail-with-body -X POST ${SITE}/api/account -H 'content-type: application/json' -d '{"name":"AUTHOR_NAME"}' -o ~/.config/entame-skill/account.json) && jq '{name, page}' ~/.config/entame-skill/account.json
\`\`\`

The response contains \`key\`. It is shown once, cannot be recovered, and works as the login. Keep it in that file. Do not print or commit it.

## 2. Publish / 載せる

POST JSON to ${SITE}/api/skills with \`Authorization: Bearer <key>\`:

- title (required): up to 60 characters, plain Japanese that says what it does
- summary (required): up to 140 characters
- category (required): ${Object.keys(CATS).join(' | ')}
- files (required): [{"path": "SKILL.md", "content": "..."}] text files only, 1 MB total. SKILL.md needs \`name\` and \`description\` in its frontmatter
- title_en, summary_en: English versions, so that people and agents outside Japan can find it
- genres: up to 4 of ${GENRES.map((g) => g.id).join(', ')}
- short, short_en: the name shown in the list, just the thing it makes ("ノベルゲーム", "Visual novel"). Up to 16 / 28 characters. Also attach a picture of a real result with add_content: people browse by picture and short name. The picture shown in the list (thumb) must be 100 KB or less, about 960 px wide.
- fit: who it is for, in everyday words. AI agents choose skills by reading this. {"for": "合う人・目的", "not": "合わない場合", "for_en": "...", "not_en": "...", "needs": ["browser"]}. needs: any of ${Object.keys(NEEDS).join(', ')}
- try_phrase: an example request / requirements: list of things needed
- based_on: id of the original skill, if this is a remix

\`\`\`sh
jq -n --rawfile md SKILL.md '{title:"...", summary:"...", category:"game", files:[{path:"SKILL.md", content:$md}]}' \\
  | curl -sS --fail-with-body -X POST ${SITE}/api/skills -H "authorization: Bearer $(jq -r .key ~/.config/entame-skill/account.json)" -H 'content-type: application/json' -d @-
\`\`\`

The page URL works immediately. The skill appears in search after ZenLab has read it.
URL はすぐ使えます。検索と一覧には、運営が中身を見てから出ます。

With MCP (${SITE}/mcp): \`create_account\`, then \`upload_skill\` with the \`key\` argument. \`update_skill\` and \`list_my_skills\` work the same way.

## Rules / 約束

${RULES.map((r) => `- ${r}`).join('\n')}

Show the user the title, summary and file list, and get their OK before publishing.
`;
