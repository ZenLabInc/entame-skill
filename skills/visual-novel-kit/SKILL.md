---
name: visual-novel-kit
description: "Visual Novel Kit: turn one plain-text script into a playable game with sprites and endings. Write one text script and get a browser visual novel: sprites with expressions, choices, affection, endings, saves, log, Japanese/English. No art or audio files needed, and a checker finds dead ends in your branches. ノベルゲーム・ギャルゲー・乙女ゲームを、文字の台本 1 ファイルからブラウザで動く形にする。立ち絵の表情・選択肢・好感度・複数の結末・セーブ・オート・履歴・縦書き・日英切り替え入り。絵と音がなくてもコードで描き、鳴らす。「ノベルゲームを作って」「選択肢で結末が変わる話にして」「この小説をゲームに」、make a visual novel / otome game / dating sim と頼まれたときに使う。"
metadata:
  source: https://entame-skill.jp/s/Ai0L3d1ypS  # 元のスキル。改造して配るときも、この行は残してください
---

# ノベルゲームの道具一式 / Visual Novel Kit

物語を 1 つの台本(文字だけ)に書くと、ブラウザで遊べるノベルゲームになります。依存なし・外部の読み込みなし・お金なし。
Write one plain-text script and get a playable visual novel in the browser. No dependencies, no network, no cost.

| 場所 / Path | 中身 / What |
|---|---|
| `game/` | そのまま動く一式。見本の物語入り / The runnable game with a sample story |
| `game/story.js` | **台本。書き換えるのは基本これだけ / The script. Usually the only file you edit** |
| `game/vn.css` | 見た目。先頭の変数で色と字を変える / Look; colours and fonts are variables at the top |
| `game/art.js` `sound.js` | 立ち絵・背景・音の部品 / Sprites, backgrounds and sound made by code |
| `game/script.js` `vn.js` | 台本の読み取りと画面 / Parser and player |
| `template/story.js` | 1 分のひな形 / One-minute starter |
| `tools/check.mjs` | 台本の検査 / Branch checker |
| `tools/parts.html` | 立ち絵を選んで台本の行を作るページ / Pick a character, copy its line |

## AI の手順 / Steps for the AI

0. 1 回だけ試すなら、このスキルを入れずに作業フォルダへ展開して使ってもよい。/ For a one-off, unpack the kit into the working folder; installing is optional.
1. `game/` を作業フォルダへ写す(例:`cp -R game my-novel`)。`template/story.js` を `my-novel/story.js` に上書きする。長い話の例は、もとの `game/story.js` を読む。
   Copy `game/`, then overwrite its `story.js` with the template.
2. 頼みに足りないことがあれば決めて進める:題・主人公・相手(1〜3 人)・場所・結末の数。何も指定がなければ、5 分・相手 1〜2 人・選択肢 3 か所・結末 3 つにする。
   Decide what the request leaves open. Default: 5 minutes, 1–2 characters, 3 choices, 3 endings.
3. **先に骨組みを書く**:結末を 3 つ決め、「どの選択がどの結末へ行くか」を場面名(`== 名前`)と `->` だけで並べる。台詞はそのあと。
   Outline first: endings, scenes and arrows. Then write the lines.
4. 台詞を書く。1 行は日本語 80 字・英語 170 字まで。2 言語にするなら、すべての文の下に `| 訳` を付ける。1 言語なら `@langs ja` だけにする。
   Keep each line short. Add `| translation` under every line, or declare a single language.
5. 検査を通す:`node tools/check.mjs my-novel/story.js`。誤り(ERROR)が 0 になるまで直す。注意(warn)も読む。
   Run the checker until there are 0 errors.
6. `my-novel/index.html` をブラウザで開き(ダブルクリックでよい)、検査の表に出る「結末への選び方」のとおりに選んで、全部の結末を見る。コンソールの誤りが 0 であること。
   Open `index.html` and reach every ending by the routes the checker prints.
7. 公開するときは `my-novel/` を丸ごと置く。サーバーの仕組みは要らない。
   To publish, upload the folder as static files.

**おもしろくするこつ / Writing tips**:選択肢は「正解当て」でなく、主人公の態度を選ばせる。選んだことを、あとの台詞で 1 度は拾う(見本の飲み物がその例)。どの結末にも、その道でしか分からないことを 1 つ置く。説明より、相手のおかしな一言。
Let choices express attitude, not guess the right answer. Call back at least one small choice later. Give every ending something only it reveals.

