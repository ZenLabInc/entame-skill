# Entame Skill — Claude Code skills for making games, anime, and music videos

[日本語](README.md)

A static site that hosts the skills made on ZenLab Inc.'s three Japanese YouTube channels (game development, anime and manga, music and video). Viewers copy a skill and paste it into Claude Code to install it. Served at https://entame-skill.jp.

## Project status

Live. The top page is edited directly in this repository. Each section folder is generated and pushed automatically by a private production repository; do not edit those folders by hand (the next export overwrites them).

## Features

- The top page (`/`) links to the skill lists of the three sections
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
| `index.html` | Top page (entrance to the three sections) | Edited by hand here |
| `game/` | Skills for game parts | `tools/site.py --push` in the production repo `make-games-ch` |
| `anime/` | Skills for anime and manga | `tools/site.py --push` in the production repo `anime-manga-ch` |
| `music-video/` | Skills for music and video | `tools/site.py --push` in the production repo `music-video-ch` |

Each production repository replaces only its own folder and pushes; it never touches the other folders.

## Verification

There is no build. Run `python3 -m http.server` locally and check that the top page and each section open and that links work.

## Data, safety, and limitations

- The only data sent to an external service is page-view measurement by Cloudflare Web Analytics
- Nothing here incurs charges
- Read a skill before pasting it. Results depend on Claude Code and the user's environment

## License

Copyright of the pages and skill texts belongs to ZenLab Inc. A license has not been chosen yet.

Operated by [ZenLab Inc.](https://www.zenlab.co.jp)
