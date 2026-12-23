// サイトのスキル(ZenLab が載せて公開中のもの)を skills/ に書き出す。GitHub からも見つけて入れられるようにするための写しで、正本はサイトの D1。
// 使い方:node tools/export_skills.mjs   スキルを載せた・直したあとと、定期の更新(entame-skill-update)で動かして push する
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, renameSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GATEWAY_MD } from '../functions/_gateway.js';

const SITE = 'https://entame-skill.jp', ZENLAB = 'ZnLb7q2Xa9';
const get = async (p) => { const r = await fetch(SITE + p, { headers: { 'user-agent': 'entame-check' } }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r; };
const rows = (await (await get('/api/skills')).json()).skills.filter((s) => s.creator_id === ZENLAB);
if (rows.length < 10) throw new Error('スキルが少なすぎます。サイトの不調かもしれないので、写しを変えません');

const root = new URL('..', import.meta.url).pathname, tmp = mkdtempSync(join(root, '.export-')), out = join(tmp, 'skills');
mkdirSync(join(out, 'entame-skill'), { recursive: true });
writeFileSync(join(out, 'entame-skill', 'SKILL.md'), GATEWAY_MD);
for (const s of rows) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(s.name) || s.name === 'entame-skill') throw new Error('名前が正しくありません: ' + s.name);
  const dir = join(out, s.name), tgz = join(tmp, 'a.tar.gz');
  mkdirSync(dir);
  writeFileSync(tgz, Buffer.from(await (await get(`/s/${s.id}.tar.gz`)).arrayBuffer()));
  execFileSync('tar', ['xzf', tgz, '-C', dir]);
}
writeFileSync(join(out, 'README.md'), `# Free AI skills for games, anime, manga, music and video

${rows.length} MIT-licensed [Agent Skills](https://agentskills.io) for Claude Code, Codex, Cursor and other AI coding agents. Demos and the latest versions are on [entame-skill.jp](${SITE}).
ゲーム・アニメ・漫画・音楽・映像を AI で作るための無料のスキルです。遊べる見本と最新版は [entame-skill.jp](${SITE}) にあります。

Install the small entry skill and your agent will look for the right one by itself:

\`\`\`sh
npx skills add ZenLabInc/entame-skill --skill entame-skill
\`\`\`

Install one skill:

\`\`\`sh
npx skills add ZenLabInc/entame-skill --skill lyric-motion
\`\`\`

| Skill | What it makes |
|---|---|
${rows.map((s) => `| [${s.name}](${s.name}/SKILL.md) ([demo](${SITE}/s/${s.id})) | ${s.title_en || s.title}<br>${s.title} |`.replace(/\n/g, ' ')).join('\n')}

This folder is generated from the site. Do not edit it by hand.
`);
rmSync(join(root, 'skills'), { recursive: true, force: true });
renameSync(out, join(root, 'skills'));
rmSync(tmp, { recursive: true });
console.log(`${readdirSync(join(root, 'skills')).length - 1} skills`);
