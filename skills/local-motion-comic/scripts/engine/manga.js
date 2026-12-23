// 動く漫画の描き方:コマ割り・縦書きの吹き出し・描き文字・集中線を、データ(build/timeline.json)から描く。
// 絵(1 コマ = 1 枚)に文字は入れない。文字はすべてここで描く。
// 横 1920×1080。1 画面 = 1 ページ(1〜4 コマ)。読む順は右上から左下。いま読むコマにカメラが寄り、読み終えたコマは少し暗くなる。
// 決まり:時刻だけで絵が決まるように書く(Math.random は使わない)。
import { clamp, lerp, rng, ease } from './util.js';

const PAPER = '#f7f6f1', INK = '#111318';
const SW = 1920, SH = 1080;      // 画面の大きさ
// 書体(写植の使い分け)。先に書いたものから、その PC にある書体が使われる。どれも無料で手に入るもの(macOS・Windows の標準か、Google Fonts の OFL の書体)
//   台詞 = アンチック体ふう(かなは明朝、漢字はゴシック) / 叫び = いちばん太いゴシック / 語り = 明朝 / 描き文字 = 太い書体を 1 文字ずつ傾けて手描きふうに
const GOTHIC = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", "Meiryo", sans-serif';
const MINCHO = '"Hiragino Mincho ProN", "Noto Serif JP", "Noto Serif CJK JP", "Shippori Mincho", "Yu Mincho", "BIZ UDMincho", "MS Mincho", serif';
const SFX = '"Dela Gothic One", "Potta One", "Hiragino Sans", "Hiragino Kaku Gothic StdN", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", "Meiryo", sans-serif';
const FONT = GOTHIC;
const KANA = /^[ぁ-ゖァ-ヺー〜…‥、。!?!?]+$/;
/** 1 文字の書体。face: antique(台詞)/ shout(叫び)/ mincho(語り)/ gothic */
function fontOf(ch, face, size) {
  if (face === 'shout') return `900 ${size}px ${GOTHIC}`;
  if (face === 'mincho') return `600 ${size}px ${MINCHO}`;
  if (face === 'antique') return KANA.test(ch) ? `600 ${size * 1.04}px ${MINCHO}` : `600 ${size}px ${GOTHIC}`;
  return `700 ${size}px ${GOTHIC}`;
}

// ---- コマ割りの型。値は [x0, y0, x1, y1](ページの中の割合)と、境目の傾き。並びは読む順(右上 → 左下)
const S = 0.022;   // 斜めの境目のずれ
const LAYOUTS = {
  '1': { bleed: true, slots: [[0, 0, 1, 1]] },                       // 画面いっぱいの 1 コマ(枠なし。決め・状況)
  '1f': { slots: [[0, 0, 1, 1]] },                                    // 枠つきの 1 コマ
  '2': { slots: [[0.5, 0, 1, 1, { l: S }], [0, 0, 0.5, 1, { r: S }]] },                      // 左右 2 コマ(境目は斜め)
  '2w': { slots: [[0, 0, 1, 0.5, { b: S }], [0, 0.5, 1, 1, { t: S }]] },                      // 上下 2 コマ
  '3': { slots: [[0.56, 0, 1, 1], [0, 0, 0.56, 0.5, { b: S }], [0, 0.5, 0.56, 1, { t: S }]] },   // 右に縦長、左に 2 段
  '3l': { slots: [[0.44, 0, 1, 0.5, { b: S }], [0.44, 0.5, 1, 1, { t: S }], [0, 0, 0.44, 1]] },  // 右に 2 段、左に縦長(決めを左に)
  '3w': { slots: [[0, 0, 1, 0.52], [0.5, 0.52, 1, 1, { l: S }], [0, 0.52, 0.5, 1, { r: S }]] },  // 上に横長、下に 2 コマ
  '4': { slots: [[0.5, 0, 1, 0.5], [0, 0, 0.5, 0.5], [0.5, 0.5, 1, 1], [0, 0.5, 0.5, 1]] },      // 田の字
};
const DEFAULT_LAYOUT = { 1: '1', 2: '2', 3: '3', 4: '4' };

/** コマの四隅(px)。slant: l/r は縦の辺を、t/b は横の辺を斜めにする */
function quad([x0, y0, x1, y1, sl = {}], area, gutter) {
  const { x, y, w, h } = area, g = gutter / 2;
  const L = x + x0 * w + (x0 > 0 ? g : 0), R = x + x1 * w - (x1 < 1 ? g : 0), T = y + y0 * h + (y0 > 0 ? g : 0), B = y + y1 * h - (y1 < 1 ? g : 0);
  const dl = (sl.l || 0) * w, dr = (sl.r || 0) * w, dt = (sl.t || 0) * h, db = (sl.b || 0) * h;
  // 左の辺は上が右へ・下が左へ、右の辺も同じ向きに傾ける(隣どうしの境目が平行になる)
  const pts = [[L + dl, T - dt], [R + dr, T + dt], [R - dr, B + db], [L - dl, B - db]];
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const bx = Math.min(...xs), by = Math.min(...ys);
  return { pts, x: bx, y: by, w: Math.max(...xs) - bx, h: Math.max(...ys) - by };
}

const path = (ctx, pts) => { ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); };

// ---------------------------------------------------------------- 縦書き
const ROTATE = new Set([...'ー〜~―—…‥()(){}[]「」『』【】〈〉《》=→←-ｰ']);
const SMALL = new Set([...'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ']);
const PUNCT = new Set([...'、。,.']);
const PARTICLE = /^[はがをにでともへやのて]$/, HIRA = /^[ぁ-ゖ]$/, KATA = /^[ァ-ヺー]$/, KANJI = /^[一-龠々]$/;

/** 台詞を縦書きの列に分ける。読点・句点・空白・改行で切り、1 列 rows 文字まで。漫画の作法どおり句読点は描かない。
 *  切る場所を決めたいときは、lines.yaml の show に空白を入れて書く(例:show: "わしは 『ゼロ』しか 言うとらん")。声は text のまま */
