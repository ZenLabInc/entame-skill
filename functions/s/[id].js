// スキルのページ /s/<id>(D1 から作る)
import { resultsOf } from '../_results.js';
import { pack } from '../_pack.js';
import { CATS, GENRE, SITE, esc, page, getSkill, installText, copyText, skillMarkdown, ymd, parseGenres, jsonLd, recordUse, headOf } from '../_lib.js';
import { contentsOf, KINDS } from '../_contents.js';

const I_COPY = '<svg class="ic i-copy" viewBox="0 0 24 24" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg><svg class="ic i-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

export async function onRequestGet({ params, env, request, waitUntil }) {
  const [, id, ext] = /^([A-Za-z0-9]{10})(\.md|\.tar\.gz)?$/.exec(params.id) || [];
  const s = id && await getSkill(env, id, { withFiles: true });
  if (!s) return notFound();
  const genres = parseGenres(s.genres);
  if (ext === '.tar.gz') {
    if (request.method === 'GET' && new URL(request.url).searchParams.get('from') !== 'index') waitUntil(recordUse(env, request, s.id, 'dl').catch(() => {}));
    return new Response(pack(s), { headers: { 'content-type': 'application/gzip', 'content-disposition': `attachment; filename="${s.name}.tar.gz"`, 'cache-control': 'public, max-age=60, no-transform' } });
  }
  // AI のエージェントが Accept: text/markdown で開いたら、入れ方をそのまま Markdown で返す
  if (ext === '.md' || (request.headers.get('accept') || '').includes('text/markdown')) {
    if (request.method === 'GET') waitUntil(recordUse(env, request, s.id, 'md').catch(() => {}));
    return new Response(skillMarkdown(s, await contentsOf(env, s.id).catch(() => []), await resultsOf(env, s.id).catch(() => null)), { headers: { 'content-type': 'text/markdown; charset=utf-8', vary: 'accept' } });
  }
  const cs = await contentsOf(env, s.id).catch(() => []);
  const cat = CATS[s.category] || { label: '', acc: '#4f46e5' };
  const bug = (s.reviewed ? '' : '<span class="badge-bug">確認前の投稿</span><p class="caution">運営がまだ中身を見ていません。使う前に、AI に中身を確かめてもらってください。</p>') + (s.buggy ? '<span class="badge-bug">⚠ バグ多め</span>' : '');
  const caution = s.buggy && s.caution ? `<p class="caution">${esc(s.caution)}</p>` : '';
  const say = s.try_phrase
    ? `<li>こうお願いする<div class="say"><q id="say">${esc(s.try_phrase)}</q><button type="button" class="mini" data-copy="#say">${I_COPY}<span data-label>コピー</span></button></div></li>`
    : '<li>やりたいことをお願いする</li>';
  const req = s.requirements.length ? `<section><h2>必要なもの</h2><ul class="req">${s.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></section>` : '';
  const based = s.based_on && !s.based_on_hidden ? `<div><dt>元にしたスキル</dt><dd><a href="/s/${esc(s.based_on)}">${esc(s.based_on_title)}</a></dd></div>` : '';
  const author = s.creator_url ? `<a href="/u/${esc(s.creator_id)}">${esc(s.creator_name)}</a>` : `<a href="/u/${esc(s.creator_id)}">${esc(s.creator_name)}</a>`;
  const body = `<div class="wrap narrow">
<a class="back" href="/category/${esc(s.category)}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>${esc(cat.label)}</a>
<section class="dhero">
${bug}
<h1>${esc(s.title)}</h1><p class="lead">${esc(s.summary)}</p>${caution}
<p class="by-line">作者 ${author}${s.title_en ? ` · <a href="/en/s/${s.id}" hreflang="en" lang="en">English</a>` : ''}</p>${genres.length ? `<p class="g-tags">${genres.map((g) => `<a class="g-tag" href="/genre/${g}">${esc(GENRE[g].label)}</a>`).join('')}</p>` : ''}
<div class="copy-row"><button type="button" class="btn btn-primary btn-xl" data-copy="#t">${I_COPY}<span data-label>コピーする</span></button><span class="copy-msg" data-copy-msg role="status" aria-live="polite"></span></div>
</section>
</div>
${showcase(cs)}
<div class="wrap narrow">
<div class="detail">
<section class="use" id="install"><h2>使い方</h2>
<div class="use-item"><ol class="steps"><li>コピーする</li><li>AI のツールに貼る</li>${say}</ol></div></section>
${req}
<section class="more"><pre id="t" hidden>${esc(copyText(s))}</pre><details><summary>中身を見る</summary><pre>${esc(installText(s))}</pre></details>
<details><summary>詳しい情報</summary><dl>
<div><dt>作者</dt><dd>${author}</dd></div>
<div><dt>分野</dt><dd><a href="/category/${esc(s.category)}">${esc(cat.label)}</a></dd></div>
${based}
<div><dt>ライセンス</dt><dd>${esc(s.license)}(だれでも無料で使い、直し、配れます)</dd></div>
<div><dt>版</dt><dd>${esc(s.version)}</dd></div>
<div><dt>更新した日</dt><dd>${ymd(s.updated_at)}</dd></div>
<div><dt>スキルの名前</dt><dd>${esc(s.name)}</dd></div>
<div><dt>ファイル</dt><dd>${s.files.length} 個</dd></div>
<div><dt>説明</dt><dd>${esc(s.description)}</dd></div>
</dl></details>
<p class="note">スキルの中身は、貼る前に読んで確かめてください。動きは AI のツールとお使いの環境によって変わることがあります。</p></section>
</div></div>
${jsonLd({ '@context': 'https://schema.org', '@type': 'SoftwareSourceCode', name: s.title, ...(s.title_en ? { alternateName: s.title_en } : {}), description: s.summary, license: 'https://opensource.org/license/mit', url: `${SITE}/s/${s.id}`, codeRepository: `${SITE}/s/${s.id}`, programmingLanguage: 'Markdown', runtimePlatform: ['Claude Code', 'Codex', 'Cursor'], keywords: ['AI スキル', 'Agent Skills', 'SKILL.md', cat.label, ...genres.map((g) => GENRE[g].label)].join(', '), version: String(s.version), dateModified: new Date(s.updated_at).toISOString(), datePublished: new Date(s.created_at).toISOString(), inLanguage: 'ja', isAccessibleForFree: true, author: { '@type': s.creator_id === 'ZnLb7q2Xa9' ? 'Organization' : 'Person', name: s.creator_name, url: `${SITE}/u/${s.creator_id}` }, publisher: { '@type': 'Organization', name: 'エンタメスキル', url: SITE } })}
${jsonLd({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['エンタメスキル', '/'], [cat.label, '/category/' + s.category], [s.title, '/s/' + s.id]].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p })) })}`;
  return new Response(page({ title: `${s.title}${s.buggy ? '(バグ多め)' : ''} - AI スキル(${cat.label})`, desc: `${s.summary} Claude Code・Codex・Cursor などの AI に貼るだけで使える無料のスキル。`, path: '/s/' + s.id, md: `/s/${s.id}.md`, alt: s.title_en ? { ja: '/s/' + s.id, en: '/en/s/' + s.id } : null, body, acc: cat.acc, noindex: !s.reviewed }), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', vary: 'accept' },
  });
}

