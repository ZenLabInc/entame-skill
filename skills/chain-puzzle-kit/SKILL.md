---
name: chain-puzzle-kit
description: "Chain Puzzle Kit: falling-block chains, trace combos and drop-and-merge from one set of parts. Build three satisfying puzzle games from dependency-free parts: tunable game feel, a 4-level AI, daily puzzle, resume, touch, JA/EN. A balance tool lets AI play hundreds of games and tabulates length and difficulty. 触って気持ちいいパズルを一言で作る部品。落ちてくる組を積む連鎖・指でなぞるコンボ・落として合体する物理の 3 つの土台を、同じ部品(ため・つぶれ・上がる音・飛ぶ数字・揺れ・止め、強さ 4 段の AI、1 日 1 問、続きから、キーとタッチ、形の印、日英)から作る。依存なしの JavaScript。AI に何百回も遊ばせて長さと難しさを表にする点検つき。「落ちものパズルを作って」「連鎖するゲーム」「合体パズル」「パズルの難しさを調整したい」で使う。"
metadata:
  source: https://entame-skill.jp/s/bC9Y8gtwPz  # 元のスキル。改造して配るときも、この行は残してください
---

# 連鎖パズルの部品(chain-puzzle-kit) / Chain puzzle kit

日本で育った「触って気持ちいいパズル」を、一言で作るための部品です。ブラウザだけで動き、外から何も読み込みません(依存なしの JavaScript、Canvas 2D、音は Web Audio で合成、画像ファイル 0 枚)。

A dependency-free JavaScript kit for three kinds of satisfying puzzle games, all built from the same parts. Runs in any modern browser, loads nothing from outside.

| 土台 base | 遊び方 how it plays | ファイル |
|---|---|---|
| `drop` 落ちもの連鎖 | 落ちてくる組を積み、同じ色を 4 つつなげると消える。落ちた先でまた消えると連鎖 / stack falling sets, connect 4 to clear, chain when the rest falls into another match | `cpk-drop.js` |
| `trace` なぞってコンボ | 1 つつまんで盤をなぞると、通った玉と入れ替わる。離すと 3 つ並んだ所が消え、コンボが続く / grab one piece, trace across the board, release to clear lines of 3 | `cpk-trace.js` |
| `merge` 落として合体 | 丸い物を箱に落とす。同じ物どうしが触れると 1 段大きくなる(自前の軽い物理) / drop round things; two of a kind merge into a bigger one (own light physics) | `cpk-merge.js` |

3 つとも同じ部品を使います:気持ちよさ(`cpk-juice.js`)、描画・操作・対戦 AI・1 日 1 問・続きから(`cpk-view.js`)、乱数・保存・日英・入力(`cpk-core.js`)、見た目(`skin-wagashi.js`、和菓子)。

## 入れ方 / Quick start

1. このスキルの `reference/` の中の `cpk-core.js` `cpk-juice.js` `cpk-drop.js` `cpk-trace.js` `cpk-merge.js` `cpk-view.js` `skin-wagashi.js` を、作るゲームのフォルダに写す(使わない遊びの 1 ファイルは省いてよい)。 / Copy the `cpk-*.js` files and `skin-wagashi.js` from `reference/` into your project.
2. いちばん早いのは `reference/starter.html` を `index.html` として写すこと。3 つの遊びと ひとり・対戦・今日の一問 を切り替えられる 1 枚のページになっている。 / Fastest: copy `reference/starter.html` as `index.html`.
3. 自分のページに入れるなら、この順で読み、1 回呼ぶ。 / Or load the scripts in this order and make one call:

```html
<canvas id="game" style="width:100%;height:100vh;display:block"></canvas>
<script src="cpk-core.js"></script><script src="cpk-juice.js"></script>
<script src="cpk-drop.js"></script><script src="cpk-trace.js"></script><script src="cpk-merge.js"></script>
<script src="cpk-view.js"></script><script src="skin-wagashi.js"></script>
<script>
  var session = CPK.play(document.getElementById('game'), {
    mode: 'drop',          // 'drop' | 'trace' | 'merge'
    variant: 'solo',       // 'solo' ひとり | 'versus' AI と対戦 | 'daily' 今日の一問 | 'watch' AI が遊ぶのを見せる
    level: 2,              // AI の強さ 1..4(versus・watch)
    lang: 'ja',            // 'ja' | 'en'(省くと端末の言語)
    resume: true,          // 続きがあれば続きから(solo)
    shapes: false,         // true で形の印を強める(色の見分けにくい人のため)
    cfg: { colors: 4 },    // 遊びの設定(下の「設定」)
    juice: { shake: 1 },   // 気持ちよさの強さ(下の「気持ちよさの部品」)
    onEnd: function (r) { /* r.score, r.win, r.reason, r.maxChain, r.best, r.foeScore, r.date */ }
  });
  // session.setPaused(true) / session.restart() / session.destroy() / session.setShapes(true) / session.setLang('en')
</script>
```

4. `file://` でそのまま開ける(サーバーは要らない)。キャンバスの大きさは CSS で決める(中で画面の密度に合わせる)。 / Works from `file://`. Size the canvas with CSS.
5. できたら下の「確かめ方」と「合格の条件」を通す。難しさを変えたら `tools/balance.mjs` を回す。 / Then run the checks below; rerun `tools/balance.mjs` after any rule change.

## 合格の条件 / Acceptance

できあがったゲームが次を満たしていれば良い。 / The result is done when all of these hold.

1. 3 つの遊び(落ちもの連鎖・なぞってコンボ・落として合体)のうち頼まれたものが、最初の 1 手から「おしまい」の表示まで、キーボードだけでも指だけでも遊べる。 / Each requested game can be played from the first move to the game-over screen with the keyboard alone and with touch alone.
2. 消える直前に玉が一瞬ためてからはじけ、連鎖・コンボが 1 つ進むごとに音が 1 段高くなり、数字が飛び、連鎖が長いほど揺れと止めが強くなるのが、見て聞いて分かる。 / Pieces wind up before they pop; each further chain step sounds one note higher, shows a flying number, and shakes and pauses a little more.
3. 気持ちよさの強さ(ため・つぶれ・音の上がり幅・数字・揺れ・止め)を数で変えると、その 1 つだけが変わり、0 にするとその演出だけが消える。 / Changing one game-feel number changes only that effect; 0 turns only that effect off.
4. 幅 375px の画面で、盤とボタンが画面からはみ出さず、横にスクロールしない。 / At 375 px width the board and buttons fit with no sideways scrolling.
5. 色を見なくても、玉の種類が形(輪郭)だけで見分けられる。 / Piece kinds can be told apart by silhouette alone, without colour.
6. 画面の文字を日本語と英語に切り替えられる(または英語だけでも遊び方が分かる)。 / On-screen text switches between Japanese and English.
7. 同じ日に「今日の一問」を 2 回開くと同じ問題が出て、途中でページを閉じた「ひとり」の遊びは続きから始められる。 / The daily puzzle is the same on every try on the same day, and an interrupted solo game resumes.
8. 対戦の AI は強さ 1 より 4 のほうが明らかに点が高く、どの強さも自分の盤を最後まで遊ぶ。 / The versus AI plays its own board to the end, and level 4 clearly outscores level 1.
9. `node tools/balance.mjs` が全部 PASS で終わる(同じ種で同じ結果・強さの順・早すぎる詰み 5% 以下・「ふつう」の平均が目標の長さ・終わらない回が 5% 以下・2 連鎖以上が 5% 以上)。 / `node tools/balance.mjs` ends with every line PASS.
10. ブラウザのコンソールに誤りが 0 件で、既存の商品の名前・キャラクター・絵・盤の決まりをそのまま使っていない。 / Zero console errors, and no names, characters, art or exact board rules taken from an existing product.

## 3 つの土台の決まりと設定 / Rules and settings

設定は `CPK.play` の `cfg`、または `new CPK.DropChain(cfg)` などに渡す。全部の既定値は各ファイルの先頭の `DEF` にある。 / Pass settings as `cfg`. All defaults are in `DEF` at the top of each file.

