// さがす言葉の検査:動画や会話で人が打ちそうな言葉で、出るべきスキルが 1 位(複数なら上位)に出るか。使い方:node tools/search_test.mjs
// スキルを載せたら、そのスキルをさがす言葉を日英で 2 つ以上ここに足す。右が [] のものは「何も出ない」のが正しい
import { rank, searchTerms } from '../functions/_lib.js';
import fs from 'node:fs';
const api = await (await fetch('https://entame-skill.jp/api/skills?limit=500', { headers: { 'user-agent': 'entame-check' } })).json();
const rows = api.skills.map((r) => { let d = ''; try { d = (/description: ?(.*)/.exec(fs.readFileSync(new URL(`../skills/${r.name}/SKILL.md`, import.meta.url), 'utf8')) || [])[1] || ''; } catch (e) { /* 他の人のスキル */ } return { ...r, genres: JSON.stringify(r.genres), description: d }; });
const T = {
  'リズムゲーム': ['rhythm-lane-judge', 'rhythm-lane-chart'], '弾けるリズムゲーム': ['rhythm-lane-judge', 'rhythm-lane-chart'], '音ゲー': ['rhythm-lane-judge'], '音楽ゲームを作って': ['rhythm-lane-judge', 'rhythm-lane-chart'], 'rhythm game': ['rhythm-lane-judge'], '音ゲーの譜面': ['rhythm-lane-chart'],
  '歌詞動画を作りたい': ['lyric-motion'], 'リリックビデオ': ['lyric-motion'], 'make a lyric video': ['lyric-motion'], 'music video': ['lyric-motion'], '同人誌の入稿': ['doujin-nyuko'], '同人誌': ['doujin-nyuko'], 'doujinshi': ['doujin-nyuko'],
  'ホラーゲーム': ['ihen-loop'], '8番出口みたいなゲーム': ['ihen-loop'], 'create a horror game': ['ihen-loop'], '異変探しゲーム': ['ihen-loop', 'ihen-loop-catalog'], 'ガチャ': ['gacha-reveal', 'gacha-rates'], 'ガチャの演出': ['gacha-reveal'], 'gacha pull animation': ['gacha-reveal'], 'ガチャの確率': ['gacha-rates'],
  'VTuberのモデルを作る': ['live2d-style-rig', 'live2d-parts-split'], 'Live2D': ['live2d-style-rig', 'live2d-parts-split'], 'make a vtuber model': ['live2d-style-rig', 'live2d-parts-split'], 'ゆっくり解説の動画を作って': ['kakeai-kaisetsu'], '解説動画': ['kakeai-kaisetsu'], 'ずんだもんの動画': ['kakeai-kaisetsu'], 'explainer video': ['kakeai-kaisetsu'],
  'ノベルゲームの背景': ['japan-street-backdrop', 'japan-street-backdrop-novel', 'ihen-loop-arcade', 'japan-street-backdrop-sky'], 'visual novel': ['visual-novel-kit', 'japan-street-backdrop-novel'], '花札': ['koikoi-cards-holo', 'koikoi-cards-rules'], 'カードゲーム': ['koikoi-cards-holo', 'koikoi-cards-balance', 'koikoi-cards-rules'], 'hanafuda': ['koikoi-cards-holo', 'koikoi-cards-rules'],
  'アクリルスタンド': ['acrylic-stand-data'], 'アクスタを作りたい': ['acrylic-stand-data'], 'BGMを1時間にループ': ['bgm-loop'], '作業用BGM': ['bgm-loop'], 'lofi loop': ['bgm-loop'], '小説を文庫本にしたい': ['novel-to-bunko'], 'ラノベの表紙': ['novel-to-bunko'], 'light novel': ['novel-to-bunko'],
  'add subtitles to my video': ['jetcut-jimaku'], '動画に字幕を付けて': ['jetcut-jimaku', 'variety-telop'], 'ジェットカット': ['jetcut-jimaku'], '放置ゲーム': ['pixel-dig-idle'], 'idle game': ['pixel-dig-idle'], 'クリッカーゲーム': ['pixel-dig-idle'], 'キャラクターの三面図': ['settei-sheet'], 'character sheet': ['settei-sheet'], 'キャラの設定画': ['settei-sheet'],
  '曲を作る': ['kashi-to-song'], '歌を作って': ['kashi-to-song'], 'ボカロ曲': ['kashi-to-song'], '漫画を動かす': ['local-motion-comic'], 'motion comic': ['local-motion-comic'], '3Dアニメ': ['blender-3d-anime', 'anime-toon-field'], '口パク': ['cel-lipsync-blink'], 'lip sync': ['cel-lipsync-blink'], '編曲': ['melody-10-arrange'], 'three.js grass': ['anime-toon-field-grass'],
  'ノベルゲーム': ['visual-novel-kit'], 'ノベルゲームを作って': ['visual-novel-kit'], '乙女ゲーム': ['visual-novel-kit'], 'ギャルゲー': ['visual-novel-kit'], 'make a visual novel': ['visual-novel-kit'], 'dating sim': ['visual-novel-kit'], 'otome game': ['visual-novel-kit'],
  '弾幕ゲーム': ['danmaku-shooter'], 'シューティングゲームを作って': ['danmaku-shooter'], 'bullet hell': ['danmaku-shooter'], '弾幕シューティング': ['danmaku-shooter'],
  '配信画面': ['vtuber-stream-overlay'], 'OBSのオーバーレイ': ['vtuber-stream-overlay'], 'stream overlay': ['vtuber-stream-overlay'], '待機画面を作って': ['vtuber-stream-overlay'],
  '漫画を描いて': ['manga-page-maker'], 'コマ割り': ['manga-page-maker'], '4コマ漫画': ['manga-page-maker'], 'make a manga page': ['manga-page-maker'], 'webtoon': ['manga-page-maker'], '斬撃エフェクト': ['anime-attack-vfx'], '必殺技の演出': ['anime-attack-vfx'], 'slash effect': ['anime-attack-vfx'], 'anime vfx': ['anime-attack-vfx'],
  'AIっぽくないデザイン': ['japanese-web-design'], 'LPを作って': ['japanese-web-design'], '昭和レトロ': ['japanese-web-design'], 'landing page design': ['japanese-web-design'], 'japanese design': ['japanese-web-design'],
  'テロップ': ['variety-telop'], 'バラエティ風の字幕': ['variety-telop'], 'japanese tv captions': ['variety-telop'], 'telop': ['variety-telop'],
  '落ちものパズル': ['chain-puzzle-kit'], 'パズルゲームを作って': ['chain-puzzle-kit'], 'match-3 puzzle': ['chain-puzzle-kit'], '合体パズル': ['chain-puzzle-kit'], 'falling block puzzle': ['chain-puzzle-kit'],
  'ドット絵のキャラ': ['pixel-character-maker'], 'スプライトシートを作って': ['pixel-character-maker'], 'pixel art character': ['pixel-character-maker'], 'sprite sheet': ['pixel-character-maker'],
  'RPGを作って': ['jrpg-maker-kit'], 'ロールプレイングゲーム': ['jrpg-maker-kit'], 'jrpg': ['jrpg-maker-kit'], 'make an rpg': ['jrpg-maker-kit'],
  'ゲーム音楽': ['game-music-composer'], '8ビット風の曲': ['game-music-composer'], 'chiptune': ['game-music-composer'], 'game bgm': ['game-music-composer'],
  '確定申告': [], '経費精算': [], 'kubernetes deploy': [], 'slide deck': [], 'レシピ': [], 'tax return': [], '翻訳': [],
};
let ng = 0;
for (const [q, want] of Object.entries(T)) {
  const got = rank(rows, q).map((x) => x.name), ok = want.length ? want.includes(got[0]) && want.slice(0, 2).every((w) => got.slice(0, 5).includes(w)) : !got.length;
  if (!ok) { ng++; console.log('NG', q, '|', searchTerms(q).join(','), '| 出た:', got.slice(0, 5).join(', ') || '(0件)', '| ほしい:', want.join(', ') || '(0件)'); }
}
console.log(`${Object.keys(T).length - ng}/${Object.keys(T).length} 合格`); process.exit(ng ? 1 : 0);
