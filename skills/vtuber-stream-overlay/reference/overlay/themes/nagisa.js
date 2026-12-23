/* 海辺の夏:入道雲、灯台、風鈴。札は白い板に太い青の線、波の形の見出し */
OVERLAY_THEMES.nagisa = {
  label: { ja: '海辺の夏', en: 'Seaside summer' },
  fonts: {
    display: '"Hiragino Maru Gothic ProN","M PLUS Rounded 1c","BIZ UDPGothic","Yu Gothic",sans-serif',
    body: '"Hiragino Maru Gothic ProN","M PLUS Rounded 1c","BIZ UDPGothic","Yu Gothic",sans-serif'
  },
  colors: {
    panel: '#ffffff', ink: '#12384e', inkSub: '#466474', head: '#0f6c97', headInk: '#ffffff', accent: '#ffcb3d', accentInk: '#2b2205', sub: '#e4573d', subInk: '#1c0703', mark: '#0b6187',
    bar: '#0c4f70', barInk: '#ffffff', line: '#ffffff', track: '#2a7397', sceneInk: '#ffffff', sceneBase: '#1f7cab',
    bubble: '#ffffff', bubbleInk: '#12384e', bubbleName: '#0b6187'
  },
  focus: [780, 60, 900],
  chat: { radius: '22px 22px 22px 6px', bubble: '', photo: '50%' },
  scene(c, A) {
    const r = A.rng(31); let o = A.rect(0, 0, 1920, 700, 'url(#n-sky)') + A.rect(0, 0, 1150, 700, 'url(#n-shade)');
    // 入道雲(丸を重ねて、影・中間・光の 3 色)
    const cloud = (x, y, s, seed) => {
      const q = A.rng(seed), P = [[-300, 40, 74], [-222, 74, 92], [-150, 150, 88], [-96, 236, 86], [-20, 300, 96], [70, 270, 92], [130, 190, 92], [190, 120, 88], [262, 66, 80], [330, 36, 60], [-60, 130, 130], [60, 130, 140], [-170, 60, 100], [180, 50, 100], [0, 40, 120]].map(p => [x + (p[0] + (q() - .5) * 26) * s, y - (p[1] + (q() - .5) * 26) * s, p[2] * s * (.94 + q() * .14)]);
      const L = (dx, dy, m, f) => P.map(p => A.circle(p[0] + dx * s, p[1] + dy * s, p[2] * m, f)).join('');
      return A.rect(x - 400 * s, y - 40 * s, 800 * s, 90 * s, '#b3dae7', `rx="${45 * s}"`) + L(0, 0, 1, '#b3dae7') + L(-16, -16, .95, '#dceff4') + L(-30, -32, .84, '#ffffff')
        + [[-150, 120, 60], [20, 200, 74], [110, 90, 66], [-60, 60, 70]].map(([a, b, k]) => A.path(`M${A.n(x + (a - k) * s)} ${A.n(y - b * s)}a${k * s} ${k * s} 0 0 0 ${k * 1.7 * s} ${k * .5 * s}a${k * 1.25 * s} ${k * 1.25 * s} 0 0 1 ${-k * 1.7 * s} ${-k * .5 * s}z`, '#cfe8f0')).join(''); };
    o += cloud(1850, 640, .8, 8) + cloud(960, 650, .5, 12) + cloud(1370, 620, 1.35, 5);
    // 岬と灯台
    o += A.path('M1530 690Q1600 590 1720 570T1920 520V720H1530Z', '#3f8a5c') + A.path('M1530 690Q1620 640 1740 640T1920 600V720H1530Z', '#2f7050') + A.path('M1530 690q40-30 80-20l-10 50h-80z', '#c9b48c');
    o += A.path('M1716 584l12-190h52l12 190z', '#ffffff') + A.path('M1724 470l3-44h54l3 44zM1719 540l3-36h64l3 36z', '#e4573d') + A.rect(1718, 382, 72, 14, '#12384e') + A.rect(1734, 346, 40, 38, '#ffe28a') + A.path('M1726 348l28-30 28 30z', '#e4573d') + A.path('M1758 394h22l12 190h-24z', '#12384e', 'opacity=".12"');
    // 海
    o += A.rect(0, 660, 1920, 300, '#1c86b0') + A.rect(0, 660, 1920, 46, '#156f97'); for (let i = 0; i < 70; i++) { const y = 672 + r() * 180, w = 20 + (y - 660) * .7 * r(); o += A.rect(r() * 1920, y, w, 3 + (y - 660) * .02, '#ffffff', `rx="2" opacity="${A.n(.18 + r() * .4)}"`); }
    o += A.path('M0 800Q300 772 640 806T1300 796 1920 812V1080H0Z', '#36a7c0') + A.path('M0 856Q340 826 700 862T1340 850 1920 868V1080H0Z', '#78cdd2') + A.path('M0 906Q360 868 760 912T1400 896 1920 918V1080H0Z', '#ffffff') + A.path('M0 922Q360 884 760 928T1400 912 1920 934V1080H0Z', '#e9cf9a') + A.path('M0 960Q380 930 780 962T1420 950 1920 966V1080H0Z', '#f6e2b3');
    for (let i = 0; i < 120; i++) o += A.circle(r() * 1920, 985 + r() * 90, 1.5 + r() * 2, '#d8b87c');
    // パラソルと浮き輪、ひとで
    const px = 1560, py = 720; o += A.ellipse(px + 40, 1020, 190, 18, '#c9a566', 'opacity=".6"') + `<g transform="rotate(-10 ${px} 1010)">` + A.rect(px - 6, py - 10, 12, 310, '#f7f0df') + ['#e4573d', '#ffffff', '#e4573d', '#ffffff', '#e4573d', '#ffffff'].map((f, i) => { const a = -210 + i * 70, b = a + 70; return A.path(`M${px} ${py - 130}Q${A.n(px + a * .75)} ${py - 96} ${px + a} ${py}Q${px + (a + b) / 2} ${py + 22} ${px + b} ${py}Q${A.n(px + b * .75)} ${py - 96} ${px} ${py - 130}Z`, f); }).join('') + A.circle(px, py - 134, 9, '#ffcb3d') + '</g>';
    o += `<g transform="translate(1730 990)">${A.ellipse(0, 0, 92, 46, '#ffcb3d')}${[0, 1, 2, 3].map(i => `<path transform="rotate(${i * 90 + 30}) " d="M0 0"/>`).join('')}${A.path('M-92 0A92 46 0 0 1-60-35L-24-14A38 17 0 0 0-38 0ZM92 0A92 46 0 0 1 60 35L24 14A38 17 0 0 0 38 0Z', '#ffffff')}${A.ellipse(0, -2, 38, 17, '#e0c488')}</g>`;
    o += `<g transform="translate(1000 1024) rotate(14)">${A.path('M0-34L9-10 34-9 14 7 21 31 0 17-21 31-14 7-34-9-9-10Z', '#e4573d', 'stroke="#e4573d" stroke-width="10" stroke-linejoin="round"')}</g>`;
    // すだれの縁
    o += A.rect(0, 0, 1920, 20, '#a87b41') + A.rect(0, 20, 1920, 8, '#7d5829');
    return A.svg(1920, 1080, `<defs>${A.lin('n-sky', [[0, '#125f8c'], [.62, '#2f93bf'], [1, '#a5dbe3']])}${A.lin('n-shade', [[0, '#0f5a86', .92], [.55, '#0f5a86', .75], [1, '#0f5a86', 0]], [0, 0, 1, 0])}</defs>` + o);
  },
  props(c, A) {
    const p = [];
    const chime = (body, fish) => A.svg(110, 260, A.line('M55 0V34', '#466474', 3) + A.path('M10 86Q8 34 55 32T100 86Q98 104 86 108H24Q12 104 10 86Z', '#ffffff', 'opacity=".5"') + A.path('M10 86Q8 34 55 32T100 86Q98 104 86 108H24Q12 104 10 86Z', 'none', 'stroke="#ffffff" stroke-width="4"') + A.path(fish ? 'M34 76q18-18 38 0q-20 18-38 0zM34 76l-12-10v20z' : 'M55 54q12 12 0 24-12-12 0-24zM40 66q16-2 24 14-18 2-24-14z', body) + A.path('M24 58Q30 44 46 40', 'none', 'stroke="#ffffff" stroke-width="6" stroke-linecap="round"') + A.line('M55 90V150', '#466474', 2.5) + A.rect(36, 148, 38, 104, body) + A.circle(55, 182, 11, '#ffffff') + A.path('M36 220q9.5-10 19 0t19 0v32H36z', '#ffffff', 'opacity=".85"'));
    [[1000, '#e4573d', 1], [1440, '#0f6c97', 0]].forEach(([x, f, k], i) => p.push({ key: 1, x, y: 26, w: 110, h: 260, origin: '55px 0', vars: `--a:${5 - i}deg;`, anim: `swing ${2.3 + i * .5}s ease-in-out infinite alternate`, delay: -i, svg: chime(f, k) }));
    const gull = A.svg(90, 40, A.path('M0 14Q22-6 44 22 66-6 90 14 66 8 46 36H42Q22 8 0 14Z', '#ffffff') + A.path('M0 14Q12 4 24 10L14 12ZM90 14Q78 4 66 10L76 12Z', '#466474'));
    [[1600, 120, 1, 180], [1700, 210, .7, 150], [1590, 250, .55, 120]].forEach(([x, y, k, d], i) => p.push({ x, y, w: 90 * k, h: 40 * k, key: i < 1, vars: `--d:${d}px;`, anim: `drift ${34 + i * 9}s linear infinite alternate`, svg: gull }));
    const wave = (f, o2) => A.svg(2160, 60, A.path('M0 24' + Array.from({ length: 12 }, () => 'q45-26 90 0t90 0').join('') + 'V60H0Z', f, `opacity="${o2}"`));
    p.push({ key: 1, x: -120, y: 772, w: 2160, h: 60, vars: '--d:110px;', anim: 'drift 7s ease-in-out infinite alternate', svg: wave('#8fd6da', .5) }, { key: 1, x: -20, y: 886, w: 2160, h: 60, vars: '--d:-90px;', anim: 'drift 5.5s ease-in-out infinite alternate', svg: wave('#ffffff', .75) });
    const r = A.rng(14); for (let i = 0; i < 10; i++) p.push({ x: 40 + r() * 1840, y: 690 + r() * 110, w: 22, h: 22, vars: '--lo:0;', anim: `twinkle ${.9 + r() * 1.6}s ease-in-out infinite alternate`, delay: -r() * 3, svg: A.svg(22, 22, A.path('M11 0l2 9 9 2-9 2-2 9-2-9-9-2 9-2z', '#ffffff')) });
    return p;
  },
  bit: (c, A, i) => A.svg(30, 30, i % 3 === 0 ? A.path('M15 2C24 12 26 18 26 20a11 9 0 0 1-22 0C4 18 6 12 15 2Z', '#4fb0d3') : i % 3 === 1 ? A.path('M15 3l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z', c.accent, `stroke="${c.accent}" stroke-width="3" stroke-linejoin="round"`) : A.circle(15, 15, 9, '#ffffffcc', 'stroke="#4fb0d3" stroke-width="3"')),
  tile: (c, A) => ({ w: 120, h: 60, svg: A.rect(0, 0, 120, 60, '#1c86b0') + A.line('M0 18q15-14 30 0t30 0 30 0 30 0', '#4fb0d3', 7) + A.line('M-30 48q15-14 30 0t30 0 30 0 30 0 30 0', '#3aa0c4', 7) }),
  frame: (c, A, h) => A.rect(h[0] - 8, h[1] - 8, h[2] + 16, h[3] + 16, 'none', 'rx="26" stroke="#ffffff" stroke-width="16"') + A.path(`M${h[0]} ${h[1]}h28a28 28 0 0 0-28 28zM${h[0] + h[2]} ${h[1]}v28a28 28 0 0 0-28-28zM${h[0]} ${h[1] + h[3]}v-28a28 28 0 0 0 28 28zM${h[0] + h[2]} ${h[1] + h[3]}h-28a28 28 0 0 0 28-28z`, '#ffffff'),
  stinger(c, A) {
    // 波が下から立ち上がって画面を覆い、上へ抜ける
    const w = (f, d) => { const e = (y, k) => `M0 ${y}` + Array.from({ length: 5 }, () => `q100 ${-k} 200 0t200 0`).join(''); return `<div style="left:-40px;top:-240px;width:2000px;height:1560px;animation-name:nagisa-w;animation-delay:${d}s;animation-duration:1.4s">${A.svg(2000, 1560, `<path d="M0 100${Array.from({ length: 5 }, () => 'q100-110 200 0t200 0').join('')}V1460${Array.from({ length: 5 }, () => 'q-100 110-200 0t-200 0').join('')}Z" fill="${f}"/>`)}</div>`; };
    return w('#0c4f70', 0) + w('#1c86b0', .05) + w('#78cdd2', .1) + w('#ffffff', .15) + w('#36a7c0', .2) + `<div style="left:740px;top:320px;width:440px;height:440px;animation-name:nagisa-m">${A.svg(440, 440, A.circle(220, 220, 212, '#ffffff') + A.circle(220, 206, 92, c.accent) + Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 220 206)" d="M220 70v26" stroke="${c.accent}" stroke-width="16" stroke-linecap="round"/>`).join('') + A.path('M16 262q34-30 68 0t68 0 68 0 68 0 68 0 68 0A212 212 0 0 1 16 262Z', '#0f6c97') + A.line('M56 330q28-24 55 0t55 0 55 0 55 0 55 0 53-6', '#ffffff', 12))}</div>`;
  },
  css: `
