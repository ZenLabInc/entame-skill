# Entame Skill — a shared place for AI skills that make games, anime and music

[日本語](README.md)

A site where anyone can share AI agent skills (Agent Skills, `SKILL.md`) for making games, anime/manga, and music/video. Copy a skill and paste it into Claude Code, Codex, Cursor or another AI coding tool, or connect over MCP. Operated by ZenLab Inc. Live at https://entame-skill.jp. The top priority is that many people keep using it; we avoid charging wherever possible.

## Features

- Search skills on the top page (`/`, `/?c=anime` to open with a category selected)
- Skill pages at `/s/<id>` (a meaningless 10-character ID, like a YouTube video ID, so the URL never changes when a name or category does), with one button to copy the whole skill as an install prompt
- Creator pages at `/u/<id>`
- "Works made with this skill": users add a YouTube link to their work
- MCP server at `https://entame-skill.jp/mcp` (Streamable HTTP, JSON responses, stateless): `search_skills` and `get_skill` for everyone; `upload_skill`, `update_skill` and `list_my_skills` for creators with an upload key (`Authorization: Bearer <key>`; only the key's hash is stored)

## Architecture

- Static files (`index.html`, `assets/`, `mcp-guide/`) plus Cloudflare Pages Functions (`functions/`), deployed on push to `main` with no build step
- Skills, creators and works live in the D1 database `entame-skill-works` (binding `DB`). Usage counts (copy button, MCP `get_skill`, Markdown fetch; one per person, per day, per route, with a daily-salted IP hash) are kept in the `skill_uses` table and returned by `list_my_skills`

## License

Rights to the pages and ZenLab's skill texts belong to ZenLab Inc. No license has been chosen yet.
