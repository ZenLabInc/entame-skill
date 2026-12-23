---
name: pixel-character-maker
description: "Pixel Character Maker: pixel-art game characters and animations from words, no image model. Turn a phrase like 'straw-hat angler' into game-ready pixel art: a JRPG-style 4-direction walker and a side-view idle/run/jump/slash/hurt/die set. PNG, JSON and GIF output with automatic checks. No image model. 言葉からゲーム用のドット絵キャラと動きを、画像生成のモデルも費用も使わずに作る。「麦わら帽子の釣り人のドット絵を作って」「RPG の歩行グラを」「走る・斬るのスプライトシートを」「この絵をドット絵に直して」「地面のタイルを」と頼まれたときに使う。2 頭身の歩き 4 方向と、横から見た待機・走る・跳ぶ・斬る・ダメージ・倒れるを、透明 PNG・JSON・GIF で出し、色数・輪郭・がたつき・足の滑りを自分で点検する。依存なしの Node。Pixel-art game characters and animations from words, with no image model."
metadata:
  source: https://entame-skill.jp/s/pk9DCnkMOK  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** builds game-ready pixel-art characters from a phrase or a small spec, by assembling drawn parts on a skeleton. No image model, no API, no cost, no npm install (Node 18+). Two styles: a JRPG-style two-heads-tall walker (4 directions × 4 frames, 48×48 cells) and a side-view character about 3 heads tall (idle, run, jump, slash, hurt, die, 80×72 cells).
- **Fastest start:** `node reference/cli.js make --words "a fox-eared postman, not a shrine maiden" --out out/postfox` writes sprite sheets (transparent PNG), JSON atlases, a Godot `.tres`, a Tiled `.tsj`, a Unity slicing note, preview GIFs, and prints the check results. Then **look at the `_x4.png` yourself**.
- **Other commands:** `words "<phrase>"` (show the chosen parts), `parts` (list every part), `check <png> [json]` (pixel-art rule checks on any sheet), `dotify <png>` (turn a blurry picture into crisp pixel art), `tiles --theme meadow|snow|desert|night` (16px ground tiles), `node reference/test.js` (self-test).
- **In code:** `const PC = require('./reference/index.js')` → `PC.fromWords(text).spec`, `PC.makeSheet(spec, 'chibi' | 'tall')`, `PC.checkSheet(sheet)`, `PC.toAtlasJSON(sheet, 'x.png')`. The same files run in a browser (`globalThis.PixelChar`).
- **Engines:** the JSON is an Aseprite-style array with `meta.frameTags`. Loading in Phaser, Godot, Unity and Tiled is **not verified** (未確認) — only the file shapes are tested.

## これは何か / What this is

言葉か、短い指定(spec)から、ゲームでそのまま使えるドット絵のキャラを作る。絵は「部品の絵 + 骨組み + 影と輪郭の決まり」をコードで組み立てるので、何度作っても同じ結果になり、費用もかからない。

- **2 頭身(chibi)**:日本の RPG 風。歩き 4 方向(下・左・右・上)× 4 コマ。1 コマ 48×48、シート 192×192
- **横から見た 3 頭身(tall)**:待機 4・走る 6・跳ぶ 4・斬る 5・ダメージ 2・倒れる 5 コマ。1 コマ 80×72、シート 480×432。右向き(左は左右反転して使う)
- **部品**:種族 22(人・エルフ・狐・猫・兎・犬・狼・熊・狸・ねずみ・ロボット・河童・鬼・天狗・幽霊・骸骨・ゾンビ・悪魔・天使・竜・一つ目・宇宙人)、服 29、髪型 20、目 17、帽子 22、持ち物 23、小物 9、年代 3、肌 12 色・髪 15 色・服 25 色
- **ほかの道具**:点検(`check`)、自分の絵をドット絵に変える(`dotify`)、地面のタイル(`tiles`)

入っているファイル(全部 `reference/` の中、テキストだけ、依存なし):

