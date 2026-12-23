// 台本(JSON)の検査と、時間割づくり
import { fs, path, readJson, stop } from './util.mjs'
import { badKana, morae } from './voice.mjs'
import { FIG, FACES, SCENES, COLORS, MARKS } from '../../player/spec.js'
import { ICONS } from '../../player/icons.js'
import { BUILTIN } from '../../player/chibi.js'

export const plain = s => s.replace(/[{}]/g, '').replace(/\n/g, '')
const near = (w, list) => { const d = (a, b) => { const m = [...Array(a.length + 1).keys()].map(i => [i]); for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return m[a.length][b.length] }; const s = [...list].sort((a, b) => d(w, a) - d(w, b))[0]; return s ? `「${s}」のことですか?` : '' }

export function loadCast(doc, base, E) {
  const cast = {}, files = []
  const file = f => { let i = files.indexOf(f); if (i < 0) i = files.push(f) - 1; return `/f/${i}` }
  for (const [id, ref] of Object.entries(doc.cast || {})) {
    const over = typeof ref === 'object' ? ref : {}, src = typeof ref === 'string' ? ref : ref.chara
    if (!src) { E(`cast.${id}`, '"builtin:kurumi" のような同梱のキャラか、キャラの JSON の場所を書きます'); continue }
    if (src.startsWith('builtin:')) {
      const k = src.slice(8), b = BUILTIN[k]; if (!b) { E(`cast.${id}`, `同梱のキャラは ${Object.keys(BUILTIN).join('・')} です`); continue }
      cast[id] = { id, kind: 'builtin', key: k, name: over.name || b.name, color: over.color || b.color, flip: !!over.flip, faces: FACES, voice: structuredClone(over.voice ? { ...b.voice, ...over.voice } : b.voice) }
    } else {
      const f = path.resolve(base, src); if (!fs.existsSync(f)) { E(`cast.${id}`, `キャラの JSON が見つかりません: ${f}`); continue }
      const c = readJson(f), d = path.dirname(f), poses = {}
      if (!c.name || !/^#[0-9a-f]{6}$/i.test(c.color || '')) E(`cast.${id}`, `${src} に name と color("#e0559a" の形)が要ります`)
      if (!c.poses?.normal) E(`cast.${id}`, `${src} の poses に normal が要ります`)
      for (const [n, p] of Object.entries(c.poses || {})) {
        const im = k => { const g = path.resolve(d, p[k]); if (!fs.existsSync(g)) E(`cast.${id}`, `${n} の画像が見つかりません: ${g}`); return file(g) }
        if (!p.img) { E(`cast.${id}`, `poses.${n} に img がありません`); continue }
        const bad = (a, k) => !Array.isArray(a) || a.length < k || a.some(v => typeof v !== 'number' || v < 0 || v > 1)
        if (!p.mouth_open && (!p.mouth || bad(p.mouth, 3))) E(`cast.${id}`, `poses.${n}.mouth は [中心x, 中心y, 幅, 高さ](どれも 0〜1)です`)
        if (p.eyes && p.eyes.some(e => bad(e, 4))) E(`cast.${id}`, `poses.${n}.eyes は [[中心x, 中心y, 幅, 高さ], …](どれも 0〜1)です`)
        poses[n] = { ...p, img: im('img') }; for (const k of ['mouth_open', 'mouth_half', 'mouth_closed', 'eyes_closed']) if (p[k]) poses[n][k] = im(k)
      }
      const voice = structuredClone({ ...c.voice, ...over.voice }); if (voice.irodori?.ref) voice.irodori.ref = path.resolve(over.voice?.irodori?.ref ? base : d, voice.irodori.ref)
      cast[id] = { id, kind: 'png', name: over.name || c.name, color: over.color || c.color, flip: !!(over.flip ?? c.flip), hide: over.hide ?? c.hide, style: c.style || {}, poses, faces: Object.keys(poses), voice }
    }
  }
  return { cast, files, file }
}

export function check(docPath, opt) { try { return check0(docPath, opt) } catch (e) { if (e instanceof TypeError && !process.env.DEBUG) stop(`台本の形が読めません(${e.message})。SKILL.md の「daihon.json の形」と見比べてください`); throw e } }
function check0(docPath, opt = {}) {
  const doc = readJson(docPath), base = path.dirname(path.resolve(docPath)), errs = [], warns = []
  const E = (w, m) => errs.push(`${w}: ${m}`), W = (w, m) => warns.push(`${w}: ${m}`)
  if (!doc.title) E('title', '題名がありません')
  else if (plain(doc.title).length > 30) E('title', `題名は 30 字までにします(いま ${plain(doc.title).length} 字)`)
  const engine = opt.engine || doc.engine || 'irodori'; if (!['irodori', 'voicevox', 'none'].includes(engine)) E('engine', '"irodori" か "voicevox" です')
  const scene = doc.theme?.scene || 'study', color = doc.theme?.color || 'violet'
  if (!SCENES.includes(scene)) E('theme.scene', `使えるのは ${SCENES.join('・')} です`)
  if (!COLORS[color]) E('theme.color', `使えるのは ${Object.keys(COLORS).join('・')} です`)
  const { cast, files, file } = loadCast(doc, base, E)
  if (Object.keys(doc.cast || {}).length !== 2) E('cast', 'キャラはちょうど 2 人です')
  const bgmFile = doc.bgm && !['pop', 'calm', 'tech', 'off'].includes(doc.bgm) ? path.resolve(base, doc.bgm) : null
  if (bgmFile && !fs.existsSync(bgmFile)) E('bgm', `"pop"・"calm"・"tech"・"off" か、曲のファイルの場所です(見つからない: ${bgmFile})`)
  const figs = {}
  for (const [k, f0] of Object.entries(doc.figures || {})) {
    const f = { ...f0 }, w = `figures.${k}`
    if (!FIG[f.type]) { E(w, `type「${f.type}」はありません。使えるのは ${Object.keys(FIG).join('・')}。${near(String(f.type), Object.keys(FIG))}`); continue }
    let m; try { m = FIG[f.type].check(f) } catch { m = [`「${f.type}」の書き方になっていません(null や、並びでない物が入っています)`] } m.forEach(x => E(w, x))
    JSON.stringify(f, (kk, v) => { if (kk === 'icon' && v && !ICONS[v]) E(w, `icon「${v}」はありません。${near(String(v), Object.keys(ICONS))} 一覧は player/icons.js`); return v })
    if (f.src && !m.length) {
      const g = path.resolve(base, f.src); if (!fs.existsSync(g)) { E(w, `ファイルが見つかりません: ${g}`); continue }
      if (f.type === 'svg') {
        f.svg = fs.readFileSync(g, 'utf8').replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<script[\s\S]*?<\/script>/gi, '')
        if (!/viewBox=/.test(f.svg)) E(w, `${f.src} の <svg> に viewBox が要ります`)
        f.svg = f.svg.replace(/(xlink:)?href=(["'])(?!#|data:)([^"']+)\2/g, (m, _, q, u) => { const h = path.resolve(path.dirname(g), u); if (/^https?:/.test(u) || !fs.existsSync(h)) { E(w, `${f.src} の中の画像が見つかりません(SVG のファイルからの場所で書く): ${u}`); return m } return `href=${q}${file(h)}${q}` })
        const n0 = Object.keys(figs).length
        f.svg = f.svg.replace(/(\sid=["'])/g, `$1g${n0}_`).replace(/url\((['"]?)#/g, `url($1#g${n0}_`).replace(/(href=["'])#/g, `$1#g${n0}_`)
        const ids = [...f.svg.matchAll(/data-i=["'](\d+)["']/g)].map(x => +x[1]); f.n = Math.max(1, ...ids); for (let i = 1; i <= f.n; i++) if (f.n > 1 && !ids.includes(i)) E(w, `${f.src} に data-i="${i}" がありません(1 から順に付けます)`)
      } else f.src = file(g)
    }
    if (!m.length) { f.n = FIG[f.type].n(f); figs[k] = f }
  }
  const hero = doc.title_image ? path.resolve(base, doc.title_image) : null; if (hero && !fs.existsSync(hero)) E('title_image', `画像が見つかりません: ${hero}`)
  for (const c of [doc, ...(doc.chapters || [])]) if (c?.icon && !ICONS[c.icon]) E('icon', `「${c.icon}」はありません。${near(String(c.icon), Object.keys(ICONS))}`)
  const lines = [], chapters = [], used = new Set(); let cur = null, shown = {}, zero = 0
  if (!Array.isArray(doc.chapters) || !doc.chapters.length) E('chapters', '章がありません')
  for (const [ci, c] of (doc.chapters || []).entries()) {
    const cw = `${ci + 1} 章`; if (c.opening && ci) E(cw, 'opening(冒頭)は最初の章だけです')
    if (!c.opening && !c.title) E(cw, 'title がありません'); if ((c.title || '').length > 14) E(cw, `章の題は 14 字までにします(いま ${c.title.length} 字:「${c.title}」)`)
    if (!c.lines?.length) E(cw, 'lines がありません'); chapters.push({ icon: c.icon, title: c.title || '', opening: !!c.opening, first: lines.length })
    if (!c.opening) cur = null
    for (const [li, l0] of (c.lines || []).entries()) {
      const l = { ...l0 }, w = `${cw} の台詞 ${li + 1}(全体で ${lines.length + 1} 番)`, text = plain(l.text || '')
      const known = ['who', 'text', 'say', 'speak', 'face', 'listener', 'mark', 'tsukkomi', 'pause', 'fig', 'show', 'show_on', 'tag', 'style', 'seed', 'se', 'q']
      for (const k of Object.keys(l)) if (!known.includes(k)) E(w, `「${k}」という項目はありません。${near(k, known)}`)
      if (!cast[l.who]) E(w, `who「${l.who}」が cast にいません(${Object.keys(doc.cast || {}).join('・')})`)
      if (!text) { E(w, 'text(字幕)がありません'); lines.push({ ...l, ci }); continue }
      if ((l.text.match(/{/g) || []).length !== (l.text.match(/}/g) || []).length || /{[^}]*{|{}/.test(l.text)) E(w, `強調の { } の数が合いません:「${l.text}」`)
      const emo = text.match(/\p{Extended_Pictographic}/u); if (emo) E(w, `字幕に絵文字は使えません: ${emo[0]}`)
      if (text.length > 46) E(w, `字幕が長すぎます(${text.length} 字。46 字まで。30 字くらいがちょうどよい)。2 つの台詞に分けます:「${text}」`)
      else if (text.length > 38) W(w, `字幕が少し長い(${text.length} 字)`)
      if (!l.say) E(w, `say(読みをぜんぶ「かな」で書いたもの)がありません:「${text}」`)
      else {
        const b = badKana(l.say); if (b.length) E(w, `say に、かな以外の字があります: ${b.join(' ')}(数字・英字・漢字も読みのかなにする):「${l.say}」`)
        const kana = text.replace(/[^ぁ-ゖァ-ヶー]/g, '').length, n = morae(l.say).flat().length; if (n < kana * 0.8 || n > text.length * 3.2 + 6) W(w, `say の長さが字幕と合っていないかもしれません(字幕 ${text.length} 字、読み ${n} 拍)`)
      }
      for (const k of ['face', 'listener']) if (l[k] && cast[l.who]) { const c2 = k === 'face' ? cast[l.who] : Object.values(cast).find(x => x.id !== l.who); if (c2 && !c2.faces.includes(l[k])) { if (FACES.includes(l[k])) { W(w, `${c2.name} に表情「${l[k]}」の絵がないので normal を使います`); l[k] = 'normal' } else E(w, `${c2.name} に表情「${l[k]}」はありません。あるのは ${c2.faces.join('・')}`) } }
      if (l.tsukkomi && text.length > 12) (text.length > 20 ? E : W)(w, `ツッコミは 12 字までにします(いま ${text.length} 字)。画面いっぱいの描き文字になります`)
      if (l.mark && !MARKS.includes(l.mark)) E(w, `mark は ${MARKS.join(' ')} のどれかです`)
      if (l.pause !== undefined && !(l.pause >= 0 && l.pause <= 3)) E(w, 'pause(台詞のあとの間)は 0〜3 秒です')
      if (l.fig !== undefined) { cur = l.fig; if (cur !== null && !doc.figures?.[cur]) { E(w, `fig「${cur}」が figures にありません。${near(String(cur), Object.keys(doc.figures || {}))}`); cur = null } }
      const f = figs[cur]
      if (f) {
        used.add(cur); const before = shown[cur] || 0; let s = l.show
        if (s === undefined) s = Math.max(1, before)
        l.show_on = l.show_on?.replace(/[{}]/g, ''); if (s === 0 && ['title', 'number', 'term', 'quote', 'quiz', 'image'].includes(f.type)) E(w, `図「${cur}」(${f.type})は show 0 だと板が白紙になります。1 以上にします`)
        zero = s === 0 ? zero + 1 : 0; if (zero === 2) W(w, `図「${cur}」が見出しだけのまま 2 台詞続いています。show を 1 以上にして中身を出します`)
        if (!Number.isInteger(s) || s < 0 || s > f.n) E(w, `show は 0〜${f.n} の数です(図「${cur}」は ${f.type} なので、出てくる物は ${f.n} 個)`)
        if (s < before) E(w, `show が前より小さくなっています(${before} → ${s})。何番目まで出したかを書きます`)
        if (l.show_on && !text.includes(l.show_on)) E(w, `show_on「${l.show_on}」が字幕の中にありません`)
        shown[cur] = s; l._fig = cur; l._from = before; l._show = s
      } else { l._fig = null; if (l.show !== undefined) E(w, 'show がありますが、出ている図がありません(fig で図を選ぶ)') }
      l.ci = ci; lines.push(l)
    }
  }
  for (const k of Object.keys(doc.figures || {})) { if (!used.has(k)) W(`figures.${k}`, 'どの台詞でも使われていません'); else if (figs[k] && (shown[k] || 0) < figs[k].n) E(`figures.${k}`, `${figs[k].n} 個のうち ${shown[k] || 0} 個までしか出ていません。この図を出している最後の台詞までに、show を ${figs[k].n} にします(${figs[k].type} は ${figs[k].n} まで)`) }
  for (const id of Object.keys(cast)) {
    const my = lines.map((l, i) => [l, i]).filter(([l]) => l.who === id); let n = 0
    for (let k = 1; k < my.length; k++) { n = (my[k][0].face || 'normal') === (my[k - 1][0].face || 'normal') ? n + 1 : 0; if (n === 2) W(`全体で ${my[k][1] + 1} 番の台詞`, `${cast[id].name} の表情「${my[k][0].face || 'normal'}」が 3 回続いています。ほかの表情に変えます(使えるのは ${cast[id].faces.join('・')})`) }
  }
  const lis = lines.filter(l => l.listener).length; if (lines.length >= 12 && lis < lines.length * 0.3) W('listener', `聞き手の反応が ${lis}/${lines.length} 台詞だけです。驚く・困る・喜ぶなど、3 回に 1 回は付けます`)
  let run = 0; for (const [i, l] of lines.entries()) { run = i && l.who === lines[i - 1].who ? run + 1 : 1; if (run === 4) W(`全体で ${i + 1} 番の台詞`, '同じ人が 4 回続けて話しています。掛け合いにします') }
  const noFig = lines.filter(l => !l._fig).length; if (noFig > lines.length * 0.25) W('図', `図が出ていない台詞が ${noFig}/${lines.length} あります`)
  const src = doc.sources || []; if (!src.length) W('sources', '参考にした資料が書かれていません(事実を話す動画なら書く)')
  if (src.length > 5) E('sources', '画面に出す参考は 5 つまでです')
  return { doc, base, errs, warns, engine, cast, files, figs, lines, chapters, bgmFile, scene, color, hero: hero && file(hero) }
}

const GAP = 0.2
export function timeline(S, voices) {
  const L = [], scenes = [], cards = [], sfx = []; let t = 0.3
  const add = (a, b, fig, rev) => { const p = scenes.at(-1); if (p && p.fig === fig && Math.abs(p.b - a) < 1e-6) { p.b = b } else scenes.push({ fig, a, b }) }
  const seen = {}
  const titleCard = () => { cards.push({ kind: 'title', a: t - 0.05, b: t + 2.7 }); sfx.push({ t: t + 0.1, k: 'title' }); t += 2.85 }
  if (!S.chapters[0]?.opening) titleCard()
  S.chapters.forEach((c, ci) => {
    c.a = t
    if (!c.opening) { const no = S.chapters.slice(0, ci + 1).filter(x => !x.opening).length; c.no = no; add(t, t + 1.5, `@ch${ci}`); sfx.push({ t: t + 0.05, k: 'chapter' }); t += 1.5 }
    const idx = S.lines.map((l, i) => i).filter(i => S.lines[i].ci === ci)
    for (const i of idx) {
      const l = S.lines[i], v = voices ? voices[i] : { dur: S.engine === 'voicevox' ? 0.5 + morae(l.say || 'あ').flat().length * 0.108 : 0.3 + morae(l.say || 'あ').flat().length * 0.131, morae: [] }, a = t, b = t + v.dur
      const nx = S.lines[i + 1], gap = l.pause ?? (nx?.tsukkomi ? 0.08 : /[??]\s*}?$/.test(l.text) ? 0.32 : GAP), e = b + gap
      add(a, e, l._fig || `@ch${ci}`)
      const fs0 = scenes.at(-1); if (l._fig && Math.abs(fs0.a - a) < 1e-6 && !seen[l._fig]) sfx.push({ t: a, k: 'swish' })
      if (l._fig) {
        seen[l._fig] ??= []; const n = l._show - l._from, txt = plain(l.text); let r = a + 0.06
        if (l.show_on) r = Math.max(r, a + v.dur * txt.indexOf(l.show_on) / txt.length - 0.05)
        const step = n > 1 ? Math.min(0.45, Math.max(0.12, (b - r - 0.2) / n)) : 0
        const q = S.figs[l._fig]; for (let k = 0; k < n; k++) { const no = l._from + k + 1, tt = no === 1 ? a + 0.06 : r + k * step; seen[l._fig].push(tt); sfx.push({ t: tt, k: q.type === 'quiz' ? (no === 2 ? 'correct' : 'question') : 'pop' }) }
      }
      if (l.tsukkomi) sfx.push({ t: Math.max(0, a - 0.02), k: 'hit' }); else if (l.se) sfx.push({ t: a, k: l.se }); else if (l.mark === '!' || l.mark === '!?') sfx.push({ t: a, k: 'surprise' })
      L.push({ i, who: l.who, text: l.text, face: l.face || 'normal', listener: l.listener || null, mark: l.mark || null, tk: !!l.tsukkomi, a, b, e, m: v.m || [], g: v.g || '', ci })
      t = e
    }
    c.b = t; t += 0.12; if (scenes.length) scenes.at(-1).b = t
    if (c.opening) titleCard()
  })
  if (scenes[0]) { const s = scenes[0]; s.a = 0; if (seen[s.fig]?.length) seen[s.fig][0] = -1 }
  const credits = [...new Set(Object.values(S.cast).map(c => S.engine === 'voicevox' ? `VOICEVOX:${c.voice.voicevox.speaker}` : S.engine === 'irodori' ? '声:Irodori-TTS(AI 音声)' : ''))].filter(Boolean)
  if (S.doc.credits) credits.push(...[].concat(S.doc.credits))
  cards.push({ kind: 'end', a: t, b: t + 4.6 }); sfx.push({ t: t + 0.1, k: 'title' }); t += 4.6
  const dur = Math.ceil(t * 30) / 30
  return { dur, title: S.doc.title, subtitle: S.doc.subtitle || '', hero: S.hero || null, icon: S.doc.icon || 'bulb', scene: S.scene, color: S.color, left: S.doc.left && S.cast[S.doc.left] ? S.doc.left : Object.keys(S.cast)[0], cast: S.cast, figs: S.figs, chapters: S.chapters, lines: L, scenes, cards, reveal: seen, sources: S.doc.sources || [], credits, sfx, end: S.doc.ending || 'ご視聴ありがとうございました!' }
}
