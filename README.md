# エンタメスキル — ゲーム・アニメ・音楽をつくる AI のスキルを、みんなで共有する場所

[English](README.en.md)

ゲーム・アニメと漫画・音楽と映像をつくる AI のスキル(Agent Skills の SKILL.md)を、みんなで共有するサイトです。コピーして Claude Code・Codex・Cursor などに貼るか、MCP でつないで使います。運営は株式会社ZenLab。公開先は https://entame-skill.jp です。最優先は「多くの人に使ってもらい続けること」で、料金は可能なかぎり取りません(2026-12-18 夜 代表決定)。

## すぐ使う

AI が、作る前に合うスキルを自分で探すようになる入口のスキル:

```sh
npx skills add ZenLabInc/entame-skill --skill entame-skill
```

Claude Code では、プラグインとしても入ります(MCP もつながります):

```
/plugin install entame-skill --marketplace ZenLabInc/entame-skill
```

スキルの一覧は [skills/](skills/) と https://entame-skill.jp にあります。

## 現在の状態

公開中(運用中)。2026-12-18 夜に「みんなでスキルを共有するサイト」に作り直した(代表決定)。YouTube のチャンネルとは切り離し、分野のページ・YouTube のサムネイル・同じ動画のスキル・遊べるゲームのページはなくした。

## できること

- トップ(`/`)で、スキルをさがす(言葉と分野でその場でしぼれる。`/?c=anime` で分野を選んだ状態で開く)
- スキルのページ(`/s/<id>`。`id` は意味を持たない英数字 10 文字。YouTube の動画 ID と同じ考え方で、名前や分野が変わっても URL は変わらない)で「コピーする」を押すと、AI に貼る短い文が出る。AI が `/s/<id>.md` を読み、1 つのコマンドで入れる
- 作者のページ(`/u/<id>`):その作者が載せたスキルと、作られた作品の数
- 「このスキルで作られた作品」:使った人が YouTube の動画のリンクを貼ってのせる
- スキルを載せる(`/join`、AI 向けは `/join.md`):名前だけでアカウントができる。メールもパスワードも要らない
- MCP(`https://entame-skill.jp/mcp`):AI のツールから、スキルをさがす・入れる・載せる・直す(下の「MCP」)

## MCP

Streamable HTTP(JSON で返す・状態を持たない)。`functions/mcp.js`。

| 道具 | だれが | すること |
|---|---|---|
| `search_skills` | だれでも | さがす |
| `get_skill` | だれでも | 中身と入れ方を返す |
| `create_account` | だれでも | 名前だけでアカウントを作り、投稿キーを 1 回だけ返す |
| `upload_skill` | 投稿キーがある作者 | 新しく載せて URL を返す。各ファイルの sha256 も返す |
| `update_skill` | 載せた作者 | 直す(URL は変わらない。ファイルを入れ替えると版が上がる。`visible=false` で非公開) |
| `list_my_skills` | 載せた作者 | 自分のスキルの一覧と使われた回数(運営には、サイト全体の月ごとの回数とさがされた言葉も) |
| `pending_skills`・`review_skill` | 運営 | 確認前の投稿を見て、一覧に出す・非公開にする |

- 投稿キーは `Authorization: Bearer <キー>` か、道具の引数 `key` で渡す。D1 にはキーのハッシュだけを置く(`tokens`)。キーがログインの代わりで、なくすと再発行できない(2026-12-23 代表:手順は可能なかぎり少なく、AI でも作れること)
- コピーする文で作られる `SKILL.md` には、`metadata.source` に元のスキルの URL が入る。改造して載せるときは `based_on` に元のスキルを渡すと、ページに「元にしたスキル」が出る

## AI 向けの入口

2026-12-23 代表「人間だけでなく今後も見据えて AI にも好かれるサイト」。

| URL | 中身 |
|---|---|
| `/llms.txt`(`/` を `Accept: text/markdown` で開いても同じ) | サイトの案内と全スキル |
| `/api/skills?q=&limit=` | さがす(日本語・英語)。返る一覧に `.md` の URL が付く |
| `/s/<id>.md` | 使い方・入れ方・ファイルの一覧・SKILL.md |
| `/s/<id>.tar.gz` | スキルのフォルダ(MIT の LICENSE 入り)。中身が同じなら同じバイト列 |
| `/s/<id>/files/<path>` | ファイル 1 つ |
| `/.well-known/agent-skills/index.json`・`/s/<id>/.well-known/agent-skills/index.json` | 索引。`npx skills add https://entame-skill.jp/s/<id>` が読む |
| `/entame-skill.md` | 入口のスキル(元は `functions/_gateway.js`) |

