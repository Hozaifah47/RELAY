import { it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  symlinkSync,
  mkdirSync,
  statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { Relay } from "../../src/core/relay";
import { TeamRunner } from "../../src/core/team";
import { graph, schedule, Transient } from "../../src/core/orchestration";
import { Acp } from "../../src/core/adapters/acp";
import { defaults, type Team, type Plan } from "../../src/shared/team";
import { request, validate } from "../../src/shared/protocol";
const fixture = resolve("tests/fixtures/acp.cjs");
let root: string, db: Relay, runner: TeamRunner;
const plan: Plan = {
  goal: "Package a report",
  projectOutput: false,
  tasks: [
    { id: "One", text: "Opening", needs: [] },
    { id: "Two", text: "Independent", needs: [] },
    { id: "Three", text: "Follow-up", needs: ["One"] },
  ],
};
const restart = () => {
  db.db.close();
  db = new Relay(root, "migrations");
  runner = new TeamRunner(db, root, fixture);
  return runner.state!;
};
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "relay-orchestration-"));
  db = new Relay(root, "migrations");
  runner = new TeamRunner(db, root, fixture);
});
afterEach(() => {
  vi.restoreAllMocks();
  db.db.close();
  rmSync(root, { force: true, recursive: true });
});
const change = (
  t: Team,
  file = "One.txt",
  action: "apply" | "rollback" = "apply",
) => ({ id: t.id, file, review: t.review!, action });

