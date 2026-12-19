import { afterEach, beforeEach, expect, it } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Relay } from "../../src/core/relay";
import { compare } from "../../src/core/compare";
import { resolve } from "../../src/core/memory/resolve";
const playback = readFileSync(
  "Relay-Codex-Kit/relay-briefs/playback.og",
  "utf8",
);
let home: string, root: string, file: string, core: Relay, project: string;
const signal = new AbortController().signal;
beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "relay-graph-"));
  root = join(home, "notes");
  mkdirSync(root);
  file = join(root, "playback.OG");
  writeFileSync(file, playback);
  writeFileSync(join(root, "notes.md"), "# Timing\nOrdinary Markdown.");
  core = new Relay(home, "migrations");
  project = (await core.handle({ op: "pick", args: {} }, root)).project!;
});
afterEach(() => {
  core.db.close();
  rmSync(home, { recursive: true, force: true });
});
const refresh = () => core.sync(core.active!, signal);
const document = () => core.graphs.documents(project)[0];
it("keeps mixed sources out of FTS, comparison, inspection and export", async () => {
  writeFileSync(join(root, "copy.txt"), playback);
  writeFileSync(join(root, "example.md"), "~~~\n::node[id=example]\n~~~");
  writeFileSync(
    join(root, "invalid.md"),
    "::node [scope=reviewer]\nSECRET_EXAMPLE",
  );
  await refresh();
  expect(core.graphs.documents(project)).toHaveLength(3);
  expect(core.sources(project).map((s) => s.path)).toEqual([
    "example.md",
    "notes.md",
  ]);
  const id = document().documentId;
  expect(
    core.retrieve(core.active!, "REVIEWER_ONLY_FIXTURE_7F2", 2000).items,
  ).toEqual([]);
  expect(core.retrieve(core.active!, "", 2000, id).items).toEqual([]);
  await expect(
    compare(core, { project, a: id, b: core.sources(project)[0].id }, signal),
  ).rejects.toThrow("unavailable");
  const result = await core.handle({
    op: "plan",
    args: { project, goal: "Timing", budget: 2000 },
  });
  expect(result.current?.payload?.items).toHaveLength(1);
  const { id: mission, seq, payload } = result.current!;
  const saved = await core.handle({
    op: "decide",
    args: {
      project,
      id: mission,
      seq,
      digest: payload!.digest,
      decision: "approve",
    },
  });
  expect(saved.current?.state).toBe("verified");
  expect(readFileSync(join(root, payload!.target), "utf8")).not.toMatch(
    /review-note|REVIEWER_ONLY|SECRET_EXAMPLE/,
  );
  expect(JSON.stringify(result)).not.toMatch(
    /review-note|REVIEWER_ONLY|SECRET_EXAMPLE/,
  );
  expect(readFileSync(file, "utf8")).toBe(playback);
});
it("scopes variants and reverse links by document, filters before traversal and expires review", async () => {
  writeFileSync(
    file,
    [
      "::node[id=start]",
      "::end",
      "::node[id=n scope=worker]",
      "public",
      "::end",
      "::node[id=n scope=reviewer]",
      "restricted",
      "::edges",
      "<-[:requires] start",
      "::end",
      "::end",
      "::node[id=x access-rule=no]",
      "denied",
      "::end",
    ].join("\n"),
  );
  await refresh();
  const { documentId: id, revision } = document();
  expect(document().diagnostics[0].code).toBe("restricted");
  const worker = core.graphs.open(project, id, revision).view;
  expect([...worker.nodes.keys()]).toEqual(["start", "n"]);
  expect(resolve(worker, { ids: ["start"] }).nodes).toHaveLength(1);
  expect(worker.nodes.get("n")?.blocks[0].text).toBe("public");
  expect(() => core.graphs.open("another", id)).toThrow();
  core.graphs.bind(project, id, revision, true);
  expect(() => core.graphs.open(project, id, revision)).toThrow();
  const reviewer = core.graphs.open(project, id);
  expect(resolve(reviewer.view, { ids: ["start"] }).nodes[0].text).toBe(
    "restricted",
  );
  core.db.close();
  core = new Relay(home, "migrations");
  expect(() => core.graphs.open(project, id, reviewer.revision)).toThrow();
  expect(document().role).toBe("worker");
});
it("invalidates dependencies on edits and drops prior content on errors, ignores and deletion", async () => {
  const { documentId: id, revision } = document();
  const old = core.graphs.open(project, id, revision);
  writeFileSync(file, playback.replace("Use milliseconds", "Changed evidence"));
  await refresh();
  expect(() => core.graphs.open(project, id, old.revision)).toThrow();
  expect(
    resolve(core.graphs.open(project, id).view, { ids: ["seek-behavior"] })
      .nodes[0].text,
  ).toContain("Changed evidence");
  writeFileSync(file, "::node[id=broken]");
  await refresh();
  expect(document().diagnostics[0]).toMatchObject({
    line: 1,
    code: "unterminated",
  });
  expect(core.graphs.open(project, id).view.nodes.size).toBe(0);
  writeFileSync(join(root, ".ignore"), "*.OG");
  await refresh();
  expect(document()).toBeUndefined();
  unlinkSync(join(root, ".ignore"));
  await refresh();
  unlinkSync(file);
  await refresh();
  expect(document()).toBeUndefined();
});
it("purges derived links, preserves content-free exclusions after restart and permits deliberate restoration", async () => {
  const { documentId: id, revision } = document();
  core.graphs.forget(project, id, revision, "timing-contract");
  expect(
    JSON.stringify(core.rows("SELECT * FROM graph_exclusions")),
  ).not.toContain("timing");
  core.db.close();
  core = new Relay(home, "migrations");
  await core.handle({ op: "rebuild", args: { project } });
  for (const table of ["graph_variants", "graph_blocks", "graph_edges"]) {
    expect(JSON.stringify(core.rows("SELECT * FROM " + table))).not.toContain(
      "timing-contract",
    );
  }
  const doc = core.graphs.open(project, id);
  expect(doc.markers).toHaveLength(1);
  core.graphs.restore(project, id, doc.revision, doc.markers[0]);
  await refresh();
  expect(core.graphs.open(project, id).view.nodes.has("timing-contract")).toBe(
    true,
  );
  await core.handle({ op: "revoke", args: { project } });
  expect(document()).toBeUndefined();
  expect(core.rows("PRAGMA foreign_key_check")).toEqual([]);
});
