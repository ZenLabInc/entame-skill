// 設計図を作る:時刻(timing.json)から、カットごとの配置・色・出方・切り替わりを決める
import { path, SKILL, readJson, stop } from './util.mjs'
export const WORLDS = readJson(path.join(SKILL, 'player', 'worlds.json'))
export const LAYOUTS = ['slam', 'split', 'stack', 'tate', 'yohaku', 'hanpuku', 'naname', 'chirashi', 'wa', 'kanji', 'nami', 'imi', 'ma', 'title']
export const ANIMS = ['pop', 'slam', 'rise', 'drop', 'slide', 'spin', 'burst'], TRANS = ['cut', 'wipe', 'iris', 'bars', 'push', 'fade'], FIGS = ['zoom', 'hanpuku', 'wa', 'rings', 'bars', 'burst', 'umi', 'hush']
// 言葉の意味 → 主役の字の動き(先に合ったものを使う)
export const ACTS = ['tobu', 'ochi', 'mawaru', 'kasane', 'tomare', 'hashi', 'yure', 'doki', 'dekai']
const MEAN = [[/はじけ|弾け|こわれ|壊れ|壊し|割れ|砕|破/, 'ware'], [/飛び込|とびこ|落|おち|降|散|沈/, 'ochi'], [/飛|とんで|とべ|跳|昇|のぼ|羽ば/, 'tobu'], [/まわ[るれっり]|回[るれっり]|くるり|くるくる|めぐ/, 'mawaru'], [/重な|かさな/, 'kasane'], [/止ま(?!ら)|止め|とまれ/, 'tomare'],
  [/走|はしれ|はしる|駆け|かけ足/, 'hashi'], [/揺|ゆれ|震|ふるえ|振った|振る|手を振/, 'yure'], [/ドキドキ|どきどき|鼓動|高鳴/, 'doki'], [/世界|セカイ|せかい|大き|おおき|でっか|宇宙|花火/, 'dekai']]
const mean = s => MEAN.find(([r]) => r.test(s))?.[1], INTO = { ochi: 'drop', tobu: 'rise', hashi: 'slide', ware: 'burst' }
const HUSH = /静か|しずか|ひとり|一人|独り|小さ|ちいさ|そっと|涙|なみだ|眠|ねむ|消え|さよなら/, COUNT = /^(いち|に|の|さん|さんで|よん|し|せーの|せーので|[0-9]+)$/
const HAN = /[一-鿿]/, LIGHT = /^(代|事|時|方|様|為|中|上|下|前|後|今|何|誰|私|僕|君|来|行|見|言|思|出|入|居|有|無|少|一|二|三|手)(?![一-鿿])/ // 意味の軽い漢字は、いちばん大きくしない
const BOARD = ['naname', 'stack', 'wa', 'hanpuku', 'split'] // 帯や円があり、寄せられない配置
const clean = s => s.replace(/[、。,.;:]+$/g, '').replace(/^[「『"“]|[」』"”]$/g, ''), key = s => clean(s).toLowerCase(), len = s => [...s].length, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r3 = v => +v.toFixed(3)

const NIGHT = /夜|月|雨|電車|地下鉄|ひとり|一人|独り|信号|ネオン/, FIERCE = /叫|走れ|蹴|錆|壊|燃|戦|血|牙|吠|ノイズ/
// 頼みの言葉(激しい・やさしい・夜 など)→ 世界観
const MOOD = [[/激し|ロック|荒|かっこい|rock/i, 'rock'], [/夜|lo-?fi|チル|ゆるい|まった|night/i, 'yoru'], [/やさし|優し|あたた|温か|ほっこり|弾き語り/, 'hidamari'], [/静か|切な|悲し|冬|バラード/, 'yuki'], [/かわい|アイドル|キュート/, 'idol'], [/元気|明る|爽|夏|ポップ|pop/i, 'pop'], [/昭和|懐かし|レトロ|歌謡|シティ|retro/i, 'retro']]
export function pickWorld(T, mood) {
  const f = T.feel || { bright: 1000, air: .1, noise: .03, busy: 4 }, txt = T.lines.map(l => l.text).join(' '), soft = f.bright < 850
  if (mood) { const m = MOOD.find(([r]) => r.test(mood))?.[1] || (WORLDS[mood] ? mood : stop(`「${mood}」に合う世界観が分かりません。激しい / 夜 / やさしい / 静か / かわいい / 元気 / 懐かしい か、--world で名前を選んでください`)); return m === 'yoru' ? (soft || T.bpm < 112 ? 'yofuke' : 'night') : m }
  if (soft) return f.busy < 3.3 ? 'yuki' : NIGHT.test(txt) || f.air > .06 ? 'yofuke' : 'hidamari' // 音がやわらかい曲
  if (T.lines.filter(l => FIERCE.test(l.text)).length >= 2 && f.noise > .03) return 'rock'; return T.bpm >= 155 ? 'pop' : T.bpm >= 128 ? 'idol' : T.bpm >= 108 ? 'pop' : 'retro'
}

