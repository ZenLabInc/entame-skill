---
name: gacha-reveal
description: "3D gacha pull animation: a crystal shatters from gold to rainbow, with a 10-pull summary. A complete three.js gacha reveal: light color hints, promotion to blue, gold or rainbow, crystal burst, character entrance and 10-pull results. Drop in your own character art. ガチャを引いたときの演出を入れる。結晶が光り、色でレア度を予感させ、青 → 金 → 虹に昇格して割れ、キャラが登場する(three.js)。「ガチャ演出を作って」「レア度の昇格演出を入れて」「10 連の結果画面まで付けて」と頼まれたら使う。"
metadata:
  source: https://entame-skill.jp/s/fkrSNf5hSY  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** a complete 3D gacha pull animation (three.js): a crystal charges, hints the rarity by color, promotes blue → gold → rainbow, shatters with a hit-stop, then the character appears; 10-pulls end with a summary screen. You pass in the results; it does not roll.
- **Fastest start:** open `reference/example-minimal.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). Add `?lang=en` for English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-minimal.html`.
- **Main API:** `const rv = GachaReveal.create({ THREE, canvas, width: 1280, height: 720, dpr, lang: 'en', onEvent })` → `rv.play([{ id, name, title, rarity: 'blue'|'gold'|'rainbow', isNew }])`; every frame `rv.update(); rv.render(); rv.drawOverlay(ctx2d)`; `rv.pointer(x, y)` for taps; `rv.setArt(id, urlOrDataURL)`; `rv.busy()`; event `gacha_done`.
- **Text / language:** default is Japanese (unchanged). `lang: 'en'` switches every on-screen string; override any with `labels: { skip, next, summary, newBadge, ok }`. Character names/titles are your data.
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** it needs two stacked canvases (WebGL below, 2D overlay above); call `update()` once per 1/60 s; on `file://` pass images as data URLs; the example's built-in roller is only a demo — use the separate `gacha-rates` skill (or your own) for real rates and pity.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。 例の抽選は、入っていない `gacha-rates.js` を読まなくなった(置けば使う)。画面の文字は `lang: 'en'` と `labels` で変えられる。

# ガチャ演出(召喚の光 → 昇格 → 割れる → キャラ登場 → 10 連のまとめ)

ガチャの結果(配列)を渡すと、その結果に合わせて演出する部品です。動画ではなく、その場で描く 3D(three.js)なので、結果ごとに毎回変わります。

- 場面:夜の水鏡の神殿(月・石の柱・水面の映り込み・魔法陣)。真ん中に大きな結晶が浮く
- 流れ:溜め(結晶の色でレア度を予感)→ ひびが走る → **割れた瞬間に短く止まる(ヒットストップ)→ 解放** → キャラ登場 → レア度の星と名前 → 次へ。10 連は最後にまとめの画面
- 昇格:青 → 金、金 → 虹、青 → 金 → 虹。「金だと思ったら、割れた破片が 1 枚ずつ虹に変わる」が見せ場。道すじは結果のレア度から決まる(自分で指定もできる)
- レア度ごとに、色・溜めの長さ・止めの長さ・カメラ・音・光の量が変わる
- スキップ(10 連はまとめへ、1 回は登場へ)、タップで 1 件ずつ送る、10 連の途中の早送り
- キャラの絵は自分の画像(URL か dataURL)を差せる。絵がないキャラには、名前から決まる紋章を描いて代わりにする
- 効果音は WebAudio の合成(音のファイルなし)。後処理(ブルーム・光の筋・色ずれ・周辺減光)も自前のシェーダーで、three.js の本体だけで動く

ファイル:このスキルのフォルダの `reference/gacha-reveal.js`(部品。そのまま写す)、`reference/example-minimal.html`(引くボタンだけの最小の例)、`reference/three-entry.js`(three.js を 1 本にまとめる入口)。

**抽選はしません。** 結果は外から渡します。割合の表・天井・点検は、同じ作者の `gacha-rates` を使うか、自分の抽選をつなぎます。

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる。`file://` で開いても動くよう 1 本の普通のスクリプトにまとめる)。`reference/three-entry.js` を作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`。`node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT)。すでに `window.THREE` があるゲームなら、それを使う(r150 以降で確かめたのは r187)
2. `reference/gacha-reveal.js` をゲームのフォルダに写し、`<script src="gacha-reveal.js"></script>` で読む(`window.GachaReveal` に入る)
3. ゲームがまだないときは、`reference/example-minimal.html` を `index.html` として写して始める。あるときは、canvas を 2 枚重ね(下が WebGL、上が文字と枠を描く 2D)、次のように入れる

