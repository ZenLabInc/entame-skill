/*! game-music-composer: 12 original songs (MIT). 場面ごとの見本の曲。旋律はこのスキルのために書いたもので、既存の曲の引用はない。
 *  自分の曲を足すときは、同じ形の object を GMC_SONGS.push({...}) する(別のファイルでよい)。
 *  譜面の書き方 / score syntax: SKILL.md の「譜面の書き方」。 > は 1 オクターブ上、< は下。| は小節線(長さが合わないと点検で誤りになる)
 */
(function (g) {
  var S = g.GMC_SONGS = g.GMC_SONGS || [];
  var ROCK = { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };

  S.push({
    id: 'town', scene: 'town', title: { ja: 'あさのいちば', en: 'Morning Market' }, style: '8bit',
    bpm: 108, key: 'F', mode: 'major', loop: ['A', 'B'],
    memo: { ja: '下がっていく低音(F→E→D)の上で、1 小節の動機を 3 回くり返してから崩す。山は 7 小節目の高いレ', en: 'One-bar motif stated three times over a descending bass, peak on the high D in bar 7' },
    defaults: { harmony: 'arp8', bass: 'bounce', extra: 'arp16', drums: ROCK, fill: { s: '....x.......x.xx' }, drums2: { r: '..x...x...x..x..', p: '....x.......x...' } },
    sections: {
      A: {
        chords: 'F | C/E | Dm7 | Am | Bb | F/A | Gm7 | C7',
        lead: 'o5 l8 c f a4 g f g4 | o5 c e g4 a g e4 | o5 d f a4 g f g4 | o5 a4. g e4 r4 | o5 d f b-4 a g a4 | o5 c f a4 > c < a > c4 | o6 d4 c < b- a4 g4 | o5 e g b- g > c4 r4',
        counter: 'o4 l8 a2 > c2 | o4 g2 > c2 | o4 f2 a2 | o4 e4 a4 > c < b a g | o4 f2 b-2 | o4 a2 > c2 | o4 b-2 > d2 | o4 b-4 g4 e g > c < b-'
      },
      B: {
        chords: 'Bb | C | Am7 | Dm | Gm7 | C7 | F | C7sus4 C7',
        lead: 'o5 l8 f4. d f2 | o5 e4. c e4 g4 | o5 a4. e a4 > c4 | o6 d2 < a4 f4 | o5 b- > d f4 e d c4 | o5 b-4 g e g4 > c4 | o5 a4 g f f2 | o5 g4 f g e4 r4',
        counter: 'o4 l8 b- > d f d < b-4 > d4 | o4 g > c e c < g4 > c4 | o4 a > c e c < a4 g4 | o4 f4 a4 > d4 < a4 | o4 g2 b-2 | o4 e2 g4 e4 | o4 c f a > c < a4 f4 | o4 f2 e4 g b-'
      }
    }
  });

  S.push({
    id: 'field', scene: 'field', title: { ja: 'かぜのみち', en: 'Windward Road' }, style: '16bit',
    bpm: 132, key: 'C', mode: 'major', loop: ['A', 'A2', 'B'],
    memo: { ja: '付点のリズムと 4 度・5 度の跳躍で前へ進む感じ。2 回目の終わりは ♭VI→♭VII→I で一番高いソへ', en: 'Dotted rhythm and leaps of 4ths/5ths; second pass ends bVI-bVII-I up to the highest G' },
    defaults: { harmony: 'gallop', bass: 'gallop', extra: 'arpUp16', drums: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' }, fill: { s: '....x.......x.xx', t: '..........x.....' }, drums2: { p: '....x.......x...', o: '..x...x...x...x.' } },
    sections: {
      A: {
        chords: 'C | G/B | Am | Em/G | F | C/E | Dm7 | G',
        lead: 'o4 l8 g4. > c c4 d e | o5 d4. < b g2 | o4 a4. > c c4 d e | o5 g4. e e2 | o5 f4. a a4 g f | o5 e4. g g4 f e | o5 d4 f4 a4 > c4 | o6 d2. r4',
        counter: 'o4 l8 e2 g2 | o4 g4 r4 b > d g d | o4 e2 a2 | o4 b4 r4 > e g b g | o4 a2 > c2 | o4 g2 > c2 | o4 f2 a2 | o4 b4 > d4 g b > d < b'
      },
      A2: {
        chords: 'C | G/B | Am | Em/G | F | G | Ab Bb | C',
        lead: 'o4 l8 g4. > c c4 d e | o5 d4. < b g2 | o4 a4. > c c4 d e | o5 g4. e e2 | o5 f4. a a4 g f | o5 d4. g g4 a b | o6 c4 e-4 d4 f4 | o6 g2. r4',
        counter: 'o4 l8 e2 g2 | o4 g4 r4 b > d g d | o4 e2 a2 | o4 b4 r4 > e g b g | o4 a2 > c2 | o4 b2 > d2 | o4 a-2 b-2 | o5 e4 g4 > c < g e g'
      },
      B: {
        chords: 'F | G | Em7 | Am | F | G | C | G',
        lead: 'o5 l8 a2 f4 a4 | o5 g2 d4 g4 | o5 g4. e e4 d e | o5 c2. r4 | o5 a2 > c4 < a4 | o5 b2 > d4 < b4 | o6 c4. < g g4 e4 | o5 d4 g4 b4 > d4',
        counter: 'o4 l8 f4 a4 > c2 | o4 g4 b4 > d2 | o4 b2 g2 | o4 e a > c e c4 < a4 | o4 f4 a4 > c2 | o4 g4 b4 > d2 | o4 e2 g2 | o4 b2 g2'
      }
    }
  });

  S.push({
    id: 'battle', scene: 'battle', title: { ja: 'つるぎのまい', en: 'Sword Dance' }, style: '8bit',
    bpm: 160, key: 'A', mode: 'minor', loop: ['A', 'B'],
    memo: { ja: 'i→♭VI→♭VII の上で 16 分の飾りを入れた動機を 1 音ずつ下げて追い込む。後半は 3 度下の対旋律と一緒に上がる', en: 'i-bVI-bVII with a 16th-note turn sequenced down; second half climbs with a counter line a third below' },
    defaults: { harmony: 'stab', bass: 'octave8', extra: 'arp16', drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, fill: { s: '....x.....x.xxxx' }, drums2: { o: '..x...x...x...x.', t: '..............xx' } },
    sections: {
      A: {
        chords: 'Am | F | G | Em | Am | F | G | E',
        lead: 'o5 l8 a e a16 b16 > c < b a g e | o5 f c f16 g16 a g f e c | o5 g d g16 a16 b > d4 < b4 | o5 b4. g e4 r4 | o6 c < a > c16 d16 e d c < b a | o6 c < a f a > c4 < a4 | o5 b > d g4 f d < b4 | o6 e4 < g+ b > e4 r4',
        counter: 'o5 l8 c2 e2 | o4 a2 > c2 | o4 b2 > d2 | o4 g4 b4 > e g b g | o5 e2 a2 | o5 f2 a4 f4 | o5 d2 g4 d4 | o5 b4 r4 g+ b > e < b'
      },
      B: {
        chords: 'F | G | Am | Am | F | G | E7sus4 | E7',
        lead: 'o5 l8 a4 > c4 < a f a4 | o5 b4 > d4 < b g b4 | o5 a4 > c4 e c < a > c | o6 e2. r4 | o6 f4 c4 < a > c f4 | o6 g4 d4 < b > d g4 | o6 e4. d < b4 a4 | o5 g+4 b4 > e d < b g+',
        counter: 'o5 l8 f4 a4 f c f4 | o5 g4 b4 g d g4 | o5 e4 a4 > c < a e a | o5 a > c e c < a > c < a4 | o5 a4 f4 f a > c4 | o5 b4 g4 g b > d4 | o5 b4. a e4 e4 | o5 e4 g+4 b b g+ e'
      }
    }
  });

  S.push({
    id: 'boss', scene: 'boss', title: { ja: 'くろがねのもん', en: 'The Iron Gate' }, style: '16bit',
    bpm: 150, key: 'D', mode: 'phrygian', loop: ['A', 'B'],
    memo: { ja: '低い音域で休符をはさむ動機、半音上の和音(♭II)、同じ低音を刻み続ける。後半で 2 オクターブ上まで登る', en: 'Low motif with rests, the bII chord, a hammering pedal bass; climbs two octaves in the second half' },
    defaults: { harmony: 'pulse8', bass: 'pedal8', extra: 'arp16', drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, fill: { s: '....x.......xxxx', t: '........xx......' }, drums2: { t: 'x.....x.....x...', m: '...x.....x.....x' } },
    sections: {
      A: {
        chords: 'Dm | Dm | Eb | Dm | Dm | Bb | Gm | A7',
        lead: 'o4 l8 d4 r d f4 e- d | o4 a4. g+ a2 | o4 b-4 r b- > e-4 d < b- | o4 a2. r4 | o5 d4 r d f4 e- d | o5 f4. d < b-2 | o5 g4 r g b-4 a g | o5 a4 > c+4 e4 r4',
        counter: 'o5 a1 | o5 f2 e2 | o5 g1 | o5 f2 d2 | o5 a1 | o5 b-2 f2 | o5 d1 | o5 e2 c+4 e4'
      },
      B: {
        chords: 'Bb | C | Dm | Dm/C | Bb | Edim | A7sus4 | A7',
        lead: 'o5 l8 f d < b- > d f d b-4 | o5 g e c e g e > c4 | o6 d4. < a f4 d4 | o5 a4. f d4 r4 | o5 b- > d f2 d4 | o6 e4 < b-4 g4 e4 | o5 d4 e4 g4 a4 | o6 c+2 < a4 e4',
        counter: 'o4 b-2 > d2 | o5 c2 e2 | o5 f2 a2 | o5 f2 d4 a4 | o5 d2 b-2 | o5 g2 b-4 g4 | o4 a2 > d2 | o5 e2 c+2'
      }
    }
  });

  S.push({
    id: 'cave', scene: 'cave', title: { ja: 'しずくのこだま', en: 'Dripping Echoes' }, style: '16bit',
    bpm: 84, key: 'E', mode: 'dorian', loop: ['A', 'B'],
    memo: { ja: '2 音だけの動機と長い休み。休みの所で対旋律がこだまのように答える。ドリアの明るい 6 度(ド♯)を 3 小節目で 1 回だけ', en: 'Two-note motif and long rests; the counter line answers like an echo; the Dorian 6th appears once in bar 3' },
    defaults: { harmony: 'arpUp8', bass: 'long', extra: 'arpUp16', drums: { k: 'x.........x.....', r: '....x.......x...', h: '..x...x...x...x.' }, drums2: { h: 'x.xxx.xxx.xxx.xx' } },
    sections: {
      A: {
        chords: 'Em7 | Em7 | A/E | Em7 | CM7 | Bm7 | Am7 | B7sus4',
        lead: 'o5 l8 e b r4 a g r4 | o5 e b r4 > d4 < b4 | o5 e > c+ r4 < a g r4 | o5 b2. r4 | o5 g > e r4 d < b r4 | o5 f+ > d r4 < b a r4 | o5 e > c r4 < a g e4 | o5 f+2 e4 r4',
        counter: 'r4 o4 b4 r4 g4 | r4 o4 g4 r2 | r4 o4 a4 r4 e4 | r4 o4 e8 g8 b4 r4 | r4 o4 g4 r4 e4 | r4 o4 f+4 r4 d4 | r4 o4 e4 r2 | o4 b2 a4 r4'
      },
      B: {
        chords: 'Am7 | Bm7 | CM7 | D | Am7 | Bm7 | Em | Em',
        lead: 'o5 l8 c4. e g2 | o5 d4. f+ a2 | o5 e4. g b4 > e4 | o6 f+2 d4 < a4 | o6 e4. c < a2 | o6 d4. < b f+2 | o5 g4 e4 d4 e4 | o5 b2. r4',
        counter: 'r2 o4 l8 e g > c4 | r2 o4 f+ a > d4 | o4 g2 b2 | o4 a2 > d2 | r2 o4 e g > c4 | r2 o4 d f+ b4 | o4 b2 g2 | o4 e g b > e < b4 r4'
      }
    }
  });

  S.push({
    id: 'victory', scene: 'victory', title: { ja: 'かちどき', en: 'Triumph' }, style: '8bit',
    bpm: 140, key: 'C', mode: 'major', intro: ['I'], loop: ['A'],
    memo: { ja: '前奏(♭VI→♭VII→I を駆け上がる。1 回だけ)のあと、結果画面で回し続ける 8 小節。前奏つきループの見本', en: 'A one-shot intro running up bVI-bVII-I, then an 8-bar loop for the results screen. Example of intro + loop' },
    defaults: { harmony: 'stab', bass: 'bounce', extra: 'arp16', drums: { k: 'x...x...x...x...', s: '....x.......x...', o: '..x...x...x...x.' }, fill: { s: '....x.......x.xx' }, drums2: { p: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' } },
    sections: {
      I: {
        chords: 'Ab Bb | C', harmony: 'pad', bass: 'long', extra: null, drums: { s: 'x.x.xxxxx.x.xxxx', c: 'x...............' }, fill: { s: 'x...............', c: 'x...............', k: 'x...............' }, drums2: null,
        lead: 'o5 l8 e- a- > c e- < f b- > d f | o6 g2. r4',
        counter: 'o5 l8 c e- a- > c < d f b- > d | o6 e2. r4'
      },
      A: {
        chords: 'C | Am7 | F | G | C | Am7 | Dm7 G | C',
        lead: 'o5 l8 e g > c4 < b g a4 | o5 g e c4 e g e4 | o5 f a > c4 d c < a4 | o5 b g d4 g b > d4 | o6 e c < g4 > e c g4 | o6 e4. c < a4 > c4 | o6 d c < a f g b > d f | o6 e4 c4 < g4 r4',
        counter: 'o4 g2 > c2 | o4 a2 > c2 | o4 a2 > c2 | o4 b2 > d2 | o5 e2 c2 | o5 c2 e2 | o4 a2 b2 | o5 l8 c4 e4 g e c e'
      }
    }
  });

  S.push({
    id: 'sad', scene: 'sad', title: { ja: 'あめのあと', en: 'After the Rain' }, style: 'lofi',
    bpm: 76, meter: [3, 4], key: 'A', mode: 'minor', loop: ['A', 'B'],
    memo: { ja: '3 拍子。和音の外の音(シ)を強い拍で長く鳴らしてから 1 音下げる「ため息」の形。低音は ラ→ソ→ファ→ミ と下がる', en: 'In 3/4. A held non-chord tone that falls by step (a sigh) over a bass walking down A-G-F-E' },
    defaults: { harmony: 'waltzArp', bass: 'waltz', extra: { pattern: 'pad', base: 69, vel: 0.5 }, drums: { k: 'x...........', h: '....o...o...' } },
    sections: {
      A: {
        chords: 'Am | Am/G | FM7 | E7 | Am | Am/G | Dm6 | E7',
        lead: 'o5 e4 a4 > c4 | o5 b2 a4 | o5 a4 > c4 e4 | o6 d2 < b4 | o6 c4 < a4 e4 | o5 e2 f8 e8 | o5 d4 f4 b4 | o5 g+2 r4',
        counter: 'o4 c2. | o4 e2. | o4 f2 a4 | o4 g+2. | o4 e2 c4 | o4 c2. | o4 f2 d4 | o4 e4 g+4 b4'
      },
      B: {
        chords: 'FM7 | G | Em7 | Am | Dm7 | G7 | CM7 E7 | Am',
        lead: 'o5 a4. > c8 e4 | o6 d4. < b8 g4 | o5 g4. b8 > d4 | o6 c2 < a4 | o5 f4. a8 > d4 | o6 f2 d4 | o6 e4 < b4 g+4 | o5 a2 r4',
        counter: 'o4 a2 > c4 | o4 b2 > d4 | o4 b2 g4 | o4 e4 a4 > c4 | o4 a2 f4 | o4 b2 > d4 | o5 c4 < b2 | o4 a4 > c4 e4'
      }
    }
  });

  S.push({
    id: 'shop', scene: 'shop', title: { ja: 'まいどあり', en: 'Thanks, Come Again' }, style: '8bit',
    bpm: 120, swing: 0.18, key: 'G', mode: 'major', loop: ['A', 'B'],
    memo: { ja: 'はねるリズム(swing)。I→VI7→IIm7→V7 の回る進行で、2 小節目は 1 音だけ半音上げる(ソ→ソ♯)', en: 'Swung 8ths over I-VI7-ii7-V7; bar 2 repeats bar 1 with one note raised a semitone' },
    defaults: { harmony: 'stab', bass: 'walk', extra: 'arp8', drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x...x.x.x...x.x.' }, fill: { s: '....x.......x.x.' }, drums2: { p: '....x.......x...', r: '..x...x...x.x...' } },
    sections: {
      A: {
        chords: 'G6 | E7 | Am7 | D7 | G6 | E7 | Am7 D7 | G6',
        lead: 'o5 l8 q6 d e g4 e d < b4 | o5 d e g+4 e d < b4 | o5 c e a4 g e c4 | o5 f+4 a f+ d4 r4 | o5 d e g4 b g > d4 | o6 e4 d < b g+4 e4 | o5 a > c e4 d c < a4 | o5 g4 r d g4 r4',
        counter: 'o4 b2 > d2 | o4 b2 > d2 | o4 g2 e2 | o4 l8 f+4 a4 > c < a f+ a | o4 b2 > d2 | o4 g+2 b2 | o5 c2 < f+2 | o4 b4 r8 b8 > d4 r4'
      },
      B: {
        chords: 'C | C#dim7 | G/D | E7 | Am7 | D7 | G6 | D7',
        lead: 'o5 l8 q6 e4 g4 > c4 < g4 | o5 e g b-4 g e c+4 | o5 d4 g4 b4 > d4 | o6 e2 < b4 g+4 | o5 a4. > c e4 c4 | o6 d4. < a f+4 d4 | o5 e d < b > d g4 b4 | o5 d4 f+ a > c4 r4',
        counter: 'o4 g2 > c2 | o4 g2 b-2 | o4 b2 > d2 | o4 g+2 > d2 | o4 g2 > c2 | o4 f+2 > c2 | o4 b2 > d2 | o4 l8 f+4 a4 > c < a f+ d'
      }
    }
  });

  S.push({
    id: 'title', scene: 'title', title: { ja: 'はじまりのうた', en: 'Song of Beginnings' }, style: '16bit',
    bpm: 96, key: 'D', mode: 'major', intro: ['I'], loop: ['A', 'B'],
    memo: { ja: '順に下がる低音(レ→ド♯→シ)の上で、付点 4 分 + 8 分 + 2 分の動機を 3 回。後半は ♭VI→♭VII→I で主和音へ帰る', en: 'A dotted motif stated three times over a stepwise falling bass; the second half returns home through bVI-bVII-I' },
    defaults: { harmony: 'arp8', bass: 'root2', extra: 'arp16', drums: ROCK, fill: { s: '....x.......x.xx' }, drums2: { o: '..x...x...x...x.' } },
    sections: {
      I: { chords: 'G/D | A7sus4', harmony: 'pad', bass: 'long', extra: null, drums: null, drums2: null, lead: 'r1 | r2 o5 d4 e4', counter: 'o4 b1 | o4 a1' },
      A: {
        chords: 'D | A/C# | Bm7 | F#m7 | G | D/F# | Em7 | A7sus4 A7',
        lead: 'o5 l8 f+4. a > d2 | o6 c+4. < a e2 | o5 d4. f+ b2 | o5 a2. r4 | o5 b4. > d g2 | o6 f+4. d < a2 | o5 g4 b4 > e4 d4 | o6 d2 c+4 r4',
        counter: 'o4 l8 a4 > d4 f+ e d < a | o4 a4 > c+4 e d c+ < a | o4 b4 > d4 f+ e d < b | o4 a4 > c+4 f+4 e4 | o4 b4 > d4 g e d < b | o4 a4 > d4 f+ e d < a | o4 b2 > e2 | o4 g2 a4 r4'
      },
      B: {
        chords: 'G | A | F#m7 | Bm7 | G | A | Bb C | D',
        lead: 'o5 l8 b4 > d4 g4. f+ | o6 e4 c+4 < a2 | o5 a4 > c+4 f+4. e | o6 d4 < b4 f+2 | o5 g4 b4 > d4 g4 | o6 a4. g e4 c+4 | o6 f4 d4 g4 e4 | o6 f+2. r4',
        counter: 'o4 g2 b2 | o4 a2 > c+4 e4 | o4 f+2 a2 | o4 b2 > d4 < b4 | o4 b2 > d2 | o5 c+2 e2 | o5 d2 e2 | o5 l8 d4 f+4 a f+ d f+'
      }
    }
  });

  S.push({
    id: 'deadline', scene: 'deadline', title: { ja: 'あと三分', en: 'Three Minutes Left' }, style: '8bit',
    bpm: 176, key: 'E', mode: 'minor', loop: ['A', 'B'],
    memo: { ja: '同じ音を 2 回たたいて 8 分休む「せかす」動機を、小節ごとに高くしていく。毎拍の拍子木が秒読みの役', en: 'A nagging motif (two repeated notes and a rest) that rises bar by bar, with a wood-block tick on every beat' },
    defaults: { harmony: 'pulse8', bass: 'octave8', extra: 'arpUp16', drums: { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', r: 'x...x...x...x...' }, fill: { s: '....x...x.x.xxxx' }, drums2: { o: '..x...x...x...x.', t: '..........x.x.xx' } },
    sections: {
      A: {
        chords: 'Em | Em | C | D | Em | Em | C | B7',
        lead: 'o5 l8 q5 e e r e g e b4 | o5 a a r a b a g4 | o5 e e r e g e > c4 | o6 d d r < a f+4 r4 | o5 b b r b > d < b > e4 | o6 d d r d e d < b4 | o6 c c r c e c g4 | o6 f+4 d+4 < b4 r4',
        counter: 'o4 b2 > e2 | o5 d2 < b2 | o5 c2 e2 | o5 d2 f+4 a4 | o4 b2 > e2 | o5 g2 e2 | o5 e2 g2 | o5 l8 d+4 f+4 b a f+ d+'
      },
      B: {
        chords: 'Am | B7 | Em | E7 | Am | B7 | C D | B7',
        lead: 'o5 l8 q6 a > c e c < a > c e4 | o5 b > d+ f+ d+ < b > d+ f+4 | o6 g4. e < b4 g4 | o5 g+4. b > d4 e4 | o6 c < a e a > c e4 r | o6 d+ < b f+ b > d+ f+4 r | o6 g e c e f+ d < a > d | o6 d+4 < b a f+4 b4',
        counter: 'o4 a2 > e2 | o4 b2 > d+2 | o5 e2 g2 | o5 e2 d2 | o4 a2 > c2 | o4 b2 > d+2 | o5 c2 d2 | o5 f+2 d+2'
      }
    }
  });

  S.push({
    id: 'festival', scene: 'festival', title: { ja: 'よみやばやし', en: 'Festival Eve' }, style: 'wa',
    bpm: 126, key: 'D', mode: 'minyo', loop: ['A', 'B'],
    memo: { ja: '民謡音階(レ ファ ソ ラ ド)だけで書いた笛の旋律。付点 8 分 + 16 分の「はね」と、太鼓・鉦のお囃子の型', en: 'A flute tune using only the min\'yo pentatonic scale, with festival taiko and bell patterns' },
    defaults: { harmony: 'koto', bass: 'rootfifth', extra: 'arp16', drums: { k: 'x...x...x...x...', s: '..xx..xx..xx..x.', o: 'x.......x.......', h: '..x.xx....x.xx..' }, fill: { k: 'x...x...x.x.x.xx' }, drums2: { t: 'x..x..x.x..x..x.', p: '............x...' } },
    sections: {
      A: {
        chords: 'Dm | Dm | C | Dm | F | C | Dm | Dm',
        lead: 'o5 l8 d f g a a. g16 f d | o5 f g a4 > c < a g4 | o5 g a > c d d. c16 < a g | o5 a g f g d4 r4 | o5 a > c d4 f d c4 | o6 c < a g4 a > c < g4 | o5 f g a g f d f4 | o5 d4 r a > d4 r4',
        counter: 'o4 l8 a2. a > d | o5 d2 < a4 > d4 | o4 g2. g > c | o5 d4 < a4 f g a > d | o5 c2. < a > c | o4 g2 > c4 < g4 | o4 a2 f4 a4 | o4 d f a > d < a4 r4'
      },
      B: {
        chords: 'F | C | Dm | Dm | F | C | Dm | Dm',
        lead: 'o5 l8 c4 f a > c4 < a f | o5 g4 > c < a g4 r4 | o5 a a > d < a > f4 d4 | o6 d c < a g a4 r4 | o5 f a > c f f. d16 c < a | o5 g > c d g g. f16 d c | o6 d c < a g f g a4 | o5 d2. r4',
        counter: 'o4 f2 a2 | o4 l8 g2 > c < g > c4 | o4 a2 > d2 | o4 f2 a4 d a | o4 a2 > c2 | o4 g2 > c2 | o4 a2 f2 | o4 d a > d < a d4 r4'
      }
    }
  });

  S.push({
    id: 'night', scene: 'night', title: { ja: 'ほしあかり', en: 'Starlight' }, style: 'lofi',
    bpm: 72, key: 'C', mode: 'major', loop: ['A', 'B'],
    memo: { ja: 'IVM7→III7→VIm7 のおしゃれな進行。旋律は 3 音で下がって長く伸ばし、伸ばした所で対旋律が上がって答える', en: 'IVmaj7-III7-vi7. The melody falls three notes and holds; the counter line answers upward during the held note' },
    defaults: { harmony: 'strum', bass: 'root2', extra: 'arpUp8', drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xo' }, drums2: { r: '..x.......x.....', o: '..............x.' } },
    sections: {
      A: {
        chords: 'FM7 | E7 | Am7 | Gm7 C7 | FM7 | E7 | Am7 | Am7',
        lead: 'o5 l8 e4. c < a2 | o5 d4. < b g+2 | o5 c e g4 e c < a4 | o5 d4 < b-4 > e4 c4 | o5 a4. e c2 | o5 g+4. e < b2 | o5 c e a4 g e g4 | o5 e2. r4',
        counter: 'r2 o5 l8 c e a4 | r2 o4 b > d g+4 | o4 e2 g2 | o4 f2 g2 | r2 o5 e a > c4 | r2 o5 d e g+4 | o4 e2 g2 | o4 a > c e g e4 r4'
      },
      B: {
        chords: 'Dm7 | G7 | CM7 | A7 | Dm7 | G7 | CM7 | C7',
        lead: 'o5 l8 f4 a4 > c4. < a | o5 b4 > d4 f4. d | o6 e2 < b4 g4 | o5 g4 e4 c+2 | o5 d4 f4 a4. f | o5 f4 d4 < b2 | o5 e4 g4 b4 > d4 | o6 c2 < b-4 r4',
        counter: 'o4 a2 > c2 | o4 f2 b2 | o4 g2 b2 | o4 g2 e2 | o4 f2 a2 | o4 b2 g4 f4 | o4 g2 b2 | o4 e2 g4 b-4'
      }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