export function columns(text, rows = null) {
  const raw = String(text).replace(/[!]/g, '!').replace(/[?]/g, '?').trim();
  const cells = s => s.match(/[!?]{2,3}|[\s\S]/g) || [];           // 「!?」「!!」は 1 文字ぶんに横並びで入れる
  // 空白・改行は「ここで必ず列を変える」(show で書いた切り方)。読点・句点は「切ってよい所」
  const groups = raw.split(/[\s\n]+/).filter(Boolean).map(g => g.split(/[、。]+/).filter(Boolean).map(cells));
  const n = groups.flat().reduce((a, p) => a + p.length, 0);
  const r = rows || clamp(Math.ceil(Math.sqrt(n * 2.3)), 3, 11);
  const NOSTART = /^[…‥!?ー〜っゃゅょぁぃぅぇぉッャュョ」』)]/;      // 列の頭に来てはいけない文字(前の列の終わりに付ける)
  const cols = [], lim = rows ? rows + 1 : Math.max(r + 2, 9);
  for (const phrases of groups) for (const [pi, p] of phrases.entries()) {
    const last = pi > 0 ? cols[cols.length - 1] : null;      // 空白で分けた先頭の句は、前の列につながない
    // 言いよどみ(「は、はい!」「こ、焦げたーっ!!」)のような 2 文字までの切れ端は、読点を残して次の句と同じ列にする(1 文字だけの列を立てない)
    if (last && last.length <= 2 && last.length + p.length + 1 <= lim) { last.push('、', ...p); continue; }
    const k = p.length <= r + 2 ? 1 : Math.ceil(p.length / r), size = Math.ceil(p.length / k);   // 少しはみ出すだけなら 1 列のまま                            // 長い句は同じくらいの長さの列に割る
    for (let i = 0; i < p.length;) {
      let j = p.length - i <= r + 2 ? p.length : Math.min(i + size, p.length);      // 残りが 1 列に入るなら切らない
      if (j < p.length) {
        // 切る場所は、ことばの切れ目に寄せる(助詞のあと・ひらがなから漢字やカタカナに変わる所)。カタカナ語・熟語の途中では切らない
        let best = null;
        for (let c = Math.max(i + 2, j - 2); c <= Math.min(p.length - 2, j + 2); c++) {
          if (NOSTART.test(p[c])) continue;
          const a = p[c - 1], b = p[c];
          const sc = (PARTICLE.test(a) ? 2 : 0) + (HIRA.test(a) && !HIRA.test(b) ? 1.5 : 0) - (KATA.test(a) && KATA.test(b) ? 4 : 0) - (KANJI.test(a) && KANJI.test(b) ? 2.5 : 0) - Math.abs(c - j) * 0.5;
          if (!best || sc > best.sc) best = { sc, c };
        }
        if (best) j = best.c;
      }
      while (j < p.length && (NOSTART.test(p[j]) || p.length - j === 1)) j++;                     // 禁則と、1 文字だけの列を避ける
      cols.push(p.slice(i, j)); i = j;
    }
  }
  return cols;
}

/** 縦書きの文字を描く。(cx, cy) は文字の塊の中心。戻り値は塊の幅と高さ */
export function tate(ctx, cols, cx, cy, fs, { color = INK, weight = 700, face = null, stroke = null, strokeW = 0, pitchX = 1.3, pitchY = 1.05 } = {}) {
  const px = fs * pitchX, py = fs * pitchY, rows = Math.max(...cols.map(c => c.length), 1);
  const w = cols.length * px, h = rows * py;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  cols.forEach((col, ci) => {
    const x = cx + w / 2 - px * (ci + 0.5);
    col.forEach((ch, ri) => {
      const y = cy - h / 2 + py * (ri + 0.5);
      ctx.save(); ctx.translate(x, y);
      let size = fs;
      if (ch.length > 1) size = fs * (ch.length > 2 ? 0.62 : 0.86);        // !? の横並び
      else if (ROTATE.has(ch)) ctx.rotate(Math.PI / 2);
      else if (SMALL.has(ch)) ctx.translate(fs * 0.1, -fs * 0.1);
      else if (PUNCT.has(ch)) ctx.translate(fs * 0.3, -fs * 0.28);
      ctx.font = face ? fontOf(ch, face, size) : `${weight} ${size}px ${FONT}`;
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = strokeW || fs * 0.18; ctx.strokeText(ch, 0, 0); }
      ctx.fillStyle = color; ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  });
  ctx.restore();
  return { w, h };
}

// ---------------------------------------------------------------- 吹き出し
/** 吹き出しの種類を台詞から決める(lines.yaml の bubble で上書きできる) */
function bubbleKind(say) {
  if (say.bubble) return say.bubble;
  const t = say.text;
  if (/^[((].*[))]$/.test(t)) return 'think';
  if (/[!!]{2}|[!?!?]{2}|[!!]$/.test(t)) return 'shout';
  return 'say';
}

/**
 * 吹き出しを描く。(cx, cy) は中心、tail は しっぽ の先(話者の顔のあたり。なければ null)
 * kind: say(楕円)/ shout(とげ)/ think(もこもこ。心の声)/ whisper(点線)/ narr(四角。語り)
 */
function balloonGeom(text, fs, kind, maxRows = null) {
  const cols = columns(text.replace(/^[((]|[))]$/g, ''), maxRows);
  const rows = Math.max(...cols.map(c => c.length), 1), tw = cols.length * fs * 1.3, th = rows * fs * 1.05;
  let rx = tw * 0.5 * 1.36 + fs * 0.5, ry = th * 0.5 * 1.28 + fs * 0.45;
  if (kind === 'shout') { rx *= 1.12; ry *= 1.1; }
  // 外形の半径(とげ・もこもこ・線の太さまで含めた、ほかの文字と重ならないための大きさ)
  const lw = Math.max(4, fs * 0.11), m = Math.min(rx, ry) * 0.3 + fs * 0.2;
  const [ox, oy] = kind === 'shout' ? [rx * 1.27, ry * 1.27] : kind === 'think' ? [rx * 0.88 + m, ry * 0.88 + m]
    : kind === 'narr' ? [tw / 2 + fs * 0.5, th / 2 + fs * 0.45] : [rx, ry];
  return { cols, tw, th, rx, ry, ox: ox + lw, oy: oy + lw };
}

export function balloon(ctx, text, cx, cy, fs, { kind = 'say', tail = null, k = 1, seed = 1, rows = null, tailMax = 2.2, boxy = false } = {}) {
  const { cols, tw, th, rx, ry } = balloonGeom(text, fs, kind, rows), lw = Math.max(4, fs * 0.11);
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy);
  ctx.lineJoin = 'round';
  const body = () => {
    ctx.beginPath();
    if (kind === 'narr') { ctx.rect(cx - tw / 2 - fs * 0.5, cy - th / 2 - fs * 0.45, tw + fs, th + fs * 0.9); return; }
    if (kind === 'shout') {
      const r = rng(seed * 131 + 7), n = 22;
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2, out = i % 2 ? 1.0 : 1.2 + r() * 0.14;
        const x = cx + Math.cos(a) * rx * out, y = cy + Math.sin(a) * ry * out;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); return;
    }
    if (kind === 'think') {
      const n = 14;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, x = cx + Math.cos(a) * rx * 0.88, y = cy + Math.sin(a) * ry * 0.88; ctx.moveTo(x + rx * 0.26, y); ctx.arc(x, y, Math.min(rx, ry) * 0.3 + fs * 0.2, 0, Math.PI * 2); }
      ctx.moveTo(cx + rx * 0.86, cy); ctx.ellipse(cx, cy, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2); return;
    }
    if (boxy) { ctx.roundRect(cx - rx * 0.9, cy - ry * 0.92, rx * 1.8, ry * 1.84, fs * 0.55); return; }      // 画面の外の声:角の丸い四角(絵の中の人の台詞=楕円と形を変える)
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  };
  const tailPath = () => {
    if (!tail || kind === 'narr') return false;
    const dx = tail[0] - cx, dy = tail[1] - cy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const edge = 1 / Math.hypot(ux / rx, uy / ry);              // 楕円の縁までの距離
    if (d < edge + fs * 0.6) return false;                        // 話者に重なるほど近いときは付けない
    const len = Math.min(d - edge, fs * tailMax), bx = cx + ux * edge * 0.86, by = cy + uy * edge * 0.86, wdt = fs * 0.42;
    if (kind === 'think') {
      ctx.beginPath();
      [[0.45, 0.2], [0.85, 0.12]].forEach(([f, rr]) => { const x = cx + ux * (edge + len * f), y = cy + uy * (edge + len * f); ctx.moveTo(x + fs * rr, y); ctx.arc(x, y, fs * rr, 0, Math.PI * 2); });
      return true;
    }
    ctx.beginPath(); ctx.moveTo(bx - uy * wdt, by + ux * wdt); ctx.lineTo(cx + ux * (edge + len), cy + uy * (edge + len)); ctx.lineTo(bx + uy * wdt, by - ux * wdt); ctx.closePath();
    return true;
  };
  // 先に全部の輪郭を太く引き、あとから白で塗る(しっぽと本体の継ぎ目の線が消える)
  ctx.strokeStyle = INK; ctx.lineWidth = lw * 2;
  if (kind === 'whisper') ctx.setLineDash([fs * 0.35, fs * 0.28]);
  body(); ctx.stroke(); if (tailPath()) ctx.stroke();
  ctx.setLineDash([]); ctx.fillStyle = '#fff';
  body(); ctx.fill(); if (tailPath()) ctx.fill();
  tate(ctx, cols, cx, cy, fs, { face: kind === 'shout' ? 'shout' : kind === 'narr' ? 'mincho' : 'antique' });
  ctx.restore();
  return { rx, ry };
}

