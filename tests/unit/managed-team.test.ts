import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ResourceGovernor } from "../../src/core/orchestrator/resources";
import * as devices from "../../src/core/infrastructure/devices";
import { Delegation } from "../../src/core/delegation";
import { ModelError } from "../../src/core/adapters/model";
import { Relay } from "../../src/core/relay";
import type { AgentProvider } from "../../src/core/routing";
import type { AgentEvent } from "../../src/core/adapters/agent";
import {
  delegation,
  planningPrompt,
  type Task,
  type Catalog,
} from "../../src/shared/delegation";
import { request } from "../../src/shared/protocol";
import { randomUUID } from "node:crypto";

const signal = new AbortController().signal;
const lead = { provider: "Codex", id: "writer" },
  peer = { provider: "OpenCode", id: "reviewer" };
const goal = "Improve a private calculation";
const draft = { goal, role: "auto" as const, project: null, preferred: lead };
const jobs = [
  { id: "Design", text: "Choose an algorithm", role: "reasoning", needs: [] },
  { id: "Edge", text: "Identify boundary cases", role: "light", needs: [] },
  { id: "Build", text: "Write a change", role: "reasoning", needs: ["Design"] },
];
type Input = {
  stage: string;
  exportsInAnswer?: { present: string[]; absent: string[] };
  assignment?: string;
  prerequisites?: unknown[];
  answer?: string;
  feedback?: string;
};
let home: string, core: Relay, agents: Delegation;
let sent: (Input & { provider: string })[],
  active: number,
  peak: number,
  closed: number;
let respond: (input: Input) => string;
let catalogs: Catalog[];
let freeMB: number;
function adapter(initial: Catalog): AgentProvider {
  return {
    initial,
    discover: async () => initial,
    create: (_, recheck, mode) => {
      if (initial.provider === "Antigravity" && mode !== "strict-chat")
        throw Error("Strict mode missing");
      const abort = new AbortController();
      return {
        probe: () => ({
          runtime: initial.provider,
          authentication: "none",
          capabilities: [],
        }),
        open: async () => randomUUID(),
        interrupt: async () => abort.abort(),
        close() {
          closed++;
          abort.abort();
        },
        respondToApproval() {
          throw Error();
        },
        async *runTurn(wire): AsyncGenerator<AgentEvent> {
          recheck(initial.cliAccount ? "submit" : undefined);
          const input = JSON.parse(wire);
          sent.push({ ...input, provider: initial.provider });
          active++;
          peak = Math.max(peak, active);
          try {
            const answer = respond(input);
            if (answer === "hold")
              await new Promise((resolve) =>
                abort.signal.addEventListener("abort", resolve, { once: true }),
              );
            else await new Promise((resolve) => setTimeout(resolve, 4));
            yield { kind: "message", text: answer };
            yield { kind: "usage", tokens: 10 };
            yield { kind: "end", status: "completed" };
          } finally {
            active--;
          }
        },
      };
    },
  };
}
const normal = (input: Input) => {
  if (input.stage === "plan") return JSON.stringify({ tasks: jobs });
  if (input.stage === "work") return "Result for " + input.assignment;
  if (input.stage === "review")
    return JSON.stringify({
      defects:
        input.answer === "fixed" ? [] : ["Resolve rounding", "Check precision"],
    });
  return input.stage === "repair" ? "fixed" : "first draft";
};
beforeEach(() => {
  freeMB = 4096;
  vi.spyOn(devices, "localSample").mockImplementation(() => ({
    os: "linux",
    arch: "x64",
    cores: 8,
    totalMB: 8192,
    freeMB,
    load: 0.2,
    providers: [],
    tools: [],
  }));
  vi.spyOn(ResourceGovernor.prototype, "sample").mockReturnValue({
    totalMemoryMB: 8192,
    availableMemoryMB: 4096,
    cpuCount: 8,
    loadPerCore: 0.2,
  });
  home = mkdtempSync(join(tmpdir(), "relay-team-run-"));
  core = new Relay(home, "migrations");
  core.authority.setMode("Autopilot");
  sent = [];
  active = peak = closed = 0;
  respond = normal;
  catalogs = [lead, peer].map(({ provider, id }, i) => ({
    provider,
    status: "ready",
    profile: true,
    limits: [],
    checked: Date.now(),
    endpoint: "http://127.0.0.1:11434/v1",
    models: [
      {
        provider,
        id,
        label: id,
        capabilities: ["text"],
        role: i ? "light" : "reasoning",
      },
    ],
  }));
  agents = new Delegation(core, catalogs.map(adapter));
});
afterEach(() => {
  vi.restoreAllMocks();
  agents.clear();
  core.db.close();
  rmSync(home, { recursive: true, force: true });
});
async function run(task: Task) {
  await agents.dispatch(task.id, task.digest, signal, undefined, peer);
  await vi.waitFor(() => expect(task.status).not.toBe("running"), {
    timeout: 4500,
  });
  delegation.parse(agents.state);
}
it("keeps reviewed team follow-ups together and unrelated requests separate", async () => {
  const request = { ...draft, teamOnly: true as const };
  const task = await agents.preview(request, signal);
  const missionId = task.missionId;
  expect(missionId).toBeTruthy();
  expect(agents.state.missions).toMatchObject([
    { id: missionId, goal, turns: [] },
  ]);
  expect(sent).toHaveLength(0);
  await expect(
    agents.preview({ ...request, missionId }, signal),
  ).rejects.toThrow(/dismiss/);
  await run(task);
  const next = await agents.preview(
    { ...request, missionId, goal: "Use shorter names" },
    signal,
  );
  expect(JSON.parse(next.wire!).context).toMatchObject({
    originalGoal: goal,
    previousAnswer: "fixed",
  });
  await run(next);
  expect(agents.state.missions[0].turns).toHaveLength(2);
  const other = await agents.preview(
    { ...request, goal: "Prepare separate notes" },
    signal,
  );
  expect(other.missionId).not.toBe(missionId);
  expect(other.wire).not.toContain("previousAnswer");
  expect(agents.state.missions).toHaveLength(2);
});

