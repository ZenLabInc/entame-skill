---
name: japan-street-backdrop
description: "3D Japanese street background: railway crossing, power lines, station, vending machines. An evening Japanese townscape in code only for visual novels, with a railway crossing that rings as a train passes, utility poles, a station platform and houses. (バグ多め)ノベルゲームの背景に、日本の街角(踏切・電柱と電線・小さな駅のホーム・自販機・家並み)の 3D の情景をコードだけで入れる。「夜の踏切の背景がほしい」「駅のホームの背景を入れて」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/VUVEnkd7TA  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** a 3D Japanese street-corner backdrop in three.js, generated in code with no image files: railway crossing with working gates and bell lights, tracks and a passing train, power lines, a small station with a name board, houses, a corner shop and vending machines. Made for visual novels and game backgrounds.
- **Fastest start:** open `reference/example-street-only.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). `?lang=en` switches the dialogue in `example-full.html` to English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-street-only.html`. (night). `example-street-evening.html` is evening (`?day` for daytime); `example-full.html` adds the sky and a dialogue box (copies of `sky.js` and `novel.js` from the sibling skills are included).
- **Main API:** `const street = JSB.createStreet(THREE, scene, { seed, stationName, stationRoman, prevName, nextName, shopName, lang })`; every frame `street.update(dt, { lamp: 0..1, time })` (or `street.update(dt, sky.state)` with the sky skill); `street.ring()` starts the crossing; `street.shots.crossing | platform | vending | street | wide | sign` → `{ pos, look, fov, move, label }`.
- **Text / language:** signs in the scene are Japanese on purpose (scenery); change them with `stationName`, `stationRoman`, `shopName` (use fictional names). Shot labels are Japanese by default, English with `{ lang: 'en' }`.
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** the street has no lights of its own — without a sun/moon DirectionalLight, a HemisphereLight and fog it renders black (see the two street-only examples); use `THREE.PCFShadowMap`; `THREE` must include `BufferGeometryUtils` (the example's CDN tags and `three-entry.js` provide it).

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。 `example-full.html` が読む `sky.js`・`novel.js` は、同じ中身の写しをこのスキルの `reference/` に入れた(このスキルだけで例が動く)。

# 日本の街角の背景(3D・画像ファイル 0 枚)

## 注意(バグ多め)

- **何が不安定か**:長い駅名(7 字)が駅名標からはみ出した(最大幅で縮めるように直した)。`seed` で変わるのは遠くの家・木・草だけで、近くの家並みは変わらない。草・石の粒など並べる数が約 15 万あり、重さは Mac でしか確かめていない(スマホの実機は未確認)。電車の窓の中・自販機の見本は、寄ると粗い
- **どう確かめたか**:作り手を知らない AI にこのスキルだけで 3 回作らせ、3 回ともブラウザでエラーなく動いたが、手直しなしで通ったのは 3 回中 2 回(1 回は駅名のはみ出しを AI がコードを直して避けた)。はみ出しは直したが、直したあとに 3 回は試していない
- **避け方**:駅名・店名は 6 字までにする。重いときは `grass: 0.4`・`detail: 0`・`renderer.setPixelRatio(1)`。町並みを大きく変えたいときは、近くの家の並び(`street.js` の家の表)を自分で書きかえる

ブラウザで動くノベルゲーム・ADV の背景に置く、日本の街角の 3D の情景です。踏切(警報機・遮断機・×の標識)、電柱と電線(たるみはカテナリー曲線)、架線、小さな駅のホーム(屋根・ベンチ・駅名標)、自販機、商店、家並み、田んぼ、山を、three.js とコードだけで作ります。画像ファイルは使いません(質感は canvas にノイズで描きます)。踏切を鳴らすと遮断機が下り、電車が駅に止まってから踏切を通ります。

- 部品のコード:このスキルのフォルダの `reference/street.js`(1 ファイル。そのまま写す)
- 例のページ:`reference/example-street-only.html`(この部品だけ・夜)、`reference/example-street-evening.html`(この部品だけ・夕方。URL に `?day` で昼、`?sign` で駅名標の構図)、`reference/example-full.html`(空・会話の窓と合わせた形。**`sky.js` と `novel.js` が要る**)
- 一緒に使うと良いスキル:`japan-street-backdrop-sky`(昼・夕方・夜の空と光と後処理)、`japan-street-backdrop-novel`(会話の窓と、背景をゆっくり動かすカメラ)。どちらもなくても、この部品だけで動きます

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる)。ページを `file://` で開いても動くように、three.js は 1 本の普通のスクリプトにまとめる。
   - `reference/three-entry.js` をユーザーの作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`
   - `node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT。配るときも一緒に置く)
   - まとめ終わったら、`node_modules`・`package.json`・`package-lock.json`・`three-entry.js` はゲームを配るときに要らない(要るのは `assets/three.min.js` と `assets/LICENSE-three.txt` だけ)
   - すでにゲームが three.js を ES モジュールで読んでいて、http(s) で配るだけなら、まとめ直さなくてよい。その場合は `window.THREE = Object.assign({}, THREE, { BufferGeometryUtils })` を先に実行してから `street.js` を読む(`street.js` は `THREE.BufferGeometryUtils.mergeGeometries` を使う)