```html
<div id="stage" style="position:relative;width:100vw;height:56.25vw;max-height:100vh;max-width:177.78vh">
  <canvas id="cv" style="position:absolute;left:0;top:0;width:100%;height:100%"></canvas>
  <canvas id="ui" style="position:absolute;left:0;top:0;width:100%;height:100%"></canvas>
</div>
```

```js
const DPR = Math.min(3, window.devicePixelRatio || 1);          // スマホで重いときは 2 や 1.5 に下げる
const ui = document.getElementById('ui'), g = ui.getContext('2d'); ui.width = 1280 * DPR; ui.height = 720 * DPR;
const reveal = GachaReveal.create({
  THREE, canvas: document.getElementById('cv'), width: 1280, height: 720, dpr: DPR,
  tuning: { /* 下の「つまみ」 */ },
  onEvent(type, d) { if (type === 'gacha_done') showLobby(); }   // 出来事は下の一覧
});
reveal.setArt('miori', 'data:image/webp;base64,...');            // 絵(なくてもよい)。id は結果の id と合わせる

// 引く:抽選の結果を、演出に渡す形にする
reveal.play([
  { id: 'miori', name: 'ミオリ', title: '暁星の巫女', rarity: 'rainbow', isNew: true },   // rarity は 'blue'・'gold'・'rainbow'
  // path: ['gold', 'rainbow'] を付けると、昇格の道すじを指定できる(最後は rarity と同じにする)
], { auto: false });                                             // auto: true でタップを待たずに進む

// 毎フレーム(60fps で 1 回ずつ update)
reveal.update(); reveal.render();
g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, 1280, 720); reveal.drawOverlay(g);   // スキップ・星・名前・まとめを描く

// タップ(論理 1280x720 の座標に直して渡す)。スキップのボタン・次へ・まとめを閉じる、をまとめて受ける
ui.addEventListener('pointerdown', e => { const r = ui.getBoundingClientRect(); reveal.pointer((e.clientX - r.left) / r.width * 1280, (e.clientY - r.top) / r.height * 720); });
```

4. 引くボタン・残りの天井・提供割合の表など、演出の外の画面はゲーム側で作る。`reveal.busy()` が true の間は出さない(演出の上に重なる)
5. `update()` は 1 回で 1/60 秒進む。画面の更新が 60Hz でないときは、たまった時間のぶんだけ `update()` を回す(最小の例にある)

## 渡す結果と、昇格の道すじ

- 結果 1 件:`{ id, name, title(なくてもよい), rarity, isNew(なくてもよい), art(絵の id。省くと id), path(なくてもよい) }`
- `path` を省くと、レア度から決める:虹は「金 → 虹」5 割・「青 → 金 → 虹」2.5 割・「いきなり虹」2.5 割、金は「青 → 金」5 割・「金」5 割、青は「青」。`GachaReveal.create` の `seed` で決まる
- **道すじは見せ方だけ。結果(何が出たか)は変えない。** 「虹に見せて金」のように、結果より上の色を見せて落とす道すじは作らない(最後の色は必ず `rarity`)
- 2 件以上を渡すと 10 連の流れになる:最後の 1 件と虹以外は早送り(自動で次へ)、終わるとまとめの画面

## 絵の差し方

- `reveal.setArt(id, url)`。透明な背景の立ち絵(正方形か縦長、一辺 768〜1024 px ほど)がいちばん合う。**全身の絵がいちばん馴染む**(台座の上に立ち、足もとに光だまりが出る)。腰から上の絵のときは、`tuning.footFade` を 0.2 くらいにして下の端を光に溶かし、`tuning.cardCrop` を 0.6 にする
- **`file://` で開くページでは、画像を dataURL にして渡す**(ファイルの URL のままだと WebGL のテクスチャに使えない)。サーバーから配るページなら普通の URL でよい
- 絵は後処理(トーンの調整)のあとに重ねるので、元の色のまま出る。水面には映る
- まとめのカードは、絵の透明でない範囲の上端と左右の中心を調べて、頭から胸を切り出す
- 絵がないキャラは、名前(id)から形が決まる紋章(盾・翼・星の線。レア度の色)を描いて代わりにする。同じ id はいつも同じ紋章

## つまみ(`tuning`。あとから `reveal.tuning.〇〇 = …` でも変えられる)

