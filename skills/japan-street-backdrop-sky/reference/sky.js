// sky.js — 時間帯(昼・夕方・夜)の空・光・影・霧・後処理をひとまとめにした部品。
// three.js(本体 + EffectComposer / RenderPass / ShaderPass / UnrealBloomPass / OutputPass)を先に読み込んでおく。
// 使い方:
//   const sky = JSB.createSky(THREE, renderer, scene, camera, { width: 1280, height: 720, pixelRatio: DPR });
//   sky.setTime(1);        // 0 = 昼、1 = 夕方、2 = 夜(とちゅうの値も可)
//   sky.update(1 / 60);    // 雲・星・粒を進める
//   sky.render();          // 後処理つきで描く(renderer.render の代わり)
//   sky.state              // { t, lamp(灯りの強さ 0〜1), sunDir, lightDir, sunColor, evening } を街の部品が読む
(function (root) {
  'use strict';
  const JSB = root.JSB = root.JSB || {};

  // 時間帯ごとの設定。色は sRGB の 16 進。ここを書き換えると空気が変わる
  JSB.SKY_PRESETS = [
    { // 0: 昼
      sun: [-0.64, 0.42, 0.3], sunCol: '#ffdfb0', sunInt: 4.4,
      hemiSky: '#9cbcff', hemiGnd: '#8a8468', hemiInt: 0.3, envInt: 0.45,
      top: '#3a6cb8', mid: '#86b2de', hor: '#d4e2ec', glow: '#fff4dc', glowAmt: 0.25,
      fog: '#bfd4ea', fogDen: 0.0013, cloudLit: '#ffffff', cloudDark: '#8a9ec0', cover: 0.5,
      stars: 0, moon: 0, exposure: 0.88, bloom: 0.2, rays: 0.0, lamp: 0.0, scatter: 0.15,
      shadowTint: [0.92, 0.97, 1.1], hiTint: [1.06, 1.0, 0.92], sat: 1.0, vig: 0.36
    },
    { // 1: 夕方(日の入り 30 分前)
      sun: [0.225, 0.168, -0.96], sunCol: '#ff9a48', sunInt: 4.5,
      hemiSky: '#b08ab4', hemiGnd: '#8a5236', hemiInt: 0.5, envInt: 0.7,
      top: '#2a3a74', mid: '#e0865c', hor: '#ffc06a', glow: '#ffac4e', glowAmt: 0.65,
      fog: '#d99a78', fogDen: 0.0019, cloudLit: '#ffb070', cloudDark: '#6a5078', cover: 0.46,
      stars: 0.04, moon: 0, exposure: 0.96, bloom: 0.22, rays: 0.5, lamp: 0.4, scatter: 0.16,
      shadowTint: [0.95, 0.94, 1.08], hiTint: [1.08, 1.0, 0.88], sat: 1.06, vig: 0.42
    },
    { // 2: 夜
      sun: [-0.29, 0.36, -0.89], sunCol: '#9bb6ff', sunInt: 0.75,   // 夜は月の光
      hemiSky: '#3a4c88', hemiGnd: '#1c2038', hemiInt: 0.78, envInt: 0.45,
      top: '#050a20', mid: '#0e1a46', hor: '#27336a', glow: '#6c7cc8', glowAmt: 0.3,
      fog: '#121a3a', fogDen: 0.0030, cloudLit: '#34447c', cloudDark: '#0a1030', cover: 0.56,
      stars: 1, moon: 1, exposure: 1.16, bloom: 0.5, rays: 0.0, lamp: 1.0, scatter: 0.2,
      shadowTint: [0.9, 0.96, 1.14], hiTint: [1.08, 1.0, 0.88], sat: 0.92, vig: 0.5
    }
  ];

  const SKY_VERT = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 0.0); gl_Position = projectionMatrix * vec4(p.xyz, 1.0); gl_Position.z = gl_Position.w; }';
  const SKY_FRAG = `
    uniform vec3 uTop, uMid, uHor, uGlow, uSunDir, uSunCol, uCloudLit, uCloudDark, uMoonDir;
    uniform float uGlowAmt, uCover, uStars, uMoon, uTime, uEnv, uSunDisc;
    varying vec3 vDir;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float hash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
    void main(){
      vec3 d = normalize(vDir);
      float h = max(d.y, 0.0);
      float sd = clamp(dot(d, uSunDir), 0.0, 1.0);
      // 空のグラデーション(地平線 → 中 → 天頂)。太陽の側は中の色が高くまで上がる
      float up = pow(sd, 3.0) * 0.16;
      vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.16 + up, h));
      col = mix(col, uTop, smoothstep(0.04 + up, 0.46 + up, h));
      // 太陽のまわりの光
      col += uGlow * uGlowAmt * (pow(sd, 5.0) * 0.30 + pow(sd, 28.0) * 0.55 + pow(sd, 220.0) * 1.6);
      // 雲(引きのばした fbm。太陽の側のふちが明るい)
      vec2 p = d.xz / (h + 0.13);
      float n = fbm(p * vec2(0.75, 1.9) + uTime * vec2(0.010, 0.004));
      float n2 = fbm(p * 5.3 + 7.3 - uTime * 0.008);
      float f = n * 0.66 + n2 * 0.34;
      float f3 = fbm(p * 14.0 + n * 3.0); f += (f3 - 0.5) * 0.12;
      float cov = smoothstep(uCover, uCover + 0.18, f) * smoothstep(0.0, 0.05, d.y);
      float thick = smoothstep(uCover + 0.05, uCover + 0.36, f);
      vec3 cc = mix(uCloudLit, uCloudDark, clamp(thick * 1.05 - pow(sd, 3.0) * 0.35, 0.0, 1.0));
      cc += uGlow * uGlowAmt * pow(sd, 5.0) * (1.0 - thick) * 0.7;
      cc = mix(cc, uHor, smoothstep(0.16, 0.0, h) * 0.6);
      col = mix(col, cc, cov * 0.92);
      // 星
      vec3 sp = d * 190.0; vec3 ce = floor(sp); float sh = hash3(ce);
      float star = step(0.9962, sh) * smoothstep(0.32, 0.0, length(fract(sp) - 0.5)) * (0.65 + 0.35 * sin(uTime * 2.5 + sh * 90.0));
      col += vec3(0.85, 0.9, 1.0) * star * uStars * 2.2 * (1.0 - cov) * smoothstep(0.02, 0.25, d.y);
      // 月
      float md = dot(d, uMoonDir);
      float moon = smoothstep(0.99962, 0.99972, md);
      col = mix(col, vec3(1.05, 1.03, 0.95) * (0.82 + 0.18 * noise(d.xy * 260.0)), moon * uMoon * (1.0 - cov * 0.7));
      col += vec3(0.35, 0.42, 0.7) * pow(max(md, 0.0), 900.0) * 0.5 * uMoon;
      // 太陽の円盤(環境マップを焼くときは消す)
      col += uSunCol * smoothstep(0.9996, 0.99992, sd) * uSunDisc * (1.0 - uEnv) * (1.0 - cov * 0.6);
      // 地平線より下は地平線の色に
      col = mix(col, uHor * 0.85, smoothstep(0.0, -0.06, d.y));
      if (uEnv > 0.5) col = min(col, vec3(6.0));
      gl_FragColor = vec4(col, 1.0);
    }`;

  const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  // 奥行きから、すき間の暗がり(AO)と、太陽の側のもやの光を足す
  const AO_FRAG = `
    uniform sampler2D tScene, tDepth; uniform mat4 uProjInv; uniform vec2 uProjScale; uniform float uAO, uScatterAmt; uniform vec3 uSunDirV, uScatter;
    varying vec2 vUv;
    vec3 viewPos(vec2 uv){ float z = texture2D(tDepth, uv).x; vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main(){
      vec3 col = texture2D(tScene, vUv).rgb;
      float z = texture2D(tDepth, vUv).x;
      if (z < 0.99999) {
        vec3 P = viewPos(vUv); float dist = -P.z;
        if (uAO > 0.0 && dist < 140.0) {
          vec3 N = normalize(cross(dFdx(P), dFdy(P)));
          float rad = 0.6, occ = 0.0, ang = ign(gl_FragCoord.xy) * 6.2832;
          vec2 sc = min(rad * uProjScale / dist, vec2(0.07));
          for (int i = 0; i < 16; i++) {
            float fi = (float(i) + 0.5) / 16.0, a = ang + float(i) * 2.39996;
            vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * sqrt(fi) * sc) - P;
            float d2 = dot(v, v);
            occ += max(dot(v, N) - 0.03 - dist * 0.002, 0.0) / (d2 + 0.02) * step(d2, rad * rad * 2.5);
          }
          float ao = clamp(1.0 - occ * (1.7 / 16.0), 0.0, 1.0);
          col *= mix(1.0, ao, uAO * smoothstep(140.0, 60.0, dist));
        }
        float s = pow(max(dot(normalize(P), uSunDirV), 0.0), 6.0);
        col += uScatter * uScatterAmt * s * (1.0 - exp(-dist * 0.007));
      }
      gl_FragColor = vec4(col, 1.0);
    }`;
  // 光の筋・色のにじみ・色の調整・ビネット・フィルムの粒
  const GRADE_FRAG = `
    uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uRay, uTime, uSat, uVig, uFade; uniform vec3 uRayCol, uShadowTint, uHiTint; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv, cc = uv - 0.5;
      float ca = dot(cc, cc) * 0.004;
      vec3 c = vec3(texture2D(tDiffuse, uv + cc * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - cc * ca).b);
      if (uRay > 0.001) {
        vec2 d = (uSun - uv) * (0.9 / 40.0); vec2 p = uv + d * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 acc = vec3(0.0); float w = 1.0;
        for (int i = 0; i < 40; i++) { p += d; vec3 s = min(texture2D(tDiffuse, clamp(p, 0.0, 1.0)).rgb, vec3(8.0)); float l = max(max(s.r, s.g), s.b); acc += s * smoothstep(1.4, 4.5, l) * w; w *= 0.966; }
        c += acc * uRayCol * (uRay / 40.0);
      }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c, c * uShadowTint, smoothstep(0.4, 0.0, l) * 0.6);
      c = mix(c, c * uHiTint, smoothstep(0.5, 2.0, l) * 0.6);
      c = mix(vec3(l), c, uSat);
      c = max(c, 0.0);
      float v = smoothstep(1.0, 0.3, length(cc * vec2(1.0, 1.2))); c *= mix(1.0 - uVig, 1.0, v);
      c *= 1.0 + (hash(uv * 1531.0 + fract(uTime) * 17.0) - 0.5) * 0.07;
      c *= 1.0 - uFade;
      gl_FragColor = vec4(c, 1.0);
    }`;

  JSB.createSky = function (THREE, renderer, scene, camera, opt) {
    opt = Object.assign({ width: 1280, height: 720, pixelRatio: 1, shadowSize: 4096, shadowBox: { min: [-50, -1, -120], max: [50, 14, 30] }, ao: 0.6, envMap: true, time: 1, presets: JSB.SKY_PRESETS }, opt || {});
    const V3 = THREE.Vector3, C = THREE.Color;
    const P = opt.presets.map(p => { const o = {}; for (const k in p) o[k] = typeof p[k] === 'string' ? new C(p[k]) : Array.isArray(p[k]) ? new V3(p[k][0], p[k][1], p[k][2]) : p[k]; o.sun.normalize(); return o; });
    const cur = {}; for (const k in P[0]) cur[k] = (P[0][k].clone ? P[0][k].clone() : P[0][k]);
    const W = opt.width, H = opt.height;
    let PR = opt.pixelRatio, t = -1, time = 0, envT = -9, envRT = null, fade = 0;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

    // ---- 空 ----
    const skyU = { uTop: { value: new C() }, uMid: { value: new C() }, uHor: { value: new C() }, uGlow: { value: new C() }, uSunDir: { value: new V3(0, 1, 0) }, uSunCol: { value: new C() },
      uCloudLit: { value: new C() }, uCloudDark: { value: new C() }, uMoonDir: { value: P[2].sun.clone() }, uGlowAmt: { value: 1 }, uCover: { value: 0.5 }, uStars: { value: 0 }, uMoon: { value: 0 },
      uTime: { value: 0 }, uEnv: { value: 0 }, uSunDisc: { value: 1 } };
    const skyMat = new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
    const skyGeo = new THREE.SphereGeometry(1, 48, 24);
    const skyMesh = new THREE.Mesh(skyGeo, skyMat); skyMesh.frustumCulled = false; skyMesh.renderOrder = -10; scene.add(skyMesh);
    const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(skyGeo, skyMat));
    const pmrem = opt.envMap ? new THREE.PMREMGenerator(renderer) : null;

    // ---- 光 ----
    const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true;
    sun.shadow.mapSize.set(opt.shadowSize, opt.shadowSize / 2); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.5;
    scene.add(sun); scene.add(sun.target);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5); scene.add(hemi);
    scene.fog = new THREE.FogExp2(0xffffff, 0.003);
    const box = opt.shadowBox, lightDir = new V3(0, 1, 0), sunDir = new V3(0, 1, 0);
    const tmpM = new THREE.Matrix4(), tmpV = new V3(), ctr = new V3((box.min[0] + box.max[0]) / 2, 0, (box.min[2] + box.max[2]) / 2);
    function fitShadow() {   // 影を落とす範囲(箱)を、光の向きから見てちょうど収まるように合わせる
      const d = tmpV.copy(lightDir); if (d.y < 0.05) { d.y = 0.05; d.normalize(); }
      sun.position.copy(ctr).addScaledVector(d, 400); sun.target.position.copy(ctr); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
      tmpM.lookAt(sun.position, ctr, new V3(0, 1, 0)); tmpM.setPosition(sun.position); tmpM.invert();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; const v = new V3();
      for (let i = 0; i < 8; i++) { v.set(i & 1 ? box.max[0] : box.min[0], i & 2 ? box.max[1] : box.min[1], i & 4 ? box.max[2] : box.min[2]).applyMatrix4(tmpM);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
      const cam = sun.shadow.camera; cam.left = x0; cam.right = x1; cam.bottom = y0; cam.top = y1; cam.near = Math.max(1, -z1 - 60); cam.far = -z0 + 10; cam.updateProjectionMatrix();
    }

    // ---- 後処理 ----
    let rt = null, composer = null, aoPass, bloom, grade;
    function build() {
      if (rt) { rt.dispose(); composer.dispose && composer.dispose(); }
      const w = Math.round(W * PR), h = Math.round(H * PR);
      rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h) });
      composer = new THREE.EffectComposer(renderer); composer.setPixelRatio(PR); composer.setSize(W, H);
      aoPass = new THREE.ShaderPass({ uniforms: { tScene: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uProjScale: { value: new THREE.Vector2() }, uAO: { value: opt.ao },
        uScatterAmt: { value: 0 }, uSunDirV: { value: new V3() }, uScatter: { value: new C() } }, vertexShader: QUAD_VERT, fragmentShader: AO_FRAG });
      aoPass.material.extensions = { derivatives: true };
      aoPass.uniforms.tScene.value = rt.texture; aoPass.uniforms.tDepth.value = rt.depthTexture;
      composer.addPass(aoPass);
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(W, H), 0.4, 0.55, 1.0); composer.addPass(bloom);
      grade = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uRay: { value: 0 }, uTime: { value: 0 }, uSat: { value: 1 }, uVig: { value: 0.4 }, uFade: { value: 0 },
        uRayCol: { value: new C() }, uShadowTint: { value: new V3(1, 1, 1) }, uHiTint: { value: new V3(1, 1, 1) } }, vertexShader: QUAD_VERT, fragmentShader: GRADE_FRAG });
      composer.addPass(grade);
      composer.addPass(new THREE.OutputPass());
      const fxaa = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2(1 / (W * PR), 1 / (H * PR)) } }, vertexShader: QUAD_VERT, fragmentShader: `
        uniform sampler2D tDiffuse; uniform vec2 uPx; varying vec2 vUv; float lu(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
        void main(){ vec3 m = texture2D(tDiffuse, vUv).rgb;
          float nw = lu(texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * uPx).rgb), ne = lu(texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * uPx).rgb), sw = lu(texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * uPx).rgb), se = lu(texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * uPx).rgb), lm = lu(m);
          float mn = min(lm, min(min(nw, ne), min(sw, se))), mx = max(lm, max(max(nw, ne), max(sw, se)));
          if (mx - mn < max(0.03, mx * 0.1)) { gl_FragColor = vec4(m, 1.0); return; }
          vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
          float red = max((nw + ne + sw + se) * 0.03125, 0.0078125), rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
          dir = clamp(dir * rcp, -8.0, 8.0) * uPx;
          vec3 a = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
          vec3 b = a * 0.5 + 0.25 * (texture2D(tDiffuse, vUv + dir * -0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);
          float lb = lu(b); gl_FragColor = vec4((lb < mn || lb > mx) ? a : b, 1.0); }` });
      composer.addPass(fxaa);
    }
    build();

    const state = { t: 1, lamp: 0, evening: 1, sunDir, lightDir, sunColor: new C(), fogColor: new C(), time: 0 };
    const ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    function setTime(nt) {
      nt = Math.max(0, Math.min(2, nt)); if (nt === t) return; t = nt;
      const i = Math.min(1, Math.floor(t)), k = ss(t - i), a = P[i], b = P[i + 1];
      for (const key in a) { if (key === 'sun') continue; const v = a[key]; if (v.isColor) cur[key].copy(v).lerp(b[key], k); else if (v.isVector3) cur[key].copy(v).lerp(b[key], k); else cur[key] = v + (b[key] - v) * k; }
      // 太陽の向き:昼 → 夕方は空を渡り、夕方 → 夜は沈む。夜の光は月から
      if (t <= 1) sunDir.copy(P[0].sun).lerp(P[1].sun, ss(t)).normalize();
      else sunDir.set(P[1].sun.x, P[1].sun.y + (-0.16 - P[1].sun.y) * (t - 1), P[1].sun.z).normalize();
      let inten;
      if (t <= 1) { lightDir.copy(sunDir); inten = cur.sunInt; cur.sunCol.copy(P[0].sunCol).lerp(P[1].sunCol, k); }
      else if (t < 1.45) { lightDir.copy(sunDir); const f = 1 - (t - 1) / 0.45; inten = P[1].sunInt * f * Math.sqrt(f); cur.sunCol.copy(P[1].sunCol).lerp(new C('#ff5a28'), 1 - f); }
      else { lightDir.copy(P[2].sun); inten = P[2].sunInt * ss((t - 1.5) / 0.5); cur.sunCol.copy(P[2].sunCol); }
      sun.color.copy(cur.sunCol); sun.intensity = inten; fitShadow();
      hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGnd); hemi.intensity = cur.hemiInt;
      scene.fog.color.copy(cur.fog); scene.fog.density = cur.fogDen;
      skyU.uTop.value.copy(cur.top); skyU.uMid.value.copy(cur.mid); skyU.uHor.value.copy(cur.hor); skyU.uGlow.value.copy(cur.glow); skyU.uGlowAmt.value = cur.glowAmt;
      skyU.uSunDir.value.copy(t < 1.45 ? sunDir : P[2].sun); skyU.uSunCol.value.copy(P[0].sunCol).lerp(P[1].sunCol, Math.min(1, t)).multiplyScalar(t <= 1 ? 40 : 40 * Math.max(0, 1 - (t - 1) * 2.4));
      skyU.uCloudLit.value.copy(cur.cloudLit); skyU.uCloudDark.value.copy(cur.cloudDark); skyU.uCover.value = cur.cover; skyU.uStars.value = cur.stars; skyU.uMoon.value = cur.moon;
      renderer.toneMappingExposure = cur.exposure;
      if ('environmentIntensity' in scene) scene.environmentIntensity = cur.envInt;
      bloom.strength = cur.bloom;
      state.t = t; state.lamp = cur.lamp; state.evening = Math.max(0, 1 - Math.abs(t - 1)); state.sunColor.copy(cur.sunCol).multiplyScalar(inten); state.fogColor.copy(cur.fog);
    }
    function update(dt) { time += dt; state.time = time; skyU.uTime.value = time; }
    const sp = new V3(), camDirV = new V3();
    function render() {
      skyMesh.position.copy(camera.position); skyMesh.scale.setScalar(camera.far * 0.9);
      if (pmrem && Math.abs(t - envT) > 0.03) {   // 空から環境マップを焼き直す(ガラスや金属の映り込みと、空からの回り込みの光)
        envT = t; skyU.uEnv.value = 1; const old = envRT; envRT = pmrem.fromScene(envScene, 0, 0.1, 10); skyU.uEnv.value = 0; scene.environment = envRT.texture; if (old) old.dispose();
      }
      camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      // 太陽の画面の位置(光の筋の中心)
      sp.copy(camera.position).addScaledVector(skyU.uSunDir.value, 1000).project(camera);
      camDirV.copy(skyU.uSunDir.value).transformDirection(camera.matrixWorldInverse);
      const front = camDirV.z < 0, off = Math.max(Math.abs(sp.x), Math.abs(sp.y));
      grade.uniforms.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      grade.uniforms.uRay.value = front ? cur.rays * Math.max(0, 1 - Math.max(0, off - 0.9) * 2.5) : 0;
      grade.uniforms.uRayCol.value.copy(cur.glow); grade.uniforms.uTime.value = time; grade.uniforms.uSat.value = cur.sat; grade.uniforms.uVig.value = cur.vig; grade.uniforms.uFade.value = fade;
      grade.uniforms.uShadowTint.value.copy(cur.shadowTint); grade.uniforms.uHiTint.value.copy(cur.hiTint);
      aoPass.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
      aoPass.uniforms.uProjScale.value.set(camera.projectionMatrix.elements[0] * 0.5, camera.projectionMatrix.elements[5] * 0.5);
      aoPass.uniforms.uSunDirV.value.copy(camDirV); aoPass.uniforms.uScatter.value.copy(cur.glow); aoPass.uniforms.uScatterAmt.value = cur.scatter * (t < 1.45 ? 0.55 : 0.12);
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
      composer.render();
    }
    function resize(pr) { PR = pr; renderer.setPixelRatio(pr); renderer.setSize(W, H, false); build(); bloom.strength = cur.bloom; }
    setTime(opt.time);
    return { setTime, update, render, resize, state, sun, hemi, presets: P, current: cur, setFade: f => { fade = f; }, setAO: a => { aoPass.uniforms.uAO.value = a; },
      get bloom() { return bloom; }, get grade() { return grade; }, get skyUniforms() { return skyU; } };
  };
})(typeof window !== 'undefined' ? window : globalThis);
