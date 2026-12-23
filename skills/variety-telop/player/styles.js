// variety-telop: 型(スタイル)の一覧。ここに足せば新しい型になる / Style table. Add an entry to add a style.
// 単位 em = その字の大きさ / em = font size of the telop.
//   font   : 字体の役(下の FONT_ROLES) / font role
//   size   : 大きさの倍率(1 = 話しテロップの基準) / size multiplier
//   fill   : 塗り。上から下への色の並び / vertical gradient stops
//   layers : 縁取りの重ね。内側から外側へ { r: 太さ(em), c: 色 } / outlines, inner to outer
//   shadow : { x, y, c } 一番外の縁をずらして敷く影(em) / offset copy of the outermost outline
//   glow   : { r, c } ぼかした光(em) / blurred glow
//   skew, rot : 全体の傾き(度) / whole-telop skew and rotation in degrees
//   jitter : 1 文字ごとの傾きのばらつき(度) / random per-character rotation
//   grow   : 文字がだんだん大きくなる倍率 / last character is this many times bigger
//   multi  : 1 文字ずつ塗りを替える色の組 / per-character fill colors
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
  const STYLES = {
    // ── 話しテロップ(気持ち別) / talk telops by emotion ──
    normal:    { ja: '通常', en: 'Plain', font: 'gothic', fill: [W, W], layers: [{ r: .075, c: K }], shadow: { x: 0, y: .05, c: 'rgba(0,0,0,.45)' }, accent: { fill: ['#fff36b', '#ffc800'], s: 1.12 }, in: 'pop-s', out: 'cut', sfx: null },
    tsukkomi:  { ja: 'ツッコミ', en: 'Retort', font: 'impact', fill: ['#ff4a3a', '#c80018'], layers: [{ r: .07, c: W }, { r: .13, c: '#3a0008' }], shadow: { x: .04, y: .06, c: 'rgba(0,0,0,.5)' }, skew: -8, accent: { fill: ['#fff36b', '#ffc800'], s: 1.2 }, in: 'ban', out: 'cut', sfx: 'pashi' },
    'tsukkomi-big': { ja: '大ツッコミ', en: 'Big retort', font: 'impact', size: 1.38, fill: ['#fff66a', '#ffb300'], layers: [{ r: .06, c: '#e60012' }, { r: .12, c: W }, { r: .17, c: K }], shadow: { x: .05, y: .07, c: 'rgba(0,0,0,.5)' }, skew: -7, rot: -2, accent: { fill: [W, '#ffe1e1'], s: 1.15 }, in: 'ban', loop: 'shake-decay', out: 'pop-out', deco: 'burst', sfx: 'don' },
    quick:     { ja: '速ツッコミ', en: 'Quick jab', font: 'gothic', size: .92, fill: [W, W], layers: [{ r: .07, c: '#e60012' }, { r: .11, c: K }], skew: -12, accent: { fill: ['#fff36b', '#ffc800'], s: 1.15 }, in: 'slide-r', out: 'cut', sfx: 'shu' },
    boke:      { ja: 'ボケ', en: 'Goofy', font: 'maru', fat: .035, fill: [W, '#fff2a0'], layers: [{ r: .08, c: '#23a455' }, { r: .13, c: W }, { r: .16, c: '#0d5c2c' }], accent: { fill: ['#ffe600', '#ff9f1a'], s: 1.18 }, in: 'boyon', loop: 'sway', out: 'pop-out', sfx: 'boyon' },
    odoroki:   { ja: '驚き', en: 'Surprise', font: 'gothic', size: 1.12, fill: [W, '#ffe600'], layers: [{ r: .065, c: '#ff5a00' }, { r: .12, c: W }, { r: .165, c: K }], shadow: { x: .04, y: .06, c: 'rgba(0,0,0,.45)' }, accent: { fill: ['#ff5a4a', '#d8001a'], s: 1.2 }, in: 'fly', loop: 'pulse', out: 'pop-out', deco: 'bikkuri', sfx: 'pon' },
    ikari:     { ja: '怒り', en: 'Anger', font: 'impact', size: 1.1, fill: ['#ff5a2a', '#a80000'], layers: [{ r: .05, c: '#ffe9a8' }, { r: .13, c: '#2a0000' }], jitter: 5, accent: { fill: ['#fff36b', '#ffb300'], s: 1.2 }, in: 'ban', loop: 'purupuru', out: 'cut', deco: 'anger', sfx: 'gogo' },
    yorokobi:  { ja: '喜び', en: 'Joy', font: 'pop', fat: .035, fill: ['#fff680', '#ff9d1a'], layers: [{ r: .07, c: '#ff3d7f' }, { r: .125, c: W }, { r: .155, c: '#b0124d' }], accent: { fill: [W, '#ffd9ea'], s: 1.18 }, in: 'hop', loop: 'wave', out: 'pop-out', deco: 'kira', sfx: 'kira' },
    kanashimi: { ja: '悲しみ', en: 'Sadness', font: 'mincho', fill: ['#f2f8ff', '#8ec0ff'], layers: [{ r: .07, c: '#1d3f95' }, { r: .11, c: '#08173d' }], accent: { fill: [W, '#d6e8ff'], s: 1.1 }, in: 'yukkuri-down', loop: 'droop', out: 'fade', deco: 'tatesen', sfx: 'shun' },
    kowai:     { ja: '怖い', en: 'Fear', font: 'mincho', fill: ['#fbf7ff', '#cdbfe6'], layers: [{ r: .05, c: '#4a0012' }, { r: .09, c: '#12000a' }], glow: { r: .22, c: 'rgba(170,0,40,.9)' }, track: .08, accent: { fill: ['#ff6a6a', '#c00020'], s: 1.15 }, in: 'yukkuri', loop: 'tremble', out: 'fade', sfx: 'hyuu' },
    kaisetsu:  { ja: '解説', en: 'Explainer', font: 'ui', size: .68, fill: [W, W], layers: [], accent: { fill: ['#ffe600', '#ffe600'], s: 1 }, in: 'wipe', out: 'fade', deco: 'band', sfx: 'pi' },
    kokoro:    { ja: '心の声', en: 'Inner voice', font: 'mincho', size: .9, fill: [W, '#e3f1ff'], layers: [{ r: .06, c: '#2f6fd0' }], glow: { r: .16, c: 'rgba(60,140,255,.85)' }, wrap: ['(', ')'], wrapEn: ['(', ')'], accent: { fill: ['#fff6a0', '#ffe04a'], s: 1.1 }, in: 'yukkuri', loop: 'float', out: 'fade', deco: 'awa', sfx: 'poron' },
    gimon:     { ja: '疑問', en: 'Question', font: 'maru', fat: .035, fill: [W, '#c9f6ff'], layers: [{ r: .08, c: '#00897b' }, { r: .13, c: W }, { r: .16, c: '#00453e' }], accent: { fill: ['#ffe600', '#ffae00'], s: 1.15 }, in: 'tilt', loop: 'wiggle', out: 'fade', deco: 'hatena', sfx: 'hate' },
    shout:     { ja: '絶叫', en: 'Scream', font: 'impact', size: 1.05, grow: 1.7, fill: ['#ffffff', '#fff04a'], layers: [{ r: .07, c: '#e60012' }, { r: .13, c: K }], shadow: { x: .04, y: .06, c: 'rgba(0,0,0,.45)' }, in: 'stretch', loop: 'purupuru', out: 'cut', sfx: 'zuba' },
    hisohiso:  { ja: 'ひそひそ', en: 'Whisper', font: 'maru', size: .66, fat: .02, fill: ['#ffffff', '#e4e4e4'], layers: [{ r: .08, c: '#3a3a3a' }], track: .06, in: 'type', out: 'fade', sfx: null },
    tere:      { ja: '照れ', en: 'Bashful', font: 'maru', fat: .035, size: .92, fill: [W, '#ffd3de'], layers: [{ r: .075, c: '#ff5c8a' }, { r: .125, c: W }], accent: { fill: ['#ff7aa5', '#ff3d7f'], s: 1.12 }, in: 'pop', loop: 'wiggle', out: 'fade', deco: 'blush', sfx: 'poron' },
    doya:      { ja: 'ドヤ', en: 'Smug', font: 'mincho', size: 1.08, fill: ['#fffbd0', '#ffd84a', '#c98a12', '#ffe88a'], layers: [{ r: .05, c: '#4a2b00' }, { r: .1, c: W }, { r: .14, c: K }], shadow: { x: .03, y: .05, c: 'rgba(0,0,0,.5)' }, skew: -5, in: 'slide-l', loop: 'shine', out: 'fade', sfx: 'shakin' },
    gaan:      { ja: 'ショック', en: 'Shock', font: 'gothic', fill: ['#eef2ff', '#7f93dc'], layers: [{ r: .075, c: '#1d2260' }, { r: .12, c: W }, { r: .15, c: '#0b0d2e' }], in: 'drop', out: 'fade', deco: 'tatesen', sfx: 'gaan' },
    narration: { ja: 'ナレーション', en: 'Narration', font: 'mincho', size: .74, fill: [W, W], layers: [{ r: .05, c: 'rgba(10,10,10,.92)' }], shadow: { x: 0, y: .05, c: 'rgba(0,0,0,.55)' }, track: .04, in: 'fade', out: 'fade', sfx: null },
    kandou:    { ja: '感動', en: 'Moved', font: 'mincho', fill: [W, '#ffe7ad'], layers: [{ r: .06, c: '#a8540c' }, { r: .1, c: '#3d1a00' }], glow: { r: .2, c: 'rgba(255,190,80,.85)' }, track: .05, in: 'zoom', loop: 'float', out: 'fade', deco: 'kira', sfx: 'poron' },
    wara:      { ja: '爆笑', en: 'Laughing', font: 'pop', fat: .035, multi: ['#ff3b30', '#ff9500', '#1fb24a', '#1a8cff', '#ff2d87'], fill: [W, W], layers: [{ r: .075, c: W }, { r: .13, c: K }], jitter: 4, in: 'hop', loop: 'bounce', out: 'pop-out', sfx: 'pafu' },
    ketsuron:  { ja: '結論', en: 'Verdict', font: 'gothic', size: .9, fill: [W, W], layers: [{ r: .04, c: '#8a0010' }], accent: { fill: ['#fff36b', '#ffd000'], s: 1.18 }, in: 'stamp', out: 'fade', deco: 'ribbon', sfx: 'dodon' },
    // ── 効果の文字(擬音) / effect words (onomatopoeia). 場所は at で決める ──
    'sfx-don':  { ja: '効果の文字(ドーン)', en: 'Effect word: impact', font: 'impact', size: 1.7, fill: ['#fff04a', '#ff7a00'], layers: [{ r: .06, c: '#d80010' }, { r: .11, c: W }, { r: .15, c: K }], rot: -8, jitter: 6, in: 'ban', loop: 'shake-decay', out: 'pop-out', pos: 'center', sfx: 'don' },
    'sfx-puru': { ja: '効果の文字(ぷるぷる)', en: 'Effect word: wobble', font: 'pop', size: 1.05, fat: .04, fill: ['#fffbe8', '#ffd98a'], layers: [{ r: .085, c: '#e87400' }, { r: .135, c: W }, { r: .165, c: '#7a3a00' }], rot: 6, jitter: 8, in: 'pop', loop: 'purupuru', out: 'fade', pos: 'center', sfx: 'puru' },
    'sfx-zun':  { ja: '効果の文字(ズーン)', en: 'Effect word: gloom', font: 'mincho', size: 1.4, fill: ['#d9d2ff', '#5b4bb0'], layers: [{ r: .07, c: '#1a1040' }, { r: .1, c: 'rgba(255,255,255,.85)' }], rot: 4, jitter: 3, in: 'drop', loop: 'droop', out: 'fade', pos: 'center', sfx: 'gaan' },
    // ── 注釈 / small note ──
    caption:   { ja: '注釈', en: 'Note', font: 'ui', size: .36, fill: [W, W], layers: [{ r: .1, c: 'rgba(0,0,0,.9)' }], in: 'fade', out: 'fade', pos: 'note', sfx: null }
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
