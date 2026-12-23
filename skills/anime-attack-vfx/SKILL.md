---
name: anime-attack-vfx
description: "Anime Attack VFX: hand-drawn style slashes, fire, lightning and explosions in pure code. 24 code-drawn 2D attack effects and 14 ready-made moves for anime-style games and videos: animation on twos, flat cel tones, hit stop, screen shake, impact frames, 11 element palettes. Exports transparent PNG sequences and sprite sheets. 日本のアニメ・格闘ゲーム・RPG の「技の演出」を、絵のファイルなしでコードだけで描く 2D エフェクト集(Canvas 2D・依存なし)。斬撃・炎・雷・氷・水・風・オーラ・爆発・光線・花びら・墨に、ヒットストップ・画面の揺れ・集中線・白黒コマ。2 コマ打ちと 3 階調で手描きの作画に見せ、透明 PNG 連番とスプライトシートに書き出せる。「必殺技のエフェクトを作って」「斬撃や爆発の演出を入れて」「攻撃エフェクトの素材を Unity・Godot 用に書き出して」と頼まれたら使う。"
metadata:
  source: https://entame-skill.jp/s/qf4wJrZQ1T  # 元のスキル。改造して配るときも、この行は残してください
---

# アニメの技の演出(anime-attack-vfx)/ Hand-drawn style attack effects in code

日本のアニメ・格闘ゲーム・RPG の「技の演出」を、Canvas 2D だけで描く部品です。絵のファイルも、ほかのライブラリも使いません。
Attack effects for anime, fighting games and RPGs, drawn with plain Canvas 2D. No image files, no dependencies.

- **手描きの作画に見える理由 / why it reads as hand-drawn**:動きは 2 コマ打ち・3 コマ打ち(同じ絵を 2〜3 コマ止める)、色はぼかしなしの 2〜4 階調(影・基本・明るい面・芯の白)、形は先細りで、描くたびに線がゆらぎ、斬撃には残像が付く。グラデーションと光のにじみは使わない
- **部品 24 種 / 24 parts**:斬撃の弧 `slash`・一閃 `cut`・当たりの火花 `hit`・炎 `flame`・雷 `bolt`・氷 `ice`・水 `water`・風 `wind`・竜巻 `tornado`・オーラ `aura`・溜め `charge`・爆発 `explosion`・煙 `smoke`・衝撃波 `shockwave`・光線 `beam`・花びら `petals`・墨の筆 `ink`・墨のしぶき `inksplat`・集中線 `lines`・スピード線 `speedlines`・白い光 `flash`・画面の揺れ `shake`・ヒットストップ `hitstop`・白黒コマ `impact`
- **技 14 種 / 14 ready-made moves**(部品をデータで組んだもの):`slash` 一文字斬り・`iai` 居合一閃・`flurry` 乱れ斬り・`pillar` 炎柱・`thunder` 落雷・`icelance` 氷槍・`geyser` 水柱・`whirl` 旋風・`beam` 気光砲・`blast` 大爆発・`sakura` 桜花乱舞・`sumi` 墨一文字・`awaken` 覚醒・`punch` 正拳突き
- **属性 11 色 / 11 element palettes**:`plain` `fire` `thunder` `ice` `water` `wind` `light` `dark` `earth` `sakura` `sumi`。どの部品・技にも掛けられる(氷の斬撃、闇の爆発など)
- 乱数の種で同じ絵を再現できる。透明の PNG 連番(24fps)とスプライトシート+JSON に書き出せる(Unity・Godot・Phaser・動画編集)
- 60fps の負荷の点検と、書き出しの抜けの点検が付いている

ファイル / files(このスキルのフォルダ):

| ファイル | 中身 |
|---|---|
| `reference/anime-vfx.js` | 部品の本体(約 88KB、そのまま写す)。`window.AnimeVFX` |
| `reference/example-minimal.html` | いちばん小さい使い方(タップした所に技が出る) |
| `reference/exporter.html` | 書き出しのページ(画面でも URL でも指定できる) |
| `reference/check.html` | 全部の部品と技の、負荷・書き出し・再現の点検 |

## AI の仕事(入れ方)/ How to add it