### drop — 落ちもの連鎖 / falling sets

- 盤は 7×12。2 個組(たまに 3 個組)が落ちてくる。同じ色が `minGroup`(4)個つながると消える。上の玉が落ちてまた消えると連鎖で、点は 1・3・6・10 倍と伸びる。出口(上の中央)がふさがると終わり
- 自分の工夫:3 個組(`trioRate`)、どの色にもつながる星(`wildRate`)、時間で降ってくる石(`pressure`、隣で消すと一緒に消える)。対戦では石は相手の連鎖から来る
- よく変える設定:`colors`(色数 3〜6)、`fallMs`(落ちる速さ)、`speedEvery` と `speedMul`(だんだん速く)、`pressure: { everyMs, count, grow }`(`null` で石なし)、`cols` `rows` `minGroup`、`maxPieces`(組数を決める)
- 自分で動かすとき:`game.update(dtMs)`、`game.move(-1|1)`、`game.rotate(1|-1)`、`game.softDrop(true|false)`、`game.hardDrop()`。出来事は `game.onEvent = function (e) {}`(`spawn` `lock` `settle` `tame` `pop` `turn` `stones` `attack` `warn` `over`)

### trace — なぞってコンボ / trace and swap

- 盤は 6×6。1 つつまんで動かすと、通った玉と入れ替わる(斜めも可)。最初に入れ替えてから `moveMs`(6 秒)以内に離す。縦か横に `minLine`(3)個並んだ所が消え、降ってきた玉でまたそろうとコンボが続く
- 自分の工夫:お茶の温度(`gauge`)。1 手ごとに冷め(`drain`、手が進むほど `drainGrow` ずつ増える)、1 コンボごとに `heal` だけ温まる。0 で終わり。対戦では 2 コンボ目から相手のお茶を冷ます
- よく変える設定:`colors`(4〜6)、`moveMs`、`diagonal`、`drain` `drainGrow` `heal`、`maxTurns`
- 自分で動かすとき:`game.grab(idx)`、`game.dragTo(idx)`、`game.release()`、`game.update(dtMs)`。`release()` は消える順番(`steps`)を返すので、演出はそれを順に再生する

### merge — 落として合体 / drop and merge

- 箱は 340×440(論理単位)。9 段階に育ち(半径は 21 から 1 段ごとに 1.2 倍、点は 1 段ごとに 2 倍)、小さい 4 種類のどれかが出る。同じ物どうしが触れると吸い寄せられ(`fuseMs` のため)、1 段大きい物になる。`chainMs`(0.9 秒)以内に続けてくっつくと連鎖で点が伸びる。線(`lineY`)より上に物が残ったまま `overflowMs` たつと終わり
- 自分の工夫:連鎖の倍率、いちばん大きい物どうしは消えて大きな点、箱を「とんとん」と揺らす(`nudges` 回。3 連鎖で 1 回増える)、対戦では連鎖で相手に小石を送る(そばで合体が起きると消える)
- よく変える設定:`tiers`(何段まで育つか)、`r0` と `growth`(大きさ)、`spawnTiers`(出てくる種類)、`width` `height` `lineY`、`dropTimerMs`(時間内に落とさないと勝手に落ちる)、`maxDrops`
- 自分で動かすとき:`game.update(dtMs)`、`game.aimX = x`、`game.drop(x)`、`game.nudge()`。物は `game.bodies`(`x` `y` `r` `tier` `a` 角度)

## 気持ちよさの部品 / Game-feel parts(`cpk-juice.js`)

どれも独立していて、強さを数で決める(0 = 無し、1 = 標準、2 = 強め)。`CPK.play` の `juice`、または `new CPK.Juice({...})`。あとから `session.juice.k.shake = 0.5` のように変えてもよい。 / Each part is independent with its own strength number.