| ファイル | 中身 |
|---|---|
| `cli.js` | コマンドの入口 |
| `index.js` | Node で全部を読み込む(`require` するのはこれ) |
| `core.js` | 色(色相をずらした 4 段の階調)、素材つきのマス目、自動の影と輪郭 |
| `head.js` `parts.js` | 頭・髪・目、服・種族・帽子・持ち物・小物の部品 |
| `chibi.js` `tall.js` | 2 つの体型の骨組みと動き |
| `sheet.js` | シートに並べる、色数をしぼる、JSON・Godot・Tiled・Unity の出力 |
| `check.js` | ドット絵の決まりの点検 |
| `words.js` | 言葉から部品を選ぶ |
| `dotify.js` | 絵をドット絵に変える |
| `tiles.js` | 地面のタイル |
| `png.js` `gif.js` | PNG の読み書き(Node)、GIF の書き出し |
| `player.html` | PNG と JSON を選ぶと再生するページ(ゲームへ組み込む最小の手本) |
| `test.js` | 自分を確かめる(わざと壊した絵が見つかることも) |

## 手順 / Steps

**EN: 1) turn the request into words or a spec, 2) run `make`, 3) read the check lines, 4) open the enlarged PNG and look, 5) fix the spec and repeat, 6) hand over PNG + JSON.**

1. **頼まれた内容を、言葉か spec にする。** 短い頼みはそのまま `--words` に渡す。細かい指定(色、持ち物、年代)があれば、まず `words` で当たりを見てから spec を直す

   ```sh
   node reference/cli.js words "狐の耳の巫女ではなく郵便屋"     # 選ばれた部品と、打ち消された言葉を見る
   node reference/cli.js parts                                   # 使える部品の名前の一覧
   ```

2. **作る。**

   ```sh
   node reference/cli.js make --words "麦わら帽子の釣り人" --out out/fisher --name fisher
   node reference/cli.js make --spec fisher.json --style tall --out out/fisher --scale 4
   ```

   `--style chibi|tall|both`(既定 both)、`--scale`(確認用の拡大。既定 4)、`--colors`(色数の上限。既定 32)。
   出るもの(`<name>_<style>` ごと):`.png`(透明のシート)、`.json`(場所の一覧)、`.tres`(Godot)、`.tsj`(Tiled)、`.unity.json`(Unity の切り方)、`_preview.gif`、`_x4.png`(見る用)、`.check.json`、それと `<name>.spec.json`

3. **点検の行を読む。** `OK` で始まれば通っている。`NG [check名]` があれば、下の「よくある失敗」を見て spec を直す。終了コードも 1 になる
4. **`_x4.png` と `_preview.gif` を自分の目で見る。** 点検は「決まりを破っていないか」しか見ない。「頼まれた人に見えるか」「隣のキャラと見分けが付くか」は目で見る
5. **直して、もう一度。** spec の 1 か所を変えて作り直す(1 回 0.1 秒ほど)
6. **渡す。** ゲームに入れるのは `.png` と `.json`。拡大は必ず整数倍・補間なし(CSS なら `image-rendering: pixelated`)

## 言葉から部品を選ぶ / Words to parts

**EN: `fromWords` finds known Japanese and English keywords (jobs, species, hats, hair, eyes, items, accessories, colors, age). "A, not B" / 「B ではなく A」 drops B. Anything not mentioned is filled by a random pick seeded from the text, so the same phrase always gives the same character.**

`PC.fromWords(text)` は `{ spec, matched, dropped, notes }` を返す。

