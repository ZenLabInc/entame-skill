// 絵がない人のための 2 人(コードで描いたオリジナル)。クルミ=リス、ギン=銀ぎつね。1000×1000
const K = '#33263a', S = `stroke="${K}" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"`
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${S} ${x}/>`, F = (d, f, o = 1) => `<path d="${d}" fill="${f}" opacity="${o}"/>`
const L = (d, w = 11, col = K) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const E = (x, y, a, b, f, s = 1) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${s ? S : ''}/>`
const PAL = {
  kurumi: { fur: '#f0a765', fur2: '#d98443', cream: '#ffeeda', in: '#ffc2b0', iris: ['#7a3d1c', '#e08a3c'], top: '#ff7f8e', top2: '#e45f74', trim: '#fff4ea', foot: '#d98443', blush: '#ff9c94' },
  gin: { fur: '#c5cfe4', fur2: '#93a1c3', cream: '#fbfcff', in: '#f6c4d4', iris: ['#1d3f7c', '#4fa3ee'], top: '#33558f', top2: '#233d6d', trim: '#ffd45e', foot: '#5a678c', blush: '#f7a9bd' },
}
const eye = (p, x, y, kind, face, dir) => {
  const u = dir
  if (kind === 'closed') return L(`M${x - 42} ${y + 8}Q${x} ${y + 42} ${x + 42} ${y + 8}`, 14) + L(`M${x + u * 42} ${y + 8}l${u * 15} -3M${x + u * 33} ${y + 23}l${u * 15} 8`, 8)
  if (face === 'happy') return L(`M${x - 43} ${y + 20}Q${x} ${y - 46} ${x + 43} ${y + 20}`, 16)
  const w = face === 'surprise' ? 45 : 41, h = face === 'surprise' ? 60 : 55, dx = face === 'think' ? 9 : 0, dy = face === 'think' ? -12 : 0, k = face === 'surprise' ? 0.7 : 1, id = `${x}${kind}`
  let s = `<clipPath id="c${id}"><ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}"/></clipPath><g clip-path="url(#c${id})"><rect x="${x - 60}" y="${y - 70}" width="120" height="140" fill="#fff"/><ellipse cx="${x + dx}" cy="${y + 4 + dy}" rx="${38 * k}" ry="${51 * k}" fill="${p.iris[0]}"/><ellipse cx="${x + dx}" cy="${y + 27 * k + dy}" rx="${28 * k}" ry="${25 * k}" fill="${p.iris[1]}"/><ellipse cx="${x + dx}" cy="${y + 2 + dy}" rx="${17 * k}" ry="${23 * k}" fill="#1c1428"/><circle cx="${x - 13 * k + dx}" cy="${y - 21 * k + dy}" r="${14 * k}" fill="#fff"/><circle cx="${x + 15 * k + dx}" cy="${y + 21 * k + dy}" r="${7 * k}" fill="#fff"/>`
  const half = kind === 'half'
  if (half) s += `<rect x="${x - 60}" y="${y - 70}" width="120" height="78" fill="${p.lid}"/>`
  s += '</g>' + (half ? L(`M${x - w} ${y + 10}A${w} ${h} 0 0 0 ${x + w} ${y + 10}`, 7) : `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="none" stroke="${K}" stroke-width="7"/>`)
  const ly = half ? y + 6 : y - h + 8
  return s + L(half ? `M${x - 46} ${ly + 4}Q${x} ${ly + 2} ${x + 46} ${ly + 4}` : `M${x - w - 2} ${y - 18}Q${x - w + 8} ${y - h - 4} ${x} ${y - h - 2}Q${x + w - 8} ${y - h - 4} ${x + w + 2} ${y - 18}`, 15) + L(`M${x + u * (w + 1)} ${half ? ly + 4 : y - 20}l${u * 17} -13`, 9)
}
const brow = (face, y) => ({ normal: L(`M355 ${y}q35 -18 70 -6M645 ${y}q-35 -18 -70 -6`, 9), point: L(`M355 ${y}q35 -18 70 -6M645 ${y}q-35 -18 -70 -6`, 9), happy: L(`M350 ${y - 8}q38 -24 74 -8M650 ${y - 8}q-38 -24 -74 -8`, 9), surprise: L(`M350 ${y - 20}q36 -28 70 -14M650 ${y - 20}q-36 -28 -70 -14`, 9), trouble: L(`M350 ${y + 14}q30 -24 72 -30M650 ${y + 14}q-30 -24 -72 -30`, 10), think: L(`M352 ${y + 4}q36 -2 70 8M648 ${y - 14}q-34 -26 -70 -12`, 10), angry: L(`M348 ${y - 14}l74 30M652 ${y - 14}l-74 30`, 13) })[face]
const ARM = {
  normal: [['M372 690Q322 750 356 822', 360, 832], ['M628 690Q678 750 644 822', 640, 832]], point: [['M372 690Q322 750 356 822', 360, 832], ['M628 694Q716 716 728 634', 730, 620]],
  happy: [['M374 694Q292 696 262 622', 258, 608], ['M626 694Q708 696 738 622', 742, 608]], surprise: [['M374 700Q322 742 352 662', 356, 648], ['M626 700Q678 742 648 662', 644, 648]],
  trouble: [['M372 690Q322 750 356 822', 360, 832], ['M628 700Q704 728 668 640', 664, 626]], think: [['M374 710Q350 800 520 786', 534, 784], ['M628 706Q650 770 572 690', 560, 672]], angry: [['M374 706Q352 796 560 782', 572, 780], ['M626 706Q648 806 440 800', 428, 800]],
}
const arm = (p, a, i) => { const [d, x, y] = a[i]; return L(d, 84) + L(d, 60, p.top) + `<g>${E(x, y, 32, 31, p.fur)}</g>` }
function body(key, p, face, front) {
  const a = ARM[face]
  const s = P('M418 846q-12 70 -20 92q-4 22 34 22h44q20 0 18 -24l-4 -90zM582 846q12 70 20 92q4 22 -34 22h-44q-20 0 -18 -24l4 -90z', p.foot) + P('M372 668Q346 800 352 872Q500 916 648 872Q654 800 628 668Q500 620 372 668z', p.top) + F('M356 840Q500 886 644 840L648 872Q500 916 352 872z', p.top2) + F('M606 690q22 80 20 160l-40 8q14 -90 -8 -170z', p.top2, 0.55)
  const trim = key === 'kurumi' ? P('M430 660Q500 712 570 660L562 730Q500 772 438 730z', p.trim) + L('M470 742v54M530 742v54', 9, p.trim) + `<circle cx="470" cy="800" r="9" fill="${p.trim}"/><circle cx="530" cy="800" r="9" fill="${p.trim}"/>` + L('M420 812q80 34 160 0', 9, p.top2) : P('M398 652Q500 716 602 652L610 700Q500 768 390 700z', p.trim) + P('M548 716l52 14l-10 104l-58 -8z', p.trim) + L('M540 800l52 8', 8, '#e0a92c')
  return front ? ['think', 'angry', 'surprise', 'trouble'].includes(face) ? arm(p, a, 0) + arm(p, a, 1) : '' : s + trim + (front === false && !['think', 'angry', 'surprise', 'trouble'].includes(face) ? arm(p, a, 0) + arm(p, a, 1) : '')
}
function head(key, p, face, kind) {
  let s = ''
  if (key === 'kurumi') {
    s += P('M300 258Q246 130 296 84Q372 98 416 196zM700 258Q754 130 704 84Q628 98 584 196z', p.fur) + F('M318 226Q286 152 306 122Q350 142 378 198zM682 226Q714 152 694 122Q650 142 622 198z', p.in)
    s += P('M500 160C690 160 778 280 776 420C774 566 660 652 500 652S226 566 224 420C222 280 310 160 500 160z', p.fur) + F('M500 646C356 646 254 574 236 460C300 560 420 520 500 452C580 520 700 560 764 460C746 574 644 646 500 646z', p.cream) + F('M262 400Q270 300 330 240Q290 330 300 440zM738 400Q730 300 670 240Q710 330 700 440z', p.fur2, 0.6)
    s += F('M452 168Q500 250 548 168Q560 262 500 318Q440 262 452 168z', p.fur2)
    s += P('M352 206C372 92 628 92 648 206Q500 262 352 206z', '#a8703f') + L('M392 196q34 -62 70 -78M462 218q4 -60 38 -100M538 218q-4 -60 -38 -100M608 196q-34 -62 -70 -78M384 168q116 44 232 0', 6, '#7f4f28') + P('M488 116q-6 -40 16 -60l24 10q-18 18 -14 50z', '#7f4f28') + P('M606 150q60 -70 118 -40q-28 62 -108 62z', '#7ecb5f') + L('M622 158q44 -34 78 -38', 6, '#4c9a3a')
  } else {
    s += P('M286 300Q218 120 262 52Q378 88 432 220zM714 300Q782 120 738 52Q622 88 568 220z', p.fur) + F('M302 256Q260 140 280 98Q350 130 388 218zM698 256Q740 140 720 98Q650 130 612 218z', p.in) + F('M262 52Q250 80 252 128Q288 112 316 84Q290 62 262 52zM738 52Q750 80 748 128Q712 112 684 84Q710 62 738 52z', p.foot)
    s += P('M500 166C680 166 770 280 776 400L826 470L758 496L790 552L706 562C650 628 580 652 500 652S350 628 294 562L210 552L242 496L174 470L224 400C230 280 320 166 500 166z', p.fur) + F('M500 646C420 646 352 622 300 560L232 546L262 490L200 466L240 440C320 560 430 530 500 452C570 530 680 560 760 440L800 466L738 490L768 546L700 560C648 622 580 646 500 646z', p.cream)
    s += P('M500 150Q424 168 396 262Q440 250 456 226Q462 276 494 300Q512 262 508 232Q548 270 604 264Q588 176 500 150z', p.fur2)
  }
  const y = 424, lid = { ...p, lid: p.fur }
  s += `<ellipse cx="308" cy="516" rx="44" ry="26" fill="${p.blush}" opacity=".8"/><ellipse cx="692" cy="516" rx="44" ry="26" fill="${p.blush}" opacity=".8"/>` + L('M292 524l10 -18M314 524l10 -18M676 524l10 -18M698 524l10 -18', 6, '#fff')
  const big = (x, e) => `<g transform="translate(${x} ${y}) scale(1.24) translate(${-x} ${-y})">${e}</g>`
  s += big(390, eye(lid, 390, y, kind, face, -1)) + big(610, eye(lid, 610, y, kind, face, 1)) + brow(face, 326)
  s += P('M480 492Q500 482 520 492Q516 514 500 516Q484 514 480 492z', K, 'style="stroke-width:5"')
  if (key === 'gin') s += `<g fill="none" stroke="#3a3350" stroke-width="10"><rect x="304" y="340" width="168" height="168" rx="78" fill="#fff" fill-opacity=".08"/><rect x="528" y="340" width="168" height="168" rx="78" fill="#fff" fill-opacity=".08"/><path d="M472 412q28 -20 56 0M304 410l-60 -16M696 410l60 -16"/></g>` + L('M322 392q8 -26 30 -36M546 392q8 -26 30 -36', 7, '#fff')
  return s
}
const tail = (key, p) => key === 'kurumi'
  ? P('M590 880C780 930 900 800 868 640C850 540 752 520 730 600C716 652 780 664 790 628C800 720 700 720 640 760z', p.fur) + F('M620 860C760 890 850 800 838 676C836 760 740 800 640 800z', p.fur2)
  : P('M600 870C700 940 880 900 908 730C916 670 890 610 862 580C850 680 740 700 630 770z', p.fur) + P('M908 730C916 670 890 610 862 580C856 622 838 650 808 672Q846 668 852 712Q884 694 908 730z', p.cream)
function svg(key, face, kind) {
  const p = PAL[key], art = tail(key, p) + body(key, p, face, false) + head(key, p, face, kind) + body(key, p, face, true)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">${art}</svg>`
}
export const BUILTIN = {
  kurumi: {
    name: 'クルミ', color: '#e0641e', svg: (f, k) => svg('kurumi', f, k), mouth: [0.5, 0.556, 0.1],
    voice: { irodori: { caption: '明るく元気な、少し高めの若い女の子の声。はずむような、かわいらしい響き。', style: '明るく楽しそうに、はきはきと話す。テンポは速め。', seed: 3 }, voicevox: { speaker: 'ずんだもん', style: 'ノーマル', speed: 1.15 } },
  },
  gin: {
    name: 'ギン', color: '#2c62c9', svg: (f, k) => svg('gin', f, k), mouth: [0.5, 0.556, 0.1],
    voice: { irodori: { caption: '落ち着いた、澄んだ若い男性の声。知的でやさしい響き。', style: 'おだやかに、はきはきと分かりやすく話す。テンポは少し速め。', seed: 2 }, voicevox: { speaker: '青山龍星', style: 'ノーマル', speed: 1.2 } },
  },
}
