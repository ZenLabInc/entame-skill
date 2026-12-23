---
name: anime-toon-field
description: "Turn any three.js scene into anime style: cel shading and outlines. One control adds two- or three-step cel shading, thin outlines and color grading to an existing three.js scene without rebuilding its materials. No image files. three.js の 3D の場面を、つまみ 1 つで「アニメ調」(セルの陰影 2〜3 段・輪郭線・リムライト・流れる雲の影・色の調整)にする。「この 3D をアニメ調にして」「セルルックにしたい」「トゥーンシェーダーと輪郭線を入れて」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/EDqU4ly1LK  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** turns any three.js scene into anime style with one controller: cel shading, ink outlines and color grading as a post-process, with a strength slider from realistic to full toon.
- **Fastest start:** open `reference/example-toon-only.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). Add `?lang=en` for English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-toon-only.html`. `example-full.html` adds the sky and grass field (copies of `animesky.js` and `field.js` from the sibling skills are included, so it runs on its own).
- **Main API:** `const toon = ATF.createToon(THREE, renderer, scene, camera, { width, height, pixelRatio, sun })` (`sun` = your DirectionalLight); `toon.apply(scene)` once (and again for objects added later); `toon.setStrength(0..1)`; every frame `toon.update(dt); toon.render()` instead of `renderer.render(scene, camera)`.
- **Text / language:** `toon.js` draws no text. The example pages' slider labels follow `?lang=en` / `?lang=ja`.
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** enable shadows and use `renderer.shadowMap.type = THREE.PCFShadowMap`; pass the same `width` / `height` / `pixelRatio` as the renderer; call `toon.render()`, not `renderer.render`; three.js core only — no addons needed.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。 `example-full.html` が読む `animesky.js`・`field.js` は、同じ中身の写しをこのスキルの `reference/` に入れた(このスキルだけで例が動く)。

# アニメ調にする土台(セルの陰影・輪郭線・色の調整)

three.js で作った 3D の場面に足すと、絵がアニメ調になります。場面の質感(material)を作り直す必要はありません。入るもの:

- **セルの陰影**:場面にある普通の質感(`MeshLambertMaterial`・`MeshPhongMaterial`・`MeshStandardMaterial`・`MeshToonMaterial`)の光の計算に、段をつける処理を差し込む。影は物の色に青紫をかけた色になり、影マップの影もくっきりした形になる
- **輪郭線**:後処理で、奥行きと面の向きの差から細い色つきの線を引く(黒ではなく、下の色を暗くした線)。遠くほど薄くなる
- **リムライト**:太陽が物の向こうにあるとき(逆光)、物のふちが光る
- **流れる雲の影**:地面や物の上を、うすい影がゆっくり流れる
- **色の調整**:にじむ光・彩度・影と明るい所の色・ビネット。画面に出すときの色の変換(sRGB)もこの部品がする
- **アニメ調の強さのつまみ**:0 = 普通の 3D、1 = アニメ調。とちゅうの値も可

RPG のフィールド、探索ゲーム、ノベルゲームの 3D 背景など、「3D だけれど絵に見せたい」ゲームに使えます。three.js の本体だけで動きます(後処理の追加の道具は要りません)。

- 部品のコード:このスキルのフォルダの `reference/toon.js`(1 ファイル。そのまま写す)
- 例のページ:`reference/example-toon-only.html`(箱・球・輪を置いただけの場面に足した例)、`reference/example-full.html`(空と草原の部品も合わせた例。`anime-toon-field-sky` と `anime-toon-field-grass` のスキルが要る)

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる)。
   - ゲームがすでに three.js を使っているなら、それをそのまま使う(本体だけでよい)。ES モジュールで `import * as THREE from 'three'` しているゲームでも使える(下の 2 のとおり `toon.js` を先に読み、`THREE` を引数で渡す)
   - まだなく、`file://` で開けるページにしたいとき:`reference/three-entry.js` を作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`。`node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT)。まとめ終わったら、`node_modules`・`package.json`・`package-lock.json`・`three-entry.js` は配るときに要らない
2. `reference/toon.js` をゲームのフォルダに写し、three.js のあとに `<script src="toon.js"></script>` で読む(`window.ATF` に入る)。
3. 場面・カメラ・太陽の光(`DirectionalLight`)を作ったあとに、次のように置く。**`renderer.render(scene, camera)` の代わりに `toon.render()` を呼ぶ。**

