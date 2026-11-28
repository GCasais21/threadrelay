import fs from "node:fs";
import path from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { sha } from "../text.js";

export interface ParsedMessage {
  externalId: string;
  idIsDerived: boolean;
  role: string;
  createdAt: string | null;
  text: string;
}

export interface ParsedConversation {
  origin: string;
  externalId: string;
  idIsDerived: boolean;
  title: string;
  url: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  branchNote: string | null;
  messages: ParsedMessage[];
}

export interface ParseError {
  index: number;
  title: string | null;
  error: string;
}

export interface ParseResult {
  fileName: string;
  format: "chatgpt-export" | "threadrelay-json";
  conversations: ParsedConversation[];
  errors: ParseError[];
}

const CONVERSATION_FILE = /(^|\/)conversations(-\d+)?\.json$/i;

/** Parse an official ChatGPT export ZIP, its conversations.json, or a ThreadRelay JSON file. Never writes anything. */
export function parseExportFile(file: string): ParseResult {
  const fileName = path.basename(file);
  const buf = fs.readFileSync(file);
  const isZip = buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b;
  let payloads: unknown[] = [];
  if (isZip) {
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(new Uint8Array(buf), { filter: (f) => CONVERSATION_FILE.test(f.name) });
    } catch (e) {
      throw new Error(`Não foi possível ler o ZIP (${(e as Error).message}). O ficheiro está completo?`);
    }
    const names = Object.keys(entries).sort();
    if (names.length === 0) {
      throw new Error("O ZIP não contém conversations.json. Use a exportação oficial do ChatGPT (Settings → Data controls → Export).");
    }
    for (const n of names) payloads.push(parseJson(strFromU8(entries[n]), n));
  } else {
    payloads = [parseJson(buf.toString("utf8"), fileName)];
  }

  const result: ParseResult = { fileName, format: "chatgpt-export", conversations: [], errors: [] };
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

function parseJson(text: string, name: string): unknown {
  try {
    return JSON.parse(text.replace(/^﻿/, ""));
  } catch (e) {
    throw new Error(`JSON inválido em ${name}: ${(e as Error).message}`);
  }
}

function collect(result: ParseResult, index: number, raw: unknown, fn: (raw: any) => ParsedConversation) {
  try {
    const conv = fn(raw);
    if (conv.messages.length === 0) throw new Error("conversa sem mensagens de texto");
    result.conversations.push(conv);
  } catch (e) {
    const title = raw && typeof raw === "object" && typeof (raw as any).title === "string" ? (raw as any).title : null;
    result.errors.push({ index, title, error: (e as Error).message });
  }
}

