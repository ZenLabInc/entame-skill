---
name: ihen-loop-catalog
description: "Add anomalies as data and find the ones players cannot notice. For spot-the-anomaly games. Define each anomaly as one data entry, then compare renders to grade each one from unnoticeable to obvious, and catch anomalies that were never reset. (バグ多め)異変探しゲームの「異変」をデータで足し、気づけない異変を自動で見つける。「異変を 20 個足して」「この異変は気づける?」「異変の難しさを点検して」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/blIXmdLG3g  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** write anomalies for spot-the-anomaly games as small data entries ("which part, what changes") that are always restored, and automatically grade how noticeable each one is by comparing renders along the walking path (too subtle / hard / normal / obvious), catching anomalies that were not restored.
- **Fastest start:** open `reference/example-catalog.html` in a browser — double-click works, no Node, no server, no dependencies. Add `?lang=en` for English. (2D canvas demo; with three.js, parts are Object3Ds — see the `ihen-loop-arcade` skill for a full scene.)
- **Main API:** `IHEN.defineAnomalies([{ id, name, place, change, level, ops: [{ part, set }, { part, add }, { part, tex }, { uniform, to }, { call }] }])` → objects with `apply(ctx)` / `revert(ctx)`; `ctx = { parts, uniforms }`; `IHEN.inspect({ anomalies, ctx, views, shoot, spacing, walkSpeed })` → `[{ id, area, seconds, gradeNo 0–3, restored, ok }]`; `IHEN.drawReport(g, results, x, y, w, h, title, { lang: 'en' })`.
- **Text / language:** anomaly names are your data (any language). Report text is Japanese by default; pass `{ lang: 'en' }` to `drawReport` (or set `IHEN.lang = 'en'`), override with `{ labels }`. English grade names: `IHEN.LEVELS_EN[gradeNo]`. `IHENARCADE.anomalies(arcade, { lang: 'en' })` returns the 29 arcade anomalies in English.
- **Common mistakes:** `shoot(view)` must render a still image (freeze particles/flicker) and return `{ data: RGBA Uint8Array, w, h }`; a `call` op must return an undo function; grades come from the single most-different view, so judge borderline cases by eye (see the caveats in the Japanese text).

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、ダブルクリックで開けばそのまま動く(Node もサーバーも要らない)。URL に `?lang=en` で画面の文字が英語になる(既定はブラウザの言葉。部品そのものの既定は今までどおり日本語)。 これだけで動く例 `reference/example-catalog.html` を足した(three.js も `ihen-loop.js` も要らない)。点検の一覧は `IHEN.drawReport(…, { lang: 'en' })`、アーケードの異変は `IHENARCADE.anomalies(arcade, { lang: 'en' })` で英語になる。

# 異変のデータと、気づきやすさの点検

## 注意(バグ多め)

何も知らない AI に 3 回(夜の学校・美術館・子ども部屋の間違い探し)作ってもらい、3 回とも動きましたが、次の不具合が残っています。

- 判定は「差がいちばん大きい視点」で決まるので、歩く人には分かりにくい異変を「ふつう」「すぐ分かる」と甘く出すことがある(3 回中 2 回)。避け方:壁の近くの横向きの視点を減らし、歩く人の前向きの視点を中心にする。最後は、ふつうの絵と異変の絵を並べて自分の目で見る
- 画面全体が少し傾くような異変は、人には気づきにくくても「すぐ分かる」と出る。この種類の異変の判定は信じない
- 歩かない固定カメラでは「見えている時間」の数字に意味がない。視点を 1 つ、`spacing` と `walkSpeed` を 1 にして、差の面積だけを見る

異変探しゲームの異変を、**普通の状態との差分のデータ**で書く形と、その異変が「気づけるか」を画面の差から測る点検の道具です。

