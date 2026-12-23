---
name: danmaku-shooter
description: "Danmaku Shooter: make a bullet-hell game, with a checker that proves it can be dodged. A full bullet-hell kit in plain JavaScript: blossoms, whirls, lasers and turning bullets as data, boss phases, graze, bombs, replays, 4 levels and touch. A checker finds undodgeable patterns and scores difficulty. 弾幕シューティング(bullet hell / danmaku)をブラウザで動く形で作る。弾の型をデータで足せ、ボスの段階・グレイズ・ボム・低速移動・難しさ 4 段階・リプレイ・タッチ操作入り。「弾幕ゲームを作って」「ボスの弾幕を足して」「この弾幕は避けられる?」「make a bullet hell game」と頼まれたら使う。避けられない弾幕を見つけ、難しさを数で出す検査つき。"
metadata:
  source: https://entame-skill.jp/s/JDfulQt5Mk  # 元のスキル。改造して配るときも、この行は残してください
---

# 弾幕シューティング / Danmaku (Bullet Hell) Shooter

素の JavaScript と Canvas 2D だけの弾幕シューティング一式。外から何も読み込まず、絵も音も全部コードで作る。`index.html` をダブルクリックすれば遊べる。

A complete bullet-hell shooter in plain JavaScript and Canvas 2D. No libraries, no image or audio files. Double-click `index.html` to play. **Reply to the user in the user's language; the game UI already has Japanese and English.**

| File (`reference/`) | 中身 / What it is |
|---|---|
| `danmaku-core.js` | 弾・自機・敵・ボス・得点の計算。画面に触らない / simulation only, runs in browser and Node |
| `danmaku-stage.js` | **面のデータ。ふつうはここだけ書き換える** / stage data — usually the only file you edit |
| `danmaku-draw.js` | 絵。敵や自機の絵は `sprites` / renderer; character drawings live in `sprites` |
| `danmaku-sound.js` | 曲と効果音の合成 / synthesized music and effects |
| `danmaku-app.js` | キー・タッチ・メニュー・リプレイ / input, menus, replays |
| `danmaku-bot.js` | すき間を読んで飛ぶ操縦者 / the pilot that finds gaps |
| `check-danmaku.js` | 避けられるかの検査(Node)/ survivability checker (Node) |
| `index.html` | 入口 / entry page |

## 手順 / Steps

1. `reference/` の中身を全部、ユーザーの作業フォルダに写す。まず `index.html` を開いて動くことを見る。
   Copy everything in `reference/` into the user's project and open `index.html` once to see it run.
2. 頼まれた世界観を決める:題名、自機、ボスの名前、舞(段階)の名前、色。**既存の作品のキャラ・曲・技名・題名は使わず、新しく作る。**
   Decide the theme: title, player, bosses, phase names, colors. **Invent them. Never reuse characters, music, spell names or titles from existing games.**
3. `danmaku-stage.js` を書き換える(下の「面のデータ」)。`id` も変える(記録の保存先になる)。`index.html` の `data-stage` と、ファイル先頭の `.orizuru` も同じ名前にそろえる。
   Edit `danmaku-stage.js`. Change `id` (used for saved scores) and keep `data-stage` in `index.html` and `.orizuru` at the top of the stage file in sync.
4. 絵を変えるなら `danmaku-draw.js` の `sprites` に関数を足す(下の「絵の足し方」)。
   For new looks, add functions to `sprites`.
5. **`node check-danmaku.js --difficulty all` を通す。** `IMPOSSIBLE` は必ず直し、`HARD` は直すか人が遊んで確かめる。
   Run the checker. Always fix `IMPOSSIBLE`; fix `HARD` or have a person play it.
6. ブラウザで開き、「確かめ方」を全部見てから渡す。
   Open it in a browser and go through "How to verify" before handing over.

## 単位 / Units

1 step = 1/60 秒。場は 480×640 px。速さ = px/step(2 はゆっくり、4 は速い)。角度は度で **0 = 右、90 = 下、180 = 左、270 = 上**。`time` だけは秒。
1 step = 1/60 s. Field 480×640 px. Speed = px per step (2 slow, 4 fast). Angles in degrees, clockwise: **0 right, 90 down**. Only `time` is in seconds.

