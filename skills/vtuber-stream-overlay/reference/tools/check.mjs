// 設定と型の点検(ブラウザなしで動く)。色のコントラスト、立ち絵とゲーム画面を隠す面積、設定の書き方を見る
// 使い方: node check.mjs [--theme yoi | --theme all]
import { createRequire } from 'node:module';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), '../overlay'), req = createRequire(import.meta.url), S = req(join(dir, 'core/shared.js'));
globalThis.window = globalThis; globalThis.OVERLAY_THEMES = {}; req(join(dir, 'config.js')); const cfg = globalThis.OVERLAY_CONFIG;
const i = process.argv.indexOf('--theme'), all = readdirSync(join(dir, 'themes')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)), list = i < 0 ? [cfg.theme] : process.argv[i + 1] === 'all' ? all : [process.argv[i + 1]];
let bad = 0; const ng = m => { bad++; console.log('  × ' + m); }, ok = m => console.log('  ○ ' + m), tell = (c, m) => c ? ok(m) : ng(m);
const area = r => r[2] * r[3], hit = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));

for (const id of list) {
  console.log(`\n[${id}] 文字の読みやすさ / contrast`);
  if (!existsSync(join(dir, 'themes', id + '.js'))) { ng(`型 ${id} がない。使えるもの: ${all.join(' ')}`); continue; }
  req(join(dir, 'themes', id + '.js')); let c; try { c = S.colors(OVERLAY_THEMES[id], cfg); } catch (e) { ng(e.message); continue; }
  for (const [n, fg, bg, need] of S.pairs(c)) { const v = S.contrast(fg, S.over(bg, '#808080')); tell(v >= need, `${v.toFixed(1).padStart(4)}(${need} 以上)${n}`); }
  const ch = Math.min(S.contrast(c.bubbleInk, c.bubble), S.contrast(c.bubbleName, c.bubble)), gauge = S.contrast(c.accent, c.track);
  tell(ch >= 4.5, `${ch.toFixed(1).padStart(4)}(4.5 以上)コメント欄 / chat`); tell(gauge >= 1.8, `${gauge.toFixed(1).padStart(4)}(1.8 以上)ゲージの中身と溝 / gauge`);
}

console.log('\n隠す面積 / covered area');
const L = S.LAYOUT, pct = (a, b) => (a / b * 100).toFixed(1) + '%', t = L.talk, f = L.full, scr = L.frame.game;
const sides = [[t.topic[0], t.topic[1], t.topic[2], 600], t.name, t.chat], face = [...sides, L.alert].reduce((s, r) => s + hit(r, t.face), 0), body = sides.reduce((s, r) => s + hit(r, t.avatar), 0);
tell(face === 0, `雑談:顔の場所に重なる札と通知 ${pct(face, area(t.face))}(0% にする)`); tell(body / area(t.avatar) < .05, `雑談:立ち絵の場所に重なる札 ${pct(body, area(t.avatar))}(5% 未満)`);
const fr = ['chat', 'avatar', 'name', 'topic', 'goals', 'ticker'].reduce((s, k) => s + hit(L.frame[k], scr), 0); tell(fr === 0, `ゲーム(枠):ゲーム画面を隠す札 ${pct(fr, area(scr))}(0% にする)。ゲームの大きさ ${scr[2]}x${scr[3]}`);
const cov = ['name', 'goals', 'ticker'].reduce((s, k) => s + area(f[k]), 0); tell(cov / area(f.game) < .08, `ゲーム(全画面):札が隠す面積 ${pct(cov, area(f.game))}(8% 未満)`);
ok(`通知が出ている ${cfg.alerts?.seconds || 6} 秒だけ、枠のゲーム画面の ${pct(hit(L.alert, scr), area(scr))}・全画面の ${pct(area(L.alert), area(f.game))} を隠す`);

console.log('\n設定 / config');
const wide = s => [...String(s || '')].reduce((a, ch) => a + (ch.charCodeAt(0) < 256 ? .55 : 1), 0), n = s => wide(s).toFixed(0);
tell(!!cfg.name && wide(cfg.name) <= 13, `名前 ${n(cfg.name)} 文字ぶん(13 まで。長いと小さくなる)`); tell(wide(cfg.title) <= 24, `配信の題 ${n(cfg.title)} 文字ぶん(24 まで)`);
const topic = String(cfg.topic || '').split('\n'); topic.forEach(l => tell(wide(l) <= 24, `話題の 1 行 ${n(l)} 文字ぶん(24 まで。12 を超えると折り返す)`)); tell(topic.length <= 3, '話題は 3 行まで');
tell(!cfg.start?.at || /^([01]?\d|2[0-3]):[0-5]\d$/.test(cfg.start.at) || !isNaN(new Date(cfg.start.at)), `開始の時刻「${cfg.start?.at || cfg.start?.minutes + ' 分'}」`);
tell((cfg.schedule || []).length <= 5 && (cfg.social || []).length <= 4 && (cfg.goals || []).length <= 2, '予定 5 件・SNS 4 件・目標 2 件まで'); (cfg.goals || []).forEach(g => tell(+g.max > 0 && +g.now >= 0, `目標「${g.label}」${g.now}/${g.max}`)); (cfg.ticker || []).forEach(x => tell(wide(x) <= 58, `知らせ ${n(x)} 文字ぶん(58 まで)`));

const r = k => S.chatInner(L[k].chat), at = q => `x ${q[0]}, y ${q[1]}, 幅 ${q[2]}, 高さ ${q[3]}`;
console.log(`\nOBS で置く場所 / positions in OBS\n  コメント欄  雑談 ${at(r('talk'))}\n              ゲーム(枠) ${at(r('frame'))}\n  ゲーム画面  ゲーム(枠) ${at(scr)}\n  立ち絵      雑談 ${at(t.avatar)}\n              ゲーム(枠) ${at(L.frame.avatar)}`);
console.log(bad ? `\n直す所 ${bad} / ${bad} problem(s)` : '\n問題なし / all good'); process.exitCode = bad ? 1 : 0;
