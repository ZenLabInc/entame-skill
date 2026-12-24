#!/usr/bin/env node
/* check.js — JRPG のデータの点検(Node だけで動く・依存なし)/ data checker for jrpg-maker-kit (Node only, no dependencies). MIT
   1) 参照の点検:無い物・無い技・無い絵・無い曲・片方の言語しかない文
   2) 地図と旗の点検:行けない場所・立たない旗・手に入らないカギ・出られない部屋・おわりに着けるか
   3) 強さの点検:AI の一行に道すじ(data.route)を何百回も歩かせ、各地点の勝率・ターン数・受けた傷を表にし、直し方を示す
   usage:  node check.js [game-data.js] [--runs 300] [--seed 1] [--lang ja|en] [--json] [--no-balance] [--selftest] */
'use strict';
const path = require('path');
const R = require('./jrpg-rules.js');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true) : d; };
const LANG = opt('lang', (process.env.LANG || '').startsWith('ja') ? 'ja' : 'en');
const M = (ja, en) => LANG === 'ja' ? ja : en;
const dataPath = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--') && !['--json', '--selftest', '--no-balance'].includes(argv[i - 1]))) || path.join(__dirname, 'game-data.js');
const clone = o => JSON.parse(JSON.stringify(o));
const W = 320, CMDS = ['say', 'narrate', 'set', 'give', 'take', 'gold', 'join', 'battle', 'warp', 'shop', 'inn', 'heal', 'save', 'if', 'choice', 'call', 'sfx', 'music', 'shake', 'flash', 'fade', 'wait', 'face', 'end'];
const ANIMS = ['slash', 'fire', 'ice', 'wind', 'light', 'dark', 'spore', 'bite', 'heal', 'buff', 'debuff', 'bolt', 'bubble', 'gear', 'whirl'];

