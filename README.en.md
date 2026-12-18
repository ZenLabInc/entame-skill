# Entame Skill — Claude Code skills for making games, anime, and music videos

[日本語](README.md)

A static site that hosts the skills made on ZenLab Inc.'s three Japanese YouTube channels (game development, anime and manga, music and video). Viewers copy a skill and paste it into Claude Code to install it. Served at https://entame-skill.jp.

## Project status

Live. The top page is edited directly in this repository. Each section folder is generated and pushed automatically by a private production repository; do not edit those folders by hand (the next export overwrites them).

## Features

- The top page (`/`) lets you find skills (filtered live by words and section) and links to the skill lists of the three sections
- Each skill page turns the skill files into one block of text that can be copied; pasting it into Claude Code creates `~/.claude/skills/<name>/`

## Requirements

- A browser to view
- Python 3 to preview locally (static files only)

## Setup

```sh
git clone https://github.com/ZenLabInc/entame-skill.git
cd entame-skill
python3 -m http.server 8000
```

Open http://localhost:8000/ to see the top page.

## Usage

Cloudflare Pages publishes `main` automatically on push (no build, output directory `/`).

## Configuration

There is no configuration file. Page views are counted with Cloudflare Web Analytics (the beacon token is a public value, not a secret).

## Project layout

| Path | Purpose | Written by |
|---|---|---|
| `index.html` | Top page (mascots and one line, search box, section filter, skill cards, one-line how-to) | Edited by hand here |
| `assets/site.css` | The design system shared by the top page and all three sections | Edited by hand here |
| `assets/site.js` | The copy button, skill search, and the "new skills" list on the top page | Edited by hand here |
| `assets/favicon.svg`, `apple-touch-icon.png`, `og.png` | Icons and the social preview image of the top page | Edited by hand here |
| `game/` | Skills for game parts | `tools/site.py --push` in the production repo `make-games-ch` |
| `anime/` | Skills for anime and manga | `tools/site.py --push` in the production repo `anime-manga-ch` |
| `music-video/` | Skills for music and video | `tools/site.py --push` in the production repo `music-video-ch` |

Each production repository replaces only its own folder and pushes; it never touches the other folders.

### Design rules

- **Few words, usage obvious at a glance** (a middle-schooler should not get lost). Visible copy is short and plain. Technical terms (folder paths, file names, the skill's ASCII name, key names) stay out of the primary UI
- Pattern: the first screen is mascots, one line, and one button (the Duolingo / Apple pattern); below it, a large search box, section filter chips, and image-first cards (the Figma Community / Framer Marketplace pattern)
- White base with large, soft-gray rounded tiles. One accent color, indigo `#4f46e5`, plus a faint per-section tint on section tiles. Text is slate `#0f172a`, Noto Sans JP. No pure black, neon, or glass effects
- No decoration (colored headline text, dotted backgrounds, rows of small badges, ornamental numbering, long explanatory paragraphs). Mascots and video thumbnails carry the page
- The CSS and JS are hand-written, with no build step and no libraries (Cloudflare Pages serves the repository as is). Icons are Lucide (MIT) line icons inlined in the HTML
- Section pages differ only by the accent color in `<body style="--acc:#xxxxxx">` and the mascot image. Everything else comes from `assets/site.css`
- The production repositories emit HTML that uses the class names in `assets/site.css` (`.hd`, `.chero`, `.find`, `.chips`, `.dhero`, `.card`, `.steps`, `.use`, `.more`, `.ft`, ...). **When you rename a class, update `tools/site.py` in all three production repositories too**
- A copy button is any element with `data-copy="#t"`; it copies the exact text of the element with `id="t"` (which sits collapsed inside the "中身を見る" disclosure)
- The "⚠ バグ多め" (buggy) badge is `.badge-bug` (background `#fde68a`, text `#78350f`, border `#b45309`); the caution box is `.warn` (background `#fef3c7`). Shared by all sections

### Search

The search box and section chips on the top page (the `data-find` block) read `skills.json` of the three sections (a list of skills written by the production repository) via `assets/site.js`, build the cards, and filter them live by the typed words and the chosen section. A section that cannot be read is skipped. The YouTube links also come from these files.

The search box on a section page filters the cards already in the HTML. The chips there are links to the other section pages.

The search button in the header (`data-search`) moves to the search box when the page has one; otherwise (on a skill page, for example) it opens a search dialog that reads the same `skills.json` files. There is no build step.

### Reserved for later

The site is designed to grow into a place where skills run through a paid MCP server and creators upload skills and share revenue. Only the layout slots exist today: the right side of the header (`.hd-act`, currently just search), the area under a card (`.card-body`, for price, author, and run counts), the "how to use" block on a skill page (`.use`, which holds one `.use-item` per method), and the details disclosure. There is no billing, login, or upload yet, and the site shows no placeholder buttons, prices, or user counts.

## Verification

There is no build. Run `python3 -m http.server` locally and check, at desktop width and at phone width (375px), that the top page and each section open, that links work, and that the copy button on a skill page copies the text.

## Data, safety, and limitations

- The only data sent to an external service is page-view measurement by Cloudflare Web Analytics. Fonts are loaded from Google Fonts, and video thumbnails from YouTube (`i.ytimg.com`)
- Nothing here incurs charges
- Read a skill before pasting it. Results depend on Claude Code and the user's environment

## License

Copyright of the pages and skill texts belongs to ZenLab Inc. A license has not been chosen yet.

Operated by [ZenLab Inc.](https://zenlab.co.jp)
