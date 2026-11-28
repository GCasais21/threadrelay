// End-to-end: real CLI + real MCP server over stdio, driven by the official MCP client.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ListRootsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const REPO = path.resolve(".");
const CLI = path.join(REPO, "dist", "cli.mjs");
const SERVER = path.join(REPO, "dist", "mcp-server.mjs");
const ORCHARD = path.join(REPO, "examples", "repos", "orchard");
const WAYFINDER = path.join(REPO, "examples", "repos", "wayfinder");
const ZIP = path.join(REPO, "examples", "demo-export.zip");

let home: string;
const clients: Client[] = [];

function cli(...args: string[]): string {
  return execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", CLI, ...args], {
    env: { ...process.env, THREADRELAY_HOME: home },
    encoding: "utf8",
  });
}

async function connect(opts: { cwd: string; env?: Record<string, string>; roots?: string[] }): Promise<Client> {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", THREADRELAY_HOME: home, ...(opts.env ?? {}) };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--disable-warning=ExperimentalWarning", SERVER],
    cwd: opts.cwd,
    env,
    stderr: "pipe",
  });
  const client = new Client({ name: "threadrelay-test", version: "0" }, { capabilities: opts.roots ? { roots: {} } : {} });
  if (opts.roots) {
    client.setRequestHandler(ListRootsRequestSchema, async () => ({ roots: opts.roots!.map((r) => ({ uri: pathToFileURL(r).href })) }));
  }
  await client.connect(transport);
  clients.push(client);
  return client;
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const res: any = await client.callTool({ name, arguments: args });
  const text = res.content[0].text as string;
  return { isError: !!res.isError, text, json: res.isError ? null : JSON.parse(text) };
}

before(() => {
  assert.ok(fs.existsSync(SERVER), "run `npm run build` first");
  home = fs.mkdtempSync(path.join(os.tmpdir(), "threadrelay-it-"));
  cli("project", "create", "orchard", "--root", ORCHARD);
  cli("project", "create", "wayfinder", "--root", WAYFINDER);
  // Only Orchard conversations go to orchard; the recipe chat (#4) is left out by selection.
  const out = cli("import", ZIP, "--project", "orchard", "--select", "1-3");
  assert.match(out, /3 selected — 3 new/);
  assert.match(out, /Not selected: 3/);
  cli("import", ZIP, "--project", "wayfinder", "--match", "Wayfinder");
  // Second import of the same file: no duplicates.
  assert.match(cli("import", ZIP, "--project", "orchard", "--select", "1-3"), /0 new, 0 updated, 3 unchanged; 0 message/);
});

after(async () => {
  for (const c of clients) await c.close();
  fs.rmSync(home, { recursive: true, force: true });
});

test("exposes the four read-only tools", async () => {
  const c = await connect({ cwd: ORCHARD });
  const names = (await c.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["get_project_context", "get_source_excerpt", "list_project_sources", "search_project_history"]);
});

test("Orchard session recovers the old decision with date, excerpt and source", async () => {
  const c = await connect({ cwd: path.join(ORCHARD, "firmware") });
  const { json } = await call(c, "search_project_history", { query: "Do we still have the LoRa radio?" });
  assert.equal(json.project, "orchard");
  assert.ok(json.last_import);
  const top = json.results[0];
  assert.equal(top.author_role, "user");
  assert.equal(top.kind, "user_decision");
  assert.equal(top.message_date, "2026-06-02T14:10:00.000Z");
  assert.match(top.excerpt, /We decided to postpone the LoRa radio to v2/);
  assert.equal(top.conversation_title, "Orchard — v1 BOM review");
  assert.equal(top.url, "https://chatgpt.com/c/6a1f0c2e-0002-4d6e-9c11-orchard00002");
  // The abandoned edit ("keep the LoRa radio") is never returned.
  assert.ok(!json.results.some((r: any) => /keep the LoRa radio/.test(r.excerpt)));
  // The older proposal is returned, labelled as a suggestion / earlier statement.
  const older = json.results.find((r: any) => r.conversation_title === "Orchard — radio architecture" && r.author_role === "assistant");
  assert.match(older.evidence_status, /suggestion/);

  const ex = await call(c, "get_source_excerpt", { message_id: top.message_id, context: 1 });
  assert.equal(ex.json.message.message_id, top.message_id);
  assert.equal(ex.json.context.length, 2);
});

