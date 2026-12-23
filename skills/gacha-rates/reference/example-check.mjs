// gacha-rates.js の点検を Node で動かす例。使い方: node example-check.mjs      (英語で出すとき / English output: node example-check.mjs en)
// Node がなければ example.html をブラウザで開く(同じ点検が画面に出る)/ No Node? Open example.html in a browser instead.
// 表示した割合どおりに出るか・天井を越えないか・同じ種で同じ結果になるか、を確かめて、だめなら 1 で終わる
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const GachaRates = require('./gacha-rates.js');
const EN = process.argv[2] === 'en';
const config = {
  lang: EN ? 'en' : 'ja',
  seed: 1234,
  rarities: [                                   // 珍しい順に書く。rate の合計は 1
    { id: 'rainbow', label: '★5', rate: 0.02 },
    { id: 'gold', label: '★4', rate: 0.13 },
    { id: 'blue', label: '★3', rate: 0.85 },
  ],
  pickupShare: 0.7,                              // ★5 が出たときの 7 割がピックアップ
  pity: { rarity: 'rainbow', count: 80 },        // 80 回目までに出なければ 80 回目は確定
  pool: [
    { id: 'a', name: EN ? 'Pickup character' : 'ピックアップのキャラ', rarity: 'rainbow', pickup: true },
    { id: 'b', name: EN ? 'Standard ★5' : 'いつもの ★5', rarity: 'rainbow' },
    { id: 'c', name: EN ? '★4 #1' : '★4 その 1', rarity: 'gold' },
    { id: 'd', name: EN ? '★4 #2' : '★4 その 2', rarity: 'gold' },
    { id: 'e', name: EN ? '★3 #1' : '★3 その 1', rarity: 'blue' },
    { id: 'f', name: EN ? '★3 #2' : '★3 その 2', rarity: 'blue' },
  ],
};
const gacha = GachaRates.create(config);
console.log(gacha.verifyText(100000));
const v = gacha.verify(100000);
// 同じ種なら同じ結果になるか
const a = GachaRates.create(config).drawMulti(200).map(r => r.item.id).join(), b = GachaRates.create(config).drawMulti(200).map(r => r.item.id).join();
console.log(a === b ? (EN ? '○ same seed → same results' : '○ 同じ種で同じ結果') : (EN ? '× same seed but different results' : '× 同じ種なのに結果が違う'));
// 保存して読み直しても続きが同じか
const g1 = GachaRates.create(config); g1.drawMulti(37); const saved = g1.save(); const next1 = g1.drawMulti(50).map(r => r.item.id).join();
const g2 = GachaRates.create(config); g2.load(saved); const next2 = g2.drawMulti(50).map(r => r.item.id).join();
console.log(next1 === next2 ? (EN ? '○ save → load continues identically' : '○ 保存 → 復元で続きが同じ') : (EN ? '× results differ after load' : '× 復元したら続きが違う'));
process.exit(v.ok && a === b && next1 === next2 ? 0 : 1);
