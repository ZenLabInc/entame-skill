---
name: manga-page-maker
description: "Manga Page Maker: panels, balloons, speed lines and screentone from one script. Turn pictures and dialogue into manga pages (PNG/PDF): slanted panels, spreads, 4-panel strips, webtoons, auto-sized balloons, speed lines, screentone, sound effects. Japanese right-to-left or English left-to-right. 絵とセリフから、読める漫画のページ(PNG・PDF)を組む。斜めのコマ割り・見開き・ぶち抜き・4コマ・縦スクロールのWebtoonに、縦書きとルビの吹き出し、集中線・トーン・描き文字を付け、読む順や文字のはみ出しを点検する。日本語の右開きも英語の左開きも、絵なしのネームも作れる。「漫画のページを作って」「この絵を漫画にして」「4コマにして」「ネームを切って」「make a manga page」と頼まれたときに使う。"
metadata:
  source: https://entame-skill.jp/s/es5pH2S2FR  # 元のスキル。改造して配るときも、この行は残してください
---

# manga-page-maker — 台本 1 つから漫画のページを組む / Build readable manga pages from one script

台本(JSON 1 つ)に「どのコマに・どの絵で・誰が・何を言うか」を書くと、コマ割り、吹き出し、効果線、トーン、描き文字まで組んで PNG と PDF を書き出す。同じ台本から、日本語版(右開き・縦書き)と英語版(左開き・横書き)の両方が出る。

*Write one JSON script: which panel, which picture, who says what. You get finished pages as PNG and PDF, in Japanese (right-to-left, vertical text) and English (left-to-right) from the same file. Every key is English, and `--lang en` prints the checks in English.*

**しないこと / Not included**:絵を描く AI は入っていない(自分の絵・写真・別の道具で作った絵を使う。なければ人形の下書きで組む)。動画にはしない。印刷所に出すデータの点検(背幅・奥付・ノンブル)もしない。

## 合格の条件 / Acceptance

1. 点検の表に NG が 1 件もない。残った「注意」は、理由を見て、そのままでよいと言える。/ The check table shows zero NG, and every remaining note has a reason to stay.
2. ページを初めて見る人が、番号なしで、コマと吹き出しを台本の順に読める。/ A first-time reader follows panels and balloons in script order without any numbers.
3. セリフだけを順に読んで、話が通じる。/ The story makes sense from the dialogue alone, read in order.
4. どの吹き出しも、顔・手・話の鍵になる物を隠していない。/ No balloon hides a face, a hand, or an object the story depends on.
5. 誰の声かが、尾の向きか置き場所で分かる。/ Every line can be matched to its speaker by its tail or position.
6. 全部の文字が、ふつうに見る大きさのまま読め、紙の端と見開きの中央にかからない。/ All text is legible at normal viewing size and stays off the trim edge and the fold.
7. 各ページで、いちばん見せたいコマがいちばん大きいか、いちばん目を引く。/ On each page the most important panel is the largest or the most striking.
8. 同じ人物が、どのコマでも同じ人に見える。/ Each character is recognizable as the same person in every panel.
9. 絵の中に、崩れた文字・縞(モアレ)・ぼやけた引き伸ばしがない。/ The art has no garbled lettering, moiré, or blurry enlargement.
10. 頼まれた版(言語・開く向き・ページ・4 コマ・Webtoon)が全部あり、開ける。/ Every requested version (language, direction, page, four-panel, webtoon) exists and opens.

## 要るもの / Requirements

- Node.js 22 以上(npm のパッケージは入れない)
- Google Chrome・Chromium・Microsoft Edge のどれか(画面は開かない)。見つからないときは環境変数 `CHROME` に実行ファイルの場所
- 字体は配らない。その PC にあるものから選ぶ。`node scripts/manga.mjs fonts`(英語は `--lang en`)で、選ばれた字体が出る。Linux で日本語の字体がなければ Noto Sans CJK JP と Noto Serif CJK JP を入れてもらう

ネットワークにはつながない。絵は 127.0.0.1 の中だけで読む。

## 手順 / Steps(AI の仕事)

`scripts/` はこの SKILL.md があるフォルダの中。

