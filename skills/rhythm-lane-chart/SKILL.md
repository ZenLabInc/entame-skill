---
name: rhythm-lane-chart
description: "Generate rhythm game charts from any song file, 4 lanes, 3 difficulties. Analyzes an mp3 or wav in the browser for tempo, beats and highlights, then writes easy, normal and hard four-lane charts with hold notes as JSON. (バグ多め)曲の音声ファイル(mp3・wav など)をブラウザだけで解析して、4 レーンの音ゲーの譜面(JSON)を自動で作る。「この曲から譜面を作って」「音ゲーの譜面を手で書きたくない」「曲に合わせてノーツを出したい」と頼まれたら使う"
metadata:
  source: https://entame-skill.jp/s/3oFwl3Iw0q  # 元のスキル。改造して配るときも、この行は残してください
---

## Quick start (English)

- **What it does:** generates rhythm-game charts (4 lanes, easy / normal / hard, holds and chords, calm/climax sections) from any audio file, entirely in the browser: tempo and beat detection, onset analysis, note placement. No dependencies.
- **Fastest start:** open `reference/example-chart.html` in a browser — double-click works, no Node, no server, no dependencies. Add `?lang=en` for English. Press “Try with a test sound” (should report about 120 BPM) or choose an mp3/wav.
- **Main API:** `const audio = await RhythmChart.decode(arrayBuffer)`; `const analysis = RhythmChart.analyze(RhythmChart.monoOf(audio), audio.sampleRate)` (once per song); `const chart = RhythmChart.makeChart(analysis, { difficulty: 'easy' | 'normal' | 'hard' })` → `{ notes: [{ t, lane, dur }], beats, tempo, sections }`; `RhythmChart.summary(chart)`.
- **Text / language:** `chart.js` produces data only, no on-screen text (section kinds are the English keys `calm` / `normal` / `climax`). The example page follows `?lang=en` / `?lang=ja`.
- **Common mistakes:** analyze once and call only `makeChart` again when the difficulty changes; drive playback from `AudioContext.currentTime`; decoding needs Web Audio (`OfflineAudioContext`) — in Node pass your own mono Float32Array to `analyze`; to play the chart in 3D use the separate `rhythm-lane-judge` skill.

The Japanese text below is the full manual (options, tuning knobs, pitfalls, how to verify).

> **始め方(2026-12-23 に追加)**:例のページは、ダブルクリックで開けばそのまま動く(Node もサーバーも要らない)。URL に `?lang=en` で画面の文字が英語になる(既定はブラウザの言葉。部品そのものの既定は今までどおり日本語)。

# rhythm-lane-chart — 曲のファイルから音ゲーの譜面を作る

## 注意(バグ多め)

- **何が不安定か**:確かめたのは、手元で合成した楽器だけの曲 3 つ(128 BPM・152 BPM・途中で 100 → 140 BPM に変わる曲)だけです。歌が中心の曲・生演奏・テンポがゆれる曲では、拍がずれる・盛り上がりの区間がずれることがあります。だんだん速くなる・遅くなる曲は区間に分けられません。長押しノーツは当たり外れがあります(難しい譜面で、作った長押しのうち本当に長くのびた音は半分ほど)
- **どう確かめたか**:この部品を知らない AI に、このスキルだけを読ませて 3 回(2D の 4 キーの音ゲー・曲に合わせて敵が出るシューティング・難易度を選べる音ゲー)作ってもらい、3 回ともエラーなく動いた。ただし音とノーツが耳で合っているかは確かめていない
- **避け方**:拍が合わないときは `bpm` を手で入れ、`offsetMs` で前後を合わせる。長押しが気になるなら `holds: false`。テンポが変わる曲で「いまの BPM」を出すときは `chart.bpm`(いちばん長い区間のテンポ)ではなく `chart.tempo` の区間から選ぶ

曲の音声(`ArrayBuffer`・`AudioBuffer`・生の波形)を Web Audio API と自前の FFT だけで解析し、4 レーンの譜面を JSON で返す部品です。外部のライブラリは使いません(1 つの `chart.js`、約 32 KB)。譜面を手で書く・AI に音符を書かせる、の代わりに使えます。

出すもの:

- **テンポと拍**:BPM、拍の時刻の並び、小節の頭(4 拍のどこが 1 拍目か)。途中でテンポが切り替わる曲は区間に分ける
- **帯域ごとの立ち上がり**(低い音・まんなか・高い音)と、音の高さ・のびの長さ
- **盛り上がりの区間**(`sections` の `kind: 'climax'`。音量と高い音の量から決める)
- **譜面**:難易度 `easy`・`normal`・`hard`、拍の格子への吸着、音の高さの動きでレーンを振る(上がれば右・下がれば左。キックは外側のレーン)、長押しノーツ、同時押しと同じレーンの連打の制限
- **演出用の線**:帯域ごとの強さ(1 秒 30 個、0〜99)。光や背景を曲に合わせて動かすのに使う

音ゲー、リズムアクション、曲に合わせて敵や障害物を出すゲームに使えます。3D のレーンと判定・演出は、別のスキル `rhythm-lane-judge` がこの譜面をそのまま受け取ります(なくても使えます)。

## このスキルのファイル

- `reference/chart.js` — 部品の本体。これをゲームのフォルダに写す
- `reference/example-chart.html` — 試すページ(ファイルを選ぶ → 譜面 → 2D の 4 キーで流して見る。JSON の保存つき)

## AI の仕事(入れ方)

1. `reference/chart.js` をゲームのフォルダに写し、`<script src="chart.js"></script>` で読む(`window.RhythmChart` に入る。Node では `require('./chart.js')`)。中身を書き換えずに写す。
2. 曲を読んで譜面を作る。

```js
// A) ファイルを選んでもらう(file:// で開くページでも動く)
input.onchange = async e => {
  const buf = await e.target.files[0].arrayBuffer();
  const chart = await RhythmChart.fromArrayBuffer(buf, { difficulty: 'normal' });
};
// B) もう AudioBuffer があるとき(同期)
const chart = RhythmChart.fromAudioBuffer(audioBuffer, { difficulty: 'hard' });
// C) 解析は 1 回、難易度だけ変える(解析がいちばん重いので、難易度を切り替えるゲームはこの形にする)
const audio = await RhythmChart.decode(buf);                       // decodeAudioData の包み
const an = RhythmChart.analyze(RhythmChart.monoOf(audio), audio.sampleRate);
const easy = RhythmChart.makeChart(an, { difficulty: 'easy' }), hard = RhythmChart.makeChart(an, { difficulty: 'hard' });
// D) 解析の進み具合を見せたいとき(少しずつ進める)
const gen = RhythmChart.analyzeGen(mono, sampleRate); let r = gen.next();
while (!r.done) { 進み具合の表示(r.value.progress, r.value.step); await 次のフレーム(); r = gen.next(); }   // r.value が解析の結果
```

3. 譜面を使う。**曲の時刻は音の時計(`AudioContext.currentTime` − 鳴らし始めた時刻)から取る**(`performance.now()` や数えたフレームではずれていく)。

```js
// 譜面の形
chart = {
  format: 'rhythm-lane-chart', version: 1, lanes: 4, difficulty: 'normal', duration: 54.2,
  bpm: 127.98, offset: 0.501,                 // offset = 最初の拍の時刻(秒)
  beats: [0.501, 0.97, …],                    // 拍の時刻(秒)。テンポが変わる曲でもこの並びを使えばよい
  barStart: 0,                                // beats の何番目が最初の「1 拍目」か
  tempo: [{ t: 0, bpm: 127.98 }],             // テンポの区間
  sections: [{ t0: 0, t1: 8.0, kind: 'calm', energy: 0.05 }, { t0: 23.0, t1: 38.0, kind: 'climax', energy: 0.93 }, …],
  notes: [{ t: 8.001, lane: 2, dur: 0, kind: 'mid', beat: 16, power: 0.8 }, …],   // t 秒・lane 0〜3・dur 長押しの長さ(0 なら単発)
  bands: { rate: 30, low: [0..99, …], mid: […], high: […] },   // 演出用。時刻 t の値は bands.low[Math.floor(t * 30)] / 99
  energy: { rate: 30, v: […] }
}
```

4. ゲームがまだないときは、`reference/example-chart.html` を `index.html` として写し、`chart.js` をとなりに置いて試す。3D で遊べる形にするなら `rhythm-lane-judge` のスキルを入れる。

## つまみ

`fromArrayBuffer` / `fromAudioBuffer` / `makeChart` の 2 つ目の引数:

| つまみ | 既定 | 意味 |
|---|---|---|
| `difficulty` | `'normal'` | `easy`(4 分音符の格子・1 秒 1.9 個まで・同時押しなし)/ `normal`(8 分・3.6 個・同時押し 2)/ `hard`(16 分・6.5 個・同時押し 2・連打 3 まで)。盛り上がりの区間は格子が 1 段細かくなる |
| `holds` | `true` | 長押しノーツを作る |
| `offsetMs` | `0` | 譜面ぜんたいを前後にずらす(正で遅く)。曲の頭に余計な無音が付く書き出しのずれを直す |
| `bpm` | `0` | テンポが分かっているなら入れる(0 は自動)。倍・半分に取り違えたときの直しにも使う |
| `minBpm` / `maxBpm` | `70` / `190` | テンポを探す範囲 |
| `tempoChanges` | 自動 | `false` で、途中のテンポの切り替わりを探さない |
| `lanes` | `4` | レーンの数 |
| `seed` | `1` | レーンのずらし方の乱数 |

数や密度そのものを変えたいときは、`chart.js` の先頭の `DIFF` の表(`div`・`rate`・`chord`・`jack`・`holdMin`)を直す。

## この部品を作ったときにつまずいたこと(落とし穴)

- **キックが裏拍に多い曲で、拍が半拍ずれた。** 低い音の強さだけで「表・裏」を決めていたため(152 BPM の曲で、検出した拍が全部ちょうど半拍ずれ、25 ms 以内に入る拍が 0% だった)。8 分音符 8 個ぶんの候補のうち「その前後で和音(スペクトルの形)がいちばん変わる所」を小節の頭にする決め方に替えて直った(中央値 1.4 ms)。`chart.js` の「表と裏・小節の頭」の所
- **テンポが途中で変わる曲は、最初は後半しか合わなかった**(100 → 140 BPM の曲で、25 ms 以内に入る拍が 57%、ノーツが正しい格子に乗る割合が 74%)。8 秒の窓を 2 秒ずつずらしてテンポを測り、ちがうテンポが続く所で区間を分けるようにして、拍は 100%・変わり目の誤差は 0.19 秒になった。**だんだん速くなる・遅くなる曲(リタルダンドなど)は分けられない**
- **長押しを作りすぎた。** 音がのびているかを対数の大きさで見ていたら、ほかの楽器の小さい音でも「のびている」ことになり、204 個のノーツのうち 78 個が長押しになった(正解は 6 個)。元の大きさで半分を切ったら終わり・同じ高さがもう一度鳴ったらそこまで、に直した。それでも**長押しは当たり外れがある**(作った長押しのうち本当に長くのびた音だったのは 3〜10 割で、難しい譜面ほど外れが増える。正解の長い音のうち拾えたのは 3〜6 割)
- 立ち上がりの時刻は、窓の真ん中より平均 7.5 ms 早く出る。正解の分かる合成の曲と比べて補正を入れてある(`ONSET_BIAS`)
- `decodeAudioData` は渡した `ArrayBuffer` を空にする。同じバッファをあとで使うなら、写し(`buf.slice(0)`)を渡す(`RhythmChart.decode` は中で写している)
- `file://` で開くページでは `fetch` で曲を読めない。`<input type="file">` で選んでもらうか、曲を base64 の文字にして JS に入れる
- 解析は 54 秒の曲で 0.3 秒ほど(手元の Mac)。長い曲で画面が止まるのが気になるなら `analyzeGen` で少しずつ進める

## 分かっている限界

- 確かめたのは、**正解の分かる合成の曲 3 つ**(128 BPM・152 BPM・100 → 140 BPM)だけです。歌が中心の曲、生のドラム、テンポがゆれる演奏では確かめていません。拍が合わないときは `bpm` を手で入れ、`offsetMs` で前後を合わせてください
- 4 拍子を前提にしています(3 拍子・変拍子は小節の頭が合いません。拍そのものは使えます)
- 長押しは上のとおり当たり外れがあります。気になるなら `holds: false`

## 決まり

- ブラウザのフロントだけで動く。サーバー・外部の API・外部のライブラリを使わない
- 実行時に外から何も読み込まない。お金はかからない
- 曲は自分で用意したもの・使ってよいものを使う(このスキルに曲は入っていない)

## できたかの確かめ方

1. `reference/example-chart.html` を `index.html`、`chart.js` をとなりに置いて開き、「テストの音で試す(120 BPM)」を押す → **テンポが 120 前後**と出て、ノーツが 4 レーンに並ぶ
2. 自分の曲を選んで再生し、ノーツが白い線に来る瞬間と音が合っているかを耳で確かめる(ずれが一定なら `offsetMs`)
3. ブラウザのコンソールにエラーがないこと
4. 数字で確かめるなら、テンポの分かっている曲で `chart.bpm` と `chart.beats` の間隔(60 ÷ BPM 秒)を見る