function isoFromEpoch(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return new Date(v * 1000).toISOString();
  if (typeof v === "string" && v) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

/** Extract the human-readable text of a ChatGPT message, ignoring hidden/system/tool scaffolding. */
function chatGptText(message: any): string | null {
  const content = message?.content;
  if (!content) return null;
  if (message?.metadata?.is_visually_hidden_from_conversation) return null;
  switch (content.content_type) {
    case "text":
    case "multimodal_text": {
      const parts = Array.isArray(content.parts) ? content.parts : [];
      const strings = parts.filter((p: unknown) => typeof p === "string") as string[];
      const t = strings.join("\n").trim();
      return t || null;
    }
    case "code":
      return typeof content.text === "string" && content.text.trim() ? "```\n" + content.text.trim() + "\n```" : null;
    default:
      return null;
  }
}

function parseChatGptConversation(conv: any): ParsedConversation {
  if (!conv || typeof conv !== "object" || typeof conv.mapping !== "object" || conv.mapping === null) {
    throw new Error("formato não reconhecido (falta 'mapping')");
  }
  const mapping: Record<string, any> = conv.mapping;
  const nodeIds = Object.keys(mapping);
  let branchNote: string | null = null;

  // Active branch: walk from current_node to the root. Alternative branches (edits/regenerations) are not indexed.
  let leaf: string | undefined = typeof conv.current_node === "string" && mapping[conv.current_node] ? conv.current_node : undefined;
  const branching = nodeIds.filter((id) => Array.isArray(mapping[id]?.children) && mapping[id].children.length > 1).length;
  if (!leaf) {
    const leaves = nodeIds.filter((id) => !mapping[id]?.children?.length);
    leaves.sort((a, b) => (mapping[b]?.message?.create_time ?? 0) - (mapping[a]?.message?.create_time ?? 0));
    leaf = leaves[0];
    if (branching > 0) {
      branchNote = `Sem current_node e com ${branching} ramificação(ões): é indexado o ramo mais recente. Confirme que é a sequência ativa.`;
    }
  } else if (branching > 0) {
    branchNote = `${branching} ramificação(ões) (edições/regenerações): só a sequência ativa é indexada.`;
  }

  const path: any[] = [];
  const seen = new Set<string>();
  for (let id: string | undefined = leaf; id && mapping[id] && !seen.has(id); id = mapping[id].parent ?? undefined) {
    seen.add(id);
    path.push(mapping[id]);
  }
  path.reverse();

  const convId: string | null = typeof conv.conversation_id === "string" ? conv.conversation_id : typeof conv.id === "string" ? conv.id : null;
  const createdAt = isoFromEpoch(conv.create_time);
  const messages: ParsedMessage[] = [];
  for (const node of path) {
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
      text,
    });
  }
  const title = typeof conv.title === "string" && conv.title.trim() ? conv.title.trim() : "(sem título)";
  return {
    origin: "chatgpt",
    externalId: convId ?? sha(`${title}|${createdAt}|${messages[0]?.text ?? ""}`),
    idIsDerived: !convId,
    title,
    url: convId ? `https://chatgpt.com/c/${convId}` : null,
    createdAt,
    updatedAt: isoFromEpoch(conv.update_time),
    branchNote,
    messages,
  };
}

interface ThreadRelayJson {
  format: "threadrelay-conversations";
  conversations: unknown[];
}

function isThreadRelayJson(p: unknown): p is ThreadRelayJson {
  return !!p && typeof p === "object" && (p as any).format === "threadrelay-conversations" && Array.isArray((p as any).conversations);
}

/** Simple format for notes or other tools: {format:"threadrelay-conversations", conversations:[{title, messages:[{role,text,created_at}]}]}. */
function parseSimpleConversation(c: any): ParsedConversation {
  if (!c || !Array.isArray(c.messages)) throw new Error("falta 'messages'");
  const messages: ParsedMessage[] = [];
  for (const m of c.messages) {
    const role = m?.role === "assistant" ? "assistant" : m?.role === "user" ? "user" : null;
    const text = typeof m?.text === "string" ? m.text.trim() : "";
    if (!role || !text) continue;
    const at = isoFromEpoch(m.created_at);
    const id = typeof m.id === "string" && m.id ? m.id : null;
    messages.push({ externalId: id ?? sha(`${role}|${at}|${text}`), idIsDerived: !id, role, createdAt: at, text });
  }
  const title = typeof c.title === "string" && c.title.trim() ? c.title.trim() : "(sem título)";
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
    messages,
  };
}

/** Parse a selection like "1,3-5", "all" or "none" against 1-based candidate numbers. */
export function parseSelection(spec: string, count: number): number[] {
  const s = spec.trim().toLowerCase();
  if (s === "all" || s === "todas" || s === "*") return Array.from({ length: count }, (_, i) => i);
  if (s === "" || s === "none" || s === "nenhuma") return [];
  const out = new Set<number>();
  for (const part of s.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error(`Seleção inválida: "${part}"`);
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
      if (i < 1 || i > count) throw new Error(`Número fora do intervalo: ${i} (1-${count})`);
      out.add(i - 1);
    }
  }
  return [...out].sort((x, y) => x - y);
}
