import { expect, it } from "vitest";
import {
  delivery,
  hierarchy,
  layoutTree,
} from "../../src/renderer/yggdrasil-layout";
import type { GraphResult, Receipt } from "../../src/shared/graph";

const nodes = Array.from({ length: 1000 }, (_, i) => ({
  id: "n-" + i,
  title: "Duplicate",
  links: [],
}));

it("partitions every ID exactly once and leaves room for labels at each zoom", () => {
  for (const [w, h] of [
    [180, 144],
    [405, 260],
    [440, 320],
    [680, 354],
    [920, 440],
    [2100, 1150],
  ]) {
    const { tips } = layoutTree(nodes, w, h);
    expect(tips).toEqual(layoutTree(nodes, w, h).tips);
    expect(tips.flatMap((t) => t.members)).toEqual(nodes.map((n) => n.id));
    expect(tips.length).toBeGreaterThan(1);
    expect(tips.length).toBeLessThanOrEqual(12);
    for (const t of tips) {
      expect(t.y).toBeGreaterThanOrEqual(50);
      for (const b of tips.filter((b) => b.side === t.side && b !== t))
        expect(Math.abs(b.y - t.y)).toBeGreaterThanOrEqual(65);
    }
  }
  expect(
    layoutTree(nodes.slice(0, 2), 720, 350).tips.map((t) => t.title),
  ).toEqual(["Duplicate · n-0", "Duplicate · n-1"]);
});
it("breaks cycles for positioning and preserves the original links", () => {
  const cycle = nodes.map((n, i) => ({
    ...n,
    links: [{ label: "requires", to: nodes[(i + 1) % nodes.length].id }],
  }));
  const { ordered, parent } = hierarchy(cycle);
  expect(ordered.length).toBe(1000);
  expect(parent.size).toBe(999);
  expect(ordered[0].node.links).toHaveLength(1);
});
it("requires a matching recipient, revision, ID set and final acknowledgment", () => {
  const graph = {
    documentId: "doc",
    revision: "rev",
    role: "worker",
    yggdrasil: [{ id: "a" }],
  } as GraphResult;
  const receipt = {
    documentId: "doc",
    revision: "rev",
    role: "worker",
    agent: "local-worker",
    nodes: [{ id: "a" }],
    digest: "packet",
    acknowledgment: "packet",
    events: [{ stage: "confirmed" }],
  } as Receipt;
  expect(delivery(graph, receipt).get("a")).toBe("confirmed");
  for (const patch of [
    { documentId: "other" },
    { revision: "old" },
    { agent: "local-reviewer" },
    { role: "reviewer" },
    { nodes: [{ id: "a" }, { id: "gone" }] },
  ])
    expect(delivery(graph, { ...receipt, ...patch } as Receipt).size).toBe(0);
  expect(
    delivery(graph, { ...receipt, acknowledgment: "other" }).get("a"),
  ).toBe("unconfirmed");
  for (const stage of ["preview", "dispatch", "sent, unconfirmed"] as const)
    expect(
      delivery(graph, { ...receipt, events: [{ stage, stamp: 1 }] }).get("a"),
    ).toBe(stage === "preview" ? "preview" : "unconfirmed");
});