| 名前 key | 何 what | 単体の使い方 API |
|---|---|---|
| `tame` | 消える前のため(少し縮んでから、ふくらんではじける) wind-up | `CPK.Juice.tameCurve(p, k)` → 大きさの倍率(p = 0..1) |
| `squash` | つぶれと伸び(着地・回転・合体のばね) squash & stretch | `juice.squash(key, 0.3)`、描くとき `juice.scale(key)` → `{ sx, sy }` |
| `pitch` | 連鎖ごとに上がる音(日本の五音で 1 段ずつ) rising pitch | `juice.note(n)`(n = 0, 1, 2…) |
| `numbers` | 数字の飛び方(はずんで出て、上へ流れて消える) flying numbers | `juice.number(x, y, '+120', { size, color })`、`juice.drawNumbers(ctx)` |
| `shake` | 軽い揺れ screen shake | `juice.shake(px)`、`juice.offset()` → `{ x, y }` |
| `stop` | 止め(ヒットストップ) hit stop | `juice.stop(ms)`。毎フレーム `var gameDt = juice.step(dtMs)` の値でゲームを進める(止めの間は 0) |
| `particles` | かけらと輪 | `juice.burst(x, y, { color, count })`、`juice.ring(x, y, r, color)`、`juice.drawSparks(ctx)` |
| `volume` | 音量 0〜1 | `juice.setVolume(v)`、最初の操作で `juice.unlock()` |

まとめて鳴らす:`juice.chain(n, x, y, { color, label, points })` は、n 連鎖目に合う音・止め・揺れ・かけら・数字を一度に出す。自分のゲームにこの部品だけを入れることもできる(`cpk-core.js` と `cpk-juice.js` の 2 つで動く)。

## 対戦の AI / AI opponents(強さ 4 段階)

`level` 1 やさしい・2 ふつう・3 つよい・4 名人。強さは「先読みの深さ」と「反応と指の速さ」の両方で決まる(速く落ちる盤では、遅い AI は端まで運べない)。数は各ファイルの `AI` の表(`CPK.dropAI.params` など)で変えられる。 / Strength = look-ahead depth plus reaction and finger speed; edit the `AI` table in each file.

- `CPK.dropAI.choose(game, level, rng)` → `{ x, rot }`、`CPK.traceAI.choose(...)` → `{ start, path }`、`CPK.mergeAI.choose(...)` → `{ x }`
- 画面の対戦相手は、人と同じ操作(1 マスずつ動かす・なぞる・狙って落とす)を同じ速さで行う。点検では `ai.step(game, level, rng)` で演出を飛ばして一気に進める

## 1 日 1 問・続きから・言葉 / Daily puzzle, resume, language

- **1 日 1 問**:`variant: 'daily'`。種は日付から作る(日本時間の 0 時に変わる。世界中で同じ問題)。組数・手数・個数が決まっていて、点を競う。`CPK.daily(mode)` → `{ key: '2026-12-23', seed, cfg }`。メダルの線は `CPK.dailyTargets(mode, null, function (lines) {})` で、同じ問題を強さ 1・2・3 の AI が解いた点(銅・銀・金)。 / Seeded by the date (changes at 00:00 UTC+9, same puzzle worldwide).
- **続きから**:`variant: 'solo'` では自動で保存し、`resume: true` で続きから始まる。`CPK.hasSave(mode, store)` で続きがあるか分かる。保存先は `store: CPK.store('自分の名前.')`(localStorage)。最高点は `best.<mode>` に入る
- **日英**:画面の言葉は `CPK.WORDS.ja` と `CPK.WORDS.en`。足す・変えるときはここに書く。自分のページの言葉は `var t = CPK.i18n({ ja: {...}, en: {...} }, lang)` で同じように扱える

## 操作 / Controls

| | キーボード | タッチ・マウス |
|---|---|---|
| drop | ← → 動かす、↑ か X で回す(Z で逆)、↓ ゆっくり落とす、Space 一気に落とす | 左右になぞる・軽くたたいて回す(盤の左 3 割は逆回り)・下へ長くなぞるとゆっくり・下へはじくと一気 |
| trace | 矢印で選ぶ、Space でつまむ・離す(つまんだまま矢印で入れ替え) | つまんでなぞり、離す |
| merge | ← → 狙う、Space か ↓ 落とす、X とんとん | 触れた所を狙い、離すと落ちる。「とんとん」のボタン |