/* ================= 1. 参照 / references ================= */
function checkRefs(data, P) {
  const err = (code, msg) => P.push({ level: 'error', code, msg }), warn = (code, msg) => P.push({ level: 'warn', code, msg });
  const pal = data.palette.colors, has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);
  const text = (t, where) => { if (t == null) return; if (typeof t === 'string') { if (t[0] !== '$') warn('text.plain', M(`${where}: 文が 1 か国語だけ("${t.slice(0, 20)}")`, `${where}: text is not bilingual ("${t.slice(0, 20)}")`)); return; } if (!t.ja || !t.en) err('text.lang', M(`${where}: ${!t.ja ? '日本語' : '英語'}の文がない`, `${where}: missing ${!t.ja ? 'Japanese' : 'English'} text`)); };
  const label = (t, where, max) => { text(t, where); if (t && t.ja && [...t.ja].length > max) warn('text.long', M(`${where}: 名前が長い(${[...t.ja].length} 字。${max} 字までが安全)`, `${where}: Japanese name is long (${[...t.ja].length} chars; ${max} is safe)`)); if (t && t.en && t.en.length > max * 2 + 4) warn('text.long', M(`${where}: 英語の名前が長い(${t.en.length} 字)`, `${where}: English name is long (${t.en.length} chars)`)); };
  const rows = (a, where, w, h) => { if (!Array.isArray(a)) return err('art.missing', M(`${where}: 絵がない`, `${where}: art not found`)); if (a.length !== h || a.some(r => r.length !== w)) err('art.size', M(`${where}: 絵の大きさが ${w}×${h} でない(行の長さ ${a.map(r => r.length).join(',')})`, `${where}: art is not ${w}x${h} (row lengths ${a.map(r => r.length).join(',')})`)); };
  const colors = (a, where, extra) => { for (const r of a || []) for (const c of r) if (c !== '.' && !pal[c] && !(extra || '').includes(c)) { err('art.color', M(`${where}: パレットにない色 '${c}'`, `${where}: colour '${c}' is not in the palette`)); return; } };
  const artOf = a => Array.isArray(a) ? a : data.art[a];
  // タイル / tiles
  for (const ch in data.tiles) { const d = data.tiles[ch]; for (const k of ['art', 'base', 'anim']) if (d[k] != null) { rows(artOf(d[k]), `tiles['${ch}'].${k}`, 16, 16); colors(artOf(d[k]), `tiles['${ch}'].${k}`); } }
  for (const k in data.objects) data.objects[k].forEach((f, i) => { rows(f, `objects.${k}[${i}]`, 16, 16); colors(f, `objects.${k}[${i}]`); });
  for (const v of ['down', 'up', 'side']) (data.charTemplate[v] || []).forEach((f, i) => { rows(f, `charTemplate.${v}[${i}]`, 16, 16); colors(f, `charTemplate.${v}[${i}]`, 'oehHsScCpbwW'); });
  for (const k in data.chars) for (const s in data.chars[k]) if (typeof data.chars[k][s] === 'string' && !pal[data.chars[k][s]]) err('art.color', M(`chars.${k}.${s}: パレットにない色 '${data.chars[k][s]}'`, `chars.${k}.${s}: colour '${data.chars[k][s]}' is not in the palette`));
  for (const k in data.enemyArt) { const a = data.enemyArt[k]; if (!a.size || !Array.isArray(a.ops)) { err('art.enemy', `enemyArt.${k}: size / ops`); continue; } for (const op of a.ops) { if (op === 'mirror' || op === 'shade') continue; const need = { e: 6, r: 6, t: 8, l: 6, p: 4, g: 6, c: 9 }[op[0]]; if (!need || op.length !== need) err('art.enemy', M(`enemyArt.${k}: 形の書き方がちがう ${JSON.stringify(op)}`, `enemyArt.${k}: bad shape ${JSON.stringify(op)}`)); else if (!pal[op[op.length - 1]]) err('art.color', M(`enemyArt.${k}: パレットにない色 '${op[op.length - 1]}'`, `enemyArt.${k}: colour '${op[op.length - 1]}' is not in the palette`)); } }
  // 効果(技・道具で共通)/ effects
  const effect = (e, where) => { if (!e) return; if (e.state && !has(data.states, e.state.id)) err('ref.state', M(`${where}: 無い状態 '${e.state.id}'`, `${where}: unknown state '${e.state.id}'`)); (e.cure || []).forEach(s => { if (!has(data.states, s)) err('ref.state', M(`${where}: 無い状態 '${s}'`, `${where}: unknown state '${s}'`)); }); if (e.element && !has(data.elements, e.element)) err('ref.element', M(`${where}: 無い属性 '${e.element}'`, `${where}: unknown element '${e.element}'`)); if (e.stat && !R.STATS.includes(e.stat)) err('ref.stat', `${where}: stat '${e.stat}'`); };
  if (!has(data.skills, 'attack')) err('ref.skill', M(`skills.attack がない(ふつうの攻撃に使う)`, `skills.attack is required (the basic attack)`));
  for (const k in data.skills) { const s = data.skills[k]; label(s.name, `skills.${k}.name`, 9); if (s.desc) text(s.desc, `skills.${k}.desc`); effect(s.effect, `skills.${k}`); if (!['enemy', 'enemies', 'ally', 'allies', 'self'].includes(s.target)) err('skill.target', `skills.${k}.target '${s.target}'`); if (s.anim && !ANIMS.includes(s.anim)) warn('skill.anim', M(`skills.${k}: 知らない効果 '${s.anim}'`, `skills.${k}: unknown anim '${s.anim}'`)); }
  for (const k in data.states) label(data.states[k].name, `states.${k}.name`, 6);
  for (const k in data.items) {
    const it = data.items[k]; label(it.name, `items.${k}.name`, 9); if (it.desc) text(it.desc, `items.${k}.desc`); effect(it.use, `items.${k}.use`);
    if (it.equip) { if (!has(data.slots, it.equip.slot)) err('ref.slot', M(`items.${k}: 無い装備の場所 '${it.equip.slot}'`, `items.${k}: unknown slot '${it.equip.slot}'`)); (it.equip.who || []).forEach(a => { if (!has(data.actors, a)) err('ref.actor', M(`items.${k}.equip.who: 無いなかま '${a}'`, `items.${k}.equip.who: unknown actor '${a}'`)); }); }
    if (it.field) script(it.field, `items.${k}.field`, null);
  }
  for (const k in data.actors) { const a = data.actors[k]; label(a.name, `actors.${k}.name`, 5); if (!has(data.chars, a.char)) err('ref.char', M(`actors.${k}: 無い歩く絵 '${a.char}'`, `actors.${k}: unknown char '${a.char}'`)); for (const sl in a.equip || {}) { const it = data.items[a.equip[sl]]; if (!it) err('ref.item', M(`actors.${k}.equip: 無い物 '${a.equip[sl]}'`, `actors.${k}.equip: unknown item '${a.equip[sl]}'`)); else if (!it.equip || it.equip.slot !== sl) err('equip.slot', `actors.${k}.equip.${sl}: '${a.equip[sl]}'`); } (a.learn || []).forEach(l => { if (!has(data.skills, l[1])) err('ref.skill', M(`actors.${k}.learn: 無い技 '${l[1]}'`, `actors.${k}.learn: unknown skill '${l[1]}'`)); }); for (const s of R.STATS) if (typeof a.base[s] !== 'number') err('actor.base', `actors.${k}.base.${s}`); }
  for (const k in data.names || {}) text(data.names[k], `names.${k}`);
  for (const k in data.enemies) { const e = data.enemies[k]; label(e.name, `enemies.${k}.name`, 10); if (!has(data.enemyArt, e.art || k)) err('ref.art', M(`enemies.${k}: 無い絵 '${e.art || k}'`, `enemies.${k}: unknown art '${e.art || k}'`)); (e.ai || []).forEach(a => { if (!has(data.skills, a.skill)) err('ref.skill', M(`enemies.${k}.ai: 無い技 '${a.skill}'`, `enemies.${k}.ai: unknown skill '${a.skill}'`)); }); (e.drops || []).forEach(d => { if (!has(data.items, d.item)) err('ref.item', M(`enemies.${k}.drops: 無い物 '${d.item}'`, `enemies.${k}.drops: unknown item '${d.item}'`)); }); (e.weak || []).concat(e.resist || []).forEach(x => { if (!has(data.elements, x)) err('ref.element', M(`enemies.${k}: 無い属性 '${x}'`, `enemies.${k}: unknown element '${x}'`)); }); (e.immune || []).forEach(x => { if (!has(data.states, x)) err('ref.state', `enemies.${k}.immune '${x}'`); }); for (const s of ['hp', 'atk', 'def', 'spd']) if (typeof e[s] !== 'number') err('enemy.stat', `enemies.${k}.${s}`); }
  for (const k in data.groups) { const g = data.groups[k]; let w = 0; (g.enemies || []).forEach(e => { if (!has(data.enemies, e)) err('ref.enemy', M(`groups.${k}: 無い敵 '${e}'`, `groups.${k}: unknown enemy '${e}'`)); else { const a = data.enemyArt[data.enemies[e].art || e]; if (a) w += Math.round(a.size[0] * (a.scale || 1)) + 2; } }); if (w > W - 12) warn('group.wide', M(`groups.${k}: 敵が画面の幅に入りきらない(${w}px)`, `groups.${k}: enemies do not fit the screen width (${w}px)`)); if (g.music && !has(data.music, g.music)) err('ref.music', M(`groups.${k}: 無い曲 '${g.music}'`, `groups.${k}: unknown music '${g.music}'`)); if (g.back && !has(data.backs, g.back)) err('ref.back', M(`groups.${k}: 無い背景 '${g.back}'`, `groups.${k}: unknown backdrop '${g.back}'`)); }
  for (const k in data.shops) { text(data.shops[k].name, `shops.${k}.name`); { const n = data.shops[k].name || {}, wj = [...(n.ja || '')].reduce((s, c) => s + (c.charCodeAt(0) > 0xff ? 10 : 6), 0), we = (n.en || '').length * 6; if (wj > 62 || we > 62) warn('text.long', M(`shops.${k}.name: 店の名前が窓(幅 62)に入らず、途中で切れる(日本語 6 字・英語 10 字までが目安)`, `shops.${k}.name: the shop name does not fit its window (62 px) and gets cut (about 6 Japanese or 10 English characters fit)`)); } data.shops[k].items.forEach(i => { if (!has(data.items, i)) err('ref.item', M(`shops.${k}: 無い物 '${i}'`, `shops.${k}: unknown item '${i}'`)); else if (!data.items[i].price) err('shop.price', M(`shops.${k}: '${i}' に値段がない`, `shops.${k}: '${i}' has no price`)); }); }
  // 命令 / script commands
  function script(cmds, where, mapId) {
    if (!Array.isArray(cmds)) return err('script.shape', `${where}`);
    cmds.forEach((c, i) => {
      const at = `${where}[${i}] ${c[0]}`;
      if (!CMDS.includes(c[0])) return err('script.cmd', M(`${at}: 知らない命令`, `${at}: unknown command`));
      if (c[0] === 'say') { text(c[2], at); if (c[1] && !has(data.actors, c[1]) && !has(data.names || {}, c[1])) err('ref.speaker', M(`${at}: 話す人 '${c[1]}' が actors にも names にもない`, `${at}: speaker '${c[1]}' is not in actors or names`)); }
      if (c[0] === 'narrate') text(c[1], at);
      if ((c[0] === 'give' || c[0] === 'take') && !has(data.items, c[1])) err('ref.item', M(`${at}: 無い物 '${c[1]}'`, `${at}: unknown item '${c[1]}'`));
      if (c[0] === 'join' && !has(data.actors, c[1])) err('ref.actor', M(`${at}: 無いなかま '${c[1]}'`, `${at}: unknown actor '${c[1]}'`));
      if (c[0] === 'battle' && !has(data.groups, c[1])) err('ref.group', M(`${at}: 無い敵の組 '${c[1]}'`, `${at}: unknown group '${c[1]}'`));
      if (c[0] === 'shop' && !has(data.shops, c[1])) err('ref.shop', M(`${at}: 無い店 '${c[1]}'`, `${at}: unknown shop '${c[1]}'`));
      if (c[0] === 'sfx' && !has(data.sfx, c[1])) err('ref.sfx', M(`${at}: 無い効果音 '${c[1]}'`, `${at}: unknown sfx '${c[1]}'`));
      if (c[0] === 'music' && c[1] && !has(data.music, c[1])) err('ref.music', M(`${at}: 無い曲 '${c[1]}'`, `${at}: unknown music '${c[1]}'`));
      if (c[0] === 'call' && !has(data.scripts || {}, c[1])) err('ref.script', `${at}: '${c[1]}'`);
      if (c[0] === 'warp') warpTo(c[1], c[2], c[3], at);
      if (c[0] === 'if') { condRefs(c[1], at); script(c[2] || [], at + '.then', mapId); script(c[3] || [], at + '.else', mapId); }
      if (c[0] === 'choice') { text(c[1], at); (c[2] || []).forEach((o, j) => { text(o[0], at + '.' + j); script(o[1] || [], at + '.' + j, mapId); }); }
    });
  }
  function condRefs(expr, at) { for (const t of R.condTerms(expr)) { if (t.kind === 'item' && !has(data.items, t.id)) err('ref.item', M(`${at}: 条件に無い物 '${t.id}'`, `${at}: condition uses unknown item '${t.id}'`)); if (t.kind === 'party' && !has(data.actors, t.id)) err('ref.actor', M(`${at}: 条件に無いなかま '${t.id}'`, `${at}: condition uses unknown actor '${t.id}'`)); } }
  function warpTo(m, x, y, at) { const mp = data.maps[m]; if (!mp) return err('ref.map', M(`${at}: 無い地図 '${m}'`, `${at}: unknown map '${m}'`)); const ch = (mp.rows[y] || '')[x]; if (ch == null) return err('warp.out', M(`${at}: 行き先 ${m} (${x},${y}) が地図の外`, `${at}: destination ${m} (${x},${y}) is outside the map`)); if ((data.tiles[ch] || {}).solid) err('warp.solid', M(`${at}: 行き先 ${m} (${x},${y}) が通れないタイル '${ch}'`, `${at}: destination ${m} (${x},${y}) is a solid tile '${ch}'`)); }
  // 地図 / maps
  for (const id in data.maps) {
    const m = data.maps[id]; text(m.name, `maps.${id}.name`); const w = m.rows[0].length;
    m.rows.forEach((r, y) => { if (r.length !== w) err('map.width', M(`maps.${id}: ${y} 行目の長さが ${r.length}(1 行目は ${w})`, `maps.${id}: row ${y} has length ${r.length} (row 0 has ${w})`)); for (const c of r) if (!has(data.tiles, c)) { err('map.tile', M(`maps.${id}: ${y} 行目に、決めていない文字 '${c}'`, `maps.${id}: row ${y} uses undefined tile '${c}'`)); break; } });
    for (const k of ['music', 'nightMusic']) if (m[k] && !has(data.music, m[k])) err('ref.music', M(`maps.${id}.${k}: 無い曲 '${m[k]}'`, `maps.${id}.${k}: unknown music '${m[k]}'`));
    if (m.back && !has(data.backs, m.back)) err('ref.back', `maps.${id}.back '${m.back}'`);
    if (m.encounters) { m.encounters.groups.forEach(g => { if (g[2]) condRefs(g[2], `maps.${id}.encounters`); if (!has(data.groups, g[0])) err('ref.group', M(`maps.${id}.encounters: 無い敵の組 '${g[0]}'`, `maps.${id}.encounters: unknown group '${g[0]}'`)); }); if (!m.back) warn('map.back', M(`maps.${id}: 敵が出るのに戦闘の背景(back)がない`, `maps.${id}: has encounters but no battle backdrop (back)`)); }
    if (m.night) condRefs(m.night, `maps.${id}.night`);
    (m.objects || []).forEach((o, i) => {
      const at = `maps.${id}.objects[${i}]${o.type ? ' ' + o.type : ''} (${o.x},${o.y})`;
      if (o.y < 0 || o.y >= m.rows.length || o.x < 0 || o.x >= w) err('obj.out', M(`${at}: 地図の外にある`, `${at}: outside the map`));
      if (o.if) condRefs(o.if, at);
      if (o.type === 'chest' && !o.gold && !has(data.items, o.item)) err('ref.item', M(`${at}: 無い物 '${o.item}'`, `${at}: unknown item '${o.item}'`));
      if (o.type === 'door' && o.key && !has(data.items, o.key)) err('ref.item', M(`${at}: 無いカギ '${o.key}'`, `${at}: unknown key item '${o.key}'`));
      if (o.type === 'sign') text(o.text, at);
      if (o.type === 'warp') { if (!o.to) err('warp.to', at); else warpTo(o.to[0], o.to[1], o.to[2], at); }
      if (o.type === 'npc' && !o.sprite && !has(data.chars, o.char)) err('ref.char', M(`${at}: 無い歩く絵 '${o.char}'`, `${at}: unknown char '${o.char}'`));
      const s = o.sprite; if (s) { if (s.obj && !has(data.objects, s.obj)) err('ref.obj', M(`${at}: 無い物の絵 '${s.obj}'`, `${at}: unknown object art '${s.obj}'`)); if (s.char && !has(data.chars, s.char)) err('ref.char', `${at}: '${s.char}'`); if (s.enemy && !has(data.enemyArt, s.enemy)) err('ref.art', `${at}: '${s.enemy}'`); }
      if (o.script) script(o.script, at, id);
    });
  }
  for (const k in data.scripts || {}) script(data.scripts[k], `scripts.${k}`, null);
  // はじまり / meta
  if (JSON.stringify(data.maps).includes('["inn",') && !has(data.names || {}, 'innkeeper') && !has(data.actors, 'innkeeper')) warn('ref.speaker', M(`['inn'] を使っているが names.innkeeper がない(宿の人の名前が innkeeper と出る)`, `['inn'] is used but names.innkeeper is missing (the speaker shows as "innkeeper")`));
  const mt = data.meta; text(mt.title, 'meta.title'); if (mt.intro) script(mt.intro, 'meta.intro', mt.start.map);
  warpTo(mt.start.map, mt.start.x, mt.start.y, 'meta.start'); if (mt.home) warpTo(mt.home.map, mt.home.x, mt.home.y, 'meta.home');
  (mt.party || []).forEach(a => { if (!has(data.actors, a)) err('ref.actor', `meta.party '${a}'`); }); for (const i in mt.items || {}) if (!has(data.items, i)) err('ref.item', `meta.items '${i}'`);
  // 曲 / music
  const tok = /^(?:[a-g][#b]?\d|-|[ksh])(?::\d+(?:\.\d+)?)?$/;
  const vlen = (s, where) => { let n = 0; for (const t of String(s).split(/\s+/)) { if (!t || t === '|') continue; if (!tok.test(t)) { err('music.note', M(`${where}: 読めない音 '${t}'`, `${where}: bad note '${t}'`)); continue; } n += t.includes(':') ? +t.split(':')[1] : 1; } return n; };
  for (const k in data.music) { const tr = data.music[k]; if (!tr.bpm || !Array.isArray(tr.voices)) { err('music.shape', `music.${k}`); continue; } const lens = tr.voices.map((v, i) => vlen(v.notes, `music.${k}.voices[${i}]`)); if (tr.drums) lens.push(vlen(tr.drums, `music.${k}.drums`)); if (new Set(lens).size > 1) err('music.length', M(`music.${k}: 声部の長さがそろっていない(${lens.join(', ')})。ループがずれる`, `music.${k}: voices have different lengths (${lens.join(', ')}); the loop will drift`)); }
  for (const k in data.sfx) if (!Array.isArray(data.sfx[k]) || data.sfx[k].some(p => p.length !== 6)) err('sfx.shape', `sfx.${k}`);
  for (const k of ['encounter', 'cursor', 'ok', 'cancel', 'error', 'chest', 'levelup', 'heal', 'hurt', 'dead', 'buy', 'save']) if (!has(data.sfx, k)) warn('sfx.missing', M(`sfx.${k} がない(その場面で音が鳴らない)`, `sfx.${k} is missing (that moment will be silent)`));
  for (const k of ['battle', 'win', 'title']) if (!has(data.music, k)) warn('music.missing', M(`music.${k} がない`, `music.${k} is missing`));
}

/* ================= 2. 地図と旗 / maps and flags ================= */
function explore(data, P) {
  const err = (code, msg) => P.push({ level: 'error', code, msg }), warn = (code, msg) => P.push({ level: 'warn', code, msg });
  const st = R.newState(data); st.ended = false;
  const objs = {}; for (const id in data.maps) objs[id] = (data.maps[id].objects || []).map(o => R.expandObject(id, o));
  const reached = {}, entries = [], ran = new Set(), once = new WeakSet(), setFlags = new Set(), readFlags = new Set(), gives = new Set(Object.keys(st.items)), joins = new Set(st.party.map(m => m.id)), battles = new Set(); let changed = true;
  for (const s in data.shops) data.shops[s].items.forEach(i => gives.add(i));
  for (const e in data.enemies) (data.enemies[e].drops || []).forEach(d => gives.add(d.item));
  const collect = (cmds) => { for (const c of cmds || []) { if (c[0] === 'set') setFlags.add(c[1]); if (c[0] === 'give') gives.add(c[1]); if (c[0] === 'join') joins.add(c[1]); if (c[0] === 'if') { R.condTerms(c[1]).forEach(t => { if (t.kind === 'flag') readFlags.add(t.id); }); collect(c[2]); collect(c[3]); } if (c[0] === 'choice') (c[2] || []).forEach(o => collect(o[1])); if (c[0] === 'call') collect((data.scripts || {})[c[1]]); } };
  collect(data.meta.intro); for (const id in objs) { R.condTerms(data.maps[id].night).forEach(t => { if (t.kind === 'flag') readFlags.add(t.id); }); for (const o of objs[id]) { collect(o.script); R.condTerms(o.if).forEach(t => { if (t.kind === 'flag') readFlags.add(t.id); }); } }
  const addEntry = (m, x, y) => { if (!data.maps[m]) return; const k = m + ':' + x + ',' + y; if (!entries.some(e => e.k === k)) { entries.push({ k, m, x, y }); changed = true; } };
  function exec(cmds) {
    for (const c of cmds || []) {
      switch (c[0]) {
        case 'set': if (c[2] !== false && !st.flags[c[1]]) { st.flags[c[1]] = true; changed = true; } break;
        case 'give': if (!once.has(c)) { once.add(c); R.addItem(st, c[1], c[2] || 1); changed = true; } break;
        case 'gold': if (!once.has(c)) { once.add(c); st.gold += c[1]; } break;
        case 'join': if (data.actors[c[1]] && !st.party.some(m => m.id === c[1])) { st.party.push(R.newMember(data, c[1])); changed = true; } break;
        case 'battle': battles.add(c[1]); break;
        case 'warp': addEntry(c[1], c[2], c[3]); break;
        case 'if': exec(R.cond(st, c[1]) ? c[2] : c[3]); break;
        case 'choice': (c[2] || []).forEach(o => exec(o[1])); break;
        case 'call': exec((data.scripts || {})[c[1]]); break;
        case 'end': if (!st.ended) { st.ended = true; changed = true; } break;
      }
    }
  }
  exec(data.meta.intro); addEntry(st.map, st.x, st.y);
  const tile = (m, x, y) => { const r = data.maps[m].rows; return (y < 0 || y >= r.length || x < 0 || x >= r[0].length) ? { solid: true } : (data.tiles[r[y][x]] || { solid: true }); };
  const covers = (o, x, y) => x >= o.x && x < o.x + (o.w || 1) && y >= o.y && y < o.y + (o.h || 1);
  const D4 = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (let guard = 0; changed && guard < 200; guard++) {
    changed = false;
    for (const e of entries.slice()) {
      const m = e.m, R2 = reached[m] || (reached[m] = new Set()), act = objs[m].filter(o => R.cond(st, o.if));
      const pass = (x, y) => !tile(m, x, y).solid && !act.some(o => o.solid && covers(o, x, y));
      if (tile(m, e.x, e.y).solid) continue;
      const q = [[e.x, e.y]], seen = new Set([e.x + ',' + e.y]);
      while (q.length) {
        const [x, y] = q.shift(); if (!R2.has(x + ',' + y)) { R2.add(x + ',' + y); changed = true; }
        for (const o of act) if (o.trigger === 'touch' && covers(o, x, y) && o.script) { ran.add(o); exec(o.script); }
        for (const [dx, dy] of D4) {
          const nx = x + dx, ny = y + dy;
          for (const o of act) if (o.trigger !== 'touch' && o.script && (covers(o, nx, ny) || (tile(m, nx, ny).counter && covers(o, nx + dx, ny + dy)))) { ran.add(o); exec(o.script); }
          if (!seen.has(nx + ',' + ny) && pass(nx, ny)) { seen.add(nx + ',' + ny); q.push([nx, ny]); }
        }
      }
    }
  }
  // 結果 / findings
  for (const f of readFlags) if (!setFlags.has(f) && !Object.values(objs).some(l => l.some(o => o.flag === f))) err('flag.neverSet', M(`旗 '${f}' を条件に使っているが、どこでも立てていない(その先へ進めない)`, `Flag '${f}' is used in a condition but never set (progress behind it is blocked)`));
  for (const f of setFlags) if (!readFlags.has(f)) P.push({ level: 'info', code: 'flag.unused', msg: M(`旗 '${f}' は立てるだけで、どこでも使っていない`, `Flag '${f}' is set but never used`) });
  for (const id in objs) for (const o of objs[id]) { R.condTerms(o.if).concat(scriptConds(o.script)).forEach(t => { if (t.kind === 'item' && !gives.has(t.id)) err('item.unobtainable', M(`maps.${id} (${o.x},${o.y}): '${t.id}' が要るが、手に入る場所がない`, `maps.${id} (${o.x},${o.y}): needs '${t.id}', but nothing in the game gives it`)); if (t.kind === 'party' && !joins.has(t.id)) err('party.neverJoins', M(`maps.${id} (${o.x},${o.y}): なかま '${t.id}' が条件だが、どこでも加わらない`, `maps.${id} (${o.x},${o.y}): requires '${t.id}', who never joins`)); }); }
  function scriptConds(cmds) { let out = []; for (const c of cmds || []) { if (c[0] === 'if') out = out.concat(R.condTerms(c[1]), scriptConds(c[2]), scriptConds(c[3])); if (c[0] === 'choice') (c[2] || []).forEach(o => out = out.concat(scriptConds(o[1]))); } return out; }
  for (const id in data.maps) {
    const m = data.maps[id], R2 = reached[id];
    if (!R2) { err('map.unreached', M(`地図 '${id}' には、どうやっても入れない`, `Map '${id}' can never be entered`)); continue; }
    const seen = new Set(), comps = [];
    m.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const k = x + ',' + y; if (seen.has(k) || R2.has(k) || tile(id, x, y).solid) continue; const q = [[x, y]], comp = []; seen.add(k); while (q.length) { const [cx, cy] = q.shift(); comp.push([cx, cy]); for (const [dx, dy] of D4) { const nk = (cx + dx) + ',' + (cy + dy); if (!seen.has(nk) && !R2.has(nk) && !tile(id, cx + dx, cy + dy).solid) { seen.add(nk); q.push([cx + dx, cy + dy]); } } } comps.push(comp); } });
    comps.forEach(c => { const blocked = c.every(([x, y]) => objs[id].some(o => o.solid && covers(o, x, y))); if (!blocked) warn('map.unreachable', M(`maps.${id}: 行けない場所が ${c.length} マス(たとえば ${c[0][0]},${c[0][1]})`, `maps.${id}: ${c.length} walkable tile(s) can never be reached (e.g. ${c[0][0]},${c[0][1]})`)); });
    for (const o of objs[id]) if (o.script && !ran.has(o)) err('obj.unreachable', M(`maps.${id}: ${o.type || 'object'} (${o.x},${o.y}) に、どうやってもさわれない(行けない場所にあるか、出る条件が満たせない)`, `maps.${id}: ${o.type || 'object'} at (${o.x},${o.y}) can never be used (unreachable, or its condition is never true)`));
    // 出られない部屋 / rooms with no way out
    const act = objs[id].filter(o => R.cond(st, o.if)), pass = (x, y) => !tile(id, x, y).solid && !act.some(o => o.solid && covers(o, x, y));
    for (const e of entries.filter(e => e.m === id)) {
      if (!pass(e.x, e.y)) continue; const q = [[e.x, e.y]], sn = new Set([e.x + ',' + e.y]); let exit = Object.keys(data.maps).length === 1;
      while (q.length && !exit) { const [x, y] = q.shift(); for (const o of act) { if (!o.script) continue; const near = o.trigger === 'touch' ? covers(o, x, y) : D4.some(([dx, dy]) => covers(o, x + dx, y + dy)); if (near && hasCmd(o.script, ['warp', 'end'])) exit = true; } for (const [dx, dy] of D4) { const k = (x + dx) + ',' + (y + dy); if (!sn.has(k) && pass(x + dx, y + dy)) { sn.add(k); q.push([x + dx, y + dy]); } } }
      if (!exit) err('map.noExit', M(`maps.${id}: (${e.x},${e.y}) から入ると出られない(出口のワープがない)`, `maps.${id}: entering at (${e.x},${e.y}) leaves no way out (no warp reachable)`));
    }
  }
  function hasCmd(cmds, names) { return (cmds || []).some(c => names.includes(c[0]) || (c[0] === 'if' && (hasCmd(c[2], names) || hasCmd(c[3], names))) || (c[0] === 'choice' && (c[2] || []).some(o => hasCmd(o[1], names))) || (c[0] === 'call' && hasCmd((data.scripts || {})[c[1]], names))); }
  const anyEnd = Object.values(objs).some(l => l.some(o => hasCmd(o.script, ['end']))) || hasCmd(data.meta.intro, ['end']);
  if (!anyEnd) warn('end.none', M(`['end'] がどこにもない(おわりの画面が出ない)`, `No ['end'] command anywhere (the game has no ending screen)`));
  else if (!st.ended) err('end.unreachable', M(`おわり(['end'])まで行けない。途中の旗・カギ・道を確かめる`, `The ending (['end']) cannot be reached. Check the flags, keys and paths on the way`));
  return { reached, st, tiles: Object.fromEntries(Object.entries(reached).map(([k, v]) => [k, v.size])) };
}

