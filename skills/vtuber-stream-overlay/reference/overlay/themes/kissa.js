/* 喫茶店:色ガラスの窓、クリームソーダ、木のカウンター。札はお品書き(クリーム色の紙に二重線、縞の日よけ) */
OVERLAY_THEMES.kissa = {
  label: { ja: '喫茶店', en: 'Old café' },
  fonts: {
    display: '"Hiragino Maru Gothic ProN","Tsukushi A Round Gothic","BIZ UDPGothic","M PLUS Rounded 1c","Yu Gothic",sans-serif',
    body: '"Hiragino Maru Gothic ProN","BIZ UDPGothic","M PLUS Rounded 1c","Yu Gothic",sans-serif'
  },
  colors: {
    panel: '#fbf0d9', ink: '#3a2416', inkSub: '#6e5140', head: '#2c5c47', headInk: '#fff7e6', accent: '#b8402f', accentInk: '#ffffff', sub: '#e2a63f', subInk: '#2b1a08', mark: '#a63626',
    bar: '#3a2416', barInk: '#fbf0d9', line: '#5a3a25', track: '#e5d2ae', sceneInk: '#3a2416', sceneBase: '#efdcb8',
    bubble: '#fbf0d9', bubbleInk: '#3a2416', bubbleName: '#a63626'
  },
  focus: [840, 90, 860],
  chat: { radius: '14px', bubble: 'border: 2px solid #5a3a25;', photo: '50%' },
  scene(c, A) {
    const r = A.rng(3); let o = A.rect(0, 0, 1920, 1080, '#efdcb8');
    // 壁紙の細い縞
    for (let x = 0; x < 1920; x += 48) o += A.rect(x, 0, 20, 700, '#ead4aa');
    o += A.rect(0, 0, 1920, 34, '#5a3a25') + A.rect(0, 34, 1920, 10, '#7b5233');
    // 窓(半円の上、色ガラス)
    const wx = 1010, ww = 560, wy = 110, ins = `M${wx} 660V${wy + ww / 2}A${ww / 2} ${ww / 2} 0 0 1 ${wx + ww} ${wy + ww / 2}V660Z`;
    o += A.path(`M${wx - 34} 694V${wy + ww / 2}A${ww / 2 + 34} ${ww / 2 + 34} 0 0 1 ${wx + ww + 34} ${wy + ww / 2}V694Z`, '#4b2d1b') + `<clipPath id="k-win"><path d="${ins}"/></clipPath>`;
    let gl = A.rect(wx, wy, ww, 600, '#bfe0d6') + A.rect(wx, 430, ww, 240, '#dfead0');
    // 外の並木と向かいの家
    gl += A.rect(wx + 30, 380, 170, 300, '#e6b98f') + A.path(`M${wx + 10} 384l105-80 105 80z`, '#a8553c') + A.rect(wx + 62, 430, 40, 56, '#fff3d0') + A.rect(wx + 130, 430, 40, 56, '#fff3d0');
    [[270, 470, 92], [380, 430, 112], [500, 480, 96], [330, 520, 80], [460, 540, 90]].forEach(([x, y, q], i) => gl += A.circle(wx + x, y, q, ['#6f9d6b', '#83b077', '#5e8c62'][i % 3]));
    gl += A.rect(wx + 372, 520, 18, 150, '#6b4a33');
    // 上の半円の色ガラス
    const cx = wx + ww / 2, cy = wy + ww / 2, pal = ['#d9593f', '#e2a63f', '#3f8f74', '#f0cf86', '#3d7f9b', '#e2a63f', '#d9593f', '#3f8f74', '#f0cf86', '#3d7f9b'];
    for (let i = 0; i < 10; i++) { const a = Math.PI * (1 + i / 10), b = Math.PI * (1 + (i + 1) / 10), P = (t, q) => `${A.n(cx + Math.cos(t) * q)} ${A.n(cy + Math.sin(t) * q)}`; gl += A.path(`M${P(a, 110)}L${P(a, 290)}L${P(b, 290)}L${P(b, 110)}Z`, pal[i], 'opacity=".93"'); gl += A.line(`M${P(a, 110)}L${P(a, 284)}`, '#33211a', 7); const m = (a + b) / 2; gl += A.circle(cx + Math.cos(m) * 206, cy + Math.sin(m) * 206, 21, '#fbf0d9', 'opacity=".55"'); }
    gl += A.path(`M${cx - 110} ${cy}A110 110 0 0 1 ${cx + 110} ${cy}Z`, '#f0cf86'); for (let i = 1; i < 6; i++) { const a = Math.PI * (1 + i / 6); gl += A.line(`M${cx} ${cy}L${A.n(cx + Math.cos(a) * 110)} ${A.n(cy + Math.sin(a) * 110)}`, '#33211a', 5); }
    gl += A.line(`M${cx - 110} ${cy}A110 110 0 0 1 ${cx + 110} ${cy}`, '#33211a', 8);
    o += A.g(gl, 'clip-path="url(#k-win)"') + A.rect(wx - 6, cy - 9, ww + 12, 18, '#4b2d1b') + A.rect(cx - 8, cy, 16, 262, '#4b2d1b') + A.rect(wx, 528, ww, 12, '#4b2d1b') + A.rect(wx - 60, 676, ww + 120, 30, '#6b4429') + A.rect(wx - 60, 676, ww + 120, 8, '#8d6040');
    // 窓から落ちる光
    o += A.path(`M${wx} 660L${wx - 460} 1080H${wx + 140}L${wx + ww} 660Z`, '#fff0c0', 'opacity=".28"');
    // 棚(右)
    o += A.rect(1660, 210, 270, 16, '#5a3a25') + A.rect(1660, 400, 270, 16, '#5a3a25') + A.rect(1660, 590, 270, 16, '#5a3a25');
    const jar = (x, y, f, h = 100) => A.rect(x, y - h, 66, h, f, 'rx="10"') + A.rect(x + 6, y - h - 16, 54, 20, '#6b4429', 'rx="5"') + A.rect(x + 9, y - h + 30, 48, 36, '#fbf0d9', 'rx="3"') + A.rect(x + 8, y - h + 8, 8, h - 20, '#ffffff55', 'rx="4"');
    const cup = (x, y, f, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${A.line('M54-40q30-4 26 16t-30 12', f, 9)}${A.path('M-6-48H60Q58-4 40 0H14Q-4-4-6-48Z', f)}${A.path('M-6-48H60l-1 10H-5z', '#ffffff66')}${A.ellipse(27, 2, 48, 7, f)}</g>`;
    o += jar(1684, 210, '#8a4b2a') + jar(1764, 210, '#c98b4b', 84) + jar(1844, 210, '#4b2d1b', 110) + cup(1690, 396, '#ffffff') + cup(1796, 396, c.accent) + jar(1690, 590, '#e2a63f', 80) + cup(1800, 586, '#3f8f74');
    // 腰の羽目板
    o += A.rect(0, 706, 1920, 374, '#6b4429') + A.rect(0, 706, 1920, 16, '#8d6040'); for (let x = 0; x < 1920; x += 160) o += A.rect(x + 18, 748, 124, 180, '#5a3822', 'rx="6"') + A.rect(x + 26, 756, 108, 164, '#744b2e', 'rx="4"');
    // 観葉植物
    const leaf = (x, y, a, s, f) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${A.path('M0 0C-34-40-30-110 0-150 30-110 34-40 0 0Z', f)}${A.line('M0 0V-140', '#ffffff30', 3)}</g>`;
    [[-62, 1.1], [-36, 1.35], [-12, 1.5], [14, 1.45], [38, 1.3], [64, 1.05]].forEach(([a, s], i) => o += leaf(946, 742, a, s * .82, i % 2 ? '#3f7a55' : '#2c5c47'));
    o += A.path('M896 736h100l-14 108h-72z', '#b8663f') + A.rect(888, 728, 116, 22, '#cd7c50', 'rx="6"');
    // カウンター
    o += A.rect(0, 930, 1920, 150, '#8a5a36') + A.rect(0, 930, 1920, 20, '#b07a4c'); for (let i = 0; i < 26; i++) { const y = 960 + r() * 110, x = r() * 1800; o += A.line(`M${A.n(x)} ${A.n(y)}q60 ${A.n(r() * 8 - 4)} ${A.n(100 + r() * 180)} 0`, '#77492a', 3); }
    // クリームソーダ
    o += this.soda(c, A, 1610, 936);
    // コーヒーとソーサー
    o += A.ellipse(1320, 948, 118, 16, '#ffffff') + A.ellipse(1320, 944, 118, 14, '#f3e7d3') + A.line('M1392 872q48-6 40 24t-50 20', '#ffffff', 13) + A.path('M1236 846H1404Q1400 932 1354 944H1286Q1240 932 1236 846Z', '#ffffff') + A.path('M1239 868H1401l-3 18H1242z', c.accent) + A.ellipse(1320, 847, 84, 13, '#f3e7d3') + A.ellipse(1320, 848, 72, 9, '#4b2a18');
    // プリン
    o += A.ellipse(1020, 950, 104, 13, '#ffffff') + A.path('M950 944L968 868H1072L1090 944Q1020 956 950 944Z', '#f2cf74') + A.path('M963 890L968 868H1072L1077 890Q1056 904 1046 892 1034 916 1020 896 1004 908 994 894 976 904 963 890Z', '#7c3f1c') + A.ellipse(1020, 868, 52, 9, '#93501f') + A.circle(1020, 846, 20, '#fff7e6') + A.circle(1020, 822, 12, c.accent);
    return A.svg(1920, 1080, o);
  },
  soda(c, A, x, y) {
    let s = A.ellipse(x, y + 8, 84, 13, '#5a3822', 'opacity=".5"') + A.path(`M${x - 74} ${y - 250}L${x - 50} ${y - 48}Q${x} ${y - 22} ${x + 50} ${y - 48}L${x + 74} ${y - 250}Z`, '#4fae7b') + A.path(`M${x - 74} ${y - 250}L${x - 50} ${y - 48}Q${x - 40} ${y - 40} ${x - 30} ${y - 36}L${x - 46} ${y - 250}Z`, '#8fd3a6');
    s += A.path(`M${x - 12} ${y - 36}h24v26h-24z`, '#cfe9dc') + A.path(`M${x - 56} ${y}q0-20 56-20t56 20q0 10-56 10t-56-10z`, '#dff1e8');
    [[-34, -200], [14, -190], [-14, -150], [26, -130], [-26, -96], [8, -80]].forEach(([a, b], i) => s += `<rect x="${x + a}" y="${y + b}" width="34" height="34" rx="6" fill="#ffffff" opacity=".35" transform="rotate(${i * 23} ${x + a + 17} ${y + b + 17})"/>`);
    return s + A.line(`M${x + 30} ${y - 110}L${x + 76} ${y - 356}`, c.accent, 11) + A.line(`M${x + 34} ${y - 130}L${x + 74} ${y - 350}`, '#fff', 4, 'stroke-dasharray="12 16"') + A.ellipse(x, y - 250, 74, 13, '#6cc292') + A.path(`M${x - 56} ${y - 252}Q${x - 62} ${y - 322} ${x} ${y - 326} ${x + 58} ${y - 322} ${x + 54} ${y - 252} ${x + 30} ${y - 236} ${x} ${y - 246} ${x - 34} ${y - 234} ${x - 56} ${y - 252}Z`, '#fff7e6') + A.path(`M${x - 40} ${y - 270}Q${x - 44} ${y - 306} ${x - 8} ${y - 314}`, 'none', 'stroke="#ffffff" stroke-width="8" stroke-linecap="round"') + A.circle(x - 16, y - 338, 19, c.accent) + A.circle(x - 22, y - 344, 5, '#ffffffaa') + A.line(`M${x - 14} ${y - 354}q6-34 34-40`, '#4b6b2f', 4);
  },
  props(c, A) {
    const p = [];
    // 吊り下げの灯り
    [[60, 190], [1690, 120]].forEach(([x, y], i) => i === 0 && p.push({ key: 1, x, y: 30, w: 190, h: 200, origin: '95px 0', vars: '--a:1.2deg;', anim: 'swing 5s ease-in-out infinite alternate', delay: -i, svg: A.svg(190, 200, A.line('M95 0V84', '#3a2416', 5) + A.path('M95 70q14 0 16 16h-32q2-16 16-16z', '#e2a63f') + A.path('M20 162Q28 88 95 84T170 162Z', '#2c5c47') + A.path('M20 162Q28 88 95 84 50 100 48 162Z', '#4a8168') + A.path('M20 160h150l-8 12H28z', '#1d4030') + A.ellipse(95, 172, 34, 15, '#ffe9ad')) }));
    for (let i = 0; i < 4; i++) p.push({ key: i < 2, x: 1270 + i * 26, y: 740, w: 40, h: 100, still: false, vars: `--dx:${i % 2 ? 16 : -14}px;--dy:-90px;--o:.75;`, anim: `rise ${3.6 + i * .5}s ease-out infinite`, delay: -i * 1.1, svg: A.svg(40, 100, A.line('M20 98C-4 74 42 54 18 28 12 18 18 8 24 2', '#ffffff', 8)) });
    const r = A.rng(8);
    for (let i = 0; i < 10; i++) p.push({ x: 620 + r() * 760, y: 420 + r() * 420, w: 7, h: 7, still: false, vars: `--dx:${r() * 80 - 40 | 0}px;--dy:${-60 - r() * 90 | 0}px;--o:.8;`, anim: `rise ${7 + r() * 6}s linear infinite`, delay: -r() * 12, svg: A.svg(7, 7, A.circle(3.5, 3.5, 3.5, '#fff7dc')) });
    for (let i = 0; i < 6; i++) p.push({ x: 1570 + r() * 66, y: 850 - r() * 40, w: 9, h: 9, still: false, vars: '--dx:0px;--dy:-130px;--o:.8;', anim: `rise ${2.2 + r() * 1.6}s linear infinite`, delay: -r() * 3, svg: A.svg(9, 9, A.circle(4.5, 4.5, 3.5, '#ffffff66', 'stroke="#fff" stroke-width="1.5"')) });
    return p;
  },
  bit: (c, A, i) => A.svg(30, 30, i % 3 === 0 ? A.circle(15, 18, 10, c.accent) + A.line('M15 8q3-7 9-7', '#4b6b2f', 3) : i % 3 === 1 ? `<g transform="rotate(25 15 15)">${A.ellipse(15, 15, 8, 12, '#6b3d22')}${A.line('M15 4q-5 11 0 22', '#3a2416', 2.5)}</g>` : A.rect(6, 6, 17, 17, '#fff', 'rx="4" stroke="#d8c49b" stroke-width="2"')),
  tile: (c, A) => ({ w: 80, h: 80, svg: A.rect(0, 0, 80, 80, '#2c5c47') + A.rect(0, 0, 40, 40, '#336850') + A.rect(40, 40, 40, 40, '#336850') + A.path('M40 28l12 12-12 12-12-12z', '#e2a63f') + A.path('M0-12l12 12L0 12-12 0zM80-12L92 0 80 12 68 0zM0 68l12 12L0 92-12 80zM80 68l12 12-12 12-12-12z', '#fbf0d9', 'opacity=".45"') }),
  frame: (c, A, h) => A.rect(h[0] - 9, h[1] - 9, h[2] + 18, h[3] + 18, 'none', 'rx="14" stroke="#5a3a25" stroke-width="18"') + A.rect(h[0] - 9, h[1] - 9, h[2] + 18, h[3] + 18, 'none', 'rx="14" stroke="#b07a4c" stroke-width="5"'),
  stinger(c, A) {
    // 縞の日よけが順に下り、下へ抜ける
    let s = ''; const n = 12, w = 160;
    for (let i = 0; i < n; i++) s += `<div style="left:${i * w - 1}px;top:-90px;width:${w + 2}px;height:1260px;animation-name:kissa-a;animation-delay:${(i % 2 ? .06 : 0) + Math.abs(i - 5.5) * .012}s;animation-duration:1.46s">${A.svg(162, 1260, A.path('M0 0H162V1180A81 80 0 0 1 0 1180Z', i % 2 ? '#fbf0d9' : c.accent) + A.path('M0 1150V1180A81 80 0 0 0 162 1180V1150A81 80 0 0 1 0 1150Z', '#00000018'))}</div>`;
    return s + `<div style="left:740px;top:320px;width:440px;height:440px;animation-name:kissa-m">${A.svg(440, 440, A.circle(220, 220, 214, '#2c5c47') + A.circle(220, 220, 190, 'none', 'stroke="#fbf0d9" stroke-width="6"') + A.line('M296 200q54-8 46 28t-62 26', '#fbf0d9', 18) + A.path('M114 172H302Q296 290 250 304H166Q120 290 114 172Z', '#fbf0d9') + A.ellipse(208, 320, 118, 13, '#fbf0d9') + A.line('M168 148c-20-24 18-34 0-62M208 148c-20-24 18-34 0-62M248 148c-20-24 18-34 0-62', c.sub, 9))}</div>`;
  },
  css: `
.t-kissa .panel, .t-kissa .nameplate, .t-kissa .alert .card { border: 4px solid var(--line); border-radius: 16px; box-shadow: inset 0 0 0 5px var(--panel), inset 0 0 0 7px #c9a877; }
.t-kissa .head { position: relative; margin: 0 0 14px; border-radius: 10px 10px 0 0; padding-bottom: 8px; }
.t-kissa .head::after { content: ""; position: absolute; left: 0; right: 0; top: 100%; height: 14px; background: radial-gradient(circle at 14px 0, var(--head) 13px, #0000 14px) 0 0 / 28px 14px repeat-x; }
.t-kissa .chatbox .head { margin: 0; } .t-kissa .nameplate { border-left-width: 22px; border-left-color: var(--accent); }
.t-kissa .full .nameplate { border-left-width: 12px; } .t-kissa .full .panel { box-shadow: none; }
.t-kissa .ticker { border-top: 6px solid var(--sub); } .t-kissa .tick-mark { border-radius: 50%; } .t-kissa .full .ticker { border: 0; border-radius: 24px; }
.t-kissa .title { left: 90px; top: 214px; width: 820px; background: #fbf0d9; border: 4px solid var(--line); border-radius: 18px; padding: 34px 44px 30px; box-shadow: inset 0 0 0 7px #fbf0d9, inset 0 0 0 9px #c9a877; }
.t-kissa .title h1 { font-size: 76px; max-height: 150px; } .t-kissa .kicker b { color: var(--mark); }
.t-kissa .clock { left: 90px; top: 548px; display: flex; align-items: center; gap: 30px; } .t-kissa .clock-label { display: grid; } .t-kissa .clock-label small { margin: 0; } .t-kissa .digits { font-size: 128px; } .t-kissa .soon .digits { font-size: 90px; }
.t-kissa .sched { left: 90px; top: 726px; width: 820px; } .t-kissa .sched ol { padding: 8px 40px 20px; } .t-kissa .sched li { font-size: 25px; } .t-kissa .sched .what { order: 0; flex: 0 1 auto; } .t-kissa .sched .day { order: -1; } .t-kissa .sched .time { order: 2; text-align: right; } .t-kissa .sched li::after { content: ""; order: 1; flex: 1; border-bottom: 3px dotted #a98a67; }
.t-kissa .social { left: 950px; bottom: 26px; color: #fff7e6; text-shadow: 0 2px 0 #4b2d1b; }
.t-kissa.s-break .clock { top: 640px; background: #fbf0d9; border: 4px solid var(--line); border-radius: 18px; padding: 16px 40px; }
.t-kissa .next { left: 90px; top: 660px; width: 820px; }
@keyframes kissa-a { 0% { transform: translateY(-1280px); } 42%, 58% { transform: none; } 100% { transform: translateY(1280px); } }
@keyframes kissa-m { 0%, 38% { opacity: 0; transform: scale(.4) rotate(-30deg); } 49%, 55% { opacity: 1; transform: none; } 68%, 100% { opacity: 0; transform: translateY(700px); } }
`
};
