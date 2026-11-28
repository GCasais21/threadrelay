import path from "node:path";
import { DB, nowIso, transaction } from "./db.js";
import { canonicalDir, isInside } from "./paths.js";
import { classify } from "./text.js";
import type { ParsedConversation } from "./importer/parse.js";

export interface Project {
  id: number;
  name: string;
  created_at: string;
  codex_allowed: number;
}

const NAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function createProject(db: DB, name: string): Project {
  if (!NAME_RE.test(name)) throw new Error("Invalid project name: use lowercase letters, digits, '.', '_' or '-' (e.g. orchard).");
  if (getProject(db, name)) throw new Error(`Project "${name}" already exists.`);
  db.prepare("INSERT INTO projects(name, created_at) VALUES (?, ?)").run(name, nowIso());
  return getProject(db, name)!;
}

export function getProject(db: DB, name: string): Project | undefined {
  return db.prepare("SELECT * FROM projects WHERE name = ?").get(name) as Project | undefined;
}

export function requireProject(db: DB, name: string): Project {
  const p = getProject(db, name);
  if (!p) throw new Error(`Unknown project: "${name}". Create it with: threadrelay project create ${name}`);
  return p;
}

export function listProjects(db: DB): Project[] {
  return db.prepare("SELECT * FROM projects ORDER BY name").all() as unknown as Project[];
}

export function linkRoot(db: DB, projectName: string, dir: string): string {
  const p = requireProject(db, projectName);
  const root = canonicalDir(dir);
  const existing = db.prepare("SELECT r.root_path, p.name FROM project_roots r JOIN projects p ON p.id = r.project_id WHERE r.root_path = ?").get(root) as
    | { root_path: string; name: string }
    | undefined;
  if (existing) {
    if (existing.name === projectName) return root;
    throw new Error(`This directory is already linked to project "${existing.name}". Run 'threadrelay project unlink' first.`);
  }
  db.prepare("INSERT INTO project_roots(project_id, root_path, display_path, added_at) VALUES (?, ?, ?, ?)").run(
    p.id,
    root,
    path.resolve(dir),
    nowIso()
  );
  return root;
}

export function unlinkRoot(db: DB, dir: string): boolean {
  return Number(db.prepare("DELETE FROM project_roots WHERE root_path = ?").run(canonicalDir(dir)).changes) > 0;
}

export function projectRoots(db: DB, projectId: number): string[] {
  return (db.prepare("SELECT display_path FROM project_roots WHERE project_id = ? ORDER BY display_path").all(projectId) as any[]).map((r) => r.display_path);
}

/** Find the project whose registered root contains `dir` (longest match wins). */
export function projectForDir(db: DB, dir: string): { project: Project; root: string } | undefined {
  const target = canonicalDir(dir);
  const rows = db.prepare("SELECT r.root_path, r.display_path, p.* FROM project_roots r JOIN projects p ON p.id = r.project_id").all() as any[];
  let best: any;
  for (const r of rows) {
    if (isInside(r.root_path, target) && (!best || r.root_path.length > best.root_path.length)) best = r;
  }
  if (!best) return undefined;
  return { project: { id: best.id, name: best.name, created_at: best.created_at, codex_allowed: best.codex_allowed }, root: best.display_path };
}

export function setCodexAllowed(db: DB, projectName: string, allowed: boolean): void {
  const p = requireProject(db, projectName);
  db.prepare("UPDATE projects SET codex_allowed = ? WHERE id = ?").run(allowed ? 1 : 0, p.id);
}

export function deleteProject(db: DB, projectName: string): void {
  const p = requireProject(db, projectName);
  transaction(db, () => {
    // Explicit deletes keep the FTS index in sync through the delete trigger.
    db.prepare("DELETE FROM messages WHERE project_id = ?").run(p.id);
    db.prepare("DELETE FROM projects WHERE id = ?").run(p.id);
  });
}

export function deleteSource(db: DB, projectName: string, sourceId: number): boolean {
  const p = requireProject(db, projectName);
  return transaction(db, () => {
    const src = db.prepare("SELECT id FROM sources WHERE id = ? AND project_id = ?").get(sourceId, p.id);
    if (!src) return false;
    db.prepare("DELETE FROM messages WHERE source_id = ?").run(sourceId);
    db.prepare("DELETE FROM sources WHERE id = ?").run(sourceId);
    return true;
  });
}

export interface SourceRow {
  id: number;
  origin: string;
  title: string;
  url: string | null;
  created_at: string | null;
  updated_at: string | null;
  last_imported_at: string;
  branch_note: string | null;
  message_count: number;
}

export function listSources(db: DB, projectId: number): SourceRow[] {
  return db
    .prepare(
      `SELECT s.id, s.origin, s.title, s.url, s.created_at, s.updated_at, s.last_imported_at, s.branch_note,
              (SELECT COUNT(*) FROM messages m WHERE m.source_id = s.id) AS message_count
       FROM sources s WHERE s.project_id = ? ORDER BY COALESCE(s.updated_at, s.created_at) DESC`
    )
    .all(projectId) as unknown as SourceRow[];
}

