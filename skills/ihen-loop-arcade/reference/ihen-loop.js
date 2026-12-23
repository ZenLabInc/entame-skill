// ihen-loop.js — 「同じ通路を繰り返し歩き、異変があれば引き返す・なければ進む」ゲームの土台。
// 見た目には依らない(three.js も要らない)。通路の形(まっすぐ+両端の曲がり角)・継ぎ目のない戻し方・向きと通過の検知・
// 異変の出し方・正解の数・出口・一人称の歩き(頭のゆれ・足音)だけを持つ。普通のスクリプトとして読むと window.IHEN に入る。
//
// 通路の形(上から見た図。単位 m。x は「+z を向いたときの左」が正):
//
//        z = L+W  ┌───────────────┬──────┐
//   つきあたり →  │ 奥のつなぎ(+x へ) ……→ │ 次の回の通路へ
//        z = L    │     ┌─────────┴──────┘
//                 │     │        x = C/2 を +x へまたぐ =「進んだ」
//                 │ 通路│
//                 │     │   真ん中(z = Z0 〜 L−Z0)だけに異変を置く
//        z = 0    │     │
//   ┌─────────────┘     │
//   │ ←…… 手前のつなぎ   │ ← 最初はここから入る
//   └───────────────────┘
//      x = −C/2 を −x へまたぐ =「引き返した」
//
// 継ぎ目を見せない仕組み:
//  ・「進んだ」ときは位置を (C, L+W) だけ引く(平行移動)。「引き返した」ときは手前のつなぎの中心 (−C/2, −W/2) のまわりに 180 度回す。
//    どちらも、つなぎの真ん中(通路の中が見えない場所)で行う。
//  ・そのために、端の部品(つなぎの半分+通路の最初の Z0 m)を 1 つ作り、placements の 4 か所に同じ形で置く。
//    端の部品には異変を置かない。異変は真ん中だけ。こうすると、戻した瞬間に見えている物は前後で同じになる。
(function () {
  'use strict';
  const IHEN = window.IHEN = window.IHEN || {};

  // 種つきの乱数(同じ種なら同じ並び)
  IHEN.rng = function (seed) { let a = seed >>> 0; return function () { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  IHEN.createLoop = function (opt) {
    const o = Object.assign({
      L: 32, W: 5, C: 12, Z0: 6,      // 通路の長さ・幅・つなぎの長さ・端の部品の長さ(異変を置かない範囲)
      goal: 8,                         // 続けて正解する数。届くと次の回が出口になる
      seed: 1, anomalyRate: 0.7,       // 異変が出る割合(1 回目は必ず普通。普通が 2 回続いたら次は必ず異変)
      eye: 1.5, walk: 2.6, run: 5.2, radius: 0.32,
      anomalies: [],                   // { id, name, apply(ctx), revert(ctx), tick?(ctx, dt, info), global? }
      ctx: null,                       // apply / revert / tick に渡す物(通路の部品の入れ物など)
      obstacles: [],                   // ぶつかる箱 [x0, z0, x1, z1]
      onEvent: null                    // (type, data)。type: round・correct・miss・exit・clear・step・pass
    }, opt || {});
    const L = o.L, W = o.W, C = o.C, HW = W / 2, R = o.radius;
    const rand = IHEN.rng(o.seed);
    const emit = (type, data) => { if (o.onEvent) o.onEvent(type, data || {}); };

    const player = { x: -C / 2 + 1.2, z: -HW, yaw: Math.PI / 2, pitch: 0, vx: 0, vz: 0, bobY: 0, roll: 0, stride: 0, speed: 0 };
    const loop = {
      player, layout: { L, W, C, Z0: o.Z0 }, state: 'play', count: 0, round: 0, current: null, goal: o.goal,
      seen: new Set(), history: [], time: 0, roundTime: 0, armed: false,
      // 端の部品を置く 4 か所(x, z, 回転)。0=手前(本物) 1=奥(本物。180 度) 2=奥の先(見せかけ) 3=手前の先(見せかけ。180 度)
      placements: [{ x: 0, z: 0, ry: 0 }, { x: 0, z: L, ry: Math.PI }, { x: C, z: L + W, ry: 0 }, { x: -C, z: -W, ry: Math.PI }],
      // 歩ける範囲(長方形の和)
      rects: [[-HW, -W, HW, L + W], [-C - HW, -W, HW, 0], [-HW, L, C + HW, L + W]]
    };
    let queue = [], lastId = null, normalsInRow = 0;
    loop.queue = list => { queue = list.slice(); };              // 次に出す異変を順に決める(id か null=普通)。試しと自動の見せ場用
    const byId = id => o.anomalies.find(a => a.id === id) || null;

    function pick() {
      if (loop.round === 1) return null;                           // 最初は必ず普通
      if (queue.length) { const q = queue.shift(); return q ? byId(q) : null; }
      if (!o.anomalies.length) return null;
      if (normalsInRow < 2 && rand() >= o.anomalyRate) return null;
      let pool = o.anomalies.filter(a => !loop.seen.has(a.id));    // まだ見ていない異変を優先
      if (!pool.length) { loop.seen.clear(); pool = o.anomalies.filter(a => a.id !== lastId); }
      return pool[Math.floor(rand() * pool.length)];
    }
    function setAnomaly(a) {                                       // 前の異変を必ず戻してから、次を出す
      if (loop.current) { try { loop.current.revert(o.ctx); } catch (e) { console.error('revert', loop.current.id, e); } }
      loop.current = a || null; loop.roundTime = 0;
      if (a) { a.apply(o.ctx); loop.seen.add(a.id); lastId = a.id; normalsInRow = 0; } else normalsInRow++;
    }
    function nextRound(exit) {
      loop.round++;
      const prevGlobal = !!(loop.current && loop.current.global);
      const a = exit ? null : pick();
      setAnomaly(a);
      loop.history.push(a ? a.id : null);
      emit('round', { round: loop.round, anomaly: a ? a.id : null, blink: prevGlobal || !!(a && a.global), exit: !!exit });
    }
    function decide(dir) {
      if (loop.state === 'clear') return;
      if (loop.state === 'exit') { if (dir === 'forward') { loop.state = 'clear'; emit('clear', { round: loop.round }); } return; }
      if (!loop.armed) { emit('pass', { dir }); return; }          // 通路に入らずに戻っただけなら、判定しない
      loop.armed = false;
      const had = !!loop.current, ok = (dir === 'back') === had;
      const info = { dir, anomaly: had ? loop.current.id : null, name: had ? loop.current.name : null, round: loop.round };
      if (ok) loop.count++; else loop.count = 0;
      info.count = loop.count;
      emit(ok ? 'correct' : 'miss', info);
      if (loop.count >= loop.goal) { loop.state = 'exit'; nextRound(true); emit('exit', { round: loop.round }); }
      else nextRound(false);
    }
    const inside = (x, z) => { for (const q of loop.rects) if (x >= q[0] + R && x <= q[2] - R && z >= q[1] + R && z <= q[3] - R) return true; return false; };
    const blocked = (x, z) => { if (!inside(x, z)) return true; for (const b of o.obstacles) if (x > b[0] - R && x < b[2] + R && z > b[1] - R && z < b[3] + R) return true; return false; };

    // info.sees(x, z):その点が視界(左右 half 度)に入っているか。「見ていない間だけ動く」異変に使う
    const info = { player, loop, t: 0, sees(x, z, half) { const dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz) || 1; return (dx * Math.sin(player.yaw) + dz * Math.cos(player.yaw)) / d > Math.cos((half || 48) * Math.PI / 180); } };

    // input: { mz: 前(+1)後(−1), mx: 右(+1)左(−1), dx・dy: 視点を回す量(ラジアン。右・下が正), run: 走る }
    loop.update = function (dt, input) {
      const inp = input || {};
      loop.time += dt; loop.roundTime += dt;
      player.yaw -= (inp.dx || 0); player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - (inp.dy || 0)));
      let mz = inp.mz || 0, mx = inp.mx || 0; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
      const sp = inp.run ? o.run : o.walk, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      const tx = (sy * mz - cy * mx) * sp, tz = (cy * mz + sy * mx) * sp, k = Math.min(1, dt * 9);
      player.vx += (tx - player.vx) * k; player.vz += (tz - player.vz) * k;
      const ox = player.x, oz = player.z; let nx = ox + player.vx * dt, nz = oz + player.vz * dt;
      if (blocked(nx, nz)) { if (!blocked(nx, oz)) { nz = oz; player.vz = 0; } else if (!blocked(ox, nz)) { nx = ox; player.vx = 0; } else { nx = ox; nz = oz; player.vx = player.vz = 0; } }
      player.x = nx; player.z = nz;
      const dist = Math.hypot(nx - ox, nz - oz); player.speed = dist / Math.max(dt, 1e-6);
      // 頭のゆれと足音(歩幅 0.75 m ごとに 1 歩)
      const before = Math.floor(player.stride / 0.75); player.stride += dist;
      if (Math.floor(player.stride / 0.75) !== before) emit('step', { run: !!inp.run });
      const amp = Math.min(1, player.speed / o.walk), ph = player.stride / 0.75 * Math.PI;
      player.bobY += ((Math.abs(Math.sin(ph)) - 0.5) * 0.045 * amp - player.bobY) * Math.min(1, dt * 14);
      player.roll += (Math.sin(ph) * 0.006 * amp - player.roll) * Math.min(1, dt * 10);
      // 通路に入ったら「判定する」印を立てる
      if (Math.abs(player.x) < HW && player.z > 1.5 && player.z < L - 1.5) loop.armed = true;
      // 通過の検知と、継ぎ目のない戻し
      if (player.z > L && player.x > C / 2) { player.x -= C; player.z -= L + W; decide('forward'); }
      else if (player.z < 0 && player.x < -C / 2) { player.x = -C - player.x; player.z = -W - player.z; player.yaw += Math.PI; player.vx = -player.vx; player.vz = -player.vz; decide('back'); }
      if (loop.current && loop.current.tick) { info.t = loop.roundTime; loop.current.tick(o.ctx, dt, info); }
    };
    // カメラに位置と向きを写す(three.js のカメラ。ほかの描き方なら player を直接読む)
    loop.applyCamera = function (camera, extraRoll) {
      camera.position.set(player.x, o.eye + player.bobY, player.z);
      camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw + Math.PI, player.roll + (extraRoll || 0));
    };
    loop.start = function () { loop.round = 0; loop.count = 0; loop.state = 'play'; loop.seen.clear(); nextRound(false); };
    loop.debugSet = function (id) { setAnomaly(id ? byId(id) : null); };  // 試し用:いまの回の異変を入れ替える
    loop.info = info;
    return loop;
  };

  // キーボード(WASD・矢印・Shift)とマウス(クリックで視点を固定)とタッチ(左半分=移動、右半分=視点)
  IHEN.attachInput = function (el) {
    const keys = {}; let dx = 0, dy = 0; const touch = { move: null, look: null, mx: 0, mz: 0 };
    addEventListener('keydown', e => { keys[e.code] = true; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => { keys[e.code] = false; });
    // クリックで視点を固定する。固定できない環境(埋め込み・自動の試し)では、ボタンを押したまま動かすと見回せる。失敗してもエラーにしない
    let drag = false;
    el.addEventListener('click', () => { if (el.requestPointerLock && document.pointerLockElement !== el) { try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 固定できない */ } } });
    document.addEventListener('pointerlockerror', e => { e.preventDefault(); });
    el.addEventListener('mousedown', () => { drag = true; }); addEventListener('mouseup', () => { drag = false; });
    addEventListener('mousemove', e => { if (document.pointerLockElement === el || drag) { dx += e.movementX * 0.0023; dy += e.movementY * 0.0023; } });
    const half = () => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
    el.addEventListener('touchstart', e => { for (const t of e.changedTouches) { if (t.clientX < half() && !touch.move) touch.move = { id: t.identifier, x: t.clientX, y: t.clientY }; else if (!touch.look) touch.look = { id: t.identifier, x: t.clientX, y: t.clientY }; } e.preventDefault(); }, { passive: false });
    el.addEventListener('touchmove', e => { for (const t of e.changedTouches) {
      if (touch.move && t.identifier === touch.move.id) { touch.mx = Math.max(-1, Math.min(1, (t.clientX - touch.move.x) / 50)); touch.mz = Math.max(-1, Math.min(1, -(t.clientY - touch.move.y) / 50)); }
      if (touch.look && t.identifier === touch.look.id) { dx += (t.clientX - touch.look.x) * 0.006; dy += (t.clientY - touch.look.y) * 0.006; touch.look.x = t.clientX; touch.look.y = t.clientY; } } e.preventDefault(); }, { passive: false });
    const end = e => { for (const t of e.changedTouches) { if (touch.move && t.identifier === touch.move.id) { touch.move = null; touch.mx = touch.mz = 0; } if (touch.look && t.identifier === touch.look.id) touch.look = null; } };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    return function read() {
      const k = keys, inp = {
        mz: (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + touch.mz,
        mx: (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + touch.mx,
        dx: dx + ((k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0)) * 0.035, dy, run: !!(k.ShiftLeft || k.ShiftRight)
      };
      dx = dy = 0; return inp;
    };
  };

  // 足音と環境の音(音のファイルは使わず、その場で作る)。最初のクリックやキーのあとに start() を呼ぶ
  IHEN.createAudio = function () {
    let ac = null, noise = null, master = null;
    function start() {
      if (ac) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ac = new AC(); master = ac.createGain(); master.gain.value = 0.6; master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // 蛍光灯のうなり
      for (const [f, g] of [[100, 0.012], [200, 0.006], [300, 0.003]]) { const os = ac.createOscillator(), gn = ac.createGain(); os.frequency.value = f; os.type = 'sawtooth'; gn.gain.value = g; os.connect(gn).connect(master); os.start(); }
    }
    function burst(freq, q, vol, dur, type) {
      if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
      s.buffer = noise; s.playbackRate.value = 0.8 + Math.random() * 0.4; f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5, dur + 0.05);
    }
    function tone(freq, vol, dur, type) { if (!ac) return; const os = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; os.type = type || 'sine'; os.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); os.connect(g).connect(master); os.start(t); os.stop(t + dur + 0.05); }
    return {
      start,
      step(run) { burst(170, 1.2, run ? 0.5 : 0.34, 0.09, 'lowpass'); burst(2600 + Math.random() * 900, 2.5, 0.07, 0.05); },   // かかとの低い音+濡れた床の高い音
      correct() { tone(880, 0.12, 0.5); tone(1320, 0.07, 0.7); },
      miss() { tone(55, 0.5, 1.4, 'sawtooth'); burst(300, 0.7, 0.3, 0.9, 'lowpass'); },
      clear() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12, 1.2), i * 140)); }
    };
  };
})();
