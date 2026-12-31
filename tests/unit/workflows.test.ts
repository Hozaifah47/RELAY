import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { WorkflowQueue } from "../../src/core/workflows";
import { Relay } from "../../src/core/relay";
import { TeamRunner } from "../../src/core/team";
import { calendar } from "../../src/core/recurrence";
import { defaults } from "../../src/shared/team";
import { request } from "../../src/shared/protocol";
import { alertRequest, type Template } from "../../src/shared/workflows";

const base: Template = {
  title: "Morning review",
  start: "2026-01-01T09:00",
  zone: "UTC",
  repeat: "daily",
  missed: "latest",
  limit: 7,
  notify: false,
  action: { kind: "reminder" },
};
const team: Template["action"] = {
  kind: "team",
  setup: { mode: "mixed", limit: 2, route: "Pair", limits: defaults },
};
const start = Date.parse(base.start + "Z"),
  day = 86400000,
  project = null;
let now: number, home: string, db: Relay, q: WorkflowQueue;
const notify = vi.fn(),
  activity = vi.fn();
function open() {
  db = new Relay(home, "migrations");
  db.activity = activity;
  q = new WorkflowQueue(db, notify, () => now);
}
function restart() {
  db.db.close();
  open();
}
beforeEach(() => {
  now = start;
  vi.clearAllMocks();
  home = mkdtempSync(join(tmpdir(), "relay-schedule-"));
  open();
});
afterEach(() => {
  db.db.close();
  rmSync(home, { recursive: true, force: true });
});
function create(overrides: Partial<Template> = {}) {
  return q.create({ project, template: { ...base, ...overrides } });
}
it("uses civil time across gaps and folds without drifting or delivering twice", () => {
  const gap = calendar({
    ...base,
    start: "2026-03-08T02:30",
    zone: "America/New_York",
  });
  expect(gap.first()).toBe(Date.parse("2026-03-08T07:30Z"));
  expect(gap.advance(gap.first(), gap.first()).next).toBe(
    Date.parse("2026-03-09T06:30Z"),
  );
  const fold = calendar({
    ...base,
    start: "2026-11-01T01:30",
    zone: "America/New_York",
  });
  expect(fold.first()).toBe(Date.parse("2026-11-01T05:30Z"));
  expect(fold.advance(Date.parse("2026-11-01T06:30Z"), fold.first())).toEqual({
    latest: fold.first(),
    next: Date.parse("2026-11-02T06:30Z"),
  });
});
it("uses weekday and weekly anchors across years offline and fractional offsets", () => {
  const india = calendar({
    ...base,
    start: "2026-01-03T09:00",
    zone: "Asia/Kolkata",
    repeat: "weekdays",
  });
  expect(india.first()).toBe(Date.parse("2026-01-05T03:30Z"));
  const week = calendar({ ...base, repeat: "weekly" });
  expect(week.advance(Date.parse("2030-01-01T08:00Z"), start)).toEqual({
    latest: Date.parse("2029-12-27T09:00Z"),
    next: Date.parse("2030-01-03T09:00Z"),
  });
});
it("rejects invalid schedules, secret content, unknown effects and forged approvals", () => {
  for (const change of [
    { zone: "Invalid/Zone" },
    { start: "2026-02-30T10:00" },
    { start: "2026-01-01T08:59" },
    { title: "password=hunter22" },
    { limit: 366 },
    { limit: 0 },
    { action: { kind: "exec" } },
  ])
    expect(() => create(change as Partial<Template>)).toThrow();
  const msg = {
    id: randomUUID(),
    op: "routineCreate",
    args: { project, template: base },
  };
  expect(request.safeParse(msg).success).toBe(false);
  expect(request.safeParse({ ...msg, grant: "once" }).success).toBe(true);
  expect(
    alertRequest.safeParse({
      notify: randomUUID(),
      review: false,
      text: "private",
    }).success,
  ).toBe(false);
  expect(db.authority.summary().rules).toEqual([]);
});
it("coalesces or skips missed runs on reopen, bounds executions and ignores clock rollback", () => {
  const id = create({ limit: 2 });
  create({ repeat: "once", missed: "skip", notify: true });
  now += 10 * day + 61000;
  restart();
  expect(q.tick()).toBe(2);
  expect(
    q
      .view()
      .history.map((x) => x.result)
      .sort(),
  ).toEqual(["delivered", "skipped"]);
  expect(q.view().inbox[0].due).toBe(start + 10 * day);
  expect(q.view().routines.find((x) => x.id === id)?.next).toBe(
    start + 11 * day,
  );
  now -= day;
  restart();
  expect(q.tick()).toBe(0);
  now = start + 11 * day;
  expect(q.tick()).toBe(1);
  restart();
  expect(q.delay()).toBeNull();
  expect(q.view().history.length).toBe(3);
  expect(notify).not.toHaveBeenCalled();
  expect(() =>
    db.run(
      "INSERT INTO occurrences SELECT ?,routine,due,stamp,result,evidence,team,alert,unread FROM occurrences LIMIT 1",
      randomUUID(),
    ),
  ).toThrow(/UNIQUE/);
});
it("pauses across restart, resumes under the missed policy and cancels outstanding reviews", () => {
  const id = create({ action: team });
  q.control({ project, id, action: "pause" });
  now += day;
  restart();
  expect(q.tick()).toBe(0);
  q.control({ project, id, action: "resume" });
  q.tick();
  const item = q.view().inbox[0];
  expect(item.result).toBe("review");
  q.control({ project, id, action: "cancel" });
  expect(q.view().inbox[0].result).toBe("cancelled");
  expect(() =>
    q.review({ project, id: item.id, action: "prepare" }, vi.fn()),
  ).toThrow();
  expect(db.authority.summary().rules).toHaveLength(0);
  now += day;
  expect(q.tick()).toBe(0);
});
it.each(["revoke", "block", "observe"])(
  "checks %s on the next run before notifying",
  (kind) => {
    create({ notify: true });
    q.tick();
    q.receipt(q.view().inbox[0].id, "shown");
    if (kind === "revoke")
      db.authority.revoke("local", db.authority.summary().rules[0].id);
    if (kind === "block") db.authority.block("local", "routine");
    if (kind === "observe") db.authority.setMode("Observe");
    now += day;
    restart();
    q.tick();
    expect(q.view().inbox[0].result).toBe("blocked");
    expect(q.delay()).toBeNull();
    expect(notify).toHaveBeenCalledOnce();
    expect(activity.mock.calls).toEqual([["blocked"]]);
  },
);
it("never duplicates shown OS alerts in Ember and falls back once on failure", () => {
  create({ notify: true });
  q.tick();
  const id = q.view().inbox[0].id;
  q.receipt(id, "shown");
  q.receipt(id, "failed");
  expect(activity).not.toHaveBeenCalled();
  expect(notify).toHaveBeenCalledWith({ notify: id, review: false });
  now += day;
  q.tick();
  const second = q.view().inbox[0].id;
  q.receipt(second, "failed");
  q.receipt(second, "failed");
  expect(activity.mock.calls).toEqual([["done"]]);
});
it("holds unacknowledged external delivery for inspection after a crash without replay", () => {
  const routine = create({ notify: true });
  q.tick();
  restart();
  const item = q.view().inbox[0];
  expect(item.alert).toBe("uncertain");
  expect(() => q.control({ project, id: routine, action: "delete" })).toThrow();
  now += day;
  q.tick();
  q.receipt(item.id, "shown");
  expect(q.view().inbox[0].alert).toBe("uncertain");
  expect(notify).toHaveBeenCalledOnce();
  q.review({ project, id: item.id, action: "checked" });
  restart();
  expect(q.tick()).toBe(0);
  expect(
    db
      .rows(
        "SELECT alert FROM routine_events WHERE occurrence=? ORDER BY seq",
        item.id,
      )
      .map((r) => r.alert),
  ).toEqual(["intent", "uncertain", "checked"]);
  now += day;
  q.tick();
  expect(notify).toHaveBeenCalledTimes(2);
});
it("requires a fresh decision every time, even in Autopilot, with a real paused team checkpoint", () => {
  db.authority.setMode("Autopilot");
  create({ action: team });
  q.tick();
  restart();
  const id = q.view().inbox[0].id;
  expect(db.rows("SELECT id FROM teams")).toEqual([]);
  const runner = new TeamRunner(db, home, "unused");
  q.review({ id, project, action: "prepare" }, (s, id) => {
    void runner.start(
      s.mode,
      s.limit,
      { route: s.route, limits: s.limits, plan: s.plan, hold: true },
      id,
    );
  });
  expect(runner.state).toMatchObject({
    status: "paused",
    route: "Pair",
    usage: { calls: 0 },
  });
  expect(q.view().history[0]).toMatchObject({
    result: "prepared",
    team: runner.state?.id,
  });
  expect(() => q.review({ id, project, action: "prepare" }, vi.fn())).toThrow();
  db.run("UPDATE occurrences SET result='preparing' WHERE id=?", id);
  restart();
  expect(q.view().history[0].result).toBe("prepared");
  now += day;
  q.tick();
  const second = q.view().inbox[0];
  expect(second.result).toBe("review");
  db.authority.block("local", "team");
  expect(() =>
    q.review({ id: second.id, project, action: "prepare" }, vi.fn()),
  ).toThrow(/revoked/);
  q.review({ id: second.id, project, action: "deny" });
  expect(q.view().inbox).toHaveLength(0);
  expect(db.rows("SELECT id FROM teams")).toHaveLength(1);
});
it("closes an interrupted handoff without inventing a checkpoint or retrying", () => {
  create({ action: team });
  q.tick();
  db.run("UPDATE occurrences SET result='preparing',team=?", randomUUID());
  restart();
  const item = q.view().inbox[0];
  expect(item.result).toBe("uncertain");
  expect(() =>
    q.review({ id: item.id, project, action: "prepare" }, vi.fn()),
  ).toThrow();
  q.review({ id: item.id, project, action: "close" });
  expect(q.view().history[0].result).toBe("closed");
});
it("keeps local work separate and purges folder schedules on revocation", async () => {
  const local = create();
  const id = randomUUID();
  db.run("INSERT INTO projects VALUES(?,?,?,1)", id, home, "test");
  db.select(id);
  expect(() => q.control({ id: local, project, action: "cancel" })).toThrow();
  expect(q.tick()).toBe(0);
  q.create({ project: id, template: { ...base, action: { kind: "memory" } } });
  db.run(
    "INSERT INTO sources(id,project,path,locked) VALUES(?,?,?,1)",
    randomUUID(),
    id,
    "example.md",
  );
  q.tick();
  expect(q.view().inbox[0].evidence).toContain(
    "1 indexed note · 1 without a summary · 1 locked",
  );
  await db.handle({ op: "revoke", args: { project: id } });
  expect(q.view().routines[0].id).toBe(local);
  expect(db.rows("SELECT * FROM routine_events")).toHaveLength(0);
});
it("benchmarks a full 32-routine burst with a bounded batch size", () => {
  for (let i = 0; i < 32; i++) create({ title: "Task " + i });
  expect(() => create()).toThrow(/32/);
  now += 5000 * day;
  const before = performance.now();
  for (let i = 0; i < 4; i++) expect(q.tick()).toBe(8);
  const processed = performance.now();
  expect(q.view().inbox.length).toBe(32);
  console.log(
    "32 runs after 5000 days, ms",
    Math.round(processed - before),
    "snapshot ms",
    Math.round(performance.now() - processed),
  );
  expect(processed - before).toBeLessThan(3000);
});

