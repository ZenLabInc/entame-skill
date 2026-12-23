---
name: ihen-loop-arcade
description: "Walkable 3D Japanese shopping arcade at night, no image files. A rainy night arcade in code only: lanterns, fluorescent lights, shutters, vending machines and wet-floor reflections. For spot-the-anomaly games and visual novels. (バグ多め)雨上がりの夜の商店街のアーケードを、3D で歩ける通路としてコードだけで入れる。「夜の商店街で異変探しゲームを作って」「濡れた床に提灯が映るアーケードがほしい」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/I17BCGvVCX  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** a walkable 3D Japanese shopping arcade at night (rain-wet floor reflections, lanterns, shop fronts, signs), generated entirely in code — no image files. Made as the stage for a spot-the-anomaly game, also usable as a walkable backdrop.
- **Fastest start:** open `reference/example-arcade.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). Add `?lang=en` for English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-arcade.html`. Press I for the anomaly inspection. The example already includes copies of `ihen-loop.js`, `ihen-catalog.js` and `arcade-anomalies.js` (from the `ihen-loop` / `ihen-loop-catalog` skills), so it runs on its own.
- **Main API:** `const arcade = IHENARCADE.createArcade(THREE, renderer, { width, height, pixelRatio, seed, arcadeName })` → `arcade.layout` (pass to `IHEN.createLoop`), `arcade.parts`, `arcade.uniforms`, `arcade.obstacles`; every frame `arcade.update(dt); arcade.render(camera)`; `arcade.views()` / `arcade.shoot(view, w, h)` for the inspection; `arcade.setExit(true)`.
- **Text / language:** shop signs and posters are Japanese on purpose (they are scenery; `arcadeName` changes the arcade's name). UI text lives in the example page: `?lang=en` gives English HUD, anomaly names and inspection report.
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** `THREE` must include the addons `EffectComposer`, `RenderPass`, `ShaderPass`, `UnrealBloomPass`, `OutputPass` and `BufferGeometryUtils` (the example's CDN tags and `three-entry.js` both provide them); call `arcade.render(camera)` instead of `renderer.render`; it is heavy — lower `pixelRatio` on weak GPUs.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。 `example-arcade.html` が読む `ihen-loop.js`・`ihen-catalog.js`・`arcade-anomalies.js` は、同じ中身の写しをこのスキルの `reference/` に入れた(このスキルだけで例が動く)。

# 夜のアーケード(3D・画像ファイル 0 枚)

## 注意(バグ多め)

何も知らない AI に 3 回(題名つきのゲーム・散歩の映像・異変の追加)作ってもらい、3 回とも動きましたが、次の不具合が残っています。

- 高精細でない画面(1280×720・`pixelRatio` 1)では、シャッターに白や赤の細かい粒が出てちらつく(3 回中 3 回)。`pixelRatio` を 2 や 3 にすると粒は細かくなるが、消えはしない(そのぶん重い)。シャッターの質感(凹凸と光沢)を弱めると減る見込みだが、試していない
- `arcadeName` を変えても、写真館・掲示板・提灯・夏まつりの貼り紙に元の名前が残る(1 回)。避け方:`arcade.js` の中で「ほしみ」「星見」を探して全部書き換える
- 自販機やサインポールに近づくと、白く光りすぎることがある
- Mac の Chrome でしか確かめていない。スマホやほかの GPU では未確認

閉店後の夜の日本の商店街のアーケードです。雨上がりの濡れたタイルの床に、赤い提灯と青白い蛍光灯がにじんで映ります。three.js とコードだけで作り、画像ファイルは使いません(質感と文字は canvas に描きます)。異変探しゲームの土台 `ihen-loop` の通路の形(まっすぐ+両端のつなぎ)に合わせてあり、継ぎ目が見えません。

入っているもの:

- **店の並び**(1 軒ずつ別の作り):青果・床屋(回るサインポール)・純喫茶(灯りのついた窓・立て看板)・時計屋(時計の並ぶ窓)・金物、書房・薬局(自販機)・精肉・クリーニング・空き店舗(ガチャの台)、端に呉服・貸店舗・たばこ屋・写真館・掲示板。シャッターの錆・手書きの貼り紙・日よけ・袖看板・2 階の窓・室外機・配管・自転車・植木・コーン。店名はどれも架空
- **天井**:波板のアーチと鉄骨、提灯の列(左右)、蛍光灯、万国旗
- **光**:読み込み時にコードで焼く。頂点ごとに、提灯・蛍光灯・自販機の 3 系統の明るさを、箱へのレイで影をつけて足し、すき間の暗がり(AO)も入れる。色は系統ごとのつまみなので、あとから全体の色を変えられる
- **床**:濡れの濃淡つきの映り込み(床で折り返したカメラでもう 1 回描き、荒さでぼかして縦ににじませる)
- **後処理**:奥行きからの暗がり(SSAO)・弱いブルーム・色の調整・ビネット・粒・ACES・ふちをならす処理。霧と奥の闇
- **異変のための部品**:名前の付いた部品(下の一覧)と、全体のつまみ(光の色・灯りが消える位置など)

ファイル:このスキルのフォルダの `reference/arcade.js`(部品。そのまま写す)、`reference/example-arcade.html`(歩ける夜のアーケード+異変+点検のページ)、`reference/three-entry.js`(three.js を 1 本にまとめる入口)。

**一緒に入れるスキル**:`ihen-loop`(通路のループ・判定・歩き。`ihen-loop.js`)。異変も入れるなら `ihen-loop-catalog`(`ihen-catalog.js` と、このアーケード用の異変 29 個 `arcade-anomalies.js`)。`example-arcade.html` はこの 3 つとも要る。アーケードを眺めるだけなら `arcade.js` だけで動く。

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる。`file://` でも動くよう 1 本にまとめる)。`reference/three-entry.js` を作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`。`node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT)。`arcade.js` は `THREE.EffectComposer`・`ShaderPass`・`UnrealBloomPass`・`OutputPass` を使うので、この入口でまとめた物を使う
2. `reference/arcade.js` をゲームのフォルダに写す。`ihen-loop`・`ihen-loop-catalog` のファイル(`ihen-loop.js`・`ihen-catalog.js`・`arcade-anomalies.js`)も同じフォルダに写す
3. ゲームがまだないときは、`reference/example-arcade.html` を `index.html` として写す。これだけで、歩いて異変を探せる(I キーで異変の点検)。あるときは、次の数行で入れる

