import type { YggdrasilNode, GraphResult, Receipt } from "../shared/graph";
export type Branch = Pick<YggdrasilNode, "id" | "title" | "parent" | "links">;
export type Mark = "confirmed" | "preview" | "unconfirmed";
export function delivery(graph: GraphResult, turn?: Receipt) {
  const marks = new Map<string, Mark>();
  if (
    !turn ||
    turn.revision !== graph.revision ||
    turn.documentId !== graph.documentId ||
    turn.role !== graph.role ||
    turn.agent !== "local-" + graph.role
  )
    return marks;
  const stage = turn.events.at(-1)?.stage;
  const mark =
    stage === "confirmed" && turn.digest === turn.acknowledgment
      ? "confirmed"
      : stage === "preview"
        ? "preview"
        : "unconfirmed";
  const visible = new Set(graph.yggdrasil.map((n) => n.id));
  if (turn.nodes.every((n) => visible.has(n.id)))
    for (const n of turn.nodes) marks.set(n.id, mark);
  return marks;
}
export function seed(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++)
    h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Keep a single parent for layout. Other relationships remain selectable links.
export function hierarchy(nodes: Branch[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const parent = new Map<string, string>();
  const children = new Map<string, string[]>();
  const roots: string[] = [];
  for (const n of nodes) {
    const p = n.parent ?? n.links.find((l) => l.label === "requires")?.to;
    if (!p || !byId.has(p) || p === n.id) {
      roots.push(n.id);
      continue;
    }
    parent.set(n.id, p);
    if (!children.has(p)) children.set(p, []);
    children.get(p)!.push(n.id);
  }
  const seen = new Set<string>();
  const ordered: { node: Branch; depth: number; root: string }[] = [];
  // A second pass picks up disconnected cycles without recursive traversal.
  for (const root of [...roots, ...byId.keys()]) {
    if (seen.has(root)) continue;
    parent.delete(root);
    const queue = [{ id: root, depth: 0 }];
    while (queue.length) {
      const { id, depth } = queue.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      ordered.push({ node: byId.get(id)!, depth, root });
      const next = children.get(id) ?? [];
      for (let i = next.length - 1; i >= 0; i--)
        queue.push({ id: next[i], depth: depth + 1 });
    }
  }
  return { ordered, parent };
}

export type Tip = {
  id: string;
  title: string;
  x: number;
  y: number;
  side: number;
  members: string[];
  labelWidth: number;
};
export function layoutTree(nodes: Branch[], width: number, height: number) {
  const { ordered, parent } = hierarchy(nodes);
  const capacity = Math.min(
    6,
    Math.max(1, Math.floor((height * 0.8 - 54) / 66) + 1),
  );
  const size = Math.max(2, width < 430 ? capacity : 2 * capacity);
  const count = Math.min(size, nodes.length);
  const tips: Tip[] = [];
  const duplicates = new Set<string>(),
    labels = new Set<string>();
  for (const n of nodes) {
    if (labels.has(n.title)) duplicates.add(n.title);
    labels.add(n.title);
  }
  for (let i = 0; i < count; i++) {
    const start = Math.floor((i * nodes.length) / count),
      end = Math.floor(((i + 1) * nodes.length) / count);
    const group = ordered.slice(start, end);
    const { node, depth } = group[0],
      id = node.id;
    const side = i < Math.ceil(count / 2) ? -1 : 1;
    const total = side === -1 ? Math.ceil(count / 2) : Math.floor(count / 2);
    const slot = side === -1 ? i : count - i - 1;
    const t = (slot + 0.5) / total;
    const margin = Math.min(
      height * 0.13,
      Math.max(0, (height * 0.8 - 54 - (total - 1) * 66) / 2),
    );
    const y =
      total === 1
        ? Math.max(54, height * 0.475)
        : 54 +
          margin * 0.5 +
          (1 - slot / (total - 1)) *
            Math.max(0, height * 0.8 - 54 - margin * 1.5);
    const distance =
      0.19 +
      0.12 * Math.sin(Math.PI * t) +
      (seed(id) % 41) / 1000 +
      Math.min(depth, 3) * 0.012;
    const x = width * (0.5 + side * distance);
    const title =
      group.length === 1
        ? duplicates.has(node.title)
          ? node.title + " · " + id
          : node.title
        : group.length + " nodes";
    tips.push({
      id,
      title,
      side,
      x,
      y,
      members: group.map((n) => n.node.id),
      labelWidth: Math.floor(width * 0.34),
    });
  }
  return { tips, parent, width, height };
}
export type Geometry = ReturnType<typeof layoutTree>;