it("holds only memory checks under pressure and does not spin after cancellation", () => {
  const id = randomUUID();
  db.run("INSERT INTO projects VALUES(?,?,?,1)", id, home, "test");
  db.select(id);
  q.create({ project: id, template: { ...base, action: { kind: "memory" } } });
  q.create({ project: id, template: base });
  expect(q.memoryDue()).toBe(true);
  expect(q.tick(false)).toBe(1);
  expect(q.view().inbox).toHaveLength(1);
  expect(q.delay()).toBe(30000);
  expect(q.tick(true)).toBe(1);
  expect(q.memoryDue()).toBe(false);
  db.run("DELETE FROM routines WHERE project=?", id);
  q.tick(false);
  expect(q.delay()).toBeNull();
});

it("holds a memory check that becomes due while admission is checked", () => {
  const id = randomUUID();
  db.run("INSERT INTO projects VALUES(?,?,?,1)", id, home, "test");
  db.select(id);
  q.create({ project: id, template: { ...base, action: { kind: "memory" } } });
  const cutoff = now - 1;
  expect(q.memoryDue(cutoff)).toBe(false);
  expect(q.tick(true, cutoff)).toBe(0);
  expect(q.memoryDue()).toBe(true);
});

it("does not carry a memory hold into the next workspace", () => {
  for (let i = 0; i < 2; i++) {
    const id = randomUUID();
    db.run("INSERT INTO projects VALUES(?,?,?,1)", id, home + i, "test");
    db.select(id);
    q.create({
      project: id,
      template: { ...base, action: { kind: "memory" } },
    });
    expect(q.delay()).toBe(0);
    q.tick(false);
    expect(q.delay()).toBe(30000);
  }
});
