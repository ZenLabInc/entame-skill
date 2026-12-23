/* 魔法の書斎:天井までの本棚、真鍮の天球儀、浮かぶ蝋燭。札は羊皮紙に真鍮の角金具 */
OVERLAY_THEMES.shosai = {
  label: { ja: '魔法の書斎', en: 'Spell study' },
  fonts: {
    display: '"Hoefler Text","Palatino Linotype","Book Antiqua",Georgia,"Hiragino Mincho ProN","Yu Mincho","BIZ UDMincho","Noto Serif JP",serif',
    body: 'Georgia,"Hiragino Mincho ProN","Yu Mincho","BIZ UDMincho","Noto Serif JP",serif'
  },
  colors: {
    panel: '#f0e2c0', ink: '#2e2116', inkSub: '#5f4a35', head: '#5b2320', headInk: '#f8ebcd', accent: '#7a2c26', accentInk: '#fff3dc', sub: '#c79a4b', subInk: '#23170a', mark: '#7a2c26',
    bar: '#1c2a25', barInk: '#f0e2c0', line: '#c79a4b', track: '#d3bd8f', sceneInk: '#f8ebcd', sceneBase: '#22342d',
    bubble: '#f0e2c0', bubbleInk: '#2e2116', bubbleName: '#7a2c26'
  },
  focus: [760, 60, 900],
  chat: { radius: '5px', bubble: 'border: 2px solid #9a7434; box-shadow: inset 0 0 0 3px #f0e2c0, inset 0 0 0 4px #c9ad72;', photo: '50%' },
  scene(c, A) {
    const r = A.rng(77); let o = A.rect(0, 0, 1920, 1080, '#22342d');
    // 本棚:背表紙を 1 冊ずつ並べる
    const pal = ['#7a2c26', '#94512f', '#35574a', '#28454f', '#b08443', '#4b3527', '#8d6a3f', '#5c2f3c', '#46603f', '#d1b57c'];
    const shelf = (x, y, w, h) => {
      let s = A.rect(x, y, w, h, '#15100b'), p = x + 5;
      while (p < x + w - 16) {
        const bw = 16 + r() * 30, bh = h * (.62 + r() * .32), f = pal[r() * pal.length | 0]; if (p + bw > x + w - 4) break;
        if (r() < .07) { p += 34; continue; }
        const top = y + h - bh; s += A.rect(p, top, bw, bh, f) + A.rect(p, top, 4, bh, '#ffffff22') + A.rect(p + bw - 4, top, 4, bh, '#00000033');
        const m = r(); if (m < .5) s += A.rect(p + 3, top + 14, bw - 6, 4, '#d9b366') + A.rect(p + 3, top + bh - 22, bw - 6, 4, '#d9b366'); if (m > .3 && m < .75) s += A.rect(p + 4, top + bh * .3, bw - 8, bh * .22, '#e9d6a8', 'opacity=".85"'); p += bw + 1.5;
      }
      return s + A.rect(x - 6, y + h, w + 12, 18, '#6a4526') + A.rect(x - 6, y + h, w + 12, 5, '#8f6236');
    };
    const caseAt = (x, w) => { let s = A.rect(x - 22, 0, w + 44, 960, '#51341d'); for (let y = 40; y < 900; y += 150) s += shelf(x, y, w, 128); return s + [x - 22, x + w].map(q => A.rect(q, 0, 22, 960, '#6a4526') + A.rect(q + 4, 0, 5, 960, '#8f6236')).join(''); };
    o += caseAt(24, 390) + caseAt(456, 390) + caseAt(1600, 300);
    // 尖った窓と夜の丘
    const x = 884, w = 660, d = `M${x} 860V330Q${x + 40} 110 ${x + w / 2} 40Q${x + w - 40} 110 ${x + w} 330V860Z`;
    o += A.rect(872, 0, 694, 960, '#2d4238') + A.path(d, '#c79a4b', 'transform="translate(1214 860) scale(1.09 1.045) translate(-1214 -860)"') + A.path(d, '#6a4526', 'transform="translate(1214 860) scale(1.06 1.03) translate(-1214 -860)"') + `<clipPath id="s-w"><path d="${d}"/></clipPath>`;
    let s = A.rect(x, 0, w, 900, 'url(#s-sky)'); for (let i = 0; i < 90; i++) s += A.circle(x + r() * w, 60 + r() * 520, r() * 1.8 + .7, '#fbf0cf', `opacity="${A.n(.3 + r() * .7)}"`);
    s += A.line(`M${x + 90} 330l70-50 90 26 50-70 84 34`, '#fbf0cf', 1.6, 'opacity=".5"') + [[90, 330], [160, 280], [250, 306], [300, 236], [384, 270]].map(q => A.circle(x + q[0], q[1], 5, '#fbf0cf')).join('');
    s += A.circle(1390, 250, 130, '#f3dc9c', 'opacity=".16"') + A.path('M1410 170a84 84 0 1 0 62 130 74 74 0 1 1-62-130z', '#f3dc9c');
    s += A.path(A.smooth([[860, 690], [1010, 620], [1180, 680], [1380, 600], [1560, 660]]) + 'V900H860Z', '#2b5752');
    // 丘の上の小さな塔
    s += A.rect(1356, 510, 44, 260, '#1a3b37') + A.path('M1346 514l32-62 32 62z', '#5b2320') + A.rect(1371, 540, 14, 22, '#f7c566') + A.rect(1400, 560, 60, 210, '#1a3b37') + A.path('M1394 562l36-36 36 36z', '#5b2320') + A.rect(1422, 578, 13, 17, '#f7c566');
    s += A.path(A.smooth([[860, 780], [1060, 720], [1260, 780], [1560, 710]]) + 'V900H860Z', '#1d413d');
    o += A.g(s, 'clip-path="url(#s-w)"') + A.line(`M${x + w / 2} 40V860M${x} 560H${x + w}M${x} 330H${x + w}M${x + w / 4} 160V860M${x + w * .75} 160V860`, '#6a4526', 10) + A.line(`M${x + w / 2} 40V860M${x} 560H${x + w}M${x} 330H${x + w}`, '#a87b41', 3);
    // カーテン
    const cur = k => `<g transform="translate(${k > 0 ? 868 : 1570} 0) scale(${k} 1)">${A.path('M0 0H170Q150 300 60 470 40 520 46 900H0Z', '#6d2824')}${A.path('M30 0H70Q66 300 30 460ZM110 0H140Q124 260 62 440Z', '#8a3730')}${A.path('M0 452Q40 470 72 448L66 486Q36 500 0 486Z', c.sub)}</g>`; o += cur(1) + cur(-1);
    // 机
    o += A.rect(0, 930, 1920, 150, '#4b2f1b') + A.rect(0, 930, 1920, 22, '#7b5230') + A.rect(0, 952, 1920, 6, '#2e1c0f');
    for (let i = 0; i < 20; i++) { const X = r() * 1800, y = 970 + r() * 100; o += A.line(`M${A.n(X)} ${A.n(y)}q80 ${A.n(r() * 8 - 4)} ${A.n(120 + r() * 180)} 0`, '#3f2615', 3); }
    // 開いた本
    o += A.path('M1010 938Q1090 886 1180 918 1270 886 1350 938L1366 948H994Z', '#7a2c26') + A.path('M1018 932Q1094 878 1180 912V940Q1094 912 1018 940Z', '#f3e6c6') + A.path('M1342 932Q1266 878 1180 912V940Q1266 912 1342 940Z', '#e6d4a9') + [0, 1, 2].map(i => A.line(`M${1050 + i * 4} ${918 - i * 8}q54-22 106-4`, '#a08a62', 2.5) + A.line(`M${1206} ${912 - i * 8}q54-16 104 6`, '#a08a62', 2.5)).join('');
    // インク瓶と羽根ペン、薬瓶、積んだ本
    o += A.path('M1446 936v-34q0-10 12-12v-12h34v12q12 2 12 12v34z', '#233f48') + A.path('M1478 884Q1500 780 1570 720 1580 800 1490 884Z', '#f3e6c6') + A.line('M1476 892Q1510 800 1566 728', '#a08a62', 3);
    o += A.rect(1640, 900, 190, 34, '#7a2c26', 'rx="4"') + A.rect(1656, 866, 164, 34, '#35574a', 'rx="4"') + A.rect(1648, 836, 176, 30, '#b08443', 'rx="4"') + [[1640, 900, 34], [1656, 866, 34], [1648, 836, 30]].map(([a, b, h]) => A.rect(a + 16, b, 5, h, '#f3e6c6') + A.rect(a + 130, b, 5, h, '#f3e6c6')).join('');
    o += A.path('M1712 836q-40-10-40-48 0-34 26-44v-26h36v26q26 10 26 44 0 38-40 48z', '#ffffff2b') + A.path('M1712 834q-36-8-37-42 40 14 82 0-2 34-37 42z', '#4fa58c') + A.rect(1696, 706, 40, 18, '#8d6a3f', 'rx="4"');
    return A.svg(1920, 1080, `<defs>${A.lin('s-sky', [[0, '#12302f'], [.55, '#1f5450'], [1, '#8aa07a']])}</defs>` + o);
  },
  props(c, A) {
    const p = [], ring = (rx, ry, w, f) => A.ellipse(150, 150, rx, ry, 'none', `stroke="${f}" stroke-width="${w}"`);
    // 天球儀(3 つの輪が別々に回る)
    const X = 990, Y = 90; p.push({ key: 1, x: X, y: Y, w: 300, h: 300, anim: 'spin 60s linear infinite', svg: A.svg(300, 300, ring(142, 142, 9, c.sub) + Array.from({ length: 24 }, (_, i) => `<path transform="rotate(${i * 15} 150 150)" d="M150 12v${i % 2 ? 9 : 16}" stroke="#2e2116" stroke-width="3"/>`).join('')) });
    p.push({ key: 1, x: X, y: Y, w: 300, h: 300, anim: 'spin 34s linear infinite reverse', svg: A.svg(300, 300, ring(124, 46, 7, '#e0bb70') + A.circle(274, 150, 13, '#4fa58c')) });
    p.push({ key: 1, x: X, y: Y, w: 300, h: 300, anim: 'spin 22s linear infinite', svg: A.svg(300, 300, ring(46, 112, 7, '#a87b41') + A.circle(150, 38, 10, c.accent) + A.circle(150, 150, 27, '#f3cf7c')) });
    // 浮かぶ蝋燭
    [[470, 250, 1], [690, 130, .8], [900, 470, .9], [1500, 420, .9], [1690, 160, 1], [330, 90, .7]].forEach(([x, y, k], i) => p.push({ key: 1, x, y, w: 46 * k, h: 150 * k, vars: `--d:${-14 - i * 2}px;`, anim: `bob ${3.4 + i * .4}s ease-in-out infinite alternate`, delay: -i * .9, svg: A.svg(46, 150, A.circle(23, 26, 44, '#ffcf6b', 'opacity=".16"') + A.path('M23 0Q38 22 31 36 23 46 15 36 8 22 23 0Z', '#ffc24d') + A.path('M23 16Q30 28 26 36 23 40 20 36 16 28 23 16Z', '#fff4cf') + A.rect(8, 48, 30, 96, '#f3e6c6', 'rx="4"') + A.path('M8 50h30v14q-4 22-8 4-4-8-8 6-6 26-14 0z', '#fffaf0') + A.rect(8, 60, 7, 84, '#ffffff66') + A.path('M14 144h18l-9 12z', '#e0cf9f')) }));
    const r = A.rng(9);
    for (let i = 0; i < 12; i++) p.push({ x: 860 + r() * 700, y: 500 + r() * 380, w: 9, h: 9, still: false, vars: `--dx:${r() * 120 - 60 | 0}px;--dy:${-120 - r() * 160 | 0}px;--o:.95;`, anim: `rise ${5 + r() * 5}s linear infinite`, delay: -r() * 9, svg: A.svg(9, 9, A.path('M4.5 0l1.2 3.3L9 4.5 5.7 5.7 4.5 9 3.3 5.7 0 4.5l3.3-1.2z', '#ffdf94')) });
    return p;
  },
  bit: (c, A, i) => A.svg(28, 28, i % 2 ? A.path('M14 0l3.4 10.6L28 14l-10.6 3.4L14 28l-3.4-10.6L0 14l10.6-3.4z', '#f3cf7c') : A.path('M4 5q10-5 20 0v18q-10-5-20 0z', '#f0e2c0', 'stroke="#9a7434" stroke-width="2"') + A.line('M8 11q6-3 12 0M8 16q6-3 12 0', '#9a7434', 1.6)),
  tile: (c, A) => ({ w: 90, h: 90, svg: A.rect(0, 0, 90, 90, '#4a1d1b') + A.path('M45 4L86 45 45 86 4 45Z', 'none', 'stroke="#6b2f2a" stroke-width="4"') + A.path('M45 30l5 10 10 5-10 5-5 10-5-10-10-5 10-5z', '#a87b41') + [[0, 0], [90, 0], [0, 90], [90, 90]].map(q => A.circle(q[0], q[1], 6, '#a87b41')).join('') }),
  frame: (c, A, h) => A.rect(h[0] - 7, h[1] - 7, h[2] + 14, h[3] + 14, 'none', 'stroke="#8f6a2f" stroke-width="14"') + A.rect(h[0] - 8, h[1] - 8, h[2] + 16, h[3] + 16, 'none', 'stroke="#e0bb70" stroke-width="4"') + [[h[0], h[1], 1, 1], [h[0] + h[2], h[1], -1, 1], [h[0], h[1] + h[3], 1, -1], [h[0] + h[2], h[1] + h[3], -1, -1]].map(([a, b, x, y]) => `<g transform="translate(${a} ${b}) scale(${x} ${y})">${A.path('M-16-16H96Q88 6 58 8 22 12 12 24 10 58 8 60 4 88-16 96Z', c.sub)}${A.path('M-6-6H66Q26 0 0 0 0 26-6 66Z', '#f3dda6')}${A.circle(6, 6, 6, '#6d4c1c')}</g>`).join(''),
  stinger(c, A) {
    // 大きな頁が右から左へ次々めくれて画面を覆い、飛び去る
    const r = A.rng(6), page = (l, t, w, h, d, a, f) => `<div style="left:${l}px;top:${t}px;width:${w}px;height:${h}px;--a:${a}deg;animation-name:shosai-p;animation-delay:${d}s;animation-duration:1.4s">${A.svg(w, h, A.rect(0, 0, w, h, f) + A.rect(22, 22, w - 44, h - 44, 'none', 'stroke="#a5854a" stroke-width="5"') + Array.from({ length: Math.floor((h - 140) / 44) }, (_, i) => A.line(`M70 ${90 + i * 44}q${w * .2} ${i % 2 ? 8 : -8} ${w - 140 - (i % 5 === 4 ? w * .4 : 0)} 0`, '#c9b07c', 5)).join(''), 'preserveAspectRatio="none"')}</div>`;
    let s = `<div style="left:-160px;top:-60px;width:2240px;height:1200px;background:#e9d9b2;animation-name:shosai-s"></div>`;
    for (let i = 0; i < 9; i++) s += page(-120 + (i % 3) * 680 + r() * 60, -80 + (i / 3 | 0) * 380, 760, 520, r() * .2, r() * 24 - 12, i % 2 ? '#f3e6c6' : '#e9d6a8');
    return s + `<div style="left:740px;top:320px;width:440px;height:440px;animation-name:shosai-m">${A.svg(440, 440, A.circle(220, 220, 214, '#5b2320') + A.circle(220, 220, 192, 'none', `stroke="${c.sub}" stroke-width="8"`) + A.path('M220 60l34 108 108-34-68 86 68 86-108-34-34 108-34-108-108 34 68-86-68-86 108 34z', c.sub) + A.circle(220, 220, 44, '#5b2320') + A.circle(220, 220, 24, '#f3dda6'))}</div>`;
  },
  css: `
.t-shosai .panel, .t-shosai .nameplate, .t-shosai .alert .card { border: 5px solid #5a3a20; box-shadow: inset 0 0 0 3px var(--sub), 0 0 0 3px var(--sub);
  background: radial-gradient(circle at 0 0, var(--sub) 22px, #6d4c1c 23px 25px, #0000 26px) 0 0 / 50% 50% no-repeat, radial-gradient(circle at 100% 0, var(--sub) 22px, #6d4c1c 23px 25px, #0000 26px) 100% 0 / 50% 50% no-repeat, radial-gradient(circle at 0 100%, var(--sub) 22px, #6d4c1c 23px 25px, #0000 26px) 0 100% / 50% 50% no-repeat, radial-gradient(circle at 100% 100%, var(--sub) 22px, #6d4c1c 23px 25px, #0000 26px) 100% 100% / 50% 50% no-repeat, var(--panel); }
.t-shosai .head { margin: 12px 34px 0; justify-content: center; padding: 7px 14px; clip-path: polygon(0 0, 100% 0, calc(100% - 16px) 50%, 100% 100%, 0 100%, 16px 50%); }
.t-shosai .topic p, .t-shosai .goals .goal { padding-left: 34px; padding-right: 34px; } .t-shosai .full .goal { padding: 6px 30px; } .t-shosai .gauge { border-radius: 3px; border: 2px solid #9a7434; }
.t-shosai .nameplate { align-items: center; text-align: center; padding-top: 8px; } .t-shosai .ticker { border-top: 5px solid var(--sub); } .t-shosai .full .ticker { border: 0; outline: 3px solid var(--sub); } .t-shosai .tick-mark { background: var(--sub); }
.t-shosai .title { left: 120px; top: 84px; width: 700px; height: 470px; background: #f3e6c6; color: #2e2116; padding: 46px 60px; box-shadow: 0 0 0 12px #5b2320, 0 0 0 16px var(--sub); text-align: center; display: flex; flex-direction: column; justify-content: center; } .t-shosai .title h1 { font-size: 84px; max-height: 210px; } .t-shosai .kicker { display: grid; } .t-shosai .kicker small { margin: 0; } .t-shosai .kicker b { font-size: 34px; color: var(--mark); } .t-shosai .note { font-size: 32px; }
.t-shosai .clock { left: 120px; top: 582px; width: 700px; text-align: center; background: #1c2a25; padding: 14px 0 12px; box-shadow: 0 0 0 4px var(--sub); } .t-shosai .digits { justify-content: center; font-size: 104px; color: #f7d58a; } .t-shosai .soon .digits { font-size: 80px; } .t-shosai .clock-label b { font-size: 26px; } .t-shosai .clock-label small { font-size: 22px; }
.t-shosai .sched { left: 120px; top: 784px; width: 700px; } .t-shosai .sched ol { padding: 8px 44px 16px; } .t-shosai .sched li { font-size: 24px; line-height: 1.45; } .t-shosai .sched .head { padding: 5px; }
.t-shosai .social { left: 900px; bottom: 30px; } .t-shosai .next { left: 120px; top: 620px; width: 700px; } .t-shosai .next p:last-child { text-align: center; }
.t-shosai .ico { box-shadow: 0 0 0 5px var(--sub); }
@keyframes shosai-p { 0% { transform: translate(2300px, 200px) rotate(calc(var(--a) + 50deg)) scaleX(.5); } 40%, 58% { transform: rotate(var(--a)); } 100% { transform: translate(-2300px, -200px) rotate(calc(var(--a) - 50deg)) scaleX(.5); } }
@keyframes shosai-s { 0%, 16% { transform: translateX(2300px) skewX(-8deg); } 46%, 54% { transform: none; } 84%, 100% { transform: translateX(-2300px) skewX(-8deg); } }
@keyframes shosai-m { 0%, 36% { opacity: 0; transform: scale(1.8) rotate(40deg); } 48%, 54% { opacity: 1; transform: none; } 66%, 100% { opacity: 0; transform: scale(.7) rotate(-40deg); } }
`
};
