// animesky.js — アニメの青空と入道雲、太陽の光と影、空気遠近の霧をまとめた部品。画像ファイルは使わない(空は 1 枚のシェーダー)。
// three.js の本体だけで動く。three.js のあとに <script src="animesky.js"></script> で読む。
// 使い方:
//   const sky = ATF.createSky(THREE, scene, { time: 0, shadowBox: { center: [0, 0, -20], size: 150 } });
//   sky.setTime(0.5);        // 0 = 夏の午後、1 = 夕方(とちゅうの値も可)
//   毎フレーム: sky.update(dt);
//   sky.sun                  // 影つきの太陽の光(toon.js に渡す)
//   toon.js と一緒に使うと、影の色・ふちの光・アニメ調の強さが自動でそろう(ATF.shared を通す)
(function (root) {
  'use strict';
  const ATF = root.ATF = root.ATF || {};
  ATF.getShared = ATF.getShared || function (THREE) {
    if (!ATF.shared) ATF.shared = { uToon: { value: 1 }, uAtfTime: { value: 0 }, uAtfWind: { value: 0.35 }, uAtfWindDir: { value: new THREE.Vector2(0.86, 0.5) }, light: null, clock: null,
      advance(who, dt) { if (!this.clock || this.clock === who) { this.clock = who; this.uAtfTime.value += dt || 0; } } };
    return ATF.shared;
  };

  // 時間帯ごとの色と光。色は sRGB の 16 進。ここを書き換えると空気が変わる
  ATF.SKY_PRESETS = [
    { // 0: 夏の午後 3 時
      sun: [-0.74, 0.6, 0.2], sunCol: '#fff3dc', sunInt: 3.2,
      top: '#2c66c2', mid: '#58a4ea', hor: '#d6f1fb', haze: '#d4effb', glow: 0.55,
      cloudLit: '#fbfdff', cloudMid: '#cfdff7', cloudShade: '#9fb0e4',
      hemiSky: '#bcd6ff', hemiGnd: '#9ab87a', hemiInt: 1.0,
      shade: '#b9bce6', shadeAmt: 0.9, rim: '#fff6d8', fog: '#c4e4f6', fogDen: 0.0017, exposure: 1.0, shadowTint: '#eef0ff', hiTint: '#fffdf4'
    },
    { // 1: 夕方
      sun: [0.46, 0.2, -0.866], sunCol: '#ffcfaa', sunInt: 2.3,
      top: '#2e3f96', mid: '#e58d8a', hor: '#ffd28c', haze: '#ffcb94', glow: 1.0,
      cloudLit: '#ffe6b4', cloudMid: '#f6a88e', cloudShade: '#b07a9e',
      hemiSky: '#c8a0c8', hemiGnd: '#a8784e', hemiInt: 0.9,
      shade: '#9a86d2', shadeAmt: 0.66, rim: '#ffcf86', rimAmt: 2.2, fog: '#f2b89a', fogDen: 0.0019, exposure: 1.0, shadowTint: '#dccfff', hiTint: '#ffe8d0', sat: 0.9
    }
  ];
  // 雲の置き場所(8 個まで):[方位(度。0 = -z の向き、右まわり)、幅(ラジアン)、高さ(仰角の tan)、底の高さ]。底の高さが 0.08 より上なら、空に浮かぶ底の平らな雲
  ATF.SKY_CLOUDS = [[-30, 0.40, 0.50, 0.015], [3, 0.24, 0.30, 0.02], [64, 0.36, 0.42, 0.02], [-82, 0.46, 0.30, 0.02], [128, 0.5, 0.46, 0.02], [-138, 0.5, 0.36, 0.02], [-24, 0.13, 0.12, 0.44], [54, 0.15, 0.14, 0.56]];

  const VERT = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 0.0); gl_Position = projectionMatrix * vec4(p.xyz, 1.0); gl_Position.z = gl_Position.w; }';
  const FRAG = `
    uniform vec3 uTop, uMid, uHor, uHaze, uSunDir, uSunCol, uCloudLit, uCloudMid, uCloudShade;
    uniform float uTime, uToon, uGlow, uSunAz, uSunEl, uPuff, uBand;
    uniform vec4 uCl[8];
    varying vec3 vDir;
    const float PI = 3.14159265;
    float h1(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h1(i), h1(i + vec3(1, 0, 0)), f.x), mix(h1(i + vec3(0, 1, 0)), h1(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(h1(i + vec3(0, 0, 1)), h1(i + vec3(1, 0, 1)), f.x), mix(h1(i + vec3(0, 1, 1)), h1(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    // まるいこぶ(セル状のノイズ)。入道雲のもこもこの元。空の「方位 × 高さ」の平面で計算する(立体で計算するより 3 倍軽い)
    vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
    // per = 横(方位)1 周ぶんの升目の数。升目の番号を per で折り返すので、真うしろ(方位 ±180 度)に継ぎ目が出ない
    float wor(vec2 p, float per){ vec2 i = floor(p), f = fract(p); float d = 1.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 g = vec2(float(x), float(y)); vec2 c = i + g; c.x = mod(c.x, per); vec2 r = g + h2(c) - f; d = min(d, dot(r, r)); }
      return 1.0 - min(sqrt(d), 1.0); }
    float vnp(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
      return mix(mix(h2(vec2(x0, i.y)).x, h2(vec2(x1, i.y)).x, f.x), mix(h2(vec2(x0, i.y + 1.0)).x, h2(vec2(x1, i.y + 1.0)).x, f.x), f.y); }
    float billow(vec2 p, float per){ return wor(p, per) * 0.56 + wor(p * 2.0 + vec2(0.0, 11.0), per * 2.0) * 0.30 + vnp(p * 7.0, per * 7.0) * 0.14; }
    float wrapPi(float a){ return mod(a + PI, 2.0 * PI) - PI; }
    // 雲のかたまりの大きな形(中が正、外が負)
    vec2 envelope(float az, float el0, float s){   // s = 層ごとの高さの縮め方(手前の層ほど低い)
      float f = -1.0, hf = 0.5;
      float el = el0 / s;
      for (int i = 0; i < 8; i++) { vec4 c = uCl[i]; if (c.z <= 0.0) continue;
        bool fl = c.w > 0.08;                                    // 底が高い雲は、空に浮かぶ小さな雲(底が平ら)
        float e2 = fl ? c.w + (el0 - c.w) / s : el;
        float x = wrapPi(az - c.x - uTime * 0.003) / c.y;
        if (abs(x) > 1.3) continue;                              // この雲の方位の外は、すぐ次へ(軽くする)
        float bump = 0.62 + 0.55 * vn(vec3(x * 2.6 + float(i) * 7.3, float(i) * 3.1, uTime * 0.004));
        float top = c.z * pow(max(1.0 - x * x, 0.0), 0.6) * bump;
        float fi = (top - max(e2 - c.w, 0.0)) / c.z - max(abs(x) - 0.92, 0.0) * 4.0;
        if (fl) fi = min(fi, (e2 - c.w) / c.z * 1.3 + 0.2) * 0.3;   // 小さい雲は、こぶの形がふちに出るように弱める
        if (fi > f) { f = fi; hf = (e2 - c.w) / max(top, 0.02); }
      }
      // 地平線に並ぶ低い雲の帯
      float bt = uBand * (0.4 + 1.2 * vn(vec3(sin(az) * 2.2, 3.7, cos(az) * 2.2 + uTime * 0.002)));
      float fb = (bt - el) / 0.11;
      if (fb > f) { f = fb; hf = el / max(bt, 0.01); }
      return vec2(f, clamp(hf, 0.0, 1.3));   // x = 中か外か、y = 雲の中での高さ(0 = 底、1 = てっぺん)
    }
    // 雲を 4 枚の層で描く(k = 0 奥の高い層 〜 1 手前の低い層)。層ごとに形をずらす
    float layer(float az, float el, float k){
      vec2 ev = envelope(az + k * 0.13, el, mix(1.0, 0.4, k));
      if (ev.x < -0.5) return -1.0;
      float sc = 6.0 + 3.5 * k, per = floor(sc * 6.2832 + 0.5);
      vec2 p = vec2(az * per / 6.2832 + uTime * 0.012 + k * 31.7, el * 1.15 * sc + uTime * 0.004 + k * 17.3);
      return ev.x * 1.5 + (billow(p, per) - 0.46) * uPuff;
    }
    void main(){
      vec3 d = normalize(vDir);
      float lenxz = max(length(d.xz), 1e-4);
      float az = atan(d.x, -d.z), el = d.y / lenxz;
      float h = clamp(d.y, 0.0, 1.0);
      vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.26, h));
      col = mix(col, uTop, smoothstep(0.12, 0.9, h));
      float sd = max(dot(d, uSunDir), 0.0);
      col += uSunCol * (pow(sd, 5.0) * 0.07 + pow(sd, 40.0) * 0.16 + pow(sd, 250.0) * 0.35 + pow(sd, 1200.0) * 0.7) * uGlow;
      col += uSunCol * smoothstep(0.99955, 0.99975, sd) * 2.5;
      { vec3 sr = d - uSunDir * dot(d, uSunDir); vec3 sx = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))); float sa = atan(dot(sr, cross(sx, uSunDir)), dot(sr, sx));
        col += uSunCol * pow(max(cos(sa * 4.0 + 0.4), 0.0), 14.0) * pow(sd, 90.0) * 0.22 * uGlow * uToon; }   // 太陽の光の筋(アニメ調のとき)
      // 高い空のうすいすじ雲
      // 高い空のすじ雲:横に長くのばしたノイズを 1 つだけ使う(穴があかず、端が細くなる)
      vec2 cq = vec2(d.x, d.z) / (d.y + 0.3);
      float ci = vn(vec3(cq.x * 1.5 + uTime * 0.004, cq.y * 17.0, 2.0));
      float cw = mix(0.1, 0.012, uToon), cth = mix(0.62, 0.8, uToon);
      col = mix(col, mix(uCloudLit, uMid, 0.2), smoothstep(cth - cw, cth + cw, ci) * mix(0.35, 0.0, uToon) * smoothstep(0.16, 0.42, d.y));   // すじ雲は普通の 3D のときだけ(アニメ調では、ふちのはっきりした雲とそろわないので出さない)
      if (d.y > -0.03 && el < 1.6) {
        // 奥から順に重ねる:奥 = 白、まん中の 2 枚 = 中間の色で太陽の側のふちが白、手前 = 影の色でふちが中間の色
        float aa = mix(0.30, 0.016, uToon);
        vec2 L = normalize(vec2(wrapPi(uSunAz - az), uSunEl - el) + vec2(1e-4));
        float hz = smoothstep(0.15, 0.0, el) * 0.9;
        for (int i = 0; i < 4; i++) {
          float k = float(i) / 3.0;
          float de = layer(az, el, k);
          float a = smoothstep(0.0, aa, de);
          if (a > 0.0) {
            float off = 0.05 - 0.012 * k;
            float rim = 1.0 - smoothstep(0.0, aa * 2.0, layer(az + L.x * off, el + L.y * off, k));
            vec3 body = i == 0 ? uCloudLit : (i == 1 ? mix(uCloudLit, uCloudMid, 0.55) : (i == 2 ? uCloudMid : uCloudShade));
            if (i == 0) { float deep = smoothstep(0.3, 0.3 + aa * 2.0, layer(az + L.x * 0.13, el + L.y * 0.13, 0.0)); body = mix(uCloudLit, mix(uCloudLit, uCloudMid, 0.75), deep); }   // 奥の層も、太陽から遠い側は少し暗く
            vec3 edge = i == 3 ? uCloudMid : uCloudLit;
            col = mix(col, mix(mix(body, edge, rim), uHaze, hz), a);
          }
        }
      }
      col = mix(col, uHaze, smoothstep(0.02, -0.04, d.y));
      // アニメ調 0 のときは、色をおさえた普通の空
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(mix(vec3(l), col, 0.72), col, uToon);
      gl_FragColor = vec4(col, 1.0);
    }`;

  ATF.createSky = function (THREE, scene, opt) {
    opt = opt || {};
    const sh = ATF.getShared(THREE);
    const presets = opt.presets || ATF.SKY_PRESETS;
    const clouds = opt.clouds || ATF.SKY_CLOUDS;
    const C = h => new THREE.Color(h);
    const U = {
      uTop: { value: C('#000') }, uMid: { value: C('#000') }, uHor: { value: C('#000') }, uHaze: { value: C('#000') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: C('#fff') },
      uCloudLit: { value: C('#fff') }, uCloudMid: { value: C('#fff') }, uCloudShade: { value: C('#fff') },
      uTime: { value: opt.cloudTime || 0 }, uToon: sh.uToon, uGlow: { value: 0.5 }, uSunAz: { value: 0 }, uSunEl: { value: 1 },
      uPuff: { value: opt.puff === undefined ? 0.72 : opt.puff }, uBand: { value: opt.band === undefined ? 0.045 : opt.band },
      uCl: { value: [] }
    };
    for (let i = 0; i < 8; i++) { const c = clouds[i]; U.uCl.value.push(c ? new THREE.Vector4(c[0] * Math.PI / 180, c[1], c[2], c[3]) : new THREE.Vector4(0, 1, 0, 0)); }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false }));
    dome.frustumCulled = false; dome.renderOrder = 1000;   // 空は最後に描く(物に隠れた所の雲の計算をしない) dome.userData.atfNoOutline = true;
    scene.add(dome);

    const sun = new THREE.DirectionalLight(0xffffff, 3);
    const box = Object.assign({ center: [0, 0, 0], size: 160, depth: 500 }, opt.shadowBox || {});
    sun.castShadow = opt.shadows !== false;
    const ms = opt.shadowSize || 4096;
    sun.shadow.mapSize.set(ms, ms);
    const sc = sun.shadow.camera; sc.left = -box.size / 2; sc.right = box.size / 2; sc.top = box.size / 2; sc.bottom = -box.size / 2; sc.near = 1; sc.far = box.depth; sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
    sun.target.position.set(box.center[0], box.center[1], box.center[2]);
    scene.add(sun); scene.add(sun.target);
    const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    scene.add(hemi);
    const fog = new THREE.FogExp2(0xffffff, 0.001);
    if (opt.fog !== false) scene.fog = fog;

    const light = sh.light = { shade: C('#888'), shadeAmt: 0.6, rim: C('#fff'), exposure: 1, evening: 0, shadowTint: C('#fff'), hiTint: C('#fff') };
    const state = { time: 0, sunDir: new THREE.Vector3(), sunColor: C('#fff'), fogColor: fog.color, evening: 0 };
    const ca = C('#000'), cb = C('#000'), va = new THREE.Vector3(), vb = new THREE.Vector3();
    const lerpC = (out, a, b, k) => out.copy(ca.set(a)).lerp(cb.set(b), k);
    function setTime(t) {
      t = Math.max(0, Math.min(presets.length - 1, t));
      const i = Math.min(presets.length - 2, Math.floor(t)), k = t - i, A = presets[i], B = presets[Math.min(presets.length - 1, i + 1)];
      const n = key => A[key] + (B[key] - A[key]) * k;
      lerpC(U.uTop.value, A.top, B.top, k); lerpC(U.uMid.value, A.mid, B.mid, k); lerpC(U.uHor.value, A.hor, B.hor, k); lerpC(U.uHaze.value, A.haze, B.haze, k);
      lerpC(U.uCloudLit.value, A.cloudLit, B.cloudLit, k); lerpC(U.uCloudMid.value, A.cloudMid, B.cloudMid, k); lerpC(U.uCloudShade.value, A.cloudShade, B.cloudShade, k);
      lerpC(U.uSunCol.value, A.sunCol, B.sunCol, k); U.uGlow.value = n('glow');
      va.fromArray(A.sun).normalize(); vb.fromArray(B.sun).normalize(); state.sunDir.copy(va).lerp(vb, k).normalize();
      U.uSunDir.value.copy(state.sunDir);
      U.uSunAz.value = Math.atan2(state.sunDir.x, -state.sunDir.z); U.uSunEl.value = state.sunDir.y / Math.max(1e-4, Math.hypot(state.sunDir.x, state.sunDir.z));
      sun.color.copy(U.uSunCol.value); sun.intensity = n('sunInt');
      sun.position.copy(sun.target.position).addScaledVector(state.sunDir, box.depth * 0.5);
      lerpC(hemi.color, A.hemiSky, B.hemiSky, k); lerpC(hemi.groundColor, A.hemiGnd, B.hemiGnd, k); hemi.intensity = n('hemiInt');
      lerpC(fog.color, A.fog, B.fog, k); fog.density = n('fogDen');
      lerpC(light.shade, A.shade, B.shade, k); light.shadeAmt = n('shadeAmt'); lerpC(light.rim, A.rim, B.rim, k); light.exposure = n('exposure'); light.rimAmt = (A.rimAmt || 1) + ((B.rimAmt || 1) - (A.rimAmt || 1)) * k; light.sat = (A.sat || 1) + ((B.sat || 1) - (A.sat || 1)) * k; lerpC(light.shadowTint, A.shadowTint || '#ffffff', B.shadowTint || '#ffffff', k); lerpC(light.hiTint, A.hiTint || '#ffffff', B.hiTint || '#ffffff', k);
      state.time = t; state.sunColor.copy(sun.color); state.evening = presets.length > 1 ? Math.min(1, t) : 0; light.evening = state.evening;
    }
    setTime(opt.time || 0);
    return {
      dome, sun, hemi, fog, state, uniforms: U, presets, setTime,
      update(dt) { U.uTime.value += (dt || 0) * (0.4 + 2.2 * sh.uAtfWind.value); },   // 風が強いほど雲が速く流れる
      setCloud(i, azDeg, width, height, base) { U.uCl.value[i].set(azDeg * Math.PI / 180, width, height, base === undefined ? 0.02 : base); }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