it("keeps failed team previews out of mission history", async () => {
  const chat = agents.missions.create("Existing chat");
  core.authority.setMode("Supervised");
  await expect(
    agents.preview({ ...draft, teamOnly: true }, signal),
  ).rejects.toThrow(/Autopilot/);
  expect(agents.state.missions).toEqual([chat]);
  expect(agents.state.tasks).toHaveLength(0);
  expect(sent).toHaveLength(0);
});

it.each(["Antigravity", "Codex-Account", "OpenCode-API"])(
  "sends only the reviewed goal once to %s for planning",
  async (provider) => {
    const planner = { provider, id: "planner" };
    const catalog: Catalog = {
      ...catalogs[0],
      provider,
      endpoint: undefined,
      models: [{ ...catalogs[0].models[0], ...planner }],
      ...(provider === "Antigravity"
        ? { strictChat: true as const, version: "1.6.3" }
        : provider === "Codex-Account"
          ? { cli: "codex" as const, cliAccount: true as const }
          : {
              cli: "opencode" as const,
              cliApi: true as const,
              endpoint: "https://example.invalid/v1",
            }),
    };
    agents = new Delegation(core, [
      ...catalogs.map(adapter),
      { ...adapter(catalog), profileIdentity: () => "fixture" },
    ]);
    const task = await agents.preview({ ...draft, teamOnly: true }, signal);
    const expected = JSON.parse(planningPrompt(task.wire!));
    await expect(
      agents.dispatch(
        task.id,
        task.digest,
        signal,
        undefined,
        undefined,
        planner,
      ),
    ).rejects.toThrow();
    await agents.dispatch(
      task.id,
      task.digest,
      signal,
      undefined,
      peer,
      planner,
    );
    await vi.waitFor(() => expect(task.status).toBe("completed"));
    expect(sent.filter((i) => i.provider === provider)).toEqual([
      { ...expected, provider },
    ]);
    expect(sent[1].provider).toBe(lead.provider);
    expect(sent.at(-1)?.provider).toBe(peer.provider);
    if (provider === "Codex-Account")
      expect(agents.state.history[0].delivery).toBe("replied");
  },
);
it.each(["before review", "profile", "version", "strict"])(
  "blocks an Antigravity planner after a %s change",
  async (change) => {
    const planner = { provider: "Antigravity", id: "planner" };
    const initial: Catalog = {
      ...catalogs[0],
      provider: planner.provider,
      endpoint: undefined,
      version: "1.6.3",
      strictChat: true,
      models: [{ ...catalogs[0].models[0], ...planner }],
    };
    let identity = "before";
    agents = new Delegation(core, [
      ...catalogs.map(adapter),
      {
        ...adapter(initial),
        profileIdentity: () => identity,
        discover: async () => {
          if (change === "profile") identity = "after";
          return {
            ...initial,
            version: change === "version" ? "1.6.4" : "1.6.3",
            strictChat: change === "strict" ? undefined : true,
          };
        },
      },
    ]);
    const task = await agents.preview(draft, signal);
    if (change === "before review") {
      identity = "new";
      await expect(
        agents.dispatch(task.id, task.digest, signal, undefined, peer, planner),
      ).rejects.toThrow();
      expect(sent).toEqual([]);
      return;
    }
    await agents.dispatch(
      task.id,
      task.digest,
      signal,
      undefined,
      peer,
      planner,
    );
    await vi.waitFor(() => expect(task.status).toBe("failed"));
    expect(sent).toEqual([]);
  },
);
it("attributes an unavailable reviewer to its own catalog", async () => {
  respond = (i) => {
    if (i.stage === "review") throw new ModelError("unavailable");
    return normal(i);
  };
  const t = await agents.preview(draft, signal);
  await run(t);
  expect(t.log).toContain("Stopped during review on OpenCode / reviewer.");
  expect(agents.state.catalogs.map((c) => c.models.length)).toEqual([1, 0]);
  expect(t.output).toBe("");
});
const stages = [
  "plan",
  "work",
  "work",
  "work",
  "combine",
  "review",
  "repair",
  "review",
];
it.each([
  { after: 0, condition: "low memory" },
  { after: 1, condition: "disabled" },
  { after: 2, condition: "draining" },
  { after: 3, condition: "disabled" },
  { after: 4, condition: "low memory" },
  { after: 5, condition: "disabled" },
  { after: 6, condition: "draining" },
  { after: 7, condition: "low memory" },
] as const)(
  "blocks the next managed call on $condition after $after replies",
  async ({ after, condition }) => {
    core.run("INSERT INTO settings VALUES('singleWorker','1')");
    const task = await agents.preview(draft, signal);
    function restrictDevice() {
      if (condition === "low memory")
        freeMB = core.devices.local.policy.reserveMB;
      else core.devices.configure(core.devices.localId, { state: condition });
    }
    if (after === 0) restrictDevice();
    respond = (input) => {
      if (sent.length === after) restrictDevice();
      return normal(input);
    };
    await run(task);
    expect(task.status).toBe("failed");
    expect(sent.map((call) => call.stage)).toEqual(stages.slice(0, after));
    expect(task.coordination?.calls.at(-1)).toMatchObject({
      stage: stages[after],
      status: "failed",
    });
    expect(core.devices.view().active).toBe(0);
  },
);
it.each([1, 2])(
  "routes dependencies, reviews and repairs with %i workers",
  async (limit) => {
    if (limit === 1)
      core.run("INSERT INTO settings VALUES('singleWorker','1')");
    const task = await agents.preview(draft, signal);
    await run(task);
    expect(task).toMatchObject({
      status: "completed",
      output: "fixed",
      tokens: 80,
      coordination: { repairs: 1, verdict: "accepted" },
    });
    expect(peak).toBe(limit);
    expect(closed).toBe(8);
    expect(sent.map((s) => s.stage)).toEqual(stages);
    expect(core.devices.view().active).toBe(0);
    expect(sent[2].provider).toBe("OpenCode");
    expect(sent[3].prerequisites).toEqual([
      { id: "Design", result: "Result for Choose an algorithm" },
    ]);
    expect(sent[6].feedback).toBe("Resolve rounding\nCheck precision");
    expect(JSON.stringify(agents.state.history)).not.toMatch(
      /rounding|calculation|algorithm|first draft/,
    );
    await expect(run(task)).rejects.toThrow("Review");
  },
);
it.each([
  "cycle",
  "unknown",
  "duplicate",
  "instruction",
  "secret",
  "malformed",
])("rejects %s before workers start", async (scenario) => {
  const item = jobs[0];
  respond = () =>
    scenario === "secret"
      ? "password=hidden"
      : scenario === "malformed"
        ? "bad"
        : JSON.stringify({
            tasks:
              scenario === "duplicate"
                ? [item, item]
                : scenario === "instruction"
                  ? [{ ...item, tool: "write" }]
                  : [
                      {
                        ...item,
                        needs: [scenario === "unknown" ? "Missing" : item.id],
                      },
                    ],
          });
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(task.status).toBe("failed");
  expect(sent).toHaveLength(1);
});
it.each([
  '{"approved":true,"feedback":"Missing export for decrement"}',
  '{"defects":[],"feedback":"Missing export for decrement"}',
  '{"approved":true,"defects":["Missing export for decrement"]}',
  "{}",
  '{"defects":[" "]}',
  '{"defects":["a","b","c","d"]}',
  '{"defects":null}',
  "Looks good",
])("withholds the answer after an invalid review %s", async (reply) => {
  respond = (input) => (input.stage === "review" ? reply : normal(input));
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(task).toMatchObject({
    status: "failed",
    output: "",
    coordination: { verdict: "pending", repairs: 0 },
  });
  expect(sent.filter((c) => c.stage === "review")).toHaveLength(1);
  expect(sent.at(-1)?.stage).toBe("review");
});
it("caps repairs, withholds an unaccepted answer and never retries a failed transport", async () => {
  respond = (i) =>
    i.stage === "review"
      ? JSON.stringify({ defects: ["Needs work"] })
      : normal(i);
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(task.status).toBe("failed");
  expect(task.output).toBe("");
  expect(task.coordination?.repairs).toBe(2);
  expect(sent.filter((i) => i.stage === "review")).toHaveLength(3);
  respond = () => {
    throw Error("Connection closed");
  };
  await run(await agents.preview(draft, signal));
  expect(sent).toHaveLength(11);
});
it.each([
  "Observe",
  "Supervised",
  "remote",
  "account",
  "blocked",
  "team",
  "changed",
])("prevents an unauthorized %s run", async (mode) => {
  const task = await agents.preview(draft, signal);
  if (mode === "Observe" || mode === "Supervised") core.authority.setMode(mode);
  if (mode === "remote") catalogs[1].endpoint = "https://example.invalid/v1";
  if (mode === "account") catalogs[1].cliAccount = true;
  if (mode === "blocked") core.authority.block("local", "model", peer.provider);
  if (mode === "team") core.authority.block("local", "team");
  expect(
    request.safeParse({
      id: randomUUID(),
      op: "agentDispatch",
      args: { id: task.id, project: null, digest: task.digest, partner: peer },
    }).success,
  ).toBe(false);
  await expect(
    agents.dispatch(
      task.id,
      mode === "changed" ? "0".repeat(64) : task.digest,
      signal,
      undefined,
      peer,
    ),
  ).rejects.toThrow();
  expect(sent).toHaveLength(0);
});
it("gives the next ready assignment to the free model while the lead is busy", async () => {
  const tasks = [
    { ...jobs[0], text: "Slow design" },
    { ...jobs[1], text: "Check examples", role: "reasoning" },
    { ...jobs[2], needs: ["Edge"] },
  ];
  respond = (input) => {
    if (input.stage === "plan") return JSON.stringify({ tasks });
    if (input.assignment === "Slow design") return "hold";
    return normal(input);
  };
  const task = await agents.preview(draft, signal);
  await agents.dispatch(task.id, task.digest, signal, undefined, peer);
  try {
    await vi.waitFor(() => expect(sent).toHaveLength(4));
    expect(sent.slice(1).map((call) => call.provider)).toEqual([
      "Codex",
      "OpenCode",
      "OpenCode",
    ]);
    expect(sent[3].prerequisites).toEqual([
      { id: "Edge", result: "Result for Check examples" },
    ]);
    expect(task.coordination?.steps.map((s) => s.model)).toEqual([
      lead,
      peer,
      peer,
    ]);
    expect(task.coordination?.steps[0].status).toBe("running");
    expect(peak).toBe(2);
  } finally {
    agents.cancel(task.id);
  }
  await vi.waitFor(() => expect(active).toBe(0));
  expect(sent.some((call) => call.stage === "combine")).toBe(false);
});

