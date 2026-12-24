// 点検:はみ出し・読む時間・重なり・同じ型の続き・音とのずれ
// Checks: out of the safe area, reading time, overlaps (telops and faces), repeated styles, audio sync.
import { run, fmt } from './util.mjs'
import { READ } from './legible.mjs'
import { createRequire } from 'node:module'
const CAM = createRequire(import.meta.url)('../../player/camera.js')

export const LIMIT = {
  path: .15, fx: .5,                        // 通り道の重なり・演出の割合 / overlap while entering, share of time with effects
  cps: { ja: { warn: 7, fail: 12 }, en: { warn: 17, fail: 28 } }, // 1 秒に読ませる文字の数 / characters per second
  minDur: { warn: .7, fail: .4 },          // 出ている秒 / seconds on screen
  overlap: { warn: .02, fail: .25 },       // 小さいほうの面積に対する重なり / share of the smaller box
  face: { warn: .02, fail: .2 },           // 顔の四角に対する重なり / share of the face box
  repeat: { warn: 4, fail: 6 },            // 同じ型が続く数 / same style in a row
  sync: { late: .2, early: .35, fail: .6 }, // 声の出だしとの差(秒) / offset from the speech onset in seconds
  shrink: .75                              // これより小さく縮めたら知らせる / warn when text had to shrink below this
}

const inter = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]))
export const NO_VOICE = new Set(['kokoro', 'narration', 'kaisetsu', 'ketsuron', 'caption']) // 声がないことの多い型 / styles that usually have no spoken line

// 台詞と声の出だしを組にする。順番は入れ替えず、1 つの出だしは 1 回だけ使う(手間の合計が一番小さい組み方)
// Pair lines with onsets in order, each onset used once, at the lowest total cost. null = no partner.
function pair(n, m, cost, skip, miss) {
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), P = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1))
  for (let i = 1; i <= n; i++) { D[i][0] = i * skip; P[i][0] = 1 }
  for (let j = 1; j <= m; j++) { D[0][j] = D[0][j - 1] + miss(j - 1); P[0][j] = 2 }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const c = [D[i - 1][j - 1] + cost(i - 1, j - 1), D[i - 1][j] + skip, D[i][j - 1] + miss(j - 1)]; let k = 0; if (c[1] < c[k]) k = 1; if (c[2] < c[k]) k = 2
    D[i][j] = c[k]; P[i][j] = k
  }
  const out = Array(n).fill(null); for (let i = n, j = m; i > 0;) { const k = j === 0 ? 1 : P[i][j]; if (k === 0) { out[--i] = --j } else if (k === 1) i--; else j-- }
  return out
}
export const matchOnsets = (ts, on, max = .9) => pair(ts.length, on.length, (i, j) => { const d = Math.abs(on[j] - ts[i]); return d <= max ? d : 1e9 }, max * .9, () => 0).map(j => j === null ? null : on[j])

// 字幕の時刻 → 声の出だし。字幕は 0〜1 秒早く出ることが多く、早さは台詞ごとに違うので、少し後ろの出だしは安く、前の出だしは高く数える。
// 前の静けさが短い立ち上がりは台詞の途中の息つぎのことが多いので選びにくく、長い静けさのあとの立ち上がりは飛ばしにくくする
// Subtitle times → speech onsets. Transcripts run 0-1 s early by a varying amount, so onsets slightly later are cheap and earlier ones costly.
// Onsets after a short pause are likely breaths (costly); onsets after a long pause are likely new lines (costly to skip).
export function snapTimes(ts, on, gaps, max = .9) {
  const cost = (i, j) => { const d = on[j] - ts[i]; return (d < -max || d > max + .7 ? 1e9 : d < 0 ? -d : d <= max + .1 ? d * .15 : .15 + (d - max) * .6) + (gaps[j] < .3 ? .5 : 0) }
  return pair(ts.length, on.length, cost, .8, j => gaps[j] > .6 && gaps[j] < 9 ? Math.min(.5, gaps[j] * .5) : 0).map(j => j === null ? null : on[j])
}

const TALK_SKIP = new Set(['normal', 'caption', 'narration', 'kaisetsu'])

