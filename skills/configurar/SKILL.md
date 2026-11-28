---
name: configurar
description: Set up ThreadRelay for the current repository — create the project, link this repo, preview a ChatGPT export and import only the conversations the user selects; also list, update or delete imported data and turn Codex consultation on/off. Use when the user asks to configure/set up ThreadRelay, import ChatGPT conversations, or when a ThreadRelay tool says no project is linked.
argument-hint: "[caminho da exportação .zip/.json] [nome do projeto]"
---

# Configurar o ThreadRelay

Arguments from the user (may be empty): $ARGUMENTS

The ThreadRelay CLI ships inside this plugin. Run it with:

```
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" <command>
```

(If `threadrelay` is on the PATH, that works too.) Below, `TR` means that command. Requires Node.js 22.13+ (`node --version`).

## Rules

- **The user selects the conversations.** Never import with `--all` or a broad `--match` unless the user explicitly says so after seeing the preview. You may *suggest* numbers based on titles, then wait for confirmation.
- Never copy, move or open the export inside the repository, and never commit it. Read it only through `TR preview` / `TR import`.
- Explain once, briefly, what leaves the computer: excerpts returned by the tools enter this Claude session; with Codex enabled, selected excerpts can be sent to OpenAI.
- Destructive commands (`remove-source`, `project delete --yes`, `project unlink`) only on explicit request.

## Steps

1. **Status**: `TR where --dir "<repo root>"` (use `git rev-parse --show-toplevel` for the root). If already linked, say which project and skip to step 3.
2. **Project**: propose a short lowercase name (default: the repository folder name). After the user agrees:
   `TR project create <name> --root "<repo root>"`
   If the project already exists (e.g. a second checkout), use `TR project link <name> "<repo root>"` instead.
3. **Export**: ask for the path of the official ChatGPT export (ChatGPT → Settings → Data controls → Export data; the e-mailed `.zip`) or a `conversations.json`. Then:
   `TR preview "<file>"`
   Show the numbered list (title, date, message count, branch warnings) and ask which ones belong to this project.
4. **Import** the confirmed selection:
   `TR import "<file>" --project <name> --select <numbers>` (e.g. `2,5-7`). Add `--dry-run` first if the user wants to double-check.
   Report new / updated / unchanged / not selected / errors from the output.
5. **Verify**: call the `get_project_context` tool of the `threadrelay` MCP server. It should show the project and the last import. (No restart is needed after linking; if the tool still says no project is linked, ask the user to run `/reload-plugins` or restart Claude Code in this repository.)
6. **Optional Codex**: only if the user asks — `TR project codex <name> on` (or `off`). Mention that the official plugin must be installed separately (`/plugin marketplace add openai/codex-plugin-cc`, `/plugin install codex@openai-codex`, `/codex:setup`).

## Maintenance commands

| Need | Command |
|---|---|
| What is authorised for this project | `TR project show <name>` |
| Imported conversations | `TR sources <name>` |
| Update after a new export | run `TR import` again with the same selection (no duplicates) |
| Remove one conversation | `TR remove-source <name> <source-id>` |
| Delete the project and its data | `TR project delete <name> --yes` |
| Data location | `TR where` (override with `THREADRELAY_HOME`) |
