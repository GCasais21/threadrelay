<!-- traceforge:header:start -->
<p align="center"><img src=".github/assets/banner.svg" alt="ThreadRelay: Recover past project decisions in Claude Code from the conversations you choose, with sources. Local-only." width="100%"></p>

<p align="center">
  <a href="https://github.com/traceforge-lab/threadrelay/actions/workflows/ci.yml"><img src="https://github.com/traceforge-lab/threadrelay/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="License: GPL-3.0"></a>
  <img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js 22.13+">
  <a href="#quick-start"><img src="https://img.shields.io/badge/Claude%20Code-plugin-D97757?logo=claude&logoColor=white" alt="Claude Code plugin"></a>
  <a href="https://github.com/traceforge-lab/threadrelay/releases"><img src="https://img.shields.io/github/v/release/traceforge-lab/threadrelay?include_prereleases" alt="Release"></a>
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey" alt="Platforms">
</p>

<p align="center"><a href="#example-impact">Example impact</a> · <a href="#quick-start">Quick start</a> · <a href="#how-it-works">How it works</a> · <a href="#requirements">Requirements</a> · <a href="#detailed-install-windows">Detailed install</a> · <a href="#set-up-a-project">Set up a project</a> · <a href="#support">Support</a></p>
<!-- traceforge:header:end -->

## At a glance

| Without ThreadRelay | With ThreadRelay |
|---|---|
| Manually locate and copy previous decisions | Search selected project conversations |
| Manually preserve source links and dates | Retrieve excerpts with source metadata |
| Manually filter unrelated projects | Repository-bound retrieval |

```mermaid
flowchart LR
 A[Selected conversations] --> B[Local SQLite index]
 B --> C[Project-scoped MCP]
 C --> D[Claude Code]
 D -. Optional authorized consultation .-> E[Codex]
```

## Example impact

**Illustrative workflow model — not a measured benchmark.** For five independent questions, assume manual retrieval takes one lookup and one copy per question, while the plugin returns sufficient evidence in one query per question.

```text
Retrieval interactions (lower is better)
Manual workflow   ██████████  10
ThreadRelay       █████        5
```

The modeled reduction is 50% in retrieval interactions, excluding setup, verification and optional Codex calls. It does not establish time savings or retrieval accuracy. Multiple searches may be needed. The fictional demo below provides a reproducible starting point for evaluation.


## Quick start

Inside Claude Code (Node.js 22.13 or later must be installed):

```
/plugin marketplace add traceforge-lab/threadrelay
/plugin install threadrelay@threadrelay
/reload-plugins
```

Then open your project's repository in Claude Code and run:

```
/threadrelay:setup C:\Users\you\Downloads\chatgpt-export.zip
```

Claude creates the project, links the repository, shows the conversations in your export and imports **only the ones you pick**. After that, ask normally (*"do we still ship the LoRa radio?"*) or run `/threadrelay:recall <topic>`.

You plan in ChatGPT and build in Claude Code. ThreadRelay lets Claude search **the conversations you chose to import for a project**. Every answer comes with the conversation title, the date, the author role and a link back to the source. When a question needs a second technical opinion, Claude can also ask Codex through the official OpenAI plugin, if you allow it for that project.

```
You: "Do we still have the LoRa radio?"
Claude → search_project_history("LoRa radio")
  • 2026-06-02 [user] Orchard — v1 BOM review    explicit user decision
    "We decided to postpone the LoRa radio to v2. v1 ships with Wi-Fi only…"
    https://chatgpt.com/c/…
  • 2026-03-10 [assistant] Orchard — radio architecture    past suggestion, not a decision
Claude: "No, it was postponed to v2 on 2026-06-02 (source above). But firmware/radio.c:8 still calls sx1276_init()…"
```

## How it works

