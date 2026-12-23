---
name: gacha-rates
description: "Gacha drop rates, pickup banners and pity, with a 10,000-pull self-test. Gacha logic with rate tables, featured items, pity counter, history and saving. It pulls 10,000 times to confirm the displayed rates. Also works for loot drops and card packs. ガチャの抽選を入れる。提供割合の表・ピックアップ・天井(〇回で確定)・結果の記録を持ち、1 万回引いて表示どおりに出るかを自分で点検できる。「ガチャの抽選を作って」「提供割合と天井を入れて」「確率が表示どおりか確かめて」と頼まれたら使う。"
metadata:
  source: https://entame-skill.jp/s/jiX9eLt4vF  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** the gacha drawing logic only (no visuals, no dependencies): drop-rate table, pickup share, pity (guaranteed after N pulls), seeded RNG, save/load, and a self-test that pulls 10,000+ times and compares shown vs. actual rates. Works in browsers and Node.
- **Fastest start:** open `reference/example.html` in a browser — double-click works, no Node, no server, no dependencies. Add `?lang=en` for English. With Node: `node example-check.mjs en` (exit code 0 = all checks passed).
- **Main API:** `const gacha = GachaRates.create({ seed, rarities: [{ id, label, rate }], pool: [{ id, name, rarity, pickup, weight }], pickupShare, pity: { rarity, count }, lang })`; `gacha.draw()`, `gacha.drawMulti(10)` → `{ item, rarity, pity, isNew }`; `gacha.table()` (the numbers to show players); `gacha.pityLeft()`; `gacha.verify(n)` / `gacha.verifyText(n)`; `gacha.save()` / `gacha.load(json)`.
- **Text / language:** names and labels are your own data. The only built-in text is `verifyText()`: Japanese by default, English with `create({ lang: 'en' })` or `verifyText(n, { lang: 'en' })`. Error messages are English + Japanese.
- **Common mistakes:** `rarities` must be listed rarest first and `rate` must sum to 1 (otherwise `create` throws); every rarity with a rate needs at least one item in `pool`; show players `table()` (same numbers the roller uses), not hand-written percentages; with pity the real top-rarity rate is higher than the base rate — `table().rarities[].effective` has it.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、ダブルクリックで開けばそのまま動く(Node もサーバーも要らない)。URL に `?lang=en` で画面の文字が英語になる(既定はブラウザの言葉。部品そのものの既定は今までどおり日本語)。 ブラウザで開く例 `reference/example.html` を足した(表・引く・点検)。Node の例は `node example-check.mjs en` で英語になる。

# ガチャの抽選(提供割合・ピックアップ・天井・自己点検)

ガチャの「中身を決める」部分だけの部品です。見た目には依らない素の JavaScript(ブラウザでも Node でも動く。ライブラリなし)。

- 提供割合の表(レア度ごとの割合と、キャラごとの割合)を 1 つの設定から作り、**抽選と画面の表示が同じ数字を使う**
- ピックアップ(同じレア度の中での取り分)、天井(〇回目までに出なければ〇回目は確定)
- 種つきの乱数(同じ種なら同じ結果)。結果の記録、保存と復元
- 自己点検:本番の状態を触らずに 1 万回(以上)引き、表示・天井込みの式・実際に出た割合を並べた表を返す

ファイル:このスキルのフォルダの `reference/gacha-rates.js`(部品。そのまま写す)、`reference/example-check.mjs`(Node で点検を動かす例)。

演出(引いたあとの光や登場)は入っていません。同じ作者の `gacha-reveal`(three.js の演出)に結果を渡すか、自分の画面に出します。

## AI の仕事(入れ方)

1. `reference/gacha-rates.js` をゲームのフォルダに写し、`<script src="gacha-rates.js"></script>` で読む(`window.GachaRates` に入る)。Node では `require('./gacha-rates.js')`
2. ユーザーに、レア度と割合・キャラの一覧・ピックアップ・天井の回数を聞く(決まっていなければ下の例の値で作り、あとで変えられると伝える)
3. 設定を 1 つ書いて作る

