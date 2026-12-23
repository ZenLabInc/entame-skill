---
name: koikoi-cards-balance
description: "Balance a card game by running AI against AI 1,000 times. Reports first-player win rate, how often each hand appears and how strong each card is, then adjusts scores and rules toward a 50% first-player win rate. Runs in Node or a browser. (バグ多め)カードゲームを AI 同士で N 戦(既定 1,000)させ、先手の勝率・役(コンボ)の出やすさと平均の点・札ごとの効き方を表にし、つまみ(点数・ルール)を 1 つずつ・2 つ組で変えて「先手の勝率が 50% に近づく案」を出す。画面なしの純粋な JS で Node でもブラウザでも動く。「私のカードゲームを AI 同士で戦わせて偏りを表にして」「先手が有利すぎないか調べて」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/CfwZECXLJv  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** balance any 2-player card game by self-play: run AI vs AI 1,000 times, report the first-player win rate with its error margin, how often each combo occurs, which cards matter most, then try rule changes ("knobs") on the same deals and rank them by how close they bring the game to 50/50.
- **Fastest start:** open `reference/example-balance.html` in a browser — double-click works, no Node, no server, no dependencies. Add `?lang=en` for English. (a tiny sample game runs 1,000 games, draws the chart and suggests fixes)
- **Main API:** `const st = CardBalance.run({ game, agents: [ai0, ai1], n: 1000, seed })`; `CardBalance.report(st, game)` (Markdown); `const res = CardBalance.suggest({ game, agents, n, seed, knobs })`; `CardBalance.suggestReport(res)`; step-wise for live UIs: `CardBalance.runner(cfg).step(8)`, `CardBalance.suggester(cfg).step(60)`. `game = { init(rng, opts), current(s), moves(s), apply(s, m), done(s), result(s) → { winner, scores, combos, tags } }`.
- **Text / language:** combo/card/knob names come from your `game` object. Built-in report text is Japanese by default; use `report(st, game, { lang: 'en' })`, `suggestReport(res, { lang: 'en' })`, `suggest({ …, lang: 'en' })`, or set `CardBalance.lang = 'en'` once.
- **Common mistakes:** use the same `seed` when comparing rule variants (same deals); read the ± margin before trusting a change (the report says when it could be chance); an agent must return one of `game.moves(s)`; for Koi-Koi take `game` from the separate `koikoi-cards-rules` skill (`KoikoiRules.game()`).

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、ダブルクリックで開けばそのまま動く(Node もサーバーも要らない)。URL に `?lang=en` で画面の文字が英語になる(既定はブラウザの言葉。部品そのものの既定は今までどおり日本語)。

# koikoi-cards-balance — 自己対戦でバランスを数字で見る

## 注意(バグ多め)

- 作り手は、こいこい(`koikoi-cards-rules`)と、例のページの小さなゲームの 2 つでしか確かめていない。ルールとの口の書き方しだいで、終わらない局・偏った数字が出る(終わらない局は `stats.errors` に入り、引き分けに数える)
- 数字は **AI の打ち方に強く左右される**。こいこいでは「ふつう同士」で先手 54% だが、「ふつう 対 欲ばり」では先手 80%・後手なら 24% になった。ルールの偏りを見るときは、両方に同じ AI を使う
- 1,000 戦の誤差は ±3% ある。差が小さい案は「たまたまかも」と表に出る。小さな差を見たいときは 10,000 戦にする(こいこいの 1 手読みで 0.6 秒)
- 直す案は、渡したつまみの中からしか出ない。つまみを 1 つずつと、動きの大きかった 4 つの 2 つ組までしか試さない
- **知らない AI に 3 回入れてもらった結果**(自作の数字カードの取り合い・三目並べ・ブラックジャック風の 2 人対戦。3 回ともエラーなく表と直す案が出た)で、次の不具合が残っている:
  - 勝ち負けがついた局が 0(全部引き分け)のとき、先手の勝率を「0.0%」と出す。そのまま直す案を探すと、引き分けを勝ち負けにするだけの案を「よくなった」と選んでしまう(三目並べの「ふつう」同士で起きた)
  - 直す案の「いちばん良い」は 50% にいちばん近い案を選ぶだけ。もとが誤差の内(49.5% など)でも、誤差の内の案を選ぶ
  - `CardBalance.report()` の札の表は、札の種類が少ないと上位と下位の行が重なり、同じ行が 2 回出る
  - 先読みの AI(`rollout`)は続きを「ふつう」で打って比べるので、ふつうの穴を突くだけの強さになることがある(三目並べで先手 98%)。ルールの偏りを測るのには、両方に同じ「ふつう」か自作の AI を使う

## このスキルのファイル

- `reference/balance.js`(約 185 行・`CardBalance`。Node では `require`、ブラウザでは `<script>`)
- `reference/example-balance.html`:それだけで開いて動く例(小さなカードゲーム「三すくみの 9 枚」を 1,000 戦させ、線のグラフと表と直す案を出す)

こいこいで使うときは、**先に `koikoi-cards-rules` を入れる**(`KoikoiRules.game()` がそのまま「ルールとの口」になる)。ほかのゲームは下の口を自分で書く。

## AI の仕事(入れ方)

