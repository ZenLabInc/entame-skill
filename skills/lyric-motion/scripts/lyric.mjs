#!/usr/bin/env node
// 曲と歌詞から、文字だけで見せるリリックビデオを作る。使い方は SKILL.md
import { fs, path, os, spawnSync, SKILL, HOME, Stop, stop, log, readJson, writeJson, has, findChrome, python, ff, tempDir } from './lib/util.mjs'
import { serve, openPage } from './lib/browser.mjs'
import { plan, repair, lint, pageData, WORLDS, LAYOUTS, ANIMS, TRANS } from './lib/plan.mjs'
import { renderVideo, mux } from './lib/render.mjs'
import { checkDesign, checkFile } from './lib/check.mjs'

const FONTS = { 'DelaGothicOne-Regular': 'delagothicone', 'ZenKakuGothicNew-Medium': 'zenkakugothicnew', 'ZenKakuGothicNew-Black': 'zenkakugothicnew', 'ShipporiMinchoB1-Medium': 'shipporiminchob1', 'ShipporiMinchoB1-ExtraBold': 'shipporiminchob1', 'Anton-Regular': 'anton', 'MochiyPopOne-Regular': 'mochiypopone', 'ZenMaruGothic-Medium': 'zenmarugothic', 'ZenMaruGothic-Black': 'zenmarugothic', 'ReggaeOne-Regular': 'reggaeone', 'PottaOne-Regular': 'pottaone' }
const fontFile = f => path.join(HOME, 'fonts', f + '.ttf'), SIZE = { yoko: { w: 1920, h: 1080 }, tate: { w: 1080, h: 1920 } }
const [cmd, ...rest] = process.argv.slice(2), pos = [], opt = {}; for (let i = 0; i < rest.length; i++) { const m = /^--(.+)$/.exec(rest[i]); if (!m) pos.push(rest[i]); else if (rest[i + 1] !== undefined && !rest[i + 1].startsWith('--')) opt[m[1]] = rest[++i]; else opt[m[1]] = true }
const sizes = () => opt.tate || opt.portrait ? ['tate'] : opt.both ? ['yoko', 'tate'] : ['yoko']
const run = (c, a, o = {}) => { const r = spawnSync(c, a, { stdio: 'inherit', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, ...o }); if (r.error) stop(`${c} が見つかりません`); if (r.status) stop(`${path.basename(c)} が失敗しました(上の表示を見てください)`) }
const load = d => { const dir = path.resolve(d || stop('作業フォルダを書いてください')); const T = readJson(path.join(dir, 'timing.json')), D = readJson(path.join(dir, 'design.json')); return { dir, T, D } }
const forSize = (D, k) => k === 'tate' ? { ...D, cuts: D.cuts.map(c => c.tate ? { ...c, ...c.tate, tate: undefined } : c) } : D
function mustLint(D, T) { const b = lint(D, T); if (b.length) stop('設計図(design.json)に直す所があります:\n  ' + b.join('\n  ')) }

