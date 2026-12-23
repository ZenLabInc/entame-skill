// field.js — RPG のフィールドの情景を作る部品。地形と土の小道・風になびく草原と花・木・石の見張り塔・青くかすむ山・湖・舞う花びら。
// 画像ファイルは使わない(葉・石・屋根の模様は canvas に描く)。three.js の本体だけで動く。three.js のあとに <script src="field.js"></script> で読む。
// 使い方:
//   const field = ATF.createField(THREE, scene, { seed: 5 });
//   毎フレーム: field.update(dt, camera);      // 風・花びら・旗
//   field.height(x, z)                          // 地面の高さ(キャラやカメラを地面に立たせる)
//   field.shots                                 // おすすめの構図(カメラの位置と見る先)
//   ATF.getShared(THREE).uAtfWind.value = 0.8;  // 風の強さ(0〜1)
// toon.js を一緒に使うと、toon.apply(scene) でセルの陰影と輪郭線がつく。単体でも普通の陰影で動く。
(function (root) {
  'use strict';
  const ATF = root.ATF = root.ATF || {};
  ATF.getShared = ATF.getShared || function (THREE) {
    if (!ATF.shared) ATF.shared = { uToon: { value: 1 }, uAtfTime: { value: 0 }, uAtfWind: { value: 0.35 }, uAtfWindDir: { value: new THREE.Vector2(0.86, 0.5) }, light: null, clock: null,
      advance(who, dt) { if (!this.clock || this.clock === who) { this.clock = who; this.uAtfTime.value += dt || 0; } } };
    return ATF.shared;
  };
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
  // 質感に部品のコードを付ける。toon.js があとで toon.apply すると、同じコードにセルの陰影が足される
  function extra(THREE, mat, x) {
    mat.userData.atfExtra = x;
    mat.onBeforeCompile = shader => ATF.inject(THREE, shader, x);
    mat.customProgramCacheKey = () => 'atfX' + (x.key || '');
    return mat;
  }

  // ---- 乱数とノイズ(種つき。同じ種なら同じ景色) ----
  function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash2(ix, iz, s) { let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(s + 11, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, z, s) { const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
  function fbm(x, z, oct, s) { let a = 0.5, v = 0, n = 0; for (let i = 0; i < oct; i++) { v += a * vnoise(x, z, s + i * 17); n += a; x = x * 2.03 + 13.7; z = z * 2.03 + 7.1; a *= 0.5; } return v / n; }
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const gauss = (dx, dz, r) => Math.exp(-(dx * dx + dz * dz) / (r * r));
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---- 形をためて 1 つの形にまとめる道具 ----
  function Acc(THREE) {
    const P = [], N = [], C = [], UV = [], I = []; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    return {
      count: () => P.length / 3,
      vert(x, y, z, nx, ny, nz, r, g, b, u, w) { P.push(x, y, z); N.push(nx, ny, nz); C.push(r, g, b); UV.push(u || 0, w || 0); return P.length / 3 - 1; },
      tri(a, b, c) { I.push(a, b, c); },
      // 形を行列で動かして足す。color は THREE.Color か、(位置, 法線) → Color の関数
      add(geo, m, color) {
        const base = P.length / 3, p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv; nm.getNormalMatrix(m);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z);
          const px = v.x, py = v.y, pz = v.z;
          v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
          const c = typeof color === 'function' ? color(px, py, pz, v) : color; C.push(c.r, c.g, c.b);
          UV.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        }
        if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(base + geo.index.getX(i)); else for (let i = 0; i < p.count; i++) I.push(base + i);
        geo.dispose();
      },
      build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
        g.setIndex(I); g.computeBoundingSphere(); return g;
      }
    };
  }
  // 太さの変わる管(幹・枝)
  function tube(THREE, acc, pts, radFn, radial, colFn) {
    const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(), base = acc.count(), n = pts.length;
    for (let i = 0; i < n; i++) {
      T.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
      up.set(0, 0, 1); if (Math.abs(T.z) > 0.9) up.set(1, 0, 0);
      A.crossVectors(T, up).normalize(); B.crossVectors(T, A).normalize();
      const t = i / (n - 1), r = radFn(t);
      for (let j = 0; j <= radial; j++) {
        const a = j / radial * Math.PI * 2, cx = Math.cos(a), sx = Math.sin(a), rr = r * (1 + 0.035 * Math.sin(a * 3 + t * 9));
        const nx = A.x * cx + B.x * sx, ny = A.y * cx + B.y * sx, nz = A.z * cx + B.z * sx, c = colFn(t, a);
        acc.vert(pts[i].x + nx * rr, pts[i].y + ny * rr, pts[i].z + nz * rr, nx, ny, nz, c.r, c.g, c.b, j / radial, t);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) { const a = base + i * (radial + 1) + j, b = a + radial + 1; acc.tri(a, a + 1, b); acc.tri(a + 1, b + 1, b); }
  }
  function canvasTex(THREE, w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }

  // ---- 葉の絵(2×2 に 4 種の葉のかたまり。白で描き、色は頂点の色でつける) ----
  let leafTexCache = null;
  function leafTex(THREE) {
    if (leafTexCache) return leafTexCache;
    const R = rng(77);
    leafTexCache = canvasTex(THREE, 512, 512, (g) => {
      g.clearRect(0, 0, 512, 512);
      for (let t = 0; t < 4; t++) {
        const ox = (t % 2) * 256 + 128, oy = Math.floor(t / 2) * 256 + 128, n = 13 + t * 2;
        for (let i = 0; i < n; i++) {   // まるい葉のかたまり(ふちがもこもこになる)
          const a = i / n * Math.PI * 2 + R() * 0.7, d = 40 + R() * 44, rad = 20 + R() * 20, sh = 215 + Math.floor(R() * 40);
          g.fillStyle = `rgb(${sh},${sh},${sh})`; g.beginPath(); g.ellipse(ox + Math.cos(a) * d, oy + Math.sin(a) * d, rad, rad * (0.7 + R() * 0.3), a, 0, Math.PI * 2); g.fill();
          if (R() < 0.5) { g.beginPath(); g.ellipse(ox + Math.cos(a) * (d + rad * 0.8), oy + Math.sin(a) * (d + rad * 0.8), rad * 0.45, rad * 0.3, a, 0, Math.PI * 2); g.fill(); }
        }
        g.fillStyle = '#fff'; g.beginPath(); g.arc(ox, oy, 62, 0, Math.PI * 2); g.fill();
      }
    });
    return leafTexCache;
  }
  let leafMatCache = null;
  function leafMat(THREE) {
    if (leafMatCache) return leafMatCache;
    const m = new THREE.MeshLambertMaterial({ map: leafTex(THREE), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
    leafMatCache = extra(THREE, m, { key: 'leaf', keepNormal: true, rim: 0.0,
      vertexBegin: 'transformed += normal * (sin(uAtfTime * (1.3 + uAtfWind * 2.0) + position.x * 1.7 + position.y * 1.1 + position.z * 1.3) * (0.03 + 0.09 * uAtfWind));\n' });
    return leafMatCache;
  }

  // ---- 木:幹(根もとが広がり、少し曲がる)・枝・葉のかたまり(中の暗い玉 + 外向きの葉の板)。種で形が変わる ----
  ATF.makeTree = function (THREE, o) {
    o = Object.assign({ seed: 1, height: 14, spread: 6.5, clusters: 11, cards: 150, leafA: '#58b146', leafB: '#8ed455', leafDark: '#3f9a4a', bark: '#a57c58', barkDark: '#7a5a44', lean: 0.07, crownBase: 0.56, squash: 0.8, cone: false }, o || {});
    const R = rng(o.seed), g = new THREE.Group(), H = o.height, col = new THREE.Color(), cA = new THREE.Color(o.leafA), cB = new THREE.Color(o.leafB), cD = new THREE.Color(o.leafDark), bk = new THREE.Color(o.bark), bkD = new THREE.Color(o.barkDark);
    const la = R() * 6.28, lx = Math.cos(la) * o.lean * H, lz = Math.sin(la) * o.lean * H, r0 = H * 0.042, top = H * (o.crownBase + 0.1);
    const wood = Acc(THREE), ph = R() * 6;
    const trunkAt = t => new THREE.Vector3(lx * t * t + Math.sin(t * 4 + ph) * H * 0.012, t * top, lz * t * t + Math.cos(t * 3 + ph) * H * 0.012);
    const barkCol = (t, a) => col.copy(bk).lerp(bkD, 0.5 + 0.5 * Math.sin(a * 5 + t * 3 + ph) * Math.sin(a * 2 + 1)).clone();
    const tp = []; for (let i = 0; i <= 10; i++) tp.push(trunkAt(i / 10));
    tube(THREE, wood, tp, t => r0 * (1 - 0.6 * t) * (1 + 1.3 * Math.exp(-t * 11)), 10, barkCol);
    for (let k = 0; k < 5; k++) {   // 地面にのびる根
      const a = k / 5 * 6.28 + R(), len = r0 * (2.6 + R() * 1.6), rp = [];
      for (let i = 0; i <= 4; i++) { const t = i / 4; rp.push(new THREE.Vector3(Math.cos(a) * (r0 * 0.7 + len * t), r0 * 1.5 * (1 - t) * (1 - t) - 0.08, Math.sin(a) * (r0 * 0.7 + len * t))); }
      tube(THREE, wood, rp, t => r0 * 0.5 * (1 - 0.8 * t), 6, barkCol);
    }
    const crown = new THREE.Vector3(lx, H * (o.crownBase + (1 - o.crownBase) * 0.45), lz);
    const blob = Acc(THREE), cards = Acc(THREE), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), dir = new THREE.Vector3(), nrm = new THREE.Vector3(), ax = new THREE.Vector3(), bx = new THREE.Vector3(), cc = new THREE.Vector3();
    const cl = [];
    for (let k = 0; k < o.clusters; k++) {
      const a = k * 2.39996 + R() * 0.6, f = o.cone ? (k + 0.4) / o.clusters : Math.sqrt((k + 0.35) / o.clusters);
      const rr = o.cone ? o.spread * f * 0.5 * (k % 2 ? 1 : 0.35) : o.spread * f * 0.78;
      const y = o.cone ? H * (o.crownBase + (1 - o.crownBase) * (1 - f) * 0.96) : H * (o.crownBase + (1 - o.crownBase) * (0.82 - 0.62 * f * f)) + (R() - 0.5) * H * 0.05;
      const rc = o.cone ? o.spread * (0.2 + 0.42 * f) : o.spread * (0.36 + 0.14 * R()) * (1 - 0.22 * f);
      cl.push({ c: new THREE.Vector3(lx + Math.cos(a) * rr, y, lz + Math.sin(a) * rr), r: rc });
    }
    for (const c of cl) {
      // 枝:幹のとちゅうから、かたまりの中へ
      const t0 = 0.5 + R() * 0.45, s = trunkAt(t0), mid = s.clone().lerp(c.c, 0.45); mid.y += (c.c.y - s.y) * (0.1 + R() * 0.3); mid.x += (R() - 0.5) * c.r * 0.9; mid.z += (R() - 0.5) * c.r * 0.9;
      const bp = []; for (let i = 0; i <= 6; i++) { const t = i / 6, u = 1 - t; bp.push(new THREE.Vector3(u * u * s.x + 2 * u * t * mid.x + t * t * c.c.x, u * u * s.y + 2 * u * t * mid.y + t * t * c.c.y, u * u * s.z + 2 * u * t * mid.z + t * t * c.c.z)); }
      tube(THREE, wood, bp, t => r0 * (0.42 - 0.33 * t), 6, barkCol);
      // 中の暗い玉(すき間から向こうが見えないように)
      const ig = new THREE.IcosahedronGeometry(1, 2), ip = ig.attributes.position, sd = Math.floor(R() * 999);
      for (let i = 0; i < ip.count; i++) { dir.fromBufferAttribute(ip, i).normalize(); const d = 0.86 + 0.3 * vnoise(dir.x * 2.2 + 5, dir.y * 2.2 + dir.z * 2.2, sd); ip.setXYZ(i, dir.x * d, dir.y * d, dir.z * d); ig.attributes.normal.setXYZ(i, dir.x, dir.y, dir.z); }
      m4.compose(c.c, q.identity(), new THREE.Vector3(c.r * 0.66, c.r * 0.66 * o.squash, c.r * 0.66));
      blob.add(ig, m4, cD);
      // 外向きの葉の板。法線は「かたまりの中心から外」へそろえる(板ごとではなく、かたまり全体で陰影がつく)
      const n = Math.round(o.cards * (c.r / (o.spread * 0.4)) ** 2);
      for (let i = 0; i < n; i++) {
        const u = R() * 2 - 1, th = R() * 6.2832, sq = Math.sqrt(1 - u * u); dir.set(sq * Math.cos(th), u, sq * Math.sin(th));
        if (dir.y < -0.55) { dir.y = -dir.y * 0.4; dir.normalize(); }
        const dist = c.r * (0.62 + 0.42 * R()), size = c.r * (0.46 + 0.26 * R());
        cc.set(c.c.x + dir.x * dist, c.c.y + dir.y * dist * o.squash, c.c.z + dir.z * dist);
        nrm.copy(cc).sub(crown).normalize().multiplyScalar(0.45).add(dir).normalize();
        ax.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(dir).normalize(); bx.crossVectors(dir, ax).normalize();
        ax.addScaledVector(dir, (R() - 0.5) * 0.7).normalize(); bx.addScaledVector(dir, (R() - 0.5) * 0.7).normalize();
        const tile = Math.floor(R() * 4), u0 = (tile % 2) * 0.5, v0 = Math.floor(tile / 2) * 0.5;
        const k2 = Math.max(0, Math.min(1, 0.5 + 0.5 * nrm.y + (R() - 0.5) * 0.5)); col.copy(cA).lerp(cB, k2 * k2); col.multiplyScalar(0.93 + R() * 0.12);
        const b0 = cards.count();
        for (let j = 0; j < 4; j++) { const sx = (j % 2) * 2 - 1, sy = Math.floor(j / 2) * 2 - 1;
          cards.vert(cc.x + (ax.x * sx + bx.x * sy) * size, cc.y + (ax.y * sx + bx.y * sy) * size, cc.z + (ax.z * sx + bx.z * sy) * size, nrm.x, nrm.y, nrm.z, col.r, col.g, col.b, u0 + (j % 2) * 0.5, v0 + Math.floor(j / 2) * 0.5); }
        cards.tri(b0, b0 + 1, b0 + 2); cards.tri(b0 + 1, b0 + 3, b0 + 2);
      }
    }
    const woodMat = new THREE.MeshLambertMaterial({ vertexColors: true }); woodMat.userData.atfExtra = { rim: 0.3, key: 'bark' };
    const woodMesh = new THREE.Mesh(wood.build(), woodMat); woodMesh.castShadow = true; woodMesh.receiveShadow = true;
    const blobMat = new THREE.MeshLambertMaterial({ vertexColors: true }); blobMat.userData.atfExtra = { rim: 0, key: 'blob' };
    const blobMesh = new THREE.Mesh(blob.build(), blobMat); blobMesh.castShadow = true; blobMesh.userData.atfNoOutline = true;
    const leafMesh = new THREE.Mesh(cards.build(), leafMat(THREE)); leafMesh.castShadow = true; leafMesh.userData.atfNoOutline = true;
    g.add(woodMesh, blobMesh, leafMesh); g.userData.crown = crown; g.userData.clusters = cl;
    return g;
  };

  // ---- 岩 ----
  ATF.makeRock = function (THREE, o) {
    o = Object.assign({ seed: 1, size: 1, color: '#c9c3b8', dark: '#a39c96' }, o || {});
    const R = rng(o.seed), geo = new THREE.IcosahedronGeometry(1, 3), p = geo.attributes.position, nr = geo.attributes.normal, v = new THREE.Vector3(), sd = Math.floor(R() * 999);
    const cs = [], a = new THREE.Color(o.color), b = new THREE.Color(o.dark), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const n1 = vnoise(v.x * 1.3 + 3, v.y * 1.3 + v.z * 1.9, sd), d = 0.7 + 0.62 * n1;
      p.setXYZ(i, v.x * d * o.size * 1.15, Math.max(-0.25, v.y) * d * o.size * 0.78, v.z * d * o.size); nr.setXYZ(i, v.x, v.y * 1.3 + 0.15, v.z);
      c.copy(a).lerp(b, sstep(0.35, 0.6, vnoise(v.x * 2.6 + 9, v.y * 2.6 - v.z * 2.1, sd + 3)) * 0.8); cs.push(c.r, c.g, c.b); }
    geo.normalizeNormals();
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = true; m.receiveShadow = true; return m;
  };

  // ---- 小さな家(しっくいの壁・木の骨組み・三角屋根・煙突。遠くの集落に使う) ----
  ATF.makeCottage = function (THREE, o) {
    o = Object.assign({ seed: 1, w: 5.2, d: 4.2, h: 2.7, roof: '#c0674a', wall: '#f3ead6', timber: '#6a4a3a' }, o || {});
    const R = rng(o.seed), g = new THREE.Group(), acc = Acc(THREE), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), C = h => new THREE.Color(h);
    const M = (x, y, z, rx, ry, rz) => m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));
    const w = o.w, d = o.d, h = o.h, b = 0.5, rh = d * 0.62, wall = C(o.wall), tim = C(o.timber), roof = C(o.roof), roofD = C(o.roof).multiplyScalar(0.8);
    acc.add(new THREE.BoxGeometry(w + 0.24, b, d + 0.24), M(0, b / 2, 0), C('#b9b0a6'));
    acc.add(new THREE.BoxGeometry(w, h, d), M(0, b + h / 2, 0), wall);
    // 三角の柱(妻の壁と屋根)。x の向きに棟
    const prism = (hw, hd, y0, ph, c1, c2) => { const v = [[-hw, y0, hd], [hw, y0, hd], [hw, y0, -hd], [-hw, y0, -hd], [-hw, y0 + ph, 0], [hw, y0 + ph, 0]];
      const quad = (a, b2, c, d2, col) => { const n = new THREE.Vector3().subVectors(new THREE.Vector3(...v[b2]), new THREE.Vector3(...v[a])).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...v[d2 === undefined ? c : d2]), new THREE.Vector3(...v[a]))).normalize();
        const ids = (d2 === undefined ? [a, b2, c] : [a, b2, c, d2]).map(i => acc.vert(v[i][0], v[i][1], v[i][2], n.x, n.y, n.z, col.r, col.g, col.b)); acc.tri(ids[0], ids[1], ids[2]); if (ids.length === 4) acc.tri(ids[0], ids[2], ids[3]); };
      quad(0, 1, 5, 4, c1); quad(2, 3, 4, 5, c1); quad(3, 0, 4, undefined, c2); quad(1, 2, 5, undefined, c2); };
    prism(w / 2, d / 2, b + h, rh * 0.86, wall, wall);
    prism(w / 2 + 0.4, d / 2 + 0.45, b + h - 0.12, rh, roof, roofD);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) acc.add(new THREE.BoxGeometry(0.2, h, 0.2), M(sx * (w / 2 - 0.02), b + h / 2, sz * (d / 2 - 0.02)), tim);
    for (const sz of [-1, 1]) { acc.add(new THREE.BoxGeometry(w + 0.1, 0.18, 0.12), M(0, b + h - 0.09, sz * (d / 2 + 0.01)), tim); acc.add(new THREE.BoxGeometry(w + 0.1, 0.16, 0.12), M(0, b + h * 0.52, sz * (d / 2 + 0.01)), tim); }
    for (const sx of [-1, 1]) { acc.add(new THREE.BoxGeometry(0.12, 0.16, d), M(sx * (w / 2 + 0.01), b + h * 0.52, 0), tim); acc.add(new THREE.BoxGeometry(0.12, 0.14, 1.9), M(sx * (w / 2 + 0.01), b + h * 0.26, d * 0.22, 0.8, 0, 0), tim); }
    const dx = (R() - 0.5) * w * 0.3;
    acc.add(new THREE.BoxGeometry(0.95, 1.85, 0.1), M(dx, b + 0.92, d / 2 + 0.04), C('#7c5a40'));
    acc.add(new THREE.BoxGeometry(0.7, 1.4 + R() * 0.8, 0.7), M(w * 0.24, b + h + rh * 0.75, -d * 0.12), C('#b9a89a')); acc.add(new THREE.BoxGeometry(0.86, 0.14, 0.86), M(w * 0.24, b + h + rh * 0.75 + 1.0, -d * 0.12), C('#8f8078'));
    const glow = new THREE.MeshLambertMaterial({ color: '#39405e', emissive: '#ffc46a', emissiveIntensity: 0 });
    for (const [wx, wz, ry] of [[dx - 1.5, d / 2 + 0.03, 0], [dx + 1.5, d / 2 + 0.03, 0], [w / 2 + 0.03, 0, Math.PI / 2], [-w / 2 - 0.03, -0.3, -Math.PI / 2]]) { if (Math.abs(wx) > w / 2 + 0.1) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.75), glow); m.position.set(wx, b + h * 0.62, wz); m.rotation.y = ry; g.add(m);
      acc.add(new THREE.BoxGeometry(ry ? 0.1 : 0.9, 0.12, ry ? 0.9 : 0.1), M(wx, b + h * 0.62 - 0.44, wz), tim); acc.add(new THREE.BoxGeometry(ry ? 0.1 : 0.9, 0.1, ry ? 0.9 : 0.1), M(wx, b + h * 0.62 + 0.42, wz), tim); }
    const mesh = new THREE.Mesh(acc.build(), new THREE.MeshLambertMaterial({ vertexColors: true })); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
    g.userData.glow = glow; return g;
  };

  // ---- 石の古い見張り塔(寄りでも耐えるように、石積み・持ち送り・胸壁・とんがり屋根・扉・窓・つた・旗・落ちた石まで作る) ----
  ATF.makeTower = function (THREE, o) {
    o = Object.assign({ seed: 3, stone: '#d9cfbc', stoneDark: '#b3a793', roof: '#c06a4c', wood: '#7c5a40', flag: '#f2c53d', doorAngle: 0 }, o || {});
    const R = rng(o.seed), g = new THREE.Group(), st = new THREE.Color(o.stone), sd = new THREE.Color(o.stoneDark), col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const stoneCol = () => col.copy(st).lerp(sd, R() * 0.75).clone();
    const M = (x, y, z, rx, ry, rz, sx, sy, sz) => m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(sx || 1, sy || 1, sz || 1));
    // 石の壁の絵:まばらに石の輪郭を描く(全部の石は描かない。アニメの背景の描き方)
    const wallTex = canvasTex(THREE, 1024, 2048, (c, w, h) => {
      c.fillStyle = o.stone; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(${R() < 0.5 ? '255,250,238' : '168,156,150'},${0.06 + R() * 0.08})`; c.beginPath(); c.ellipse(R() * w, R() * h, 80 + R() * 200, 60 + R() * 160, R() * 3, 0, 6.3); c.fill(); }
      const rh = 64, tones = ['#cfc4ae', '#ece4d3', '#d6cdc8', '#c9bda6', '#e6dcc4'];
      for (let row = 0; row < h / rh; row++) {
        let x = -R() * 90; const y = row * rh;
        c.strokeStyle = 'rgba(126,112,108,0.13)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
        while (x < w) { const bw = 80 + R() * 60, gate = fbm(x * 0.004 + 3, y * 0.004, 2, 5);
          if (R() < 0.5) { c.strokeStyle = 'rgba(126,112,108,0.13)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + rh); c.stroke(); }
          if (gate > 0.56 && R() < 0.55) { c.globalAlpha = 0.6; c.fillStyle = tones[Math.floor(R() * tones.length)]; c.beginPath(); c.roundRect(x + 3, y + 3, bw - 6, rh - 6, 10); c.fill(); c.globalAlpha = 1;
            if (R() < 0.6) { c.strokeStyle = 'rgba(120,104,98,0.75)'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 8, y + rh - 4); c.lineTo(x + bw * (0.4 + R() * 0.5), y + rh - 4); if (R() < 0.5) { c.moveTo(x + bw - 4, y + rh - 8); c.lineTo(x + bw - 4, y + rh * 0.4); } c.stroke(); } }
          x += bw; }
      }
      // 持ち送りの下の影・下のほうの苔・上からの雨だれ
      const yo = h * (1 - 0.655); c.fillStyle = 'rgba(112,104,150,0.42)'; c.beginPath(); c.moveTo(0, yo - 40); for (let x = 0; x <= w; x += 32) c.lineTo(x, yo + 26 + Math.sin(x * 0.05) * 5 + R() * 6); c.lineTo(w, yo - 40); c.fill();
      for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(${100 + R() * 30},${148 + R() * 30},${84 + R() * 20},${0.5 + R() * 0.4})`; c.beginPath(); c.ellipse(R() * w, h - R() * R() * h * 0.2, 12 + R() * 40, 8 + R() * 18, 0, 0, 6.3); c.fill(); }
      for (let i = 0; i < 18; i++) { const x = R() * w, y0 = h * (0.36 + R() * 0.2), len = 90 + R() * 300; const st2 = c.createLinearGradient(0, y0, 0, y0 + len); st2.addColorStop(0, 'rgba(120,112,130,0.34)'); st2.addColorStop(1, 'rgba(120,112,130,0)'); c.fillStyle = st2; c.fillRect(x, y0, 5 + R() * 12, len); }
    }, [2, 1]);
    const wallTex2 = wallTex.clone(); wallTex2.repeat.set(2, 0.18); wallTex2.offset.set(0, 0.4); wallTex2.needsUpdate = true;
    const roofTex = canvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = o.roof; c.fillRect(0, 0, w, h);
      const rh = 40;
      for (let row = 0; row < h / rh + 1; row++) for (let i = -1; i < 9; i++) { const x = i * 64 + (row % 2) * 32, y = row * rh, t = R();
        c.fillStyle = t < 0.3 ? 'rgba(150,70,56,0.6)' : t < 0.6 ? 'rgba(222,140,100,0.55)' : 'rgba(0,0,0,0)'; c.beginPath(); c.moveTo(x, y - rh); c.lineTo(x + 64, y - rh); c.lineTo(x + 64, y - 8); c.quadraticCurveTo(x + 32, y + 12, x, y - 8); c.fill();
        c.strokeStyle = 'rgba(110,50,48,0.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 64, y - 8); c.quadraticCurveTo(x + 32, y + 12, x, y - 8); c.stroke(); }
    }, [5, 3]);
    const plankTex = canvasTex(THREE, 256, 256, (c, w, h) => { c.fillStyle = o.wood; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(${i % 2 ? '60,40,30' : '170,130,90'},0.25)`; c.fillRect(i * w / 5, 0, w / 5 - 3, h); c.fillStyle = 'rgba(50,34,28,0.8)'; c.fillRect(i * w / 5 - 2, 0, 4, h); }
      c.fillStyle = '#4a4650'; c.fillRect(0, 50, w, 16); c.fillRect(0, 190, w, 16); c.beginPath(); c.arc(w * 0.78, 128, 11, 0, 6.3); c.fill(); });
    const wallMat = new THREE.MeshLambertMaterial({ map: wallTex }), wallMat2 = new THREE.MeshLambertMaterial({ map: wallTex2 }), stoneMat = new THREE.MeshLambertMaterial({ vertexColors: true }), roofMat = new THREE.MeshLambertMaterial({ map: roofTex });
    const woodMat = new THREE.MeshLambertMaterial({ vertexColors: true }), doorMat = new THREE.MeshLambertMaterial({ map: plankTex });
    const glowMat = new THREE.MeshLambertMaterial({ color: '#2b2a44', emissive: '#ffc46a', emissiveIntensity: 0 });
    const add = (geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast !== false; m.receiveShadow = true; g.add(m); return m; };
    // 回転体の断面を、長さがほぼ同じ間隔の点に打ち直す(絵が縦にのびないように)
    const resample = (pts, step) => { const out = [new THREE.Vector2(pts[0][0], pts[0][1])]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) out.push(new THREE.Vector2(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n))); } return out; };
    const rAt = y => y < 1 ? 3.25 : y < 10.4 ? lerp(3.0, 2.55, (y - 1) / 9.4) : 3.05;
    // 胴(回転体):土台 → 少しすぼまる胴 → 持ち送りで広がる
    const prof = resample([[3.45, 0], [3.45, 0.55], [3.2, 0.95], [3.0, 1.0], [2.55, 10.4], [2.62, 10.5], [3.08, 11.1], [3.08, 12.0], [2.72, 12.0], [2.72, 11.25], [0, 11.25]], 0.4);
    add(new THREE.LatheGeometry(prof, 56), wallMat);
    const stone = Acc(THREE), woodA = Acc(THREE);
    // 胸壁の凸(いくつか欠けている)
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832 + 0.13; if (i === 4 || i === 5 || i === 9) { if (i === 5) continue; stone.add(new THREE.BoxGeometry(0.92, 0.34 + R() * 0.2, 0.4), M(Math.sin(a) * 2.9, 12.17, Math.cos(a) * 2.9, 0, a, (R() - 0.5) * 0.1), stoneCol()); continue; }
      stone.add(new THREE.BoxGeometry(0.92, 0.95, 0.4), M(Math.sin(a) * 2.9, 12.47, Math.cos(a) * 2.9, 0, a, 0), stoneCol()); }
    // 持ち送りの石
    for (const y of [10.42, 11.12]) { const tr = new THREE.TorusGeometry(y < 11 ? 2.6 : 3.1, 0.1, 6, 56); tr.rotateX(Math.PI / 2); stone.add(tr, M(0, y, 0), new THREE.Color(o.stone).lerp(sd, 0.3)); }
    // 帯の石(胴のとちゅうの水平の線。1 本の輪にして線をきれいに出す)
    for (const y of [4.3, 7.6]) { const tr = new THREE.TorusGeometry(rAt(y) + 0.02, 0.11, 6, 56); tr.rotateX(Math.PI / 2); stone.add(tr, M(0, y, 0), new THREE.Color(o.stone).lerp(sd, 0.35)); }
    // 小塔ととんがり屋根
    add(new THREE.LatheGeometry(resample([[1.9, 11.25], [1.9, 13.3], [0, 13.3]], 0.4), 40), wallMat2);
    add(new THREE.LatheGeometry(resample([[2.62, 13.05], [2.5, 13.3], [1.75, 14.5], [1.0, 15.9], [0.42, 17.0], [0.0, 17.6]], 0.4), 40), roofMat);
    add(new THREE.CylinderGeometry(2.66, 2.66, 0.16, 40), new THREE.MeshLambertMaterial({ color: '#6a4a3a' })).position.y = 13.02;
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; woodA.add(new THREE.BoxGeometry(0.14, 0.14, 0.95), M(Math.sin(a) * 2.2, 12.9, Math.cos(a) * 2.2, 0, a, 0), new THREE.Color('#6a4a3a')); }
    // 旗ざおと旗
    woodA.add(new THREE.CylinderGeometry(0.045, 0.06, 2.6, 6), M(0, 18.7, 0), new THREE.Color('#5a4636'));
    stone.add(new THREE.SphereGeometry(0.16, 10, 8), M(0, 17.55, 0), new THREE.Color('#d9b24a'));
    const fg = new THREE.PlaneGeometry(1.9, 0.9, 14, 4); fg.translate(0.95, 0, 0);
    const flagMat = extra(THREE, new THREE.MeshLambertMaterial({ color: o.flag, side: THREE.DoubleSide }), { key: 'flag', keepNormal: true, rim: 0,
      vertexBegin: 'float atfF = uv.x; transformed.z += sin(uv.x * 7.0 - uAtfTime * (4.0 + 5.0 * uAtfWind)) * 0.2 * atfF * (0.4 + uAtfWind);\ntransformed.y += sin(uv.x * 4.0 - uAtfTime * 5.0) * 0.06 * atfF - atfF * atfF * 0.5 * (1.0 - min(1.0, uAtfWind * 2.2));\n' });
    const flag = add(fg, flagMat, false); flag.position.set(0.05, 19.4, 0); flag.userData.atfNoOutline = true; flag.receiveShadow = false;
    // 木の張り出し(胴のとちゅうの見張り台)。円筒の輪郭をくずす
    { const a = o.doorAngle - 1.15, y = 8.3, r = rAt(y), dx = Math.sin(a), dz = Math.cos(a), wc = () => new THREE.Color('#9a6e4c').lerp(new THREE.Color('#6a4a3a'), R());
      woodA.add(new THREE.BoxGeometry(2.3, 0.14, 1.3), M(dx * (r + 0.5), y, dz * (r + 0.5), 0, a, 0), wc());
      for (let i = 0; i < 6; i++) woodA.add(new THREE.BoxGeometry(0.36, 1.0, 0.07), M(dx * (r + 1.12) + Math.cos(a) * (i - 2.5) * 0.39, y + 0.55, dz * (r + 1.12) - Math.sin(a) * (i - 2.5) * 0.39, 0, a, 0), wc());
      for (const s of [-1, 1]) { woodA.add(new THREE.BoxGeometry(0.07, 1.0, 1.2), M(dx * (r + 0.55) + Math.cos(a) * 1.13 * s, y + 0.55, dz * (r + 0.55) - Math.sin(a) * 1.13 * s, 0, a, 0), wc());
        woodA.add(new THREE.BoxGeometry(0.13, 0.13, 1.7), M(dx * (r + 0.42) + Math.cos(a) * 0.9 * s, y - 0.6, dz * (r + 0.42) - Math.sin(a) * 0.9 * s, -0.78, a, 0), wc());
        woodA.add(new THREE.BoxGeometry(0.12, 1.5, 0.12), M(dx * (r + 1.1) + Math.cos(a) * 1.1 * s, y + 0.8, dz * (r + 1.1) - Math.sin(a) * 1.1 * s, 0, a, 0), wc()); }
      woodA.add(new THREE.BoxGeometry(2.7, 0.1, 1.7), M(dx * (r + 0.5), y + 1.72, dz * (r + 0.5), 0.3, a, 0), new THREE.Color('#b0624a')); }
    // 小塔の窓(夕方に灯る)
    const glows = [];
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.2832 + 0.6; const w = add(new THREE.PlaneGeometry(0.5, 0.8), glowMat, false); w.position.set(Math.sin(a) * 1.915, 12.45, Math.cos(a) * 1.915); w.rotation.y = a; glows.push(w);
      stone.add(new THREE.BoxGeometry(0.72, 0.14, 0.16), M(Math.sin(a) * 1.93, 11.98, Math.cos(a) * 1.93, 0, a, 0), stoneCol()); stone.add(new THREE.BoxGeometry(0.72, 0.14, 0.16), M(Math.sin(a) * 1.93, 12.92, Math.cos(a) * 1.93, 0, a, 0), stoneCol()); }
    // 胴の細い窓(石の枠つき)
    for (const [da, y] of [[0.25, 6.0], [2.2, 4.9], [-1.9, 8.3], [3.6, 8.9], [0.1, 9.2]]) { const a = o.doorAngle + da, r = rAt(y);
      const w = add(new THREE.PlaneGeometry(0.34, 1.05), glowMat, false); w.position.set(Math.sin(a) * (r + 0.012), y, Math.cos(a) * (r + 0.012)); w.rotation.y = a; glows.push(w);
      stone.add(new THREE.BoxGeometry(0.7, 0.16, 0.2), M(Math.sin(a) * r, y - 0.62, Math.cos(a) * r, 0, a, 0), stoneCol()); stone.add(new THREE.BoxGeometry(0.62, 0.2, 0.2), M(Math.sin(a) * r, y + 0.63, Math.cos(a) * r, 0, a, 0), stoneCol());
      for (const s of [-1, 1]) stone.add(new THREE.BoxGeometry(0.13, 1.08, 0.18), M(Math.sin(a) * r + Math.cos(a) * 0.24 * s, y, Math.cos(a) * r - Math.sin(a) * 0.24 * s, 0, a, 0), stoneCol()); }
    // 扉:アーチの石・木の扉・段
    { const a = o.doorAngle, r = 3.0, dx = Math.sin(a), dz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
      const d = add(new THREE.PlaneGeometry(1.5, 2.3), doorMat, false); d.position.set(dx * (r + 0.02), 2.1, dz * (r + 0.02)); d.rotation.y = a;
      const arch = add(new THREE.CircleGeometry(0.75, 20, 0, Math.PI), doorMat, false); arch.position.set(dx * (r + 0.02), 3.25, dz * (r + 0.02)); arch.rotation.y = a;
      for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI, ox = Math.cos(t) * 0.98, oy = Math.sin(t) * 0.98; stone.add(new THREE.BoxGeometry(0.42, 0.36, 0.42), M(dx * (r + 0.08) + tx * ox, 3.25 + oy, dz * (r + 0.08) + tz * ox, 0, a, t - Math.PI / 2), stoneCol()); }
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) stone.add(new THREE.BoxGeometry(0.4, 0.56, 0.42), M(dx * (r + 0.08) + tx * 0.98 * s, 1.25 + k * 0.57, dz * (r + 0.08) + tz * 0.98 * s, 0, a, 0), stoneCol());
      for (let k = 0; k < 3; k++) stone.add(new THREE.BoxGeometry(2.9 - k * 0.5, 0.3, 1.5 - k * 0.42), M(dx * (r + 0.75 - k * 0.2), 0.15 + k * 0.3, dz * (r + 0.75 - k * 0.2), 0, a, 0), stoneCol());
      // 扉の上の小さなひさし(木)
      woodA.add(new THREE.BoxGeometry(2.6, 0.1, 1.0), M(dx * (r + 0.4), 4.55, dz * (r + 0.4), 0.38, a, 0), new THREE.Color('#8a5a44'));
      for (const s of [-1, 1]) woodA.add(new THREE.BoxGeometry(0.12, 0.12, 1.05), M(dx * (r + 0.36) + tx * 1.1 * s, 4.25, dz * (r + 0.36) + tz * 1.1 * s, 0.78, a, 0), new THREE.Color('#6a4a3a'));
      // 灯り
      const lamp = add(new THREE.BoxGeometry(0.22, 0.3, 0.22), glowMat, false); lamp.position.set(dx * (r + 0.2) + tx * 1.45, 3.0, dz * (r + 0.2) + tz * 1.45); glows.push(lamp);
      woodA.add(new THREE.BoxGeometry(0.3, 0.06, 0.3), M(dx * (r + 0.2) + tx * 1.45, 3.19, dz * (r + 0.2) + tz * 1.45, 0, a, 0), new THREE.Color('#4a4650'));
    }
    // 落ちた石
    for (let i = 0; i < 12; i++) { const a = R() * 6.2832, d = 4.0 + R() * 3.4, s = 0.3 + R() * 0.45; stone.add(new THREE.BoxGeometry(s * 1.4, s, s), M(Math.sin(a) * d, s * 0.3, Math.cos(a) * d, R() * 0.5, R() * 6, R() * 0.5), stoneCol()); }
    add(stone.build(), stoneMat); add(woodA.build(), woodMat);
    // つた(葉の板を壁に沿って)
    const ivy = Acc(THREE), cA = new THREE.Color('#4a9f48'), cB = new THREE.Color('#7fc956');
    for (let s = 0; s < 3; s++) { const a0 = o.doorAngle + 2.6 + s * 1.3, top = 4.5 + R() * 4.5;
      for (let i = 0; i < 150; i++) { const y = 0.3 + R() * R() * top + R() * top * 0.4, a = a0 + (R() - 0.5) * (1.3 - y / 12) + Math.sin(y) * 0.12, r = rAt(Math.min(10, y)) + 0.1, size = 0.3 + R() * 0.25;
        if (y > top) continue;
        const nx = Math.sin(a), nz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a), tile = Math.floor(R() * 4), u0 = (tile % 2) * 0.5, v0 = Math.floor(tile / 2) * 0.5, b0 = ivy.count();
        col.copy(cA).lerp(cB, R()).multiplyScalar(0.9 + R() * 0.15);
        for (let j = 0; j < 4; j++) { const sx = (j % 2) * 2 - 1, sy = Math.floor(j / 2) * 2 - 1; ivy.vert(nx * r + tx * sx * size, y + sy * size, nz * r + tz * sx * size, nx * 0.8, 0.6, nz * 0.8, col.r, col.g, col.b, u0 + (j % 2) * 0.5, v0 + Math.floor(j / 2) * 0.5); }
        ivy.tri(b0, b0 + 1, b0 + 2); ivy.tri(b0 + 1, b0 + 3, b0 + 2); } }
    const ivyMesh = add(ivy.build(), leafMat(THREE), false); ivyMesh.userData.atfNoOutline = true;
    g.userData.glow = glowMat; g.userData.flag = flag;
    return g;
  };

  // ---- 草と花の束の形 ----
  function clumpGeo(THREE, type, seed) {
    const R = rng(seed), P = [], C = [], UV = [], I = [];
    const blade = (bx, bz, yaw, len, wid, lean, tint) => {
      const b = P.length / 3, cx = Math.cos(yaw), sx = Math.sin(yaw), lv = [0, 0.38, 0.72, 1], ws = [1, 0.8, 0.5, 0];
      for (let i = 0; i < 4; i++) { const h = lv[i], f = lean * h * h * len, w = wid * ws[i] * 0.5;
        if (i < 3) { P.push(bx + cx * w + sx * f, h * len, bz - sx * w + cx * f, bx - cx * w + sx * f, h * len, bz + sx * w + cx * f); C.push(1, 1, 1, 1, 1, 1); UV.push(tint, h, tint, h); }
        else { P.push(bx + sx * f, len, bz + cx * f); C.push(1, 1, 1); UV.push(tint, 1); } }
      I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4, b + 4, b + 5, b + 6);
    };
    if (type === 'long') for (let i = 0; i < 7; i++) blade((R() - 0.5) * 0.34, (R() - 0.5) * 0.34, R() * 6.28, 0.34 + R() * 0.38, 0.034 + R() * 0.018, 0.25 + R() * 0.6, 1);
    else if (type === 'broad') for (let i = 0; i < 6; i++) blade((R() - 0.5) * 0.34, (R() - 0.5) * 0.34, R() * 6.28, 0.2 + R() * 0.24, 0.036 + R() * 0.02, 0.5 + R() * 0.8, 1);
    else if (type === 'stalk') for (let i = 0; i < 2; i++) { const x = (R() - 0.5) * 0.2, z = (R() - 0.5) * 0.2, yaw = R() * 6.28, len = 0.75 + R() * 0.3; blade(x, z, yaw, len, 0.016, 0.2, 1);
      const b = P.length / 3, f = 0.2 * len, tx = x + Math.sin(yaw) * f, tz = z + Math.cos(yaw) * f;   // 穂(ひし形)
      P.push(tx, len - 0.02, tz, tx + 0.012, len + 0.04, tz, tx - 0.012, len + 0.04, tz, tx, len + 0.11, tz); for (let k = 0; k < 4; k++) { C.push(1.12, 1.08, 0.7); UV.push(0.45, 1); } I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    else if (type === 'weed') for (let i = 0; i < 7; i++) blade((R() - 0.5) * 0.08, (R() - 0.5) * 0.08, i / 7 * 6.28 + R() * 0.5, 0.22 + R() * 0.16, 0.11 + R() * 0.05, 1.6 + R() * 1.2, 1);   // 幅の広い葉が開いた草
    else {   // 花:1 株に 3 輪(茎・葉・花びら・黄色い芯)
      const pc = type === 'daisy' ? [1.0, 1.0, 0.98] : type === 'lilac' ? [0.82, 0.66, 1.0] : [1.0, 0.82, 0.16], cc = type === 'butter' ? [0.95, 0.55, 0.08] : [1.0, 0.78, 0.12], NP = type === 'daisy' ? 6 : 5, pw = 2.3 / NP;
      for (let i = 0; i < 4; i++) blade((R() - 0.5) * 0.14, (R() - 0.5) * 0.14, R() * 6.28, 0.12 + R() * 0.12, 0.05, 1.2 + R(), 1);   // 根もとの葉
      for (let fl = 0; fl < 3; fl++) {
        const ox = (R() - 0.5) * 0.22, oz = (R() - 0.5) * 0.22, len = (type === 'daisy' ? 0.36 : 0.26) + R() * 0.22, rad = (type === 'daisy' ? 0.056 : 0.044) * (0.8 + R() * 0.4), yaw = R() * 6.28;
        blade(ox, oz, yaw, len, 0.016, 0.12, 1);
        const cx = ox + Math.sin(yaw) * 0.12 * len, cy = len, cz = oz + Math.cos(yaw) * 0.12 * len, tilt = (R() - 0.5) * 0.8, ux = [Math.cos(tilt), 0, Math.sin(tilt)], vx = [-Math.sin(tilt) * -0.83, 0.55, -0.83 * Math.cos(tilt)], b = P.length / 3;   // 花の面は上とこちら向き
        const pt = (a, r, lift) => [cx + (ux[0] * Math.cos(a) + vx[0] * Math.sin(a)) * r, cy + (ux[1] * Math.cos(a) + vx[1] * Math.sin(a)) * r + lift, cz + (ux[2] * Math.cos(a) + vx[2] * Math.sin(a)) * r];
        P.push(cx, cy + 0.012, cz); C.push(...cc); UV.push(0, 1);
        for (let k = 0; k < NP; k++) { const a = k / NP * 6.2832, q0 = P.length / 3;   // 花びら 1 枚(先のまるい形)
          P.push(...pt(a - pw * 0.55, rad * 0.4, 0), ...pt(a - pw, rad * 0.82, 0), ...pt(a - pw * 0.45, rad * 0.98, 0), ...pt(a + pw * 0.45, rad * 0.98, 0), ...pt(a + pw, rad * 0.82, 0), ...pt(a + pw * 0.55, rad * 0.4, 0));
          for (let j = 0; j < 6; j++) { C.push(...pc); UV.push(0, 1); }
          I.push(b, q0, q0 + 1, b, q0 + 1, q0 + 2, b, q0 + 2, q0 + 3, b, q0 + 3, q0 + 4, b, q0 + 4, q0 + 5); }
        const b2 = P.length / 3; P.push(cx, cy + 0.02, cz + 0.004); C.push(...cc); UV.push(0, 1);
        for (let k = 0; k < 6; k++) { P.push(...pt(k / 6 * 6.2832, rad * 0.42, 0.014)); C.push(...cc); UV.push(0, 1); }
        for (let k = 0; k < 6; k++) I.push(b2, b2 + 1 + k, b2 + 1 + (k + 1) % 6);
      }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setIndex(I); return g;
  }
  const GRASS_X = {
    key: 'grass', keepNormal: true, rim: 0,
    vertexPars: 'attribute vec4 aOff; attribute vec4 aVar; attribute vec3 aCol;\n',
    vertexColor: `
      float atfHn = uv.y; vec2 atfWxz = aOff.xz; float atfDist = distance(aOff.xyz, cameraPosition);
      float atfG1 = atfN(atfWxz * 0.045 - uAtfWindDir * uAtfTime * 0.55);            // 大きな風の波
      float atfG2 = atfN(atfWxz * 0.21 - uAtfWindDir * uAtfTime * 1.4 + 3.0);
      float atfGust = smoothstep(0.38, 0.78, atfG1);
      vec3 atfTip = aCol * (1.0 + aVar.w) + vec3(0.0, 0.012, 0.0) + vec3(0.07, 0.13, 0.05) * atfGust * (0.2 + uAtfWind * 1.5);
      float atfT = mix(pow(atfHn, 0.9), smoothstep(0.26, 0.34, atfHn) * 0.55 + smoothstep(0.66, 0.74, atfHn) * 0.45, uToon * 0.85);   // アニメ調では、葉の色も根もと・中・先の 3 段
      vec3 atfGc = mix(aCol * vec3(0.42, 0.5, 0.56), atfTip, atfT);
      atfGc *= mix(vec3(0.74, 0.82, 0.74), vec3(1.0), smoothstep(1.5, 11.0, atfDist));   // 手前の草は暗く(奥行きが出る)
      vColor.rgb = mix(vColor.rgb, vColor.rgb * atfGc, uv.x);
    `,
    vertexNormal: 'objectNormal = vec3(0.0, 1.0, 0.0);\n',
    vertexBegin: `
      float atfCs = cos(aOff.w), atfSn = sin(aOff.w);
      float atfNear = smoothstep(0.9, 3.0, atfDist);   // カメラのすぐ前の草は縮める(画面をふさがない)
      float atfThin = 0.55 + 0.45 * smoothstep(2.0, 14.0, atfDist);   // 近くの葉は細く
      vec3 atfP = vec3(position.x * aVar.x * atfThin, position.y * aVar.y, position.z * aVar.x * atfThin) * atfNear;
      atfP.xz = vec2(atfCs * atfP.x - atfSn * atfP.z, atfSn * atfP.x + atfCs * atfP.z);
      float atfSway = (0.08 + 0.95 * atfGust + 0.3 * (atfG2 - 0.5)) * uAtfWind + sin(uAtfTime * (1.5 + aVar.z) + aVar.z * 6.283 + atfWxz.x * 0.3) * 0.05 * (0.4 + uAtfWind);
      float atfB = atfHn * position.y * aVar.y * min(atfSway, 0.8) * 1.1;
      atfP.xz += uAtfWindDir * atfB; atfP.y -= abs(atfB) * abs(atfSway) * 0.45;
      transformed = atfP + aOff.xyz;
    `
  };
  const WATER_V = 'attribute float aDepth; varying vec3 vW; varying float vDepth; void main(){ vDepth = aDepth; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const WATER_F = `
    uniform vec3 uDeep, uLight, uFogCol, uSun; uniform float uTime, uFogDen, uToon; varying vec3 vW; varying float vDepth;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      float d = length(vW - cameraPosition);
      if (vDepth < -0.4) discard;
      vec3 c = mix(vec3(0.42, 0.86, 0.86), uDeep, smoothstep(0.1, 2.4, vDepth));               // 浅い所は青緑
      c = mix(c, uLight, smoothstep(60.0, 300.0, d) * 0.55);
      float band = n(vec2(vW.x * 0.03 + uTime * 0.02, vW.z * 0.09));
      c = mix(c, uLight * 1.08, smoothstep(0.5, 0.54, band) * 0.5);                      // 空の映り込みの帯
      c = mix(c, vec3(0.92, 0.96, 1.0), smoothstep(0.6, 0.64, n(vW.xz * vec2(0.03, 0.05) + 5.0)) * 0.5 * smoothstep(0.6, 2.0, vDepth));   // 雲の映り込み
      float s = n(vec2(vW.x * 0.16 + uTime * 0.25, vW.z * 0.7 - uTime * 0.4)) * n(vec2(vW.x * 0.05 - uTime * 0.1, vW.z * 0.21));
      c = mix(c, uSun, smoothstep(mix(0.3, 0.46, uToon), 0.5, s) * 0.85);              // 光るさざ波
      float foam = 1.0 - smoothstep(0.1, 0.17, vDepth + (n(vW.xz * 0.7 + uTime * 0.12) - 0.5) * 0.16);   // 岸の白い縁取り
      c = mix(c, vec3(1.0), foam * 0.9);
      float f = 1.0 - exp(-uFogDen * uFogDen * d * d);
      gl_FragColor = vec4(mix(c, uFogCol, f), 1.0);
    }`;

  ATF.createField = function (THREE, scene, opt) {
    opt = Object.assign({ seed: 5, grass: 190000, flowers: 11000, weeds: 9000, stalks: 0, petals: 150, trees: 96, forest: 150, tower: true, mountains: true, lake: true, farm: true, hamlet: true }, opt || {});
    const sh = ATF.getShared(THREE), S = opt.seed, R = rng(S), group = new THREE.Group(); scene.add(group);
    const TREE = { x: -13, z: -9 }, TOWER = { x: 15, z: -35 }, LAKE = { x: -92, z: -150, y: -2.2 }, FARM = { x: -6, z: -150, r: 44 }, HAMLET = { x: -20, z: -106 };
    // 土の小道(通る点)
    const curve = new THREE.CatmullRomCurve3([[7, 60], [4, 42], [1.5, 24], [-2, 6], [-0.5, -10], [4.5, -22], [8.2, -30], [6.5, -46], [12, -66], [27, -90], [33, -118], [26, -150]].map(p => new THREE.Vector3(p[0], 0, p[1])));
    const ps = curve.getSpacedPoints(300);
    // 小道までの距離を、1 m の升目に入れておく
    const GN = 320, G0 = -160, pd = new Float32Array(GN * GN);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = G0 + i, z = G0 + j; let m = 1e9; for (let k = 0; k < ps.length; k += 2) { const dx = ps[k].x - x, dz = ps[k].z - z, d = dx * dx + dz * dz; if (d < m) m = d; } pd[j * GN + i] = Math.sqrt(m); }
    function pathDist(x, z) { const fx = x - G0, fz = z - G0; if (fx < 0 || fz < 0 || fx >= GN - 1 || fz >= GN - 1) return 99; const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * GN + i;
      return (pd[k] * (1 - u) + pd[k + 1] * u) * (1 - v) + (pd[k + GN] * (1 - u) + pd[k + GN + 1] * u) * v; }
    function height(x, z) {
      const r = Math.hypot(x, z);
      let h = (fbm(x * 0.008 + 3.1, z * 0.008 - 1.7, 4, S) - 0.5) * 13;
      h += (fbm(x * 0.03, z * 0.03, 3, S + 5) - 0.5) * 1.8;
      h *= 0.32 + 0.68 * sstep(15, 150, r);
      h += 2.6 * gauss(x - TOWER.x, z - TOWER.z, 17) + 1.5 * gauss(x - TREE.x, z - TREE.z, 11);
      h += sstep(170, 480, r) * 34 * (0.5 + fbm(x * 0.004 + 9, z * 0.004, 3, S + 9));
      if (opt.lake) h -= 9.5 * gauss(x - LAKE.x, z - LAKE.z, 52);
      if (opt.hamlet) { const hg = gauss(x - HAMLET.x, z - HAMLET.z, 24); h = h * (1 - hg * 0.8) + 2.2 * hg; }   // 集落は水面より高い、平らな台地に
      h -= 0.05 * sstep(2.2, 0.5, pathDist(x, z));
      return h;
    }
    const G1 = new THREE.Color('#45a047'), G2 = new THREE.Color('#6fbb48'), G3 = new THREE.Color('#a6cc60'), G4 = new THREE.Color('#368c55'), G5 = new THREE.Color('#c7cf6c'), G6 = new THREE.Color('#a9d862');
    const SAND = new THREE.Color('#e9dcae'), FLW = new THREE.Color('#eef3c8'), FLY = new THREE.Color('#e6d85a');
    function groundColor(x, z, out) {
      const n1 = fbm(x * 0.018 + 1.3, z * 0.018, 3, S + 21), n2 = fbm(x * 0.06 + 7, z * 0.06, 2, S + 33);
      const n3 = fbm(x * 0.009 + 40, z * 0.009 + 3, 2, S + 71);
      out.copy(G1).lerp(G2, sstep(0.3, 0.7, n1)); out.lerp(G3, sstep(0.58, 0.72, n2) * 0.7); out.lerp(G4, sstep(0.6, 0.38, n1) * sstep(0.5, 0.3, n2) * 0.9); out.lerp(G5, sstep(0.6, 0.72, n3) * sstep(0.4, 0.6, n2) * 0.6); out.lerp(G4, sstep(0.42, 0.3, n3) * 0.5);
      // 横にのびる明るい帯と暗い帯(筆で塗り分けたような 3 段)
      const bn = fbm(x * 0.016 + 11, z * 0.075 + 5, 3, S + 81);
      out.lerp(G4, sstep(0.43, 0.39, bn) * 0.8); out.lerp(G6, sstep(0.585, 0.625, bn) * 0.8);
      if (Math.hypot(x, z - 8) < 120) { out.lerp(FLW, sstep(0.59, 0.63, fbm(x * 0.045 + 11, z * 0.045, 2, S + 50)) * 0.2); out.lerp(FLY, sstep(0.615, 0.65, fbm(x * 0.045 + 23, z * 0.045, 2, S + 50)) * 0.12); }   // 花の群れの所は、地面も花の色に寄せる
      return out;
    }

    // ---- 地形(まん中ほど細かい升目) ----
    const TN = 380, TR = 560, tg = new THREE.PlaneGeometry(2, 2, TN, TN), tp = tg.attributes.position, tc = new Float32Array(tp.count * 3), c = new THREE.Color();
    for (let i = 0; i < tp.count; i++) { const u = tp.getX(i), v = tp.getY(i), x = Math.sign(u) * Math.pow(Math.abs(u), 1.7) * TR, z = -Math.sign(v) * Math.pow(Math.abs(v), 1.7) * TR;
      const hy = height(x, z); tp.setXYZ(i, x, hy, z); groundColor(x, z, c); if (opt.lake && Math.hypot(x - LAKE.x, z - LAKE.z) < 85) c.lerp(SAND, sstep(LAKE.y + 1.3, LAKE.y + 0.5, hy)); tc[i * 3] = c.r; tc[i * 3 + 1] = c.g; tc[i * 3 + 2] = c.b; }
    tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
    tg.computeVertexNormals();
    const pdTex = new THREE.DataTexture(Uint8Array.from(pd, d => Math.min(255, d * 32)), GN, GN, THREE.RedFormat); pdTex.minFilter = pdTex.magFilter = THREE.LinearFilter; pdTex.needsUpdate = true;
    const groundMat = extra(THREE, new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'ground', rim: 0,
      uniforms: { tAtfPath: { value: pdTex }, uAtfDirtA: { value: new THREE.Color('#d9bd8a') }, uAtfDirtB: { value: new THREE.Color('#c4a26f') } },
      fragmentPars: 'uniform sampler2D tAtfPath; uniform vec3 uAtfDirtA, uAtfDirtB;\n',
      fragmentColor: `{
        vec2 puv = (vAtfW.xz - vec2(${G0}.0) + 0.5) / ${GN}.0;
        float pdm = texture2D(tAtfPath, puv).r * 255.0 / 32.0;
        float nz = atfN(vAtfW.xz * 0.8) * 0.65 + atfN(vAtfW.xz * 3.3) * 0.35;
        float inMap = step(0.0, puv.x) * step(puv.x, 1.0) * step(0.0, puv.y) * step(puv.y, 1.0);
        float pm = (1.0 - smoothstep(1.02, 1.1, pdm + (nz - 0.45) * 1.0)) * inMap;                       // 道の全体(ふちはノイズでくずす)
        float strip = (1.0 - smoothstep(0.14, 0.24, pdm + (atfN(vAtfW.xz * 1.9 + 2.0) - 0.5) * 0.3)) * smoothstep(0.36, 0.44, atfN(vAtfW.xz * 0.21 + 7.0));   // まん中に残る草
        vec3 dirt = mix(uAtfDirtA, uAtfDirtB, smoothstep(0.3, 0.75, atfN(vAtfW.xz * vec2(0.9, 0.25) + 9.0) * 0.6 + pdm * 0.35));
        float rut = smoothstep(0.34, 0.46, pdm) * (1.0 - smoothstep(0.7, 0.82, pdm)) * (0.55 + 0.45 * atfN(vAtfW.xz * 0.4 + 3.0));   // わだち
        dirt = mix(dirt, uAtfDirtB * 0.8, smoothstep(0.4, 0.5, rut));
        dirt = mix(dirt, uAtfDirtB * 0.78, smoothstep(0.86, 0.92, pdm + (nz - 0.45) * 1.0) * 0.8);       // 草の下のふちは暗い
        vec2 pc = floor(vAtfW.xz * 4.0); float peb = step(0.9, atfH(pc)) * (1.0 - smoothstep(0.1, 0.16, length(fract(vAtfW.xz * 4.0) - 0.5 + (vec2(atfH(pc + 3.0), atfH(pc + 7.0)) - 0.5) * 0.5)));
        dirt = mix(dirt, mix(vec3(0.9, 0.88, 0.84), uAtfDirtB * 0.62, step(0.5, atfH(pc + 11.0))), peb);                                                 // 小石
        float bl = smoothstep(0.54, 0.6, atfN(vAtfW.xz * 0.13 + 4.0) * 0.7 + atfN(vAtfW.xz * 0.5) * 0.3);
        diffuseColor.rgb *= mix(1.0, 0.86, bl);
        diffuseColor.rgb *= mix(1.0, 0.87, smoothstep(0.56, 0.6, atfN(vAtfW.xz * vec2(0.05, 0.42) + 17.0))) * mix(1.0, 1.1, smoothstep(0.68, 0.72, atfN(vAtfW.xz * vec2(0.035, 0.3) + 31.0)));   // 横にのびる筆のあと(遠くの丘にも草のむらが続く)
        ${opt.farm ? `vec2 fp = vAtfW.xz - vec2(${FARM.x.toFixed(1)}, ${FARM.z.toFixed(1)}); float fr = length(fp) / ${FARM.r.toFixed(1)};
        if (fr < 1.3) { vec2 fq = mat2(0.94, -0.34, 0.34, 0.94) * fp / vec2(12.0, 21.0); vec2 fc = floor(fq), ff = fract(fq); float fh = atfH(fc + 3.0);
          float ins = step(0.07, ff.x) * step(ff.x, 0.93) * step(0.04, ff.y) * step(ff.y, 0.96);
          vec3 crop = fh < 0.34 ? vec3(0.83, 0.70, 0.28) : (fh < 0.6 ? vec3(0.50, 0.72, 0.24) : (fh < 0.82 ? vec3(0.16, 0.42, 0.20) : vec3(0.52, 0.36, 0.22)));
          crop *= 0.9 + 0.1 * step(0.5, fract(fq.x * 9.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, crop, ins * (1.0 - smoothstep(0.86, 0.9, fr + (atfN(fc * 1.7) - 0.5) * 0.5))); }` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, dirt, pm * (1.0 - strip));
      }` });
    const ground = new THREE.Mesh(tg, groundMat); ground.receiveShadow = true; group.add(ground);

    // ---- 岩の置き場所(草より先に決めて、岩のまわりの草をあける) ----
    const rocks = [];
    for (let i = 0; i < 16; i++) { const t = R(), p = curve.getPointAt(0.08 + t * 0.6), side = R() < 0.5 ? -1 : 1, d = 2.4 + R() * 7, tan = curve.getTangentAt(0.08 + t * 0.6);
      const rx = p.x + -tan.z * side * d, rz = p.z + tan.x * side * d; if ([[3.4, 27], [-3.5, 6], [3.2, -11.5], [-7, 19]].some(c => Math.hypot(rx - c[0], rz - c[1]) < 7)) continue;   // 構図のカメラのすぐ前には置かない
      rocks.push({ x: rx, z: rz, s: 0.3 + R() * R() * 0.75 }); }
    // ---- 草と花(束を並べる。風は頂点シェーダー) ----
    const FX = 0, FZ = 8, gc = new THREE.Color(), grassMeshes = [];
    function scatter(type, count, o) {
      const off = new Float32Array(count * 4), va = new Float32Array(count * 4), co = new Float32Array(count * 3); let n = 0, tries = 0;
      while (n < count && tries++ < count * 12) {
        const r = o.rad * Math.pow(R(), o.pow), a = R() * 6.2832, x = FX + Math.cos(a) * r, z = FZ + Math.sin(a) * r, d = pathDist(x, z);
        if (o.band ? (d < o.band[0] || d > o.band[1]) : d < 0.92 + R() * 0.25) continue;
        if (opt.farm && Math.hypot(x - FARM.x, z - FARM.z) < FARM.r * 1.02) continue;
        if (o.patch && fbm(x * 0.045 + o.patch, z * 0.045, 2, S + 50) < o.patchTh) continue;
        if (Math.hypot(x - TOWER.x, z - TOWER.z) < 4.0 || Math.hypot(x - TREE.x, z - TREE.z) < 0.9) continue;
        let hit = false; for (const rk of rocks) if (Math.hypot(x - rk.x, z - rk.z) < rk.s * 1.1 + 0.1) { hit = true; break; } if (hit) continue;
        const y = height(x, z); if (opt.lake && y < LAKE.y + 1.0) continue;
        const far = 1 + r / 42;
        off[n * 4] = x; off[n * 4 + 1] = y - 0.02; off[n * 4 + 2] = z; off[n * 4 + 3] = R() * 6.2832;
        va[n * 4] = (0.85 + R() * 0.5) * (o.flower ? 1 + r / 90 : far); va[n * 4 + 1] = (0.75 + R() * 0.6) * (1 + r / 130) * (o.tall || (0.6 + 0.5 * sstep(0.36, 0.64, fbm(x * 0.035 + 80, z * 0.035, 2, S + 61)))); va[n * 4 + 2] = R(); va[n * 4 + 3] = (R() - 0.5) * 0.24;
        groundColor(x, z, gc); const k = (R() < 0.3 ? 0.7 : 0.92) + R() * 0.22; const hue = R() - 0.5; co[n * 3] = gc.r * k * (1 + hue * 0.2 - 0.04); co[n * 3 + 1] = gc.g * k; co[n * 3 + 2] = gc.b * k * (1 - hue * 0.5 + 0.06);
        n++;
      }
      const geo = clumpGeo(THREE, type, S + type.length * 7 + (o.v || 0));
      geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); geo.setAttribute('aVar', new THREE.InstancedBufferAttribute(va, 4)); geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(co, 3));
      geo.instanceCount = n;
      const m = new THREE.Mesh(geo, grassMat); m.frustumCulled = false; m.receiveShadow = true; m.userData.atfNoOutline = true; group.add(m); grassMeshes.push(m); return m;
    }
    const grassMat = extra(THREE, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), GRASS_X);
    grassMat.userData.atfNoOutline = true;
    scatter('long', Math.round(opt.grass * 0.36), { rad: 170, pow: 1.5 }); scatter('long', Math.round(opt.grass * 0.24), { rad: 170, pow: 1.5, v: 1 });
    scatter('broad', Math.round(opt.grass * 0.4), { rad: 190, pow: 1.35 });
    scatter('broad', Math.round(opt.grass * 0.035), { rad: 90, pow: 1.0, band: [0.86, 1.2], tall: 0.7, v: 2 });   // 道のふちの低い草    // 道のふちにかぶる草
    scatter('broad', Math.round(opt.grass * 0.01), { rad: 90, pow: 1.0, band: [0, 0.2], tall: 0.4, v: 3 });      // 道のまん中に残る草
    scatter('weed', opt.weeds, { rad: 110, pow: 1.2, patch: 61, patchTh: 0.46, tall: 1 });
    if (opt.stalks) scatter('stalk', opt.stalks, { rad: 120, pow: 1.2, patch: 3, patchTh: 0.5 });
    scatter('daisy', Math.round(opt.flowers * 0.55), { rad: 100, pow: 1.25, patch: 11, patchTh: 0.58, flower: true });     // 花は群れで咲かせる
    scatter('butter', Math.round(opt.flowers * 0.3), { rad: 100, pow: 1.25, patch: 23, patchTh: 0.61, flower: true });
    scatter('lilac', Math.round(opt.flowers * 0.15), { rad: 90, pow: 1.25, patch: 37, patchTh: 0.63, flower: true });

    // ---- 木 ----
    const put = (obj, x, z, dy) => { obj.position.set(x, height(x, z) + (dy || 0), z); group.add(obj); return obj; };
    const hero = put(ATF.makeTree(THREE, { seed: S + 1, height: 15, spread: 7.2, clusters: 13, cards: 170 }), TREE.x, TREE.z, -0.15);
    const kinds = [
      { height: 9, spread: 4.2, clusters: 8, cards: 110 },                                                            // 丸い木
      { height: 13, spread: 3.0, clusters: 9, cards: 100, crownBase: 0.3, squash: 1.25, leafA: '#4aa650', leafB: '#7cc858' },   // 背の高い細い木
      { height: 6, spread: 3.8, clusters: 6, cards: 100, crownBase: 0.42, leafA: '#6cbb44', leafB: '#a6dc5a' },        // 低く広い木
      { height: 11, spread: 5.2, clusters: 10, cards: 110, leafA: '#4fa84e', leafB: '#86cf52', lean: 0.12 },
      { height: 2.3, spread: 2.2, clusters: 5, cards: 90, crownBase: 0.12, leafA: '#52aa4a', leafB: '#8fd256', bush: true },  // しげみ
      { height: 14, spread: 4.0, clusters: 7, cards: 110, crownBase: 0.2, squash: 0.95, cone: true, leafA: '#38935a', leafB: '#66b962', leafDark: '#38935a', lean: 0.02 }   // とがった木
    ];
    const treeSpots = [[-30, 30], [30, 34], [40, 14], [-24, -62]];
    for (const [cx, cz, cnt, rad] of [[-46, -50, 9, 9], [47, -14, 7, 8], [32, -78, 7, 8], [-66, 2, 5, 6], [62, -52, 6, 7], [-76, -42, 6, 7]]) for (let i = 0; i < cnt; i++) { const a = R() * 6.2832, r = rad * Math.sqrt(R()); treeSpots.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }   // 林(木立)と空き地
    let gx = 0, gz = 0;
    for (let i = 0; i < opt.trees; i++) {
      let x, z;
      let k = kinds[R() < 0.22 ? 5 : Math.floor(R() * 4)];
      if (i < treeSpots.length) { x = treeSpots[i][0]; z = treeSpots[i][1]; }
      else if (i % 5 === 0 || !gx) { const a = R() * 6.2832, r = 80 + R() * 240; gx = x = Math.cos(a) * r; gz = z = Math.sin(a) * r - 20; }   // 木立の中心
      else { const a = R() * 6.2832, r = 4 + R() * 13; x = gx + Math.cos(a) * r; z = gz + Math.sin(a) * r; if (R() < 0.3) k = kinds[4]; }
      if (i >= treeSpots.length && (pathDist(x, z) < 6 || (opt.lake && height(x, z) < LAKE.y + 1) || (opt.farm && Math.hypot(x - FARM.x, z - FARM.z) < FARM.r + 4) || Math.hypot(x - HAMLET.x, z - HAMLET.z) < 26)) continue;
      const sc = k.bush ? 0.8 + R() * 0.5 : 0.55 + R() * R() * 1.25;
      const t = put(ATF.makeTree(THREE, Object.assign({}, k, { seed: S + 100 + i, height: k.height * sc, spread: k.spread * sc })), x, z, -0.1); t.rotation.y = R() * 6.28;
    }
    // 遠くの丘の森(とがった木の帯。空気遠近で青くかすむ)
    for (let i = 0, n = 0; i < opt.forest * 6 && n < opt.forest; i++) { const a = R() * 6.2832, r = 150 + R() * 260, x = Math.cos(a) * r, z = Math.sin(a) * r - 20;
      if (fbm(x * 0.007 + 60, z * 0.007, 2, S + 90) < 0.52 || (opt.lake && height(x, z) < LAKE.y + 1.5) || (opt.farm && Math.hypot(x - FARM.x, z - FARM.z) < FARM.r + 4) || Math.hypot(x - HAMLET.x, z - HAMLET.z) < 26) continue; n++;
      const sc = 0.8 + R() * 0.6; const fk = kinds[[5, 5, 0, 1, 3][Math.floor(R() * 5)]]; put(ATF.makeTree(THREE, Object.assign({}, fk, { seed: S + 900 + i, height: fk.height * sc, spread: fk.spread * sc * 1.1, clusters: Math.min(6, fk.clusters), cards: 60 })), x, z, -0.2); }
    // ---- 岩・柵・道しるべ ----
    rocks.forEach((rk, i) => { const m = put(ATF.makeRock(THREE, { seed: S + 300 + i, size: rk.s }), rk.x, rk.z, rk.s * 0.1); m.rotation.y = R() * 6.28; });
    { const acc = Acc(THREE), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), wc = () => new THREE.Color('#c9a070').lerp(new THREE.Color('#a47c58'), R());
      let prev = null;
      for (let i = 0; i <= 13; i++) { const t = 0.305 + i * 0.0125, p = curve.getPointAt(t), tan = curve.getTangentAt(t), x = p.x + tan.z * 2.5, z = p.z - tan.x * 2.5, y = height(x, z), hgt = 1.05 + R() * 0.15;
        if (i === 6) { prev = null; continue; }   // 1 か所あいている
        acc.add(new THREE.BoxGeometry(0.16, hgt + 0.3, 0.16), m4.compose(new THREE.Vector3(x, y + hgt / 2 - 0.15, z), q.setFromEuler(e.set((R() - 0.5) * 0.14, R() * 3, (R() - 0.5) * 0.14)), new THREE.Vector3(1, 1, 1)), wc());
        if (prev) for (const hh of [0.45, 0.85]) { const dx = x - prev.x, dz = z - prev.z, dy = y - prev.y, len = Math.hypot(dx, dz, dy);
          acc.add(new THREE.BoxGeometry(0.09, 0.11, len + 0.2), m4.compose(new THREE.Vector3((x + prev.x) / 2, (y + prev.y) / 2 + hh + (R() - 0.5) * 0.05, (z + prev.z) / 2), q.setFromEuler(e.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ')), new THREE.Vector3(1, 1, 1)), wc()); }
        prev = { x, y, z }; }
      // 道しるべ
      const sp = curve.getPointAt(0.33), sx = sp.x - 2.4, sz = sp.z, sy = height(sx, sz);
      acc.add(new THREE.BoxGeometry(0.15, 2.3, 0.15), m4.compose(new THREE.Vector3(sx, sy + 1.0, sz), q.setFromEuler(e.set(0.03, 0.4, -0.05)), new THREE.Vector3(1, 1, 1)), wc());
      const signTex = canvasTex(THREE, 512, 160, (g, w, h) => { g.fillStyle = '#d2ac7c'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(120,84,56,${0.25 + R() * 0.35})`; g.lineWidth = 2 + R() * 2; g.beginPath(); const y = R() * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (R() - 0.5) * 30, w * 0.7, y + (R() - 0.5) * 30, w, y + (R() - 0.5) * 16); g.stroke(); }
        g.fillStyle = '#5a3e30'; g.beginPath(); g.moveTo(60, 62); g.lineTo(330, 62); g.lineTo(330, 34); g.lineTo(450, 80); g.lineTo(330, 126); g.lineTo(330, 98); g.lineTo(60, 98); g.fill();     // 矢印
        g.beginPath(); g.arc(34, 30, 9, 0, 6.3); g.arc(34, 130, 9, 0, 6.3); g.fill(); g.strokeStyle = '#7a5a40'; g.lineWidth = 10; g.strokeRect(0, 0, w, h); });
      const sMat = new THREE.MeshLambertMaterial({ map: signTex });
      for (const [ox, oy, ry, rz, flip] of [[0.4, 1.9, 0.25, 0.06, 1], [-0.36, 1.48, -0.3, -0.05, -1]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 0.07), sMat); b.position.set(sx + ox, sy + oy, sz + 0.13); b.rotation.set(0, ry, rz); b.scale.x = flip; b.castShadow = true; b.userData.atfNoOutline = true; group.add(b); }
      const fm = new THREE.Mesh(acc.build(), new THREE.MeshLambertMaterial({ vertexColors: true })); fm.castShadow = true; fm.receiveShadow = true; group.add(fm); }
    // ---- 立ち石の輪(遠くからの目印)。岩の形を縦にのばして使う ----
    for (let i = 0; i < 8; i++) { if (i === 5) continue; const a = i / 8 * 6.2832 + 0.2, x = -46 + Math.cos(a) * 7.5, z = -6 + Math.sin(a) * 7.5, hgt = i === 2 ? 1.2 : 2.6 + R() * 1.5;
      const m = put(ATF.makeRock(THREE, { seed: S + 400 + i, size: 1, color: '#ddd6c6', dark: '#b9ae9c' }), x, z, hgt * 0.3); m.scale.set(0.75 + R() * 0.3, hgt, 0.5 + R() * 0.2); m.rotation.set((R() - 0.5) * 0.16, -a, (R() - 0.5) * 0.16); }
    // ---- 湖のそばの小さな集落 ----
    const glowMats = [];
    if (opt.hamlet) { const roofs = ['#c0674a', '#b9583f', '#5f7fae', '#c77a4a', '#7a8fb8'];
      [[0, 0, 0.3], [9, -6, -0.5], [-8, -9, 1.2], [3, -16, 2.2], [-13, 4, 0.9], [12, 8, -1.0]].forEach((h, i) => { const x = HAMLET.x + h[0], z = HAMLET.z + h[1];
        const c = put(ATF.makeCottage(THREE, { seed: S + 700 + i, roof: roofs[i % roofs.length], w: 4.6 + R() * 2.2, d: 3.8 + R() * 1.2, h: 2.5 + R() * 0.7 }), x, z, -0.25); c.rotation.y = h[2]; glowMats.push(c.userData.glow); }); }
    // ---- 塔 ----
    let tower = null;
    if (opt.tower) { const dp = curve.getPointAt(0.42); tower = put(ATF.makeTower(THREE, { seed: S + 2, doorAngle: 0 }), TOWER.x, TOWER.z, -0.35); tower.rotation.y = Math.atan2(dp.x - TOWER.x, dp.z - TOWER.z); }

    // ---- 山(2〜3 重。奥ほど霧で青くかすむ) ----
    if (opt.mountains) {
      const layers = [{ r0: 470, r1: 700, h: 80, col: '#4a86a6', seed: 1, f: 5, haze: 0.2 }, { r0: 700, r1: 1050, h: 150, col: '#4f82c4', seed: 2, f: 4, haze: 0.42 }, { r0: 1040, r1: 1600, h: 250, col: '#5c8ed2', seed: 3, f: 3, haze: 0.66 }];
      var farMts = [];
      for (const L of layers) {
        const NA = 480, NR = 26, P = [], C = [], I = [], cc = new THREE.Color(L.col), c2 = new THREE.Color();
        for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
          const a = i / NA * 6.2832, t = j / NR, r = lerp(L.r0, L.r1, t), cx = Math.cos(a), sz = Math.sin(a);
          const env = Math.pow(Math.sin(Math.min(1, t * 1.25) * Math.PI), 0.8);
          const big = fbm(cx * L.f + 20, sz * L.f + L.seed * 9, 4, S + L.seed * 31), rid = 1 - Math.abs(2 * fbm(cx * L.f * 2.2 + t * 2.2, sz * L.f * 2.2 + L.seed * 4 + t * 1.3, 5, S + L.seed * 57) - 1);
          const y = L.h * env * (0.2 + 1.3 * big * big) * (0.62 + 0.5 * rid * rid) - 6;
          P.push(cx * r, y, sz * r); if (L.haze) c2.setScalar(1); else c2.copy(cc).multiplyScalar(0.92 + 0.16 * rid); C.push(c2.r, c2.g, c2.b);
        }
        for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
        const mm = new THREE.MeshBasicMaterial({ vertexColors: true });   // 山は光の計算をしない色面(明るい面と影の面の 2 段を頂点の色に入れる)
        if (L.haze) { mm.fog = false; farMts.push({ mat: mm, base: cc.clone(), haze: L.haze });   // 奥の山は、山の色に霧の色を決まった割合だけ混ぜる(真っ白にかすませず、夕方は空の色に染まる)
          const nr = g.attributes.normal, ca = g.attributes.color; for (let i = 0; i < nr.count; i++) { const lit = 0.9 + 0.2 * Math.min(1, Math.max(0, g.attributes.position.getY(i) / L.h)); ca.setXYZ(i, lit, lit, lit); } }   // 上ほど少し明るい、なめらかな色面(面の向きで塗り分けると、筋の汚れに見えた)
        const m = new THREE.Mesh(g, mm); m.frustumCulled = false; group.add(m);
      }
    }
    // ---- 湖 ----
    let water = null;
    if (opt.lake) {
      const wg = new THREE.PlaneGeometry(250, 250, 125, 125), wp = wg.attributes.position, wd = new Float32Array(wp.count);
      for (let i = 0; i < wp.count; i++) wd[i] = LAKE.y - height(LAKE.x + wp.getX(i), LAKE.z - wp.getY(i));   // 水の深さ(岸で 0)
      wg.setAttribute('aDepth', new THREE.BufferAttribute(wd, 1));
      water = new THREE.Mesh(wg, new THREE.ShaderMaterial({ vertexShader: WATER_V, fragmentShader: WATER_F,
        uniforms: { uDeep: { value: new THREE.Color('#2f86d8') }, uLight: { value: new THREE.Color('#8fd2f4') }, uFogCol: { value: new THREE.Color('#fff') }, uSun: { value: new THREE.Color('#ffffff') }, uTime: sh.uAtfTime, uFogDen: { value: 0.001 }, uToon: sh.uToon } }));
      water.rotation.x = -Math.PI / 2; water.position.set(LAKE.x, LAKE.y, LAKE.z); group.add(water);
    }
    // ---- 舞う花びら ----
    const PN = opt.petals, pg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -0.045, 0, 0.026, -0.012, 0.006, 0.024, 0.024, 0.01, 0, 0.045, 0, -0.024, 0.024, 0.01, -0.026, -0.012, 0.006], 3)).setIndex([0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4]),
      petals = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), PN);
    { const pc = new THREE.Color(); for (let i = 0; i < PN; i++) { pc.set(i % 3 === 0 ? '#fff8ee' : i % 3 === 1 ? '#ffd3de' : '#ffe6ec'); petals.setColorAt(i, pc); } }
    petals.frustumCulled = false; petals.userData.atfNoOutline = true; group.add(petals);
    const pe = []; for (let i = 0; i < PN; i++) pe.push({ x: 0, y: -99, z: 0, a: R() * 6, b: R() * 6, s: 0.6 + R() * 0.9, live: false });
    const dm = new THREE.Object3D(), fwd = new THREE.Vector3(), fogTint = new THREE.Color();
    let pt = 0;
    function update(dt, camera) {
      sh.advance('field', dt);
      const w = sh.uAtfWind.value, wd = sh.uAtfWindDir.value; pt += dt;
      if (opt.mountains && scene.fog) for (const fm of farMts) fm.mat.color.copy(fm.base).lerp(fogTint.copy(scene.fog.color), Math.min(0.9, fm.haze * (1 + 0.45 * (sh.light && sh.light.evening || 0))));
      if (water) { const f = scene.fog; if (f) { water.material.uniforms.uFogCol.value.copy(f.color); water.material.uniforms.uFogDen.value = f.density || 0; } if (sh.light && sh.light.rim) water.material.uniforms.uSun.value.copy(sh.light.rim); }
      { const ev = sh.light && sh.light.evening || 0; if (tower) tower.userData.glow.emissiveIntensity = ev * 1.6; for (const m of glowMats) m.emissiveIntensity = ev * 1.6; }
      if (camera) {
        camera.getWorldDirection(fwd);
        for (let i = 0; i < PN; i++) { const p = pe[i];
          const dx = p.x - camera.position.x, dz = p.z - camera.position.z;
          if (!p.live || dx * dx + dz * dz > 45 * 45 || p.y < height(p.x, p.z)) {   // 風上に出し直す
            const along = 9 + R() * 30, side = (R() - 0.5) * 44; p.x = camera.position.x + fwd.x * along - fwd.z * side - wd.x * 6; p.z = camera.position.z + fwd.z * along + fwd.x * side - wd.y * 6;
            p.y = height(p.x, p.z) + 0.4 + R() * 6; p.live = true; }
          const sp = (1.2 + 5.5 * w) * p.s; p.x += wd.x * sp * dt + Math.sin(pt * 1.3 + p.a) * 0.4 * dt; p.z += wd.y * sp * dt + Math.cos(pt * 1.1 + p.b) * 0.4 * dt; p.y += (Math.sin(pt * 1.7 + p.a * 3) * 0.5 - 0.22 + w * 0.25) * dt;
          dm.position.set(p.x, p.y, p.z); dm.rotation.set(pt * 2.3 * p.s + p.a, pt * 1.7 + p.b, pt * 3.1 * p.s); const k = (i < PN * (0.25 + 0.75 * Math.min(1, w * 1.4)) ? 1 : 0.0001) * sstep(6, 14, Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z)); dm.scale.setScalar(Math.max(0.0001, k)); dm.updateMatrix(); petals.setMatrixAt(i, dm.matrix); }
        petals.instanceMatrix.needsUpdate = true;
      }
    }
    // おすすめの構図(eye = 地面からの目の高さ、look = 見る先)
    const shots = {
      meadow: { label: '草原', labelEn: 'Meadow', pos: [3.4, 27], eye: 1.5, look: [-1.5, 5.2, -22], fov: 50, move: [-0.5, 0, -3.5] },
      lookup: { label: '見上げる', labelEn: 'Look up', pos: [-1, 13], eye: 0.9, look: [-2.5, 9.5, -15], fov: 50, move: [0.4, 0, -1.2] },
      vista: { label: '見下ろす', labelEn: 'Vista', pos: [36, 30], eye: 14, look: [-30, 0, -112], fov: 46, move: [-2.5, 0.4, -3] },
      tower: { label: '塔', labelEn: 'Tower', pos: [8, -9], eye: 1.5, look: [13.5, 8.6, -35], fov: 54, move: [0.8, 0, -1.4] },
      evening: { label: '夕方の道', labelEn: 'Evening path', pos: [-7, 19], eye: 1.45, look: [9, 5.6, -30], fov: 48, move: [0.8, 0, -2.5] }
    };
    if (opt.lang === 'en') for (const k in shots) shots[k].label = shots[k].labelEn;   // createField(THREE, scene, { lang: 'en' }):構図の名前を英語に / English shot labels
    return { group, ground, hero, tower, water, petals, grassMeshes, curve, height, pathDist, update, shots, places: { tree: TREE, tower: TOWER, lake: LAKE }, shadowBox: { center: [0, 0, -8], size: 170, depth: 520 } };
  };
})(typeof window !== 'undefined' ? window : globalThis);