## 弾の型 / Bullet patterns

型は `{ type, ...数字 }` のデータ。敵やボスの `fire` に 1 つか配列で書く(並べれば同時に出る)。
A pattern is plain data. Put one, or an array to layer them, in `fire`.

| type | 形 / Shape | 主な数字 / Main fields |
|---|---|---|
| `ring` | 円形 / full circle | `n, speed, spin` |
| `aimed` | 自機狙いの列 / line aimed at the player | `n, speed, step`(1 発ごとの速さの差) |
| `nway` | 扇 / fan | `n, spread, speed`(`angle` を書くと固定、書かなければ自機狙い / fixed if `angle` is set, else aimed) |
| `spiral` | 渦 / whirl | `n`(腕の数), `every`(4〜6), `spin`, `spin2`(渦の曲がりが変わり続ける) |
| `flower` | 花 / blossom | `n, petals, depth`(0〜0.6) |
| `laser` | 予告つきの光 / beam with a warning | `n, warn, live, width, sweep`(度/step), `spread` |
| `rain` | 上から降る / falls from the top | `n, speed, jitter` |
| `wall` | すき間のある横一列 / row with a gap | `gap, pitch, speed` |
| `combo` | 組み合わせ / group | `list: [型, 型, ...]` |

どの型にも書ける / Common fields:

- `start` 撃ち始め、`every` 間隔、`times` 回数、`burst` + `rest`(burst 回撃って rest 休む)/ timing in steps
- `spin` 1 回ごとに回す角度、`aim: true` 自機の向きを基準に、`angle` 基準の角度、`jitter` ばらつき(度)/ direction
- `to` + `accel` 速さを `to` まで変える、`curve` 曲がり続ける(度/step)、`alt: true` 1 回ごとに曲がりを逆に / motion
- `layers` + `layerSpeed` 同じ向きに速さ違いで重ねる、`at: [x, y]` 撃つ位置のずれ、`orbit: { n, r, speed }` 周りを回る点から撃つ、`mirror: true` 左右対称にもう 1 つ / copies
- `bullet: { shape, color }` 形は `bead orb petal grain blossom lantern shard ring`、色は `sakura ake yamabuki wakatake sora fuji shiro ai`(配列なら順番に)/ look
- `fixed: true` 難しさで増減させない、`diff: { easy: { n: 8 }, extreme: { n: 40 } }` 難しさごとの上書き / difficulty

**時間差で曲がる弾 / Delayed turns** — `then` に「出てから何 step 後に何をするか」を並べる:

```js
{ type: 'nway', angle: 270, n: 23, spread: 260, every: 8, burst: 6, rest: 72,
  speed: 3.6, to: 0.4, accel: 0.075, bullet: { shape: 'petal', color: 'ake' },
  then: [ { at: 58, aim: true, to: 2.3, accel: 0.04 } ] }          // 開いて止まり、自機へ向く / open, stop, then turn to the player

{ type: 'nway', angle: 90, n: 6, spread: 260, every: 66, speed: 3, to: 0.6, accel: 0.045, bullet: { shape: 'lantern', color: 'ake' },
  then: [ { at: 62, split: { type: 'flower', n: 40, petals: 5, speed: 1.9, bullet: { shape: 'petal', color: 'sakura' } } } ] }   // 花火のように割れる / bursts like fireworks
```

`then` で使えるもの / ops: `aim`, `turn`(度), `angle`, `speed`(すぐ変える), `to` + `accel`(なめらかに), `curve`, `color`, `shape`, `split`(`keep: true` で元の弾も残す), `die`.

**新しい型を足す / Add your own type** — 面のデータの前に読む JS で:

