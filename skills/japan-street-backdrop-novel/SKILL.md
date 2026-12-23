---
name: japan-street-backdrop-novel
description: "Visual novel dialogue box and moving background camera. Adds a typewriter-style dialogue window and slow background camera moves, with shot changes, fades and shakes, to a visual novel. (バグ多め)ノベルゲームに、文字が 1 字ずつ出る会話の窓と、背景をゆっくり動かすカメラ(構図の切り替え・暗転)を入れる。「会話の窓を付けて」「背景を少し動かしたい」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/5ISixb1TTZ  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** a visual-novel dialogue box (name tag, typewriter text, next marker) plus a slowly drifting background camera with fade cuts between named shots. Plain DOM + CSS; works with or without three.js.
- **Fastest start:** open `reference/example-novel-only.html` in a browser — double-click works, no Node, no server, no dependencies. Add `?lang=en` for English. Click or press a key to advance.
- **Main API:** `const novel = JSB.createNovel(stageElement, camera, { shots, charsPerSec })` (`shots`: `{ name: { pos, look, move, sec, fov } }`; `camera` is a three.js camera or any object with `position.set`, `lookAt`, `fov`, `updateProjectionMatrix`); `novel.cut(name, { fade, onDone })`; `novel.say(speaker, text)`; `novel.skip()`; `novel.hide()`; flags `novel.typing`, `novel.fading`; every frame `novel.update(dt)`.
- **Text / language:** no built-in strings — speaker names and lines are whatever you pass to `say()`, in any language (English wraps on spaces). Fonts are set in the CSS at the top of `novel.js`.
- **Common mistakes:** on click: ignore input while `novel.fading`, call `skip()` while `novel.typing`, otherwise advance (the example shows this order); the stage element must be `position: relative` with a fixed size; call `update(dt)` every frame or the text never types out.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、ダブルクリックで開けばそのまま動く(Node もサーバーも要らない)。URL に `?lang=en` で画面の文字が英語になる(既定はブラウザの言葉。部品そのものの既定は今までどおり日本語)。

# 会話の窓と、動く背景のカメラ

## 注意(バグ多め)

- **何が不安定か**:文字の途中でクリックして全文を出す `skip()` で、台詞が途中のまま止まり ▼ が出なかった(直した)。暗転の終わりを待たずに台詞を出すと、暗い画面で文字が出る(`onDone` か `novel.fading` で待つ)。確かめたのは 1280×720 の入れ物だけ
- **どう確かめたか**:作り手を知らない AI にこのスキルだけで 3 回作らせ、3 回ともエラーなく動いたが、手直しなしで通ったのは 3 回中 1 回(2 回は `skip()` の不具合を AI がコードを直して避けた)。`skip()` は直したが、直したあとに 3 回は試していない
- **避け方**:台詞を送る前に、文字の途中なら `skip()`、出しきっていれば次へ、を試して ▼ が出ることを確かめる。暗転をはさむ切り替えは `cut(名前, { fade, onDone })` の `onDone` の中で次の台詞を出す

ブラウザのノベルゲーム・ADV に入れる 2 つの小さな仕組みです。

- **会話の窓**:名前の札(駅名標のような札)と台詞。文字が 1 字ずつ出て、出終わると ▼ が出る
- **動く背景のカメラ**:構図(カメラの位置・見る先・画角)を名前で切り替える。構図の中では、ゆっくり寄りながら、手持ちのようにわずかにゆれる。切り替えは、すぐ・暗転をはさむ、のどちらか

3D のライブラリには頼りません。three.js のカメラをそのまま渡せますが、`position.set`・`lookAt`・`fov`・`updateProjectionMatrix` を持つ入れ物なら何でも動きます(2D の背景をずらすのにも使えます)。`japan-street-backdrop`(街角の情景)の `street.shots` をそのまま渡せます。

- 部品のコード:このスキルのフォルダの `reference/novel.js`(1 ファイル。そのまま写す)
- 例のページ:`reference/example-novel-only.html`(3D なしで動かす例)

## AI の仕事(入れ方)

1. `reference/novel.js` をゲームのフォルダに写し、`<script src="novel.js"></script>` で読む(ほかのライブラリは要らない)。
2. 背景の canvas を包む入れ物(`position:relative` か `absolute` の `<div>`)を用意する。会話の窓と暗転の幕は、この入れ物の中に作られる。
3. 次のように置く。