- **仕事・役**(釣り人、郵便屋、巫女、侍、忍者、騎士、勇者、魔女、魔法使い、僧侶、農家、料理人、メイド、学生、商人、王様、姫、狩人、盗賊、海賊、鍛冶屋、整備士 …)は、服・帽子・持ち物をまとめて決める
- **種族**(狐、猫、ロボット、河童、鬼、幽霊 …)は耳・しっぽ・肌の色・顔を決める。「獣人」「けもの」を足すと顔も毛皮になる
- **細かい言葉は後から上書きする。** 「麦わら帽子の郵便屋」は、郵便屋の制帽を麦わら帽子に変える
- **色**は、すぐ後ろの言葉に付く。「赤い髪」「青い目」「緑の帽子」「紫の服」。後ろに何もなければ服の色
- **打ち消し**:「狐の耳の**巫女ではなく**郵便屋」→ 巫女を捨てる。英語は `not a …` `instead of …` `without …`
- **書いていない所**は、言葉から決まる乱数で埋める(同じ言葉 → 同じ見た目)
- 知っている言葉が 1 つもないと `notes` に書かれる。そのときは spec を自分で書く

**言葉で足りないときは、spec を直接書く。** そのほうが細かく合わせられる。

```json
{
  "id": "postfox",
  "species": "fox", "age": "adult",
  "hair": "bob", "hairColor": "orange",
  "eyes": "gentle", "eyeColor": "green", "skin": "light",
  "outfit": "postman", "hat": "cap", "weapon": "letter",
  "acc": ["bag", "scarf"],
  "colors": { "c1": "forest", "c2": "navy", "c3": "red", "hat": "forest" }
}
```

| 欄 | 入れるもの |
|---|---|
| `species` | 種族。書かなければ人 |
| `age` | `child`(小さい体)`adult` `elder`(白髪・まゆ・ひげ・前かがみ) |
| `hair` `hairColor` | 髪型の名前、色の名前か `#rrggbb` |
| `eyes` `eyeColor` | 目の形、色 |
| `skin` / `fur` | 肌の色。`fur` を書くと顔も毛皮(けもの)になる |
| `outfit` | 服の名前 |
| `hat` `weapon` | 帽子、手に持つ物(1 つずつ) |
| `acc` | 小物の並び:`scarf` `cape` `glasses` `mask` `bag` `basket` `backpack` `quiver` `swordback` |
| `beard` | `true` `mustache` `goatee` |
| `colors` | `c1`(服の主な色)`c2`(下半身)`c3`(差し色)`hat` `item` ほか素材の名前 |
| `outline` | `ink`(1 色の線。既定)か `tinted`(隣の色の濃い線) |

## コードから使う / API

**EN: everything hangs off one object (`PixelChar` in the browser, `require('./reference/index.js')` in Node). Images are plain `{w, h, data: Uint8ClampedArray}` RGBA.**

```js
const PC = require('./reference/index.js'), png = require('./reference/png.js');

const { spec } = PC.fromWords('麦わら帽子の釣り人');        // か、spec を自分で書く
const sheet = PC.makeSheet(spec, 'tall');                   // 'chibi' | 'tall'
// sheet = { image, cell:{w,h}, cols, rows, frames:[{name, anim, x, y, w, h}],
//           anims:{ run:{fps, loop, frames:[名前], speed} ... }, pivot:{x,y}(0〜1), palette }
const result = PC.checkSheet(sheet);                        // { ok, errors:[{check, anim, frame, msg}], stats }
png.writePNG('fisher_tall.png', sheet.image);
require('fs').writeFileSync('fisher_tall.json', JSON.stringify(PC.toAtlasJSON(sheet, 'fisher_tall.png')));
```

