#!/usr/bin/env node
import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);

// src/quiet.ts
var original = process.emitWarning.bind(process);
process.emitWarning = ((warning, ...rest) => {
  const msg = typeof warning === "string" ? warning : warning?.message;
  const type = typeof rest[0] === "string" ? rest[0] : rest[0]?.type ?? warning?.name;
  if (type === "ExperimentalWarning" && /SQLite/i.test(String(msg))) return;
  return original(warning, ...rest);
});

// src/cli.ts
import readline from "node:readline/promises";
import { parseArgs } from "node:util";

// src/db.ts
import fs2 from "node:fs";
import path2 from "node:path";
import { createRequire } from "node:module";

// src/paths.ts
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
function dataDir(env = process.env) {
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
function dbPath(env = process.env) {
  return path.join(dataDir(env), "threadrelay.db");
}
function canonicalDir(p) {
  let abs = path.resolve(p);
  try {
    abs = fs.realpathSync.native(abs);
  } catch {
  }
  abs = abs.replace(/[\\/]+$/, "") || abs;
  if (process.platform === "win32" || process.platform === "darwin") abs = abs.toLowerCase();
  return abs;
}
function isInside(root, dir) {
  const rel = path.relative(root, dir);
  return rel === "" || !rel.startsWith("..") && !path.isAbsolute(rel);
}

// src/db.ts
var { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
var SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  codex_allowed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS project_roots (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  root_path TEXT NOT NULL UNIQUE,
  display_path TEXT NOT NULL,
  added_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  origin TEXT NOT NULL,
  external_id TEXT NOT NULL,
  id_is_derived INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  url TEXT,
  created_at TEXT,
  updated_at TEXT,
  branch_note TEXT,
  file_name TEXT,
  first_imported_at TEXT NOT NULL,
  last_imported_at TEXT NOT NULL,
  UNIQUE (project_id, origin, external_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL,
  id_is_derived INTEGER NOT NULL DEFAULT 0,
  seq INTEGER NOT NULL,
  role TEXT NOT NULL,
  created_at TEXT,
  kind TEXT NOT NULL,
  flags TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  UNIQUE (source_id, external_id)
);
CREATE INDEX IF NOT EXISTS messages_project ON messages(project_id);
CREATE INDEX IF NOT EXISTS messages_source_seq ON messages(source_id, seq);
CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
  text, content='messages', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
  INSERT INTO messages_fts(rowid, text) VALUES (new.id, new.text);
END;
CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, text) VALUES ('delete', old.id, old.text);
END;
CREATE TRIGGER IF NOT EXISTS messages_au AFTER UPDATE OF text ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, text) VALUES ('delete', old.id, old.text);
  INSERT INTO messages_fts(rowid, text) VALUES (new.id, new.text);
END;
CREATE TABLE IF NOT EXISTS imports (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  selected INTEGER NOT NULL DEFAULT 0,
  not_selected INTEGER NOT NULL DEFAULT 0,
  new_sources INTEGER NOT NULL DEFAULT 0,
  updated_sources INTEGER NOT NULL DEFAULT 0,
  unchanged_sources INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  messages_added INTEGER NOT NULL DEFAULT 0,
  messages_removed INTEGER NOT NULL DEFAULT 0,
  detail TEXT
);
`;
function openDb(file = dbPath()) {
  if (file !== ":memory:") fs2.mkdirSync(path2.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  db.prepare("INSERT OR IGNORE INTO meta(key, value) VALUES ('schema_version', '1')").run();
  return db;
}
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err2) {
    db.exec("ROLLBACK");
    throw err2;
  }
}

// src/importer/parse.ts
import fs3 from "node:fs";
import path3 from "node:path";

// node_modules/fflate/esm/index.mjs
import { createRequire as createRequire2 } from "module";
var require2 = createRequire2("/");
var _a;
var Worker;
var isMarkedAsUntransferable;
try {
  _a = require2("worker_threads"), Worker = _a.Worker, isMarkedAsUntransferable = _a.isMarkedAsUntransferable;
} catch (e) {
}
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i2 = 0; i2 < 31; ++i2) {
    b[i2] = start += 1 << eb[i2 - 1];
  }
  var r = new i32(b[30]);
  for (var i2 = 1; i2 < 30; ++i2) {
    for (var j = b[i2]; j < b[i2 + 1]; ++j) {
      r[j] = j - b[i2] << 5 | i2;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var x;
var i;
var hMap = (function(cd, mb, r) {
  var s = cd.length;
  var i2 = 0;
  var l = new u16(mb);
  for (; i2 < s; ++i2) {
    if (cd[i2])
      ++l[cd[i2] - 1];
  }
  var le = new u16(mb);
  for (i2 = 1; i2 < mb; ++i2) {
    le[i2] = le[i2 - 1] + l[i2 - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        var sv = i2 << 4 | cd[i2];
        var r_1 = mb - cd[i2];
        var v = le[cd[i2] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        co[i2] = rev[le[cd[i2] - 1]++] >> 15 - cd[i2];
      }
    }
  }
  return co;
});
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i2 = 1; i2 < a.length; ++i2) {
    if (a[i2] > m)
      m = a[i2];
  }
  return m;
};
var bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
  // determined by unknown compression method
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0;
  if (!sl || st.f && !st.l)
    return buf || new u8(0);
  var noBuf = !buf;
  var resize = noBuf || st.i != 2;
  var noSt = st.i;
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  var tbts = sl * 8;
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, t), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i2 = 0; i2 < hcLen; ++i2) {
          clt[clim[i2]] = bits(dat, pos + i2 * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i2 = 0; i2 < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i2++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i2 - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i2++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i2 = sym - 257, b = fleb[i2];
          add = bits(dat, pos, (1 << b) - 1) + fl[i2];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final);
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var et = /* @__PURE__ */ new u8(0);
var b2 = function(d, b) {
  return d[b] | d[b + 1] << 8;
};
var b4 = function(d, b) {
  return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
};
var b8 = function(d, b) {
  return b4(d, b) + b4(d, b + 4) * 4294967296;
};
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}
var dutf8 = function(d) {
  for (var r = "", i2 = 0; ; ) {
    var c = d[i2++];
    var eb = (c > 127) + (c > 223) + (c > 239);
    if (i2 + eb > d.length)
      return { s: r, r: slc(d, i2 - 1) };
    if (!eb)
      r += String.fromCharCode(c);
    else if (eb == 3) {
      c = ((c & 15) << 18 | (d[i2++] & 63) << 12 | (d[i2++] & 63) << 6 | d[i2++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
    } else if (eb & 1)
      r += String.fromCharCode((c & 31) << 6 | d[i2++] & 63);
    else
      r += String.fromCharCode((c & 15) << 12 | (d[i2++] & 63) << 6 | d[i2++] & 63);
  }
};
function strFromU8(dat, latin1) {
  if (latin1) {
    var r = "";
    for (var i2 = 0; i2 < dat.length; i2 += 16384)
      r += String.fromCharCode.apply(null, dat.subarray(i2, i2 + 16384));
    return r;
  } else if (td) {
    return td.decode(dat);
  } else {
    var _a2 = dutf8(dat), s = _a2.s, r = _a2.r;
    if (r.length)
      err(8);
    return s;
  }
}
var slzh = function(d, b) {
  return b + 30 + b2(d, b + 26) + b2(d, b + 28);
};
var zh = function(d, b, z) {
  var fnl = b2(d, b + 28), efl = b2(d, b + 30), fn = strFromU8(d.subarray(b + 46, b + 46 + fnl), !(b2(d, b + 8) & 2048)), es = b + 46 + fnl;
  var _a2 = z64hs(d, es, efl, z, b4(d, b + 20), b4(d, b + 24), b4(d, b + 42)), sc = _a2[0], su = _a2[1], off = _a2[2];
  return [b2(d, b + 10), sc, su, fn, es + efl + b2(d, b + 32), off];
};
var z64hs = function(d, b, l, z, sc, su, off) {
  var nsc = sc == 4294967295, nsu = su == 4294967295, noff = off == 4294967295, e = b + l;
  var nf = nsc + nsu + noff;
  if (z && nf) {
    for (; b + 4 < e; b += 4 + b2(d, b + 2)) {
      if (b2(d, b) == 1) {
        return [
          nsc ? b8(d, b + 4 + 8 * nsu) : sc,
          nsu ? b8(d, b + 4) : su,
          noff ? b8(d, b + 4 + 8 * (nsu + nsc)) : off,
          1
        ];
      }
    }
    if (z < 2)
      err(13);
  }
  return [sc, su, off, 0];
};
function unzipSync(data, opts) {
  var files = {};
  var e = data.length - 22;
  for (; b4(data, e) != 101010256; --e) {
    if (!e || data.length - e > 65558)
      err(13);
  }
  ;
  var c = b2(data, e + 8);
  if (!c)
    return {};
  var o = b4(data, e + 16);
  var z = b4(data, e - 20) == 117853008;
  if (z) {
    var ze = b4(data, e - 12);
    z = b4(data, ze) == 101075792;
    if (z) {
      c = b4(data, ze + 32);
      o = b4(data, ze + 48);
    }
  }
  var fltr = opts && opts.filter;
  for (var i2 = 0; i2 < c; ++i2) {
    var _a2 = zh(data, o, z), c_2 = _a2[0], sc = _a2[1], su = _a2[2], fn = _a2[3], no = _a2[4], off = _a2[5], b = slzh(data, off);
    o = no;
    if (!fltr || fltr({
      name: fn,
      size: sc,
      originalSize: su,
      compression: c_2
    })) {
      if (!c_2)
        files[fn] = slc(data, b, b + sc);
      else if (c_2 == 8)
        files[fn] = inflateSync(data.subarray(b, b + sc), { out: new u8(su) });
      else
        err(14, "unknown compression type " + c_2);
    }
  }
  return files;
}

// src/text.ts
import crypto from "node:crypto";
function stripAccents(s) {
  return s.normalize("NFD").replace(new RegExp("\\p{M}+", "gu"), "");
}
function sha(s, len = 16) {
  return crypto.createHash("sha256").update(s).digest("hex").slice(0, len);
}
var STOPWORDS = new Set(
  // Portuguese
  "a o os as um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para pra com sem e ou mas que se ao aos ja ainda nao sim temos tem ter tinha foi era ser estar esta este isto isso esse essa qual quais quando onde como porque sobre entre ate mais menos muito pouco ha eu tu ele ela nos vos eles elas meu minha nosso nossa seu sua lhe me te ja vamos continua continuar ultima ultimo decisao the an and or but of to in on at for with without is are was were be been do does did we you they it this that these those what which when where how why still have has had our your their about".split(/\s+/)
);
function buildFtsQuery(input) {
  const tokens = stripAccents(input.toLowerCase()).match(/[\p{L}\p{N}]+/gu) ?? [];
  const terms = /* @__PURE__ */ new Set();
  for (const t of tokens) {
    if (t.length < 2 || STOPWORDS.has(t)) continue;
    const stem = t.length > 5 ? t.slice(0, Math.max(5, t.length - 2)) : t;
    terms.add(`"${stem}"*`);
  }
  if (terms.size === 0) return null;
  return [...terms].join(" OR ");
}
var DECISION = new RegExp(
  [
    "\\bdecid(i|imos|ido|ida|imos que)\\b",
    "fica decidido",
    "\\bdecisao\\b",
    "\\bvamos (adiar|retirar|remover|usar|manter|tirar|trocar|deixar)",
    "\\badia(r|mos|do)\\b",
    "\\bretira(r|mos|do)\\b",
    "\\bremov(er|emos|ido)\\b",
    "\\bopt(amos|ei)\\b",
    "\\bescolh(emos|i)\\b",
    "\\bdeix(amos|ei) de\\b",
    "\\bsubstitu(imos|i|ir)\\b",
    "a partir de agora",
    "nao vamos",
    "fica fora",
    "\\bwe decided\\b",
    "\\bdecision\\b",
    "\\blet'?s go with\\b",
    "\\bwe('| wi)ll (drop|use|keep|postpone|defer)\\b",
    "\\b(postpone|defer|drop)(d|ped)?\\b",
    "\\bgoing forward\\b"
  ].join("|"),
  "i"
);
var TEST_CLAIM = /\b(testad[oa]s?|teste(s)? (passou|passaram|feito)|testei|testamos|funciona(m)? offline|modo aviao|tested|tests? pass(ed)?|works offline|validad[oa]s?|validated)\b/i;
var REQUIREMENT = /\b(requisito|requirement|tem de|tem que|must|obrigatorio|required)\b/i;
function classify(role, text) {
  const norm = stripAccents(text.toLowerCase());
  const flags = [];
  if (TEST_CLAIM.test(norm)) flags.push("test_claim");
  if (role === "user") {
    const kind = DECISION.test(norm) ? "user_decision" : REQUIREMENT.test(norm) ? "user_requirement" : "user_statement";
    return { kind, flags };
  }
  if (role === "assistant") return { kind: "assistant_suggestion", flags };
  return { kind: "other", flags };
}
function evidenceStatus(kind, flags) {
  const base = kind === "user_decision" ? "explicit user decision (verify it was not superseded later)" : kind === "user_requirement" ? "requirement stated by the user (what was asked for, not proof it is implemented)" : kind === "user_statement" ? "user statement (not phrased as a decision)" : kind === "assistant_suggestion" ? "assistant suggestion from a past conversation, not a decision" : "other";
  return flags.includes("test_claim") ? `${base}; mentions a test result that ThreadRelay cannot verify \u2014 check the current code/build` : base;
}

// src/importer/parse.ts
var CONVERSATION_FILE = /(^|\/)conversations(-\d+)?\.json$/i;
function parseExportFile(file) {
  const fileName = path3.basename(file);
  const buf = fs3.readFileSync(file);
  const isZip = buf.length > 4 && buf[0] === 80 && buf[1] === 75;
  let payloads = [];
  if (isZip) {
    let entries;
    try {
      entries = unzipSync(new Uint8Array(buf), { filter: (f) => CONVERSATION_FILE.test(f.name) });
    } catch (e) {
      throw new Error(`N\xE3o foi poss\xEDvel ler o ZIP (${e.message}). O ficheiro est\xE1 completo?`);
    }
    const names = Object.keys(entries).sort();
    if (names.length === 0) {
      throw new Error("O ZIP n\xE3o cont\xE9m conversations.json. Use a exporta\xE7\xE3o oficial do ChatGPT (Settings \u2192 Data controls \u2192 Export).");
    }
    for (const n of names) payloads.push(parseJson(strFromU8(entries[n]), n));
  } else {
    payloads = [parseJson(buf.toString("utf8"), fileName)];
  }
  const result = { fileName, format: "chatgpt-export", conversations: [], errors: [] };
  let index = 0;
  for (const payload of payloads) {
    if (isThreadRelayJson(payload)) {
      result.format = "threadrelay-json";
      for (const c of payload.conversations) collect(result, index++, c, parseSimpleConversation);
    } else {
      const list = Array.isArray(payload) ? payload : [payload];
      for (const c of list) collect(result, index++, c, parseChatGptConversation);
    }
  }
  return result;
}
function parseJson(text, name) {
  try {
    return JSON.parse(text.replace(/^﻿/, ""));
  } catch (e) {
    throw new Error(`JSON inv\xE1lido em ${name}: ${e.message}`);
  }
}
function collect(result, index, raw, fn) {
  try {
    const conv = fn(raw);
    if (conv.messages.length === 0) throw new Error("conversa sem mensagens de texto");
    result.conversations.push(conv);
  } catch (e) {
    const title = raw && typeof raw === "object" && typeof raw.title === "string" ? raw.title : null;
    result.errors.push({ index, title, error: e.message });
  }
}
function isoFromEpoch(v) {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return new Date(v * 1e3).toISOString();
  if (typeof v === "string" && v) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}
function chatGptText(message) {
  const content = message?.content;
  if (!content) return null;
  if (message?.metadata?.is_visually_hidden_from_conversation) return null;
  switch (content.content_type) {
    case "text":
    case "multimodal_text": {
      const parts = Array.isArray(content.parts) ? content.parts : [];
      const strings = parts.filter((p) => typeof p === "string");
      const t = strings.join("\n").trim();
      return t || null;
    }
    case "code":
      return typeof content.text === "string" && content.text.trim() ? "```\n" + content.text.trim() + "\n```" : null;
    default:
      return null;
  }
}
function parseChatGptConversation(conv) {
  if (!conv || typeof conv !== "object" || typeof conv.mapping !== "object" || conv.mapping === null) {
    throw new Error("formato n\xE3o reconhecido (falta 'mapping')");
  }
  const mapping = conv.mapping;
  const nodeIds = Object.keys(mapping);
  let branchNote = null;
  let leaf = typeof conv.current_node === "string" && mapping[conv.current_node] ? conv.current_node : void 0;
  const branching = nodeIds.filter((id) => Array.isArray(mapping[id]?.children) && mapping[id].children.length > 1).length;
  if (!leaf) {
    const leaves = nodeIds.filter((id) => !mapping[id]?.children?.length);
    leaves.sort((a, b) => (mapping[b]?.message?.create_time ?? 0) - (mapping[a]?.message?.create_time ?? 0));
    leaf = leaves[0];
    if (branching > 0) {
      branchNote = `Sem current_node e com ${branching} ramifica\xE7\xE3o(\xF5es): \xE9 indexado o ramo mais recente. Confirme que \xE9 a sequ\xEAncia ativa.`;
    }
  } else if (branching > 0) {
    branchNote = `${branching} ramifica\xE7\xE3o(\xF5es) (edi\xE7\xF5es/regenera\xE7\xF5es): s\xF3 a sequ\xEAncia ativa \xE9 indexada.`;
  }
  const path5 = [];
  const seen = /* @__PURE__ */ new Set();
  for (let id = leaf; id && mapping[id] && !seen.has(id); id = mapping[id].parent ?? void 0) {
    seen.add(id);
    path5.push(mapping[id]);
  }
  path5.reverse();
  const convId = typeof conv.conversation_id === "string" ? conv.conversation_id : typeof conv.id === "string" ? conv.id : null;
  const createdAt = isoFromEpoch(conv.create_time);
  const messages = [];
  for (const node of path5) {
    const m = node.message;
    const role = m?.author?.role;
    if (role !== "user" && role !== "assistant") continue;
    const text = chatGptText(m);
    if (!text) continue;
    const mid = typeof m.id === "string" ? m.id : typeof node.id === "string" ? node.id : null;
    const at = isoFromEpoch(m.create_time) ?? null;
    messages.push({
      externalId: mid ?? sha(`${role}|${at}|${text}`),
      idIsDerived: !mid,
      role,
      createdAt: at,
      text
    });
  }
  const title = typeof conv.title === "string" && conv.title.trim() ? conv.title.trim() : "(sem t\xEDtulo)";
  return {
    origin: "chatgpt",
    externalId: convId ?? sha(`${title}|${createdAt}|${messages[0]?.text ?? ""}`),
    idIsDerived: !convId,
    title,
    url: convId ? `https://chatgpt.com/c/${convId}` : null,
    createdAt,
    updatedAt: isoFromEpoch(conv.update_time),
    branchNote,
    messages
  };
}
function isThreadRelayJson(p) {
  return !!p && typeof p === "object" && p.format === "threadrelay-conversations" && Array.isArray(p.conversations);
}
function parseSimpleConversation(c) {
  if (!c || !Array.isArray(c.messages)) throw new Error("falta 'messages'");
  const messages = [];
  for (const m of c.messages) {
    const role = m?.role === "assistant" ? "assistant" : m?.role === "user" ? "user" : null;
    const text = typeof m?.text === "string" ? m.text.trim() : "";
    if (!role || !text) continue;
    const at = isoFromEpoch(m.created_at);
    const id2 = typeof m.id === "string" && m.id ? m.id : null;
    messages.push({ externalId: id2 ?? sha(`${role}|${at}|${text}`), idIsDerived: !id2, role, createdAt: at, text });
  }
  const title = typeof c.title === "string" && c.title.trim() ? c.title.trim() : "(sem t\xEDtulo)";
  const createdAt = isoFromEpoch(c.created_at) ?? messages[0]?.createdAt ?? null;
  const id = typeof c.id === "string" && c.id ? c.id : null;
  return {
    origin: "json",
    externalId: id ?? sha(`${title}|${createdAt}|${messages[0]?.text ?? ""}`),
    idIsDerived: !id,
    title,
    url: typeof c.url === "string" ? c.url : null,
    createdAt,
    updatedAt: isoFromEpoch(c.updated_at),
    branchNote: null,
    messages
  };
}
function parseSelection(spec, count) {
  const s = spec.trim().toLowerCase();
  if (s === "all" || s === "todas" || s === "*") return Array.from({ length: count }, (_, i2) => i2);
  if (s === "" || s === "none" || s === "nenhuma") return [];
  const out = /* @__PURE__ */ new Set();
  for (const part of s.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error(`Sele\xE7\xE3o inv\xE1lida: "${part}"`);
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let i2 = Math.min(a, b); i2 <= Math.max(a, b); i2++) {
      if (i2 < 1 || i2 > count) throw new Error(`N\xFAmero fora do intervalo: ${i2} (1-${count})`);
      out.add(i2 - 1);
    }
  }
  return [...out].sort((x2, y) => x2 - y);
}

