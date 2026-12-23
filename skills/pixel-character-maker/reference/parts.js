// pixel-character-maker / parts.js — 部品の一覧:服・種族・耳・角・しっぽ・帽子・持ち物・小物
// Parts catalog: outfits, species, ears, horns, tails, hats, held items, accessories.
// 部品を足すときは、この表に 1 行足す(描く関数は 'front' | 'side' | 'back' の 3 つの向きを持つ)。
(function (root) {
  'use strict';
  const PC = root.PixelChar;

  // ---- 色の名前 / named colors -------------------------------------------
  const SKIN = { fair: '#fbd9bd', light: '#f6c9a4', tan: '#e0a070', brown: '#b9774c', dark: '#7d4d34', pale: '#e9e6f2', green: '#86c06c', red: '#d9584a', blue: '#6f9fd8', gray: '#b9c2cc', bone: '#eee8d5', purple: '#a08ad0' };
  const HAIRC = { black: '#2e2a3a', brown: '#5a3a2e', chestnut: '#8a5030', blonde: '#f0cf62', orange: '#e8853a', red: '#c8402f', pink: '#f08fb0', blue: '#4a78d0', navy: '#2f3f78', green: '#4fa35c', purple: '#8a5fc0', silver: '#c9d0dc', white: '#f1eee6', gray: '#9aa0ac', teal: '#3fa7a0' };
  const COLORS = { red: '#d9463e', crimson: '#b8303a', orange: '#ee8a34', yellow: '#f2c744', lime: '#a8cf45', green: '#4fa35c', forest: '#2f7350', teal: '#3fa7a0', sky: '#6cbbe6', blue: '#3f7fd0', navy: '#2f3f78', indigo: '#4b4ba8', purple: '#8a5fc0', pink: '#f08fb0', rose: '#e0607e', brown: '#8a5a3a', tan: '#c9a273', beige: '#e6d3ae', cream: '#f4ead0', white: '#f4f1ea', gray: '#9aa0ac', charcoal: '#4a4a5a', black: '#33303f', gold: '#f2c744', silver: '#c9d0dc' };
  function colorOf(v, table) {
    if (!v) return v;
    if (Array.isArray(v)) return v;
    if (v[0] === '#') return v;
    return (table && table[v]) || COLORS[v] || HAIRC[v] || SKIN[v] || v;
  }

  // ---- 服 / outfits --------------------------------------------------------
  // top 胴の素材 / sleeve 袖(long, short, none, wide)/ front 前の飾り / bottom 下(pants, shorts, skirt, long, hakama)
  // bmat 下の素材 / belt 帯 / shoes 靴の素材('bare' = はだし)/ shoeKind(shoe, boot, geta)/ colors 既定の色
  const OUTFITS = {
    tunic:    { top: 'c1', sleeve: 'short', bottom: 'pants', bmat: 'c2', belt: 'leather', buckle: 'gold', shoes: 'leather', shoeKind: 'boot', colors: { c1: 'green', c2: 'beige' } },
    tshirt:   { top: 'c1', sleeve: 'short', front: 'emblem', emblem: 'c3', bottom: 'shorts', bmat: 'c2', shoes: 'c3', colors: { c1: 'white', c2: 'navy', c3: 'red' } },
    hoodie:   { top: 'c1', sleeve: 'long', front: 'zip', trim: 'white', bottom: 'pants', bmat: 'c2', shoes: 'white', colors: { c1: 'orange', c2: 'charcoal' } },
    robe:     { top: 'c1', sleeve: 'wide', sleeveTrim: 'c3', bottom: 'long', bmat: 'c1', hem: 'c3', belt: 'c3', shoes: 'leather', colors: { c1: 'indigo', c3: 'gold' } },
    dress:    { top: 'c1', sleeve: 'short', bottom: 'long', bmat: 'c1', hem: 'c3', belt: 'c3', shoes: 'c3', colors: { c1: 'rose', c3: 'cream' } },
    kimono:   { top: 'c1', sleeve: 'wide', front: 'wrap', trim: 'white', bottom: 'long', bmat: 'c1', belt: 'c3', obiKnot: 1, shoes: 'red', shoeKind: 'geta', sock: 'white', colors: { c1: 'crimson', c3: 'gold' } },
    yukata:   { top: 'c1', sleeve: 'wide', front: 'wrap', trim: 'c2', bottom: 'long', bmat: 'c1', hem: 'c2', belt: 'c3', obiKnot: 1, shoes: 'wood', shoeKind: 'geta', colors: { c1: 'navy', c2: 'white', c3: 'yellow' } },
    miko:     { top: 'white', sleeve: 'wide', sleeveTrim: 'red', front: 'wrap', trim: 'red', bottom: 'hakama', bmat: 'red', shoes: 'red', shoeKind: 'geta', sock: 'white', colors: {} },
    samurai:  { top: 'c1', sleeve: 'wide', front: 'wrap', trim: 'white', bottom: 'hakama', bmat: 'c2', belt: 'c3', shoes: 'wood', shoeKind: 'geta', sock: 'white', colors: { c1: 'navy', c2: 'charcoal', c3: 'white' } },
    happi:    { top: 'c1', sleeve: 'short', front: 'wrap', trim: 'white', backEmblem: 'white', bottom: 'shorts', bmat: 'white', belt: 'white', shoes: 'wood', shoeKind: 'geta', colors: { c1: 'blue' } },
    ninja:    { top: 'c1', sleeve: 'long', front: 'wrap', trim: 'c2', bottom: 'pants', bmat: 'c1', belt: 'c3', scarf: 'c3', shoes: 'c2', glove: 'c2', neck: 'high', colors: { c1: 'navy', c2: 'charcoal', c3: 'red' } },
    armor:    { top: 'c1', sleeve: 'long', sleeveMat: 'metal', front: 'plate', pauldron: 'metal', bottom: 'pants', bmat: 'c2', belt: 'leather', shoes: 'metal', shoeKind: 'boot', glove: 'metal', colors: { c1: 'blue', c2: 'navy' } },
    postman:  { top: 'c1', sleeve: 'long', front: 'buttons', button: 'gold', cuff: 'c3', bottom: 'pants', bmat: 'c1', belt: 'leather', buckle: 'gold', shoes: 'leather', bag: 1, colors: { c1: 'forest', c3: 'red' } },
    fisher:   { top: 'c1', sleeve: 'short', front: 'bib', button: 'gold', bottom: 'pants', bmat: 'c2', shoes: 'c3', shoeKind: 'boot', colors: { c1: 'cream', c2: 'sky', c3: 'yellow' } },
    farmer:   { top: 'c1', sleeve: 'long', front: 'bib', button: 'gold', bottom: 'pants', bmat: 'c2', shoes: 'leather', shoeKind: 'boot', colors: { c1: 'red', c2: 'navy' } },
    sailor:   { top: 'c1', sleeve: 'short', front: 'sailor', trim: 'c2', tie: 'red', bottom: 'skirt', bmat: 'c2', pleats: 1, shoes: 'leather', sock: 'white', colors: { c1: 'white', c2: 'navy' } },
    gakuran:  { top: 'c1', sleeve: 'long', front: 'buttons', button: 'gold', neck: 'high', bottom: 'pants', bmat: 'c1', shoes: 'leather', colors: { c1: 'black' } },
    maid:     { top: 'c1', sleeve: 'short', front: 'apron', trim: 'white', bottom: 'long', bmat: 'c1', hem: 'white', shoes: 'leather', colors: { c1: 'charcoal' } },
    suit:     { top: 'c1', sleeve: 'long', front: 'tie', trim: 'white', tie: 'c3', bottom: 'pants', bmat: 'c1', shoes: 'leather', colors: { c1: 'charcoal', c3: 'red' } },
    chef:     { top: 'white', sleeve: 'long', front: 'buttons', button: 'c3', bottom: 'pants', bmat: 'c2', belt: 'white', shoes: 'leather', colors: { c2: 'charcoal', c3: 'red' } },
    merchant: { top: 'white', sleeve: 'long', front: 'vest', vest: 'c1', bottom: 'pants', bmat: 'c2', belt: 'c3', shoes: 'leather', colors: { c1: 'purple', c2: 'brown', c3: 'gold' } },
    stripe:   { top: 'c1', sleeve: 'short', front: 'stripe', stripe: 'white', bottom: 'pants', bmat: 'c2', shoes: 'leather', colors: { c1: 'blue', c2: 'white' } },
    monk:     { top: 'c1', sleeve: 'wide', front: 'sash', sash: 'c3', bottom: 'long', bmat: 'c1', shoes: 'wood', shoeKind: 'geta', colors: { c1: 'orange', c3: 'brown' } },
    mage:     { top: 'c1', sleeve: 'wide', sleeveTrim: 'c3', front: 'emblem', emblem: 'c3', bottom: 'long', bmat: 'c1', hem: 'c3', cape: 'c2', shoes: 'leather', colors: { c1: 'purple', c2: 'navy', c3: 'gold' } },
    hero:     { top: 'c1', sleeve: 'short', front: 'emblem', emblem: 'gold', bottom: 'pants', bmat: 'c2', belt: 'leather', buckle: 'gold', cape: 'c3', shoes: 'leather', shoeKind: 'boot', glove: 'leather', colors: { c1: 'blue', c2: 'white', c3: 'red' } },
    robot:    { top: 'c1', sleeve: 'long', front: 'robot', bottom: 'pants', bmat: 'c1', belt: 'c2', shoes: 'c2', shoeKind: 'boot', glove: 'c2', neck: 'high', colors: { c1: 'silver', c2: 'charcoal' } },
    fur:      { top: 'skin', sleeve: 'long', sleeveMat: 'skin', front: 'fur', belly: 'white', bottom: 'pants', bmat: 'skin', shoes: 'bare', neck: 'high', colors: {} },
    loincloth:{ top: 'skin', sleeve: 'none', bottom: 'shorts', bmat: 'c1', belt: 'c2', shoes: 'bare', neck: 'high', colors: { c1: 'yellow', c2: 'black' } },
    shroud:   { top: 'white', sleeve: 'wide', front: 'wrap', trim: 'c1', bottom: 'long', bmat: 'white', shoes: 'bare', colors: { c1: 'sky' } }
  };
  function outfitOf(spec) {
    let o = spec.outfit || 'tunic';
    if (typeof o === 'string') o = OUTFITS[o] || OUTFITS.tunic;
    else if (o.base) o = Object.assign({}, OUTFITS[o.base] || {}, o);
    o = Object.assign({ top: 'c1', sleeve: 'short', bottom: 'pants', bmat: 'c2', shoes: 'leather' }, o);
    const acc = spec.acc || [];
    if (acc.includes('scarf')) o.scarf = o.scarf || 'c3';
    if (acc.includes('cape')) o.cape = o.cape || 'c3';
    if (acc.includes('bag')) o.bag = 1;
    return o;
  }

  // ---- 種族 / species -------------------------------------------------------
  const SPECIES = {
    human:    {},
    elf:      { ears: 'elf' },
    fox:      { ears: 'fox', tail: 'fox' },
    cat:      { ears: 'cat', tail: 'cat' },
    rabbit:   { ears: 'rabbit', tail: 'bob' },
    dog:      { ears: 'dog', tail: 'dog' },
    wolf:     { ears: 'fox', tail: 'fox' },
    bear:     { ears: 'round' },
    tanuki:   { ears: 'round', tail: 'tanuki', mask: 1 },
    mouse:    { ears: 'round' },
    robot:    { bodyMat: 'metal', skin: 'gray', eyes: 'screen', noblush: 1, nomouth: 1, antenna: 1, bald: 1, noear: 1, nobeard: 1, nobrow: 1, outfit: 'robot' },
    kappa:    { skin: 'green', hairColor: '#2f6a4a', dish: 1, beak: 1, shell: 1, noblush: 1, nomouth: 1, hair: 'short', nobeard: 1, outfit: 'loincloth' },
    oni:      { skin: 'red', horns: 2, fang: 1, noblush: 1, outfit: 'loincloth' },
    tengu:    { skin: 'red', nose: 1, wings: 'dark', noblush: 1 },
    ghost:    { skin: 'pale', legless: 1, band: 1, noblush: 1, outfit: 'shroud' },
    skeleton: { skin: 'bone', bodyMat: 'skin', eyes: 'hollow', noblush: 1, bald: 1, noear: 1, bones: 1, nobeard: 1, nobrow: 1 },
    zombie:   { skin: '#9cbf8a', eyes: 'hollow', noblush: 1 },
    demon:    { horns: 'curl', tail: 'devil', wings: 'dark' },
    angel:    { halo: 1, wings: 'white' },
    dragon:   { horns: 2, tail: 'dragon' },
    cyclops:  { eyes: 'cyclops' },
    alien:    { skin: 'green', eyes: 'hollow', antennae: 1, bald: 1, noblush: 1, noear: 1, nomouth: 1 }
  };
  function speciesOf(spec) {
    const s = Object.assign({}, SPECIES[spec.species || 'human'] || {});
    if (spec.fur) { s.beast = 1; s.noblush = 1; s.noear = 1; }
    if (spec.tail) s.tail = spec.tail === 'none' ? null : spec.tail;
    if (spec.ears) s.ears = spec.ears === 'none' ? null : spec.ears;
    if (spec.horns) s.horns = spec.horns;
    if (spec.wings) s.wings = spec.wings;
    return s;
  }

  // spec の省いた所を埋める / fill defaults
  function normalize(spec) {
    if (spec && spec.__norm) return spec;
    const s = Object.assign({}, spec || {});
    const sp = SPECIES[s.species || 'human'] || {};
    if (!s.outfit) s.outfit = sp.outfit || (s.fur ? 'fur' : 'tunic');
    if (!s.hair) s.hair = sp.bald ? 'bald' : (sp.hair || 'short');
    const o = typeof s.outfit === 'string' ? OUTFITS[s.outfit] : (s.outfit.base ? OUTFITS[s.outfit.base] : s.outfit);
    const colors = {};
    const oc = (o && o.colors) || {};
    for (const k in oc) colors[k] = colorOf(oc[k]);
    if (sp.skin) colors.skin = colorOf(sp.skin, SKIN);
    const uc = s.colors || {};
    for (const k in uc) colors[k] = colorOf(uc[k], k === 'skin' ? SKIN : (k === 'hair' ? HAIRC : COLORS));
    if (s.skin) colors.skin = colorOf(s.skin, SKIN);
    if (s.fur) colors.skin = colorOf(s.fur, HAIRC);
    if (s.hairColor) colors.hair = colorOf(s.hairColor, HAIRC);
    if (s.eyeColor) colors.eye = colorOf(s.eyeColor, COLORS);
    if (sp.hairColor && !s.hairColor && !uc.hair) colors.hair = sp.hairColor;
    if (s.age === 'elder' && !s.hairColor && !uc.hair) colors.hair = HAIRC.silver;
    if (s.fur && !s.hairColor && !uc.hair) colors.hair = colors.skin;
    s.colors = colors;
    s.acc = s.acc || [];
    s.style = s.style || 'chibi';
    Object.defineProperty(s, '__norm', { value: true, enumerable: false });
    return s;
  }

  // ---- 耳・角・顔の特徴 / ears, horns, face features ------------------------
  function mirror2(g, fn) { fn(x => x, 1); fn(x => 15 - x, -1); }
  function drawHeadExtras(back, g, spec, sp, view, phase, opt) {
    const hat = PC.HATS[spec.hat];
    const hideEars = hat && hat.hidesEars;
    if (phase === 'face') {
      if (sp.beast && view !== 'back') {
        g.begin('muzzle', { nosep: 1, flat: 1 });
        if (view === 'front') { g.rows(0, 9, [[6, 9], [5, 10], [5, 10], [6, 9]], 'white', 2); g.rect(7, 9, 2, 1, 'ink', 0); g.px(7, 11, 'white', 1); g.px(8, 11, 'white', 1); }
        else { g.rows(0, 9, [[13, 16], [12, 16], [12, 16], [13, 15]], 'white', 2); g.px(16, 9, 'ink', 0); g.px(15, 11, 'white', 1); }
      }
      if (sp.mask && view !== 'back') { // たぬきの目のまわり
        g.begin('mask', { nosep: 1, flat: 1 });
        if (view === 'front') { g.rect(3, 6, 4, 4, 'skin', 1); g.rect(9, 6, 4, 4, 'skin', 1); PC_eye(g, spec, sp, view, opt); }
        else { g.rect(10, 6, 5, 4, 'skin', 1); PC_eye(g, spec, sp, view, opt); }
      }
      if (sp.beak && view !== 'back') {
        g.begin('beak', { rim: 1 });
        if (view === 'front') g.rows(0, 10, [[6, 9], [5, 10], [7, 8]], 'gold'); else g.rows(0, 10, [[13, 17], [13, 16]], 'gold');
      }
      if (sp.nose && view !== 'back') {
        g.begin('nose', {});
        if (view === 'front') { g.rect(7, 9, 2, 3, 'skin', 1); g.px(7, 9, 'skin', 3); } else { g.rect(14, 9, 6, 2, 'skin', 2); g.hline(15, 19, 10, 'skin', 1); }
      }
      if (sp.fang && view !== 'back') { if (view === 'front') { g.px(6, 11, 'white', 2); g.px(9, 11, 'white', 2); } else g.px(13, 11, 'white', 2); }
      if (sp.bones && view !== 'back') { if (view === 'front') { g.px(7, 10, 'ink', 0); g.px(8, 10, 'ink', 0); g.hline(5, 10, 12, 'skin', 0); for (const x of [6, 8, 10]) g.px(x, 12, 'white', 2); } else { g.px(15, 10, 'ink', 0); g.hline(11, 14, 12, 'skin', 0); } }
      if (spec.acc && spec.acc.includes('glasses') && view !== 'back') {
        g.begin('glasses', { flat: 1, nosep: 1 });
        if (view === 'front') { for (const x0 of [3, 9]) { g.hline(x0, x0 + 3, 6, 'ink', 0); g.hline(x0, x0 + 3, 10, 'ink', 0); g.vline(x0, 7, 9, 'ink', 0); g.vline(x0 + 3, 7, 9, 'ink', 0); } g.px(7, 8, 'ink', 0); g.px(8, 8, 'ink', 0); }
        else { g.hline(11, 14, 6, 'ink', 0); g.hline(11, 14, 10, 'ink', 0); g.vline(11, 7, 9, 'ink', 0); g.vline(14, 7, 9, 'ink', 0); g.hline(7, 10, 7, 'ink', 0); }
      }
      if (spec.acc && spec.acc.includes('mask') && view !== 'back') { // 口あて
        g.begin('facemask', {});
        if (view === 'front') g.rows(0, 9, [[2, 13], [2, 13], [3, 12], [4, 11], [5, 10]], 'c2'); else g.rows(0, 9, [[8, 15], [8, 15], [8, 14], [9, 13], [10, 12]], 'c2');
      }
      return;
    }
    if (phase === 'back') {
      // 横向きの奥の耳
      if (view === 'side' && sp.ears && !hideEars) { back.begin('earfar', { flat: 1 }); ear(back, sp.ears, 'side-far'); }
      return;
    }
    if (phase === 'ears') {
      if (sp.band && view !== 'back') { g.begin('band', { rim: 0 }); if (view === 'front') { g.hline(1, 14, 3, 'white'); g.rows(0, 0, [[7, 8], [6, 9], [5, 10]], 'white'); } else { g.hline(1, 15, 3, 'white'); g.rows(0, 0, [[12, 13], [11, 14], [10, 15]], 'white'); } }
      if (sp.band && view === 'back') { g.begin('band', {}); g.hline(0, 15, 3, 'white'); }
      return;
    }
    if (phase === 'top') {
      if (sp.ears && !hideEars) { g.begin('ears', { edge: 1, nocast: 1, nosep: 1 }); ear(g, sp.ears, view); }
      if (sp.horns && !hideEars) {
        g.begin('horns', { rim: 1, nosep: 1 });
        const hm = 'gold';
        if (sp.horns === 'curl') {
          if (view === 'side') g.art(5, -3, ['.KK..', 'K.KK.', '..KK.', '.KKK.'], { K: [hm, 2] });
          else mirror2(g, (X) => { g.px(X(2), -3, hm); g.px(X(1), -2, hm); g.px(X(1), -1, hm); g.px(X(2), -1, hm); g.px(X(2), 0, hm); g.px(X(3), 0, hm); g.px(X(3), -3, hm); });
        } else if (sp.horns === 1) {
          if (view === 'side') g.rows(0, -4, [[12, 12], [11, 12], [10, 12], [10, 12]], hm); else g.rows(0, -4, [[8, 8], [7, 8], [7, 8], [6, 9]], hm);
        } else {
          if (view === 'side') { g.rows(0, -3, [[10, 10], [9, 10], [9, 11]], hm); }
          else mirror2(g, (X) => { g.px(X(3), -3, hm); g.px(X(3), -2, hm); g.px(X(4), -2, hm); g.px(X(3), -1, hm); g.px(X(4), -1, hm); g.px(X(5), -1, hm); });
        }
      }
      if (sp.dish) {
        g.begin('dish', { rim: 1 });
        if (view === 'side') { g.hline(4, 11, -1, 'white'); g.hline(3, 12, 0, 'white'); g.hline(5, 10, -1, 'item', 3); }
        else { g.hline(5, 10, -1, 'white'); g.hline(4, 11, 0, 'white'); g.hline(6, 9, -1, 'item', 3); }
      }
      if (sp.antenna) {
        g.begin('antenna', {});
        const x = view === 'side' ? 5 : 8;
        g.vline(x, -3, -1, 'metal', 1); g.rect(x - 1, -5, 2, 2, 'red', 2); g.px(x - 1, -5, 'red', 3);
        if (view !== 'side') { g.rect(-1, 6, 1, 4, 'metal', 1); g.rect(16, 6, 1, 4, 'metal', 1); } else { g.begin('bolt', { rim: 1 }); g.rect(5, 7, 3, 3, 'metal', 2); g.px(6, 8, 'metal', 0); }
      }
      if (sp.antennae) {
        g.begin('antennae', {});
        if (view === 'side') { g.px(8, -1, 'skin'); g.px(9, -2, 'skin'); g.px(10, -3, 'skin'); g.rect(10, -5, 2, 2, 'item', 3); }
        else mirror2(g, (X) => { g.px(X(4), -1, 'skin'); g.px(X(3), -2, 'skin'); g.px(X(2), -3, 'skin'); g.px(X(2), -4, 'item', 3); g.px(X(1), -4, 'item', 3); });
      }
      if (sp.halo) {
        g.begin('halo', { flat: 1, nosep: 1, nocast: 1 });
        g.hline(5, 10, -5, 'gold', 3); g.px(4, -4, 'gold', 2); g.px(11, -4, 'gold', 2); g.hline(5, 10, -3, 'gold', 2);
      }
    }
  }
  function PC_eye(g, spec, sp, view, opt) { // 模様の上に目を描き直す
    const e = (opt && opt.eyes) || spec.eyes || sp.eyes || 'round';
    const art = PC.EYES[e] || PC.EYES.round;
    const key = { K: ['ink', 0], E: ['eye', 2], e: ['eye', 3], W: ['white', 2] };
    const put = (x, mir) => { for (let j = 0; j < art.length; j++) for (let i = 0; i < Math.min(2, art[j].length); i++) { const k = key[art[j][i]]; if (k) g.px(mir ? x + 1 - i : x + i, 7 + j, k[0], k[1]); } };
    if (view === 'front') { put(4, false); put(10, true); } else put(12, true);
  }
  function ear(g, kind, view) {
    const K = { K: ['hair', 2], W: ['white', 2], D: ['hair', 0], S: ['skin', 2], P: ['skin', 1] };
    const far = view === 'side-far';
    if (far) {
      if (kind === 'fox') g.art(8, -4, ['..K..', '.KKK.', '.KKKK', 'KKKKK'], { K: ['hair', 1] });
      else if (kind === 'cat') g.art(8, -3, ['..K..', '.KKK.', 'KKKKK'], { K: ['hair', 1] });
      else if (kind === 'rabbit') g.art(9, -8, ['.KK', 'KKK', 'KKK', 'KKK', 'KKK', 'KKK', 'KKK', 'KKK'], { K: ['hair', 1] });
      else if (kind === 'round') g.ell(10.5, -0.5, 2.2, 2.2, 'hair', 1);
      return;
    }
    if (kind === 'fox') {
      if (view === 'side') g.art(3, -5, ['..D..', '.KKK.', '.KWK.', 'KKWKK', 'KKKKK'], K);
      else { g.art(0, -5, ['..D..', '.KKK.', '.KWK.', 'KKWKK', 'KKKKK'], view === 'back' ? Object.assign({}, K, { W: K.K }) : K); g.art(11, -5, ['..D..', '.KKK.', '.KWK.', 'KKWKK', 'KKKKK'], view === 'back' ? Object.assign({}, K, { W: K.K }) : K); }
    } else if (kind === 'cat') {
      if (view === 'side') g.art(3, -3, ['..K..', '.KPK.', 'KKPKK'], K);
      else { const k2 = view === 'back' ? Object.assign({}, K, { P: K.K }) : K; g.art(0, -3, ['.K...', 'KPK..', 'KPPK.', 'KKKKK'], k2); g.art(11, -3, ['...K.', '..KPK', '.KPPK', 'KKKKK'], k2); }
    } else if (kind === 'rabbit') {
      const k2 = view === 'back' ? Object.assign({}, K, { P: K.K }) : K;
      const a = ['.K.', 'KPK', 'KPK', 'KPK', 'KPK', 'KPK', 'KKK', 'KKK', 'KKK'];
      if (view === 'side') g.art(4, -8, a, k2); else { g.art(2, -8, a, k2); g.art(11, -8, a, k2); }
    } else if (kind === 'dog') {
      if (view === 'side') g.art(3, 1, ['.KKK', 'KKKK', 'KKKK', 'KKKK', 'KKKK', '.KKK', '..K.'], K);
      else { g.art(-2, 1, ['.KK', 'KKK', 'KKK', 'KKK', 'KKK', 'KK.', '.K.'], K); g.art(15, 1, ['KK.', 'KKK', 'KKK', 'KKK', 'KKK', '.KK', '.K.'], K); }
    } else if (kind === 'round') {
      if (view === 'side') { g.ell(4.5, -0.5, 2.3, 2.3, 'hair'); g.px(4, -1, 'skin', 1); g.px(5, -1, 'skin', 1); }
      else { g.ell(1.5, -0.5, 2.3, 2.3, 'hair'); g.ell(13.5, -0.5, 2.3, 2.3, 'hair'); if (view === 'front') { g.px(1, -1, 'skin', 1); g.px(2, -1, 'skin', 1); g.px(13, -1, 'skin', 1); g.px(14, -1, 'skin', 1); } }
    } else if (kind === 'elf') {
      if (view === 'side') g.art(2, 5, ['S....', '.SS..', '..SSS', '...SS'], K);
      else { g.art(-3, 5, ['S..', '.SS', '.SS', '..S'], K); g.art(16, 5, ['..S', 'SS.', 'SS.', 'S..'], K); }
    }
  }

  // ---- 帽子 / hats -----------------------------------------------------------
  // draw(g, back, spec, view)。hidesHair: 1 = 前髪だけ出す、'all' = 髪を全部かくす。hidesEars = けものの耳をかくす
  const HATS = {};
  function hatDef(name, def) { HATS[name] = def; }

  hatDef('straw', { draw(g, b, spec, view) { // 麦わら帽子
    g.begin('hat', { rim: 1 });
    g.rows(0, -3, [[4, 11], [3, 12], [2, 13], [2, 13]], 'hat');
    g.hline(2, 13, 0, 'red', 2);
    g.begin('brim', { rim: 1 });
    const sh = view === 'side' ? 1 : 0;
    g.hline(-3 + sh, 18 + sh, 1, 'hat'); g.hline(-4 + sh, 19 + sh, 2, 'hat');
    for (let x = -3; x <= 18; x += 3) g.px(x + sh, 2, 'hat', 1);
  } });
  hatDef('cap', { hidesHair: 1, draw(g, b, spec, view) { // 郵便屋・駅員の制帽
    g.begin('hat', { rim: 1 });
    g.rows(0, -3, [[2, 13], [0, 15], [0, 15], [0, 15], [1, 14]], 'hat');
    g.hline(1, 14, 1, 'red', 2);
    if (view === 'front') { g.rect(7, -2, 2, 2, 'gold', 2); g.begin('visor', {}); g.hline(1, 14, 2, 'ink', 0); g.hline(2, 13, 3, 'ink', 0); }
    else if (view === 'side') { g.rect(12, -2, 2, 2, 'gold', 2); g.begin('visor', {}); g.hline(9, 18, 2, 'ink', 0); g.hline(10, 18, 3, 'ink', 0); }
  } });
  hatDef('ballcap', { hidesHair: 1, draw(g, b, spec, view) { // 野球帽
    g.begin('hat', { rim: 1 });
    g.rows(0, -2, [[3, 12], [1, 14], [0, 15], [0, 15]], 'hat');
    if (view === 'front') { g.px(7, -2, 'white'); g.px(8, -2, 'white'); g.begin('visor', {}); g.hline(1, 14, 2, 'hat', 1); g.hline(2, 13, 3, 'hat', 1); }
    else if (view === 'side') { g.begin('visor', {}); g.hline(9, 19, 2, 'hat', 1); g.hline(12, 19, 3, 'hat', 1); }
    else { g.rect(6, 1, 4, 1, 'hat', 1); }
  } });
  hatDef('witch', { draw(g, b, spec, view) { // 魔女の帽子
    g.begin('hat', { rim: 1 });
    g.rows(0, -11, [[11, 12], [10, 12], [9, 11], [8, 11], [7, 10], [6, 10], [5, 10], [4, 11], [4, 11], [3, 12], [3, 12]], 'hat');
    g.hline(3, 12, -1, 'c3', 2); g.rect(7, -1, 2, 1, 'gold', 2);
    g.begin('brim', { rim: 1 });
    g.hline(-3, 18, 0, 'hat'); g.hline(-4, 19, 1, 'hat'); g.hline(-2, 17, 2, 'hat');
  } });
  hatDef('wizard', { draw(g, b, spec, view) { // とんがり帽子(つばなし)
    g.begin('hat', { rim: 1 });
    g.rows(0, -9, [[7, 8], [6, 8], [6, 9], [5, 9], [4, 10], [4, 11], [3, 12], [2, 13], [1, 14], [0, 15], [0, 15]], 'hat');
    g.px(8, -6, 'gold'); g.px(5, -2, 'gold'); g.px(10, -3, 'gold'); g.hline(0, 15, 1, 'c3');
  } });
  hatDef('helmet', { hidesHair: 'all', hidesEars: 1, draw(g, b, spec, view) { // 騎士のかぶと
    g.begin('hat', { rim: 1 });
    if (view === 'front') { g.rows(0, -1, [[4, 11], [2, 13], [1, 14], [0, 15], [0, 15], [0, 15], [0, 2], [0, 2], [0, 2], [0, 2], [0, 2], [1, 3]], 'metal'); g.rows(0, 5, [[13, 15], [13, 15], [13, 15], [13, 15], [13, 15], [12, 14]], 'metal'); g.vline(7, 3, 6, 'metal'); g.vline(8, 3, 6, 'metal'); g.hline(0, 15, 4, 'metal', 1); }
    else if (view === 'side') { g.rows(0, -1, [[4, 11], [2, 13], [1, 14], [0, 15], [0, 15], [0, 16], [0, 9], [0, 8], [0, 8], [0, 8], [0, 8], [1, 9]], 'metal'); g.hline(0, 16, 4, 'metal', 1); }
    else { g.rows(0, -1, [[4, 11], [2, 13], [1, 14], [0, 15], [0, 15], [0, 15], [0, 15], [0, 15], [0, 15], [0, 15], [0, 15], [1, 14]], 'metal'); g.hline(0, 15, 4, 'metal', 1); }
    g.begin('plume', { edge: 1 });
    if (view === 'side') g.art(1, -5, ['.RRRR...', 'RRRRRRR.', 'RR..RRRR', 'R.....RR'], { R: ['red', 2] }); else g.rows(0, -5, [[7, 8], [6, 9], [7, 8], [7, 8]], 'red');
  } });
  hatDef('kabuto', { hidesHair: 'all', hidesEars: 1, draw(g, b, spec, view) { // 武将のかぶと
    g.begin('hat', { rim: 1 });
    if (view === 'back') { g.rows(0, -1, [[4, 11], [2, 13], [1, 14], [0, 15], [0, 15], [0, 15], [-1, 16], [-1, 16], [-2, 17], [-2, 17], [-2, 17]], 'hat'); for (const y of [5, 7, 9]) g.hline(-2, 17, y, 'hat', 1); }
    else if (view === 'front') { g.rows(0, -1, [[4, 11], [2, 13], [1, 14], [0, 15], [0, 15]], 'hat'); g.hline(0, 15, 4, 'gold'); for (let y = 5; y <= 9; y++) { g.hline(-2 + (y < 6 ? 1 : 0), 0, y, 'hat', y % 2 ? 2 : 1); g.hline(15, 17 - (y < 6 ? 1 : 0), y, 'hat', y % 2 ? 2 : 1); } }
    else { g.rows(0, -1, [[4, 11], [2, 13], [1, 14], [0, 15], [0, 16]], 'hat'); g.hline(8, 16, 4, 'gold'); for (let y = 5; y <= 9; y++) g.hline(-2 + (y < 6 ? 1 : 0), 7, y, 'hat', y % 2 ? 2 : 1); }
    g.begin('crest', { rim: 1, nosep: 1 });
    if (view === 'front') g.art(2, -6, ['K..........K', 'K..........K', 'KK........KK', '.KK......KK.', '..KKK..KKK..', '....KKKK....'], { K: ['gold', 2] });
    else if (view === 'side') g.art(11, -6, ['..K', '..K', '.KK', '.KK', 'KK.', 'K..'], { K: ['gold', 2] });
  } });
  hatDef('hachimaki', { draw(g, b, spec, view) { // はちまき
    g.begin('band', {});
    if (view === 'front') { g.hline(0, 15, 3, 'hat'); g.hline(0, 15, 4, 'hat'); }
    else if (view === 'side') { g.hline(0, 15, 3, 'hat'); g.hline(0, 15, 4, 'hat'); g.art(-4, 3, ['.KKK', 'KK..', '.KKK', 'K...'], { K: ['hat', 2] }); }
    else { g.hline(0, 15, 3, 'hat'); g.hline(0, 15, 4, 'hat'); g.art(5, 5, ['.KK.', 'K..K', 'K..K', 'K...'], { K: ['hat', 2] }); }
  } });
  hatDef('hood', { hidesHair: 1, hidesEars: 1, draw(g, b, spec, view) { // フード
    g.begin('hat', { edge: 1 });
    if (view === 'front') { g.rows(0, -1, [[4, 11], [2, 13], [0, 15], [-1, 16], [-1, 16]], 'c1'); for (let y = 4; y <= 13; y++) { g.hline(-1, y < 6 ? 1 : 0, y, 'c1'); g.hline(y < 6 ? 14 : 15, 16, y, 'c1'); } g.hline(1, 3, 13, 'c1'); g.hline(12, 14, 13, 'c1'); }
    else if (view === 'side') { g.rows(0, -1, [[3, 12], [1, 14], [0, 15], [-1, 15], [-1, 15]], 'c1'); for (let y = 4; y <= 13; y++) g.hline(-1, y < 6 ? 9 : 7, y, 'c1'); g.px(-2, 2, 'c1'); g.px(-2, 3, 'c1'); }
    else { g.rows(0, -1, [[4, 11], [2, 13], [0, 15], [-1, 16]], 'c1'); for (let y = 3; y <= 13; y++) g.hline(-1, 16, y, 'c1'); g.vline(7, 5, 12, 'c1', 1); }
  } });
  hatDef('ribbon', { draw(g, b, spec, view) { // 大きなリボン
    g.begin('ribbon', { edge: 1, nocast: 1 });
    if (view === 'side') g.art(-3, -2, ['KK...', 'KKKK.', 'KKKKK', 'KKK..', 'K....'], { K: ['hat', 2] });
    else { g.art(1, -4, ['KK..........KK', 'KKKK......KKKK', 'KKKKKK..KKKKKK', '.KKKKKKKKKKKK.', '..KKKK..KKKK..'], { K: ['hat', 2] }); g.rect(7, -2, 2, 2, 'hat', 1); }
  } });
  hatDef('crown', { draw(g, b, spec, view) { // 王冠
    g.begin('hat', { rim: 1 });
    g.art(3, -4, ['K..K..K..K', 'K..K..K..K', 'KKKKKKKKKK', 'KKKKKKKKKK'], { K: ['gold', 2] });
    g.px(4, -1, 'red'); g.px(7, -1, 'item'); g.px(8, -1, 'item'); g.px(11, -1, 'red');
  } });
  hatDef('kasa', { draw(g, b, spec, view) { // 編み笠・すげ笠
    g.begin('hat', { rim: 1 });
    g.rows(0, -5, [[7, 8], [5, 10], [3, 12], [1, 14], [-1, 16], [-3, 18], [-5, 20]], 'hat');
    for (let i = 0; i < 6; i++) { g.px(7 - i * 2 + 1, -4 + i, 'hat', 1); g.px(8 + i * 2 - 1, -4 + i, 'hat', 1); }
    g.hline(-5, 20, 2, 'hat', 1);
  } });
  hatDef('beret', { draw(g, b, spec, view) { // ベレー帽
    g.begin('hat', { rim: 1 });
    g.rows(0, -3, [[5, 13], [2, 15], [0, 16], [0, 16], [1, 14]], 'hat'); g.px(9, -4, 'hat'); g.px(10, -4, 'hat');
  } });
  hatDef('tophat', { draw(g, b, spec, view) { // シルクハット
    g.begin('hat', { rim: 1 });
    g.rect(3, -8, 10, 9, 'hat'); g.hline(3, 12, -1, 'c3'); g.hline(3, 12, 0, 'c3');
    g.begin('brim', { rim: 1 }); g.hline(-1, 16, 1, 'hat'); g.hline(0, 15, 2, 'hat');
  } });
  hatDef('chef', { hidesHair: 1, draw(g, b, spec, view) { // コック帽
    g.begin('hat', { rim: 0 });
    g.rows(0, -8, [[3, 12], [1, 14], [0, 15], [0, 15], [1, 14], [2, 13], [2, 13], [2, 13], [2, 13], [2, 13]], 'white');
    for (const x of [5, 8, 11]) g.vline(x, -3, 0, 'white', 1);
    g.hline(2, 13, 1, 'white', 1);
  } });
  hatDef('bandana', { hidesHair: 1, draw(g, b, spec, view) { // バンダナ
    g.begin('hat', { edge: 1 });
    g.rows(0, -1, [[4, 11], [2, 13], [1, 14], [0, 15], [0, 15]], 'hat');
    if (view !== 'front') g.art(view === 'side' ? -3 : 6, view === 'side' ? 3 : 4, view === 'side' ? ['.KK', 'KK.', 'K..'] : ['KKKK', 'K..K', 'K...'], { K: ['hat', 2] });
    for (const x of [3, 7, 11]) g.px(x, 1, 'white');
  } });
  hatDef('flower', { draw(g, b, spec, view) { // 髪の花かざり
    g.begin('flower', { flat: 1, nosep: 1 });
    const x = view === 'side' ? 5 : (view === 'back' ? 1 : 12), y = 1;
    g.art(x, y, ['.K.', 'KYK', '.K.'], { K: ['hat', 2], Y: ['gold', 2] }); g.px(x, y, 'hat', 3);
  } });
  hatDef('goggles', { draw(g, b, spec, view) { // 額のゴーグル
    g.begin('band', {}); g.hline(0, 15, 3, 'leather');
    g.begin('lens', { rim: 1, flat: 1 });
    if (view === 'front') { g.rect(2, 2, 5, 3, 'metal'); g.rect(9, 2, 5, 3, 'metal'); g.rect(3, 3, 3, 1, 'item', 3); g.rect(10, 3, 3, 1, 'item', 3); }
    else if (view === 'side') { g.rect(10, 2, 5, 3, 'metal'); g.rect(11, 3, 3, 1, 'item', 3); }
  } });
  hatDef('foxmask', { draw(g, b, spec, view) { // 頭の横に付けた狐の面
    g.begin('mask', { rim: 0, flat: 1 });
    const K = { W: ['white', 2], R: ['red', 2], K: ['ink', 0], D: ['white', 1] };
    if (view === 'front') g.art(9, -4, ['W....W.', 'WW..WW.', 'WWWWWW.', 'WKWWKWD', 'WWRRWWD', '.WWWWD.', '..WWD..'], K);
    else if (view === 'side') g.art(0, -3, ['W...W', 'WW.WW', 'WWWWW', 'KWWKW', 'WRRWW', '.WWW.'], K);
    else g.art(-1, 3, ['RR', 'RR'], K);
  } });
  hatDef('headphones', { draw(g, b, spec, view) { // ヘッドホン
    g.begin('band', { rim: 1 });
    if (view === 'side') { g.rows(0, -1, [[4, 9], [3, 4]], 'hat'); g.vline(3, 1, 5, 'hat'); g.begin('cup', { rim: 1 }); g.rect(4, 5, 5, 6, 'hat'); g.rect(5, 6, 3, 4, 'c3'); }
    else { g.hline(3, 12, -1, 'hat'); g.px(2, 0, 'hat'); g.px(13, 0, 'hat'); g.px(1, 1, 'hat'); g.px(14, 1, 'hat'); g.begin('cup', { rim: 1 }); g.rect(-2, 5, 3, 6, 'hat'); g.rect(15, 5, 3, 6, 'hat'); g.vline(-2, 6, 9, 'c3'); g.vline(17, 6, 9, 'c3'); g.vline(0, 2, 4, 'hat'); g.vline(15, 2, 4, 'hat'); }
  } });
  hatDef('nurse', { draw(g, b, spec, view) { // ナースキャップ
    g.begin('hat', {}); g.rows(0, -2, [[5, 10], [4, 11], [4, 11]], 'white'); if (view !== 'back') { const x = view === 'side' ? 9 : 7; g.rect(x, -1, 2, 1, 'red'); }
  } });
  hatDef('kanzashi', { draw(g, b, spec, view) { // かんざし
    g.begin('pin', { flat: 1, nosep: 1 });
    if (view === 'side') { g.line(-2, 0, 3, 3, 'gold', 2, 1); g.rect(-3, -1, 2, 2, 'red', 2); g.px(-3, 2, 'hat', 2); g.px(-3, 3, 'hat', 2); }
    else { const x = view === 'back' ? 2 : 13; g.line(x - 1, 2, x + 3, -1, 'gold', 2, 1); g.rect(x + 3, -2, 2, 2, 'red', 2); g.px(x + 4, 1, 'hat', 2); g.px(x + 4, 2, 'hat', 2); }
  } });

  // ---- 背中・腰の小物としっぽ(2 頭身)/ back items and tails for the chibi ----
  // c: {g, spec, o, sp, view, pose, by}。layer で前後を分ける
  function drawBackItems(c, kind, layer) {
    if (kind !== 'chibi') return;
    const { g, spec, sp, view, pose, by } = c;
    const acc = spec.acc || [], st = pose.step, ty = 18 + by;
    const tail = sp.tail;
    if (layer === 'behind' && view === 'front') {
      if (sp.wings) wingsChibi(g, sp.wings, ty, 'front');
      if (tail) { g.begin('tail', { edge: 1 }); tailChibi(g, tail, 'front', ty, st); }
      if (sp.shell) { g.begin('shell', {}); g.rect(11, ty, 10, 6, 'c2'); }
      if (acc.includes('backpack')) { g.begin('pack', {}); g.rect(11, ty, 1, 5, 'red'); g.rect(20, ty, 1, 5, 'red'); }
      if (acc.includes('quiver')) { g.begin('quiver', {}); g.rect(19, ty - 3, 3, 3, 'leather'); g.px(20, ty - 4, 'white'); g.px(21, ty - 5, 'white'); g.px(19, ty - 4, 'red'); }
      if (acc.includes('swordback')) { g.begin('sb', {}); g.line(22, ty - 3, 19, ty, 'leather', 2, 1); g.rect(21, ty - 4, 3, 1, 'gold'); g.px(23, ty - 5, 'metal', 1); }
    }
    if (layer === 'front' && view === 'back') {
      if (acc.includes('bag') || c.o.bag) { g.begin('bag', { rim: 1 }); g.rect(9, ty + 4, 4, 4, 'leather'); g.px(10, ty + 5, 'gold'); }
      if (acc.includes('basket')) { g.begin('bag', { rim: 1 }); g.rect(9, ty + 4, 4, 4, 'wood'); g.hline(9, 12, ty + 5, 'wood', 1); }
      if (sp.shell) { g.begin('shell', { rim: 1 }); g.rows(0, ty, [[12, 19], [11, 20], [11, 20], [11, 20], [11, 20], [12, 19]], 'c2'); g.px(14, ty + 2, 'c2', 1); g.px(17, ty + 2, 'c2', 1); g.px(15, ty + 4, 'c2', 1); g.hline(13, 18, ty + 1, 'c2', 3); }
      if (acc.includes('backpack')) { g.begin('pack', { rim: 1 }); g.rect(12, ty, 8, 6, 'red'); g.hline(12, 19, ty + 2, 'red', 1); g.px(15, ty + 3, 'gold'); g.px(16, ty + 3, 'gold'); }
      if (acc.includes('quiver')) { g.begin('quiver', { rim: 1 }); g.line(13, ty, 17, ty + 5, 'leather', 2, 2); g.px(12, ty - 1, 'white'); g.px(13, ty - 2, 'red'); g.px(11, ty - 2, 'white'); }
      if (acc.includes('swordback')) { g.begin('sb', {}); g.line(11, ty - 2, 19, ty + 5, 'leather', 2, 2); g.rect(9, ty - 3, 4, 1, 'gold'); g.px(9, ty - 5, 'metal'); g.px(10, ty - 4, 'metal'); }
      if (sp.wings) wingsChibi(g, sp.wings, ty, 'back');
      if (tail) { g.begin('tail', { edge: 1 }); tailChibi(g, tail, 'back', ty, st); }
    }
    if (layer === 'side-behind') {
      if (sp.wings) wingsChibi(g, sp.wings, ty, 'side');
      if (tail) { g.begin('tail', { edge: 1 }); tailChibi(g, tail, 'side', ty, st); }
      if (sp.shell) { g.begin('shell', { rim: 1 }); g.rows(0, ty, [[11, 13], [10, 13], [10, 13], [10, 13], [10, 13], [11, 13]], 'c2'); }
      if (acc.includes('backpack')) { g.begin('pack', { rim: 1 }); g.rect(10, ty, 3, 6, 'red'); g.px(10, ty + 2, 'red', 1); }
      if (acc.includes('quiver')) { g.begin('quiver', { rim: 1 }); g.line(10, ty - 1, 12, ty + 4, 'leather', 2, 2); g.px(9, ty - 2, 'white'); g.px(10, ty - 3, 'red'); }
      if (acc.includes('swordback')) { g.begin('sb', {}); g.line(9, ty - 2, 13, ty + 5, 'leather', 2, 2); g.rect(8, ty - 3, 3, 1, 'gold'); }
    }
    if (layer === 'side-front') {
      if (acc.includes('bag') || c.o.bag) { g.begin('bag', { rim: 1 }); g.rect(13, ty + 4, 4, 4, 'leather'); g.px(14, ty + 5, 'gold'); }
      if (acc.includes('basket')) { g.begin('bag', { rim: 1 }); g.rect(13, ty + 4, 4, 4, 'wood'); g.hline(13, 16, ty + 5, 'wood', 1); }
    }
    if (layer === 'front-bag') {
      if (acc.includes('bag') || c.o.bag) { g.begin('bag', { rim: 1 }); g.rect(19, ty + 4, 4, 4, 'leather'); g.px(20, ty + 5, 'gold'); }
      if (acc.includes('basket')) { g.begin('bag', { rim: 1 }); g.rect(19, ty + 4, 4, 4, 'wood'); g.hline(19, 22, ty + 5, 'wood', 1); }
    }
  }
  function wingsChibi(g, kind, ty, view) {
    const m = kind === 'white' ? 'white' : 'c2';
    g.begin('wings', { edge: 1 });
    if (view === 'side') g.art(5, ty - 2, ['.KK....', 'KKKKK..', 'KKKKKKK', '.KKKKKK', '..KKKK.', '...KK..'], { K: [m, 2] });
    else { g.art(4, ty - 2, ['KK......', 'KKKK....', 'KKKKKKK.', '.KKKKKKK', '..KKKKK.', '...KK...'], { K: [m, 2] }); g.art(20, ty - 2, ['......KK', '....KKKK', '.KKKKKKK', 'KKKKKKK.', '.KKKKK..', '...KK...'], { K: [m, 2] }); }
  }
  const TAILKEY = { K: ['hair', 2], W: ['white', 2], D: ['hair', 1], R: ['red', 2], G: ['c2', 2] };
  // しっぽの絵(右向きの横・正面・後ろ)。T は先の色
  function tailArt(kind, view) {
    if (kind === 'fox' || kind === 'tanuki') {
      const T = kind === 'fox' ? 'W' : 'D';
      if (view === 'front') return ['....TT.', '...KTTT', '..KKKKT', '.KKKKK.', 'KKKKK..', 'KKK....'].map(s => s.replace(/T/g, T));
      if (view === 'side') return ['.TT....', 'TTTK...', 'TKKKK..', '.KKKKK.', '..KKKKK', '...KKKK', '.....KK'].map(s => s.replace(/T/g, T));
      return ['.TTT.', 'TTTTT', 'KKKKK', 'KKKKK', 'KKKKK', '.KKK.'].map(s => s.replace(/T/g, T));
    }
    if (kind === 'cat') return view === 'front' ? ['...KK', '....K', '....K', '...KK', 'KKKK.', 'KK...'] : (view === 'side' ? ['KK....', 'K.....', 'K.....', 'KK....', '.KKKKK', '...KKK'] : ['.KK', '..K', '..K', '.KK', 'KK.', 'KK.', 'KK.']);
    if (kind === 'dog') return view === 'front' ? ['..KK', '.KKK', 'KKK.', 'KK..'] : (view === 'side' ? ['KK...', 'KKK..', '.KKK.', '..KKK', '...KK'] : ['.KK.', 'KKKK', 'KKKK', '.KK.']);
    if (kind === 'bob') return view === 'front' ? [] : ['.WW.', 'WWWW', 'WWWW', '.WW.'];
    if (kind === 'devil') return view === 'front' ? ['...R.', '..RRR', '...R.', '...R.', '..R..', 'RR...'] : (view === 'side' ? ['.R....', 'RRR...', '.R....', '.R....', '..R...', '...RRR'] : ['..R.', '.RRR', '..R.', '.R..', 'R...', 'R...']);
    if (kind === 'dragon') return view === 'front' ? ['.....G', '....GG', '..GGGG', 'GGGGG.', 'GGG...'] : (view === 'side' ? ['G......', 'GG.....', 'GGGG...', '.GGGGGG', '...GGGG'] : ['.GGGG.', '.GGGG.', '..GG..', '..GG..', '..G...']);
    return [];
  }
  function tailChibi(g, kind, view, ty, st) {
    const w = st ? 1 : 0; // 歩くと 1 点ゆれる
    const a = tailArt(kind, view); if (!a.length) return;
    const wd = a[0].length;
    if (view === 'front') g.art(19 + w, ty + 7 - a.length, a, TAILKEY);
    else if (view === 'side') g.art(13 - wd - w + (kind === 'bob' ? 1 : 0), ty + 8 - a.length, a, TAILKEY);
    else g.art(16 - Math.ceil(wd / 2) + w, ty + 3, a, TAILKEY);
  }

  // ---- 持ち物 / held items -----------------------------------------------------
  // drawItem(g, name, x, y, 角度, opt):(x, y) はにぎる所。角度は真上が 0、時計回りが正(右向きなら前に倒れる)。
  // 部品は R(u, v) で回した座標に置く:u は柄から先へ、v は横(正が前)。
  const ITEMS = {};
  function itemDef(name, def) { ITEMS[name] = def; }
  function drawItem(g, name, x, y, ang, opt) {
    const it = ITEMS[name]; if (!it) return;
    opt = opt || {};
    const a = ang * Math.PI / 180, k = opt.small ? (it.smallScale || 0.72) : 1, mv = opt.mirror ? -1 : 1;
    const R = (u, v) => [x + (u * k) * Math.sin(a) + (v || 0) * mv * Math.cos(a), y - (u * k) * Math.cos(a) + (v || 0) * mv * Math.sin(a)];
    const L = (u0, v0, u1, v1, mat, sh, t) => { const p = R(u0, v0), q = R(u1, v1); g.line(p[0], p[1], q[0], q[1], mat, sh, t); };
    const P = (pts, mat, sh) => g.poly(pts.map(p => R(p[0], p[1])), mat, sh);
    it.draw({ g, R, L, P, k, x, y, a, ang, opt });
    return R;
  }
  itemDef('sword', { kind: 'slash', len: 13, draw({ g, R, L }) {
    L(3, 0, 13, 0, 'metal', 2, 2); L(3, 0, 12, 0, 'metal', 3, 1); const t = R(14, 0); g.px(Math.round(t[0]), Math.round(t[1]), 'metal', 2);
    L(-2, 0, 1, 0, 'leather', 2, 1); L(2, -2, 2, 2, 'gold', 2, 1); const p = R(-3, 0); g.px(Math.round(p[0]), Math.round(p[1]), 'gold', 2);
  } });
  itemDef('katana', { kind: 'slash', len: 15, draw({ g, R, L }) {
    L(3, 0, 9, 0, 'metal', 3, 1); L(9, 0, 15, -1, 'metal', 3, 1); L(4, 1, 9, 1, 'metal', 1, 1); L(9, 1, 14, 0, 'metal', 1, 1);
    L(-3, 0, 1, 0, 'red', 1, 1); L(2, -1, 2, 1, 'gold', 2, 1);
  } });
  itemDef('dagger', { kind: 'slash', len: 7, chibiAngle: 20, draw({ g, R, L }) {
    L(2, 0, 7, 0, 'metal', 3, 1); L(2, 1, 6, 1, 'metal', 2, 1); L(-2, 0, 0, 0, 'leather', 2, 1); L(1, -1, 1, 2, 'gold', 2, 1);
  } });
  itemDef('spear', { kind: 'thrust', len: 17, chibiAngle: 4, smallScale: 0.8, draw({ g, R, L, P }) {
    L(-8, 0, 13, 0, 'wood', 2, 1); P([[13, -2], [18, 0], [13, 2]], 'metal', 2); L(14, 0, 17, 0, 'metal', 3, 1); L(12, -1, 12, 1, 'red', 2, 1);
  } });
  itemDef('axe', { kind: 'slash', len: 12, draw({ g, R, L, P }) {
    L(-3, 0, 11, 0, 'wood', 2, 1); P([[7, 0], [6, 4], [9, 5], [12, 4], [11, 0]], 'metal', 2); L(7, 4, 11, 4, 'metal', 3, 1);
  } });
  itemDef('hammer', { kind: 'slash', len: 12, draw({ g, R, L, P }) {
    L(-3, 0, 9, 0, 'wood', 2, 1); P([[8, -4], [12, -4], [12, 4], [8, 4]], 'metal', 2); L(11, -3, 11, 3, 'metal', 3, 1); L(8, -4, 8, 4, 'metal', 1, 1);
  } });
  itemDef('staff', { kind: 'cast', len: 15, chibiAngle: 4, smallScale: 0.8, draw({ g, R, L }) {
    L(-8, 0, 11, 0, 'wood', 2, 1); const p = R(13, 0); g.ell(p[0], p[1], 2.2, 2.2, 'item', 2); g.px(Math.round(p[0]) - 1, Math.round(p[1]) - 1, 'item', 3); L(11, -1, 11, 1, 'gold', 2, 1);
  } });
  itemDef('wand', { kind: 'cast', len: 9, chibiAngle: 20, draw({ g, R, L }) { // 魔法の杖(星)
    L(-1, 0, 7, 0, 'wood', 2, 1); const p = R(9, 0); const x = Math.round(p[0]), y = Math.round(p[1]);
    g.art(x - 2, y - 2, ['..K..', '.KKK.', 'KKKKK', '.KKK.', '..K..'], { K: ['gold', 2] }); g.px(x, y, 'gold', 3); g.px(x - 1, y - 1, 'gold', 3);
  } });
  itemDef('gohei', { kind: 'cast', len: 10, chibiAngle: 10, draw({ g, R, L }) { // 御幣(巫女の祓い串)
    L(-2, 0, 10, 0, 'wood', 2, 1); const p = R(10, 0), x = Math.round(p[0]), y = Math.round(p[1]);
    g.art(x - 4, y - 1, ['.WWWWWWW.', 'WW.....WW', 'WW.....WW', '.WW...WW.', '.WW...WW.', 'WW.....WW', 'WW.....WW'], { W: ['white', 2] });
  } });
  itemDef('bow', { kind: 'shoot', len: 8, chibiAngle: 0, draw({ g, R, L }) {
    L(-7, -1, -4, 1, 'wood', 2, 1); L(-4, 1, 0, 2, 'wood', 2, 1); L(0, 2, 4, 1, 'wood', 2, 1); L(4, 1, 7, -1, 'wood', 2, 1); L(-7, -1, 7, -1, 'white', 1, 1);
  } });
  itemDef('rod', { kind: 'tool', len: 18, chibiAngle: 28, smallScale: 0.85, draw({ g, R, L, opt }) { // 釣り竿(糸は真下に垂れる)
    L(-3, 0, 4, 0, 'wood', 2, 1); L(4, 0, 18, 0, 'wood', 1, 1); L(1, -1, 1, 1, 'metal', 2, 1);
    const t = R(18, 0), x = Math.round(t[0]), y = Math.round(t[1]); const n = opt.line === undefined ? 7 : opt.line;
    for (let i = 1; i <= n; i++) g.px(x, y + i, 'white', i % 2 ? 2 : 1);
    if (n > 0) { g.px(x, y + n + 1, 'red', 2); g.px(x, y + n + 2, 'white', 2); }
  } });
  itemDef('broom', { kind: 'tool', len: 12, chibiAngle: 8, draw({ g, R, L, P }) {
    L(-2, 0, 12, 0, 'wood', 2, 1); P([[-2, -1], [-8, -3], [-8, 3], [-2, 1]], 'gold', 2); L(-3, 0, -8, 0, 'gold', 1, 1); L(-2, -1, -2, 1, 'red', 2, 1);
  } });
  itemDef('lantern', { kind: 'tool', len: 8, chibiAngle: 55, smallScale: 1, draw({ g, R, L }) { // 提灯
    L(-1, 0, 7, 0, 'wood', 1, 1); const t = R(7, 0), x = Math.round(t[0]), y = Math.round(t[1]);
    g.px(x, y + 1, 'ink', 0); g.art(x - 2, y + 2, ['.KKK.', 'RRRRR', 'RYYRR', 'RYYRR', 'RRRRR', '.KKK.'], { K: ['ink', 0], R: ['red', 2], Y: ['gold', 3] });
  } });
  itemDef('umbrella', { kind: 'tool', len: 12, chibiAngle: 0, smallScale: 0.9, draw({ g, R, L, P }) { // 和傘
    L(-2, 0, 11, 0, 'wood', 1, 1); P([[13, 0], [9, -8], [8, -8], [8, 8], [9, 8]], 'red', 2); L(9, -7, 12, 0, 'red', 3, 1); L(8, -8, 8, 8, 'red', 1, 1); const p = R(14, 0); g.px(Math.round(p[0]), Math.round(p[1]), 'ink', 0);
  } });
  itemDef('wrench', { kind: 'slash', len: 9, chibiAngle: 20, draw({ g, R, L }) {
    L(-2, 0, 7, 0, 'metal', 2, 2); L(7, -2, 10, -2, 'metal', 2, 1); L(7, 2, 10, 2, 'metal', 2, 1); L(7, -2, 7, 2, 'metal', 2, 1); L(-1, 0, 6, 0, 'metal', 3, 1);
  } });
  itemDef('book', { kind: 'cast', len: 4, chibiAngle: 0, smallScale: 1, draw({ g, x, y }) {
    g.rect(x - 1, y - 4, 6, 6, 'c3', 2); g.rect(x, y - 3, 4, 4, 'white', 2); g.vline(x - 1, y - 4, y + 1, 'c3', 1); g.px(x + 1, y - 2, 'ink', 0); g.px(x + 2, y - 2, 'ink', 0); g.px(x + 1, y, 'ink', 0);
  } });
  itemDef('fan', { kind: 'cast', len: 7, chibiAngle: 30, smallScale: 1, draw({ g, R, L, P }) { // 扇子
    P([[0, 0], [7, -5], [8, -2], [8, 2], [7, 5]], 'white', 2); L(7, -5, 8, 0, 'red', 2, 1); L(8, 0, 7, 5, 'red', 2, 1); L(0, 0, 6, -3, 'gold', 2, 1); L(0, 0, 6, 3, 'gold', 2, 1); L(-1, 0, 1, 0, 'wood', 2, 1);
  } });
  itemDef('letter', { kind: 'tool', len: 4, chibiAngle: 0, smallScale: 1, draw({ g, x, y }) { // 手紙
    g.rect(x - 1, y - 4, 7, 5, 'white', 2); g.px(x - 1, y - 4, 'white', 1); g.px(x, y - 3, 'white', 1); g.px(x + 1, y - 2, 'white', 1); g.px(x + 2, y - 2, 'red', 2); g.px(x + 3, y - 2, 'white', 1); g.px(x + 4, y - 3, 'white', 1); g.px(x + 5, y - 4, 'white', 1);
  } });
  itemDef('pan', { kind: 'slash', len: 10, chibiAngle: 30, draw({ g, R, L }) { // フライパン
    L(-2, 0, 4, 0, 'wood', 2, 1); const p = R(8, 0); g.ell(p[0], p[1], 3.3, 3.3, 'metal', 1); g.ell(p[0], p[1], 2.2, 2.2, 'metal', 2);
  } });
  itemDef('net', { kind: 'tool', len: 14, chibiAngle: 12, smallScale: 0.85, draw({ g, R, L }) { // 虫とり網
    L(-4, 0, 9, 0, 'wood', 2, 1); const p = R(12, 0), x = Math.round(p[0]), y = Math.round(p[1]);
    g.art(x - 3, y - 3, ['.KKKK.', 'KW.W.K', 'K.W.WK', 'KW.W.K', '.KWKW.', '..KK..'], { K: ['white', 1], W: ['white', 2] });
  } });
  itemDef('flag', { kind: 'tool', len: 14, chibiAngle: 4, smallScale: 0.85, draw({ g, R, L, P }) { // のぼり・旗
    L(-6, 0, 14, 0, 'wood', 2, 1); P([[13, 1], [13, 8], [6, 8], [6, 1]], 'c3', 2); L(8, 3, 11, 6, 'white', 2, 1); L(11, 3, 8, 6, 'white', 2, 1);
  } });
  itemDef('pickaxe', { kind: 'slash', len: 11, draw({ g, R, L }) {
    L(-3, 0, 10, 0, 'wood', 2, 1); L(10, -5, 11, -2, 'metal', 2, 1); L(11, -2, 11, 2, 'metal', 2, 2); L(11, 2, 10, 5, 'metal', 2, 1);
  } });
  itemDef('shamisen', { kind: 'tool', len: 10, chibiAngle: 40, smallScale: 0.9, draw({ g, R, L, P }) { // 三味線
    P([[-3, -3], [-3, 3], [3, 3], [3, -3]], 'white', 2); L(3, 0, 13, 0, 'wood', 2, 1); L(-3, -3, 3, -3, 'wood', 2, 1); L(-3, 3, 3, 3, 'wood', 2, 1); L(13, -1, 13, 1, 'wood', 1, 1); L(-2, 0, 12, 0, 'ink', 0, 1);
  } });

  Object.assign(PC, { OUTFITS, SPECIES, HATS, ITEMS, SKIN, HAIRC, COLORS, colorOf, outfitOf, speciesOf, normalize, drawHeadExtras, drawBackItems, drawItem, tailArt, TAILKEY });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
