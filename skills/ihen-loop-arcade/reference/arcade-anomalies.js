// arcade-anomalies.js — 夜のアーケードの異変の一覧(データ)。IHEN.defineAnomalies に渡す。
// 1 つ足すときは、下の形で 1 項目書き、点検(IHEN.inspect)で「気づけない」「戻し忘れ」になっていないかを見る。
//   level は作り手の見込み(気づけない/むずかしい/ふつう/すぐ分かる)。点検の結果と食いちがったら、どちらかを直す。
//   big: true は見せ場。global: true は全体が変わる異変(入れ替えの瞬間に一瞬だけ灯りを落として切り替えを隠す)。
(function () {
  'use strict';
  const NS = window.IHENARCADE = window.IHENARCADE || {};
  //   NS.anomalies(arcade, { lang: 'en' }) で、name・place・change・level を英語にして返す(既定は日本語。動きは同じ)
  //   English: IHENARCADE.anomalies(arcade, { lang: 'en' }) returns the same 29 anomalies with English name/place/change/level.
  NS.anomalies = function (arcade, opt) {
    const U = arcade.uniforms, P = arcade.parts, L = arcade.layout.L;
    const lerp = (a, b, k) => a + (b - a) * k;
    const list = [
      // ---- 提灯 ----
      { id: 'lantern-plus', name: '提灯が 1 つ多い', place: '右の列のまん中', change: '増える', level: 'むずかしい', ops: [{ part: 'lanternExtra', set: { visible: true } }] },
      { id: 'lantern-blue', name: '提灯が 1 つだけ青い', place: '左の列の手前', change: '色', level: 'むずかしい', ops: [{ part: 'lanternL3', set: { 'userData.lanternMat.uniforms.uSel.value': [0, 0, 0], 'userData.lanternMat.uniforms.uEmTint.value': [0.25, 0.55, 1.0] } }] },
      { id: 'lantern-off', name: '提灯が 3 つ消えている', place: '右の列の奥', change: '消える', level: 'むずかしい', ops: ['lanternR6', 'lanternR7', 'lanternR8'].map(n => ({ part: n, set: { 'userData.lanternMat.uniforms.uEmTint.value': [0.02, 0.02, 0.02] } })) },
      { id: 'lantern-low', name: '提灯が 1 つ低い', place: '左の列の奥', change: '位置', level: 'ふつう', ops: [{ part: 'lanternL7', add: { 'position.y': -0.6 } }] },
      // ---- 看板・貼り紙 ----
      { id: 'sign-mirror', name: '看板が鏡文字', place: '右・精肉店の看板', change: '向き', level: 'ふつう', ops: [{ part: 'signMeat', set: { 'scale.x': -1 } }] },
      { id: 'sign-wrong', name: '看板の店の名前がちがう', place: '右・精肉店の看板', change: '文字', level: 'むずかしい', ops: [{ part: 'signMeat', tex: 'wrong' }] },
      { id: 'poster-eyes', name: '貼り紙が大きくなり目で追う', place: '右・精肉店のシャッター', change: '絵・大きさ', level: 'すぐ分かる', ops: [{ part: 'poster', tex: 'front' }, { part: 'poster', set: { 'scale.x': 1.9, 'scale.y': 1.9 } }],
        tick(ctx, dt, info) { const d = info.player.z - P.poster.position.z, t = P.poster.userData.textures; P.poster.userData.setTexture(d < -1.2 ? t.base : d > 1.2 ? t.right : t.front); },
        pose(ctx, p, v) { const d = v.z - P.poster.position.z, t = P.poster.userData.textures; P.poster.userData.setTexture(d < -1.2 ? t.front : d > 1.2 ? t.right : t.front); },
        revert() { P.poster.userData.setTexture(P.poster.userData.textures.base); } },
      { id: 'poster-swarm', name: '同じ貼り紙が壁じゅうに', place: '通路の両側ぜんぶ', change: '増える', level: 'すぐ分かる', big: true, ops: [{ part: 'posterSwarm', set: { visible: true } }] },
      // ---- 店 ----
      { id: 'shutter-feet', name: 'シャッターが開いて足が見える', place: '右・奥の空き店舗', change: '開く', level: 'すぐ分かる', ops: [{ part: 'shutterX', add: { 'position.y': 0.55 } }, { part: 'feet', set: { visible: true } }] },
      { id: 'clock-same', name: '時計が全部 4 時 44 分で光る', place: '左・時計屋の窓', change: '絵・光', level: 'ふつう', ops: [{ part: 'clockWindow', tex: 'same' }, { part: 'clockWindow', set: { 'userData.winMat.uniforms.uEmis.value': 2.6 } }] },
      { id: 'cafe-figure', name: '喫茶の窓に人影', place: '左・喫茶の窓', change: '絵', level: 'ふつう', ops: [{ part: 'cafeWindow', tex: 'figure' }] },
      { id: 'cafe-door', name: '喫茶の戸が開いている', place: '左・喫茶の戸', change: '開く', level: 'ふつう', ops: [{ part: 'cafeDoor', add: { 'rotation.y': -1.25 } }] },
      { id: 'board-center', name: '立て看板が通路のまん中に', place: '喫茶の前 → 通路', change: '位置', level: 'ふつう', ops: [{ part: 'cafeBoard', set: { 'position.x': 0.1 }, add: { 'rotation.y': 1.3 } },
          { call: () => { const b = P.cafeBoard.userData.box, old = b.slice(); b[0] = -0.3; b[2] = 0.5; return () => { b[0] = old[0]; b[2] = old[2]; }; } }] },   // ぶつかる箱も一緒に動かす(動かさないと、体が看板をすり抜ける)
      { id: 'pole-red', name: 'サインポールが赤一色で止まる', place: '左・床屋', change: '色・動き', level: 'ふつう', ops: [{ part: 'barberPole', tex: 'red' }, { call: () => { arcade.poleSpeed = 0; return () => { arcade.poleSpeed = null; }; } }] },
      { id: 'vending-same', name: '自販機が全部同じ飲み物', place: '右・薬局の横', change: '絵', level: 'ふつう', ops: [{ part: 'vendItems', set: { visible: false } }, { part: 'vendItemsSame', set: { visible: true } }] },
      { id: 'vending-red', name: '自販機の明かりが赤い', place: '右・薬局の横', change: '色', level: 'すぐ分かる', ops: [{ uniform: 'uMisc', to: [1.0, 0.07, 0.04] }, { part: 'vending', set: { 'userData.frontMat.uniforms.uEmTint.value': [1.0, 0.12, 0.08] } }] },
      { id: 'gacha-plus', name: 'ガチャの台が 1 台多い', place: '右・奥の空き店舗の横', change: '増える', level: 'ふつう', ops: [{ part: 'gacha3', set: { visible: true } }] },
      // ---- 置いてある物 ----
      { id: 'bike-gone', name: '自転車がない', place: '左・時計屋の前', change: '消える', level: 'ふつう', ops: [{ part: 'bikeA', set: { visible: false } }] },
      { id: 'bike-flip', name: '自転車が逆向き', place: '右・精肉店の前', change: '向き', level: 'ふつう', ops: [{ part: 'bikeB', add: { 'rotation.y': Math.PI, 'position.z': -1.06 } }] },
      { id: 'pot-grow', name: '植木が大きく育っている', place: '左・金物屋の前', change: '大きさ', level: 'すぐ分かる', ops: [{ part: 'bigPot', set: { 'scale.x': 2.2, 'scale.y': 2.4, 'scale.z': 2.2 } }] },
      { id: 'cone-float', name: 'コーンが浮いている', place: '右・クリーニング店の前', change: '位置', level: 'ふつう', ops: [{ part: 'cone', add: { 'position.y': 1.1 } }] },
      { id: 'flags-red', name: '万国旗が全部赤い', place: '天井', change: '色', level: 'ふつう', ops: [{ part: 'flags', set: { 'material.uniforms.uTintMul.value': [2.4, 0.05, 0.04] } }] },
      { id: 'tube-low', name: '蛍光灯が低く下がっている', place: '天井の奥', change: '位置', level: 'ふつう', ops: [{ part: 'fixtureB', add: { 'position.y': -1.7, 'rotation.y': 0.7 } }] },
      // ---- 映り込み ----
      { id: 'refl-figure', name: '床の映り込みにだけ人影', place: '床・書房の先', change: '映り込み', level: 'ふつう', big: true, ops: [{ call: () => { P.reflFigure.userData.on = true; return () => { P.reflFigure.userData.on = false; }; } }] },
      { id: 'refl-color', name: '映り込みの提灯だけ青い', place: '床ぜんぶ', change: '映り込み', level: 'むずかしい', ops: [{ call: () => { arcade.reflTint = U.uCoolK.value.clone().multiplyScalar(0.9); return () => { arcade.reflTint = null; }; } }] },
      // ---- 全体が変わる見せ場 ----
      { id: 'lights-out', name: '灯りが奥から順に消えてくる', place: '通路ぜんぶ', change: '光', level: 'すぐ分かる', big: true, global: true, ops: [{ uniform: 'uDarkZ', to: L + 12 }],
        tick(ctx, dt, info) { if (info.loop.armed || U.uDarkZ.value < L + 12) U.uDarkZ.value = Math.max(info.player.z - 7, U.uDarkZ.value - dt * 5.6); },
        pose(ctx, p, v) { U.uDarkZ.value = v.z + 12 - p * 9; } },
      { id: 'color-swap', name: '提灯と蛍光灯の色が入れかわる', place: '通路ぜんぶ', change: '光', level: 'すぐ分かる', big: true, global: true,
        ops: [{ uniform: 'uWarm', to: [1.0, 0.24, 0.085] }, { uniform: 'uWarmK', to: [1.0, 0.24, 0.085] }, { uniform: 'uCool', to: [0.62, 0.86, 1.0] }, { uniform: 'uCoolK', to: [0.62, 0.86, 1.0] }],
        apply() { this.k = 0; },
        set(k) { const w = [lerp(1.0, 0.30, k), lerp(0.24, 0.62, k), lerp(0.085, 1.0, k)], c = [lerp(0.62, 1.35, k), lerp(0.86, 0.17, k), lerp(1.0, 0.08, k)]; U.uWarm.value.setRGB(w[0], w[1], w[2]); U.uWarmK.value.setRGB(w[0], w[1], w[2]); U.uCool.value.setRGB(c[0], c[1], c[2]); U.uCoolK.value.setRGB(c[0], c[1], c[2]); },
        tick(ctx, dt, info) { if (info.player.z > 2.5 && this.k < 1) { this.k = Math.min(1, this.k + dt / 1.4); this.set(this.k); } },
        pose() { this.set(1); } },
      { id: 'figure-approach', name: '人影が目を離すたび近づく', place: '通路の奥 → すぐそば', change: '動き', level: 'ふつう', big: true, ops: [{ part: 'figure', set: { visible: true, 'position.x': 0.9, 'position.z': L - 6.6 } }],
        tick(ctx, dt, info) { const f = P.figure.position, pl = info.player, dx = pl.x - f.x, dz = pl.z - f.z, d = Math.hypot(dx, dz);
          if (!info.sees(f.x, f.z, 50) && d > 1.5 && pl.z > 0.5) { const s = Math.min(d - 1.5, 7.5 * dt); f.x += dx / d * s * 0.3; f.z += dz / d * s; } },
        pose(ctx, p, v) { P.figure.position.z = Math.max(v.z + 1.8, lerp(L - 6.6, v.z + 1.8, Math.min(1, p * 1.6))); },
        revert() { P.figure.rotation.y = 0; } },   // 板はカメラの方へ回るので、向きも戻す(点検で「戻し忘れ」と出て気づいた)
      { id: 'tilt', name: '商店街が少し傾いている', place: '全体', change: '向き', level: 'むずかしい', global: true, ops: [{ call: () => { arcade.cameraRoll = 0.045; return () => { arcade.cameraRoll = 0; }; } }] }
    ];
    // 英語の名前・場所・変わり方(id で引く)/ English name, place and kind of change, keyed by id
    const EN = {
      'lantern-plus': ['One extra lantern', 'Right row, middle', 'added'],
      'lantern-blue': ['One lantern is blue', 'Left row, near end', 'color'],
      'lantern-off': ['Three lanterns are out', 'Right row, far end', 'missing'],
      'lantern-low': ['One lantern hangs low', 'Left row, far end', 'position'],
      'sign-mirror': ['Shop sign is mirrored', 'Right: butcher sign', 'direction'],
      'sign-wrong': ['Shop sign has a different name', 'Right: butcher sign', 'text'],
      'poster-eyes': ['Poster grows and its eyes follow you', 'Right: butcher shutter', 'image / size'],
      'poster-swarm': ['The same poster covers every wall', 'Both sides of the arcade', 'added'],
      'shutter-feet': ['Shutter is open and feet show', 'Right: empty shop at the far end', 'opens'],
      'clock-same': ['Every clock glows at 4:44', 'Left: clock shop window', 'image / light'],
      'cafe-figure': ['A figure in the cafe window', 'Left: cafe window', 'image'],
      'cafe-door': ['The cafe door is open', 'Left: cafe door', 'opens'],
      'board-center': ['Sandwich board in the middle of the path', 'In front of the cafe → path', 'position'],
      'pole-red': ['Barber pole is solid red and stopped', 'Left: barber shop', 'color / motion'],
      'vending-same': ['Vending machine sells only one drink', 'Right: next to the pharmacy', 'image'],
      'vending-red': ['Vending machine light is red', 'Right: next to the pharmacy', 'color'],
      'gacha-plus': ['One extra capsule-toy machine', 'Right: beside the empty shop', 'added'],
      'bike-gone': ['The bicycle is gone', 'Left: in front of the clock shop', 'missing'],
      'bike-flip': ['The bicycle faces the other way', 'Right: in front of the butcher', 'direction'],
      'pot-grow': ['The potted plant has grown huge', 'Left: in front of the hardware shop', 'size'],
      'cone-float': ['A traffic cone is floating', 'Right: in front of the dry cleaner', 'position'],
      'flags-red': ['All the bunting flags are red', 'Ceiling', 'color'],
      'tube-low': ['A fluorescent light hangs low', 'Ceiling, far end', 'position'],
      'refl-figure': ['A figure only in the floor reflection', 'Floor: past the bookshop', 'reflection'],
      'refl-color': ['Lanterns are blue only in the reflection', 'Whole floor', 'reflection'],
      'lights-out': ['Lights go out one by one from the far end', 'Whole arcade', 'light'],
      'color-swap': ['Lantern and tube light colors are swapped', 'Whole arcade', 'light'],
      'figure-approach': ['A figure comes closer whenever you look away', 'Far end → right beside you', 'motion'],
      'tilt': ['The arcade is slightly tilted', 'Everything', 'direction'],
    };
    const LV = { '気づけない': 'Too subtle', 'むずかしい': 'Hard', 'ふつう': 'Normal', 'すぐ分かる': 'Obvious' };
    if (opt && opt.lang === 'en') for (const a of list) { const e = EN[a.id]; if (e) { a.name = e[0]; a.place = e[1]; a.change = e[2]; } a.level = LV[a.level] || a.level; }
    return list;
  };
})();