```js
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(DPR); renderer.setSize(1280, 720, false);
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.08, 120);
const arcade = IHENARCADE.createArcade(THREE, renderer, { width: 1280, height: 720, pixelRatio: DPR, seed: 8 });
const ctx = { parts: arcade.parts, uniforms: arcade.uniforms, arcade };
const anomalies = IHEN.defineAnomalies(IHENARCADE.anomalies(arcade));           // 異変を入れるなら
const loop = IHEN.createLoop(Object.assign({}, arcade.layout, { anomalies, ctx, obstacles: arcade.obstacles, onEvent }));
loop.start();
// 毎フレーム:
loop.update(dt, read()); loop.applyCamera(camera, arcade.cameraRoll);
arcade.update(dt); arcade.render(camera);                                       // 映り込み → 本番 → 後処理まで描く
```

4. `onEvent` の `round` で `d.blink` が true なら、20 フレームほど `arcade.uniforms.uBlink.value` を 0.02〜0.06 に落として戻す(全体が変わる異変の切り替えを隠す一瞬の停電)。`d.exit` が true なら `arcade.setExit(true)` を呼び、毎フレーム `arcade.uniforms.uExit.value` を 1 まで上げる(奥のつなぎに出口の光が出る)。全文は `example-arcade.html`

## `createArcade(THREE, renderer, opt)` の引数

| 名前 | 既定 | 意味 |
|---|---|---|
| `width`・`height` | 1280・720 | 描く大きさ(論理の画素) |
| `pixelRatio` | 1 | 高精細の倍率。`renderer.setPixelRatio` と同じ値を渡す |
| `seed` | 8 | 汚れ・貼り紙のかたむき・小物の並びの乱数の種 |
| `L`・`W`・`C`・`Z0` | 32・5・12・6 | 通路の長さ・幅・つなぎの長さ・端の部品の長さ。**店の並びは既定の寸法で作ってあるので、変えないほうがよい** |
| `arcadeName` | ほしみ銀座 | つきあたりの電飾の名前(架空の名前にする) |

## 返り値