```js
Danmaku.definePattern('heart', (emit, p, c) => {     // c: { k 何回目, x, y, aim 自機の角度, base 基準の角度, rng, W, H }
  const { sin, cos, atan2 } = Danmaku.math;          // Math.sin ではなくこちら(リプレイがどのブラウザでも一致する)
  for (let i = 0; i < p.n; i++) {
    const t = i / p.n * 2 * Math.PI, x = 16 * sin(t) ** 3, y = -(13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t));
    emit(atan2(y, x) * 180 / Math.PI + c.base, p.speed * Math.sqrt(x * x + y * y) / 16);   // emit(角度, 速さ, { x, y } 省略可)
  }
});
// 使う / use: { type: 'heart', n: 40, every: 70, speed: 2, bullet: { shape: 'petal', color: 'ake' } }
```

乱数は必ず `c.rng()` を使う(`Math.random()` を使うとリプレイが壊れる)。検査でも使うときは、`definePattern` を面のファイルの中に置く(Node では `require('./danmaku-core.js')` から取る)。
Always use `c.rng()`, never `Math.random()`. To let the checker see the new type, put `definePattern` inside the stage file (in Node, get it from `require('./danmaku-core.js')`).

## 面のデータ / Stage data

```js
{ id: 'my-stage', title: { ja: '題名', en: 'Title' }, sections: [
  { kind: 'waves', name: { ja: '道中', en: 'Waves' }, length: 900, waves: [        // length = 何 step 続くか
    { at: 40, sprite: 'butterfly', count: 6, gap: 14, mirror: true,                // mirror = 1 体おきに左右反対
      from: [60, -30], to: [120, 150], hold: 0, exit: [300, -60], hp: 18, r: 14,   // 来る → 止まる → 去る。dx = 横にずらす量
      fire: { type: 'aimed', every: 50, times: 2, speed: 2.4, bullet: { shape: 'bead', color: 'sora' } } } ] },
  { kind: 'boss', boss: { id: 'boss1', sprite: 'goldfish', name: { ja: '…', en: '…' }, r: 30, home: [240, 150], reward: { lives: 1 },
    phases: [
      { hp: 3000, time: 32, move: { sway: [70, 14], period: 420 }, fire: [ /* 型 */ ] },                       // 名前なし = 通常
      { name: { ja: '…', en: '…' }, hp: 4200, time: 40, bonus: 300000, move: { hop: 150, area: [130, 110, 350, 180] }, fire: [ /* 型 */ ] } ] } } ] }
```

- 数字は **`hard` の値で書く**。ほかの難しさは `DIFFICULTY`(core)の倍率で弾の数・速さ・間隔が変わる / Write numbers for `hard`; other levels are scaled.
- 名前のある段階は、当たらず・ボムを使わずに倒すとボーナス。時間切れでも次へ進む / Named phases pay a bonus if cleared with no hit and no bomb.
- HP の目安:自機が正面に当て続けると、低速で 1 秒に 330、通常で 180。15〜20 秒で倒せる段階なら 4,000〜5,000 / The player deals 330 damage per second in slow mode, 180 otherwise.

## 絵の足し方 / Drawing your own characters

```js
DanmakuDraw.sprites.dragonfly = (ctx, t, lean) => { /* 原点を中心に、半径 20〜30 で描く。t は毎フレーム 1 増える */ };
```

`index.html` で `danmaku-draw.js` の後に読む。自機は `drawPlayer` の `crane` を差し替える。弾の色は `PAL`、弾の形は `bakeBullets`、背景は `bakeBackdrop`(外側)と `bakeGround`(遊ぶ場所)。
**背景は暗めで彩度を抑え、弾は白いふち + 明るい色にする。** 背景に弾と同じ明るさのものを置かない。
Keep the field dark and muted; keep bullets bright with a white rim. Nothing in the background may be as bright as a bullet.

## 部品の API / API

```js
const g = Danmaku.createGame({ stage, difficulty: 'hard', seed: 1234 });   // easy | normal | hard | extreme
g.step({ mx, my, focus, shoot, bomb });     // 1/60 秒進める。mx, my = 動かす px。キーなら Danmaku.moveFromKeys(-1..1, -1..1, focus)
g.events                                    // この step の出来事:shot hit graze kill phase phaseend bomb struck miss boss bossdown clear gameover ...
g.bullets.n; g.score; g.graze; g.player.lives; g.boss; g.over; g.cleared;
const rep = g.replay();                     // JSON。種と入力だけなので小さい / seed + inputs
const r = Danmaku.replayReader(rep); let i; while ((i = r.next())) g2.step(i);   // 同じ stage・difficulty・seed で作った g2 が同じ結果になる
Danmaku.createGame({ stage, practice: { section: 1, phase: 2 }, immortalBoss: true, ghost: true });   // 1 段階だけ・ボス無敵・自機無敵
const view = DanmakuDraw.createView(canvas, g); view.resize(); view.events(g.events); view.draw();
```

