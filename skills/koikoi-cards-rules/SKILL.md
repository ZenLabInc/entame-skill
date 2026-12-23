---
name: koikoi-cards-rules
description: "Koi-Koi (hanafuda) rules engine with 12 yaku and 4 AI levels. Everything needed to play Koi-Koi: 48 cards, matching, 12 scoring hands, koi-koi calls, score multipliers, four AI levels and switchable local rules. Runs in a browser or Node. 花札「こいこい」のルール一式を、画面なしの JS で入れる(48 枚・場 8・手 8・合わせ・山札・役 12 種・こいこい/勝負・得点・倍の決まり・AI 3 段)。地域ルールのちがいはつまみで変える。「花札のこいこいを作って」「こいこいのルールと役の判定を入れて」「花札の AI を入れて」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/mA4MeMLQfB  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** a complete rules engine for Koi-Koi (the Japanese hanafuda card game): 48 cards, dealing, matching, 12 yaku (scoring hands), the koi-koi / stop decision, scoring, regional-rule switches, and 4 AI levels. No UI, no dependencies; browser and Node.
- **Fastest start:** open `reference/example-rules.html` in a browser — double-click works, no Node, no server, no dependencies. Add `?lang=en` for English. (a full round in text; click your cards or leave auto-play on)
- **Main API:** `const K = KoikoiRules; const s = K.newGame({ seed, lang: 'en' })`; `K.moves(s)` → legal moves; `K.apply(s, move)`; `s.phase` is `'play' | 'pick' | 'koi' | 'end'`, `s.turn`, `s.hands`, `s.field`, `s.taken`, `s.ev` (events of the last move); `K.yaku(taken, s.opts)`; AI: `K.ai.random | greedy | normal | strong (s, K.rng(seed))`.
- **Text / language:** Japanese by default (unchanged). `lang: 'en'` in the options makes yaku names English; card names: `K.CARDS[id].nameEn` or `K.cardName(id, 'en')`; `K.game({ lang: 'en' })` gives English names to the balance tool. Lookup tables: `K.YAKU_EN`, `K.MONTHS_EN`.
- **Common mistakes:** always choose from `K.moves(s)` (do not build moves by hand); handle all three decision phases (`play`, `pick` when two field cards match, `koi`); state is plain data — use `K.clone(s)` before trying moves.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、ダブルクリックで開けばそのまま動く(Node もサーバーも要らない)。URL に `?lang=en` で画面の文字が英語になる(既定はブラウザの言葉。部品そのものの既定は今までどおり日本語)。 英語の名前を足した:`newGame({ lang: 'en' })` で役の名前が英語、札は `K.CARDS[id].nameEn`・`K.cardName(id, 'en')`。

# koikoi-cards-rules — こいこいのルール一式

花札「こいこい」の 1 局ぶんのルールを、状態と手だけで扱う部品です(約 290 行・`reference/rules.js`・`KoikoiRules`)。画面は持たないので、どんな見た目のゲームにも入れられます。Node でもブラウザでも動きます。

- 札:48 枚。id = 月(0〜11)× 4 + 番号(0〜3)。`KoikoiRules.CARDS[id]` に `{ month, monthName, kind('hikari'|'tane'|'tan'|'kasu'), tan('aka'|'ao'|'plain'), name('松に鶴' など) }`
- 役:五光 10・四光 8・雨四光 7・三光 5・猪鹿蝶 5・赤短 5・青短 5・花見で一杯 5・月見で一杯 5・たね 1(5 枚、1 枚ごとに +1)・たん 1(5 枚〜)・かす 1(10 枚〜)
- 進み方:手札から 1 枚出して場の同じ月と合わせる → 山札から 1 枚めくって合わせる → 役ができた(点が増えた)ら「こいこい」か「勝負」。同じ月が場に 2 枚あればどちらを取るか選ぶ。3 枚あれば 4 枚まとめて取る。手札がなくなれば流局
- AI:`KoikoiRules.ai.greedy`(欲ばり:目の前の高い札・いつもこいこい)・`ai.normal`(ふつう:役の進みと相手のじゃま・やめどき)・`ai.strong`(強い:見えない札をまぜ直して 12 通り先読み。1 手に時間がかかる)・`ai.random`。どれも山札と相手の手札はのぞかない

一般によく知られたルールで書いています。地域や家ごとのちがい(点数・花見/月見・親権・倍)は下のつまみで変えます。

## このスキルのファイル

- `reference/rules.js`:部品の本体
- `reference/example-rules.html`:それだけで開いて動く例(文字だけで 1 局。自分で打つことも、自動で進めることもできる)

## AI の仕事(入れ方)

1. `reference/rules.js` をゲームのフォルダに書き換えずに写し、`<script src="rules.js"></script>`(`window.KoikoiRules`)か `require('./rules.js')` で読む。
2. 局を作って、手を打つ。画面は `state.ev`(いまの手で起きたこと)を順に見て動かす。