it("keeps the role match when the operator limits teams to one worker", async () => {
  core.run("INSERT INTO settings VALUES('singleWorker','1')");
  respond = (input) =>
    input.stage === "plan"
      ? JSON.stringify({
          tasks: jobs.map((job) => ({ ...job, role: "reasoning" })),
        })
      : normal(input);
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(peak).toBe(1);
  expect(task.coordination?.steps.map((s) => s.model)).toEqual([
    lead,
    lead,
    lead,
  ]);
  expect(task.coordination?.calls.at(-1)?.model).toEqual(peer);
});

it.each([
  "unavailable",
  "interrupted",
  "policy",
  "quota",
  "credentials",
] as const)(
  "only moves an unavailable assignment to the other approved model (%s)",
  async (kind) => {
    core.run("INSERT INTO settings VALUES('singleWorker','1')");
    respond = (input) => {
      if (input.stage === "plan") return JSON.stringify({ tasks: [jobs[1]] });
      if (input.stage === "work" && sent.length === 2)
        throw new ModelError(kind);
      return normal(input);
    };
    const task = await agents.preview(draft, signal);
    await run(task);
    const moved = kind === "unavailable";
    expect(sent.filter((c) => c.stage === "plan")).toHaveLength(1);
    expect(
      sent.filter((c) => c.stage === "work").map((c) => c.provider),
    ).toEqual(moved ? ["OpenCode", "Codex"] : ["OpenCode"]);
    expect(task.status).toBe(moved ? "completed" : "failed");
    expect(task.coordination?.calls[1].status).toBe("failed");
    if (moved) {
      expect(task.coordination?.steps[0].model).toEqual(lead);
      expect(task.coordination?.calls.at(-1)?.model).toEqual(peer);
    }
  },
);

