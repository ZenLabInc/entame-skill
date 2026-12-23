---
name: koikoi-cards-holo
description: "Holographic 3D playing cards that tilt and shine, with 48 hanafuda designs. A three.js card component. Cards lift and tilt under the mouse, foil shifts color with the angle, and completed hands get an animated reveal. Swap in your own art or a standard deck. three.js で「触りたくなるカード」を入れる。ばねで動く札(配る・手札の扇・ホバーで持ち上がる・マウスで傾く・出す・取る)、見る角度で虹色が変わるホロ/金箔のシェーダー、役ができた瞬間の演出(一瞬の止め・札が並ぶ・役名と得点の数え上げ・金の粒・画面の揺れ)、漆の卓と夜の座敷と後処理。花札の 48 枚の絵をプログラムで描く部品つき(絵はトランプなどに差し替えられる)。「カードゲームの札をホロにして」「手札をマウスで傾くようにして」「役の演出を入れて」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/X7gZ7dIgxn  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** holographic 3D playing cards in three.js that tilt and shine under the pointer (holo foil + gold foil), with dealing, a fanned hand, a winning-hand celebration, and 48 hand-drawn hanafuda designs (`hanafuda-art.js`). You can supply any card faces.
- **Fastest start:** open `reference/example-holo.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). Add `?lang=en` for English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-holo.html`. (a poker hand; click or press Space for the celebration)
- **Main API:** `const T = CardHolo.create(THREE, { canvas, width, height, pixelRatio, face: id => canvas | { face, foil } })`; `T.addCard(id, { x, y, z, faceUp })`; `T.layoutHand(cards, { x, y, z, spread, hover })`; `T.pointer(x, y)`; `T.celebrate({ cards, title, points, unit, onDone })`; `T.setCamera(...)`; every frame `T.update(1 / 60); T.render(); T.drawOverlay(ctx2d)`. Hanafuda faces: `face: id => HanafudaArt.face(id)`.
- **Text / language:** the only on-screen text is what you pass to `celebrate({ title, unit })`. The default score unit is `'文'`; set `create({ lang: 'en' })` (→ `'pts'`) or `unit: 'pts'`. Hanafuda art contains Japanese calligraphy by design.
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** it needs two stacked canvases (WebGL + 2D overlay for the title); `foil` map: R = holo strength, G = gold-foil strength; keep celebration titles short (about 8 characters) or they crowd the score.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。

# koikoi-cards-holo — 触りたくなる札・ホロ・役の演出

three.js(本体だけ)で動く、カードゲームの「卓と札」の部品です。画像は 1 枚も使いません。

- **`reference/cards.js`**(約 440 行・`window.CardHolo`):漆の卓(木目・金粉・青海波の蒔絵・金の縁の線・緋毛氈の敷物・徳利とおちょこの盆)と座敷(畳・障子・行灯)、札(角の丸い厚みのある板・裏の柄・接地の影)、ばねの動き、手札の扇とホバー、ホロ/金箔、金の粒、役の演出、筆の帯と役名の描画、後処理(にじみ・奥のぼかし・ACES・色の調整・周辺減光・粒・MSAA)
- **`reference/hanafuda-art.js`**(約 340 行・`window.HanafudaArt`):花札 48 枚(12 か月 × 4 枚)の絵を canvas に描く。昔からある図柄の型(松に鶴・桜に幕・芒に月・猪鹿蝶 …)に沿って形は全部コードで描く。版画ふうの仕上げ(墨の輪郭・色の版ずれ・ぼかし・紙の繊維と刷りのかすれ)つき。箔の地図(どこを光らせるか)も色から作る。柳の光札は人物を描かず、傘と蛙と雨で表している
- `reference/example-holo.html`:それだけで開いて試せる例(**トランプ**の手札 5 枚。札の絵の差し替え方の見本)
- `reference/three-entry.js`:three.js を 1 本のスクリプトにまとめるための入口

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる)。ゲームがすでに three.js を使っているならそれを使う(`THREE` を引数で渡すので ES モジュールでもよい)。まだなく `file://` で開けるページにしたいときは、`reference/three-entry.js` を作業フォルダに写してコマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`。`node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT。配るときも一緒に置く)。
2. `reference/cards.js`(花札を使うなら `reference/hanafuda-art.js` も)をゲームのフォルダに**書き換えずに**写し、three.js のあとに `<script>` で読む。
3. canvas を 2 枚重ねる(下が WebGL、上が役名などを描く 2D)。次のように置く。