2. `reference/street.js` をゲームのフォルダに写し、three.js のあとに `<script src="street.js"></script>` で読む。
3. ゲームの背景用の `<canvas>` に、次の数行で置く(全文は `reference/example-street-only.html`)。

```js
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.4, 4000);
const street = JSB.createStreet(THREE, scene, { seed: 7, stationName: 'ゆうなぎ' });
const s = street.shots.crossing;                       // 構図:crossing(踏切)・platform(ホーム)・vending(自販機)・street(通り)・wide(全景)・sign(駅名標)
camera.position.set(...s.pos); camera.lookAt(...s.look); camera.fov = s.fov; camera.updateProjectionMatrix();
// 毎フレーム:
street.update(dt, { lamp: 1, time: 秒 });               // dt は前のコマからの実際の経過秒(上限 0.05)。lamp は灯りの強さ(0 = 昼、0.4 = 夕方、1 = 夜)
renderer.render(scene, camera);
```

4. **光を置く**。`japan-street-backdrop-sky` を入れるなら `street.update(dt, sky.state)` と `sky.render()` に替えるだけでよい。入れないなら、太陽(か月)の `DirectionalLight`(影つき)と `HemisphereLight` と霧を自分で置く。光がないと真っ黒になる。`renderer.shadowMap.type` は `THREE.PCFShadowMap` にする(`PCFSoftShadowMap` は今の three.js で廃止の警告が出る)。sky を使わないときの値の例(`reference/example-street-evening.html` と `example-street-only.html` にそのまま入っている):

| 時間帯 | 太陽(月)の色・強さ・向き(光の来る方向) | 空の光(空の色・地面の色・強さ) | 霧(色・濃さ) | 背景の色 | `lamp` |
|---|---|---|---|---|---|
| 昼 | `#ffdfb0`・4.4・`(-0.64, 0.42, 0.3)` | `#9cbcff`・`#8a8468`・1.0 | `#bfd4ea`・0.0013 | `#86b2de` | 0 |
| 夕方 | `#ff9a48`・4.5・`(0.225, 0.168, -0.96)` | `#b08ab4`・`#8a5236`・1.1 | `#d99a78`・0.0019 | `#e0865c` | 0.4 |
| 夜 | `#9bb6ff`・0.8・`(-0.29, 0.36, -0.89)` | `#3a4c88`・`#1c2038`・0.9 | `#121a3a`・0.003 | `#0a1230` | 1 |

   夕方の太陽の向きは変えないほうがよい。街は、この向きの先に背の高い物を置かない帯(コードの `sunLane`)を空けてあり、向きを変えると遠くの家や木の長い影が線路と道をおおう。変えるなら `sunLane` の式も合わせる。sky を使わないと、空は 1 色の背景になる(雲・太陽・星は出ない)。
5. ゲームがまだないときは、土台を選ぶ。`sky.js` と `novel.js` も入れるなら `reference/example-full.html`、**この部品だけなら `reference/example-street-only.html`(夜)か `reference/example-street-evening.html`(夕方・昼)**を `index.html` として写し、`street.js` と `assets/three.min.js` を同じフォルダに置く。`example-full.html` は `sky.js`・`novel.js` がないと動かない。
6. ゲームの会話の画面(DOM や 2D の canvas)は、この背景の canvas の上に重ねる。背景の canvas は `position:absolute` で下に敷く。

## つまみ(`JSB.createStreet` の 3 つ目の引数)

| 名前 | 既定 | 意味 |
|---|---|---|
| `seed` | 7 | 変わるのは、遠くの家・木・草の並びと、窓や小物の並びだけ。**踏切・駅・商店と近くの家(20 軒)の位置・大きさ・壁と屋根は固定**で、seed では変わらない(変えたいときは `street.js` の「家の置き場所」の `H(...)` の行を書き換える) |
| `stationName`・`stationRoman`・`prevName`・`nextName` | ゆうなぎ ほか | 駅名標の文字。**架空の名前にする**(実在の駅名・会社のロゴは入れない)。長い名前は板の幅に収まるように自動で縮む(7 字で確かめた) |
| `shopName` | ひなた商店 | 角の商店の看板(架空の店名) |
| `grass` | 1 | 草・すすきの量(0〜1。軽くしたいとき下げる) |
| `detail` | 1 | 線路の手前の石の粒の量(0 で粒なし。軽くなる) |
| `figure` | false | true にすると、踏切の向こうで電車を待つ人影(後ろ姿の影絵用。寄りには耐えない)を置く |

