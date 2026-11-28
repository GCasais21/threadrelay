---
name: setup
description: Set up ThreadRelay for the current repository — create the project, link this repo, preview a ChatGPT export and import only the conversations the user selects; also list, update or delete imported data and turn Codex consultation on or off. Use when the user asks to configure or set up ThreadRelay, to import ChatGPT conversations, or when a ThreadRelay tool says no project is linked.
argument-hint: "[path to the export .zip/.json] [project name]"
---

# Set up ThreadRelay

Arguments from the user (may be empty): $ARGUMENTS

The ThreadRelay CLI ships inside this plugin. Run it with:

```
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" <command>
```

If `threadrelay` is on the PATH, that works too. Below, `TR` stands for that command. It needs Node.js 22.13 or later (`node --version`).

## Rules

- **The user selects the conversations.** Never import with `--all` or a broad `--match` unless the user explicitly asks for it after seeing the preview. You may *suggest* numbers based on the titles, then wait for confirmation.
- Never copy, move or open the export inside the repository, and never commit it. Read it only through `TR preview` and `TR import`.
- Explain once, briefly, what leaves the computer: excerpts returned by the tools enter this Claude session, and if Codex is enabled, selected excerpts can be sent to OpenAI.
- Run destructive commands (`remove-source`, `project delete --yes`, `project unlink`) only when the user explicitly asks.

## Steps

1. **Status.** Run `TR where --dir "<repo root>"` (get the root with `git rev-parse --show-toplevel`). If the repository is already linked, say which project and skip to step 3.
2. **Project.** Propose a short lowercase name (by default, the repository folder name). Once the user agrees:
   `TR project create <name> --root "<repo root>"`
   If the project already exists (for example, a second checkout), run `TR project link <name> "<repo root>"` instead.
3. **Export.** Ask for the path to the official ChatGPT export (ChatGPT → Settings → Data controls → Export data, which arrives by e-mail as a `.zip`) or to a `conversations.json`. Then run:
   `TR preview "<file>"`
   Show the numbered list (title, date, message count, branch warnings) and ask which conversations belong to this project.
4. **Import** the confirmed selection:
   `TR import "<file>" --project <name> --select <numbers>` (for example `2,5-7`). Run it with `--dry-run` first if the user wants to double-check.
   Report the new, updated, unchanged, not-selected and error counts from the output.
5. **Verify.** Call the `get_project_context` tool of the `threadrelay` MCP server. It should show the project and the last import. No restart is needed after linking. If the tool still says no project is linked, ask the user to run `/reload-plugins` or restart Claude Code in this repository.
6. **Codex (optional).** Only if the user asks: `TR project codex <name> on` (or `off`). Mention that the official plugin is installed separately (`/plugin marketplace add openai/codex-plugin-cc`, `/plugin install codex@openai-codex`, `/codex:setup`).

## Maintenance commands

| Need | Command |
|---|---|
| See what is authorised for this project | `TR project show <name>` |
| List imported conversations | `TR sources <name>` |
| Update after a new export | Run `TR import` again with the same selection (no duplicates) |
| Remove one conversation | `TR remove-source <name> <source-id>` |
| Delete the project and its data | `TR project delete <name> --yes` |
| Show the data location | `TR where` (override it with `THREADRELAY_HOME`) |
