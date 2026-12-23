// pixel-character-maker / head.js — 頭(顔・目・髪・耳・角・帽子)。2 頭身と 3 頭身で同じ頭を使う。
// Head parts: face, eyes, hair, ears, horns, hats. Shared by the chibi and the side-view body.
// 頭の座標:頭の骨の左上が (0,0)、幅 16・高さ 14。view は 'front' | 'side'(右向き)| 'back'。
(function (root) {
  'use strict';
  const PC = root.PixelChar; const Grid = PC.Grid;
  const HW = 44, HH = 48, HOX = 14, HOY = 16; // 頭用のグリッドと原点 / head grid and origin

  const SK = [[4, 11], [2, 13], [1, 14], [0, 15], [0, 15], [0, 15], [0, 15], [0, 15], [0, 15], [0, 15], [0, 15], [1, 14], [2, 13], [4, 11]];

  // ---- 髪型 / hair styles -------------------------------------------------
  // bangs: 前髪(正面の x=1..14 の長さ)  side: 横の髪が下がる長さ  back: 後ろ髪 0 襟足 / 1 ボブ / 2 肩 / 3 腰
  // top: 頭の上の飾り  tail: 結んだ髪  vol: 1 でふくらむ
  const BANGS = {
    none:     [2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2],
    short:    [3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 3],
    straight: [5, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 5],
    parted:   [5, 4, 3, 2, 2, 1, 0, 0, 1, 2, 2, 3, 4, 5],
    swept:    [5, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 2, 3, 5],
    spiky:    [4, 2, 3, 1, 3, 2, 3, 1, 3, 2, 3, 1, 2, 4],
    choppy:   [4, 3, 3, 2, 3, 3, 2, 3, 3, 2, 3, 3, 3, 4],
    cover:    [6, 6, 6, 6, 5, 5, 4, 2, 2, 2, 2, 3, 4, 5],
    m:        [5, 3, 2, 2, 3, 3, 1, 1, 3, 3, 2, 2, 3, 5]
  };
  const HAIR_STYLES = {
    short:     { bangs: 'short', side: 3, back: 0 },
    spiky:     { bangs: 'spiky', side: 3, back: 0, top: 'spikes' },
    messy:     { bangs: 'choppy', side: 4, back: 0, top: 'ahoge', vol: 1 },
    bob:       { bangs: 'straight', side: 8, back: 1 },
    hime:      { bangs: 'straight', side: 10, back: 3 },
    long:      { bangs: 'parted', side: 6, back: 3 },
    wavy:      { bangs: 'swept', side: 7, back: 2, vol: 1 },
    medium:    { bangs: 'm', side: 6, back: 2 },
    ponytail:  { bangs: 'swept', side: 5, back: 0, tail: 'pony' },
    twintail:  { bangs: 'straight', side: 5, back: 0, tail: 'twin' },
    braid:     { bangs: 'parted', side: 5, back: 0, tail: 'braid' },
    lowtail:   { bangs: 'parted', side: 6, back: 0, tail: 'low' },
    bun:       { bangs: 'swept', side: 4, back: 0, top: 'bun' },
    odango:    { bangs: 'straight', side: 5, back: 0, top: 'buns' },
    topknot:   { bangs: 'none', side: 4, back: 0, top: 'topknot' },
    mohawk:    { bangs: 'none', side: 0, back: 0, top: 'mohawk', shaved: 1 },
    afro:      { bangs: 'short', side: 4, back: 0, top: 'afro' },
    cover:     { bangs: 'cover', side: 6, back: 1 },
    slick:     { bangs: 'none', side: 3, back: 0 },
    bald:      { bald: 1 }
  };
  function hairOf(spec) {
    let h = spec.hair;
    if (!h) h = 'short';
    if (typeof h === 'string') h = HAIR_STYLES[h] || HAIR_STYLES.short;
    else if (h.style) h = Object.assign({}, HAIR_STYLES[h.style] || {}, h);
    const b = Array.isArray(h.bangs) ? h.bangs : (BANGS[h.bangs] || BANGS.short);
    return Object.assign({ side: 3, back: 0, top: 'none', tail: 'none', vol: 0 }, h, { bangs: b });
  }

  // ---- 目 / eyes ----------------------------------------------------------
  // 左目(画面の左)の絵。右目は左右を反転して置く。K 線 / E 目の色 / e 目の光 / W 白 / D 目の影
  const EYES = {
    round:  ['KK', 'WE', 'Ee'],
    big:    ['KK', 'WE', 'EE'],
    dot:    ['..', 'KK', 'KK'],
    small:  ['..', 'K.', 'K.'],
    sharp:  ['K.', 'KK', 'EW'],
    gentle: ['.K', 'KK', 'WE'],
    sleepy: ['..', 'KK', 'Ee'],
    closed: ['..', '.K', 'K.'],
    happy:  ['..', '.KK.', 'K..K'],
    cross:  ['K.', '.K', 'K.'],
    hollow: ['KK', 'KK', '.K'],
    glow:   ['..', 'ee', 'EE'],
    line:   ['..', '..', 'KK']
  };
  const EKEY = { K: ['ink', 0], E: ['eye', 2], e: ['eye', 3], D: ['eye', 1], W: ['white', 2] };
  function putEye(g, x, y, style, mirror) {
    const art = EYES[style] || EYES.round;
    const w = art[1].length;
    for (let j = 0; j < art.length; j++) for (let i = 0; i < art[j].length; i++) {
      const k = EKEY[art[j][i]]; if (!k) continue;
      const xx = mirror ? x + (w - 1 - i) - (w - 2) : x + i - (w === 4 ? 1 : 0);
      g.px(xx, y + j, k[0], k[1]);
    }
  }

  // ---- 頭を描く / draw the head ------------------------------------------
  // 戻り値 {back, front}:back は体の後ろ、front は体の手前に重ねる。
  // opt.eyes で目を上書き(ダメージの「><」など)、opt.lag = [x, y] で垂れた髪を遅らせる。
  function drawHead(spec, view, opt) {
    opt = opt || {};
    const back = new Grid(HW, HH).at(HOX, HOY), g = new Grid(HW, HH).at(HOX, HOY);
    const hair = hairOf(spec), sp = PC.speciesOf ? PC.speciesOf(spec) : {};
    const lag = opt.lag || [0, 0];
    const eyes = opt.eyes || spec.eyes || sp.eyes || 'round';
    const hat = PC.HATS && PC.HATS[spec.hat];
    const hideHair = hat && hat.hidesHair;

    // 後ろ髪・耳の後ろ側など(体の後ろ)
    if (!hair.bald && hideHair !== 'all') hairBack(back, hair, view, lag);
    if (PC.drawHeadExtras) PC.drawHeadExtras(back, g, spec, sp, view, 'back', opt);

    // 顔
    g.begin('face', { nosep: 1 });
    g.rows(0, 0, SK, 'skin');
    if (view !== 'back') face(g, spec, sp, view, eyes, opt);
    if (PC.drawHeadExtras) PC.drawHeadExtras(back, g, spec, sp, view, 'face', opt);

    // 髪
    if (!hair.bald) hairFront(g, hair, view, lag, !!hat, hideHair, sp);
    else if (view === 'back') { /* 何もなし */ }
    if (PC.drawHeadExtras) PC.drawHeadExtras(back, g, spec, sp, view, 'ears', opt);
    if (hat) hat.draw(g, back, spec, view, opt);
    if (PC.drawHeadExtras) PC.drawHeadExtras(back, g, spec, sp, view, 'top', opt);
    return { back, front: g, ox: HOX, oy: HOY };
  }

  function face(g, spec, sp, view, eyes, opt) {
    const age = spec.age || 'adult';
    if (sp.noface) return;
    if (view === 'front') {
      if (eyes === 'screen') { g.rows(0, 5, [[3, 12], [2, 13], [2, 13], [2, 13], [2, 13], [2, 13], [3, 12]], 'ink', 0); g.rect(4, 7, 2, 3, 'eye', 3); g.rect(10, 7, 2, 3, 'eye', 3); g.px(7, 10, 'eye', 2); g.px(8, 10, 'eye', 2); }
      else if (eyes === 'visor') { g.rect(3, 7, 10, 3, 'ink', 0); g.hline(4, 11, 8, 'eye', 2); g.px(4, 8, 'eye', 3); g.px(5, 8, 'eye', 3); }
      else if (eyes === 'cyclops') { g.rect(6, 6, 4, 4, 'white', 2); g.rect(7, 7, 2, 2, 'eye', 2); g.px(7, 7, 'ink', 0); g.hline(6, 9, 5, 'ink', 0); }
      else if (eyes === 'shades') { g.rect(3, 7, 4, 3, 'ink', 0); g.rect(9, 7, 4, 3, 'ink', 0); g.hline(7, 8, 7, 'ink', 0); g.px(4, 8, 'white', 1); g.px(10, 8, 'white', 1); }
      else { putEye(g, 4, 7, eyes, false); putEye(g, 10, 7, eyes, true); }
      if (!sp.noblush && eyes !== 'visor' && eyes !== 'screen') { g.px(3, 10, 'skin', 1); g.px(12, 10, 'skin', 1); }
      if (opt.mouth === 'open') g.rect(7, 11, 2, 2, 'skin', 0);
      else if (!sp.nomouth) { g.px(7, 11, 'skin', 0); g.px(8, 11, 'skin', 0); }
      if (age === 'elder' && !sp.nobrow) { g.hline(3, 6, 6, 'hair', 2); g.hline(9, 12, 6, 'hair', 2); }
      if (spec.beard || age === 'elder' && spec.beard !== false && !sp.nobeard && spec.gender !== 'f') beard(g, spec, view);
    } else if (view === 'side') {
      if (eyes === 'screen') { g.rows(0, 5, [[9, 14], [8, 15], [8, 15], [8, 15], [8, 15], [8, 15], [9, 14]], 'ink', 0); g.rect(12, 7, 2, 3, 'eye', 3); g.px(14, 10, 'eye', 2); }
      else if (eyes === 'visor') { g.rect(9, 7, 7, 3, 'ink', 0); g.hline(10, 15, 8, 'eye', 2); g.px(14, 8, 'eye', 3); }
      else if (eyes === 'cyclops') { g.rect(11, 6, 4, 4, 'white', 2); g.rect(13, 7, 2, 2, 'eye', 2); g.hline(11, 14, 5, 'ink', 0); }
      else if (eyes === 'shades') { g.rect(10, 7, 5, 3, 'ink', 0); g.hline(6, 10, 7, 'ink', 0); g.px(12, 8, 'white', 1); }
      else if (eyes === 'happy') { g.px(11, 9, 'ink', 0); g.px(12, 8, 'ink', 0); g.px(13, 8, 'ink', 0); g.px(14, 9, 'ink', 0); }
      else putEye(g, 12, 7, eyes, true);
      if (!sp.noblush && eyes !== 'visor' && eyes !== 'screen') g.px(11, 10, 'skin', 1);
      if (opt.mouth === 'open') g.rect(13, 11, 2, 2, 'skin', 0);
      else if (!sp.nomouth) g.px(14, 11, 'skin', 0);
      if (age === 'elder' && !sp.nobrow) g.hline(11, 14, 6, 'hair', 2);
      if (spec.beard || age === 'elder' && spec.beard !== false && !sp.nobeard && spec.gender !== 'f') beard(g, spec, view);
    }
  }
  function beard(g, spec, view) {
    g.begin('beard', { edge: 1, nocast: 1 });
    const kind = spec.beard === true || !spec.beard ? 'full' : spec.beard;
    if (view === 'front') {
      if (kind === 'mustache') { g.hline(5, 10, 10, 'hair', 2); g.px(4, 11, 'hair', 2); g.px(11, 11, 'hair', 2); }
      else if (kind === 'goatee') { g.rect(6, 12, 4, 2, 'hair', 2); g.rect(7, 14, 2, 1, 'hair', 2); }
      else { g.rows(0, 10, [[2, 13], [1, 14], [2, 13], [3, 12], [4, 11], [6, 9]], 'hair', 2); g.hline(6, 9, 10, 'skin', 2); g.px(7, 11, 'skin', 0); g.px(8, 11, 'skin', 0); }
    } else if (view === 'side') {
      if (kind === 'mustache') { g.hline(12, 16, 10, 'hair', 2); }
      else if (kind === 'goatee') { g.rect(12, 12, 3, 3, 'hair', 2); }
      else g.rows(0, 10, [[8, 15], [8, 15], [8, 15], [9, 15], [10, 14], [11, 13]], 'hair', 2);
    }
  }

  // 垂れる所の x のずれ(下ほど大きく遅れる)
  function sway(lag, y, y0) { const t = Math.max(0, y - y0); return Math.round(lag[0] * Math.min(1, t / 6)); }

  function hairBack(b, hair, view, lag) {
    b.begin('hairback', { flat: 1 });
    const len = hair.back;
    const endY = [0, 13, 17, 24][len] || 0;
    if (view === 'front' && len >= 1) {
      for (let y = 5; y <= endY + lag[1]; y++) {
        const dx = sway(lag, y, 12);
        let l = -1, r = 16;
        if (len === 1) { if (y < 8) { l = 0; r = 15; } if (y === endY) { l = 0; r = 15; } }
        else { if (y > endY - 1) { l = 2; r = 13; } else if (y > endY - 2) { l = 1; r = 14; } else if (y > 12) { l = 0; r = 15; } if (y < 7) { l = 0; r = 15; } }
        b.hline(l + dx, r + dx, y, 'hair', 1);
      }
    } else if (view === 'side' && len >= 2) {
      for (let y = 11; y <= endY + lag[1]; y++) {
        const dx = sway(lag, y, 12);
        let l = -1, r = 6;
        if (y > endY - 1) { l = 1; r = 5; } else if (y > endY - 3) { l = 0; r = 6; }
        if (y > 15) r = 5;
        b.hline(l + dx, r + dx, y, 'hair', y > endY - 2 ? 1 : 2);
      }
      for (let y = 12; y <= endY + lag[1] - 1; y++) b.tone(-1 + sway(lag, y, 12) + (y > endY - 3 ? 1 : 0), y, 1);
    }
    // 結んだ髪(横向きのポニーテールなど、体の後ろに回るもの)
    if (hair.tail === 'twin' && view === 'side') {
      // 奥側のツインテール
      for (let y = 4; y <= 15 + lag[1]; y++) { const dx = sway(lag, y, 6); b.hline(-3 + dx, -1 + dx, y, 'hair', 1); }
    }
  }

  function hairFront(g, hair, view, lag, hasHat, hideHair, sp) {
    const len = hair.back, side = hair.side, vol = hair.vol ? 1 : 0;
    const endY = [10, 13, 17, 24][len];
    g.begin('hair', { edge: 1, nocast: 1 });
    if (hideHair === 'all') return;   // かぶとなど:髪を全部かくす
    if (view === 'front') {
      if (hair.shaved) { /* 剃り上げ:頭のてっぺんだけ */ }
      else {
        if (vol) { g.hline(5, 10, -1, 'hair'); g.hline(3, 12, 0, 'hair'); g.hline(1, 14, 1, 'hair'); g.hline(0, 15, 2, 'hair'); g.hline(-1, 16, 3, 'hair'); }
        else g.rows(0, 0, SK.slice(0, 4), 'hair');
        // 横の髪
        for (let y = 4; y <= 4 + side; y++) {
          const yy = Math.min(y, 30), dx = y > 13 ? sway(lag, y, 12) : 0;
          const inner = y <= 4 + side - 2 && side >= 5 ? 1 : 0;
          const skl = y <= 13 ? SK[y][0] : 1, skr = y <= 13 ? SK[y][1] : 14;
          g.hline(Math.min(skl, 0) - vol + dx, Math.max(skl, 0) + inner + dx, yy, 'hair');
          g.hline(Math.min(skr, 15) - inner + dx, Math.max(skr, 15) + vol + dx, yy, 'hair');
        }
        for (let i = 0; i < 14; i++) if (hair.bangs[i] > 0) g.vline(1 + i, 4, 3 + hair.bangs[i], 'hair');
        // つや
        if (!hasHat) { g.tone(3, 2, 3, 'hair'); g.tone(4, 2, 3, 'hair'); g.tone(5, 1, 3, 'hair'); g.tone(6, 1, 3, 'hair'); g.tone(9, 1, 3, 'hair'); g.tone(10, 1, 3, 'hair'); g.tone(11, 2, 3, 'hair'); }
      }
    } else if (view === 'side') {
      if (!hair.shaved) {
        if (vol) { g.hline(4, 10, -1, 'hair'); g.hline(2, 12, 0, 'hair'); g.hline(0, 14, 1, 'hair'); g.hline(-1, 15, 2, 'hair'); g.hline(-1, 15, 3, 'hair'); }
        else g.rows(0, 0, SK.slice(0, 4), 'hair');
        const nape = Math.min(endY, 13);
        for (let y = 4; y <= nape; y++) g.hline(SK[y][0] - (vol && y < 10 ? 1 : 0), y <= 4 + side ? 8 : (y <= 10 ? 5 : 4), y, 'hair');
        if (len >= 2) for (let y = 11; y <= 13; y++) g.hline(-1, 4, y, 'hair');
        for (let x = 9; x <= 15; x++) { const n = hair.bangs[7 + (15 - x)]; if (n > 0) g.vline(x, 4, 3 + n, 'hair'); }
        if (side < 6 && !sp.noear) { g.begin('ear', { nosep: 1 }); g.rect(6, 7, 2, 3, 'skin', 2); g.px(6, 8, 'skin', 1); g.begin('hair2', { edge: 1, nocast: 1 }); }
        if (!hasHat) { for (const x of [4, 5, 6, 9, 10]) g.tone(x, 1, 3, 'hair'); g.tone(3, 2, 3, 'hair'); g.tone(11, 2, 3, 'hair'); }
      }
    } else { // back
      if (!hair.shaved) {
        if (vol) { g.hline(5, 10, -1, 'hair'); g.hline(3, 12, 0, 'hair'); g.hline(1, 14, 1, 'hair'); g.hline(0, 15, 2, 'hair'); for (let y = 3; y <= 9; y++) g.hline(-1, 16, y, 'hair'); }
        for (let y = 0; y <= Math.min(endY, 13); y++) g.hline(SK[y][0], SK[y][1], y, 'hair');
        for (let y = 14; y <= endY + lag[1]; y++) {
          const dx = sway(lag, y, 12); let l = 0, r = 15;
          if (len === 1) { l = 1; r = 14; } else if (y > endY - 1) { l = 2; r = 13; } else if (y > endY - 3) { l = 1; r = 14; }
          g.hline(l + dx, r + dx, y, 'hair');
        }
        if (len === 1) { g.hline(-1, 16, 10, 'hair'); g.hline(-1, 16, 11, 'hair'); g.hline(0, 15, 12, 'hair'); }
        if (len >= 2) for (let y = 8; y <= endY - 3; y++) { g.px(-1 + sway(lag, y, 12), y, 'hair'); g.px(16 + sway(lag, y, 12), y, 'hair'); }
        if (!hasHat) { for (const x of [4, 5, 6, 7, 9, 10, 11]) g.tone(x, 2, 3, 'hair'); }
        // 髪の流れの線
        if (len >= 2) for (let y = 9; y <= endY - 2; y += 1) { if (y % 3 !== 0) { g.tone(5 + sway(lag, y, 12), y, 1, 'hair'); g.tone(10 + sway(lag, y, 12), y, 1, 'hair'); } }
      }
    }
    hairTop(g, hair, view, hasHat);
    hairTail(g, hair, view, lag);
  }

  function hairTop(g, hair, view, hasHat) {
    const t = hair.top;
    if (!t || t === 'none' || hasHat && t !== 'afro') return;
    g.begin('hairtop', { edge: 1, nocast: 1 });
    if (t === 'ahoge') {
      if (view === 'side') { g.px(6, -2, 'hair'); g.px(7, -3, 'hair'); g.px(8, -3, 'hair'); g.px(9, -2, 'hair'); }
      else { g.px(7, -2, 'hair'); g.px(8, -3, 'hair'); g.px(9, -3, 'hair'); g.px(10, -2, 'hair'); }
    } else if (t === 'spikes') {
      // 大きな房を 3 つ、後ろへ流す(小さなとげを並べると王冠に見える)
      g.begin('hairspike', { nocast: 1, nosep: 1 });
      if (view === 'side') { g.art(-1, -3, ['....KK...........', '..KKKKK...KK.....', '.KKKKKKKKKKKK.K..', '..KKKKKKKKKKKKK..', '.KKKKKKKKKKKKKKK.'], { K: ['hair', 2] }); g.art(-2, 5, ['KK', '.K'], { K: ['hair', 2] }); g.tone(4, -2, 3, 'hair'); g.tone(5, -2, 3, 'hair'); g.tone(10, -1, 3, 'hair'); }
      else { g.art(0, -3, ['.....KK.........', '..K.KKKK...KK...', '.KKKKKKKK.KKKK..', '..KKKKKKKKKKKKK.', '.KKKKKKKKKKKKKK.'], { K: ['hair', 2] }); g.art(-2, 4, ['.K', 'KK'], { K: ['hair', 2] }); g.art(16, 4, ['K.', 'KK'], { K: ['hair', 2] }); g.tone(5, -2, 3, 'hair'); g.tone(6, -2, 3, 'hair'); g.tone(11, -1, 3, 'hair'); }
    } else if (t === 'bun') {
      if (view === 'side') { g.ell(2, -0.5, 2.6, 2.2, 'hair'); g.tone(1, -2, 3); g.tone(2, -2, 3); }
      else { g.ell(7.5, -1.6, 2.8, 2.0, 'hair'); g.tone(6, -3, 3); g.tone(7, -3, 3); }
    } else if (t === 'buns') {
      if (view === 'side') { g.ell(5.5, -0.5, 2.6, 2.3, 'hair'); g.tone(5, -2, 3); g.tone(6, -2, 3); }
      else { g.ell(1.5, 0, 2.5, 2.3, 'hair'); g.ell(13.5, 0, 2.5, 2.3, 'hair'); g.tone(1, -2, 3); g.tone(13, -2, 3); }
    } else if (t === 'topknot') {
      if (view === 'side') { g.rect(4, -1, 3, 1, 'hair'); g.rect(2, -3, 3, 2, 'hair'); g.px(5, -2, 'white', 2); }
      else if (view === 'front') { g.rect(7, -1, 2, 1, 'white', 2); g.rect(6, -3, 4, 2, 'hair'); }
      else { g.rect(7, -1, 2, 1, 'white', 2); g.rect(6, -3, 4, 2, 'hair'); }
    } else if (t === 'mohawk') {
      if (view === 'side') { g.art(2, -4, ['..KKKKKK....', '.KKKKKKKKK..', 'KKKKKKKKKKK.', 'KKKKKKKKKKKK'], { K: ['hair', 2] }); g.rect(3, 0, 10, 2, 'hair'); for (const x of [4, 6, 8, 10]) g.tone(x, -3, 3); }
      else { g.rect(7, -4, 2, 7, 'hair'); g.rect(6, -2, 4, 4, 'hair'); g.tone(7, -4, 3); g.tone(7, -3, 3); }
    } else if (t === 'afro') {
      if (view === 'side') { g.ell(6.5, 2.5, 9.6, 7.2, 'hair'); }
      else g.ell(7.5, 2.5, 10.2, 7.2, 'hair');
      if (view !== 'back') {
        // 顔の所を空け直す
        g.begin('face2', { nosep: 1 });
      }
    }
  }

  function hairTail(g, hair, view, lag) {
    const t = hair.tail;
    if (!t || t === 'none') return;
    g.begin('hairtail', { edge: 1, nocast: 1, softsep: 1 });
    const lx = lag[0], ly = lag[1];
    if (t === 'pony') {
      if (view === 'side') {
        g.px(0, 3, 'red', 2); g.px(0, 4, 'red', 2);
        const pts = [[-1, 3], [-2, 3], [-3, 4], [-4, 5], [-4, 6], [-4, 7], [-4, 8], [-3, 9], [-3, 10], [-3, 11]];
        pts.forEach((p, i) => { const dx = Math.round(lx * i / 9), dy = Math.round(ly * i / 9); g.rect(p[0] + dx - (i > 1 && i < 8 ? 1 : 0), p[1] + dy, i > 1 && i < 8 ? 3 : 2, 1, 'hair'); });
        g.tone(-3 + Math.round(lx * 0.3), 5, 3);
      } else if (view === 'back') {
        g.rect(7, 2, 2, 1, 'red', 2);
        for (let y = 3; y <= 13 + ly; y++) { const dx = sway(lag, y, 4); const wd = y < 5 ? 2 : (y > 11 + ly ? 2 : 4); g.hline(8 - wd / 2 + dx, 7 + wd / 2 + dx, y, 'hair'); }
        g.tone(7, 5, 3); g.tone(7, 6, 3);
      } else { // front: 頭の右上に少しだけ見える
        g.rect(13, -1, 3, 2, 'hair'); g.rect(15, 0, 2, 4, 'hair'); g.px(16 + Math.round(lx / 2), 4, 'hair');
      }
    } else if (t === 'twin') {
      if (view === 'front' || view === 'back') {
        for (const s of [0, 1]) {
          const bx = s ? 16 : -3;
          g.px(s ? 15 : 0, 3, 'red', 2); g.px(s ? 15 : 0, 4, 'red', 2);
          for (let y = 3; y <= 15 + ly; y++) {
            const dx = sway(lag, y, 5) + (s ? 1 : -1) * (y > 8 && y < 14 ? 1 : 0);
            const wd = y < 4 ? 2 : (y > 13 + ly ? 2 : 3);
            g.hline(bx + dx + (s ? 0 : 3 - wd), bx + dx + (s ? wd - 1 : 2), y, 'hair');
          }
          g.tone(bx + 1, 6, 3); g.tone(bx + 1, 7, 3);
        }
      } else {
        g.px(3, 3, 'red', 2); g.px(3, 4, 'red', 2);
        for (let y = 4; y <= 15 + ly; y++) { const dx = sway(lag, y, 6); const wd = y > 13 + ly ? 2 : 3; g.hline(1 + dx, 1 + wd - 1 + dx, y, 'hair'); }
        g.tone(2, 7, 3); g.tone(2, 8, 3);
      }
    } else if (t === 'braid') {
      const col = view === 'side' ? 0 : (view === 'back' ? 7 : 13);
      const y0 = view === 'front' ? 12 : 9;
      for (let y = y0; y <= 21 + ly; y++) { const dx = sway(lag, y, 12); g.rect(col + dx, y, 2, 1, 'hair', (y % 3 === 0) ? 1 : 2); }
      g.rect(col + sway(lag, 22, 12), 22 + ly, 2, 1, 'red', 2);
    } else if (t === 'low') {
      if (view === 'side') { g.px(2, 11, 'white', 2); g.px(2, 12, 'white', 2); for (let y = 12; y <= 20 + ly; y++) { const dx = sway(lag, y, 12); g.rect(-1 + dx + (y < 14 ? 1 : 0), y, 2, 1, 'hair'); } }
      else if (view === 'back') { g.rect(7, 11, 2, 2, 'white', 2); for (let y = 13; y <= 21 + ly; y++) { const dx = sway(lag, y, 12); g.rect(7 + dx, y, 2, 1, 'hair'); } g.px(6, 14, 'hair'); g.px(9, 14, 'hair'); g.px(6, 15, 'hair'); g.px(9, 15, 'hair'); }
    }
  }

  Object.assign(PC, { drawHead, HAIR_STYLES, BANGS, EYES, hairOf, HEAD: { W: HW, H: HH, OX: HOX, OY: HOY, SK } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
