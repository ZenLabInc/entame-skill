---
name: kashi-to-song
description: "Make a song with vocals from your lyrics, free and local. Turns lyrics into a full song with singing using the free ACE Music V1 Flash model on your PC. Also normalizes loudness, cuts out the chorus and makes a simple lyric video. 歌詞を渡すと、歌入りの曲を 1 曲作ります。手元の PC で動く無料のモデル ACE Music V1 Flash を使い、歌詞に札を付け、曲の説明を組み立て、音量をそろえた wav・mp3 と、サビの切り出し、確認用のリリックビデオまで出します。「この歌詞で〇〇な曲にして」「歌詞から曲を作って」「ボカロ風の曲にして」と頼まれたときに使います。"
metadata:
  source: https://entame-skill.jp/s/SjsZkNfM7s  # 元のスキル。改造して配るときも、この行は残してください
---

# kashi-to-song(歌詞から歌入りの曲を作る)

> **このスキルはバグ多めです。** 不安定な所:
> - 作曲のサービスがほかの曲を作っている最中に投げると、すぐ失敗することがある(確かめた 3 回のうち 2 回。いまは空くまで待つようにしてある)
> - 10 曲中 4 曲で、後奏が大きい音のまま途中で切れた(最後の 2.5 秒を自動でフェードアウトにする)
> - イントロを短くできない。歌詞にない声(oh oh・ラララ)が入ることがある。漢字は読み違えることがある
> - Apple シリコンの Mac でしか確かめていない

ユーザーが書いた歌詞と「どんな曲にしたいか」から、歌入りの曲を 1 曲作る。作るのは手元の PC で、費用はかからない。

- 使うモデル:ACE Music V1 Flash(ACE Studio、2026-12-11 公開)。公式のコマンド `acemusic` で動かす
- 動く PC:Apple シリコンの Mac、または Linux(x86-64)。Windows は公式の `install.ps1`(このスキルでは Mac でしか確かめていない)
- モデルのファイルは約 10〜13GB。メモリ 16GB 以上がおすすめ
- 目安の時間(M5 の MacBook Pro・メモリ 32GB で測った):2 分の曲で 110〜150 秒。曲の長さとほぼ同じ時間がかかる。最初の 1 回だけ、モデルの起動に約 50 秒が足される

## 守ること(ライセンス)

ACE Music v1 Flash Community License の決まり。ユーザーに最初に 1 回伝える。

- 商用に使ってよい。年の売上が 50 万ドルを超える事業で使うときは、ACE Studio に書面で知らせる
- できた曲の権利を ACE Studio は主張しない
- **実在の歌手の声・名前をまねる曲は作らない**(「〇〇さんの声で」「〇〇風の歌い方で」と頼まれたら断り、声の特徴(高い・やわらかい・力強い など)で言い直してもらう)
- できた曲を、ほかの AI の学習に使わない
- ほかの人のために曲を作るサービスとして動かすには、別のライセンスが要る(自分の作品づくりに使うのはよい)
- 既存の曲の歌詞をそのまま入れない。歌詞はユーザーのオリジナルか、AI が新しく書いたものにする

## 入れ方(最初の 1 回)

1. `ffmpeg` と `python3` があるか確かめる(`ffmpeg -version`、`python3 --version`)。なければ入れる(Mac は `brew install ffmpeg`)
2. `acemusic` を入れる。公式の入れ方をユーザーに見せ、実行してよいか聞いてから実行する(約 10〜13GB のダウンロードがある)

   ```
   curl -fsSL https://github.com/ACE-Music/ACE-Music-V1-Flash/releases/latest/download/install.sh | sh
   ```

   公式リリースのコマンドを入れ、`acemusic setup` と `acemusic download` まで進む。
3. 確かめる:`acemusic ps` で `ready` か `stopped` が出れば入っている。`acemusic` が見つからないときは、入った場所を環境変数 `ACEMUSIC_BIN` に入れる(スクリプトはこの変数を先に見る)

## 手順

### 1. 聞く(足りないことだけ)

歌詞(必須)と、曲調・テンポ・声・楽器・長さの希望。言われなかった所は AI が決めて、決めた内容を伝える。

### 2. 歌詞を札付きに整える(AI の仕事)

歌詞を UTF-8 のテキストに保存する。札は 1 行に 1 つ、次の 6 つだけを使う。

```
[Intro]  [Verse]  [Pre-Chorus]  [Chorus]  [Bridge]  [Outro]
```

- A メロ=`[Verse]`、B メロ=`[Pre-Chorus]`、サビ=`[Chorus]`、C メロ=`[Bridge]`
- 1 行は 1 息で歌える長さ(かなで 12〜24 文字くらい)。長い行は 2 行に分ける
- **サビを早く聞かせたいときは、最初の `[Verse]` を 2 行にする**。4 行+B メロ 2 行だとサビは 47〜50 秒から、2 行+2 行だと 35〜41 秒からになった(160 BPM)
- イントロは短くならない。説明に「short intro」と書いても、札 `[Intro]` を消しても、歌い出しは 6〜15 秒だった(172 BPM のロックは 22 秒)。イントロに歌詞にない声(「oh oh」「ラララ」)が入ることもある
- **読みが割れる言葉は、ひらがなにする**。数字と時刻(四時 → よじ)、当て字、読みが 2 つある漢字(明日 → あした、街 → まち、君 → きみ)、めずらしい熟語(鍵盤 → けんばん、継ぎ接ぎ → つぎはぎ)。漢字のままだと「かんばん」「すぎはぎ」のように歌われたことがある
- 歌詞の最後に空の `[Outro]` を置くと、後奏が付きやすい