| 関数 | 役目 |
|---|---|
| `fromWords(text, base?)` | 言葉 → spec |
| `makeSheet(spec, style, {colors})` | スプライトシート。色が多いときは近い色をまとめて上限(既定 32)に収める |
| `drawChibi(spec, dir, frame)` / `drawTall(spec, anim, frame)` | 1 コマだけ描く。`.toImage(PC.buildPalette(PC.normalize(spec).colors))` で絵にする |
| `checkSheet(sheet, limits?)` / `checkImage(image)` | 点検 |
| `sheetFromAtlas(image, json)` | PNG + JSON から点検用のシートに戻す(ほかの道具で作ったシートも点検できる) |
| `toAtlasJSON` `toGodotTres` `toTiledTSJ` `toUnityNote` | 出力 |
| `previewAll(sheet, {scale})` + `encodeGIF(frames, delays)` | 試し見の GIF |
| `dotify(image, opt)` | 絵をドット絵に変える |
| `makeTiles(theme)` `tilesToTSJ` `sampleMap` `mapToTMJ` `renderMap` | 地面のタイル |
| `scaleImage(image, k)` `cropImage` `blitImage` `flipImage` | 絵の小道具(拡大は整数倍) |

ブラウザでは `core, head, parts, chibi, tall, sheet, check, words, dotify, tiles, gif` の順に `<script>` で読み、`PixelChar.makeSheet(...)` の `image` を `new ImageData(image.data, image.w, image.h)` で canvas に置く。

**ゲームでの使い方の要点 / Using the sheet in a game**

- **足元の点(pivot)**を地面に合わせる。2 頭身は (0.5, 47/48)、3 頭身は (34.5/80, 69/72)。JSON の `meta.pivot` に入っている
- **走るときは、1 コマにつき `speed` px(既定 4px、10fps なので毎秒 40px)進める。** これより速くても遅くても足が滑る。速さを変えたいときは fps も同じ割合で変える
- くり返す動きは `loop: true`(待機・走る・歩き)。跳ぶ・斬る・ダメージ・倒れるは 1 回だけ再生する
- 左向きは左右反転。反転の軸は pivot の x
- 斬る動きの 3 コマ目(`slash_2`)が当たりのコマ

**エンジンごとの読み込み(どれも未確認 / not verified in the engine):**

- **Phaser 3**(未確認):`this.load.atlas('hero', 'hero_tall.png', 'hero_tall.json')`、コマの名前は `run_0` など。`this.anims.create({ key: 'run', frames: this.anims.generateFrameNames('hero', { prefix: 'run_', end: 5 }), frameRate: 10, repeat: -1 })`。設定に `pixelArt: true`
- **Godot 4**(未確認):`.png` と `.tres` を同じフォルダに置き、`AnimatedSprite2D` の Sprite Frames に `.tres` を入れる。テクスチャの Filter は Nearest
- **Unity**(未確認):`.unity.json` の `note` のとおりに取り込み設定をして、Sprite Editor で Grid By Cell Size(80×72 か 48×48)に切る。pivot は下からの値に直してある
- **Tiled**(未確認):`.tsj` をタイルセットとして開く。動きはタイルのアニメーションに入っている。地面は `tiles` が出す `ground_<theme>.tsj` と `sample_<theme>.tmj`
- **素の canvas**:`reference/player.html` がそのまま手本(これはヘッドレスの Chrome で動かして確かめた)

## 守っているドット絵の決まり / Pixel-art rules built in

**EN: limited palette with hue-shifted ramps, one light direction, 1px outline, no soft alpha, no stray pixels, stable frames, feet that do not slide. `check` measures each of them.**

描くときに守っていること:

- **色**:素材ごとに 4 段(線・影・基本・光)。影は青紫へ、光は黄色へ色相をずらし、彩度も変える(同じ色を暗くするだけにしない)。シート全体で 32 色以下
- **光は左上から 1 つ。** 右と下のふちが影、上にある部品の下に落ち影、同じ素材が重なる所は境の線
- **輪郭**:外側に 1px。半透明は使わない(透明か不透明だけ)
- **骨組み**:3 頭身の脚は、足先の位置から逆算(IK)。走りの着地している足は、1 コマにちょうど 4px ずつ後ろへ動く

点検(`check`)が測ること。既定の上限は `PC.CHECK_LIMITS`:

