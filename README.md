# ThreadRelay

Recover past project decisions in Claude Code, with sources and optional Codex consultation.

You plan in ChatGPT and build in Claude Code. ThreadRelay lets Claude search **the conversations you chose to import for a project**. Every answer comes with the conversation title, the date, the author role and a link back to the source. When a question needs a second technical opinion, Claude can also ask Codex through the official OpenAI plugin, if you allow it for that project.

```
You: "Do we still have inductive charging?"
Claude → search_project_history("carregamento indutivo")
  • 2026-06-02 [user] Pisco — revisão da BOM v1    explicit user decision
    «Decidimos adiar o carregamento indutivo para a v2. Na v1 fica só USB-C…»
    https://chatgpt.com/c/…
  • 2026-03-10 [assistant] Pisco — arquitetura de energia    past suggestion, not a decision
Claude: "No, it was postponed to v2 on 2026-06-02 (source above). But firmware/power.c:9 still calls bq51013b_init()…"
```

## How it works

- **Local copy only.** ChatGPT has no API for reading your conversations, so ThreadRelay works from the [official data export](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data). You preview it, pick the conversations you want, and assign them to a project. Nothing else gets stored.
- **One SQLite database per installation**, kept outside your repositories (see [Data location](#data-location)). It uses full-text search (FTS5) and ignores accents. Portuguese and English both work.
- **A read-only MCP server** that answers for one project only: the project linked to the repository the session runs in. The server checks this itself. A project name sent by the model can never switch to another project.
- **A skill** (`/threadrelay:retomar`) that tells Claude when to search and how to weigh the evidence. An explicit user decision outranks an assistant suggestion. A test result mentioned in a conversation is a claim, not proof. When two decisions conflict, Claude shows both. When no source exists, Claude says it is missing.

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

## Install on Windows

1. Install Node.js LTS (PowerShell):

   ```powershell
   winget install OpenJS.NodeJS.LTS
   node --version   # must be v22.13 or later
   ```

2. Get ThreadRelay and put the `threadrelay` CLI on your PATH. The built files in `dist\` are committed, so you don't need a build step:

   ```powershell
   git clone https://github.com/GCasais21/threadrelay.git $HOME\threadrelay
   cd $HOME\threadrelay
   npm install -g .
   threadrelay --version
   ```

   If you'd rather not install globally, use `node $HOME\threadrelay\dist\cli.mjs` wherever this README says `threadrelay`.

3. Install the plugin in Claude Code. Inside a Claude Code session:

   ```
   /plugin marketplace add GCasais21/threadrelay
   /plugin install threadrelay@threadrelay
   ```

   To use your local clone instead of GitHub, run `/plugin marketplace add C:\Users\<you>\threadrelay` and then the same install command. Claude Code 2.1.275 and later also accept `/plugin install threadrelay --marketplace GCasais21/threadrelay`.

4. Restart Claude Code (or run `/reload-plugins`). `/mcp` should list `plugin:threadrelay:threadrelay` as connected.

macOS and Linux use the same steps with your usual shell. CI runs the test suite on Windows, macOS and Linux (see `.github/workflows/ci.yml`). Real-world use has so far only been verified on Linux, so treat Windows and macOS as **unverified** until you have tried them.

## Set up a project

```powershell
# 1. Create a project and link its repository root
threadrelay project create pisco --root C:\dev\pisco

# 2. Preview an export: nothing is stored yet
threadrelay preview C:\Downloads\chatgpt-export.zip

# 3. Import only the conversations you select (numbers from the preview)
threadrelay import C:\Downloads\chatgpt-export.zip --project pisco --select 2,5-7
#    or: --match "Pisco"   or: --all   or: no flag for an interactive prompt   (--dry-run to check first)

# 4. A second project gets its own selection
threadrelay project create signbridge --root C:\dev\signbridge
threadrelay import C:\Downloads\chatgpt-export.zip --project signbridge --match SignBridge
```

Then open (or restart) Claude Code in `C:\dev\pisco` and ask a test question, for example *"Use ThreadRelay: what did we decide about charging?"*, or run `/threadrelay:retomar charging`.

ThreadRelay accepts:
- the official export **ZIP** (it reads `conversations.json`, including split `conversations-NNN.json` files);
- a bare `conversations.json`;
- a ThreadRelay JSON file for other sources or notes: `{"format":"threadrelay-conversations","conversations":[{"title":"…","messages":[{"role":"user","text":"…","created_at":"2026-01-01T10:00:00Z"}]}]}`.

### Managing data

| Task | Command |
|---|---|
| List projects | `threadrelay project list` |
| See what a project authorises (sources, linked folders, Codex) | `threadrelay project show pisco` |
| List imported conversations | `threadrelay sources pisco` |
| Update after a new export | run the same `import` again: unchanged messages are kept, new ones added, edited ones updated |
| Delete one conversation | `threadrelay remove-source pisco <source-id>` |
| Delete a project and all its data | `threadrelay project delete pisco --yes` |
| Unlink a folder | `threadrelay project unlink C:\dev\pisco` |
| Check which project a folder binds to | `threadrelay where --dir C:\dev\pisco` |
| Search from the terminal | `threadrelay search pisco carregamento indutivo` |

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
claude mcp add threadrelay-pisco --scope local -e THREADRELAY_PROJECT=pisco -- node --disable-warning=ExperimentalWarning $HOME\threadrelay\dist\mcp-server.mjs
```

## Reproducible demo (fictional data)

The repository ships fictional data: `examples/demo-export.zip`, an export in the ChatGPT format with six conversations (Pisco, SignBridge, and one unrelated chat that gets left out by selection), and two tiny fictional repositories in `examples/repos/`.

```powershell
cd $HOME\threadrelay
npm install
npm run demo
```

The demo uses a throwaway data folder (`.demo-home\`, git-ignored). It creates both projects, imports by selection, re-imports to show nothing gets duplicated, then drives the real MCP server over stdio and shows:

- the Pisco session recovering "adiar o carregamento indutivo para a v2" with its date, excerpt and link, with the older March proposal labelled as a suggestion. `examples/repos/pisco/firmware/power.c` still calls `bq51013b_init()`, so Claude has a real mismatch to point out;
- the Pisco session being refused when it asks for `signbridge` by name, and getting zero results for a SignBridge-only term;
- SignBridge separating the requirement (≥ 40 offline gestures), the airplane-mode test claim (build 0.4.2), and two conflicting decisions (TensorFlow Lite vs MediaPipe), flagged instead of silently resolved.

To try it inside Claude Code with the demo data:

```powershell
$env:THREADRELAY_HOME = "$HOME\threadrelay\.demo-home"
cd $HOME\threadrelay\examples\repos\pisco
claude --plugin-dir $HOME\threadrelay
# then ask: "Ainda temos carregamento indutivo no Pisco? Verifica o firmware."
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
   threadrelay project codex pisco on
   ```

3. Ask something that needs technical reasoning, for example: *"Continue the Pisco firmware. If the code depends on components we dropped, recover the last decision, check the repo, and ask Codex for a suggested change."*

`get_project_context` then reports `codex_consultation: "allowed"`. The skill tells Claude to delegate through the Codex plugin (the `codex:codex-rescue` subagent, or you can type `/codex:rescue …` yourself) with a self-contained brief containing **only** the question, the few excerpts it selected (with references) and the relevant code. The answer is labelled **"Proposta do Codex"**, and Claude still checks it and owns the implementation. ThreadRelay does not ship its own OpenAI client.

Turn it off at any time with `threadrelay project codex pisco off`.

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

Layout: `src/importer/parse.ts` (export parsing), `src/store.ts` (projects, import, deletion), `src/search.ts` (FTS search and evidence labels), `src/scope.ts` (project binding), `src/mcp-server.ts`, `src/cli.ts`, `skills/retomar/SKILL.md`, `.claude-plugin/` and `.mcp.json` (plugin). `dist/` is the bundled output that the plugin runs. Rebuild it with `npm run build` and commit it.

When you work on ThreadRelay itself, Claude Code may offer the repository's `.mcp.json` as a project server. Decline it: `${CLAUDE_PLUGIN_ROOT}` is only set when the file is loaded as a plugin.

## Roadmap

Importing Markdown notes the user picks; selective sync from Notion; incremental source updates; other MCP clients; a decision log that records the date, the source and the decision it replaces; embeddings as an optional ranking layer. Every addition keeps per-project selection and traceable sources.

## License

GPL-3.0. See `LICENSE`.
