---
name: japanese-web-design
description: "Japanese web design directions that don't look AI-made: 12 styles, typesetting rules and a checker. Stop AI from making the same purple-gradient page. Pick one of 12 Japanese design directions (letterpress, Showa ad, station signs, magazine...) with colours, free fonts, typesetting rules and a checker. Five have full examples. Web ページ・アプリの画面・告知の画像を、どれも同じ「AI っぽい見た目」(紫のグラデーション、ガラス、同じ角丸のカード 3 枚、絵文字の見出し)にせず、日本のデザインの型(活版と余白、昭和レトロの広告、駅の案内、攻略本、雑誌の組みなど 12 種)から題材に合う 1 つを選んで作る。色の値・無料の字体・和文の組版(禁則・縦書き・ルビ・和欧混植)・CSS/SVG の飾り・点検スクリプトつき。「サイトをデザインして」「LP を作って」「日本っぽく」「AI っぽくない見た目に」「告知画像を作って」と頼まれたら使う。"
metadata:
  license: MIT
---

# Japanese web design that does not look AI-made / 日本のデザインの引き出しで、AI っぽくない画面を作る

Ask an AI for a landing page and you get the same page every time: purple-to-blue gradient, glass panels, three rounded cards, emoji headings, everything centred. This skill replaces that default with **twelve named directions from Japanese graphic design**, each with exact colours, free fonts, layout rules and ornaments you build in CSS and SVG, plus the rules of Japanese typesetting and a script that checks the result.

Use it for web pages, app screens and announcement images, in any language. The content can be English; the method (one direction, one device, a strict palette, type set by rule) is what transfers.

Files in this skill:

| File | What it is |
|---|---|
| `reference/directions.md` | The 12 directions: when each fits, palette values, fonts and sizes, grid, ornaments, motion, photos, failures |
| `reference/japanese-typography.md` | Japanese typesetting rules (JLReq) and browser support for each CSS property, read 2026-12-23 |
| `reference/kumihan.css` | Base stylesheet for Japanese text. Paste it first |
| `reference/fonts.md` | Free fonts by role (all checked on Google Fonts), pairing, loading, subsetting |
| `reference/ornaments.md` | CSS/SVG recipes: paper grain, dot screen, misregistration, starburst, seal, leaders, gauges, patterns, speed lines |
| `reference/examples/*.html` | One fictional shop built five ways (letterpress, Showa ad, station signs, strategy guide, magazine). Complete pages to read and adapt |
| `scripts/design-check.mjs` | The checker. Node, no dependencies; uses Chrome if present |

## 手順 / Workflow

Do these five steps in order. Write the answers to steps 1–3 as a comment at the top of the CSS, so the next person (or you, later) can see what the page is trying to be.

### 1. 題材・相手・場面を書く / Write the brief (3 lines)

- **Subject / 題材**: what is it, in plain words? ("a taiyaki stand that has baked one fish at a time since 1974")
- **Audience / 相手**: who looks at this, and what do they need in the first 5 seconds? ("people walking from the station: is it open, what does it cost, where is it")
- **Occasion / 場面**: where is it seen? (phone on the street / desktop at work / a social post / a slide)

Then three adjectives the page must feel like, and **one fact that must be remembered**. If the user gave you none of this, infer it and state your assumption in one sentence; do not stop to ask unless the subject itself is unknown.

### 2. 型を 1 つ選び、理由を 1 文で書く / Pick one direction and say why in one sentence

| # | Direction | Fits | Avoid for |
|---|---|---|---|
| 1 | 活版と余白 Letterpress & ma | craft, tea, inns, galleries, writers | sales, kids, tech |
| 2 | 昭和レトロの広告 Showa retro ad | cheap and cheerful food, local shops, events | luxury, finance, medicine |
| 3 | 駅の案内 Station wayfinding | access info, schedules, dashboards, pricing, docs | stories, luxury |
| 4 | ゲームの攻略本 Strategy guide | catalogues, specs, comparisons, FAQs, onboarding | quiet brands, fewer than ~15 facts |
| 5 | 雑誌の組み Magazine spread | stories, interviews, about pages, portfolios | dense data, checkout |
| 6 | 和菓子の包み紙と家紋 Wrapping paper & crest | gifts, sweets, ceremonies, seasonal pages | casual, technical |
| 7 | 町の喫茶店の品書き Kissaten menu | cafés, bars, bakeries, blogs, newsletters | speed, youth, tech |
| 8 | 少年漫画の表紙 Shonen manga cover | launches, events, games, sport | calm services, B2B |
| 9 | アニメの設定資料集 Settei book | portfolios, specs, design systems, changelogs | glossy brands, sales |
| 10 | 浮世絵の構図 Ukiyo-e composition | travel, places, posters, covers | data, forms |
| 11 | 文房具の売り場 Stationery shelf | tools, education, planners, small-goods shops | heavy topics |
| 12 | 手書き POP Hand-lettered shop POP | sales, staff picks, stalls, notices | premium, long text |

