# 方向の型 12 / Twelve directions

Pick **one**. Each entry gives you tokens you can paste and rules you can check. Sizes are multiples of the body size (`1u` = body, usually 15–16px on desktop, 14–15px on phones). Every font named here is free on Google Fonts under the SIL OFL 1.1 (checked 2026-12-23; see `fonts.md`).

Complete pages for directions 1–5 are in `examples/` (the same fictional shop five ways). Read the one closest to your pick before you write code.

| # | Direction | Mood in three words | Signature tools |
|---|---|---|---|
| 1 | 活版と余白 Letterpress & ma | quiet, old, exact | vertical Mincho, hairlines, one red seal |
| 2 | 昭和レトロの広告 Showa retro ad | loud, cheap, warm | ultra-heavy Gothic, 3 spot inks out of register, starburst price |
| 3 | 駅の案内 Station wayfinding | clear, public, calm | colour as code, numbered symbols, timetable grid, bilingual pairs |
| 4 | ゲームの攻略本 Strategy guide | dense, eager, playful | data tables, gauges, map, tips, edge tabs |
| 5 | 雑誌の組み Magazine spread | literary, confident, airy | vertical headline + horizontal data, one spot ink, running head |
| 6 | 和菓子の包み紙と家紋 Wrapping paper & crest | formal, seasonal, soft | repeated small pattern, a crest, paper label (題箋) |
| 7 | 町の喫茶店の品書き Kissaten menu | brown, slow, kind | ruled menu, dotted leaders, rounded old Gothic, cream and coffee |
| 8 | 少年漫画の表紙 Shonen manga cover | fast, hot, crowded | slanted giant title, speed lines, stacked blurbs, issue number |
| 9 | アニメの設定資料集 Settei book | technical, pencil, backstage | model-sheet grid, colour chips with codes, hand notes, stamps |
| 10 | 浮世絵の構図 Ukiyo-e composition | flat, cropped, bold | huge cut-off foreground, flat colour bands, title cartouche |
| 11 | 文房具の売り場 Stationery shelf | neat, pastel, precise | ruled paper, index tabs, sticker labels, graph grid |
| 12 | 手書き POP Hand-lettered shop POP | hasty, friendly, bargain | marker lettering, yellow card, red underline, tilted cards |

---

## 1. 活版と余白 / Letterpress & ma

**Fits**: craft food, tea, sake, inns, galleries, a writer's site, anything that wants to feel made slowly. **Avoid**: sales, children, tech products, long pages of UI.

- **Colour** — paper `#f3efe4`, ink `#23211d`, second ink `#6d675b` (captions only), rule `#bdb6a6`, one seal red `#b8371f` used once or twice. Nothing else.
- **Type** — one Mincho family: Shippori Mincho (400/500) or Zen Old Mincho. Latin: Cormorant Garamond or EB Garamond, small caps for labels. Name 6–10u at weight 500; tagline 1.75u; body 1u, line-height 1.9–2.0; captions 0.8u with letter-spacing .3em. Body tracking 0; labels .3–.6em.
- **Grid & space** — set the name vertically on the right edge, let it run the full height. Hang the other blocks from the top or stand them on the bottom; never centre them. At least 40% of the page is empty. Count every gap in body-size units (1u, 2u, 4u).
- **Ornament** — hairlines (1px) between columns of a vertical list; a seal drawn in SVG with a rough edge (`feTurbulence` + `feDisplacementMap`, see `ornaments.md`); paper grain as an SVG noise data-URI at 8–10% alpha. No shadows except a 1px white text-shadow below the name to suggest the bite of type.
- **Motion** — the seal stamps once (scale 1.5 → 1 in .5s). Nothing else moves.
- **Photos** — rarely. If used: one, monochrome, small, with a caption in the "第一図" style. A line drawing is better.
- **Fails** — Mincho set in pure black on pure white; text centred; more than one red thing; prices in half-width digits inside vertical text (use kanji numerals or `text-combine-upright`); tiny grey text below 4.5:1.

## 2. 昭和レトロの広告 / Showa-era retro ad

**Fits**: cheap and cheerful food, local shops, sales, events, sento, festivals, retro games. **Avoid**: luxury, medicine, finance, anything that must feel new.