載せた・直したときは IndexNow で検索エンジンに知らせる。

## 投稿の確認

- 新しい作者の投稿は、URL ではすぐ使えるが「確認前」と出し、検索・一覧・索引・サイトマップには出さない(`skills.reviewed = 0`)。運営が全部のファイルを読んでから `review_skill` で出す。直したらもう一度確認前に戻る
- 確認なしで出せるのは `creators.trusted = 1` の作者(いまは ZenLab だけ)
- 上限:アカウントは同じ所から 1 日 3 つ、投稿は 1 日 10 個

## 置き場所

- スキル・作者・作品は D1 のデータベース `entame-skill-works`(Pages の束ね名 `DB`)。表は `creators`・`tokens`・`skills`・`skill_files`・`works`・`reports`・`skill_uses`(使われた回数。下の「使われた回数」)
- ページは Cloudflare Pages Functions が D1 から作る(`functions/s/[id].js`・`functions/u/[id].js`)。一覧は `functions/api/skills/index.js`
- `skills/` は、ZenLab のスキルを GitHub で配るための写し。`node tools/export_skills.mjs` がサイトから書き出す(手で直さない)。ほかの人のスキルは入れない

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
| `index.html` | トップ(案内役の絵とひとこと・検索の箱・分野の切り替え・スキルのカード・つかい方の 1 行) | このリポジトリで手で直す |
| `assets/site.css` | サイト全体の見た目(トップと 3 分野で共通) | このリポジトリで手で直す |
| `assets/site.js` | コピーのボタン、「さがす」、トップのカード、作品の並びと投稿欄 | このリポジトリで手で直す |
| `assets/favicon.svg`・`apple-touch-icon.png`・`og.png` | トップのアイコンと、SNS に出る絵 | このリポジトリで手で直す |
| `functions/` | MCP・スキルと作者のページ・一覧と作品の API(Cloudflare Pages Functions) | このリポジトリで手で直す |
| `mcp-guide/` | MCP でつなぐ方法 | このリポジトリで手で直す |
| `assets/crew-*.png` | トップの案内役の絵 | このリポジトリで手で直す |

スキルの正本は D1(MCP で載せる)。`skills/` は写し。

### 見た目の決まり

- **文字は少なく、ひと目で使い方が分かるようにします**(中学生でも迷わないこと)。表に出す言葉は短く、やさしく。専門の言葉(フォルダの場所・ファイルの名前・スキルの英字の名前・キーの名前)は表に出しません
- 型:最初の画面は、案内役の絵・ひとこと・ボタン 1 つ(Duolingo・Apple の型)。その下は、大きな検索の箱・分野の切り替え・絵の大きなカード(Figma コミュニティ・Framer Marketplace の型)
- 白い地に、うすい灰色の大きな角丸の面。色は indigo `#4f46e5` の 1 色と、分野の面のうすい差し色だけ。文字は slate `#0f172a`、Noto Sans JP。純黒・ネオン・ガラス効果は使いません
- 飾りは足しません(色のついた見出し・点の地模様・小さな札の列・番号の飾り・説明の長い段落)。絵(案内役・動画のサムネイル)に話させます
- CSS と JS は手で書いたもので、ビルドもライブラリもありません(Cloudflare Pages がビルドなしのため)。アイコンは Lucide(MIT)の線の絵を HTML に直接入れています
- スキルのページは、`<body style="--acc:#xxxxxx">` の分野の差し色だけが違います。カードは絵を使わず、分野の色の面に題名を置きます
- スキル・作者のページの HTML は `functions/` が `assets/site.css` のクラス名に合わせて作ります
- コピーのボタンは `data-copy="#t"` を付けた要素です。押すと `id="t"` の要素の文字をそのままコピーします(`id="t"` は画面には出しません)
- 「⚠ バグ多め」の札は `.badge-bug`(背景 `#fde68a`・文字 `#78350f`・枠 `#b45309`)、注意書きは `.warn`(背景 `#fef3c7`)。3 分野で共通です

### さがす

トップの検索の箱と分野の切り替え(`data-find` の節)は、`/api/skills` の一覧を `assets/site.js` が読んでカードを作り、打った言葉と選んだ分野でその場でしぼります。ヘッダーの「さがす」(`data-search`)は、ページに検索の箱があればそこへ移り、なければ同じ一覧からさがす窓を開きます。

## 検証

ビルドはありません。`functions/` は Cloudflare 上でしか動かないので、`main` に push してから本番で、トップ・スキルのページ・作者のページが開くこと、「コピーする」でコピーできること、MCP の `initialize`・`tools/list`・`search_skills` が返ることを、パソコンの幅とスマートフォンの幅(375px)で確かめます。

