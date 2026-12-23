/* jrpg-rules.js — JRPG の決まり(戦闘・成長・装備・条件)。画面を持たない。ブラウザと Node の両方で動く。
   Rules only (battle, growth, equipment, conditions). No DOM. Shared by the game and by check.js. MIT */
(function (root, factory) {
  const R = factory();
  if (typeof module === 'object' && module.exports) module.exports = R; else root.JRPGRules = R;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STATS = ['hp', 'mp', 'atk', 'def', 'mag', 'spd'];

  function makeRng(seed) {            // mulberry32:同じ種なら同じ結果 / same seed, same result
    let s = (seed >>> 0) || 1;
    return function () { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- 条件 / conditions:  'flag'  '!flag'  'a&b'  'a|b'  'item:id'  'party:id'  'gold>=50' ---------- */
  function condTerms(expr) {
    if (expr == null || expr === '' || typeof expr === 'boolean') return [];
    const out = [];
    String(expr).split('|').forEach(or => or.split('&').forEach(t => {
      t = t.trim(); const neg = t[0] === '!'; if (neg) t = t.slice(1);
      if (t.startsWith('item:')) out.push({ kind: 'item', id: t.slice(5), neg });
      else if (t.startsWith('party:')) out.push({ kind: 'party', id: t.slice(6), neg });
      else if (t.startsWith('gold>=')) out.push({ kind: 'gold', n: +t.slice(6), neg });
      else out.push({ kind: 'flag', id: t, neg });
    }));
    return out;
  }
  function cond(state, expr) {
    if (expr == null || expr === '') return true;
    if (typeof expr === 'boolean') return expr;
    return String(expr).split('|').some(or => or.split('&').every(t => {
      t = t.trim(); const neg = t[0] === '!'; if (neg) t = t.slice(1);
      let v;
      if (t.startsWith('item:')) v = (state.items[t.slice(5)] || 0) > 0;
      else if (t.startsWith('party:')) v = state.party.some(m => m.id === t.slice(6));
      else if (t.startsWith('gold>=')) v = state.gold >= +t.slice(6);
      else v = !!state.flags[t];
      return neg ? !v : v;
    }));
  }

  /* ---------- なかま・成長・装備 / members, growth, equipment ---------- */
  function expNeed(data, lv) { const c = data.rules && data.rules.exp || {}; return Math.floor((c.base || 10) * Math.pow(lv, c.pow || 1.8)); }
  function memberStats(data, m) {
    const a = data.actors[m.id], s = {};
    for (const k of STATS) s[k] = Math.floor(a.base[k] + (a.grow && a.grow[k] || 0) * (m.lv - 1));
    for (const slot in m.equip) { const it = data.items[m.equip[slot]]; if (it && it.equip) for (const k of STATS) if (it.equip[k]) s[k] += it.equip[k]; }
    return s;
  }
  function memberSkills(data, m) { return (data.actors[m.id].learn || []).filter(l => l[0] <= m.lv).map(l => l[1]); }
  function newMember(data, id, lv) {
    const a = data.actors[id]; const m = { id, lv: lv || a.lv || 1, exp: 0, equip: Object.assign({}, a.equip || {}), hp: 1, mp: 0 };
    const s = memberStats(data, m); m.hp = s.hp; m.mp = s.mp; return m;
  }
  function newState(data) {
    const st = data.meta.start;
    return { party: (data.meta.party || []).map(id => newMember(data, id)), items: Object.assign({}, data.meta.items || {}), gold: data.meta.gold || 0, flags: {}, map: st.map, x: st.x, y: st.y, dir: st.dir || 'down', steps: 0, time: 0, battles: 0 };
  }
  function addItem(state, id, n) { state.items[id] = (state.items[id] || 0) + (n == null ? 1 : n); if (state.items[id] <= 0) delete state.items[id]; }
  function gainExp(data, m, exp) {          // 戻り値:上がったレベルの一覧 / returns level-ups
    const ups = []; const cap = data.rules && data.rules.maxLevel || 30; m.exp += exp;
    while (m.lv < cap && m.exp >= expNeed(data, m.lv)) {
      m.exp -= expNeed(data, m.lv); const before = memberStats(data, m), old = memberSkills(data, m); m.lv++;
      const after = memberStats(data, m); m.hp += after.hp - before.hp; m.mp += after.mp - before.mp;
      ups.push({ id: m.id, lv: m.lv, learned: memberSkills(data, m).filter(s => old.indexOf(s) < 0), gain: STATS.reduce((o, k) => (o[k] = after[k] - before[k], o), {}) });
    }
    return ups;
  }
  function canEquip(data, m, itemId) { const it = data.items[itemId]; return !!(it && it.equip && (!it.equip.who || it.equip.who.indexOf(m.id) >= 0)); }
  function equip(data, state, m, itemId) {  // 持ち物から装備し、外した物を持ち物へ戻す / swap with inventory
    const it = data.items[itemId]; if (!canEquip(data, m, itemId) || !(state.items[itemId] > 0)) return false;
    const slot = it.equip.slot, old = m.equip[slot]; addItem(state, itemId, -1); if (old) addItem(state, old, 1); m.equip[slot] = itemId;
    const s = memberStats(data, m); m.hp = Math.min(m.hp, s.hp); m.mp = Math.min(m.mp, s.mp); return true;
  }
  function unequip(data, state, m, slot) { const old = m.equip[slot]; if (!old) return false; addItem(state, old, 1); delete m.equip[slot]; const s = memberStats(data, m); m.hp = Math.min(m.hp, s.hp); m.mp = Math.min(m.mp, s.mp); return true; }
  function fullHeal(data, state) { state.party.forEach(m => { const s = memberStats(data, m); m.hp = s.hp; m.mp = s.mp; }); }

  /* ---------- 地図の物の省略形を広げる / expand object shorthands (chest, door, warp, sign, npc) ---------- */
  function expandObject(mapId, o) {
    const e = Object.assign({ solid: true, trigger: 'talk' }, o);
    if (o.type === 'chest') {
      e.flag = o.flag || ('chest_' + mapId + '_' + o.x + '_' + o.y); e.sprite = { obj: 'chest', openIf: e.flag };
      const get = o.gold ? [['gold', o.gold]] : [['give', o.item, o.n || 1]];
      e.script = [['if', e.flag, [['say', null, '$empty']], [['sfx', 'chest'], ['set', e.flag]].concat(get)]];
    } else if (o.type === 'door') {
      e.flag = o.flag || ('door_' + mapId + '_' + o.x + '_' + o.y); e.sprite = { obj: 'door' }; e.if = (o.if ? o.if + '&' : '') + '!' + e.flag;
      e.script = o.key ? [['if', 'item:' + o.key, [['sfx', 'door'], ['set', e.flag], ['say', null, '$unlock']], [['say', null, '$locked']]]] : [['sfx', 'door'], ['set', e.flag]];
    } else if (o.type === 'warp') {
      e.solid = false; e.trigger = 'touch'; e.script = [['warp', o.to[0], o.to[1], o.to[2], o.to[3]]];
    } else if (o.type === 'sign') {
      e.sprite = o.sprite || { obj: 'sign' }; e.script = [['say', null, o.text]];
    } else if (o.type === 'npc') {
      e.sprite = o.sprite || { char: o.char, dir: o.dir || 'down' };
    }
    if (o.solid != null) e.solid = o.solid; if (o.trigger) e.trigger = o.trigger; if (o.script) e.script = o.script;
    return e;
  }

  /* ---------- 戦闘 / battle ---------- */
  function ref(b) { return { s: b.side, i: b.idx }; }
  function stat(data, b, k) {
    let v = b.base[k];
    for (const st in b.states) { const mod = data.states[st] && data.states[st].mod; if (mod && mod[k]) v *= mod[k]; }
    return v;
  }
  function elemMult(b, el) {
    if (!el) return 1; const d = b.def || {};
    if (d.weak && d.weak.indexOf(el) >= 0) return 1.5; if (d.resist && d.resist.indexOf(el) >= 0) return 0.5; return 1;
  }
  function meanDamage(data, user, tgt, eff) {  // 乱数を除いた見込み / expected damage without randomness
    const st = eff.stat || 'atk', a = stat(data, user, st), d = stat(data, tgt, 'def');
    let dmg = st === 'atk' ? (a - d / 2) * eff.power : (eff.base || 0) + a * eff.power - d / 4;
    dmg *= elemMult(tgt, eff.element); if (tgt.guard) dmg *= 0.5;
    return Math.max(1, dmg);
  }
  function allyBattler(data, m, idx) {
    const a = data.actors[m.id];
    return { side: 'ally', idx, id: m.id, name: a.name, ref: m, base: memberStats(data, m), hp: m.hp, mp: m.mp, states: {}, guard: false, skills: memberSkills(data, m) };
  }
  function setState(B, tgt, id, ev) {
    const sd = B.data.states[id]; if (!sd) return;
    const imm = tgt.def && tgt.def.immune; if (imm && imm.indexOf(id) >= 0) { ev.push({ t: 'immune', target: ref(tgt) }); return; }
    const tr = sd.turns || 3; tgt.states[id] = Array.isArray(tr) ? tr[0] + Math.floor(B.rng() * (tr[1] - tr[0] + 1)) : tr;
    ev.push({ t: 'state', target: ref(tgt), state: id, on: true });
  }
  function applyEffect(B, user, tgt, eff, ev) {
    const data = B.data, rng = B.rng;
    if (eff.revive) {
      if (tgt.hp <= 0) { tgt.hp = Math.max(1, Math.floor(tgt.base.hp * eff.revive)); tgt.states = {}; ev.push({ t: 'revive', target: ref(tgt), hp: tgt.hp }); }
      else ev.push({ t: 'noeffect', target: ref(tgt) });
      return;
    }
    if (tgt.hp <= 0) return;
    if (eff.power != null) {
      if (rng() < (eff.miss != null ? eff.miss : 0.04)) { ev.push({ t: 'miss', target: ref(tgt) }); return; }
      let dmg = meanDamage(data, user, tgt, eff) * (0.85 + rng() * 0.3);
      const crit = (eff.stat || 'atk') === 'atk' && rng() < (eff.crit != null ? eff.crit : 0.06); if (crit) dmg *= 1.6;
      dmg = Math.max(1, Math.round(dmg)); const m = elemMult(tgt, eff.element);
      tgt.hp = Math.max(0, tgt.hp - dmg);
      ev.push({ t: 'dmg', target: ref(tgt), n: dmg, crit, eff: m > 1 ? 'weak' : m < 1 ? 'resist' : null, element: eff.element || null, hp: tgt.hp });
      for (const st in tgt.states) if (data.states[st] && data.states[st].wakeOnHit) { delete tgt.states[st]; ev.push({ t: 'state', target: ref(tgt), state: st, on: false }); }
      if (tgt.hp <= 0) { tgt.states = {}; ev.push({ t: 'dead', target: ref(tgt) }); return; }
    }
    if (eff.heal) {
      const n = Math.round(((eff.heal.base || 0) + (eff.heal.mag || 0) * stat(data, user, 'mag')) * (0.95 + rng() * 0.1));
      const got = Math.min(n, tgt.base.hp - tgt.hp); tgt.hp += got; ev.push({ t: 'heal', target: ref(tgt), n: got, hp: tgt.hp });
    }
    if (eff.mp) { const got = Math.min(eff.mp, tgt.base.mp - tgt.mp); tgt.mp += got; ev.push({ t: 'mp', target: ref(tgt), n: got }); }
    if (eff.cure) { let any = false; eff.cure.forEach(st => { if (tgt.states[st]) { delete tgt.states[st]; any = true; ev.push({ t: 'state', target: ref(tgt), state: st, on: false }); } }); if (!any && !eff.heal && !eff.mp) ev.push({ t: 'noeffect', target: ref(tgt) }); }
    if (eff.state) { if (rng() < (eff.state.rate != null ? eff.state.rate : 1)) setState(B, tgt, eff.state.id, ev); else if (eff.power == null) ev.push({ t: 'miss', target: ref(tgt) }); }
  }

  function createBattle(data, state, groupId, opts) {
    opts = opts || {}; const group = data.groups[groupId]; if (!group) throw new Error('no group: ' + groupId);
    const rng = opts.rng || makeRng(opts.seed || (Date.now() & 0xffffff));
    const scale = opts.scale || {};        // 点検用:敵の強さに掛ける数 / check.js: per-enemy stat multipliers
    const count = {}; group.enemies.forEach(id => count[id] = (count[id] || 0) + 1); const seen = {};
    const B = {
      data, state, group, groupId, rng, turn: 0, result: null, escapeTries: 0,
      allies: state.party.map((m, i) => allyBattler(data, m, i)),
      enemies: group.enemies.map((id, i) => {
        const d = data.enemies[id]; if (!d) throw new Error('no enemy: ' + id);
        const sc = scale[id] || {}; const base = {}; for (const k of STATS) base[k] = Math.max(k === 'hp' ? 1 : 0, Math.round((d[k] || 0) * (sc[k] || 1)));
        seen[id] = (seen[id] || 0) + 1;
        return { side: 'enemy', idx: i, id, name: d.name, letter: count[id] > 1 ? 'ABCDEF'[seen[id] - 1] : '', def: d, base, hp: base.hp, mp: base.mp, states: {}, guard: false };
      })
    };
    B.side = s => s === 'ally' ? B.allies : B.enemies;
    B.get = r => B.side(r.s)[r.i];
    B.living = s => B.side(s).filter(b => b.hp > 0);
    B.canAct = b => b.hp > 0 && !Object.keys(b.states).some(st => data.states[st] && data.states[st].skip);
    B.needsCommand = () => B.allies.filter(B.canAct);
    B.runTurn = cmds => runTurn(B, cmds || {});
    B.finish = () => finish(B);
    return B;
  }
  function pickTargets(B, user, target, wanted, allowDead) {
    const own = B.side(user.side), foe = B.side(user.side === 'ally' ? 'enemy' : 'ally'), alive = l => l.filter(b => b.hp > 0);
    if (target === 'self') return [user];
    if (target === 'enemies') return alive(foe);
    if (target === 'allies') return alive(own);
    const pool = target === 'ally' ? own : foe; let t = wanted != null ? pool[wanted] : null;
    if (!t || (t.hp <= 0 && !allowDead)) { const l = allowDead ? pool.filter(b => b.hp <= 0) : alive(pool); t = l.length ? l[Math.floor(B.rng() * l.length)] : null; }
    return t ? [t] : [];
  }
  function enemyAction(B, e) {
    const data = B.data, hpr = e.hp / e.base.hp;
    const list = (e.def.ai || [{ skill: 'attack' }]).filter(a => {
      if (a.hpBelow != null && hpr > a.hpBelow) return false;
      if (a.hpAbove != null && hpr <= a.hpAbove) return false;
      if (a.every && B.turn % a.every !== (a.at || 0)) return false;
      const sk = data.skills[a.skill]; if (sk && (sk.mp || 0) > e.mp) return false;
      if (sk && sk.effect && sk.effect.state && !sk.effect.power && sk.target === 'self' && e.states[sk.effect.state.id]) return false;
      return true;
    });
    let pick = list.find(a => a.force);
    if (!pick) { let tot = 0; list.forEach(a => tot += (a.w || 1)); let r = B.rng() * tot; pick = list[list.length - 1]; for (const a of list) { r -= (a.w || 1); if (r < 0) { pick = a; break; } } }
    return { type: 'skill', id: pick ? pick.skill : 'attack', target: null };
  }
  function perform(B, user, c, ev) {
    const data = B.data, state = B.state;
    if (c.type === 'guard') { user.guard = true; ev.push({ t: 'guard', who: ref(user) }); return; }
    let def, eff, tgtKind;
    if (c.type === 'item') {
      def = data.items[c.id]; if (!def || !def.use || !(state.items[c.id] > 0)) { ev.push({ t: 'noitem', who: ref(user), item: c.id }); return; }
      addItem(state, c.id, -1); eff = def.use; tgtKind = def.use.target || 'ally'; ev.push({ t: 'use', who: ref(user), item: c.id });
    } else {
      def = data.skills[c.id]; if (!def) throw new Error('no skill: ' + c.id);
      if ((def.mp || 0) > user.mp) { ev.push({ t: 'nomp', who: ref(user), skill: c.id }); return; }
      user.mp -= def.mp || 0; eff = def.effect || {}; tgtKind = def.target || 'enemy'; ev.push({ t: 'use', who: ref(user), skill: c.id });
    }
    const targets = pickTargets(B, user, tgtKind, c.target, !!eff.revive);
    if (!targets.length) { ev.push({ t: 'noeffect' }); return; }
    for (let h = 0; h < (eff.hits || 1); h++) for (const t of targets) applyEffect(B, user, t, eff, ev);
  }
  function over(B) { if (!B.living('enemy').length) B.result = 'win'; else if (!B.living('ally').length) B.result = 'lose'; return !!B.result; }
  function runTurn(B, cmds) {
    const data = B.data, ev = []; if (B.result) return ev; B.turn++;
    B.allies.concat(B.enemies).forEach(b => b.guard = false);
    let escFail = false;
    if (Object.keys(cmds).some(i => cmds[i] && cmds[i].type === 'escape')) {
      if (B.group.noEscape) { ev.push({ t: 'escape', ok: false, blocked: true }); escFail = true; }
      else {
        const avg = l => l.reduce((s, b) => s + stat(data, b, 'spd'), 0) / Math.max(1, l.length);
        const ch = Math.max(0.35, Math.min(0.95, 0.55 + (avg(B.living('ally')) - avg(B.living('enemy'))) * 0.03 + B.escapeTries * 0.2));
        B.escapeTries++;
        if (B.rng() < ch) { B.result = 'escape'; ev.push({ t: 'escape', ok: true }); return ev; }
        ev.push({ t: 'escape', ok: false }); escFail = true;
      }
    }
    const acts = [];
    B.allies.forEach(a => { if (a.hp > 0 && !escFail && cmds[a.idx]) acts.push({ b: a, c: cmds[a.idx] }); });
    B.enemies.forEach(e => { if (e.hp > 0) acts.push({ b: e, c: enemyAction(B, e) }); });
    acts.forEach(a => a.p = (a.c.type === 'guard' ? 1e4 : 0) + stat(data, a.b, 'spd') * (0.8 + B.rng() * 0.4));
    acts.sort((x, y) => y.p - x.p);
    for (const a of acts) {
      if (a.b.hp <= 0) continue;
      if (!B.canAct(a.b)) { ev.push({ t: 'cantact', who: ref(a.b), state: Object.keys(a.b.states).find(st => data.states[st] && data.states[st].skip) }); continue; }
      perform(B, a.b, a.c, ev);
      if (over(B)) break;
    }
    if (!B.result) {                  // ターンの終わり:毒・効果の残り / end of turn: poison, timers
      for (const b of B.allies.concat(B.enemies)) {
        if (b.hp <= 0) continue;
        for (const st of Object.keys(b.states)) {
          const sd = data.states[st];
          if (sd && sd.dot) { const n = Math.max(1, Math.round(b.base.hp * sd.dot)); b.hp = Math.max(0, b.hp - n); ev.push({ t: 'dot', target: ref(b), n, state: st, hp: b.hp }); if (b.hp <= 0) { b.states = {}; ev.push({ t: 'dead', target: ref(b) }); break; } }
          if (--b.states[st] <= 0) { delete b.states[st]; ev.push({ t: 'state', target: ref(b), state: st, on: false }); }
        }
      }
      over(B);
    }
    if (B.result) ev.push({ t: 'end', result: B.result });
    return ev;
  }
  function finish(B) {
    const data = B.data, state = B.state, out = { result: B.result, exp: 0, gold: 0, drops: [], levelups: [] };
    B.allies.forEach(a => { a.ref.hp = Math.max(1, Math.min(a.hp, a.base.hp)); a.ref.mp = a.mp; });
    if (B.result === 'win') {
      B.enemies.forEach(e => { out.exp += e.def.exp || 0; out.gold += e.def.gold || 0; (e.def.drops || []).forEach(d => { if (B.rng() < d.rate) out.drops.push(d.item); }); });
      state.gold += out.gold; out.drops.forEach(id => addItem(state, id, 1));
      state.party.forEach(m => { out.levelups = out.levelups.concat(gainExp(data, m, out.exp)); });
    }
    state.battles = (state.battles || 0) + 1;
    return out;
  }

  /* ---------- 地図の上で技・道具を使う / use a skill or item on the map ---------- */
  function useOnMap(data, state, userIdx, src, targetIdx, rng) {
    const B = { data, state, rng: rng || Math.random, allies: state.party.map((m, i) => allyBattler(data, m, i)) };
    const user = B.allies[userIdx], ev = []; let eff, kind;
    if (src.item) { const it = data.items[src.item]; if (!it || !it.use || !(state.items[src.item] > 0)) return { ok: false, ev }; eff = it.use; kind = eff.target || 'ally'; }
    else { const sk = data.skills[src.skill]; if (!sk || !sk.menu || (sk.mp || 0) > user.mp) return { ok: false, ev }; eff = sk.effect; kind = sk.target; }
    if (eff.power != null && !eff.heal) return { ok: false, ev };
    const targets = kind === 'allies' ? B.allies.filter(b => b.hp > 0) : [B.allies[kind === 'self' ? userIdx : targetIdx]];
    const useful = targets.some(t => t && ((eff.heal && t.hp > 0 && t.hp < t.base.hp) || (eff.mp && t.mp < t.base.mp) || (eff.revive && t.hp <= 0) || (eff.cure && eff.cure.some(s => t.states[s]))));
    if (!useful) return { ok: false, ev };
    if (src.item) addItem(state, src.item, -1); else user.mp -= data.skills[src.skill].mp || 0;
    targets.forEach(t => applyEffect(B, user, t, eff, ev));
    B.allies.forEach(a => { a.ref.hp = Math.max(1, a.hp); a.ref.mp = a.mp; });
    return { ok: true, ev };
  }

  /* ---------- おまかせの作戦(点検と自動戦闘で使う)/ auto-battle policy (used by check.js and the Auto command) ---------- */
  function autoCommands(B) {
    const data = B.data, state = B.state, cmds = {}, planned = {}, healing = {}, reviving = {};
    const boss = !!B.group.boss, foes = B.living('enemy');
    const itemLeft = id => (state.items[id] || 0) - (planned[id] || 0);
    const hasState = (list, id) => list.every(b => b.states[id]);
    for (const a of B.needsCommand()) {
      const skills = a.skills.map(id => ({ id, d: data.skills[id] })).filter(s => s.d && (s.d.mp || 0) <= a.mp);
      const items = Object.keys(state.items).filter(id => data.items[id] && data.items[id].use && itemLeft(id) > 0);
      let cmd = null;
      const dead = B.allies.find(x => x.hp <= 0 && !reviving[x.idx]);
      if (dead) {
        const s = skills.find(s => s.d.effect.revive), it = items.find(id => data.items[id].use.revive);
        if (s) cmd = { type: 'skill', id: s.id, target: dead.idx }; else if (it) { cmd = { type: 'item', id: it, target: dead.idx }; planned[it] = (planned[it] || 0) + 1; }
        if (cmd) reviving[dead.idx] = 1;
      }
      if (!cmd) {
        const hurt = B.living('ally').filter(x => !healing[x.idx]).sort((x, y) => x.hp / x.base.hp - y.hp / y.base.hp), low = hurt[0];
        const nLow = hurt.filter(x => x.hp / x.base.hp < 0.55).length, th = boss ? 0.5 : 0.38;
        const all = skills.filter(s => s.d.effect.heal && s.d.target === 'allies')[0];
        if (all && nLow >= 2) { cmd = { type: 'skill', id: all.id }; hurt.forEach(x => healing[x.idx] = 1); }
        else if (low && low.hp / low.base.hp < th) {
          const s = skills.filter(s => s.d.effect.heal && s.d.target === 'ally').sort((x, y) => (y.d.effect.heal.mag || 0) - (x.d.effect.heal.mag || 0))[0];
          const need = low.base.hp - low.hp;
          const it = items.filter(id => data.items[id].use.heal && (data.items[id].use.target || 'ally') === 'ally').sort((x, y) => { const hx = data.items[x].use.heal.base, hy = data.items[y].use.heal.base; return (hx >= need ? hx : 1e4 - hx) - (hy >= need ? hy : 1e4 - hy); })[0];
          if (s) cmd = { type: 'skill', id: s.id, target: low.idx }; else if (it) { cmd = { type: 'item', id: it, target: low.idx }; planned[it] = (planned[it] || 0) + 1; }
          if (cmd) healing[low.idx] = 1;
        }
      }
      if (!cmd && boss) {            // ボス戦:まだ掛かっていない強化・弱体を先に / boss: buffs and debuffs first
        const s = skills.find(s => { const e = s.d.effect; if (!e.state || e.power != null || e.heal) return false; const sd = data.states[e.state.id]; if (!sd || !sd.mod) return false; return s.d.target === 'allies' || s.d.target === 'self' ? !hasState(B.living('ally'), e.state.id) : !hasState(foes, e.state.id) && !(foes[0].def.immune || []).includes(e.state.id); });
        if (s) cmd = { type: 'skill', id: s.id, target: foes[0].idx };
      }
      if (!cmd) {
        const atk = { id: 'attack', d: data.skills.attack }; let best = null;
        for (const s of [atk].concat(skills.filter(s => s.d.effect.power != null && s.id !== 'attack'))) {
          const e = s.d.effect, multi = s.d.target === 'enemies'; let tot = 0, tgt = null, tv = -1;
          for (const f of foes) {
            const d = Math.min(f.hp, meanDamage(data, a, f, e) * (e.hits || 1)); if (multi) { tot += d; continue; }
            const v = d + (d >= f.hp ? 1000 + f.hp : 0) - f.hp * 0.01; if (v > tv) { tv = v; tgt = f; tot = d; }
          }
          const mp = s.d.mp || 0, thrift = boss ? 0.02 : (a.mp / Math.max(1, a.base.mp) > 0.5 ? 0.06 : 0.2);
          const score = tot / (1 + mp * thrift);
          if (!best || score > best.score) best = { score, cmd: { type: 'skill', id: s.id, target: tgt ? tgt.idx : null } };
        }
        cmd = best.cmd;
      }
      cmds[a.idx] = cmd;
    }
    return cmds;
  }
  function autoRecover(data, state, threshold) {  // 戦闘の合間の回復 / healing between battles
    let guard = 40;
    while (guard-- > 0) {
      const stats = state.party.map(m => memberStats(data, m));
      let ti = -1, worst = threshold == null ? 0.6 : threshold;
      state.party.forEach((m, i) => { const r = m.hp / stats[i].hp; if (r < worst) { worst = r; ti = i; } });
      if (ti < 0) break; let done = false;
      for (let u = 0; u < state.party.length && !done; u++) for (const id of memberSkills(data, state.party[u])) {
        const sk = data.skills[id]; if (sk.menu && sk.effect.heal && state.party[u].mp >= (sk.mp || 0) + (data.rules && data.rules.keepMp || 0)) { done = useOnMap(data, state, u, { skill: id }, ti).ok; if (done) break; }
      }
      if (!done) for (const id of Object.keys(state.items)) { const it = data.items[id]; if (it.use && it.use.heal && !it.use.revive) { done = useOnMap(data, state, 0, { item: id }, ti).ok; if (done) break; } }
      if (!done) break;
    }
  }

  return { STATS, makeRng, cond, condTerms, expNeed, memberStats, memberSkills, newMember, newState, addItem, gainExp, canEquip, equip, unequip, fullHeal, expandObject, createBattle, meanDamage, stat, useOnMap, autoCommands, autoRecover };
});