/** 描き文字(ドン・ざわ…・シーン)。絵の上に大きく置く。v: true で縦に並べる */
export function kaki(ctx, text, x, y, size, { rot = 0, color = INK, stroke = '#fff', v = false, k = 1, seed = 1 } = {}) {
  // 手描きふう:1 文字ずつ、大きさ・傾き・高さを少しずつ変え、全体を斜めにする。墨の字に白いフチ(その外に細い墨の線)
  const chars = [...text], r = rng(seed * 53 + chars.length * 7), adv = size * 0.9;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot * Math.PI / 180); ctx.scale(k, k); ctx.transform(1, 0, v ? 0 : -0.2, 1, 0, 0);
  ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const glyphs = chars.map((ch, i) => {
    const small = SMALL.has(ch), s = size * (small ? 0.78 : 0.92 + r() * 0.26), a = (r() - 0.5) * 0.22, d = (r() - 0.5) * size * 0.16 + (small ? size * 0.1 : 0);
    const o = (i - (chars.length - 1) / 2) * adv;
    return { ch, s, a, px: v ? d : o, py: v ? o * 1.06 : d };
  });
  for (const pass of [0, 1, 2]) for (const g of glyphs) {
    ctx.save(); ctx.translate(g.px, g.py); ctx.rotate(g.a); ctx.font = `900 ${g.s}px ${SFX}`;
    if (pass === 0) { ctx.strokeStyle = color; ctx.lineWidth = size * 0.3; ctx.strokeText(g.ch, 0, 0); }
    else if (pass === 1) { ctx.strokeStyle = stroke; ctx.lineWidth = size * 0.2; ctx.strokeText(g.ch, 0, 0); }
    else { ctx.fillStyle = color; ctx.fillText(g.ch, 0, 0); }
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 1 コマの中身
const MOVES = {
  still: () => [1, 0, 0], in: (u, a) => [1 + a * u, 0, 0], out: (u, a) => [1 + a * (1 - u), 0, 0],
  left: (u, a) => [1 + a, lerp(a, -a, u) * 0.5, 0], right: (u, a) => [1 + a, lerp(-a, a, u) * 0.5, 0],
  up: (u, a) => [1 + a, 0, lerp(a, -a, u) * 0.5], down: (u, a) => [1 + a, 0, lerp(-a, a, u) * 0.5],
};

/** 画像を枠 q いっぱいに置く(はみ出す分は切る)。at: [fx, fy, zoom] で寄りの中心と倍率 */
function cover(s, name, q, u, { cam = 'in', amount = 0.05, at = null } = {}) {
  const im = s.images[name]; if (!im) throw new Error(`未読み込みの画像: ${name}`);
  const [fx, fy, zoom] = at ? [at[0] ?? 0.5, at[1] ?? 0.5, at[2] ?? 1] : [0.5, 0.5, 1];
  const [z, dx, dy] = (MOVES[cam] || MOVES.in)(clamp(u), amount);
  const sc = Math.max(q.w / im.width, q.h / im.height) * zoom * z, w = im.width * sc, h = im.height * sc;
  // 寄りの中心 (fx, fy) が枠の中心に来るように置き、枠の外に地が見えない範囲に収める
  let x = q.x + q.w / 2 - fx * w + dx * q.w, y = q.y + q.h / 2 - fy * h + dy * q.h;
  x = clamp(x, q.x + q.w - w, q.x); y = clamp(y, q.y + q.h - h, q.y);
  s.ctx.drawImage(im, x, y, w, h);
}

function lines(ctx, q, t, { n = 70, seed = 1, col = INK, alpha = 0.55, inner = 0.34, fx = 0.5, fy = 0.45 } = {}) {
  // 集中線:枠の外から中心へ向かう細い三角。8 コマ/秒で描き替えてちらつかせる
  const r = rng(seed * 977 + Math.floor(t * 8)), cx = q.x + q.w * fx, cy = q.y + q.h * fy, R = Math.hypot(q.w, q.h);
  ctx.save(); ctx.fillStyle = col; ctx.globalAlpha *= alpha;
  for (let i = 0; i < n; i++) {
    const a = (i + r()) / n * Math.PI * 2, wdt = 0.004 + r() * 0.012, r0 = Math.min(q.w, q.h) * (inner + r() * 0.16);
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a - wdt) * R, cy + Math.sin(a - wdt) * R); ctx.lineTo(cx + Math.cos(a + wdt) * R, cy + Math.sin(a + wdt) * R); ctx.fill();
  }
  ctx.restore();
}

function streaks(ctx, q, t, { n = 34, seed = 1, col = '#fff', alpha = 0.5 } = {}) {
  const r = rng(seed * 313 + Math.floor(t * 12));
  ctx.save(); ctx.strokeStyle = col; ctx.globalAlpha *= alpha;
  for (let i = 0; i < n; i++) { const y = q.y + r() * q.h, x = q.x + r() * q.w, len = q.w * (0.15 + r() * 0.5); ctx.lineWidth = 1 + r() * 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke(); }
  ctx.restore();
}

