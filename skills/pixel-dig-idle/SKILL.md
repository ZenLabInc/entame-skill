---
name: pixel-dig-idle
description: "Pixel-digging idle game that breaks one picture into a million pixels. Your picture becomes a wall of one million pixels that glowing balls dig through. Upgrade the balls, find hidden star shards, and reveal a second picture behind the first. 画像 1 枚を 100 万ピクセルの壁にして、跳ねる玉で掘り崩す放置ゲームの部品。崩した数が通貨になり、玉・掘る力・速さ・大玉を強化でき、どこかに当たりの「星のかけら」が 1 つ隠れている。ブラウザだけで動く。自分の絵で放置ゲーム・クリッカー・ブロック崩し風の遊びを作るときに使う。"
metadata:
  source: https://entame-skill.jp/s/Kz71VwPPvJ  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** an idle game where your picture becomes a wall of one million pixels and bouncing glowing balls dig through it: buy upgrades (more balls, dig power, speed, big balls), find a hidden star shard, and reveal a second picture behind the wall. Plain canvas, no dependencies.
- **Fastest start:** open `reference/starter.html` in a browser — double-click works, no Node, no server, no dependencies. Add `?lang=en` for English. Choose or drag in any picture; without one it starts on a generated color pattern.
- **Main API:** `const game = new PixelDig({ image, backImage, width, height, seed, lang: 'en' })`; every frame `game.update(2); game.draw(ctx, x, y, w)`; `game.buy(kind)`, `game.price(kind)` with kinds `ball | power | speed | big` (`PixelDig.KINDS`, names via `PixelDig.kindName(kind, 'en')`); `game.coins`, `game.progress()`, `game.onEvent = e => {}` (`e.type === 'gold'`).
- **Text / language:** Japanese by default (unchanged). `lang: 'en'` switches the in-game text; override with `labels: { gold: '…' }`. The starter page follows `?lang=en` / `?lang=ja`.
- **Common mistakes:** on `file://` an `<img src="wall.png">` cannot be read back (SecurityError) — load pictures via the file picker / drag-and-drop or as a data URL in `reference/assets/wall.js` (`window.WALL_SRC = "data:image/jpeg;base64,…"`); do not rebuild the shop buttons every frame (clicks get lost); about one million pixels is the tested size.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、ダブルクリックで開けばそのまま動く(Node もサーバーも要らない)。URL に `?lang=en` で画面の文字が英語になる(既定はブラウザの言葉。部品そのものの既定は今までどおり日本語)。 `starter.html` が読む `assets/wall.js`(中身は `window.WALL_SRC = null;`)を `reference/assets/` に入れたので、写せばそのまま開ける。

# ピクセル掘りの放置ゲーム(pixel-dig-idle)

手持ちの絵 1 枚が、そのまま遊びの盤になります。絵を 1000×1000 のピクセルの壁にし、光る玉が跳ね回って穴を開け、崩した数で玉を強化していく放置ゲームです。

- 掘った穴の奥から 2 枚目の絵が出てくる(たとえば昼の絵を掘ると、同じ場所の夜の絵が現れる)。2 枚目がなければ夜空(星と星雲)。穴の縁はぎざぎざに崩れて温かく光り、かけらが絵の色のまま飛び散る
- 強化は 4 種類:玉を増やす・掘る力・速さ・大玉(しばらく突き抜けて掘る)。値段は買うたびに上がる
- 当たりの「星のかけら」が 1 ピクセルだけ隠れている。近く(80 ピクセル先)まで掘れると瞬きはじめ、掘り当てるとボーナスと光の輪が出る
- 外から何も読み込まない。ブラウザ(Chrome など)だけで動く。お金はかからない

## 入れ方

### ゲームがまだないとき(いちばん早い)

1. 作業フォルダに、このスキルのフォルダの `reference/pixel-dig.js` を `pixel-dig.js` として写す
2. `reference/starter.html` を `index.html` として写す(強化のボタン・数字・絵の読み込みが入った 1 枚のページ)
3. `assets` フォルダを作り、その中に `assets/wall.js` を必ず作る。使う絵があれば、下の「絵の入れ方」で中身を書く。絵がなければ中身は `window.WALL_SRC = null;` の 1 行にする(色の模様の壁で始まる。ファイルがないとコンソールに読み込みのエラーが出る)
4. `index.html` をブラウザで開く。ページの「絵を選ぶ」か、絵のファイルをページにドラッグすると、その絵で始め直せる

### 自分のゲームに入れるとき

1. `reference/pixel-dig.js` を自分のゲームのフォルダに写し、`<script src="pixel-dig.js"></script>` で読む
2. 次の数行で動く:

```js
const game = new PixelDig({ image: imgElement, backImage: backElement, size: 1000, seed: 7 });   // image がなければ模様の壁、backImage がなければ夜空
game.onEvent = e => { /* e.type: 'buy' | 'hit' | 'glimpse' | 'gold' */ };
function loop() {
  game.update(2);                        // 1 フレームに進める歩数(多いほど早く進む)
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  game.draw(ctx, 0, 0, canvas.width);    // 左上 (x, y) と壁の幅。高さは縦横比で決まる
  requestAnimationFrame(loop);
}
loop();
// 強化:game.buy('ball' | 'power' | 'speed' | 'big') は買えたら true。値段は game.price(種類)
// 数字:game.coins(持っている数)・game.total - game.left(掘った数)・game.progress()(0〜1)・game.gold.found
```

### 絵の入れ方(大事)

