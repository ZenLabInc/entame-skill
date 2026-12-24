/* エンタメスキルの共通の動き(ビルドなし・ライブラリなし)。
   1. コピーのボタン:data-copy="#id" の要素を押すと、その id の要素の文字をそのままコピーする
   2. 探す:data-search のボタンで開く(キーは ⌘K・Ctrl+K・/ も効く。画面には出さない)。/api/skills から、題・説明・名前・作者で探す
   3. 探す場所(data-find):検索の箱と分野の切り替えで、カードをその場でしぼる。トップは /api/skills からカードを作る
   4. YouTube のサムネイル:大きい絵(hq720)が無い動画は、小さい絵(mqdefault)に替える
   スキルの一覧は /api/skills(functions/ の API。スキルは MCP で載せる)。 */
(function () {
  'use strict';
  // 動画の概要欄のリンク(?from=yt-game など)から来た印を 1 回知らせ、URL から消す(だれかは送らない)
  try {
    var qs = new URLSearchParams(location.search), src = qs.get('from');
    var at = location.pathname === '/' ? 'top' : (location.pathname.match(/^\/s\/([A-Za-z0-9]{10})$/) || [])[1];
    if (src && /^yt-/.test(src) && at) {
      // リンクを見に来る機械も JavaScript を動かすので、人が触った(スクロール・タップ・キー)ときに初めて知らせる
      var acts = ['scroll', 'pointerdown', 'touchstart', 'keydown'];
      var tell = function (e) {
        if (!e.isTrusted) return;
        acts.forEach(function (n) { removeEventListener(n, tell, true); });
        fetch('/api/visit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: at, from: src }), keepalive: true }).catch(function () {});
      };
      acts.forEach(function (n) { addEventListener(n, tell, { capture: true, passive: true }); });
      qs.delete('from');
      history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : '') + location.hash);
    }
  } catch (e) { /* 数えられなくてもページは動く */ }
  var PV_LABEL = { game: '▶ 遊べる', video: '▶ 映像', image: '画像' };
  var CAT_EN = { game: 'GAME', anime: 'ANIME / MANGA', 'music-video': 'MUSIC / VIDEO' };
  var CATS = { game: { label: 'ゲーム', accent: '#00cab9' }, anime: { label: 'アニメ・漫画', accent: '#ba0025' }, 'music-video': { label: '音楽・映像', accent: '#8b66d4' } };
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

  // ---- 0b. 「このスキルで作ったもの」のゲーム:「遊ぶ」を押したら、その場で読み込む(別の出どころの枠で動かす)
  Array.prototype.forEach.call(document.querySelectorAll('[data-game]'), function (st) {
    var b = st.querySelector('.made-play'); if (!b) return;
    b.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = st.getAttribute('data-game');
      f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock allow-popups');
      f.setAttribute('allow', 'fullscreen; gamepad; autoplay');
      f.setAttribute('allowfullscreen', '');
      f.title = 'ゲーム';
      st.innerHTML = ''; st.appendChild(f); st.classList.add('is-playing'); f.focus();
    });
  });

  // ---- 0. 最初の画面の動画:動きを減らす設定の人には、最後の絵(poster)だけを見せる ----
  var hv = document.querySelector('.hero-video');
  if (hv && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { hv.removeAttribute('autoplay'); hv.pause(); }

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
      // スキルの入れ方をコピーしたら、使われた回数として 1 回知らせる(だれかは送らない)
      var sm = location.pathname.match(/^(?:\/en)?\/s\/([A-Za-z0-9]{10})/);
      if (sm && btn.getAttribute('data-copy') === '#t') {
        var body = JSON.stringify({ id: sm[1] });
        if (!(navigator.sendBeacon && navigator.sendBeacon('/api/use', new Blob([body], { type: 'application/json' })))) fetch('/api/use', { method: 'POST', headers: { 'content-type': 'application/json' }, body: body, keepalive: true }).catch(function () {});
      }
      var en = document.documentElement.lang === 'en';
      lab.textContent = en ? 'Copied' : 'コピーしました';
      btn.classList.add('is-done');
      if (msg) { msg.classList.remove('is-err'); msg.textContent = en ? 'Now paste it into your AI tool.' : '次は、AI のツール(Claude Code・Codex・Cursor など)に貼って送ります。'; }
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { lab.textContent = btn._label; btn.classList.remove('is-done'); }, 4000);
    }, function () {
      var d = src.closest('details'); if (d) d.open = true;
      var r = document.createRange(); r.selectNodeContents(src);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      if (msg) { msg.classList.add('is-err'); msg.textContent = document.documentElement.lang === 'en' ? 'Could not copy. Please select the text and copy it.' : 'コピーできませんでした。下に出した文を、そのままコピーしてください。'; }
    });
  });

  // ---- AI に選んでもらう ----  書いた言葉から、自分の AI に貼る文を作ってコピーする。選ぶのは相手の AI(/find が材料を返す)
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-pick]');
    if (!b) return;
    var q = document.querySelector('[data-find-q]'), msg = document.querySelector('[data-pick-msg]'), box = document.querySelector('[data-pick-text]');
    var w = q ? q.value.trim().slice(0, 200) : '';
    if (!w) { msg.textContent = '先に、作りたいものを上に書いてください(例:友達の誕生日に贈るゲーム)'; if (q) q.focus(); return; }
    var t = '「' + w + '」に合うスキルを選んでください。次の URL を開いて一覧を全部読み、合うものを 1〜3 個、理由と一緒に教えてください。決め手が足りなければ、1 つだけ質問してください。\nhttps://entame-skill.jp/find?q=' + encodeURIComponent(w);
    copyText(t).then(function () {
      box.hidden = true; msg.textContent = 'コピーしました。次は、AI のツール(Claude Code・Codex・Cursor など)に貼って送ります。';
    }, function () { box.value = t; box.hidden = false; box.focus(); box.select(); msg.textContent = 'コピーできませんでした。下の文を、そのままコピーしてください。'; });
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

  // ---- スキルの一覧を読む(1 回だけ) ----
  var loading = null;
  function load() {
    if (!loading) {
      loading = fetch('/api/skills').then(function (r) { return r.ok ? r.json() : { skills: [] }; }).catch(function () { return { skills: [] }; })
        .then(function (d) {
          var all = (d.skills || []).map(function (s) {
            var c = CATS[s.category] || { label: '', accent: '#4f46e5' };
            return { s: s, ch: { path: s.category, label: c.label, accent: c.accent, name: '' } };
          });
          return { all: all };
        });
    }
    return loading;
  }

  // ---- 2. 探す ----
  var pal = null, palInput, palList, palItems = [], palSel = 0;
  function palRender(q) {
    load().then(function (d) {
      var words = q.toLowerCase().split(/\s+/).filter(Boolean);
      palItems = d.all.filter(function (x) {
        var hay = (x.s.title + ' ' + x.s.summary + ' ' + x.s.name + ' ' + x.ch.label + ' ' + (x.s.creator_name || '')).toLowerCase();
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
      pal = el('dialog', 'pal'); pal.setAttribute('aria-label', 'スキルを探す');
      var top = el('div', 'pal-in'); top.appendChild(icon('search'));
      palInput = el('input'); palInput.type = 'text'; palInput.setAttribute('enterkeyhint', 'go'); palInput.id = 'pal-q'; palInput.placeholder = '探す';
      palInput.setAttribute('autocomplete', 'off'); palInput.setAttribute('aria-label', 'スキルを探す');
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
  // ページに検索の箱があれば、そこへ。なければ「探す」の窓を開く
  function openSearch() {
    var q = document.querySelector('[data-find-q]');
    if (!q) { palOpen(); return; }
    q.scrollIntoView({ block: 'start' }); q.focus({ preventScroll: true });
  }

  // ---- 3. 探す場所 ----
  function card(s, ch) {   // 絵は使わない。分野の色の面に題名を大きく置く
    var a = el('article', 'card' + (s.buggy ? ' is-buggy' : ''));
    a.style.setProperty('--acc', hex(ch.accent));
    var m = el('div', 'tile'); m.setAttribute('data-cat', CAT_EN[s.category] || '');
    var pv = s.preview;
    if (pv && (pv.img || pv.video)) {   // 「このスキルで作ったもの」の 1 つ目を面に敷く
      m.className += ' has-media';
      var media;
      if (pv.img) { media = el('img', 'tile-media'); media.src = pv.img; media.alt = ''; media.loading = 'lazy'; }
      else { media = el('video', 'tile-media'); media.src = pv.video + '#t=0.1'; media.muted = true; media.playsInline = true; media.preload = 'metadata'; media.loop = true;
        a.addEventListener('mouseenter', function () { var p = media.play(); if (p && p.catch) p.catch(function () {}); });
        a.addEventListener('mouseleave', function () { media.pause(); }); }
      m.appendChild(media);
      m.appendChild(el('span', 'tile-kind', PV_LABEL[pv.kind] || ''));
    }
    var h = el('h3', 'tile-t'), l = el('a', null, s.title); l.href = s.url; h.appendChild(l); m.appendChild(h); a.appendChild(m);
    var b = el('div', 'card-body');
    if (s.buggy) b.appendChild(el('span', 'badge-bug', '⚠ バグ多め'));
    b.appendChild(el('p', 'desc', s.summary));
    var by = el('span', 'by', ch.label + (s.creator_name ? ' · ' + s.creator_name : ''));
    if (s.works) by.appendChild(el('span', 'works-n', '作品 ' + s.works));
    b.appendChild(by);
    if (s.genres && s.genres.length && window.GENRE_LABELS) {
      var gt = el('span', 'g-tags');
      s.genres.forEach(function (g) { if (!GENRE_LABELS[g]) return; var t = el('a', 'g-tag', GENRE_LABELS[g]); t.href = '/genre/' + g; gt.appendChild(t); });
      b.appendChild(gt);
    }
    a.appendChild(b);
    return a;
  }
  function words(q) { return q.toLowerCase().split(/\s+/).filter(Boolean); }
  var find = document.querySelector('[data-find]');
  if (!find) return;
  var fq = find.querySelector('[data-find-q]'), fmsg = find.querySelector('[data-find-msg]');
  var grid = find.querySelector('[data-catalog-grid]');
  function say(text) { if (fmsg) { fmsg.textContent = text; fmsg.hidden = !text; } }

  if (!grid) {   // 作者のページ:HTML にあるカードをしぼる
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
  load().then(function (d) {   // トップ:/api/skills からカードを作る(サーバーが先に入れたカードは置き換える)
    grid.textContent = '';
    var items = d.all.map(function (x) {
      var node = card(x.s, x.ch);
      grid.appendChild(node);
      return { node: node, cat: x.ch.path, genres: x.s.genres || [], hay: (x.s.title + ' ' + x.s.summary + ' ' + x.s.name + ' ' + x.ch.label + ' ' + (x.s.creator_name || '')).toLowerCase() };
    });
    watchThumbs(grid);
    var cat = (location.search.match(/[?&]c=([a-z-]+)/) || [])[1] || 'all';
    if (cat !== 'all' && !CATS[cat]) cat = 'all';
    // ジャンル(日本のデジタルエンタメ。2026-12-19 代表依頼)。スキルがあるジャンルだけ、選んだ分野の分を出す
    var gbox = find.querySelector('[data-genre-chips]');
    var gbtns = gbox ? Array.prototype.slice.call(gbox.querySelectorAll('[data-g]')) : [];
    var gHas = {}; items.forEach(function (it) { it.genres.forEach(function (g) { gHas[g] = true; }); });
    var genre = (location.search.match(/[?&]g=([a-z0-9-]+)/) || [])[1] || '';
    if (genre && !gHas[genre]) genre = '';
    function showGenres() {
      var n = 0;
      gbtns.forEach(function (b) {
        var on = gHas[b.getAttribute('data-g')] && (cat === 'all' || b.getAttribute('data-g-cat') === cat);
        b.hidden = !on; if (on) n++;
        b.setAttribute('aria-pressed', b.getAttribute('data-g') === genre ? 'true' : 'false');
      });
      if (gbox) gbox.hidden = n < 2;
    }
    gbtns.forEach(function (b) {
      b.addEventListener('click', function () {
        genre = genre === b.getAttribute('data-g') ? '' : b.getAttribute('data-g');
        if (genre && cat !== 'all' && b.getAttribute('data-g-cat') !== cat) cat = 'all';
        showGenres(); apply();
      });
    });
    find.querySelectorAll('[data-chip]').forEach(function (o) { o.setAttribute('aria-pressed', o.getAttribute('data-chip') === cat ? 'true' : 'false'); });
    function apply() {
      var w = words(fq ? fq.value : ''), n = 0, inCat = 0;
      items.forEach(function (it) {
        var c = (cat === 'all' || it.cat === cat) && (!genre || it.genres.indexOf(genre) >= 0);
        if (c) inCat++;
        var ok = c && w.every(function (x) { return it.hay.indexOf(x) >= 0; });
        it.node.hidden = !ok; if (ok) n++;
      });
      say(n ? '' : (inCat ? '言葉では見つかりませんでした。「AI に選んでもらう」も試せます' : '準備中です'));
    }
    find.querySelectorAll('[data-chip]').forEach(function (b) {
      b.addEventListener('click', function () {
        cat = b.getAttribute('data-chip');
        find.querySelectorAll('[data-chip]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        if (genre && cat !== 'all' && !gbtns.some(function (g) { return g.getAttribute('data-g') === genre && g.getAttribute('data-g-cat') === cat; })) genre = '';
        showGenres(); apply();
      });
    });
    if (fq) {
      var q0 = (location.search.match(/[?&]q=([^&#]+)/) || [])[1];
      if (q0) { try { fq.value = decodeURIComponent(q0.replace(/\+/g, ' ')); } catch (e) {} }
      fq.addEventListener('input', apply);
    }
    showGenres(); apply();
  });
})();

/* 5. このスキルで作られた作品(スキルのページだけ。2026-12-18 夜 代表「主体的にスキルをアップロードしたくなる仕組み」)
   使った人が、できた動画の YouTube のリンクを貼ると、スキルのページに並ぶ。題名とチャンネル名は YouTube から取る。
   「知らせる」を押すと、その作品はすぐ隠れる(運営が見て戻す)。API は functions/api/works/ */
(function () {
  'use strict';
  var m = /^\/s\/([A-Za-z0-9]{10})\/?$/.exec(location.pathname);
  var detail = document.querySelector('.detail');
  if (!m || !detail || !window.fetch) return;
  var key = m[1];
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var sec = el('section', 'works'); sec.id = 'works';
  var h = el('h2', null, 'みんなの作品'), num = el('span', 'works-count'); h.appendChild(num); sec.appendChild(h);
  var grid = el('div', 'works-grid'), empty = el('p', 'works-empty', 'まだありません。最初の作品を載せてみませんか？');
  sec.appendChild(grid); sec.appendChild(empty);

  var f = el('form', 'works-add'); f.setAttribute('novalidate', '');
  var inp = el('input'); inp.type = 'url'; inp.inputMode = 'url'; inp.placeholder = 'YouTube のリンク'; inp.setAttribute('aria-label', '作品の YouTube のリンク'); inp.autocomplete = 'off';
  var btn = el('button', 'btn btn-primary', '載せる'); btn.type = 'submit';
  var row = el('div', 'works-row'); row.appendChild(inp); row.appendChild(btn); f.appendChild(row);
  var msg = el('p', 'works-msg'); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
  f.appendChild(msg);
  f.appendChild(el('p', 'works-note', 'このスキルで作った動画を載せると、ここに並びます。YouTube の題名とチャンネル名が出ます。'));
  sec.appendChild(f);

  // 置き場所:「使い方」のすぐ下
  var anchor = detail.querySelector('#install');
  if (anchor && anchor.nextSibling) detail.insertBefore(sec, anchor.nextSibling); else detail.appendChild(sec);

  function item(w) {
    var a = el('article', 'work');
    var link = el('a', 'work-media'); link.href = 'https://www.youtube.com/watch?v=' + w.video_id; link.target = '_blank'; link.rel = 'noopener';
    link.setAttribute('aria-label', w.title + '(YouTube で見る)');
    var im = el('img'); im.alt = ''; im.loading = 'lazy'; im.width = 320; im.height = 180; im.src = 'https://i.ytimg.com/vi/' + w.video_id + '/mqdefault.jpg';
    link.appendChild(im); a.appendChild(link);
    a.appendChild(el('p', 'work-title', w.title));
    var foot = el('div', 'work-foot');
    var by = el(w.author_url ? 'a' : 'span', 'work-by', w.author);
    if (w.author_url) { by.href = w.author_url; by.target = '_blank'; by.rel = 'noopener'; }
    foot.appendChild(by);
    var rep = el('button', 'work-report', '知らせる'); rep.type = 'button'; rep.title = 'スキルと関係ない・よくない作品を知らせる';
    rep.addEventListener('click', function () {
      if (!confirm('この作品を隠して、運営に知らせますか？\n(スキルと関係ない・よくない作品のとき)')) return;
      fetch('/api/works/' + w.id + '/report', { method: 'POST' }).then(function () { a.remove(); refreshCount(-1); });
    });
    foot.appendChild(rep); a.appendChild(foot);
    return a;
  }
  var total = 0;
  function refreshCount(d) {
    total += d || 0;
    num.textContent = total ? String(total) : '';
    empty.hidden = total > 0;
  }
  function loadWorks() {
    return fetch('/api/works?skill=' + encodeURIComponent(key)).then(function (r) { return r.ok ? r.json() : { works: [], count: 0 }; })
      .then(function (d) {
        grid.textContent = '';
        (d.works || []).forEach(function (w) { grid.appendChild(item(w)); });
        total = d.count || 0; refreshCount(0);
      }).catch(function () { refreshCount(0); });
  }
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var url = inp.value.trim();
    if (!url) { inp.focus(); return; }
    btn.disabled = true; msg.className = 'works-msg'; msg.textContent = '載せています…';
    fetch('/api/works', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ skill: key, url: url }) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (x.ok) { inp.value = ''; msg.textContent = '載せました。ありがとうございます！'; return loadWorks(); }
        msg.className = 'works-msg is-err'; msg.textContent = (x.d && x.d.message) || '載せられませんでした。';
      })
      .catch(function () { msg.className = 'works-msg is-err'; msg.textContent = 'うまく送れませんでした。時間をおいて、もう一度どうぞ。'; })
      .then(function () { btn.disabled = false; });
  });
  loadWorks();
})();