ブラウザでは `DanmakuApp`(`game`, `begin({ level, practice, ai, replay })`, `speed`, `perf`)で中を見られる。URL に `?seed=7` で同じ展開、`?lang=en` で英語。

操作 / Controls: 矢印・WASD 移動、Z・Space 撃つ、X・K ボム、Shift 低速、P 休む、M 消音。タッチは指でなぞって移動(自動で撃つ)、2 本目の指か「低速」で低速、「花火」でボム。当たってから 8 step 以内のボムは間に合う。

## 避けられるかの検査 / Survivability check

```
node check-danmaku.js --difficulty all --seeds 3          # 全部の段階(見本の面で 2〜3 分)/ every phase
node check-danmaku.js --phase 3,1 --difficulty extreme    # 1 段階だけ。番号は 0 から / one phase, 0-based
node check-danmaku.js --pattern '{"type":"ring","n":40,"every":30,"speed":2}'
node check-danmaku.js --stage ./my-stage.js --json
node check-danmaku.js --full --difficulty hard --replay out.json    # 通しで遊ばせる / play the whole stage
node check-danmaku.js --self-test                         # 検査そのものが正しいか / test the checker
```

ボスを倒さず、ボムも使わず、制限時間いっぱい避け続けられるかを見る(いちばん厳しい条件)。
The boss never dies and no bombs are used, so this is the worst case.

- **OK** … 1 度も当たらない入力が実際に見つかった / a no-hit run was actually found
- **HARD** … 見つからなかったが、すき間が消えた瞬間もない。人が確かめる / not found, but gaps never fully closed
- **IMPOSSIBLE** … 画面のどこにいても逃げ場がなくなる瞬間があった(4px のマスの精度)/ no safe cell anywhere at some moment
- `score` 難しさ 0〜100。`open%` 動ける場所の割合の平均、`tight%` いちばん狭い 5% の時、`hits/min` 反応の遅い操縦者が 1 分に当たる回数 / difficulty and its ingredients
- 終了コード / exit code: 0 = 全部 OK、1 = HARD あり、2 = IMPOSSIBLE あり

`score` は機械の目安で、人の感じる難しさそのものではない。**同じゲームの中で並べて比べる**のに使う。hard の目安:道中 15〜30、ボスの通常 50〜60、舞 60〜80。
The score is a machine estimate: use it to compare phases within one game, not as the truth about how people feel.

難しすぎるとき / Too hard: `n` を減らす → `every` を延ばす → `speed` を下げる、の順。`aimed` と `rain` を重ねると、読めない当たりが増える。
やさしすぎるとき / Too easy: `curve`(`alt: true`)や `then` で軌道を交差させる。弾を増やすより面白くなる。

## 合格の条件 / Acceptance

1. ページを開くと題の画面が出て、難しさを選ぶとすぐ遊べる。コンソールにエラーが 1 つも出ない。
   The page opens on a title screen, choosing a level starts play at once, and the console shows no errors.
2. 検査が全部の難しさ・全部の段階で `IMPOSSIBLE` 0 件で、`HARD` が残るならそのことが利用者に伝えられている。
   The check reports 0 `IMPOSSIBLE` for every phase on every level, and any `HARD` left is told to the user.
3. ボスごとに違う形の弾幕が 3 つ以上あり、止めた 1 枚の絵だけで見分けがつく。
   Each boss has at least three patterns that can be told apart from a single still frame.
4. 弾がいちばん多い場面でも、自機の当たる点と、近くの弾の輪郭がはっきり見える。
   Even at the busiest moment, the player's hit point and the outline of nearby bullets are clearly visible.
