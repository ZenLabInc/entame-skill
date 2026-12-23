// 自動点検:画面(はみ出し・重なり・文字の欠け)、声と口、できた mp4
import { fs, path, tempDir, dropDir, ff, probe, writeJson } from './util.mjs'
import { openPage } from './browser.mjs'
import { readWav, envelope, voiced, SR } from './audio.mjs'
import { FPS } from './render.mjs'
import { lip } from './lip.mjs'
const label = l => `台詞 ${l.i + 1}「${l.text.replace(/[{}\n]/g, '').slice(0, 9)}…」`   // 番号は 1 から数える(章をまたいで通し)
const who = (TL, t) => { const c = TL.cards.find(c => t >= c.a && t < c.b); if (c) return c.kind === 'title' ? '題名の画面' : '終わりの画面'; const l = TL.lines.findLast(l => t >= l.a); return l ? label(l) : 'はじめ' }

export async function layoutCheck(pg, S, TL) {
  const ts = new Set(); const add = t => ts.add(+Math.max(0, Math.min(TL.dur - 0.01, t)).toFixed(3))
  for (const l of TL.lines) { for (const d of [0.04, 0.2, 0.4]) add(l.a + d); for (const k of [0.35, 0.6, 0.85]) add(l.a + (l.b - l.a) * k); add(l.e - 0.02) }
  for (const r of Object.values(TL.reveal)) for (const t of r) { add(t + 0.2); add(t + 0.5) }
  for (const c of TL.cards) for (const d of [0.3, 1, 2]) add(c.a + d); for (const c of TL.chapters) if (!c.opening) { add(c.a + 0.5); add(c.a + 1.2) }
  const st = await pg.run('measureStatic()'), all = await pg.run(`${JSON.stringify([...ts].sort((a, b) => a - b))}.flatMap(t => measure(t).map(m => [t, ...m]))`), R = [], seen = new Map()
  for (const [k, m] of st.bad) seen.set(m, { k, m, t: null }); for (const [t, k, m] of all) { const key = k + m.replace(/\([\d,.\-px]+\)/g, '') + who(TL, t); if (!seen.has(key)) seen.set(key, { k, m, t }) }
  const L = [...seen.values()]; for (const n of ['字幕', '重なり', '文字切れ', '文字が小さい', '立ち絵', '図', '文字の欠け']) { const q = L.filter(x => x.k === n); R.push({ name: { 字幕: '字幕のはみ出し', 重なり: '字幕・図・立ち絵の重なり', 文字切れ: '図や札の文字の切れ', 立ち絵: '立ち絵のはみ出し', 図: '図の中の絵' }[n] || n, ok: !q.length, value: q.length ? `${q.length} 件` : `0 件(${ts.size} か所を実測)`, list: q.map(x => (x.t === null ? '' : `${who(TL, x.t)}(${x.t.toFixed(1)} 秒): `) + x.m) }) }
  const FR = ['bullets', 'steps', 'versus', 'table', 'timeline', 'bar', 'svg'], hole = [], seenF = new Set(); let big = 0
  for (const s of TL.scenes) { const f = S.figs[s.fig]; if (!f || seenF.has(s.fig)) continue; seenF.add(s.fig); const d = Math.max(0, Math.min(s.b, TL.reveal[s.fig]?.[0] ?? s.b) - s.a); if (!FR.includes(f.type)) { big = Math.max(big, d); if (d > 0.4) hole.push(`図「${s.fig}」の中身が ${d.toFixed(1)} 秒出ていません(${who(TL, s.a + 0.01)})。show を 1 以上にします`) } }
  R.push({ name: '図の中身が空の時間', ok: !hole.length, value: `最長 ${big.toFixed(2)} 秒(0.4 秒以下で合格)`, list: hole })
  const sw = await pg.run('switchCheck()'); R.push({ name: '切り替わりに前の図が見えない', ok: !sw.length, value: sw.length ? `${sw.length} 件` : `0 件(題名・ツッコミの前後を全コマ)`, list: sw })
  const z = Object.entries(st.sizes).sort((a, b) => a[1] - b[1]); R.push({ name: '文字の大きさ', ok: true, value: `図 ${z.length ? `${z[0][1]}〜${z.at(-1)[1]}px(いちばん小さい図: ${z[0][0]})` : 'なし'}、字幕 ${Math.min(...st.sub.filter((_, i) => !TL.lines[i].tk))}〜${Math.max(...st.sub.filter((_, i) => !TL.lines[i].tk))}px${TL.lines.some(l => l.tk) ? `、ツッコミの描き文字 ${Math.min(...st.sub.filter((_, i) => TL.lines[i].tk))}px 以上` : ''}` }); if (pg.errs.length) R.push({ name: '画面のエラー', ok: false, value: pg.errs[0].split('\n')[0] })
  return R
}