- **Colour** — three spot inks on cream: paper `#f2e4c0`, red `#d2381d`, navy `#1c2a54`, mustard `#eeb42b`, off-white `#fffaf0` for reversed text. No black, no grey.
- **Type** — display: Dela Gothic One (or RocknRoll One, Reggae One for a brush feel); text: Zen Kaku Gothic New 700. The catchphrase is 8–9u, slanted with `transform: skewY(-4deg)`; prices 2.5u; labels 0.75–1u bold with letter-spacing .2–.4em. Do not set Dela below 1.25u: it clogs.
- **Grid & space** — a thick frame (0.3rem navy) with a hairline inside it; a red band across the top; two columns (hero 57 / price list 43); a mustard band at the foot. Fill the sheet; leave almost no empty space.
- **Ornament** — misregistration: give big type a hard offset shadow in another ink (`text-shadow: .055em .055em 0 navy`), and draw illustrations as two layers (flat colour plate shifted 2% from the line plate). Starburst price badge (SVG polygon, 18 points). Dotted leaders. Reversed labels (navy box, mustard text). Words in circles. A dot screen on the paper (`radial-gradient` 5px).
- **Motion** — the badge jitters in 2 steps (`steps(2)`), steam rises. Motion should look like a cheap sign, not like easing.
- **Photos** — convert to one ink (CSS `filter: grayscale(1) contrast(1.4)` + `mix-blend-mode: multiply` over a colour) and add a coarse dot screen. Never full colour.
- **Fails** — gradients; soft shadows; more than 3 inks; a retro font used for body text; a red disc behind everything (reads as a flag, see the respect rules).

## 3. 駅の案内の仕組み / Station wayfinding

**Fits**: access and opening information, dashboards, schedules, pricing, documentation, anything where nobody should get lost. **Avoid**: stories, luxury, anything emotional.

- **Colour** — colour is a code. Wall `#e6e7e4`, sign panel `#1f2b38`, white board `#fdfdfb`, ink `#14181d`, **yellow `#f5c400` only for "the way to go"** with black text, one line colour for the brand (`#c8460e`), and one colour per category (e.g. `#c8372d #b07c00 #4c8a22 #2577b8 #7b5a3a`). Every colour must be dark enough for white numerals (≥3:1) or carry black text.
- **Type** — Zen Kaku Gothic New 700 (or BIZ UDPGothic 700, built for legibility). Latin and numerals: Helvetica/Arial or Overpass. Always pair Japanese with English below it at 55–60% size. Scale: 0.75 / 0.875 / 1 / 1.25 / 1.5 / 2 / name 5u. Line-height 1.2–1.35 (signs are not paragraphs).
- **Grid & space** — rectangular panels on a 12-column grid with one gap size. Radius 2–3px. Each panel has a title bar: Japanese left, English right. Numbers in circles, codes in rounded squares, arrows drawn with one stroke weight.
- **Ornament** — station-name board (kana above, name, romaji, a colour band with the previous and next stop); timetable (hour column, minutes); route line with stops; pictograms as 32px SVG at one stroke width. No decoration that does not point somewhere.
- **Motion** — an arrow nudges, the "you are here" dot pulses. Under 2s loops, small.
- **Photos** — none inside panels. If needed, full-bleed behind a panel, darkened.
- **Fails** — copying a real operator's sign exactly (keep it generic; invent your own line codes); colours used for mood; thin weights; centred paragraphs; yellow used for anything other than direction.

## 4. ゲームの攻略本 / Strategy guide

**Fits**: menus and catalogues with many facts, comparisons, onboarding, FAQs, product specs, community pages. **Avoid**: quiet brands, legal or medical content, pages with fewer than ~15 facts (it needs density).

- **Colour** — process-ink brights on warm white: paper `#fffdf4`, black `#1b1b1f`, cyan `#006fa8` (dark enough for white text), magenta `#e4006d`, yellow `#ffe24a`, pale yellow `#fff6c2` for zebra rows. Green only for "OK/safe".
- **Type** — title: Dela Gothic One with a black outline (`-webkit-text-stroke: .06em; paint-order: stroke fill`) and a hard shadow; labels: M PLUS Rounded 1c 900; text: Zen Kaku Gothic New 700. Body 1u with line-height 1.45–1.5 (dense on purpose), labels 0.75u, item names 1.25u, numerals 1.5u, title 4u.
- **Grid & space** — small gaps (0.8–1rem). Every block has a heading bar: diamond bullet, label, English pill, hatched tail. Boxes have a 2px black border and a hard offset shadow in cyan. Page furniture: stage badge, folio, a strip of edge tabs (ツメ) with the current chapter lit.
- **Ornament** — gauges (5 skewed cells), stars (★ and ☆, never grey stars), "RARE" tags tilted −4°, highlighter (`linear-gradient(transparent 55%, yellow 55%)`), numbered tips with cut corners (`clip-path`), a mini map drawn in SVG with numbered waypoints and a dotted route, a mascot with a speech bubble.
- **Motion** — the goal marker blinks in 2 steps, the mascot bobs.
- **Photos** — small, in bordered frames with a numbered caption, like screenshots.
- **Fails** — imitating a real game's UI, characters or logo; low density; pastel versions of the colours; tables that overflow on phones (turn each row into a small card under 600px).

