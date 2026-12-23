---
name: ihen-loop
description: "Spot-the-anomaly game base: loop a corridor, turn back if something is wrong. The core of an Exit 8 style game: a seamless looping corridor, correct-choice and exit logic, first-person walking and footsteps. Tested with school, hospital, shrine and spaceship corridors. 同じ通路をぐるぐる歩いて、おかしな所があれば引き返す「異変探しゲーム」の土台を入れる。「異変探しゲームを作って」「同じ廊下をループして間違いを探すゲームにして」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/ExcEf2fKbS  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** the base of a "spot the anomaly" walking game (the corridor-loop genre): walk the same corridor again and again, turn back if something is off, go on if not. Seamless loop, direction/pass detection, anomaly scheduling, score, exit, first-person walking and footsteps. Rendering is yours (three.js not required by the base).
- **Fastest start:** open `reference/example-minimal.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). Add `?lang=en` for English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-minimal.html`. `?bot` makes it walk by itself.
- **Main API:** `const loop = IHEN.createLoop({ L, W, C, Z0, goal, seed, anomalies: [{ id, name, apply(), revert() }], onEvent(type, d) })`; put your end piece at each of `loop.placements` (4 spots); `loop.start()`; every frame `loop.update(1 / 60, input)` and `loop.applyCamera(camera)`; `IHEN.attachInput(canvas)` (WASD + mouse), `IHEN.createAudio()`. Events: `step`, `round`, `correct`, `miss`, `exit`, `clear`.
- **Text / language:** `ihen-loop.js` draws no text at all — every string (HUD, messages, anomaly names) is in your page. The example shows both languages (`?lang=en` / `?lang=ja`).
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** put anomalies only in the middle section (never in the end pieces, or the loop seam shows); `revert()` must restore everything `apply()` changed; keep the 4 end pieces identical; the bundle built from `three-entry.js` also contains post-processing addons because the `ihen-loop-arcade` skill shares it.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。

# 異変探しゲームの土台(通路のループ・判定・一人称の歩き)

「同じ通路を繰り返し歩き、異変があれば引き返す・なければ進む。続けて正解すると出口に着く」ゲームの土台です。見た目には依りません(学校の廊下・駅・病院・商店街、どんな通路にも使えます)。入っているもの:

- 通路のループ(継ぎ目が見えない戻し方)と、「進んだ/引き返した」の検知
- 異変の出し方(1 回目は必ず普通・まだ見ていない異変を優先・同じ異変を続けない・普通が 2 回続いたら次は必ず異変)と、正解の数・やり直し・出口
- 一人称の歩き(WASD と矢印・マウス・タッチ、壁と物への当たり、頭のゆれ、足音。音はその場で合成し、音のファイルは使わない)

ファイル:このスキルのフォルダの `reference/ihen-loop.js`(部品。そのまま写す。three.js は要らない)、`reference/example-minimal.html`(箱だけで作った夜の学校の廊下の最小の例。three.js を使う)、`reference/three-entry.js`(three.js を 1 本にまとめる入口)。

一緒に使うと良いスキル:`ihen-loop-catalog`(異変をデータで足し、気づけない異変を自動で見つける)、`ihen-loop-arcade`(夜の商店街のアーケードの 3D)。どちらもなくても、この部品だけで動きます。

## 通路の形と、継ぎ目を見せない仕組み

上から見た図(単位 m。x は「+z を向いたときの左」が正)。

```
       z = L+W  ┌───────────────┬──────┐
  つきあたり →  │ 奥のつなぎ(+x へ) ……→ │ 次の回の通路へ
       z = L    │     ┌─────────┴──────┘
                │     │        x = C/2 を +x へまたぐ =「進んだ」
                │ 通路│
                │     │   真ん中(z = Z0 〜 L−Z0)だけに異変を置く
       z = 0    │     │
  ┌─────────────┘     │
  │ ←…… 手前のつなぎ   │ ← 最初はここから入る
  └───────────────────┘
     x = −C/2 を −x へまたぐ =「引き返した」
```

- 「進んだ」ときは、位置を (C, L+W) だけ引く(平行移動)。「引き返した」ときは、手前のつなぎの中心 (−C/2, −W/2) のまわりに 180 度回す。どちらも、つなぎの真ん中(通路の中が見えない場所)で行う。プレイヤーは、どちらへ行っても同じ通路の入口に着く
- そのために、**端の部品**(つなぎの東半分 x=−C/2〜W/2・z=−W〜0 と、通路の最初の Z0 m)を 1 つ作り、`loop.placements` の 4 か所(手前・奥(180 度)・奥の先・手前の先(180 度))に同じ形で置く。真ん中(z=Z0〜L−Z0)は 1 つだけ作る
- 異変は真ん中にだけ置く。戻した瞬間に見えているのは端の部品だけなので、戻す前後の絵が同じになり、異変の入れ替えも見えない