// 長い行は、間があいた所で分ける:次の語まで 2 秒より長いか、1 画面が 5.2 秒より長いとき
function chunk(ws) {
  let c = ws.findIndex((w, i) => i && w.t - ws[i - 1].t > 2)
  if (c < 0 && ws.length > 1 && ws.at(-1).e - ws[0].t > 5.2) { const mid = (ws[0].t + ws.at(-1).e) / 2; c = ws.slice(1).map((w, i) => [w.t - ws[i].t - Math.abs(w.t - mid) * .5 + (w.gap ? 1 : 0), i + 1]).sort((a, b) => b[0] - a[0])[0][1] }
  return c > 0 ? [...chunk(ws.slice(0, c)), ...chunk(ws.slice(c))] : [ws]
}

export function plan(T, o = {}) {
  const world = o.world || pickWorld(T, o.mood); if (!WORLDS[world]) stop(`世界観「${world}」はありません。使えるもの: ${Object.keys(WORLDS).join(' / ')}`)
  const W = WORLDS[world], calm = !!W.calm, beats = T.beats, bpm = T.bpm, beat = 60 / bpm, near = t => beats.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a, 0), lv = (a, b) => { const s = T.level.slice(Math.floor(a * 10), Math.ceil(b * 10) + 1); return s.reduce((x, y) => x + y, 0) / Math.max(1, s.length) }
  const src = T.lines.filter(l => !l.skip).map(l => ({ ...l, words: l.words.map(w => ({ ...w, text: clean(w.text) })).filter(w => w.text) })).filter(l => l.words.length), key2 = l => l.words.map(w => key(w.text)).join('')
  if (!src.length) stop('歌詞の時刻がありません')
  const kind = l => /chorus|hook|drop|サビ/i.test(l.section) && !/pre/i.test(l.section) ? 'chorus' : /pre|b\s*メロ|build/i.test(l.section) ? 'pre' : /bridge|c\s*メロ|落ち/i.test(l.section) ? 'bridge' : /outro/i.test(l.section) ? 'outro' : l.section ? 'verse' : ''
  // 札がない歌詞:繰り返される段・いちばん音の大きい段をサビとみなす
  const tagged = src.some(l => kind(l)), blocks = [...new Set(src.map(l => l.block))], dup = new Map(); src.forEach(l => dup.set(key2(l), (dup.get(key2(l)) || 0) + 1))
  const bl = Object.fromEntries(blocks.map(b => { const L = src.filter(l => l.block === b); return [b, lv(L[0].words[0].t, L.at(-1).words.at(-1).e) + (L.some(l => dup.get(key2(l)) > 1) ? .5 : 0)] })), top = Math.max(...Object.values(bl))
  for (const l of src) l.kind = tagged ? kind(l) || 'verse' : bl[l.block] >= top - .06 && blocks.length > 1 ? 'chorus' : 'verse'
  const lines = src.flatMap(l => chunk(l.words).map((words, part) => ({ ...l, words, part })))
  const base = { chorus: .92, pre: .6, bridge: .45, verse: .5, outro: .58 }, avg = lv(0, T.dur), cuts = [], SIDE = ['tl', 'br', 'lv', 'tr'], TR = ['wipe', 'cut', 'bars', 'push', 'iris', 'cut'], POOL_M = ['chirashi', 'naname', 'stack', 'nami', 'imi'], POOL_C = ['stack', 'imi', 'naname', 'chirashi', 'hanpuku']; let ns = 0, nq = 0, nm = 0, nc = 0, pal = 0, block = null, li = 0
  const words = (ws, l = {}) => ws.map((w, i) => ({ text: w.text, t: w.t, e: w.e, ...(w.gap && i ? { gap: true } : {}), ...(w.guess || l.guess ? { guess: true } : {}) }))
  const hookKeys = new Set(src.flatMap(l => l.kind === 'chorus' ? l.words.map(w => key(w.text)) : []).filter((k, i, a) => a.indexOf(k) !== i))
  // 主役にする語:題名・くり返す語、行の最後の動詞や名詞。助詞つきの弱い語は脇に
  const weigh = (w, i, n) => { const h = HAN.test(w.text), big = h || /[ァ-ヺ]/.test(w.text), t = w.text, last = i === n - 1 && !/[をがはの]$/.test(t); return (hookKeys.has(key(t)) ? 3 : 0) + (o.title && len(t) > 1 && o.title.includes(t) ? 3 : 0) + Math.min(5, len(t)) * .4 + (big ? 1.5 : 0) + (last ? big ? 2 : len(t) > 3 ? 1.5 : .5 : 0) - (LIGHT.test(t) ? 4 : 0) - (i < n - 1 && /(の|い|な|と|に)$/.test(t) ? 3 : 0) + (h && /[がを]$/.test(t) ? 1 : 0) }, main = ws => ws.map((w, i) => [weigh(w, i, ws.length), i]).sort((a, b) => b[0] - a[0])[0][1]
  const bigs = ws => ws.map((w, i) => HAN.test(w.text) && !LIGHT.test(w.text) ? i : -1).filter(i => i >= 0), kan = ws => { const k = bigs(ws).length; return k > 0 && k < 3 && ws.length <= k + 1 && bigs(ws).at(-1) === ws.length - 1 && ws.filter(w => HAN.test(w.text)).length === k }
  const add = (ws, layout, energy, l, x = {}) => {
    const heavy = layout.endsWith('!'), q = energy < .4; layout = layout.replace('!', '');     if (layout === 'kanji' && !kan(ws)) layout = calm || !q ? 'imi' : 'yohaku'
    if (layout === 'imi' && !x.act && ws.length > 1 && weigh(ws[main(ws)], main(ws), ws.length) < 1.6) layout = 'chirashi'   // 主役にできる語がない行
    const c = { id: `c${cuts.length + 1}`, ...(layout === 'imi' ? { hero: main(ws), side: SIDE[ns++ % 4] } : {}), section: l.section || l.kind, line: l.words.map(w => w.text).join(' '), layout, ...(heavy ? { heavy: true } : {}), energy: +energy.toFixed(2), pal: pal++ % (q ? W.quiet.length : W.pals.length - (W.climax && l.kind !== 'chorus' ? 1 : 0)), anim: INTO[mean(ws.map(w => w.text).join(''))] || ['pop', 'slam', 'rise', 'slide', 'drop'][cuts.length % 5], trans: q || calm ? 'fade' : TR[cuts.length % TR.length], words: words(ws, l), ...x }
    if (c.act === 'ochi' && c.hero === ws.length - 1) c.side = 'br'; if (q || calm) { c.td = .5; c.soft = true; c.anim = 'soft' } cuts.push(c); return c
  }
  // 意味のある語を主役にしたカット。長い行は主役のところで 2 つに分ける
  const act = (ws, e, l) => {
    const h = ws.findIndex(w => mean(w.text)); if (h < 0) return false; const a = mean(ws[h].text), after = ws.slice(h + 1)
    if (a === 'ware') { if (h) add(ws.slice(0, h), 'imi', e, l); add([ws[h]], 'split', 1, l, { trans: 'cut', anim: 'slam' }); if (after.length) act(after, e, l) || add(after, 'stack', e, l, { trans: 'cut' }); return true }
    const cut = after.length && after[0].t - ws[h].t < .35 ? ws.length : after.length > 1 && ws.length > 3 || after.some(w => mean(w.text)) && after[0].t - ws[h].t > .5 ? h + 1 : ws.length; add(ws.slice(0, cut), 'imi', e, l, { act: a, hero: h }); if (cut < ws.length) act(ws.slice(cut), e, l) || add(ws.slice(cut), after.length > 3 ? 'stack' : 'chirashi', e, l); return true
  }
  for (const l of lines) {
    const ws = l.words, a = ws[0].t, z = ws.at(-1).e, n = ws.length; if (l.block !== block) { block = l.block; li = 0 } else li++
    let e = base[l.kind] + clamp((lv(a, z) - avg) * .8, -.2, .12); if (calm) e = l.kind === 'chorus' ? .6 : .25; e = clamp(e, .2, 1); if (['verse', 'bridge', 'outro'].includes(l.kind) && (lv(a, z) < avg * .82 || HUSH.test(l.text))) e = Math.min(e, .32)
    const same = n > 1 && key(ws[0].text) === key(ws[1].text), cnt = ws.findIndex(w => !COUNT.test(key(w.text))), long = ws.map((w, i) => (ws[i + 1]?.t ?? w.e) - w.t), chars = ws.reduce((s, w) => s + len(w.text), 0), sm = ws.findIndex((w, i) => mean(w.text) === 'yure' || !i && mean(w.text) === 'ochi')
    if (!calm && !cuts.length) e = Math.max(e, .5) // 元気な曲の歌い出しは、はっきり大きく
    if (e < .4) { const k = (calm ? ['yohaku', 'tate', 'kanji', 'tate'] : ['tate', 'yohaku'])[nq++ % (calm ? 4 : 2)]; add(ws, k, e, l, calm && sm >= 0 && k !== 'kanji' ? { act: mean(ws[sm].text), hero: sm } : {}); continue }
    if (calm) { // 静かな曲でも、サビの頭は画面いっぱい。ほかの行も主役を半分以上に
      if (li === 0 && (n === 1 || same || long.every(d => d > .8))) add(ws, 'slam', .7, l, { td: .35 }); else add(ws, li === 0 ? 'imi' : ['kanji', 'imi', 'chirashi'][nm++ % 3], e, l); continue
    }
    const k0 = cnt < 0 ? n : cnt, head = k0 >= 2 || (k0 === 1 && /せーの/.test(ws[0].text)) ? k0 : 0
    if (head && long.slice(0, head).every(d => d > .3)) { add(ws.slice(0, head), 'slam', Math.max(e, .7), l, { anim: 'slam', trans: 'cut' }); if (head < n) act(ws.slice(head), e, l) || add(ws.slice(head), chars > 9 ? 'chirashi' : 'naname', e, l); continue }
    if (head) { add(ws, 'stack', e, l); continue }
    let r = 0; while (r + 1 < n && key(ws[r + 1].text) === key(ws[0].text)) r++
    if (!same && act(ws, e, l)) continue
    if (l.kind !== 'chorus') { let k = POOL_M[(nm++ + (l.kind === 'pre' ? 1 : 0)) % POOL_M.length]; add(ws, cuts.length ? k : 'chirashi', e, l); continue }
    if (same) {
      const m = mean(ws[0].text), k = r > 0 && r + 1 < n && ws[r + 1].t - ws[r].t < .3 ? r : r + 1, rest = ws.slice(k), rp = ws.slice(0, k)
      if (m === 'ware') { add(ws.slice(0, 2), 'split', 1, l, { trans: 'cut', anim: 'slam', flip: false }); if (n > 2) add(ws.slice(2), 'stack', e, l, { trans: 'cut' }); continue }   // 1 回目で全体を見せ、2 回目で割る
      if (m === 'mawaru') add(rp, 'wa', e, l, { trans: 'iris', flip: false }); else if (m) add(rp, 'imi', e, l, { act: m, hero: -1, trans: 'cut' }); else add(rp, li % 2 ? 'hanpuku' : 'slam', e, l, { trans: 'cut' })
      if (rest.length) act(rest, e, l) || add(rest, 'imi', e, l); continue
    }
    if (n === 1 || long.filter(d => d > .85).length >= Math.max(2, n - 1) && chars <= 14) { add(ws, 'slam', e, l, { trans: li ? 'wipe' : 'cut' }); continue }
    if (long[n - 1] > 1.4 && n > 2 && li % 2) { add(ws.slice(0, -1), 'stack', e, l); add(ws.slice(-1), 'slam', 1, l, { trans: 'cut', anim: 'slam' }); continue }
    let k = POOL_C[nc++ % POOL_C.length]; if (k === 'hanpuku' && (n > 3 || long.some(d => d < .33))) k = 'stack'; add(ws, k, e, l)
  }
  // 間奏と流れる字に使う言葉:サビで大事な語
  const cw = {}; src.forEach(l => ['chorus', 'outro'].includes(l.kind) && l.words.forEach(w => { if (len(w.text) > 1 && !LIGHT.test(w.text) && !/[をがのにはへ]$|じゃ$/.test(w.text)) cw[w.text] = (cw[w.text] || 0) + 1 + len(w.text) * .1 + l.words.indexOf(w) * .02 })); const hooks = Object.entries(cw).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]), hook = o.hook || hooks[0] || o.title || src[0].words[0].text
  const out = [], figs = calm ? ['umi'] : { bubble: ['rings', 'burst', 'bars'], speed: ['bars', 'rings'], star: ['burst', 'rings'], slash: ['bars', 'burst'], ray: ['burst', 'rings'] }[W.motif]; let nf = 0, nh = 0, id = 0, titled = false
  const parts = o.parts?.length > 1 ? { parts: o.parts.reduce((a, x) => a.length && (/^[のはがをにへでともや、。!?!?]+$/.test(x) || /^[一-龠々]$/.test(a.at(-1)) && /^[一-龠々]/.test(x)) ? [...a.slice(0, -1), a.at(-1) + x] : [...a, x], []) } : {}
  const card = (a, b, x = {}) => { titled = true; out.push({ id: x.end ? 'end' : 't1', layout: 'title', title: o.title || src.at(-1).words.at(-1).text, ...(o.title ? parts : {}), ...(o.artist ? { artist: o.artist } : {}), energy: calm ? .3 : .6, pal: 0, trans: calm ? 'fade' : a ? 'iris' : 'cut', ...(calm ? { td: .8 } : {}), words: [], a: r3(a), b: r3(b), ...x }) }
  // 歌のない所の絵。図形は 2 小節まで・続けない・同じ種類は 1 本で 2 回まで。あとは言葉の絵にする
  const used = {}, two = beat * 8, fill = (s, b) => {
    for (let fig = false; b - s > .05;) {
      const r = b - s, least = calm ? 4 : beat * 4, k = [...figs.keys()].map(i => figs[(nf + i) % figs.length]).find(f => (used[f] || 0) < 2); let f = k
      if (fig || !k || r > two && r - two < least) { f = calm ? 'hush' : ['zoom', 'hanpuku', 'wa'][nh % 3]; if (f === 'zoom' && r < beat * 6) f = 'hanpuku'; fig = false } else { fig = true; used[f] = (used[f] || 0) + 1; nf++ }
      let e = near(s + (fig ? two : calm ? 10 : f === 'zoom' ? beat * 12 : two)); if (e <= s + 1 || b - e < least) e = b; id++
      out.push({ id: `m${id}`, layout: 'ma', fig: f, ...(!fig && !calm ? { word: hooks[nh % Math.max(1, hooks.length)] || hook } : {}), energy: calm ? .3 : lv(s, e) > avg * .7 ? .8 : .5, pal: id % (calm ? W.quiet : W.pals).length, trans: calm ? 'fade' : ['iris', 'wipe', 'bars', 'cut'][id % 4], ...(calm ? { td: .8 } : {}), words: [], a: r3(s), b: r3(e) }); if (!fig) nh++; s = e } }
  // 歌のない所:題名をまだ出していなければ、その頭に入れる。曲の終わりは、題名か最後の言葉が残って消える
  const ma = (a, b) => { const last = b >= T.dur - .01; if (o.title && !titled && !last && b - a >= 3.2) { const e = r3(Math.min(a + 3.6, b - a < 5.5 ? b : b - 2)); card(a, e); a = e } if (last && b - a >= 1.6) { const s = b - a > 6.5 ? near(b - 4.2) : a; fill(a, s); card(s, b, { end: true, out: Math.min(1.2, (b - s) * .4) }) } else fill(a, b) }
  // カットの始まり。前の語を歌っている間は残し、次の語のすぐ前で切り替える
  cuts.forEach((c, i) => { const p = cuts[i - 1]?.words.at(-1), t = c.words[0].t, room = p ? t - Math.min(p.e, t) : 9, d = c.trans === 'fade' ? .5 : .85; if (c.trans !== 'cut' && (p && t - p.t < .6 || room < (c.trans === 'fade' ? .4 : 0))) c.trans = 'cut'; c.a = Math.max(0, r3(t - Math.min(c.trans === 'cut' ? .07 : Math.min(.45, (c.td ?? .26) * d), p ? (t - p.t) * .4 : 9))) })
  const first = cuts[0].a; let s = 0; if (o.title && first > 1.6) { s = first > 4.5 ? near(Math.min(first - 1.5, Math.max(3, beat * 8))) : first; card(0, s) } if (first - s >= 1.5) ma(s, first); else if (out.length) out.at(-1).b = first; else cuts[0].a = 0 // 短い前奏には間の絵を入れない
  cuts.forEach((c, i) => {
    const nx = cuts[i + 1]?.a ?? T.dur, w = c.words.at(-1), e = Math.max(w.e, w.t + .5); let end = nx; out.push(c)
    if (nx - e > (calm ? 3.4 : 2.2)) end = r3(Math.min(Math.max(near(e + beat * .9), e + .25, w.t + (calm ? 1.7 : .8)), nx - .6))
    c.b = end; let from = w.t, k = 0 // 語がそろって 2 秒より長く止まるときは、最後の語を別の見せ方でもう一度出す(re)
    while (end - from > (BOARD.includes(c.layout) || c.act === 'tobu' ? 2 : calm ? 2.9 : 2.3) + (end === T.dur || calm && LIGHT.test(w.text) ? 1.5 : 0) && k < 3) { const a = r3(clamp(near(from + 1.8), from + 1.3, end - .9)), p = out.at(-1), v = (c.words.length === 1 && !/naname|tate|yohaku/.test(c.layout) ? calm ? ['tate!', 'slam'] : ['hanpuku', 'tate!'] : calm ? ['slam', 'tate!'] : ['slam', 'hanpuku'])[k++ % 2]; p.b = a; out.push({ id: `${c.id}r${k}`, re: true, section: c.section, line: c.line, layout: v.replace('!', ''), ...(v.endsWith('!') ? { heavy: true } : {}), energy: calm ? .6 : Math.max(.6, c.energy), pal: c.pal + k, anim: calm ? 'soft' : 'pop', ...(calm ? { soft: true } : {}), trans: calm ? 'cut' : 'push', words: [{ text: w.text, t: r3(a + (calm ? .02 : .1)), e: end }], a, b: end }); from = a }
    if (nx - end > .05) { out.at(-1).out = +Math.min(calm ? .6 : .3, (end - out.at(-1).words[0].t) * .4).toFixed(3); ma(end, nx) } else if (i === cuts.length - 1) Object.assign(out.at(-1), { end: true, out: Math.min(.7, (end - out.at(-1).words.at(-1).t) * .4) })
  })
  if (o.title && !titled) { const m = out.findLast(c => c.layout === 'ma' && c.b - c.a > 1.4); if (m) Object.assign(m, { layout: 'title', title: o.title, ...parts, fig: undefined, word: undefined }), titled = true }
  for (const c of out) if (c.layout === 'split' && c.words.length < 2 && c.b - c.words[0].t < .85) c.layout = 'slam'   // 全体を 0.5 秒見せてから割る時間がない
  // ゆっくり重ねて切り替わるときは、前の歌詞が消えてから次の歌詞を出す
  out.forEach((c, i) => { const nx = out[i + 1]; if (nx?.trans !== 'fade' || !c.words.length) return; const w = c.words.at(-1), room = c.b - w.t; if (room < .75 || !c.out && c.b < w.e - .05) { nx.trans = 'cut'; return } c.out = +Math.max(c.out || 0, clamp(c.b - w.e + .12, .15, Math.min(.45, room * .4))).toFixed(3) })
  // 前のカットと同じ地の色が続かないようにする(サビの頭は特に効く)
  for (const c of out) { const w = c.words.at(-1), z = c.b - (c.out || 0); if (w && c.act !== 'tobu' && !BOARD.includes(c.layout) && z - w.t > 1.9) c.yoru = r3(clamp(near((w.t + z) / 2), w.t + .9, z - .6)) } // 長く残る語は途中で寄る
  let bg = null, seen = false; for (const c of out) {
    const q = c.energy < .4, L = q ? W.quiet : W.pals; if (c.layout !== 'ma' && /chorus/i.test(kind({ section: c.section || '' })) || c.energy > .85) seen = true; const n = L.length - (!q && W.climax && !seen ? 1 : 0); c.pal %= n; for (let i = 0; i < n && L[c.pal][0] === bg; i++) c.pal = (c.pal + 1) % n
    const p = L[c.pal]; bg = ['slam', 'hanpuku', 'wa'].includes(c.layout) && c.flip !== false && (c.words.length - 1) % 2 ? p[1] : p[0]
  }
  out.at(-1).b = T.dur; if (o.title && !titled) console.error(`△ 題名「${o.title}」を入れる場所(歌のない所)がなく、画面には出ません。入れるなら design.json に layout "title" のカットを足してください`)
  return { title: o.title || '', world, fps: o.fps || 30, bpm, hook, hooks, note: '直すときは cuts を書き換える。書き方は SKILL.md の「直す」', cuts: out, beats, downbeat: T.downbeat }
}

