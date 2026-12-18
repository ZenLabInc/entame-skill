/* エンタメスキルの共通の動き(ビルドなし・ライブラリなし)。
   1. コピーのボタン:data-copy="#id" の要素を押すと、その id の要素の文字をそのままコピーする
   2. さがす:data-search のボタンで開く(キーは ⌘K・Ctrl+K・/ も効く。画面には出さない)。各分野の skills.json から、題・説明・名前でさがす
   3. さがす場所(data-find):検索の箱と分野の切り替えで、カードをその場でしぼる。トップは skills.json からカードを作り、分野のページは HTML にあるカードをしぼる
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
      if (msg) { msg.classList.remove('is-err'); msg.textContent = '次は、Claude Code に貼って送ります。'; }
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { lab.textContent = btn._label; btn.classList.remove('is-done'); }, 4000);
    }, function () {
      var d = src.closest('details'); if (d) d.open = true;
      var r = document.createRange(); r.selectNodeContents(src);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      if (msg) { msg.classList.add('is-err'); msg.textContent = 'コピーできませんでした。下に出した文を、そのままコピーしてください。'; }
    });
  });

  // ---- 4. YouTube のサムネイル ----
  function fixThumb(img) {
    if (!img.naturalWidth || img.naturalWidth > 120) return;   // 120px の絵は「サムネイルなし」の印
    if (/\/hq720\.jpg$/.test(img.src)) { img.addEventListener('load', function () { fixThumb(img); }, { once: true }); img.src = img.src.replace('hq720.jpg', 'mqdefault.jpg'); }
    else if (img.parentNode) {   // 小さい絵も無ければ、案内役の表紙にする(data-cover)。それも無ければ、絵を出さない
      var m = img.parentNode, cover = m.getAttribute('data-cover');
      if (cover) { m.classList.add('cover'); img.src = cover; } else m.classList.add('no-thumb');
    }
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
        palList.appendChild(el('li', 'pal-msg', d.all.length ? '見つかりませんでした' : 'スキルはまだありません'));
        return;
      }
      palItems.forEach(function (x, i) {
        var li = el('li'), a = el('a');
        a.href = x.s.url; a.id = 'pal-' + i; a.setAttribute('role', 'option'); a.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
        a.style.setProperty('--acc', hex(x.ch.accent));
        var t = el('b', null, x.s.title);
        if (x.s.buggy) t.appendChild(el('span', 'badge-bug', '⚠ バグ多め'));
        a.appendChild(t); a.appendChild(el('small', null, x.ch.label));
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
    if (!window.HTMLDialogElement) { location.href = '/#find'; return; }
    if (!pal) {
      pal = el('dialog', 'pal'); pal.setAttribute('aria-label', 'スキルをさがす');
      var top = el('div', 'pal-in'); top.appendChild(icon('search'));
      palInput = el('input'); palInput.type = 'text'; palInput.setAttribute('enterkeyhint', 'go'); palInput.id = 'pal-q'; palInput.placeholder = 'さがす';
      palInput.setAttribute('autocomplete', 'off'); palInput.setAttribute('aria-label', 'スキルをさがす');
      palInput.setAttribute('role', 'combobox'); palInput.setAttribute('aria-expanded', 'true'); palInput.setAttribute('aria-controls', 'pal-list');
      var close = el('button'); close.type = 'button'; close.setAttribute('aria-label', '閉じる'); close.appendChild(icon('x'));
      close.addEventListener('click', function () { pal.close(); });
      top.appendChild(palInput); top.appendChild(close);
      palList = el('ul', 'pal-list'); palList.id = 'pal-list'; palList.setAttribute('role', 'listbox');
      pal.appendChild(top); pal.appendChild(palList);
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
    if (ev.target.closest && ev.target.closest('[data-search]')) openSearch();
  });
  document.addEventListener('keydown', function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable;
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); openSearch(); }
    else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); openSearch(); }
  });
  // ページに検索の箱があれば、そこへ。なければ「さがす」の窓を開く
  function openSearch() {
    var q = document.querySelector('[data-find-q]');
    if (!q) { palOpen(); return; }
    q.scrollIntoView({ block: 'start' }); q.focus({ preventScroll: true });
  }

  // ---- 3. さがす場所 ----
  function card(s, ch) {
    var a = el('article', 'card' + (s.buggy ? ' is-buggy' : ''));
    a.style.setProperty('--acc', hex(ch.accent));
    var m = el('div', 'card-media' + (s.image ? '' : ' cover')), im = el('img');
    m.setAttribute('data-cover', ch.mascot);
    im.alt = ''; im.loading = 'lazy';
    if (s.image) { im.src = s.image; im.width = 640; im.height = 360; }
    else { im.src = ch.mascot; im.width = 160; im.height = 160; }
    m.appendChild(im); a.appendChild(m);
    var b = el('div', 'card-body');
    if (s.buggy) b.appendChild(el('span', 'badge-bug', '⚠ バグ多め'));
    var h = el('h3'), l = el('a', null, s.title); l.href = s.url; h.appendChild(l); b.appendChild(h);
    b.appendChild(el('p', 'desc', s.summary || s.description));
    b.appendChild(el('span', 'by', ch.label));
    a.appendChild(b);
    return a;
  }
  function words(q) { return q.toLowerCase().split(/\s+/).filter(Boolean); }
  var find = document.querySelector('[data-find]');
  if (!find) return;
  var fq = find.querySelector('[data-find-q]'), fmsg = find.querySelector('[data-find-msg]');
  var grid = find.querySelector('[data-catalog-grid]');
  function say(text) { if (fmsg) { fmsg.textContent = text; fmsg.hidden = !text; } }

  if (!grid) {   // 分野のページ:HTML にあるカードをしぼる
    var cards = Array.prototype.slice.call(find.querySelectorAll('.card'));
    if (fq) fq.addEventListener('input', function () {
      var w = words(fq.value), n = 0;
      cards.forEach(function (c) {
        var hay = c.textContent.toLowerCase();
        var ok = w.every(function (x) { return hay.indexOf(x) >= 0; });
        c.hidden = !ok; if (ok) n++;
      });
      say(n ? '' : '見つかりませんでした');
    });
    return;
  }
  if (!window.fetch) { say('準備中です'); return; }
  load().then(function (d) {   // トップ:skills.json からカードを作る
    d.chans.forEach(function (c) {
      document.querySelectorAll('[data-yt="' + c.channel.path + '"]').forEach(function (n) {
        if (/^https:\/\/www\.youtube\.com\/@[\w.-]+$/.test(c.channel.youtube)) n.href = c.channel.youtube;
      });
    });
    var items = d.all.map(function (x) {
      var node = card(x.s, x.ch);
      grid.appendChild(node);
      return { node: node, cat: x.ch.path, hay: (x.s.title + ' ' + x.s.description + ' ' + x.s.slug + ' ' + x.ch.label).toLowerCase() };
    });
    watchThumbs(grid);
    var cat = 'all';
    function apply() {
      var w = words(fq ? fq.value : ''), n = 0, inCat = 0;
      items.forEach(function (it) {
        var c = cat === 'all' || it.cat === cat;
        if (c) inCat++;
        var ok = c && w.every(function (x) { return it.hay.indexOf(x) >= 0; });
        it.node.hidden = !ok; if (ok) n++;
      });
      say(n ? '' : (inCat ? '見つかりませんでした' : '準備中です'));
    }
    find.querySelectorAll('[data-chip]').forEach(function (b) {
      b.addEventListener('click', function () {
        cat = b.getAttribute('data-chip');
        find.querySelectorAll('[data-chip]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        apply();
      });
    });
    if (fq) fq.addEventListener('input', apply);
    apply();
  });
})();
