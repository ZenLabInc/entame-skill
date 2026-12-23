---
name: game-music-composer
description: "Game Music Composer: game BGM and sound effects from code alone. Write game BGM and SFX as short text scores; plain JavaScript renders them. 8-bit, 16-bit, lo-fi and Japanese styles, battle layers, loop-ready WAV export and a checker for clipping, seams and clashes. No music model. 音楽の AI もアカウントも使わず、コードだけで日本のゲームらしい BGM と効果音を作ってゲームに入れる。「ゲームに BGM を付けて」「8 ビット風の戦闘曲を作って」「和風の町の曲がほしい」「決定音やコインの音を入れて」「戦闘に入ったら曲を盛り上げて」「ループする WAV を書き出して」と頼まれたときに使う。譜面は短い文字で書くので AI が直せる。音割れ・大きさ・ループの継ぎ目・和音とのぶつかりを点検するスクリプト付き。"
metadata:
  source: https://entame-skill.jp/s/HzBX2Pgvsx  # 元のスキル。改造して配るときも、この行は残してください
---

# game-music-composer — コードだけで作るゲーム音楽 / Game music from code alone

音楽を作る AI モデルも、アカウントも、音のファイルも使わない。**譜面を短い文字で書き、JavaScript が音を計算する。**
ブラウザではその場で鳴らし(WebAudio)、Node では WAV に書き出す。依存なし。

No music model, no account, no audio files. **You write the score as short text; plain JavaScript computes the sound.** The browser plays it (WebAudio), Node exports WAV. Zero dependencies.

- 音の作り 4 つ / 4 sound styles: `8bit`(矩形波・三角波・ノイズ)、`16bit`(簡単な FM・小さな波形表・エコー)、`lofi`(やわらかい音・はねたリズム・こもり)、`wa`(弦をはじく計算の箏・三味線風、笛、太鼓)
- 見本の曲 12(全部このスキルのために書いた旋律)、効果音 30 / 12 original songs, 30 SFX
- **役目の違い / Scope**: 歌やリアルな楽器の録音のような曲がほしいときは、音楽モデルを使う別のスキル(`bgm-loop`、`kashi-to-song`)を使う。このスキルは、モデルなしで、あとから 1 音ずつ直せるゲーム用の曲と効果音を作る。
  For vocals or realistic recordings use the music-model skills instead. This skill is for editable, model-free game music and SFX.

**大事な注意 / Important**: 見本のうち 4 曲(町・戦闘・夜・祭り。それぞれ冒頭の約 20 秒)は人が聴いて「自然」と確かめた。残りの 8 曲と効果音は、数字(音程・大きさ・継ぎ目・和音)でしか確かめていない。**出す前に必ず人が聴く。** 自分で作った曲も「点検に通った」と「良い曲だ」を分けて報告する。
A person listened to about 20 seconds each of 4 sample songs (town, battle, night, festival) and found them natural. The other 8 songs and the sound effects were verified by numbers only. **Have a person listen before shipping**, and report "passed the checks" separately from "sounds good".

## ファイル / Files

| ファイル | 中身 |
|---|---|
| `reference/gmc.js` | 本体。譜面を読む・音を計算する・WAV にする・大きさを測る。ブラウザと Node の両方で動く |
| `reference/gmc-player.js` | ブラウザでゲームに入れる部品(ループ・層・切り替え・音量・効果音) |
| `reference/songs.js` | 見本の 12 曲。書き方の手本。コピーして直してよい(MIT) |
| `reference/gmc-sketch.js` | 場面と種の数から下書きを作る。場面ごとの表 `GMC.SCENES` もここ |
| `reference/starter.html` | 一番小さい使用例(3 ファイルと同じ場所に置いて開く) |
| `tools/check.cjs` | 点検(譜面と音)。結果を表で出す。NG があると終了コード 1 |
| `tools/render.cjs` | WAV の書き出し(ループ位置入り、層ごと、効果音) |
| `tools/sketch.cjs` | 下書きを 1 曲作ってファイルにする |

## 手順 / Workflow

