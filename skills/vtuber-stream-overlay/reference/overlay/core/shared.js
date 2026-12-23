/* 画面(ブラウザ)と点検の道具(Node)の両方が読む共通の部分:配置・色・コメント欄の CSS */
(function (root) {
  const W = 1920, H = 1080;

  // 配置(px)。画面の CSS はここから作るので、位置を変えるときはここだけ直す
  const LAYOUT = {
    talk: {
      topic: [40, 88, 424, 214], goals: [40, 326, 424, 0], social: [40, 0, 424, 0],
      name: [40, 836, 560, 132], chat: [1448, 88, 432, 880], ticker: [0, 1008, 1920, 72],
      avatar: [560, 200, 800, 880], face: [790, 280, 340, 360]
    },
    frame: {
      game: [24, 24, 1440, 810], chat: [1488, 24, 408, 500], avatar: [1488, 548, 408, 448],
      name: [24, 858, 420, 138], topic: [468, 858, 560, 138], goals: [1052, 858, 412, 138], ticker: [0, 1016, 1920, 64]
    },
    full: { game: [0, 0, 1920, 1080], name: [24, 24, 400, 92], goals: [24, 132, 400, 78], ticker: [24, 1012, 760, 48] },
    alert: [600, 36, 720, 176]
  };
  // コメント欄の枠の内側(見出し 60px と余白を除いた所)。OBS で YouTube のチャットを置く場所
  const chatInner = r => [r[0] + 20, r[1] + 68, r[2] - 40, r[3] - 90];

  function hex(c) {
    c = String(c).trim();
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(c);
    if (m) { let h = m[1]; if (h.length === 3) h = h.replace(/./g, '$&$&'); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1); }
    throw new Error('色は #rrggbb で書く / use #rrggbb: ' + c);
  }
  const over = (fg, bg) => { const f = hex(fg), b = hex(bg); return '#' + [0, 1, 2].map(i => Math.round(f[i] * f[3] + b[i] * (1 - f[3])).toString(16).padStart(2, '0')).join(''); };
  const lum = c => { const [r, g, b] = hex(c).slice(0, 3).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + [0, 1, 2].map(i => Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0')).join(''); };
  const inkOn = (bg, dark, light) => contrast(bg, dark) >= contrast(bg, light) ? dark : light;

  // 型の色に、設定の accent・sub を重ねる。目印の色の上の文字は、読めるほうを自動で選ぶ
  function colors(theme, cfg) {
    const c = Object.assign({}, theme.colors), u = (cfg && cfg.colors) || {};
    if (u.accent) { hex(u.accent); c.accent = u.accent; c.accentInk = inkOn(u.accent, '#161616', '#ffffff'); }
    if (u.sub) { hex(u.sub); c.sub = u.sub; c.subInk = inkOn(u.sub, '#161616', '#ffffff'); }
    // 札の上で名前などに使う色。目印の色が薄すぎる(3 未満)ときは文字の色に寄せる
    c.mark = c.mark && !u.accent ? c.mark : c.accent;
    for (let i = 0; i < 12 && contrast(c.mark, c.panel) < 4.5; i++) c.mark = mix(c.mark, c.ink, .15);
    // 目印の色を変えたとき、ゲージの溝と見分けがつかなければ溝の色を動かす
    for (let t = .1; t < 1 && contrast(c.accent, c.track) < 2; t += .1) c.track = mix(c.panel, c.ink, t);
    return c;
  }
  // 点検する文字と地の組。bar=下の帯、scene=背景の絵に直に置く文字
  function pairs(c) {
    return [
      ['札の本文 / text on panel', c.ink, c.panel, 4.5], ['札の小さい字 / small text', c.inkSub, c.panel, 4.5],
      ['札の名前・数字 / highlighted text', c.mark, c.panel, 4.5], ['見出しの帯 / heading', c.headInk, c.head, 4.5],
      ['目印の色の上 / on accent', c.accentInk, c.accent, 4.5], ['2 番目の色の上 / on second colour', c.subInk, c.sub, 4.5],
      ['下の帯 / ticker', c.barInk, c.bar, 4.5], ['絵の上の大きい字 / big text on art', c.sceneInk, c.sceneBase, 3]
    ];
  }

  // YouTube のポップアウトのチャットに当てる CSS(OBS のブラウザソースの「カスタム CSS」に貼る)
  function chatCss(theme, cfg) {
    const c = colors(theme, cfg), o = Object.assign({ size: 24, avatars: true }, cfg && cfg.chat), s = +o.size || 24, k = theme.chat || {};
    const T = 'yt-live-chat-text-message-renderer', P = 'yt-live-chat-paid-message-renderer', M = 'yt-live-chat-membership-item-renderer', S = 'yt-live-chat-paid-sticker-renderer';
    return `/* ${theme.label.en} — YouTube live chat for OBS */
html, body { background: transparent !important; margin: 0; overflow: hidden; }
yt-live-chat-app, yt-live-chat-renderer, #contents, #chat, #item-list, yt-live-chat-item-list-renderer, #item-scroller { background: transparent !important; }
#item-scroller, .yt { overflow: hidden !important; -webkit-mask-image: linear-gradient(transparent, #000 36px); mask-image: linear-gradient(transparent, #000 36px); }
#panel-pages, #ticker, #separator, #show-more, yt-live-chat-header-renderer, yt-live-chat-ticker-renderer,
yt-live-chat-viewer-engagement-message-renderer, yt-live-chat-banner-manager, yt-live-chat-docked-message,
${T} #menu, ${P} #menu, ${M} #menu, ${S} #menu, ${T} #timestamp, ${P} #timestamp, ${M} #timestamp,
${T} #before-content-buttons, ${T} #message-prefix-icon-container, #inline-action-button-container, #reaction-control-panel-overlay { display: none !important; }
${T}, ${P}, ${M}, ${S} { font-family: ${theme.fonts.body}; padding: 0 !important; margin: 0 0 10px !important; background: transparent !important; animation: ovl-in .32s ease-out both; }
${T} { display: flex !important; align-items: flex-start !important; }
${T} #author-photo { display: ${o.avatars ? 'block' : 'none'} !important; flex: none !important; width: ${Math.round(s * 1.6)}px !important; height: ${Math.round(s * 1.6)}px !important; margin: 2px 10px 0 0 !important; border-radius: ${k.photo || '50%'} !important; overflow: hidden !important; }
#author-photo img { width: 100% !important; height: 100% !important; }
${T} #content { flex: 1 1 auto; min-width: 0; box-sizing: border-box; font-size: 0 !important; line-height: 0 !important; padding: 8px 14px 10px; background: ${c.bubble}; border-radius: ${k.radius || '12px'}; ${k.bubble || ''} }
${T} yt-live-chat-author-chip { display: block !important; margin: 0 !important; line-height: 1.25; }
${T} #author-name { display: inline !important; color: ${c.bubbleName} !important; font-size: ${Math.round(s * .72)}px !important; font-weight: 700 !important; background: none !important; padding: 0 !important; }
${T}[author-type="moderator"] #author-name, ${T}[author-type="member"] #author-name { text-decoration: underline; text-underline-offset: 3px; }
${T}[author-type="owner"] #content { background: ${c.accent}; }
${T}[author-type="owner"] #content #author-name, ${T}[author-type="owner"] #message { color: ${c.accentInk} !important; }
${T} #message { display: block; color: ${c.bubbleInk} !important; font-size: ${s}px !important; line-height: 1.4 !important; font-weight: 500; overflow-wrap: anywhere; word-break: auto-phrase; }
#message img.emoji { width: ${Math.round(s * 1.25)}px !important; height: ${Math.round(s * 1.25)}px !important; vertical-align: -.25em; margin: 0 2px !important; }
${P} #card, ${M} #card, ${S} #card { background: ${c.bubble} !important; box-shadow: none !important; border-radius: ${k.radius || '12px'} !important; overflow: hidden; ${k.bubble || ''} }
${P} #header, ${M} #header { background: ${c.accent} !important; padding: 10px 14px !important; min-height: 0 !important; }
${P} #header *, ${M} #header * { color: ${c.accentInk} !important; }
${P} #author-name, ${M} #author-name { font-size: ${Math.round(s * .76)}px !important; font-weight: 700 !important; }
${P} #purchase-amount { font-size: ${Math.round(s * 1.15)}px !important; font-weight: 800 !important; }
${T} #message-container { display: block; } ${P} #header, ${P} #content, ${M} #header, ${M} #content { border-radius: 0 !important; }
${P} #gradient-container { display: none !important; }
${P} #content, ${M} #content { background: ${c.bubble} !important; padding: 10px 14px !important; }
${P} #message, ${M} #message { color: ${c.bubbleInk} !important; font-size: ${s}px !important; line-height: 1.4 !important; }
${M} #header-primary-text, ${M} #header-subtext { font-size: ${Math.round(s * .84)}px !important; }
${S} #card { background: ${c.accent} !important; }
${S} #author-info * { color: ${c.accentInk} !important; }
@keyframes ovl-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
`;
  }
  const api = { W, H, LAYOUT, chatInner, hex, over, lum, contrast, mix, inkOn, colors, pairs, chatCss };
  root.OverlayShared = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