/* ================= 3. 強さ / balance ================= */
const DEF_BAL = { normal: { win: 0.97, turns: [1.6, 6], hurt: [0.04, 0.4] }, boss: { win: 0.9, turns: [6, 18], hurt: 0.8 } };   // AI は上手に遊ぶ。人はこれより負けるので、勝率は高めに取る / the AI plays well; humans lose more often
function chestLoot(data, mapId) { const out = { gold: 0, items: {} }; for (const o of (data.maps[mapId] || {}).objects || []) if (o.type === 'chest') { if (o.gold) out.gold += o.gold; else out.items[o.item] = (out.items[o.item] || 0) + (o.n || 1); } return out; }
function gainOf(data, m, id, slot) { const before = R.memberStats(data, m), t = { id: m.id, lv: m.lv, equip: Object.assign({}, m.equip, { [slot]: id }) }, after = R.memberStats(data, t); return R.STATS.reduce((s, k) => s + (after[k] - before[k]) * (k === 'hp' ? 0.2 : 1), 0); }
function autoEquip(data, st) { for (let pass = 0; pass < 6; pass++) { let best = null; for (const m of st.party) for (const id of Object.keys(st.items)) { const it = data.items[id]; if (!it.equip || !R.canEquip(data, m, id)) continue; const g = gainOf(data, m, id, it.equip.slot); if (g > 0 && (!best || g > best.g)) best = { g, m, id }; } if (!best) break; R.equip(data, st, best.m, best.id); } }
function autoShop(data, st, shopId, buy) {
  const sh = data.shops[shopId]; if (!sh) return;
  if (buy) { for (const id of buy) if (st.gold >= data.items[id].price) { st.gold -= data.items[id].price; R.addItem(st, id, 1); } autoEquip(data, st); return; }
  for (let n = 0; n < 8; n++) { let best = null; for (const m of st.party) for (const id of sh.items) { const it = data.items[id]; if (!it.equip || !R.canEquip(data, m, id) || it.price > st.gold * 0.8 || m.equip[it.equip.slot] === id) continue; const g = gainOf(data, m, id, it.equip.slot) / it.price; if (g > 0 && (!best || g > best.g)) best = { g, m, id }; } if (!best) break; st.gold -= data.items[best.id].price; R.addItem(st, best.id, 1); R.equip(data, st, best.m, best.id); }
  const heal = sh.items.filter(id => data.items[id].use && data.items[id].use.heal && !data.items[id].use.revive).sort((a, b) => data.items[a].price - data.items[b].price)[0];
  if (heal) while ((st.items[heal] || 0) < 6 && st.gold >= data.items[heal].price) { st.gold -= data.items[heal].price; R.addItem(st, heal, 1); }
}
function fight(data, st, gid, rng, scale) {
  const B = R.createBattle(data, st, gid, { rng, scale }), max = B.allies.reduce((s, a) => s + a.base.hp, 0); let hurt = 0; const by = {};
  let last = null;
  while (!B.result && B.turn < 60) for (const e of B.runTurn(R.autoCommands(B))) { if (e.t === 'use') last = e.who; if ((e.t === 'dmg' || e.t === 'dot') && e.target.s === 'ally') { hurt += e.n; if (e.t === 'dmg' && last && last.s === 'enemy') { const id = B.enemies[last.i].id; by[id] = (by[id] || 0) + e.n; } } }
  if (!B.result) B.result = 'lose';
  const downs = B.allies.filter(a => a.hp <= 0).length, res = B.result, turns = B.turn, hpEnd = B.allies.reduce((s, a) => s + Math.max(0, a.hp), 0) / max; B.finish();
  return { res, turns, hurt: hurt / max, hpEnd, downs, by };
}
function simulate(data, runs, seed, keepSnaps) {
  const route = data.route || [], stages = [], rows = new Map(), snaps = new Map();
  route.forEach((s, i) => { if (s.battles) stages.push({ i, name: s.name, boss: !!s.boss, lv: 0, gold: 0, heal: 0, mp: 0, n: 0, wipes: 0 }); });
  for (let r = 0; r < runs; r++) {
    const rng = R.makeRng(seed * 100003 + r * 7919 + 1), st = R.newState(data);
    for (let si = 0; si < route.length; si++) {
      const s = route[si];
      if (s.join && data.actors[s.join] && !st.party.some(m => m.id === s.join)) st.party.push(R.newMember(data, s.join));
      if (s.gold) st.gold += s.gold; for (const k in s.items || {}) R.addItem(st, k, s.items[k]);
      if (s.shop) autoShop(data, st, s.shop, s.buy);
      if (s.heal || s.inn) { R.fullHeal(data, st); if (typeof s.inn === 'number') st.gold = Math.max(0, st.gold - s.inn); }
      if (!s.battles) continue;
      const enc = s.map && data.maps[s.map] && data.maps[s.map].encounters, list = Array.isArray(s.battles) ? s.battles.slice() : [];
      if (!Array.isArray(s.battles)) for (let k = 0; k < s.battles; k++) { const gs = enc.groups.filter(g => R.cond(st, g[2])); let tot = 0; gs.forEach(g => tot += g[1] || 1); let x = rng() * tot, pick = gs[0][0]; for (const g of gs) { x -= g[1] || 1; if (x < 0) { pick = g[0]; break; } } list.push(pick); }
      const stg = stages.find(x => x.i === si);
      list.forEach((gid, bi) => {
        if (s.loot && bi === Math.floor(list.length / 2)) { const l = chestLoot(data, s.loot); st.gold += l.gold; for (const k in l.items) R.addItem(st, k, l.items[k]); autoEquip(data, st); }
        const key = si + ':' + gid; if (keepSnaps) { const a = snaps.get(key) || []; if (a.length < 80) { a.push(clone(st)); snaps.set(key, a); } }
        const f = fight(data, st, gid, rng), row = rows.get(key) || { stage: si, gid, n: 0, win: 0, turns: 0, hurt: 0, hpEnd: 0, downs: 0, by: {} };
        row.n++; row.turns += f.turns; row.hurt += f.hurt; row.hpEnd += f.hpEnd; row.downs += f.downs; if (f.res === 'win') row.win++; for (const k in f.by) row.by[k] = (row.by[k] || 0) + f.by[k]; rows.set(key, row);
        if (f.res === 'lose') { stg.wipes++; st.gold = Math.floor(st.gold / 2); R.fullHeal(data, st); } else R.autoRecover(data, st, 0.6);
      });
      stg.n++; stg.lv += st.party.reduce((a, m) => a + m.lv, 0) / st.party.length; stg.gold += st.gold;
      stg.heal += Object.keys(st.items).reduce((a, k) => a + (data.items[k].use && data.items[k].use.heal ? st.items[k] : 0), 0);
      stg.mp += st.party.reduce((a, m) => a + m.mp / Math.max(1, R.memberStats(data, m).mp), 0) / st.party.length;
    }
  }
  return { stages, rows: [...rows.values()], snaps };
}
function judge(data, row, boss) {
  const ub = data.balance || {}, b = { normal: Object.assign({}, DEF_BAL.normal, ub.normal || {}), boss: Object.assign({}, DEF_BAL.boss, ub.boss || {}) }, win = row.win / row.n, turns = row.turns / row.n, hurt = row.hurt / row.n, v = [];
  if (boss) { if (win < b.boss.win) v.push('strong'); else if (turns > b.boss.turns[1]) v.push('long'); if (hurt < b.boss.hurt) v.push('weak'); else if (turns < b.boss.turns[0]) v.push('short'); }
  else { if (win < b.normal.win || hurt > b.normal.hurt[1]) v.push('strong'); else if (turns > b.normal.turns[1]) v.push('long'); if (hurt < b.normal.hurt[0] && turns < b.normal.turns[0] + 0.4) v.push('weak'); }
  return v;
}
function suggest(data, row, boss, verdict, snaps, seed) {
  const key = row.stage + ':' + row.gid, ss = snaps.get(key) || []; if (!ss.length) return null;
  const ids = [...new Set(data.groups[row.gid].enemies)], main = ids.slice().sort((a, b) => (row.by[b] || 0) - (row.by[a] || 0))[0];
  const trial = scale => { const r = { n: 0, win: 0, turns: 0, hurt: 0, hpEnd: 0, downs: 0, by: {} }, rng = R.makeRng(seed + 4242); for (let k = 0; k < 160; k++) { const st = clone(ss[k % ss.length]), B = fightScaled(st, scale, rng); r.n++; r.turns += B.turns; r.hurt += B.hurt; if (B.res === 'win') r.win++; } return r; };
  const fightScaled = (st, scale, rng) => { const B = R.createBattle(data, st, row.gid, { rng, scale }), max = B.allies.reduce((s, a) => s + a.base.hp, 0); let hurt = 0; while (!B.result && B.turn < 60) for (const e of B.runTurn(R.autoCommands(B))) if ((e.t === 'dmg' || e.t === 'dot') && e.target.s === 'ally') hurt += e.n; return { res: B.result || 'lose', turns: B.turn, hurt: hurt / max }; };
  const e = data.enemies[main], plans = [];
  const mk = (stats, f) => { const sc = {}; sc[main] = {}; stats.forEach(s => sc[main][s] = f); return sc; };
  const power = e.mag > e.atk ? ['mag', 'atk'] : ['atk', 'mag'];
  if (verdict.includes('strong')) for (const f of [0.9, 0.8, 0.7, 0.6, 0.5]) plans.push({ stats: power, f }, { stats: ['hp'], f });
  if (verdict.includes('weak')) for (const f of [1.15, 1.3, 1.5, 1.75, 2, 2.5]) plans.push({ stats: power, f }, { stats: ['hp'], f });
  if (verdict.includes('long')) for (const f of [0.85, 0.7, 0.55]) plans.push({ stats: ['hp'], f }, { stats: ['def'], f });
  if (verdict.includes('short')) for (const f of [1.25, 1.5, 2, 2.5]) plans.push({ stats: ['hp'], f });
  for (const p of plans) {
    const t = trial(mk(p.stats, p.f)); if (judge(data, t, boss).length) continue;
    const ch = p.stats.filter(s => e[s]).map(s => `${s} ${e[s]} → ${Math.max(1, Math.round(e[s] * p.f))}`).join(', ');
    return { enemy: main, change: ch, win: t.win / t.n, turns: t.turns / t.n, hurt: t.hurt / t.n };
  }
  return { enemy: main, change: null };
}