// src/scope.ts
import { fileURLToPath } from "node:url";

// src/store.ts
import path4 from "node:path";
var NAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
function createProject(db, name) {
  if (!NAME_RE.test(name)) throw new Error("Nome de projeto inv\xE1lido: use min\xFAsculas, n\xFAmeros, '.', '_' ou '-' (ex.: pisco).");
  if (getProject(db, name)) throw new Error(`O projeto "${name}" j\xE1 existe.`);
  db.prepare("INSERT INTO projects(name, created_at) VALUES (?, ?)").run(name, nowIso());
  return getProject(db, name);
}
function getProject(db, name) {
  return db.prepare("SELECT * FROM projects WHERE name = ?").get(name);
}
function requireProject(db, name) {
  const p = getProject(db, name);
  if (!p) throw new Error(`Projeto desconhecido: "${name}". Crie-o com: threadrelay project create ${name}`);
  return p;
}
function listProjects(db) {
  return db.prepare("SELECT * FROM projects ORDER BY name").all();
}
function linkRoot(db, projectName, dir) {
  const p = requireProject(db, projectName);
  const root = canonicalDir(dir);
  const existing = db.prepare("SELECT r.root_path, p.name FROM project_roots r JOIN projects p ON p.id = r.project_id WHERE r.root_path = ?").get(root);
  if (existing) {
    if (existing.name === projectName) return root;
    throw new Error(`Esta pasta j\xE1 est\xE1 associada ao projeto "${existing.name}". Use 'threadrelay project unlink' primeiro.`);
  }
  db.prepare("INSERT INTO project_roots(project_id, root_path, display_path, added_at) VALUES (?, ?, ?, ?)").run(
    p.id,
    root,
    path4.resolve(dir),
    nowIso()
  );
  return root;
}
function unlinkRoot(db, dir) {
  return Number(db.prepare("DELETE FROM project_roots WHERE root_path = ?").run(canonicalDir(dir)).changes) > 0;
}
function projectRoots(db, projectId) {
  return db.prepare("SELECT display_path FROM project_roots WHERE project_id = ? ORDER BY display_path").all(projectId).map((r) => r.display_path);
}
function projectForDir(db, dir) {
  const target = canonicalDir(dir);
  const rows = db.prepare("SELECT r.root_path, r.display_path, p.* FROM project_roots r JOIN projects p ON p.id = r.project_id").all();
  let best;
  for (const r of rows) {
    if (isInside(r.root_path, target) && (!best || r.root_path.length > best.root_path.length)) best = r;
  }
  if (!best) return void 0;
  return { project: { id: best.id, name: best.name, created_at: best.created_at, codex_allowed: best.codex_allowed }, root: best.display_path };
}
function setCodexAllowed(db, projectName, allowed) {
  const p = requireProject(db, projectName);
  db.prepare("UPDATE projects SET codex_allowed = ? WHERE id = ?").run(allowed ? 1 : 0, p.id);
}
function deleteProject(db, projectName) {
  const p = requireProject(db, projectName);
  transaction(db, () => {
    db.prepare("DELETE FROM messages WHERE project_id = ?").run(p.id);
    db.prepare("DELETE FROM projects WHERE id = ?").run(p.id);
  });
}
function deleteSource(db, projectName, sourceId) {
  const p = requireProject(db, projectName);
  return transaction(db, () => {
    const src = db.prepare("SELECT id FROM sources WHERE id = ? AND project_id = ?").get(sourceId, p.id);
    if (!src) return false;
    db.prepare("DELETE FROM messages WHERE source_id = ?").run(sourceId);
    db.prepare("DELETE FROM sources WHERE id = ?").run(sourceId);
    return true;
  });
}
function listSources(db, projectId) {
  return db.prepare(
    `SELECT s.id, s.origin, s.title, s.url, s.created_at, s.updated_at, s.last_imported_at, s.branch_note,
              (SELECT COUNT(*) FROM messages m WHERE m.source_id = s.id) AS message_count
       FROM sources s WHERE s.project_id = ? ORDER BY COALESCE(s.updated_at, s.created_at) DESC`
  ).all(projectId);
}
function lastImport(db, projectId) {
  return db.prepare("SELECT finished_at, file_name FROM imports WHERE project_id = ? AND status = 'ok' ORDER BY finished_at DESC LIMIT 1").get(projectId);
}
function importConversations(db, projectName, fileName, selected, meta) {
  const p = requireProject(db, projectName);
  const started = nowIso();
  const importId = Number(
    db.prepare("INSERT INTO imports(project_id, file_name, started_at, status) VALUES (?, ?, ?, 'running')").run(p.id, fileName, started).lastInsertRowid
  );
  const r = {
    importId,
    selected: selected.length,
    notSelected: meta.notSelected,
    parseErrors: meta.parseErrors,
    newSources: 0,
    updatedSources: 0,
    unchangedSources: 0,
    messagesAdded: 0,
    messagesRemoved: 0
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
        const found = findSource.get(p.id, c.origin, c.externalId);
        let sourceId;
        if (found) {
          sourceId = found.id;
          updSource.run(c.title, c.url, c.createdAt, c.updatedAt, c.branchNote, fileName, started, sourceId);
        } else {
          sourceId = Number(
            insSource.run(p.id, c.origin, c.externalId, c.idIsDerived ? 1 : 0, c.title, c.url, c.createdAt, c.updatedAt, c.branchNote, fileName, started, started).lastInsertRowid
          );
          r.newSources++;
        }
        const before = new Map(existingMsgs.all(sourceId).map((m) => [m.external_id, m]));
        let changed = false;
        const seenIds = /* @__PURE__ */ new Set();
        c.messages.forEach((m, seq) => {
          if (seenIds.has(m.externalId)) return;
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
    db.prepare("UPDATE imports SET finished_at = ?, status = 'failed', detail = ? WHERE id = ?").run(nowIso(), String(e.message), importId);
    throw e;
  }
}

// src/scope.ts
var SETUP_HELP = "To bind a repository: `threadrelay project create <name>` then `threadrelay project link <name> <repo-root>`, and restart the Claude Code session in that repository. Alternatively configure an explicit MCP profile with the environment variable THREADRELAY_PROJECT=<name>.";
function resolveBinding(db, opts) {
  if (opts.profile) {
    const p = getProject(db, opts.profile);
    if (!p) return { ok: false, reason: `THREADRELAY_PROJECT="${opts.profile}" does not match any ThreadRelay project. ${SETUP_HELP}` };
    return { ok: true, project: p, via: "profile", detail: "THREADRELAY_PROJECT" };
  }
  const candidates = [];
  for (const uri of opts.rootUris ?? []) {
    if (uri.startsWith("file:")) {
      try {
        candidates.push(fileURLToPath(uri));
      } catch {
      }
    }
  }
  candidates.push(...(opts.dirs ?? []).filter(Boolean));
  const matches = /* @__PURE__ */ new Map();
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
      reason: `The session directories match more than one project (${[...matches.keys()].join(", ")}). Refusing to choose. Set THREADRELAY_PROJECT explicitly.`
    };
  }
  return {
    ok: false,
    reason: `No ThreadRelay project is linked to this session's directory (${candidates.join(", ") || "unknown"}). ${SETUP_HELP}`
  };
}