it("stops after one reassignment and reports the last failed model", async () => {
  respond = (input) => {
    if (input.stage === "plan") return JSON.stringify({ tasks: [jobs[1]] });
    if (input.stage === "work") throw new ModelError("unavailable");
    return normal(input);
  };
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(sent.map((c) => c.stage)).toEqual(["plan", "work", "work"]);
  expect(task.log).toContain("Stopped during work on Codex / writer.");
  expect(task.output).toBe("");
});

it("does not launch a queued assignment after another worker fails", async () => {
  respond = (input) => {
    if (input.stage === "plan")
      return JSON.stringify({
        tasks: jobs.map((job) => ({ ...job, needs: [] })),
      });
    if (input.assignment === jobs[0].text) throw new ModelError("policy");
    return normal(input);
  };
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(task.status).toBe("failed");
  expect(sent.some((call) => call.assignment === jobs[2].text)).toBe(false);
  expect(active).toBe(0);
});

it("cancels both active workers and recovers the interrupted receipt without replay", async () => {
  respond = (i) => (i.stage === "work" ? "hold" : normal(i));
  const task = await agents.preview(draft, signal);
  await agents.dispatch(task.id, task.digest, signal, undefined, peer);
  await vi.waitFor(() => expect(active).toBe(2));
  expect(core.devices.view().active).toBe(2);
  const running = core.rows("SELECT payload FROM model_receipts")[0].payload;
  const another = await agents.preview(draft, signal);
  await expect(
    agents.dispatch(another.id, another.digest, signal),
  ).rejects.toThrow("Worker limit");
  agents.cancel(task.id);
  await vi.waitFor(() => expect(active).toBe(0));
  await vi.waitFor(() => expect(core.devices.view().active).toBe(0));
  expect(closed).toBe(3);
  expect(task.status).toBe("cancelled");
  core.run("UPDATE model_receipts SET payload=?", running);
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, catalogs.map(adapter));
  expect(agents.state.history[0]).toMatchObject({
    failure: "interrupted",
    coordination: { verdict: "pending" },
  });
  expect(agents.state.tasks).toHaveLength(0);
  expect(sent).toHaveLength(3);
});
it("stops after permission revocation and withholds dependent work", async () => {
  respond = (i) => {
    if (i.stage === "plan")
      core.authority.block("local", "context", "OpenCode");
    return normal(i);
  };
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(task.status).toBe("failed");
  expect(sent).toHaveLength(1);
});
it("blocks release on loss of the running record", async () => {
  core.run(
    "CREATE TRIGGER deny_team BEFORE UPDATE ON model_receipts BEGIN SELECT RAISE(ABORT,'blocked'); END",
  );
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(task.failure).toBe("interrupted");
  expect(sent).toHaveLength(0);
});
it.each(["exhausted", "revoked", "file changed", "second repair accepted"])(
  "protects a checked edit after reviewer rejection (%s)",
  async (scenario) => {
    const root = join(home, "project");
    const file = join(root, "counter.js");
    mkdirSync(root);
    const original = "export const increment = x => x - 1;";
    const userEdit = "export const increment = x => 1 + x;";
    const first = "export const increment = x => x + 1;";
    const corrected = first + "\nexport const decrement = x => x - 1;";
    writeFileSync(file, original);
    const project = (await core.handle({ op: "pick", args: {} }, root))
      .project!;
    const task = await agents.preview(
      {
        ...draft,
        project,
        file: "edit",
        check: { name: "increment", cases: [{ args: [7741], expected: 7742 }] },
      },
      signal,
      undefined,
      { project, file, expires: Date.now() + 60000 },
    );
    let reviews = 0;
    respond = (input) => {
      if (input.stage === "combine") return JSON.stringify({ content: first });
      if (input.stage === "repair")
        return JSON.stringify({ content: reviews === 2 ? corrected : first });
      if (input.stage !== "review") return normal(input);
      reviews++;
      if (scenario === "file changed") writeFileSync(file, userEdit);
      if (scenario === "revoked")
        core.authority.block(project, "team", peer.provider);
      const approved =
        scenario === "second repair accepted" && input.answer === corrected;
      return JSON.stringify({
        defects: approved ? [] : ["Check decrement version " + reviews],
      });
    };
    await run(task);
    const interrupted = scenario === "file changed" || scenario === "revoked";
    expect(readFileSync(file, "utf8")).toBe(
      scenario === "file changed" ? userEdit : original,
    );
    expect(
      sent.filter((c) => c.stage === "review").map((c) => c.answer),
    ).toEqual(interrupted ? [first] : [first, first, corrected]);
    expect(
      sent
        .filter((c) => c.stage === "repair")
        .map((c) => [c.provider, c.feedback]),
    ).toEqual(
      interrupted
        ? []
        : [
            [lead.provider, "Check decrement version 1"],
            [lead.provider, "Check decrement version 2"],
          ],
    );
    for (const call of sent.filter((c) => c.stage === "review")) {
      expect(call).not.toHaveProperty("contributions");
      expect(call).not.toHaveProperty("source");
      expect(call).toMatchObject({
        originalBeforeEdit: { text: original },
        instructions: expect.stringContaining('from "answer"'),
      });
      expect(Object.keys(call).indexOf("answer")).toBeGreaterThan(
        Object.keys(call).indexOf("originalBeforeEdit"),
      );
    }
    expect(JSON.stringify(sent)).not.toMatch(/7741|7742/);
    expect(JSON.stringify(agents.state.history)).not.toMatch(
      /increment|decrement|7741\)|Both exports/,
    );
    if (scenario === "second repair accepted") {
      expect(task).toMatchObject({
        status: "completed",
        output: corrected,
        coordination: { repairs: 2, verdict: "accepted" },
        edit: { state: "checked", results: ["passed"] },
      });
      return;
    }
    expect(task).toMatchObject({ status: "failed", output: "" });
    expect(task.edit?.digest).toBeUndefined();
    expect(task.edit?.diff).toBeUndefined();
    await expect(agents.publish(task.id, task.digest, signal)).rejects.toThrow(
      "No pending draft",
    );
    expect(readFileSync(file, "utf8")).toBe(
      scenario === "file changed" ? userEdit : original,
    );
  },
);
it("gives only the peer the parsed inventory, then clears it when the missing export returns", async () => {
  const root = join(home, "project"),
    file = join(root, "clock.mjs");
  mkdirSync(root);
  const original = "export const advance=x=>x-1;";
  const partial = "export const advance=x=>x+1;";
  const fixed = partial + "\nexport const rewind=x=>x-1;";
  writeFileSync(file, original);
  const project = (await core.handle({ op: "pick", args: {} }, root)).project!;
  respond = (i) =>
    i.stage === "combine"
      ? JSON.stringify({ content: partial })
      : i.stage === "repair"
        ? JSON.stringify({ content: fixed })
        : i.stage === "review"
          ? JSON.stringify({
              defects: i.answer === partial ? ["Missing rewind"] : [],
            })
          : normal(i);
  const task = await agents.preview(
    {
      ...draft,
      project,
      file: "edit",
      goal: "Export function advance(x) and function rewind(x).",
      check: { name: "advance", cases: [{ args: [7741], expected: 7742 }] },
    },
    signal,
    undefined,
    { project, file, expires: Date.now() + 60000 },
  );
  await run(task);
  expect(task.coordination?.verdict).toBe("accepted");
  expect(sent.filter((i) => i.exportsInAnswer)).toEqual([
    expect.objectContaining({
      provider: peer.provider,
      stage: "review",
      exportsInAnswer: { present: ["advance"], absent: ["rewind"] },
      answer: partial,
    }),
  ]);
  expect(sent.filter((i) => i.stage === "review").map((i) => i.answer)).toEqual(
    [partial, fixed],
  );
  expect(JSON.stringify(sent)).not.toMatch(/7741|7742/);
  expect(readFileSync(file, "utf8")).toBe(original);
});

