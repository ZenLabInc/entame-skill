// 1 画面ずつ 8 秒動かして重さを測る(この PC の Chrome での値。OBS の中の値ではない)
// 使い方: node load.mjs [--theme yoi | --theme all]
import { openChrome, sleep } from './chrome.mjs'; import { readdirSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), '../overlay'), i = process.argv.indexOf('--theme'), all = readdirSync(join(dir, 'themes')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)), themes = i < 0 ? [''] : process.argv[i + 1] === 'all' ? all : [process.argv[i + 1]], SEC = 8;
console.log('画面               主スレッド   配置の計算  コマの間隔(中央 / 95%)  Chrome 全体の CPU(1 コア = 100%)');
for (const th of themes) for (const s of ['start', 'backdrop', 'talk', 'game', 'alerts', 'stinger']) {
  const b = await openChrome();
  try {
    const p = await b.page(); await p.go(pathToFileURL(join(dir, s + '.html')) + (th ? '?theme=' + th : '')); await p.s('Performance.enable'); await sleep(1500);
    const met = async () => Object.fromEntries((await p.s('Performance.getMetrics')).metrics.map(m => [m.name, m.value])), cpu = async () => (await b.send('SystemInfo.getProcessInfo')).processInfo.reduce((a, x) => a + x.cpuTime, 0);
    if (s === 'alerts') await p.run('for(let i=0;i<3;i++)StreamOverlay.alert(StreamOverlay.SAMPLES[1]);0'); if (s === 'stinger') await p.run('StreamOverlay.stinger();setInterval(()=>StreamOverlay.stinger(),2000);0');
    const m0 = await met(), c0 = await cpu(), t0 = performance.now(); await sleep(SEC * 1000); const m1 = await met(), c1 = await cpu(), dt = (performance.now() - t0) / 1000;
    const f = await p.run('new Promise(r=>{const d=[];let l=performance.now();const k=()=>{const n=performance.now();d.push(n-l);l=n;d.length<150?requestAnimationFrame(k):r(d.slice(5).sort((a,b)=>a-b))};requestAnimationFrame(k)})');
    console.log(`${((th || 'config') + '-' + s).padEnd(16)} ${((m1.TaskDuration - m0.TaskDuration) / dt * 100).toFixed(2).padStart(7)}%  ${String(m1.LayoutCount - m0.LayoutCount).padStart(6)} 回  ${f[f.length >> 1].toFixed(1).padStart(8)} / ${f[f.length * .95 | 0].toFixed(1)} ms  ${((c1 - c0) / dt * 100).toFixed(1).padStart(12)}%`);
  } finally { await b.close(); }
}
