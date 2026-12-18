export const contentNames = [
  "dense",
  "summary",
  "full",
  "steps",
  "list",
  "code",
  "table",
  "warning",
  "note",
  "example",
  "reference",
  "policy",
  "edges",
  "assertion",
  "changelog",
  "route",
  "tests",
] as const;
export type ContentName = (typeof contentNames)[number];
export type FileName = "meta" | "index" | "schema";
export type Attributes = Record<string, string | true>;
export type Range = { first: number; last: number };
export interface Block extends Range {
  kind: ContentName | FileName;
  attrs: Attributes;
  text: string;
  implicit: boolean;
}
export interface Edge {
  from: string;
  to: string;
  label: string;
  line: number;
  contains?: string;
}
export interface Variant extends Range {
  id: string;
  type: string;
  title: string;
  attrs: Attributes;
  scope: string[];
  blocks: Block[];
  edges: Edge[];
  implicit: boolean;
  unavailable: boolean;
}
export interface IndexRow {
  id: string;
  type: string;
  keywords: string[];
}
export interface Diagnostic {
  line: number;
  column: number;
  code: string;
  message: string;
}
export interface Parsed {
  original: string;
  nodes: Variant[];
  fileBlocks: Block[];
  diagnostics: Diagnostic[];
  index: IndexRow[];
  explicit: boolean;
}
export class GraphError extends Error {
  constructor(public detail: Diagnostic) {
    super(
      "Line " +
        detail.line +
        ", column " +
        detail.column +
        " · " +
        detail.message,
    );
    this.name = "GraphError";
  }
}
export function bad(
  line: number,
  code: string,
  message: string,
  column = 1,
): never {
  throw new GraphError({ line, column, code, message });
}
export function row(node: Variant): IndexRow {
  const dense = node.blocks.find((b) => b.kind === "dense")?.text.trim();
  return {
    id: node.id,
    type: node.type,
    keywords: dense
      ? dense
          .split("|")
          .map((s) => s.trim())
          .filter(Boolean)
      : [node.title],
  };
}
export function visible(node: Variant, role?: string) {
  return (
    !node.unavailable &&
    (node.scope.includes("all") || (!!role && node.scope.includes(role)))
  );
}