| check | 見るもの | 上限 |
|---|---|---|
| `colors` | シート全体の色数 | 32 |
| `alpha` | 半透明の点(にじみ) | 0 |
| `orphans` | 孤立した点(まわりに同じ色がなく、6 つ以上が別の 1 色) | 1 コマ 8 |
| `islands` | 体から離れた 2 点以下のかたまり | 0 |
| `jaggies` | 輪郭の 1 点だけの出っぱり・へこみ ÷ 輪郭の長さ | 0.2 |
| `clip` `empty` | コマの端に触れている、空のコマ | 0 |
| `wobble` | くり返す動きの、隣のコマとの重心の横ずれ・頭の高さ・面積の変化 | 2px・3px・30% |
| `ground` | くり返す動きの、足元の高さがコマで違う | 0 |
| `flicker` | くり返す動きで、1 コマにしか出ない色 | 4 色 |
| `footslide` | `speed` のある動きで、着地した足が 1 コマに動く量と `speed` の差 | 1px |

自分で描いたシートや、ほかの道具で作ったシートも点検できる:

```sh
node reference/cli.js check hero.png hero.json                 # このスキルの JSON か Aseprite の JSON
node reference/cli.js check hero.png hero.json --speed 4 --anim run   # 足の滑りを見る動きと速さを指定
node reference/cli.js check sheet.png --cell 32x32             # JSON がないとき:1 段を 1 つの動きとして見る
```

## 自分の絵をドット絵に変える / Picture to pixel art

**EN: `dotify` finds the real pixel size of an upscaled or AI-made "pixel-art-looking" picture, takes the dominant color of each cell (no averaging), limits the palette, removes soft alpha, cleans stray pixels, and can add an outline.**

```sh
node reference/cli.js dotify my.png --out out/my_dot.png                 # 1 ドットの大きさを自動で見つける
node reference/cli.js dotify photo.png --height 48 --colors 16 --outline # 高さ 48px・16 色・輪郭つき
node reference/cli.js dotify my.png --grid 8 --palette "#2b2233,#f6c9a0,#d9463e"   # 1 ドット 8px、色を指定
```

- `--grid auto|数`:もとの絵の 1 ドットの大きさ(px)。`auto` は色の変わり目の周期から見つける。見つからなければ `--height`(既定 48)で縮める
- `--height`:できあがりの高さ(px)。写真やなめらかな絵はこちら
- `--colors`(既定 16)、`--palette`(色をそろえる)、`--outline`(色か、付けるだけ)、`--keepbg`(背景を消さない)、`--noclean`
- 四すみが同じ色の単色の背景は、自動で透明にする
- 入力は PNG。JPEG などは先に PNG にする(例 `ffmpeg -i in.jpg in.png`)
- **できること・できないこと**:にじんだドット絵・拡大されたドット絵を元に戻すのは得意。写真やアニメ絵を縮めたものは「色数の少ない小さな絵」にはなるが、手で打ったドット絵の質にはならない。動きのコマは作らない

## 地面のタイル / Ground tiles

```sh
node reference/cli.js tiles --theme meadow --out out/tiles     # meadow | snow | desert | night
```

16×16 のタイルが 8 列 × 3 段(24 枚、128×48)。名前は `ground_<theme>.json` の `names`:

- 1・2 段目(横から見た地形):`top_left top top_right`(草の付いた上の段)、`left fill right`(中の土)、`platform_left platform platform_right`(うすい足場)、`block`(1 マスの足場)、`stone`、`crate`、飾りの `tuft flower rock sign`
- 3 段目(上から見た地面):`td_grass td_grass2 td_path td_water td_stone td_bush td_flowers td_path_edge`
- `sample_<theme>.tmj` は横から見た 1 画面ぶんの見本の地形(Tiled の地図。未確認)

## 部品の足し方 / Adding parts

**EN: parts are plain table entries. Add a keyword, a color, an outfit, a hat or an item without touching the skeleton. After adding, run `node reference/test.js` and look at the enlarged sheet.**

