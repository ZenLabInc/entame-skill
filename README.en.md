# Entame Skill — Claude Code skills for making games, anime, and music videos

[日本語](README.md)

A static site that hosts the skills made on ZenLab Inc.'s three Japanese YouTube channels (game development, anime and manga, music and video). Viewers copy a skill and paste it into Claude Code to install it. Served at https://entame-skill.jp.

## Project status

Live. The top page is edited directly in this repository. Each section folder is generated and pushed automatically by a private production repository; do not edit those folders by hand (the next export overwrites them).

## Features

- The top page (`/`) explains the site, shows how to use it and the newest skills, and links to the skill lists of the three sections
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
| `index.html` | Top page (what the site is, entrance to the three sections, new skills, how to use) | Edited by hand here |
| `assets/site.css` | The design system shared by the top page and all three sections | Edited by hand here |
| `assets/site.js` | The copy button, skill search (⌘K), and the "new skills" list on the top page | Edited by hand here |
| `assets/favicon.svg`, `apple-touch-icon.png`, `og.png` | Icons and the social preview image of the top page | Edited by hand here |
| `game/` | Skills for game parts | `tools/site.py --push` in the production repo `make-games-ch` |
| `anime/` | Skills for anime and manga | `tools/site.py --push` in the production repo `anime-manga-ch` |
| `music-video/` | Skills for music and video | `tools/site.py --push` in the production repo `music-video-ch` |

Each production repository replaces only its own folder and pushes; it never touches the other folders.

### Design rules

- White base, indigo `#4f46e5` / `#6366f1`, slate `#0f172a`, Noto Sans JP, JetBrains Mono for code. No pure black, neon, or glass effects (blurred translucent panels)
- The CSS and JS are hand-written, with no build step and no libraries (Cloudflare Pages serves the repository as is). Icons are Lucide (MIT) line icons inlined in the HTML
- Section pages differ only by the accent color in `<body style="--acc:#xxxxxx">` and the mascot image. Everything else comes from `assets/site.css`
- The production repositories emit HTML that uses the class names in `assets/site.css` (`.hd`, `.chero`, `.dhero`, `.card`, `.meta`, `.detail`, `.use`, `.src`, `.panel`, `.ft`, ...). **When you rename a class, update `tools/site.py` in all three production repositories too**
- A copy button is any element with `data-copy="#t"`; it copies the exact text of the element with `id="t"`
- The "⚠ バグ多め" (buggy) badge is `.badge-bug` (background `#fde68a`, text `#78350f`, border `#b45309`); the caution box is `.warn` (background `#fef3c7`). Shared by all sections

### Skill search and "new skills" on the top page

The search button in the header (⌘K, Ctrl+K, or `/`) reads `skills.json` of the three sections and filters by title, description, and name (any button with `data-search` opens it).

`assets/site.js` reads `skills.json` in each section folder (a list of skills written by the production repository) and shows up to six, newest first. The skill counts and YouTube links on the section cards also come from it. A section that cannot be read is skipped; if none can be read, the block stays hidden. There is no build step.

### Reserved for later

The site is designed to grow into a place where skills run through a paid MCP server and creators upload skills and share revenue. Only the layout slots exist today: the right side of the header (`.hd-act`, currently search and "how to use"), the badge row (`.meta`, for price and run counts), the author line under a card (`.by`), the "how to install" block on a skill page (`.use`, which holds one `.use-item` per method), and the skill information panel (`.panel`). There is no billing, login, or upload yet, and the site shows no placeholder buttons, prices, or user counts.

## Verification

There is no build. Run `python3 -m http.server` locally and check, at desktop width and at phone width (375px), that the top page and each section open, that links work, and that the copy button on a skill page copies the text.

## Data, safety, and limitations

- The only data sent to an external service is page-view measurement by Cloudflare Web Analytics. Fonts are loaded from Google Fonts, and video thumbnails from YouTube (`i.ytimg.com`)
- Nothing here incurs charges
- Read a skill before pasting it. Results depend on Claude Code and the user's environment

## License

Copyright of the pages and skill texts belongs to ZenLab Inc. A license has not been chosen yet.

Operated by [ZenLab Inc.](https://zenlab.co.jp)
