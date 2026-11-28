import { fileURLToPath } from "node:url";
import { DB } from "./db.js";
import { getProject, projectForDir, type Project } from "./store.js";

export type Binding =
  | { ok: true; project: Project; via: "profile" | "root"; detail: string }
  | { ok: false; reason: string };

export const SETUP_HELP =
  "To bind a repository: `threadrelay project create <name>` then `threadrelay project link <name> <repo-root>`, " +
  "and restart the Claude Code session in that repository. Alternatively configure an explicit MCP profile with " +
  "the environment variable THREADRELAY_PROJECT=<name>.";

/**
 * Decide which single project this server instance may read. The model never chooses: the scope comes from an
 * explicit profile (THREADRELAY_PROJECT) or from a session directory that matches a registered repository root.
 */
export function resolveBinding(db: DB, opts: { profile?: string; rootUris?: string[]; dirs?: string[] }): Binding {
  if (opts.profile) {
    const p = getProject(db, opts.profile);
    if (!p) return { ok: false, reason: `THREADRELAY_PROJECT="${opts.profile}" does not match any ThreadRelay project. ${SETUP_HELP}` };
    return { ok: true, project: p, via: "profile", detail: "THREADRELAY_PROJECT" };
  }
  const candidates: string[] = [];
  for (const uri of opts.rootUris ?? []) {
    if (uri.startsWith("file:")) {
      try {
        candidates.push(fileURLToPath(uri));
      } catch {
        /* ignore malformed roots */
      }
    }
  }
  candidates.push(...(opts.dirs ?? []).filter(Boolean));
  const matches = new Map<string, { project: Project; root: string; dir: string }>();
  for (const dir of candidates) {
    const m = projectForDir(db, dir);
    if (m && !matches.has(m.project.name)) matches.set(m.project.name, { ...m, dir });
  }
  if (matches.size === 1) {
    const m = [...matches.values()][0];
    return { ok: true, project: m.project, via: "root", detail: m.root };
  }
  if (matches.size > 1) {
    return {
      ok: false,
      reason: `The session directories match more than one project (${[...matches.keys()].join(", ")}). Refusing to choose. Set THREADRELAY_PROJECT explicitly.`,
    };
  }
  return {
    ok: false,
    reason: `No ThreadRelay project is linked to this session's directory (${candidates.join(", ") || "unknown"}). ${SETUP_HELP}`,
  };
}
