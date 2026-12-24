---
name: variety-telop
description: "Japanese variety-show telops for any video: retorts, shock, inner voice, wipe frame, sound effects. Give it a video and a timed JSON script. It burns in Japanese TV-style telops (26 text styles, titles, name plate, wipe frame) with synthesized sound effects, landscape or vertical, Japanese or English, and checks them. Japanese variety-show telops for any video: retorts, shock, inner voice, wipe frame, sound effects. Give it a video and a timed JSON script. It burns in Japanese TV-style telops (26 text styles, titles, name plate, wipe frame) with synthesized sound effects and big-moment effects (push-in, shake, focus lines, split board), landscape or vertical, Japanese or English, and checks them. 動画に、日本のバラエティ番組・YouTube 風のテロップ(ツッコミ・驚き・心の声・見出し・人物紹介・ワイプ枠・効果の文字・右上のサイドテロップ)と効果音を自動で付ける。「バラエティ風のテロップを付けて」「ツッコミのテロップを入れて」「番組っぽい字幕にして」「ショート用に縦でも」と頼まれたら使う。型 26+箱 4 種、横・縦、日英、点検の表つき(variety-show telops / Japanese TV style captions)。"
metadata:
  source: https://entame-skill.jp/s/daXVwHWLNz  # 元のスキル。改造して配るときも、この行は残してください
---

# variety-telop(バラエティ番組風のテロップを動画に付ける / Japanese variety-show telops for any video)

動画と、言葉・時刻の台本(JSON)を渡すと、気持ちに合った字の形・縁取り・色・動きのテロップと効果音を重ねた mp4 を作る。
Give it a video and a timed script (JSON). It burns in telops whose shape, outlines, colors and motion match the feeling of each line, plus synthesized sound effects.

- 型 26 種類(ツッコミ・大ツッコミ・ボケ・驚き・怒り・喜び・悲しみ・怖い・解説・心の声・疑問・絶叫・照れ・ドヤ・ショック・爆笑・結論・効果の文字 3 種・注釈 ほか)+箱 4 種類(見出し・サイドテロップ・人物紹介・ワイプの枠)
- 出方 19 種類(バン・ぷるぷる・文字が飛ぶ・1 文字ずつ跳ねる・落ちる・ゆっくり ほか)、出ている間の動き 11 種類、消え方 4 種類
- 山場の演出 9 種類(顔や物へ一瞬寄る・揺れ・集中線・光る・暗くする・どんより・放射の光・きらきら・番組の板)。`fx` に書いた所だけに出る
- 横(1920x1080)と縦(1080x1920。ショートの UI に隠れない範囲に置く)。ほかの大きさの動画もそのまま使える
- 日本語と英語(台本に `text` と `text_en` を書き、`--lang` で切り替える)
- 効果音 18 種類は計算で作る(音のファイルなし)。字体は配らない(手元の字体を使う。無料の字体の足し方は下)
- 描き方:HTML/CSS を画面なしの Chrome で「その時刻の絵」にして透明のコマを作り、ffmpeg で重ねる。時計に頼らないので、コマ落ちしない・何度やっても同じ絵になる(1920x1080 の見本 1,093 コマを 3 回描いて全部一致。1280x720 では、縁の数画素が 255 段階の 1 だけ違うことがあった)

**役目の区別 / Which skill to use**

| したいこと | 使うスキル |
|---|---|
| 無音をカットする、話した言葉をそのまま普通の字幕にする / jump cuts and plain subtitles | `jetcut-jimaku` |
| 歌に合わせて歌詞を動かす / kinetic lyrics | `lyric-motion` |
| 見て楽しい番組風のテロップ・見出し・ワイプ・効果の文字 / fun TV-style telops | **このスキル / this skill** |

`jetcut-jimaku` でカットと文字起こしをした動画・SRT を、このスキルに渡すと番組風になる。

## 合格の条件 / Acceptance

