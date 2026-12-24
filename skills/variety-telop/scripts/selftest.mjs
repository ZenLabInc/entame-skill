#!/usr/bin/env node
// 点検が本当に見つけられるかを、わざと壊した台本で確かめる / proves the checker catches deliberately broken scripts
// node selftest.mjs   (終了コード 0 = 全部合格 / exit 0 = all passed)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { snapTimes } from './lib/check.mjs'
const here = path.dirname(fileURLToPath(import.meta.url)), cli = path.join(here, 'telop.mjs'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'variety-telop-test-'))
const good = () => ({ telops: [
  { type: 'title', t: 0, label: '検証', text: 'テスト' }, { type: 'side', t: 0, text: 'このあと' },
  { t: 1.0, end: 3.0, style: 'normal', text: 'こんにちは' }, { t: 3.2, end: 5.0, style: 'tsukkomi', text: 'なんでやねん!' }, { t: 5.2, end: 7.0, style: 'boke', text: 'えへへ' }, { t: 7.2, end: 9.0, style: 'odoroki', text: 'えっ!?' }
] })
function run(name, script, extra = [], video = null) {
  const f = path.join(tmp, name + '.json'), j = path.join(tmp, name + '.out.json'); fs.writeFileSync(f, JSON.stringify(script))
  const r = spawnSync(process.execPath, [cli, 'check', ...(video ? [video] : ['--size', '1920x1080', '--duration', '10']), f, '--json', j, ...extra], { encoding: 'utf8' })
  if (!fs.existsSync(j)) { console.log(r.stdout, r.stderr); throw new Error('check が動かなかった / check did not run: ' + name) }
  return { code: r.status, res: JSON.parse(fs.readFileSync(j, 'utf8')) }
}
const has = (res, kind, level) => res.rows.some(r => r.kind.startsWith(kind) && (!level || r.level === level))
const cases = []
const t = (name, fn) => cases.push([name, fn])

t('正しい台本は FAIL 0・WARN 0 / a clean script passes', () => { const { code, res } = run('good', good()); return code === 0 && res.fail === 0 && res.warn === 0 })
t('画面の外へのはみ出しを見つける / finds off-screen text', () => { const s = good(); s.telops.push({ t: 1, end: 3, style: 'tsukkomi', text: 'これは画面の右にはみ出す', at: [0.97, 0.5], lines: 1 }); const { code, res } = run('out', s); return code === 1 && has(res, 'はみ出し', 'FAIL') })
t('縦は、ショートの UI に隠れる下の帯を見つける / portrait: finds text under the Shorts UI', () => { const s = good(); s.telops.push({ t: 1, end: 3, style: 'normal', text: 'したすぎる', at: [0.5, 0.93] }); const f = path.join(tmp, 'p.json'), j = path.join(tmp, 'p.out.json'); fs.writeFileSync(f, JSON.stringify(s)); spawnSync(process.execPath, [cli, 'check', '--size', '1080x1920', '--duration', '10', f, '--json', j]); return has(JSON.parse(fs.readFileSync(j, 'utf8')), 'はみ出し') })
t('読む時間が足りないのを見つける / finds text shown too briefly', () => { const s = good(); s.telops[2] = { t: 1.0, end: 1.5, style: 'normal', text: 'このテロップは長いのに半秒しか出ないので読めません' }; const { code, res } = run('read', s); return code === 1 && has(res, '読む時間', 'FAIL') })
t('文字どうしの重なりを見つける / finds telops overlapping each other', () => { const s = good(); s.telops.push({ t: 1, end: 3, style: 'ikari', text: 'かぶってる', at: [0.5, 0.5] }, { t: 1.5, end: 3, style: 'boke', text: 'かぶってる', at: [0.5, 0.5] }); const { code, res } = run('ov', s); return code === 1 && has(res, '重なり', 'FAIL') })
t('顔との重なりを見つける / finds a telop covering a face', () => { const s = good(); s.faces = [{ name: 'face', t: [0, 10], rect: [760, 880, 400, 130] }]; s.telops[2].avoid = false; const { code, res } = run('face', s); return code === 1 && has(res, '顔', 'FAIL') })
t('顔が出ていない時間は数えない / ignores faces that are not on screen then', () => { const s = good(); s.faces = [{ name: 'face', t: [20, 30], rect: [760, 880, 400, 130] }]; const { res } = run('face2', s); return !has(res, '顔') })
t('同じ型の続きすぎを見つける / finds one style repeated too often', () => { const s = good(); s.telops = s.telops.slice(0, 2); for (let i = 0; i < 6; i++) s.telops.push({ t: 1 + i * 1.5, end: 2.3 + i * 1.5, style: 'tsukkomi', text: 'おい!' }); const { code, res } = run('rep', s); return code === 1 && has(res, '型の続き', 'FAIL') })
t('英語がないのを見つける / finds missing English text', () => { const { res } = run('en', good(), ['--lang', 'en']); return has(res, '英語', 'WARN') })
t('音とのずれを見つける(声より 0.7 秒遅いテロップ) / finds a telop 0.7 s late against the audio', () => {
  const v = path.join(tmp, 'tone.mp4') // 1.0 秒と 4.0 秒で鳴る音 / tone bursts at 1.0 s and 4.0 s
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=gray:s=640x360:r=30:d=6', '-f', 'lavfi', '-i', "aevalsrc='0.5*sin(2*PI*440*t)*(between(t,1,2)+between(t,4,5))':d=6:s=16000", '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', v])
  if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr)
  const ok = run('sync-ok', { telops: [{ t: 1.0, end: 2.6, style: 'normal', text: 'あいう' }, { t: 4.02, end: 5.6, style: 'tsukkomi', text: 'えお!' }] }, [], v)
  const late = run('sync-late', { telops: [{ t: 1.0, end: 2.6, style: 'normal', text: 'あいう' }, { t: 4.7, end: 5.9, style: 'tsukkomi', text: 'えお!' }] }, [], v)
  return !has(ok.res, '音とのずれ') && ok.res.summary.sync && ok.res.summary.sync.max < 0.06 && late.code === 1 && has(late.res, '音とのずれ', 'FAIL')
})
t('知らない効果音は render が止める / render refuses an unknown sound name', () => { const s = good(); s.telops[3].sfx = 'nonexistent'; const f = path.join(tmp, 'sfx.json'); fs.writeFileSync(f, JSON.stringify(s)); const v = path.join(tmp, 'tone.mp4'); const r = spawnSync(process.execPath, [cli, 'render', v, f, '-o', path.join(tmp, 'x.mp4'), '--force'], { encoding: 'utf8' }); return r.status === 2 && /unknown sfx/.test(r.stderr) })

