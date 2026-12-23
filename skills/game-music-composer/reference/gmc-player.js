/*! game-music-composer player (browser, WebAudio) — MIT License — needs gmc.js loaded first
 *  ゲームに入れる側の部品:切れ目なしのループ、層の増減、場面の切り替え、音量、最初の操作の後に鳴らす決まり、効果音。
 *
 *  var player = GMC.createPlayer({ songs: GMC_SONGS });      // 最初のタップ・キーで自動的に音が出せる状態になる
 *  player.play('town');                 // まだ操作がなければ覚えておき、最初の操作の直後に鳴らす
 *  player.setIntensity(1, 1.5);         // 0=静か(層 0 だけ)〜1=全部。1.5 秒かけて変える
 *  player.play('battle', { fade: 0.4, at: 'bar' });   // 次の小節の頭で切り替える
 *  player.sfx('coin');  player.jingle('levelup');     // jingle は鳴っている間 BGM を下げる
 */
(function (root) {
  'use strict';
  var GMC = root.GMC;
  if (!GMC) throw new Error('gmc-player.js: load gmc.js first');

  GMC.createPlayer = function (opt) {
    opt = opt || {};
    var songs = {}, ctx = null, master, bgmGain, sfxGain, limiter, clip, out, analyser = null, unlocked = false, pending = null, token = 0;
    var vol = { master: 0.8, bgm: 0.8, sfx: 0.9 }, muted = false, cache = new Map(), cacheMax = opt.cacheSize || 3, sfxBuf = {}, cur = null;
    var style = opt.style || null, intensity = opt.intensity === undefined ? 1 : opt.intensity, layerGain = [1, 1, 1], listeners = {}, userPaused = false, disposed = false;
    (opt.songs || root.GMC_SONGS || []).forEach(function (s) { songs[s.id] = s; });
    if (opt.volume) Object.keys(opt.volume).forEach(function (k) { vol[k] = opt.volume[k]; });
    if (opt.storageKey) try { var sv = JSON.parse(root.localStorage.getItem(opt.storageKey) || 'null'); if (sv) { vol = Object.assign(vol, sv.vol || {}); muted = !!sv.muted; } } catch (e) { /* 保存できない環境では既定のまま */ }
    layerGain = gainsFor(intensity);

    function emit(name, data) { (listeners[name] || []).forEach(function (f) { try { f(data); } catch (e) { if (root.console) root.console.error(e); } }); }
    function gainsFor(x) { function c(v) { return v < 0 ? 0 : v > 1 ? 1 : v; } return [1, c((x - 0.15) / 0.3), c((x - 0.6) / 0.3)]; }
    function ensure() {
      if (ctx) return ctx;
      var AC = root.AudioContext || root.webkitAudioContext; if (!AC) throw new Error('WebAudio is not available');
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain(); bgmGain = ctx.createGain(); sfxGain = ctx.createGain(); limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.003; limiter.release.value = 0.12;   // 効果音が重なっても割れないための安全弁
      clip = ctx.createWaveShaper();   // 0.8 までは何もしない。それを超えた分だけ丸めて、必ず ±1 の中に収める
      var cv = new Float32Array(2049); for (var ci = 0; ci < 2049; ci++) { var cx = (ci - 1024) / 1024 * 2, ca = Math.abs(cx); cv[ci] = (cx < 0 ? -1 : 1) * (ca <= 0.8 ? ca : 0.8 + 0.2 * Math.tanh((ca - 0.8) / 0.2)); }
      clip.curve = cv; var pre = ctx.createGain(); pre.gain.value = 0.5; var post = ctx.createGain(); post.gain.value = 1;   // 曲線の入力は ±1 までなので、半分にして入れる(曲線は ±2 の幅で作ってある)
      bgmGain.connect(master); sfxGain.connect(master); master.connect(limiter); limiter.connect(pre); pre.connect(clip); clip.connect(post); post.connect(ctx.destination); out = post;
      applyVol(0);
      return ctx;
    }
    function applyVol(sec) {
      if (!ctx) return; var t = ctx.currentTime, tc = Math.max(0.005, (sec || 0.03) / 3);
      master.gain.setTargetAtTime(muted ? 0 : vol.master, t, tc); bgmGain.gain.setTargetAtTime(vol.bgm, t, tc); sfxGain.gain.setTargetAtTime(vol.sfx, t, tc);
      if (opt.storageKey) try { root.localStorage.setItem(opt.storageKey, JSON.stringify({ vol: vol, muted: muted })); } catch (e) { /* ignore */ }
    }
    // 最初の操作の後に鳴らす決まり:ブラウザは、利用者が操作する前の音を止める。最初のタップ・キーで resume する
    function unlock() {
      if (disposed) return; ensure();
      if (ctx.state === 'suspended' && !userPaused) ctx.resume();
      if (!unlocked) { unlocked = true; emit('unlock'); if (pending) { var p = pending; pending = null; play(p.id, p.opt); } }
    }
    function onFirst() { unlock(); if (unlocked) ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { root.removeEventListener(ev, onFirst, true); }); }
    if (opt.autoUnlock !== false && root.addEventListener) ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { root.addEventListener(ev, onFirst, true); });
    function onVis() { if (!ctx || !unlocked || userPaused) return; if (root.document.hidden) ctx.suspend(); else ctx.resume(); }
    if (opt.pauseOnHide !== false && root.document) root.document.addEventListener('visibilitychange', onVis);

    function render(id, st) {
      var song = songs[id]; if (!song) return Promise.reject(new Error('GMC: unknown song "' + id + '"'));
      var key = id + '|' + st, hit = cache.get(key);
      if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
      ensure();
      var p = GMC.renderSongAsync(song, { style: st, sampleRate: opt.sampleRate || ctx.sampleRate, lufs: opt.lufs }, function (x) { emit('progress', { id: id, style: st, progress: x }); }).then(function (res) {
        var bufs = res.stems.map(function (s) { if (!s.used) return null; var b = ctx.createBuffer(2, res.length, res.sampleRate); b.getChannelData(0).set(s.L); b.getChannelData(1).set(s.R); return b; });
        var c = GMC.compile(song), sr = res.sampleRate;
        emit('progress', { id: id, style: st, progress: 1 });
        return { id: id, style: st, song: song, buffers: bufs, sr: sr, length: res.length, loopStart: res.loopStart / sr, loopEnd: res.loopEnd / sr, introSec: res.introSamples / sr, loopSec: res.loopSamples / sr, spt: res.secPerTick, introTicks: res.introTicks, loopTicks: res.loopTicks, barTicks: c.barTicks, bpm: res.bpm, lufs: res.lufs, peakDb: res.peakDb };
      });
      cache.set(key, p); p.catch(function () { cache.delete(key); });
      while (cache.size > cacheMax) cache.delete(cache.keys().next().value);
      return p;
    }
    function bufTime(e, tick) { return tick < e.introTicks ? tick * e.spt : e.loopStart + (tick - e.introTicks) * e.spt; }
    function posOf(c, at) {
      var e = c.entry, t = (at === undefined ? ctx.currentTime : at) - c.startTime + c.offset, loops = 0;
      if (t < 0) t = 0;
      if (t >= e.loopEnd) { var ll = e.loopEnd - e.loopStart; loops = Math.floor((t - e.loopStart) / ll); t = e.loopStart + (t - e.loopStart) % ll; }
      var tick = t < e.introSec ? t / e.spt : e.introTicks + ((t - e.introSec) % e.loopSec) / e.spt;
      return { sec: t, tick: tick, bar: Math.floor(tick / e.barTicks), beat: (tick % e.barTicks) / GMC.TPQ, loops: loops, intro: t < e.introSec };
    }
    function stopCur(fade, when) {
      if (!cur) return; var c = cur; cur = null;
      var t = Math.max(ctx.currentTime, when || 0);
      c.out.gain.cancelScheduledValues(t); c.out.gain.setValueAtTime(c.out.gain.value, t); c.out.gain.linearRampToValueAtTime(0, t + Math.max(0.01, fade));
      c.sources.forEach(function (s) { if (s) try { s.stop(t + Math.max(0.01, fade) + 0.05); } catch (e) { /* already stopped */ } });
    }
    function start(e, o) {
      var fade = o.fade === undefined ? 0.5 : o.fade, when = ctx.currentTime + 0.06, offset = o.offset || 0;
      if (o.at === 'bar' && cur) { var p = posOf(cur), rest = (cur.entry.barTicks - (p.tick % cur.entry.barTicks)) * cur.entry.spt; when = ctx.currentTime + Math.max(0.06, rest); }
      if (o.keepPosition && cur) offset = bufTime(e, posOf(cur, when).tick);
      stopCur(fade, when);
      var out = ctx.createGain(); out.gain.setValueAtTime(o.fadeIn ? 0 : 1, when); if (o.fadeIn) out.gain.linearRampToValueAtTime(1, when + o.fadeIn); out.connect(bgmGain);
      var gains = [], sources = e.buffers.map(function (b, k) {
        var g = ctx.createGain(); g.gain.value = layerGain[k]; g.connect(out); gains.push(g); if (!b) return null;
        var s = ctx.createBufferSource(); s.buffer = b; s.loop = o.loop !== false; s.loopStart = e.loopStart; s.loopEnd = e.loopEnd; s.connect(g); s.start(when, offset); return s;
      });
      cur = { entry: e, sources: sources, gains: gains, out: out, startTime: when, offset: offset };
      emit('start', { id: e.id, style: e.style, when: when });
    }
    function play(id, o) {
      o = o || {};
      if (!unlocked) { pending = { id: id, opt: o }; return Promise.resolve(false); }
      var st = o.style || style || (songs[id] && songs[id].style) || '8bit', my = ++token;
      return render(id, st).then(function (e) { if (my !== token || disposed) return false; if (o.fade === undefined && !cur) o = Object.assign({ fade: 0.05 }, o); start(e, o); return true; });
    }
    function setLayerGains(g, sec) {
      layerGain = g.slice();
      if (cur) cur.gains.forEach(function (n, k) { var t = ctx.currentTime; n.gain.cancelScheduledValues(t); n.gain.setValueAtTime(n.gain.value, t); n.gain.linearRampToValueAtTime(g[k], t + Math.max(0.02, sec === undefined ? 0.8 : sec)); });
    }
    function sfx(name, o) {
      o = o || {};
      if (!unlocked || !ctx) return null;
      var b = sfxBuf[name];
      if (!b) { var d = GMC.renderSfx(name, { sampleRate: ctx.sampleRate }); b = sfxBuf[name] = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); }
      var s = ctx.createBufferSource(), g = ctx.createGain(), node = g; s.buffer = b; g.gain.value = o.vol === undefined ? 1 : o.vol;
      if (o.pitch) s.playbackRate.value = Math.pow(2, o.pitch / 12);
      if (o.pan && ctx.createStereoPanner) { var pn = ctx.createStereoPanner(); pn.pan.value = o.pan; g.connect(pn); node = pn; }
      s.connect(g); node.connect(sfxGain); s.start(ctx.currentTime + (o.delay || 0));
      return { duration: b.duration / s.playbackRate.value, stop: function () { try { s.stop(); } catch (e) { /* ignore */ } } };
    }

    var api = {
      unlock: unlock,
      get unlocked() { return unlocked; },
      get context() { return ctx; },
      addSong: function (s) { songs[s.id] = s; cache.forEach(function (_, k) { if (k.indexOf(s.id + '|') === 0) cache.delete(k); }); },
      songs: function () { return Object.keys(songs).map(function (k) { return songs[k]; }); },
      prerender: function (id, st) { return render(id, st || style || songs[id].style || '8bit').then(function () { return true; }); },
      play: play,
      stop: function (o) { token++; pending = null; if (cur) { stopCur(o && o.fade !== undefined ? o.fade : 0.5); emit('stop'); } },
      pause: function () { userPaused = true; if (ctx) ctx.suspend(); },
      resume: function () { userPaused = false; if (ctx && unlocked) ctx.resume(); },
      // 音の作りを替える。鳴っている曲は、同じ小節・同じ拍の位置から替わる
      setStyle: function (st, o) { style = st; if (!cur) return Promise.resolve(false); return play(cur.entry.id, Object.assign({ style: st, keepPosition: true, fade: 0.3, fadeIn: 0.3 }, o || {})); },
      getStyle: function () { return cur ? cur.entry.style : style; },
      // 層:0=土台(旋律・和音・低音) 1=太鼓と対旋律 2=追い込み。intensity 0〜1 で順に増える
      setIntensity: function (x, sec) { intensity = Math.max(0, Math.min(1, x)); setLayerGains(gainsFor(intensity), sec); },
      getIntensity: function () { return intensity; },
      setLayer: function (k, on, sec) { var g = layerGain.slice(); g[k] = on === true ? 1 : on === false ? 0 : +on; setLayerGains(g, sec === undefined ? 0.4 : sec); },
      getLayers: function () { return layerGain.slice(); },
      setVolume: function (kind, v, sec) { vol[kind] = Math.max(0, Math.min(1, v)); applyVol(sec); },
      getVolume: function (kind) { return vol[kind]; },
      mute: function (m) { muted = m === undefined ? !muted : !!m; applyVol(0.05); return muted; },
      get muted() { return muted; },
      sfx: sfx,
      preloadSfx: function () { if (!ctx) return; Object.keys(GMC.SFX).forEach(function (k) { if (!sfxBuf[k]) { var d = GMC.renderSfx(k, { sampleRate: ctx.sampleRate }); sfxBuf[k] = ctx.createBuffer(1, d.length, ctx.sampleRate); sfxBuf[k].getChannelData(0).set(d); } }); },
      // 短い曲(レベルアップなど)を鳴らす間、BGM を下げて、終わったら戻す
      jingle: function (name, o) {
        o = o || {}; var h = sfx(name, o); if (!h) return null;
        var t = ctx.currentTime, d = o.duck === undefined ? 0.3 : o.duck;
        bgmGain.gain.cancelScheduledValues(t); bgmGain.gain.setTargetAtTime(vol.bgm * d, t, 0.03); bgmGain.gain.setTargetAtTime(vol.bgm, t + h.duration, 0.15);
        return h;
      },
      position: function () { return cur && ctx ? Object.assign({ id: cur.entry.id, style: cur.entry.style, bpm: cur.entry.bpm }, posOf(cur)) : null; },
      current: function () { return cur ? cur.entry : null; },
      analyser: function () { if (!analyser) { ensure(); analyser = ctx.createAnalyser(); analyser.fftSize = 2048; out.connect(analyser); } return analyser; },
      on: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); return api; },
      dispose: function () { disposed = true; token++; if (cur) stopCur(0.02); if (root.document) root.document.removeEventListener('visibilitychange', onVis); ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { root.removeEventListener(ev, onFirst, true); }); if (ctx) ctx.close(); cache.clear(); }
    };
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