- `street.ring()`:踏切を鳴らす。呼んでからの秒:1.6 秒で遮断機が下りはじめる → 3 秒で奥に電車が現れる → 15 秒で駅に止まる → 20 秒で発車 → **約 24 秒で先頭が踏切に入り、約 30 秒で通り過ぎる** → 約 33 秒で遮断機が上がりきる。動いているあいだにもう一度呼んでも何も起きない(`false` が返る)。電車が見えなくなるまで(約 51 秒)は次を呼べない
- `street.shots`:構図の一覧(`pos`・`look`・`fov`・`move`)。駅名標を見せたいときは `sign`(`platform` は屋根の下から踏切のほうを見る構図で、駅名標は小さくしか写らない)。自分の構図を足してよい(例 `street.shots.my = { pos: [x, y, z], look: [x, y, z], fov: 45, move: [0, 0, -1] }`)
- `street.shadowBox`:影を落とす範囲。`japan-street-backdrop-sky` に渡す
- 時間帯ごとの色・光は `japan-street-backdrop-sky` の側で変える。この部品は `lamp`(0〜1)で、窓・街灯・自販機・駅の蛍光灯・駅名標の光り方だけを変える

## よくある頼まれ方

- 「夜の踏切の背景」→ `lamp: 1`(sky を使うなら `sky.setTime(2)`)、構図 `crossing`、`street.ring()` を呼ぶ
- 「夕方の駅のホーム」→ `lamp: 0.4`(`sky.setTime(1)`)、構図 `platform`。駅名を読ませたいなら構図 `sign`
- 「自販機の前で立ち話」→ 構図 `vending`、夜
- 「もっと軽く」→ `grass: 0.4`、`detail: 0`、描く解像度(`renderer.setPixelRatio`)を 1 に
- 「駅名を変えて」→ `stationName` を架空のひらがなの名前に

## 落とし穴と直し方(作ったときに実際に起きたこと)

- **夕方に、線路も道も全部が影の中になった。** 太陽を低く(高さ 6.6 度)したら、遠くの家や木の影が 60〜100 m 伸びて町をおおった。直し方:太陽を少し上げ(9.7 度)、太陽の方角には背の高い物を置かない帯を作った(コードの `sunLane`)。太陽の向きを変えるときは、この帯も合わせる
- **電線は細すぎて影に写らない。** 影だけを落とす太い線(色を描かない)を別に持たせた
- **自販機が夜に真っ白に飛んだ。** 光る面(エミッシブ)を明るくしすぎると、ブルームで文字も商品も消える。光る面は 1 より下にし、前に弱い点の光を 1 つ置く
- **自販機の見本を絵で描くと、寄ったときに貼り絵に見えた。** 缶とボトルを円柱で並べ、枠を付けた
- **木が緑の玉に見えた。** 丸い形をノイズでくずし、小さいかたまりを 10 個以上に分け、葉の板(透明な所を抜いた絵)をまわりに付け、幹と枝を足した。それでも寄りでは粗い
- **壁に汚れの板を重ねたら、黒い染みがぎざぎざに垂れた。** やめた(汚れは質感の絵の中に薄く入れるだけにした)
- **人影を手前に置くと、背景より粗く見えた。** 既定では出さない。立ち絵は 2D の絵で会話の画面に重ねるほうがよい
- **線路の砂利を模様だけで描くと、石畳に見えた。** カメラの近くだけ、石の粒(小さな 20 面体)を 5 万個あまり並べた
- **`file://` で開くと ES モジュールが読めない。** three.js は上の手順で 1 本のスクリプトにまとめる

## 決まり

- ブラウザのフロントだけで動く(サーバー・外部の API なし)。実行時に外から何も読み込まない
- three.js(MIT)は手元に写し、ライセンスの文も置く。お金はかからない
- 実在の駅名・看板の文字・会社のロゴ・既存の作品の絵は入れない(駅名・店名・飲み物は架空)

## できたかの確かめ方

1. ページをブラウザで開き、開発者ツールのコンソールにエラーがないこと
2. 踏切・電柱・ホーム・自販機が見えること(真っ黒なら光がない。真っ白なら光る面が強すぎる)
3. `street.ring()` のあと、警報灯が交互に光り、遮断機が下り、電車が通ること
4. `lamp` を 0 → 1 に変えると、窓・街灯・自販機が灯ること
5. 重いとき(毎秒 30 回を下回る)は `grass`・`detail` と解像度を下げる。スマホの実機では確かめていない