t('読めない色を見つけ、fix が直す / finds text the footage swallows, and fix repairs it', () => {
  const v = path.join(tmp, 'busy.mp4'), r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'nullsrc=s=96x54:r=10:d=4', '-vf', "geq=lum='random(1)*255':cb=128:cr=128,scale=1280:720:flags=neighbor", '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', v]); if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr)
  const weak = { telops: [{ t: .5, end: 3.5, style: 'caption', pos: 'center', size: 2.2, text: '背景にまぎれる字', fill: '#8a8a70', color: 'rgba(140,140,120,.2)' }] }, a = run('weak', weak, [], v), f = path.join(tmp, 'weak.json'), g = path.join(tmp, 'fixed.json')
  spawnSync(process.execPath, [cli, 'fix', v, f, '-o', g]); const b = run('fixed2', JSON.parse(fs.readFileSync(g, 'utf8')), [], v), c = run('strong', { telops: [{ t: .5, end: 3.5, style: 'normal', text: 'はっきり読める字' }] }, [], v)
  return has(a.res, '読みやすさ') && b.res.read[0].sep > a.res.read[0].sep && !has(b.res, '読みやすさ', 'FAIL') && !has(c.res, '読みやすさ') })
t('落ちてくる字が見出しの上を通るのを見つける / finds a telop falling across the title', () => { const s = good(); s.telops.push({ t: 1, end: 4, style: 'sfx-zun', in: 'drop', text: 'ズーン', at: [0.2, 0.36], size: 1 }); const a = run('path', s); s.telops[s.telops.length - 1].in = 'sink'; const b = run('path2', s); return has(a.res, '通り道', 'WARN') && !has(b.res, '通り道') })
t('顔にかぶる台詞は自動で逃げる / a telop without "at" moves off a face by itself', () => { const s = good(); s.faces = [{ name: 'face', rect: [760, 880, 400, 130] }]; const { res } = run('avoid', s); return !has(res, '顔') && res.info.items.some(i => i.moved) })
t('1 秒に 3 回の点滅を止める / rejects 3 flashes within a second', () => { const s = good(); for (const k of [0, .3, .6]) s.telops.push({ t: 5 + k, end: 5.28 + k, style: 'sfx-don', text: 'ド', at: [0.5, 0.4], size: .5, fx: 'flash' }); return has(run('flash', s).res, '演出', 'FAIL') })
t('声の出だし:順番を守り、前の台詞の途中に合わせない / snap keeps line order and skips breaths inside a line', () => { // 実際の字幕で、1 版が 1.3 秒前へ動かした例 / a real case the first version got wrong
  const near = (g, w) => g.every((x, i) => x !== null && Math.abs(x - w[i]) < .001)
  const g = snapTimes([12.26, 13.6, 15.84, 17.92, 19.94, 22.12], [12.59, 13.69, 16.28, 18.48, 19.33, 20.61, 22.49], [.9, .5, .5, .4, .2, .4, .9])
  const h = snapTimes([0, 3.26, 5.98, 8.28, 11.24, 12.36], [.83, 1.62, 3.2, 3.83, 4.95, 6.95, 7.48, 8.88, 11.33, 11.94, 13.15], [9, .15, .15, .38, .2, 1.2, .15, .38, .8, .2, .38]) // 字幕が全体に早い例 / transcript early throughout
  return near(g, [12.59, 13.69, 16.28, 18.48, 20.61, 22.49]) && near(h, [.83, 3.83, 6.95, 8.88, 11.33, 13.15]) })