1. `reference/balance.js` をゲームのフォルダに書き換えずに写す。
2. ユーザーのゲームのルールを読み、**ルールとの口**(画面と切り離した、状態と手だけの形)を書く。画面のコードとルールが混ざっているときは、まずルールだけを取り出す。

```js
const game = {
  init(rng, opts) { /* 配る。乱数は必ず rng()(0〜1)を使う。opts はつまみ */ return state; },
  current(state) { return 0 /* か 1。いま手番の側。0 が先手 */; },
  moves(state) { return [/* いま打てる手ぜんぶ */]; },
  apply(state, move) { /* 手を打って state を書きかえる */ },
  done(state) { return /* 終わったか */; },
  result(state) { return { winner: 0 /* 1、引き分けは -1 */, scores: [a, b],
    combos: [{ name: '役の名前', player: 0, points: 5 }],     // 出た役・コンボ・技(なければ [])
    tags: [[/* 先手が持っていた札の id や名前 */], [/* 後手 */]] }; },   // 札ごとの効き方を見るための印(なければ省く)
  tagName(tag) { return '札の名前'; },                        // 省ける
  knobs: [{ key: 'points.flush', label: 'フラッシュを 4 点に', values: [4] }],   // 直す案のつまみ(省ける。key は opts の名前。点でつなぐと入れ子)
};
```

3. AI(`(state, rng) => 手`)を 2 つ用意する。まずはでたらめ `CardBalance.agents.random(game)` で通し、次にそのゲームの「ふつうの打ち方」を書く。目安は 3 段:欲ばり(目の前の点だけ)・ふつう(役の進み・相手のじゃま・やめどき)・強い(`CardBalance.agents.rollout(game, ふつう, 12)`。`game.clone` と、相手の手札と山をまぜ直す `game.determinize(state, 見る側, rng)` が要る)。
4. 回して表にする。

```js
const stats = CardBalance.run({ game, agents: [ai, ai], n: 1000, seed: 1, opts: {} });
console.log(CardBalance.report(stats, game));                 // Markdown の表(先手の勝率 ±誤差・役の出やすさ・札の効き方)
const res = CardBalance.suggest({ game, agents: [ai, ai], n: 1000, seed: 1 });   // 直す案。同じ配り(同じ seed)で比べる
console.log(CardBalance.suggestReport(res), res.best && res.best.label);
```

5. 画面で数字を育てて見せたいときは、少しずつ進める形を使う:`const r = CardBalance.runner({ … }); 毎フレーム r.step(8); r.stats を描く; r.done まで`。直す案は `CardBalance.suggester({ … })` を同じように `step(60)` で進め、`s.result.candidates`・`s.progress` を描く。描き方の例は `reference/example-balance.html`。
6. 結果を伝えるときは、**先手の勝率と誤差の幅、どの案がどれだけ動かしたか、誤差より大きい変化か**を数字で言う。案を当てたあとは、もう一度回した数字を見せる。

## 返ってくる数字(`stats`)

`played`・`wins[先手, 後手]`・`draws`・`firstWinRate`(勝ち負けがついた局のうち先手が勝った割合)・`ci95`(95% の誤差の幅 ±)・`avgScore[先手, 後手]`・`avgPlies`・`ms`・`history`(100 点の勝率の線)・`errors`(終わらなかった局)。`CardBalance.comboRows(stats)` で役の表、`CardBalance.tagRows(stats, game)` で札の表(持った側の勝率)。

## つまみ

| つまみ | 既定 | 意味 |
|---|---|---|
| `n` | `1000` | 局数。小さな差を見るなら 10000 |
| `seed` | `1` | 配りのもと。変えて結果が動く幅も見る |
| `opts` | `{}` | ルールのつまみ(`game.init` に渡る) |
| `maxPlies` | `2000` | これを超えても終わらない局は打ち切って `errors` に入れる |
| `target`(suggest) | `0.5` | 近づけたい先手の勝率 |
| `pairs` / `pairTop`(suggest) | `true` / `4` | 2 つ組も試すか・動きの大きい何個から組むか |

## つまずいて直したこと(落とし穴)

- **1 つのつまみでは足りない・行きすぎる**。こいこいでは 54.3% に対し、点数を変える案は ±1% しか動かず(誤差の内)、「親は 2 文以上でないと上がれない」は 46.2% まで行きすぎた。2 つ組を試すようにして「親は 2 文以上 + 流局は親に 6 点」の 48.6% が出た
- **AI に山札をのぞかせない**。1 手読みの AI が `apply` の結果(山札からめくった札まで入る)を見て手を選ぶと、ずるになる。手の良さは、打つ前に分かることだけで決める関数にする
- **比べる 2 つは同じ配りで**。seed を変えると 1,000 戦で 54.3% と 53.4% のように 1% は動くので、案の差と区別がつかない
- 役の点を変えても勝率はほとんど動かない(点は「勝ったときの大きさ」で、勝ち負けの回数は変わりにくい)。勝率を動かしたいなら、上がりの条件や流局の扱いをつまみにする

## 決まり

ブラウザでも Node でも動く、外部ライブラリなしの JS。実行時に外から何も読まない。お金のかかる道具は要らない。

## できたかの確かめ方

`CardBalance.run` が止まらずに返り、`stats.errors` が空で、`wins[0] + wins[1] + draws` が局数と同じこと。同じ seed で 2 回回して同じ数字になること。`reference/example-balance.html` を開いて、線と表と直す案が出ること。
