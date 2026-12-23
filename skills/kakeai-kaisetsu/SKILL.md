---
name: kakeai-kaisetsu
description: "Two-character explainer video from a topic or script. Give it a topic or script to render a 1920x1080 explainer with two talking characters, voices, lip sync, subtitles, diagrams, music and checks, all on your PC. VOICEVOX voices supported. 題材か台本を渡すと、2 人のキャラが掛け合う解説動画(1920×1080 の mp4)を 1 本作ります。掛け合いの台本、2 人分の声、立ち絵の口パクとまばたき、縁取りの字幕、話に合わせて出る図、BGM と効果音、書き出し、自動点検まで、手元の PC だけで無料でできます。「〇〇を解説する掛け合い動画を作って」「ずんだもん解説みたいな動画を作って」「この文章を 2 人の会話の動画にして」「ゆっくり解説風にして」と頼まれたときに使います。"
metadata:
  source: https://entame-skill.jp/s/9TvjEpgriU  # 元のスキル。改造して配るときも、この行は残してください
---

# kakeai-kaisetsu(2 人が掛け合う解説動画を、台本から 1 本作る)

## 入れるとき

AI へ:ファイルが多いので、**SKILL.md だけを書いたら、残りは書き写さずに**、次の 1 行で配布ページからそのまま取り出す(このスキルのページだけを読む。Node 22 以上が要る)。最後の `"スキルのフォルダ"` は、この SKILL.md を置いたフォルダの場所に替える。先頭の `metadata` の `source` の行を消さない。取り出せないときは、貼られた文のとおりに 1 つずつ作る。

```
node -e 'const fs=require("fs"),p=require("path"),d=p.resolve(process.argv[1]),u=fs.readFileSync(p.join(d,"SKILL.md"),"utf8").match(/https:\/\/entame-skill\.jp\/s\/\w+/)[0];fetch(u,{headers:{accept:"text/markdown"}}).then(r=>r.text()).then(t=>{let n=0;for(const m of t.matchAll(/^=+ ファイル: [^\/\n]+\/(.+?) =+\n([\s\S]*?)\n=+ ここまで =+$/gm)){const f=p.resolve(d,m[1]);if(!f.startsWith(d+p.sep))continue;fs.mkdirSync(p.dirname(f),{recursive:true});fs.writeFileSync(f,m[2]+"\n");n++}console.log(n+" 個のファイルを入れました")})' "スキルのフォルダ"
```

**ファイルは全部で 24 個**。「24 個のファイルを入れました」と出たか確かめ、続けて `node スキルのフォルダ/scripts/kakeai.mjs doctor` を実行する(足りないファイルの名前が出る)。

## このスキルですること

AI の仕事は **台本の JSON を 1 つ書くこと** と、**できた画面を見て確かめること**。画面・声・口パク・図・音・点検はスクリプトがする。HTML や動画の編集を自分で書き起こさない。

```
題材 → 事実を調べる → daihon.json を書く → lint → still(絵を見る)→ render(声・点検・書き出し)→ コマを見る → 渡す
```

スクリプトは、このスキルのフォルダの `scripts/kakeai.mjs` だけを使う。**ユーザーの作業フォルダにいるまま**、スキルのフォルダの場所を付けて呼ぶ(下の `scripts/` は実際の場所に読み替える)。スキルのフォルダの中には何も作らない。

## 1. 入れる物(最初の 1 回)

| 物 | 確かめ方 | なければ |
|---|---|---|
| Node 22 以上 | `node -v` | Mac `brew install node`、Windows `winget install OpenJS.NodeJS.LTS`、Linux は https://nodejs.org/ |
| ffmpeg | `ffmpeg -version` | Mac `brew install ffmpeg`、Windows `winget install Gyan.FFmpeg`、Ubuntu `sudo apt install ffmpeg` |
| Google Chrome | — | https://www.google.com/chrome/ (Chromium・Edge でもよい。別の場所なら環境変数 `CHROME_PATH`) |
| 声(下のどちらか 1 つ) | `node scripts/kakeai.mjs doctor` | 下の「声を入れる」 |

`npm install` は要らない。Linux は日本語の太い文字 `fonts-noto-cjk` も入れる。最後に `doctor` を実行し、× がないことを確かめる。

