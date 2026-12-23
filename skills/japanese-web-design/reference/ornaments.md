# 飾りの作り方 / Ornament recipes (CSS and SVG only)

No image files. Every recipe is a few lines; change the colours to your direction's tokens. All of them are used in `examples/`.

## 紙 / Paper grain
```css
body { background-color: #f3efe4;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='4'/%3E%3CfeColorMatrix values='0 0 0 0 .2 0 0 0 0 .18 0 0 0 0 .12 0 0 0 .09 0'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23n)'/%3E%3C/svg%3E"); }
```
The last number in `feColorMatrix` (`.09`) is the strength. Keep it under `.12`.

## 網点 / Dot screen (halftone)
```css
.screen { background: radial-gradient(circle, #1c2a54 1.5px, transparent 1.8px) 0 0 / .62rem .62rem; opacity: .5;
          clip-path: ellipse(50% 46% at 50% 54%); }          /* any shape */
body    { background-image: radial-gradient(circle, #1c2a5412 1px, transparent 1.2px); background-size: 5px 5px; }   /* whole sheet */
```

## 版ずれ / Misregistration (spot inks out of register)
```css
.catch { color: #d2381d; text-shadow: .055em .055em 0 #1c2a54; }           /* type: hard offset in a second ink */
```
```html
<svg viewBox="0 0 420 246">                         <!-- picture: colour plate shifted from the line plate -->
  <use href="#pic" style="--fill:#eeb42b; --ink:transparent; transform:translate(1.6%,2.2%)"/>
  <use href="#pic" style="--ink:#1c2a54"/>
</svg>
```
Draw the picture once as a `<symbol>` whose shapes read `fill: var(--fill, none); stroke: var(--ink, currentColor)`; custom properties pass through `<use>`.

## 爆弾マーク / Starburst badge
```js
// path for an n-point burst in a 200×200 box
const burst = (n, r1, r2) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * i / n, r = i % 2 ? r2 : r1;
  return (i ? 'L' : 'M') + (100 + Math.cos(a) * r).toFixed(1) + ' ' + (100 + Math.sin(a) * r).toFixed(1); }).join('') + 'Z';
burst(18, 98, 80);
```
```css
.burst svg { fill: #d2381d; filter: drop-shadow(.25rem .25rem 0 #1c2a54); }
.burst { transform: rotate(-10deg); animation: jitter 1.2s steps(2, jump-none) infinite; }
@keyframes jitter { 50% { transform: rotate(-7deg) scale(1.03); } }
```

## 印 / Seal (hanko) with a rough edge
```html
<svg class="seal" viewBox="0 0 60 60" role="img" aria-label="印">
  <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency=".12" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="2.4"/></filter>
  <g filter="url(#rough)" fill="none" stroke="currentColor"><rect x="4" y="4" width="52" height="52" rx="5" stroke-width="3.4"/>
  <!-- your own mark here: 2–4 simple strokes. Do not copy a real seal or family crest. -->
  </g>
</svg>
```
Size 2.5–3.5× body, rotate −3°, use once.

## 点線の導き / Dotted leaders (name ····· price)
```css
.row { display: flex; align-items: baseline; gap: .5rem; }
.row i { flex: 1; border-bottom: 2px dotted currentColor; transform: translateY(-.25em); min-inline-size: 1rem; }
```

## 蛍光ペン / Highlighter
```css
mark { background: linear-gradient(transparent 55%, #ffe24a 55%); color: inherit; }
```

## 見出しの帯 / Heading bar with a hatched tail
```css
h2 { display: flex; align-items: center; gap: .6rem; }
h2::before { content: ""; inline-size: .95rem; block-size: .95rem; background: #006fa8; border: .14rem solid #1b1b1f; transform: rotate(45deg) scale(.8); }
h2::after  { content: ""; flex: 1; block-size: .5rem; background: repeating-linear-gradient(-55deg, #1b1b1f 0 .12rem, transparent .12rem .4rem); }
```

## ゲージ / Gauge (5 cells)
```html
<span class="gauge" data-v="4" aria-label="4 of 5"><i></i><i></i><i></i><i></i><i></i></span>
```
```css
.gauge { display: flex; gap: .12rem; inline-size: 5.2rem; }
.gauge i { flex: 1; block-size: .72rem; border: 1.5px solid #1b1b1f; background: #fff; transform: skewX(-14deg); }
.gauge[data-v="1"] i:nth-child(-n+1), .gauge[data-v="2"] i:nth-child(-n+2), .gauge[data-v="3"] i:nth-child(-n+3),
.gauge[data-v="4"] i:nth-child(-n+4), .gauge[data-v="5"] i:nth-child(-n+5) { background: #e4006d; }
```

## 角を落とした札 / Cut-corner card, hard shadow box
```css
.tip { clip-path: polygon(0 0, calc(100% - .9rem) 0, 100% .9rem, 100% 100%, 0 100%); }
.box { border: .14rem solid #1b1b1f; box-shadow: .25rem .25rem 0 #006fa8; }       /* offset, no blur */
```

