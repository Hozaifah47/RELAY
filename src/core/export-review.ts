import type { parse } from "@babel/parser";

// This is evidence for a peer, never a verdict. Use only the approved goal
// and the current draft. Skip modules whose runtime exports are ambiguous.
export function reviewExports(
  goal: string,
  file: ReturnType<typeof parse> | undefined,
) {
  if (
    !file ||
    file.program.sourceType !== "module" ||
    !/\bexports?\b/i.test(goal)
  )
    return;
  const mentioned = Array.from(
    goal.matchAll(/\bfunction\s+([A-Za-z_$][\w$]{0,63})\s*\(/gi),
    (m) => m[1],
  );
  if (!mentioned.length) return;
  const names = new Set<string>();
  for (const node of file.program.body) {
    if (
      node.type === "ExportAllDeclaration" ||
      node.type === "TSExportAssignment"
    )
      return;
    if (node.type === "ExportDefaultDeclaration") {
      names.add("default");
      continue;
    }
    if (node.type !== "ExportNamedDeclaration" || node.exportKind === "type")
      continue;
    for (const spec of node.specifiers) {
      if (spec.type === "ExportSpecifier" && spec.exportKind === "type")
        continue;
      const name = spec.exported;
      names.add(name.type === "Identifier" ? name.name : name.value);
    }
    const decl = node.declaration;
    if (!decl) continue;
    if (decl.type === "VariableDeclaration") {
      if (decl.declare) continue;
      for (const item of decl.declarations) {
        if (item.id.type !== "Identifier") return;
        names.add(item.id.name);
      }
    } else if (
      decl.type === "FunctionDeclaration" ||
      decl.type === "ClassDeclaration"
    ) {
      if (decl.id && !decl.declare) names.add(decl.id.name);
    } else return;
  }
  const absent = [...new Set(mentioned)].filter((name) => !names.has(name));
  if (!absent.length || names.size + absent.length > 32) return;
  const present = [...names];
  if (present.some((name) => !/^[a-zA-Z_$][\w$]{0,63}$/.test(name))) return;
  const inventory = { present, absent };
  if (JSON.stringify(inventory).length <= 512) return inventory;
}
