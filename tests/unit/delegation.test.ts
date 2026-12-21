import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  chmodSync,
  symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Relay } from "../../src/core/relay";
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
async function frames(events: unknown[]) {
  const bytes = Buffer.from(
    events.map((e) => JSON.stringify(e) + "\n").join(""),
  );
  async function* chunks() {
    for (const byte of bytes) yield Buffer.from([byte]);
  }
  const out = [];
  for await (const event of responses(chunks(), models[0].id)) out.push(event);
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
it("rejects unexpected tools, invalid models, sign-in errors and truncated output", async () => {
  for (const patch of [
    { tools: ["run_command"] },
    { tools: undefined },
    { permission_mode: "always-proceed" },
    { model: "different" },
  ])
    await expect(
      frames([{ ...init, init: { ...init.init, ...patch } }]),
    ).rejects.toMatchObject({ kind: "policy" });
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
});
it("times out and discards late output", async () => {
  hold = true;
  agents = new Delegation(core, [provider], 8);
  const t = await agents.preview(draft, signal);
  await agents.dispatch(t.id, t.digest, signal);
  await vi.waitFor(() => expect(t.failure).toBe("timeout"));
  expect(t.output).toBe("");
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
  provider.create = (model) => ({
    ...create(model),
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
