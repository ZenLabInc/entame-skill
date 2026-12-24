// variety-telop の描画の本体。時刻 t を渡すと、その瞬間の絵を作る(時計に頼らないので、コマ落ちしない)
// Rendering engine. Telop.seek(t) draws the exact frame for time t (no wall clock, so no dropped frames).
(function () {
  'use strict'
  const { FONT_ROLES, STYLES, EMOTIONS, BOX_TYPES } = window.TELOP_DATA, CAM = window.TELOP_CAMERA
  const NS = 'http://www.w3.org/2000/svg'
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
  const lerp = (a, b, p) => a + (b - a) * p
  const E = {
    out3: p => 1 - Math.pow(1 - p, 3), in3: p => p * p * p, io: p => p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2,
    back: p => { const c = 2.2; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2) },
    elastic: p => p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -9 * p) * Math.sin((p * 10 - .75) * (2 * Math.PI / 3)) + 1,
    bounce: p => { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + .75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + .9375; return n * (p -= 2.625 / d) * p + .984375 }
  }
  // 決まった乱数(同じ台本なら毎回同じ絵) / deterministic noise in [-1, 1]
  const rnd = (a, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; h ^= h >>> 16; return ((h >>> 0) / 4294967295) * 2 - 1 }

  // ── 出方・出ている間・消え方 / entrance, hold loop, exit ──
  // whole(p)・char(p, i, n, seed, em) は { x, y, s, sx, sy, r, o, blur, clip, b } のうち要るものを返す(x,y は px、r は度)
  // Each returns any of { x, y, s, sx, sy, r, o, blur, clip, b }. x/y in px, r in degrees, clip = visible fraction from the left.
  const ANIM = {
    in: {
      ban: { dur: .42, whole: (p, em) => p < .3 ? { s: lerp(2.7, 1, E.in3(p / .3)), o: clamp(p / .08) } : { s: 1 + .07 * Math.sin((p - .3) * 40) * (1 - p), x: rnd(Math.floor(p * 26), 1) * em * .16 * (1 - p), y: rnd(Math.floor(p * 26), 2) * em * .13 * (1 - p) } },
      pop: { dur: .3, whole: p => ({ s: lerp(.3, 1, E.back(p)), o: clamp(p * 4) }) },
      'pop-s': { dur: .15, whole: p => ({ s: lerp(.86, 1, E.out3(p)), o: clamp(p * 3) }) },
      boyon: { dur: .62, whole: p => { const w = Math.sin(p * Math.PI * 3.2) * (1 - p) * .28; return { s: lerp(.2, 1, E.out3(clamp(p * 2.4))), sx: 1 - w, sy: 1 + w, o: clamp(p * 6) } } },
      hop: { step: .045, cdur: .34, char: (p, i, n, sd, em) => ({ y: lerp(em * .7, 0, E.back(p)), s: lerp(.5, 1, E.out3(p)), o: clamp(p * 4) }) },
      fly: { step: .035, cdur: .4, char: (p, i, n, sd, em) => { const q = 1 - E.out3(p); return { x: rnd(sd, i, 1) * em * 3.2 * q, y: (rnd(sd, i, 2) * 2 - .6) * em * q, r: rnd(sd, i, 3) * 200 * q, s: 1 + 1.2 * q, o: clamp(p * 5) } } },
      drop: { step: .055, cdur: .52, char: (p, i, n, sd, em) => ({ y: lerp(-em * 3.2, 0, E.bounce(p)), o: clamp(p * 8) }) },
      yukkuri: { dur: .75, whole: p => ({ o: E.io(p), s: lerp(1.07, 1, E.out3(p)), blur: (1 - E.out3(p)) * 9 }) },
      'yukkuri-down': { dur: .8, whole: (p, em) => ({ o: E.io(p), y: lerp(-em * .28, 0, E.out3(p)) }) },
      wipe: { dur: .3, whole: p => ({ clip: E.out3(p) }) },
      type: { step: .055, cdur: .01, char: p => ({ o: p > 0 ? 1 : 0 }) },
      'slide-l': { dur: .32, whole: (p, em) => ({ x: lerp(-em * 6, 0, E.back(p) * .25 + E.out3(p) * .75), o: clamp(p * 4) }) },
      'slide-r': { dur: .26, whole: (p, em) => ({ x: lerp(em * 6, 0, E.out3(p)), o: clamp(p * 4) }) },
      tilt: { dur: .5, whole: p => ({ r: lerp(-20, 0, E.elastic(p)), s: lerp(.6, 1, E.out3(clamp(p * 2))), o: clamp(p * 5) }) },
      stretch: { step: .03, cdur: .22, char: p => ({ sy: lerp(.1, 1, E.back(p)), sx: lerp(1.3, 1, E.out3(p)), o: clamp(p * 5) }) },
      stamp: { dur: .34, whole: p => p < .45 ? { s: lerp(1.9, 1, E.in3(p / .45)), r: lerp(-10, 0, p / .45), o: clamp(p * 6) } : { s: 1 + .05 * Math.sin((p - .45) * 22) * (1 - p) } },
      fade: { dur: .25, whole: p => ({ o: p }) },
      zoom: { dur: 1.0, whole: p => ({ s: lerp(1.16, 1, E.out3(p)), o: clamp(p * 2.2) }) },
      sink: { step: .05, cdur: .5, char: (p, i, n, sd, em) => ({ y: lerp(-em * .7, 0, E.bounce(p)), o: clamp(p * 14) }) },
      cut: { dur: 0 }
    },
    loop: {
      purupuru: { char: (t, i, n, sd, em) => { const k = Math.floor(t * 14); return { x: rnd(sd, i, k) * em * .028, y: rnd(sd, i + 77, k) * em * .028, r: rnd(sd, i + 31, k) * 2 } } },
      'shake-decay': { whole: (t, em) => { const d = Math.exp(-t * 5), k = Math.floor(t * 24); return { x: rnd(k, 5) * em * .1 * d, y: rnd(k, 6) * em * .08 * d } } },
      sway: { char: (t, i) => ({ r: Math.sin(t * 5 + i * .9) * 3.2, y: Math.sin(t * 5 + i * .9 + 1.2) * 2 }) },
      wave: { char: (t, i, n, sd, em) => ({ y: -Math.abs(Math.sin(t * 5.2 - i * .55)) * em * .12 }) },
      float: { whole: (t, em) => ({ y: Math.sin(t * 2.4) * em * .05 }) },
      tremble: { char: (t, i, n, sd, em) => { const k = Math.floor(t * 9); return { x: rnd(sd, i, k) * em * .012, y: rnd(sd, i + 9, k) * em * .016 } }, whole: t => ({ o: .9 + .1 * (rnd(Math.floor(t * 9), 3) * .5 + .5) }) },
      wiggle: { whole: t => ({ r: Math.sin(t * 8) * 1.3 }) },
      shine: { char: (t, i, n) => { const x = ((t * .9) % 1.7) * (n + 6) - 3 - i; return { b: 1 + .7 * Math.exp(-x * x / 3) } } },
      bounce: { char: (t, i, n, sd, em) => ({ y: -Math.abs(Math.sin(t * 7 + rnd(sd, i) * 3)) * em * .1, r: Math.sin(t * 7 + i) * 2.5 }) },
      pulse: { whole: t => ({ s: 1 + .025 * Math.sin(t * 11) }) },
      droop: { whole: (t, em) => ({ y: Math.min(t, 3) * em * .02 }) }
    },
    out: {
      cut: { dur: 0 },
      fade: { dur: .2, whole: p => ({ o: 1 - p }) },
      'pop-out': { dur: .13, whole: p => ({ s: lerp(1, 1.12, p), o: 1 - p }) },
      'slide-out': { dur: .2, whole: (p, em) => ({ x: em * 5 * E.in3(p), o: 1 - p }) }
    }
  }

  // ── 飾り / decorations(b = { w, h, em } 文字の箱。戻り値の ext は点検に使う外側への広がり) ──
  const star = (x, y, r, k = .32) => { let d = ''; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, q = i % 2 ? r * k : r; d += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1) } return d + 'Z' }
  const DECO = {
    band(b) { const px = b.em * .6, py = b.em * .26, x = -px, y = -py, w = b.w + px * 2, h = b.h + py * 2, bar = b.em * .16
      return { back: `<rect x="${x}" y="${y + b.em * .07}" width="${w}" height="${h}" rx="${b.em * .1}" fill="rgba(0,0,0,.35)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${b.em * .1}" fill="#0f1b3d" fill-opacity=".93" stroke="#fff" stroke-width="${b.em * .045}"/><rect x="${x + b.em * .12}" y="${y + b.em * .14}" width="${bar}" height="${h - b.em * .28}" fill="#ffe600"/>`, ext: { l: px + b.em * .03, r: px + b.em * .03, t: py + b.em * .03, b: py + b.em * .1 }, shift: bar * .7 } },
    ribbon(b) { const px = b.em * .75, py = b.em * .22, x = -px, y = -py, w = b.w + px * 2, h = b.h + py * 2, t = b.em * .5, n = b.em * .22, o = b.em * .14
      const tail = (sx, dir) => `<path d="M${sx} ${y + o} L${sx + dir * t} ${y + o} L${sx + dir * (t - n)} ${y + o + h / 2} L${sx + dir * t} ${y + o + h} L${sx} ${y + o + h} Z" fill="#8f0012"/>`
      return { back: tail(x + b.em * .1, -1) + tail(x + w - b.em * .1, 1) + `<rect x="${x}" y="${y + b.em * .06}" width="${w}" height="${h}" fill="rgba(0,0,0,.3)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#rb${b.id})"/><rect x="${x}" y="${y + b.em * .07}" width="${w}" height="${b.em * .03}" fill="#ffd84a"/><rect x="${x}" y="${y + h - b.em * .1}" width="${w}" height="${b.em * .03}" fill="#ffd84a"/>`, defs: `<linearGradient id="rb${b.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f22a3a"/><stop offset="1" stop-color="#b80016"/></linearGradient>`, ext: { l: px + t, r: px + t, t: py, b: py + o } } },
    burst(b) { // 爆発の形:トゲを大小交互に、外から 黒→白→赤→明るい赤 / spiky burst, long and short spikes
      const cx = b.w / 2, cy = b.h / 2, e = b.em, rx = b.w / 2 + e * .5, ry = b.h / 2 + e * .42, N = Math.max(16, Math.round((b.w + b.h) / e * 1.9)), pts = g => { let p = ''; for (let i = 0; i < N * 2; i++) { const a = (i + (i % 2 ? 0 : rnd(b.id, i, 2) * .3)) / (N * 2) * Math.PI * 2, q = Math.pow(Math.pow(Math.abs(Math.cos(a)), 2.6) + Math.pow(Math.abs(Math.sin(a)), 2.6), -1 / 2.6), sp = i % 2 ? 0 : e * (i % 4 ? .34 : .62) * (1 + rnd(b.id, i) * .25); p += `${(cx + Math.cos(a) * (rx * q * .9 + sp + g)).toFixed(1)},${(cy + Math.sin(a) * (ry * q * .9 + sp * .8 + g)).toFixed(1)} ` } return p }
      const o = pts(0), inn = pts(-e * .2)
      return { back: `<g class="dz"><polygon points="${o}" fill="#141414" stroke="#141414" stroke-width="${e * .26}" stroke-linejoin="miter" stroke-miterlimit="3" transform="translate(${e * .07} ${e * .1})"/><polygon points="${o}" fill="#fff" stroke="#fff" stroke-width="${e * .15}" stroke-linejoin="miter" stroke-miterlimit="3"/><polygon points="${o}" fill="#d4000f"/><polygon points="${inn}" fill="url(#bu${b.id})"/></g>`, defs: `<radialGradient id="bu${b.id}"><stop offset="0" stop-color="#ff7a2a"/><stop offset=".6" stop-color="#f0181f"/><stop offset="1" stop-color="#d4000f"/></radialGradient>`,
        ext: (() => { const P = o.trim().split(' ').map(v => v.split(',').map(Number)), X = P.map(v => v[0]), Y = P.map(v => v[1]), m = e * .1; return { l: m - Math.min(...X), r: Math.max(...X) - b.w + m * 1.6, t: m - Math.min(...Y), b: Math.max(...Y) - b.h + m * 2 } })(),
        update(g, t) { const z = g.querySelector('.dz'); if (z) { const s = 1 + .025 * (Math.floor(t * 12) % 2); z.setAttribute('transform', `translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`); return s } return 0 } } },
    bikkuri(b) { const e = b.em, mk = (x, y, dir) => [-28, 0, 28].map((a, i) => { const r = (a - 90 + dir * 38) * Math.PI / 180, l = e * (i === 1 ? .46 : .34), x1 = x + Math.cos(r) * e * .12, y1 = y + Math.sin(r) * e * .12, x2 = x + Math.cos(r) * (e * .12 + l), y2 = y + Math.sin(r) * (e * .12 + l); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#141414" stroke-width="${e * .15}"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffe600" stroke-width="${e * .075}"/>` }).join('')
      return { front: `<g stroke-linecap="round">${mk(b.in0 - e * .08, e * .02, -1)}${mk(b.w - b.in0 + e * .08, e * .02, 1)}</g>`, ext: { l: e * .5, r: e * .5, t: e * .5, b: 0 } } },
    anger(b) { const e = b.em, x = b.w + e * .1, y = -e * .05, q = e * .2, g = e * .07; const arcs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => `M${sx * (g + q)} ${sy * g} Q${sx * g} ${sy * g} ${sx * g} ${sy * (g + q)}`).join(' ')
      return { front: `<g class="dz" transform="translate(${x} ${y})"><path d="${arcs}" fill="none" stroke="#fff" stroke-width="${e * .17}" stroke-linecap="round"/><path d="${arcs}" fill="none" stroke="#e60012" stroke-width="${e * .09}" stroke-linecap="round"/></g>`, ext: { l: 0, r: e * .5, t: e * .4, b: 0 },
        update(gr, t) { const z = gr.querySelector('.dz'), s = 1 + .16 * Math.abs(Math.sin(t * 9)); z.setAttribute('transform', `translate(${x} ${y}) scale(${s.toFixed(3)})`); return s } } },
    kira(b) { const e = b.em, P = [[-e * .25, e * .1, .26], [b.w * .22, -e * .32, .15], [b.w + e * .22, -e * .08, .3], [b.w + e * .05, b.h + e * .02, .16], [-e * .05, b.h - e * .05, .13]]
      return { front: P.map((p, i) => `<path class="dk" d="${star(0, 0, e * p[2])}" transform="translate(${p[0]} ${p[1]})" fill="#fff" stroke="#ffb800" stroke-width="${e * .03}" stroke-linejoin="round"/>`).join(''), ext: { l: e * .5, r: e * .5, t: e * .45, b: e * .15 },
        update(g, t) { let sg = 0; g.querySelectorAll('.dk').forEach((el, i) => { const s = .35 + .65 * Math.abs(Math.sin(t * 4.2 + i * 1.7)); el.setAttribute('transform', `translate(${P[i][0]} ${P[i][1]}) rotate(${(t * 40 + i * 30).toFixed(1)}) scale(${s.toFixed(3)})`); sg += s * (i + 1) }); return sg + t } } },
    tatesen(b) { const e = b.em, N = Math.max(6, Math.round(b.w / e * 1.6)); let s = ''
      for (let i = 0; i < N; i++) { const x = (i + .5) / N * b.w + rnd(b.id, i) * e * .08, l = e * (.38 + (rnd(b.id, i, 4) * .5 + .5) * .5); s += `<line class="dl" data-l="${l}" x1="${x}" y1="${-e * .5}" x2="${x}" y2="${-e * .5 + l}" stroke="#2a2f7a" stroke-width="${e * .05}" stroke-linecap="round" opacity=".9"/>` }
      return { back: s, ext: { l: 0, r: 0, t: e * .52, b: 0 }, update(g, t) { const p = E.out3(clamp(t / .5)); g.querySelectorAll('.dl').forEach(el => el.setAttribute('y2', -e * .5 + el.dataset.l * p)); return p } } },
    awa(b) { const e = b.em, x = -e * .2, y = b.h + e * .02; return { front: [[0, 0, .17], [-.3, .26, .11], [-.5, .46, .07]].map(c => `<circle cx="${x + c[0] * e}" cy="${y + c[1] * e}" r="${c[2] * e}" fill="#fff" stroke="#2f6fd0" stroke-width="${e * .045}"/>`).join(''), ext: { l: e * .8, r: 0, t: 0, b: e * .58 } } },
    hatena(b) { const e = b.em, x = b.w + e * .38, y = b.h * .5 - e * .25
      return { front: `<g class="dz" transform="translate(${x} ${y}) rotate(14)"><text font-size="${e * 1.15}" y="${e * .4}" style="font-family:${b.family};font-weight:${b.weight}" fill="#141414" stroke="#141414" stroke-width="${e * .3}">?</text><text font-size="${e * 1.15}" y="${e * .4}" style="font-family:${b.family};font-weight:${b.weight}" fill="#fff" stroke="#fff" stroke-width="${e * .2}">?</text><text font-size="${e * 1.15}" y="${e * .4}" style="font-family:${b.family};font-weight:${b.weight}" fill="#ffd400">?</text></g>`, ext: { l: 0, r: e * .95, t: e * .35, b: e * .1 },
        update(g, t) { const z = g.querySelector('.dz'), r = 14 + Math.sin(t * 5) * 9, yy = y - Math.abs(Math.sin(t * 5)) * e * .08; z.setAttribute('transform', `translate(${x} ${yy.toFixed(1)}) rotate(${r.toFixed(2)})`); return r } } },
    blush(b) { const e = b.em, x = b.w + e * .16, y = b.h * .5; return { front: [0, 1, 2].map(i => `<line x1="${x + i * e * .17 + e * .1}" y1="${y - e * .2}" x2="${x + i * e * .17 - e * .02}" y2="${y + e * .2}" stroke="#fff" stroke-width="${e * .14}" stroke-linecap="round"/>`).join('') + [0, 1, 2].map(i => `<line x1="${x + i * e * .17 + e * .1}" y1="${y - e * .2}" x2="${x + i * e * .17 - e * .02}" y2="${y + e * .2}" stroke="#ff5c8a" stroke-width="${e * .065}" stroke-linecap="round"/>`).join(''), ext: { l: 0, r: e * .75, t: 0, b: 0 } } }
  }

  // ── 文字の測り方と行の分け方 / measuring and line breaking ──
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  // 画数の多い漢字は、極太のままだと中のすき間がつぶれる。墨の量を測り、混んだ字だけ 1〜2 段細い太さにする
  // Dense kanji clog at the heaviest weight: measure the ink and use a lighter weight for those glyphs only
  const inkMemo = new Map()
  function inkOf(ch, font) { // 字の四角に占める墨の割合 / share of the em box covered by ink
    const key = ch + font.used; if (inkMemo.has(key)) return inkMemo.get(key)
    cv.clearRect(0, 0, 100, 100); cv.fillStyle = '#000'; cv.font = `${font.weight} 80px ${font.family}`; cv.fillText(ch, 10, 80)
    const d = cv.getImageData(0, 0, 100, 100).data; let v = 0; for (let i = 3; i < d.length; i += 4) v += d[i]
    inkMemo.set(key, v / 255 / 6400); return v / 255 / 6400
  }
  function thin(c, font) { // c.wt = 太さ、c.fat = 太らせる量の倍率 / weight, and how much of the style's "fat" to apply
    const k = /[\u4e00-\u9fff]/.test(c.ch) ? inkOf(c.ch, font) : 0
    c.wt = font.weight === 900 && k > .6 ? (k > .66 ? 700 : 800) : font.weight; c.fat = k > (font.weight === 900 ? .6 : .4) ? .35 : 1
  }
  const NO_HEAD = new Set([...'、。,.,.!?!?」』)】〉》)]ー〜~…‥っゃゅょぁぃぅぇぉッャュョァィゥェォ々ゝ・:;:;%%'])
  const NO_TAIL = new Set([...'「『(【〈《(['])
  const isHira = s => /^[\u3041-\u309fー]+$/.test(s)
  const installed = new Map()
  function hasFont(f) { // 入っている字体かどうかを、幅の違いで見る / detect an installed family by comparing widths
    if (/^(serif|sans-serif|monospace)$/.test(f)) return true
    if (installed.has(f)) return installed.get(f)
    const s = 'mmmwwwあ永国0123ABCxyz&!', test = base => { cv.font = `80px ${base}`; const a = cv.measureText(s).width; cv.font = `80px "${f}", ${base}`; return Math.abs(cv.measureText(s).width - a) > .01 }
    const ok = test('monospace') || test('serif'); installed.set(f, ok); return ok
  }
  function fontFor(role, lang, over) {
    const R = FONT_ROLES[role] || FONT_ROLES.gothic
    let list = lang === 'en' ? [...R.en, ...R.ja] : [...R.ja, ...R.en]
    if (over && over[role]) list = [].concat(over[role], list)
    const used = list.find(hasFont) || 'sans-serif'
    const generic = role === 'mincho' ? 'serif' : 'sans-serif'
    return { family: list.map(f => /^(serif|sans-serif)$/.test(f) ? f : `"${f}"`).concat(generic).join(', '), weight: R.weight, used }
  }
  function parseText(raw) { // *強調* と改行を読む / parse *accent* marks and line breaks
    const out = []; let acc = false
    for (const ch of String(raw).replace(/\r/g, '')) { if (ch === '*') { acc = !acc; continue } out.push({ ch, acc, nl: ch === '\n' }) }
    return out
  }
  function breakPoints(chars, lang) { // 改行してよい場所(文字の番号の前) / indexes where a line may start
    const text = chars.map(c => c.ch).join(''), ok = new Set()
    if (lang === 'en' || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(text)) { for (let i = 1; i < chars.length; i++) if (chars[i - 1].ch === ' ' && chars[i].ch !== ' ') ok.add(i); return ok }
    let segs
    try { segs = [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)].map(s => s.segment) } catch { segs = [...text] }
    let pos = 0, prev = ''
    for (const s of segs) {
      const head = [...s][0]
      const attach = pos === 0 || NO_HEAD.has(head) || NO_TAIL.has([...prev].pop()) || (isHira(s) && [...s].length <= 3) || /^[\s]+$/.test(s) || (/^[0-9A-Za-z]+$/.test(s) && /[0-9A-Za-z]$/.test(prev))
      if (!attach) ok.add(pos)
      pos += [...s].length; prev = s
    }
    return ok
  }
  function layoutText(raw, st, font, px, maxW, maxLines, lang) {
    let chars = parseText(raw)
    const forced = chars.some(c => c.nl)
    const n0 = chars.filter(c => !c.nl).length
    const track = (st.track || 0)
    // 英数字は縁取りの分だけ字の間を空ける(太い縁で字がつぶれないように) / open up Latin letters by the outline width
    const latin = Math.min(.1, Math.max(0, ...(st.layers || []).map(l => l.r)) * .6 + (st.fat || 0))
    const mixed = st.kana && /[\u4e00-\u9fff\u30a1-\u30fa]/.test(raw)
    const sizeOf = (c, i) => (mixed && !c.acc && /[\u3041-\u309f、。]/.test(c.ch) ? st.kana : 1) * (c.acc && st.accent ? st.accent.s || 1 : 1) * (st.grow ? lerp(1, st.grow, n0 > 1 ? i / (n0 - 1) : 0) : 1)
    for (let scale = 1; ; scale *= .94) {
      const fpx = px * scale
      cv.font = `${font.weight} ${fpx}px ${font.family}`
      const m = cv.measureText('国永Agj'), asc = m.fontBoundingBoxAscent || fpx * .88, desc = m.fontBoundingBoxDescent || fpx * .12
      let k = 0
      const items = chars.map(c => { if (c.nl) return { ...c, w: 0, s: 1 }; const s = sizeOf(c, k++); return { ...c, s, w: (cv.measureText(c.ch).width + (track + (/[!-~]/.test(c.ch) ? latin : c.ch === ' ' ? .16 + latin : 0)) * fpx) * s } })
      // 行に分ける / split into lines
      let lines = []
      if (forced) { let cur = []; for (const it of items) { if (it.nl) { lines.push(cur); cur = [] } else cur.push(it) } lines.push(cur) }
      else {
        const flat = items, total = flat.reduce((a, c) => a + c.w, 0)
        if (total <= maxW || maxLines <= 1) lines = [flat]
        else {
          const bp = [...breakPoints(flat, lang)].sort((a, b) => a - b), pre = [0]; for (const c of flat) pre.push(pre[pre.length - 1] + c.w)
          const wid = (a, b) => { let x = a, y = b; while (x < y && flat[x].ch === ' ') x++; while (y > x && flat[y - 1].ch === ' ') y--; return pre[y] - pre[x] }
          let best = null
          const need = Math.min(maxLines, Math.max(2, Math.ceil(total / maxW)))
          for (let L = need; L <= maxLines && !best; L++) {
            const pick = (start, left, acc) => { // 一番長い行が一番短くなる分け方 / minimize the widest line
              if (left === 1) { const w = Math.max(acc.w, wid(start, flat.length)); if (!best || w < best.w) best = { w, cuts: acc.cuts.slice() }; return }
              for (const b of bp) { if (b <= start) continue; const w = Math.max(acc.w, wid(start, b)); if (best && w >= best.w) continue; acc.cuts.push(b); pick(b, left - 1, { w, cuts: acc.cuts }); acc.cuts.pop() }
            }
            pick(0, L, { w: 0, cuts: [] })
            if (best && best.w > maxW && L < maxLines) best = null
          }
          if (!best) lines = [flat]
          else { let a = 0; for (const b of [...best.cuts, flat.length]) { lines.push(flat.slice(a, b)); a = b } }
        }
      }
      lines = lines.map(l => { let a = 0, b = l.length; while (a < b && l[a].ch === ' ') a++; while (b > a && l[b - 1].ch === ' ') b--; return l.slice(a, b) }).filter(l => l.length)
      const smax = Math.max(1, ...items.map(c => c.s)), lmax = lines.map(l => Math.max(1, ...l.map(c => c.s)))
      const LH = (asc + desc) * (lines.length > 1 ? 1.06 : 1) * (st.grow ? 1 : Math.min(smax, 1.12))
      const widths = lines.map(l => l.reduce((a, c) => a + c.w, 0)), W = Math.max(1, ...widths)
      if (W <= maxW + .5 && lines.length <= maxLines || scale < .58) {
        const out = []; let idx = 0
        // だんだん大きくなる型は、行ごとに一番大きい字の高さで行を送る / growing text: advance each line by its own tallest glyph
        let gy = 0; const gb = lmax.map((m, li) => { const y = gy + asc * m * .82; gy += (asc * .82 + desc) * m * (li < lmax.length - 1 ? 1.14 : 1); return y })
        lines.forEach((l, li) => { let x = (W - widths[li]) / 2; const base = st.grow ? gb[li] : li * LH + asc * (st.grow ? smax * .82 : 1) + (LH - asc - desc) / 2; for (const c of l) { if (c.ch.trim()) out.push({ ch: c.ch, acc: c.acc, s: c.s, cx: x + c.w / 2, base, line: li, i: idx++ }); x += c.w } })
        const H = st.grow ? gy : lines.length * LH
        // 行と行の間(em)。字の高さは大きさの 0.8 倍とみなす / space between rows, taking glyphs as 0.8 em tall
        const row = li => out.filter(c => c.line === li), lineGap = lines.length < 2 ? null : Math.min(...lines.slice(1).map((_, k) => Math.min(...row(k + 1).map(c => c.base - .8 * c.s * fpx)) - Math.max(...row(k).map(c => c.base + .06 * c.s * fpx)))) / fpx
        return { lineGap, chars: out, w: W, h: H, lines: lines.length, px: fpx, scale, asc, desc, fits: W <= maxW + .5 && lines.length <= maxLines, lineText: lines.map(l => l.map(c => c.ch).join('')) }
      }
    }
  }

  // ── 場所 / positions ──
  function stageInfo(w, h, script) {
    const orient = h > w * 1.1 ? 'portrait' : 'landscape'
    const U = script.unit || (orient === 'portrait' ? w * 90 / 1080 : h * 104 / 1080)
    let safe = orient === 'portrait' ? { l: w * 60 / 1080, t: h * 240 / 1920, r: w * 180 / 1080, b: h * 460 / 1920 } : { l: w * .05, t: h * .05, r: w * .05, b: h * .05 }
    const s = script.safe && (script.safe[orient] || (Array.isArray(script.safe) ? script.safe : null))
    if (s) { const f = (v, d) => v <= 1 ? v * d : v; safe = { l: f(s[0], w), t: f(s[1], h), r: f(s[2], w), b: f(s[3], h) } }
    return { w, h, orient, U, safe, sx: safe.l, sy: safe.t, sw: w - safe.l - safe.r, sh: h - safe.t - safe.b }
  }
  function anchorOf(S, pos, at, U) { // → { x, y, ax, ay, band, maxW }。ax/ay は 0=左/上 .5=中 1=右/下
    if (at) { const x = at[0] <= 1 ? at[0] * S.w : at[0], y = at[1] <= 1 ? at[1] * S.h : at[1]; return { x, y, ax: .5, ay: .5, band: null, maxW: Math.max(U * 2, 2 * Math.min(x - S.sx, S.sx + S.sw - x)) } }
    const L = S.sx, R = S.sx + S.sw, T = S.sy, B = S.sy + S.sh, C = (L + R) / 2, land = S.orient === 'landscape'
    const inset = land ? U * .1 : 0
    const P = {
      bottom: { x: C, y: B - inset, ax: .5, ay: 1, band: 'bottom', maxW: S.sw * (land ? .92 : 1) },
      top: { x: C, y: T + U * (land ? 1.15 : 2.2), ax: .5, ay: 0, band: 'top', maxW: S.sw * (land ? .9 : 1) },
      center: { x: C, y: (T + B) / 2, ax: .5, ay: .5, band: null, maxW: S.sw * .96 },
      'top-left': { x: L, y: T, ax: 0, ay: 0, band: 'top', maxW: S.sw * (land ? .56 : 1) },
      'top-right': { x: R, y: T, ax: 1, ay: 0, band: 'top', maxW: S.sw * (land ? .4 : 1) },
      'bottom-left': { x: L, y: B, ax: 0, ay: 1, band: 'bottom', maxW: S.sw * .5 },
      'bottom-right': { x: R, y: B, ax: 1, ay: 1, band: 'bottom', maxW: S.sw * .5 },
      left: { x: L, y: (T + B) / 2, ax: 0, ay: .5, band: null, maxW: S.sw * .45 },
      right: { x: R, y: (T + B) / 2, ax: 1, ay: .5, band: null, maxW: S.sw * .45 },
      note: { x: L + U * .1, y: T + U * 1.05, ax: 0, ay: 0, band: 'top', maxW: S.sw * (land ? .5 : 1) },
      'name': { x: L + U * .3, y: B - U * (land ? 2.2 : 3.2), ax: 0, ay: 1, band: null, maxW: S.sw * .6 }
    }
    return P[pos] || P.bottom
  }

  // ── 山場の演出 / effects for the big moments ──
  const FX = ['zoom', 'shake', 'lines', 'flash', 'dark', 'gloom', 'rays', 'kira', 'board']
  const fxOf = v => [].concat(v || []).flatMap(x => String(x).split(/[\s,+]+/)).filter(x => { if (x && !FX.includes(x)) throw new Error(`その演出はない / unknown fx: ${x} (${FX.join(' ')})`); return x })
  let CAMS = [], GRADES = []
  function buildFx() { // 寄り・揺れは同時に 1 つ。後から始まったものが勝つ / one camera move at a time; the later one wins
    const W = S.w, H = S.h, f = (v, d) => Math.abs(v) <= 1 ? v * d : v
    CAMS = ITEMS.filter(it => it.fx.includes('zoom') || it.fx.includes('shake')).map(it => {
      const zoom = it.fx.includes('zoom'), sh = it.fx.includes('shake'), z = zoom ? +(it.raw.zoom || 1.15) : 1.035, fo = it.raw.focus || [.5, .5]
      return { a: it.start, b: zoom ? it.end : Math.min(it.end, it.start + .7), z, x: f(fo[0], W), y: f(fo[1], H), amp: sh ? W * (S.orient === 'portrait' ? .022 : .013) : 0, d: zoom ? .14 : .05, drift: zoom ? .012 : 0 }
    }).sort((a, b) => a.a - b.a)
    CAMS.forEach((c, i) => { if (CAMS[i + 1]) c.b = Math.min(c.b, CAMS[i + 1].a) }); CAMS = CAMS.filter(c => c.b - c.a > .05)
    GRADES = ITEMS.filter(it => it.fx.includes('gloom')).map(it => ({ a: it.start, b: it.end, s: .15 })).concat(ITEMS.filter(it => it.fx.includes('board') && it.raw.board === 'blur').map(it => ({ a: it.start, b: it.end, blur: S.U * .2 })))
  }
  // 重ねる順:板 → 暗さ → 線 → 光 / the board always sits under the other effects
  function drawFx(t) {
    const g = document.getElementById('fx'), W = S.w, H = S.h, R = Math.hypot(W, H) * .56; let o = '', n = 0
    const P = (cx, cy, a, r) => `${(cx + Math.cos(a) * r[0]).toFixed(1)} ${(cy + Math.sin(a) * r[1]).toFixed(1)}`
    for (const it of ITEMS) {
      if (!it.fx.length || t < it.start || t >= it.end) continue
      const q = t - it.start, inn = clamp(q / .16), id = `x${it.i}`, c = it.raw.center || [.5, .47], cx = c[0] <= 1 ? c[0] * W : c[0], cy = c[1] <= 1 ? c[1] * H : c[1]
      if (it.fx.includes('board')) { // 番組の板:元の映像を柄の背景で隠し、ワイプの窓だけを見せる / a patterned board; only the wipe windows show footage
        const u = S.U, c = it.raw.board || '#ffcf1a', off = (q * u * .5) % (u * 1.6), w = u * .8
        if (c === 'blur') o += `<radialGradient id="${id}b" cx=".5" cy=".5" r=".75"><stop offset=".3" stop-color="#0a0c24" stop-opacity=".25"/><stop offset="1" stop-color="#05061a" stop-opacity=".72"/></radialGradient><rect width="${W}" height="${H}" fill="url(#${id}b)"/>`
        else { o += `<rect width="${W}" height="${H}" fill="${c}"/><g opacity=".34">`; for (let x = -H - u * 1.6; x < W + u; x += u * 1.6) o += `<path d="M${(x + off).toFixed(1)} ${H} l${H} ${-H} h${w} l${-H} ${H} Z" fill="#fff"/>`
        o += `</g><radialGradient id="${id}b" cx=".5" cy=".5" r=".75"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient><rect width="${W}" height="${H}" fill="url(#${id}b)"/>` }
        n += c === 'blur' ? 11 : Math.round(q * 300) + 11 }
      if (it.fx.includes('gloom')) {
        o += `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0a3c" stop-opacity=".88"/><stop offset=".55" stop-color="#14145a" stop-opacity=".45"/><stop offset="1" stop-color="#05051e" stop-opacity=".7"/></linearGradient><rect width="${W}" height="${H}" fill="url(#${id}g)" opacity="${inn.toFixed(2)}"/>`
        const N = Math.round(W / S.U * 3.2); for (let i = 0; i < N; i++) { const x = (i + .5 + rnd(i, 5) * .35) / N * W, l = H * (.16 + .2 * (rnd(i, 6) * .5 + .5)) * E.out3(clamp(q / .4)), w = S.U * (.018 + .02 * (rnd(i, 7) * .5 + .5)); o += `<path d="M${(x - w).toFixed(1)} 0 h${(w * 2).toFixed(1)} L${x.toFixed(1)} ${l.toFixed(1)} Z" fill="#8f9bff" opacity=".6"/>` }
        n += Math.round(clamp(q / .4) * 50) + 100 * it.i
      }
      if (it.fx.includes('dark')) { o += `<radialGradient id="${id}d" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${R}"><stop offset=".25" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".88"/></radialGradient><rect width="${W}" height="${H}" fill="url(#${id}d)" opacity="${inn.toFixed(2)}"/>`; n += Math.round(inn * 50) * 7 + 3 * it.i }
      if (it.fx.includes('rays')) { const N = 18, rot = q * .22; let d = ''; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2 + rot, w = Math.PI / N * .52; d += `M${cx} ${cy} L${P(cx, cy, a - w, [R * 1.2, R * 1.2])} L${P(cx, cy, a + w, [R * 1.2, R * 1.2])} Z ` }
        o += `<radialGradient id="${id}r" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${R}"><stop offset=".12" stop-color="#fffbe0" stop-opacity=".08"/><stop offset="1" stop-color="#ffeaa0" stop-opacity=".5"/></radialGradient><path d="${d}" fill="url(#${id}r)" opacity="${inn.toFixed(2)}"/>`; n += Math.round(q * 300) }
      if (it.fx.includes('kira')) {
        o += `<radialGradient id="${id}k" cx=".5" cy=".5" r=".72"><stop offset=".45" stop-color="#ffd6ec" stop-opacity="0"/><stop offset="1" stop-color="#ff9ed2" stop-opacity=".8"/></radialGradient><rect width="${W}" height="${H}" fill="url(#${id}k)" opacity="${inn.toFixed(2)}"/>`
        for (let i = 0; i < 34; i++) { const a = rnd(i, 1, 3) * Math.PI, k = 1 + rnd(i, 2, 3) * .22, x = W / 2 + Math.cos(a) * W * .46 * k, y = H / 2 + Math.sin(a) * H * .44 * k - q * S.U * .16, s = Math.abs(Math.sin(q * 3.4 + i * 1.3)), r = S.U * (.12 + .3 * (rnd(i, 4) * .5 + .5)) * (.3 + .7 * s); o += i % 3 ? `<path d="${star(x, y, r, .2)}" fill="#fff" opacity="${(.5 + .5 * s).toFixed(2)}"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * .8).toFixed(1)}" fill="#fff" opacity=".45"/>` }
        n += Math.round(q * 300) + 5 }
      if (it.fx.includes('lines')) { // 集中線。1 秒に 12 回引き直す / focus lines, redrawn 12 times a second
        const k = Math.floor(q * 12), N = 96; let w = '', b = ''
        for (let i = 0; i < N; i++) { const a = (i + rnd(i, k, 1) * .5) / N * Math.PI * 2, ri = 1 + .5 * (rnd(i, k, 2) * .5 + .5) * (i % 3 ? 1 : .3), h = .006 + .016 * (rnd(i, k, 3) * .5 + .5), e = q < .1 ? 1.25 : 1, d = `M${P(cx, cy, a, [W * .4 * ri * e, H * .42 * ri * e])} L${P(cx, cy, a - h, [R * 1.35, R * 1.35])} L${P(cx, cy, a + h, [R * 1.35, R * 1.35])} Z `; if (i % 3 === 1) b += d; else w += d }
        o += `<path d="${b}" fill="#111"/><path d="${w}" fill="#fff"/>`; n += k * 13 + 7 }
      if (it.fx.includes('flash') && q < .15) { o += `<rect width="${W}" height="${H}" fill="#fff" opacity="${(.85 * (1 - q / .15)).toFixed(2)}"/>`; n += Math.round(q * 1000) }
    }
    if (o) { // ワイプの中には線を引かない / keep the effects out of wipe windows
      const hole = ITEMS.filter(it => it.type === 'wipe' && it.rect && t >= it.start + (it.inDur || 0) * .55 && t < it.end - it.outDur).map(it => { const b = S.U * .04; return `<rect x="${it.rect[0] + it.ext.l + b}" y="${it.rect[1] + it.ext.t + b}" width="${it.w - b * 2}" height="${it.h - b * 2}" rx="${S.U * .16}" fill="#000"/>` }).join('')
      if (hole) o = `<mask id="fxm" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${hole}</mask><g mask="url(#fxm)">${o}</g>`
    }
    if (o || g.dataset.on) { g.innerHTML = o; g.dataset.on = o ? 1 : '' }
    mix(n)
  }

  // ── 台本をそろえる / normalize the script ──
  const pick = (o, orient) => (o && o[orient]) ? Object.assign({}, o, o[orient]) : o
  function normalize(script, S, lang, duration) {
    const src = (script.telops || []).map((t, k) => Object.assign({ _k: k }, pick(t, S.orient))).filter(t => !(t.only && t.only !== S.orient) && !t.skip && !(duration && +(t.t != null ? t.t : t.start || 0) >= duration)) // 動画より後ろのものは外す / drop items past the end of the video
    const items = src.map((t, i) => {
      const type = t.type && BOX_TYPES[t.type] ? t.type : 'text'
      let style = null, stName = null
      if (type === 'text') { stName = t.style || EMOTIONS[t.emotion] || (t.type && (STYLES[t.type] ? t.type : EMOTIONS[t.type])) || 'normal'; if (!STYLES[stName]) { stName = EMOTIONS[stName] || 'normal' } style = Object.assign({}, STYLES[stName]) }
      const def = type === 'text' ? style : BOX_TYPES[type]
      const pickText = k => { const en = t[k + '_en'], ja = t[k]; return lang === 'en' ? (en != null ? en : ja) : (ja != null ? ja : en) }
      let text = type === 'name' ? pickText('name') : pickText('text')
      if (text == null) text = ''
      if (type === 'text') { const w = lang === 'en' ? (style.wrapEn || style.wrap) : style.wrap; if (w && text && !String(text).startsWith(w[0])) text = w[0] + text + w[1] }
      const start = +(t.t != null ? t.t : t.start != null ? t.start : 0)
      return { i, id: t.id || `#${i + 1}`, type, styleName: type === 'text' ? stName : type, style, text: String(text), label: pickText('label'), role: pickText('role'), raw: t, start, end: t.end != null ? +t.end : t.dur != null ? start + +t.dur : null,
        pos: t.pos || (t.at ? null : (def.pos || (type === 'title' ? 'top-left' : type === 'side' ? 'top-right' : type === 'name' ? 'name' : type === 'wipe' ? 'top-right' : 'bottom'))), at: t.at || null,
        fx: fxOf(t.fx !== undefined ? t.fx : def.fx), inName: t.in || def.in || 'pop-s', loopName: t.loop !== undefined ? t.loop : def.loop, outName: t.out || def.out || 'cut', sfx: t.sfx !== undefined ? t.sfx : def.sfx, noEn: lang === 'en' && t.text_en == null && t.name_en == null && type !== 'wipe' && /[\u3040-\u30ff\u4e00-\u9fff]/.test(String(text)) }
    })
    const plain = s => s.replace(/[*\s]/g, '')
    for (const it of items) {
      if (it.end == null) {
        if (it.type === 'title' || it.type === 'side') it.end = duration || it.start + 10
        else {
          const n = plain(it.text).length, need = lang === 'en' ? n / 15 : n / 6
          let e = it.start + clamp(need + .8, 1.4, 5)
          const nx = items.filter(o => o !== it && o.type === it.type && o.pos === it.pos && !o.at && o.start > it.start + .2).sort((a, b) => a.start - b.start)[0]
          if (nx && nx.start < e) e = Math.max(it.start + .5, nx.start - .03)
          it.end = e; it.autoEnd = true
        }
      }
      if (duration && it.end > duration) it.end = duration
      const A = ANIM.in[it.inName] || ANIM.in['pop-s'], O = ANIM.out[it.outName] || ANIM.out.cut
      it.A = A; it.O = O; it.Lp = it.loopName ? ANIM.loop[it.loopName] : null
      it.outDur = Math.min(O.dur || 0, Math.max(0, (it.end - it.start) * .3))
    }
    return items
  }

  // ── 組み立て / build ──
  let S = null, ITEMS = [], OPT = {}, layer = null, FONTS_USED = {}
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const accHtml = s => esc(s).replace(/\*([^*]+)\*/g, '<span class="acc">$1</span>').replace(/\n/g, '<br>')

  function buildText(it) {
    const st = it.style, raw = it.raw, lang = OPT.lang
    const font = fontFor(st.font, lang, OPT.fonts); FONTS_USED[st.font] = font.used
    const A = anchorOf(S, it.pos, it.at, S.U)
    const px = S.U * (st.size || 1) * (raw.size || 1)
    const maxR = Math.max(0, ...(st.layers || []).map(l => l.r)) + (raw.edge ? (raw.edge === true ? .06 : +raw.edge) : 0) + (st.depth ? Math.max(Math.abs(st.depth.x), Math.abs(st.depth.y)) : 0) + (st.shadow ? Math.max(Math.abs(st.shadow.x), Math.abs(st.shadow.y)) : 0)
    const dExt = { band: 1.3, ribbon: 2.6, kira: .75, bikkuri: .65, hatena: .8, blush: .6, anger: .35 }[st.deco] || 0
    const maxW = (raw.maxWidth ? raw.maxWidth * S.w : A.maxW) - px * (Math.max(maxR * 2, st.deco === 'burst' ? 2.5 : 0) + dExt)
    const maxLines = raw.lines || (it.styleName.startsWith('sfx-') ? 1 : S.orient === 'portrait' ? 3 : 2)
    if (raw.color) { if (st.layers && st.layers.length) st.layers = st.layers.map((l, i) => i === 0 ? { r: l.r, c: raw.color } : l); else st.fill = [raw.color, raw.color] }
    if (raw.fill) st.fill = [].concat(raw.fill)
    if (raw.edge && st.layers) { const o = st.layers[st.layers.length - 1] || { r: 0 }; st.layers = [...st.layers, { r: o.r + (raw.edge === true ? .06 : +raw.edge), c: lum(o.c || '#fff') > .5 ? '#141414' : '#ffffff' }] }
    const L = layoutText(it.text, st, font, px, Math.max(px * 1.5, maxW), maxLines, lang)
    const em = L.px, n = L.chars.length, id = it.i
    const l0 = L.chars.filter(c => c.line === 0), b = { w: L.w, h: L.h, in0: l0.length ? Math.max(0, (L.w - (l0[l0.length - 1].cx - l0[0].cx) - em * l0[0].s) / 2) : 0, em, id, family: font.family.replace(/"/g, "'"), weight: font.weight }
    const deco = st.deco && DECO[st.deco] && !(st.deco === 'tatesen' && it.fx.includes('gloom')) ? DECO[st.deco](b) : null
    const plate = plateOf(raw.plate !== undefined ? raw.plate : st.plate, b, maxR * em)
    const R = maxR * em, ext = { l: R, r: R, t: R, b: R }
    if (deco && deco.ext) for (const k of 'ltrb') ext[k] = Math.max(ext[k], deco.ext[k])
    if (plate) for (const k of 'ltrb') ext[k] = Math.max(ext[k], plate.ext[k])
    // 塗りの色の並び / fill gradient
    const grad = (gid, stops) => `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${-L.asc * .46}" x2="0" y2="${L.asc * .5}">${stops.map((c, i) => { const [col, at] = c.split('@'); return `<stop offset="${at != null ? +at : stops.length > 1 ? i / (stops.length - 1) : 0}" stop-color="${col}"/>` }).join('')}</linearGradient>`
    let defs = grad(`f${id}`, st.fill) + (st.accent ? grad(`a${id}`, st.accent.fill) : '') + (deco && deco.defs || '')
    const off = (L.asc - L.desc) / 2
    for (const c of L.chars) thin(c, font)
    const jit = L.chars.map(c => (st.jitter || 0) * rnd(id + 3, c.i, 9))
    const layers = [] // 下から上へ / bottom to top
    const outer = (st.layers || []).slice().reverse()
    const tx = (c, attrs) => `<g class="c"><text font-size="${em}" y="${off}"${c.wt !== font.weight ? ` style="font-weight:${c.wt}"` : ''} ${attrs(c)}>${esc(c.ch)}</text></g>`
    const strokeLayer = (l, extra = '') => `<g class="ly" ${extra}>${L.chars.map(c => tx(c, () => `fill="${l.c}" stroke="${l.c}" stroke-width="${(l.r * 2 * em).toFixed(2)}"`)).join('')}</g>`
    if (st.depth && outer.length) for (let k = 4; k >= 1; k--) layers.push(strokeLayer({ r: outer[0].r, c: st.depth.c }, `transform="translate(${st.depth.x * em * k / 4} ${st.depth.y * em * k / 4})"`)) // 厚み / extruded thickness
    if (st.shadow && outer.length) layers.push(strokeLayer({ r: outer[0].r, c: st.shadow.c }, `transform="translate(${st.shadow.x * em} ${st.shadow.y * em})"`))
    if (st.glow) layers.push(strokeLayer({ r: (outer[0] ? outer[0].r : .03), c: st.glow.c }, `style="filter:blur(${(st.glow.r * em * .5).toFixed(1)}px)"`), strokeLayer({ r: (outer[0] ? outer[0].r : .03), c: st.glow.c }, `style="filter:blur(${(st.glow.r * em * .22).toFixed(1)}px)"`))
    for (const l of outer) layers.push(strokeLayer(l))
    const fillOf = c => st.multi ? st.multi[c.i % st.multi.length] : (c.acc && st.accent ? `url(#a${id})` : `url(#f${id})`)
    layers.push(`<g class="ly">${L.chars.map(c => tx(c, c => `fill="${fillOf(c)}"` + (st.fat ? ` stroke="${fillOf(c)}" stroke-width="${(st.fat * c.fat * 2 * em).toFixed(2)}"` : ''))).join('')}</g>`)
    const div = document.createElement('div'); div.className = 'tl'; div.dataset.id = it.id
    const shift = deco && deco.shift || 0
    div.innerHTML = `<svg xmlns="${NS}" width="${L.w}" height="${L.h}" style="font-family:${font.family.replace(/"/g, "'")};font-weight:${font.weight}"><defs>${defs}</defs><g class="whole"><g class="db">${plate ? plate.back : ''}${deco && deco.back || ''}</g><g class="tx" transform="translate(${shift} 0)">${layers.join('')}</g><g class="df">${deco && deco.front || ''}</g><rect class="bounds" x="${-ext.l}" y="${-ext.t}" width="${L.w + ext.l + ext.r}" height="${L.h + ext.t + ext.b}" fill="none" stroke="none"/></g></svg>`
    div.style.width = L.w + 'px'; div.style.height = L.h + 'px'
    layer.appendChild(div)
    const lys = [...div.querySelectorAll('.ly')].map(g => [...g.children])
    // 落ちてくる型は、下の行から先に落とす(上の行を通り抜けないように) / falling text lands bottom line first, so nothing drops through a line above
    const ord = L.chars.map(c => c.i); if (it.inName === 'drop' || it.inName === 'sink') L.chars.slice().sort((a, b) => b.line - a.line || a.i - b.i).forEach((c, k) => { ord[c.i] = k })
    Object.assign(it, { ord, el: div, whole: div.querySelector('.whole'), bounds: div.querySelector('.bounds'), decoEl: div, deco, lys, L, em, n, jit, anchor: A, w: L.w, h: L.h, ext, rot: (raw.rot != null ? raw.rot : st.rot || 0), skew: st.skew || 0, seed: id * 13 + 7,
      x: A.x - L.w * A.ax + (A.ax === 0 ? ext.l : A.ax === 1 ? -ext.r : 0), y: A.y - L.h * A.ay + (A.ay === 0 ? ext.t : A.ay === 1 ? -ext.b : 0), chars: n0(it.text), shrink: L.scale, lines: L.lines, fits: L.fits, lineText: L.lineText })
  }
  // 下敷き:細かい背景の上でも読めるように、字の後ろに敷く帯 / a plate behind the text for busy footage
  function plateOf(v, b, R) {
    if (!v) return null
    const c = v === true || v === 'dark' ? 'rgba(12,14,30,.78)' : v === 'light' ? 'rgba(255,255,255,.86)' : v, e = b.em, px = R + e * .24, py = Math.max(e * .02, R * .7), k = e * .22, x = -px, y = -py, w = b.w + px * 2, h = b.h + py * 2
    return { back: `<path d="M${x + k} ${y} L${x + w} ${y} L${x + w - k} ${y + h} L${x} ${y + h} Z" fill="${c}"/><path d="M${x + k} ${y} L${x + w} ${y} l${-e * .018} ${e * .05} L${x + k - e * .018} ${y + e * .05} Z M${x + e * .018} ${y + h - e * .05} L${x + w - k + e * .018} ${y + h - e * .05} L${x + w - k} ${y + h} L${x} ${y + h} Z" fill="${v === 'light' ? '#141414' : '#fff'}" opacity=".9"/>`, ext: { l: px, r: px, t: py, b: py } }
  }
  const lum = c => { cv.fillStyle = '#000'; cv.fillStyle = c; const m = /^#(..)(..)(..)/.exec(cv.fillStyle), v = m ? m.slice(1).map(x => parseInt(x, 16)) : (cv.fillStyle.match(/[\d.]+/g) || [0, 0, 0]).map(Number); return (v[0] * .299 + v[1] * .587 + v[2] * .114) / 255 }
  const n0 = s => s.replace(/[*\s]/g, '').length

  function buildBox(it) {
    const raw = it.raw, u = S.U, div = document.createElement('div'); div.className = it.type === 'wipe' ? 'tl wipe-tl' : 'tl box-tl'; div.dataset.id = it.id
    const font = fontFor('ui', OPT.lang, OPT.fonts); FONTS_USED.ui = font.used
    const A = anchorOf(S, it.pos, it.at, u)
    let html = '', w = 0, h = 0
    const box = document.createElement('div'); box.className = 'box b-' + it.type; box.style.fontFamily = font.family; box.style.setProperty('--u', u + 'px')
    if (raw.color) box.style.setProperty('--c', raw.color)
    if (it.type === 'title') { html = (it.label ? `<span class="lab">${accHtml(it.label)}</span>` : '') + `<span class="main">${accHtml(it.text)}</span>`; if (!it.label) box.classList.add('nolab') }
    else if (it.type === 'side') html = (it.label ? `<span class="lab"><span>${accHtml(it.label)}</span></span>` : '') + `<span class="main"><span>${accHtml(it.text)}</span></span>`
    else if (it.type === 'name') html = (it.role ? `<span class="role">${accHtml(it.role)}</span>` : '') + `<span class="nm">${accHtml(it.text)}</span>`
    else if (it.type === 'wipe') {
      const s = raw.src || [.35, .2, .3, .4], fx = v => v <= 1 ? v * S.w : v, fy = v => v <= 1 ? v * S.h : v
      const sw = fx(s[2]), sh = fy(s[3]); w = (raw.width || (S.orient === 'portrait' ? .34 : .2)) * S.w; h = w * sh / sw
      box.style.width = w + 'px'; box.style.height = h + 'px'; html = it.label ? `<span class="lab">${accHtml(it.label)}</span>` : ''
      it.src = [fx(s[0]), fy(s[1]), sw, sh]
    }
    box.innerHTML = html; div.appendChild(box); layer.appendChild(div)
    // 幅に入るまで字を小さくする / shrink until it fits
    let k = 1
    if (it.type !== 'wipe') { for (; k > .55 && box.offsetWidth > A.maxW; k *= .94) box.style.setProperty('--u', u * k * .94 + 'px') }
    w = box.offsetWidth; h = box.offsetHeight
    const padB = it.type === 'wipe' && it.label ? u * .22 : 0, pad = it.type === 'wipe' ? u * .05 : 0
    div.style.width = w + 'px'; div.style.height = h + 'px'
    Object.assign(it, { el: div, box, w, h, em: u, n: 0, anchor: A, ext: { l: pad, r: pad, t: pad, b: pad + padB }, rot: raw.rot || 0, skew: 0, seed: it.i * 13 + 7, x: A.x - w * A.ax + (A.ax === 0 ? pad : A.ax === 1 ? -pad : 0), y: A.y - h * A.ay + (A.ay === 0 ? pad : A.ay === 1 ? -pad - padB : 0), chars: n0(it.text + (it.label || '') + (it.role || '')), shrink: k, lines: 1, fits: it.type === 'wipe' || box.offsetWidth <= A.maxW + 1, lineText: [it.text] })
  }

  function restRect(it) { // 止まっているときの外枠 / bounding box at rest
    apply(it, null)
    const r = (it.bounds || it.box).getBoundingClientRect()
    const e = it.bounds ? { l: 0, r: 0, t: 0, b: 0 } : it.ext
    return [r.left - e.l, r.top - e.t, r.width + e.l + e.r, r.height + e.t + e.b]
  }
  const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]

  const area = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]))
  const boardAt = t => ITEMS.some(o => o.fx.includes('board') && t >= o.start && t < o.end) // 板の間は、元の映像の顔は見えない / footage is hidden under a board
  function faceHit(it, r) { // その間に映っている顔を、どれだけ隠すか(寄りの演出で動く分も入れる) / share of any visible face covered, camera moves included
    let m = 0
    for (const f of OPT.faces || []) { const a = Math.max(it.start, f.t ? f.t[0] : 0), b = Math.min(it.end, f.t ? f.t[1] : 1e9); if (b - a < .05) continue
      const q = f.rect.map((v, i) => v <= 1 ? v * (i % 2 ? S.h : S.w) : v)
      for (const k of [.15, .5, .9]) { const t = a + (b - a) * k; if (boardAt(t)) continue; m = Math.max(m, area(r, CAM.rect(CAM.at(CAMS, t, S.w, S.h), q)) / (q[2] * q[3])) } }
    return m
  }
  function avoidFaces(it, order) { // 顔や、先に出ているテロップにかぶるときに逃がす。at を書いたものは場所を動かさず、縮めるだけ / move, re-wrap or shrink; an item with "at" keeps its place and only shrinks
    if (it.type !== 'text' || it.raw.avoid === false) return
    const others = order.filter(o => o !== it && o.placed && o.rect && o.type !== 'wipe' && o.start < it.end - .07 && it.start < o.end - .07)
    const lap = r => Math.max(0, ...others.map(o => area(r, o.rect) / Math.min(r[2] * r[3], o.rect[2] * o.rect[3]))), fl = it.at ? .1 : .02, ol = it.at ? .1 : .02
    if (faceHit(it, it.rect) < fl && lap(it.rect) < ol) return
    const keep = { raw: it.raw, pos: it.pos }, tries = [], base = it.raw.size || 1
    for (const pos of it.at || keep.raw.pos ? [keep.pos] : [keep.pos, 'top', 'center']) for (const lines of [undefined, 1, 2]) for (const k of [1, .9, .8, .7, .6, .5]) tries.push({ pos, lines, k, cost: (1 - k) + (pos === keep.pos ? 0 : .16) + (!lines ? 0 : keep.raw.lines ? .12 : .01) })
    tries.sort((a, b) => a.cost - b.cost)
    const put = c => { it.el.remove(); it.raw = Object.assign({}, keep.raw, { size: base * c.k }, c.lines ? { lines: c.lines } : {}); it.pos = c.pos; it.style = Object.assign({}, STYLES[it.styleName]); buildText(it); it.rect = null; it.rect = restRect(it); if (!it.at) { it.x += Math.max(0, S.sx - it.rect[0]) - Math.max(0, it.rect[0] + it.rect[2] - S.sx - S.sw); it.y += Math.max(0, S.sy - it.rect[1]) - Math.max(0, it.rect[1] + it.rect[3] - S.sy - S.sh) } it.rect = null; it.rect = restRect(it) }
    for (const c of tries) { put(c); const r = it.rect
      if (it.fits && faceHit(it, r) < fl && lap(r) < ol && r[2] <= S.sw + 2 && r[3] <= S.sh + 2) { it.moved = `${c.pos !== keep.pos ? c.pos + ' ' : ''}${c.k < 1 ? Math.round(c.k * 100) + '%' : ''}${c.lines ? ` ${c.lines} 行` : ''}`.trim(); return } }
    put({ pos: keep.pos, k: 1 })
  }

  function place() { // 同じ帯で重なるものは、上か下へずらして積む / stack items that collide in the same band
    const order = ITEMS.slice().sort((a, b) => a.start - b.start || a.i - b.i), gap = S.U * .1
    for (const it of order) {
      it.rect = restRect(it)
      const band = it.anchor.band; if (!band || it.raw.stack === false) { if (it.raw.stack !== false) avoidFaces(it, order); it.placed = true; continue }
      for (let guard = 0; guard < 6; guard++) {
        const o = order.find(o => o !== it && o.rect && o.placed && o.anchor.band === band && o.start < it.end - .02 && it.start < o.end - .02 && hit(o.rect, it.rect)); if (!o) break
        const dy = band === 'bottom' ? (o.rect[1] - gap) - (it.rect[1] + it.rect[3]) : (o.rect[1] + o.rect[3] + gap) - it.rect[1]
        it.y += dy; it.rect[1] += dy; it.stacked = (it.stacked || 0) + 1
      }
      // 安全な範囲の外へ出た分は、内側へ戻す / nudge back inside the safe area
      const r = it.rect, dx = r[2] <= S.sw ? Math.max(0, S.sx - r[0]) - Math.max(0, r[0] + r[2] - S.sx - S.sw) : 0, dy2 = r[3] <= S.sh ? Math.max(0, S.sy - r[1]) - Math.max(0, r[1] + r[3] - S.sy - S.sh) : 0
      if (dx || dy2) { it.x += dx; it.y += dy2; r[0] += dx; r[1] += dy2 }
      avoidFaces(it, order)
      it.placed = true
    }
    for (const it of ITEMS) { it.placed = true; it.rect = restRect(it) }
  }

  // ── その時刻の絵 / draw one moment ──
  let sig = 0
  const mix = v => { sig = (sig * 31 + Math.round(v * 1e4)) | 0 }
  function apply(it, t) {
    const el = it.el
    if (t === null) sig = 7
    if (t !== null && (t < it.start || t >= it.end)) { if (el.style.display !== 'none') el.style.display = 'none'; return }
    if (el.style.display === 'none') el.style.display = ''
    const local = t === null ? 1e3 : t - it.start, rest = t === null
    const A = it.A, O = it.O, Lp = it.Lp, em = it.em
    let W = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, o: 1, blur: 0, clip: 1 }
    const merge = (W, d) => { if (!d) return; if (d.x) W.x += d.x; if (d.y) W.y += d.y; if (d.s != null) W.s *= d.s; if (d.sx != null) W.sx *= d.sx; if (d.sy != null) W.sy *= d.sy; if (d.r) W.r += d.r; if (d.o != null) W.o *= d.o; if (d.blur) W.blur += d.blur; if (d.clip != null) W.clip *= d.clip; if (d.b != null) W.b = (W.b || 1) * d.b }
    const inDur = A.dur != null ? A.dur : (A.step * Math.max(0, it.n - 1) + A.cdur)
    it.inDur = inDur
    if (!rest) {
      if (A.whole && local < A.dur) merge(W, A.whole(clamp(local / A.dur), em))
      const lt = Math.max(0, local - inDur * .6)
      if (Lp && Lp.whole) merge(W, Lp.whole(lt, em))
      if (O.whole && it.outDur > 0) { const p = (t - (it.end - it.outDur)) / it.outDur; if (p > 0) merge(W, O.whole(clamp(p), em)) }
    }
    if (W.s > 1.12 && it.rect) W.s = Math.min(W.s, Math.max(1.12, Math.min(S.w * .96 / it.rect[2], S.h * .9 / it.rect[3]))) // 大きく出るときも画面からはみ出さない / never blow past the frame
    const cx = it.w / 2, cy = it.h / 2
    el.style.transform = `translate(${(it.x + W.x).toFixed(2)}px,${(it.y + W.y).toFixed(2)}px)`
    el.style.opacity = W.o >= .999 ? '' : W.o.toFixed(3)
    el.style.filter = W.blur > .05 ? `blur(${W.blur.toFixed(1)}px)` : ''
    el.style.clipPath = W.clip < .999 ? `inset(-300px ${((1 - W.clip) * (it.w + 300)).toFixed(1)}px -300px -300px)` : ''
    mix(it.i + 1); mix(W.x); mix(W.y); mix(W.s); mix(W.sx); mix(W.sy); mix(W.r); mix(W.o); mix(W.blur); mix(W.clip)
    if (it.whole) {
      it.whole.setAttribute('transform', `translate(${cx} ${cy}) rotate(${(it.rot + W.r).toFixed(3)}) skewX(${it.skew}) scale(${(W.s * W.sx).toFixed(4)} ${(W.s * W.sy).toFixed(4)}) translate(${-cx} ${-cy})`)
      const lt = rest ? 1e3 : Math.max(0, local - inDur * .6)
      for (let i = 0; i < it.n; i++) {
        const c = it.L.chars[i], C = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, o: 1 }
        if (!rest) {
          if (A.char) merge(C, A.char(clamp((local - it.ord[i] * A.step) / A.cdur), i, it.n, it.seed, em))
          if (Lp && Lp.char) merge(C, Lp.char(lt, i, it.n, it.seed, em))
        }
        const sc = c.s * C.s, tr = `translate(${(c.cx + C.x).toFixed(2)} ${(c.base - (it.L.asc - it.L.desc) / 2 * c.s + C.y).toFixed(2)}) rotate(${(it.jit[i] + C.r).toFixed(2)}) scale(${(sc * C.sx).toFixed(4)} ${(sc * C.sy).toFixed(4)})`
        const top = it.lys.length - 1
        for (let k = 0; k <= top; k++) { const g = it.lys[k][i]; g.setAttribute('transform', tr); if (C.o < .999) g.setAttribute('opacity', C.o.toFixed(3)); else g.removeAttribute('opacity'); if (k === top) { if (C.b && C.b > 1.01) g.style.filter = `brightness(${C.b.toFixed(2)})`; else if (g.style.filter) g.style.filter = '' } }
        mix(C.x); mix(C.y); mix(C.s); mix(C.sx); mix(C.sy); mix(C.r); mix(C.o); mix(C.b || 1)
      }
      if (it.deco && it.deco.update) mix(it.deco.update(it.whole, rest ? 1e3 : local) || 0)
    } else {
      it.box.style.transform = `rotate(${(it.rot + W.r).toFixed(3)}deg) scale(${(W.s * W.sx).toFixed(4)},${(W.s * W.sy).toFixed(4)})`
    }
  }

  function paths() { // 出てくる途中の文字が、ほかのテロップの上を通らないかを測る / where each telop travels while it enters
    for (const it of ITEMS) {
      it.path = []; if (it.type !== 'text' || !(it.inDur > .1)) continue
      const o = it.el.style.display
      for (let k = 1; k <= 10; k++) { const t = it.start + it.inDur * k / 11; if (t >= it.end) break; apply(it, t); if (+(it.el.style.opacity || 1) < .3) continue
        const R = (it.ext.t || 0) * .4; it.path.push({ t, rects: it.lys[it.lys.length - 1].filter(g => +(g.getAttribute('opacity') || 1) > .3).map(g => { const r = g.getBoundingClientRect(); return [r.left - R, r.top - R, r.width + R * 2, r.height + R * 2].map(Math.round) }) }) }
      it.el.style.display = o
    }
  }

  const Telop = {
    ANIM, DECO,
    async init(script, opt = {}) {
      OPT = Object.assign({ lang: script.lang || 'ja' }, opt); FONTS_USED = {}; installed.clear()
      const stage = document.getElementById('stage'), w = OPT.width || innerWidth, h = OPT.height || innerHeight
      stage.style.width = w + 'px'; stage.style.height = h + 'px'
      layer = document.getElementById('layer'); layer.innerHTML = ''; ITEMS = []
      for (const f of OPT.fontFaces || []) { try { const ff = new FontFace(f.family, `url(${f.url})`, { weight: f.weight || '100 900' }); await ff.load(); document.fonts.add(ff) } catch (e) { console.warn('font load failed: ' + f.family) } }
      await document.fonts.ready
      S = stageInfo(w, h, script)
      ITEMS = normalize(script, S, OPT.lang, OPT.duration || script.duration || 0)
      buildFx()
      for (const it of ITEMS) (it.type === 'text' ? buildText : buildBox)(it)
      place(); paths()
      const sf = document.getElementById('safe'); sf.style.left = S.sx + 'px'; sf.style.top = S.sy + 'px'; sf.style.width = S.sw + 'px'; sf.style.height = S.sh + 'px'
      Telop.seek(-1)
      return Telop.info()
    },
    seek(t) {
      sig = 7; drawFx(t); for (const it of ITEMS) apply(it, t)
      const bg = document.getElementById('bg'); if (bg.style.display === 'block') { const c = CAM.at(CAMS, t, S.w, S.h); bg.style.transformOrigin = '0 0'; bg.style.transform = `scale(${c.z}) translate(${-c.l}px,${-c.t}px)`; const g = GRADES.find(g => t >= g.a && t < g.b); bg.style.filter = g ? (g.blur ? `blur(${g.blur}px)` : `saturate(${g.s})`) : '' }
      return sig
    },
    mask(id) { // 1 本のテロップの「塗り」だけを白で見せる(読みやすさの点検用)。null で戻す / show only one telop's fill in white, for the legibility check
      const st = document.getElementById('stage'); st.classList.toggle('masking', id != null)
      for (const it of ITEMS) it.el.classList.toggle('mk', it.i === id)
    },
    info() {
      return { stage: { w: S.w, h: S.h, orient: S.orient, U: S.U, safe: [S.sx, S.sy, S.sw, S.sh] }, lang: OPT.lang, fonts: FONTS_USED, cams: CAMS, grades: GRADES,
        items: ITEMS.map(it => ({ i: it.i, id: it.id, type: it.type, style: it.styleName, text: it.text.replace(/\*/g, ''), start: it.start, end: it.end, autoEnd: !!it.autoEnd, inDur: it.inDur || 0, outDur: it.outDur, in: it.inName, loop: it.loopName || null, out: it.outName, sfx: it.sfx || null, pos: it.pos || 'at', rect: it.rect.map(v => Math.round(v * 10) / 10), chars: it.chars, lines: it.lines, lineText: it.lineText, shrink: Math.round(it.shrink * 100) / 100, fits: it.fits, stacked: it.stacked || 0, src0: it.raw._k, noEn: it.noEn, fx: it.fx, moved: it.moved || null, lineGap: it.L ? it.L.lineGap : null, em: it.em, path: it.path, plate: !!it.raw.plate, edge: !!it.raw.edge, say: it.raw.say || null,
          hole: it.type === 'wipe' ? (() => { const b = S.U * .075; return [it.rect[0] + it.ext.l + b, it.rect[1] + it.ext.t + b, it.w - b * 2, it.h - b * 2] })() : null, src: it.src || null, replay: it.type === 'wipe' && it.raw.replay != null ? +it.raw.replay : null })) }
    },
    debug(on, faces) { // 安全な範囲と顔の四角を見せる / show the safe area and face boxes
      document.getElementById('safe').style.display = on ? 'block' : 'none'
      document.querySelectorAll('.face').forEach(e => e.remove())
      if (on) for (const f of faces || []) { const d = document.createElement('div'); d.className = 'face'; d.style.cssText = `display:block;left:${f[0]}px;top:${f[1]}px;width:${f[2]}px;height:${f[3]}px`; document.getElementById('stage').appendChild(d) }
    },
    background(url) { const bg = document.getElementById('bg'); if (!url) { bg.style.display = 'none'; return Promise.resolve() } return new Promise(ok => { bg.onload = bg.onerror = () => ok(); bg.src = url; bg.style.display = 'block' }) },
    fontCheck(list) { installed.clear(); return list.map(f => [f, hasFont(f)]) }
  }
  window.Telop = Telop
  window.READY = true
})()
