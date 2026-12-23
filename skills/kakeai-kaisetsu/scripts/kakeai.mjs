#!/usr/bin/env node
// 掛け合い解説動画を作る。使い方: node kakeai.mjs <命令> <台本.json> [--out フォルダ] …(くわしくは SKILL.md)
import { fs, path, tempDir, dropDir, Stop, stop, log, readJson, writeJson, has, ff, probe, findChrome, SKILL, spawnSync } from './lib/util.mjs'
import { check, timeline, loadCast, plain } from './lib/script.mjs'
import { makeVoices, irodoriPython, VV } from './lib/voice.mjs'
import { serve, openPage } from './lib/browser.mjs'
import { makeAudio, renderVideo, mux, FPS } from './lib/render.mjs'
import { layoutCheck, soundCheck, fileCheck, report } from './lib/check.mjs'

const argv = process.argv.slice(2), opt = {}, pos = []
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true } else pos.push(argv[i])
const [cmd, target] = pos

function lint(quiet) {
  const S = check(target || stop('台本の JSON を指定してください'), { engine: opt.engine })
  for (const w of S.warns) log('  注意 ' + w)
  if (S.errs.length) stop(`台本に直す所が ${S.errs.length} 個あります:\n` + S.errs.map(e => '  × ' + e).join('\n'))
  if (!quiet) log(`台本の検査 合格(${S.lines.length} 台詞・${S.chapters.length} 章・図 ${Object.keys(S.figs).length} 枚${S.warns.length ? `・注意 ${S.warns.length}` : ''})`); return S
}
async function screen(S, out) {
  const TL = timeline(S, null), R = await withPage(S, TL, pg => layoutCheck(pg, S, TL)); if (R.every(r => r.ok)) return log(`画面の点検 合格(声を作る前。${TL.lines.length} 台詞)`)
  report(R, path.join(out, 'check.json'), '声を作る前の画面の点検'); stop('画面の点検で不合格の所があります。声はまだ作っていません。上の × を台本で直してから、もう一度実行してください')
}
async function prepare(S, { voice = true } = {}) {
  const out = path.resolve(opt.out || target.replace(/\.json$/i, '') + '_out'); fs.mkdirSync(out, { recursive: true }); if (voice && !opt.nocheck) await screen(S, out)
  const voices = S.engine === 'none' || !voice ? null : await makeVoices(S.lines.map((l, i) => { const t = plain(l.speak || l.text); return { i, who: l.who, text: t, say: l.say, read: t, tag: l.tag, style: l.style, seed: l.seed, q: l.q } }), S.cast, S.engine, path.join(out, 'voice'))
  const TL = timeline(S, voices); writeJson(path.join(out, 'build.json'), TL); return { out, voices, TL }
}
const withPage = async (S, TL, f) => { const sv = await serve(S.files, () => TL); let pg; try { pg = await openPage(sv.url + '/p/index.html'); return await f(pg, sv) } finally { await pg?.close(); sv.close() } }
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`

const CMD = {
  async doctor() {
    const FILES = 'SKILL.md examples/daihon.json player/blank.html player/chara.js player/chibi.js player/face.html player/figures.js player/icons.js player/index.html player/measure.js player/player.js player/scene.js player/spec.js player/style.css scripts/irodori_say.py scripts/kakeai.mjs scripts/lib/audio.mjs scripts/lib/browser.mjs scripts/lib/check.mjs scripts/lib/lip.mjs scripts/lib/render.mjs scripts/lib/script.mjs scripts/lib/util.mjs scripts/lib/voice.mjs'.split(' '), lost = FILES.filter(f => !fs.existsSync(path.join(SKILL, f)) || !fs.statSync(path.join(SKILL, f)).size)
    const R = [], add = (ok, n, m, need = true) => R.push([ok ? '○' : need ? '×' : '−', n, m])
    add(+process.versions.node.split('.')[0] >= 22, 'Node ' + process.version, '22 以上が要ります'); add(has('ffmpeg') && has('ffprobe'), 'ffmpeg・ffprobe', '動画と音の変換')
    add(!lost.length, `スキルのファイル ${FILES.length - lost.length}/${FILES.length} 個`, lost.length ? '足りない・空: ' + lost.join('、') : 'そろっている')
    const ch = findChrome(); add(!!ch, 'Chrome', ch || 'Google Chrome を入れるか CHROME_PATH を書く')
    const py = irodoriPython(); add(!!py, '声: Irodori-TTS', py || '環境変数 IRODORI_DIR にフォルダを書く(irodori を使うときだけ)', false)
    let vv = ''; try { vv = await (await fetch(VV() + '/version', { signal: AbortSignal.timeout(2000) })).json() } catch {} add(!!vv, '声: VOICEVOX', vv ? `起動中 ${vv}` : 'アプリが起動していない(voicevox を使うときだけ)', false)
    if (ch && !lost.length) { const sv = await serve([], () => ({})), p = await openPage(sv.url + '/p/blank.html'); const f = await p.run('FONT()'); await p.close(); sv.close(); add(f.ok, '日本語の太い文字', f.name) }
    for (const r of R) console.log(r.join('  ')); if (!py && !vv) console.log('→ 声が 1 つも使えません。SKILL.md の「声を入れる」を見てください')
    if (R.some(r => r[0] === '×') || (!py && !vv)) process.exitCode = 1
  },
  async new() {
    const d = path.resolve(target || 'kakeai'); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, 'daihon.json'); if (fs.existsSync(f)) stop(`もうあります: ${f}`)
    fs.copyFileSync(path.join(SKILL, 'examples/daihon.json'), f); console.log(`${f} を作りました。書き方の見本なので、題材に合わせて全部書きかえます`)
  },
  async lint() { const S = lint(), TL = timeline(S, null); for (const s of TL.scenes) if (S.figs[s.fig] && s.b - s.a > 15) log(`  注意 図「${s.fig}」が約 ${Math.round(s.b - s.a)} 秒出たままです(${fmt(s.a)}〜)。15 秒までに、別の図へ変えるのがおすすめです`)
    for (const s of TL.scenes) { const n = S.figs[s.fig]?.n, r = TL.reveal[s.fig] || []; if (n > 1 && r.length > 1) { const d = Math.min(s.b, r[1]) - Math.max(s.a, r[0]); if (d > 10) log(`  注意 図「${s.fig}」は 1 つ目だけの画面が約 ${Math.round(d)} 秒続きます。2 つ目を早めに出します`) } }
    console.log(`だいたい ${fmt(TL.dur)} の動画になります(${S.engine} の声の見込み。実際は 1 割ほど前後します)`) },
  async voice() { const S = lint(); const { TL, out } = await prepare(S); console.log(`声ができました。動画の長さは ${fmt(TL.dur)}。${path.join(out, 'voice')}`) },
  async face() {
    const errs = [], { cast, files } = loadCast({ cast: { A: target.startsWith('builtin:') ? target : path.resolve(target) } }, process.cwd(), (w, m) => errs.push(`  × ${w}: ${m}`)); if (errs.length) stop(errs.join('\n'))
    const out = path.resolve(opt.out || 'face_check'); fs.mkdirSync(out, { recursive: true }); const sv = await serve(files, () => ({ chara: cast.A })), pg = await openPage(sv.url + '/p/face.html', { h: cast.A.kind === 'png' ? 2170 : 1080 })
    try { for (const f of opt.pose ? [opt.pose] : cast.A.faces) { if (!cast.A.faces.includes(f)) stop(`表情「${f}」はありません: ${cast.A.faces.join('・')}`); const L = await pg.run(`show(${JSON.stringify(f)})`); const g = path.join(out, `${f}.png`); fs.writeFileSync(g, await pg.shot('png')); console.log(g + (L?.length ? '\n  白い所: ' + L.map((q, i) => `${i + 1}=[${q.x},${q.y}]`).join(' ') : '')) } } finally { await pg.close(); sv.close() }
  },
  async still() {
    const S = lint(true), { out, TL } = await prepare(S, { voice: !opt.novoice }), dir = path.join(out, 'stills'); fs.mkdirSync(dir, { recursive: true })
    const at = l => Math.min(l.b - 0.02, Math.max(l.a + (l.b - l.a) * 0.8, ...(l.i in TL.lines ? [l.a + 0.6] : []))), list = opt.t ? String(opt.t).split(',').map(t => [`t${t}`, +t]) : opt.line ? String(opt.line).split(',').map(n => { const l = TL.lines[n - 1] || stop(`台詞 ${n} はありません(1〜${TL.lines.length})`); return [`line${String(n).padStart(3, '0')}`, at(l)] }) : [...TL.cards.map(c => [`card_${c.kind}`, c.b - 0.5]), ...TL.chapters.filter(c => !c.opening).map(c => [`chapter${c.no}`, c.a + 1.1]), ...TL.lines.map(l => [`line${String(l.i + 1).padStart(3, '0')}`, at(l)])].sort((a, b) => a[1] - b[1])
    if (!opt.t && !opt.line) for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { recursive: true })
    const made = await withPage(S, TL, async pg => { const o = []; await pg.run('window.NOBLINK = true'); for (const [n, t] of list) { await pg.run(`seek(${t})`); const f = path.join(dir, n + '.png'); fs.writeFileSync(f, await pg.shot('png')); o.push(f) } return o })
    if (opt.novoice) { const R = await withPage(S, TL, pg => layoutCheck(pg, S, TL)); if (!report(R, path.join(out, 'check.json'), '画面の点検')) process.exitCode = 1 }
    const tsv = list.map(([n, t], k) => `${n}\t${t.toFixed(2)}\t${fmt(t)}` + (made.length > 6 ? `\tichiran${(k / 9 | 0) + 1}\t${k % 9 + 1}` : '')); fs.writeFileSync(path.join(dir, 'times.tsv'), (made.length > 6 ? '名前\t秒\t分:秒\t一覧\t何枚目\n' : '名前\t秒\t分:秒\n') + tsv.join('\n') + '\n')
    console.log('コマの秒(背景に切り出すときは ffmpeg -ss <秒>。一覧の何枚目は左上から右へ 1〜9)' + (opt.novoice ? '。--novoice の秒は声なしの仮の長さで、書き出した動画とずれる。動画から切り出す秒は声ありの still で見る' : '') + ':\n' + tsv.join('\n') + '\n→ ' + path.join(dir, 'times.tsv'))
    if (made.length > 6) { const sheets = []; for (let i = 0; i < made.length; i += 9) { const part = made.slice(i, i + 9), f = path.join(dir, `ichiran${i / 9 + 1}.jpg`); ff(['-v', 'error', ...part.flatMap(p => ['-i', p]), '-filter_complex', part.map((_, k) => `[${k}]scale=640:360[s${k}]`).join(';') + ';' + part.map((_, k) => `[s${k}]`).join('') + (part.length > 1 ? `xstack=inputs=${part.length}:layout=${part.map((_, k) => `${k % 3 * 640}_${(k / 3 | 0) * 360}`).join('|')}:fill=white` : 'null'), '-frames:v', '1', '-q:v', '2', f]); sheets.push(f) } console.log('一覧(9 枚ずつ):\n' + sheets.join('\n')) } else console.log(made.join('\n'))
  },
  async check() { const S = lint(), P = await prepare(S), R = await withPage(S, P.TL, pg => layoutCheck(pg, S, P.TL)); R.push(...soundCheck(S, P, await withPage(S, P.TL, pg => pg.run('mouthTrack()')))); if (!report(R, path.join(P.out, 'check.json'))) process.exitCode = 2 },
  async render() {
    const T0 = Date.now(), S = lint(), P = await prepare(S), { out, TL } = P, tv = Date.now(); log(`声と時間割 ${((tv - T0) / 1000).toFixed(0)} 秒。動画の長さ ${fmt(TL.dur)}`)
    const from = +(opt.from || 0), to = Math.min(TL.dur, +(opt.to || TL.dur)), tmp = tempDir('kakeai-r-'), file = path.join(out, opt.name ? String(opt.name) : 'video.mp4')
    if (!opt.nocheck) { const R = await withPage(S, TL, pg => layoutCheck(pg, S, TL)); R.push(...soundCheck(S, P, await withPage(S, TL, pg => pg.run('mouthTrack()')))); if (!report(R, path.join(out, 'check.json'))) stop('点検で不合格の所があるので、書き出していません。上の × を台本で直してから、もう一度実行してください') }
    const sv = await serve(S.files, () => TL)
    try {
      fs.rmSync(file, { force: true }); const audio = makeAudio(TL, S, P.voices, out), v = path.join(tmp, 'v.mp4'), r = await renderVideo(sv.url + '/p/index.html', TL.dur, v, { workers: Math.max(1, Math.min(8, +(opt.workers || 3))), from, to, tmp })
      const L = mux(v, audio, file, { from, dur: to - from }), total = (Date.now() - T0) / 1000
      let ok = true; if (!opt.nocheck) { const F = await fileCheck(sv.url + '/p/index.html', file, P, { from, to, L }); if (!report(F, path.join(out, 'check_video.json'), '動画ファイルの点検')) { ok = false; process.exitCode = 2 } }
      const cr = [...TL.credits, ...(TL.sources.length ? ['', '参考:', ...TL.sources.map(s => `${s.name} ${s.url || ''}`.trim())] : [])]; fs.writeFileSync(path.join(out, 'credits.txt'), cr.join('\n') + '\n')
      writeJson(path.join(out, 'render.json'), { file, sec: +(to - from).toFixed(2), frames: r.frames, workers: r.workers, voice_sec: (tv - T0) / 1000, capture_sec: +r.sec.toFixed(1), total_sec: +total.toFixed(1), lufs: L.lufs, peak: L.peak })
      console.log(`${ok ? `できました: ${file}` : `書き出しましたが、点検で不合格です(まだ渡さない): ${file}\n次にすること: 上の × を読む → 書かれたコマの絵を開いて見る → 同じ命令をもう一度実行する(声は使い回し)→ それでも × なら --workers 1 で実行する`}\n長さ ${fmt(to - from)}、音量 ${L.lufs} LUFS、かかった時間 ${fmt(total)}\n説明欄に貼るクレジット: ${path.join(out, 'credits.txt')}`)
    } finally { sv.close(); dropDir(tmp) }
  },
}
try { if (!CMD[cmd]) { console.log('使い方: node kakeai.mjs doctor | new <フォルダ> | lint | voice | face <キャラ.json> | still | check | render <台本.json> [--out フォルダ]'); process.exitCode = cmd ? 1 : 0 } else { if (!['doctor', 'new'].includes(cmd) && !target) stop('ファイルを指定してください'); await CMD[cmd]() } }
catch (e) { console.error(e instanceof Stop ? 'エラー: ' + e.message : 'エラー(想定外): ' + (process.env.DEBUG ? e.stack : e.message)); process.exitCode = 1 }
process.stderr.write('', () => process.stdout.write('', () => process.exit(process.exitCode ?? 0)))
