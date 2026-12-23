---
name: settei-sheet
description: "Anime character reference sheet: front, side, back, 6 expressions, color palette. From one drawing or a description, builds a single 4K character sheet with three views, six expressions, height marks and color swatches, and redraws parts that do not match. キャラの絵 1 枚か言葉の説明から、アニメの設定画(正面・横・後ろ・表情 6 つ・色見本・身長の目盛り)を 1 枚にまとめる。絵は手元の PC の Anima と SnapRef で描き(ローカル・無料)、向きどうしの色・丈・背の高さを機械で点検し、食い違ったら描き直す。できた設定画を参照にして、同じキャラで場面の絵も描ける。「設定画を作って」「三面図を作って」「このキャラの正面・横・後ろと表情差分がほしい」「同じキャラで別の場面を描いて」と頼まれたときに使う。"
metadata:
  source: https://entame-skill.jp/s/WsbR2q6bZA  # 元のスキル。改造して配るときも、この行は残してください
---

# settei-sheet — キャラの設定画を 1 枚に組む

できるもの:`sheet.png`(3840×2160)。正面・横・後ろの全身(頭と足を同じ線にそろえ、10cm ごとの目盛りと頭身の線つき)、表情 6 つ(普通・喜・怒・哀・驚・照)、絵から測った色見本(地の色と影の色の #番号)、名前・身長・メモ。ほかに、各向きと表情の透過 PNG と、同じキャラで描いた場面の絵。

**なぜ 1 枚に 3 方向を描くか**:向きごとに別々に描くと、ボタンの数・丈・えりの形が向きごとに変わる。横長の 1 枚に 3 方向を同時に描くと服がそろうので、それを切り分けて使う。

## 要るもの(全部無料)

| 道具 | 使いみち | 入れ方 |
|---|---|---|
| Python 3.10 以上と Pillow・numpy | 切り抜き・点検・組み立て | `pip install pillow numpy` |
| ComfyUI と Anima のモデル | 絵 | 下 |
| 参照アダプタ SnapRef | 表情と場面を同じキャラにする(**必須**) | 下 |
| 日本語のゴシック体 | 文字 | macOS のヒラギノ、Windows の游ゴシック、Linux の Noto Sans CJK を自動で探す。ほかの書体は環境変数 `SETTEI_FONT` にファイルの場所 |

### Anima と SnapRef の入れ方(要点)

1. ComfyUI を入れる(https://github.com/comfyanonymous/ComfyUI の README のとおり。`git clone` して、その中に Python の環境 `.venv` を作る)
2. Anima のモデルを配布ページ https://huggingface.co/circlestone-labs/Anima から取り、ComfyUI の `models/` に置く:本体 `anima-turbo-v1.2.safetensors` → `diffusion_models/`、テキストエンコーダ `qwen_3_06b_base.safetensors` → `text_encoders/`、VAE `qwen_image_vae.safetensors` → `vae/`(合わせて約 6GB)。名前が違うときは環境変数 `ANIMA_MODEL`・`ANIMA_CLIP`・`ANIMA_VAE`
3. Anima 用の参照アダプタ SnapRef の ComfyUI 用ノード(`custom_nodes/` に置く。`SnapRefSimple` が増える)とアダプタ(`models/loras/snapref_v1a.safetensors`。名前が違えば `ANIMA_SNAPREF`)を入れる。「SnapRef Anima ComfyUI」で探す
4. 環境変数 `ANIMA_DIR` に ComfyUI のフォルダ(`main.py` がある所か、その 1 つ上)を書く。動いていなければスクリプトが立て、終わったら止める。もう動いている ComfyUI を使うなら `COMFY_URL`(既定 `http://127.0.0.1:8188`)

Anima のモデルは非商用のライセンス。作った絵を使ってよい範囲は、配布ページの決まりを自分で確かめる。

入ったかの確かめ:`python3 scripts/test_tenken.py`(点検の確かめ。絵の生成なし。「全部通過」と出る)と、`python3 scripts/gen.py "1girl, solo, smile, simple white background" -o test.png`(絵が 1 枚出る)。

## 手順(AI の仕事)

以下 `scripts/` はこのスキルのフォルダの中。`DIR` は作る物を置く新しいフォルダ。1 人分でおよそ 6〜10 分(M5・32GB の Mac。3 方向の候補が 1 枚 50〜80 秒、表情が 1 枚 20〜30 秒。ほかの重い作業と同時だと 2 倍ほどになる)。

### 1. キャラのファイル `chara.json` を書く

`scripts/chara.example.json` を写して直す。絵の説明(`who`・`look`・`outfit`・`outfit_top`)は**英語のタグや短い文**、設定画に出る字は日本語。

| 項目 | 書くこと |
|---|---|
| `name` `kana` `height_cm` `info` | 名前・読み・身長・見出しに並べる項目(3 つまで。例 `{"年齢": "19 歳"}`) |
| `image` | 絵 1 枚から作るとき、その絵の場所(このファイルからの相対)。全身で、背景が無地に近い絵がよい。言葉だけで作るなら書かない |
| `who` | 人数・年ごろ・体格。例 `1girl, young adult woman` / `1boy, middle-aged man, large sturdy build` |
| `look` | 髪(長さ・形・色)と目の色。向きが変わっても同じ所だけ |
| `outfit` `outfit_top` | 服を上から順に、**色+素材か形+物**で全部。`outfit_top` は、正面の絵の胸から上に見える服だけ |
| `parts` | 色見本に出す部位(8 つまで)。`color`=目安の色、`y`=ある場所(頭のてっぺん 0〜足の裏 1)。髪に `"hair": true`、肌に `"skin": true`、丈を比べたい物(髪・上着・ズボン)に `"length": true`(長い三つ編みやポニーテールなど、正面から長さが見えない髪には付けない)。後ろから見えない物は `"views": ["front", "side"]`(肌もこれにして、`y` は顔の範囲 `[0, 0.2]`)。`outfit` に書いた物だけを入れる(書いていないくつ下などは、向きごとに変わって NG になる) |
| `memo` | 設定のメモ(3〜4 行。絵を見て、合っていることだけ書く) |

`image` があるときは、AI がその絵を開いて見て、`look`・`outfit` を絵のとおりに書く(絵と違う言葉を書くと、言葉のほうへ引っ張られる)。

崩れにくいキャラの決め方:
- 左右で違う物(片側だけの髪飾り・肩掛けのかばん・片目隠し)は、横と後ろで左右が入れ替わる。左右同じデザインにする
- **前を開けて羽織る服(開いたカーディガン・コート)は避ける。** 後ろ向きで背中の布が消えて、そでだけになる失敗がとても多い。前を閉めた服・かぶる服・ベストにする
- 細かい柄・文字・マークは向きごとに変わる。無地の色の面で特徴を出す
- 手に物を持たせない(設定画は手ぶら。持ち物は場面の絵で描く)
- 広いズボン(wide trousers)はスカートに見える絵になりやすい。`loose straight trousers` のように書く
- `yellow-green` のような 2 つの色の名前をつないだ言葉は、2 色に分かれて塗られることがある。`lime green` のように 1 つの色の名前にする
- やせ型・細身は `slim build` だけでは伝わりにくい。服の形でも書く(`slim fit trousers`・`narrow shoulders`)
- 白髪・銀髪は、白い背景とまぎれて点検が間違えることがある。`look` に `light gray hair` や `silver gray hair with gray shading` のように、灰色の影を付けて書く
- 出したくない物を書いても消えない(このモデルは「〜なし」が効かない)。出したい物だけ書く
- 作家名・作品名・既存のキャラの名前を書かない

### 2. 3 方向の候補を描いて選ぶ

```
python3 scripts/settei.py draw chara.json --out DIR --seeds 1 2 3
```

1 回の生成は数分かかる。時間の上限で止まる環境では、裏で動かして終わりを待つ。

候補ごとに機械の点検の結果が出る(同じ向きが余分に描かれて 4 人になった候補は、そろう 3 人を自動で選ぶ)。`DIR/miru_cand.png` と、よさそうな `DIR/cand/<番号>.png` を AI が開いて見て、**3 方向で髪型・服の形・ボタンの数が合い、指や足が崩れていない**ものを 1 つ選ぶ。合うものがなければ `--seeds 4 5 6` で足す。NG が残った候補でも、絵を見て崩れていなければ選んでよい(白い髪や白い服は、背景とまぎれて NG になることがある)。逆に、NG 0 でも目で見ておかしければ選ばない。6 枚描いても合わないときは、合わない所の言葉を `outfit` でもっとはっきり書く(丈・えり・ボタンの数)か、そのデザインをやめて簡単にする。

```
python3 scripts/settei.py pick chara.json --out DIR --seed 2
```

3 方向に切り分け、正面の絵に多い色の一覧を出す。`parts` の `color` と `y` を、この一覧に合わせて直す(色見本はここが目安になる)。**表情を描く前に直す**(表情で描き替える範囲も、肌と髪の色から決まる)。黒い髪は、一覧の中の暗い灰色がそれにあたる。

### 3. 表情を描く

```
python3 scripts/settei.py faces chara.json --out DIR
```

正面の絵の頭から胸までを切り出したお手本(`face_ref.png`)の、**顔の中(肌・目・まゆ・口)だけ**を表情ごとに描き替える。髪と服はお手本の絵がそのまま残るので、3 方向とずれない(全部を描き直すと、えり・前の合わせ・三つ編みの場所・髪の質感が表情ごとに変わる)。

描き替えた範囲は `DIR/face_mask.png`(白い所)。目・まゆ・口が全部入り、前髪と服が入っていないかを見る。おかしいときは、`parts` の髪と肌の `color` を `pick` の一覧の色に直して、もう一度描く。

### 4. 点検する

```
python3 scripts/settei.py check chara.json --out DIR
```

- 機械が見るのは、人数・切れ・背の高さ・色の差・丈・背中の布の広さ・顔の向き(後ろに顔がないか、横が真横か)・表情の頭の大きさと色だけ。NG の行の「→」のとおりに直す
- **髪型や服の形・指・表情の中身は機械では分からない。** 最後に出る「AI が目で見る項目」を、`miru_views.png` と `miru_faces.png` を開いて 1 つずつ見る。見ないで「OK」と言わない

食い違ったときの直し方:

| 食い違い | 直し方 |
|---|---|
| 3 方向のどれかの服・髪・向きが違う | その向きだけを描き直さない(ほかと合わなくなる)。別の候補を `pick` するか、`draw --seeds` で足す。`pick` し直したら表情も描き直す |
| 表情が 1 つだけ違う(別人・怒って見えない・目や口がない) | `faces --only anger --seed 7` のように、その表情だけ番号を変えて描き直す(名前は normal joy anger sad surprise shy) |
| 顔の一部だけ描き替わっていない・前髪に描き足された | `face_mask.png` を見て、`parts` の髪と肌の `color` を直して描き直す |
| 表情の変わり方が弱い・強い | `--denoise 1.0`(大きく変える)か `--denoise 0.85`(お手本に近い)。既定は 0.95 |
| 表情の言葉がこのキャラに合わない(怒りすぎ など) | `chara.json` に `"faces": {"anger": "slightly angry, frowning, closed mouth"}` と書いて、その表情だけ描き直す |
| 色見本が取り違えられた | `parts` の `color`・`y` を直して `check`(描き直しは要らない) |

直したら `check` をもう一度。機械の NG が 0 で、目で見る項目が全部 OK になってから次へ。ただし、デザインどおりなのに出る NG は、絵を見て確かめたうえで残してよい(胸あてエプロンは後ろで細くなるので「背中」と「丈」、上着とズボンが同じ色なら「色見本の取り違え」、すそで隠れたくつの色)。残した NG はユーザーに伝える。同じ表情を 3 回描き直しても残る食い違いは、残っていることをユーザーに伝える。

### 5. 設定画に組む

```
python3 scripts/settei.py sheet chara.json --out DIR
```

`DIR/sheet.png` を開き、字のはみ出し・色見本の色・頭身の線(頭 1 の線があごの高さか)を見る。線があごとずれているか、線が出ないとき(ひげ・えりで、あごの高さを間違えたか見つけられなかった)は、`miru_views.png` の横線であごの高さを読み、`chara.json` に `"heads"` を書いて組み直す(あごが 84% の線なら 100 ÷ (100 − 84) = 6.3)。

### 6. 同じキャラで場面を描く(頼まれたら)

`scenes.json` に場面を英語で書く。服と髪は自動で足すので、**ポーズ・場所・光・構図だけ**を書く。

```json
[{"id": "cafe", "prompt": "sitting at a wooden table in a small cafe, holding a white mug with both hands, warm window light", "size": [1216, 832], "seed": 1}]
```

```
python3 scripts/settei.py scene chara.json --out DIR --scenes scenes.json
```

`DIR/miru_scenes.png` に設定画の正面と並ぶ。服・髪・目の色と、ボタンなどの数が合わない場面だけ `--only cafe --seed 5` で描き直す。背中が見える場面は、その場面に `"views": ["back", "front"]` を足すと、後ろの絵も参照にする(書かなければ正面だけ)。設定画の絵は無地の背景なので、場所は短く、はっきり書く。

## 終わったら伝えること

`sheet.png` の場所、機械の点検の結果(NG の数)、目で見て直した所、残った食い違い。機械の点検だけで「一致した」と言わない。

## 分かっている限界

- 左右で違うデザイン・細かい柄・文字・前を開けた羽織り物は、向きをまたいで合わない
- 3 方向の絵は 1536×1024 で描き、設定画では広げて使う。もっと大きく描かせると、頭や足が切れたり、同じ向きが余分に出たりしやすい
- 頭身の線は、肌の色からあごの高さを見つけている。ひげ・マフラーなどであごが隠れるとずれる(`heads` で直す)
- 設定画は 1 人ずつ。2 人を並べた絵は作らない