## ツメ / Edge tabs
```css
.tsume { position: fixed; inset: 0 0 0 auto; inline-size: 3.2rem; display: flex; flex-direction: column; gap: .14rem; background: #1b1b1f; }
.tsume li { flex: 1; writing-mode: vertical-rl; display: grid; place-items: center; background: #fffdf4; }
.tsume .on { flex: 1.6; background: #e4006d; color: #fff; }
@media (max-width: 600px) { .tsume { inset: auto 0 0 0; inline-size: auto; block-size: 2.6rem; flex-direction: row; } .tsume li { writing-mode: horizontal-tb; } }
```

## 路線と駅 / Route line with stops
```css
.route { list-style: none; display: grid; grid-template-columns: repeat(3, 1fr); position: relative; }
.route::before { content: ""; position: absolute; inset: 1.15rem 16.6% auto; block-size: .5rem; background: #c8460e; }   /* 16.6% = half a column */
.route li { text-align: center; position: relative; }
.route li::before { content: ""; display: block; inline-size: 1.4rem; block-size: 1.4rem; border-radius: 50%; background: #fff; border: .3rem solid #c8460e; margin: 0 auto .35rem; position: relative; }
```

## 番号の記号 / Line-number symbols
```css
.ban { inline-size: 2.6rem; block-size: 2.6rem; border-radius: 50%; background: var(--c); color: #fff; display: grid; place-items: center; box-shadow: inset 0 0 0 .16rem #fff; }   /* --c must give ≥ 3:1 against white */
.num { inline-size: 4.4rem; block-size: 4.4rem; border: .34rem solid #c8460e; border-radius: .6rem; display: grid; place-content: center; line-height: 1; }
```

## 和柄 / Traditional repeat patterns (use small and quiet: 6–15% contrast)
```css
/* 市松 ichimatsu (checks) */
.ichimatsu { background: conic-gradient(#0001 25%, transparent 0 50%, #0001 0 75%, transparent 0) 0 0 / 2rem 2rem; }
/* 縞 stripes */
.shima { background: repeating-linear-gradient(90deg, #0001 0 .25rem, transparent .25rem 1rem); }
```
```html
<!-- 青海波 seigaiha (waves) and 麻の葉 asanoha (hemp leaf) as SVG patterns.
     The line colour is the `color` of THIS <svg> (patterns inherit from where they are defined, not where they are used). -->
<svg width="0" height="0" style="position:absolute; color:#4f9aa355; --paper:#f4efe3"><defs>
  <g id="nami"><circle r="20"/><circle r="14"/><circle r="8"/></g>
  <pattern id="seigaiha" width="40" height="20" patternUnits="userSpaceOnUse">
    <g fill="var(--paper)" stroke="currentColor" stroke-width="1">   <!-- fill = the paper colour, so each wave covers the one behind -->
      <use href="#nami" x="0" y="0"/><use href="#nami" x="40" y="0"/>
      <use href="#nami" x="20" y="10"/><use href="#nami" x="-20" y="10"/><use href="#nami" x="60" y="10"/>
      <use href="#nami" x="0" y="20"/><use href="#nami" x="40" y="20"/>
      <use href="#nami" x="20" y="30"/><use href="#nami" x="-20" y="30"/><use href="#nami" x="60" y="30"/>
    </g>
  </pattern>
  <pattern id="asanoha" width="40" height="69.28" patternUnits="userSpaceOnUse">
    <path fill="none" stroke="currentColor" stroke-width="1" d="M0 0L40 0M0 34.64L40 34.64M0 69.28L40 69.28M0 0L20 34.64L0 69.28M40 0L20 34.64L40 69.28M20 0L20 69.28M0 0L20 11.55L40 0M0 34.64L20 23.09L40 34.64M0 34.64L20 46.19L40 34.64M0 69.28L20 57.73L40 69.28M0 0L0 69.28M40 0L40 69.28M20 11.55L20 23.09M20 46.19L20 57.73"/>
  </pattern>
</defs></svg>
<svg width="100%" height="100%" aria-hidden="true"><rect width="100%" height="100%" fill="url(#seigaiha)"/></svg>
```
A pattern is a background for a label, not the message. Pick one per page.

## 集中線 / Speed lines
```css
.shuchu { background: repeating-conic-gradient(from 0deg, #111 0 1.2deg, transparent 1.2deg 5deg);
          -webkit-mask: radial-gradient(circle, transparent 28%, #000 70%); mask: radial-gradient(circle, transparent 28%, #000 70%); }
```

## ふちどり文字 / Outlined title
```css
.title { color: #e4006d; -webkit-text-stroke: .06em #1b1b1f; paint-order: stroke fill; text-shadow: .06em .06em 0 #1b1b1f; letter-spacing: .07em; }
```
`paint-order` keeps the stroke outside the letter. Add letter-spacing or the strokes of neighbours touch.

## マスキングテープ / Washi tape
```css
.tape { inline-size: 6rem; block-size: 1.4rem; background: #f2c94caa; transform: rotate(-2deg);
        clip-path: polygon(0 0, 3% 25%, 0 50%, 3% 75%, 0 100%, 100% 100%, 97% 75%, 100% 50%, 97% 25%, 100% 0); }
```

## 動きの決まり / Motion rules
- One or two things move. Prefer `steps()` for print-like directions (Showa, guide, POP) and slow ease for quiet ones (letterpress, magazine).
- Animate only `transform` and `opacity`.
- Wrap every animation in `@media (prefers-reduced-motion: no-preference) { … }`.
