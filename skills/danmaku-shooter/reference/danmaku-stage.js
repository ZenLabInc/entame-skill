/* danmaku-stage.js — sample stage "Orizuru Yako / Night Flight of the Paper Crane". Data only. MIT.
 * 見本の面。ここだけ書き換えれば別のゲームになる。数字は「hard」の値で書く(ほかの難しさは自動で増減する)。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.DanmakuStages = root.DanmakuStages || {}).orizuru = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const B = (shape, color) => ({ shape, color });

  return {
    id: 'orizuru',
    title: { ja: '折鶴夜行', en: 'Night Flight of the Paper Crane' },
    sections: [
      // ---------------- 道中 1 ----------------
      { kind: 'waves', name: { ja: '灯の川', en: 'River of Lights' }, length: 1080, waves: [
        { at: 40, sprite: 'butterfly', count: 6, gap: 14, mirror: true, from: [60, -30], to: [120, 150], exit: [300, -60], hp: 18, inT: 70, outT: 130,
          fire: { type: 'aimed', every: 50, times: 2, speed: 2.4, n: 1, bullet: B('bead', 'sora') } },
        { at: 260, sprite: 'pinwheel', count: 2, mirror: true, from: [120, -30], to: [120, 130], hold: 170, exit: [120, -60], hp: 130, r: 17,
          fire: { type: 'spiral', n: 3, every: 7, times: 26, spin: 13, speed: 2.1, bullet: B('petal', 'sakura') } },
        { at: 520, sprite: 'butterfly', count: 8, gap: 12, mirror: true, from: [-30, 90], to: [190, 170], exit: [120, -60], hp: 18,
          fire: { type: 'nway', every: 60, times: 1, n: 3, spread: 40, speed: 2.5, bullet: B('bead', 'yamabuki') } },
        { at: 760, sprite: 'lantern', count: 1, from: [240, -40], to: [240, 140], hold: 230, exit: [240, -80], hp: 420, r: 24, clears: true, score: 8000,
          fire: [ { type: 'flower', n: 40, petals: 5, depth: 0.4, every: 62, speed: 2.5, spin: 18, bullet: B('petal', ['sakura', 'yamabuki']) },
                  { type: 'aimed', start: 30, every: 62, n: 3, step: 0.4, speed: 2.4, bullet: B('orb', 'ake') } ] },
      ] },
      // ---------------- ボス 1:金魚 ----------------
      { kind: 'boss', boss: {
        id: 'hiougi', sprite: 'goldfish', name: { ja: '緋扇', en: 'Hiougi, the Scarlet Fan' }, r: 30, home: [240, 150], reward: { lives: 1, bombs: 1 },
        phases: [
          { hp: 3000, time: 32, move: { sway: [70, 14], period: 420 }, fire: [
            { type: 'ring', n: 34, every: 38, speed: 2.0, spin: 5, bullet: B('orb', ['ake', 'yamabuki']) },
            { type: 'nway', start: 24, every: 76, n: 7, spread: 52, layers: 4, layerSpeed: 0.35, speed: 2.3, bullet: B('grain', 'shiro') } ] },
          { name: { ja: '一の舞 二重の水紋', en: 'First Dance: Twofold Ripples' }, hp: 4200, time: 40, bonus: 300000, move: { sway: [36, 8], period: 520 }, fire: [
            { type: 'ring', n: 36, every: 30, speed: 2.6, to: 1.6, accel: 0.02, curve: 0.42, alt: true, spin: 4, bullet: B('ring', ['sora', 'wakatake']) },
            { type: 'aimed', start: 60, every: 102, n: 4, step: 0.45, speed: 2.1, bullet: B('orb', 'shiro') } ] },
          { name: { ja: '二の舞 尾びれの扇', en: 'Second Dance: Fan of the Trailing Fin' }, hp: 4600, time: 42, bonus: 350000, move: { hop: 150, area: [130, 110, 350, 180] }, fire: [
            { type: 'nway', angle: 270, n: 23, spread: 260, every: 8, burst: 6, rest: 72, spin: 0, speed: 3.6, to: 0.4, accel: 0.075, bullet: B('petal', ['ake', 'sakura', 'yamabuki', 'sakura', 'ake']),
              then: [ { at: 58, aim: true, to: 2.3, accel: 0.04 } ] },
            { type: 'ring', start: 70, n: 20, every: 100, speed: 1.4, bullet: B('blossom', 'fuji') } ] },
        ] } },
      // ---------------- 道中 2 ----------------
      { kind: 'waves', name: { ja: '花の峠', en: 'Pass of Flowers' }, length: 900, waves: [
        { at: 30, sprite: 'lantern', count: 2, mirror: true, from: [90, -40], to: [90, 120], hold: 210, exit: [60, -80], hp: 240, r: 22,
          fire: { type: 'ring', n: 18, every: 40, speed: 2.3, spin: 7, curve: 0.3, alt: true, bullet: B('bead', ['wakatake', 'sora']) } },
        { at: 170, sprite: 'butterfly', count: 10, gap: 12, mirror: true, from: [200, -30], to: [80, 200], exit: [-60, 60], hp: 18,
          fire: { type: 'aimed', every: 70, times: 1, n: 2, step: 0.6, speed: 2.4, bullet: B('grain', 'yamabuki') } },
        { at: 420, sprite: 'pinwheel', count: 4, dx: 108, from: [78, -40], to: [78, 110], hold: 220, gap: 16, exit: [78, -80], hp: 120, r: 17,
          fire: { type: 'spiral', n: 2, every: 9, times: 26, spin: 17, speed: 2.0, bullet: B('petal', ['fuji', 'sakura']) } },
      ] },
      // ---------------- ボス 2:月の蛾 ----------------
      { kind: 'boss', boss: {
        id: 'oborobane', sprite: 'moth', name: { ja: '朧羽', en: 'Oborobane, Moth of the Hazy Moon' }, r: 30, home: [240, 150],
        phases: [
          { hp: 3800, time: 34, move: { sway: [60, 12], period: 460 }, fire: [
            { type: 'spiral', n: 8, every: 5, spin: 9.5, speed: 2.3, bullet: B('petal', 'wakatake') },
            { type: 'spiral', n: 6, every: 10, spin: -14, speed: 1.7, bullet: B('orb', 'sora') } ] },
          { name: { ja: '三の舞 月虹の格子', en: 'Third Dance: Moonbow Lattice' }, hp: 4800, time: 42, bonus: 400000, move: { sway: [20, 6], period: 600 }, fire: [
            { type: 'laser', n: 6, every: 210, start: 10, angle: 15, spin: 25, sweep: 0.11, warn: 75, live: 95, width: 20, bullet: { color: ['sora', 'fuji'] } },
            { type: 'ring', start: 40, n: 28, every: 34, speed: 1.6, spin: 6, bullet: B('blossom', ['shiro', 'sora']) },
            { type: 'aimed', start: 150, every: 105, n: 3, step: 0.4, speed: 2.4, bullet: B('grain', 'yamabuki') } ] },
          { name: { ja: '四の舞 千輪咲き', en: 'Fourth Dance: A Thousand Blooms' }, hp: 5000, time: 44, bonus: 450000, move: { hop: 170, area: [120, 100, 360, 170] }, fire: [
            { type: 'nway', angle: 90, n: 6, spread: 260, every: 66, spin: 11, speed: 3.0, to: 0.6, accel: 0.045, minDist: 0, bullet: B('lantern', ['yamabuki', 'ake']),
              then: [ { at: 62, split: { type: 'flower', n: 40, petals: 5, depth: 0.5, speed: 1.9, minDist: 30, bullet: B('petal', 'sakura') } } ] },
            { type: 'nway', start: 45, every: 66, n: 3, spread: 24, speed: 2.5, bullet: B('bead', 'shiro') } ] },
          { name: { ja: '終の舞 花嵐の夜明け', en: 'Last Dance: Petal Storm at Daybreak' }, hp: 7600, time: 60, bonus: 800000, move: { sway: [30, 10], period: 700 }, fire: [
            { type: 'spiral', n: 8, every: 4, spin: 7, spin2: 0.23, speed: 2.1, diff: { extreme: { n: 10, every: 4 } }, bullet: B('petal', ['sakura', 'sakura', 'fuji']) },
            { type: 'flower', start: 90, n: 60, petals: 5, depth: 0.42, every: 120, speed: 2.0, spin: 21, diff: { extreme: { n: 60, every: 116 } }, bullet: B('blossom', 'yamabuki') },
            { type: 'rain', start: 300, n: 1, every: 32, speed: 1.7, jitter: 6, fixed: true, bullet: B('grain', 'shiro') } ] },
        ] } },
    ],
  };
});
