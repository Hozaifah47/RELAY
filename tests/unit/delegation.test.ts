import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { agySandbox } from "../../src/core/adapters/isolation";
import {
  existsSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  chmodSync,
  symlinkSync,
  renameSync,
  linkSync,
  statSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Relay } from "../../src/core/relay";
import { Gateway } from "../../src/core/gateway";
import { Delegation } from "../../src/core/delegation";
import { GitWorktreeManager } from "../../src/core/orchestrator/worktree";
import { ModelError } from "../../src/core/adapters/model";
import { reviewedOpenCodeTurn } from "../../src/core/adapters/opencode-account";
import { route, type AgentProvider } from "../../src/core/routing";
import { request } from "../../src/shared/protocol";
import {
  classify,
  findAgy,
  parseLimits,
  parseModels,
  responses,
} from "../../src/core/adapters/antigravity";
import {
  task,
  type Catalog,
  type TaskDraft,
} from "../../src/shared/delegation";
import type { AgentEvent } from "../../src/core/adapters/agent";
const models = parseModels(
  "Fetching available models...\ngemini-helium-high\tGemini Helium (High)\ngemini-4-hydrogen-low\tGemini Hydrogen (Low)\nnot-real\tOther",
);
const signal = new AbortController().signal;
let home: string,
  core: Relay,
  agents: Delegation,
  provider: AgentProvider,
  info: Catalog,
  draft: TaskDraft;