t('書き出し:ステレオ・声の大きさ・コマ数が元のまま。モノラル化は verify が見つける / render keeps stereo, level and frames; verify catches a mono downmix', () => {
  const v = path.join(tmp, 'st.mp4'), out = path.join(tmp, 'st-out.mp4'), bad = path.join(tmp, 'st-bad.mp4'), f = path.join(tmp, 'st.json')
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=gray:s=640x360:r=30:d=4', '-f', 'lavfi', '-i', "aevalsrc='0.3*sin(2*PI*300*t)*gt(t,1)|0.1*sin(2*PI*500*t)*gt(t,1)':d=4:s=44100", '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', v])
  fs.writeFileSync(f, JSON.stringify({ telops: [{ t: 1, end: 3, style: 'tsukkomi', text: 'なんでや!', fx: ['zoom', 'shake'] }] })); const r = spawnSync(process.execPath, [cli, 'render', v, f, '-o', out, '--fast'], { encoding: 'utf8' })
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', v, '-c:v', 'copy', '-ac', '1', bad]); const q = spawnSync(process.execPath, [cli, 'verify', v, bad], { encoding: 'utf8' }); return r.status === 0 && !/\| FAIL/.test(r.stderr) && q.status === 1 && /FAIL \| 音のチャンネル/.test(q.stdout) })
t('何度描いても同じ絵 / every run gives identical frames', () => { const f = path.join(tmp, 'h.json'); fs.writeFileSync(f, JSON.stringify({ telops: [{ t: .2, end: 2.4, style: 'odoroki', text: 'おいおいおいおい!', fx: 'lines' }] })); const h = [0, 1, 2].map(() => JSON.parse(spawnSync(process.execPath, [cli, 'hash', f, '--size', '1920x1080', '--duration', '2.5'], { encoding: 'utf8' }).stdout).sha256); return new Set(h).size === 1 })
t('2 行の絶叫で行が重ならない / two-line scream keeps its lines apart', () => { const r = run('shout2', { telops: [{ t: 1, end: 4, style: 'shout', text: 'うわあああ\nああああ!', at: [.5, .5] }] }).res, h = r.info.items[0]; return h.lines === 2 && h.lineGap > -.02 })
t('出てくる途中で顔の上を通るのを見つける / finds a telop crossing a face on its way in', () => { const mk = i => ({ faces: [{ name: 'face', rect: [560, 430, 260, 220] }], telops: [{ t: 1, end: 4, style: 'doya', text: 'どうだ', at: [.7, .5], in: i }] }); return has(run('pf', mk('slide-l')).res, '通り道', 'WARN') && !has(run('pf2', mk('fade')).res, '通り道') })
t('出終わった帯が、途中の絵のまま止まらない / a finished entrance is redrawn, not left at its last partial frame', () => {
  const f = path.join(tmp, 'end.json'); fs.writeFileSync(f, JSON.stringify({ telops: [{ t: 0, end: 4, style: 'kaisetsu', text: '忘れ物*1*つ目' }] }))
  const last = from => spawnSync(process.execPath, [cli, 'hash', f, '--size', '1920x1080', '--duration', '4', '--from', from, '--to', '1.5', '--list'], { encoding: 'utf8' }).stdout.trim().split('\n').at(-2).split(' ')[1]
  return last('0') === last('1') })

let fail = 0
for (const [name, fn] of cases) { let ok = false, err = ''; try { ok = fn() } catch (e) { err = ' ' + e.message } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${err}`); if (!ok) fail++ }
fs.rmSync(tmp, { recursive: true, force: true })
console.log(`\n${cases.length - fail}/${cases.length} 合格 / passed`)
process.exit(fail ? 1 : 0)
