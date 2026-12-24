#!/usr/bin/env node
// variety-telop: 動画にバラエティ番組風のテロップを付ける / add Japanese variety-show style telops to a video
// 使い方 / usage: node telop.mjs <doctor|fonts|styles|catalog|from-whisper|check|sheet|render|overlay|sfx> ...
import { fs, path, spawn, SKILL, DATA, Stop, stop, log, run, probe, args, readJson, fmt, tempDir, dropDir, findChrome, spawnSync } from './lib/util.mjs'
import { serve, openPage, fontFaces } from './lib/browser.mjs'
import { check, table, onsets, snapTimes, NO_VOICE, LIMIT } from './lib/check.mjs'
import { legible } from './lib/legible.mjs'
import { hear } from './lib/hear.mjs'
import { verify, layoutOf, fitSfx } from './lib/audio.mjs'
import { createRequire } from 'node:module'
import { SFX, SFX_NAMES, mixTrack, wav, SR } from './lib/sfx.mjs'
import { fromWhisper } from './lib/convert.mjs'

const CAM = createRequire(import.meta.url)(path.join(SKILL, 'player', 'camera.js'))
const HELP = `variety-telop — バラエティ番組風のテロップを動画に付ける / variety-show telops for any video

  node telop.mjs doctor                               道具と字体を確かめる / check tools and fonts
  node telop.mjs styles                               型の一覧 / list styles, animations and sounds
  node telop.mjs catalog -o catalog.png [--lang en]   型の見本の絵 / picture of every style
  node telop.mjs from-whisper in.json|in.srt -o script.json [--max 14] [--lang en]
                                                      字幕から台本の下書き / draft a script from subtitles
  node telop.mjs snap   video.mp4 script.json [-o new.json]  t を声の出だしに合わせる / snap t to speech onsets
  node telop.mjs hear   video.mp4 words.json -o hear   聞き違いを疑う台詞の表と、その区間の音 / doubtful lines with audio clips
  node telop.mjs onsets video.mp4                     声の出だしの一覧 / list speech onsets
  node telop.mjs check  video.mp4 script.json         点検の表 / check table (exit 1 on FAIL). --fast: 読みやすさを測らない
  node telop.mjs fix    video.mp4 script.json         背景で読めない字に縁・下敷きを足す / add outlines or plates where the footage swallows text
  node telop.mjs verify video.mp4 out.mp4             声・長さ・大きさが変わっていないか / is the original audio and picture size intact
  node telop.mjs sheet  video.mp4 script.json -o dir  各テロップの静止画 / stills of every telop to look at
  node telop.mjs render video.mp4 script.json -o out.mp4
                                                      テロップと効果音を付けた mp4 / final mp4 with telops and sound effects
  node telop.mjs overlay video.mp4 script.json -o telop.mov
                                                      透明のテロップだけ(編集ソフト用 ProRes 4444) / alpha-only overlay for editors
  node telop.mjs hash   video.mp4 script.json         全コマの指紋(2 回同じなら再現できている) / digest of all frames (same twice = repeatable)
  node telop.mjs sfx all -o dir                       効果音を WAV で出す / write the synthesized sounds as WAV

共通 / common:  --lang ja|en   --font-dir <字体のフォルダ>   --size 1920x1080 --duration 30 (動画なしで点検するとき / check without a video)
render:        --no-sfx  --no-fx(寄り・揺れ・集中線なし)  --sfx-gain 0.5  --crf 18  --from 秒 --to 秒  --force (FAIL でも書き出す / render despite FAIL)
sheet:         --debug (安全な範囲と顔の四角を重ねる / draw safe area and face boxes)
`