// 点検で × が出たカットを、安全な配置か読める色に替える(make が最大 2 回使う)。替えたカットの説明を返す
export function repair(D, ng) {
  const done = []; for (const id of new Set(ng.map(n => n.cut).filter(Boolean))) {
    const c = D.cuts.find(x => x.id === id), why = ng.filter(n => n.cut === id).map(n => n.why).join(' '), was = c?.act || c?.layout; if (!c) continue
    if (/明るさ/.test(why)) { c.pal = Number.isInteger(c.pal) ? c.pal + 1 : 0; done.push(`${id}: 色の組を替えました`) }
    if (!/はみ出|重な|折れ|落ち着|小さすぎ|くっつ/.test(why)) continue        // 時刻のずれなどは、配置では直らない
    const big = c.energy > .55 || ['slam', 'split', 'imi', 'stack', 'hanpuku', 'wa'].includes(c.layout); delete c.yoru
    if (c.act) delete c.act; else c.layout = big ? c.layout === 'slam' ? 'stack' : 'slam' : c.layout === 'chirashi' ? 'yohaku' : 'chirashi'   // 大きい配置は、小さい配置に替えない
    if (c.anim !== 'soft') c.anim = 'pop'; done.push(`${id}: ${was} → ${c.layout}`)
  } return done
}