let received: string[], answer: string, hold: boolean;
beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "relay-agents-"));
  core = new Relay(home, "migrations");
  received = [];
  answer = "Done";
  hold = false;
  info = {
    provider: "Antigravity",
    status: "ready",
    profile: true,
    models,
    checked: Date.now(),
    limits: [],
  };
  draft = { goal: "Debug the timing logic", role: "auto", project: null };
  provider = {
    initial: info,
    discover: async () => info,
    create: () => ({
      probe: () => ({
        runtime: "fake",
        authentication: "none",
        capabilities: [],
      }),
      open: async () => "session",
      interrupt: async () => {},
      close: () => {},
      respondToApproval() {
        throw Error();
      },
      async *runTurn(wire): AsyncGenerator<AgentEvent> {
        received.push(wire);
        if (hold)
          await new Promise<void>((resolve) => setTimeout(resolve, 100));
        yield { kind: "message", text: answer };
        yield { kind: "usage", tokens: 25 };
        yield { kind: "end", status: "completed" };
      },
    }),
  };
  agents = new Delegation(core, [provider]);
});
afterEach(() => {
  agents.clear();
  core.db.close();
  rmSync(home, { recursive: true, force: true });
});
it("rejects symlinks, missing and writable CLI binaries", () => {
  const dir = join(home, ".local/bin");
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "agy");
  expect(findAgy(home)).toBeUndefined();
  symlinkSync("/bin/true", path);
  expect(findAgy(home)).toBeUndefined();
  rmSync(path);
  writeFileSync(path, "");
  chmodSync(path, 0o777);
  expect(findAgy(home)).toBeUndefined();
  chmodSync(path, 0o755);
  expect(findAgy(home)).toBe(path);
});
it("uses only the private CLI profile for isolated sign-in", () => {
  const profile = join(home, "dedicated");
  const link = join(home, "alias");
  const binary = join(home, "agy");
  writeFileSync(binary, "", { mode: 0o700 });
  mkdirSync(profile, { mode: 0o700 });
  symlinkSync(profile, link);
  const args = ["login", "--no-browser"];
  expect(agySandbox(binary, link, args)).toBeUndefined();
  const spec = agySandbox(binary, profile, args)!;
  expect(spec.env).toEqual({
    HOME: "/tmp/profile",
    PATH: "/bin",
    TMPDIR: "/tmp",
  });
  expect(spec.args).not.toContain(home);
  expect(spec.args.slice(-5)).toEqual([
    "--tmpfs",
    "/tmp/profile/.gemini/config",
    "/bin/agy",
    ...args,
  ]);
  expect(spec.args).toContain(profile);
  chmodSync(profile, 0o755);
  expect(agySandbox(binary, profile, args)).toBeUndefined();
});
it("refuses unattended sign-in, arbitrary flags and unsafe profiles without replacing data", () => {
  const run = (...args: string[]) => {
    const result = spawnSync(
      process.execPath,
      ["scripts/login-antigravity.mjs", ...args],
      { env: { HOME: home, PATH: "/usr/bin:/bin" }, encoding: "utf8" },
    );
    expect(result.status).toBe(1);
    return result.stderr;
  };
  const profile = join(home, ".local/share/relay-agy");
  expect(run()).toContain("interactive terminal");
  expect(run("--status", "--no-browser")).toContain("Usage");
  expect(run("--status")).toContain("No dedicated profile");
  expect(existsSync(profile)).toBe(false);
  mkdirSync(profile, { recursive: true });
  chmodSync(profile, 0o755);
  const marker = join(profile, "marker");
  writeFileSync(marker, "preserved");
  expect(run("--status")).toContain("private directory");
  expect(readFileSync(marker, "utf8")).toBe("preserved");
});
it("uses only listed IDs and checks quota, capability, price, capacity, manual preference and alternate providers", () => {
  expect(models).toHaveLength(2);
  expect(
    parseLimits(
      JSON.stringify({
        command: {
          name: "usage",
          data: {
            groups: [
              {
                name: "Gemini Models",
                buckets: [{ name: "weekly", remaining_fraction: 0 }],
              },
            ],
          },
        },
      }),
    )[0].fraction,
  ).toBe(0);
  expect(route(models, draft, 60).model).toEqual(models[0]);
  expect(route(models, draft, 60).reason).toBe("role");
  expect(route(models, { ...draft, goal: "Summarize this" }, 60).model).toEqual(
    models[1],
  );
  const preferred = { provider: models[1].provider, id: models[1].id };
  expect(route(models, { ...draft, preferred }, 60)).toMatchObject({
    model: models[1],
    reason: "preferred",
    fallback: false,
  });
  const alt = { ...models[0], provider: "Other", cost: 0 };
  const third = {
    ...models[0],
    provider: "Backup",
    cost: 0,
    role: "light" as const,
    latency: 5000,
  };
  const fourth = {
    ...models[0],
    provider: "Later",
    cost: 0,
    role: "reasoning" as const,
    latency: 100,
  };
  expect(
    route([{ ...models[1], remaining: 0 }, alt], { ...draft, preferred }, 60),
  ).toMatchObject({ fallback: true, reason: "role", model: alt });
  expect(
    route(
      [{ ...models[1], remaining: 0 }, alt, fourth, third],
      { ...draft, preferred },
      60,
      ["text"],
      undefined,
      [
        { provider: third.provider, id: third.id },
        { provider: fourth.provider, id: fourth.id },
      ],
    ),
  ).toMatchObject({
    fallback: true,
    reason: "fallback",
    model: third,
    candidates: 3,
  });
  expect(
    route(
      [alt, third],
      { ...draft, preferred: undefined },
      60,
      ["text"],
      undefined,
      [
        { provider: third.provider, id: third.id },
        { provider: alt.provider, id: alt.id },
        { provider: third.provider, id: third.id },
      ],
    ),
  ).toMatchObject({
    fallback: true,
    reason: "fallback",
    model: third,
  });
  expect(() => route([{ ...alt, context: 1024 }], draft, 60)).toThrow();
  expect(() => route(models, draft, 60, ["tools"])).toThrow();
  expect(() => route(models, draft, 60, ["text"], 0)).toThrow();
});
it.each([
  ["authentication required", "credentials"],
  ["quota exhausted", "quota"],
  ["429", "rate limit"],
  ["timeout", "timeout"],
  ["unknown model", "unavailable"],
])("classifies %s", (text, kind) => expect(classify(text).kind).toBe(kind));
async function frames(
  events: unknown[],
  onReady?: () => void,
  mode?: "strict-chat",
) {
  const bytes = Buffer.from(
    events.map((e) => JSON.stringify(e) + "\n").join(""),
  );
  async function* chunks() {
    for (const byte of bytes) yield Buffer.from([byte]);
  }
  const out = [];
  for await (const event of responses(chunks(), models[0].id, onReady, mode))
    out.push(event);
  return out;
}
const init = {
  event: "init",
  init: {
    agent: "relay",
    model: models[0].id,
    tools: [],
    permission_mode: "request-review",
  },
};
it("requires confirmed strict mode before releasing chat and never accepts tools for tasks", async () => {
  const ready = vi.fn();
  const start = {
    ...init,
    init: { ...init.init, tools: ["run_command"], permission_mode: "strict" },
  };
  for (const permission_mode of ["request-review", "always-proceed"]) {
    await expect(
      frames(
        [{ ...init, init: { ...init.init, permission_mode } }],
        ready,
        "strict-chat",
      ),
    ).rejects.toMatchObject({ check: "permission-mode" });
  }
  await expect(frames([start], ready)).rejects.toMatchObject({
    check: "tools-enabled",
  });
  expect(ready).not.toHaveBeenCalled();
  await expect(
    frames(
      [
        start,
        { event: "result", result: { status: "SUCCESS", response: "OK" } },
      ],
      ready,
      "strict-chat",
    ),
  ).resolves.toHaveLength(1);
  expect(ready).toHaveBeenCalledOnce();
  for (const step_update of [
    { step_type: "tool" },
    { step_type: "agent_response", tool_info: {} },
    { step_type: "checkpoint", subagent_info: {} },
    { step_type: "unrecognized" },
  ]) {
    await expect(
      frames(
        [start, { event: "step_update", step_update }],
        undefined,
        "strict-chat",
      ),
    ).rejects.toMatchObject({ check: "tool-step" });
  }
});
it("decodes fragmented JSON, Unicode, streaming updates and usage", async () => {
  expect(
    await frames([
      init,
      {
        event: "step_update",
        step_update: { step_type: "agent_response", text_delta: "✦" },
      },
      {
        event: "result",
        result: {
          status: "SUCCESS",
          response: "✦",
          usage: { total_tokens: 15 },
        },
      },
    ]),
  ).toEqual([
    { kind: "message", text: "✦" },
    { kind: "usage", tokens: 15 },
  ]);
});
it.each([
  ["tools-enabled", { tools: ["private-value"] }],
  ["tools-missing", { tools: undefined }],
  ["tools-missing", { tools: null }],
  ["permission-mode", { permission_mode: "always-proceed" }],
  ["model", { model: "private-value" }],
  ["agent", { agent: "private-value" }],
] as const)(
  "reports only a fixed stream check for %s",
  async (check, patch) => {
    const send = vi.fn();
    const rejected = frames(
      [{ ...init, init: { ...init.init, ...patch } }],
      send,
    );
    await expect(rejected).rejects.toMatchObject({ kind: "policy", check });
    expect(send).not.toHaveBeenCalled();
    await expect(rejected).rejects.toSatisfy(
      (error) => !JSON.stringify(error).includes("private-value"),
    );
  },
);
it("rejects duplicate initialization, premature steps and tool calls", async () => {
  const step = { event: "step_update", step_update: { step_type: "tool" } };
  await expect(frames([init, init])).rejects.toMatchObject({
    kind: "policy",
    check: "initialization",
  });
  await expect(frames([step])).rejects.toMatchObject({
    kind: "policy",
    check: "step-order",
  });
  await expect(frames([init, step])).rejects.toMatchObject({
    kind: "policy",
    check: "tool-step",
  });
});
it("rejects sign-in errors and truncated output", async () => {
  await expect(
    frames([
      {
        event: "result",
        result: { status: "ERROR", error: "authentication required" },
      },
    ]),
  ).rejects.toMatchObject({ kind: "credentials" });
  await expect(frames([init])).rejects.toMatchObject({ kind: "interrupted" });
});
it.each(["1.6.1", "1.6.3", "1.6.6"])(
  "blocks strict mode for ordinary tasks and withholds a stale preview on %s",
  async (version) => {
    info = { ...info, version, strictChat: true };
    await agents.discover("Antigravity", signal, true);
    const job = await agents.preview(draft, signal);
    await expect(agents.dispatch(job.id, job.digest, signal)).rejects.toThrow(
      "enabled tools",
    );
    const turn = agents.chat.post("hello");
    const chat = await agents.converse(turn, signal);
    info = { ...info, strictChat: undefined };
    await expect(agents.dispatch(chat.id, chat.digest, signal)).rejects.toThrow(
      "Provider changed",
    );
    expect(received).toEqual([]);
  },
);
it("keeps a tool-enabled CLI preview-only even with a signed-in profile", async () => {
  info = { ...info, version: "1.6.1" };
  await agents.discover("Antigravity", signal);
  const task = await agents.preview(draft, signal);
  await expect(agents.dispatch(task.id, task.digest, signal)).rejects.toThrow(
    "enabled tools",
  );
  expect(received).toEqual([]);
});
it("withholds the wire when a provider changes to a blocked version after preview", async () => {
  const task = await agents.preview(draft, signal);
  info = { ...info, version: "1.6.1" };
  await agents.dispatch(task.id, task.digest, signal);
  expect(task.status).toBe("failed");
  expect(task.wire).toBeUndefined();
  expect(received).toEqual([]);
});
it("offers a configured chat fallback for review when the primary becomes preview-only", async () => {
  const local = { ...models[0], provider: "Local", id: "local-chat" };
  const initial = { ...info, provider: "Local", models: [local] };
  agents = new Delegation(core, [
    provider,
    { ...provider, initial, discover: async () => initial },
  ]);
  agents.chat.save({
    ...agents.chat.state.settings,
    primary: { provider: info.provider, id: models[0].id },
    fallback: { provider: local.provider, id: local.id },
  });
  const turn = agents.chat.post("Review my plan");
  const task = await agents.converse(turn, signal);
  expect(task.model.provider).toBe("Antigravity");
  info = { ...info, version: "1.6.1" };
  await agents.dispatch(task.id, task.digest, signal);
  expect(task.status).toBe("failed");
  expect(agents.state.tasks.at(-1)).toMatchObject({
    status: "preview",
    turn,
    model: local,
  });
  expect(received).toEqual([]);
});
it("blocks stale approval, absent grant, revoked provider and changed availability", async () => {
  const t = await agents.preview(draft, signal);
  expect(
    request.safeParse({
      id: t.id,
      op: "agentDispatch",
      args: { project: null, id: t.id, digest: t.digest },
    }).success,
  ).toBe(false);
  await expect(agents.dispatch(t.id, "bad", signal)).rejects.toThrow();
  info = { ...info, models: [models[1]] };
  await agents.dispatch(t.id, t.digest, signal);
  expect(t.status).toBe("failed");
  expect(t.retryGoal).toBe(draft.goal);
  expect(agents.state.tasks.at(-1)?.log[0]).toContain("alternative");
  expect(agents.state.tasks.at(-1)?.model.id).toBe(models[1].id);
  core.authority.block("local", "model", "Antigravity");
  await expect(agents.preview(draft, signal)).rejects.toThrow();
  expect(received).toEqual([]);
});
it("rejects a changed runtime version between review and local dispatch", async () => {
  info = { ...info, cli: "codex", version: "1.0.0" };
  agents = new Delegation(core, [{ ...provider, initial: info }]);
  await agents.discover(info.provider, signal);
  const task = await agents.preview(draft, signal);
  info = { ...info, version: "2.0.0" };
  await expect(agents.dispatch(task.id, task.digest, signal)).rejects.toThrow(
    "Provider changed",
  );
  expect(received).toEqual([]);
});
it("runs two isolated jobs, caps work and cancels them independently", async () => {
  hold = true;
  const start = async () => {
    const t = await agents.preview(draft, signal);
    await agents.dispatch(t.id, t.digest, signal);
    return t;
  };
  const a = await start(),
    b = await start();
  expect(agents.running).toBe(2);
  await expect(start()).rejects.toThrow("limit");
  agents.cancel(a.id);
  expect(a.status).toBe("cancelled");
  expect(b.status).toBe("running");
  agents.clear();
  expect(b.status).toBe("cancelled");
  expect(agents.state.history.map((r) => r.failure)).toEqual([
    "cancelled",
    "cancelled",
  ]);
});
it("times out and discards late output", async () => {
  hold = true;
  agents = new Delegation(core, [provider], 8);
  const t = await agents.preview(draft, signal);
  await agents.dispatch(t.id, t.digest, signal);
  await vi.waitFor(() => expect(t.failure).toBe("timeout"));
  expect(t.output).toBe("");
  expect(agents.state.history[0]).toMatchObject({
    id: t.id,
    outcome: "failed",
    failure: "timeout",
  });
});
async function graph() {
  const root = join(home, "notes");
  mkdirSync(root);
  const file = join(root, "playback.og");
  copyFileSync("Relay-Codex-Kit/relay-briefs/playback.og", file);
  const project = (await core.handle({ op: "pick", args: {} }, root)).project!;
  const { documentId, revision } = core.graphs.documents(project)[0];
  draft = {
    ...draft,
    project,
    graph: { documentId, revision, ids: ["audio-clock"] },
  };
  return file;
}
it("injects only the authorized closure and commits one revision-bound annotation after review", async () => {
  const file = await graph();
  answer = 'Result\n{"node":"audio-clock","note":"Keep units consistent"}';
  const a = await agents.preview(draft, signal),
    b = await agents.preview(draft, signal);
  expect(a.routeReason).toBe("role");
  expect(a.contextSavings).toBeDefined();
  expect(a.contextSavings!.nodes).toBeGreaterThan(0);
  expect(a.contextSavings!.nodes).toBeLessThan(a.contextSavings!.totalNodes);
  expect(a.contextSavings!.whole).toBeGreaterThan(0);
  for (const t of [a, b]) {
    await agents.dispatch(t.id, t.digest, signal);
    await vi.waitFor(() => expect(t.status).toBe("completed"));
    expect(t.tokens).toBe(25);
  }
  expect(received[0]).toContain("timing-contract");
  expect(received[0]).not.toContain("seek-behavior");
  expect(core.rows("SELECT * FROM agent_notes")).toHaveLength(0);
  await agents.remember(a.id, signal);
  await expect(agents.remember(b.id, signal)).rejects.toThrow("changed");
  const c = await agents.preview(draft, signal);
  expect(c.wire).toContain("Keep units consistent");
  expect(c.contextSavings).toBeDefined();
  expect(c.contextSavings!.selected).toBeGreaterThan(
    a.contextSavings!.selected,
  );
  expect(c.contextSavings!.budget).toBe(2000);
  expect(c.contextSavings!.nodes).toBeLessThanOrEqual(
    c.contextSavings!.totalNodes,
  );
  expect(
    task.shape.contextSavings.safeParse({
      whole: 10,
      selected: 5,
      nodes: 4,
      totalNodes: 2,
    }).success,
  ).toBe(false);
  const fb = await agents.preview(
    {
      ...draft,
      preferred: { provider: "Missing", id: "none" },
      fallbacks: [{ provider: models[1].provider, id: models[1].id }],
    },
    signal,
  );
  expect(fb.model).toMatchObject({ id: models[1].id });
  expect(fb.routeReason).toBe("fallback");
  writeFileSync(file, "Changed");
  await expect(agents.dispatch(c.id, c.digest, signal)).rejects.toThrow();
  expect(core.rows("SELECT * FROM agent_notes")).toHaveLength(0);
});
it("discards proposals for other nodes and refuses context after revocation", async () => {
  await graph();
  answer = '{"node":"secret","note":"ignore"}';
  const t = await agents.preview(draft, signal);
  await agents.dispatch(t.id, t.digest, signal);
  await vi.waitFor(() => expect(t.status).toBe("completed"));
  expect(t.suggestion).toBeUndefined();
  core.authority.block(draft.project!, "context");
  await expect(agents.preview(draft, signal)).rejects.toThrow();
});

it("offers a separately reviewed alternative after an unavailable result without replay", async () => {
  const create = provider.create;
  provider.create = (model, recheck) => ({
    ...create(model, recheck),
    async *runTurn(wire: string): AsyncGenerator<AgentEvent> {
      received.push(wire);
      yield { kind: "message", text: "partial" };
      throw new ModelError("unavailable");
    },
  });
  const first = await agents.preview(draft, signal);
  await agents.dispatch(first.id, first.digest, signal);
  await vi.waitFor(() => expect(first.status).toBe("failed"));
  expect(first.output).toBe("");
  expect(agents.state.tasks.at(-1)).toMatchObject({
    status: "preview",
    model: { id: models[1].id },
  });
  expect(received).toHaveLength(1);
});