- 異変 1 つ=「どの部品の・何を・どう変えるか」の短いデータ。当てるときに元の値を覚え、戻すときは逆順に必ず元へ戻す
- 点検:普通の絵と異変の絵を、歩く道すじの何か所かから描いて比べ、差の面積と見えている時間で「気づけない/むずかしい/ふつう/すぐ分かる」に分ける。元に戻し忘れも検査する
- 結果を一覧にして画面に描く道具つき

**先に `ihen-loop`(通路のループと判定の土台)を入れる。** このスキルの異変は、そのまま `IHEN.createLoop` の `anomalies` に渡せる。

ファイル:このスキルのフォルダの `reference/ihen-catalog.js`(部品。そのまま写す。描き方には依らない)、`reference/arcade-anomalies.js`(夜のアーケード用の異変 29 個の例。`ihen-loop-arcade` と組で使う。自分の通路では、書き方の見本として読む)。

## AI の仕事(入れ方)

1. `reference/ihen-catalog.js` をゲームのフォルダに写し、`ihen-loop.js` のあとに `<script src="ihen-catalog.js"></script>` で読む(`window.IHEN` に足される)
2. **部品の入れ物 `ctx` を作る。** 異変で動かす物を、名前を付けて 1 つずつ別の Object3D(three.js の Group や Mesh)にしておく

```js
const ctx = {
  parts: { lockerDoor: doorGroup, posterExtra: posterMesh, lampA: lampMesh, … },   // 名前 → Object3D(position・rotation・scale・visible を持つ物)
  uniforms: { uFogDen: { value: 0.03 }, uLampCol: { value: new THREE.Color(1, 1, 1) } }   // 全体のつまみ(名前 → { value })。なければ {}
};
```

3. **異変をデータで書き、`IHEN.defineAnomalies` に通す。** 返った一覧を土台に渡す

```js
const anomalies = IHEN.defineAnomalies([
  { id: 'poster-plus', name: '掲示物が 1 枚多い', place: '左の掲示板', change: '増える', level: 'むずかしい',
    ops: [{ part: 'posterExtra', set: { visible: true } }] },
  { id: 'door-open', name: 'ロッカーの扉が開いている', place: '左のロッカー', change: '開く', level: 'ふつう',
    ops: [{ part: 'lockerDoor', add: { 'rotation.y': -1.3 } }] }
]);
const loop = IHEN.createLoop({ anomalies, ctx, … });
```

4. **点検を回す**(下の「点検」)。「気づけない」「戻し忘れ」が 0 になるまで異変を直す

## 異変 1 つのデータの形

| 名前 | 意味 |
|---|---|
| `id` | 英小文字とハイフンの名前(重ならないこと) |
| `name` | 画面に出す名前(「提灯が 1 つ多い」) |
| `place` | 場所(「右の列の奥」)。一覧と、足すときに場所を散らすために書く |
| `change` | 何が変わるか(増える・消える・色・向き・位置・大きさ・絵・動き・光・映り込み) |
| `level` | 作り手の見込み(気づけない/むずかしい/ふつう/すぐ分かる)。点検の結果と比べる |
| `big` | true は見せ場(一覧で太字になる) |
| `global` | true は画面全体が変わる異変(土台が、入れ替えのとき一瞬灯りを落とす合図を出す) |
| `ops` | 差分の一覧(下の 5 種類)。上から順に当て、逆順に戻す |
| `tick(ctx, dt, info)` | 動く異変。毎フレーム呼ばれる。`info.player`・`info.t`・`info.sees(x, z, 半分の角度)` |
| `pose(ctx, p, view)` | 点検のための姿。p は通路の進み(0〜1)。動く異変が「その地点まで歩いたときにどう見えるか」を入れる |
| `apply(ctx)`・`revert(ctx)` | ops で書けない準備と後片付け。`revert` は ops を戻す前に呼ばれる |

### ops の 5 種類