it("repairs a missing second export before review without sharing private cases", async () => {
  const root = join(home, "project"),
    file = join(root, "counter.js");
  mkdirSync(root);
  const partial = "export const increment=x=>x+1;";
  const fixed = partial + "\nexport const decrement=x=>x-1;";
  writeFileSync(file, partial);
  const project = (await core.handle({ op: "pick", args: {} }, root)).project!;
  respond = (i) =>
    i.stage === "combine"
      ? JSON.stringify({ content: partial })
      : i.stage === "repair"
        ? JSON.stringify({ content: fixed })
        : i.stage === "review"
          ? JSON.stringify({ defects: [] })
          : normal(i);
  const task = await agents.preview(
    {
      ...draft,
      project,
      file: "edit",
      check: {
        name: "increment",
        cases: [
          { args: [7741], expected: 7742 },
          { name: "decrement", args: [8326], expected: 8325 },
        ],
      },
    },
    signal,
    undefined,
    { project, file, expires: Date.now() + 60000 },
  );
  await run(task);
  expect(sent.filter((i) => i.stage === "review").map((i) => i.answer)).toEqual(
    [fixed],
  );
  expect(task.coordination?.repairs).toBe(1);
  expect(task.edit?.results).toEqual(["passed", "passed"]);
  expect(JSON.stringify(sent)).not.toMatch(/7741|7742|8326|8325/);
  expect(readFileSync(file, "utf8")).toBe(partial);
});