- **言葉を足す**(`words.js` の `DICT`):`{ g: 'job', k: ['花屋', 'florist'], set: { outfit: 'maid', hat: 'flower', acc: ['basket'] } }`。`g` が同じものは 1 つだけ選ばれる
- **色を足す**(`parts.js` の `COLORS` `HAIRC` `SKIN`):名前と `#rrggbb`。階調(線・影・光)は自動で作られる
- **服を足す**(`parts.js` の `OUTFITS`):既存の行をまねる。`top`(上半身の素材)、`sleeve`(`long` `short` `none` `wide`)、`front`(`buttons` `bib` `wrap` `tie` `apron` …)、`bottom`(`pants` `shorts` `skirt` `long` `hakama`)、`bmat`、`belt`、`shoes`、`colors`(既定の色)。骨組みには触らない
- **種族を足す**(`SPECIES`):`{ ears: 'cat', tail: 'cat', skin: 'green', eyes: 'glow', outfit: 'tunic' }` のように、あるものだけ書く
- **帽子を足す**:`PC.HATS.name = { hidesHair: 1, draw(g, back, spec, view) { g.begin('hat', { rim: 1 }); g.rows(0, -3, [[4, 11], [2, 13]], 'hat'); } }`。座標は頭の左上が (0,0)、頭は幅 16・高さ 14。`view` は `front` `side` `back`。`hidesHair: 'all'` は髪を全部かくす
- **持ち物を足す**:`PC.ITEMS.name = { kind: 'slash', len: 13, draw({ g, R, L }) { L(3, 0, 13, 0, 'metal', 2, 2); } }`。手が原点、先へ向かう方向が +x。`L(x0, y0, x1, y1, 素材, 明るさ, 太さ)` が向きに合わせて回して描く。`kind` は `slash`(斬った跡が出る)`thrust` `cast`(振り上げて光る)`shoot` `tool`
- **描く道具**(`Grid`):`g.begin(部品名, {rim, edge, flat, nocast})` で部品を始め、`g.px` `g.rect` `g.hline` `g.vline` `g.rows` `g.line` `g.ell` `g.art(x, y, ['.KK.', 'KKKK'], { K: ['hair', 2] })` で置く。明るさは 0 線・1 影・2 基本・3 光。影と輪郭は最後に自動で付くので、基本の色(2)で形だけ置けばよい
- **素材の名前**:`skin hair eye c1 c2 c3 hat metal leather wood gold white red fx ink item`

## 確かめ方 / How to verify

**EN: run the self-test, read the check output, and always look at an enlarged sheet with your own eyes.**

1. `node reference/test.js` → `OK  60 checks passed`。良い絵が通ることと、わざと壊した絵(にじみ、色のごみ、輪郭のがたつき、浮いた点、コマを 3px ずらす、2px 持ち上げる、速さの書きまちがい、色の増やしすぎ、端で切れる、空のコマ)がそれぞれの点検で見つかることを確かめる
2. `make` の出力が全部 `OK` で、`run` の `footSlide=0px`
3. `_x4.png` を開いて見る:顔が読めるか、持ち物が顔を隠していないか、頼まれた特徴(帽子、耳、色)が小さくても分かるか
4. `_preview.gif` か `player.html` で動かして見る:頭が上下にがたつかないか、走りの足が地面をつかんでいるか
5. 何人も作ったら、横に並べて見る。色と形(帽子・髪・持ち物)が人ごとに違うか

## 合格の条件 / Acceptance

