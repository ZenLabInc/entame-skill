// koikoi-cards-holo — 触りたくなるカードの部品(three.js の本体だけで動く。画像 0 枚)
// 漆の卓と夜の座敷・ばねで動く札(配る・扇・ホバーで持ち上がる・マウスで傾く・出す・取る)・見る角度で色が変わるホロ/箔・
// 役ができた瞬間の演出(一瞬の止め・札が並ぶ・役名と得点の数え上げ・金の粒・画面の揺れ)・後処理(にじみ・色・周辺減光・粒)
// 札の表の絵は face(id) → canvas か { face, foil } で差し替えられる(花札でもトランプでも)。
// 使い方: const T = CardHolo.create(THREE, { canvas, width: 1280, height: 720, face: id => HanafudaArt.face(id) });
// 画面の文字は celebrate({ title, sub, unit }) で渡したものだけ。点の単位の既定は '文'(create の unit で変える。lang: 'en' なら 'pts')
// English: the only on-screen text is what you pass to celebrate({ title, sub, unit }). Default score unit is '文'; set create({ unit: 'pts' }) or { lang: 'en' }.
//         const c = T.addCard(3, { x: 0, z: 0 }); c.to({ x: 2, z: 1 }); 毎フレーム T.update(1/60); T.render();
(function (root) {
  'use strict';
  var NOISE = [
    'float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }',
    'float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }'
  ].join('\n');
  var LIGHTS = [
    'uniform vec3 uL1, uL1c, uL2, uL2c, uAmb; uniform float uDim;',
    'vec3 lightAt(vec3 P, vec3 N, vec3 V, float shin, float specAmt, out vec3 spec){',
    '  vec3 d1 = uL1 - P, d2 = uL2 - P; float a1 = 1. / (1. + dot(d1, d1) * .012), a2 = 1. / (1. + dot(d2, d2) * .03);',
    '  vec3 l1 = normalize(d1), l2 = normalize(d2); vec3 h1 = normalize(l1 + V), h2 = normalize(l2 + V);',
    '  spec = specAmt * (pow(max(dot(N, h1), 0.), shin) * uL1c * a1 + pow(max(dot(N, h2), 0.), shin) * uL2c * a2);',
    '  return uAmb + max(dot(N, l1), 0.) * uL1c * a1 + max(dot(N, l2), 0.) * uL2c * a2; }'
  ].join('\n');
  var VERT = [
    'varying vec3 vN, vP, vL, vNl;',
    'void main(){',
    '#ifdef USE_INSTANCING',
    '  mat4 m = modelMatrix * instanceMatrix;',
    '#else',
    '  mat4 m = modelMatrix;',
    '#endif',
    '  vL = position; vNl = normal; vec4 w = m * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }'
  ].join('\n');
  var CARD_FRAG = [
    'precision highp float;', 'varying vec3 vN, vP, vL, vNl;',
    'uniform sampler2D map, foil; uniform vec2 uSize; uniform float uHolo, uGlow, uTime, uFace, uSpot, uThick; uniform vec3 uAccent, uBack;',
    NOISE, LIGHTS,
    'void main(){',
    '  vec2 uv = clamp(vL.xy / uSize + .5, 0., 1.); vec3 N = normalize(vN), V = normalize(cameraPosition - vP);',
    '  float front = step(.5, vNl.z) * uFace, isBack = max(step(.5, -vNl.z), step(.5, vNl.z) * (1. - uFace));',
    '  float lay = smoothstep(.3, .0, abs(vL.z / uThick)); vec3 alb = mix(vec3(.016, .012, .011), vec3(.05, .035, .028), lay * .7); float hm = 0., gold = 0., shin = 50., sp = .12;',
    '  float pn = vnoise(uv * vec2(150., 240.)), pn2 = vnoise(uv * vec2(46., 70.) + 9.);',
    '  if (front > .5) { alb = pow(texture2D(map, uv).rgb, vec3(2.2)); vec4 f = texture2D(foil, uv); hm = f.r; gold = f.g; alb *= .97 + .05 * fbm(uv * vec2(90., 146.)); }',
    '  else if (isBack > .5) {',
    '    vec2 q = uv * vec2(9., 14.58); vec2 f = abs(fract(q) - .5); float lat = smoothstep(.06, .0, abs(f.x - f.y)) + smoothstep(.05, .0, min(f.x, f.y)) * .6;',
    '    alb = mix(uBack, uBack * 2.6 + vec3(.02, .008, .0), lat * .5) * (.8 + .3 * pn2);',
    '    vec2 e = min(uv, 1. - uv) * uSize; float bl = smoothstep(.012, .0, abs(min(e.x, e.y) - .07)); gold = bl; alb = mix(alb, vec3(.75, .5, .16), bl); sp = .5; shin = 90.;',
    '    float crest = smoothstep(.012, .0, abs(length((uv - .5) * uSize) - .2)) + smoothstep(.1, .09, length((uv - .5) * uSize)); gold = max(gold, crest); alb = mix(alb, vec3(.75, .5, .16), crest);',
    '  }',
    '  N = normalize(N + (vec3(fbm(uv * vec2(60., 97.)), fbm(uv * vec2(60., 97.) + 31.), .5) - .5) * .045 * (front + isBack));',
    '  vec3 spec; vec3 li = lightAt(vP, N, V, shin, sp, spec); float lum = dot(li, vec3(.4, .4, .2));',
    '  vec3 col = alb * li + spec;',
    '  vec3 gs; lightAt(vP, N, V, 22., 1., gs); col += gold * gs * vec3(1., .78, .36) * 1.6;',   // 金箔
    '  if (front > .5) {',
    '    vec3 R = reflect(-V, N); float sw = R.x * 2.2 - R.z * .7; float t = R.x * 1.3 + R.z * .9 + uv.x * .55 + uv.y * .35;',
    '    vec3 rb = .5 + .5 * cos(6.2832 * (t * 1.1 + vec3(0., .33, .67)));',
    '    float dgl = uv.x + uv.y * .5; float band = exp(-pow((dgl - .75 - sw) * 5., 2.)) + .6 * exp(-pow((dgl - 1.3 - sw) * 9., 2.)) + .5 * exp(-pow((dgl - .2 - sw) * 11., 2.));',
    '    float k = hm * uHolo;',
    '    col = mix(col, col * (rb * 1.1 + .55), k * .5 * min(1., band));',   // 箔の帯が通るところだけ、絵の色に虹色を掛ける(地の色は変えない)
    '    col += rb * k * (.012 + .62 * band) * (.2 + .8 * lum);',   // 箔の帯のところだけ虹色を足す
    '    vec2 gq = uv * vec2(22., 35.6); vec2 cell = floor(gq); float hs = hash(cell); vec2 gf = fract(gq) - .5 - (vec2(hash(cell + 5.), hash(cell + 9.)) - .5) * .5;',
    '    float glit = step(.84, hs) * smoothstep(.18, .04, length(gf)) * pow(max(0., sin(hs * 60. + R.x * 30. + R.z * 22.)), 14.) * smoothstep(.45, .7, hm);',
    '    col += band * (.035 + uHolo * .035) * li;',   // どの札にもある表面のつや
    '  }',
    '  vec2 e2 = min(uv, 1. - uv) * uSize; float edge = smoothstep(.09, .0, min(e2.x, e2.y));',
    '  float thin = smoothstep(.02, .0, min(e2.x, e2.y)); col += uAccent * uGlow * thin * 1.1 * step(.5, front + isBack) + uAccent * uGlow * .5 * (1. - step(.5, front + isBack));',
    '  col *= mix(1., uDim, 1. - uSpot) * (1. - .46 * uSpot);',
    '  gl_FragColor = vec4(col, 1.); }'
  ].join('\n');
  var TABLE_FRAG = [
    'precision highp float;', 'varying vec3 vN, vP, vL, vNl;', 'uniform vec2 uHalf; uniform float uTime; uniform vec4 uFelt;', NOISE, LIGHTS,
    'void main(){',
    '  vec3 V = normalize(cameraPosition - vP); float top = step(.5, vN.y);',
    '  float g1 = fbm(vec2(vP.x * .32 + 3., vP.z * 7.)), g2 = fbm(vec2(vP.x * 1.4, vP.z * 46.)), g3 = fbm(vP.xz * .22 + 11.);',
    '  vec3 base = mix(vec3(.012, .007, .006), vec3(.085, .024, .012), smoothstep(.3, .85, g1) * .45 + g2 * .04 + g3 * .22);',
    '  vec3 N = normalize(vN + vec3((g2 - .5) * .012, 0., (g1 - .5) * .05) * top);',
    '  vec3 spec; vec3 li = lightAt(vP, N, V, 300., 1.1, spec); vec3 s2; lightAt(vP, N, V, 7., .04, s2);',
    '  vec3 col = base * li + spec + s2;',
    '  float fr = pow(1. - max(dot(N, V), 0.), 4.); col += fr * vec3(.05, .028, .016) * top;',   // 漆の映りこみ(奥の明かり)
    '  vec2 c = vP.xz * 34.; vec2 id = floor(c); float h = hash(id); vec2 f = fract(c) - .5; float d = length(f - (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .7);',
    '  float dens = smoothstep(.3, .75, fbm(vP.xz * .45 + 4.)); float flake = step(1. - .22 * dens, h) * smoothstep(.2, .06, d) * top;',
    '  vec3 fn = normalize(vec3(hash(id + 1.) - .5, 1.3, hash(id + 2.) - .5)); vec3 l1 = normalize(uL1 - vP); float fs = pow(max(dot(fn, normalize(l1 + V)), 0.), 40.);',
    '  col += flake * vec3(1., .62, .2) * (.02 + 1.6 * fs) * (li.r + .1);',   // 金粉
    '  vec2 q = abs(vP.xz) - uHalf + .42; float dl = max(q.x, q.y); float line = (smoothstep(.035, .0, abs(dl)) + smoothstep(.012, .0, abs(dl + .09))) * top;',
    '  vec3 gsp; lightAt(vP, N, V, 30., 1., gsp); col = mix(col, vec3(.5, .32, .1) * (li + .1) + gsp * vec3(1., .75, .35), line * .9);',
    '  vec2 sp2 = vP.xz * 1.15; sp2.x += step(1., mod(floor(sp2.y * 2.), 2.)) * .5; vec2 sc = vec2(fract(sp2.x) - .5, fract(sp2.y * 2.) * .5);',   // 蒔絵:青海波(卓のすみだけ)
    '  float rr = length(sc); float waves = smoothstep(.03, .0, abs(fract(rr * 9.) - .5) - .28) * step(rr, .5);',
    '  vec2 eb = uHalf - abs(vP.xz); float msk = smoothstep(.25, .8, fbm(vP.xz * .3 + 20.)) * smoothstep(2.3, .6, min(eb.x, eb.y)) * step(.5, min(eb.x, eb.y)) * top;',
    '  col += waves * msk * vec3(.6, .4, .13) * (li * .3 + gsp * 1.6);',
    '  col *= uDim;',
    '  vec2 fd = abs(vP.xz - uFelt.xy) - uFelt.zw; float fdist = max(fd.x, fd.y);',   // 緋毛氈
    '  if (uFelt.z > 0. && top > .5) {',
    '    float fm = smoothstep(.0, -.03, fdist); float fib = fbm(vP.xz * vec2(60., 75.)) * .5 + fbm(vP.xz * 9.) * .5;',
    '    vec3 fl = normalize(uL1 - vP); float wrap = max(dot(vec3(0., 1., 0.), fl), 0.) * .8 + .2;',
    '    float weave = .5 + .25 * sin(vP.x * 240.) + .25 * sin(vP.z * 240.); vec3 felt = vec3(.2, .024, .02) * (.55 + .5 * fib + .35 * weave) * (uAmb * 2. + wrap * uL1c / (1. + dot(uL1 - vP, uL1 - vP) * .012)) * uDim;',
    '    float braid = smoothstep(.05, .0, abs(fdist + .16)) * (.6 + .4 * sin((vP.x + vP.z) * 60.)); felt = mix(felt, vec3(.55, .36, .1) * (li + .15) * uDim, braid * .8);',
    '    float sh = smoothstep(.0, .16, fdist) ; col *= mix(.45, 1., clamp(sh + fm, 0., 1.));',   // 毛氈のふちの影
    '    col = mix(col, felt, fm);',
    '  }',
    '  gl_FragColor = vec4(col, 1.); }'
  ].join('\n');
  var ROOM_FRAG = [
    'precision highp float;', 'varying vec3 vN, vP, vL, vNl;', 'uniform float uKind;', NOISE, LIGHTS,
    'void main(){',
    '  vec3 V = normalize(cameraPosition - vP), N = normalize(vN); vec3 col;',
    '  if (uKind < .5) {',   // 畳
    '    float w = .5 + .5 * sin(vP.x * 160.); float w2 = vnoise(vec2(vP.x * 30., vP.z * 2.));',
    '    vec3 a = mix(vec3(.16, .15, .07), vec3(.25, .22, .11), w * .5 + w2 * .5);',
    '    float bz = abs(fract(vP.z / 7. + .25) - .5) * 7.; a = mix(vec3(.012, .012, .02), a, smoothstep(.16, .2, bz));',
    '    vec3 sp; col = a * lightAt(vP, N, V, 20., .0, sp) * .55;',
    '  } else if (uKind < 1.5) {',   // 障子
    '    vec2 g = vec2(vL.x / 1.5, (vL.y + 4.) / 1.1); vec2 f = abs(fract(g) - .5); float bar = smoothstep(.482, .47, max(f.x, f.y)); float post = smoothstep(.2, .23, abs(fract(vL.x / 6. + .5) - .5) * 6.) * smoothstep(.16, .2, abs(vL.y - 2.9)) * step(vL.y, 2.9 + 9.) ; bar *= post; bar *= step(vL.y, 2.9); float upper = step(2.9, vL.y);',
    '    vec3 ad = vP - vec3(7., .4, -7.4); float glow = exp(-dot(ad, ad) * .012);',
    '    vec3 paper = vec3(.010, .014, .028) * (.6 + .5 * vnoise(vP.xy * 3.)) + vec3(.5, .24, .09) * glow * .16;',
    '    paper *= .55 + .6 * fbm(vL.xy * vec2(.35, .5) + 3.); col = mix(vec3(.005, .0035, .003) + vec3(.03, .014, .006) * glow, paper, bar); col = mix(col, vec3(.012, .009, .008) + vec3(.05, .024, .01) * glow, upper * (1. - smoothstep(.16, .2, abs(vL.y - 2.9)) * 0.));',
    '  } else if (uKind < 2.5) {',   // 行灯の紙
    '    float y = clamp(vL.y + .5, 0., 1.); float fib = .8 + .35 * fbm(vP.xy * vec2(9., 30.) + vP.z * 5.);',
    '    col = vec3(1.5, .62, .2) * (.22 + .95 * exp(-pow((y - .32) * 2.6, 2.))) * fib;',
    '  } else if (uKind < 3.5) { vec3 sp; col = vec3(.02, .012, .008) * lightAt(vP, N, V, 30., .3, sp) + sp * .3; }',   // 木の枠
    '  else if (uKind < 4.5) {',   // 白い焼きもの(藍の帯)
    '    float band = smoothstep(.03, .0, abs(vL.y - .36) - .05) + smoothstep(.012, .0, abs(vL.y - .16)); float crack = vnoise(vL.xz * 40. + vL.y * 30.);',
    '    vec3 a = mix(vec3(.62, .6, .54) * (.92 + .1 * crack), vec3(.05, .07, .22), band * .9); vec3 sp; vec3 li = lightAt(vP, N, V, 70., .5, sp); col = a * li + sp + pow(1. - max(dot(N, V), 0.), 3.) * vec3(.05, .03, .02);',
    '  } else { vec3 sp; vec3 li = lightAt(vP, N, V, 160., .9, sp); float rim = smoothstep(.03, .0, abs(length(vL.xz) - .93)); col = mix(vec3(.075, .007, .005), vec3(.6, .4, .12), rim) * li + sp + pow(1. - max(dot(N, V), 0.), 4.) * vec3(.08, .03, .02); }',   // 朱の盆
    '  col *= mix(1., uDim, .7); gl_FragColor = vec4(col, 1.); }'
  ].join('\n');
  var QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

  function create(THREE, o) {
    o = o || {};
    var W = o.width || 1280, H = o.height || 720, PR = o.pixelRatio || Math.min(2, (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1));
    var CW = o.cardW || 1, CH = o.cardH || 1.62, CT = o.cardT || 0.042;
    var renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(PR); renderer.setSize(W, H, false); renderer.autoClear = true;
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 80);
    var accent = new THREE.Color(o.accent || '#f0c060');
    var U = {   // みんなで共有する明かり
      uL1: { value: new THREE.Vector3(-0.6, 5.2, 2.2) }, uL1c: { value: new THREE.Vector3(1.0, 0.56, 0.24).multiplyScalar(o.light == null ? 1.3 : o.light) },
      uL2: { value: new THREE.Vector3(6.6, 1.6, -6.2) }, uL2c: { value: new THREE.Vector3(1.0, 0.5, 0.2).multiplyScalar(0.9) },
      uAmb: { value: new THREE.Vector3(0.02, 0.024, 0.04) }, uDim: { value: 1 }, uTime: { value: 0 }
    };
    function mat(frag, extra) { var u = { uL1: U.uL1, uL1c: U.uL1c, uL2: U.uL2, uL2c: U.uL2c, uAmb: U.uAmb, uDim: U.uDim, uTime: U.uTime }; for (var k in extra || {}) u[k] = extra[k]; return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: u }); }

    // ---- 卓と座敷 ----
    var TH = o.tableHalf || [7.9, 5.5], stage = new THREE.Group(); scene.add(stage);
    var table = new THREE.Mesh(new THREE.BoxGeometry(TH[0] * 2, 0.5, TH[1] * 2), mat(TABLE_FRAG, { uHalf: { value: new THREE.Vector2(TH[0], TH[1]) }, uFelt: { value: new THREE.Vector4().fromArray(o.felt === null ? [0, 0, 0, 0] : (o.felt || [-0.55, -0.95, 4.35, 2.15])) } })); table.position.y = -0.25; stage.add(table);
    if (o.room !== false) {
      var floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(ROOM_FRAG, { uKind: { value: 0 } })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -1.5, -6); stage.add(floor);
      var wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 16), mat(ROOM_FRAG, { uKind: { value: 1 } })); wall.position.set(0, 4, -13); stage.add(wall);
      [-1, 1].forEach(function (sd) { var w2 = new THREE.Mesh(new THREE.PlaneGeometry(50, 16), mat(ROOM_FRAG, { uKind: { value: 1 } })); w2.position.set(sd * 17, 4, 4); w2.rotation.y = -sd * Math.PI / 2; stage.add(w2); });
      var andon = new THREE.Group(); andon.position.set(7.0, -1.5, -7.4); stage.add(andon);
      var paper = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 1.5), mat(ROOM_FRAG, { uKind: { value: 2 } })); paper.position.y = 1.9; andon.add(paper);
      var wood = mat(ROOM_FRAG, { uKind: { value: 3 } });
      [[-0.78, -0.78], [0.78, -0.78], [-0.78, 0.78], [0.78, 0.78]].forEach(function (p) { var b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 3.5, 0.09), wood); b.position.set(p[0], 1.75, p[1]); andon.add(b); });
      [0.56, 1.5, 2.4, 3.24].forEach(function (y) { var b = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.07, 1.68), wood); b.position.y = y; andon.add(b); });
      var cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.9), wood); cap.position.y = 3.52; andon.add(cap);
      if (o.props !== false) {   // 卓の小物(props: false で出さない)
        var tray = new THREE.Group(); tray.position.set(o.propsAt ? o.propsAt[0] : -3.55, 0, o.propsAt ? o.propsAt[1] : 1.45); tray.scale.setScalar(0.8); stage.add(tray);
        var disc = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.94, 0.07, 48), mat(ROOM_FRAG, { uKind: { value: 5 } })); disc.position.y = 0.035; tray.add(disc);
        var cer = mat(ROOM_FRAG, { uKind: { value: 4 } }), V2 = THREE.Vector2;
        var tok = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.26, 0.06], [0.28, 0.3], [0.24, 0.46], [0.1, 0.62], [0.085, 0.74], [0.13, 0.8], [0.11, 0.8], [0.06, 0.74]].map(function (p) { return new V2(p[0], p[1]); }), 36), cer); tok.position.set(-0.25, 0.07, -0.15); tray.add(tok);
        [[0.38, 0.2], [0.18, 0.5]].forEach(function (p) { var cup = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.02], [0.07, 0.02], [0.08, 0], [0.1, 0.02], [0.17, 0.16], [0.18, 0.2], [0.165, 0.2], [0.09, 0.05], [0, 0.05]].map(function (q) { return new V2(q[0], q[1]); }), 28), cer); cup.position.set(p[0], 0.07, p[1]); tray.add(cup); });
      }
    }

    // ---- 札 ----
    var shape = new THREE.Shape(), r = Math.min(CW, CH) * 0.042, hw = CW / 2, hh = CH / 2;
    shape.moveTo(-hw + r, -hh); shape.lineTo(hw - r, -hh); shape.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0, false); shape.lineTo(hw, hh - r); shape.absarc(hw - r, hh - r, r, 0, Math.PI / 2, false);
    shape.lineTo(-hw + r, hh); shape.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI, false); shape.lineTo(-hw, -hh + r); shape.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
    var cardGeo = new THREE.ExtrudeGeometry(shape, { depth: CT, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2, curveSegments: 6 }); cardGeo.translate(0, 0, -CT / 2);
    var blank = document.createElement('canvas'); blank.width = blank.height = 4; var blankTex = new THREE.CanvasTexture(blank);
    var sc = document.createElement('canvas'); sc.width = 128; sc.height = 192; var sg = sc.getContext('2d'); sg.filter = 'blur(14px)'; sg.fillStyle = '#000'; sg.fillRect(30, 36, 68, 120);
    var shadowTex = new THREE.CanvasTexture(sc), shadowGeo = new THREE.PlaneGeometry(CW * 1.9, CH * 1.6); shadowGeo.rotateX(-Math.PI / 2);
    var texCache = {};
    function textures(id) {
      if (texCache[id]) return texCache[id];
      var f = (o.face && id != null && id >= 0) ? o.face(id) : null; if (f && f.getContext) f = { face: f };
      var t = { map: blankTex, foil: blankTex };
      if (f && f.face) { t.map = new THREE.CanvasTexture(f.face); t.map.anisotropy = 8; t.map.generateMipmaps = true; t.map.minFilter = THREE.LinearMipmapLinearFilter; }
      if (f && f.foil) { t.foil = new THREE.CanvasTexture(f.foil); }
      else if (f && f.face) { var fc = document.createElement('canvas'); fc.width = fc.height = 4; var fg = fc.getContext('2d'); fg.fillStyle = 'rgb(' + Math.round(255 * (o.foilAll == null ? 0.5 : o.foilAll)) + ',0,0)'; fg.fillRect(0, 0, 4, 4); t.foil = new THREE.CanvasTexture(fc); }
      return (texCache[id] = t);
    }
    var cardMatBase = mat(CARD_FRAG, {});
    function cardMaterial(id) {
      var t = textures(id), m = cardMatBase.clone();
      m.uniforms = { uL1: U.uL1, uL1c: U.uL1c, uL2: U.uL2, uL2c: U.uL2c, uAmb: U.uAmb, uDim: U.uDim, uTime: U.uTime, map: { value: t.map }, foil: { value: t.foil }, uSize: { value: new THREE.Vector2(CW, CH) }, uThick: { value: CT },
        uHolo: { value: 0.4 }, uGlow: { value: 0 }, uFace: { value: id == null || id < 0 ? 0 : 1 }, uSpot: { value: 0 }, uAccent: { value: accent.clone() }, uBack: { value: new THREE.Color(o.back || '#2a0705') } };
      return m;
    }
    var cards = [], K = o.stiffness || 150, D = o.damping || 19;
    var qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0), ay = new THREE.Vector3(0, 1, 0), az = new THREE.Vector3(0, 0, 1);
    var KEYS = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'tilt', 'flip', 's', 'holo', 'glow', 'spot'];
    function Card(id, p) {
      p = p || {}; this.id = id; this.mesh = new THREE.Mesh(cardGeo, cardMaterial(id)); this.mesh.frustumCulled = false; scene.add(this.mesh);
      this.shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.6, color: 0 })); this.shadow.renderOrder = 1; scene.add(this.shadow);
      this.v = {}; this.t = {}; this.vel = {}; this.queue = []; this.hand = null; this.data = p.data || null; this.k = 1;
      for (var i = 0; i < KEYS.length; i++) { var k = KEYS[i], d = k === 's' ? 1 : k === 'holo' ? 0.4 : 0; this.v[k] = this.t[k] = p[k] != null ? p[k] : d; this.vel[k] = 0; }
      if (p.faceUp === false) this.v.flip = this.t.flip = Math.PI;
      cards.push(this); this.sync();
    }
    // 目標を変える(ばねで追う)。delay フレーム待ってから。hop で跳ねる。faceUp で表裏
    Card.prototype.to = function (p) {
      if (p.delay > 0) { var c = {}; for (var k in p) c[k] = p[k]; c.at = frameNo + p.delay; c.delay = 0; this.queue.push(c); return this; }
      for (var i = 0; i < KEYS.length; i++) if (p[KEYS[i]] != null) this.t[KEYS[i]] = p[KEYS[i]];
      if (p.faceUp != null) this.t.flip = p.faceUp ? 0 : Math.PI;
      if (p.hop) this.vel.y += p.hop; if (p.spin) this.vel.yaw += p.spin; if (p.k) this.k = p.k;
      if (p.snap) for (var j = 0; j < KEYS.length; j++) { this.v[KEYS[j]] = this.t[KEYS[j]]; this.vel[KEYS[j]] = 0; }
      if (p.hand === null) this.hand = null;
      return this;
    };
    Card.prototype.sync = function () {
      var v = this.v, m = this.mesh; m.position.set(v.x, v.y + CT / 2 + 0.004, v.z);
      qa.setFromAxisAngle(ay, v.yaw); qb.setFromAxisAngle(ax, -Math.PI / 2 + v.pitch); qa.multiply(qb);
      qb.setFromAxisAngle(ay, v.roll + v.flip); qa.multiply(qb); qb.setFromAxisAngle(ax, v.tilt); qa.multiply(qb);
      m.quaternion.copy(qa); m.scale.setScalar(v.s);
      var u = m.material.uniforms; u.uHolo.value = v.holo; u.uGlow.value = v.glow; u.uSpot.value = v.spot;
      var h = Math.max(0, v.y), sh = this.shadow, l = U.uL1.value;
      sh.position.set(v.x + (v.x - l.x) * h / l.y * 0.9, 0.003 + this.order * 1e-5, v.z + (v.z - l.z) * h / l.y * 0.9 + Math.sin(v.pitch) * CH * 0.2 * v.s);
      sh.rotation.y = v.yaw; var ss = v.s * (1 + h * 0.22) * (1 - 0.35 * Math.abs(Math.sin(v.pitch))); sh.scale.set(ss, 1, ss);
      sh.material.opacity = 0.62 / (1 + h * 0.9) * U.uDim.value; sh.visible = v.y > -0.2 && this.mesh.visible;
    };
    Card.prototype.order = 0;
    Card.prototype.remove = function () { scene.remove(this.mesh); scene.remove(this.shadow); this.mesh.material.dispose(); this.shadow.material.dispose(); var i = cards.indexOf(this); if (i >= 0) cards.splice(i, 1); };
    Card.prototype.setFace = function (id) { this.id = id; var t = textures(id), u = this.mesh.material.uniforms; u.map.value = t.map; u.foil.value = t.foil; u.uFace.value = 1; };
    function addCard(id, p) { var c = new Card(id, p); c.order = cards.length; return c; }

    // ---- 手札(扇)とホバー ----
    var hands = [], pointer = null, hovered = null, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    // 手札を扇に並べる。hover: true でマウスに反応する
    function layoutHand(list, p) {
      p = p || {}; var hand = p.handObj || { list: list, p: p }; hand.list = list; hand.p = p; if (hands.indexOf(hand) < 0) hands.push(hand);
      var n = list.length, sp = Math.min(p.spread || 1.05, (p.maxWidth || 9) / Math.max(1, n));
      for (var i = 0; i < n; i++) {
        var u = n > 1 ? i / (n - 1) - 0.5 : 0, c = list[i]; c.hand = hand; c.slot = i;
        c.home = { x: (p.x || 0) + u * sp * (n - 1), y: (p.y == null ? 0.7 : p.y) - Math.abs(u) * (p.arc == null ? 0.22 : p.arc) + i * 0.012, z: (p.z == null ? 3.3 : p.z) + Math.abs(u) * (p.arcZ == null ? 0.25 : p.arcZ), yaw: -u * (p.fan == null ? 0.34 : p.fan), pitch: p.pitch == null ? 0.95 : p.pitch, roll: 0, tilt: 0, s: p.s || 1, holo: p.holo == null ? 0.45 : p.holo, glow: 0, faceUp: p.faceUp !== false, delay: p.stagger ? i * p.stagger : 0 };
        c.to(c.home);
      }
      return hand;
    }
    function setPointer(x, y) { pointer = x == null ? null : { x: x, y: y }; }
    function updateHover() {
      var hit = null, uvx = 0, uvy = 0;
      if (pointer) {
        ndc.set(pointer.x / W * 2 - 1, -(pointer.y / H * 2 - 1)); ray.setFromCamera(ndc, camera);
        var pool = []; for (var h = 0; h < hands.length; h++) if (hands[h].p.hover) for (var i = 0; i < hands[h].list.length; i++) pool.push(hands[h].list[i].mesh);
        var its = ray.intersectObjects(pool, false);
        if (its.length) { for (var c = 0; c < cards.length; c++) if (cards[c].mesh === its[0].object) hit = cards[c]; var lp = hit.mesh.worldToLocal(its[0].point.clone()); uvx = lp.x / CW; uvy = lp.y / CH; }
      }
      if (hit !== hovered) { if (api.onHover) api.onHover(hit, hovered); hovered = hit; }
      for (var k = 0; k < hands.length; k++) {
        var hd = hands[k]; if (!hd.p.hover) continue;
        for (var j = 0; j < hd.list.length; j++) {
          var cd = hd.list[j], hm = cd.home; if (!hm || cd.hand !== hd || cd.busy) continue;
          if (cd === hovered) { cd.t.y = hm.y + 0.55; cd.t.z = hm.z - 0.12; cd.t.s = hm.s * 1.13; cd.t.roll = uvx * 0.85; cd.t.tilt = -uvy * 0.6; cd.t.yaw = hm.yaw * 0.3; cd.t.holo = 1; cd.t.glow = 0.3; }
          else { var push = hovered && hovered.hand === hd ? (cd.slot < hovered.slot ? -0.16 : 0.16) / Math.max(1, Math.abs(cd.slot - hovered.slot)) : 0; cd.t.x = hm.x + push; cd.t.y = hm.y; cd.t.z = hm.z; cd.t.s = hm.s; cd.t.roll = 0; cd.t.tilt = 0; cd.t.yaw = hm.yaw; cd.t.holo = hm.holo; cd.t.glow = 0; }
          if (cd === hovered) cd.t.x = hm.x;
        }
      }
    }

    // ---- 粒(金の粉) ----
    var PN = o.particles || 900, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 4), pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN), pMax = new Float32Array(PN), pSize = new Float32Array(PN), pi = 0;
    var pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('col', new THREE.BufferAttribute(pCol, 4)); pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
    var pMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: H * PR } },
      vertexShader: 'attribute vec4 col; attribute float size; varying vec4 vC; uniform float uPx; void main(){ vC = col; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = size * uPx / -mv.z; }',
      fragmentShader: 'varying vec4 vC; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p); float a = smoothstep(.5, .0, d); float star = max(0., 1. - abs(p.x) * 9.) * max(0., 1. - abs(p.y) * 2.2) + max(0., 1. - abs(p.y) * 9.) * max(0., 1. - abs(p.x) * 2.2); gl_FragColor = vec4(vC.rgb * (a * a * 1.3 + star * .25) * vC.a, 1.); }' });
    var points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
    var seed = 12345; function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    // 粒を散らす。color は [r,g,b](1 を超えるとにじむ)
    function burst(x, y, z, n, p) {
      p = p || {}; var col = p.color || [2.4, 1.5, 0.45], sp = p.speed || 3.2;
      for (var i = 0; i < n; i++) {
        var k = pi; pi = (pi + 1) % PN; var a = rnd() * 6.2832, e = (p.flat ? 0.15 : 0.2) + rnd() * (p.flat ? 0.5 : 1.2), s = sp * (0.35 + rnd());
        pPos[k * 3] = x + (rnd() - 0.5) * (p.spread || 0.3); pPos[k * 3 + 1] = y + (rnd() - 0.5) * 0.2; pPos[k * 3 + 2] = z + (rnd() - 0.5) * (p.spread || 0.3);
        pVel[k * 3] = Math.cos(a) * Math.cos(e) * s; pVel[k * 3 + 1] = Math.sin(e) * s * (p.up || 1); pVel[k * 3 + 2] = Math.sin(a) * Math.cos(e) * s;
        pLife[k] = pMax[k] = (p.life || 1.1) * (0.5 + rnd()); pSize[k] = (p.size || 0.07) * (0.25 + rnd() * rnd() * 2.6);
        var w = rnd() < 0.25 ? 1.6 : 1; pCol[k * 4] = col[0] * w; pCol[k * 4 + 1] = col[1] * w; pCol[k * 4 + 2] = col[2] * w; pCol[k * 4 + 3] = 1;
      }
    }
    function updateParticles(dt) {
      for (var k = 0; k < PN; k++) {
        if (pLife[k] <= 0) { pCol[k * 4 + 3] = 0; continue; }
        pLife[k] -= dt; pVel[k * 3 + 1] -= 4.2 * dt; var dr = Math.exp(-1.5 * dt); pVel[k * 3] *= dr; pVel[k * 3 + 1] *= dr; pVel[k * 3 + 2] *= dr;
        pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
        if (pPos[k * 3 + 1] < 0.02) { pPos[k * 3 + 1] = 0.02; pVel[k * 3 + 1] *= -0.3; if (pLife[k] > 0.18) pLife[k] = 0.18; }   // 卓に落ちた粒はすぐ消す(残るとごみに見える)
        var t = pLife[k] / pMax[k]; pCol[k * 4 + 3] = Math.min(1, t * 2.5) * (0.65 + 0.35 * Math.sin(pLife[k] * 40 + k));
      }
      pGeo.attributes.position.needsUpdate = true; pGeo.attributes.col.needsUpdate = true; pGeo.attributes.size.needsUpdate = true;
    }

    // ---- カメラ ----
    var CAMS = {
      play: { pos: [0.9, 6.9, 6.9], look: [0.9, 0, 0.92], fov: 36 },
      hand: { pos: [-1.0, 3.9, 8.9], look: [0.75, 0.75, 2.3], fov: 34 },
      beauty: { pos: [-4.4, 2.5, 6.6], look: [1.2, 0.75, 1.6], fov: 30 },
      yaku: { pos: [0, 5.0, 8.8], look: [0, 1.95, 0], fov: 34 },
      lab: { pos: [0, 10.6, 9.4], look: [0, 0, -2.2], fov: 36 },
      labrun: { pos: [-8.6, 3.4, 9.2], look: [0.4, 1.0, 1.4], fov: 32 },
      low: { pos: [5.2, 1.9, 5.2], look: [-0.6, 0.4, 0.2], fov: 32 }
    };
    var cam = { pos: new THREE.Vector3(0.9, 6.9, 6.9), look: new THREE.Vector3(0.9, 0, 0.92), fov: 36 }, camT = CAMS.play, camSpeed = 3, shakeAmt = 0, shakeT = 0;
    function setCamera(c, p) { camT = typeof c === 'string' ? (CAMS[c] || CAMS.play) : c; camSpeed = (p && p.speed) || 3; if (p && p.snap) { cam.pos.fromArray(camT.pos); cam.look.fromArray(camT.look); cam.fov = camT.fov; } }
    function shake(a) { shakeAmt = Math.max(shakeAmt, a); }
    function updateCamera(dt, time) {
      var k = 1 - Math.exp(-camSpeed * dt), tp = typeof camT === 'function' ? camT(time) : camT;
      cam.pos.x += (tp.pos[0] - cam.pos.x) * k; cam.pos.y += (tp.pos[1] - cam.pos.y) * k; cam.pos.z += (tp.pos[2] - cam.pos.z) * k;
      cam.look.x += (tp.look[0] - cam.look.x) * k; cam.look.y += (tp.look[1] - cam.look.y) * k; cam.look.z += (tp.look[2] - cam.look.z) * k; cam.fov += ((tp.fov || 36) - cam.fov) * k;
      shakeAmt *= Math.exp(-7 * dt); shakeT += dt * 55;
      var sx = Math.sin(shakeT * 1.3) * shakeAmt + Math.sin(time * 0.31) * 0.02, sy = Math.cos(shakeT * 1.7) * shakeAmt + Math.sin(time * 0.23 + 1) * 0.015;
      camera.position.set(cam.pos.x + sx, cam.pos.y + sy, cam.pos.z); camera.lookAt(cam.look.x + sx * 0.5, cam.look.y + sy * 0.5, cam.look.z);
      if (Math.abs(camera.fov - cam.fov) > 0.001) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    }

    // ---- 後処理(にじみ・色・周辺減光・粒) ----
    var rw = Math.round(W * PR), rh = Math.round(H * PR), HF = THREE.HalfFloatType;
    var rtMain = new THREE.WebGLRenderTarget(rw, rh, { type: HF, samples: o.msaa == null ? 4 : o.msaa });
    var quadGeo = new THREE.PlaneGeometry(2, 2), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene(), quad = new THREE.Mesh(quadGeo, null); quad.frustumCulled = false; quadScene.add(quad);
    function rt(div) { return new THREE.WebGLRenderTarget(Math.max(2, rw >> div), Math.max(2, rh >> div), { type: HF, depthBuffer: false }); }
    var levels = [1, 2, 3, 4].map(function (d) { return { a: rt(d), b: rt(d) }; }), dofA = rt(1), dofB = rt(1);
    var mBright = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, uniforms: { t: { value: null }, uTh: { value: o.bloomThreshold == null ? 1.05 : o.bloomThreshold } }, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform float uTh; void main(){ vec3 c = min(texture2D(t, vUv).rgb, vec3(12.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uTh, uTh + .7, l), 1.); }' });
    var mBlur = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, vUv).rgb * .227; c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * .316; c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * .0703; gl_FragColor = vec4(c, 1.); }' });
    var mFinal = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, uniforms: { t: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, uBloom: { value: o.bloom == null ? 1 : o.bloom }, uGrain: { value: o.grain == null ? 0.03 : o.grain }, uTime: U.uTime, uFlash: { value: 0 }, uVig: { value: o.vignette == null ? 1 : o.vignette }, uExp: { value: o.exposure == null ? 1.1 : o.exposure }, uTilt: { value: o.tilt == null ? 1 : o.tilt }, dof: { value: null } },
      fragmentShader: ['varying vec2 vUv; uniform sampler2D t, b0, b1, b2, b3, dof; uniform float uBloom, uGrain, uTime, uFlash, uVig, uExp, uTilt;',
        'vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }',
        'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
        'void main(){ vec2 c = vUv - .5; float r2 = dot(c, c);',
        '  vec3 col = vec3(texture2D(t, vUv + c * r2 * .0018).r, texture2D(t, vUv).g, texture2D(t, vUv - c * r2 * .0018).b);',
        '  col = mix(col, texture2D(dof, vUv).rgb, smoothstep(.84, 1.02, vUv.y) * uTilt);',
        '  vec3 bl = texture2D(b0, vUv).rgb * .5 + texture2D(b1, vUv).rgb * .6 + texture2D(b2, vUv).rgb * .7 + texture2D(b3, vUv).rgb * .8; col += bl * uBloom * .34;',
        '  col *= uExp * (1. + uFlash); col *= 1. - uVig * smoothstep(.08, .8, r2 * 1.5) * .86;',
        '  col = aces(col); col = pow(col, vec3(1. / 2.2));',
        '  float l = dot(col, vec3(.3, .6, .1)); col = mix(vec3(l), col, 1.1); col = mix(col, col * vec3(1.03, .99, .95), .6);',   // 色の調整(少し暖かく)
        '  col += (h(vUv * 900. + fract(uTime) * 31.) - .5) * uGrain; gl_FragColor = vec4(col, 1.); }'].join('\n') });
    function pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }
    function render() {
      renderer.setRenderTarget(rtMain); renderer.render(scene, camera);
      var src = rtMain.texture;
      for (var i = 0; i < levels.length; i++) {
        var L = levels[i]; if (i === 0) { mBright.uniforms.t.value = src; pass(mBright, L.b); } else { mBlur.uniforms.t.value = levels[i - 1].a.texture; mBlur.uniforms.d.value.set(0, 0); pass(mBlur, L.b); }
        mBlur.uniforms.t.value = L.b.texture; mBlur.uniforms.d.value.set(1 / L.a.width, 0); pass(mBlur, L.a);
        mBlur.uniforms.t.value = L.a.texture; mBlur.uniforms.d.value.set(0, 1 / L.a.height); pass(mBlur, L.b);
        mBlur.uniforms.t.value = L.b.texture; mBlur.uniforms.d.value.set(1 / L.a.width, 0); pass(mBlur, L.a);
      }
      mBlur.uniforms.t.value = src; mBlur.uniforms.d.value.set(0, 0); pass(mBlur, dofA);
      for (var q = 0; q < 2; q++) { mBlur.uniforms.t.value = dofA.texture; mBlur.uniforms.d.value.set((1.6 + q * 1.4) / dofA.width, 0); pass(mBlur, dofB); mBlur.uniforms.t.value = dofB.texture; mBlur.uniforms.d.value.set(0, (1.6 + q * 1.4) / dofA.height); pass(mBlur, dofA); }
      var fu = mFinal.uniforms; fu.dof.value = dofA.texture; fu.t.value = src; fu.b0.value = levels[0].a.texture; fu.b1.value = levels[1].a.texture; fu.b2.value = levels[2].a.texture; fu.b3.value = levels[3].a.texture;
      pass(mFinal, null);
    }

    // ---- 役の演出 ----
    var fx = null, hitstop = 0, frameNo = 0, time = 0, dimT = 1;
    // 役ができた瞬間:一瞬止め → 札が並ぶ → 役名が 1 字ずつ → 得点を数え上げ。p = { cards, title, sub, points, unit, color, hold, onDone }
    function celebrate(p) {
      fx = { p: p, f: 0, saved: p.cards.map(function (c) { var s = {}; for (var k in c.t) s[k] = c.t[k]; return s; }), count: 0, hold: p.hold || 150 };
      hitstop = p.stop == null ? 9 : p.stop; shake(p.shake == null ? 0.16 : p.shake); mFinal.uniforms.uFlash.value = 0.9;
      if (api.onEvent) api.onEvent('stop', p);
      return fx;
    }
    function updateFx() {
      if (!fx) return; var p = fx.p, f = fx.f++, n = p.cards.length, i;
      if (f === 0) {
        dimT = 0.28; var sp = Math.min(1.45, 8.5 / n);
        for (i = 0; i < n; i++) { p.cards[i].busy = true; p.cards[i].to({ x: (i - (n - 1) / 2) * sp, y: 1.9 + (i % 2) * 0.1, z: 1.6, yaw: -(i - (n - 1) / 2) * 0.05, pitch: 1.1, roll: 0, tilt: 0, s: n > 6 ? 1.0 : 1.3, holo: 0.5, glow: 0.3, spot: 1, faceUp: true, delay: 1 + i * 4, hop: 3 }); }
      }
      for (i = 0; i < n; i++) if (f === 8 + i * 4) { var c = p.cards[i]; burst(c.t.x, c.t.y + 0.3, c.t.z + 0.2, 26, { speed: 3.4 }); if (api.onEvent) api.onEvent('card', p, i); }
      for (i = 0; i < n; i++) { var cc = p.cards[i]; if (f > 20 + i * 4) { cc.t.roll = Math.sin(time * 1.7 + i) * 0.34; cc.t.tilt = Math.cos(time * 1.3 + i * 2) * 0.16; } }
      var tStart = 16 + n * 4; fx.tStart = tStart;
      if (f === tStart) { shake(0.22); burst(0, 3.2, 1.6, 120, { speed: 6, spread: 5, life: 1.6, size: 0.085 }); mFinal.uniforms.uFlash.value = 0.5; if (api.onEvent) api.onEvent('title', p); }
      if (f > tStart && f < tStart + 70 && f % 3 === 0) burst((rnd() - 0.5) * 9, 4.4 + rnd(), 1.4, 3, { speed: 1.2, up: -0.2, life: 1.8, size: 0.06 });
      var cs = tStart + 26, ce = cs + 34; fx.count = p.points == null ? 0 : Math.round(p.points * Math.min(1, Math.max(0, (f - cs) / (ce - cs))));
      if (f === ce && p.points != null) { shake(0.1); burst(0, 2.0, 2.6, 60, { speed: 4, spread: 3 }); if (api.onEvent) api.onEvent('count', p); }
      if (f >= tStart + fx.hold) {
        dimT = 1; for (i = 0; i < n; i++) { var s = fx.saved[i], c2 = p.cards[i]; c2.busy = false; s.spot = 0; s.glow = 0; c2.to(s); }
        var done = p.onDone; fx = null; if (done) done();
      }
    }
    // 役名と得点を 2D の canvas に描く(g は論理 W×H に合わせて拡大ずみの 2D コンテキスト)
    // 筆でひいた帯を 2D の canvas に描く(端は不ぞろい、尾はかすれる)。prog 0〜1 で左から伸びる
    function brush(g, x0, cy, w, h, color, prog, seedN, flecks) {
      var sd = seedN || 7; function jr() { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }
      var bw = w * Math.min(1, prog), N = 36, i;
      g.save(); g.beginPath(); g.moveTo(x0 - 6 - jr() * 10, cy - h * 0.2);
      for (i = 0; i <= N; i++) { var u = i / N; g.lineTo(x0 + bw * u, cy - h / 2 * (0.86 + 0.14 * Math.sin(u * 3.1)) + (jr() - 0.5) * h * 0.05 - Math.sin(u * Math.PI) * h * 0.03); }
      g.lineTo(x0 + bw + h * 0.25 + jr() * 14, cy - h * 0.28); g.lineTo(x0 + bw + h * 0.05, cy - h * 0.08); g.lineTo(x0 + bw + h * 0.42 + jr() * 18, cy + h * 0.06); g.lineTo(x0 + bw + h * 0.1, cy + h * 0.2); g.lineTo(x0 + bw + h * 0.3, cy + h * 0.4);
      for (i = N; i >= 0; i--) { var u2 = i / N; g.lineTo(x0 + bw * u2, cy + h / 2 * (0.9 + 0.1 * Math.cos(u2 * 2.3)) + (jr() - 0.5) * h * 0.06); }
      g.lineTo(x0 - 12 - jr() * 12, cy + h * 0.25); g.closePath();
      g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 16; g.shadowOffsetY = 5; g.fillStyle = color; g.fill(); g.shadowBlur = 0; g.shadowOffsetY = 0; g.clip();
      g.globalCompositeOperation = 'destination-out';   // かすれ(尾に向かって増える)
      for (i = 0; i < 22; i++) { var yy = cy - h / 2 + jr() * h, xs = x0 + bw * (0.78 + jr() * 0.3), len = bw * (0.05 + jr() * 0.16); g.fillStyle = 'rgba(0,0,0,' + (0.2 + jr() * 0.45) + ')'; g.fillRect(xs, yy, len, 0.6 + jr() * 1.6); }
      g.globalCompositeOperation = 'source-over';
      for (i = 0; i < (flecks || 0) * 0.5; i++) { var fs = 0.4 + jr() * jr() * 1.5; g.fillStyle = 'rgba(222,178,90,' + (0.1 + jr() * 0.4) + ')'; g.beginPath(); g.arc(x0 + jr() * bw, cy - h / 2 + jr() * h, fs, 0, 6.2832); g.fill(); }
      g.restore();
    }
    function drawOverlay(g) {
      if (!fx || fx.tStart == null) return; var p = fx.p, f = fx.f - fx.tStart; if (f < 0) return;
      var out = Math.max(0, (f - (fx.hold - 14)) / 14), al = 1 - out, title = p.title || '', n = title.length, size = Math.min(104, 640 / Math.max(3, n)), cx = W / 2, cy = H * 0.17;
      var font = o.font || '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
      g.save(); g.globalAlpha = al;
      // 点の単位。'pts' のように 1 字より長い単位は、そのぶん帯を広げ、数字を左へ寄せる('文' など 1 字なら前と同じ)
      var unit = p.unit || o.unit || (o.lang === 'en' ? 'pts' : '文'); g.font = '700 24px ' + font; var unitW = Math.max(24, g.measureText(unit).width);
      var ptsW = p.points != null ? 150 + (unitW - 24) : 0, full = n * size * 1.1 + 110 + ptsW, bh = size * 1.3, x0 = cx - full / 2;
      brush(g, x0, cy, full, bh, 'rgba(14,10,8,0.94)', f / 12, 11 + n, 170);
      cx = x0 + 60 + n * size * 0.55;
      // 役名:金箔の 1 色。1 字ずつ、上からすっと置く
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 ' + size + 'px ' + font;
      for (var k = 0; k < n; k++) {
        var t = (f - 5 - k * 5) / 11; if (t <= 0) continue; t = Math.min(1, t);
        var e = 1 + 0.9 * Math.pow(1 - t, 3), x3 = cx + (k - (n - 1) / 2) * size * 1.1 + 6, y3 = cy + 2 - 26 * Math.pow(1 - t, 2);
        g.save(); g.globalAlpha = al * t; g.translate(x3, y3); g.scale(e, e);
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(title[k], 2, 3); g.fillStyle = '#e6c06a'; g.fillText(title[k], 0, 0);
        g.restore();
      }
      // 得点:帯の中の右に、数え上げ(0 のあいだは出さない)
      if (p.points != null && fx.count > 0) {
        var bump = fx.count >= p.points ? 1 + 0.2 * Math.max(0, 1 - (f - 60) / 10) : 1;
        g.save(); g.translate(x0 + full - 34, cy + 6); g.scale(bump, bump); g.textAlign = 'right';
        g.font = '700 24px ' + font; g.fillStyle = '#e6c06a'; g.fillText(unit, 0, 12);
        g.font = '900 62px ' + font; g.fillStyle = '#f4ead2'; g.fillText('+' + fx.count, -(unitW + 6), 0);
        g.restore();
      }
      g.restore();
    }

    function update(dt) {
      dt = dt || 1 / 60; frameNo++; time += dt; U.uTime.value = time;
      mFinal.uniforms.uFlash.value *= 0.8; U.uDim.value += (dimT - U.uDim.value) * 0.14;
      updateCamera(dt, time); updateParticles(dt);
      if (hitstop > 0) { hitstop--; return; }   // 一瞬の止め:札は動かさない(カメラの揺れと粒だけ動く)
      updateFx(); camera.updateMatrixWorld(); updateHover();
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        while (c.queue.length && c.queue[0].at <= frameNo) c.to(c.queue.shift());
        for (var j = 0; j < KEYS.length; j++) { var k = KEYS[j], kk = K * c.k * (k === 'y' ? 1.25 : 1); c.vel[k] += (kk * (c.t[k] - c.v[k]) - D * Math.sqrt(c.k) * c.vel[k]) * dt; c.v[k] += c.vel[k] * dt; }
        if (c.v.y < 0 && c.t.y >= 0) { c.v.y = 0; if (c.vel.y < 0) c.vel.y *= -0.25; }
        c.sync();
      }
    }
    var api = { THREE: THREE, renderer: renderer, scene: scene, camera: camera, cards: cards, uniforms: U, cams: CAMS, size: { w: CW, h: CH, t: CT }, cardGeometry: cardGeo, cardMaterial: cardMaterial,
      brush: brush, table: table, addCard: addCard, layoutHand: layoutHand, pointer: setPointer, burst: burst, shake: shake, setCamera: setCamera, celebrate: celebrate, drawOverlay: drawOverlay, update: update, render: render,
      stop: function (n) { hitstop = n; }, flash: function (a) { mFinal.uniforms.uFlash.value = a; }, dim: function (a) { dimT = a; }, post: mFinal.uniforms,
      get hovered() { return hovered; }, get fx() { return fx; }, get frame() { return frameNo; }, get time() { return time; }, onHover: null, onEvent: null };
    return api;
  }
  root.CardHolo = { create: create };
})(typeof self !== 'undefined' ? self : this);