// 設計図の書きまちがいを見つける
export function lint(D, T) {
  const bad = [], C = D.cuts || [], one = (at, k, v, L) => v !== undefined && !L.includes(v) && bad.push(`${at}: ${k}「${v}」はありません(${L.join(' / ')})`); one('いちばん上', 'world', D.world, Object.keys(WORLDS)); let end = 0
  C.forEach((c, i) => {
    const at = `${c.id}(${c.a?.toFixed?.(2)} 秒)`; one(at, 'layout', c.layout, LAYOUTS); if (c.anim !== 'soft') one(at, 'anim', c.anim, ANIMS); one(at, 'trans', c.trans, TRANS); one(at, 'fig', c.fig, FIGS); one(at, 'act', c.act, ACTS); one(at, 'side', c.side, ['tl', 'tr', 'br', 'lv'])
    if (Math.abs(c.a - end) > .002) bad.push(`${at}: 前のカットの終わり(${end})とつながっていません`); if (!(c.b > c.a)) bad.push(`${at}: b が a より後ろではありません`); end = c.b; if (C.findIndex(x => x.id === c.id) !== i) bad.push(`${at}: id が重なっています`); if (!['ma', 'title'].includes(c.layout) && !c.words?.length) bad.push(`${at}: words が空です`)
    if (c.hero !== undefined && !(c.hero >= -1 && c.hero < c.words.length)) bad.push(`${at}: hero は 0〜${c.words.length - 1} の番号(何番目の語か)`); c.words?.forEach(w => { if (w.t < c.a - .001 || w.t >= c.b) bad.push(`${at}: 「${w.text}」の時刻 ${w.t} がカットの外です`) })
    if (c.trans === 'fade' && C[i - 1]?.words?.length && !C[i - 1].out) bad.push(`${at}: trans が fade のときは、前のカット ${C[i - 1].id} に "out": 0.3 を書きます(前の歌詞が重なって残るため)`); if (Array.isArray(c.pal) && (c.pal.length !== 4 || c.pal.some(x => !/^#[0-9a-f]{6}$/i.test(x)))) bad.push(`${at}: pal は "#rrggbb" を 4 つ書きます`)
  }); if (Math.abs(end - T.dur) > .02) bad.push(`最後のカットの終わり ${end} が曲の長さ ${T.dur} と違います`); return bad
}
export function pageData(D, T) {
  const w = { ...WORLDS[D.world], ...(D.colors ? { pals: D.colors, quiet: D.colors_quiet || D.colors } : {}), ...(D.fonts || {}) }, fonts = [...new Set([w.big, w.thin, w.latin, ...D.cuts.map(c => c.font).filter(Boolean)])]
  return { ...D, beats: D.beats || T.beats, downbeat: D.downbeat ?? T.downbeat, level: T.level, world: w, fonts }
}
