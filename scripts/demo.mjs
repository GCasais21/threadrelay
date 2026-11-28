// Reproducible demo with FICTIONAL data. Uses a throwaway data dir (.demo-home) so your real ThreadRelay data is untouched.
// Run: npm install && npm run build && npm run demo
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const home = path.join(root, ".demo-home");
const cliPath = path.join(root, "dist", "cli.mjs");
const server = path.join(root, "dist", "mcp-server.mjs");
const orchard = path.join(root, "examples", "repos", "orchard");
const wayfinder = path.join(root, "examples", "repos", "wayfinder");
const zip = path.join(root, "examples", "demo-export.zip");
const node = [process.execPath, "--disable-warning=ExperimentalWarning"];

fs.rmSync(home, { recursive: true, force: true });
const env = { ...process.env, THREADRELAY_HOME: home };
const cli = (...a) => {
  console.log(`\n$ threadrelay ${a.map((x) => (x.includes(" ") || x.includes(root) ? JSON.stringify(path.relative(root, x) || x) : x)).join(" ")}`);
  process.stdout.write(execFileSync(node[0], [node[1], cliPath, ...a], { env, encoding: "utf8" }));
};

cli("project", "create", "orchard", "--root", orchard);
cli("project", "create", "wayfinder", "--root", wayfinder);
cli("preview", zip);
cli("import", zip, "--project", "orchard", "--select", "1-3");
cli("import", zip, "--project", "wayfinder", "--match", "Wayfinder");
cli("import", zip, "--project", "orchard", "--select", "1-3"); // re-import: nothing duplicated

async function session(cwd) {
  const transport = new StdioClientTransport({ command: node[0], args: [node[1], server], cwd, env: { PATH: process.env.PATH ?? "", SystemRoot: process.env.SystemRoot ?? "", THREADRELAY_HOME: home }, stderr: "ignore" });
  const c = new Client({ name: "threadrelay-demo", version: "0" });
  await c.connect(transport);
  return c;
}
async function ask(c, label, name, args) {
  const r = await c.callTool({ name, arguments: args });
  console.log(`\n── ${label}\n   ${name}(${JSON.stringify(args)})${r.isError ? "  → REFUSED" : ""}`);
  if (r.isError) return console.log("   " + r.content[0].text);
  const j = JSON.parse(r.content[0].text);
  if (j.results) {
    console.log(`   project=${j.project} last_import=${j.last_import} results=${j.result_count}`);
    for (const x of j.results.slice(0, 3)) {
      console.log(`   • ${x.message_date?.slice(0, 10)} [${x.author_role}] ${x.conversation_title}\n     ${x.evidence_status}\n     "${x.excerpt.replace(/\s+/g, " ").slice(0, 160)}"\n     ${x.url ?? x.reference}`);
    }
    if (j.conflict_note) console.log(`   ⚠ ${j.conflict_note}`);
    if (j.missing_evidence_note) console.log(`   ⚠ ${j.missing_evidence_note}`);
  } else console.log(JSON.stringify(j, null, 2).replace(/^/gm, "   "));
}

console.log("\n=== Claude Code session opened in examples/repos/orchard ===");
const p = await session(path.join(orchard, "firmware"));
await ask(p, "Orchard: \"Do we still have the LoRa radio?\"", "search_project_history", { query: "Do we still have the LoRa radio?" });
await ask(p, "Orchard tries to read Wayfinder by name", "search_project_history", { project: "wayfinder", query: "trail regions" });
await ask(p, "Orchard searches a Wayfinder-only term", "search_project_history", { query: "trail" });
console.log("\n   (firmware/radio.c still calls sx1276_init(): Claude should flag the mismatch with the 2026-06-02 decision.)");

console.log("\n=== Claude Code session opened in examples/repos/wayfinder ===");
const s = await session(wayfinder);
await ask(s, "Wayfinder: \"Which trail regions already work offline?\"", "search_project_history", { query: "trail regions work offline airplane mode requirement" });
await ask(s, "Wayfinder: conflicting map renderer decisions", "search_project_history", { query: "we decided to use a map renderer" });
await p.close();
await s.close();
console.log("\nDemo data lives in .demo-home/ (git-ignored). Delete it whenever you like.");