/** 1 コマを枠 q に描く。p はそのコマのデータ、lt はコマが出てからの秒、u は進み 0..1 */
function drawPanel(s, p, q, t, lt, u, { frame = true, vertical = false } = {}) {
  const { ctx } = s, fxs = p.fx || [];
  const has = n => fxs.includes(n);
  ctx.save();
  path(ctx, q.pts); ctx.clip();
  ctx.fillStyle = p.fill || '#1b1e2b'; ctx.fillRect(q.x, q.y, q.w, q.h);
  const filters = [];
  if (has('mono')) filters.push('grayscale(1) contrast(1.25)');
  if (has('impact') && lt < 0.14) filters.push('grayscale(1) contrast(5) brightness(0.9)');
  if (has('memory')) filters.push('sepia(0.55) saturate(0.7) brightness(1.08)');
  if (filters.length) ctx.filter = filters.join(' ');
  const amount = p.amount ?? (has('zoom') ? 0.16 : 0.05);
  if (p.pic) cover(s, p.pic, q, u, { cam: p.cam || 'in', amount, at: p.pic_at });
  else if (p.bg) cover(s, p.bg, q, u, { cam: p.cam || 'in', amount: amount * 0.8, at: p.bg_at });
  for (const c of p.chars || []) {
    const im = s.images[c.img]; if (!im) throw new Error(`未読み込みの画像: ${c.img}`);
    // 立ち絵・表情(抜き画像。胸から上)。h は枠の高さに対する大きさ。縦長・横長の枠でも顔が切れないように幅でも抑える
    let hh = q.h * (c.h || 1.08); let ww = hh * im.width / im.height;
    const maxW = q.w * (c.w || 0.72); if (ww > maxW) { ww = maxW; hh = ww * im.height / im.width; }
    const enter = c.enter ? ease.outCubic(clamp(lt / 0.25)) : 1;
    let cx = q.x + q.w * (c.x ?? 0.5), by = q.y + q.h * (c.bottom ?? 1.02);
    if (c.enter === 'left') cx -= (1 - enter) * q.w * 0.2; if (c.enter === 'right') cx += (1 - enter) * q.w * 0.2; if (c.enter === 'up') by += (1 - enter) * q.h * 0.2;
    if (c.shake) { const r = rng(Math.floor(t * 24) + 17); cx += (r() - 0.5) * 2 * c.shake; by += (r() - 0.5) * 2 * c.shake; }
    ctx.save();
    if (c.dim) ctx.filter = [ctx.filter !== 'none' ? ctx.filter : '', `brightness(${1 - 0.45 * c.dim}) saturate(${1 - 0.3 * c.dim})`].join(' ').trim();
    ctx.translate(cx, by - hh / 2); if (c.flip) ctx.scale(-1, 1);
    ctx.drawImage(im, -ww / 2, -hh / 2, ww, hh); ctx.restore();
  }
  ctx.filter = 'none';
  if (p.tint) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.5; ctx.fillStyle = p.tint; ctx.fillRect(q.x, q.y, q.w, q.h); ctx.restore(); }
  if (has('dark')) { ctx.fillStyle = 'rgba(8,10,24,0.45)'; ctx.fillRect(q.x, q.y, q.w, q.h); }
  if (has('focus') || has('focus-white')) {
    // 集中線の中心と、線を引かない内側の広さ。顔が分かっていれば、顔の真ん中を中心にして、顔に線がかからない広さにする
    let fx = p.focus_at?.[0] ?? 0.5, fy = p.focus_at?.[1] ?? 0.45, inner = 0.34;
    if (!p.focus_at && (p.heads || []).length) {
      const boxes = p.heads.map(f => [...picPoint(p, q, f[0], f[1]).slice(0, 2), ...picPoint(p, q, f[2], f[3]).slice(0, 2)]);
      const cx = boxes.reduce((a, b) => a + (b[0] + b[2]) / 2, 0) / boxes.length, cy = boxes.reduce((a, b) => a + (b[1] + b[3]) / 2, 0) / boxes.length;
      const far = Math.max(...boxes.flatMap(b => [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([x, y]) => Math.hypot(x - cx, y - cy))));
      fx = clamp((cx - q.x) / q.w, 0.2, 0.8); fy = clamp((cy - q.y) / q.h, 0.2, 0.8); inner = clamp(far / Math.min(q.w, q.h) * 0.95, 0.34, 0.75);
    }
    ctx.save();
    if ((p.heads || []).length) {
      ctx.beginPath(); ctx.rect(q.x - 2, q.y - 2, q.w + 4, q.h + 4);
      for (const f of p.heads) { const a = picPoint(p, q, f[0], f[1]), b = picPoint(p, q, f[2], f[3]), w = b[0] - a[0]; ctx.rect(a[0] - w * 0.75, a[1] - w * 0.15, w * 2.5, q.y + q.h - a[1] + w); }
      ctx.clip('evenodd');
    }
    lines(ctx, q, t, { seed: p.n, col: has('focus-white') ? '#fff' : INK, alpha: has('focus-white') ? 0.7 : 0.55, fx, fy, inner });
    ctx.restore();
  }
  if (has('speed')) streaks(ctx, q, t, { seed: p.n });
  if (has('shine')) {
    // 光の演出(決めのコマ):中心から広がる白い光の筋がゆっくり回り、まわりがふわっと明るくなる。きらめきが散る
    const cx = q.x + q.w * (p.focus_at?.[0] ?? 0.5), cy = q.y + q.h * (p.focus_at?.[1] ?? 0.45), R = Math.hypot(q.w, q.h), k = ease.outCubic(clamp(lt / 0.5));
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(cx, cy, Math.min(q.w, q.h) * 0.2, cx, cy, R * 0.75); g.addColorStop(0, 'rgba(255,255,240,0)'); g.addColorStop(1, `rgba(255,250,220,${0.55 * k})`);
    ctx.fillStyle = g; ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.fillStyle = `rgba(255,255,235,${0.3 * k})`;
    for (let i = 0; i < 14; i++) { const a0 = i / 14 * Math.PI * 2 + t * 0.12, wd = 0.07; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a0) * Math.min(q.w, q.h) * 0.3, cy + Math.sin(a0) * Math.min(q.w, q.h) * 0.3); ctx.lineTo(cx + Math.cos(a0 - wd) * R, cy + Math.sin(a0 - wd) * R); ctx.lineTo(cx + Math.cos(a0 + wd) * R, cy + Math.sin(a0 + wd) * R); ctx.fill(); }
    const r = rng(p.n * 31 + 5); ctx.fillStyle = '#fff';
    for (let i = 0; i < 16; i++) { const x = q.x + r() * q.w, y = q.y + r() * q.h, ph = r() * 6, s = (6 + r() * 12) * Math.max(0, Math.sin(t * 3 + ph)) * k; ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.lineTo(x + s * 0.4, y - s * 0.4); ctx.lineTo(x + s * 2, y); ctx.lineTo(x + s * 0.4, y + s * 0.4); ctx.lineTo(x, y + s * 2); ctx.lineTo(x - s * 0.4, y + s * 0.4); ctx.lineTo(x - s * 2, y); ctx.lineTo(x - s * 0.4, y - s * 0.4); ctx.fill(); }
    ctx.restore();
  }
  if (has('flash')) { const a = 0.85 * (1 - clamp(lt / 0.22)); if (a > 0) { ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(q.x, q.y, q.w, q.h); } }
  ctx.restore();
  if (frame) { ctx.save(); path(ctx, q.pts); ctx.strokeStyle = INK; ctx.lineWidth = vertical ? 7 : 8; ctx.lineJoin = 'miter'; ctx.stroke(); ctx.restore(); }
}