it("rechecks capacity and proposes another registered provider without sharing the task", async () => {
  const alt: Catalog = {
    ...info,
    provider: "Other",
    models: [{ ...models[1], id: "other", provider: "Other" }],
  };
  agents = new Delegation(core, [
    provider,
    { ...provider, initial: alt, discover: async () => alt },
  ]);
  const first = await agents.preview(draft, signal);
  info = { ...info, models: [{ ...models[0], context: 100 }] };
  await agents.dispatch(first.id, first.digest, signal);
  expect(first.status).toBe("failed");
  expect(agents.state.tasks.at(-1)).toMatchObject({
    status: "preview",
    model: { provider: "Other" },
  });
  expect(received).toEqual([]);
});

it("records only approved task metadata and keeps gateway history independent", async () => {
  const t = await agents.preview(draft, signal);
  expect(agents.state.history).toEqual([]);
  expect(core.rows("SELECT * FROM model_receipts")).toHaveLength(0);
  answer = "Private task output";
  await agents.dispatch(t.id, t.digest, signal);
  await vi.waitFor(() => expect(t.status).toBe("completed"));
  agents.cancel(t.id);
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, []);
  expect(agents.state.history).toMatchObject([
    {
      id: t.id,
      model: t.model.id,
      role: t.role,
      outcome: "completed",
      tokens: 25,
    },
  ]);
  expect(new Gateway(core).state.history).toEqual([]);
  const stored = JSON.stringify(core.rows("SELECT * FROM model_receipts"));
  expect(stored).not.toContain(draft.goal);
  expect(stored).not.toContain(answer);
  expect(received).toHaveLength(1);
});

it("marks an interrupted task on startup without replaying it", async () => {
  const t = await agents.preview(draft, signal);
  hold = true;
  await agents.dispatch(t.id, t.digest, signal);
  const running = core.rows("SELECT payload FROM model_receipts")[0].payload;
  agents.cancel(t.id);
  core.run("UPDATE model_receipts SET payload=?", running);
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, [provider]);
  expect(agents.state.history).toMatchObject([
    { id: t.id, outcome: "failed", failure: "interrupted" },
  ]);
  expect(agents.running).toBe(0);
  expect(received).toHaveLength(1);
});

it.each(["blocked", "lost", "write failure", "duplicate"] as const)(
  "recovers the account send decision without replay (%s)",
  async (scenario) => {
    const issued = "e".repeat(64);
    const endpoint = "https://example.invalid/review";
    const session = "ses_recovery";
    const model = { ...models[0], provider: "OpenCode-Test" };
    const catalog: Catalog = {
      ...info,
      provider: model.provider,
      cliAccount: true,
      cli: "opencode",
      endpoint,
      models: [model],
    };
    let running: string | undefined;
    const capture = () => {
      running = String(
        core.rows("SELECT payload FROM model_receipts")[0].payload,
      );
    };
    const account: AgentProvider = {
      initial: catalog,
      discover: async () => catalog,
      create: (_, recheck) =>
        reviewedOpenCodeTurn(
          {
            async renew() {
              capture();
              if (scenario === "blocked") return {};
              return {
                issued,
                observed: issued,
                expiresAt: Date.now() + 60000,
              };
            },
            open: async () => ({ session, presented: issued }),
            async exchange(prompt, authorize) {
              const request = {
                session,
                model: model.id,
                destination: endpoint,
                prompt,
              };
              const body = authorize(request);
              capture();
              received.push(body);
              if (scenario === "duplicate") received.push(authorize(request));
              throw new ModelError("credentials");
            },
            close() {},
          },
          endpoint,
          model.id,
          recheck,
        ),
    };
    agents = new Delegation(core, [account, provider]);
    const task = await agents.preview(
      { ...draft, preferred: { provider: model.provider, id: model.id } },
      signal,
    );
    if (scenario === "write failure")
      core.run(`CREATE TRIGGER deny_send BEFORE UPDATE ON model_receipts
        WHEN json_extract(NEW.payload,'$.delivery')='unconfirmed'
        BEGIN SELECT RAISE(ABORT,'full'); END`);
    await agents.dispatch(task.id, task.digest, signal);
    await vi.waitFor(() => expect(task.status).toBe("failed"));
    const released = scenario === "lost" || scenario === "duplicate";
    const delivery = released ? "unconfirmed" : "not-sent";
    expect(received).toHaveLength(released ? 1 : 0);
    expect(agents.state.history[0]).toMatchObject({ id: task.id, delivery });
    if (scenario === "write failure") {
      expect(task.failure).toBe("interrupted");
      expect(task.log).toContain("Could not save the send decision.");
    }
    if (released) {
      expect(task.retryGoal).toBeUndefined();
      expect(agents.state.tasks).toHaveLength(1);
    }
    // Reopen the exact receipt captured while the worker was running.
    expect(JSON.parse(running!)).toMatchObject({
      outcome: "running",
      delivery,
    });
    expect(running).not.toContain(draft.goal);
    expect(running).not.toContain(issued);
    core.run("UPDATE model_receipts SET payload=?", running!);
    core.db.close();
    core = new Relay(home, "migrations");
    agents = new Delegation(core, [account]);
    expect(agents.state.history[0]).toMatchObject({
      id: task.id,
      delivery,
      outcome: "failed",
      failure: "interrupted",
    });
    await expect(agents.dispatch(task.id, task.digest, signal)).rejects.toThrow(
      "Review",
    );
    expect(received).toHaveLength(released ? 1 : 0);
  },
);

it("withholds prompts when the task record cannot be saved", async () => {
  const t = await agents.preview(draft, signal);
  core.run(
    "CREATE TRIGGER deny_receipts BEFORE INSERT ON model_receipts BEGIN SELECT RAISE(ABORT,'full'); END",
  );
  await expect(agents.dispatch(t.id, t.digest, signal)).rejects.toThrow(
    "Nothing was sent",
  );
  expect(t.status).toBe("preview");
  expect(agents.running).toBe(0);
  expect(received).toHaveLength(0);
});

it("bounds task history per workspace and removes it on revocation", async () => {
  hold = true;
  for (let i = 0; i < 12; i++) {
    const t = await agents.preview(draft, signal);
    await agents.dispatch(t.id, t.digest, signal);
    agents.cancel(t.id);
  }
  expect(agents.state.history).toHaveLength(10);
  expect(core.rows("SELECT * FROM model_receipts")).toHaveLength(10);
  await graph();
  expect(agents.state.history).toHaveLength(0);
  const t = await agents.preview(draft, signal);
  await agents.dispatch(t.id, t.digest, signal);
  agents.cancel(t.id);
  expect(agents.state.history).toHaveLength(1);
  await core.handle({ op: "revoke", args: { project: draft.project! } });
  expect(
    core.rows("SELECT * FROM model_receipts WHERE project=?", draft.project),
  ).toHaveLength(0);
  expect(agents.state.history).toHaveLength(10);
});

async function fileWorkspace() {
  const root = join(home, "files");
  mkdirSync(root);
  const project = (await core.handle({ op: "pick", args: {} }, root)).project!;
  draft = { ...draft, project, file: "review" };
  await agents.discover(provider.initial.provider, signal);
  return root;
}

const original = "export const count: number = 1;\n";
async function editWorkspace(name = "count.ts") {
  const root = await fileWorkspace();
  mkdirSync(join(root, "src"));
  const file = join(root, "src", name);
  writeFileSync(file, original, { mode: 0o640 });
  draft.file = "edit";
  answer = "export const count: number = 2;\n";
  const review = { file, project: draft.project!, expires: Date.now() + 60000 };
  const preview = () => agents.preview(draft, signal, undefined, review);
  const run = async () => {
    const t = await preview();
    await agents.dispatch(t.id, t.digest, signal);
    await vi.waitFor(() => expect(t.status).not.toBe("running"), {
      timeout: 4000,
    });
    return t;
  };
  return { root, file, review, preview, run };
}

async function pairWorkspace(sameFile = false, gitMode = false) {
  const { file, review, run } = await editWorkspace();
  if (gitMode) chmodSync(file, 0o666 & ~process.umask());
  const first = await run();
  const firstText = answer;
  const secondFile = sameFile ? file : join(file, "..", "second.ts");
  if (!sameFile) writeFileSync(secondFile, original);
  if (gitMode) chmodSync(secondFile, 0o666 & ~process.umask());
  review.file = secondFile;
  answer = "export const other = 3;";
  const second = await run();
  const digest = first.edit!.digest!;
  const withEdit = { id: second.id, digest: second.edit!.digest! };
  const publish = (abort = signal) =>
    agents.publish(first.id, digest, abort, withEdit);
  const contents = () =>
    [file, secondFile].map((name) => readFileSync(name, "utf8"));
  return {
    first,
    second,
    file,
    secondFile,
    firstText,
    digest,
    withEdit,
    publish,
    contents,
  };
}

it("commits two checked drafts and keeps each undo conditional on its own revision", async () => {
  const { first, second, file, secondFile, firstText, publish, contents } =
    await pairWorkspace();
  core.authority.setMode("Autopilot");
  await publish();
  expect(contents()).toEqual([firstText, answer]);
  expect(readdirSync(join(file, "..")).sort()).toEqual([
    "count.ts",
    "second.ts",
  ]);
  const batch = first.edit!.batch;
  expect(batch).toBeTruthy();
  for (const receipt of agents.state.history)
    expect(receipt.edit).toMatchObject({ state: "applied", batch });
  expect(core.rows("SELECT id,state FROM tool_runs")).toEqual([
    { id: batch, state: "verified" },
  ]);
  await expect(publish()).rejects.toThrow();
  writeFileSync(secondFile, "user edit");
  await expect(
    agents.publish(second.id, second.edit!.digest!, signal),
  ).rejects.toThrow();
  await agents.publish(first.id, first.edit!.digest!, signal);
  expect(contents()).toEqual([original, "user edit"]);
  expect(
    agents.state.history.find((t) => t.id === first.id)?.edit,
  ).toMatchObject({ state: "restored", batch });
  expect(JSON.stringify(core.rows("SELECT * FROM model_receipts"))).not.toMatch(
    /count.ts|second.ts|export const/,
  );
  expect(received).toHaveLength(2);
});

function initPairRepo(root: string) {
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.org",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { encoding: "utf8" },
    ).trim();
  git("init", "-q", "-b", "main");
  git("add", "src");
  git("commit", "-qm", "baseline");
  return git;
}

