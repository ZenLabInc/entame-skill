// pixel-character-maker / chibi.js — 日本の RPG 風の 2 頭身(32x32、歩き 4 方向 × 4 コマ)
// Two-heads-tall JRPG style character: 32x32 cell, walk cycle in 4 directions x 4 frames.
(function (root) {
  'use strict';
  const PC = root.PixelChar; const Grid = PC.Grid;
  const CW = 48, CH = 48, BX = 8, BY = 16, HEAD_X = 8, HEAD_Y = 4;   // 絵は 32x32 の座標で描き、コマの中で (8,16) ずらす(帽子と持ち物の余白)
  const DIRS = ['down', 'left', 'right', 'up'];

  // 歩きの 4 コマ:0 立ち、1 左足(画面の左)を出す、2 立ち、3 右足を出す
  function walkPose(frame) {
    const f = ((frame % 4) + 4) % 4;
    return { step: f === 1 ? -1 : (f === 3 ? 1 : 0), bob: f % 2 === 1 ? 1 : 0, f };
  }

  // 1 コマを描く。戻り値は Grid(影と輪郭まで付けたもの)
  function drawChibi(spec, dir, frame, opt) {
    opt = opt || {};
    spec = PC.normalize(spec);
    const g = new Grid(CW, CH).base(BX, BY);
    const pose = opt.pose || walkPose(frame);
    const view = dir === 'down' ? 'front' : (dir === 'up' ? 'back' : 'side');
    const o = PC.outfitOf(spec), sp = PC.speciesOf(spec);
    const small = spec.age === 'child' ? 1 : 0;       // 子どもは体を 1 段小さく
    const by = pose.bob + small;                        // 上半身の上下
    const hy = HEAD_Y + by + (small ? 1 : 0) - small;   // 頭の上
    const lag = [0, pose.bob ? -1 : 0];
    const head = PC.drawHead(spec, view, { lag: [view === 'side' ? -pose.bob : 0, lag[1]], eyes: opt.eyes, mouth: opt.mouth });
    const ctx = { g, spec, o, sp, pose, view, by, small, dir };

    // 体の後ろに回るもの
    if (view !== 'back') PC.drawBackItems(ctx, 'chibi', 'behind');
    g.at(0, 0); g.blit(head.back, HEAD_X - head.ox, hy - head.oy);
    if (view === 'side') chibiSide(ctx); else chibiFrontBack(ctx);
    g.at(0, 0);
    if (view === 'back') PC.drawBackItems(ctx, 'chibi', 'front');
    if (view === 'front') PC.drawBackItems(ctx, 'chibi', 'front-bag');
    g.at(0, 0);
    chibiHeld(ctx, 'mid');
    g.blit(head.front, HEAD_X - head.ox, hy - head.oy);
    g.at(0, 0);
    chibiHeld(ctx, 'front');
    if (dir === 'left') g.flipX();
    g.shade(); g.outline(spec.outline || 'ink');
    return g;
  }

  // ---- 正面と後ろ / front and back ---------------------------------------
  function chibiFrontBack(c) {
    const { g, o, sp, pose, view, by, small } = c;
    const back = view === 'back';
    const st = pose.step;                // -1: 画面左の足を出す、1: 右の足
    const ty = 18 + by, th = 7 - small;  // 胴の上と高さ
    const legTop = ty + th;              // 脚の始まり
    const ground = 30;
    const skin = sp.bodyMat || 'skin';
    const legless = sp.legless;

    // 脚と靴
    if (!legless) {
      for (const s of [-1, 1]) {
        const lifted = st === s ? 1 : 0;
        const x0 = s < 0 ? 12 : 17;
        const bottom = ground - lifted;
        g.begin('leg' + s, { nosep: 0 });
        const legMat = (o.bottom === 'pants' || o.bottom === 'hakama') ? o.bmat : (o.legMat || skin);
        g.rect(x0, legTop - 1, 3, bottom - 2 - (legTop - 1) + 1, legMat);
        shoe(g, o, sp, x0 - (s < 0 ? 1 : 0), bottom - 1, 4, s, 'front', skin);
      }
    } else {
      g.begin('tail', {});
      g.rows(0, legTop, [[12, 19], [12, 19], [13, 19], [14, 18], [15, 18], [16, 17 + (st ? 1 : 0)]], o.top);
    }
    // 下半身の服
    lowerFront(c, ty, th, legTop, ground, back);
    // 胴
    g.begin('torso', { rim: 0 });
    g.rect(12, ty, 8, th, o.top);
    if (o.belly) g.rect(13, ty + 2, 6, th - 3, o.belly);
    // 服の細部
    if (!back) topDetailFront(c, ty, th); else topDetailBack(c, ty, th);
    // 腕
    for (const s of [-1, 1]) {
      const swing = st === 0 ? 0 : (st === s ? -1 : 1);   // 出した足と同じ側の腕は後ろ(短く見える)
      const x0 = s < 0 ? 10 : 20;
      arm(g, o, skin, x0, ty + (swing < 0 ? 0 : 0), 6 - small + (swing > 0 ? 0 : (swing < 0 ? -1 : 0)), s);
    }
    if (o.cape && back) cape(c, ty, th, ground);
  }

  function arm(g, o, skin, x, y, len, s) {
    g.begin('arm' + s, {});
    const sl = o.sleeve;
    const slLen = sl === 'none' ? 0 : (sl === 'short' ? 2 : len - 2);
    const smat = o.sleeveMat || o.top;
    g.rect(x, y, 2, len, o.glove || skin);
    if (slLen > 0) g.rect(x, y, 2, slLen, smat);
    if (sl === 'wide') { g.rect(s < 0 ? x - 1 : x, y + 1, 3, len - 2, smat); if (o.sleeveTrim) g.hline(s < 0 ? x - 1 : x, s < 0 ? x + 1 : x + 2, y + len - 2, o.sleeveTrim); }
    if (o.pauldron) { g.begin('pauldron', { rim: 1 }); g.rect(s < 0 ? x - 1 : x, y - 1, 3, 3, o.pauldron); }
    if (o.cuff && slLen > 0) g.hline(x, x + 1, y + slLen - 1, o.cuff);
  }

  function shoe(g, o, sp, x, y, w, s, view, skin) {
    // y は靴の上の行。2 行ぶん
    const k = o.shoeKind || 'shoe', m = o.shoes;
    if (m === 'bare' || k === 'bare') { g.rect(x + (view === 'front' ? (s < 0 ? 1 : 0) : 0), y, 3, 2, skin); return; }
    if (k === 'geta' || k === 'sandal') {
      g.rect(x + (view === 'front' ? (s < 0 ? 1 : 0) : 0), y, 3, 1, o.sock || skin);
      g.hline(x, x + w - 1, y + 1, m);
      return;
    }
    if (k === 'boot') g.rect(x + (view === 'front' ? (s < 0 ? 1 : 0) : 0), y - 2, 3, 2, m);
    g.rect(x, y, w, 2, m);
  }

  function lowerFront(c, ty, th, legTop, ground, back) {
    const { g, o, pose } = c; const st = pose.step;
    if (o.bottom === 'skirt') {
      g.begin('skirt', { edge: 1 });
      g.rows(0, legTop - 1, [[11, 20], [11, 20], [10, 21]], o.bmat);
      if (o.pleats) for (const x of [13, 16, 19]) g.vline(x, legTop, legTop + 1, o.bmat, 1);
    } else if (o.bottom === 'long') {
      g.begin('skirt', { edge: 1 });
      const rows = []; for (let y = legTop - 1; y <= ground - 1; y++) rows.push(y < legTop + 1 ? [11, 20] : [10, 21]);
      g.rows(0, legTop - 1, rows, o.bmat);
      if (o.hem) g.hline(10, 21, ground - 1, o.hem);
      if (st) g.px(st < 0 ? 13 : 18, ground - 1, o.bmat, 1);
      if (o.front === 'wrap' && !back) g.vline(16, legTop, ground - 2, o.bmat, 1);
    } else if (o.bottom === 'hakama') {
      g.begin('skirt', { edge: 1 });
      const rows = []; for (let y = legTop - 1; y <= ground - 2; y++) rows.push(y < legTop + 1 ? [11, 20] : [10, 21]);
      g.rows(0, legTop - 1, rows, o.bmat);
      for (const x of [13, 18]) g.vline(x, legTop, ground - 2, o.bmat, 1);
      g.vline(st < 0 ? 15 : 16, legTop + 1, ground - 2, o.bmat, 0);
    } else if (o.bottom === 'shorts') {
      g.begin('shorts', {});
      g.rect(12, legTop - 1, 8, 2, o.bmat); g.px(15, legTop, o.bmat, 1);
    } else if (o.bottom === 'pants') {
      g.begin('hips', { nosep: 1 });
      g.rect(12, legTop - 1, 8, 1, o.bmat);
    }
  }

  function topDetailFront(c, ty, th) {
    const { g, o } = c; const f = o.front, skin = c.sp.bodyMat || 'skin';
    const trim = o.trim || 'white';
    if (o.neck !== 'high') { g.px(15, ty, skin); g.px(16, ty, skin); }
    if (f === 'wrap') { // 着物の合わせ
      g.px(14, ty, trim); g.px(17, ty, trim); g.px(15, ty + 1, trim); g.px(16, ty + 1, o.top, 1); g.px(16, ty + 2, o.top, 1); g.px(15, ty, skin); g.px(16, ty, skin);
    } else if (f === 'buttons') { g.vline(16, ty + 1, ty + th - 2, o.top, 1); for (let y = ty + 1; y < ty + th - 1; y += 2) g.px(15, y, o.button || 'gold'); }
    else if (f === 'zip') { g.vline(15, ty + 1, ty + th - 1, o.top, 1); g.px(14, ty, trim); g.px(17, ty, trim); }
    else if (f === 'tie') { g.px(14, ty, trim); g.px(17, ty, trim); g.rect(15, ty, 2, 1, trim); g.vline(15, ty + 1, ty + 3, o.tie || 'red'); g.vline(16, ty + 1, ty + 2, o.tie || 'red'); }
    else if (f === 'bib') { g.rect(13, ty + 2, 6, th - 2, o.bmat); g.px(13, ty, o.bmat); g.px(13, ty + 1, o.bmat); g.px(18, ty, o.bmat); g.px(18, ty + 1, o.bmat); g.px(14, ty + 3, o.button || 'gold'); g.px(17, ty + 3, o.button || 'gold'); }
    else if (f === 'plate') { g.begin('plate', { rim: 1 }); g.rect(12, ty, 8, th - 2, o.plate || 'metal'); g.px(15, ty, skin); g.px(16, ty, skin); g.vline(15, ty + 2, ty + th - 4, o.plate || 'metal', 1); g.px(13, ty + 1, o.plate || 'metal', 3); g.px(14, ty + 1, o.plate || 'metal', 3); }
    else if (f === 'sailor') { g.art(12, ty, ['WWW..WWW', '.WW..WW.', '..WRRW..', '...RR...'], { W: [trim, 2], R: [o.tie || 'red', 2] }); g.px(15, ty, skin); g.px(16, ty, skin); g.px(15, ty + 1, skin); g.px(16, ty + 1, skin); }
    else if (f === 'apron') { g.rect(13, ty + 1, 6, th - 1, trim); g.px(13, ty, trim); g.px(18, ty, trim); }
    else if (f === 'stripe') { for (let y = ty + 1; y < ty + th; y += 2) g.hline(12, 19, y, o.stripe || 'white'); }
    else if (f === 'sash') { for (let i = 0; i < th - 1; i++) g.px(13 + i, ty + i, o.sash || 'c3'); }
    else if (f === 'emblem') { g.rect(15, ty + 2, 2, 2, o.emblem || 'gold'); }
    else if (f === 'vest') { g.rect(12, ty, 2, th - 1, o.vest || 'c3'); g.rect(18, ty, 2, th - 1, o.vest || 'c3'); }
    else if (f === 'robot') { g.rect(14, ty + 1, 4, 3, 'ink', 0); g.px(14, ty + 2, 'eye', 3); g.px(15, ty + 2, 'eye', 2); g.px(17, ty + 2, 'red', 2); g.px(12, ty + th - 2, o.top, 1); g.px(19, ty + th - 2, o.top, 1); }
    else if (f === 'fur') { g.rect(14, ty + 1, 4, th - 2, o.belly || 'white'); }
    if (o.belt) { g.hline(12, 19, ty + th - 2, o.belt); if (o.buckle) g.rect(15, ty + th - 2, 2, 1, o.buckle); }
    if (o.scarf) { g.begin('scarf', { edge: 1 }); g.hline(12, 19, ty - 0, o.scarf); g.hline(13, 18, ty + 1, o.scarf); }
    if (o.bag) { g.begin('strap', {}); for (let i = 0; i < th - 1; i++) g.px(18 - i, ty + i, 'leather', 1); }
  }
  function topDetailBack(c, ty, th) {
    const { g, o } = c;
    if (o.front === 'sailor') { g.rect(12, ty, 8, 3, o.trim || 'white'); g.hline(13, 18, ty + 2, o.top); g.hline(13, 18, ty + 1, o.trim || 'white'); }
    if (o.front === 'plate') { g.begin('plate', { rim: 1 }); g.rect(12, ty, 8, th - 2, o.plate || 'metal'); }
    if (o.front === 'bib') { g.rect(13, ty + 3, 6, th - 3, o.bmat); for (let i = 0; i < 3; i++) { g.px(13 + i, ty + i, o.bmat); g.px(18 - i, ty + i, o.bmat); } }
    if (o.front === 'apron') { g.px(13, ty, o.trim || 'white'); g.px(18, ty, o.trim || 'white'); g.hline(12, 19, ty + th - 2, o.trim || 'white'); g.rect(14, ty + th - 3, 4, 2, o.trim || 'white'); }
    if (o.front === 'stripe') { for (let y = ty + 1; y < ty + th; y += 2) g.hline(12, 19, y, o.stripe || 'white'); }
    if (o.front === 'emblem' || o.backEmblem) { g.rect(14, ty + 1, 4, 3, o.emblem || o.backEmblem || 'gold'); }
    if (o.front === 'vest') { g.rect(12, ty, 8, th - 1, o.vest || 'c3'); }
    if (o.belt) { g.hline(12, 19, ty + th - 2, o.belt); if (o.obiKnot) { g.rect(14, ty + th - 3, 4, 3, o.belt); g.px(15, ty + th - 2, o.belt, 1); } }
    if (o.scarf) { g.begin('scarf', { edge: 1 }); g.hline(12, 19, ty, o.scarf); g.rect(17, ty + 1, 2, 4, o.scarf); }
    if (o.bag) { g.begin('strap', {}); for (let i = 0; i < th - 1; i++) g.px(13 + i, ty + i, 'leather', 1); }
  }
  function cape(c, ty, th, ground) {
    const { g, o, pose } = c;
    g.begin('cape', { edge: 1 });
    const end = ground - 3 - (pose.bob ? 1 : 0);
    for (let y = ty; y <= end; y++) { const w = y < ty + 2 ? 0 : 1; g.hline(11 - w, 20 + w, y, o.cape); }
    g.vline(14, ty + 3, end, o.cape, 1); g.vline(18, ty + 4, end, o.cape, 1);
  }

  // ---- 横向き(右向きで描いて、左は反転)/ side ---------------------------
  function chibiSide(c) {
    const { g, o, sp, pose, by, small } = c;
    const st = pose.step;
    const ty = 18 + by, th = 7 - small, legTop = ty + th, ground = 30;
    const skin = sp.bodyMat || 'skin';
    const legMat = (o.bottom === 'pants' || o.bottom === 'hakama') ? o.bmat : (o.legMat || skin);
    // 足の x:立ち 14、踏み出しは手前の足が前(+2)・奥が後ろ(-2)。3 のコマは逆
    const near = st === 0 ? 0 : (st < 0 ? 2 : -2), far = -near;
    c.feet = { near: 14 + near, far: 14 + far, ground };
    if (o.cape) { g.begin('cape', { edge: 1 }); for (let y = ty; y <= ground - 3 - pose.bob; y++) g.hline(11 - (y > ty + 2 ? 1 : 0) - (y > ty + 6 && st ? 1 : 0), 13, y, o.cape); }
    PC.drawBackItems(c, 'chibi', 'side-behind');
    if (!sp.legless) {
      // 奥の腕
      g.begin('armfar', { flat: 1 });
      const fa = st === 0 ? 0 : (st < 0 ? -2 : 2);
      if (st !== 0) { g.rect(15 - fa, ty + 1, 2, 4, o.sleeve === 'none' ? skin : (o.sleeveMat || o.top), 1); g.rect(15 - fa - (fa > 0 ? 1 : -1), ty + 4, 2, 2, o.glove || skin, 1); }
      // 奥の脚
      g.begin('legfar', { flat: 1 });
      g.rect(14 + far, legTop - 1, 3, ground - 2 - (legTop - 1) + 1 - (st > 0 ? 0 : 0), legMat, 1);
      shoeSide(g, o, 14 + far, ground - 1, skin, 1, st !== 0 && far < 0);
      // 手前の脚
      g.begin('legnear', {});
      g.rect(14 + near, legTop - 1, 3, ground - 2 - (legTop - 1) + 1, legMat);
      shoeSide(g, o, 14 + near, ground - 1, skin, 2, false);
    } else {
      g.begin('tail', {});
      g.rows(0, legTop, [[12, 18], [11, 18], [10, 17], [9, 16], [8, 14], [7 - (st ? 1 : 0), 11]], o.top);
    }
    // 下半身の服
    if (o.bottom === 'skirt') { g.begin('skirt', { edge: 1 }); g.rows(0, legTop - 1, [[13, 18], [12, 19], [12 - (st ? 1 : 0), 19 + (st ? 1 : 0)]], o.bmat); }
    else if (o.bottom === 'long' || o.bottom === 'hakama') {
      g.begin('skirt', { edge: 1 });
      const end = ground - (o.bottom === 'hakama' ? 2 : 1);
      for (let y = legTop - 1; y <= end; y++) { const wd = y > legTop + 1 ? 1 : 0; g.hline(13 - wd - (st && y > legTop + 2 ? 1 : 0), 18 + wd + (st && y > legTop + 2 ? 1 : 0), y, o.bmat); }
      if (o.hem && o.bottom === 'long') g.hline(12 - (st ? 1 : 0), 19 + (st ? 1 : 0), end, o.hem);
      if (o.bottom === 'hakama') g.vline(16, legTop + 1, end, o.bmat, 1);
    } else if (o.bottom === 'shorts') { g.begin('shorts', {}); g.rect(13, legTop - 1, 6, 2, o.bmat); }
    else if (o.bottom === 'pants') { g.begin('hips', { nosep: 1 }); g.rect(13, legTop - 1, 6, 1, o.bmat); }
    // 胴
    g.begin('torso', {});
    g.rect(13, ty, 6, th, o.top);
    if (o.belly) g.rect(16, ty + 2, 3, th - 3, o.belly);
    const f = o.front;
    if (o.neck !== 'high') g.px(17, ty, skin), g.px(18, ty, skin);
    if (f === 'bib') { g.rect(16, ty + 2, 3, th - 2, o.bmat); g.px(17, ty + 1, o.bmat); g.px(16, ty, o.bmat); }
    if (f === 'plate') { g.begin('plate', { rim: 1 }); g.rect(13, ty, 6, th - 2, o.plate || 'metal'); g.px(17, ty, skin); g.px(18, ty, skin); }
    if (f === 'apron') { g.rect(17, ty + 1, 2, th - 1, o.trim || 'white'); }
    if (f === 'stripe') { for (let y = ty + 1; y < ty + th; y += 2) g.hline(13, 18, y, o.stripe || 'white'); }
    if (f === 'sailor') { g.rect(13, ty, 3, 2, o.trim || 'white'); g.px(18, ty + 1, o.tie || 'red'); g.px(18, ty + 2, o.tie || 'red'); }
    if (f === 'wrap' || f === 'tie' || f === 'zip') { g.px(18, ty, o.trim || 'white'); g.px(18, ty + 1, o.trim || 'white'); if (f === 'tie') g.vline(18, ty + 1, ty + 3, o.tie || 'red'); }
    if (f === 'buttons') { g.px(18, ty + 1, o.button || 'gold'); g.px(18, ty + 3, o.button || 'gold'); }
    if (f === 'vest') { g.rect(13, ty, 6, th - 1, o.vest || 'c3'); g.rect(17, ty + 1, 2, th - 2, o.top); }
    if (f === 'robot') { g.rect(17, ty + 1, 2, 3, 'ink', 0); g.px(18, ty + 2, 'eye', 3); }
    if (f === 'fur') g.rect(17, ty + 1, 2, th - 2, o.belly || 'white');
    if (o.belt) { g.hline(13, 18, ty + th - 2, o.belt); if (o.obiKnot) { g.rect(11, ty + th - 4, 2, 4, o.belt); } if (o.buckle) g.px(18, ty + th - 2, o.buckle); }
    if (o.scarf) { g.begin('scarf', { edge: 1 }); g.hline(13, 18, ty, o.scarf); g.rect(10 - (st ? 1 : 0), ty + 1, 3, 2, o.scarf); g.px(9 - (st ? 1 : 0), ty + 2 + (st ? 0 : 1), o.scarf); }
    if (o.bag) { g.begin('strap', {}); for (let i = 0; i < th - 1; i++) g.px(17 - i, ty + i, 'leather', 1); }
    PC.drawBackItems(c, 'chibi', 'side-front');
    // 手前の腕(足と逆に振る)
    const sw = st === 0 ? 0 : (st < 0 ? -2 : 2);
    const len = 6 - small;
    g.begin('armnear', {});
    const sl = o.sleeve, smat = o.sleeveMat || o.top, slLen = sl === 'none' ? 0 : (sl === 'short' ? 2 : len - 2);
    for (let i = 0; i < len; i++) {
      const x = 15 + Math.round(sw * i / (len - 1));
      g.rect(x, ty + i, 2, 1, i < slLen ? smat : (o.glove || skin));
      if (sl === 'wide' && i > 0 && i < len - 1) g.px(x - 1, ty + i, smat);
    }
    if (o.pauldron) { g.begin('pauldron', { rim: 1 }); g.rect(14, ty - 1, 4, 3, o.pauldron); }
    c.hand = [15 + sw, ty + len - 1];
  }
  function shoeSide(g, o, x, y, skin, sh, liftHeel) {
    const k = o.shoeKind || 'shoe', m = o.shoes;
    if (m === 'bare' || k === 'bare') { g.rect(x, y, 4, 2, skin, sh === 1 ? 1 : undefined); return; }
    if (k === 'geta' || k === 'sandal') { g.rect(x, y, 3, 1, o.sock || skin, sh === 1 ? 1 : undefined); g.hline(x - 1, x + 3, y + 1, m, sh === 1 ? 1 : undefined); return; }
    if (k === 'boot') g.rect(x, y - 2, 3, 2, m, sh === 1 ? 1 : undefined);
    g.rect(x, y, 4, 2, m, sh === 1 ? 1 : undefined);
  }

  // ---- 持ち物 / held item --------------------------------------------------
  // 正面と後ろは頭の後ろに重ね、外へ倒して持つ。横向きは前へ倒す。
  function chibiHeld(c, layer) {
    const { g, spec, view, pose, by, small } = c;
    if (!spec.weapon || spec.weapon === 'none') return;
    const it = PC.ITEMS[spec.weapon]; if (!it) return;
    const st = pose.step, ty = 18 + by, hand = c.o.glove || c.sp.bodyMat || 'skin';
    const base = it.chibiAngle !== undefined ? it.chibiAngle : 32;
    if (view === 'front' && layer === 'mid') {
      const swing = st === 0 ? 0 : (st === -1 ? -1 : 1), y = ty + 4 - small + (swing > 0 ? 0 : swing);
      g.begin('item', { nosep: 1 });
      PC.drawItem(g, spec.weapon, 10, y, -Math.max(base, 16), { small: 1, mirror: true, line: 4 });
      g.begin('hand', {}); g.rect(10, y, 2, 2, hand);
    } else if (view === 'back' && layer === 'mid') {
      const swing = st === 0 ? 0 : (st === 1 ? -1 : 1), y = ty + 4 - small + (swing > 0 ? 0 : swing);
      g.begin('item', { nosep: 1 });
      PC.drawItem(g, spec.weapon, 21, y, Math.max(base, 16), { small: 1, line: 4 });
      g.begin('hand', {}); g.rect(20, y, 2, 2, hand);
    } else if (view === 'side' && layer === 'front') {
      const h = c.hand || [15, ty + 5];
      g.begin('item', { nosep: 1 });
      PC.drawItem(g, spec.weapon, h[0] + 1, h[1], Math.max(base, 48) + (st ? (st < 0 ? -6 : 6) : 0), { small: 1, line: 4 });
      g.begin('hand', {}); g.rect(h[0], h[1] - 1, 2, 2, hand);
    }
  }

  // 歩きのシート(4 方向 × 4 コマ)の各コマ / all frames of the walk sheet
  function chibiFrames(spec) {
    const frames = [];
    for (let d = 0; d < 4; d++) for (let f = 0; f < 4; f++) frames.push({ anim: 'walk_' + DIRS[d], dir: DIRS[d], index: f, row: d, col: f, grid: drawChibi(spec, DIRS[d], f) });
    return frames;
  }
  // 横向きの足の場所(足が滑らないかの点検に使う)
  function chibiFootTrack() { return { speed: 2, contact: [null, { near: 16 }, null, { near: 12 }] }; }

  Object.assign(PC, { drawChibi, chibiFrames, chibiFootTrack, CHIBI: { W: CW, H: CH, DIRS } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