1. `reference/anime-vfx.js` を作業フォルダに写し、`<script src="anime-vfx.js"></script>` で読む。Copy `anime-vfx.js` next to your page and load it with a script tag.
2. ゲームやページがまだないときは `reference/example-minimal.html` を `index.html` として写して始める。Start from `example-minimal.html` if there is no page yet.
3. 舞台を 1 つ作り、毎フレーム `update` → 自分の絵 → `render` の順に呼ぶ。Create one stage; each frame call `update`, draw your scene, then `render`.

```js
const vfx = AnimeVFX.create({ width: 1280, height: 720, seed: 7, step: 2 });   // step = コマ打ち(1・2・3)

// 1 行で呼ぶ / one line
vfx.play('slash', { x: 640, y: 360, dir: 20, element: 'fire', power: 1 });

// 技(組み合わせ)を撃つ / fire a move (a combination)
vfx.playMove('iai', { from: { x: 300, y: 420 }, to: { x: 900, y: 420 }, element: 'ice', power: 1.2 });

// 技の中の合図を受ける(ダメージを与える瞬間)/ events inside a move, e.g. the moment damage lands
vfx.onEvent = (type, d) => { if (type === 'hit') enemy.hp -= 10; };

function frame(ts) {
  vfx.update(dt);                       // dt は秒 / seconds
  if (!vfx.screen.frozen) updateGame(dt);   // ヒットストップ中は自分のゲームも止める / freeze your game during hit stop
  vfx.shaken(ctx, () => {               // 画面の揺れを掛けて描く / draws with the screen shake applied
    drawBackground(); drawCharacters();
    vfx.render(ctx);                    // 技を上に描く / effects on top
  });
  requestAnimationFrame(frame);
}
```

4. キャラの後ろにも描きたいとき(オーラ、白黒コマの地)は 2 回に分ける。To draw behind characters too (aura, impact-frame background), split the call:

```js
drawBackground();
vfx.render(ctx, 'back');                // キャラの後ろ / behind characters
drawCharacters(vfx.screen.impact);      // 0 = 普通、1 = 白地(キャラは黒い影)、2 = 黒地(キャラは白い影)
vfx.render(ctx, 'front');               // キャラの前 / in front
```

`render(ctx)` を 1 回だけ呼ぶ形では、白黒コマの間、すでに描いてある絵の色が抜け、黒地のコマでは暗く沈み、白地のコマでは白く飛んで、その上に技が真っ白・真っ黒で出る(`impactScene: 'filter'`。キャラは薄い灰色で残る)。**キャラを影絵にした本物の白黒コマにするには 2 回に分ける**:地が白か黒で塗られるので、キャラを自分で 1 色の影絵にして描く(見本のページがこの形)。`impactScene: 'none'` で下の絵に触らない。

5. canvas を高精細にするときは、自分で `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` を掛けてから描く。座標は論理ピクセルのまま。

## 部品の指定 / Options for `play(name, opts)`

どの部品にも共通 / common to all:

| 名前 | 意味 |
|---|---|
| `x`, `y` | 出す場所(論理ピクセル)。炎・氷・水・竜巻・オーラ・雷は**足もと(地面)**、ほかは中心 |
| `dir` | 向き。度で、0 = 右、90 = 下、-90 = 上(斬撃は弧がふくらむ向き、光線は進む向き) |
| `element` | 属性の名前か、`{ dark, main, light, core }` の色 |
| `power` | 強さ(既定 1)。大きさ・揺れ・花びらの数に効く |
| `scale` | 大きさだけを変える倍率 |
| `step` | この部品だけコマ打ちを変える(1・2・3) |
| `seed` | 乱数の種。同じ種なら同じ絵 |
| `dur` | 長さ(コマ = 1/24 秒)。`delay` で始まりを遅らせる |
| `loop: true` | 止めるまで続ける(オーラ・炎・竜巻・光線向き)。戻り値の `.stop()` で消える |

部品ごと / per part:`slash`・`ink`: `r`(半径)`span`(弧の度数)`flip`(-1 で逆に振る)/ `cut`: `len` / `hit`: `r` / `flame`: `w` `h` `lean` / `bolt`: `len` `w` `from: {x, y}` / `ice`: `len` `count` / `water`: `h` / `tornado`: `h` / `aura`: `rx` `ry` / `charge`・`explosion`・`smoke`・`inksplat`: `r` / `shockwave`: `r` `tilt`(1 = 正面の円、0.3 = 地面の輪)/ `beam`: `len` `w` `hold`(太いままのコマ数)/ `petals`: `count` `r` / `lines`: `r`(中の空き)`count` `color` / `speedlines`: `count` `gap` `color` / `flash`: `alpha` `color` / `shake`: `amp` `axis` / `hitstop`: `dur`(コマ)/ `impact`: `pattern`(`[2, 1]` = 黒地 → 白地)`hold`(1 枚のコマ数)