// ── 画面を開いて台本を読み込む / open the page and load the script ──
async function open(script, o, video) {
  let W, H, duration, fps = 30, fpsStr = '30', audio = false, frames = 0
  if (video) { const p = await probe(video); ({ w: W, h: H, duration, fps, fpsStr, audio } = p); frames = p.frames }
  else { const m = /^(\d+)x(\d+)$/.exec(o.size || (script.size ? script.size.join('x') : '1920x1080')); if (!m) stop('--size は 1920x1080 の形で / use --size 1920x1080'); W = +m[1]; H = +m[2]; duration = +(o.duration || script.duration || Math.max(1, ...(script.telops || []).map(t => (t.end ?? (t.t ?? 0) + 3)))) }
  if (script.fps && !video) { fps = +script.fps; fpsStr = String(script.fps) }
  const scale = o._scale || Math.min(W, H) / 1080, cw = Math.round(W / scale), ch = Math.round(H / scale)
  const frameDir = tempDir('variety-telop-f-')
  const fontDir = o['font-dir'] ? path.resolve(o['font-dir']) : (script.fontDir ? path.resolve(script.fontDir) : null)
  const srv = await serve({ fontDir, frameDir })
  let page, faces = facesOf(script, H > W * 1.1 ? "portrait" : "landscape")
  try {
    page = await openPage(`${srv.url}/p/index.html`, { w: cw, h: ch, scale })
    const lang = o.lang || script.lang || 'ja'
    const opt = { lang, width: cw, height: ch, duration, fonts: script.fonts || null, fontFaces: fontFaces(fontDir, srv.url), faces }
    const info = await page.run(`Telop.init(${JSON.stringify(script)}, ${JSON.stringify(opt)})`)
    if (page.errs.length) stop('画面のエラー / page errors:\n' + page.errs.join('\n'))
    const close = async () => { await page.close(); srv.close(); dropDir(frameDir) }
    return { page, info, srv, frameDir, close, W, H, cw, ch, scale, duration, fps, fpsStr, audio, lang, frames }
  } catch (e) { if (page) await page.close(); srv.close(); dropDir(frameDir); throw e }
}
const facesOf = (script, orient) => { const f = script.faces; return Array.isArray(f) ? f : (f && f[orient]) || [] }

async function runCheck(ctx, script, video, o = {}) {
  let on = null, note = null
  if (video && ctx.audio) { const r = await onsets(video); if (r.flat || !r.list.length) note = '声の出だしが見つからない(BGM だけ・無音など) / no clear speech onsets found'; else on = r.list }
  else note = video ? '動画に音がない / the video has no audio' : '動画を渡していない / no video given'
  const read = video && !o.fast ? await legible(ctx, video) : null
  const res = check(ctx.info, { read, faces: facesOf(script, ctx.info.stage.orient), onsets: on, audioNote: note })
  return res
}

