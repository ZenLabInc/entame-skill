---
name: jrpg-maker-kit
description: "JRPG Maker Kit: a classic Japanese RPG in the browser, re-themed by editing data only. A dependency-free JRPG kit: tile maps, command battles, party, gear, shops, events, saves, chiptune, JA/EN, touch. All content is one data file; a checker balances enemies by AI battles and finds broken maps and flags. JRPG Maker Kit: a classic Japanese RPG in the browser, re-themed by editing data only. A dependency-free JRPG kit: tile maps, command battles, party, gear, shops, events, saves, chiptune, JA/EN, touch. All content is one data file; a checker balances enemies by AI battles and finds broken maps and flags. Classic JRPG kit for one browser file: tile maps, command battles, party, shops, events, saves, chiptune, JA/EN, touch. All content is data; a Node checker balances it by AI-vs-AI battles. 日本の王道 RPG(マップ・コマンド戦闘・なかま・店・イベント・セーブ・曲)を依存なしで作る部品と、強さ・地図・旗の点検スクリプト。「RPG を作って」「海賊の話の RPG にして」「敵の強さを調整して」と頼まれたら使う。"
metadata:
  source: https://entame-skill.jp/s/WrjezOmeEO  # 元のスキル。改造して配るときも、この行は残してください
---

# 王道 JRPG を作る道具箱(jrpg-maker-kit)/ JRPG Maker Kit

1 つのフォルダをブラウザで開くだけで遊べる、日本の王道 RPG の部品です。外から何も読み込みません(画像・音・フォントのファイルも 0)。
A complete classic JRPG that runs by opening one folder in a browser. No dependencies, no image or audio files.

- **地図**:16×16 のタイルを文字で並べる。タイルも人も敵もコードのドット絵(20 色)。歩く・話す・宝箱・カギの扉・ワープ・なかまが後ろをついてくる・夜と朝で色が変わる
- **戦闘**:たたかう・とくぎ・どうぐ・ぼうぎょ・にげる。素早さ順、属性(弱点 1.5 倍・耐性 0.5 倍)、状態の異常(どく・ねむり)、強化と弱体、全体攻撃、ボスの行動の型
- **育てる**:経験値とレベル、技を覚える、装備 3 か所、店(買う・売る・その場で装備)、宿、どうぐ
- **物語**:条件と旗で動くイベント(会話・選択肢・戦闘・なかま加入・場面転換・暗転・ゆれ)、はじまりの場面、おわりの画面
- **そのほか**:セーブ(localStorage)、メニュー、ドット絵の窓、WebAudio で合成した曲 10 と効果音 29、日本語と英語の切り替え、キーボード・タッチ・マウス
- **見た目の作り込み(書かなければ前と同じ)**:奥行きのある戦闘の背景・光の筋・漂う泡・灯り・当たった瞬間の止めとゆれ・大きな数字・飛び散る粒・ボスの登場と撃破の演出・色の変わり目の波(下の「見た目を作り込む」)
- **点検スクリプト**(`check.js`、Node だけ):AI の一行に道すじを何百回も歩かせ、地点ごとの勝率・ターン数・受けた傷を表にして、強すぎる・弱すぎる敵と**直す数字**を出す。行けない場所、立たない旗、手に入らないカギ、出られない部屋、無い物への参照も見つける

**内容はすべて `game-data.js` の 1 ファイル。** 「海賊の話にして」と言われたら、エンジンは触らずデータだけを直します。
**All content lives in `game-data.js`.** To re-theme the game, edit data only and leave the engine alone.

## ファイル / Files

| ファイル | 役目 |
|---|---|
| `reference/index.html` | 入口。3 つの JS を読んで始めるだけ / entry page |
| `reference/game-data.js` | **内容のすべて**(見本「よあけのランタン」:町 1・野原 1・洞くつ 2 階・ボス 1、10〜15 分)/ all content |
| `reference/jrpg-engine.js` | 画面・操作・音(そのまま写す)/ screen, input, sound: copy as is |
| `reference/jrpg-rules.js` | 戦闘・成長・条件の決まり。画面を持たないので、ゲームと点検が同じ計算を使う / rules shared by game and checker |
| `reference/check.js` | 点検(`node check.js`)/ the checker |

## AI の仕事 / What the agent does

1. 作業フォルダに `reference/` の 5 つのファイルを写す(同じフォルダに並べる)。Copy the five files in `reference/` into the project folder, side by side.
2. まず見本のまま `index.html` をブラウザで開き、動くことを確かめる。`node check.js` が「誤り 0 件」と出ることも確かめる。Open `index.html` and run `node check.js` before changing anything.
3. 頼まれた物語に合わせて **`game-data.js` だけ**を書き換える(下の「物語を作り替える順番」)。Edit **only `game-data.js`**.
4. 書き換えるたびに `node check.js` を回し、誤り(✗)を 0 にする。注意(!)は読んで、直すか、わざとなら残す。Run `node check.js` after each change until there are no errors.
5. ブラウザで最初から最後まで遊び、コンソールに誤りがないことを確かめる(下の「確かめ方」)。Play it through in a browser.

