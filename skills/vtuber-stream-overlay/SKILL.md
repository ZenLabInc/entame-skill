---
name: vtuber-stream-overlay
description: "Stream overlay kit for VTubers: screens, chat skin, alerts and stinger from one config file. Write your name, schedule and colours once, and get matching starting, talk, game, break and ending screens plus a chat skin, alerts and a stinger. Six illustrated looks. Plain HTML/CSS/JS for OBS browser sources. VTuber・配信者の画面一式(待機・雑談・ゲーム・休憩・終了、コメント欄の飾り、フォローやスパチャの通知、切り替えの演出、下の知らせ、目標のゲージ)を、設定 1 ファイルから同じ絵作りで作る。OBS のブラウザソースに入れて使う。「配信画面を作って」「待機画面がほしい」「コメント欄をかわいくして」「OBS のオーバーレイ・スティンガーを作って」と頼まれたら使う。"
metadata:
  source: https://entame-skill.jp/s/JtndcQb4zB  # 元のスキル。改造して配るときも、この行は残してください
---

# 配信画面の一式 / Stream overlay kit (vtuber-stream-overlay)

名前・予定・色を `config.js` に書くと、全部の配信画面が同じ絵作りでそろいます。HTML・CSS・JavaScript だけで、外から何も読み込みません(字体も PC にあるものを使う)。大きさは 1920x1080。

One settings file drives every screen: starting soon, talk, game, break, ending, chat skin, alerts, stinger, ticker and goal bar. Plain HTML/CSS/JS, no network requests, made for OBS browser sources.

| ファイル(`reference/overlay/`) | 中身 | 背景 |
|---|---|---|
| `start.html` `break.html` `end.html` | 待機(開始までの時計・予定)、休憩(再開までの時計)、終了(次の配信) | 絵つき。`scene: false` で透明 |
| `backdrop.html` | 雑談で立ち絵の後ろに敷く背景の絵 | 絵 |
| `talk.html` | 雑談の枠(話題・目標・名前・コメント欄の枠・下の知らせ) | 透明 |
| `game.html` | ゲームの枠。`game.layout` が `frame` なら枠に入れる、`full` なら全画面に小さな札だけ | 透明(ゲームの所) |
| `alerts.html` | 通知(フォロー・スパチャ・メンバー・レイド) | 透明 |
| `stinger.html` | 切り替えの演出(1.6 秒)。動画に書き出して使う | 透明 |
| `chat-preview.html` `preview.html` | コメント欄の見え方の確認、全部を重ねて触れる見本 | — |

雰囲気の型 / Looks:`yoi` 和風の夜(提灯・月)、`kissa` 喫茶店(色ガラス・クリームソーダ)、`orbit` 晴れた宇宙(白い船室・丸窓)、`shosai` 魔法の書斎(本棚・天球儀)、`nagisa` 海辺の夏(入道雲・風鈴)、`gesen` ゲームセンター(ドット絵)。

## AI の仕事 / Steps for the AI

1. **聞くのは 3 つまで**:配信者の名前、雰囲気、配信の予定。答えがなければ見本のまま進め、どこを仮にしたかを最後に伝える。雰囲気の言葉から型を 1 つ選ぶ(落ち着いた・和 → `yoi`、かわいい・ほっとする → `kissa`、明るい・清潔 → `orbit`、ファンタジー・読書 → `shosai`、元気・夏 → `nagisa`、ゲーム・レトロ → `gesen`)。どれも合わないときは「型の足し方」で新しく作る
2. `reference/overlay` と `reference/tools` を、作業フォルダに**並べて**写す(道具は `../overlay` を見る)。スキルのフォルダは直接書き換えない
3. `overlay/config.js` を書く(下の「設定」)。ほかのファイルは触らなくてよい
4. `node tools/check.mjs` を実行し、× が 0 になるまで直す(Node だけで動く)
5. Chrome か Edge があれば `node tools/shots.mjs shots`(Node 22 以上)を実行し、× が 0 になるまで直す。**できた PNG を自分の目で見る**(文字の重なり、名前の長さ、絵と文字の相性)
6. `node tools/chat-css.mjs > chat-youtube.css` でコメント欄の CSS を作る
7. ffmpeg があれば `node tools/export-stinger.mjs stinger.webm` で切り替えの動画を作る
8. 使う人に渡す:`preview.html` を開けば全部を触れること、下の「OBS に入れる」の手順、`check.mjs` が出した置き場所の数字、実際のサービスとはつないでいないこと