export function soundCheck(S, P, track) {                // 声の区間と、画面の口が開いている区間を 10 ミリ秒ごとに比べる(決まりは lip.mjs)
  if (S.engine === 'none') return []; const { TL, voices } = P, R = [], lost = [], late = [], all = [...track].map(Number), dS = [], dE = [], rates = []; let on = 0, miss = 0, sil = 0, stray = 0
  for (const l of TL.lines) {
    const nm = label(l), v = voices[l.i]; if (!v || !fs.existsSync(v.file)) { lost.push(`${nm}: 声がありません`); continue }
    const e = envelope(readWav(v.file)); rates.push(v.rate); if (!voiced(e).seg.length || v.dur < 0.15) { lost.push(`${nm}: 声が無音です`); continue }
    const A = Math.round(l.a * 100), q = lip(e, l, all.slice(A, A + Math.round((l.e - l.a) * 100)).concat(Array(60).fill(0))); if (q.ds != null) { dS.push(q.ds); dE.push(q.de); on += q.on || 0; miss += q.miss || 0; sil += q.sil || 0; stray += q.stray || 0 }
    if (q.bad.length) late.push(`${nm}: ${q.bad.join('、')}。自動の付け直しでも合いませんでした。say が声の読みと同じか見て直すか、この台詞に "seed": 2(irodori)を足すか、頭の短い語のあとを「。」から「、」に変えます`)
  }
  const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0
  R.push({ name: '台詞の欠け', ok: !lost.length, value: lost.length ? `${lost.length} 件` : `0 件(${TL.lines.length} 台詞)`, list: lost })
  R.push({ name: '声と口のずれ', ok: !late.length, value: `開き始め 中央 ${Math.round(med(dS) * 1000)} ミリ秒・閉じ終わり 中央 ${Math.round(med(dE) * 1000)} ミリ秒`, list: late })
  const p1 = on ? miss / on * 100 : 0, p2 = sil ? stray / sil * 100 : 0; R.push({ name: '声が出ているのに口が閉じている', ok: p1 < 8, value: p1.toFixed(1) + '%(8% 未満で合格)' }, { name: '声がないのに口が開いている', ok: p2 < 8, value: p2.toFixed(1) + '%(8% 未満で合格)' })
  let bad = []; for (let i = 1; i < TL.lines.length; i++) if (TL.lines[i].a < TL.lines[i - 1].b - 1e-3) bad.push(`台詞 ${i} と ${i + 1} の声が重なっています`); R.push({ name: '声どうしの重なり', ok: !bad.length, value: bad.length + ' 件', list: bad }, { name: '話す速さ', ok: true, value: `1 秒に ${Math.min(...rates).toFixed(1)}〜${Math.max(...rates).toFixed(1)} 拍` })
  return R
}