```js
{ part: 'lanternL7', set: { 'position.y': 2.8, visible: false, 'scale.x': -1 } }   // 値を入れる。場所は点で区切る。色・ベクトルは配列か 16 進数
{ part: 'bikeB', add: { 'rotation.y': Math.PI, 'position.z': -1.06 } }             // いまの値に足す
{ part: 'clockWindow', tex: 'same' }                                               // 絵を替える(下の決まり)
{ uniform: 'uLampCol', to: [1.0, 0.07, 0.04] }                                     // 全体のつまみ(ctx.uniforms[名前].value)
{ call: ctx => { thing.flag = true; return () => { thing.flag = false; }; } }      // 上で書けないこと。元に戻す関数を必ず返す
```

- `set` の場所には、その部品から点でたどれる物なら何でも書ける(例 `'userData.mat.uniforms.uEmis.value'`、`'material.emissiveIntensity'`)。色(Color)とベクトルは、当てる前の値を写して覚え、戻すときに写し戻す
- 鏡文字は `'scale.x': -1`、消すのは `visible: false`、増やすのは「普通は見えない予備の部品」を `visible: true`

### 絵を替える部品の決まり

絵を替えたい部品には、`userData.textures`(名前 → 絵。**`base` が普通の絵**)と、`userData.setTexture`(絵を入れる関数)を付ける。`setTexture` がなければ `part.material.map` に入れる。

```js
sign.userData.textures = { base: texNormal, wrong: texWrong };
sign.userData.setTexture = t => { signMaterial.map = t; signMaterial.needsUpdate = true; };   // 自作のシェーダーなら uniforms.map.value = t
```

## 点検

```js
const report = IHEN.inspect({
  anomalies, ctx,
  views,                    // 視点の一覧 [{ x, z, yaw, pitch, p }]。歩く道すじに 3 m おき+店先を見る横向きを数か所。p は進み(z / L)
  shoot,                    // view → { data: Uint8Array(RGBA), w, h }。その視点から小さい絵(320×180)を 1 枚描いて画素を返す
  spacing: 3, walkSpeed: 2.6   // 視点の間隔(m)と歩く速さ(m/秒)。見えている時間の計算に使う
});
// report = [{ id, name, expect(見込み), area(いちばん大きい差の面積 %), seconds(見えている時間), grade, gradeNo(0〜3), bestView, perView, restored, error, ok }]
```

`shoot` の作り方(three.js の例)。**粒・ゆらぎ・点滅など時間で変わる物は止める**(後処理を通さない絵で比べる。時間のつまみを進めない)。

```js
const rt = new THREE.WebGLRenderTarget(320, 180), cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 120);
function shoot(v) {
  cam.position.set(v.x, 1.5, v.z); cam.rotation.order = 'YXZ'; cam.rotation.set(v.pitch || 0, (v.yaw || 0) + Math.PI, 0);
  renderer.setRenderTarget(rt); renderer.render(scene, cam);
  const data = new Uint8Array(320 * 180 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 320, 180, data);
  renderer.setRenderTarget(null); return { data, w: 320, h: 180 };
}
```

明るさの幅が広い絵(HDR の描き先)は、8 ビットに直してから返す(暗い所の差がつぶれないよう、簡単なトーンとガンマをかける)。

### 4 段階の基準

差の面積=色が一定以上(255 段階で 22)変わった画素の割合の、全視点でのいちばん大きい値。見えている時間=差が 0.06% を超えた視点の数 × (間隔 ÷ 歩く速さ)。

| 段階 | 基準 |
|---|---|
| 気づけない | 差の面積が 0.12% 未満、または見えている時間が 0.9 秒未満 |
| むずかしい | 0.7% 未満 |
| ふつう | 4.5% 未満 |
| すぐ分かる | それ以上 |

**限界(知らない AI の試し 2 回で出たこと)**:段階は「いちばん差の大きい視点」で決まる。壁の近くの横向きの視点を入れると、まっすぐ歩く人には分かりにくい異変が「ふつう/すぐ分かる」と出やすい。視点は、歩く人の前向きを中心にする(横向きは、店先で立ち止まって見る所だけ)。逆に、線を超えていても人の目に見えるとは限らない。**最後は、あり/なしの絵を並べて目で見る。**

