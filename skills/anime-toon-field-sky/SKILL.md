---
name: anime-toon-field-sky
description: "Anime sky with towering summer clouds, from afternoon to sunset. Adds a crisp anime-style sky, cumulonimbus clouds, sunlight, shadows and fog to a three.js scene. One control moves from afternoon to sunset. No image files. three.js の場面に、アニメの青空と入道雲(ふちのはっきりした 4 段塗り)・太陽の光と影・空気遠近の霧を入れ、午後から夕方へ時間帯を切り替える。「アニメみたいな夏の空にして」「入道雲を出して」「夕焼けに切り替えたい」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/8Lg8Oi8b3D  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** an anime-style sky for three.js: deep blue gradient, towering summer cumulus clouds, sun light with shadows and fog, blending from afternoon to sunset with one value.
- **Fastest start:** open `reference/example-sky-only.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). Add `?lang=en` for English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-sky-only.html`.
- **Main API:** `const sky = ATF.createSky(THREE, scene, { time: 0, shadowBox: { center: [x, y, z], size, depth } })` (`time`: 0 = summer afternoon, 1 = sunset); `sky.setTime(t)`; every frame `sky.update(dt)`; `sky.sun` (the DirectionalLight — pass it to `ATF.createToon` if you use the toon skill); `sky.state` for other parts.
- **Text / language:** `animesky.js` draws no text. The example page's slider label follows `?lang=en` / `?lang=ja`.
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** it adds its own sun, hemisphere light and fog — remove yours or the scene gets double-lit; set `shadowBox` around the area that needs shadows; camera `far` must reach the sky dome (the example uses 4000); `renderer.shadowMap.type = THREE.PCFShadowMap`.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。

# アニメの空と入道雲(午後 → 夕方)

three.js で作った 3D の場面に、アニメの背景のような空を入れます。画像ファイルは使いません(空は 1 枚のシェーダー)。入るもの:

- 空:上が濃い青・地平線が白に近い水色のグラデーション、太陽(光の輪と光の筋)
- 雲:地平線から立ち上がる入道雲、空に浮かぶ底の平らな雲、地平線の低い雲の帯。ふちがはっきりした 4 段塗り(白・うすい影・影・濃い影)で、太陽の側のふちが明るい。風でゆっくり流れる
- 光:太陽の方向光(影つき)、空からの光、遠くほど空の色にかすむ霧
- 時間帯:1 つの数で切り替える(0 = 夏の午後、1 = 夕方。とちゅうの値も可)

`anime-toon-field`(アニメ調にする土台)と組み合わせるために作りましたが、この部品だけでも動きます(そのときは、普通の `renderer.render` で描く)。

- 部品のコード:このスキルのフォルダの `reference/animesky.js`(1 ファイル。そのまま写す)
- 例のページ:`reference/example-sky-only.html`(箱を並べただけの場面に入れた例)

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる)。本体だけでよい。
   - ゲームがすでに three.js を使っているなら、それをそのまま使う
   - まだなく、`file://` で開けるページにしたいとき:`reference/three-entry.js` を作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`。`node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT)。まとめ終わったら、`node_modules`・`package.json`・`package-lock.json`・`three-entry.js` は配るときに要らない
2. `reference/animesky.js` をゲームのフォルダに写し、three.js のあとに `<script src="animesky.js"></script>` で読む(`window.ATF` に入る)。
3. 場面を作ったあとに、次のように置く。

```js
const sky = ATF.createSky(THREE, scene, {
  time: 0,                                                   // 0 = 夏の午後、1 = 夕方
  shadowBox: { center: [0, 0, -15], size: 90, depth: 300 }   // 影を落としたい範囲(中心・1 辺の長さ・奥行き)
});
// 毎フレーム:
sky.update(dt);          // 雲を流す。dt は前のコマからの実際の経過秒(上限 0.05)
// 時間帯を変える:
sky.setTime(1);          // 夕方へ。なめらかに変えるなら、毎フレーム少しずつ値を動かす
```