- **Local copy only.** ChatGPT has no API for reading your conversations, so ThreadRelay works from the [official data export](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data). You preview it, pick the conversations you want, and assign them to a project. Nothing else gets stored.
- **One SQLite database per installation**, kept outside your repositories (see [Data location](#data-location)). It uses full-text search (FTS5) and ignores accents. Portuguese and English both work.
- **A read-only MCP server** that answers for one project only: the project linked to the repository the session runs in. The server checks this itself. A project name sent by the model can never switch to another project.
- **Two skills.** `/threadrelay:setup` walks you through setup, import and data management from inside Claude Code. `/threadrelay:recall`, the main one, tells Claude when to search and how to weigh the evidence. An explicit user decision outranks an assistant suggestion. A test result mentioned in a conversation is a claim, not proof. When two decisions conflict, Claude shows both. When no source exists, Claude says it is missing.

| MCP tool | Input | Output |
|---|---|---|
| `get_project_context` | optional `topic` | bound project, sources, last import, Codex permission, relevant decisions |
| `search_project_history` | `query`, optional `limit` (≤10) | short excerpts with author, date, title, evidence status, reference/link, conflict and missing-evidence notes |
| `get_source_excerpt` | `message_id`, optional `context` | full message and neighbouring turns of the same conversation |
| `list_project_sources` | — | imported conversations and their dates |

All tools also accept an optional `project`. If it differs from the bound project, the request is refused.

## Requirements

- **Node.js 22.13 or later** (ThreadRelay uses the built-in `node:sqlite`, so it needs no native modules and has nothing to compile on Windows). Node 24 LTS works too.
- Claude Code with plugin support.
- Optional: the [OpenAI Codex plugin for Claude Code](https://github.com/openai/codex-plugin-cc).

## Detailed install (Windows)

1. Install Node.js LTS (PowerShell):

   ```powershell
   winget install OpenJS.NodeJS.LTS
   node --version   # must be v22.13 or later
   ```

2. Install the plugin in Claude Code. Inside a Claude Code session:

   ```
   /plugin marketplace add traceforge-lab/threadrelay
   /plugin install threadrelay@threadrelay
   ```

   Claude Code 2.1.275 and later also accept `/plugin install threadrelay --marketplace traceforge-lab/threadrelay`. To use a local clone instead of GitHub, run `/plugin marketplace add C:\Users\<you>\threadrelay` and then the same install command.

3. Restart Claude Code (or run `/reload-plugins`). `/mcp` should list `plugin:threadrelay:threadrelay` as connected, and `/threadrelay:setup` should be available.

4. *Optional:* put the `threadrelay` CLI on your PATH, for managing data from a terminal. The plugin already includes the CLI, and `/threadrelay:setup` uses that copy, so you only need this step if you want to run commands yourself. The built files in `dist\` are committed, so there is no build step:

   ```powershell
   git clone https://github.com/traceforge-lab/threadrelay.git $HOME\threadrelay
   cd $HOME\threadrelay
   npm install -g .
   threadrelay --version
   ```

   If you'd rather not install globally, use `node $HOME\threadrelay\dist\cli.mjs` wherever this README says `threadrelay`.

To update later: `/plugin marketplace update threadrelay`.

macOS and Linux use the same steps with your usual shell. CI runs the test suite on Windows, macOS and Linux (see `.github/workflows/ci.yml`). Real-world use has so far only been verified on Linux, so treat Windows and macOS as **unverified** until you have tried them.

## Set up a project

The easiest way is `/threadrelay:setup` inside Claude Code, in the project's repository. Here is the same thing done with the CLI:

```powershell
# 1. Create a project and link its repository root
threadrelay project create orchard --root C:\dev\orchard

# 2. Preview an export: nothing is stored yet
threadrelay preview C:\Downloads\chatgpt-export.zip

# 3. Import only the conversations you select (numbers from the preview)
threadrelay import C:\Downloads\chatgpt-export.zip --project orchard --select 2,5-7
#    or: --match "Orchard"   or: --all   or: no flag for an interactive prompt   (--dry-run to check first)

# 4. A second project gets its own selection
threadrelay project create wayfinder --root C:\dev\wayfinder
threadrelay import C:\Downloads\chatgpt-export.zip --project wayfinder --match Wayfinder
```

Then open (or restart) Claude Code in `C:\dev\orchard` and ask a test question, for example *"Use ThreadRelay: what did we decide about the radio?"*, or run `/threadrelay:recall radio`.

ThreadRelay accepts:
- the official export **ZIP** (it reads `conversations.json`, including split `conversations-NNN.json` files);
- a bare `conversations.json`;
- a ThreadRelay JSON file for other sources or notes: `{"format":"threadrelay-conversations","conversations":[{"title":"…","messages":[{"role":"user","text":"…","created_at":"2026-01-01T10:00:00Z"}]}]}`.

### Managing data

| Task | Command |
|---|---|
| List projects | `threadrelay project list` |
| See what a project authorises (sources, linked folders, Codex) | `threadrelay project show orchard` |
| List imported conversations | `threadrelay sources orchard` |
| Update after a new export | run the same `import` again: unchanged messages are kept, new ones added, edited ones updated |
| Delete one conversation | `threadrelay remove-source orchard <source-id>` |
| Delete a project and all its data | `threadrelay project delete orchard --yes` |
| Unlink a folder | `threadrelay project unlink C:\dev\orchard` |
| Check which project a folder binds to | `threadrelay where --dir C:\dev\orchard` |
| Search from the terminal | `threadrelay search orchard LoRa radio` |

### Import guarantees

- **No duplicates.** Conversations and messages are keyed by their original ChatGPT ids. Formats without ids get a key derived from the content. Re-importing the same file twice leaves a single copy of each message.
- **Active branch only.** When you edit or regenerate a message, ChatGPT keeps the alternatives. ThreadRelay follows `current_node` back to the root and indexes only that path, so an abandoned branch is never read as a later decision. The preview flags conversations that contain branches. If an export has no `current_node`, ThreadRelay takes the most recent branch and says so.
- **Atomic.** Each import is one transaction. An invalid file or an interrupted import leaves the previous index untouched. The report counts new, updated, unchanged, not selected and failed conversations.
- Hidden system messages, tool calls and model reasoning are skipped. Original text is stored unchanged.

### How the session gets bound to a project

The server decides the scope in this order:

1. **Explicit MCP profile**: the environment variable `THREADRELAY_PROJECT=<name>` (see below).
2. **Validated session root**: MCP roots announced by the client, `CLAUDE_PROJECT_DIR`, or the server's working directory. The first one inside a linked repository root wins. When roots are nested, the deepest one applies.

If no project matches, or the directories match two different projects, the server returns no data and explains how to configure it.

Here is an explicit profile, useful when a repository can't be linked by path (PowerShell):

```powershell
claude mcp add threadrelay-orchard --scope local -e THREADRELAY_PROJECT=orchard -- node --disable-warning=ExperimentalWarning $HOME\threadrelay\dist\mcp-server.mjs
```

## Reproducible demo (fictional data)

The repository ships fictional data: `examples/demo-export.zip`, an export in the ChatGPT format with six conversations (two fictional projects, Orchard and Wayfinder, plus one unrelated recipe chat that gets left out by selection), and two tiny fictional repositories in `examples/repos/`.

```powershell
cd $HOME\threadrelay
npm install
npm run demo
```

The demo uses a throwaway data folder (`.demo-home\`, git-ignored). It creates both projects, imports by selection, re-imports to show nothing gets duplicated, then drives the real MCP server over stdio and shows:

- the Orchard session recovering "We decided to postpone the LoRa radio to v2" with its date, excerpt and link, with the older March proposal labelled as a suggestion. `examples/repos/orchard/firmware/radio.c` still calls `sx1276_init()`, so Claude has a real mismatch to point out;
- the Orchard session being refused when it asks for `wayfinder` by name, and getting zero results for a Wayfinder-only term;
- Wayfinder separating the requirement (≥ 40 offline trail regions), the airplane-mode test claim (build 0.4.2), and two conflicting decisions (MapLibre vs the Mapbox SDK), flagged instead of silently resolved.

To try it inside Claude Code with the demo data:

```powershell
$env:THREADRELAY_HOME = "$HOME\threadrelay\.demo-home"
cd $HOME\threadrelay\examples\repos\orchard
claude --plugin-dir $HOME\threadrelay
# then ask: "Do we still have the LoRa radio in Orchard? Check the firmware."
```

## Optional: second opinion from Codex

ThreadRelay works fully without Codex. To add Codex:

1. Install the official plugin inside Claude Code (this needs the Codex CLI and a ChatGPT or OpenAI API login; see its README):

   ```
   /plugin marketplace add openai/codex-plugin-cc
   /plugin install codex@openai-codex
   /reload-plugins
   /codex:setup
   ```

2. Allow Codex consultation **for one project at a time** (it is off by default):

   ```powershell
   threadrelay project codex orchard on
   ```

3. Ask something that needs technical reasoning, for example: *"Continue the Orchard firmware. If the code depends on components we dropped, recover the last decision, check the repo, and ask Codex for a suggested change."*

`get_project_context` then reports `codex_consultation: "allowed"`. The skill tells Claude to delegate through the Codex plugin (the `codex:codex-rescue` subagent, or you can type `/codex:rescue …` yourself) with a self-contained brief containing **only** the question, the few excerpts it selected (with references) and the relevant code. The answer is labelled **"Codex proposal"**, and Claude still checks it and owns the implementation. ThreadRelay does not ship its own OpenAI client.

Turn it off at any time with `threadrelay project codex orchard off`.

## Privacy and control

- The full export and the index stay on your computer. ThreadRelay has no server, no account and no telemetry.
- **What leaves your computer:** the excerpts a tool returns enter the Claude Code session, so the service that runs the model processes them. If you allow Codex for a project, the excerpts Claude selects for a consultation are sent to OpenAI.
- `threadrelay project show <name>` shows exactly what a project authorises: linked folders, sources, and whether Codex is allowed.
- The server is read-only. It never runs anything found in a conversation and labels excerpts as data, not instructions.
- `.gitignore` excludes databases, `exports/`, `private/`, `.env*` and `*.local.json`. Don't put real exports inside a repository.

### Data location

| OS | Default database |
|---|---|
| Windows | `%LOCALAPPDATA%\threadrelay\threadrelay.db` |
| macOS | `~/Library/Application Support/threadrelay/threadrelay.db` |
| Linux | `$XDG_DATA_HOME/threadrelay/threadrelay.db` (`~/.local/share/…`) |

Set `THREADRELAY_HOME` to use another folder. The variable must be the same for the CLI and for Claude Code.

## Development

```bash
npm install
npm run typecheck
npm test            # builds dist/, then runs unit + MCP integration tests
npm run demo
npm run make-demo-export   # regenerate the fictional export
```

Layout: `src/importer/parse.ts` (export parsing), `src/store.ts` (projects, import, deletion), `src/search.ts` (FTS search and evidence labels), `src/scope.ts` (project binding), `src/mcp-server.ts`, `src/cli.ts`, `skills/recall/SKILL.md` and `skills/setup/SKILL.md`, `.claude-plugin/` (manifest, marketplace, icon) and `.mcp.json` (plugin). The icon source is `assets/icon.svg`. `dist/` is the bundled output that the plugin runs. Rebuild it with `npm run build` and commit it.

When you work on ThreadRelay itself, Claude Code may offer the repository's `.mcp.json` as a project server. Decline it: `${CLAUDE_PLUGIN_ROOT}` is only set when the file is loaded as a plugin.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, tests and the release process, and [SECURITY.md](SECURITY.md) to report a vulnerability privately. Changes are listed in [CHANGELOG.md](CHANGELOG.md). Please never attach real conversations or exports to issues.

## Roadmap

Importing Markdown notes the user picks; selective sync from Notion; incremental source updates; other MCP clients; a decision log that records the date, the source and the decision it replaces; embeddings as an optional ranking layer. Every addition keeps per-project selection and traceable sources.

<!-- traceforge:footer:start -->

## Support

Questions, bugs and ideas are welcome in English or Portuguese.

- 🐞 [Report a bug or request a feature](https://github.com/traceforge-lab/threadrelay/issues/new/choose)
- 🤝 [Contributing guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md)
- 🔒 [Security policy](SECURITY.md). Report vulnerabilities privately; never in a public issue.

## More from TraceForge Lab

| Project | What it does |
| --- | --- |
| [**ProofGate**](https://github.com/traceforge-lab/proof-gate) | Stops Claude Code from claiming tests pass or a bug is fixed unless a check ran after the last edit and succeeded. |
| [**VerifyStamp**](https://github.com/traceforge-lab/verify-stamp) | Shows which verification results still apply to the code in your Git worktree, and marks the rest stale. |
| [**SourceLedger**](https://github.com/traceforge-lab/source-ledger) | Keeps each claim tied to its source file, page and excerpt, and lists the claims to review when a source changes. |
| [**KeyboardRoutes**](https://github.com/traceforge-lab/keyboard-routes) | Replays keyboard-only routes through menus, dialogs and forms, and keeps the focus trail that reproduces each regression. |
| [**LocaleFrame**](https://github.com/traceforge-lab/locale-frame) | Finds translated text that is clipped or overflows on screen and traces it back to its translation key. |

→ [All TraceForge Lab projects](https://github.com/traceforge-lab)

---

<p align="center"><sub>Maintained by <a href="https://github.com/traceforge-lab">TraceForge Lab</a> · ThreadRelay</sub></p>
<!-- traceforge:footer:end -->

## License

GPL-3.0. See `LICENSE`.
