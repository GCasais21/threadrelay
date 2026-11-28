import "./quiet.js";
import readline from "node:readline/promises";
import { parseArgs } from "node:util";
import { openDb, type DB } from "./db.js";
import { dbPath } from "./paths.js";
import { parseExportFile, parseSelection, type ParseResult } from "./importer/parse.js";
import { resolveBinding } from "./scope.js";
import { searchProject } from "./search.js";
import {
  createProject,
  deleteProject,
  deleteSource,
  importConversations,
  lastImport,
  linkRoot,
  listProjects,
  listSources,
  projectRoots,
  requireProject,
  setCodexAllowed,
  unlinkRoot,
} from "./store.js";
import { VERSION } from "./version.js";

const HELP = `ThreadRelay ${VERSION} — local, per-project memory of past ChatGPT conversations.

Projects
  threadrelay project create <name> [--root <dir>]   Create a project (optionally link a repo root)
  threadrelay project link <name> <dir>               Link a repository root to a project
  threadrelay project unlink <dir>                    Remove a repository link
  threadrelay project list                            List projects
  threadrelay project show <name>                     Show the data scope authorised for a project
  threadrelay project codex <name> on|off             Allow/forbid sending excerpts to Codex (default off)
  threadrelay project delete <name> --yes             Delete a project and all its data

Import
  threadrelay preview <export.zip|conversations.json>                 List candidates; nothing is stored
  threadrelay import <file> --project <name> --select 1,3-5           Import selected conversations
                     [--match <text>] [--all] [--dry-run]             (interactive prompt if no selection)

Sources and search
  threadrelay sources <project>                      List imported conversations
  threadrelay remove-source <project> <source-id>    Delete one conversation from a project
  threadrelay search <project> <query...>            Search locally (same engine as the MCP tool)
  threadrelay where [--dir <dir>]                    Show the database path and which project a directory binds to

Environment: THREADRELAY_HOME overrides the data directory (default: ${dbPath()}).
`;

function fmtDate(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : "----------";
}

function printPreview(res: ParseResult) {
  console.log(`Ficheiro: ${res.fileName} (formato: ${res.format})`);
  console.log(`${res.conversations.length} conversa(s) candidata(s), ${res.errors.length} com erro.\n`);
  res.conversations.forEach((c, i) => {
    const n = String(i + 1).padStart(3);
    console.log(`${n}. ${fmtDate(c.createdAt)}  ${c.title}  (${c.messages.length} msgs${c.idIsDerived ? ", id derivado do conteúdo" : ""})`);
    if (c.branchNote) console.log(`      ⚠ ${c.branchNote}`);
  });
  for (const e of res.errors) console.log(`  ✗ #${e.index + 1} ${e.title ?? "(sem título)"}: ${e.error}`);
}

async function chooseInteractively(count: number): Promise<number[]> {
  if (!process.stdin.isTTY) {
    throw new Error("Nenhuma seleção indicada. Use --select 1,3-5, --match <texto> ou --all.");
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question("\nConversas a importar (ex.: 1,3-5 | all | none): ");
    return parseSelection(answer, count);
  } finally {
    rl.close();
  }
}

async function cmdImport(db: DB, args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      project: { type: "string", short: "p" },
      select: { type: "string", short: "s" },
      match: { type: "string", short: "m" },
      all: { type: "boolean" },
      "dry-run": { type: "boolean" },
    },
  });
  const file = positionals[0];
  if (!file || !values.project) throw new Error("Uso: threadrelay import <ficheiro> --project <nome> [--select ...]");
  requireProject(db, values.project);
  const res = parseExportFile(file);
  printPreview(res);
  let idx: number[];
  if (values.all) idx = res.conversations.map((_, i) => i);
  else if (values.select) idx = parseSelection(values.select, res.conversations.length);
  else if (values.match) {
    const needle = values.match.toLowerCase();
    idx = res.conversations.flatMap((c, i) => (c.title.toLowerCase().includes(needle) ? [i] : []));
  } else idx = await chooseInteractively(res.conversations.length);

  const chosen = idx.map((i) => res.conversations[i]);
  console.log(`\nSelecionadas: ${chosen.map((c) => `"${c.title}"`).join(", ") || "(nenhuma)"}`);
  if (values["dry-run"]) {
    console.log("--dry-run: nada foi guardado.");
    return;
  }
  if (chosen.length === 0) {
    console.log("Nada a importar.");
    return;
  }
  const r = importConversations(db, values.project, res.fileName, chosen, {
    notSelected: res.conversations.length - chosen.length,
    parseErrors: res.errors.length,
  });
  console.log(
    `\nImportação #${r.importId} para "${values.project}": ${r.selected} selecionada(s) — ${r.newSources} nova(s), ` +
      `${r.updatedSources} atualizada(s), ${r.unchangedSources} sem alterações; ${r.messagesAdded} mensagem(ns) adicionada(s), ` +
      `${r.messagesRemoved} removida(s). Fora por seleção: ${r.notSelected}. Com erro: ${r.parseErrors}.`
  );
}