1. テロップが、声の出だしから 0.2 秒以内に出る。 / Each spoken telop appears within 0.2 s of the start of its line.
2. どのテロップも画面の安全な範囲の中にあり、縦の動画ではショートの UI(下の説明欄・右のボタン)に隠れない。 / Every telop stays inside the safe area; on vertical video nothing sits under the Shorts UI.
3. どのテロップも、読み終えられる長さだけ出ている。 / Every telop stays on screen long enough to read.
4. テロップどうしが重ならず、話している人の顔を隠さない。 / Telops do not overlap each other and do not cover the speaker's face.
5. 気持ちの違う台詞には、見て分かる違う型(色・縁・動き)が付いていて、同じ型が 4 回以上続かない。 / Lines with different feelings get visibly different styles, and no style repeats 4 times in a row.
6. 文字は太い縁取りで、その場所の実際の背景の上で読める(点検の「読みやすさ」が FAIL でない)。 / Text is readable on the actual footage behind it (no "legible" FAIL).
7. 点検の表に FAIL が 0 個で、残った WARN は理由を説明できる。 / The check table shows 0 FAIL, and every remaining WARN has a stated reason.
8. 同じ動画と台本から、何度作っても同じ絵になる。 / The same video and script always produce the same frames.
9. 元の動画の声の大きさ・ステレオ・長さ・大きさ・コマ数が変わっていない(render の最後の「書き出しの確認」が全部 OK)。 / Voice level, stereo, length, size and frame rate are unchanged (the render check is all OK).
   山場の演出は映像を寄せる・揺らす。映像に触れたくないときは `--no-fx`。 / Effects push in or shake the picture; pass `--no-fx` to leave it untouched.
10. 英語を選ぶと、画面の文字が全部英語になる。 / With English selected, all on-screen text is in English.

## 0. 準備 / Setup(最初の 1 回)

| 物 / tool | 確かめ方 / check | なければ / install |
|---|---|---|
| Node 22 以上 | `node -v` | `brew install node` / https://nodejs.org |
| ffmpeg・ffprobe | `ffmpeg -version` | `brew install ffmpeg` / `winget install Gyan.FFmpeg` |
| Google Chrome(Chromium・Edge でもよい) | — | https://www.google.com/chrome/ 。別の場所なら環境変数 `CHROME_PATH` |

`npm install` は要らない(npm の部品は使わない)。このスキルのフォルダの `scripts/telop.mjs` を、**ユーザーの作業フォルダにいるまま**実行する(下では `telop.mjs` と略す)。

```bash
node <このスキルのフォルダ>/scripts/telop.mjs doctor   # × がないこと、いま使われる字体を確かめる / tools and fonts
node <このスキルのフォルダ>/scripts/selftest.mjs       # わざと壊した台本を点検が見つけるか(21 個) / self-test
```

## 1. 流れ / Workflow

```
動画 → 文字起こし → hear(聞き違いを疑う)→ from-whisper → snap → 台本を直す → check(表)→ sheet(絵を見る)→ 直す → render → 渡す
video → transcript → hear (doubt it) → from-whisper → snap → edit the script → check → sheet (look) → fix → render
```

AI の仕事は **台本(JSON)を書くこと、点検の表を 0 FAIL にすること、sheet の絵を自分の目で見ること**。HTML や動画を自分で書き起こさない。

1. **動画を知る / Look at the video**:`ffprobe` で大きさと長さ。`ffmpeg -ss 5 -i in.mp4 -frames:v 1 f.jpg` などで何枚か見て、人の顔の場所(四角)と、空いている場所を確かめる。**隠すと話が分からなくなる物(商品・自機・手元)も、顔と同じく `faces` に書く**。四角は顔だけ(髪・手は入れない。大きいと字の置き場がなくなる)にし、場面の切り替わりで `t` を分ける
2. **言葉と時刻を用意する / Get words and times**:Whisper の JSON、SRT、VTT、`jetcut-jimaku` の SRT。なければ Whisper で作るか、ユーザーに台詞と時刻を聞く
3. **聞き違いを疑う / Doubt the transcript**:テロップの誤字はいちばん目立つ。文字起こしは自信ありげに間違えるので、必ずやる
   1. `node telop.mjs hear in.mp4 words.json -o hear` → 台詞ごとの音 `hear/01.wav`…と、疑う理由の表
   2. 切り出した音を **1 本ずつ**文字起こしして `hear/01.json`(か `01.txt`)に置き、同じ命令をもう一度。最初の文字起こしと違う行が出る(見本では「準備で待てるな」→「準備で負けるな」、「はぁー」→「ああああああ」が見つかった。漢字の違いだけなら無視してよい)
   3. 表に出ない間違いもある。見本の「多い多い多い多い!」は、2 回とも「おいおいおいおい」と出た。**台詞を続けて読み、その時刻のコマも見て**、話が通るかを確かめる(「弾は少ないって聞きました」→「え?」→ 画面いっぱいの弾 → 「おい」より「多い」)。くり返し・叫び・固有名詞・数字は特に疑う
   4. 決めきれない言葉は、候補と秒を添えてユーザーに聞く。聞けないときは、渡すときに「未確認」として書く
