---
name: japan-street-backdrop-sky
description: "Day, sunset and night sky and lighting for three.js. Adds switchable day, evening and night skies with sun and moon light, shadows, fog, bloom and light shafts to a three.js scene. No image files. three.js の場面に、昼・夕方・夜を切り替えられる空・太陽と月の光・影・霧・後処理(ブルームや光の筋)をまとめて入れる。「夕焼けにして」「夜に切り替えたい」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/Nmr26cOA2k  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** sky and lighting for three.js scenes with switchable day, sunset and night: sky gradient with clouds, sun/moon light with shadows, fog, stars, and bloom/tone-mapping post-processing — one value moves between the three times of day.
- **Fastest start:** open `reference/example-sky-only.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-sky-only.html`. (click or press Space to step the time)
- **Main API:** `const sky = JSB.createSky(THREE, renderer, scene, camera, { width, height, pixelRatio, time, shadowBox: { min: [x, y, z], max: [x, y, z] } })` (`time`: 0 = day, 1 = sunset, 2 = night); `sky.setTime(t)`; every frame `sky.update(dt); sky.render()` (instead of `renderer.render`); `sky.state` → pass to other parts (e.g. `street.update(dt, sky.state)`).
- **Text / language:** `sky.js` draws no text; nothing to translate.
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** `THREE` must include the addons `EffectComposer`, `RenderPass`, `ShaderPass`, `UnrealBloomPass`, `OutputPass` (the example's CDN tags and `three-entry.js` provide them); `width` / `height` are fixed after creation — scale the canvas with CSS; call `sky.render()`, not `renderer.render`.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。

# 時間帯の空と光(昼・夕方・夜)

three.js で作った 3D の場面に、時間帯を 1 つの数(0 = 昼、1 = 夕方、2 = 夜。とちゅうの値も可)で切り替えられる空と光を入れます。入るもの:

- 空:1 枚のシェーダーで、空のグラデーション・太陽・雲・星・月
- 光:太陽(夜は月)の方向光と影、空からの光、霧、空を焼いた環境マップ(ガラスや金属の映り込み)
- 後処理:すき間の暗がり(AO)・太陽の側のもやの光・ブルーム・光の筋・色の調整・ビネット・フィルムの粒・ACES・ふちのなめらかさ

`japan-street-backdrop`(街角の情景)と組み合わせるために作りましたが、ほかの three.js の場面にも使えます。

- 部品のコード:このスキルのフォルダの `reference/sky.js`(1 ファイル。そのまま写す)
- 例のページ:`reference/example-sky-only.html`(箱を並べただけの場面に入れた例)

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる)。後処理の道具(EffectComposer・ShaderPass・UnrealBloomPass・OutputPass)が `THREE` に入っている必要がある。
   - `reference/three-entry.js` を作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`
   - `node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT)
   - まとめ終わったら、`node_modules`・`package.json`・`package-lock.json`・`three-entry.js` はゲームを配るときに要らない(要るのは `assets/three.min.js` と `assets/LICENSE-three.txt` だけ)
2. `reference/sky.js` をゲームのフォルダに写し、three.js のあとに `<script src="sky.js"></script>` で読む。
3. 場面を作ったあとに、次のように置く。**`renderer.render(scene, camera)` の代わりに `sky.render()` を呼ぶ。**

```js
const sky = JSB.createSky(THREE, renderer, scene, camera, {
  width: 1280, height: 720, pixelRatio: Math.min(3, devicePixelRatio || 1),
  time: 1,                                              // 0 = 昼、1 = 夕方、2 = 夜
  shadowBox: { min: [-50, -1, -120], max: [50, 14, 30] } // 影を落としたい範囲(場面の主な所を囲む箱)
});
// 毎フレーム:
sky.update(dt);         // 雲・星を進める。dt は前のコマからの実際の経過秒(上限 0.05)
sky.render();           // 後処理つきで描く
// 時間帯を変える:
sky.setTime(2);         // 夜へ。なめらかに変えるなら、毎フレーム少しずつ値を動かす
```

4. 場面の側の決まり:
   - 影を落とす物は `castShadow = true`、受ける面は `receiveShadow = true`
   - 質感は `MeshStandardMaterial`(空の映り込みと回り込みの光が入る)
   - この部品が `scene.fog`・`scene.environment`・`renderer.toneMapping`・影の設定を上書きする。自分で置いた太陽の光・空の光は外す(二重になって白く飛ぶ)
   - 夜に灯す物(窓・街灯)は、`sky.state.lamp`(0〜1)を見て `emissiveIntensity` を変える