1. **話と絵を確かめる。** 絵があれば全部開いて見る。ユーザーに聞くのは、分からなくて困ることだけ(ページ数、日本語か英語か、本か Webtoon か)。話・セリフ・キャラは、もらったものをそのまま使う。足りない所だけ補い、補ったことを伝える
2. **ひな形を写す。**
   ```bash
   node scripts/manga.mjs init my/story.json --kind page      # ほかに yonkoma(4 コマ)、webtoon(縦スクロール)
   ```
3. **ネームを先に作る。** 絵を入れる前に、人形の下書きで割りとセリフを決める。
   ```bash
   node scripts/manga.mjs build my/story.json --draft
   ```
   出力の `page_01.png` を**開いて見る**。セリフだけを順に読んで話が通じるか、いちばん見せたいコマがいちばん大きいかを確かめる
4. **絵を入れる。** コマごとに `art.src`(台本からの相対の場所)、見せたい中心 `focus`、**顔の場所 `faces`** を書く(下の「絵」)。絵を開き、目で見て数字を書く。足りない絵はネームの人形で組まれる
5. **書き出して点検する。**
   ```bash
   node scripts/manga.mjs build my/story.json              # 日本語(右開き)→ my/story_ja/
   node scripts/manga.mjs build my/story.json --lang en    # 英語(左開き)→ my/story_en/
   ```
   表に **NG が 1 つでもあれば直して、もう一度**。終了コードは NG ありが 2、動かなかったときが 1
6. **目で見る。省かない。** `page_*.png` と `guide_*.png`(青い数字 = コマの順、赤い数字と点線 = セリフを読む順、緑の丸 = 顔、緑の点線 = 文字を置いてよい範囲)を開く。機械が見つけられないのは、吹き出しが手や大事な小物を隠している、`faces` の数字がずれている、描き文字が絵とけんかしている、の 3 つ
7. **「合格の条件」を 1 つずつ確かめて渡す。** `page_*.png`・`book.pdf` の場所と、残った「注意」を伝える

| オプション | 働き |
|---|---|
| `-o フォルダ` | 出力の場所(既定は台本の隣の `<台本の名前>_<言語>/`) |
| `--lang en` | その言語の文字を使う。`ja` は右開き、ほかは左開きになる(台本に `direction` があればそちら) |
| `--draft` | 絵を使わず、ネームの人形で組む |
| `--width 2400` | 1 ページの横の画素(既定 1600。4 コマは 1000、Webtoon は 800)。B5 を 350dpi で刷るなら 2508 |
| `--split` | 見開きを 1 ページずつにも分ける(PDF も分かれる) |
| `--bleed` | 塗り足し(3mm)つきで出す(`--split` で分けた PNG には付かない。PDF には付く) |
| `--slice 1280` | Webtoon を、コマと吹き出しをなるべく避けて、指定の高さ以下に切り分ける |
| `--no-pdf` | PDF を作らない |

`check` は表だけを出す。`layouts` は割りの型を全部絵にする。`tone 絵.png 出力.png` は 1 枚だけを白黒とトーンに変える。

## 台本 / The script

```json
{
  "size": "b5",
  "pages": [
    { "layout": "three-hit",
      "panels": [
        { "art": { "src": "art/run.png", "focus": [0.6, 0.35], "faces": { "mio": [0.64, 0.29, 0.11] } },
          "fx": [{ "type": "speed", "angle": 14 }],
          "text": [{ "who": "mio", "type": "shout", "text": { "ja": "間に合えッ!!", "en": "Come *ON!!*" } }],
          "sfx": [{ "text": { "ja": "ダダダ", "en": "DASH" }, "at": [0.3, 0.8], "size": 0.25, "angle": -12 }] },
        { "figures": [{ "id": "mio", "shot": "close", "face": "surprise" }], "text": "……!" },
        { "figures": [{ "id": "mio", "at": [0.3, 0.4] }, { "id": "ken", "at": [0.7, 0.4], "face": "angry", "look": -1 }],
          "fx": ["focus"], "text": [{ "who": "ken", "text": "遅い!" }, { "who": "mio", "text": ["ごめん!", "電車が……"] }] }
      ] }
  ]
}
```

