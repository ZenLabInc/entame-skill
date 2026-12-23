---
name: rhythm-lane-judge
description: "3D four-lane rhythm game: note judgment, combos and light effects. Three.js lanes with note flow, PERFECT/GREAT/GOOD timing, latency offset, keyboard and touch input, light pillars, combo effects and a ring that pulses with the music. No image files. three.js の 3D の 4 レーンで、音ゲーのノーツの流れ・判定(PERFECT/GREAT/GOOD/MISS・入力の遅れの補正・D F J K とタッチ)・演出(光の柱と粒・コンボ・盛り上がりで空の色が変わる・曲に合わせて脈動する光の輪・夜の湖の場面と後処理)をまとめて入れる。「音ゲーを 3D にして」「判定とコンボの演出を入れて」「レーンをきれいにして」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/ziew4UBOv3  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** a 3D four-lane rhythm game core in three.js: notes flowing down lanes over a night lake, hit judgment (PERFECT / GREAT / GOOD / MISS), holds, combos, light pillars and a climax sky change.
- **Fastest start:** open `reference/example-judge.html` in a browser — double-click works, no Node or build (three.js r187 is loaded from jsDelivr at the pinned version `three@0.187.0`, so you need internet). Add `?lang=en` for English. If the page stays blank from `file://` (a browser blocking modules there), run `python3 -m http.server 8000` in `reference/` and open `http://localhost:8000/example-judge.html`. Click to start, play with D F J K (or touch); `?auto` plays by itself.
- **Main API:** `const lane = RhythmLane.create(THREE, { canvas, width, height, pixelRatio, chart: { notes: [{ t, lane: 0–3, dur }], beats, bpm, offset, sections }, autoplay, inputOffsetMs, speed })`; `lane.options.clock = () => songTimeInSeconds`; `lane.onJudge = e => {}` (`e.type`, `e.combo`); `lane.stats`; every frame `lane.update(songTime); lane.render()`.
- **Text / language:** the in-scene text (PERFECT, GREAT, GOOD, MISS, COMBO) is already English; the library has no Japanese strings. The example page HUD follows `?lang=en` / `?lang=ja`.
- **Offline / shipping:** `npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`, then replace the two CDN `<script>` tags with `<script src="assets/three.min.js"></script>` (details in `reference/three-entry.js`).
- **Common mistakes:** take song time from the audio clock (`AudioContext.currentTime`), never from frame counts; set `options.clock` so key presses are timed by the same clock; `dur` is in seconds; charts can be hand-written or generated with the separate `rhythm-lane-chart` skill.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、版を固定した three.js(`three@0.187.0`)を CDN(jsDelivr)から読むようにしたので、Node もビルドもなしで、そのまま開いて試せる(ネットが要る)。URL に `?lang=en` で画面の文字が英語になる。下の本文の「three.js を手元に置く」(`assets/three.min.js` を作る)は、**ネットなしで動かす・ゲームを配るとき**の手順で、例のページでは CDN を読む 2 つの `<script>` をその 1 行に置き換える。`npm install` は確かめた版 `three@0.187.0` に固定する。

# rhythm-lane-judge — 3D のレーンと判定と演出

three.js(本体だけ)で動く、4 レーンの音ゲーの「遊ぶ画面」の部品です。1 つの `lane.js`(約 65 KB)に次が入っています。画像は 1 枚も使いません。

- **レーンとノーツ**:奥へ伸びるガラスのレーン、光る結晶のノーツ、長押しの帯、拍の線、レーンごとの受け皿
- **判定**:PERFECT / GREAT / GOOD / MISS(窓は ±42 / 85 / 130 ms。変えられる)、長押し(押しっぱなしで終わりまで)、コンボ・点数、**入力の遅れの補正**、キー D F J K とタッチ、自動で叩くお手本(ボット)
- **演出**:叩いたときの光の柱・輪・粒と判定の文字、コンボの数字と 50・100 の節目の演出、**盛り上がりの区間で空の色相が変わる**、曲の帯域に合わせて脈動する左右の光の輪
- **場面**:夜明け前の湖(星・月・遠くの山・水面の映り込みと月のきらめき)、後処理(明るい所のにじみ・色の調整・周辺を暗く・フィルムの粒)。色ちがいの場面 `aurora`(深い青緑・オーロラ・ほうき星)

譜面は JSON で渡します。**先に `rhythm-lane-chart` のスキルを入れると、曲のファイルから譜面を自動で作れます**。なくても、手書きの譜面(下の形)で動きます。

## このスキルのファイル

- `reference/lane.js` — 部品の本体。ゲームのフォルダに写す
- `reference/example-judge.html` — 試すページ(手書きの譜面とクリック音で遊べる。`?auto` でお手本)
- `reference/three-entry.js` — three.js を 1 本のスクリプトにまとめるための入口