1. **何がいるか決める / Decide what is needed.** 場面(下の表)、音の作り、長さ(8〜16 小節のループが基本)、層がいるか(戦闘で増やすなど)。
2. **下書きを作る / Draft.** `node tools/sketch.cjs --scene battle --seed 7 > my-songs.js`。または `reference/songs.js` の近い曲を写して直す。
   Run the sketch tool (or copy the closest sample song).
3. **旋律を直す / Revise the melody**(下の「旋律を直す手順」)。下書きは決まりどおりで平凡。動機と山場は自分で直す。
4. **点検する / Check.** `node tools/check.cjs my-songs.js --style all`。NG と注意がなくなるまで譜面を直す。音の作りのコードは、点検が音程のずれを指したときだけ触る。
5. **ゲームに入れる / Integrate.** ブラウザのゲームは `gmc.js` `gmc-player.js` `my-songs.js` を置いて `GMC.createPlayer`。ほかのエンジンは `node tools/render.cjs my-songs.js --out audio --stems --sfx` の WAV を使う。
6. **確かめる / Verify.** 下の「確かめ方」。最後に人に聴いてもらう。

English summary: decide scene/style → `sketch.cjs` draft → revise motif and climax by hand → `check.cjs` until no NG → load 3 files + `GMC.createPlayer` (or export WAV) → verify in a real browser → a human listens.

## 譜面の書き方 / Score format

曲は 1 つの JavaScript のデータ。`GMC_SONGS` に入れる。

```js
(function (g) {
  (g.GMC_SONGS = g.GMC_SONGS || []).push({
    id: 'my-town', scene: 'town', title: { ja: 'あさのまち', en: 'Morning town' },
    style: '8bit',                 // 既定の音の作り / default style: 8bit | 16bit | lofi | wa
    bpm: 108, key: 'F', mode: 'major',   // mode は点検で使う音階 / scale used by the checker
    loop: ['A', 'B'],              // くり返す部分 / looped sections.  intro: ['I'] を足すと 1 回だけの前奏
    defaults: {                    // 伴奏は「型の名前」で書く / accompaniment by pattern name
      harmony: 'arp8', bass: 'bounce', extra: 'arp16',
      drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      fill: { s: '....x.......x.xx' },                 // 各部分の最後の小節だけ差し替える / last bar only
      drums2: { r: '..x...x...x..x..' }                // 3 つめの層の打楽器 / drums for layer 2
    },
    sections: {
      A: {
        chords: 'F | C/E | Dm7 | Am | Bb | F/A | Gm7 | C7',          // 小節は | で区切る
        lead:    'o5 l8 c f a4 g f g4 | o5 c e g4 a g e4 | ...',     // 旋律(文字の譜面)
        counter: 'o4 a2 > c2 | o4 g2 > c2 | ...'                     // 対旋律(なくてもよい)
      },
      B: { chords: '...', lead: '...', counter: '...', bass: 'walk' }   // 部分ごとに型を差し替えられる
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
```

**旋律の文字 / Melody text (MML の小さな部分集合)**

| 書き方 | 意味 |
|---|---|
| `c d e f g a b` | ド レ ミ ファ ソ ラ シ。`+` か `#` で半音上、`-` で半音下(`f+` `b-`) |
| `r` | 休み / rest |
| 数字 | 長さ。`4`=4 分、`8`=8 分、`16`=16 分、`2`=2 分、`1`=全音符、`12`=3 連の 8 分。`.` で 1.5 倍(`4.`) |
| `l8` | 数字を省いたときの長さ / default length |
| `o5` | オクターブ(`o4 c` が真ん中のド)。`>` で 1 つ上、`<` で 1 つ下 |
| `^` | 前の音を伸ばす(`c2^8`、小節をまたぐときは `c2 | ^2`) |
| `v12` | 強さ 0〜15 / velocity。`q6` は音の長さの割合(8 で切らずにつなぐ) |
| `|` | 小節の区切り。**必ず書く**(長さが合わないと誤りとして知らせる) |

各小節を `o5` で始めると、1 小節だけ直しても前後がずれない。Start every bar with an octave (`o5 ...`) so one bar can be edited alone.