```js
const T = CardHolo.create(THREE, { canvas: glCanvas, width: 1280, height: 720, pixelRatio: Math.min(2, devicePixelRatio),
  face: id => HanafudaArt.face(id) });          // 札の表の絵。{ face: canvas, foil: canvas } か canvas を返す関数(下の「絵を差し替える」)
const cards = [0, 8, 28, 20, 24].map((id, i) => T.addCard(id, { x: -5, y: i * 0.035, z: -1, faceUp: false }));   // 山に裏向きで置く
const hand = T.layoutHand(cards, { x: 0, y: 0.7, z: 3, pitch: 0.92, hover: true, stagger: 5 });                   // 扇にして配る
glCanvas.addEventListener('mousemove', e => { const r = glCanvas.getBoundingClientRect(); T.pointer((e.clientX - r.left) / r.width * 1280, (e.clientY - r.top) / r.height * 720); });
glCanvas.addEventListener('click', () => { const c = T.hovered; if (c) { c.hand = null; c.to({ x: 0, y: 0.01, z: 0, pitch: 0, roll: 0, tilt: 0, yaw: 0.05, glow: 0, hop: 3 }); } });   // 出す
(function loop() { T.update(1 / 60); T.render(); g2d.setTransform(dpr, 0, 0, dpr, 0, 0); g2d.clearRect(0, 0, 1280, 720); T.drawOverlay(g2d); requestAnimationFrame(loop); })();
```

4. 役ができたら演出を呼ぶ:`T.celebrate({ cards: [札…], title: '猪鹿蝶', points: 5, unit: '文', onDone() { … } })`。効果音は `T.onEvent = (type, p) => …`(`'stop'` 止めた瞬間・`'card'` 札が並ぶたび・`'title'` 役名・`'count'` 数え終わり)で鳴らす。
5. ゲームがまだないときは、`reference/example-holo.html` を `index.html` として写し、`cards.js` と `assets/three.min.js` をとなりに置いて試す。

## 座標と札の動かし方

- 卓の上面が `y = 0`、`x` は右、`z` は手前。札は幅 1 × 高さ 1.62(`cardW`・`cardH` で変えられる)。`T.pointer(x, y)` は論理の画面座標(`width` × `height`)
- `card.to({ … })` で目標を変えると、ばねで追う。使える名前:`x y z`(位置)・`yaw`(卓の上での向き)・`pitch`(0 で寝かせる、1.57 で立てる)・`roll` `tilt`(傾き)・`s`(大きさ)・`holo`(ホロの強さ 0〜1.2)・`glow`(縁の光)・`faceUp`(表裏)。ほかに `delay`(待つフレーム数)・`hop`(跳ねる強さ)・`k`(ばねの強さの倍率)・`snap: true`(すぐ移す)
- 札の id を負の数にすると、表の絵のない札(裏だけ)になる。山札の飾りや、たくさん積む札に使う(`T.cardGeometry` と `T.cardMaterial(-1)` で `THREE.InstancedMesh` を作ると 1,000 枚でも軽い)
- 手札を出したあとは `card.hand = null` にしてから `T.layoutHand(残りの札, { handObj: hand, … })` で並べ直す
- ほかの道具:`T.burst(x, y, z, 数, { color: [r, g, b], speed, spread, life, size, flat })`(粒)・`T.shake(0.1)`(揺れ)・`T.stop(3)`(何フレームか止める)・`T.setCamera('play' | 'hand' | 'beauty' | 'yaku' | 'lab' | 'labrun' | 'low' または { pos, look, fov }, { speed, snap })`・`T.dim(0.4)`(卓と札を暗くする。1 で戻す)・`T.brush(g, x, y, 幅, 高さ, 色, 0〜1, seed, 砂子の数)`(筆の帯)・`T.uniforms.uL1.value`(主の明かりの位置)

## 絵を差し替える(トランプ・自作のカード)

`face(id)` が返す canvas がそのまま札の表になる(縦長。幅 400 × 高さ 648 くらい)。`{ face, foil }` で返すと、`foil` の canvas の **R がホロの強さ・G が金箔の強さ**になる(黒は光らない)。`foil` を省くと全面に同じ強さ(`foilAll`、既定 0.5)でホロがかかる。絵の中の黒い縁も絵の側で描く。例は `reference/example-holo.html` の `trumpFace`。

## つまみ(`CardHolo.create` の引数)

