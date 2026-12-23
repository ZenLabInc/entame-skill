---
name: jrpg-maker-kit
description: "JRPG Maker Kit: a classic Japanese RPG in the browser, re-themed by editing data only. A dependency-free JRPG kit: tile maps, command battles, party, gear, shops, events, saves, chiptune, JA/EN, touch. All content is one data file; a checker balances enemies by AI battles and finds broken maps and flags. Classic JRPG kit for one browser file: tile maps, command battles, party, shops, events, saves, chiptune, JA/EN, touch. All content is data; a Node checker balances it by AI-vs-AI battles. 日本の王道 RPG(マップ・コマンド戦闘・なかま・店・イベント・セーブ・曲)を依存なしで作る部品と、強さ・地図・旗の点検スクリプト。「RPG を作って」「海賊の話の RPG にして」「敵の強さを調整して」と頼まれたら使う。"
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

1. **題名と始まり**:`meta`(題名・副題・最初の地図と位置・最初のなかま・所持金・持ち物・`intro` = はじまりの場面・`home` = 全滅したとき戻る場所)
2. **色と絵**:`palette.colors`(20 色。文字 1 つが 1 色)。タイルは `A.〇〇` の 16 行×16 文字、人は `chars`(ひな形を色で塗り分ける。`long` で長い髪、`hat` で帽子)、敵は `enemyArt`(形を並べる。輪郭と陰影は自動)
3. **地図**:`maps`。`rows` に文字を並べ、文字とタイルの対応は `tiles`(`solid` 通れない・`safe` 敵が出ない・`counter` 机ごしに話せる)。物は `objects`
4. **人・敵・技・物**:`actors`・`enemies`・`groups`(敵の組)・`skills`・`items`・`shops`・`states`・`elements`
5. **会話と出来事**:各 `objects` の `script`、`intro`
6. **曲と音**:`music`・`sfx`(そのまま使ってもよい)
7. **点検の道すじ**:`route`(遊ぶ人が通る順。下の「点検」)→ `node check.js` で強さを合わせる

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

## 点検 / The checker

```sh
node check.js                 # 全部(誤りがあれば終了コード 1)/ everything; exit code 1 on errors
node check.js --lang en       # 英語で出す / English output
node check.js --runs 1000     # 回数を増やす(既定 300)/ more simulation runs
node check.js --json          # 機械で読む形 / machine-readable
node check.js --no-balance    # 参照・地図・旗だけ / skip the simulation
node check.js --selftest      # わざと壊した 13 通りを見つけられるか / proves the checker catches 13 broken variants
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
- 下の表(地点の終わりの平均レベル・所持金・回復の道具・残り MP・全滅した回)で、道具やお金が足りなくなる所を見る

**地図と旗の点検**は、はじまりの場面から実際に歩ける範囲を広げていき、さわれる物の命令を全部試す。見つけるもの:行けないマス(`map.unreachable`)、さわれない物(`obj.unreachable`)、立たない旗(`flag.neverSet`)、手に入らない物が要る扉(`item.unobtainable`)、出口のない部屋(`map.noExit`)、入れない地図(`map.unreached`)、おわりに着けない(`end.unreachable`)。

## 合格の条件 / Acceptance

1. `index.html` を開くと題名の画面が出て、「はじめから」を選んでから 30 秒以内に最初の戦闘が始まる。/ The title screen appears, and the first battle starts within 30 seconds of choosing New Game.
2. 最初から「おしまい」の画面まで、止まらずに遊べる。その間、ブラウザのコンソールに誤りが 1 つも出ない。/ The game can be played from the start to the "The End" screen with zero console errors.
3. `node check.js` の結果が「誤り 0 件」で、「おわりまで行ける」と出る。/ `node check.js` reports 0 errors and "ending reachable".
4. `node check.js` の強さの表で、判定の列がすべて ok(ふつうの敵は勝率 97% 以上、ボスは勝率 90% 以上で、受けた傷が一行の最大 HP の 80% 以上)。/ In the balance table every verdict is ok (normal fights win at 97%+; the boss at 90%+ while dealing damage worth 80%+ of the party's total max HP).
5. `node check.js --selftest` が、わざと壊した 13 通りを全部見つける(全行 PASS)。/ `node check.js --selftest` prints PASS on every line.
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

## 確かめ方 / How to verify

1. `node check.js` → 「誤り 0 件」「おわりまで行ける」。`node check.js --selftest` → 全行 PASS
2. ブラウザで `index.html` を開き、開発者ツールのコンソールに誤りがないこと
3. 最初から最後まで遊ぶ。自動で確かめるなら、ページの中で `game.setSpeed(8)` にして `game.debug()` を見ながら `game.press()` かキーを送る(`debug().ui` に、いま出ている窓の種類・項目・カーソルの位置が入っている)
4. `?lang=en` と `?lang=ja` の両方で開いて文を見る
5. 幅 375px・タッチで開き、十字キーとボタンで歩く・話す・戦う

## 決まり / Rules

- ブラウザだけで動く。外から何も読み込まない。フォントは端末にあるものを使う
- 既存の作品の名前・キャラ・曲・絵を真似しない。見本の物語・絵・旋律はこのスキルのために作ったもので、MIT で使える
- 数字(敵の強さ・値段)を変えたら、必ず `check.js` を回してから渡す