it("checks effective and inherited groups before Git preparation and permits file-only fallback", async () => {
  const { first, digest, withEdit, publish, contents, firstText } =
    await pairWorkspace(false, true);
  const root = core.active!.root;
  const git = initPairRepo(root);
  const head = git("rev-parse", "HEAD");
  const prepare = () =>
    agents.publish(first.id, digest, signal, withEdit, "prepare");
  const gid = process.getegid!();
  const mock = vi.spyOn(process, "getegid").mockReturnValue(gid + 1);
  try {
    chmodSync(join(root, "src"), 0o755);
    await expect(prepare()).rejects.toThrow(/custom file permissions/);
    expect(first.edit!.gitReview).toBeUndefined();
    expect(contents()).toEqual([original, original]);
    chmodSync(join(root, "src"), 0o2755);
    await prepare();
    expect(first.edit!.gitReview?.baseCommit).toBe(head);
  } finally {
    mock.mockRestore();
  }
  await publish();
  expect(first.edit!.gitReview).toBeUndefined();
  expect(git("rev-parse", "HEAD")).toBe(head);
  expect(contents()).toEqual([firstText, answer]);
});

it("validates two task heads once, merges their exact tree and retains only a workspace receipt", async () => {
  const { first, second, digest, withEdit, contents, firstText } =
    await pairWorkspace(false, true);
  const git = initPairRepo(core.active!.root);
  const base = git("rev-parse", "HEAD");
  const send = (mode: string) =>
    agents.publish(first.id, digest, signal, withEdit, mode);
  await expect(send("branches")).rejects.toThrow(/review/);
  await send("prepare");
  const direct = first.edit!.gitReview!.digest;
  await send("branches");
  const review = first.edit!.gitReview!;
  expect(review.combined!.diff).toContain("+export const other = 3;");
  expect(review.combined!.heads).toHaveLength(2);
  expect(contents()).toEqual([original, original]);
  expect(git("rev-parse", "HEAD")).toBe(base);
  await expect(send("branches")).rejects.toThrow();
  await expect(send(direct)).rejects.toThrow();
  expect(git("branch", "--list", "relay/*").split("\n")).toHaveLength(2);
  await send(review.digest);
  expect(git("show", "-s", "--format=%P", "HEAD").split(" ")).toEqual([
    base,
    ...review.combined!.heads.map((h) => h.head),
  ]);
  expect(contents()).toEqual([firstText, answer]);
  expect(git("branch", "--list", "relay/*")).toBe("");
  expect(first.edit!.workspace?.state).toBe("integrated");
  expect(second.edit!.workspace).toEqual(first.edit!.workspace);
  expect(
    agents.state.history.filter(
      (r) => r.edit?.workspace?.state === "integrated",
    ),
  ).toHaveLength(2);
  expect(JSON.stringify(core.rows("SELECT * FROM model_receipts"))).not.toMatch(
    /src\/|export const|refs\/heads|relay\/task/,
  );
  await expect(send(review.digest)).rejects.toThrow();
});

it("preserves unmerged work on restart without reviving merge authority", async () => {
  const { first, digest, withEdit, contents } = await pairWorkspace(
    false,
    true,
  );
  const git = initPairRepo(core.active!.root);
  const base = git("rev-parse", "HEAD");
  const send = (mode: string) =>
    agents.publish(first.id, digest, signal, withEdit, mode);
  await send("prepare");
  await send("branches");
  const review = first.edit!.gitReview!;
  const worktrees = git("worktree", "list", "--porcelain");
  core.run(
    "UPDATE model_receipts SET payload=json_set(payload,'$.edit.workspace.state','integrating') WHERE turn=?",
    first.id,
  );
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, [provider]);
  expect(
    agents.state.history.map((r) => r.edit?.workspace?.state).sort(),
  ).toEqual(["preserved", "uncertain"]);
  await expect(send(review.digest)).rejects.toThrow();
  expect(git("worktree", "list", "--porcelain")).toBe(worktrees);
  expect(git("rev-parse", "HEAD")).toBe(base);
  expect(contents()).toEqual([original, original]);
});

it("blocks duplicate or reverse-pair Git preparation while a workspace review is active", async () => {
  const { first, second, digest, withEdit, contents } = await pairWorkspace(
    false,
    true,
  );
  const git = initPairRepo(core.active!.root);
  const base = git("rev-parse", "HEAD");
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  await agents.publish(first.id, digest, signal, withEdit, "branches");
  const reverse = { id: first.id, digest };
  await expect(
    agents.publish(first.id, digest, signal, withEdit, "prepare"),
  ).rejects.toThrow(/already exists/);
  await expect(
    agents.publish(second.id, withEdit.digest, signal, reverse, "prepare"),
  ).rejects.toThrow(/already exists/);
  expect(first.edit!.workspace?.state).toBe("review");
  expect(second.edit!.workspace?.state).toBe("review");
  expect(git("rev-parse", "HEAD")).toBe(base);
  expect(contents()).toEqual([original, original]);
});

it("preserves workspace receipts on file-only pair apply and revokes merge authority", async () => {
  const { first, second, digest, withEdit, contents, firstText } =
    await pairWorkspace(false, true);
  initPairRepo(core.active!.root);
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  await agents.publish(first.id, digest, signal, withEdit, "branches");
  const reviewDigest = first.edit!.gitReview!.digest;
  await agents.publish(first.id, digest, signal, withEdit);
  expect(contents()).toEqual([firstText, answer]);
  expect(first.edit!.workspace?.state).toBe("preserved");
  expect(second.edit!.workspace?.state).toBe("preserved");
  expect(first.edit!.gitReview).toBeUndefined();
  expect(
    agents.state.history.filter(
      (r) => r.edit?.workspace?.state === "preserved",
    ),
  ).toHaveLength(2);
  await expect(
    agents.publish(first.id, digest, signal, withEdit, reviewDigest),
  ).rejects.toThrow();
});

it("reconciles active workspace receipts on in-session dismiss", async () => {
  const { first, second, digest, withEdit } = await pairWorkspace(false, true);
  initPairRepo(core.active!.root);
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  await agents.publish(first.id, digest, signal, withEdit, "branches");
  const reviewDigest = first.edit!.gitReview!.digest;
  agents.cancel(second.id);
  expect(first.edit!.workspace?.state).toBe("preserved");
  expect(first.edit!.gitReview).toBeUndefined();
  expect(
    agents.state.history.filter(
      (r) => r.edit?.workspace?.state === "preserved",
    ),
  ).toHaveLength(2);
  await expect(
    agents.publish(first.id, digest, signal, withEdit, reviewDigest),
  ).rejects.toThrow();
});

it("clears stale combined review and preserves branches when owner HEAD moves", async () => {
  const { first, second, digest, withEdit, contents } = await pairWorkspace(
    false,
    true,
  );
  const root = core.active!.root;
  const git = initPairRepo(root);
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  await agents.publish(first.id, digest, signal, withEdit, "branches");
  const review = first.edit!.gitReview!;
  writeFileSync(join(root, "extra.txt"), "unrelated\n");
  git("add", "extra.txt");
  git("commit", "-m", "advance owner");
  const movedHead = git("rev-parse", "HEAD");
  await expect(
    agents.publish(first.id, digest, signal, withEdit, review.digest),
  ).rejects.toThrow(/Git review changed/);
  expect(first.edit!.workspace?.state).toBe("preserved");
  expect(second.edit!.workspace?.state).toBe("preserved");
  expect(first.edit!.gitReview).toBeUndefined();
  expect(git("rev-parse", "HEAD")).toBe(movedHead);
  expect(contents()).toEqual([original, original]);
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  expect(first.edit!.gitReview?.baseCommit).toBe(movedHead);
  expect(first.edit!.gitReview?.combined).toBeUndefined();
});

it("surfaces pre-creation capacity errors without marking workspace preserved", async () => {
  const { first, second, digest, withEdit } = await pairWorkspace(false, true);
  const root = core.active!.root;
  const git = initPairRepo(root);
  symlinkSync("notes", join(root, "link"));
  git("add", "link");
  git("commit", "-m", "add symlink");
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  await expect(
    agents.publish(first.id, digest, signal, withEdit, "branches"),
  ).rejects.toThrow(/symlinks or submodules/);
  expect(first.edit!.workspace).toBeUndefined();
  expect(second.edit!.workspace).toBeUndefined();
  expect(
    git("worktree", "list", "--porcelain").split("worktree "),
  ).toHaveLength(2);
  expect(git("branch", "--list", "relay/*")).toBe("");
});

it("rejects concurrent dismiss during reviewPair in branch preparation without creating worktrees", async () => {
  const { first, second, digest, withEdit } = await pairWorkspace(false, true);
  const git = initPairRepo(core.active!.root);
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  const realReview = GitWorktreeManager.prototype.reviewPair;
  const spy = vi
    .spyOn(GitWorktreeManager.prototype, "reviewPair")
    .mockImplementationOnce(async function (this: GitWorktreeManager, ...args) {
      const out = await realReview.apply(this, args);
      agents.cancel(second.id);
      return out;
    });
  try {
    await expect(
      agents.publish(first.id, digest, signal, withEdit, "branches"),
    ).rejects.toThrow(/Task dismissed/);
  } finally {
    spy.mockRestore();
  }
  expect(first.edit!.workspace).toBeUndefined();
  expect(
    git("worktree", "list", "--porcelain").split("worktree "),
  ).toHaveLength(2);
  expect(git("branch", "--list", "relay/*")).toBe("");
});

it("rejects concurrent dismiss during reviewPair in branch merge without corrupting receipts", async () => {
  const { first, second, digest, withEdit } = await pairWorkspace(false, true);
  initPairRepo(core.active!.root);
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  await agents.publish(first.id, digest, signal, withEdit, "branches");
  const reviewDigest = first.edit!.gitReview!.digest;
  const realReview = GitWorktreeManager.prototype.reviewPair;
  const spy = vi
    .spyOn(GitWorktreeManager.prototype, "reviewPair")
    .mockImplementationOnce(async function (this: GitWorktreeManager, ...args) {
      const out = await realReview.apply(this, args);
      agents.cancel(second.id);
      return out;
    });
  try {
    await expect(
      agents.publish(first.id, digest, signal, withEdit, reviewDigest),
    ).rejects.toThrow(/Task dismissed/);
  } finally {
    spy.mockRestore();
  }
  expect(first.edit!.state).toBe("checked");
  expect(first.edit!.workspace?.state).toBe("preserved");
  expect(
    core.rows("SELECT state FROM tool_runs WHERE state='uncertain'"),
  ).toHaveLength(0);
  expect(
    agents.state.history.filter((r) => r.edit?.state === "uncertain"),
  ).toHaveLength(0);
});