エンジンに無い仕組み(たとえば乗り物・ミニゲーム)を頼まれたときだけ `jrpg-engine.js` に手を入れます。数字や文や絵を変えるためにエンジンを直さないでください。

## 物語を作り替える順番 / Re-theming order

「海賊の話にして」の例。上から順に直すと、途中でも `check.js` が通りやすい。

1. **題名と始まり**:`index.html` の `<title>`(タブの名前)と、`meta`(`title` 題名・`subtitle` 副題・`credit` 題名の画面の右上の小さな文・`titleMap` 題名の画面の後ろに映す地図と位置 `{ map, x, y }`・`start` 最初の地図と位置・`party` 最初のなかま・所持金・持ち物・`intro` = はじまりの場面・`home` = 全滅したとき戻る場所)
2. **色と絵**:`palette.colors`(20 色。文字 1 つが 1 色)。タイルは `A.〇〇` の 16 行×16 文字、人は `chars`(ひな形を色で塗り分ける。`long` で長い髪、`hat` で帽子)、敵は `enemyArt`(形を並べる。輪郭と陰影は自動)
3. **地図**:`maps`。`rows` に文字を並べ、文字とタイルの対応は `tiles`(`solid` 通れない・`safe` 敵が出ない・`counter` 机ごしに話せる)。物は `objects`
4. **人・敵・技・物**:`actors`・`enemies`・`groups`(敵の組)・`skills`・`items`・`shops`・`states`・`elements`
5. **会話と出来事**:各 `objects` の `script`、`intro`
6. **曲と音**:`music`・`sfx`(そのまま使ってもよい)
7. **点検の道すじ**:`route`(遊ぶ人が通る順。下の「点検」)→ `node check.js` で強さを合わせる
8. **見た目**(頼まれたら・時間があれば):`look`・`backs` の `layers`・`ambience`(下の「見た目を作り込む」)

作り替えで実際につまずいた所(別の物語を 6 本作って分かったこと):

- **最初に書いた数字は、まず外れる。** 海底の物語では、頭で決めた数字のままだと注意が 13 件(敵が弱すぎる 11 件)、ボスは 5.0 ターン・受けた傷 39% だった。表の「直し方の例」を 2 回入れて注意 0 件、ボスは 10.6 ターン・134% になった
- **なかまが 1〜2 人の間に出る組は 1 体だけにする。** Lv1 で 2 体組に当たると全滅する。2 体以上の組には出る条件を付ける(`['f4', 3, 'party:〇〇']`)
- **地図に置く敵の絵は `sprite: { enemy: 絵の名前 }`。** 敵の id ではなく `enemyArt` の名前を書く(見本は同じ名前なので気づきにくい)。戦闘用に大きく描いたボスは地図では大きすぎるので、同じ `ops` で `scale` だけ小さくした絵をもう 1 つ作って置く
- **人型でない住人・置き物**は、`objects` に 16×16 の絵のコマを登録して(`objects: { bear: [コマ1, コマ2] }`)、`sprite: { obj: 'bear' }` で置く。コマが 2 つ以上あれば自動で動く
- **宿の人の名前は `names.innkeeper`。** `['inn', 値段]` は話す人を `innkeeper` と決めて呼ぶ。歩く絵の名前を変えても `names.innkeeper` は要る(無いと `check.js` が注意する)
- **旗 `night` と `dawn` はエンジンが名前で見ている。** 地図の `nightMusic` は、旗 `night` が立っていて `dawn` が立っていない間だけ鳴る。夜の色(`night: '条件'`)はどんな旗でもよいが、`nightMusic` を使うなら旗の名前を `night`・`dawn` にする
- **`palette.glow` の色は暗い場面でも光る。** 見本は `h j 5 c`。地面や壁にこの色を使うと、夜の場面でそこだけ浮く。灯り・火・窓だけに使う
- **カギの扉の文は「鉄の扉だ」と決まっている。** 物語に合わせるなら `data.text.locked` と `data.text.unlock` で変える
- **店の名前は短く。** 窓の幅は 62 ドット。日本語 6 字・英語 10 字を超えると途中で切れる(`check.js` が注意する)

文はすべて `T('日本語', 'English')` で 2 か国語にする。片方だけだと `check.js` が誤りにする。

## データの書き方(要点)/ Data format

```js
// 地図 / a map
town: {
  name: T('みなと町', 'Port Town'), music: 'town', back: 'town',        // back = 戦闘の背景 / battle backdrop
  night: 'night&!dawn',                                                  // この条件のあいだ夜の色 / night tint while true
  encounters: { rate: 0.085, min: 5, groups: [['f1', 3], ['f2', 1]] },   // 1 歩ごとの確率・最低歩数・[組, 重み, 出る条件(なくてもよい)]
  rows: ['TTTTTT', 'T....T', 'T.=D.T', 'TTTTTT'],                        // 文字 1 つ = タイル 1 枚(tiles で決める)
  objects: [
    { type: 'npc', char: 'elder', x: 2, y: 1, dir: 'down', if: '!met', script: [['say', 'elder', T('よく来た。', 'Welcome.')], ['set', 'met']] },
    { type: 'chest', x: 4, y: 1, item: 'herb', n: 2 },                   // gold: 50 と書けばお金 / or gold: 50
    { type: 'door', x: 3, y: 2, key: 'oldkey' },                         // カギで開く扉 / locked door
    { type: 'warp', x: 3, y: 2, to: ['field', 5, 1, 'down'] },           // 踏むと移る / step on it to travel
    { type: 'sign', x: 1, y: 2, text: T('北:灯台', 'North: Lighthouse') }
  ]
}
```