it("validates graph, worker rights, route, task paths and the trusted review envelope", () => {
  const args = { project: null, mode: "mixed", limit: 2 };
  for (const options of [
    { spawn: true },
    { destination: "remote" },
    { limits: { ...defaults, spend: 1 } },
    { plan: { ...plan, goal: "api_key=secret" } },
    { plan: { ...plan, tasks: [{ ...plan.tasks[0], id: "../app" }] } },
  ])
    expect(() => validate("teamStart", { ...args, options })).toThrow();
  const cmd = {
    op: "teamChange",
    id: randomUUID(),
    args: {
      id: randomUUID(),
      review: randomUUID(),
      file: "One.txt",
      action: "apply",
    },
  };
  expect(request.safeParse(cmd).success).toBe(false);
  expect(request.safeParse({ ...cmd, grant: "once" }).success).toBe(true);
  expect(() => graph("same", 1, { plan }, [])).toThrow();
  expect(() =>
    runner.start("same", 2, {
      plan: { ...plan, tasks: [{ ...plan.tasks[0], needs: ["One"] }] },
    }),
  ).toThrow();
  expect(() =>
    runner.start("same", 2, {
      plan: { ...plan, tasks: [{ ...plan.tasks[0], id: "Verify" }] },
    }),
  ).toThrow();
  expect(
    graph(
      "same",
      2,
      { plan: { ...plan, tasks: [plan.tasks[0], plan.tasks[2]] } },
      ["OpenCode"],
    ).route,
  ).toBe("Solo");
  expect(graph("mixed", 2, { plan }, ["OpenCode"]).route).toBe("Parallel");
  expect(db.rows("SELECT * FROM teams")).toHaveLength(0);
});
it.each(["Solo", "Pair", "Parallel", "Council"] as const)(
  "runs %s in isolated copies, reopens and proves bounded leases",
  async (route) => {
    await runner.start("mixed", 2, { plan, route });
    const t = restart();
    expect(t.status).toBe("succeeded");
    expect(t.usage.peak).toBe(["Solo", "Pair"].includes(route) ? 1 : 2);
    expect(t.steps.at(-1)?.evidence).toContain("PASS");
    expect(t.steps.every((s) => !s.lease)).toBe(true);
    expect(readFileSync(join(t.directory, "One", "One.txt"), "utf8")).toBe(
      "Opening\n",
    );
    expect(readdirSync(t.target!)).toEqual([]);
    expect(t.patches["Three.txt"]).toMatch(/After One · [a-f0-9]{64}/);
    const checkpoints = db
      .rows("SELECT payload FROM checkpoints WHERE team=? ORDER BY rowid", t.id)
      .map((row) => JSON.parse(String(row.payload)) as Team);
    expect(checkpoints.map((c) => c.seq)).toEqual(
      checkpoints.map((_, i) => i + 1),
    );
    for (const c of checkpoints)
      expect(c.steps.filter((s) => s.lease).length).toBeLessThanOrEqual(
        t.limit,
      );
    if (route === "Council") {
      expect(t.format).toBe("plain");
      expect(t.steps[0].session).not.toBe(t.steps[1].session);
      expect(t.steps[0].capabilities).toContain("resume");
      expect(t.steps[1].capabilities).not.toContain("resume");
      expect(t.steps[2].owner).toBe("Lead");
    }
    if (route === "Pair")
      expect(t.steps.find((s) => s.kind === "audit")?.evidence).toContain(
        "3 artifact",
      );
  },
);
it("delivers only directed messages at turn boundaries, suppresses loops and preserves independent work", async () => {
  await runner.start("mixed", 2, { plan, hold: true });
  const t = runner.state!;
  const message = {
    kind: "question",
    text: "Confirm the report title?",
    to: "One",
  } as const;
  runner.post(t.id, message);
  expect(() => runner.post(t.id, message)).toThrow(/Repeated/);
  expect(() => runner.post(t.id, { ...message, to: "Unknown" })).toThrow();
  expect(() =>
    runner.post(t.id, { ...message, kind: "artifact", artifact: "Two.txt" }),
  ).toThrow();
  expect(t.messages[0].state).toBe("queued");
  const spy = vi.spyOn(Acp.prototype, "runTurn");
  await runner.resume(t.id);
  expect(t.messages[0].state).toBe("delivered");
  expect(
    spy.mock.calls
      .filter(([p]) => p.includes(message.text))
      .map(([p]) => JSON.parse(p).role),
  ).toEqual(["One"]);
  const old = t.steps[1].session,
    stale = change(t);
  runner.correct(t.id, "One", "Revised");
  expect(t.steps.map((s) => s.status)).toEqual([
    "queued",
    "succeeded",
    "queued",
    "queued",
  ]);
  expect(() => runner.change(stale)).toThrow();
  await runner.resume(t.id, "Antigravity");
  expect(t.status).toBe("succeeded");
  expect(t.steps[1].session).toBe(old);
  expect(t.steps[0].owner).toBe("Antigravity");
  expect(t.patches["One.txt"]).toBe("Revised\n");
  expect(() => runner.change(stale)).toThrow();
  runner.testOnly(t.id);
  expect(() => runner.review(t.id)).toThrow();
  expect(restart().review).toBeUndefined();
});
it("pauses an active session after a checkpoint and reassigns with bounded scope", async () => {
  const work = runner.start("mixed", 1, { plan });
  const t = runner.state!;
  await vi.waitFor(() => expect(t.steps[1].status).toBe("waiting"), {
    interval: 2,
  });
  await runner.stop();
  await work;
  const saved = restart();
  expect(saved.status).toBe("paused");
  const first = saved.steps[0].session;
  expect(first).toBeTruthy();
  db.authority.block("local", "team", "OpenCode");
  expect(() => runner.resume(t.id, "OpenCode")).toThrow();
  expect(() => runner.resume(t.id, "web")).toThrow();
  await runner.resume(t.id, "Antigravity");
  expect(saved.status).toBe("succeeded");
  expect(saved.steps[0].session).toBe(first);
  expect(saved.steps[2].handoff).toContain("One.txt");
  expect(saved.steps[1].handoff).not.toContain("One.txt");
});
it("releases interrupted leases on restart, marks unacknowledged messages and makes cancellation terminal", async () => {
  await runner.start("same", 1, { plan, hold: true });
  const t = runner.state!;
  runner.post(t.id, { kind: "blocker", to: "One", text: "Missing record" });
  t.messages[0].state = "sent";
  t.status = "running";
  t.steps[0].lease = randomUUID();
  t.steps[0].status = "waiting";
  db.run("UPDATE teams SET payload=?", JSON.stringify(t));
  const saved = restart();
  expect(saved.messages[0].state).toBe("unconfirmed");
  expect(saved.steps[0].lease).toBeUndefined();
  await runner.cancel(saved.id);
  expect(restart().steps.every((s) => s.status === "cancelled")).toBe(true);
  expect(() => runner.resume(saved.id)).toThrow();
});
it("retries transient work once with a fresh lease and rejects stale completion", async () => {
  await runner.start("same", 1, { plan, hold: true });
  const t = runner.state!,
    signal = new AbortController().signal;
  const leases = new Set<string>();
  await expect(
    schedule(
      t,
      signal,
      () => {},
      async (_, id) => {
        leases.add(id);
        throw new Transient();
      },
    ),
  ).rejects.toThrow();
  expect(leases.size).toBe(2);
  t.steps[0].status = "queued";
  await expect(
    schedule(
      t,
      signal,
      () => {},
      async (s) => {
        delete s.lease;
      },
    ),
  ).rejects.toThrow(/Lease/);
  t.usage.elapsed = 60000;
  await expect(
    schedule(
      t,
      signal,
      () => {},
      async () => {},
    ),
  ).rejects.toThrow(/Time/);
});
it.each([
  ["tokens", 1],
  ["calls", 1],
  ["repairs", 0],
] as const)("stops at the %s ceiling before dispatch", async (key, value) => {
  await runner.start("mixed", 2, { limits: { ...defaults, [key]: value } });
  const t = runner.state!;
  expect(t.status).toBe("failed");
  expect(t.usage[key]).toBeLessThanOrEqual(value);
  expect(t.issue).toContain("limit");
  expect(t.steps.some((s) => s.status === "blocked")).toBe(true);
  expect(t.review).toBeUndefined();
});
it("refuses expanded access, rejects forged proposals and never executes instructions", async () => {
  const spy = vi
    .spyOn(Acp.prototype, "runTurn")
    .mockImplementation(async function* () {
      yield {
        kind: "message",
        text: JSON.stringify({
          answer: "yes",
          spawn: "child",
          contract: "other",
          received: [],
        }),
      };
    });
  db.authority.block("local", "team", "Antigravity");
  await runner.start("mixed", 1, { plan });
  expect(spy).toHaveBeenCalledTimes(1);
  expect(runner.state?.status).toBe("failed");
  expect(runner.state?.patches).toEqual({});
  expect(runner.state?.steps[0].owner).toBe("OpenCode");
});
it("selectively applies only reviewed new files, preserves dirty files and refuses rollback after edits", async () => {
  const folder = join(root, "notes");
  mkdirSync(folder);
  const dirty = join(folder, "dirty.txt");
  writeFileSync(dirty, "keep");
  const project = (await db.handle({ op: "pick", args: {} }, folder)).project!;
  await runner.start("mixed", 2, { plan: { ...plan, projectOutput: true } });
  let t = runner.state!;
  const old = change(t, "Two.txt");
  runner.change(change(t));
  expect(() => runner.change(old)).toThrow(/expired/);
  expect(readdirSync(folder).sort()).toEqual(["One.txt", "dirty.txt"]);
  t = restart();
  runner.change(change(t, "One.txt", "rollback"));
  expect(readdirSync(folder)).toEqual(["dirty.txt"]);
  runner.change(change(t, "Two.txt"));
  writeFileSync(join(folder, "Two.txt"), "outside edit");
  expect(() => runner.change(change(t, "Two.txt", "rollback"))).toThrow();
  expect(readFileSync(join(folder, "Two.txt"), "utf8")).toBe("outside edit");
  expect(readFileSync(dirty, "utf8")).toBe("keep");
  await db.handle({ op: "revoke", args: { project } });
  expect(restart()).toBeUndefined();
  expect(db.rows("SELECT * FROM checkpoints")).toEqual([]);
});
it("rechecks staging, symlinks, policy and destination before any effect", async () => {
  await runner.start("mixed", 2, { plan });
  const t = runner.state!,
    approval = change(t);
  const p = join(t.target!, "One.txt"),
    stage = join(t.directory, "integration", "Two.txt");
  writeFileSync(stage, "edited");
  expect(() => runner.change(approval)).toThrow();
  expect(readdirSync(t.target!)).toEqual([]);
  writeFileSync(stage, t.patches["Two.txt"]);
  symlinkSync(stage, p);
  expect(() => runner.change(approval)).toThrow();
  db.authority.block("local", "team");
  expect(() => runner.change(approval)).toThrow(/policy/);
  expect(readFileSync(p, "utf8")).toBe("Independent\n");
});
it("never replays an apply after a crash between intent and outcome", async () => {
  await runner.start("same", 1, { plan });
  const t = runner.state!,
    approval = change(t),
    file = join(t.target!, "One.txt");
  writeFileSync(file, t.patches["One.txt"]);
  const inode = statSync(file).ino;
  t.effects["One.txt"] = { state: "applying" };
  db.run("UPDATE teams SET payload=?", JSON.stringify(t));
  expect(restart().effects["One.txt"].state).toBe("uncertain");
  expect(() => runner.change(approval)).toThrow();
  expect(() => runner.review(t.id)).toThrow();
  expect(statSync(file).ino).toBe(inode);
});