**和音 / Chords**: `F` `Dm7` `C7` `G7sus4` `BbM7` `Edim` `Am7b5` `C/E`(低音を指定)など。1 小節に 2 つなら `Ab Bb | C`(等分)。`.` か `%` は前の和音を続ける。拍子は `meter: [3, 4]`、はねるリズムは `swing: 0.18`。

**伴奏の型 / Patterns**(`GMC.HARMONY` と `GMC.BASS` の名前)
- harmony / extra: `pad` `pulse4` `pulse8` `stab` `offbeat` `arp8` `arpUp8` `broken8` `arp16` `arpUp16` `strum` `waltz` `waltzArp` `gallop` `koto` `dotted`
- bass: `long` `root2` `root4` `root8` `root16` `octave8` `rootfifth` `bounce` `walk` `gallop` `sync` `waltz` `waltz2` `pedal8`
- 型の代わりに文字の譜面も書ける(`bass: 'o2 l4 c c g g | ...'`)。`{ pattern: 'pad', base: 69, vel: 0.5 }` で高さと強さを変えられる。`null` でその役を休ませる。
- 打楽器 / drums: 1 小節を 16 文字で。`x`=ふつう、`X`=強く、`o`=弱く、`.`=なし。`k` キック、`s` スネア、`h` 閉じたハイハット、`o` 開いたハイハット、`t` `m` タム、`c` シンバル、`r` リム、`p` 手拍子。`wa` では同じ文字が大太鼓・締太鼓・拍子木・鉦に替わる。

**層 / Layers**: 役ごとに層が決まっている。層 0 = `lead` `harmony` `bass`、層 1 = `drums` `counter`、層 2 = `extra` `drums2`。変えたいときは曲に `layers: { counter: 2 }`。

## 場面ごとの決まり / Scene recipes

日本のゲーム・アニメでよく使われる型。`GMC.SCENES` に同じ表が入っている(ローマ数字。`I`=主和音、`b` は半音下げ)。

| 場面 scene | 速さ BPM | 音階・旋法 | よく合う進み(8 小節) | 伴奏 |
|---|---|---|---|---|
| 町 town | 102–116 | 長調 | I–V/VII–VIm–IIIm–IV–I/III–IIm7–V7(順に下がる低音) | `arp8` + `bounce` |
| 野原 field | 124–138 | 長調(♭VI ♭VII を借りる) | I–V–VIm–IV–I–V–♭VI–♭VII | `gallop` |
| 戦闘 battle | 150–170 | 短調 | Im–♭VI–♭VII–Vm … 最後だけ V | `stab` + `octave8` |
| ボス boss | 140–156 | フリジア(♭II) | Im–Im–♭II–Im–Im–♭VI–IVm–V7 | `pulse8` + `pedal8` |
| 洞窟 cave | 76–92 | ドリア | Im7–IV をくり返し、♭VIM7–Vm7 で動く | `arpUp8` + `long`、休みを多く |
| 勝利 victory | 132–148 | 長調 | 前奏 ♭VI–♭VII–I、そのあと I–VIm7–IV–V | `stab` + `bounce` |
| 悲しい場面 sad | 66–80 | 短調(旋律はヨナ抜き短音階)、3 拍子も合う | Im–Im/♭VII–♭VIM7–V7 | `waltzArp` か `arp8`、打楽器はほぼなし |
| お店 shop | 112–124、はねる | 長調 | I6–VI7–IIm7–V7(回る進行) | `stab` + `walk` |
| タイトル title | 86–100 | 長調 | IV–V–IIIm7–VIm7(王道の進み)をサビに | `arp8`、前奏つき |
| 締め切り前 deadline | 166–184 | 短調 | Im–Im–♭VI–♭VII、最後 V7 | `pulse8` + `octave8`、16 分のハイハット |
| 祭り festival | 116–132 | 民謡音階(`minyo`) | Im–♭VII–Im、♭III–♭VII–Im | `koto` + `rootfifth`、お囃子の太鼓 |
| 夜 night | 66–78 | 長調 | IVM7–III7–VIm7–I7(丸サ進行と呼ばれる型) | `strum`、`lofi` |