```js
const gacha = GachaRates.create({
  seed: 1234,                                    // 省くと毎回ちがう種。試しや再現のときは決める
  rarities: [                                    // 珍しい順。rate の合計は 1(ずれていると作るときにエラーで止まる)
    { id: 'rainbow', label: '★5', rate: 0.02 },
    { id: 'gold',    label: '★4', rate: 0.13 },
    { id: 'blue',    label: '★3', rate: 0.85 },
  ],
  pickupShare: 0.7,                              // ピックアップがあるレア度で、ピックアップが占める割合
  pity: { rarity: 'rainbow', count: 80 },        // 天井。なければ書かない
  pool: [
    { id: 'miori', name: 'ミオリ', rarity: 'rainbow', pickup: true },
    { id: 'kagura', name: 'カグラ', rarity: 'rainbow' },
    { id: 'shizuha', name: 'シズハ', rarity: 'gold' },   // weight: 2 を付けると、同じ仲間の中で 2 倍出やすい
    { id: 'koharu', name: 'コハル', rarity: 'blue' },
  ],
});
const r = gacha.draw();          // { item, rarity, pity(天井で出たか), index(通算), pityCount(引く前の数え), isNew(初めて出たか) }
const ten = gacha.drawMulti(10); // 10 連
gacha.pityLeft();                // 天井まであと何回(次が確定なら 1)
gacha.table();                   // 画面に出す表:{ pity, rarities:[{id,label,rate,effective}], items:[{id,name,rarity,pickup,rate,effective}] }
gacha.verify(10000);             // 点検:{ n, ok, rows:[{label,kind,shown,expected,actual,count,z,ok}], pity:{count,maxGap,forced,ok} }
gacha.verifyText(100000);        // 同じ点検を文字の表で
gacha.stats(); gacha.history();  // 通算・レア度ごとの数・直近の記録
localStorage.setItem('gacha', gacha.save());  gacha.load(localStorage.getItem('gacha'));   // 保存と復元(乱数の位置も入る)
```

4. **画面に出す提供割合は、必ず `gacha.table()` から作る。** 別の場所に数字を書いて表示しない(表示と実装がずれる原因になる)
5. 天井があるときは、表に「1 回ごとの割合(`rate`)」と「天井込みの実際の割合(`effective`)」の両方を出すか、少なくとも天井の回数を表のそばに書く
6. 作ったら `gacha.verify(10000)` を動かし、`ok` が true であることを確かめる(下の「確かめ方」)

## 天井があると、実際の割合は表示より上がる

1 回ごとの割合が p、天井が N 回のとき、いちばん上のレア度が実際に出る割合は `p / (1 − (1 − p)^N)` になります(2%・80 回なら約 2.50%)。そのぶん、ほかのレア度は少しだけ下がります(13% → 約 12.93%)。

- 点検で「実際に出た割合」を **1 回ごとの割合(2%)と比べると、正しい実装でも不合格になる**(10 万回で 2.45% 前後が出る)。この部品は、天井込みの式の値(`effective`)と比べます
- 判定は 4σ(正しい実装が運だけで落ちるのは 1 万回に 1 回もない幅)。割合のごく小さいキャラは、1 万回では数が少ないので、10 万回で点検する
- 天井の点検は「いちばん上のレア度が出なかった最長の間が N 回以下か」で見ます

## つまみ

