/* エンタメスキルの共通の動き(2 つだけ)。
   1. コピーのボタン:data-copy="#id" の要素を押すと、その id の要素の文字をそのままコピーする
   2. トップの一覧:data-catalog のある節に、各分野の skills.json(制作リポジトリの tools/site.py が書き出す)から新しいスキルを並べる */
(function () {
  'use strict';

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      ok ? resolve() : reject(new Error('copy'));
    });
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest && ev.target.closest('[data-copy]');
    if (!btn) return;
    var src = document.querySelector(btn.getAttribute('data-copy'));
    if (!src) return;
    var msg = document.querySelector('[data-copy-msg]');
    var label = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', label);
    copyText(src.textContent).then(function () {
      btn.textContent = 'コピーしました';
      btn.classList.add('is-done');
      if (msg) { msg.classList.remove('is-err'); msg.textContent = 'Claude Code のチャットに貼り付けて送ってください。'; }
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { btn.textContent = label; btn.classList.remove('is-done'); }, 4000);
    }, function () {
      var r = document.createRange(); r.selectNodeContents(src);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      if (msg) { msg.classList.add('is-err'); msg.textContent = 'コピーできませんでした。下の文を選んだので、そのままコピーしてください。'; }
    });
  });

  // ---- トップの一覧 ----
  var box = document.querySelector('[data-catalog]');
  if (!box || !window.fetch) return;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function card(s, ch) {
    var a = el('article', 'card' + (s.buggy ? ' is-buggy' : ''));
    a.style.setProperty('--acc', ch.accent);
    if (s.image) {
      var m = el('div', 'card-media'), im = el('img');
      im.src = s.image; im.alt = ''; im.loading = 'lazy'; m.appendChild(im); a.appendChild(m);
    }
    var b = el('div', 'card-body'), meta = el('div', 'meta');
    meta.appendChild(el('span', 'chip chip-cat', ch.label));
    meta.appendChild(el('span', 'chip chip-free', '無料'));
    if (s.buggy) meta.appendChild(el('span', 'badge-bug', '⚠ バグ多め'));
    b.appendChild(meta);
    var h = el('h3'), l = el('a', null, s.title); l.href = s.url; h.appendChild(l); b.appendChild(h);
    b.appendChild(el('p', 'desc', s.description));
    var f = el('div', 'card-foot'), by = el('span', 'by'), ic = el('img');
    ic.src = ch.icon; ic.alt = ''; ic.width = 22; ic.height = 22; by.appendChild(ic); by.appendChild(el('span', null, ch.name));
    f.appendChild(by); b.appendChild(f); a.appendChild(b);
    return a;
  }
  var urls = box.getAttribute('data-catalog').split(/\s+/).filter(Boolean);
  Promise.all(urls.map(function (u) {
    return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  })).then(function (list) {
    var all = [];
    list.forEach(function (d) {
      if (!d || !d.channel || !Array.isArray(d.skills)) return;
      var key = d.channel.path;
      document.querySelectorAll('[data-count="' + key + '"]').forEach(function (n) {
        if (d.skills.length) { n.textContent = 'スキル ' + d.skills.length + ' 本'; n.hidden = false; }
      });
      document.querySelectorAll('[data-yt="' + key + '"]').forEach(function (n) {
        if (/^https:\/\/www\.youtube\.com\/@[\w.-]+$/.test(d.channel.youtube)) n.href = d.channel.youtube;
      });
      d.skills.forEach(function (s) { all.push({ s: s, ch: d.channel }); });
    });
    if (!all.length) return;
    all.sort(function (x, y) { return (y.s.date || '').localeCompare(x.s.date || ''); });
    var grid = box.querySelector('[data-catalog-grid]');
    all.slice(0, 6).forEach(function (x) { grid.appendChild(card(x.s, x.ch)); });
    box.hidden = false;
  });
})();
