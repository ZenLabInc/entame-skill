// ページの絵を 1 枚ずつ撮るとき(#p3)と、点検で文字の位置を測るとき(#measure)に使う
(function () {
  var h = location.hash.slice(1), pages = document.querySelectorAll('.page');
  if (/^p\d+$/.test(h)) {
    document.body.classList.add('one'); var p = pages[parseInt(h.slice(1)) - 1]; if (p) p.classList.add('on');
    document.body.style.background = '#fff'; return;
  }
  if (h !== 'measure') return;
  function go() {
    var R = { pages: [] };
    pages.forEach(function (pg, pi) {
      var pr = pg.getBoundingClientRect(), han = pg.querySelector('.han'), o = { cls: pg.className, w: pr.width, h: pr.height, chars: [], rts: [], imgs: [], anchors: [], nombre: null };
      var nb = pg.querySelector('.nombre');
      if (nb) { var r = nb.getBoundingClientRect(); o.nombre = { t: nb.textContent, l: r.left - pr.left, t0: r.top - pr.top, r: r.right - pr.left, b: r.bottom - pr.top }; }
      pg.querySelectorAll('img').forEach(function (im) { o.imgs.push({ src: im.getAttribute('src'), ok: im.complete && im.naturalWidth > 0, illust: im.getAttribute('data-illust') }); });
      pg.querySelectorAll('[data-anchor]').forEach(function (e) { o.anchors.push(e.getAttribute('data-anchor')); });
      if (han) {
        var hr = han.getBoundingClientRect(); o.han = { l: hr.left - pr.left, t: hr.top - pr.top, r: hr.right - pr.left, b: hr.bottom - pr.top };
        var tw = document.createTreeWalker(han, NodeFilter.SHOW_TEXT), n, rg = document.createRange();
        while ((n = tw.nextNode())) {
          var par = n.parentElement;
          if (par.closest('rt')) {
            rg.selectNodeContents(n); var rr = rg.getBoundingClientRect();
            o.rts.push({ c: n.textContent, l: rr.left - pr.left, t: rr.top - pr.top, r: rr.right - pr.left, b: rr.bottom - pr.top }); continue;
          }
          if (par.classList.contains('tcy')) {
            var q = par.getBoundingClientRect();
            o.chars.push({ c: n.textContent, l: q.left - pr.left, t: q.top - pr.top, r: q.right - pr.left, b: q.bottom - pr.top, h2: par.closest('.h') ? 1 : 0 }); continue;
          }
          var s = n.textContent;
          for (var i = 0; i < s.length; i++) {
            if (/\s/.test(s[i])) continue;
            rg.setStart(n, i); rg.setEnd(n, i + 1); var rs = rg.getClientRects(); if (!rs.length) continue; var x = rs[0];
            o.chars.push({ c: s[i], l: x.left - pr.left, t: x.top - pr.top, r: x.right - pr.left, b: x.bottom - pr.top, h2: par.closest('.h') ? 1 : 0 });
          }
        }
      }
      o.kin = [];
      pg.querySelectorAll('.kin').forEach(function (el) {
        var rg3 = document.createRange(), heads = [], last = null, tw3 = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), t3;
        var vert = /vertical/.test(getComputedStyle(el).writingMode);
        while ((t3 = tw3.nextNode())) for (var k = 0; k < t3.textContent.length; k++) {
          rg3.setStart(t3, k); rg3.setEnd(t3, k + 1); var q3 = rg3.getClientRects(); if (!q3.length || /\s/.test(t3.textContent[k])) continue;
          var pos = vert ? -q3[0].right : q3[0].top;            // 縦書きは右から左へ行が進む
          if (last === null || pos > last + 2) heads.push(t3.textContent[k]); last = pos;
        }
        o.kin.push({ cls: el.className, heads: heads });
      });
      o.ls = []; pg.querySelectorAll('.han .l').forEach(function (el) { o.ls.push(el.className); });
      o.lw = []; pg.querySelectorAll('.han .l').forEach(function (el) { o.lw.push(el.getBoundingClientRect().width); });
      var ob = pg.querySelector('.obi');
      if (ob) {
        var c = ob.querySelector('.catch'), sb = ob.querySelector('.sub'), cr = c.getBoundingClientRect(), sr = sb.getBoundingClientRect(), rg2 = document.createRange(), heads = [], last = null;
        var tw2 = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), t2;
        while ((t2 = tw2.nextNode())) for (var k = 0; k < t2.textContent.length; k++) {
          rg2.setStart(t2, k); rg2.setEnd(t2, k + 1); var q2 = rg2.getClientRects(); if (!q2.length || /\s/.test(t2.textContent[k])) continue;
          if (last === null || q2[0].top > last + 2) heads.push(t2.textContent[k]); last = q2[0].top;
        }
        o.obi = { heads: heads, lines: heads.length, overlap: (sb.textContent.trim() && cr.bottom > sr.top) ? 1 : 0, catch_b: cr.bottom - pr.top, ob_b: ob.getBoundingClientRect().bottom - pr.top };
      }
      R.pages.push(o);
    });
    R.seps = parseInt(document.body.getAttribute('data-seps') || '0');
    var pre = document.createElement('pre'); pre.id = 'measure'; pre.textContent = JSON.stringify(R); document.body.appendChild(pre);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(go, 50); }); else setTimeout(go, 300);
})();
