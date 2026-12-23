/* 晴れた宇宙:白い船室と大きな丸窓。温室の緑、橙の縞の惑星。札は白い板に型番のような小さい字 */
OVERLAY_THEMES.orbit = {
  label: { ja: '晴れた宇宙', en: 'Sunny orbit' },
  fonts: {
    display: '"Avenir Next","Helvetica Neue","Hiragino Sans","BIZ UDPGothic","Segoe UI","Noto Sans JP",sans-serif',
    body: '"Avenir Next","Helvetica Neue","Hiragino Sans","BIZ UDPGothic","Segoe UI","Noto Sans JP",sans-serif'
  },
  colors: {
    panel: '#ffffff', ink: '#1b2c36', inkSub: '#51636d', head: '#ffffff', headInk: '#1b2c36', accent: '#e9541f', accentInk: '#1b1008', sub: '#1d7f86', subInk: '#ffffff', mark: '#b93c0e',
    bar: '#1b2c36', barInk: '#ffffff', line: '#f8fbfb', track: '#dbe4e6', sceneInk: '#1b2c36', sceneBase: '#e9eff0',
    bubble: '#ffffff', bubbleInk: '#1b2c36', bubbleName: '#b93c0e'
  },
  focus: [820, 40, 860],
  chat: { radius: '18px', bubble: '', photo: '14px' },
  scene(c, A) {
    const r = A.rng(21); let o = A.rect(0, 0, 1920, 1080, '#e9eff0');
    // 壁の板と継ぎ目
    o += A.rect(0, 0, 1920, 120, '#dfe7e9') + A.path('M0 120H1920', 'none', 'stroke="#c4d0d3" stroke-width="4"');
    [470, 1700].forEach(x => o += A.line(`M${x} 0V1080`, '#cdd8db', 4)); o += A.line('M0 640H700M1660 420H1920', '#cdd8db', 4);
    [[36, 150], [440, 150], [500, 150], [36, 610], [440, 610], [1730, 150], [1886, 150], [1730, 390], [1886, 390]].forEach(([x, y]) => o += A.circle(x, y, 7, '#c4d0d3'));
    // 天井の灯り
    o += A.rect(120, 40, 260, 34, '#fffdf2', 'rx="17" stroke="#c4d0d3" stroke-width="4"') + A.rect(560, 40, 260, 34, '#fffdf2', 'rx="17" stroke="#c4d0d3" stroke-width="4"');
    // 橙の帯
    o += A.path('M0 806H1920V838H0Z', c.accent) + A.path('M0 846H1920V856H0Z', '#f4b63a') + A.path('M0 864H1920V870H0Z', c.sub);
    // 丸窓
    const x = 1200, y = 470, q = 400;
    o += A.circle(x, y, q + 62, '#ccd7da') + A.circle(x, y - 5, q + 56, '#f8fbfb') + A.circle(x, y, q + 14, '#b9c7cb'); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; o += A.circle(x + Math.cos(a) * (q + 35), y + Math.sin(a) * (q + 35), 8, '#c4d0d3'); }
    let s = A.rect(x - q, y - q, q * 2, q * 2, '#123b4a') + A.circle(x + 120, y + 60, 420, '#17495a') + A.circle(x + 170, y + 110, 300, '#1c5768');
    for (let i = 0; i < 90; i++) s += A.circle(x - q + r() * q * 2, y - q + r() * q * 2, r() * 2 + .8, '#fdf6e0', `opacity="${A.n(.4 + r() * .6)}"`);
    // 縞の惑星と輪
    const px = x + 120, py = y + 96, pr = 210; const ring = `<ellipse cx="${px}" cy="${py}" rx="370" ry="74" fill="none" stroke="#f2d59a" stroke-width="26"/><ellipse cx="${px}" cy="${py}" rx="350" ry="66" fill="none" stroke="#c99b56" stroke-width="6"/>`; s += A.g(ring, `transform="rotate(-15 ${px} ${py})"`);
    s += `<clipPath id="o-pl"><circle cx="${px}" cy="${py}" r="${pr}"/></clipPath>` + A.g(A.rect(px - pr, py - pr, pr * 2, pr * 2, '#f0a24a') + [[-210, 46, '#f7c680'], [-150, 30, '#e9541f'], [-104, 60, '#fbe3b4'], [-30, 34, '#e98234'], [16, 70, '#f7c680'], [96, 26, '#d8481a'], [130, 80, '#f0a24a']].map(([dy, h, f]) => A.path(`M${px - 230} ${py + dy}Q${px} ${py + dy + 40} ${px + 230} ${py + dy - 8}V${py + dy + h}Q${px} ${py + dy + h + 40} ${px - 230} ${py + dy + h}Z`, f)).join('') + A.ellipse(px + 60, py + 70, 46, 20, '#c43d12') + A.path(`M${px - 60} ${py - 230}A240 240 0 0 0 ${px - 60} ${py + 230}H${px - 240}V${py - 230}Z`, '#ffffff', 'opacity=".16"') + A.path(`M${px + 60} ${py - 230}A260 260 0 0 1 ${px - 40} ${py + 240}H${px + 260}V${py - 230}Z`, '#5b1d0c', 'opacity=".28"'), 'clip-path="url(#o-pl)"');
    s += `<clipPath id="o-fr"><rect x="${px - 420}" y="${py}" width="840" height="160"/></clipPath><g transform="rotate(-15 ${px} ${py})"><g clip-path="url(#o-fr)">${ring}</g></g>`;
    s += A.circle(x - 190, y - 190, 54, '#dfe7e9') + A.circle(x - 205, y - 200, 12, '#b9c7cb') + A.circle(x - 172, y - 174, 17, '#b9c7cb') + A.circle(x - 180, y - 218, 7, '#b9c7cb');
    o += `<clipPath id="o-w"><circle cx="${x}" cy="${y}" r="${q}"/></clipPath>` + A.g(s, 'clip-path="url(#o-w)"') + A.path(`M${x - 330} ${y - 190}A380 380 0 0 1 ${x - 120} ${y - 356}`, 'none', 'stroke="#ffffff" stroke-width="20" stroke-linecap="round" opacity=".55"') + A.path(`M${x - 366} ${y - 90}l12-34`, 'none', 'stroke="#ffffff" stroke-width="20" stroke-linecap="round" opacity=".55"');
    // 右の操作盤
    o += A.rect(1734, 470, 170, 270, '#f8fbfb', 'rx="22" stroke="#c4d0d3" stroke-width="4"') + A.circle(1790, 536, 36, '#dbe4e6') + A.line('M1790 536l20-22', c.accent, 7) + A.circle(1866, 520, 13, '#f4b63a') + A.circle(1866, 556, 13, c.sub) + [0, 1, 2, 3].map(i => A.rect(1758, 600 + i * 30, 122, 14, '#dbe4e6', 'rx="7"') + A.rect(1758, 600 + i * 30, [90, 54, 108, 70][i], 14, i % 2 ? c.sub : c.accent, 'rx="7"')).join('');
    // 温室の棚
    o += A.rect(0, 930, 1920, 150, '#f8fbfb') + A.rect(0, 930, 1920, 14, '#c4d0d3'); for (let i = 0; i < 6; i++) o += A.rect(30 + i * 320, 974, 270, 62, '#e3ebec', 'rx="31"');
    const stem = (bx, h, k, f) => { let t = A.line(`M${bx} 934Q${bx + k * 20} ${934 - h * .6} ${bx + k * 34} ${934 - h}`, '#2f6a4c', 7); for (let i = 1; i < 5; i++) { const u = i / 4.4, X = bx + k * 34 * u * u, Y = 934 - h * u; t += `<g transform="translate(${A.n(X)} ${A.n(Y)})">${A.path('M0 0C26-34 62-32 78-14 58 8 24 12 0 0Z', f)}${A.path('M0 0C-26-34-62-32-78-14-58 8-24 12 0 0Z', '#3f8f5f')}</g>`; } return t + A.circle(bx + k * 34, 934 - h - 14, 20, '#f4b63a') + A.circle(bx + k * 34, 934 - h - 14, 9, c.accent); };
    o += stem(690, 210, -1, '#58ab70') + stem(790, 150, 1, '#6cbb7c') + stem(1640, 190, 1, '#58ab70') + stem(1760, 140, -1, '#6cbb7c') + stem(1850, 180, .5, '#58ab70');
    for (let i = 0; i < 34; i++) { const bx = 590 + r() * 330 + (i % 2) * 960; if (bx < 1930) o += A.circle(bx, 926 - r() * 18, 16 + r() * 16, ['#3f8f5f', '#58ab70', '#2f7a52'][i % 3]); }
    o += A.rect(560, 926, 400, 26, '#d5dfe1', 'rx="8"') + A.rect(1540, 926, 390, 26, '#d5dfe1', 'rx="8"');
    return A.svg(1920, 1080, o);
  },
  props(c, A) {
    const p = [{ key: 1, x: 850, y: 250, w: 130, h: 62, vars: '--d:560px;', anim: 'drift 46s linear infinite alternate', svg: A.svg(130, 62, A.path('M2 32Q20 12 66 12T126 32Q110 50 66 50T2 32Z', '#ffffff') + A.path('M34 12L22-6H50L70 12ZM34 50L22 68H50L70 50Z', c.accent) + A.path('M92 18Q112 22 118 30H88Z', '#7fc4cf') + A.rect(-2, 24, 12, 16, '#51636d', 'rx="3"') + A.path('M2 32H-26', 'none', 'stroke="#f4b63a" stroke-width="6" stroke-linecap="round"')) }];
    const r = A.rng(4);
    for (let i = 0; i < 8; i++) { const a = r() * 6.28, q = 180 + r() * 190; p.push({ x: 1190 + Math.cos(a) * q, y: 440 - Math.abs(Math.sin(a)) * q * .9, w: 20, h: 20, vars: '--lo:.1;', anim: `twinkle ${1.6 + r() * 2}s ease-in-out infinite alternate`, delay: -r() * 3, svg: A.svg(20, 20, A.path('M10 0l2 8 8 2-8 2-2 8-2-8-8-2 8-2z', '#fffbe8')) }); }
    p.push({ key: 1, x: 1726, y: 160, w: 170, h: 170, anim: 'spin 24s linear infinite', svg: A.svg(170, 170, A.circle(85, 85, 80, '#f8fbfb', 'stroke="#c4d0d3" stroke-width="5"') + Array.from({ length: 6 }, (_, i) => `<path transform="rotate(${i * 60} 85 85)" d="M85 74Q106 46 85 18 66 34 85 74Z" fill="${i % 2 ? '#c4d0d3' : '#dbe4e6'}"/>`).join('') + A.circle(85, 85, 14, c.accent)) });
    [[600, 800], [930, 826]].forEach(([x, y], i) => p.push({ key: 1, x, y, w: 60, h: 120, origin: '30px 120px', vars: '--a:4deg;', anim: `swing ${3 + i}s ease-in-out infinite alternate`, svg: A.svg(60, 120, A.line('M30 120V30', '#2f6a4c', 6) + A.ellipse(30, 26, 22, 26, i ? '#f4b63a' : c.accent) + A.path('M30 90Q58 80 58 56 34 60 30 90Z', '#58ab70')) }));
    return p;
  },
  bit: (c, A, i) => A.svg(26, 26, i % 3 === 0 ? A.circle(13, 13, 9, 'none', `stroke="${c.accent}" stroke-width="6"`) : i % 3 === 1 ? A.path('M13 0l3 10 10 3-10 3-3 10-3-10-10-3 10-3z', '#f4b63a') : A.rect(3, 9, 20, 9, c.sub, 'rx="4.5"')),
  tile: (c, A) => ({ w: 160, h: 160, svg: A.rect(0, 0, 160, 160, '#e9eff0') + A.path('M0 0H160M0 0V160', 'none', 'stroke="#cdd8db" stroke-width="6"') + A.circle(16, 16, 5, '#c4d0d3') + A.circle(144, 16, 5, '#c4d0d3') + A.circle(16, 144, 5, '#c4d0d3') + A.circle(144, 144, 5, '#c4d0d3') }),
  frame: (c, A, h) => A.rect(h[0] - 8, h[1] - 8, h[2] + 16, h[3] + 16, 'none', 'rx="30" stroke="#ffffff" stroke-width="16"') + A.path(`M${h[0]} ${h[1]}h34a34 34 0 0 0-34 34zM${h[0] + h[2]} ${h[1]}v34a34 34 0 0 0-34-34zM${h[0]} ${h[1] + h[3]}v-34a34 34 0 0 0 34 34zM${h[0] + h[2]} ${h[1] + h[3]}h-34a34 34 0 0 0 34-34z`, '#ffffff') + A.rect(h[0] + 60, h[1] + h[3] + 1, 240, 12, c.accent) + A.rect(h[0] + 306, h[1] + h[3] + 1, 80, 12, '#f4b63a') + A.rect(h[0] + 392, h[1] + h[3] + 1, 36, 12, c.sub),
  stinger(c, A) {
    // 丸い端の太い帯が追いかけ合って横切る
    const bar = (f, d, y, h, w = 5400) => `<div style="left:0;top:${y}px;width:${w}px;height:${h}px;border-radius:${h / 2}px;background:${f};animation-name:orbit-b;animation-delay:${d}s;animation-duration:1.4s"></div>`;
    return [0, 1, 2].map(i => bar(c.sub, i * .05, i * 360 - 2, 364)).join('') + [0, 1, 2].map(i => bar('#f4b63a', .05 + (2 - i) * .05, i * 360 - 2, 364, 4900)).join('') + [0, 1, 2].map(i => bar(c.accent, .09 + i * .03, i * 360 - 2, 364, 4500)).join('') + `<div style="left:0;top:-420px;width:3840px;height:1920px;border-radius:960px;background:#f8fbfb;animation-name:orbit-w"></div><div style="left:700px;top:280px;width:520px;height:520px;animation-name:orbit-m">${A.svg(520, 520, A.path('M30 330A250 60 -18 0 1 490 190', 'none', 'stroke="#1b2c36" stroke-width="16"') + A.circle(260, 260, 150, c.accent) + A.path('M118 214Q260 262 402 210L408 250Q260 304 112 254ZM124 320Q260 366 396 316L376 354Q260 392 146 356Z', '#fbe3b4') + A.path('M30 330A250 60 -18 0 0 490 190', 'none', 'stroke="#1b2c36" stroke-width="16"'))}</div>`;
  },
  css: `
.t-orbit .panel, .t-orbit .nameplate, .t-orbit .alert .card { border-radius: 30px; box-shadow: 0 0 0 3px #c4d0d3; }
.t-orbit .head { border-radius: 30px 30px 0 0; padding: 16px 26px 8px; align-items: center; } .t-orbit .head::before { content: ""; width: 34px; height: 14px; border-radius: 7px; background: var(--accent); } .t-orbit .head small { margin-left: auto; color: var(--inkSub); }
.t-orbit .topic p { padding: 8px 26px 26px; } .t-orbit .framed .topic p { padding: 0 26px; } .t-orbit .goals .goal { padding: 6px 26px 22px; } .t-orbit .framed .goal, .t-orbit .full .goal { padding: 6px 24px; }
.t-orbit .nameplate { padding-left: 58px; } .t-orbit .nameplate::before { content: ""; position: absolute; left: 22px; top: 24px; bottom: 24px; width: 14px; border-radius: 7px; background: linear-gradient(var(--accent) 0 60%, #f4b63a 60% 82%, var(--sub) 82%); } .t-orbit .full .nameplate { padding-left: 48px; border-radius: 24px; } .t-orbit .full .nameplate::before { top: 18px; bottom: 18px; }
.t-orbit .ticker { border-top: 6px solid var(--accent); } .t-orbit .full .ticker { border: 0; border-radius: 24px; } .t-orbit .tick-mark { border-radius: 8px; width: 34px; height: 14px; transform: none; }
.t-orbit .title { left: 90px; top: 150px; width: 660px; } .t-orbit .title h1 { font-size: 84px; max-height: 190px; letter-spacing: -.01em; } .t-orbit .kicker b { background: var(--accent); color: var(--accentInk); padding: 6px 22px; border-radius: 30px; font-size: 32px; }
.t-orbit .kicker small { font-size: 24px; } .t-orbit .clock { left: 90px; top: 476px; } .t-orbit .digits { font-size: 176px; font-weight: 600; letter-spacing: -.03em; }
.t-orbit .sched { left: 90px; top: 724px; width: 660px; } .t-orbit .sched ol { padding: 4px 28px 20px; } .t-orbit .sched li { font-size: 25px; line-height: 1.7; border-top: 2px solid #dbe4e6; }
.t-orbit .social { left: 800px; bottom: 34px; background: #ffffff; border-radius: 30px; padding: 10px 30px; }
.t-orbit .note { font-size: 34px; } .t-orbit .next { left: 90px; top: 640px; width: 660px; } .t-orbit .next p:last-child { padding: 6px 28px 26px; }
@keyframes orbit-b { 0% { transform: translateX(-5500px); } 100% { transform: translateX(2100px); } }
@keyframes orbit-w { 0%, 14% { transform: translateX(-3900px); } 45%, 55% { transform: translateX(-960px); } 86%, 100% { transform: translateX(1980px); } }
@keyframes orbit-m { 0%, 34% { opacity: 0; transform: translateX(-300px) scale(.6); } 47%, 54% { opacity: 1; transform: none; } 66%, 100% { opacity: 0; transform: translateX(400px) scale(.8); } }
`
};