export async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    console.log(HELP);
    return 0;
  }
  if (cmd === "--version" || cmd === "-v") {
    console.log(VERSION);
    return 0;
  }
  if (cmd === "preview") {
    if (!rest[0]) throw new Error("Uso: threadrelay preview <ficheiro>");
    printPreview(parseExportFile(rest[0]));
    console.log("\nPré-visualização apenas: nada foi guardado.");
    return 0;
  }

  const db = openDb();
  try {
    switch (cmd) {
      case "project": {
        const [sub, ...a] = rest;
        if (sub === "create") {
          const { values, positionals } = parseArgs({ args: a, allowPositionals: true, options: { root: { type: "string" } } });
          if (!positionals[0]) throw new Error("Uso: threadrelay project create <nome> [--root <pasta>]");
          createProject(db, positionals[0]);
          console.log(`Projeto "${positionals[0]}" criado.`);
          if (values.root) console.log(`Associado a ${linkRoot(db, positionals[0], values.root)}`);
        } else if (sub === "link") {
          if (!a[0] || !a[1]) throw new Error("Uso: threadrelay project link <nome> <pasta>");
          console.log(`"${a[0]}" associado a ${linkRoot(db, a[0], a[1])}`);
        } else if (sub === "unlink") {
          if (!a[0]) throw new Error("Uso: threadrelay project unlink <pasta>");
          console.log(unlinkRoot(db, a[0]) ? "Associação removida." : "Essa pasta não estava associada.");
        } else if (sub === "list") {
          const ps = listProjects(db);
          if (!ps.length) console.log("Sem projetos. Crie um com: threadrelay project create <nome>");
          for (const p of ps) {
            console.log(`${p.name}  roots: ${projectRoots(db, p.id).join("; ") || "(nenhuma)"}  fontes: ${listSources(db, p.id).length}  codex: ${p.codex_allowed ? "on" : "off"}`);
          }
        } else if (sub === "show") {
          const p = requireProject(db, a[0] ?? "");
          const sources = listSources(db, p.id);
          console.log(`Projeto: ${p.name}`);
          console.log(`Base de dados: ${dbPath()}`);
          console.log(`Pastas associadas: ${projectRoots(db, p.id).join("; ") || "(nenhuma)"}`);
          console.log(`Consulta ao Codex: ${p.codex_allowed ? "PERMITIDA — excertos selecionados podem ser enviados à OpenAI" : "desativada"}`);
          console.log(`Última importação: ${lastImport(db, p.id)?.finished_at ?? "nunca"}`);
          console.log(`Fontes autorizadas (${sources.length}):`);
          for (const s of sources) console.log(`  [${s.id}] ${fmtDate(s.created_at)} ${s.title} (${s.message_count} msgs)`);
        } else if (sub === "codex") {
          if (!a[0] || !["on", "off"].includes(a[1])) throw new Error("Uso: threadrelay project codex <nome> on|off");
          setCodexAllowed(db, a[0], a[1] === "on");
          console.log(`Consulta ao Codex para "${a[0]}": ${a[1]}`);
        } else if (sub === "delete") {
          if (!a[0]) throw new Error("Uso: threadrelay project delete <nome> --yes");
          if (!a.includes("--yes")) throw new Error(`Isto apaga todas as fontes de "${a[0]}". Repita com --yes para confirmar.`);
          deleteProject(db, a[0]);
          console.log(`Projeto "${a[0]}" e respetivos dados apagados.`);
        } else throw new Error("Subcomando desconhecido. Veja: threadrelay help");
        return 0;
      }
      case "import":
        await cmdImport(db, rest);
        return 0;
      case "sources": {
        const p = requireProject(db, rest[0] ?? "");
        const li = lastImport(db, p.id);
        console.log(`Projeto ${p.name} — última importação: ${li?.finished_at ?? "nunca"}`);
        for (const s of listSources(db, p.id)) {
          console.log(`[${s.id}] ${fmtDate(s.created_at)}  ${s.title}  (${s.message_count} msgs, importada ${fmtDate(s.last_imported_at)})${s.url ? "  " + s.url : ""}`);
          if (s.branch_note) console.log(`     ⚠ ${s.branch_note}`);
        }
        return 0;
      }
      case "remove-source": {
        if (!rest[0] || !rest[1]) throw new Error("Uso: threadrelay remove-source <projeto> <id-da-fonte>");
        console.log(deleteSource(db, rest[0], Number(rest[1])) ? "Fonte apagada." : "Fonte não encontrada nesse projeto.");
        return 0;
      }
      case "search": {
        const p = requireProject(db, rest[0] ?? "");
        const q = rest.slice(1).join(" ");
        const results = searchProject(db, p.id, q, 5);
        if (!results.length) console.log("Sem resultados.");
        for (const r of results) {
          console.log(`\n#${r.message_id}  ${fmtDate(r.message_date)}  [${r.author_role}] ${r.conversation_title}`);
          console.log(`  ${r.evidence_status}`);
          console.log(`  ${r.excerpt.replace(/\n/g, "\n  ")}`);
        }
        return 0;
      }
      case "where": {
        const { values } = parseArgs({ args: rest, options: { dir: { type: "string" } } });
        console.log(`Base de dados: ${dbPath()}`);
        const b = resolveBinding(db, { profile: process.env.THREADRELAY_PROJECT, dirs: [values.dir ?? process.cwd()] });
        console.log(b.ok ? `Vinculado a "${b.project.name}" (${b.via}: ${b.detail})` : b.reason);
        return 0;
      }
      default:
        throw new Error(`Comando desconhecido: ${cmd}. Veja: threadrelay help`);
    }
  } finally {
    db.close();
  }
}

// Entry point (also when launched through the npm `threadrelay` bin shim/symlink).
if (!process.env.THREADRELAY_NO_MAIN) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`Erro: ${(err as Error).message}`);
      process.exit(1);
    }
  );
}