4. **下書きにする / Draft**:`node telop.mjs from-whisper words.json -o script.json`(縦は `--portrait`、英語は `--lang en`)→ 直した言葉を入れる → `node telop.mjs snap in.mp4 script.json` で、出る時刻を声の出だしに合わせる(字幕が 1 秒くらい早くても合う。台詞の順番は守る)。「のまま」と出た行と、1 つの字幕を 2 枚に分けた行は、`node telop.mjs onsets in.mp4` の一覧から選んで `t` に書く。型は言葉からの当て推量なので、**必ず読んで直す**
5. **台本を整える / Edit the script**(下の「台本」と「型の選び方」)。話しテロップ以外に、見出し(`title`)・サイドテロップ(`side`)・人物紹介(`name`)・効果の文字(`sfx-don` など)・ワイプ(`wipe`)・注釈(`caption`)を足す。山場を 3〜5 か所決めて演出(`fx`)を付ける(下の「山場の作り方」)
6. **点検 / Check**:`node telop.mjs check in.mp4 script.json`。FAIL が 0 になるまで、表の「直し方」のとおりに直す。「読みやすさ」が残るときは `node telop.mjs fix in.mp4 script.json` が縁(`edge`)か下敷き(`plate`)を足す
7. **目で見る / Look**:`node telop.mjs sheet in.mp4 script.json -o sheet --debug` → `sheet/sheet_1.jpg`…を開いて見る。安全な範囲(点線)と顔の四角(桃色)が重なって見える。読みにくい・場所が悪い・型が気持ちに合わない所を直す
8. **書き出す / Render**:`node telop.mjs render in.mp4 script.json -o out.mp4`。できた mp4 から何コマか取り出して見る(出方の途中の絵も)
9. **渡す / Hand over**:mp4 と、点検の結果(FAIL・WARN の数、音とのずれの平均)、使った字体を伝える

横と縦の両方が要るときは、**同じ台本**を横の動画と縦の動画にそれぞれ使う(場所は自動で変わる。縦だけ変えたい所は `"portrait": {…}` に書く)。

## 2. 台本 / Script(JSON)

```json
{
  "lang": "ja",
  "faces": [ { "name": "司会の顔", "t": [0, 30], "rect": [208, 357, 424, 343] } ],
  "telops": [
    { "type": "title", "t": 0.3, "label": "検証", "text": "バケツプリンは立つのか", "label_en": "TEST", "text_en": "Can a bucket pudding stand?" },
    { "type": "side",  "t": 0.6, "label": "このあと", "text": "まさかの*結末*", "text_en": "A *twist* ending" },
    { "type": "name",  "t": 1.0, "end": 3.6, "name": "モチ", "role": "司会", "color": "#ff7a00", "at": [0.2, 0.72] },
    { "t": 1.0,  "end": 3.6,  "style": "normal",   "text": "今日は*バケツ*でプリンを作ります!", "text_en": "Today: pudding in a *bucket*!" },
    { "t": 3.9,  "end": 5.7,  "emotion": "疑問",    "text": "なんでバケツ" },
    { "t": 7.75, "end": 9.1,  "style": "sfx-don",  "text": "ドーン!", "at": [0.5, 0.3] },
    { "t": 13.5, "end": 16.4, "style": "kokoro",   "text": "嫌な予感しか\nしない…", "at": [0.8, 0.27], "portrait": { "at": null, "pos": "top" } },
    { "type": "wipe", "t": 19.0, "end": 25.9, "src": [660, 520, 600, 340], "at": [0.5, 0.27], "label": "現場" },
    { "t": 26.4, "end": 29.8, "style": "caption",  "text": "※個人の感想です" }
  ]
}
```

完全な例は `examples/script.example.json`(見本の動画の台本)。

**全体 / top level**