it.each(["raw", "fenced", "prose", "multiple"] as const)(
  "checks a %s edit before review and separate apply and undo",
  async (kind) => {
    const root = join(home, "project"),
      file = join(root, "count.js");
    mkdirSync(root);
    const original = "export const count = x => x;";
    const fixed = "export const count = x => x+1;";
    const block = "```javascript\n" + fixed + "\n```";
    const content = {
      raw: fixed,
      fenced: block,
      prose: "Use this\n" + block,
      multiple: block + "\n" + block,
    }[kind];
    writeFileSync(file, original);
    const project = (await core.handle({ op: "pick", args: {} }, root))
      .project!;
    respond = (i) =>
      i.stage === "combine"
        ? JSON.stringify({ content: "export const count = x => x-1;" })
        : i.stage === "repair"
          ? JSON.stringify({ content })
          : i.stage === "review"
            ? JSON.stringify({ defects: [] })
            : normal(i);
    const task = await agents.preview(
      {
        ...draft,
        project,
        file: "edit",
        check: { name: "count", cases: [{ args: [7741], expected: 7742 }] },
      },
      signal,
      undefined,
      { project, file, expires: Date.now() + 60000 },
    );
    await run(task);
    if (kind === "multiple" || kind === "prose") {
      expect(task.status).toBe("failed");
      expect(task.output).toBe("");
      expect(sent.some((i) => i.stage === "review")).toBe(false);
      expect(readFileSync(file, "utf8")).toBe(original);
      return;
    }
    expect(sent.find((i) => i.stage === "review")?.answer).toBe(fixed);
    expect(task.edit).toMatchObject({ state: "checked", results: ["passed"] });
    expect(task.coordination?.repairs).toBe(1);
    expect(JSON.stringify(sent)).not.toMatch(/7741|7742/);
    expect(readFileSync(file, "utf8")).toBe(original);
    await agents.publish(task.id, task.edit!.digest!, signal);
    expect(readFileSync(file, "utf8")).toBe(fixed);
    await agents.publish(task.id, task.edit!.digest!, signal);
    expect(readFileSync(file, "utf8")).toBe(original);
  },
);