- `panels` は**読む順**に並べる。右開きなら 1 つ目が右上、左開きなら左上に置かれる
- どの値も `{ "ja": …, "en": … }` と書けば言語で切り替わる(文字だけでなく `at` や `size` も)
- 座標は 0〜1。`[横, 縦]` で、横は**画面の左から**(右開きでも同じ)。コマの外へ出したいときは 0 未満や 1 より大きい数も使える
- 全体:`size` は `b5`(既定)・`a5`・`b6`・`us`(アメリカのコミック)・`yonkoma`・`webtoon`。`color` は `mono`(既定)か `color`(Webtoon の既定)。`direction` は `rtl` / `ltr`。`style` で `text`(文字の大きさ。B5 なら 43 = 4.3mm)・`rowGap`・`cellGap`・`line`・`tone`(網点の間隔)・`caps`(英語を大文字にする。既定 true)を変えられる
- ページ:`layout`、`title` と `head`(上に題の帯。`head` は高さ)、`paper: "black"`(コマの間を黒くする = 回想)

### 絵 / Art

| 項目 | 意味 |
|---|---|
| `src` | PNG・JPG・WebP |
| `focus` `anchor` `zoom` | 絵の `focus` の点を、コマの `anchor`(既定は中央)に置く。絵は必ずコマを埋める |
| `faces` | `{ "名前": [横, 縦, 半径] }`。絵の幅・高さを 1 とし、半径は**絵の幅**を 1 とした数。髪の生え際からあごまでが入る円。吹き出しがよけ、尾がここを向く。人がいない絵は `{}` |
| `avoid` | `[[左, 上, 幅, 高さ]]`。顔のほかに隠したくない所(手・小物) |
| `flip` | `true` で左右反転。`"ltr"` と書くと左開きのときだけ反転する。先に話す人を読み始めの側に置くために使う(文字が写った絵には使わない) |
| `tone` | 省くと、線とベタと網点に変える。`{ "ink": 0.5, "bright": 0, "levels": 4 }` で加減(線が細いときは ink を上げ、暗すぎるときは bright を 0.1 ずつ)。`"gray"` は灰色のまま、`"keep"` は何もしない |
| `cutout` | `true` で白い無地の背景を抜く。効果に `"back": true` を付けると人物の後ろに入る |

**ぶち抜き**(人物が枠を突き破る)は、コマに `"burst": { "src": "白い無地の背景の全身か上半身の絵", "at": [0.5, 0.4], "h": 1.25, "open": ["top"], "faces": {…} }`。`h` はコマの高さに対する大きさ、`open` は越えてよい辺(`top` `bottom` `left` `right` `start` `end`)。1 話に 1〜2 回まで。

### 吹き出し / Balloons

大きさも置き場所も書かなくてよい。文字の量から大きさを決め、顔・描き文字・ほかの吹き出しをよけ、読む順に並べる。

| `type` | 形 | 使う所 |
|---|---|---|
| `normal` | 丸 | ふつうの声 |
| `shout` | トゲ | 叫び・驚き |
| `whisper` | 破線 | 小声 |
| `electric` | 細かいギザギザ | 電話・テレビ・機械 |
| `thought` | 雲 | 考えごと |
| `inner` | 枠なし・白フチ | 静かな心の声 |
| `flash` | 放射状の細い線 | 衝撃を受けた心の声 |
| `narration` | 四角 | 語り・時刻・場所 |
| `title` | 大きい題字 | 題 |

- `who` は `faces` か `figures` の名前。画面の外の声は `who` を書かず `"tail": "start"`(読み始めの側)か `"end"`
- `"text": ["お断りします", "私が先です"]` と配列にすると、つながった吹き出しになる
- `{漢字|かんじ}` でルビ、`{ここ|・}` で傍点、`*強調*` で太い字。`\n` で行を変える(書かなければ文節で折る)
- 置き場所が気に入らないときだけ `at: [横, 縦]`(吹き出しの中心)を書く。`size: 1.2` で文字の大きさ
- 1 つの吹き出しは日本語 25 字・英語 12 語くらいまで。1 コマに 3 つまで

### 効果と描き文字 / Effects and sound effects

