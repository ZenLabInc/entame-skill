// 配信画面の設定はこの 1 ファイルだけ。直して保存し、OBS のブラウザソースを「更新」すると全部の画面に反映される。
// The only file you edit. Save it, then refresh the browser sources in OBS.
window.OVERLAY_CONFIG = {
  // 雰囲気の型 / look: yoi(和風の夜) kissa(喫茶店) orbit(晴れた宇宙) shosai(魔法の書斎) nagisa(海辺の夏) gesen(ゲームセンター)
  theme: 'yoi',
  lang: 'ja',                 // 'ja' = 日本語が主・英語が添え / 'en' = English only

  name: '見本野ミホ',          // 配信者の名前(見本。自分の名前に替える)
  nameSub: 'Mihono Miho',     // 名前の読み・英字(空でもよい)
  title: '月あかりの雑談会',    // 今日の配信の題
  topic: '最近うれしかったこと、\nひとつ教えてください',   // 雑談・ゲーム画面に出す今日の話題。\n で改行

  // 色を変えたいときだけ書く(空なら型の色)。accent = 目印の色、sub = 2 番目の色
  colors: { accent: '', sub: '' },

  // 待機画面の時計。at = 開始時刻(配信する PC の時計。'20:00' か '2027-01-10T20:00')。at が空なら minutes 分から数える
  start: { at: '', minutes: 10 },
  // 休憩画面。minutes 分から数える(ソースを表示した時点から)。0 なら時計を出さない
  break: { minutes: 5, note: 'お茶をいれてきます。\n肩を回して待っていてください' },
  // 終了画面
  end: { note: '来てくれて ありがとう。\nおやすみなさい', next: '木 21:00  歌の練習' },

  // 配信の予定(5 件まで)
  schedule: [
    { day: '火', time: '21:00', title: '月あかりの雑談会' },
    { day: '木', time: '21:00', title: '歌の練習' },
    { day: '土', time: '20:00', title: 'みんなで参加型ゲーム' },
    { day: '日', time: '15:00', title: 'お絵かき作業' }
  ],

  // SNS の名前(4 件まで)。ロゴは使わず、文字で出す
  social: [
    { site: 'YouTube', id: '@your_name' },
    { site: 'X', id: '@your_name' },
    { site: 'タグ', id: '#ミホの時間' }
  ],

  // 目標のゲージ(2 件まで)。数字は手で直すか、StreamOverlay.setGoal(0, 850) で変える
  goals: [{ label: 'チャンネル登録', now: 820, max: 1000, unit: '人' }],

  // 下の帯の知らせ。8 秒ごとに入れ替わる
  ticker: [
    'はじめての方も気軽にコメントしてください',
    '次の配信は 木曜 21:00 から 歌の練習',
    '切り抜きは概要欄の決まりを読んでからどうぞ'
  ],

  game: { layout: 'frame' },  // 'frame' = ゲーム画面を枠に入れる(隠さない) / 'full' = ゲームを全画面にして小さな札だけ重ねる
  alerts: { seconds: 6 },     // 通知を出しておく秒数
  chat: { size: 24, avatars: true },  // コメントの文字の大きさ(px)と、アイコンを出すか
  scene: true,                // 待機・休憩・終了の背景の絵。false で透明(自分の動画や絵を下に敷くとき)
  motion: 'full'              // 'full' / 'calm'(動く物を半分に) / 'none'(止める)。重いときに下げる
};