## AI の仕事(入れ方)

1. **three.js を手元に置く**(試すだけなら例のページのまま CDN でよい。配るとき・ネットなしで動かすときにやる)。
   - ゲームがすでに three.js を使っているなら、それをそのまま使う(本体だけでよい。`THREE` を引数で渡すので、ES モジュールで読んでいても使える)
   - まだなく、`file://` で開けるページにしたいとき:`reference/three-entry.js` を作業フォルダに写し、コマンドを実行する:`npm install three@0.187.0 esbuild` → `npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js`。`node_modules/three/LICENSE` を `assets/LICENSE-three.txt` に写す(MIT。配るときも一緒に置く)。まとめ終わったら `node_modules`・`package.json`・`package-lock.json`・`three-entry.js` は要らない
2. `reference/lane.js` をゲームのフォルダに写し、three.js のあとに `<script src="lane.js"></script>` で読む(`window.RhythmLane` に入る)。中身を書き換えずに写す。
3. canvas を 1 枚用意して、次のように置く。**毎フレーム `update(曲の時刻)` と `render()` を呼ぶだけ**です。

```js
const lane = RhythmLane.create(THREE, { canvas, width: 1280, height: 720, pixelRatio: Math.min(2, devicePixelRatio) });
lane.setChart(chart);                                     // 譜面(下の形)。rhythm-lane-chart の譜面はそのまま渡せる

// 曲を鳴らす。曲の時刻は音の時計から取る(performance.now() や数えたフレームではずれていく)
const actx = new AudioContext(), src = actx.createBufferSource(); src.buffer = audioBuffer; src.connect(actx.destination);
const startAt = actx.currentTime + 0.1; src.start(startAt);
const songTime = () => actx.currentTime - startAt - (actx.outputLatency || 0);
lane.options.clock = songTime;                            // キーを押した瞬間の時刻もこの時計で取らせる

lane.onJudge = e => { /* e.type 'PERFECT'|'GREAT'|'GOOD'|'MISS', e.lane, e.dt(秒。正で遅い), e.combo */ 効果音を鳴らす(e.type); };
lane.onMilestone = n => { /* コンボの節目(50・100・以降 100 ごと) */ };
(function loop() { lane.update(songTime()); lane.render(); requestAnimationFrame(loop); })();
// 終わったら lane.stats = { PERFECT, GREAT, GOOD, MISS, combo, maxCombo, score, total }
```

4. **譜面の形**(手書きでも、AI が並べても、`rhythm-lane-chart` が作ってもよい)。要るのは `notes` だけです。

```js
const chart = {
  notes: [{ t: 2.0, lane: 0, dur: 0 }, { t: 2.5, lane: 3, dur: 1.0 }, …],   // t 秒・lane 0〜3(左から)・dur 長押しの長さ(秒。0 か省くと単発)
  beats: [2.0, 2.5, 3.0, …],        // 拍の時刻(拍の線・脈動に使う)。省くなら bpm と offset(最初の拍の秒)を入れる
  barStart: 0,                       // beats の何番目が小節の頭か(省ける)
  sections: [{ t0: 34, t1: 66, kind: 'climax' }],              // 盛り上がりの区間(空の色が変わる。省ける)
  bands: { rate: 30, low: [0..99, …], mid: […], high: […] },   // 光の輪の脈動(省くと拍で脈動する)
};
```

5. キー(D F J K)とタッチ(画面を横に 4 等分)は自動でつながる。自分でつなぐときは `input: false` にして `lane.press(レーン)` / `lane.release(レーン)` を呼ぶ。
6. ゲームがまだないときは、`reference/example-judge.html` を `index.html` として写し、`lane.js` と `assets/three.min.js` をとなりに置いて試す。

## つまみ

`RhythmLane.create(THREE, { … })` の引数。あとからは `lane.setOptions({ … })`。