## 台本の書き方 / Script reference

`story.js` は 1 行目が ``window.VN_STORY = String.raw` ``、最後の行が `` `; ``。その間に書く。台本の中に `` ` `` と `${` は書けない。`//` で始まる行は覚え書き。
Keep the first and last lines as they are. Backticks and `${` cannot be used inside.

### 文 / Text

```
雨の音だけがしている。                 ← 地の文 / narration
| Only the sound of rain.              ← 上の行の次の言語 / next language
aoi: おはよう。 | Good morning.        ← 1 行に並べてもよい / or on one line
aoi[smile]: おはよう。                 ← 表情も変える / with a face
aoi(???|???)[normal]: ……だれ?          ← 名前を隠す / show another name
```

文の中の印 / Inline marks:

- `{漢字|かんじ}` ルビ / ruby
- `{^ここ}` 傍点 / emphasis dots
- `{w0.5}` 0.5 秒の間 / pause
- `{=trust}` 変数の値 / value of a variable

### 流れ / Flow

```
== start                               ← 場面。start から始まる / scene
* 傘を差し出す -> together ; trust += 1       ← 選択肢 -> 行き先 ; 変数の変化
| Offer the umbrella
* 秘密を話す -> secret ; if trust >= 2        ← 条件つき。満たさないと出ない / hidden unless true
* 黙っている -> next                          ← next はそのまま下へ / continue below
@if trust >= 2 and drink == "tea"
aoi: 覚えていたんですね。
@elif trust == 1
aoi: ありがとう。
@else
aoi: ……。
@end
@if trust >= 3 -> happy                ← 1 行で書く形 / one-line form
@set trust += 1 ; met = true
@jump cafe
@ending good                           ← 必ずこれで終わる / every route must end here
```

式に使えるもの / Expressions:数・`"文字"`・`true` `false`・`+ - * / %`・`== != > >= < <=`・`and or not`・`( )`

### 舞台 / Stage

| 命令 / Command | 例と選べるもの / Options |
|---|---|
| `@bg 名前 [fade cut wipe iris black white] [秒]` | `@bg cafe black 1.2` |
| `@show 人 [表情] [left center right 0〜100] [fade slide cut]` | `@show aoi smile left` |
| `@hide 人` / `@hide all` | 退場 / exit |
| `@shake [big]` `@flash` `@fade out` `@fade in` `@wait 1` | 揺れ・光・暗転・間 |
| `@weather` | `rain` `snow` `petals` `none` |
| `@bgm 名前` / `@bgm stop` | `calm` `warm` `night` `tension` `cheerful`、自作の曲 / or your `@song` |
| `@se` | `click` `choice` `door` `bell` `paper` `tape` `train` `phone` `heart` `step` `chime` `can` `hit` |
| `@amb` | `rain` `sea` `room` `crickets` `stop` |

章の名前を画面の中央に出す / title card:`@chapter 第一章 | Chapter One`

### 最初に書く決めごと / Definitions (at the top)

```
@title 題 | Title
@langs ja en
@id my-novel                           ← セーブの置き場の名前。作品ごとに必ず変える / unique per game
@theme paper                           ← paper(紙)か night(紺)
@titlescreen bg=roof char=aoi face=smile pos=72 bgm=warm
@char me わたし | Me  color=#4a5a96     ← 立ち絵なし / no sprite
@char aoi 葵 | Aoi  color=#8a3f74 look="type=f hair=long hairColor=#6b4a7a eyeColor=#4f9d8c outfit=cardigan color=#8d6fa8"
@bg roof draw="platform time=dusk" alt="夕方のホーム | A platform at dusk"
@var trust 0
@var drink ""
@ending good ふたりの傘 | One Umbrella  hint="傘を差し出す | Offer the umbrella"
@song mine bpm=80 inst=bell chords="C G" melody="E5 - G5 - E5 - D5 C5 | D5 - - B4 G4 - . ."
```

- `color`(名札の色)は、白い字が読める濃い色にする / name plate colours must be dark enough for white text
- `@song`:`melody` は 1 小節 = 8 つ(`-` のばす・`.` 休み)、`chords` は 1 小節に 1 つ(`C Am F#m G7 Fmaj7 Dm7 Gsus4`)。`inst` は `bell piano pad pluck`。1 回だけなら `loop=no`

## 立ち絵と背景 / Sprites and backgrounds

**コードで描く / Drawn by code**:`tools/parts.html` を開いて選ぶと、台本に貼る行ができる。

- `look`:`type`(f / m)`hair`(bob long ponytail short)`outfit`(station coat hoodie cardigan)`hairColor` `inner`(毛先の色)`streak` `eyeColor` `skin` `color`(服)`accent` `cap` `glasses` `earring` `apron`(cardigan のときだけ)
- 表情 / faces:`normal smile laugh serious sad surprise shy gentle tears`。まばたきと口の動きは自動
- 背景 `draw`:`platform office room train tape sky`、`time=night dawn day dusk`、`rain=1`。`platform` は `sign=駅名 sub=Name`(`sign=none` で消える)、`office` は `hour=0.5`(時計)、`tape` は `label=文字`。空白は `_` で書く
- 一枚絵には `cg=1` を付ける(出ている間、立ち絵が隠れる)/ add `cg=1` for full-screen art; sprites hide while it shows

**自分の絵に差し替える / Use your own images**:`my-novel/img/` に置いて、台本に書く。

```
@bg cafe file=img/cafe.jpg alt="喫茶店 | A cafe"
@face aoi normal file=img/aoi_normal.png
@face aoi smile  file=img/aoi_smile.png blink=img/aoi_smile_b.png talk=img/aoi_smile_t.png
```

- 背景は 1600×900 以上の横長(PNG・JPG・WebP・SVG)。**スマホの縦画面で見えるのは中央の約 416 だけ**なので、看板の字や大事な物は x=592〜1008 に置く。下の 3 割は窓で隠れる / PNG, JPG, WebP or SVG at 1600×900+. On a phone only the middle ~416 units show (x 592–1008), and the window covers the bottom 30%
- 自分の背景に夜や夕方の色を付けるときは、`draw` も書く(立ち絵の明るさが合う):`@bg bath draw="sky time=night" file=img/bath.svg` / add `draw="sky time=night"` so sprites match the light

**頼まれた舞台が部品にないとき(喫茶店・銭湯・神社など)/ When the setting is not in the kit**:合わない部屋で済ませず、SVG を 1 枚描く。その場所だと分かる物を 3 つ決め(喫茶店ならカウンター・吊り照明・窓の逆さ文字)、奥の壁 → 物 → 手前の床の順に重ねる。人が立つので、中央の胸の高さは静かにする。描いたら PC と 375px で開いて目で見る。
Do not settle for the wrong room: draw one SVG. Choose three objects that name the place, layer wall, objects, floor, and keep the middle calm because people stand there. Then look at it on both sizes.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#5b4038"/>                      <!-- 壁 / wall -->
  <rect x="560" y="120" width="480" height="300" rx="6" fill="#20304f"/> <!-- 窓:中央に / window, centred -->
  <path d="M800 0V90" stroke="#2b1d1a" stroke-width="6"/><path d="M740 130q60-80 120 0z" fill="#f2c063"/> <!-- 吊り照明 / lamp -->
  <rect y="560" width="1600" height="60" fill="#8a5a3c"/><rect y="620" width="1600" height="280" fill="#3a2723"/> <!-- カウンターと床 / counter, floor -->
</svg>
```
- 立ち絵は背景が透明な PNG か WebP、800×900(縦横比 8:9)。頭の上を 1 割あけ、下は腰で切る。全表情で顔の位置をそろえる
- `blink`(目を閉じた絵)と `talk`(口を開けた絵)は、なくてもよい。`@face` のない表情は、`look` があれば部品の絵、なければ `normal` の画像になる
- 使ってよい絵だけを使う。画像を作る AI に頼むときは、同じ人物の説明に「表情だけ変える・同じ構図・背景は透明」と添える

## 検査の使い方 / Checker

```
node tools/check.mjs my-novel/story.js            # 表で出す。誤りがあれば終了コード 1
node tools/check.mjs my-novel/story.js --json     # AI や CI で読む形
node tools/check.mjs my-novel/story.js --lang-optional   # 訳の抜けを注意にしない
```

位置と変数の組み合わせを全部たどり、次を行番号つきで出す:行けない場面・終わらない輪・着けない結末・結末なしの終わり・選べるものがない選択肢・無い絵(背景・表情・ファイル)・決めていない変数・知らない命令や音・訳の抜け・長すぎる文・立ち絵の重なり。
It walks every combination of position and variables, and prints line numbers for unreachable scenes and endings, endless loops, missing art, undefined variables and more. It also prints the shortest route to each ending and the reading time.

## 遊ぶ人の操作 / Player controls

クリック・タップ・Enter・Space で次へ。A オート、F 早送り(既読だけ)、L か上スクロールで履歴(`↩` でその行へ戻る)、S セーブ、O ロード、H 窓を隠す、V 縦書き、G 言語、1〜9 選択肢、Esc 設定。セーブは 8 枠と、選択肢ごとの自動の枠。
Click, tap, Enter or Space to advance. A auto, F skip read text, L log, S save, O load, H hide, V vertical (Japanese), G language, 1–9 choices, Esc settings.

## よくある失敗 / Common mistakes

1. **前の人を `@hide` し忘れ、別の場面に立ち絵が残る。** 場所が変わる前に `@hide all`(見本を作ったときに実際に起きた。検査は同じ位置の重なりだけを見つける)/ Characters stay on stage across `@bg`; hide them first
2. **`hoodie` と `coat` のように服を変えたい。** 同じ名前で id の違う `@char` を 2 つ作る(見本の `minato` と `minato7`)/ Two `@char` lines with the same name, different ids
3. **条件つきの選択肢だけの場面。** 全部隠れると進めない。条件なしを 1 つ残す / Always leave one unconditional choice
4. **選択肢のうしろに文がなく、`-> next` で場面が終わる。** 次の場面へ落ちていく。`@jump` か `@ending` で閉じる / Scenes fall through unless closed
5. **別の作品なのに `@id` が同じ。** セーブが混ざる / Reusing `@id` mixes save data
6. **音が最初の画面で鳴らない。** ブラウザの決まりで、最初のクリックかキーのあとから鳴る。故障ではない / Browsers allow sound only after the first click or key
7. **公開後に台本を直すと、前のセーブは場面の頭から始まる。** 行がずれるため、わざとそうしている。場面の名前を変えなければ続きから遊べる / After an edit, old saves resume at the scene start; keep scene names
8. **`名前:` の書き間違いが地の文になる。** 小文字の英数字なら検査が見つける。日本語の名前の書き間違いは見つからない / Misspelt Japanese speaker names are not detected

## 合格の条件 / Acceptance

1. 題の画面から始めて、決めたすべての結末に、選択肢を選ぶだけで着ける。/ Every declared ending can be reached from the title screen just by making choices.
2. 点検スクリプトの誤りが 0 件で、行けない場面・終わらない輪・着けない結末が 1 つもない。/ The checker reports 0 errors: no unreachable scene, endless loop or unreachable ending.
3. 選択によって、その後の台詞か結末が目に見えて変わる。/ Choices visibly change later lines or the ending.
4. 話している人の顔と名前が合い、場面にいないはずの人が画面に残っていない。/ The speaker's face and name match, and nobody lingers in a scene they are not in.
5. 台詞も選択肢も、窓や画面からはみ出さず、顔を隠さずに読める(幅 375px の縦画面と 1280×720 の両方)。/ Text and choices stay inside the screen and do not cover faces, at 375px wide and at 1280×720.
6. 途中でセーブし、ページを読み込み直してロードすると、同じ台詞・同じ人・同じ場所に戻る。/ After saving, reloading the page and loading, the same line, characters and place come back.
7. 言語を切り替えると、その場の台詞・名前・選択肢・ボタンが全部その言語になり、訳の抜けがない(2 言語のとき)。/ Switching language changes the line, name, choices and buttons at once, with no missing translation (for bilingual games).
8. キーボードだけでも、指のタップだけでも、最後まで遊べる。/ The game can be finished with only a keyboard, or only by tapping.
9. 開発者ツールのコンソールに誤りが 1 つも出ず、外のサイトへの読み込みもない。/ The browser console shows no errors and nothing is loaded from other sites.
10. 登場人物・題・音楽は自作で、実在の作品の名前や見た目に似せていない。/ Characters, title and music are original and do not imitate existing works.

## 決まり / Rules

- 既存の作品のキャラクター・名前・台詞・曲をまねしない / Do not imitate existing characters, names, lines or music
- 恋愛を描くときの登場人物は大人にする。性的な場面は書かない / Romance is between adults; no sexual scenes
- MIT License。作った物語は作った人のもの。見本の物語と絵も MIT で使える / Your story is yours; the sample is MIT too
