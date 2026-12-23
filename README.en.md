# Entame Skill — a shared place for AI skills that make games, anime and music

[日本語](README.md)

A site where anyone can share AI agent skills (Agent Skills, `SKILL.md`) for making games, anime/manga, and music/video. Copy a skill and paste it into Claude Code, Codex, Cursor or another AI coding tool, or connect over MCP. Operated by ZenLab Inc. Live at https://entame-skill.jp. The top priority is that many people keep using it; we avoid charging wherever possible.

## Quick start

Install the small entry skill, and your agent looks for the right skill before it builds a game, anime, manga, song or video:

```sh
npx skills add ZenLabInc/entame-skill --skill entame-skill
```

Or as a Claude Code plugin, with the MCP server included:

```
/plugin install entame-skill --marketplace ZenLabInc/entame-skill
```

All skills are listed in [skills/](skills/) and on https://entame-skill.jp.

## Features

- Search skills on the top page (`/`, `/?c=anime` to open with a category selected)
- Skill pages at `/s/<id>` (a meaningless 10-character ID, like a YouTube video ID, so the URL never changes when a name or category does), with one button to copy a short install prompt. `/s/<id>.md` is the agent-readable version and `/s/<id>.tar.gz` installs with one command
- Publish at `/join` (agents: `/join.md`): an account needs only a name, no email or password. New authors' skills work by URL at once and appear in search after review
- Creator pages at `/u/<id>`
- "Works made with this skill": users add a YouTube link to their work
- MCP server at `https://entame-skill.jp/mcp` (Streamable HTTP, JSON responses, stateless): `search_skills`, `get_skill` and `create_account` for everyone; `upload_skill`, `update_skill` and `list_my_skills` for creators with an upload key (`Authorization: Bearer <key>`; only the key's hash is stored)

## Architecture

- Static files (`index.html`, `assets/`, `mcp-guide/`) plus Cloudflare Pages Functions (`functions/`), deployed on push to `main` with no build step
- Skills, creators and works live in the D1 database `entame-skill-works` (binding `DB`). Usage counts (copy button, MCP `get_skill`, Markdown fetch; one per person, per day, per skill, with a daily-salted IP hash) are kept in the `skill_uses` table and returned by `list_my_skills`

## License

The skills in `skills/` are MIT-licensed. No license has been chosen yet for the site's code and artwork, which belong to ZenLab Inc.
