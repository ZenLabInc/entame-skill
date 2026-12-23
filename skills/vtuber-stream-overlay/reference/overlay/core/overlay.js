/* 配信画面の本体。画面を組み立て、時計・知らせ・ゲージ・通知・切り替えを動かす。外から何も読み込まない */
window.StreamOverlay = (function () {
  const S = OverlayShared, L = S.LAYOUT, TYPES = ['follow', 'super', 'member', 'raid'];
  let screen = '', cfg = {}, theme, col, stage, timers = [], queue = [], showing = false, breakFrom = Date.now(), stopStinger = null;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const br = s => esc(s).replace(/\n/g, '<br>');
  const at = r => `left:${r[0]}px;top:${r[1]}px;width:${r[2]}px;${r[3] ? `height:${r[3]}px;` : ''}`;
  const every = (ms, f) => { f(); timers.push(setInterval(f, ms)); };
  // [日本語, 英語]。lang:'en' なら英語だけ
  const T = {
    start: ['まもなく はじまります', 'Starting soon'], left: ['開始まで', 'Starts in'], now: ['まもなく', 'Any moment'], sched: ['配信の予定', 'Schedule'],
    brk: ['ただいま休憩中', 'Be right back'], back: ['再開まで', 'Back in'], end: ['おつかれさまでした', 'Thanks for watching'], next: ['次の配信', 'Next stream'],
    chat: ['コメント', 'Live chat'], topic: ['今日の話題', 'Today’s topic'], goal: ['目標', 'Goal'],
    follow: ['フォローありがとう', 'New follower'], super: ['スーパーチャット', 'Super Chat'], member: ['メンバー加入', 'New member'], raid: ['レイドありがとう', 'Incoming raid']
  };
  const t = k => cfg.lang === 'en' ? T[k][1] : T[k][0];
  const both = k => cfg.lang === 'en' ? `<b>${T[k][1]}</b>` : `<b>${T[k][0]}</b><small>${T[k][1]}</small>`;

  const ICON = {
    follow: '<path d="M32 54C10 38 6 28 6 20a13 13 0 0 1 26-4 13 13 0 0 1 26 4c0 8-4 18-26 34z"/>',
    super: '<path d="M32 4l8 17 19 2-14 13 4 19-17-10-17 10 4-19L5 23l19-2z"/>',
    member: '<path d="M8 50h48v7H8zM6 18l14 12L32 8l12 22 14-12-5 27H11z"/>',
    raid: '<path d="M10 26v14h9l19 14V12L19 26zM44 22a14 14 0 0 1 0 22zM47 10a28 28 0 0 1 0 46l-3-5a22 22 0 0 0 0-36z"/>'
  };
  const icon = k => `<svg viewBox="0 0 64 64" fill="currentColor">${ICON[k]}</svg>`;

  /* ---- 部品 ---- */
  const props = () => {
    if (cfg.motion === 'none') return (theme.props(col, Art) || []).map(p => prop(p, true)).join('');
    const all = theme.props(col, Art) || [];
    return all.filter((p, i) => cfg.motion !== 'calm' || p.key || i % 2 === 0).map(p => prop(p)).join('');
  };
  const prop = (p, still) => `<i class="prop" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;${p.origin ? `transform-origin:${p.origin};` : ''}${p.vars || ''}${still ? (p.still === false ? 'display:none' : '') : `animation:${p.anim};animation-delay:${p.delay || 0}s`}">${p.svg}</i>`;
  const scene = () => `<div class="scene">${theme.scene(col, Art)}</div><div class="props">${props()}</div>`;
  const head = k => `<h2 class="head">${both(k)}</h2>`;
  const social = () => (cfg.social || []).slice(0, 4).map(s => `<li><span>${esc(s.site)}</span><b>${esc(s.id)}</b></li>`).join('');
  const sched = () => (cfg.schedule || []).slice(0, 5).map(s => `<li><span class="day">${esc(s.day)}</span><span class="time">${esc(s.time)}</span><span class="what fit1">${esc(s.title)}</span></li>`).join('');
  const goals = (n = 2) => (cfg.goals || []).slice(0, n).map((g, i) => `<div class="goal" data-i="${i}"><p><span class="fit1">${esc(g.label)}</span><b></b></p><div class="gauge"><i></i></div></div>`).join('');
  const nameplate = r => `<div class="nameplate" style="${at(r)}"><b class="fit1">${esc(cfg.name)}</b>${cfg.nameSub ? `<span class="fit1">${esc(cfg.nameSub)}</span>` : ''}</div>`;
  const chatbox = r => `<section class="panel chatbox" style="${at(r)}">${head('chat')}</section>`;
  const ticker = r => (cfg.ticker || []).length ? `<div class="ticker" style="${at(r)}"><span class="tick-mark"></span><p class="tick fit1"></p></div>` : '';
  const clock = k => `<div class="clock"><span class="clock-label">${both(k)}</span><b class="digits"></b></div>`;

  const SCREENS = {
    start: () => (cfg.scene === false ? '' : scene()) + `<div class="ui"><div class="title"><p class="kicker">${both('start')}</p><h1 class="fit">${br(cfg.title)}</h1><p class="who fit1"><b>${esc(cfg.name)}</b> <span>${esc(cfg.nameSub)}</span></p></div>
      ${clock('left')}<section class="panel sched">${head('sched')}<ol>${sched()}</ol></section><ul class="social">${social()}</ul></div>`,
    break: () => (cfg.scene === false ? '' : scene()) + `<div class="ui"><div class="title"><p class="kicker"><b>${esc(cfg.name)}</b></p><h1 class="fit">${t('brk')}</h1><p class="who note">${br((cfg.break || {}).note)}</p></div>
      ${+(cfg.break || {}).minutes ? clock('back') : ''}<ul class="social">${social()}</ul></div>`,
    end: () => (cfg.scene === false ? '' : scene()) + `<div class="ui"><div class="title"><p class="kicker"><b>${esc(cfg.name)}</b></p><h1 class="fit">${t('end')}</h1><p class="who note">${br((cfg.end || {}).note)}</p></div>
      ${(cfg.end || {}).next ? `<div class="panel next">${head('next')}<p class="fit1">${esc(cfg.end.next)}</p></div>` : ''}<ul class="social">${social()}</ul></div>`,
    backdrop: () => scene(),
    talk() {
      const l = L.talk;
      return `<div class="ui"><div class="lcol" style="left:${l.topic[0]}px;top:${l.topic[1]}px;width:${l.topic[2]}px">
        <section class="panel topic">${head('topic')}<p>${br(cfg.topic)}</p></section>
        ${(cfg.goals || []).length ? `<section class="panel goals">${head('goal')}${goals()}</section>` : ''}</div>
        ${nameplate(l.name)}${chatbox(l.chat)}${ticker(l.ticker)}</div>`;
    },
    game() {
      if ((cfg.game || {}).layout === 'full') { const l = L.full; return `<div class="ui full">${nameplate(l.name)}${(cfg.goals || []).length ? `<section class="panel goals" style="${at(l.goals)}">${goals(1)}</section>` : ''}${ticker(l.ticker)}</div>`; }
      const l = L.frame, h = l.game, a = l.avatar, ti = theme.tile(col, Art), f = theme.focus || [560, 0, 980];
      const hole = `M0 0H1920V1080H0ZM${h[0]} ${h[1]}V${h[1] + h[3]}H${h[0] + h[2]}V${h[1]}Z`;
      return `<svg class="frame" viewBox="0 0 1920 1080"><defs><pattern id="tile" width="${ti.w}" height="${ti.h}" patternUnits="userSpaceOnUse">${ti.svg}</pattern></defs><path fill-rule="evenodd" d="${hole}" fill="url(#tile)"/>
        ${theme.frame ? theme.frame(col, Art, h) : `<rect x="${h[0] - 4}" y="${h[1] - 4}" width="${h[2] + 8}" height="${h[3] + 8}" fill="none" stroke="${col.line}" stroke-width="8"/>`}</svg>
        <div class="ui framed"><div class="booth" style="${at(a)}"><div style="width:1920px;height:1080px;transform-origin:0 0;transform:scale(${a[2] / f[2]}) translate(${-f[0]}px,${-f[1]}px)">${theme.scene(col, Art)}</div></div>
        ${nameplate(l.name)}<section class="panel topic" style="${at(l.topic)}"><p class="fit">${br(cfg.topic)}</p></section>
        ${(cfg.goals || []).length ? `<section class="panel goals" style="${at(l.goals)}">${goals()}</section>` : ''}${chatbox(l.chat)}${ticker(l.ticker)}</div>`;
    },
    alerts: () => '<div class="alerts"></div>',
    stinger: () => '<div class="stinger"></div>',
    // 自分の設定でコメント欄がどう見えるか(YouTube のページと同じ要素の名前で作った見本)
    'chat-preview': () => `<div class="yt">${[['', 'あおば', 'こんばんは!背景の絵、すてきですね'], ['member', 'Kite', 'hi from Lisbon! first time here'], ['', 'まめしば', '最近うれしかったのは、\n新しい眼鏡が似合ったこと'],
      ['paid', 'すばる', 'いつもありがとう!歌の練習も楽しみにしてます', '¥1,000'], ['owner', cfg.name, 'ゆっくりしていってね'], ['', 'トマト', 'うちの猫がやっと膝に乗りました'], ['new', 'Nori', '', 'メンバーになりました']].map(m => ytRow(...m)).join('')}</div>`
  };
  const ytRow = (k, n, msg, extra) => {
    const face = `<yt-img-shadow id="author-photo"><img alt="" src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="hsl(${[...n].reduce((a, c) => a + c.codePointAt(0) * 7, 0) % 360} 38% 62%)"/><circle cx="20" cy="17" r="8" fill="#fff"/><path d="M4 42a16 14 0 0 1 32 0z" fill="#fff"/></svg>`)}"></yt-img-shadow>`;
    const chip = `<yt-live-chat-author-chip><span id="author-name">${esc(n)}</span></yt-live-chat-author-chip>`;
    if (k === 'paid') return `<yt-live-chat-paid-message-renderer><div id="card"><div id="header"><div id="author-name-chip">${chip}</div><div id="purchase-amount">${esc(extra)}</div></div><div id="content"><div id="message">${br(msg)}</div></div></div></yt-live-chat-paid-message-renderer>`;
    if (k === 'new') return `<yt-live-chat-membership-item-renderer><div id="card"><div id="header">${chip}<div id="header-subtext">${esc(extra)}</div></div></div></yt-live-chat-membership-item-renderer>`;
    return `<yt-live-chat-text-message-renderer author-type="${k}">${face}<div id="content">${chip}<span id="message">${br(msg)}</span></div></yt-live-chat-text-message-renderer>`;
  };

  /* ---- 動かす ---- */
  // はみ出す文字を小さくする。one = 1 行のまま幅に収める。そうでなければ CSS の max-height に行の高さの合計を収める
  function fit(el, one) {
    el.style.fontSize = el.style.whiteSpace = ''; const cs = getComputedStyle(el), max = parseFloat(cs.fontSize), size = v => { el.style.fontSize = v + 'px'; };
    if (one || (el.tagName === 'H1' && !el.querySelector('br'))) {       // 題は、7 割までの縮小で収まるなら折り返さない(1 文字だけ次の行に落ちるのを防ぐ)
      el.style.whiteSpace = 'nowrap'; const k = Math.min(1, (el.clientWidth - 1) / el.scrollWidth);
      if (one || k >= .7) { if (k < 1) size(Math.max(max * .4, Math.floor(max * k * 10) / 10)); return; } el.style.whiteSpace = '';
    }
    const cap = parseFloat(cs.maxHeight) || Infinity, ratio = parseFloat(cs.lineHeight) / max, r = document.createRange(); r.selectNodeContents(el);
    const tall = v => { const tops = new Set([...r.getClientRects()].filter(q => q.width > 1).map(q => Math.round(q.bottom / (v * ratio * (innerWidth / 1920)) * 2))); return tops.size * v * ratio; };
    for (let v = max; v > max * .4 && (tall(v) > cap + 1 || el.scrollWidth > el.clientWidth + 1); ) size(v = v - Math.max(1, max * .03));
  }
  function fitAll() {
    stage.querySelectorAll('.fit,.fit1').forEach(e => fit(e, e.classList.contains('fit1')));
    const so = stage.querySelector('.social'); if (so) { so.style.fontSize = ''; for (let v = parseFloat(getComputedStyle(so).fontSize); v > 14 && so.offsetLeft + so.offsetWidth > 1890; v--) so.style.fontSize = v - 1 + 'px'; }
  }
  function target() {
    if (screen === 'break') return breakFrom + (+cfg.break.minutes || 0) * 60000;
    const s = cfg.start || {};
    if (!s.at) return breakFrom + (+s.minutes || 10) * 60000;
    const m = /^(\d{1,2}):(\d{2})$/.exec(s.at);
    if (!m) return new Date(s.at).getTime();
    const d = new Date(); d.setHours(+m[1], +m[2], 0, 0);
    if (d - Date.now() < -6 * 3600e3) d.setDate(d.getDate() + 1);   // 6 時間より前なら明日の時刻とみなす
    return d.getTime();
  }
  function startClock() {
    const el = stage.querySelector('.digits'); if (!el) return;
    const end = target(); let last = '';
    if (!isFinite(end)) { el.textContent = '--:--'; console.error('start.at の書き方が違います / bad start.at: ' + cfg.start.at); return; }
    every(250, () => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)), h = Math.floor(s / 3600), p = v => String(v).padStart(2, '0');
      const v = s === 0 ? '' : (h ? h + ':' : '') + p(Math.floor(s % 3600 / 60)) + ':' + p(s % 60);
      if (v === last && last) return; last = v;
      el.parentNode.classList.toggle('soon', !v); el.classList.toggle('long', v.length > 5);
      el.innerHTML = v ? [...v].map(c => `<i${c === ':' ? ' class="colon"' : ''}>${theme.digit ? theme.digit(c, col, Art) : c}</i>`).join('') : t('now');
    });
  }
  function startTicker() {
    const el = stage.querySelector('.tick'); if (!el) return;
    let i = 0; const list = cfg.ticker;
    every(8000, () => { el.style.fontSize = ''; el.textContent = list[i++ % list.length]; fit(el, true); if (cfg.motion !== 'none') el.animate([{ opacity: 0, transform: 'translateY(60%)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'ease-out' }); });
  }
  function setGoal(i, now, max) {
    const g = (cfg.goals || [])[i]; if (!g) return;
    g.now = +now; if (max) g.max = +max;
    const el = stage.querySelector(`.goal[data-i="${i}"]`); if (!el) return;
    el.querySelector('b').innerHTML = `${(+g.now).toLocaleString()}<small> / ${(+g.max).toLocaleString()}${esc(g.unit)}</small>`;
    el.querySelector('.gauge i').style.transform = `scaleX(${Math.max(0, Math.min(1, g.now / g.max || 0))})`;
    fit(el.querySelector('.fit1'), true); el.classList.toggle('done', g.now >= g.max);
  }

  function alert(a) {
    if (screen !== 'alerts') return false;
    a = Object.assign({ type: 'follow', name: '', amount: '', message: '' }, a); if (!TYPES.includes(a.type)) a.type = 'follow';
    if (queue.length < 30) queue.push(a);     // 一度に来すぎたら 30 件で止める
    if (!showing) nextAlert();
    return true;
  }
  function nextAlert() {
    const a = queue.shift(), box = stage.querySelector('.alerts'); if (!a || !box) { showing = false; return; }
    showing = true;
    const hold = Math.max(2, +(cfg.alerts || {}).seconds || 6) * 1000, el = document.createElement('div'), r = L.alert, R = Art.rng(Date.now() & 65535);
    el.className = 'alert a-' + a.type; el.style.cssText = at(r) + `--hold:${hold}ms`;
    const bits = cfg.motion === 'none' ? '' : Array.from({ length: a.type === 'follow' ? 10 : 18 }, (_, i, n = a.type === 'follow' ? 10 : 18) => {
      const an = i / n * 6.283 + R() * .3, d = 90 + R() * 150, b = theme.bit(col, Art, i);
      return `<i class="bit" style="left:${r[2] / 2 + Math.cos(an) * r[2] * .42 - 20}px;top:${r[3] / 2 + Math.sin(an) * r[3] * .36 - 20}px;--dx:${(Math.cos(an) * d * 1.4).toFixed(0)}px;--dy:${(Math.sin(an) * d * .7 + 50).toFixed(0)}px;--r:${(R() * 300 - 150).toFixed(0)}deg;animation-delay:${(.3 + R() * .15).toFixed(2)}s">${b}</i>`;
    }).join('');
    el.innerHTML = `${bits}<div class="card"><span class="ico">${icon(a.type)}</span><div class="txt"><p class="kind">${t(a.type)}${a.amount ? `<em>${esc(a.amount)}</em>` : ''}</p><p class="nm fit1">${esc(a.name)}</p>${a.message ? `<p class="msg">${esc(a.message)}</p>` : ''}</div></div>`;
    box.appendChild(el); fit(el.querySelector('.nm'), true);
    timers.push(setTimeout(() => { el.remove(); nextAlert(); }, hold + 450));
  }

  const STING = 1600, CUT = 800;
  function stinger(hold) {
    const box = stage.querySelector('.stinger'); if (!box) return false;
    clearTimeout(stopStinger); box.innerHTML = theme.stinger(col, Art); box.offsetWidth;
    if (!hold) stopStinger = setTimeout(() => { box.innerHTML = ''; }, STING + 60);
    return true;
  }
  // 書き出し用:動きを止めて ms の時点の絵にする
  function stingerSeek(ms) { if (!stage.querySelector('.stinger').firstChild) stinger(true); document.getAnimations().forEach(a => { a.pause(); a.currentTime = ms; }); }

  function resize() {
    if (screen === 'chat-preview') return;
    stage.style.transform = `scale(${innerWidth / 1920})`;
  }
  function render() {
    timers.forEach(x => { clearInterval(x); clearTimeout(x); }); timers = []; queue = []; showing = false;
    col = S.colors(theme, cfg);
    let st = document.getElementById('theme-css'); if (!st) { st = document.createElement('style'); st.id = 'theme-css'; document.head.appendChild(st); }
    st.textContent = `:root{${Object.entries(col).map(([k, v]) => `--${k}:${v}`).join(';')};--display:${theme.fonts.display};--body:${theme.fonts.body}}\n${theme.css}` + (screen === 'chat-preview' ? S.chatCss(theme, cfg) : '');
    document.body.innerHTML = `<div class="stage t-${cfg.theme} s-${screen} lang-${cfg.lang || 'ja'}${cfg.motion === 'none' ? ' still' : ''}">${SCREENS[screen]()}</div>`;
    stage = document.body.firstChild; resize(); fitAll(); startClock(); startTicker(); (cfg.goals || []).forEach((g, i) => setGoal(i, g.now));
    document.documentElement.dataset.ready = '1';
  }
  async function setConfig(next) {
    cfg = Object.assign(cfg, next); cfg.theme = String(cfg.theme || 'yoi').replace(/[^a-z0-9-]/gi, '');
    if (!OVERLAY_THEMES[cfg.theme]) await OverlayLoad(`themes/${cfg.theme}.js`);
    theme = OVERLAY_THEMES[cfg.theme]; render();
  }
  async function mount(name, config) {
    if (!SCREENS[name]) throw new Error('screen "' + name + '"');
    screen = name; cfg = config || {}; await setConfig({});
    addEventListener('resize', resize);
    if (document.fonts) document.fonts.ready.then(fitAll);
    // 通知の入り口は 4 つ。どれも同じ形 { type, name, amount, message } を渡す
    addEventListener('overlay-alert', e => alert(e.detail));                       // obs-websocket の vendor 要求 emit_event
    addEventListener('overlay-goal', e => setGoal(e.detail.index || 0, e.detail.now, e.detail.max));
    addEventListener('message', e => {                                             // 親ページから(見本・自作の操作盤)
      const d = e.data || {}; if (d.type === 'overlay:alert') alert(d.alert); else if (d.type === 'overlay:stinger') stinger();
      else if (d.type === 'overlay:goal') setGoal(d.index || 0, d.now, d.max); else if (d.type === 'overlay:config') setConfig(d.config);
    });
    addEventListener('keydown', e => {                                             // OBS の「対話」で 1〜4・S を押して試す
      const i = '1234'.indexOf(e.key); if (i >= 0) alert(SAMPLES[i]); else if (e.key.toLowerCase() === 's') stinger();
    });
    if (window.parent !== window) parent.postMessage({ type: 'overlay:ready', screen }, '*');
  }
  const SAMPLES = [{ type: 'follow', name: 'あおば' }, { type: 'super', name: 'すばる', amount: '¥1,000', message: '歌の練習も楽しみにしてます!' }, { type: 'member', name: 'Nori', message: 'これからよろしくお願いします' }, { type: 'raid', name: 'Kite', amount: '42' }];
  return { mount, setConfig, alert, setGoal, stinger, stingerSeek, SAMPLES, STING, CUT, get theme() { return theme; }, get config() { return cfg; } };
})();
