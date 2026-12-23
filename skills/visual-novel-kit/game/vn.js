/* visual-novel-kit / vn.js — ノベルゲームを動かす画面の部分。依存なし。MIT License.
   The player. Usage: VN.start({ root: document.getElementById('vn'), story: window.VN_STORY }) */
(function () {
  'use strict';
  const P = window.VNScript, A = window.VNArt, SND = window.VNSound;
  const UI = {
    ja: { start: 'はじめから', cont: 'つづきから', load: 'ロード', save: 'セーブ', ends: '結末の一覧', set: '設定', menu: '設定', lang: 'English', auto: 'オート', skip: '早送り', log: '履歴', title: 'タイトルへ', next: '次へ', close: '閉じる', slot: '枠', autos: '自動', empty: 'まだ何もありません', saved: 'セーブしました', loaded: 'ロードしました', saveFail: 'この端末には保存できませんでした', speed: '文字の速さ', wait: 'オートの間', size: '文字の大きさ', bgm: '音楽の音量', se: '効果音の音量', vert: '縦書き', unread: '未読も早送りする', on: 'あり', off: 'なし', choose: '選んでください', end: '結末', found: '見つけた結末', noread: 'ここから先はまだ読んでいません', back: 'この行へ戻る', toTitle: 'タイトルへ戻りますか? 続きは「自動」の枠に残ります。', over: 'この枠を上書きしますか?', yes: 'はい', no: 'いいえ', logEmpty: 'まだ履歴がありません', hint: 'ヒント', unknown: 'まだ見ていない結末', opened: '選んだことがあります', keys: 'キー:Enter/Space 次へ・A オート・F 早送り・L 履歴・S セーブ・O ロード・H 窓を隠す・V 縦書き・G 言語', picked: '選択' },
    en: { start: 'New game', cont: 'Continue', load: 'Load', save: 'Save', ends: 'Endings', set: 'Settings', menu: 'Menu', lang: '日本語', auto: 'Auto', skip: 'Skip', log: 'Log', title: 'Title', next: 'Next', close: 'Close', slot: 'Slot', autos: 'Auto', empty: 'Empty', saved: 'Saved', loaded: 'Loaded', saveFail: 'Could not save on this device', speed: 'Text speed', wait: 'Auto-play pause', size: 'Text size', bgm: 'Music volume', se: 'Effects volume', vert: 'Vertical text', unread: 'Skip unread text too', on: 'On', off: 'Off', choose: 'Choose one', end: 'Ending', found: 'Endings found', noread: 'You have not read past this point yet', back: 'Return to this line', toTitle: 'Return to the title? Your place stays in the Auto slot.', over: 'Overwrite this slot?', yes: 'Yes', no: 'No', logEmpty: 'Nothing here yet', hint: 'Hint', unknown: 'Not seen yet', opened: 'You have picked this before', keys: 'Keys: Enter/Space next · A auto · F skip · L log · S save · O load · H hide window · G language', picked: 'Chosen' }
  };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const svgUrl = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  class Game {
    constructor({ root, story }) {
      const S = this.S = P.parse(story); this.root = root; this.key = 'vnk:' + S.id;
      S.problems.filter(p => p.level === 'error').forEach(p => console.error(`[story ${p.line}] ${p.msg}`));
      this.mem = {}; const sys = this.read('sys') || {};
      const nav = (navigator.language || '').slice(0, 2);
      this.cfg = Object.assign({ lang: S.langs.includes(nav) ? nav : S.langs.includes('en') && S.langs[0] !== nav ? 'en' : S.langs[0], cps: 32, wait: 50, size: 100, bgm: 60, se: 70, vert: false, unread: false }, sys.cfg);
      if (!S.langs.includes(this.cfg.lang)) this.cfg.lang = S.langs[0];
      this.seen = new Set(sys.seen); this.ends = new Set(sys.ends); this.picks = new Set(sys.picks);
      this.snd = SND.create(); this.snd.addSongs(S.songs); this.epoch = 0; this.log = []; this.stage = P.newStage(); this.mode = 'title';
      this.build(); this.applyCfg(); this.preload(); this.showTitle();
      setInterval(() => this.blink(), 400); setInterval(() => this.lips(), 95);
    }
    /* ---------- 保存 / storage ---------- */
    read(k) { try { return JSON.parse(localStorage.getItem(this.key + ':' + k)); } catch (e) { return this.mem[k] || null; } }
    write(k, v) { this.mem[k] = v; try { localStorage.setItem(this.key + ':' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
    saveSys() { this.write('sys', { cfg: this.cfg, seen: [...this.seen], ends: [...this.ends], picks: [...this.picks] }); }
    snap() {
      const log = this.log.slice(-60); if (this.cur && this.cur.t === 'say') log.pop();
      return { v: 1, h: this.S.hash, ip: this.ip, scene: (this.S.ops[this.ip] || {}).scene, vars: this.vars, stage: this.stage, last: this.last, log, t: Date.now() };
    }
    save(slot, quiet) { const ok = this.write('slot' + slot, this.snap()); if (!quiet) this.toast(ok ? this.u('saved') : this.u('saveFail')); return ok; }
    load(slot) {
      const d = this.read('slot' + slot); if (!d) return false; const same = d.h === this.S.hash;
      // 台本が変わっていたら、行の番号は当てにならないので場面の頭から / story edited: resume at the scene start
      this.log = same ? d.log : []; this.vars = Object.assign(P.initVars(this.S), d.vars); this.last = same ? d.last : null;
      const ip = same ? d.ip : (this.S.labels[d.scene] != null ? this.S.labels[d.scene] : this.S.labels.start);
      this.stopModes(); this.resume(ip, d.stage); this.toast(this.u('loaded')); return true;
    }
    latest() { let best = null; for (let i = 0; i <= 8; i++) { const d = this.read('slot' + i); if (d && (!best || d.t > best.t)) best = { i, t: d.t }; } return best; }

    /* ---------- 言語と文字 / language and text ---------- */
    u(k) { return (UI[this.cfg.lang] || UI.en)[k]; }
    tx(a) { if (!a) return ''; const i = this.S.langs.indexOf(this.cfg.lang); return a[i] || a[0] || ''; }
    /* ---------- 画面を組む / build DOM ---------- */
    build() {
      const r = this.root; r.classList.add('vn'); r.dataset.theme = this.S.theme; r.innerHTML = '';
      const add = (p, t, c) => { const e = el(t, c); p.append(e); return e; };
      this.$view = add(r, 'div', 'vn-view'); this.$view.setAttribute('role', 'img');
      this.$bg = add(this.$view, 'div', 'vn-bgs'); this.$wx = add(this.$view, 'canvas', 'vn-wx'); this.$chs = add(this.$view, 'div', 'vn-chs'); this.$dim = add(this.$view, 'div', 'vn-dim'); this.$flash = add(this.$view, 'div', 'vn-flash');
      this.$chap = add(r, 'div', 'vn-chapter');
      this.$play = add(r, 'main', 'vn-play');
      this.$box = add(this.$play, 'section', 'vn-box'); this.$name = add(this.$box, 'div', 'vn-name'); this.$text = add(this.$box, 'div', 'vn-text'); this.$name.setAttribute('aria-hidden', 'true'); this.$text.setAttribute('aria-hidden', 'true');
      this.$next = add(this.$box, 'button', 'vn-next'); this.$next.type = 'button';
      this.$ch = add(this.$play, 'div', 'vn-choices'); this.$ch.setAttribute('role', 'group'); this.$ch.tabIndex = -1;
      this.$hud = add(this.$play, 'nav', 'vn-hud');
      this.$live = add(r, 'div', 'vn-sr'); this.$live.setAttribute('aria-live', 'polite'); this.$live.setAttribute('role', 'log');
      this.$title = add(r, 'main', 'vn-title'); this.$end = add(r, 'main', 'vn-end'); this.$toast = add(r, 'div', 'vn-toast'); this.$toast.setAttribute('role', 'status');
      this.$dlg = add(r, 'dialog', 'vn-dlg'); this.$ask = add(r, 'dialog', 'vn-dlg vn-ask');
      this.$dlg.addEventListener('close', () => { this.wake(); if (this.mode === 'play') this.focusPlay(); else if (this.mode === 'title') (this.$title.querySelector('button') || r).focus(); });
      this.$dlg.addEventListener('click', e => { if (e.target === this.$dlg) this.$dlg.close(); });
      this.hud = {};
      for (const k of ['auto', 'skip', 'log', 'save', 'load', 'set']) { const b = add(this.$hud, 'button', 'vn-h'); b.type = 'button'; b.onclick = e => { e.stopPropagation(); this.act(k); }; this.hud[k] = b; }
      this.$next.onclick = e => { e.stopPropagation(); this.tap(); };
      this.$play.addEventListener('click', e => { if (!e.target.closest('button')) this.tap(); });
      document.addEventListener('pointerdown', () => this.snd.unlock()); document.addEventListener('keydown', e => { this.snd.unlock(); this.keydown(e); });
      this.$play.addEventListener('wheel', e => { if (e.deltaY < -20 && !this.$dlg.open) this.act('log'); }, { passive: true });
      addEventListener('resize', () => this.sizeWx());
      document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.save(0, true); });
    }
    applyCfg() {
      const c = this.cfg, r = this.root; this.snd.setVolume({ bgm: c.bgm / 100, se: c.se / 100 });
      r.lang = c.lang; document.documentElement.lang = c.lang; r.style.setProperty('--vn-size', c.size / 100); document.title = this.tx(this.S.title);
      r.classList.toggle('vn-vert', !!c.vert && ['ja', 'zh'].includes(c.lang));
      for (const k in this.hud) this.hud[k].textContent = this.u(k === 'set' ? 'menu' : k);
      this.$next.setAttribute('aria-label', this.u('next')); this.$hud.setAttribute('aria-label', this.u('set')); this.$ch.setAttribute('aria-label', this.u('choose')); this.alt();
    }
    alt() { const b = this.S.bgs[this.stage.bg]; this.$view.setAttribute('aria-label', [b && this.tx(b.alt), ...this.stage.chars.map(c => this.tx((this.S.chars[c.id] || {}).name))].filter(Boolean).join(' / ') || this.tx(this.S.title)); }
    setLang(l) {
      this.cfg.lang = l; this.saveSys(); this.applyCfg();
      if (this.mode === 'title') this.showTitle(true); if (this.mode === 'end') this.showEnd(this.endId, true);
      if (this.mode === 'play' && this.cur) { const op = this.cur.t === 'say' ? this.cur : this.S.ops[this.last]; if (op) this.drawText(op, true); if (this.cur.t === 'choice') this.drawChoices(this.cur); }
    }

    /* ---------- 舞台 / stage ---------- */
    preload() { const f = []; for (const k in this.S.bgs) if (this.S.bgs[k].file) f.push(this.S.bgs[k].file); for (const k in this.S.faces) { const x = this.S.faces[k]; f.push(x.file, x.blink, x.talk); } this.pre = f.filter(Boolean).map(s => { const i = new Image(); i.src = s; return i; }); }
    bgImage(id) { const b = this.S.bgs[id]; if (!b) return 'none'; if (b.url) return b.url; return b.url = b.file ? `url("${encodeURI(b.file)}")` : b.draw ? svgUrl(A.background(b.draw, b.opt)) : 'none'; }
    async drawBg(id, fx, sec) {
      const b = this.S.bgs[id] || {}, d = el('div', 'vn-bg'); d.style.backgroundImage = this.bgImage(id); if (b.color) d.style.backgroundColor = b.color;
      const old = [...this.$bg.children], fast = this.skip || fx === 'cut' || !old.length; this.$view.dataset.time = (b.opt && b.opt.time) || 'day'; this.$view.dataset.cg = b.cg ? 1 : 0;
      if (!fast && (fx === 'black' || fx === 'white')) { this.dim(fx, sec / 2); await this.pause(sec / 2); this.$bg.replaceChildren(d); this.dim('', sec / 2); await this.pause(sec / 2); return; }
      this.dim('', .2); this.$bg.append(d);
      if (!fast) { const T = { fade: [{ opacity: 0 }, { opacity: 1 }], wipe: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], iris: [{ clipPath: 'circle(0% at 50% 42%)' }, { clipPath: 'circle(75% at 50% 42%)' }] }[calm() ? 'fade' : fx] || []; d.animate(T, { duration: sec * 1000, easing: 'ease-in-out' }); await this.pause(sec); }
      old.forEach(o => o.remove());
    }
    dim(color, sec) { this.$dim.style.transitionDuration = (this.skip ? 0 : sec) + 's'; if (color) this.$dim.style.backgroundColor = color === 'white' ? '#fffdf6' : '#0a0b18'; this.$dim.style.opacity = color ? 1 : 0; }
    face(e, id, face) {   // 立ち絵の中身を描く。画像があれば画像、なければ SVG
      if (e.dataset.face === face) return; e.dataset.face = face; const S = this.S, f = S.faces[id + '/' + face] || (!(S.chars[id] || {}).look && S.faces[id + '/normal']);
      if (f) { e.replaceChildren(...[['file', 'vn-eo'], ['blink', 'vn-ec'], ['talk', 'vn-mo']].filter(x => f[x[0]]).map(x => { const i = new Image(); i.src = f[x[0]]; i.alt = ''; i.className = 'vn-img ' + (x[0] === 'file' ? '' : x[1]); return i; })); return; }
      e.innerHTML = A.character((S.chars[id] || {}).look || {}, face, id);
    }
    syncChars(fx) {
      const now = this.stage.chars; this.$chs.dataset.n = now.length; this.root.classList.toggle('vn-many', now.length > 1);
      for (const e of [...this.$chs.children]) if (!now.find(c => c.id === e.dataset.id) && !e.dataset.out) {
        e.dataset.out = 1; if (this.skip || fx === 'cut') e.remove(); else e.animate([{ opacity: 1 }, { opacity: 0, transform: fx === 'slide' ? 'translateX(12%)' : 'none' }], { duration: 380, fill: 'forwards' }).onfinish = () => e.remove();
      }
      for (const c of now) {
        let e = [...this.$chs.children].find(x => x.dataset.id === c.id && !x.dataset.out);
        if (!e) { e = el('div', 'vn-ch'); e.dataset.id = c.id; e.append(el('div', 'vn-body')); this.$chs.append(e); if (!this.skip && fx !== 'cut') e.animate([{ opacity: 0, transform: fx === 'slide' ? `translateX(${c.pos < 50 ? -18 : 18}%)` : 'translateY(1.5%)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: 'ease-out' }); }
        e.style.left = c.pos + '%'; this.face(e.firstChild, c.id, c.face);
      }
      this.alt();
    }
    focusSpeaker(id) { const on = this.stage.chars.some(c => c.id === id); for (const e of this.$chs.children) e.classList.toggle('vn-back', on && e.dataset.id !== id); }
    blink() { if (document.hidden) return; for (const e of this.$chs.children) if (!e.dataset.b && Math.random() < .13) { e.dataset.b = 1; e.classList.add('blink'); setTimeout(() => { e.classList.remove('blink'); delete e.dataset.b; }, 130); } }
    lips() { for (const e of this.$chs.children) e.classList.toggle('talk', !!this.typing && !this.hush && e.dataset.id === (this.cur && this.cur.who) && Math.random() < .55); }
    /* 雨・雪・花びら / weather particles */
    sizeWx() { const c = this.$wx, b = this.$view.getBoundingClientRect(); c.width = b.width; c.height = b.height; }
    setWeather(k) {
      if (this.wx === k) return; this.wx = k; cancelAnimationFrame(this.raf); this.sizeWx(); const c = this.$wx, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); if (k === 'none') return;
      const N = { rain: 150, snow: 90, petals: 34 }[k], p = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), z: .4 + Math.random() * .6, a: Math.random() * 6 })); let t0 = performance.now();
      const step = t => {
        const dt = Math.min(.05, (t - t0) / 1000), W = c.width, H = c.height; t0 = t; g.clearRect(0, 0, W, H);
        for (const q of p) {
          const s = q.z; if (k === 'rain') { q.y += dt * 2.1 * s; q.x -= dt * .16 * s; } else { q.a += dt * 1.4; q.y += dt * (k === 'snow' ? .09 : .12) * s; q.x += dt * (Math.sin(q.a) * .05 - (k === 'petals' ? .06 : 0)); }
          if (q.y > 1.05) { q.y = -.05; q.x = Math.random() * 1.2; } if (q.x < -.05) q.x = 1.05;
          const x = q.x * W, y = q.y * H, u = Math.max(H, 500) / 720;
          if (k === 'rain') { g.strokeStyle = `rgba(205,222,255,${.16 + .3 * s})`; g.lineWidth = 1.5 * s * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3.4 * s * u, y + 38 * s * u); g.stroke(); }
          else if (k === 'snow') { g.fillStyle = `rgba(255,255,255,${.4 + .5 * s})`; g.beginPath(); g.arc(x, y, 3.4 * s * u, 0, 7); g.fill(); }
          else { g.save(); g.translate(x, y); g.rotate(q.a); g.scale(1, .45 + .5 * Math.abs(Math.sin(q.a * 1.3))); g.fillStyle = `rgba(255,${178 + 40 * s | 0},205,.9)`; g.beginPath(); g.moveTo(0, -8 * s * u); g.bezierCurveTo(9 * u, -6 * u, 7 * u, 7 * u, 0, 8 * s * u); g.bezierCurveTo(-7 * u, 7 * u, -9 * u, -6 * u, 0, -8 * s * u); g.fill(); g.restore(); }
        }
        this.raf = requestAnimationFrame(step);
      }; this.raf = requestAnimationFrame(step);
    }
    restoreStage(st) {
      this.stage = st; this.$chs.replaceChildren(); this.$bg.replaceChildren(); this.drawBg(st.bg, 'cut', 0); this.dim(st.dim, 0); this.syncChars('cut'); this.setWeather(st.weather); this.snd.bgm(st.bgm); this.snd.amb(st.amb);
    }

    /* ---------- 台本を進める / run the story ---------- */
    begin() { this.vars = P.initVars(this.S); this.log = []; this.last = null; this.resume(this.S.labels.start, P.newStage()); }
    resume(ip, stage) { this.setMode('play'); this.cur = null; this.$box.hidden = true; this.$ch.replaceChildren(); this.$chap.className = 'vn-chapter'; this.root.classList.remove('vn-hide', 'vn-asking'); this.restoreStage(stage); this.ip = ip; this.focusPlay(); this.run(++this.epoch); }
    setMode(m) { this.mode = m; this.root.dataset.mode = m; this.$play.hidden = m !== 'play'; this.$title.hidden = m !== 'title'; this.$end.hidden = m !== 'end'; if (m !== 'play') this.epoch++; }
    async run(ep) {
      const S = this.S; let guard = 0;
      while (ep === this.epoch) {
        const op = S.ops[this.ip]; if (!op) { this.showTitle(); return; }
        if (++guard > 5000) { console.error('台本が台詞なしで回り続けている / story loops without any text near line ' + op.line); this.showTitle(); return; }
        let to = this.ip + 1; this.stage = P.applyStage(this.stage, op);
        switch (op.t) {
          case 'say': guard = 0; await this.say(op, ep); break;
          case 'choice': { guard = 0; const i = await this.choose(op, ep); if (ep !== this.epoch) return; if (i < 0) break; const it = op.items[i]; this.vars = P.assign(this.vars, it.sets); this.log.push({ ip: this.ip, c: i }); if (it.to !== 'next') to = S.labels[it.to]; break; }
          case 'bg': this.hideBox(); await this.drawBg(op.id, op.fx, op.sec); this.alt(); break;
          case 'show': case 'hide': this.syncChars(op.fx); await this.pause(op.fx === 'cut' ? 0 : .3); break;
          case 'fade': this.hideBox(); this.dim(op.out ? op.color : '', .8); await this.pause(.8); break;
          case 'wait': await this.pause(op.sec); break;
          case 'shake': if (!calm() && !this.skip) { const k = op.power * 1.1; this.$view.animate([0, 1, -1, .7, -.6, .3, 0].map((x, i) => ({ transform: `translate(${x * k}%,${(i % 2 ? -1 : 1) * x * k * .5}%)` })), { duration: 420 }); } break;
          case 'flash': if (!calm() && !this.skip) this.$flash.animate([{ opacity: .85 }, { opacity: 0 }], { duration: 500 }); break;
          case 'weather': this.setWeather(op.id); break;
          case 'bgm': this.snd.bgm(op.id); break;
          case 'amb': this.snd.amb(op.id); break;
          case 'se': if (!this.skip) this.snd.se(op.id); break;
          case 'chapter': this.hideBox(); this.$chap.textContent = P.plain(this.tx(op.text), this.vars); this.$live.textContent = this.$chap.textContent; this.$chap.className = 'vn-chapter on'; await this.pause(2.4); this.$chap.className = 'vn-chapter'; await this.pause(.5); break;
          case 'set': this.vars = P.assign(this.vars, op.sets); break;
          case 'jump': to = S.labels[op.to]; if (to == null) { console.error('場面がない / missing scene: ' + op.to); this.showTitle(); return; } break;
          case 'br': if (!op.cond.fn(this.vars)) to = op.no; break;
          case 'goto': to = op.ip; break;
          case 'ending': this.ends.add(op.id); this.saveSys(); this.showEnd(op.id); return;
        }
        if (ep !== this.epoch) return; this.ip = to;
      }
    }
    hideBox() { this.$box.hidden = true; this.cur = null; }
    pause(sec) { if (this.skip || !sec) return Promise.resolve(); return Promise.race([sleep(sec * 1000), new Promise(r => { this.cut = r; })]); }

    parts(op) { return P.inline(this.tx(op.text), this.vars); }
    drawText(op, full) {
      const c = this.S.chars[op.who], nm = op.who ? this.tx(op.as || c.name) : '';
      this.$box.hidden = false; this.$name.hidden = !nm; this.$name.textContent = nm; if (c) this.$box.style.setProperty('--vn-who', c.color); this.$box.classList.toggle('vn-narr', !nm);
      this.$text.replaceChildren(); this.units = [];
      for (const p of this.parts(op)) {
        if (p.t === 'wait') { this.units.push({ w: p.s }); continue; }
        if (p.t === 'ruby') { const r = el('ruby', 'c', p.s), t = el('rt', '', p.r); r.append(t); this.$text.append(r); this.units.push({ e: r, k: p.s.length }); continue; }
        for (const ch of p.s) { const s = el('span', p.t === 'dot' ? 'c dot' : 'c', ch); this.$text.append(s); this.units.push({ e: s, k: 1, ch }); }
      }
      this.at = 0; this.$next.classList.remove('on'); if (full) this.finish();
    }
    finish() { this.units.forEach(u => u.e && u.e.classList.add('on')); this.at = this.units.length; this.typing = false; this.$next.classList.add('on'); }
    async say(op, ep) {
      this.cur = op; this.syncChars('fade'); this.focusSpeaker(op.who);
      const id = P.hash(op.scene + op.text[0]), read = this.seen.has(id);
      if (this.skip && !read && !this.cfg.unread) { this.skip = false; this.marks(); this.toast(this.u('noread')); }
      this.last = this.ip; this.log.push({ ip: this.ip, vars: this.vars, stage: this.stage }); if (this.log.length > 300) this.log.shift();
      this.drawText(op); const nm = this.$name.textContent; if (!this.skip) this.$live.textContent = (nm ? nm + ': ' : '') + P.plain(this.tx(op.text), this.vars);
      if (this.skip) { this.finish(); await sleep(40); }
      else {
        this.typing = true; let t = performance.now(), owe = 0;
        while (this.typing && ep === this.epoch) {
          await new Promise(r => setTimeout(r, 16)); const n = performance.now(); if (this.$dlg.open) { t = n; continue; } owe += (n - t) / 1000 * (this.cfg.cps >= 100 ? 1e4 : this.cfg.cps) * (this.cfg.lang === 'ja' ? 1 : 1.9); t = n;
          while (this.at < this.units.length && this.typing) {
            const u = this.units[this.at], prev = this.units[this.at - 1], slow = this.cfg.cps >= 100 ? 0 : this.cfg.cps;
            const cost = u.w ? u.w * slow : u.k + (prev && /[、,—…]/.test(prev.ch) ? slow * .12 : prev && /[。.!?!?]/.test(prev.ch) ? slow * .22 : 0);
            this.hush = !!u.w || cost > 3; if (owe < cost) break; owe -= cost; if (u.e) u.e.classList.add('on'); this.at++;
          }
          if (this.at >= this.units.length) this.finish();
        }
      }
      if (ep !== this.epoch) return;
      if (!this.skip) await this.wait(ep, () => this.auto ? 700 + this.cfg.wait * 14 + this.units.length * (this.cfg.lang === 'ja' ? 55 : 28) : 0);
      if (ep === this.epoch) this.seen.add(id);
    }
    /* 次へ進む合図を待つ(クリック・オート・早送り)/ wait for tap, auto-play or skip */
    wait(ep, autoMs) {
      return new Promise(done => {
        let timer; const end = () => { clearTimeout(timer); this.go = null; this.rearm = null; done(); };
        this.go = end; this.rearm = () => { clearTimeout(timer); if (ep !== this.epoch || this.skip) return end(); const ms = autoMs(); if (ms && !this.$dlg.open) timer = setTimeout(end, ms); }; this.rearm();
      });
    }
    wake() { if (this.rearm) this.rearm(); }
    tap() {
      if (this.mode !== 'play' || this.$dlg.open || this.$ask.open) return; if (this.root.classList.contains('vn-hide')) { this.root.classList.remove('vn-hide'); return; }
      if (this.skip || this.auto) { const was = this.auto; this.stopModes(); if (was && this.go) this.go(); return; }
      if (this.typing) { this.finish(); return; } if (this.go) { this.snd.se('click'); this.go(); return; } if (this.cut) this.cut();
    }
    stopModes() { this.skip = this.auto = false; this.marks(); this.wake(); }
    marks() { this.hud.auto.setAttribute('aria-pressed', !!this.auto); this.hud.skip.setAttribute('aria-pressed', !!this.skip); this.root.classList.toggle('vn-skipping', !!this.skip); }

    drawChoices(op) {
      const ep = this.epoch; this.$ch.replaceChildren(); let n = 0; this.root.classList.add('vn-asking');
      op.items.forEach((it, i) => {
        if (it.cond && !it.cond.fn(this.vars)) return; n++; const b = el('button', 'vn-c'); b.type = 'button'; const k = el('span', 'vn-cn', n); k.setAttribute('aria-hidden', 'true'); b.append(k, el('span', 'vn-ct', P.plain(this.tx(it.text), this.vars)));
        if (this.picks.has(P.hash(op.scene + it.text[0]))) { const m = el('span', 'vn-cm', '✓'); m.title = this.u('opened'); m.setAttribute('aria-label', this.u('opened')); b.append(m); }
        b.onclick = e => { e.stopPropagation(); if (ep !== this.epoch || !this.pick) return; this.snd.se('choice'); this.picks.add(P.hash(op.scene + it.text[0])); this.saveSys(); this.$ch.replaceChildren(); this.root.classList.remove('vn-asking'); const f = this.pick; this.pick = null; f(i); this.focusPlay(); };
        this.$ch.append(b);
      }); return n;
    }
    choose(op, ep) {
      this.stopModes(); this.cur = op; if (this.last != null && this.$box.hidden) this.drawText(this.S.ops[this.last], true); this.$next.classList.remove('on');
      this.save(0, true); return new Promise(r => { this.pick = r; if (!this.drawChoices(op)) { this.root.classList.remove('vn-asking'); this.pick = null; r(-1); return; } this.$ch.focus({ preventScroll: true, focusVisible: false }); });   // 1 番目に合わせると、Enter の連打で勝手に決まる / not the first choice: mashing Enter would pick it
    }

    /* ---------- 題の画面・結末 / title and ending ---------- */
    menu(box, items) { items.forEach(([t, f, main]) => { const b = el('button', 'vn-m' + (main ? ' main' : ''), t); b.type = 'button'; b.onclick = () => { this.snd.unlock(); this.snd.se('click'); f(); }; box.append(b); }); }
    showTitle(keep) {
      const S = this.S, s = S.screen; if (!keep) { this.setMode('title'); this.stopModes(); this.restoreStage({ bg: s.bg || Object.keys(S.bgs)[0], chars: s.char ? [{ id: s.char, face: s.face || 'smile', pos: +s.pos || 72 }] : [], bgm: s.bgm || '', amb: s.amb || '', weather: s.weather || 'none', dim: '' }); }
      this.$title.replaceChildren(); const h = el('h1', 'vn-h1'); this.tx(S.title).split(/(?<=[、,])/).forEach(x => h.append(el('span', '', x.trim() + (this.cfg.lang === 'ja' ? '' : ' ')))); const box = el('div', 'vn-menu'); this.$title.append(h, box);
      const last = this.latest(), it = []; if (last) it.push([this.u('cont'), () => this.load(last.i), 1]); it.push([this.u('start'), () => this.begin(), !last]); if (last) it.push([this.u('load'), () => this.dialog('load')]); it.push([`${this.u('ends')} ${this.ends.size}/${Object.keys(S.endings).length}`, () => this.dialog('ends')], [this.u('set'), () => this.dialog('set')]);
      if (S.langs.length > 1) it.push([this.u('lang'), () => { this.setLang(this.nextLang()); this.$title.querySelector('.vn-m:last-child').focus(); }]); this.menu(box, it); if (!keep) box.firstChild.focus({ preventScroll: true, focusVisible: false });
    }
    nextLang() { const L = this.S.langs; return L[(L.indexOf(this.cfg.lang) + 1) % L.length]; }
    showEnd(id, keep) {
      const E = this.S.endings, k = Object.keys(E); this.endId = id; if (!keep) { this.setMode('end'); this.stopModes(); this.cur = null; }
      this.$end.replaceChildren(el('p', 'vn-e1', `${this.u('end')} ${k.indexOf(id) + 1} / ${k.length}`), el('h2', 'vn-e2', E[id] ? this.tx(E[id].name) : id), el('p', 'vn-e3', `${this.u('found')} ${this.ends.size} / ${k.length}`)); const box = el('div', 'vn-menu row'); this.$end.append(box);
      this.menu(box, [[this.u('title'), () => this.showTitle(), 1], [this.u('ends'), () => this.dialog('ends')]]); this.$live.textContent = this.$end.querySelector('.vn-e2').textContent; if (!keep) box.firstChild.focus({ preventScroll: true });
    }

    /* ---------- 操作 / commands ---------- */
    act(k) {
      if (this.mode !== 'play') return;
      if (k === 'auto') { const v = !this.auto; this.stopModes(); this.auto = v; this.marks(); this.wake(); this.focusPlay(); }
      else if (k === 'skip') { const v = !this.skip; this.stopModes(); if (this.cur && this.cur.t === 'choice') return; if (v && this.typing) this.finish(); this.skip = v; this.marks(); this.wake(); if (this.cut) this.cut(); this.focusPlay(); }
      else this.dialog(k);
    }
    focusPlay() { if (this.$ch.firstChild) this.$ch.focus({ preventScroll: true, focusVisible: false }); else if (!this.$dlg.open) this.$next.focus({ preventScroll: true, focusVisible: false }); }
    keydown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || this.$ask.open || this.$dlg.open) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, b = e.target.closest && e.target.closest('button');
      if (k === 'g' && this.S.langs.length > 1) return this.setLang(this.nextLang()); if (k === 'v') { this.cfg.vert = !this.cfg.vert; this.saveSys(); return this.applyCfg(); }
      const list = this.mode === 'play' ? this.$ch : this.mode === 'title' ? this.$title.querySelector('.vn-menu') : this.$end.querySelector('.vn-menu');
      if (list && list.children.length && /^Arrow/.test(k)) { e.preventDefault(); const a = [...list.querySelectorAll('button')], i = a.indexOf(document.activeElement), up = /Up|Left/.test(k); a[i < 0 ? (up ? a.length - 1 : 0) : (i + (up ? -1 : 1) + a.length) % a.length].focus(); return; }
      if (this.mode !== 'play') return;
      if (/^[1-9]$/.test(k) && this.$ch.children[k - 1]) return this.$ch.children[k - 1].click();
      if (k === 'Enter' || k === ' ' || k === 'ArrowRight' || k === 'ArrowDown') { if (b && b !== this.$next && k !== 'ArrowRight' && k !== 'ArrowDown') return; e.preventDefault(); if (!e.repeat) this.tap(); return; }
      const M = { a: 'auto', f: 'skip', l: 'log', s: 'save', o: 'load', ArrowUp: 'log' }; if (M[k]) { e.preventDefault(); return this.act(M[k]); } if (k === 'h') this.root.classList.toggle('vn-hide');
      if (k === 'Escape') { e.preventDefault(); this.dialog('set'); }
    }
    ask(q) { return new Promise(r => { const d = this.$ask; d.replaceChildren(el('p', '', q)); const b = el('div', 'vn-menu row'); d.append(b); let v = false; this.menu(b, [[this.u('yes'), () => { v = true; d.close(); }, 1], [this.u('no'), () => d.close()]]); d.onclose = () => r(v); d.showModal(); }); }
    toast(t) { const e = this.$toast; e.textContent = t; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), 1700); }

    /* ---------- 窓 / dialogs ---------- */
    dialog(kind) {
      const d = this.$dlg, S = this.S; d.replaceChildren(); d.dataset.kind = kind; const head = el('header'), h = el('h2', '', this.u(kind)); h.id = 'vn-dh'; d.setAttribute('aria-labelledby', 'vn-dh'); const x = el('button', 'vn-x', this.u('close')); x.type = 'button'; x.onclick = () => d.close(); head.append(h, x); const body = el('div', 'vn-db'); d.append(head, body);
      if (kind === 'save' || kind === 'load') {
        for (let i = kind === 'save' ? 1 : 0; i <= 8; i++) {
          const s = this.read('slot' + i), b = el('button', 'vn-slot'); b.type = 'button'; const th = el('span', 'vn-th'); if (s) th.style.backgroundImage = this.bgImage(s.stage.bg); const inf = el('span', 'vn-si'); inf.append(el('b', '', i ? `${this.u('slot')} ${i}` : this.u('autos')));
          if (s) { const op = S.ops[s.h === S.hash ? s.last : -1]; inf.append(el('small', '', new Date(s.t).toLocaleString(this.cfg.lang, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })), el('span', 'vn-st', op ? P.plain(this.tx(op.text), s.vars) : '')); } else { inf.append(el('span', 'vn-st', this.u('empty'))); if (kind === 'load') b.disabled = true; }
          b.append(th, inf); b.onclick = async () => { if (kind === 'load') { d.close(); this.load(i); } else { if (s && !await this.ask(this.u('over'))) return; this.save(i); d.close(); } }; body.append(b);
        }
      } else if (kind === 'log') {
        const ol = el('ol', 'vn-log'); if (!this.log.length) body.append(el('p', '', this.u('logEmpty')));
        this.log.forEach((g, i) => {
          const op = S.ops[g.ip], li = el('li'); if (g.c != null) { li.className = 'pick'; li.textContent = `${this.u('picked')}: ` + P.plain(this.tx(op.items[g.c].text), this.vars); ol.append(li); return; }
          const c = S.chars[op.who]; if (c) { const n = el('b', '', this.tx(op.as || c.name)); n.style.setProperty('--vn-who', c.color); li.append(n); } const t = el('p'); for (const p of P.inline(this.tx(op.text), g.vars)) { if (p.t === 'ruby') { const r = el('ruby', '', p.s); r.append(el('rt', '', p.r)); t.append(r); } else if (p.s && p.t !== 'wait') t.append(el('span', p.t === 'dot' ? 'dot' : '', p.s)); } li.append(t);
          const b = el('button', 'vn-back2', '↩'); b.type = 'button'; b.title = this.u('back'); b.setAttribute('aria-label', this.u('back')); b.onclick = () => { this.log = this.log.slice(0, i); this.vars = g.vars; d.close(); this.stopModes(); this.resume(g.ip, g.stage); }; li.append(b); ol.append(li);
        }); body.append(ol); requestAnimationFrame(() => { body.scrollTop = 1e6; });
      } else if (kind === 'ends') {
        const ol = el('ol', 'vn-ends'); Object.keys(S.endings).forEach(k => { const E = S.endings[k], got = this.ends.has(k), li = el('li', got ? 'got' : ''); li.append(el('b', '', got ? this.tx(E.name) : this.u('unknown'))); if (!got && this.tx(E.hint)) li.append(el('span', '', `${this.u('hint')}: ${this.tx(E.hint)}`)); ol.append(li); }); body.append(ol);
      } else if (kind === 'set') {
        const c = this.cfg, set = (k, v) => { c[k] = v; this.saveSys(); this.applyCfg(); };
        const range = (k, min, max, step) => { const l = el('label', 'vn-r'), i = el('input'), o = el('output', '', c[k]); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = c[k]; i.oninput = () => { o.textContent = i.value; set(k, +i.value); }; if (k === 'se') i.onchange = () => this.snd.se('bell'); l.append(el('span', '', this.u({ cps: 'speed', wait: 'wait', size: 'size', bgm: 'bgm', se: 'se' }[k])), i, o); body.append(l); };
        range('cps', 10, 100, 2); range('wait', 0, 100, 5); range('size', 80, 140, 5); range('bgm', 0, 100, 5); range('se', 0, 100, 5);
        const tog = (k, label) => { const l = el('label', 'vn-r tog'), i = el('input'); i.type = 'checkbox'; i.checked = c[k]; i.onchange = () => set(k, i.checked); l.append(el('span', '', this.u(label)), i); body.append(l); }; if (['ja', 'zh'].includes(c.lang)) tog('vert', 'vert'); tog('unread', 'unread');
        const m = el('div', 'vn-menu row'); body.append(m); const it = []; if (S.langs.length > 1) it.push([this.u('lang'), () => { this.setLang(this.nextLang()); this.dialog('set'); }]); if (this.mode === 'play') it.push([this.u('title'), async () => { if (await this.ask(this.u('toTitle'))) { this.save(0, true); d.close(); this.saveSys(); this.showTitle(); } }]); this.menu(m, it); body.append(el('p', 'vn-keys', this.u('keys')));
      }
      if (!d.open) d.showModal();
    }
  }
  window.VN = { start: o => (window.VN.game = new Game(o)) };
})();
