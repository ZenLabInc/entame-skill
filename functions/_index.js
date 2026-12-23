// スキルの索引(サイト全体・スキル 1 つ)
import { SITE, listSkills, getSkill, sha256hex } from './_lib.js';
import { digestOf } from './_pack.js';
import { GATEWAY_NAME, GATEWAY_DESC, GATEWAY_MD } from './_gateway.js';

const HD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' };
const $schema = 'https://schemas.agentskills.io/discovery/0.2.0/schema.json';
const desc = (s) => `${s.title_en ? s.title_en + '. ' : ''}${s.title}。${s.summary}`.slice(0, 1000);

async function entry(env, s, listed) {
  const full = (id) => getSkill(env, id, { withFiles: true });
  // 索引を読んだ道具は、選ぶ前に全部のファイルを取ることがある。その分は使われた回数に入れない(?from=index)
  return { name: s.name, type: 'archive', description: desc(s), url: `${SITE}/s/${s.id}.tar.gz${listed ? '?from=index' : ''}`, digest: 'sha256:' + await digestOf(env, s, full) };
}
export async function rootIndex(env) {
  const rows = await listSkills(env, { limit: 500 });
  const seen = new Set([GATEWAY_NAME]), skills = [{ name: GATEWAY_NAME, type: 'skill-md', description: GATEWAY_DESC, url: `${SITE}/entame-skill.md`, digest: 'sha256:' + await sha256hex(GATEWAY_MD) }];
  const uniq = rows.filter((s) => !seen.has(s.name) && seen.add(s.name));
  skills.push(...await Promise.all(uniq.map((s) => entry(env, s, true))));
  return new Response(JSON.stringify({ $schema, skills }), { headers: HD });
}
export async function skillIndex(env, s) {
  return new Response(JSON.stringify({ $schema, skills: [await entry(env, s, false)] }), { headers: HD });
}