test("a Orchard session cannot read Wayfinder, even when asked by name", async () => {
  const c = await connect({ cwd: ORCHARD });
  for (const tool of ["search_project_history", "get_project_context", "list_project_sources"]) {
    const r = await call(c, tool, { project: "wayfinder", query: "trail regions offline" });
    assert.ok(r.isError, `${tool} must refuse`);
    assert.match(r.text, /bound to project "orchard"/);
  }
  const own = await call(c, "search_project_history", { query: "trail regions offline airplane mode", limit: 10 });
  assert.ok(own.json.results.every((r: any) => r.conversation_title.startsWith("Orchard")), "only Orchard sources");
  const other = await call(c, "search_project_history", { query: "trail" });
  assert.equal(other.json.result_count, 0);
  assert.ok(other.json.missing_evidence_note);

  // Guessing a Wayfinder message id from a Orchard session returns nothing.
  const sb = await connect({ cwd: WAYFINDER });
  const sbHit = (await call(sb, "search_project_history", { query: "airplane mode" })).json.results[0];
  const leak = await call(c, "get_source_excerpt", { message_id: sbHit.message_id });
  assert.ok(leak.isError);
  assert.match(leak.text, /does not exist in project "orchard"/);
});

test("Wayfinder separates requirement, test claim and conflicting decisions", async () => {
  const c = await connect({ cwd: WAYFINDER });
  const req = (await call(c, "search_project_history", { query: "requirement trail regions offline" })).json;
  const requirement = req.results.find((r: any) => /at least 40 trail regions/.test(r.excerpt));
  assert.equal(requirement.kind, "user_requirement");
  const testClaim = req.results.find((r: any) => /airplane mode/.test(r.excerpt));
  assert.match(testClaim.evidence_status, /test result that ThreadRelay cannot verify/);

  const conflict = (await call(c, "search_project_history", { query: "we decided to use a map renderer" })).json;
  assert.ok(conflict.conflict_note, "two incompatible decisions must be flagged");
});

test("an unlinked directory gets no data and an explanation", async () => {
  const c = await connect({ cwd: os.tmpdir() });
  const r = await call(c, "search_project_history", { query: "LoRa" });
  assert.ok(r.isError);
  assert.match(r.text, /No ThreadRelay project is linked/);
  assert.match(r.text, /threadrelay project link/);
});

test("explicit MCP profile and MCP roots both bind the session", async () => {
  const viaProfile = await connect({ cwd: os.tmpdir(), env: { THREADRELAY_PROJECT: "wayfinder" } });
  assert.equal((await call(viaProfile, "get_project_context")).json.project, "wayfinder");
  const viaRoots = await connect({ cwd: os.tmpdir(), roots: [ORCHARD] });
  const ctx = (await call(viaRoots, "get_project_context", { topic: "LoRa radio" })).json;
  assert.equal(ctx.project, "orchard");
  assert.equal(ctx.codex_consultation, "disabled");
  assert.match(ctx.decisions[0].excerpt, /postpone the LoRa radio/);
  const bad = await connect({ cwd: ORCHARD, env: { THREADRELAY_PROJECT: "nope" } });
  assert.ok((await call(bad, "list_project_sources")).isError);
});

test("codex consent is per project and visible to the session", async () => {
  cli("project", "codex", "orchard", "on");
  const c = await connect({ cwd: ORCHARD });
  assert.equal((await call(c, "get_project_context")).json.codex_consultation, "allowed");
  const sb = await connect({ cwd: WAYFINDER });
  assert.equal((await call(sb, "get_project_context")).json.codex_consultation, "disabled");
  cli("project", "codex", "orchard", "off");
});