| 名前 | 既定 | 意味 |
|---|---|---|
| `speed` | 1 | 全体の速さ(2 で半分の長さ) |
| `colors` | `{ blue:'#3b8fff', gold:'#ffa51f', rainbow:'#ffffff' }` | レア度の色(虹は破片ごとに色相が変わる) |
| `stars` | `{ blue:3, gold:4, rainbow:5 }` | 星の数 |
| `charge` | `{ blue:64, gold:92, rainbow:112 }` | 溜めの長さ(フレーム) |
| `crack` | `{ blue:12, gold:24, rainbow:40 }` | ひびが走る長さ |
| `hitstop` | `{ blue:0, gold:6, rainbow:16 }` | 割れた瞬間の止め(0 で止めない) |
| `burst` | `{ blue:20, gold:30, rainbow:52 }` | 飛び散ってからキャラが出るまで |
| `wait` | `{ blue:70, gold:100, rainbow:170 }` | 自動で次へ進むまで(`auto` のとき) |
| `multiSpeed` | 2.4 | 10 連の途中の早送りの倍率 |
| `bloom`・`rays`・`flash`・`shake` | 1 | 光のにじみ・光の筋・白い光・カメラの揺れの強さ(0 で切る) |
| `auto` | false | タップを待たずに進む |
| `charHeight` | 5.5 | キャラの絵の高さ(場面の単位。結晶は約 3.4。作るときに決める) |
| `footFade` | 0.05 | 絵の下の端を光に溶かす幅(0〜1) |
| `cardCrop` | 0.34 | まとめのカードに切り出す縦の範囲(全身 0.34、腰から上 0.6) |
| `font` | ヒラギノ・Noto Sans JP ほか | 文字のフォント |

ほかの引数:`beauty: true`(見せるカメラ。低い位置でゆっくり回り込む)、`mute: true`(音を鳴らさない)、`seed`(昇格の道すじの乱数)、`renderer`(自分の `WebGLRenderer` を渡す)。

## 出来事(`onEvent(type, d)`)

`gacha_pull`(引いた)→ `gacha_charge`(溜めの始まり。`d.color`)→ `gacha_crack`(ひび。`d.from`・`d.to`)→ `gacha_promote`(昇格した瞬間)→ `gacha_hitstop`(止め)→ `gacha_burst`(解放。`d.rarity`)→ `gacha_appear`(登場。`d.rarity`・`d.name`)→ `gacha_star`(星が 1 つ付く)→ …… → `gacha_summary`(まとめ)→ `gacha_card`(カードが 1 枚めくれる)→ `gacha_done`(全部終わり)。ほかに `gacha_shed`(外の殻だけ割れて次の色が出た)、`gacha_skip`。

操作:`reveal.skip()`、`reveal.next()`、`reveal.pointer(x, y)`、`reveal.busy()`、`reveal.phase()`(`idle`・`reveal`・`summary`)、`reveal.beat()`(いまの拍)。

音を別に書き出したいとき(録画に付けるなど):`GachaReveal.sfx.forEvent(type, d)` が `[音の名前, 大きさ]` を、`GachaReveal.sfx.render(音の名前)` が 44.1kHz の波形(Float32Array)を返す。Node でも動く。

## よくある頼まれ方

- **レア度を 4 段にしたい・色を変えたい**:色は `tuning.colors`。段の数を変えるときは、部品の `RAR` と `DEFAULTS` の各表(`stars`・`charge` など)に同じ名前で足す。いちばん上の段だけが「破片ごとに色相が変わる」作り(`'rainbow'` の名前で判定している)
- **場面の色も変えたい(お菓子・昼など)**:`tuning.colors` で変わるのは結晶・光・魔法陣の色だけで、夜の青い神殿はそのまま残る。背景の色まで変えるときは、部品の「空」のシェーダーと霧・石の色を直す
- **場面を自分のゲームの場所にしたい**:部品の「石(柱・輪の門・台座)」と「空」の節を作り替える。結晶・水・後処理は別の節なので、そのまま使える
- **結晶を別の形にしたい**:`crystalGeo()` の元の形(正二十面体を 1 回割ったもの)と引き伸ばし方を変える。面 1 枚が破片 1 つになる
- **スマホの縦画面で見せたい**:部品は横長(16:9)の固定。画面の上に幅いっぱいで置き、下に自分のボタンや結果のカードを HTML で並べる
- **キャラ以外(おみくじ・アイテム・人の名前)に使いたい**:`name` に大きく出す文字、`title` に小さい行(「今日の運勢 大吉」など)を入れる。絵を差さなければ紋章が出る
- **演出を短くしたい**:`tuning.speed` を上げるか、`charge`・`wait` を短くする。`hitstop` は短くしすぎない(昇格の間がなくなる)

