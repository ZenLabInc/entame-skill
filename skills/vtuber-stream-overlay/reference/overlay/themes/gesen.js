/* ゲームセンター:ドット絵の筐体とぬいぐるみ機。札は段々の角。光らせず、平らな色だけで組む */
OVERLAY_THEMES.gesen = {
  label: { ja: 'ゲームセンター', en: 'Pixel arcade' },
  fonts: {
    display: '"DotGothic16","Hiragino Kaku Gothic StdN","Hiragino Sans","BIZ UDGothic","Meiryo","Noto Sans JP",monospace',
    body: '"Hiragino Sans","BIZ UDGothic","Meiryo","Noto Sans JP",sans-serif'
  },
  colors: {
    panel: '#182742', ink: '#fff4d9', inkSub: '#b9c6d6', head: '#ffc93c', headInk: '#182742', accent: '#ffc93c', accentInk: '#182742', sub: '#d3303a', subInk: '#ffffff', mark: '#ffc93c',
    bar: '#d3303a', barInk: '#ffffff', line: '#fff4d9', track: '#33486b', sceneInk: '#fff4d9', sceneBase: '#22375a',
    bubble: '#182742', bubbleInk: '#fff4d9', bubbleName: '#ffc93c'
  },
  focus: [820, 160, 820],
  chat: { radius: '0', bubble: 'box-shadow: inset 0 0 0 4px #4c6690;', photo: '0' },
  // 自作の 5x7 の数字
  FONT: { 0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'], 1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'], 2: ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'], 3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'], 4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'], 6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '..#..', '..#..', '.#...', '.#...'], 8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'], ':': ['..', '##', '##', '..', '##', '##', '..'] },
  digit(ch, c, A) { const g = this.FONT[ch] || this.FONT[0]; return A.svg(g[0].length + 1, 8.2, A.g(A.pixels(g, { '#': c.sub }), 'transform="translate(.55 .6)"') + A.pixels(g, { '#': c.sceneInk })); },
  // ぬいぐるみ(自作のドット絵):耳の丸い生き物
  PLUSH: ['..bb....bb..', '.baab..baab.', '.baaaaaaaab.', 'baaaaaaaaaab', 'baakaaaakaab', 'baaaaeeaaaab', 'bapaaeeaapab', '.baaaaaaaab.', '.baaaaaaaab.', 'baaawwwwaaab', 'baaawwwwaaab', '.bbabbbbabb.'],
  plush(A, a, b, s = 1) { return A.pixels(this.PLUSH, { a, b, k: '#182742', e: '#182742', p: '#f08a7a', w: '#fff4d9' }, s); },
  scene(c, A) {
    const S = 8; let o = A.rect(0, 0, 1920, 1080, '#22375a');
    // 壁:下がり天井と市松の帯
    o += A.rect(0, 0, 1920, 96, '#182742'); for (let x = 0; x < 1920; x += 96) o += A.rect(x + 24, 32, 48, 16, '#fff4d9') + A.rect(x + 24, 48, 48, 8, '#ffc93c');
    for (let x = 0; x < 1920; x += 48) o += A.rect(x, 96, 24, 24, '#fff4d9') + A.rect(x + 24, 120, 24, 24, '#fff4d9') + A.rect(x + 24, 96, 24, 24, '#d3303a') + A.rect(x, 120, 24, 24, '#d3303a');
    for (let y = 176; y < 780; y += 64) for (let x = (y / 64 | 0) % 2 * 64; x < 1920; x += 128) o += A.rect(x, y, 8, 8, '#2f4870') + A.rect(x - 8, y + 8, 24, 8, '#2f4870') + A.rect(x, y + 16, 8, 8, '#2f4870');
    // 床の絨毯
    o += A.rect(0, 800, 1920, 280, '#1f6f78') + A.rect(0, 800, 1920, 16, '#14494f'); const r = A.rng(2); for (let y = 832; y < 1080; y += 56) for (let x = 0; x < 1920; x += 112) { const q = r(), X = x + (y / 56 | 0) % 2 * 56; o += q < .35 ? A.rect(X, y, 24, 8, '#ffc93c') + A.rect(X + 16, y + 8, 8, 16, '#ffc93c') : q < .7 ? A.rect(X, y + 8, 16, 16, '#d3303a') : A.rect(X, y, 8, 24, '#fff4d9') + A.rect(X - 8, y + 8, 24, 8, '#fff4d9'); }
    // 筐体
    const cab = (x, y, body, dark, scr) => { const P = (a, b, w, h, f) => A.rect(x + a * S, y + b * S, w * S, h * S, f); let s = P(-1, 66, 32, 3, '#12334a88'); s += P(1, 0, 28, 10, dark) + P(2, 1, 26, 8, '#fff4d9') + P(4, 3, 4, 4, body) + P(10, 3, 10, 1.5, dark) + P(10, 5.5, 14, 1.5, body) + P(0, 10, 30, 27, dark) + P(2, 10, 26, 27, body) + P(4, 12, 22, 19, '#101a2c') + P(5, 13, 20, 17, scr); s += P(-1, 37, 32, 6, '#fff4d9') + P(-1, 41, 32, 2, '#c9bfa6') + P(4, 34, 3, 3, '#d3303a') + P(5, 36, 1, 3, '#182742') + P(14, 38, 3, 2, '#d3303a') + P(19, 38, 3, 2, '#ffc93c') + P(24, 38, 3, 2, '#2fa4b5') + P(1, 43, 28, 24, body) + P(1, 43, 3, 24, dark) + P(26, 43, 3, 24, dark) + P(9, 48, 12, 14, dark) + P(11, 50, 8, 4, '#101a2c') + P(13, 57, 4, 1, '#ffc93c'); return s; };
    const H = 268; o += cab(40, H, '#d3303a', '#a8262e', '#2fa4b5') + cab(320, H, '#2fa4b5', '#1c7480', '#fff4d9') + cab(600, H, '#ffc93c', '#cf9620', '#22375a') + cab(1640, H, '#d3303a', '#a8262e', '#ffc93c');
    // 画面の中(飛び越える遊び・的・星)
    o += A.rect(80, 480, 160, 24, '#fff4d9') + A.rect(136, 440, 48, 8, '#ffc93c') + A.rect(200, 416, 32, 8, '#ffc93c') + A.g(this.plush(A, '#ffc93c', '#a8662e', 4), 'transform="translate(88 432)"') + A.rect(368, 388, 16, 16, '#d3303a') + A.rect(400, 388, 16, 16, '#d3303a') + A.rect(432, 388, 16, 16, '#2fa4b5') + A.rect(464, 388, 16, 16, '#2fa4b5') + A.rect(376, 412, 104, 8, '#22375a') + A.rect(408, 484, 48, 8, '#d3303a') + A.rect(440, 452, 8, 8, '#22375a');
    [[656, 390], [704, 410], [752, 384], [672, 440], [736, 460]].forEach(([x, y]) => o += A.rect(x, y, 8, 8, '#fff4d9')); o += A.path('M704 496h8v-16h8v16h8v8h-24z', '#ffc93c') + A.rect(1696, 400, 128, 16, '#d3303a') + A.rect(1696, 432, 96, 16, '#182742') + A.rect(1696, 464, 112, 16, '#182742');
    // ぬいぐるみ機(中央)
    const bx = 920, by = 176; const B = (a, b, w, h, f) => A.rect(bx + a * S, by + b * S, w * S, h * S, f);
    o += B(-2, 78, 84, 4, '#12334a88') + B(0, 0, 80, 12, '#d3303a') + B(0, 0, 80, 1, '#ff8a80') + B(2, 2, 76, 8, '#fff4d9') + B(0, 12, 80, 44, '#d3303a') + B(3, 12, 74, 42, '#7ec8cf') + B(3, 12, 74, 3, '#5fb0b8') + B(0, 56, 80, 23, '#d3303a') + B(0, 56, 80, 3, '#a8262e') + B(4, 62, 24, 14, '#101a2c') + B(6, 64, 20, 8, '#33486b') + B(34, 61, 40, 6, '#fff4d9') + B(34, 65, 40, 2, '#c9bfa6') + B(40, 57, 4, 4, '#182742') + B(41, 59, 2, 4, '#182742') + B(52, 62, 5, 3, '#ffc93c') + B(61, 62, 5, 3, '#2fa4b5') + B(34, 70, 40, 6, '#a8262e');
    for (let i = 0; i < 9; i++) o += B(6 + i * 8, 5, 2, 2, i % 2 ? '#2fa4b5' : '#d3303a') + B(8 + i * 8, 3.5, 2, 2, '#ffc93c');
    const toys = [['#ffc93c', '#a8662e'], ['#f5a6b0', '#b04b62'], ['#fff4d9', '#8a95a8'], ['#8fd08a', '#3d7a4a'], ['#f08a4a', '#9a4520'], ['#a9c8f0', '#47689a']];
    for (let i = 0; i < 9; i++) o += `<g transform="translate(${bx + 26 + i * 62} ${by + 330 + (i % 3) * 8})">${this.plush(A, ...toys[(i * 5 + 1) % 6], 6)}</g>`;
    for (let i = 0; i < 7; i++) o += `<g transform="translate(${bx + 26 + i * 78} ${by + 352})">${this.plush(A, ...toys[i % 6], 7)}</g>`;
    o += B(3, 54, 74, 2, '#fff4d9') + A.path(`M${bx + 48} ${by + 112}h40l-90 0h-0zM${bx + 64} ${by + 112}h32l-40 128h-32zM${bx + 112} ${by + 112}h12l-40 128h-12z`, '#ffffff', 'opacity=".32"');
    return A.svg(1920, 1080, o, 'shape-rendering="crispEdges"');
  },
  props(c, A) {
    const p = [], X = 920, Y = 176;
    // つめ(左右に動く)
    p.push({ key: 1, x: X + 120, y: Y + 96, w: 96, h: 200, vars: '--d:300px;', anim: 'drift 9s steps(38) infinite alternate', svg: A.svg(12, 25, A.pixels(['...kkkkkk...', '...kwwwwk...', '...kkkkkk...', '.....kk.....', '.....kk.....', '.....kk.....', '.....kk.....', '.....kk.....', '.....kk.....', '....yyyy....', '...yyyyyy...', '...yyyyyy...', '..kk.kk.kk..', '.kk..kk..kk.', '.k...kk...k.', '.k...kk...k.', '.kk......kk.', '..k......k..'], { k: '#33486b', w: '#fff4d9', y: '#ffc93c' })) });
    // 看板の電球
    for (let i = 0; i < 12; i++) p.push({ key: i < 6, x: 40 + i * 160, y: 152, w: 16, h: 16, vars: '--lo:.25;', anim: 'blink 1.2s linear infinite', delay: i % 2 * -.6, svg: A.svg(2, 2, A.rect(0, 0, 2, 2, '#ffc93c')) });
    // 跳ねるコイン
    const coin = A.svg(8, 8, A.pixels(['..kkkk..', '.kyyyyk.', 'kywyyyyk', 'kywyyyyk', 'kywyyyyk', 'kywyyyyk', '.kyyyyk.', '..kkkk..'], { k: '#a8662e', y: '#ffc93c', w: '#fff4d9' }));
    [[136, 376], [204, 360], [1720, 330], [712, 418]].forEach(([x, y], i) => p.push({ key: 1, x, y, w: 40, h: 40, vars: '--d:-24px;', anim: `bob ${.8 + i * .1}s steps(4) infinite alternate`, delay: -i * .3, svg: coin }));
    p.push({ key: 1, x: 398, y: 428, w: 16, h: 16, vars: '--d:48px;', anim: 'bob .9s steps(8) infinite alternate', svg: A.svg(2, 2, A.rect(0, 0, 2, 2, '#d3303a')) });
    return p;
  },
  bit(c, A, i) { return i % 3 === 0 ? A.svg(7, 7, A.pixels(['...y...', '...y...', '.yyyyy.', '..yyy..', '.yy.yy.', '.y...y.'], { y: c.accent })) : A.svg(4, 4, A.rect(0, 0, 4, 4, ['', c.sub, '#2fa4b5'][i % 3]) + A.rect(0, 0, 2, 2, '#ffffff66')); },
  tile: (c, A) => ({ w: 96, h: 96, svg: A.rect(0, 0, 96, 96, '#22375a') + A.rect(0, 0, 48, 48, '#1d3050') + A.rect(48, 48, 48, 48, '#1d3050') + A.rect(20, 12, 8, 24, '#38537f') + A.rect(12, 20, 24, 8, '#38537f') + A.rect(64, 64, 16, 16, '#38537f') }),
  frame(c, A, h) { let s = ''; const [x, y, w, g] = h, k = 12; for (let i = 0; i * 24 < w + 24; i++) s += A.rect(x - k + i * 24, y - k, 24, k, i % 2 ? '#fff4d9' : c.sub) + A.rect(x - k + i * 24, y + g, 24, k, i % 2 ? c.sub : '#fff4d9'); for (let i = 0; i * 24 < g; i++) s += A.rect(x - k, y + i * 24, k, Math.min(24, g - i * 24), i % 2 ? c.sub : '#fff4d9') + A.rect(x + w, y + i * 24, k, Math.min(24, g - i * 24), i % 2 ? '#fff4d9' : c.sub); return s; },
  stinger(c, A) {
    // 四角いタイルが斜めの順に埋まり、同じ順に消える
    const f = [c.accent, c.sub, '#2fa4b5', '#fff4d9', '#182742']; let s = '';
    for (let y = 0; y < 9; y++) for (let x = 0; x < 16; x++) s += `<div style="left:${x * 120}px;top:${y * 120}px;width:120px;height:120px;background:${(x + y) % 2 ? '#182742' : f[(x * 2 + y * 3) % 5]};animation-name:gesen-t;animation-timing-function:steps(1);animation-delay:${((x + y) % 24 * .022).toFixed(3)}s;animation-duration:1.1s"></div>`;
    return s + `<div style="left:720px;top:300px;width:480px;height:480px;animation-name:gesen-m;animation-timing-function:steps(6)">${A.svg(12, 12, this.plush(A, c.accent, '#a8662e'), 'shape-rendering="crispEdges"')}</div>`;
  },
  css: `
.t-gesen .panel, .t-gesen .nameplate, .t-gesen .alert .card { --s: 8px; clip-path: polygon(0 calc(var(--s)*2), var(--s) calc(var(--s)*2), var(--s) var(--s), calc(var(--s)*2) var(--s), calc(var(--s)*2) 0, calc(100% - var(--s)*2) 0, calc(100% - var(--s)*2) var(--s), calc(100% - var(--s)) var(--s), calc(100% - var(--s)) calc(var(--s)*2), 100% calc(var(--s)*2), 100% calc(100% - var(--s)*2), calc(100% - var(--s)) calc(100% - var(--s)*2), calc(100% - var(--s)) calc(100% - var(--s)), calc(100% - var(--s)*2) calc(100% - var(--s)), calc(100% - var(--s)*2) 100%, calc(var(--s)*2) 100%, calc(var(--s)*2) calc(100% - var(--s)), var(--s) calc(100% - var(--s)), var(--s) calc(100% - var(--s)*2), 0 calc(100% - var(--s)*2)); border: 8px solid var(--line); }
.t-gesen .panel::after, .t-gesen .nameplate::after, .t-gesen .card::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(var(--line), var(--line)) 0 0 / 8px 8px no-repeat, linear-gradient(var(--line), var(--line)) 100% 0 / 8px 8px no-repeat, linear-gradient(var(--line), var(--line)) 0 100% / 8px 8px no-repeat, linear-gradient(var(--line), var(--line)) 100% 100% / 8px 8px no-repeat; }
.t-gesen .framed .goal { padding: 6px 16px; } .t-gesen .full .goal { padding: 2px 14px; } .t-gesen .full .gauge { height: 10px; }
.t-gesen .head { padding: 10px 18px 8px; } .t-gesen .digits { align-items: flex-end; } .t-gesen .digits i { width: auto; } .t-gesen .digits svg { height: 190px; display: block; } .t-gesen .digits.long svg { height: 92px !important; } .t-gesen .digits .colon { width: auto; }
.t-gesen .gauge { border-radius: 0; background: repeating-linear-gradient(90deg, var(--track) 0 20px, var(--panel) 20px 24px); } .t-gesen .gauge i { background: var(--accent); }
.t-gesen .nameplate b { color: var(--accent); } .t-gesen .tick-mark { transform: none; box-shadow: 8px 8px 0 #182742; } .t-gesen .ticker { border-top: 8px solid var(--line); } .t-gesen .full .ticker { border: 0; }
.t-gesen .ico { border-radius: 0; } .t-gesen .topic p { padding: 16px 20px 20px; } .t-gesen .framed .topic p { padding: 0 20px; }
.t-gesen .title { left: 70px; top: 186px; width: 800px; background: #182742; border: 8px solid var(--line); box-shadow: 12px 12px 0 #101a2c; padding: 28px 40px 26px; } .t-gesen .title h1 { font-size: 78px; max-height: 124px; margin: 8px 0; color: var(--accent); } .t-gesen .kicker b { font-size: 32px; } .t-gesen .kicker small { font-size: 24px; } .t-gesen .note { font-size: 32px; }
.t-gesen .clock { left: 70px; top: 508px; width: 800px; background: #22375a; border: 8px solid var(--line); box-shadow: 12px 12px 0 #101a2c; padding: 14px 40px 6px; display: flex; align-items: center; justify-content: space-between; } .t-gesen .clock-label { display: grid; } .t-gesen .clock-label small { margin: 0; } .t-gesen .digits svg { height: 140px; }  .t-gesen .soon .digits { font-size: 80px; }
.t-gesen .sched { left: 70px; top: 716px; width: 820px; } .t-gesen .sched li { font-size: 26px; } .t-gesen .sched ol { padding: 8px 24px 14px; counter-reset: n; } .t-gesen .social { left: 940px; bottom: 24px; background: #182742; border: 6px solid var(--line); padding: 8px 24px; }
.t-gesen .next { left: 70px; top: 700px; width: 820px; }
@keyframes gesen-t { 0% { opacity: 0; } 8%, 78% { opacity: 1; } 79%, 100% { opacity: 0; } }
@keyframes gesen-m { 0%, 34% { opacity: 0; transform: translateY(-500px); } 46%, 56% { opacity: 1; transform: none; } 66%, 100% { opacity: 0; transform: translateY(500px); } }
`
};
