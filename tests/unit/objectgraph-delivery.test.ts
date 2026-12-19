import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  existsSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Relay } from "../../src/core/relay";
import { GraphService } from "../../src/core/memory/service";
import { localReader, tokenizer } from "../../src/core/memory/packet";
import { validate, request, type Layout } from "../../src/shared/protocol";
import type { GraphResult } from "../../src/shared/graph";
const playback = readFileSync(
  "Relay-Codex-Kit/relay-briefs/playback.og",
  "utf8",
);
const marker = /REVIEWER_ONLY_FIXTURE_7F2|review-note|Review note/;
let home: string, file: string, core: Relay, project: string;
let scope: { documentId: string; revision: string };
const select = (id = "seek-behavior") => ({
  op: "resolve_context" as const,
  args: { ...scope, ids: [id] },
});
const preview = async (id?: string) => (await core.handle(select(id))).graph!;
const dispatch = (graph: GraphResult) =>
  core.handle({
    op: "dispatchContext",
    args: { ...scope, turn: graph.preview!.turn },
  });
const index = async () =>
  (
    await core.handle({
      op: "search_index",
      args: { documentId: scope.documentId },
    })
  ).graph!;
const grant = async () => {
  const review = (
    await core.handle(
      { op: "grantReview", args: scope },
      undefined,
      undefined,
      "once",
    )
  ).graph!;
  scope.revision = review.revision;
  return review;
};
beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "relay-delivery-"));
  const notes = join(home, "notes");
  mkdirSync(notes);
  file = join(notes, "playback.og");
  writeFileSync(file, playback);
  core = new Relay(home, "migrations");
  const result = await core.handle({ op: "pick", args: {} }, notes);
  project = result.project!;
  const { documentId, revision } = result.graphs![0];
  scope = { documentId, revision };
});
afterEach(() => {
  core.db.close();
  rmSync(home, { recursive: true, force: true });
});
it("rejects supplied authority and unapproved role switches at both boundaries", async () => {
  for (const key of [
    "role",
    "project",
    "destination",
    "agent",
    "runtime",
    "task",
    "grant",
    "turn",
  ]) {
    expect(() =>
      validate("resolve_context", { ...select().args, [key]: "reviewer" }),
    ).toThrow();
    expect(() =>
      validate("search_index", {
        documentId: scope.documentId,
        [key]: "reviewer",
      }),
    ).toThrow();
  }
  const cmd = { op: "grantReview" as const, args: scope };
  expect(request.safeParse({ ...cmd, id: randomUUID() }).success).toBe(false);
  expect(
    request.safeParse({ ...cmd, id: randomUUID(), grant: "day" }).success,
  ).toBe(false);
  await expect(core.handle(cmd)).rejects.toThrow("approval");
  expect((await index()).role).toBe("worker");
});
it("delivers the ordered worker closure exactly once, meters the actual frame and verifies durable evidence", async () => {
  const seen: string[] = [];
  const reader = vi.fn((wire: string) => {
    seen.push(wire);
    return localReader(wire);
  });
  Object.assign(core, { memory: new GraphService(core, reader) });
  const rows = await index();
  expect(rows.rows.map((n) => n.id)).toEqual([
    "timing-contract",
    "audio-clock",
    "seek-behavior",
    "theme",
  ]);
  const first = await preview();
  expect(first.turns[0].events.map((e) => e.stage)).toEqual([
    "retrieved",
    "preview",
  ]);
  expect(first.preview?.nodes.map((n) => n.id)).toEqual([
    "timing-contract",
    "audio-clock",
    "seek-behavior",
  ]);
  expect(first.turns[0].nodes.map((n) => n.reason)).toEqual([
    "required",
    "required",
    "direct",
  ]);
  expect(first.turns[0].meter).toMatchObject({
    budget: 2000,
    method: "o200k_base",
    conflict: false,
  });
  expect(first.turns[0].meter.index).toBeGreaterThan(0);
  expect(reader).not.toHaveBeenCalled();
  const second = await preview();
  expect(second.turns[0].cacheHit).toBe(true);
  await expect(dispatch(first)).rejects.toThrow("Preview");
  const sent = (await dispatch(second)).graph!;
  await expect(dispatch(second)).rejects.toThrow("Preview");
  expect(reader).toHaveBeenCalledOnce();
  expect(seen[0]).toContain("backwards seek");
  expect(seen[0]).not.toMatch(marker);
  expect(seen[0]).not.toContain("theme");
  expect(seen[0]).not.toContain(home);
  const record = sent.turns[0];
  expect(record.events.map((e) => e.stage)).toEqual([
    "retrieved",
    "preview",
    "dispatch",
    "sent, unconfirmed",
    "confirmed",
  ]);
  expect(record.acknowledgment).toBe(record.digest);
  expect(record.meter.tokens).toBe((await tokenizer())(seen[0]));
  expect(JSON.stringify(core.rows("SELECT * FROM graph_receipts"))).not.toMatch(
    /backwards seek|Convert to|Review note|REVIEWER_ONLY/,
  );
  core.db.close();
  core = new Relay(home, "migrations");
  expect((await index()).turns[0]).toEqual(record);
  expect((await preview()).turns[0].cacheHit).toBe(false);
});
it("returns hidden and unknown IDs identically and never logs the requested names", async () => {
  for (const id of ["review-note", "unknown"]) {
    const g = await preview(id);
    expect(g.preview?.nodes).toEqual([]);
    expect(g.turns[0].missing).toBe(1);
    expect(JSON.stringify(g)).not.toMatch(marker);
    await expect(dispatch(g)).rejects.toThrow("Preview");
    await expect(
      core.handle({ op: "inspectNode", args: { ...scope, id } }),
    ).rejects.toThrow("Node unavailable");
  }
  expect(
    JSON.stringify(core.rows("SELECT evidence FROM graph_receipts")),
  ).not.toMatch(marker);
});
it("requires new handles after granting, revoking and retrying a cached reviewer read", async () => {
  const worker = select();
  expect(JSON.stringify(await grant())).toContain("review-note");
  await expect(core.handle(worker)).rejects.toThrow("changed");
  const restricted = await preview("review-note");
  expect(JSON.stringify(restricted)).toContain("REVIEWER_ONLY");
  expect((await preview("review-note")).turns[0].cacheHit).toBe(true);
  const stale = select("review-note");
  const revoked = await core.handle({ op: "revokeReview", args: scope });
  expect(JSON.stringify(revoked)).not.toMatch(marker);
  await expect(core.handle(stale)).rejects.toThrow("changed");
  scope.revision = (await index()).revision;
  const fresh = await preview("review-note");
  expect(fresh.turns[0].cacheHit).toBe(false);
  expect(JSON.stringify(fresh)).not.toMatch(marker);
  expect(JSON.stringify(core.rows("SELECT * FROM graph_receipts"))).not.toMatch(
    marker,
  );
});
it("revokes during transport and rejects a late real acknowledgment", async () => {
  await grant();
  const pending = await preview("review-note");
  const transport = async (wire: string) => {
    core.graphs.bind(project, scope.documentId, scope.revision, false);
    return localReader(wire);
  };
  const service = new GraphService(core, transport);
  Object.assign(core, { memory: service });
  const ready = await preview("review-note");
  await expect(dispatch(ready)).rejects.toThrow("changed");
  expect((await index()).turns).toEqual([]);
  await expect(dispatch(pending)).rejects.toThrow();
});
it.each([
  "lost",
  "wrong digest",
  "wrong turn",
  "wrong nodes",
  "wrong recipient",
])("retains sent, unconfirmed on %s", async (kind) => {
  const send = async (wire: string) => {
    if (kind === "lost") throw Error("No ack");
    const receipt = (await localReader(wire)) as Record<string, unknown>;
    return {
      ...receipt,
      ...{
        "wrong digest": { digest: "no" },
        "wrong turn": { turn: randomUUID() },
        "wrong nodes": { ids: [] },
        "wrong recipient": { agent: "local-reviewer" },
      }[kind],
    };
  };
  Object.assign(core, { memory: new GraphService(core, send) });
  const record = (await dispatch(await preview())).graph!.turns[0];
  expect(record.events.at(-1)?.stage).toBe("sent, unconfirmed");
  expect(record.acknowledgment).toBeUndefined();
});
it("rechecks edited evidence before dispatch and source navigation", async () => {
  const pending = await preview();
  writeFileSync(file, playback.replace("Use milliseconds", "Revised"));
  await expect(dispatch(pending)).rejects.toThrow("changed");
  await expect(
    core.handle({ op: "inspectNode", args: { ...scope, id: "audio-clock" } }),
  ).rejects.toThrow("changed");
  scope.revision = (await index()).revision;
  const next = await preview();
  expect(next.turns[0].cacheHit).toBe(false);
  expect(next.preview?.nodes[0].text).toContain("Revised");
  const inspected = (
    await core.handle({
      op: "inspectNode",
      args: { ...scope, id: "seek-behavior" },
    })
  ).graph!.source!;
  expect(inspected.first).toBe(15);
  expect(inspected.links.map((e) => e.label)).toEqual([
    "requires",
    "requires",
    "related",
  ]);
});
it("blocks a reduced budget, retains warnings and policies, never executes a file, and stores preferences by consent", async () => {
  const sentinel = join(home, "executed");
  writeFileSync(
    file,
    playback +
      "\n::node[id=safety type=policy]\n::dense\nsafety\n::end\nKeep this evidence.\n::assertion\ntouch " +
      sentinel +
      "\n::end\n::tests\nDO_NOT_FORWARD\n::end\n::end",
  );
  const current = await index();
  scope.revision = current.revision;
  expect(current.preference).toBeUndefined();
  const p = await preview();
  const layout: Layout = {
    view: "Memory",
    dock: 200,
    tab: "agents",
    filter: "All",
    zoom: 100,
    budget: 100,
  };
  await core.handle({ op: "saveLayout", args: { project, layout } });
  await expect(dispatch(p)).rejects.toThrow("changed");
  const dense = (
    await core.handle({
      op: "resolve_context",
      args: { ...scope, ids: ["seek-behavior", "safety"], level: "dense" },
    })
  ).graph!;
  expect(dense.turns[0].meter.conflict).toBe(true);
  expect(JSON.stringify(dense)).toContain("backwards seek");
  expect(JSON.stringify(dense)).toContain("Keep this evidence");
  expect(JSON.stringify(dense)).not.toContain("DO_NOT_FORWARD");
  await expect(dispatch(dense)).rejects.toThrow("Preview");
  expect(existsSync(sentinel)).toBe(false);
  const preference = { depth: 0, level: "dense" as const };
  await core.handle({ op: "saveDisclosure", args: { ...scope, preference } });
  expect((await index()).preference).toEqual(preference);
  await core.handle({
    op: "saveDisclosure",
    args: { ...scope, preference: null },
  });
  expect((await index()).preference).toBeUndefined();
});