## データ、安全性、制約

- 外部へ送るデータは、Cloudflare Web Analytics の表示回数の計測だけです。使われた回数と来た回数(上の節)はこのサイトの D1 に回数だけを残し、外へは送りません。文字の形は Google Fonts から、作品のサムネイルは YouTube(`i.ytimg.com`)から読み込みます。作品の題名とチャンネル名は YouTube の oEmbed から取ります
- 料金が発生する操作はありません
- スキルの中身は、貼る前に読んで確かめてください。できるものは AI のツールと使う人の環境によって変わります

## 使われた回数

スキルが使われた回数を数えます(2026-12-19 代表依頼。最優先の「多くの人に使ってもらい続けること」を測るため)。**追う数字は月間利用回数**(人数ではない。2026-12-23 代表)。ページの表示回数は Cloudflare Web Analytics で別に見ます。

- 数えるもの:スキルのページで「コピーする」を押した(`copy`、`POST /api/use`)/MCP の `get_skill` で入れた(`mcp`)/AI が `.md` を読んだ(`md`)/ファイルを取った(`dl`)
- 合計は、同じスキル・同じ日・同じ人なら経路をまたいで 1 回(2026-12-23 に変更。前は経路ごとに 1 回)。検索エンジンなどの巡回、索引を読んだ道具の先読み、自分たちの点検(UA に `entame-check`)は数えない。人の印は「その日だけの塩をかけた IP のハッシュ」で、日をまたいで同じ人を追えない。作者が自分のキーで `get_skill` したときは数えない
- 置き場:D1 の `skill_uses`(`skill_id`・`day`(日本時間)・`via`・`who`)。表が無ければ最初の 1 回で作る
- 読み方:MCP の `list_my_skills` が各スキルの `uses`(合計・今月・直近 7 日と 30 日・経路ごと)を返す
- さがされた言葉は `search_log` に、日ごとの回数だけを残す(だれがさがしたかは残さない。長い文・メールアドレスらしいものは残さない)
- 限り:claude.ai のコネクタなど、同じ出口から来る MCP の呼び出しは 1 人に見える。わざと増やすこともできるので、目安として見る

## どこから来たか

動画の概要欄のリンクから来た回数を数えます(2026-12-22 代表)。

- リンクの形:`https://entame-skill.jp/s/<id>?from=yt-game`。使える印は `functions/_lib.js` の `VISIT_SRC`(3 チャンネル × 本編・ショート)だけで、ほかは数えない
- `assets/site.js` が `POST /api/visit` で 1 回知らせ、URL から印を消す(そのまま共有されても YouTube と数えないため)。**知らせるのは、ページでスクロール・タップ・キー操作をしたとき**。何もせず閉じた人は数えない。2026-12-22 に、説明を直した直後、どのリンクにも数分で 3 回ずつ来た(リンクを見に来る機械とみられる)ため
- 同じ人の同じ日は 1 回。人の印の作り方は「使われた回数」と同じ。置き場は D1 の `link_visits`(`skill_visits` は機械の分が混ざった最初の数分の記録で、使わない)、読み方は MCP の `list_my_skills` の `visits`・`visits_top`

## このスキルで作ったもの

作者は、スキルにそのスキルで作ったゲーム・映像・画像を付けられます(2026-12-19 代表)。スキルのページで遊べて見られ、カードにはその 1 つ目が出ます。

- 載せ方:MCP の `add_content` にファイルの目録(場所・大きさ・sha256)を渡す → 返った 1 時間だけ使える URL に各ファイルを `PUT` する → 全部そろうと公開。外すのは `remove_content`
- 置き場:ファイルは R2(束ね名 `FILES`、キーは `c/<id>/<path>`)、目録は D1 の `contents`・`content_files`
- 配り方:`/c/<id>/<path>`。ゲームの HTML は `Content-Security-Policy: sandbox allow-scripts …` で、サイトとは別の出どころとして動く(サイトのクッキーや画面に触れない)。スキルのページでは「遊ぶ」を押してから sandbox の iframe で読み込む
- 上限:1 スキル 12 個、1 ファイル 95 MB、合計はゲーム 60 MB・映像 95 MB・画像 30 MB

## ライセンス

ZenLab のスキル(`skills/`)は MIT(2026-12-23 代表)。ほかの人が載せたスキルも MIT で配られます。サイトのプログラムと絵のライセンスはまだ決めていません(権利は株式会社ZenLab)。

運営:[株式会社ZenLab](https://zenlab.co.jp)