- **条件**(`if`・`night`・`['if', …]`):`'旗'`、`'!旗'`、`'a&b'`、`'a|b'`、`'item:物'`、`'party:なかま'`、`'gold>=50'`
- **命令**(`script` に並べる):
  `['say', 話す人, T()]` `['narrate', T()]` `['set', 旗]` `['give', 物, 数]` `['take', 物, 数]` `['gold', 額]` `['join', なかま]` `['battle', 組]` `['warp', 地図, x, y, 向き]` `['shop', 店]` `['inn', 値段]` `['heal']` `['save']` `['if', 条件, [真], [偽]]` `['choice', T(問い), [[T(答え), [命令…]], …]]` `['call', 名前]`(`data.scripts`)`['sfx', 音]` `['music', 曲か null]` `['shake', ms]` `['flash', 色, ms]` `['fade', 'out'|'in', ms]` `['wait', ms]` `['face', 向き]` `['end']`(おわりの画面)
- **話す人**は `actors` か `names` の名前。`null` なら名前なしの地の文
- **物**:`trigger: 'touch'` で踏んだとき、`solid: false` ですり抜け、`w`・`h` で大きさ(マス)、`sprite: { obj | char | enemy }` で見た目、`ox`・`oy` で絵をずらす
- **技**:`{ name, desc, mp, target: 'enemy'|'enemies'|'ally'|'allies'|'self', effect, anim, menu }`。`effect` は `power`(威力)・`stat`(`'atk'` か `'mag'`)・`base`・`element`・`hits`・`heal: {base, mag}`・`state: {id, rate}`・`cure`・`revive`
- **傷の式**:物理は `(こうげき − ぼうぎょ/2) × power`、魔法は `base + まりょく × power − ぼうぎょ/4`。±15% のばらつき、会心 6%(1.6 倍)、弱点 1.5 倍、耐性 0.5 倍、ぼうぎょ中は半分
- **敵**:`{ name, art, hp, atk, def, mag, spd, exp, gold, weak, resist, immune, drops, ai }`。`ai` は `{ skill, w(重み), hpBelow, hpAbove, every, at, force }`。`every: 3, at: 0, force: true` で「3 ターンごとに必ず」
- **敵の組**:`{ enemies: [...], boss, noEscape, retry(負けたらやり直し), music, back }`
- **なかま**:`{ name, job, char, lv(加わるときのレベル), base, grow(1 レベルごとの伸び), equip, learn: [[レベル, 技]] }`
- **曲**:`{ bpm, voices: [{ wave, vol, notes }], drums }`。`notes` は `'c4 e4:2 -:1 g#4'`(音名+オクターブ:長さ。単位は 8 分音符。`-` は休み、`|` は見やすさ用)。`drums` は `k s h -`。**声部の長さをそろえる**(`check.js` が確かめる)
- **決まり文句**(「たたかう」「{t} に {n} の ダメージ!」など)は `jrpg-engine.js` の先頭の `SYS`。`data.text = { cmdAttack: T('きる', 'Slash') }` のように同じ名前で書けば差し替わる。お金の単位は `meta.currency`
  - 名前の一覧:コマンド `cmdAttack cmdSkill cmdItem cmdGuard cmdEscape`/戦闘 `appear appearMany attack useSkill useItem dmg crit weak resist miss heal mp deadEnemy deadAlly revive stateOn stateOff cantact guard escapeOk escapeFail escapeBlocked nomp noeffect immune dot win reward drop levelup learn lose wake`/地図 `got gotN gotGold empty locked unlock joined yes no`/宿と店 `innAsk innNo innPoor innDone buy sell leave poor bought sold equipNow own nothing`/メニュー `mItem mSkill mEquip mStatus mSave mOption saved saveFail cantUse noItems noSkills none remove optLang optSound on off optTitle`/題名とおわり `newGame cont help theEnd playTime battles thanks`/能力 `lv atk def mag spd next all`。文の中の `{a}` 動く人・`{t}` 相手・`{n}` 数・`{s}` 技や状態・`{i}` 物・`{g}` お金の単位 はそのまま残す
- **戦闘の背景**(`backs`):地図の `back`(か敵の組の `back`)に名前を書く。型は 3 つ
  - `{ type: 'hills', sky: [上の色, 下の色], far: 遠くの丘の色, ground: [地面の色 2 つ], stars: true }`(外。星はなくてもよい)
  - `{ type: 'cave', sky: [...], far: 岩の色, ground: [...], glow: 光の色 }`(洞くつ。つららと岩が出る。`glow` はまん中のぼんやりした光)
  - `{ type: 'layers', … }`(影絵の層を重ねる。森・海底・町・宇宙など好きな景色を作れる。下の「見た目を作り込む」)

