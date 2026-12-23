---
name: jetcut-jimaku
description: "Jump cuts and subtitles for talking videos. Automatically cuts silent gaps from a talking video, transcribes it and burns in subtitles. 話している動画の「間(無音)」を自動でカットし、文字起こしして字幕(テロップ)を焼き込む。「無音をカットして」「ジェットカットして」「字幕をつけて」「テロップを入れて」と頼まれたら使う。ffmpeg と Whisper だけで、手元の PC で無料で動く。"
metadata:
  source: https://entame-skill.jp/s/kSlzN6MddI  # 元のスキル。改造して配るときも、この行は残してください
---

# ジェットカット+字幕(jetcut-jimaku)

話した動画を渡されたら、次の 1〜5 を順に行う。道具は ffmpeg と Whisper(どちらも無料・ローカル)。スクリプトはこのスキルのフォルダの `scripts/jetcut.py`。

## 0. 道具を確かめる(初回だけ)

1. `ffmpeg -version` が動くか。なければ入れる:Mac は `brew install ffmpeg`、Windows は `winget install Gyan.FFmpeg`
2. `ffmpeg -filters | grep subtitles` で字幕の焼き込み(libass)が使えるか。出なければ、ffmpeg を上の方法で入れ直す
3. Whisper を入れる:
   - Apple シリコンの Mac:`pip install mlx-whisper`(`uv` があれば、下のコマンドを `uv run --with mlx-whisper python …` で動かしてもよい)
   - Windows・Intel Mac・Linux:`pip install faster-whisper`
   - 初回の文字起こしで、モデル(約 1.6 GB)が自動で落ちてくる。無料・登録なし

## 1. 無音をカットする

```bash
python3 <このスキルのフォルダ>/scripts/jetcut.py cut 入力.mp4 作業/cut.mp4
```

- 出力の `before_sec`(元の長さ)・`after_sec`(切ったあと)・`segments`(つないだ数)を、ユーザーに伝える
- 切りすぎ(話の頭や語尾が切れる)なら `--pad 0.25`、切り足りない(間が残る)なら `--min 0.4`。BGM や雑音で無音が見つからないなら `--noise -30`
- 切った場所の一覧は `作業/cut.mp4.cut.json` の `keep`

## 2. 文字起こしして字幕のファイル(SRT)を作る

```bash
python3 <このスキルのフォルダ>/scripts/jetcut.py srt 作業/cut.mp4 作業/cut.srt
```

- 1 枚の字幕は 18 文字まで(`--max` で変えられる)。縦のショートなら `--max 12`

## 3. 字幕を読んで、聞き間違いを直す(AI の仕事)

- `作業/cut.srt` を読み、固有名詞・専門用語の聞き間違い(例:「クロードコード」→「Claude Code」)、同じ音の漢字の取り違えを直す。**時刻の行は変えない**
- 自信のない所は、直さずにユーザーに聞く。直した所は一覧にして伝える

## 4. 字幕を焼き込む

```bash
python3 <このスキルのフォルダ>/scripts/jetcut.py burn 作業/cut.mp4 作業/cut.srt 完成.mp4
```

- 字体は Mac に最初から入っている「ヒラギノ丸ゴ」。Windows では `--font "Yu Gothic UI"` などを付ける
- 字の大きさは自動(横長は画面の高さの 1/12)。変えるときは `--size`

## 5. 確かめる

- `ffmpeg -ss <秒> -i 完成.mp4 -frames:v 1 確認.png` で、字幕の出ている所を 2〜3 枚切り出して見る。字が切れていないか、画面からはみ出していないか
- 元の長さ・完成の長さ・字幕の枚数・直した言葉を、ユーザーに短く報告する
