// 描画の土台:話(buildManga の戻り値)を受け取り、時刻 t の 1 コマを描く。書き出し(render.mjs)と再生(player.html)の両方が使う。
import { seg, rng } from './util.js';

export class Stage {
  constructor(canvas, ep) {
    this.canvas = canvas;
    this.W = canvas.width = ep.width || 1920;
    this.H = canvas.height = ep.height || 1080;
    this.ctx = canvas.getContext('2d');
    this.ep = ep;
    this.images = {};
    this.missing = [];
  }

  /** ep.assets(名前 → URL)の画像をすべて読み込む。まだない絵は灰色の仮画像で描く(コマ割りと吹き出しを先に確かめられる) */
  async load() {
    await Promise.all(Object.entries(this.ep.assets || {}).map(([name, url]) => new Promise(ok => {
      const im = new Image();
      im.onload = () => { this.images[name] = im; ok(); };
      im.onerror = () => { this.missing.push(name); this.images[name] = this.placeholder(name); ok(); };
      im.src = url;
    })));
  }

  placeholder(name) {
    const c = document.createElement('canvas'); c.width = 1216; c.height = 832;
    const x = c.getContext('2d'); x.fillStyle = '#64748b'; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = '#94a3b8'; x.lineWidth = 6; x.strokeRect(3, 3, c.width - 6, c.height - 6);
    x.beginPath(); x.moveTo(0, 0); x.lineTo(c.width, c.height); x.moveTo(c.width, 0); x.lineTo(0, c.height); x.stroke();
    x.fillStyle = '#f1f5f9'; x.font = '48px sans-serif'; x.textAlign = 'center'; x.fillText(name, c.width / 2, c.height / 2);
    return c;
  }

  render(t) {
    const { ctx, W, H, ep } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    const a = ep.shake ? ep.shake(t) : 0;      // 画面の揺れ(1/24 秒ごとに向きを変える)
    if (a) { const r = rng(Math.floor(t * 24) + 3); ctx.translate((r() - 0.5) * 2 * a, (r() - 0.5) * 2 * a); }
    const cut = (ep.cuts || []).find(c => t >= c.start && t < c.end) || ep.cuts[ep.cuts.length - 1];
    if (cut) cut.draw(this, t, seg(t, cut.start, cut.end));
    ctx.restore();
    const fade = Math.max(1 - seg(t, 0, ep.fadeIn ?? 0.25), seg(t, ep.duration - (ep.fadeOut ?? 0.5), ep.duration));
    if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
  }
}
