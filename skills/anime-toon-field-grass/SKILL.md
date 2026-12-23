---
name: anime-toon-field-grass
description: "Windy grassland RPG field in three.js, with trees, tower and mountains. A code-only RPG field background: waving grass and flowers, a dirt path, trees, a stone watchtower and hazy blue mountains. (バグ多め)three.js で、RPG のフィールドの情景(風になびく草原と花・土の小道・木・石の見張り塔・青くかすむ山・湖と小さな集落)をコードだけで作る。「草原のフィールドを作って」「風になびく草を生やして」「RPG の野原の背景がほしい」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/iyzPTw31qj  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** a windy grassland RPG field for three.js: about 190,000 grass blades swaying in the wind, flowers, a big tree, forest, tower, lake, mountains and a path, generated in code with no image files, plus ready-made camera shots.
- **Fastest start:** open `reference/example-field-only.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). Add `?lang=en` for English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-field-only.html`.
- **Main API:** `const field = ATF.createField(THREE, scene, { seed, grass, trees, tower, lake, lang })`; every frame `field.update(dt, camera)`; `field.height(x, z)` (ground height, for placing characters); `field.shots.meadow | lookup | vista | tower | evening` → `{ label, pos, eye, look, fov, move }`; wind: `ATF.getShared(THREE).uAtfWind.value = 0..1`.
- **Text / language:** the only strings are the camera-shot labels: Japanese by default, English with `createField(THREE, scene, { lang: 'en' })` (or read `shots[name].labelEn`).
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** the field brings no lights — add a sun (DirectionalLight with shadows) and a HemisphereLight, or use the `anime-toon-field-sky` skill; lower `grass` on weak GPUs; camera `far` should be about 4000; three.js core only.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。

# 草原のフィールド(風になびく草・花・木・塔・山)

## 注意(バグ多め)

この部品は動きますが、まだ荒い所があります。

- **場所の並びが決まっている。** 丘・花畑・木・塔・湖の場所は、つまみでは変えられない(`seed` で変わるのは起伏と草・花・木の形だけ)。「丘の上に花畑を」と頼まれた試しでは、AI が `field.js` を書き換えて足した
- **重い。** 草と花の束が約 21 万。この回の Mac(画面を出さない Chrome、GPU あり)で 1 コマ約 28〜48 ミリ秒。ふつうのブラウザ・Windows・スマホでは確かめていない。重いときは下の「重さ」の数を減らす
- **当たり判定がない。** 木・塔・家・柵はすり抜ける。カメラを道に沿って遠くまで動かすと、柵や木箱をかすめて画面が崩れた試しがあった
- **寄ると粗い。** 手前の草は細い線のくり返し、花は寄ると板、道は平らな面に見える(見た目の採点で最後まで言われた)

どう確かめたか:この回を知らない AI に、違う頼み方で 3 回作らせた。3 回とも動いた(エラーなし)が、1 回は部品のコードを書き換えないと頼まれた形にできなかった。

three.js の場面に、RPG のフィールドの情景を 1 つ置きます。画像ファイルは使いません(葉・石・屋根・看板の模様は canvas に描く)。入るもの:

- 地形:なだらかな丘、わだちのある土の小道、畑、湖(浅い所は青緑、岸に白い縁取り)
- 草と花:束にした草を約 21 万束並べる。風の波で先が光りながらなびく。花は 1 株 3 輪(白・黄・うす紫)で、群れで咲く。カメラのすぐ前の草は縮む(画面をふさがない)
- 木:幹(根もとが広がり少し曲がる)・枝・葉のかたまり。種(seed)と設定で形が変わる(丸い木・背の高い木・低く広い木・とがった木・しげみ)
- 石の見張り塔:石積みの絵・胸壁・とんがり屋根・扉・窓(夕方に灯る)・木の張り出し・つた・風になびく旗
- 遠景:小さな家の集落、立ち石、柵、道しるべ、2〜3 重の青い山、遠くの森
- 舞う花びら、おすすめの構図 5 つ(カメラの位置と見る先)、地面の高さを返す関数

この部品だけでも動きます(普通の陰影)。`anime-toon-field`(アニメ調にする土台)と `anime-toon-field-sky`(空と光)を合わせると、セルの陰影と輪郭線、アニメの空がつきます。

- 部品のコード:このスキルのフォルダの `reference/field.js`(1 ファイル。そのまま写す)
- 例のページ:`reference/example-field-only.html`(この部品だけ + 最小限の光)

## 知っておくこと(できること・できないこと)