// 音の出だしを探す(10ms ごとの大きさ) / speech onsets from a 10 ms loudness envelope
export async function onsets(video) {
  const buf = await run('ffmpeg', ['-v', 'error', '-i', video, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], { maxBuffer: 1 << 30 })
  const n = Math.floor(buf.length / 2), hop = 160, frames = Math.floor(n / hop), db = new Float32Array(frames)
  for (let f = 0; f < frames; f++) { let s = 0; for (let i = 0; i < hop; i++) { const v = buf.readInt16LE((f * hop + i) * 2) / 32768; s += v * v } db[f] = 10 * Math.log10(s / hop + 1e-10) }
  if (!frames) return { list: [], floor: -100 }
  const sorted = Float32Array.from(db).sort(), floor = sorted[Math.floor(frames * .1)], peak = sorted[Math.floor(frames * .98)]
  if (peak - floor < 8) return { list: [], floor, flat: true } // ずっと同じ大きさ(BGM だけなど) / no clear onsets
  const th = Math.max(floor + 10, peak - 28), list = [], spans = []
  let quiet = 99
  for (let f = 0; f < frames; f++) {
    const loud = db[f] > th
    if (loud) { const p = spans[spans.length - 1]; if (p && quiet < 12) p[1] = (f + 1) * .01; else spans.push([f * .01, (f + 1) * .01]) }
    if (loud && quiet >= 12) list.push(f * .01) // 0.12 秒以上の静けさのあとの立ち上がり / onset after 120 ms of quiet
    quiet = loud ? 0 : quiet + 1
  }
  const gaps = list.map(t => { const k = spans.findIndex(s => Math.abs(s[0] - t) < .006); return k > 0 ? spans[k][0] - spans[k - 1][1] : 9 }) // 直前の静けさの長さ / silence before each onset
  return { list, gaps, spans, floor, th }
}