| 項目 | 中身 |
|---|---|
| `lang` | `"ja"` か `"en"`(`--lang` が優先) |
| `faces` | 隠したくない四角(顔など)。`{ name, t: [始まり, 終わり], rect: [x, y, 幅, 高さ] }`。`t` を省くとずっと。横と縦で違うなら `{ "landscape": [...], "portrait": [...] }` |
| `safe` | 安全な範囲の余白 `[左, 上, 右, 下]`。既定は横 5%、縦は上 240・下 460・左 60・右 180(1080x1920 のとき。ショート・リール・TikTok の UI を避ける控えめな値) |
| `fonts` | 字体の役ごとの指定。例 `{ "impact": "Dela Gothic One", "maru": "M PLUS Rounded 1c" }` |
| `telops` | テロップの配列(下) |

**数の書き方 / units**:`rect`・`src`・`at`・`safe` は、**1 以下なら画面に対する割合、1 より大きければ 1080 を短い辺とした px**(1920x1080 か 1080x1920 の座標。動画が 1280x720 や 4K でも同じ数で書く)。時刻は秒。

**テロップ共通 / every telop**

| 項目 | 中身 |
|---|---|
| `t` | 出る時刻(秒)。**声の出だしに合わせる** |
| `end` か `dur` | 消える時刻か長さ。省くと、字数から読める長さを決める(次の同じ場所のテロップの手前まで) |
| `text`・`text_en` | 文。`*語*` で囲むと強調(色と大きさが変わる)。`\n` で改行。英語は `text_en` |
| `style` か `emotion` | 型の名前(下の表)、または気持ち(`驚き`・`怒り`・`喜び`・`悲しみ`・`怖い`・`ツッコミ`・`ボケ`・`解説`・`心の声`・`疑問`・`絶叫`・`照れ`・`ドヤ`・`ショック`・`感動`・`爆笑`・`結論`。英語は surprise / anger / joy / sad / fear / retort / goofy / explain / thought …) |
| `pos` | 場所の名前:`bottom`(既定)・`top`・`center`・`top-left`・`top-right`・`bottom-left`・`bottom-right`・`left`・`right`・`note`。同じ帯で時間が重なるものは、自動で上下に積む(掛け合い) |
| `at` | 中心の場所 `[x, y]`。端に寄せるほど使える幅が狭くなる(近いほうの端までの 2 倍)。入らない字は 58% くらいまで自動で縮み、それでも入らなければ FAIL。書くと `pos` より優先し、自動の積み重ねをしない |
| `size` | 大きさの倍率(1 が型の既定) |
| `lines`・`maxWidth` | 行数の上限(既定:横 2・縦 3)、幅の上限(画面の幅に対する割合)。入らないときは字を自動で縮める |
| `color`・`fill`・`rot` | 一番内側の縁の色(話す人ごとに色を分けるとき)、塗りの色の並び、傾き(度) |
| `in`・`loop`・`out` | 出方・出ている間・消え方を型の既定から変える(名前は `node telop.mjs styles`)。`"loop": null` で動きを止める |
| `sfx` | 効果音の名前。`null` で無音。省くと型の既定 |
| `say` | 字幕での声の `[始まり, 終わり]`(`from-whisper` が入れる)。動画の音から声の出だしを測れないときだけ、「音とのずれ」をこれと比べる |
| `landscape`・`portrait` | 横だけ・縦だけで上書きする項目。例 `"portrait": { "at": [0.5, 0.4], "size": 0.7 }` |
| `fx` | 山場の演出の名前(1 つか配列)。`null` で型の既定も消す。下の「山場の作り方」 |
| `zoom`・`focus`・`center`・`board` | 寄る倍率(既定 1.15)、寄る先 `[x, y]`、集中線・光の中心 `[x, y]`、板の色か `"blur"` |
| `edge`・`plate` | 縁を 1 枚足す(`true` か太さ em)、字の下に帯を敷く(`"dark"`・`"light"`・色)。`fix` が自動で足す |
| `avoid` | `false` で、顔やほかのテロップを避ける自動の動き(場所・行数・大きさ)を止める |
| `only`・`skip` | `"only": "portrait"` で縦だけに出す。`"skip": true` で出さない |

**箱もの / box types**(`type` に書く)

| type | 項目 | 既定の場所 |
|---|---|---|
| `title` 見出し | `label`(小さい札。例「検証」)、`text` | 左上。省くと動画の最後まで出る |
| `side` サイドテロップ | `label`(例「このあと」)、`text` | 右上。同上 |
| `name` 人物紹介 | `name`、`role`(肩書き)、`color` | 左下寄り。`at` で人の近くへ |
| `wipe` ワイプの枠 | `src`(動画から切り出す四角)、`width`(画面の幅に対する割合。既定:横 0.2・縦 0.34)、`label`、`color`、`replay`(秒。その時刻の映像を見せ直す) | 右上。枠の中には、同じ動画の `src` の所が映る |

