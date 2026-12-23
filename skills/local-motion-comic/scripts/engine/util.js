// 数値・乱数・イージングの小道具(シリーズに依存しない)
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** t が a→b のどこにいるかを 0..1 で返す */
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const ease = {
  inCubic: x => x * x * x,
  outCubic: x => 1 - Math.pow(1 - x, 3),
  inOutCubic: x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  outBack: x => { const c1 = 2.2, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
};
/** 決定的な乱数(同じ seed なら同じ列)。書き出しのたびに絵が変わらないようにする */
export function rng(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** アニメの「3コマ打ち」相当:描き換えを 1/n 秒ごとに止める */
export const held = (t, n = 8) => Math.floor(t * n) / n;