和風にしたいときの音階(`GMC.SCALES`):`yonanukiMajor`(ド レ ミ ソ ラ)、`yonanukiMinor`、`miyakobushi`(都節)、`minyo`(民謡)、`ritsu`(律)、`ryukyu`(琉球)。旋律をこの 5 音だけで書き、`style: 'wa'` にする。

## 旋律を直す手順 / How to revise a melody

1. **動機を 1 つ決める / One motif.** 1 小節ぶんのリズムと音の動き(例:8 分 2 つ → 4 分 → 8 分 2 つ → 4 分)。
2. **形 / Form(8 小節)**: 動機 → 動機を 1 音ずらしてくり返す → 逆向きか別のリズムで答える → 長い音で休む(4 小節目の最後は休み)→ 動機 → 高く上げる → 答え → 主音か 5 度で終わる。
3. **強い拍(1 拍目と 3 拍目)と長い音は和音の音にする。** 和音の音でない音は、短く、隣の音へ進むときだけ使う。
   Strong beats and long notes are chord tones; non-chord tones are short and move by step.
4. **山場は 1 回 / One climax.** いちばん高い音は曲の後半(B の 6〜7 小節目)に 1〜2 回だけ。A では出さない。
5. **音域は 1 オクターブ半まで**、跳ぶのは 6 度まで。跳んだら逆向きに 1 音戻る。
6. **対旋律 / Counter-melody**: 旋律が伸びているときに動き、旋律が動いているときは伸ばす。旋律と半音でぶつけない。3 度下か 6 度下で一緒に動くのは B のサビだけ。
7. **くり返しの頭へ戻る音を確かめる。** 最後の小節の和音は V か ♭VII にして、頭の和音へ自然に戻す。

## 既存の曲に似せない / Do not imitate existing melodies

- 特定の曲名・作品名・作曲家の名前で頼まれても、その旋律を思い出して書かない。**場面・速さ・音階・進み・伴奏の型**(誰のものでもない部分)に言い換えて作る。
  Never write a melody from memory of a named work. Translate the request into scene, tempo, scale, progression and pattern.
- 旋律は、和音の音と動機の決まりから組み立てる(`sketch.cjs` は乱数と決まりだけで作るので、記憶から出てこない)。
- 書いたあと「どこかで聴いた」と感じる 2 小節があれば、リズムか音の上がり下がりのどちらかを変える。
- 似てはいけない旋律が分かっているとき(依頼者の過去の曲、避けたい有名な一節を依頼者が譜面で渡したとき)は、1 行に 1 つ文字の譜面で書いたファイルを作り、`node tools/check.cjs my-songs.js --avoid avoid.txt`。移調しても、音の間隔と長さの比が 8 音以上続けて同じなら NG になる。
- 点検は、同じファイルの曲どうしが似すぎていないかも見る(「他と同じ並び」の列)。
- この点検が見つけるのは「渡された旋律と同じ並び」だけ。世の中の全部の曲とは比べられない。そのことを報告に書く。
  The checker only compares against melodies you give it; it cannot compare against all music. Say so in your report.

## ゲームに入れる / Game integration (browser)

```html
<script src="gmc.js"></script>
<script src="gmc-player.js"></script>
<script src="my-songs.js"></script>
<script>
  const player = GMC.createPlayer({ songs: GMC_SONGS, storageKey: 'my-game-volume' });
  player.play('my-town');                       // 最初のタップ・キーの前なら、覚えておいて直後に鳴らす
  // 戦闘に入る:小節の頭で曲を替え、層を増やす / enter battle
  player.play('my-battle', { at: 'bar', fade: 0.4 });
  player.setIntensity(1, 0.8);                  // 0 = 層 0 だけ、0.45 で層 1、0.9 で層 2 まで
  player.sfx('slash');  player.sfx('coin', { pitch: 1.06, vol: 0.8 });
  player.jingle('levelup');                     // 鳴っている間だけ BGM を下げる
</script>
```