| つまみ | 既定 | 意味 |
|---|---|---|
| `accent` | `'#f0c060'` | ホバーした札の縁の光の色 |
| `back` | `'#2a0705'` | 札の裏の色 |
| `light` | `1.3` | 主の明かりの強さ(上げすぎると札の白地が飛ぶ) |
| `bloom` / `bloomThreshold` | `1` / `1.05` | 光のにじみの強さ・にじみ始める明るさ |
| `exposure` / `vignette` / `grain` | `1.1` / `1` / `0.03` | 露出・周辺の暗さ・フィルムの粒 |
| `tilt` | `1` | 奥(画面の上のほう)のぼかしの強さ。0 でぼかさない |
| `felt` | `[-0.55, -0.95, 4.35, 2.15]` | 緋毛氈の場所 `[中心 x, 中心 z, 半分の幅, 半分の奥行き]`。`null` で敷かない。自分の札の並べ方に合わせて動かす |
| `props` / `propsAt` | `true` / `[-3.55, 1.45]` | 徳利とおちょこの盆を置くか・置く場所 `[x, z]` |
| `stiffness` / `damping` | `150` / `19` | ばねの強さ・止まりやすさ(弱めると札がふわふわ揺れる) |
| `cardW` `cardH` `cardT` | `1` `1.62` `0.042` | 札の大きさと厚み |
| `room` | `true` | `false` で座敷(畳・障子・行灯)を出さず卓だけにする |
| `tableHalf` | `[7.9, 5.5]` | 卓の半分の大きさ |
| `msaa` / `particles` | `4` / `900` | ふちのなめらかさ(重いとき 0)・粒の最大数 |
| `font` | 明朝 | 役名の書体(システムにある書体の名前) |

`T.layoutHand` のつまみ:`spread`(札の間隔)・`fan`(扇の開き)・`arc`(まんなかの盛り上がり)・`pitch`(立てる角度)・`hover`(マウスに反応)・`stagger`(1 枚ずつ遅らせるフレーム数)。

## つまずいて直したこと(落とし穴)

- **ホロを足し算だけで重ねると札が白く飛ぶ**。虹色は、角度で動く箔の帯のところだけにして、地の色は変えない(全面に掛けると、朱の短冊や日の丸がピンクに変わって色の不具合に見えた)。朱の所は箔の地図から外す。明かりも強すぎると白地が飛ぶ(最初は `light` 2.5 で絵が読めなかった。1.3 にした)
- **表の絵のない札に `face(id)` を呼ばない**。id が負の札で絵の関数を呼ぶと止まる(`Cannot read properties of undefined`)。部品の側で負の id は呼ばないようにしてある
- **演出の時間は「描いた回数」ではなく「進めたフレーム数」で数える**。録画の道具は何フレームも進めてから 1 回描くので、描くたびに数える作りだと、帯の文字が巨大なまま写った
- 細かい白い粒のきらめきや、粗いノイズの凹凸は、寄ると圧縮ノイズ・ブロック状のむらに見える。きらめきはやめ、凹凸は細かい fbm にした
- 粒が卓に落ちて残ると、ごみに見える。卓に落ちた粒はすぐ消す
- 札を置く場所は、相手が勝つ局・取り札が多い局でも見る(見せる 1 局だけ見ていて、別の配りで取り札が帯のように散らばった)
- 役名の文字は、金のグラデーションと縁取りと光を重ねると広告のように見えた。筆の帯に 1 色の文字にした
- `file://` で開くページは ES モジュールと fetch が通らない。three.js は 1 本の普通のスクリプトにまとめる
- GLSL では `half` が予約語。MSAA を付けた描き先では、板のふちで uv が 0〜1 を超えることがあるので `clamp` してから使う
- **知らない AI に 3 回入れてもらって分かったこと**(ポーカーの手札・花札の神経衰弱・自作モンスターのカードバトル。3 回とも動いた):
  - 札の `y` は札の**中心**の高さ。立てた札を卓に置くときは、札の高さの半分だけ上げる(半分が卓に沈んだ)
  - クリックした札を `T.hovered` で決めると、札を出した直後の速いクリックで別の札になることがある(`T.hovered` は次のフレームで変わる)。クリックの瞬間に自分で当たり判定(three.js の Raycaster)をとると確か
  - `T.celebrate` の単位(`unit`)は数字の右に決まった間で描くので、「ダメージ」のような長い単位は数字に重なる。1〜2 字(「点」「文」)にする
  - 盤面に並べる(神経衰弱など)ときは、1 行を 1 つの手札にして `layoutHand` を `fan:0, arc:0, arcZ:0, pitch:0` で並べる。めくった札をホバーの動きから外すには `card.busy = true`、取った札は手札の一覧(`hand.list`)からも外す。札を消すときは先に一覧から外してから `card.remove()`
  - 配り直すときは、札の予約した動き(`card.queue`)を空にしてから配る(同じ札が続けて手札に入ると、戻す動きと配る動きが逆の順で動いた)

## 決まり

ブラウザのフロントだけで動く。実行時に外から何も読まない(書体はシステムのもの)。使うライブラリは three.js だけで、手元に写してライセンスの文も置く。お金のかかる道具は要らない。

## できたかの確かめ方

ブラウザで開いて、コンソールにエラーがないこと。卓と札が見え、手札にマウスをのせると札が持ち上がって傾き、虹色が動くこと。`T.celebrate` で札が並び、役名と得点が出て、元の場所に戻ること。画面が真っ黒・真っ白でないこと(WebGL が使えない環境では出ない)。
