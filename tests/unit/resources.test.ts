import { it, expect, vi } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { Relay } from "../../src/core/relay";
import { ReadCache } from "../../src/core/memory/cache";
import { TeamRunner } from "../../src/core/team";
import { CliSessions } from "../../src/core/cli";
import { Codex } from "../../src/core/adapters/codex";
import { validate, runtimeBatch } from "../../src/shared/protocol";
it("keeps recent reads within item and encoded byte limits", () => {
  const c = new ReadCache<string>(2, 9);
  c.set("a", "A");
  c.set("b", "B");
  c.get("a");
  c.set("c", "C");
  expect(c.get("b")).toBeUndefined();
  expect(c.get("a")).toBe("A");
  c.set("d", "🐦🐦");
  expect(c.get("d")).toBeUndefined();
  c.set("c", "🐦a");
  expect(c.size).toBe(1);
  c.clear();
  expect(c.size).toBe(0);
});
it("does not allow paths, extra capabilities or leaked data in runtime batches", () => {
  expect(() => validate("releaseCaches", { path: "/" })).toThrow();
  expect(() =>
    validate("setSingleWorker", { enabled: true, grant: "once" }),
  ).toThrow();
  expect(() => runtimeBatch.parse({ project: null, history: [] })).toThrow();
});
it("releases derived reads and WAL without deleting the index, pending mission or source", async () => {
  const root = mkdtempSync(join(tmpdir(), "relay-release-"));
  const file = join(root, "play.md");
  writeFileSync(file, "Playback decision");
  let db = new Relay(root, "migrations");
  try {
    const project = (await db.handle({ op: "pick", args: {} }, root)).project!;
    const goal = "Playback";
    const before = await db.handle({
      op: "plan",
      args: { project, goal, budget: 500 },
    });
    expect(before.resources?.reads).toBe(1);
    expect(before.resources?.walBytes).toBeGreaterThan(0);
    const after = await db.handle({ op: "releaseCaches", args: {} });
    expect(after.resources).toMatchObject({ reads: 0, views: 0, walBytes: 0 });
    expect(after.current).toEqual(before.current);
    expect(readFileSync(file, "utf8")).toBe("Playback decision");
    db.db.close();
    db = new Relay(root, "migrations");
    expect(db.view().current).toEqual(before.current);
    expect(
      (await db.handle({ op: "search", args: { project, q: goal } })).matches,
    ).toHaveLength(1);
  } finally {
    db.db.close();
    rmSync(root, { recursive: true, force: true });
  }
});
it("enforces the saved one-worker limit on a previously prepared parallel team", async () => {
  const root = mkdtempSync(join(tmpdir(), "relay-one-"));
  let db = new Relay(root, "migrations");
  const runner = () =>
    new TeamRunner(db, root, resolve("tests/fixtures/acp.cjs"));
  try {
    await runner().start("mixed", 2, { hold: true });
    await db.handle({ op: "setSingleWorker", args: { enabled: true } });
    db.db.close();
    db = new Relay(root, "migrations");
    const t = runner();
    expect(t.state?.limit).toBe(2);
    await t.resume(t.state!.id);
    expect(t.state?.status).toBe("succeeded");
    expect(t.state?.usage.peak).toBe(1);
  } finally {
    db.db.close();
    rmSync(root, { recursive: true, force: true });
  }
});
it("expires only the empty CLI session owned by Relay", async () => {
  const root = mkdtempSync(join(tmpdir(), "relay-expiry-"));
  const db = new Relay(root, "migrations");
  try {
    vi.useFakeTimers();
    vi.spyOn(Codex.prototype, "openEmpty").mockResolvedValue({
      session: "fixture",
      model: "fixture",
    });
    const close = vi
      .spyOn(Codex.prototype, "close")
      .mockImplementation(() => {});
    const cli = new CliSessions(db.authority, {
      codex: { path: "/unused", version: "1.2.3" },
    });
    await cli.start("codex", "local");
    vi.advanceTimersByTime(599999);
    expect(cli.state[0].status).toBe("ready");
    vi.advanceTimersByTime(1);
    expect(cli.state[0].status).toBe("stopped");
    expect(close).toHaveBeenCalledOnce();
  } finally {
    vi.restoreAllMocks();
    vi.useRealTimers();
    db.db.close();
    rmSync(root, { recursive: true, force: true });
  }
});