it("bounds repair requests independently of transient retries and rejects wrong content", async () => {
  const spy = vi
    .spyOn(Acp.prototype, "runTurn")
    .mockImplementation(async function* (prompt) {
      const { contract, messages } = JSON.parse(prompt);
      yield {
        kind: "message",
        text: JSON.stringify({
          answer: "incorrect",
          contract,
          received: messages.map((m: { id: string }) => m.id),
        }),
      };
    });
  await runner.start("mixed", 1, { plan });
  const t = runner.state!;
  expect(spy).toHaveBeenCalledTimes(3);
  expect(t.usage.repairs).toBe(2);
  expect(
    t.messages.filter((m) => m.kind === "review" && m.state === "delivered"),
  ).toHaveLength(2);
  expect(t.status).toBe("failed");
  expect(t.patches).toEqual({});
});

it("negotiates profile-specific loading on separate ACP clients", async () => {
  for (const name of ["OpenCode", "Antigravity"] as const) {
    const client = new Acp(name, root, fixture);
    const id = randomUUID();
    try {
      expect(client.probe().capabilities).toEqual([]);
      if (name === "OpenCode") expect(await client.open(id)).toBe(id);
      else await expect(client.open(id)).rejects.toThrow(/unsupported/);
      expect(() => client.respondToApproval()).toThrow(/disabled/);
    } finally {
      client.close();
    }
  }
});
it("preserves prior missions, limits links to declared prerequisites and clears approvals on reopen", async () => {
  await runner.start("same", 1, { plan });
  const first = runner.state!,
    prior = change(first);
  runner.correct(first.id, "Three", "End");
  runner.post(first.id, {
    kind: "artifact",
    artifact: "One.txt",
    to: "Three",
    text: "Check this file.",
  });
  expect(() =>
    runner.post(first.id, {
      kind: "artifact",
      artifact: "Two.txt",
      to: "Three",
      text: "Unrelated file.",
    }),
  ).toThrow();
  await runner.resume(first.id);
  expect(
    first.messages.some((m) => m.from === "Owner" && m.state === "delivered"),
  ).toBe(true);
  await runner.start("same", 1, { hold: true });
  expect(runner.history()).toHaveLength(2);
  runner.select(first.id);
  expect(runner.state!.review).toBeUndefined();
  expect(() => runner.change(prior)).toThrow();
  runner.review(first.id);
  runner.change(change(runner.state!));
  expect(readFileSync(join(first.target!, "One.txt"), "utf8")).toBe(
    "Opening\n",
  );
});