### 声を入れる(どちらか 1 つ。どちらも無料・手元で動く)

**A. Irodori-TTS**(台本の `"engine": "irodori"`。既定)。MIT ライセンス。声を文章で注文できる。Python 3.12 以上と、Apple シリコンの Mac か NVIDIA の GPU がおすすめ。モデルは合わせて約 5GB。

1. [uv](https://docs.astral.sh/uv/) を入れる(Mac `brew install uv`、Windows `winget install astral-sh.uv`)
2. ユーザーに「約 5GB 使う」と伝えて了解をもらい、置きたい場所で実行する
   ```
   git clone https://github.com/Aratako/Irodori-TTS.git
   cd Irodori-TTS
   uv sync --extra cpu      # Mac はこれ(GPU も使われる)。NVIDIA は cpu の代わりに cu128
   ```
3. 入れた場所を環境変数で渡す(毎回):Mac・Linux `export IRODORI_DIR=/入れた/場所/Irodori-TTS`、Windows(PowerShell)`$env:IRODORI_DIR="C:\入れた\場所\Irodori-TTS"`
   (`IRODORI_LOCK` は、同じ PC で**ほかの作業も同時に Irodori-TTS を使う人だけ**。両方で同じファイルの場所を書くと、順番を待ち合わせる。普通は要らない)
4. モデルは最初に声を作るときに自動で入る(1 回だけ。数分〜十数分)

**B. VOICEVOX**(`"engine": "voicevox"`)。公式サイト https://voicevox.hiroshiba.jp/ から入れて、**アプリを起動したまま**にする。GPU がなくても速い。ずんだもん・四国めたんなどの声が使える。
- 「VOICEVOX:ずんだもん」のような**クレジットが必要**。このスキルは動画の最後の画面に自動で入れ、説明欄に貼る文を `credits.txt` に出す。話者ごとの利用規約は公式サイトで確かめるようユーザーに伝える
- **声とキャラの絵は別の物**。ずんだもんなどの絵はこのスキルに入っていない。使うなら、ユーザーが規約を確かめて用意した絵だけ

## 2. 聞くこと(足りないときだけ)

- 題材か台本。**あれば聞かずに始める**
- キャラ:言われなければ同梱の 2 人(`builtin:kurumi` 元気なリスのクルミ/`builtin:gin` 落ち着いた銀ぎつねのギン)。**声だけ替える**(ずんだもんの声で、など)なら `"A": {"chara": "builtin:kurumi", "voice": {"voicevox": {"speaker": "ずんだもん", "style": "ノーマル"}}}` と書く。ユーザーの絵を使うなら 6 へ
- 長さ:言われなければ **3 分前後**。台詞の数は声で違う:**irodori は 48〜52 個**(間も入れて 1 台詞 約 3.3 秒)、**voicevox は 56〜62 個**(約 2.7 秒)。ほかに章の札・題名・終わりの画面で 15 秒ほど。2 分半なら irodori 約 40 個・voicevox 約 45〜50 個。`lint` が見込みの長さを出す

## 3. 事実を調べる(AI の仕事)

- 話に使う事実は、書く前に**信頼できる資料(公的機関・大学・本人や企業の公式発表・百科事典など)で確かめ**、台本の `sources` に名前と URL を書く(最大 5 つ。最後の画面に出る)
- **確かめられない数字・日付・人名は書かない。** 覚えているだけの数字を使わない。説が分かれることは「〜と言われている」と書く。調べる手段がないときは、ユーザーにもらった文章にある事実だけを使い、そう伝える
- 棒グラフ(`bar`)は、資料にある数字だけ。`note` に出どころを書く(必須)
- 人や会社への悪口、政治の主張、医療の助言にしない。ほかの動画の台本を写さない

## 4. 台本を書く

`node scripts/kakeai.mjs new 作るフォルダ` で見本の `daihon.json` ができる。**中身を全部、題材に合わせて書きかえる**。同梱の見本は `examples/daihon.json`。

### 掛け合いの型

- 1 人が**ボケ・質問**、もう 1 人が**説明・ツッコミ**。視聴者の「なんで?」を質問役が先に言う
- **つかみ(opening)は 3〜4 台詞**:身近な「あれ?」か意外な事実から始める。あいさつは題名のあと。**順番は「つかみの章 → 題名の画面(自動で 3 秒)→ 1 つ目の章」**。題名の画面と章の札と終わりの画面は自動で入るので、台詞で書かない
- 章は 3〜5 個。1 章 = 1 つの問いと答え。6〜10 台詞
- **説明は 2 台詞まで続けたら、相手が反応する**(言いかえる・驚く・まちがえる・つっこむ)。3 台詞以上の独り言にしない(ツッコミの 1 言は数えない)
- 笑い(ボケ → ツッコミ)は **1 章に 1 回**、全体で 3〜5 回。説明が終わった所に置く。ツッコミは 12 字以内
- 最後は「まとめ」の章:要点を 3 つと、今日から使える一言
- 1 台詞は **15〜32 字**(上限 46 字)。長ければ 2 つに分ける。「、」は意味の切れ目だけ(多いと話し方が遅くなる)

### daihon.json の形

```json
{
 "title": "空はなぜ\n{青い}の?",          ← 30 字まで。\n で改行、{ } が強調
 "subtitle": "太陽の光は、白いのに?",     ← 20 字くらいまで(なくてよい)
 "icon": "sun",
 "theme": {"scene": "lab", "color": "blue"},
 "engine": "irodori",
 "bgm": "pop",
 "cast": {"A": "builtin:kurumi", "B": "builtin:gin"},
 "left": "A",
 "sources": [{"name": "資料の名前", "url": "https://…"}],
 "figures": { "図の名前": {"type": "…", …}, … },
 "chapters": [
  {"opening": true, "lines": [ 台詞, … ]},
  {"title": "章の題(14 字まで)", "lines": [ 台詞, … ]}
 ]
}
```

(← の説明は実際の JSON には書かない)

- `subtitle`:題名の画面に出る一言。**答えを先に言わず、続きが見たくなる問い**にする(×「じつは外側からです」 ○「なぜ真ん中だけ冷たいの?」)
- `title_image`:題名の画面のまん中に大きく出す絵(背景が透明の PNG がきれい。使ってよい画像だけ)。なければ `icon` が大きく出る。章にも `"icon"` を付けると、章の札に出る
- `theme.scene`(部屋の背景):`lab` 科学 / `tech` 技術 / `history` 歴史 / `kitchen` 料理・暮らし / `study` そのほか
- `theme.color`:`violet` `blue` `teal` `orange` `rose` `green`。`bgm`:`pop` `calm` `tech` `off`、または曲のファイル(使ってよい曲だけ)
- `ending`:終わりの画面の字幕帯に出る言葉(なければ「ご視聴ありがとうございました!」)。`credits`:クレジットに足す文(使った画像の出どころなど)

### 台詞

```json
{"who": "B", "text": "{青い光}が、ほかの色より強く散らばるんだ。", "say": "あおいひかりが、ほかのいろよりつよくちらばるんだ。",
 "face": "point", "listener": "surprise", "fig": "shikumi", "show": 3, "show_on": "青い"}
```

| 項目 | 意味 |
|---|---|
| `who` `text` `say` | **必須**。話す人/字幕(`{ }` で囲んだ語が黄色く大きくなる。1 台詞に 1 か所)/**読みを全部かなで**(口の形に使う。数字・英字もかな。助詞の「は」「へ」はそのまま) |
| `speak` | 声に読ませる文。**読みまちがえやすい語だけ**かなに直した字幕の文を書く(例:字幕「FDAは3つ」→ `speak`「エフディーエーはみっつ」)。英字・単位・記号・「〜」・人名・地名・同じ字で読みが 2 つある語(「中」「何」「方」「辛い」など)があれば書く |
| `face` | 話す人の表情:`normal` `happy` `surprise` `trouble` `think` `angry` `point`(指さし)。**同じ表情を 3 回続けない**。ユーザーの絵では、キャラの JSON の `poses` に付けた名前(`cheer`・`cry` など何でもよい)がそのまま使える |
| `listener` | 聞いている人の表情。**2〜3 台詞に 1 回は付ける**(驚く・困る・考える・喜ぶ)。付けないと棒立ちに見える。大事な台詞とツッコミには必ず |
| `mark` | 頭の横のマーク:`!` `?` `!?` `sweat` `spark` `anger` `note` `idea` |
| `tsukkomi` | `true` で、その台詞の間だけ**専用の画面**になる(言葉が画面いっぱいの描き文字になり、言う人が大きく寄り、相手がのけぞる。集中線・ゆれ・効果音つき。図と字幕帯は隠れる)。`mark` は言う人のこめかみに出る(なければ怒りのマーク)。**12 字以内**(20 字を超えると止まる)。`{ }` の境目で行が分かれるので、`{照れる所}じゃないよ!` のように付けるときれい。相手の `listener` に `surprise` や `trouble` を必ず付ける |
| `pause` | 台詞のあとの間(秒)。普通は書かない(0.2 秒)。ツッコミのあと 0.4〜0.5、クイズの答えの前 0.6 |
| `fig` | 図を出す。**次に変えるまで出たまま**(章が変わると消える)。`null` で消す |
| `show` | 図の **何番目の項目まで出すか**。台詞に合わせて 1 つずつ増やす(1 から 3 へ飛ばしてもよい。2 と 3 が続けて出る)。書かなければ 1 つ目から出る。**1 つ目は図と同時に出るので、質問の台詞で答えの図を出さない**(答えが先に見える。答えの台詞で出す)。`0` は見出しだけ(1 台詞まで。長いと画面が寂しい)。**図を替える前に、最後の項目まで必ず出す**(下の表の右の列が最後の番号。出し切らないと lint で止まる) |
| `show_on` | 字幕のその語を言うころに出す(なければ台詞の頭)。**図の 1 つ目の項目には効かない**(板が空にならないよう、図と同時に出る)。字幕にある通りに書く。`{ }` は付けない(`{青い光}が` の「光が」のように、`{ }` をまたぐ語でもよい) |
| `tag` `style` | irodori の演技。`tag` は英語(`"whispering"`)、`style` は日本語。普通は要らない |

### 図(`figures`)

**台詞 3〜4 個(15 秒まで)で次の図に変える**(3 分で 8〜12 枚)。同じ型を 3 回続けない。比べる話は `versus`・`table`、順番は `steps`、年は `timeline`、数字は `number`・`bar`、山場の前に `quiz`。文は短く(項目 8〜16 字)。図の文にも `{強調}` が使える。

| type | 書くもの(★は必須) | 項目の数え方(`show`。**最後の番号まで出す**) |
|---|---|---|
| `title` | ★`text` `sub` `icon` | 1 本文、2 sub(`sub` を書いたら 2 まで) |
| `bullets` | ★`head` ★`items` 2〜5 個(文字か `{"text","icon","sub"}`) | 1 個ずつ |
| `table` | ★`head` ★`cols` 2〜4 列(左上は `""`)★`rows` 2〜5 行。`◎ ○ △ ×` は色が付く | 1 行ずつ |
| `versus` | ★`head` ★`left` ★`right`(`{"title","icon","items":[1〜4 個]}`)`verdict`(下の結論) | 1 左、2 右、3 結論 |
| `steps` | ★`head` ★`items` 2〜4 個(`{"icon","text","sub"}`) | 1 個ずつ |
| `timeline` | ★`head` ★`items` 2〜5 個(`{"year","text","sub","icon"}`) | 1 個ずつ |
| `bar` | ★`head` ★`items` 2〜6 本(`{"label","value","hl":true}`)`unit`(5 字まで。値と合わせて 13 字まで)★`note`(数字の出どころ。36 字まで)。label は 10 字まで。値の見せ方を変えるなら `"show":"約2億"` | 1 本ずつ |
| `number` | ★`head` ★`value`(文字)`unit` `text` `icon` | 1 数字、2 説明(`text` を書いたら 2 まで) |
| `term` | ★`word` `read`(ふりがな)★`mean` `icon` | 1 語、2 意味(必ず 2 まで) |
| `quote` | ★`text` ★`by`(要約なら「〜より要約」と書く) | 1 文、2 出どころ(必ず 2 まで) |
| `quiz` | ★`q` ★`choices` 2〜4 個 ★`answer`(正解は何番目か。1 から) | 1 問題、2 正解(必ず 2 まで) |
| `image` | ★`src`(png・jpg。使ってよい画像だけ)`caption` `credit` `head` | 1 絵、2 説明 |
| `svg` | ★`src`(自分で描いた SVG のファイル)`head` | `data-i` の番号 |

`head` は 14 字くらいまで。`icon` は次から選ぶ(ほかの名前は使えない):
bulb question check cross warning star heart magnifier clock calendar book scroll coin chart person people house globe phone laptop chip robot cloud lock battery bolt rocket gear crown castle sword ship map fire pot pan knife bowl egg fish meat carrot salt water ice snow thermo microwave flask atom magnet sun moon planet car train tree leaf food speech flag target up down

**`svg`(しくみの絵)**:いちばんの見せ場に 1〜3 枚あると、動画の質がはっきり上がる。**アイコンを並べるのではなく、題材そのものを大きく 1 つ描き、その上で順に変化が進む絵**にする(例:断面図に、波が当たる → 中の粒がふるえる → 赤くなる)。ユーザーの絵や写真があれば `<image href="e.png" width="…" height="…"/>`(SVG のファイルからの場所)で下敷きにし、色・矢印・札を重ねる。`viewBox="0 0 900 610"`、線は `#2b2440` で太さ 6〜10、角は丸く、塗りは明るい色、文字は `font-size` 32 以上で絵の外に出さない。順に出す部品を `<g data-i="1">`、`<g data-i="2">`…で囲む(付けない部品は最初から出る)。`data-in="1.2"` でその秒数をかけてゆっくり現れる。`data-anim="shake|pulse|float|rise|spin|flow"` を付けた部品は動く(`rise` は湯気、`flow` は点線用。絵の端で切れないよう、動く部品は端から 40 以上離す。`transform` を持つ部品には、外側の `<g>` に付けない。内側に `<g data-anim>` を作る)。

## 5. 作る

```
node scripts/kakeai.mjs lint   daihon.json            # 台本の検査(数秒)。× が 0 になるまで直す
node scripts/kakeai.mjs still  daihon.json --novoice  # 声なしで全部の台詞の絵を出し、画面を点検する(20 秒ほど。× があれば終了コード 1)
node scripts/kakeai.mjs render daihon.json            # 声 → 点検 → 書き出し → できた動画の点検
```

1. **lint**:どの章のどの台詞の何を直すかが出る。「注意」も読み、直した方がよければ直す
2. **still**:はみ出し・重なり・文字切れの点検の結果が出る。**× が 0 になってから render に進む**(render も、声を作る前に同じ点検をして、× があれば止まる)。`daihon_out/stills/ichiran1.jpg`〜(9 枚ずつの一覧)を**必ず絵として開いて見る**。見る所:話と図が合っているか/図の項目が話より先に出ていないか/折り返しが変でないか/同じ図が長く続いていないか/`svg` の部品が重なっていないか/表情が話と合っているか。気になる台詞は `--line 7,12` で大きく出す。各コマの秒と、一覧の何枚目かは `daihon_out/stills/times.tsv` に出る(`--novoice` の秒は仮。動画から切り出す秒は声ありの still で見る)
3. **render**:3 分の動画で、声(irodori)が 4〜8 分、書き出しが 2〜5 分くらい(M5 の Mac。ほかの重い作業と重なると延びる)。**長いので裏で実行し、終わるまで待つ**。画面の点検は声を作る前に済むので、そこで止まっても声の時間は無駄にならない。声のあとの点検で × が出たら書き出さずに止まるので、`daihon.json` を直してもう一度(作った声は使い回すので速い)
   - 遅い・重いときは `--workers 2`(既定 3)。一部だけ試すときは `--from 0 --to 30`
4. **コマを見る**(点検が合格でも必ず):`node scripts/kakeai.mjs still daihon.json` をもう一度実行し、一覧を見る。続けてできた動画からも抜いて見る:`ffmpeg -i daihon_out/video.mp4 -vf "fps=1/2,scale=480:-1,tile=5x6" daihon_out/koma%02d.jpg`(2 秒おき。できた画像を全部見る)。見る所:崩れ、空の板、**1 項目だけの画面が 10 秒以上続いていないか**。崩れがあれば直して書き出し直す

できる物(`daihon_out/`):`video.mp4`(完成)、`credits.txt`(説明欄に貼るクレジットと参考)、`check.json`・`check_video.json`(点検の結果)、`stills/`、`voice/`(台詞ごとの声)。

### 点検の見方

字幕のはみ出し・重なり(字幕・図・立ち絵・札)・文字切れ・小さすぎる文字・文字の欠けは、全部の台詞の画面をブラウザで組んで実測する。声と口は 10 ミリ秒ごとに比べる。書き出したあと、長さ・音量(-14 LUFS ±1)・声とコマの位置も測る。**`→ 合格` が 2 つ(点検・動画ファイルの点検)出て、終了コードが 0 のときだけ「できた」と言う。** 不合格のまま `--nocheck` で書き出して渡さない。

AI は声を聞けない。**読みまちがいは点検では分からない**ので、「聞いて、読みがおかしい台詞があれば教えてください」とユーザーに伝える。直すときは、その台詞の `speak` をかなにするか、`"seed": 2` を足して render し直す(その台詞だけ作り直す)。

### 渡すとき

動画の場所・長さ、点検の結果(数)、参考にした資料、`credits.txt` の中身、AI の声であること、を短く伝える。

## 6. ユーザーの絵で作る(立ち絵)

背景が透明の PNG が 1 枚あればよい(正面向き、足まで、2 人とも同じくらいの大きさがきれい)。表情違いの絵があれば表情ごとに割り当てる。権利のある絵だけを使う。キャラごとに JSON を 1 つ作り、台本の `cast` にその場所を書く(`"A": "chara/momo/chara.json"`。台本からの場所)。

```json
{
 "name": "モモ", "color": "#d6457f",
 "poses": {
  "normal":   {"img": "normal.png",   "mouth": [0.50, 0.48, 0.08, 0.03], "eyes": [[0.39, 0.40, 0.12, 0.14], [0.61, 0.40, 0.12, 0.14]]},
  "surprise": {"img": "surprise.png", "mouth": [0.50, 0.50, 0.08, 0.08], "eyes": [[0.39, 0.40, 0.12, 0.14], [0.61, 0.40, 0.12, 0.14]]}
 },
 "voice": {"irodori": {"caption": "明るく元気な若い女性の声。", "style": "楽しそうに、はきはきと話す。"}, "voicevox": {"speaker": "四国めたん", "style": "ノーマル"}}
}
```

1. 絵を見て、口と目の `[中心x, 中心y, 幅, 高さ]` を決める(絵の左上が 0,0、右下が 1,1)。**枠は、元の口・目の線が全部入り、髪や輪郭には触れない大きさ**。元の口は肌の色で消され、声に合わせて動く口が描かれる
2. `node scripts/kakeai.mjs face chara.json --out face_check` で、表情ごとの拡大画像が出る。左が枠(赤=口、青=目)と目盛り、右が「あいうえお・閉じた口・半目・閉じ目」の仕上がり。**全部の表情の画像を見て**、元の線が残る・枠がずれている・髪まで消えるなら、数字を直してもう一度(普通 2〜3 回で合う)
3. 画像の下半分に、白い所の候補が番号つきで出る(位置は文字でも出る)。**切り抜きの残り**(腕や脚の間、髪の外側の白い地)の番号だけを `"erase": [[x, y], …]` に書いて消す。目・服・靴下・ひもの白は書かない
4. 使える表情は `normal`(必須)だけ。ほかの名前は**自由に付けられる**(`poses` に `"cheer": {…}` と足せば、台詞の `face`・`listener` に `cheer` と書ける)。4 の表にある名前が無いときは `normal` になる。絵がたくさんあるなら、喜ぶ・驚く・困る・考える・手を振る・拍手など、**動きの違う絵を 6 枚以上**入れると、動画がにぎやかになる

| 足せる項目 | 意味 |
|---|---|
| `poses.*.mouth_open` `mouth_half` `mouth_closed` `eyes_closed` | 口の開閉・目閉じの差分の PNG がある人用(同じ大きさの全身の絵)。`mouth`・`eyes` の代わりに使う |
| `poses.*.points` | 腕で横を指している絵に、指している向き `"left"` か `"right"`(絵を見たままの左右)。いつも相手の方を向くように反転する |
| `poses.*.smile` | 話していないときの口角(1 笑う〜 0 まっすぐ〜 -1 下がる)。泣く・困る絵は `-0.6` くらい |
| `style.thin` | 絵のフチが太すぎるとき、外側を細くする量(3〜6。1024px の絵での px) |
| `poses.*.eyes` を書かない | まばたきしない(前髪が目にかかる絵、目を閉じた絵) |
| `style.mouth_size` | 話すときの口の幅(0.075 が既定)。`style.mouth_line` `mouth_in` `tongue` `eye_line` は線と塗りの色 |
| `hide` | 下から何割を机に隠すか(0〜0.5)。背の高い絵は自動で 0.3 |
| `flip` | `true` で左右を反転 |
| `color` | 字幕の縁と名札の色。白い字が読める濃さ。2 人で違う色に |

声(irodori):`caption`(声の説明文)から最初に 1 本だけ声の見本を作り、以後その見本を真似させるので、全部の台詞が同じ声になる。見本は `daihon_out/voice/ref_….wav`。次の動画でも同じ声にするには、その wav をキャラのフォルダに写し、`caption` の代わりに `"ref": "voice_ref.wav"` と書く。気に入らなければ `"seed": 2` のように変える。**実在の人の声をまねた見本を使わない。**
同梱のキャラの声や名前を変えるときは `"A": {"chara": "builtin:kurumi", "name": "ココ", "voice": {"voicevox": {"speaker": "春日部つむぎ", "style": "ノーマル"}}}`。

## 7. 困ったとき

| 出たもの | 直し方 |
|---|---|
| `台本に直す所が…` | 書かれたとおりに直す。1 回で全部直してから lint する |
| `JSON の書き方が…` | 示された行の近くの `,` `"` `}` を見る。文の中の `"` は「」にする |
| `図「…」の文字が…枠に入りません`・`文字が板からはみ出し` | 項目の文を短くするか、数を減らす |
| `字幕が 2 行に入りません` | 台詞を 2 つに分ける |
| `Irodori-TTS の場所が分かりません` | `IRODORI_DIR` を、同じコマンドの中で設定する |
| `Irodori-TTS が失敗しました` に `out of memory` | ほかの重いアプリを閉じる。`IRODORI_DEVICE=cpu` でも動く(とても遅い) |
| `声がうまく作れない台詞があります` | 自動で 3 回作り直しても、読みと長さが合わなかった。短すぎる台詞(「え?」だけ)は言葉を足し、記号や英字は `speak` でかなにする |
| `VOICEVOX につながりません` | VOICEVOX のアプリを起動してから実行する。別の場所で動いているなら `VOICEVOX_URL` |
| `Chrome が見つかりません`・`起動できませんでした` | `見つかりません`:Chrome を入れる。`CHROME_PATH` に実行ファイルの場所を書く。`起動できませんでした`:自動で 4 回試したあとの表示。**もう一度同じ命令を実行する**(声は使い回される)。続くなら Chrome を更新するか、パソコンを再起動する |
| `エラー(想定外)` | `DEBUG=1` を付けて実行し、出た文を読む。同じ所で 2 回止まったら `--workers 1` |
| 声と口のずれで × | 道具が自動で付け直しても合わなかったとき。その台詞の `say` が字幕(`speak`)と同じ読みか見る。合っていれば `"seed": 2`(irodori)を足すか、頭の短い語のあとを「。」から「、」に変える |
| `動画ファイルの点検` で ×(`書き出しましたが、点検で不合格です`) | 声は使い回すので、まず同じ命令をもう一度。「映像のコマ」の × は、`zure_….png`(動画のコマ)を開いて崩れを見る。続けて × なら `--workers 1`。「音量」の × は `"bgm_db": -26` で BGM を下げる。不合格の動画は渡さない |
| `ほかの作業が Irodori-TTS を使っています` | `IRODORI_LOCK` で順番を待っている。終わると自動で進む |

## 確かめた環境

Apple M5 の MacBook Pro(メモリ 32GB)・macOS・Node 25・Chrome・ffmpeg 8 で確かめた。Windows と Linux は、動くように書いてあるが**確かめていない**。