**`GMC.createPlayer(opt)`** — `opt`: `songs` `style` `volume: {master,bgm,sfx}` `intensity` `storageKey`(音量を覚える)`cacheSize`(計算ずみの曲を何曲残すか。既定 3)`sampleRate` `lufs` `autoUnlock` `pauseOnHide`

| 呼び方 | すること |
|---|---|
| `play(id, { style, fade, at: 'bar', keepPosition, loop })` | 曲を鳴らす(計算に 0.2〜1.5 秒。Promise を返す)。`at: 'bar'` は次の小節の頭で替える |
| `prerender(id, style)` | 先に計算しておく(場面が替わる前に呼ぶと、切り替えが待たない) |
| `stop({ fade })` `pause()` `resume()` | 止める・一時停止・再開 |
| `setIntensity(x, sec)` | 0〜1。層を `sec` 秒かけて増減 |
| `setLayer(k, on, sec)` `getLayers()` | 層 k(0〜2)を出す・消す |
| `setStyle(name)` | 鳴らしたまま音の作りを替える(同じ位置から続ける) |
| `sfx(name, { vol, pitch, pan, delay })` `preloadSfx([...])` | 効果音 |
| `jingle(name, { duck })` | 短いフレーズ。BGM を一時的に下げる |
| `setVolume('master'|'bgm'|'sfx', v)` `mute(on)` | 音量(`storageKey` があれば覚える) |
| `position()` | `{ id, style, bar, beat, tick, sec, loops, intro }`。拍に合わせた演出に使う |
| `on('start'|'stop'|'unlock'|'progress', fn)` `unlock()` `dispose()` | 知らせ・手動で音を出せるようにする・片付け |

**効果音 30 種 / 30 SFX**: `ok` `cancel` `cursor` `coin` `jump` `land` `slash` `hit` `hurt` `guard` `levelup` `chest` `item` `heal` `powerup` `powerdown` `explosion` `shot` `magic` `door` `step` `error` `blip` `pause` `save` `warp` `defeat` `clear` `secret` `tick`。新しい音は `GMC.SFX.myname = { ja, en, len, parts: [...] }` を足す(`gmc.js` の `SFX` の書き方を写す)。

**決まり / Rules**
- **音は最初の操作(タップ・クリック・キー)の後にしか出せない**(ブラウザの決まり)。`createPlayer` は最初の操作を自分で待つ。操作の前に `play` した曲は、操作の直後に鳴る。タイトル画面に「タップして始める」を置く。
  Browsers only allow sound after the first user gesture. The player waits for it and then starts the pending song.
- 音量と消音のボタンを必ず付ける。タブが隠れたら自動で止まる(`pauseOnHide`)。
- 曲の計算は重い(1 曲 0.2〜1.5 秒)。動きの激しい場面の途中で初めての曲を `play` しない。`prerender` を読み込み中に済ませる。
- 効果音を同じフレームに何十個も鳴らさない(同じ音は 50 ミリ秒あける)。

**ほかのエンジンで使う / Other engines (Unity, Godot, GameMaker, RPG Maker …)**
`node tools/render.cjs my-songs.js --out audio --stems --split --sfx` → `<id>_<style>.wav`(ループ位置を smpl チャンクと `manifest.json` に書く)、層ごとの `_L0/_L1/_L2.wav`(同時に鳴らすと全体になる)、前奏つきの曲は `_intro.wav` と `_loop.wav`、効果音は `sfx/<name>.wav`。圧縮するなら OGG にする(MP3 は頭に無音が入り、継ぎ目が切れる)。

## 確かめ方 / How to verify

```bash
node tools/check.cjs my-songs.js --style all      # 譜面と音の表。NG があれば終了コード 1
node tools/check.cjs my-songs.js --avoid avoid.txt
node tools/check.cjs --wav audio/my-town_8bit.wav --bpm 108   # 書き出した WAV だけを見る
node tools/render.cjs my-songs.js --out audio --preview 2      # 人に聴いてもらう用(ループ 2 回 + フェード)
```

`--style all` は 1 曲につき 4 つの音の作りを計算するので時間がかかる(12 曲で数分)。直している途中は `--only 曲の id` と既定の音の作りだけで回し、最後に `--style all` を通す。`--fast` はループの一致の点検を省く。
`--style all` renders every song in 4 styles (minutes for 12 songs). Iterate with `--only <id>`, then run `--style all` once at the end.

