import { row, visible, type Edge, type Variant, type IndexRow } from "./model";
export type Level = "dense" | "full";
export type Selection = {
  ids: string[];
  depth?: number;
  query?: string;
  level?: Level;
  dependencyLevel?: Level;
};
export type ContextNode = {
  id: string;
  type: string;
  title: string;
  text: string;
  level: Level;
  distance: number;
  reason: "direct" | "required";
  via?: string;
};
export type Resolution = {
  nodes: ContextNode[];
  missing: number;
  cycle: boolean;
};
export type View = { nodes: Map<string, Variant>; links: Map<string, Edge[]> };
export const indexLimit = 128;
export function viewFor(
  variants: Variant[],
  role?: string,
  allowed: (n: Variant) => boolean = () => true,
): View {
  const nodes = new Map<string, Variant>(),
    links = new Map<string, Edge[]>();
  for (const node of variants)
    if (visible(node, role) && allowed(node)) nodes.set(node.id, node);
  for (const node of nodes.values())
    for (const edge of node.edges) {
      if (!nodes.has(edge.from) || !nodes.has(edge.to)) continue;
      if (!links.has(edge.from)) links.set(edge.from, []);
      links.get(edge.from)!.push(edge);
    }
  return { nodes, links };
}
export function indexRows(
  view: View,
  query = "",
  cap = indexLimit,
): IndexRow[] {
  const all = [...view.nodes.values()];
  if (all.length <= cap) return all.map(row);
  const words = [
    ...new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []),
  ].slice(0, 32);
  if (words.length === 0) return all.slice(0, cap).map(row);
  const ranked = all.map((node, i) => {
    const name = node.id.toLowerCase(),
      title = (node.title + " " + row(node).keywords.join(" ")).toLowerCase();
    const body = node.blocks
      .filter((b) => !["edges", "tests", "route"].includes(b.kind))
      .map((b) => b.text)
      .join("\n")
      .toLowerCase();
    const score = words.reduce(
      (sum, w) =>
        sum +
        Number(name.includes(w)) * 6 +
        Number(title.includes(w)) * 3 +
        Number(body.includes(w)),
      0,
    );
    return { node, i, score };
  });
  return ranked
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, cap)
    .sort((a, b) => a.i - b.i)
    .map((x) => row(x.node));
}
export function isActive(edge: Edge, query = "") {
  return (
    !edge.contains || query.toLowerCase().includes(edge.contains.toLowerCase())
  );
}
export function renderNode(
  node: Variant,
  links: Edge[],
  level: Level,
  query = "",
) {
  const sections: string[] = [];
  const concise =
    node.blocks.find((b) => b.kind === "dense") ??
    node.blocks.find((b) => b.kind === "summary");
  if (level === "dense" && !concise) sections.push(node.title);
  for (const block of node.blocks) {
    if (["edges", "tests", "route"].includes(block.kind)) continue;
    const critical =
      block.kind === "warning" ||
      block.kind === "policy" ||
      node.type === "warning" ||
      node.type === "policy";
    if (level === "dense" && !critical && block !== concise) continue;
    const prefix = block.kind === "full" ? "" : "[" + block.kind + "] ";
    if (block.text.trim()) sections.push(prefix + block.text);
  }
  if (level === "full") {
    const active = links.filter((e) => isActive(e, query));
    if (active.length)
      sections.push(
        "[links] " + active.map((e) => e.label + " " + e.to).join(" · "),
      );
  }
  return sections.join("\n");
}

export function resolve(
  view: View,
  {
    ids,
    depth = 3,
    query = "",
    level = "full",
    dependencyLevel = level,
  }: Selection,
): Resolution {
  if (!Number.isInteger(depth) || depth < 0 || depth > 64 || ids.length > 256)
    throw Error("Select up to 256 IDs at depth 0–64.");
  const queue: string[] = [],
    distance = new Map<string, number>(),
    via = new Map<string, string>();
  const next = new Map<string, string[]>();
  let missing = 0,
    cycle = false;
  for (const id of ids) {
    if (!view.nodes.has(id)) {
      missing++;
      continue;
    }
    if (distance.has(id)) continue;
    distance.set(id, 0);
    queue.push(id);
  }
  const roots = [...queue];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head],
      d = distance.get(id)!;
    const deps = (view.links.get(id) ?? [])
      .filter((e) => e.label === "requires" && isActive(e, query))
      .map((e) => e.to);
    next.set(id, deps);
    if (d >= depth) continue;
    for (const dep of deps)
      if (!distance.has(dep)) {
        distance.set(dep, d + 1);
        via.set(dep, id);
        queue.push(dep);
      }
  }
  const emitted = new Set<string>(),
    visiting = new Set<string>(),
    nodes: ContextNode[] = [];
  for (const root of roots) {
    if (emitted.has(root)) continue;
    const stack = [{ id: root, index: 0 }];
    visiting.add(root);
    while (stack.length) {
      const frame = stack.at(-1)!,
        id = frame.id,
        deps = next.get(id)!;
      if (frame.index < deps.length) {
        const to = deps[frame.index++];
        if (!distance.has(to) || emitted.has(to)) continue;
        if (visiting.has(to)) {
          cycle = true;
          continue;
        }
        visiting.add(to);
        stack.push({ id: to, index: 0 });
        continue;
      }
      visiting.delete(id);
      emitted.add(id);
      stack.pop();
      const node = view.nodes.get(id)!,
        d = distance.get(id)!,
        chosen = d === 0 ? level : dependencyLevel;
      nodes.push({
        id,
        type: node.type,
        title: node.title,
        text: renderNode(
          node,
          (view.links.get(id) ?? []).filter((edge) => distance.has(edge.to)),
          chosen,
          query,
        ),
        reason: d === 0 ? "direct" : "required",
        distance: d,
        via: via.get(id),
        level: chosen,
      });
    }
  }
  return { nodes, missing, cycle };
}
