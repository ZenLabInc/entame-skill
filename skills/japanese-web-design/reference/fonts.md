# 字体 / Fonts

All families below are on Google Fonts. Licence was read from the `google/fonts` repository metadata on 2026-12-23: **SIL Open Font License 1.1** unless marked. OFL fonts may be bundled, subset and embedded in a product, as long as the licence text travels with the font files and the fonts are not sold by themselves.

## 役割で選ぶ / Pick by role

| Role | Family (weights) | Notes |
|---|---|---|
| Mincho, literary | Shippori Mincho (400–800), Shippori Mincho B1 (inked edge) | best all-round web Mincho |
| Mincho, classic | Zen Old Mincho (400–900) | strong 900 for vertical headlines |
| Mincho, plain | Noto Serif JP (variable 200–900), BIZ UDPMincho (400, 700) | safe, neutral |
| Mincho, soft/old | Kaisei Opti, Kaisei Decol, Kaisei Tokumin (400–800), Hina Mincho, Zen Antique, Shippori Antique | kissaten, sweets, retro |
| Gothic, text | Zen Kaku Gothic New (300–900), Noto Sans JP (variable), IBM Plex Sans JP (100–700), Murecho (variable) | pick one |
| Gothic, legibility | BIZ UDPGothic / BIZ UDGothic (400, 700) | signs, forms, small sizes |
| Rounded | Zen Maru Gothic (300–900), M PLUS Rounded 1c (100–900), Kiwi Maru (300–500) | friendly, guides, stationery |
| Display, heavy | Dela Gothic One, RocknRoll One, Reggae One, Rampart One (3D outline), Mochiy Pop One, Potta One | one weight each: headings only, ≥ 1.25× body |
| Pixel | DotGothic16 | use at multiples of 16px |
| Hand | Yusei Magic (marker), Klee One (400, 600, pen), Zen Kurenaido, Yomogi, Darumadrop One | notes and POP, never body |
| Brush | Yuji Syuku, Yuji Boku | titles, cartouches |
| Mono | M PLUS 1 Code (variable 100–700) | codes, specs |
| Latin serif | Cormorant Garamond, EB Garamond, Libre Caslon Text, Fraunces | with Mincho |
| Latin Didone | Bodoni Moda (with italic), Playfair Display, Abril Fatface | magazine numerals, kissaten signs |
| Latin sans | Archivo, Barlow Condensed, Overpass, Jost | with Gothic; Overpass for signs |
| Latin display | Anton, Bebas Neue, League Gothic, Alfa Slab One, Limelight | covers, posters |
| Latin mono | Courier Prime, IBM Plex Mono, Space Mono | prices, specs |

Apache 2.0 instead of OFL: Kosugi, Kosugi Maru, Special Elite, Ultra (still free to bundle; ship the Apache licence instead).

One-weight display fonts get a **faked bold** if you put them in `<b>`, `<strong>` or an `<h1>` with the default weight. Set `font-weight: 400` on them and `font-synthesis: none` on `html`.

## 組み合わせ / Pairing

- A direction uses **one display face + one text face + at most one Latin face**. The checker warns at four families.
- Latin first in the stack: `font-family: "Bodoni Moda", "Shippori Mincho", serif;` so digits and Latin come from the Latin face.
- Always end the stack with system Japanese fonts so the page is still Japanese when a web font fails:
  - Mincho: `"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif`
  - Gothic: `"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif`

## 読み込み方 / Loading

**A. Google Fonts link (simplest; needs the network).** Japanese families are split into ~120 `unicode-range` slices, so the browser downloads only the slices a page uses.

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@400;500;700&family=Zen+Kaku+Gothic+New:wght@500;700&display=swap">
```

For a heading-only display font you can ask for just the characters you use: add `&text=` with the URL-encoded string (e.g. `family=Dela+Gothic+One&text=%E3%81%82%E3%81%A4`).

**B. Self-host a subset (offline pages, demos, images).** Download the font from Google Fonts or its repository, keep its `OFL.txt`, then cut it down to the characters on the page. A full Japanese font is 2–9 MB; a subset for one page is 30–80 KB.

```sh
pip install fonttools brotli
# chars.txt = every character used on the page(s)
pyftsubset DelaGothicOne-Regular.ttf --text-file=chars.txt --layout-features='*' --flavor=woff2 --output-file=fonts/DelaGothicOne-subset.woff2
cp OFL.txt fonts/DelaGothicOne-OFL.txt      # the licence must ship with the font
```

```css
@font-face { font-family: "Dela Gothic One"; src: url(fonts/DelaGothicOne-subset.woff2) format("woff2"); font-display: swap; }
```

Keep `--layout-features='*'` or you lose `palt`, `vert` (needed for vertical punctuation) and friends. If the text can change later (a CMS), do not subset by text: use option A.

Ask before downloading font files onto someone's machine; option A needs no download.

## 画像にするとき / When rendering to an image

Wait for fonts before the screenshot (`document.fonts.ready`), or the image is taken in the fallback font. The Chrome command in `SKILL.md` uses `--virtual-time-budget` for this.
