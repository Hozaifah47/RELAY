import { arcs, fence, isName, roles, slug, tag, unavailable } from "./grammar";
import {
  bad,
  row,
  type Attributes,
  type Block,
  type Diagnostic,
  type Parsed,
  type Variant,
} from "./model";

const literal = new Set([
  "dense",
  "code",
  "table",
  "edges",
  "assertion",
  "changelog",
  "route",
  "tests",
  "meta",
  "index",
  "schema",
]);
const maxNodes = 5000,
  maxEdges = 20000,
  maxBlocks = 30000;

function validateIndex(
  block: Block,
  nodes: Variant[],
  diagnostics: Diagnostic[],
) {
  const rows = block.text.split("\n");
  let ordinal = 0;
  for (const [i, line] of rows.entries()) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const cols = line.split("|").map((s) => s.trim());
    const node = nodes[ordinal++];
    const stale = () =>
      diagnostics.push({
        line: block.first + 1 + i,
        column: 1,
        code: "stale-index",
        message:
          "Index row differs from the document. Using the rebuilt local index.",
      });
    if (!node || cols.length !== 5) {
      stale();
      continue;
    }
    const [id, type, scope, score, keywords] = cols;
    const declared = scope
      .split(",")
      .map((s) => s.trim())
      .sort()
      .join(",");
    if (
      id !== node.id ||
      type !== node.type ||
      declared !== [...node.scope].sort().join(",") ||
      !score ||
      Number(score) !== Number(node.attrs.confidence ?? 1) ||
      keywords
        .split(",")
        .map((s) => s.trim())
        .join("|") !== row(node).keywords.join("|")
    )
      stale();
  }
  if (ordinal < nodes.length)
    diagnostics.push({
      line: block.first,
      column: 1,
      code: "stale-index",
      message: "Incomplete index. Using parsed nodes in file order.",
    });
}