```js
const toon = ATF.createToon(THREE, renderer, scene, camera, {
  width: 1280, height: 720,                         // 絵の大きさ(論理ピクセル)
  pixelRatio: Math.min(3, devicePixelRatio || 1),
  sun: sunLight                                     // 太陽の DirectionalLight(省くと、場面の最初の 1 つを使う)
});
toon.apply(scene);          // 場面の質感をセルの陰影に対応させる。あとから物を足したら、もう一度呼ぶ
toon.setStrength(1);        // 0 = 普通の 3D 〜 1 = アニメ調
// 毎フレーム:
toon.update(dt);            // dt は前のコマからの実際の経過秒(上限 0.05)。雲の影を流し、太陽の向きを読む
toon.render();              // 後処理つきで描く
```

4. 場面の側の決まり:
   - 影を使うなら、`renderer.shadowMap.enabled = true`、`renderer.shadowMap.type = THREE.PCFShadowMap`、落とす物は `castShadow = true`、受ける面は `receiveShadow = true`
   - `WebGLRenderer` は `antialias: false` でよい(この部品が大きめに描いて縮める)
   - `renderer.toneMapping` は効かない(この部品が最後の色を決める)。そのままでよい
   - 線を引きたくない物(草・葉の板・粒・旗など、細かい物や透ける物)は、`mesh.userData.atfNoOutline = true`(質感の `material.userData.atfNoOutline = true` でもよい)。透明な質感・`alphaTest` のある質感・`ShaderMaterial`・点・線は、はじめから線を引かない
   - ふちの光を付けたくない質感(地面など)は、`toon.apply` の前に `material.userData.atfExtra = { rim: 0, key: 'ground' }`(`key` は質感の種類ごとに違う名前にする)。あとからなら `toon.setRim(material, 0)`
   - `MeshBasicMaterial` と自作の `ShaderMaterial` には陰影の段は付かない(線と色の調整はかかる)
5. ゲームがまだないときは、`reference/example-toon-only.html` を `index.html` として写して試す(`assets/three.min.js` と `toon.js` をとなりに置く)。

## つまみ

`ATF.createToon` の `params` に渡すか、作ったあとに `toon.params.〜` を書き換える(次のフレームから変わる)。

| 名前 | 既定 | 何が変わるか |
|---|---|---|
| `bands` | `[0.14, 0.62]` | 影と地の色の境目・地の色と明るい段の境目(光の当たり具合 0〜1) |
| `soft` | `0.012` | 段の境目のやわらかさ(0 に近いほどくっきり) |
| `shade`・`shadeAmt` | `'#b9bce6'`・`0.9` | 影の色(物の色にかける)と明るさ。暗すぎるときは `shadeAmt` を上げる |
| `rim`・`rimAmt` | `'#fff3d0'`・`0.55` | 逆光のふちの光の色と強さ |
| `line`・`lineAmt` | `1.5`・`0.92` | 輪郭線の太さ(論理ピクセル)と濃さ。0 で線なし |
| `lineTint` | `'#4a3a5e'` | 線の色(下の色にかける) |
| `lineFade` | `[90, 420]` | 線が薄れはじめる距離・消える距離 |
| `depthTh`・`normTh` | `0.035`・`0.32` | 線を引く「奥行きの差」「面の向きの差」のしきい値。線が出すぎるなら上げる |
| `cloud`・`cloudScale`・`cloudSpeed` | `1`・`0.011`・`0.02` | 流れる雲の影の濃さ・大きさ・速さ。**小さな場面(部屋・庭)では `cloud: 0` にする** |
| `bloom`・`bloomThr` | `0.12`・`0.82` | にじむ光の強さ・明るさのしきい値 |
| `exposure`・`sat`・`contrast`・`vig` | `1`・`1.1`・`1.04`・`0.16` | 明るさ・彩度・コントラスト・画面のはしの暗さ |
| `shadowTint`・`hiTint` | `'#eef0ff'`・`'#fffdf4'` | 暗い所・明るい所にかける色 |

`createToon` の引数:`samples`(ふちをなめらかにする細かさ。既定 4)、`superSample`(線のぎざぎざを減らすために大きく描く倍率。既定は「画面の細かさが 1 倍なら 2、2 倍以上なら 1」。重いときは `1`)。

`toon.resize(pixelRatio)`:描く細かさだけを変える。**絵の大きさ(`width`・`height`)は作ったあとに変えられない。** ウィンドウに合わせたいときは、canvas を 1280×720 の入れ物(`<div>`)に入れ、入れ物ごと CSS の `transform: scale()` で縮める・広げる(例のページの `fit` がその形)。