export function lastImport(db: DB, projectId: number): { finished_at: string; file_name: string } | undefined {
  return db
    .prepare("SELECT finished_at, file_name FROM imports WHERE project_id = ? AND status = 'ok' ORDER BY finished_at DESC LIMIT 1")
    .get(projectId) as any;
}

export interface ImportReport {
  importId: number;
  selected: number;
  notSelected: number;
  parseErrors: number;
  newSources: number;
  updatedSources: number;
  unchangedSources: number;
  messagesAdded: number;
  messagesRemoved: number;
}

/**
 * Persist the selected conversations into a project. Idempotent: conversations and messages are keyed
 * by origin + stable id (or a content-derived key), so re-importing never duplicates.
 * The whole import is one transaction: a failure leaves the previous index untouched.
 */
export function importConversations(
  db: DB,
  projectName: string,
  fileName: string,
  selected: ParsedConversation[],
  meta: { notSelected: number; parseErrors: number }
): ImportReport {
  const p = requireProject(db, projectName);
  const started = nowIso();
  const importId = Number(
    db.prepare("INSERT INTO imports(project_id, file_name, started_at, status) VALUES (?, ?, ?, 'running')").run(p.id, fileName, started).lastInsertRowid
  );
  const r: ImportReport = {
    importId,
    selected: selected.length,
    notSelected: meta.notSelected,
    parseErrors: meta.parseErrors,
    newSources: 0,
    updatedSources: 0,
    unchangedSources: 0,
    messagesAdded: 0,
    messagesRemoved: 0,
  };
  try {
    transaction(db, () => {
      const findSource = db.prepare("SELECT id FROM sources WHERE project_id = ? AND origin = ? AND external_id = ?");
      const insSource = db.prepare(
        `INSERT INTO sources(project_id, origin, external_id, id_is_derived, title, url, created_at, updated_at, branch_note, file_name, first_imported_at, last_imported_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const updSource = db.prepare(
        "UPDATE sources SET title = ?, url = ?, created_at = ?, updated_at = ?, branch_note = ?, file_name = ?, last_imported_at = ? WHERE id = ?"
      );
      const existingMsgs = db.prepare("SELECT id, external_id, seq, text FROM messages WHERE source_id = ?");
      const insMsg = db.prepare(
        "INSERT INTO messages(source_id, project_id, external_id, id_is_derived, seq, role, created_at, kind, flags, text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      const updMsg = db.prepare("UPDATE messages SET seq = ?, role = ?, created_at = ?, kind = ?, flags = ?, text = ? WHERE id = ?");
      const delMsg = db.prepare("DELETE FROM messages WHERE id = ?");

      for (const c of selected) {
        const found = findSource.get(p.id, c.origin, c.externalId) as { id: number } | undefined;
        let sourceId: number;
        if (found) {
          sourceId = found.id;
          updSource.run(c.title, c.url, c.createdAt, c.updatedAt, c.branchNote, fileName, started, sourceId);
        } else {
          sourceId = Number(
            insSource.run(p.id, c.origin, c.externalId, c.idIsDerived ? 1 : 0, c.title, c.url, c.createdAt, c.updatedAt, c.branchNote, fileName, started, started)
              .lastInsertRowid
          );
          r.newSources++;
        }
        const before = new Map((existingMsgs.all(sourceId) as any[]).map((m) => [m.external_id as string, m]));
        let changed = false;
        const seenIds = new Set<string>();
        c.messages.forEach((m, seq) => {
          if (seenIds.has(m.externalId)) return; // identical duplicated message inside the same conversation
          seenIds.add(m.externalId);
          const { kind, flags } = classify(m.role, m.text);
          const prev = before.get(m.externalId);
          if (prev) {
            before.delete(m.externalId);
            if (prev.text !== m.text || prev.seq !== seq) {
              updMsg.run(seq, m.role, m.createdAt, kind, flags.join(","), m.text, prev.id);
              changed = true;
            }
          } else {
            insMsg.run(sourceId, p.id, m.externalId, m.idIsDerived ? 1 : 0, seq, m.role, m.createdAt, kind, flags.join(","), m.text);
            r.messagesAdded++;
            changed = true;
          }
        });
        // Messages no longer on the active branch are removed so they are not mistaken for decisions.
        for (const stale of before.values()) {
          delMsg.run(stale.id);
          r.messagesRemoved++;
          changed = true;
        }
        if (found) changed ? r.updatedSources++ : r.unchangedSources++;
      }
    });
    db.prepare(
      `UPDATE imports SET finished_at = ?, status = 'ok', selected = ?, not_selected = ?, new_sources = ?, updated_sources = ?,
       unchanged_sources = ?, errors = ?, messages_added = ?, messages_removed = ? WHERE id = ?`
    ).run(nowIso(), r.selected, r.notSelected, r.newSources, r.updatedSources, r.unchangedSources, r.parseErrors, r.messagesAdded, r.messagesRemoved, importId);
    return r;
  } catch (e) {
    db.prepare("UPDATE imports SET finished_at = ?, status = 'failed', detail = ? WHERE id = ?").run(nowIso(), String((e as Error).message), importId);
    throw e;
  }
}