// ---------------------------------------------------------------- 文字の置き場所(重ならないように)
/**
 * 1 ページぶんの吹き出しと描き文字の置き場所を、描く前にまとめて決める。
 * - 台本で位置を書いたもの(台詞の pos・描き文字の x/y)はそのまま置く
 * - 位置を書いていない吹き出しは、既定の場所から始めて、ほかの文字に重ならず、顔を覆わず、絵の空いた所へずらす。
 *   読む順(右上 → 左下)を崩さない。どうしても顔にかかるときは文字を少し小さくして置き直す
 * - それでも文字同士が重なったものは overlaps に入れる。render.mjs は書き出しを止める
 * 同じページの文字は、先のコマのものも読み終えるまで画面に残るので、ページ全体で重なりを見る。
 */
function kakiBox(kk, x, y, size) {
  const n = [...kk.text].length, pad = size * 0.2;
  const [w, h] = kk.v ? [size * 1.35 + pad, n * size * 0.98 + pad] : [n * size * 0.95 + size * 0.45 + pad, size * 1.35 + pad];
  const a = (kk.rot || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const hw = (w * c + h * s) / 2 * 1.06, hh = (w * s + h * c) / 2 * 1.06;   // 1.06:出るときの弾み
  return { x0: x - hw, x1: x + hw, y0: y - hh, y1: y + hh };
}
const inter = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const grow = (b, m) => ({ x0: b.x0 - m, x1: b.x1 + m, y0: b.y0 - m, y1: b.y1 + m });

/** 絵の中の割合 (fx, fy) が、枠 q に置いたときに来る場所(px)。cover() と同じ式(カメラの動きは真ん中の値で見る) */
function picPoint(p, q, fx, fy) {
  const iw = p.iw || 1216, ih = p.ih || 832, at = p.pic_at;
  const [ax, ay, zoom] = at ? [at[0] ?? 0.5, at[1] ?? 0.5, at[2] ?? 1] : [0.5, 0.5, 1];
  const sc = Math.max(q.w / iw, q.h / ih) * zoom * 1.025, w = iw * sc, h = ih * sc;
  const x = clamp(q.x + q.w / 2 - ax * w, q.x + q.w - w, q.x), y = clamp(q.y + q.h / 2 - ay * h, q.y + q.h - h, q.y);
  return [x + fx * w, y + fy * h, w, h, x, y];
}

/** 箱 box の中の、絵の込み具合の平均(0〜1)。p.busy は comic.py が絵から作った格子(線の多い所・肌の色の所が大きい) */
function busyAt(p, q, box) {
  const g = p.busy; if (!g) return 0;
  const [, , w, h, x, y] = picPoint(p, q, 0, 0);
  let s = 0;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const fx = (lerp(box.x0, box.x1, (i + 0.5) / 6) - x) / w, fy = (lerp(box.y0, box.y1, (j + 0.5) / 6) - y) / h;
    if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) continue;
    s += g.data[Math.floor(fy * g.rows) * g.cols + Math.floor(fx * g.cols)] || 0;
  }
  return s / 36;
}

/** 箱 box が、顔の芯(見つけた枠の左右と上を 15% ずつ縮めたもの)をどれだけ覆うか。いちばん覆われた顔の割合 0〜1 */
function faceShare(box, faces) {
  let m = 0;
  for (const f of faces) {
    const dx = (f.x1 - f.x0) * 0.15, dy = (f.y1 - f.y0) * 0.15, c = { x0: f.x0 + dx, x1: f.x1 - dx, y0: f.y0 + dy, y1: f.y1 };      // 下(口・あご)は縮めない
    const area = (c.x1 - c.x0) * (c.y1 - c.y0); if (area > 0) m = Math.max(m, inter(box, c) / area);
  }
  return m;
}

/** 読む順(右から左、上から下)に逆らっているか。後の吹き出し c が、前の吹き出し pv より右にあって下でもない、または真上にある */
function wrongOrder(pv, c, size) {
  const below = c.cy > pv.cy + (pv.box.y1 - pv.box.y0) * 0.4, left = c.cx < pv.cx - size * 0.5;
  return !(left || below) || (c.cy < pv.cy - size && !left);
}

/** 線分 a→b が箱 box(少し内側)を通るか */
function segHits(a, b, box) {
  for (let i = 1; i < 16; i++) { const x = lerp(a[0], b[0], i / 16), y = lerp(a[1], b[1], i / 16); if (x > box.x0 + 6 && x < box.x1 - 6 && y > box.y0 + 6 && y < box.y1 - 6) return true; }
  return false;
}