/* ================= 表 / report ================= */
const wid = s => [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) > 0xff ? 2 : 1), 0);
const padR = (s, n) => String(s) + ' '.repeat(Math.max(0, n - wid(s))), padL = (s, n) => ' '.repeat(Math.max(0, n - wid(s))) + String(s);
function table(head, rows) { const w = head.map((h, i) => Math.max(wid(h), ...rows.map(r => wid(r[i])))); const line = r => r.map((c, i) => i === 0 || i === r.length - 1 ? padR(c, w[i]) : padL(c, w[i])).join('  '); return [line(head), w.map(n => '-'.repeat(n)).join('  ')].concat(rows.map(line)).join('\n'); }
const pct = x => Math.round(x * 100) + '%';
function runAll(data, o) {
  const P = [], out = { problems: P };
  try { checkRefs(data, P); } catch (e) { P.push({ level: 'error', code: 'crash.refs', msg: String(e && e.stack || e) }); }
  const fatal = P.some(p => p.level === 'error');
  try { out.explore = explore(data, P); } catch (e) { if (!fatal) P.push({ level: 'error', code: 'crash.explore', msg: String(e && e.stack || e) }); }
  if (o.balance !== false && !P.some(p => p.level === 'error' && /^(ref|map\.width|map\.tile|crash)/.test(p.code))) {
    try {
      if (!data.route || !data.route.length) P.push({ level: 'warn', code: 'route.none', msg: M('data.route がないので、強さの点検をとばした', 'data.route is missing, so the balance check was skipped') });
      else {
        const sim = simulate(data, o.runs, o.seed, true); out.sim = sim; out.balance = [];
        for (const row of sim.rows.sort((a, b) => a.stage - b.stage || a.gid.localeCompare(b.gid))) {
          const boss = !!(data.route[row.stage].boss || data.groups[row.gid].boss), v = judge(data, row, boss), s = v.length ? suggest(data, row, boss, v, sim.snaps, o.seed) : null;
          out.balance.push({ row, boss, verdict: v, fix: s });
          if (v.length) P.push({ level: 'warn', code: 'balance.' + v[0], msg: `${stageName(data, row.stage)} / ${row.gid}: ${verdictText(v)}` + (s && s.change ? M(` → 直し方の例:enemies.${s.enemy} の ${s.change}(勝率 ${pct(s.win)}・${s.turns.toFixed(1)} ターン・受ける傷 ${pct(s.hurt)} になる見込み)`, ` → suggested fix: enemies.${s.enemy} ${s.change} (expected: win ${pct(s.win)}, ${s.turns.toFixed(1)} turns, damage taken ${pct(s.hurt)})`) : s ? M(` → enemies.${s.enemy} の数字 1 つでは直らない。組の数・技・なかまのレベル(道すじの戦う回数)を見直す`, ` → no single stat change of enemies.${s.enemy} fixes it; revisit the group size, skills, or party level (battles on the route)`) : '') });
        }
        sim.stages.forEach(s => { if (s.wipes / Math.max(1, s.n) > 0.15 && !data.route[s.i].boss) P.push({ level: 'warn', code: 'balance.wipes', msg: M(`${stageName(data, s.i)}: 全滅が ${pct(s.wipes / s.n)} の回で起きた(回復の手段か、敵の数を見直す)`, `${stageName(data, s.i)}: the party wiped in ${pct(s.wipes / s.n)} of runs (check healing supply or enemy counts)`) }); });
      }
    } catch (e) { P.push({ level: 'error', code: 'crash.balance', msg: String(e && e.stack || e) }); }
  }
  return out;
}
const stageName = (data, i) => { const n = data.route[i].name; return n ? (n[LANG] || n.ja || n.en) : 'stage ' + i; };
const verdictText = v => v.map(x => ({ strong: M('強すぎる', 'too strong'), weak: M('弱すぎる', 'too weak'), long: M('長すぎる', 'too long'), short: M('短すぎる', 'too short') }[x])).join('・');
function print(data, out, o) {
  const P = out.problems, by = l => P.filter(p => p.level === l);
  console.log(M('■ 参照・地図・旗', '== References, maps and flags =='));
  if (out.explore) console.log(M('  行けるマスの数: ', '  reachable tiles: ') + Object.entries(out.explore.tiles).map(([k, v]) => k + ' ' + v).join(', ') + M(out.explore.st.ended ? ' / おわりまで行ける' : ' / おわりまで行けない', out.explore.st.ended ? ' / ending reachable' : ' / ending NOT reachable'));
  for (const p of by('error').filter(p => !p.code.startsWith('balance'))) console.log('  ✗ [' + p.code + '] ' + p.msg);
  for (const p of by('warn').filter(p => !p.code.startsWith('balance'))) console.log('  ! [' + p.code + '] ' + p.msg);
  if (o.verbose) for (const p of by('info')) console.log('  · [' + p.code + '] ' + p.msg);
  if (out.balance) {
    console.log('\n' + M(`■ 強さ(AI の一行が道すじを ${o.runs} 回歩いた結果)`, `== Balance (AI parties walked the route ${o.runs} times) ==`));
    console.log(table([M('地点', 'Stage'), M('敵の組', 'Group'), M('回数', 'N'), M('勝率', 'Win'), M('ターン', 'Turns'), M('受けた傷', 'Hurt'), M('残りHP', 'HP left'), M('たおれた人', 'KOs'), M('判定', 'Verdict')],
      out.balance.map(b => [stageName(data, b.row.stage), b.row.gid + ' (' + data.groups[b.row.gid].enemies.join('+') + ')', b.row.n, pct(b.row.win / b.row.n), (b.row.turns / b.row.n).toFixed(1), pct(b.row.hurt / b.row.n), pct(b.row.hpEnd / b.row.n), (b.row.downs / b.row.n).toFixed(2), b.verdict.length ? verdictText(b.verdict) : 'ok'])));
    console.log('\n' + table([M('地点の終わり', 'End of stage'), M('平均Lv', 'Avg Lv'), M('所持金', 'Gold'), M('回復の道具', 'Heal items'), M('残りMP', 'MP left'), M('全滅した回', 'Wipes')], out.sim.stages.map(s => [stageName(data, s.i), (s.lv / s.n).toFixed(1), Math.round(s.gold / s.n), (s.heal / s.n).toFixed(1), pct(s.mp / s.n), pct(s.wipes / s.n)])));
    console.log(M('  受けた傷 = 1 回の戦闘で受けた傷の合計 ÷ 一行の最大 HP の合計。ふつうの敵は 4〜40%、ボスは 80% 以上・勝率 90% 以上を目安にしている(data.balance で変えられる)', '  Hurt = damage taken in one battle / total party max HP. Targets: 4-40% for normal fights; boss 80%+ with a 90%+ win rate (override in data.balance)'));
    for (const p of P.filter(p => p.code.startsWith('balance'))) console.log('  ! ' + p.msg);
  }
  const ne = by('error').length, nw = by('warn').length;
  console.log('\n' + M(`結果: 誤り ${ne} 件・注意 ${nw} 件`, `Result: ${ne} error(s), ${nw} warning(s)`) + (ne ? '' : M('(誤りなし)', ' (no errors)')));
}

