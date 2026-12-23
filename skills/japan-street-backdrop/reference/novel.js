// novel.js — ノベルゲームの会話の窓(文字送り)と、3D の背景をゆっくり動かすカメラ(構図の切り替え・暗転)。
// 3D のライブラリには頼らない(camera は position / lookAt / fov / updateProjectionMatrix を持つもの。three.js の PerspectiveCamera など)。
// 使い方:
//   const novel = JSB.createNovel(document.getElementById('stage'), camera, { shots: street.shots });
//   novel.cut('crossing');                 // 構図をすぐ切り替える
//   novel.cut('platform', { fade: 0.5, onDone: () => novel.say('ユイ', '着いた。') });  // 暗転をはさんで切り替え、明るくなってから台詞
//   novel.fading                           // 暗転のあいだ true。novel.skip() は文字を全部出す
//   novel.say('ユイ', '……もう、こんな時間か。');   // 会話の窓に 1 行。文字が 1 字ずつ出る
//   novel.update(1 / 60);                  // 毎フレーム呼ぶ
(function (root) {
  'use strict';
  const JSB = root.JSB = root.JSB || {};
  const CSS = `
  .jsb-novel{position:absolute;left:0;right:0;bottom:0;height:21%;box-sizing:border-box;padding:3.2% 19% 0 21%;
    background:linear-gradient(180deg,rgba(8,12,30,0),rgba(8,12,30,.7) 30%,rgba(6,9,24,.9));
    color:#f6f3ea;font-family:"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif;font-size:27px;line-height:1.7;letter-spacing:.07em;opacity:0;pointer-events:none;text-shadow:0 1px 4px rgba(0,0,0,.8)}
  .jsb-novel:before{content:"";position:absolute;left:21%;right:19%;top:21%;height:1px;background:linear-gradient(90deg,rgba(240,164,90,.9),rgba(240,164,90,.25) 60%,rgba(240,164,90,0))}
  .jsb-name{position:absolute;left:7.5%;top:17%;width:11%;box-sizing:border-box;padding:7px 0 15px;text-align:center;border-radius:3px;background:#f4f1e6;color:#1b1d22;font-family:"Hiragino Sans","Yu Gothic",sans-serif;font-weight:700;font-size:23px;letter-spacing:.2em;text-indent:.2em;text-shadow:none;box-shadow:0 4px 14px rgba(0,0,0,.45)}
  .jsb-name:after{content:"";position:absolute;left:0;right:0;bottom:5px;height:6px;background:linear-gradient(90deg,#16787a 0 42%,#e8a23a 42% 58%,#16787a 58%)}
  .jsb-next{position:absolute;right:16%;bottom:16%;font-size:15px;color:#ffcf8a;opacity:0}
  .jsb-next.on{opacity:1}
  .jsb-fade{position:absolute;inset:0;background:#05060c;opacity:0;pointer-events:none}`;

  JSB.createNovel = function (stage, camera, opt) {
    opt = Object.assign({ shots: {}, sway: 1, charsPerSec: 22, moveSec: 14 }, opt || {});
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const fadeEl = document.createElement('div'); fadeEl.className = 'jsb-fade'; stage.appendChild(fadeEl);
    const win = document.createElement('div'); win.className = 'jsb-novel'; win.innerHTML = '<div class="jsb-name"></div><div class="jsb-text"></div><div class="jsb-next">▼</div>'; stage.appendChild(win);
    const nameEl = win.querySelector('.jsb-name'), textEl = win.querySelector('.jsb-text'), nextEl = win.querySelector('.jsb-next');
    let shot = null, shotName = '', shotT = 0, time = 0, pending = null, pendingDone = null, fadeT = 0, fadeDur = 0, fade = 0, text = '', shown = 0, winA = 0, winOn = false, shake = 0;
    const ease = x => { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 2.4); };
    function apply(name) { shot = opt.shots[name]; shotName = name; shotT = 0; if (shot && shot.fov) { camera.fov = shot.fov; camera.updateProjectionMatrix(); } }
    function cut(name, o) { o = o || {}; if (!opt.shots[name]) return false; if (o.fade) { pending = name; pendingDone = o.onDone || null; fadeDur = o.fade; fadeT = 0; } else { apply(name); if (o.onDone) o.onDone(); } return true; }
    function say(name, t) { text = t || ''; shown = 0; nameEl.textContent = name || ''; nameEl.style.display = name ? '' : 'none'; textEl.textContent = ''; winOn = !!text; nextEl.classList.remove('on'); }
    function hide() { winOn = false; }
    function skip() { shown = text.length; textEl.textContent = text; if (winOn && text) nextEl.classList.add('on'); }
    function update(dt) {
      time += dt; shotT += dt;
      // 暗転:半分で構図を入れ替える
      if (pending) { fadeT += dt; const h = fadeDur; fade = fadeT < h ? fadeT / h : Math.max(0, 1 - (fadeT - h) / h); if (fadeT >= h && shotName !== pending) apply(pending); if (fadeT >= h * 2) { pending = null; fade = 0; const cb = pendingDone; pendingDone = null; if (cb) cb(); } }
      fadeEl.style.opacity = fade.toFixed(3);
      // 会話の窓
      winA += ((winOn ? 1 : 0) - winA) * Math.min(1, dt * 9); win.style.opacity = winA.toFixed(3); win.style.transform = 'translateY(' + ((1 - winA) * 10).toFixed(1) + 'px)';
      if (winOn && shown < text.length) { shown = Math.min(text.length, shown + dt * opt.charsPerSec); textEl.textContent = text.slice(0, Math.floor(shown)); if (shown >= text.length) nextEl.classList.add('on'); }
      if (nextEl.classList.contains('on')) nextEl.style.transform = 'translateY(' + (Math.sin(time * 5) * 3).toFixed(1) + 'px)';
      // 背景のカメラ:構図の位置から、ゆっくり寄りながら、手持ちのようにわずかにゆれる
      if (shot) { const k = ease(shotT / (shot.sec || opt.moveSec)), mv = shot.move || [0, 0, 0], s = opt.sway * (shot.sway === undefined ? 1 : shot.sway);
        shake *= Math.pow(0.02, dt);
        const sx = (Math.sin(time * 0.43) * 0.03 + Math.sin(time * 0.91 + 1.3) * 0.012) * s + Math.sin(time * 37) * shake * 0.02, sy = (Math.sin(time * 0.37 + 2.1) * 0.02 + Math.sin(time * 1.13) * 0.008) * s + Math.sin(time * 43 + 1) * shake * 0.025;
        camera.position.set(shot.pos[0] + mv[0] * k + sx, shot.pos[1] + mv[1] * k + sy, shot.pos[2] + mv[2] * k);
        camera.lookAt(shot.look[0] + mv[0] * k * 0.5 + sx * 2, shot.look[1] + sy * 2, shot.look[2] + mv[2] * k * 0.5); }
    }
    return { cut, say, hide, skip, update, addShake: a => { shake = Math.min(1, shake + a); }, get shot() { return shotName; }, get typing() { return winOn && shown < text.length; }, get fade() { return fade; }, get fading() { return pending !== null; }, el: win };
  };
})(typeof window !== 'undefined' ? window : globalThis);