`anime-toon-field-sky`(空と光)を一緒に使うと、影の色・ふちの光の色・夕方の色の調整は、空の部品の時間帯から自動で入る(`toon.params.shade` などより優先される)。

## よくある頼まれ方

- 「もっとくっきりしたセルに」→ `soft` を `0.004` に、`bands` の 2 つ目を `0.5` に
- 「2 段だけにしたい」→ `bands: [0.14, 2]`(明るい段をなくす)
- 「線を太く・黒く」→ `line: 2.2`、`lineTint: '#1a1420'`
- 「線はいらない、色だけ」→ `lineAmt: 0`
- 「影が暗い・紫すぎる」→ `shade` を物の色に近い明るい色(`'#d0d2ee'` など)に、`shadeAmt` を `1` に
- 「普通の 3D とアニメ調を切り替える演出」→ `toon.setStrength(v)` を 0 → 1 に 1 秒ほどで動かす

## 落とし穴と直し方(作ったときに実際に起きたこと)

- **影の色を青紫(`#8a8fd6`)にしたら、木の看板や幹が黒紫につぶれた。** 色は内部で「線形」の値に直ってから物の色にかかるので、見た目より ずっと暗くなる(`#a2a8ea` は赤と緑が 0.36〜0.39 倍)。影の色を明るい `#b9bce6`、明るさを 0.9 にした
- **遠くの細い物(看板・柵)が、線で真っ黒につぶれた。** 線の太さは画面の上で一定なので、小さく写る物は線だけになる。距離で線を薄くした(10 m から薄れはじめ、48 m で 3 割)。それでも細い物は `atfNoOutline` で線を外す
- **線を引かない物(看板の板)の上に、うしろの柱の線が出た。** 手前に線を引かない物があるかの判定がゆるかった(手前に 1.5% 以上近いとき)。0.3% にした
- **輪郭線がぎざぎざだった。** 後処理の線はふちのなめらかさ(MSAA)が効かない。大きく描いて 4 点でならして縮めるようにした(`superSample`)
- **太陽を物の向こう(逆光)に置いたら、主役の塔が全部影の色になり、灰色のプラスチックに見えた。** 太陽を左の手前に回し、こちらを向いた面に光が当たるようにした。逆光は夕方だけにし、ふちの光を「太陽が向こうにあるほど強く」した
- **明るい雲と塔のまわりに、白いにじみの縁取りが出た。** にじむ光を 0.32 → 0.12 に下げた
- **雲の影は頂点ごとに計算している。** 大きな 1 枚の板(分割のない地面)では、影の形がぼやけた大きなかたまりになる。地面は細かく分割するか、`cloud: 0` にする

- **(試しで分かった)柱の天面に放射状の縞が出た。** 円柱と箱の上面がちょうど同じ高さで、面が重なってちらついていた。面をずらす。影の縞(しま模様)が出るときは、太陽の光に `sun.shadow.bias = -0.0004`・`sun.shadow.normalBias = 0.04` を足す
- **(試しで分かった)夕方の場面で、地面がオリーブ色にくすんだ。** 緑の地面の色 × 橙の太陽の光で、色が濁る。地面の色を少し青寄りの緑に、太陽の色を淡い橙にする

## 重さ(手元で測った数字)

- 草原のフィールド(`anime-toon-field-grass`)と空(`anime-toon-field-sky`)を合わせた場面で、1 コマ約 28〜33 ミリ秒(毎秒 30 コマ前後)。草と木を減らした軽い設定(`superSample: 1`)で約 12 ミリ秒。どちらも、画面を出さない Chrome を Mac の GPU で動かして測った数字で、ふつうのブラウザ・Windows・スマホでは確かめていない
- この部品は場面を 2 回描く(色の絵と、線のための絵)。重いときは `superSample: 1`、`samples: 0`、`pixelRatio: 1` の順に下げる

## 決まり

- ブラウザのフロントだけで動く。実行時に外から何も読み込まない
- three.js(MIT)は手元に写し、ライセンスの文も置く。お金はかからない
- 画像ファイルは使わない

## できたかの確かめ方

1. ページを開き、コンソールにエラーがないこと
2. 物に 2〜3 段の陰影と細い線が出ていること(真っ黒なら `toon.render()` を呼んでいないか、太陽の光がない。段が付かないなら `toon.apply(scene)` を呼んでいないか、質感が `MeshBasicMaterial`)
3. `toon.setStrength(0)` で普通の 3D、`toon.setStrength(1)` でアニメ調に変わること
4. 確かめたのは Mac の Chrome(GPU あり)だけ。スマホの実機では確かめていない
