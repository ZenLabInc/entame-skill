// variety-telop: 型(スタイル)の一覧。ここに足せば新しい型になる / Style table. Add an entry to add a style.
// 単位 em = その字の大きさ / em = font size of the telop.
//   font   : 字体の役(下の FONT_ROLES) / font role
//   size   : 大きさの倍率(1 = 話しテロップの基準) / size multiplier
//   fill   : 塗り。上から下への色の並び。'#ffd000@.5' で位置も書ける / vertical gradient stops, optionally 'color@offset'
//   layers : 縁取りの重ね。内側から外側へ { r: 太さ(em), c: 色 } / outlines, inner to outer
//   shadow : { x, y, c } 一番外の縁をずらして敷く影(em) / offset copy of the outermost outline
//   glow   : { r, c } ぼかした光(em) / blurred glow
//   skew, rot : 全体の傾き(度) / whole-telop skew and rotation in degrees
//   jitter : 1 文字ごとの傾きのばらつき(度) / random per-character rotation
//   grow   : 文字がだんだん大きくなる倍率 / last character is this many times bigger
//   multi  : 1 文字ずつ塗りを替える色の組 / per-character fill colors
//   kana   : 漢字・カタカナが混ざる文で、ひらがなをこの倍率にする(番組の字の大小のめりはり) / hiragana scale in mixed text
//   depth  : { x, y, c } 一番外の縁をずらしながら重ねた厚み(em) / extruded thickness
//   plate  : 字の下に敷く帯('dark' 'light' 色)。台本の plate が優先 / plate behind the text
//   fx     : 山場の演出(zoom shake lines flash dark gloom rays kira)。台本の fx が優先 / effects for big moments
//   accent : *強調* で囲んだ語の塗りと倍率 / fill and scale for *emphasized* words
//   in, loop, out : 出方・出ている間・消え方(telop.js の ANIM) / entrance, hold loop, exit
//   deco   : 飾り(telop.js の DECO) / decoration
//   sfx    : 効果音の名前(scripts/lib/sfx.mjs)。null は無音 / synthesized sound effect name
//   pos    : 既定の場所 / default position
//   wrap   : 文字を包む記号 [前, 後] / brackets added around the text
(function (root) {
  const FONT_ROLES = {
    // 先頭から順に、入っている字体を使う。無料の字体(SIL OFL)を入れると見た目が上がる(SKILL.md の「字体」)
    // The first installed family wins. Installing the free OFL fonts listed in SKILL.md improves the look.
    gothic: { weight: 900, ja: ['Noto Sans JP', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'BIZ UDPGothic', 'Yu Gothic', 'Meiryo'], en: ['Anton', 'Impact', 'Arial Black'] },
    impact: { weight: 900, ja: ['Dela Gothic One', 'M PLUS 1p', 'Hiragino Sans', 'Noto Sans JP', 'Yu Gothic', 'Meiryo'], en: ['Bangers', 'Anton', 'Impact', 'Arial Black'] },
    maru: { weight: 800, ja: ['M PLUS Rounded 1c', 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', 'Yu Gothic', 'Meiryo'], en: ['Baloo 2', 'Arial Rounded MT Bold', 'Arial Black'] },
    pop: { weight: 800, ja: ['RocknRoll One', 'Mochiy Pop One', 'Potta One', 'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', 'Yu Gothic'], en: ['Bangers', 'Arial Rounded MT Bold', 'Arial Black'] },
    mincho: { weight: 800, ja: ['Shippori Mincho B1', 'Noto Serif JP', 'Hiragino Mincho ProN', 'Yu Mincho', 'serif'], en: ['Playfair Display', 'Georgia', 'Times New Roman'] },
    ui: { weight: 800, ja: ['Noto Sans JP', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', 'Meiryo'], en: ['Arial Black', 'Helvetica Neue', 'Arial'] }
  }

  const K = '#141414', W = '#ffffff'
  const GOLD = ['#fffdf0@0', '#ffee7a@.44', '#ffc21a@.5', '#ffe24a@1'] // 光沢の境目を付けた黄 / glossy yellow with a hard highlight edge
  const STYLES = {
    // ── 話しテロップ(気持ち別) / talk telops by emotion ──
    normal:    { ja: '通常', en: 'Plain', font: 'gothic', size: 1.04, kana: .88, fill: [W, W], layers: [{ r: .1, c: K }, { r: .135, c: W }, { r: .16, c: 'rgba(0,0,0,.8)' }], shadow: { x: .03, y: .06, c: 'rgba(0,0,0,.55)' }, accent: { fill: GOLD, s: 1.2 }, in: 'pop-s', out: 'cut', sfx: null },
    tsukkomi:  { ja: 'ツッコミ', en: 'Retort', font: 'impact', size: 1.24, kana: .9, fat: .012, fill: ['#ff5a3c@0', '#f0101c@.48', '#c4000f@.52', '#e0101c@1'], layers: [{ r: .095, c: W }, { r: .17, c: '#2a0006' }], depth: { x: .05, y: .09, c: '#6d0010' }, skew: -8, rot: -2, accent: { fill: ['#ffb300', '#ff7a00'], s: 1.2 }, in: 'ban', out: 'cut', sfx: 'pashi' },
    'tsukkomi-big': { ja: '大ツッコミ', en: 'Big retort', font: 'impact', size: 1.72, kana: .9, fat: .012, fill: [W, '#fff6b0'], layers: [{ r: .1, c: '#7a0010' }, { r: .13, c: K }], depth: { x: .04, y: .07, c: K }, skew: -7, rot: -3, accent: { fill: GOLD, s: 1.25 }, in: 'ban', loop: 'shake-decay', out: 'pop-out', deco: 'burst', sfx: 'don', fx: ['shake', 'lines'] },
    quick:     { ja: '速ツッコミ', en: 'Quick jab', font: 'gothic', size: 1.12, kana: .9, fill: [W, W], layers: [{ r: .1, c: '#e60012' }, { r: .135, c: W }, { r: .17, c: K }], skew: -12, accent: { fill: GOLD, s: 1.15 }, in: 'slide-r', out: 'cut', sfx: 'shu' },
    boke:      { ja: 'ボケ', en: 'Goofy', font: 'maru', size: 1.12, fat: .055, fill: ['#fffef0', '#ffe95a'], layers: [{ r: .145, c: '#0b7a3a' }, { r: .19, c: W }, { r: .215, c: '#063d1c' }], accent: { fill: ['#ffd21a', '#ff8a00'], s: 1.18 }, in: 'boyon', loop: 'sway', out: 'pop-out', sfx: 'boyon' },
    odoroki:   { ja: '驚き', en: 'Surprise', font: 'gothic', size: 1.5, kana: .92, fat: .012, fill: ['#fffce0@0', '#ffe92a@.47', '#ffc400@.53', '#ffdf1a@1'], layers: [{ r: .1, c: '#c20016' }, { r: .145, c: W }, { r: .19, c: K }], depth: { x: .04, y: .07, c: K }, accent: { fill: [W, '#ffd6d6'], s: 1.2 }, in: 'fly', loop: 'pulse', out: 'pop-out', deco: 'bikkuri', sfx: 'pon' },
    ikari:     { ja: '怒り', en: 'Anger', font: 'impact', size: 1.4, fat: .012, fill: ['#ff6a2a', '#d80000'], layers: [{ r: .06, c: '#fff0b8' }, { r: .17, c: '#240000' }], depth: { x: .04, y: .08, c: '#000' }, jitter: 5, accent: { fill: GOLD, s: 1.2 }, in: 'ban', loop: 'purupuru', out: 'cut', deco: 'anger', sfx: 'gogo' },
    yorokobi:  { ja: '喜び', en: 'Joy', font: 'pop', size: 1.24, fat: .055, fill: ['#fffde0', '#ffe020'], layers: [{ r: .145, c: '#f0206a' }, { r: .19, c: W }, { r: .215, c: '#8a0b3a' }], accent: { fill: [W, '#ffd9ea'], s: 1.18 }, in: 'hop', loop: 'wave', out: 'pop-out', deco: 'kira', sfx: 'kira' },
    kanashimi: { ja: '悲しみ', en: 'Sadness', font: 'mincho', size: 1.12, fat: .016, fill: [W, '#a9d0ff'], layers: [{ r: .11, c: '#14307c' }, { r: .16, c: '#050d28' }], accent: { fill: [W, '#d6e8ff'], s: 1.1 }, in: 'yukkuri-down', loop: 'droop', out: 'fade', deco: 'tatesen', sfx: 'shun' },
    kowai:     { ja: '怖い', en: 'Fear', font: 'mincho', size: 1.16, fat: .014, fill: ['#fbf7ff', '#d9cdf0'], layers: [{ r: .07, c: '#4a0012' }, { r: .13, c: '#12000a' }], glow: { r: .26, c: 'rgba(190,0,40,.95)' }, track: .08, accent: { fill: ['#ff6a6a', '#e00028'], s: 1.15 }, in: 'yukkuri', loop: 'tremble', out: 'fade', sfx: 'hyuu' },
    kaisetsu:  { ja: '解説', en: 'Explainer', font: 'ui', size: .74, fill: [W, W], layers: [], accent: { fill: ['#ffe600', '#ffe600'], s: 1.12 }, in: 'wipe', out: 'fade', deco: 'band', sfx: 'pi' },
    kokoro:    { ja: '心の声', en: 'Inner voice', font: 'mincho', size: .96, fat: .016, fill: [W, W], layers: [{ r: .11, c: '#123f9a' }, { r: .13, c: '#a9d2ff' }], glow: { r: .26, c: 'rgba(20,70,190,.95)' }, wrap: ['(', ')'], wrapEn: ['(', ')'], accent: { fill: ['#fff6a0', '#ffe04a'], s: 1.12 }, in: 'yukkuri', loop: 'float', out: 'fade', deco: 'awa', sfx: 'poron' },
    gimon:     { ja: '疑問', en: 'Question', font: 'maru', size: 1.16, fat: .055, fill: [W, W], layers: [{ r: .15, c: '#006a8a' }, { r: .19, c: W }, { r: .215, c: '#002f40' }], accent: { fill: ['#ffe600', '#ffae00'], s: 1.15 }, in: 'tilt', loop: 'wiggle', out: 'fade', deco: 'hatena', sfx: 'hate' },
    shout:     { ja: '絶叫', en: 'Scream', font: 'impact', size: 1.3, grow: 1.8, fat: .014, fill: ['#ffffff@0', '#ffffff@.55', '#ffd9f4@1'], layers: [{ r: .1, c: '#7a10d8' }, { r: .14, c: W }, { r: .19, c: '#1c0040' }], depth: { x: .04, y: .07, c: '#1c0040' }, in: 'stretch', loop: 'purupuru', out: 'cut', sfx: 'zuba', fx: ['shake', 'lines'] },
    hisohiso:  { ja: 'ひそひそ', en: 'Whisper', font: 'maru', size: .74, fat: .035, fill: ['#ffffff', '#eeeeee'], layers: [{ r: .13, c: '#2c2c3a' }], track: .06, in: 'type', out: 'fade', sfx: null },
    tere:      { ja: '照れ', en: 'Bashful', font: 'maru', size: 1.04, fat: .05, fill: [W, '#fff0f4'], layers: [{ r: .14, c: '#e0386c' }, { r: .185, c: W }, { r: .21, c: '#7a1236' }], accent: { fill: ['#fff3a0', '#ffe04a'], s: 1.12 }, in: 'pop', loop: 'wiggle', out: 'fade', deco: 'blush', sfx: 'poron' },
    doya:      { ja: 'ドヤ', en: 'Smug', font: 'mincho', size: 1.26, fat: .022, fill: ['#fffef0@0', '#ffe98a@.46', '#ffc83a@.52', '#fff3b0@1'], layers: [{ r: .11, c: '#3a1c00' }, { r: .14, c: '#ffd84a' }, { r: .18, c: K }], depth: { x: .03, y: .06, c: K }, skew: -5, accent: { fill: [W, '#ffe14a'], s: 1.18 }, in: 'slide-l', loop: 'shine', out: 'fade', sfx: 'shakin' },
    gaan:      { ja: 'ショック', en: 'Shock', font: 'gothic', size: 1.24, fill: [W, '#b9c4f6'], layers: [{ r: .11, c: '#1d2260' }, { r: .145, c: W }, { r: .18, c: '#0b0d2e' }], in: 'drop', out: 'fade', deco: 'tatesen', sfx: 'gaan' },
    narration: { ja: 'ナレーション', en: 'Narration', font: 'mincho', size: .8, fat: .01, fill: [W, W], layers: [{ r: .1, c: 'rgba(10,10,10,.95)' }], shadow: { x: 0, y: .05, c: 'rgba(0,0,0,.55)' }, track: .04, in: 'fade', out: 'fade', sfx: null },
    kandou:    { ja: '感動', en: 'Moved', font: 'mincho', size: 1.2, fat: .02, fill: [W, '#fff2c8'], layers: [{ r: .11, c: '#8a2f5a' }, { r: .135, c: '#ffd9ec' }], glow: { r: .28, c: 'rgba(120,20,80,.95)' }, track: .04, accent: { fill: GOLD, s: 1.15 }, in: 'zoom', loop: 'float', out: 'fade', deco: 'kira', sfx: 'poron' },
    wara:      { ja: '爆笑', en: 'Laughing', font: 'pop', size: 1.24, fat: .055, multi: ['#ff3b30', '#ff8a00', '#12a040', '#1a7cff', '#f0207a'], fill: [W, W], layers: [{ r: .14, c: W }, { r: .2, c: K }], jitter: 4, in: 'hop', loop: 'bounce', out: 'pop-out', sfx: 'pafu' },
    ketsuron:  { ja: '結論', en: 'Verdict', font: 'gothic', size: 1.04, kana: .9, fill: [W, W], layers: [{ r: .07, c: '#7a0010' }], accent: { fill: GOLD, s: 1.24 }, in: 'stamp', out: 'fade', deco: 'ribbon', sfx: 'dodon' },
    // ── 効果の文字(擬音) / effect words (onomatopoeia). 場所は at で決める ──
    'sfx-don':  { ja: '効果の文字(ドーン)', en: 'Effect word: impact', font: 'impact', size: 2.3, fat: .012, fill: ['#fffce0@0', '#ffe92a@.44', '#ff9a00@.52', '#ff5a00@1'], layers: [{ r: .075, c: '#8a0008' }, { r: .12, c: W }, { r: .155, c: K }], depth: { x: .05, y: .08, c: '#3a0008' }, rot: -7, jitter: 5, in: 'ban', loop: 'shake-decay', out: 'pop-out', pos: 'center', sfx: 'don', fx: ['shake'] },
    'sfx-puru': { ja: '効果の文字(ぷるぷる)', en: 'Effect word: wobble', font: 'pop', size: 1.15, fat: .055, fill: ['#fffef4', '#ffe9a0'], layers: [{ r: .14, c: '#d45a00' }, { r: .185, c: W }, { r: .21, c: '#6a2e00' }], rot: 6, jitter: 8, in: 'pop', loop: 'purupuru', out: 'fade', pos: 'center', sfx: 'puru' },
    'sfx-zun':  { ja: '効果の文字(ズーン)', en: 'Effect word: gloom', font: 'mincho', size: 1.6, fat: .02, fill: [W, '#a79cf0'], layers: [{ r: .1, c: '#17103c' }, { r: .125, c: '#d9d2ff' }, { r: .15, c: '#0a0620' }], rot: 4, jitter: 3, in: 'sink', loop: 'droop', out: 'fade', pos: 'center', sfx: 'gaan' },
    // ── 注釈 / small note ──
    caption:   { ja: '注釈', en: 'Note', font: 'ui', size: .38, fill: [W, W], layers: [{ r: .13, c: 'rgba(0,0,0,.95)' }], in: 'fade', out: 'fade', pos: 'note', sfx: null }
  }

  // 台本の emotion(気持ち)から型へ / emotion name → style
  const EMOTIONS = {
    驚き: 'odoroki', surprise: 'odoroki', 怒り: 'ikari', anger: 'ikari', 喜び: 'yorokobi', joy: 'yorokobi', 悲しみ: 'kanashimi', sad: 'kanashimi', sadness: 'kanashimi',
    怖い: 'kowai', fear: 'kowai', ツッコミ: 'tsukkomi', retort: 'tsukkomi', ボケ: 'boke', goofy: 'boke', 解説: 'kaisetsu', explain: 'kaisetsu', 心の声: 'kokoro', thought: 'kokoro',
    疑問: 'gimon', question: 'gimon', 絶叫: 'shout', scream: 'shout', ひそひそ: 'hisohiso', whisper: 'hisohiso', 照れ: 'tere', shy: 'tere', ドヤ: 'doya', smug: 'doya',
    ショック: 'gaan', shock: 'gaan', ナレーション: 'narration', 感動: 'kandou', moved: 'kandou', 爆笑: 'wara', laugh: 'wara', 結論: 'ketsuron', verdict: 'ketsuron', 通常: 'normal', plain: 'normal',
    効果: 'sfx-don', sfx: 'sfx-don', 注釈: 'caption', note: 'caption'
  }

  // 箱もの(HTML/CSS で描く) / box types drawn with HTML/CSS
  const BOX_TYPES = {
    title: { ja: '見出し', en: 'Corner title', in: 'slide-l', out: 'fade', sfx: 'shakin' },
    side:  { ja: 'サイドテロップ', en: 'Side telop (top right)', in: 'slide-r', out: 'fade', sfx: null },
    name:  { ja: '人物紹介', en: 'Name plate', in: 'wipe', out: 'fade', sfx: 'pi' },
    wipe:  { ja: 'ワイプの枠', en: 'Picture-in-picture frame', in: 'pop', out: 'pop-out', sfx: 'pon' }
  }

  const api = { FONT_ROLES, STYLES, EMOTIONS, BOX_TYPES }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.TELOP_DATA = api
})(typeof globalThis !== 'undefined' ? globalThis : this)