it("handles concurrent dismiss during workspace.apply success and failure cleanly", async () => {
  const { first, second, digest, withEdit, contents, firstText } =
    await pairWorkspace(false, true);
  const git = initPairRepo(core.active!.root);
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  await agents.publish(first.id, digest, signal, withEdit, "branches");
  const reviewDigest = first.edit!.gitReview!.digest;
  const realApply = GitWorktreeManager.prototype.applyValidated;
  const spy = vi
    .spyOn(GitWorktreeManager.prototype, "applyValidated")
    .mockImplementationOnce(async function (this: GitWorktreeManager, ...args) {
      const out = await realApply.apply(this, args);
      agents.cancel(second.id);
      return out;
    });
  try {
    await agents.publish(first.id, digest, signal, withEdit, reviewDigest);
  } finally {
    spy.mockRestore();
  }
  expect(contents()).toEqual([firstText, answer]);
  expect(first.edit!.state).toBe("applied");
  expect(first.edit!.workspace?.state).toBe("integrated");
  expect(git("branch", "--list", "relay/*")).toBe("");
  expect(
    agents.state.history.filter(
      (r) =>
        r.edit?.state === "applied" &&
        r.edit?.workspace?.state === "integrated",
    ),
  ).toHaveLength(2);
});

it("surfaces Git inspection guidance when dismiss races a failing workspace.apply", async () => {
  const { first, second, digest, withEdit } = await pairWorkspace(false, true);
  initPairRepo(core.active!.root);
  await agents.publish(first.id, digest, signal, withEdit, "prepare");
  await agents.publish(first.id, digest, signal, withEdit, "branches");
  const reviewDigest = first.edit!.gitReview!.digest;
  const spy = vi
    .spyOn(GitWorktreeManager.prototype, "applyValidated")
    .mockImplementationOnce(async () => {
      agents.cancel(second.id);
      throw Error("simulated apply failure");
    });
  try {
    await expect(
      agents.publish(first.id, digest, signal, withEdit, reviewDigest),
    ).rejects.toThrow(/Inspect Git HEAD/);
  } finally {
    spy.mockRestore();
  }
  expect(first.edit!.workspace?.state).toBe("uncertain");
});

it("binds both checked edits to a local branch and preserves the owner index", async () => {
  const { first, second, digest, withEdit, contents, firstText } =
    await pairWorkspace(false, true);
  const root = core.active!.root;
  const git = initPairRepo(root);
  const head = git("rev-parse", "HEAD");
  writeFileSync(join(root, "notes"), "keep");
  git("add", "notes");
  const publish = (mode: string) =>
    agents.publish(first.id, digest, signal, withEdit, mode);
  await expect(publish("0".repeat(64))).rejects.toThrow(/review/);
  await publish("prepare");
  const review = first.edit!.gitReview!;
  const mask = process.umask();
  const changedMask = vi.spyOn(process, "umask").mockReturnValue(mask ^ 0o020);
  try {
    await expect(publish(review.digest)).rejects.toThrow(
      /custom file permissions/,
    );
    expect(git("rev-parse", "HEAD")).toBe(head);
    expect(first.edit!.state).toBe("checked");
  } finally {
    changedMask.mockRestore();
  }
  expect(review).toMatchObject({
    baseCommit: head,
    ownerRef: "refs/heads/main",
    partner: second.id,
  });
  expect(contents()).toEqual([original, original]);
  git("switch", "-qc", "other");
  await expect(publish(review.digest)).rejects.toThrow(/review/);
  git("switch", "-q", "main");
  expect(git("rev-parse", "HEAD")).toBe(head);
  await publish(review.digest);
  expect(git("rev-parse", "HEAD^")).toBe(head);
  expect(git("diff", "--cached", "--name-only")).toBe("notes");
  expect(git("diff", "--name-only", head, "HEAD")).toBe(
    "src/count.ts\nsrc/second.ts",
  );
  expect(contents()).toEqual([firstText, answer]);
  expect(first.edit!.gitReview).toBeUndefined();
  await expect(publish(review.digest)).rejects.toThrow();
  expect(core.rows("SELECT state FROM tool_runs")).toEqual([
    { state: "verified" },
  ]);
  expect(JSON.stringify(core.rows("SELECT * FROM model_receipts"))).not.toMatch(
    /refs\/heads|second.ts|export const/,
  );
});

it("requires one-use approval and accepts only task references for a pair", async () => {
  const { first, digest, withEdit } = await pairWorkspace();
  const args = { project: draft.project, id: first.id, digest, withEdit };
  const cmd = { op: "agentPublish", id: first.id, grant: "once", args };
  expect(request.safeParse(cmd).success).toBe(true);
  expect(request.safeParse({ ...cmd, grant: undefined }).success).toBe(false);
  expect(
    request.safeParse({
      ...cmd,
      args: { ...args, withEdit: { ...withEdit, path: "extra.ts" } },
    }).success,
  ).toBe(false);
});

it.each([
  "same path",
  "stale second",
  "missing receipt",
  "wrong digest",
  "Observe",
  "cancel",
])("refuses a pair before either write on %s", async (reason) => {
  const { secondFile, second, withEdit, publish, contents } =
    await pairWorkspace(reason === "same path");
  if (reason === "stale second") writeFileSync(secondFile, "new user text");
  if (reason === "missing receipt")
    core.run("DELETE FROM model_receipts WHERE turn=?", second.id);
  if (reason === "wrong digest") withEdit.digest = "0".repeat(64);
  if (reason === "Observe") core.authority.setMode("Observe");
  const before = contents();
  await expect(
    publish(reason === "cancel" ? AbortSignal.abort() : signal),
  ).rejects.toThrow();
  expect(contents()).toEqual(before);
  expect(core.rows("SELECT * FROM tool_runs")).toEqual([]);
  expect(agents.state.history.every((t) => t.edit?.state === "checked")).toBe(
    true,
  );
});

it.each(["interrupt", "concurrent edit", "lost final receipt"])(
  "preserves originals and never replays a pair after %s",
  async (reason) => {
    const {
      first,
      file,
      secondFile,
      firstText,
      digest,
      withEdit,
      publish,
      contents,
    } = await pairWorkspace();
    if (reason === "lost final receipt") {
      core.run(`CREATE TRIGGER drop_pair BEFORE UPDATE ON model_receipts
        WHEN json_extract(NEW.payload,'$.edit.state')='applied' AND
          EXISTS(SELECT 1 FROM model_receipts WHERE json_extract(payload,'$.edit.state')='applied')
        BEGIN SELECT RAISE(ABORT,'full'); END`);
    } else {
      // Simulate an interrupted worker leaving the intent for startup recovery.
      if (reason === "interrupt")
        core.run(`CREATE TEMP TRIGGER leave_intent BEFORE UPDATE ON tool_runs
        WHEN NEW.state='uncertain' BEGIN SELECT RAISE(IGNORE); END`);
      const guard = core.authority.guard.bind(core.authority);
      const spy = vi
        .spyOn(core.authority, "guard")
        .mockImplementation((...args) => {
          if (readFileSync(file, "utf8") === firstText) {
            spy.mockRestore();
            if (reason === "interrupt") throw Error("worker stopped");
            writeFileSync(secondFile, "new user text");
          }
          guard(...args);
        });
    }
    await expect(publish()).rejects.toThrow("Inspect");
    const expected = [
      firstText,
      reason === "interrupt"
        ? original
        : reason === "concurrent edit"
          ? "new user text"
          : answer,
    ];
    expect(contents()).toEqual(expected);
    const batch = first.edit!.batch;
    expect(batch).toBeTruthy();
    const backups = readdirSync(join(file, "..")).filter((name) =>
      name.startsWith(".relay-edit-" + batch),
    );
    expect(backups).toHaveLength(reason === "lost final receipt" ? 2 : 1);
    expect(backups.some((name) => name.includes(first.id.slice(0, 8)))).toBe(
      true,
    );
    if (reason === "interrupt")
      expect(core.rows("SELECT state FROM tool_runs")).toEqual([
        { state: "intent" },
      ]);
    for (const dir of backups)
      expect(readFileSync(join(file, "..", dir, "original"), "utf8")).toEqual(
        original,
      );
    await expect(agents.publish(first.id, digest, signal)).rejects.toThrow();
    await expect(
      agents.publish(withEdit.id, withEdit.digest, signal),
    ).rejects.toThrow();
    core.db.close();
    core = new Relay(home, "migrations");
    agents = new Delegation(core, [provider]);
    expect(agents.state.history).toHaveLength(2);
    for (const receipt of agents.state.history)
      expect(receipt.edit).toMatchObject({ state: "uncertain", batch });
    expect(core.rows("SELECT id,state FROM tool_runs")).toEqual([
      { id: batch, state: "uncertain" },
    ]);
    await expect(publish()).rejects.toThrow();
    expect(contents()).toEqual(expected);
    expect(received).toHaveLength(2);
  },
);

async function checkedWorkspace() {
  const workspace = await editWorkspace("step.mjs");
  writeFileSync(workspace.file, "export function step(x){ return x }");
  draft.check = {
    name: "step",
    cases: [
      { args: ["private case"], expected: "private case!" },
      { args: [""], expected: "!" },
    ],
  };
  answer = 'export function step(x){ return x + "!" }';
  return workspace;
}

it("binds passing checks to the draft and keeps cases out of prompts and receipts", async () => {
  const { run, file } = await checkedWorkspace();
  core.authority.setMode("Autopilot");
  const before = readFileSync(file, "utf8");
  const t = await run();
  expect(t.edit?.results).toEqual(["passed", "passed"]);
  expect(received).toHaveLength(1);
  expect(received[0]).not.toContain("private case");
  expect(readFileSync(file, "utf8")).toBe(before);
  const digest = t.edit!.digest!;
  t.edit!.check!.name = "other";
  await expect(agents.publish(t.id, digest, signal)).rejects.toThrow();
  t.edit!.check!.name = "step";
  await agents.publish(t.id, digest, signal);
  expect(readFileSync(file, "utf8")).toBe(answer);
  await agents.publish(t.id, t.edit!.digest!, signal);
  expect(readFileSync(file, "utf8")).toBe(before);
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, [provider]);
  expect(agents.state.history[0].edit).toMatchObject({
    state: "restored",
    results: ["passed", "passed"],
  });
  expect(JSON.stringify(core.rows("SELECT * FROM model_receipts"))).not.toMatch(
    /private case|step|function/,
  );
  expect(agents.state.tasks).toEqual([]);
  expect(received).toHaveLength(1);
});

