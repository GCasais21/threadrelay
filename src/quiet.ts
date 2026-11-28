// node:sqlite prints an ExperimentalWarning on load in Node 22/24. It is harmless; hide only that one.
const original = process.emitWarning.bind(process);
process.emitWarning = ((warning: string | Error, ...rest: any[]) => {
  const msg = typeof warning === "string" ? warning : warning?.message;
  const type = typeof rest[0] === "string" ? rest[0] : rest[0]?.type ?? (warning as any)?.name;
  if (type === "ExperimentalWarning" && /SQLite/i.test(String(msg))) return;
  return (original as any)(warning, ...rest);
}) as typeof process.emitWarning;
export {};
