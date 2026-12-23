// 全部の画面を 1920x1080 で開き、エラー・透明・はみ出し・文字の読みやすさ(実際の地の色とのコントラスト)を調べて PNG に撮る
// 使い方: node shots.mjs [保存先] [--theme yoi,kissa | --theme all](省くと config.js の型だけ)
import { openChrome, alphaOf, sleep } from './chrome.mjs';
import { createRequire } from 'node:module';
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '../overlay'), a = process.argv.slice(2), ti = a.indexOf('--theme');
const all = readdirSync(join(dir, 'themes')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)), out = resolve(a[0] && a[0] !== '--theme' ? a[0] : 'overlay-shots');
const themes = ti < 0 ? [''] : a[ti + 1] === 'all' ? all : a[ti + 1].split(','); mkdirSync(out, { recursive: true });
const { contrast } = createRequire(import.meta.url)('../overlay/core/shared.js'), hx = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
const LIST = [['start'], ['break'], ['end'], ['backdrop'], ['talk'], ['game'], ['game', 'full'], ['alerts'], ['stinger']];
const b = await openChrome(); let bad = 0;
try {
  for (const th of themes) for (const [s, layout] of LIST) {
    const p = await b.page(), q = new URLSearchParams(); if (th) q.set('theme', th); if (layout) q.set('layout', layout);
    await p.go(`${pathToFileURL(join(dir, s + '.html'))}?${q}`); let note = '';
    if (s === 'alerts') { const e = alphaOf(await p.shot()); if (e.clear !== 1) { bad++; note += ' ×通知のない時に透明でない'; } await p.run('StreamOverlay.alert(StreamOverlay.SAMPLES[1])'); await sleep(1000); }
    else if (s === 'stinger') { for (const [ms, want] of [[0, 'clear'], [800, 'solid'], [1600, 'clear']]) { await p.run(`StreamOverlay.stingerSeek(${ms})`); const e = alphaOf(await p.shot()); if (e[want] < 1) { bad++; note += ` ×${ms}ms で${want === 'solid' ? '隠しきれていない' : '残っている'}(${(e[want] * 100).toFixed(2)}%)`; } } await p.run('StreamOverlay.stingerSeek(520)'); }
    else await sleep(700);
    const png = await p.shot(), al = alphaOf(png);
    if ((s === 'talk' || s === 'game') && al.at(960, 300) !== 0) { bad++; note += ' ×真ん中が透明でない'; }
    // 枠からはみ出している文字
    const over = await p.run(`[...document.querySelectorAll('.panel,.nameplate,.card,.title,.ticker')].filter(e=>e.scrollHeight>e.clientHeight+3||e.scrollWidth>e.clientWidth+3).map(e=>e.className+' '+e.scrollWidth+'x'+e.scrollHeight+'>'+e.clientWidth+'x'+e.clientHeight)`);
    if (over.length) { bad++; note += ' ×はみ出し ' + over.join(' / '); } if (p.errors.length) { bad++; note += ' ×エラー ' + p.errors.join(' / '); }
    // 文字だけ隠して撮り直し、文字のあった場所の地の色と比べる。下から 5% の値が基準(大きい字 3、小さい字 4.5)未満なら知らせる
    let low = '';
    if (s !== 'stinger' && s !== 'backdrop') {
      if (s === 'alerts') await p.run('document.getAnimations().forEach(a=>a.pause());0');
      const texts = await p.run(`(()=>{const o=[],w=document.createTreeWalker(document.querySelector('.stage'),4);let n;while(n=w.nextNode()){if(!n.data.trim()||n.parentElement.closest('svg'))continue;const e=n.parentElement,c=getComputedStyle(e),r=document.createRange();r.selectNodeContents(n);for(const b of r.getClientRects())if(b.width>4)o.push({t:n.data.trim().slice(0,12),x:b.x,y:b.y+b.height*.15,w:b.width,h:b.height*.7,c:c.color.match(/[\\d.]+/g).slice(0,3).map(Number),s:parseFloat(c.fontSize),b:+c.fontWeight>=600})}return o})()`);
      await p.run(`{const s=document.createElement('style');s.textContent='.stage :not(svg, svg *){color:transparent!important;text-shadow:none!important}.props{visibility:hidden}';document.head.appendChild(s)};0`); const bg = alphaOf(await p.shot()); let min = 99;
      for (const t of texts) { const v = []; for (let y = t.y; y < t.y + t.h; y += 3) for (let x = t.x; x < t.x + t.w; x += 4) if (x >= 0 && y >= 0 && x < 1920 && y < 1080 && bg.at(x | 0, y | 0) === 255) v.push(contrast(hx(t.c), hx(bg.rgb(x | 0, y | 0)))); if (!v.length) continue; v.sort((a, b) => a - b); const q = v[v.length * .05 | 0], need = t.s >= 32 || (t.s >= 25 && t.b) ? 3 : 4.5; if (q < min) { min = q; low = `最小のコントラスト ${q.toFixed(1)}「${t.t}」`; } if (q < need) { bad++; note += ` ×読みにくい「${t.t}」${q.toFixed(1)}`; } }
    }
    const name = `${th || 'config'}-${s}${layout ? '-' + layout : ''}.png`; writeFileSync(join(out, name), png); await p.close();
    console.log(`${name.padEnd(26)} 透明 ${(al.clear * 100).toFixed(1).padStart(5)}%  エラー ${p.errors.length}  ${low}${note}`);
  }
} finally { await b.close(); }
console.log(bad ? `\n直す所 ${bad} / ${bad} problem(s)` : '\n問題なし / all good', '→', out); process.exitCode = bad ? 1 : 0;