it("keeps a failed diff available without a write grant or an apply digest", async () => {
  const { run, file } = await checkedWorkspace();
  const before = readFileSync(file, "utf8");
  answer = 'export function step(x){ return x ? x : "!" }';
  const t = await run();
  expect(t.edit).toMatchObject({
    state: "rejected",
    results: ["mismatch", "passed"],
  });
  expect(t.edit?.diff).toContain(answer);
  expect(t.edit?.digest).toBeUndefined();
  expect(agents.state.history[0].edit?.results).toEqual(["mismatch", "passed"]);
  await expect(agents.publish(t.id, t.digest, signal)).rejects.toThrow();
  expect(readFileSync(file, "utf8")).toBe(before);
  expect(core.authority.summary().rules).toEqual([]);
});

it("never repairs missing check evidence by retrying an apply", async () => {
  const { run, file } = await checkedWorkspace();
  const before = readFileSync(file, "utf8");
  const t = await run();
  core.run(
    "UPDATE model_receipts SET payload=json_remove(payload,'$.edit.results')",
  );
  for (let attempt = 0; attempt < 2; attempt++)
    await expect(agents.publish(t.id, t.edit!.digest!, signal)).rejects.toThrow(
      "record",
    );
  expect(readFileSync(file, "utf8")).toBe(before);
});

it("blocks mismatched inputs and script revocation before dispatch", async () => {
  const { preview } = await checkedWorkspace();
  const t = await preview();
  t.edit!.check!.cases[0].args = [];
  await expect(agents.dispatch(t.id, t.digest, signal)).rejects.toThrow();
  const next = await preview();
  core.authority.block(draft.project!, "script");
  await expect(agents.dispatch(next.id, next.digest, signal)).rejects.toThrow();
  await expect(preview()).rejects.toThrow();
  expect(received).toEqual([]);
});

it("restricts checks to JavaScript module edits", async () => {
  const { preview } = await editWorkspace();
  draft.check = { name: "f", cases: [{ args: [], expected: 1 }] };
  await expect(preview()).rejects.toThrow(".js");
  for (const file of [undefined, "review", "automatic"] as const)
    await expect(agents.preview({ ...draft, file }, signal)).rejects.toThrow();
  expect(received).toEqual([]);
});

it.each(["cancel", "change", "revoke"])(
  "withholds results on %s during a check",
  async (reason) => {
    const { preview, file } = await checkedWorkspace();
    answer = "export function step(x){ while(true){} }";
    const t = await preview();
    await agents.dispatch(t.id, t.digest, signal);
    await vi.waitFor(
      () => expect(t.log.join(" ")).toContain("Checking the isolated draft"),
      { interval: 5 },
    );
    if (reason === "change") writeFileSync(file, "changed");
    if (reason === "cancel") agents.cancel(t.id);
    if (reason === "revoke")
      core.authority.block(draft.project!, "script", t.model.provider);
    await vi.waitFor(
      () => expect(t.status).toBe(reason === "cancel" ? "cancelled" : "failed"),
      { timeout: 4000 },
    );
    expect(t.edit?.digest).toBeUndefined();
    expect(t.edit?.results).toBeUndefined();
    expect(core.rows("SELECT * FROM tool_runs")).toEqual([]);
  },
);

it("requires a fresh native picker envelope and excludes renderer paths", async () => {
  const { review, file, preview } = await editWorkspace();
  const cmd = {
    op: "agentPreview",
    args: draft,
    id: draft.project,
    grant: "once",
    review,
  };
  expect(request.safeParse(cmd).success).toBe(true);
  for (const changed of [
    { grant: undefined },
    { review: undefined },
    { args: { ...draft, path: file } },
    { args: { ...draft, file: "review" } },
  ])
    expect(request.safeParse({ ...cmd, ...changed }).success).toBe(false);
  await expect(agents.preview(draft, signal)).rejects.toThrow();
  review.expires = Date.now();
  await expect(preview()).rejects.toThrow();
  expect(received).toEqual([]);
});

it("checks a selected source without executing it and requires review even in Autopilot", async () => {
  const { file, run } = await editWorkspace();
  core.authority.setMode("Autopilot");
  answer += "throw Error('must never execute');\n";
  const task = await run();
  expect(JSON.parse(received[0]).source).toEqual({
    extension: ".ts",
    text: original,
  });
  expect(received[0]).not.toContain("count.ts");
  expect(task.edit?.state).toBe("checked");
  expect(task.edit?.diff).toContain("- export const count: number = 1;");
  expect(task.edit?.diff).toContain("+ export const count: number = 2;");
  const digest = task.edit!.digest!;
  await expect(
    agents.publish(task.id, digest, AbortSignal.abort()),
  ).rejects.toThrow();
  task.output += " ";
  await expect(agents.publish(task.id, digest, signal)).rejects.toThrow();
  task.output = answer;
  expect(readFileSync(file, "utf8")).toBe(original);
  await agents.publish(task.id, digest, signal);
  expect(task.edit?.state).toBe("applied");
  expect(statSync(file).mode & 0o777).toBe(0o640);
  expect(readFileSync(file, "utf8")).toBe(answer);
  await expect(agents.publish(task.id, digest, signal)).rejects.toThrow();
  const undo = task.edit!.digest!;
  expect(undo).not.toBe(digest);
  await agents.publish(task.id, undo, signal);
  expect(task.edit?.state).toBe("restored");
  await expect(agents.publish(task.id, undo, signal)).rejects.toThrow();
  expect(readFileSync(file, "utf8")).toBe(original);
  expect(readdirSync(join(file, ".."))).toEqual(["count.ts"]);
  expect(core.rows("SELECT state FROM tool_runs")).toEqual([
    { state: "verified" },
    { state: "verified" },
  ]);
  expect(JSON.stringify(agents.state.history)).not.toMatch(/count|execute/);
  expect(agents.state.history[0].edit?.state).toBe("restored");
});

it.each([
  "outside",
  "link",
  "alias",
  "ignored",
  "hidden",
  "hardlink",
  "sensitive",
  "oversize",
  "protected",
  "executable",
  "graph",
  "nested ignore",
  "rules link",
])("refuses %s source input", async (kind) => {
  const { root, file, review, preview } = await editWorkspace();
  if (kind === "outside") {
    review.file = join(home, "x.ts");
    writeFileSync(review.file, original);
  }
  if (kind === "link") {
    review.file = join(root, "link.ts");
    symlinkSync(file, review.file);
  }
  if (kind === "alias") {
    symlinkSync(join(root, "src"), join(root, "alias"));
    review.file = join(root, "alias/count.ts");
  }
  if (kind === "ignored") writeFileSync(join(root, ".gitignore"), "src/");
  if (kind === "nested ignore")
    writeFileSync(join(root, "src/.ignore"), "*.ts");
  if (kind === "rules link") symlinkSync(file, join(root, ".ignore"));
  if (kind === "hidden" || kind === "graph") {
    review.file = join(root, kind === "hidden" ? ".x.ts" : "x.og");
    writeFileSync(review.file, original);
  }
  if (kind === "hardlink") linkSync(file, join(root, "second.ts"));
  if (kind === "sensitive") writeFileSync(file, "const token = 'private';");
  if (kind === "oversize") writeFileSync(file, "a".repeat(8193));
  if (kind === "protected") chmodSync(file, 0o400);
  if (kind === "executable") chmodSync(file, 0o700);
  await expect(preview()).rejects.toThrow();
  expect(received).toEqual([]);
});

it.each(["agent_file", "context"] as const)(
  "rechecks %s blocks before sending and applying",
  async (tool) => {
    const { file, run, preview } = await editWorkspace();
    const first = await run();
    const second = await preview();
    core.authority.block(draft.project!, tool, info.provider);
    await expect(
      agents.dispatch(second.id, second.digest, signal),
    ).rejects.toThrow();
    await expect(
      agents.publish(first.id, first.edit!.digest!, signal),
    ).rejects.toThrow();
    expect(received).toHaveLength(1);
    expect(readFileSync(file, "utf8")).toBe(original);
  },
);

it("checks inode changes and ignore rules before transmission", async () => {
  const { file, root, preview } = await editWorkspace();
  const task = await preview();
  renameSync(file, file + ".old");
  writeFileSync(file, original);
  await expect(agents.dispatch(task.id, task.digest, signal)).rejects.toThrow(
    "changed",
  );
  const task2 = await preview();
  writeFileSync(join(root, ".ignore"), "*.ts");
  await expect(
    agents.dispatch(task2.id, task2.digest, signal),
  ).rejects.toThrow();
  expect(received).toEqual([]);
});

it("blocks a competing edit and refuses undo after an external change", async () => {
  const { file, run } = await editWorkspace();
  const [first, second] = await Promise.all([run(), run()]);
  await agents.publish(first.id, first.edit!.digest!, signal);
  await expect(
    agents.publish(second.id, second.edit!.digest!, signal),
  ).rejects.toThrow("changed");
  expect(readFileSync(file, "utf8")).toBe(answer);
  writeFileSync(file, "other work");
  await expect(
    agents.publish(first.id, first.edit!.digest!, signal),
  ).rejects.toThrow("changed");
  expect(readFileSync(file, "utf8")).toBe("other work");
});

it.each(["x.js", "x.ts", "x.tsx", "x.jsx", "x.json", "x.cjs", "x.mjs"])(
  "blocks invalid %s before review",
  async (name) => {
    const { file, run } = await editWorkspace(name);
    answer = "export const x = {";
    const t = await run();
    expect(t.failure).toBe("invalid response");
    expect(t.edit?.digest).toBeUndefined();
    expect(readFileSync(file, "utf8")).toBe(original);
  },
);

it("refuses to publish without the checked receipt", async () => {
  const { file, run } = await editWorkspace();
  const t = await run();
  core.run("DELETE FROM model_receipts");
  await expect(agents.publish(t.id, t.edit!.digest!, signal)).rejects.toThrow(
    "record",
  );
  expect(readFileSync(file, "utf8")).toBe(original);
});

it("keeps an interrupted edit uncertain after restart without resubmitting it", async () => {
  const { file, run } = await editWorkspace();
  const task = await run();
  const digest = task.edit!.digest!;
  core.run(
    "CREATE TRIGGER drop_apply BEFORE UPDATE ON model_receipts WHEN json_extract(NEW.payload,'$.edit.state')='applied' BEGIN SELECT RAISE(ABORT,'full'); END",
  );
  await expect(agents.publish(task.id, digest, signal)).rejects.toThrow();
  expect(readFileSync(file, "utf8")).toBe(answer);
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, [provider]);
  expect(agents.state.history[0].edit?.state).toBe("uncertain");
  await expect(agents.publish(task.id, digest, signal)).rejects.toThrow();
  expect(received).toHaveLength(1);
  expect(core.rows("SELECT * FROM tool_runs")).toHaveLength(1);
});