## 設定 / config.js

| 項目 | 書き方 |
|---|---|
| `theme` | 型の名前。`themes/` の中のファイル名 |
| `lang` | `'ja'`(日本語が主、英語が添え)/ `'en'`(英語だけ) |
| `name` `nameSub` `title` `topic` | 名前(13 文字まで)・読み・配信の題(24 文字まで)・話題(3 行まで。改行は `\n`) |
| `colors` | `{ accent: '#c0392b', sub: '' }`。目印の色だけ変える。空なら型の色。上に載る文字の白黒は自動で選ぶ |
| `start` | `at: '20:00'`(配信する PC の時計。6 時間以上前なら明日とみなす)か `'2027-01-10T20:00'`。空なら `minutes` 分から数える。0 になると「まもなく」 |
| `break` | `minutes`(0 で時計なし)と `note` |
| `end` | `note` と `next`(次の配信) |
| `schedule` `social` `goals` `ticker` | 予定 5 件、SNS 4 件(ロゴは使わず文字)、目標 2 件、知らせ(8 秒ごとに入れ替わる) |
| `game.layout` | `'frame'`(ゲームを 1440x810 で枠に入れる。隠れる所 0)/ `'full'`(全画面。札が隠すのは 5%) |
| `alerts.seconds` `chat.size` `chat.avatars` | 通知の秒数、コメントの字の大きさ、アイコンの有無 |
| `scene` `motion` | 背景の絵の有無(`false` で透明。下に敷く動画の上で、時計と SNS の字が読めるかを自分の目で見る)、動き `'full'` `'calm'` `'none'` |

長い文字は自動で小さくなる(元の 4 割まで)。小さすぎるときは文を短くする。

## OBS に入れる / Put it in OBS

ソースの「+」→「ブラウザ」→「ローカルファイル」にチェック → HTML を選ぶ → 幅 1920・高さ 1080。「カスタム CSS」は初めから入っている内容のままでよい。

重ねる順(上に書いたものほど手前 / top to bottom):

| シーン | ソース |
|---|---|
| 待機・休憩・終了 | `alerts.html` → `start.html`(`break.html`・`end.html`) |
| 雑談 | `alerts.html` → YouTube のコメント欄 → 立ち絵 → `talk.html` → `backdrop.html` |
| ゲーム(frame) | `alerts.html` → コメント欄 → 立ち絵 → `game.html` → ゲーム画面 |

- **時計**:`break.html` は「シーンがアクティブになったときにブラウザの表示を更新」にチェックする(休憩に入った時点から数え直す)。`start.at` が空の `start.html` も同じ
- **コメント欄(YouTube)**:もう 1 つ「ブラウザ」を足し、URL に `https://www.youtube.com/live_chat?is_popout=1&v=配信の動画ID`。「カスタム CSS」の中身を全部消して `chat-youtube.css` を貼る。位置と幅・高さは `check.mjs` の最後に出る数字(雑談は x 1468, y 156, 392x790)
- **コメント欄(Twitch)**:公式の文書にあるのは埋め込みの URL(`https://www.twitch.tv/embed/<チャンネル>/chat?parent=<置くサイトのドメイン>`)までで、見た目を変えるための要素の名前は書かれていない。このスキルは Twitch 用の CSS を付けない。自分の Twitch チャットのブラウザソースを、枠の内側の同じ位置に置く(枠・見出し・背景の色は型のまま使える)
- **切り替え**:「シーントランジション」の「+」→「スティンガー」→ 書き出した動画を選ぶ → トランジションポイントの種類を「時間(ミリ秒)」、値を **800**。WebM が黒くなる・重いときは `--mov`(ProRes 4444)で書き出して比べる
- **目標の数字**:`config.js` を直してソースを更新する