| 表の列 | 見ていること | NG・注意になる目安 |
|---|---|---|
| 小節 / 音数 | 譜面が読めて、小節の長さが合う | 1 つでも合わなければ NG |
| 強拍が和音の音 | 1・3 拍目の旋律が和音の音である割合 | 50% 未満で注意 |
| 長いぶつかり | 和音の音の半音上を 4 分音符以上伸ばした数 | 1 つで注意、3 つ以上(長い曲は 8 小節に 1 つを超える)で NG |
| 声部の短 2 度 | 旋律と対旋律・低音が半音でぶつかる数 | 多いと NG |
| 音階外 | `mode` の音階にない音の数(借りた和音の音は数えない) | 多いと注意 |
| 小節の再現 / リズムの再現 | 同じ小節・同じリズムのくり返しの割合 | くり返しが多すぎる・なさすぎるで「単調」「まとまりがない」 |
| 山 | いちばん高い音の回数と位置 | 前半にある、何度も出るで注意 |
| 他と同じ並び | ほかの曲・`--avoid` と同じ並びが続く音数 | 8 音以上で NG |
| ピーク / 音割れ | 最大の振れと、振り切れた数 | 音割れ 1 つで NG |
| LUFS(近い値) | 聴いた大きさの目安(BS.1770 の計算) | 目標(−16)から 1.5 以上ずれると注意 |
| 継ぎ目の段差比 | ループの終わり→頭の段差が、曲の中のふつうの段差の何倍か | 大きいと NG(プツッと鳴る) |
| ループの一致 | くり返したときの音が、切らずに続けた音と同じか | −40 dB より大きいと NG |
| 旋律の音程一致 | 計算した音の高さが譜面どおりか(自己相関で測る) | 90% 未満で NG |
| 明るさ | 音の重心の周波数。音の作りの違いの目安 | — |

ブラウザでは:コンソールの誤りが 0、最初の操作の前に `player.unlocked` が false で操作の後に音が出る(`player.analyser()` の波形が 0 でない)、`player.position().loops` が増えても止まらない、375px 幅でも操作できる、を実際に動かして確かめる。

## 合格の条件 / Acceptance

1. ページを開いて最初のタップかクリックをした後に曲が鳴り、ブラウザのコンソールに誤りが 1 つも出ない。
   After the first tap or click the music plays, and the browser console shows zero errors.
2. 曲がくり返しの継ぎ目で途切れず、プツッという音もしない。点検の表で「継ぎ目」と「ループの一致」が全部 OK。
   The loop repeats without a gap or click; the "seam" and "loop match" columns are OK for every song.
3. どの曲も音割れが 0 で、大きさが目標(−16 LUFS の近い値)から ±1.5 の中にあり、曲を替えても音量が大きく変わらない。
   No song clips, and every song is within ±1.5 of the loudness target so switching songs does not jump in volume.
4. 点検の表で、旋律の音程一致が 90% 以上、長いぶつかりと似すぎの NG が 0。
   Lead pitch match is 90% or more, with zero NG for long clashes and for similarity.
5. 場面を替えると曲が替わり、聴けば(または譜面の速さ・音階・和音を見れば)場面の違いが分かる。同じ旋律を速さだけ変えて使い回していない。
   Each scene has its own song whose tempo, scale and chords differ; no melody is reused with only the tempo changed.
6. 戦闘などで盛り上げる操作をすると音の層が増え、戻すと減る。その間、曲は頭に戻らず続く。
   Raising the intensity adds layers and lowering it removes them, while the song keeps playing from the same position.
7. 効果音が曲に重ねて鳴り、曲が止まったり割れたりしない。決定・取り消し・コインなど、使う場面の音が互いに聞き分けられる。
   SFX play over the music without stopping or clipping it, and the sounds used are distinguishable from each other.
8. 音量を変える手段と消音があり、375px 幅の画面でも指で操作できる。
   There is a volume control and a mute, and everything is operable by touch at 375 px width.
