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
const PISCO = path.join(REPO, "examples", "repos", "pisco");
const SIGNBRIDGE = path.join(REPO, "examples", "repos", "signbridge");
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
  cli("project", "create", "pisco", "--root", PISCO);
  cli("project", "create", "signbridge", "--root", SIGNBRIDGE);
  // Only Pisco conversations go to pisco; the cooking chat (#4) is left out by selection.
  const out = cli("import", ZIP, "--project", "pisco", "--select", "1-3");
  assert.match(out, /3 selecionada\(s\) — 3 nova\(s\)/);
  assert.match(out, /Fora por seleção: 3/);
  cli("import", ZIP, "--project", "signbridge", "--match", "SignBridge");
  // Second import of the same file: no duplicates.
  assert.match(cli("import", ZIP, "--project", "pisco", "--select", "1-3"), /0 nova\(s\), 0 atualizada\(s\), 3 sem alterações; 0 mensagem/);
});

after(async () => {
  for (const c of clients) await c.close();
  fs.rmSync(home, { recursive: true, force: true });
});

test("exposes the four read-only tools", async () => {
  const c = await connect({ cwd: PISCO });
  const names = (await c.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["get_project_context", "get_source_excerpt", "list_project_sources", "search_project_history"]);
});

test("Pisco session recovers the old decision with date, excerpt and source", async () => {
  const c = await connect({ cwd: path.join(PISCO, "firmware") });
  const { json } = await call(c, "search_project_history", { query: "Ainda temos carregamento indutivo?" });
  assert.equal(json.project, "pisco");
  assert.ok(json.last_import);
  const top = json.results[0];
  assert.equal(top.author_role, "user");
  assert.equal(top.kind, "user_decision");
  assert.equal(top.message_date, "2026-06-02T14:10:00.000Z");
  assert.match(top.excerpt, /Decidimos adiar o carregamento indutivo para a v2/);
  assert.equal(top.conversation_title, "Pisco — revisão da BOM v1");
  assert.equal(top.url, "https://chatgpt.com/c/6a1f0c2e-0002-4d6e-9c11-pisco0000002");
  // The abandoned edit ("manter o carregamento indutivo") is never returned.
  assert.ok(!json.results.some((r: any) => /manter o carregamento indutivo/.test(r.excerpt)));
  // The older proposal is returned, labelled as a suggestion / earlier statement.
  const older = json.results.find((r: any) => r.conversation_title === "Pisco — arquitetura de energia" && r.author_role === "assistant");
  assert.match(older.evidence_status, /suggestion/);

  const ex = await call(c, "get_source_excerpt", { message_id: top.message_id, context: 1 });
  assert.equal(ex.json.message.message_id, top.message_id);
  assert.equal(ex.json.context.length, 2);
});

test("a Pisco session cannot read SignBridge, even when asked by name", async () => {
  const c = await connect({ cwd: PISCO });
  for (const tool of ["search_project_history", "get_project_context", "list_project_sources"]) {
    const r = await call(c, tool, { project: "signbridge", query: "gestos LGP offline" });
    assert.ok(r.isError, `${tool} must refuse`);
    assert.match(r.text, /bound to project "pisco"/);
  }
  const own = await call(c, "search_project_history", { query: "gestos LGP offline modo avião", limit: 10 });
  assert.ok(own.json.results.every((r: any) => r.conversation_title.startsWith("Pisco")), "only Pisco sources");
  const lgp = await call(c, "search_project_history", { query: "LGP" });
  assert.equal(lgp.json.result_count, 0);
  assert.ok(lgp.json.missing_evidence_note);

  // Guessing a SignBridge message id from a Pisco session returns nothing.
  const sb = await connect({ cwd: SIGNBRIDGE });
  const sbHit = (await call(sb, "search_project_history", { query: "modo avião" })).json.results[0];
  const leak = await call(c, "get_source_excerpt", { message_id: sbHit.message_id });
  assert.ok(leak.isError);
  assert.match(leak.text, /does not exist in project "pisco"/);
});

test("SignBridge separates requirement, test claim and conflicting decisions", async () => {
  const c = await connect({ cwd: SIGNBRIDGE });
  const req = (await call(c, "search_project_history", { query: "requisito gestos LGP offline" })).json;
  const requirement = req.results.find((r: any) => /pelo menos 40 gestos LGP/.test(r.excerpt));
  assert.equal(requirement.kind, "user_requirement");
  const testClaim = req.results.find((r: any) => /modo avião/.test(r.excerpt));
  assert.match(testClaim.evidence_status, /test result that ThreadRelay cannot verify/);

  const conflict = (await call(c, "search_project_history", { query: "decidimos usar reconhecimento de gestos" })).json;
  assert.ok(conflict.conflict_note, "two incompatible decisions must be flagged");
});

test("an unlinked directory gets no data and an explanation", async () => {
  const c = await connect({ cwd: os.tmpdir() });
  const r = await call(c, "search_project_history", { query: "indutivo" });
  assert.ok(r.isError);
  assert.match(r.text, /No ThreadRelay project is linked/);
  assert.match(r.text, /threadrelay project link/);
});

test("explicit MCP profile and MCP roots both bind the session", async () => {
  const viaProfile = await connect({ cwd: os.tmpdir(), env: { THREADRELAY_PROJECT: "signbridge" } });
  assert.equal((await call(viaProfile, "get_project_context")).json.project, "signbridge");
  const viaRoots = await connect({ cwd: os.tmpdir(), roots: [PISCO] });
  const ctx = (await call(viaRoots, "get_project_context", { topic: "carregamento indutivo" })).json;
  assert.equal(ctx.project, "pisco");
  assert.equal(ctx.codex_consultation, "disabled");
  assert.match(ctx.decisions[0].excerpt, /adiar o carregamento indutivo/);
  const bad = await connect({ cwd: PISCO, env: { THREADRELAY_PROJECT: "nope" } });
  assert.ok((await call(bad, "list_project_sources")).isError);
});

test("codex consent is per project and visible to the session", async () => {
  cli("project", "codex", "pisco", "on");
  const c = await connect({ cwd: PISCO });
  assert.equal((await call(c, "get_project_context")).json.codex_consultation, "allowed");
  const sb = await connect({ cwd: SIGNBRIDGE });
  assert.equal((await call(sb, "get_project_context")).json.codex_consultation, "disabled");
  cli("project", "codex", "pisco", "off");
});