// src/search.ts
var MAX_FULL = 600;
function toExcerpt(r, snippet) {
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
    excerpt: short ? full : snippet ?? full.slice(0, MAX_FULL) + "\u2026",
    truncated: !short,
    reference: `threadrelay:${r.origin}:${r.s_external_id}#${r.external_id}`,
    url: r.url
  };
}
var SELECT_COLS = `m.id, m.source_id, m.external_id, m.role, m.created_at, m.kind, m.flags, m.text,
  s.title, s.url, s.origin, s.external_id AS s_external_id, s.created_at AS s_created_at`;
function searchProject(db, projectId, query, limit = 5, kinds) {
  const fts = buildFtsQuery(query);
  if (!fts) return [];
  const lim = Math.max(1, Math.min(10, Math.floor(limit)));
  const kindFilter = kinds?.length ? `AND m.kind IN (${kinds.map(() => "?").join(",")})` : "";
  const rows = db.prepare(
    `SELECT ${SELECT_COLS}, bm25(messages_fts) AS score,
              snippet(messages_fts, 0, '\xAB', '\xBB', '\u2026', 40) AS snip
       FROM messages_fts JOIN messages m ON m.id = messages_fts.rowid JOIN sources s ON s.id = m.source_id
       WHERE messages_fts MATCH ? AND m.project_id = ? AND s.project_id = ? ${kindFilter}
       ORDER BY score LIMIT 60`
  ).all(fts, projectId, projectId, ...kinds ?? []);
  const times = rows.map((r) => Date.parse(r.created_at ?? r.s_created_at ?? "") || 0);
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const scored = rows.map((r, i2) => {
    const rel = -r.score;
    const boost = r.kind === "user_decision" ? 1.6 : r.kind === "user_requirement" ? 1.4 : r.kind === "user_statement" ? 1.1 : 1;
    const recency = tMax > tMin ? (times[i2] - tMin) / (tMax - tMin) : 0;
    return { r, s: rel * boost * (1 + 0.15 * recency) };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, lim).map(({ r }) => toExcerpt(r, r.snip));
}

// src/version.ts
var VERSION = "0.1.0";

// src/cli.ts
var HELP = `ThreadRelay ${VERSION} \u2014 local, per-project memory of past ChatGPT conversations.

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
function fmtDate(iso) {
  return iso ? iso.slice(0, 10) : "----------";
}
function printPreview(res) {
  console.log(`Ficheiro: ${res.fileName} (formato: ${res.format})`);
  console.log(`${res.conversations.length} conversa(s) candidata(s), ${res.errors.length} com erro.
`);
  res.conversations.forEach((c, i2) => {
    const n = String(i2 + 1).padStart(3);
    console.log(`${n}. ${fmtDate(c.createdAt)}  ${c.title}  (${c.messages.length} msgs${c.idIsDerived ? ", id derivado do conte\xFAdo" : ""})`);
    if (c.branchNote) console.log(`      \u26A0 ${c.branchNote}`);
  });
  for (const e of res.errors) console.log(`  \u2717 #${e.index + 1} ${e.title ?? "(sem t\xEDtulo)"}: ${e.error}`);
}
async function chooseInteractively(count) {
  if (!process.stdin.isTTY) {
    throw new Error("Nenhuma sele\xE7\xE3o indicada. Use --select 1,3-5, --match <texto> ou --all.");
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question("\nConversas a importar (ex.: 1,3-5 | all | none): ");
    return parseSelection(answer, count);
  } finally {
    rl.close();
  }
}
async function cmdImport(db, args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      project: { type: "string", short: "p" },
      select: { type: "string", short: "s" },
      match: { type: "string", short: "m" },
      all: { type: "boolean" },
      "dry-run": { type: "boolean" }
    }
  });
  const file = positionals[0];
  if (!file || !values.project) throw new Error("Uso: threadrelay import <ficheiro> --project <nome> [--select ...]");
  requireProject(db, values.project);
  const res = parseExportFile(file);
  printPreview(res);
  let idx;
  if (values.all) idx = res.conversations.map((_, i2) => i2);
  else if (values.select) idx = parseSelection(values.select, res.conversations.length);
  else if (values.match) {
    const needle = values.match.toLowerCase();
    idx = res.conversations.flatMap((c, i2) => c.title.toLowerCase().includes(needle) ? [i2] : []);
  } else idx = await chooseInteractively(res.conversations.length);
  const chosen = idx.map((i2) => res.conversations[i2]);
  console.log(`
Selecionadas: ${chosen.map((c) => `"${c.title}"`).join(", ") || "(nenhuma)"}`);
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
    parseErrors: res.errors.length
  });
  console.log(
    `
Importa\xE7\xE3o #${r.importId} para "${values.project}": ${r.selected} selecionada(s) \u2014 ${r.newSources} nova(s), ${r.updatedSources} atualizada(s), ${r.unchangedSources} sem altera\xE7\xF5es; ${r.messagesAdded} mensagem(ns) adicionada(s), ${r.messagesRemoved} removida(s). Fora por sele\xE7\xE3o: ${r.notSelected}. Com erro: ${r.parseErrors}.`
  );
}
async function main(argv) {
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
    console.log("\nPr\xE9-visualiza\xE7\xE3o apenas: nada foi guardado.");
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
          console.log(unlinkRoot(db, a[0]) ? "Associa\xE7\xE3o removida." : "Essa pasta n\xE3o estava associada.");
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
          console.log(`Consulta ao Codex: ${p.codex_allowed ? "PERMITIDA \u2014 excertos selecionados podem ser enviados \xE0 OpenAI" : "desativada"}`);
          console.log(`\xDAltima importa\xE7\xE3o: ${lastImport(db, p.id)?.finished_at ?? "nunca"}`);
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
        console.log(`Projeto ${p.name} \u2014 \xFAltima importa\xE7\xE3o: ${li?.finished_at ?? "nunca"}`);
        for (const s of listSources(db, p.id)) {
          console.log(`[${s.id}] ${fmtDate(s.created_at)}  ${s.title}  (${s.message_count} msgs, importada ${fmtDate(s.last_imported_at)})${s.url ? "  " + s.url : ""}`);
          if (s.branch_note) console.log(`     \u26A0 ${s.branch_note}`);
        }
        return 0;
      }
      case "remove-source": {
        if (!rest[0] || !rest[1]) throw new Error("Uso: threadrelay remove-source <projeto> <id-da-fonte>");
        console.log(deleteSource(db, rest[0], Number(rest[1])) ? "Fonte apagada." : "Fonte n\xE3o encontrada nesse projeto.");
        return 0;
      }
      case "search": {
        const p = requireProject(db, rest[0] ?? "");
        const q = rest.slice(1).join(" ");
        const results = searchProject(db, p.id, q, 5);
        if (!results.length) console.log("Sem resultados.");
        for (const r of results) {
          console.log(`
#${r.message_id}  ${fmtDate(r.message_date)}  [${r.author_role}] ${r.conversation_title}`);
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
if (!process.env.THREADRELAY_NO_MAIN) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err2) => {
      console.error(`Erro: ${err2.message}`);
      process.exit(1);
    }
  );
}
export {
  main
};