## 敵の絵の描き方 / Drawing enemies

```js
slime: { size: [32, 32], scale: 1.5, ops: [
  ['e', 16, 20, 11, 8, '7'],          // 楕円 [中心x, 中心y, 半径x, 半径y, 色] / ellipse
  ['t', 12, 12, 16, 3, 20, 12, '7'],  // 三角 / triangle
  'mirror',                            // ここまでの左半分を右へ写す / mirror left half to the right
  'shade',                             // ここまでに陰影を付ける。あとの形は塗ったまま(目・口)/ shade what was drawn so far
  ['r', 11, 19, 2, 3, '0'], ['r', 19, 19, 2, 3, '0'], ['l', 14, 25, 18, 25, '0'], ['p', 24, 18, '9']   // 四角・線・点 / rect, line, point
] }
```

輪郭は自動で付く。陰影の色は `palette.ramp`(色ごとに `[暗い色, 明るい色]`)。先に大きな形、`shade` のあとに目や模様、の順で描く。

## 見た目を作り込む / Polishing the look(どれも書かなければ前と同じ画面)

データだけで足せる。エンジンは直さない。見本 `game-data.js` は使っていないので、見本の画面は変わらない。
Everything here is opt-in data. Without it the game renders exactly as before.

```js
// 1) 奥行きのある戦闘の背景:影絵の層を奥から重ね、ゆっくり左右にずれる / layered battle backdrop
backs: {
  sea: {
    type: 'layers',
    sky: ['6', 'a', '1'],                          // 上から下への色(2〜4 色。なめらかに混ざる)
    sun: [200, -30, 150, 'c', 0.3],                // 光のかたまり [x, y, 半径, 色, 濃さ](なくてもよい)
    floor: { y: 116, colors: ['6', '1', '0'], edge: '7', speck: '7' },   // 地面の高さ・色・ふちの線・ちらばる点
    layers: [                                      // depth 0(奥)〜1(手前)。0.8 以上は敵より手前に描く
      { depth: 0.15, color: 'b', alpha: 0.35, lit: 'c', shapes: [['hill', 16, 8, 46, 1], ['tower', 258, 22, 64, 'clock'], ['arch', 130, 44, 22]] },
      { depth: 0.45, color: '1', rim: 'a', shapes: [['rock', 128, 56, 15], ['kelp', 38, 46, 3], ['pillar', 70, 8, 34]] },
      { depth: 0.95, color: '0', base: 184, shapes: [['kelp', 3, 98, 5], ['rock', 322, 54, 17]] }
    ],
    ambience: [['tide', seaFlow], [null, seaStill]]   // 下の 2)。条件で切り替えられる
  }
}
// 形 / shapes:['hill', 高さ, 波の大きさ, 波の幅, ずらし] 丘の連なり / ['rock', x, 幅, 高さ] 岩 / ['tower', x, 幅, 高さ, 'clock'] 塔(lit の色で窓と時計)
//   ['pillar', x, 幅, 高さ] 折れた柱 / ['arch', x, 幅, 高さ] 門 / ['kelp', x, 高さ, 太さ] ゆれる草・海藻・つた / ['gear', x, y, 半径, 歯の数, 速さ] 回る歯車
//   rim = 上のふちに付ける明るい色、alpha = 奥の層を淡くする、base = 根元の高さ(手前の層は 184 = 画面の下)

// 2) ambience:光の筋・漂う粒・ゆらぐ光・周りの暗さ。戦闘の背景(backs)にも地図(maps)にも書ける
const seaFlow = {
  rays: { n: 6, color: 'c', alpha: 0.2 },                       // 上からの光の筋(alpha は 0.2 以下に)
  caustics: { color: 'c', alpha: 0.12, top: 116 },              // 水の底でゆれる光の網(top = 地面の高さ)
  motes: [{ kind: 'bubble', n: 24, color: '5', size: 3 }, { kind: 'dust', n: 30, color: 'g', speed: 0.4 }],   // bubble・ember はのぼる、dust・snow はふる
  vignette: 0.4,                                                 // 画面の周りを暗く
  tint: ['a', 0.15]                                              // 色をかぶせる(なくてもよい)
};
const seaStill = { still: true, rays: { n: 4, color: 'f', alpha: 0.1, sway: 0 }, motes: [{ kind: 'bubble', n: 20, color: 'g', size: 3 }], vignette: 0.6 };   // still: 粒もタイルの動きも止まる
maps: { town: { night: 'stopped&!tide', ambience: { night: seaStill, day: seaFlow }, sweep: { dur: 2400, color: 'c' }, … } }
// 地図の ambience は { night, day } と書くと、地図の night の条件で切り替わる。そのまま 1 つ書いてもよい。[[条件, 中身], …] の形も使える
// sweep を書くと、night の条件が変わった瞬間に、色の変わり目が光る波になって画面を横切る(data.look.map.sweep に書けば全部の地図に効く)

// 3) タイルの灯り・影・絵の変化
tiles: {
  'W': { art: 'window', solid: true, light: ['h', 26, 0.4, 1.25], shadow: 6 },   // light: [色, 半径, 濃さ, 夜の倍率, ずらし x, y]。shadow: 下のマスに落とす影の高さ
  '.': { art: 'sand', vary: ['sand2', 'sand', 'sand3', 'sand', 'sand'] }          // vary: 同じ文字のマスに、場所ごとに別の絵を混ぜる(同じ絵を何度も書けば出にくくなる)
}

// 4) 窓・地図・戦闘の見た目
look: {
  window: { fill: ['a', '0'], edge: 'h', edge2: '3', alpha: 0.86 },     // 金具つきの板の窓。会話の窓は行数に合わせて低くなり、話す人の絵(actors の battler)が出る
  map: { shadows: true },                                               // 人の足もとに影
  battle: {
    layout: 'stage',                                                    // 背景が画面いっぱい、左に一行、右に敵、下に小さな札
    party: { x: 100, dx: 33, y: 116, dy: 11 },                          // 一行の立つ場所(先頭の x・y と、1 人ごとのずれ)
    juice: { hitStop: 90, shake: 5, burst: ['gear', 'bubble', 'spark'], colors: 'h43c5' }   // 当たった瞬間の止め(ms)・ゆれ・飛び散る粒の種類(spark gear bubble shard)と色
  }
}
// juice があると、傷の数字は大きく弾み、会心と弱点はさらに大きく光る。layout を書かずに juice だけ書けば、もとの窓の画面のまま手ざわりだけ足せる

// 5) 敵の絵に足せる形と光
enemyArt: { boss: { size: [132, 78], scale: 1.4, float: 3, lights: [[31, 38, 27, 'h', 0.5]], ops: [
  ['g', 74, 15, 13, 10, '3'],              // 歯車 [中心 x, y, 半径, 歯の数, 色]
  ['c', 6, 47, 30, 20, 58, 16, 2, '3'],    // 曲線 [始点 x, y, 曲げる点 x, y, 終点 x, y, 太さ, 色]
  … ] } }
// float = ふわふわ浮く幅、lights = ぼんやり光る所 [x, y, 半径, 色, 濃さ](形と同じ座標)。ops はただの配列なので、for で時計の目盛りやびょうを並べてよい
actors: { hero: { battler: 'heroB', … } }   // 戦闘で立つ絵(enemyArt の名前。右向きに描く)。なければ歩く絵を 2 倍にして使う

// 6) ボスの登場と撃破の専用演出(敵の組に書く)
groups: { boss: { enemies: ['boss'], boss: true,
  enter: { ms: 3200, title: T('時計くじら ボーン', 'Bong, the Clock Whale'), sub: T('— 塔の番人 —', '— Guardian of the tower —') },   // 影のまま横から現れ、題字が出てから色がつく
  death: { ms: 2800, burst: ['gear', 'bubble', 'shard'], colors: 'h43c5' } } }                                                  // ふるえて光がもれ、粒をまき散らし、横に割れてくずれる

// 7) 技の絵(skills の anim)に足した種類:bolt いなずま / bubble あわ / gear 回る歯車 / whirl うず
```

