/* 見本のページ。OBS に重ねるのと同じ順で、各画面を iframe で重ねる(下から:背景 → ゲーム → 枠 → 人物 → コメント → 通知 → 切り替え) */
(async function () {
  const $ = s => document.querySelector(s), S = OverlayShared, view = $('#view'), cfg = window.OVERLAY_CONFIG, q = new URLSearchParams(location.search);
  const load = src => new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ng; document.head.appendChild(s); });
  const names = PREVIEW_THEMES.includes(cfg.theme) ? PREVIEW_THEMES : [...PREVIEW_THEMES, cfg.theme];
  for (const t of names) await load(`themes/${t}.js`);
  const state = { theme: names.includes(q.get('theme')) ? q.get('theme') : cfg.theme, screen: q.get('screen') || 'talk', check: false, busy: false };
  const SCREENS = [['start', '待機', 'Start'], ['talk', '雑談', 'Talk'], ['game', 'ゲーム(枠)', 'Game'], ['full', 'ゲーム(全画面)', 'Full game'], ['break', '休憩', 'Break'], ['end', '終了', 'End']];
  if (!SCREENS.some(s => s[0] === state.screen)) state.screen = 'talk';

  // 部品を重ねる。大きさは 1920x1080 のまま、見える幅に合わせて縮める
  const layers = {}, add = (id, src, r) => { const f = document.createElement('iframe'); f.src = src; f.title = id; f.dataset.r = r; f.loading = 'eager'; layers[id] = f; view.appendChild(f); };
  const full = [0, 0, 1920, 1080], th = '?theme=' + state.theme, box = id => { const d = document.createElement('div'); d.className = id === 'ava' ? 'ava' : 'gameshot'; layers[id] = d; view.appendChild(d); };
  add('backdrop', 'backdrop.html' + th, full); box('shot'); add('talk', 'talk.html' + th, full); add('game', 'game.html' + th, full); add('start', 'start.html' + th, full); add('break', 'break.html' + th, full); add('end', 'end.html' + th, full);
  box('ava'); add('chat', 'chat-preview.html' + th, full); add('alerts', 'alerts.html' + th, full); add('stinger', 'stinger.html' + th, full);
  // ゲーム画面の代わりの自作の絵
  layers.shot.innerHTML = (() => { // 見下ろしの畑と池(どのゲームでもない自作の絵)
    const A = Art, r = A.rng(3), T = 96; let o = A.rect(0, 0, 1920, 1080, '#8dbb6b'); for (let i = 0; i < 160; i++) o += A.rect(r() * 1920, r() * 1080, 14, 8, r() < .5 ? '#7dab5d' : '#9dc97c', 'rx="4"');
    o += A.path('M0 560Q500 500 760 640T1300 660 1920 560V680Q1500 780 1240 770T700 760 0 680Z', '#e2cb96');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { const X = 220 + x * T, Y = 110 + y * T; o += A.rect(X, Y, T - 8, T - 8, '#8a5f40', 'rx="12"') + A.rect(X + 10, Y + 20, T - 28, 8, '#754d32', 'rx="4"') + A.rect(X + 10, Y + 54, T - 28, 8, '#754d32', 'rx="4"'); if (r() < .8) o += A.path(`M${X + 44} ${Y + 66}q-30-10-30-34 26 0 30 34zM${X + 44} ${Y + 66}q30-10 30-34-26 0-30 34z`, '#4f9446') + A.circle(X + 44, Y + 34, 15, y % 2 ? '#e8674c' : '#f4c04a'); }
    o += A.ellipse(1330, 320, 300, 170, '#6da0a8') + A.ellipse(1330, 308, 284, 156, '#7fc4d1') + A.path('M1150 280q30-12 60 0t60 0M1380 350q30-12 60 0t60 0', 'none', 'stroke="#d8f0f2" stroke-width="6" stroke-linecap="round"') + A.ellipse(1240, 370, 44, 22, '#5d9b58') + A.circle(1250, 360, 14, '#f5b6c4');
    o += A.rect(1460, 800, 260, 190, '#f0dfb8') + A.path('M1430 810L1590 690 1750 810Z', '#a8553c') + A.rect(1556, 880, 66, 110, '#7a4f33') + A.rect(1484, 850, 48, 48, '#9fd0d8') + A.rect(1648, 850, 48, 48, '#9fd0d8');
    [[90, 860], [300, 960], [520, 880], [1780, 180], [1840, 420], [1130, 960]].forEach(([x, y]) => o += A.ellipse(x, y + 60, 62, 18, '#6b9650') + A.rect(x - 9, y + 10, 18, 52, '#7a4f33') + A.circle(x, y - 10, 58, '#4f8f58') + A.circle(x - 16, y - 26, 34, '#66a86a'));
    return A.svg(1920, 1080, o + A.ellipse(860, 742, 42, 12, '#c4ab74') + A.rect(828, 654, 64, 84, '#3f6f9a', 'rx="24"') + A.circle(860, 630, 36, '#fde4d4') + A.ellipse(860, 608, 62, 15, '#e9c77b') + A.path('M826 606q4-38 34-38t34 38z', '#e9c77b') + A.circle(848, 636, 4, '#333') + A.circle(872, 636, 4, '#333')); })();

  const place = (el, r) => { const k = view.clientWidth / 1920; el.style.cssText = `left:${r[0] * k}px;top:${r[1] * k}px;width:${r[2]}px;height:${r[3]}px;transform:scale(${k})`; };
  function layout() {
    const s = state.screen, L = S.LAYOUT, game = s === 'game' || s === 'full';
    for (const id in layers) { const el = layers[id], show = id === s || (id === 'game' && s === 'full') || id === 'alerts' || id === 'stinger' || (id === 'backdrop' && s === 'talk' && !state.check) || (id === 'ava' && (s === 'talk' || game)) || (id === 'chat' && (s === 'talk' || s === 'game')) || (id === 'shot' && game && !state.check); el.hidden = !show; el.style.display = ''; if (!show) { el.style.display = 'none'; continue; }
      let r = full; if (id === 'chat') r = S.chatInner(s === 'talk' ? L.talk.chat : L.frame.chat); if (id === 'shot' && s === 'game') { const g = L.frame.game, k = view.clientWidth / 1920; el.style.cssText = `left:${g[0] * k}px;top:${g[1] * k}px;width:1920px;height:1080px;transform:scale(${k * g[2] / 1920})`; continue; }
      if (id === 'ava') { const a = L.frame.avatar; r = s === 'talk' ? L.talk.avatar : s === 'full' ? [1480, 596, 440, 484] : [a[0], a[1], a[2], a[3]]; }
      place(el, r); if (id === 'ava') el.style.overflow = 'hidden'; }
    view.classList.toggle('check', state.check);
    document.querySelectorAll('#themes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === state.theme)); document.querySelectorAll('#screens button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === s)); $('#check').setAttribute('aria-pressed', state.check);
  }
  const post = (id, m) => layers[id].contentWindow && layers[id].contentWindow.postMessage(m, '*');
  function sync() {
    cfg.theme = state.theme; const c = S.colors(OVERLAY_THEMES[state.theme], cfg); layers.ava.innerHTML = sampleAvatar(c.accent, c.sub); if (!cfg.colors.accent) $('#accent').value = c.accent;
    const msg = JSON.parse(JSON.stringify(cfg)); msg.game = { layout: state.screen === 'full' ? 'full' : 'frame' };
    for (const id in layers) if (layers[id].tagName === 'IFRAME') post(id, { type: 'overlay:config', config: msg }); layout();
  }
  addEventListener('message', e => { if (e.data && e.data.type === 'overlay:ready') { clearTimeout(sync.t); sync.t = setTimeout(sync, 60); } });
  // 型・画面の切り替えは、切り替えの演出で隠れた所で入れ替える(OBS のスティンガーと同じ)
  function go(next) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(state, next); sync(); return; } if (state.busy) { Object.assign(state, next); return; } state.busy = true; post('stinger', { type: 'overlay:stinger' }); setTimeout(() => { Object.assign(state, next); const keep = layers.stinger; cfg.theme = state.theme; delete layers.stinger; sync(); layers.stinger = keep; }, 800); setTimeout(() => { state.busy = false; sync(); }, 1720); }
  const btn = (row, label, f, id) => { const b = document.createElement('button'); b.innerHTML = label; b.onclick = f; if (id) b.dataset.id = id; $(row).appendChild(b); return b; };
  const two = (ja, en) => `${ja}<small>${en}</small>`;
  names.forEach(t => { const c = OVERLAY_THEMES[t].colors; btn('#themes', `<span class="sw">${[c.sceneBase, c.panel, c.accent, c.sub].map(x => `<i style="background:${x}"></i>`).join('')}</span><span>${OVERLAY_THEMES[t].label.ja}<small>${OVERLAY_THEMES[t].label.en}</small></span>`, () => go({ theme: t }), t); });
  SCREENS.forEach(([id, ja, en]) => btn('#screens', two(ja, en), () => go({ screen: id }), id));
  const A = [{ type: 'follow', name: 'あおば' }, { type: 'super', name: 'すばる', amount: '¥1,000', message: '歌の練習も楽しみにしてます!' }, { type: 'member', name: 'Nori', message: 'これからよろしくお願いします' }, { type: 'raid', name: 'Kite', amount: '42 人' }];
  [['フォロー', 'Follow'], ['スパチャ', 'Super Chat'], ['メンバー', 'Member'], ['レイド', 'Raid']].forEach((l, i) => btn('#acts', two(...l), () => post('alerts', { type: 'overlay:alert', alert: A[i] })));
  btn('#acts', two('切り替え', 'Stinger'), () => { if (!state.busy) post('stinger', { type: 'overlay:stinger' }); });
  btn('#acts', two('目標 +50', 'Goal +50'), () => { const g = cfg.goals[0]; if (!g) return; g.now = g.now >= g.max ? 0 : Math.min(g.max, g.now + 50); ['talk', 'game'].forEach(id => post(id, { type: 'overlay:goal', index: 0, now: g.now })); });
  btn('#acts', two('透明な所を見る', 'Show transparency'), () => { state.check = !state.check; layout(); }).id = 'check';
  if (view.requestFullscreen) btn('#acts', two('全画面', 'Full screen'), () => view.requestFullscreen().catch(() => { }));
  $('#name').value = cfg.name; $('#title').value = cfg.title; let t; const later = () => { clearTimeout(t); t = setTimeout(sync, 250); };
  $('#name').oninput = e => { cfg.name = e.target.value; later(); }; $('#title').oninput = e => { cfg.title = e.target.value; later(); }; $('#accent').oninput = e => { cfg.colors.accent = e.target.value; later(); };
  $('#reset').onclick = () => { cfg.colors.accent = ''; sync(); }; $('#lang').onclick = e => { cfg.lang = cfg.lang === 'en' ? 'ja' : 'en'; e.target.textContent = cfg.lang === 'en' ? '日本語' : 'English'; sync(); };
  $('#copy').onclick = async e => { const css = S.chatCss(OVERLAY_THEMES[state.theme], cfg), b = e.currentTarget, l = b.innerHTML; try { await navigator.clipboard.writeText(css); b.textContent = '写しました'; } catch { const x = document.createElement('textarea'); x.value = css; document.body.appendChild(x); x.select(); b.textContent = document.execCommand('copy') ? '写しました' : '写せませんでした'; x.remove(); } setTimeout(() => b.innerHTML = l, 1800); };
  addEventListener('resize', layout); new ResizeObserver(layout).observe(view); layout(); layers.ava.innerHTML = sampleAvatar(...(c => [c.accent, c.sub])(S.colors(OVERLAY_THEMES[state.theme], cfg)));
  document.documentElement.dataset.ready = '1'; window.PREVIEW = { state, go, sync };
})();
