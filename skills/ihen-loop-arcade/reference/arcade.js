// arcade.js — 閉店後の夜の商店街のアーケード(雨上がり)。three.js とコードだけで作る(画像ファイル 0 枚)。
// 使い方: const arcade = IHENARCADE.createArcade(THREE, renderer, { width, height, pixelRatio, L, W, C, Z0 });
//         毎フレーム arcade.update(dt); arcade.render(camera);
// 光は読み込み時にコードで焼く(頂点ごとに、提灯・蛍光灯・自販機の 3 系統の明るさと、すき間の暗がり)。床は濡れの濃淡つきの映り込み。
// 通路の形は ihen-loop.js と同じ(まっすぐ L m+両端のつなぎ)。端の部品を 4 か所に同じ形で置くので、継ぎ目が見えない。
(function () {
  'use strict';
  const NS = window.IHENARCADE = window.IHENARCADE || {};
  NS.createArcade = function (THREE, renderer, opt) {
    const o = Object.assign({ width: 1280, height: 720, pixelRatio: 1, seed: 8, L: 32, W: 5, C: 12, Z0: 6, arcadeName: 'ほしみ銀座' }, opt || {});
    const L = o.L, W = o.W, C = o.C, Z0 = o.Z0, HW = W / 2, H1 = 3.0, HS = 3.85, HT = 5.7, HR = 7.2;
    let seed = o.seed >>> 0;
    const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const rr = (a, b) => a + (b - a) * rnd();
    const V3 = THREE.Vector3, CLR = THREE.Color;
    const hex = h => { const c = new CLR(h); return [c.r, c.g, c.b]; };
    const FONT = '"Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif', MINCHO = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif', MARU = '"Hiragino Maru Gothic ProN","Yu Gothic",sans-serif';

    // ================= 全体のつまみ(全部の質感が同じ物を見る) =================
    const U = {
      uTime: { value: 0 }, uWarm: { value: new CLR(1.0, 0.21, 0.07) }, uCool: { value: new CLR(0.62, 0.86, 1.0) }, uMisc: { value: new CLR(0.8, 1.0, 0.92) },
      uWarmK: { value: new CLR(1.0, 0.21, 0.07) }, uCoolK: { value: new CLR(0.62, 0.86, 1.0) },
      uAmb: { value: new CLR(0.030, 0.040, 0.085) }, uFogCol: { value: new CLR(0.012, 0.017, 0.040) }, uFogDen: { value: 0.030 },
      uDarkZ: { value: 1e4 }, uBlink: { value: 1 }, uExit: { value: 0 }, uExitPos: { value: new V3(C / 2 + 1, 2.2, L + HW) },
      uLp: { value: [] }, uLc: { value: [] }, uRes: { value: new THREE.Vector2(1, 1) }, tRefl: { value: null }, tWet: { value: null }
    };
    for (let i = 0; i < 6; i++) { U.uLp.value.push(new V3()); U.uLc.value.push(new V3()); }

    const VERT = `
      attribute vec3 aCol; attribute vec3 aL; attribute float aE;
      uniform vec2 uUvOff;
      varying vec2 vUv; varying vec3 vCol, vL, vN, vW; varying float vE;
      void main(){ vUv = uv + uUvOff; vCol = aCol; vL = aL; vE = aE;
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w; }`;
    const COMMON = `
      uniform sampler2D map; uniform float uHasMap, uGloss, uBump, uEmis, uShin, uTime, uFogDen, uDarkZ, uBlink, uExit;
      uniform vec3 uWarm, uCool, uMisc, uAmb, uFogCol, uWarmK, uCoolK, uEmTint, uSel, uTintMul, uExitPos;
      uniform vec3 uLp[6]; uniform vec3 uLc[6];
      varying vec2 vUv; varying vec3 vCol, vL, vN, vW; varying float vE;
      float litAt(vec3 w){ return (1.0 - smoothstep(uDarkZ - 3.0, uDarkZ + 0.5, w.z)) * uBlink; }
      vec3 baked(vec3 N, float lit){ float fl = 1.0 - 0.05 * step(0.93, fract(sin(floor(uTime * 24.0) * 12.9898) * 43758.5453));
        return uAmb * (0.65 + 0.35 * N.y) + (uWarm * vL.x + uCool * vL.y * fl + uMisc * vL.z) * lit; }
      vec3 exitLight(vec3 N){ vec3 d = uExitPos - vW; float d2 = dot(d, d); return vec3(1.0, 0.86, 0.62) * uExit * (0.35 + 0.65 * max(dot(N, d * inversesqrt(d2)), 0.0)) * 9.0 / (1.0 + d2 * 0.09); }
      vec3 specAt(vec3 N, vec3 V){ vec3 s = vec3(0.0);
        for (int i = 0; i < 6; i++) { vec3 Lv = uLp[i] - vW; float d2 = dot(Lv, Lv); vec3 Ld = Lv * inversesqrt(d2); vec3 Hh = normalize(Ld + V);
          s += uLc[i] * pow(max(dot(N, Hh), 0.0), uShin) * max(dot(N, Ld), 0.0) / (1.0 + d2 * 0.10); }
        return s; }
      vec3 fogged(vec3 c){ float d = length(cameraPosition - vW); float f = 1.0 - exp(-d * uFogDen); return mix(c, uFogCol * (1.0 + 0.0 * vW.y), f); }`;
    const FRAG = COMMON + `
      void main(){
        vec4 t = uHasMap > 0.5 ? texture2D(map, vUv) : vec4(1.0);
        #ifdef CUTOUT
        if (t.a < 0.5) discard;
        #endif
        vec3 alb = t.rgb * vCol * uTintMul;
        vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float h = dot(t.rgb, vec3(0.3333));
        vec3 dpx = dFdx(vW), dpy = dFdy(vW); float dhx = dFdx(h), dhy = dFdy(h);
        vec3 r1 = cross(dpy, N), r2 = cross(N, dpx); float det = dot(dpx, r1);
        N = normalize(abs(det) * N - uBump * clamp(1.5 - length(cameraPosition - vW) * 0.16, 0.0, 1.0) * sign(det) * (dhx * r1 + dhy * r2));
        float lit = litAt(vW);
        vec3 col = alb * (baked(N, lit) + exitLight(N));
        vec3 ek = mix(vec3(1.0), uWarmK, uSel.x) * mix(vec3(1.0), uCoolK, uSel.y);
        col += t.rgb * vCol * uEmTint * ek * (vE * uEmis * mix(lit, 1.0, uSel.z));
        vec3 V = normalize(cameraPosition - vW);
        col += specAt(N, V) * uGloss * lit * (0.25 + 0.75 * h);
        gl_FragColor = vec4(fogged(col), t.a);
      }`;
    const FLOOR_FRAG = COMMON + `
      uniform sampler2D tWet, tRefl; uniform vec2 uRes; varying vec2 vUv2;
      void main(){
        vec4 t = texture2D(map, vUv); float hgt = t.a;
        vec3 wn = texture2D(tWet, vUv2).rgb; vec3 wf = texture2D(tWet, vUv2 * 5.3).rgb; float wet = smoothstep(0.34, 0.56, wn.r + (1.0 - hgt) * 0.2 + (wf.g - 0.2) * 0.12);
        vec3 alb = t.rgb * vCol * mix(1.0, 0.50, wet) * (0.72 + 0.6 * wf.b) * mix(0.75, 1.0, hgt);
        vec3 N = vec3(0.0, 1.0, 0.0); float lit = litAt(vW);
        vec3 col = alb * (baked(N, lit) + exitLight(N));
        vec3 V = normalize(cameraPosition - vW); float nv = max(V.y, 0.0);
        float rough = clamp(mix(0.46, 0.03, wet) + (1.0 - hgt) * 0.10 + (wf.g - 0.25) * 0.2 * (1.0 - wet * 0.6), 0.02, 0.7);
        float fres = 0.05 + 0.95 * pow(1.0 - nv, 4.0);
        vec2 suv = gl_FragCoord.xy / uRes; vec2 ruv = vec2(suv.x, 1.0 - suv.y);
        float dist = length(cameraPosition - vW);
        vec2 rip = (texture2D(tWet, vUv2 * 6.7).gb - 0.5) * (0.010 + 0.05 * rough) + vec2(dFdx(hgt), dFdy(hgt)) * 0.02;
        ruv += rip / (1.0 + dist * 0.12);
        vec3 refl = vec3(0.0); float lod = rough * 7.0, spread = 0.003 + rough * 0.075;
        for (int i = 0; i < 9; i++) { float f = (float(i) - 4.0) / 4.0; refl += textureLod(tRefl, ruv + vec2(0.0, f * spread), lod).rgb * (1.0 - abs(f) * 0.7); }
        refl /= 5.5;
        col += refl * fres * mix(0.34, 1.0, wet) * (0.55 + 0.45 * dot(vCol, vec3(0.5)));
        col += specAt(normalize(vec3(rip.x * 6.0, 1.0, rip.y * 6.0)), V) * 0.15 * lit * wet;
        gl_FragColor = vec4(fogged(col), 1.0);
      }`;
    const FLOOR_VERT = VERT.replace('varying vec2 vUv;', 'varying vec2 vUv; varying vec2 vUv2;').replace('vCol = aCol;', 'vCol = aCol; vUv2 = uv * 0.097;');

    function mat(tex, p) {
      p = p || {};
      const m = new THREE.ShaderMaterial({
        uniforms: Object.assign({ map: { value: tex || null }, uHasMap: { value: tex ? 1 : 0 }, uGloss: { value: p.gloss || 0 }, uBump: { value: p.bump == null ? 0.6 : p.bump }, uEmis: { value: p.emis == null ? 1 : p.emis }, uShin: { value: p.shin || 30 },
          uEmTint: { value: new CLR(1, 1, 1) }, uSel: { value: new V3(p.selW || 0, p.selC || 0, p.always || 0) }, uTintMul: { value: new V3(1, 1, 1) }, uUvOff: { value: new THREE.Vector2(0, 0) } }, U),
        vertexShader: p.floor ? FLOOR_VERT : VERT, fragmentShader: p.floor ? FLOOR_FRAG : FRAG, side: p.side || THREE.FrontSide, transparent: !!p.transparent, depthWrite: p.depthWrite !== false,
        defines: p.cutout ? { CUTOUT: 1 } : {}
      });
      m.userData.tile = p.tile || 1; return m;
    }

    // ================= 絵(canvas に描く) =================
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    function ctex(w, h, draw, p) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = (p && p.clamp) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; return t;
    }
    const speck = (g, w, h, n, col, a0, a1, s0, s1) => { for (let i = 0; i < n; i++) { g.globalAlpha = rr(a0, a1); g.fillStyle = col; const s = rr(s0, s1); g.fillRect(rr(0, w), rr(0, h), s, s * rr(0.5, 2)); } g.globalAlpha = 1; };
    const blotch = (g, w, h, n, col, a, r0, r1) => { for (let i = 0; i < n; i++) { const x = rr(0, w), y = rr(0, h), r = rr(r0, r1), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = gr; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.setTransform(1, 0, 0, 1, ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); } g.setTransform(1, 0, 0, 1, 0, 0); } g.globalAlpha = 1; };
    const streak = (g, w, h, n, col, a, len) => { for (let i = 0; i < n; i++) { const x = rr(0, w), y = rr(0, h * 0.7), l = rr(len * 0.3, len), ww = rr(2, 9), gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = rr(a * 0.3, a); g.fillStyle = gr; g.fillRect(x, y, ww, l); } g.globalAlpha = 1; };
    const T = {};
    T.tile = ctex(1024, 1024, (g, w, h) => {   // 2 m 四方。25 cm の床タイル 8×8(アルファ=高さ。目地が低い)
      g.fillStyle = '#3a3836'; g.fillRect(0, 0, w, h); const n = 8, s = w / n;
      const tones = ['#6f6a62', '#666159', '#756f66', '#5c5852', '#6a635b', '#6e6860'];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const accent = (i + j) % 4 === 0 && rnd() < 0.8; g.fillStyle = accent ? ['#5a4038', '#4f4640', '#5e4a40'][Math.floor(rnd() * 3)] : tones[Math.floor(rnd() * tones.length)]; g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6); }
      speck(g, w, h, 5000, '#000', 0.02, 0.10, 1, 4); speck(g, w, h, 2500, '#fff', 0.02, 0.07, 1, 3); blotch(g, w, h, 26, 'rgba(20,16,12,1)', 0.16, 40, 170);
      const id = g.getImageData(0, 0, w, h), d = id.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const fx = x % s, fy = y % s, e = Math.min(fx, fy, s - fx, s - fy); d[(y * w + x) * 4 + 3] = e < 3 ? 60 : (e < 6 ? 170 : 255); } g.putImageData(id, 0, 0);
    });
    T.wet = ctex(512, 512, (g, w, h) => { g.fillStyle = '#404040'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; blotch(g, w, h, 34, 'rgba(255,0,0,1)', 0.5, 30, 120); blotch(g, w, h, 20, 'rgba(120,0,0,1)', 0.5, 60, 200);
      g.globalCompositeOperation = 'source-over'; blotch(g, w, h, 22, 'rgba(0,0,0,1)', 0.5, 30, 110);
      g.globalCompositeOperation = 'lighter'; blotch(g, w, h, 260, 'rgba(0,150,0,1)', 0.45, 4, 16); blotch(g, w, h, 260, 'rgba(0,0,150,1)', 0.45, 4, 16); g.globalCompositeOperation = 'source-over'; });
    T.wet.colorSpace = THREE.NoColorSpace; U.tWet.value = T.wet;
    T.shutter = ctex(512, 1024, (g, w, h) => {   // 幅 2 m・高さ 2.7 m。横のひだ 38 本
      g.fillStyle = '#b9b6ad'; g.fillRect(0, 0, w, h); const n = 38, s = h / n;
      for (let i = 0; i < n; i++) { const gr = g.createLinearGradient(0, i * s, 0, (i + 1) * s); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.30)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = gr; g.fillRect(0, i * s, w, s); }
      streak(g, w, h, 46, 'rgba(96,52,24,1)', 0.5, 420); streak(g, w, h, 30, 'rgba(30,30,34,1)', 0.35, 600); blotch(g, w, h, 16, 'rgba(110,60,28,1)', 0.28, 20, 90);
      const gr = g.createLinearGradient(0, h * 0.72, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(22,18,14,0.55)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      speck(g, w, h, 1800, '#000', 0.03, 0.12, 1, 3); speck(g, w, h, 500, '#6a3a1a', 0.1, 0.4, 1, 4);
    }, { clamp: false });
    T.mortar = ctex(512, 512, (g, w, h) => { g.fillStyle = '#a8a294'; g.fillRect(0, 0, w, h); blotch(g, w, h, 40, 'rgba(60,56,50,1)', 0.22, 30, 150); blotch(g, w, h, 30, 'rgba(210,205,190,1)', 0.16, 20, 110); speck(g, w, h, 9000, '#000', 0.02, 0.09, 1, 3); speck(g, w, h, 4000, '#fff', 0.02, 0.08, 1, 2); streak(g, w, h, 60, 'rgba(40,38,34,1)', 0.6, 420); blotch(g, w, h, 14, 'rgba(30,34,30,1)', 0.3, 40, 120);
      g.strokeStyle = 'rgba(30,28,24,0.5)'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { g.beginPath(); let x = rr(0, w), y = rr(0, h); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += rr(-22, 22); y += rr(8, 34); g.lineTo(x, y); } g.stroke(); } });
    T.tilewall = ctex(512, 512, (g, w, h) => { g.fillStyle = '#2c2622'; g.fillRect(0, 0, w, h); const tw = 64, th = 22; for (let j = 0; j < h / th; j++) for (let i = -1; i < w / tw + 1; i++) { const x = i * tw + (j % 2) * tw / 2, v = rr(-14, 14); g.fillStyle = `rgb(${132 + v},${82 + v * 0.7},${58 + v * 0.5})`; g.fillRect(x + 2, j * th + 2, tw - 4, th - 4); g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x + 2, j * th + 2, tw - 4, 3); }
      blotch(g, w, h, 20, 'rgba(20,14,10,1)', 0.25, 30, 120); speck(g, w, h, 3000, '#000', 0.03, 0.12, 1, 3); });
    T.wood = ctex(512, 512, (g, w, h) => { g.fillStyle = '#5a4030'; g.fillRect(0, 0, w, h); const pw = 64; for (let i = 0; i < w / pw; i++) { const v = rr(-12, 12); g.fillStyle = `rgb(${92 + v},${64 + v * 0.8},${46 + v * 0.6})`; g.fillRect(i * pw + 1, 0, pw - 3, h); for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(30,18,10,${rr(0.08, 0.3)})`; g.lineWidth = rr(0.6, 2); const x = i * pw + rr(3, pw - 5); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rr(-4, 4), h * 0.3, x + rr(-4, 4), h * 0.6, x + rr(-3, 3), h); g.stroke(); } }
      blotch(g, w, h, 14, 'rgba(20,12,8,1)', 0.25, 30, 120); });
    T.corr = ctex(256, 512, (g, w, h) => { g.fillStyle = '#7d8a8c'; g.fillRect(0, 0, w, h); const n = 16, s = w / n; for (let i = 0; i < n; i++) { const gr = g.createLinearGradient(i * s, 0, (i + 1) * s, 0); gr.addColorStop(0, 'rgba(0,0,0,0.42)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(0,0,0,0.42)'); g.fillStyle = gr; g.fillRect(i * s, 0, s, h); }
      streak(g, w, h, 30, 'rgba(100,54,24,1)', 0.55, 300); blotch(g, w, h, 10, 'rgba(96,50,22,1)', 0.3, 14, 60); speck(g, w, h, 900, '#000', 0.04, 0.14, 1, 3); });
    T.conc = ctex(512, 512, (g, w, h) => { g.fillStyle = '#8b8a86'; g.fillRect(0, 0, w, h); blotch(g, w, h, 40, 'rgba(40,40,42,1)', 0.2, 20, 130); blotch(g, w, h, 24, 'rgba(200,200,196,1)', 0.13, 20, 90); speck(g, w, h, 8000, '#000', 0.03, 0.12, 1, 3); streak(g, w, h, 24, 'rgba(30,30,30,1)', 0.4, 420); });
    T.metal = ctex(256, 256, (g, w, h) => { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); speck(g, w, h, 1500, '#000', 0.015, 0.05, 1, 2); blotch(g, w, h, 8, 'rgba(70,40,20,1)', 0.12, 20, 70); streak(g, w, h, 10, 'rgba(60,34,16,1)', 0.2, 160); });
    T.roof = ctex(256, 256, (g, w, h) => { g.fillStyle = '#5d6b85'; g.fillRect(0, 0, w, h); const n = 22, s = w / n; for (let i = 0; i < n; i++) { const gr = g.createLinearGradient(i * s, 0, (i + 1) * s, 0); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = gr; g.fillRect(i * s, 0, s, h); }
      blotch(g, w, h, 26, 'rgba(14,16,20,1)', 0.5, 14, 70); streak(g, w, h, 20, 'rgba(10,12,16,1)', 0.6, 200); speck(g, w, h, 1200, '#000', 0.05, 0.2, 1, 4); });
    T.fabric = ctex(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(i * 64, 0, 32, h); } speck(g, w, h, 3000, '#000', 0.02, 0.1, 1, 2); streak(g, w, h, 22, 'rgba(30,26,20,1)', 0.35, 200); blotch(g, w, h, 10, 'rgba(40,30,20,1)', 0.2, 20, 80); });
    T.lantern = ctex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#c9c0b0'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#b8ae9e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 17; i++) { g.fillStyle = 'rgba(60,20,10,0.20)'; g.fillRect(0, i * 15 + 4, w, 2.4); }
      g.fillStyle = 'rgba(18,8,6,0.88)'; g.font = `900 92px ${MINCHO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('星', 64, 84); g.fillText('見', 64, 178); g.fillText('銀', 192, 84); g.fillText('座', 192, 178); });
    const lanTex = (a, b2) => ctex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#c9c0b0'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#b8ae9e'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 17; i++) { g.fillStyle = 'rgba(60,20,10,0.20)'; g.fillRect(0, i * 15 + 4, w, 2.4); }
      g.fillStyle = 'rgba(18,8,6,0.88)'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (!a) { g.fillRect(0, 96, w, 10); g.fillRect(0, 150, w, 10); return; } const big = a.length === 1; g.font = `900 ${big ? 150 : 92}px ${MINCHO}`; [a, b2].forEach((t, k) => { if (big) g.fillText(t, 64 + k * 128, 130); else { g.fillText(t[0], 64 + k * 128, 84); g.fillText(t[1], 64 + k * 128, 178); } }); blotch(g, w, h, 5, 'rgba(60,30,10,1)', 0.12, 20, 80); });
    T.lantern2 = lanTex('祭', '祭'); T.lantern3 = lanTex('', '');
    T.dark = ctex(256, 256, (g, w, h) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); blotch(g, w, h, 18, 'rgba(0,0,0,1)', 0.07, 30, 110); streak(g, w, h, 8, 'rgba(0,0,0,1)', 0.08, 180); });
    // 箱の絵:びんのケース(横の面・上の面)、段ボール、発泡スチロール
    T.crate = ctex(256, 256, (g, w, h) => { g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(18 + i * 58, 70 + j * 62, 44, 46, 6); g.fill(); } g.beginPath(); g.roundRect(78, 16, 100, 30, 12); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, 200, w, 8); g.fillRect(0, 56, w, 5); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, w, 6); g.fillRect(0, 208, w, 4); streak(g, w, h, 12, 'rgba(30,20,10,1)', 0.3, 150); blotch(g, w, h, 8, 'rgba(0,0,0,1)', 0.14, 20, 70); }, { clamp: true });
    T.crateTop = ctex(128, 128, (g, w, h) => { g.fillStyle = '#060606'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d8d8d8'; g.lineWidth = 7; g.strokeRect(4, 4, w - 8, h - 8); g.lineWidth = 4; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); } }, { clamp: true });
    T.card = ctex(256, 256, (g, w, h) => { g.fillStyle = '#b89468'; g.fillRect(0, 0, w, h); for (let i = 0; i < 64; i++) { g.fillStyle = `rgba(60,40,20,${rr(0.02, 0.07)})`; g.fillRect(0, i * 4, w, 2); } g.fillStyle = 'rgba(214,196,150,0.85)'; g.fillRect(0, 108, w, 34); g.fillStyle = 'rgba(70,40,20,0.75)'; g.font = `900 46px ${FONT}`; g.textAlign = 'center'; g.fillText('みかん', w / 2, 76); g.font = `700 22px ${FONT}`; g.fillText('10kg ・ 天地無用', w / 2, 196); g.strokeStyle = 'rgba(40,24,10,0.6)'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); blotch(g, w, h, 10, 'rgba(40,24,10,1)', 0.2, 20, 90); streak(g, w, h, 8, 'rgba(40,24,10,1)', 0.25, 120); }, { clamp: true });
    T.styro = ctex(256, 256, (g, w, h) => { g.fillStyle = '#e4e6e2'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 62, w, 5); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, 67, w, 4); g.fillStyle = 'rgba(40,90,160,0.7)'; g.fillRect(110, 0, 34, h); g.fillStyle = 'rgba(30,60,120,0.8)'; g.font = `800 40px ${FONT}`; g.textAlign = 'center'; g.fillText('鮮魚', 60, 170); blotch(g, w, h, 12, 'rgba(60,50,40,1)', 0.16, 20, 80); streak(g, w, h, 8, 'rgba(60,50,40,1)', 0.2, 120); }, { clamp: true });
    T.shopglass = ctex(512, 512, (g, w, h) => { g.fillStyle = '#0a0d13'; g.fillRect(0, 0, w, h);
      for (let j = 0; j < 4; j++) { g.fillStyle = 'rgba(70,80,100,0.4)'; g.fillRect(24, 130 + j * 92, w - 48, 6); for (let i = 0; i < 15; i++) { g.fillStyle = `rgba(${rr(40, 120) | 0},${rr(50, 110) | 0},${rr(60, 120) | 0},0.42)`; const bh = rr(26, 70); g.fillRect(30 + i * 31, 130 + j * 92 - bh, rr(12, 27), bh); } }
      for (let i = 0; i < 6; i++) { const x = rr(0, w), ww = rr(30, 90), gr = g.createLinearGradient(x - 60, 0, x + ww, 0); gr.addColorStop(0, 'rgba(150,185,255,0)'); gr.addColorStop(0.5, 'rgba(150,185,255,0.13)'); gr.addColorStop(1, 'rgba(150,185,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + ww, 0); g.lineTo(x + ww - 130, h); g.lineTo(x - 130, h); g.fill(); }
      blotch(g, w, h, 9, 'rgba(255,120,60,1)', 0.10, 20, 60); const gr = g.createLinearGradient(0, h * 0.7, 0, h); gr.addColorStop(0, 'rgba(90,90,80,0)'); gr.addColorStop(1, 'rgba(90,90,80,0.28)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); streak(g, w, h, 14, 'rgba(120,120,110,1)', 0.12, 260); }, { clamp: true });
    T.leaf = ctex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const x = rr(20, w - 20), y = rr(20, h - 20), a = rr(0, 6.28), l = rr(26, 56), v = rr(0.5, 1); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${50 * v},${118 * v},${58 * v})`; g.beginPath(); g.ellipse(0, 0, l, l * 0.3, 0, 0, 6.28); g.fill(); g.strokeStyle = 'rgba(10,40,14,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } }, { clamp: true });
    // 文字の看板。lines は 1〜2 行
    function signTex(text, p) {
      p = Object.assign({ w: 1024, h: 232, bg: '#e9e2d0', fg: '#1d1a17', font: FONT, weight: 800, sub: '', vertical: false, border: '', grime: 1, size: 0.62 }, p || {});
      return ctex(p.w, p.h, (g, w, h) => {
        g.fillStyle = p.bg; g.fillRect(0, 0, w, h);
        if (p.border) { g.strokeStyle = p.border; g.lineWidth = Math.min(w, h) * 0.035; g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2); }
        g.fillStyle = p.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (p.vertical) { const cs = [...text], s = Math.min(w * 0.78, h * 0.9 / cs.length); g.font = `${p.weight} ${s}px ${p.font}`; cs.forEach((ch, i) => g.fillText(ch, w / 2, h / 2 + (i - (cs.length - 1) / 2) * s * 1.06)); }
        else { let s = h * p.size; g.font = `${p.weight} ${s}px ${p.font}`; const mw = g.measureText(text).width; if (mw > w * 0.9) { s *= w * 0.9 / mw; g.font = `${p.weight} ${s}px ${p.font}`; } g.fillText(text, w / 2, h * (p.sub ? 0.42 : 0.52)); if (p.sub) { g.font = `600 ${h * 0.17}px ${p.font}`; g.fillText(p.sub, w / 2, h * 0.83); } }
        if (p.grime) { streak(g, w, h, 16 * p.grime, 'rgba(40,30,20,1)', 0.35, h * 0.9); speck(g, w, h, 500 * p.grime, '#000', 0.03, 0.12, 1, 4); blotch(g, w, h, 8 * p.grime, 'rgba(60,40,20,1)', 0.18, 20, 120); }
      }, { clamp: true });
    }
    // 手書きの貼り紙
    function paperTex(lines, p) {
      p = Object.assign({ w: 256, h: 360, bg: '#e8e0c8', fg: '#231f1c', font: MARU, red: -1 }, p || {});
      return ctex(p.w, p.h, (g, w, h) => { g.fillStyle = p.bg; g.fillRect(0, 0, w, h); blotch(g, w, h, 6, 'rgba(120,90,50,1)', 0.16, 30, 120);
        const s = Math.min(h * 0.8 / lines.length, w * 0.86 / Math.max(...lines.map(l => l.length))); g.textAlign = 'center'; g.textBaseline = 'middle';
        lines.forEach((l, i) => { const cs = [...l], y = h / 2 + (i - (lines.length - 1) / 2) * s * 1.25 + rr(-4, 4), x0 = w / 2 - (cs.length - 1) / 2 * s * 0.98 + rr(-6, 6), tilt = rr(-0.04, 0.04); cs.forEach((ch, k) => { g.save(); g.translate(x0 + k * s * 0.98, y + k * tilt * s + rr(-2.5, 2.5)); g.rotate(rr(-0.09, 0.09)); const sc = rr(0.88, 1.08); g.font = `${rnd() < 0.5 ? 600 : 800} ${s * sc}px ${p.font}`; g.fillStyle = i === p.red ? '#a8281e' : p.fg; g.globalAlpha = rr(0.78, 0.96); g.shadowColor = g.fillStyle; g.shadowBlur = 1.5; g.fillText(ch, 0, 0); g.restore(); }); });
        g.fillStyle = 'rgba(200,190,150,0.7)'; for (const [x, y] of [[w / 2 - 22, 0], [w / 2 - 22, h - 12]]) g.fillRect(x, y, 44, 12);
        for (const f of [0.34, 0.67]) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(0, h * f, w, 2); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(0, h * f + 2, w, 2); } const eg = g.createLinearGradient(0, 0, w, h); eg.addColorStop(0, 'rgba(255,255,255,0.10)'); eg.addColorStop(1, 'rgba(60,40,10,0.30)'); g.fillStyle = eg; g.fillRect(0, 0, w, h); streak(g, w, h, 5, 'rgba(70,50,20,1)', 0.3, h * 0.6); speck(g, w, h, 160, '#3a2a10', 0.05, 0.2, 1, 3); }, { clamp: true });
    }
    // 顔のある貼り紙(夏まつりの案内)。look = 目の向き(−1 左・0 正面・1 右)
    function posterTex(look, smile) {
      return ctex(384, 540, (g, w, h) => {
        g.fillStyle = '#d9cfb4'; g.fillRect(0, 0, w, h); g.fillStyle = '#b3402c'; g.fillRect(0, 0, w, 86); g.fillStyle = '#f3ead2'; g.font = `800 50px ${MINCHO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('星見の夏まつり', w / 2, 45);
        g.fillStyle = '#1f2a44'; g.beginPath(); g.ellipse(w / 2, 290, 128, 150, 0, 0, 6.28); g.fill();                  // 髪
        g.fillStyle = '#e9c9a8'; g.beginPath(); g.ellipse(w / 2, 300, 96, 122, 0, 0, 6.28); g.fill();                    // 顔
        g.fillStyle = '#1f2a44'; g.beginPath(); g.moveTo(w / 2 - 100, 250); g.quadraticCurveTo(w / 2, 150, w / 2 + 100, 250); g.quadraticCurveTo(w / 2, 214, w / 2 - 100, 250); g.fill();   // 前髪
        for (const sx of [-1, 1]) { const ex = w / 2 + sx * 40, ey = 292; g.fillStyle = '#fbf7ee'; g.beginPath(); g.ellipse(ex, ey, 21, 12, 0, 0, 6.28); g.fill(); g.fillStyle = '#17120f'; g.beginPath(); g.arc(ex + look * 10, ey, 9.5, 0, 6.28); g.fill(); g.strokeStyle = '#17120f'; g.lineWidth = 3; g.beginPath(); g.moveTo(ex - 22, ey - 8); g.quadraticCurveTo(ex, ey - 20, ex + 22, ey - 8); g.stroke(); }
        g.strokeStyle = '#8a3b2c'; g.lineWidth = 4; g.beginPath(); if (smile) { g.moveTo(w / 2 - 44, 352); g.quadraticCurveTo(w / 2, 400, w / 2 + 44, 352); } else { g.moveTo(w / 2 - 18, 362); g.quadraticCurveTo(w / 2, 370, w / 2 + 18, 362); } g.stroke();
        g.fillStyle = '#b3402c'; g.beginPath(); g.moveTo(w / 2 - 150, h - 60); g.quadraticCurveTo(w / 2, 420, w / 2 + 150, h - 60); g.lineTo(w / 2 + 150, h); g.lineTo(w / 2 - 150, h); g.fill();   // 浴衣の肩
        g.fillStyle = '#231f1c'; g.font = `700 26px ${FONT}`; g.fillText('八月 第一土曜・日曜', w / 2, h - 26);
        g.fillStyle = 'rgba(196,178,140,0.33)'; g.fillRect(0, 0, w, h); for (const f of [0.33, 0.66]) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, h * f, w, 2); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(0, h * f + 2, w, 2); } g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(w / 2, 0, 2, h); streak(g, w, h, 8, 'rgba(70,50,20,1)', 0.3, 300);
        speck(g, w, h, 900, '#3a2a10', 0.03, 0.16, 1, 3); blotch(g, w, h, 10, 'rgba(90,70,40,1)', 0.2, 30, 140);
      }, { clamp: true });
    }
    // 自販機の前面(商品は形で置くので、ここは棚・値札・ボタン・取り出し口だけ)
    function vendTex() {
      return ctex(384, 720, (g, w, h) => {
        g.fillStyle = '#b9c4c6'; g.fillRect(0, 0, w, h); g.fillStyle = '#10161c'; g.fillRect(18, 18, w - 36, 400);
        for (let r = 0; r < 3; r++) { const sg = g.createLinearGradient(0, 28 + r * 130, 0, 124 + r * 130); sg.addColorStop(0, '#f4fbf8'); sg.addColorStop(1, '#9fb2b0'); g.fillStyle = sg; g.fillRect(22, 28 + r * 130, w - 44, 96);
          for (let i = 0; i < 8; i++) { const x = 34 + i * 40, y = 34 + r * 130; g.fillStyle = '#20262c'; g.fillRect(x, y + 98, 28, 16); g.fillStyle = '#f2f2e6'; g.fillRect(x + 2, y + 86, 24, 9); g.fillStyle = rnd() < 0.2 ? '#ff4030' : '#40d0ff'; g.fillRect(x + 9, y + 103, 10, 6); } }
        g.fillStyle = '#c9d0d0'; g.fillRect(18, 430, w - 36, 120); g.fillStyle = '#1b2026'; g.fillRect(w - 110, 446, 70, 34); g.fillStyle = '#30363c'; g.fillRect(40, 450, 150, 80); g.fillStyle = '#12161a'; g.fillRect(60, 596, w - 120, 78);
        streak(g, w, h, 10, 'rgba(40,40,30,1)', 0.22, 300); blotch(g, w, h, 8, 'rgba(60,50,30,1)', 0.14, 30, 110);
      }, { clamp: true });
    }
    const CLOCKS = [[90, 90, 54, 0], [230, 80, 40, 0], [370, 96, 60, 0], [520, 78, 44, 0], [660, 92, 52, 0], [70, 236, 36, 0], [180, 240, 46, 0], [310, 232, 34, 0], [430, 238, 48, 0], [560, 236, 38, 0], [680, 238, 44, 0], [120, 400, 60, 0], [300, 410, 50, 0], [470, 400, 62, 0], [650, 408, 52, 0]];
    // 時計屋のショーウインドー。same=true で全部同じ時刻
    function clockTex(same) {
      return ctex(768, 512, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a2c20'); gr.addColorStop(1, '#1c140e'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#4a382a'; g.fillRect(0, h * 0.62, w, 10); g.fillRect(0, h * 0.30, w, 8);
        const draw = (x, y, r, sq) => { g.fillStyle = '#c9a25c'; if (sq) g.fillRect(x - r * 1.1, y - r * 1.1, r * 2.2, r * 2.2); else { g.beginPath(); g.arc(x, y, r * 1.12, 0, 6.28); g.fill(); } g.fillStyle = '#f1ead8'; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill(); g.fillStyle = '#231f1c'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; g.fillRect(x + Math.sin(a) * r * 0.84 - 1.5, y - Math.cos(a) * r * 0.84 - 1.5, 3, 3); }
          const hh = same ? 4.73 : rr(0, 12), mm = same ? 44 : rr(0, 60); g.strokeStyle = '#17120f'; g.lineCap = 'round'; g.lineWidth = r * 0.09; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(hh / 12 * 6.28) * r * 0.5, y - Math.cos(hh / 12 * 6.28) * r * 0.5); g.stroke(); g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(mm / 60 * 6.28) * r * 0.76, y - Math.cos(mm / 60 * 6.28) * r * 0.76); g.stroke(); };
        const P = CLOCKS;
        for (const p of P) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.ellipse(p[0] + 7, p[1] + 10, p[2] * 1.18, p[2] * 1.18, 0, 0, 6.28); g.fill(); draw(p[0], p[1], p[2], p[3]); const hl = g.createLinearGradient(p[0] - p[2], p[1] - p[2], p[0] + p[2], p[1] + p[2]); hl.addColorStop(0, 'rgba(255,255,255,0.28)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = hl; g.beginPath(); g.arc(p[0], p[1], p[2], 0, 6.28); g.fill(); }
        const cv2 = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.9); cv2.addColorStop(0, 'rgba(0,0,0,0)'); cv2.addColorStop(1, 'rgba(0,0,0,0.75)'); g.fillStyle = cv2; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(160,200,255,0.05)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.45, 0); g.lineTo(w * 0.2, h); g.lineTo(0, h); g.fill();
      }, { clamp: true });
    }
    // 喫茶の窓(カーテン越しの灯り)。figure=true で人影
    function cafeTex(figure) {
      return ctex(384, 384, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f2b45a'); gr.addColorStop(1, '#b8691f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(60,24,8,0.55)'; g.fillRect(0, h * 0.56, w, 8); for (let i = 0; i < 9; i++) { const bx = 26 + i * 38 + rr(-4, 4), bh = rr(30, 62); g.fillRect(bx, h * 0.56 - bh, rr(12, 20), bh); } for (const lx of [w * 0.27, w * 0.73]) { const lg = g.createRadialGradient(lx, h * 0.2, 4, lx, h * 0.2, 90); lg.addColorStop(0, 'rgba(255,250,220,0.95)'); lg.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = lg; g.fillRect(lx - 90, 0, 180, h * 0.5); g.fillStyle = 'rgba(60,24,8,0.7)'; g.fillRect(lx - 1.5, 0, 3, h * 0.13); g.beginPath(); g.moveTo(lx - 26, h * 0.2); g.lineTo(lx + 26, h * 0.2); g.lineTo(lx + 12, h * 0.13); g.lineTo(lx - 12, h * 0.13); g.fill(); }
        for (let i = 0; i < 22; i++) { g.fillStyle = `rgba(90,40,10,${rr(0.05, 0.2)})`; g.fillRect(i * 18 + rr(-2, 2), 0, rr(4, 9), h); } const vg = g.createLinearGradient(0, 0, 0, h); vg.addColorStop(0, 'rgba(40,14,4,0.35)'); vg.addColorStop(0.3, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(40,14,4,0.55)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
        if (figure) { g.fillStyle = 'rgba(30,12,6,0.78)'; g.beginPath(); g.ellipse(w * 0.5, h * 0.36, 44, 54, 0, 0, 6.28); g.fill(); g.beginPath(); g.moveTo(w * 0.5 - 110, h); g.quadraticCurveTo(w * 0.5 - 96, h * 0.52, w * 0.5, h * 0.5); g.quadraticCurveTo(w * 0.5 + 96, h * 0.52, w * 0.5 + 110, h); g.fill(); }
        g.fillStyle = '#2a1a10'; g.fillRect(w / 2 - 5, 0, 10, h); g.fillRect(0, h / 2 - 5, w, 10); g.lineWidth = 16; g.strokeStyle = '#2a1a10'; g.strokeRect(0, 0, w, h);
      }, { clamp: true });
    }
    // 人影(板 1 枚。透明を抜く)
    T.figure = ctex(256, 512, (g, w, h) => { g.clearRect(0, 0, w, h); const c = w / 2; g.fillStyle = '#10121c';
      g.beginPath(); g.ellipse(c, 50, 27, 33, 0, 0, 6.28); g.fill(); g.beginPath(); g.moveTo(c - 30, 40); g.quadraticCurveTo(c - 44, 96, c - 30, 120); g.lineTo(c + 30, 120); g.quadraticCurveTo(c + 44, 96, c + 30, 40); g.fill();   // 頭と長い髪
      g.beginPath(); g.moveTo(c - 16, 84); g.bezierCurveTo(c - 66, 92, c - 74, 130, c - 78, 250); g.lineTo(c - 62, 300); g.lineTo(c - 56, 250); g.lineTo(c - 60, 372); g.lineTo(c - 44, 500); g.lineTo(c - 52, 510); g.lineTo(c - 10, 510); g.lineTo(c - 6, 380); g.lineTo(c + 6, 380); g.lineTo(c + 10, 510); g.lineTo(c + 52, 510); g.lineTo(c + 44, 500); g.lineTo(c + 60, 372); g.lineTo(c + 56, 250); g.lineTo(c + 62, 300); g.lineTo(c + 78, 250); g.bezierCurveTo(c + 74, 130, c + 66, 92, c + 16, 84); g.fill();   // 肩・だらりと下げた腕・長い服・足
      g.fillStyle = '#b9b2a6'; g.beginPath(); g.ellipse(c, 56, 15, 24, 0, 0, 6.28); g.fill(); g.fillStyle = '#10121c'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(c + sx * 6.5, 52, 4.2, 5.5, 0, 0, 6.28); g.fill(); } g.fillRect(c - 5, 68, 10, 2.4);   // 白い顔・目のくぼみ・口
      g.fillStyle = '#8f8a82'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(c + sx * 69, 296, 8, 13, 0, 0, 6.28); g.fill(); }   // 手
      g.strokeStyle = 'rgba(160,160,170,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(c, 96); g.lineTo(c, 372); g.stroke(); g.beginPath(); g.moveTo(c - 16, 88); g.lineTo(c, 116); g.lineTo(c + 16, 88); g.stroke();
      g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 9; i++) { const fx = c - 60 + i * 15 + rr(-4, 4); g.strokeStyle = i % 2 ? 'rgba(0,0,0,0.45)' : 'rgba(120,130,160,0.16)'; g.lineWidth = rr(3, 7); g.beginPath(); g.moveTo(fx, 130); g.quadraticCurveTo(fx + rr(-8, 8), 260, fx + rr(-6, 6), 380); g.stroke(); } let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(120,140,200,0.22)'); gr.addColorStop(0.3, 'rgba(60,80,140,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.3)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      gr = g.createLinearGradient(c - 80, 0, c + 80, 0); gr.addColorStop(0, 'rgba(255,110,60,0.75)'); gr.addColorStop(0.16, 'rgba(255,110,60,0)'); gr.addColorStop(0.84, 'rgba(140,190,255,0)'); gr.addColorStop(1, 'rgba(140,190,255,0.6)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; }, { clamp: true });

    // ================= 質感 =================
    const M = {
      floor: mat(T.tile, { floor: true, tile: 2 }), shutter: mat(T.shutter, { gloss: 0.55, shin: 26, bump: 1.0 }), mortar: mat(T.mortar, { tile: 2.4, gloss: 0.05 }), tilewall: mat(T.tilewall, { tile: 1.6, gloss: 0.4, shin: 40, bump: 0.2 }),
      wood: mat(T.wood, { tile: 1.6, gloss: 0.12 }), corr: mat(T.corr, { tile: 1.3, gloss: 0.4, bump: 1.6 }), conc: mat(T.conc, { tile: 2.2, gloss: 0.06 }), metal: mat(T.metal, { tile: 1, gloss: 0.42, shin: 46, bump: 0.1 }),
      roof: mat(T.roof, { tile: 2, gloss: 0.25, side: THREE.DoubleSide }), fabric: mat(T.fabric, { tile: 1, gloss: 0.04, side: THREE.DoubleSide }), plain: mat(T.dark, { tile: 1.7, gloss: 0.2, bump: 0 }), glossy: mat(T.dark, { tile: 1.7, gloss: 0.9, shin: 70, bump: 0 }), crate: mat(T.crate, { gloss: 0.5, shin: 40, bump: 0.3 }), crateTop: mat(T.crateTop, { bump: 0 }), card: mat(T.card, { gloss: 0.05, bump: 0.3 }), styro: mat(T.styro, { gloss: 0.1, bump: 0.2 }),
      glass: mat(T.dark, { tile: 1, gloss: 1.6, shin: 120, bump: 0 }), shopglass: mat(T.shopglass, { gloss: 1.5, shin: 110, bump: 0.12, emis: 1 }), lantern: mat(T.lantern, { selW: 1, bump: 0 }), tube: mat(null, { selC: 1 }), emis: mat(null, {}), leaf: mat(T.leaf, { cutout: true, side: THREE.DoubleSide, bump: 0 }),
      flag: mat(T.dark, { side: THREE.DoubleSide, bump: 0 }), exit: mat(null, { always: 1, side: THREE.DoubleSide })
    };
    M.lantern0 = M.lantern; M.lanternB = mat(T.lantern2, { selW: 1, bump: 0 }); M.lanternC = mat(T.lantern3, { selW: 1, bump: 0 });
    const texMat = (tex, p) => mat(tex, Object.assign({ bump: 0.25, gloss: 0.12 }, p || {}));

    // ================= 形を集める道具 =================
    const occluders = [], lights = [];   // 焼くときに使う。occluders = [x0,y0,z0,x1,y1,z1,group]、lights = { p:[x,y,z], ch, pow, r0, range, regular }
    let curGroup = 'mid';
    function Builder() {
      const buckets = new Map(); const Mx = new THREE.Matrix4(); const stack = [];
      const tp = new V3(), tn = new V3();
      const B = {
        Mx,
        frame(x, y, z, ry, fn) { stack.push(Mx.clone()); const m = new THREE.Matrix4().makeRotationY(ry || 0); m.setPosition(x, y, z); Mx.multiply(m); fn(B); Mx.copy(stack.pop()); },
        bucket(m) { let b = buckets.get(m); if (!b) { b = { pos: [], nor: [], uv: [], col: [], em: [], idx: [] }; buckets.set(m, b); } return b; },
        // 四角(P から U・V の辺。向きは U×V)。0.7 m より細かく分ける(頂点に光を焼くため)
        quad(m, P, Uv, Vv, p) {
          p = p || {}; const b = B.bucket(m), lu = Math.hypot(Uv[0], Uv[1], Uv[2]), lv = Math.hypot(Vv[0], Vv[1], Vv[2]);
          const seg = p.seg || 0.7, nu = Math.max(1, Math.ceil(lu / seg)), nv = Math.max(1, Math.ceil(lv / seg)), base = b.pos.length / 3;
          tn.set(Uv[1] * Vv[2] - Uv[2] * Vv[1], Uv[2] * Vv[0] - Uv[0] * Vv[2], Uv[0] * Vv[1] - Uv[1] * Vv[0]).normalize().transformDirection(Mx);
          const col = p.col || [1, 1, 1], em = p.em || 0, tile = p.tile || m.userData.tile || 1, uvr = p.uv, uo = p.uo || 0, vo = p.vo || 0;
          for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
            const fu = i / nu, fv = j / nv; tp.set(P[0] + Uv[0] * fu + Vv[0] * fv, P[1] + Uv[1] * fu + Vv[1] * fv, P[2] + Uv[2] * fu + Vv[2] * fv).applyMatrix4(Mx);
            b.pos.push(tp.x, tp.y, tp.z); b.nor.push(tn.x, tn.y, tn.z); b.col.push(col[0], col[1], col[2]); b.em.push(em);
            if (uvr) b.uv.push(uvr[0] + (uvr[2] - uvr[0]) * fu, uvr[1] + (uvr[3] - uvr[1]) * fv); else b.uv.push(uo + lu * fu / tile, vo + lv * fv / tile);
          }
          for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, c = a + nu + 1; b.idx.push(a, a + 1, c + 1, a, c + 1, c); }
        },
        rect(m, x, y, w, h, z, p) { B.quad(m, [x, y, z], [w, 0, 0], [0, h, 0], p); },   // XY の面(+Z 向き)
        box(m, x0, y0, z0, x1, y1, z1, p) {
          p = p || {}; const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, sk = p.skip || '';
          if (!sk.includes('f')) B.quad(m, [x0, y0, z1], [dx, 0, 0], [0, dy, 0], p);
          if (!sk.includes('k')) B.quad(m, [x1, y0, z0], [-dx, 0, 0], [0, dy, 0], p);
          if (!sk.includes('r')) B.quad(m, [x1, y0, z1], [0, 0, -dz], [0, dy, 0], p);
          if (!sk.includes('l')) B.quad(m, [x0, y0, z0], [0, 0, dz], [0, dy, 0], p);
          if (!sk.includes('t')) B.quad(m, [x0, y1, z1], [dx, 0, 0], [0, 0, -dz], p);
          if (!sk.includes('b')) B.quad(m, [x0, y0, z0], [dx, 0, 0], [0, 0, dz], p);
          if (p.occ !== false && !B.noOcc && dx * dy * dz > 0.004) {   // 影と暗がりを作る箱として覚える
            let a = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < 8; i++) { tp.set(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0).applyMatrix4(Mx); if (B.occM) tp.applyMatrix4(B.occM); a[0] = Math.min(a[0], tp.x); a[1] = Math.min(a[1], tp.y); a[2] = Math.min(a[2], tp.z); a[3] = Math.max(a[3], tp.x); a[4] = Math.max(a[4], tp.y); a[5] = Math.max(a[5], tp.z); }
            a.push(curGroup); occluders.push(a);
          }
        },
        // 回転体(profile = [[半径, 高さ], …] を下から)。seg 角形
        lathe(m, x, y, z, profile, seg, p) {
          p = p || {}; const b = B.bucket(m), base = b.pos.length / 3, col = p.col || [1, 1, 1], em = p.em || 0, n = profile.length;
          for (let j = 0; j < n; j++) { const r = profile[j][0], yy = profile[j][1]; const pr = profile[Math.max(0, j - 1)], nx = profile[Math.min(n - 1, j + 1)]; let ny = -(nx[0] - pr[0]), nr = (nx[1] - pr[1]); const ln = Math.hypot(ny, nr) || 1; ny /= ln; nr /= ln;
            for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); tp.set(x + ca * r, y + yy, z + sa * r).applyMatrix4(Mx); tn.set(ca * nr, ny, sa * nr).transformDirection(Mx);
              b.pos.push(tp.x, tp.y, tp.z); b.nor.push(tn.x, tn.y, tn.z); b.col.push(col[0], col[1], col[2]); b.em.push(em); b.uv.push((p.uscale || 1) * (1 - i / seg), j / (n - 1)); } }
          for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, c = a + seg + 1; b.idx.push(a, c, c + 1, a, c + 1, a + 1); }
        },
        cyl(m, x, y, z, r, h, p) { p = p || {}; const r2 = p.r2 == null ? r : p.r2; B.lathe(m, x, y, z, [[0.0001, 0], [r, 0], [r2, h], [0.0001, h]], p.seg || 10, p); },
        // 2 点を結ぶ管
        tube(m, a, b2, r, p) {
          p = p || {}; const d = new V3(b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]), len = d.length(); if (len < 1e-5) return;
          const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), m4 = new THREE.Matrix4().makeRotationFromQuaternion(q); m4.setPosition(a[0], a[1], a[2]);
          stack.push(Mx.clone()); Mx.multiply(m4); B.lathe(m, 0, 0, 0, [[r, 0], [r, len]], p.seg || 6, p); Mx.copy(stack.pop());
        },
        build(parent, name) {
          const out = [];
          for (const [m, b] of buckets) { if (!b.idx.length) continue; const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
            g.setAttribute('aCol', new THREE.Float32BufferAttribute(b.col, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(b.em, 1)); g.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(b.pos.length), 3));
            g.setIndex(b.idx); g.computeBoundingSphere(); const mesh = new THREE.Mesh(g, m); mesh.name = name || ''; mesh.userData.group = curGroup; parent.add(mesh); out.push(mesh); }
          buckets.clear(); return out;
        }
      };
      return B;
    }

    const scene = new THREE.Scene();
    const parts = {};                       // 異変で動かす部品(名前 → Object3D)
    const allMeshes = [], floors = [], obstacles = [];
    const endT = new THREE.Group(), mid = new THREE.Group();   // 端の部品(4 か所に置く)と、真ん中(異変を置く所)
    function part(name, x, y, z, ry, fn, p) {     // 単独の部品を作って登録する
      const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry || 0; grp.updateMatrix(); const B = Builder(); B.occM = grp.matrix; B.noOcc = !!(p && p.noOcc); fn(B); const ms = B.build(grp, name); ms.forEach(m => allMeshes.push(m));
      (p && p.parent || mid).add(grp); parts[name] = grp; grp.userData.meshes = ms; return grp;
    }
    const light = (x, y, z, ch, pow, r0, range, regular) => lights.push({ p: [x, y, z], ch, pow, r0, range, regular: !!regular, group: curGroup });

    // ---- 小物 ----
    function lanternShape(B, x, y, z, s) { B.frame(x, y + rr(-0.05, 0.05), z, rr(0, 6.28), b => { b.Mx.multiply(new THREE.Matrix4().makeRotationZ(rr(-0.07, 0.07))); lanternShape0(b, 0, 0, 0, s, rr(2.2, 3.3) * (rnd() < 0.12 ? 0.55 : 1)); }); }
    function lanternShape0(B, x, y, z, s, emv) {    // 提灯(長い形)。ひもと上下の黒い輪つき
      s = s || 1; const pr = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pr.push([(0.085 + 0.095 * Math.sin(Math.PI * t) ** 0.7) * s, (0.02 + 0.50 * t) * s]); }
      B.lathe(M.lantern === M.lantern0 ? [M.lantern, M.lantern, M.lanternB, M.lanternC][Math.floor(rnd() * 4)] : M.lantern, x, y, z, pr, 14, { em: emv, col: [0.27, 0.27, 0.27], uscale: 2 });
      B.cyl(M.plain, x, y - 0.012 * s, z, 0.09 * s, 0.04 * s, { col: [0.03, 0.03, 0.03], seg: 12 }); B.cyl(M.plain, x, y + 0.515 * s, z, 0.09 * s, 0.045 * s, { col: [0.03, 0.03, 0.03], seg: 12 });
      B.tube(M.plain, [x, y + 0.55 * s, z], [x, y + 0.80 * s, z], 0.006, { col: [0.02, 0.02, 0.02], seg: 4 });
      B.tube(M.plain, [x, y - 0.012 * s, z], [x, y - 0.16 * s, z], 0.012, { col: [0.45, 0.06, 0.04], seg: 4 });   // 房
    }
    function fixture(B, x, z) {   // 蛍光灯(2 本組)。梁から吊る
      B.box(M.plain, x - 0.09, 4.86, z - 0.66, x + 0.09, 4.93, z + 0.66, { col: [0.55, 0.57, 0.56], occ: false });
      for (const dx of [-0.05, 0.05]) B.tube(M.tube, [x + dx, 4.835, z - 0.61], [x + dx, 4.835, z + 0.61], 0.019, { em: 5.5, seg: 6 });
      for (const dz of [-0.5, 0.5]) B.tube(M.plain, [x, 4.93, z + dz], [x, HT + 0.02, z + dz], 0.008, { col: [0.1, 0.1, 0.1], seg: 4 });
    }
    function pot(B, x, z, s, kind) {   // 植木鉢
      const c = [[0.36, 0.2, 0.13], [0.2, 0.22, 0.3], [0.42, 0.4, 0.36]][kind % 3];
      B.lathe(M.plain, x, 0, z, [[0.001, 0], [0.11 * s, 0], [0.16 * s, 0.26 * s], [0.175 * s, 0.27 * s], [0.14 * s, 0.25 * s], [0.001, 0.24 * s]], 10, { col: c });
      const n = 11 + kind % 3; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rr(0, 0.5), h = rr(0.25, 0.8) * s, w = rr(0.2, 0.4) * s, ca = Math.cos(a), sa = Math.sin(a), v = rr(0.5, 1); const lx = rr(-0.1, 0.1) * s, lz = rr(-0.1, 0.1) * s; B.quad(M.leaf, [x + lx - ca * w / 2, 0.2 * s, z + lz - sa * w / 2], [ca * w, 0, sa * w], [rr(-0.16, 0.16) * s, h, rr(-0.16, 0.16) * s], { col: [v, v, v], uv: rnd() < 0.5 ? [0, 0, 1, 1] : [1, 0, 0, 1] }); }
    }
    const U01 = [0, 0, 1, 1];
    function crate(B, x, y, z, w, h, d, c, ry) { B.frame(x + w / 2, y, z + d / 2, ry || rr(-0.12, 0.12), b => { b.box(M.crate, -w / 2, 0, -d / 2, w / 2, h, d / 2, { col: c, uv: U01, skip: 't' }); b.quad(M.crateTop, [-w / 2, h - 0.02, d / 2], [w, 0, 0], [0, 0, -d], { col: c, uv: U01 }); }); }
    function carton(B, x, y, z, w, h, d, m, ry) { B.frame(x + w / 2, y, z + d / 2, ry == null ? rr(-0.2, 0.2) : ry, b => { b.box(m || M.card, -w / 2, 0, -d / 2, w / 2, h, d / 2, { uv: U01, col: [rr(0.8, 1), rr(0.8, 1), rr(0.8, 1)] }); }); }
    function umbrellas(B, x, z) { B.lathe(M.metal, x, 0, z, [[0.14, 0], [0.16, 0.45], [0.165, 0.46], [0.15, 0.46]], 12, { col: [0.2, 0.22, 0.25] }); [[0.2, 0.3, 0.6], [0.1, 0.1, 0.1], [0.75, 0.75, 0.7]].forEach((c, i) => { const a = i * 2.1, ex = Math.cos(a) * 0.07, ez = Math.sin(a) * 0.07; B.tube(M.plain, [x + ex * 0.4, 0.05, z + ez * 0.4], [x + ex, 0.78, z + ez], 0.024, { col: c, seg: 6 }); B.tube(M.plain, [x + ex, 0.78, z + ez], [x + ex * 1.2, 0.93, z + ez * 1.2], 0.008, { col: [0.1, 0.1, 0.1], seg: 4 }); B.tube(M.plain, [x + ex * 1.2, 0.93, z + ez * 1.2], [x + ex * 2.0, 0.89, z + ez * 2.0], 0.008, { col: [0.1, 0.1, 0.1], seg: 4 }); }); }
    function bicycle(B, col) {   // 自転車(原点=後輪の接地点。+X へ前)
      const wheel = (cx) => { const R = 0.33, n = 18; for (let i = 0; i < n; i++) { const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283; B.tube(M.plain, [cx + Math.cos(a0) * R, R + Math.sin(a0) * R, 0], [cx + Math.cos(a1) * R, R + Math.sin(a1) * R, 0], 0.02, { col: [0.03, 0.03, 0.03], seg: 5 }); }
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; B.tube(M.metal, [cx, R, 0], [cx + Math.cos(a) * R * 0.95, R + Math.sin(a) * R * 0.95, 0], 0.003, { col: [0.7, 0.7, 0.7], seg: 3 }); } };
      wheel(0); wheel(1.06); const t = (a, b, r) => B.tube(M.glossy, a, b, r || 0.016, { col, seg: 6 });
      t([0, 0.33, 0], [0.42, 0.30, 0]); t([0.42, 0.30, 0], [0.30, 0.86, 0]); t([0, 0.33, 0], [0.30, 0.80, 0], 0.011); t([0.42, 0.30, 0], [0.86, 0.80, 0], 0.02); t([0.30, 0.74, 0], [0.86, 0.80, 0], 0.014); t([0.86, 0.80, 0], [1.06, 0.33, 0], 0.014); t([0.84, 0.76, 0], [0.80, 1.04, 0], 0.014);
      B.tube(M.metal, [0.80, 1.04, -0.24], [0.80, 1.04, 0.24], 0.011, { col: [0.7, 0.7, 0.7] }); for (const s of [-1, 1]) B.tube(M.plain, [0.80, 1.04, s * 0.17], [0.80, 1.04, s * 0.27], 0.017, { col: [0.05, 0.05, 0.05] });
      B.box(M.plain, 0.17, 0.87, -0.085, 0.43, 0.93, 0.085, { col: [0.07, 0.06, 0.05], occ: false });                 // サドル
      B.box(M.metal, 0.90, 0.74, -0.17, 1.22, 0.76, 0.17, { col: [0.5, 0.5, 0.5], occ: false }); for (const s of [-0.17, 0.17]) B.box(M.metal, 0.90, 0.76, s - 0.006, 1.22, 0.98, s + 0.006, { col: [0.45, 0.45, 0.45], occ: false }); B.box(M.metal, 1.21, 0.76, -0.17, 1.222, 0.98, 0.17, { col: [0.45, 0.45, 0.45], occ: false });   // 前かご
      B.box(M.metal, -0.22, 0.66, -0.07, 0.10, 0.675, 0.07, { col: [0.4, 0.4, 0.4], occ: false }); t([0.42, 0.30, 0], [0.42, 0.30, 0.10], 0.012); B.tube(M.metal, [0.20, 0.33, 0.10], [0.14, 0.02, 0.2], 0.008, { col: [0.6, 0.6, 0.6] });   // 荷台・スタンド
    }

    // ---- 壁に向かう座標(X=左から右、Y=上、Z=手前)で店を作る ----
    // side=+1 は x=+W/2 の壁、−1 は x=−W/2 の壁。z0 から幅 w
    function bayFrame(B, side, z0, w, fn) { if (side > 0) B.frame(HW, 0, z0, -Math.PI / 2, fn); else B.frame(-HW, 0, z0 + w, Math.PI / 2, fn); }
    const TINT = { cream: hex('#d8cdb2'), grey: hex('#a9adb0'), green: hex('#93ab98'), blue: hex('#8fa4bd'), rust: hex('#b08a68'), white: hex('#d8d8d2'), brown: hex('#8a6a52'), dark: hex('#3a3c42') };
    function shutter(B, x0, x1, p) {   // シャッター(箱・ひだ・下の横木・柱)
      p = p || {}; const top = p.top || 2.62, col = p.col || TINT.grey, lift = p.lift || 0;
      B.box(M.metal, x0, top, 0.0, x1, top + 0.3, 0.2, { col: [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7] });
      const su = rr(0, 1), sw = (x1 - x0) / 2 * (rnd() < 0.5 ? 1 : -1); B.rect(M.shutter, x0 + 0.05, lift, x1 - x0 - 0.1, top - lift, 0.05, { col: [col[0] * rr(0.8, 1.1), col[1] * rr(0.8, 1.1), col[2] * rr(0.8, 1.1)], uv: [su, 0, su + sw, 1], seg: 0.5 });
      B.box(M.metal, x0 + 0.05, lift, 0.04, x1 - 0.05, lift + 0.09, 0.085, { col: [0.5, 0.5, 0.5], occ: false });
      for (const x of [x0, x1 - 0.06]) B.box(M.metal, x, 0, 0.02, x + 0.06, top, 0.1, { col: [0.42, 0.42, 0.42], occ: false });
      B.box(M.metal, (x0 + x1) / 2 - 0.09, lift + 0.2, 0.05, (x0 + x1) / 2 + 0.09, lift + 0.26, 0.075, { col: [0.3, 0.3, 0.3], occ: false });   // 取っ手
    }
    function paper(B, tex, x, y, w, h, rot) { B.frame(x, y, 0.058 + rnd() * 0.004, 0, b => { const c = Math.cos(rot || 0), s = Math.sin(rot || 0); b.quad(M.plain, [-w / 2 * c + h / 2 * s + 0.012, -w / 2 * s - h / 2 * c - 0.016, -0.002], [w * c, w * s, 0], [-h * s, h * c, 0], { col: [0.02, 0.02, 0.02] }); b.quad(tex, [-w / 2 * c + h / 2 * s, -w / 2 * s - h / 2 * c, 0], [w * c, w * s, 0], [-h * s, h * c, 0], { uv: [0, 0, 1, 1], seg: 0.2 }); }); }
    function upper(B, w, p) {   // 2 階の壁・窓・室外機・配管
      const wm = M[p.wall || 'mortar'], col = p.wallCol || TINT.cream;
      B.rect(wm, 0, HS, w, HT - HS, 0, { col, uo: rnd() * 3, vo: rnd() * 3 });
      const nw = p.windows == null ? 2 : p.windows, ww = p.winW || 0.9;
      for (let i = 0; i < nw; i++) { const cx = w * (i + 1) / (nw + 1) + (p.winOff || 0), y0 = HS + 0.45, y1 = HT - 0.45, lit = p.lit === i;
        B.box(M.metal, cx - ww / 2 - 0.05, y0 - 0.05, 0, cx + ww / 2 + 0.05, y1 + 0.05, 0.05, { col: [0.25, 0.26, 0.28] });
        B.rect(lit ? M.emis : M.glass, cx - ww / 2, y0, ww, y1 - y0, 0.055, lit ? { col: [0.9, 0.62, 0.3], em: 0.5 } : { col: [0.05, 0.06, 0.08] });
        B.box(M.metal, cx - 0.015, y0, 0.05, cx + 0.015, y1, 0.07, { col: [0.3, 0.31, 0.33], occ: false });
        if (p.rail) for (let k = 0; k < 7; k++) B.box(M.metal, cx - ww / 2 + k * ww / 6 - 0.008, y0 - 0.05, 0.1, cx - ww / 2 + k * ww / 6 + 0.008, y0 + 0.4, 0.116, { col: [0.2, 0.2, 0.2], occ: false });
        if (p.rail) B.box(M.metal, cx - ww / 2 - 0.03, y0 + 0.4, 0.09, cx + ww / 2 + 0.03, y0 + 0.43, 0.126, { col: [0.2, 0.2, 0.2], occ: false }); }
      if (p.ac != null) { const ax = p.ac, ay = HS + 0.28; B.box(M.metal, ax, ay, 0.06, ax + 0.78, ay + 0.55, 0.36, { col: [0.72, 0.72, 0.68] }); B.cyl(M.plain, ax + 0.27, ay + 0.275, 0.362, 0.2, 0.004, { col: [0.1, 0.1, 0.1], seg: 16 }); B.frame(ax + 0.27, ay + 0.275, 0.362, 0, b => { for (let k = 0; k < 6; k++) b.box(M.metal, -0.2, -0.19 + k * 0.07, 0, 0.2, -0.175 + k * 0.07, 0.012, { col: [0.5, 0.5, 0.48], occ: false }); });
        B.box(M.metal, ax - 0.02, ay - 0.05, 0, ax + 0.8, ay, 0.38, { col: [0.3, 0.3, 0.3], occ: false }); B.tube(M.plain, [ax + 0.82, ay + 0.3, 0.1], [ax + 0.95, ay + 0.3, 0.04], 0.02, { col: [0.8, 0.8, 0.75] }); B.tube(M.plain, [ax + 0.95, ay + 0.3, 0.04], [ax + 0.95, HT - 0.2, 0.04], 0.02, { col: [0.8, 0.8, 0.75] }); }
      if (p.pipe != null) { B.tube(M.metal, [p.pipe, 0, 0.07], [p.pipe, HT, 0.07], 0.035, { col: [0.45, 0.46, 0.44], seg: 8 }); for (const y of [0.9, 2.4, 4.3]) B.box(M.metal, p.pipe - 0.05, y, 0, p.pipe + 0.05, y + 0.03, 0.11, { col: [0.3, 0.3, 0.3], occ: false }); }
      if (p.cable) { let y = HS + 0.12 + rnd() * 0.1; B.tube(M.plain, [0, y, 0.02], [w, y + rr(-0.05, 0.05), 0.02], 0.008, { col: [0.03, 0.03, 0.03], seg: 4 }); B.tube(M.plain, [0, y + 0.05, 0.02], [w, y + 0.03, 0.02], 0.006, { col: [0.05, 0.05, 0.05], seg: 4 }); }
      if (w > 3) { const mx = rr(0.5, w - 0.8); B.box(M.plain, mx, HS + 0.5, 0, mx + 0.26, HS + 0.86, 0.11, { col: [0.5, 0.5, 0.48] }); B.tube(M.plain, [mx + 0.13, HS + 0.5, 0.05], [mx + 0.13, HS, 0.05], 0.012, { col: [0.3, 0.3, 0.3], seg: 4 }); const vx = rr(0.4, w - 0.6); B.box(M.metal, vx, HT - 0.62, 0, vx + 0.3, HT - 0.42, 0.16, { col: [0.36, 0.36, 0.36] }); }
      B.box(M.conc, 0, HS - 0.02, 0, w, HS + 0.05, 0.07, { col: [0.3, 0.3, 0.3], occ: false });
      B.box(M.metal, 0, HT - 0.12, 0, w, HT, 0.2, { col: [0.2, 0.22, 0.24] });   // 軒の樋
    }
    function signBand(B, w, tex, p) {   // 店の上の看板
      p = p || {}; const x0 = p.x0 == null ? 0.25 : p.x0, x1 = p.x1 == null ? w - 0.25 : p.x1;
      B.box(M.plain, x0, H1 + 0.08, 0, x1, HS - 0.06, 0.16, { col: [0.18, 0.18, 0.2] });
      B.rect(tex, x0 + 0.04, H1 + 0.12, x1 - x0 - 0.08, HS - H1 - 0.22, 0.165, { uv: [0, 0, 1, 1], em: p.em || 0 });
      if (p.lamps) for (let i = 0; i < p.lamps; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / p.lamps; B.tube(M.metal, [x, HS - 0.05, 0.1], [x, HS + 0.08, 0.42], 0.01, { col: [0.2, 0.2, 0.2] }); B.cyl(M.metal, x, HS + 0.02, 0.42, 0.06, 0.1, { col: [0.2, 0.2, 0.2], r2: 0.03 }); }
    }
    function awning(B, x0, x1, c1, c2, p) {   // 日よけ(しま模様の布+前だれ)
      p = p || {}; const y0 = p.y || H1 - 0.02, d = p.d || 1.0, drop = p.drop || 0.42, n = Math.round((x1 - x0) / 0.25);
      for (let i = 0; i < n; i++) { const xa = x0 + (x1 - x0) * i / n, xb = x0 + (x1 - x0) * (i + 1) / n, c = i % 2 ? c1 : c2; B.quad(M.fabric, [xa, y0 - drop, d], [xb - xa, 0, 0], [0, drop, -d + 0.08], { col: c, uv: [0, 0, 0.1, 1], seg: 0.5 }); B.quad(M.fabric, [xa, y0 - drop - 0.2, d], [xb - xa, 0, 0], [0, 0.2, 0], { col: [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85], uv: [0, 0, 0.1, 0.3] }); }
      for (const x of [x0, x1]) B.tube(M.metal, [x, y0 - drop, d], [x, y0 - 0.9, 0.06], 0.012, { col: [0.3, 0.3, 0.3] });
      occluders.push((() => { const a = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; const t = new V3(); for (const [x, y, z] of [[x0, y0 - drop, 0], [x1, y0 - drop + 0.06, d]]) { t.set(x, y, z).applyMatrix4(B.Mx); a[0] = Math.min(a[0], t.x); a[1] = Math.min(a[1], t.y); a[2] = Math.min(a[2], t.z); a[3] = Math.max(a[3], t.x); a[4] = Math.max(a[4], t.y); a[5] = Math.max(a[5], t.z); } a.push(curGroup); return a; })());
    }
    function projSign(B, x, y0, y1, tex, em) {   // 袖看板(壁から突き出す縦の看板)
      B.box(M.plain, x - 0.07, y0, 0.3, x + 0.07, y1, 0.86, { col: [0.16, 0.16, 0.18] });
      B.quad(tex, [x + 0.072, y0 + 0.04, 0.83], [0, 0, -0.5], [0, y1 - y0 - 0.08, 0], { uv: [0, 0, 1, 1], em }); B.quad(tex, [x - 0.072, y0 + 0.04, 0.33], [0, 0, 0.5], [0, y1 - y0 - 0.08, 0], { uv: [0, 0, 1, 1], em });
      for (const y of [y0 + 0.1, y1 - 0.1]) B.tube(M.metal, [x, y, 0], [x, y, 0.3], 0.012, { col: [0.2, 0.2, 0.2] });
    }
    function pilaster(B, x) { B.box(M.conc, x - 0.15, 0, 0, x + 0.15, HT, 0.17, { col: [0.62, 0.6, 0.56], seg: 0.5 }); B.box(M.conc, x - 0.17, 0, 0, x + 0.17, 0.25, 0.19, { col: [0.4, 0.39, 0.37], occ: false }); }
    function glassFront(B, x0, x1, p) {   // ガラスの戸の店先(中は暗い)
      p = p || {}; const top = p.top || 2.6, fc = p.frame || [0.2, 0.2, 0.22];
      B.rect(M.shopglass, x0, 0.12, x1 - x0, top - 0.12, 0.03, { uv: [rr(0, 0.2), 0, rr(0.7, 1), 1], em: 0.05 }); B.box(M.metal, x0, 0.95, 0.02, x1, 1.0, 0.07, { col: fc, occ: false });
      B.box(M.metal, x0, 0, 0, x1, 0.12, 0.09, { col: fc }); B.box(M.metal, x0, top, 0, x1, top + 0.1, 0.09, { col: fc });
      const n = p.n || 3; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; B.box(M.metal, x - 0.025, 0.12, 0.02, x + 0.025, top, 0.08, { col: fc, occ: false }); }
      B.rect(M.mortar, x0, top + 0.1, x1 - x0, H1 - top - 0.02, 0.0, { col: p.wallCol || TINT.cream });
    }

    // ================= 端の部品(つなぎの東半分+通路の最初の Z0 m)。4 か所に同じ形で置く =================
    function buildEnd() {
      curGroup = 'end'; const B = Builder();
      // 床
      B.quad(M.floor, [-C / 2, 0, 0], [C / 2 + HW, 0, 0], [0, 0, -W], { seg: 0.25, tile: 2 });   // つなぎ(上向き)
      B.quad(M.floor, [-HW, 0, Z0], [W, 0, 0], [0, 0, -Z0], { seg: 0.25, tile: 2 });
      // つなぎの南の壁(z=−W)。西側は店、通路の正面はつきあたりの写真館
      B.frame(-C / 2, 0, -W, 0, b => {
        const w = C / 2 - HW;   // 3.5 m
        shutter(b, 0.0, w - 0.3, { col: TINT.green }); b.rect(M.mortar, 0, 2.92, w, H1 - 2.92, 0, { col: TINT.cream });
        signBand(b, w, signTex('ふとんの ゆめまくら', { bg: '#2c4a6e', fg: '#efe6d0', font: MARU }), { x0: 0.1, x1: w - 0.3 });
        upper(b, w, { wall: 'mortar', wallCol: TINT.cream, windows: 1, ac: 0.3, cable: 1 }); pilaster(b, w - 0.15);
        paper(b, texMat(paperTex(['本日の', '営業は', '終了', 'しました'], { red: 2 })), 1.2, 1.5, 0.42, 0.6, 0.03);
      });
      B.frame(-HW, 0, -W, 0, b => {   // つきあたり(幅 W)
        b.rect(M.tilewall, 0, 0, W, H1, 0, { col: [0.8, 0.8, 0.85] });
        b.box(M.wood, 0.5, 0.1, 0, 2.5, 2.5, 0.1, { col: [0.5, 0.45, 0.42] }); b.rect(texMat(ctex(512, 512, (g, w, h) => { g.fillStyle = '#e8c890'; g.fillRect(0, 0, w, h); const gr = g.createRadialGradient(w / 2, h * 0.4, 20, w / 2, h * 0.4, 380); gr.addColorStop(0, 'rgba(255,240,200,0.9)'); gr.addColorStop(1, 'rgba(120,70,30,0.9)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
          for (const [x, y, ww, hh] of [[40, 50, 130, 170], [200, 40, 110, 140], [340, 60, 130, 170], [60, 270, 150, 190], [250, 240, 100, 130], [370, 280, 110, 150]]) { g.fillStyle = '#2a1c10'; g.fillRect(x, y, ww, hh); g.fillStyle = '#8a6a30'; g.fillRect(x + 5, y + 5, ww - 10, hh - 10); const pg = g.createLinearGradient(0, y, 0, y + hh); pg.addColorStop(0, '#cfc4ae'); pg.addColorStop(1, '#8f8676'); g.fillStyle = pg; g.fillRect(x + 11, y + 11, ww - 22, hh - 22); g.save(); g.beginPath(); g.rect(x + 11, y + 11, ww - 22, hh - 22); g.clip(); g.filter = 'blur(2.5px)'; g.fillStyle = '#5a5048'; g.beginPath(); g.ellipse(x + ww / 2, y + hh * 0.40, ww * 0.15, hh * 0.15, 0, 0, 6.28); g.fill(); g.fillStyle = '#3a342e'; g.beginPath(); g.ellipse(x + ww / 2, y + hh * 0.98, ww * 0.36, hh * 0.40, 0, Math.PI, 0); g.fill(); g.beginPath(); g.ellipse(x + ww / 2, y + hh * 0.34, ww * 0.17, hh * 0.10, 0, Math.PI, 0); g.fill(); g.restore(); g.filter = 'none'; }
          blotch(g, w, h, 10, 'rgba(40,20,5,1)', 0.25, 40, 160); }, { clamp: true }), { bump: 0 }), 0.6, 0.6, 1.8, 1.8, 0.105, { uv: [0, 0, 1, 1], em: 0.3 });
        shutter(b, 2.8, 4.6, { col: TINT.white, top: 2.5 }); b.box(M.metal, 0.5, 2.5, 0, 2.5, 2.62, 0.14, { col: [0.2, 0.18, 0.16] });
        signBand(b, W, signTex('ほしみ写真館', { bg: '#1c1a1c', fg: '#e8d9b0', font: MINCHO, sub: '記念写真・証明写真', grime: 0.6 }), { x0: 0.4, x1: W - 0.4, lamps: 3 });
        upper(b, W, { wall: 'tilewall', wallCol: [0.8, 0.8, 0.85], windows: 0 });
        // アーケードの名前の電飾
        b.box(M.plain, 0.5, HS + 0.25, 0, W - 0.5, HS + 1.35, 0.14, { col: [0.1, 0.1, 0.12] });
        b.rect(texMat(ctex(1024, 256, (g, w, h) => { g.fillStyle = '#0c0a0c'; g.fillRect(0, 0, w, h); g.font = `900 150px ${MINCHO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ff4a30'; g.shadowBlur = 26; g.fillStyle = '#ffb49a'; g.fillText(o.arcadeName, w / 2, h / 2 + 6); g.shadowBlur = 0; g.strokeStyle = '#ff6a48'; g.lineWidth = 5; g.strokeRect(22, 22, w - 44, h - 44); }, { clamp: true }), { bump: 0 }), 0.55, HS + 0.3, W - 1.1, 1.0, 0.145, { uv: [0, 0, 1, 1], em: 1.7 });
        pot(b, 0.25, 0.3, 1.2, 0); pot(b, 2.65, 0.28, 0.9, 2);
      });
      light(-HW + 1.5, 1.6, -W + 0.7, 0, 0.9, 1.3, 5, true); light(0, HS + 0.8, -W + 0.5, 0, 1.4, 1.6, 6, true);
      // つなぎの北の壁(z=0、−z 向き)
      B.frame(-HW, 0, 0, Math.PI, b => {
        const w = C / 2 - HW; b.rect(M.tilewall, 0, 0, w, H1, 0, { col: [0.75, 0.72, 0.7] });
        b.box(M.wood, 0.5, 1.0, 0, 2.7, 2.3, 0.07, { col: [0.36, 0.5, 0.4] }); b.rect(M.plain, 0.58, 1.08, 2.04, 1.14, 0.075, { col: [0.2, 0.3, 0.24], occ: false });
        b.frame(0, 0, 0.022, 0, bb => { paper(bb, texMat(paperTex(['異変を', '見つけたら', '引き返す', 'こと'], { red: 2, bg: '#efe8d4' })), 1.0, 1.66, 0.62, 0.9, -0.02); paper(bb, texMat(paperTex(['何もなければ', 'そのまま', '進むこと'], { bg: '#e2dccb' })), 1.75, 1.72, 0.5, 0.7, 0.03); paper(bb, texMat(paperTex(['防犯', 'カメラ', '作動中'], { bg: '#e9d86a', w: 256, h: 256 })), 2.3, 1.55, 0.4, 0.4, 0.05); });
        signBand(b, w, signTex('ほしみ銀座 掲示板', { bg: '#3a5a44', fg: '#eee6cc', grime: 1.4 }), { x0: 0.3, x1: w - 0.2 });
        upper(b, w, { wall: 'corr', wallCol: TINT.grey, windows: 0, pipe: 0.25, cable: 1 }); pilaster(b, 0.02);
        b.box(M.plain, 2.95, 0.02, 0.05, 3.3, 0.62, 0.35, { col: [0.6, 0.06, 0.05] });   // 消火器の箱
      });
      // 角の東の壁(x=+W/2、z=−W〜0)。たばこ屋
      bayFrame(B, 1, -W, W, b => {
        b.rect(M.mortar, 0, 0, W, H1, 0, { col: TINT.brown }); shutter(b, 0.5, 2.3, { col: TINT.rust, top: 2.2 });
        b.box(M.wood, 2.7, 0.9, 0, 4.5, 1.02, 0.3, { col: [0.5, 0.42, 0.36] }); b.rect(M.glass, 2.75, 1.02, 1.7, 1.1, 0.04, { col: [0.05, 0.06, 0.08] }); b.box(M.metal, 2.7, 2.12, 0, 4.5, 2.2, 0.1, { col: [0.25, 0.22, 0.2] });
        signBand(b, W, signTex('たばこ・切手', { bg: '#a02a22', fg: '#f2e8d0', sub: 'つきのわ商店' }), { x0: 0.4, x1: W - 0.4 });
        upper(b, W, { wall: 'mortar', wallCol: TINT.brown, windows: 2, rail: 1, cable: 1, ac: 3.6 }); pilaster(b, W - 0.02);
        b.cyl(M.metal, 2.3, 0, 0.5, 0.13, 0.7, { col: [0.5, 0.5, 0.5], seg: 12 });   // 灰皿
        paper(b, texMat(paperTex(['定休日', '水よう'], { w: 256, h: 200 })), 1.4, 1.5, 0.4, 0.3, -0.04);
      });
      // 通路の最初の Z0 m。左右の店
      bayFrame(B, 1, 0, Z0, b => {
        pilaster(b, 0.02); b.rect(M.mortar, 0, 0, Z0, H1, 0, { col: TINT.cream });
        shutter(b, 0.4, 2.9, { col: TINT.cream }); shutter(b, 3.1, 5.6, { col: TINT.cream });
        signBand(b, Z0, signTex('呉服 はなだ屋', { bg: '#efe7d2', fg: '#3a2a52', font: MINCHO, border: '#3a2a52' }), { x0: 0.4, x1: Z0 - 0.3 });
        awning(b, 0.4, 5.6, hex('#7a8ea8'), hex('#d8d2c0'), { d: 0.8 });
        upper(b, Z0, { wall: 'mortar', wallCol: TINT.cream, windows: 3, rail: 1, cable: 1, pipe: 5.85 });
        projSign(b, 3.0, 4.0, 5.2, signTex('呉服', { w: 200, h: 480, vertical: true, bg: '#3a2a52', fg: '#efe7d2', font: MINCHO }), 0);
        paper(b, texMat(paperTex(['店主', '腰痛のため', 'しばらく', '休みます'])), 1.6, 1.55, 0.42, 0.6, 0.02);
        umbrellas(b, 4.8, 0.42);
      });
      bayFrame(B, -1, 0, Z0, b => {
        pilaster(b, Z0 - 0.02); b.rect(M.corr, 0, 0, Z0, H1, 0, { col: TINT.grey });
        shutter(b, 0.3, 3.3, { col: TINT.rust }); b.box(M.wood, 3.6, 0, 0, 5.5, 2.5, 0.08, { col: [0.4, 0.36, 0.34] }); b.rect(M.glass, 3.85, 1.2, 1.4, 1.0, 0.085, { col: [0.05, 0.06, 0.08] });
        signBand(b, Z0, signTex('貸店舗', { bg: '#d8d4c8', fg: '#b3261e', sub: 'お問い合わせは組合まで', grime: 2 }), { x0: 0.3, x1: 3.4 });
        upper(b, Z0, { wall: 'corr', wallCol: TINT.grey, windows: 2, ac: 4.2, cable: 1 });
        paper(b, texMat(paperTex(['テナント', '募集中'], { w: 300, h: 220, red: 0 })), 1.8, 1.6, 0.6, 0.44, -0.03);
        pot(b, 3.45, 0.3, 1.0, 1); crate(b, 0.5, 0, 0.26, 0.5, 0.3, 0.36, [0.8, 0.62, 0.15]); crate(b, 0.52, 0.3, 0.27, 0.5, 0.3, 0.36, [0.75, 0.2, 0.15]); carton(b, 1.2, 0, 0.25, 0.5, 0.36, 0.4);
      });
      roof(B, -W, Z0, -HW, HW, true); roofX(B);
      B.quad(M.corr, [-HW, HT, -W], [W, 0, 0], [0, HR - HT, 0], { col: [0.3, 0.33, 0.4] }); B.quad(M.corr, [-HW, HT, -W], [0, 0, W], [0, HR - HT, 0], { col: [0.3, 0.33, 0.4] });
      // 灯り:提灯(左右の列)・蛍光灯
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const z = 0.8 + 1.6 * k; lanternShape(B, s * 1.95, 3.42, z); light(s * 1.95, 3.6, z, 0, 1.0, 1.15, 5, true); }
      B.tube(M.plain, [1.95, 4.22, -W], [1.95, 4.22, Z0], 0.006, { col: [0.02, 0.02, 0.02], seg: 4 }); B.tube(M.plain, [-1.95, 4.22, -W], [-1.95, 4.22, Z0], 0.006, { col: [0.02, 0.02, 0.02], seg: 4 });
      for (const z of [-0.8, -2.4, -4.0]) { lanternShape(B, 1.95, 3.42, z); light(1.95, 3.6, z, 0, 1.0, 1.15, 5, true); }
      for (const x of [-3.2, -4.8]) { lanternShape(B, x, 3.42, -W + 0.6); light(x, 3.6, -W + 0.6, 0, 1.0, 1.15, 5, true); }
      B.tube(M.plain, [-C / 2, 4.22, -W + 0.6], [HW, 4.22, -W + 0.6], 0.006, { col: [0.02, 0.02, 0.02], seg: 4 });
      fixture(B, 0, 4); light(0, 4.8, 4, 1, 4.3, 2.3, 10, true);
      B.frame(-3.6, 0, -HW, Math.PI / 2, b => fixture(b, 0, 0)); light(-3.6, 4.8, -HW, 1, 4.3, 2.3, 10, true);
      bunting(B, 2, -2.3, 2.3, 0); bunting(B, 5.9, -2.3, 2.3, 1);
      B.build(endT, 'end').forEach(m => allMeshes.push(m));
    }
    // 屋根(波板のアーチ)と鉄骨。z0〜z1 の範囲
    function roof(B, z0, z1, xa, xb, withTruss) {
      const n = 8, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([xa + (xb - xa) * t, HT + (HR - HT) * Math.sin(Math.PI * t) ** 0.8]); }
      for (let i = 0; i < n; i++) { const a = pts[i], b = pts[i + 1]; B.quad(M.roof, [a[0], a[1], z0], [b[0] - a[0], b[1] - a[1], 0], [0, 0, z1 - z0], { col: [0.5, 0.56, 0.7], em: 0.05, seg: 1.2, tile: 2 }); }
      for (let z = Math.ceil(z0 / 2) * 2; z <= z1 + 0.001; z += 2) {
        const big = Math.round(z) % 4 === 0;
        for (let i = 0; i < n; i++) { const a = pts[i], b = pts[i + 1]; B.tube(M.metal, [a[0], a[1] - 0.05, z], [b[0], b[1] - 0.05, z], big ? 0.05 : 0.028, { col: [0.2, 0.26, 0.24], seg: 6 }); }
        if (big && withTruss) { B.box(M.metal, xa, HT - 0.02, z - 0.045, xb, HT + 0.1, z + 0.045, { col: [0.2, 0.26, 0.24], occ: false }); for (const t of [0.25, 0.5, 0.75]) { const x = xa + (xb - xa) * t; B.tube(M.metal, [x, HT + 0.05, z], [x, HT + (HR - HT) * Math.sin(Math.PI * t) ** 0.8 - 0.05, z], 0.02, { col: [0.2, 0.26, 0.24], seg: 5 }); } }
      }
      for (const t of [0.25, 0.5, 0.75]) { const x = xa + (xb - xa) * t, y = HT + (HR - HT) * Math.sin(Math.PI * t) ** 0.8 - 0.03; B.tube(M.metal, [x, y, z0], [x, y, z1], 0.022, { col: [0.2, 0.26, 0.24], seg: 5 }); }
    }
    function roofX(B) {   // つなぎの屋根(x 方向)。回して使う
      B.frame(0, 0, 0, 0, b => { const n = 8, x0 = -C / 2, x1 = -HW; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, za = -W + W * t0, zb = -W + W * t1, ya = HT + (HR - HT) * Math.sin(Math.PI * t0) ** 0.8, yb = HT + (HR - HT) * Math.sin(Math.PI * t1) ** 0.8;
        b.quad(M.roof, [x0, ya, za], [x1 - x0, 0, 0], [0, yb - ya, zb - za], { col: [0.5, 0.56, 0.7], em: 0.05, seg: 1.2, tile: 2 });
        for (const x of [-4, -C / 2]) b.tube(M.metal, [x, ya - 0.05, za], [x, yb - 0.05, zb], 0.05, { col: [0.2, 0.26, 0.24], seg: 6 }); }
        b.box(M.metal, -4.045, HT - 0.02, -W, -3.955, HT + 0.1, 0, { col: [0.2, 0.26, 0.24], occ: false }); });
    }
    const FLAGC = [hex('#b8402e'), hex('#d8c070'), hex('#3a6a9a'), hex('#d8d4c8'), hex('#4a8a5a'), hex('#c87a3a')];
    function bunting(B, z, xa, xb, off, m) {   // 万国旗(たるんだひも+三角の旗)
      const n = 13, y0 = 4.62, sag = 0.34; let prev = null;
      for (let i = 0; i <= n; i++) { const t = i / n, x = xa + (xb - xa) * t, y = y0 - sag * 4 * t * (1 - t), p = [x, y, z]; if (prev) { B.tube(M.plain, prev, p, 0.004, { col: [0.05, 0.05, 0.05], seg: 3 });
        const mx = (prev[0] + x) / 2, my = (prev[1] + y) / 2, c = FLAGC[(i + off * 2) % FLAGC.length], hw = (xb - xa) / n * 0.42; const b = B.bucket(m || M.flag), base = b.pos.length / 3, tp = new V3();
        for (const q of [[mx - hw, my, z], [mx + hw, my, z], [mx + rr(-0.02, 0.02), my - 0.3, z + rr(-0.03, 0.03)]]) { tp.set(q[0], q[1], q[2]).applyMatrix4(B.Mx); b.pos.push(tp.x, tp.y, tp.z); b.nor.push(0, 0, -1); b.col.push(c[0], c[1], c[2]); b.em.push(0); b.uv.push(0.5, 0.5); } b.idx.push(base, base + 1, base + 2); } prev = p; }
    }

    // ================= 真ん中(z = Z0 〜 L−Z0)。店は 1 軒ずつ別の作り。異変はここだけ =================
    function buildMid() {
      curGroup = 'mid'; const B = Builder(), z0 = Z0, z1 = L - Z0, BW = (z1 - z0) / 5;
      B.quad(M.floor, [-HW, 0, z1], [W, 0, 0], [0, 0, -(z1 - z0)], { seg: 0.25, tile: 2 });
      // ---- 左(+x)の列:青果・床屋・喫茶・時計屋・金物 ----
      bayFrame(B, 1, z0, BW, b => {   // 青果 ななほし
        pilaster(b, 0.02); b.rect(M.mortar, 0, 0, BW, H1, 0, { col: TINT.white }); shutter(b, 0.35, 3.65, { col: TINT.green, lift: 0 });
        signBand(b, BW, signTex('青果 ななほし', { bg: '#2e6a3e', fg: '#f1ead0', font: MARU, sub: 'やさい・くだもの' }), { lamps: 2 });
        awning(b, 0.2, 3.8, hex('#3e7a4a'), hex('#e2dcc8'), { d: 1.15 });
        upper(b, BW, { wall: 'mortar', wallCol: TINT.white, windows: 2, ac: 0.4, cable: 1 });
        crate(b, 0.5, 0, 0.3, 0.52, 0.3, 0.38, [0.8, 0.62, 0.15]); crate(b, 0.52, 0.3, 0.31, 0.52, 0.3, 0.38, [0.2, 0.42, 0.7]); crate(b, 1.15, 0, 0.3, 0.52, 0.3, 0.38, [0.2, 0.42, 0.7]); crate(b, 0.55, 0.6, 0.3, 0.52, 0.3, 0.38, [0.3, 0.55, 0.3]);
        carton(b, 2.2, 0, 0.3, 0.6, 0.4, 0.45); carton(b, 2.24, 0.4, 0.33, 0.55, 0.36, 0.42); carton(b, 2.9, 0, 0.28, 0.5, 0.34, 0.4, M.styro); carton(b, 2.92, 0.34, 0.3, 0.5, 0.34, 0.4, M.styro);
        paper(b, texMat(paperTex(['あすの特売', 'だいこん', 'みかん'], { red: 0, w: 300, h: 300 })), 1.9, 1.7, 0.5, 0.5, 0.04);
      });
      bayFrame(B, 1, z0 + BW, BW, b => {   // バーバー ツキノワ
        pilaster(b, 0.02); b.rect(M.tilewall, 0, 0, BW, H1, 0, { col: [0.6, 0.75, 0.9] });
        b.box(M.plain, 0.5, 0, 0, 1.5, 2.3, 0.07, { col: [0.5, 0.58, 0.62] }); b.rect(M.glass, 0.62, 0.9, 0.76, 1.25, 0.075, { col: [0.05, 0.07, 0.1] }); b.box(M.metal, 1.36, 1.0, 0.07, 1.4, 1.3, 0.12, { col: [0.6, 0.6, 0.6], occ: false });
        b.box(M.plain, 1.8, 0.85, 0, 3.6, 2.3, 0.06, { col: [0.5, 0.58, 0.62] }); b.rect(texMat(ctex(256, 256, (g, w, h) => { g.fillStyle = '#c8ccc8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, i * 10 + 6, w, 3); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(0, i * 10, w, 2); } }), { bump: 0, gloss: 0.3 }), 1.88, 0.93, 1.64, 1.3, 0.065, { uv: [0, 0, 1, 1], col: [0.15, 0.17, 0.2] }); b.box(M.plain, 1.8, 0.78, 0, 3.6, 0.85, 0.12, { col: [0.5, 0.58, 0.62] }); b.rect(M.shopglass, 0.62, 0.9, 0.76, 1.25, 0.078, { uv: [0.1, 0.2, 0.5, 0.9], em: 0.04 });
        signBand(b, BW, signTex('バーバー ツキノワ', { bg: '#f0f0ea', fg: '#1e3a7a', sub: 'カット・顔そり', border: '#b3261e' }));
        upper(b, BW, { wall: 'tilewall', wallCol: [0.6, 0.75, 0.9], windows: 1, winW: 1.6, lit: 0, cable: 1, pipe: 3.8 });
        pot(b, 3.75, 0.3, 1.1, 1); pot(b, 0.3, 0.28, 0.8, 2);
      });
      bayFrame(B, 1, z0 + BW * 2, BW, b => {   // 純喫茶 よあけ
        pilaster(b, 0.02); b.rect(M.wood, 0, 0, BW, H1, 0, { col: [0.75, 0.62, 0.5] }); b.rect(M.tilewall, 0, 0, BW, 0.8, 0.02, { col: [0.7, 0.5, 0.4] });
        b.rect(M.plain, 0.6, 0, 0.95, 2.2, 0.012, { col: [0.01, 0.01, 0.012] }); b.box(M.wood, 2.15, 0.86, 0, 3.7, 2.3, 0.07, { col: [0.3, 0.22, 0.16] }); b.box(M.wood, 2.1, 0.78, 0, 3.75, 0.86, 0.16, { col: [0.3, 0.22, 0.16] });
        signBand(b, BW, signTex('純喫茶 よあけ', { bg: '#3a2418', fg: '#e8c88a', font: MINCHO, sub: 'COFFEE & 軽食' }), { lamps: 2 });
        awning(b, 0.3, 3.7, hex('#6a2a22'), hex('#6a2a22'), { d: 0.7, drop: 0.3 });
        upper(b, BW, { wall: 'wood', wallCol: [0.6, 0.5, 0.42], windows: 2, lit: 1, cable: 1, ac: 2.9 });
        b.box(M.wood, 0.25, 0.9, 0.1, 0.5, 1.9, 0.6, { col: [0.3, 0.22, 0.16] }); b.rect(M.emis, 0.5, 1.0, 0.001, 0.8, 0.105, { col: [1, 0.7, 0.35], em: 0.0 });
        pot(b, 1.9, 0.3, 1.3, 0); pot(b, 3.8, 0.26, 0.9, 1);
        paper(b, texMat(paperTex(['モーニング', 'あさ七時から'], { w: 320, h: 200, bg: '#e9dcc0' })), 1.82, 1.9, 0.5, 0.3, 0.0);
      });
      bayFrame(B, 1, z0 + BW * 3, BW, b => {   // 時計・めがね ひつじ堂
        pilaster(b, 0.02); b.rect(M.mortar, 0, 0, BW, H1, 0, { col: [0.5, 0.48, 0.5] }); b.rect(M.conc, 0, 0, BW, 0.7, 0.02, { col: [0.3, 0.3, 0.32] });
        shutter(b, 2.6, 3.8, { col: TINT.dark, top: 2.3 }); b.box(M.metal, 0.3, 0.7, 0, 2.4, 0.78, 0.2, { col: [0.6, 0.5, 0.3] }); b.box(M.metal, 0.3, 2.3, 0, 2.4, 2.38, 0.12, { col: [0.6, 0.5, 0.3] });
        signBand(b, BW, signTex('時計・めがね ひつじ堂', { bg: '#1a2a3a', fg: '#e0c070', font: MINCHO }));
        upper(b, BW, { wall: 'mortar', wallCol: [0.5, 0.48, 0.5], windows: 2, rail: 1, cable: 1 });
        projSign(b, 0.6, 4.0, 5.3, signTex('時計', { w: 200, h: 480, vertical: true, bg: '#e8e2d0', fg: '#1a2a3a', font: MINCHO }), 0.5);
      });
      bayFrame(B, 1, z0 + BW * 4, BW, b => {   // かなもの 丸に七
        pilaster(b, 0.02); pilaster(b, BW - 0.02); b.rect(M.corr, 0, 0, BW, H1, 0, { col: TINT.blue }); shutter(b, 0.35, 2.0, { col: TINT.blue }); shutter(b, 2.05, 3.7, { col: TINT.blue });
        signBand(b, BW, signTex('かなもの 丸に七', { bg: '#d8d2be', fg: '#22201e', weight: 900, sub: '金物・荒物・合鍵', grime: 1.6 }));
        upper(b, BW, { wall: 'corr', wallCol: TINT.blue, windows: 1, ac: 2.6, cable: 1, pipe: 0.3 });
        for (let i = 0; i < 3; i++) b.lathe(M.plain, 0.8 + i * 0.04, i * 0.09, 0.45, [[0.001, 0], [0.12, 0], [0.16, 0.26], [0.168, 0.26]], 12, { col: [[0.2, 0.4, 0.7], [0.7, 0.2, 0.2], [0.75, 0.7, 0.2]][i] });   // バケツ
        for (let i = 0; i < 3; i++) { const x = 2.6 + i * 0.22; b.tube(M.wood, [x, 0.25, 0.14], [x + 0.03, 1.55, 0.07], 0.014, { col: [0.75, 0.65, 0.5] }); b.box(M.plain, x - 0.12, 0.0, 0.08, x + 0.12, 0.27, 0.18, { col: [0.55, 0.42, 0.22], occ: false }); }   // ほうき
      });
      // ---- 右(−x)の列:書房・薬局(自販機)・精肉・クリーニング・空き店舗 ----
      bayFrame(B, -1, z0, BW, b => {   // ねこじた書房
        pilaster(b, BW - 0.02); b.rect(M.mortar, 0, 0, BW, H1, 0, { col: [0.75, 0.68, 0.5] }); shutter(b, 0.3, 2.5, { col: TINT.cream });
        glassFront(b, 2.6, 3.7, { n: 1, top: 2.5, wallCol: [0.75, 0.68, 0.5] });
        signBand(b, BW, signTex('ねこじた書房', { bg: '#e8dcc0', fg: '#5a2a1a', font: MINCHO, sub: '本・雑誌・文具' }));
        upper(b, BW, { wall: 'mortar', wallCol: [0.75, 0.68, 0.5], windows: 2, cable: 1, ac: 0.5 });
        b.box(M.metal, 2.68, 0, 0.25, 3.58, 1.25, 0.55, { col: [0.2, 0.2, 0.22] }); b.quad(M.fabric, [2.62, 0.1, 0.6], [1.02, 0, 0], [0, 1.2, -0.04], { col: [0.3, 0.36, 0.5], uv: [0, 0, 0.1, 1] }); b.quad(M.fabric, [2.62, 1.3, 0.56], [1.02, 0, 0], [0, 0, -0.36], { col: [0.3, 0.36, 0.5], uv: [0, 0, 0.1, 1] });   // 雑誌の台(布をかけてある)
        projSign(b, 1.2, 3.95, 5.1, signTex('本', { w: 200, h: 360, vertical: true, bg: '#5a2a1a', fg: '#e8dcc0', font: MINCHO }), 0);
      });
      bayFrame(B, -1, z0 + BW, BW, b => {   // くすり ゆめみ堂
        pilaster(b, BW - 0.02); glassFront(b, 0.3, 2.4, { n: 2, wallCol: TINT.white, glass: [0.05, 0.07, 0.07] }); b.rect(M.mortar, 2.4, 0, BW - 2.4, H1, 0, { col: TINT.white }); b.rect(M.mortar, 0, 0, 0.3, H1, 0, { col: TINT.white });
        signBand(b, BW, signTex('くすり ゆめみ堂', { bg: '#f2f2ec', fg: '#1e7a4a', font: MARU, sub: '処方せん受付', border: '#1e7a4a' }));
        upper(b, BW, { wall: 'mortar', wallCol: TINT.white, windows: 2, lit: 0, cable: 1, pipe: 0.15 });
        paper(b, texMat(paperTex(['かぜに', 'ご用心'], { w: 256, h: 256, bg: '#f4f4ee', fg: '#1e7a4a' })), 0.95, 1.6, 0.5, 0.5, 0); paper(b, texMat(paperTex(['マスク', 'あります'], { w: 256, h: 200, red: 0 })), 1.75, 1.3, 0.45, 0.34, 0.03);
        b.lathe(M.plain, 3.83, 0, 0.36, [[0.001, 0], [0.15, 0], [0.16, 0.7], [0.13, 0.74], [0.06, 0.74], [0.06, 0.7]], 12, { col: [0.2, 0.38, 0.6] });   // 空き缶入れ
      });
      bayFrame(B, -1, z0 + BW * 2, BW, b => {   // 精肉 とりのこ
        pilaster(b, BW - 0.02); b.rect(M.tilewall, 0, 0, BW, H1, 0, { col: [0.95, 0.95, 0.9] }); shutter(b, 0.3, 3.7, { col: TINT.white, top: 2.4 });
        signBand(b, BW, texMat(SIGN.meat), { lamps: 2 });
        awning(b, 0.2, 3.8, hex('#b3402e'), hex('#e6dfcc'), { d: 0.9 });
        upper(b, BW, { wall: 'tilewall', wallCol: [0.95, 0.95, 0.9], windows: 1, winW: 1.3, cable: 1, ac: 2.8 });
        paper(b, texMat(paperTex(['コロッケ', '一コ 六十円'], { w: 320, h: 200, bg: '#f0e6a0' })), 1.3, 1.75, 0.6, 0.38, -0.03); paper(b, texMat(paperTex(['売り切れ', 'ごめん'], { w: 256, h: 200, red: 0 })), 2.6, 1.4, 0.42, 0.33, 0.05);
      });
      bayFrame(B, -1, z0 + BW * 3, BW, b => {   // クリーニング しらくも
        pilaster(b, BW - 0.02); glassFront(b, 0.3, 3.7, { n: 3, wallCol: [0.6, 0.72, 0.8], frame: [0.75, 0.75, 0.75], top: 2.45 }); b.rect(M.mortar, 0, 0, 0.3, H1, 0, { col: [0.6, 0.72, 0.8] }); b.rect(M.mortar, 3.7, 0, 0.3, H1, 0, { col: [0.6, 0.72, 0.8] });
        signBand(b, BW, signTex('クリーニング しらくも', { bg: '#dfeaf2', fg: '#1a4a8a', font: MARU }));
        upper(b, BW, { wall: 'mortar', wallCol: [0.6, 0.72, 0.8], windows: 2, rail: 1, cable: 1 });
        paper(b, texMat(paperTex(['ワイシャツ', '百八十円'], { w: 320, h: 200 })), 2.0, 1.7, 0.56, 0.35, 0);
        b.box(M.plain, 0.5, 0, 0.3, 1.6, 0.42, 0.62, { col: [0.3, 0.26, 0.22] }); b.box(M.plain, 0.5, 0.42, 0.3, 1.6, 0.46, 0.66, { col: [0.5, 0.4, 0.3], occ: false });   // 長いす
      });
      bayFrame(B, -1, z0 + BW * 4, BW, b => {   // 空き店舗(シャッターは別の部品)
        pilaster(b, BW - 0.02); pilaster(b, 0.02); b.rect(M.corr, 0, 0, BW, H1, 0, { col: TINT.rust }); b.rect(M.plain, 0.45, 0, 2.2, 2.6, 0.012, { col: [0.012, 0.012, 0.016] });
        b.box(M.metal, 0.4, 2.62, 0.0, 2.7, 2.92, 0.2, { col: [0.5, 0.42, 0.36] }); for (const x of [0.4, 2.64]) b.box(M.metal, x, 0, 0.02, x + 0.06, 2.62, 0.1, { col: [0.42, 0.42, 0.42], occ: false });
        signBand(b, BW, signTex('おもちゃ  の  ', { bg: '#c8b890', fg: '#8a8068', font: MARU, grime: 3 }));
        upper(b, BW, { wall: 'corr', wallCol: TINT.rust, windows: 2, cable: 1, pipe: 3.85 });
      });
      roof(B, z0, z1, -HW, HW, true);
      B.tube(M.plain, [1.95, 4.22, z0], [1.95, 4.22, z1], 0.006, { col: [0.02, 0.02, 0.02], seg: 4 }); B.tube(M.plain, [-1.95, 4.22, z0], [-1.95, 4.22, z1], 0.006, { col: [0.02, 0.02, 0.02], seg: 4 });
      for (const z of [12, 20]) { light(0, 4.8, z, 1, 4.3, 2.3, 10, true); }
      fixture(B, 0, 12);
      for (let z = z0 + 4; z < z1; z += 4) bunting(B, z - 0.1, -2.3, 2.3, Math.round(z), M.flagPart);
      B.build(mid, 'mid').forEach(m => allMeshes.push(m));
      parts.flags = mid.children.find(m => m.material === M.flagPart);

      // ---- 異変で動かす部品 ----
      // 提灯(1 つずつ別の部品)。予備の 1 つは普通は見えない
      let li = 0; for (let k = 4; k < 16; k++) for (const s of [-1, 1]) { const z = 0.8 + 1.6 * k, name = (s > 0 ? 'lanternL' : 'lanternR') + (k - 4); const m0 = mat([T.lantern, T.lantern, T.lantern2, T.lantern3][Math.floor(rnd() * 4)], { selW: 1, bump: 0 });
        const grp = part(name, s * 1.95, 3.42, z, li * 1.3, b => { const sv = M.lantern; M.lantern = m0; lanternShape(b, 0, 0, 0); M.lantern = sv; }); grp.userData.lanternMat = m0; light(s * 1.95, 3.6, z, 0, 1.0, 1.15, 5, true); li++; }
      const mx = mat(T.lantern, { selW: 1, bump: 0 }); part('lanternExtra', -1.95, 3.42, 0.8 + 1.6 * 9.5, 0.4, b => { const sv = M.lantern; M.lantern = mx; lanternShape(b, 0, 0, 0); M.lantern = sv; }).visible = false;
      part('fixtureB', 0, 0, 20, 0, b => fixture(b, 0, 0));
      // 看板(鏡文字にできる板)
      const sm = texMat(SIGN.meat), sg = part('signMeat', -HW + 0.169, (H1 + 0.12 + HS - 0.1) / 2, z0 + BW * 2 + BW / 2, Math.PI / 2, b => b.rect(sm, -(BW - 0.58) / 2, -0.315, BW - 0.58, 0.63, 0, { uv: [0, 0, 1, 1] }));
      sg.userData.textures = { base: SIGN.meat, wrong: SIGN.meatWrong }; sg.userData.setTexture = t => { sm.uniforms.map.value = t; };
      // 床屋のサインポール
      const poleTex = ctex(64, 256, (g, w, h) => { g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w, h); for (let i = -2; i < 8; i++) { g.fillStyle = i % 2 ? '#c8261e' : '#1e4aa8'; g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64 + 64); g.lineTo(w, i * 64 + 86); g.lineTo(0, i * 64 + 22); g.fill(); } });
      const poleMat = mat(poleTex, { bump: 0, gloss: 0.8, shin: 80 });
      part('barberPole', HW - 0.22, 0, z0 + BW + 0.28, 0, b => { b.cyl(M.metal, 0, 0.75, 0, 0.085, 0.14, { col: [0.75, 0.75, 0.75], seg: 12 }); b.lathe(poleMat, 0, 0.89, 0, [[0.065, 0], [0.065, 0.8]], 14, { em: 0.9 }); b.cyl(M.metal, 0, 1.69, 0, 0.085, 0.12, { col: [0.75, 0.75, 0.75], seg: 12 }); b.cyl(M.emis, 0, 1.81, 0, 0.06, 0.08, { col: [1, 1, 0.95], em: 0.8, seg: 10 }); b.box(M.metal, -0.03, 0, -0.03, 0.03, 0.75, 0.03, { col: [0.3, 0.3, 0.3] }); }).userData.poleMat = poleMat; parts.barberPole.userData.textures = { base: poleTex, red: ctex(64, 256, (g, w, h) => { g.fillStyle = '#b8201a'; g.fillRect(0, 0, w, h); for (let i = -2; i < 8; i++) { g.fillStyle = '#6a0e0a'; g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64 + 64); g.lineTo(w, i * 64 + 86); g.lineTo(0, i * 64 + 22); g.fill(); } }) }; parts.barberPole.userData.setTexture = t => { poleMat.uniforms.map.value = t; };
      light(HW - 0.4, 1.3, z0 + BW + 0.28, 2, 0.35, 0.8, 3.5, false);
      // 喫茶の窓(絵を替えられる)と戸
      const cafeA = cafeTex(false), cafeB = cafeTex(true), cafeM = texMat(cafeA, { bump: 0 });
      const cw = part('cafeWindow', HW - 0.075, 1.58, z0 + BW * 2 + 2.92, -Math.PI / 2, b => { b.rect(cafeM, -0.7, -0.66, 1.4, 1.32, 0, { uv: [0, 0, 1, 1], em: 0.95 }); b.box(M.wood, -0.03, -0.66, 0, 0.03, 0.66, 0.05, { col: [0.25, 0.17, 0.12], occ: false }); b.box(M.wood, -0.7, -0.03, 0, 0.7, 0.03, 0.05, { col: [0.25, 0.17, 0.12], occ: false }); });
      cw.userData.textures = { base: cafeA, figure: cafeB }; cw.userData.setTexture = t => { cafeM.uniforms.map.value = t; };
      light(HW - 0.7, 1.5, z0 + BW * 2 + 2.92, 0, 2.4, 1.2, 5, false);
      part('cafeDoor', HW - 0.03, 0, z0 + BW * 2 + 0.6, -Math.PI / 2, b => { b.box(M.wood, 0, 0, 0, 0.95, 2.2, 0.05, { col: [0.36, 0.25, 0.18] }); b.rect(cafeM, 0.25, 1.3, 0.45, 0.6, 0.052, { uv: [0.05, 0.55, 0.4, 0.98], em: 0.6 }); b.box(M.wood, 0.22, 1.27, 0.05, 0.73, 1.3, 0.065, { col: [0.2, 0.14, 0.1], occ: false }); b.box(M.wood, 0.22, 1.9, 0.05, 0.73, 1.93, 0.065, { col: [0.2, 0.14, 0.1], occ: false }); b.box(M.metal, 0.82, 1.0, 0.05, 0.86, 1.2, 0.1, { col: [0.7, 0.6, 0.3], occ: false }); });
      part('cafeBoard', 1.55, 0, z0 + BW * 2 + 1.5, 0.25, b => { const t = texMat(ctex(256, 384, (g, w, h) => { g.fillStyle = '#1c2a22'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a6a40'; g.lineWidth = 14; g.strokeRect(0, 0, w, h); g.fillStyle = '#e8e4d8'; g.textAlign = 'center'; g.font = `700 44px ${MARU}`; g.fillText('よあけ', w / 2, 80); g.font = `600 30px ${MARU}`; ['ブレンド 380', 'ナポリタン 650', 'プリン 300'].forEach((s, i) => g.fillText(s, w / 2, 160 + i * 56)); g.fillStyle = '#e8b0a0'; g.fillText('本日は閉店', w / 2, 340); }, { clamp: true }));
        b.quad(t, [0, 0, -0.3], [0, 0, 0.6], [-0.2, 0.9, 0], { uv: [0, 0, 1, 1] }); b.quad(M.wood, [-0.4, 0, 0.3], [0, 0, -0.6], [0.2, 0.9, 0], { col: [0.4, 0.3, 0.2] }); b.box(M.wood, -0.21, 0.88, -0.3, -0.19, 0.92, 0.3, { col: [0.4, 0.3, 0.2], occ: false }); });
      obstacles.push(parts.cafeBoard.userData.box = [1.25, z0 + BW * 2 + 1.15, 1.75, z0 + BW * 2 + 1.85]);   // ぶつかる箱。看板を動かす異変は、この箱も一緒に動かす
      // 時計屋のショーウインドー
      const clkA = clockTex(false), clkB = clockTex(true), clkM = texMat(clkA, { bump: 0, gloss: 0.5, shin: 90 });
      const ck = part('clockWindow', HW - 0.05, 1.54, z0 + BW * 3 + 1.35, -Math.PI / 2, b => { b.rect(clkM, -1.02, -0.74, 2.04, 1.48, 0, { uv: [0, 0, 1, 1], em: 0.42 }); for (const p of CLOCKS) { const R = p[2] * 1.12 / 768 * 2.04; b.frame((p[0] / 768 - 0.5) * 2.04, (0.5 - p[1] / 512) * 1.48, 0.004, 0, bb => { bb.Mx.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); bb.lathe(M.glossy, 0, 0, 0, [[R * 0.9, 0], [R * 0.93, 0.022], [R * 1.03, 0.03], [R * 1.06, 0]], p[3] ? 4 : 20, { col: [0.6, 0.45, 0.2] }); }); } });
      ck.userData.winMat = clkM; ck.userData.textures = { base: clkA, same: clkB }; ck.userData.setTexture = t => { clkM.uniforms.map.value = t; };
      light(HW - 0.7, 1.6, z0 + BW * 3 + 1.35, 0, 0.5, 1.0, 4, false);
      // 自転車 2 台・植木・コーン
      part('bikeA', 1.75, 0, z0 + BW * 3 + 3.4, -Math.PI / 2 + 0.12, b => b.frame(0, 0, 0, 0, bb => { bb.Mx.multiply(new THREE.Matrix4().makeRotationX(-0.12)); bicycle(bb, [0.5, 0.12, 0.1]); })); obstacles.push([1.45, z0 + BW * 3 + 3.2, 2.0, z0 + BW * 3 + 4.6]);
      part('bikeB', -1.8, 0, z0 + BW * 2 + 2.9, Math.PI / 2 - 0.1, b => b.frame(0, 0, 0, 0, bb => { bb.Mx.multiply(new THREE.Matrix4().makeRotationX(-0.12)); bicycle(bb, [0.15, 0.3, 0.42]); })); obstacles.push([-2.05, z0 + BW * 2 + 1.7, -1.5, z0 + BW * 2 + 3.1]);
      part('bigPot', 1.95, 0, z0 + BW * 4 + 0.3, 0, b => { pot(b, 0, 0, 1.5, 0); });
      part('cone', -1.7, 0, z0 + BW * 3 + 0.4, 0, b => { b.box(M.plain, -0.19, 0, -0.19, 0.19, 0.03, 0.19, { col: [0.75, 0.2, 0.05] }); b.lathe(M.plain, 0, 0.03, 0, [[0.15, 0], [0.11, 0.2], [0.11, 0.2], [0.085, 0.36], [0.085, 0.36], [0.03, 0.66], [0.001, 0.66]], 12, { col: [0.8, 0.22, 0.06] }); b.lathe(M.plain, 0, 0.23, 0, [[0.112, 0], [0.087, 0.16]], 12, { col: [0.85, 0.85, 0.82] }); });
      // 貼り紙(顔)。掲示の板ごと
      const pA = posterTex(-1, false), pB = posterTex(0, false), pC = posterTex(1, false), pS = posterTex(0, true), pM = texMat(pA, { bump: 0.1 });
      const po = part('poster', -HW + 0.058, 1.62, z0 + BW * 2 + 0.75 + 1.25, Math.PI / 2, b => { b.rect(pM, -0.36, -0.5, 0.72, 1.0, 0, { uv: [0, 0, 1, 1] }); });
      po.userData.textures = { base: pA, front: pB, right: pC, smile: pS }; po.userData.setTexture = t => { pM.uniforms.map.value = t; };
      // 同じ貼り紙が壁じゅうに(見せ場)。普通は見えない
      part('posterSwarm', 0, 0, 0, 0, b => { const m2 = texMat(pS, { bump: 0.1 }); for (let i = 0; i < 64; i++) { const s = i % 2 ? 1 : -1, z = rr(z0 + 1.2, z1 - 1.2), y = rr(0.7, 2.9), sc = rr(0.7, 1.25), rot = rr(-0.16, 0.16); b.frame(s * (HW - 0.064 - rnd() * 0.006), y, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, bb => { const c = Math.cos(rot), sn = Math.sin(rot), w = 0.6 * sc, h = 0.84 * sc; bb.quad(m2, [-w / 2 * c + h / 2 * sn, -w / 2 * sn - h / 2 * c, 0], [w * c, w * sn, 0], [-h * sn, h * c, 0], { uv: [0, 0, 1, 1] }); }); } }).visible = false;
      // 自販機
      const vA = vendTex(), vM = texMat(vA, { bump: 0, gloss: 0.6, shin: 80 });
      const vd = part('vending', -HW + 0.42, 0, z0 + BW + 0.85, Math.PI / 2, b => { b.box(M.glossy, -0.5, 0.04, -0.38, 0.5, 1.86, 0.36, { col: [0.82, 0.84, 0.84] }); b.rect(vM, -0.48, 0.06, 0.96, 1.78, 0.365, { uv: [0, 0, 1, 1], em: 0.5, col: [0.4, 0.4, 0.4] }); b.box(M.plain, -0.5, 0, -0.38, 0.5, 0.04, 0.36, { col: [0.1, 0.1, 0.1], occ: false });
        for (const [x0, y0, x1, y1] of [[-0.46, 0.80, 0.46, 0.83], [-0.46, 1.79, 0.46, 1.82], [-0.46, 0.80, -0.43, 1.82], [0.43, 0.80, 0.46, 1.82]]) b.box(M.glossy, x0, y0, 0.365, x1, y1, 0.395, { col: [0.75, 0.78, 0.78], occ: false });
        b.box(M.glossy, -0.34, 0.14, 0.365, 0.34, 0.36, 0.38, { col: [0.05, 0.05, 0.06], occ: false }); b.box(M.glossy, 0.2, 0.5, 0.365, 0.4, 0.72, 0.385, { col: [0.2, 0.22, 0.24], occ: false }); b.box(M.glossy, -0.5, 1.84, 0.3, 0.5, 1.86, 0.42, { col: [0.6, 0.62, 0.62], occ: false }); b.rect(texMat(signTex('つめた〜い のみもの', { w: 512, h: 64, bg: '#1e5aa8', fg: '#f4f8ff', font: MARU, grime: 0.3, size: 0.7 }), { bump: 0 }), -0.44, 1.7, 0.88, 0.085, 0.397, { uv: [0, 0, 1, 1], em: 0.7 }); });
      vd.userData.frontMat = vM;
      const VC = [[0.75, 0.1, 0.08], [0.1, 0.3, 0.7], [0.85, 0.65, 0.1], [0.15, 0.55, 0.25], [0.9, 0.4, 0.1], [0.4, 0.2, 0.6], [0.85, 0.85, 0.8], [0.1, 0.1, 0.1], [0.2, 0.65, 0.75]];
      const items = same => b => { for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { const x = -0.36 + i * 0.1, y = 1.553 - r * 0.3215, c = same ? VC[0] : VC[Math.floor(rnd() * VC.length)], can = same || rnd() < 0.5;
        b.lathe(M.glossy, x, y, 0.4, can ? [[0.001, 0], [0.028, 0], [0.028, 0.105], [0.021, 0.113], [0.001, 0.113]] : [[0.001, 0], [0.026, 0], [0.026, 0.085], [0.011, 0.118], [0.011, 0.14], [0.001, 0.14]], 8, { col: c, em: 0.28 }); b.lathe(M.glossy, x, y + 0.03, 0.4, [[0.0285, 0], [0.0285, 0.04]], 8, { col: [0.9, 0.9, 0.85], em: 0.3 }); } };
      part('vendItems', -HW + 0.42, 0, z0 + BW + 0.85, Math.PI / 2, items(false)); part('vendItemsSame', -HW + 0.42, 0, z0 + BW + 0.85, Math.PI / 2, items(true)).visible = false;
      light(-HW + 1.3, 1.1, z0 + BW + 0.85, 2, 3.2, 1.3, 6, false); obstacles.push([-HW, z0 + BW + 0.3, -HW + 0.85, z0 + BW + 1.4]);
      // ガチャの台(3 台+予備 1 台)
      const gacha = (b, c) => { for (let k = 0; k < 2; k++) { const y = 0.12 + k * 0.6; b.box(M.glossy, -0.21, y, -0.2, 0.21, y + 0.58, 0.2, { col: c }); b.rect(M.emis, -0.17, y + 0.26, 0.34, 0.28, 0.202, { col: [0.8, 0.85, 0.9], em: 0.16 }); for (let i = 0; i < 7; i++) b.lathe(M.glossy, rr(-0.12, 0.12), y + 0.29 + rr(0, 0.16), 0.19, [[0.001, 0], [0.035, 0.02], [0.04, 0.045], [0.03, 0.075], [0.001, 0.08]], 6, { col: FLAGC[Math.floor(rnd() * 6)], em: 0.1 }); b.cyl(M.metal, 0.08, y + 0.1, 0.2, 0.04, 0.02, { col: [0.7, 0.7, 0.7] }); } b.box(M.metal, -0.2, 0, -0.18, 0.2, 0.12, 0.18, { col: [0.2, 0.2, 0.2] }); };
      const gc = [[0.75, 0.15, 0.12], [0.85, 0.7, 0.15], [0.15, 0.35, 0.7], [0.2, 0.55, 0.3]];
      for (let i = 0; i < 4; i++) { const g = part('gacha' + i, -HW + 0.3, 0, z0 + BW * 4 + 0.25 + i * 0.47, Math.PI / 2, b => gacha(b, gc[i]), { noOcc: i === 3 }); if (i === 3) g.visible = false; }
      obstacles.push([-HW, z0 + BW * 4, -HW + 0.6, z0 + BW * 4 + 1.45]);
      // 空き店舗のシャッター(少し開く)と、中の足
      part('shutterX', -HW, 0, z0 + BW * 4 + BW, Math.PI / 2, b => { b.rect(M.shutter, 0.45, 0, 2.2, 2.62, 0.05, { col: TINT.rust, uv: [0.1, 0, 1.2, 1], seg: 0.5 }); b.box(M.metal, 0.45, 0, 0.04, 2.65, 0.09, 0.085, { col: [0.5, 0.5, 0.5], occ: false }); paper(b, texMat(paperTex(['長いあいだ', 'ありがとう', 'ございました'], { w: 300, h: 300 })), 1.5, 1.6, 0.5, 0.5, 0.02); });
      part('feet', -HW, 0, z0 + BW * 4 + BW - 1.5, Math.PI / 2, b => { for (const s of [-0.11, 0.11]) { b.lathe(M.plain, s, 0, 0.02, [[0.001, 0], [0.05, 0.0], [0.055, 0.05], [0.04, 0.09], [0.042, 0.5]], 8, { col: [0.75, 0.7, 0.66], em: 0.06 }); b.box(M.plain, s - 0.045, 0, 0.02, s + 0.045, 0.06, 0.2, { col: [0.75, 0.7, 0.66], occ: false }); } }).visible = false;
      // 人影(板 1 枚。いつもカメラの方を向く)
      const figM = mat(T.figure, { cutout: true, side: THREE.DoubleSide, bump: 0 }); figM.uniforms.uSel.value.z = 1;
      const shM = mat(ctex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { clamp: true }), { transparent: true, depthWrite: false, bump: 0 });
      const fg = part('figure', 0.9, 0, z1 - 0.6, 0, b => { b.rect(figM, -0.42, 0, 0.84, 1.72, 0, { uv: [0, 0, 1, 1], em: 0.7 }); b.quad(shM, [-0.6, 0.012, 0.32], [1.2, 0, 0], [0, 0, -0.64], { uv: [0, 0, 1, 1], col: [0, 0, 0] }); }); fg.visible = false; fg.userData.billboard = true;
      // 映り込みにだけ出る人影は、同じ形を青白く塗った絵で、強く光らせる(暗い体のままだと、床には顔の白い点しか映らなかった)
      const figP = mat(ctex(256, 512, (g, w, h) => { g.drawImage(T.figure.image, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(165,195,255,0.8)'; g.fillRect(0, 0, w, h); }, { clamp: true }), { cutout: true, side: THREE.DoubleSide, bump: 0, always: 1 });
      const fr = part('reflFigure', -0.7, 0, z0 + 7.5, 0, b => b.rect(figP, -0.6, 0, 1.2, 2.45, 0, { uv: [0, 0, 1, 1], em: 2.6 })); fr.visible = false; fr.userData.billboard = true; fr.userData.reflectOnly = true;
      // 出口の光(奥のつなぎをふさぐ光る面)
      const ex = part('exitGlow', C / 2 - 0.4, 0, L + HW, 0, b => { b.quad(M.exit, [0, 0, HW], [0, 0, -W], [0, HT, 0], { em: 7, col: [1, 0.9, 0.7] }); }); ex.visible = false;
    }
    M.flagPart = mat(T.dark, { side: THREE.DoubleSide, bump: 0 });
    const SIGN = { meat: signTex('精肉 とりのこ', { bg: '#b3261e', fg: '#f6efdc', weight: 900, sub: 'コロッケ・やきとり' }), meatAlt: signTex('精肉 とりのこ', { bg: '#b3261e', fg: '#f6efdc', weight: 900, sub: 'コロッケ・やきとり' }), meatWrong: signTex('精肉 ひとのこ', { bg: '#b3261e', fg: '#f6efdc', weight: 900, sub: 'ひき肉・こま切れ・量り売り' }) };

    buildEnd(); buildMid();
    scene.add(mid); scene.background = U.uFogCol.value;
    const PL = [{ x: 0, z: 0, ry: 0 }, { x: 0, z: L, ry: Math.PI }, { x: C, z: L + W, ry: 0 }, { x: -C, z: -W, ry: Math.PI }];
    const ends = PL.map((p, i) => { const g = i === 0 ? endT : endT.clone(); g.position.set(p.x, 0, p.z); g.rotation.y = p.ry; scene.add(g); return g; });
    scene.updateMatrixWorld(true);
    scene.traverse(m => { if (m.isMesh && m.material && m.material.fragmentShader === FLOOR_FRAG) floors.push(m); });

    // ================= 光を焼く(頂点ごと。箱へのレイで影と、すき間の暗がり) =================
    function bake() {
      const t0 = performance.now(); const cell = 2, grid = new Map();
      const key = (g, i) => g + ':' + i;
      for (const b of occluders) { for (let i = Math.floor((b[2] - 0.5) / cell); i <= Math.floor((b[5] + 0.5) / cell); i++) { const k = key(b[6], i); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(b); } }
      const hit = (b, ox, oy, oz, dx, dy, dz, len) => {   // 線分と箱
        let t0 = 0, t1 = len, a, c;
        if (Math.abs(dx) < 1e-7) { if (ox < b[0] || ox > b[3]) return false; } else { a = (b[0] - ox) / dx; c = (b[3] - ox) / dx; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return false; }
        if (Math.abs(dy) < 1e-7) { if (oy < b[1] || oy > b[4]) return false; } else { a = (b[1] - oy) / dy; c = (b[4] - oy) / dy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return false; }
        if (Math.abs(dz) < 1e-7) { if (oz < b[2] || oz > b[5]) return false; } else { a = (b[2] - oz) / dz; c = (b[5] - oz) / dz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return false; }
        return true;
      };
      const occluded = (grp, ox, oy, oz, tx, ty, tz) => {
        let dx = tx - ox, dy = ty - oy, dz = tz - oz; const len = Math.hypot(dx, dy, dz); dx /= len; dy /= len; dz /= len;
        const i0 = Math.floor(Math.min(oz, tz) / cell), i1 = Math.floor(Math.max(oz, tz) / cell);
        for (let i = i0; i <= i1; i++) { const a = grid.get(key(grp, i)); if (!a) continue; for (let k = 0; k < a.length; k++) if (hit(a[k], ox, oy, oz, dx, dy, dz, len - 0.02)) return true; }
        return false;
      };
      for (const l of lights.slice()) if (l.group === 'end') lights.push({ p: [-l.p[0], l.p[1], L - l.p[2]], ch: l.ch, pow: l.pow, r0: l.r0, range: l.range, regular: false, group: 'end2' });
      const AOD = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, e = 0.25 + 0.6 * ((i * 0.37) % 1); AOD.push([Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]); }
      const P = new V3(), N = new V3(), T1 = new V3(), T2 = new V3(), nm = new THREE.Matrix3(); let nv = 0;
      for (const mesh of allMeshes) {
        const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal, aL = g.attributes.aL, aC = g.attributes.aCol, aE = g.attributes.aE, grp = mesh.userData.group;
        mesh.updateWorldMatrix(true, false); nm.getNormalMatrix(mesh.matrixWorld);
        const ls = lights.filter(l => grp === 'end' ? l.regular : true);
        for (let i = 0; i < pos.count; i++) {
          P.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); N.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
          const ox = P.x + N.x * 0.035, oy = P.y + N.y * 0.035, oz = P.z + N.z * 0.035; const acc = [0, 0, 0]; nv++;
          for (let k = 0; k < ls.length; k++) { const l = ls[k], dz = l.p[2] - oz; if (dz > l.range || dz < -l.range) continue; const dx = l.p[0] - ox, dy = l.p[1] - oy, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.range * l.range) continue;
            const d = Math.sqrt(d2), ndl = (N.x * dx + N.y * dy + N.z * dz) / d; if (ndl < -0.25) continue;
            const w = 1 - d2 / (l.range * l.range), att = l.pow / (1 + d2 / (l.r0 * l.r0)) * w * w * (Math.max(ndl, 0) * 0.82 + 0.18 * (ndl + 0.25) / 1.25);
            if (att < 0.004) continue; if (occluded(grp, ox, oy, oz, l.p[0], l.p[1], l.p[2])) continue; acc[l.ch] += att; }
          // すき間の暗がり:面の上の半球へ短いレイを 7 本
          let ao = 1; if (aE.getX(i) < 0.01) { if (Math.abs(N.y) < 0.9) T1.set(0, 1, 0).cross(N).normalize(); else T1.set(1, 0, 0).cross(N).normalize(); T2.crossVectors(N, T1); let h = 0;
            for (let k = 0; k < 7; k++) { const a = AOD[k], dx = T1.x * a[0] + N.x * a[1] + T2.x * a[2], dy = T1.y * a[0] + N.y * a[1] + T2.y * a[2], dz = T1.z * a[0] + N.z * a[1] + T2.z * a[2]; const rl = N.y > 0.9 && P.y < 0.02 ? 0.5 : 0.75; if (occluded(grp, ox, oy, oz, ox + dx * rl, oy + dy * rl, oz + dz * rl)) h++; }
            ao = 1 - (N.y > 0.9 && P.y < 0.02 ? 0.85 : 0.62) * h / 7; if (P.y < 0.02 && N.y < 0.5) ao *= 0.8; }
          aL.setXYZ(i, acc[0] * ao, acc[1] * ao, acc[2] * ao); aC.setXYZ(i, aC.getX(i) * (0.55 + 0.45 * ao), aC.getY(i) * (0.55 + 0.45 * ao), aC.getZ(i) * (0.55 + 0.45 * ao));
        }
        aL.needsUpdate = true; aC.needsUpdate = true;
      }
      return { ms: Math.round(performance.now() - t0), vertices: nv, lights: lights.length, boxes: occluders.length };
    }
    const bakeInfo = bake();

    // ================= 描く(映り込み → 本番 → 後処理) =================
    const PR = o.pixelRatio, RW = Math.round(o.width * PR), RH = Math.round(o.height * PR);
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
    const mirror = new THREE.PerspectiveCamera();
    function mkRefl(w, h) { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); return t; }
    const reflRT = mkRefl(Math.round(RW / 2), Math.round(RH / 2));
    const mainRT = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(RW, RH) });
    const QV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    const composer = new THREE.EffectComposer(renderer); composer.setPixelRatio(PR); composer.setSize(o.width, o.height);
    const aoPass = new THREE.ShaderPass({ uniforms: { tScene: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uProjScale: { value: new THREE.Vector2() }, uAO: { value: 1.15 } }, vertexShader: QV, fragmentShader: `
      uniform sampler2D tScene, tDepth; uniform mat4 uProjInv; uniform vec2 uProjScale; uniform float uAO; varying vec2 vUv;
      vec3 viewPos(vec2 uv){ float z = texture2D(tDepth, uv).x; vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){ vec3 col = texture2D(tScene, vUv).rgb; float z = texture2D(tDepth, vUv).x;
        if (z < 0.99999) { vec3 P = viewPos(vUv); float dist = -P.z; vec3 N = normalize(cross(dFdx(P), dFdy(P)));
          float rad = 0.55, occ = 0.0, ang = ign(gl_FragCoord.xy) * 6.2832; vec2 sc = min(rad * uProjScale / dist, vec2(0.08));
          for (int i = 0; i < 16; i++) { float fi = (float(i) + 0.5) / 16.0, a = ang + float(i) * 2.39996; vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * sqrt(fi) * sc) - P; float d2 = dot(v, v);
            occ += max(dot(v, N) - 0.02 - dist * 0.003, 0.0) / (d2 + 0.015) * step(d2, rad * rad * 2.5); }
          float ao = clamp(1.0 - occ * (1.25 / 16.0), 0.0, 1.0); float lum = dot(col, vec3(0.3333));
          col *= mix(1.0, ao, uAO * smoothstep(40.0, 12.0, dist) * (1.0 - smoothstep(0.8, 2.5, lum))); }
        gl_FragColor = vec4(col, 1.0); }` });
    aoPass.uniforms.tScene.value = mainRT.texture; aoPass.uniforms.tDepth.value = mainRT.depthTexture;   // ShaderPass は uniforms を写し取るので、描き先の絵は作ったあとに入れる(先に入れると null になり真っ黒)
    composer.addPass(aoPass);
    const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(o.width, o.height), 0.42, 0.7, 0.9); composer.addPass(bloom);
    const grade = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.5 }, uFade: { value: 0 }, uFadeCol: { value: new V3(0, 0, 0) }, uSat: { value: 1.06 } }, vertexShader: QV, fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uTime, uVig, uFade, uSat; uniform vec3 uFadeCol; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec2 cc = vUv - 0.5; float ca = dot(cc, cc) * 0.006;
        vec3 c = vec3(texture2D(tDiffuse, vUv + cc * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - cc * ca).b);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat); c = mix(c, c * vec3(0.80, 0.92, 1.22), smoothstep(0.25, 0.0, l) * 0.7); c = mix(c, c * vec3(1.06, 1.0, 0.92), smoothstep(0.4, 1.6, l) * 0.5);
        c *= 1.0 - uVig * smoothstep(0.25, 0.95, length(cc * vec2(1.0, 0.82)) * 1.25);
        c += (hash(vUv * vec2(1280.0, 720.0) + fract(uTime) * 91.7) - 0.5) * 0.022 * (0.4 + l);
        c = mix(c, uFadeCol, uFade);
        gl_FragColor = vec4(max(c, 0.0), 1.0); }` });
    composer.addPass(grade); composer.addPass(new THREE.OutputPass());
    const fxaa = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2(1 / RW, 1 / RH) } }, vertexShader: QV, fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 uPx; varying vec2 vUv; float lu(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
      void main(){ vec3 m = texture2D(tDiffuse, vUv).rgb;
        float nw = lu(texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * uPx).rgb), ne = lu(texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * uPx).rgb), sw = lu(texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * uPx).rgb), se = lu(texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * uPx).rgb), lm = lu(m);
        float mn = min(lm, min(min(nw, ne), min(sw, se))), mx = max(lm, max(max(nw, ne), max(sw, se)));
        if (mx - mn < max(0.03, mx * 0.1)) { gl_FragColor = vec4(m, 1.0); return; }
        vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float red = max((nw + ne + sw + se) * 0.03125, 0.0078125), rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
        dir = clamp(dir * rcp, -8.0, 8.0) * uPx;
        vec3 a = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
        vec3 b = a * 0.5 + 0.25 * (texture2D(tDiffuse, vUv + dir * -0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);
        float lb = lu(b); gl_FragColor = vec4((lb < mn || lb > mx) ? a : b, 1.0); }` });
    composer.addPass(fxaa);

    const billboards = Object.values(parts).filter(p => p.userData.billboard), reflOnly = Object.values(parts).filter(p => p.userData.reflectOnly);
    const specL = lights.map(l => ({ p: new V3(l.p[0], l.p[1], l.p[2]), c: l.ch === 0 ? [1.0, 0.24, 0.085, 0.5] : l.ch === 1 ? [0.62, 0.86, 1.0, 2.2] : [0.8, 1.0, 0.92, 1.0] }));
    for (const z of [L - 4]) specL.push({ p: new V3(0, 4.8, z), c: [0.62, 0.86, 1.0, 2.2] });
    const m4 = new THREE.Matrix4(), tmpV = new V3();
    const api = { reflTint: null, cameraRoll: 0 };
    function prep(camera) {
      camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      for (const b of billboards) if (b.visible || b.userData.reflectOnly) b.rotation.y = Math.atan2(camera.position.x - b.position.x, camera.position.z - b.position.z);
      // 近い灯りを 6 つ選んで、てかりに使う
      const cp = camera.position; specL.forEach(s => { s.d = s.p.distanceToSquared(cp); }); const near = specL.slice().sort((a, b) => a.d - b.d);
      for (let i = 0; i < 6; i++) { const s = near[i]; U.uLp.value[i].copy(s.p); const k = s.c[3]; U.uLc.value[i].set(s.c[0] * k, s.c[1] * k, s.c[2] * k); if (s.c[3] === 0.5) U.uLc.value[i].set(U.uWarmK.value.r * k, U.uWarmK.value.g * k, U.uWarmK.value.b * k); else if (s.c[3] === 2.2) U.uLc.value[i].set(U.uCoolK.value.r * k, U.uCoolK.value.g * k, U.uCoolK.value.b * k); }
      // 映り込み用のカメラ(床 y=0 で折り返す)
      const e = camera.matrixWorld.elements; m4.set(e[0], -e[4], e[8], e[12], -e[1], e[5], -e[9], -e[13], e[2], -e[6], e[10], e[14], 0, 0, 0, 1);
      mirror.projectionMatrix.copy(camera.projectionMatrix); mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse); m4.decompose(mirror.position, mirror.quaternion, mirror.scale); mirror.updateMatrixWorld(true);
    }
    function drawScene(camera, refl, target) {
      prep(camera);
      for (const f of floors) f.visible = false; for (const p of reflOnly) { p.userData.was = p.visible; p.visible = p.userData.on === true; }
      let sv = null; if (api.reflTint) { sv = U.uWarmK.value.clone(); const sw = U.uWarm.value.clone(); U.uWarmK.value.copy(api.reflTint); U.uWarm.value.copy(api.reflTint); sv = [sv, sw]; }
      U.uRes.value.set(refl.width, refl.height); renderer.setRenderTarget(refl); renderer.clear(); renderer.render(scene, mirror);
      if (sv) { U.uWarmK.value.copy(sv[0]); U.uWarm.value.copy(sv[1]); }
      for (const f of floors) f.visible = true; for (const p of reflOnly) p.visible = false;
      U.tRefl.value = refl.texture; U.uRes.value.set(target.width, target.height);
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null); U.tRefl.value = null;
    }
    let time = 0;
    function render(camera) {
      drawScene(camera, reflRT, mainRT);
      aoPass.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse); aoPass.uniforms.uProjScale.value.set(camera.projectionMatrix.elements[0] * 0.5, camera.projectionMatrix.elements[5] * 0.5);
      grade.uniforms.uTime.value = time; composer.render();
    }
    // 点検用:後処理なしの小さい絵を描いて、画素を返す
    let shotRT = null, shotRefl = null, shotOut = null, shotScene = null, shotCam = null, shotQuad = null;
    function shoot(view, w, h) {
      w = w || 320; h = h || 180;
      if (!shotRT || shotRT.width !== w) { shotRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); shotRefl = mkRefl(w, h); shotOut = new THREE.WebGLRenderTarget(w, h); shotScene = new THREE.Scene(); shotCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        shotQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: shotRT.texture } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 1.6; c = c / (1.0 + c); gl_FragColor = vec4(pow(c, vec3(0.4545)), 1.0); }' })); shotScene.add(shotQuad); }
      const cam = shoot.cam || (shoot.cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 120));
      cam.position.set(view.x, view.y == null ? 1.5 : view.y, view.z); cam.rotation.order = 'YXZ'; cam.rotation.set(view.pitch || 0, (view.yaw || 0) + Math.PI, api.cameraRoll);
      const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
      drawScene(cam, shotRefl, shotRT); renderer.setRenderTarget(shotOut); renderer.render(shotScene, shotCam);
      const data = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(shotOut, 0, 0, w, h, data); renderer.setRenderTarget(null); renderer.toneMapping = tm;
      return { data, w, h };
    }
    function update(dt) {
      time += dt; U.uTime.value = time;
      const pm = parts.barberPole.userData.poleMat; pm.uniforms.uUvOff.value.y = (pm.uniforms.uUvOff.value.y + dt * (api.poleSpeed == null ? 0.35 : api.poleSpeed)) % 1;
    }
    function setExit(on) { parts.exitGlow.visible = !!on; api.exitTarget = on ? 1 : 0; if (!on) U.uExit.value = 0; }
    Object.assign(api, {
      scene, parts, uniforms: U, materials: M, obstacles, layout: { L, W, C, Z0 }, lights, bakeInfo, render, shoot, update, setExit, grade: grade.uniforms, bloom, aoPass,
      // 点検の視点(通路の道すじ。前向きと、左右の店先を見る向き)
      views() { const v = []; for (let z = 1; z <= L - 5; z += 3) { v.push({ x: 0, z, yaw: 0, pitch: -0.03, p: z / L }); } for (let z = 4; z <= L - 6; z += 6) { v.push({ x: -0.6, z, yaw: 0.75, pitch: 0.14, p: z / L }); v.push({ x: 0.6, z, yaw: -0.75, pitch: 0.14, p: z / L }); } return v; },
      stats() { let tri = 0, n = 0; scene.traverse(m => { if (m.isMesh) { n++; tri += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } }); return { meshes: n, triangles: Math.round(tri), textures: Object.keys(T).length, bake: bakeInfo }; }
    });
    return api;
  };
})();