5. ゲームがまだないときは、`reference/example-sky-only.html` を `index.html` として写して試す。

## つまみ

- 時間帯ごとの色と光は、`sky.js` の先頭の `JSB.SKY_PRESETS`(昼・夕方・夜の 3 つ)にまとまっている。`createSky` の `presets` に自分の一覧を渡してもよい
  - `sun`(太陽の向き。夜は月)・`sunCol`・`sunInt`(光の色と強さ)
  - `top`・`mid`・`hor`(空の天頂・中・地平線の色)、`glow`・`glowAmt`(太陽のまわりの光)
  - `fog`・`fogDen`(霧の色と濃さ)、`cloudLit`・`cloudDark`・`cover`(雲の色と量)
  - `exposure`(明るさ)・`bloom`(ブルームの強さ)・`rays`(光の筋)・`scatter`(太陽の側のもや)
  - `lamp`(灯りの強さ。街の部品が読む)・`shadowTint`・`hiTint`・`sat`・`vig`(色の調整)
- `createSky` の引数:`ao`(すき間の暗がりの強さ。既定 0.6、0 で切る)、`envMap`(空の映り込み。既定 true)、`shadowSize`(影の細かさ。既定 4096)
- `sky.state`:`{ t, lamp, evening, sunDir, lightDir, sunColor, fogColor, time }`。ほかの部品に渡す
- `sky.resize(pixelRatio)`:描く細かさ(1 画素あたりの倍率)だけを変える。**絵の大きさ(`width`・`height`)は作ったあとに変えられない。** ウィンドウに合わせたいときは、canvas を 1280×720 の入れ物(`<div>`)に入れ、入れ物ごと CSS の `transform: scale()` で縮める・広げる(`japan-street-backdrop` の `reference/example-full.html` の `fit` がその形)。`renderer.setSize` を自分で呼び直さない(後処理の絵とずれる)

## よくある頼まれ方

- 「夕焼けをもっと赤く」→ 夕方の `mid`・`hor`・`glow` を赤寄りに、`sunCol` を赤寄りに
- 「夜をもっと明るく」→ 夜の `hemiInt`・`exposure` を上げる
- 「朝にしたい」→ 夕方の設定を写し、`sun` の x の正負を逆にし、色を少し青・黄に寄せる
- 「軽くしたい」→ `ao: 0`、`shadowSize: 2048`、`pixelRatio: 1`

## 落とし穴と直し方(作ったときに実際に起きたこと)

- **最初の夕方は、もやと光で奥が真っ白だった。** 霧の濃さ(0.0036 → 0.0019)、太陽の側のもや(1.0 → 0.16)、ブルーム(0.5 → 0.22)を下げた
- **夕方に、場面じゅうが影になった。** 太陽が低いと影は高さの 6〜9 倍に伸びる。太陽を少し上げ、太陽の方角に背の高い物を置かない
- **光の筋にざらざらした点が出た。** 引きのばす回数を 26 → 40 に増やし、ずらし方をそろった模様に変えた
- **明るい物のふちがぎざぎざになった。** 光る面は明るさの差が大きく、ふちのなめらかさ(MSAA)が効かない。最後にふちをならす処理を 1 つ足した。光る面を明るくしすぎないことも効く
- **夜が青 1 色でつぶれた。** 夜の色の濃さ(`sat`)を下げ、空からの光(`hemiInt`)を上げて、灯りの橙と対比させた
- **`renderer.shadowMap.type` に PCFSoftShadowMap を入れると、新しい three.js では「なくなった」と警告が出る。** この部品は PCFShadowMap を入れる。ゲームの側で PCFSoftShadowMap を入れている行があれば消す(この部品を作ったあとに上書きしない)

## 決まり

- ブラウザのフロントだけで動く。実行時に外から何も読み込まない
- three.js(MIT)は手元に写し、ライセンスの文も置く。お金はかからない

## できたかの確かめ方

1. ページを開き、コンソールにエラーがないこと
2. 空に雲があり、物に影が落ちていること(真っ白なら自分の光が二重、真っ黒なら `sky.render()` を呼んでいない)
3. `sky.setTime(0)`・`(1)`・`(2)` で、青空・夕焼け・星と月の夜に変わること
4. 確かめたのは Mac のブラウザ(GPU あり)だけ。スマホの実機では確かめていない
