// /en/s/<id> … スキルの英語のページ。英語の題名がないスキルは日本語のページへ送る
import { CATS, GENRE, SITE, parseGenres, esc, page, getSkill, listSkills, installCommand, jsonLd, ymd, headOf } from '../../_lib.js';
import { contentsOf } from '../../_contents.js';
import { onRequestGet as ja, one, notFound } from '../../s/[id].js';
import { CAT_LABEL, cardEn } from '../index.js';
export async function onRequestGet(ctx) {
  const { params, env, request } = ctx;
  if ((request.headers.get('accept') || '').includes('text/markdown')) return ja(ctx);   // Markdown は日英まとめて 1 つ
  const s = await getSkill(env, params.id, { withFiles: true });
  if (!s) return notFound();
  if (!s.title_en) return Response.redirect(`${SITE}/s/${s.id}`, 302);
  const cs = await contentsOf(env, s.id).catch(() => []);
  const more = (await listSkills(env, { category: s.category })).filter((r) => r.title_en && r.id !== s.id).slice(0, 3);
  const gs = parseGenres(s.genres).filter((g) => GENRE[g].en);
  const KIND = { game: 'Playable demo', video: 'Video', image: 'Image' };
  const demo = (c, big) => one({ ...c, title: KIND[c.kind] }, big).replace(/<span class="made-kind">.*?<\/span>/, '').replace('</svg>遊ぶ', '</svg>Play').replace('全画面で遊ぶ', 'Play full screen');
  const url = `${SITE}/s/${s.id}`;
  const copy = `Install the skill "${s.title_en}" and use it.
Open ${url}.md and follow it. If you cannot open it, run:
${installCommand(s)}
(For Codex and similar tools, use ~/.agents/skills instead of ~/.claude/skills.)
Read SKILL.md, reply to me in English, and tell me in one line what I can ask for.`;
  const body = `<div class="wrap narrow"><a class="back" href="/en/#${esc(s.category)}">${esc(CAT_LABEL[s.category])}</a>
<section class="dhero">${s.reviewed ? '' : '<span class="badge-bug">Not reviewed yet</span><p class="caution">Ask your agent to read every file before running anything.</p>'}${s.buggy ? '<span class="badge-bug">Known rough edges</span><p class="caution">Check the result by eye.</p>' : ''}
<h1>${esc(s.title_en)}</h1><p class="lead">${esc(s.summary_en)}</p>
<p class="by-line">by <a href="/u/${esc(s.creator_id)}">${esc(s.creator_name)}</a> · free, ${esc(s.license)} license</p>${gs.length ? `<p class="g-tags">${gs.map((g) => `<a class="g-tag" href="/en/genre/${g}">${esc(GENRE[g].en)}</a>`).join('')}</p>` : ''}
<div class="copy-row"><button type="button" class="btn btn-primary btn-xl" data-copy="#t"><span data-label>Copy for your AI agent</span></button></div></section></div>
${cs.length ? `<section class="showcase" id="made"><div class="wrap"><h2>Made with this skill</h2>${demo(cs[0], true)}${cs.length > 1 ? `<div class="made-more">${cs.slice(1).map((c) => demo(c, false)).join('')}</div>` : ''}</div></section>` : ''}
<div class="wrap narrow"><div class="detail"><section class="use" id="install"><h2>How to use it</h2><div class="use-item"><ol class="steps"><li>Copy the text above and paste it into Claude Code, Codex or Cursor</li><li>${s.try_en ? `Then ask: <div class="say"><q>${esc(s.try_en)}</q></div>` : 'Then ask for what you want'}</li></ol></div>
<h2>Or install it yourself</h2><pre style="white-space:pre-wrap;word-break:break-all">${esc(installCommand(s))}</pre></section>
${s.requirements_en.length ? `<section><h2>Requirements</h2><ul class="req">${s.requirements_en.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></section>` : ''}
<section class="more"><pre id="t" hidden>${esc(copy)}</pre><p class="note">The instructions inside are written in Japanese. AI agents read them as they are and answer you in your language. Version ${esc(s.version)}, updated ${ymd(s.updated_at)}. <a href="${url}.md">Read the files</a></p></section></div></div>
${more.length ? `<div class="wrap"><section class="genre-nav"><h2>More like this</h2><div class="grid">${more.map(cardEn).join('')}</div></section></div>` : ''}
${jsonLd({ '@context': 'https://schema.org', '@type': 'SoftwareSourceCode', name: s.title_en, alternateName: [s.name, s.title], description: s.summary_en, license: 'https://opensource.org/license/mit', url: `${SITE}/en/s/${s.id}`, codeRepository: `https://github.com/ZenLabInc/entame-skill`, runtimePlatform: ['Claude Code', 'Codex', 'Cursor'], keywords: `agent skill, SKILL.md, ${CAT_LABEL[s.category]}`, version: String(s.version), dateModified: new Date(s.updated_at).toISOString(), inLanguage: 'en', isAccessibleForFree: true, author: { '@type': s.creator_id === 'ZnLb7q2Xa9' ? 'Organization' : 'Person', name: s.creator_name } })}`;
  return new Response(page({ lang: 'en', title: `${s.title_en} - AI skill`, desc: s.summary_en, path: '/en/s/' + s.id, alt: { ja: '/s/' + s.id, en: '/en/s/' + s.id }, md: `/s/${s.id}.md`, body, acc: CATS[s.category].acc, noindex: !s.reviewed }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', vary: 'accept' } });
}
export const onRequestHead = headOf(onRequestGet);