.t-nagisa .panel, .t-nagisa .nameplate, .t-nagisa .alert .card { border-radius: 26px; border: 6px solid var(--head); overflow: hidden; }
.t-nagisa .head { position: relative; padding: 9px 20px 4px; margin-bottom: 16px; } .t-nagisa .head::after { content: ""; position: absolute; left: 0; right: 0; top: 99%; height: 12px; background: radial-gradient(ellipse 20px 12px at 20px 0, var(--head) 97%, #0000) 0 0 / 40px 12px repeat-x; }
.t-nagisa .chatbox .head { margin: 0; } .t-nagisa .nameplate { background: linear-gradient(100deg, var(--accent) 0 40px, var(--sub) 40px 56px, var(--panel) 57px); padding-left: 84px; } .t-nagisa .full .nameplate { background: linear-gradient(100deg, var(--accent) 0 22px, var(--sub) 22px 32px, var(--panel) 33px); padding-left: 56px; }
.t-nagisa .ticker { border-top: 6px solid var(--accent); } .t-nagisa .full .ticker { border: 0; border-radius: 24px; } .t-nagisa .tick-mark { border-radius: 50%; }
.t-nagisa .title { top: 92px; } .t-nagisa .title h1 { font-size: 112px; font-weight: 800; text-shadow: 0 5px 0 #0c4f70; } .t-nagisa .kicker b, .t-nagisa .who, .t-nagisa .clock-label { text-shadow: 0 3px 0 #0c4f70; } .t-nagisa .kicker small { text-shadow: 0 2px 0 #0c4f70; }
.t-nagisa .clock { top: 432px; } .t-nagisa .digits { font-size: 200px; font-weight: 800; color: #fff; text-shadow: 0 7px 0 #0c4f70; } .t-nagisa .soon .digits { font-size: 120px; }
.t-nagisa .sched { top: 720px; width: 740px; } .t-nagisa .sched ol { padding: 2px 28px 14px; } .t-nagisa .sched li { font-size: 26px; } .t-nagisa .social { left: 900px; bottom: 26px; background: var(--head); color: var(--headInk); padding: 8px 28px; border-radius: 28px; }
.t-nagisa .gauge i { border-radius: 11px; } .t-nagisa.s-break .clock { top: 500px; }
@keyframes nagisa-w { 0% { transform: translateY(1440px); } 40%, 60% { transform: none; } 100% { transform: translateY(-1440px); } }
@keyframes nagisa-m { 0%, 36% { opacity: 0; transform: translateY(300px) scale(.7); } 48%, 55% { opacity: 1; transform: none; } 68%, 100% { opacity: 0; transform: translateY(-500px) scale(.9); } }
`
};