5. 当たるのは見えている点だけで、弾の絵の端に触れただけでは当たらない。
   Only the visible dot can be hit; brushing the edge of a bullet's drawing does not count.
6. 被弾すると残機が 1 減り、ボムで周りの弾が消え、残機が 0 になると終わりの画面が出て、そこからもう一度始められる。
   A hit costs one life, a bomb clears bullets, zero lives shows an end screen, and play can restart from there.
7. ボスの段階が変わるとき、弾が消え、次の舞の名前が画面に出る。
   When a boss phase changes, bullets disappear and the next phase's name appears.
8. 同じリプレイを 2 回流すと、最後の得点が同じになる。
   Playing the same replay twice ends with the same score.
9. 幅 375px の画面で、横にはみ出さず、指だけで移動・ボム・低速ができる。
   At 375px wide nothing overflows, and moving, bombing and slowing down all work by touch alone.
10. 題名・キャラ・技の名前・曲・絵に、既存の作品のものが 1 つも入っていない。
    No title, character, move name, music or artwork comes from an existing work.

## 確かめ方 / How to verify

1. `node check-danmaku.js --self-test` が `SELF-TEST PASSED`、`node check-danmaku.js --difficulty all` の終了コードが 0。
2. ブラウザで開き、コンソールにエラーがない。Z を押しながら動かず立っていると、被弾 → 残機が減る → 終わりの画面 → 「もう一度」で始まる。
3. 題の画面の「AI の操縦を見る」で最後まで流し、全部の段階の見た目を見る。「練習」で 1 段階ずつ開ける。
4. コンソールで `DanmakuApp.perf` を見る。`step + draw` が 1 フレーム 16ms に収まっていること。
5. 開発者ツールで幅 375px・タッチにして、指でなぞって動き、「花火」「低速」が押せる。

EN: self-test passes; checker exits 0; no console errors; standing still leads to hit → fewer lives → end screen → restart; watch the AI play every phase; `DanmakuApp.perf` stays under 16 ms per frame; touch works at 375 px.

## よくある失敗 / Common mistakes

- **壁のすき間が実は通れた / 通れなかった** … 目で決めない。弾の間隔が 11px ある「すき間のない壁」は本当に通り抜けられた(自機の当たりは半径 2.5px)。検査に聞く / Don't judge gaps by eye; ask the checker.
- **当たり判定を絵と同じ大きさにする** … 理不尽に感じる。絵の半径の 1/3〜1/2 にする(`SHAPES` の `hit`)/ Hitboxes must be much smaller than the drawing.
- **渦の `every` を難しさの倍率に任せる** … 4 → 3 の丸めで密度が急に 1.3 倍になり、extreme だけ避けられなくなった。小さい `every` は `diff` で決める / Small `every` values jump when scaled; pin them with `diff`.
- **`fire` を同じ速さのリングだけで作る** … 量が多くても単調。向き・速さ・色の違う 2〜3 個を重ね、1 つは自機狙いにして動かす / Layer 2–3 contrasting patterns, one aimed.
- **撃ってすぐの弾に当たる** … 出てから 8 step は当たらない作りにしてある(`GRACE`)。ザコは自機に近すぎると撃たない / New bullets are harmless for 8 steps.
- **`Math.random()`・`Date`・`Math.sin` を計算側で使う** … リプレイがずれる。`c.rng()` と `Danmaku.math` を使う / They break replays.
- **面のデータを変えたのに古いリプレイを流す** … 合わなくなる。`id` を変えるか、保存を消す / Old replays don't fit a changed stage; change `id`.
- **ES modules に書き換える** … `file://` で開けなくなる。このまま `<script src>` で読む / ES modules won't load from `file://`.
- **`shadowBlur` を毎フレーム弾に使う** … 一気に重くなる。光は先に小さな絵に焼く(`bakeBullets`)/ Bake glows into sprites.

## 決まり / Rules

- 既存作品のキャラ・曲・技名・題名・絵を真似しない。「〇〇風」と頼まれたら、遊びの仕組みだけを取り入れ、名前と絵は新しく作る / Borrow mechanics, never characters, music, names or art.
- ライセンスは MIT。改造・商用も自由 / MIT license.
