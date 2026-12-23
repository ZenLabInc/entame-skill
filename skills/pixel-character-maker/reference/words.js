// pixel-character-maker / words.js — 言葉から部品を選ぶ(日本語と英語のキーワード)
// Pick parts from a phrase such as "麦わら帽子の釣り人" or "a fox-eared postman, not a shrine maiden".
// AI が spec を自分で書くほうが細かく合わせられる。これは最初の当たりを付ける道具。
(function (root) {
  'use strict';
  const PC = root.PixelChar;

  // k: 見つける言葉(小文字)/ set: spec に入れる値 / g: 同じ組は 1 つだけ(後に出たほうが勝つ)
  const DICT = [
    // 仕事・役 / jobs
    { g: 'job', k: ['釣り人', '釣り師', '漁師', 'つり人', 'fisher', 'angler', 'fisherman'], set: { outfit: 'fisher', weapon: 'rod', acc: ['basket'] } },
    { g: 'job', k: ['郵便屋', '郵便配達', '配達員', 'ゆうびん', 'postman', 'mail carrier', 'mailman', 'courier', 'postal'], set: { outfit: 'postman', hat: 'cap', weapon: 'letter', acc: ['bag'] } },
    { g: 'job', k: ['巫女', 'みこ', 'shrine maiden', 'miko'], set: { outfit: 'miko', weapon: 'gohei', hair: 'hime', hairColor: 'black' } },
    { g: 'job', k: ['侍', 'サムライ', '武士', '浪人', 'samurai', 'ronin'], set: { outfit: 'samurai', weapon: 'katana', hair: 'topknot' } },
    { g: 'job', k: ['忍者', 'くノ一', 'ninja', 'shinobi', 'kunoichi'], set: { outfit: 'ninja', weapon: 'dagger', acc: ['mask'], hair: 'ponytail' } },
    { g: 'job', k: ['騎士', 'ナイト', '戦士', 'knight', 'warrior', 'paladin'], set: { outfit: 'armor', weapon: 'sword' } },
    { g: 'job', k: ['勇者', '主人公', 'hero', 'heroine', 'adventurer', '冒険者'], set: { outfit: 'hero', weapon: 'sword', hair: 'spiky' } },
    { g: 'job', k: ['魔女', 'witch'], set: { outfit: 'mage', hat: 'witch', weapon: 'broom', hair: 'long' } },
    { g: 'job', k: ['魔法使い', '魔導士', '魔術師', 'wizard', 'mage', 'sorcerer'], set: { outfit: 'mage', hat: 'wizard', weapon: 'staff' } },
    { g: 'job', k: ['僧侶', 'お坊さん', '坊主', '和尚', 'monk', 'priest'], set: { outfit: 'monk', hair: 'bald', weapon: 'staff' } },
    { g: 'job', k: ['農家', '農夫', '百姓', 'farmer'], set: { outfit: 'farmer', hat: 'straw', weapon: 'pickaxe' } },
    { g: 'job', k: ['料理人', 'コック', 'シェフ', '板前', 'chef', 'cook'], set: { outfit: 'chef', hat: 'chef', weapon: 'pan' } },
    { g: 'job', k: ['メイド', 'maid'], set: { outfit: 'maid', hat: 'nurse', weapon: 'broom', hair: 'twintail' } },
    { g: 'job', k: ['学生', '生徒', '女子高生', 'セーラー服', 'student', 'schoolgirl'], set: { outfit: 'sailor', hair: 'bob' } },
    { g: 'job', k: ['学ラン', '男子高生', '番長', 'schoolboy'], set: { outfit: 'gakuran', hair: 'short' } },
    { g: 'job', k: ['商人', '行商', '店主', 'merchant', 'shopkeeper', 'trader'], set: { outfit: 'merchant', acc: ['backpack'], hat: 'beret' } },
    { g: 'job', k: ['会社員', 'サラリーマン', 'salaryman', 'office worker', 'businessman'], set: { outfit: 'suit', acc: ['glasses'], hair: 'slick' } },
    { g: 'job', k: ['探偵', 'detective'], set: { outfit: 'suit', hat: 'beret', acc: ['glasses'], colors: { c1: 'tan', hat: 'brown' } } },
    { g: 'job', k: ['王様', '王', '国王', 'king'], set: { outfit: 'robe', hat: 'crown', acc: ['cape'], beard: true, colors: { c1: 'crimson', c3: 'gold' } } },
    { g: 'job', k: ['姫', 'お姫様', '王女', 'princess', 'queen', '女王'], set: { outfit: 'dress', hat: 'crown', hair: 'long', colors: { c1: 'pink' } } },
    { g: 'job', k: ['狩人', '猟師', '弓使い', 'アーチャー', 'hunter', 'archer', 'ranger'], set: { outfit: 'tunic', weapon: 'bow', acc: ['quiver'], hat: 'hood' } },
    { g: 'job', k: ['盗賊', 'シーフ', '泥棒', 'thief', 'rogue', 'bandit'], set: { outfit: 'tunic', hat: 'bandana', weapon: 'dagger', acc: ['scarf'], colors: { c1: 'charcoal', c2: 'brown', hat: 'red' } } },
    { g: 'job', k: ['海賊', 'pirate'], set: { outfit: 'stripe', hat: 'bandana', weapon: 'sword', colors: { c1: 'red', hat: 'red' } } },
    { g: 'job', k: ['鍛冶屋', '鍛冶', 'blacksmith', 'smith'], set: { outfit: 'farmer', weapon: 'hammer', hat: 'bandana', beard: true, colors: { c1: 'tan', c2: 'brown', hat: 'white' } } },
    { g: 'job', k: ['整備士', 'メカニック', '技師', 'エンジニア', 'mechanic', 'engineer'], set: { outfit: 'farmer', weapon: 'wrench', hat: 'goggles', colors: { c1: 'white', c2: 'orange' } } },
    { g: 'job', k: ['鉱夫', '炭鉱', '採掘', 'miner'], set: { outfit: 'farmer', weapon: 'pickaxe', hat: 'helmet', colors: { c1: 'tan', c2: 'brown' } } },
    { g: 'job', k: ['祭り', '法被', 'はっぴ', 'お祭り', 'festival'], set: { outfit: 'happi', hat: 'hachimaki', weapon: 'fan' } },
    { g: 'job', k: ['浴衣', 'ゆかた', 'yukata'], set: { outfit: 'yukata', weapon: 'fan', hat: 'flower' } },
    { g: 'job', k: ['着物', 'きもの', '和服', '町娘', 'kimono'], set: { outfit: 'kimono', hat: 'kanzashi', hair: 'bun' } },
    { g: 'job', k: ['旅人', '旅の', 'traveler', 'traveller', 'wanderer'], set: { outfit: 'tunic', hat: 'kasa', acc: ['backpack', 'cape'], weapon: 'staff' } },
    { g: 'job', k: ['虫とり', '虫取り', '少年探検', 'bug catcher'], set: { outfit: 'tshirt', hat: 'straw', weapon: 'net', age: 'child' } },
    { g: 'job', k: ['アイドル', '歌手', 'idol', 'singer'], set: { outfit: 'dress', hat: 'ribbon', hair: 'twintail', colors: { c1: 'pink', c3: 'white' } } },
    { g: 'job', k: ['ゲーマー', '配信者', 'gamer', 'streamer'], set: { outfit: 'hoodie', hat: 'headphones' } },
    { g: 'job', k: ['看護', 'ナース', 'nurse'], set: { outfit: 'dress', hat: 'nurse', colors: { c1: 'white', c3: 'pink' } } },
    { g: 'job', k: ['三味線', '芸者', '芸人', 'musician', 'bard', '吟遊詩人'], set: { outfit: 'kimono', weapon: 'shamisen' } },
    { g: 'job', k: ['提灯', 'ちょうちん', '夜回り', 'lantern'], set: { weapon: 'lantern' } },
    // 種族 / species
    { g: 'species', k: ['狐', 'きつね', 'キツネ', 'fox'], set: { species: 'fox' }, hairHint: 'orange' },
    { g: 'species', k: ['猫', 'ねこ', 'ネコ', 'cat'], set: { species: 'cat' } },
    { g: 'species', k: ['兎', 'うさぎ', 'ウサギ', 'rabbit', 'bunny'], set: { species: 'rabbit' }, hairHint: 'white' },
    { g: 'species', k: ['犬', 'いぬ', 'イヌ', 'dog'], set: { species: 'dog' }, hairHint: 'chestnut' },
    { g: 'species', k: ['狼', 'オオカミ', 'おおかみ', 'wolf'], set: { species: 'wolf' }, hairHint: 'gray' },
    { g: 'species', k: ['熊', 'くま', 'クマ', 'bear'], set: { species: 'bear' }, hairHint: 'brown' },
    { g: 'species', k: ['狸', 'たぬき', 'タヌキ', 'tanuki', 'raccoon'], set: { species: 'tanuki' }, hairHint: 'chestnut' },
    { g: 'species', k: ['ねずみ', 'ネズミ', '鼠', 'mouse'], set: { species: 'mouse' }, hairHint: 'gray' },
    { g: 'species', k: ['ロボット', 'ロボ', 'アンドロイド', '機械', 'robot', 'android', 'mecha'], set: { species: 'robot' } },
    { g: 'species', k: ['河童', 'かっぱ', 'カッパ', 'kappa'], set: { species: 'kappa' } },
    { g: 'species', k: ['鬼', 'おに', 'オニ', 'oni', 'ogre'], set: { species: 'oni', hair: 'messy' } },
    { g: 'species', k: ['天狗', 'てんぐ', 'tengu'], set: { species: 'tengu', outfit: 'monk', weapon: 'fan' } },
    { g: 'species', k: ['幽霊', 'おばけ', 'お化け', 'ゆうれい', 'ghost', 'spirit'], set: { species: 'ghost', hair: 'long', hairColor: 'black' } },
    { g: 'species', k: ['骸骨', 'がいこつ', 'ガイコツ', 'スケルトン', 'skeleton'], set: { species: 'skeleton' } },
    { g: 'species', k: ['ゾンビ', 'zombie'], set: { species: 'zombie' } },
    { g: 'species', k: ['悪魔', 'デーモン', '小悪魔', 'demon', 'devil', 'imp'], set: { species: 'demon' } },
    { g: 'species', k: ['天使', 'angel'], set: { species: 'angel', outfit: 'dress', colors: { c1: 'white', c3: 'gold' } } },
    { g: 'species', k: ['竜人', 'ドラゴン', '竜', '龍', 'dragon'], set: { species: 'dragon' } },
    { g: 'species', k: ['エルフ', 'elf'], set: { species: 'elf', hair: 'long' }, hairHint: 'blonde' },
    { g: 'species', k: ['一つ目', 'ひとつめ', 'cyclops'], set: { species: 'cyclops' } },
    { g: 'species', k: ['宇宙人', 'エイリアン', 'alien'], set: { species: 'alien' } },
    { g: 'species', k: ['妖怪', 'ようかい', 'yokai'], set: { species: 'oni' } },
    { g: 'beast', k: ['動物の', 'けもの', '獣人', 'ケモノ', 'furry', 'beast', 'animal'], set: { beast: true } },
    // 年代 / age
    { g: 'age', k: ['子ども', '子供', 'こども', '少年', '少女', '男の子', '女の子', 'ちびっこ', 'child', 'kid', 'boy', 'girl', 'little'], set: { age: 'child' } },
    { g: 'age', k: ['老人', 'おじいさん', 'おばあさん', '爺', '婆', '長老', '年寄り', 'old ', 'elder', 'grandpa', 'grandma', 'ancient'], set: { age: 'elder' } },
    { g: 'gender', k: ['少女', '女の子', '女', '娘', 'おばあさん', '姉', 'girl', 'woman', 'female', 'lady'], set: { gender: 'f' } },
    { g: 'gender', k: ['少年', '男の子', '男', 'おじいさん', '兄', 'boy', 'man ', 'male'], set: { gender: 'm' } },
    // 帽子 / hats
    { g: 'hat', k: ['麦わら帽子', '麦わら', 'むぎわら', 'straw hat', 'straw'], set: { hat: 'straw' } },
    { g: 'hat', k: ['制帽', '駅員帽', 'peaked cap', 'kepi'], set: { hat: 'cap' } },
    { g: 'hat', k: ['野球帽', 'キャップ', 'baseball cap', ' cap'], set: { hat: 'ballcap' } },
    { g: 'hat', k: ['とんがり帽子', '魔女の帽子', '三角帽子', 'witch hat', 'pointy hat'], set: { hat: 'witch' } },
    { g: 'hat', k: ['兜', 'かぶと', 'kabuto'], set: { hat: 'kabuto' } },
    { g: 'hat', k: ['ヘルメット', 'helmet'], set: { hat: 'helmet' } },
    { g: 'hat', k: ['はちまき', '鉢巻', 'ハチマキ', 'headband'], set: { hat: 'hachimaki' } },
    { g: 'hat', k: ['フード', 'ずきん', '頭巾', 'hood'], set: { hat: 'hood' } },
    { g: 'hat', k: ['リボン', 'ribbon', 'bow tie'], set: { hat: 'ribbon' } },
    { g: 'hat', k: ['王冠', 'crown', 'tiara'], set: { hat: 'crown' } },
    { g: 'hat', k: ['編み笠', 'すげ笠', '菅笠', '笠', 'kasa', 'conical hat'], set: { hat: 'kasa' } },
    { g: 'hat', k: ['ベレー', 'beret'], set: { hat: 'beret' } },
    { g: 'hat', k: ['シルクハット', 'top hat', 'tophat'], set: { hat: 'tophat' } },
    { g: 'hat', k: ['コック帽', 'chef hat'], set: { hat: 'chef' } },
    { g: 'hat', k: ['バンダナ', 'bandana'], set: { hat: 'bandana' } },
    { g: 'hat', k: ['花かざり', '花飾り', '髪かざり', 'flower'], set: { hat: 'flower' } },
    { g: 'hat', k: ['ゴーグル', 'goggles'], set: { hat: 'goggles' } },
    { g: 'hat', k: ['狐の面', 'きつねの面', 'お面', 'fox mask'], set: { hat: 'foxmask' } },
    { g: 'hat', k: ['ヘッドホン', 'ヘッドフォン', 'headphones'], set: { hat: 'headphones' } },
    { g: 'hat', k: ['かんざし', '簪', 'hairpin'], set: { hat: 'kanzashi' } },
    // 髪型 / hair
    { g: 'hair', k: ['ポニーテール', 'ポニテ', 'ponytail'], set: { hair: 'ponytail' } },
    { g: 'hair', k: ['ツインテール', 'ツインテ', 'twintail', 'twin tail', 'pigtail'], set: { hair: 'twintail' } },
    { g: 'hair', k: ['三つ編み', 'みつあみ', 'おさげ', 'braid'], set: { hair: 'braid' } },
    { g: 'hair', k: ['お団子', 'おだんご', 'odango', 'buns'], set: { hair: 'odango' } },
    { g: 'hair', k: ['姫カット', 'ぱっつん', '姫', 'hime cut'], set: { hair: 'hime' } },
    { g: 'hair', k: ['ロング', '長い髪', '長髪', 'long hair'], set: { hair: 'long' } },
    { g: 'hair', k: ['ボブ', 'おかっぱ', 'bob'], set: { hair: 'bob' } },
    { g: 'hair', k: ['ショート', '短髪', '短い髪', 'short hair'], set: { hair: 'short' } },
    { g: 'hair', k: ['つんつん', 'ツンツン', 'とげとげ', 'spiky'], set: { hair: 'spiky' } },
    { g: 'hair', k: ['ちょんまげ', 'まげ', 'topknot'], set: { hair: 'topknot' } },
    { g: 'hair', k: ['モヒカン', 'mohawk'], set: { hair: 'mohawk' } },
    { g: 'hair', k: ['アフロ', 'afro'], set: { hair: 'afro' } },
    { g: 'hair', k: ['はげ', 'ハゲ', 'つるつる', '坊主頭', 'スキンヘッド', 'bald'], set: { hair: 'bald' } },
    { g: 'hair', k: ['目隠れ', 'メカクレ', '片目'], set: { hair: 'cover' } },
    { g: 'hair', k: ['くせ毛', 'ウェーブ', 'ふわふわ', 'wavy', 'curly'], set: { hair: 'wavy' } },
    { g: 'beard', k: ['ひげ', 'ヒゲ', '髭', 'beard', 'bearded'], set: { beard: true } },
    // 目 / eyes
    { g: 'eyes', k: ['つり目', 'ツリ目', '鋭い目', 'クール', 'sharp eyes', 'cool'], set: { eyes: 'sharp' } },
    { g: 'eyes', k: ['たれ目', 'タレ目', 'やさしい', '優しい', 'gentle', 'kind'], set: { eyes: 'gentle' } },
    { g: 'eyes', k: ['にこにこ', '笑顔', 'ニコニコ', 'smiling', 'cheerful', 'happy'], set: { eyes: 'happy' } },
    { g: 'eyes', k: ['眠そう', 'ねむそう', '眠たげ', 'sleepy'], set: { eyes: 'sleepy' } },
    { g: 'eyes', k: ['サングラス', 'sunglasses', 'shades'], set: { eyes: 'shades' } },
    { g: 'eyes', k: ['糸目', '細目', 'squint'], set: { eyes: 'line' } },
    // 持ち物 / items
    { g: 'weapon', k: ['刀', 'かたな', 'katana'], set: { weapon: 'katana' } },
    { g: 'weapon', k: ['剣', 'ソード', 'sword'], set: { weapon: 'sword' } },
    { g: 'weapon', k: ['短剣', 'ナイフ', '短刀', 'dagger', 'knife'], set: { weapon: 'dagger' } },
    { g: 'weapon', k: ['槍', 'やり', 'spear', 'lance'], set: { weapon: 'spear' } },
    { g: 'weapon', k: ['斧', 'おの', 'axe'], set: { weapon: 'axe' } },
    { g: 'weapon', k: ['ハンマー', '金づち', 'かなづち', 'hammer'], set: { weapon: 'hammer' } },
    { g: 'weapon', k: ['弓', 'ゆみ', ' bow'], set: { weapon: 'bow', acc: ['quiver'] } },
    { g: 'weapon', k: ['魔法の杖', 'ステッキ', 'wand'], set: { weapon: 'wand' } },
    { g: 'weapon', k: ['杖', 'つえ', 'staff', 'cane'], set: { weapon: 'staff' } },
    { g: 'weapon', k: ['釣り竿', '釣竿', 'つりざお', 'fishing rod'], set: { weapon: 'rod' } },
    { g: 'weapon', k: ['ほうき', '箒', 'broom'], set: { weapon: 'broom' } },
    { g: 'weapon', k: ['傘', 'かさ', '和傘', 'umbrella', 'parasol'], set: { weapon: 'umbrella' } },
    { g: 'weapon', k: ['スパナ', 'レンチ', 'wrench', 'spanner'], set: { weapon: 'wrench' } },
    { g: 'weapon', k: ['本', '魔導書', '書物', 'book', 'tome'], set: { weapon: 'book' } },
    { g: 'weapon', k: ['扇子', 'うちわ', '扇', 'folding fan'], set: { weapon: 'fan' } },
    { g: 'weapon', k: ['手紙', '封筒', 'letter', 'envelope'], set: { weapon: 'letter' } },
    { g: 'weapon', k: ['フライパン', 'frying pan'], set: { weapon: 'pan' } },
    { g: 'weapon', k: ['虫あみ', '虫網', '虫とり網', 'bug net'], set: { weapon: 'net' } },
    { g: 'weapon', k: ['旗', 'のぼり', 'flag', 'banner'], set: { weapon: 'flag' } },
    { g: 'weapon', k: ['つるはし', 'ツルハシ', 'pickaxe'], set: { weapon: 'pickaxe' } },
    { g: 'weapon', k: ['素手', '手ぶら', 'unarmed', 'bare hands', 'empty-handed'], set: { weapon: 'none' } },
    // 小物 / accessories
    { g: 'a1', k: ['マフラー', 'スカーフ', '襟巻', 'scarf'], set: { acc: ['scarf'] } },
    { g: 'a2', k: ['マント', '外套', 'cape', 'cloak'], set: { acc: ['cape'] } },
    { g: 'a3', k: ['眼鏡', 'めがね', 'メガネ', 'glasses'], set: { acc: ['glasses'] } },
    { g: 'a4', k: ['リュック', 'ランドセル', '背負い', 'backpack', 'rucksack'], set: { acc: ['backpack'] } },
    { g: 'a5', k: ['かばん', '鞄', 'カバン', 'ポーチ', 'satchel', 'bag'], set: { acc: ['bag'] } },
    { g: 'a6', k: ['びく', 'かご', '籠', 'basket'], set: { acc: ['basket'] } },
    { g: 'a7', k: ['矢筒', 'quiver'], set: { acc: ['quiver'] } },
    { g: 'a8', k: ['マスク', '口あて', '覆面', 'face mask'], set: { acc: ['mask'] } }
  ];
  // 色の言葉 / color words
  const COLOR_WORDS = [
    ['red', ['赤', '紅', 'あか', 'red', 'crimson', 'scarlet']], ['blue', ['青', 'あお', 'blue']], ['navy', ['紺', '藍', 'navy', 'indigo']], ['sky', ['水色', '空色', 'sky blue', 'cyan', 'light blue']],
    ['green', ['緑', 'みどり', 'green']], ['yellow', ['黄', 'きいろ', 'yellow']], ['orange', ['橙', 'オレンジ', 'だいだい', 'orange']], ['purple', ['紫', 'むらさき', 'purple', 'violet']],
    ['pink', ['桃色', 'ピンク', '桃', 'pink']], ['white', ['白', 'しろ', 'white']], ['black', ['黒', 'くろ', 'black']], ['brown', ['茶', 'brown']], ['gray', ['灰', 'グレー', 'gray', 'grey']],
    ['gold', ['金', 'gold', 'golden', 'blonde', 'blond']], ['silver', ['銀', 'silver']], ['teal', ['青緑', 'ターコイズ', 'teal', 'turquoise']]
  ];
  const TARGETS = [
    ['hair', ['髪', 'hair', 'haired', 'ヘア']], ['eye', ['目', '瞳', 'eyes', 'eyed', 'eye']], ['hat', ['帽子', '帽', '笠', 'リボン', 'はちまき', 'hat', 'cap', 'hood', 'ribbon']],
    ['skin', ['肌', 'skin', 'skinned']], ['fur', ['毛', '毛並み', 'fur', 'furred']], ['c3', ['帯', 'マフラー', 'マント', 'スカーフ', 'scarf', 'cape', 'belt', 'sash']],
    ['c2', ['ズボン', 'スカート', '袴', 'pants', 'skirt', 'trousers']], ['c1', ['服', '着物', '衣', 'ローブ', '鎧', '制服', 'ドレス', 'shirt', 'robe', 'dress', 'armor', 'clothes', 'outfit', 'kimono', 'coat', 'uniform']]
  ];
  const NEG_JA = ['ではなくて', 'ではなく', 'じゃなくて', 'じゃなく', 'でなく', 'ではない', 'じゃない', 'ではありません', '以外'];
  const NEG_EN = ['not an ', 'not a ', 'not the ', 'not ', 'instead of an ', 'instead of a ', 'instead of ', 'rather than an ', 'rather than a ', 'rather than ', 'without an ', 'without a ', 'without ', 'no '];

  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // 言葉 → {spec, matched, dropped, notes}
  function fromWords(text, base) {
    const src = String(text || ''), t = src.toLowerCase();
    // 1. 見つかった言葉を、場所つきで集める(長い言葉を先に取り、重なりはのぞく)
    const hits = [];
    DICT.forEach((e, ei) => e.k.forEach(k => { let from = 0; for (;;) { const i = t.indexOf(k, from); if (i < 0) break; hits.push({ e, k, i, j: i + k.length, ei }); from = i + 1; } }));
    hits.sort((a, b) => (b.k.length - a.k.length) || (a.i - b.i));
    const taken = [], kept = [];
    for (const h of hits) {
      // 同じ組の中で重なる短い言葉は捨てる(「麦わら帽子」の中の「帽子」など)。別の組は重なってよい(「少女」= 年代と性別)
      if (taken.some(q => q.e.g === h.e.g && h.i < q.j && h.j > q.i)) continue;
      if (taken.some(q => q.e.g !== h.e.g && h.i >= q.i && h.j <= q.j && q.k.length > h.k.length && q.e.g !== 'age' && h.e.g !== 'gender' && h.e.g !== 'age')) continue;
      taken.push(h); kept.push(h);
    }
    kept.sort((a, b) => a.i - b.i);
    // 2. 打ち消し:「A ではなく B」は、直前の A を捨てる。"not a A" は直後の A を捨てる
    const dropped = [];
    for (const neg of NEG_JA) { let from = 0; for (;;) { const i = t.indexOf(neg, from); if (i < 0) break; from = i + neg.length;
      let best = null; for (const h of kept) if (!h.drop && h.j <= i && i - h.j <= 2 && (!best || h.j > best.j || (h.j === best.j && h.k.length > best.k.length))) best = h;
      if (best) { for (const h of kept) if (h.j === best.j && h.i >= best.i) { h.drop = true; dropped.push(h.k); } } } }
    for (const neg of NEG_EN) { let from = 0; for (;;) { const i = t.indexOf(neg, from); if (i < 0) break; if (i > 0 && /[a-z]/.test(t[i - 1])) { from = i + 1; continue; } from = i + neg.length;
      const end = i + neg.length; let best = null; for (const h of kept) if (!h.drop && h.i >= end && h.i - end <= 14 && (!best || h.i < best.i)) best = h;
      if (best) { for (const h of kept) if (h.i === best.i || (h.i >= best.i && h.j <= best.j)) { if (!h.drop) { h.drop = true; dropped.push(h.k); } } } } }
    // 3. spec に入れる(仕事 → 種族 → そのほか、の順。細かい指定が後から上書きする)
    const spec = Object.assign({}, base || {}); spec.acc = (spec.acc || []).slice(); spec.colors = Object.assign({}, spec.colors || {});
    const matched = []; let hairHint = null, beast = false;
    const order = { job: 0, species: 1 };
    const live = kept.filter(h => !h.drop).sort((a, b) => ((order[a.e.g] === undefined ? 2 : order[a.e.g]) - (order[b.e.g] === undefined ? 2 : order[b.e.g])) || (a.i - b.i));
    for (const h of live) {
      matched.push(h.k);
      const s = h.e.set;
      for (const key of Object.keys(s)) {
        if (key === 'acc') { for (const a of s.acc) if (!spec.acc.includes(a)) spec.acc.push(a); }
        else if (key === 'colors') Object.assign(spec.colors, s.colors);
        else if (key === 'beast') beast = true;
        else spec[key] = s[key];
      }
      if (h.e.hairHint) hairHint = h.e.hairHint;
    }
    // 4. 色の言葉:すぐ後ろの言葉(髪・目・帽子・服…)に付ける。何もなければ服の主な色
    for (const [name, ws] of COLOR_WORDS) for (const w of ws) { let from = 0; for (;;) {
      const i = t.indexOf(w, from); if (i < 0) break; from = i + w.length;
      if (/[a-z]/.test(w) && ((i > 0 && /[a-z]/.test(t[i - 1])) || /[a-z]/.test(t[i + w.length] || ''))) continue;
      const after = t.slice(i + w.length, i + w.length + 8).replace(/^(い|色の|色|の|-| )+/, '');
      let target = null;
      for (const [tg, ks] of TARGETS) { if (ks.some(k => after.startsWith(k))) { target = tg; break; } }
      if (!target) target = 'c1';
      const isHair = target === 'hair' || target === 'fur';
      const val = isHair ? (PC.HAIRC[name === 'gold' ? 'blonde' : name] || PC.COLORS[name]) : PC.COLORS[name];
      if (target === 'hair') spec.hairColor = val; else if (target === 'eye') spec.eyeColor = val; else if (target === 'skin') spec.skin = PC.SKIN[name] || val; else if (target === 'fur') spec.fur = val; else spec.colors[target] = val;
    } }
    if (/金髪/.test(t)) spec.hairColor = PC.HAIRC.blonde; if (/銀髪/.test(t)) spec.hairColor = PC.HAIRC.silver; if (/黒髪/.test(t)) spec.hairColor = PC.HAIRC.black; if (/茶髪/.test(t)) spec.hairColor = PC.HAIRC.chestnut; if (/赤毛/.test(t)) spec.hairColor = PC.HAIRC.red; if (/白髪/.test(t)) spec.hairColor = PC.HAIRC.white;
    if (/褐色|日焼け|tanned|tan skin/.test(t)) spec.skin = 'tan'; if (/色白|pale skin/.test(t)) spec.skin = 'fair'; if (/dark skin|dark-skinned|黒い肌/.test(t)) spec.skin = 'brown';
    // 5. 言葉にない所は、文字列から決まる乱数で埋める(同じ言葉なら同じ見た目、違う言葉なら違う人)
    const r = PC.rng(hash(t) || 7);
    const pick = a => a[Math.floor(r() * a.length)];
    if (beast && !spec.fur) spec.fur = PC.HAIRC[hairHint || 'chestnut'];
    const spd = PC.SPECIES[spec.species] || {};
    if (spd.bald && !spec.hair) spec.hair = 'bald';
    if (spd.hair && !spec.hair) spec.hair = spd.hair;
    if ((spd.bald || spd.hairColor) && !spec.hairColor) hairHint = hairHint || 'skip';
    if (!spec.hair) spec.hair = spec.gender === 'f' ? pick(['bob', 'long', 'ponytail', 'medium', 'braid', 'wavy']) : (spec.gender === 'm' ? pick(['short', 'spiky', 'messy', 'slick']) : pick(['short', 'bob', 'messy', 'medium', 'ponytail', 'spiky']));
    if (!spec.hairColor && !spec.fur && hairHint !== 'skip') spec.hairColor = hairHint ? PC.HAIRC[hairHint] : PC.HAIRC[pick(['black', 'brown', 'chestnut', 'blonde', 'orange', 'navy', 'red', 'teal'])];
    if (!spec.eyes) spec.eyes = pick(['round', 'round', 'big', 'gentle', 'sharp', 'dot']);
    if (!spec.eyeColor) spec.eyeColor = PC.COLORS[pick(['blue', 'green', 'brown', 'purple', 'teal', 'crimson'])];
    if (!spec.skin && !spec.species) spec.skin = pick(['light', 'light', 'fair', 'tan', 'brown']);
    if (!spec.outfit && !(PC.SPECIES[spec.species] || {}).outfit && !spec.fur) spec.outfit = pick(['tunic', 'tshirt', 'hoodie']);
    if (spec.weapon === 'none') delete spec.weapon;
    if (!spec.acc.length) delete spec.acc;
    if (!Object.keys(spec.colors).length) delete spec.colors;
    spec.name = spec.name || src.trim().slice(0, 40);
    const notes = [];
    if (!matched.length) notes.push('知っている言葉が見つからなかった。parts の一覧から自分で spec を書く / no known keyword; write the spec by hand');
    return { spec, matched, dropped, notes };
  }
  Object.assign(PC, { fromWords, WORDS: DICT });
})(typeof globalThis !== 'undefined' ? globalThis : this);
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PixelChar;
