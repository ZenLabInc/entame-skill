// pixel-character-maker / tall.js — 横から見た 3 頭身ちょっと(64x64、右向き)。骨組みで動かす。
// Side-view character about 3.3 heads tall (64x64 cell, facing right), animated with a small skeleton.
// 動き:idle 待機 / run 走る / jump 跳ぶ / slash 斬る / hurt ダメージ / die 倒れる
(function (root) {
  'use strict';
  const PC = root.PixelChar; const Grid = PC.Grid;
  const TW = 80, TH = 72, GROUND = 68, RX = 34;

  // 角度(度):腕は真下が 0、前(右)が +90、真上が 180。持ち物は真上が 0、前に倒すと +。
  const rad = d => d * Math.PI / 180;
  function ik(hx, hy, ax, ay, l1, l2) { // 2 本の骨で足首を目標に置く(ひざは前に曲がる)
    let dx = ax - hx, dy = ay - hy, d = Math.hypot(dx, dy);
    const max = l1 + l2 - 0.05;
    if (d > max) { dx *= max / d; dy *= max / d; d = max; }
    if (d < 0.5) { d = 0.5; dy = 0.5; dx = 0; }
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    return { kx: hx + dx * a / d + h * dy / d, ky: hy + dy * a / d - h * dx / d, ax: hx + dx, ay: hy + dy };
  }

  // ---- 動きの表 / animation tables -----------------------------------------
  // dx, dy 腰のずれ / lean 肩の前後 / breath 肩の上下 / head 頭のずれ / armN 手前の腕 [上腕, 前腕] / armF 奥の腕
  // footN, footF 足首 [腰からの x, 地面からの高さ] / item 持ち物の角度 / lag 髪や布の遅れ / fx 効果 / eyes 目
  const RUN_FEET = [[5, 0], [1, 0], [-3, 0], [-8, 4], [-3, 7], [4, 3]];   // 地面にいる 3 コマは 1 コマに 4 px ずつ後ろへ
  const RUN_ARM = [-50, -20, 20, 50, 20, -20];
  const ANIMS = {
    idle: { fps: 5, loop: true, frames: [
      { }, { breath: 1 }, { breath: 1, lag: [0, 1] }, { lag: [0, 0] }] },
    run: { fps: 10, loop: true, speed: 4, frames: [0, 1, 2, 3, 4, 5].map(i => ({
      dy: [2, 3, 2][i % 3], lean: 3, footN: RUN_FEET[i], footF: RUN_FEET[(i + 3) % 6],
      armN: [RUN_ARM[i], RUN_ARM[i] + 80], armF: [RUN_ARM[(i + 3) % 6], RUN_ARM[(i + 3) % 6] + 80],
      lag: [-2, [0, 1, -1][i % 3]], toeN: i === 3 || i === 4 ? 1 : 0, toeF: i === 0 || i === 1 ? 1 : 0, run: i })) },
    jump: { fps: 8, loop: false, frames: [
      { dy: 4, lean: 2, footN: [3, 0], footF: [-3, 0], armN: [-40, 10], armF: [-50, 0], lag: [0, 1], item: 'low' },
      { dy: -3, lean: 1, footN: [2, 1], footF: [-2, 0], armN: [150, 170], armF: [140, 160], lag: [0, 3], toeN: 1, toeF: 1, item: 'high', air: 1 },
      { dy: -4, lean: 0, footN: [4, 7], footF: [-3, 4], armN: [110, 150], armF: [100, 140], lag: [0, 0], item: 'high', air: 1 },
      { dy: -3, lean: -1, footN: [2, 2], footF: [-2, 1], armN: [140, 200], armF: [150, 190], lag: [0, -3], item: 'high', air: 1 }] },
    slash: { fps: 12, loop: false, frames: [
      { dx: -1, lean: -2, footN: [1, 0], footF: [-4, 0], armN: [205, 235], armF: [30, 80], item: -55, lag: [1, 0] },
      { dx: 2, lean: 3, footN: [7, 0], footF: [-4, 0], armN: [115, 105], armF: [-40, 10], item: 60, fx: ['smear', -50, 70], lag: [-2, 0] },
      { dx: 3, lean: 5, dy: 1, footN: [8, 0], footF: [-5, 0], armN: [60, 50], armF: [-50, 0], item: 128, fx: ['smear', 40, 135, 1], lag: [-3, 0] },
      { dx: 3, lean: 4, dy: 1, footN: [8, 0], footF: [-5, 0], armN: [55, 45], armF: [-45, 5], item: 132, lag: [-1, 0] },
      { dx: 1, lean: 2, footN: [5, 0], footF: [-3, 0], armN: [35, 70], armF: [-20, 20], item: 75, lag: [0, 0] }] },
    hurt: { fps: 8, loop: false, frames: [
      { dx: -2, lean: -4, head: [-1, 1], footN: [4, 0], footF: [-1, 0], armN: [70, 50], armF: [80, 60], eyes: 'cross', mouth: 'open', item: 20, lag: [3, -1] },
      { dx: -1, lean: -2, dy: 1, head: [0, 1], footN: [3, 0], footF: [-2, 0], armN: [40, 50], armF: [50, 60], eyes: 'cross', item: 40, lag: [1, 0] }] },
    die: { fps: 8, loop: false, frames: [
      { dx: -2, lean: -5, dy: 2, head: [-1, 1], footN: [4, 0], footF: [0, 0], armN: [80, 60], armF: [90, 70], eyes: 'cross', mouth: 'open', item: 10, lag: [3, -1] },
      { dx: -3, lean: -9, dy: 8, head: [-2, 2], footN: [7, 0], footF: [3, 0], armN: [120, 100], armF: [130, 110], eyes: 'cross', item: -20, lag: [2, -2] },
      { lying: 1, bounce: 2, eyes: 'cross' },
      { lying: 1, bounce: 0, eyes: 'closed' },
      { lying: 1, bounce: 0, eyes: 'closed' }] }
  };
  const ANIM_ORDER = ['idle', 'run', 'jump', 'slash', 'hurt', 'die'];

  function build(spec) {
    if (spec.age === 'child') return { thigh: 5.5, shin: 5.5, torso: 10, arm: [5, 5], hipY: 12 };
    return { thigh: 8, shin: 8, torso: 12, arm: [6, 6], hipY: 17 };
  }

  // 1 コマを描く / draw one frame
  function drawTall(spec, anim, frame, opt) {
    spec = PC.normalize(spec); opt = opt || {};
    const A = ANIMS[anim] || ANIMS.idle;
    const P = Object.assign({ dx: 0, dy: 0, lean: 0, breath: 0, head: [0, 0], footN: [3, 0], footF: [-3, 0], lag: [0, 0], toeN: 0, toeF: 0 }, A.frames[((frame % A.frames.length) + A.frames.length) % A.frames.length]);
    const g = new Grid(TW, TH);
    const o = PC.outfitOf(spec), sp = PC.speciesOf(spec), B = build(spec);
    const it = spec.weapon && spec.weapon !== 'none' ? PC.ITEMS[spec.weapon] : null;
    const carry = it ? (it.kind === 'slash' ? 'trail' : 'up') : null;
    const skin = sp.bodyMat || 'skin';
    const meta = { feet: [] };
    if (P.lying) { lying(g, spec, o, sp, B, P, it, skin); g.shade(); g.outline(spec.outline || 'ink'); g.meta = meta; return g; }

    const elder = spec.age === 'elder' ? 1 : 0;
    const px = RX + P.dx; let hipY = GROUND - 2 - B.hipY + P.dy + 1;
    // 地面に置く足が届かないときは、腰を下げて必ず地面に付ける(足が浮かない)
    for (const ft of [P.footN, P.footF]) if (ft[1] === 0) { const L = B.thigh + B.shin - 0.4; hipY = Math.max(hipY, Math.ceil(GROUND - 2 - Math.sqrt(Math.max(0, L * L - ft[0] * ft[0])))); }
    const lean = P.lean + elder * 2;
    const sx = px + lean, sy = hipY - B.torso + P.breath + elder;
    // 腕の角度(持ち物があるときは構えを変える)
    let armN = P.armN, armF = P.armF, itemAng = typeof P.item === 'number' ? P.item : null;
    if (anim === 'idle') { armN = it ? (carry === 'trail' ? [28, 78] : [58, 100]) : [8, 22]; armF = [-8, 8]; itemAng = carry === 'trail' ? 38 : 10; if (P.breath && it) itemAng += 2; }
    else if (anim === 'run' && it) {
      const sw = RUN_ARM[P.run] / 50;
      if (carry === 'trail') { armN = [-38 + sw * 8, 5 + sw * 8]; itemAng = -68 + sw * 5; } else { armN = [55 + sw * 5, 100 + sw * 5]; itemAng = 16 + sw * 4; }
    } else if (anim === 'jump') {
      if (it) { if (P.item === 'low') { armN = [-30, 20]; itemAng = carry === 'trail' ? -60 : 15; } else { armN = [130, 160]; itemAng = carry === 'trail' ? -25 : 5; } }
    } else if (itemAng === null) itemAng = 30;
    if (anim === 'slash' && it && it.kind !== 'slash' && it.kind !== 'thrust') { // 杖や道具は振りかざす
      const k = frame % 5; armN = [[60, 100], [150, 170], [160, 178], [150, 170], [60, 95]][k]; itemAng = [20, 8, 4, 8, 16][k];
    }
    const arm = (a, sxx, syy) => { const ex = sxx + B.arm[0] * Math.sin(rad(a[0])), ey = syy + B.arm[0] * Math.cos(rad(a[0])); return { ex, ey, hx: ex + B.arm[1] * Math.sin(rad(a[1])), hy: ey + B.arm[1] * Math.cos(rad(a[1])) }; };
    const aN = arm(armN, sx, sy + 2), aF = arm(armF, sx + 1, sy + 2);
    const legN = ik(px, hipY, px + P.footN[0], GROUND - 2 - P.footN[1], B.thigh, B.shin);
    const legF = ik(px, hipY, px + P.footF[0], GROUND - 2 - P.footF[1], B.thigh, B.shin);
    meta.feet = [{ x: Math.round(legN.ax), h: P.footN[1] }, { x: Math.round(legF.ax), h: P.footF[1] }];
    const lag = P.lag;
    const headX = sx - 6 + P.head[0], headY = sy - 14 + P.head[1] + 1;
    const head = PC.drawHead(spec, 'side', { lag, eyes: P.eyes || opt.eyes, mouth: P.mouth });
    const legMat = (o.bottom === 'pants' || o.bottom === 'hakama') ? o.bmat : (o.legMat || skin);
    const slMat = o.sleeveMat || o.top;

    // 1. 体の後ろ:しっぽ・羽・マント・背中の物・後ろ髪
    if (sp.wings) { g.begin('wings', { edge: 1 }); const m = sp.wings === 'white' ? 'white' : 'c2'; const fl = anim === 'jump' || (anim === 'run' && P.run % 3 === 0) ? 1 : 0; g.art(sx - 13 - lagx(lag, 2), sy - 3 - fl * 3, fl ? ['KKK......', 'KKKKK....', 'KKKKKKK..', '.KKKKKKKK', '..KKKKKKK', '....KKKKK'] : ['...KK....', '.KKKKK...', 'KKKKKKK..', 'KKKKKKKK.', '.KKKKKKKK', '..KKKKKKK', '..KK.KKK.', '.....K...'], { K: [m, 2] }); }
    if (sp.tail) { g.begin('tail', { edge: 1 }); const a = PC.tailArt(sp.tail, 'side').map(s => s); const big = bigTail(a); g.art(px - 2 - big[0].length + lagx(lag, 1), hipY + 2 - big.length + Math.max(0, lag[1]), big, PC.TAILKEY); }
    if (o.cape) { g.begin('cape', { edge: 1 }); const end = hipY + 9 + Math.min(0, lag[1]); for (let y = sy; y <= end; y++) { const t = (y - sy) / (end - sy), cx = Math.round(sx + (px - sx) * Math.min(1, (y - sy) / B.torso)); const back = Math.round(2 + t * 3 - lag[0] * t * 1.6); g.hline(cx - 4 - back, cx - 3, y, o.cape); } }
    if (sp.shell) { g.begin('shell', { rim: 1 }); for (let y = sy + 1; y <= hipY - 2; y++) { const cx = Math.round(sx + (px - sx) * (y - sy) / B.torso); const e = (y === sy + 1 || y === hipY - 2) ? 1 : 0; g.hline(cx - 7 + e, cx - 4, y, 'c2'); } }
    const acc = spec.acc || [];
    if (acc.includes('backpack')) { g.begin('pack', { rim: 1 }); g.rect(sx - 8, sy + 1, 4, 8, 'red'); g.hline(sx - 8, sx - 5, sy + 4, 'red', 1); }
    if (acc.includes('quiver')) { g.begin('quiver', { rim: 1 }); g.line(sx - 6, sy - 1, sx - 3, sy + 8, 'leather', 2, 2); g.px(sx - 7, sy - 3, 'white'); g.px(sx - 6, sy - 4, 'red'); g.px(sx - 5, sy - 3, 'white'); }
    if (acc.includes('swordback')) { g.begin('sb', {}); g.line(sx - 8, sy - 3, sx - 2, sy + 10, 'leather', 2, 2); g.rect(sx - 10, sy - 4, 5, 1, 'gold'); g.line(sx - 9, sy - 5, sx - 10, sy - 8, 'metal', 2, 1); }
    g.at(0, 0); g.blit(head.back, headX - head.ox, headY - head.oy);

    // 2. 奥の腕と脚(1 段暗く)
    g.begin('armfar', { flat: 1 });
    limb(g, sx + 1, sy + 2, aF.ex, aF.ey, o.sleeve === 'none' ? skin : slMat, 1, 3);
    limb(g, aF.ex, aF.ey, aF.hx, aF.hy, o.sleeve === 'long' || o.sleeve === 'wide' ? slMat : (o.glove || skin), 1, 3);
    g.rect(Math.round(aF.hx) - 1, Math.round(aF.hy) - 1, 3, 3, o.glove || skin, 1);
    if (!sp.legless) {
      g.begin('legfar', { flat: 1 }); leg(g, px, hipY, legF, legMat, 1, o, skin, P.toeF);
      g.begin('legnear', {}); leg(g, px, hipY, legN, legMat, undefined, o, skin, P.toeN);
    } else {
      g.begin('wisp', {});
      const w = anim === 'run' ? P.run % 3 : (P.breath ? 1 : 0);
      for (let i = 0; i < 14; i++) { const t = i / 13; const cx = px - Math.round(t * t * 9) - (i > 9 ? w : 0), wd = Math.round(3.4 * (1 - t) + 0.6); g.hline(cx - wd, cx + wd, hipY + i, o.top === 'skin' ? 'white' : o.top); }
    }
    // 3. 下の服
    lower(g, o, B, px, hipY, legN, legF, sp, P);
    // 4. 胴
    torso(g, o, B, sx, sy, px, hipY, skin, spec, sp, lag);
    if (acc.includes('bag') || o.bag) { g.begin('bag', { rim: 1 }); g.rect(px - 2, hipY - 2, 5, 5, 'leather'); g.px(px, hipY, 'gold'); g.hline(px - 2, px + 2, hipY - 2, 'leather', 3); }
    if (acc.includes('basket')) { g.begin('bag', { rim: 1 }); g.rect(px - 2, hipY - 2, 5, 5, 'wood'); g.hline(px - 2, px + 2, hipY, 'wood', 1); g.hline(px - 2, px + 2, hipY - 2, 'wood', 3); }
    // 5. 頭
    g.at(0, 0); g.blit(head.front, headX - head.ox, headY - head.oy); g.at(0, 0);
    // 6. 持ち物と手前の腕
    const hx = Math.round(aN.hx), hy = Math.round(aN.hy);
    if (it) { g.begin('item', { nosep: 1 }); PC.drawItem(g, spec.weapon, hx, hy, itemAng, { line: anim === 'idle' ? 9 : 5 }); }
    g.begin('armnear', {});
    limb(g, sx, sy + 2, aN.ex, aN.ey, o.sleeve === 'none' ? skin : slMat, undefined, 3);
    limb(g, aN.ex, aN.ey, aN.hx, aN.hy, o.sleeve === 'long' || o.sleeve === 'wide' ? slMat : (o.glove || skin), undefined, o.sleeve === 'wide' ? 4 : 3);
    if (o.sleeve === 'short') { g.begin('sleeve', { nosep: 1 }); limb(g, sx, sy + 2, sx + (aN.ex - sx) * 0.55, sy + 2 + (aN.ey - sy - 2) * 0.55, slMat, undefined, 3); limb(g, aN.ex, aN.ey, aN.ex, aN.ey, skin, undefined, 3); limb(g, sx, sy + 2, sx + (aN.ex - sx) * 0.55, sy + 2 + (aN.ey - sy - 2) * 0.55, slMat, undefined, 3); }
    if (o.cuff) { g.begin('cuff', {}); g.brush(Math.round(aN.ex + (aN.hx - aN.ex) * 0.7), Math.round(aN.ey + (aN.hy - aN.ey) * 0.7), o.cuff, undefined, 3); }
    if (o.pauldron) { g.begin('pauldron', { rim: 1 }); g.rows(sx - 3, sy, [[1, 5], [0, 6], [0, 6], [1, 5]], o.pauldron); }
    g.begin('hand', {}); g.rect(hx - 1, hy - 1, 3, 3, o.glove || skin);
    if (o.sleeve === 'wide' && o.sleeveTrim) { g.begin('strim', {}); }
    // 7. 効果(斬った跡など)
    if (P.fx && it && (it.kind === 'slash' || it.kind === 'thrust')) smear(g, sx, sy + 2, B.arm[0] + B.arm[1] + (it.len || 10), P.fx[1], P.fx[2], P.fx[3]);
    else if (P.fx && !it) smear(g, sx, sy + 2, B.arm[0] + B.arm[1] + 3, P.fx[1] + 20, P.fx[2], 1);
    else if (anim === 'slash' && it && it.kind !== 'slash' && it.kind !== 'thrust' && (frame % 5 === 2 || frame % 5 === 3)) {
      const a = rad(itemAng), L = (it.len || 10) + 3, tx = Math.round(hx + L * Math.sin(a)), ty = Math.round(hy - L * Math.cos(a));
      g.begin('fx', { flat: 1, noline: 1, nosep: 1, nocast: 1 });
      const r = frame % 5 === 2 ? 4 : 6;
      // 4 つの先を持つ星(斜めの点は置かない:市松のぎざぎざになる)
      for (let q = 2; q <= r; q++) { g.px(tx, ty - q, 'fx', 2); g.px(tx, ty + q, 'fx', 2); g.px(tx - q, ty, 'fx', 2); g.px(tx + q, ty, 'fx', 2); }
      for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) g.px(tx + xx, ty + yy, (xx || yy) ? 'gold' : 'fx', (xx || yy) ? 3 : 2);
    }
    g.shade(); g.outline(spec.outline || 'ink');
    g.meta = meta;
    return g;
  }
  function lagx(lag, k) { return Math.round(-lag[0] * k * 0.5); }
  function bigTail(a) { // しっぽの絵を 1.5 倍ほどに(3 頭身用)
    const out = [];
    for (let j = 0; j < a.length; j++) { const row = a[j].split('').map(ch => ch + (ch !== '.' ? ch : '.')).join(''); out.push(row); if (j % 2 === 0) out.push(row); }
    return out;
  }
  function limb(g, x0, y0, x1, y1, mat, sh, t) { g.line(x0, y0, x1, y1, mat, sh, t); }
  function leg(g, hx, hy, L, mat, sh, o, skin, toe) {
    g.line(hx, hy, L.kx, L.ky, mat, sh, 4);
    g.line(L.kx, L.ky, L.ax, L.ay, mat, sh, 4);
    const ax = Math.round(L.ax), ay = Math.round(L.ay), k = o.shoeKind || 'shoe', m = o.shoes;
    if (m === 'bare' || k === 'bare') { g.rect(ax - 2, ay + 1, 6, 2, skin, sh); return; }
    if (k === 'geta' || k === 'sandal') { g.rect(ax - 2, ay + 1, 5, 1, o.sock || skin, sh); g.hline(ax - 3, ax + 3, ay + 2, m, sh); return; }
    if (k === 'boot') { g.line(L.kx + (L.ax - L.kx) * 0.45, L.ky + (L.ay - L.ky) * 0.45, L.ax, L.ay, m, sh, 4); }
    g.rect(ax - 2, ay, 4, 1, m, sh);
    if (toe) { g.rect(ax - 2, ay + 1, 5, 2, m, sh); g.px(ax + 2, ay + 3, m, sh); g.px(ax + 1, ay + 3, m, sh); }
    else g.rect(ax - 2, ay + 1, 6, 2, m, sh);
  }
  function lower(g, o, B, px, hy, N, F, sp, P) {
    if (sp.legless) return;
    const b = o.bottom;
    if (b === 'skirt' || b === 'long' || b === 'hakama') {
      g.begin('skirt', { edge: 1 });
      const endY = b === 'skirt' ? hy + Math.round(B.thigh * 0.75) : GROUND - (b === 'hakama' ? 3 : 2);
      const fx0 = Math.min(N.ax, F.ax), fx1 = Math.max(N.ax, F.ax), kx0 = Math.min(N.kx, F.kx), kx1 = Math.max(N.kx, F.kx);
      for (let y = hy - 3; y <= endY; y++) {
        const t = (y - (hy - 3)) / (endY - (hy - 3));
        let l, r;
        if (b === 'skirt') { l = px - 4 + (kx0 - 2 - (px - 4)) * t - 1.5 * t; r = px + 4 + (kx1 + 2 - (px + 4)) * t + 1.5 * t; }
        else { const m = Math.min(1, t * 1.6); l = px - 4 + (Math.min(kx0, fx0) - 2 - (px - 4)) * m - 1.2 * t; r = px + 4 + (Math.max(kx1, fx1) + 3 - (px + 4)) * m + 0.8 * t; }
        g.hline(Math.round(l), Math.round(r), y, o.bmat);
        if (o.pleats && y > hy - 2 && Math.round(l) + 2 < Math.round(r)) { g.px(Math.round(l + (r - l) * 0.33), y, o.bmat, 1); g.px(Math.round(l + (r - l) * 0.7), y, o.bmat, 1); }
        if (b === 'hakama' && y > hy) { g.px(Math.round(l + (r - l) * 0.3), y, o.bmat, 1); g.px(Math.round(l + (r - l) * 0.62), y, o.bmat, 1); }
        if (y === endY && o.hem && b === 'long') g.hline(Math.round(l), Math.round(r), y, o.hem);
      }
    } else if (b === 'shorts') {
      g.begin('shorts', {});
      g.line(px, hy, px + (N.kx - px) * 0.5, hy + (N.ky - hy) * 0.5, o.bmat, undefined, 4);
      g.rect(px - 4, hy - 3, 9, 4, o.bmat);
    } else if (b === 'pants') { g.begin('hips', { nosep: 1 }); g.rect(px - 4, hy - 2, 9, 3, o.bmat); }
  }
  function torso(g, o, B, sx, sy, px, hy, skin, spec, sp, lag) {
    g.begin('torso', { rim: 1 });
    const cxAt = y => Math.round(sx + (px - sx) * (y - sy) / B.torso);
    const waist = hy - 3, F = 4, K = 4;               // F 前の幅、K 後ろの幅
    const fr = (y, d) => cxAt(y) + F - (d || 0);        // 前の縁から d だけ内側
    for (let y = sy; y <= waist; y++) { const cx = cxAt(y); const e = y === sy ? 1 : 0; g.hline(cx - K + e, cx + F - e, y, o.top); }
    const f = o.front, trim = o.trim || 'white', n = waist - sy;
    if (o.neck !== 'high') g.hline(sx + 1, sx + 3, sy, skin);
    if (o.belly) for (let y = sy + 3; y <= waist - 1; y++) g.hline(fr(y, 3), fr(y), y, o.belly);
    if (f === 'wrap') { g.px(sx, sy, trim); g.px(sx + 1, sy + 1, trim); g.px(sx + 2, sy + 2, trim); g.px(sx + 3, sy + 3, trim); g.px(sx + 4, sy + 4, trim); g.px(sx + 2, sy + 1, skin); g.px(sx + 3, sy + 1, skin); g.px(sx + 3, sy + 2, skin); g.px(sx + 4, sy + 2, skin); g.px(sx + 4, sy + 3, skin); }
    else if (f === 'buttons') { for (let y = sy + 2; y <= waist - 1; y += 2) g.px(fr(y, 1), y, o.button || 'gold'); }
    else if (f === 'zip') { for (let y = sy + 1; y <= waist; y++) g.px(fr(y, 1), y, o.top, 1); g.px(sx, sy, trim); g.px(sx + 1, sy + 1, trim); }
    else if (f === 'tie') { g.px(sx + 1, sy, trim); g.px(sx + 2, sy + 1, trim); g.px(sx + 3, sy + 1, trim); g.px(sx + 4, sy + 1, trim); for (let y = sy + 2; y <= sy + 6; y++) g.px(fr(y), y, o.tie || 'red'); g.px(fr(sy + 3, 1), sy + 3, o.tie || 'red'); }
    else if (f === 'bib') { for (let y = sy + 3; y <= waist; y++) g.hline(fr(y, 4), fr(y), y, o.bmat); g.px(sx + 1, sy + 1, o.bmat); g.px(sx + 1, sy + 2, o.bmat); g.px(sx, sy, o.bmat); g.px(fr(sy + 4, 2), sy + 4, o.button || 'gold'); }
    else if (f === 'plate') { const pm = o.plate || 'metal'; g.begin('plate', { rim: 1 }); for (let y = sy; y <= waist - 2; y++) { const cx = cxAt(y); const e = y === sy ? 1 : 0; g.hline(cx - K + e, cx + F - e, y, pm); } g.hline(sx + 1, sx + 3, sy, skin); g.px(sx + 1, sy + 2, pm, 3); g.px(sx + 2, sy + 2, pm, 3); g.px(sx + 2, sy + 3, pm, 3); for (let y = sy + 5; y <= waist - 2; y += 2) g.hline(cxAt(y) - K, fr(y), y, pm, 1); }
    else if (f === 'sailor') { g.rect(sx - K, sy, 5, 3, trim); g.hline(sx - K, sx - 1, sy + 1, o.top, 1); for (let y = sy + 2; y <= sy + 4; y++) g.px(fr(y), y, o.tie || 'red'); g.px(fr(sy + 3, 1), sy + 3, o.tie || 'red'); g.px(sx + 1, sy + 1, trim); g.px(sx + 2, sy + 1, trim); }
    else if (f === 'apron') { for (let y = sy + 2; y <= waist; y++) g.hline(fr(y, 3), fr(y), y, trim); g.px(sx + 1, sy + 1, trim); g.px(sx, sy, trim); }
    else if (f === 'stripe') { for (let y = sy + 1; y <= waist; y += 2) g.hline(cxAt(y) - K, fr(y), y, o.stripe || 'white'); }
    else if (f === 'sash') { for (let i = 0; i <= n; i++) { const x = cxAt(sy + i) - K + Math.min(8, i); g.px(x, sy + i, o.sash || 'c3'); g.px(x + 1, sy + i, o.sash || 'c3'); } }
    else if (f === 'emblem') { g.rect(fr(sy + 4, 2), sy + 4, 2, 2, o.emblem || 'gold'); }
    else if (f === 'vest') { for (let y = sy; y <= waist - 1; y++) g.hline(cxAt(y) - K + (y === sy ? 1 : 0), fr(y, 3), y, o.vest || 'c3'); }
    else if (f === 'robot') { g.rect(sx + 1, sy + 3, 4, 4, 'ink', 0); g.px(sx + 2, sy + 4, 'eye', 3); g.px(sx + 3, sy + 4, 'eye', 3); g.px(sx + 3, sy + 5, 'red', 2); g.hline(cxAt(sy + 8) - K, fr(sy + 8), sy + 8, o.top, 1); }
    if (o.belt) { const y = waist; g.hline(cxAt(y) - K, fr(y), y, o.belt); if (o.belt !== 'leather') g.hline(cxAt(y) - K, fr(y), y - 1, o.belt); if (o.buckle) g.px(fr(y), y, o.buckle); if (o.obiKnot) { g.begin('obi', { edge: 1 }); g.rect(cxAt(y) - K - 3, y - 4, 3, 6, o.belt); g.px(cxAt(y) - K - 2, y - 2, o.belt, 1); } }
    if (o.bag) { g.begin('strap', {}); for (let i = 0; i <= n; i++) g.px(cxAt(sy + i) + F - Math.min(8, Math.round(i * 8 / n)), sy + i, 'leather', 1); }
    if (o.scarf) {
      g.begin('scarf', { edge: 1 });
      g.hline(sx - K, sx + F + 1, sy, o.scarf); g.hline(sx - K, sx + F + 1, sy + 1, o.scarf);
      const fl = lag[0] < -1 ? 1 : 0, up = Math.max(-2, Math.min(2, -lag[1]));
      for (let i = 0; i < 8; i++) { const yy = sy + 1 + (fl ? Math.round(Math.sin(i * 0.9) * 1) : Math.min(6, i)) + (fl ? up : 0); const xx = sx - K - 1 - (fl ? i : Math.min(2, i)); g.px(xx, yy, o.scarf); g.px(xx, yy + 1, o.scarf); }
    }
  }
  // 斬った跡:肩を中心に、角度 a0 → a1 の三日月(持ち物と同じ角度の決まり)
  function smear(g, cx, cy, r, a0, a1, thin) {
    g.begin('fx', { flat: 1, noline: 1, nosep: 1, nocast: 1 });
    for (let y = cy - r - 2; y <= cy + r + 2; y++) for (let x = cx - r - 2; x <= cx + r + 2; x++) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
      let a = Math.atan2(dx, -dy) * 180 / Math.PI; // 真上 0、前へ +
      if (a < a0 || a > a1) continue;
      const t = (a - a0) / (a1 - a0);           // 0 = 尾、1 = 刃先
      const w = (thin ? 2.2 : 4.5) * Math.pow(t, 1.3) + 0.6;
      if (d <= r + 0.5 && d >= r - w) g.px(x, y, 'fx', 2);
      else if (!thin && d < r - w && d >= r - w - 1.2 && t > 0.35) g.px(x, y, 'item', 3);
    }
  }
  // 倒れた姿(あお向け)/ lying on the back
  function lying(g, spec, o, sp, B, P, it, skin) {
    const gy = GROUND - (P.bounce || 0), px = 46;
    const head = PC.drawHead(spec, 'side', { lag: [0, 0], eyes: P.eyes });
    const legMat = (o.bottom === 'pants' || o.bottom === 'hakama') ? o.bmat : (o.legMat || skin);
    const tl = B.torso, sxx = px - tl;   // 肩の x
    g.at(0, 0);
    if (o.cape) { g.begin('cape', {}); g.rect(sxx - 2, gy - 1, tl + 8, 2, o.cape); }
    if (sp.tail) { g.begin('tail', { edge: 1 }); g.art(px + 2, gy - 2, ['KKKKKK..', 'KKKKKKWW', '.KKKKWWW'], PC.TAILKEY); }
    // 後ろ髪は地面に広がる
    const hair = PC.hairOf(spec);
    if (!hair.bald && hair.back >= 2 && !(PC.HATS[spec.hat] || {}).hidesHair) { g.begin('hairback', { flat: 1 }); g.rect(sxx - 16, gy - 1, 14 + hair.back * 3, 2, 'hair', 1); }
    if (!sp.legless) {
      g.begin('legfar', { flat: 1 }); g.rect(px, gy - 4, Math.round(B.thigh + B.shin) - 2, 3, legMat, 1); shoeLie(g, o, px + Math.round(B.thigh + B.shin) - 2, gy - 4, skin, 1);
      g.begin('legnear', {}); g.rect(px, gy - 2, Math.round(B.thigh + B.shin), 3, legMat); shoeLie(g, o, px + Math.round(B.thigh + B.shin), gy - 2, skin);
      if (o.bottom === 'skirt') { g.begin('skirt', { edge: 1 }); g.rect(px - 2, gy - 6, 9, 7, o.bmat); }
      else if (o.bottom === 'long' || o.bottom === 'hakama') { g.begin('skirt', { edge: 1 }); g.rect(px - 2, gy - 6, Math.round(B.thigh + B.shin), 7, o.bmat); if (o.hem) g.vline(px - 3 + Math.round(B.thigh + B.shin), gy - 6, gy, o.hem); }
      else if (o.bottom === 'shorts') { g.begin('shorts', {}); g.rect(px - 2, gy - 5, 7, 6, o.bmat); }
      else { g.begin('hips', { nosep: 1 }); g.rect(px - 2, gy - 5, 4, 6, o.bmat); }
    } else { g.begin('wisp', {}); for (let i = 0; i < 12; i++) g.vline(px + i, gy - 5 + Math.round(i * 0.4), gy - (i > 8 ? 1 : 0), o.top === 'skin' ? 'white' : o.top); }
    g.begin('torso', {});
    g.rect(sxx, gy - 8, tl - 2, 9, o.top);
    if (o.front === 'plate') { g.begin('plate', { rim: 1 }); g.rect(sxx, gy - 6, tl - 4, 7, o.plate || 'metal'); }
    if (o.front === 'bib' || o.front === 'apron') g.rect(sxx + 3, gy - 6, tl - 5, 4, o.front === 'bib' ? o.bmat : (o.trim || 'white'));
    if (o.belly) g.rect(sxx + 2, gy - 6, tl - 5, 3, o.belly);
    if (o.belt) g.rect(px - 4, gy - 6, o.belt === 'leather' ? 1 : 2, 7, o.belt);
    if (o.scarf) { g.begin('scarf', {}); g.rect(sxx, gy - 6, 2, 7, o.scarf); }
    // 頭を左へ 90 度倒す(顔が上)
    g.blit(head.front, sxx - 1 - (head.oy + 14), gy + 1 - (PC.HEAD.W - head.ox), { rot: 3 });
    g.at(0, 0);
    // 腕は体の上に置く
    g.begin('armnear', {});
    const slMat = o.sleeveMat || o.top;
    g.rect(sxx + 2, gy - 8, 6, 2, o.sleeve === 'none' ? skin : slMat);
    g.rect(sxx + 8, gy - 8, 3, 2, o.sleeve === 'long' || o.sleeve === 'wide' ? slMat : (o.glove || skin));
    g.begin('hand', {}); g.rect(sxx + 11, gy - 8, 2, 2, o.glove || skin);
    if (it) { g.begin('item', { nosep: 1 }); PC.drawItem(g, spec.weapon, px + 2, gy - 9, 90, { line: 0 }); }
  }
  function shoeLie(g, o, x, y, skin, sh) {
    const k = o.shoeKind || 'shoe', m = o.shoes;
    if (m === 'bare' || k === 'bare') { g.rect(x, y - 1, 2, 4, skin, sh); return; }
    if (k === 'geta' || k === 'sandal') { g.rect(x, y, 1, 3, o.sock || skin, sh); g.vline(x + 1, y - 1, y + 2, m, sh); return; }
    g.rect(x, y - 2, 2, 5, m, sh);
  }

  function tallFrames(spec) {
    const frames = [];
    ANIM_ORDER.forEach((name, row) => { ANIMS[name].frames.forEach((_, i) => { frames.push({ anim: name, index: i, row, col: i, grid: drawTall(spec, name, i) }); }); });
    return frames;
  }
  Object.assign(PC, { drawTall, tallFrames, TALL: { W: TW, H: TH, GROUND, ANIMS, ANIM_ORDER } });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