### 戻し忘れの検査

異変を当てて戻したあと、(1) 全部の部品の位置・回転・大きさ・見える/見えない・いまの絵と、全体のつまみの値を 1 本の文字にして最初と比べ(`IHEN.snapshot(ctx)`)、(2) 同じ視点の絵を描き直して普通の絵と比べる。どちらかが食いちがえば `restored: false`。`call` で変えた物は (1) に写らないので、(2) で見つける。

戻し忘れの異変が見つかったら、その異変だけに印が付く。次の異変からは「その時点の状態と絵」を基準に撮り直して比べるので、1 つの戻し忘れが後ろの異変を巻き込むことはない(戻さない異変を先頭に置いて確かめた:印はその 1 つだけ、後ろ 29 個の段階は変わらない)。

### 一覧を描く

`IHEN.drawReport(g, report, x, y, w, h, '異変の点検')` で、2D の canvas に全部の異変(名前・差の棒・面積・秒・段階)を描く。「気づけない」は赤、「戻し忘れ」「エラー」も赤い字で出る。ゲームの中のキー(例 I)で出せるようにしておくと、足すたびに確かめられる。

## AI が異変を足すときの手順

1. **場所と種類を散らす。** いまの一覧の `place` と `change` を表にし、空いている場所・種類から選ぶ。気づきやすさも 4 段階に散らし、画面全体が変わる見せ場(`big`)を 2〜3 個入れる
2. **1 項目書く。** まず `ops` で書けないか考える(増える・消える・位置・向き・大きさ・色・絵は `ops` で足りる)。動くものだけ `tick` と `pose` を足す。`level` に見込みを書く
3. **点検を回す。** 「エラー」(部品の名前のまちがい・場所がない)、「戻し忘れ」、「気づけない」を見る
4. **気づけない・戻し忘れを直す。** 気づけない異変は、変える範囲を広げる(1 字 → 店の名前ごと、目だけ → 紙ごと大きく)、光らせる、位置を道すじの近くへ寄せる。戻し忘れは、`tick` や `pose` で動かした値を `revert` で戻す
5. **見込みと食いちがう異変を直す。** 見込み「むずかしい」が「すぐ分かる」と出たら、変え方を弱めるか `level` を直す
6. 最後に、ゲームを歩いて目でも見る(下の「点検の限界」)

| 種類 | 例 |
|---|---|
| 増える | 提灯・ガチャの台・貼り紙が 1 つ多い/同じ貼り紙が壁じゅうに |
| 消える | 自転車がない/灯りが 3 つ消えている |
| 色 | 1 つだけ色がちがう/旗が全部赤い/自販機の明かりが赤い |
| 向き | 看板が鏡文字/自転車が逆向き |
| 位置 | 立て看板が通路のまん中に/灯りが低く下がっている/コーンが浮いている |
| 大きさ | 植木が大きく育っている |
| 絵 | 店の名前がちがう/時計が全部同じ時刻/窓に人影 |
| 動き | 人影が目を離すたび近づく/貼り紙の顔が目で追う |
| 光 | 灯りが奥から順に消えてくる/灯りの色が入れかわる |
| 映り込み | 床の映り込みにだけ人影がいる/映り込みの灯りだけ色がちがう |

血や残酷な絵は使わない。既存の作品の異変・看板・人物を写さない。

## 落とし穴(作ったときに実際に起きたこと)

