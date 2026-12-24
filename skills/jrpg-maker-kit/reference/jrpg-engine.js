/* jrpg-engine.js — 画面・操作・音。データ(game-data.js)と決まり(jrpg-rules.js)を読んで、1 枚の canvas に JRPG を動かす。依存なし。
   Screen, input and sound. Runs a JRPG on one canvas from game-data.js + jrpg-rules.js. No dependencies. MIT
   使い方 / usage:  const game = JRPG.start(JRPG_DATA, { parent: document.getElementById('game') }); */
(function () {
  'use strict';
  const R = window.JRPGRules;
  const W = 320, H = 180, TS = 16, LH = 13;
  const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic UI","Meiryo",system-ui,sans-serif';
  const T = (ja, en) => ({ ja, en });
  /* 画面に出る決まり文句。data.text に同じ名前で書けば差し替わる / System strings. Override any of them in data.text */
  const SYS = {
    cmdAttack: T('たたかう', 'Attack'), cmdSkill: T('とくぎ', 'Skills'), cmdItem: T('どうぐ', 'Items'), cmdGuard: T('ぼうぎょ', 'Guard'), cmdEscape: T('にげる', 'Run'),
    appear: T('{e} が あらわれた!', '{e} appeared!'), appearMany: T('まものの むれが あらわれた!', 'A pack of monsters appeared!'),
    attack: T('{a} の こうげき!', '{a} attacks!'), useSkill: T('{a} の {s}!', '{a} uses {s}!'), useItem: T('{a} は {s} を つかった!', '{a} uses {s}!'),
    dmg: T('{t} に {n} の ダメージ!', '{t} takes {n} damage!'), crit: T('かいしんの いちげき! ', 'Critical hit! '), weak: T('じゃくてんを ついた! ', 'It hit a weakness! '), resist: T('あまり きいていない… ', 'Not very effective... '),
    miss: T('ミス! {t} に 当たらない!', 'Miss! {t} dodged!'), heal: T('{t} の HP が {n} 回復した!', '{t} recovers {n} HP!'), mp: T('{t} の MP が {n} 回復した!', '{t} recovers {n} MP!'),
    deadEnemy: T('{t} を たおした!', '{t} is defeated!'), deadAlly: T('{t} は たおれた…', '{t} has fallen...'), revive: T('{t} は 起き上がった!', '{t} is back up!'),
    stateOn: T('{t} は {s} に なった!', '{t}: {s}!'), stateOff: T('{t} の {s} が きえた', '{t}: {s} wore off'), cantact: T('{a} は {s} で 動けない!', '{a} cannot move ({s})!'),
    guard: T('{a} は 身を まもっている', '{a} is guarding'), escapeOk: T('うまく にげきれた!', 'Got away safely!'), escapeFail: T('にげられなかった!', 'Could not escape!'), escapeBlocked: T('この敵からは にげられない!', 'There is no running from this one!'),
    nomp: T('MP が たりない!', 'Not enough MP!'), noeffect: T('しかし 何も 起こらなかった', 'But nothing happened'), immune: T('{t} には きかなかった!', 'No effect on {t}!'), dot: T('{t} は {s} で {n} の ダメージ!', '{t} takes {n} from {s}!'),
    win: T('たたかいに 勝った!', 'Victory!'), reward: T('けいけんち {exp} と {gold}{g} を 手に入れた!', 'Gained {exp} EXP and {gold}{g}!'), drop: T('{i} を 手に入れた!', 'Found {i}!'),
    levelup: T('{a} は レベル {lv} に 上がった!', '{a} reached level {lv}!'), learn: T('{a} は {s} を おぼえた!', '{a} learned {s}!'), lose: T('ぜんめつ してしまった…', 'The party was wiped out...'),
    wake: T('…気がつくと {m} に いた。\nお金が 半分に なっていた。', '...You wake up in {m}.\nHalf your money is gone.'),
    got: T('{i} を 手に入れた!', 'Got {i}!'), gotN: T('{i} を {n} こ 手に入れた!', 'Got {i} x{n}!'), gotGold: T('{n}{g} を 手に入れた!', 'Got {n}{g}!'),
    empty: T('からっぽだ。', 'It is empty.'), locked: T('鉄の扉だ。かたく 閉まっている。\nカギが いるようだ。', 'An iron door, shut tight.\nIt seems to need a key.'), unlock: T('カギを 使って 扉を あけた!', 'You unlocked the door!'),
    joined: T('{a} が なかまに なった!', '{a} joined the party!'), yes: T('はい', 'Yes'), no: T('いいえ', 'No'),
    innAsk: T('ひとばん {n}{g} だよ。休んでいくかい?', 'One night is {n}{g}. Care to rest?'), innNo: T('また おいで。', 'Come again.'), innPoor: T('おや、お金が たりないね。', 'Oh, you are short on money.'), innDone: T('ゆっくり 休んだ。\nHP と MP が 回復した!(セーブしました)', 'You slept well.\nHP and MP restored! (Game saved)'),
    buy: T('かう', 'Buy'), sell: T('うる', 'Sell'), leave: T('やめる', 'Leave'), poor: T('お金が たりない!', 'Not enough money!'), bought: T('{i} を 買った!', 'Bought {i}!'), sold: T('{i} を 売った!', 'Sold {i}!'),
    equipNow: T('{a} に すぐ 装備する?', 'Equip it on {a} now?'), own: T('もっている数', 'Owned'), nothing: T('売れる物が ない', 'Nothing to sell'),
    mItem: T('どうぐ', 'Items'), mSkill: T('とくぎ', 'Skills'), mEquip: T('そうび', 'Equip'), mStatus: T('つよさ', 'Status'), mSave: T('セーブ', 'Save'), mOption: T('せってい', 'Options'),
    saved: T('セーブした!', 'Game saved!'), cantUse: T('いまは 使えない', 'Cannot use that now'), noItems: T('なにも 持っていない', 'You have nothing'), noSkills: T('使える とくぎが ない', 'No skills'),
    none: T('(なし)', '(none)'), remove: T('はずす', 'Remove'), optLang: T('ことば: 日本語', 'Language: English'), optSound: T('音: {v}', 'Sound: {v}'), on: T('あり', 'On'), off: T('なし', 'Off'), optTitle: T('タイトルへ', 'To title'),
    newGame: T('はじめから', 'New Game'), cont: T('つづきから', 'Continue'), help: T('やじるし:いどう  Z:けってい  X:メニュー', 'Arrows: move   Z: OK   X: menu'),
    lv: T('Lv', 'Lv'), atk: T('こうげき', 'ATK'), def: T('ぼうぎょ', 'DEF'), mag: T('まりょく', 'MAG'), spd: T('すばやさ', 'SPD'), next: T('つぎの レベルまで', 'To next level'),
    theEnd: T('おしまい', 'The End'), playTime: T('あそんだ時間', 'Play time'), battles: T('たたかった回数', 'Battles'), thanks: T('あそんでくれて ありがとう!', 'Thank you for playing!'), all: T('ぜんたい', 'All'),
    saveFail: T('セーブできなかった', 'Could not save')
  };

  function start(data, opts) {
    opts = opts || {};
    const PAL = data.palette.colors;
    let lang = opts.lang || (function () { try { return localStorage.getItem('jrpg:lang'); } catch (e) { return null; } })() || ((navigator.language || 'en').slice(0, 2) === 'ja' ? 'ja' : 'en');
    const sys = k => (data.text && data.text[k]) || SYS[k];
    const L = t => t == null ? '' : typeof t === 'string' ? (t[0] === '$' ? L(sys(t.slice(1))) : t) : (t[lang] != null ? t[lang] : (t.ja || t.en || ''));
    const fmt = (k, o) => L(sys(k)).replace(/\{(\w+)\}/g, (_, n) => n === 'g' ? L(data.meta.currency || 'G') : (o && o[n] != null ? o[n] : ''));
    const G = { state: null, mode: 'boot', busy: 0, ui: [], fade: 0, fadeColor: PAL['0'], flash: null, shake: 0, shakeAmp: 2, stop: 0, t: 0, speed: opts.speed || 1, map: null, mapId: null, objs: [], player: { x: 0, y: 0, px: 0, py: 0, dir: 'down', moving: false, prog: 0, step: 0 }, trail: [], sinceBattle: 0, battle: null, banner: null, wipe: 0, perf: { n: 0, sum: 0, max: 0 }, regions: [], musicId: null, ended: false };
    let rngSeed = (opts.seed || Date.now()) >>> 0; const rnd = R.makeRng(rngSeed);

    /* ================= 絵 / art ================= */
    function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
    const NPAL = {}; (function () {
      const n = data.palette.night || [0.45, 0.5, 0.7, 12, 18, 40], glow = data.palette.glow || '';
      for (const k in PAL) { if (glow.indexOf(k) >= 0) { NPAL[k] = PAL[k]; continue; } const c = hexRgb(PAL[k]); NPAL[k] = 'rgb(' + Math.round(c[0] * n[0] + n[3]) + ',' + Math.round(c[1] * n[1] + n[4]) + ',' + Math.round(c[2] * n[2] + n[5]) + ')'; }
    })();
    function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    function paint(rows, pal, remap) {
      const c = mk(rows[0].length, rows.length), x = c.getContext('2d');
      for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) { let ch = rows[j][i]; if (ch === '.') continue; if (remap) ch = remap[ch] != null ? remap[ch] : ch; if (ch === '.' || !pal[ch]) continue; x.fillStyle = pal[ch]; x.fillRect(i, j, 1, 1); }
      return c;
    }
    const artRows = a => Array.isArray(a) ? a : data.art[a];
    const cache = {};
    function tileImg(ch, night, frame) {
      const key = 't' + ch + (night ? 1 : 0) + (frame ? 1 : 0); if (cache[key]) return cache[key];
      const d = data.tiles[ch] || data.tiles[' '], pal = night ? NPAL : PAL, c = mk(TS, TS), x = c.getContext('2d');
      if (d.base) x.drawImage(paint(artRows(d.base), pal), 0, 0);
      x.drawImage(paint(frame && d.anim ? artRows(d.anim) : artRows(d.art), pal), 0, 0);
      return cache[key] = c;
    }
    function charRows(id, view, f) {
      const tp = data.charTemplate, c = data.chars[id] || {}; let rows = tp[view][f].slice();
      if (c.long && tp.long && tp.long[view]) for (const r in tp.long[view]) rows[r] = tp.long[view][r];
      if (c.hat && tp.hat) for (const r in tp.hat) rows[r] = tp.hat[r];
      return rows;
    }
    function charImg(id, dir, step, night) {
      const key = 'c' + id + dir + step + (night ? 1 : 0); if (cache[key]) return cache[key];
      const c = data.chars[id] || {}, view = dir === 'left' || dir === 'right' ? 'side' : dir, f = step % 2;
      const remap = { o: '0', e: '0', h: c.h || '2', s: c.s || 'e', c: c.c || 'b', C: c.C || c.c || 'a', p: c.p || '1', b: c.b || '2', w: c.w || '5', W: c.W || c.w || '4' };
      let img = paint(charRows(id, view, f), night ? NPAL : PAL, remap);
      if (dir === 'right' || (view !== 'side' && step === 3)) { const m = mk(TS, TS), x = m.getContext('2d'); x.translate(TS, 0); x.scale(-1, 1); x.drawImage(img, 0, 0); img = m; }
      return cache[key] = img;
    }
    function objImg(name, frame, night) {
      const fr = data.objects[name] || data.objects.sign, f = frame % fr.length, key = 'o' + name + f + (night ? 1 : 0);
      return cache[key] || (cache[key] = paint(fr[f], night ? NPAL : PAL));
    }
    function enemyImg(id) {                 // 形の一覧から敵の絵を作る(輪郭・陰影つき)/ rasterise enemy art from shapes
      const key = 'e' + id; if (cache[key]) return cache[key];
      const def = data.enemyArt[id], sc = def.scale || 1, w = Math.round(def.size[0] * sc) + 2, h = Math.round(def.size[1] * sc) + 2;
      let g = new Array(w * h).fill(null); const raw = new Uint8Array(w * h); let shading = true;
      const set = (x, y, c) => { x = Math.round(x) + 1; y = Math.round(y) + 1; if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return; g[y * w + x] = c; raw[y * w + x] = shading ? 0 : 1; };
      const shade = () => {
        const ramp = data.palette.ramp || {}, out = g.slice(), deep = w > 60 ? 2 : 1, at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? null : g[y * w + x];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const c = g[y * w + x]; if (c == null || raw[y * w + x] || !ramp[c]) continue;
          let dark = false; for (let k = 1; k <= deep; k++) if (at(x, y + k) == null || at(x + k, y) == null) dark = true;
          if (dark) out[y * w + x] = ramp[c][0]; else if (at(x, y - 1) == null || at(x - 1, y) == null) out[y * w + x] = ramp[c][1];
        }
        g = out; for (let i = 0; i < raw.length; i++) if (g[i] != null) raw[i] = 1;
      };
      for (const op of def.ops) {
        if (op === 'mirror') { for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) if (g[y * w + x] != null) { g[y * w + (w - 1 - x)] = g[y * w + x]; raw[y * w + (w - 1 - x)] = raw[y * w + x]; } continue; }
        if (op === 'shade') { shade(); shading = false; continue; }
        const k = op[0], a = op.slice(1, -1).map(v => v * sc), c = op[op.length - 1];
        if (k === 'e') { for (let y = Math.floor(a[1] - a[3]); y <= Math.ceil(a[1] + a[3]); y++) for (let x = Math.floor(a[0] - a[2]); x <= Math.ceil(a[0] + a[2]); x++) { const dx = (x - a[0]) / a[2], dy = (y - a[1]) / a[3]; if (dx * dx + dy * dy <= 1) set(x, y, c); } }
        else if (k === 'r') { for (let y = 0; y < Math.round(a[3]); y++) for (let x = 0; x < Math.round(a[2]); x++) set(Math.round(a[0]) + x, Math.round(a[1]) + y, c); }
        else if (k === 't') {
          const mnx = Math.floor(Math.min(a[0], a[2], a[4])), mxx = Math.ceil(Math.max(a[0], a[2], a[4])), mny = Math.floor(Math.min(a[1], a[3], a[5])), mxy = Math.ceil(Math.max(a[1], a[3], a[5]));
          const E = (x1, y1, x2, y2, x, y) => (x - x1) * (y2 - y1) - (y - y1) * (x2 - x1);
          for (let y = mny; y <= mxy; y++) for (let x = mnx; x <= mxx; x++) { const e1 = E(a[0], a[1], a[2], a[3], x, y), e2 = E(a[2], a[3], a[4], a[5], x, y), e3 = E(a[4], a[5], a[0], a[1], x, y); if ((e1 >= 0 && e2 >= 0 && e3 >= 0) || (e1 <= 0 && e2 <= 0 && e3 <= 0)) set(x, y, c); }
        }
        else if (k === 'l') { const n = Math.max(Math.abs(a[2] - a[0]), Math.abs(a[3] - a[1]), 1); for (let i = 0; i <= n; i++) set(a[0] + (a[2] - a[0]) * i / n, a[1] + (a[3] - a[1]) * i / n, c); }
        else if (k === 'p') set(a[0], a[1], c);
        else if (k === 'g') { const n = op[4], r = a[2]; for (let y = Math.floor(a[1] - r - 1); y <= Math.ceil(a[1] + r + 1); y++) for (let x = Math.floor(a[0] - r - 1); x <= Math.ceil(a[0] + r + 1); x++) { const d = Math.hypot(x - a[0], y - a[1]); if (d <= (Math.cos(Math.atan2(y - a[1], x - a[0]) * n) > 0 ? r : r * 0.8)) set(x, y, c); } }   // 歯車 ['g', cx, cy, 半径, 歯の数, 色] / gear
        else if (k === 'c') { const wd = Math.max(1, Math.round(a[6])), n = Math.ceil((Math.hypot(a[2] - a[0], a[3] - a[1]) + Math.hypot(a[4] - a[2], a[5] - a[3])) * 2 + 8); for (let i = 0; i <= n; i++) { const u = i / n, px = (1 - u) * (1 - u) * a[0] + 2 * u * (1 - u) * a[2] + u * u * a[4], py = (1 - u) * (1 - u) * a[1] + 2 * u * (1 - u) * a[3] + u * u * a[5]; for (let dy = 0; dy < wd; dy++) for (let dx = 0; dx < wd; dx++) set(px - (wd - 1) / 2 + dx, py - (wd - 1) / 2 + dy, c); } }   // 曲線 ['c', x1, y1, 曲げる点 x, y, x2, y2, 太さ, 色] / curve
      }
      if (shading) shade();
      const cv = mk(w, h), x = cv.getContext('2d'), white = mk(w, h), wx = white.getContext('2d');
      for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
        let c = g[y * w + i];
        if (c == null) { const nb = (i > 0 && g[y * w + i - 1] != null) || (i < w - 1 && g[y * w + i + 1] != null) || (y > 0 && g[(y - 1) * w + i] != null) || (y < h - 1 && g[(y + 1) * w + i] != null); if (!nb) continue; c = '0'; }
        x.fillStyle = PAL[c]; x.fillRect(i, y, 1, 1); wx.fillStyle = PAL['5']; wx.fillRect(i, y, 1, 1);
      }
      return cache[key] = { cv, white, w, h, def, sc };
    }
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    function backImg(id) {                  // 戦闘の背景(色の帯をドットの網で混ぜる)/ battle backdrop with ordered dithering
      const key = 'b' + id; if (cache[key]) return cache[key];
      const b = data.backs[id] || data.backs[Object.keys(data.backs)[0]], c = mk(W, H), x = c.getContext('2d'), r = R.makeRng(id.length * 7919 + 13), px = (i, j, col) => { x.fillStyle = PAL[col]; x.fillRect(i, j, 1, 1); };
      const hor = b.type === 'cave' ? 84 : 92;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        if (j < hor) { const t = j / hor; px(i, j, t * 1.25 - 0.1 > (BAYER[(j % 4) * 4 + i % 4] + 0.5) / 16 ? b.sky[1] : b.sky[0]); }
        else { const t = (j - hor) / (H - hor); px(i, j, t * 1.6 > (BAYER[(j % 4) * 4 + i % 4] + 0.5) / 16 ? b.ground[0] : b.ground[1]); }
      }
      if (b.stars) for (let k = 0; k < 46; k++) { const sx = Math.floor(r() * W), sy = Math.floor(r() * (hor - 24)); px(sx, sy, r() < 0.3 ? '5' : 'g'); if (r() < 0.12) { px(sx + 1, sy, 'g'); px(sx, sy + 1, 'g'); px(sx - 1, sy, 'g'); px(sx, sy - 1, 'g'); } }
      if (b.glow) for (let j = 0; j < hor + 20; j++) for (let i = 0; i < W; i++) { const d = Math.hypot((i - W / 2) / 1.5, j - 62) / 58; if (d < 1 && (1 - d) * 0.8 > (BAYER[(j % 4) * 4 + i % 4] + 0.5) / 16) px(i, j, b.glow); }
      if (b.type === 'cave') {
        for (let k = 0; k < 15; k++) { const cx = Math.floor(r() * W), hh = 8 + Math.floor(r() * 30), ww = 4 + Math.floor(r() * 9); for (let j = 0; j < hh; j++) { const half = Math.ceil(ww * (1 - j / hh)); x.fillStyle = PAL[j < 3 ? b.sky[0] : b.far]; x.fillRect(cx - half, j, half * 2, 1); x.fillStyle = PAL[b.sky[0]]; x.fillRect(cx + half - 2, j, 2, 1); } }
        for (let k = 0; k < 9; k++) { const cx = Math.floor(r() * W), ww = 10 + Math.floor(r() * 22), hh = 4 + Math.floor(r() * 9); for (let j = 0; j < hh; j++) { const half = Math.ceil(ww / 2 * Math.sqrt((j + 1) / hh)); x.fillStyle = PAL[b.far]; x.fillRect(cx - half, hor - hh + j, half * 2, 1); } x.fillStyle = PAL[b.ground[1]]; x.fillRect(cx - ww / 4, hor - hh, ww / 3, 1); }
        for (let k = 0; k < 70; k++) px(Math.floor(r() * W), hor + 2 + Math.floor(r() * (H - hor - 2)), r() < 0.5 ? b.sky[0] : 'f');
      } else {
        for (let i = 0; i < W; i++) { const hh = Math.round(13 + 8 * Math.sin(i / 37 + 1) + 5 * Math.sin(i / 13)); x.fillStyle = PAL[b.far]; x.fillRect(i, hor - hh, 1, hh); x.fillStyle = PAL[b.sky[0]]; x.fillRect(i, hor - hh, 1, 1); }
        for (let k = 0; k < 90; k++) { const gx = Math.floor(r() * W), gy = hor + 3 + Math.floor(r() * (H - hor - 4)); px(gx, gy, '8'); px(gx + 1, gy - 1, '8'); if (r() < 0.2) px(gx - 1, gy - 1, '9'); }
      }
      return cache[key] = c;
    }

    /* ================= 見た目の追加 / optional look =================
       data.look・backs の type:'layers'・ambience・tiles の light・groups の enter / death。どれも書かなければ前と同じ画面になる。
       All of this is opt-in: without data.look, layered backs, ambience, tile lights or group enter/death the game looks exactly as before. */
    const LOOK = data.look || {}, LB = LOOK.battle || null, STAGE = !!(LB && LB.layout === 'stage');
    const JU = LB && LB.juice !== false ? Object.assign({ hitStop: 80, shake: 5, numbers: true, burst: ['spark'], colors: '5hc' }, typeof LB.juice === 'object' ? LB.juice : {}) : null;
    const vrng = R.makeRng(4321);          // 見た目だけに使う乱数(遊びの乱数を動かさない)/ visual-only RNG
    const hsh = i => { const v = Math.sin(i * 127.1 + 3.3) * 43758.5; return v - Math.floor(v); };
    const wrapN = (v, m) => ((v % m) + m) % m;
    function rgba(col, a) { const c = hexRgb(PAL[col] || col); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)) + ')'; }
    function glowAt(x, y, r, col, a) {      // やわらかい光(加算)/ soft additive glow
      if (a <= 0 || r <= 0) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.5, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0));
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
    }
    function bubbleAt(x, y, r, col) {       // あわ(ドットの輪と小さな照り)/ a pixel bubble: ring plus a small highlight
      const R0 = Math.max(1, Math.round(r)), key = 'u' + R0 + col; let im = cache[key];
      if (!im) { im = cache[key] = mk(R0 * 2 + 3, R0 * 2 + 3); const g = im.getContext('2d'); g.fillStyle = PAL[col] || col; for (let j = -R0 - 1; j <= R0 + 1; j++) for (let i = -R0 - 1; i <= R0 + 1; i++) { const d = Math.hypot(i, j); if (Math.abs(d - R0) < 0.5 || (R0 >= 3 && i === -Math.round(R0 * 0.45) && j === -Math.round(R0 * 0.45))) g.fillRect(i + R0 + 1, j + R0 + 1, 1, 1); } }
      ctx.drawImage(im, Math.round(x) - R0 - 1, Math.round(y) - R0 - 1);
    }
    /* ambience の選び方:そのまま / { day, night }(地図の night の条件で切り替え)/ [[条件, 中身], …](最初に当てはまったもの) */
    function pickAmb(a, night) { if (!a) return null; if (Array.isArray(a)) { for (const p of a) if (p[0] == null || R.cond(G.state, p[0])) return p[1]; return null; } if (a.day || a.night) return a[night ? 'night' : 'day'] || null; return a; }
    function drawAmbience(a, phase, cam) {
      if (!a) return; const t = a.still ? 3.7 : G.t, cx = cam ? cam.x : 0, cy = cam ? cam.y : 0;
      if (phase === 'back') {
        if (a.tint) { ctx.globalAlpha = a.tint[1]; ctx.fillStyle = PAL[a.tint[0]]; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
        if (a.caustics) {                    // 水底にゆれる光の網 / wavering light on the floor
          const c = a.caustics, n = c.n || 16, top = c.top || 0; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(c.color || 'c', c.alpha || 0.1); ctx.lineWidth = 1; ctx.lineCap = 'round';
          for (let i = 0; i < n; i++) { const x0 = wrapN(hsh(i) * (W + 80) - cx, W + 80) - 40, y0 = top + wrapN(hsh(i + 40) * (H - top) - cy, H - top); ctx.beginPath(); for (let k = 0; k <= 8; k++) { const px = x0 + k * 5, py = y0 + Math.sin(k * 0.9 + t * 1.4 + i) * 2.2 + Math.sin(k * 0.4 + t * 0.9 + i * 2) * 1.5; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke(); }
          ctx.globalCompositeOperation = 'source-over';
        }
        if (a.rays) {                        // 上からの光の筋 / light shafts from above
          const r = a.rays, n = r.n || 5; ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < n; i++) {
            const len = (r.len || 0.85) * H * (0.65 + hsh(i + 5) * 0.5), slant = (r.slant == null ? 0.3 : r.slant) * len, w = (r.width || 14) * (0.5 + hsh(i + 9) * 1.3);
            const bx = (hsh(i) * 1.15 - 0.02) * W + slant * 0.6 + Math.sin(t * 0.3 + i * 2.1) * 9 * (r.sway == null ? 1 : r.sway) - cx * 0.25, al = (r.alpha || 0.15) * (0.55 + 0.45 * Math.sin(t * 0.6 + i * 1.7));
            const g = ctx.createLinearGradient(0, 0, 0, len); g.addColorStop(0, rgba(r.color || '5', al)); g.addColorStop(0.6, rgba(r.color || '5', al * 0.45)); g.addColorStop(1, rgba(r.color || '5', 0)); ctx.fillStyle = g;
            ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(bx + w, 0); ctx.lineTo(bx + w * 1.9 - slant, len); ctx.lineTo(bx - w * 0.9 - slant, len); ctx.closePath(); ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
        }
      } else {
        for (const m of [].concat(a.motes || [])) {   // 漂う粒:bubble あわ(のぼる)・dust ちり・snow(ふる)・ember(のぼる)
          const n = m.n || 20, up = m.kind === 'bubble' || m.kind === 'ember', sp = m.speed == null ? 1 : m.speed; ctx.fillStyle = PAL[m.color || '5'];
          for (let i = 0; i < n; i++) {
            const k = i * 7 + (m.seed || 0), v = (4 + hsh(k + 1) * 9) * sp, s = 1 + Math.floor(hsh(k + 3) * (m.size || 2));
            const x = Math.round(wrapN(hsh(k) * (W + 20) + Math.sin(t * 0.7 + i) * 4 - cx * 0.6, W + 20) - 10), y = Math.round(wrapN(hsh(k + 2) * (H + 20) + (up ? -1 : 1) * t * v - cy * 0.6, H + 20) - 10);
            ctx.globalAlpha = (m.alpha || 0.6) * (0.35 + 0.65 * hsh(k + 4));
            if (m.kind === 'bubble' && s >= 2) bubbleAt(x, y, s * 0.9 + 0.4, m.color || '5');
            else ctx.fillRect(x, y, s > 2 ? 2 : 1, s > 2 ? 2 : 1);
          }
          ctx.globalAlpha = 1;
        }
        if (a.vignette) { const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62); g.addColorStop(0, rgba('0', 0)); g.addColorStop(1, rgba(a.vignetteColor || '0', a.vignette)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      }
    }
    /* 奥行きのある戦闘の背景(type: 'layers')。影絵の層を奥から重ね、ゆっくり左右にずらす / layered battle backdrop with parallax */
    function layerImg(id, li) {
      const key = 'L' + id + li; if (cache[key]) return cache[key];
      const b = data.backs[id], ly = b.layers[li], fy = (b.floor && b.floor.y) || 120, c = mk(W + 48, H), x = c.getContext('2d'), base = ly.base != null ? ly.base : fy + 6;
      x.translate(24, 0); x.fillStyle = PAL[ly.color];
      for (const s of ly.shapes || []) {
        const k = s[0], tx = s[1], w = s[2], h = s[3];
        if (k === 'hill') { for (let i = -24; i < W + 24; i++) { const hh = s[1] + s[2] * Math.sin(i / s[3] + (s[4] || 0)) + s[2] * 0.4 * Math.sin(i / (s[3] * 0.31) + (s[4] || 0) * 3); x.fillRect(i, Math.round(base - hh), 1, H); } }
        else if (k === 'rock') { for (let i = -w / 2; i <= w / 2; i++) { const u = i / (w / 2), hh = h * Math.sqrt(Math.max(0, 1 - u * u)) * (0.82 + 0.18 * Math.sin(i * 0.9 + tx)); x.fillRect(Math.round(tx + i), Math.round(base - hh), 1, H); } }
        else if (k === 'tower') {
          x.fillRect(Math.round(tx - w / 2), Math.round(base - h), w, H); const rh = Math.round(w * 0.9);
          for (let j = 0; j < rh; j++) { const hw = Math.ceil((w / 2 + 2) * (1 - j / rh)); x.fillRect(tx - hw, Math.round(base - h - j - 1), hw * 2, 1); }
          x.fillRect(tx - 1, Math.round(base - h - rh - 7), 2, 8); x.fillRect(Math.round(tx - w / 2 - 2), Math.round(base - h), w + 4, 2); x.fillRect(Math.round(tx - w / 2 - 1), Math.round(base - h * 0.45), w + 2, 2);
          if (ly.lit) { x.fillStyle = PAL[ly.lit]; for (let q = 0; q < 6; q++) if (hsh(tx + q) < 0.55) x.fillRect(Math.round(tx - w / 2 + 2 + Math.floor(hsh(tx + q + 9) * (w - 5))), Math.round(base - h * 0.4 + q * Math.max(4, Math.floor(h / 12))), 2, 3);
            if (s[4] === 'clock') { const r = w * 0.3, cyy = base - h + w * 0.42; for (let a = 0; a < 40; a++) x.fillRect(Math.round(tx + Math.cos(a / 40 * 6.283) * r), Math.round(cyy + Math.sin(a / 40 * 6.283) * r), 1, 1); x.fillRect(tx, Math.round(cyy - r * 0.7), 1, Math.round(r * 0.7)); x.fillRect(tx, Math.round(cyy), Math.round(r * 0.5), 1); }
            x.fillStyle = PAL[ly.color]; }
        }
        else if (k === 'pillar') { x.fillRect(Math.round(tx - w / 2), Math.round(base - h), w, H); x.fillRect(Math.round(tx - w / 2 - 2), Math.round(base - h), w + 4, 3); x.fillRect(Math.round(tx - w / 2), Math.round(base - h - 3 - (tx % 4)), Math.round(w * 0.6), 4); }
        else if (k === 'arch') { const pw = Math.max(3, Math.round(w * 0.16)); x.fillRect(Math.round(tx - w / 2), Math.round(base - h), pw, H); x.fillRect(Math.round(tx + w / 2 - pw), Math.round(base - h), pw, H); for (let i = -w / 2; i <= w / 2; i++) { const u = i / (w / 2); x.fillRect(Math.round(tx + i), Math.round(base - h - (w / 3) * Math.sqrt(Math.max(0, 1 - u * u))), 1, Math.max(3, Math.round(w * 0.12))); } }
      }
      if (ly.rim) { const im = x.getImageData(0, 0, c.width, H), d = im.data, rc = hexRgb(PAL[ly.rim]); for (let i = 0; i < c.width; i++) for (let j = 0; j < H; j++) { const o = (j * c.width + i) * 4; if (d[o + 3]) { d[o] = rc[0]; d[o + 1] = rc[1]; d[o + 2] = rc[2]; break; } } x.putImageData(im, 0, 0); }
      return cache[key] = c;
    }
    function drawLayer(id, li, t) {
      const b = data.backs[id], ly = b.layers[li], d = ly.depth == null ? 0.5 : ly.depth, ox = Math.round(Math.sin(G.t * 0.13 + 1) * d * 14), fy = (b.floor && b.floor.y) || 120, base = ly.base != null ? ly.base : fy + 6;
      if (ly.alpha != null) ctx.globalAlpha = ly.alpha; ctx.drawImage(layerImg(id, li), ox - 24, 0); ctx.fillStyle = PAL[ly.color];
      for (const s of ly.shapes || []) {
        if (s[0] === 'kelp') {               // ゆれる海藻・草 ['kelp', x, 高さ, 太さ] / swaying stalk
          const h = s[2], w0 = s[3] || 3;
          for (let j = 0; j < h; j++) { const u = j / h, sx = Math.round(s[1] + ox + Math.sin(t * 1.1 + j * 0.09 + s[1]) * 6 * u + Math.sin(j * 0.22 + s[1]) * 2), ww = Math.max(1, Math.round(w0 * (1 - u * 0.6))); ctx.fillRect(sx, base - j, ww, 1); if (j % 7 === 3 && j < h - 4) ctx.fillRect(sx + (((j / 7) | 0) % 2 ? ww : -4), base - j - 1, 4, 2); }
        } else if (s[0] === 'gear') {        // 回る歯車 ['gear', x, y, 半径, 歯の数, 速さ] / turning cog
          const r = s[3], n = s[4] || 10, a0 = t * (s[5] == null ? 0.2 : s[5]); ctx.beginPath();
          for (let q = 0; q < n * 4; q++) { const a = a0 + q / (n * 4) * 6.2832, rr = (q % 4 < 2) ? r : r * 0.82; ctx.lineTo(s[1] + ox + Math.cos(a) * rr, s[2] + Math.sin(a) * rr); }
          ctx.closePath(); ctx.moveTo(s[1] + ox + r * 0.3, s[2]); ctx.arc(s[1] + ox, s[2], r * 0.3, 0, 6.2832, true); ctx.fill('evenodd');
        }
      }
      ctx.globalAlpha = 1;
    }
    function drawBack(id, front) {
      const b = data.backs[id] || data.backs[Object.keys(data.backs)[0]];
      if (b.type !== 'layers') { if (!front) ctx.drawImage(backImg(id), 0, 0); return; }
      const amb = pickAmb(b.ambience), t = amb && amb.still ? 3.7 : G.t, fy = (b.floor && b.floor.y) || 120, L2 = b.layers || [];
      if (!front) {
        const g = ctx.createLinearGradient(0, 0, 0, fy); b.sky.forEach((c, i) => g.addColorStop(i / Math.max(1, b.sky.length - 1), PAL[c])); ctx.fillStyle = g; ctx.fillRect(0, 0, W, fy + 1);
        if (b.sun) glowAt(b.sun[0], b.sun[1], b.sun[2], b.sun[3] || '5', (b.sun[4] || 0.3) * (amb && amb.still ? 0.5 : 1));
        L2.forEach((ly, i) => { if ((ly.depth == null ? 0.5 : ly.depth) < 0.8 && !ly.onFloor) drawLayer(id, i, t); });
        const f = b.floor || {}, fc = f.colors || ['1', '0'], fg = ctx.createLinearGradient(0, fy, 0, H); fc.forEach((c, i) => fg.addColorStop(i / Math.max(1, fc.length - 1), PAL[c])); ctx.fillStyle = fg; ctx.fillRect(0, fy, W, H - fy);
        if (f.edge) { ctx.fillStyle = PAL[f.edge]; ctx.globalAlpha = 0.5; ctx.fillRect(0, fy, W, 1); ctx.globalAlpha = 1; }
        if (f.speck) { ctx.fillStyle = PAL[f.speck]; for (let i = 0; i < 70; i++) { const u = hsh(i + 300); ctx.globalAlpha = 0.25 + 0.5 * u; ctx.fillRect(Math.round(hsh(i + 100) * W), Math.round(fy + 2 + u * u * (H - fy - 3)), u > 0.6 ? 2 : 1, 1); } ctx.globalAlpha = 1; }
        L2.forEach((ly, i) => { if ((ly.depth == null ? 0.5 : ly.depth) < 0.8 && ly.onFloor) drawLayer(id, i, t); });
        drawAmbience(amb, 'back', null);
      } else { L2.forEach((ly, i) => { if ((ly.depth == null ? 0.5 : ly.depth) >= 0.8) drawLayer(id, i, t); }); drawAmbience(amb, 'front', null); }
    }
    /* 歩く絵を 2 倍にする(EPX。ドットの角をなめらかにつなぐので、敵の絵と粒の大きさがそろう)/ 2x character sprites with EPX */
    function bigChar(id, dir, step) {
      const key = 'B' + id + dir + step; if (cache[key]) return cache[key];
      const src = charImg(id, dir, step, false), sx = src.getContext('2d').getImageData(0, 0, TS, TS), sd = new Uint32Array(sx.data.buffer), o = mk(TS * 2, TS * 2), ox = o.getContext('2d'), im = ox.createImageData(TS * 2, TS * 2), od = new Uint32Array(im.data.buffer);
      const at = (x, y) => (x < 0 || y < 0 || x >= TS || y >= TS) ? 0 : sd[y * TS + x];
      for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
        const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1); let p1 = P, p2 = P, p3 = P, p4 = P;
        if (C === A && C !== D && A !== B) p1 = A; if (A === B && A !== C && B !== D) p2 = B; if (D === C && D !== B && C !== A) p3 = C; if (B === D && B !== A && D !== C) p4 = D;
        od[(y * 2) * TS * 2 + x * 2] = p1; od[(y * 2) * TS * 2 + x * 2 + 1] = p2; od[(y * 2 + 1) * TS * 2 + x * 2] = p3; od[(y * 2 + 1) * TS * 2 + x * 2 + 1] = p4;
      }
      ox.putImageData(im, 0, 0); const wh = mk(TS * 2, TS * 2), wx = wh.getContext('2d'); wx.drawImage(o, 0, 0); wx.globalCompositeOperation = 'source-in'; wx.fillStyle = PAL['5']; wx.fillRect(0, 0, TS * 2, TS * 2);
      return cache[key] = { cv: o, white: wh };
    }
    function darkOf(img) { if (img.dark) return img.dark; const c = mk(img.w, img.h), x = c.getContext('2d'); x.drawImage(img.cv, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = PAL['0']; x.fillRect(0, 0, img.w, img.h); return img.dark = c; }
    function cogImg(r, col) {               // 飛び散る小さな歯車 / tiny cog particle
      const key = 'g' + r + col; if (cache[key]) return cache[key]; const out = [];
      for (let f = 0; f < 2; f++) { const c = mk(r * 2 + 1, r * 2 + 1), x = c.getContext('2d'); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j), a = Math.atan2(j, i) + f * 0.4, tooth = Math.cos(a * 6) > 0 ? r + 0.3 : r - 1.2; if (d <= tooth && d > r * 0.3) { x.fillStyle = PAL[d > r - 1.4 ? (data.palette.ramp && data.palette.ramp[col] ? data.palette.ramp[col][0] : col) : col]; x.fillRect(i + r, j + r, 1, 1); } } out.push(c); }
      return cache[key] = out;
    }

    /* ================= 音 / audio ================= */
    const AU = { ctx: null, master: null, mg: null, on: opts.sound !== false, timer: null, noise: null, want: null };
    function auInit() {
      if (AU.ctx || opts.noAudio) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try {
        AU.ctx = new AC(); AU.master = AU.ctx.createGain(); AU.master.gain.value = AU.on ? (opts.volume || 0.55) : 0; AU.master.connect(AU.ctx.destination);
        const n = AU.ctx.createBuffer(1, AU.ctx.sampleRate, AU.ctx.sampleRate), d = n.getChannelData(0), r = R.makeRng(99); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; AU.noise = n;
        if (AU.want) { const w = AU.want; AU.want = null; G.musicId = null; music(w); }
      } catch (e) { AU.ctx = null; }
    }
    const SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
    function parseVoice(str) {
      const out = [];
      for (const tk of String(str).split(/\s+/)) {
        if (!tk || tk === '|') continue; const m = /^(?:([a-g])([#b]?)(\d)|(-)|([ksh]))(?::(\d+(?:\.\d+)?))?$/.exec(tk); if (!m) continue;
        const len = m[6] ? +m[6] : 1;
        if (m[1]) out.push({ f: 440 * Math.pow(2, (SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] - 4) * 12 - 9) / 12), len });
        else out.push({ d: m[5] || null, len });
      }
      return out;
    }
    function tone(wave, f0, f1, t0, dur, vol, dest) {
      const c = AU.ctx; if (!c) return; const g = c.createGain(); g.connect(dest || AU.master);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.006); g.gain.setValueAtTime(vol, t0 + Math.max(0.006, dur * 0.55)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      if (wave === 'noise') {
        const s = c.createBufferSource(); s.buffer = AU.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 0.8;
        fl.frequency.setValueAtTime(Math.max(40, f0), t0); fl.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur); s.connect(fl); fl.connect(g); s.start(t0); s.stop(t0 + dur + 0.02);
      } else {
        const o = c.createOscillator(); o.type = wave; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur); o.connect(g); o.start(t0); o.stop(t0 + dur + 0.02);
      }
    }
    function sfx(id) { if (!AU.ctx || !AU.on) return; const s = data.sfx[id]; if (!s) return; const t = AU.ctx.currentTime + 0.005; for (const p of s) tone(p[0], p[1], p[2], t + p[3], p[4], p[5]); }
    function music(id) {
      if (id === G.musicId) return; G.musicId = id || null;
      if (!AU.ctx) { AU.want = id; return; }
      if (AU.timer) { clearInterval(AU.timer); AU.timer = null; }
      if (AU.mg) { const old = AU.mg; try { old.gain.setTargetAtTime(0, AU.ctx.currentTime, 0.04); } catch (e) { } setTimeout(() => { try { old.disconnect(); } catch (e) { } }, 300); AU.mg = null; }
      const tr = id && data.music[id]; if (!tr) return;
      const mg = AU.mg = AU.ctx.createGain(); mg.gain.value = 1; mg.connect(AU.master);
      const step = 60 / tr.bpm * (tr.step || 0.5), voices = tr.voices.map(v => ({ v, n: parseVoice(v.notes), i: 0, t: 0 }));
      if (tr.drums) voices.push({ v: { drum: true }, n: parseVoice(tr.drums), i: 0, t: 0 });
      const t0 = AU.ctx.currentTime + 0.06;
      const pump = () => {
        if (AU.mg !== mg) return; const now = AU.ctx.currentTime;
        for (const vo of voices) {
          while (vo.t * step + t0 < now + 0.25) {
            if (vo.i >= vo.n.length) { if (tr.loop === false) break; vo.i = 0; }
            const n = vo.n[vo.i++], at = t0 + vo.t * step, dur = n.len * step; vo.t += n.len;
            if (at < now - 0.05) continue;
            if (vo.v.drum) { if (n.d === 'k') tone('sine', 130, 40, at, 0.13, 0.5, mg); else if (n.d === 's') tone('noise', 2200, 1400, at, 0.1, 0.22, mg); else if (n.d === 'h') tone('noise', 8000, 7000, at, 0.035, 0.09, mg); }
            else if (n.f) tone(vo.v.wave || 'square', n.f, n.f, at, Math.max(0.05, dur * 0.94), vo.v.vol || 0.15, mg);
          }
        }
      };
      pump(); AU.timer = setInterval(pump, 80);
    }
    function setSound(on) { AU.on = on; if (AU.master) AU.master.gain.value = on ? (opts.volume || 0.55) : 0; }

    /* ================= 画面と操作 / canvas and input ================= */
    const parent = opts.parent || document.body;
    const root = document.createElement('div'); root.className = 'jrpg-root';
    const css = document.createElement('style');
    css.textContent = '.jrpg-root{position:relative;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:' + PAL['0'] + ';overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}' +
      '.jrpg-root canvas{display:block;image-rendering:pixelated;max-width:100%;outline:none}' +
      '.jrpg-pad{display:none;width:100%;justify-content:space-between;align-items:center;box-sizing:border-box;padding:10px 14px;gap:8px}' +
      '.jrpg-touch .jrpg-pad{display:flex}' +
      '.jrpg-dpad{position:relative;width:132px;height:132px;flex:none}.jrpg-dpad button{position:absolute;width:44px;height:44px}' +
      '.jrpg-pad button{font:bold 15px ' + FONT + ';color:' + PAL['5'] + ';background:' + PAL['a'] + ';border:2px solid ' + PAL['5'] + ';border-radius:8px;box-shadow:0 3px 0 ' + PAL['0'] + ';padding:0;touch-action:none}' +
      '.jrpg-pad button.on{background:' + PAL['b'] + ';transform:translateY(2px);box-shadow:0 1px 0 ' + PAL['0'] + '}' +
      '.jrpg-ab{display:flex;gap:10px;align-items:flex-end;flex:none}.jrpg-ab button{width:58px;height:58px;border-radius:50%}.jrpg-ab .jb{width:50px;height:50px;margin-bottom:22px}' +
      '.jrpg-mid{display:flex;flex-direction:column;gap:8px;flex:none}.jrpg-mid button{width:46px;height:30px;font-size:11px}' +
      '@media (orientation:landscape){.jrpg-touch .jrpg-pad{position:absolute;left:0;bottom:0;pointer-events:none;opacity:.82}.jrpg-pad>*{pointer-events:auto}}';
    document.head.appendChild(css);
    const cv = document.createElement('canvas'); cv.tabIndex = 0; root.appendChild(cv);
    const pad = document.createElement('div'); pad.className = 'jrpg-pad';
    pad.innerHTML = '<div class="jrpg-dpad"><button data-k="up" style="left:44px;top:0">▲</button><button data-k="left" style="left:0;top:44px">◀</button><button data-k="right" style="left:88px;top:44px">▶</button><button data-k="down" style="left:44px;top:88px">▼</button></div>' +
      '<div class="jrpg-mid"><button data-k="lang">あ/A</button><button data-k="mute">♪</button></div><div class="jrpg-ab"><button class="jb" data-k="cancel">B</button><button data-k="ok">A</button></div>';
    root.appendChild(pad); parent.appendChild(root);
    const ctx = cv.getContext('2d'); let S = 3;
    const isTouch = opts.touch != null ? opts.touch : (window.matchMedia && window.matchMedia('(pointer:coarse)').matches) || 'ontouchstart' in window;
    if (isTouch) root.classList.add('jrpg-touch');
    function resize() {
      const rw = root.clientWidth || window.innerWidth, rh = root.clientHeight || window.innerHeight;
      const portrait = rh > rw, padH = root.classList.contains('jrpg-touch') && portrait ? 170 : 0;
      let w = Math.min(rw, (rh - padH) * W / H); if (w >= W * 2 && !opts.fractional) w = Math.floor(w / W) * W;   // 広いときは整数倍に / integer scale when there is room
      cv.style.width = Math.floor(w) + 'px'; cv.style.height = Math.floor(w * H / W) + 'px';
      S = Math.max(2, Math.min(6, Math.ceil(w * (window.devicePixelRatio || 1) / W))); if (opts.scale) S = opts.scale;
      cv.width = W * S; cv.height = H * S;
    }
    window.addEventListener('resize', resize); resize();

    const held = {}, heldOrder = [], presses = []; let waiter = null;
    function press(k) {
      auInit();
      if (k === 'mute') { setSound(!AU.on); return; }
      if (k === 'lang') { setLang(lang === 'ja' ? 'en' : 'ja'); return; }
      if (waiter) { const w = waiter; waiter = null; w(k); } else { presses.push(k); if (presses.length > 3) presses.shift(); }
    }
    function waitKey() { return new Promise(res => { presses.length = 0; waiter = res; }); }
    function pause(ms, skippable) {
      return new Promise(res => {
        let done = false; const fin = () => { if (done) return; done = true; clearTimeout(t); if (waiter === w) waiter = null; res(); };
        const w = k => { if (done) return; if (k === 'ok' || k === 'cancel') fin(); else waiter = w; };
        const t = setTimeout(fin, ms / G.speed); if (skippable !== false) { presses.length = 0; waiter = w; }
      });
    }
    const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right', z: 'ok', Z: 'ok', Enter: 'ok', ' ': 'ok', x: 'cancel', X: 'cancel', Escape: 'cancel', Backspace: 'cancel', m: 'mute', M: 'mute', l: 'lang', L: 'lang' };
    const isDir = k => k === 'up' || k === 'down' || k === 'left' || k === 'right';
    function keyDown(k, repeat) { if (isDir(k)) { if (!held[k]) { held[k] = true; heldOrder.push(k); } press(k); } else if (!repeat) press(k); }
    function keyUp(k) { if (held[k]) { held[k] = false; const i = heldOrder.indexOf(k); if (i >= 0) heldOrder.splice(i, 1); } }
    const onKD = e => { const k = KEYS[e.key]; if (!k || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); keyDown(k, e.repeat); };
    const onKU = e => { const k = KEYS[e.key]; if (k) keyUp(k); };
    window.addEventListener('keydown', onKD); window.addEventListener('keyup', onKU);
    window.addEventListener('blur', () => { for (const k in held) keyUp(k); });
    pad.querySelectorAll('button').forEach(b => {
      const k = b.dataset.k; let rep = null;
      const down = e => { e.preventDefault(); b.classList.add('on'); keyDown(k, false); if (isDir(k)) { clearInterval(rep); rep = setInterval(() => press(k), 190); } };
      const up = e => { e.preventDefault(); b.classList.remove('on'); clearInterval(rep); keyUp(k); };
      b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); b.addEventListener('contextmenu', e => e.preventDefault());
    });
    cv.addEventListener('pointerdown', e => {
      e.preventDefault(); auInit(); if (e.pointerType === 'touch' && !root.classList.contains('jrpg-touch')) { root.classList.add('jrpg-touch'); resize(); }
      if (e.button === 2) { press('cancel'); return; }
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
      for (let i = G.regions.length - 1; i >= 0; i--) { const q = G.regions[i]; if (x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h) { q.fn(); return; } }
      press('ok');
    });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    function setLang(l) { lang = l; try { localStorage.setItem('jrpg:lang', l); } catch (e) { } document.documentElement.lang = l; if (opts.onLang) opts.onLang(l); }

    /* ================= 文字と窓 / text and windows ================= */
    function font(px, bold) { ctx.font = (bold === false ? '' : 'bold ') + (px || 10) + 'px ' + FONT; }
    function text(str, x, y, col, align, px) { font(px); ctx.textAlign = align || 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = PAL[col || '5'] || col; ctx.fillText(str, x, y); }
    function textO(str, x, y, col, align, px) { font(px); ctx.textAlign = align || 'left'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = PAL['0']; ctx.strokeText(str, x, y); ctx.fillStyle = PAL[col || '5'] || col; ctx.fillText(str, x, y); }
    function measure(str, px) { font(px); return ctx.measureText(str).width; }
    function wrap(str, maxW, px) {
      const lines = [];
      for (const para of String(str).split('\n')) {
        const words = /^[\x00-\x7f‘’“”…—–]*$/.test(para) ? para.split(/(?<= )/) : Array.from(para); let cur = '';
        for (const wd of words) { if (cur && measure(cur + wd, px) > maxW) { lines.push(cur.replace(/\s+$/, '')); cur = wd.replace(/^\s+/, ''); } else cur += wd; }
        lines.push(cur);
      }
      return lines;
    }
    function fit(str, maxW, px) { if (measure(str, px) <= maxW) return str; let s = str; while (s.length > 1 && measure(s + '…', px) > maxW) s = s.slice(0, -1); return s + '…'; }
    function win(x, y, w, h) {             // ドット絵の窓 / pixel-art window frame
      x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
      const ws = LOOK.window;
      if (ws) {                              // 金具つきの板(data.look.window)/ plate-style window
        const f = ws.fill || ['a', '0'], e = ws.edge || 'h', e2 = ws.edge2 || '2', ga = ctx.globalAlpha, g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, PAL[f[0]]); g.addColorStop(1, PAL[f[1]]);
        ctx.globalAlpha = ga * 0.45; ctx.fillStyle = PAL['0']; ctx.fillRect(x + 1, y + 2, w, h);
        ctx.globalAlpha = ga * (ws.alpha == null ? 0.88 : ws.alpha); ctx.fillStyle = g; ctx.fillRect(x + 2, y, w - 4, h); ctx.fillRect(x, y + 2, 2, h - 4); ctx.fillRect(x + w - 2, y + 2, 2, h - 4); ctx.fillRect(x + 1, y + 1, 1, 1); ctx.fillRect(x + w - 2, y + 1, 1, 1); ctx.fillRect(x + 1, y + h - 2, 1, 1); ctx.fillRect(x + w - 2, y + h - 2, 1, 1);
        ctx.globalAlpha = ga; ctx.fillStyle = PAL[e2]; ctx.fillRect(x + 2, y, w - 4, 1); ctx.fillRect(x + 2, y + h - 1, w - 4, 1); ctx.fillRect(x, y + 2, 1, h - 4); ctx.fillRect(x + w - 1, y + 2, 1, h - 4); ctx.fillRect(x + 1, y + 1, 1, 1); ctx.fillRect(x + w - 2, y + 1, 1, 1); ctx.fillRect(x + 1, y + h - 2, 1, 1); ctx.fillRect(x + w - 2, y + h - 2, 1, 1);
        ctx.fillStyle = PAL[e]; ctx.fillRect(x + 4, y, Math.min(14, w - 8), 1); ctx.fillRect(x + w - 4 - Math.min(14, w - 8), y + h - 1, Math.min(14, w - 8), 1); ctx.fillRect(x, y + 4, 1, Math.min(6, h - 8)); ctx.fillRect(x + w - 1, y + h - 4 - Math.min(6, h - 8), 1, Math.min(6, h - 8));
        ctx.globalAlpha = ga * 0.16; ctx.fillStyle = PAL['5']; ctx.fillRect(x + 2, y + 1, w - 4, 1); ctx.globalAlpha = ga; return;
      }
      ctx.fillStyle = PAL['0']; ctx.fillRect(x + 1, y, w - 2, h); ctx.fillRect(x, y + 1, w, h - 2);
      ctx.fillStyle = PAL['5']; ctx.fillRect(x + 2, y + 1, w - 4, 1); ctx.fillRect(x + 2, y + h - 2, w - 4, 1); ctx.fillRect(x + 1, y + 2, 1, h - 4); ctx.fillRect(x + w - 2, y + 2, 1, h - 4);
      ctx.fillStyle = PAL['a']; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
      ctx.fillStyle = PAL['0']; ctx.globalAlpha = 0.55; ctx.fillRect(x + 3, y + 3, w - 6, h - 6); ctx.globalAlpha = 1;
      ctx.fillStyle = PAL['h']; ctx.fillRect(x + 3, y + 3, 1, 1); ctx.fillRect(x + w - 4, y + 3, 1, 1); ctx.fillRect(x + 3, y + h - 4, 1, 1); ctx.fillRect(x + w - 4, y + h - 4, 1, 1);
    }
    function cursorAt(x, y) { const b = Math.floor(G.t * 3) % 2; ctx.fillStyle = PAL['h']; ctx.fillRect(x + b, y, 2, 7); ctx.fillRect(x + 2 + b, y + 1, 1, 5); ctx.fillRect(x + 3 + b, y + 2, 1, 3); ctx.fillRect(x + 4 + b, y + 3, 1, 1); }
    function bar(x, y, w, v, max, col) { ctx.fillStyle = PAL['0']; ctx.fillRect(x, y, w, 3); ctx.fillStyle = PAL['1']; ctx.fillRect(x, y + 1, w, 1); const n = Math.max(0, Math.round((w) * Math.min(1, v / Math.max(1, max)))); ctx.fillStyle = PAL[col]; ctx.fillRect(x, y, n, 2); if (v > 0 && n === 0) ctx.fillRect(x, y, 1, 2); }
    function push(u) { G.ui.push(u); return u; }
    function pop(u) { const i = G.ui.indexOf(u); if (i >= 0) G.ui.splice(i, 1); }

    /* 会話の窓(1 文字ずつ出る・3 行ごとに送る)/ dialogue box: typewriter, 3 lines per page */
    async function say(who, t, o) {
      o = o || {}; const name = who ? L((data.actors[who] && data.actors[who].name) || (data.names && data.names[who]) || who) : null;
      const face = LOOK.window && LOOK.window.faces !== false && who && data.actors[who] && data.actors[who].battler ? enemyImg(data.actors[who].battler) : null, fw = face ? face.w + 8 : 0;   // 話す人の絵(actors の battler)
      const top = o.top || G.mode === 'battle', x = 6, w = W - 12, lines = wrap(L(t), w - 20 - fw), h = (LOOK.window ? Math.max(2, Math.min(3, lines.length)) : 3) * LH + 13, y = top ? 5 : H - h - 5;
      const u = push({ kind: 'say', text: L(t), name, shown: 0, page: 0, done: false, t0: 0 });
      u.draw = () => {
        if (!u.done) { u.shown = (G.t - u.t0) * 46 * G.speed; if (u.shown >= u.total) { u.shown = u.total; u.done = true; if (u.onDone) u.onDone(); } }
        win(x, y, w, h);
        if (face) ctx.drawImage(face.cv, x + 7, y + h - 3 - face.h);
        if (name) { const nw = Math.ceil(measure(name)) + 14; win(x + 6 + fw, y - 11, nw, 15); text(name, x + 13 + fw, y - 8, 'h'); }
        let left = Math.floor(u.shown); const pg = lines.slice(u.page * 3, u.page * 3 + 3);
        pg.forEach((ln, i) => { const s = ln.slice(0, Math.max(0, left)); left -= ln.length; text(s, x + 10 + fw, y + 7 + i * LH); });
        if (u.done && Math.floor(G.t * 2.5) % 2) { ctx.fillStyle = PAL['h']; ctx.fillRect(x + w - 14, y + h - 9, 5, 1); ctx.fillRect(x + w - 13, y + h - 8, 3, 1); ctx.fillRect(x + w - 12, y + h - 7, 1, 1); }
      };
      const pages = Math.ceil(lines.length / 3);
      for (u.page = 0; u.page < pages; u.page++) {
        u.total = lines.slice(u.page * 3, u.page * 3 + 3).reduce((s, l) => s + l.length, 0); u.shown = 0; u.done = false; u.t0 = G.t;
        await new Promise(res => { u.onDone = res; presses.length = 0; waiter = function w(k) { if (u.done) return; if (k === 'ok' || k === 'cancel') { u.shown = u.total; u.done = true; res(); } else waiter = w; }; });
        u.onDone = null; waiter = null;
        if (o.hold && u.page === pages - 1) return u;
        if (o.auto) await pause(o.auto, true); else { let k; do { k = await waitKey(); } while (k !== 'ok' && k !== 'cancel'); }
        sfx('cursor');
      }
      pop(u);
    }
    async function narrate(t) {
      const lines = wrap(L(t), W - 60, 11), u = push({ kind: 'narrate', text: L(t), t0: G.t, done: false });
      u.draw = () => { const a = Math.min(1, (G.t - u.t0) * 2.5 * G.speed); ctx.globalAlpha = 0.88 * a; ctx.fillStyle = PAL['0']; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = a; lines.forEach((ln, i) => text(ln, W / 2, H / 2 - lines.length * 8 + i * 16, '5', 'center', 11)); ctx.globalAlpha = 1; if (u.done && Math.floor(G.t * 2.5) % 2) text('▼', W / 2, H - 26, 'h', 'center', 8); };
      await pause(600, true); u.done = true; let k; do { k = await waitKey(); } while (k !== 'ok' && k !== 'cancel');
      pop(u);
    }
    /* えらぶ窓 / list menu. items: [{label, right, disabled, color}] → 選んだ番号(やめたら -1)/ returns index or -1 */
    async function choose(items, o) {
      o = Object.assign({ x: 6, y: 6, w: 110, cancel: true, idx: 0, lh: 12 }, o || {});
      const rows = Math.min(items.length, o.rows || 9), h = o.h || rows * o.lh + 10;
      const m = push({ kind: 'menu', items, idx: Math.max(0, Math.min(o.idx, items.length - 1)), top: 0, o });
      m.draw = () => {
        const active = G.ui[G.ui.length - 1] === m;
        win(o.x, o.y, o.w, h); if (o.title) { const tw = Math.ceil(measure(o.title)) + 12; win(o.x + 5, o.y - 10, tw, 14); text(o.title, o.x + 11, o.y - 8, 'h'); }
        if (m.idx < m.top) m.top = m.idx; if (m.idx >= m.top + rows) m.top = m.idx - rows + 1;
        for (let r = 0; r < rows; r++) {
          const i = m.top + r, it = items[i]; if (!it) break; const yy = o.y + 5 + r * o.lh;
          if (i === m.idx) cursorAt(o.x + 6, yy + 2);
          const rw = it.right != null ? measure(String(it.right)) + 6 : 0;
          text(fit(it.label, o.w - 24 - rw), o.x + 14, yy, it.disabled ? 'f' : (it.color || '5'));
          if (it.right != null) text(String(it.right), o.x + o.w - 8, yy, it.disabled ? 'f' : (it.rcolor || 'g'), 'right');
          if (active) G.regions.push({ item: i, x: o.x, y: yy - 1, w: o.w, h: o.lh, fn: () => { if (m.idx !== i) { m.idx = i; if (o.onMove) o.onMove(i); } press('ok'); } });
        }
        if (m.top > 0) text('▲', o.x + o.w - 9, o.y + 1, 'h', 'center', 6); if (m.top + rows < items.length) text('▼', o.x + o.w - 9, o.y + h - 8, 'h', 'center', 6);
        if (o.draw) o.draw(m);
      };
      if (o.onMove) o.onMove(m.idx);
      try {
        for (; ;) {
          const k = await waitKey(), n = items.length;
          if (k === 'up' || k === 'down') { m.idx = (m.idx + (k === 'up' ? n - 1 : 1)) % n; sfx('cursor'); if (o.onMove) o.onMove(m.idx); }
          else if (k === 'ok') { if (items[m.idx].disabled) sfx('error'); else { sfx('ok'); return m.idx; } }
          else if (k === 'cancel' && o.cancel) { sfx('cancel'); return -1; }
        }
      } finally { pop(m); }
    }
    async function notice(t, ms) { await say(null, t, ms ? { auto: ms } : null); }
    async function yesNo(y) { return (await choose([{ label: L(sys('yes')) }, { label: L(sys('no')) }], { x: W - 70, y: y != null ? y : H - 96, w: 62 })) === 0; }

    /* ================= 地図 / map ================= */
    const st = () => G.state;
    const isNight = () => !!(G.map && G.map.night && R.cond(st(), G.map.night));
    const tileCh = (x, y) => (y < 0 || y >= G.map.rows.length || x < 0 || x >= G.map.rows[0].length) ? ' ' : G.map.rows[y][x];
    const tileDef = (x, y) => data.tiles[tileCh(x, y)] || data.tiles[' '] || { solid: true };
    const objActive = o => R.cond(st(), o.if);
    const objCovers = (o, x, y) => x >= o.x && x < o.x + (o.w || 1) && y >= o.y && y < o.y + (o.h || 1);
    const objAt = (x, y, pred) => G.objs.find(o => objCovers(o, x, y) && objActive(o) && (!pred || pred(o)));
    const passable = (x, y) => !tileDef(x, y).solid && !objAt(x, y, o => o.solid);
    function syncMusic() { if (G.mode !== 'map') return; const m = G.map; music(m.nightMusic && st().flags.night && !st().flags.dawn ? m.nightMusic : m.music); }
    function loadMap(id, x, y, dir, quiet) {
      G.map = data.maps[id]; G.mapId = id; G.objs = G.map.objects.map(o => R.expandObject(id, o));
      const p = G.player; p.x = x; p.y = y; p.px = x * TS; p.py = y * TS; if (dir) p.dir = dir; p.moving = false; G.trail = []; G.sinceBattle = 0;
      st().map = id; st().x = x; st().y = y; st().dir = p.dir;
      if (!quiet) { G.banner = { text: L(G.map.name), t: 0 }; syncMusic(); }
    }
    const DX = { left: -1, right: 1, up: 0, down: 0 }, DY = { left: 0, right: 0, up: -1, down: 1 };
    function updateMap(dt) {
      const p = G.player;
      if (p.moving) {
        p.prog += dt / 0.17; p.step += dt * 9;
        if (p.prog >= 1) { p.moving = false; p.x = p.tx; p.y = p.ty; p.px = p.x * TS; p.py = p.y * TS; st().x = p.x; st().y = p.y; st().steps++; arrive(); }
        else { p.px = (p.x + (p.tx - p.x) * p.prog) * TS; p.py = (p.y + (p.ty - p.y) * p.prog) * TS; }
        return;
      }
      if (G.busy || G.ui.length) return;
      let tapDir = null;                 // 短く押しただけでも 1 歩ぶん効かせる / a quick tap still counts as one step
      while (presses.length) {
        const k = presses.shift();
        if (k === 'ok') { interact(); return; }
        if (k === 'cancel') { run(mainMenu); return; }
        if (isDir(k)) tapDir = k;
      }
      const d = heldOrder[heldOrder.length - 1] || tapDir;
      if (d) {
        p.dir = d; st().dir = d; const nx = p.x + DX[d], ny = p.y + DY[d];
        if (passable(nx, ny)) { G.trail.unshift({ x: p.x, y: p.y, dir: d }); G.trail.length = Math.min(G.trail.length, 5); p.tx = nx; p.ty = ny; p.prog = 0; p.moving = true; }
      } else p.step = 0;
    }
    function arrive() {
      const p = G.player, o = objAt(p.x, p.y, o => o.trigger === 'touch');
      if (o) { runScript(o.script); return; }
      const enc = G.map.encounters; G.sinceBattle++;
      if (enc && !opts.noEncounters && !tileDef(p.x, p.y).safe && G.sinceBattle > (enc.min || 0) && rnd() < enc.rate) {
        const gs = enc.groups.filter(g => R.cond(st(), g[2])); if (!gs.length) return;   // [組, 重み, 出る条件] / [group, weight, condition]
        let tot = 0; gs.forEach(g => tot += g[1] || 1); let r = rnd() * tot, pick = gs[0][0]; for (const g of gs) { r -= g[1] || 1; if (r < 0) { pick = g[0]; break; } }
        G.sinceBattle = 0; runScript([['battle', pick]]);
      }
    }
    function interact() {
      const p = G.player; const fx = p.x + DX[p.dir], fy = p.y + DY[p.dir];
      let o = objAt(fx, fy, o => o.trigger !== 'touch' && o.script);
      if (!o && tileDef(fx, fy).counter) o = objAt(fx + DX[p.dir], fy + DY[p.dir], o => o.trigger !== 'touch' && o.script);
      if (!o) return;
      if (o.sprite && o.sprite.char) o.face = { left: 'right', right: 'left', up: 'down', down: 'up' }[p.dir];
      runScript(o.script);
    }
    function drawScene(night) {
      const p = G.player, mw = G.map.rows[0].length * TS, mh = G.map.rows.length * TS;
      let cx = mw <= W ? Math.round((mw - W) / 2) : Math.max(0, Math.min(mw - W, Math.round(p.px + 8 - W / 2)));
      let cy = mh <= H ? Math.round((mh - H) / 2) : Math.max(0, Math.min(mh - H, Math.round(p.py + 8 - H / 2)));
      if (G.titleCam) { cx = Math.max(0, Math.min(mw - W, Math.round(G.titleCam.x))); cy = Math.max(0, Math.min(mh - H, Math.round(G.titleCam.y))); }
      G.cam = { x: cx, y: cy };
      const amb = pickAmb(G.map.ambience, night), still = !!(amb && amb.still), lights = [], shades = [], sh = LOOK.map && LOOK.map.shadows;
      ctx.fillStyle = PAL['0']; ctx.fillRect(0, 0, W, H);
      const fr = still ? 0 : Math.floor(G.t * 1.6) % 2, x0 = Math.floor(cx / TS), y0 = Math.floor(cy / TS);
      for (let ty = y0; ty <= y0 + Math.ceil(H / TS); ty++) for (let tx = x0; tx <= x0 + W / TS; tx++) {
        if (ty < 0 || tx < 0 || ty >= G.map.rows.length || tx >= G.map.rows[0].length) continue;
        const ch = G.map.rows[ty][tx], td = data.tiles[ch];
        const vr = td && td.vary ? Math.floor(hsh(tx * 31 + ty * 57 + 1) * (td.vary.length + 1)) : 0;   // vary: 同じ文字のタイルに、ときどき別の絵を混ぜる
        ctx.drawImage(vr ? varImg(ch, vr - 1, night) : tileImg(ch, night, fr), tx * TS - cx, ty * TS - cy);
        if (td && td.shadow && ty + 1 < G.map.rows.length) { const below = data.tiles[G.map.rows[ty + 1][tx]]; if (!below || !below.shadow) shades.push([tx * TS - cx, (ty + 1) * TS - cy, td.shadow]); }   // shadow: 下のマスに落とす影の高さ
        if (td && td.light) lights.push([tx * TS - cx + 8 + (td.light[4] || 0), ty * TS - cy + 8 + (td.light[5] || 0), td.light]);
      }
      if (shades.length) { ctx.fillStyle = PAL['0']; for (const q of shades) { ctx.globalAlpha = 0.34; ctx.fillRect(q[0], q[1], TS, q[2]); ctx.globalAlpha = 0.16; ctx.fillRect(q[0], q[1] + q[2], TS, 2); } ctx.globalAlpha = 1; }
      const list = [];
      for (const o of G.objs) {
        if (!o.sprite || !objActive(o)) continue; const s = o.sprite; let img, w = TS, h = TS;
        if (s.char) img = charImg(s.char, o.face || s.dir || 'down', 0, night);
        else if (s.enemy) { const e = enemyImg(s.enemy); img = e.cv; w = e.w; h = e.h; }
        else img = objImg(s.openIf && st().flags[s.openIf] ? s.obj + 'Open' : s.obj, still ? 0 : Math.floor(G.t * 4), night);
        const bx = o.x * TS + ((o.w || 1) * TS - w) / 2 + (o.ox || 0), by = (o.y + (o.h || 1)) * TS - h + (o.oy || 0) + (s.enemy ? Math.round(Math.sin(G.t * 2) * 1.5) : 0) - (s.char ? 3 : 0);
        list.push({ img, x: bx, y: by, z: (o.y + (o.h || 1)) * TS, sh: !!s.char });
      }
      if (!G.titleCam) {
        const party = st().party, sp = Math.floor(p.step) % 4;
        for (let k = Math.min(party.length - 1, G.trail.length) - 1; k >= 0; k--) {
          const to = G.trail[k], from = G.trail[k + 1] || to, t = p.moving ? p.prog : 1;
          const fx = (from.x + (to.x - from.x) * t) * TS, fy = (from.y + (to.y - from.y) * t) * TS;
          const ahead = k === 0 ? { x: p.x, y: p.y } : G.trail[k - 1];
          const tgt = p.moving ? to : ahead, src = p.moving ? from : to;
          const dir = tgt.x > src.x ? 'right' : tgt.x < src.x ? 'left' : tgt.y < src.y ? 'up' : tgt.y > src.y ? 'down' : to.dir;
          list.push({ img: charImg(data.actors[party[k + 1].id].char, dir, p.moving ? sp : 0, night), x: fx, y: fy - 3, z: fy + TS - 1, sh: true });
        }
        list.push({ img: charImg(data.actors[party[0].id].char, p.dir, p.moving ? sp : 0, night), x: p.px, y: p.py - 3, z: p.py + TS, sh: true });
      }
      list.sort((a, b) => a.z - b.z);
      if (sh) { ctx.fillStyle = PAL['0']; ctx.globalAlpha = 0.32; for (const s of list) if (s.sh) { const sx = Math.round(s.x - cx), sy = Math.round(s.y - cy); ctx.fillRect(sx + 3, sy + 14, 10, 2); ctx.fillRect(sx + 4, sy + 16, 8, 1); } ctx.globalAlpha = 1; }
      for (const s of list) ctx.drawImage(s.img, Math.round(s.x - cx), Math.round(s.y - cy));
      drawAmbience(amb, 'back', G.cam);
      for (const l of lights) glowAt(l[0], l[1], l[2][1] || 20, l[2][0] || 'h', (l[2][2] || 0.3) * (still ? 0.9 : 0.86 + 0.14 * Math.sin(G.t * 2.3 + l[0])) * (night && l[2][3] != null ? l[2][3] : 1));
      drawAmbience(amb, 'front', G.cam);
    }
    function varImg(ch, k, night) { const key = 'v' + ch + k + (night ? 1 : 0); if (cache[key]) return cache[key]; const d = data.tiles[ch], c = mk(TS, TS), x = c.getContext('2d'), pal = night ? NPAL : PAL; if (d.base) x.drawImage(paint(artRows(d.base), pal), 0, 0); x.drawImage(paint(artRows(d.vary[k]), pal), 0, 0); return cache[key] = c; }
    function drawMap() {
      const night = isNight(), sw = G.map.sweep || (LOOK.map && LOOK.map.sweep);
      if (sw && G.nightSeen && G.nightSeen.map === G.mapId && G.nightSeen.v !== night && !G.titleCam) G.sweepFx = { t: G.t, dur: (sw.dur || 1800) / 1000, from: G.nightSeen.v, color: sw.color || 'c' };
      G.nightSeen = { map: G.mapId, v: night };
      const f = G.sweepFx;
      if (f && G.t - f.t < f.dur) {          // 色の変わり目が波になって画面を横切る(map.sweep)/ the tint change crosses the screen as a wave
        const u = (G.t - f.t) / f.dur, fx = -40 + (W + 80) * u, edge = y => fx + Math.sin(y * 0.07 + G.t * 5) * 8 + Math.sin(y * 0.19 + G.t * 3) * 3;
        drawScene(f.from); ctx.save(); ctx.beginPath(); ctx.moveTo(-2, -2); for (let y = -2; y <= H + 2; y += 3) ctx.lineTo(edge(y), y); ctx.lineTo(-2, H + 2); ctx.closePath(); ctx.clip(); drawScene(night); ctx.restore();
        ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
        for (let pass = 0; pass < 3; pass++) { ctx.strokeStyle = rgba(pass === 2 ? '5' : f.color, [0.18, 0.4, 0.9][pass]); ctx.lineWidth = [14, 5, 1.4][pass]; ctx.beginPath(); for (let y = -2; y <= H + 2; y += 3) { if (y < 0) ctx.moveTo(edge(y), y); else ctx.lineTo(edge(y), y); } ctx.stroke(); }
        ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = PAL['5'];
        for (let i = 0; i < 46; i++) { const y = hsh(i + 500) * H, back = hsh(i + 600) * 46, r = 1 + Math.floor(hsh(i + 700) * 3), x = Math.round(edge(y) - back + Math.sin(G.t * 4 + i) * 2), yy = Math.round(y - back * 0.5 * hsh(i + 800)); ctx.globalAlpha = 0.9 - back / 60; bubbleAt(x, yy, r + 0.6, '5'); }
        ctx.globalAlpha = 1;
      } else { G.sweepFx = null; drawScene(night); }
      if (G.banner && !G.titleCam) {
        const b = G.banner, a = Math.min(1, b.t * 4, (2.4 - b.t) * 3); if (a > 0) { const bw = Math.ceil(measure(b.text)) + 20; ctx.globalAlpha = Math.max(0, a); win(W / 2 - bw / 2, 6, bw, 17); text(b.text, W / 2, 9, '5', 'center'); ctx.globalAlpha = 1; }
      }
    }

    /* ================= 命令 / script commands ================= */
    const ABORT = { abort: true }, END = { end: true };
    function fadeTo(a, ms) { G.fadeFrom = G.fade; G.fadeGoal = a; G.fadeDur = Math.max(1, ms || 300); G.fadeT = 0; return pause(ms || 300, false).then(() => { G.fade = a; G.fadeGoal = null; }); }
    const itemName = id => L((data.items[id] || {}).name || id);
    async function exec(cmds) {
      for (const c of cmds || []) {
        switch (c[0]) {
          case 'say': await say(c[1], c[2]); break;
          case 'narrate': await narrate(c[1]); break;
          case 'set': st().flags[c[1]] = c[2] == null ? true : c[2]; if (!st().flags[c[1]]) delete st().flags[c[1]]; break;
          case 'give': R.addItem(st(), c[1], c[2] || 1); sfx('chest'); await say(null, (c[2] || 1) > 1 ? fmt('gotN', { i: itemName(c[1]), n: c[2] }) : fmt('got', { i: itemName(c[1]) })); break;
          case 'take': R.addItem(st(), c[1], -(c[2] || 1)); break;
          case 'gold': st().gold = Math.max(0, st().gold + c[1]); if (c[1] > 0) { sfx('buy'); await say(null, fmt('gotGold', { n: c[1] })); } break;
          case 'join': if (!st().party.some(m => m.id === c[1]) && st().party.length < (data.rules.maxParty || 4)) { st().party.push(R.newMember(data, c[1])); sfx('levelup'); await say(null, fmt('joined', { a: L(data.actors[c[1]].name) })); } break;
          case 'battle': { let r = await battle(c[1]); while (r === 'lose' && data.groups[c[1]].retry) { R.fullHeal(data, st()); r = await battle(c[1]); } if (r === 'lose') { await gameOver(); throw ABORT; } break; }
          case 'warp': { const dark = G.fade >= 1; if (!dark) await fadeTo(1, 160); loadMap(c[1], c[2], c[3], c[4]); if (!dark) await fadeTo(0, 200); break; }
          case 'shop': await shop(c[1]); break;
          case 'inn': await inn(c[1]); break;
          case 'heal': R.fullHeal(data, st()); break;
          case 'save': saveGame(); break;
          case 'if': await exec(R.cond(st(), c[1]) ? c[2] : c[3]); break;
          case 'choice': { const u = await say(null, c[1], { hold: true }); const i = await choose(c[2].map(o => ({ label: L(o[0]) })), { x: W - 126, y: H - 62 - c[2].length * 12 - 12, w: 118, cancel: false }); pop(u); await exec(c[2][i][1]); break; }
          case 'call': await exec(data.scripts && data.scripts[c[1]]); break;
          case 'sfx': sfx(c[1]); break;
          case 'music': music(c[1]); break;
          case 'shake': G.shake = (c[1] || 400) / 1000; await pause((c[1] || 400) * 0.7, false); break;
          case 'flash': G.flash = { col: PAL[c[1]] || PAL['5'], t: 0, dur: (c[2] || 500) / 1000 }; await pause((c[2] || 500) * 0.45, false); break;
          case 'fade': await fadeTo(c[1] === 'out' ? 1 : 0, c[2] || 400); break;
          case 'wait': await pause(c[1] || 300, false); break;
          case 'face': G.player.dir = c[1]; break;
          case 'end': throw END;
          default: console.warn('unknown command', c[0]);
        }
      }
    }
    async function run(fn) { G.busy++; try { await fn(); } catch (e) { if (e === END) { G.busy--; await ending(); G.busy++; } else if (e !== ABORT) console.error(e); } finally { G.busy--; } }
    function runScript(cmds) { return run(() => exec(cmds)); }
    async function gameOver() {
      const h = data.meta.home || data.meta.start; await fadeTo(1, 600);
      st().gold = Math.floor(st().gold / 2); R.fullHeal(data, st()); G.mode = 'map'; G.battle = null; loadMap(h.map, h.x, h.y, h.dir || 'down');
      await fadeTo(0, 600); await say(null, fmt('wake', { m: L(data.maps[h.map].name) }));
    }

    /* ================= 戦闘 / battle ================= */
    const ANIM_SFX = { slash: 'slash', fire: 'fire', ice: 'ice', wind: 'wind', light: 'light', dark: 'dark', spore: 'spore', bite: 'bite', heal: 'heal', buff: 'buff', debuff: 'debuff', bolt: 'light', bubble: 'ice', gear: 'slash', whirl: 'wind' };
    function allyPos(i) { const P = (LB && LB.party) || {}; return { x: (P.x == null ? 82 : P.x) - i * (P.dx == null ? 20 : P.dx), y: (P.y == null ? 116 : P.y) + i * (P.dy == null ? 13 : P.dy) }; }
    const cmdLabels = () => ['cmdAttack', 'cmdSkill', 'cmdItem', 'cmdGuard', 'cmdEscape'].map(k => ({ label: L(sys(k)) }));
    const BW = { cx: 4, cy: 113, cw: 86, sx: 92, sy: 113, sw: 224, h: 63 };
    async function battle(groupId) {
      const prevMusic = G.musicId, group = data.groups[groupId];
      const B = R.createBattle(data, st(), groupId, { seed: Math.floor(rnd() * 1e9) });
      const V = { B, back: group.back || G.map.back || Object.keys(data.backs)[0], msg: '', fx: [], pops: [], parts: [], pt: G.t, group, enter: group.enter ? { t: null, dur: (group.enter.ms || 2800) / 1000 } : null, cursor: null, actor: -1, t0: G.t, veil: -9,
        allies: B.allies.map(a => ({ hp: a.hp, mp: a.mp, states: {}, hit: -9, glow: -9, col: '8' })), enemies: B.enemies.map(e => ({ alpha: 1, dead: false, flash: -9, lunge: -9, states: {}, img: enemyImg(e.def.art || e.id) })) };
      let tw = 0; V.enemies.forEach(e => tw += e.img.w); const gap = Math.min(14, (W - 16 - tw) / Math.max(1, V.enemies.length - 1)); let ex = (W - tw - gap * (V.enemies.length - 1)) / 2;
      V.enemies.forEach(e => { e.x = Math.round(ex + e.img.w / 2); e.y = 111; ex += e.img.w + gap; });
      if (STAGE) { const ex0 = LB.enemyX || [126, 312], span = ex0[1] - ex0[0], g2 = Math.min(16, (span - tw) / Math.max(1, V.enemies.length - 1)); let e2 = ex0[0] + (span - tw - g2 * (V.enemies.length - 1)) / 2; V.enemies.forEach((e, i) => { e.x = Math.round(e2 + e.img.w / 2); e.y = (LB.floorY || 140) - (i % 2 ? 7 : 0); e2 += e.img.w + g2; }); }
      sfx('encounter'); music(null);
      for (let i = 0; i <= 10; i++) { G.wipe = i / 10; await pause(34, false); }
      G.battle = V; G.mode = 'battle'; music(group.music || data.meta.battleMusic || 'battle');
      if (V.enter) { V.enter.t = G.t + 0.2; V.enter.title = L(group.enter.title || B.enemies[0].name); V.enter.sub = L(group.enter.sub || ''); }
      for (let i = 10; i >= 0; i--) { G.wipe = i / 10; await pause(22, false); }
      if (V.enter) { sfx(group.enter.sfx || 'quake'); G.shake = V.enter.dur * 0.45; G.shakeAmp = 1.5; await pause(V.enter.dur * 1000, false); V.enter = null; }
      const ename = e => L(e.name) + (e.letter ? ' ' + e.letter : ''), nm = r => r.s === 'ally' ? L(B.allies[r.i].name) : ename(B.enemies[r.i]);
      const msg = async (t, ms) => { V.msg = t; await pause(ms == null ? 430 : ms, true); };
      const bsay = async t => { V.msg = t; await pause(1700, true); };
      const pop2 = (r, txt, col, big) => { const p = r.s === 'ally' ? (STAGE ? { x: allyPos(r.i).x, y: allyPos(r.i).y - 30 } : { x: BW.sx + 150, y: BW.sy + 4 + r.i * 13 }) : { x: V.enemies[r.i].x - (STAGE ? V.enemies[r.i].img.w * 0.12 : 0), y: V.enemies[r.i].y - V.enemies[r.i].img.h * 0.6 }; const near = V.pops.filter(q => G.t - q.t < 0.45 && Math.abs(q.x - p.x) < 30).length; V.pops.push({ x: p.x, y: p.y, txt: String(txt), col: col || '5', t: G.t, big: !!big, small: JU && r.s === 'ally', up: JU ? near * 15 : 0, dx: JU && r.s !== 'ally' ? Math.round((vrng() - 0.5) * 14) : 0 }); };
      const fxAt = (r, type) => { const p = r.s === 'ally' ? (STAGE ? { x: allyPos(r.i).x, y: allyPos(r.i).y - 14, s: 30 } : { x: BW.sx + 60, y: BW.sy + 11 + r.i * 13, s: 22 }) : { x: V.enemies[r.i].x, y: V.enemies[r.i].y - V.enemies[r.i].img.h / 2, s: V.enemies[r.i].img.h }; V.fx.push({ type, x: p.x, y: p.y, s: Math.min(p.s, 84), t: G.t, dur: JU ? 0.5 : 0.38 }); };
      const burst = (x, y, kinds, n, cols, pow) => { for (let i = 0; i < n; i++) { const a = vrng() * 6.2832, v = (30 + vrng() * 80) * (pow || 1), kind = kinds[Math.floor(vrng() * kinds.length)]; V.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 24, kind, col: cols[Math.floor(vrng() * cols.length)], t: G.t, life: 0.6 + vrng() * 0.8, r: kind === 'gear' ? 2 + Math.floor(vrng() * 3) : 1 + Math.floor(vrng() * 2), ph: vrng() * 9 }); } if (V.parts.length > 300) V.parts.splice(0, V.parts.length - 300); };
      const juiceHit = e => {                // 当たった瞬間:一瞬止める・ゆらす・光らせる・粒を飛ばす / hit stop, shake, flash, particles
        const big = e.crit || e.eff === 'weak', ally = e.target.s === 'ally', ev2 = ally ? null : V.enemies[e.target.i], p = ally ? (STAGE ? { x: allyPos(e.target.i).x, y: allyPos(e.target.i).y - 14 } : { x: BW.sx + 60, y: BW.sy + 11 + e.target.i * 13 }) : { x: ev2.x - (STAGE ? ev2.img.w * 0.12 : 0), y: ev2.y - ev2.img.h / 2 };
        G.stop = JU.hitStop / 1000 * (big ? 1.7 : 1); G.shake = Math.max(G.shake, big ? 0.36 : 0.2); G.shakeAmp = JU.shake * (big ? 1.4 : 0.7);
        if (big) G.flash = { col: PAL['5'], t: 0, dur: 0.2, max: 0.4 };
        burst(p.x, p.y, ally ? ['spark'] : JU.burst, big ? 18 : 9, ally ? '5d' : JU.colors, big ? 1.5 : 1);
      };

      const vis = r => r.s === 'ally' ? V.allies[r.i] : V.enemies[r.i];
      async function play(ev) {
        let anim = 'slash';
        for (let n = 0; n < ev.length; n++) {
          const e = ev[n], next = ev[n + 1], quick = next && (next.t === 'dmg' || next.t === 'heal' || next.t === 'state') && e.t === next.t ? 150 : null;
          switch (e.t) {
            case 'use': {
              const a = nm(e.who); V.actor = e.who.s === 'ally' ? e.who.i : -1;
              if (e.item) { anim = 'heal'; V.msg = fmt('useItem', { a, s: itemName(e.item) }); }
              else { const s = data.skills[e.skill]; anim = s.anim || 'slash'; V.msg = e.skill === 'attack' ? fmt('attack', { a }) : fmt('useSkill', { a, s: L(s.name) }); if (e.who.s === 'ally') V.allies[e.who.i].mp = Math.max(0, V.allies[e.who.i].mp - (s.mp || 0)); }
              if (e.who.s === 'enemy') V.enemies[e.who.i].lunge = G.t;
              if (anim === 'dark') V.veil = G.t;
              await pause(400, true); break;
            }
            case 'dmg': {
              const v = vis(e.target); fxAt(e.target, anim); sfx(e.crit ? 'crit' : ANIM_SFX[anim] || 'slash');
              if (e.target.s === 'ally') { v.hp = e.hp; v.hit = G.t; G.shake = 0.22; if (anim === 'slash' || anim === 'bite') sfx('hurt'); } else v.flash = G.t;
              if (JU) juiceHit(e);
              pop2(e.target, e.n + (JU && e.crit ? '!' : ''), e.crit ? 'h' : e.eff === 'weak' ? 'j' : '5', e.crit || e.eff === 'weak');
              await msg((e.crit ? L(sys('crit')) : '') + (e.eff === 'weak' ? L(sys('weak')) : e.eff === 'resist' ? L(sys('resist')) : '') + fmt('dmg', { t: nm(e.target), n: e.n }), quick); break;
            }
            case 'dot': { const v = vis(e.target); if (e.target.s === 'ally') { v.hp = e.hp; v.hit = G.t; } else v.flash = G.t; sfx('spore'); pop2(e.target, e.n, 'i'); await msg(fmt('dot', { t: nm(e.target), s: L(data.states[e.state].name), n: e.n }), 380); break; }
            case 'miss': sfx('miss'); pop2(e.target, 'MISS', 'g'); await msg(fmt('miss', { t: nm(e.target) }), 380); break;
            case 'heal': { const v = vis(e.target); if (e.target.s === 'ally') { v.hp = e.hp; v.glow = G.t; v.col = '8'; } sfx('heal'); fxAt(e.target, 'heal'); pop2(e.target, '+' + e.n, '9'); await msg(fmt('heal', { t: nm(e.target), n: e.n }), quick); break; }
            case 'mp': { const v = vis(e.target); if (e.target.s === 'ally') { v.mp += e.n; v.glow = G.t; v.col = 'c'; } sfx('heal'); await msg(fmt('mp', { t: nm(e.target), n: e.n })); break; }
            case 'revive': { const v = vis(e.target); v.hp = e.hp; v.glow = G.t; v.col = 'h'; v.states = {}; sfx('heal'); await msg(fmt('revive', { t: nm(e.target) })); break; }
            case 'state': {
              const v = vis(e.target), sd = data.states[e.state];
              if (e.on) { v.states[e.state] = 1; sfx(sd.bad ? 'debuff' : 'buff'); fxAt(e.target, sd.bad ? 'debuff' : 'buff'); if (e.target.s === 'ally') { v.glow = G.t; v.col = sd.bad ? 'i' : 'h'; } await msg(fmt('stateOn', { t: nm(e.target), s: L(sd.name) }), quick); }
              else { delete v.states[e.state]; await msg(fmt('stateOff', { t: nm(e.target), s: L(sd.name) }), 300); }
              break;
            }
            case 'dead': { const v = vis(e.target); v.states = {}; if (e.target.s === 'enemy') {
                const dd = group.death;      // 撃破の専用演出(groups.〇〇.death)/ special defeat sequence
                if (dd) {
                  const ms = dd.ms || 2600, kinds = dd.burst || (JU ? JU.burst : ['spark']), cols = dd.colors || (JU ? JU.colors : '5h'); v.dying = { t: G.t, dur: ms / 1000 }; G.stop = 0.24; G.flash = { col: PAL['5'], t: 0, dur: 0.3, max: 0.7 }; sfx('crit'); V.msg = '';
                  for (let k = 0; k < 8; k++) { await pause(ms / 8, false); burst(v.x + (vrng() - 0.5) * v.img.w * 0.7, v.y - v.img.h * (0.2 + vrng() * 0.6), kinds, 10 + k * 2, cols, 1 + k * 0.12); G.shake = 0.3; G.shakeAmp = 2 + k * 0.5; sfx(k % 2 ? 'hurt' : 'crit'); }
                  G.flash = { col: PAL['5'], t: 0, dur: 0.8, max: 1 }; burst(v.x, v.y - v.img.h / 2, kinds, 70, cols, 2.3); G.shake = 0.7; G.shakeAmp = 6; v.dying = null;
                }
                v.dead = true; v.deadT = G.t; sfx('dead'); await msg(fmt('deadEnemy', { t: nm(e.target) }), dd ? 1100 : 420); } else { v.hp = 0; sfx('dark'); await msg(fmt('deadAlly', { t: nm(e.target) }), 600); } break; }
            case 'guard': V.actor = e.who.s === 'ally' ? e.who.i : -1; await msg(fmt('guard', { a: nm(e.who) }), 300); break;
            case 'cantact': await msg(fmt('cantact', { a: nm(e.who), s: L(data.states[e.state].name) }), 420); break;
            case 'nomp': await msg(nm(e.who) + ': ' + L(sys('nomp'))); break;
            case 'noitem': case 'noeffect': await msg(L(sys('noeffect'))); break;
            case 'immune': sfx('miss'); await msg(fmt('immune', { t: nm(e.target) })); break;
            case 'escape': if (e.ok) { sfx('escape'); await msg(L(sys('escapeOk')), 700); } else await msg(L(sys(e.blocked ? 'escapeBlocked' : 'escapeFail')), 600); break;
          }
        }
        V.actor = -1;
        B.allies.forEach((a, i) => { V.allies[i].hp = a.hp; V.allies[i].mp = a.mp; V.allies[i].states = Object.assign({}, a.states); });
        B.enemies.forEach((e, i) => { V.enemies[i].states = Object.assign({}, e.states); if (e.hp <= 0 && !V.enemies[i].dead) { V.enemies[i].dead = true; V.enemies[i].deadT = G.t; } });
      }
      async function pickEnemy() {
        const alive = B.enemies.filter(e => e.hp > 0); let k = Math.max(0, alive.findIndex(e => e.idx === V.lastTarget));
        const u = push({ kind: 'target', side: 'enemy', options: alive.map(e => e.idx), get idx() { return alive[k].idx; }, draw() { V.cursor = { s: 'enemy', i: alive[k].idx }; V.msg = ename(alive[k]) + stateText(V.enemies[alive[k].idx].states); alive.forEach((e, j) => { const v = V.enemies[e.idx]; G.regions.push({ x: v.x - v.img.w / 2, y: v.y - v.img.h, w: v.img.w, h: v.img.h, fn: () => { k = j; press('ok'); } }); }); } });
        try { for (; ;) { const key = await waitKey(); if (key === 'left' || key === 'up') { k = (k + alive.length - 1) % alive.length; sfx('cursor'); } else if (key === 'right' || key === 'down') { k = (k + 1) % alive.length; sfx('cursor'); } else if (key === 'ok') { sfx('ok'); V.lastTarget = alive[k].idx; return alive[k].idx; } else if (key === 'cancel') { sfx('cancel'); return -1; } } }
        finally { pop(u); V.cursor = null; V.msg = ''; }
      }
      async function pickAlly(start) {
        let k = start || 0; const n = B.allies.length;
        const u = push({ kind: 'target', side: 'ally', options: B.allies.map(a => a.idx), get idx() { return k; }, draw() { V.cursor = { s: 'ally', i: k }; for (let j = 0; j < n; j++) G.regions.push(STAGE ? { x: allyPos(j).x - 16, y: allyPos(j).y - 32, w: 32, h: 32, fn: () => { k = j; press('ok'); } } : { x: BW.sx, y: BW.sy + 4 + j * 13, w: BW.sw, h: 13, fn: () => { k = j; press('ok'); } }); } });
        try { for (; ;) { const key = await waitKey(); if (key === 'up' || key === 'left') { k = (k + n - 1) % n; sfx('cursor'); } else if (key === 'down' || key === 'right') { k = (k + 1) % n; sfx('cursor'); } else if (key === 'ok') { sfx('ok'); return k; } else if (key === 'cancel') { sfx('cancel'); return -1; } } }
        finally { pop(u); V.cursor = null; }
      }
      const stateText = s => { const k = Object.keys(s); return k.length ? '  [' + k.map(x => L(data.states[x].name)).join(' ') + ']' : ''; };
      const last = {};
      async function pickCommand(a) {
        V.actor = a.idx;
        for (; ;) {
          V.msg = '';
          const i = await choose(cmdLabels(), { x: STAGE ? 4 : BW.cx, y: STAGE ? 22 : BW.cy, w: BW.cw, h: BW.h, lh: 11, idx: last[a.idx] || 0, title: L(a.name) });
          if (i < 0) return null; last[a.idx] = i;
          if (i === 0) { const t = await pickEnemy(); if (t >= 0) return { type: 'skill', id: 'attack', target: t }; }
          else if (i === 1) {
            if (!a.skills.length) { sfx('error'); continue; }
            const list = a.skills.map(id => { const s = data.skills[id]; return { label: L(s.name), right: 'MP ' + (s.mp || 0), disabled: (s.mp || 0) > a.mp, id }; });
            const j = await choose(list, { x: STAGE ? 22 : BW.sx, y: STAGE ? 34 : BW.sy, w: STAGE ? 176 : BW.sw, h: STAGE ? 58 : BW.h, rows: 4, idx: last['s' + a.idx] || 0, onMove: q => { V.msg = L(data.skills[list[q].id].desc || ''); } });
            V.msg = ''; if (j < 0) continue; last['s' + a.idx] = j; const s = data.skills[list[j].id]; let t = null;
            if (s.target === 'enemy') { t = await pickEnemy(); if (t < 0) continue; } else if (s.target === 'ally') { t = await pickAlly(a.idx); if (t < 0) continue; }
            return { type: 'skill', id: list[j].id, target: t };
          }
          else if (i === 2) {
            const ids = Object.keys(st().items).filter(id => data.items[id] && data.items[id].use);
            if (!ids.length) { sfx('error'); V.msg = L(sys('noItems')); await pause(500, true); continue; }
            const list = ids.map(id => ({ label: itemName(id), right: '×' + st().items[id], id }));
            const j = await choose(list, { x: STAGE ? 22 : BW.sx, y: STAGE ? 34 : BW.sy, w: STAGE ? 176 : BW.sw, h: STAGE ? 58 : BW.h, rows: 4, onMove: q => { V.msg = L(data.items[list[q].id].desc || ''); } });
            V.msg = ''; if (j < 0) continue; const t = await pickAlly(a.idx); if (t < 0) continue;
            return { type: 'item', id: list[j].id, target: t };
          }
          else if (i === 3) return { type: 'guard' };
          else return { type: 'escape' };
        }
      }
      await msg(B.enemies.length === 1 ? fmt('appear', { e: ename(B.enemies[0]) }) : L(sys('appearMany')), 900);
      while (!B.result) {
        const need = B.needsCommand(), cmds = {}; let i = 0;
        while (i < need.length) {
          const c = opts.autoBattle ? R.autoCommands(B)[need[i].idx] : await pickCommand(need[i]);
          if (!c) { if (i > 0) i--; continue; }
          cmds[need[i].idx] = c; if (c.type === 'escape') break; i++;
        }
        V.actor = -1; V.msg = '';
        await play(B.runTurn(cmds));
      }
      const out = B.finish();
      if (out.result === 'win') {
        music('win'); await bsay(L(sys('win'))); await bsay(fmt('reward', { exp: out.exp, gold: out.gold }));
        for (const d of out.drops) await bsay(fmt('drop', { i: itemName(d) }));
        for (const u of out.levelups) { sfx('levelup'); const a = L(data.actors[u.id].name); B.allies.forEach((al, k) => { if (al.id === u.id) { const s = R.memberStats(data, al.ref); al.base = s; V.allies[k].hp = al.ref.hp; V.allies[k].mp = al.ref.mp; V.allies[k].glow = G.t; V.allies[k].col = 'h'; } }); await bsay(fmt('levelup', { a, lv: u.lv })); for (const s of u.learned) await bsay(fmt('learn', { a, s: L(data.skills[s].name) })); }
      } else if (out.result === 'lose') { music(null); await bsay(L(sys('lose'))); await pause(600, false); return 'lose'; }
      await fadeTo(1, 180); G.mode = 'map'; G.battle = null; music(prevMusic); await fadeTo(0, 180);
      return out.result;
    }
    function pxRing(x, y, r, col) { ctx.fillStyle = PAL[col]; const n = Math.max(8, Math.round(r * 5)); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1); } }
    function drawFx(f) {
      const t = Math.min(1, (G.t - f.t) / f.dur), s = f.s, x = f.x, y = f.y, hash = i => { const v = Math.sin(i * 127.1 + 3.3) * 43758.5; return v - Math.floor(v); };
      const P = (px, py, w, col) => { ctx.fillStyle = PAL[col]; ctx.fillRect(Math.round(px), Math.round(py), w, w); };
      if (JU) { const gc = { slash: '5', bite: '5', fire: 'j', ice: 'c', wind: '8', light: 'h', dark: 'i', heal: '9', buff: 'h', debuff: 'd', spore: 'i', bolt: 'h', bubble: 'c', gear: '4', whirl: 'c' }[f.type]; if (gc) glowAt(x, y, Math.max(26, s * 0.8), gc, 0.55 * Math.sin(t * Math.PI)); }
      if (f.type === 'bolt') {               // いなずま / lightning
        const q = Math.floor(G.t * 30), fade = t < 0.7 ? 1 : (1 - t) / 0.3; ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
        for (let pass = 0; pass < 2; pass++) { ctx.strokeStyle = rgba(pass ? '5' : 'h', (pass ? 0.95 : 0.5) * fade); ctx.lineWidth = pass ? 1.1 : 3.4; ctx.beginPath(); ctx.moveTo(x + (hash(q) - 0.5) * 40, -2); for (let i = 1; i <= 7; i++) ctx.lineTo(i === 7 ? x : x + (hash(q + i * 3) - 0.5) * 30 * (1 - i / 14), y * i / 7); ctx.stroke(); }
        ctx.globalCompositeOperation = 'source-over'; pxRing(x, y, t * s * 0.6, 'h'); for (let i = 0; i < 8; i++) P(x + Math.cos(i * 0.8 + q) * s * 0.5 * t, y + Math.sin(i * 0.8 + q) * s * 0.35 * t, 2, i % 2 ? '5' : 'h'); return;
      }
      if (f.type === 'bubble') {             // あわ / bubbles
        for (let i = 0; i < 14; i++) { const u = (t * 1.2 + hash(i)) % 1, r = 1 + Math.floor(hash(i + 7) * 3), px = Math.round(x + (hash(i + 20) - 0.5) * s + Math.sin(u * 7 + i) * 3), py = Math.round(y + s * 0.5 - u * s * 1.1); if (u > t * 1.4) continue; bubbleAt(px, py, r + 0.8, i % 3 ? 'c' : '5'); }
        return;
      }
      if (f.type === 'gear') {               // 回る歯車が通りぬける / a spinning cog cuts through
        const r = s * 0.4 * Math.sin(Math.min(1, t * 1.8) * Math.PI * 0.5) * (t > 0.75 ? (1 - t) / 0.25 : 1), a0 = t * 10, n = 9, gx = x + (0.5 - t) * s * 0.7; ctx.fillStyle = PAL['4']; ctx.beginPath();
        for (let q = 0; q < n * 4; q++) { const a = a0 + q / (n * 4) * 6.2832, rr = (q % 4 < 2) ? r : r * 0.78; ctx.lineTo(gx + Math.cos(a) * rr, y + Math.sin(a) * rr); }
        ctx.closePath(); ctx.moveTo(gx + r * 0.35, y); ctx.arc(gx, y, r * 0.35, 0, 6.2832, true); ctx.fill('evenodd'); ctx.strokeStyle = PAL['2']; ctx.lineWidth = 0.8; ctx.stroke();
        for (let i = 0; i < 10; i++) P(gx + s * 0.2 + hash(i) * s * 0.5, y - s * 0.3 + hash(i + 4) * s * 0.6, 1, i % 2 ? '5' : 'h'); return;
      }
      if (f.type === 'whirl') { for (let k = 0; k < 3; k++) for (let i = 0; i < 30; i++) { const u = i / 30, a = u * 9 + t * 12 + k * 2.1, rr = u * s * 0.6; if (u > t * 1.6) continue; P(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.45, u > 0.6 ? 2 : 1, k === 1 ? '5' : 'c'); } return; }
      if (f.type === 'slash' || f.type === 'bite') { for (let k = 0; k < (f.type === 'bite' ? 2 : 3); k++) { const n = Math.round(s * 0.9); for (let i = 0; i < n; i++) { const u = i / n; if (u > t * 1.4 || u < t * 1.4 - 0.7) continue; const ox = (k - 1) * 6; if (f.type === 'bite') P(x - s * 0.35 + u * s * 0.7, y + (k ? 1 : -1) * (s * 0.3 * (1 - t)) + (k ? -1 : 1) * Math.abs((i % 6) - 3), 2, '5'); else P(x + s * 0.4 - u * s * 0.8 + ox, y - s * 0.4 + u * s * 0.8, 2, k === 1 ? '5' : 'g'); } } }
      else if (f.type === 'fire' || f.type === 'spore' || f.type === 'heal' || f.type === 'buff' || f.type === 'debuff') {
        const cols = { fire: ['j', 'h', '5'], spore: ['i', '9', 'i'], heal: ['8', '9', '5'], buff: ['h', '5', 'j'], debuff: ['i', 'd', 'f'] }[f.type], down = f.type === 'debuff' || f.type === 'spore';
        for (let i = 0; i < 14; i++) { const u = (t + hash(i)) % 1, px = x + (hash(i + 20) - 0.5) * s * 0.9 + Math.sin(u * 6 + i) * 2, py = down ? y - s * 0.4 + u * s * 0.8 : y + s * 0.4 - u * s * 0.8; if (u < t) P(px, py, u < 0.5 ? 3 : u < 0.8 ? 2 : 1, cols[i % 3]); }
      }
      else if (f.type === 'ice') { for (let i = 0; i < 5; i++) { const px = x + (hash(i) - 0.5) * s * 0.8, py = y + (hash(i + 9) - 0.5) * s * 0.7, r = Math.round((t < 0.6 ? t / 0.6 : 1) * 5); if (t < 0.75) { for (let j = -r; j <= r; j++) { ctx.fillStyle = PAL[j < 0 ? '5' : 'c']; ctx.fillRect(Math.round(px - (r - Math.abs(j)) / 2), Math.round(py + j), Math.max(1, r - Math.abs(j)), 1); } } else for (let j = 0; j < 4; j++) P(px + Math.cos(j * 1.6 + i) * (t - 0.75) * 40, py + Math.sin(j * 1.6 + i) * (t - 0.75) * 40, 1, 'c'); } }
      else if (f.type === 'wind') { for (let k = 0; k < 4; k++) for (let i = 0; i < 22; i++) { const u = i / 22, px = x - s * 0.6 + (u * 0.5 + t * 0.9) * s * 1.1 + k * 3, py = y - s * 0.35 + k * s * 0.22 + Math.sin(u * 6 + t * 10 + k) * 3; if (px < x + s * 0.65) P(px, py, 1, k % 2 ? '9' : '5'); } }
      else if (f.type === 'light') { pxRing(x, y, t * s * 0.7, 'h'); pxRing(x, y, t * s * 0.5, '5'); if (t < 0.6) { ctx.fillStyle = PAL['5']; ctx.fillRect(Math.round(x - 1), Math.round(y - s * 0.6), 2, Math.round(s * 1.2)); ctx.fillRect(Math.round(x - s * 0.6), Math.round(y - 1), Math.round(s * 1.2), 2); } }
      else if (f.type === 'dark') { for (let i = 0; i < 12; i++) { const u = (t + hash(i)) % 1; P(x + (hash(i + 5) - 0.5) * s, y - s * 0.5 + u * s, 2, i % 2 ? 'i' : '0'); } }
    }
    function wrapWords(str, maxW) {         // 空白のある文は、空白の所で折る(「ダ / メージ」のように語の途中で折らない)/ break at spaces when the text has them
      const out = []; for (const para of String(str).split('\n')) { let cur = ''; for (const wd of para.split(/(?<= )/)) { if (cur && measure(cur + wd.replace(/\s+$/, '')) > maxW) { out.push(cur.replace(/\s+$/, '')); cur = wd; } else cur += wd; } out.push(cur.replace(/\s+$/, '')); }
      return out.reduce((a, l) => a.concat(measure(l) > maxW ? wrap(l, maxW) : [l]), []);
    }
    function drawParts(V) {                 // 飛び散る粒(歯車・あわ・火花・かけら)/ burst particles
      const dt = Math.max(0, Math.min(0.05, G.t - V.pt)); V.pt = G.t; if (!V.parts.length) return;
      V.parts = V.parts.filter(p => G.t - p.t < p.life);
      for (const p of V.parts) {
        const drag = Math.exp(-2.4 * dt); p.vx *= drag; p.vy = p.vy * drag + (p.kind === 'bubble' ? -34 : p.kind === 'gear' ? 50 : 16) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const u = (G.t - p.t) / p.life, rx = Math.round(p.x), ry = Math.round(p.y); ctx.globalAlpha = u > 0.7 ? Math.max(0, (1 - u) / 0.3) : 1; ctx.fillStyle = PAL[p.col] || PAL['5'];
        if (p.kind === 'gear') ctx.drawImage(cogImg(p.r, p.col)[Math.floor(G.t * 7 + p.ph) % 2], rx - p.r, ry - p.r);
        else if (p.kind === 'bubble') bubbleAt(p.x, p.y, p.r + 0.8, p.col);
        else if (p.kind === 'shard') { ctx.fillRect(rx, ry, 2 + (p.r > 1 ? 1 : 0), 1); ctx.fillRect(rx, ry + 1, 1 + (p.r > 1 ? 1 : 0), 1); }
        else { const sp = Math.hypot(p.vx, p.vy) || 1, l = Math.max(1, Math.min(4, Math.round(sp / 28))); for (let k = 0; k < l; k++) ctx.fillRect(Math.round(p.x - p.vx / sp * k), Math.round(p.y - p.vy / sp * k), 1, 1); }
      }
      ctx.globalAlpha = 1;
    }
    function drawPops(V) {                  // 傷の数字。data.look.battle があると、大きく弾んで出る / damage numbers
      const dur = JU ? 0.95 : 0.75; V.pops = V.pops.filter(p => G.t - p.t < dur);
      V.pops.forEach(p => {
        const u = (G.t - p.t) / dur;
        if (!JU || JU.numbers === false) { textO(p.txt, p.x, p.y - 10 - Math.sin(Math.min(1, u * 2) * Math.PI * 0.5) * 10, p.col, 'center', 11); return; }
        const px = (p.small ? 11 : p.big ? 21 : 15) * (u < 0.12 ? 1.6 - u / 0.12 * 0.6 : 1), x = p.x + (p.dx || 0), y = p.y - 6 - (p.up || 0) - Math.sin(Math.min(1, u * 1.5) * Math.PI * 0.5) * 14;
        ctx.globalAlpha = u > 0.78 ? Math.max(0, (1 - u) / 0.22) : 1; font(px); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = px * 0.34; ctx.strokeStyle = PAL['0']; ctx.strokeText(p.txt, x, y + 0.8); ctx.strokeText(p.txt, x, y);
        ctx.fillStyle = PAL[p.col] || p.col; ctx.fillText(p.txt, x, y);
        ctx.globalAlpha = 1;
      });
    }
    /* 舞台の形の戦闘(data.look.battle.layout: 'stage'):背景が画面いっぱい、左に一行、右に敵、下に小さな札 / stage-style battle screen */
    function drawBattleStage() {
      const V = G.battle, B = V.B, en = V.enter, eu = !en ? 1 : en.t == null ? 0 : Math.max(0, Math.min(1, (G.t - en.t) / en.dur));
      drawBack(V.back, false);
      const vt = G.t - V.veil; if (vt < 0.7) { ctx.globalAlpha = 0.55 * Math.sin(vt / 0.7 * Math.PI); ctx.fillStyle = PAL['0']; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      if (en) { ctx.globalAlpha = 0.55 * (1 - Math.max(0, (eu - 0.5) / 0.3)); ctx.fillStyle = PAL['0']; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      const fadeDur = V.group.death ? 0.8 : 0.35;
      V.enemies.forEach((e, i) => {
        const a = e.dead ? Math.max(0, 1 - (G.t - e.deadT) / fadeDur) : Math.min(1, (G.t - V.t0) * 4); if (a <= 0) return;
        const art = e.img.def || {}, sc = e.img.sc || 1, hitT = G.t - e.flash, dy = e.dying;
        const lun = G.t - e.lunge < 0.26 ? -Math.round(Math.sin((G.t - e.lunge) / 0.26 * Math.PI) * 10) : 0;
        const kb = hitT < 0.3 ? Math.round(Math.sin(hitT / 0.3 * Math.PI) * 4 + Math.sin(hitT * 80) * 1.5) : 0;
        const fl = e.dead ? 0 : Math.round(Math.sin(G.t * (art.float ? 1.2 : 2.2) + i * 1.7) * (art.float || 1));
        let bx = Math.round(e.x - e.img.w / 2) + lun + kb, by = e.y - e.img.h + fl;
        if (en) bx += Math.round(Math.pow(1 - Math.min(1, eu / 0.55), 2) * 150);
        const cxx = bx + e.img.w / 2, cyy = by + e.img.h / 2, sw = e.img.w * 0.42;
        ctx.globalAlpha = 0.3 * a; ctx.fillStyle = PAL['0']; ctx.beginPath(); ctx.ellipse(cxx, e.y + 3, sw, Math.max(2, sw * 0.13), 0, 0, 6.2832); ctx.fill(); ctx.globalAlpha = a;
        if (dy) {                            // 撃破の演出:ふるえ・点滅・割れ目からもれる光 / defeat: shudder, blink, light through the cracks
          const u = Math.min(1, (G.t - dy.t) / dy.dur), jx = Math.round(Math.sin(G.t * 71) * (1 + u * 3)), jy = Math.round(Math.cos(G.t * 53) * u * 2);
          ctx.drawImage(e.img.cv, bx + jx, by + jy); if (Math.floor(G.t * (6 + u * 10)) % 2) { ctx.globalAlpha = 0.3 + u * 0.55; ctx.drawImage(e.img.white, bx + jx, by + jy); ctx.globalAlpha = 1; }
          ctx.globalCompositeOperation = 'lighter';
          for (let k = 0; k < 9; k++) { const an = k * 0.698 + G.t * 0.5 + Math.sin(k * 3.1) * 0.3, len = (30 + 170 * u) * (0.6 + 0.4 * hsh(k + 60)), hw = 0.03 + 0.05 * u, g = ctx.createRadialGradient(cxx, cyy, 0, cxx, cyy, len); g.addColorStop(0, rgba('5', 0.5 * u + 0.12)); g.addColorStop(1, rgba(k % 2 ? 'h' : 'c', 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cxx, cyy); ctx.lineTo(cxx + Math.cos(an - hw) * len, cyy + Math.sin(an - hw) * len); ctx.lineTo(cxx + Math.cos(an + hw) * len, cyy + Math.sin(an + hw) * len); ctx.closePath(); ctx.fill(); }
          ctx.globalCompositeOperation = 'source-over'; glowAt(cxx, cyy, 30 + 70 * u, '5', 0.25 + 0.5 * u);
        } else if (e.dead && V.group.death) { // 横に割れてくずれる / break into slices
          const u = (G.t - e.deadT) / fadeDur; for (let yy = 0; yy < e.img.h; yy += 5) { const dir = (yy / 5) % 2 ? 1 : -1; ctx.drawImage(u < 0.25 ? e.img.white : e.img.cv, 0, yy, e.img.w, 5, bx + dir * u * 46, by + yy + u * u * 26, e.img.w, 5); }
        } else { ctx.drawImage(e.img.cv, bx, by); if (hitT < 0.1 || (e.dead && G.t - e.deadT < 0.12)) ctx.drawImage(e.img.white, bx, by); }
        if (en && eu < 0.8) { ctx.globalAlpha = a * (1 - Math.max(0, (eu - 0.55) / 0.25)); ctx.drawImage(darkOf(e.img), bx, by); }
        ctx.globalAlpha = 1;
        if (!e.dead && art.lights) for (const l of art.lights) glowAt(bx + 1 + l[0] * sc, by + 1 + l[1] * sc, l[2] * sc * (dy ? 1.5 : 1), l[3] || 'h', (l[4] || 0.4) * (0.72 + 0.28 * Math.sin(G.t * 2.4 + l[0])) * (en ? Math.max(0.2, (eu - 0.3) / 0.7) : 1));
        if (!e.dead && !en) Object.keys(e.states).forEach((s, k) => { ctx.fillStyle = PAL['0']; ctx.fillRect(e.x - 6 + k * 7, by - 7, 6, 6); ctx.fillStyle = PAL[data.states[s].icon || 'i']; ctx.fillRect(e.x - 5 + k * 7, by - 6, 4, 4); });
        if (V.cursor && V.cursor.s === 'enemy' && V.cursor.i === i) { const cy = by - 12 + Math.floor(G.t * 3) % 2; ctx.fillStyle = PAL['0']; ctx.fillRect(e.x - 5, cy - 1, 11, 3); ctx.fillStyle = PAL['h']; ctx.fillRect(e.x - 4, cy, 9, 2); ctx.fillRect(e.x - 3, cy + 2, 7, 1); ctx.fillRect(e.x - 2, cy + 3, 5, 1); ctx.fillRect(e.x - 1, cy + 4, 3, 1); ctx.fillRect(e.x, cy + 5, 1, 1); }
      });
      B.allies.forEach((al, i) => {          // 一行(横向きの絵を 2 倍にして立たせる)/ the party, standing on the left
        const v = V.allies[i], p = allyPos(i), dead = v.hp <= 0, act = V.actor === i && !dead, hitT = G.t - v.hit, gt = G.t - v.glow;
        const bt = data.actors[al.id].battler, img = bt ? enemyImg(bt) : bigChar(data.actors[al.id].char, 'right', act ? (Math.floor(G.t * 8) % 2) : 0), iw = bt ? img.w : 32, ih = bt ? img.h : 32;
        const x = p.x - Math.round(iw / 2) + (act ? 10 : 0) - (hitT < 0.3 ? Math.round(Math.sin(hitT / 0.3 * Math.PI) * 6) : 0), y = p.y - ih + (dead ? 0 : Math.round(Math.sin(G.t * 2 + i * 2.1) * 0.6)) - (act ? Math.round(Math.abs(Math.sin(G.t * 9)) * 2) : 0);
        ctx.globalAlpha = 0.3; ctx.fillStyle = PAL['0']; ctx.beginPath(); ctx.ellipse(x + iw / 2, p.y - 1, 11, 2.5, 0, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1;
        if (dead) { ctx.save(); ctx.globalAlpha = 0.8; ctx.translate(p.x, p.y - iw / 2 + 2); ctx.rotate(-1.5708); ctx.drawImage(img.cv, -Math.round(ih / 2), -Math.round(iw / 2)); ctx.restore(); }
        else { ctx.drawImage(img.cv, x, y); if (hitT < 0.1) ctx.drawImage(img.white, x, y); if (gt < 0.45) glowAt(x + iw / 2, y + ih / 2, 26, v.col, 0.6 * (1 - gt / 0.45)); }
        Object.keys(v.states).forEach((s, k) => { ctx.fillStyle = PAL['0']; ctx.fillRect(x + 6 + k * 7, y - 8, 6, 6); ctx.fillStyle = PAL[data.states[s].icon || 'i']; ctx.fillRect(x + 7 + k * 7, y - 7, 4, 4); });
        const x16 = x + Math.round(iw / 2) - 16;
        if (V.cursor && V.cursor.s === 'ally' && V.cursor.i === i) { const cy = y - 9 + Math.floor(G.t * 3) % 2; ctx.fillStyle = PAL['h']; ctx.fillRect(x16 + 12, cy, 9, 2); ctx.fillRect(x16 + 13, cy + 2, 7, 1); ctx.fillRect(x16 + 14, cy + 3, 5, 1); ctx.fillRect(x16 + 15, cy + 4, 3, 1); ctx.fillRect(x16 + 16, cy + 5, 1, 1); }
      });
      drawBack(V.back, true);
      V.fx = V.fx.filter(f => G.t - f.t < f.dur); V.fx.forEach(drawFx); drawParts(V); drawPops(V);
      if (en) {                              // 登場の題字 / entrance title card
        const bar = 15 * Math.min(1, eu / 0.15) * (1 - Math.max(0, (eu - 0.92) / 0.08)), tu = Math.max(0, Math.min(1, (eu - 0.5) / 0.14)), al = tu * (1 - Math.max(0, (eu - 0.9) / 0.1));
        ctx.fillStyle = PAL['0']; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
        if (al > 0) {
          const ti = en.title, px = 19; font(px); const tw = ctx.measureText(ti).width, x = 22 - (1 - tu) * 26, y = 30, g = ctx.createLinearGradient(0, 0, W * 0.8, 0); g.addColorStop(0, rgba('0', 0.7 * al)); g.addColorStop(1, rgba('0', 0));
          ctx.fillStyle = g; ctx.fillRect(0, y - 8, W * 0.8, 48); ctx.globalAlpha = al;
          ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = PAL['0']; ctx.strokeText(ti, x, y); ctx.fillStyle = PAL['5']; ctx.fillText(ti, x, y);
          ctx.fillStyle = PAL['h']; ctx.fillRect(x, y + px + 5, Math.round((tw + 16) * tu), 1); ctx.fillRect(x, y - 5, Math.round((tw + 16) * tu * 0.4), 1);
          if (en.sub) textO(en.sub, x + 1, y + px + 9, 'h', 'left', 8); ctx.globalAlpha = 1;
        }
        return;
      }
      const n = B.allies.length, cw = Math.min(72, Math.floor((W - 96) / Math.max(1, n)) - 3), x0 = W - 4 - n * cw - (n - 1) * 3;
      B.allies.forEach((a, i) => {           // 下の札:名前・HP・MP / status cards
        const v = V.allies[i], sel = V.actor === i || (V.cursor && V.cursor.s === 'ally' && V.cursor.i === i), x = x0 + i * (cw + 3), y = 150 - (sel ? 3 : 0), dead = v.hp <= 0, low = v.hp / a.base.hp < 0.3, col = dead ? 'd' : low ? 'h' : '5';
        win(x, y, cw, 27); if (sel) { ctx.fillStyle = PAL['h']; ctx.fillRect(x + 2, y, cw - 4, 1); }
        if (G.t - v.hit < 0.3 && Math.floor(G.t * 20) % 2) { ctx.globalAlpha = 0.5; ctx.fillStyle = PAL['d']; ctx.fillRect(x + 2, y + 2, cw - 4, 23); ctx.globalAlpha = 1; }
        if (G.t - v.glow < 0.4) { ctx.globalAlpha = 0.45 * (1 - (G.t - v.glow) / 0.4); ctx.fillStyle = PAL[v.col]; ctx.fillRect(x + 2, y + 2, cw - 4, 23); ctx.globalAlpha = 1; }
        text(fit(L(a.name), cw - 12, 9), x + 6, y + 3, col, 'left', 9);
        text('HP', x + 6, y + 14.5, 'f', 'left', 6); text(String(v.hp), x + 34, y + 13, col, 'right', 8); bar(x + 37, y + 16, cw - 43, v.hp, a.base.hp, low ? 'd' : '8');
        text('MP', x + 6, y + 21, 'f', 'left', 5); text(String(v.mp), x + 34, y + 20.5, dead ? 'd' : 'g', 'right', 6); bar(x + 37, y + 22, cw - 43, v.mp, a.base.mp, 'c');
      });
      if (V.msg) { const lines = wrapWords(V.msg, W - 40), mw = Math.min(W - 12, Math.ceil(Math.max.apply(null, lines.map(l => measure(l)))) + 26); win(Math.round((W - mw) / 2), 4, mw, 9 + lines.length * LH); lines.forEach((l, i) => text(l, W / 2, 9 + i * LH, '5', 'center')); }
    }
    function drawBattle() {
      if (STAGE) return drawBattleStage();
      const V = G.battle, B = V.B; drawBack(V.back, false);
      const vt = G.t - V.veil; if (vt < 0.7) { ctx.globalAlpha = 0.6 * Math.sin(vt / 0.7 * Math.PI); ctx.fillStyle = PAL['0']; ctx.fillRect(0, 0, W, 114); ctx.globalAlpha = 1; }
      V.enemies.forEach((e, i) => {
        let a = e.dead ? Math.max(0, 1 - (G.t - e.deadT) / 0.35) : Math.min(1, (G.t - V.t0) * 4); if (a <= 0) return;
        const lun = G.t - e.lunge < 0.22 ? Math.round(Math.sin((G.t - e.lunge) / 0.22 * Math.PI) * 5) : 0, hit = G.t - e.flash < 0.25 ? Math.round(Math.sin((G.t - e.flash) * 70) * 2) : 0;
        const bx = Math.round(e.x - e.img.w / 2) + hit, by = e.y - e.img.h + lun + (e.dead ? 0 : Math.round(Math.sin(G.t * 2.2 + i * 1.7) * 1));
        ctx.globalAlpha = a; ctx.drawImage(e.img.cv, bx, by); if (G.t - e.flash < 0.1 || (e.dead && G.t - e.deadT < 0.12)) ctx.drawImage(e.img.white, bx, by); ctx.globalAlpha = 1;
        if (!e.dead) Object.keys(e.states).forEach((s, k) => { ctx.fillStyle = PAL['0']; ctx.fillRect(e.x - 6 + k * 7, by - 7, 6, 6); ctx.fillStyle = PAL[data.states[s].icon || 'i']; ctx.fillRect(e.x - 5 + k * 7, by - 6, 4, 4); });
        if (V.cursor && V.cursor.s === 'enemy' && V.cursor.i === i) { const cy = by - 12 + Math.floor(G.t * 3) % 2; ctx.fillStyle = PAL['0']; ctx.fillRect(e.x - 5, cy - 1, 11, 3); ctx.fillStyle = PAL['h']; ctx.fillRect(e.x - 4, cy, 9, 2); ctx.fillRect(e.x - 3, cy + 2, 7, 1); ctx.fillRect(e.x - 2, cy + 3, 5, 1); ctx.fillRect(e.x - 1, cy + 4, 3, 1); ctx.fillRect(e.x, cy + 5, 1, 1); }
      });
      drawBack(V.back, true);
      win(BW.cx, BW.cy, BW.cw, BW.h); cmdLabels().forEach((c, i) => text(c.label, BW.cx + 14, BW.cy + 5 + i * 11, 'f'));
      win(BW.sx, BW.sy, BW.sw, BW.h);
      B.allies.forEach((a, i) => {
        const v = V.allies[i], y = BW.sy + 5 + i * 13, x = BW.sx, dead = v.hp <= 0, hit = G.t - v.hit < 0.3, glow = G.t - v.glow < 0.4;
        if (hit && Math.floor(G.t * 20) % 2) { ctx.fillStyle = PAL['d']; ctx.fillRect(x + 4, y - 1, BW.sw - 8, 12); }
        if (glow) { ctx.globalAlpha = 0.5 * (1 - (G.t - v.glow) / 0.4); ctx.fillStyle = PAL[v.col]; ctx.fillRect(x + 4, y - 1, BW.sw - 8, 12); ctx.globalAlpha = 1; }
        if (V.actor === i || (V.cursor && V.cursor.s === 'ally' && V.cursor.i === i)) cursorAt(x + 6, y + 2);
        const col = dead ? 'd' : v.hp / a.base.hp < 0.3 ? 'h' : '5';
        text(fit(L(a.name), 46), x + 14, y, col); text('HP', x + 62, y, 'f'); text(String(v.hp), x + 101, y, col, 'right'); bar(x + 104, y + 4, 28, v.hp, a.base.hp, v.hp / a.base.hp < 0.3 ? 'd' : '8');
        text('MP', x + 138, y, 'f'); text(String(v.mp), x + 170, y, dead ? 'd' : '5', 'right'); bar(x + 173, y + 4, 18, v.mp, a.base.mp, 'c');
        Object.keys(v.states).forEach((s, k) => { ctx.fillStyle = PAL['0']; ctx.fillRect(x + 195 + k * 7, y + 2, 6, 6); ctx.fillStyle = PAL[data.states[s].icon || 'i']; ctx.fillRect(x + 196 + k * 7, y + 3, 4, 4); });
      });
      V.fx = V.fx.filter(f => G.t - f.t < f.dur); V.fx.forEach(drawFx); drawParts(V); drawPops(V);
      if (V.msg) { const lines = wrap(V.msg, W - 28); win(6, 4, W - 12, 9 + lines.length * LH); lines.forEach((l, i) => text(l, 14, 9 + i * LH)); }
    }

    /* ================= メニュー・店・宿 / menus, shop, inn ================= */
    function statLine(m) { const s = R.memberStats(data, m); return s; }
    function drawParty(x, y, w, sel) {
      const pt = st().party; win(x, y, w, pt.length * 25 + 9);
      pt.forEach((m, i) => {
        const s = statLine(m), a = data.actors[m.id], yy = y + 6 + i * 25;
        ctx.drawImage(charImg(a.char, 'down', 0, false), x + 8, yy + 2);
        if (sel === i) cursorAt(x + 2, yy + 7);
        text(L(a.name), x + 30, yy, '5'); text(L(sys('lv')) + ' ' + m.lv, x + 86, yy, 'h');
        text('HP', x + 30, yy + 12, 'f'); text(m.hp + '/' + s.hp, x + 92, yy + 12, m.hp / s.hp < 0.3 ? 'h' : '5', 'right'); bar(x + 96, yy + 16, 26, m.hp, s.hp, '8');
        text('MP', x + 130, yy + 12, 'f'); text(m.mp + '/' + s.mp, x + 186, yy + 12, '5', 'right'); bar(x + 190, yy + 16, 20, m.mp, s.mp, 'c');
        text(fit(L(a.job || ''), w - 126), x + 118, yy, 'g');
      });
    }
    function infoWin(lines) { win(6, 132, W - 12, 43); lines.slice(0, 3).forEach((l, i) => text(fit(l, W - 30), 14, 137 + i * 12, i ? 'g' : '5')); }
    function goldWin(x, y, w) { win(x, y, w, 30); text(st().gold + L(data.meta.currency || 'G'), x + w - 8, y + 4, 'h', 'right'); const t = Math.floor(st().time); text(Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'), x + w - 8, y + 16, 'g', 'right'); }
    async function pickMember(o) {
      const pt = st().party, sel = { i: 0 };
      const i = await choose(pt.map(m => ({ label: L(data.actors[m.id].name) })), Object.assign({ x: 86, y: 6, w: 228, h: pt.length * 25 + 9, lh: 25, onMove: q => sel.i = q, draw: m => drawParty(86, 6, 228, m.idx) }, o || {}));
      return i;
    }
    function equipDiff(m, itemId, slot) {
      const before = R.memberStats(data, m), tmp = { id: m.id, lv: m.lv, equip: Object.assign({}, m.equip) }; if (itemId) tmp.equip[slot] = itemId; else delete tmp.equip[slot];
      const after = R.memberStats(data, tmp), out = [];
      for (const k of R.STATS) if (after[k] !== before[k]) out.push((sys(k) ? L(sys(k)) : k.toUpperCase()) + ' ' + before[k] + '→' + after[k]);
      return { text: out.join('  '), gain: R.STATS.reduce((s, k) => s + (after[k] - before[k]), 0) };
    }
    async function mainMenu() {
      sfx('ok'); let idx = 0;
      const panel = push({ kind: 'panel', draw() { drawParty(86, 6, 228, -1); goldWin(6, 92, 76); win(86, 132, 228, 17); text(L(G.map.name), 94, 135, 'g'); } });
      try {
        for (; ;) {
          idx = await choose(['mItem', 'mSkill', 'mEquip', 'mStatus', 'mSave', 'mOption'].map(k => ({ label: L(sys(k)) })), { x: 6, y: 6, w: 76, idx });
          if (idx < 0) break;
          if (idx === 0) { if (await itemMenu() === 'close') break; }
          else if (idx === 1) await skillMenu();
          else if (idx === 2) await equipMenu();
          else if (idx === 3) await statusMenu();
          else if (idx === 4) { const ok = saveGame(); sfx(ok ? 'save' : 'error'); await notice(L(sys(ok ? 'saved' : 'saveFail')), 900); }
          else if (idx === 5) { if (await optionMenu() === 'title') { pop(panel); await fadeTo(1, 300); title(); return; } }
        }
      } finally { pop(panel); }
    }
    async function itemMenu() {
      let idx = 0;
      for (; ;) {
        const ids = Object.keys(st().items); if (!ids.length) { sfx('error'); await notice(L(sys('noItems')), 800); return; }
        const list = ids.map(id => ({ label: itemName(id), right: '×' + st().items[id], id, color: data.items[id].use || data.items[id].field ? '5' : 'g' })); let cur = list[0];
        const info = push({ kind: 'panel', draw() { infoWin([L(data.items[cur.id].desc || '')]); } });
        idx = await choose(list, { x: 86, y: 6, w: 228, rows: 9, h: 124, idx, onMove: q => cur = list[q] }); pop(info);
        if (idx < 0) return; const it = data.items[list[idx].id];
        if (it.field) { R.addItem(st(), list[idx].id, -1); G.ui.length = 0; await exec(it.field); return 'close'; }
        if (!it.use) { sfx('error'); continue; }
        for (; ;) {
          if (!(st().items[list[idx].id] > 0)) break;
          const t = await pickMember({ title: itemName(list[idx].id) + ' ×' + st().items[list[idx].id] }); if (t < 0) break;
          const r = R.useOnMap(data, st(), 0, { item: list[idx].id }, t); sfx(r.ok ? 'heal' : 'error');
        }
      }
    }
    async function skillMenu() {
      for (; ;) {
        const u = await pickMember(); if (u < 0) return; const m = st().party[u], ids = R.memberSkills(data, m);
        if (!ids.length) { sfx('error'); await notice(L(sys('noSkills')), 800); continue; }
        for (; ;) {
          const list = ids.map(id => { const s = data.skills[id]; return { label: L(s.name), right: 'MP ' + (s.mp || 0), disabled: !s.menu || (s.mp || 0) > m.mp, id }; }); let cur = list[0];
          const info = push({ kind: 'panel', draw() { infoWin([L(data.skills[cur.id].desc || ''), L(data.actors[m.id].name) + '  MP ' + m.mp]); } });
          const j = await choose(list, { x: 86, y: 6, w: 228, rows: 9, h: 124, onMove: q => cur = list[q] }); pop(info); if (j < 0) break;
          const s = data.skills[list[j].id];
          if (s.target === 'allies') { const r = R.useOnMap(data, st(), u, { skill: list[j].id }, 0); sfx(r.ok ? 'heal' : 'error'); }
          else for (; ;) { if ((s.mp || 0) > m.mp) break; const t = await pickMember({ title: L(s.name) }); if (t < 0) break; const r = R.useOnMap(data, st(), u, { skill: list[j].id }, t); sfx(r.ok ? 'heal' : 'error'); }
        }
      }
    }
    async function equipMenu() {
      for (; ;) {
        const u = await pickMember(); if (u < 0) return; const m = st().party[u], slots = Object.keys(data.slots); let si = 0;
        for (; ;) {
          const head = push({ kind: 'panel', draw() { const s = R.memberStats(data, m); win(86, 6, 228, 30); text(L(data.actors[m.id].name), 94, 10, 'h'); text('HP ' + s.hp + '  MP ' + s.mp, 306, 11, 'g', 'right', 8); text(['atk', 'def', 'mag', 'spd'].map(k => L(sys(k)) + ' ' + s[k]).join('  '), 94, 23, 'g', 'left', 8); } });
          si = await choose(slots.map(sl => ({ label: L(data.slots[sl]), right: m.equip[sl] ? itemName(m.equip[sl]) : L(sys('none')) })), { x: 86, y: 38, w: 228, idx: si });
          if (si < 0) { pop(head); break; }
          const slot = slots[si], cand = Object.keys(st().items).filter(id => data.items[id].equip && data.items[id].equip.slot === slot && R.canEquip(data, m, id));
          const list = cand.map(id => ({ label: itemName(id), right: '×' + st().items[id], id })); if (m.equip[slot]) list.push({ label: L(sys('remove')), id: null }); let cur = list[0];
          if (!list.length) { sfx('error'); pop(head); continue; }
          const info = push({ kind: 'panel', draw() { infoWin([cur.id ? L(data.items[cur.id].desc || '') : L(sys('remove')), equipDiff(m, cur.id, slot).text]); } });
          const j = await choose(list, { x: 86, y: 38 + slots.length * 12 + 12, w: 228, rows: 4, onMove: q => cur = list[q] }); pop(info); pop(head);
          if (j < 0) continue; if (list[j].id) R.equip(data, st(), m, list[j].id); else R.unequip(data, st(), m, slot); sfx('buy');
        }
      }
    }
    async function statusMenu() {
      let u = 0;
      for (; ;) {
        u = await pickMember({ idx: u }); if (u < 0) return; const m = st().party[u], a = data.actors[m.id], s = R.memberStats(data, m);
        const pg = push({ kind: 'status', draw() {
          win(6, 6, W - 12, H - 12); ctx.drawImage(charImg(a.char, 'down', Math.floor(G.t * 3) % 2 * 1, false), 16, 14);
          text(L(a.name), 38, 12, 'h', 'left', 11); text(L(a.job || ''), 38, 25, 'g'); text(L(sys('lv')) + ' ' + m.lv, 176, 12, '5', 'left', 11); text(L(sys('next')) + ' ' + Math.max(0, R.expNeed(data, m.lv) - m.exp), 176, 25, 'g');
          text('HP ' + m.hp + '/' + s.hp, 16, 42); text('MP ' + m.mp + '/' + s.mp, 100, 42);
          ['atk', 'def', 'mag', 'spd'].forEach((k, i) => { text(L(sys(k)), 16, 58 + i * 12, 'g'); text(String(s[k]), 96, 58 + i * 12, '5', 'right'); });
          Object.keys(data.slots).forEach((sl, i) => { text(L(data.slots[sl]), 16, 112 + i * 12, 'g'); text(m.equip[sl] ? itemName(m.equip[sl]) : L(sys('none')), 68, 112 + i * 12, '5'); });
          text(L(sys('mSkill')), 176, 44, 'h'); R.memberSkills(data, m).forEach((id, i) => { text(L(data.skills[id].name), 176, 58 + i * 12, '5'); text('MP ' + (data.skills[id].mp || 0), W - 16, 58 + i * 12, 'g', 'right'); });
        } });
        let k; do { k = await waitKey(); } while (k !== 'ok' && k !== 'cancel'); pop(pg);
      }
    }
    async function optionMenu() {
      let i = 0;
      for (; ;) {
        i = await choose([{ label: L(sys('optLang')) }, { label: fmt('optSound', { v: L(sys(AU.on ? 'on' : 'off')) }) }, { label: L(sys('optTitle')) }], { x: 86, y: 6, w: 150, idx: i });
        if (i < 0) return; if (i === 0) setLang(lang === 'ja' ? 'en' : 'ja'); else if (i === 1) setSound(!AU.on); else return 'title';
      }
    }
    async function shop(id) {
      const sh = data.shops[id]; let c = 0;
      const gw = push({ kind: 'panel', draw() { goldWin(6, 70, 74); win(6, 6, 74, 17); text(fit(L(sh.name), 62), 43, 9, 'h', 'center'); } });
      try {
        for (; ;) {
          c = await choose(['buy', 'sell', 'leave'].map(k => ({ label: L(sys(k)) })), { x: 6, y: 26, w: 74, idx: c });
          if (c !== 0 && c !== 1) break; let idx = 0;
          for (; ;) {
            const ids = c === 0 ? sh.items : Object.keys(st().items).filter(k => !data.items[k].key && data.items[k].price);
            if (!ids.length) { sfx('error'); await notice(L(sys('nothing')), 800); break; }
            const price = k => c === 0 ? data.items[k].price : Math.floor(data.items[k].price / 2);
            const list = ids.map(k => ({ label: itemName(k), right: price(k) + L(data.meta.currency || 'G'), disabled: c === 0 && price(k) > st().gold, id: k, rcolor: 'h' })); let cur = list[0];
            const info = push({ kind: 'panel', draw() {
              const it = data.items[cur.id], lines = [L(it.desc || ''), L(sys('own')) + ': ' + (st().items[cur.id] || 0) + (it.equip ? '  ' + st().party.filter(m => Object.values(m.equip).includes(cur.id)).map(m => 'E:' + L(data.actors[m.id].name)).join(' ') : '')];
              if (it.equip) lines.push(st().party.filter(m => R.canEquip(data, m, cur.id)).map(m => L(data.actors[m.id].name) + ' ' + (equipDiff(m, cur.id, it.equip.slot).text || '±0')).join(' / '));
              infoWin(lines);
            } });
            idx = await choose(list, { x: 84, y: 6, w: 230, rows: 10, idx, onMove: q => cur = list[q] }); pop(info);
            if (idx < 0) break; const k = list[idx].id, it = data.items[k];
            if (c === 0) {
              st().gold -= price(k); R.addItem(st(), k, 1); sfx('buy');
              const who = it.equip && st().party.find(m => R.canEquip(data, m, k) && m.equip[it.equip.slot] !== k && equipDiff(m, k, it.equip.slot).gain > 0);
              if (who) { const u = await say(null, fmt('equipNow', { a: L(data.actors[who.id].name) }), { hold: true }); const y = await yesNo(); pop(u); if (y) { R.equip(data, st(), who, k); sfx('levelup'); } }
            } else { st().gold += price(k); R.addItem(st(), k, -1); sfx('buy'); idx = Math.min(idx, ids.length - 2); if (idx < 0) break; }
          }
        }
      } finally { pop(gw); }
    }
    async function inn(price) {
      const u = await say('innkeeper', fmt('innAsk', { n: price }), { hold: true }); const y = await yesNo(); pop(u);
      if (!y) { await say('innkeeper', L(sys('innNo'))); return; }
      if (st().gold < price) { sfx('error'); await say('innkeeper', L(sys('innPoor'))); return; }
      st().gold -= price; const prev = G.musicId; await fadeTo(1, 400); music('inn'); R.fullHeal(data, st()); await pause(2200, true); saveGame(); music(prev); await fadeTo(0, 400);
      await say(null, L(sys('innDone')));
    }

    /* ================= セーブ・タイトル・おわり / save, title, ending ================= */
    const KEY = 'jrpg:' + data.meta.id;
    function saveGame() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, state: st() })); return true; } catch (e) { return false; } }
    function loadSave() { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && o.state && data.maps[o.state.map] && o.state.party.every(m => data.actors[m.id]) ? o.state : null; } catch (e) { return null; } }
    async function title() {
      G.ui.length = 0; G.mode = 'map'; G.battle = null; G.state = R.newState(data);
      const tm = data.meta.titleMap || data.meta.start; loadMap(tm.map, tm.x, tm.y, 'down', true); G.titleCam = { x: 0, y: 0 }; G.titleT = G.t; music('title'); G.fade = 1; fadeTo(0, 700);
      const art = push({ kind: 'title', draw() {
        const mw = G.map.rows[0].length * TS; G.titleCam.x = tm.x * TS + 16 - W / 2 + Math.sin((G.t - G.titleT) * 0.22) * Math.max(0, Math.min(40, (mw - W) / 2)); G.titleCam.y = 0;
        for (let j = 0; j < 46; j++) { ctx.fillStyle = PAL['0']; ctx.globalAlpha = 0.74 * (1 - j / 46); ctx.fillRect(0, H - 1 - j, W, 1); } ctx.globalAlpha = 1;
        const ti = L(data.meta.title), px = lang === 'ja' ? 24 : 22, y = 72; font(px); const tw = measure(ti, px);
        for (let j = 0; j < 52; j++) { ctx.fillStyle = PAL['0']; ctx.globalAlpha = 0.62 * Math.sin(j / 51 * Math.PI); ctx.fillRect(0, y - 9 + j, W, 1); } ctx.globalAlpha = 1;
        ctx.fillStyle = PAL['h']; ctx.fillRect(W / 2 - tw / 2 - 10, y - 3, tw + 20, 1); ctx.fillRect(W / 2 - tw / 2 - 10, y + px + 16, tw + 20, 1);
        textO(ti, W / 2, y, '5', 'center', px); textO(L(data.meta.subtitle || ''), W / 2, y + px + 4, 'h', 'center', 8);
        text(isTouch ? '' : L(sys('help')), W / 2, H - 11, 'g', 'center', 7); textO(L(data.meta.credit || ''), W - 4, 3, 'g', 'right', 6);
      } });
      for (; ;) {
        const sv = loadSave(), items = []; if (sv) items.push({ label: L(sys('cont')), k: 'c' }); items.push({ label: L(sys('newGame')), k: 'n' }); items.push({ label: lang === 'ja' ? 'English' : '日本語', k: 'l' });
        const i = await choose(items, { x: W / 2 - 48, y: 122, w: 96, cancel: false });
        if (items[i].k === 'l') { setLang(lang === 'ja' ? 'en' : 'ja'); continue; }
        await fadeTo(1, 400); pop(art); G.titleCam = null;
        if (items[i].k === 'c') { G.state = sv; loadMap(sv.map, sv.x, sv.y, sv.dir); await fadeTo(0, 400); return; }
        await newGame(); return;
      }
    }
    async function newGame(skipIntro) {
      G.state = R.newState(data); G.titleCam = null; const s = data.meta.start; G.mode = 'map'; loadMap(s.map, s.x, s.y, s.dir, !skipIntro && !!data.meta.intro);
      if (!skipIntro && data.meta.intro) await runScript(data.meta.intro.concat([['fade', 'in', 1]])); else await fadeTo(0, 300);
      syncMusic(); G.banner = { text: L(G.map.name), t: 0 };
    }
    async function ending() {
      st().flags.cleared = true; saveGame(); await fadeTo(1, 1200); G.ended = true;
      const t = Math.floor(st().time), u = push({ kind: 'ending', t0: G.t, draw() {
        ctx.fillStyle = PAL['0']; ctx.fillRect(0, 0, W, H); const a = Math.min(1, (G.t - u.t0) * 0.8); ctx.globalAlpha = a;
        textO(L(sys('theEnd')), W / 2, 34, 'h', 'center', 22); text(L(data.meta.title), W / 2, 66, '5', 'center', 11);
        text(L(sys('playTime')) + '  ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'), W / 2, 94, 'g', 'center'); text(L(sys('battles')) + '  ' + (st().battles || 0), W / 2, 108, 'g', 'center');
        text(st().party.map(m => L(data.actors[m.id].name) + ' ' + L(sys('lv')) + m.lv).join('   '), W / 2, 122, 'g', 'center'); text(L(sys('thanks')), W / 2, 146, '5', 'center'); ctx.globalAlpha = 1;
      } });
      G.fade = 0; await pause(1500, false); let k; do { k = await waitKey(); } while (k !== 'ok' && k !== 'cancel');
      await fadeTo(1, 500); pop(u); G.ended = false; title();
    }

    /* ================= 毎フレーム / main loop ================= */
    let lastTs = 0, raf = 0, alive = true;
    function frame(ts) {
      if (!alive) return; raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016); lastTs = ts; const t0 = performance.now();
      if (G.stop > 0) G.stop -= dt; else G.t += dt;      // G.stop:当たった瞬間の止め(その間は絵の時計を進めない)/ hit stop
      if (G.state && (G.mode === 'map' || G.mode === 'battle') && !G.titleCam && !G.ended) G.state.time += dt;
      if (G.mode === 'map' && G.map) updateMap(dt * (G.speed > 1 ? Math.min(G.speed, 2.9) : 1));
      if (G.banner) { G.banner.t += dt; if (G.banner.t > 2.4) G.banner = null; }
      if (G.fadeGoal != null) { G.fadeT += dt * 1000 * G.speed; G.fade = G.fadeFrom + (G.fadeGoal - G.fadeFrom) * Math.min(1, G.fadeT / G.fadeDur); }
      if (G.shake > 0) G.shake -= dt;
      ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false; G.regions = [];
      if (G.shake > 0) { const am = JU ? (G.shakeAmp || 2) * Math.min(1, G.shake * 5) : 2, tt = JU ? ts / 1000 : G.t; ctx.translate(Math.round(Math.sin(tt * 90) * am), Math.round(Math.cos(tt * 70) * am)); } else G.shakeAmp = 2;
      if (G.mode === 'battle' && G.battle) drawBattle(); else if (G.map) drawMap(); else { ctx.fillStyle = PAL['0']; ctx.fillRect(0, 0, W, H); }
      ctx.setTransform(S, 0, 0, S, 0, 0);
      for (const u of G.ui.slice()) if (u.draw) u.draw();
      if (G.flash) { G.flash.t += dt * G.speed; const a = 1 - G.flash.t / G.flash.dur; if (a <= 0) G.flash = null; else { ctx.globalAlpha = Math.min(G.flash.max || 1, a * 1.3); ctx.fillStyle = G.flash.col; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } }
      if (G.fade > 0) { ctx.globalAlpha = Math.min(1, G.fade); ctx.fillStyle = G.fadeColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      if (G.wipe > 0) { ctx.fillStyle = PAL['0']; for (let i = 0; i < 15; i++) { const w = Math.ceil(W * G.wipe); ctx.fillRect(i % 2 ? W - w : 0, i * 12, w, 12); } }
      const el = performance.now() - t0; G.perf.n++; G.perf.sum += el; if (el > G.perf.max) G.perf.max = el;
    }
    raf = requestAnimationFrame(frame);
    setLang(lang);
    if (opts.autostart !== false) title();

    /* ================= 外から使う口 / public API (テストや改造のため / for tests and mods) ================= */
    return {
      G, data, press, keyDown, keyUp, title, newGame, saveGame, runScript, sfx, music, setLang, setSound, passable: (x, y) => passable(x, y),
      setSpeed(n) { G.speed = n; }, resetPerf() { G.perf = { n: 0, sum: 0, max: 0 }; },
      objects() { return G.objs.filter(objActive).map(o => ({ id: o.id, type: o.type, x: o.x, y: o.y, w: o.w || 1, h: o.h || 1, solid: !!o.solid, trigger: o.trigger, char: o.sprite && o.sprite.char })); },
      debug() {
        const top = G.ui[G.ui.length - 1], b = G.battle;
        return { mode: G.mode, map: G.mapId, x: G.player.x, y: G.player.y, dir: G.player.dir, moving: G.player.moving, busy: G.busy, lang, night: G.map ? isNight() : false, music: G.musicId, fade: G.fade, ended: G.ended, title: !!G.titleCam,
          ui: top ? { kind: top.kind, items: top.items ? top.items.map(i => i.label) : undefined, disabled: top.items ? top.items.map(i => !!i.disabled) : undefined, idx: top.idx, text: top.text, done: top.done, side: top.side, options: top.options } : null, uiDepth: G.ui.length,
          battle: b ? { msg: b.msg, group: b.B.groupId, turn: b.B.turn, result: b.B.result, allies: b.B.allies.map(a => ({ id: a.id, hp: a.hp, max: a.base.hp, mp: a.mp, skills: a.skills })), enemies: b.B.enemies.map(e => ({ id: e.id, hp: e.hp, max: e.base.hp })) } : null,
          state: G.state ? { flags: G.state.flags, gold: G.state.gold, items: G.state.items, time: G.state.time, battles: G.state.battles, steps: G.state.steps, party: G.state.party.map(m => ({ id: m.id, lv: m.lv, hp: m.hp, mp: m.mp, equip: m.equip })) } : null,
          perf: { avg: G.perf.n ? G.perf.sum / G.perf.n : 0, max: G.perf.max, frames: G.perf.n }, canvas: { w: cv.width, h: cv.height, css: cv.style.width } };
      },
      destroy() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', onKD); window.removeEventListener('keyup', onKU); window.removeEventListener('resize', resize); music(null); root.remove(); css.remove(); }
    };
  }
  window.JRPG = { start, SYS };
})();
