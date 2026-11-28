import crypto from "node:crypto";

export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/\p{M}+/gu, "");
}

export function sha(s: string, len = 16): string {
  return crypto.createHash("sha256").update(s).digest("hex").slice(0, len);
}

const STOPWORDS = new Set(
  (
    // Portuguese
    "a o os as um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para pra com sem " +
    "e ou mas que se ao aos ja ainda nao sim temos tem ter tinha foi era ser estar esta este isto isso esse essa " +
    "qual quais quando onde como porque sobre entre ate mais menos muito pouco ha eu tu ele ela nos vos eles elas " +
    "meu minha nosso nossa seu sua lhe me te ja vamos continua continuar ultima ultimo decisao " +
    // English
    "the an and or but of to in on at for with without is are was were be been do does did we you they it " +
    "this that these those what which when where how why still have has had our your their about"
  ).split(/\s+/)
);

/** Turn free text into an FTS5 MATCH expression: OR of light-stemmed prefix terms, stopwords removed. */
export function buildFtsQuery(input: string): string | null {
  const tokens = stripAccents(input.toLowerCase()).match(/[\p{L}\p{N}]+/gu) ?? [];
  const terms = new Set<string>();
  for (const t of tokens) {
    if (t.length < 2 || STOPWORDS.has(t)) continue;
    // Light stemming so "charging" also matches "charger", and Portuguese "gestos" matches "gesto".
    const stem = t.length > 5 ? t.slice(0, Math.max(5, t.length - 2)) : t;
    terms.add(`"${stem}"*`);
  }
  if (terms.size === 0) return null;
  return [...terms].join(" OR ");
}

const DECISION = new RegExp(
  [
    "\\bdecid(i|imos|ido|ida|imos que)\\b", "fica decidido", "\\bdecisao\\b", "\\bvamos (adiar|retirar|remover|usar|manter|tirar|trocar|deixar)",
    "\\badia(r|mos|do)\\b", "\\bretira(r|mos|do)\\b", "\\bremov(er|emos|ido)\\b", "\\bopt(amos|ei)\\b", "\\bescolh(emos|i)\\b",
    "\\bdeix(amos|ei) de\\b", "\\bsubstitu(imos|i|ir)\\b", "a partir de agora", "nao vamos", "fica fora",
    "\\bwe decided\\b", "\\bdecision\\b", "\\blet'?s go with\\b", "\\bwe('| wi)ll (drop|use|keep|postpone|defer)\\b",
    "\\b(postpone|defer|drop)(d|ped)?\\b", "\\bgoing forward\\b",
  ].join("|"),
  "i"
);

const TEST_CLAIM = /\b(testad[oa]s?|teste(s)? (passou|passaram|feito)|testei|testamos|funciona(m)? offline|modo aviao|tested|tests? pass(ed)?|works offline|validad[oa]s?|validated)\b/i;

const REQUIREMENT = /\b(requisito|requirement|tem de|tem que|must|obrigatorio|required)\b/i;

export type Kind = "user_decision" | "user_requirement" | "user_statement" | "assistant_suggestion" | "other";

export function classify(role: string, text: string): { kind: Kind; flags: string[] } {
  const norm = stripAccents(text.toLowerCase());
  const flags: string[] = [];
  if (TEST_CLAIM.test(norm)) flags.push("test_claim");
  if (role === "user") {
    const kind = DECISION.test(norm) ? "user_decision" : REQUIREMENT.test(norm) ? "user_requirement" : "user_statement";
    return { kind, flags };
  }
  if (role === "assistant") return { kind: "assistant_suggestion", flags };
  return { kind: "other", flags };
}

export function evidenceStatus(kind: string, flags: string[]): string {
  const base =
    kind === "user_decision"
      ? "explicit user decision (verify it was not superseded later)"
      : kind === "user_requirement"
        ? "requirement stated by the user (what was asked for, not proof it is implemented)"
        : kind === "user_statement"
        ? "user statement (not phrased as a decision)"
        : kind === "assistant_suggestion"
          ? "assistant suggestion from a past conversation, not a decision"
          : "other";
  return flags.includes("test_claim")
    ? `${base}; mentions a test result that ThreadRelay cannot verify — check the current code/build`
    : base;
}