| 名前 | 既定 | 意味 |
|---|---|---|
| `seed` | 時刻 | 乱数の種。同じ種なら同じ結果 |
| `rarities[].rate` | — | 1 回ごとの割合。合計 1 |
| `pickupShare` | 0.5 | ピックアップの取り分(同じレア度の中)。ピックアップしかいないレア度では 1 になる。ピックアップがなければ書かなくてよい |
| `pool[].weight` | 1 | 同じ仲間(ピックアップ同士・それ以外同士)の中での出やすさ |
| `pity.count` | なし | 天井の回数(50 と書けば、49 回出なかったとき 50 回目が確定)。天井がないなら `pity` を書かない(`effective` は `rate` と同じになる) |
| `historyMax` | 500 | 記録に残す件数 |
| `verify(n, { seed, z })` | 10000・固定の種・4 | 点検の回数・乱数の種・判定の幅(σ) |

## よくある頼まれ方

- **10 連で ★4 以上を 1 つ確定にしたい**:この部品には入っていません。足すときは `drawMulti` の結果を見て最後の 1 つを引き直す形にし、**そのぶん実際の割合が変わる**ので、表と点検(`effective` の式)も一緒に直す。直さずに足すと、表示と実装がずれます
- **天井を引き継ぎたい・リセットしたい**:`save()` / `load()` で持ち越す。リセットは新しく `create` する
- **「このキャラだけ出やすくして」**:そのキャラに `pickup: true` を付け、`pickupShare` で同じレア度の中の取り分を決める(ほかが 2 人なら 0.7 で、残りは 0.15 ずつ)
- **閉じても続きから始めたい**:1 回引くたびに `save()` を保存し、開くときに保存があれば `load()` する(乱数の位置と天井の数も続く)
- **「何回で 50% 出る?」を出したい**:天井がないとき、n 回で 1 つ以上出る割合は `1 − (1 − p)^n`(1% なら 70 回で約 50.5%)。パックなら n = 枚数 × パック数
- **演出につなぎたい**:`draw()` の結果から `{ id, name, rarity, isNew }` を作って演出に渡す。演出の都合(昇格の見せ方など)で結果を変えない

## 守ること(確率を出すとき)

- 表示する割合は、本当にその割合で出るものだけにする。表示と抽選を同じ設定から作り、点検の結果を残す
- 有料で引かせるガチャは、国やストアごとに表示の決まりがあります。公開する前に、出す先(アプリのストア・配信サービス)の決まりをユーザーに確かめてもらう
- 「あと少しで出そう」に見せるために、抽選の結果を演出側で変えない

## 落とし穴(作ったときに実際に起きたこと)

- **ピックアップの取り分 0.5 で ★5 が 2 人だと、ピックアップの意味がなくなる**(2 人とも 1.000%)。表に出して初めて気づいた。0.7 にして 1.4% と 0.6% にした
- **点検の表を「描いた回数」で 1 行ずつ出す作りにしたら、録画の道具では表が空のまま写った**(録画は何フレームも進めてから 1 回だけ描く)。動きは経過フレームか時刻で数える
- 天井で確定した回も、乱数は同じ数だけ使う(レア度用と中身用の 2 つ)。確定の回だけ使う数を変えると、同じ種でも天井の有無で以降の結果がずれて、再現できなくなる
- 割合の合計が 1 でない設定(たとえば 2%・13%・80%)は、黙って動かすと最後のレア度が増える。作るときにエラーで止める

## 確かめ方

1. `reference/example-check.mjs` を `gacha-rates.js` と同じフォルダに置き、コマンドで `node example-check.mjs` を実行する。全部の行が ○ で、終了コードが 0
2. 自分の設定で `gacha.verify(10000).ok === true`。`rows` の `shown`(表示)・`expected`(天井込み)・`actual`(実際)を画面かコンソールに出して、ユーザーに見せる
3. 天井:`verify().pity.maxGap` が天井の回数以下。`pity.forced`(天井で確定した回数)が 0 でない(天井が働いている)
4. 同じ種で 2 回作って同じ結果になること、`save()` → `load()` で続きが同じになること
5. 画面の提供割合の数字が `gacha.table()` の値と同じであること(手で書いた数字が残っていない)