1. 頼まれた特徴(仕事・種族・帽子・持ち物・色)が、等倍の大きさでも見て分かる。 / The requested traits (job, species, hat, item, colors) are recognizable even at 1× size.
2. 何人か並べたとき、全員がひと目で違う人だと分かる(色と輪郭の形が違う)。 / Side by side, every character reads as a different person at a glance (different colors and silhouettes).
3. シートは透明の背景で、半透明の点が 0、色数が 32 以下。 / The sheet has a transparent background, zero semi-transparent pixels, and 32 colors or fewer.
4. 点検の結果がすべて OK(孤立した点・浮いた点・輪郭のがたつき・端切れ・コマのがたつき・足元の高さ・色のちらつき)。 / Every check passes (orphans, stray pixels, jaggies, clipping, frame wobble, ground line, color flicker).
5. 走る動きで、着地している足が地面に対して 1px より多く滑らない。 / In the run cycle the planted foot slides no more than 1px against the ground.
6. くり返す動き(待機・歩き・走る)は、最後のコマから最初のコマへつないでも飛ばない。 / Looping animations (idle, walk, run) show no jump from the last frame back to the first.
7. 2 頭身は 4 方向 × 4 コマ、3 頭身は待機・走る・跳ぶ・斬る・ダメージ・倒れるが全部そろい、どのコマも空でない。 / The chibi sheet has 4 directions × 4 frames; the side-view sheet has idle, run, jump, slash, hurt and die, with no empty frame.
8. JSON のコマの場所が絵の中に収まり、動きの名前・コマの順・速さ・足元の点が書かれている。 / Every frame rect in the JSON lies inside the image, and animation names, frame order, speed and the foot pivot are present.
9. 絵をドット絵に変えた結果は、指定の色数以下で、半透明の点が 0、拡大しても境目がにじんでいない。 / A converted picture has no more colors than requested, zero semi-transparent pixels, and crisp edges when enlarged.
10. 既存の作品のキャラ・名前・絵に似せていない。 / Nothing imitates an existing work's characters, names or art.

## よくある失敗 / Common pitfalls

- **拡大がにじむ。** ブラウザやエンジンの既定は補間あり。`image-rendering: pixelated`、`imageSmoothingEnabled = false`、Phaser は `pixelArt: true`、Godot は Filter Nearest、Unity は Filter Mode Point・圧縮なし。拡大は整数倍だけ / Scale by whole numbers with no filtering.
- **足が滑る。** 走りは 1 コマ 4px。移動の速さだけを変えると滑る。fps と一緒に変える / Change fps together with speed.
- **色が言葉と違う。** 仕事の服には既定の色がある。`colors.c1` などで上書きする。「赤い騎士」のように色の後ろに部品の言葉がないと、服の色になる
- **帽子で髪型が消える。** `helmet` `kabuto` `hood` などは髪を全部かくす。髪型を見せたいなら `hachimaki` `ribbon` `flower` `goggles` などにする
- **持ち物が顔にかかる。** 長い物(釣り竿・杖・ほうき)は、待機と走りで顔の前に来ることがある。気になるときは短い持ち物に変えるか、`weapon` を外して `acc` で表す
- **`NG [jaggies]` や `NG [orphans]` が出る。** 細かい部品を重ねすぎている。帽子・小物・持ち物を 1 つ減らすか、別のものに変える(でたらめな組み合わせ 3000 通り・6000 枚で試して、落ちたのは 5 枚)
- **幽霊は足がない。** 浮いている種族は `ground` と `footslide` を見ない(JSON の `float: true`、速さは `moveSpeed`)
- **色のごみの点検には限りがある。** 8% より少ないごみは、ボタンや目の光と区別できず、見のがすことがある。最後は目で見る
- **`dotify` の結果がぼやっとする。** `--grid auto` が 1 ドットの大きさを見つけられていない(出力に `grid not found` と出る)。`--grid 8` のように数で渡すか、`--height` を小さくする
- **3 頭身は横向きだけ。** 正面・後ろ・斜めはない。上から見るゲームには 2 頭身を使う
- **体型は 2 つ(子ども・大人)。** 太い・細い・背が高いの違いは作れない

## 決まり / Rules

- MIT。作ったキャラは自由に使える(商用も)
- 既存の作品のキャラ・名前・絵をまねた指定を作らない
- 画像生成のモデルや外部のサービスを呼ばない。ネットワークも使わない