| 名前 | 意味 |
|---|---|
| `scene` | three.js の Scene |
| `parts` | 異変で動かす部品(名前 → Object3D)。下の一覧 |
| `uniforms` | 全体のつまみ。`uWarm`・`uWarmK`(提灯の光と色)、`uCool`・`uCoolK`(蛍光灯)、`uMisc`(自販機)、`uAmb`(暗がりの色)、`uFogCol`・`uFogDen`(霧)、`uDarkZ`(この z より奥の灯りが消える。普通は 10000)、`uBlink`(全部の灯りの強さ 0〜1)、`uExit`(出口の光 0〜1) |
| `obstacles` | ぶつかる箱の一覧。`IHEN.createLoop` に渡す |
| `layout` | `{ L, W, C, Z0 }`。`IHEN.createLoop` に渡す |
| `update(dt)` | 時間を進める(サインポールの回転・蛍光灯のちらつき) |
| `render(camera)` | 1 枚描く(後処理つき) |
| `shoot(view, w, h)` | 点検用。後処理なしの小さい絵を描いて `{ data, w, h }` を返す。`IHEN.inspect` の `shoot` にそのまま渡せる |
| `views()` | 点検の視点の一覧(道すじに 3 m おきの前向き+店先を見る横向き) |
| `setExit(on)` | 出口の光る面を出す/消す |
| `stats()` | 形の数・三角形の数・絵の数・光を焼いた時間と頂点の数 |
| `cameraRoll` | カメラのかたむき(ラジアン)。異変「少し傾いている」が書き換える。`loop.applyCamera(camera, arcade.cameraRoll)` で渡す |
| `reflTint` | 床の映り込みの中でだけ提灯の色を替える(THREE.Color か null) |
| `poleSpeed` | サインポールの回る速さ(null で既定の 0.35。0 で止まる) |
| `materials`・`lights`・`bloom`・`aoPass`・`grade` | 質感・焼くのに使った灯り・後処理のつまみ(細かく直したいとき) |

## 部品の名前(`arcade.parts`)

| 名前 | 物 |
|---|---|
| `lanternL0`〜`lanternL11`・`lanternR0`〜`lanternR11` | 真ん中の提灯(左・右の列。手前から)。色は `userData.lanternMat.uniforms.uEmTint.value` |
| `lanternExtra` | 予備の提灯(普通は見えない) |
| `fixtureB` | 奥の蛍光灯 |
| `flags` | 万国旗(色は `material.uniforms.uTintMul.value`) |
| `signMeat` | 精肉店の看板(`userData.textures`:`base`・`wrong`) |
| `barberPole` | 床屋のサインポール(`userData.textures`:`base`・`red`) |
| `cafeWindow`・`cafeDoor`・`cafeBoard` | 喫茶の窓(`base`・`figure`)・戸・立て看板 |
| `clockWindow` | 時計屋の窓(`base`・`same`。光る強さは `userData.winMat.uniforms.uEmis.value`) |
| `poster`・`posterSwarm` | 顔のある貼り紙(`base`・`front`・`right`・`smile`)・壁じゅうの貼り紙(普通は見えない) |
| `vending`・`vendItems`・`vendItemsSame` | 自販機(前面の色は `userData.frontMat.uniforms.uEmTint.value`)・並んだ商品(形で置いてある)・全部同じ飲み物の商品(普通は見えない) |
| `gacha0`〜`gacha3` | ガチャの台(`gacha3` は予備で見えない) |
| `bikeA`・`bikeB`・`bigPot`・`cone` | 自転車 2 台・植木・コーン |
| `shutterX`・`feet` | 空き店舗のシャッター・中の足(普通は見えない) |
| `figure`・`reflFigure` | 人影(板 1 枚。いつもカメラの方を向く)・床の映り込みにだけ出る人影(`userData.on = true` で出る) |
| `exitGlow` | 出口の光る面(`setExit` が出す) |

自分で部品を足すときは、`arcade.js` の `buildMid` の中の `part(名前, x, y, z, 回転, b => { 形を作る })` を見本にする。**異変で動かす物は、真ん中(z=6〜26)に置く。**端の部品(`buildEnd`)は 4 か所に同じ形で置かれるので、そこの物を 1 か所だけ変えることはできない。

## 店名・文字を変える所

- 店の看板:`arcade.js` の `signTex('…')` の文字(`buildEnd`・`buildMid` の中。店ごとに 1 行)。貼り紙は `paperTex(['…', '…'])`
- 提灯の字:`T.lantern`(「星」「見」「銀」「座」)と `lanTex('祭', '祭')` の行(提灯の絵は 3 種類を混ぜている)。アーケードの名前:`arcadeName`
- **架空の名前にする。**実在の店・商品・ロゴ・既存の作品の看板を入れない

## 重いときのつまみ

目安(作り手の Mac・GPU で):三角形 約 11 万(110,360)、形 292 個、光を焼く時間 124 ミリ秒(読み込みのとき 1 回。読み込み全体で約 2.4 秒)、4K(3840×2160)の録画で 1 コマ 約 0.12〜0.14 秒(動画に書き出す時間を含む)。