```js
const K = KoikoiRules;
const s = K.newGame({ seed: 1 });                 // s.hands[0|1]・s.field・s.deck・s.taken[0|1]・s.turn・s.phase
const moves = K.moves(s);                         // いま打てる手。s.phase が 'play' なら { t:'play', card, take }、'pick' なら { t:'pick', take }、'koi' なら { t:'koi', koi:true|false }
K.apply(s, moves[0]);                             // 打つ。s.ev = [{ e:'play', p, card }, { e:'take', p, card, cards:[…] }, { e:'field', card }, { e:'draw', card },
                                                  //   { e:'yaku', p, yaku:[{ key, name, points, cards }], points }, { e:'koikoi', p }, { e:'end', winner, score, yaku, draw }]
if (s.turn === 1 && s.phase !== 'end') K.apply(s, K.ai.normal(s, K.rng(7)));   // 相手は AI
if (s.phase === 'end') { /* s.winner(-1 は流局)・s.score[勝った側]・s.yakuFinal */ }
```

3. 役だけ調べたいとき:`K.yaku(取り札の id の配列, opts)` → `[{ key, name, points, cards }]`。札を出す前に何が取れるか知りたいとき:`K.captureOf(s.field, card, take)`。
4. 何局も続けるゲーム(12 か月戦など)は、局ごとに `newGame({ seed, dealer })` を呼び、点の合計と親の交代はゲームの側で持つ。
5. 札の見た目は自分で用意する。`koikoi-cards-holo` を入れると、同じ id で 48 枚の絵(`HanafudaArt.face(id)`)と札の動き・役の演出が使える。AI 同士を戦わせてバランスを見たいときは `koikoi-cards-balance` に `K.game()` を渡す。
6. ゲームがまだないときは、`reference/example-rules.html` を `index.html` として写し、`rules.js` をとなりに置いて試す。

## つまみ(`newGame` の引数。地域ルール)

| つまみ | 既定 | 意味 |
|---|---|---|
| `seed` | `1` | 配りのもと(同じ数なら同じ配り) |
| `dealer` | `0` | 親(先手) |
| `points` | 上の役の点 | `{ sanko: 6, hanami: 3 }` のように、変えたい役だけ渡す(名前は `goko shiko ameshiko sanko inoshikacho akatan aotan hanami tsukimi tane tan kasu`) |
| `hanami` / `tsukimi` | `true` | 花見で一杯・月見で一杯を役にするか |
| `sakeAsKasu` | `true` | 菊に盃を、かすとしても数えるか |
| `double7` | `true` | 7 文以上は 2 倍 |
| `koikoiDouble` | `true` | 相手がこいこいしたあとに上がると 2 倍 |
| `oyaKen` | `0` | 流局のとき親に入る点(昔からの親権は 6。0 なら引き分け) |
| `drawToGote` / `komi` / `dealerMin` | `0` / `0` / `1` | バランスの直し用(流局は後手に点・後手の上がりに足す点・親が上がれる最低の文数) |

## 入っていないもの

手四・くっつき(配られた時点の役)、雨流れ・霧流れ、三光や猪鹿蝶に足す札の加点、月ごとの場(月札)、3 人以上。場に同じ月が 4 枚出たら配り直す。必要なら `rules.js` の `yaku` と `newGame` に足す。

## つまずいて直したこと(落とし穴)

- AI が手を選ぶときに `apply` の結果を見ると、山札からめくる札まで見えてしまう。`K.evaluate(s, 手, 'normal')` は手札から出した分だけを見て点をつける
- ふつうの AI 同士を 1,000 戦させると、先手(親)の勝率は 54.3%(±3.1%)、10,000 戦で 54.2%(±1.0%)だった。流局は 2% ほど。役の点を変えても勝率は 1% も動かない
- 菊に盃は、持った側の勝率が 76% と飛び抜けて高い(花見・月見の両方に入るため)。弱めたいときは `points: { hanami: 3, tsukimi: 3 }` か `hanami: false`
- `state.ev` は 1 手ごとに作り直される。次の `apply` の前に読む
- **知らない AI に 3 回入れてもらって分かったこと**(人が遊べるこいこい・12 か月の自動対局・役当てクイズ。3 回とも動いた):
  - `phase: 'pick'`(めくった札が場の 2 枚に合い、どちらを取るか選ぶ間)は、めくった札が `s.pending` にだけある。札の合計を数えるときは、この間だけ `pending` の 1 枚を足すと 48 枚になる
  - `reference/example-rules.html` は合う場札が 2 枚のときいつも 1 枚目を取る(自動で進む例のため)。人が遊ぶ画面では、どちらを取るかをクリックで選ばせる
  - 次の局の親(勝った側が親・流局は親のまま など)と、どの 2 倍がかかったかは返さない。画面の側で決める・`base` と `opts` から出す

## 決まり

ブラウザでも Node でも動く、外部ライブラリなしの JS。実行時に外から何も読まない。お金のかかる道具は要らない。

## できたかの確かめ方

`K.yaku([0, 8, 28, 40, 44, 32, 20, 24, 36])` が「五光 10・猪鹿蝶 5・花見で一杯 5・月見で一杯 5」を返すこと。`newGame` から AI 同士で `apply` を回して、必ず `phase === 'end'` になり、札の合計(手札・場・山・取り札)がいつも 48 枚であること。`reference/example-rules.html` を開いて、エラーなく 1 局が最後まで進むこと。
