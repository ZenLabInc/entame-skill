# 和文の組版 / Japanese typesetting on the web

Rules first, then the CSS, then what browsers actually support. Rules follow the W3C note *Requirements for Japanese Text Layout* (JLReq, https://www.w3.org/TR/jlreq/, 11 Aug 2020); section numbers are in brackets. Browser support was read from MDN browser-compat-data, the W3C specs and browser bug trackers on **2026-12-23**. Check again if you depend on a new property.

Paste `kumihan.css` (next to this file) as your base; it encodes everything below.

## 1. 決まり / The rules

1. **Declare the language.** `<html lang="ja">`. Japanese and Chinese share code points; the right glyph shapes, line breaking and `word-break: auto-phrase` depend on `lang`. Mark English runs with `lang="en"`.
2. **Line-start and line-end prohibition (禁則) [§3.1.7, §3.1.8].** A line must not start with closing brackets, 、。,.?!・ー, iteration marks or small kana (っゃゅょ…); it must not end with an opening bracket. Use `line-break: strict`. Never use `word-break: break-all`.
3. **Unbreakable runs [§3.1.10].** Do not break inside ——, ……, numbers, a number and its unit (¥180, 20%), or a base and its ruby. Wrap them in `<span style="white-space:nowrap">` or use U+2060 if a browser breaks them.
4. **Punctuation is half a character plus half a space [§3.1.2].** When brackets and stops meet (`」「`, `。」`, `、(`), the spaces collapse so the pair takes 1.5 characters, not 2 [§3.1.4]. An opening bracket at the start of a line sits flush [§3.1.5]. CSS: `text-spacing-trim` (Chromium only today); for headings use `font-feature-settings: "palt"` or kern the pair by hand with a negative margin.
5. **Japanese next to Latin or digits gets a quarter-em gap [§3.2.6]**, but not at a line edge. Do not type spaces for this. CSS: `text-autospace: normal` where supported; elsewhere leave it.
6. **Line length and leading [§2.4.2].** At most about 40 characters per line horizontally and about 52 vertically; beyond that, use columns. Line gap between half and one body size: `line-height` 1.5–2.0. Short lines (under 20 characters) can sit at 1.5–1.6; body text of 30–40 characters wants 1.8–2.0. Set width in `em` (`max-inline-size: 38em`), not px.
7. **Justify body text.** `text-align: justify` with `line-break: strict` gives the even right edge Japanese readers expect; the last line stays at the start. Headings and short captions stay ragged.
8. **Paragraphs.** Either indent the first line by one em (`text-indent: 1em`) with no gap between paragraphs [§3.5.1], or use a gap with no indent. Not both.
9. **Ruby [§3.3].** Ruby is half the base size [§3.3.3], above in horizontal text and to the right in vertical [§3.3.4]. Do not let the line gap change because of ruby: keep `line-height` ≥ 1.8 where ruby appears. Skip ruby when the base is under about 10px. Markup: `<ruby>餡<rt>あん</rt></ruby>` (add `<rp>(</rp>` … `<rp>)</rp>` if the text may be copied to plain text). `<rb>` and `<rtc>` are deprecated.
10. **Emphasis.** Japanese fonts have no italic; the browser slants the glyphs and it looks broken. Emphasise with weight, 「」, colour, or emphasis dots (`text-emphasis: filled sesame` in vertical, `filled dot` in horizontal) [§3.3.9]. Set `font-synthesis: none` so a missing bold or italic is never faked.
11. **Vertical text (縦組み).** `writing-mode: vertical-rl`. Lines run top to bottom, columns right to left, so the *first* thing sits at the top right. Two-digit numbers stand upright side by side (縦中横) with `text-combine-upright: all` on a `<span>` [§3.2.5]; longer numbers become kanji numerals (百八十円) or stay rotated. Latin words rotate 90° by default (`text-orientation: mixed`); short acronyms may be set upright with `text-orientation: upright`. Use logical properties (`inline-size`, `block-size`, `margin-block-start`, `padding-inline`) so the same CSS works both ways. Use `"vpal"` instead of `"palt"` for proportional kana in vertical headings.
12. **Mixing Latin and Japanese (和欧混植).** Put the Latin font **first** in `font-family` so Latin letters and digits come from it, then the Japanese font. Latin faces look smaller and sit lower than kana at the same size: choose a Latin face with a large x-height, or scale it up 5–10% with `@font-face { size-adjust: 108% }`. Match weight and contrast (Mincho ↔ old-style or Didone serif; Gothic ↔ grotesque or humanist sans). Use half-width digits and Latin; full-width Ａ１ only in vertical text.
13. **Sizes.** Body 15–16px on desktop and 14–15px on phones (kanji need more pixels than Latin); never under 10px, and 11px+ for anything meant to be read. Bold kanji fill in below 12px: use weight 500 instead of 700 for small text.
14. **Tracking.** Body: 0 to 0.04em. Headings in Gothic: `"palt"` plus 0.02–0.06em. Labels and small caps-like kana: 0.2–0.6em (wide tracking is the Japanese equivalent of small caps). When you track a centred line, add the same `text-indent` so it stays optically centred.
15. **Line breaks in headings.** Break by phrase (文節), never after a particle left alone at a line start, never leaving one character on the last line. Insert `<wbr>` between phrases and wrap each phrase in `display:inline-block`, or use `word-break: auto-phrase` (Chromium) as an enhancement.

## 2. 基本の CSS / The base CSS

```css
html { line-break: strict; overflow-wrap: anywhere; font-synthesis: none;
       text-spacing-trim: space-first;   /* Chromium 123+: trims the gap of an opening bracket at line start */
       text-autospace: normal;           /* quarter-em between Japanese and Latin where supported; set it explicitly */
       -webkit-text-size-adjust: 100%; }
p    { line-height: 1.9; text-align: justify; max-inline-size: 38em; }
h1,h2,h3 { font-feature-settings: "palt"; letter-spacing: .04em; line-height: 1.35; text-wrap: balance; word-break: auto-phrase; }
.tate { writing-mode: vertical-rl; }
.tate h1, .tate h2 { font-feature-settings: "vpal"; }
.tcy  { text-combine-upright: all; }       /* <span class="tcy">12</span> */
ruby rt { font-size: .5em; }
em   { font-style: normal; text-emphasis: filled dot; }      /* or font-weight */
.tate em { text-emphasis: filled sesame; }
```

Notes on that block:

- `"palt"` only on headings and short labels. On long text it makes kana uneven and breaks the grid of the page. The checker warns when it finds it on text of 80+ characters.
- `text-wrap: balance` is supported everywhere current (Chrome 114, Safari 17.5, Firefox 121). Chromium balances only blocks of up to six lines. `text-wrap: pretty` has an open WebKit bug that shortens every line of Japanese text (bug 332074, still open on 2026-11-21): do not use `pretty` on Japanese body text.
- `word-break: auto-phrase` breaks Japanese at phrase boundaries (Chrome/Edge 119+, needs `lang="ja"`; elsewhere it behaves as `normal`). Good for headings, never needed for body.

## 3. 対応状況 / Browser support (read 2026-12-23)

"No" means the browser-compat data says not supported. Edge follows Chrome; iOS Safari follows Safari.

| Feature | Chrome | Safari | Firefox | Use it? |
|---|---|---|---|---|
| `line-break: strict` | 58 | 11 | 69 | Yes, always |
| `writing-mode: vertical-rl` | 48 | 10.1 | 41 | Yes |
| `text-orientation` | 48 | 14 | 41 | Yes |
| `text-combine-upright: all` | 48 | 15.4 | 48 | Yes. `digits <n>` works nowhere: wrap each number in a span |
| `<ruby>`, `<rt>` | 5 | 5 | 38 | Yes |
| `ruby-position: over/under` | 84 | 18.2 | 38 | Yes |
| `ruby-align` | 128 | 18.2 | 38 | Enhancement |
| `text-emphasis` | 99 (`-webkit-` from 25) | 7 | 46 | Yes |
| `font-feature-settings` (`palt`, `vpal`, `halt`…) | 48 | 9.1 | 34 | Yes; works only if the font has the feature |
| `font-synthesis` shorthand | 97 | 9 | 34 | Yes |
| `text-wrap: balance` | 114 | 17.5 | 121 | Yes, headings |
| `text-wrap: pretty` | 117 | 26 | No | Not on Japanese (WebKit bug 332074) |
| `word-break: auto-phrase` | 119 | preview only | No | Enhancement, headings |
| `overflow-wrap: anywhere` | 80 | 15.4 | 65 | Yes |
| `text-spacing-trim` | 123 (`normal`, `space-all`, `space-first`, `trim-start`) | No | No | Enhancement. `trim-both` / `trim-all` work nowhere. Needs a font with `halt` or `chws` |
| `text-autospace` | 140 (`normal`, `no-autospace` only) | 18.4 | 145 | Enhancement. Browsers ship `no-autospace` as the default, so set `normal` yourself |
| `text-spacing` shorthand | unverified | unverified | unverified | No: use the two longhands |
| `hanging-punctuation` | No | 10 (partial) | No | Safari only; skip |
| `text-justify` | 145 | No | 55 | Skip; `text-align: justify` is enough |
| `text-box-trim` / `text-box-edge` | 133 | 18.2 | 154 | Enhancement for tight headings: `text-box: trim-both text`. `ideographic` edge is Firefox only |
| `ic` unit (width of 水) | 106 | 15.4 | 97 | Yes: `max-inline-size: 38ic` |
| `lh` unit | 109 | 16.4 | 120 | Yes |
| `size-adjust` in `@font-face` | 92 | 17 | 92 | Yes |
| `ascent-override` | 87 | 27.3 | 89 | Not yet |
| `sideways-rl` / `sideways-lr` | 132 | 18.4 | 43 | Enhancement |
| `initial-letter` | 110 | 9 (prefixed) | No | Skip for Japanese |
| vertical `writing-mode` on table cells | 92 | 26.2 | 139 | Avoid vertical `<td>`; put a vertical `<div>` inside |
| CSS multi-column inside vertical text | unverified | unverified | unverified | Avoid: stack separate vertical blocks instead |

Sources: `https://github.com/mdn/browser-compat-data` (`css/properties/*.json`), https://www.w3.org/TR/css-text-4/, https://www.w3.org/TR/css-fonts-4/, https://www.w3.org/TR/jlreq/, https://www.w3.org/International/articles/styling/inline-space, https://developer.chrome.com/blog/css-i18n-features, https://bugs.webkit.org/show_bug.cgi?id=332074.

Not confirmed from a primary source (treat as unknown): how good `text-align: justify` and `text-wrap: balance` are with Japanese in each engine; whether `font-kerning: normal` alone tightens kana in current Chrome and Safari (a 2023 test found only Firefox did); the `text-spacing` shorthand.

## 4. 縦書きを画面に置く / Putting vertical text on a screen

- A vertical block needs a **fixed inline size** (its height): `.tate { inline-size: 24em }`. Without it the text takes the full height of its container and you get one long line.
- Vertical text grows to the **left**. In a flex row, add `flex-direction: row-reverse` so the first block is on the right, or place blocks with grid columns counted from the right.
- On phones: a vertical headline and up to about 600 characters of vertical body work well (9–10 lines of 22 characters fit in 375px). Longer text should switch to horizontal under 640px, or scroll sideways inside its own box (`overflow-x: auto`), never the whole page.
- Do not rely on `columns` inside vertical text; make each tier (段) its own block.
- Underlines sit on the right in vertical text; use `text-underline-position: right` if you underline (Chrome 71, Safari 18.2, Firefox 74). Links are better marked with a side line via `text-decoration` or a colour.
- Prices and times: 百八十円, 午前十一時 in formal directions; `<span class="tcy">11</span>時` in casual ones. A four-digit year stays rotated or becomes 一九七四年.

## 5. よくある失敗 / Common failures

| Symptom | Cause | Fix |
|---|---|---|
| Kanji look Chinese (different stroke shapes) | no `lang="ja"`, or a pan-CJK font | set `lang="ja"`, name a Japanese family (Noto Sans **JP**) |
| A line starts with 。 or ー | `word-break: break-all`, or no `line-break: strict` | remove `break-all`, add `strict` |
| Slanted, smeared Japanese | `<em>`/`<i>` italic, or bold faked on a one-weight font | `font-style: normal`, `font-synthesis: none`, load the real weight |
| Headline has a gap before 「 | full-width bracket at line start | `text-spacing-trim: space-first`, or `margin-inline-start: -.5em` on that line |
| Text looks crowded and grey | `line-height: 1.5` copied from Latin | 1.8–2.0 for body |
| Lines are 60+ characters wide | `max-width` in px on a wide screen | `max-inline-size: 38em` |
| Digits and Latin look small and thin | Japanese font's Latin glyphs | Latin font first in the stack, `size-adjust` |
| Vertical "2026" reads sideways | no tate-chu-yoko | kanji numerals or `text-combine-upright` (2 digits) |
| Ruby pushes lines apart | `line-height` too small | ≥ 1.8 where ruby is used |
| Tracked heading looks off-centre | trailing letter-spacing | add `text-indent` equal to the tracking |
