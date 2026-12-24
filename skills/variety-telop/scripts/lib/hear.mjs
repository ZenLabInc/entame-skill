// 聞き違いを疑う:台詞ごとに音を切り出し、怪しい理由を表にする。切り出した音を聞き直した結果(NN.json・NN.txt)があれば、最初の文字起こしと比べる
// Doubt the transcript: cut one clip per line, list the reasons to doubt it, and compare with a second transcription of each clip.
import { fs, path, run, stop, fmt } from './util.mjs'
import { fromWhisper, parse } from './convert.mjs'
import { onsets } from './check.mjs'

const plain = s => String(s).toLowerCase().replace(/[\s、。,.!?!?…・ー〜~「」'"-]/g, '')
function dist(a, b) { const D = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = D[0]; D[0] = i; for (let j = 1; j <= b.length; j++) { const q = D[j]; D[j] = Math.min(D[j] + 1, D[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q } } return D[b.length] }

export async function hear(o) {
  const video = o._.find(f => !/\.(json|srt|vtt)$/i.test(f)), words = o._.find(f => /\.(json|srt|vtt)$/i.test(f)); if (!video || !words) stop('hear 動画 文字起こし(.json .srt .vtt) -o フォルダ / hear <video> <transcript> -o <dir>')
  const dir = o.out || 'hear'; fs.mkdirSync(dir, { recursive: true })
  const { segs: lines0, raw } = parse(fs.readFileSync(words, 'utf8'), true), on = await onsets(video), spans = (on.spans || []).filter(s => s[1] - s[0] >= .15)
  const lines = lines0.map((s, i) => ({ ...s, why: [], meta: raw[i] || {} }))
  // 声らしい音があるのに、文字がない所 / loud audio with no words
  for (const [a, b] of spans) { const cover = lines.reduce((v, l) => v + Math.max(0, Math.min(b, l.end + .25) - Math.max(a, l.start - .25)), 0); if ((b - a) - cover > Math.max(.3, (b - a) * .5)) lines.push({ start: a, end: b, text: '', why: ['音があるのに文字がない / sound but no words'], meta: {} }) }
  lines.sort((a, b) => a.start - b.start)
  for (const l of lines) { const s = plain(l.text), d = l.end - l.start; if (!s) continue
    if (/^(.{1,4}?)\1{2,}$/.test(s)) l.why.push('同じ音のくり返し。似た音の言葉かもしれない(例:おい↔多い) / repeated sound, may be a similar word')
    if (/^[ぁ-んァ-ンー]{1,3}$/.test(s)) l.why.push('短い声。叫び・驚きが別の字になりやすい / very short cry')
    const cps = [...s].length / Math.max(.2, d); if (cps > 12) l.why.push(`${fmt(cps, 0)} 字/秒は速すぎる / too fast`); if (d > 1.2 && cps < 1.6) l.why.push('長さのわりに字が少ない / too few characters')
    if (l.meta.avg_logprob < -.7) l.why.push('文字起こしの自信が低い / low confidence')
    const w = (l.meta.words || []).filter(w => (w.probability ?? w.score ?? 1) < .55).map(w => (w.word || w.text || '').trim()); if (w.length) l.why.push(`自信の低い語 / unsure: ${w.join('・')}`)
  }
  let again = 0; const rows = []
  for (const [i, l] of lines.entries()) {
    const id = String(i + 1).padStart(2, '0'), a = Math.max(0, l.start - .15), wav = path.join(dir, `${id}.wav`)
    await run('ffmpeg', ['-v', 'error', '-y', '-ss', fmt(a, 3), '-i', video, '-t', fmt(l.end - a + .15, 3), '-vn', '-ac', '1', '-ar', '16000', wav])
    let re = null; for (const e of ['json', 'txt']) { const f = path.join(dir, `${id}.${e}`); if (fs.existsSync(f)) { const t = fs.readFileSync(f, 'utf8'); re = e === 'json' ? (JSON.parse(t).text ?? JSON.parse(t).segments.map(s => s.text).join('')) : t; re = re.trim(); again++; break } }
    if (re !== null) { const x = plain(l.text), y = plain(re), k = dist(x, y) / Math.max(1, x.length, y.length); if (k > .12) l.why.push('聞き直すと違う / differs when heard alone') }
    rows.push(`| ${id} | ${fmt(l.start)}-${fmt(l.end)} | ${l.text || '(なし)'} | ${re ?? ''} | ${l.why.join('; ')} |`)
  }
  const md = ['| # | 秒 | 文字起こし / heard | 切り出して聞き直し / heard alone | 疑う理由 / why doubt |', '|---|---|---|---|---|', ...rows].join('\n')
  fs.writeFileSync(path.join(dir, 'list.md'), md + '\n'); console.log(md)
  console.log(`\n${lines.length} 行・疑わしい ${lines.filter(l => l.why.length).length} 行・聞き直し ${again} 行 → ${dir}/`)
  if (!again) console.log(`次に:${dir}/01.wav から 1 本ずつ文字起こしして ${dir}/01.json(か .txt)に置き、同じ命令をもう一度 / next: transcribe each clip to ${dir}/01.json (or .txt), then run this again`)
}
