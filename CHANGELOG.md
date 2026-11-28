# Changelog

All notable changes to ThreadRelay are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-11-28

### Added
- Claude Code plugin with a local stdio MCP server and two skills: `/threadrelay:retomar` (recover decisions with sources) and `/threadrelay:configurar` (guided setup and import).
- MCP tools `get_project_context`, `search_project_history`, `get_source_excerpt`, `list_project_sources`. The server binds each session to one project, through an explicit profile (`THREADRELAY_PROJECT`) or a validated repository root.
- CLI `threadrelay` (also bundled in the plugin): projects, repository linking, export preview, selective import, sources, search, deletion by conversation or by project, per-project Codex consent.
- Importer for the official ChatGPT export ZIP, `conversations.json` (including split files) and a simple ThreadRelay JSON format. Imports are idempotent and atomic, and index only the active branch.
- Local SQLite storage (`node:sqlite`, FTS5, accent-insensitive search in Portuguese and English) kept outside any checkout.
- Evidence labels (user decision, requirement, statement, assistant suggestion, test claim), conflict notes and missing-evidence notes.
- Fictional demo data, reproducible `npm run demo`, unit and MCP integration tests, CI on Windows, macOS and Linux.

[Unreleased]: https://github.com/GCasais21/threadrelay/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/GCasais21/threadrelay/releases/tag/v0.1.0