- **場所の並びは決まっている。** 大きな木は (−13, −9)、塔は (15, −35)、湖は (−92, −150)、集落は (−20, −106)、畑は (−6, −150)、小道は決まった点を通る。`seed` で変わるのは、丘の起伏・草と花の並び・木の形と遠くの木の位置だけ。場所を変えたいときは `field.js` の `createField` の先頭にある `TREE`・`TOWER`・`LAKE`・`FARM`・`HAMLET` と小道の点の一覧を書き換える
- **当たり判定はない。** `field.height(x, z)` で地面の高さは取れるので、キャラやカメラを地面に立たせることはできる。木・塔・家にぶつかる処理は自分で足す
- **歩き回れる広さ**は、草の生えている半径約 170 m(中心は (0, 8))。その外は草の束がなく、色を塗った地面と遠くの森だけ
- **重い。** 既定で、1 コマに描く三角は約 950 万(影と線のための描画こみ)、描く回数は約 700 回。下の「重さ」を見て数を決める

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる)。本体だけでよい。
   - ゲームがすでに three.js を使っているなら、それをそのまま使う
   - まだなく、`file://` で開けるページにしたいとき:`reference/three-entry.js` を作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`。`node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT)。まとめ終わったら、`node_modules`・`package.json`・`package-lock.json`・`three-entry.js` は配るときに要らない
2. `reference/field.js` をゲームのフォルダに写し、three.js のあとに `<script src="field.js"></script>` で読む(`window.ATF` に入る)。
3. 場面を作ったあとに、次のように置く。

```js
const field = ATF.createField(THREE, scene, { seed: 5 });
// カメラをおすすめの構図に置く(meadow・lookup・vista・tower・evening)
const s = field.shots.meadow;
camera.position.set(s.pos[0], field.height(s.pos[0], s.pos[1]) + s.eye, s.pos[1]);
camera.lookAt(s.look[0], s.look[1], s.look[2]);
camera.fov = s.fov; camera.updateProjectionMatrix();
// 毎フレーム:
field.update(dt, camera);                       // 風・花びら・旗・窓の灯り。dt は実際の経過秒(上限 0.05)
// 風の強さ(0〜1):
ATF.getShared(THREE).uAtfWind.value = 0.8;
```

4. 場面の側の決まり:
   - カメラは `near` 0.3・`far` 4000 ほど(いちばん遠い山が約 1600 m)
   - 光:太陽の `DirectionalLight`(影つき)と、空からの光(`HemisphereLight`)を置く。影の範囲は `field.shadowBox`(`{ center, size, depth }`)を囲むようにする。`anime-toon-field-sky` を使うなら、`ATF.createSky(THREE, scene, { shadowBox: field.shadowBox })` に渡すだけでよい
   - 霧:`scene.fog = new THREE.FogExp2('#c4e4f6', 0.0017)` ほど(空の部品を使うなら、空の部品が置く)。遠くの山は霧の色を読んで自分でかすむ
   - 影:`renderer.shadowMap.enabled = true`、`renderer.shadowMap.type = THREE.PCFShadowMap`
5. **`anime-toon-field`(土台)と一緒に使うとき**:`createField` のあとに `toon.apply(scene)` を呼ぶ。草・葉・旗・花びらには、はじめから「線を引かない」印が付いている。順番は「`createField` → `createSky` → `createToon` → `toon.apply(scene)`」、毎フレームは「`sky.update(dt)` → `field.update(dt, camera)` → `toon.update(dt)` → `toon.render()`」
6. ゲームがまだないときは、`reference/example-field-only.html` を `index.html` として写して試す。

## つまみ

`ATF.createField(THREE, scene, opt)` の `opt`:

| 名前 | 既定 | 何が変わるか |
|---|---|---|
| `seed` | `5` | 丘の起伏・草と花の並び・木の形 |
| `grass` | `190000` | 草の束の数の目安(実際に並ぶのは道のふちの分を足して約 21 万) |
| `flowers`・`weeds` | `11000`・`9000` | 花の株・幅の広い葉の草の数 |
| `petals` | `150` | 舞う花びらの数(風が強いほど多く見える) |
| `trees`・`forest` | `96`・`150` | 近くの木・遠くの森の木の数 |
| `tower`・`mountains`・`lake`・`farm`・`hamlet` | どれも `true` | 塔・山・湖・畑・集落を置くか |

- 風:`ATF.getShared(THREE).uAtfWind.value`(0〜1)、向きは `uAtfWindDir.value`(長さ 1 の `Vector2`)
- 部品ごとに単体でも使える:`ATF.makeTree(THREE, { seed, height, spread, clusters, cards, leafA, leafB, leafDark, bark, cone })`、`ATF.makeTower(THREE, { seed, stone, roof, flag })`、`ATF.makeCottage(THREE, { seed, w, d, h, roof, wall })`、`ATF.makeRock(THREE, { seed, size, color })`。どれも `THREE.Group`(か `Mesh`)を返すので、自分の場面に `scene.add` して置ける
- 返るもの:`field.height(x, z)`(地面の高さ)、`field.pathDist(x, z)`(小道までの距離)、`field.shots`(構図)、`field.places`(木・塔・湖の位置)、`field.shadowBox`、`field.tower`・`field.hero`(塔と大きな木)、`field.grassMeshes`