つまずき:

- **色は必ず `palette.colors` の文字で書く。** `rays`・`motes`・`light`・`layers` の色も同じ 1 文字
- **奥の層ほど、空の色に近い色か `alpha` を小さく。** 手前の層(`depth` 0.8 以上)はいちばん暗い色にして `base: 184` で画面の下から生やすと、額ぶちになって奥行きが出る
- **`layout: 'stage'` では敵は右側(x 126〜312)に並ぶ。** 幅 190 を超える絵は左にはみ出して一行に重なる。大きなボスは `size × scale` を 190×115 くらいまでに
- **戦闘用の大きな絵を地図に置かない。** 同じ `ops` で `scale: 0.5` の絵を別の名前で作って `sprite: { enemy: … }` に書く
- **`still: true` は「止まった世界」の表現に使える。** 泡が空中で止まり、タイルの `anim` も止まる。旗が立ったら `still` のない ambience に切り替え、`sweep` で波を走らせると、世界が動き出す場面になる
- **影絵の形は、大きさで見え方が変わる。** 幅の広い `rock` はくし状のギザギザに、細い `kelp` は有刺鉄線のように見えることがある。書いたら画面で見て、幅と高さを直す
- **`palette.colors` の色を差し替えたら、`palette.ramp`(敵の陰影の暗い色・明るい色)も合わせて見直す**
- **`check.js` は `look`・`ambience` の中身までは見ない。** 色の文字を間違えると、その部分が描かれないか黒になる。書いたらブラウザで見る

## 点検 / The checker

```sh
node check.js                 # 全部(誤りがあれば終了コード 1)/ everything; exit code 1 on errors
node check.js --lang en       # 英語で出す / English output
node check.js --runs 1000     # 回数を増やす(既定 300)/ more simulation runs
node check.js --json          # 機械で読む形 / machine-readable
node check.js --no-balance    # 参照・地図・旗だけ / skip the simulation
node check.js --selftest      # わざと壊した 13 通りを見つけられるか(作り替えたデータでも使える)/ proves the checker catches 13 broken variants (works on your own data too)
node check.js path/to/game-data.js
```