- **点検の道具が、29 個中 24 個を「戻し忘れ」と言った。** 道具の側のまちがいだった。絵を替える異変を 1 つ試したあと、「いまの絵」の初期値(空)と、戻したあとの値(元の絵)が食いちがい、それ以降の全部が戻し忘れになった。元の絵(`textures.base`)を初期値として比べるように直した。**`base` を必ず入れる**
- **「気づけない」と出た異変が 5 個あった。** 看板の字が 1 字ちがう(差 0.017%)、貼り紙の顔が目で追う(0.016%)、時計が全部同じ時刻(0.068%)、サインポールが逆回り(0%)、蛍光灯が 1 つない(0.089%)。直し方は順に、店の名前ごと変える/紙を大きくする/窓を光らせる/赤一色で止める/低く下げる
- **見た目を直したら、見えていた異変が「気づけない」に落ちた。** 人影の絵を暗く描き直したあと、「床の映り込みにだけ人影」が差 0.12% で気づけないになった(映り込み用の人影を大きく・明るくして 0.21% に戻した)。見た目を変えたら、点検をやり直す
- **通路に物を出す・動かす異変は、ぶつかる箱も一緒に足す/動かす。** 立て看板を通路のまん中へ動かす異変で、体が看板をすり抜けた(z=15.5 の看板を z=18 まで通り抜けた)。見た目だけ動かして、`createLoop` に渡した `obstacles` の箱が元の場所のままだった。`call` で同じ配列の中の箱を書きかえ、戻す関数で元に戻す(直したあとは z=14.83 で止まり、戻すと元どおり通れる)

```js
// 例:立て看板を通路のまん中へ動かす異変。箱は [x0, z0, x1, z1]
{ id: 'board-center', name: '立て看板が通路のまん中に', level: 'ふつう',
  ops: [ { part: 'cafeBoard', set: { 'position.x': 0.1 } },
         { call: () => { const b = parts.cafeBoard.userData.box, old = b.slice(); b[0] = -0.3; b[2] = 0.5;   // 箱を書きかえる(配列そのものは替えない)
                         return () => { b[0] = old[0]; b[2] = old[2]; }; } } ] }
// 物を新しく出す異変なら:{ call: () => { const b = [x0, z0, x1, z1]; obstacles.push(b); return () => obstacles.splice(obstacles.indexOf(b), 1); } }
```

- **映り込みにだけ出す物は、暗い色のままでは映らない。** 「床の映り込みにだけ人影」は、点検では差 0.21%・5.8 秒で「むずかしい」と出たが、実物では顔の白い点 1 つしか見えず、体が分からなかった。人影を青白く塗って強く光らせ、大きくして、差 1.20%・6.9 秒(ふつう)にした。**点検が「気づけない」でなくても、見せ場の異変は止めた絵をあり/なしで並べて自分の目で見る**
- **動きの向きだけが変わる異変は、止めた絵に写らない。** 逆回りは差 0% だった。動きの異変は、止めた絵でも違いが出る形(色・位置)を足すか、`pose` で進みごとの姿を入れる
- **焼いた光は、灯りの形を消しても残る。** 蛍光灯を消す異変は、形が消えるだけで周りの明るさが変わらず、差が小さかった。光を頂点やテクスチャに焼いている通路では、「消える」より「位置が変わる」「色が変わる」のほうが確かに写る
- **カメラの方を向く板(人影)は、向きも戻す。** 板が毎フレーム回るので、`revert` で向きを戻していないと「戻し忘れ」と出た
- **点検の限界:画面全体がずれる異変は、差の面積では測れない。** カメラを少し傾ける異変は差 28.8% で「すぐ分かる」と出たが、人の目には分かりにくい。全体が動く・ずれる異変は、数字を信じずに歩いて確かめ、`level` は自分の目で付ける
- **黒い人影は、暗い通路で見えなかった。** 差の数字が出ていても、暗い所の暗い物は目では読めない。ふちを明るくし、少し自分で光らせた

## 決まり

- ブラウザのフロントだけで動く。外から読み込まない
- 異変は必ず `revert` で元に戻る形にする(`ops` を使えば自動で戻る)

## 確かめ方

1. ページを開いてエラーがないこと
2. 点検の一覧で、「エラー」0・「戻し忘れ」0・「気づけない」0 であること。異変が 20 個以上あり、4 段階に散っていること
3. 異変を 1 つずつ出して(`loop.debugSet(id)`)、目でも見えること。次の回に進んだあと、前の異変が残っていないこと
