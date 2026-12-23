// 点検:画面を実際に組んだ状態で、文字・図・立ち絵の場所を測る
const R = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom] }
const hit = (a, b, m = 0) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > m && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > m
const fmt = r => r.map(Math.round).join(',')
function textRects(root) {
  const o = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), g = document.createRange()
  for (let n; (n = w.nextNode());) { if (!n.data.trim()) continue; const p = n.parentElement; if (p.closest('defs,title,desc,style')) continue; g.selectNodeContents(n); for (const r of g.getClientRects()) if (r.width > 1 && r.height > 1) o.push({ r: [r.left, r.top, r.right, r.bottom], s: n.data.trim(), p, it: p.closest('[data-i]'), px: parseFloat(getComputedStyle(p).fontSize) * (p.ownerSVGElement ? p.getScreenCTM().a : 1) }) }
  return o
}
const cv = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), cg = cv.getContext('2d', { willReadFrequently: true })
const glyph = ch => { cg.clearRect(0, 0, 64, 64); cg.font = `900 44px ${getComputedStyle(document.body).fontFamily}`; cg.textBaseline = 'top'; cg.fillText(ch, 6, 8); return cg.getImageData(0, 0, 64, 64).data.filter((_, i) => i % 4 === 3).join() }
export function missing(str) { const tofu = new Set(['\u{10FFFE}', '\u{EFFFD}', '\uFFFF'].map(glyph)), none = glyph(' '); return [...new Set([...str])].filter(c => !/[\s\u200b\ufe0f]/.test(c)).filter(c => { const g = glyph(c); return g === none || tofu.has(g) }) }
export function fontCheck() {
  const L = ['Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Noto Sans CJK JP', 'BIZ UDPGothic', 'Yu Gothic UI', 'Meiryo']; const w = f => { cg.font = `900 40px ${f}`; return cg.measureText('あア漢字Wi').width }
  const base = w('monospace'), name = L.find(f => w(`"${f}",monospace`) !== base || document.fonts.check(`900 40px "${f}"`) && w(`"${f}",serif`) !== w('serif')), bad = missing('あア漢字永円%'); return { ok: !bad.length, name: name || '(その他の文字)' }
}
window.measure = t => {
  seek(t); const K = window.KAKEAI, D = K.D, o = [], add = (k, m) => o.push([k, m]), card = D.cards.find(c => t >= c.a && t < c.b), ids = K.ids()
  const sub = document.querySelector('#sub'), area = R(sub), T = textRects(sub), board = R(document.querySelector('#board')), desk = R(document.querySelector('#desk'))
  for (const x of T) if (x.r[0] < area[0] - 2 || x.r[2] > area[2] + 2 || x.r[1] < desk[1] + 16 || x.r[3] > 1076) add('字幕', `字幕が枠からはみ出しています「${x.s}」(${fmt(x.r)})`)
  for (const n of document.querySelectorAll('.np')) for (const x of T) if (hit(x.r, R(n))) add('重なり', `字幕と名札が重なっています「${x.s}」`)
  for (const k of ids) {
    const b = K.box[k], c = K.C[k], nm = c.name, cut = window.CUT > 0; if (b[0] < -2 || b[2] > 1922) add('立ち絵', `${nm} が画面の左右からはみ出しています(${fmt(b)})`); if (b[1] < 0) add('立ち絵', `${nm} が画面の上からはみ出しています`)
    for (const x of T) if (hit(b, x.r)) add('重なり', `字幕と ${nm} が重なっています`)
    if (cut) { const o2 = K.box[ids.find(x => x !== k)]; if (hit(b, o2)) add('重なり', 'ツッコミの画面で 2 人が重なっています'); if (window.CUT >= 1) for (const x of textRects(document.querySelector('#big'))) { if (hit(b, x.r, 26)) add('重なり', `ツッコミの描き文字と ${nm} が重なっています「${x.s}」(文字 ${fmt(x.r)}、人 ${fmt(b)})`); if (x.r[0] < 8 || x.r[2] > 1912 || x.r[1] < 0 || x.r[3] > 1076) add('文字切れ', `ツッコミの描き文字が画面からはみ出しています「${x.s}」(${fmt(x.r)})`) } }
    else if (!card || card.kind === 'end') { if (hit(b, [board[0] - 11, board[1], board[2] + 11, board[3]], 4)) add('重なり', `${nm} と資料の板が重なっています(${fmt(b)})`); for (const s of ['#sl', '#sr']) if (hit(b, R(document.querySelector(s)))) add('重なり', `${nm} と上の札が重なっています`) }
    else if (t - card.a > 0.25 && card.b - t > 0.25) for (const x of [...textRects(document.querySelector('#tc')), { r: R(document.querySelector('#tc .hero > *')) }]) if (hit(b, x.r)) add('重なり', `${nm} と題名が重なっています`)
    if (+c.mk.style.opacity && !cut) { const m = R(c.mk); if (hit(m, [board[0], board[1], board[2], board[3]], 8)) add('重なり', 'マークと資料の板が重なっています'); for (const s of ['#sl', '#sr']) if (hit(m, R(document.querySelector(s)), 6)) add('重なり', 'マークと上の札が重なっています') }
  }
  for (const s of ['#sl', '#sr']) { const q = R(document.querySelector(s)); if (hit(q, [board[0] - 11, board[1], board[2] + 11, board[3]])) add('重なり', '上の札と資料の板が重なっています'); if (document.querySelector(s).style.visibility !== 'hidden') for (const x of textRects(document.querySelector(s))) if (x.r[0] < q[0] || x.r[2] > q[2] || x.r[3] > q[3]) add('文字切れ', `上の札の文字が切れています「${x.s}」`) }
  const on = Object.entries(K.F).find(([, f]) => f.e.style.display !== 'none' && f.e.style.display)
  if (on && !(window.CUT > 0) && (!card || card.kind === 'end')) {
    const [id, f] = on, e = f.e, lim = [board[0] + 8, board[1] + 8, board[2] - 8, board[3] - 8], X = textRects(e).filter(x => !x.it || +x.it.style.opacity > 0.2 && !x.it.classList.contains('gh'))
    const still = !e.style.transform || /translateX\(-?0px\)/.test(e.style.transform)
    if (still) for (const x of X) { if (x.r[0] < lim[0] || x.r[2] > lim[2] || x.r[1] < lim[1] - 4 || x.r[3] > lim[3] + 2) add('文字切れ', `図「${id}」の文字が板からはみ出しています「${x.s}」`); if (x.px < 23) add('文字が小さい', `図「${id}」の文字が小さすぎます(${x.px.toFixed(0)}px)「${x.s}」`) }
    if (still) for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) { const a = X[i], b = X[j]; if (a.p === b.p || a.p.contains(b.p) || b.p.contains(a.p)) continue; const h = Math.min(a.r[3] - a.r[1], b.r[3] - b.r[1]); if (Math.min(a.r[2], b.r[2]) - Math.max(a.r[0], b.r[0]) > 4 && Math.min(a.r[3], b.r[3]) - Math.max(a.r[1], b.r[1]) > h * 0.32) add('重なり', `図「${id}」の中で文字が重なっています「${a.s}」と「${b.s}」`) }
    if (still) for (const ic of e.querySelectorAll('.ic')) { const it = ic.closest('[data-i]'); if (it && (+it.style.opacity === 0 || it.classList.contains('gh'))) continue; const a = R(ic); for (const x of X) if (hit(a, x.r, 8)) add('重なり', `図「${id}」の中で絵と文字が重なっています「${x.s}」`) }
    if (still && f.f.type === 'svg') { const vb = e.querySelector('.t-svg svg'), q = R(vb); for (const s of vb.querySelectorAll('image,use')) if (!s.getBoundingClientRect().width) add('図', `図「${id}」の中の絵が出ていません`); for (const x of X) if (vb.contains(x.p) && (x.r[0] < q[0] - 2 || x.r[2] > q[2] + 2 || x.r[1] < q[1] - 2 || x.r[3] > q[3] + 2)) add('文字切れ', `図「${id}」の文字が絵の外に出ています「${x.s}」`) }
  }
  return o
}
window.measureStatic = () => {
  const K = window.KAKEAI, D = K.D, o = []
  for (const [id, f] of Object.entries(K.F)) { if (!f.fit.ok) o.push(['文字切れ', `図「${id}」の文字が、小さくしても枠に入りません。項目を減らすか文を短くします`]); if (!f.fit.head) o.push(['文字切れ', `図「${id}」の見出しが長すぎます。14 字くらいまでにします`]) }
  for (const l of D.lines) { if (l.tk && l.big < 90) o.push(['字幕', `台詞 ${l.i + 1} のツッコミが長く、描き文字が小さくなります(${l.big}px)。12 字以内にします「${l.text}」`]); if (!l.fs) o.push(['字幕', `台詞 ${l.i + 1} の字幕が 2 行に入りません。台詞を分けます「${l.text}」`]) }
  const all = D.lines.map(l => l.text).join('') + document.querySelector('#stage').textContent, m = missing(all); if (m.length) o.push(['文字の欠け', `この PC の文字にない字があります: ${m.join(' ')}`])
  return { bad: o, sizes: Object.fromEntries(Object.entries(K.F).filter(([k]) => k[0] !== '@').map(([k, f]) => [k, f.fit.size])), sub: D.lines.map(l => l.fs) }
}
