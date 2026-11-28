import { DB } from "./db.js";
import { buildFtsQuery, evidenceStatus } from "./text.js";
import { lastImport, listSources, projectRoots, type Project } from "./store.js";

export interface Excerpt {
  message_id: number;
  source_id: number;
  conversation_title: string;
  conversation_date: string | null;
  message_date: string | null;
  author_role: string;
  kind: string;
  evidence_status: string;
  excerpt: string;
  truncated: boolean;
  reference: string;
  url: string | null;
}

const MAX_FULL = 600;

function toExcerpt(r: any, snippet?: string): Excerpt {
  const flags = r.flags ? String(r.flags).split(",").filter(Boolean) : [];
  const full = String(r.text);
  const short = full.length <= MAX_FULL;
  return {
    message_id: r.id,
    source_id: r.source_id,
    conversation_title: r.title,
    conversation_date: r.s_created_at,
    message_date: r.created_at,
    author_role: r.role,
    kind: r.kind,
    evidence_status: evidenceStatus(r.kind, flags),
    excerpt: short ? full : snippet ?? full.slice(0, MAX_FULL) + "…",
    truncated: !short,
    reference: `threadrelay:${r.origin}:${r.s_external_id}#${r.external_id}`,
    url: r.url,
  };
}

const SELECT_COLS = `m.id, m.source_id, m.external_id, m.role, m.created_at, m.kind, m.flags, m.text,
  s.title, s.url, s.origin, s.external_id AS s_external_id, s.created_at AS s_created_at`;

/** Full-text search restricted to one project. `projectId` comes from the server's validated binding only. */
export function searchProject(db: DB, projectId: number, query: string, limit = 5, kinds?: string[]): Excerpt[] {
  const fts = buildFtsQuery(query);
  if (!fts) return [];
  const lim = Math.max(1, Math.min(10, Math.floor(limit)));
  const kindFilter = kinds?.length ? `AND m.kind IN (${kinds.map(() => "?").join(",")})` : "";
  const rows = db
    .prepare(
      `SELECT ${SELECT_COLS}, bm25(messages_fts) AS score,
              snippet(messages_fts, 0, '**', '**', '…', 40) AS snip
       FROM messages_fts JOIN messages m ON m.id = messages_fts.rowid JOIN sources s ON s.id = m.source_id
       WHERE messages_fts MATCH ? AND m.project_id = ? AND s.project_id = ? ${kindFilter}
       ORDER BY score LIMIT 60`
    )
    .all(fts, projectId, projectId, ...(kinds ?? [])) as any[];
  // Re-rank: text relevance first, explicit user decisions boosted, recency as a mild tie-breaker.
  const times = rows.map((r) => Date.parse(r.created_at ?? r.s_created_at ?? "") || 0);
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const scored = rows.map((r, i) => {
    const rel = -r.score;
    const boost = r.kind === "user_decision" ? 1.6 : r.kind === "user_requirement" ? 1.4 : r.kind === "user_statement" ? 1.1 : 1;
    const recency = tMax > tMin ? (times[i] - tMin) / (tMax - tMin) : 0;
    return { r, s: rel * boost * (1 + 0.15 * recency) };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, lim).map(({ r }) => toExcerpt(r, r.snip));
}

export function getExcerpt(db: DB, projectId: number, messageId: number, context = 2) {
  const target = db
    .prepare(`SELECT ${SELECT_COLS}, m.seq FROM messages m JOIN sources s ON s.id = m.source_id WHERE m.id = ? AND m.project_id = ? AND s.project_id = ?`)
    .get(messageId, projectId, projectId) as any;
  if (!target) return null;
  const ctx = Math.max(0, Math.min(5, Math.floor(context)));
  const around = db
    .prepare(
      `SELECT ${SELECT_COLS}, m.seq FROM messages m JOIN sources s ON s.id = m.source_id
       WHERE m.source_id = ? AND m.project_id = ? AND m.seq BETWEEN ? AND ? ORDER BY m.seq`
    )
    .all(target.source_id, projectId, target.seq - ctx, target.seq + ctx) as any[];
  return {
    message: { ...toExcerpt(target), excerpt: target.text, truncated: false },
    context: around
      .filter((r) => r.id !== target.id)
      .map((r) => ({ position: r.seq < target.seq ? "before" : "after", ...toExcerpt(r) })),
  };
}

export function recentDecisions(db: DB, projectId: number, limit = 5): Excerpt[] {
  const rows = db
    .prepare(
      `SELECT ${SELECT_COLS} FROM messages m JOIN sources s ON s.id = m.source_id
       WHERE m.project_id = ? AND m.kind = 'user_decision' ORDER BY COALESCE(m.created_at, s.created_at) DESC LIMIT ?`
    )
    .all(projectId, limit) as any[];
  return rows.map((r) => toExcerpt(r));
}

export function projectContext(db: DB, project: Project, topic?: string) {
  const sources = listSources(db, project.id);
  const li = lastImport(db, project.id);
  const decisions = topic ? searchProject(db, project.id, topic, 5, ["user_decision", "user_requirement"]) : recentDecisions(db, project.id, 5);
  return {
    project: project.name,
    repository_roots: projectRoots(db, project.id),
    source_count: sources.length,
    message_count: sources.reduce((n, s) => n + s.message_count, 0),
    last_import: li?.finished_at ?? null,
    codex_consultation: project.codex_allowed ? "allowed" : "disabled",
    topic: topic ?? null,
    decisions,
    decisions_note: topic
      ? "Explicit user decisions and requirements matching the topic, most relevant first. Use search_project_history for suggestions and other context."
      : "Most recent explicit user decisions in this project.",
  };
}

/** Flag when several explicit decisions match the same query: the newer one only wins if it explicitly replaces the older. */
export function conflictNote(results: Excerpt[]): string | null {
  const decisions = results.filter((r) => r.kind === "user_decision");
  const convs = new Set(decisions.map((d) => d.source_id));
  if (decisions.length >= 2 && convs.size >= 2) {
    return "Several explicit user decisions from different conversations match. Do not assume the newest wins: check whether one explicitly replaces the other. If not, present both with their sources.";
  }
  return null;
}