## 3. 型の選び方 / Choosing styles

`node telop.mjs catalog -o catalog.png`(英語は `--lang en`)で全部の見本を 1 枚にして、**見て選ぶ**。一覧は `node telop.mjs styles`。

| style | 使いどころ | 出方 → 間 | 音 |
|---|---|---|---|
| `normal` 通常 | 普通の台詞。全体の半分以上はこれでよい | 小さくポン | なし |
| `tsukkomi` ツッコミ | 相手の言動への指摘 | バン(大きく落ちてきて揺れる) | pashi |
| `tsukkomi-big` 大ツッコミ | 一番強い指摘。1 本の動画に 1〜2 回 | バン+爆発の形 | don |
| `quick` 速ツッコミ | 食い気味の短い一言 | 右から滑り込む | shu |
| `boke` ボケ | とぼけた発言 | ぼよん → ゆらゆら | boyon |
| `odoroki` 驚き | えっ!? | 文字が飛んで集まる | pon |
| `ikari` 怒り | 怒った台詞 | バン → ぷるぷる | gogo |
| `yorokobi` 喜び | やった! | 1 文字ずつ跳ねる → 波 | kira |
| `kanashimi` 悲しみ | 落ち込み | ゆっくり下がる+縦線 | shun |
| `kowai` 怖い | 不穏・恐怖 | ゆっくり+震え+赤い光 | hyuu |
| `kaisetsu` 解説 | 数字・補足の説明(帯つき) | 左から開く | pi |
| `kokoro` 心の声 | 声に出していない本音((…)が付く) | ゆっくり → 浮く | poron |
| `gimon` 疑問 | 問いかけ(「?」の飾りが付くので、文の ? は省く) | 傾いて入る | hate |
| `shout` 絶叫 | 叫び(だんだん大きくなる)。1 行向き | 伸びる → ぷるぷる | zuba |
| `hisohiso` ひそひそ | 小声 | 1 文字ずつ打つ | なし |
| `tere` 照れ | 照れ・謙遜 | ポン+/// | poron |
| `doya` ドヤ | 得意げ(金色) | 左から+光が走る | shakin |
| `gaan` ショック | 落胆 | 1 文字ずつ落ちる+縦線 | gaan |
| `narration` ナレーション | 語り | ふわっと | なし |
| `kandou` 感動 | しみじみ | ゆっくり寄る+光 | poron |
| `wara` 爆笑 | 笑い(1 文字ずつ色が違う) | 跳ねる | pafu |
| `ketsuron` 結論 | まとめ・結果発表(赤い帯) | 判子 | dodon |
| `sfx-don` / `sfx-puru` / `sfx-zun` 効果の文字 | ドーン・ぷるぷる・ズーン などの擬音。`at` で物の近くに置く | バン / ポン+ぷるぷる / 落ちる | don / puru / gaan |
| `caption` 注釈 | ※の小さい注意書き | ふわっと | なし |

### 山場の作り方 / Big moments(`fx`)

| fx | 起きること | 合う所 |
|---|---|---|
| `zoom` | `focus` へ一瞬で寄り、消えるまで寄ったまま(人の顔なら `zoom` 1.5〜2) | リアクション・ツッコミの顔、問題の物 |
| `shake` | 画面が揺れて止まる | 強いツッコミ・ぶつかる音 |
| `lines` | 集中線 | 叫び・一番の衝撃 |
| `flash` | 一瞬白く光る(1 秒に 3 回以上は FAIL) | 当たった・割れた瞬間 |
| `dark` | まわりを暗くする | 字と物だけを見せたい |
| `gloom` | 色が抜けて青く沈み、縦線が降りる | 絶句・落ち込み(暗くなるので、見せたい物がある場面には使わない) |
| `rays`・`kira` | 放射の光・桃色のきらきら | 発表・うっとり |
| `board` | 元の映像を縞の板(`board` に色)か、ぼかした元の映像(`"board": "blur"`)に替え、ワイプの窓だけを見せる | 物と顔を並べて見せる、まとめ |