画面の演出(`lines` `speedlines` `flash` `shake` `hitstop` `impact`)は実時間で進み、ヒットストップ中も動く。ほかの部品はヒットストップの間止まる。Screen effects run on the real clock; everything else freezes during hit stop.

`vfx.screen` に今の状態が入る:`shakeX` `shakeY`(揺れ)・`impact`(0/1/2)・`flash`(0〜1)・`frozen`(止めの最中)。`vfx.busy()` は再生中か、`vfx.clear()` は全部消す、`vfx.stats()` は描画時間。

## 技をデータで作る / Define a move as data

```js
AnimeVFX.defineMove('hyouzan', {
  ja: '氷斬', en: 'Frost Slash', element: 'ice',
  tracks: [                                             // t はコマ(1/24 秒)/ t is in koma (1/24 s)
    { t: 0,  fx: 'charge', at: 'from', dur: 12, r: 120 },   // 撃つ側で溜める
    { t: 12, fx: 'slash',  at: 'to', dir: 20, r: 190 },     // 的に斬撃
    { t: 14, event: 'hit' },                                // onEvent('hit') が届く
    { t: 14, fx: 'impact', pattern: [2, 1], hold: 2 },      // 白黒コマ
    { t: 14, fx: 'hitstop', dur: 6 },                       // 6 コマ止める(このあとの t は止めの分だけ後ろへずれる)
    { t: 14, fx: 'shake', amp: 14 },
    { t: 14, fx: 'ice', at: 'toFoot', len: 220 },
    { t: 16, fx: 'shockwave', at: 'to', pw: 0.8 }
  ]
});
vfx.playMove('hyouzan', { from: hero, to: enemy, power: 1 });
```

- `at`:`'to'`(的の中心)・`'from'`(撃つ側)・`'mid'`・`'screen'`・`'toFoot'`・`'fromFoot'`(足もと。中心から `foot` ピクセル下。既定 70、`playMove` の `foot` で変える)。`dx` `dy` でずらす
- `dir` は撃つ側が左にいる向きで書く。撃つ側が右にいると自動で左右が反転する。`dir: 'aim'` は的の方向、`len: 'aim'` は的までの長さ
- `pw` はその部品だけの強さの倍率、`element` はその部品だけの属性
- `playMove(move, { from, to, element, power, step, seed, foot, skip })`。`skip: { hitstop: true, impact: true }` のように書くと、その部品を飛ばす(演出を弱める設定に使う)
- 既製の技の中身は `AnimeVFX.moves.iai.tracks` で読める。手本にして書き換える

間の取り方の目安 / timing guide:溜め 10〜16 コマ → 攻撃 → 2 コマ後に当たり(`event`・`hit`・`hitstop` 4〜8 コマ・`shake`・強い技だけ `impact`)→ 1〜2 コマ後に余韻(`shockwave`・`smoke`・`petals`)。弱い技にヒットストップと白黒コマを付けすぎない(全部の技が同じ重さに見える)。

## 自分の部品・属性を足す / Add your own part or element

```js
AnimeVFX.defineElement('poison', { dark: '#3b5d1e', main: '#8fc93a', light: '#d9f27a', core: '#fbffe6', ja: '毒', en: 'Poison' });

const U = AnimeVFX.util;
AnimeVFX.register('claw', { dur: 10, draw(E) {          // E.p = 進み具合 0〜1(コマ打ちで段になる)
  const c = E.c, P = E.pal, rs = E.rs();                // E.rs() = 毎コマ同じ乱数(形の骨組み)、E.rb() = 描くたびに変わる乱数(線のゆらぎ)
  c.rotate(E.dir);
  for (let i = -1; i <= 1; i++) {
    const w = 14 * Math.pow(Math.sin(Math.PI * E.p), 2), len = 220 * U.eo(E.p / 0.3), y = i * 34 + rs.pm(6);
    const spine = [[-len / 2, y - 20], [0, y], [len / 2, y + 26]];
    U.fillPts(c, U.ribbon(spine, u => w * Math.sin(Math.PI * u)), P.dark, true);          // 影
    U.fillPts(c, U.ribbon(spine, u => w * 0.6 * Math.sin(Math.PI * u)), P.main, true);    // 基本
    U.fillPts(c, U.ribbon(spine, u => w * 0.25 * Math.sin(Math.PI * u)), P.core, true);   // 芯の白
  }
} });
```