## AI の仕事(入れ方)

1. **three.js を手元に置く**(three.js で描く場合。試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる。`file://` で開いても動くよう 1 本の普通のスクリプトにまとめる)。`reference/three-entry.js` を作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`。`node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT。配るときも一緒に置く)。まとめたあとは `node_modules`・`package.json`・`three-entry.js` は配らなくてよい
2. `reference/ihen-loop.js` をゲームのフォルダに写し、`<script src="ihen-loop.js"></script>` で読む(`window.IHEN` に入る)
3. ゲームがまだないときは、`reference/example-minimal.html` を `index.html` として写し、見た目を頼まれた通路に作り替える。あるときは、次の数行で入れる

```js
const LAY = { L: 24, W: 3, C: 8, Z0: 5 };                 // 通路の長さ・幅・つなぎの長さ・端の部品の長さ
const loop = IHEN.createLoop(Object.assign({}, LAY, {
  goal: 5, seed: 7, anomalies, ctx,                       // anomalies は下の「異変の渡し方」
  obstacles: [[x0, z0, x1, z1]],                          // 通路に置いた物(ぶつかる箱)。なければ []
  onEvent(type, d) { /* round・correct・miss・exit・clear・step・pass */ }
}));
// 端の部品(Group)を 4 か所に同じ形で置く。真ん中は 1 つだけ
loop.placements.forEach((p, i) => { const g = i === 0 ? endBlock : endBlock.clone(); g.position.set(p.x, 0, p.z); g.rotation.y = p.ry; scene.add(g); });
scene.add(middle);
const read = IHEN.attachInput(canvas);                    // キー・マウス・タッチ
const audio = IHEN.createAudio();                         // 最初のクリックやキーのあとに audio.start()
loop.start();
// 毎フレーム(dt は秒):
loop.update(dt, read());                                  // read() = { mz: 前後, mx: 左右, dx・dy: 視点, run }
loop.applyCamera(camera);                                 // three.js のカメラに位置と向きを写す
renderer.render(scene, camera);
```

4. `onEvent` で画面と音を付ける:`step` → `audio.step(d.run)`、`correct` → `audio.correct()` と「正解 d.count / goal」、`miss` → `audio.miss()` と「0 にもどる」、`round`(`d.round`・`d.anomaly`・`d.blink`・`d.exit`)、`exit`(次の回が出口)、`clear`(出口を抜けた)。正解の数は `loop.count`、いまの回は `loop.round`、いまの異変は `loop.current`(普通なら null)
5. three.js 以外で描くときは、`loop.player`(`x`・`z`・`yaw`・`pitch`・`bobY`・`roll`)を自分で読む。前の向きは `(sin yaw, 0, cos yaw)`、目の高さは `eye + bobY`

## 異変の渡し方

```js
const anomalies = [
  { id: 'locker', name: 'ロッカーの扉が開いている',
    apply(ctx) { door.rotation.y = -1.3; },               // 異変を当てる
    revert(ctx) { door.rotation.y = 0; } },               // 必ず元に戻す
  { id: 'chase', name: '人影が近づく', global: false,
    apply(ctx) { … }, revert(ctx) { … },
    tick(ctx, dt, info) { /* 毎フレーム。info.player、info.t(この回の秒)、info.sees(x, z, 半分の角度) で「見ていない間だけ動く」が書ける */ } }
];
```

- `apply` と `revert` は必ず組にする。土台は、次の回へ進む前にいまの異変の `revert` を呼ぶ
- `global: true` は、霧や光の色のように画面全体が変わる異変の印。入れ替えのとき `round` の `d.blink` が true になるので、一瞬だけ灯りを落として切り替えを隠す
- `loop.queue(['locker', null, 'chase'])` で、次に出す順を決められる(null は普通。試しや自動の見せ場用)。`loop.debugSet(id)` は、いまの回の異変を入れ替える
- 異変をたくさん足す・気づきやすさを確かめるなら `ihen-loop-catalog` を使う

## つまみ(`IHEN.createLoop` の引数)

| 名前 | 既定 | 意味 |
|---|---|---|
| `L` | 32 | 通路の長さ(m) |
| `W` | 5 | 通路とつなぎの幅 |
| `C` | 12 | つなぎの長さ(通路の中心から次の通路の中心まで) |
| `Z0` | 6 | 端の部品に入れる通路の長さ。ここには異変を置かない |
| `goal` | 8 | 続けて正解する数。届くと次の回が出口になる |
| `anomalyRate` | 0.7 | 異変が出る割合 |
| `walk`・`run` | 2.6・5.2 | 歩く・走る速さ(m/秒) |
| `eye`・`radius` | 1.5・0.32 | 目の高さ・体の半径 |
| `seed` | 1 | 乱数の種(同じ種なら同じ並び) |
| `obstacles` | [] | ぶつかる箱 `[x0, z0, x1, z1]` の一覧 |