function doctor() {
  let bad = 0; const L = (ok, n, fix) => { console.log(`${ok ? '○' : '×'} ${n}${ok ? '' : ' → ' + fix}`); if (!ok) bad++ }
  L(+process.versions.node.split('.')[0] >= 22, `Node ${process.versions.node}`, '22 以上にする(brew install node)'); L(has('ffmpeg'), 'ffmpeg', 'brew install ffmpeg'); L(!!findChrome(), 'Google Chrome', 'https://www.google.com/chrome/ から入れる'); L(process.platform === 'darwin' && process.arch === 'arm64', 'Apple シリコンの Mac', 'このスキルは Apple シリコンの Mac で確かめています(聞き取りに mlx を使うため、ほかでは動きません)')
  let py = null; try { py = python() } catch {} L(!!py && spawnSync(py, ['-c', 'import demucs, mlx_whisper, transformers, fugashi, unidic_lite']).status === 0, '音を調べる Python', 'setup を実行する'); const m = Object.keys(FONTS).filter(f => !fs.existsSync(fontFile(f))); L(!m.length, `フォント ${Object.keys(FONTS).length} 個`, 'setup を実行する(足りない: ' + m.join(', ') + ')')
  const miss = ['player/index.html', 'player/engine.js', 'player/layouts.js', 'player/worlds.json', 'scripts/align.py'].filter(f => !fs.existsSync(path.join(SKILL, f))); L(!miss.length, 'スキルのファイル', '足りない: ' + miss.join(', ')); console.log(bad ? `\n× が ${bad} 個あります` : '\n準備はできています'); process.exitCode = bad ? 1 : 0
}
async function setup() {
  fs.mkdirSync(path.join(HOME, 'fonts'), { recursive: true }); for (const [f, d] of Object.entries(FONTS)) {
    if (fs.existsSync(fontFile(f))) continue; log('フォントを取っています:', f); const base = `https://raw.githubusercontent.com/google/fonts/main/ofl/${d}/`; const r = await fetch(base + f + '.ttf').catch(() => null); if (!r?.ok) stop(`フォント ${f} を取れませんでした。ネットのつながりを確かめて、もう一度 setup を実行してください`); const b = Buffer.from(await r.arrayBuffer()); if (b.length < 50000) stop(`フォント ${f} が壊れています`); fs.writeFileSync(fontFile(f) + '.part', b); fs.renameSync(fontFile(f) + '.part', fontFile(f))
    const lic = path.join(HOME, 'fonts', d + '-OFL.txt'); if (!fs.existsSync(lic)) { const l = await fetch(base + 'OFL.txt').catch(() => null); if (l?.ok) fs.writeFileSync(lic, await l.text()) }
  }
  if (process.env.LYRIC_MOTION_PYTHON) return doctor(); const venv = path.join(HOME, 'venv'), py = path.join(venv, 'bin', 'python'); if (spawnSync('uv', ['--version'], { stdio: 'ignore' }).error) stop('uv がありません。brew install uv を実行してから、もう一度 setup を実行してください'); if (!fs.existsSync(py)) run('uv', ['venv', '--python', '3.12', venv])
  const pk = ['demucs', 'mlx-whisper', 'transformers', 'fugashi', 'unidic-lite', 'soundfile']; log('音を調べる道具を入れています(初回は数分)…'); run('uv', ['pip', 'install', '--python', py, ...pk]); doctor()
}
const JA = /[ぁ-ゖァ-ヺ一-鿿]/
function analyze(song, lyrics, dir) {
  for (const f of [song, lyrics]) if (!f || !fs.existsSync(f)) stop(`ファイルが見つかりません: ${f}`); if (!JA.test(fs.readFileSync(lyrics, 'utf8'))) log('△ 英語の歌は対象外です(このスキルは日本語の歌用)。このまま進めますが、時刻や文字の並びが崩れることがあります'); fs.mkdirSync(dir, { recursive: true }); run(python(), [path.join(SKILL, 'scripts', 'align.py'), path.resolve(song), path.resolve(lyrics), dir, ...['bpm'].flatMap(k => opt[k] ? ['--' + k, opt[k]] : [])])
}
function makePlan(dir) {
  const T = readJson(path.join(dir, 'timing.json')), f = path.join(dir, 'design.json'); if (fs.existsSync(f)) fs.copyFileSync(f, path.join(dir, 'design.before.json')); let parts; if (opt.title) { const r = spawnSync(python(), [path.join(SKILL, 'scripts', 'align.py'), '--words', String(opt.title)], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }); try { parts = JSON.parse(r.stdout) } catch {} } const D = plan(T, { world: opt.world, mood: opt.mood, parts, title: opt.title, artist: opt.artist, fps: opt.fps && +opt.fps }); mustLint(D, T)
  saveDesign(dir, D); log(`設計図を作りました:世界観 ${D.world}・${D.cuts.length} カット・${D.bpm} BPM → ${f}`)
}
function saveDesign(dir, D) {
  const f = path.join(dir, 'design.json'), cuts = D.cuts.map(c => '  ' + JSON.stringify(c)).join(',\n'); const { cuts: _, beats, ...h } = D; fs.writeFileSync(f, JSON.stringify({ ...h, beats }).slice(0, -1) + ',\n "cuts": [\n' + cuts + '\n ]\n}\n')
}
async function withPage(D, T, k, fn) { const s = await serve(() => pageData(forSize(D, k), T)); let pg; try { pg = await openPage(`${s.url}/p/index.html?w=${SIZE[k].w}&h=${SIZE[k].h}`, SIZE[k]); return await fn(pg) } finally { await pg?.close(); s.close() } }
async function still(dirArg) { // 指定した秒の静止画。--t 1.2,3.4
  const { dir, T, D } = load(dirArg); mustLint(D, T); const ts = String(opt.t || stop('--t で秒を書いてください(例 --t 12.5,24.9)')).split(',').map(Number), od = path.join(dir, 'still'); fs.mkdirSync(od, { recursive: true })
  for (const k of sizes()) await withPage(D, T, k, async pg => { for (const t of ts) { await pg.run(`drawTime(${t})`); const f = path.join(od, `${k}-${t.toFixed(2)}.jpg`); fs.writeFileSync(f, await pg.shot()); console.log(f) } })
}
async function sheet(dirArg) { // 全カットの一覧(1 枚に並べる)。--from --to --step で連続コマ
  const { dir, T, D } = load(dirArg); mustLint(D, T); for (const k of sizes()) {
    const S = SIZE[k], from = +(opt.from ?? 0), to = +(opt.to ?? T.dur); let ts = []; if (opt.step) for (let t = from; t < to; t += +opt.step) ts.push(t); else ts = D.cuts.filter(c => c.b > from && c.a < to).map(c => c.words.length ? Math.min(c.b - (c.out || 0) - .06, c.words.at(-1).t + .45) : (c.a + c.b) / 2)
    const col = k === 'yoko' ? 5 : 9, per = k === 'yoko' ? 30 : 27, tmp = tempDir('lyricmotion-sheet-'); await withPage(D, T, k, async pg => { for (const [i, t] of ts.entries()) { await pg.run(`drawTime(${t})`); fs.writeFileSync(path.join(tmp, `${String(i).padStart(4, '0')}.jpg`), await pg.shot()) } })
    for (let p = 0; p * per < ts.length; p++) { const f = path.join(dir, `${opt.step ? "frames" : "sheet"}-${k}-${p + 1}.jpg`), n = Math.min(per, ts.length - p * per); ff(['-v', 'error', '-start_number', String(p * per), '-i', path.join(tmp, '%04d.jpg'), '-frames:v', '1', '-vf', `scale=${k === 'yoko' ? 384 : 216}:-2,tile=${col}x${Math.ceil(n / col)}:nb_frames=${n}:padding=6:color=0x888888`, '-q:v', '3', f]); console.log(f, ts.slice(p * per, p * per + n).map(t => t.toFixed(2)).join(' ')) }
  }
}
function report(k, r, name) { console.log(`${r.ng.length ? '× 不合格' : '○ 合格'} ${name}(${k === 'yoko' ? '横' : '縦'})`); for (const n of r.ng) console.log(`   ${n.t != null ? n.t.toFixed(2) + ' 秒 ' : ''}${n.cut ? `${n.cut}${n.layout ? '/' + n.layout : ''} ` : ''}${n.word ? `「${n.word}」` : ''}: ${n.why}`); if (r.ng.length) process.exitCode = 2; return !r.ng.length }
// 書き出す前に点検し、× のカットを安全な配置・色に替えてみる(最大 2 回)。直らなければ、残った × を返す
async function tidy(dir) {
  const { T, D } = load(dir); for (let i = 0; ; i++) {
    const ng = []; for (const k of opt.tate && !opt.both ? ['tate'] : opt.both ? ['yoko', 'tate'] : ['yoko']) ng.push(...(await withPage(D, T, k, pg => checkDesign(pg, forSize(D, k), T, SIZE[k]))).ng); if (!ng.length || i === 2) return ng
    const done = repair(D, ng); if (!done.length) return ng; mustLint(D, T); saveDesign(dir, D); log('点検で × が出たので、自動で直しました:' + done.join(' / '))
  }
}
async function check(dirArg) {
  const { dir, T, D } = load(dirArg); mustLint(D, T); let ok = true; const all = {}, ks = opt.tate || opt.both ? sizes() : opt.yoko ? ['yoko'] : ['yoko', 'tate']
  for (const k of ks) { const r = await withPage(D, T, k, pg => checkDesign(pg, forSize(D, k), T, SIZE[k])); ok = report(k, r, `画面 ${r.info.words} 語・出るずれ 中央 ${r.info.midDelay.toFixed(2)} 秒 最大 ${r.info.maxDelay.toFixed(2)} 秒`) && ok; all[k] = r; const f = path.join(dir, k + '.mp4'); if (fs.existsSync(f) && fs.statSync(f).mtimeMs < fs.statSync(path.join(dir, 'design.json')).mtimeMs) console.log(`△ ${k}.mp4 は設計図を直す前のものです。render をやり直してください`); else if (fs.existsSync(f)) { const q = checkFile(f, SIZE[k], T.dur, D.fps || 30); ok = report(k, q, path.basename(f)) && ok; all[k + '.mp4'] = q } }
  const g = T.lines.filter(l => l.guess), s = T.lines.filter(l => l.repeat), k = T.lines.filter(l => l.weak && !l.guess); if (k.length) console.log(`△ 時刻に自信がない行(歌とずれていないか見る):${k.map(l => { const w = l.words.filter(w => w.doubt); return `${l.words[0].t.toFixed(1)} 秒「${l.text}」${w.length ? '(' + w.map(w => w.text).join('・') + ')' : ''}` }).join(' / ')}`); if (g.length) console.log(`△ 聞き取れず、前後から時刻を補った行:${g.map(l => `${l.words[0].t.toFixed(1)} 秒「${l.text}」`).join(' / ')}`); if (s.length) console.log(`△ 歌詞に書かれていないが歌われていた繰り返し(足して表示):${s.map(l => `${l.words[0].t.toFixed(1)} 秒「${l.text}」`).join(' / ')}`)
  const u = []; for (const [a, b] of T.unsung || []) if (u.length && a - u.at(-1)[1] < 4) u.at(-1)[1] = b; else u.push([a, b])
  if (u.length) console.log(`△ 歌声らしい音があるのに歌詞がない所(ハミングなど、歌詞がなければそのままでよい):${u.map(x => `${x[0].toFixed(1)}〜${x[1].toFixed(1)} 秒`).join(' / ')}`)
  writeJson(path.join(dir, 'check.json'), all); return ok
}
async function render(dirArg) {
  const { dir, T, D } = load(dirArg); mustLint(D, T); const from = +(opt.from ?? 0), to = Math.min(T.dur, +(opt.to ?? T.dur)), part = opt.from !== undefined || opt.to !== undefined, workers = +(opt.workers || Math.max(2, Math.min(6, Math.floor(os.cpus().length / 2))))
  for (const k of sizes()) { const DD = forSize(D, k), page = pageData(DD, T), s = await serve(() => page), v = path.join(dir, `.video-${k}.mp4`), out = path.join(dir, part ? `${k}-${from}-${to}.mp4` : `${k}.mp4`); try { const r = await renderVideo(s.url, DD, page, SIZE[k], v, { workers, from, to, cache: path.join(dir, 'cache') }); mux(v, T.song, out, { from, dur: to - from }); fs.rmSync(v); console.log(`${out}(${r.frames} コマのうち ${r.fresh} コマを撮影、${r.sec.toFixed(0)} 秒、${r.workers} 並列)`) } finally { s.close() } }
}
const HELP = `使い方(node lyric.mjs …。くわしくは SKILL.md):
  doctor / setup
  make 曲 歌詞.txt --out 作業フォルダ [--mood 言葉 | --world 名前] [--title 題名] [--artist 名前] [--both | --tate]
  analyze 曲 歌詞.txt --out 作業フォルダ [--bpm 数]
  plan 作業フォルダ [--mood 激しい|夜|やさしい|静か|かわいい|元気|懐かしい] [--world 名前] [--title 題名] [--artist 名前]
  hear 作業フォルダ [--from 秒 --to 秒]
  sheet 作業フォルダ [--both|--tate] [--from 秒 --to 秒 --step 0.05]
  still 作業フォルダ --t 秒,秒 [--both|--tate]
  check 作業フォルダ [--yoko|--tate] [--fix]
  render 作業フォルダ [--both|--tate] [--from 秒 --to 秒]
  世界観: ${Object.keys(WORLDS).join(' / ')}`