/* ================= わざと壊して確かめる / self-test with broken data ================= */
function selftest(load) {
  /* 壊し方は、データの中から相手を探して決める(見本の名前に頼らないので、作り替えた物語でもそのまま使える)
     Each breakage finds its own target in the data, so the self-test also works on a re-themed game. */
  const SKIP = { skip: true };
  const walk = (cmds, f) => { for (const c of cmds || []) { f(c); if (c[0] === 'if') { walk(c[2], f); walk(c[3], f); } if (c[0] === 'choice') (c[2] || []).forEach(o => walk(o[1], f)); } };
  const strip = (cmds, pred) => (cmds || []).filter(c => !pred(c)).map(c => c[0] === 'if' ? ['if', c[1], strip(c[2], pred), strip(c[3], pred)] : c[0] === 'choice' ? ['choice', c[1], (c[2] || []).map(o => [o[0], strip(o[1], pred)])] : c);
  const allScripts = d => { const out = []; if (d.meta.intro) out.push({ get: () => d.meta.intro, set: v => { d.meta.intro = v; } }); for (const id in d.maps) d.maps[id].objects.forEach(o => { if (o.script) out.push({ get: () => o.script, set: v => { o.script = v; }, o, map: id }); }); for (const k in d.scripts || {}) out.push({ get: () => d.scripts[k], set: v => { d.scripts[k] = v; } }); return out; };
  const hasEnd = cmds => { let e = false; walk(cmds, c => { if (c[0] === 'end') e = true; }); return e; };
  const keyDoor = d => { for (const id in d.maps) for (const o of d.maps[id].objects) if (o.type === 'door' && o.key) return { map: id, o }; return null; };
  const bossEnemy = d => { const s = (d.route || []).find(s => s.boss && Array.isArray(s.battles)); return s ? d.groups[s.battles[0]].enemies[0] : null; };
  const mapStages = d => (d.route || []).filter(s => s.map && d.maps[s.map] && d.maps[s.map].encounters);
  const mostCommon = (d, st) => { const n = {}; d.maps[st.map].encounters.groups.forEach(g => d.groups[g[0]].enemies.forEach(e => { n[e] = (n[e] || 0) + (g[1] || 1); })); return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; };
  const cases = [
    ['無い物を参照 / missing item', d => { const k = keyDoor(d); const id = k ? k.o.key : Object.keys(d.items).find(i => Object.values(d.shops).some(s => s.items.includes(i))); if (!id) return SKIP; delete d.items[id]; }, ['ref.item']],
    ['おわりの場面に行けなくする / block the way to the ending', d => { const s = allScripts(d).find(s => s.o && hasEnd(s.get())); if (!s) return SKIP; const m = d.maps[s.map], solid = Object.keys(d.tiles).find(c => d.tiles[c].solid && m.rows.some(r => r.includes(c))); if (!solid) return SKIP; const o = s.o, w = o.w || 1, h = o.h || 1; for (let y = o.y - 1; y <= o.y + h; y++) for (let x = o.x - 1; x <= o.x + w; x++) { if (y < 0 || x < 0 || y >= m.rows.length || x >= m.rows[y].length || (x >= o.x && x < o.x + w && y >= o.y && y < o.y + h)) continue; m.rows[y] = m.rows[y].slice(0, x) + solid + m.rows[y].slice(x + 1); } }, ['obj.unreachable', 'end.unreachable']],
    ['旗を立て忘れる / flag never set', d => { const read = new Set(); for (const id in d.maps) d.maps[id].objects.forEach(o => R.condTerms(o.if).forEach(t => { if (t.kind === 'flag' && !t.neg) read.add(t.id); })); let flag = null; allScripts(d).forEach(s => walk(s.get(), c => { if (!flag && c[0] === 'set' && read.has(c[1])) flag = c[1]; })); if (!flag) return SKIP; allScripts(d).forEach(s => s.set(strip(s.get(), c => c[0] === 'set' && c[1] === flag))); }, ['flag.neverSet']],
    ['カギが手に入らない / key unobtainable', d => { const k = keyDoor(d); if (!k) return SKIP; for (const id in d.maps) d.maps[id].objects = d.maps[id].objects.filter(o => !(o.type === 'chest' && o.item === k.o.key)); allScripts(d).forEach(s => s.set(strip(s.get(), c => c[0] === 'give' && c[1] === k.o.key))); }, ['item.unobtainable']],
    ['出口のない部屋 / room with no exit', d => { const id = Object.keys(d.maps).find(id => id !== d.meta.start.map && d.maps[id].objects.some(o => o.type === 'warp') && !d.maps[id].objects.some(o => o.script && hasEnd(o.script)) && Object.keys(d.maps).some(m2 => m2 !== id && d.maps[m2].objects.some(o => o.type === 'warp' && o.to[0] === id))); if (!id) return SKIP; d.maps[id].objects = d.maps[id].objects.filter(o => o.type !== 'warp'); }, ['map.noExit']],
    ['地図の行の長さ / ragged map row', d => { const m = d.maps[d.meta.start.map]; m.rows[1] += m.rows[1][m.rows[1].length - 1]; }, ['map.width']],
    ['英語の文がない / missing English', d => { const id = Object.keys(d.items)[0]; d.items[id].name.en = ''; }, ['text.lang']],
    ['曲の長さがずれる / music length', d => { const k = Object.keys(d.music).find(k => d.music[k].voices.length > 1); if (!k) return SKIP; d.music[k].voices[1].notes += ' c3'; }, ['music.length']],
    ['絵の大きさ / art size', d => { const ch = Object.keys(d.tiles).find(c => typeof d.tiles[c].art === 'string' && Array.isArray(d.art[d.tiles[c].art])); if (!ch) return SKIP; const a = d.art[d.tiles[ch].art]; a[4] = a[4].slice(1); }, ['art.size']],
    ['ボスが強すぎる / boss too strong', d => { const e = bossEnemy(d); if (!e) return SKIP; d.enemies[e].atk *= 3; d.enemies[e].mag *= 3; }, ['balance.strong']],
    ['ボスが弱すぎる / boss too weak', d => { const e = bossEnemy(d); if (!e) return SKIP; d.enemies[e].hp = Math.round(d.enemies[e].hp * 0.15); }, ['balance.short', 'balance.weak'], true],
    ['ざこが強すぎる / mob too strong', d => { const st = mapStages(d)[0]; if (!st) return SKIP; d.enemies[mostCommon(d, st)].atk *= 4; }, ['balance.strong']],
    ['ざこが弱すぎる / mob too weak', d => { const ss = mapStages(d), st = ss[ss.length - 1]; if (!st) return SKIP; const e = mostCommon(d, st); d.enemies[e].hp = 4; d.enemies[e].atk = 1; d.enemies[e].mag = 0; }, ['balance.weak']]
  ];
  let fail = 0, skipped = 0; const base = runAll(load(), { runs: 120, seed: 1 }), be = base.problems.filter(p => p.level === 'error');
  console.log((be.length ? 'FAIL' : 'PASS') + '  ' + M('元のデータに誤りがない', 'original data has no errors') + (be.length ? ' → ' + be.map(p => p.code).join(',') : '')); if (be.length) fail++;
  for (const [name, mut, expect, any] of cases) {
    const d = load(); if (mut(d) === SKIP) { console.log('SKIP  ' + name + M('(このデータには当てはまる所がない)', ' (nothing to break in this data)')); skipped++; continue; }
    const codes = runAll(d, { runs: 120, seed: 1 }).problems.map(p => p.code);
    const ok = any ? expect.some(c => codes.includes(c)) : expect.every(c => codes.includes(c)); if (!ok) fail++;
    console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + ' → ' + expect.join(any ? ' | ' : ' + ') + (ok ? '' : '   got: ' + [...new Set(codes)].join(',')));
  }
  console.log(M(`わざと壊した ${cases.length - skipped} 通りのうち ${cases.length - skipped - fail + (be.length ? 1 : 0)} 通りを見つけた`, `Detected ${cases.length - skipped - fail + (be.length ? 1 : 0)} of ${cases.length - skipped} deliberately broken variants`));
  return fail;
}

