// ihen-catalog.js — 異変を「普通の状態との差分のデータ」で書く形と、気づきやすさの点検の道具。
// 見た目の作り方には依らない(部品の入れ物 parts と、1 枚描いて画素を返す関数 shoot があればよい)。window.IHEN に入る。
//
// 異変 1 つの書き方:
//   { id: 'lantern-plus', name: '提灯が 1 つ多い', place: '右の列の奥', change: '増える', level: 'ふつう',
//     ops: [ { part: 'lanternExtra', set: { visible: true } } ] }
// ops(上から順に当て、戻すときは逆順に必ず元の値へ戻す):
//   { part, set: { 'position.y': 3.2, visible: false, 'scale.x': -1 } }   値を入れる(点で区切った場所。色やベクトルは配列か 16 進数)
//   { part, add: { 'rotation.y': Math.PI } }                              いまの値に足す
//   { part, tex: 'alt' }                                                  part.userData.textures.alt に絵を替える
//   { uniform: 'uWarmK', to: [0.2, 0.5, 1] }                              全体のつまみ(uniforms[名前].value)
//   { call: ctx => 元に戻す関数 }                                          上で書けないこと。戻す関数を必ず返す
// 英語で使う / English: names are plain data, so write name/place/change in any language. For the report use
//   IHEN.drawReport(g, results, x, y, w, h, null, { lang: 'en' })  (or set IHEN.lang = 'en' once). Grades in English: IHEN.LEVELS_EN[result.gradeNo].
// 動く異変は tick(ctx, dt, info) を足す。点検のために pose(ctx, p) (p=通路の進み 0〜1 のときの姿)も足すとよい。
(function () {
  'use strict';
  const IHEN = window.IHEN = window.IHEN || {};
  IHEN.LEVELS = ['気づけない', 'むずかしい', 'ふつう', 'すぐ分かる'];
  // 英語の言い方 / English names of the same 4 grades(結果の gradeNo 0〜3 で引く。level に英語の名前を書いてもよい)
  IHEN.LEVELS_EN = ['Too subtle', 'Hard', 'Normal', 'Obvious'];
  // 点検の一覧(drawReport)に出る文字。IHEN.drawReport(g, results, x, y, w, h, title, { lang: 'en', labels: { … } }) で差し替える。既定は 'ja'
  IHEN.REPORT_LABELS = {
    ja: { title: '異変の点検', summary: (n, bad, lost) => `異変 ${n} 個 / 気づけない ${bad} 個 / 戻し忘れ ${lost} 個   (普通の絵との差を、歩く道すじから測った)`, sec: '秒', error: 'エラー', notRestored: '戻し忘れ', levels: IHEN.LEVELS },
    en: { title: 'Anomaly check', summary: (n, bad, lost) => `${n} anomalies / ${bad} too subtle to notice / ${lost} not restored   (image difference from the normal scene, measured along the walk)`, sec: 's', error: 'Error', notRestored: 'Not restored', levels: IHEN.LEVELS_EN },
  };

  function walk(obj, path) { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) { o = o[ks[i]]; if (o == null) throw new Error('no such path (場所がない): ' + path); } return [o, ks[ks.length - 1]]; }
  function put(obj, path, val, add) {       // 値を入れ、元に戻す関数を返す
    const [o, k] = walk(obj, path), cur = o[k];
    if (cur === undefined) throw new Error('no such path (場所がない): ' + path);
    if (cur && typeof cur === 'object' && cur.clone && cur.copy) {   // 色・ベクトル
      const old = cur.clone();
      if (Array.isArray(val)) { if (cur.isColor) cur.setRGB(val[0], val[1], val[2]); else cur.fromArray(val); } else if (typeof val === 'number' && cur.isColor) cur.setHex(val); else if (typeof val === 'number') cur.setScalar(val); else cur.copy(val);
      return () => cur.copy(old);
    }
    o[k] = add ? cur + val : val; return () => { o[k] = cur; };
  }

  // 異変のデータの一覧を、apply / revert を持つ形にする。ctx = { parts, uniforms, … }
  IHEN.defineAnomalies = function (list) {
    const ids = new Set();
    return list.map(src => {
      if (!src.id || ids.has(src.id)) throw new Error('anomaly id is missing or duplicated (異変の id がない・重なっている): ' + src.id); ids.add(src.id);
      const a = Object.assign({ name: src.id, place: '', change: '', level: 'ふつう', ops: [] }, src);
      let undo = [];
      a.apply = function (ctx) {
        if (undo.length) a.revert(ctx);
        for (const op of a.ops) {
          if (op.call) { const u = op.call(ctx); if (typeof u !== 'function') throw new Error(a.id + ': call must return an undo function (call は元に戻す関数を返す)'); undo.push(u); continue; }
          if (op.uniform) { undo.push(put(ctx.uniforms[op.uniform], 'value', op.to)); continue; }
          const p = ctx.parts[op.part]; if (!p) throw new Error(a.id + ': no such part (部品がない): ' + op.part);
          if (op.set) for (const k in op.set) undo.push(put(p, k, op.set[k]));
          if (op.add) for (const k in op.add) undo.push(put(p, k, op.add[k], true));
          if (op.tex) { const t = p.userData.textures && p.userData.textures[op.tex]; if (!t) throw new Error(a.id + ': no such texture (絵がない): ' + op.part + '.' + op.tex); const set = p.userData.setTexture || (x => { p.material.map = x; }); const old = p.userData.currentTexture || p.userData.textures.base; set(t); p.userData.currentTexture = t; undo.push(() => { set(old); p.userData.currentTexture = old; }); }
        }
        if (src.apply) src.apply.call(a, ctx);
      };
      a.revert = function (ctx) { if (src.revert) src.revert.call(a, ctx); for (let i = undo.length - 1; i >= 0; i--) undo[i](); undo = []; };
      return a;
    });
  };

  // 部品とつまみの状態を 1 本の文字にする(戻し忘れの検査用)
  IHEN.snapshot = function (ctx) {
    const out = [], n = v => Math.round(v * 1e4) / 1e4;
    for (const k of Object.keys(ctx.parts).sort()) { const p = ctx.parts[k]; if (!p || !p.position) continue; out.push(k, p.visible ? 1 : 0, n(p.position.x), n(p.position.y), n(p.position.z), n(p.rotation.x), n(p.rotation.y), n(p.rotation.z), n(p.scale.x), n(p.scale.y), n(p.scale.z), p.userData.textures ? (p.userData.currentTexture || p.userData.textures.base).uuid : ''); }
    for (const k of Object.keys(ctx.uniforms || {}).sort()) { const v = ctx.uniforms[k].value; out.push(k, v && v.toArray ? v.toArray().map(n).join(',') : (typeof v === 'number' ? n(v) : '')); }
    return out.join('|');
  };

  // 点検:普通の絵と異変の絵を、歩く道すじの何か所かから描いて比べる。
  //   shoot(view) → { data: Uint8Array(RGBA), w, h }   view = { x, z, yaw, pitch, p }(p は進み 0〜1)
  //   返り値:異変ごとの { id, name, expect, area(いちばん大きい差の割合 %), seconds(見えている時間), grade, bestView, restored, ok }
  IHEN.inspect = function (o) {
    const views = o.views, T = o.threshold || 22, minArea = o.minArea || 0.0006, per = (o.spacing || 3) / (o.walkSpeed || 2.6);
    // 基準(普通の絵と状態)。戻し忘れの異変があったら、その異変だけに印を付け、次からは「いまの状態」を基準に撮り直す(後ろの異変を巻き込まない)
    let base = views.map(v => o.shoot(v).data.slice());
    let snap0 = IHEN.snapshot(o.ctx);
    const diff = (a, b) => { let c = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > T) c++; } return c / (a.length / 4); };
    const results = [];
    for (const a of o.anomalies) {
      let err = null, area = 0, best = 0, seen = 0; const perView = [];
      try {
        a.apply(o.ctx);
        views.forEach((v, i) => { if (a.pose) a.pose(o.ctx, v.p, v); const d = diff(base[i], o.shoot(v).data); perView.push(d); if (d > area) { area = d; best = i; } if (d > minArea) seen++; });
        a.revert(o.ctx);
      } catch (e) { err = String(e.message || e); try { a.revert(o.ctx); } catch (e2) { /* 戻せない */ } }
      // 戻し忘れ:状態の文字と、最初の視点の絵の両方を比べる
      const sameState = IHEN.snapshot(o.ctx) === snap0, back = diff(base[best], o.shoot(views[best]).data);
      const seconds = seen * per;
      let g = 3; if (area < 0.0012 || seconds < 0.9) g = 0; else if (area < 0.007) g = 1; else if (area < 0.045) g = 2;
      const restored = sameState && back < 0.0002;
      if (!restored) { base = views.map(v => o.shoot(v).data.slice()); snap0 = IHEN.snapshot(o.ctx); }
      results.push({ id: a.id, name: a.name, place: a.place, change: a.change, expect: a.level, big: !!a.big, area: +(area * 100).toFixed(3), seconds: +seconds.toFixed(1), grade: IHEN.LEVELS[g], gradeNo: g, bestView: best, perView: perView.map(x => +(x * 100).toFixed(3)), restored, error: err, ok: !err && restored && g > 0 });
    }
    return results;
  };

  // 点検の結果を 2D の canvas に一覧で描く(幅 w・高さ h の中に全部収める)
  //   opts(なくてもよい): { lang: 'ja' | 'en', labels: { title, summary(n, bad, lost), sec, error, notRestored, levels: [4 つ] } }
  IHEN.drawReport = function (g, results, x, y, w, h, title, opts) {
    opts = opts || {}; const lang = opts.lang || IHEN.lang || 'ja', LB = Object.assign({}, IHEN.REPORT_LABELS[lang] || IHEN.REPORT_LABELS.ja, opts.labels || {});
    title = title || LB.title;
    const COL = ['#ff5a4a', '#ffb23e', '#8fd3ff', '#7df5c8'];
    g.save(); g.textAlign = 'left'; g.fillStyle = 'rgba(8,10,22,0.93)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(255,255,255,0.18)'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.fillStyle = '#f3efe6'; g.font = '700 22px "Hiragino Sans","Yu Gothic",sans-serif'; g.textBaseline = 'middle'; g.fillText(title, x + 22, y + 26);
    const bad = results.filter(r => r.gradeNo === 0).length, lost = results.filter(r => !r.restored).length;
    // 要約は題の右に置く(題が長ければ右へずらし、入らなければ字を小さくする)
    const sum = LB.summary(results.length, bad, lost), sx = Math.max(x + 170, x + 22 + g.measureText(title).width + 18);
    let fs = 14; g.font = fs + 'px "Hiragino Sans","Yu Gothic",sans-serif'; while (fs > 8 && sx + g.measureText(sum).width > x + w - 12) { fs--; g.font = fs + 'px "Hiragino Sans","Yu Gothic",sans-serif'; }
    g.fillStyle = '#b9c0d8'; g.fillText(sum, sx, y + 27);
    const cols = results.length > 14 ? 2 : 1, rows = Math.ceil(results.length / cols), rh = Math.min(36, (h - 70) / rows), cw = (w - 30) / cols;
    results.forEach((r, i) => {
      const cx = x + 16 + Math.floor(i / rows) * cw, cy = y + 56 + (i % rows) * rh + rh / 2, c = COL[r.gradeNo];
      g.fillStyle = r.big ? '#ffd9a0' : '#e8e6de'; g.font = (r.big ? '700 ' : '') + '16px "Hiragino Sans","Yu Gothic",sans-serif'; { let nm = String(r.name || r.id); if (lang === 'ja') nm = nm.slice(0, 17); else if (g.measureText(nm).width > 272) { while (nm.length > 1 && g.measureText(nm + '…').width > 272) nm = nm.slice(0, -1); nm += '…'; } g.fillText(nm, cx, cy); }
      const bx = cx + 282, bw = cw - 282 - 216, v = Math.min(1, Math.log10(1 + r.area * 30) / Math.log10(1 + 100 * 30));
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(bx, cy - 5, bw, 10); g.fillStyle = c; g.fillRect(bx, cy - 5, Math.max(2, bw * v), 10);
      g.fillStyle = '#9aa2bd'; g.font = '12px "Hiragino Sans",monospace'; g.fillText(`${r.area.toFixed(2)}% ${r.seconds.toFixed(1)}${LB.sec}`, bx + bw + 8, cy);
      g.fillStyle = c; g.font = '700 15px "Hiragino Sans","Yu Gothic",sans-serif'; g.fillText(r.error ? LB.error : (!r.restored ? LB.notRestored : (LB.levels[r.gradeNo] || r.grade)), bx + bw + 122, cy);
    });
    g.restore();
  };
})();