try {
  if (cmd === 'doctor') doctor(); else if (cmd === 'setup') await setup(); else if (cmd === 'analyze') analyze(pos[0], pos[1], path.resolve(opt.out || stop('--out で作業フォルダを書いてください'))); else if (cmd === 'plan') makePlan(path.resolve(pos[0] || stop('作業フォルダを書いてください')))
  else if (cmd === 'still') await still(pos[0]); else if (cmd === 'sheet') await sheet(pos[0]); else if (cmd === 'check') { if (opt.fix) await tidy(path.resolve(pos[0])); await check(pos[0]) } else if (cmd === 'render') await render(pos[0]); else if (cmd === 'hear') run(python(), [path.join(SKILL, 'scripts', 'align.py'), '--hear', path.resolve(pos[0] || stop('作業フォルダを書いてください')), ...['from', 'to'].flatMap(k => opt[k] !== undefined ? ['--' + k, String(opt[k])] : [])])
  else if (cmd === 'make') { const d = path.resolve(opt.out || stop('--out で作業フォルダを書いてください')); analyze(pos[0], pos[1], d); makePlan(d); await tidy(d); await render(d); const ok = await check(d); console.log(ok ? '\n結論:画面の点検は合格。△ の行があれば、渡す前に hear で時刻を確かめてください(SKILL.md の「時刻の見直し」)' : `\n結論:このまま渡さないでください。${path.join(d, 'design.json')} の × のカットを直して(SKILL.md の「直す」)、check → render をやり直してください`) } else { console.log(HELP); process.exitCode = cmd ? 1 : 0 }
} catch (e) { console.error(e instanceof Stop ? '止まりました: ' + e.message : e); process.exitCode = 1 }
process.exit(process.exitCode ?? 0)