Read the chosen entry in `reference/directions.md` in full, and the matching file in `reference/examples/` if there is one. **One direction per page.** The reason is one sentence that links subject to direction: "A station sign system, because the only thing this page must do is get people from the exit to the counter."

If the user asks for options, build two or three *different directions* of the same content, never three tints of one layout.

### 3. 独自の仕掛けを 1 つ決める / Invent one signature device

One thing on the page that could only belong to this subject, made from the direction's own tools. It is what people remember and screenshot.

- Station signs for a bakery → the opening hours become a **timetable of fresh batches**.
- Strategy guide for a menu → items become **game items with gauges and a "RARE" tag** for the seasonal one.
- Letterpress for a shop → the menu is set **vertically with prices in kanji numerals**.

Test: if you can paste the device onto a different business without changing it, it is decoration, not a device. Try again.

### 4. 作る / Build

1. **Tokens first.** Declare the palette (paper, ink, 1–3 accents; values from the direction), the type roles (display / text / Latin), and the unit `--u` (body size). Everything else refers to these. No colour literal outside `:root` except in SVG data.
2. **Paste `reference/kumihan.css`** when any Japanese text is present, set `<html lang="ja">`, and mark English runs `lang="en"`.
3. **Fonts**: pick from `reference/fonts.md`; one display + one text (+ one Latin). Load with a Google Fonts `<link>`, or self-host subsets with their licence file. Always end stacks with system Japanese fonts.
4. **Layout**: follow the direction's grid. Give the page **one dominant element at least 3× the body size**. Align to an edge or an axis; centring everything is the default look you are leaving.
5. **Ornament**: build it in CSS/SVG from `reference/ornaments.md`. No stock icons, no emoji as icons, no image files for textures. Draw the subject as one simple SVG (a `<symbol>` you can recolour with CSS variables) and reuse it.
6. **Motion**: one or two small things, `transform`/`opacity` only, inside `@media (prefers-reduced-motion: no-preference)`.
7. **Phone**: design the 375px layout on purpose (stack, switch tables to cards, keep the dominant element dominant). Nothing may scroll sideways.
8. **Fictional content**: if you invent a shop, person or product for a sample, label it as fictional on the page. Do not invent prices, awards or reviews for a real business.