## 落とし穴(作ったときに実際に起きたこと)

- **いちばん大事な瞬間が真っ白になる。** 最初の版は、割れる瞬間に芯の光・光の筋・白い光・点光源を全部強くしたので、止めた 1 コマが白一色で何も見えなかった。直し方:止めの間は白い光を 0、芯の光と光の筋を弱く、破片の色は 1 未満に抑える(明るすぎる色はトーンの調整で白に寄る)。「割れた」と分かるのは光の量ではなく、破片の間のすきまと形
- **水面の映り込みが画面に入らない。** カメラを低く置いて見上げると、結晶の映り込みは画面の下の外に出る。カメラを結晶より高くして見下ろし(高さ 3.2・見る先 1.6・画角 44 度)、台座を小さくして水面を見せる
- **破片が色紙に見える。** 面を 1 色で塗ると紙吹雪になる。面は半分透けさせ、縁(重心座標で出した線)と、こちらを向いた面の反射だけを光らせる。大きさをばらつかせる(面の 4 割を 3 つに割る)。割れたあとは奥の面を描かない(重なって塊に見える)
- **止めの瞬間が「割れたのか、集まっているのか」分からない。** 止める前に 6 フレームだけ飛ばして破片を離し、水面の輪と火花を先に出し、集中線を重ねる。色は破片ごとに時間差で金 → 虹に替える(止めの間ずっと動きがある)
- **キャラの絵が暗く・白っぽくなる。** 3D の場面と一緒に後処理へ通すと、絵の色が変わる。後処理のあとに別に重ねる
- **動きを「描いた回数」で数えない。** 録画や静止画の道具は、何フレームも進めてから 1 回だけ描く。経過は `update()` の回数(フレーム)で数える
- **切り抜いた絵に白が残る。** 輪郭に囲まれた白(腕と体のすきま、稲妻の間)は、外からつながっていないので抜けない。白い服でないキャラは、囲まれた白も抜く
- **腰で切れた立ち絵は「貼り付けた絵」に見える。** 足もとを光に溶かしても、見た目の採点で毎回言われた。全身の絵にして台座に立たせ、足もとに光だまりを置き、下から登場させたら言われ方が弱まった
- **スキップしたあとに、水面の輪が光ったまま残った。** 演出の途中で止めた値は、演出の外で消す
- **演出が終わったあと、破片が空中に残ったまま止まった。** 待ちの間に「消す」と「戻す」の 2 つの計算が同じ値を取り合い、途中の値で止まっていた。破片が消えるまでは「戻す」を動かさない(直し済み。終わると青い結晶が戻る)
- **紋の帯や魔法陣に、字に見える形を描かない。** ひし形・点・くの字の繰り返しにする

## 確かめ方

1. ページを開いてコンソールにエラーがないこと。引くボタンを押すと、結晶が光って割れ、キャラ(絵がなければ紋章)と星・名前が出ること
2. `rarity` を `'blue'`・`'gold'`・`'rainbow'` にした 3 件をそれぞれ 1 回ずつ渡し、色・溜めの長さ・止め・星の数が違うこと。`path: ['gold','rainbow']` で、金の結晶が割れた破片が虹に変わること
3. **止めた 1 コマを見る**(何フレームもまとめて進めると、`gacha_hitstop` と `gacha_burst` が 1 回の間に両方届く。1 フレームずつ進めて止める):`gacha_hitstop` が来たフレームから 8 フレーム後の画面を保存し、白一色でないこと、破片の形と色が見えること
4. 10 件を渡し、途中が早送りで進み、最後にまとめの画面(カード 10 枚・星・名前)が出ること。スキップでまとめに飛ぶこと。日本語の名前が切れない・重ならないこと(長い名前は自動で小さくなる)
5. 途中でタップすると登場まで飛び、登場のあとはタップするまで待つこと(`auto: false`)
6. 絵を `setArt` で差したとき、絵の色が元のまま出ること。差していない id は紋章になること

重さ:パソコンでは 1280×720・高精細 3 倍まで確かめた。スマホの実機での速さは確かめていない(重ければ `dpr` を下げる)。
