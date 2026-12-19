import { afterEach, beforeEach, expect, it } from "vitest";
import {
  copyFileSync,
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
import { openDatabase } from "../../src/core/database";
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
it("decodes quoted titles and enforces the dense token limit during indexing", async () => {
  const input = (n: number) =>
    "::node[id=t title='Reader\\'s guide']\n::dense\n" +
    " unit".repeat(n) +
    "\n::end\n::end";
  writeFileSync(file, input(32));
  await refresh();
  const id = document().documentId;
  expect(core.graphs.open(project, id).view.nodes.get("t")?.title).toBe(
    "Reader's guide",
  );
  writeFileSync(file, input(33));
  await refresh();
  expect(document().diagnostics[0]).toMatchObject({
    code: "dense-length",
    line: 2,
  });
  expect(core.graphs.open(project, id).view.nodes.size).toBe(0);
  expect(readFileSync(file, "utf8")).toBe(input(33));
});
it("upgrades a note-only profile without extending consent or exposing legacy mixed-scope digest content", async () => {
  const migrations = join(home, "migrations"),
    profile = join(home, "legacy");
  mkdirSync(migrations);
  for (let n = 1; n <= 5; n++) {
    const file = "00" + n + ".sql";
    copyFileSync(join("migrations", file), join(migrations, file));
  }
  const db = openDatabase(profile, migrations);
  const draft = (
    await core.handle({
      op: "plan",
      args: { project, goal: "Timing", budget: 2000 },
    })
  ).current!;
  const note = draft.payload!.items[0];
  const mixed = "mixed.md";
  writeFileSync(join(root, mixed), playback);
  db.prepare("INSERT INTO projects VALUES(?,?,?,1)").run(
    project,
    root,
    core.active!.identity,
  );
  db.prepare("INSERT INTO settings VALUES('project',?)").run(project);
  db.prepare("INSERT INTO sources VALUES(?,?,?,?,?,?,0,0)").run(
    note.id,
    project,
    mixed,
    note.revision,
    1,
    "old",
  );
  db.prepare("INSERT INTO chunks VALUES(?,?,?,?,?,?)").run(
    note.id,
    mixed,
    "",
    playback,
    1,
    36,
  );
  db.prepare(
    "INSERT INTO missions(id,project,state,seq,stamp,payload) VALUES(?,?,'waiting',0,1,?)",
  ).run(
    draft.id,
    project,
    JSON.stringify({
      ...draft.payload,
      items: [{ ...note, path: mixed, body: playback }],
    }),
  );
  db.close();
  const upgraded = new Relay(profile, "migrations");
  try {
    expect(upgraded.view().current?.payload).toBeNull();
    expect(upgraded.rows("SELECT * FROM chunks")).toEqual([]);
    const scoped = await upgraded.handle({ op: "snapshot", args: {} });
    expect(scoped.graphApprovalNeeded).toBe(true);
    expect(scoped.graphs).toEqual([]);
    expect(scoped.sources.map((n) => n.path)).toEqual(["notes.md"]);
    expect(JSON.stringify(scoped)).not.toContain("REVIEWER_ONLY");
    const approved = await upgraded.handle({ op: "pick", args: {} }, root);
    expect(approved.graphApprovalNeeded).toBe(false);
    expect(approved.graphs).toHaveLength(2);
    await upgraded.handle({ op: "revoke", args: { project } });
    expect(upgraded.graphs.authorized(project)).toBe(false);
  } finally {
    upgraded.db.close();
  }
});
it("removes a pending plain digest when the source becomes scoped", async () => {
  const draft = (
    await core.handle({
      op: "plan",
      args: { project, goal: "Timing", budget: 2000 },
    })
  ).current!;
  writeFileSync(join(root, "notes.md"), playback);
  await refresh();
  expect(core.get(project, draft.id).payload).toBeNull();
  expect(core.rows("SELECT * FROM actions WHERE mission=?", draft.id)).toEqual(
    [],
  );
  expect(core.sources(project)).toHaveLength(0);
});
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
    compare(
      core,
      {
        project,
        a: id,
        b: core.sources(project)[0].id,
        left: "0".repeat(64),
        right: core.sources(project)[0].revision,
      },
      signal,
    ),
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
