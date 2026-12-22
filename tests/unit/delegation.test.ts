import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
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
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Relay } from "../../src/core/relay";
import { Gateway } from "../../src/core/gateway";
import { Delegation } from "../../src/core/delegation";
import { ModelError } from "../../src/core/adapters/model";
import { route, type AgentProvider } from "../../src/core/routing";
import { request } from "../../src/shared/protocol";
import {
  classify,
  findAgy,
  parseLimits,
  parseModels,
  responses,
} from "../../src/core/adapters/antigravity";
import type { Catalog, TaskDraft } from "../../src/shared/delegation";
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
  expect(route(models, { ...draft, goal: "Summarize this" }, 60).model).toEqual(
    models[1],
  );
  const preferred = { provider: models[1].provider, id: models[1].id };
  expect(route(models, { ...draft, preferred }, 60).model).toEqual(models[1]);
  const alt = { ...models[0], provider: "Other", cost: 0 };
  expect(
    route([{ ...models[1], remaining: 0 }, alt], { ...draft, preferred }, 60),
  ).toMatchObject({ fallback: true, model: alt });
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
async function frames(events: unknown[], onReady?: () => void) {
  const bytes = Buffer.from(
    events.map((e) => JSON.stringify(e) + "\n").join(""),
  );
  async function* chunks() {
    for (const byte of bytes) yield Buffer.from([byte]);
  }
  const out = [];
  for await (const event of responses(chunks(), models[0].id, onReady))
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