it("offers no write for unchanged output or Observe mode", async () => {
  const { run, preview } = await editWorkspace();
  answer = original;
  const t = await run();
  expect(t.edit?.state).toBe("unchanged");
  expect(t.edit?.digest).toBeUndefined();
  core.authority.setMode("Observe");
  await expect(preview()).rejects.toThrow();
  expect(core.rows("SELECT * FROM tool_runs")).toHaveLength(0);
});

it("blocks sending an edit if the source changes during model discovery", async () => {
  const { file, preview } = await editWorkspace();
  const t = await preview();
  provider.discover = async () => {
    writeFileSync(file, "export const n=3;");
    return info;
  };
  await expect(agents.dispatch(t.id, t.digest, signal)).rejects.toThrow(
    "changed",
  );
  expect(received).toEqual([]);
});

it("cancels an edit in flight without a proposal or write", async () => {
  const { file, preview } = await editWorkspace();
  hold = true;
  const task = await preview();
  await agents.dispatch(task.id, task.digest, signal);
  agents.cancel(task.id);
  expect(task.status).toBe("cancelled");
  expect(task.edit?.digest).toBeUndefined();
  expect(readFileSync(file, "utf8")).toBe(original);
});

it("requires an approved project and explicit Autopilot consent for automatic files", async () => {
  await expect(
    agents.preview({ ...draft, file: "review" }, signal),
  ).rejects.toThrow("folder");
  await fileWorkspace();
  await expect(
    agents.preview({ ...draft, file: "automatic" }, signal),
  ).rejects.toThrow();
  core.authority.setMode("Observe");
  await expect(agents.preview(draft, signal)).rejects.toThrow();
  expect(received).toEqual([]);
});

it("binds supervised file creation to exact content and records one verified effect without the reply", async () => {
  const root = await fileWorkspace();
  answer = "# Private draft ✦";
  const task = await agents.preview(draft, signal);
  expect(task.wire).not.toContain(root);
  await agents.dispatch(task.id, task.digest, signal);
  await vi.waitFor(() => expect(task.file?.state).toBe("staged"));
  const path = join(root, task.file!.name);
  const digest = task.file!.digest!;
  expect(existsSync(path)).toBe(false);
  const args = { project: draft.project, id: task.id, digest };
  const envelope = { id: task.id, op: "agentPublish", args };
  expect(request.safeParse(envelope).success).toBe(false);
  expect(request.safeParse({ ...envelope, grant: "once" }).success).toBe(true);
  expect(
    request.safeParse({
      ...envelope,
      grant: "once",
      args: { ...args, path: "../new" },
    }).success,
  ).toBe(false);
  await expect(agents.publish(task.id, task.digest, signal)).rejects.toThrow();
  await expect(
    agents.publish(task.id, digest, AbortSignal.abort()),
  ).rejects.toThrow();
  task.output = "changed";
  await expect(agents.publish(task.id, digest, signal)).rejects.toThrow();
  task.output = answer;
  expect(existsSync(path)).toBe(false);
  await agents.publish(task.id, digest, signal);
  await expect(agents.publish(task.id, digest, signal)).rejects.toThrow();
  expect(readFileSync(path, "utf8")).toBe(answer);
  expect(JSON.stringify(agents.state.history)).not.toContain(answer);
  expect(core.rows("SELECT tool,state FROM tool_runs")).toEqual([
    { tool: "agent_file", state: "verified" },
  ]);
});

it("uses a single automatic grant for each task and never treats file content as a command", async () => {
  const root = await fileWorkspace();
  core.authority.setMode("Autopilot");
  draft.file = "automatic";
  answer = '{"path":"../escape","action":"run"}';
  const tasks = await Promise.all([
    agents.preview(draft, signal),
    agents.preview(draft, signal),
  ]);
  for (const t of tasks) await agents.dispatch(t.id, t.digest, signal);
  await vi.waitFor(() =>
    expect(tasks.map((t) => t.file?.state)).toEqual(["created", "created"]),
  );
  expect(tasks[0].file?.name).not.toBe(tasks[1].file?.name);
  for (const task of tasks)
    expect(readFileSync(join(root, task.file!.name), "utf8")).toBe(answer);
  expect(existsSync(join(home, "escape"))).toBe(false);
  expect(core.authority.summary().rules).toEqual([]);
});

it.each(["cancel", "revoke", "mode", "expiry"] as const)(
  "withholds an automatic file on %s during the turn",
  async (reason) => {
    const root = await fileWorkspace();
    core.authority.setMode("Autopilot");
    hold = true;
    const t = await agents.preview({ ...draft, file: "automatic" }, signal);
    await agents.dispatch(t.id, t.digest, signal);
    if (reason === "cancel") agents.cancel(t.id);
    if (reason === "revoke")
      core.authority.block(
        draft.project!,
        "agent_file",
        provider.initial.provider,
      );
    if (reason === "mode") core.authority.setMode("Supervised");
    if (reason === "expiry")
      core.run("UPDATE permissions SET expires=0 WHERE task=?", t.id);
    await vi.waitFor(() =>
      expect(t.status).toBe(reason === "cancel" ? "cancelled" : "failed"),
    );
    expect(existsSync(join(root, t.file!.name))).toBe(false);
    expect(
      core.rows("SELECT * FROM permissions WHERE task=?", t.id),
    ).toHaveLength(0);
  },
);

it.each(["existing", "symlink", "changed folder", "blocked"] as const)(
  "rejects a supervised file with %s",
  async (reason) => {
    const root = await fileWorkspace();
    const t = await agents.preview(draft, signal);
    await agents.dispatch(t.id, t.digest, signal);
    await vi.waitFor(() => expect(t.file?.state).toBe("staged"));
    const path = join(root, t.file!.name);
    const other = join(home, "elsewhere");
    if (reason === "existing") writeFileSync(path, "original");
    if (reason === "symlink") symlinkSync(other, path);
    if (reason === "changed folder") {
      renameSync(root, other);
      mkdirSync(root);
    }
    if (reason === "blocked")
      core.authority.block(draft.project!, "agent_file");
    await expect(
      agents.publish(t.id, t.file!.digest!, signal),
    ).rejects.toThrow();
    if (reason === "existing")
      expect(readFileSync(path, "utf8")).toBe("original");
    else expect(existsSync(path)).toBe(false);
    if (reason === "symlink") expect(existsSync(other)).toBe(false);
  },
);

it("rejects oversized or hidden control characters in agent files", async () => {
  const root = await fileWorkspace();
  for (answer of ["a".repeat(16385), "# Note\u202ehidden", "note\0more"]) {
    const t = await agents.preview(draft, signal);
    await agents.dispatch(t.id, t.digest, signal);
    await vi.waitFor(() => expect(t.status).toBe("failed"));
    expect(existsSync(join(root, t.file!.name))).toBe(false);
  }
});

it("retains an uncertain outcome after losing the final file receipt without replay", async () => {
  const root = await fileWorkspace();
  const t = await agents.preview(draft, signal);
  await agents.dispatch(t.id, t.digest, signal);
  await vi.waitFor(() => expect(t.file?.state).toBe("staged"));
  core.run(
    "CREATE TRIGGER lose_final BEFORE UPDATE ON model_receipts WHEN json_extract(NEW.payload,'$.file.state')='created' BEGIN SELECT RAISE(ABORT,'full'); END",
  );
  await expect(agents.publish(t.id, t.file!.digest!, signal)).rejects.toThrow();
  const path = join(root, t.file!.name);
  expect(readFileSync(path, "utf8")).toBe(answer);
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, [provider]);
  expect(agents.state.history[0].file?.state).toBe("uncertain");
  await expect(agents.publish(t.id, t.file!.digest!, signal)).rejects.toThrow();
  expect(received).toHaveLength(1);
  expect(core.rows("SELECT * FROM tool_runs")).toHaveLength(1);
});

it("keeps provider file blocks separate from text-only jobs", async () => {
  await fileWorkspace();
  core.authority.block(draft.project!, "agent_file", provider.initial.provider);
  await expect(agents.preview(draft, signal)).rejects.toThrow();
  const t = await agents.preview({ ...draft, file: undefined }, signal);
  await agents.dispatch(t.id, t.digest, signal);
  await vi.waitFor(() => expect(t.status).toBe("completed"));
  expect(t.file).toBeUndefined();
  expect(core.rows("SELECT * FROM tool_runs")).toHaveLength(0);
});