export function check(info, opt = {}) {
  const lang = info.lang === 'en' ? 'en' : 'ja', L = LIMIT, rows = [], [sx, sy, sw, sh] = info.stage.safe, W = info.stage.w, H = info.stage.h
  const add = (lv, kind, it, msg, fix) => rows.push({ level: lv, kind, id: it ? it.id : '-', t: it ? it.start : null, text: it ? it.text.replace(/\n/g, ' ').slice(0, 18) : '', msg, fix })
  const items = info.items, faces = (opt.faces || []).map(f => ({ t0: f.t ? f.t[0] : 0, t1: f.t ? f.t[1] : 1e9, rect: f.rect.map((v, i) => v <= 1 ? v * (i % 2 ? H : W) : v), name: f.name || 'face' }))
  if (!items.length) add('FAIL', '台本 script', null, 'テロップが 1 つもない / no telops in the script', 'telops に 1 つ以上書く / add items to "telops"')
  for (const it of items) {
    const r = it.rect, dur = it.end - it.start
    // 1. はみ出し / outside the safe area
    const out = [sx - r[0], sy - r[1], r[0] + r[2] - (sx + sw), r[1] + r[3] - (sy + sh)].map(v => Math.max(0, v)), mx = Math.max(...out)
    const offscreen = r[0] < -1 || r[1] < -1 || r[0] + r[2] > W + 1 || r[1] + r[3] > H + 1
    if (offscreen) add('FAIL', 'はみ出し out', it, `画面の外に ${Math.round(Math.max(-r[0], -r[1], r[0] + r[2] - W, r[1] + r[3] - H))}px 出ている / off screen`, '文を短くする・改行を入れる・size を下げる・at を内側へ / shorten, add \\n, lower size, move at')
    else if (mx > 2) add('WARN', 'はみ出し out', it, `安全な範囲から ${Math.round(mx)}px 出ている${info.stage.orient === 'portrait' ? '(ショートの UI に隠れる所)' : ''} / ${Math.round(mx)}px outside the safe area`, '文を短くする・at や pos を変える / shorten or move')
    if (!it.fits) add('FAIL', 'はみ出し out', it, `幅に入りきらない(${it.lines} 行) / does not fit the width`, '文を短くする・2 つに分ける・size を下げる・at を真ん中へ寄せる(端に寄せるほど使える幅が狭い) / shorten, split, lower size, or move at toward the center (less width near the edges)')
    else if (it.shrink < L.shrink) add('WARN', 'はみ出し out', it, `入れるために字を ${Math.round(it.shrink * 100)}% に縮めた / shrunk to ${Math.round(it.shrink * 100)}% to fit`, '文を短くする・改行を入れる / shorten or add \\n')
    // 2. 読む時間 / reading time
    if (it.type === 'text' || it.type === 'name') {
      const vis = dur - it.inDur * .5 - it.outDur, cps = it.chars / Math.max(.05, vis), lim = L.cps[lang]
      if (dur < L.minDur.fail || cps > lim.fail) add('FAIL', '読む時間 read', it, `${fmt(dur, 1)} 秒で ${it.chars} 字(${fmt(cps, 1)} 字/秒) / ${it.chars} chars in ${fmt(dur, 1)} s`, `end を ${fmt(it.start + it.chars / lim.warn + it.inDur * .5 + it.outDur + .05, 1)} 以降にするか、文を短く / extend end or shorten`)
      else if (dur < L.minDur.warn || cps > lim.warn) add('WARN', '読む時間 read', it, `${fmt(dur, 1)} 秒で ${it.chars} 字(${fmt(cps, 1)} 字/秒) / ${it.chars} chars in ${fmt(dur, 1)} s`, `end を ${fmt(it.start + it.chars / lim.warn + it.inDur * .5 + it.outDur + .05, 1)} 以降に / extend end`)
    }
    if (dur <= 0) add('FAIL', '台本 script', it, '終わりが始まりより前 / end is not after start', 'end を直す / fix end')
    if (it.noEn) add('WARN', '英語 en', it, '英語の文がない(日本語のまま出る) / no English text, Japanese is shown', 'text_en を書く / add text_en')
    // 3b. 顔との重なり / overlap with faces
    for (const f of faces) {
      if (f.t0 >= it.end || f.t1 <= it.start) continue
      if (it.type === 'wipe' && it.src && inter(it.src, f.rect) > f.rect[2] * f.rect[3] * .5) continue // その顔を映しているワイプ / this wipe shows that very face
      const a0 = Math.max(it.start, f.t0), b0 = Math.min(it.end, f.t1) // 寄り・揺れで顔が動いた先と、ワイプの中の顔とも比べる / follow camera moves and faces inside wipes
      const a = Math.max(...[.15, .5, .9].map(k => { const t = a0 + (b0 - a0) * k, on = o => t >= o.start && t < o.end, qs = items.some(o => (o.fx || []).includes('board') && on(o)) ? [] : [CAM.rect(CAM.at(info.cams || [], t, W, H), f.rect)]
        if (it.type !== 'wipe') for (const w of items) if (w.type === 'wipe' && on(w) && w.replay == null && inter(w.src, f.rect) > f.rect[2] * f.rect[3] * .5) { const z = w.hole[2] / w.src[2]; qs.push([w.hole[0] + (f.rect[0] - w.src[0]) * z, w.hole[1] + (f.rect[1] - w.src[1]) * z, f.rect[2] * z, f.rect[3] * z]) }
        return Math.max(0, ...qs.map(q => inter(r, q) / Math.max(1, q[2] * q[3]))) }))
      if (a >= L.face.warn) add(a >= L.face.fail ? 'FAIL' : 'WARN', '顔 face', it, `${f.name} に ${Math.round(a * 100)}% かぶる / covers ${Math.round(a * 100)}% of ${f.name}`, 'at・pos を変える、size を下げる / move it or make it smaller')
    }
  }
  // 3a. 文字どうしの重なり / telop over telop
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j], ov = Math.min(a.end, b.end) - Math.max(a.start, b.start)
    if (ov < .08) continue
    const s = inter(a.rect, b.rect) / Math.max(1, Math.min(a.rect[2] * a.rect[3], b.rect[2] * b.rect[3]))
    if (s >= L.overlap.warn) add(s >= L.overlap.fail ? 'FAIL' : 'WARN', '重なり overlap', b, `${a.id}「${a.text.slice(0, 8)}」と ${Math.round(s * 100)}% 重なる(${fmt(ov, 1)} 秒) / overlaps ${a.id} by ${Math.round(s * 100)}%`, 'どちらかの at・pos・時刻を変える / change at, pos or timing of one of them')
  }
  // 3c. 動きの途中の重なり / a telop travelling over another one while it enters
  for (const a of items) { let worst = null, n = 0
    for (const p of a.path || []) for (const b of items) { if (b === a || p.t < b.start || p.t >= b.end || (b.start === a.start && b.type === 'text')) continue
      const s = p.rects.reduce((v, r) => v + inter(r, b.rect), 0) / Math.max(1, b.rect[2] * b.rect[3]), rest = inter(a.rect, b.rect) / Math.max(1, b.rect[2] * b.rect[3]); if (s - rest >= L.path) { n++; if (!worst || s > worst.s) worst = { s, b } } }
    let hit = null, m = 0 // 顔の上も / over a face, too
    for (const p of a.path || []) { if (items.some(o => (o.fx || []).includes('board') && p.t >= o.start && p.t < o.end)) continue
      for (const f of faces) { if (p.t < f.t0 || p.t >= f.t1) continue
        const q = CAM.rect(CAM.at(info.cams || [], p.t, W, H), f.rect), z = Math.max(1, q[2] * q[3]), s = Math.min(1, p.rects.reduce((v, r) => v + inter(r, q), 0) / z); if (s - inter(a.rect, q) / z >= L.path) { m++; if (!hit || s > hit.s) hit = { s, f } } } }
    if (hit && m * a.inDur / 11 >= .05) add('WARN', '通り道 path', a, `出てくる途中で ${hit.f.name} の上を通る(${Math.round(hit.s * 100)}%) / crosses ${hit.f.name} on its way in`, 'in を pop・pop-s・fade・yukkuri に替えるか、at を離す / use "in": "pop" or "fade", or move it')
    if (worst && n * a.inDur / 11 >= .1) add('WARN', '通り道 path', a, `出てくる途中で ${worst.b.id}「${worst.b.type === 'wipe' ? 'ワイプ' : worst.b.text.slice(0, 8)}」の上を通る(${Math.round(worst.s * 100)}%) / crosses ${worst.b.id} on its way in`, 'in を yukkuri-down・pop・sink に替えるか、at を離す / use another "in" or move it') }
  // 3d. 背景の上での読みやすさ / legibility on the footage
  for (const r of opt.read || []) { const it = items.find(x => x.i === r.i), lv = check.unreadable(r); if (lv) add(lv, '読みやすさ legible', it, `${fmt(r.t, 1)} 秒の背景で、字とまわりの差が小さい(差 ${r.diff}・分かれ方 ${r.sep}) / weak against the footage at ${fmt(r.t, 1)} s`, 'fix で縁・下敷きを足す("edge"・"plate")か、at・style を変える / run fix, or move / restyle') }
  // 3e. 演出の出しすぎ・点滅 / too many effects, flashing
  const fl = items.filter(it => (it.fx || []).includes('flash')).map(it => it.start).sort((a, b) => a - b)
  fl.forEach((t, i) => { if (i >= 2 && t - fl[i - 2] < 1) add('FAIL', '演出 fx', items.find(x => x.start === t && x.fx.includes('flash')), '1 秒に 3 回以上光る(光過敏の人に危ない) / 3 or more flashes within a second', 'flash を減らす / remove some "flash"') })
  const span = items.length ? Math.max(...items.map(i => i.end)) : 0; let heavy = 0; for (let t = 0; t < span; t += .1) if (items.some(it => it.start <= t && t < it.end && (it.fx || []).some(f => f !== 'shake' && f !== 'board'))) heavy += .1
  if (span > 12 && heavy / span > L.fx) add('WARN', '演出 fx', null, `演出(寄り・集中線など)が全体の ${Math.round(heavy / span * 100)}% / effects cover ${Math.round(heavy / span * 100)}% of the video`, '山場だけに絞る / keep them for the peaks')
  // 4. 同じ型の続きすぎ / the same style too many times in a row
  const talk = items.filter(it => it.type === 'text' && !it.style.startsWith('sfx-') && it.style !== 'caption').sort((a, b) => a.start - b.start)
  let runLen = 0
  for (let i = 0; i < talk.length; i++) {
    runLen = i > 0 && talk[i].style === talk[i - 1].style ? runLen + 1 : 1
    const last = i === talk.length - 1 || talk[i + 1].style !== talk[i].style
    const lim = TALK_SKIP.has(talk[i].style) ? { warn: L.repeat.warn * 2, fail: 1e9 } : L.repeat
    if (last && runLen >= lim.warn) add(runLen >= lim.fail ? 'FAIL' : 'WARN', '型の続き repeat', talk[i], `「${talk[i].style}」が ${runLen} 回続く / "${talk[i].style}" ${runLen} times in a row`, '気持ちに合わせて別の型を混ぜる / mix in other styles that fit the feeling')
  }
  if (talk.length >= 6) { const kinds = new Set(talk.map(t => t.style)); if (kinds.size === 1) add('WARN', '型の続き repeat', talk[0], `話しテロップ ${talk.length} 本が全部「${talk[0].style}」 / all ${talk.length} talk telops use one style`, 'ツッコミ・驚きなど、気持ちの強い所だけ型を替える / switch style where the feeling is strong') }
  // 5. 音とのずれ / audio sync
  const sync = [], voiced = talk.filter(it => !NO_VOICE.has(it.style)), has = opt.onsets && opt.onsets.length
  const pair = has ? matchOnsets(voiced.map(i => i.start), opt.onsets, 1) : []
  voiced.forEach((it, i) => {
    // 動画の音から測れるならそれを使う。測れないときだけ say(字幕の時刻。粗いことがある) / prefer measured audio; fall back to "say"
    const ref = has ? pair[i] : it.say ? it.say[0] : null; if (ref == null) { if (has) sync.push({ id: it.id, d: null }); return }
    const d = it.start - ref; sync.push({ id: it.id, d, src: has ? 'audio' : 'say' })
    if (d > L.sync.late || d < -L.sync.early) add(Math.abs(d) > L.sync.fail ? 'FAIL' : 'WARN', '音とのずれ sync', it, `声の出だし(${fmt(ref)} 秒)より ${fmt(Math.abs(d))} 秒${d > 0 ? '遅い' : '早い'} / ${fmt(Math.abs(d))} s ${d > 0 ? 'late' : 'early'} vs speech onset`, `t を ${fmt(ref)} にする / set t to ${fmt(ref)}`)
  })
  const fail = rows.filter(r => r.level === 'FAIL').length, warn = rows.filter(r => r.level === 'WARN').length
  const measured = sync.filter(s => s.d !== null)
  return { ok: fail === 0, fail, warn, rows, read: opt.read || null, read: opt.read || null, summary: { telops: items.length, talk: talk.length, styles: [...new Set(items.map(i => i.style))].length, sync: measured.length ? { n: measured.length, meanAbs: measured.reduce((a, s) => a + Math.abs(s.d), 0) / measured.length, max: Math.max(...measured.map(s => Math.abs(s.d))) } : null, audio: opt.audioNote || null } }
}

