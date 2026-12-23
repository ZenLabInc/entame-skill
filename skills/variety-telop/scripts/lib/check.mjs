// 点検:はみ出し・読む時間・重なり・同じ型の続き・音とのずれ
// Checks: out of the safe area, reading time, overlaps (telops and faces), repeated styles, audio sync.
import { run, fmt } from './util.mjs'

export const LIMIT = {
  cps: { ja: { warn: 7, fail: 12 }, en: { warn: 17, fail: 28 } }, // 1 秒に読ませる文字の数 / characters per second
  minDur: { warn: .7, fail: .4 },          // 出ている秒 / seconds on screen
  overlap: { warn: .02, fail: .25 },       // 小さいほうの面積に対する重なり / share of the smaller box
  face: { warn: .02, fail: .2 },           // 顔の四角に対する重なり / share of the face box
  repeat: { warn: 4, fail: 6 },            // 同じ型が続く数 / same style in a row
  sync: { late: .2, early: .35, fail: .6 }, // 声の出だしとの差(秒) / offset from the speech onset in seconds
  shrink: .75                              // これより小さく縮めたら知らせる / warn when text had to shrink below this
}

const inter = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]))
const TALK_SKIP = new Set(['normal', 'caption', 'narration', 'kaisetsu'])

// 音の出だしを探す(10ms ごとの大きさ) / speech onsets from a 10 ms loudness envelope
export async function onsets(video) {
  const buf = await run('ffmpeg', ['-v', 'error', '-i', video, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], { maxBuffer: 1 << 30 })
  const n = Math.floor(buf.length / 2), hop = 160, frames = Math.floor(n / hop), db = new Float32Array(frames)
  for (let f = 0; f < frames; f++) { let s = 0; for (let i = 0; i < hop; i++) { const v = buf.readInt16LE((f * hop + i) * 2) / 32768; s += v * v } db[f] = 10 * Math.log10(s / hop + 1e-10) }
  if (!frames) return { list: [], floor: -100 }
  const sorted = Float32Array.from(db).sort(), floor = sorted[Math.floor(frames * .1)], peak = sorted[Math.floor(frames * .98)]
  if (peak - floor < 8) return { list: [], floor, flat: true } // ずっと同じ大きさ(BGM だけなど) / no clear onsets
  const th = Math.max(floor + 10, peak - 28), list = []
  let quiet = 99
  for (let f = 0; f < frames; f++) {
    const loud = db[f] > th
    if (loud && quiet >= 12) list.push(f * .01) // 0.12 秒以上の静けさのあとの立ち上がり / onset after 120 ms of quiet
    quiet = loud ? 0 : quiet + 1
  }
  return { list, floor, th }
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
    if (!it.fits) add('FAIL', 'はみ出し out', it, `幅に入りきらない(${it.lines} 行) / does not fit the width`, '文を短くする・2 つに分ける / shorten or split in two')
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
      const a = inter(r, f.rect) / Math.max(1, f.rect[2] * f.rect[3])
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
  const sync = []
  for (const it of talk) {
    if (it.style === 'kokoro' || it.style === 'narration' || it.style === 'kaisetsu' || it.style === 'ketsuron') continue // 声がない型 / styles without a spoken line
    let ref = null, src = ''
    // 動画の音から測れるならそれを使う。測れないときだけ say(字幕の時刻。粗いことがある) / prefer measured audio; fall back to "say"
    if (opt.onsets && opt.onsets.length) { let best = null; for (const o of opt.onsets) if (best === null || Math.abs(o - it.start) < Math.abs(best - it.start)) best = o; if (best !== null && Math.abs(best - it.start) <= 1) { ref = best; src = 'audio' } }
    else if (it.say) { ref = it.say[0]; src = 'say' }
    if (ref === null) { if (opt.onsets && opt.onsets.length) sync.push({ id: it.id, d: null }); continue }
    const d = it.start - ref; sync.push({ id: it.id, d, src })
    if (d > L.sync.late || d < -L.sync.early) add(Math.abs(d) > L.sync.fail ? 'FAIL' : 'WARN', '音とのずれ sync', it, `声の出だし(${fmt(ref)} 秒)より ${fmt(Math.abs(d))} 秒${d > 0 ? '遅い' : '早い'} / ${fmt(Math.abs(d))} s ${d > 0 ? 'late' : 'early'} vs speech onset`, `t を ${fmt(ref)} にする / set t to ${fmt(ref)}`)
  }
  const fail = rows.filter(r => r.level === 'FAIL').length, warn = rows.filter(r => r.level === 'WARN').length
  const measured = sync.filter(s => s.d !== null)
  return { ok: fail === 0, fail, warn, rows, summary: { telops: items.length, talk: talk.length, styles: [...new Set(items.map(i => i.style))].length, sync: measured.length ? { n: measured.length, meanAbs: measured.reduce((a, s) => a + Math.abs(s.d), 0) / measured.length, max: Math.max(...measured.map(s => Math.abs(s.d))) } : null, audio: opt.audioNote || null } }
}

export function table(res, info) { // 表にする(Markdown) / Markdown table
  const o = []
  o.push(`| # | 時刻 t | 結果 | 種類 kind | テロップ | 内容 what | 直し方 fix |`, `|---|---|---|---|---|---|---|`)
  res.rows.forEach((r, i) => o.push(`| ${i + 1} | ${r.t == null ? '-' : fmt(r.t, 1)} | ${r.level} | ${r.kind} | ${r.id} ${r.text.replace(/\|/g, '/')} | ${r.msg} | ${r.fix} |`))
  if (!res.rows.length) o.push('| - | - | OK | - | - | 問題なし / no problems | - |')
  const s = res.summary
  o.push('', `テロップ ${s.telops} 本(話し ${s.talk} 本)・型 ${s.styles} 種類・${info.stage.orient} ${info.stage.w}x${info.stage.h}・${info.lang} / FAIL ${res.fail}・WARN ${res.warn}`)
  if (s.sync) o.push(`音とのずれ / audio sync: ${s.sync.n} 本を測った。平均 ${fmt(s.sync.meanAbs)} 秒・最大 ${fmt(s.sync.max)} 秒`)
  else o.push(`音とのずれ / audio sync: ${s.audio || '測っていない / not measured'}`)
  return o.join('\n')
}