- `fx`:`focus` 集中線、`burst` 白い閃光、`flash` ベタフラッシュ(黒地に白)、`speed` 流線(`angle` と、線を引かない帯 `clear: [0.3, 0.7]`)、`gloom` 縦線、`hatch` カケアミ、`tone` 網点(`level`・`area`)、`grad` グラデーション(`from`・`level`)、`sand` 砂目、`sparkle` 光の粒、`snow` 雪。中心は省くと顔になる。変えるなら `at` と `r`(抜く範囲)、量は `density`
- `sfx`:`text`・`at`・`size`(コマの高さに対する 1 文字の大きさ)・`angle`・`style`。`heavy` 重い、`sharp` 鋭い、`hollow` 白抜き、`shake` 震え、`soft` 柔らかい。日本語は `vertical: true` で縦。枠からはみ出してよい(コマの中に収めるなら `"back": true`)

### ネームの人形 / Draft figures

`figures: [{ id, at, shot, pose, face, hair, look }]`。`shot` は `full` `knee` `bust` `close`、`pose` は `stand` `run` `reach` `point` `sit` `think` `cross` `cheer` `hold` `shrug`、`face` は `calm` `smile` `laugh` `angry` `determined` `surprise` `sad` `cry` `blank` `shy`、`hair` は `short` `long` `bun` `spiky` `slick` `bald` `cap`、`look` は -1(左)〜1(右)。背景は `draft: { scene: "street|room|city|sky", note: "夜の駅前" }`、物は `props: [{ name, at, size, shape: "round" }]`。`art` と両方書いておけば、`--draft` でいつでもネームに戻せる。

### Webtoon

`size: "webtoon"`。`layout` は書かない。コマごとに `height`(画素。横は 800)、`gap`(次のコマまでの空き)、`width`(`full` `inset` `left` `right` `center`)。`"zone": "below"` の文字はコマの下の空きに置く。ページの `bg` は色か、`[[0, "#fff"], [1, "#203050"]]` の濃淡。**空きの長さが時間の長さ**になる。会話は 80〜150、場面が変わる所は 300 以上、見せ場の前は 200 以上。落ちる・登る・振り返る場面は `height` を 1500 以上にする。

## コマ割りの選び方 / Choosing a layout

場面の気持ちから選ぶ。迷ったら `five-standard`。

| 場面の気持ち / Mood | `layout` | コマ | 作り |
|---|---|---|---|
| 話の始まり、場所を見せる / opening | `four-intro` | 4 | 横長の風景 → 斜めの 2 コマ → 事件の大ゴマ |
| ふつうの会話 / talk | `four-calm` `six-talk` | 4・6 | 縦の線を段ごとにずらす |
| 迷ったとき / default | `five-standard` | 5 | 横長 → 2 → 2 |
| 緊張が上がる / build-up | `five-build` | 5 | 小さく刻んで、最後に大きく |
| 一撃、驚き / hit | `three-hit` | 3 | 小 2 つで溜めて大ゴマ |
| 追う、走る、戦う / action | `four-chase` | 4 | 全部斜め |
| 間を置いて見せる / reveal | `two-reveal` | 2 | 静かな横長 → 裁ち落としの大ゴマ |
| 静けさ、余韻 / quiet | `three-steps` | 3 | 横長 3 段 |
| オチ、あぜん / punchline | `four-punch` | 4 | 見せる → 小さい反応 2 つ → 余韻 |
| 締め、温かい終わり / ending | `three-warm` | 3 | 見せる → 反応 → 大ゴマ |
| 人物の登場 / entrance | `splash` `pillar-start` | 1・4 | 全面、または縦長 1 本 + 3 段 |
| 対決 / clash | `spread-clash` | 5 | 見開きの上段を通しで使う |
| 世界を見せる / vista | `spread-vista` | 3 | 見開き 1 枚 + 小コマ 2 つ |
| 4 コマ / gag strip | `yonkoma` | 4 | 起・承・転・結 |

- **大ゴマは 1 ページに 1 つ。** 全部大きいと、どれも大きく見えない
- 斜めの線は、動きや感情があるコマだけに使う。会話が続くページは水平・垂直
- ページの最後のコマには、めくりたくなる一言・視線・音を置く。答えは次のページの最初に見せる
- 同じ大きさの顔を続けない。引き(場所)→ 中 → 寄り(目・手)と変える
- 見開きの右ページと左ページは、右開きなら右が先