**強さの点検**は `data.route` を読む。遊ぶ人が通る順に書く:

```js
route: [
  { name: T('はじまり', 'Opening'), battles: ['intro'] },               // 決まった戦闘 / fixed battles
  { join: 'mio' }, { gold: 120, items: { herb: 3 } }, { shop: 'general' },   // なかま・もらう物・買い物(buy: [...] で買う物を指定できる)
  { name: T('のはら', 'Fields'), map: 'field', battles: 4, loot: 'field' },  // その地図の敵と 4 回戦う。loot = 宝箱を拾う地図
  { heal: true },                                                        // 泉や宿
  { name: T('ボス', 'Boss'), battles: ['boss'], boss: true }
]
```

AI の一行は、傷が深ければ回復し、弱点を突き、ボスには強化と弱体を掛ける、ふつうに上手な遊び方をする(`jrpg-rules.js` の `autoCommands`)。出る表の読み方:

- **勝率・ターン・受けた傷**(1 回の戦闘で受けた傷 ÷ 一行の最大 HP の合計)・残り HP・たおれた人数
- 目安:ふつうの敵は勝率 97% 以上・1.6〜6 ターン・受けた傷 4〜40%。ボスは勝率 90% 以上・6〜18 ターン・受けた傷 80% 以上(= 回復しないと負ける)。`data.balance` で変えられる。**AI は上手に遊ぶので、人の勝率はこれより低い**。ボスは AI で 100% 近くにしておく
- 目安から外れた組には **直し方の例**が出る:`enemies.gustcrow の atk 14 → 11, mag 12 → 10(勝率 100%・2.4 ターン・受ける傷 38% になる見込み)`。その数字を `game-data.js` に書いて、もう一度回す
- 「数字 1 つでは直らない」と出たら、組の数・敵の技・その地点までの戦う回数(= レベル)を見直す
- **`route` の戦う回数で勝率は大きく動く**(同じ敵で、回数を減らしたら勝率 99% → 76% になった例がある)。回数の見積もり:敵の出るマスを歩く歩数 ÷(`min` + 1 ÷ `rate`)。見本の野原(`rate: 0.085, min: 5`)なら約 17 歩で 1 回。道(`safe`)の上は数えない。最後は実際に歩いて数える
- **ボスで負けたときの逃げ道を必ず残す。** 点検の AI はこまめに回復して装備も買うので、勝率 100% のボスでも、人に近い遊び方では何度か負けた例がある。`retry: true`(その場でやり直し)は、直前に泉か宿があり、道すじどおりのレベルで着くときだけ付ける。`noEscape` と一緒に付けると、低いレベルで着いた人が育てに戻れず、負け続けた例がある(そのときは `retry` を外し、町に戻す)
- **表の「平均レベル」は、その地点が終わったときの値。** ボスに着いたときのレベルではない。道(`safe`)だけを歩く人は、表より 2〜4 低いレベルで着くことがある
- **雑魚を強くするときは、同じ敵が序盤にも出ないかを見る。** 後の地点の「弱すぎる」に合わせて強くすると、序盤が「強すぎる」になって往復する。序盤用と後半用の組を分けるか、序盤の組に出る条件を付ける
- **点検の AI の遊び方**:店では先に装備を買い、残りで回復の道具を買う。戦闘の合間に回復の技と道具を使う。終盤は回復の道具がほぼ 0 になっていることが多い(下の表の「回復の道具」)。「たたかう」だけを押す人は、表が ok でも最初の戦闘で HP 36 → 9 まで減った例がある。はじめの 1〜2 戦は、表の受けた傷が 15% 以下になるようにしておく
- **目安を変える**(`data.balance`。書いた項目だけ変わり、ほかは既定のまま):`normal: { win 勝率の下限, turns [短すぎ, 長すぎ], hurt [少なすぎ, 多すぎ] }`、`boss: { win, turns [下限, 上限], hurt 下限 }`
  - やさしい:`{ normal: { win: 0.99, hurt: [0.02, 0.25] }, boss: { win: 0.97, turns: [5, 14], hurt: 0.5 } }`
  - ふつう(既定):`{ normal: { win: 0.97, turns: [1.6, 6], hurt: [0.04, 0.4] }, boss: { win: 0.9, turns: [6, 18], hurt: 0.8 } }`
  - むずかしい:`{ normal: { win: 0.93, hurt: [0.1, 0.55] }, boss: { win: 0.8, turns: [8, 22], hurt: 1.2 } }`
- 下の表(地点の終わりの平均レベル・所持金・回復の道具・残り MP・全滅した回)で、道具やお金が足りなくなる所を見る

**地図と旗の点検**は、はじまりの場面から実際に歩ける範囲を広げていき、さわれる物の命令を全部試す。見つけるもの:行けないマス(`map.unreachable`)、さわれない物(`obj.unreachable`)、立たない旗(`flag.neverSet`)、手に入らない物が要る扉(`item.unobtainable`)、出口のない部屋(`map.noExit`)、入れない地図(`map.unreached`)、おわりに着けない(`end.unreachable`)。