```js
const novel = JSB.createNovel(document.getElementById('stage'), camera, {
  shots: {                                     // 構図の一覧。japan-street-backdrop を使うなら street.shots を渡す
    a: { pos: [3, 1.6, 13], look: [0, 2.5, -40], fov: 50, move: [0, 0, -1.6] },   // move:ゆっくり動く向きと量
    b: { pos: [-3.7, 2.6, -43], look: [-2.9, 2.3, -10], fov: 50, move: [0, 0, 1.3] }
  }
});
novel.cut('a');                                // 構図をすぐ切り替える
novel.cut('b', { fade: 0.4 });                 // 0.4 秒で暗くし、切り替えて、0.4 秒で戻す(あわせて 0.8 秒)
novel.cut('b', { fade: 0.4, onDone: () => novel.say('ユイ', '着いた。') });   // 明るくなりきってから台詞を出す
novel.say('ユイ', '……もう、こんな時間か。');     // 会話の窓に 1 行(名前を空にすると札なし)
novel.hide();                                  // 窓をしまう
// 毎フレーム:
novel.update(dt);                              // dt は前のコマからの実際の経過秒(上限 0.05)
```

4. 進める操作(クリック・キー)は、ゲームの側で受ける。**暗転のあいだ(`novel.fading` が true)は何もしない。** 文字が出ているとちゅうなら `novel.skip()`(その場で全文と ▼ が出る)、出終わっていれば次の台詞へ:
   `if (novel.fading) return; if (novel.typing) novel.skip(); else 次の台詞();`
   暗転をはさむ場面では、次の台詞は `cut` の `onDone` の中で出す(暗いあいだに `say` を呼ぶと、黒い幕の下で文字が進んでしまう)。先に `novel.hide()` で窓をしまってから `cut` すると、暗転のあいだ窓が残らない
5. ゲームにすでに会話の窓があるなら、カメラの部分だけ使ってよい(`say` を呼ばなければ窓は出ない)。

## つまみ

- `createNovel` の引数:`charsPerSec`(1 秒に出す字の数。既定 22)、`moveSec`(構図の中で動ききるまでの秒。既定 14)、`sway`(ゆれの大きさ。0 で止まる。既定 1)
- 構図ごと:`sec`(その構図だけの動く秒)、`sway`(その構図だけのゆれ)
- `novel.addShake(0〜1)`:一瞬のゆれ(電車が通る・扉が閉まる、など)
- 読める値:`novel.typing`(文字が出ているとちゅう)・`novel.fading`(暗転のあいだ)・`novel.fade`(暗さ 0〜1)・`novel.shot`(いまの構図の名前)。`cut` は、構図の名前が一覧になければ何もせず `false` を返す
- 見た目は `novel.js` の先頭の CSS(`.jsb-novel`・`.jsb-name`)を書き換える。文字の大きさは、入れ物が 1280×720 のときに合わせてある(入れ物を拡大・縮小するなら、入れ物ごと `transform: scale()` で合わせる)
- 字の形は、手元に入っている明朝(台詞)とゴシック(名前)。外からフォントを読み込まない

## よくある頼まれ方

- 「文字をもっと速く」→ `charsPerSec: 40`
- 「背景を止めたい」→ `sway: 0`、構図の `move` を `[0, 0, 0]`
- 「名前の札の色を変えて」→ CSS の `.jsb-name` と `.jsb-name:after`
- 「立ち絵を出したい」→ この部品にはない。入れ物の中に `<img>` や 2D の canvas を、会話の窓より下(先)に置く

## 落とし穴と直し方(作ったときに実際に起きたこと)

- **構図の位置が柱の中だった。** ホームの構図を柱と同じ x に置いて、画面の半分が柱になった。構図を足したら、まずその構図で 1 枚撮って見る
- **電車の通り道に構図を置いて、電車がカメラを突き抜けた。** 動く物の通り道から 1 m 以上離す
- **会話の窓を半透明の四角にすると、後ろの白線が透けて字が読みにくく、ひな形のように見えた。** 下から上へ暗くなる帯と、名前の札に替えた
- **窓の高さが画面の 27% あると、背景を隠しすぎた。** 21% にした
- **文字のとちゅうで `skip()` しても、台詞が途中で止まったままだった。** 進み具合の数だけを進めて、画面の字と ▼ を書き換えていなかった。`skip()` がその場で全文と ▼ を出すように直した
- 録画などで時間を自分で進めるときは、`update` に毎回同じ秒(1/60)を渡す。この部品は時計を見ない

## 決まり

- ブラウザのフロントだけで動く。外から何も読み込まない。お金はかからない

## できたかの確かめ方

1. ページを開き、コンソールにエラーがないこと
2. `novel.say` で、文字が 1 字ずつ出て、最後に ▼ が出ること
3. `novel.cut(名前, { fade: 0.4 })` で、暗くなってから構図が変わること
4. しばらく置くと、背景がゆっくり動いていること
5. 文字送りと構図の切り替えを同時に行う長い会話(何十行も続ける)は、確かめていない