- 描く解像度を下げる:`pixelRatio` と `renderer.setPixelRatio` を 1 にする(いちばん効く)
- 暗がりをやめる:`arcade.aoPass.enabled = false`。ブルームをやめる:`arcade.bloom.enabled = false`
- 映り込みは、床のために場面をもう 1 回(半分の解像度で)描いている。軽くしたいときは `arcade.js` の `reflRT` の大きさ(`RW / 2`・`RH / 2`)を `/ 4` にする
- スマホの実機では確かめていない

## 落とし穴(作ったときに実際に起きたこと)

- **最初の 1 枚が真っ黒だった。** 後処理の最初の段(`ShaderPass`)を作るとき、uniforms に描き先の絵(render target の texture)を入れて渡したら、`ShaderPass` が uniforms を写し取るときに null になった(コンソールに「Textures of render targets cannot be cloned」の注意が出る)。作ったあとに `pass.uniforms.tScene.value = rt.texture` で入れる
- **提灯が白っぽいピンクに見えた。** 光る色に、蛍光灯の白い照り返しが足されていた。提灯の地の色を暗く(0.27)し、光る強さを上げて朱にした
- **自販機が白く飛び、まわりまで白くなった。** 前面の光る強さを 1.15 → 0.2 に下げ、前面の絵の白い所も灰色にした。光る面は、焼いた光+光る強さ+ブルームが重なるので、思うより弱くする
- **黒い人影は、暗い通路で見えなかった。** ふちを明るく描き、少し自分で光らせた
- **箱や金属に粒のノイズが目立った。** 色だけの質感に、汚れの絵の凹凸(てかりのざらつき)が強くかかっていた。色だけの質感は凹凸を弱くした
- **遠くのシャッターとれんがに、縞のちらつき(モアレ)が出た。** 絵の明るさから凹凸を作る計算が、遠くの細かい縞で暴れていた。凹凸は 9 m より先で 0 になるように弱め、ブラインドと小口タイルは凹凸をやめた
- **床が一様な鏡に見えた。** 濡れた所が広すぎた。乾いた所と水たまりの差を大きくし(映り込みの強さ 0.34 と 1.0)、細かいむらと目地のくすみを足し、物の足元は焼いた暗がりを強くした
- **自販機の商品を絵で描いたら「ドット絵」と言われた。** 缶とびんを回転体で 24 本置く形に替えた(「全部同じ飲み物」の異変は、絵の差し替えから、商品の組の出し入れに変わった)
- **通路に物を出す・動かす異変は、`arcade.obstacles` の箱も一緒に足す/動かす。** `arcade.obstacles` は `IHEN.createLoop` に渡したのと同じ配列で、箱は `[x0, z0, x1, z1]`。立て看板の箱は `arcade.parts.cafeBoard.userData.box` から触れる。見た目だけ動かすと、体がすり抜ける(実際にすり抜けた)

```js
{ call: () => { const b = arcade.parts.cafeBoard.userData.box, old = b.slice(); b[0] = -0.3; b[2] = 0.5; return () => { b[0] = old[0]; b[2] = old[2]; }; } }   // 異変の ops に足す。戻すと元の場所
```

- **床の映り込みにだけ出す人影は、暗い体のままだと顔の白い点しか映らなかった。** 映り込み用の人影(`reflFigure`)は、同じ形を青白く塗った絵で強く光らせている
- **焼いた光は、あとから灯りを消しても残る。** 蛍光灯の形を消しても周りは明るいまま。灯りが消える異変は、全体のつまみ(`uDarkZ`・`uBlink`・光の色)で作る
- **端の部品の光は、置き場所によらず同じになるように焼く。** 端の部品は 4 か所で同じ頂点の色を使う。端の部品を焼くときは、左右の列の提灯や蛍光灯のように、180 度回しても同じ並びになる灯りだけを使っている(自販機など 1 つしかない灯りは、端の部品を焼くときには使わない。端の近くに置くと、本物の端と見せかけの端で明るさが食いちがうので、真ん中の中ほどに置く)

## 決まり

- ブラウザのフロントだけで動く。外から読み込まない。three.js は手元にまとめた 1 本(`assets/three.min.js`)とライセンスの文(`assets/LICENSE-three.txt`)を置く
- 画像ファイルは使わない(絵は canvas に描く)

## 確かめ方

1. ページを開いてエラーがないこと(コンソール)。真っ黒でないこと
2. 提灯の列と、床の映り込みが見えること。奥のつきあたりに電飾の名前が見えること
3. 歩いて奥のつなぎを曲がると、同じ入口に着き、その瞬間に絵が飛ばないこと
4. I キー(`example-arcade.html`)で異変の点検の一覧が出て、「気づけない」「戻し忘れ」が 0 であること