function layoutWords(items, report, stats = []) {
  // items: [{ p, q, fs }](ページの中の読む順)。戻り値は Map(p → {says, kaki})。stats には、置いた文字ごとの「顔にかかった割合」を入れる(検査用)
  const placed = [], out = new Map(), autos = [], pageFaces = [];
  const label = b => b.kind === 'kaki' ? `描き文字「${b.text}」` : `吹き出し ${b.id}「${b.text.slice(0, 12)}${b.text.length > 12 ? '…' : ''}」`;
  // 0) 顔らしい所(絵の中の割合)を、ページの中の場所に直す。同じページのほかのコマの顔も避ける(吹き出しは枠からはみ出すため)
  for (const { p, q } of items) for (const f of [...(p.faces || []), ...(p.keep || [])]) {      // keep:台本で「隠したくない所」と書いた枠
    const a = picPoint(p, q, f[0], f[1]), b = picPoint(p, q, f[2], f[3]);
    const box = { x0: Math.max(a[0], q.x), y0: Math.max(a[1], q.y), x1: Math.min(b[0], q.x + q.w), y1: Math.min(b[1], q.y + q.h) };
    if (box.x1 - box.x0 > 10 && box.y1 - box.y0 > 10) pageFaces.push(box);
  }
  // 1) 位置が決まっているもの(描き文字、pos のある吹き出し)
  for (const { p, q, fs } of items) {
    const res = { says: [], kaki: [] }; out.set(p, res);
    (p.kaki || []).forEach(kk => {
      const x = q.x + q.w * (kk.x ?? 0.5), y = q.y + q.h * (kk.y ?? 0.3), size = q.h * (kk.size || 0.2);
      const b = { kind: 'kaki', id: p.id, text: kk.text, box: kakiBox(kk, x, y, size), fixed: true, pid: p.id };
      res.kaki.push({ x, y, size }); placed.push(b);
    });
    // 話者の顔の中心(comic.py が絵から見つけたもの)。枠の中に見えているときだけ、しっぽを向ける
    const speakerAt = who => { const f = (p.face_of || {})[who]; if (!f) return null; const [x, y] = picPoint(p, q, f[0], f[1]); return x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h ? [x, y] : null; };
    (p.says || []).forEach((say, i) => {
      const kind = bubbleKind(say);
      // 画面の外の人の声:その絵に描かれていない人(who にいない人)の台詞。しっぽは枠の外へ向け、絵の中の人の顔から離して置く
      const off = kind !== 'narr' && kind !== 'think' && !Array.isArray(say.tail) && Array.isArray(p.who) && !p.who.includes(say.char);
      const spk = say.tail === false || kind === 'narr' || off ? null : (Array.isArray(say.tail) ? [q.x + q.w * say.tail[0], q.y + q.h * say.tail[1]] : speakerAt(say.char));
      const geom = k => {      // 文字の倍率 k のときの、吹き出しの大きさと置ける範囲
        const size = fs * (say.size || (kind === 'shout' ? 1.12 : 1)) * k;
        // 縦書きは背が高くなる。枠の高さに入らないときは、1 列の文字数を減らして横に広げる(低い横長のコマ)
        let g = balloonGeom(say.text, size, kind), rows = null;
        for (let r = Math.max(...g.cols.map(c => c.length)) - 1; r >= 5 && g.oy * 2 + 28 > q.h; r--) { rows = r; g = balloonGeom(say.text, size, kind, r); }   // 5 文字より短くは切らない(短い台詞は文字を小さくして収める)
        const fits = g.oy * 2 + 28 <= q.h && g.ox * 2 + 52 <= q.w;
        // 楕円の四隅は空いているので、箱は少し小さめに見る
        const ex = kind === 'narr' ? g.ox : g.ox * 0.9, ey = kind === 'narr' ? g.oy : g.oy * 0.9;
        // 吹き出しは枠の中に収める(とげ・線の太さまで入れた大きさで見る。斜めの枠の分だけ左右に余裕を取る)
        const mx = 26, my = 14;
        const lo = [q.x + Math.min(g.ox + mx, q.w / 2), q.y + Math.min(g.oy + my, q.h / 2)], hi = [q.x + q.w - Math.min(g.ox + mx, q.w / 2), q.y + q.h - Math.min(g.oy + my, q.h / 2)];
        // 枠からはみ出してよいが、そのコマを読むときに画面に映る範囲(カメラが寄ったあとの範囲)の外には出さない(吹き出しが画面の端で切れる)
        const cam = p.camTo || { z: 1, cx: SW / 2, cy: SH / 2 }, vw = SW / cam.z / 1.012 / 2 - 12, vh = SH / cam.z / 1.012 / 2 - 12;
        const sx = v => clamp(v, Math.min(cam.cx - vw + g.ox, cam.cx), Math.max(cam.cx + vw - g.ox, cam.cx)), sy = v => clamp(v, Math.min(cam.cy - vh + g.oy, cam.cy), Math.max(cam.cy + vh - g.oy, cam.cy));
        const at = (fx, fy) => { const cx = sx(clamp(q.x + q.w * fx, lo[0], Math.max(lo[0], hi[0]))), cy = sy(clamp(q.y + q.h * fy, lo[1], Math.max(lo[1], hi[1]))); return { cx, cy, box: { x0: cx - ex, x1: cx + ex, y0: cy - ey, y1: cy + ey } }; };
        return { size, at, rows, fits };
      };
      const g0 = geom(1), r = { kind, size: g0.size, rows: g0.rows, spk, off, seed: p.n * 10 + i, say };
      res.says.push(r);
      // 同じコマのほかの人の顔(この台詞の話者ではない人)
      const others = Object.keys(p.face_of || {}).filter(w => w !== say.char).map(speakerAt).filter(Boolean);
      r.q = q;
      const b = { kind, id: say.id, text: say.text, pid: p.id, r, geom, fs: g0.size, p, q, others };
      if (say.pos) { Object.assign(r, g0.at(say.pos[0], say.pos[1])); b.box = r.box; b.fixed = true; placed.push(b); return; }
      // 置き場所の既定:話者の顔が分かれば顔の反対側の上、分からなければ 1 つ目は右上・2 つ目は左上(右から読む)
      let def;
      if (spk) { const sx = (spk[0] - q.x) / q.w; def = [sx > 0.5 ? sx - 0.3 : sx < 0.5 ? sx + 0.3 : (i % 2 ? 0.2 : 0.8), 0.24 + 0.16 * Math.floor(i / 2)]; }
      else if (off) { const fc = Object.values(p.face_of || {}).map(f => picPoint(p, q, f[0], f[1])), mx2 = fc.length ? fc.reduce((a, f) => a + f[0], 0) / fc.length : q.x + q.w / 2; def = [mx2 > q.x + q.w / 2 ? 0.1 : 0.9, 0.3]; }   // 顔のない側の端
      else def = [[0.82, 0.26], [0.18, 0.3], [0.8, 0.7], [0.2, 0.72]][i % 4];
      b.def = def; b.prev = res.says[i - 1] || null; autos.push(b);
    });
  }
  // 2) 位置を書いていない吹き出しを、読む順に 1 つずつ置く。顔にかかるなら、文字を少し小さくして置き直す(2 段階まで)
  for (const b of autos) {
    let pick = null;
    for (const k of [1, 0.86, 0.74, 0.64, 0.55]) {
      const { size, at, rows, fits } = b.geom(k), m = size * 0.3, d0 = at(...b.def);
      const cands = [b.def];
      for (let fy = 0.12; fy <= 0.88; fy += 0.04) for (let fx = 0.1; fx <= 0.9; fx += 0.04) cands.push([fx, fy]);
      let best = null;
      for (const [fx, fy] of cands) {
        const c = at(fx, fy), bb = grow(c.box, m), area = (c.box.x1 - c.box.x0) * (c.box.y1 - c.box.y0);
        let hit = 0; for (const o of placed) hit += inter(bb, o.box);
        let face = 0; for (const f of pageFaces) face += inter(c.box, f);            // 顔を覆わない(文字同士の重なりの次に強く)
        const busy = busyAt(b.p, b.q, c.box) * area;                                 // 絵の込んだ所(線の多い所・肌)より、空いた所へ
        let order = 0;
        if (b.prev && b.prev.box) order = wrongOrder(b.prev, c, size) ? 1 : 0;      // 読む順:後の吹き出しは、前のものの左か下
        const far = b.r.spk ? Math.hypot(c.cx - b.r.spk[0], c.cy - b.r.spk[1]) : 0;   // 話者から離れすぎない(誰の台詞か分からなくなる)
        let cross = 0;
        if (b.r.spk) for (const o of placed) if (o.kind !== 'kaki' && segHits([c.cx, c.cy], b.r.spk, o.box)) cross++;          // 自分のしっぽが、ほかの吹き出しを横切る
        for (const o of placed) if (o.r && o.r.spk && o.r.cx != null && segHits([o.r.cx, o.r.cy], o.r.spk, c.box)) cross++;      // ほかの吹き出しのしっぽの上に乗る
        let near = 0;
        if (b.r.off) for (const f of pageFaces) near += Math.max(0, 420 - Math.hypot(c.cx - (f.x0 + f.x1) / 2, c.cy - (f.y0 + f.y1) / 2));   // 画面の外の声は、絵の中の人の顔から離す
        const prop = b.p.props ? 3 : 1;      // 人でない登場者(動物・小物)がいる絵は、絵の込んだ所(その物)をもっと強く避ける
        const cost = hit * 1e3 + face * 20 + busy * 1.2 * prop + order * 2e5 + Math.hypot(c.cx - d0.cx, c.cy - d0.cy) * (b.r.spk ? 60 / prop : 15) + far * 30 / prop + cross * 6e4 + near * 150;      // 話者のいない吹き出し(語り・画面の外の声)は、場所より「絵の空いた所」を優先
        if (!best || cost < best.cost) best = { cost, c };
      }
      // 顔にかからず、ほかの人の顔のほうが近くもない(誰の台詞か取り違えない)置き場所なら決まり。だめなら文字を小さくしてもう一度
      const okFace = faceShare(best.c.box, pageFaces) <= 0.05 && fits;      // fits:吹き出しが枠に収まる大きさか
      const own = b.r.spk ? Math.hypot(best.c.cx - b.r.spk[0], best.c.cy - b.r.spk[1]) : 0;
      const wrong = !!b.r.spk && b.others.some(o => Math.hypot(best.c.cx - o[0], best.c.cy - o[1]) < own);
      const cand = { c: best.c, size, k, rows, okFace, wrong, order: !!(b.prev && b.prev.box && wrongOrder(b.prev, best.c, size)) };
      if (!pick || (okFace && !pick.okFace)) pick = cand;          // 顔にかからないものを優先。取り違えだけが残るなら大きい文字のまま
      if (okFace && !wrong) { pick = cand; break; }
    }
    b.r.wrong = pick.wrong; b.r.order = pick.order;
    b.r.size = pick.size; b.r.rows = pick.rows; b.r.shrink = pick.k; b.fs = pick.size;
    Object.assign(b.r, pick.c); b.box = pick.c.box; placed.push(b);
  }
  // 3) 残った重なりを報告する(同じものの組は 1 回だけ)
  for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
    const a = placed[i], c = placed[j];
    if (inter(grow(a.box, -4), grow(c.box, -4)) > 0) report.push(`${a.pid === c.pid ? a.pid : `${a.pid}/${c.pid}`}: ${label(a)} と ${label(c)} が重なる`);
  }
  // 4) しっぽの先は、話者の顔の手前で止める(顔の中まで刺さらないように)
  for (const res of out.values()) for (const r of res.says) {
    if (r.off && r.cx != null) { const q = r.q, dir = r.cx < q.x + q.w / 2 ? -1 : 1; r.tailTo = [dir < 0 ? Math.min(q.x - 6, r.cx - 400) : Math.max(q.x + q.w + 6, r.cx + 400), r.cy + r.size * 1.2]; r.tailMax = 1.3; continue; }
    if (!r.spk || r.cx == null) continue;
    const f = pageFaces.find(f => r.spk[0] >= f.x0 && r.spk[0] <= f.x1 && r.spk[1] >= f.y0 && r.spk[1] <= f.y1);
    r.tailTo = r.spk;
    if (!f) continue;
    for (let i = 1; i <= 60; i++) {
      const x = lerp(r.cx, r.spk[0], i / 60), y = lerp(r.cy, r.spk[1], i / 60);
      if (x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1) { const j = Math.max(0, i - 3); r.tailTo = [lerp(r.cx, r.spk[0], j / 60), lerp(r.cy, r.spk[1], j / 60)]; break; }
    }
  }
  // 5) 顔にかかった割合(検査用)
  for (const b of placed) stats.push({ id: b.id, pid: b.pid, ...(b.kind === 'kaki' ? { kaki: true } : {}), face: Math.round(faceShare(b.box, pageFaces) * 100) / 100, shrink: b.r ? b.r.shrink || 1 : 1, ...(b.r && b.r.wrong ? { wrong: true } : {}), ...(b.r && b.r.order ? { order: true } : {}) });
  return out;
}