9. どの旋律も既存の曲から写していない。避けたい旋律を渡された場合、点検の「他と同じ並び」が 8 音未満。
   No melody is copied from an existing work; against any melody to avoid, the longest shared run is under 8 notes.
10. 報告に、数字で確かめたことと、人が聴いて確かめたこと(または「耳では未確認」)が分けて書いてある。
    The report separates what was verified by numbers from what a person verified by listening (or says "not listened to").

## よくある失敗 / Common failures

| 起きること | 原因と直し方 |
|---|---|
| 音が出ない | 最初の操作の前に鳴らそうとしている。`createPlayer` を先に作り、タップで始める画面を置く。`file://` でも動く |
| `bar 3 is 3.5 beats` と出る | 小節の長さが合わない。その小節の音の長さを数え直す。`|` を省かない |
| ループの継ぎ目でプツッと鳴る | WAV を自分で切った、MP3 にした。`render.cjs` の WAV をそのまま使うか OGG にする |
| 継ぎ目で響きが消える | 響きの尻尾を頭に足していない。`renderSong` の既定のまま使う(`wrapTail: false` にしない) |
| 旋律が濁る | 強い拍に和音の音でない音がある。点検の「長いぶつかり」が指す小節を直す |
| 低音が旋律とぶつかる | `walk` の低音は和音のあいだに半音の音を入れる。その拍の旋律を和音の音にするか、`rootfifth` に替える |
| どの曲も同じに聞こえる | 速さ・音階・伴奏の型が同じ。場面の表から選び直す。動機のリズムを曲ごとに変える |
| 曲を替えると音量が違う | 自分で `normalize: false` にした。既定(−16 LUFS にそろえる)に戻す |
| 効果音が大きすぎる・割れる | `setVolume('sfx', 0.7)`。同じ音を同じフレームに重ねない |
| 切り替えで一瞬止まる | 初めての曲の計算。`prerender` を先に呼ぶ。`cacheSize` を増やす |
| スマホで重い | `sampleRate: 32000` にする、ループを 16 小節までにする、`lofi` と `wa` は計算が重いので先に済ませる |
| `lofi` で速い旋律がにじむ | 余韻が長い。その曲は `16bit` にするか、旋律を 8 分音符までにする |
| 和風に聞こえない | 旋律に 5 音以外が入っている。`mode: 'minyo'` などにして点検の「音階外」を 0 にする |

## 部品の API(Node・細かい制御)/ Low-level API

```js
const r = GMC.renderSong(song, { style: 'wa', sampleRate: 44100, lufs: -16 });
// r.stems[0..2] = { L, R }(層ごと。足すと全体)  r.loopStart / r.loopEnd(サンプル)  r.lufs  r.peakDb
const mix = GMC.mixStems(r, [1, 1, 0]);                    // 層の音量を決めて 1 本に
const wav = GMC.encodeWav(mix.L, mix.R, r.sampleRate, { loopStart: r.loopStart, loopEnd: r.loopEnd });
const c = GMC.compile(song);        // c.errors(誤りの文) c.tracks.lead(音符の列) c.chords
const a = GMC.analyze(mix.L, mix.R, r.sampleRate, { loopStart: r.loopStart, loopEnd: r.loopEnd });   // 音割れ・LUFS・継ぎ目
const s = GMC.renderSfx('coin', { pitch: 1.1 });           // Float32Array(モノラル)
const draft = GMC.sketch({ scene: 'cave', seed: 3 });      // gmc-sketch.js を読んだあと
```

- 音の作りを少し変える:曲に `styleOverrides: { '8bit': { roles: { lead: { duty: 0.125 } } } }`。新しい音の作りは `GMC.STYLES.mine = {...}`(`gmc.js` の `STYLES` を写して直す)。直したら必ず点検の「旋律の音程一致」を見る。
- `GMC.renderSongAsync(song, opt, onProgress)` はブラウザ用(計算の途中で画面に処理を返す)。プレイヤーはこれを使っている。

## ライセンス / License

MIT。見本の 12 曲と効果音も MIT で、ゲームにそのまま入れてよい。