it.each([
  "sent",
  "changed",
  "dismissed",
  "revoked",
  "wrong model",
  "remote",
  "forged",
  "failed",
])(
  "limits the inspection handoff to the approved summary and path (%s)",
  async (scenario) => {
    catalogs[0].cli = "codex";
    catalogs[1].cli = "opencode";
    if (scenario === "remote")
      catalogs[0].endpoint = "https://example.invalid/v1";
    agents = new Delegation(core, catalogs.map(adapter));
    const root = join(home, "demo");
    mkdirSync(join(root, "src"), { recursive: true });
    const file = join(root, "src", "counter.js");
    const source = "export const increment = x => x - 1; // SOURCE_ONLY";
    writeFileSync(file, source);
    const project = (await core.handle({ op: "pick", args: {} }, root))
      .project!;
    const inspect = {
      ...draft,
      project,
      file: "inspect" as const,
      preferred: peer,
    };
    const review = { project, file, expires: Date.now() + 60000 };
    await expect(agents.preview(inspect, signal)).rejects.toThrow();
    const first = await agents.preview(inspect, signal, undefined, review);
    expect(first.inspection).toBe("src/counter.js");
    expect(first.edit).toBeUndefined();
    expect(JSON.parse(first.wire!).source.text).toBe(source);
    respond = () => "Increment subtracts. RESPONSE_ONLY";
    const summary = "Increment should add one.";
    const handoff = { ...draft, project, goal: summary, handoffFrom: first.id };
    await expect(agents.preview(handoff, signal)).rejects.toThrow();
    await expect(
      agents.dispatch(first.id, first.digest, signal, undefined, lead),
    ).rejects.toThrow();
    const send = async (task: Task) => {
      await agents.dispatch(task.id, task.digest, signal);
      await vi.waitFor(() => expect(task.status).not.toBe("running"));
      delegation.parse(agents.state);
      await expect(
        agents.publish(task.id, task.digest, signal),
      ).rejects.toThrow("No pending draft");
    };
    await send(first);
    expect(first.status).toBe("completed");
    if (
      scenario === "wrong model" ||
      scenario === "remote" ||
      scenario === "forged"
    ) {
      if (scenario === "wrong model")
        handoff.preferred = { ...lead, id: "absent" };
      if (scenario === "forged") handoff.handoffFrom = randomUUID();
      await expect(agents.preview(handoff, signal)).rejects.toThrow();
      expect(sent).toHaveLength(1);
      return;
    }
    for (const extra of [
      { file: "review" },
      { teamOnly: true },
      { preferred: peer },
      { paths: ["../other.js"] },
    ])
      await expect(
        agents.preview({ ...handoff, ...extra } as typeof handoff, signal),
      ).rejects.toThrow();
    const next = await agents.preview(handoff, signal);
    const expected = JSON.stringify({ summary, paths: ["src/counter.js"] });
    expect(next.wire).toBe(expected);
    expect(next.handoff).toEqual({ from: first.id, packet: expected });
    await expect(
      agents.dispatch(next.id, next.digest, signal, undefined, peer),
    ).rejects.toThrow();
    await expect(
      agents.dispatch(next.id, first.digest, signal),
    ).rejects.toThrow();
    if (scenario === "changed") writeFileSync(file, source + " // changed");
    if (scenario === "dismissed") agents.cancel(first.id);
    if (scenario === "revoked")
      core.authority.block(project, "context", "Codex");
    if (scenario === "sent" || scenario === "failed") {
      respond = () => {
        if (scenario === "failed") throw new ModelError("unavailable");
        return "Add one.";
      };
      await send(next);
      expect(next.status).toBe(scenario === "failed" ? "failed" : "completed");
      expect(sent[1]).toEqual({ provider: "Codex", ...JSON.parse(expected) });
      expect(agents.state.tasks).toHaveLength(2);
      expect(next.retryGoal).toBeUndefined();
      await expect(
        agents.dispatch(next.id, next.digest, signal),
      ).rejects.toThrow();
    } else {
      await expect(send(next)).rejects.toThrow();
      expect(sent).toHaveLength(1);
    }
    expect(readFileSync(file, "utf8")).toBe(
      scenario === "changed" ? source + " // changed" : source,
    );
    expect(JSON.stringify(agents.state.history)).not.toMatch(
      /SOURCE_ONLY|RESPONSE_ONLY|Increment|counter\.js/,
    );
  },
);