check.unreadable = r => r.sep < READ.fail || r.diff < READ.diff * .6 ? 'FAIL' : r.sep < READ.warn || r.diff < READ.diff ? 'WARN' : null

export function table(res, info) { // 表にする(Markdown) / Markdown table
  const o = []
  o.push(`| # | 時刻 t | 結果 | 種類 kind | テロップ | 内容 what | 直し方 fix |`, `|---|---|---|---|---|---|---|`)
  res.rows.forEach((r, i) => o.push(`| ${i + 1} | ${r.t == null ? '-' : fmt(r.t, 1)} | ${r.level} | ${r.kind} | ${r.id} ${r.text.replace(/\|/g, '/')} | ${r.msg} | ${r.fix} |`))
  if (!res.rows.length) o.push('| - | - | OK | - | - | 問題なし / no problems | - |')
  const s = res.summary
  o.push('', `テロップ ${s.telops} 本(話し ${s.talk} 本)・型 ${s.styles} 種類・${info.stage.orient} ${info.stage.w}x${info.stage.h}・${info.lang} / FAIL ${res.fail}・WARN ${res.warn}`)
  const mv = info.items.filter(i => i.moved); if (mv.length) o.push(`顔を避けて自動で動かした / moved off a face: ${mv.map(i => `${i.id}「${i.text.slice(0, 8)}」(${i.moved})`).join('、')}`)
  if (s.sync) o.push(`音とのずれ / audio sync: ${s.sync.n} 本を測った。平均 ${fmt(s.sync.meanAbs)} 秒・最大 ${fmt(s.sync.max)} 秒`)
  else o.push(`音とのずれ / audio sync: ${s.audio || '測っていない / not measured'}`)
  return o.join('\n')
}
