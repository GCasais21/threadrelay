import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDb } from "../src/db.js";
import { parseExportFile, parseSelection } from "../src/importer/parse.js";
import { createProject, deleteProject, deleteSource, importConversations, linkRoot, listSources, projectForDir } from "../src/store.js";
import { searchProject } from "../src/search.js";

const ZIP = path.resolve("examples/demo-export.zip");
const JSON_FILE = path.resolve("examples/demo-export/conversations.json");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "threadrelay-test-"));

test("parses the official ZIP and the bare conversations.json identically", () => {
  const a = parseExportFile(ZIP);
  const b = parseExportFile(JSON_FILE);
  assert.equal(a.conversations.length, 6);
  assert.deepEqual(a.conversations.map((c) => c.externalId), b.conversations.map((c) => c.externalId));
  const bom = a.conversations.find((c) => c.title.includes("BOM"))!;
  assert.match(bom.branchNote ?? "", /branch point/);
  assert.equal(bom.url, "https://chatgpt.com/c/6a1f0c2e-0002-4d6e-9c11-pisco0000002");
});

test("indexes only the active branch of an edited conversation", () => {
  const bom = parseExportFile(ZIP).conversations.find((c) => c.title.includes("BOM"))!;
  const texts = bom.messages.map((m) => m.text).join("\n");
  assert.match(texts, /We decided to postpone inductive charging/);
  assert.doesNotMatch(texts, /keep inductive charging/);
  assert.ok(!bom.messages.some((m) => m.role === "system"));
});

test("re-importing the same conversations yields one copy of each message", () => {
  const db = openDb(":memory:");
  createProject(db, "pisco");
  const parsed = parseExportFile(ZIP);
  const sel = parsed.conversations.filter((c) => c.title.startsWith("Pisco"));
  const r1 = importConversations(db, "pisco", "demo-export.zip", sel, { notSelected: 3, parseErrors: 0 });
  const count = () => (db.prepare("SELECT COUNT(*) n FROM messages").get() as any).n;
  const ftsCount = () => (db.prepare("SELECT COUNT(*) n FROM messages_fts").get() as any).n;
  const n1 = count();
  assert.equal(r1.newSources, 3);
  assert.equal(n1, 11);
  const r2 = importConversations(db, "pisco", "conversations.json", parseExportFile(JSON_FILE).conversations.filter((c) => c.title.startsWith("Pisco")), {
    notSelected: 3,
    parseErrors: 0,
  });
  assert.equal(r2.newSources, 0);
  assert.equal(r2.unchangedSources, 3);
  assert.equal(r2.messagesAdded, 0);
  assert.equal(count(), n1);
  assert.equal(ftsCount(), n1);
  db.exec("INSERT INTO messages_fts(messages_fts) VALUES ('integrity-check')");
});

test("conversations without stable ids get content-derived keys and still dedupe", () => {
  const dir = tmp();
  const f = path.join(dir, "notes.json");
  fs.writeFileSync(
    f,
    JSON.stringify({
      format: "threadrelay-conversations",
      conversations: [{ title: "Note", messages: [{ role: "user", text: "We decided to use LoRa.", created_at: "2026-01-01T00:00:00Z" }] }],
    })
  );
  const db = openDb(":memory:");
  createProject(db, "pisco");
  for (let i = 0; i < 2; i++) importConversations(db, "pisco", "notes.json", parseExportFile(f).conversations, { notSelected: 0, parseErrors: 0 });
  assert.equal((db.prepare("SELECT COUNT(*) n FROM messages").get() as any).n, 1);
  assert.equal((db.prepare("SELECT id_is_derived d FROM sources").get() as any).d, 1);
});

test("invalid exports are reported without touching the index", () => {
  const dir = tmp();
  const bad = path.join(dir, "broken.json");
  fs.writeFileSync(bad, "[{\"title\": \"ok\"");
  assert.throws(() => parseExportFile(bad), /Invalid JSON/);
  const partial = path.join(dir, "partial.json");
  fs.writeFileSync(partial, JSON.stringify([{ title: "no mapping" }, JSON.parse(fs.readFileSync(JSON_FILE, "utf8"))[0]]));
  const r = parseExportFile(partial);
  assert.equal(r.conversations.length, 1);
  assert.equal(r.errors.length, 1);
  const zipNoConv = path.join(dir, "other.zip");
  fs.writeFileSync(zipNoConv, Buffer.from("504b0506000000000000000000000000000000000000", "hex"));
  assert.throws(() => parseExportFile(zipNoConv), /conversations\.json/);
});