export function notFound() {
  const body = `<div class="wrap narrow"><section class="dhero"><h1>見つかりませんでした</h1><p class="lead">スキルが消されたか、URL が違うようです。</p><p style="margin-top:24px"><a class="btn btn-primary" href="/#find">スキルを探す</a></p></section></div>`;
  return new Response(page({ title: '見つかりませんでした', desc: '', path: '/', body, noindex: true }), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

// 「このスキルで作ったもの」:1 つ目を大きく、2 つ目からは下に並べる。ゲームは「遊ぶ」を押してから読み込む(重いので)
const I_PLAY = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor" stroke="none"/></svg>';
export function one(c, big) {
  const head = `<div class="made-hd"><span class="made-kind">${esc(KINDS[c.kind].label)}</span><h3>${esc(c.title)}</h3></div>`;
  if (c.kind === 'game') {
    const poster = c.thumb_path ? `<img src="${esc(c.thumb_path)}" alt="" loading="lazy">` : '';
    return `<figure class="made made-game${big ? ' is-big' : ''}">${head}<div class="made-stage" data-game="${esc(c.path)}">${poster}<button type="button" class="btn btn-primary btn-xl made-play">${I_PLAY}遊ぶ</button></div>
<p class="made-sub"><a href="${esc(c.path)}" target="_blank" rel="noopener">全画面で遊ぶ</a></p></figure>`;
  }
  if (c.kind === 'video') {
    return `<figure class="made made-video${big ? ' is-big' : ''}">${head}<div class="made-stage"><video src="${esc(c.path)}#t=0.1" ${c.thumb_path ? `poster="${esc(c.thumb_path)}"` : ''} controls playsinline preload="metadata"></video></div></figure>`;
  }
  return `<figure class="made made-image${big ? ' is-big' : ''}">${head}<div class="made-stage"><a href="${esc(c.path)}" target="_blank" rel="noopener"><img src="${esc(c.path)}" alt="${esc(c.title)}" loading="lazy"></a></div></figure>`;
}
function showcase(cs) {
  if (!cs.length) return '';
  return `<section class="showcase" id="made"><div class="wrap"><h2>このスキルで作ったもの</h2>
${one(cs[0], true)}${cs.length > 1 ? `<div class="made-more">${cs.slice(1).map((c) => one(c, false)).join('')}</div>` : ''}
</div></section>`;
}

export const onRequestHead = headOf(onRequestGet);