## 5. 雑誌の組み / Magazine spread

**Fits**: stories, interviews, about pages, features, portfolios, long reads. **Avoid**: dense data, checkout flows.

- **Colour** — paper `#f6f3ec`, ink `#16171b`, one spot ink for pictures and labels (ultramarine `#1c3fa8`; or persimmon `#c8501e`; pick one), grey `#5e5f66` for folios.
- **Type** — headline: Mincho 700 (Shippori Mincho 700/800, Zen Old Mincho 900), vertical, 2 lines, 5–6u, line-height 1.16, with `font-feature-settings: "vpal"`. Lead: Gothic 700 in the spot ink, 1.06u, line-height 1.85. Body: Mincho 400, vertical, 1u, line-height 1.95, justified, 25–30 characters per line. Data and captions: Gothic 700 0.72–0.9u, horizontal. Numerals and Latin: a Didone (Bodoni Moda, italic for the big issue number).
- **Grid & space** — three zones: headline (far right), body (middle), pictures and data (left, horizontal). A running head and a folio line, each with a hairline. The picture bleeds off one edge.
- **Ornament** — a "特集" tab; tate-chu-yoko for two-digit numbers; ruby on hard words; a dot screen behind the picture; a thick rule (0.3rem) on top of the data box; dotted leaders in price lists.
- **Motion** — the picture drifts a few degrees over 7s. Nothing else.
- **Photos** — large and cropped hard; one per screen; duotone in the spot ink.
- **Fails** — vertical body text longer than about 600 characters on a phone (switch long articles to horizontal under 640px); fake italic on Japanese; headline centred; more than one spot ink.

## 6. 和菓子の包み紙と家紋 / Wrapping paper & crest

**Fits**: gifts, sweets, tea, ceremonies, seasonal campaigns, invitations. **Avoid**: anything casual or technical; a brand with no real crest should use a simple original mark, not a historic family's.

- **Colour** — traditional names with values: 生成 `#f4efe3` (paper), 墨 `#2b2a28`, 小豆 `#7b3b3a`, 抹茶 `#7a8f3c`, 藤鼠 `#9a93a8` or 浅葱 `#4f9aa3`, 金茶 `#c08a2d`. Use paper + ink + one or two of these.
- **Type** — Zen Old Mincho or Shippori Mincho for names; Zen Antique for a label; Kaisei Tokumin for softer text. Name 3–4u with letter-spacing .2em, inside a paper label (題箋): a white vertical strip with a hairline border.
- **Grid & space** — the pattern is the hero: one small motif (20–40px) repeated edge to edge at low contrast, with the label strip laid over it off-centre (about one third from the right).
- **Ornament** — patterns in SVG `<pattern>` or CSS gradients: 青海波 (overlapping arcs), 麻の葉 (hemp leaf: six-pointed star grid), 市松 (checks), 七宝 (interlocking circles), 縞 (stripes). A crest: a circle 1.5× stroke with one simple original shape inside. A paper band (帯) and a cord (水引) drawn as two thin lines.
- **Motion** — the pattern shifts 1 tile over 20s, or none.
- **Photos** — the product from directly above on plain paper, with a soft natural shadow.
- **Fails** — using a specific real family crest or shrine crest for decoration; high-contrast patterns that fight the text; gold gradients (use one flat 金茶).

## 7. 町の喫茶店の品書き / Kissaten menu

**Fits**: cafés, bars, bakeries, record shops, small hotels, personal blogs, newsletters. **Avoid**: speed, youth, tech.