// ── 命令 / commands ──
const cmd = {
  async doctor(o) {
    const rows = []
    const nodeOk = +process.versions.node.split('.')[0] >= 22
    rows.push(['Node 22+', nodeOk ? 'OK' : 'NG', process.versions.node])
    for (const t of ['ffmpeg', 'ffprobe']) { const r = spawnSync(t, ['-version']); rows.push([t, r.status === 0 ? 'OK' : 'NG', r.status === 0 ? r.stdout.toString().split('\n')[0].slice(0, 40) : 'brew install ffmpeg / winget install Gyan.FFmpeg']) }
    const ch = findChrome(); rows.push(['Chrome', ch ? 'OK' : 'NG', ch || 'https://www.google.com/chrome/ (または CHROME_PATH / or set CHROME_PATH)'])
    console.log(rows.map(r => `${r[1] === 'OK' ? '○' : '×'} ${r[0].padEnd(9)} ${r[2]}`).join('\n'))
    if (rows.some(r => r[1] !== 'OK')) { process.exitCode = 1; return }
    await cmd.fonts(o)
  },
  async fonts(o) {
    const ctx = await open({ telops: [] }, { ...o, size: '1920x1080', duration: 1 })
    try {
      const R = DATA.FONT_ROLES, all = [...new Set(Object.values(R).flatMap(r => [...r.ja, ...r.en]))].filter(f => !/^(serif|sans-serif)$/.test(f))
      const have = Object.fromEntries(await ctx.page.run(`Telop.fontCheck(${JSON.stringify(all)})`))
      console.log('\n字体の役と、いま使われる字体 / font roles and the family that will be used (○ = 入っている / installed)')
      for (const [role, r] of Object.entries(R)) { const ja = r.ja.find(f => have[f]) || '(既定 / default)', en = r.en.find(f => have[f]) || '(既定 / default)'; console.log(`  ${role.padEnd(7)} ja: ${ja}   en: ${en}`); console.log('          ' + [...r.ja, ...r.en].filter(f => !/^(serif|sans-serif)$/.test(f)).map(f => (have[f] ? '○' : '・') + f).join('  ')) }
      console.log(`\n無料の字体(SIL OFL)を足すと番組らしくなる。使う人が自分で選んで取る(このスキルは字体を配らない・自動で取らない)。
Free OFL fonts make it look closer to TV. The user picks and downloads them; this skill never ships or auto-downloads fonts.
  Dela Gothic One / M PLUS Rounded 1c / RocknRoll One / Shippori Mincho B1 / Noto Sans JP / Anton / Bangers  → https://fonts.google.com/
  取った .ttf を 1 つのフォルダに入れ、--font-dir <フォルダ> を付ける(パソコンに入れなくてよい) / put the .ttf files in one folder and pass --font-dir`)
    } finally { await ctx.close() }
  },
  async styles() {
    const S = DATA.STYLES
    console.log('| style | 日本語 | English | 出方 in | 間 loop | 消え方 out | 飾り deco | 音 sfx |\n|---|---|---|---|---|---|---|---|')
    for (const [k, s] of Object.entries(S)) console.log(`| ${k} | ${s.ja} | ${s.en} | ${s.in || '-'} | ${s.loop || '-'} | ${s.out || '-'} | ${s.deco || '-'} | ${s.sfx || '-'} |`)
    for (const [k, s] of Object.entries(DATA.BOX_TYPES)) console.log(`| type: ${k} | ${s.ja} | ${s.en} | ${s.in} | - | ${s.out} | - | ${s.sfx || '-'} |`)
    console.log(`\n型 ${Object.keys(S).length} + 箱 ${Object.keys(DATA.BOX_TYPES).length} 種類 / ${Object.keys(S).length} text styles + ${Object.keys(DATA.BOX_TYPES).length} box types`)
    console.log('in:   ban pop pop-s boyon hop fly drop yukkuri yukkuri-down wipe type slide-l slide-r tilt stretch stamp fade zoom cut')
    console.log('loop: purupuru shake-decay sway wave float tremble wiggle shine bounce pulse droop')
    console.log('out:  cut fade pop-out slide-out')
    console.log('sfx:  ' + SFX_NAMES.join(' '))
    console.log('fx:   zoom shake lines flash dark gloom rays kira board')
  },
  async catalog(o) {
    const lang = o.lang || 'ja', out = o.out || 'catalog.png'
    const SAMPLE = { normal: ['今日はプリンを作ります', 'Today we make pudding'], tsukkomi: ['なんでやねん!', 'Why though?!'], 'tsukkomi-big': ['*バケツ*て!', 'A *BUCKET*?!'], quick: ['いや聞けよ', 'Hey, listen'], boke: ['おいしいからセーフ', 'Tasty, so it counts'], odoroki: ['えっ、*立った*!?', 'Wait, it *stands*?!'], ikari: ['ふざけるな!', 'Are you kidding!'], yorokobi: ['やったー!', 'We did it!'], kanashimi: ['崩れた…', 'It fell...'], kowai: ['うしろに誰かいる', 'Someone is behind you'], kaisetsu: ['プリンは*83℃*で固まる', 'Custard sets at *83°C*'], kokoro: ['嫌な予感しかしない', 'I have a bad feeling'], gimon: ['なんでバケツ', 'Why a bucket'], shout: ['うわあああ!', 'AAAAAH!'], hisohiso: ['ここだけの話…', 'Between you and me...'], tere: ['ほめすぎです', 'Oh, stop it'], doya: ['計算通り', 'As planned'], gaan: ['そんなバカな', 'No way...'], narration: ['その時、事件は起きた', 'And then it happened'], kandou: ['ありがとう', 'Thank you'], wara: ['わははは!', 'HAHAHA!'], ketsuron: ['結論:*3秒*は立つ', 'Verdict: stands *3 s*'], 'sfx-don': ['ドーン', 'BOOM'], 'sfx-puru': ['ぷるぷる', 'wobble'], 'sfx-zun': ['ズーン', 'gloom'], caption: ['※個人の感想です', '*Personal opinion'] }
    const names = Object.keys(DATA.STYLES), cols = 3, rows = Math.ceil(names.length / cols), W = 2560, H = Math.round(rows * 250 + 300)
    const telops = names.map((k, i) => ({ style: k, text: SAMPLE[k] ? SAMPLE[k][0] : k, text_en: SAMPLE[k] ? SAMPLE[k][1] : k, at: [(i % cols + .5) / cols, (Math.floor(i / cols) * 250 + 150) / H], t: 0, end: 10, size: k === 'caption' ? 1.9 : Math.min(.95, 1 / (DATA.STYLES[k].size || 1)), lines: 1, maxWidth: .31, stack: false, fx: null }))
    names.forEach((k, i) => telops.push({ style: 'caption', text: `${k}(${DATA.STYLES[k].ja})`, text_en: `${k} (${DATA.STYLES[k].en})`, at: [(i % cols + .5) / cols, (Math.floor(i / cols) * 250 + 262) / H], t: 0, end: 10, size: .95, lines: 1, maxWidth: .32, stack: false }))
    const y0 = (rows * 250 + 110) / H
    telops.push({ type: 'title', label: '検証', label_en: 'TEST', text: '見出し title', text_en: 'Corner title', at: [.14, y0], t: 0, end: 10 }, { type: 'side', label: 'このあと', label_en: 'COMING UP', text: '*衝撃*の結末 side', text_en: 'A *shocking* end', at: [.39, y0], t: 0, end: 10 }, { type: 'name', role: '司会 name', role_en: 'Host', name: 'モチ', name_en: 'Mochi', at: [.62, y0], t: 0, end: 10 }, { type: 'wipe', label: 'ワイプ wipe', label_en: 'Wipe frame', at: [.86, y0], t: 0, end: 10, width: .1, src: [0, 0, .4, .3] })
    const ctx = await open({ telops, safe: [0, 0, 0, 0], unit: 104 }, { ...o, size: `${W}x${H}`, duration: 10, lang, _scale: 1 })
    try {
      await ctx.page.run(`document.getElementById('stage').style.background = 'linear-gradient(160deg,#6fb3d2 0%,#3d7ea6 48%,#d9a85a 48.2%,#b97f35 100%)'; Telop.seek(8)`)
      fs.writeFileSync(out, await ctx.page.shot('png')); console.log(`${out} (${names.length} 型 + 箱 4 種類 / styles + 4 box types)`)
    } finally { await ctx.close() }
  },
  async 'from-whisper'(o) {
    const src = o._[0] || stop('入力のファイルを書く / give an input file (.json .srt .vtt)')
    const script = fromWhisper(fs.readFileSync(src, 'utf8'), { max: o.max ? +o.max : null, lang: o.lang || null, portrait: !!o.portrait })
    const out = o.out || src.replace(/\.[^.]+$/, '') + '.telop.json'
    fs.writeFileSync(out, JSON.stringify(script, null, 2) + '\n')
    const kinds = {}; for (const t of script.telops) kinds[t.style] = (kinds[t.style] || 0) + 1
    console.log(`${out}: ${script.telops.length} 本 / telops. 型の内訳 / styles: ${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(', ')}`)
    console.log('型は言葉からの当て推量。動画の中身に合わせて、AI が読んで直すこと / styles are guessed from the words; review and fix them against the footage')
  },
  async check(o) {
    const { video, script } = inputs(o)
    const ctx = await open(script, o, video)
    try {
      const res = await runCheck(ctx, script, video, o)
      console.log(table(res, ctx.info))
      console.log(`字体 / fonts: ${Object.entries(ctx.info.fonts).map(([k, v]) => `${k}=${v}`).join(', ')}`)
      if (o.json) fs.writeFileSync(o.json, JSON.stringify({ ...res, info: ctx.info }, null, 2))
      if (!res.ok) process.exitCode = 1
    } finally { await ctx.close() }
  },
  async snap(o) { // 声の出だしに t を合わせる / move each spoken telop's t onto the nearest speech onset
    const { video, script, sfile } = inputs(o); if (!video) stop('動画を書く / give a video file')
    const r = await onsets(video); if (r.flat || !r.list.length) stop('声の出だしが見つからない(BGM だけ・無音など)。手で合わせる / no clear speech onsets; adjust by hand')
    const max = +(o.max || .9); let n = 0
    const talk = script.telops.filter(t => { const st = t.style || DATA.EMOTIONS[t.emotion] || 'normal'; return !(t.type && DATA.BOX_TYPES[t.type]) && !NO_VOICE.has(st) && !st.startsWith('sfx-') && t.t != null }).sort((a, b) => a.t - b.t)
    const got = snapTimes(talk.map(t => t.t), r.list, r.gaps, max) // 台詞の順番を守り、1 つの出だしは 1 つの台詞だけが使う / keep line order; one onset per line
    talk.forEach((t, i) => {
      const best = got[i]; if (best === null) { console.log(`${fmt(t.t)} のまま / kept  ${(t.text || t.text_en || '').slice(0, 20)}(合う声の出だしがない。近くの出だし / onsets nearby: ${r.list.filter(x => Math.abs(x - t.t) < 2).map(x => fmt(x)).join(' ') || '-'})`); return }
      const d = best - t.t; if (Math.abs(d) < .03) return
      console.log(`${fmt(t.t)} → ${fmt(best)} (${d > 0 ? '+' : ''}${fmt(d)})  ${(t.text || t.text_en || '').slice(0, 20)}`)
      t.t = +best.toFixed(2); n++ // end は動かさない(声の終わりは変わらないので) / keep "end" where it is
    })
    const out = o.out || sfile; fs.writeFileSync(out, JSON.stringify(script, null, 2) + '\n'); console.log(`${n} 本を動かした / moved → ${out}`)
  },
  async onsets(o) { // 声の出だしの一覧。手で t を決めるときに見る / list speech onsets for setting t by hand
    const v = o._[0] || stop('動画を書く / give a video file'), r = await onsets(v); if (r.flat || !r.list.length) stop('声の出だしが見つからない(BGM だけ・無音など) / no clear speech onsets')
    console.log('| 出だし onset | 直前の静けさ / silence before | |\n|---|---|---|'); r.list.forEach((t, i) => console.log(`| ${fmt(t)} | ${r.gaps[i] >= 9 ? '-' : fmt(r.gaps[i])} | ${r.gaps[i] >= .3 ? '台詞の始まりらしい / likely a new line' : '台詞の途中の息つぎかも / maybe a breath'} |`))
  },
  async fix(o) { // 背景で読めないテロップに、縁か下敷きを足す / add an outline or a plate to telops the background swallows
    const { video, script, sfile } = inputs(o); if (!video) stop('動画を書く / give a video file')
    let only = null
    for (const step of ['edge', 'plate', null]) {
      const ctx = await open(script, o, video)
      try {
        const bad = (await legible(ctx, video, only)).filter(r => check.unreadable(r)); if (!bad.length) { console.log(only ? '全部読めるようになった / all readable now' : '読みにくいテロップはない / nothing to fix'); break }
        if (!step) { console.log(`まだ読みにくい / still weak: ${bad.map(b => ctx.info.items.find(i => i.i === b.i).text).join('、')} → at か style を変える / move it or change its style`); break }
        only = bad.map(b => b.i)
        for (const b of bad) { const it = ctx.info.items.find(i => i.i === b.i), raw = script.telops[it.src0]; raw[step] = step === 'edge' ? .06 : 'dark'; console.log(`「${it.text}」 差 ${b.diff}・分かれ方 ${b.sep} → ${step} を足した / added ${step}`) }
      } finally { await ctx.close() }
    }
    const out = o.out || sfile; fs.writeFileSync(out, JSON.stringify(script, null, 2) + '\n'); console.log('→ ' + out)
  },
  async hear(o) { await hear(o, inputs) },
  async verify(o) { const r = await verify(o._[0], o._[1], null); console.log(r.text); if (!r.ok) process.exitCode = 1 },
  async sheet(o) {
    const { video, script } = inputs(o); const dir = o.out || 'sheet'; fs.mkdirSync(dir, { recursive: true })
    for (const f of fs.readdirSync(dir)) if (/^(t\d{3}_.*|sheet_\d+)\.jpg$/.test(f)) fs.rmSync(path.join(dir, f))
    const ctx = await open(script, o, video)
    try {
      const faces = facesOf(script, ctx.info.stage.orient)
      const times = [...new Set(ctx.info.items.map(it => Math.round(Math.min(it.start + it.inDur + .12, Math.max(it.start, it.end - it.outDur - .04)) * 100) / 100))].sort((a, b) => a - b)
      let n = 0
      for (const t of times) {
        if (video) { const f = path.join(ctx.frameDir, 'bg.jpg'); await run('ffmpeg', ['-v', 'error', '-y', '-ss', String(Math.max(0, t)), '-i', video, '-frames:v', '1', '-q:v', '3', f]); await ctx.page.run(`Telop.background(${JSON.stringify(`${ctx.srv.url}/t/bg.jpg?${n}`)})`) }
        else await ctx.page.run(`document.getElementById('stage').style.background = '#4a6f8a'`)
        if (o.debug) { const fs2 = faces.filter(f => !f.t || (f.t[0] <= t && t < f.t[1])).map(f => f.rect.map((v, i) => v <= 1 ? v * (i % 2 ? ctx.ch : ctx.cw) : v)); await ctx.page.run(`Telop.debug(true, ${JSON.stringify(fs2)})`) }
        await ctx.page.run(`Telop.seek(${t})`)
        const name = `t${String(++n).padStart(3, '0')}_${fmt(t, 2)}s.jpg`
        fs.writeFileSync(path.join(dir, name), await ctx.page.shot('jpeg'))
      }
      // 9 枚ずつ 1 枚にまとめる / 3x3 contact sheets
      const tmp = tempDir('variety-telop-s-'); fs.readdirSync(dir).filter(f => /^t\d{3}_/.test(f)).sort().forEach((f, i) => fs.copyFileSync(path.join(dir, f), path.join(tmp, `${String(i).padStart(3, '0')}.jpg`)))
      const cw = ctx.W >= ctx.H ? 640 : 360
      for (let i = 0, k = 1; i < n; i += 9, k++) await run('ffmpeg', ['-v', 'error', '-y', '-start_number', String(i), '-i', path.join(tmp, '%03d.jpg'), '-frames:v', '1', '-vf', `scale=${cw}:-2,tile=${ctx.W >= ctx.H ? '3x3' : '5x2'}:padding=6:margin=6:color=0x202020`, '-q:v', '3', path.join(dir, `sheet_${k}.jpg`)])
      dropDir(tmp)
      console.log(`${dir}/: ${n} 枚(t001_… が 1 枚ずつ、sheet_N.jpg がまとめ) / ${n} stills and contact sheets. 自分の目で見ること / open and look at them`)
    } finally { await ctx.close() }
  },
  async render(o) { await renderVideo(o, false) },
  async hash(o) { await renderVideo(o, 'hash') },
  async overlay(o) { await renderVideo(o, true) },
  async sfx(o) {
    const which = o._[0] || 'all', dir = o.out || '.'
    const list = which === 'all' ? SFX_NAMES : [which]; if (!list.every(n => SFX[n])) stop(`その音はない / unknown sound. ${SFX_NAMES.join(' ')}`)
    fs.mkdirSync(dir, { recursive: true })
    for (const n of list) { const w = SFX[n](); const m = new Float32Array(w.length); for (let i = 0; i < w.length; i++) m[i] = Math.tanh(w[i] * .6); fs.writeFileSync(path.join(dir, `${n}.wav`), wav(m)) }
    console.log(`${list.length} 個 / sounds → ${dir}`)
  }
}

