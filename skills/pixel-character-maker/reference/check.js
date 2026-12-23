// pixel-character-maker / check.js — ドット絵の決まりの点検
// Pixel-art rule checks: color count, soft alpha, orphan pixels, jaggies, frame wobble, foot sliding.
// 絵(RGBA)と、コマの場所の一覧だけを見る。自分で描いたシートにも使える。
(function (root) {
  'use strict';
  const PC = root.PixelChar;
  const LIMITS = {
    maxColors: 32,        // シート全体の色数
    maxOrphans: 8,        // 1 コマの孤立した点(平らな色の中に 1 点だけ違う色。目の光やボタンは少しならよい)
    maxOnceColors: 4,     // くり返す動きで、1 コマにしか出ない色の数(物のかげから少し見える色はよい。コマごとに色がちがう絵を見つける)
    maxIslands: 0,        // 1 コマの浮いた点(体から離れた 2 点以下のかたまり)
    maxJaggies: 0.2,     // 1 コマの、輪郭の 1 点だけの出っぱり・へこみ ÷ 輪郭の長さ
    maxShiftX: 2,         // ループする動きの、となりのコマとの重心の左右のずれ(px)
    maxShiftTop: 3,       // 同じく頭の上の上下のずれ(px)
    maxAreaChange: 0.3,   // 同じく塗った面積の変わり方(割合)
    footTolerance: 1      // 足の滑りの許す幅(px)
  };
  const key = (d, i) => d[i + 3] < 128 ? -1 : (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];

  function frameStats(img, f) {
    const { x: fx, y: fy, w, h } = f, d = img.data, W = img.w;
    const col = new Int32Array(w * h);
    let area = 0, sx = 0, top = h, bottom = -1, left = w, right = -1, soft = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((fy + y) * W + fx + x) * 4; const a = d[i + 3];
      if (a !== 0 && a !== 255) soft++;
      const k = key(d, i); col[y * w + x] = k;
      if (k >= 0) { area++; sx += x; if (y < top) top = y; if (y > bottom) bottom = y; if (x < left) left = x; if (x > right) right = x; }
    }
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? -1 : col[y * w + x];
    // 孤立した点:まわり 8 つに同じ色がなく、そのうち 6 つ以上が 1 つの別の色(平らな面の中のごみ)
    let orphans = 0; const orphanAt = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = col[y * w + x]; if (k < 0) continue;
      let same = 0; const cnt = {};
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const q = at(x + i, y + j); if (q === k) same++; else if (q >= 0) cnt[q] = (cnt[q] || 0) + 1; }
      if (same) continue;
      let mx = 0; for (const c in cnt) if (cnt[c] > mx) mx = cnt[c];
      if (mx >= 6) { orphans++; orphanAt.push([x, y]); }
    }
    // 浮いた点:つながった不透明のかたまりで、2 点以下のもの
    const seen = new Uint8Array(w * h); let islands = 0, comps = 0;
    for (let s = 0; s < w * h; s++) {
      if (col[s] < 0 || seen[s]) continue;
      let n = 0; const st = [s]; seen[s] = 1;
      while (st.length) { const p = st.pop(); n++; const px = p % w, py = (p / w) | 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const qx = px + i, qy = py + j; if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue; const q = qy * w + qx; if (col[q] >= 0 && !seen[q]) { seen[q] = 1; st.push(q); } } }
      comps++; if (n <= 2) islands++;
    }
    // ジャギー:輪郭の 1 点だけの出っぱり(不透明で、上下左右の 3 つ以上が透明)と、1 点だけのへこみ
    let jag = 0, edge = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = col[y * w + x] >= 0;
      let n = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if ((at(x + i, y + j) >= 0) !== o) n++;
      if (o && n > 0) edge++;
      if (o && n === 3) jag++; else if (!o && n >= 3 && x > 0 && y > 0 && x < w - 1 && y < h - 1) jag++;   // 斜めの細い線(n = 4)は数えない
    }
    // いちばん下の行にある足のかたまり(接地)
    const contacts = [];
    if (bottom >= 0) { let x = 0; while (x < w) { if (at(x, bottom) >= 0) { let x1 = x; while (x1 + 1 < w && at(x1 + 1, bottom) >= 0) x1++; contacts.push({ x0: x, x1, cx: (x + x1) / 2 }); x = x1 + 1; } else x++; } }
    const colors = new Set(); for (let i = 0; i < col.length; i++) if (col[i] >= 0) colors.add(col[i]);
    return { area, cx: area ? sx / area : 0, top, bottom, left, right, soft, orphans, orphanAt, islands, comps, jag, edge, jagRatio: edge ? jag / edge : 0, contacts, colors };
  }

  // sheet: {image, frames:[{name, anim, x, y, w, h}], anims:{名前:{frames:[...], loop, speed}}}
  // 戻り値 {ok, errors:[{check, anim, frame, msg}], stats}
  function checkSheet(sheet, limits) {
    const L = Object.assign({}, LIMITS, limits || {});
    const errors = [], img = sheet.image;
    const err = (check, anim, frame, msg) => errors.push({ check, anim, frame, msg });
    const all = PC.listColors(img);
    let soft = 0; for (let i = 3; i < img.data.length; i += 4) if (img.data[i] !== 0 && img.data[i] !== 255) soft++;
    if (soft) err('alpha', '', '', '半透明の点が ' + soft + ' 個ある(にじみ)。透明か不透明だけにする / ' + soft + ' semi-transparent pixels (blur)');
    if (all.length > L.maxColors) err('colors', '', '', '色数 ' + all.length + ' > ' + L.maxColors + ' / too many colors');
    const st = {}; let maxOrph = 0, maxJag = 0, maxIsl = 0;
    for (const f of sheet.frames) {
      const s = st[f.name] = frameStats(img, f);
      maxOrph = Math.max(maxOrph, s.orphans); maxJag = Math.max(maxJag, s.jagRatio); maxIsl = Math.max(maxIsl, s.islands);
      if (s.area === 0) { err('empty', f.anim, f.name, '空のコマ / empty frame'); continue; }
      if (s.orphans > L.maxOrphans) err('orphans', f.anim, f.name, '孤立した点 ' + s.orphans + ' > ' + L.maxOrphans + ' / orphan pixels');
      if (s.islands > L.maxIslands) err('islands', f.anim, f.name, '体から離れた点 ' + s.islands + ' 個 / stray pixels');
      if (s.jagRatio > L.maxJaggies) err('jaggies', f.anim, f.name, '輪郭の出っぱり・へこみが多い(' + s.jag + ' / 輪郭 ' + s.edge + ' = ' + s.jagRatio.toFixed(2) + ' > ' + L.maxJaggies + ')/ jagged outline');
      if (s.left === 0 || s.top === 0 || s.right === f.w - 1) err('clip', f.anim, f.name, 'コマの端に触れている(切れているかもしれない)/ touches the cell edge');
    }
    const report = {};
    for (const name of Object.keys(sheet.anims)) {
      const A = sheet.anims[name], fr = A.frames.map(n => st[n]).filter(s => s && s.area);
      const n = fr.length; if (n < 2) continue;
      let maxDx = 0, maxDt = 0, maxDa = 0;
      const pairs = A.loop ? n : n - 1;
      for (let i = 0; i < pairs; i++) {
        const a = fr[i], b = fr[(i + 1) % n], fname = A.frames[(i + 1) % n];
        const dx = Math.abs(b.cx - a.cx), dt = Math.abs(b.top - a.top), da = Math.abs(b.area - a.area) / Math.max(a.area, b.area);
        maxDx = Math.max(maxDx, dx); maxDt = Math.max(maxDt, dt); maxDa = Math.max(maxDa, da);
        if (!A.loop) continue;      // 斬る・倒れるなどは大きく動いてよい
        if (dx > L.maxShiftX) err('wobble', name, fname, '重心が左右に ' + dx.toFixed(1) + 'px ずれる(> ' + L.maxShiftX + ')/ horizontal jump between frames');
        if (dt > L.maxShiftTop) err('wobble', name, fname, '頭の上が ' + dt + 'px 動く(> ' + L.maxShiftTop + ')/ vertical jump between frames');
        if (da > L.maxAreaChange) err('wobble', name, fname, '面積が ' + Math.round(da * 100) + '% 変わる / area changes too much');
      }
      // 地面の線:ループする動きは、いちばん下の行がそろっている
      if (A.loop && !A.float) { const bs = fr.map(s => s.bottom); if (Math.max(...bs) !== Math.min(...bs)) err('ground', name, '', '足元の高さがコマでちがう(' + bs.join(',') + ')/ feet baseline differs between frames'); }
      // 1 コマだけに出る色(色のちらつき)
      if (A.loop) { const cnt = new Map(); fr.forEach(s => s.colors.forEach(c => cnt.set(c, (cnt.get(c) || 0) + 1))); let once = 0; cnt.forEach(v => { if (v === 1) once++; }); if (once > L.maxOnceColors) err('flicker', name, '', '1 コマにしか出ない色が ' + once + ' 色 / colors that appear in only one frame'); }
      // 足の滑り:speed(1 コマに進む px)がある動きだけ。接地している足は、毎コマ speed だけ後ろへ動くはず
      let slide = 0;
      if (A.speed) {
        for (let i = 0; i < pairs; i++) {
          const a = fr[i], b = fr[(i + 1) % n];
          for (const c of a.contacts) {
            let best = null;
            for (const d of b.contacts) { const dx = d.cx - c.cx; if (dx >= -(A.speed + 4) && dx <= 4 && (!best || Math.abs(dx + A.speed) < Math.abs(best + A.speed))) best = dx; }
            if (best === null) continue;      // 足が上がった
            const off = Math.abs(best + A.speed); slide = Math.max(slide, off);
            if (off > L.footTolerance) err('footslide', name, A.frames[(i + 1) % n], '接地した足が ' + best + 'px 動いた(' + (-A.speed) + 'px のはず)/ planted foot moved ' + best + 'px, expected ' + (-A.speed));
          }
        }
      }
      report[name] = { frames: n, maxShiftX: +maxDx.toFixed(2), maxShiftTop: maxDt, maxAreaChange: +maxDa.toFixed(2), footSlide: A.speed ? slide : null };
    }
    return { ok: errors.length === 0, errors, stats: { colors: all.length, softAlpha: soft, maxOrphans: maxOrph, maxIslands: maxIsl, maxJaggies: +maxJag.toFixed(3), anims: report } };
  }
  // 絵 1 枚だけの点検(変換した絵など)
  function checkImage(img, limits) {
    const r = checkSheet({ image: img, frames: [{ name: 'image', anim: 'image', x: 0, y: 0, w: img.w, h: img.h }], anims: { image: { frames: ['image'], loop: false } } }, Object.assign({ maxOrphans: Math.max(8, Math.round(img.w * img.h / 200)) }, limits || {}));
    r.errors = r.errors.filter(e => e.check !== 'clip'); r.ok = r.errors.length === 0;   // 1 枚の絵は端まで使ってよい
    return r;
  }
  // アトラスの JSON(toAtlasJSON の形)から、点検用のシートに戻す
  function sheetFromAtlas(img, json) {
    const frames = [], anims = {}; const meta = json.meta || {};
    const arr = Array.isArray(json.frames) ? json.frames : Object.keys(json.frames).map(k => Object.assign({ filename: k }, json.frames[k]));
    arr.forEach(f => frames.push({ name: f.filename, anim: '', x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h }));
    if (meta.anims) { for (const n of Object.keys(meta.anims)) { anims[n] = meta.anims[n]; meta.anims[n].frames.forEach(fn => { const f = frames.find(q => q.name === fn); if (f) f.anim = n; }); } }
    else if (meta.frameTags) meta.frameTags.forEach(t => { anims[t.name] = { loop: true, frames: frames.slice(t.from, t.to + 1).map(f => f.name) }; frames.slice(t.from, t.to + 1).forEach(f => { f.anim = t.name; }); });
    return { image: img, frames, anims };
  }
  Object.assign(PC, { checkSheet, checkImage, sheetFromAtlas, frameStats, CHECK_LIMITS: LIMITS });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