| つまみ | 既定 | 意味 |
|---|---|---|
| `inputOffsetMs` | `0` | **入力の遅れの補正**。押したのに「遅い」と出るとき(無線のキーボード・テレビなど)は正の数。`e.dt` の平均を見て決めるとよい |
| `visualOffsetMs` | `0` | 見た目の補正(正でノーツを遅らせて見せる。音が遅れて聞こえる環境用) |
| `windows` | `{ perfect: 0.042, great: 0.085, good: 0.130 }` | 判定の窓(秒。±) |
| `speed` | `26` | ノーツの速さ(12〜48 くらい) |
| `keys` | `['KeyD','KeyF','KeyJ','KeyK']` | キーの割り当て(`KeyboardEvent.code`) |
| `accent` | `'#f8717f'` | 手ごたえの色(PERFECT の光・押した受け皿) |
| `autoplay` | `null` | `{ perfect: 0.9, great: 0.08, miss: 0.02, seed: 7 }` で自動で叩く(お手本・デモ) |
| `theme` | `'moon'` | 場面の色。`'aurora'` で青緑とオーロラ。`lane.setTheme(名前)` で曲ごとに替えられる |
| `colors` | `null` | **色の上書き**(下の「色を変える」)。渡したものだけ変わる。あとからは `lane.setColors({…})` |
| `camera` | `'play'` | 遊ぶ視点は `'play'`(低め)と `'high'`(高く見下ろす)。見せる視点は `'beauty'`・`'beauty2'`(反対側から低く)・`'analyze'`(引いて湖ぜんたい)。関数 `(t, camera) => {…}` で自前の動き。`lane.setCamera(…)`。曲ごとに `theme` と一緒に替えると絵が変わる |
| `milestones` | `[50, 100]` | コンボの節目(以降は 100 ごと) |
| `bloom` / `grain` | `1.0` / `0.035` | 光のにじみ・粒の強さ |
| `msaa` | `4` | ふちをなめらかにする。重いときは `0` |
| `reflection` | `true` | 水面の映り込み。重いときは `false` |
| `rings` / `mountains` | `true` | 光の輪・遠くの山を出すか |
| `clock` | `null` | 入力の時刻を返す関数(上の `songTime`) |

ほかに `lane.setViz({ amps, progress, marks })`(曲の波形を湖の上の光の柱で見せる。`amps` は 0〜1 の配列で 220 個まで、`progress` までが明るい、`marks[i]` が 1 の所は桃色。`setViz(null)` で消す)、`lane.setPreview(true)`(判定せずに譜面だけ流して見せる)、`lane.hitFx(レーン, 'PERFECT')`(叩いた光だけ出す)、`lane.milestone(100)`、`lane.ripple(x, z, 強さ)`、`lane.setLaneVisible(false)`(レーンを隠して湖だけ見せる)、`lane.dispose()`。色そのものを変えるときは `lane.js` の空・水・レーンのシェーダーの色(`th(色1, 色2)` が場面 2 つぶん)を直す。

## 色を変える(`colors`)

場面の色は `theme`(`'moon'`・`'aurora'`)で大きく決め、`colors` で 1 つずつ上書きします。`lane.js` のシェーダーを書き換える必要はありません。色は CSS の色の文字(`'#0a3a22'` など)か `THREE.Color`。

| 名前 | どこの色 | 盛り上がり(`climax` の区間)での色 |
|---|---|---|
| `skyTop` / `skyMid` / `horizon` | 空の上・まんなか・地平 | `climaxSkyTop` / `climaxSkyMid` / `climaxHorizon` |
| `glow` | 地平の明るみ(省くと `horizon` から作る) | `climaxGlow` |
| `fog` | 遠くの霧(省くと `horizon` から作る) | `climaxFog` |
| `water` / `mountains` | 水の深い色・山(省くと `skyMid`) | — |
| `line` | レーンの線・判定ライン・拍の線 | `climaxLine` |
| `ring` | 左右の輪 | `climaxRing` |
| `noteOuter` / `noteInner` | ノーツ(外側 2 レーン・内側 2 レーン) | — |

- **盛り上がりの色を省くと、ふだんの色のまま変わりません**(`horizon` だけ渡せば、盛り上がりでも桃色や青紫にならない)
- 空・水・霧は**暗い色**を渡す(夜の場面なので、`'#0a3a22'` くらい。明るい色を渡すと画面ぜんたいが白っぽくなる)。線・輪・ノーツは明るい色でよい
- 叩いた光・押した受け皿は `accent`、オーロラとほうき星・月は `theme` で決まる(`colors` では変わらない)

```js
// 例:緑と金の森の夜
const lane = RhythmLane.create(THREE, { canvas, theme: 'aurora', accent: '#f4c542',
  colors: { skyTop: '#02110a', skyMid: '#0a3a22', horizon: '#3f7a3a', climaxHorizon: '#6b5216', climaxSkyMid: '#1c2a10', water: '#03140c',
            line: '#9be86a', climaxLine: '#ffd75a', ring: '#7fe06a', climaxRing: '#ffcf4a', noteOuter: '#57e08a', noteInner: '#f4c542' } });
```

## 遊ぶ前の画面・曲の終わり・もう一度