4. 場面の側の決まり:
   - カメラの `near` は 1 より小さく(空は半径 1 の球を、いちばん奥に描く)。`far` は場面に合わせてよい
   - この部品が、太陽の光(`sky.sun`)・空からの光(`sky.hemi`)・霧(`scene.fog`)を置く。自分で置いた太陽の光・空の光・背景の色(`scene.background`)は外す(二重になって白く飛ぶ)
   - 影を使うなら、`renderer.shadowMap.enabled = true`、`renderer.shadowMap.type = THREE.PCFShadowMap`、落とす物は `castShadow = true`、受ける面は `receiveShadow = true`
   - 空は場面の最後に描かれる(物に隠れた所の雲は計算しない)。透明な物があるときは、その物の `renderOrder` を 1001 以上にする
5. **`anime-toon-field`(土台)と一緒に使うとき**:`ATF.createToon(THREE, renderer, scene, camera, { …, sun: sky.sun })` と太陽を渡す。影の色・ふちの光の色・夕方の色の調整・アニメ調の強さは、部品どうしで自動でそろう(`ATF.getShared(THREE)` を通す)。毎フレーム `sky.update(dt)` → `toon.update(dt)` → `toon.render()` の順に呼ぶ
6. 土台なしで使うとき:雲のふちのくっきりさは `ATF.getShared(THREE).uToon.value`(0 = やわらかい雲、1 = くっきり。既定 1)で変わる
7. ゲームがまだないときは、`reference/example-sky-only.html` を `index.html` として写して試す。

## つまみ

- 時間帯ごとの色と光は、`animesky.js` の先頭の `ATF.SKY_PRESETS`(午後・夕方の 2 つ)にまとまっている。`createSky` の `presets` に自分の一覧を渡してもよい(3 つ以上にすると、`setTime` の値は 0〜(数 − 1))
  - `sun`(太陽の向き)・`sunCol`・`sunInt`(光の色と強さ)
  - `top`・`mid`・`hor`(空の天頂・中・地平線の色)、`haze`(地平線のかすみの色)、`glow`(太陽のまわりの光)
  - `cloudLit`・`cloudMid`・`cloudShade`(雲の明るい所・中間・影の色)
  - `hemiSky`・`hemiGnd`・`hemiInt`(空からの光)、`fog`・`fogDen`(霧の色と濃さ)
  - `shade`・`shadeAmt`・`rim`・`rimAmt`・`shadowTint`・`hiTint`・`sat`・`exposure`(土台の部品に渡す、影の色・ふちの光・色の調整)
- 雲の置き場所は `ATF.SKY_CLOUDS`(8 個まで)。1 個が `[方位(度), 幅(ラジアン), 高さ, 底の高さ]`
  - 方位は「0 = −z の向き(カメラの既定の正面)、右まわりが正」
  - 高さ・底の高さは、仰角の tan(0.5 ≒ 27 度)
  - 底の高さが 0.08 より上の雲は、空に浮かぶ底の平らな雲になる。それ以下は、地平線から立ち上がる入道雲
  - 作ったあとに動かすなら `sky.setCloud(番号, 方位, 幅, 高さ, 底の高さ)`。消すなら高さを 0 に
- `createSky` の引数:`puff`(こぶの強さ。既定 0.72)、`band`(地平線の雲の帯の高さ。既定 0.045、0 でなし)、`shadows`(影。既定 true)、`shadowSize`(影の細かさ。既定 4096)、`fog`(霧を置くか。既定 true)、`cloudTime`(雲の形の始まり。数を変えると別の形)
- `sky.state`:`{ time, sunDir, sunColor, fogColor, evening }`。ほかの部品に渡す(夕方に窓を灯す、など)

## よくある頼まれ方

- 「入道雲をもっと大きく・正面に」→ `ATF.SKY_CLOUDS` の 1 個目を `[0, 0.5, 0.6, 0.015]` に
- 「雲を少なく、空を広く」→ 使わない雲の高さを 0 に、`band: 0`
- 「夕焼けをもっと赤く」→ 夕方の `mid`・`hor` を赤寄りに、`cloudMid` を桃色に
- 「朝にしたい」→ 夕方の設定を写し、`sun` の x の正負を逆にし、色を少し青・黄に寄せる
- 「夜がほしい」→ この部品に夜の設定(星・月)はない。`presets` に 3 つ目を足せば色は暗くできるが、星と月は出ない
- 「雲を速く流したい」→ 風の強さ `ATF.getShared(THREE).uAtfWind.value`(0〜1)を上げる(雲の速さは風に比例する)