**When the content is English** (most pages): keep the structure, palette, grid and ornaments of the direction; set the text in the Latin companions listed for it. Add Japanese only if it is real, short and correct for the subject (a shop's actual name, a label with its translation beside it). Never use "Asian-style" Latin fonts, and never sprinkle kanji you have not checked.

### 5. 点検する / Check

```sh
node scripts/design-check.mjs path/to/page.html --shot shots/
```

Fix every `FAIL`. For every `WARN`, fix it or be able to say in one line why it is intended (for example: "13 colours, because each menu item has a line colour"). Then **open the screenshots in `shots/` and look at them** at both widths: the script cannot tell whether the page has a point of view. Compare against the acceptance list below.

## 合格の条件 / Acceptance

A page made with this skill is done when all of these are true. Each can be checked by eye or by the script.

1. `design-check.mjs` reports **0 FAIL**, and every remaining WARN has a one-line reason. / 点検スクリプトの FAIL が 0 で、残した WARN には 1 行の理由がある。
2. At **375px wide nothing scrolls sideways**, no text is under 10px, and the page still has one clearly dominant element. / 幅 375px で横にはみ出さず、10px 未満の字がなく、主役が 1 つはっきり見える。
3. **All text passes contrast**: 4.5:1, or 3:1 for large text. / 文字のコントラストが 4.5:1(大きい字は 3:1)以上。
4. Shown only a screenshot, a person can **name the one direction** it follows; it is not a mix. / スクリーンショットだけを見た人が、どの型かを 1 つ言える(混ざっていない)。
5. The palette is **paper, ink and at most 3 accents** (more only where colour is a code), with **no purple gradient, no glass, no glow, no emoji headings, no row of identical rounded cards**. / 色は紙・墨・差し色 3 つまで(色を符号に使うときだけ増やせる)。紫のグラデーション・ガラス・光・絵文字の見出し・同じ角丸カードの並びがない。
6. Type uses **at most 3 families and 9 size steps**, and the largest text is **at least 3× the body size**. / 字体は 3 種まで、大きさは 9 段まで、いちばん大きい字は本文の 3 倍以上。
7. There is **exactly one signature device**, you can point to it, and it would not make sense on another business. / 独自の仕掛けが 1 つあり、指させて、ほかの題材には流用できない。
8. Japanese text follows the rules: `lang="ja"`, no line starts with 、。ー or small kana, no slanted (fake italic) Japanese, body line-height 1.7–2.0, lines of at most ~40 characters. / 和文は決まりどおり:`lang="ja"`、行頭に 、。ー・小さいかながない、斜めにした和文がない、本文の行送り 1.7〜2.0、1 行 40 字ほどまで。
9. **No cliché and no costume**: no torii, cherry blossom, red sun, ninja or random kanji unless the subject is that thing; no real brand, crest, character or sign copied; invented shops and people are labelled fictional. / 鳥居・桜・赤い丸・忍者・意味のない漢字で「日本風」にしていない。実在のブランド・家紋・キャラ・看板を写していない。架空のお店や人は架空と書いてある。

## 「日本風」を安く扱わない / Respect, not costume

"Japanese design" here means **methods** (how a page is composed, set and printed), not **motifs**.

- Do not signal Japan with torii gates, cherry blossom, Mt Fuji, the great wave, a red disc, geisha, ninja, lanterns or bamboo. If the subject is literally a shrine or a hanami event, draw that one thing well; otherwise leave them out. The checker flags the common ones.
- A red circle on white or on rays reads as a flag. Do not use it as a generic background shape.
- **Family crests (家紋), shrine crests and seals belong to someone.** Design an original simple mark; never copy a historic crest for decoration.
- Do not imitate a specific living brand, railway operator, magazine, game or manga: borrow the *system* (colour as code, timetable, edge tabs), invent your own content, codes and names.
- Japanese text must be real Japanese with correct meaning, set by the rules in `reference/japanese-typography.md`. No machine-garbled phrases, no kanji as texture. If you cannot verify a phrase, leave it out or put the English beside it.
- No fake brush or "chopstick" Latin fonts.
- Eras carry meaning. "Showa retro" is nostalgic and warm for food and local shops; it is wrong for a memorial or anything about the war years. Match the era to the subject.

## AI っぽい印と、その代わり / AI tells and what to do instead

| Tell (the checker's name) | Do this instead |
|---|---|
| Purple/indigo gradient | Flat inks from the direction's palette. A gradient is allowed only where the direction names one (the single sky band in ukiyo-e) |
| Glass (backdrop blur) | Solid paper and ink surfaces, separated by rules or frames |
| 3+ identical rounded cards in a row | A ruled table, a list with leaders, or blocks of *different* size and weight |
| Emoji in headings / as icons | An SVG mark drawn for the subject, or type alone |
| Default font only (Inter, system, Noto Sans) | The direction's display face for the one big thing |
| Everything centred | An edge or an axis; hang blocks from the top or stand them on the bottom |
| Gradient-filled text, neon glow | One solid ink; hard offset shadows (no blur) where the direction prints out of register |
| Soft grey shadow under everything | No shadow, or a hard offset shadow in a second ink |
| Hero + three features + CTA, whatever the subject | The structure of the direction: a sign system, a spread, a flyer, a guide page |
| Pill badges everywhere | Reversed labels, boxed words, circled characters, tabs |

## 和文の組版の要点 / Japanese typesetting in ten lines

Full rules, sources and the browser-support table are in `reference/japanese-typography.md`.

```css
html { line-break: strict; overflow-wrap: anywhere; font-synthesis: none;
       text-spacing-trim: space-first; text-autospace: normal; }       /* last two: enhancements, see support table */
p    { line-height: 1.9; text-align: justify; max-inline-size: 38em; } /* ≤ 40 characters per line */
h1, h2, h3 { font-feature-settings: "palt"; letter-spacing: .04em; text-wrap: balance; word-break: auto-phrase; }
em   { font-style: normal; text-emphasis: filled dot; }                 /* Japanese has no italic */
.tate { writing-mode: vertical-rl; inline-size: 24em; }                 /* vertical text needs a height */
.tate h1 { font-feature-settings: "vpal"; }
.tcy  { text-combine-upright: all; }                                    /* <span class="tcy">11</span>時 */
ruby rt { font-size: .5em; }
```

1. `<html lang="ja">`, always. English runs get `lang="en"`.
2. Never `word-break: break-all`. Kinsoku comes from `line-break: strict`.
3. Body line-height 1.7–2.0; lines ≤ 40 characters (≤ 52 vertical).
4. `"palt"` on headings and labels only, never on body text.
5. No italic, no faked bold: load the real weight, or use 圏点 (emphasis dots), 「」 or colour.
6. Latin font first in the stack, Japanese second, system Japanese last.
7. Vertical text: first block at the top right; two-digit numbers with `text-combine-upright`, others as kanji numerals; use logical properties.
8. Ruby is half size; keep line-height ≥ 1.8 where it appears.
9. Wide tracking (.2–.6em) is for short labels; add the same `text-indent` when centred.
10. Do not use `text-wrap: pretty` on Japanese (open WebKit bug); `balance` is fine for headings.

## 告知の画像 / Announcement images

Build the image as an HTML page at the exact size, then let Chrome photograph it. The same directions and checks apply.

| Use | Size (px) |
|---|---|
| Link preview (OGP) | 1200 × 630 |
| Square post | 1080 × 1080 |
| Portrait post | 1080 × 1350 |
| Story / vertical video cover | 1080 × 1920 |
| Video thumbnail | 1280 × 720 |

```sh
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"     # or google-chrome / chrome.exe
"$CHROME" --headless=new --user-data-dir="$(mktemp -d)" --hide-scrollbars --window-size=1200,630 \
  --force-device-scale-factor=2 --virtual-time-budget=3000 --screenshot="$PWD/card.png" "file://$PWD/card.html"
```

`body { margin:0; width:1200px; height:630px; overflow:hidden }`. Text in an image must be bigger than on a page: the smallest text at least 1/30 of the image height, the main line at least 1/6. One message per image. Keep 5% clear on every side (platforms crop). The output is 2× (2400 × 1260); scale down if a platform needs the exact size.

## 点検スクリプト / The checker

```sh
node scripts/design-check.mjs page.html                # table of checks, exit 1 if any FAIL
node scripts/design-check.mjs page.html --shot shots/  # also saves mobile-375.png and desktop-1280.png
node scripts/design-check.mjs page.html --json         # for tools
node scripts/design-check.mjs https://example.com/     # a live URL works too
```

Node 18+ with no packages. With Chrome installed (found automatically, or set `CHROME_PATH`) and Node 22+, it also loads the page at 375px and 1280px; otherwise those rows say `SKIP`.

| Group | What it measures | FAIL | WARN |
|---|---|---|---|
| Colour | distinct colours, hue families (from CSS, custom properties resolved) | — | > 12 colours; > 4 hue families |
| AI tells | purple/indigo gradient, glass, emoji headings, 3+ identical rounded cards in a row | any | gradient text, glow, emoji icons, default font only, > 60% centred, clichés |
| Type | font families, size steps (sizes within 7% count as one), largest ÷ most common size | ≥ 6 families | 4–5 families; > 9 steps; largest < 3×; text < 10px on a phone |
| Japanese | `lang`, `break-all`, `line-break: strict`, body line-height, line length, italic, `palt` on body | `lang` missing or not `ja` | the rest |
| Rendered | console errors, sideways overflow at 375 and 1280, contrast of every text element (WCAG AA), tap targets | errors, overflow, low contrast | small tap targets, clipped text |

Limits you should know: contrast is not judged for text over images or SVG shapes, or for outlined and hard-shadowed display type (the report counts them; check those by eye). It reads one page state: for tabs or themes, run it once per state. It does not judge taste.

## よくある失敗 / Common failures

| Symptom | Cause | Fix |
|---|---|---|
| Still looks generic | direction used as a colour theme on the old hero + cards layout | rebuild the *structure* from the direction's "Grid & space" |
| Looks like a costume | motifs instead of method | remove motifs; keep palette, type and grid; see the respect rules |
| Two directions fighting | mixed tools | choose one; borrow at most one small tool |
| Kanji look wrong / Chinese | no `lang="ja"` or a pan-CJK font | set `lang`, use a JP family |
| Smeared heavy headline | bold faked on a one-weight display font | `font-weight: 400` on it, `font-synthesis: none` |
| Vertical block is one endless line | no `inline-size` on the vertical element | set its height in `em` |
| Page scrolls sideways on phones | fixed widths, long unbroken strings, vertical blocks too tall | `min-width: 0` on grid children, `overflow-wrap: anywhere`, smaller `inline-size` under 640px |
| Display font unreadable when small | heavy faces clog below ~1.25× body | use the text face for small labels |
| Checker says contrast FAIL on a decorative label | it is still text | darken the colour; decoration that carries words must be readable |
| Web font missing in the screenshot | photographed before fonts loaded | wait for `document.fonts.ready` / use `--virtual-time-budget` |
| Fonts blocked offline or by policy | Google Fonts link only | self-host subsets with the OFL text (`reference/fonts.md`) |
| Colours multiply while editing | literals outside `:root` | every colour is a token; the checker counts them |

## 見本について / About the examples

`reference/examples/` holds the five demo pages for one **fictional** shop (たい焼き うろこ堂). They load fonts from Google Fonts; offline they fall back to system Japanese fonts. Copy structure and technique from them, not the content. The picture of the fish is one inline `<symbol>` recoloured per page with `--t-fill`, `--t-ink`, `--t-rim`, `--t-w`.