- **開いた直後(遊ぶ前)に見せる画面**:`lane.setChart(chart); lane.setPreview(true); lane.setCamera('beauty');` として、毎フレーム `lane.update(だんだん進む時刻); lane.render();` を呼ぶと、判定なしで譜面が流れる背景になる(MISS もコンボも出ない)。始めるときに `lane.setPreview(false); lane.setCamera('play'); lane.setChart(chart);`
- **曲の終わりを知らせる仕組みはない**。自分で見る:`曲の時刻 > chart.duration`(手書きの譜面なら最後のノーツの `t + dur` の 1〜2 秒あと)か、`lane.stats.judged >= lane.stats.total`(全部のノーツを判定し終えた)
- **もう一度遊ぶ**:`lane.setChart(chart)` を呼び直す。点数・コンボ・判定の数(`lane.stats`)とノーツの状態が最初に戻る。曲の時刻は自分で 0 から数え直す

## この部品を作ったときにつまずいたこと(落とし穴)

- **最初の版は画面が白っぽくかすんだ。** シェーダーの色は光の量(リニア)で書くので、空の色を `0.3` などにすると、仕上げのガンマで明るい藤色になる。夜の空は `0.01〜0.05` くらいまで下げ、明るいのはレーン・ノーツ・輪だけにした
- **GLSL の変数名に `half` は使えない**(予約語)。レーンのシェーダーが組めず、レーンだけ出なかった
- **`msaa` を入れたら、光の柱の上端に虹色の破線が出た。** 板のふちで `uv` が 1 を少し超え、`pow(負の数, …)` が数でなくなっていた。`pow` に渡す前に `clamp` する
- **叩きそこねたノーツが判定ラインを過ぎるとき、黒い塊に見えた**(スキルの試しで見つかった)。不透明なノーツを「色を暗くして」消していたため。小さくして消すように直した。不透明なものを消すときは、暗くするのではなく、小さくするか背景の色へ寄せる
- `THREE.Vector4` の既定は `(0, 0, 0, 1)`。4 つ目を「上書きする」の印に使ったら、何も渡さないときに全部が黒で上書きされ、輪もレーンの線も空も消えた。印に使う入れ物は `(0, 0, 0, 0)` で作る。つまみを足したら、何も渡さないときの絵を前の版と並べて比べる
- 文字を canvas に描いて板に貼るとき、にじませた影が canvas の端まで届くと、板のふちに線が出る。端の 10 px を消す。ぼかした影より、濃いふち取り+白のほうが読める
- 水面の映り込みは、カメラを水面で折り返してもう 1 回描き、画面の座標の上下を逆にして読む。**カメラを横に傾ける(ロール)と合わなくなる**。自前のカメラの動きでは傾けない
- 判定の時刻は、フレームの時刻ではなく音の時計で取る(`clock`)。60 fps では 1 フレームが 16.7 ms あり、PERFECT の窓(±42 ms)に対して大きい
- 自前の `ShaderMaterial` で画面に出すときは、three.js の色の変換がかからない。この部品は仕上げで自分でガンマをかけている(`renderer.toneMapping` は `NoToneMapping` にしている。ほかの場面と同じ renderer を使い回すときは戻す)

## 分かっている限界

- 盛り上がりの区間では、オーロラ・ほうき星・舞う粒・仕上げの色かぶりが桃色へ寄ります(`colors` では止められません)。盛り上がりも自分の色のままにしたいときは、譜面の `sections` の `kind: 'climax'` を別の名前に替えて部品に渡し、盛り上がりの色は自分で `setColors` を少しずつ呼んで替える(その場合、盛り上がりで輪の脈動が強くなる演出は効かなくなる)
- 月・ほうき星の色は `theme` で決まり、`colors` では変わりません
- 長押しを外すと、残りの帯が判定の瞬間に一度に消えます
- 人が手で叩いたときの手ごたえ・スマホの実機での重さは確かめていません(確かめたのはヘッドレスの Chrome での自動の入力だけ)

## 決まり

- ブラウザのフロントだけで動く。サーバー・外部の API を使わない
- 実行時に外から何も読み込まない(three.js は手元に写す。MIT。ライセンスの文も置く)。画像・フォントのファイルは使わない(文字は端末のフォントで canvas に描く)
- お金はかからない
- 曲は入っていない。自分で用意したもの・使ってよいものを使う

## できたかの確かめ方

1. `reference/example-judge.html?auto` を開いてクリックする → 夜の湖の上に 4 本のレーンが見え、結晶のノーツが奥から流れてきて、判定ラインで光の柱と「PERFECT」が出て、コンボが増える。34 秒から空が桃色に変わる
2. `?auto` を外して D F J K で叩き、早すぎ・遅すぎで GREAT / GOOD、叩かなければ MISS でコンボが 0 に戻る。長押しは押しっぱなしで帯が光る
3. ブラウザのコンソールにエラーがないこと。真っ黒・レーンだけ出ないときは、シェーダーのエラーがコンソールに出ている
4. 重いときは `msaa: 0`・`reflection: false`・`pixelRatio: 1` の順に試す