- 描く原点は `(x, y)` で、`scale` と `power` は掛け済み。色は必ず `E.pal`(`dark` `main` `light` `core`、煙は `s1` `s2` `s3`)から取る(白黒コマと属性の切り替えが効く)
- 道具:`U.ribbon`(先細りの帯)・`U.crescent`(弧の帯)・`U.star`(とげ)・`U.sliver`(細いかけら)・`U.lump`(でこぼこの丸)・`U.flameBlob`(炎の形)・`U.erode`(穴で食い破る)・`U.pathSmooth`(同じ点を 2 回続けると尖る)・`U.eo` `U.ei` `U.back`(緩急)
- **`Math.random()` を使わない**(同じ種で同じ絵にならず、書き出しが 2 回目の描画とずれる)。`E.rs()` と `E.rb()` を使う
- `E.rs()` の値は、毎コマ同じ順で同じ回数だけ取る。`if` の中で取ると、途中から形が変わる

## 書き出し / Export(透明 PNG 連番・スプライトシート)

ブラウザの中で動く(Node だけでは canvas がないので動かない)。Runs in a browser, or in headless Chrome.

- **画面で / by hand**:`reference/exporter.html` を開き、部品か技・属性・種・コマ打ちを選んで「書き出す」。ZIP が保存される
- **URL で / by URL**:`exporter.html?move=iai&element=fire&seed=7&step=2&scale=1&auto=download`(部品は `fx=slash`、追加の指定は `opts={"r":200}`)。`auto=1` は保存せずに点検だけして、結果を `window.__VFX_EXPORT__` に入れる
- **コードで / in code**:

```js
const res = AnimeVFX.renderFrames({ fx: 'explosion', r: 170 }, { seed: 7, step: 2, element: 'fire', scale: 1 });
// 技なら:AnimeVFX.renderFrames({ move: 'iai' }, { seed: 7, width: 1900, height: 1500, from: { x: 600, y: 900 }, to: { x: 1180, y: 900 } })
const zip = await AnimeVFX.exportZip(res);      // { blob, files, meta, atlas, sheet, check }
if (zip.check.ok) AnimeVFX.download(zip.blob, res.name + '_vfx.zip');
else console.log(zip.check.issues);             // [{ level, code, ja, en }]
```

ZIP の中身 / inside the ZIP:

| ファイル | 使い道 |
|---|---|
| `NAME/seq/NAME_0000.png …` | 透明 PNG の連番、24fps(止めのコマは同じ絵が続く)。動画編集に |
| `NAME/sheet/NAME_sheet.png` | スプライトシート。同じ大きさのマスに、絵 1 枚ずつ(同じ絵の続きは 1 マスにまとめる) |
| `NAME/sheet/NAME_sheet.json` | マスの大きさ `frame`・列と行 `sheet`・原点の位置 `anchor`・絵ごとの長さ `frames[i].duration`(コマ)・24fps での並び `sequence`・合図 `events`・揺れや白黒コマの時刻 `screen` |
| `NAME/sheet/NAME_atlas.json` | Phaser 用(TexturePacker の JSON Hash) |

- 絵は、描かれた範囲だけに自動で切り出される。`anchor` が、マスの中での原点 `(x, y)` の位置
- 既定では、揺れ・白い光・白黒コマ・集中線は**入らない**(素材として使うため)。時刻は JSON の `screen` に入るので、ゲーム側で再現する。動画に重ねる用に全部入れたいときは `{ screen: 'overlay' }`(枠いっぱいのコマになり、切り出さない)
- 大きさ:部品は 1024×1024、技は 1280×720 の枠に描く。**切れる(`clipped`)ときは `width` `height` を広げ、`from` `to` を枠の中ほどに置く**。`scale` で解像度を上げ下げする
- Unity:シートを Sprite Mode = Multiple、Grid By Cell Size(`cellW`×`cellH`)で切る。Alpha Is Transparency を入れる。Pivot は `anchor` ÷ マスの大きさ(y は上下が逆)
- Godot:`Sprite2D` の `hframes` = 列、`vframes` = 行。絵ごとの長さは `duration ÷ 24` 秒
- Phaser:`this.load.atlas('fx', 'NAME_sheet.png', 'NAME_atlas.json')`
- 動画 / video:`ffmpeg -framerate 24 -i seq/NAME_%04d.png -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le NAME.mov`(WebM なら `-c:v libvpx-vp9 -pix_fmt yuva420p`)