### 通知の試し方とつなぎ方 / Alerts

- **試す**:`alerts.html` のソースを選んで「対話(操作)」を開き、キーの 1(フォロー)2(スパチャ)3(メンバー)4(レイド)を押す
- **初めの状態では YouTube・Twitch・StreamElements などのどのサービスともつながっていない。** 本物の通知は自動では出ない。「つながった」と伝えない
- つなぐ入口は用意してある。OBS に入っている obs-websocket の `CallVendorRequest` で、vendor `obs-browser`、要求 `emit_event`、`event_name: "overlay-alert"`、`event_data: { "type": "super", "name": "すばる", "amount": "¥1,000", "message": "..." }` を送ると、全部のブラウザソースに届く(obs-browser の README にある仕組み。このスキルでは OBS 上で未確認)。`type` は `follow`・`super`・`member`・`raid`。目標は `overlay-goal` に `{ "index": 0, "now": 850 }`
- 自分のページから出すときは `StreamOverlay.alert({...})`。続けて来た通知は順番に出る(ためるのは 30 件まで)

## 型の足し方 / Add a look

1. 近い型の `themes/*.js` を写し、`OVERLAY_THEMES.新しい名前 = {…}` にして `theme` に名前を書く(登録はこれだけ。`preview.html` にも自動で出る)
2. 書くもの:`label`・`fonts`・`colors`(全部の項目を埋める)・`focus`(ゲーム画面の小窓に使う絵の範囲 `[x, y, 幅]`)・`scene`(1920x1080 の動かない絵)・`props`(動く物。`anim` は `overlay.css` の `swing` `bob` `drift` `rise` `twinkle` `spin` `fly` `blink`)・`bit`(通知で散る小さな絵)・`tile` と `frame`(ゲームの枠)・`stinger`・`css`
3. 絵の主役は x 900〜1550 に置く。左 850px は待機画面の文字、右 480px は雑談のコメント欄が載る。左側は明るさをそろえる
4. **型の違いは色ではなく、物・形・札の作り・字体・切り替えの動きで出す。** 紫のグラデーション、ガラス風のぼかし、光る縁に頼らない。その場所にある物を 5 つ以上描く
5. 切り替えは 800 ミリ秒の時点で画面を全部隠し、0 と 1600 ミリ秒では何も残さない(`shots.mjs` が調べる)
6. `node tools/check.mjs --theme 名前` と `node tools/shots.mjs shots --theme 名前` を通す

実在の VTuber・会社・作品の名前、ロゴ、衣装、絵柄を写さない。「〇〇さん風に」と頼まれたら、雰囲気の言葉(夜・和風・静か)に置き換えて作る。

## 点検 / Checks

| 命令 | 見るもの | 要るもの |
|---|---|---|
| `node tools/check.mjs` | 色のコントラスト、顔・立ち絵・ゲーム画面を隠す面積、設定の書き方、OBS での置き場所 | Node(確かめたのは 25) |
| `node tools/shots.mjs shots` | 全画面を撮り、エラー・透明・はみ出し・実際の地の色とのコントラスト・切り替えの隠れ方 | Node 22 以上、Chrome か Edge |
| `node tools/load.mjs` | 1 画面ずつの重さ(その PC の Chrome での値) | 同上 |

どれも `--theme all` で全部の型を調べる。Chrome が見つからないときは環境変数 `CHROME` に場所を書く。

## 合格の条件 / Acceptance

