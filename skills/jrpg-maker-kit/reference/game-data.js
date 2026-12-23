/* game-data.js — 見本「よあけのランタン / Lantern of Dawn」のデータ。
   物語を作り替えるときは、このファイルだけを直す(絵・地図・敵・技・道具・会話・曲がすべてここにある)。
   To make a different game, edit only this file: art, maps, enemies, skills, items, dialogue and music are all here. MIT */
(function (root) {
  'use strict';
  const T = (ja, en) => ({ ja, en });                       // 2 か国語の文 / bilingual text
  const mirror = rows => rows.map(r => r.split('').reverse().join(''));   // 左右を反転 / flip horizontally
  const shift = (rows, n) => rows.map(r => r.slice(n) + r.slice(0, n));   // 横にずらす(水の 2 コマ目)/ scroll sideways
  const flipV = rows => rows.slice().reverse();

  /* ===== 色 / palette(20 色。絵の文字 1 つ = 1 色。'.' は透明)===== */
  const palette = {
    colors: {
      '0': '#161a2b', '1': '#3a2b3b', '2': '#74483a', '3': '#b9713c', '4': '#e2b072', '5': '#f7edd1',
      '6': '#1d4a3f', '7': '#34803f', '8': '#79bf4a', '9': '#c9e06c', 'a': '#23366b', 'b': '#3b6fc7',
      'c': '#73c3e8', 'd': '#b93a3f', 'e': '#f0a987', 'f': '#7f869c', 'g': '#c6cedb', 'h': '#f2c544',
      'i': '#5b4590', 'j': '#ee7b3c'
    },
    glow: 'hj5c',          // 夜でも暗くしない色(灯り)/ colours that stay bright at night
    night: [0.42, 0.50, 0.74, 14, 20, 46],   // 夜の色:r,g,b に掛ける数と足す数 / night tint: multiply r,g,b then add
    // 敵の絵の陰影:[暗い色, 明るい色] / shading ramp for enemy art: [darker, lighter]
    ramp: { '0': '01', '1': '02', '2': '13', '3': '24', '4': '35', '5': '45', '6': '07', '7': '68', '8': '79', '9': '85', 'a': '0b', 'b': 'ac', 'c': 'b5', 'd': '1j', 'e': '35', 'f': '1g', 'g': 'f5', 'h': '35', 'i': '1f', 'j': 'dh' }
  };

  /* ===== タイルの絵(16×16)/ tile art ===== */
  const A = {};
  A.grass = ['7777777777777777', '7778777777777777', '7787777777767777', '7777777777677777', '7777777777777777', '7777777877777777', '7777778777777777', '7767777777777877', '7677777777778777', '7777777777777777', '7777877777777777', '7778777777677777', '7777777776777777', '7777777777777787', '7787777777777877', '7777777777777777'];
  A.flower = ['7777777777777777', '7778777775777777', '778777775h577777', '7777777775777777', '7777777777777777', '7757777877777777', '75h5778777777777', '7757777777777877', '7677777777778777', '7777777777d77777', '777787777d5d7777', '7778777777d77777', '7777777776777777', '7777777777777787', '7787777777777877', '7777777777777777'];
  A.tall = ['7777777777777777', '7877787778777877', '7887788778877887', '7687768776877687', '7667766776677667', '7777777777777777', '7777777777777777', '8777877787778777', '8877887788778877', '6877687768776877', '6677667766776677', '7777777777777777', '7777777777777777', '7877787778777877', '7887788778877887', '7667766776677667'];
  A.path = ['4444444444444444', '4444434444444444', '4444444444454444', '4454444444444444', '4444444434444444', '4444444444444444', '4444444444444344', '4344444444444444', '4444445444444444', '4444444444444444', '4444444444344444', '4444344444444444', '4444444444444454', '4444444454444444', '4434444444444444', '4444444444444444'];
  A.water = ['bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbccbbbbbbbbbbbb', 'bcbbccbbbbbbccbb', 'bbbbbbbbbbbcbbcc', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbccbbbbbbbb', 'bbbbbcbbccbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'ccbbbbbbbbbbccbb', 'bbccbbbbbbbcbbcc', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb'];
  A.tree = ['.....666666.....', '...6688888866...', '..688889988866..', '.68888998888866.', '.68889888888866.', '6888888888888866', '6888888888878866', '6888888888788866', '6688888887888666', '.66888887888666.', '..666888888666..', '....66622666....', '......2222......', '......2222......', '...6662222666...', '.....666666.....'];
  A.wall = ['1111111111111111', '4444444224444444', '5555555225555555', '5555555225555555', '5555555225555555', '5555555225555555', '5555555225555555', '5555555225555555', '5555555225555555', '5555555225555555', '5555555225555555', '5555555225555555', '5555555225555555', '4444444224444444', '2222222222222222', '1111111111111111'];
  A.window = ['1111111111111111', '4444444444444444', '5555555555555555', '5552222222222555', '5552hh2hh2hh2555', '5552hh2hh2hh2555', '5552222222222555', '5552hh2hh2hh2555', '5552hh2hh2hh2555', '5552222222222555', '5553333333333555', '5555555555555555', '5555555555555555', '4444444444444444', '2222222222222222', '1111111111111111'];
  A.roof = ['ddd1ddddddd1dddd', 'ddd1ddddddd1dddd', 'ddd1ddddddd1dddd', '1111111111111111', 'ddddddd1ddddddd1', 'ddddddd1ddddddd1', 'ddddddd1ddddddd1', '1111111111111111', 'ddd1ddddddd1dddd', 'ddd1ddddddd1dddd', 'ddd1ddddddd1dddd', '1111111111111111', 'ddddddd1ddddddd1', 'ddddddd1ddddddd1', 'ddddddd1ddddddd1', '1111111111111111'];
  A.door = ['1111111111111111', '4444422222244444', '5555222222225555', '5552233223322555', '5552233223322555', '5552233223322555', '5552233223322555', '5552222222222555', '5552233223322555', '5552233223h22555', '5552233223322555', '5552233223322555', '5552233223322555', '5552222222222555', '2221111111111222', '1111111111111111'];
  A.cliff = ['ggggfgggggggfggg', 'gfffffgggfffffgg', 'ffff1fffffff1fff', 'fff11ffgfff11fff', 'ff1fffggff1fffgf', 'ffffffgfffffffff', '1fffffffff1fffff', '11ffgffff11ffgff', 'fffggfff1ffffggf', 'ffffffffffffffgf', 'ff1ffffffff1ffff', 'f11fffgfff11ffff', 'ffffffggffffffgf', 'fffff1ffffffffff', '1fff11fffgff1fff', '1111111111111111'];
  A.cavein = ['ggggfgggggggfggg', 'gfffffgggfffffgg', 'ffff11111111ffff', 'fff1000000001fff', 'ff100000000001ff', 'ff100000000001gf', 'f10000000000001f', 'f10000000000001f', 'f10000000000001f', 'f10000000000001f', 'f10000000000001f', 'f10000000000001f', 'f10000000000001f', 'f10000000000001f', 'f10000000000001f', 'f10000000000001f'];
  A.bridge = ['2333333333333332', '2222222222222222', '2344444444444432', '2344444444444432', '2333333333333332', '2222222222222222', '2344444444444432', '2344444444444432', '2333333333333332', '2222222222222222', '2344444444444432', '2344444444444432', '2333333333333332', '2222222222222222', '2344444444444432', '2344444444444432'];
  // 灯台(左半分。右半分は mirror で作る)/ lighthouse, left half (the right half is mirrored)
  A.lhTop = ['................', '................', '..............dd', '...........ddddd', '.........ddddddd', '.......ddddddddd', '......1111111111', '.......0gggggggg', '.......0gccccccc', '.......0gccccccc', '.......0gccccccc', '.......0gccccccc', '.......0gccccccc', '......00gggggggg', '.....0gggggggggg', '.....01111111111'];
  A.lhMid = ['......0ggggg5555', '......0ggggg5555', '......0ggggg5555', '......0ddddddddd', '......0ddddddddd', '......0ddddddddd', '......0ddddddddd', '......0ggggg5555', '......0ggggg5555', '......0ggggg5555', '.....0gggggg5555', '.....0gggggg5555', '.....0dddddddddd', '.....0dddddddddd', '.....0dddddddddd', '.....0dddddddddd'];
  A.lhBase = ['.....0ggggg55555', '.....0ggggg55555', '.....0ggggg55555', '.....0ggggg55555', '.....0ggggg55555', '.....0ggggg51111', '.....0ggggg12222', '.....0ggggg12332', '.....0ggggg12332', '.....0ggggg12332', '.....0ggggg1233h', '.....0ggggg12332', '....0fgggggf2332', '....0fffffff2222', '...0ffffffffffff', '...0000000000000'];
  A.floor = ['3333333233333332', '3333333233333332', '3333333233333332', '2222222222222222', '3332333333323333', '3332333333323333', '3332333333323333', '2222222222222222', '3333333233333332', '3333333233333332', '3333333233333332', '2222222222222222', '3332333333323333', '3332333333323333', '3332333333323333', '2222222222222222'];
  A.inwall = ['1111111111111111', '4444444444444444', '4444444444444444', '4444444444444444', '4444444444444444', '4444444444444444', '4444444444444444', '4444444444444444', '4444444444444444', '3333333333333333', '2222222222222222', '2322232223222322', '2222222222222222', '2322232223222322', '2222222222222222', '1111111111111111'];
  A.counter = ['4444444444444444', '5555555555555555', '4444444444444444', '3333333333333333', '2222222222222222', '2332233223322332', '2332233223322332', '2332233223322332', '2332233223322332', '2332233223322332', '2332233223322332', '2332233223322332', '2332233223322332', '2222222222222222', '1111111111111111', '1111111111111111'];
  A.bed = ['................', '.22222222222222.', '.25555555555552.', '.25555555555552.', '.25gggggggggg52.', '.2dddddddddddd2.', '.2dddddddddddd2.', '.2djddddddddjd2.', '.2dddddddddddd2.', '.2dddddddddddd2.', '.2djddddddddjd2.', '.2dddddddddddd2.', '.2dddddddddddd2.', '.21111111111112.', '.22222222222222.', '................'];
  A.shelf = ['1111111111111111', '2222222222222222', '2111111111111112', '21dd1cc11hh17712', '21dd1cc11hh17712', '2222222222222222', '2111111111111112', '217711dd11cc1h12', '217711dd11cc1h12', '2222222222222222', '2111111111111112', '21hh1771dd11cc12', '21hh1771dd11cc12', '2222222222222222', '2222222222222222', '1111111111111111'];
  A.table = ['................', '................', '..333333333333..', '.34444444444443.', '.34444444444443.', '.34445544444443.', '.34444444444443.', '.33333333333333.', '.22222222222222.', '..22........22..', '..22........22..', '..22........22..', '..22........22..', '..11........11..', '................', '................'];
  A.mat = ['................', '................', '................', '................', '................', '................', '................', '................', 'dddddddddddddddd', 'dhdhdhdhdhdhdhdh', 'dddddddddddddddd', 'd55dd55dd55dd55d', 'dddddddddddddddd', 'dhdhdhdhdhdhdhdh', 'dddddddddddddddd', '1111111111111111'];
  A.void = Array(16).fill('0000000000000000');
  A.cavefloor = ['1111111111111111', '1111211111111111', '1111111111112111', '1211111111111111', '1111111f11111111', '1111111111111111', '1111111111111211', '1111121111111111', '1111111111111111', '1f11111111211111', '1111111111111111', '1111111211111111', '1111111111111f11', '1121111111111111', '1111111111211111', '1111111111111111'];
  A.cavewall = ['00aaaaa000aaaa00', '0afffaaa0affaaa0', '0afaaaaa0afaaaa0', '0aaaaaa00aaaaaa0', '00aaaa0000aaaa00', '0000000aa0000000', '0aaa00afaa00aaa0', 'afaaa0afaaa0afaa', 'aaaaa0aaaaa0aaaa', '0aaa000aaa000aa0', '00000aa00000a000', '00aaafaaa0aafaa0', '0aafaaaaa0afaaa0', '0aaaaaaa00aaaaa0', '00aaaaa0000aaa00', '0000000000000000'];
  A.stairs = ['1111111111111111', '1gggggggggggggg1', '1ffffffffffffff1', '1ffffffffffffff1', '1111111111111111', '1ffffffffffffff1', '1222222222222221', '1222222222222221', '1111111111111111', '1222222222222221', '1111111111111111', '1111111111111111', '1000000000000001', '1000000000000001', '1000000000000001', '1111111111111111'];
  A.crystal = ['................', '.......5c.......', '......5ccb......', '......5ccb......', '.....5cccbb.....', '.....5cccbb.....', '..5c.5cccbb.....', '.5ccb5cccbb.bc..', '.5ccb5cccbbbccb.', '.5ccbb5ccbbbccb.', '.5ccbbbcbbbbccb.', '..5cbbbbbbabcba.', '..abbbbbbaaabba.', '...aaabbaaaaaa..', '....11111111....', '................'];
  // 物の絵 / object art
  A.chest = ['................', '................', '..111111111111..', '.12333333333321.', '.13344444444331.', '.13333333333331.', '.11111111111111.', '.133331hh133331.', '.133331hh133331.', '.13333311333331.', '.13333333333331.', '.12222222222221.', '.11111111111111.', '................', '................', '................'];
  A.chestOpen = ['................', '..111111111111..', '.12222222222221.', '.12000000000021.', '.12000000000021.', '.12000000000021.', '.11111111111111.', '.13333311333331.', '.13333311333331.', '.13333333333331.', '.13333333333331.', '.12222222222221.', '.11111111111111.', '................', '................', '................'];
  A.sign = ['................', '................', '..222222222222..', '.23444444444432.', '.23411141114432.', '.23444444444432.', '.23411411144432.', '.23444444444432.', '..222222222222..', '.......22.......', '.......22.......', '.......22.......', '.......22.......', '......1221......', '................', '................'];
  A.gate = ['1111111111111111', '1ffffffffffffff1', '1f0f0f0ff0f0f0f1', '1f0f0f0ff0f0f0f1', '1f0f0f0ff0f0f0f1', '1f0f0f0ff0f0f0f1', '1ffffffffffffff1', '1f0f0fhhhhf0f0f1', '1f0f0fh00hf0f0f1', '1f0f0fhhhhf0f0f1', '1ffffffffffffff1', '1f0f0f0ff0f0f0f1', '1f0f0f0ff0f0f0f1', '1f0f0f0ff0f0f0f1', '1ffffffffffffff1', '1111111111111111'];
  A.flame = ['................', '.......j........', '......jj........', '......jhj.......', '.....jjhj.......', '.....jhhjj......', '....jjh5hj......', '....jhh5hjj.....', '....jh555hj.....', '....jh555hj.....', '....jjh5hjj.....', '.....jjhjj......', '......jjj.......', '................', '................', '................'];
  A.soot = ['................', '................', '....0.....0.....', '...010...010....', '...01100011000..', '..011111111110..', '.01111111111110.', '.011hh1111hh110.', '.011h01111h0110.', '.01111111111110.', '.0111jjjjjj1110.', '..011111111110..', '...0011111100...', '.....000000.....', '................', '................'];
  A.sparkle = ['................', '.......5........', '.......5........', '......5c5.......', '...5..5c5.......', '....5.c5c.5.....', '.....ccccc......', '.555c5c5c5c555..', '.....ccccc......', '....5.c5c.5.....', '...5..5c5.......', '......5c5.......', '.......5........', '.......5........', '................', '................'];

  /* ===== 地図の文字 → タイル / map legend ===== 
     art: 絵 / base: 下に敷く絵 / solid: 通れない / safe: 敵が出ない / counter: 机ごしに話せる / anim: 2 コマ目 */
  const tiles = {
    '.': { art: 'grass' }, ',': { art: 'flower' }, ';': { art: 'tall' }, '=': { art: 'path', safe: true },
    '~': { art: 'water', anim: shift(A.water, 5), solid: true }, 'T': { art: 'tree', base: 'grass', solid: true },
    '^': { art: 'cliff', solid: true }, 'O': { art: 'cavein', safe: true }, 'B': { art: 'bridge', safe: true },
    'H': { art: 'wall', solid: true }, 'W': { art: 'window', solid: true }, 'R': { art: 'roof', solid: true }, 'D': { art: 'door', safe: true },
    '[': { art: 'lhTop', base: 'water', solid: true }, ']': { art: mirror(A.lhTop), base: 'water', solid: true },
    '{': { art: 'lhMid', base: 'grass', solid: true }, '}': { art: mirror(A.lhMid), base: 'grass', solid: true },
    '(': { art: 'lhBase', base: 'grass', solid: true }, ')': { art: mirror(A.lhBase), base: 'grass', solid: true },
    '_': { art: 'floor' }, '#': { art: 'inwall', solid: true }, 'C': { art: 'counter', solid: true, counter: true },
    'b': { art: 'bed', base: 'floor', solid: true }, 'S': { art: 'shelf', solid: true }, 't': { art: 'table', base: 'floor', solid: true }, 'M': { art: 'mat', base: 'floor' },
    ' ': { art: 'void', solid: true }, ':': { art: 'cavefloor' }, 'X': { art: 'cavewall', solid: true },
    'v': { art: 'stairs', safe: true }, 'u': { art: flipV(A.stairs), safe: true },
    's': { art: 'water', anim: shift(A.water, 5), solid: true }, '*': { art: 'crystal', base: 'cavefloor', solid: true }
  };

  /* ===== 歩く人の絵 / walking characters =====
     ひな形 1 つ(下・上・横 × 2 コマ)を色で塗り分ける。h 髪 / s 肌 / c 服 / C 服の影 / p ズボン / b くつ / w 帽子 / o 輪郭 / e 目
     One template (down, up, side × 2 frames) recoloured per character. */
  const charTemplate = {
    down: [
      ['................', '.....oooooo.....', '....ohhhhhho....', '...ohhhhhhhho...', '...ohhhhhhhho...', '...ohhsssshho...', '...ohsessesho...', '....osssssso....', '.....osssso.....', '....occcccco....', '...osccccccso...', '...osccCCccso...', '....occCCcco....', '....oppooppo....', '....obboobbo....', '................'],
      ['................', '.....oooooo.....', '....ohhhhhho....', '...ohhhhhhhho...', '...ohhhhhhhho...', '...ohhsssshho...', '...ohsessesho...', '....osssssso....', '.....osssso.....', '....occcccco....', '...osccccccso...', '...osccCCccso...', '....occCCcco....', '....oppoobbo....', '....obbo........', '................']],
    up: [
      ['................', '.....oooooo.....', '....ohhhhhho....', '...ohhhhhhhho...', '...ohhhhhhhho...', '...ohhhhhhhho...', '...ohhhhhhhho...', '....ohhhhhho....', '.....osssso.....', '....occcccco....', '...osccccccso...', '...osccccccso...', '....occcccco....', '....oppooppo....', '....obboobbo....', '................'],
      ['................', '.....oooooo.....', '....ohhhhhho....', '...ohhhhhhhho...', '...ohhhhhhhho...', '...ohhhhhhhho...', '...ohhhhhhhho...', '....ohhhhhho....', '.....osssso.....', '....occcccco....', '...osccccccso...', '...osccccccso...', '....occcccco....', '....obbooppo....', '........obbo....', '................']],
    side: [   // 左向き。右向きは反転 / facing left; right is mirrored
      ['................', '.....oooooo.....', '....ohhhhhho....', '...ohhhhhhhho...', '...ohhhhhhhho...', '...ossshhhhho...', '...oesshhhhho...', '....osssshho....', '.....ossso......', '.....occcco.....', '....occsccco....', '....occsccco....', '.....occcco.....', '.....oppppo.....', '.....obbbbo.....', '................'],
      ['................', '.....oooooo.....', '....ohhhhhho....', '...ohhhhhhhho...', '...ohhhhhhhho...', '...ossshhhhho...', '...oesshhhhho...', '....osssshho....', '.....ossso......', '.....occcco.....', '....osccccco....', '....occcccso....', '.....occcco.....', '....oppooppo....', '...obbo..obbo...', '................']],
    long: {   // long: true のとき差し替える行 / rows replaced when long: true
      down: { 7: '...ohssssssho...', 8: '...ohossssoho...', 9: '...ohccccccho...' },
      up: { 7: '...ohhhhhhhho...', 8: '...ohhhhhhhho...', 9: '...ohhhhhhhho...' },
      side: { 7: '....osssshhho...', 8: '.....osssohho...', 9: '.....occccoho...' }
    },
    hat: { 1: '.....oooooo.....', 2: '....owwwwwwo....', 3: '...owwwwwwwwo...', 4: '..oWWWWWWWWWWo..' }   // hat: true のとき / rows replaced when hat: true
  };
  const chars = {
    haru: { h: '2', s: 'e', c: 'b', C: 'a', p: '1', b: '2' },
    mio: { h: 'j', s: 'e', c: '5', C: '4', p: 'd', b: '2', long: true },
    ganji: { h: '1', s: '3', c: '7', C: '6', p: '2', b: '1', hat: true, w: '4', W: '3' },
    elder: { h: 'g', s: 'e', c: 'i', C: '1', p: 'i', b: '1', long: true },
    shopkeeper: { h: '2', s: 'e', c: '4', C: '3', p: '2', b: '1', hat: true, w: 'd', W: '1' },
    innkeeper: { h: '1', s: 'e', c: 'd', C: '1', p: '5', b: '2', long: true },
    child: { h: '1', s: 'e', c: 'h', C: '3', p: 'b', b: '2' },
    woman: { h: '3', s: 'e', c: '8', C: '7', p: '5', b: '2', long: true },
    guard: { h: '2', s: 'e', c: 'f', C: '1', p: 'a', b: '1', hat: true, w: 'g', W: 'f' }
  };
  const objects = {     // 地図に置く物の絵(コマの配列)/ map object art (list of frames)
    chest: [A.chest], chestOpen: [A.chestOpen], sign: [A.sign], door: [A.gate], flame: [A.flame, mirror(A.flame)], soot: [A.soot, mirror(A.soot)], sparkle: [A.sparkle]
  };

  /* ===== 敵の絵 / enemy art =====
     形を並べて描く(輪郭と陰影は自動)。size: [幅, 高さ]、scale: 拡大(形の座標に掛ける。ドットは細かいまま)
     e 楕円 [cx,cy,rx,ry,色] / r 四角 [x,y,w,h,色] / t 三角 [x1,y1,x2,y2,x3,y3,色] / l 線 [x1,y1,x2,y2,色] / p 点 [x,y,色]
     'mirror' はそこまでの左半分を右へ写す。'shade' より後は陰影を付けない(目など)。
     Shapes are drawn in order; outline and shading are automatic. 'mirror' copies the left half to the right. Ops after 'shade' are not shaded. */
  const enemyArt = {
    sootling: { size: [32, 32], scale: 1.5, ops: [['t', 6, 14, 9, 5, 13, 13, '1'], ['t', 12, 12, 16, 2, 16, 12, '1'], ['e', 16, 19, 10, 9, '1'], ['r', 10, 27, 3, 2, '1'], 'mirror', 'shade', ['e', 11.5, 18, 2.6, 3.2, 'h'], ['r', 11, 18, 2, 3, '0'], ['l', 12, 24, 15, 25, 'j'], 'mirror', ['p', 16, 25, 'j'], ['p', 15, 25, 'j'], ['p', 6, 6, 'j'], ['p', 25, 4, 'j'], ['p', 27, 9, 'h']] },
    mossling: { size: [32, 32], scale: 1.5, ops: [['e', 16, 21, 11, 8, '7'], ['e', 9, 17, 3, 2, '8'], ['e', 21, 24, 3, 2, '6'], ['l', 16, 13, 16, 7, '6'], ['e', 20, 6, 3.4, 2.2, '9'], ['e', 12, 8, 3, 2, '8'], 'shade', ['r', 11, 20, 2, 3, '0'], ['r', 19, 20, 2, 3, '0'], ['p', 11, 20, '5'], ['p', 19, 20, '5'], ['l', 14, 25, 17, 25, '6'], ['p', 24, 18, '9'], ['p', 7, 22, '9']] },
    needlehare: { size: [32, 32], scale: 1.5, ops: [['t', 4, 20, 2, 12, 9, 17, '2'], ['t', 5, 24, 0, 20, 8, 21, '2'], ['e', 11, 7, 2.2, 6, '4'], ['e', 16, 22, 9, 7, '4'], ['e', 12, 28, 3, 1.6, '5'], 'mirror', ['e', 16, 15, 6.5, 5.5, '4'], 'shade', ['l', 11, 4, 11, 10, 'e'], ['r', 12, 14, 2, 2, 'd'], 'mirror', ['p', 16, 17, '2'], ['p', 15, 18, '2'], ['p', 17, 18, '2'], ['e', 16, 24, 4, 3, '5']] },
    gustcrow: { size: [32, 32], scale: 1.5, ops: [['t', 11, 12, 0, 6, 4, 18, 'a'], ['t', 11, 12, 4, 18, 10, 21, 'a'], ['t', 4, 18, 1, 23, 8, 19, 'a'], ['t', 13, 23, 10, 30, 16, 26, 'a'], 'mirror', ['e', 16, 17, 6.5, 7.5, 'a'], ['e', 16, 11, 5, 4.5, 'a'], ['t', 14, 6, 16, 2, 18, 7, 'a'], 'shade', ['r', 12, 10, 3, 2, '5'], ['p', 13, 11, '0'], 'mirror', ['t', 14, 13, 18, 13, 16, 17, 'h'], ['l', 3, 27, 8, 29, 'c'], ['l', 22, 30, 28, 28, 'c'], ['p', 10, 30, 'c']] },
    sootbat: { size: [32, 32], scale: 1.5, ops: [['t', 13, 13, 0, 6, 3, 17, '1'], ['t', 13, 13, 3, 17, 7, 14, '1'], ['t', 13, 13, 7, 14, 9, 21, '1'], ['t', 13, 13, 9, 21, 13, 19, '1'], ['t', 11, 10, 11, 3, 15, 9, '1'], 'mirror', ['e', 16, 16, 5.5, 7, '1'], 'shade', ['r', 12, 13, 3, 2, 'j'], ['p', 13, 14, 'h'], ['p', 14, 19, '5'], 'mirror', ['l', 14, 18, 17, 18, 'd']] },
    gloomshroom: { size: [32, 32], scale: 1.5, ops: [['r', 11, 15, 10, 13, '5'], ['e', 16, 28, 7, 2.5, '4'], ['e', 16, 12, 13, 8, 'i'], ['r', 3, 14, 26, 6, 'i'], 'shade', ['r', 4, 18, 24, 2, '1'], ['e', 9, 9, 2.5, 2, '5'], ['e', 21, 8, 3, 2.2, '5'], ['e', 16, 13, 1.6, 1.4, '5'], ['e', 26, 14, 1.4, 1.2, '5'], ['r', 12, 22, 2, 3, '0'], ['r', 18, 22, 2, 3, '0'], ['l', 14, 27, 17, 27, '1'], ['p', 2, 6, 'c'], ['p', 29, 4, 'c'], ['p', 26, 24, 'c'], ['p', 5, 25, 'c']] },
    stonecrab: { size: [32, 32], scale: 1.5, ops: [['e', 5, 17, 4, 5, 'd'], ['t', 2, 13, 4, 8, 6, 13, 'd'], ['l', 6, 25, 2, 29, '1'], ['l', 10, 27, 8, 30, '1'], ['e', 16, 21, 11, 7, 'f'], 'mirror', ['e', 12, 14, 5, 4, 'g'], ['e', 20, 13, 6, 5, 'f'], ['e', 16, 10, 3, 2.5, 'g'], 'shade', ['r', 11, 20, 3, 3, '5'], ['r', 12, 21, 2, 2, '0'], 'mirror', ['l', 14, 26, 17, 26, '1'], ['p', 20, 12, '1'], ['p', 22, 14, '1'], ['p', 11, 13, 'f']] },
    lampmoth: { size: [32, 32], scale: 1.5, ops: [['e', 8, 12, 7.5, 8.5, '3'], ['e', 9, 23, 5.5, 5.5, '4'], ['l', 15, 7, 11, 1, '2'], 'mirror', ['e', 16, 18, 2.8, 8.5, '2'], ['e', 16, 9, 3.4, 3.2, '2'], 'shade', ['e', 8, 12, 3.2, 3.8, 'h'], ['e', 8, 12, 1.4, 1.8, '0'], ['e', 9, 23, 1.8, 1.8, 'j'], ['p', 14, 8, 'h'], 'mirror', ['l', 15, 14, 17, 14, '1'], ['l', 15, 18, 17, 18, '1'], ['l', 15, 22, 17, 22, '1']] },
    yonaga: {
      size: [64, 64], scale: 1.25, ops: [
        ['e', 15, 28, 14, 19, 'a'], ['t', 2, 34, 0, 52, 9, 42, 'a'], ['t', 8, 40, 9, 58, 16, 44, 'a'], ['t', 15, 42, 19, 60, 23, 43, 'a'],
        ['t', 22, 12, 19, 0, 29, 9, '1'], ['r', 24, 58, 3, 5, 'h'], ['r', 28, 58, 3, 5, 'h'], 'mirror',
        ['e', 32, 38, 13, 19, '1'], ['e', 32, 17, 12, 11, '1'], 'shade',
        ['e', 13, 24, 5, 6.5, 'b'], ['e', 13, 24, 2.5, 3.5, 'c'], ['e', 11, 39, 3, 4, 'b'], ['l', 4, 14, 22, 30, '0'],
        ['e', 26.5, 17, 5.2, 5.2, 'i'], ['e', 26.5, 17, 3.2, 3.2, 'h'], ['r', 26, 15, 2, 4, '0'], ['l', 21, 10, 29, 13, '0'], 'mirror',
        ['t', 29, 21, 35, 21, 32, 27, 'h'], ['e', 32, 40, 7.5, 9, '0'], ['e', 32, 41, 6, 7.5, 'j'], ['e', 32, 43, 4, 5, 'h'], ['e', 32, 44.5, 2, 3, '5'],
        ['l', 28, 33, 28, 49, '0'], ['l', 36, 33, 36, 49, '0'], ['l', 32, 31, 32, 34, '0'], ['p', 32, 35, 'h'], ['p', 31, 36, 'j'], ['p', 33, 36, 'j']]
    }
  };

  /* ===== 状態の異常・強化 / states ===== turns: 続くターン [最小, 最大] / dot: 毎ターン最大 HP のこの割合を失う / skip: 動けない / mod: 能力に掛ける数 */
  const states = {
    poison: { name: T('どく', 'Poison'), icon: 'i', dot: 0.07, turns: [3, 4], bad: true },
    sleep: { name: T('ねむり', 'Sleep'), icon: 'c', skip: true, wakeOnHit: true, turns: [1, 2], bad: true },
    atkUp: { name: T('こうげき↑', 'ATK up'), icon: 'j', mod: { atk: 1.35 }, turns: 4 },
    defUp: { name: T('ぼうぎょ↑', 'DEF up'), icon: 'b', mod: { def: 1.6 }, turns: 4 },
    defDown: { name: T('ぼうぎょ↓', 'DEF down'), icon: 'd', mod: { def: 0.55 }, turns: 4, bad: true }
  };
  const elements = { fire: { name: T('火', 'Fire'), color: 'j' }, ice: { name: T('氷', 'Ice'), color: 'c' }, wind: { name: T('風', 'Wind'), color: '9' }, light: { name: T('光', 'Light'), color: 'h' } };

  /* ===== 技 / skills =====
     target: enemy / enemies / ally / allies / self   effect: power(威力)・stat('atk' か 'mag')・base・element・hits・heal{base,mag}・state{id,rate}・cure・revive
     anim: 画面の効果(slash fire ice wind light heal buff debuff spore bite dark)/ menu: メニューでも使える */
  const skills = {
    attack: { name: T('こうげき', 'Attack'), target: 'enemy', effect: { power: 1 }, anim: 'slash' },
    // ハル / Haru
    flare: { name: T('かがり火', 'Flare'), desc: T('敵ひとりに 火', 'Fire on one enemy'), mp: 3, target: 'enemy', effect: { power: 1.25, base: 10, stat: 'mag', element: 'fire' }, anim: 'fire' },
    ward: { name: T('まもりの灯', 'Ward Light'), desc: T('みんなの ぼうぎょを 上げる', 'Raises the party\'s DEF'), mp: 4, target: 'allies', effect: { state: { id: 'defUp' } }, anim: 'buff' },
    dawnslash: { name: T('あけぼの斬り', 'Dawn Slash'), desc: T('敵ひとりに 光の 強い一撃', 'Strong light blow on one enemy'), mp: 5, target: 'enemy', effect: { power: 1.9, element: 'light' }, anim: 'light' },
    // ミオ / Mio
    breeze: { name: T('いやしの風', 'Healing Breeze'), desc: T('なかまひとりを 回復', 'Heals one ally'), mp: 3, target: 'ally', effect: { heal: { base: 20, mag: 1.2 } }, anim: 'heal', menu: true },
    icicle: { name: T('つらら', 'Icicle'), desc: T('敵ひとりに 氷', 'Ice on one enemy'), mp: 3, target: 'enemy', effect: { power: 1.3, base: 9, stat: 'mag', element: 'ice' }, anim: 'ice' },
    gust: { name: T('つむじ風', 'Whirlwind'), desc: T('敵ぜんたいに 風', 'Wind on all enemies'), mp: 5, target: 'enemies', effect: { power: 0.95, base: 6, stat: 'mag', element: 'wind' }, anim: 'wind' },
    lull: { name: T('こもり歌', 'Lullaby'), desc: T('敵ひとりを ねむらせる', 'Puts one enemy to sleep'), mp: 4, target: 'enemy', effect: { state: { id: 'sleep', rate: 0.75 } }, anim: 'debuff' },
    galeheal: { name: T('みんなの風', 'Circle Breeze'), desc: T('なかま ぜんいんを 回復', 'Heals the whole party'), mp: 8, target: 'allies', effect: { heal: { base: 16, mag: 0.9 } }, anim: 'heal', menu: true },
    // ガンジ / Ganji
    harpoon: { name: T('モリづき', 'Harpoon Thrust'), desc: T('敵ひとりに 強い一撃', 'Strong blow on one enemy'), mp: 2, target: 'enemy', effect: { power: 1.5 }, anim: 'slash' },
    net: { name: T('とあみ', 'Cast Net'), desc: T('敵ぜんたいの ぼうぎょを 下げる', 'Lowers all enemies\' DEF'), mp: 4, target: 'enemies', effect: { state: { id: 'defDown', rate: 0.9 } }, anim: 'debuff' },
    rally: { name: T('かちどき', 'Rally Cry'), desc: T('みんなの こうげきを 上げる', 'Raises the party\'s ATK'), mp: 4, target: 'allies', effect: { state: { id: 'atkUp' } }, anim: 'buff' },
    tidal: { name: T('おおなみ', 'Great Wave'), desc: T('敵ぜんたいに 氷', 'Ice on all enemies'), mp: 6, target: 'enemies', effect: { power: 0.9, element: 'ice' }, anim: 'ice' },
    // 敵 / enemies
    needle: { name: T('はりとばし', 'Quill Shot'), target: 'enemy', effect: { power: 0.6, hits: 2 }, anim: 'slash' },
    gale: { name: T('かぜおこし', 'Gale'), target: 'enemies', effect: { power: 0.7, base: 2, stat: 'mag', element: 'wind' }, anim: 'wind' },
    bite: { name: T('どくのキバ', 'Venom Fang'), target: 'enemy', effect: { power: 0.9, state: { id: 'poison', rate: 0.5 } }, anim: 'bite' },
    sporecloud: { name: T('どくのほうし', 'Toxic Spores'), target: 'enemies', effect: { power: 0.5, base: 2, stat: 'mag', state: { id: 'poison', rate: 0.4 } }, anim: 'spore' },
    harden: { name: T('かたくなる', 'Harden'), target: 'self', effect: { state: { id: 'defUp' } }, anim: 'buff' },
    dazzle: { name: T('まどわしの粉', 'Dazzling Dust'), target: 'enemy', effect: { state: { id: 'sleep', rate: 0.6 } }, anim: 'spore' },
    scales: { name: T('やけどの粉', 'Ember Dust'), target: 'enemy', effect: { power: 0.9, base: 4, stat: 'mag', element: 'fire' }, anim: 'fire' },
    darkwing: { name: T('やみのはばたき', 'Wings of Dusk'), target: 'enemies', effect: { power: 0.75, base: 4, stat: 'mag' }, anim: 'dark' },
    nightfall: { name: T('よるのとばり', 'Nightfall'), target: 'enemies', effect: { power: 0.55, base: 2, stat: 'mag', state: { id: 'defDown', rate: 0.5 } }, anim: 'dark' },
    drowse: { name: T('まどろみの目', 'Drowsy Gaze'), target: 'enemy', effect: { state: { id: 'sleep', rate: 0.7 } }, anim: 'debuff' },
    talon: { name: T('かぎづめ', 'Talon'), target: 'enemy', effect: { power: 1.25 }, anim: 'slash' }
  };

  /* ===== 道具と装備 / items and equipment ===== use: 使ったときの効果(技の effect と同じ形)/ equip: {slot, who, 能力…} / key: 大事な物(売れない) */
  const items = {
    herb: { name: T('やくそう', 'Herb'), desc: T('HP を 30 回復', 'Restores 30 HP'), price: 8, use: { target: 'ally', heal: { base: 30 } } },
    bigherb: { name: T('上やくそう', 'Fine Herb'), desc: T('HP を 90 回復', 'Restores 90 HP'), price: 30, use: { target: 'ally', heal: { base: 90 } } },
    dew: { name: T('あさつゆ', 'Morning Dew'), desc: T('MP を 20 回復', 'Restores 20 MP'), price: 24, use: { target: 'ally', mp: 20 } },
    antidote: { name: T('どくけし', 'Antidote'), desc: T('どくを なおす', 'Cures poison'), price: 6, use: { target: 'ally', cure: ['poison'] } },
    lifenut: { name: T('いのちの実', 'Life Nut'), desc: T('たおれた なかまを おこす', 'Revives a fallen ally'), price: 60, use: { target: 'ally', revive: 0.5 } },
    feather: { name: T('かえりの羽', 'Homing Feather'), desc: T('町へ もどる', 'Returns you to town'), price: 20, field: [['sfx', 'wind'], ['warp', 'town', 12, 6, 'down']] },
    cavekey: { name: T('ふるいカギ', 'Old Key'), desc: T('洞くつの 鉄の扉を あける', 'Opens the iron door in the cave'), key: true },
    // ぶき / weapons
    lampstaff: { name: T('灯守のつえ', 'Keeper\'s Staff'), desc: T('こうげき +3', 'ATK +3'), price: 30, equip: { slot: 'weapon', who: ['haru'], atk: 3 } },
    ironblade: { name: T('てつのつるぎ', 'Iron Sword'), desc: T('こうげき +8', 'ATK +8'), price: 120, equip: { slot: 'weapon', who: ['haru'], atk: 8 } },
    dawnblade: { name: T('あかつきの剣', 'Daybreak Sword'), desc: T('こうげき +14 まりょく +4', 'ATK +14, MAG +4'), price: 600, equip: { slot: 'weapon', who: ['haru'], atk: 14, mag: 4 } },
    bellwand: { name: T('すずのつえ', 'Bell Wand'), desc: T('まりょく +3', 'MAG +3'), price: 30, equip: { slot: 'weapon', who: ['mio'], atk: 1, mag: 3 } },
    windwand: { name: T('かぜよびのつえ', 'Windcaller Wand'), desc: T('まりょく +8', 'MAG +8'), price: 110, equip: { slot: 'weapon', who: ['mio'], atk: 2, mag: 8 } },
    oldharpoon: { name: T('ふるいモリ', 'Old Harpoon'), desc: T('こうげき +5', 'ATK +5'), price: 40, equip: { slot: 'weapon', who: ['ganji'], atk: 5 } },
    ironharpoon: { name: T('てつのモリ', 'Iron Harpoon'), desc: T('こうげき +11', 'ATK +11'), price: 140, equip: { slot: 'weapon', who: ['ganji'], atk: 11 } },
    // よろい / armour
    cloth: { name: T('ぬののふく', 'Cloth Tunic'), desc: T('ぼうぎょ +2', 'DEF +2'), price: 20, equip: { slot: 'armor', def: 2 } },
    leather: { name: T('かわのよろい', 'Leather Armour'), desc: T('ぼうぎょ +6', 'DEF +6'), price: 70, equip: { slot: 'armor', def: 6 } },
    // おまもり / charms
    windcharm: { name: T('かぜのおまもり', 'Wind Charm'), desc: T('すばやさ +4 ぼうぎょ +1', 'SPD +4, DEF +1'), price: 150, equip: { slot: 'charm', spd: 4, def: 1 } },
    emberstone: { name: T('ぬくもり石', 'Warm Stone'), desc: T('HP +15 ぼうぎょ +2', 'HP +15, DEF +2'), price: 150, equip: { slot: 'charm', hp: 15, def: 2 } }
  };
  const slots = { weapon: T('ぶき', 'Weapon'), armor: T('よろい', 'Armour'), charm: T('おまもり', 'Charm') };

  /* ===== なかま / party members ===== base: レベル 1 の能力 / grow: 1 レベルごとの伸び / learn: [レベル, 技] */
  const actors = {
    haru: { name: T('ハル', 'Haru'), job: T('灯守の見習い', 'Apprentice Lampkeeper'), char: 'haru', base: { hp: 36, mp: 8, atk: 9, def: 6, mag: 6, spd: 7 }, grow: { hp: 7, mp: 2, atk: 2.4, def: 1.6, mag: 1.5, spd: 1.3 }, equip: { weapon: 'lampstaff', armor: 'cloth' }, learn: [[1, 'flare'], [4, 'ward'], [5, 'dawnslash']] },
    mio: { name: T('ミオ', 'Mio'), job: T('鐘つき', 'Bell-ringer'), char: 'mio', base: { hp: 28, mp: 16, atk: 5, def: 4, mag: 10, spd: 9 }, grow: { hp: 5, mp: 3.5, atk: 1.2, def: 1.2, mag: 2.6, spd: 1.6 }, equip: { weapon: 'bellwand', armor: 'cloth' }, learn: [[1, 'breeze'], [1, 'icicle'], [3, 'gust'], [4, 'lull'], [6, 'galeheal']] },
    ganji: { name: T('ガンジ', 'Ganji'), job: T('漁師', 'Fisherman'), char: 'ganji', lv: 3, base: { hp: 44, mp: 6, atk: 10, def: 8, mag: 3, spd: 4 }, grow: { hp: 9, mp: 1.5, atk: 2.6, def: 2.0, mag: 0.8, spd: 0.9 }, equip: { weapon: 'oldharpoon', armor: 'cloth' }, learn: [[1, 'harpoon'], [4, 'net'], [5, 'rally'], [6, 'tidal']] }
  };
  const names = {   // 会話で話す人の名前(なかま以外)/ speaker names (non-party)
    elder: T('長老', 'Elder'), shopkeeper: T('よろず屋', 'Shopkeeper'), innkeeper: T('宿のおかみ', 'Innkeeper'), child: T('こども', 'Child'), woman: T('町の人', 'Townswoman'), guard: T('門番', 'Gate Guard'), sootling: T('すすだま', 'Sootling'), yonaga: T('ヨナガ', 'Yonaga')
  };

  /* ===== 敵 / enemies ===== ai: 行動の候補 {skill, w 重み, hpBelow, every/at ○ターンごと, force 必ず} */
  const enemies = {
    sootling: { name: T('すすだま', 'Sootling'), art: 'sootling', hp: 20, atk: 8, def: 2, mag: 0, spd: 4, exp: 8, gold: 8, weak: ['wind'], resist: ['fire'] },
    mossling: { name: T('こけだま', 'Mossling'), art: 'mossling', hp: 40, atk: 17, def: 4, mag: 0, spd: 3, exp: 8, gold: 5, weak: ['fire'], drops: [{ item: 'herb', rate: 0.25 }] },
    needlehare: { name: T('はりうさぎ', 'Needlehare'), art: 'needlehare', hp: 38, atk: 15, def: 3, mag: 0, spd: 11, exp: 11, gold: 7, weak: ['ice'], ai: [{ skill: 'attack', w: 3 }, { skill: 'needle', w: 2 }] },
    gustcrow: { name: T('つむじガラス', 'Gustcrow'), art: 'gustcrow', hp: 46, atk: 12, def: 4, mag: 9, spd: 13, exp: 14, gold: 9, weak: ['ice'], resist: ['wind'], ai: [{ skill: 'attack', w: 3 }, { skill: 'gale', w: 2 }] },
    sootbat: { name: T('すすコウモリ', 'Sootbat'), art: 'sootbat', hp: 52, atk: 21, def: 5, mag: 0, spd: 14, exp: 20, gold: 10, weak: ['wind', 'light'], resist: ['fire'], ai: [{ skill: 'attack', w: 3 }, { skill: 'bite', w: 2 }], drops: [{ item: 'antidote', rate: 0.3 }] },
    gloomshroom: { name: T('やみキノコ', 'Gloomshroom'), art: 'gloomshroom', hp: 56, atk: 14, def: 7, mag: 12, spd: 3, exp: 22, gold: 11, weak: ['fire'], ai: [{ skill: 'attack', w: 3 }, { skill: 'sporecloud', w: 2 }, { skill: 'dazzle', w: 1 }], drops: [{ item: 'herb', rate: 0.3 }] },
    stonecrab: { name: T('いわガニ', 'Stonecrab'), art: 'stonecrab', hp: 70, atk: 25, def: 16, mag: 0, spd: 2, exp: 26, gold: 14, weak: ['ice'], resist: ['wind'], ai: [{ skill: 'attack', w: 4 }, { skill: 'harden', w: 1 }] },
    lampmoth: { name: T('あかりガ', 'Lampmoth'), art: 'lampmoth', hp: 56, atk: 15, def: 6, mag: 18, spd: 10, exp: 24, gold: 13, weak: ['wind'], resist: ['light'], ai: [{ skill: 'attack', w: 2 }, { skill: 'scales', w: 3 }, { skill: 'dazzle', w: 1 }], drops: [{ item: 'dew', rate: 0.2 }] },
    yonaga: { name: T('よるのぬし ヨナガ', 'Yonaga, Lord of Night'), art: 'yonaga', hp: 850, atk: 31, def: 12, mag: 24, spd: 9, exp: 200, gold: 300, weak: ['light'], resist: ['wind'], immune: ['sleep', 'poison'],
      ai: [{ skill: 'darkwing', every: 3, at: 0, force: true }, { skill: 'nightfall', hpBelow: 0.5, w: 2 }, { skill: 'drowse', hpBelow: 0.7, w: 1 }, { skill: 'talon', w: 3 }, { skill: 'attack', w: 2 }] }
  };
  /* 敵の組 / enemy groups */
  const groups = {
    intro: { enemies: ['sootling'], noEscape: true, retry: true, back: 'town' },   // retry: 負けたらその場でやり直す / fight again on defeat
    f1: { enemies: ['mossling', 'sootling'] }, f2: { enemies: ['mossling', 'mossling'] }, f3: { enemies: ['needlehare'] }, f4: { enemies: ['needlehare', 'mossling'] },
    f5: { enemies: ['gustcrow'] }, f6: { enemies: ['gustcrow', 'needlehare'] }, f7: { enemies: ['sootling', 'sootling', 'mossling'] },
    c1: { enemies: ['sootbat', 'sootbat'] }, c2: { enemies: ['gloomshroom', 'sootbat'] }, c3: { enemies: ['stonecrab'] }, c4: { enemies: ['lampmoth', 'gloomshroom'] },
    c5: { enemies: ['stonecrab', 'sootbat'] }, c6: { enemies: ['lampmoth', 'lampmoth'] }, c7: { enemies: ['gloomshroom', 'gloomshroom', 'sootbat'] },
    boss: { enemies: ['yonaga'], boss: true, noEscape: true, music: 'boss', back: 'boss' }
  };
  const shops = { general: { name: T('よろず屋', 'Shop'), items: ['herb', 'bigherb', 'dew', 'antidote', 'lifenut', 'feather', 'ironblade', 'windwand', 'ironharpoon', 'leather'] } };

  /* 戦闘の背景 / battle backdrops */
  const backs = {
    town: { type: 'hills', sky: ['0', 'a'], far: '6', ground: ['6', '7'], stars: true },
    field: { type: 'hills', sky: ['0', 'a'], far: '6', ground: ['6', '7'], stars: true },
    cave: { type: 'cave', sky: ['0', '1'], far: 'a', ground: ['1', '2'] },
    boss: { type: 'cave', sky: ['0', 'a'], far: 'i', ground: ['1', 'a'], glow: 'i' }
  };

  /* ===== 地図 / maps =====
     rows: 文字の地図 / night: 夜の色にする条件 / encounters: {rate 1 歩ごとの確率, min 最低の歩数, groups [[組, 重み, 出る条件(なくてもよい)]]} / objects: 置く物
     物の種類 type: npc / chest / door / warp / sign。if: 出る条件。script: 話しかけたときの命令。trigger: 'talk'(既定)・'touch'(踏む)
     命令 / script commands:
       ['say', 話す人, T(…)]  ['narrate', T(…)]  ['set', 旗]  ['give', 物, 数]  ['take', 物, 数]  ['gold', 額]  ['join', なかま]
       ['battle', 組]  ['warp', 地図, x, y, 向き]  ['shop', 店]  ['inn', 値段]  ['heal']  ['save']  ['if', 条件, [真のとき], [偽のとき]]
       ['choice', T(問い), [[T(答え), [命令…]], …]]  ['sfx', 音]  ['music', 曲]  ['shake', ms]  ['flash', 色, ms]  ['fade', 'out'|'in', ms]  ['wait', ms]  ['face', 向き]  ['end'] */
  const maps = {
    town: {
      name: T('みさきの町 トモシビ', 'Tomoshibi, the Cape Town'), music: 'town', nightMusic: 'night', night: 'night&!dawn', back: 'town',
      rows: [
        '~~~~~~~~~~~~~~~~~~~~~~~~~~',
        '~~~~~~~~~~~~[]~~~~~~~~~~~~',
        '~~~~~~~~~~.,{},.~~~~~~~~~~',
        'TT~~~~~~...,(),...~~~~~~TT',
        'T,......,...==...,......,T',
        'T..RRRR.....==.....RRRRR.T',
        'T..RRRR.....==.....RRRRR.T',
        'T..HWDH.....==.....HWDWH.T',
        'T....=......==.......=...T',
        'T....================....T',
        'T.,.........==.........,.T',
        'T...~~~.....==....TT.....T',
        'T..~~~~~....==...,TT.,...T',
        'T..~~~~~....==...........T',
        'T...~~~..,..==......,....T',
        'T...........==...........T',
        'TTTTTTTTTTTT=TTTTTTTTTTTTT',
        'TTTTTTTTTTTT=TTTTTTTTTTTTT'],
      objects: [
        { type: 'npc', id: 'flame', x: 12, y: 1, ox: 8, oy: -3, solid: false, sprite: { obj: 'flame' }, if: '!night|dawn' },
        { type: 'warp', x: 5, y: 7, to: ['elder', 4, 5, 'up'] }, { type: 'warp', x: 21, y: 7, to: ['shop', 5, 5, 'up'] }, { type: 'warp', x: 12, y: 17, to: ['field', 5, 1, 'down'] },
        { type: 'npc', char: 'mio', x: 14, y: 5, dir: 'left', if: '!party:mio' },
        { type: 'npc', sprite: { obj: 'soot' }, x: 12, y: 6, if: 'night&!intro_done' },
        { type: 'npc', char: 'guard', x: 12, y: 16, dir: 'up', if: '!elder_talked', script: [['say', 'guard', T('夜の のはらは あぶない。\nまず 長老に 会ってこい。左の家だ。', 'The fields are dangerous at night.\nGo and see the Elder first. The house on the left.')]] },
        { type: 'npc', char: 'guard', x: 11, y: 15, dir: 'right', if: 'elder_talked', script: [['say', 'guard', T('気をつけてな。きずついたら 宿で 休むんだぞ。\n道の上は 魔物が 出にくい。', 'Take care. Rest at the inn if you get hurt.\nMonsters rarely appear on the road.')]] },
        { type: 'npc', char: 'child', x: 8, y: 10, script: [['if', 'dawn', [['say', 'child', T('朝だ! おはよう、ハル!', 'It is morning! Good morning, Haru!')]], [['say', 'child', T('ねえ、朝は いつ 来るの?', 'Hey, when will morning come?')]]]] },
        { type: 'npc', char: 'woman', x: 8, y: 13, dir: 'left', script: [['say', 'woman', T('灯台の火が ないと、\n魚も 目を さまさないのよ。', 'Without the lighthouse fire,\neven the fish will not wake up.')], ['say', 'woman', T('洞くつの キノコは 火に よわい。\n石のカニは 氷に よわいって 聞いたわ。', 'I hear the cave mushrooms hate fire,\nand the stone crabs hate ice.')]] },
        { type: 'sign', x: 14, y: 10, text: T('↑ 灯台  ← 長老の家\n→ よろず屋と宿  ↓ のはら', 'N: Lighthouse  W: Elder\'s house\nE: Store and inn  S: Fields') }
      ]
    },
    elder: {
      name: T('長老の家', 'Elder\'s House'), music: 'town', nightMusic: 'night', indoor: true,
      rows: ['##########', '#SS____b_#', '#________#', '#__t_____#', '#________#', '#________#', '####M#####'],
      objects: [
        { type: 'warp', x: 4, y: 6, to: ['town', 5, 8, 'down'] },
        { type: 'npc', char: 'elder', x: 5, y: 2, script: [
          ['if', 'dawn', [['say', 'elder', T('よく やってくれた。\nおまえは もう 立派な 灯守じゃ。', 'Well done.\nYou are a true lampkeeper now.')]],
            [['if', 'elder_talked', [['say', 'elder', T('ヨナガは 南東の「こだまの洞」じゃ。\n橋の ガンジを たよるとよい。', 'Yonaga is in Echo Cave to the southeast.\nAsk Ganji at the bridge for help.')]], [
              ['say', 'elder', T('火を さらったのは 夜のぬし ヨナガ。\n朝を きらう、大きな 夜の鳥じゃ。', 'The fire was taken by Yonaga, Lord of Night,\na great night bird that hates the morning.')],
              ['say', 'elder', T('すみかは 南東の「こだまの洞」。\n火を とりもどせるのは 灯守の おまえだけじゃ。', 'Its lair is Echo Cave to the southeast.\nOnly you, the lampkeeper, can bring the fire back.')],
              ['say', 'elder', T('これを 持っていけ。\nよろず屋で したくを するのじゃ。', 'Take this.\nGet ready at the store.')],
              ['gold', 120], ['give', 'herb', 3],
              ['say', 'elder', T('橋には 漁師の ガンジが おる。\nきっと 力に なってくれるぞ。', 'Ganji the fisherman is at the bridge.\nHe will surely lend you his strength.')],
              ['set', 'elder_talked']]]]]] }
      ]
    },
    shop: {
      name: T('よろず屋と宿', 'Store and Inn'), music: 'town', nightMusic: 'night', indoor: true,
      rows: ['############', '#SSS____b_b#', '#S_________#', '#CCC___CCC_#', '#__________#', '#__________#', '#####M######'],
      objects: [
        { type: 'warp', x: 5, y: 6, to: ['town', 21, 8, 'down'] },
        { type: 'npc', char: 'shopkeeper', x: 2, y: 2, script: [['say', 'shopkeeper', T('いらっしゃい! 夜でも 店は あけるよ。', 'Welcome! We stay open even at night.')], ['shop', 'general']] },
        { type: 'npc', char: 'innkeeper', x: 8, y: 2, script: [['inn', 10]] }
      ]
    },
    field: {
      name: T('かぜの のはら', 'Windy Fields'), music: 'field', night: '!dawn', back: 'field',
      encounters: { rate: 0.085, min: 5, groups: [['f1', 3], ['f2', 3], ['f3', 3], ['f4', 3, 'party:ganji'], ['f5', 2], ['f6', 2, 'party:ganji'], ['f7', 2]] },   // 3 つ目は出る条件 / third entry: condition
      rows: [
        'TTTTT=TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
        'T....=......,....;;;;......TT......T',
        'T.,..=..........;;;;;;.....TT..,...T',
        'T....=====.......;;;;..............T',
        'T........=...TT.................,..T',
        'TT..;;;..=...TT......,.....;;;.....T',
        'T..;;;;;.=.................;;;;;...T',
        'T...;;;..==========........;;;;....T',
        'T.................=.,.......;;.....T',
        'T..,..............=................T',
        'T.........TT......=......TT........T',
        'T....,....TT......=......TT...,....T',
        '~~~~~~~~~~~~~~~~~~B~~~~~~~~~~~~~~~~~',
        '~~~~~~~~~~~~~~~~~~B~~~~~~~~~~~~~~~~~',
        'T.................=...........,....T',
        'T..;;;;...,.......=======..........T',
        'T.;;;;;;................=....;;;...T',
        'T..;;;;.......TT........=...;;;;;..T',
        'T.............TT..,.....=....;;;...T',
        'T....,..................=..........T',
        'T.........;;;;..........======.....T',
        'T..TT....;;;;;;....,.........=^^^^^^',
        'T..TT.....;;;;............^^^O^^^^^^',
        'T.................,.......^^^^^^^^^^',
        'TTTTTTTTTTTTTTTTTTTTTTTTTT^^^^^^^^^^'],
      objects: [
        { type: 'warp', x: 5, y: 0, to: ['town', 12, 16, 'up'] }, { type: 'warp', x: 29, y: 22, to: ['cave1', 12, 16, 'up'] },
        { type: 'sign', x: 6, y: 2, text: T('北:トモシビの町\n道の上は 魔物が 出にくい。', 'North: Tomoshibi\nMonsters rarely appear on the road.') },
        { type: 'sign', x: 28, y: 20, text: T('この先 こだまの洞。\n泉の水は きずを いやす。', 'Echo Cave ahead.\nThe spring water heals wounds.') },
        { type: 'npc', char: 'ganji', x: 18, y: 12, dir: 'up', if: '!party:ganji', script: [
          ['say', 'ganji', T('おう、灯守の ぼうず。\n火が 消えて、魚が さっぱり とれん。', 'Hey, lampkeeper kid.\nNo fire, no fish. Not a single one.')],
          ['say', 'ganji', T('ヨナガを こらしめに 行くんだろ?\nおれの モリも 連れていけ。', 'Off to teach Yonaga a lesson?\nTake my harpoon along.')],
          ['join', 'ganji']] },
        { type: 'chest', x: 33, y: 2, gold: 60 }, { type: 'chest', x: 1, y: 10, item: 'bigherb', n: 2 }, { type: 'chest', x: 2, y: 22, item: 'windcharm' }, { type: 'chest', x: 33, y: 15, item: 'dew' }
      ]
    },
    cave1: {
      name: T('こだまの洞', 'Echo Cave'), music: 'cave', back: 'cave',
      encounters: { rate: 0.075, min: 6, groups: [['c1', 3], ['c2', 3], ['c3', 2], ['c4', 2], ['c5', 2], ['c6', 2], ['c7', 1]] },
      rows: [
        'XXXXXXXXXXXXXXXXXXXXXXXX',
        'XXXXXXXXXX:::::XXXXXXXXX',
        'XXXXXXXXXX::v::XXXXXXXXX',
        'XXXXXXXXXX:::::XXXXXXXXX',
        'XXXXXXXXXXXX:XXXXXXXXXXX',
        'XX:::::XXX:::::XXX:::::X',
        'XX:::::XXX:*:*:XXX:::::X',
        'XX::::::::::::::::::::XX',
        'XX:::::XXX:::::XXX:::::X',
        'XXXX:XXXXX:::::XXXXX:XXX',
        'XXXX:XXXXXXX:XXXXXXX:XXX',
        'X::::::XXXXX:XXXXX:::::X',
        'X::::::XXXXX:XXXXX:::::X',
        'X::::::XXX:::::XXX:::::X',
        'XXXXXXXXXX:::::XXXXXXXXX',
        'XXXXXXXXXX:::::XXXXXXXXX',
        'XXXXXXXXXXXX:XXXXXXXXXXX',
        'XXXXXXXXXXXXuXXXXXXXXXXX'],
      objects: [
        { type: 'warp', x: 12, y: 17, to: ['field', 29, 21, 'up'] }, { type: 'warp', x: 12, y: 2, to: ['cave2', 15, 12, 'up'] },
        { type: 'door', x: 12, y: 4, key: 'cavekey' },
        { type: 'chest', x: 3, y: 5, item: 'herb', n: 3 }, { type: 'chest', x: 1, y: 12, item: 'cavekey' }, { type: 'chest', x: 22, y: 5, item: 'emberstone' }, { type: 'chest', x: 22, y: 12, item: 'dawnblade' }, { type: 'chest', x: 5, y: 13, gold: 90 }
      ]
    },
    cave2: {
      name: T('こだまの洞・奥', 'Echo Cave, Depths'), music: 'cave', back: 'cave',
      encounters: { rate: 0.06, min: 8, groups: [['c3', 2], ['c4', 2], ['c5', 2], ['c6', 2], ['c7', 2]] },
      rows: [
        'XXXXXXXXXXXXXXXXXXXX',
        'XXXXX::::::::::XXXXX',
        'XXXX:*::::::::*:XXXX',
        'XXXX::::::::::::XXXX',
        'XXXX::::::::::::XXXX',
        'XXXXX::::::::::XXXXX',
        'XXXXXXXX::::XXXXXXXX',
        'XXXXXXXXX::XXXXXXXXX',
        'XXXXXXXXX::XXXXXXXXX',
        'XXXX:::::::XXXXXXXXX',
        'XXXX:ss::::XXXXXXXXX',
        'XXXX:ss:XX::XXXXXXXX',
        'XXXX::::XX:::::::XXX',
        'XXXXXXXXXXXXXX:u:XXX',
        'XXXXXXXXXXXXXXXXXXXX'],
      objects: [
        { type: 'warp', x: 15, y: 13, to: ['cave1', 12, 3, 'down'] },
        { type: 'npc', id: 'spring', x: 6, y: 10, sprite: { obj: 'sparkle' }, script: [['sfx', 'heal'], ['heal'], ['say', null, T('ひかる泉の 水を のんだ。\nHP と MP が 回復した!', 'You drank from the glowing spring.\nHP and MP are restored!')], ['save']] },
        { type: 'chest', x: 4, y: 12, item: 'lifenut' },
        { type: 'npc', id: 'boss', x: 8, y: 3, w: 4, h: 2, sprite: { enemy: 'yonaga' }, if: '!dawn', script: [
          ['music', null],
          ['say', 'yonaga', T('……朝など いらぬ。\n火は わたしの むねで ねむらせる。', '...I have no need for morning.\nThe fire shall sleep in my chest.')],
          ['say', 'haru', T('その火は 町のみんなの 朝だ。\n返してもらう!', 'That fire is everyone\'s morning.\nI am taking it back!')],
          ['battle', 'boss'],
          ['say', 'yonaga', T('まぶしい……。\nそうか、朝は こんなに あたたかい ものか。', 'So bright...\nI see. Morning is this warm.')],
          ['sfx', 'light'], ['flash', '5', 900], ['set', 'dawn'],
          ['say', null, T('ヨナガは 小さな フクロウに なって、\n洞くつの 奥へ 飛んでいった。', 'Yonaga turned into a small owl\nand flew off into the depths of the cave.')],
          ['say', 'mio', T('火を とりもどした! 帰ろう、ハル!', 'We have the fire back! Let us go home, Haru!')],
          ['fade', 'out', 900], ['warp', 'town', 12, 5, 'up'], ['music', null], ['fade', 'in', 1200],
          ['narrate', T('灯台に 火が もどり、\nトモシビに 朝が 来た。', 'The fire returned to the lighthouse,\nand morning came to Tomoshibi.')],
          ['music', 'ending'],
          ['say', 'mio', T('鐘を 鳴らすね。\n……おはよう、みんな!', 'I will ring the bell.\n...Good morning, everyone!')],
          ['sfx', 'bell'], ['wait', 900],
          ['say', 'ganji', T('こりゃあ 大漁だ。\n今夜は おれの おごりだぞ。', 'What a catch this will be.\nDinner is on me tonight.')],
          ['say', 'haru', T('あしたも、火を ともそう。', 'Let us light the fire again tomorrow.')],
          ['end']] }
      ]
    }
  };

  /* はじまりの場面 / opening scene (runs once at New Game) */
  const intro = [
    ['music', null], ['fade', 'out', 1],
    ['narrate', T('みさきの町 トモシビ。\nここでは 灯台の火が 朝を よぶ。', 'Tomoshibi, a town on the cape.\nHere, the lighthouse fire calls the morning.')],
    ['music', 'town'], ['fade', 'in', 900],
    ['say', 'mio', T('ハル、おはよう!\nもうすぐ 夜明けの 鐘だよ。', 'Morning, Haru!\nIt is almost time for the dawn bell.')],
    ['music', null], ['sfx', 'quake'], ['shake', 900],
    ['say', 'haru', T('……いまの ゆれは?', '...What was that tremor?')],
    ['sfx', 'dark'], ['flash', '0', 700], ['set', 'night'], ['shake', 500], ['music', 'night'],
    ['say', null, T('大きな 影が 灯台の火を さらった!\n空が 夜へ もどっていく……', 'A huge shadow snatched the lighthouse fire!\nThe sky is turning back to night...')],
    ['say', 'sootling', T('ケケケ! 朝は もう 来ないぞ!', 'Keh keh! Morning will never come again!')],
    ['battle', 'intro'],
    ['set', 'intro_done'],
    ['say', 'mio', T('すすの 化けもの……\n洞くつの ヨナガの 手下だ!', 'A soot spirit...\nOne of Yonaga\'s minions from the cave!')],
    ['say', 'mio', T('わたしも 行く。\n鐘つきの 風の術、役に立つよ。', 'I am coming too.\nA bell-ringer\'s wind craft will help.')],
    ['join', 'mio'],
    ['say', 'mio', T('まずは 長老に 話を 聞こう。\n左の 家だよ。', 'Let us talk to the Elder first.\nThe house on the left.')]
  ];

  /* ===== 曲 / music =====
     notes: 「音名+オクターブ:長さ」。長さの単位は step 拍(既定 0.5 = 8 分音符)。'-' は休み、'|' は見やすさのための区切り。
     drums: k キック / s スネア / h ハイハット / - 休み。すべての声部の長さをそろえる(check.js が確かめる)。 */
  const town = {
    bpm: 104, voices: [
      { wave: 'square', vol: 0.16, notes: 'e5:2 g5:2 c6:3 b5 | a5:2 g5:2 e5:4 | f5:2 a5:2 g5:3 e5 | d5:2 e5:2 d5:4 | e5:2 g5:2 c6:3 d6 | e6:2 d6:2 c6:2 a5:2 | f5:2 a5:2 b5:2 d6:2 | c6:6 -:2' },
      { wave: 'triangle', vol: 0.3, notes: 'c3:4 g3:4 | a2:4 e3:4 | f2:4 c3:4 | g2:4 d3:4 | c3:4 g3:4 | a2:4 e3:4 | f2:4 g2:4 | c3:4 g2:4' },
      { wave: 'square', vol: 0.06, notes: 'c4 e4 g4 e4 c4 e4 g4 e4 | a3 c4 e4 c4 a3 c4 e4 c4 | f3 a3 c4 a3 f3 a3 c4 a3 | g3 b3 d4 b3 g3 b3 d4 b3 | c4 e4 g4 e4 c4 e4 g4 e4 | a3 c4 e4 c4 a3 c4 e4 c4 | f3 a3 c4 a3 g3 b3 d4 b3 | c4 e4 g4 c5 g4 e4 c4 -' }]
  };
  const music = {
    title: { bpm: 84, voices: [{ wave: 'triangle', vol: 0.34, notes: town.voices[0].notes }, { wave: 'triangle', vol: 0.26, notes: town.voices[1].notes }, { wave: 'sine', vol: 0.1, notes: town.voices[2].notes }] },
    town,
    night: {
      bpm: 80, voices: [
        { wave: 'triangle', vol: 0.32, notes: 'a4:2 c5:2 e5:3 d5 | c5:2 b4:2 a4:4 | f4:2 a4:2 c5:3 b4 | e4:2 g#4:2 b4:4 | a4:2 c5:2 e5:3 g5 | f5:2 e5:2 c5:4 | d5:2 c5:2 b4:2 g#4:2 | a4:6 -:2' },
        { wave: 'sine', vol: 0.3, notes: 'a2:4 e3:4 | c3:4 e3:4 | f2:4 c3:4 | e2:4 b2:4 | a2:4 e3:4 | f2:4 c3:4 | e2:4 e3:4 | a2:8' }]
    },
    field: {
      bpm: 126, voices: [
        { wave: 'square', vol: 0.15, notes: 'd5:2 g5:2 b5:2 a5 g5 | e5:2 g5:2 c6:4 | d6:2 c6 b5 a5:2 f#5:2 | g5:4 -:2 d5:2 | e5:2 g5:2 b5:2 a5 g5 | a5:2 g5:2 e5:4 | f#5:2 a5:2 d6:2 c6:2 | b5:2 g5:2 g5:4' },
        { wave: 'triangle', vol: 0.3, notes: 'g2 d3 g2 d3 g2 d3 g2 d3 | c3 g3 c3 g3 c3 g3 c3 g3 | d3 a3 d3 a3 d3 a3 d3 a3 | g2 d3 g2 d3 g2 d3 g2 d3 | e2 b2 e2 b2 e2 b2 e2 b2 | c3 g3 c3 g3 c3 g3 c3 g3 | d3 a3 d3 a3 d3 a3 d3 a3 | g2 d3 g2 d3 g2:2 d3:2' },
        { wave: 'square', vol: 0.05, notes: 'b3:2 d4:2 b3:2 d4:2 | c4:2 e4:2 c4:2 e4:2 | a3:2 d4:2 a3:2 d4:2 | b3:2 d4:2 b3:2 d4:2 | g3:2 b3:2 g3:2 b3:2 | c4:2 e4:2 c4:2 e4:2 | a3:2 d4:2 a3:2 d4:2 | b3:2 d4:2 b3:4' }],
      drums: 'k - h - s - h - | k - h - s - h h | k - h - s - h - | k - h - s - s s | k - h - s - h - | k - h - s - h h | k - h - s - h - | k - s - k s s -'
    },
    cave: {
      bpm: 72, voices: [
        { wave: 'triangle', vol: 0.3, notes: 'e5:3 b4 g5:4 | f#5:3 d5 b4:4 | c5:3 e5 g5:4 | b4:6 -:2 | e5:3 b4 b5:4 | a5:3 f#5 d5:4 | c5:2 e5:2 d#5:2 f#5:2 | e5:6 -:2' },
        { wave: 'sine', vol: 0.3, notes: 'e2:8 | b2:8 | c3:8 | b2:8 | e2:8 | d3:8 | c3:4 b2:4 | e2:8' },
        { wave: 'sine', vol: 0.07, notes: '-:2 e5:3 b4 g5:2 | g5:2 f#5:3 d5 b4:2 | b4:2 c5:3 e5 g5:2 | g5:2 b4:6 | -:2 e5:3 b4 b5:2 | b5:2 a5:3 f#5 d5:2 | d5:2 c5:2 e5:2 d#5:2 | f#5:2 e5:6' }]
    },
    battle: {
      bpm: 152, voices: [
        { wave: 'square', vol: 0.15, notes: 'a4 c5 e5 a5 g5 e5 c5 e5 | f5 a5 c6 a5 f5 a5 g5 f5 | g5 b5 d6 b5 g5 b5 a5 g5 | e5:2 g#5:2 b5:2 e6:2 | a5:3 e5 a5:2 c6:2 | c6:3 a5 f5:4 | b5:3 g5 d6:2 b5:2 | e6:2 d6 c6 b5:2 g#5:2' },
        { wave: 'sawtooth', vol: 0.12, notes: 'a2 a2 a3 a2 a2 a3 a2 a3 | f2 f2 f3 f2 f2 f3 f2 f3 | g2 g2 g3 g2 g2 g3 g2 g3 | e2 e2 e3 e2 e2 e3 e2 e3 | a2 a2 a3 a2 a2 a3 a2 a3 | f2 f2 f3 f2 f2 f3 f2 f3 | g2 g2 g3 g2 g2 g3 g2 g3 | e2 e2 e3 e2 e3 e3 e3 e3' }],
      drums: 'k h s h k k s h | k h s h k k s h | k h s h k k s h | k h s h k s s s | k h s h k k s h | k h s h k k s h | k h s h k k s h | k k s k s s s s'
    },
    boss: {
      bpm: 144, voices: [
        { wave: 'square', vol: 0.15, notes: 'd5:2 f5 a5 d6:2 c#6:2 | bb5:2 a5 g5 a5:4 | g5:2 bb5 d6 g6:2 f6:2 | e6:2 c#6:2 a5:4 | d6 a5 f5 a5 d6 a5 f5 a5 | c6 g5 e5 g5 c6 g5 e5 g5 | bb5 g5 d5 g5 bb5 g5 d5 g5 | a5:2 c#6:2 e6:2 a6:2' },
        { wave: 'sawtooth', vol: 0.13, notes: 'd2 d3 d2 d3 d2 d3 d2 d3 | bb1 bb2 bb1 bb2 bb1 bb2 bb1 bb2 | g2 g3 g2 g3 g2 g3 g2 g3 | a2 a3 a2 a3 a2 a3 a2 a3 | d2 d3 d2 d3 d2 d3 d2 d3 | c2 c3 c2 c3 c2 c3 c2 c3 | bb1 bb2 bb1 bb2 bb1 bb2 bb1 bb2 | a1 a2 a1 a2 a2 a2 a2 a2' },
        { wave: 'triangle', vol: 0.14, notes: 'a4:8 | g4:8 | bb4:8 | a4:4 c#5:4 | f4:8 | e4:8 | d4:8 | e4:4 a4:4' }],
      drums: 'k h s h k h s h | k h s h k h s s | k h s h k h s h | k k s h k s s s | k k s k k k s k | k k s k k k s k | k k s k k k s k | k s k s s s s s'
    },
    win: { bpm: 150, loop: false, voices: [{ wave: 'square', vol: 0.17, notes: 'g4 c5 e5 g5:3 - a5 b5 c6:6 -:2' }, { wave: 'triangle', vol: 0.28, notes: 'e4 g4 c5 e5:3 - f5 g5 g5:6 -:2' }, { wave: 'triangle', vol: 0.28, notes: 'c3:3 c3:3 - f3 g3 c3:6 -:2' }] },
    inn: { bpm: 100, loop: false, voices: [{ wave: 'triangle', vol: 0.32, notes: 'c5 e5 g5 c6:2 b5 g5 e5 d5:2 c5:4 -:2' }, { wave: 'sine', vol: 0.26, notes: 'c3:4 g3:4 g2:2 c3:4 -:2' }] },
    ending: {
      bpm: 92, voices: [
        { wave: 'square', vol: 0.15, notes: 'g5:2 c6:2 e6:3 d6 | c6:2 b5:2 g5:4 | a5:2 c6:2 f6:3 e6 | d6:2 e6:2 d6:4 | g5:2 c6:2 e6:3 g6 | a6:2 g6:2 e6:4 | f6:2 e6:2 d6:2 b5:2 | c6:8' },
        { wave: 'triangle', vol: 0.3, notes: 'c3:4 g3:4 | e3:4 b3:4 | f3:4 c4:4 | g3:4 d4:4 | c3:4 g3:4 | a2:4 e3:4 | f3:4 g3:4 | c3:4 g2:4' },
        { wave: 'square', vol: 0.06, notes: 'e4 g4 c5 g4 e4 g4 c5 g4 | e4 g4 b4 g4 e4 g4 b4 g4 | f4 a4 c5 a4 f4 a4 c5 a4 | g4 b4 d5 b4 g4 b4 d5 b4 | e4 g4 c5 g4 e4 g4 c5 g4 | e4 a4 c5 a4 e4 a4 c5 a4 | f4 a4 c5 a4 g4 b4 d5 b4 | e4 g4 c5 e5 c5 g4 e4 -' }]
    }
  };
  /* 効果音 / sound effects:[波形, 始めの高さ Hz, 終わりの高さ Hz, 始まる秒, 長さ秒, 音量] を並べる。波形 'noise' は雑音 */
  const sfx = {
    cursor: [['square', 880, 880, 0, 0.03, 0.12]], ok: [['square', 660, 990, 0, 0.07, 0.14]], cancel: [['square', 440, 300, 0, 0.08, 0.13]], error: [['square', 180, 150, 0, 0.14, 0.14]],
    slash: [['noise', 3000, 600, 0, 0.1, 0.3], ['square', 300, 120, 0.02, 0.08, 0.12]], crit: [['noise', 4000, 400, 0, 0.18, 0.4], ['sawtooth', 500, 90, 0, 0.18, 0.2]],
    hurt: [['noise', 900, 200, 0, 0.16, 0.36], ['square', 160, 70, 0, 0.16, 0.2]], miss: [['sine', 700, 1100, 0, 0.1, 0.12]],
    fire: [['noise', 500, 2500, 0, 0.3, 0.3], ['sawtooth', 160, 420, 0, 0.3, 0.12]], ice: [['square', 1800, 2600, 0, 0.06, 0.12], ['square', 2400, 1500, 0.07, 0.06, 0.12], ['sine', 3000, 3600, 0.14, 0.14, 0.12]],
    wind: [['noise', 600, 3200, 0, 0.2, 0.22], ['noise', 3200, 500, 0.2, 0.22, 0.22]], light: [['sine', 880, 1760, 0, 0.12, 0.2], ['sine', 1320, 2640, 0.1, 0.2, 0.18], ['triangle', 1760, 3520, 0.2, 0.25, 0.12]],
    dark: [['sawtooth', 220, 50, 0, 0.6, 0.26], ['noise', 400, 100, 0, 0.6, 0.22]], spore: [['noise', 1500, 1900, 0, 0.3, 0.14], ['sine', 500, 300, 0, 0.3, 0.12]], bite: [['square', 900, 200, 0, 0.06, 0.2], ['noise', 2000, 500, 0.05, 0.08, 0.26]],
    heal: [['sine', 523, 523, 0, 0.1, 0.18], ['sine', 659, 659, 0.09, 0.1, 0.18], ['sine', 784, 784, 0.18, 0.1, 0.18], ['sine', 1047, 1047, 0.27, 0.22, 0.18]],
    buff: [['square', 392, 392, 0, 0.07, 0.12], ['square', 523, 523, 0.07, 0.07, 0.12], ['square', 784, 784, 0.14, 0.14, 0.12]], debuff: [['square', 500, 500, 0, 0.08, 0.12], ['square', 380, 380, 0.08, 0.08, 0.12], ['square', 250, 250, 0.16, 0.16, 0.12]],
    dead: [['noise', 1200, 80, 0, 0.35, 0.3], ['square', 240, 40, 0, 0.35, 0.14]], encounter: [['square', 330, 330, 0, 0.07, 0.16], ['square', 494, 494, 0.08, 0.07, 0.16], ['square', 330, 330, 0.16, 0.07, 0.16], ['square', 660, 660, 0.24, 0.2, 0.16]],
    escape: [['noise', 800, 2400, 0, 0.25, 0.16]], chest: [['square', 523, 523, 0, 0.06, 0.14], ['square', 784, 784, 0.07, 0.06, 0.14], ['square', 1047, 1047, 0.14, 0.18, 0.14]], door: [['noise', 300, 150, 0, 0.2, 0.3], ['square', 110, 80, 0, 0.2, 0.16]],
    levelup: [['square', 523, 523, 0, 0.08, 0.15], ['square', 659, 659, 0.08, 0.08, 0.15], ['square', 784, 784, 0.16, 0.08, 0.15], ['square', 1047, 1047, 0.24, 0.1, 0.15], ['square', 1319, 1319, 0.34, 0.3, 0.15]],
    quake: [['noise', 120, 60, 0, 0.9, 0.5], ['sine', 60, 40, 0, 0.9, 0.4]], bell: [['sine', 784, 784, 0, 0.9, 0.3], ['sine', 1568, 1568, 0, 0.5, 0.12], ['sine', 2352, 2352, 0, 0.25, 0.06], ['sine', 1047, 1047, 0.5, 1.1, 0.3], ['sine', 2094, 2094, 0.5, 0.6, 0.12]],
    save: [['sine', 660, 660, 0, 0.1, 0.16], ['sine', 880, 880, 0.1, 0.2, 0.16]], buy: [['square', 1200, 1200, 0, 0.04, 0.12], ['square', 1600, 1600, 0.05, 0.1, 0.12]], step: [['noise', 300, 200, 0, 0.03, 0.05]]
  };

  /* ===== 点検の道すじ / route for check.js =====
     遊ぶ人が通る順に、戦う回数・買い物・宿・なかまを書く。check.js はこの順に AI を何百回も進ませて表にする。
     The path a player takes: how many battles, where they shop and rest, who joins. check.js runs AI parties along it. */
  const route = [
    { name: T('はじまり', 'Opening'), battles: ['intro'] },
    { join: 'mio' }, { gold: 120, items: { herb: 3 } }, { shop: 'general' },
    { name: T('のはら(橋まで)', 'Fields, to the bridge'), map: 'field', battles: 3 },
    { join: 'ganji' },
    { name: T('のはら(洞くつまで)', 'Fields, to the cave'), map: 'field', battles: 3, loot: 'field' },
    { name: T('こだまの洞', 'Echo Cave'), map: 'cave1', battles: 5, loot: 'cave1' },
    { name: T('洞の奥', 'Cave depths'), map: 'cave2', battles: 2, loot: 'cave2' },
    { heal: true },
    { name: T('ボス', 'Boss'), battles: ['boss'], boss: true }
  ];

  const DATA = {
    meta: {
      id: 'lantern-of-dawn', title: T('よあけのランタン', 'Lantern of Dawn'), subtitle: T('灯台の火を とりもどす 小さな冒険', 'A small quest to bring back the lighthouse fire'),
      credit: T('えんためスキル jrpg-maker-kit の見本', 'A sample made with jrpg-maker-kit'), titleMap: { map: 'town', x: 12, y: 5 },
      start: { map: 'town', x: 12, y: 5, dir: 'up' }, party: ['haru'], gold: 40, items: { herb: 2 }, intro, home: { map: 'town', x: 12, y: 6, dir: 'down' }, currency: T('G', 'G')
    },
    rules: { exp: { base: 10, pow: 1.6 }, maxLevel: 20, maxParty: 4 },
    palette, art: A, tiles, charTemplate, chars, objects, enemyArt, states, elements, skills, items, slots, actors, names, enemies, groups, shops, backs, maps, music, sfx, route
  };
  if (typeof module === 'object' && module.exports) module.exports = DATA; else root.JRPG_DATA = DATA;
})(typeof self !== 'undefined' ? self : this);
