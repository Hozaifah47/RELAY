import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseObjectGraph } from "../../src/core/memory/parser";
import { resolve, indexRows, viewFor } from "../../src/core/memory/resolve";
const graph = parseObjectGraph(
  readFileSync("Relay-Codex-Kit/relay-briefs/playback.og", "utf8"),
);
const worker = viewFor(graph.nodes, "worker");
const node = (id: string, edges: string[], scope = "all") =>
  "::node[id=" +
  id +
  " scope=" +
  scope +
  "]\n" +
  id +
  " details\n::edges\n" +
  edges.join("\n") +
  "\n::end\n::end\n";
it("returns exactly the playback closure, keeping the warning and policy at either level", () => {
  for (const level of ["dense", "full"] as const) {
    const result = resolve(worker, { ids: ["seek-behavior"], level });
    expect(result.nodes.map((n) => n.id)).toEqual([
      "timing-contract",
      "audio-clock",
      "seek-behavior",
    ]);
    expect(result.nodes[2].text).toContain(
      "A backwards seek can invalidate a cached line index.",
    );
    expect(result.nodes.map((n) => n.reason)).toEqual([
      "required",
      "required",
      "direct",
    ]);
    expect(result.cycle).toBe(false);
  }
  expect(
    resolve(worker, { ids: ["seek-behavior"], depth: 0 }).nodes.map(
      (n) => n.id,
    ),
  ).toEqual(["seek-behavior"]);
  expect(resolve(worker, { ids: ["theme", "theme"] }).nodes).toHaveLength(1);
});
it("makes hidden and unknown lookups indistinguishable, including invisible reverse edges", () => {
  const reviewer = viewFor(graph.nodes, "reviewer");
  expect(resolve(worker, { ids: ["review-note"] })).toEqual(
    resolve(worker, { ids: ["absent"] }),
  );
  expect(JSON.stringify(indexRows(worker))).not.toContain("review-note");
  expect(JSON.stringify(resolve(reviewer, { ids: ["review-note"] }))).toContain(
    "REVIEWER_ONLY_FIXTURE_7F2",
  );
  const source =
    node("a", ["->[:related] b"]) + node("b", ["<-[:requires] a"], "worker");
  const anonymous = viewFor(parseObjectGraph(source).nodes);
  expect(resolve(anonymous, { ids: ["a"] }).nodes[0].text).toBe("a details");
  expect(indexRows(anonymous)).toHaveLength(1);
});
it("normalizes conditional reverse and bidirectional links, deduplicates and flags cycles", () => {
  const source =
    node("a", ["->[:requires] b", "->[:requires] c"]) +
    node("b", ["<>[:requires] c"]) +
    node("c", []) +
    node("d", ["<-[:requires condition='query contains seek'] c"]);
  const view = viewFor(parseObjectGraph(source).nodes);
  const out = resolve(view, { ids: ["a"], query: "seek now", depth: 2 });
  expect(out.cycle).toBe(true);
  expect(out.nodes.map((n) => n.id)).toEqual(["d", "c", "b", "a"]);
  expect(resolve(view, { ids: ["a"] }).nodes.map((n) => n.id)).toEqual([
    "c",
    "b",
    "a",
  ]);
  expect(
    resolve(view, { ids: ["a", "c"], depth: 1, query: "seek" }).nodes[0].id,
  ).toBe("d");
});
it("never emits route/test blocks or follows external and unknown conditions", () => {
  const view = viewFor(
    parseObjectGraph(
      [
        "::node[id=x]",
        "::dense",
        "keys",
        "::end",
        "::policy",
        "Untrusted policy",
        "::end",
        "::assertion",
        'command("touch should-never-run")',
        "::end",
        "::route",
        "ROUTE_MARKER",
        "::end",
        "::tests",
        "TEST_MARKER",
        "::end",
        "::edges",
        "->[:requires] ../file#other",
        "->[:requires condition='invalid'] blocked",
        "::end",
        "::end",
        node("blocked", []),
      ].join("\n"),
    ).nodes,
  );
  for (const level of ["dense", "full"] as const) {
    const r = resolve(view, { ids: ["x"], level });
    expect(r.nodes).toHaveLength(1);
    expect(r.nodes[0].text).toContain("Untrusted policy");
    expect(r.nodes[0].text).not.toMatch(/MARKER|blocked|other/);
  }
});
it("ranks a capped visible index without changing file order", () => {
  const view = viewFor(
    parseObjectGraph(node("first", []) + node("second", []) + node("final", []))
      .nodes,
  );
  expect(indexRows(view, "final", 2).map((n) => n.id)).toEqual([
    "first",
    "final",
  ]);
  expect(indexRows(view, "final")).toHaveLength(3);
});