test("a failing import rolls back completely", () => {
  const db = openDb(":memory:");
  createProject(db, "pisco");
  const conv = parseExportFile(ZIP).conversations[0];
  const poisoned = { ...conv, messages: [...conv.messages, { ...conv.messages[0], externalId: "x", text: null as unknown as string }] };
  assert.throws(() => importConversations(db, "pisco", "f", [conv, poisoned], { notSelected: 0, parseErrors: 0 }));
  assert.equal((db.prepare("SELECT COUNT(*) n FROM messages").get() as any).n, 0);
  assert.equal((db.prepare("SELECT status FROM imports").get() as any).status, "failed");
});

test("selection parsing", () => {
  assert.deepEqual(parseSelection("1,3-4", 5), [0, 2, 3]);
  assert.deepEqual(parseSelection("all", 2), [0, 1]);
  assert.deepEqual(parseSelection("none", 2), []);
  assert.throws(() => parseSelection("9", 2));
});

test("delete by conversation and by project", () => {
  const db = openDb(":memory:");
  createProject(db, "pisco");
  importConversations(db, "pisco", "f", parseExportFile(ZIP).conversations.slice(0, 2), { notSelected: 0, parseErrors: 0 });
  const p = (db.prepare("SELECT id FROM projects").get() as any).id;
  const [first] = listSources(db, p);
  assert.ok(deleteSource(db, "pisco", first.id));
  assert.equal(listSources(db, p).length, 1);
  deleteProject(db, "pisco");
  assert.equal((db.prepare("SELECT COUNT(*) n FROM messages_fts").get() as any).n, 0);
  assert.equal((db.prepare("SELECT COUNT(*) n FROM sources").get() as any).n, 0);
  db.exec("INSERT INTO messages_fts(messages_fts) VALUES ('integrity-check')");
});

test("search ranks the explicit decision first", () => {
  const db = openDb(":memory:");
  createProject(db, "pisco");
  importConversations(db, "pisco", "f", parseExportFile(ZIP).conversations.slice(0, 3), { notSelected: 0, parseErrors: 0 });
  const p = (db.prepare("SELECT id FROM projects").get() as any).id;
  const r = searchProject(db, p, "Do we still have inductive charging?");
  assert.equal(r[0].kind, "user_decision");
  assert.match(r[0].excerpt, /postpone inductive charging/);
  assert.equal(r[0].message_date, "2026-06-02T14:10:00.000Z");
  const older = r.find((x) => x.conversation_title.includes("power architecture"));
  assert.ok(older, "older proposal is still returned as context");
  assert.equal(searchProject(db, p, "airplane").length, 0);
});

test("repository roots: longest match wins and nested dirs resolve", () => {
  const db = openDb(":memory:");
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "a", "b"), { recursive: true });
  createProject(db, "outer");
  createProject(db, "inner");
  linkRoot(db, "outer", dir);
  linkRoot(db, "inner", path.join(dir, "a"));
  assert.equal(projectForDir(db, path.join(dir, "a", "b"))?.project.name, "inner");
  assert.equal(projectForDir(db, dir)?.project.name, "outer");
  assert.equal(projectForDir(db, os.tmpdir()), undefined);
  assert.throws(() => linkRoot(db, "inner", dir), /already linked/);
});

test("Portuguese conversations are supported and accents are ignored", () => {
  const dir = tmp();
  const f = path.join(dir, "pt.json");
  fs.writeFileSync(
    f,
    JSON.stringify({
      format: "threadrelay-conversations",
      conversations: [
        { id: "pt-1", title: "Energia", messages: [{ role: "user", text: "Decidimos adiar o carregamento indutivo para a versão 2.", created_at: "2026-02-01T00:00:00Z" }] },
      ],
    })
  );
  const db = openDb(":memory:");
  createProject(db, "pt");
  importConversations(db, "pt", "pt.json", parseExportFile(f).conversations, { notSelected: 0, parseErrors: 0 });
  const p = (db.prepare("SELECT id FROM projects").get() as any).id;
  const r = searchProject(db, p, "Ainda temos carregamento indutívo? versao");
  assert.equal(r.length, 1);
  assert.equal(r[0].kind, "user_decision");
});
