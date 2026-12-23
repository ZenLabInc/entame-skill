// 声と口の判定。声を作った直後の付け直しと、最後の点検の両方が、この 1 つの決まりを使う
import { voiced } from './audio.mjs'
import { mouthShape } from '../../player/chara.js'
const shut = m => m[0] === 'N' || m[0] === 'Q'             // 口を閉じる音(ん・っ)
export const gate = e => { const top = [...e].sort((a, b) => b - a)[Math.floor(e.length * 0.08)]; return [...e].map(v => Math.max(0, Math.min(9, Math.round((v - top + 27) / 14 * 9)))).join('') }
// e: 10 ミリ秒ごとの声の大きさ、l: {m: [[母音, 始まり, 終わり, 唇を閉じる音か]], g, a, b}、open: 画面の口の開き(なければ計算する)
export function lip(e, l, open = null) {
  const { seg, top } = voiced(e), n = Math.round((l.b - l.a) * 100), bad = [], can = l.m.filter(m => !shut(m)); if (!seg.length) return { bad: ['声が無音です'], ds: 0, de: 0 }
  if (!can.length) return { bad, ds: null, de: null }       // 「ん」だけの台詞は、口を閉じたままでよい
  open ??= Array.from({ length: n }, (_, i) => Math.min(9, Math.round(mouthShape(l, i / 100)[1] * 10)))
  const s0 = seg[0][0], e0 = seg.at(-1)[1], ms = x => Math.round(x * 1000), idx = [...open.keys()].filter(i => i < n && open[i] >= 1); if (!idx.length) return { bad: ['口が 1 度も開いていません'], ds: 9, de: 9 }
  const h = l.m[0][1] - s0, t = l.m.at(-1)[2] - e0; if (Math.abs(h) > 0.25) bad.push(`読みの始まりが声と ${ms(h)} ミリ秒ずれ`); if (Math.abs(t) > 0.35) bad.push(`読みの終わりが声と ${ms(t)} ミリ秒ずれ`)
  const ds = idx[0] / 100 - Math.max(s0, can[0][1] + (can[0][3] ? 0.055 : 0)), de = (idx.at(-1) + 1) / 100 - Math.min(e0, can.at(-1)[2])
  if (ds > 0.25 || ds < -0.15) bad.push(`口の開き始めが声と ${ms(ds)} ミリ秒ずれ`); if (de > 0.18 || de < -0.35) bad.push(`口の閉じ終わりが声と ${ms(de)} ミリ秒ずれ`)
  const near = x => l.m.some(m => (shut(m) || m[3]) && x > m[1] - 0.05 && x < m[2] + 0.05); let on = 0, miss = 0, sil = 0, stray = 0
  for (let i = 0; i < n; i++) { const q = e[i] ?? -99; if (q > top - 12 && !near(i / 100)) { on++; if (!open[i]) miss++ } if (q < top - 34 && (e[i - 3] ?? -99) < top - 34 && (e[i + 3] ?? -99) < top - 34) { sil++; if (open[i] >= 2) stray++ } }
  if (miss > 15 && miss > on * 0.3) bad.push(`声が出ているのに口が閉じている所が ${Math.round(miss / on * 100)}%`)
  return { bad, ds, de, on, miss, sil, stray }
}
