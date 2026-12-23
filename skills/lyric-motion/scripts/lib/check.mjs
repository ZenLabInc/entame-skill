// 自動点検:はみ出し・重なり・全語が出たか・出るずれ・読めるか・音と映像の長さ
import { probe, fs } from './util.mjs'
const area = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)) / 2
function inter(P, Q) { // 凸な四角形どうしの重なり
  const cw = R => R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) > 0 ? R : [...R].reverse(); let out = cw(P); Q = cw(Q)
  for (let i = 0; i < Q.length && out.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), inp = out; out = []; inp.forEach((p, k) => { const q = inp[(k + 1) % inp.length], u = side(p), v = side(q); if (u >= 0) out.push(p); if (u >= 0 !== v >= 0) { const z = u / (u - v); out.push([p[0] + (q[0] - p[0]) * z, p[1] + (q[1] - p[1]) * z]) } }) }
  return out.length > 2 ? area(out) : 0
}
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
const norm = s => s.replace(/[、。,.;:「」『』"“”\s]/g, '').toLowerCase()

export async function checkDesign(pg, D, T, size) {
  const ng = [], info = { words: 0, maxDelay: 0, delays: [] }, bb = its => its.map(i => ({ ...i, x0: Math.min(...i.pts.map(p => p[0])), x1: Math.max(...i.pts.map(p => p[0])), y0: Math.min(...i.pts.map(p => p[1])), y1: Math.max(...i.pts.map(p => p[1])) }))
  const audits = async ts => JSON.parse(await pg.run(`JSON.stringify([${ts.map(t => t.toFixed(3))}].map(t => audit(t)))`)), M = Math.min(size.w, size.h)
  // 1) 歌詞の語が、設計図に全部・順番どおりにあるか
  const want = T.lines.filter(l => !l.skip).flatMap(l => l.words.map(w => ({ ...w, k: norm(w.text) }))).filter(w => w.k), have = D.cuts.filter(c => !c.re).flatMap(c => (c.words || []).map(w => ({ ...w, c, k: norm(w.text) }))); info.words = want.length
  const at = new Map(), pos = new Map(); let n0 = 0; for (const w of want) { at.set(n0, w); n0 += w.k.length } n0 = 0; for (const c of D.cuts) if (!c.re) for (const w of c.words || []) { pos.set(w, n0); n0 += norm(w.text).length }   // 画面の語と歌の語を、並び順で対応させる
  const A = want.map(w => w.k).join(''), B = have.map(w => w.k).join(''); if (A !== B) { let i = 0; while (A[i] === B[i]) i++; ng.push({ t: null, word: A.slice(Math.max(0, i - 6), i + 8), why: `歌詞と画面の文字が違います(歌詞「…${A.slice(Math.max(0, i - 6), i + 8)}…」/画面「…${B.slice(Math.max(0, i - 6), i + 8)}…」)` }) }
  for (const c of D.cuts) {
    if (!c.words?.length) continue
    // 2) 出るずれ:歌の時刻と、字の 8 割が出て読める大きさになった時刻の差
    if (!c.re) for (const [k, w] of c.words.entries()) {
      const n = [...w.text].filter(x => x.trim()).length, nx = c.words[k + 1]?.t ?? c.b, ts = []; for (let t = w.t - .2; t < Math.min(c.b, w.t + .5); t += .01) ts.push(Math.max(0, t)); const R = await audits(ts)
      const i = R.findIndex(r => { const L = r.items.filter(q => q.w === k); return r.cut === c.id && L.filter(q => q.a > .5 && q.s > .45 && q.s < 1.9 && q.d < M * .2).length >= Math.max(1, n * .5) }), src = A === B ? at.get(pos.get(w)) : want.filter(q => q.k === norm(w.text)).sort((a, b) => Math.abs(a.t - w.t) - Math.abs(b.t - w.t))[0]
      if (i < 0) ng.push({ t: w.t, cut: c.id, word: w.text, why: '画面に出ていません' }); else { const d = ts[i] - (src?.t ?? w.t); info.delays.push(d); if (Math.abs(d) > .15) ng.push({ t: w.t, cut: c.id, word: w.text, why: `歌とのずれ ${d.toFixed(2)} 秒(0.15 秒まで)` }) }
      const stay = (['slam', 'split', 'hanpuku', 'wa'].includes(c.layout) || c.hero === -1 ? nx : c.b) - w.t; if (stay < .1) ng.push({ t: w.t, cut: c.id, word: w.text, why: `出ている時間が ${stay.toFixed(2)} 秒しかありません` })
    }
    // 3) 落ち着いた所で、はみ出し・重なり・大きさ・読みやすさ
    const ts = []; c.words.forEach((w, k) => { const nx = c.words[k + 1]?.t ?? c.b - (c.out || 0); for (const f of [.3, .55, .98]) { const t = w.t + Math.max(.02, (nx - w.t - .07)) * f; if (t > w.t) ts.push(t) } }); ts.push(c.b - (c.out || 0) - .02); const calm = new Set(), seen = new Set(), say = (t, w, why) => { const k = w + why.slice(0, 4); if (!seen.has(k)) { seen.add(k); ng.push({ t: +t.toFixed(2), cut: c.id, layout: c.layout, word: w, why }) } }
    for (const [i, r] of (await audits(ts)).entries()) {
      const t = ts[i]; if (r.cut !== c.id) continue; const all = bb(r.items.filter(q => q.a > .4)), set = all.filter(q => Math.abs(q.s - 1) < .05 && q.d < M * .004); for (const q of set) calm.add(q.w)
      for (const q of set) { if (q.leave) continue; const over = Math.max(-q.x0, -q.y0, q.x1 - size.w, q.y1 - size.h) + (r.pad || 0); if (over > 0) say(t, c.words[q.w].text, `「${q.ch}」が画面の外に ${Math.ceil(over)} px はみ出しています`); const h = Math.max(q.y1 - q.y0, q.x1 - q.x0); if (h < M * .02 && !/[ー一・、。,.'!\-…っッゃゅょぁぃぅぇぉil1]/.test(q.ch)) say(t, c.words[q.w].text, `字が小さすぎます(${h.toFixed(0)} px)`) }
      const big = q => Math.max(q.x1 - q.x0, q.y1 - q.y0), mid = q => [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2], lat = s => /[A-Za-z]/.test(s), turn = /^(ochi|yure|mawaru)$/.test(c.act || '')
      for (let a = 1; a < set.length; a++) { // 語の途中の折れ・英語の語の間
        const p = set[a - 1], q = set[a], [u, v] = mid(p), [x, y] = mid(q), z = Math.max(big(p), big(q)); if (c.layout === 'kanji' || p.leave || q.leave) continue
        if (p.w === q.w && q.c === p.c + 1) { if (x < u - z * .3 && y > v + z * .45) say(t, c.words[q.w].text, `言葉の途中で折れています(「${p.ch}」と「${q.ch}」の間)`) }
        else if (q.w === p.w + 1 && lat(p.ch) && lat(q.ch) && Math.abs(y - v) < z * .3 && x > u && q.x0 - p.x1 < Math.min(q.y1 - q.y0, p.y1 - p.y0) * .1) say(t, c.words[q.w].text, '前の語とくっついて読めません')
      }
      for (let a = 0; a < set.length; a++) for (let b = a + 1; b < set.length; b++) { const p = set[a], q = set[b]; if (p.leave || q.leave ||p.x1 < q.x0 || q.x1 < p.x0 || p.y1 < q.y0 || q.y1 < p.y0) continue; const v = inter(p.pts, q.pts) / Math.min(area(p.pts), area(q.pts)); if (lat(p.ch) && lat(q.ch) && p.w === q.w && v > .02) say(t, c.words[p.w].text, `「${p.ch}」と「${q.ch}」がくっついています`); if (v > (turn && p.w === q.w ? .06 : .12)) say(t, c.words[p.w].text, `「${p.ch}」と「${q.ch}」が ${(v * 100).toFixed(0)}% 重なっています`) }
for (const [bg, ink] of r.inks || []) if (contrast(bg, ink) < 3) say(t, c.words[0].text, `字と背景の明るさの差が足りません(${bg} と ${ink} = ${contrast(bg, ink).toFixed(1)}。3 以上)`)
    }
    // 画面の外へ抜けていく動きは、その前に全体が 0.4 秒以上読めた語だけに許す
    if (c.act === 'tobu') { const h = c.hero ?? c.words.length - 1, w = c.words[h], ts = []; for (let t = w.t; t < c.b; t += .04) ts.push(t); let ok = 0; const R = await audits(ts); for (const r of R) { const L = bb(r.items.filter(q => q.w === h)); if (r.cut === c.id && L.length && L.every(q => q.a > .9 && Math.abs(q.s - 1) < .1 && q.d < M * .05 && q.x0 >= 0 && q.y0 >= 0 && q.x1 <= size.w && q.y1 <= size.h)) ok += .04 } if (ok < .4) say(w.t, w.text, `全体が読める時間が ${ok.toFixed(2)} 秒しかないまま画面の外へ出ます(0.4 秒以上)`) }
    // 出てくる途中の字が、もう出ている別の語に重なったり、画面の端で切れたりしていないか(3 コマ以上)
    for (const [k, w] of c.words.entries()) { if (!k || ['slam', 'split', 'hanpuku', 'wa'].includes(c.layout) || c.hero === -1) continue; const ts = []; for (let t = w.t - .1; t < Math.min(c.b, w.t + .6); t += 1 / 30) ts.push(t); let hit = 0, off = 0; for (const r of await audits(ts)) { const L = bb(r.items.filter(q => q.a > .35)), N = L.filter(q => q.w === k && !q.leave), O = L.filter(q => q.w < k); if (r.cut !== c.id) continue; if (N.some(p => O.some(q => inter(p.pts, q.pts) > .15 * Math.min(area(p.pts), area(q.pts))))) hit++; if (N.some(q => q.x0 < 0 || q.y0 < 0 || q.x1 > size.w || q.y1 > size.h)) off++ } if (hit > 2) say(w.t, w.text, `出てくる途中で前の語に ${hit} コマ重なっています`); if (off > 2) say(w.t, w.text, `出てくる途中で ${off} コマ画面の端で切れて、はみ出しています`) }
    c.words.forEach((w, k) => { if (!calm.has(k) && [...w.text].some(x => x.trim())) say(w.t, w.text, '落ち着いて読める前に消えます') })
  }
  const s = info.delays.map(Math.abs).sort((a, b) => a - b); info.maxDelay = s.at(-1) ?? 0; info.midDelay = s[s.length >> 1] ?? 0; delete info.delays; return { ng, info }
}
export function checkFile(f, size, dur, fps) {
  const ng = [], p = probe(f), v = p.streams.find(s => s.codec_type === 'video'), a = p.streams.find(s => s.codec_type === 'audio')
  if (!v || v.width !== size.w || v.height !== size.h) ng.push({ why: `大きさが ${v?.width}×${v?.height} です(${size.w}×${size.h} のはず)` }); if (!a) ng.push({ why: '音が入っていません' })
  else { const d = Math.abs(+v.duration - +a.duration); if (d > .06) ng.push({ why: `映像 ${(+v.duration).toFixed(2)} 秒と音 ${(+a.duration).toFixed(2)} 秒の長さが違います` }) } if (Math.abs(+v?.duration - dur) > .06) ng.push({ why: `映像 ${(+v.duration).toFixed(2)} 秒が曲 ${dur.toFixed(2)} 秒と違います` }); if (+v?.nb_frames < Math.floor(dur * fps) - 1) ng.push({ why: `コマが足りません(${v.nb_frames})` })
  return { ng, size: fs.statSync(f).size }
}
