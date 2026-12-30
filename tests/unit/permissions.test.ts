import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  mkdtempSync,
  rmSync,
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  symlinkSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Session } from "../../src/core/session";
import { Relay } from "../../src/core/relay";
import type { Intent } from "../../src/core/authority";
import { render } from "../../src/shared/digest";
import type { Excerpt } from "../../src/shared/protocol";
import { redact } from "../../src/shared/privacy";

let db: Relay, session: Session, root: string;
function open() {
  db = new Relay(root, "migrations");
  session = new Session(db, root, resolve("tests/fixtures/codex.cjs"));
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "relay-policy-"));
  open();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await session.stop();
  db.db.close();
  rmSync(root, { recursive: true, force: true });
});
const request: Intent = {
  project: "local",
  task: "one",
  worker: "lead",
  delegate: "parser",
  tool: "relay_note",
  action: "create",
  path: "draft.md",
  destination: "local fixture",
  revision: "bytes",
};
it("requires current grants for both principals and every reviewed parameter", () => {
  const a = db.authority;
  expect(a.mode).toBe("Supervised");
  a.setMode("Autopilot");
  a.grant(request, "project");
  expect(a.decision(request)).toBe("ask");
  a.grant(request, "project", "parser");
  expect(a.decision(request)).toBe("allow");
  for (const change of [
    { project: "elsewhere" },
    { worker: "display" },
    { delegate: "display" },
    { delegate: undefined },
    { domain: "example.test" },
    { path: "result.md" },
    { executable: "other" },
    { destination: "cloud" },
    { revision: "new" },
    { action: "remove" },
  ]) {
    expect(a.decision({ ...request, ...change })).not.toBe("allow");
  }
  const signal = AbortSignal.abort();
  expect(() => a.consume(request, signal)).toThrow();
  a.block("local", "relay_note", "parser");
  expect(a.decision(request)).toBe("deny");
  expect(() => a.grant(request, "once")).toThrow();
  expect(() => a.consume(request)).toThrow();
});
it("expires grants, consumes once, and demands fresh authority for sends", () => {
  const a = db.authority,
    i = { ...request, delegate: undefined };
  a.grant(i, "once");
  a.consume(i);
  expect(a.decision(i)).toBe("ask");
  a.setMode("Autopilot");
  a.grant(i, "task");
  expect(a.decision({ ...i, task: "other" })).toBe("ask");
  a.consume(i);
  a.finish(i.task);
  expect(a.decision(i)).toBe("ask");
  a.grant(i, "hour");
  a.consume(i);
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3600001);
  expect(() => a.consume(i)).toThrow();
  clock.mockRestore();
  expect(() =>
    a.grant({ ...i, tool: "context", action: "send" }, "project"),
  ).toThrow();
  expect(() => a.grant({ ...i, tool: "digest" }, "task")).toThrow();
  a.setMode("Supervised");
  expect(a.decision(i)).toBe("ask");
  a.setMode("Observe");
  expect(a.decision(i)).toBe("deny");
  expect(() => session.start("run", "run")).toThrow();
});
async function waitFor(name: string) {
  await vi.waitFor(() => expect(session.state?.pending?.name).toBe(name), {
    timeout: 3000,
    interval: 15,
  });
  return session.state!.pending!;
}
it("rejects stale, changed and revoked approvals and never overwrites the denied file", async () => {
  session.start("A", "B");
  const p = await waitFor("draft.md"),
    s = session.state!;
  const text = p.text;
  p.text += "changed";
  expect(() => session.decide(s.id, p.hash, true)).toThrow();
  p.text = text;
  const clock = vi.spyOn(Date, "now").mockReturnValue(p.expires);
  expect(() => session.decide(s.id, p.hash, true)).toThrow();
  clock.mockRestore();
  session.decide(s.id, p.hash, false);
  expect(() => session.decide(s.id, p.hash, true)).toThrow();
  const result = await waitFor("result.md");
  db.authority.block("local", "relay_note");
  expect(() => session.decide(s.id, result.hash, true)).toThrow();
  expect(existsSync(join(s.directory, "draft.md"))).toBe(false);
  expect(existsSync(join(s.directory, "result.md"))).toBe(false);
});
it("matches a saved grant only on identical Autopilot runs and rechecks revocation", async () => {
  db.authority.setMode("Autopilot");
  session.start("A", "B");
  const p = await waitFor("draft.md");
  session.decide(session.state!.id, p.hash, true, "project");
  await waitFor("result.md");
  await session.stop();
  db.db.close();
  open();
  session.start("A", "B");
  await waitFor("result.md");
  expect(readFileSync(join(session.state!.directory, "draft.md"), "utf8")).toBe(
    p.text,
  );
  await session.stop();
  session.start("A", "different");
  await waitFor("draft.md");
  await session.stop();
  db.authority.revoke("local", db.authority.summary().rules[0].id);
  session.start("A", "B");
  await waitFor("draft.md");
});
it("cancels pending work on correction, preserves locked constraints and verified results", async () => {
  session.start("Add offline lyrics and leave the layout alone", "First");
  const p = await waitFor("draft.md"),
    s = session.state!;
  session.decide(s.id, p.hash, true, "task");
  const q = await waitFor("result.md");
  await session.correct(s.id, "Stop after testing", {
    instructions: "Run checks only",
  });
  expect(s.status).toBe("superseded");
  expect(() => session.resume(s.id)).toThrow();
  expect(() => session.decide(s.id, q.hash, true)).toThrow();
  expect(db.authority.summary().rules).toEqual([]);
  expect(readFileSync(join(s.directory, p.name), "utf8")).toBe(p.text);
  expect(existsSync(join(s.directory, q.name))).toBe(false);
  const [next, first] = session.versions();
  expect(next.parent).toBe(first.revision);
  expect(next.brief.locked).toEqual(["offline", "unchanged layout"]);
  expect(next.brief.original).toBe(first.brief.original);
  expect(next.brief.instructions).toBe("Run checks only");
});
it("rejects a substituted directory and reconciles only matching bytes without a retry", async () => {
  session.start("A", "B");
  const p = await waitFor("draft.md"),
    s = session.state!;
  const moved = s.directory + "-moved";
  renameSync(s.directory, moved);
  symlinkSync(root, s.directory);
  session.decide(s.id, p.hash, true);
  expect(s.status).toBe("uncertain");
  expect(existsSync(join(root, p.name))).toBe(false);
  expect(() => session.reconcile(s.id)).toThrow();
  rmSync(s.directory);
  renameSync(moved, s.directory);
  const path = join(s.directory, p.name);
  writeFileSync(path, "different");
  expect(() => session.reconcile(s.id)).toThrow();
  expect(readFileSync(path, "utf8")).toBe("different");
  writeFileSync(path, p.text);
  const before = statSync(path);
  session.reconcile(s.id);
  expect(statSync(path).mtimeMs).toBe(before.mtimeMs);
  expect(s.status).toBe("interrupted");
});
it("closes an unverifiable effect without replacing a file or reusing a grant", async () => {
  session.start("A", "B");
  const p = await waitFor("draft.md"),
    s = session.state!;
  const path = join(s.directory, p.name);
  writeFileSync(path, "preexisting");
  session.decide(s.id, p.hash, true, "project");
  expect(s.status).toBe("uncertain");
  await vi.waitFor(() => expect(db.authority.summary().rules).toEqual([]));
  expect(() => session.reconcile(s.id)).toThrow();
  session.reconcile(s.id, true);
  expect(db.rows("SELECT outcome FROM session_actions")[0].outcome).toBe(
    "unverified",
  );
  expect(() => session.resume(s.id)).toThrow();
  await vi.waitFor(() => expect(() => session.start("A", "B")).not.toThrow());
  await waitFor("draft.md");
  expect(readFileSync(path, "utf8")).toBe("preexisting");
});
it("interrupts during initialization without creating a turn", async () => {
  session.start("A", "B");
  await session.stop();
  expect(session.state?.status).toBe("interrupted");
  expect(session.state?.pending).toBeUndefined();
});
it("hides versions between workspaces and purges approvals when a project is forgotten", async () => {
  const project = (await db.handle({ op: "pick", args: {} }, "tests/notes"))
    .project!;
  session.save("A", "B");
  db.authority.block(project, "context");
  const other = (await db.handle({ op: "pick", args: {} }, root)).project!;
  expect(session.versions()).toEqual([]);
  expect(db.authority.summary().rules).toEqual([]);
  expect(() => db.authority.block(project, "digest")).toThrow();
  db.select(project);
  expect(session.versions()).toHaveLength(1);
  db.forget(project);
  db.select(other);
  expect(db.rows("SELECT * FROM brief_versions")).toHaveLength(0);
  expect(db.rows("SELECT * FROM permissions")).toHaveLength(0);
});
it("rejects private markers before preview, persistence or export", () => {
  for (const marker of [
    "Bearer private-test-1234",
    "password = sampleMarker",
    "ghp_" + "x".repeat(30),
    '{"api_key":"sampleMarker"}',
  ]) {
    expect(() =>
      session.start("test", "test", "fixture", { instructions: marker }),
    ).toThrow();
    expect(redact(marker)).not.toContain(marker);
    expect(() =>
      render({ items: [{ body: marker, path: "demo.md" } as Excerpt] }),
    ).toThrow();
  }
  expect(session.versions()).toEqual([]);
  expect(db.rows("SELECT * FROM sessions")).toHaveLength(0);
});

it("uses a reviewed delegated action once and respects either principal's block", () => {
  const a = db.authority;
  a.reviewed(request);
  expect(a.decision(request)).toBe("ask");
  a.block("local", request.tool, "parser");
  expect(() => a.reviewed(request)).toThrow("blocked");
  expect(a.decision(request)).toBe("deny");
});

it("withdraws positive grants across workspaces while preserving explicit denials", () => {
  const policy = db.authority;
  policy.setMode("Autopilot");
  policy.grant(request, "project");
  policy.block("local", "research");
  expect(() => policy.withdrawAll("other")).toThrow();
  expect(policy.summary().rules).toHaveLength(2);
  policy.withdrawAll("local");
  expect(policy.mode).toBe("Observe");
  expect(policy.summary().rules).toMatchObject([
    { kind: "deny", tool: "research" },
  ]);
  expect(() => policy.guard("research", "read")).toThrow();
  policy.setMode("Autopilot");
  expect(policy.decision(request)).toBe("ask");
});
