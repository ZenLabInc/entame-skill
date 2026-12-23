// gacha-reveal.js — ガチャ演出の一式(three.js)。結果の配列を渡すと、
//   引く → 召喚の光(色でレア度を予感)→ 昇格(青 → 金 → 虹)→ 割れる → キャラ登場 → レア度の枠と名前 → 10 連のまとめ
// を演出する。抽選はしない(結果は外から渡す。抽選は gacha-rates.js など好きなもので)。
// 使い方:
//   const rv = GachaReveal.create({ THREE, canvas: <WebGL の canvas>, width: 1280, height: 720, dpr, onEvent: (type, data) => {} });
//   rv.setArt('miori', 'data:image/webp;base64,...');       // 絵は URL か dataURL。なければ紋章を描いて代わりにする
//   rv.play([{ id:'miori', name:'ミオリ', title:'暁星の巫女', rarity:'rainbow', path:['gold','rainbow'] }, ...]);
//   毎フレーム rv.update(); rv.render(); rv.drawOverlay(ctx2d);   // ctx2d は上に重ねた 2D の canvas(論理 1280x720)
//   rv.pointer(x, y) でタップ(スキップ・次へ・まとめを閉じる)、rv.skip()、rv.next()
// 画面の文字:create({ lang: 'en' }) で英語、labels: { skip, next, summary, newBadge, ok } で 1 つずつ差し替え(既定は日本語)。rv.labels はあとからも書き換えられる
// English: GachaReveal.create({ THREE, canvas, lang: 'en' }) switches all on-screen text to English; override any of it with labels: { ... }.
(function (root) {
  'use strict';
  const RAR = ['blue', 'gold', 'rainbow'];
  // 画面に出る文字 / On-screen text. create({ lang: 'ja' | 'en', labels: { skip: '...', ... } }) で差し替える(既定は 'ja')
  const LABELS = {
    ja: { skip: 'スキップ  ▶▶', next: 'タップで次へ  ▶', summary: '召喚結果', newBadge: 'NEW', ok: 'OK' },
    en: { skip: 'SKIP  ▶▶', next: 'Tap to continue  ▶', summary: 'Summon Results', newBadge: 'NEW', ok: 'OK' },
  };
  const DEFAULTS = {
    speed: 1,                                                   // 全体の速さ(大きいほど短い)
    colors: { blue: '#3b8fff', gold: '#ffa51f', rainbow: '#ffffff' },
    stars: { blue: 3, gold: 4, rainbow: 5 },
    charge: { blue: 64, gold: 92, rainbow: 112 },               // 溜めの長さ(フレーム。60fps)
    crack: { blue: 12, gold: 24, rainbow: 40 },                 // ひびが走る長さ
    hitstop: { blue: 0, gold: 6, rainbow: 16 },                 // 割れた瞬間の止め
    burst: { blue: 20, gold: 30, rainbow: 52 },                 // 飛び散ってからキャラが出るまで
    wait: { blue: 70, gold: 100, rainbow: 170 },                // 自動で次へ進むまで(auto のとき)
    multiSpeed: 2.4,                                            // 10 連の途中(最後と虹以外)を何倍速にするか
    bloom: 1, shake: 1, flash: 1, rays: 1,
    auto: false,                                                // true:タップを待たずに進む
    charHeight: 5.5,                                            // キャラの絵の高さ(場面の単位。結晶は約 3.4)
    footFade: 0.05,                                             // 絵の下の端を光に溶かす幅(0〜1。腰から上の絵なら 0.2 くらい)
    cardCrop: 0.34,                                             // まとめのカードに切り出す縦の範囲(全身の絵 0.34、腰から上の絵 0.6)
    font: '"Hiragino Sans","Noto Sans JP","Yu Gothic","Meiryo",sans-serif',
  };
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  function rng32(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  // ================= 効果音(合成。同じ式を make_sfx.mjs が wav に書き出す) =================
  const SFX_SR = 44100;
  const sfx = (function () {
    const cache = {}; let ac = null;
    function mk(d, fn) { const n = Math.floor(d * SFX_SR), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(i / SFX_SR, i); let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(a[i])); if (pk > 0) for (let i = 0; i < n; i++) a[i] *= 0.8 / pk; const k = Math.min(n, 400); for (let i = 0; i < k; i++) a[n - 1 - i] *= i / k; return a; }
    const TAU = Math.PI * 2, LV = { blue: 0, gold: 1, rainbow: 2 };
    function render(name) {
      if (cache[name]) return cache[name];
      const [kind, arg] = name.split(':'), r = rng32(hashStr(name)), lv = LV[arg] || 0; let out;
      if (kind === 'charge') {            // 溜め:上がっていく和音のうなり
        const f0 = [294, 392, 523][lv], d = [1.1, 1.5, 1.9][lv];
        out = mk(d, t => { const u = t / d, f = f0 * (1 + u * u * 0.5); return (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.5 * t) + 0.3 * Math.sin(TAU * f * 2.01 * t)) * (0.15 + u * u) * (0.75 + 0.25 * Math.sin(TAU * (6 + u * 14) * t)); });
      } else if (kind === 'crack') {      // ひび:ガラスのきしみ
        const n = 8 + lv * 7, d = 0.35 + lv * 0.18, ts = [], fs = []; for (let i = 0; i < n; i++) { ts.push(r() * d * 0.9); fs.push(1800 + r() * 4200); }
        out = mk(d + 0.15, t => { let s = 0; for (let i = 0; i < n; i++) { const dt = t - ts[i]; if (dt > 0 && dt < 0.12) s += Math.sin(TAU * fs[i] * dt) * Math.exp(-dt * 70) + (r() * 2 - 1) * Math.exp(-dt * 400) * 0.8; } return s; });
      } else if (kind === 'hitstop') {    // 止め:吸い込まれる高い音
        out = mk(0.3, t => Math.sin(TAU * (1500 + 9000 * t * t) * t) * Math.pow(t / 0.3, 2) * 0.7 + Math.sin(TAU * 60 * t) * 0.5);
      } else if (kind === 'burst') {      // 割れる:低い衝撃+ガラスの粒+(虹は)駆け上がる音階
        const d = [0.9, 1.6, 2.8][lv], n = [22, 46, 90][lv], ts = [], fs = [], ks = []; for (let i = 0; i < n; i++) { ts.push(r() * r() * (0.25 + lv * 0.2)); fs.push(1400 + r() * 6000); ks.push(7 + r() * 16); }
        const scale = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093];
        out = mk(d, t => { let s = Math.sin(TAU * (45 + 110 * Math.exp(-t * 7)) * t) * Math.exp(-t * (5 - lv)) * (0.8 + lv * 0.3) + (r() * 2 - 1) * Math.exp(-t * 13) * 0.7;
          for (let i = 0; i < n; i++) { const dt = t - ts[i]; if (dt > 0) s += Math.sin(TAU * fs[i] * dt) * Math.exp(-dt * ks[i]) * 0.13; }
          if (lv === 2) for (let i = 0; i < scale.length; i++) { const dt = t - 0.12 - i * 0.065; if (dt > 0) s += (Math.sin(TAU * scale[i] * dt) + 0.4 * Math.sin(TAU * scale[i] * 2 * dt)) * Math.exp(-dt * 3.2) * 0.2; }
          return s; });
      } else if (kind === 'appear') {     // 登場:レア度で和音の厚みを変える
        const ch = [[523, 784], [392, 494, 587, 784, 988], [262, 392, 523, 659, 784, 1047, 1319]][lv], d = [0.9, 1.7, 2.8][lv];
        out = mk(d, t => { let s = 0; for (let i = 0; i < ch.length; i++) { const dt = t - i * 0.018 * lv; if (dt > 0) s += (Math.sin(TAU * ch[i] * dt) + 0.35 * Math.sin(TAU * ch[i] * 2 * dt) + 0.15 * Math.sin(TAU * ch[i] * 3.01 * dt)) * Math.exp(-dt * (3.6 - lv)) * Math.min(1, dt * 60); } return s * (1 + 0.15 * lv * Math.sin(TAU * 5 * t)); });
      } else if (kind === 'card') {       // まとめのカードがめくれる
        out = mk(lv ? 0.35 : 0.09, t => (r() * 2 - 1) * Math.exp(-t * 90) + (lv ? Math.sin(TAU * (lv === 2 ? 1568 : 1175) * t) * Math.exp(-t * 9) * 0.6 : 0));
      } else out = mk(0.05, () => 0);
      return (cache[name] = out);
    }
    // 出来事 → 鳴らす音の名前と大きさ(画面でも wav の書き出しでも、この 1 つの表を使う)
    function forEvent(type, d) {
      d = d || {};
      if (type === 'gacha_charge') return ['charge:' + d.color, 0.5];
      if (type === 'gacha_crack') return ['crack:' + d.to, 0.6];
      if (type === 'gacha_hitstop') return ['hitstop', 0.7];
      if (type === 'gacha_shed') return ['burst:blue', 0.7];
      if (type === 'gacha_burst') return ['burst:' + d.rarity, d.fast ? 0.55 : 1];
      if (type === 'gacha_appear') return ['appear:' + d.rarity, d.fast ? 0.45 : 0.9];
      if (type === 'gacha_card') return ['card:' + d.rarity, 0.5];
      return null;
    }
    function play(type, d) {
      const m = forEvent(type, d); if (!m || typeof window === 'undefined') return;
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
        const a = render(m[0]), buf = ac.createBuffer(1, a.length, SFX_SR); buf.getChannelData(0).set(a);
        const src = ac.createBufferSource(), g = ac.createGain(); g.gain.value = m[1] * 0.6; src.buffer = buf; src.connect(g); g.connect(ac.destination); src.start();
      } catch (e) { /* 音が出せない環境では黙る */ }
    }
    return { render, forEvent, play, SR: SFX_SR };
  })();

  // ================= シェーダーの共通部分 =================
  const GLSL = `
  float hash1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
  float fbm2(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise2(p); p=p*2.03+7.1; a*=.5; } return s; }
  vec3 hsv(float h){ return clamp(abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.); }
  `;
  const FS_VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

  function create(opt) {
    const THREE = opt.THREE || root.THREE;
    if (!THREE) throw new Error('GachaReveal: three.js is not loaded — pass { THREE } or set window.THREE first (three.js が読み込まれていない)');
    const LB = Object.assign({}, LABELS[opt.lang] || LABELS.ja, opt.labels || {});
    const W = opt.width || 1280, H = opt.height || 720, dpr = opt.dpr || 1;
    const T = Object.assign({}, DEFAULTS, opt.tuning || {});
    for (const k of ['colors', 'stars', 'charge', 'crack', 'hitstop', 'burst', 'wait']) T[k] = Object.assign({}, DEFAULTS[k], (opt.tuning || {})[k] || {});
    const onEvent = opt.onEvent || (() => {});
    const emit = (type, d) => { if (!opt.mute) sfx.play(type, d); onEvent(type, d || {}); };

    const renderer = opt.renderer || new THREE.WebGLRenderer({ canvas: opt.canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); renderer.autoClear = false;
    renderer.toneMapping = THREE.NoToneMapping;
    const PW = Math.round(W * dpr), PH = Math.round(H * dpr);
    const rtOpt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const rtScene = new THREE.WebGLRenderTarget(PW, PH, Object.assign({}, rtOpt, { depthBuffer: true }));
    const rtRefl = new THREE.WebGLRenderTarget(PW >> 1, PH >> 1, Object.assign({}, rtOpt, { depthBuffer: true }));
    const rtB = []; for (let i = 0; i < 5; i++) { const w = Math.max(2, PW >> (i + 1)), h = Math.max(2, PH >> (i + 1)); rtB.push([new THREE.WebGLRenderTarget(w, h, rtOpt), new THREE.WebGLRenderTarget(w, h, rtOpt)]); }

    const scene = new THREE.Scene(), charScene = new THREE.Scene();
    const FOGC = new THREE.Color().setRGB(0.016, 0.025, 0.078);
    scene.fog = new THREE.FogExp2(FOGC, 0.030);
    const camera = new THREE.PerspectiveCamera(44, W / H, 0.1, 400), mirror = new THREE.PerspectiveCamera(44, W / H, 0.1, 400);
    const CY = 2.45;                                           // 結晶の中心の高さ
    const MOON = new THREE.Vector3(-0.115, 0.215, -1).normalize();
    const U = { time: { value: 0 } };                          // 全シェーダー共通の時間(秒)。止めの間は進めない

    // ---------- 空(月・星・うす雲) ----------
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: U.time, uMoon: { value: MOON }, uTint: { value: new THREE.Color(0, 0, 0) }, uMoonK: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: GLSL + `varying vec3 vD; uniform float uTime,uMoonK; uniform vec3 uMoon,uTint;
      void main(){ vec3 d=normalize(vD); float y=d.y;
        vec3 col=mix(vec3(.018,.028,.082),vec3(.003,.005,.022),pow(clamp(y,0.,1.),.5));
        col+=vec3(.010,.015,.036)*exp(-abs(y)*9.);                                  // 地平のかすみ
        float md=dot(d,uMoon); float disc=smoothstep(.99845,.99875,md);
        vec2 mp=(d.xy-uMoon.xy)*30.; float crater=fbm2(mp*1.6+3.);
        col+=vec3(.95,.97,1.1)*disc*(.55+crater*.95)*(1.-.35*smoothstep(.2,.9,fbm2(mp*.7+11.)))*uMoonK;
        col+=vec3(.20,.27,.50)*pow(max(md,0.),900.)*1.1+vec3(.10,.14,.30)*pow(max(md,0.),40.)*.55;
        vec2 sp=d.xz/(abs(d.y)+.35)*42.; vec2 si=floor(sp); float sh=hash2(si);
        float star=step(.965,sh)*smoothstep(.34,.0,length(fract(sp)-.5-(vec2(hash2(si+3.),hash2(si+7.))-.5)*.5));
        col+=vec3(.8,.9,1.2)*star*(.5+.5*sin(uTime*2.+sh*90.))*smoothstep(.02,.25,y)*1.4*(1.-disc);
        float cl=fbm2(vec2(d.x*3.2+uTime*.006,y*11.)+fbm2(d.xz*2.5)*1.2); cl=smoothstep(.48,.85,cl)*smoothstep(.0,.12,y)*smoothstep(.62,.18,y);
        col=mix(col,vec3(.05,.07,.17)+vec3(.30,.36,.62)*pow(max(md,0.),12.),cl*.6);
        col+=uTint*exp(-abs(y)*4.)*.5;                                           // 召喚の光が地平を染める
        gl_FragColor=vec4(col,1.); }` }));
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

    // ---------- 石(柱・輪の門・台座) ----------
    function stoneTex(flutes) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng32(77);
      g.fillStyle = '#8a8fa6'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { const v = 100 + r() * 90 | 0; g.fillStyle = `rgba(${v},${v + 4},${v + 18},${0.05 + r() * 0.1})`; const s = 1 + r() * 9; g.fillRect(r() * 256, r() * 256, s, s * (0.4 + r() * 2)); }
      for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(30,32,52,${0.18 + r() * 0.3})`; g.lineWidth = 0.6 + r(); g.beginPath(); let x = r() * 256, y = r() * 256; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 46; y += r() * 30; g.lineTo(x, y); } g.stroke(); }
      for (let y = 0; y < 256; y += 64) { g.fillStyle = 'rgba(20,22,40,.45)'; g.fillRect(0, y, 256, 2); }
      if (flutes) { for (let i = 0; i < 6; i++) { const x = i * 51.2, gr = g.createLinearGradient(x - 14, 0, x + 14, 0); gr.addColorStop(0, 'rgba(10,12,30,0)'); gr.addColorStop(0.5, 'rgba(10,12,30,.62)'); gr.addColorStop(1, 'rgba(10,12,30,0)'); g.fillStyle = gr; g.fillRect(x - 14, 0, 28, 256); g.fillStyle = 'rgba(210,220,255,.16)'; g.fillRect(x + 22, 0, 6, 256); }
        for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${40 + r() * 30 | 0},${70 + r() * 50 | 0},${60 + r() * 30 | 0},${0.05 + r() * 0.12})`; const s2 = 2 + r() * 12; g.fillRect(r() * 256, 256 - r() * r() * 150, s2, s2); } }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const sTex = stoneTex(); sTex.repeat.set(2, 3);
    const cTex = stoneTex(true); cTex.repeat.set(2, 1);
    const colStone = new THREE.MeshStandardMaterial({ color: 0xa4aac6, map: cTex, bumpMap: cTex, bumpScale: 3.0, roughness: 0.84, metalness: 0.0 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x9aa0bd, map: sTex, bumpMap: sTex, bumpScale: 3.2, roughness: 0.86, metalness: 0.0 });
    function column(h, broken, seed) {
      const r = rng32(seed), pts = [], R = 0.56;
      const prof = [[R * 1.5, 0], [R * 1.5, 0.22], [R * 1.28, 0.26], [R * 1.28, 0.42], [R * 1.08, 0.5]];
      for (let i = 0; i <= 14; i++) { const u = i / 14; prof.push([R * (1.0 - 0.14 * u * u), 0.5 + u * (h - 1.15)]); }
      if (!broken) prof.push([R * 0.96, h - 0.6], [R * 1.22, h - 0.46], [R * 1.42, h - 0.3], [R * 1.5, h - 0.24], [R * 1.5, h], [0, h]);
      else prof.push([R * 0.5, h - 0.5 + r() * 0.3], [0, h - 0.62]);
      for (const p of prof) pts.push(new THREE.Vector2(p[0], p[1]));
      const geo = new THREE.LatheGeometry(pts, 40), pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {       // 縦の溝(フルーティング)と欠け
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x), rad = Math.hypot(x, z);
        if (y > 0.5 && y < h - 0.62 && rad > 0.01) { let k = 1 - 0.15 * Math.pow(Math.abs(Math.cos(a * 10)), 0.8); if (broken && y > h - 2.2) k *= 1 - 0.35 * Math.max(0, Math.sin(a * 2 + seed) * (y - (h - 2.2)) / 2.2); pos.setX(i, x * k); pos.setZ(i, z * k); }
        if (broken && y > h - 1.0) pos.setY(i, y + Math.sin(a * 3 + seed) * 0.35);
      }
      geo.computeVertexNormals(); const m = new THREE.Mesh(geo, colStone); return m;
    }
    const env = new THREE.Group(); scene.add(env);
    const colDefs = [];
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) colDefs.push({ x: sx * (5.4 + i * 0.5), z: 0.5 - i * 5.6, h: 9.4 + ((i * 7 + (sx > 0 ? 3 : 0)) % 5) * 0.35, broken: (i === 2 && sx < 0) || (i === 4 && sx > 0) || (i === 5 && sx < 0), seed: i * 2 + (sx > 0 ? 1 : 0) + 3 });
    function runeTex() {      // 柱に巻く紋の帯(文字ではなく、線と点の模様)
      const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d'), r = rng32(3); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
      g.fillRect(0, 4, 512, 3); g.fillRect(0, 57, 512, 3);
      for (let i = 0; i < 16; i++) { const x = i * 32 + 16; g.beginPath(); const k = i % 4;
        if (k === 0) { g.moveTo(x, 18); g.lineTo(x + 9, 32); g.lineTo(x, 46); g.lineTo(x - 9, 32); g.closePath(); g.stroke(); }
        else if (k === 2) { g.arc(x, 32, 5, 0, 6.2832); g.fill(); }
        else { g.moveTo(x - 7, 22); g.lineTo(x + 5, 32); g.lineTo(x - 7, 42); g.stroke(); } }
      const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t;
    }
    const runeMat = new THREE.MeshBasicMaterial({ map: runeTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
    const runes = [];
    for (const d of colDefs) { const c = column(d.broken ? d.h * 0.55 : d.h, d.broken, d.seed); c.position.set(d.x, -0.05, d.z); c.rotation.y = d.seed; env.add(c);
      for (const hy of d.broken ? [1.9] : [1.9, d.h * 0.62]) { const m = runeMat.clone(), band = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.60, 0.42, 32, 1, true), m); band.position.set(d.x, hy, d.z); band.rotation.y = d.seed; env.add(band); runes.push({ m, z: d.z, band }); } }
    for (const sx of [-1, 1]) for (const i of [0, 1, 3]) {     // 柱の上の梁(ところどころ残っている)
      const a = colDefs[i * 2 + (sx > 0 ? 1 : 0)], b = colDefs[(i + 1) * 2 + (sx > 0 ? 1 : 0)]; if (a.broken || b.broken) continue;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 6.6), stone); beam.position.set((a.x + b.x) / 2, Math.min(a.h, b.h) + 0.32, (a.z + b.z) / 2); beam.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); env.add(beam);
    }
    // 奥の輪の門(月がこの中に入る)。割れ目を入れて、ただの輪に見えないようにする
    const gate = new THREE.Group(); gate.position.set(0, 0, -24); env.add(gate);
    for (const [a0, a1, th] of [[-0.16, 0.40, 0.66], [0.47, 0.85, 0.6], [0.91, 1.16, 0.66]]) { const seg = new THREE.Mesh(new THREE.TorusGeometry(8.4, th, 10, 40, Math.PI * (a1 - a0)), stone); seg.rotation.z = Math.PI * a0; seg.position.y = 6.4; seg.scale.z = 1.6; gate.add(seg); }
    for (const sx of [-1, 1]) { const ft = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.6), stone); ft.position.set(sx * 7.6, 0.9, 0); gate.add(ft); }
    // 台座:水面すれすれの円い石段と、沈んだ破片の石
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.95, 0.16, 48), stone); dais.position.y = 0.0; env.add(dais);
    const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.14, 48), stone); dais2.position.y = 0.12; env.add(dais2);
    { const r = rng32(5); for (let i = 0; i < 16; i++) { const s = 0.25 + r() * 0.7, rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), stone); const a = r() * 6.283, d = 4.2 + r() * 9; rock.position.set(Math.cos(a) * d, -s * 0.45, Math.sin(a) * d * 0.8 - 2); rock.rotation.set(r() * 3, r() * 3, r() * 3); rock.scale.y = 0.6; env.add(rock); } }
    // 魔法陣(台座の上で回る。線だけ)
    function circleTex() {
      const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.translate(256, 256); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
      const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.stroke(); };
      ring(246, 5); ring(232, 1.5); ring(176, 2.5); ring(120, 1.5); ring(60, 2);
      for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832, l = i % 6 === 0 ? 20 : 9; g.lineWidth = i % 6 === 0 ? 3 : 1.5; g.beginPath(); g.moveTo(Math.cos(a) * 200, Math.sin(a) * 200); g.lineTo(Math.cos(a) * (200 + l), Math.sin(a) * (200 + l)); g.stroke(); }
      for (let k = 0; k < 2; k++) { g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i <= 3; i++) { const a = i / 3 * 6.2832 + k * Math.PI / 3 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 176, Math.sin(a) * 176); } g.stroke(); }
      g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i * 3 / 8 * 6.2832; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 120, Math.sin(a) * 120); } g.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; g.beginPath(); g.arc(Math.cos(a) * 148, Math.sin(a) * 148, i % 3 === 0 ? 7 : 3.5, 0, 6.2832); i % 3 === 0 ? g.stroke() : g.fill(); }
      return new THREE.CanvasTexture(c);
    }
    const circleMat = new THREE.MeshBasicMaterial({ map: circleTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const circle = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.3), circleMat); circle.rotation.x = -Math.PI / 2; circle.position.y = 0.21; scene.add(circle);
    const circle2 = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), circleMat.clone()); circle2.rotation.x = -Math.PI / 2; circle2.position.y = 0.03; scene.add(circle2);

    // ---------- 光 ----------
    scene.add(new THREE.HemisphereLight(0x2a3566, 0x05071a, 0.42));
    const moonL = new THREE.DirectionalLight(0x9db4ff, 1.15); moonL.position.copy(MOON).multiplyScalar(50); scene.add(moonL);
    const fillL = new THREE.DirectionalLight(0x4a5ea8, 0.42); fillL.position.set(14, 5, 6); scene.add(fillL);
    const coreL = new THREE.PointLight(0xffffff, 0, 60, 1.6); coreL.position.set(0, CY, 0); scene.add(coreL);

    // ---------- 水鏡 ----------
    const waterU = { uTime: U.time, uRefl: { value: rtRefl.texture }, uRes: { value: new THREE.Vector2(PW, PH) }, uFog: { value: FOGC }, uRing: { value: -1 }, uRingCol: { value: new THREE.Color(1, 1, 1) }, uRingAmp: { value: 0 }, uGlowCol: { value: new THREE.Color(0, 0, 0) } };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShaderMaterial({ uniforms: waterU,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: GLSL + `varying vec3 vW; uniform float uTime,uRing,uRingAmp; uniform sampler2D uRefl; uniform vec2 uRes; uniform vec3 uFog,uRingCol,uGlowCol;
      void main(){ vec2 p=vW.xz; vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
        vec2 n=vec2(fbm2(p*.9+vec2(uTime*.13,uTime*.05))-.5, fbm2(p*.9+vec2(4.7-uTime*.08,uTime*.11))-.5);
        n+=.5*vec2(noise2(p*3.1+uTime*.4)-.5,noise2(p*3.1+9.-uTime*.35)-.5);
        float r=length(p); float rr=r-uRing; float ring=uRing>0.?sin(rr*7.)*exp(-rr*rr*.9)*uRingAmp:0.; n+=normalize(p+.0001)*ring*1.6;
        float calm=1./(1.+dist*.035);
        vec2 suv=gl_FragCoord.xy/uRes; vec2 uv=vec2(suv.x,1.-suv.y)+n*vec2(.016,.042)*calm;
        vec3 refl=vec3(0.); float wsum=0.;
        for(int i=0;i<7;i++){ float k=float(i)-3.; float w=exp(-k*k*.22); refl+=texture2D(uRefl,uv+vec2(n.x*.002*k, k*.008*calm+n.y*.005*k)).rgb*w; wsum+=w; }   // 縦に長くにじませる
        refl=min(refl/wsum,vec3(1.15));
        vec3 N=normalize(vec3(n.x*.35,1.,n.y*.35)); float fres=.06+.94*pow(1.-max(dot(N,V),0.),4.);
        vec3 deep=vec3(.004,.008,.028);
        vec3 col=mix(deep,refl,clamp(fres*1.25+.30,0.,1.));
        col+=uRingCol*smoothstep(.5,.0,abs(rr))*uRingAmp*.9*step(0.,uRing);
        col+=uGlowCol*exp(-r*.32)*.10;                                           // 結晶の真下の照り返し
        float fog=1.-exp(-dist*dist*.030*.030*1.1); col=mix(col,vec3(.028,.043,.118),fog*.9);
        gl_FragColor=vec4(col,1.); }` }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0; scene.add(water);

    // ---------- 結晶(1 枚 1 枚が破片になる殻) ----------
    function crystalGeo() {
      const src = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), sp = src.attributes.position, r = rng32(9), jit = {};
      const P = [], C = [], R = [], BA = [];
      const fix = (x, y, z) => { const key = Math.round(x * 50) + ',' + Math.round(y * 50) + ',' + Math.round(z * 50); if (!jit[key]) jit[key] = [1 + (r() - 0.5) * 0.24, (r() - 0.5) * 0.08]; const j = jit[key];
        const ty = y * 1.85 + j[1], taper = (1 - 0.42 * Math.pow(Math.abs(y), 1.6)) * j[0] * 1.02; return [x * taper, ty, z * taper]; };
      const shard = v => {     // 三角 1 枚を、厚みのある破片(三角柱)にする
        const c = [0, 1, 2].map(k => (v[0][k] + v[1][k] + v[2][k]) / 3), inn = v.map(p => p.map((x, k) => c[k] * 0.80 + (x - c[k]) * 0.88));
        const rr = [r(), r(), r(), r()];
        const tri = (a, b, d, face) => { [a, b, d].forEach((p, k) => { P.push(p[0], p[1], p[2]); C.push(c[0], c[1], c[2]); R.push(rr[0], rr[1], rr[2], rr[3]); if (face) BA.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0); else BA.push(1, 1, 1); }); };
        tri(v[0], v[1], v[2], true); tri(inn[2], inn[1], inn[0], true);
        for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], ai = inn[k], bi = inn[(k + 1) % 3]; tri(a, ai, b); tri(b, ai, bi); }
      };
      for (let i = 0; i < sp.count; i += 3) {
        const v = [0, 1, 2].map(k => fix(sp.getX(i + k), sp.getY(i + k), sp.getZ(i + k)));
        if (r() < 0.42) {      // 割って小さい破片に(割る点は面の中でずらす)
          const w = [0.2 + r() * 0.6, 0.2 + r() * 0.6]; const w2 = Math.max(0.12, 1 - w[0] * 0.6 - w[1] * 0.6), ws = w[0] * 0.6 + w[1] * 0.6 + w2;
          const m = [0, 1, 2].map(k => (v[0][k] * w[0] * 0.6 + v[1][k] * w[1] * 0.6 + v[2][k] * w2) / ws * 1.03);
          shard([v[0], v[1], m]); shard([v[1], v[2], m]); shard([v[2], v[0], m]);
        } else shard(v);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCenter', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aRand', new THREE.Float32BufferAttribute(R, 4)); g.setAttribute('aBary', new THREE.Float32BufferAttribute(BA, 3));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60); return g;
    }
    const cGeo = crystalGeo();
    const CR_VERT = `attribute vec3 aCenter,aBary; attribute vec4 aRand; uniform float uBurst,uPow,uScale; varying vec3 vW,vObj,vB; varying vec4 vRand;
      vec3 rot(vec3 p,vec3 ax,float a){ return mix(dot(ax,p)*ax,p,cos(a))+cross(ax,p)*sin(a); }
      void main(){ vec3 p=position; vObj=position; vRand=aRand; vB=aBary;
        if(uBurst>0.){ float t=uBurst; vec3 dir=normalize(aCenter*vec3(1.,.55,1.)+(aRand.xyz-.5)*.7); float sp=mix(2.6,9.,aRand.w*aRand.w)*uPow; float d=sp*(1.-exp(-t*1.5))/1.5;
          vec3 ax=normalize(aRand.yzx-.5+.001); p=rot(p-aCenter,ax,t*(1.5+aRand.x*7.))*(1.-smoothstep(.8,2.6,t)*.5)+aCenter+dir*d+vec3(0.,-1.1*t*t,0.); }
        vec4 w=modelMatrix*vec4(p*uScale,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
    const CR_FRAG = GLSL + `varying vec3 vW,vObj,vB; varying vec4 vRand; uniform float uTime,uGlow,uCrack,uMixB,uRainA,uRainB,uFade,uAlpha,uBurst,uBack,uEnvK; uniform vec3 uColA,uColB,uCrackO,uMoon; uniform sampler2D uEnv; uniform vec2 uRes;
      float crackD(vec3 p){ vec3 i=floor(p),f=fract(p); float f1=9.,f2=9.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(float(x),float(y),float(z)); vec3 o=vec3(hash1(i+g),hash1(i+g+17.3),hash1(i+g+41.7)); float d=length(g+o-f); if(d<f1){f2=f1;f1=d;}else if(d<f2){f2=d;} } return f2-f1; }
      void main(){ if(vW.y<0.02) discard;
        vec3 V=normalize(cameraPosition-vW); vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(N,V)<0.) N=-N;
        float ndv=max(dot(N,V),0.); float fres=pow(1.-ndv,2.6);
        float hue=vRand.x*1.7+ndv*.22+dot(N,vec3(.31,.52,.23))*.18+uTime*.12;
        vec3 rain=mix(vec3(1.),hsv(hue),.97);
        vec3 colA=mix(uColA,rain,uRainA), colB=mix(uColB,rain,uRainB);
        float sep=smoothstep(.0,.05,uBurst);
        float mb=smoothstep(vRand.w*.62,vRand.w*.62+.38,uMixB);      // 破片ごとに時間差で色が替わる(金 → 虹)
        vec3 body=mix(colA,colB,mb);
        float eb=min(vB.x,min(vB.y,vB.z)); float edge=1.-smoothstep(.0,fwidth(eb)*1.5+.014,eb);
        vec3 Rf=refract(-V,N,.66); float spk=pow(noise2(Rf.xy*7.+Rf.z*4.+vRand.xy*9.),5.)*3.+pow(noise2(Rf.yz*3.-vRand.zw*5.),3.)*.8;
        float facet=.25+.75*pow(abs(dot(N,normalize(vec3(.35,.75,.5)))),1.6)+.5*(vRand.y-.5);
        vec3 R=reflect(-V,N); float glint=pow(max(dot(R,uMoon),0.),90.)*5.+pow(max(dot(R,normalize(vec3(.5,.35,.8))),0.),28.)*.9+pow(max(dot(R,normalize(vec3(-.7,.2,.6))),0.),40.)*.7;
        float sep0=smoothstep(.0,.05,uBurst);
        vec3 col=body*(.05+facet*.30+uGlow*(.20+.70*pow(ndv,2.2))*(.5+1.0*vRand.z)*(1.-sep0*.72))+mix(body,vec3(1.),.28)*fres*(.6+uGlow*1.0*(1.-sep0*.7))+vec3(.8,.9,1.)*glint+mix(body,vec3(1.),.45)*edge*(.16+uGlow*.42+sep0*.4)+mix(body,vec3(1.),.2)*spk*(.22+uGlow*.4)*(1.-sep0*.5);
        vec2 suv=gl_FragCoord.xy/uRes; vec3 envc=uEnvK>0.?min(texture2D(uEnv,vec2(suv.x,1.-suv.y)+N.xy*.16+(vRand.xy-.5)*.07).rgb,vec3(2.5)):vec3(0.);   // 景色を法線でずらして拾う(屈折のまね)
        col+=envc*mix(body,vec3(1.),.35)*1.1*uEnvK*(1.-sep0);
        float cd=crackD(vObj*1.45+3.); float reach=smoothstep(uCrack*3.9+.02,uCrack*3.9-.55,length(vObj-uCrackO)+.5*hash1(floor(vObj*1.45+3.)));
        float line=smoothstep(.05,.0,cd)*reach*step(.0001,uCrack)*(1.-sep*.6);
        col+=colB*line*(3.2+2.2*uGlow);
        float flashS=pow(max(dot(R,normalize(vec3(.1,.5,.85))),0.),14.)*2.2+pow(max(dot(R,normalize(vec3(-.5,.6,.6))),0.),9.)*1.2;   // 面がこちらを向いた破片だけ強く光る
        vec3 colS=body*(.30+.55*facet+.5*pow(ndv,6.))+mix(body,vec3(1.),.7)*(edge*1.9+fres*.9)+mix(body,vec3(1.),.5)*(glint*1.5+flashS)+body*spk*.9+colB*line*4.+envc*mix(body,vec3(1.),.45)*2.2*uEnvK;
        col=mix(col,mix(col,colS,.3+.7*mb),sep);
        if(uBack>.5) col*=.45;
        float a=mix(uAlpha,1.,clamp(max(max(fres*.9,line),edge),0.,1.));
        a=mix(a,clamp(.42+edge+fres*.6+flashS*.5+spk*.3,0.,1.),sep*.9)*uFade;
        gl_FragColor=vec4(col,a); }`;
    function crystalMat(side, back) {
      return new THREE.ShaderMaterial({ side, transparent: true, depthWrite: !back, fog: false, vertexShader: CR_VERT, fragmentShader: CR_FRAG, blending: back ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { uTime: U.time, uGlow: { value: 0 }, uCrack: { value: 0 }, uMixB: { value: 0 }, uRainA: { value: 0 }, uRainB: { value: 0 }, uFade: { value: 1 }, uAlpha: { value: 0.82 }, uBurst: { value: 0 }, uPow: { value: 1 }, uScale: { value: 1 }, uBack: { value: back ? 1 : 0 }, uEnv: { value: rtRefl.texture }, uEnvK: { value: 1 }, uRes: { value: new THREE.Vector2(PW, PH) },
          uColA: { value: new THREE.Color() }, uColB: { value: new THREE.Color() }, uCrackO: { value: new THREE.Vector3(0.5, 0.6, 0.8) }, uMoon: { value: MOON } } });
    }
    const crystal = new THREE.Group(); crystal.position.set(0, CY, 0); scene.add(crystal);
    const mBack = crystalMat(THREE.BackSide, true), mFront = crystalMat(THREE.FrontSide, false), mInner = crystalMat(THREE.FrontSide, false);
    const meshBack = new THREE.Mesh(cGeo, mBack), meshFront = new THREE.Mesh(cGeo, mFront), meshInner = new THREE.Mesh(cGeo, mInner);
    meshBack.renderOrder = 2; meshInner.renderOrder = 3; meshFront.renderOrder = 5; meshInner.visible = false;
    crystal.add(meshBack, meshInner, meshFront);
    const setU = (name, v, mats) => { for (const m of (mats || [mBack, mFront])) { const u = m.uniforms[name]; if (u.value && u.value.isColor) u.value.copy(v); else u.value = v; } };

    // ---------- 芯の光と光の筋(ビルボード) ----------
    const coreU = { uTime: U.time, uCol: { value: new THREE.Color(1, 1, 1) }, uInt: { value: 0 }, uRay: { value: 0 }, uRain: { value: 0 } };
    const core = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: coreU, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: GLSL + `varying vec2 vUv; uniform float uTime,uInt,uRay,uRain; uniform vec3 uCol;
      void main(){ float r=length(vUv); float a=atan(vUv.y,vUv.x);
        float rays=pow(.5+.5*sin(a*7.+uTime*.5),4.)*.55+pow(.5+.5*sin(a*13.-uTime*.33+1.7),6.)*.45+pow(.5+.5*sin(a*29.+uTime*.21),10.)*.3;
        float edge=smoothstep(1.,.55,r);
        vec3 c=mix(uCol,mix(vec3(1.),hsv(a/6.2832+uTime*.07+r*.3),.55),uRain);
        float len=2.0+1.8*sin(a*5.+1.3)+1.2*sin(a*11.-uTime*.2);
        vec3 col=mix(c,vec3(1.),.35)*exp(-r*r*46.)*1.3+c*exp(-r*5.5)*.5+c*rays*exp(-r*max(len,1.2))*uRay;
        gl_FragColor=vec4(col*uInt*edge,1.); }` }));
    core.position.set(0, CY, 0); core.renderOrder = 4; scene.add(core);

    // ---------- 粒(集まる光・火花・手前のぼけた破片) ----------
    function points(n, seed, frag, vert, uniforms, order) {
      const r = rng32(seed), a = new Float32Array(n * 4), p = new Float32Array(n * 3); for (let i = 0; i < n * 4; i++) a[i] = r();
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(a, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);
      const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: GLSL + frag, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m;
    }
    const PXK = PH / 720;
    const moteU = { uTime: U.time, uAmt: { value: 0 }, uCol: { value: new THREE.Color(1, 1, 1) }, uRain: { value: 0 }, uPx: { value: PXK }, uC: { value: new THREE.Vector3(0, CY, 0) } };
    points(520, 21, `varying float vA; varying float vH; uniform vec3 uCol; uniform float uRain;
      void main(){ vec2 q=gl_PointCoord-.5; float d=length(q); float s=exp(-d*d*22.)+smoothstep(.5,.0,d)*.25; vec3 c=mix(uCol,mix(vec3(1.),hsv(vH),.8),uRain); gl_FragColor=vec4(mix(c,vec3(1.),.35)*s*vA*1.8,1.); }`,
      `attribute vec4 aSeed; uniform float uTime,uAmt,uPx; uniform vec3 uC; varying float vA; varying float vH;
      void main(){ float amb=step(.72,aSeed.w); float ph=fract(aSeed.x+uTime*(.10+aSeed.y*.22)*(1.-amb*.8)); float rad=mix(8.5,.4,pow(ph,.65)); float ang=aSeed.z*6.2832+ph*(4.+aSeed.y*4.);
        vec3 p=vec3(cos(ang)*rad,mix(aSeed.w*6.5+.2,uC.y+(aSeed.y-.5)*1.4,pow(ph,.8)),sin(ang)*rad);
        if(amb>.5) p=vec3((aSeed.x-.5)*26.,.3+aSeed.y*7.+sin(uTime*.3+aSeed.z*9.)*.3,(aSeed.z-.5)*30.-4.)+vec3(sin(uTime*.2+aSeed.x*20.)*.6,0.,0.);
        vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; vH=aSeed.z+ph;
        vA=mix(uAmt*sin(ph*3.1416), .22+.2*sin(uTime*1.3+aSeed.x*40.), amb); gl_PointSize=(amb>.5?(8.+aSeed.x*14.):(10.+aSeed.z*26.))*uPx/max(-mv.z,.5)*4.; }`, moteU, 6);
    const sparkU = { uT: { value: -1 }, uPow: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) }, uRain: { value: 0 }, uPx: { value: PXK }, uC: { value: new THREE.Vector3(0, CY, 0) } };
    points(900, 31, `varying float vA; varying float vH; uniform vec3 uCol; uniform float uRain;
      void main(){ vec2 q=gl_PointCoord-.5; float d=length(q); float s=exp(-d*d*30.)+max(0.,1.-abs(q.x)*14.)*max(0.,1.-abs(q.y)*2.4)*.6+max(0.,1.-abs(q.y)*14.)*max(0.,1.-abs(q.x)*2.4)*.6;
        vec3 c=mix(uCol,mix(vec3(1.),hsv(vH),.85),uRain); gl_FragColor=vec4(c*s*vA*2.6,1.); }`,
      `attribute vec4 aSeed; uniform float uT,uPow,uPx; uniform vec3 uC; varying float vA; varying float vH;
      void main(){ float t=max(uT,0.); vec3 dir=normalize(vec3(aSeed.x*2.-1.,aSeed.y*1.7-.6,aSeed.z*2.-1.)); float sp=(1.+aSeed.w*aSeed.w*13.)*uPow; float d=sp*(1.-exp(-t*1.25))/1.25;
        vec3 p=uC+dir*d+vec3(0.,-1.5*t*t*(.3+aSeed.x),0.); p.y=abs(p.y)*(p.y<0.?.5:1.)+.03;
        float life=.9+aSeed.y*2.2; vA=uT<0.?0.:clamp(1.-t/life,0.,1.)*smoothstep(0.,.05,t); vH=aSeed.z+aSeed.w;
        vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(14.+aSeed.z*44.)*uPx/max(-mv.z,.5)*4.*(.4+.6*vA); }`, sparkU, 7);
    const bokehU = { uT: sparkU.uT, uCol: sparkU.uCol, uRain: sparkU.uRain, uPx: sparkU.uPx, uC: sparkU.uC, uCam: { value: new THREE.Vector3() }, uPow: sparkU.uPow };
    points(26, 41, `varying float vA; varying float vH; uniform vec3 uCol; uniform float uRain;
      void main(){ vec2 q=gl_PointCoord-.5; float a=atan(q.y,q.x)+vH*6.; float rad=length(q)/(cos(3.1416/3.)/cos(mod(a,2.*3.1416/3.)-3.1416/3.)); float s=smoothstep(.34,.20,rad)*(.55+.45*smoothstep(.0,.3,rad));
        vec3 c=mix(uCol,mix(vec3(1.),hsv(vH+q.x*.5),.8),uRain); gl_FragColor=vec4(c*s*vA*.42,1.); }`,
      `attribute vec4 aSeed; uniform float uT,uPx,uPow; uniform vec3 uC,uCam; varying float vA; varying float vH;
      void main(){ float t=max(uT,0.); vec3 tgt=uCam+vec3((aSeed.x-.5)*5.2,(aSeed.y-.5)*2.8-.1,-1.6-aSeed.z*1.6); float k=1.-exp(-t*(1.1+aSeed.w));
        vec3 p=mix(uC,tgt,k)+vec3(0.,-.25*t*t,0.); vA=uT<0.?0.:smoothstep(.06,.4,t)*clamp(1.-(t-.9)/(1.2+aSeed.y),0.,1.)*step(.2,uPow); vH=aSeed.w;
        vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min((60.+aSeed.z*150.)*uPx*k,400.); }`, bokehU, 8);

    // ---------- キャラの絵(後処理のあとに、色をそのまま重ねる) ----------
    const charU = { uMap: { value: null }, uWhite: { value: 1 }, uAlpha: { value: 0 }, uCol: { value: new THREE.Color(1, 1, 1) }, uTime: U.time, uRain: { value: 0 }, uLin: { value: 0 }, uFoot: { value: T.footFade } };
    const charMat = new THREE.ShaderMaterial({ uniforms: charU, transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: GLSL + `varying vec2 vUv; uniform sampler2D uMap; uniform float uWhite,uAlpha,uTime,uRain,uLin,uFoot; uniform vec3 uCol;
      void main(){ vec4 t=texture2D(uMap,vUv); float foot=smoothstep(.0,uFoot,vUv.y);
        float an=(texture2D(uMap,vUv+vec2(.007,0.)).a+texture2D(uMap,vUv-vec2(.007,0.)).a+texture2D(uMap,vUv+vec2(0.,.007)).a+texture2D(uMap,vUv-vec2(0.,.007)).a)*.25; float rim=clamp((t.a-an)*2.6,0.,1.);
        vec3 glow=mix(uCol,mix(vec3(1.),hsv(vUv.y*.6+uTime*.15),.6),uRain); vec3 c=mix(t.rgb,mix(vec3(1.),glow,.35),uWhite);
        c*=mix(vec3(1.),mix(vec3(1.),glow,.12)*1.02,smoothstep(.75,.1,vUv.y));                      // 下ほど召喚の光の色がのる
        c*=vec3(.93,.95,1.02);                                                                      // 夜の場面に色を寄せる
        c=mix(c,mix(glow,vec3(1.),.45),rim*.75);
        float pool=exp(-pow((vUv.x-.5)*3.6,2.))*smoothstep(uFoot*1.3+.02,.0,vUv.y); float ca=t.a*foot; glow=mix(uCol,vec3(1.),.55);       // 足もとは光の柱に溶かす
        c=mix(mix(glow,vec3(1.),.55),c,clamp(ca-pool*.6*(1.-foot),0.,1.)); if(uLin>.5) c=pow(c,vec3(2.2))*1.2;
        gl_FragColor=vec4(c,max(ca,pool*.85)*uAlpha); }` });
    const charMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), charMat); charMesh.visible = false; charScene.add(charMesh);
    const CHAR_H = T.charHeight;
    const poolTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
    const lightPool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); lightPool.rotation.x = -Math.PI / 2; lightPool.position.y = 0.23; lightPool.renderOrder = 3; scene.add(lightPool);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false, fog: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.2; shadow.renderOrder = 1; scene.add(shadow);

    // ---------- 後処理(ブルーム・光の筋・色ずれ・トーン・周辺減光・粒) ----------
    const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2), fsScene = new THREE.Scene(), fsMesh = new THREE.Mesh(fsGeo); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
    const pass = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: FS_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
    const mBright = pass('varying vec2 vUv; uniform sampler2D tex; uniform float thr; void main(){ vec3 c=min(texture2D(tex,vUv).rgb,vec3(10.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(thr,thr+1.2,l),1.); }', { tex: { value: null }, thr: { value: 0.85 } });
    const mBlur = pass('varying vec2 vUv; uniform sampler2D tex; uniform vec2 dir; void main(){ vec3 c=texture2D(tex,vUv).rgb*.227; c+=(texture2D(tex,vUv+dir*1.385).rgb+texture2D(tex,vUv-dir*1.385).rgb)*.316; c+=(texture2D(tex,vUv+dir*3.231).rgb+texture2D(tex,vUv-dir*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }', { tex: { value: null }, dir: { value: new THREE.Vector2() } });
    const compU = { tScene: { value: rtScene.texture }, b0: { value: rtB[0][0].texture }, b1: { value: rtB[1][0].texture }, b2: { value: rtB[2][0].texture }, b3: { value: rtB[3][0].texture }, b4: { value: rtB[4][0].texture },
      uBloom: { value: 1 }, uRays: { value: 0 }, uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 }, uExpo: { value: 1 }, uCA: { value: 0.0005 }, uAspect: { value: W / H }, uDim: { value: 0 }, uImpact: { value: 0 } };
    const mComp = pass(GLSL + `varying vec2 vUv; uniform sampler2D tScene,b0,b1,b2,b3,b4; uniform float uBloom,uRays,uFlash,uTime,uExpo,uCA,uAspect,uDim,uImpact; uniform vec2 uCenter; uniform vec3 uFlashCol;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 d=vUv-.5; float r2=dot(d,d);
        vec3 c=vec3(texture2D(tScene,vUv+d*uCA*(1.+r2*6.)).r,texture2D(tScene,vUv).g,texture2D(tScene,vUv-d*uCA*(1.+r2*6.)).b);
        vec3 bl=texture2D(b0,vUv).rgb*.30+texture2D(b1,vUv).rgb*.34+texture2D(b2,vUv).rgb*.36+texture2D(b3,vUv).rgb*.40+texture2D(b4,vUv).rgb*.42;
        c+=bl*uBloom*.42;
        if(uRays>.001){ vec3 ry=vec3(0.); vec2 dv=(uCenter-vUv); float jit=hash2(vUv*913.+uTime); for(int i=0;i<28;i++){ float k=(float(i)+jit)/28.; ry+=texture2D(b1,vUv+dv*k*.92).rgb*(1.-k)*(1.-k); } c+=ry*(uRays*.11); }
        // 横に伸びる光(アナモルフィック風)
        c+=(texture2D(b3,vec2(vUv.x+.06,vUv.y)).rgb+texture2D(b3,vec2(vUv.x-.06,vUv.y)).rgb+texture2D(b4,vec2(vUv.x+.14,vUv.y)).rgb+texture2D(b4,vec2(vUv.x-.14,vUv.y)).rgb)*vec3(.5,.6,1.)*.05*uBloom;
        if(uImpact>.01){ vec2 q=(vUv-uCenter)*vec2(uAspect,1.); float rq=length(q), aq=atan(q.y,q.x); float id=floor(aq*38.); float hh=hash2(vec2(id,3.)); float wl=abs(fract(aq*38.)-.5);
          float wd=hash2(vec2(id,9.)); float ln=step(.83,hh)*smoothstep(.5*(.06+.9*wd*wd),.0,wl)*smoothstep(.26+.34*hash2(vec2(id,5.)),.62+.3*hash2(vec2(id,7.)),rq);
          c+=mix(vec3(1.),hsv(aq/6.2832+.1),.55)*ln*uImpact*.7; }
        c*=uExpo; c=aces(c);
        c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),-.12); c=pow(c,vec3(1.04,1.0,.94));        // 少し彩度を上げ、影を藍に寄せる
        c+=vec3(.004,.006,.02)*(1.-c);
        c*=1.-smoothstep(.12,.75,r2*vec2(1.,1.).x+dot(d*vec2(1.,1.25),d*vec2(1.,1.25))*.9)*.55;
        c=mix(c,uFlashCol,uFlash*(.55+.45*smoothstep(.5,.0,length((vUv-uCenter)*vec2(uAspect,1.)))));
        c*=1.-uDim;
        c+=(hash2(vUv*vec2(1280.,720.)+fract(uTime)*71.)-.5)*.010;
        gl_FragColor=vec4(pow(max(c,0.),vec3(1./2.2)),1.); }`, compU);
    function runPass(mat, target) { fsMesh.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }

    // ================= 絵(差し替えと、絵がないときの紋章) =================
    const arts = {};         // id → { img(描けるもの), tex, aspect, loaded }
    let pendingArt = 0;
    function artBox(img) {     // 透明でない範囲(上端・左右の中心)を小さく描いて調べる
      try { const n = 96, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.drawImage(img, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; let top = -1, l = n, r = 0;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] > 60) { if (top < 0) top = y; if (y < n * 0.45) { l = Math.min(l, x); r = Math.max(r, x); } }
        if (top < 0 || top > n * 0.5) return null; return { top: top / n, cx: (l + r + 1) / 2 / n, h: 1 - top / n }; } catch (e) { return null; }
    }
    function setArt(id, url) {
      const img = new Image(); pendingArt++;
      img.onload = () => { const box = artBox(img); const tex = new THREE.Texture(img); tex.needsUpdate = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; arts[id] = { img, tex, aspect: img.width / img.height, box }; pendingArt--; };
      img.onerror = () => { pendingArt--; };
      img.src = url;
    }
    function emblem(res) {     // 絵がないとき:名前から決まる紋章を描く(盾・翼・星の線)
      const c = document.createElement('canvas'); c.width = 640; c.height = 800; const g = c.getContext('2d'), r = rng32(hashStr(res.id || res.name || 'x')), col = T.colors[res.rarity] || '#fff', rain = res.rarity === 'rainbow';
      g.translate(320, 400); g.lineJoin = 'round';
      const grad = g.createLinearGradient(0, -330, 0, 330);
      if (rain) { ['#ff8fb1', '#ffd36e', '#8ff0c0', '#7ac4ff', '#c89bff'].forEach((x, i) => grad.addColorStop(i / 4, x)); } else { grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, col); grad.addColorStop(1, '#1a2250'); }
      const shield = s => { g.beginPath(); g.moveTo(0, -300 * s); g.bezierCurveTo(120 * s, -260 * s, 200 * s, -250 * s, 230 * s, -230 * s); g.bezierCurveTo(240 * s, 0, 180 * s, 190 * s, 0, 320 * s); g.bezierCurveTo(-180 * s, 190 * s, -240 * s, 0, -230 * s, -230 * s); g.bezierCurveTo(-200 * s, -250 * s, -120 * s, -260 * s, 0, -300 * s); g.closePath(); };
      for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { g.save(); g.scale(sx, 1); g.rotate(-0.25 - i * 0.2); g.beginPath(); g.moveTo(150, -40); g.quadraticCurveTo(250 + i * 6, -120, 300 - i * 8, -230 + i * 10); g.quadraticCurveTo(230, -90, 170, 20); g.closePath(); g.fillStyle = grad; g.globalAlpha = 0.85 - i * 0.1; g.fill(); g.restore(); }
      g.globalAlpha = 1; shield(1); g.fillStyle = '#0e1436'; g.fill(); g.lineWidth = 16; g.strokeStyle = grad; g.stroke();
      shield(0.86); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();
      g.save(); shield(0.86); g.clip(); const n = 4 + Math.floor(r() * 5), k = 2 + Math.floor(r() * (n > 6 ? 3 : 2)), R1 = 150, R2 = 60 + r() * 50;
      g.strokeStyle = grad; g.lineWidth = 7; g.beginPath(); for (let i = 0; i <= n * 2; i++) { const a = i / (n * 2) * 6.2832 - Math.PI / 2, rr = i % 2 ? R2 : R1; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr - 20); } g.closePath(); g.stroke(); g.globalAlpha = 0.25; g.fillStyle = grad; g.fill(); g.globalAlpha = 1;
      g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= n; i++) { const a = i * k / n * 6.2832 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 190, Math.sin(a) * 190 - 20); } g.stroke();
      g.beginPath(); g.arc(0, -20, 34, 0, 6.2832); g.fillStyle = '#fff'; g.fill(); g.restore();
      const tex = new THREE.CanvasTexture(c); return { img: c, tex, aspect: 640 / 800, emblem: true };
    }
    const emblems = {};
    const artOf = res => (res.art && arts[res.art]) || arts[res.id] || (emblems[res.id || res.name] = emblems[res.id || res.name] || emblem(res));

    // ================= 進行 =================
    const S = { f: 0, phase: 'idle', queue: [], idx: -1, beats: [], bi: 0, bt: 0, multi: false, fast: false, skipAll: false,
      colA: new THREE.Color(T.colors.blue), colB: new THREE.Color(T.colors.blue), rainA: 0, rainB: 0, glow: 0.18, crack: 0, burstT: 0, mixB: 0, fade: 1, scale: 1, cscale: 1,
      sparkT: -1, flash: 0, shake: 0, ring: -1, ringAmp: 0, charA: 0, charW: 1, plate: 0, starsShown: 0, summaryT: -1, cardsShown: 0, dim: 0, rays: 0, coreInt: 0.5, coreRay: 0, coreScale: 3, final: 'blue', cur: null,
      cam: { z: 11.5, y: 3.2, ly: 1.6, fov: 44, roll: 0, x: 0 }, camT: { z: 11.5, y: 3.2, ly: 1.6, fov: 44, roll: 0, x: 0 }, beauty: !!opt.beauty, idleSpin: 0 };
    const colOf = r => new THREE.Color(T.colors[r] || '#fff');
    const pathRng = rng32(opt.seed || 12345);
    function defaultPath(r) {     // 昇格の道すじ。結果のレア度から決める(渡されていればそれを使う)
      const u = pathRng();
      if (r === 'rainbow') return u < 0.5 ? ['gold', 'rainbow'] : u < 0.75 ? ['blue', 'gold', 'rainbow'] : ['rainbow'];
      if (r === 'gold') return u < 0.5 ? ['blue', 'gold'] : ['gold'];
      return ['blue'];
    }
    function buildBeats(res, fast) {
      const P = res.path && res.path.length ? res.path : defaultPath(res.rarity), fin = P[P.length - 1], sp = T.speed * (fast ? T.multiSpeed : 1), d = n => Math.max(1, Math.round(n / sp)), B = [];
      B.push({ n: 'charge', d: d(T.charge[fin] * (P.length > 2 ? 0.7 : 1)), col: P[0] });
      for (let k = 1; k < P.length - 1; k++) B.push({ n: 'crack', d: d(22), from: P[k - 1], to: P[k] }, { n: 'hold', d: d(5), mid: true }, { n: 'shed', d: d(42), from: P[k - 1], to: P[k] });
      const from = P.length > 1 ? P[P.length - 2] : fin;
      B.push({ n: 'crack', d: d(T.crack[fin]), from, to: fin, fin: true }, { n: 'pop', d: fast ? 3 : 6, from, to: fin });
      if (T.hitstop[fin] > 0) B.push({ n: 'hold', d: fast ? Math.ceil(T.hitstop[fin] / 2) : T.hitstop[fin], from, to: fin, promo: from !== fin });
      B.push({ n: 'burst', d: d(T.burst[fin]), from, to: fin }, { n: 'appear', d: d(fin === 'rainbow' ? 60 : 40) }, { n: 'wait', d: d(T.wait[fin]) });
      return { B, P, fin };
    }
    function startResult(i) {
      S.idx = i; const res = S.queue[i]; S.cur = res;
      S.fast = S.multi && i < S.queue.length - 1 && res.rarity !== 'rainbow';
      const b = buildBeats(res, S.fast); S.beats = b.B; S.bi = 0; S.bt = 0; S.final = b.fin; S.path = b.P;
      S.colA.copy(colOf(b.P[0])); S.rainA = b.P[0] === 'rainbow' ? 1 : 0; S.colB.copy(S.colA); S.rainB = S.rainA;
      S.crack = 0; S.burstT = 0; S.mixB = 0; S.fade = 1; S.sparkT = -1; S.charA = 0; S.charW = 1; S.plate = 0; S.starsShown = 0; S.cscale = 0.01; S.ring = -1; S.ringAmp = 0; meshInner.visible = false;
      S.phase = 'reveal'; charMesh.visible = false;
      const a = artOf(res); charU.uMap.value = a.tex; charMesh.scale.set(CHAR_H * a.aspect, CHAR_H, 1);
      mFront.uniforms.uCrackO.value.set(0.25 + pathRng() * 0.4, 0.2 + pathRng() * 0.9, 0.75); mBack.uniforms.uCrackO.value.copy(mFront.uniforms.uCrackO.value);
      emit('gacha_charge', { color: b.P[0], rarity: res.rarity, index: i, fast: S.fast });
    }
    function play(results, o) {
      o = o || {}; S.queue = results.slice(); S.multi = results.length > 1; S.skipAll = false; S.summaryT = -1; S.cardsShown = 0; S.auto = o.auto != null ? o.auto : T.auto;
      emit('gacha_pull', { count: results.length }); startResult(0);
    }
    function endAll() { S.phase = 'idle'; S.cur = null; S.summaryT = -1; charMesh.visible = false; S.charA = 0; S.plate = 0; emit('gacha_done', { count: S.queue.length }); }
    function toSummary() { S.phase = 'summary'; S.summaryT = 0; S.cardsShown = 0; S.plate = 0; emit('gacha_summary', { count: S.queue.length }); }
    function nextResult() {
      if (S.idx + 1 < S.queue.length && !S.skipAll) startResult(S.idx + 1);
      else if (S.multi) toSummary(); else endAll();
    }
    function next() {           // 1 件ずつ送る:待ちなら次へ、途中なら登場まで飛ばす
      if (S.phase === 'reveal') { const b = S.beats[S.bi]; if (b.n === 'wait') nextResult(); else if (b.n !== 'appear') jumpToAppear(); }
      else if (S.phase === 'summary') { if (S.cardsShown < S.queue.length) S.summaryT = 9999; else endAll(); }
    }
    function jumpToAppear() {
      const res = S.cur; S.bi = S.beats.findIndex(b => b.n === 'appear'); S.bt = 0; S.colA.copy(colOf(S.final)); S.rainA = S.final === 'rainbow' ? 1 : 0; S.colB.copy(S.colA); S.rainB = S.rainA; S.mixB = 1; S.burstT = 1.2; S.fade = 0; S.sparkT = 0.6; S.crack = 1; meshInner.visible = false; S.flash = 0.5;
      emit('gacha_appear', { rarity: res.rarity, name: res.name, index: S.idx, fast: true, skipped: true });
    }
    function skip() {           // スキップ:10 連はまとめへ、1 回は登場へ
      if (S.phase !== 'reveal') return; emit('gacha_skip', {});
      if (S.multi) { S.skipAll = true; S.fade = 0; S.sparkT = -1; charMesh.visible = false; S.charA = 0; toSummary(); } else jumpToAppear();
    }

    function beatStart(b) {
      const res = S.cur;
      if (b.n === 'crack') { S.colB.copy(colOf(b.to)); S.rainB = b.to === 'rainbow' ? 1 : 0; emit('gacha_crack', { from: b.from, to: b.to, index: S.idx, fast: S.fast }); }
      if (b.n === 'hold' && !b.mid) emit('gacha_hitstop', { from: b.from, to: b.to, promo: !!b.promo, index: S.idx });
      if (b.n === 'pop' && b.from !== b.to) emit('gacha_promote', { from: b.from, to: b.to, index: S.idx, fast: S.fast });
      if (b.n === 'shed') { meshInner.visible = true; emit('gacha_shed', { from: b.from, to: b.to, index: S.idx }); emit('gacha_promote', { from: b.from, to: b.to, index: S.idx, fast: S.fast }); S.ring = 0.2; S.ringAmp = 0.5; }
      if (b.n === 'burst') { if (S.sparkT < 0) S.sparkT = 0; S.ringAmp = S.final === 'blue' ? 0.45 : 1; S.shake = S.final === 'rainbow' ? 1 : S.final === 'gold' ? 0.55 : 0.2; emit('gacha_burst', { rarity: S.final, from: b.from, index: S.idx, fast: S.fast }); }
      if (b.n === 'appear') { charMesh.visible = true; emit('gacha_appear', { rarity: res.rarity, name: res.name, index: S.idx, fast: S.fast }); }
    }
    function update() {
      S.f++;
      const inHold = S.phase === 'reveal' && S.beats[S.bi] && S.beats[S.bi].n === 'hold';
      if (!inHold) U.time.value += 1 / 60;
      const C = S.camT, fin = S.final, lvl = fin === 'rainbow' ? 2 : fin === 'gold' ? 1 : 0;
      let glowT = 0.16, coreIntT = 0.35, coreRayT = 0.0, coreScaleT = 3.0, moteT = 0.12, raysT = 0.0, dimT = 0, flashT = 0;
      if (S.phase === 'idle') {
        S.cscale = lerp(S.cscale, 1, 0.08); if (S.burstT > 0 && S.fade < 0.05) { S.burstT = 0; S.crack = 0; S.mixB = 0; }
        if (S.burstT === 0) { S.colA.lerp(colOf('blue'), 0.04); S.rainA = lerp(S.rainA, 0, 0.05); S.fade = lerp(S.fade, 1, 0.1); } else S.fade = lerp(S.fade, 0, 0.2);
        S.sparkT = S.sparkT >= 0 ? S.sparkT + 1 / 60 : -1; if (S.sparkT > 4) S.sparkT = -1;
        C.z = S.beauty ? 9.6 : 11.5; C.y = S.beauty ? 2.3 : 3.2; C.ly = S.beauty ? 1.9 : 1.6; C.fov = 44; C.roll = 0; glowT = 0.22 + 0.06 * Math.sin(S.f * 0.03);
        S.charA = lerp(S.charA, 0, 0.2);
      } else if (S.phase === 'reveal') {
        const b = S.beats[S.bi]; if (S.bt === 0) beatStart(b);
        const u = S.bt / b.d;
        if (b.n === 'charge') {
          S.cscale = lerp(S.cscale, 1, 0.14); glowT = 0.25 + 0.65 * ease(u); coreIntT = 0.5 + 0.7 * u; coreRayT = 0.25 * u * (1 + lvl * 0.5); moteT = 0.35 + 0.65 * u; raysT = 0.25 * u;
          C.z = lerp(11.2, 9.5 - lvl * 0.35, ease(u)); C.y = lerp(3.2, 2.9, u); C.ly = 1.6; C.fov = 44; C.roll = 0;
          S.charA = lerp(S.charA, 0, 0.3);
        } else if (b.n === 'crack') {
          S.crack = easeOut(u); glowT = 0.85 + 0.2 * Math.sin(S.bt * 0.9); coreIntT = 1.0 + 0.5 * u; coreRayT = 0.4 + u * (0.3 + lvl * 0.25); moteT = 1; raysT = 0.22 + 0.2 * u;
          C.z = lerp(C.z, b.fin ? 9.5 - lvl * 0.3 : 9.2, 0.12); C.ly = lerp(C.ly, 1.6 + (b.fin ? lvl * 0.2 : 0), 0.1); C.roll = (b.fin && lvl === 2) ? -0.035 * u : 0; S.shake = Math.max(S.shake, 0.06 + 0.14 * u * (lvl + 1) / 3);
        } else if (b.n === 'pop') {
          S.burstT += 1 / 60 * (S.fast ? 2.0 : 1.7); S.crack = 1; if (S.bt === 0) { S.ring = 0.3; S.ringAmp = 0.9; S.sparkT = 0; } S.ring += 0.2; S.sparkT += 1 / 60; glowT = 0.9; coreIntT = 0.7; coreRayT = 0.7; raysT = 0.3; flashT = 0.05;
        } else if (b.n === 'hold') {      // ヒットストップ:動きを止め、色だけが変わる(金 → 虹)
          if (!b.mid) { S.mixB = b.from !== b.to ? Math.min(1, u * 1.15) : 1; S.burstT += 1 / 60 * 0.07; S.ring += 0.012; S.sparkT += 1 / 60 * 0.07; glowT = 0.85; coreIntT = 1.0; coreRayT = 1.5; raysT = 0.5; C.z -= 0.012; flashT = 0.0; S.impact = 1; }
        } else if (b.n === 'shed') {      // 外の殻だけ割れて、中から次の色の結晶が出る
          S.burstT = u * 0.7; S.mixB = ease(u * 3); S.fade = 1 - ease((u - 0.45) / 0.5); glowT = 1.0; coreIntT = 2.2; coreRayT = 0.8; raysT = 0.7; flashT = u < 0.12 ? 0.22 : 0;
          setU('uColA', S.colB, [mInner]); mInner.uniforms.uRainA.value = S.rainB; mInner.uniforms.uGlow.value = 1.0; mInner.uniforms.uScale.value = lerp(0.84, 1, ease(u)) * S.cscale; mInner.uniforms.uFade.value = 1; setU('uColB', S.colB, [mInner]);
          S.ring += 0.16; S.ringAmp *= 0.975; C.z = lerp(C.z, 9.9, 0.08);
          if (S.bt === b.d - 1) { S.colA.copy(S.colB); S.rainA = S.rainB; S.burstT = 0; S.crack = 0; S.mixB = 0; S.fade = 1; meshInner.visible = false; emit('gacha_charge', { color: b.to, rarity: S.cur.rarity, index: S.idx, fast: S.fast, again: true }); }
        } else if (b.n === 'burst') {     // 解放:破片が飛び散る
          S.mixB = lerp(S.mixB, 1, 0.5); S.burstT += 1 / 60 * (S.fast ? 1.6 : 1); S.sparkT += 1 / 60; S.fade = 1 - ease((u - 0.55) / 0.45) * (lvl === 2 ? 0.75 : 1);
          glowT = 0.9 - u * 0.4; coreIntT = lerp(1.5, 0.9, u); coreRayT = 1.1; coreScaleT = 3 + 5 * easeOut(u) * (0.5 + lvl * 0.4); raysT = 0.5 - u * 0.2;
          flashT = (S.bt < 2 ? 0.3 : 0.3 * Math.exp(-(S.bt - 2) * 0.35)) * (0.4 + lvl * 0.3) * T.flash;
          S.ring += 0.2; S.ringAmp *= 0.985; C.z = lerp(C.z, 10.4 + lvl * 0.5, 0.2); C.fov = lerp(C.fov, 44 + lvl * 4.5, 0.3); C.roll = lerp(C.roll, lvl === 2 ? 0.03 : 0, 0.2); C.y = lerp(C.y, 2.8, 0.1);
          if (u > 0.5) { charMesh.visible = true; S.charA = lerp(S.charA, 1, 0.16); S.charW = 1; }
          moteT = 0.2;
        } else {                           // 登場と待ち
          const ap = b.n === 'appear'; S.mixB = 1; S.burstT += 1 / 60; S.sparkT += 1 / 60; S.fade = lerp(S.fade, lvl === 2 ? 0.0 : 0, lvl === 2 ? 0.035 : 0.12); S.ring += 0.2; S.ringAmp *= 0.975;
          S.charA = lerp(S.charA, 1, 0.25); S.charW = ap ? 1 - ease(u * 1.5) : 0; S.plate = lerp(S.plate, 1, 0.14);
          const need = T.stars[S.cur.rarity] || 3, at = ap ? Math.floor(u * (need + 1.5)) : need; while (S.starsShown < Math.min(need, at)) { S.starsShown++; emit('gacha_star', { n: S.starsShown, rarity: S.cur.rarity }); }
          glowT = 0.6; coreIntT = 0.6 + lvl * 0.22; coreRayT = 0.6 + lvl * 0.5; coreScaleT = 6.5 + lvl * 2.2; raysT = 0.16 + lvl * 0.1; moteT = 0.35 + lvl * 0.2;
          C.z = lerp(C.z, 9.0 - lvl * 0.2, 0.06); C.fov = lerp(C.fov, 44, 0.08); C.roll = lerp(C.roll, 0, 0.08); C.y = lerp(C.y, 3.0, 0.05); C.ly = lerp(C.ly, 2.5, 0.05);
          if (!ap && !S.auto && !S.fast) S.bt = Math.min(S.bt, b.d - 2);   // タップ待ち(auto でなければここで止まる)
        }
        S.bt++;
        if (S.bt >= b.d) { S.bt = 0; S.bi++; if (S.bi >= S.beats.length) nextResult(); }
      } else if (S.phase === 'summary') {
        S.summaryT++; dimT = 0.62; S.fade = lerp(S.fade, 0, 0.2); S.charA = lerp(S.charA, 0, 0.25); S.sparkT = -1; glowT = 0.2; S.plate = 0;
        const shown = Math.min(S.queue.length, Math.floor((S.summaryT - 14) / 7) + 1);
        while (S.cardsShown < shown && S.cardsShown < S.queue.length) { emit('gacha_card', { rarity: S.queue[S.cardsShown].rarity, n: S.cardsShown }); S.cardsShown++; }
        C.z = 11.5; C.y = 3.2; C.ly = 1.6; C.fov = 44; C.roll = 0;
        if (S.auto && S.summaryT > 14 + S.queue.length * 7 + 200) endAll();
      }
      if (!inHold) {
        S.glow = lerp(S.glow, glowT, 0.25); S.coreInt = lerp(S.coreInt, coreIntT, 0.3); S.coreRay = lerp(S.coreRay, coreRayT, 0.2); S.coreScale = lerp(S.coreScale, coreScaleT, 0.15); S.rays = lerp(S.rays, raysT, 0.2);
        moteU.uAmt.value = lerp(moteU.uAmt.value, moteT, 0.08); S.shake *= 0.94;
        const cm = S.cam, k = S.phase === 'reveal' ? 0.16 : 0.05; for (const key in C) cm[key] = lerp(cm[key], C[key], k);
        crystal.rotation.y += 0.004 + S.glow * 0.012; crystal.position.y = CY + Math.sin(U.time.value * 0.9) * 0.07;
        circle.rotation.z += 0.003 + S.glow * 0.01; circle2.rotation.z -= 0.0012;
      } else { S.glow = lerp(S.glow, glowT, 0.3); S.coreInt = lerp(S.coreInt, coreIntT, 0.3); S.rays = lerp(S.rays, raysT, 0.3); S.cam.z += (C.z - S.cam.z) * 0.1; }
      if (S.phase !== 'reveal') { S.ringAmp *= 0.9; S.ring += 0.1; }     // 演出の外では水面の輪を消す(スキップしたとき輪が残った)
      S.flash = Math.max(flashT, S.flash * 0.8); S.dim = lerp(S.dim, dimT, 0.12); if (!inHold) S.impact = (S.impact || 0) * 0.8;
    }

    const tmpC = new THREE.Color(), tmpV = new THREE.Vector3();
    function syncUniforms() {
      // いまの色(虹のときは色相を回した色)を光と水の照り返しに使う
      const cur = tmpC.copy(S.colA).lerp(S.colB, S.mixB), rain = lerp(S.rainA, S.rainB, S.mixB);
      if (rain > 0.01) { const h = new THREE.Color().setHSL((U.time.value * 0.25) % 1, 0.75, 0.62); cur.lerp(h, rain * 0.75); }
      for (const m of [mBack, mFront]) { const u = m.uniforms; u.uColA.value.copy(S.colA); u.uColB.value.copy(S.colB); u.uRainA.value = S.rainA; u.uRainB.value = S.rainB; u.uGlow.value = S.glow; u.uCrack.value = S.crack; u.uMixB.value = S.mixB; u.uBurst.value = S.burstT; u.uFade.value = S.fade; u.uScale.value = S.cscale; u.uPow.value = S.final === 'rainbow' ? 1.15 : S.final === 'gold' ? 0.85 : 0.6; }
      mInner.uniforms.uBurst.value = 0; mInner.uniforms.uCrack.value = 0;
      meshFront.visible = S.fade > 0.01; meshBack.visible = S.fade > 0.01 && S.burstT < 0.02;   // 割れたら奥の面は描かない(破片が重なって塊に見えるため)
      coreU.uCol.value.copy(cur); coreU.uInt.value = S.coreInt * (S.fade > 0.01 || S.charA > 0.01 ? 1 : 0.6); coreU.uRay.value = S.coreRay * T.rays; coreU.uRain.value = rain; core.scale.setScalar(S.coreScale * (1 + 0.04 * Math.sin(U.time.value * 3)));
      coreL.color.copy(cur).lerp(new THREE.Color(1, 1, 1), 0.3); coreL.intensity = 4 + S.glow * 30 + S.coreInt * 5;
      moteU.uCol.value.copy(cur); moteU.uRain.value = rain;
      const fc = colOf(S.final); sparkU.uT.value = S.sparkT; sparkU.uCol.value.copy(fc); sparkU.uRain.value = S.final === 'rainbow' ? 1 : 0; sparkU.uPow.value = S.final === 'rainbow' ? 1.1 : S.final === 'gold' ? 0.75 : 0.18;
      waterU.uRing.value = S.ring; waterU.uRingAmp.value = S.ringAmp; waterU.uRingCol.value.copy(cur).multiplyScalar(1.5); waterU.uGlowCol.value.copy(cur).multiplyScalar(S.glow * 2 + S.coreInt * 0.6);
      for (const q of runes) { q.m.color.copy(cur).multiplyScalar(clamp(0.10 + S.glow * 2.4 * clamp(1.6 + q.z * 0.05, 0.3, 1), 0, 2.6)); q.band.rotation.y += 0.002; }
      circleMat.color.copy(cur).multiplyScalar(0.35 + S.glow * 1.7); circle2.material.color.copy(cur).multiplyScalar(0.10 + S.glow * 0.45);
      sky.material.uniforms.uTint.value.copy(cur).multiplyScalar(0.02 + S.glow * 0.035);
      shadow.material.opacity = S.charA * 0.72; lightPool.material.color.copy(fc).lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(S.charA * 1.5); charU.uAlpha.value = S.charA; charU.uWhite.value = S.charW; charU.uCol.value.copy(fc); charU.uRain.value = S.final === 'rainbow' ? 1 : 0;
      // カメラ
      const cm = S.cam, sh = S.shake * T.shake, f = S.f, t = U.time.value;
      const ox = S.beauty ? Math.sin(t * 0.11) * 2.4 : Math.sin(t * 0.13) * 0.5;
      camera.fov = cm.fov; camera.updateProjectionMatrix();
      camera.position.set(ox + Math.sin(f * 1.7) * sh * 0.22, cm.y + Math.sin(f * 2.3 + 1) * sh * 0.2, cm.z + Math.sin(f * 1.1) * sh * 0.1);
      camera.lookAt(Math.sin(f * 2.9) * sh * 0.1, cm.ly + Math.sin(f * 3.1) * sh * 0.08, 0); camera.rotateZ(cm.roll + Math.sin(f * 2.1) * sh * 0.012);
      mirror.fov = cm.fov; mirror.updateProjectionMatrix(); mirror.position.set(camera.position.x, -camera.position.y, camera.position.z); mirror.up.set(0, 1, 0); mirror.lookAt(0, -cm.ly, 0);
      core.quaternion.copy(camera.quaternion); bokehU.uCam.value.copy(camera.position);
      charMesh.position.set(0, 0.2 + CHAR_H / 2 + (1 - S.charA) * -0.9, 0.0); charU.uFoot.value = T.footFade; charMesh.rotation.set(0, Math.atan2(camera.position.x, camera.position.z), 0);
      tmpV.set(0, CY, 0).project(camera); compU.uCenter.value.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5);
      compU.uRays.value = S.rays * T.rays; compU.uBloom.value = T.bloom; compU.uFlash.value = Math.min(0.32, S.flash); compU.uFlashCol.value.copy(cur).lerp(new THREE.Color(1, 1, 1), 0.6); compU.uTime.value = S.f / 60; compU.uDim.value = S.dim;
      compU.uCA.value = 0.0005 + S.shake * 0.0012; compU.uImpact.value = S.impact || 0;
    }
    function render() {
      syncUniforms();
      // 1) 水に映す絵(鏡のカメラ)。キャラも映す
      water.visible = false; sky.material.uniforms.uMoonK.value = 0.22; for (const m of [mBack, mFront, mInner]) { m.uniforms.uEnvK.value = 0; m.uniforms.uEnv.value = null; }   // 映り込みを描く間は、その絵を読まない
       renderer.setRenderTarget(rtRefl); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, mirror);
      if (charMesh.visible && S.charA > 0.01) { charU.uLin.value = 1; core.visible = false; renderer.render(charScene, mirror); core.visible = true; }
      water.visible = true; sky.material.uniforms.uMoonK.value = 1; for (const m of [mBack, mFront, mInner]) { m.uniforms.uEnvK.value = 1; m.uniforms.uEnv.value = rtRefl.texture; }
      // 2) 本番の絵
      renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, camera);
      // 3) ブルーム
      mBright.uniforms.tex.value = rtScene.texture; runPass(mBright, rtB[0][0]);
      let src = rtB[0][0];
      for (let i = 0; i < 5; i++) {       // 横 → 縦にぼかし、半分の大きさへ順に渡す
        const a = rtB[i][0], b = rtB[i][1];
        mBlur.uniforms.tex.value = src.texture; mBlur.uniforms.dir.value.set(1 / a.width, 0); runPass(mBlur, b);
        mBlur.uniforms.tex.value = b.texture; mBlur.uniforms.dir.value.set(0, 1 / a.height); runPass(mBlur, a); src = a;
      }
      // 4) 仕上げを画面へ。5) キャラの絵を色そのままで重ねる
      runPass(mComp, null);
      if (charMesh.visible && S.charA > 0.01) { charU.uLin.value = 0; renderer.setRenderTarget(null); renderer.render(charScene, camera); }
    }

    // ================= 重ねる UI(2D の canvas に描く。論理 1280x720) =================
    const RB = ['#ff7aa8', '#ffb85c', '#ffe66b', '#7df0b0', '#6cc6ff', '#b18cff'];
    function rarityFill(g, rar, x0, y0, x1, y1) {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      if (rar === 'rainbow') RB.forEach((c, i) => gr.addColorStop(i / (RB.length - 1), c));
      else if (rar === 'gold') { gr.addColorStop(0, '#fff3c0'); gr.addColorStop(0.45, '#ffc23a'); gr.addColorStop(1, '#c97a10'); }
      else { gr.addColorStop(0, '#d6ecff'); gr.addColorStop(0.5, '#59a8ff'); gr.addColorStop(1, '#2460c8'); }
      return gr;
    }
    function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.46 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
    function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function fitText(g, text, maxW, size, weight) { let s = size; do { g.font = `${weight} ${s}px ${T.font}`; if (g.measureText(text).width <= maxW) break; s -= 1; } while (s > 10); return s; }
    function cover(g, a, x, y, w, h) {       // 絵を枠いっぱいに(上寄せで)切り出して描く
      const iw = a.img.width, ih = a.img.height;
      if (a.box) { const sh = ih * a.box.h * T.cardCrop, sw = sh * w / h, sx = clamp(a.box.cx * iw - sw / 2, 0, Math.max(0, iw - sw)), sy = Math.max(0, a.box.top * ih - sh * 0.05); g.drawImage(a.img, sx, sy, Math.min(sw, iw), sh, x, y, w, h); return; }
      const sc = Math.max(w / iw, h / ih) * (a.emblem ? 1.0 : 1.55), sw = w / sc, sh = h / sc;
      g.drawImage(a.img, (iw - sw) / 2, a.emblem ? (ih - sh) / 2 : ih * 0.03, sw, sh, x, y, w, h);
    }
    const SKIP = { x: 1128, y: 22, w: 130, h: 42 };
    function drawOverlay(g) {
      const f = S.f;
      if (S.phase === 'reveal') {
        // スキップ
        g.save(); g.globalAlpha = 0.9; rr(g, SKIP.x, SKIP.y, SKIP.w, SKIP.h, 21); g.fillStyle = 'rgba(8,12,36,.55)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();
        g.fillStyle = '#fff'; g.font = `600 17px ${T.font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(LB.skip, SKIP.x + SKIP.w / 2, SKIP.y + SKIP.h / 2 + 1); g.restore();
        if (S.multi) { g.save(); g.font = `600 18px ${T.font}`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,.85)'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6; g.fillText(`${S.idx + 1} / ${S.queue.length}`, SKIP.x - 16, SKIP.y + SKIP.h / 2 + 1); g.restore(); }
        // レア度の枠と名前
        if (S.plate > 0.01 && S.cur) {
          const res = S.cur, p = easeOut(S.plate), x = 70 - (1 - p) * 60, y = 506, rar = res.rarity, n = T.stars[rar] || 3;
          g.save(); g.globalAlpha = p;
          const bg = g.createLinearGradient(0, 0, 640, 0); bg.addColorStop(0, 'rgba(6,9,30,.86)'); bg.addColorStop(0.7, 'rgba(6,9,30,.62)'); bg.addColorStop(1, 'rgba(6,9,30,0)');
          g.beginPath(); g.moveTo(0, y); g.lineTo(700, y); g.lineTo(640, y + 150); g.lineTo(0, y + 150); g.closePath(); g.fillStyle = bg; g.fill();
          g.save(); g.fillStyle = rarityFill(g, rar, 0, y, 560, y); g.fillRect(0, y, 700 * p, 4); g.globalAlpha = p * 0.6; g.fillRect(0, y + 146, 640 * p, 2); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; const fo = g.createLinearGradient(420, 0, 700, 0); fo.addColorStop(0, 'rgba(0,0,0,0)'); fo.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = fo; g.fillRect(420, y - 1, 290, 6); g.fillRect(420, y + 145, 290, 4); g.restore();
          for (let i = 0; i < n; i++) { if (i >= S.starsShown) break; const sx = x + 22 + i * 44, sy = y + 36; g.save(); g.shadowColor = rar === 'rainbow' ? RB[(i + (f >> 3)) % RB.length] : (rar === 'gold' ? '#ffb92e' : '#59a8ff'); g.shadowBlur = 14; star(g, sx, sy, 19); g.fillStyle = rarityFill(g, rar, sx - 19, sy - 19, sx + 19, sy + 19); g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); g.restore(); }
          g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 8;
          if (res.title) { fitText(g, res.title, 520, 23, 700); g.fillStyle = '#e6eeff'; g.fillText(res.title, x + 4, y + 86); }
          const fs = fitText(g, res.name, 540, 52, 800); g.fillStyle = '#fff'; g.fillText(res.name, x + 2, y + 86 + fs + 2);
          if (res.isNew) { const nw = x + 12 + g.measureText(res.name).width + 14; g.shadowBlur = 0; rr(g, nw, y + 100, 64, 28, 14); g.fillStyle = '#ff4f7b'; g.fill(); g.fillStyle = '#fff'; g.font = `800 16px ${T.font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(LB.newBadge, nw + 32, y + 115); }
          g.restore();
          const b = S.beats[S.bi]; if (b && b.n === 'wait' && !S.auto && !S.fast) { g.save(); g.globalAlpha = 0.55 + 0.4 * Math.sin(f * 0.1); g.font = `600 18px ${T.font}`; g.textAlign = 'right'; g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6; g.fillText(LB.next, 1240, 684); g.restore(); }
        }
      } else if (S.phase === 'summary') {
        const t = S.summaryT, a = clamp(t / 12, 0, 1), n = S.queue.length, cols = Math.min(5, n), rows = Math.ceil(n / cols), cw = 176, chh = 232, gap = 20, x0 = (W - (cols * cw + (cols - 1) * gap)) / 2, y0 = 112 + (2 - rows) * 120;
        g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `800 34px ${T.font}`; g.fillStyle = '#fff'; g.shadowColor = 'rgba(80,120,255,.8)'; g.shadowBlur = 18; g.fillText(LB.summary, W / 2, 58); g.shadowBlur = 0;
        g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(W / 2 - 150, 84, 300, 1.5);
        for (let i = 0; i < n; i++) {
          const res = S.queue[i], tt = t - 14 - i * 7; if (tt < 0) continue; const k = easeOut(tt / 14), cx = x0 + (i % cols) * (cw + gap) + cw / 2, cy = y0 + Math.floor(i / cols) * (chh + 26) + chh / 2, rar = res.rarity, flip = Math.abs(Math.cos((1 - k) * Math.PI * 0.5 + Math.PI * 0.5)) ;
          g.save(); g.translate(cx, cy - (1 - k) * 24); const big = rar === 'rainbow' ? 1.07 : 1; g.scale(Math.max(0.02, k) * big, (1 + (1 - k) * 0.06) * big);
          if (rar === 'rainbow' && k > 0.9) { g.save(); g.globalCompositeOperation = 'lighter'; g.rotate(f * 0.006); for (let q = 0; q < 12; q++) { g.rotate(Math.PI / 6); const lg = g.createLinearGradient(0, 0, 0, -210); lg.addColorStop(0, 'rgba(255,255,255,.0)'); lg.addColorStop(0.45, RB[q % RB.length] + '55'); lg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = lg; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.lineTo(26 + (q % 3) * 10, -210); g.lineTo(-26 - (q % 2) * 12, -210); g.closePath(); g.fill(); } g.restore(); }
          if (rar !== 'blue') { g.shadowColor = rar === 'rainbow' ? RB[(i + (f >> 2)) % RB.length] : '#ffb92e'; g.shadowBlur = rar === 'rainbow' ? 30 + 8 * Math.sin(f * 0.12) : 16; }
          rr(g, -cw / 2, -chh / 2, cw, chh, 12); g.fillStyle = rarityFill(g, rar, -cw / 2, -chh / 2, cw / 2, chh / 2); g.fill(); g.shadowBlur = 0;
          const inset = rar === 'rainbow' ? 7 : rar === 'gold' ? 6 : 4;
          g.save(); rr(g, -cw / 2 + inset, -chh / 2 + inset, cw - inset * 2, chh - inset * 2, 8); g.clip();
          const bgc = g.createLinearGradient(0, -chh / 2, 0, chh / 2); bgc.addColorStop(0, rar === 'rainbow' ? '#3a2a6e' : rar === 'gold' ? '#4a3716' : '#16305e'); bgc.addColorStop(1, '#0a0f2c'); g.fillStyle = bgc; g.fillRect(-cw / 2, -chh / 2, cw, chh);
          { const rg = g.createRadialGradient(0, -20, 10, 0, -20, 150); rg.addColorStop(0, rar === 'rainbow' ? 'rgba(255,200,255,.55)' : rar === 'gold' ? 'rgba(255,205,110,.5)' : 'rgba(120,180,255,.38)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(-cw / 2, -chh / 2, cw, chh);
            g.save(); g.globalAlpha = rar === 'blue' ? 0.07 : 0.12; g.rotate(-0.5); g.fillStyle = '#fff'; for (let q = -8; q < 9; q++) g.fillRect(q * 26, -220, rar === 'blue' ? 5 : 11, 440); g.restore();
            if (rar !== 'blue') { g.save(); g.globalAlpha = 0.22; g.translate(0, -20); for (let q = 0; q < 10; q++) { g.rotate(Math.PI / 5); g.fillStyle = rar === 'rainbow' ? RB[q % RB.length] : '#ffd98a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-13, -170); g.lineTo(13, -170); g.closePath(); g.fill(); } g.restore(); } }
          cover(g, artOf(res), -cw / 2 + 5, -chh / 2 + 5, cw - 10, chh - 10);
          const sh = g.createLinearGradient(0, chh / 2 - 86, 0, chh / 2); sh.addColorStop(0, 'rgba(5,8,26,0)'); sh.addColorStop(0.45, 'rgba(5,8,26,.9)'); sh.addColorStop(1, 'rgba(5,8,26,.96)'); g.fillStyle = sh; g.fillRect(-cw / 2, chh / 2 - 86, cw, 86);
          if (rar === 'rainbow') { const sw = ((f * 5 + i * 60) % 520) - 260; const gl = g.createLinearGradient(sw - 40, 0, sw + 40, 0); gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(0.5, 'rgba(255,255,255,.35)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.transform(1, 0, -0.4, 1, 0, 0); g.fillStyle = gl; g.fillRect(-cw, -chh / 2, cw * 2, chh); g.restore(); }
          g.restore();
          const ns = T.stars[rar] || 3; rr(g, -(ns * 19 + 14) / 2, chh / 2 - 62, ns * 19 + 14, 24, 12); g.fillStyle = 'rgba(4,7,24,.78)'; g.fill();
          for (let s = 0; s < ns; s++) { star(g, (s - (ns - 1) / 2) * 19, chh / 2 - 50, 9.5); g.fillStyle = rarityFill(g, rar, -50, 0, 50, 0); g.fill(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); }
          fitText(g, res.name, cw - 22, 19, 700); g.fillStyle = '#fff'; g.fillText(res.name, 0, chh / 2 - 23);
          if (res.isNew) { rr(g, -cw / 2 + 10, -chh / 2 + 10, 50, 22, 11); g.fillStyle = '#ff4f7b'; g.fill(); g.fillStyle = '#fff'; g.font = `800 13px ${T.font}`; g.fillText(LB.newBadge, -cw / 2 + 35, -chh / 2 + 22); }
          g.restore();
        }
        if (S.cardsShown >= n && t > 14 + n * 7 + 16) { const bx = W / 2 - 110, by = 652; rr(g, bx, by, 220, 48, 24); const bg2 = g.createLinearGradient(0, by, 0, by + 48); bg2.addColorStop(0, '#8fb4ff'); bg2.addColorStop(0.5, '#4a72e8'); bg2.addColorStop(1, '#2a3fae'); g.shadowColor = 'rgba(90,140,255,.6)'; g.shadowBlur = 18; g.fillStyle = bg2; g.fill(); g.shadowBlur = 0; g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); rr(g, bx + 4, by + 4, 212, 19, 12); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); g.fillStyle = '#fff'; g.font = `700 20px ${T.font}`; g.fillText(LB.ok, W / 2, by + 25); }
        g.restore();
      }
    }
    function pointer(x, y) {     // タップ。使ったら true
      if (S.phase === 'reveal') { if (x >= SKIP.x && x <= SKIP.x + SKIP.w && y >= SKIP.y && y <= SKIP.y + SKIP.h) skip(); else next(); return true; }
      if (S.phase === 'summary') { next(); return true; }
      return false;
    }

    return { play, update, render, drawOverlay, pointer, skip, next, setArt, tuning: T, sfx, labels: LB,
      artReady: () => pendingArt === 0, busy: () => S.phase !== 'idle', phase: () => S.phase, beat: () => (S.phase === 'reveal' && S.beats[S.bi] ? S.beats[S.bi].n : S.phase),
      current: () => S.cur, index: () => S.idx, setBeauty: v => { S.beauty = !!v; }, state: S, renderer, scene, camera,
      dispose: () => { renderer.dispose(); [rtScene, rtRefl].concat(rtB.flat()).forEach(t => t.dispose()); } };
  }

  const api = { create, sfx, DEFAULTS, LABELS, RARITIES: RAR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GachaReveal = api;
})(typeof window !== 'undefined' ? window : globalThis);
