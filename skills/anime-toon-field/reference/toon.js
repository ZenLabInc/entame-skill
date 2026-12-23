// toon.js — three.js の場面を「アニメ調」にする土台の部品。
//   ・セルの陰影(2〜3 段):場面にある普通の質感(Lambert / Phong / Standard)の光の計算に、段をつける処理を差し込む
//   ・輪郭線:奥行きと面の向きの差から、後処理で細い色つきの線を引く
//   ・リムライト(逆光のふちの光)、流れる雲の影、色の調整(にじむ光・彩度・影と明るい所の色・ビネット)
//   ・「アニメ調の強さ」のつまみ:0 = 普通の 3D、1 = アニメ調
// three.js の本体だけで動く(後処理の追加の道具は要らない)。three.js のあとに <script src="toon.js"></script> で読む。
// 使い方:
//   const toon = ATF.createToon(THREE, renderer, scene, camera, { width: 1280, height: 720, pixelRatio: DPR, sun: 太陽の DirectionalLight });
//   toon.apply(scene);          // 場面の質感をセルの陰影に対応させる(物を足したら、もう一度呼ぶ)
//   toon.setStrength(1);        // 0 = 普通の 3D 〜 1 = アニメ調
//   毎フレーム: toon.update(dt); toon.render();   // renderer.render(scene, camera) の代わり
(function (root) {
  'use strict';
  const ATF = root.ATF = root.ATF || {};

  // 部品どうしで共有する値(アニメ調の強さ・時間・風)。どの部品を先に読んでもよい
  ATF.getShared = ATF.getShared || function (THREE) {
    if (!ATF.shared) ATF.shared = { uToon: { value: 1 }, uAtfTime: { value: 0 }, uAtfWind: { value: 0.35 }, uAtfWindDir: { value: new THREE.Vector2(0.86, 0.5) }, light: null, clock: null,
      advance(who, dt) { if (!this.clock || this.clock === who) { this.clock = who; this.uAtfTime.value += dt || 0; } } };   // 時間を進めるのは、最初に update を呼んだ部品だけ
    return ATF.shared;
  };

  // 質感のシェーダーに、部品のコードを差し込む共通の道具(field.js にも同じものがある)
  const PARS = '\nuniform float uToon, uAtfTime, uAtfWind; uniform vec2 uAtfWindDir; varying vec3 vAtfW;\n' +
    'float atfH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
    'float atfN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(atfH(i), atfH(i + vec2(1.0, 0.0)), f.x), mix(atfH(i + vec2(0.0, 1.0)), atfH(i + vec2(1.0, 1.0)), f.x), f.y); }\n';
  ATF.inject = ATF.inject || function (THREE, shader, x) {
    x = x || {};
    const sh = ATF.getShared(THREE);
    shader.uniforms.uToon = sh.uToon; shader.uniforms.uAtfTime = sh.uAtfTime; shader.uniforms.uAtfWind = sh.uAtfWind; shader.uniforms.uAtfWindDir = sh.uAtfWindDir;
    if (x.uniforms) Object.assign(shader.uniforms, x.uniforms);
    let v = shader.vertexShader, f = shader.fragmentShader;
    v = v.replace('#include <common>', '#include <common>' + PARS + (x.vertexPars || ''));
    if (x.vertexColor) v = v.replace('#include <color_vertex>', '#include <color_vertex>\n' + x.vertexColor);
    if (x.vertexNormal) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + x.vertexNormal);
    if (x.vertexBegin) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + x.vertexBegin);
    v = v.replace('#include <project_vertex>', 'vec4 atfW4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\natfW4 = instanceMatrix * atfW4;\n#endif\natfW4 = modelMatrix * atfW4; vAtfW = atfW4.xyz;\n' + (x.vertexEnd || '') + '\n#include <project_vertex>');
    f = f.replace('#include <common>', '#include <common>' + PARS + (x.fragmentPars || ''));
    if (x.fragmentColor) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + x.fragmentColor);
    if (x.keepNormal) f = f.replace('#include <normal_fragment_maps>', '#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif\n#include <normal_fragment_maps>');
    if (x.fragmentLight) f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + x.fragmentLight);
    shader.vertexShader = v; shader.fragmentShader = f;
  };

  // セルの陰影:光の当たり具合(影マップの影・雲の影こみ)を 0〜1 に直し、段にする
  const TOON_VPARS = 'uniform float uToonCloud, uToonCloudScale, uToonCloudSpeed; varying float vAtfCloud;\n';
  const TOON_VEND = 'vec2 atfC = vAtfW.xz * uToonCloudScale - uAtfWindDir * uAtfTime * uToonCloudSpeed;\n' +
    'vAtfCloud = 1.0 - uToonCloud * smoothstep(0.57, 0.63, atfN(atfC) * 0.65 + atfN(atfC * 2.3 + 5.0) * 0.35);\n';
  const TOON_FPARS = 'uniform float uToonRef, uToonSoft, uToonRimAmt; uniform vec3 uToonSun, uToonShade, uToonRimCol, uToonSunDirV; uniform vec2 uToonBands; varying float vAtfCloud;\n';
  const TOON_FLIGHT = `{
    const vec3 ATF_LUM = vec3(0.2126, 0.7152, 0.0722);
    vec3 atfAlb = diffuseColor.rgb;
    float atfX = dot(reflectedLight.directDiffuse, ATF_LUM) / ((dot(atfAlb, ATF_LUM) * RECIPROCAL_PI + 1e-5) * uToonRef);
    float atfB1 = smoothstep(uToonBands.x - uToonSoft, uToonBands.x + uToonSoft, atfX);
    float atfB2 = smoothstep(uToonBands.y - uToonSoft, uToonBands.y + uToonSoft, atfX);
    vec3 atfLit = atfAlb * RECIPROCAL_PI * uToonSun * atfB1 * (0.9 + 0.1 * atfB2);
    vec3 atfV = normalize(vViewPosition);
    float atfFr = 1.0 - max(dot(normal, atfV), 0.0);
    float atfRim = smoothstep(0.50, 0.56, atfFr * clamp(dot(normal, uToonSunDirV) + 0.35 + 0.55 * max(-uToonSunDirV.z, 0.0), 0.0, 1.0));   // 太陽が物の向こうにあるとき(逆光)は、ふち全体が光る
    atfLit += uToonRimCol * (0.35 + 0.65 * atfAlb) * atfRim * uToonRimAmt;
    vec3 atfSh = atfAlb * uToonShade;
    atfLit = mix(atfLit, atfSh * atfB1, (1.0 - smoothstep(0.35, 0.65, vAtfCloud)) * 0.7);   // 雲の影は、物の影より薄い中間の色
    vec3 atfAmb = atfSh * (1.0 - atfB1);
    reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse * mix(1.0, vAtfCloud, 0.35), atfLit, uToon);
    reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, atfAmb, uToon);
    reflectedLight.directSpecular *= 1.0 - uToon;
    reflectedLight.indirectSpecular *= 1.0 - uToon;
  }`;

  const QUAD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  // 輪郭線:輪郭用に描いた「面の向き」と「奥行き」の、となりとの差を見る
  const OUTLINE_F = `
    uniform sampler2D tColor, tDepth, tNorm, tNDepth;
    uniform vec2 uRes; uniform float uNear, uFar, uLine, uToon, uLineAmt, uDepthTh, uNormTh, uFade0, uFade1; uniform vec3 uLineTint;
    varying vec2 vUv;
    float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float dn(vec2 uv){ return lin(texture2D(tNDepth, uv).r); }
    vec3 nn(vec2 uv){ return texture2D(tNorm, uv).rgb * 2.0 - 1.0; }
    void main(){
      vec4 col = texture2D(tColor, vUv);
      vec2 px = uLine / uRes;
      float dC = dn(vUv);
      float d1 = dn(vUv + px), d2 = dn(vUv - px), d3 = dn(vUv + vec2(px.x, -px.y)), d4 = dn(vUv + vec2(-px.x, px.y));
      float dmin = min(dC, min(min(d1, d2), min(d3, d4)));
      vec3 nC = nn(vUv);
      float graze = 1.0 - clamp(abs(nC.z), 0.0, 1.0);
      float dd = (abs(d1 - d2) + abs(d3 - d4)) / dmin;
      float eD = smoothstep(uDepthTh, uDepthTh * 1.8, dd / (1.0 + 14.0 * graze * graze));
      float nd = (1.0 - dot(nn(vUv + px), nn(vUv - px))) + (1.0 - dot(nn(vUv + vec2(px.x, -px.y)), nn(vUv + vec2(-px.x, px.y))));
      float eN = smoothstep(uNormTh, uNormTh * 2.2, nd);
      float e = max(eD, eN);
      e *= (1.0 - smoothstep(uFade0, uFade1, dmin)) * mix(1.0, 0.32, smoothstep(10.0, 48.0, dmin));   // 遠くの細い物が線でつぶれないように
      float dm = lin(texture2D(tDepth, vUv).r);
      e *= step(dmin * 0.997 - 0.03, dm);            // 線を引かない物(草など)が手前にあるときは引かない
      float l = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 lineCol = mix(col.rgb, vec3(l), 0.25) * uLineTint;
      col.rgb = mix(col.rgb, lineCol, e * uToon * uLineAmt);
      gl_FragColor = col;
    }`;
  const BRIGHT_F = `
    uniform sampler2D tColor; uniform vec2 uTexel; uniform float uThr; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tColor, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tColor, vUv + uTexel * vec2(1.0, -1.0)).rgb
             + texture2D(tColor, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tColor, vUv + uTexel * vec2(1.0, 1.0)).rgb;
      c *= 0.25; float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(min(c * smoothstep(uThr, uThr + 0.35, l), vec3(4.0)), 1.0);
    }`;
  const BLUR_F = `
    uniform sampler2D tColor; uniform vec2 uDir; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tColor, vUv).rgb * 0.227;
      c += (texture2D(tColor, vUv + uDir * 1.385).rgb + texture2D(tColor, vUv - uDir * 1.385).rgb) * 0.316;
      c += (texture2D(tColor, vUv + uDir * 3.231).rgb + texture2D(tColor, vUv - uDir * 3.231).rgb) * 0.070;
      gl_FragColor = vec4(c, 1.0);
    }`;
  // 仕上げ:アニメ調はにじむ光・彩度・影と明るい所の色を整えてそのまま出す。0 のときは普通の 3D の見え方(ACES)
  const FINAL_F = `
    uniform sampler2D tColor, tBloom; uniform float uToon, uBloom, uExposure, uSat, uVig, uContrast; uniform vec3 uShadowTint, uHiTint; uniform vec2 uTexel;
    varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 shoulder(vec3 x){ const float a = 0.8; vec3 y = a + (1.0 - a) * tanh((x - a) / (1.0 - a)); return mix(x, y, step(a, x)); }
    vec3 toSRGB(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main(){
      vec3 hdr = (texture2D(tColor, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(0.5, -0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(0.5, 0.5)).rgb) * 0.25;   // 大きく描いた絵を 4 点でならして縮める
      vec3 bl = texture2D(tBloom, vUv).rgb;
      vec3 plain = aces(hdr * 0.82);
      vec3 a = (hdr + bl * uBloom) * uExposure;
      float l = dot(a, vec3(0.2126, 0.7152, 0.0722));
      a = mix(vec3(l), a, uSat);
      a *= mix(uShadowTint, uHiTint, smoothstep(0.03, 0.6, l));
      a = (a - 0.18) * uContrast + 0.18;
      a = shoulder(max(a, 0.0));
      vec2 q = vUv - 0.5;
      a *= 1.0 - uVig * smoothstep(0.35, 0.95, length(q * vec2(1.0, 0.8)) * 1.25);
      vec3 c = mix(plain, a, uToon);
      gl_FragColor = vec4(toSRGB(c), 1.0);
    }`;

  ATF.createToon = function (THREE, renderer, scene, camera, opt) {
    opt = opt || {};
    const sh = ATF.getShared(THREE);
    const W = opt.width || 1280, H = opt.height || 720;
    let pr = opt.pixelRatio || 1;
    // つまみ。作ったあとも toon.params.〜 を書き換えると次のフレームから変わる
    const P = Object.assign({
      bands: [0.14, 0.62],     // 影と地の色の境目・地の色と明るい段の境目(光の当たり具合 0〜1)
      soft: 0.012,             // 段の境目のやわらかさ(0 に近いほどくっきり)
      shade: '#b9bce6',        // 影の色(物の色にかける。青紫)
      shadeAmt: 0.9,          // 影の明るさ
      rim: '#fff3d0', rimAmt: 0.55,   // 逆光のふちの光
      line: 1.5,              // 輪郭線の太さ(論理ピクセル)
      lineAmt: 0.92,           // 輪郭線の濃さ
      lineTint: '#4a3a5e',     // 線の色(下の色にかける)
      lineFade: [90, 420],     // 線が薄れはじめる距離・消える距離
      depthTh: 0.035, normTh: 0.32,
      cloud: 1.0, cloudScale: 0.011, cloudSpeed: 0.02,   // 流れる雲の影(0 で切る)
      bloom: 0.12, bloomThr: 0.82,
      exposure: 1.0, sat: 1.1, contrast: 1.04, vig: 0.16,
      shadowTint: '#eef0ff', hiTint: '#fffdf4'
    }, opt.params || {});
    const C = h => new THREE.Color(h);
    const TU = {   // セルの陰影の共通の値
      uToonRef: { value: 1 }, uToonSoft: { value: P.soft }, uToonSun: { value: new THREE.Color(1, 1, 1) }, uToonShade: { value: new THREE.Color() },
      uToonRimCol: { value: new THREE.Color() }, uToonSunDirV: { value: new THREE.Vector3(0, 1, 0) }, uToonBands: { value: new THREE.Vector2() },
      uToonCloud: { value: 1 }, uToonCloudScale: { value: P.cloudScale }, uToonCloudSpeed: { value: P.cloudSpeed }
    };
    let sun = opt.sun || null;

    function patch(mat) {
      if (!mat || mat.userData.atfToon || !(mat.isMeshLambertMaterial || mat.isMeshPhongMaterial || mat.isMeshStandardMaterial || mat.isMeshToonMaterial)) return;
      mat.userData.atfToon = true;
      const x = mat.userData.atfExtra || {};
      const rim = { value: x.rim === undefined ? 1 : x.rim };
      mat.onBeforeCompile = shader => {
        ATF.inject(THREE, shader, Object.assign({}, x, {
          uniforms: Object.assign({}, x.uniforms || {}, TU, { uToonRimAmt: rim }),
          vertexPars: TOON_VPARS + (x.vertexPars || ''), vertexEnd: TOON_VEND + (x.vertexEnd || ''),
          fragmentPars: TOON_FPARS + (x.fragmentPars || ''), fragmentLight: TOON_FLIGHT
        }));
      };
      mat.customProgramCacheKey = () => 'atfT' + (x.key || '');
      mat.userData.atfRim = rim;
      mat.needsUpdate = true;
    }
    function apply(obj) {
      (obj || scene).traverse(o => { if (o.isMesh) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(patch); } if (!sun && o.isDirectionalLight) sun = o; });
    }

    // ---- 後処理の絵 ----
    const mk = (w, h, o) => new THREE.WebGLRenderTarget(w, h, Object.assign({ minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthBuffer: false }, o || {}));
    let rtMain, rtNorm, rtA, rtB1, rtB2;
    function build() {
      [rtMain, rtNorm, rtA, rtB1, rtB2].forEach(r => r && r.dispose());
      const ss = opt.superSample || Math.max(1, Math.min(2, 2 / pr));   // 線のぎざぎざを減らすため、大きく描いて縮める(細かい画面では等倍)
      const w = Math.round(W * pr * ss), h = Math.round(H * pr * ss);
      rtMain = mk(w, h, { depthBuffer: true, samples: opt.samples === undefined ? 4 : opt.samples });
      rtMain.depthTexture = new THREE.DepthTexture(w, h); rtMain.depthTexture.type = THREE.UnsignedIntType;
      rtNorm = mk(w, h, { depthBuffer: true, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      rtNorm.depthTexture = new THREE.DepthTexture(w, h); rtNorm.depthTexture.type = THREE.UnsignedIntType;
      rtA = mk(w, h);
      rtB1 = mk(Math.round(w / 4), Math.round(h / 4)); rtB2 = mk(Math.round(w / 4), Math.round(h / 4));
    }
    build();
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    const sm = (f, u) => new THREE.ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    const mOutline = sm(OUTLINE_F, { tColor: { value: null }, tDepth: { value: null }, tNorm: { value: null }, tNDepth: { value: null }, uRes: { value: new THREE.Vector2(W, H) },
      uNear: { value: 0.1 }, uFar: { value: 1000 }, uLine: { value: 1 }, uToon: sh.uToon, uLineAmt: { value: 1 }, uDepthTh: { value: 0.03 }, uNormTh: { value: 0.3 },
      uFade0: { value: 90 }, uFade1: { value: 400 }, uLineTint: { value: new THREE.Color() } });
    const mBright = sm(BRIGHT_F, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uThr: { value: 0.8 } });
    const mBlur = sm(BLUR_F, { tColor: { value: null }, uDir: { value: new THREE.Vector2() } });
    const mFinal = sm(FINAL_F, { tColor: { value: null }, tBloom: { value: null }, uToon: sh.uToon, uBloom: { value: 0.3 }, uExposure: { value: 1 }, uSat: { value: 1 },
      uVig: { value: 0.2 }, uContrast: { value: 1 }, uTexel: { value: new THREE.Vector2() }, uShadowTint: { value: new THREE.Color() }, uHiTint: { value: new THREE.Color() } });
    const normalMat = new THREE.MeshNormalMaterial();
    const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, quadCam); };

    const hidden = [], tmpV = new THREE.Vector3(), clearCol = new THREE.Color();
    function noLine(o) {
      if (o.isPoints || o.isLine || o.isSprite) return true;
      if (!o.isMesh) return false;
      if (o.userData.atfNoOutline) return true;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      return !!(m.userData.atfNoOutline || m.transparent || m.alphaTest > 0 || m.depthWrite === false || m.isShaderMaterial);
    }
    function update(dt) {
      sh.advance('toon', dt);
      const L = sh.light || {};   // 空の部品があれば、その光の色を使う
      if (sun) {
        TU.uToonSun.value.copy(sun.color).multiplyScalar(sun.intensity);
        tmpV.copy(sun.position).sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
        TU.uToonSunDirV.value.copy(tmpV);
      }
      const s = TU.uToonSun.value; TU.uToonRef.value = Math.max(1e-3, 0.2126 * s.r + 0.7152 * s.g + 0.0722 * s.b);
      TU.uToonShade.value.copy(L.shade ? L.shade : C(P.shade)).multiplyScalar(L.shadeAmt !== undefined ? L.shadeAmt : P.shadeAmt);
      TU.uToonRimCol.value.copy(L.rim ? L.rim : C(P.rim)).multiplyScalar(P.rimAmt * (L.rimAmt || 1));
      TU.uToonBands.value.set(P.bands[0], P.bands[1]); TU.uToonSoft.value = P.soft;
      TU.uToonCloud.value = P.cloud; TU.uToonCloudScale.value = P.cloudScale; TU.uToonCloudSpeed.value = P.cloudSpeed;
    }
    function render(target) {
      const oldAuto = renderer.autoClear; renderer.autoClear = true;
      camera.updateMatrixWorld();
      // 1. 場面をそのまま描く(明るさは線形のまま)
      renderer.setRenderTarget(rtMain); renderer.render(scene, camera);
      // 2. 輪郭線のための絵(面の向きと奥行き)。線を引かない物は隠す
      hidden.length = 0;
      scene.traverse(o => { if (o.visible && noLine(o)) { hidden.push(o); o.visible = false; } });
      const bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null; scene.overrideMaterial = normalMat;
      renderer.getClearColor(clearCol); const ca = renderer.getClearAlpha(); renderer.setClearColor(0x8080ff, 1);
      renderer.setRenderTarget(rtNorm); renderer.render(scene, camera);
      scene.overrideMaterial = null; scene.background = bg; scene.fog = fog; renderer.setClearColor(clearCol, ca);
      for (const o of hidden) o.visible = true;
      // 3. 線を重ねる
      const u = mOutline.uniforms;
      u.tColor.value = rtMain.texture; u.tDepth.value = rtMain.depthTexture; u.tNorm.value = rtNorm.texture; u.tNDepth.value = rtNorm.depthTexture;
      u.uNear.value = camera.near; u.uFar.value = camera.far; u.uLine.value = P.line; u.uLineAmt.value = P.lineAmt; u.uDepthTh.value = P.depthTh; u.uNormTh.value = P.normTh;
      u.uFade0.value = P.lineFade[0]; u.uFade1.value = P.lineFade[1]; u.uLineTint.value.set(P.lineTint);
      pass(mOutline, rtA);
      // 4. にじむ光
      mBright.uniforms.tColor.value = rtA.texture; mBright.uniforms.uTexel.value.set(1 / rtA.width, 1 / rtA.height); mBright.uniforms.uThr.value = P.bloomThr; pass(mBright, rtB1);
      for (let i = 0; i < 2; i++) {
        const r = (i + 1) * 1.3;
        mBlur.uniforms.tColor.value = rtB1.texture; mBlur.uniforms.uDir.value.set(r / rtB1.width, 0); pass(mBlur, rtB2);
        mBlur.uniforms.tColor.value = rtB2.texture; mBlur.uniforms.uDir.value.set(0, r / rtB1.height); pass(mBlur, rtB1);
      }
      // 5. 仕上げ
      const f = mFinal.uniforms;
      f.tColor.value = rtA.texture; f.tBloom.value = rtB1.texture; f.uBloom.value = P.bloom; f.uExposure.value = P.exposure * (sh.light && sh.light.exposure || 1);
      f.uSat.value = P.sat * (sh.light && sh.light.sat || 1); f.uVig.value = P.vig; f.uContrast.value = P.contrast; f.uTexel.value.set(1 / rtA.width, 1 / rtA.height);
      const L = sh.light || {}; if (L.shadowTint) f.uShadowTint.value.copy(L.shadowTint); else f.uShadowTint.value.set(P.shadowTint); if (L.hiTint) f.uHiTint.value.copy(L.hiTint); else f.uHiTint.value.set(P.hiTint);
      pass(mFinal, target || null);
      renderer.autoClear = oldAuto;
    }
    return {
      params: P, apply, patch, update, render,
      setStrength(v) { sh.uToon.value = Math.max(0, Math.min(1, v)); },
      get strength() { return sh.uToon.value; },
      setSun(light) { sun = light; },
      setRim(material, v) { if (material.userData.atfRim) material.userData.atfRim.value = v; else (material.userData.atfExtra = material.userData.atfExtra || {}).rim = v; },
      resize(pixelRatio) { pr = pixelRatio; build(); },
      dispose() { [rtMain, rtNorm, rtA, rtB1, rtB2].forEach(r => r.dispose()); }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