## 点検 / Checks

**書き出しの抜けの点検 / export check**(`exportZip` の `check`、または `AnimeVFX.checkExport(res)`):

| code | 意味 | 直し方 |
|---|---|---|
| `clipped` | 絵が枠の端に届いて切れている | `width` `height` を広げる、`len` `r` `scale` を小さくする |
| `opaque` | 背景が抜けていない(全面が不透明) | 部品の中で全面を塗っていないか見る |
| `empty` | 何も描かれていない | 名前・`dur`・座標を見る |
| `truncated` | 長すぎて途中で切れた(既定 240 コマ) | `maxKoma` を上げる。`loop` の部品は `dur` を決める |
| `missing` `sequence` `count` | 連番の欠け・コマ数の食い違い | 書き出しをやり直す |
| `png` `alpha` `cell` | PNG が壊れている・透明の情報がない・大きさが不ぞろい | 同上 |
| `sheetSize` | シートが 4096px を超える(注意)/ 8192px を超える(誤り) | `scale` を下げる、技を部品ごとに分けて書き出す |
| `tail` | 最後のコマに絵が大きく残っている(注意) | 消え方を足すか `dur` を延ばす |
| `gap` | 途中に空のコマが 6 コマ以上続く(注意) | 部品の `t` を見る |

**60fps の負荷の点検 / load check**:`AnimeVFX.bench({ move: 'blast' }, { frames: 180, width: 1280, height: 720, dpr: 2 })` が `{ avgMs, p95Ms, maxMs, ok }` を返す。1 フレームの描画が 4ms(`budgetMs`)以内なら `ok`。CPU で描いて測るので、GPU で描く実際の画面より遅い側の数字になる。動いているゲームの中では `vfx.stats()` が実際の描画時間(`avgMs` `maxMs` `overBudget`)を返す。

**全部まとめて / everything at once**:`reference/check.html` を開くと、全部の部品と技について、負荷・書き出し・「同じ種で同じ絵になるか」を表にする。結果は `window.__VFX_CHECK__`(`{ ok, failed, results }`)に入るので、ヘッドレスのブラウザから読める。自分の部品や技を足したら、このページで確かめる(`?only=claw,hyouzan` で絞れる)。

## 合格の条件 / Acceptance

1. ページを開いて技を撃つと、最初から最後まで再生され、終わると画面に何も残らない。コンソールに誤りが 1 つも出ない。/ A move plays from start to finish, leaves nothing on screen, and the console shows no errors.
2. 1 コマずつ止めて見ると、同じ絵が 2 コマ(3 コマ打ちなら 3 コマ)続き、絵が替わるたびに形がゆらぐ。色はぼかしのない 2〜4 階調で、形の先が尖っている。/ Stepping frame by frame, each drawing is held for 2 (or 3) frames, the shape changes on every new drawing, colors are 2–4 flat tones with no blur, and shapes taper to points.
3. 同じ種で 2 回書き出すと、全部のコマが 1 ピクセルも違わない。種を変えると絵が変わる。/ Exporting twice with the same seed gives pixel-identical frames; a different seed gives a different picture.
4. 属性を変えると、同じ形のまま色だけが替わる。11 の属性のどれでも、どの技も再生できる。/ Changing the element changes only the colors; every move plays with each of the 11 elements.
5. 強い技では、当たった瞬間に時間が止まり(ヒットストップ)、画面が揺れ、白黒のコマが入る。この 3 つは、それぞれ切ることができる。/ On a strong hit, time stops, the screen shakes and black-and-white impact frames appear; each of the three can be switched off.
6. 書き出した PNG は背景が透明(四隅のアルファが 0)で、連番は 0 から欠けずに続き、枚数が JSON のコマ数と一致する。/ Exported PNGs have a transparent background (corner alpha 0), the sequence is numbered from 0 with no gaps, and the file count equals the frame count in the JSON.
7. 書き出しの点検が、誤り 0 件を返す。絵が枠で切れているとき・背景が抜けていないとき・連番が欠けているときは、誤りとして報告される。/ The export check returns zero errors, and it reports an error when the picture is clipped, the background is opaque, or a sequence file is missing.
8. 1280×720 で、技 1 つの描画が 1 フレーム 4 ミリ秒以内に収まる(負荷の点検の 95% の値)。/ At 1280×720, drawing one move stays within 4 ms per frame (95th percentile of the load check).
9. スプライトシートは、JSON に書かれた列・行・マスの大きさのとおりに並び、原点の位置(anchor)が入っている。/ The sprite sheet matches the columns, rows and cell size in its JSON, and the JSON carries the anchor.
10. 幅 375px の画面でも横にはみ出さず、タップで技を撃てる。/ On a 375px-wide screen nothing overflows sideways and a tap fires a move.