型にない割りは、`layout` に直接書く。`rows` は上から、`cells` は読む順。`h` と `w` は比、`slant` は線の傾き(0.03〜0.15)、`bleed` は紙の端まで広げる辺。コマの中をさらに `rows` で分けられる。

```json
"layout": { "rows": [
  { "h": 1.2, "slant": 0.05, "cells": [{ "w": 1.4, "slant": 0.1 }, { "w": 1 }] },
  { "h": 1.6, "cells": [{ "bleed": ["bottom", "start", "end"] }] } ] }
```

## 点検 / Checks

`場所` の `p2-3` は、`pages` の 2 つ目の 3 コマ目(紙のページ番号ではない)。

| 番号 | 見つけること | 直し方 |
|---|---|---|
| T1 | 文字が吹き出しからはみ出す | `box` を消す(大きさは自動)か、文を短くする |
| T2 | 文字が小さい(B5 で 2.5mm、Webtoon で 22px 未満) | `size` を上げる。入らなければセリフを削るか、コマを大きくする |
| T3 | 文字が紙の外、または端から 3mm 以内 | `at` を内側へ |
| B1 | 吹き出しが顔にかかる | `at` を消して自動に戻す。それでも出るなら、`focus`・`zoom` で顔を端へ寄せるか、コマを大きくする |
| B2 B3 B4 | 吹き出しどうしの重なり・描き文字を隠す・隣のコマに入る | セリフを減らす、`sfx.at` を動かす |
| R1 | 吹き出しの読む順が逆 | `text` の順を直す。人物の左右が逆なら `flip` |
| P1 P2 | コマの重なり・紙の外・細すぎ | `free` の数字を直す |
| P3 | コマの間が十字にそろい、横に読むか縦に読むか迷う | 段ごとに `w` の比を変えて、縦の線をずらす |
| P4 | 目が進む順が台本と違う | コマの並びを直す |
| P5 | 文字・顔が見開きの中央にかかる | 左右どちらかへ動かす |
| E1 E2 E3 | 描き文字どうしの重なり・顔を隠す・紙の外で切れる | `at`・`size` を変える |
| A1〜A4 | 絵がない・引き伸ばしすぎ・顔の場所がない・背景が抜けない | 表の文のとおり |
| C1 | セリフが多い | 削る。説明は絵に任せる |
| S1〜S3 | 台本の書き間違い・コマの数が合わない | 表の文のとおり |
| F1 | 字体がない | 字体を入れるか `fonts` に名前を書く |

点検が働くことは `node scripts/manga.mjs check examples/broken.json` で確かめられる(わざと壊した台本。NG がたくさん出れば正しい)。

## よくある失敗 / Common mistakes

- **顔の数字を見ないで書く。** `faces` がずれると、点検は OK なのに顔が隠れる。必ず `guide_*.png` で緑の丸が顔に乗っているかを見る
- **話す順と立ち位置が逆。** 右開きでは先に話す人を右に、左開きでは左に。`flip: "ltr"` で両方に合わせられる
- **効果線を全部のコマに付ける。** 集中線は 1 ページ 1〜2 コマ。静かなコマがあるから効く
- **網点の PNG をあとで縮める。** 縞(モアレ)が出る。要る大きさを `--width` で指定して書き出し直す
- **カラーの絵が真っ黒になる。** `tone.bright` を 0.1〜0.2 に。線が弱いなら `ink` を 0.7 に
- **英語版がきつい。** 英語は日本語より場所を取る。直訳せず、短い話し言葉にする
- **ぶち抜きの背景が抜けない。** 白い無地の背景で描いた絵を使う。白い服まで抜けるときは `tol` を 12 くらいに下げる
- **字を絵の中に描かせる。** 絵を作る AI に看板やセリフを描かせると字が崩れる。文字は全部この台本で入れる

## 権利 / Rights

自分で描いた絵か、使ってよい絵だけを使う。既存の漫画の絵・キャラ・ロゴを写さない。実在の人の写真は、本人の同意があるものだけ。絵と字体は、それぞれの決まりに従う。このスキルは MIT ライセンス。