## 合格の条件 / Acceptance

1. `index.html` を開くと題名の画面が出て、「はじめから」を選んでから 30 秒以内に最初の戦闘が始まる。/ The title screen appears, and the first battle starts within 30 seconds of choosing New Game.
2. 最初から「おしまい」の画面まで、止まらずに遊べる。その間、ブラウザのコンソールに誤りが 1 つも出ない。/ The game can be played from the start to the "The End" screen with zero console errors.
3. `node check.js` の結果が「誤り 0 件」で、「おわりまで行ける」と出る。/ `node check.js` reports 0 errors and "ending reachable".
4. `node check.js` の強さの表で、判定の列がすべて ok(ふつうの敵は勝率 97% 以上、ボスは勝率 90% 以上で、受けた傷が一行の最大 HP の 80% 以上)。/ In the balance table every verdict is ok (normal fights win at 97%+; the boss at 90%+ while dealing damage worth 80%+ of the party's total max HP). やさしめを頼まれて `data.balance` を下げたときは、その目安で ok ならよい。
5. `node check.js --selftest` が、わざと壊した 13 通りを全部見つける(全行 PASS。壊す相手はデータの中から探すので、作り替えた物語でもそのまま回せる。カギの扉がないなど当てはまる所がない行は SKIP と出る)。/ `node check.js --selftest` prints PASS on every line (SKIP where your data has nothing to break).
6. 言葉を英語に切り替えると、題名・メニュー・会話・戦闘の文がすべて英語になり、日本語が残らない(逆も同じ)。/ After switching language, every title, menu, dialogue and battle message is in that language.
7. 幅 375px の縦画面で、画面の下に十字キーと A・B のボタンが出て、タッチだけで歩く・話す・戦うができる。文字が窓からはみ出さない。/ At 375px wide, the on-screen pad appears and the game is fully playable by touch, with no text overflowing its window.
8. 絵に使う色が `palette.colors` の色だけで、夜の場面では窓と火だけが明るく残る。/ All art uses only palette colours; at night only windows and flames stay bright.
9. セーブして閉じ、開き直して「つづきから」を選ぶと、同じ場所・同じ持ち物で再開する。/ After saving and reopening, Continue resumes at the same place with the same inventory.

## つまみ / Tuning knobs

- **始め方**:`JRPG.start(JRPG_DATA, { parent, lang: 'ja'|'en', sound: false, volume: 0.55, speed: 1, seed, noEncounters: true, touch: true|false })`
- **歩く速さ**:`jrpg-engine.js` の `p.prog += dt / 0.17`(1 マスにかかる秒)
- **敵の出やすさ**:地図の `encounters.rate` と `min`。道のタイルに `safe: true` を付けると、そこでは出ない
- **育つ速さ**:`rules.exp`(`base × レベル^pow` が次のレベルまで)
- **夜の色**:`palette.night`(r・g・b に掛ける数と足す数)と `palette.glow`(暗くしない色)
- **文字の送りの速さ**:`say` の中の `46`(1 秒に出る文字数)
- **戦闘の文の間**:`msg` の既定 `430` ms。決定キーで飛ばせる
- **外から動かす**(テスト用):戻り値の `game.debug()`(いまの状態)、`game.press('ok'|'cancel'|'up'…)`、`game.setSpeed(8)`、`game.passable(x, y)`、`game.objects()`

## よくある頼まれ方 / Common requests

- **敵を足す**:`enemyArt` に絵、`enemies` に数字、`groups` に組、地図の `encounters.groups` に `[組, 重み]` → `node check.js`
- **なかまを足す**:`chars` に色、`actors` に能力と技、どこかの `script` に `['join', id]`、`route` に `{ join: id }`。4 人まで(`rules.maxParty`)
- **町や洞くつを足す**:`maps` に足し、両方の地図に `warp` を置く(行きと帰り)。`route` に `{ map, battles, loot }` を足す
- **属性・状態を足す**:`elements` と `states` に書けば、技と敵から使える
- **言葉を足す**:`T()` を 3 か国語にし、エンジンの `setLang` の切り替え先を足す(見本は 2 か国語)
- **むずかしくする・やさしくする**:`data.balance` の目安を変えてから `check.js` の直し方に従う
- **絵を画像にしたい**:この部品はコードのドット絵だけで作ってある。画像に替えるなら `tileImg`・`charImg`・`enemyImg` の中身を差し替える

## 落とし穴(作ったときに実際に起きたこと)/ Pitfalls

1. **見本の最初の数字は、敵が弱すぎた。** 手で決めた数字で通しで遊ぶと、14 回の戦闘が合計 27 ターンで終わり、ボスも 4.8 ターンで落ちた。`check.js` の表に合わせて敵の HP を 1.3〜1.5 倍にし、ボスは HP 560 → 850 にして 10 ターンになった。**数字は頭で決めず、表を見て決める**
2. **ボスは少しの数字で勝率が大きく動く。** HP 1300・こうげき 40・まりょく 30 で勝率 18%、HP 1000・36・27 で 97%。直すときは 1 割ずつ動かして回す
3. **表の勝率 95% のボスに、実際の画面を操作する自動テストは 5 回のうち 2 回、初回で負けた。** 点検の AI は拾った武器をすぐ装備し、泉で全快してから挑む。自動テスト(と、たぶん多くの人)はそうしない。道すじの戦う回数も、洞くつ 7 回の見積もりに対して実測は 5 回だった。直し方:`route` の回数を実際に歩いて数えた数にし、ボスは「AI の勝率ほぼ 100%・受けた傷 80% 以上」に合わせる(見本は HP 850・こうげき 31・まりょく 24 で、受けた傷 110%)
4. **なかまが少ないうちに、強い組に当たって全滅した。** 表の勝率は 100% でも、町を出てすぐの Lv1 の 2 人が 2 体組に当たると負けることがある。敵の組に出る条件を付けた(`['f6', 2, 'party:ganji']` = 3 人目が入ってから出る)
5. **はじまりの場面にだけ出る人は、`script` を付けない。** 付けると「さわれない物」として誤りになる(その条件のあいだ、遊ぶ人は動けないため)
6. **短く押したキーが効かなかった。** 押している間だけ向きを見ると、1 フレームより短い押しで向きが変わらない。押した記録も見るようにした(エンジンに入っている)
7. **戦闘の画面の数字は、計算の結果をそのまま出すと先に減る。** 1 ターンぶんを先に計算するので、出来事を 1 つずつ見せながら画面用の HP を別に持つ
8. **敵の絵は 32 ドットのままだと小さい。** 形の座標に `scale: 1.5` を掛けて描き直す(拡大した絵を引き伸ばすと、ドットの大きさが窓の線とそろわない)
9. **曲の声部の長さが 1 音でも違うと、ループのたびにずれていく。** `check.js` の `music.length` で見つかる
10. **`file://` で開いたとき、セーブ(localStorage)が使えないブラウザがある。** そのときは「セーブできなかった」と出て、遊びは続けられる。配るときはサーバーに置く
11. **データを書き換えただけの版は、動くが平たい。** 海底の物語では、演出を足したあとでも、知らない AI の採点(10 点満点、人気作 = 7)で戦闘 6.0・地図 2.5〜4.5 だった。家を 1 枚の絵(80×64)に描いてタイルに切り、屋根の傾き・2 段の壁・落ち影を付けると、町は 4.3 → 4.5、潮が戻った町は 5.3 → 6.0 になった。戦闘の背景を `layers` に、地図に `ambience` と灯りを足すと、同じ絵のまま見え方が変わる
12. **「止まった世界」なのに草や水が動いていた。** タイルの `anim` は条件なしで動く。止めたい場面の `ambience` に `still: true` を書く
13. **なめらかな光とドット絵は、重ねすぎると別の素材に見える。** 光の筋(`rays`)は `alpha` 0.2 以下、泡は小さく。採点で 3 回とも「粒の大きさがそろっていない」と言われた
14. **HP が 3 桁になると、戦闘の窓の「HP」の字と数字が重なっていた。** 数字と棒を 3 ドット右へずらして直してある

## 確かめ方 / How to verify

1. `node check.js` → 「誤り 0 件」「おわりまで行ける」。`node check.js --selftest` → 全行 PASS
2. ブラウザで `index.html` を開き、開発者ツールのコンソールに誤りがないこと
3. 最初から最後まで遊ぶ。自動で確かめるなら、ページの中で `game.setSpeed(8)` にして `game.debug()` を見ながら `game.press()` かキーを送る(`debug().ui` に、いま出ている窓の種類・項目・カーソルの位置が入っている)
   - `ui.kind` は `'menu'`(`items` と `idx`。上下で動かす)・`'say'`・`'narrate'`・`'target'`(戦闘の相手えらび。`side: 'enemy'` は左右、`side: 'ally'` は上下で `idx` が変わる。`options` が選べる番号)・`'title'`・`'ending'`
   - 題名の画面を出さずに場面を作るなら `JRPG.start(data, { autostart: false })` で始めて `game.newGame(true)`(はじまりの場面を飛ばす)を呼ぶ。題名の窓が出たまま `newGame` を呼ぶと、あとのキーが題名の窓に届いて最初からやり直しになる
   - `game.runScript([...])` は、その命令が全部終わるまで終わらない約束(Promise)を返す。会話を出す命令を待つと、キーを送るまで止まる
4. `?lang=en` と `?lang=ja` の両方で開いて文を見る
5. 幅 375px・タッチで開き、十字キーとボタンで歩く・話す・戦う

## 決まり / Rules

- ブラウザだけで動く。外から何も読み込まない。フォントは端末にあるものを使う
- 既存の作品の名前・キャラ・曲・絵を真似しない。見本の物語・絵・旋律はこのスキルのために作ったもので、MIT で使える
- 数字(敵の強さ・値段)を変えたら、必ず `check.js` を回してから渡す
