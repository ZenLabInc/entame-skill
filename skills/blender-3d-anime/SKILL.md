---
name: blender-3d-anime
description: "3D animation from one sentence, with Blender. Describe a scene in one line and it builds a short 3D animation of characters or objects in Blender, a few seconds long, exported as MP4. 日本語の一言から、Blender で短い 3D アニメーション(キャラや物が動く数秒〜十数秒の動画)を作り、mp4 に書き出す。「3D アニメを作って」「〇〇が跳ねる 3D 動画」「Blender で動画にして」と頼まれたら使う。Blender と ffmpeg だけで、手元の PC で無料で動く。"
metadata:
  source: https://entame-skill.jp/s/io2BFqt1MB  # 元のスキル。改造して配るときも、この行は残してください
---

# 一言で 3D アニメーション(blender-3d-anime)

ユーザーが「どんな場面で、何が、どう動くか」を一言で言ったら、次の 0〜5 を順に行う。
Blender を画面で操作せず、**Blender の Python(bpy)で場面を組み、背景モードで書き出す**。
道具はこのスキルのフォルダの `scripts/`:`animkit.py`(形・色・動き・カメラ・光の道具箱)と `render.py`(書き出し)。

## 0. 道具を確かめる(初回だけ)

```bash
python3 <このスキルのフォルダ>/scripts/render.py check
```

- `Blender が見つからない` と出たら入れる(無料):Mac は `brew install --cask blender`、Windows は `winget install BlenderFoundation.Blender`、どちらも https://www.blender.org/download/ からでもよい。入れたら、もう一度 `check`
- `"ffmpeg": false` なら ffmpeg を入れる:Mac は `brew install ffmpeg`、Windows は `winget install Gyan.FFmpeg`
- Blender 4.2 以降で動く(5.1 で確かめた)

## 1. 場面を決める(AI の仕事)

一言を、次の 6 つに書き下してユーザーに 3〜6 行で見せる(聞き返さずに決めてよい。ユーザーが直したら従う):

- **主役**:何を、どの形の組み合わせで作るか(例:ロボット=角を丸めた箱の体+球の頭+円柱の腕+光る目)
- **動き**:秒ごとに何が起きるか(例:0〜2 秒 ぴょんぴょん跳ねる → 2〜4 秒 星が出る → 4〜8 秒 星を集めて回る)
- **カメラ**:どこから見て、動くか(ゆっくり回り込む `orbit` がいちばん映える)
- **色**:空・地面・主役の色。3〜4 色に絞る。パステルや明るい色が失敗しにくい
- **長さと大きさ**:既定は 8 秒・24 コマ/秒・1920×1080。縦の動画(ショート)なら 1080×1920
- **ひとこと**:見せ場(いちばん驚くところ)をどの秒に置くか

## 2. 場面のスクリプトを書く

作業フォルダに `scene.py` を書く。先頭は必ずこの 2 行:

```python
import sys, os; sys.path.insert(0, os.environ["ANIMKIT_DIR"])
from animkit import *
```

使える道具(全部 `animkit.py` にある。足りなければ bpy を直接使ってよい):

| 道具 | すること |
|---|---|
| `setup(seconds, fps, size, sky)` | 空の場面・長さ・大きさ・空の色(最初に 1 回) |
| `ground(color)` | 地面 |
| `ball` `box(bevel=)` `tube` `cone` `ring` `star` `text3d` | 形。`color="#rrggbb"`、`parent=` で親につなぐ、`glow=3` で光る、`metal=1` で金属 |
| `empty(name, loc)` | 見えない親。体・頭・腕をまとめて動かす取っ手にする |
| `key(obj, "location", {フレーム: 値})` | キーフレーム。`"rotation_euler"` `"scale"` も。`ease="BOUNCE"` で弾む |
| `hop(obj, times, height)` | その場で跳ねる(着地でつぶれる) |
| `spin(obj, turns)` `path(obj, 点の列, face=True)` `pop_in(obj, at)` | 回る・道を進む・弾んで出てくる |
| `camera(loc, look, orbit=0.15)` | 主役を見つめるカメラ。`orbit` で回り込む |
| `sun()` `lamp(loc)` | 光。`sun` 1 つ+横か後ろから `lamp` 1 つが基本 |
| `sec(秒)` | 秒 → フレーム番号 |

書くときの決まり:
- キャラは `empty` を親にして体の部品をつなぎ、**動きは親に付ける**(部品がばらばらに動かない)
- 顔は「目=小さい黒か白の球(`glow` を少し)」だけでも十分かわいい。目を主役の前(カメラ側)に置く
- 角度はラジアン(`math.radians(30)`)。Z が上
- 物を地面に置くときは、下の端が Z=0 になるように高さを決める(浮く・めり込むを防ぐ)

## 3. 静止画で確かめる(必ず)

```bash
python3 <このスキルのフォルダ>/scripts/render.py sheet scene.py sheet.png
```

- 動きの 0%・25%・50%・75%・100% の 5 枚が横に並んだ 1 枚ができる(数秒〜数十秒)。**Read で画像を開いて自分の目で見る**
- 見ること:主役が画面に入っているか・小さすぎないか / 地面に浮いたりめり込んだりしていないか / 動きが時間に沿って進んでいるか / 色が白飛び・真っ暗になっていないか
- おかしければ `scene.py` を直して、もう一度 `sheet`。気になる瞬間は `render.py still scene.py s.png --at 3.5` で 1 枚を大きく見る
- `Blender でエラー` と出たら、出た行を読んで `scene.py` を直す

## 4. 動画に書き出す

```bash
python3 <このスキルのフォルダ>/scripts/render.py movie scene.py 完成.mp4
```

- まず速く見たいときは `--half`(半分の大きさ)。Apple シリコンの Mac で 8 秒(192 コマ)が 1080p で数分
- 書き出した mp4 から 2〜3 枚を `ffmpeg -ss <秒> -i 完成.mp4 -frames:v 1 確認.png` で切り出して見る

## 5. 伝える

- できた mp4 の場所・長さ・書き出しにかかった時間
- 場面の決め(主役・動き・カメラ・色)と、直したところ
- 「次はこう頼むともっと良くなる」を 1〜2 個(例:「カメラをもっと寄せて」「最後に文字を出して」)
- `scene.py` は残す。ユーザーが「もっと速く」「色を変えて」と言ったら、`scene.py` を直して 3 からやり直す
