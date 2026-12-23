/* 和風の夜:藍の空、大きな月、提灯の並ぶ坂の町。札は隅を切った藍の板に金の線 */
OVERLAY_THEMES.yoi = {
  label: { ja: '和風の夜', en: 'Lantern night' },
  fonts: {
    display: '"Hiragino Mincho ProN","Yu Mincho","YuMincho","BIZ UDMincho","Noto Serif JP",serif',
    body: '"Hiragino Sans","Yu Gothic","BIZ UDGothic","Noto Sans JP",sans-serif'
  },
  colors: {
    panel: '#14263c', ink: '#f7eedb', inkSub: '#c3cbd2', head: '#cc3f25', headInk: '#ffffff', accent: '#cc3f25', accentInk: '#ffffff', sub: '#e3b55a', subInk: '#2a1b08', mark: '#f0c56c',
    bar: '#0d1a2b', barInk: '#f7eedb', line: '#e3b55a', track: '#2c4058', sceneInk: '#fff6e2', sceneBase: '#2f4a68',
    bubble: '#14263c', bubbleInk: '#f7eedb', bubbleName: '#f0c56c'
  },
  focus: [760, 60, 900],
  chat: { radius: '4px', bubble: 'border-left: 5px solid #e3b55a;', photo: '6px' },
  lantern(c, A, body, w = 90, h = 118) {
    let ribs = ''; for (let i = 1; i < 7; i++) ribs += A.line(`M${10 + Math.abs(3.5 - i) * 2.2} ${14 + i * 13}Q45 ${20 + i * 13} ${80 - Math.abs(3.5 - i) * 2.2} ${14 + i * 13}`, '#00000022', 2);
    return A.svg(w, h, A.path('M26 12Q4 22 4 59T26 106H64Q86 96 86 59T64 12Z', body) + A.path('M30 12Q14 24 14 59T30 106H45V12Z', '#ffffff2e') + ribs + A.rect(24, 5, 42, 9, '#1a1410') + A.rect(24, 104, 42, 9, '#1a1410') + A.line('M45 5V-22', '#1a1410', 3) + A.ellipse(45, 62, 20, 24, '#fff2c266'));
  },
  scene(c, A) {
    const r = A.rng(11); let o = '';
    o += A.rect(0, 0, 1920, 1080, 'url(#y-sky)');
    for (let i = 0; i < 110; i++) o += A.circle(r() * 1920, r() * 520, r() * 1.6 + .5, '#f7eedb', `opacity="${A.n(.25 + r() * .6)}"`);
    // 月と、たなびく雲(すやり霞の形)
    o += A.circle(1260, 330, 330, 'url(#y-halo)') + A.circle(1260, 330, 196, '#f4dfa8') + A.path('M1172 250q34-26 72-8t60-14q22 34-18 48t-66 6-48-32zM1300 396q30-18 62 2t-8 34-54-36zM1150 380q22-12 40 6t-22 22-18-28z', '#e6c987');
    const haze = (x, y, w, f, k = 1) => { let d = ''; [[0, 0, w], [w * .16, 30, w * .8], [-w * .1, 60, w * .72]].forEach(([dx, dy, ww]) => { d += A.rect(x + dx, y + dy * k, ww, 30 * k, f, `rx="${15 * k}"`); }); return d; };
    o += haze(1010, 420, 380, '#3a5878') + haze(1330, 236, 330, '#30496a', .8) + haze(560, 180, 420, '#223c5b', .9) + haze(60, 420, 460, '#2b4767', .8) + haze(1560, 520, 420, '#3f5d79', .8);
    // 山
    o += A.path(A.smooth([[0, 640], [240, 540], [460, 620], [760, 500], [980, 600], [1280, 560], [1560, 640], [1760, 570], [1920, 620]]) + 'V1080H0Z', '#2a4460');
    o += A.path(A.smooth([[0, 740], [300, 660], [620, 720], [900, 640], [1240, 720], [1600, 650], [1920, 730]]) + 'V1080H0Z', '#1f3650');
    // 町の屋根。奥から手前へ 3 段
    const house = (x, y, w, h, wall, roof, lit) => {
      let s = A.rect(x, y, w, h, wall);
      s += A.path(`M${x - 26} ${y + 6}Q${x + 12} ${y - 6} ${x + w * .2} ${y - 44}H${x + w * .8}Q${x + w - 12} ${y - 6} ${x + w + 26} ${y + 6}Z`, roof) + A.rect(x + w * .18, y - 52, w * .64, 10, roof, 'rx="4"');
      for (let k = 1; k < 7; k++) s += A.line(`M${A.n(x + w * (.2 + .6 * k / 7))} ${y - 42}L${A.n(x - 26 + (w + 52) * k / 7)} ${y + 4}`, '#ffffff12', 2);
      const n = Math.max(1, Math.floor(w / 62));
      for (let k = 0; k < n; k++) if (r() < lit) { const wx = x + 14 + k * ((w - 20) / n), ww = (w - 20) / n - 10; s += A.rect(wx, y + 26, ww, 46, '#f5b95c') + A.line(`M${wx + ww / 2} ${y + 26}v46M${wx} ${y + 41}h${ww}M${wx} ${y + 57}h${ww}`, '#7a4a22', 2.5); }
      return s;
    };
    for (let i = 0; i < 13; i++) o += house(-30 + i * 154, 742 + (i * 37 % 46), 116, 180, '#1b2f47', '#142538', .75);
    for (let i = 0; i < 9; i++) o += house(-70 + i * 232, 846 + (i * 53 % 40), 180, 240, '#15263a', '#0e1b2b', .8);
    o += A.path('M0 1006H1920V1080H0Z', '#0b1625');
    // 手前の朱い欄干
    o += A.rect(0, 962, 1920, 20, c.accent) + A.rect(0, 962, 1920, 6, '#ffffff33') + A.rect(0, 1022, 1920, 12, c.accent, 'opacity=".85"');
    for (let x = 60; x < 1920; x += 225) o += A.rect(x, 934, 30, 146, c.accent) + A.rect(x, 934, 9, 146, '#ffffff26') + A.path(`M${x - 5} 936h40v-12q-4-22-20-34-16 12-20 34z`, '#2a2019') + A.rect(x - 5, 930, 40, 8, c.sub);
    // 右上から松の枝
    o += A.line('M1930 70Q1790 88 1700 150T1540 196', '#0c1624', 18) + A.line('M1800 100Q1760 180 1690 226', '#0c1624', 10);
    [[1540, 196, 74], [1640, 150, 84], [1742, 104, 92], [1690, 232, 70], [1846, 74, 96]].forEach(([x, y, s]) => { let d = ''; for (let i = 0; i < 27; i++) { const a = Math.PI * (1 + i / 26); d += `M${x} ${y}l${A.n(Math.cos(a) * s)} ${A.n(Math.sin(a) * s * .62)}`; } o += A.line(d, '#1d4640', 4.5) + A.line(d.replace(/M(\S+) (\S+)l/g, (m, a, b) => `M${+a + 6} ${+b + 8}l`), '#12302f', 3); });
    // 提灯の綱
    o += A.line('M-10 26Q480 132 960 60T1930 20', '#1a1410', 4);
    return A.svg(1920, 1080, `<defs>${A.lin('y-sky', [[0, '#101f35'], [.5, '#28425f'], [.72, '#6b7078'], [1, '#c98d5e']])}${A.rad('y-halo', [[0, '#f4dfa8', .5], [.6, '#f4dfa8', .16], [1, '#f4dfa8', 0]])}</defs>` + o);
  },
  props(c, A) {
    const p = [], ys = [[60, 58], [250, 84], [440, 96], [1010, 74], [1200, 58], [1390, 46]];
    ys.forEach(([x, y], i) => p.push({ key: 1, x, y: y + 18, w: 90, h: 118, origin: '45px -18px', vars: `--a:${2 + i % 3}deg;`, anim: `swing ${3.6 + i * .35}s ease-in-out infinite alternate`, delay: -i * .7, svg: this.lantern(c, A, i % 2 ? '#f3e2bd' : c.accent) }));
    const r = A.rng(5);
    for (let i = 0; i < 12; i++) p.push({ x: 300 + r() * 1800, y: -60, w: 24, h: 24, still: false, vars: `--dx:${-500 - r() * 500 | 0}px;--dy:1200px;--r:${500 + r() * 500 | 0}deg;`, anim: `fly ${13 + r() * 9}s linear infinite`, delay: -r() * 22, svg: this.bit(c, A, i) });
    return p;
  },
  bit: (c, A, i) => A.svg(24, 24, A.path('M12 7L16 2C22 8 22 15 12 23 2 15 2 8 8 2Z', i % 3 ? '#f3c6bd' : '#f7eedb')),
  // 枠の地:青海波
  tile: (c, A) => { let s = A.rect(0, 0, 96, 48, '#14263c'); const w = (x, y) => [48, 36, 24, 12].map((q, i) => A.circle(x, y, q, i % 2 ? '#1c3450' : '#14263c', 'stroke="#3a5674" stroke-width="2"')).join(''); s += w(0, 24) + w(96, 24) + w(48, 48) + w(0, 72) + w(96, 72); return { w: 96, h: 48, svg: s }; },
  frame: (c, A, h) => { const [x, y, w, g] = h, k = 34; return A.rect(x - 5, y - 5, w + 10, g + 10, 'none', `stroke="${c.sub}" stroke-width="10"`) + [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + g, 1, -1], [x + w, y + g, -1, -1]].map(([a, b, sx, sy]) => `<g transform="translate(${a} ${b}) scale(${sx} ${sy})">${A.path(`M-10-10H${k * 2.6}L-10 ${k * 2.6}Z`, c.accent)}${A.line(`M0 ${k * 1.6}V0H${k * 1.6}`, c.sub, 5)}</g>`).join(''); },
  stinger(c, A) {
    // 襖が左右から閉まり、開く
    const pane = (i) => { const l = i < 2, W = 480; return `<div style="left:${i * W}px;top:0;width:${W}px;height:1080px;animation-name:yoi-${l ? 'l' : 'r'}${i === 0 || i === 3 ? 1 : 2}">${A.svg(480, 1080, A.rect(0, 0, 480, 1080, '#f1e5ca') + (() => { let s = ''; for (let y = 1010; y < 1100; y += 45) for (let x = (y / 45 | 0) % 2 * 60 - 60; x < 540; x += 120) s += [60, 44, 28].map((q, j) => A.circle(x, y + 60, q, j % 2 ? '#f1e5ca' : '#27466a')).join(''); return s; })() + A.path(`M0 ${760 - i * 60}Q160 ${690 - i * 60} 280 ${740 - i * 60}T480 ${700 - i * 60}V900Q300 850 0 930Z`, c.sub, 'opacity=".55"') + A.rect(0, 0, 480, 1080, 'none', 'stroke="#2a1b12" stroke-width="28"') + A.circle(l ? (i ? 420 : 60) : (i === 2 ? 60 : 420), 560, 26, '#2a1b12') + A.circle(l ? (i ? 420 : 60) : (i === 2 ? 60 : 420), 560, 17, c.sub))}</div>`; };
    return [0, 1, 2, 3].map(pane).join('') + `<div style="left:760px;top:340px;width:400px;height:400px;animation-name:yoi-mon">${A.svg(400, 400, A.circle(200, 200, 196, c.accent) + A.circle(200, 200, 172, 'none', 'stroke="#fff6e2" stroke-width="8"') + A.circle(214, 190, 104, '#f4dfa8') + A.path('M70 262h190a16 16 0 0 1 0 32H70zM128 220h196a14 14 0 0 1 0 28H128zM110 304h150a14 14 0 0 1 0 28H110z', '#fff6e2'))}</div>`;
  },
  css: `
.t-yoi .panel, .t-yoi .nameplate, .t-yoi .alert .card { clip-path: polygon(20px 0, calc(100% - 20px) 0, 100% 20px, 100% calc(100% - 20px), calc(100% - 20px) 100%, 20px 100%, 0 calc(100% - 20px), 0 20px);
  background: linear-gradient(var(--sub), var(--sub)) 8px 8px / calc(100% - 16px) 2px no-repeat, linear-gradient(var(--sub), var(--sub)) 8px calc(100% - 8px) / calc(100% - 16px) 2px no-repeat, linear-gradient(var(--sub), var(--sub)) 8px 8px / 2px calc(100% - 16px) no-repeat, linear-gradient(var(--sub), var(--sub)) calc(100% - 8px) 8px / 2px calc(100% - 16px) no-repeat, var(--panel); }
.t-yoi .head { margin: 18px 22px 0; padding: 7px 16px; width: fit-content; }
.t-yoi .chatbox .head { margin-top: 14px; }
.t-yoi .nameplate { padding-left: 100px; } .t-yoi .full .nameplate { padding-left: 60px; }
.t-yoi .nameplate::before { content: ""; position: absolute; left: 34px; top: 50%; width: 42px; height: 42px; margin-top: -21px; border-radius: 50%; background: var(--sub); box-shadow: inset 12px -5px 0 0 var(--accent); }
.t-yoi .full .nameplate::before { left: 24px; width: 24px; height: 24px; margin-top: -12px; box-shadow: inset 7px -3px 0 0 var(--accent); }
.t-yoi .ticker { border-top: 4px solid var(--sub); } .t-yoi .full .ticker { border: 0; }
.t-yoi .ico { border-radius: 50%; box-shadow: 0 0 0 5px var(--panel), 0 0 0 8px var(--sub); }
.t-yoi .title { top: 236px; } .t-yoi .title h1 { max-height: 146px; text-shadow: 0 4px 0 #101f35; } .t-yoi .clock { top: 520px; }
.t-yoi .kicker b, .t-yoi .who, .t-yoi .clock-label, .t-yoi .digits { text-shadow: 0 2px 0 #101f35; }
.t-yoi .digits { font-size: 170px; }
.t-yoi .sched { top: 745px; width: 720px; } .t-yoi .sched ol { padding: 8px 30px 20px; } .t-yoi .sched .head { margin-top: 18px; } .t-yoi .sched li { font-size: 26px; line-height: 1.45; }
.t-yoi .next { top: 640px; } .t-yoi .next p:last-child { padding-left: 30px; }
.t-yoi .social { left: 880px; right: 40px; bottom: 36px; background: #0b1625; padding: 10px 26px; width: fit-content; }
.t-yoi .gauge { border-radius: 0; } .t-yoi.s-break .clock { top: 640px; background: #101f35; border: 2px solid var(--sub); padding: 14px 34px 18px; } .t-yoi.s-break .digits { font-size: 140px; } .t-yoi .framed .goal { padding-left: 32px; padding-right: 32px; } .t-yoi .framed .topic p { padding: 0 32px; } .t-yoi .full .goal { padding: 8px 24px; }
@keyframes yoi-l1 { 0% { transform: translateX(-980px); } 38%, 62% { transform: none; } 100% { transform: translateX(-980px); } }
@keyframes yoi-l2 { 0% { transform: translateX(-980px); } 45%, 55% { transform: none; } 100% { transform: translateX(-980px); } }
@keyframes yoi-r1 { 0% { transform: translateX(980px); } 38%, 62% { transform: none; } 100% { transform: translateX(980px); } }
@keyframes yoi-r2 { 0% { transform: translateX(980px); } 45%, 55% { transform: none; } 100% { transform: translateX(980px); } }
@keyframes yoi-mon { 0%, 36% { opacity: 0; transform: scale(.5); } 47%, 56% { opacity: 1; transform: none; } 66%, 100% { opacity: 0; transform: scale(1.3); } }
`
};
