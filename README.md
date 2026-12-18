# エンタメスキル — Claude Code で作品をつくるスキルの置き場

[English](README.en.md)

株式会社ZenLab の YouTube の 3 チャンネル(AIゲーム開発スキル研究所・AIアニメ・漫画スキル研究所・AI音楽・映像スキル研究所)で作ったスキルを、視聴者がコピーして Claude Code に貼るだけで使えるようにした静的サイトです。公開先は https://entame-skill.jp です。

## 現在の状態

公開中(運用中)。トップのページはこのリポジトリで直接直します。分野ごとのフォルダは、それぞれの非公開の制作リポジトリが自動で書き出して push します。分野のフォルダは直接直さないでください(次の書き出しで上書きされます)。

## できること

- トップ(`/`)から 3 分野のスキルの一覧へ移れる
- 分野ごとのスキルのページで、スキルの中身を 1 つの文にしてコピーできる(Claude Code のチャットに貼ると `~/.claude/skills/<name>/` に作られる)

## 必要なもの

- 見るだけならブラウザ
- 手元で確かめるなら Python 3(静的ファイルを配るだけ)

## セットアップ

```sh
git clone https://github.com/ZenLabInc/entame-skill.git
cd entame-skill
python3 -m http.server 8000
```

ブラウザで http://localhost:8000/ を開くと、トップのページが出ます。

## 使い方

公開は Cloudflare Pages が `main` への push で自動で行います(ビルドなし、出力のフォルダは `/`)。

## 設定

設定のファイルはありません。ページの表示回数は Cloudflare の Web Analytics で数えます(計測のタグは公開ページに書く値で、秘密ではありません)。

## 構成

| パス | 内容 | 書く人 |
|---|---|---|
| `index.html` | トップ(3 分野への入口) | このリポジトリで手で直す |
| `game/` | ゲームの部品のスキル | 制作リポジトリ `make-games-ch` の `tools/site.py --push` |
| `anime/` | アニメ・漫画のスキル | 制作リポジトリ `anime-manga-ch` の `tools/site.py --push` |
| `music-video/` | 音楽・映像のスキル | 制作リポジトリ `music-video-ch` の `tools/site.py --push` |

各制作リポジトリは、自分のフォルダだけを入れ替えて push します(ほかのフォルダは触りません)。

## 検証

ビルドはありません。手元で `python3 -m http.server` を起動し、トップと各分野のページが開くこと、リンクが切れていないことを確かめます。

## データ、安全性、制約

- 外部へ送るデータは、Cloudflare Web Analytics の表示回数の計測だけです
- 料金が発生する操作はありません
- スキルの中身は、貼る前に読んで確かめてください。できるものは Claude Code と使う人の環境によって変わります

## ライセンス

ページとスキルの文章の権利は株式会社ZenLab にあります。ライセンスはまだ決めていません。

運営:[株式会社ZenLab](https://www.zenlab.co.jp)