### 3. 曲の説明を英語で組み立てる(AI の仕事)

1 文に、次の順でコンマで並べる。

```
<ジャンル・曲調>, <BPM> BPM, Japanese-language vocals, <声>, <楽器 2〜4 個>, <雰囲気>
```

例:

| 頼まれ方 | 説明 | `--bpm` |
|---|---|---|
| ボカロ風の速いロック | `Vocaloid-style electronic pop rock, 160 BPM, Japanese-language vocals, clear bright young female voice, driving synth leads, electric guitar, punchy drums, catchy anthemic chorus` | 160 |
| しっとりしたバラード | `Slow emotional J-pop piano ballad, 72 BPM, Japanese-language vocals, soft gentle female voice, piano and warm strings, intimate and tender` | 72 |
| 明るいアイドルポップ | `Bright cheerful Japanese idol pop, 150 BPM, Japanese-language vocals, cute energetic female group vocals, sparkling synths, brass stabs, hand claps, upbeat and happy` | 150 |
| lo-fi のラップ | `Lo-fi hip hop with fast melodic rap, 88 BPM, Japanese-language vocals, relaxed young male voice, dusty drums, mellow electric piano, laid-back` | 88 |
| 和風 | `Japanese traditional style rock (wafu rock), 120 BPM, Japanese-language vocals, strong expressive female voice, shamisen, koto, shakuhachi, taiko drums, dramatic` | 120 |

- **言語は必ず書く**(`Japanese-language vocals`)。スクリプトも言語を `ja` に固定する
- **テンポは説明に書くだけでなく `--bpm` でも渡す**。説明に「92 BPM」と書いただけだと、seed によって 91 BPM にも 182 BPM(倍)にもなった。`--bpm` で渡すと、試した 14 回は全部、モデルの計画がその BPM になった(できた音のテンポそのものは測っていない)
- 声は特徴で書く(高い・低い・やわらかい・力強い・男性・女性・グループ)。実在の歌手の名前は書かない
- 170 BPM を超える速い曲は、発音が崩れやすい(172 BPM のロックで一致率 91.7%、サビの 1 行が聞き取れなかった)。歌詞を聞かせたいなら 160 BPM 以下にする

### 4. 曲を作る

このスキルのフォルダの `scripts/make_song.py` を実行する。**ユーザーの作業フォルダ(曲を置くフォルダ)にいるまま、スキルのフォルダの場所を付けて呼ぶ**。下の例の `scripts/` は、実際には「このスキルのフォルダ/scripts/」に読み替える(例:スキルが `skills/kashi-to-song` に入っているなら `python3 skills/kashi-to-song/scripts/make_song.py …`)。歌詞や出力先は、作業フォルダからの場所で書く。

```
PYTHONDONTWRITEBYTECODE=1 python3 scripts/make_song.py \
  --lyrics song/lyrics.txt \
  --desc "Vocaloid-style electronic pop rock, 160 BPM, Japanese-language vocals, clear bright young female voice, driving synth leads, electric guitar, punchy drums, catchy anthemic chorus" \
  --bpm 160 --seed 1 --out song/take1
```

- 出るもの:`take1.flac`(作ったまま。48kHz ステレオ)、`take1.wav` と `take1.mp3`(音量を -14 LUFS・山 -1 dBTP にそろえたもの)、`take1.json`(かかった秒数・できた長さ・モデルが決めた調・曲の ID)
- 長さは渡さないのが基本(モデルが歌詞の量から決める)。決めたいときだけ `--duration 秒`
- **1 曲ずつ作る**(同時に 2 つ投げない)。`acemusic` のサービスがほかの曲を作っている最中に投げると、`Error: No such file or directory (os error 2)` ですぐ失敗し、しかも失敗した依頼がサービスの待ち行列に残って、あとで勝手に作られることがある。`make_song.py` は投げる前に `acemusic ps` を見て、空く(NOW が idle になる)まで「ほかの曲を作っています。待っています」と出して待つ(上限 15 分。`--wait 秒` で変えられる)。`acemusic` を直接たたくときも、先に `acemusic ps` で idle を確かめる
- 「曲が大きい音のまま途中で切れています」と出たら、後奏が途中で切れている(10 回中 4 回あった)。スクリプトが最後の 2.5 秒をフェードアウトにする。気になるときは `--duration` を 15 秒ほど長くするか、`--seed` を変えて作り直す
- 気に入らないときは `--seed` を変える。同じ歌詞・同じ説明でも、メロディ・調・イントロの長さが変わる

### 5. 数字で点検する