## 落とし穴と直し方(作ったときに実際に起きたこと)

- **最初の雲は、白い塊の中に青紫の「穴」のような染みが出た。** 雲の濃さの「太陽の側への変化」から明暗を決める方法で、影がこぶの形ではなく、ばらばらの島になった。雲を奥から手前へ 3〜4 枚の層に分け、層ごとに色を決める方法に作り直した(奥 = 白、まん中 = 中間の色で太陽の側のふちが白、手前 = 影の色)
- **すじ雲のふちをくっきりさせたら、空じゅうが白い帯でおおわれた。** しきい値が低く、空の 3 割以上が雲になった。細く少なくしても、採点で毎回「のっぺりした楕円」「穴の空いた粘土」と言われ、最後はアニメ調のときはすじ雲を出さないことにした(強さ 0 の普通の 3D のときだけ出る)。代わりに、空に浮かぶ底の平らな雲を足した
- **重かった(1 コマ 159 ミリ秒のうち、空だけで約 130 ミリ秒)。** 原因は 3 つ:こぶのノイズを立体(27 個のとなりを調べる)で計算していた/空を最初に描いていて、地面や木に隠れる所も全部計算していた/8 個の雲を、どの向きの画素でも全部調べていた。こぶを「方位 × 高さ」の平面(9 個)で計算し、空を最後に描き、方位の外の雲をすぐ飛ばすようにして、同じ条件で 1 コマ 43 ミリ秒になった(最後の版は、ほかの処理が動いていない状態で 28〜33 ミリ秒)
- **こぶを平面で計算すると、方位 ±180 度(既定の正面の真うしろ)に継ぎ目ができる。** ノイズの升目の番号を「1 周ぶんの数」で折り返して、継ぎ目をなくした。真うしろに雲を置いて、線が出ないことを目で確かめた
- **夕方、太陽が雲に隠れて見えなかった。** 太陽の方位(夕方の既定は右 28 度)に入道雲が重なっていた。雲を左右にずらした
- **霧を濃くしたら、遠くの山が真っ白にかすんで雲と区別がつかなくなった。** 霧は遠くほど強くかかる。遠景の山は霧をかけず、山の色に霧の色を決まった割合だけ混ぜる作りにした(`anime-toon-field-grass` の山がその作り)
- **見上げる構図で、広角(64 度)だと太陽が楕円にゆがんだ。** 画角を 50 度前後にした

- **(試しで分かった)夕方に、建物の長い影が影の範囲の外に出て、地面にまっすぐな境目ができた。** 例のページの影の範囲(`size: 90`)は小さな場面向け。夕方まで動かす場面は、`shadowBox` を場面全体が入る広さ(例 `size: 200, depth: 400`)にする
- **(試しで分かった)夕方、太陽の方位に置いた岩山が太陽を隠した。** 雲と同じく、背の高い物も太陽の方位(夕方の既定は右 28 度)を避けて置く
- **(試しで分かった)例のページの経過時間 `dt` が、まれに負の値になった。** `dt` を空だけに渡すなら害はないが、カメラの移動などにも使うと動きが壊れる。`Math.max(0, …)` で 0 未満を切る(例のページは直してある)

## 決まり

- ブラウザのフロントだけで動く。実行時に外から何も読み込まない
- three.js(MIT)は手元に写し、ライセンスの文も置く。お金はかからない
- 画像ファイルは使わない

## できたかの確かめ方

1. ページを開き、コンソールにエラーがないこと
2. 空に、ふちのはっきりした雲があり、物に影が落ちていること(空が真っ黒ならカメラの `near` が 1 以上、真っ白なら自分の光が二重)
3. `sky.setTime(0)` で青空、`sky.setTime(1)` で夕焼けに変わること
4. 確かめたのは Mac の Chrome(GPU あり)だけ。スマホの実機では確かめていない