/** そのコマの吹き出しと描き文字。置き場所は layoutWords が決めたもの。コマの枠からはみ出してよい(漫画と同じ) */
function drawWords(s, p, lay, t, lt) {
  const { ctx } = s;
  lay.says.forEach(r => {
    const dt = t - r.say.at + 0.06; if (dt < 0) return;
    balloon(ctx, r.say.text, r.cx, r.cy, r.size, { kind: r.kind, tail: r.tailTo || r.spk, k: 0.6 + 0.4 * ease.outBack(clamp(dt / 0.16)), seed: r.seed, rows: r.rows, tailMax: r.tailMax || 2.2, boxy: !!r.off && (r.kind === 'say' || r.kind === 'whisper') });
  });
  (p.kaki || []).forEach((kk, i) => {
    const dt = lt - (kk.at || 0); if (dt < 0) return;
    const r = rng(Math.floor(t * 12) + i * 7), jig = dt < 0.3 ? 5 * (1 - dt / 0.3) : 0, k0 = lay.kaki[i];
    kaki(ctx, kk.text, k0.x + (r() - 0.5) * jig * 2, k0.y + (r() - 0.5) * jig * 2, k0.size,
      { rot: kk.rot || 0, color: kk.color || INK, stroke: kk.stroke || '#fff', v: !!kk.v, k: (0.2 + 0.8 * ease.outBack(clamp(dt / 0.22))) * (1 + 0.05 * Math.sin(Math.min(dt, 1.2) * 16) * Math.max(0, 1 - dt / 1.2)), seed: p.n * 10 + i });
  });
}

// ---------------------------------------------------------------- 話を組み立てる
/**
 * timeline(comic.py timeline が story.yaml と声の長さから作る)から、エンジンが読む話を作る。
 */