if (require.main === module) {
  const load = () => { const p = path.resolve(dataPath); delete require.cache[p]; return require(p); };
  if (opt('selftest', false)) process.exit(selftest(load) ? 1 : 0);
  const o = { runs: +opt('runs', 300), seed: +opt('seed', 1), balance: !opt('no-balance', false), verbose: !!opt('verbose', false) }, data = load(), out = runAll(data, o);
  if (opt('json', false)) console.log(JSON.stringify({ problems: out.problems, tiles: out.explore && out.explore.tiles, ending: out.explore && out.explore.st.ended, balance: (out.balance || []).map(b => ({ stage: stageName(data, b.row.stage), group: b.row.gid, n: b.row.n, win: b.row.win / b.row.n, turns: b.row.turns / b.row.n, hurt: b.row.hurt / b.row.n, hpLeft: b.row.hpEnd / b.row.n, verdict: b.verdict, fix: b.fix })), stages: out.sim && out.sim.stages.map(s => ({ stage: stageName(data, s.i), lv: s.lv / s.n, gold: s.gold / s.n, wipes: s.wipes / s.n })) }, null, 1));
  else print(data, out, o);
  process.exit(out.problems.some(p => p.level === 'error') ? 1 : 0);
}
module.exports = { runAll, checkRefs, explore, simulate };
