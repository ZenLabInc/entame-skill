/* エンタメスキルの共通の動き(ビルドなし・ライブラリなし)。
   1. コピーのボタン:data-copy="#id" の要素を押すと、その id の要素の文字をそのままコピーする
   2. さがす(⌘K・Ctrl+K・/):data-search のボタンで開く。各分野の skills.json から、題・説明・名前でさがす
   3. トップの一覧:data-catalog-grid のある節に、新しいスキルを並べる。分野のカードの本数と YouTube のリンクも入れる
   4. YouTube のサムネイル:大きい絵(hq720)が無い動画は、小さい絵(mqdefault)に替える
   skills.json は、制作リポジトリの tools/site.py が書き出す。 */
(function () {
  'use strict';
  var CATALOGS = ['/game/skills.json', '/anime/skills.json', '/music-video/skills.json'];
  var SVG = 'http://www.w3.org/2000/svg';
  var ICON = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
  };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(name) {
    var s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICON[name];
    return s;
  }
  function hex(c) { return /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#4f46e5'; }

  // ---- 1. コピー ----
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
    var lab = btn.querySelector('[data-label]') || btn;
    if (!btn._label) btn._label = lab.textContent;
    copyText(src.textContent).then(function () {
      lab.textContent = 'コピーしました';
      btn.classList.add('is-done');
      if (msg) { msg.classList.remove('is-err'); msg.textContent = 'Claude Code のチャットに貼り付けて送ってください。'; }
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { lab.textContent = btn._label; btn.classList.remove('is-done'); }, 4000);
    }, function () {
      var r = document.createRange(); r.selectNodeContents(src);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      if (msg) { msg.classList.add('is-err'); msg.textContent = 'コピーできませんでした。下の文を選んだので、そのままコピーしてください。'; }
    });
  });

  // ---- 4. YouTube のサムネイル ----
  function fixThumb(img) {
    if (img.naturalWidth && img.naturalWidth <= 120 && /\/hq720\.jpg$/.test(img.src)) img.src = img.src.replace('hq720.jpg', 'mqdefault.jpg');
  }
  function watchThumbs(root) {
    root.querySelectorAll('img[src*="i.ytimg.com"]').forEach(function (img) {
      if (img.complete) fixThumb(img); else img.addEventListener('load', function () { fixThumb(img); }, { once: true });
    });
  }
  watchThumbs(document);

  // ---- skills.json を読む(1 回だけ) ----
  var loading = null;
  function load() {
    if (!loading) {
      loading = Promise.all(CATALOGS.map(function (u) {
        return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
      })).then(function (list) {
        var all = [], chans = [];
        list.forEach(function (d) {
          if (!d || !d.channel || !Array.isArray(d.skills)) return;
          chans.push(d);
          d.skills.forEach(function (s) { all.push({ s: s, ch: d.channel }); });
        });
        all.sort(function (x, y) { return (y.s.date || '').localeCompare(x.s.date || ''); });
        return { all: all, chans: chans };
      });
    }
    return loading;
  }

  // ---- 2. さがす ----
  var pal = null, palInput, palList, palItems = [], palSel = 0;
  function palRender(q) {
    load().then(function (d) {
      var words = q.toLowerCase().split(/\s+/).filter(Boolean);
      palItems = d.all.filter(function (x) {
        var hay = (x.s.title + ' ' + x.s.description + ' ' + x.s.slug + ' ' + x.ch.label + ' ' + x.ch.name).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      });
      palSel = 0;
      palList.textContent = '';
      if (!palItems.length) {
        palList.appendChild(el('li', 'pal-msg', d.all.length ? '「' + q + '」に合うスキルは見つかりませんでした。' : 'スキルはまだありません。'));
        return;
      }
      palItems.forEach(function (x, i) {
        var li = el('li'), a = el('a');
        a.href = x.s.url; a.id = 'pal-' + i; a.setAttribute('role', 'option'); a.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
        a.style.setProperty('--acc', hex(x.ch.accent));
        var meta = el('span', 'meta');
        meta.appendChild(el('span', 'chip chip-cat', x.ch.label));
        if (x.s.buggy) meta.appendChild(el('span', 'badge-bug', '⚠ バグ多め'));
        a.appendChild(meta); a.appendChild(el('b', null, x.s.title)); a.appendChild(el('small', null, x.s.description));
        a.addEventListener('mousemove', function () { palMove(i, true); });
        li.appendChild(a); palList.appendChild(li);
      });
    });
  }
  function palMove(i, quiet) {
    if (!palItems.length) return;
    palSel = (i + palItems.length) % palItems.length;
    palList.querySelectorAll('a').forEach(function (a, n) {
      a.setAttribute('aria-selected', n === palSel ? 'true' : 'false');
      if (n === palSel && !quiet) a.scrollIntoView({ block: 'nearest' });
    });
    palInput.setAttribute('aria-activedescendant', 'pal-' + palSel);
  }
  function palOpen() {
    if (!window.HTMLDialogElement) { location.href = '/#categories'; return; }
    if (!pal) {
      pal = el('dialog', 'pal'); pal.setAttribute('aria-label', 'スキルをさがす');
      var top = el('div', 'pal-in'); top.appendChild(icon('search'));
      palInput = el('input'); palInput.type = 'text'; palInput.setAttribute('enterkeyhint', 'go'); palInput.id = 'pal-q'; palInput.placeholder = 'スキルをさがす(例:字幕、3D)';
      palInput.setAttribute('autocomplete', 'off'); palInput.setAttribute('aria-label', 'スキルをさがす');
      palInput.setAttribute('role', 'combobox'); palInput.setAttribute('aria-expanded', 'true'); palInput.setAttribute('aria-controls', 'pal-list');
      var close = el('button'); close.type = 'button'; close.setAttribute('aria-label', '閉じる'); close.appendChild(icon('x'));
      close.addEventListener('click', function () { pal.close(); });
      top.appendChild(palInput); top.appendChild(close);
      palList = el('ul', 'pal-list'); palList.id = 'pal-list'; palList.setAttribute('role', 'listbox');
      var ft = el('div', 'pal-ft');
      [['↑', '↓', 'えらぶ'], ['Enter', '', 'ひらく'], ['Esc', '', 'とじる']].forEach(function (k) {
        var s = el('span'); s.appendChild(el('kbd', null, k[0])); if (k[1]) s.appendChild(el('kbd', null, k[1])); s.appendChild(document.createTextNode(k[2])); ft.appendChild(s);
      });
      pal.appendChild(top); pal.appendChild(palList); pal.appendChild(ft);
      document.body.appendChild(pal);
      palInput.addEventListener('input', function () { palRender(palInput.value.trim()); });
      palInput.addEventListener('keydown', function (e) {
        if (e.isComposing) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); palMove(palSel + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); palMove(palSel - 1); }
        else if (e.key === 'Enter' && palItems[palSel]) { e.preventDefault(); location.href = palItems[palSel].s.url; }
      });
      pal.addEventListener('click', function (e) { if (e.target === pal) pal.close(); });
    }
    if (pal.open) return;
    palInput.value = ''; palRender('');
    pal.showModal(); palInput.focus();
  }
  document.addEventListener('click', function (ev) {
    if (ev.target.closest && ev.target.closest('[data-search]')) palOpen();
  });
  document.addEventListener('keydown', function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable;
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); palOpen(); }
    else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); palOpen(); }
  });
  // Mac 以外では、ボタンのキーの表示を Ctrl K にする
  if (!/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) {
    document.querySelectorAll('[data-search] kbd').forEach(function (k) { k.textContent = 'Ctrl K'; });
  }

  // ---- 3. トップの一覧 ----
  function card(s, ch) {
    var a = el('article', 'card' + (s.buggy ? ' is-buggy' : ''));
    a.style.setProperty('--acc', hex(ch.accent));
    var m = el('div', 'card-media' + (s.image ? '' : ' cover')), im = el('img');
    im.alt = ''; im.loading = 'lazy';
    if (s.image) { im.src = s.image; im.width = 640; im.height = 360; }
    else { m.appendChild(el('code', null, s.slug)); im.src = ch.mascot; im.width = 160; im.height = 160; }
    m.appendChild(im); a.appendChild(m);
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
  var box = document.querySelector('[data-catalog]');
  if (!box || !window.fetch) return;
  load().then(function (d) {
    d.chans.forEach(function (c) {
      var key = c.channel.path;
      document.querySelectorAll('[data-count="' + key + '"]').forEach(function (n) {
        if (c.skills.length) { n.textContent = 'スキル ' + c.skills.length + ' 本'; n.hidden = false; }
      });
      document.querySelectorAll('[data-yt="' + key + '"]').forEach(function (n) {
        if (/^https:\/\/www\.youtube\.com\/@[\w.-]+$/.test(c.channel.youtube)) n.href = c.channel.youtube;
      });
    });
    if (!d.all.length) return;
    var grid = box.querySelector('[data-catalog-grid]');
    d.all.slice(0, 6).forEach(function (x) { grid.appendChild(card(x.s, x.ch)); });
    watchThumbs(grid);
    box.hidden = false;
  });
})();