1. 待機・雑談・ゲーム・休憩・終了・通知・切り替えの全部で、色・字体・札の形がそろい、並べて見て同じ配信者の画面だと分かる。/ Every screen shares the same colours, type and panel shapes, and reads as one channel side by side.
2. 名前・題・予定・SNS が使う人のもので、見本の名前(見本野ミホ、@your_name)がどの画面にも残っていない。/ All names, titles, schedule and handles are the user's own; no sample text is left on any screen.
3. 雑談・ゲーム・通知・切り替えの画面で、絵のない所が完全に透明で、下に置いた立ち絵とゲームがそのまま見える。/ Empty areas of the talk, game, alert and stinger screens are fully transparent.
4. 小さい字は地とのコントラストが 4.5 以上、大きい字は 3 以上で、枠からはみ出す字も重なる字もない。/ Small text has contrast of at least 4.5, large text at least 3, and no text overflows or overlaps.
5. 雑談で札と通知が顔に重ならず、枠のゲーム画面では札がゲームを 1 か所も隠さない(全画面では 8% 未満)。/ Panels and alerts never cover the face in talk; panels cover 0% of the framed game and under 8% of the full-screen game.
6. 待機の時計が 1 秒ごとに減り、開始の時刻に「まもなく」に変わる。/ The countdown ticks every second and switches to "Any moment" at start time.
7. 4 種類の通知を続けて出すと、重ならずに順番に出て、消えたあと何も残らない。/ Four alerts fired in a row appear one at a time and leave nothing behind.
8. 切り替えの演出が、シーンの替わる瞬間に画面を全部隠し、始まりと終わりでは完全に透明。/ The stinger hides the whole frame at the cut and is fully transparent at both ends.
9. どの画面でもエラーが 0 件で、外部への読み込みがない。/ No console errors and no external requests on any screen.
10. 実際のサービスとつないでいない通知を、つながっているように伝えていない。/ Alerts not connected to a real service are clearly described as not connected.

## よくある失敗 / Common mistakes

- **明るい絵の上に白い文字を直に置いて読めなくなる。** 作るときに、入道雲と家の明かりの上の時計で実際に起きた。絵の左側を暗くするか、札を敷く。見た目で「読めそう」と判断せず、`shots.mjs` の数字で決める
- **長い名前と英語の題で崩れる。** 日本語の短い見本だけ見て終わらない。いちばん長い予定と 2 件の目標でも撮る
- **題の最後の 1 文字だけが次の行に落ちる。** 題は 7 割までの縮小で 1 行に収める作りにしてある。CSS で文字の大きさを固定しない
- **OBS で背景が白い・黒い。** 「カスタム CSS」の `background-color: rgba(0, 0, 0, 0)` を消していないか見る。YouTube のコメント欄は `chat-youtube.css` が透明にする
- **コメント欄の CSS が急に効かなくなる。** YouTube がページの作りを変えると起きる(要素の名前は 2026-12-23 に実際のページで確かめた)。OBS 30.2.2 では YouTube に CSS が当たらない不具合があり、30.2.3 で直ったと報告されている。先に OBS を新しくする
- **重い。** 動きは `transform` と `opacity` だけにしてある。型を足すときに `filter: blur`・`backdrop-filter`・動く `box-shadow`・SVG の中身のアニメを使わない。使っていないソースは「表示されていないときにソースをシャットダウン」にチェックし、それでも重ければ `motion: 'calm'`、ソースの FPS を 30 にする
- **`config.js` の書き間違いで何も出ない。** カンマと引用符の閉じ忘れが多い。`check.mjs` が止まって行番号を出す
- **字体が PC によって違う。** Mac はヒラギノ、Windows は游・BIZ UD を順に探す。同じ字にしたいときは、使ってよい字体を PC に入れて `themes/*.js` の `fonts` の先頭に書く

## 確かめた範囲 / What was tested

macOS の Google Chrome(画面を出さない動かし方)で、6 つの型の全画面を確かめた。YouTube のコメント欄の CSS は、実際のポップアウトのページに見本のコメントを入れて確かめた。**OBS の中での表示・重さ・スティンガーの再生・obs-websocket からの通知、Windows での見た目は未確認。** / Tested in headless Google Chrome on macOS and, for the chat CSS, on the live YouTube pop-out page. Not yet tested inside OBS or on Windows.