## 確かめ方 / How to verify

1. ページを開き、コンソールに誤りがないこと。技を 1 つ撃って、終わったあと `vfx.busy()` が `false` になること
2. 止めて見る:`vfx.update(1/24)` を 1 回ずつ呼んで 1 コマずつ進め、そのたびに画面を保存する。2 コマ打ちなら同じ絵が 2 枚ずつ続くこと。**当たりの瞬間のコマを必ず自分の目で見る**(白黒コマが灰色になっていないか、キャラが見えているか)
3. `reference/check.html` を開き(自分の部品を足したら、それも入る)、`window.__VFX_CHECK__.ok` が `true` であること
4. 素材を書き出したら、`check.ok` が `true` で、`check.issues` に `clipped` がないこと。ZIP を開いて連番の枚数を数える
5. スマホの幅(375px)で開き、canvas が横にはみ出さず、タップで撃てること

## よくある失敗 / Pitfalls(作ったときに実際に起きたこと)

- **最初のコマに何も出ない。** 進み具合を「始まりからのコマ ÷ 長さ」にすると、1 枚目が 0 になり、斬撃も炎も空のコマになった。1 枚目から形が出るよう、絵の真ん中の時刻で計算している(`E.p` はすでにそうなっている)。自分の部品でも `E.p === 0` を前提にしない
- **白黒コマが灰色になる。** 白い光(`flash`)を白黒コマの上に重ねたら、黒が灰色に浮いた。白黒コマの間は白い光を描かないようにした。白黒コマは「真っ白と真っ黒だけ」でないと効かない
- **残像が塊になる。** 斬撃の残像を前の絵と同じ太さ・同じ長さで置いたら、茶色い大きな塊が残った。残像は最初の数コマだけ、薄く、少し後ろに長くする
- **途中から形が跳ぶ。** 骨組みの乱数(`E.rs()`)を `if` の中で取っていたら、条件が変わるコマから、あとの形が全部ずれた。骨組みの値は毎コマ同じ順で全部取る
- **水の柱が青い炎に見える。** 炎の形の色を青にしただけでは水に見えない。頭を丸くして、上に白い泡を置き、足もとに輪を広げたら水に見えた。属性は色で、物の見分けは形で付ける
- **白黒コマの間もキャラが光ったまま。** 当たった瞬間にキャラを白く光らせる時間を、ヒットストップの間も進めないと、止めの間ずっと白い。止めの間は自分のゲームの時計も止める(`vfx.screen.frozen`)。光らせるのは 1〜2 コマで足りる
- **書き出しが切れる。** 画面と同じ 1280×720 の枠で技を書き出すと、的の上に出る斬撃や花びらが枠から出て切れた。点検が `clipped` を返したら、枠を広げて `from` `to` を中ほどに置く
- **輪に継ぎ目の線が出る。** 輪を何本かの弧に分けて描くと、弧の境目に細い線が見えた。切れていない輪は 1 つの形で描く
- **演出を全部の技に付けない。** ヒットストップ・白黒コマ・集中線は、決め技の 1 回だけだから効く。連続斬りの 1 発ごとに付けると、ずっと止まって見える
- **ブラウザの外では書き出せない。** Node だけでは canvas がない。ヘッドレスの Chrome で `exporter.html?…&auto=1` を開き、`window.__VFX_EXPORT__` を読む

## 確かめてあること / What was tested

Mac の Chrome(ヘッドレス)で、技 14 種と部品 24 種の再生、属性 11 種、コマ打ち 3 段、書き出しと点検、幅 375px とタッチを確かめた。スマホの実機、Safari、Firefox、Unity・Godot・Phaser への読み込みは確かめていない(ZIP の展開、PNG の透明、ffmpeg での透明の動画への変換は確かめた)。