## 別の通路(学校・駅・病院)に替えるときの決まり

- **端の部品に異変を置かない。** 異変と、動く物・1 つしかない物は真ん中(z=Z0〜L−Z0)に置く
- **端の部品は 4 か所とも同じ形。** 1 つ作って `clone()` し、`placements` の位置と回転で置く。端の部品の座標は「手前」に置いたときのもの(x=−C/2〜W/2、z=−W〜Z0)で作る
- **つなぎの真ん中から、通路の奥が Z0 より深く見えないこと。** 見える深さ(通路の向こう側の壁で)はおよそ `(W − 0.32) × W / (C/2 − W/2)`。最小の例(W=3・C=8)で約 3.2 m(Z0=5 より短い)。既定(W=5・C=12)では約 6.7 m で、Z0=6 を少し超える(つなぎの壁ぎわを歩いたときだけ、通路の向こう側の壁の z=6〜6.7 が見える)。厳密にするなら、Z0 を 7 にするか、C を 14 にするか、真ん中の最初の 1 m の壁には異変を置かない。幅を広げたら、C か Z0 も伸ばす
- **光も 180 度回して同じになるようにする。** 端の部品の灯りは端の部品の中に入れて一緒に clone する。真ん中の灯りが端まで届くなら、通路の中心 (0, L/2) のまわりに 180 度回しても同じ並びにする(か、届かない距離にする)。影を焼くときも同じ
- 床や壁の模様は、部品ごとの座標で貼る(世界の座標で貼ると、回した端の部品で模様がずれる)
- つきあたりの壁(端の部品の z=−W の面)は、通路の両方の端から正面に見える。目印になる物(戸・看板)を置くと絵が締まる

## 出口の作り方

`exit` が来たら、奥のつなぎ(x=C/2 の手前、z=L〜L+W)に出口の見た目(光る面・開いた戸)を出す。その回は異変が出ない。プレイヤーが奥へ進むと `clear` が来るので、画面を白くして終わりの文字を出す。出口の回に引き返しても何も起きない。

## 落とし穴(作ったときに実際に起きたこと)

- **視点の固定(クリックでマウスを捕まえる)は、自動のブラウザや埋め込みでは失敗する。** そのままだとコンソールにエラー(WrongDocumentError)が出て、自動の確かめが不合格になった。`attachInput` は失敗を黙って受け、ボタンを押したまま動かしても見回せるようにしてある(左右の矢印キーでも回る)
- **通路に入らずにすぐ戻った人を判定しない。** 戻した直後に後ろを向いてまたぐと、見ていない回を判定してしまう。土台は、通路の中(z が 1.5 m より奥)に入ってから印(`loop.armed`)を立て、印がないときは `pass` を出すだけにしている
- **自動で歩かせるとき、つなぎをまたぐ目標は「着いたか」で終わらせない。** またいだ瞬間に位置が (C, L+W) 飛ぶ(引き返しは向きが 180 度変わる)ので、目標が遠くなり、引き返してしまう。位置か向きが飛んだら終わり、と判定する(最小の例の `cross`)
- **全体が変わる異変は、つなぎでも見えてしまう。** 光や色を全部変える異変は、入れ替えの瞬間に端の部品の絵も変わる。`global: true` を付け、`d.blink` で一瞬灯りを落として隠す
- **後処理を足して真っ黒になった。** three.js の `ShaderPass` は、作るときに渡した uniforms を写し取る。描き先の絵(render target の texture)をそこで渡すと null になった。作ったあとに `pass.uniforms.tScene.value = rt.texture` で入れる

## 決まり

- ブラウザのフロントだけで動く(サーバー・外部の API なし)。実行時に外から読み込まない。three.js を使うなら手元にまとめた 1 本とライセンスの文を置く
- 既存の作品の名前・看板・人物・音を写さない。店名や駅名は架空にする

## 確かめ方

1. ページをブラウザで開き、エラーが出ないこと
2. 1 回目は異変がないこと。まっすぐ進んで奥のつなぎを曲がると、同じ入口に着き、正解が 1 になること
3. 異変のある回に引き返すと正解が増え、進むと 0 に戻ること。異変のない回に引き返すと 0 に戻ること
4. つなぎの真ん中をまたぐ瞬間に、絵が飛ばないこと。確かめ方:カメラを (C/2, L+W/2+d) と (−C/2, −W/2+d) に同じ向きで置いた 2 枚(進む)、(−C/2, −W/2+d) と、(−C/2, −W/2−d) で向きを 180 度変えた 2 枚(引き返す)が、それぞれ同じ絵になる(最小の例では、4 つの向き × 3 つの位置 × 2 通りの 24 組で画素の差 0%)。**d は通路の幅の半分(W/2)未満で試す**(W=4 で d=3 にすると、カメラが壁の外に出て差が出る)
5. `goal` 回続けて正解すると出口が出て、抜けると終わること