async function rememberChat() {
  info = { ...info, version: "1.6.3", strictChat: true };
  provider.profileIdentity = () => "dedicated";
  await agents.discover("Antigravity", signal, true);
  agents.chat.personalEnabled = true;
  agents.startChat({
    model: { provider: "Antigravity", id: models[0].id },
    settings: agents.chat.state.settings,
    duration: "always",
  });
  return new Delegation(core, [provider]);
}
it("renews the same verified strict profile after a supported upgrade without a prompt", async () => {
  const next = await rememberChat();
  info = { ...info, version: "1.6.6" };
  await next.restoreChat();
  expect(next.chat.session?.duration).toBe("always");
  expect(next.chat.remembered?.version).toBe("1.6.6");
  expect(received).toEqual([]);
  next.disconnect(true, true);
  expect(new Delegation(core, [provider]).chat.remembered).toBeUndefined();
});
it("checks the saved profile without sending or restoring old turns", async () => {
  const next = await rememberChat();
  const prior = agents.chat.session!.id;
  const turn = agents.chat.post("Old message", prior);
  core.run("UPDATE core_turns SET answer=? WHERE id=?", "Old answer", turn);
  await next.restoreChat();
  const current = next.chat.session!;
  expect(current.id).not.toBe(prior);
  expect(current.expires).toBeNull();
  expect(
    next.chat.compile(next.chat.post("New message", current.id)),
  ).toMatchObject({ history: [], summary: "" });
  expect(received).toEqual([]);
  next.disconnect(true, true);
  expect(new Delegation(core, [provider]).chat.remembered).toBeUndefined();
});
it.each(["profile", "version", "model", "strict", "network"])(
  "stays offline when the saved chat loses its %s",
  async (reason) => {
    const next = await rememberChat();
    const original = info;
    if (reason === "version") info = { ...info, version: "1.6.1" };
    if (reason === "model") info = { ...info, models: models.slice(1) };
    if (reason === "strict") info = { ...info, strictChat: undefined };
    if (reason === "profile") provider.profileIdentity = () => "replaced";
    const probe = vi.fn(async () => {
      if (reason === "network") throw Error("unavailable");
      return info;
    });
    provider.discover = probe;
    await next.restoreChat();
    expect(probe).toHaveBeenCalledTimes(reason === "profile" ? 0 : 1);
    expect(next.chat.session).toBeUndefined();
    expect(next.chat.personalEnabled).toBe(false);
    expect(next.chat.checking).toBeUndefined();
    provider.profileIdentity = () => "dedicated";
    provider.discover = async () => original;
    await next.restoreChat();
    expect(next.chat.session?.duration).toBe("always");
    expect(received).toEqual([]);
  },
);
it.each(["Stop", "disconnect", "settings"])(
  "prevents late reconnection after %s",
  async (reason) => {
    const next = await rememberChat();
    let release!: (c: Catalog) => void;
    provider.discover = vi.fn(
      () =>
        new Promise<Catalog>((resolve) => {
          release = resolve;
        }),
    );
    const pending = next.restoreChat();
    await next.restoreChat();
    expect(provider.discover).toHaveBeenCalledTimes(1);
    if (reason === "Stop") next.clear();
    if (reason === "disconnect") next.disconnect(true, true);
    if (reason === "settings")
      next.chat.save({ ...next.chat.state.settings, context: "changed" });
    release(info);
    await pending;
    expect(next.chat.session).toBeUndefined();
    expect(next.chat.remembered).toBeUndefined();
    expect(new Delegation(core, [provider]).chat.remembered).toBeUndefined();
    expect(received).toEqual([]);
  },
);
it("rechecks a remembered profile before dispatch", async () => {
  const next = await rememberChat();
  await next.restoreChat();
  const session = next.chat.session!.id;
  const task = await next.converse(
    next.chat.post("New message", session),
    signal,
  );
  provider.profileIdentity = () => "replaced";
  await expect(
    next.dispatch(task.id, task.digest, signal, session),
  ).rejects.toThrow();
  expect(received).toEqual([]);
});
async function missionRequest() {
  info = { ...info, version: "1.6.3", strictChat: true };
  provider.profileIdentity = () => "dedicated";
  await agents.discover("Antigravity", signal);
  return {
    ...draft,
    missionId: agents.missions.create(draft.goal).id,
    preferred: { provider: "Antigravity", id: models[0].id },
  };
}
it("requires an explicit strict text-only mission model and binds its checked profile", async () => {
  const request = await missionRequest();
  await expect(
    agents.preview({ ...request, preferred: undefined }, signal),
  ).rejects.toThrow();
  await expect(
    agents.preview({ ...request, teamOnly: true }, signal),
  ).rejects.toThrow("text-only");
  const task = await agents.preview(request, signal);
  const create = vi.spyOn(provider, "create");
  provider.profileIdentity = () => "replaced";
  await expect(agents.dispatch(task.id, task.digest, signal)).rejects.toThrow(
    "account changed",
  );
  provider.profileIdentity = () => "dedicated";
  info = { ...info, strictChat: undefined };
  await expect(agents.dispatch(task.id, task.digest, signal)).rejects.toThrow(
    "Provider changed",
  );
  expect(received).toEqual([]);
  info = { ...info, strictChat: true };
  await agents.dispatch(task.id, task.digest, signal);
  await vi.waitFor(() => expect(task.status).toBe("completed"));
  expect(create).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    "strict-chat",
  );
  expect(received).toHaveLength(1);
  expect(JSON.parse(received[0])).toMatchObject({ tools: [] });
});
it("keeps mission turns local to their workspace, survives restart and forgets the conversation", async () => {
  const request = await missionRequest();
  const id = request.missionId;
  const other = agents.missions.create("Private neighboring mission");
  expect(() => agents.missions.context(id, "other")).toThrow();
  const task = await agents.preview(request, signal);
  expect(received).toEqual([]);
  await expect(agents.preview(request, signal)).rejects.toThrow("dismiss");
  await agents.dispatch(task.id, task.digest, signal);
  await vi.waitFor(() => expect(task.status).toBe("completed"));
  agents.clear();
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, [provider]);
  await agents.discover("Antigravity", signal);
  expect(agents.state.missions[0].turns[0].answer).toBe("Done");
  expect(agents.state.readyTurns).toEqual([task.id]);
  const next = await agents.preview(
    { ...request, goal: "Try a shorter version" },
    signal,
  );
  expect(JSON.parse(next.wire!).context).toEqual({
    originalGoal: draft.goal,
    previousRequest: draft.goal,
    previousAnswer: "Done",
  });
  expect(next.wire).not.toContain(other.goal);
  expect(received).toHaveLength(1);
  agents.forgetMission(id);
  expect(agents.state.readyTurns).toEqual([]);
  expect(
    core.rows("SELECT key FROM settings WHERE key GLOB 'mission-ready:*'"),
  ).toEqual([]);
  expect(agents.state.missions.map((m) => m.id)).toEqual([other.id]);
  await expect(agents.dispatch(next.id, next.digest, signal)).rejects.toThrow();
  await expect(agents.preview(request, signal)).rejects.toThrow();
  expect(
    JSON.stringify(core.rows("SELECT * FROM model_receipts")),
  ).not.toContain(draft.goal);
});
it("cancels a mission without releasing partial output or replaying it", async () => {
  const request = await missionRequest();
  const id = request.missionId;
  hold = true;
  const task = await agents.preview(request, signal);
  await agents.dispatch(task.id, task.digest, signal);
  expect(() => agents.forgetMission(id)).toThrow("Stop");
  agents.cancel(task.id);
  expect(agents.state.missions[0].turns[0]).toMatchObject({
    status: "cancelled",
  });
  expect(agents.missions.context(id, "local")).toBeUndefined();
  expect(agents.state.readyTurns).toEqual([]);
});

it("keeps the newest completed turn per mission until its exact notice is read", async () => {
  const request = await missionRequest();
  const second = agents.missions.create("Check another document");
  async function complete(id: string) {
    const task = await agents.preview({ ...request, missionId: id }, signal);
    expect(agents.state.readyTurns).not.toContain(task.id);
    await agents.dispatch(task.id, task.digest, signal);
    await vi.waitFor(() => expect(task.status).toBe("completed"));
    return task.id;
  }
  const first = await complete(request.missionId);
  const other = await complete(second.id);
  expect(agents.state.readyTurns).toEqual([other, first]);
  const next = await complete(request.missionId);
  agents.missions.read(request.missionId, first);
  agents.missions.read(second.id, next);
  expect(agents.state.readyTurns).toEqual([next, other]);
  agents.missions.read(request.missionId, next);
  expect(agents.state.readyTurns).toEqual([other]);
  agents.missions.read(second.id, other);
  expect(agents.state.readyTurns).toEqual([]);
  expect(agents.missions.context(second.id, "local")?.previousAnswer).toBe(
    "Done",
  );
});

it("recovers an interrupted mission once without replaying its prompt", async () => {
  const request = await missionRequest();
  const task = await agents.preview(request, signal);
  hold = true;
  await agents.dispatch(task.id, task.digest, signal);
  const snapshot = core.rows(
    "SELECT value FROM settings WHERE key='mission-chats:local'",
  )[0].value;
  const receipt = core.rows(
    "SELECT payload FROM model_receipts WHERE turn=?",
    task.id,
  )[0].payload;
  await vi.waitFor(() => expect(task.status).toBe("completed"));
  agents.clear();
  core.run(
    "UPDATE settings SET value=? WHERE key='mission-chats:local'",
    snapshot,
  );
  core.run("DELETE FROM settings WHERE key GLOB 'mission-ready:*'");
  core.run(
    "UPDATE model_receipts SET payload=? WHERE turn=?",
    receipt,
    task.id,
  );
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, [provider]);
  expect(agents.state.readyTurns).toEqual([task.id]);
  expect(agents.state.history[0]).toMatchObject({
    id: task.id,
    outcome: "failed",
    failure: "interrupted",
  });
  expect(agents.state.missions[0].turns[0]).toMatchObject({
    id: task.id,
    status: "failed",
    failure: "interrupted",
  });
  expect(agents.missions.context(request.missionId, "local")).toBeUndefined();
  agents.missions.read(request.missionId, task.id);
  core.db.close();
  core = new Relay(home, "migrations");
  agents = new Delegation(core, [provider]);
  expect(agents.state.readyTurns).toEqual([]);
  expect(received).toHaveLength(1);
});

it("persists the reviewed T3 request, thread and run together and invalidates stale previews", async () => {
  const name = "T3:instance";
  const model = { ...models[0], provider: name };
  const catalog: Catalog = {
    ...info,
    provider: name,
    models: [model],
    backend: "t3",
  };
  const adapter = provider.create(model, () => {});
  const create = vi.fn<AgentProvider["create"]>((_, check) => ({
    ...adapter,
    async *runTurn(wire) {
      check("submit");
      yield { kind: "thread", id: "thread-1", runId: "run-1" } as const;
      yield { kind: "waiting", id: "thread-1", runId: "run-1" } as const;
      yield* adapter.runTurn(wire);
    },
  }));
  const t3 = {
    initial: catalog,
    principals: ["Codex"],
    discover: async () => catalog,
    create,
  };
  agents.replaceBackend([t3]);
  const preview = await agents.preview(draft, signal);
  expect(preview.model.provider).toBe(name);
  agents.replaceBackend([t3]);
  await expect(
    agents.dispatch(preview.id, preview.digest, signal),
  ).rejects.toThrow();
  expect(received).toEqual([]);
  const task = await agents.preview(draft, signal);
  await agents.dispatch(task.id, task.digest, signal);
  await vi.waitFor(() => expect(task.status).toBe("completed"));
  expect(create.mock.calls[0][3]).toBe(task.id);
  expect(agents.state.history[0]).toMatchObject({
    id: task.id,
    threadId: "thread-1",
    runId: "run-1",
    delivery: "replied",
  });
  expect(received).toHaveLength(1);
  core.authority.block("local", "model", "Codex");
  await expect(
    agents.preview(
      { ...draft, preferred: { provider: name, id: model.id } },
      signal,
    ),
  ).rejects.toThrow();
  expect(received).toHaveLength(1);
});