export function buildManga({ timeline, assets, options = {} }) {
  const ids = Object.keys(timeline.cuts);
  const panels = ids.map((id, n) => {
    const [start, end] = timeline.cuts[id], p = (timeline.panel || {})[id] || {};
    const says = ((timeline.lines || {})[id] || []).map(l => ({ id: l, ...(timeline.say || {})[l], ...((p.balloon || {})[l] || {}) })).filter(x => x.text && x.bubble !== 'none');
    return { ...p, id, n, start, end, dur: end - start, says };
  });
  // 同じ page が続くコマを 1 ページにまとめる。page がないコマは 1 コマで 1 ページ
  const pages = [];
  for (const p of panels) {
    const last = pages[pages.length - 1];
    if (p.page && last && last.key === p.page) last.panels.push(p); else pages.push({ key: p.page || null, layout: p.layout, panels: [p] });
  }
  const shakeOf = (p, t) => { if (!p || !p.shake) return 0; const [amp, at = 0, d = 0.45] = [].concat(p.shake), lt = t - p.start; return lt >= at && lt < at + d ? amp * (1 - (lt - at) / d) : 0; };

  const W = 1920, H = 1080, M = 30, G = 20, overlaps = [], balloons = [];
  for (const pg of pages) {
    const L = LAYOUTS[pg.layout] || LAYOUTS[DEFAULT_LAYOUT[Math.min(pg.panels.length, 4)]] || LAYOUTS['1'];
    pg.bleed = !!L.bleed && pg.panels.length === 1;
    const area = pg.bleed ? { x: 0, y: 0, w: W, h: H } : { x: M, y: M, w: W - M * 2, h: H - M * 2 };
    pg.panels.forEach((p, i) => { p.q = quad(L.slots[Math.min(i, L.slots.length - 1)], area, G); p.pg = pg; });
    pg.start = pg.panels[0].start; pg.end = pg.panels[pg.panels.length - 1].end;
    // カメラの的:いま読むコマが画面の 9 割に収まる倍率(寄りすぎない)。1 コマのページは寄らない
    pg.panels.forEach(p => {
      const z = pg.panels.length === 1 ? 1 : 1;      // 寄りはごく少し(寄りすぎると隣のコマの切れはしが映る)
      p.camTo = { z, cx: clamp(p.q.x + p.q.w / 2, W / 2 / z, W - W / 2 / z), cy: clamp(p.q.y + p.q.h / 2, H / 2 / z, H - H / 2 / z) };
    });
    const lay = layoutWords(pg.panels.map(p => ({ p, q: p.q, fs: clamp(p.q.w * 0.036, 44, 62) / (pg.panels.length === 1 ? 1 : 1.12) })), overlaps, balloons);
    pg.panels.forEach(p => { p.lay = lay.get(p); });
  }
  const list = pages.map(pg => ({
    id: pg.panels[0].id, start: pg.start, end: pg.end,
    draw(s, t) {
      const { ctx } = s, i = Math.max(0, pg.panels.findIndex(p => t < p.end)), cur = pg.panels[i < 0 ? pg.panels.length - 1 : i], lt = t - cur.start;
      const prev = pg.panels[i - 1], e = ease.inOutCubic(clamp(lt / 0.42));
      const a = prev ? prev.camTo : cur.camTo, b = cur.camTo;
      const z = lerp(a.z, b.z, e) * (pg.bleed ? 1 + 0.012 * clamp((t - cur.start) / cur.dur) : 1), cx = lerp(a.cx, b.cx, e), cy = lerp(a.cy, b.cy, e);
      ctx.fillStyle = PAPER; ctx.fillRect(-300, -300, W + 600, H + 600);
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-cx, -cy);
      pg.panels.forEach((p, k) => {
        const plt = t - p.start, pu = clamp(plt / p.dur);
        ctx.save();
        // まだ読んでいないコマ:絵は出しておき(動かさない)、紙の色をかぶせて薄くする。読む番が来たら 0.3 秒で色が出る
        if (k > i) { ctx.save(); path(ctx, p.q.pts); ctx.strokeStyle = INK; ctx.globalAlpha = 0.16; ctx.lineWidth = 6; ctx.lineJoin = 'miter'; ctx.stroke(); ctx.restore(); }      // まだ読んでいないコマ:絵は見せず、薄い枠だけ(先のコマのオチが見えないように)
        else drawPanel(s, p, p.q, t, plt, pu, { frame: !pg.bleed });
        const veil = pg.bleed || k > i ? 0 : k === i ? 1 - ease.outCubic(clamp(plt / 0.32)) : 0;      // 読む番が来たら、紙の色から絵が出る
        if (veil > 0) { ctx.save(); path(ctx, p.q.pts); ctx.fillStyle = PAPER; ctx.globalAlpha = veil; ctx.fill(); ctx.restore(); }
        if (k === i && !pg.bleed) { ctx.save(); path(ctx, p.q.pts); ctx.strokeStyle = INK; ctx.lineWidth = 8 + 5 * (1 - clamp((plt - 0.1) / 0.5)); ctx.lineJoin = 'miter'; ctx.stroke(); ctx.restore(); }   // 読む番のコマは、枠が一瞬太くなる
        ctx.restore();
      });
      // 文字は全部のコマの上に描く。読み終えたコマの吹き出しも、そのまま残す(漫画のページと同じ)
      pg.panels.forEach((p, k) => { if (k > i) return; drawWords(s, p, p.lay, t, t - p.start); });
      ctx.restore();
    },
  }));
  // 題の札(timeline.title_card 秒)。紙の地に、題を縦書きで出す
  const T = timeline.title_card || 0;
  if (T > 0 && timeline.title) list.unshift({
    id: 'title', start: 0, end: T,
    draw(s, t) {
      const { ctx } = s, k = ease.outCubic(clamp(t / 0.5)), cols = columns(timeline.title, 9), rows = Math.max(...cols.map(c => c.length));
      const fs = Math.min(150, 760 / rows, 1300 / (cols.length * 1.3));
      ctx.fillStyle = PAPER; ctx.fillRect(-300, -300, W + 600, H + 600);
      ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.strokeRect(M + 20, M + 20, W - (M + 20) * 2, H - (M + 20) * 2);
      ctx.save(); ctx.globalAlpha = k; ctx.translate(0, (1 - k) * 30);
      const { w, h } = tate(ctx, cols, W / 2, H / 2, fs, { weight: 900 });
      ctx.fillStyle = INK; ctx.fillRect(W / 2 + w / 2 + fs * 0.35, H / 2 - h / 2, 10, h * k);       // 題の右に 1 本の線(上から伸びる)
      ctx.restore();
    },
  });
  const find = t => panels.find(p => t >= p.start && t < p.end);
  return {
    width: W, height: H, fps: 24, maxSeconds: 1860, duration: timeline.duration, assets,
    bloom: 0, vignette: 0, fadeIn: 0.3, fadeOut: 0.8,
    shake: t => shakeOf(find(t), t), cuts: list, pages, overlaps, report: { balloons }, ...options,
  };
}

export { LAYOUTS };