export async function fileCheck(url, file, P, { from, to, L }) {
  const R = [], j = probe(file), v = j.streams.find(s => s.codec_type === 'video'), a = j.streams.find(s => s.codec_type === 'audio'), want = to - from, part = want < P.TL.dur - 0.1 && want < 30,
    dv = Math.abs(v.duration - want), da = Math.abs(v.duration - a.duration)
  R.push({ name: '形', ok: v.width === 1920 && v.height === 1080 && v.r_frame_rate === '30/1', value: `${v.width}×${v.height}・${v.r_frame_rate}` }, { name: '長さ', ok: dv < 0.1 && da < 0.1, value: `${(+v.duration).toFixed(2)} 秒(予定との差 ${dv.toFixed(3)} 秒、映像と音の差 ${da.toFixed(3)} 秒)` }, { name: '音量', ok: (part || Math.abs(L.lufs + 14) <= 1) && L.peak <= -0.5, value: `${L.lufs} LUFS、山 ${L.peak} dBTP(-14±1、-0.5 以下で合格${part ? '。短い切り出しなので音量は参考' : ''})` })
  const x = readWav(file), e1 = envelope(x), e2 = envelope(readWav(path.join(P.out, 'voice.wav')).subarray(Math.round(from * SR), Math.round(to * SR))), n = Math.min(e1.length, e2.length); let best = [-2, 0]
  if (P.voices) { for (let s = -30; s <= 30; s++) { let xy = 0, xx = 0, yy = 0, mx = 0, my = 0, c = 0; for (let i = 40; i < n - 40; i++) { mx += Math.max(-60, e1[i + s]); my += Math.max(-60, e2[i]); c++ } mx /= c; my /= c; for (let i = 40; i < n - 40; i++) { const p = Math.max(-60, e1[i + s]) - mx, q = Math.max(-60, e2[i]) - my; xy += p * q; xx += p * p; yy += q * q } const r = xy / Math.sqrt(xx * yy + 1e-9); if (r > best[0]) best = [r, s] } R.push({ name: '動画の中の声の位置', ok: part || Math.abs(best[1]) <= 3, value: `予定との差 ${best[1] * 10} ミリ秒` }) }
  const pick = P.TL.lines.filter(l => l.a > from + 0.5 && l.b < to - 0.5 && l.b - l.a > 1), sel = [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].map(k => pick[Math.floor(k * (pick.length - 1))]).filter((l, i, q) => l && q.indexOf(l) === i), tmp = tempDir('kakeai-c-'), off = []
  const N = 960 * 400, V = 'scale=960:540,crop=960:400:0:170,format=gray', raw = (f, vf, n) => ff(['-v', 'error', '-i', f, '-vf', vf, '-fps_mode', 'passthrough', '-frames:v', String(n), '-f', 'rawvideo', '-'], { encoding: 'buffer' }).stdout
  const fr = sel.map(l => Math.round((l.a - from + 0.16) * FPS))
  if (fr.length) try {
    const B = raw(file, `select='${fr.map(n => `between(n,${n - 3},${n + 3})`).join('+')}',${V}`, fr.length * 7), pg = await openPage(url)
    try { for (const [j, n] of fr.entries()) { await pg.run(`seekFrame(${n + Math.round(from * FPS)})`); const g = path.join(tmp, 'a.png'); fs.writeFileSync(g, await pg.shot('png')); const A = raw(g, V, 1), d = []; for (let k = 0; k < 7; k++) { let q = 0; for (let i = 0, o = (j * 7 + k) * N; i < N; i++) q += (A[i] - B[o + i]) ** 2; d.push(q / N) } const m = Math.min(...d); off.push([d.indexOf(m) - 3, m]) } } finally { await pg.close() }
  } finally { dropDir(tmp) } else dropDir(tmp)
  if (off.length) {
    const ng = off.map(([k, m], j) => ({ k, m, l: sel[j], n: fr[j] })).filter(o => o.k || o.m >= 120)
    const list = ng.map(({ k, m, l, n }) => { const t = n / FPS + from, g = path.join(path.dirname(file), `zure_${String(l.i + 1).padStart(3, '0')}.png`); try { ff(['-v', 'error', '-i', file, '-vf', `select='eq(n,${n})'`, '-fps_mode', 'passthrough', '-frames:v', '1', g]) } catch {} return `${t.toFixed(2)} 秒(${label(l)}): ${k ? `絵が ${Math.abs(k)} コマ${k > 0 ? '遅れて' : '進んで'}います` : `位置は合っていますが、絵そのものが画面と違います(差 ${m.toFixed(0)}。120 未満で合格)`}。動画のコマ: ${g}` })
    R.push({ name: '映像のコマの位置と絵', ok: !ng.length, value: ng.length ? `${off.length} か所のうち ${ng.length} か所が不合格` : `${off.length} か所とも、ずれ 0 コマ・絵も一致(差は最大 ${Math.max(...off.map(o => o[1])).toFixed(0)}。120 未満で合格)`, list })
  }
  return R
}
export function report(R, file, title = '点検') {
  const ok = R.every(r => r.ok); console.log(`\n【${title}】`); for (const r of R) { console.log(`${r.ok ? '○' : '×'} ${r.name}: ${r.value}`); for (const m of (r.list || []).slice(0, 12)) console.log('    - ' + m); if (r.list?.length > 12) console.log(`    … ほか ${r.list.length - 12} 件`) }
  console.log(ok ? '→ 合格' : '→ 不合格(× の所を直す)'); writeJson(file, { ok, items: R }); return ok
}
