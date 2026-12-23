#!/usr/bin/env node
// 点検が本当に見つけられるかを、わざと壊した台本で確かめる / proves the checker catches deliberately broken scripts
// node selftest.mjs   (終了コード 0 = 全部合格 / exit 0 = all passed)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'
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
t('顔との重なりを見つける / finds a telop covering a face', () => { const s = good(); s.faces = [{ name: 'face', t: [0, 10], rect: [760, 880, 400, 130] }]; const { code, res } = run('face', s); return code === 1 && has(res, '顔', 'FAIL') })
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

let fail = 0
for (const [name, fn] of cases) { let ok = false, err = ''; try { ok = fn() } catch (e) { err = ' ' + e.message } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${err}`); if (!ok) fail++ }
fs.rmSync(tmp, { recursive: true, force: true })
console.log(`\n${cases.length - fail}/${cases.length} 合格 / passed`)
process.exit(fail ? 1 : 0)
