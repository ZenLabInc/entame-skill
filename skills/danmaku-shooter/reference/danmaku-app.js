/* danmaku-app.js — input (keys, touch), main loop, menus, replays. MIT.
 * 入力・毎フレームの進行・メニュー・リプレイ。計算(core)と絵(draw)と音(sound)をつなぐだけ。
 */
(function () {
  'use strict';
  const D = Danmaku, $ = s => document.querySelector(s), stage = DanmakuStages[document.body.dataset.stage || 'orizuru'];
  const store = { get(k, d) { try { const v = localStorage.getItem('danmaku.' + stage.id + '.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('danmaku.' + stage.id + '.' + k, JSON.stringify(v)); } catch (e) { /* 保存できない環境では記録なし */ } } };
  const Q = new URLSearchParams(location.search);
  const T = {
    ja: { easy: '宵', normal: '月', hard: '花', extreme: '嵐', easyS: 'やさしい', normalS: 'ふつう', hardS: 'むずかしい', extremeS: '極み', watch: 'AI の操縦を見る', practice: '練習', replay: 'リプレイを見る', again: 'もう一度', title: '題へ戻る', resume: '続ける', paused: 'ひと休み', over: '折鶴、墜つ', clear: '夜が明けた', bomb: '花火', slow: '低速', back: '戻る', best: '最高', watching: 'AI が操縦中', replaying: 'リプレイ', pick: '練習する舞を選ぶ', waves: '道中', plain: '通常', lang: 'English',
      keys: '<b>矢印</b> 移動  <b>Z</b> 撃つ  <b>X</b> 花火(弾消し)  <b>Shift</b> 低速  <b>P</b> 休む', touch: '指でなぞって移動(自動で撃つ)・2 本目の指で低速', tip: '当たるのは真ん中の赤い点だけ。弾の近くをかすめると得点。', stats: ['得点', 'かすり', '見切った舞', '落ちた数'], help: [['矢印', '移動'], ['Z', '撃つ'], ['X', '花火で弾消し'], ['Shift', '低速'], ['P', '休む']] },
    en: { easy: 'Dusk', normal: 'Moon', hard: 'Bloom', extreme: 'Storm', easyS: 'easy', normalS: 'normal', hardS: 'hard', extremeS: 'extreme', watch: 'Watch the AI fly', practice: 'Practice', replay: 'Watch replay', again: 'Fly again', title: 'Back to title', resume: 'Resume', paused: 'A short rest', over: 'The crane has fallen', clear: 'Daybreak', bomb: 'Bloom', slow: 'Slow', back: 'Back', best: 'Best', watching: 'AI is flying', replaying: 'Replay', pick: 'Choose a dance to practice', waves: 'Waves', plain: 'Opening', lang: '日本語',
      keys: '<b>Arrows</b> move  <b>Z</b> shoot  <b>X</b> bloom (clears bullets)  <b>Shift</b> slow  <b>P</b> pause', touch: 'Drag to move (shoots by itself). Second finger = slow.', tip: 'Only the red dot can be hit. Skim past bullets to score.', stats: ['Score', 'Graze', 'Dances captured', 'Crashes'], help: [['Arrows', 'move'], ['Z', 'shoot'], ['X', 'bloom'], ['Shift', 'slow'], ['P', 'pause']] },
  };
  let lang = Q.get('lang') || store.get('lang', (navigator.language || 'ja').startsWith('ja') ? 'ja' : 'en'); if (!T[lang]) lang = 'en';
  let level = store.get('level', 'normal'), mute = store.get('mute', false), mode = 'title', game, bot = null, reader = null, practice = null, lastRep = store.get('replay', null), acc = 0, prev = 0, speed = 1, endT = 0, song = null, bonusLabel = '';
  const snd = DanmakuSound.create(), canvas = $('#stage'), keys = new Set();
  const perf = { step: 0, draw: 0, frames: 0, worst: 0, slow: 0 };

  function newGame(o) { return D.createGame(Object.assign({ stage, difficulty: level, seed: Q.has('seed') ? +Q.get('seed') : (Math.random() * 4294967296) >>> 0 }, o)); }
  function showcase() {                      // 題の後ろで AI が飛んでいる
    const list = [[3, 3], [1, 2], [3, 2], [3, 1]], p = list[Math.floor(Math.random() * list.length)];
    game = newGame({ difficulty: 'hard', practice: { section: p[0], phase: p[1] }, immortalBoss: true, ghost: true }); bot = DanmakuBot.createBot(); view.game = game; view.hud = false;
  }
  game = newGame({}); const view = DanmakuDraw.createView(canvas, game); view.resize();

  function setMode(m) { mode = m; document.body.dataset.mode = m; if (m !== 'play') { ptr.clear(); drag.x = drag.y = 0; keys.clear(); } }
  function label() { const t = T[lang]; view.help = t.help; view.record = !bot && !reader; view.label = t[game.opt.difficulty] + '・' + t[game.opt.difficulty + 'S'] + bonusLabel; view.hi = store.get('hi.' + game.opt.difficulty, 0); }
  function begin(o) {                        // o: { level, practice, ai, replay }
    o = o || {}; snd.start(); snd.play('ui'); reader = null; bot = null; bonusLabel = ''; practice = o.practice || null;
    if (o.replay) { game = newGame({ difficulty: o.replay.difficulty, seed: o.replay.seed, practice: o.replay.practice }); reader = D.replayReader(o.replay); bonusLabel = ' / ' + T[lang].replaying; practice = o.replay.practice; }
    else { if (o.level) { level = o.level; store.set('level', level); } game = newGame({ practice }); if (o.ai) { bot = DanmakuBot.createBot({ bomb: true }); bonusLabel = ' / ' + T[lang].watching; } }
    view.game = game; view.hud = true; view.lang = lang; label(); acc = 0; endT = 0; song = null; setMode('play'); render();
  }
  function toTitle() { showcase(); setMode('title'); snd.music(null); render(); }
  function finish() {
    const human = !bot && !reader; if (human) { lastRep = game.replay(); store.set('replay', lastRep); if (!practice) store.set('hi.' + game.opt.difficulty, Math.max(store.get('hi.' + game.opt.difficulty, 0), game.score)); }
    snd.music(null); setMode('end'); render();
  }

  // ---------- input ----------
  const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', KeyZ: 'z', Space: 'z', KeyJ: 'z', KeyX: 'x', KeyK: 'x', ShiftLeft: 's', ShiftRight: 's' };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (mode === 'play' || mode === 'pause') { if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) { pause(mode === 'play'); e.preventDefault(); return; } if (e.code === 'KeyR' && mode === 'pause') { begin({ practice }); return; } }
    if (mode === 'play' && KEY[e.code]) { keys.add(KEY[e.code]); if (KEY[e.code] === 'x' && !e.repeat) bombReq = true; e.preventDefault(); }
    else if (mode === 'title' && (e.code === 'KeyZ')) begin({ level });
    else if (mode === 'end' && e.code === 'KeyZ' && endT > 60) begin({ practice });
    else if (e.code === 'Escape' && mode !== 'title') toTitle();
  });
  addEventListener('keyup', e => { if (KEY[e.code]) keys.delete(KEY[e.code]); });
  addEventListener('blur', () => { keys.clear(); if (mode === 'play' && !bot && !reader) pause(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(true); });
  const ptr = new Map(), drag = { x: 0, y: 0 }; let bombReq = false, slowBtn = false, touched = false;
  canvas.addEventListener('pointerdown', e => { if (mode !== 'play') return; ptr.set(e.pointerId, [e.clientX, e.clientY]); touched = true; document.body.classList.add('touch'); try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 合成イベントでは失敗してよい */ } e.preventDefault(); });
  canvas.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; if (p === ptr.values().next().value) { const slow = ptr.size > 1 || slowBtn, k = (slow ? 0.55 : 1.3) / view.field.k; drag.x += (e.clientX - p[0]) * k; drag.y += (e.clientY - p[1]) * k; } p[0] = e.clientX; p[1] = e.clientY; });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => ptr.delete(e.pointerId));
  if (matchMedia('(pointer: coarse)').matches) { touched = true; document.body.classList.add('touch'); }
  function readInput() {
    const focus = keys.has('s') || slowBtn || ptr.size > 1, m = D.moveFromKeys((keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0), focus);
    const len = Math.hypot(drag.x, drag.y), k = len > 11 ? 11 / len : 1, dx = drag.x * k, dy = drag.y * k; drag.x -= dx; drag.y -= dy; if (Math.abs(drag.x) > 90) drag.x = 0; if (Math.abs(drag.y) > 90) drag.y = 0;
    const b = bombReq; bombReq = false; return { mx: m.mx + dx, my: m.my + dy, focus, shoot: keys.has('z') || touched, bomb: b };
  }
  function pause(p) { setMode(p ? 'pause' : 'play'); snd.pause(p); prev = 0; render(); }
  function toggleMute() { mute = !mute; store.set('mute', mute); snd.volume(mute ? 0 : 0.7); render(); }

  // ---------- loop ----------
  function tick() {
    let i; if (reader) { i = reader.next(); if (!i) { finish(); return; } } else if (bot) i = bot.input(game); else i = readInput();
    const over = game.over; game.step(i); view.events(game.events);
    if (mode === 'title') { if (game.over) showcase(); return; }
    for (const e of game.events) snd.play(e.type);
    const want = game.boss ? 'boss' : 'stage'; if (want !== song && !game.over) { song = want; snd.music(want); }
    if (game.over && !over) endT = 0;
  }
  function frame(now) {
    requestAnimationFrame(frame); if (!prev) prev = now; let dt = Math.min(100, now - prev); prev = now;
    const a = performance.now(); let n = 0;
    if (mode === 'play' || mode === 'title') { acc += dt * speed; while (acc >= 1000 / 60 - 0.5 && n < 4 * Math.max(1, speed)) { acc -= 1000 / 60; n++; if (game.over && mode === 'play') { if (++endT > 100) { finish(); break; } continue; } tick(); if (mode !== 'play' && mode !== 'title') break; } if (acc > 200) acc = 0; } else if (mode === 'end') endT++;
    const b = performance.now(); if (mode !== 'pause') view.draw(); const c = performance.now();
    perf.step = perf.step * 0.95 + (b - a) * 0.05; perf.draw = perf.draw * 0.95 + (c - b) * 0.05; perf.frames++; perf.worst = Math.max(perf.worst, c - a);
    if (mode === 'play') { perf.slow = dt > 24 ? perf.slow + 1 : Math.max(0, perf.slow - 0.2); if (perf.slow > 90 && view.bs > 1.2) { view.sharp(1); perf.slow = -1e9; } }   // 遅い端末では細かさを下げる
  }

  // ---------- menus ----------
  const btn = (act, txt, cls, arg) => `<button data-act="${act}"${arg != null ? ` data-arg="${arg}"` : ''} class="${cls || ''}">${txt}</button>`;
  function render() {
    const t = T[lang], el = $('#menu'), ttl = stage.title; document.documentElement.lang = lang; document.title = ttl[lang]; $('#bomb').textContent = t.bomb; $('#slow').textContent = t.slow; $('#slow').setAttribute('aria-pressed', slowBtn); $('#mute').textContent = mute ? '♪ ×' : '♪'; $('#mute').setAttribute('aria-label', mute ? 'sound off' : 'sound on');
    const coarse = document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches;
    if (mode === 'title') el.innerHTML = `<div class="card title"><h1>${lang === 'ja' ? ttl.ja : ttl.en}</h1><p class="sub">${lang === 'ja' ? ttl.en : ttl.ja}</p><div class="levels">${Object.keys(D.DIFFICULTY).map(k => btn('play', `<b>${t[k]}</b><small>${t[k + 'S']}</small>`, k === level ? 'on' : '', k)).join('')}</div><div class="row">${btn('watch', t.watch)}${btn('practice', t.practice)}${lastRep ? btn('replay', t.replay) : ''}</div><p class="keys">${coarse ? t.touch : t.keys}</p><p class="tip">${t.tip}</p>${btn('lang', t.lang, 'plain')}</div>`;
    else if (mode === 'practice') { let h = ''; stage.sections.forEach((s, i) => { if (s.kind === 'boss') s.boss.phases.forEach((p, j) => { h += btn('drill', (p.name ? p.name[lang] : s.boss.name[lang] + ' / ' + t.plain), '', i + ',' + j); }); else h += btn('drill', t.waves + ' / ' + s.name[lang], '', i + ','); }); el.innerHTML = `<div class="card"><h2>${t.pick}</h2><p class="sub">${t[level]}・${t[level + 'S']}</p><div class="list">${h}</div>${btn('title', t.back, 'plain')}</div>`; }
    else if (mode === 'pause') el.innerHTML = `<div class="card"><h2>${t.paused}</h2><div class="col">${btn('resume', t.resume, 'on')}${btn('again', t.again)}${btn('title', t.title)}</div></div>`;
    else if (mode === 'end') { const v = [game.score.toLocaleString(), game.graze, game.captured, game.misses]; el.innerHTML = `<div class="card"><h2>${game.cleared ? t.clear : t.over}</h2><p class="sub">${view.label}</p><dl>${t.stats.map((s, i) => `<dt>${s}</dt><dd>${v[i]}</dd>`).join('')}</dl><div class="col">${btn('again', t.again, 'on')}${lastRep ? btn('replay', t.replay) : ''}${btn('title', t.title)}</div></div>`; }
    else el.innerHTML = '';
    el.hidden = mode === 'play';
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.act, v = b.dataset.arg;
    if (a === 'play') begin({ level: v }); else if (a === 'watch') begin({ ai: true }); else if (a === 'practice') { snd.start(); setMode('practice'); showcase(); mode = 'practice'; render(); }
    else if (a === 'drill') { const [s, p] = v.split(','); begin({ practice: p === '' ? { section: +s } : { section: +s, phase: +p } }); } else if (a === 'replay') begin({ replay: lastRep }); else if (a === 'again') { snd.pause(false); begin({ practice, ai: !!bot }); } else if (a === 'resume') pause(false);
    else if (a === 'title') { snd.pause(false); toTitle(); } else if (a === 'lang') { lang = lang === 'ja' ? 'en' : 'ja'; store.set('lang', lang); view.lang = lang; render(); }
    else if (b.id === 'bomb') bombReq = true; else if (b.id === 'slow') { slowBtn = !slowBtn; render(); } else if (b.id === 'pause') pause(mode === 'play'); else if (b.id === 'mute') { snd.start(); toggleMute(); } b.blur();
  });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => view.resize(), 80); });
  view.lang = lang; snd.volume(mute ? 0 : 0.7); toTitle(); requestAnimationFrame(frame);
  window.DanmakuApp = { get game() { return game; }, set speed(v) { speed = v; }, get mode() { return mode; }, get replay() { return lastRep; }, view, snd, perf, begin, toTitle, pause };   // 点検・改造用
})();
