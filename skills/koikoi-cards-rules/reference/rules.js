// koikoi-cards-rules — 花札「こいこい」のルール一式(画面なし。Node でもブラウザでも動く)
// 48 枚・場 8・手 8・合わせ・山札・役・こいこい/勝負・得点。地域ルールのちがいは opts(つまみ)で変える。
// 使い方: const s = KoikoiRules.newGame({ seed: 1 }); KoikoiRules.moves(s); KoikoiRules.apply(s, move);
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KoikoiRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // ---- 札:id = 月(0〜11)×4 + 月の中の番号(0〜3) ----
  var M = [
    ['松', ['hikari', 'tan', 'kasu', 'kasu'], '松に鶴', 'aka'],
    ['梅', ['tane', 'tan', 'kasu', 'kasu'], '梅に鶯', 'aka'],
    ['桜', ['hikari', 'tan', 'kasu', 'kasu'], '桜に幕', 'aka'],
    ['藤', ['tane', 'tan', 'kasu', 'kasu'], '藤に不如帰', ''],
    ['菖蒲', ['tane', 'tan', 'kasu', 'kasu'], '菖蒲に八橋', ''],
    ['牡丹', ['tane', 'tan', 'kasu', 'kasu'], '牡丹に蝶', 'ao'],
    ['萩', ['tane', 'tan', 'kasu', 'kasu'], '萩に猪', ''],
    ['芒', ['hikari', 'tane', 'kasu', 'kasu'], '芒に月', ''],
    ['菊', ['tane', 'tan', 'kasu', 'kasu'], '菊に盃', 'ao'],
    ['紅葉', ['tane', 'tan', 'kasu', 'kasu'], '紅葉に鹿', 'ao'],
    ['柳', ['hikari', 'tane', 'tan', 'kasu'], '柳に雨', ''],
    ['桐', ['hikari', 'kasu', 'kasu', 'kasu'], '桐に鳳凰', '']
  ];
  var KIND_JA = { hikari: '光', tane: 'たね', tan: '短冊', kasu: 'かす' };
  // 英語の言い方(opts.lang = 'en' で、役の名前・自己対戦の表の名前が英語になる。札は CARDS[id].nameEn、または cardName(id, 'en'))
  // English: pass { lang: 'en' } in opts (newGame / yaku / game) to get English yaku names; card names are CARDS[id].nameEn or cardName(id, 'en').
  var KIND_EN = { hikari: 'Bright', tane: 'Animal', tan: 'Ribbon', kasu: 'Plain' };
  var MONTHS_EN = ['Pine', 'Plum', 'Cherry', 'Wisteria', 'Iris', 'Peony', 'Bush Clover', 'Pampas', 'Chrysanthemum', 'Maple', 'Willow', 'Paulownia'];
  var FIRST_EN = ['Pine with Crane', 'Plum with Bush Warbler', 'Cherry with Curtain', 'Wisteria with Cuckoo', 'Iris with Bridge', 'Peony with Butterflies', 'Bush Clover with Boar', 'Pampas with Moon', 'Chrysanthemum with Sake Cup', 'Maple with Deer', 'Willow with Rain Man', 'Paulownia with Phoenix'];
  var CARDS = [];
  for (var m = 0; m < 12; m++) for (var i = 0; i < 4; i++) {
    var kind = M[m][1][i], name = M[m][0] + 'の' + KIND_JA[kind];
    if (i === 0 && kind !== 'kasu') name = M[m][2];
    if (m === 7 && i === 1) name = '芒に雁';
    if (m === 10 && i === 1) name = '柳に燕';
    if (kind === 'tan') name = M[m][0] + (M[m][3] === 'aka' ? 'に赤短' : M[m][3] === 'ao' ? 'に青短' : 'に短冊');
    if (kind === 'kasu') name = M[m][0] + 'のかす' + (M[m][1].filter(function (k) { return k === 'kasu'; }).length > 1 ? (i - M[m][1].indexOf('kasu') + 1) : '');
    // 英語の名前(nameEn・monthNameEn)/ English names
    var mEn = MONTHS_EN[m], nameEn = mEn + ' ' + KIND_EN[kind];
    if (i === 0 && kind !== 'kasu') nameEn = FIRST_EN[m];
    if (m === 7 && i === 1) nameEn = 'Pampas with Geese';
    if (m === 10 && i === 1) nameEn = 'Willow with Swallow';
    if (kind === 'tan') nameEn = mEn + (M[m][3] === 'aka' ? ' Red Poetry Ribbon' : M[m][3] === 'ao' ? ' Blue Ribbon' : ' Ribbon');
    if (kind === 'kasu') nameEn = mEn + ' Plain' + (M[m][1].filter(function (k) { return k === 'kasu'; }).length > 1 ? ' ' + (i - M[m][1].indexOf('kasu') + 1) : '');
    CARDS.push({ id: m * 4 + i, month: m, monthName: M[m][0], index: i, kind: kind, tan: kind === 'tan' ? (M[m][3] || 'plain') : '', name: name, nameEn: nameEn, monthNameEn: mEn });
  }
  var ID = { crane: 0, curtain: 8, moon: 28, rain: 40, phoenix: 44, boar: 24, deer: 36, butterfly: 20, sake: 32 };
  var AKA = [1, 5, 9], AO = [21, 33, 37], ISC = [24, 36, 20], LIGHTS = [0, 8, 28, 40, 44];

  // ---- つまみ(地域ルール) ----
  var DEFAULTS = {
    seed: 1,
    dealer: 0,            // 親(先手)
    points: { goko: 10, shiko: 8, ameshiko: 7, sanko: 5, inoshikacho: 5, akatan: 5, aotan: 5, hanami: 5, tsukimi: 5, tane: 1, tan: 1, kasu: 1 },
    hanami: true,         // 花見で一杯(桜に幕+菊に盃)を役にする
    tsukimi: true,        // 月見で一杯(芒に月+菊に盃)を役にする
    sakeAsKasu: true,     // 菊に盃を、かすとしても数える
    double7: true,        // 7 文以上は 2 倍
    koikoiDouble: true,   // 相手がこいこいしたあとに上がると 2 倍
    oyaKen: 0,            // 流局(だれも上がらない)のとき親に入る点。0 なら引き分け。昔からの決まりは 6
    drawToGote: 0,        // 流局のとき後手(子)に入る点(バランスの直し用。ふつうは 0)
    komi: 0,              // 後手が上がったときに足す点(バランスの直し用。ふつうは 0)
    dealerMin: 1          // 親(先手)が上がれる最低の文数(バランスの直し用。ふつうは 1。2 にすると親は 1 文の役だけでは上がれない)
  };
  var YAKU_JA = { goko: '五光', shiko: '四光', ameshiko: '雨四光', sanko: '三光', inoshikacho: '猪鹿蝶', akatan: '赤短', aotan: '青短', hanami: '花見で一杯', tsukimi: '月見で一杯', tane: 'たね', tan: 'たん', kasu: 'かす' };
  var YAKU_EN = { goko: 'Five Brights', shiko: 'Four Brights', ameshiko: 'Rainy Four Brights', sanko: 'Three Brights', inoshikacho: 'Boar-Deer-Butterfly', akatan: 'Red Poetry Ribbons', aotan: 'Blue Ribbons', hanami: 'Cherry Blossom Viewing', tsukimi: 'Moon Viewing', tane: 'Animals', tan: 'Ribbons', kasu: 'Plains' };
  function cardName(id, lang) { return lang === 'en' ? CARDS[id].nameEn : CARDS[id].name; }
  function yakuName(key, lang) { return (lang === 'en' ? YAKU_EN : YAKU_JA)[key]; }
  function options(o) {
    o = o || {}; var r = {}; for (var k in DEFAULTS) r[k] = DEFAULTS[k];
    for (var k2 in o) if (k2 !== 'points') r[k2] = o[k2];
    r.points = {}; for (var p in DEFAULTS.points) r.points[p] = (o.points && o.points[p] != null) ? o.points[p] : DEFAULTS.points[p];
    return r;
  }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ---- 役 ----
  function has(list, id) { return list.indexOf(id) >= 0; }
  function countIn(list, set) { var n = 0; for (var i = 0; i < set.length; i++) if (list.indexOf(set[i]) >= 0) n++; return n; }
  function yaku(taken, opts) {
    opts = opts && opts.points ? opts : options(opts);
    var P = opts.points, out = [], h = countIn(taken, LIGHTS), rain = has(taken, ID.rain);
    function add(key, pts, cards) { if (pts > 0) out.push({ key: key, name: yakuName(key, opts.lang), points: pts, cards: cards }); }
    var lights = LIGHTS.filter(function (c) { return has(taken, c); });
    if (h === 5) add('goko', P.goko, lights);
    else if (h === 4 && !rain) add('shiko', P.shiko, lights);
    else if (h === 4) add('ameshiko', P.ameshiko, lights);
    else if (h === 3 && !rain) add('sanko', P.sanko, lights);
    if (countIn(taken, ISC) === 3) add('inoshikacho', P.inoshikacho, ISC.slice());
    if (countIn(taken, AKA) === 3) add('akatan', P.akatan, AKA.slice());
    if (countIn(taken, AO) === 3) add('aotan', P.aotan, AO.slice());
    if (opts.hanami && has(taken, ID.curtain) && has(taken, ID.sake)) add('hanami', P.hanami, [ID.curtain, ID.sake]);
    if (opts.tsukimi && has(taken, ID.moon) && has(taken, ID.sake)) add('tsukimi', P.tsukimi, [ID.moon, ID.sake]);
    var tane = [], tan = [], kasu = [];
    for (var i = 0; i < taken.length; i++) { var k = CARDS[taken[i]].kind; if (k === 'tane') tane.push(taken[i]); else if (k === 'tan') tan.push(taken[i]); else if (k === 'kasu') kasu.push(taken[i]); }
    if (opts.sakeAsKasu && has(taken, ID.sake)) kasu.push(ID.sake);
    if (tane.length >= 5) add('tane', P.tane + (tane.length - 5), tane);
    if (tan.length >= 5) add('tan', P.tan + (tan.length - 5), tan);
    if (kasu.length >= 10) add('kasu', P.kasu + (kasu.length - 10), kasu);
    return out;
  }
  function sum(list) { var s = 0; for (var i = 0; i < list.length; i++) s += list[i].points; return s; }
  // 上がったときの得点(倍の決まりを掛ける)
  function finalScore(state, p) {
    var o = state.opts, base = sum(yaku(state.taken[p], o)), mult = 1;
    if (o.double7 && base >= 7) mult *= 2;
    if (o.koikoiDouble && state.koi[1 - p] > 0) mult *= 2;
    return base * mult + (p !== o.dealer ? o.komi : 0);
  }

  // ---- 局の状態 ----
  function newGame(o, randomFn) {
    var opts = options(o), r = randomFn || rng(opts.seed), deck, field, hands, ok = false, tries = 0;
    while (!ok && tries++ < 50) {
      deck = []; for (var i = 0; i < 48; i++) deck.push(i); shuffle(deck, r);
      hands = [deck.splice(0, 8), deck.splice(0, 8)]; field = deck.splice(0, 8);
      var cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; ok = true;
      for (var j = 0; j < 8; j++) if (++cnt[field[j] >> 2] === 4) ok = false;   // 場に同じ月が 4 枚なら配り直し
    }
    return { opts: opts, deck: deck, field: field, hands: hands, taken: [[], []], turn: opts.dealer, phase: 'play', pending: -1, koi: [0, 0], lastPts: [0, 0], winner: -1, score: [0, 0], yakuFinal: [], ply: 0, ev: [] };
  }
  function clone(s) {
    return { opts: s.opts, deck: s.deck.slice(), field: s.field.slice(), hands: [s.hands[0].slice(), s.hands[1].slice()], taken: [s.taken[0].slice(), s.taken[1].slice()], turn: s.turn, phase: s.phase, pending: s.pending, koi: s.koi.slice(), lastPts: s.lastPts.slice(), winner: s.winner, score: s.score.slice(), yakuFinal: s.yakuFinal, ply: s.ply, ev: [] };
  }
  function matches(field, card) { var mo = card >> 2, r = []; for (var i = 0; i < field.length; i++) if ((field[i] >> 2) === mo) r.push(field[i]); return r; }
  function moves(s) {
    var r = [], i;
    if (s.phase === 'play') {
      var hand = s.hands[s.turn];
      for (i = 0; i < hand.length; i++) {
        var mt = matches(s.field, hand[i]);
        if (mt.length === 2) { r.push({ t: 'play', card: hand[i], take: mt[0] }); r.push({ t: 'play', card: hand[i], take: mt[1] }); }
        else r.push({ t: 'play', card: hand[i], take: -1 });
      }
    } else if (s.phase === 'pick') {
      var m2 = matches(s.field, s.pending); for (i = 0; i < m2.length; i++) r.push({ t: 'pick', take: m2[i] });
    } else if (s.phase === 'koi') { r.push({ t: 'koi', koi: true }); r.push({ t: 'koi', koi: false }); }
    return r;
  }
  // 札 1 枚を場に合わせる。取れる札の組を返す(場には触らない)
  function captureOf(field, card, take) {
    var mt = matches(field, card);
    if (mt.length === 0) return [];
    if (mt.length === 2) return [card, (take >= 0 && mt.indexOf(take) >= 0) ? take : mt[0]];
    return [card].concat(mt);   // 1 枚 → 2 枚取り、3 枚 → 4 枚ぜんぶ取り
  }
  function resolve(s, card, take, from) {
    var p = s.turn, cap = captureOf(s.field, card, take);
    if (!cap.length) { s.field.push(card); s.ev.push({ e: 'field', p: p, card: card, from: from }); return; }
    for (var i = 1; i < cap.length; i++) s.field.splice(s.field.indexOf(cap[i]), 1);
    for (var j = 0; j < cap.length; j++) s.taken[p].push(cap[j]);
    s.ev.push({ e: 'take', p: p, card: card, cards: cap.slice(1), from: from });
  }
  function finish(s, p) {
    s.yakuFinal = yaku(s.taken[p], s.opts); s.score[p] = finalScore(s, p); s.winner = p; s.phase = 'end';
    s.ev.push({ e: 'end', winner: p, score: s.score[p], base: sum(s.yakuFinal), yaku: s.yakuFinal });
  }
  function nextTurn(s) {
    s.turn = 1 - s.turn; s.phase = 'play';
    if (s.hands[s.turn].length === 0) {   // 手札がなくなった:流局
      s.phase = 'end'; s.winner = -1; var o = s.opts;
      if (o.oyaKen > 0) { s.winner = o.dealer; s.score[o.dealer] = o.oyaKen; }
      else if (o.drawToGote > 0) { s.winner = 1 - o.dealer; s.score[1 - o.dealer] = o.drawToGote; }
      s.ev.push({ e: 'end', winner: s.winner, score: s.winner >= 0 ? s.score[s.winner] : 0, base: 0, yaku: [], draw: true });
    }
  }
  function afterTurn(s) {
    var p = s.turn, list = yaku(s.taken[p], s.opts), pts = sum(list);
    if (pts > s.lastPts[p] && (p !== s.opts.dealer || pts >= s.opts.dealerMin)) {
      s.ev.push({ e: 'yaku', p: p, yaku: list, points: pts, prev: s.lastPts[p] });
      if (s.hands[p].length === 0) finish(s, p); else s.phase = 'koi';
    } else nextTurn(s);
  }
  function apply(s, mv) {
    s.ev = []; s.ply++; var p = s.turn;
    if (s.phase === 'play') {
      var hand = s.hands[p], ix = hand.indexOf(mv.card);
      if (ix < 0) throw new Error('KoikoiRules: card is not in hand (手札にない札) ' + mv.card);
      hand.splice(ix, 1); s.ev.push({ e: 'play', p: p, card: mv.card });
      resolve(s, mv.card, mv.take, 'hand');
      var d = s.deck.pop(); s.ev.push({ e: 'draw', p: p, card: d });
      if (matches(s.field, d).length === 2) { s.pending = d; s.phase = 'pick'; return s; }
      resolve(s, d, -1, 'deck'); afterTurn(s);
    } else if (s.phase === 'pick') {
      var d2 = s.pending; s.pending = -1; resolve(s, d2, mv.take, 'deck'); afterTurn(s);
    } else if (s.phase === 'koi') {
      if (mv.koi) { s.koi[p]++; s.lastPts[p] = sum(yaku(s.taken[p], s.opts)); s.ev.push({ e: 'koikoi', p: p }); nextTurn(s); }
      else finish(s, p);
    } else throw new Error('KoikoiRules: move applied to a finished round (終わった局に手を打った)');
    return s;
  }
  // 相手の手札と山札を、見えていない札でまぜ直す(強い AI の先読み用。のぞき見をさせない)
  function determinize(s, viewer, r) {
    var c = clone(s), opp = 1 - viewer, pool = c.hands[opp].concat(c.deck); shuffle(pool, r);
    c.hands[opp] = pool.splice(0, c.hands[opp].length); c.deck = pool; return c;
  }

  // ---- AI(3 段)。山札はのぞかない:手札から出した分だけを見て決める ----
  var BASE = CARDS.map(function (c) {
    if (c.kind === 'hikari') return c.id === ID.rain ? 6 : 10;
    if (c.id === ID.sake) return 9;
    if (c.kind === 'tane') return ISC.indexOf(c.id) >= 0 ? 6 : 4;
    if (c.kind === 'tan') return c.tan === 'plain' ? 3 : 5;
    return 1;
  });
  function setPot(me, opp, set, pts) { if (countIn(opp, set) > 0) return 0; var n = countIn(me, set) / set.length; return pts * Math.pow(n, 2.2); }
  function potential(me, opp, o) {
    var P = o.points, v = 0, i, tane = 0, tan = 0, kasu = 0;
    for (i = 0; i < me.length; i++) { var c = CARDS[me[i]]; v += BASE[me[i]] * 0.12; if (c.kind === 'tane') tane++; else if (c.kind === 'tan') tan++; else if (c.kind === 'kasu') kasu++; }
    if (o.sakeAsKasu && has(me, ID.sake)) kasu++;
    var dry = [0, 8, 28, 44], h = countIn(me, dry), oh = countIn(opp, dry);
    if (oh <= 1) v += P.sanko * Math.pow(Math.min(h, 3) / 3, 2.2);
    v += setPot(me, opp, ISC, P.inoshikacho) + setPot(me, opp, AKA, P.akatan) + setPot(me, opp, AO, P.aotan);
    if (o.hanami) v += setPot(me, opp, [ID.curtain, ID.sake], P.hanami);
    if (o.tsukimi) v += setPot(me, opp, [ID.moon, ID.sake], P.tsukimi);
    v += Math.pow(Math.min(tane, 5) / 5, 2.5) * 1.5 + Math.pow(Math.min(tan, 5) / 5, 2.5) * 1.5 + Math.pow(Math.min(kasu, 10) / 10, 3) * 1.5;
    v += sum(yaku(me, o)) * 3;
    return v;
  }
  // 手 1 つの良さ(大きいほど良い)。style: 'greedy'(目の前の高い札だけ見る)/ 'normal'(役の進み・相手のじゃまも見る)
  function evaluate(s, mv, style) {
    var p = s.turn, me = s.taken[p], opp = s.taken[1 - p], o = s.opts, i;
    if (mv.t === 'koi') {
      if (style === 'greedy') return mv.koi ? 1 : 0;   // 欲ばり:いつもこいこい
      var pts = sum(yaku(me, o)), left = s.hands[p].length, near = threat(opp, me, o);
      var stop = pts >= 5 || left <= 2 || near || s.koi[1 - p] > 0;
      return (mv.koi ? 1 : 0) === (stop ? 0 : 1) ? 1 : 0;
    }
    var card = mv.t === 'play' ? mv.card : s.pending, cap = captureOf(s.field, card, mv.take);
    if (style === 'greedy') { var g = 0; for (i = 0; i < cap.length; i++) g += BASE[cap[i]]; return cap.length ? g : -BASE[card] * 0.5; }
    if (cap.length) {
      var after = me.concat(cap);
      return potential(after, opp, o) - potential(me, opp, o) + 0.6 * (potential(opp, me, o) - potential(opp, after, o));
    }
    // 取れない札は場に置く:相手に取られたときの損を見こむ。同じ月が場にもう無い札ほど安全
    var give = potential(opp.concat([card]), me, o) - potential(opp, me, o);
    return -0.35 * give - BASE[card] * 0.05;
  }
  function threat(opp, me, o) {
    var tane = 0, tan = 0, kasu = 0, i;
    for (i = 0; i < opp.length; i++) { var k = CARDS[opp[i]].kind; if (k === 'tane') tane++; else if (k === 'tan') tan++; else if (k === 'kasu') kasu++; }
    if (tane >= 4 || tan >= 4 || kasu >= 8) return true;
    var sets = [ISC, AKA, AO];
    for (i = 0; i < sets.length; i++) if (countIn(me, sets[i]) === 0 && countIn(opp, sets[i]) === 2) return true;
    if (countIn(opp, [0, 8, 28, 44]) >= 2 && countIn(me, [0, 8, 28, 44]) <= 1) return true;
    if (has(opp, ID.sake) && ((o.hanami && !has(me, ID.curtain)) || (o.tsukimi && !has(me, ID.moon)))) return true;
    return false;
  }
  function pick(s, style, r) {
    var ms = moves(s), best = null, bv = -1e9;
    for (var i = 0; i < ms.length; i++) { var v = evaluate(s, ms[i], style) + (r ? r() * 1e-3 : 0); if (v > bv) { bv = v; best = ms[i]; } }
    return best;
  }
  // 強い AI:見えない札をまぜ直した局を samples 個つくり、各手のあとを「ふつう」同士で最後まで打って平均の得点差で選ぶ
  function pickStrong(s, r, samples) {
    var ms = moves(s); if (ms.length === 1) return ms[0];
    var p = s.turn, tot = new Array(ms.length).fill(0), n = samples || 12;
    for (var k = 0; k < n; k++) {
      var base = determinize(s, p, r);
      for (var i = 0; i < ms.length; i++) {
        var c = clone(base); apply(c, ms[i]);
        while (c.phase !== 'end') apply(c, pick(c, 'normal', r));
        tot[i] += c.score[p] - c.score[1 - p];
      }
    }
    var bi = 0; for (var j = 1; j < ms.length; j++) if (tot[j] > tot[bi]) bi = j; return ms[bi];
  }
  var ai = {
    greedy: function (s, r) { return pick(s, 'greedy', r); },
    normal: function (s, r) { return pick(s, 'normal', r); },
    strong: function (s, r) { return pickStrong(s, r, 12); },
    random: function (s, r) { var ms = moves(s); return ms[Math.floor(r() * ms.length)]; }
  };

  // ---- 自己対戦の部品(koikoi-cards-balance)に渡す「ルールとの口」 ----
  function game(baseOpts) {
    var en = !!baseOpts && baseOpts.lang === 'en', L = function (ja, e) { return en ? e : ja; };
    return {
      name: L('こいこい', 'Koi-Koi'),
      init: function (r, o) { var a = {}, k; for (k in baseOpts || {}) a[k] = baseOpts[k]; for (k in o || {}) a[k] = o[k]; return newGame(a, r); },
      current: function (s) { return s.turn; },
      moves: moves, apply: apply, clone: clone, determinize: determinize,
      done: function (s) { return s.phase === 'end'; },
      result: function (s) {
        return { winner: s.winner, scores: s.score.slice(), plies: s.ply,
          combos: s.yakuFinal.map(function (y) { return { name: y.name, player: s.winner, points: y.points }; }),
          tags: [s.taken[0].slice(), s.taken[1].slice()] };
      },
      tagName: function (id) { return cardName(id, en ? 'en' : 'ja'); },
      agents: ai,
      knobs: [
        { key: 'dealerMin', label: L('親は 2 文以上でないと上がれない', 'Dealer needs 2+ points to win'), values: [2] },
        { key: 'oyaKen', label: L('流局は親に 6 点(親権)', 'Draw gives the dealer 6 points (oya-ken)'), values: [6] },
        { key: 'drawToGote', label: L('流局は後手に 1 点', 'Draw gives the second player 1 point'), values: [1] },
        { key: 'hanami', label: L('花見で一杯をなくす', 'Remove Cherry Blossom Viewing'), values: [false] },
        { key: 'tsukimi', label: L('月見で一杯をなくす', 'Remove Moon Viewing'), values: [false] },
        { key: 'points.hanami', label: L('花見で一杯を 3 点に', 'Cherry Blossom Viewing is worth 3'), values: [3] },
        { key: 'points.tsukimi', label: L('月見で一杯を 3 点に', 'Moon Viewing is worth 3'), values: [3] },
        { key: 'sakeAsKasu', label: L('盃をかすに数えない', 'Sake Cup does not count as a Plain'), values: [false] },
        { key: 'double7', label: L('7 文以上の 2 倍をなくす', 'Remove the ×2 for 7+ points'), values: [false] },
        { key: 'koikoiDouble', label: L('こいこい返しの 2 倍をなくす', 'Remove the ×2 for winning after the opponent called koi-koi'), values: [false] }
      ]
    };
  }
  return { CARDS: CARDS, MONTHS: M.map(function (x) { return x[0]; }), MONTHS_EN: MONTHS_EN, ID: ID, YAKU_JA: YAKU_JA, YAKU_EN: YAKU_EN, cardName: cardName, yakuName: yakuName, DEFAULTS: DEFAULTS, options: options, rng: rng,
    newGame: newGame, clone: clone, moves: moves, apply: apply, matches: matches, captureOf: captureOf, yaku: yaku, yakuTotal: function (t, o) { return sum(yaku(t, o)); }, finalScore: finalScore,
    determinize: determinize, evaluate: evaluate, ai: ai, game: game };
});