it("holds the reviewed plan, pins queued work to an approved worker and resumes within the new limit", async () => {
  const task = await agents.preview(draft, signal);
  await agents.dispatch(
    task.id,
    task.digest,
    signal,
    undefined,
    peer,
    undefined,
    { manual: true, limit: 2, preference: "balanced" },
  );
  await vi.waitFor(() => expect(task.coordination?.queue?.paused).toBe(true));
  expect(sent.map((c) => c.stage)).toEqual(["plan"]);
  agents.controlQueue(task.id, { step: "Design", worker: "reviewer" });
  agents.controlQueue(task.id, { limit: 1 });
  agents.controlQueue(task.id, "resume");
  expect(() =>
    agents.controlQueue(task.id, { step: "Edge", worker: "coder" }),
  ).toThrow();
  await vi.waitFor(() => expect(task.status).toBe("completed"));
  expect(sent[1].provider).toBe("OpenCode");
  expect(peak).toBe(1);
  expect(() => agents.controlQueue(task.id, "resume")).toThrow();
  expect(task.coordination?.queue).toBeUndefined();
  expect(task.coordination?.calls[0]).not.toHaveProperty("assignment");
  expect(task.coordination?.calls[0]).not.toHaveProperty("needs");
  expect(agents.state.history[0].coordination?.calls).toStrictEqual(
    task.coordination?.calls,
  );
  delegation.parse(agents.state);
});

it("stops a held queue without sending any assignments", async () => {
  const task = await agents.preview(draft, signal);
  await agents.dispatch(
    task.id,
    task.digest,
    signal,
    undefined,
    peer,
    undefined,
    { manual: true, limit: 2, preference: "balanced" },
  );
  await vi.waitFor(() => expect(task.coordination?.queue?.paused).toBe(true));
  agents.cancel(task.id);
  await vi.waitFor(() => expect(task.coordination?.queue).toBeUndefined());
  expect(task.status).toBe("cancelled");
  expect(sent).toHaveLength(1);
});

it("keeps independent slots for the same local model", async () => {
  const task = await agents.preview(draft, signal);
  await agents.dispatch(task.id, task.digest, signal, undefined, lead);
  await vi.waitFor(() => expect(task.status).toBe("completed"));
  expect(peak).toBe(2);
  expect(task.coordination?.steps.slice(0, 2).map((s) => s.slot)).toEqual([
    "coder",
    "reviewer",
  ]);
});
it("runs serially when available memory drops", async () => {
  vi.mocked(ResourceGovernor.prototype.sample).mockReturnValue({
    totalMemoryMB: 8192,
    availableMemoryMB: 1200,
    cpuCount: 8,
    loadPerCore: 0.2,
  });
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(task.status).toBe("completed");
  expect(peak).toBe(1);
});
it("stops a blocked sibling and attributes the first failure to its provider", async () => {
  respond = (i) => {
    if (i.assignment === jobs[0].text) throw new ModelError("quota");
    if (i.assignment === jobs[1].text) return "hold";
    return normal(i);
  };
  const task = await agents.preview(draft, signal);
  await run(task);
  expect(task.failure).toBe("quota");
  expect(agents.state.catalogs.map((c) => c.status)).toEqual([
    "quota",
    "ready",
  ]);
  expect(active).toBe(0);
});
