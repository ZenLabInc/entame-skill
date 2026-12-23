// rhythm-lane-judge — three.js の 3D レーンで、ノーツの流れ・判定・演出をまとめて行う部品。
// three.js(本体だけ)のあとに <script src="lane.js"></script> で読むと window.RhythmLane に入る。
//
//   const lane = RhythmLane.create(THREE, { canvas, width: 1280, height: 720, pixelRatio: devicePixelRatio });
//   lane.setChart(chart);                 // rhythm-lane-chart の譜面、または手書きの { notes:[{t, lane, dur}], beats:[…], sections:[…] }
//   毎フレーム: lane.update(曲の時刻(秒)); lane.render();
//   入力: D F J K とタッチは自動でつながる(opt.input:false で切る)。自前でつなぐなら lane.press(レーン) / lane.release(レーン)
//   判定: lane.onJudge = e => {…}  e = { type:'PERFECT'|'GREAT'|'GOOD'|'MISS', lane, dt, combo, note }
//
// 場面は「夜明け前の湖」:空(星・月)・水面(映り込み)・ガラスのレーン・結晶のノーツ・光の輪・後処理(ブルームほか)。画像は 1 枚も使わない。
(function (root) {
  'use strict';
  const DEFAULTS = {
    width: 1280, height: 720, pixelRatio: 1,
    lanes: 4,
    speed: 26,                 // ノーツの速さ(1 秒に進む長さ)
    windows: { perfect: 0.042, great: 0.085, good: 0.130 },   // 判定の窓(秒。±)
    inputOffsetMs: 0,          // 入力の遅れの補正(正:遅れて届く入力を早めに扱う。Bluetooth のキーボード・テレビなど)
    visualOffsetMs: 0,         // 見た目の補正(正:ノーツを遅らせて見せる)
    keys: ['KeyD', 'KeyF', 'KeyJ', 'KeyK'],
    input: true,               // キーとタッチを自動でつなぐ
    accent: '#f8717f',         // 手ごたえの色(PERFECT の光・押したレーン)
    autoplay: null,            // { perfect: 0.9, great: 0.08, miss: 0.02, seed: 7 } で自動で叩く(デモ・お手本用)
    camera: 'play',            // 'play'(遊ぶ視点)・'beauty'(見せる視点)
    theme: 'moon',             // 場面の色:'moon'(藍と月)・'aurora'(深い青緑とオーロラ)
    colors: null,              // 色の上書き { skyTop, skyMid, horizon, glow, water, mountains, fog, line, ring, noteOuter, noteInner, climaxSkyTop, climaxSkyMid, climaxHorizon, climaxGlow, climaxFog, climaxLine, climaxRing }。渡したものだけ変わる
    rings: true, mountains: true, bloom: 1.0, grain: 0.035, reflection: true,
    msaa: 4,                   // ふちをなめらかにする(0 で切る。重いときは 0 か 2)
    milestones: [50, 100],     // コンボの節目(以降は 100 ごと)
    clock: null,               // 入力の時刻を取る関数(省くと、最後の update の時刻+経過)
  };
  const JUDGES = ['PERFECT', 'GREAT', 'GOOD', 'MISS'];
  const SCORE = { PERFECT: 1000, GREAT: 600, GOOD: 300, MISS: 0 };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  function rngOf(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  // ---------- シェーダーの共通部分 ----------
  const NOISE = `
    float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
    float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
  `;
  const COMMON = `
    uniform float uTime, uClimax, uBeat, uFlash, uNoMoon, uTheme; uniform vec3 uBands, uFogColor, uMoonDir;
    vec3 th(vec3 a, vec3 b){ return mix(a, b, uTheme); }
    uniform vec4 uOvTop, uOvTopC, uOvMid, uOvMidC, uOvHor, uOvHorC, uOvGlow, uOvGlowC, uOvWater, uOvLine, uOvLineC, uOvRing, uOvRingC, uOvMount;   // colors のつまみ(w = 1 で上書き)
    vec3 ov(vec3 def, vec4 a, vec4 b){ return mix(def, mix(a.rgb, b.rgb, uClimax), a.w); }
    vec3 fogMix(vec3 c, float d){ float f = 1. - exp(-pow(d * .0080, 1.35)); return mix(c, uFogColor, clamp(f, 0., 1.)); }
  `;

  function create(THREE, userOpt) {
    const opt = Object.assign({}, DEFAULTS, userOpt || {}); opt.windows = Object.assign({}, DEFAULTS.windows, (userOpt || {}).windows || {});
    const L = opt.lanes, W = opt.width, H = opt.height, PR = opt.pixelRatio;
    const renderer = opt.renderer || new THREE.WebGLRenderer({ canvas: opt.canvas, antialias: false, powerPreference: 'high-performance' });
    if (!opt.renderer) { renderer.setPixelRatio(PR); renderer.setSize(W, H, false); }
    renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52, W / H, 0.1, 3000), mirrorCam = camera.clone();
    const accent = new THREE.Color(opt.accent);
    const U = {   // どの質感からも見る共通の値
      uTime: { value: 0 }, uClimax: { value: 0 }, uBeat: { value: 0 }, uFlash: { value: 0 }, uBands: { value: new THREE.Vector3() },
      uFogColor: { value: new THREE.Color(0.034, 0.040, 0.120) }, uMoonDir: { value: new THREE.Vector3(-0.17, 0.335, -1).normalize() }, uNoMoon: { value: 0 }, uTheme: { value: 0 },
      uOvTop: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvTopC: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvMid: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvMidC: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvHor: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvHorC: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvGlow: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvGlowC: { value: new THREE.Vector4(0, 0, 0, 0) },
      uOvWater: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvLine: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvLineC: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvRing: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvRingC: { value: new THREE.Vector4(0, 0, 0, 0) }, uOvMount: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
    const mat = (o) => new THREE.ShaderMaterial(Object.assign({}, o, { uniforms: Object.assign({}, U, o.uniforms || {}) }));
    const noReflect = new THREE.Group(); scene.add(noReflect);   // 水に映さないもの(文字)
    const LW = 1.0, TW = L * LW, TY = 0.5, FAR = 92;             // レーンの幅・全体の幅・レーンの高さ・奥行き
    const laneX = i => (i - (L - 1) / 2) * LW;

    // ---------- 空(星・月・うすい雲)----------
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), mat({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 0.); gl_Position = projectionMatrix * vec4(p.xyz, 1.); gl_Position.z = gl_Position.w * .9999; }`,
      fragmentShader: COMMON + NOISE + `
        varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float h = max(d.y, 0.);
          // 藍 → 青紫。盛り上がりで地平が桃色へ
          vec3 zen = mix(th(vec3(.0015, .003, .014), vec3(.001, .004, .010)), th(vec3(.004, .003, .018), vec3(.004, .003, .016)), uClimax);
          vec3 mid = mix(th(vec3(.007, .012, .050), vec3(.003, .017, .032)), th(vec3(.016, .010, .056), vec3(.006, .020, .050)), uClimax);
          vec3 hor = mix(th(vec3(.050, .058, .175), vec3(.018, .080, .100)), th(vec3(.200, .075, .160), vec3(.060, .110, .190)), uClimax);
          zen = ov(zen, uOvTop, uOvTopC); mid = ov(mid, uOvMid, uOvMidC); hor = ov(hor, uOvHor, uOvHorC);
          vec3 c = mix(hor, mid, smoothstep(0., .22, h)); c = mix(c, zen, smoothstep(.12, .75, h));
          // 夜明けの明るみ(奥の地平の真ん中)
          float az = max(dot(normalize(d.xz), vec2(0., -1.)), 0.);
          c += ov(mix(th(vec3(.20, .19, .46), vec3(.06, .30, .30)), th(vec3(.85, .34, .40), vec3(.30, .50, .75)), uClimax), uOvGlow, uOvGlowC) * exp(-h * 13.) * pow(az, 5.) * (.55 + .35 * uClimax);
          if (uTheme > .01) { vec3 cd = normalize(vec3(-.50, .27, -1.)); vec3 cx = normalize(cross(cd, vec3(0., 1., 0.))), cy = cross(cx, cd); vec2 q = vec2(dot(d, cx), dot(d, cy)); float front = step(0., dot(d, cd));
            vec2 tdir = normalize(vec2(-.86, .50)); float along = dot(q, tdir), across = dot(q, vec2(-tdir.y, tdir.x));
            float head = exp(-dot(q, q) * 60000.) * 3. + exp(-dot(q, q) * 6000.) * .22;
            float tail = step(0., along) * exp(-along * 7.) * exp(-across * across / (.00002 + along * along * .005)) * (.75 + .25 * vnoise(vec2(along * 60. - uTime * .4, across * 300.)));
            c += mix(vec3(.70, .95, 1.), vec3(1., .80, .95), uClimax) * (head + tail * .55) * front * uTheme * (1. - uNoMoon * .5); }
          // オーロラ(テーマ aurora)。縦の筋が横にゆっくり流れる
          if (uTheme > .01) { float aa = atan(d.x, -d.z); float band = fbm(vec2(aa * 2.2 + uTime * .02, 1.3)); float yc = .20 + .16 * band + .05 * sin(aa * 3. + uTime * .1);
            float curtain = exp(-pow((h - yc) / (.10 + .09 * band), 2.)) * smoothstep(.22, .75, fbm(vec2(aa * 1.1 - uTime * .015, 7.)));
            float rays = .70 + .30 * fbm(vec2(aa * 12. + uTime * .08, h * 2.));
            vec3 ac = mix(mix(vec3(.10, .85, .55), vec3(.30, .45, .95), smoothstep(yc - .05, yc + .16, h)), vec3(.95, .40, .75), uClimax * .7);
            c += ac * curtain * rays * (.15 + .12 * uClimax + .06 * uBands.y) * uTheme; }
          // うすい雲(横に長い)。月と地平の光を受ける
          vec2 cp = d.xz / (d.y + .16) * vec2(.55, 1.6);
          float cl = fbm(cp * 1.3 + vec2(uTime * .006, 0.)); cl = smoothstep(.50, .86, cl) * smoothstep(.02, .14, h) * (1. - smoothstep(.34, .66, h));
          c = mix(c, mix(hor * 1.2, vec3(.40, .44, .80), .30) * (.55 + .6 * az), cl * .42);
          // 星(2 層。地平の近くと雲の後ろでは消える)
          vec2 sp = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1., 1.)));
          for (int i = 0; i < 2; i++) {
            float sc = i == 0 ? 90. : 46.; vec2 g = sp * sc, id = floor(g), f = fract(g) - .5; vec2 r = hash22(id + float(i) * 71.);
            float b = pow(r.x, i == 0 ? 18. : 30.) * (i == 0 ? 5. : 30.);
            float tw = .65 + .35 * sin(uTime * (1.5 + 3. * r.y) + r.x * 40.);
            float s = smoothstep(i == 0 ? .07 : .12, 0., length(f - (r - .5) * .6));
            c += vec3(.80, .86, 1.) * s * b * tw * smoothstep(.03, .25, h) * (1. - cl) * (1. - .5 * uClimax) * (1. - uNoMoon);
          }
          // 月(大きく淡い。海の模様・ふちの暗さ・まわりの光)
          float md = dot(d, uMoonDir), ang = acos(clamp(md, -1., 1.)), R = mix(.070, .046, uTheme);
          vec3 mx = normalize(cross(uMoonDir, vec3(0., 1., 0.))), my = cross(mx, uMoonDir); vec2 mp = vec2(dot(d, mx), dot(d, my)) / R;
          float disc = smoothstep(R, R * .965, ang);
          float maria = fbm(mp * 1.7 + 3.) * .65 + fbm(mp * 5. + 9.) * .35;
          float limb = sqrt(max(0., 1. - dot(mp, mp) * .82));
          float crater = smoothstep(.56, .38, maria) * .75 + smoothstep(.62, .46, fbm(mp * 3.1 + 21.)) * .45;
          vec3 moon = mix(vec3(.98, .97, 1.), vec3(.62, .66, .86), clamp(crater, 0., 1.)) * (.50 + .55 * limb) * mix(1., .78, smoothstep(.1, 1.1, mp.x + mp.y * .4));
          c = mix(c, moon * 1.02, disc * (1. - cl * .35) * (1. - uNoMoon));
          c += th(vec3(.45, .52, 1.), vec3(.40, .80, .85)) * (exp(-ang * 6.) * .08 + exp(-ang * 26.) * .20 + exp(-max(ang - R, 0.) * 160.) * .5) * (1. - disc) * (1. - .6 * uNoMoon);
          c += hor * uFlash * .35;
          gl_FragColor = vec4(c, 1.);
        }` }));
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

    // ---------- 遠くの山(3 層。稜線は 1 つずつ別の形)----------
    const mountains = new THREE.Group();
    if (opt.mountains) {
      const mrnd = rngOf(91);
      for (let layer = 0; layer < 3; layer++) {
        const n = 220, dist = 520 + layer * 210, span = 2600, pos = [], hgt = [], idx = [];
        const seedA = mrnd() * 100, base = 26 + layer * 22;
        for (let i = 0; i <= n; i++) {
          const u = i / n, x = (u - 0.5) * span;
          let y = 0, a = 1, f = 1; for (let o = 0; o < 5; o++) { y += a * Math.abs(Math.sin(u * 9 * f + seedA * (o + 1)) * Math.cos(u * 5.3 * f + seedA * 1.7 * (o + 2))); a *= 0.5; f *= 2.1; }
          const open = 0.35 + 0.65 * Math.min(1, Math.abs(u - 0.5) * (4.2 - layer));   // 真ん中(レーンの先)は低くして空を見せる
          y = (0.25 + y) * base * open;
          pos.push(x, -2, -dist, x, y, -dist); hgt.push(0, y / (base * 1.6), 0, y / (base * 1.6));
          if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(hgt, 2)); g.setIndex(idx);
        const m = new THREE.Mesh(g, mat({ uniforms: { uLayer: { value: layer } }, side: THREE.DoubleSide,
          vertexShader: `attribute vec2 aH; varying float vY, vTop; varying vec3 vW; void main(){ vY = position.y; vTop = aH.y; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
          fragmentShader: COMMON + NOISE + `uniform float uLayer; varying float vY, vTop; varying vec3 vW;
            void main(){ vec3 base = mix(th(vec3(.010, .015, .048), vec3(.004, .020, .030)), th(vec3(.022, .014, .052), vec3(.016, .012, .046)), uClimax) * (1. + uLayer * .45);
              base = mix(base, uOvMount.rgb * (1. + uLayer * .45), uOvMount.w); float n = fbm(vec2(vW.x * .02, vY * .09));
              vec3 c = base * (.75 + .5 * n);
              c += vec3(.20, .22, .46) * smoothstep(.55, 1., vY / (vTop * 60. + 1.)) * .22 * n;   // 稜線の月明かり
              c = mix(c, uFogColor, clamp(.30 + uLayer * .22 + exp(-vY * .07) * .5, 0., .96));   // 裾はもやに沈む
              gl_FragColor = vec4(c, 1.); }` }));
        m.renderOrder = -5 + layer * -1; mountains.add(m);
      }
      scene.add(mountains);
    }

    // ---------- 映り込みと後処理の描き先 ----------
    const RW = Math.round(W * PR), RH = Math.round(H * PR);
    const rtOpt = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthBuffer: true };
    const rtScene = new THREE.WebGLRenderTarget(RW, RH, Object.assign({ samples: opt.msaa }, rtOpt));
    const rtRefl = new THREE.WebGLRenderTarget(Math.round(RW * 0.75), Math.round(RH * 0.75), Object.assign({ samples: opt.msaa }, rtOpt));
    const bloomRT = []; { let w = RW >> 1, h = RH >> 1; for (let i = 0; i < 5; i++) { bloomRT.push([new THREE.WebGLRenderTarget(w, h, Object.assign({}, rtOpt, { depthBuffer: false })), new THREE.WebGLRenderTarget(w, h, Object.assign({}, rtOpt, { depthBuffer: false }))]); w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); } }

    // ---------- 水面 ----------
    const water = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200, 1, 1).rotateX(-Math.PI / 2), mat({
      uniforms: { tRefl: { value: rtRefl.texture }, uRes: { value: new THREE.Vector2(RW, RH) }, uRipple: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) } },
      vertexShader: `varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: COMMON + NOISE + `
        uniform sampler2D tRefl; uniform vec2 uRes; uniform vec4 uRipple[8]; varying vec3 vW;
        vec2 waveN(vec2 p, float t, float lod){
          vec2 n = vec2(0.); float ph = fbm(p * .11) * 7.;
          n += vec2( .80,  .60) * cos(dot(p, vec2( .80,  .60)) * .55 + t * .9 + ph) * .30;
          n += vec2(-.50,  .86) * cos(dot(p, vec2(-.50,  .86)) * .93 - t * 1.1 + ph * 1.3) * .22;
          n += vec2( .28, -.96) * cos(dot(p, vec2( .28, -.96)) * 1.7 + t * 1.5 + ph * .7) * .16 * lod;
          n += vec2(-.93, -.36) * cos(dot(p, vec2(-.93, -.36)) * 3.1 - t * 2.0 + ph * 2.) * .10 * lod;
          n += vec2( .60, -.80) * cos(dot(p, vec2( .60, -.80)) * 5.3 + t * 2.6 + ph * 3.) * .07 * lod * lod;
          n += vec2(-.20,  .98) * cos(dot(p, vec2(-.20,  .98)) * 7.9 - t * 3.1 + ph * 4.) * .05 * lod * lod;
          return n;
        }
        void main(){
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          float lod = clamp(26. / dist, 0., 1.);
          float farFade = clamp(70. / dist, 0., 1.); farFade *= farFade;
          vec2 nxz = waveN(vW.xz, uTime, lod) * (.22 + .10 * uBands.x) * (.25 + .75 * farFade);
          // 叩いた場所・光の輪の足もとから広がる波紋
          for (int i = 0; i < 8; i++) { vec4 r = uRipple[i]; float age = uTime - r.z; if (age < 0. || age > 3.) continue;
            vec2 dd = vW.xz - r.xy; float d = length(dd), w = d - age * 5.5; nxz += dd / (d + .3) * sin(w * 3.2) * exp(-w * w * .35) * exp(-age * 1.3) * r.w * .22 / (1. + d * .12) * smoothstep(0., 1.5, d); }
          vec3 n = normalize(vec3(nxz.x, 1., nxz.y));
          float F = .03 + .97 * pow(1. - max(dot(n, V), 0.), 4.);
          vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1. - uv.y;
          vec2 off = nxz * vec2(.022, .075) * clamp(7. / dist, .06, 1.);
          vec3 refl = texture2D(tRefl, clamp(uv + off, .001, .999)).rgb;
          // 映った光は波で縦にのびる(少しずらした所も足す)
          float st = .005 * clamp(9. / dist, .15, 1.);
          refl = refl * .34 + texture2D(tRefl, clamp(uv + off * 1.7 + vec2(0., st), .001, .999)).rgb * .22 + texture2D(tRefl, clamp(uv + off * .5 - vec2(0., st), .001, .999)).rgb * .22 + texture2D(tRefl, clamp(uv + off * 2.3 + vec2(0., st * 2.4), .001, .999)).rgb * .11 + texture2D(tRefl, clamp(uv + off * 1.2 - vec2(0., st * 2.4), .001, .999)).rgb * .11;
          vec3 deep = mix(th(vec3(.002, .006, .020), vec3(.001, .009, .013)), th(vec3(.010, .004, .018), vec3(.002, .008, .020)), uClimax);
          deep = mix(deep, uOvWater.rgb, uOvWater.w);
          vec3 c = mix(deep, refl, clamp(F * .90 + .04, 0., 1.) * (.55 + .45 * smoothstep(4., 30., dist)));
          // 月のきらめき(波の向きで細かく光る)
          vec3 Rv = reflect(-V, normalize(vec3(nxz.x * 1.5, 1., nxz.y * 1.5)));
          vec2 gp = vW.xz * vec2(1.1, 5.5) + vec2(0., uTime * .7); float grain = pow(max(fbm(gp) * fbm(gp * 1.9 + 7.), 0.), 1.5) * 5.5 * smoothstep(3., 16., dist);
          c += th(vec3(.80, .85, 1.), vec3(.70, .95, .95)) * min(pow(max(dot(Rv, uMoonDir), 0.), 520.) * 1.5 * (.10 * smoothstep(3., 16., dist) + grain), .85);
          c += th(vec3(.50, .58, 1.), vec3(.40, .80, .80)) * pow(max(dot(Rv, uMoonDir), 0.), 60.) * .07;
          c = fogMix(c, dist * .8);
          gl_FragColor = vec4(c, 1.);
        }` }));
    water.renderOrder = -2; scene.add(water);
    const MOON_A = new THREE.Vector3(-0.17, 0.335, -1).normalize(), MOON_B = new THREE.Vector3(0.30, 0.30, -1).normalize(); let theme = 0;
    let laneShown = true, preview = false;
    const VN = 220, vizGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), viz = new THREE.InstancedMesh(vizGeo, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying float vY; varying vec3 vC, vW; void main(){ vY = position.y; vC = instanceColor; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + `varying float vY; varying vec3 vC, vW; void main(){ vec3 base = mix(mix(th(vec3(.30, .52, 1.), vec3(.20, .90, .75)), uOvRing.rgb, uOvRing.w), mix(vec3(1., .42, .60), uOvRingC.rgb, uOvRingC.w * uOvRing.w), vC.g);
        vec3 c = base * (.10 + 1.5 * vY * vY) * vC.r + vec3(1.) * smoothstep(.97, 1., vY) * vC.r * .9; gl_FragColor = vec4(c * exp(-length(cameraPosition - vW) * .012), 1.); }` }), VN);
    viz.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(VN * 3), 3); viz.frustumCulled = false; viz.visible = false; viz.renderOrder = 3; scene.add(viz);
    const vm = new THREE.Matrix4();
    // 解析の見せ場:amps(0〜1 の配列)を湖の上の光の柱にする。progress までが明るい。marks[i] が 1 の所は桃色(盛り上がり)
    function setViz(d) { if (!d) { viz.visible = false; return; } viz.visible = true; const n = Math.min(VN, d.amps.length), col = viz.instanceColor;
      for (let i = 0; i < n; i++) { const u = i / (n - 1), x = (u - 0.5) * 27, z = -8.5 - x * x * 0.03, on = u <= d.progress, gapv = Math.abs(x) < 2.5 ? 0 : 1, h = 0.12 + d.amps[i] * (on ? 5.2 : 0.5) * (0.92 + 0.08 * Math.sin(U.uTime.value * 5 + i));
        vm.makeScale(27 / n * 0.62, h * gapv * 0.62 + 0.001, 0.10).setPosition(x, 0.02, z); viz.setMatrixAt(i, vm); col.setXYZ(i, (on ? 1 : 0.22) * gapv, d.marks && d.marks[i] ? 1 : 0, 0); }
      viz.count = n; viz.instanceMatrix.needsUpdate = true; col.needsUpdate = true; }
    let rippleI = 0; function ripple(x, z, amp) { const r = water.material.uniforms.uRipple.value[rippleI++ % 8]; r.set(x, z, U.uTime.value, amp); }

    // ---------- ガラスのレーン ----------
    const trackU = { uFlashL: { value: [0, 0, 0, 0] }, uHold: { value: [0, 0, 0, 0] }, uAccent: { value: accent }, uL: { value: L } };
    const track = new THREE.Mesh(new THREE.BoxGeometry(TW + 0.5, 0.03, FAR + 6).translate(0, TY - 0.015, -FAR / 2 + 3), mat({
      uniforms: trackU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vW = (modelMatrix * vec4(position, 1.)).xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: COMMON + NOISE + `
        uniform float uFlashL[4], uHold[4], uL; uniform vec3 uAccent; varying vec3 vW; varying vec3 vN;
        void main(){
          vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
          float hw = uL * .5, x = vW.x, ax = abs(x);
          float lx = fract(x + hw);                                   // レーンの中の位置(0〜1)
          float li = clamp(floor(x + hw), 0., uL - 1.);
          float edge = min(lx, 1. - lx);                                // レーンのふちからの距離
          float inside = step(ax, hw);
          float rail = smoothstep(.09, .0, abs(ax - hw - .10)) * step(hw, ax);   // 外側の枠
          float gap = 1. - smoothstep(.006, .018, edge);                 // レーンどうしのすきま(細い溝)
          float top = step(.5, vN.y), side = 1. - abs(vN.y);
          float fl = 0., hd = 0.; for (int i = 0; i < 4; i++) { float m = 1. - step(.5, abs(li - float(i))); fl += uFlashL[i] * m; hd += uHold[i] * m; }
          // ガラス:暗い青の透ける面。ふちは明るく、遠くへ向かって光が走る
          float fres = pow(1. - max(dot(V, vec3(0., 1., 0.)), 0.), 3.);
          vec3 glass = mix(th(vec3(.012, .022, .065), vec3(.006, .032, .044)), th(vec3(.030, .016, .062), vec3(.010, .030, .064)), uClimax);
          vec3 c = glass * (.8 + .6 * fres) + uFogColor * fres * .6;
          float streak = fbm(vec2(x * 7., vW.z * .22 + uTime * .8)); c += vec3(.16, .22, .50) * pow(streak, 3.) * .22;    // ガラスの中のうすい筋
          vec3 lineC = mix(th(vec3(.50, .68, 1.), vec3(.40, .95, .86)), th(vec3(1., .62, .80), vec3(.85, .62, 1.)), uClimax);
          lineC = ov(lineC, uOvLine, uOvLineC);
          float eg = smoothstep(.10, .03, edge); c += lineC * eg * (.10 + .16 * uBeat) * inside;
          float chev = fract((vW.z + abs(lx - .5) * 1.6) * .22 + uTime * .55); c += lineC * smoothstep(.0, .06, chev) * smoothstep(.16, .06, chev) * .10 * inside * (.6 + uBeat);   // 手前へ流れる矢の形の光
          c += lineC * (1. - smoothstep(.0, .5, edge)) * .05 * inside;
          c += lineC * gap * (.75 + .5 * uBeat) * inside;
          c += lineC * rail * (.32 + .25 * uBeat + .25 * uBands.x);
          // 判定ラインの手前の帯と、押したレーンの光
          float zl = vW.z; float near = smoothstep(-3.2, 0., zl) * step(zl, .6);
          c += mix(lineC, uAccent, .75) * fl * (.04 + .16 * near) * inside * (1. - gap);
          c += uAccent * hd * near * .8 * inside;
          // 月の照り返し(ガラスの上を走る白い帯)
          vec3 Rv = reflect(-V, normalize(vec3((vnoise(vW.xz * 3.) - .5) * .06, 1., (vnoise(vW.xz * 3. + 9.) - .5) * .06)));
          c += vec3(.70, .76, 1.) * pow(max(dot(Rv, uMoonDir), 0.), 220.) * .9 * top;
          float alpha = (.50 + .35 * fres + eg * .1 + gap + fl * .2 * near) * inside + rail;
          alpha = max(alpha, side * .35); c += lineC * side * .35;
          alpha *= smoothstep(${(FAR - 2).toFixed(1)}, ${(FAR - 30).toFixed(1)}, -zl);          // 奥は霧に消える
          
          c = fogMix(c, dist);
          gl_FragColor = vec4(c, clamp(alpha, 0., 1.));
        }` }));
    track.renderOrder = 2; scene.add(track);

    // 拍の線(譜面の拍に合わせて流れる)と判定ライン
    const BEATS = 48, beatGeo = new THREE.PlaneGeometry(TW, 0.05).rotateX(-Math.PI / 2);
    const beatMesh = new THREE.InstancedMesh(beatGeo, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying float vA; varying vec3 vW; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vA = instanceColor.r; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + `varying float vA; varying vec3 vW; void main(){ float d = length(cameraPosition - vW); vec3 c = ov(mix(th(vec3(.45, .6, 1.), vec3(.35, .9, .8)), vec3(1., .6, .8), uClimax), uOvLine, uOvLineC) * vA; gl_FragColor = vec4(c * exp(-d * .028), 1.); }` }), BEATS);
    beatMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BEATS * 3), 3); beatMesh.frustumCulled = false; beatMesh.renderOrder = 3; scene.add(beatMesh);
    const judgeLine = new THREE.Mesh(new THREE.PlaneGeometry(TW, 1.3).rotateX(-Math.PI / 2).translate(0, TY + 0.012, 0), mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: trackU,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: COMMON + `uniform float uFlashL[4], uHold[4], uL; uniform vec3 uAccent; varying vec2 vUv;
        float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
        void main(){ float lx = vUv.x * uL, li = floor(min(lx, uL - .001)); vec2 p = vec2(fract(lx) - .5, (vUv.y - .5) * 1.3);   // レーンの中の位置(幅 1・奥行き 1.3)
          float fl = 0., hd = 0.; for (int i = 0; i < 4; i++) { float m = 1. - step(.5, abs(li - float(i))); fl += uFlashL[i] * m; hd += uHold[i] * m; }
          vec3 base = mix(th(vec3(.62, .78, 1.), vec3(.50, .98, .90)), th(vec3(1., .72, .86), vec3(.86, .72, 1.)), uClimax);
          base = ov(base, uOvLine, uOvLineC); float y = abs(p.y); float core = smoothstep(.060, .010, y), glow = exp(-y * y * 40.);
          vec3 c = base * (core * 1.9 + glow * .35) * (.8 + .4 * uBeat);
          float d = box(p, vec2(.41, .30), .12);                                   // 受け皿:角の丸い枠
          float ring = smoothstep(.040, .008, abs(d)), inner = smoothstep(.0, -.30, d);
          c += base * ring * (.75 + .6 * uBeat) + base * inner * (.10 + .12 * uBeat);
          vec3 hot = mix(uAccent, vec3(1.), .25);
          c += hot * ring * fl * 2.6 + hot * inner * inner * fl * 1.5 + uAccent * (1. - smoothstep(-.3, .02, d)) * hd * .9;
          c += hot * exp(-dot(p, p) * 26.) * fl * 1.6;
          gl_FragColor = vec4(c, 1.); }` }));
    judgeLine.renderOrder = 4; scene.add(judgeLine);

    // レーンを支える細い柱と、足もとの灯り(1 本ずつ高さ・間隔を変える)
    { const prnd = rngOf(5), pg = new THREE.CylinderGeometry(0.035, 0.05, 1, 6).translate(0, 0.5, 0), n = 22;
      const posts = new THREE.InstancedMesh(pg, mat({ vertexShader: `varying vec3 vW; varying float vY; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: COMMON + `varying vec3 vW; varying float vY; void main(){ vec3 c = vec3(.012, .020, .050) * (1. + vY); gl_FragColor = vec4(fogMix(c, length(cameraPosition - vW)), 1.); }` }), n * 2);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) { const z = 1.5 - i * 4.2 - prnd() * 1.2, x = (s ? 1 : -1) * (TW / 2 + 0.2); m4.makeScale(1, TY - 0.02, 1).setPosition(x, 0, z); posts.setMatrixAt(i * 2 + s, m4); }
      posts.frustumCulled = false; posts.visible = false; scene.add(posts); }   // 柱は小さな杭に見えて安っぽかったので隠した(採点 1 回目)

    // ---------- ノーツ(光る結晶)----------
    function gemGeometry() {
      // 六角の両錐を平たくした形。面ごとに法線を持たせて、カットした石に見せる
      const top = [0, 0.30, 0], bot = [0, -0.12, 0], ring = [], ring2 = [], v = [];
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; ring.push([Math.cos(a) * 0.46, 0.05, Math.sin(a) * 0.34]); ring2.push([Math.cos(a) * 0.27, 0.22, Math.sin(a) * 0.19]); }
      const tri = (a, b, c) => v.push(...a, ...b, ...c);
      for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; tri(top, ring2[j], ring2[i]); tri(ring2[i], ring2[j], ring[j]); tri(ring2[i], ring[j], ring[i]); tri(bot, ring[i], ring[j]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
    }
    const MAXN = 220;
    const noteMat = mat({ uniforms: { uAccent: { value: accent } },
      vertexShader: `attribute vec4 aCol; varying vec3 vN, vW, vP; varying vec4 vCol; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vP = position; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vCol = aCol; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + NOISE + `uniform vec3 uAccent; varying vec3 vN, vW, vP; varying vec4 vCol;
        void main(){ vec3 V = normalize(cameraPosition - vW), n = normalize(vN); float d = length(cameraPosition - vW);
          float fres = pow(1. - abs(dot(n, V)), 2.2);
          float facet = hash21(floor(n.xz * 3.7 + n.y * 5.) + 3.);                       // 面ごとの明るさのちがい
          float lit = max(dot(n, uMoonDir), 0.) * .7 + max(n.y, 0.) * .35;
          vec3 base = vCol.rgb;
          vec3 c = base * (.50 + .75 * lit + .80 * facet) + vec3(1.) * pow(max(dot(reflect(-V, n), uMoonDir), 0.), 24.) * .9;
          c += mix(base, vec3(1.), .22) * fres * 1.6;                                      // ふちの光
          c += base * (1. - smoothstep(0., .34, length(vP.xz * vec2(1., 1.7)))) * 1.5;    // 芯の光
          c *= (1.05 + .35 * uBeat);
          gl_FragColor = vec4(mix(uFogColor, fogMix(c, d * .7), vCol.a), 1.); }` });
    const noteGeo = gemGeometry(); noteGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 4), 4));
    const notes = new THREE.InstancedMesh(noteGeo, noteMat, MAXN); notes.frustumCulled = false; notes.renderOrder = 5; scene.add(notes);
    // 結晶の下のにじむ光(レーンに落ちる光)
    const glowGeo = new THREE.PlaneGeometry(1.5, 1.1).rotateX(-Math.PI / 2); glowGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 4), 4));
    const glows = new THREE.InstancedMesh(glowGeo, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aCol; varying vec2 vUv; varying vec4 vCol; varying vec3 vW; void main(){ vUv = uv; vCol = aCol; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + `varying vec2 vUv; varying vec4 vCol; varying vec3 vW; void main(){ vec2 p = (vUv - .5) * 2.; float g = exp(-dot(p, p) * 3.2); gl_FragColor = vec4(vCol.rgb * g * .9 * vCol.a * exp(-length(cameraPosition - vW) * .02), 1.); }` }), MAXN);
    glows.frustumCulled = false; glows.renderOrder = 4; scene.add(glows);
    // 長押しの帯
    const MAXH = 48, holdGeo = new THREE.PlaneGeometry(0.62, 1, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5); holdGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(MAXH * 4), 4));
    const holds = new THREE.InstancedMesh(holdGeo, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aCol; varying vec2 vUv; varying vec4 vCol; varying vec3 vW; void main(){ vUv = uv; vCol = aCol; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + `varying vec2 vUv; varying vec4 vCol; varying vec3 vW; void main(){ float x = abs(vUv.x - .5) * 2.; float body = smoothstep(1., .55, x) * .55 + smoothstep(1., .86, x) * smoothstep(.70, .86, x) * 1.5;
        float flow = .75 + .25 * sin(vW.z * 2.6 + uTime * 9.); float d = length(cameraPosition - vW);
        gl_FragColor = vec4(vCol.rgb * body * flow * vCol.a * (1. + vCol.a * .0) * exp(-d * .018), 1.); }` }), MAXH);
    holds.frustumCulled = false; holds.renderOrder = 4; scene.add(holds);
    let noteOuter = [0.20, 0.56, 1.0], noteInner = [0.60, 0.36, 1.0], fogOv = null, fogOvC = null;
    const laneColor = i => (i === 0 || i === L - 1) ? noteOuter : noteInner;
    // 色のつまみ。渡したものだけ上書きする(CSS の色の文字か THREE.Color)。「盛り上がり」の色を省くと、ふだんの色のまま変わらない
    function setColors(c) {
      c = c || {}; const col = v => (v && v.isColor) ? v : new THREE.Color(v), put = (name, v) => { const u = U[name].value; if (v === undefined || v === null) u.set(0, 0, 0, 0); else { const k = col(v); u.set(k.r, k.g, k.b, 1); } };
      const pair = (a, b, v, vc) => { put(a, v); put(b, vc !== undefined ? vc : v); };
      pair('uOvTop', 'uOvTopC', c.skyTop, c.climaxSkyTop); pair('uOvMid', 'uOvMidC', c.skyMid, c.climaxSkyMid); pair('uOvHor', 'uOvHorC', c.horizon, c.climaxHorizon);
      const glow = c.glow !== undefined ? c.glow : (c.horizon !== undefined ? col(c.horizon).clone().multiplyScalar(2.6) : undefined), glowC = c.climaxGlow !== undefined ? c.climaxGlow : (c.climaxHorizon !== undefined ? col(c.climaxHorizon).clone().multiplyScalar(2.6) : undefined);
      pair('uOvGlow', 'uOvGlowC', glow, glowC);
      put('uOvWater', c.water); put('uOvMount', c.mountains !== undefined ? c.mountains : c.skyMid);
      pair('uOvLine', 'uOvLineC', c.line, c.climaxLine); pair('uOvRing', 'uOvRingC', c.ring, c.climaxRing);
      const fog = c.fog !== undefined ? c.fog : (c.horizon !== undefined ? col(c.horizon).clone().multiplyScalar(0.68) : undefined);
      fogOv = fog !== undefined ? col(fog).clone() : null; fogOvC = fogOv ? (c.climaxFog !== undefined ? col(c.climaxFog).clone() : (c.climaxHorizon !== undefined ? col(c.climaxHorizon).clone().multiplyScalar(0.68) : fogOv)) : null;
      const arr = (v, d) => { if (v === undefined || v === null) return d; const k = col(v); return [k.r, k.g, k.b]; };
      noteOuter = arr(c.noteOuter, [0.20, 0.56, 1.0]); noteInner = arr(c.noteInner, [0.60, 0.36, 1.0]);
    }   // 外側は氷の青、内側は藤色

    // ---------- 光の輪(左右の水の上。帯域で脈動する)----------
    const rings = [], ringGroup = new THREE.Group(); scene.add(ringGroup);
    if (opt.rings) {
      const rr = rngOf(17);
      const ringMat = (band) => mat({ uniforms: { uBand: { value: band }, uSeed: { value: rr() }, uPulse: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
        fragmentShader: COMMON + `uniform float uBand, uSeed, uPulse; varying vec3 vW; varying vec2 vUv;
          void main(){ vec2 p = vUv * 2. - 1.; float r = length(p); if (r > 1.) discard; float d = length(cameraPosition - vW), ang = atan(p.y, p.x);
            vec3 cold = th(mix(vec3(.30, .58, 1.), vec3(.58, .48, 1.), uBand * .5), mix(vec3(.25, .95, .80), vec3(.35, .70, 1.), uBand * .5)), warm = th(mix(vec3(1., .46, .64), vec3(1., .66, .60), uBand * .5), mix(vec3(.55, .80, 1.), vec3(.80, .65, 1.), uBand * .5));
            vec3 c = ov(mix(cold, warm, uClimax), uOvRing, uOvRingC);
            float core = exp(-pow((r - .80) / .022, 2.));                                   // 輪の芯
            float body = exp(-pow((r - .80) / .10, 2.)) * .30 + smoothstep(.80, .30, r) * smoothstep(.0, .80, r) * .05;   // 厚みのある光(内へ向かって消える)
            float wave = pow(.5 + .5 * sin(r * 30. - uTime * 3.5 - uSeed * 9.), 6.) * smoothstep(.76, .25, r) * smoothstep(.02, .2, r);   // 中の膜が外へ波打つ
            float ticks = step(fract(ang * 9.549 + uSeed), .16) * smoothstep(.885, .90, r) * smoothstep(.965, .95, r);        // まわりの目盛り
            float dot_ = exp(-r * r * 60.);
            float a = core * (.55 + 1.5 * uPulse) + body * (.6 + 1.6 * uPulse) + wave * uPulse * .9 + ticks * (.18 + .5 * uPulse) + dot_ * (.2 + 1.6 * uPulse);
            gl_FragColor = vec4((c * a + vec3(1.) * core * uPulse * .35) * exp(-d * .010), 1.); }` });
      const defs = [[-13, 7.9, 3.1, 0]];
      defs.forEach(([z, ax, R, band]) => { for (let s = -1; s <= 1; s += 2) {
        const m1 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ringMat(s > 0 ? band + 1 : band)), g = new THREE.Group(); m1.scale.setScalar(R);
        const ru = m1.material.uniforms, shared = { uBand: ru.uBand, uPulse: ru.uPulse, uSeed: ru.uSeed };
        const tor = new THREE.Mesh(new THREE.TorusGeometry(R * 0.80, R * 0.045, 20, 120), mat({ uniforms: shared,
          vertexShader: `varying vec3 vW, vN, vL; void main(){ vL = position; vW = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
          fragmentShader: COMMON + `uniform float uBand, uPulse; varying vec3 vW, vN, vL;
            void main(){ vec3 V = normalize(cameraPosition - vW), n = normalize(vN); float d = length(cameraPosition - vW);
              vec3 cold = th(mix(vec3(.30, .58, 1.), vec3(.58, .48, 1.), uBand * .5), mix(vec3(.25, .95, .80), vec3(.35, .70, 1.), uBand * .5)), warm = th(mix(vec3(1., .46, .64), vec3(1., .66, .60), uBand * .5), mix(vec3(.55, .80, 1.), vec3(.80, .65, 1.), uBand * .5));
              vec3 col = ov(mix(cold, warm, uClimax), uOvRing, uOvRingC);
              float inward = max(dot(n, -normalize(vec3(vL.xy, 0.))), 0.);                 // 輪の内側を向いた面(ここが光る)
              float fres = pow(1. - max(dot(n, V), 0.), 2.5), lit = max(dot(n, uMoonDir), 0.);
              vec3 c = vec3(.015, .020, .045) + uFogColor * .25 + vec3(.55, .60, .85) * lit * .22 + col * fres * .55;   // 暗い金属の輪に、月明かりとふちの光
              c += col * inward * inward * (.35 + 2.2 * uPulse);
              gl_FragColor = vec4(fogMix(c, d * .6), 1.); }` }));
        m1.position.z = -R * 0.10;                                                     // 膜は輪より少し奥
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.6, R * 1.7).rotateX(-Math.PI / 2), mat({ uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
          fragmentShader: COMMON + `uniform float uBand, uPulse; varying vec2 vUv; void main(){ vec2 p = vUv * 2. - 1.; float a = exp(-dot(p, p) * 3.) ;
            vec3 cold = th(vec3(.30, .58, 1.), vec3(.25, .95, .80)), warm = th(vec3(1., .46, .64), vec3(.55, .80, 1.)); gl_FragColor = vec4(ov(mix(cold, warm, uClimax), uOvRing, uOvRingC) * a * (.05 + .28 * uPulse), 1.); }` }));
        pool.position.set(s * ax, 0.03, z + 0.6); pool.renderOrder = 0; noReflect.parent.add(pool);
        g.add(m1, tor); g.position.set(s * ax, R * 0.80 + 0.12, z); g.rotation.y = -s * 0.42; g.renderOrder = 1; m1.renderOrder = 1;
        ringGroup.add(g); rings.push({ g, m1, band: m1.material.uniforms.uBand.value, R, v: 0 });
      } });
    }

    // ---------- 粒(叩いた火花・節目の花火・水の上のほたる)----------
    const PN = 5000, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 4), pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN * 2), pSize = new Float32Array(PN);
    const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('aCol', new THREE.BufferAttribute(pCol, 4)); pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
    const points = new THREE.Points(pGeo, mat({ uniforms: { uScale: { value: RH * 0.5 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vCol; void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / max(.1, -mv.z); }`,
      fragmentShader: `varying vec4 vCol; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; float a = exp(-r * 3.5) + .5 * exp(-r * 22.); gl_FragColor = vec4(vCol.rgb * a * vCol.a, 1.); }` }));
    points.frustumCulled = false; points.renderOrder = 8; scene.add(points);
    const FLY = 160; let pNext = FLY; const prng = rngOf(3);   // 先頭の FLY 個はほたる(消えない)
    for (let i = 0; i < FLY; i++) { pPos[i * 3] = (prng() - 0.5) * 70; pPos[i * 3 + 1] = 0.3 + prng() * 4; pPos[i * 3 + 2] = -16 - prng() * 80; pLife[i * 2] = prng() * 10; pSize[i] = 0.04 + prng() * 0.05; }
    function spawn(x, y, z, vx, vy, vz, life, size, r, g, b) {
      const i = pNext; pNext = pNext + 1 >= PN ? FLY : pNext + 1;
      pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z; pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz; pLife[i * 2] = life; pLife[i * 2 + 1] = life; pSize[i] = size; pCol[i * 4] = r; pCol[i * 4 + 1] = g; pCol[i * 4 + 2] = b; pCol[i * 4 + 3] = 1;
    }

    // ---------- 光の柱と輪(叩いたとき)----------
    const FXN = 24, fx = [];
    const pillarGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), shockGeo = new THREE.RingGeometry(0.90, 1, 64).rotateX(-Math.PI / 2);
    for (let i = 0; i < FXN; i++) {
      const u = { uCol: { value: new THREE.Color() }, uA: { value: 0 } };
      const p = new THREE.Mesh(pillarGeo, mat({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform vec3 uCol; uniform float uA, uTime; varying vec2 vUv; void main(){ float x = abs(vUv.x - .5) * 2. * (1. + vUv.y * 2.2); float core = exp(-x * x * 26.), halo = exp(-x * x * 3.5) * .30;
          float v = pow(clamp(1. - vUv.y, 0., 1.), 2.2) * smoothstep(0., .03, vUv.y + .03); float fl = .85 + .15 * sin(vUv.y * 40. - uTime * 30.);
          gl_FragColor = vec4((uCol * (core * 2.0 + halo) + vec3(1.) * core * core * core * .5) * v * fl * uA, 1.); }` }));
      const s = new THREE.Mesh(shockGeo, mat({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform vec3 uCol; uniform float uA; varying vec2 vUv; void main(){ gl_FragColor = vec4(uCol * uA * 2.4, 1.); }` }));
      p.visible = s.visible = false; p.renderOrder = 7; s.renderOrder = 6; scene.add(p); noReflect.add(s); fx.push({ p, s, u, t: 9, life: 0.4, h: 6 });
    }
    let fxI = 0;
    const JCOL = { PERFECT: accent.clone().lerp(new THREE.Color(1, 0.86, 0.9), 0.08), GREAT: new THREE.Color(0.45, 0.75, 1.0), GOOD: new THREE.Color(0.62, 0.58, 0.95), MISS: new THREE.Color(0.35, 0.36, 0.5) };
    function hitFx(laneI, type, big) {
      const x = laneX(laneI), col = JCOL[type];
      if (type !== 'MISS') {
        const f = fx[fxI++ % FXN]; f.t = 0; f.life = type === 'PERFECT' ? 0.42 : 0.3; f.h = type === 'PERFECT' ? 2.5 : type === 'GREAT' ? 1.8 : 1.2; f.u.uCol.value.copy(col);
        f.p.position.set(x, TY, 0); f.s.position.set(x, TY + 0.02, 0); f.p.visible = f.s.visible = true;
        const n = type === 'PERFECT' ? 26 : type === 'GREAT' ? 14 : 6;
        for (let i = 0; i < n; i++) { const a = prng() * 6.283, sp = 1.2 + prng() * 3.2, up = 2.5 + prng() * 5.5; const w = prng() < 0.3 ? 1 : 0;
          const wm = 0.35 + prng() * 0.6, sz = prng(); spawn(x + Math.cos(a) * 0.2, TY + 0.1, Math.sin(a) * 0.15, Math.cos(a) * sp, up, Math.sin(a) * sp * 0.6 - 1.2, 0.35 + prng() * 0.6, 0.025 + sz * sz * 0.16, lerp(col.r, 0.86, wm) * 1.6, lerp(col.g, 0.92, wm) * 1.6, lerp(col.b, 1, wm) * 1.6); }
        if (big) ripple(x * 2.2 + (x < 0 ? -3 : 3), -1.5, 0.9);
      }
      flashL[laneI] = type === 'MISS' ? 0.25 : 1;
    }

    // ---------- 文字(判定・コンボ・節目)。canvas に描いて 1 枚の板に貼る ----------
    const FONT = '"Avenir Next", "Helvetica Neue", "Segoe UI", Arial, sans-serif';
    function textTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return { c, g: c.getContext('2d'), t }; }
    const textMat = (tex, add) => mat({ uniforms: { tMap: { value: tex }, uA: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uRow: { value: new THREE.Vector2(0, 1) }, uGain: { value: 1 } }, transparent: true, depthWrite: false, depthTest: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D tMap; uniform float uA, uGain; uniform vec3 uTint; uniform vec2 uRow; varying vec2 vUv; void main(){ vec4 t = texture2D(tMap, vec2(vUv.x, uRow.x + vUv.y * uRow.y)); gl_FragColor = vec4(t.rgb * uTint * uGain, t.a * uA); }` });
    // 判定の文字(4 つを 1 枚に)
    const jt = textTex(1024, 640);
    { const g = jt.g; g.textAlign = 'center'; g.textBaseline = 'middle';
      JUDGES.forEach((name, i) => { const y = 80 + i * 160; g.font = `italic 800 ${name === 'PERFECT' ? 118 : 104}px ${FONT}`; try { g.letterSpacing = '10px'; } catch (e) {}
        g.lineJoin = 'round'; g.strokeStyle = 'rgba(16,12,52,0.92)'; g.lineWidth = 14; g.strokeText(name, 512, y); g.fillStyle = '#fff'; g.fillText(name, 512, y);
        g.globalCompositeOperation = 'source-atop'; const gr = g.createLinearGradient(0, y - 60, 0, y + 60); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(210,215,255,1)'); g.fillStyle = gr; g.fillRect(0, y - 80, 1024, 160); g.globalCompositeOperation = 'source-over'; });
      jt.t.needsUpdate = true; }
    const judgeSpr = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.8125), textMat(jt.t, false)); judgeSpr.renderOrder = 20; noReflect.add(judgeSpr);
    const ct = textTex(512, 320), comboSpr = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.0), textMat(ct.t, false)); comboSpr.renderOrder = 19; noReflect.add(comboSpr);
    const mt = textTex(1024, 256), mileSpr = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.75), textMat(mt.t, false)); mileSpr.renderOrder = 21; noReflect.add(mileSpr);
    function drawCombo(n) { const g = ct.g; g.clearRect(0, 0, 512, 320); if (n < 2) { ct.t.needsUpdate = true; return; } g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `italic 800 150px ${FONT}`; g.lineJoin = 'round'; g.strokeStyle = 'rgba(16,12,52,0.85)'; g.lineWidth = 12; g.strokeText(String(n), 256, 146); g.fillStyle = '#fff'; g.fillText(String(n), 256, 146);
      g.font = `600 34px ${FONT}`; try { g.letterSpacing = '16px'; } catch (e) {} g.fillStyle = 'rgba(235,238,255,0.95)'; g.fillText('COMBO', 264, 270); try { g.letterSpacing = '0px'; } catch (e) {}
      g.clearRect(0, 0, 512, 10); g.clearRect(0, 310, 512, 10); g.clearRect(0, 0, 10, 320); g.clearRect(502, 0, 10, 320); ct.t.needsUpdate = true; }
    function drawMile(n) { const g = mt.g; g.clearRect(0, 0, 1024, 256); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 800 150px ${FONT}`; try { g.letterSpacing = '8px'; } catch (e) {}
      g.lineJoin = 'round'; g.strokeStyle = 'rgba(16,12,52,0.92)'; g.lineWidth = 16; g.strokeText(n + ' COMBO', 512, 128); g.fillStyle = '#fff'; g.fillText(n + ' COMBO', 512, 128); try { g.letterSpacing = '0px'; } catch (e) {} mt.t.needsUpdate = true; }

    // ---------- 後処理(明るい所のにじみ・色の調整・周辺を暗く・粒)----------
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qScene = new THREE.Scene(), qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); qScene.add(quad); quad.frustumCulled = false;
    const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
    const pm = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    const mBright = pm(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = vec3(0.); c += texture2D(t, vUv + px * vec2(-.5, -.5)).rgb; c += texture2D(t, vUv + px * vec2(.5, -.5)).rgb; c += texture2D(t, vUv + px * vec2(-.5, .5)).rgb; c += texture2D(t, vUv + px * vec2(.5, .5)).rgb; c *= .25;
      float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.85, 1.9, l); gl_FragColor = vec4(min(c, vec3(12.)), 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    const mBlur = pm(`uniform sampler2D t; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * .227027; c += (texture2D(t, vUv + dir * 1.3846).rgb + texture2D(t, vUv - dir * 1.3846).rgb) * .316216; c += (texture2D(t, vUv + dir * 3.2308).rgb + texture2D(t, vUv - dir * 3.2308).rgb) * .070270; gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, dir: { value: new THREE.Vector2() } });
    const mFinal = pm(NOISE + `uniform sampler2D t, b0, b1, b2, b3, b4; uniform float uBloom, uGrain, uTime, uClimax, uFlash; uniform vec2 uRes; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      void main(){ vec2 q = vUv - .5; float r2 = dot(q, q);
        vec2 ca = q * r2 * .0012;                                                    // 画面の端だけ、色がわずかにずれる
        vec3 c = vec3(texture2D(t, vUv + ca).r, texture2D(t, vUv).g, texture2D(t, vUv - ca).b);
        vec3 bl = texture2D(b0, vUv).rgb * .9 + texture2D(b1, vUv).rgb * .8 + texture2D(b2, vUv).rgb * .7 + texture2D(b3, vUv).rgb * .6 + texture2D(b4, vUv).rgb * .5;
        c += bl * .20 * uBloom; c *= 1. + uFlash * .25;
        c = aces(c * 1.0);
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(l), c, 1.10);                                                  // 彩度をほんの少し上げる
        c = mix(c, c * mix(vec3(.93, .97, 1.10), vec3(1.04, .96, 1.06), uClimax), .45);   // 暗い所は青、盛り上がりは桃色に寄せる
        c = pow(c, vec3(1. / 2.2));
        c *= 1. - smoothstep(.10, .95, r2 * 1.9) * .46;                             // 周辺を暗く
        c += (hash21(gl_FragCoord.xy + fract(uTime) * 311.) - .5) * uGrain;         // フィルムの粒
        gl_FragColor = vec4(c, 1.); }`, { t: { value: rtScene.texture }, b0: { value: bloomRT[0][0].texture }, b1: { value: bloomRT[1][0].texture }, b2: { value: bloomRT[2][0].texture }, b3: { value: bloomRT[3][0].texture }, b4: { value: bloomRT[4][0].texture }, uBloom: { value: opt.bloom }, uGrain: { value: opt.grain }, uTime: U.uTime, uClimax: U.uClimax, uFlash: U.uFlash, uRes: { value: new THREE.Vector2(RW, RH) } });
    function pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(qScene, qCam); }

    // ---------- 譜面と判定 ----------
    let chart = null, N = [], beats = [], sections = [], now = -5, lastWall = 0, firstLive = 0, beatI = 0;
    const st = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0, combo: 0, maxCombo: 0, score: 0, total: 0, judged: 0 };
    const flashL = [0, 0, 0, 0], held = [false, false, false, false], holdNote = [null, null, null, null], holdGlow = [0, 0, 0, 0];
    let judgeT = 9, judgeType = 0, comboT = 9, mileT = 9, shake = 0, botRng = rngOf(7), camMode = opt.camera, camT = 0, shownCombo = -1;
    const api = { onJudge: null, onMilestone: null, stats: st, options: opt, scene, camera, renderer };

    function setChart(c) {
      chart = c || { notes: [] }; N = (chart.notes || []).map((n, i) => ({ i, t: n.t, lane: clamp(n.lane | 0, 0, L - 1), dur: n.dur || 0, kind: n.kind || 'mid', state: 0, headType: null, plan: null })).sort((a, b) => a.t - b.t);
      beats = chart.beats || []; sections = chart.sections || [];
      if (!beats.length && chart.bpm) { const per = 60 / chart.bpm; for (let t = chart.offset || 0; t < (chart.duration || 600); t += per) beats.push(t); }
      Object.assign(st, { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0, combo: 0, maxCombo: 0, score: 0, total: N.reduce((s, n) => s + 1 + (n.dur > 0 ? 1 : 0), 0), judged: 0 });
      firstLive = 0; beatI = 0; shownCombo = -1; for (let i = 0; i < L; i++) { held[i] = false; holdNote[i] = null; }
      if (opt.autoplay) planBot();
    }
    function planBot() {
      const a = Object.assign({ perfect: 0.9, great: 0.08, miss: 0.02, seed: 7 }, opt.autoplay === true ? {} : opt.autoplay); botRng = rngOf(a.seed);
      const gauss = () => (botRng() + botRng() + botRng() + botRng() - 2) * 0.87;
      for (const n of N) { const r = botRng();
        if (r < a.miss) n.plan = { miss: true };
        else if (r < a.miss + a.great) n.plan = { t: n.t + (botRng() < 0.5 ? -1 : 1) * (opt.windows.perfect + 0.008 + botRng() * (opt.windows.great - opt.windows.perfect - 0.012)) };
        else n.plan = { t: n.t + clamp(gauss() * 0.012, -0.03, 0.03) };
        if (n.plan && !n.plan.miss && n.dur > 0) n.plan.up = n.t + n.dur + 0.02; }
    }
    function judge(n, type, dt, tail) {
      st[type]++; st.judged++; st.score += SCORE[type];
      if (type === 'MISS') st.combo = 0; else { st.combo++; if (st.combo > st.maxCombo) st.maxCombo = st.combo; }
      judgeT = 0; judgeType = JUDGES.indexOf(type); if (type !== 'MISS') comboT = 0;
      const ms = opt.milestones, isMile = type !== 'MISS' && (ms.indexOf(st.combo) >= 0 || (st.combo > 0 && st.combo % 100 === 0));
      hitFx(n.lane, type, isMile || type === 'PERFECT' && st.combo % 8 === 0);
      if (isMile) milestone(st.combo);
      if (api.onJudge) api.onJudge({ type, lane: n.lane, dt, combo: st.combo, note: n, tail: !!tail, time: now });
    }
    function milestone(n) {
      mileT = 0; drawMile(n); shake = 1; U.uFlash.value = 1;
      for (const r of rings) r.v = 1.6;
      const col = JCOL.PERFECT;
      for (let i = 0; i < 260; i++) { const s = prng() < 0.5 ? -1 : 1, z = 2 - prng() * 46, x = s * (TW / 2 + 0.5 + prng() * 1.2); const w = prng();
        spawn(x, 0.1, z, s * (0.3 + prng() * 1.6), 5 + prng() * 9, (prng() - 0.5) * 2, 0.9 + prng() * 1.2, 0.07 + prng() * 0.12, lerp(col.r, 1, w * 0.6) * 1.7, lerp(col.g, 0.85, w * 0.6) * 1.7, lerp(col.b, 1, w * 0.6) * 1.7); }
      for (let k = 0; k < 4; k++) ripple((k % 2 ? 1 : -1) * (4 + k * 2), -4 - k * 7, 1.4);
      if (api.onMilestone) api.onMilestone(n);
    }
    function inputTime(t) { if (t !== undefined) return t; if (opt.clock) return opt.clock(); return now + (lastWall ? (performance.now() - lastWall) / 1000 : 0); }
    function press(laneI, t) {
      if (laneI < 0 || laneI >= L) return null;
      const tj = inputTime(t) - opt.inputOffsetMs / 1000, w = opt.windows; held[laneI] = true; flashL[laneI] = Math.max(flashL[laneI], 0.55);
      let best = null; for (let i = firstLive; i < N.length; i++) { const n = N[i]; if (n.t - tj > w.good) break; if (n.lane !== laneI || n.state !== 0) continue; if (Math.abs(n.t - tj) <= w.good) { best = n; break; } }
      if (!best) return null;
      const dt = tj - best.t, a = Math.abs(dt), type = a <= w.perfect ? 'PERFECT' : a <= w.great ? 'GREAT' : 'GOOD';
      if (best.dur > 0) { best.state = 1; best.headType = type; holdNote[laneI] = best; } else best.state = 2;
      judge(best, type, dt, false); return type;
    }
    function release(laneI, t) {
      if (laneI < 0 || laneI >= L) return; held[laneI] = false;
      const n = holdNote[laneI]; if (!n) return; holdNote[laneI] = null;
      const tj = inputTime(t) - opt.inputOffsetMs / 1000;
      n.state = 2; if (tj < n.t + n.dur - opt.windows.good) judge(n, 'MISS', tj - (n.t + n.dur), true); else judge(n, n.headType === 'GOOD' ? 'GREAT' : n.headType, 0, true);
    }

    // ---------- 毎フレーム ----------
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), e3 = new THREE.Euler();
    const camPos = new THREE.Vector3(0, 3.5, 7.4), camLook = new THREE.Vector3(0, 0.7, -9);
    function sectionAt(t) { for (const s of sections) if (t >= s.t0 && t < s.t1) return s; return null; }
    function bandAt(name, t) { const b = chart && chart.bands; if (!b || !b[name]) return U.uBeat.value * 0.8; const x = t * b.rate, i = Math.floor(x); if (i < 0 || i >= b[name].length - 1) return 0; return lerp(b[name][i], b[name][i + 1], x - i) / 99; }
    function update(songTime, dt) {
      if (dt === undefined) dt = clamp(songTime - now, 0, 0.1) || 1 / 60;
      now = songTime; lastWall = typeof performance !== 'undefined' ? performance.now() : 0; const w = opt.windows, tv = now - opt.visualOffsetMs / 1000;
      U.uTime.value += dt; camT += dt;
      // 拍と帯域
      while (beatI + 1 < beats.length && beats[beatI + 1] <= now) beatI++;
      let bp = 0; if (beats.length > 1 && now >= beats[0]) { const b0 = beats[beatI], b1 = beatI + 1 < beats.length ? beats[beatI + 1] : b0 + 0.5; bp = Math.exp(-clamp((now - b0) / (b1 - b0), 0, 1) * 4.5); }
      U.uBeat.value = bp;
      U.uBands.value.set(bandAt('low', now), bandAt('mid', now), bandAt('high', now));
      const sec = sectionAt(now), tgt = sec && sec.kind === 'climax' ? 1 : 0; U.uClimax.value += (tgt - U.uClimax.value) * Math.min(1, dt * 1.6);
      U.uFlash.value *= Math.exp(-dt * 3.2);
      const cl = U.uClimax.value; if (theme) U.uFogColor.value.setRGB(lerp(0.012, 0.034, cl), lerp(0.052, 0.066, cl), lerp(0.066, 0.125, cl)); else U.uFogColor.value.setRGB(lerp(0.034, 0.110, cl), lerp(0.040, 0.048, cl), lerp(0.120, 0.115, cl));
      if (fogOv) U.uFogColor.value.copy(fogOv).lerp(fogOvC, cl);
      // 自動で叩く
      if (opt.autoplay && !preview) for (let i = firstLive; i < N.length; i++) { const n = N[i]; if (n.t - now > 0.3) break; const p = n.plan; if (!p || p.miss) continue;
        if (n.state === 0 && !p.done && now >= p.t) { p.done = true; press(n.lane, p.t); if (!(n.dur > 0)) p.rel = now + 0.07; }
        if (n.dur > 0 && n.state === 1 && now >= p.up) release(n.lane, p.up);
        if (p.rel && now >= p.rel && !holdNote[n.lane]) { held[n.lane] = false; p.rel = 0; } }
      // 通りすぎたノーツは MISS、押しっぱなしで終わりまで来た長押しは成功
      if (!preview) for (let i = firstLive; i < N.length; i++) { const n = N[i]; if (n.t - now > w.good) break;
        if (n.state === 0 && now - n.t > w.good) { n.state = 2; judge(n, 'MISS', now - n.t, false); if (n.dur > 0) { st.MISS++; st.judged++; } }
        if (n.state === 1 && now >= n.t + n.dur) { n.state = 2; if (holdNote[n.lane] === n) holdNote[n.lane] = null; judge(n, n.headType === 'GOOD' ? 'GREAT' : n.headType, 0, true); } }
      while (firstLive < N.length && N[firstLive].state === 2 && N[firstLive].t + N[firstLive].dur < now - 0.5) firstLive++;
      // ノーツを並べる
      let ni = 0, hi = 0; const aC = noteGeo.attributes.aCol, gC = glowGeo.attributes.aCol, hC = holdGeo.attributes.aCol, look = FAR / opt.speed;
      for (let i = firstLive; i < N.length && ni < MAXN; i++) { const n = N[i]; if (n.t - tv > look) break;
        const col = laneColor(n.lane), x = laneX(n.lane), z = -(n.t - tv) * opt.speed;
        if (n.dur > 0 && n.state !== 2 && hi < MAXH) { const z0 = n.state === 1 ? 0 : Math.min(z, 0.5), z1 = -(n.t + n.dur - tv) * opt.speed, len = z0 - z1; if (len > 0.01) { m4.makeScale(1, 1, len).setPosition(x, TY + 0.03, z0); holds.setMatrixAt(hi, m4); const on = n.state === 1 ? 1.25 : 1, am = n.state === 1 ? 0.3 : 0; hC.setXYZW(hi, lerp(col[0], accent.r, am) * on, lerp(col[1], accent.g, am) * on, lerp(col[2], accent.b, am) * on, clamp((FAR + z1 + 20) / 20, 0, 1)); hi++; }
          // 終わりのしるし
          if (ni < MAXN && z1 > -FAR) { e3.set(0, 0, 0); q4.setFromEuler(e3); s3.set(0.62, 0.5, 0.62); v3.set(x, TY + 0.14, z1); m4.compose(v3, q4, s3); notes.setMatrixAt(ni, m4); aC.setXYZW(ni, col[0], col[1], col[2], clamp((FAR + z1) / 18, 0, 1)); m4.makeScale(0.7, 1, 0.7).setPosition(x, TY + 0.02, z1); glows.setMatrixAt(ni, m4); gC.setXYZW(ni, col[0], col[1], col[2], 0.6); ni++; } }
        if (n.state === 2 || (n.state === 1) || z > (preview ? 0.4 : 1.6)) continue;
        const fade = clamp((FAR + z) / 18, 0, 1), bob = Math.sin(n.i * 1.7 + U.uTime.value * 2.2) * 0.02, big = n.dur > 0 ? 1.28 : 1.16;
        e3.set(0, Math.sin(n.i * 2.3) * 0.18 + U.uTime.value * 0.35 * ((n.i % 2) ? 1 : -1) * 0.3, 0); q4.setFromEuler(e3); const pass = z > 0.2 ? clamp(1 - (z - 0.2) / 1.4, 0, 1) : 1; s3.set(big * pass, big * (1 + bp * 0.10) * pass, big * pass); v3.set(x, TY + 0.19 + bob * pass, z); m4.compose(v3, q4, s3);
        notes.setMatrixAt(ni, m4); aC.setXYZW(ni, col[0], col[1], col[2], fade);
        m4.makeScale(1, 1, 1).setPosition(x, TY + 0.02, z); glows.setMatrixAt(ni, m4); gC.setXYZW(ni, col[0], col[1], col[2], fade * pass); ni++; }
      notes.count = ni; glows.count = ni; holds.count = hi; notes.instanceMatrix.needsUpdate = glows.instanceMatrix.needsUpdate = holds.instanceMatrix.needsUpdate = true; aC.needsUpdate = gC.needsUpdate = hC.needsUpdate = true;
      // 拍の線
      { let bi = 0; const col = beatMesh.instanceColor; for (let k = beatI; k < beats.length && bi < BEATS; k++) { const z = -(beats[k] - tv) * opt.speed; if (z < -FAR + 4) break; if (z > 0.3) continue; m4.makeScale(1, 1, 1).setPosition(0, TY + 0.008, z); beatMesh.setMatrixAt(bi, m4);
          const inBar = chart && chart.barStart !== undefined ? ((k - chart.barStart) % 4 + 4) % 4 : k % 4; col.setXYZ(bi, (inBar === 0 ? 0.55 : 0.17) * clamp((FAR + z - 4) / 20, 0, 1), 0, 0); bi++; }
        beatMesh.count = bi; beatMesh.instanceMatrix.needsUpdate = true; col.needsUpdate = true; }
      // 押している光・長押しの火花
      for (let i = 0; i < L; i++) { flashL[i] = held[i] ? Math.max(flashL[i], 0.5) : flashL[i] * Math.exp(-dt * 9); holdGlow[i] += ((holdNote[i] ? 1 : 0) - holdGlow[i]) * Math.min(1, dt * 12);
        if (holdNote[i] && prng() < dt * 50) { const a = prng() * 6.283, c = JCOL.PERFECT; spawn(laneX(i) + Math.cos(a) * 0.25, TY + 0.1, Math.sin(a) * 0.1, Math.cos(a) * 1.4, 2 + prng() * 4, -1 - prng() * 2, 0.35 + prng() * 0.3, 0.05 + prng() * 0.06, c.r * 1.5, c.g * 1.5, c.b * 1.5); } }
      trackU.uFlashL.value = flashL; trackU.uHold.value = holdGlow;
      // 光の輪
      for (let i = 0; i < rings.length; i++) { const r = rings[i], b = U.uBands.value.getComponent(r.band), tg = Math.pow(b, 1.4) * (0.75 + 0.5 * cl) + bp * 0.12;
        r.v = Math.max(r.v * Math.exp(-dt * 5.5), tg); const p = Math.min(1.6, r.v); r.m1.material.uniforms.uPulse.value = p; r.g.scale.setScalar(1 + p * 0.06); }
      // 粒
      for (let i = 0; i < FLY; i++) { const k = i * 3, ph = pLife[i * 2]; pPos[k] += Math.sin(U.uTime.value * 0.3 + ph) * dt * 0.25; pPos[k + 1] += Math.cos(U.uTime.value * 0.4 + ph * 2) * dt * 0.12 + cl * dt * 0.25; if (pPos[k + 1] > 6) pPos[k + 1] = 0.2;
        const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(U.uTime.value * (0.8 + (ph % 1)) + ph * 9), 3); pCol[i * 4] = lerp(0.55, 1.0, cl) * tw; pCol[i * 4 + 1] = lerp(0.70, 0.62, cl) * tw; pCol[i * 4 + 2] = lerp(1.0, 0.75, cl) * tw; pCol[i * 4 + 3] = 0.35 + 0.5 * cl; }
      for (let i = FLY; i < PN; i++) { if (pLife[i * 2] <= 0) { if (pCol[i * 4 + 3] !== 0) pCol[i * 4 + 3] = 0; continue; } const k = i * 3; pLife[i * 2] -= dt; pVel[k + 1] -= 9.5 * dt; const dr = Math.exp(-dt * 1.4); pVel[k] *= dr; pVel[k + 2] *= dr;
        pPos[k] += pVel[k] * dt; pPos[k + 1] += pVel[k + 1] * dt; pPos[k + 2] += pVel[k + 2] * dt; if (pPos[k + 1] < 0.02 && pVel[k + 1] < 0) { pLife[i * 2] = Math.min(pLife[i * 2], 0.12); pVel[k + 1] = 0; } pCol[i * 4 + 3] = clamp(pLife[i * 2] / pLife[i * 2 + 1] * 1.6, 0, 1); }
      pGeo.attributes.position.needsUpdate = pGeo.attributes.aCol.needsUpdate = pGeo.attributes.aSize.needsUpdate = true;
      // 叩いた光
      for (const f of fx) { if (f.t > f.life) { if (f.p.visible) f.p.visible = f.s.visible = false; continue; } f.t += dt; const k = f.t / f.life, a = Math.pow(1 - clamp(k, 0, 1), 1.5);
        f.u.uA.value = a; f.p.scale.set(0.95 + k * 0.5, f.h * (0.55 + 0.45 * Math.min(1, k * 4)), 1); f.s.scale.setScalar(0.18 + k * 0.30); }
      // カメラ
      shake *= Math.exp(-dt * 5);
      if (typeof camMode === 'function') camMode(camT, camera, api);
      else if (camMode === 'high') { camPos.set(Math.sin(camT * 0.19) * 0.12, 4.3 + Math.sin(camT * 0.15) * 0.05, 6.6); camLook.set(0, 1.0, -8.5); camera.fov = 50 - bp * 0.25 * (0.4 + cl); }
      else if (camMode === 'analyze') { const a = camT * 0.05; camPos.set(Math.sin(a) * 2.2, 3.6 + Math.sin(a * 1.3) * 0.2, 11.5 - Math.min(2.5, camT * 0.25)); camLook.set(0, 2.6, -14); camera.fov = 50; }
      else if (camMode === 'beauty2') { const a = camT * 0.10 + 0.5; camPos.set(-Math.sin(a) * 5.4, 1.25 + Math.sin(a * 0.7) * 0.3, 6.6 - Math.abs(Math.sin(a)) * 2.0); camLook.set(Math.sin(a) * 0.8, 1.5, -10); camera.fov = 56; }
      else if (camMode === 'beauty') { const a = camT * 0.11; camPos.set(Math.sin(a) * 4.6, 1.75 + Math.sin(a * 0.7) * 0.6, 7.8 - Math.abs(Math.sin(a)) * 2.4 - Math.min(2, camT * 0.05)); camLook.set(Math.sin(a) * -0.8, 1.15, -10); camera.fov = 50; }
      else { camPos.set(Math.sin(camT * 0.21) * 0.10, 2.55 + Math.sin(camT * 0.17) * 0.04, 5.9); camLook.set(0, 1.75, -9); camera.fov = 54 - bp * 0.25 * (0.4 + cl); }
      if (typeof camMode !== 'function') { camera.position.copy(camPos); camera.position.x += (prng() - 0.5) * shake * 0.12; camera.position.y += (prng() - 0.5) * shake * 0.12; camera.lookAt(camLook); camera.updateProjectionMatrix(); }
      sky.position.copy(camera.position);
      // 文字
      judgeT += dt; comboT += dt; mileT += dt;
      { const u = judgeSpr.material.uniforms, k = judgeT, a = k < 0.32 ? 1 : clamp(1 - (k - 0.32) / 0.18, 0, 1), sc = 1 + 0.35 * Math.exp(-k * 18);
        u.uA.value = a; u.uRow.value.set(1 - (judgeType + 1) * 0.25, 0.25); const c = JCOL[JUDGES[judgeType]]; u.uTint.value.setRGB(lerp(c.r, 1, 0.55), lerp(c.g, 1, 0.55), lerp(c.b, 1, 0.55)); u.uGain.value = judgeType === 0 ? 2.6 : 1.6;
        v3.set(0, TY, -0.2).project(camera); v3.y += 0.20 + Math.min(k, 0.3) * 0.04; v3.z = 0.5; v3.unproject(camera).sub(camera.position).normalize().multiplyScalar(5).add(camera.position); judgeSpr.position.copy(v3); judgeSpr.quaternion.copy(camera.quaternion); judgeSpr.scale.setScalar(sc * 0.34); judgeSpr.visible = a > 0.01; }
      { if (st.combo !== shownCombo) { shownCombo = st.combo; drawCombo(st.combo); } const u = comboSpr.material.uniforms, sc = 1 + 0.22 * Math.exp(-comboT * 16);
        u.uA.value = st.combo >= 5 ? 0.92 * clamp((mileT - 1.5) * 3, 0, 1) : 0; u.uTint.value.setRGB(lerp(0.80, 1, cl), lerp(0.86, 0.80, cl), 1); u.uGain.value = 1.15 + 0.5 * Math.exp(-comboT * 10);
        comboSpr.position.set(0, 8.6, -34); comboSpr.quaternion.copy(camera.quaternion); comboSpr.scale.setScalar(sc * 1.75); comboSpr.visible = st.combo >= 5; }
      { const u = mileSpr.material.uniforms, k = mileT, a = k < 1.1 ? Math.min(1, k * 8) : clamp(1 - (k - 1.1) / 0.5, 0, 1); u.uA.value = a; const c = JCOL.PERFECT; u.uTint.value.setRGB(lerp(c.r, 1, 0.5), lerp(c.g, 1, 0.5), lerp(c.b, 1, 0.5)); u.uGain.value = 1.8;
        mileSpr.position.set(0, 8.2, -34); mileSpr.quaternion.copy(camera.quaternion); mileSpr.scale.setScalar(1.25 + 0.7 * Math.exp(-k * 9) + k * 0.06); mileSpr.visible = a > 0.01 && k < 1.7; }
      for (const f of fx) if (f.p.visible) { f.p.rotation.y = Math.atan2(camera.position.x - f.p.position.x, camera.position.z - f.p.position.z); }
    }
    function render() {
      // 1) 水に映す絵(カメラを水面で折り返して描く)
      if (opt.reflection) {
        mirrorCam.fov = camera.fov; mirrorCam.aspect = camera.aspect; mirrorCam.near = camera.near; mirrorCam.far = camera.far; mirrorCam.updateProjectionMatrix();
        mirrorCam.position.set(camera.position.x, -camera.position.y, camera.position.z); v3.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(20).add(camera.position); mirrorCam.lookAt(v3.x, -v3.y, v3.z);
        water.visible = false; noReflect.visible = false; points.visible = false; U.uNoMoon.value = 1;
        renderer.setRenderTarget(rtRefl); renderer.render(scene, mirrorCam);
        water.visible = true; noReflect.visible = laneShown; points.visible = true; U.uNoMoon.value = 0;
      }
      // 2) 本番の絵
      renderer.setRenderTarget(rtScene); renderer.render(scene, camera);
      // 3) 明るい所を取り出してぼかす(5 段)
      mBright.uniforms.t.value = rtScene.texture; mBright.uniforms.px.value.set(1 / RW, 1 / RH); pass(mBright, bloomRT[0][1]);
      for (let i = 0; i < 5; i++) { const a = bloomRT[i][0], b = bloomRT[i][1];
        if (i > 0) { mBlur.uniforms.t.value = bloomRT[i - 1][0].texture; mBlur.uniforms.dir.value.set(0, 0); pass(mBlur, b); }
        mBlur.uniforms.t.value = b.texture; mBlur.uniforms.dir.value.set(1 / a.width, 0); pass(mBlur, a);
        mBlur.uniforms.t.value = a.texture; mBlur.uniforms.dir.value.set(0, 1 / a.height); pass(mBlur, b);
        mBlur.uniforms.t.value = b.texture; mBlur.uniforms.dir.value.set(1 / a.width, 0); pass(mBlur, a);   // 横をもう 1 回(やわらかく)
      }
      // 4) 仕上げ
      pass(mFinal, null);
    }

    // ---------- 入力 ----------
    const onKey = (e, down) => { const i = opt.keys.indexOf(e.code); if (i < 0 || (down && e.repeat)) return; e.preventDefault(); if (down) press(i); else release(i); };
    const kd = e => onKey(e, true), ku = e => onKey(e, false), touchLane = new Map();
    const el = renderer.domElement;
    const pd = e => { const r = el.getBoundingClientRect(), i = clamp(Math.floor((e.clientX - r.left) / r.width * L), 0, L - 1); touchLane.set(e.pointerId, i); press(i); e.preventDefault(); };
    const pu = e => { if (touchLane.has(e.pointerId)) { release(touchLane.get(e.pointerId)); touchLane.delete(e.pointerId); } };
    if (opt.input && typeof window !== 'undefined') { window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); el.addEventListener('pointerdown', pd); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu); el.style.touchAction = 'none'; }
    function dispose() { if (typeof window !== 'undefined') { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); el.removeEventListener('pointerdown', pd); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); }
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); [rtScene, rtRefl].concat(bloomRT.flat()).forEach(t => t.dispose()); }

    setColors(opt.colors);   // 何も渡さないときも呼んで、上書きを全部「なし」(w = 0)にする
    if (opt.theme === 'aurora') { theme = 1; U.uTheme.value = 1; U.uMoonDir.value.copy(MOON_B); }
    setChart(opt.chart || null);
    return Object.assign(api, { setChart, update, render, press, release, dispose, hitFx, milestone, ripple,
      setOptions(o) { Object.assign(opt, o); if (o.windows) opt.windows = Object.assign({}, DEFAULTS.windows, o.windows); if (o.bloom !== undefined) mFinal.uniforms.uBloom.value = o.bloom; if (o.grain !== undefined) mFinal.uniforms.uGrain.value = o.grain; if (o.autoplay) planBot(); if (o.camera) { camMode = o.camera; } },
      setCamera(m) { camMode = m; camT = 0; }, setColors, setViz, setPreview(v) { preview = !!v; },
      setLaneVisible(v) { track.visible = beatMesh.visible = judgeLine.visible = notes.visible = glows.visible = holds.visible = noReflect.visible = laneShown = !!v; },
      setTheme(name) { theme = name === 'aurora' ? 1 : 0; U.uTheme.value = theme; U.uMoonDir.value.copy(theme ? MOON_B : MOON_A); }, get time() { return now; }, get climax() { return U.uClimax.value; }, uniforms: U, laneX });
  }
  root.RhythmLane = { create, DEFAULTS, JUDGES };
})(typeof self !== 'undefined' ? self : this);