- **Colour** — cream `#f5ecd7`, coffee `#3b2a20`, burgundy `#7c2b2b`, bottle green `#2f4b3c`, butter `#e9c46a`. Dark mode is natural here: coffee as background, cream as ink.
- **Type** — Kaisei Opti or Kaisei Decol (old-style, rounded serifs) for item names; Zen Maru Gothic 500/700 for text; Latin: Limelight or Abril Fatface for the sign, Courier Prime for prices. Menu item 1.25u, price 1.25u, section 0.875u with .4em tracking, sign 4u.
- **Grid & space** — a framed card (double rule: 3px + 1px, with small corner ornaments), two columns of items, each row: name, dotted leader, price. Sections separated by a short centred rule with a diamond.
- **Ornament** — dotted leaders (`border-bottom: 2px dotted`), a coffee-cup or siphon line drawing in SVG, "本日の…" on a tilted paper slip, a scalloped awning stripe along the top (`repeating-linear-gradient` + `radial-gradient` scallops), prices in `¥` + old-style numerals.
- **Motion** — steam; a neon-less sign that flickers once on load at most.
- **Photos** — warm, slightly dark, with a thin cream border, like prints on a wall.
- **Fails** — "vintage" textures as images; script fonts for Japanese; brown text on darker brown below 4.5:1.

## 8. 少年漫画の表紙 / Shonen manga cover

**Fits**: launches, events, game pages, sports, campaigns with one big message. **Avoid**: calm services, B2B, anything where reading order matters (covers shout everything at once).

- **Colour** — white, black `#111`, red `#e60012`, yellow `#ffe100`, cyan `#00a0e9`. Flat. Black outlines around everything.
- **Type** — title: Dela Gothic One or Rampart One (outlined 3D), 10–14u, slanted (−6° skew + −3° rotate), white fill, black stroke, red hard shadow. Blurbs: RocknRoll One or Reggae One 1.5–2.5u in boxes. Small text: Zen Kaku Gothic New 700. Numerals huge (issue number, price) in Anton or Bebas Neue.
- **Grid & space** — one diagonal axis. Title top-left over the image; blurbs stacked down the right edge at different angles (±3°); a strip of small info along the bottom. Overlap on purpose; the grid is felt, not seen.
- **Ornament** — 集中線 speed lines (`repeating-conic-gradient` masked by a radial gradient), jagged speech bursts (SVG polygon), halftone tone fills, parallelogram labels (`transform: skewX(-12deg)`), "新連載!" style corner flashes.
- **Motion** — title slams in (scale 1.4 → 1 with overshoot, .35s); speed lines rotate very slowly.
- **Photos** — a cut-out subject breaking the frame of the title (z-index above part of it), with a thick white then black outline (`filter: drop-shadow` ×4).
- **Fails** — using real magazine logos, real characters or their art style closely; too few elements; soft colours; everything horizontal.

## 9. アニメの設定資料集 / Settei (production notes) book

**Fits**: portfolios, character or product specs, design systems, behind-the-scenes, changelogs. **Avoid**: finished-and-glossy brands; sales pages.

- **Colour** — copy-paper white `#fbfaf6`, pencil grey `#4a4a4f`, blue pencil `#3f6fb5`, red pencil `#d2452f` for corrections, and colour chips of the subject itself.
- **Type** — labels: Zen Kaku Gothic New 500/700 small (0.75u) with .1em tracking, in boxes; hand notes: Zen Kurenaido or Yomogi (handwriting) in blue or red, rotated −2° to 2°; codes: M PLUS 1 Code or IBM Plex Mono. Title plain and small (1.5u): the drawings are the hero.
- **Grid & space** — a sheet with a header table (作品名 / 名称 / No. / 日付 / 担当, each a labelled cell), then figure cells on a visible light-blue grid. Generous white inside cells.
- **Ornament** — colour chips (squares with a 1px outline and a code under each: 通常 / 影 / ハイライト), dimension lines with arrows and numbers, registration marks (トンボ) at the corners, punched holes at the top edge (three circles), stamps like "決定稿" in a red rounded box, tilted 5°, hand-drawn arrows (SVG paths with slight wobble).
- **Motion** — notes draw on (`stroke-dashoffset`), stamps thump once.
- **Photos** — turn-arounds (front/side/back) in equal cells; or product angles treated the same way.
- **Fails** — handwriting font for more than short notes; copying a studio's real sheet layout or characters; too polished (no shadows, no gradients).

## 10. 浮世絵の構図 / Ukiyo-e composition

**Fits**: travel, places, seasonal landing pages, posters, covers. **Avoid**: data, forms; and never as a costume for an unrelated product.