it("recovers legacy offline checkpoints without expanding their write permissions", async () => {
  await runner.start("mixed", 2, { hold: true });
  const t = runner.state!;
  delete t.identity;
  delete t.target;
  t.steps[0].owner = "Lead";
  rmSync(join(t.directory, "Timing"), { recursive: true });
  db.run("UPDATE teams SET payload=?", JSON.stringify(t));
  const legacy = restart();
  await runner.resume(legacy.id);
  expect(legacy.status).toBe("succeeded");
  expect(legacy.testOnly).toBe(true);
  expect(legacy.review).toBeUndefined();
});
it("persists cancellation even when shutdown interrupts the stop request", async () => {
  const work = runner.start("mixed", 2, { plan });
  const t = runner.state!;
  await runner.cancel(t.id);
  await work;
  const row = db.rows(
    "SELECT payload FROM checkpoints WHERE json_extract(payload,'$.status')='stopping'",
  )[0];
  db.run("UPDATE teams SET payload=?", row.payload);
  expect(restart().status).toBe("cancelled");
  expect(() => runner.resume(t.id)).toThrow();
});

it("resumes after both final workers finish while the queue is paused", async () => {
  await runner.start("mixed", 2, { plan, hold: true });
  const t = runner.state!;
  t.steps = t.steps.slice(0, 2);
  let resume!: () => void;
  const second = new Promise<void>((resolve) => {
    resume = resolve;
  });
  let waits = 0;
  await schedule(
    t,
    AbortSignal.timeout(3000),
    () => {},
    async (step) => {
      if (step.id === "Two") await second;
    },
    2,
    "continuous",
    {
      wait: async () => {
        if (++waits === 2) {
          resume();
          await new Promise<void>((resolve) => setImmediate(resolve));
        }
      },
      capacity: () => 2,
      eligible: () => true,
      onFailure: () => {},
    },
  );
  expect(waits).toBe(2);
  expect(t.steps.every((step) => step.status === "succeeded")).toBe(true);
});