- 山場は 1 分に 3〜5 か所。演出のない普通の台詞があるから効く。全体の半分を超えると点検が WARN を出す。大ツッコミ・絶叫・`sfx-don` には初めから軽い演出が付いている(要らなければ `"fx": null`)
- **顔に寄る**:`"fx": ["zoom","gloom"], "focus": [0.15,0.68], "zoom": 1.9`。字は顔の反対側に `at` で大きく(`size` 1.4〜2)置く。寄った端に、切れた人や字が残らない倍率・場所にする
- **板**:`"fx": "board"` のテロップと同じ時間に、`wipe` を 2 つ(見せたい物を大きく `width` 0.45〜0.6、話す人の顔を小さく 0.25〜0.35。`"in": "cut", "out": "cut", "sfx": null`)。字は窓の外に置くと、見せたい物を隠さない。窓の横の大ツッコミは 6 字くらいまで(長いと縮む)
- **山場では、その言葉が指す物を字で隠さない**。1 コマに大きい字は 1 つ。2 つ出すなら大きさを 2 倍以上変えるか、時間をずらす
- 最初の 2 秒は大きい字を 1 つに絞り、見出し(`title`)はその次の台詞から出す

決まり / Rules of thumb:

- **声に出た言葉は、その台詞の気持ちで型を選ぶ**。強い型(大ツッコミ・絶叫・驚き)は山場だけ。全部を派手にすると、どれも目立たなくなる
- 1 枚は横 20 字・縦 14 字までを目安に、長い台詞は 2 つに分ける。大事な 1 語を `*強調*` する(1 枚に 1 か所)
- 声にない情報(状況の説明・数字・心の声・擬音)を足すと番組らしくなる:`kaisetsu`・`kokoro`・`sfx-*`・`caption`
- 見出し(`title`)とサイドテロップ(`side`)は、ほぼ最後まで出し続け、「何の動画か」「このあと何が起きるか」を書く
- 人物紹介(`name`)は、その人が最初に話す台詞と同時に 2〜3 秒
- 効果音が多いと感じたら、`normal` 以外の一部に `"sfx": null`。全体の大きさは `--sfx-gain 0.3`(既定 0.5)
- **数字・肩書き・事実は作らない**。台本にない情報を足すときは、動画の中身かユーザーに確かめる

## 4. 命令 / Commands

```bash
node telop.mjs doctor                                   # 道具と字体 / tools and fonts
node telop.mjs styles                                   # 型・動き・音の一覧 / list
node telop.mjs catalog -o catalog.png [--lang en]       # 型の見本の絵 / picture of all styles
node telop.mjs from-whisper in.json|in.srt|in.vtt -o script.json [--max 14] [--portrait] [--lang en]
node telop.mjs hear   in.mp4 words.json -o hear         # 聞き違いを疑う表と、台詞ごとの音 / doubtful lines + clips
node telop.mjs snap   in.mp4 script.json [-o new.json]  # t を声の出だしに合わせる(順番を守り、1 つの出だしは 1 回だけ使う)
node telop.mjs check  in.mp4 script.json [--lang en] [--json result.json]   # 表。FAIL があると終了コード 1
node telop.mjs onsets in.mp4                            # 声の出だしの一覧と、直前の静けさの長さ / list of speech onsets
node telop.mjs fix    in.mp4 script.json [-o new.json]  # 背景で読めない字に縁・下敷きを足す / add outlines or plates
node telop.mjs verify in.mp4 out.mp4                    # 声・長さ・大きさが元のままか(render が自動で行う)
node telop.mjs sheet  in.mp4 script.json -o sheet [--debug]                 # 各テロップの静止画と、9 枚ずつのまとめ
node telop.mjs render in.mp4 script.json -o out.mp4 [--lang en] [--no-sfx] [--no-fx] [--sfx-gain 0.5] [--crf 18] [--from 10 --to 20] [--force]
node telop.mjs overlay in.mp4 script.json -o telop.mov  # 透明のテロップだけ(ProRes 4444。編集ソフトに重ねる用)
node telop.mjs hash   in.mp4 script.json                # 全コマの指紋。2 回動かして同じなら、絵は再現できている
node telop.mjs sfx all -o sounds/                       # 効果音を WAV で出す
```

- 共通:`--lang ja|en`、`--font-dir <字体のフォルダ>`。動画なしで点検・見本を作るときは `--size 1080x1920 --duration 30`
- `render` は先に点検し、FAIL があると止まる(そのまま出すなら `--force`)。音は元の声に効果音を足す(`--no-sfx` で足さない)。映像は H.264・元と同じ大きさとコマ数
- `--from`・`--to` で一部だけ書き出して、早く確かめられる
- `check` は背景の上の読みやすさも測るので、25 本で約 20 秒かかる。何度も直す間は `--fast`(読みやすさを測らない)
- 36 秒・1920x1080・30fps・演出入りの書き出しは、M5 の Mac で点検を入れて約 1 分 30 秒

