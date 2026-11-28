import os from "node:os";
import path from "node:path";
import fs from "node:fs";

/** Directory that holds the ThreadRelay database. Always outside any repository checkout. */
export function dataDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.THREADRELAY_HOME) return path.resolve(env.THREADRELAY_HOME);
  if (process.platform === "win32") {
    const base = env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(base, "threadrelay");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "threadrelay");
  }
  const xdg = env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share");
  return path.join(xdg, "threadrelay");
}

export function dbPath(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(dataDir(env), "threadrelay.db");
}

/** Canonical form of a directory for comparisons: absolute, symlinks resolved, case-folded on Windows/macOS. */
export function canonicalDir(p: string): string {
  let abs = path.resolve(p);
  try {
    abs = fs.realpathSync.native(abs);
  } catch {
    /* keep the resolved path if it does not exist (yet) */
  }
  abs = abs.replace(/[\\/]+$/, "") || abs;
  if (process.platform === "win32" || process.platform === "darwin") abs = abs.toLowerCase();
  return abs;
}

/** True when `dir` is `root` or lives inside it. Both must be canonical. */
export function isInside(root: string, dir: string): boolean {
  const rel = path.relative(root, dir);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