- **Colour** — flat and few: paper `#efe6d2`, Prussian blue `#1f3f6b` (ベロ藍), indigo dark `#16233a`, vermilion `#c8432b`, yellow ochre `#d9a441`, soft green `#7d9a6b`. One gradation only: a horizontal band fading at the top of the sky (ぼかし): `linear-gradient(#1f3f6b, transparent 30%)`.
- **Type** — Shippori Mincho B1 (inked, slightly rough) or Yuji Syuku (brush-like) for the title, vertical, in a cartouche (a narrow coloured rectangle with a hairline, top right). Text: Zen Old Mincho. Keep type small against the picture: title 3u.
- **Grid & space** — the lesson is composition, not motifs: (1) a huge foreground object cut off by the frame, (2) a low or very high horizon, (3) a strong diagonal, (4) large empty flat areas, (5) the subject small in the distance. Build it from SVG shapes with flat fills and one outline colour.
- **Ornament** — title cartouche; a small red seal; outline strokes of even weight in indigo; wood-grain or paper texture at 6% alpha; pattern fills for water or rain as parallel lines.
- **Motion** — parallax between foreground, middle and far layers (3 layers, translate only); rain lines falling.
- **Photos** — posterise to 4–5 flat colours and add the outline, or do not use photos.
- **Fails** — pasting the famous wave, Mt Fuji, cranes or cherry blossom because "Japan"; gradients everywhere; drop shadows; faux-brush Latin fonts.

## 11. 文房具の売り場 / Stationery shelf

**Fits**: productivity tools, note apps, education, planners, shops with many small products, personal sites. **Avoid**: heavy or dramatic topics.

- **Colour** — notebook white `#fbfbf7`, graphite `#33363b`, rule blue `#9fc3e6`, margin red `#e36a6a`, and a set of muted label colours used as categories: `#f2c94c` `#7fb7a4` `#f2a07b` `#8aa6d6`. Soft but never pastel-on-pastel: text stays graphite.
- **Type** — Zen Maru Gothic 500/700 or Kiwi Maru; labels in Zen Kaku Gothic New 700 0.75u; numbers in M PLUS 1 Code. Hand-written price tags in Klee One (pen-like, textbook hand). Body 1u, line-height 1.8, snapped to the ruled lines (`line-height` = rule spacing).
- **Grid & space** — a visible 5mm graph grid or 7mm rules as the background (`linear-gradient` lines), a red margin line at the left, everything aligned to the rules. Products in a strict shelf grid with equal cells and a price label under each. Index tabs along the top or right.
- **Ornament** — sticker labels (rounded 4px, 1px outline, small perforated edge), washi-tape strips (semi-transparent colour bar rotated −2° with zig-zag ends via `clip-path`), punched holes, a paper clip in SVG, checkbox lists, a ruler along one edge with tick marks.
- **Motion** — a tab slides out on hover, checkboxes tick with a pen stroke.
- **Photos** — objects shot from above on white, cut out, aligned to the grid, with tiny hard shadows.
- **Fails** — handwriting font for body; grid lines too dark (keep them at 25–35% of ink); rounded cards with soft shadows (it turns into the default AI look).

## 12. 手書き POP / Hand-lettered shop POP

**Fits**: sales, staff picks, food stalls, bookshop recommendations, community notices. **Avoid**: premium brands, long text.

- **Colour** — yellow card `#ffe94d`, white card `#ffffff`, marker black `#1a1a1a`, marker red `#e5281e`, marker blue `#1f5fbf`, on a shelf-edge grey `#d9d9d6` or kraft `#c9a66b` background.
- **Type** — Yusei Magic (marker), Potta One or Darumadrop One (fat brush), Mochiy Pop One for prices; never more than two of them. Price digits 6–8u in red with the yen sign or 円 at 40%; item 2u; reason text 1u, line-height 1.6. Rotate each line −2° to 2°; lines may grow or shrink to fill the card width.
- **Grid & space** — cards, each one a different size, tilted ±3°, overlapping a little, pinned or taped. Inside a card: reason on top (small), item (medium), price (huge), unit (small).
- **Ornament** — red wavy underline (SVG path), double underline, ◎ and ★ drawn by hand (SVG, slightly irregular), bursts ("おすすめ!", "本日限り"), fluorescent marker swipe (`linear-gradient` with rough ends via an SVG filter), tape corners, shelf rail along the bottom.
- **Motion** — cards wobble 1° when the pointer passes; a new card drops in with a small bounce.
- **Photos** — small cut-outs stuck on the card, slightly rotated.
- **Fails** — perfectly aligned cards; more than 3 marker colours; marker fonts below 1u; everything the same size (POP works because the price shouts).

---

## 型を混ぜない / Do not mix

A page with a station-sign header, a Showa starburst and a letterpress footer has no direction. If two fit, pick the one whose **Avoid** line is further from your subject, and borrow at most one small tool from another (say so in a comment).