## 見た目を替える / Reskin

題材(和菓子・縁日・昆虫・文房具など)を替えるときは `reference/skin-wagashi.js` を写して描き替え、`CPK.play(canvas, { skin: CPK.skins.自分の名前 })` で渡す。いちばん小さい例は `cpk-view.js` の `CPK.skins.plain`(色と形だけ、約 40 行)。 / Copy `skin-wagashi.js`, redraw the pieces, pass it as `skin`.

スキンが持つもの:`font`(`{px}` を含む CSS の font)、`ink` `paper` `accent` `dim`(色)、`background(ctx, W, H)`、`tray(ctx, x, y, w, h, { kind, cell, cols, rows, mini })`(盤)、`piece(ctx, c, x, y, size, st)`(盤の玉。c は 1〜6 の色・7 星・8 石。`st` は `{ sx, sy, alpha, mood: 'idle'|'tame'|'fall'|'pop', shapes }`)、`link(ctx, c, x1, y1, x2, y2, size)`(つながり)、`ball(ctx, tier, x, y, r, st)`(合体する物。tier -1 は小石。`st.angle` で回す)、`color(c)` と `ballColor(tier)`(かけらの色)。

- **形を色ごとに変える**(丸・花・四角・六角・しずく形など)。色だけで分けない。`st.shapes` が true のときは輪郭を太くし、印を付ける
- 毎フレーム描くと重いので、和菓子のスキンは 1 種類ずつ小さなキャンバスに描いて使い回している(`sprite()`)。同じやり方を勧める
- 既存の作品のキャラクター・名前・絵を使わない。題材は自分で選ぶ

## 点検スクリプト / Balance tool(`tools/balance.mjs`、Node 18 以上、依存なし)

AI に何百回も遊ばせて、1 回の長さ・連鎖の分布・詰みの早さを表にする。ブラウザは要らない(演出の待ち時間は時間に数え、描画だけ飛ばす)。`reference/` と同じ並びなら何も渡さなくてよい。場所が違うときは `--lib <cpk-*.js のあるフォルダ>`。 / Lets the AI play hundreds of games and prints the balance as tables.

```sh
node tools/balance.mjs                          # 3 つの遊びを強さ 1〜4 で測り、合否を出す(約 2 分)
node tools/balance.mjs --mode drop --runs 300   # 1 つだけ、回数を増やす
node tools/balance.mjs --mode drop --set colors=5 --set pressure.everyMs=9000     # 設定を変えて測る
node tools/balance.mjs --mode drop --sweep colors=3,4,5 --sweep fallMs=900,650,400   # 色数や速さを変えたときの難しさの表
node tools/balance.mjs --mode trace --target 180   # 「ふつう」の平均が 180 秒になる設定を探す
node tools/balance.mjs --selftest               # わざと壊した 6 つの設定を、点検が見つけられるか確かめる
```

- 表の列:平均・中央・p10・p90(秒)、早い詰み(45 秒未満で終わった割合)、打切(20 分たっても終わらない割合)、手数、点、連鎖(コンボ)の分布 1〜5+、最大
- 合否(1 つでも FAIL なら終了コード 1):同じ種で同じ結果/強い AI ほど点が高い/「ふつう」(`--level` で変更)の早い詰みが 5% 以下/平均の長さが `--min`〜`--max` 秒(既定 120〜300)/終わらない回が 5% 以下/2 連鎖以上が 5% 以上
- `--target 秒`:その遊びのつまみ(drop は石の間隔・増え方・落ちる速さ、trace は冷め方と温まり方、merge は大きさと種類)を総当たりし、近い順に 5 つを測り直して表にする。探す範囲は `--sweep 名前=値,値` で自分で決められる

### 測った数字 / Measured(既定の設定 defaults)