ページを `file://` で開くとき、`<img src="wall.png">` で読んだ絵は、ブラウザが「別の出どころ」とみなして色を読ませないため、`getImageData` で止まる(SecurityError)。次のどれかで渡す:

- **data URL にして JS に書く**:`assets/wall.js` に `window.WALL_SRC = "data:image/jpeg;base64,...";` を 1 行で書く。コマンドの例(wall.jpg を assets/wall.js にする):
  - Mac・Linux:`printf 'window.WALL_SRC = "data:image/jpeg;base64,%s";\n' "$(base64 < wall.jpg | tr -d '\n')" > assets/wall.js`
  - Windows の PowerShell:`"window.WALL_SRC = `"data:image/jpeg;base64," + [Convert]::ToBase64String([IO.File]::ReadAllBytes("wall.jpg")) + "`";" | Set-Content assets/wall.js`
  - PNG なら `image/jpeg` を `image/png` にする。大きい絵は先に 1000×1000 前後・JPEG に縮めると軽い(1 MB 未満が目安)
- **ページで選ばせる**:`<input type="file">` かドラッグで受け取り、`FileReader.readAsDataURL` で読む(starter.html に入っている)
- **ローカルのサーバーで開く**:`npx serve` や `python -m http.server` で開けば、同じ出どころになって普通に読める

## つまみ(よくある頼まれ方への合わせ方)

- **盤の大きさと形**:`size`(正方形)か `width`・`height`。starter.html は絵の縦横比のまま、だいたい 100 万ピクセルの盤を作る(横長の絵も引き伸ばさない。盤の枠も CSS の `--ar` で同じ比になる)。100 万ピクセルで、手元の Mac の Chrome では軽く動いた。大きくするほど重くなる
- **進む速さ**:`update(n)` の n。放置ゲームらしくゆっくりにしたいときは 1、見せる用に速くするなら 3〜4
- **値段と伸び**:`PixelDig.KINDS` の `base`(最初の値段)・`grow`(買うたびに掛ける数)・`max`(上限)。最初の 10 秒に何回買えて、その後どれくらい間が空くかで手ざわりが決まる
- **1 ピクセルの値打ち**:`mult`(既定 1)
- **当たりの場所**:`gold: { x, y }` で決められる。盤のマス目(左上が 0, 0。右へ x、下へ y)で書く。たとえば右上なら `{ x: W * 0.8, y: H * 0.2 }`。決めないと乱数。玉は下から出るので、上のほうに置くと最後まで残りやすい
- **玉の色**:`ballHue`(色相 0〜360。0 で赤、40 で金、200 で水色。少しずつばらつく)。関数 `big => 色相` も渡せる
- **強化のボタンの大きさ**:starter.html の CSS の `button` の `padding` と `font-size`
- **進み具合の保存**:入っていない(閉じると最初から)。残したいときは、`coins`・`lv`・`alive`(Uint8Array)を `localStorage` に入れ、開いたときに戻す処理を足す(`alive` は大きいので、掘った所を短い文字に詰めるなど工夫が要る)
- **同じ崩れ方をもう一度**:同じ `seed` なら同じ崩れ方になる(録画やテストに便利)
- **掘った奥の絵**:`backImage` に 2 枚目の絵を渡す(同じ構図の夜・冬・中身が見える版などにすると、掘るほど絵が変わっていく)。starter.html では `assets/wall.js` に `window.WALL_BACK_SRC` を書く。あとから変えるときは `game.back`(キャンバス)に描き直す

## この部品を作ってつまずいたこと(落とし穴と直し方)

1. **玉の中心 1 点だけで当たりを見ると、掘った跡に粉のような取り残しが散らばり、崩れ方が横一直線で単調になった** → 玉の周り 16 か所で壁に触れたかを見て、触れた向きの逆へ跳ね返すと、穴が自然な形になった
2. **掘る円が、当たりを見る輪より小さいと、玉が壁の前で震えて止まった**(90 秒で 403 ピクセルしか掘れなかった)→ 掘る半径は必ず「玉の半径 + 1.6」以上にする
3. **値段が安すぎると、3 秒で全部の強化が最大になって放置の楽しみがなくなった** → 値段を上げて自動で最後まで遊ばせ、10 秒ごとに何回買えたかを数えて合わせた
4. **掘った跡を暗くぼかした絵にすると、不具合か読み込み途中に見えた** → 夜空(星と星雲)の層に替え、さらに 2 枚目の絵(同じ島の夜)を奥に置けるようにした。縁は 1 ピクセル単位でぎざぎざにし、光と影を付けた(丸を押し重ねただけだと消しゴムで消したように見えた)
5. **崩した数を毎回出すと、数字が重なって読めなかった** → 近くの数字はまとめて 1 つにし、壁の内側に収めた

## できたかの確かめ方

1. ブラウザで開き、開発者ツールのコンソールにエラーがないこと(とくに `SecurityError` が出ていないこと)
2. 玉が跳ねて絵に穴が開き、数字が増えていくこと
3. 持っているピクセルが値段を超えたら強化を買え、玉が増える・速くなること
4. 進めていくと、どこかで星のかけらが瞬き、掘り当てるとボーナスが出ること(ふつうの速さだと数分かかる。確かめるときだけ `game.update(2)` を `game.update(20)` にし、`game.coins = 1e9` で強化を買えるようにすると早い。確かめたら戻す)

## 決まり

- ブラウザのフロントだけで動く。外から何も読み込まない(字体も端末にあるものを使う)
- 絵は自分で描いた・生成した・使ってよいと分かっているものを使う