## 5. 点検の表 / The check table

`check` は次を表にする。**FAIL は直す。WARN は見て、直すか理由を言えるようにする。**

| 種類 kind | 見ること | WARN | FAIL |
|---|---|---|---|
| はみ出し out | 安全な範囲・画面の外に出ていないか、入れるために縮めすぎていないか | 範囲から 2px 以上/75% 未満に縮めた | 画面の外/幅に入らない |
| 読む時間 read | 出ている秒に対する字数 | 日 7 字/秒・英 17 字/秒を超える、0.7 秒未満 | 日 12・英 28 を超える、0.4 秒未満 |
| 重なり overlap | 同じ時間に出るテロップどうし | 小さいほうの 2% 以上 | 25% 以上 |
| 通り道 path | 出てくる途中で、ほかのテロップ・ワイプ・`faces` の上を通らないか | 15% 以上(テロップ・ワイプは 0.1 秒以上、顔は 0.05 秒以上) | — |
| 読みやすさ legible | 実際のコマの上で、字とすぐ外の輪の色の差 ÷ ばらつき(短い辺 240px に縮めて測る) | 4.5 未満 | 2.4 未満 |
| 演出 fx | 演出の割合・点滅 | 全体の半分を超える | 1 秒に 3 回以上光る |
| 顔 face | `faces` の四角との重なり | 顔の 2% 以上 | 20% 以上 |
| 型の続き repeat | 同じ型の連続(`normal`・`narration`・`kaisetsu` は 8 回から) | 4 回 | 6 回 |
| 音とのずれ sync | 声の出だし(動画の音から測る。測れないときは `say`)と `t` の差 | 0.2 秒より遅い/0.35 秒より早い | 0.6 秒を超える |
| 英語 en | `--lang en` なのに `text_en` がない | ある | — |

- しきい値は `scripts/lib/check.mjs` の `LIMIT`
- 「通り道」は、大きく出て 0.1 秒で縮む `ban` でもよく出る。勢いを見せたい山場ならそのままでよい。表情を見せたい所だけ `"in": "pop"` などに替える
- 音とのずれは、0.12 秒以上の静けさのあとの音の立ち上がりを「声の出だし」とみなす。BGM が鳴り続ける動画では測れない(表に「見つからない」と出る)。そのときは `say` に Whisper の時刻を入れる
- 顔やほかのテロップにかぶるものは、自動で逃がす(`at` なし=場所・行数・大きさ、`at` あり=大きさと行数だけ)。何をどう動かしたかは表の下に出る。逃がしきれないものだけ WARN・FAIL になる
- 顔の四角は AI が動画のコマを見て書く(自動で顔を探す機能はない)。人が動く動画は、時間ごとに四角を分ける

## 6. 字体 / Fonts

このスキルは字体を**配らない・自動で取らない**。入っている字体から、役ごとに先頭のものを使う(`doctor` が表にする)。Mac はヒラギノ、Windows は游ゴシック・メイリオで動く。

番組らしさを上げるなら、無料の字体(SIL Open Font License)を**ユーザーが自分で選んで取る**。AI は候補を案内し、ライセンスは配布元のページで確かめてもらう:

| 役 role | 使う型 | 無料の候補(Google Fonts) |
|---|---|---|
| `impact` | ツッコミ・怒り・絶叫・効果の文字 | Dela Gothic One、M PLUS 1p |
| `gothic` | 通常・驚き・ショック・結論 | Noto Sans JP |
| `maru` | ボケ・疑問・照れ・ひそひそ | M PLUS Rounded 1c、Zen Maru Gothic |
| `pop` | 喜び・爆笑・ぷるぷる | RocknRoll One、Mochiy Pop One、Potta One |
| `mincho` | 悲しみ・怖い・心の声・ドヤ・感動 | Shippori Mincho B1、Noto Serif JP |
| 英語 | 全部 | Anton、Bangers |

取った `.ttf` / `.otf` を 1 つのフォルダに入れて `--font-dir fonts/` を付ける(パソコンに入れなくてよい。ファイル名から字体の名前を読む:`DelaGothicOne-Regular.ttf` → `Dela Gothic One`)。名前が合わないときは台本の `fonts` に書く。