`node tools/balance.mjs` の結果(2026-12、Node 25、M 系の Mac で 119 秒)。回数は drop・trace が 200 回ずつ(drop の名人は 67 回)、merge が 80 回(つよい・名人は 20 回)。

| 遊び | 強さ | 平均の長さ | p10〜p90 | 早い詰み | 平均の点 | 2 連鎖(コンボ)以上 | 最大 |
|---|---|---|---|---|---|---|---|
| drop | 1 やさしい | 120 秒 | 86〜158 | 0% | 1,360 | 20% | 5 |
| drop | 2 ふつう | 185 秒 | 141〜231 | 0% | 3,470 | 15% | 5 |
| drop | 3 つよい | 254 秒 | 199〜325 | 0.5% | 14,725 | 51% | 7 |
| drop | 4 名人 | 371 秒 | 164〜500 | 0% | 52,065 | 53% | 10 |
| trace | 1 やさしい | 100 秒 | 80〜121 | 0% | 14,542 | 88% | 14 |
| trace | 2 ふつう | 182 秒 | 158〜207 | 0% | 43,145 | 99.9% | 17 |
| trace | 3 つよい | 325 秒 | 297〜352 | 0% | 125,107 | 100% | 22 |
| trace | 4 名人 | 326 秒 | 300〜353 | 0% | 171,584 | 100% | 25 |
| merge | 1 やさしい | 164 秒 | 123〜217 | 0% | 14,114 | 37% | 9 |
| merge | 2 ふつう | 186 秒 | 133〜249 | 0% | 22,707 | 30% | 10 |
| merge | 3 つよい | 177 秒 | 131〜246 | 0% | 29,475 | 41% | 7 |
| merge | 4 名人 | 174 秒 | 120〜263 | 0% | 41,694 | 41% | 9 |

設定を変えたときの難しさ(「ふつう」の AI、`--sweep` の結果から):

| 変えた設定 | 平均の長さ | 平均の点 |
|---|---|---|
| drop `colors` 3 / 4 / 5(`fallMs` 650) | 269 / 185 / 125 秒 | 5,924 / 3,473 / 1,751 |
| drop `fallMs` 900 / 650 / 400(4 色) | 194 / 185 / 156 秒 | 3,546 / 3,473 / 3,119 |
| trace `colors` 4 / 5 / 6 | 269 / 181 / 139 秒 | 99,754 / 42,839 / 24,914 |
| trace `moveMs` 3000 / 6000(5 色) | 162 / 181 秒 | 38,272 / 42,839 |
| merge `spawnTiers` 3 / 4 / 5 | 275 / 185 / 110 秒 | 33,329 / 23,613 / 15,798 |
| merge `dropTimerMs` なし / 1500(4 種類) | 185 / 138 秒 | 23,613 / 20,016 |

`--selftest` は、わざと壊した 6 つ(乱数を `Math.random` に・AI の強さ 1 と 4 を入れ替え・速すぎて石が多すぎ・お茶が冷めない・7 個つながないと消えない・箱が小さすぎ)を全部見つけ、既定の 3 つは合格した(82 秒)。

時間は「AI が人と同じ速さで操作した場合」の見積もりで、画面の対戦相手を同じ決まりで実時間(16ms 刻み)で動かした長さと 15% 以内で合った(実時間/点検:drop 169/195 秒、trace 198/185 秒、merge 166/176 秒。同じ種で 16 回ずつ)。人が遊ぶ長さそのものではない(人では測っていない)。

## 確かめ方 / How to verify