function inputs(o) {
  let video = null, sfile = null
  for (const a of o._) { if (/\.json$/i.test(a)) sfile = a; else video = a }
  if (!sfile) stop('台本(.json)を書く / give a script .json')
  const script = readJson(sfile)
  if (!Array.isArray(script.telops)) stop('台本に telops の配列がない / the script needs a "telops" array')
  if (o['no-fx']) script.telops.forEach(t => { t.fx = null })
  return { video, script, sfile }
}

async function renderVideo(o, alphaOnly) {
  const { video, script } = inputs(o)
  const hashOnly = alphaOnly === 'hash'; if (hashOnly) alphaOnly = true
  if (!video && !alphaOnly) stop('動画を書く / give a video file')
  const out = o.out || (alphaOnly ? 'telop.mov' : 'out.mp4')
  const ctx = await open(script, o, video)
  let ff = null
  try {
    const res = await runCheck(ctx, script, video, o)
    log(table(res, ctx.info))
    if (!res.ok && !o.force) stop('点検に FAIL がある。直してからもう一度(そのまま出すなら --force) / the check has FAILs. Fix them, or pass --force')
    const from = +(o.from || 0), to = Math.min(ctx.duration, +(o.to || ctx.duration)), dur = to - from, fps = ctx.fps, N = Math.max(1, ctx.frames && !from && to >= ctx.duration ? ctx.frames : Math.round(dur * fps))
    const items = ctx.info.items, S = ctx.scale
    // 効果音 / sound effects
    const ev = o['no-sfx'] ? [] : items.filter(it => it.sfx && it.start >= from - .01 && it.start < to).map(it => ({ t: it.start - from, name: it.sfx, gain: it.type === 'text' && it.style.startsWith('sfx-') ? 1.1 : 1 }))
    const bad = ev.filter(e => !SFX[e.name]); if (bad.length) stop(`その効果音はない / unknown sfx: ${[...new Set(bad.map(b => b.name))].join(', ')}(使えるのは / available: ${SFX_NAMES.join(' ')})`)
    const sfxFile = ev.length && !alphaOnly ? path.join(ctx.frameDir, 'sfx.wav') : null
    if (sfxFile) fs.writeFileSync(sfxFile, wav(ctx.audio ? await fitSfx(video, from, dur, mixTrack(ev, dur, +(o['sfx-gain'] || .5))) : mixTrack(ev, dur, +(o['sfx-gain'] || .5))))
    const A = ctx.audio && !alphaOnly ? await layoutOf(video) : null, cams = o['no-fx'] ? [] : ctx.info.cams.filter(c => c.b > from && c.a < to), grades = o['no-fx'] ? [] : ctx.info.grades.filter(c => c.b > from && c.a < to)
    // ffmpeg の組み立て / build the ffmpeg command
    const a = ['-v', 'error', '-y']
    if (!alphaOnly) { if (from > 0) a.push('-ss', String(from)); a.push('-t', String(dur), '-i', video) }
    a.push('-f', 'image2pipe', '-framerate', ctx.fpsStr, '-c:v', 'png', '-i', '-')
    if (sfxFile) a.push('-i', sfxFile)
    const replays = alphaOnly ? [] : items.filter(it => it.type === 'wipe' && it.hole && it.replay != null); let inN = sfxFile ? 3 : 2
    for (const w of replays) { w.input = inN++; a.push('-ss', fmt(w.replay, 3), '-t', fmt(w.end - w.start, 3), '-i', video) } // 別の時刻の映像をワイプで見せ直す / replay footage from another moment
    if (alphaOnly) a.push('-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0', out)
    else {
      const wipes = items.filter(it => it.type === 'wipe' && it.hole && it.src && it.end > from && it.start < to), live = wipes.filter(w => w.input == null), f = []
      let cur = '0:v'
      const eff = [...CAM.filter(cams.map(c => ({ ...c, x: c.x * S, y: c.y * S, amp: c.amp * S })), ctx.W, ctx.H, fps, from), ...grades.map(g => `${g.blur ? `gblur=sigma=${fmt(g.blur * S)}` : `hue=s=${g.s}`}:enable='between(t,${fmt(g.a - from, 3)},${fmt(g.b - from - .001, 3)})'`)]
      if (live.length) { f.push(`[0:v]split=${live.length + 1}[b0]${live.map(w => `[ws${wipes.indexOf(w)}]`).join('')}`); cur = 'b0' }
      if (eff.length) { f.push(`[${cur}]${eff.join(',')}[fx]`); cur = 'fx' }
      wipes.forEach((w, i) => {
        const e = v => Math.max(2, Math.round(v * S / 2) * 2), [sx, sy, sw, sh] = w.src.map(v => Math.round(v * S)), hw = e(w.hole[2]), hh = e(w.hole[3]), t0 = w.start + w.inDur * .55 - from, t1 = w.end - w.outDur - from
        f.push(`${w.input != null ? `[${w.input}:v]setpts=PTS-STARTPTS+${fmt(w.start - from, 3)}/TB,` : `[ws${i}]`}crop=${Math.min(sw, ctx.W - sx)}:${Math.min(sh, ctx.H - sy)}:${sx}:${sy},scale=${hw}:${hh}:force_original_aspect_ratio=increase,crop=${hw}:${hh},setsar=1[wc${i}]`, `[${cur}][wc${i}]overlay=${Math.round(w.hole[0] * S)}:${Math.round(w.hole[1] * S)}:enable='between(t,${fmt(t0, 3)},${fmt(t1, 3)})'[b${i + 1}]`); cur = `b${i + 1}`
      })
      f.push(`[1:v]format=rgba,scale=${ctx.W}:${ctx.H}[ov]`, `[${cur}][ov]overlay=0:0:format=auto:eof_action=pass,format=yuv420p[v]`)
      if (sfxFile && ctx.audio) f.push(`[0:a]aformat=sample_fmts=fltp:sample_rates=${A.rate}:channel_layouts=${A.layout}[voice]`, `[2:a]aresample=${A.rate},pan=${A.layout}|${A.names.map(n => `${n}=${n === 'LFE' ? 0 : 1}*c0`).join('|')},aformat=sample_fmts=fltp[se]`, `[voice][se]amix=inputs=2:normalize=0:duration=first[a]`) // 元と同じチャンネル数のまま足す(モノラルに混ぜない) / keep the source channel layout
      a.push('-filter_complex', f.join(';'), '-map', '[v]')
      if (sfxFile && ctx.audio) a.push('-map', '[a]', '-c:a', 'aac', '-b:a', '256k')
      else if (sfxFile) a.push('-map', '2:a', '-c:a', 'aac', '-b:a', '192k', '-shortest')
      else if (ctx.audio) a.push('-map', '0:a', ...(from > 0 || to < ctx.duration ? ['-c:a', 'aac', '-b:a', '256k'] : ['-c:a', 'copy']))
      a.push('-c:v', 'libx264', '-preset', 'medium', '-crf', String(o.crf || 18), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-t', String(dur), out)
    }
    if (hashOnly) { // 書き出さずに、全部のコマの指紋だけを出す(2 回動かして同じなら、絵は毎回同じ) / digest of every frame, to prove renders repeat exactly
      const { createHash } = await import('node:crypto'); const all = createHash('sha256'); let lastSig = null, last = null, drawn = 0
      for (let i = 0; i < N; i++) { const sig = await ctx.page.run(`Telop.seek(${(from + i / fps).toFixed(5)})`); if (sig !== lastSig || !last) { const png = await ctx.page.shot('png'); if (o.dump && String(o.frames || '').split(',').includes(String(i))) fs.writeFileSync(path.join(o.dump, `${i}.png`), png); last = createHash('sha256').update(png).digest('hex'); lastSig = sig; drawn++ } all.update(last); if (o.list) console.log(i, last.slice(0, 12)) }
      console.log(JSON.stringify({ frames: N, drawn, sha256: all.digest('hex') })); return
    }
    ff = spawn('ffmpeg', a, { stdio: ['pipe', 'ignore', 'pipe'] })
    let err = ''; ff.stderr.on('data', d => { err = (err + d).slice(-3000) })
    const done = new Promise((ok, ng) => { ff.on('close', c => c === 0 ? ok() : ng(new Error('ffmpeg が失敗しました / ffmpeg failed\n' + err))); ff.on('error', e => ng(e.code === 'ENOENT' ? new Stop('ffmpeg が見つかりません / ffmpeg not found') : e)) })
    ff.stdin.on('error', () => {})
    // 1 コマずつ、決まった時刻を描いて渡す(同じ絵は使い回す) / draw each frame at its exact time; identical frames are reused
    let last = null, lastSig = null, drawn = 0; const t0 = Date.now()
    for (let i = 0; i < N; i++) {
      const t = from + i / fps, sig = await ctx.page.run(`Telop.seek(${t.toFixed(5)})`)
      if (sig !== lastSig || !last) { last = await ctx.page.shot('png'); lastSig = sig; drawn++ }
      if (!ff.stdin.write(last)) await Promise.race([new Promise(r => ff.stdin.once('drain', r)), done])
      if (ff.exitCode !== null) break
      if (i % Math.round(fps * 5) === 0 && i) log(`  ${fmt(i / fps, 0)} / ${fmt(dur, 0)} 秒 (${Math.round((Date.now() - t0) / 1000)} s)`)
    }
    ff.stdin.end(); await done
    if (ctx.page.errs.length) stop('画面のエラー / page errors:\n' + ctx.page.errs.join('\n'))
    const size = fs.statSync(out).size
    if (!alphaOnly) { const v = await verify(video, out, { from, dur, quiet: ev.map(e => [e.t, e.t + 1.4]) }); log(v.text); if (!v.ok) process.exitCode = 1 }
    console.log(JSON.stringify({ out, seconds: +fmt(dur), frames: N, drawn, reused: N - drawn, fps: +fmt(fps, 3), size: `${ctx.W}x${ctx.H}`, lang: ctx.lang, telops: items.length, sfx: ev.length, wipes: alphaOnly ? 0 : items.filter(i => i.type === 'wipe').length, mb: +fmt(size / 1e6), render_sec: Math.round((Date.now() - t0) / 1000), check: { fail: res.fail, warn: res.warn }, fonts: ctx.info.fonts }))
  } catch (e) { if (ff && ff.exitCode === null) try { ff.kill('SIGKILL') } catch {} throw e } finally { await ctx.close() }
}

const o = args(process.argv.slice(3), ['no-sfx', 'no-fx', 'fast', 'force', 'debug', 'portrait'])
const name = process.argv[2]
if (!name || name === 'help' || name === '--help' || !cmd[name]) { console.log(HELP); process.exit(name && name !== 'help' && name !== '--help' ? 1 : 0) }
cmd[name](o).catch(e => { if (e instanceof Stop) { log('× ' + e.message); process.exit(2) } log(e.stack || String(e)); process.exit(1) })