## 7. 型・動き・音を足す / Extending

- **型を足す**:`player/styles.js` の `STYLES` に 1 行足す(字体の役・塗り・縁の重ね・影・光・傾き・出方・間・消え方・飾り・音)。項目の意味はファイルの頭の説明。足したら `catalog` で見る
- **動きを足す**:`player/telop.js` の `ANIM.in`・`ANIM.loop`・`ANIM.out` に関数を足す。`whole(p, em)` は全体、`char(p, i, n, seed, em)` は 1 文字ごと。返すのは `{ x, y, s, sx, sy, r, o, blur, clip, b }`。**時刻だけから計算する**(`Date.now()`・`Math.random()`・CSS の animation / transition を使わない。使うと絵が毎回変わる)
- **飾りを足す**:`player/telop.js` の `DECO` に、文字の箱 `{ w, h, em }` から SVG を返す関数を足す
- **効果音を足す**:`scripts/lib/sfx.mjs` の `SFX` に、`tone`(音程が動く音)と `noise`(色を付けた雑音)を組み合わせた関数を足す
- **箱ものの見た目**:`player/index.html` の CSS(`.b-title`・`.b-side`・`.b-name`・`.b-wipe`)

## 8. よくある失敗 / Common mistakes

- **全部の台詞を派手な型にする** → 山場だけにする。点検の「型の続き」は連続しか見ないので、全体の割合は自分で見る
- **`t` を字幕の時刻のまま使ってずれる** → Whisper の時刻は 1 秒単位に丸まることがある(見本では最大 0.8 秒ずれた)。点検の「音とのずれ」の「直し方」の秒に合わせる
- **長い文を 1 枚に入れる** → 自動で縮むが、75% 未満は読みにくい。2 つに分けるか `\n` で改行する
- **英語で字が詰まる** → 英語は幅を取る。`text_en` は短く言い換える(直訳しない)。箱もの(`name`・`title`)は特に短く
- **縦の動画で下に置きすぎる** → 縦は下 460px が UI に隠れる。`at` の y は 0.75 より上に
- **`at` を使ったテロップどうしが重なる** → `at` は自動で積まない。点検の「重なり」を見て動かす
- **ワイプの中に何も映らない(sheet の絵)** → sheet は枠だけを描く。中の映像は `render` で入る
- **大ツッコミ(爆発の形)が小さくなる** → 横の動画で左右に人がいると、下の中央では顔を避けて縮む。`"text": "画面ほぼ\n弾だぞ!", "at": [0.5, 0.42]` のように 2 行にして人の間か上へ置くか、`board` で窓の横に置く。縦では `"portrait": { "style": "tsukkomi" }`
- **画数の多い漢字がつぶれる** → 混んだ漢字は自動で 1〜2 段細い太さになる(太さが 1 つしかない字体では効かない)。それでもつぶれるなら、かなに開くか `size` を上げる
- **BGM 入りの動画で「音とのずれ」が出ない** → `say` に声の時刻を入れる
- **Chrome が起動しない** → Chrome を更新する。場所が違うなら `CHROME_PATH`。`doctor` で確かめる
- **実在の番組のロゴ・番組名・決まり文句の見た目をそのまま真似しない**。色と言葉は自分の動画のものにする

## 9. ファイル / Files

```
SKILL.md
LICENSE                      MIT
scripts/telop.mjs            命令の入口 / CLI
scripts/selftest.mjs         点検の自己点検(わざと壊した台本 21 個)
scripts/lib/browser.mjs      Chrome を直接動かす(npm なし)
scripts/lib/check.mjs        点検としきい値、声の出だしとの組み合わせ
scripts/lib/legible.mjs      背景の上での読みやすさ
scripts/lib/hear.mjs         聞き違いを疑う表
scripts/lib/audio.mjs        声を変えずに音を足す・書き出しの確認
scripts/lib/convert.mjs      字幕 → 台本の下書き
scripts/lib/sfx.mjs          効果音の合成
scripts/lib/util.mjs         共通の道具
player/index.html            描く画面と、箱ものの CSS
player/styles.js             型の一覧(ここに足す)
player/camera.js             寄り・揺れの式(画面と ffmpeg で共通)
player/telop.js              文字の組み方・動き・飾り・場所
examples/script.example.json 見本の動画の台本
```