1. ブラウザで開き、コンソールに誤りがないこと。 / Open in a browser; the console shows no errors.
2. 3 つの遊びをそれぞれ、キーボードだけ・タッチだけで最後まで遊ぶ(早く終わらせるには:drop は Space を連打、trace は 1 マスだけ動かして離すのを繰り返す、merge は同じ所に落とし続ける)。 / Play each game to the end with keys only and touch only.
3. 幅 375px(開発者ツールの端末表示)で、盤・ボタンが画面に収まること。 / Check at 375 px width.
4. `session.frameMs`(1 フレームの処理時間の平均、ms)と `session.frameMax` をコンソールで見る。目安は平均 4ms 未満。 / `session.frameMs` should stay under about 4 ms.
5. `node tools/balance.mjs` と `node tools/balance.mjs --selftest` が OK で終わること。 / Both must end with OK.
6. 連鎖を必ず見たいとき:コンソールで `CPK.dropAI.step(session.game, 4, CPK.rng(1))` を何度か呼ぶと名人が代わりに置く。`variant: 'watch', level: 4` にすると AI が遊ぶのを見ていられる。

## よくある失敗 / Pitfalls(この部品を作ってつまずいたこと)

1. **止め(ヒットストップ)でゲームと演出がずれる** → 毎フレーム `var gdt = juice.step(dt)` を 1 回だけ呼び、ゲームにも演出の時計にも同じ `gdt` を渡す。別々に時間を進めると、止めの間に論理だけ先へ行く。 / Feed the same `gdt` to both the game and its animations.
2. **対戦の AI が 2 組目から動かなくなった** → 一気に落とすと、同じ呼び出しの中で次の組まで進むので、「落下中でなくなった」瞬間が見えない。計画は「どの組のための計画か」を覚えて、組が替わったら捨てる(`DropBot`)。
3. **1 日 1 問の合体だけ、メダルの計算に 31 秒かかった** → 最後の 1 個を落としたあと「まだ落とせない」まま先読みが何千歩も空回りしていた。個数を使い切ったら、止まるまで進めて終わらせる(`dropAndSettle` の先頭)。直して 0.1 秒。
4. **Canvas で `clip()` のあと `restore()` しても、道(path)は元に戻らない** → その後の `stroke()` が別の形(光の楕円)をなぞって、ようかんに輪が出た。輪郭を描く前に道を作り直す。
5. **落として合体で、でたらめに落とす AI と先読みする AI の点がほとんど同じだった**(点検の「強い AI ほど点が高い」が FAIL) → 合体しても場所がほとんど空かない大きさ(1 段で 1.27 倍)だったので、腕に関係なく同じ個数で箱が埋まっていた。1 段 1.2 倍にして「合体するほど場所が空く」ようにし、点を 1 段ごとに 2 倍にし、AI の評価に「場所の広さ・同じ物の近さ・小さい物の下敷き」を入れた。強さ 1〜4 の点が 14,000 < 23,000 < 29,000 < 42,000 に分かれた。腕が点に出ない遊びは、点検の強さの順で見つかる。 / If a random player scores like a planner, the rules leave no room for skill.
6. **点検の時間と実際の対戦の長さが 2 倍ずれた(merge)** → 点検は「落ち着くまで待つ」、画面の AI は待たずに落としていた。画面の AI も落ち着くのを見てから考えるようにして、15% 以内にそろえた。時間の見積もりは、実時間の動きと突き合わせる。
7. **`Math.pow` や `Math.random` を決まりの中で使うと、端末や回によって結果が変わる** → 乱数は `CPK.rng(seed)`、大きさは掛け算の繰り返しで作る。1 日 1 問と点検の再現に必要(`--selftest` が `Math.random` の混入を見つける)。
8. **色数を 1 つ増やすだけで別の難しさになる** → drop は 4 色→5 色で平均 185 秒→125 秒、点は半分。色数・種類の数を変えたら必ず `--sweep colors=...` で長さと早い詰みを見る。

## 決まり / Rules

- ブラウザのフロントだけで動く。外から何も読み込まない(字体も端末にあるものを使う)。お金はかからない
- 既存の商品の名前・キャラクター・絵・音・盤の決まりをそっくり真似しない。ここにあるのは一般的な遊びの仕組み(積んでつなげて消す・なぞって入れ替える・落として合体する)に、自分の工夫を足したもの。新しく作るときも、題材と工夫を自分で選ぶ。 / Do not copy the names, characters, art, sound or exact board rules of an existing product; build on the general mechanics and add your own twist.
- MIT ライセンス(`LICENSE`)