## よくある頼まれ方

- 「軽くしたい」→ `{ grass: 80000, flowers: 6000, weeds: 4000, trees: 60, forest: 50 }`
- 「草だけほしい(塔や村はいらない)」→ `{ tower: false, hamlet: false, farm: false, lake: false }`
- 「夕方の草原」→ `anime-toon-field-sky` の `sky.setTime(1)`。塔と家の窓は、空の部品の夕方の値を読んで自動で灯る
- 「草の色を変えたい」→ `field.js` の `createField` の中の `G1`〜`G6`(草の色 6 つ)を書き換える
- 「自分の地形に草だけ生やしたい」→ この部品の草は、この部品の地形の高さ(`height`)に合わせて並ぶ。自分の地形に使うには、`createField` の中の `height(x, z)` を自分の地形の高さを返す関数に差し替える

## 落とし穴と直し方(作ったときに実際に起きたこと)

- **最初の版は、カメラの目の前に巨大な草の穂と葉が立ちはだかった。** カメラから 0.9〜3 m の草を縮める処理を頂点シェーダーに入れ、近くの葉を細くし、穂のある草は最後はやめた(採点で「描画の乱れ」と言われた)
- **塔の石の絵が、縦に長くのびた。** 回転体(`LatheGeometry`)は、絵の縦の位置を「断面の点の番号」で決める。断面の点が 11 個で、胴の 9 m が 1 区間だったため。断面を 0.4 m ごとの点に打ち直した
- **家が湖の中に立った。** 水面は 250 m 四方の板で、湖のくぼみの外でも、水面より低い地面には水が見える。集落の場所を、水面より高い平らな台地にした
- **大きさ 0 の箱を足したら、真っ黒な長方形が出た。** 向きの計算がこわれるため。大きさ 0 で「置かない」を表さず、足すこと自体をやめる
- **草が一面、黄色い干し草になった。** 葉の先を明るくする足し算の赤が強すぎた(緑の 0.1 に 0.03 を足すと 3 割増し)。先の色は「かけ算 + ごく小さい足し算」にした
- **道のふちに草を足したら、道が草に埋まって消えた。** 道の中心から 0.5〜1.25 m に 1 万 7 千束を置いたため。0.86〜1.2 m に 6 千束ほどに減らし、背を低くした
- **岩の間から草が突き抜けた。** 岩の場所を先に決め、そのまわりには草を置かないようにした。構図のカメラのすぐ前にも岩を置かない
- **遠くの山が、角ばった低ポリゴンに見えた/面の向きで塗り分けたら灰色の筋の汚れに見えた。** 山は細かく(方位 480 × 奥行き 26)、光の計算をしない色面にし、上ほど少し明るいだけにした
- **木の中の暗い玉に線を引いたら、「球の寄せ集め」に見えた。** 葉のかたまりには線を引かず、葉の絵を「とがった葉」から「まるい葉のかたまり」に変えて、ふちがもこもこになるようにした

## 重さ(手元で測った数字)

- 既定の設定 + 空 + アニメ調の土台:読み込みから最初の絵まで 0.5〜1.3 秒、1 コマ約 28〜33 ミリ秒(毎秒 30 コマ前後)。草の束 21 万、形 786 個、canvas に描いた絵 15 枚
- 軽い設定(上の「軽くしたい」+ 土台の `superSample: 1`):1 コマ約 12 ミリ秒、草の束 9 万
- どちらも、画面を出さない Chrome を Mac の GPU で動かして測った数字。**ふつうのブラウザ・Windows・スマホでは確かめていない**

## 決まり

- ブラウザのフロントだけで動く。実行時に外から何も読み込まない
- three.js(MIT)は手元に写し、ライセンスの文も置く。お金はかからない
- 画像ファイルは使わない
- 地名・塔・集落は架空のもの

## できたかの確かめ方

1. ページを開き、コンソールにエラーがないこと
2. 草原・小道・木・塔が見え、草が風でゆれていること(草が黒いなら光がない。草が動かないなら `field.update(dt, camera)` を呼んでいない)
3. `ATF.getShared(THREE).uAtfWind.value` を 0 → 1 にすると、草が大きくなびき、花びらが増えること
4. 確かめたのは Mac の Chrome(GPU あり)だけ。スマホの実機では確かめていない
