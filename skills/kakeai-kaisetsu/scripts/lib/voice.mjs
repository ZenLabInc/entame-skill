// 声:台詞ごとに wav を作り(作った物は使い回す)、母音の時刻を付ける
import { fs, path, spawn, sha, stop, log, SKILL, readJson, writeJson } from './util.mjs'
import { readWav, writeWav, tidy, envelope, voiced, SR } from './audio.mjs'
import { lip, gate } from './lip.mjs'

const ROW = { a: 'あかさたなはまやらわがざだばぱぁゃゎ', i: 'いきしちにひみりぎじぢびぴぃゐ', u: 'うくすつぬふむゆるぐずづぶぷぅゅゔ', e: 'えけせてねへめれげぜでべぺぇゑ', o: 'おこそとのほもよろをごぞどぼぽぉょ' }
const V = {}; for (const k in ROW) for (const c of ROW[k]) V[c] = k
export const hira = s => s.replace(/[ァ-ヴ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
const CUT = /[、。!?!?…・\s「」『』()(),.~〜♪]/
export function morae(say) {
  const g = [[]]; let last = 'a'
  for (const c of hira(say)) {
    if (CUT.test(c)) { if (g.at(-1).length) g.push([]); continue }
    if (c === 'ん') g.at(-1).push({ v: 'N', w: 0.9 })
    else if (c === 'っ') g.at(-1).push({ v: 'Q', w: 0.8 })
    else if (c === 'ー') g.at(-1).push({ v: last, w: 0.9, hold: true })
    else if ('ゃゅょぁぃぅぇぉゎ'.includes(c) && g.at(-1).length) { last = g.at(-1).at(-1).v = V[c] }
    else if (V[c]) { last = V[c]; g.at(-1).push({ v: last, w: 1, lip: 'まみむめもばびぶべぼぱぴぷぺぽ'.includes(c) }) }
  }
  return g.filter(x => x.length)
}
export const badKana = say => [...new Set([...say].filter(c => !/[ぁ-ゖァ-ヶー]/.test(c) && !CUT.test(c)))]

export function align(x, say) {
  const env = envelope(x), { seg, top } = voiced(env), groups = morae(say); if (!groups.length || !seg.length) return []
  const gaps = seg.slice(1).map((s, i) => ({ i, d: s[0] - seg[i][1] })).sort((a, b) => b.d - a.d)
  let units = groups.map(g => g), spans
  const pick = (n) => { const cut = gaps.slice(0, n - 1).map(g => g.i).sort((a, b) => a - b); const o = []; let p = 0; for (const c of [...cut, seg.length - 1]) { o.push(seg.slice(p, c + 1)); p = c + 1 } return o }
  const want = Math.min(units.length, seg.length); spans = pick(want)
  while (units.length > spans.length) {
    let k = 0, m = 1e9; for (let i = 0; i + 1 < units.length; i++) { const d = units[i].length + units[i + 1].length; if (d < m) { m = d; k = i } }
    units.splice(k, 2, [...units[k], ...units[k + 1]])
  }
  const on = s => s.reduce((a, [p, q]) => a + q - p, 0), all = units.flat(), total = on(seg), W = all.reduce((a, m) => a + m.w, 0)
  if (units.length > 1 && seg.length >= units.length) {
    const cum = [0]; for (const s of seg) cum.push(cum.at(-1) + s[1] - s[0])
    const U = units.map(u => u.reduce((a, m) => a + m.w, 0) / W * total), n = U.length, m = seg.length, D = Array.from({ length: n + 1 }, () => Array(m + 1).fill(1e9)), B = D.map(r => r.map(() => 0)); D[0][0] = 0
    for (let i = 1; i <= n; i++) for (let j = i; j <= m; j++) for (let k = i - 1; k < j; k++) {
      const gap = j < m ? seg[j][0] - seg[j - 1][1] : 0.3, c = D[i - 1][k] + ((cum[j] - cum[k] - U[i - 1]) / Math.sqrt(U[i - 1] + 0.1)) ** 2 - Math.min(0.3, gap) * 0.3
      if (c < D[i][j]) { D[i][j] = c; B[i][j] = k }
    }
    const cut = []; for (let i = n, j = m; i > 0; i--) { cut.unshift([B[i][j], j]); j = B[i][j] }
    spans = cut.map(([a, b]) => seg.slice(a, b))
  }
  const out = []
  units.forEach((u, ui) => {
    const S = spans[ui], fr = []; for (const [p, q] of S) for (let i = Math.round(p * 100); i < Math.round(q * 100); i++) fr.push(i)
    const n = u.length, T = fr.length, w = u.reduce((a, m) => a + m.w, 0); if (!T) return
    const cost = f => Math.max(0, (env[fr[Math.min(T - 1, f)]] - top + 24) / 24) * 0.55
    let prev = new Map([[0, 0]]); const back = []; let acc = 0
    for (let i = 0; i < n; i++) {
      const d = u[i].w / w * T; acc += d; const r = Math.max(3, Math.round(d * 1.6)), cur = new Map(), bk = new Map(), c0 = Math.round(acc)
      for (let e = i === n - 1 ? T : Math.max(i + 1, c0 - r); e <= (i === n - 1 ? T : Math.min(T - (n - 1 - i), c0 + r)); e++)
        for (const [s, pc] of prev) { const l = e - s; if (l < 1) continue; const c = pc + (Math.log(l / d)) ** 2 * 1.4 + (i < n - 1 ? cost(e) : 0); if (c < (cur.get(e) ?? 1e9)) { cur.set(e, c); bk.set(e, s) } }
      if (!cur.size) { cur.set(Math.min(T, c0), 0); bk.set(Math.min(T, c0), [...prev.keys()][0]) }
      prev = cur; back.push(bk)
    }
    const ends = []; let e = [...prev.entries()].sort((a, b) => a[1] - b[1])[0][0]; for (let i = n - 1; i >= 0; i--) { ends.unshift(e); e = back[i].get(e) ?? 0 }
    let s = 0; u.forEach((m, i) => { const a = fr[Math.min(T - 1, s)] / 100, b = (fr[Math.max(0, Math.min(T, ends[i]) - 1)] + 1) / 100; if (b > a) out.push({ v: m.v, lip: !!m.lip, a, b }); s = ends[i] })
  })
  return out
}

const pack = M => M.map(m => [m.v, +m.a.toFixed(3), +m.b.toFixed(3), m.lip ? 1 : 0])
function even(x, say) {                                  // 最後の手段:声の出ている所へ、母音を等間隔に並べる
  const { seg } = voiced(envelope(x)), L = morae(say).flat().filter(m => m.v !== 'Q'), T = seg.reduce((a, [p, q]) => a + q - p, 0), out = []; let i = 0
  for (const [p, q] of seg) { const n = Math.max(1, Math.round((q - p) / T * L.length)); for (let k = 0; k < n; k++, i++) { const m = L[Math.min(i, L.length - 1)]; out.push({ v: m.v === 'N' ? 'i' : m.v, lip: false, a: p + (q - p) * k / n, b: p + (q - p) * (k + 1) / n }) } } return out
}
export function fitLips(x, M, say) {                     // 口の時刻を確かめ、声と合わなければ、声の大きさから付け直す
  const e = envelope(x), g = gate(e), dur = x.length / SR, test = m => lip(e, { m: pack(m), g, a: 0, b: dur }).bad.length; let best = null
  for (const [how, f] of [[0, () => M], [1, () => align(x, say)], [2, () => even(x, say)]]) { const m = f(); if (!m.length) continue; const n = test(m); if (!best || n < best.n) best = { m, n, how }; if (!n) break }
  return best ? { m: pack(best.m), g, how: best.how } : { m: [], g, how: 0 }
}

export const VV = () => (process.env.VOICEVOX_URL || 'http://127.0.0.1:50021').replace(/\/$/, '')
export async function vvSpeakers() {
  try { return await (await fetch(VV() + '/speakers', { signal: AbortSignal.timeout(8000) })).json() }
  catch { stop(`VOICEVOX につながりません(${VV()})。VOICEVOX のアプリを起動したままにして、もう一度実行してください`) }
}
async function vvQuery(text, id) {
  const r = await fetch(`${VV()}/audio_query?speaker=${id}&text=${encodeURIComponent(text)}`, { method: 'POST' })
  if (!r.ok) throw new Error(`VOICEVOX audio_query ${r.status}`); return r.json()
}
const sound = s => morae(s).flat().map(m => m.v).join('')
const qKana = q => q.accent_phrases.map(p => p.moras.map(m => m.text).join('')).join('')
const norm = s => hira(s).replace(/[^ぁ-ゖー]/g, '').replace(/ー/g, (m, i, a) => V[a[i - 1]] ? { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お' }[V[a[i - 1]]] : '').replace(/を/g, 'お').replace(/づ/g, 'ず').replace(/ぢ/g, 'じ').replace(/([えけせてねへめれげぜでべぺ])い/g, '$1え').replace(/([おこそとのほもよろごぞどぼぽょ])う/g, '$1お')
const asWa = s => s.replace(/は/g, 'わ').replace(/へ/g, 'え')
export const sameReading = (a, b) => asWa(norm(a)) === asWa(norm(b))

async function voicevox(jobs, speakers) {
  const ids = {}
  for (const j of jobs) {
    const v = j.voice, key = v.speaker + '/' + (v.style || 'ノーマル')
    if (!(key in ids)) {
      const s = speakers.find(s => s.name === v.speaker); if (!s) stop(`VOICEVOX に話者「${v.speaker}」がいません。使える話者: ${speakers.map(s => s.name).join('、')}`)
      const t = s.styles.find(t => t.name === (v.style || 'ノーマル')) || stop(`「${v.speaker}」にスタイル「${v.style}」がありません。あるのは: ${s.styles.map(t => t.name).join('、')}`)
      ids[key] = t.id
    }
    const id = ids[key]; let q = await vvQuery(j.text, id)
    if (!sameReading(qKana(q), j.say)) q = await vvQuery(j.say, id)
    Object.assign(q, { speedScale: v.speed ?? 1.15, pitchScale: v.pitch ?? 0, intonationScale: v.intonation ?? 1.1, volumeScale: 1, prePhonemeLength: 0.05, postPhonemeLength: 0.08, outputSamplingRate: 48000, outputStereo: false }, j.q || {})
    if (q.pauseLengthScale !== undefined) q.pauseLengthScale = 0.75
    const r = await fetch(`${VV()}/synthesis?speaker=${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q) })
    if (!r.ok) stop(`VOICEVOX が声を作れませんでした(${r.status}): ${j.text}`)
    fs.writeFileSync(j.raw, Buffer.from(await r.arrayBuffer()))
    const k = 1 / q.speedScale, M = []; let t = q.prePhonemeLength * k
    for (const p of q.accent_phrases) {
      for (const m of p.moras) { const c = (m.consonant_length || 0) * k, d = m.vowel_length * k, u = m.vowel.toLowerCase(); M.push({ v: m.vowel === 'N' ? 'N' : u === 'cl' ? 'Q' : u, lip: /^(m|b|p|my|by|py)$/.test(m.consonant || ''), a: t, b: t + c + d }); t += c + d }
      if (p.pause_mora) t += p.pause_mora.vowel_length * k * (q.pauseLengthScale ?? 1)
    }
    writeJson(j.raw + '.json', M)
  }
}
export function irodoriPython() {
  const d = process.env.IRODORI_DIR; if (!d) return null
  return [path.join(d, '.venv/bin/python'), path.join(d, '.venv/Scripts/python.exe')].find(f => fs.existsSync(f)) || null
}
async function irodori(jobs, tmp) {
  const py = irodoriPython() || stop('Irodori-TTS の場所が分かりません。環境変数 IRODORI_DIR に、入れたフォルダ(中に .venv と irodori_tts があるフォルダ)を書いてください。入れ方は SKILL.md の「声を入れる」')
  const f = path.join(tmp, 'jobs.json')
  writeJson(f, jobs.map(j => ({ out: j.raw, text: (j.tag ? `[${j.tag}]` : '') + j.read, ref: j.ref, voice: j.caption, style: j.style, seed: j.seed })))
  await new Promise((ok, ng) => {
    const p = spawn(py, [path.join(SKILL, 'scripts/irodori_say.py'), f], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' } }); let err = '', n = 0, buf = ''
    p.stdout.on('data', d => { buf += d; for (const l of buf.split('\n').slice(0, -1)) { if (l.startsWith('WAIT')) log('  ほかの作業が Irodori-TTS を使っています。終わるのを待っています…'); if (l.startsWith('LOADED')) log(`  声のモデルを読み込んだ(${l.slice(7)})`); if (l.startsWith('DONE')) { n++; if (n % 10 === 0 || n === jobs.length) log(`  声 ${n}/${jobs.length}`) } } buf = buf.slice(buf.lastIndexOf('\n') + 1) })
    p.stderr.on('data', d => { err = (err + d).slice(-4000) }); p.on('error', ng)
    p.on('close', c => c ? ng(new Error('Irodori-TTS が失敗しました:\n' + err.split('\n').slice(-12).join('\n'))) : ok())
  })
}

export async function makeVoices(lines, cast, engine, dir) {
  fs.mkdirSync(dir, { recursive: true }); const speakers = engine === 'voicevox' ? await vvSpeakers() : null
  if (engine === 'irodori') {
    const need = []
    for (const c of Object.values(cast)) {
      const v = c.voice.irodori || stop(`${c.name} に irodori の声の設定がありません(キャラの JSON の voice.irodori)`)
      if (v.ref) { if (!fs.existsSync(v.ref)) stop(`声の見本が見つかりません: ${v.ref}`); v.refFile = v.ref; continue }
      if (!v.caption) stop(`${c.name} の voice.irodori に、ref(声の見本の wav)か caption(声の説明文)を書いてください`)
      const s = v.sample || `はじめまして、${c.name}です。今日は、身近なふしぎを、いっしょに楽しく調べていきましょう。`
      v.refFile = path.join(dir, `ref_${c.id}_${sha(v.caption + s + (v.seed ?? 1))}.wav`)
      if (!fs.existsSync(v.refFile)) need.push({ raw: v.refFile, read: s, caption: v.caption, style: v.style, seed: v.seed ?? 1 })
    }
    if (need.length) { log(`声の見本を作ります(${need.length} 人分)`); await irodori(need, dir) }
  }
  const out = {}; let todo = []
  for (const l of lines) {
    const c = cast[l.who], v = c.voice[engine] || stop(`${c.name} に ${engine} の声の設定がありません(キャラの JSON の voice.${engine})`)
    const j = { ...l, voice: v }
    if (engine === 'irodori') Object.assign(j, { ref: v.refFile, style: [v.style, l.style].filter(Boolean).join(' '), tag: l.tag || v.tag, seed: (l.seed ?? v.lineSeed ?? 1) })
    j.key = engine === 'irodori' ? sha(JSON.stringify(['i2', j.read, j.style, j.tag, sha(fs.readFileSync(v.refFile))])) : sha(JSON.stringify(['v2', j.text, j.say, v, l.q]))
    j.file = path.join(dir, `${j.key}${j.seed > 1 ? '_s' + j.seed : ''}.wav`); j.raw = j.file.replace(/\.wav$/, '.raw.wav'); todo.push(j)
  }
  const jobs = todo
  for (let round = 0; todo.length && round < 4; round++) {
    const make = todo.filter((j, k) => !fs.existsSync(j.file + '.json') && todo.findIndex(x => x.file === j.file) === k)
    if (make.length) { log(round ? `声の作り直し ${make.length} 本(長さが読みと合わない)` : `声を作ります: ${make.length} 本(${engine}。できている ${todo.length - make.length} 本は使い回し)`); await (engine === 'voicevox' ? voicevox(make, speakers) : irodori(make, dir)) }
    for (const j of make) {
      const x0 = readWav(j.raw), lead = voiced(envelope(x0)).seg[0]?.[0] ?? 0, x = tidy(x0); if (!x) { writeJson(j.file + '.json', { bad: '無音' }); continue }
      writeWav(j.file, [x]); const off = Math.max(0, lead - 0.03)
      const M = engine === 'voicevox' ? readJson(j.raw + '.json').map(m => ({ ...m, a: Math.max(0, m.a - off), b: Math.max(0.01, m.b - off) })) : align(x, j.say)
      const n = morae(j.say).flat().length, on = voiced(envelope(x)).seg.reduce((a, [p, q]) => a + q - p, 0), rate = n / on
      let bad = null; if (engine === 'irodori' && n >= 4) { if (rate > 13) bad = '読み飛ばしの疑い'; if (rate < 3.6) bad = '余計な声か間のびの疑い' } else if (on > n * 0.55 + 1.2) bad = '余計な声の疑い'
      writeJson(j.file + '.json', { dur: x.length / SR, morae: M, rate: +rate.toFixed(2), bad }); fs.rmSync(j.raw, { force: true }); fs.rmSync(j.raw + '.json', { force: true })
    }
    const next = []
    for (const j of todo) {
      const m = readJson(j.file + '.json'); out[j.i] = { file: j.file, seed: j.seed, ...m }
      if (m.bad && engine === 'irodori' && round < 3) { j.seed = (j.seed ?? 1) + 1; j.file = path.join(dir, `${j.key}_s${j.seed}.wav`); j.raw = j.file.replace(/\.wav$/, '.raw.wav'); next.push(j) }
    }
    todo = next
  }
  const ng = jobs.filter(j => out[j.i]?.bad); if (ng.length) stop('声がうまく作れない台詞があります。文を少し変えてください:\n' + ng.map(j => `  台詞 ${j.i + 1}「${j.text}」: ${out[j.i].bad}(1 秒に ${out[j.i].rate} 拍)`).join('\n'))
  let re = 0; for (const j of jobs) { const o = out[j.i], f = fitLips(readWav(o.file), o.morae, j.say); o.m = f.m; o.g = f.g; if (f.how) re++ }
  if (re) log(`  口の動きが声と合わなかった ${re} 台詞は、声の大きさから付け直しました`)
  return out
}
