// pixel-dig.js — 絵 1 枚をピクセルの壁にして、跳ねる玉で掘り崩す放置ゲームの部品
// 使い方:const game = new PixelDig({ image, size: 1000, seed: 7 }); 毎フレーム game.update(); game.draw(ctx, x, y, w);
// 外から読み込むものはない。ブラウザのフロントだけで動く。
// English: new PixelDig({ image, size: 1000, seed: 7, lang: 'en' }); call game.update() and game.draw(ctx, x, y, w) every frame. No dependencies.
(function (root) {
  'use strict';
  // 決まった乱数(同じ seed なら同じ崩れ方。録画や試しで同じ結果を出すため)
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6D2B79F5 | 0, ((s ^ (s >>> 7)) >>> 0) / 4294967296)); }

  const KINDS = {
    ball:  { name: '玉を増やす', nameEn: 'More balls', base: 200,   grow: 1.36, max: 40 },
    power: { name: '掘る力',     nameEn: 'Dig power',  base: 1500,  grow: 2.0,  max: 6 },
    speed: { name: '速さ',       nameEn: 'Speed',      base: 900,   grow: 1.8,  max: 6 },
    big:   { name: '大玉',       nameEn: 'Big ball',   base: 60000, grow: 3,    max: 3 },
  };
  // 画面に出る文字。new PixelDig({ lang: 'en' }) で英語、labels: { gold: '…' } で差し替え(既定は日本語)。強化の名前は PixelDig.kindName(k, lang)
  // English: new PixelDig({ lang: 'en' }) for English text; override with labels: { gold: '…' }. Upgrade names: PixelDig.kindName(kind, 'en').
  const LABELS = { ja: { gold: '★ 星のかけら +' }, en: { gold: '★ Star shard +' } };

  function PixelDig(opt) {
    const W = opt.width || opt.size || 1000, H = opt.height || opt.size || 1000;
    this.W = W; this.H = H; this.rand = rng(opt.seed || 7);
    this.lang = opt.lang || 'ja'; this.labels = Object.assign({}, LABELS[this.lang] || LABELS.ja, opt.labels || {});
    // 壁(1 ピクセル = 1 マス)。絵を縦横に合わせて描き、色を取り出す
    this.wall = document.createElement('canvas'); this.wall.width = W; this.wall.height = H;
    this.wg = this.wall.getContext('2d', { willReadFrequently: true });
    if (opt.image) this.wg.drawImage(opt.image, 0, 0, W, H); else PixelDig.pattern(this.wg, W, H, this.rand);
    this.img = this.wg.getImageData(0, 0, W, H);
    this.alive = new Uint8Array(W * H).fill(1);
    this.total = W * H; this.left = W * H; this.coins = 0; this.earned = 0;
    // 壁の奥(掘った穴から見える層):opt.backImage の絵。なければ夜空(星と星雲)
    this.back = document.createElement('canvas'); this.back.width = W; this.back.height = H;
    const bg = this.back.getContext('2d');
    if (opt.backImage) { bg.drawImage(opt.backImage, 0, 0, W, H); this._backDone = true; }
    if (!this._backDone) {
    const sky = bg.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#141a44'); sky.addColorStop(0.55, '#2c2060'); sky.addColorStop(1, '#5a2c54');
    bg.fillStyle = sky; bg.fillRect(0, 0, W, H);
    for (let k = 0; k < 14; k++) {   // ぼんやりした星雲
      const x = this.rand() * W, y = this.rand() * H, r = W * (0.08 + this.rand() * 0.18);
      const ng = bg.createRadialGradient(x, y, 0, x, y, r); ng.addColorStop(0, `hsla(${200 + this.rand() * 120},70%,60%,.16)`); ng.addColorStop(1, 'hsla(260,70%,50%,0)');
      bg.fillStyle = ng; bg.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let k = 0; k < W * H / 1400; k++) {   // 星
      const x = this.rand() * W, y = this.rand() * H, r = this.rand() < 0.92 ? 0.6 + this.rand() * 0.9 : 1.6 + this.rand() * 1.6;
      bg.fillStyle = `rgba(255,${235 + this.rand() * 20 | 0},${210 + this.rand() * 45 | 0},${0.35 + this.rand() * 0.6})`;
      bg.beginPath(); bg.arc(x, y, r, 0, 7); bg.fill();
      if (r > 2) { bg.fillStyle = 'rgba(255,240,220,.18)'; bg.fillRect(x - r * 4, y - 0.4, r * 8, 0.8); bg.fillRect(x - 0.4, y - r * 4, 0.8, r * 8); }
    }
    }
    this.dirty = null;                    // 書き換えた範囲だけ putImageData する
    this.balls = []; this.parts = []; this.texts = []; this.rings = [];
    this.lv = { ball: 0, power: 0, speed: 0, big: 0 };
    this.digR = opt.digR || 1.5; this.speed = opt.speed || 3.6;
    this.mult = opt.mult || 1;            // 1 ピクセルあたりの通貨
    // 当たり(星のかけら):どこか 1 ピクセル。opt.gold = {x, y} で決められる
    const gx = opt.gold ? opt.gold.x : Math.floor(this.rand() * W), gy = opt.gold ? opt.gold.y : Math.floor(this.rand() * H);
    this.gold = { x: gx, y: gy, found: false, seen: false };
    this.events = []; this.shake = 0; this.flash = 0; this.t = 0;
    this.onEvent = opt.onEvent || null;
    this.ballHue = opt.ballHue;           // 玉の色(色相 0〜360。0 で赤、200 で水色)。関数 (big) => 色相 でもよい
    this.addBall(false);
  }
  PixelDig.KINDS = KINDS; PixelDig.LABELS = LABELS;
  PixelDig.kindName = function (k, lang) { return lang === 'en' ? KINDS[k].nameEn : KINDS[k].name; };

  // 絵がないときの代わり:色の帯と丸の模様
  PixelDig.pattern = function (g, W, H, rand) {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#ffb86b'); gr.addColorStop(0.5, '#e8607a'); gr.addColorStop(1, '#3b4b8f');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) { g.fillStyle = `hsla(${(rand() * 360) | 0},70%,${55 + rand() * 25}%,.85)`; g.beginPath(); g.arc(rand() * W, rand() * H, 10 + rand() * W * 0.08, 0, 7); g.fill(); }
  };

  PixelDig.prototype.emit = function (e) { this.events.push(e); if (this.onEvent) this.onEvent(e); };
  PixelDig.prototype.price = function (k) { const d = KINDS[k]; return this.lv[k] >= d.max ? Infinity : Math.ceil(d.base * Math.pow(d.grow, this.lv[k])); };
  PixelDig.prototype.buy = function (k) {
    const p = this.price(k); if (this.coins < p) return false;
    this.coins -= p; this.lv[k]++;
    if (k === 'ball') this.addBall(false);
    if (k === 'power') this.digR += 1.2;
    if (k === 'speed') { this.speed *= 1.15; for (const b of this.balls) { const s = Math.hypot(b.vx, b.vy) || 1; b.vx *= 1.15; b.vy *= 1.15; } }
    if (k === 'big') this.addBall(true);
    this.emit({ type: 'buy', kind: k, level: this.lv[k] });
    return true;
  };
  PixelDig.prototype.addBall = function (big) {
    const a = -Math.PI / 2 + (this.rand() - 0.5) * 1.6, sp = this.speed * (big ? 0.8 : 1);
    const hue = typeof this.ballHue === 'function' ? this.ballHue(big) : (this.ballHue != null && !big ? this.ballHue + (this.rand() - 0.5) * 30 : (big ? 45 : 190 + this.rand() * 40));
    this.balls.push({ x: this.W * (0.3 + this.rand() * 0.4), y: this.H - 12, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: big ? 16 : 6, big, trail: [], hue });
  };

  // (cx, cy) を中心に半径 r の円を掘る。掘った数を返す
  PixelDig.prototype.dig = function (cx, cy, r, b) {
    const W = this.W, H = this.H, d = this.img.data, A = this.alive, rr = r * r;
    const x0 = Math.max(0, Math.floor(cx - r - 2)), x1 = Math.min(W - 1, Math.ceil(cx + r + 2));
    const y0 = Math.max(0, Math.floor(cy - r - 2)), y1 = Math.min(H - 1, Math.ceil(cy + r + 2));
    let n = 0, sr = 0, sg = 0, sb = 0;
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx, h = ((x * 73856093) ^ (y * 19349663)) >>> 0, jr = r + ((h % 1000) / 1000 - 0.5) * 3.2;   // 縁を 1 ピクセル単位でぎざぎざに
        if (dx * dx + dy * dy > jr * jr) continue;
        const i = y * W + x; if (!A[i]) continue;
        A[i] = 0; const j = i * 4; sr += d[j]; sg += d[j + 1]; sb += d[j + 2]; d[j + 3] = 0; n++;
        if (x === this.gold.x && y === this.gold.y) this.findGold();
        if (this.parts.length < 2500 && this.rand() < 0.06) {
          const a = Math.atan2(dy, dx) + (this.rand() - 0.5), s = 1 + this.rand() * 3;
          this.parts.push({ x, y, vx: Math.cos(a) * s + (b ? b.vx * 0.3 : 0), vy: Math.sin(a) * s - 1.5, c: `rgb(${d[j]},${d[j + 1]},${d[j + 2]})`, z: 2 + this.rand() * 3, t: 50 + this.rand() * 40, rot: this.rand() * 6 });
        }
      }
    }
    if (n) {
      const D = this.dirty; if (!D) this.dirty = [x0, y0, x1, y1]; else { D[0] = Math.min(D[0], x0); D[1] = Math.min(D[1], y0); D[2] = Math.max(D[2], x1); D[3] = Math.max(D[3], y1); }
      this.left -= n; const got = n * this.mult; this.coins += got; this.earned += got;
      if (b && this.parts.length < 2600) for (let k = 0; k < 3; k++) {   // 火花
        const a = this.rand() * 6.283, sp = 2 + this.rand() * 4;
        this.parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: `hsl(${35 + this.rand() * 20},100%,${70 + this.rand() * 20}%)`, z: 1.5 + this.rand() * 1.5, t: 14 + this.rand() * 10, rot: 0, glow: 1 });
      }
      if (n > 60) {
        const near = this.texts.find(t => !t.big && t.t > 12 && Math.abs(t.x - cx) < 170 && Math.abs(t.y - cy) < 150);
        if (near) { near.v += got; near.t = Math.max(near.t, 26); near.pop = 8; }
        else if (this.texts.length < 4) this.texts.push({ x: Math.min(W - 130, Math.max(130, cx)), y: Math.min(H - 40, Math.max(60, cy)), v: got, t: 30, pop: 8 });
      }
    }
    return n;
  };

  PixelDig.prototype.findGold = function () {
    if (this.gold.found) return;
    this.gold.found = true; const bonus = Math.max(1000, Math.floor(this.earned * 0.5));
    this.coins += bonus; this.earned += bonus; this.flash = 1; this.shake = 14;
    for (let k = 0; k < 2; k++) this.rings.push({ x: this.gold.x, y: this.gold.y, r: 0, t: 34, t0: 34, d: k * 7 });
    for (let k = 0; k < 160; k++) { const a = this.rand() * 6.283, s = 2 + this.rand() * 9; const kind = this.rand(); this.parts.push({ x: this.gold.x, y: this.gold.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, c: `hsl(${38 + this.rand() * 24},100%,${62 + this.rand() * 30}%)`, z: kind < 0.3 ? 5 + this.rand() * 6 : 1.5 + this.rand() * 3, t: 60 + this.rand() * 70, rot: this.rand() * 6, glow: 1, star: kind < 0.3, round: kind > 0.7 }); }
    this.texts.push({ x: Math.min(this.W - 260, Math.max(260, this.gold.x)), y: Math.max(90, this.gold.y + 70), s: this.labels.gold + bonus.toLocaleString('en-US'), t: 150, big: 1 });
    this.emit({ type: 'gold', x: this.gold.x, y: this.gold.y, bonus });
  };

  // 玉の周り 16 か所を見て、壁に触れたら掘って、触れた向きで跳ね返る
  const RING = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)]);
  PixelDig.prototype.update = function (steps) {
    steps = steps || 1;
    const W = this.W, H = this.H, A = this.alive;
    for (let s = 0; s < steps; s++) {
      this.t++;
      for (const b of this.balls) {
        const sp = Math.hypot(b.vx, b.vy), sub = Math.max(1, Math.ceil(sp / 1.5));
        for (let k = 0; k < sub; k++) {
          b.x += b.vx / sub; b.y += b.vy / sub;
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); } else if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
          if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); } else if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy); }
          let nx = 0, ny = 0, hit = 0;
          for (const [cx, cy] of RING) {
            const px = (b.x + cx * (b.r + 1)) | 0, py = (b.y + cy * (b.r + 1)) | 0;
            if (px >= 0 && py >= 0 && px < W && py < H && A[py * W + px]) { nx -= cx; ny -= cy; hit++; }
          }
          if (!hit) continue;
          // 掘る円は、当たりを見る輪(半径 r+1)より必ず大きくする(小さいと玉が壁の前で震えて止まる。v3 で起きた)
          const n = this.dig(b.x, b.y, b.r + 1.6 + (b.big ? 4 : this.digR), b);
          if (b.big) { if (n > 0) b.pierce = (b.pierce || 0) + 1; if (b.pierce < 90) continue; b.pierce = 0; }
          const l = Math.hypot(nx, ny);
          if (l > 0) {
            nx /= l; ny /= l; const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
          }
          // 同じ所を往復し続けないよう、向きを少しだけ散らす
          const a = Math.atan2(b.vy, b.vx) + (this.rand() - 0.5) * 0.25, v = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v;
          if (n > 0) b.flash = Math.min(1, (b.flash || 0) + 0.6);
          if (n > 60) { this.shake = Math.max(this.shake, b.big ? 5 : 2); if (this.t % 6 === 0) this.emit({ type: 'hit', n }); }
          break;
        }
        b.trail.push(b.x, b.y); if (b.trail.length > 24) b.trail.splice(0, 2);
      }
      // 当たりの近く(80 ピクセル先)まで掘れたら、ちらっと光りはじめる(見つかる少し前に予感を出す)
      if (!this.gold.seen && !this.gold.found) {
        const g = this.gold; let open = 0;
        for (let k = 0; k < 16; k++) { const px = g.x + RING[k][0] * 80 | 0, py = g.y + RING[k][1] * 80 | 0; if (px >= 0 && py >= 0 && px < W && py < H && !A[py * W + px]) open++; }
        if (open >= 1) { g.seen = true; this.emit({ type: 'glimpse', x: g.x, y: g.y }); }
      }
      for (const p of this.parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.18; p.vx *= 0.99; p.t--; p.rot += 0.1; }
      if (this.parts.length) this.parts = this.parts.filter(p => p.t > 0 && p.y < H + 200);
      for (const t of this.texts) { t.t--; t.y -= 0.6; } this.texts = this.texts.filter(t => t.t > 0);
      for (const r of this.rings) { if (r.d > 0) r.d--; else { r.r += 9; r.t--; } } this.rings = this.rings.filter(r => r.t > 0);
      this.shake *= 0.86; this.flash *= 0.94;
    }
  };

  // 画面に描く。(x, y) が左上、w が壁の幅(高さは縦横比で決まる)
  PixelDig.prototype.draw = function (g, x, y, w) {
    const s = w / this.W, h = this.H * s, W = this.W;
    if (this.dirty) { const [a, b, c, d] = this.dirty; this.wg.putImageData(this.img, 0, 0, a, b, c - a + 1, d - b + 1); this.dirty = null; }
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;   // 描く側では this.rand を使わない(描く回数で崩れ方が変わってしまうため)
    g.save(); g.translate(sx, sy);
    g.drawImage(this.back, x, y, w, h);
    g.save(); g.shadowColor = 'rgba(6,6,24,0.35)'; g.shadowBlur = 6 * s * 2; g.shadowOffsetY = 4 * s * 2;   // 縁の厚み(薄い影。濃いと黒い染みに見えた)
    g.drawImage(this.wall, x, y, w, h); g.restore();
    g.save(); g.shadowColor = 'rgba(255,196,120,1)'; g.shadowBlur = 4 * s * 2;              // 縁の細い光
    g.drawImage(this.wall, x, y, w, h); g.restore();
    // 当たりのかけら(見つかる前、近くが掘れたら瞬く)
    const gd = this.gold;
    if (gd.seen && !gd.found) {
      const tw = 0.5 + 0.5 * Math.sin(this.t * 0.25), px = x + gd.x * s, py = y + gd.y * s;
      g.save(); g.globalCompositeOperation = 'lighter'; const rg = g.createRadialGradient(px, py, 0, px, py, 26 * tw + 8);
      rg.addColorStop(0, 'rgba(255,240,170,.95)'); rg.addColorStop(1, 'rgba(255,200,60,0)'); g.fillStyle = rg; g.fillRect(px - 40, py - 40, 80, 80); g.restore();
    }
    // 玉の軌跡(先細りの光の尾)と玉(芯・色・光の輪・当たった瞬間の閃光)
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const b of this.balls) {
      const tr = b.trail, n = tr.length / 2, R = b.r * s * 1.35;
      if (n >= 3) {
        const L = [], Rt = [];
        for (let i = 0; i < n; i++) {
          const i0 = Math.max(0, i - 1) * 2, i1 = Math.min(n - 1, i + 1) * 2;
          let dx = tr[i1] - tr[i0], dy = tr[i1 + 1] - tr[i0 + 1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
          const wdt = R * 0.95 * (i / (n - 1));              // 尾の先は細く、玉の近くは太く
          const px = x + tr[i * 2] * s, py = y + tr[i * 2 + 1] * s;
          L.push(px - dy * wdt, py + dx * wdt); Rt.push(px + dy * wdt, py - dx * wdt);
        }
        const lg = g.createLinearGradient(x + tr[0] * s, y + tr[1] * s, x + b.x * s, y + b.y * s);
        lg.addColorStop(0, `hsla(${b.hue},95%,65%,0)`); lg.addColorStop(1, `hsla(${b.hue},95%,75%,${b.big ? 0.55 : 0.7})`);
        g.fillStyle = lg; g.beginPath(); g.moveTo(L[0], L[1]);
        for (let i = 2; i < L.length; i += 2) g.lineTo(L[i], L[i + 1]);
        for (let i = Rt.length - 2; i >= 0; i -= 2) g.lineTo(Rt[i], Rt[i + 1]);
        g.closePath(); g.fill();
      }
      const bx = x + b.x * s, by = y + b.y * s;
      const gl = g.createRadialGradient(bx, by, 0, bx, by, R * 3.2); gl.addColorStop(0, `hsla(${b.hue},100%,78%,.6)`); gl.addColorStop(0.4, `hsla(${b.hue},100%,65%,.18)`); gl.addColorStop(1, `hsla(${b.hue},100%,60%,0)`);
      g.fillStyle = gl; g.fillRect(bx - R * 3.2, by - R * 3.2, R * 6.4, R * 6.4);
      if (b.flash > 0.05) {   // 当たった瞬間の閃光
        const fr = R * (2 + (1 - b.flash) * 2.5), fg = g.createRadialGradient(bx, by, 0, bx, by, fr);
        fg.addColorStop(0, `rgba(255,250,235,${b.flash})`); fg.addColorStop(1, 'rgba(255,220,160,0)');
        g.fillStyle = fg; g.fillRect(bx - fr, by - fr, fr * 2, fr * 2);
      }
    }
    g.restore();
    for (const b of this.balls) {
      const bx = x + b.x * s, by = y + b.y * s, R = b.r * s * 1.35;
      const bg = g.createRadialGradient(bx - R * 0.3, by - R * 0.35, R * 0.05, bx, by, R);
      bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.3, `hsl(${b.hue},100%,88%)`); bg.addColorStop(0.75, `hsl(${b.hue},85%,62%)`); bg.addColorStop(1, `hsl(${b.hue},75%,40%)`);
      g.fillStyle = bg; g.beginPath(); g.arc(bx, by, R, 0, 7); g.fill();
      g.strokeStyle = `hsla(${b.hue},100%,92%,.8)`; g.lineWidth = Math.max(0.8, R * 0.12); g.beginPath(); g.arc(bx, by, R * 0.98, 0, 7); g.stroke();
      if (b.flash) b.flash *= 0.8;
    }
    // かけら
    for (const p of this.parts) {
      const a = Math.min(1, p.t / 30); g.globalAlpha = a; g.fillStyle = p.c; g.globalCompositeOperation = p.glow ? 'lighter' : 'source-over';
      const z = p.z * s * 1.6; g.save(); g.translate(x + p.x * s, y + p.y * s); g.rotate(p.rot);
      if (p.star) { g.beginPath(); for (let k = 0; k < 8; k++) { const rr = k % 2 ? z * 0.28 : z * 1.2, a = k * Math.PI / 4; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); }
      else if (p.round) { g.beginPath(); g.arc(0, 0, z * 0.6, 0, 7); g.fill(); }
      else g.fillRect(-z / 2, -z / 2, z, z);
      g.restore();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // 当たりの輪
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const r of this.rings) { if (r.d > 0) continue; const k = r.t / r.t0; g.strokeStyle = `rgba(255,226,140,${k * 0.9})`; g.lineWidth = Math.max(0.5, 14 * s * 2 * k); g.beginPath(); g.arc(x + this.gold.x * s, y + this.gold.y * s, r.r * s, 0, 7); g.stroke(); }
    g.restore();
    // 数字(金色の縁取りで跳ねて消える)
    g.textAlign = 'center';
    for (const t of this.texts) {
      if (t.pop > 0) t.pop--;
      const sc = 1 + (t.pop || 0) * 0.04, str = t.big ? t.s : '+' + Math.floor(t.v).toLocaleString('en-US');
      g.font = `900 ${t.big ? 34 : Math.round(14 + Math.min(14, Math.log10(Math.max(10, t.v)) * 3))}px "Hiragino Sans", sans-serif`; g.lineJoin = 'round';
      const half = g.measureText(str).width / 2 * sc + 8, tx = Math.min(x + w - half, Math.max(x + half, x + t.x * s));   // 壁の枠からはみ出さない
      g.save(); g.translate(tx, Math.max(y + 30, y + t.y * s)); g.scale(sc, sc); g.globalAlpha = Math.min(1, t.t / 8);
      g.lineWidth = t.big ? 9 : 6; g.strokeStyle = 'rgba(60,24,8,.85)'; g.strokeText(str, 0, 0);
      const tg = g.createLinearGradient(0, -18, 0, 6); tg.addColorStop(0, '#fff7d6'); tg.addColorStop(1, t.big ? '#ffc23a' : '#ffd36b');
      g.fillStyle = tg; g.fillText(str, 0, 0); g.restore();
    }
    g.globalAlpha = 1;
    if (this.flash > 0.02) { g.fillStyle = `rgba(255,246,210,${this.flash * 0.7})`; g.fillRect(x, y, w, h); }
    g.restore();
  };

  PixelDig.prototype.progress = function () { return 1 - this.left / this.total; };
  root.PixelDig = PixelDig;
})(typeof window !== 'undefined' ? window : globalThis);
