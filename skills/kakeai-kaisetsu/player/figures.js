// 資料の図。data-i が出てくる順番。文字は枠に合わせて自動で小さくし、下限でも入らなければ不合格にする
import { icon } from './icons.js'
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const SEG = new Intl.Segmenter('ja', { granularity: 'word' }), HI = /^[ぁ-ゖー]/, PART = /(は|が|を|に|で|と|も|の|て|から|まで|って|より|なら|ば|し|ね|よ)$/
export function phrases(s, fine = false) {
  const W = [...SEG.segment(s)].map(x => x.segment), o = []
  for (const w of W) {
    const p = o.at(-1); if (!p) { o.push(w); continue }
    const z = p.at(-1), punct = /[、。!?!?…\s]/.test(z) || (/[」』)・]/.test(z) && !HI.test(w)), open = /[「『((]$/.test(p), close = /^[、。!?!?…」』)ー〜・%%]/.test(w)
    const cut = !close && !open && !/っ$/.test(p) && !(/[0-90-9][^、。]*(から|より)$/.test(p) && /^[0-90-9]/.test(w)) && (punct || (/[0-90-9](分|秒|時間|年|年代|月|日|個|本|枚|人|回|倍|度|円|%|%)$/.test(p) && /^[一-龠]{2}|^[一-龠][ぁ-ゖ]/.test(w)) || (/[ぁ-ゖ]/.test(z) && !HI.test(w) && !/^(お|ご)$/.test(p) && !/^(方|物|目|中|的|者|用|化|性|合|込|上|年|月|日|人)/.test(w)) || (HI.test(w) && p.length >= 4 && PART.test(p) && w.length >= 2 && !/^(から|まで|って|には|では|とは|です|ます|ない|なら|ので|のに|だけ|くらい|ぐらい|ほど|こと|もの|よう|いる|ある|いく|くる|する|した|して|みる|しまう|でしょ|だよ|だね|んだ|なの|ても|でも|たら|しか|など|さん|ちゃん)/.test(w)))
    if (cut && !(!fine && p.length <= 3 && /[をがにやのと]$/.test(p) && w.length <= 2)) o.push(w);
    else o[o.length - 1] += w
  }
  return o
}
export const rich = s => { const raw = String(s ?? ''), bare = raw.replace(/[{}]/g, ''), cuts = new Set(), soft = new Set(); let n = 0; for (const l of bare.split('\n')) { for (const [o, f] of [[cuts, false], [soft, true]]) { let k = n; for (const p of phrases(l, f)) { k += p.length; o.add(k) } } n += l.length + 1 } let h = '', i = 0; for (const c of raw) { if (c === '{') h += '<b class="em">'; else if (c === '}') h += '</b>'; else { if (i && c !== '\n') h += cuts.has(i) ? '<wbr>' : soft.has(i) ? '<wbr class="s">' : ''; h += c === '\n' ? '<br>' : esc(c); i += c.length } } return h }
const o = x => typeof x === 'string' ? { text: x } : x
const mark = s => { const m = /^[◎○〇△×✕]$/.exec(String(s).trim()); return m ? `<span class="mk ${'◎○〇'.includes(m[0]) ? 'g' : m[0] === '△' ? 'y' : 'r'}">${m[0]}</span>` : rich(s) }
const sub = s => s ? `<small>${rich(s)}</small>` : ''
const B = {
  title: f => `<div class="t-title"><div data-i="1">${f.icon ? icon(f.icon, 'huge') : ''}<h1>${rich(f.text)}</h1></div>${f.sub ? `<p data-i="2">${rich(f.sub)}</p>` : ''}</div>`,
  bullets: f => `<div class="t-bul n${f.items.length}">${f.items.map(o).map((x, i) => `<div class="card c${i % 4}" data-i="${i + 1}"><i>${x.icon ? icon(x.icon) : i + 1}</i><div class="tx">${rich(x.text)}${sub(x.sub)}</div></div>`).join('')}</div>`,
  table: f => `<table class="t-tab k${f.cols.length}"><tr>${f.cols.map((c, i) => `<th class="h${i}${c ? '' : ' nil'}">${rich(c)}</th>`).join('')}</tr>${f.rows.map((r, i) => `<tr data-i="${i + 1}">${r.map((c, k) => k ? `<td>${mark(c)}</td>` : `<th>${rich(c)}</th>`).join('')}</tr>`).join('')}</table>`,
  versus: f => `<div class="t-vs"><div class="two">${['left', 'right'].map((s, i) => `<section class="v${i}" data-i="${i + 1}"><h3>${rich(f[s].title)}</h3>${f[s].icon ? icon(f[s].icon, 'big') : ''}<ul>${f[s].items.map(x => `<li>${rich(x)}</li>`).join('')}</ul></section>`).join('<b class="vs">VS</b>')}</div>${f.verdict ? `<p class="verdict" data-i="3">${rich(f.verdict)}</p>` : ''}</div>`,
  steps: f => `<div class="t-step m${f.items.length}">${f.items.map(o).map((x, i) => `<div class="st c${i % 4}" data-i="${i + 1}">${i ? '<svg class="ar" viewBox="0 0 40 60"><path d="M6 6l26 24L6 54z"/></svg>' : ''}<em>${i + 1}</em>${x.icon ? icon(x.icon, 'big') : ''}<div class="tx">${rich(x.text)}${sub(x.sub)}</div></div>`).join('')}</div>`,
  timeline: f => `<div class="t-time">${f.items.map((x, i) => `<div class="ev c${i % 4}" data-i="${i + 1}"><b class="yr">${rich(x.year)}</b><span class="dot"></span><div class="tx">${rich(x.text)}${sub(x.sub)}</div>${x.icon ? icon(x.icon) : ''}</div>`).join('')}</div>`,
  bar: f => { const mx = Math.max(...f.items.map(x => x.value), 1e-9); return `<div class="t-bar">${f.items.map((x, i) => `<div class="br ${x.hl ? 'hl' : ''}" data-i="${i + 1}"><span class="lb">${rich(x.label)}</span><span class="tr"><span class="fl" style="width:${Math.max(1.5, x.value / mx * 100)}%"></span></span><b class="vl"><span class="nu">${esc(x.show ?? x.value.toLocaleString('ja-JP'))}</span><small>${esc(f.unit || '')}</small></b></div>`).join('')}<p class="note">${rich(f.note)}</p></div>` },
  number: f => `<div class="t-num"><div data-i="1">${f.icon ? icon(f.icon, 'huge') : ''}<div class="big"><b>${esc(f.value)}</b><span>${rich(f.unit || '')}</span></div></div>${f.text ? `<p data-i="2">${rich(f.text)}</p>` : ''}</div>`,
  term: f => `<div class="t-term"><div data-i="1" class="w">${f.icon ? icon(f.icon, 'huge') : ''}<div><small>${rich(f.read || 'ことば')}</small><h1>${rich(f.word)}</h1></div></div><p data-i="2">${rich(f.mean)}</p></div>`,
  quote: f => `<div class="t-quo"><div class="qb" data-i="1">${icon(f.icon || 'speech', 'huge')}<blockquote>${rich(f.text)}</blockquote></div><cite data-i="2">${icon('book')}<span>${rich(f.by)}</span></cite></div>`,
  quiz: f => `<div class="t-quiz"><h2 data-i="1">${icon('question')}<span>${rich(f.q)}</span></h2><div class="ch" data-i="1">${f.choices.map((c, i) => `<div class="${i + 1 === f.answer ? 'ok' : 'no'}"><i>${'ABCD'[i]}</i><span>${rich(c)}</span></div>`).join('')}</div><span class="ans" data-i="2"></span></div>`,
  image: f => `<div class="t-img"><div data-i="1" class="ph"><img src="${f.src}" alt=""></div>${f.caption ? `<p data-i="2">${rich(f.caption)}</p>` : ''}${f.credit ? `<small class="cr">${rich(f.credit)}</small>` : ''}</div>`,
  svg: f => `<div class="t-svg">${f.svg}</div>`,
}
const HEADS = { term: 'ことばの意味', quote: '引用', quiz: 'クイズ!', title: '', image: '', svg: '' }
export function build(id, f) {
  const e = document.createElement('div'), h = f.head ?? HEADS[f.type]; e.className = 'fig ty-' + f.type; e.dataset.id = id
  e.innerHTML = (h ? `<header><span class="hd">${f.hicon ? icon(f.hicon) : '<u></u>'}<span class="ht">${rich(h)}</span></span></header>` : '') + `<div class="in ${h ? '' : 'full'}">${B[f.type](f)}</div>`
  if (f.type === 'svg' && f.n === 1 && !e.querySelector('[data-i]')) e.querySelector('svg').dataset.i = 1
  return e
}
const over = e => {
  const c = e.querySelector('.in'), q = c.getBoundingClientRect(); if (c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1) return true
  for (const x of c.querySelectorAll('.card,.st,.ev,.tx,td,th,h1,h2,h3,p,li,section,.two,blockquote,cite,.big,.br,.lb,.yr,.ch>div,.ch span')) {
    if (x.closest('svg')) continue; const r = x.getBoundingClientRect(); if (r.right > q.right + 1 || r.left < q.left - 1 || r.bottom > q.bottom + 1 || r.top < q.top - 1) return true
    if (x.clientWidth && (x.scrollWidth > x.clientWidth + 2 || x.scrollHeight > x.clientHeight + 4 && !/^(H1|H2|H3|P|LI|SPAN|BLOCKQUOTE)$/.test(x.tagName))) return true
  }
  const tr = c.querySelector('.tr'); if (tr && tr.getBoundingClientRect().width < 230) return true
  for (const x of c.querySelectorAll('.st')) { const a = x.querySelector('em').getBoundingClientRect(), b = [...x.children].filter(k => !k.matches('em,.ar')).map(k => k.getBoundingClientRect()), r = x.getBoundingClientRect(); if (Math.min(...b.map(k => k.top)) < a.bottom + 6 || Math.max(...b.map(k => k.bottom)) > r.bottom - 12) return true }
  const g = document.createRange(); for (const x of c.querySelectorAll('td,.t-tab th,.st .tx,.two h3')) { g.selectNodeContents(x); const w = x.getBoundingClientRect(), pd = parseFloat(getComputedStyle(x).fontSize) * (x.matches('td,th') ? 0.3 : 0); for (const r of g.getClientRects()) if (r.width > 1 && (r.left < w.left + pd || r.right > w.right - pd)) return true }
  return false
}
export function fit(e) {
  const big = e.querySelector('.big'); if (big) for (let k = 210; k >= 60; k -= 3) { big.style.fontSize = k + 'px'; if ([...big.children].reduce((a, x) => a + x.offsetWidth, 0) <= 800) break }
  let s; const c = e.querySelector('.in'), yr = [...e.querySelectorAll('.yr')], lb = [...e.querySelectorAll('.lb')], nu = [...e.querySelectorAll('.nu')], un = [...e.querySelectorAll('.vl small')], even = L => { L.forEach(x => { x.style.width = 'auto' }); const w = Math.ceil(Math.max(...L.map(x => x.getBoundingClientRect().width))) + 1; L.forEach(x => { x.style.width = w + 'px' }) }
  for (const [fine, wrap] of [[false, 'normal'], [true, 'normal'], [true, 'anywhere']]) {
    c.style.overflowWrap = wrap; c.classList.toggle('fine', fine)
    for (s = wrap === 'normal' ? 50 : 40; s >= 28; s--) { c.style.fontSize = s + 'px'; if (yr.length) { yr.forEach(y => { y.style.width = 'auto' }); const w = Math.max(...yr.map(y => y.offsetWidth)) + 2; yr.forEach(y => { y.style.width = w + 'px' }); e.querySelector('.t-time').style.setProperty('--yw', w + 'px') } if (lb.length) { lb.forEach(x => { x.style.cssText = 'width:auto;white-space:nowrap' }); const w = Math.max(...lb.map(x => x.offsetWidth)) + 2; lb.forEach(x => { x.style.cssText = `width:${Math.min(w, 330)}px` }); even(nu); even(un) } if (!over(e)) break }
    if (s >= 28) break
  }
  const h = e.querySelector('.ht'); let k = 46; if (h) for (; k >= 30; k--) { h.style.fontSize = k + 'px'; if (h.offsetHeight < k * 1.6 && h.scrollWidth <= h.clientWidth + 1 && h.getBoundingClientRect().right <= e.getBoundingClientRect().right - 30) break }
  return { size: s, ok: s >= 28, head: k >= 30 }
}