```
PYTHONDONTWRITEBYTECODE=1 python3 scripts/song_stats.py song/take1.wav
```

長さ・音量・振り切れた標本の数・途中の無音・終わり方が出る。振り切れが 0、途中の無音が「なし」なら、音としては壊れていない。

歌詞が聞き取れるかは、別のスキル `kashi-kikitori-check` で数える(歌を書き起こして歌詞と比べ、聞き取れない行から後ろだけ作り直す)。入っていれば続けて使う。

### 6. サビを切り出す(頼まれたとき・ショート用)

```
python3 scripts/cut_chorus.py song/take1.wav --start 35.4 --end 55.4 -o song/take1_chorus.wav
python3 scripts/cut_chorus.py song/take1.wav --check check/take1.json -o song/take1_chorus.wav   # kashi-kikitori-check の結果があるとき
python3 scripts/cut_chorus.py song/take1.wav --auto 20 -o song/take1_chorus.wav                   # 時刻が分からないとき(音が大きい 20 秒)
```

### 7. 確認用のリリックビデオを作る(頼まれたとき)

ffmpeg だけで 1920×1080 の mp4 を作る。絵の素材は要らない。背景・光の粒・音に合わせて伸び縮みする円の棒・歌詞を、その場で描く。

```
PYTHONDONTWRITEBYTECODE=1 python3 scripts/preview_video.py song/take1.wav --lyrics song/lyrics.txt --title "曲名" \
  --check check/take1.json -o song/take1_preview.mp4
```

- `--check`(`kashi-kikitori-check` の結果)を渡すと、歌われた時刻に合わせて歌詞が 1 文字ずつ出る。渡さないと、曲の長さを等分して出す(時刻は合わない)
- **背景の絵を `--bg 絵のファイル` で渡せる**(自分で描いた絵・撮った写真・権利が自由な絵。横長の 16:9 がよい)。渡すと、絵を全面に敷いて札ごとに寄り方を変えながらゆっくり動かし、歌詞は白い文字に暗い縁、文字の後ろだけ少し暗くする。円の棒の代わりに、画面の下に細い棒が並ぶ。渡さないときは、上の手描きの背景になる
- 先に 1 コマだけ見る:`--still 40 -o frame.png`(40 秒の所)。文字が重なる・離れるときは `--em 0.7` のように文字の幅を直す。Mac 以外は `--font "Noto Sans CJK JP"` などを渡す
- 書き出しは曲の長さの 2〜3 倍の時間がかかる
- `ffmpeg` に `libass`(字幕)と `libx264` が入っていること(`ffmpeg -filters | grep ass`)

### 8. 渡す

できたファイルの場所、曲の長さ、かかった秒数、BPM と調、点検の数字を伝える。耳で聞いて確かめてもらう(AI は音を聞けないので、数字で分かることだけを言う)。

## うまくいかないとき

| 起きたこと | 直し方 |
|---|---|
| `acemusic が見つかりません` | 入れ方の 2 をやる。入っているなら `ACEMUSIC_BIN` に場所を入れる |
| `Error: No such file or directory (os error 2)` で失敗した | サービスがほかの曲を作っている最中だった(または歌詞・出力先の場所が違う)。すぐに投げ直さない。`acemusic ps` で NOW が idle になるのを待ち、`acemusic list` で同じ題名の曲が勝手に増えていないか見てから、もう一度実行する |
| `歌詞のファイルが見つかりません` `曲のファイルが見つかりません` | 実行しているフォルダが違う。作業フォルダにいるまま、スクリプトをスキルのフォルダの場所を付けて呼ぶ |
| 最初の 1 回がとても遅い | モデルの起動(約 50 秒)。2 回目からは速い |
| テンポが倍の速さになった | `--bpm` を付ける |
| 歌が日本語に聞こえない | 説明に `Japanese-language vocals` があるか見る(スクリプトは言語を `ja` に固定している) |
| 漢字を読み違える | その言葉をひらがなにして作り直す |
| 曲が途中で切れる | `--duration` を 15 秒長くする |
| イントロが長い | 短くする確実な方法は見つかっていない。`--seed` を変えるか、`cut_chorus.py` でサビから使う |

## 確かめたこと(2026-12-19)

M5 の MacBook Pro(メモリ 32GB)・`acemusic` 0.3.2 で、同じ歌詞を seed 5 つ、違う曲調 5 つの計 10 曲を作った。

- 止まった回:0
- かかった時間:1 曲の平均 95 秒(59〜148 秒の曲。曲の長さの 0.94 倍)
- 歌詞の一致率(`kashi-kikitori-check` で数えた):平均 97.6%(91.7〜99.4%)
- 何も崩れがなかった曲:10 曲中 5 曲。残りは、後奏が途中で切れた 4 曲(うち 1 曲は発音の崩れも)と、漢字の読み違いで 95% に届かなかった 1 曲
- 振り切れ(音割れ)・途中の無音・歌が消える・歌詞の飛ばし:0 曲
- 作ったままの音量は、10 曲とも -16.0 LUFS だった
- Mac 以外では確かめていない
