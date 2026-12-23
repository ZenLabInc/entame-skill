/* 各画面の入口。config.js のあとに読み、型と本体を順に読んで画面を出す */
(function () {
  const me = document.currentScript, base = me.src.replace(/core\/boot\.js.*$/, ''), screen = me.dataset.screen;
  const q = new URLSearchParams(location.search), cfg = window.OVERLAY_CONFIG || {};
  if (q.get('theme')) cfg.theme = q.get('theme').replace(/[^a-z0-9-]/gi, '');
  if (q.get('layout')) cfg.game = Object.assign({}, cfg.game, { layout: q.get('layout') });
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = base + 'core/overlay.css'; document.head.appendChild(css);
  const load = src => new Promise((ok, ng) => { const s = document.createElement('script'); s.src = base + src; s.onload = ok; s.onerror = () => ng(new Error(src)); document.head.appendChild(s); });
  window.OverlayLoad = load;
  const cssReady = new Promise(r => { css.onload = css.onerror = r; });
  load('core/shared.js').then(() => load('core/art.js')).then(() => load('core/overlay.js')).then(() => cssReady)
    .then(() => StreamOverlay.mount(screen, cfg))
    .catch(e => { document.body.textContent = 'overlay: ' + e.message + ' を読めません / could not load'; console.error(e); });
})();