export function parseObjectGraph(
  original: string,
  countTokens?: (text: string) => number,
): Parsed {
  const lines = original.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  const nodes: Variant[] = [],
    fileBlocks: Block[] = [],
    diagnostics: Diagnostic[] = [];
  const seen = new Map<string, Set<string>>();
  let node: Variant | undefined,
    block: Block | undefined,
    currentFence: string | undefined,
    explicit = false;
  let count = 0,
    edges = 0,
    buffer: string[] = [];
  function warn(line: number, message: string, code = "restricted") {
    diagnostics.push({ line, column: 1, code, message });
  }
  function beginNode(line: number, a: Attributes, implicit = false) {
    if (nodes.length >= maxNodes)
      bad(
        line,
        "size",
        "Split this document into files of at most 5,000 nodes.",
      );
    if (typeof a.id !== "string" || !isName(a.id))
      return bad(
        line,
        "identifier",
        "Give each node a local id, for example id=clock.",
      );
    const scope = roles(a.scope, line);
    const existing = seen.get(a.id);
    if (
      existing &&
      (existing.has("all") ||
        scope.includes("all") ||
        scope.some((r) => existing.has(r)))
    )
      bad(line, "overlap", "Use a unique node ID or disjoint role scopes.");
    seen.set(a.id, new Set([...(existing ?? []), ...scope]));
    if (
      a.confidence !== undefined &&
      (a.confidence === true ||
        !a.confidence.trim() ||
        !(Number(a.confidence) >= 0 && Number(a.confidence) <= 1))
    )
      bad(line, "confidence", "Use a confidence value from 0 to 1.");
    if (a.type !== undefined && (typeof a.type !== "string" || !isName(a.type)))
      bad(line, "type", "Supply a valid type name.");
    node = {
      id: a.id,
      title: typeof a.title === "string" ? a.title : a.id,
      type: typeof a.type === "string" ? a.type : "concept",
      attrs: a,
      scope,
      implicit,
      blocks: [],
      edges: [],
      first: line,
      last: line,
      unavailable: unavailable(a),
    };
    if (node.unavailable)
      warn(line, "Unsupported access condition. This node is unavailable.");
    nodes.push(node);
  }
  function beginBlock(
    kind: Block["kind"],
    line: number,
    a: Attributes,
    implicit = false,
  ) {
    if (++count > maxBlocks)
      bad(line, "size", "Split this document into smaller files.");
    block = { kind, first: line, last: line, attrs: a, text: "", implicit };
    if (node && unavailable(a, true)) {
      node.unavailable = true;
      warn(
        line,
        "Block access conditions are unsupported. The containing node is unavailable.",
      );
    }
    buffer = [];
  }
  function finishBlock(last: number) {
    if (!block) return;
    block.last = last;
    block.text = buffer.join("\n");
    if (block.kind === "dense" && countTokens && countTokens(block.text) > 32)
      bad(
        block.first,
        "dense-length",
        "Shorten the dense keywords to 32 tokens or fewer.",
      );
    if (node) {
      if (block.kind === "edges") {
        for (const [i, s] of buffer.entries()) {
          const found = arcs(node.id, s, block.first + i + 1, diagnostics);
          edges += found.length;
          if (edges > maxEdges)
            bad(
              block.first,
              "size",
              "Use fewer than 20,001 directed edges per document.",
            );
          node.edges.push(...found);
        }
      }
      node.blocks.push(block);
    } else {
      if (block.kind === "schema" && /\bblocks\b/i.test(block.text))
        bad(
          block.first,
          "extensions",
          "Custom block schemas are unavailable. Use core block names.",
        );
      fileBlocks.push(block);
    }
    buffer = [];
    block = undefined;
  }
  function finishNode(last: number) {
    finishBlock(last);
    if (node) node.last = last;
    node = undefined;
  }
  const suffixes = new Map<string, number>();
  function implicit(line: number, title?: string) {
    const base = title === undefined ? "_preamble" : slug(title);
    let id = base,
      k = suffixes.get(base) ?? 1;
    while (seen.has(id)) id = base + "-" + ++k;
    suffixes.set(base, k);
    beginNode(line, { id, title: title || "Preamble" }, true);
  }
  for (const [i, raw] of lines.entries()) {
    const n = i + 1;
    const verbatim =
      block &&
      !block.implicit &&
      (literal.has(block.kind) ||
        block.attrs.raw === true ||
        block.attrs.raw === "true");
    const fenced = !verbatim && !!currentFence;
    if (!verbatim) currentFence = fence(raw, currentFence);
    const inFence = fenced || !!currentFence;
    const t = inFence
      ? undefined
      : verbatim && !/^ {0,3}::end(?:[ \t]|$)/.test(raw)
        ? undefined
        : tag(raw, n);
    if (!t && !inFence && !verbatim && /^ {0,3}::node(?=$|\s|\[)/i.test(raw))
      bad(
        n,
        "node",
        "Use ::node[id=name] with no space before the bracket. Escape examples with a backslash.",
      );
    if (t) {
      explicit = true;
      if (block && !block.implicit) {
        if (t.name !== "end")
          bad(
            n,
            "nested-block",
            "Close the preceding block with ::end before this tag.",
          );
        finishBlock(n);
        continue;
      }
      if (node?.implicit) finishNode(n - 1);
      if (t.name === "end") {
        if (!node) bad(n, "unexpected-end", "Remove the unmatched ::end.");
        finishNode(n);
        continue;
      }
      if (t.name === "node") {
        if (node) bad(n, "nested-node", "Close the preceding node with ::end.");
        beginNode(n, t.attrs);
        continue;
      }
      if (t.name === "meta" || t.name === "index" || t.name === "schema") {
        if (node) bad(n, "file-block", "Move file metadata outside the node.");
      } else if (!node)
        bad(n, "orphan", "Put this content block inside a node.");
      finishBlock(n - 1);
      beginBlock(t.name, n, t.attrs);
      continue;
    }
    if (!inFence && (!node || node.implicit) && !verbatim) {
      const header = /^ {0,3}#{1,2}(?:[ \t]+(.*)|$)/.exec(raw);
      if (header) {
        finishNode(n - 1);
        implicit(n, (header[1] ?? "").replace(/[ \t]+#+[ \t]*$/, "").trim());
      }
    }
    if (!node && !block) {
      if (!raw.trim()) continue;
      implicit(n);
    }
    if (!block) beginBlock("full", n, {}, true);
    buffer.push(
      inFence || block?.attrs.raw === true || block?.attrs.raw === "true"
        ? raw
        : raw.replace(/^(\s*)\\(?=\\*::)/, "$1"),
    );
  }
  if (block && !block.implicit)
    bad(
      block.first,
      "unterminated",
      "Close this block with ::end. Use raw for an unclosed fence example.",
    );
  if (node && !node.implicit)
    bad(node.first, "unterminated", "Close this node with ::end.");
  finishNode(lines.length);
  for (const b of fileBlocks)
    if (b.kind === "index") validateIndex(b, nodes, diagnostics);
  return {
    original,
    nodes,
    fileBlocks,
    diagnostics,
    index: nodes.map(row),
    explicit,
  };
}
