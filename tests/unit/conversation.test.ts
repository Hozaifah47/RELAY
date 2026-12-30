import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Relay } from "../../src/core/relay";
import { intent } from "../../src/core/conversation";
import { Delegation } from "../../src/core/delegation";
import { CompatibleProvider } from "../../src/core/adapters/compatible";
import { fallbackChain, settings } from "../../src/shared/conversation";
import { modelAccessAllowed } from "../../src/shared/delegation";
import { request } from "../../src/shared/protocol";
import { randomUUID } from "node:crypto";

const signal = new AbortController().signal;
const local = { provider: "Local", id: "small" };
const remote = { provider: "Compatible", id: "large" };
let home: string,
  core: Relay,
  agents: Delegation,
  sent: string[],
  available: boolean;
beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "core-test-"));
  core = new Relay(home, "migrations");
  sent = [];
  available = true;
  const http: typeof fetch = async (url, init) => {
    const local = String(url).includes("127.0.0.1");
    if (local && !available) return new Response(null, { status: 429 });
    if (String(url).endsWith("/models"))
      return Response.json({
        data: [
          { id: local ? "small" : "large", context_length: 8192 },
          { id: "embedding", capabilities: ["embed"] },
        ],
      });
    sent.push(String(init?.body));
    return new Response(
      'data: {"choices":[{"delta":{"content":"Test response"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
    );
  };
  agents = new Delegation(core, [
    new CompatibleProvider("http://127.0.0.1:8080/v1", undefined, http),
    new CompatibleProvider("https://example.invalid/v1", undefined, http),
  ]);
  for (const { provider } of [local, remote])
    await agents.discover(provider, signal);
});
afterEach(() => {
  vi.restoreAllMocks();
  agents.clear();
  core.db.close();
  rmSync(home, { recursive: true, force: true });
});
function startChat() {
  agents.chat.personalEnabled = true;
  const args = {
    model: local,
    endpoint: "http://127.0.0.1:8080/v1",
    settings: agents.chat.state.settings,
  };
  agents.startChat(args);
  return agents.chat.session!.id;
}
it("requires a native chat grant and pins the checked endpoint and settings", () => {
  const chat = agents.chat;
  const args = {
    model: local,
    endpoint: "http://127.0.0.1:8080/v1",
    settings: chat.state.settings,
  };
  const command = { op: "chatStart", id: randomUUID(), args };
  expect(request.safeParse(command).success).toBe(false);
  expect(request.safeParse({ ...command, grant: "once" }).success).toBe(true);
  expect(() => agents.startChat(args)).toThrow();
  chat.personalEnabled = true;
  expect(() =>
    agents.startChat({ ...args, endpoint: "https://other.invalid/v1" }),
  ).toThrow();
  expect(() =>
    agents.startChat({
      ...args,
      model: { provider: "Codex-Account", id: "small" },
    }),
  ).toThrow();
  chat.save({ ...args.settings, context: "Updated instructions" });
  expect(() => agents.startChat(args)).toThrow();
  expect(sent).toEqual([]);
});
it("sends only the new session's conversation and keeps replies in follow-ups", async () => {
  const chat = agents.chat;
  for (let i = 0; i < 9; i++) chat.post("private earlier text " + i);
  chat.save(settings.parse({ primary: remote }));
  const session = startChat();
  expect(sent).toHaveLength(0);
  expect(() => chat.post("stale")).toThrow();
  for (let i = 0; i < 6; i++) {
    const task = await agents.converse(
      chat.post("New message " + i, session),
      signal,
    );
    expect(task.model.provider).toBe("Local");
    await agents.dispatch(task.id, task.digest, signal, session);
    await vi.waitFor(() => expect(task.status).toBe("completed"));
  }
  expect(sent).toHaveLength(6);
  expect(sent.join("")).not.toContain("private earlier text");
  expect(sent[5]).toContain("New message 0");
  expect(sent[5]).toContain("Test response");
  agents.disconnect(true, true);
  expect(chat.state.session).toBeUndefined();
  expect(() => chat.post("later", session)).toThrow();
});
it.each([
  "expired",
  "changed settings",
  "stopped",
  "wrong id",
  "missing model",
])("blocks an automatic reply after %s", async (reason) => {
  const session = startChat();
  const task = await agents.converse(
    agents.chat.post("No fallback", session),
    signal,
  );
  if (reason === "expired")
    vi.spyOn(Date, "now").mockReturnValue(agents.chat.session!.expires!);
  if (reason === "changed settings")
    agents.chat.save(settings.parse({ primary: remote }));
  if (reason === "stopped") agents.clear();
  if (reason === "missing model") available = false;
  const result = agents.dispatch(
    task.id,
    task.digest,
    signal,
    reason === "wrong id" ? randomUUID() : session,
  );
  if (reason === "missing model") await result;
  else await expect(result).rejects.toThrow();
  expect(sent).toHaveLength(0);
});
it("separates conversation, planning, research and execution without launching work", () => {
  expect(
    ["Hello", "Plan my day", "Look up this topic", "Delegate tests"].map(
      intent,
    ),
  ).toEqual(["conversation", "planning", "research", "execution"]);
  for (let i = 0; i < 8; i++) agents.chat.post("Discuss topic " + i);
  expect(agents.chat.state.summary).toContain("topic 0");
  expect(core.view().history).toHaveLength(0);
  expect(sent).toHaveLength(0);
  expect(() => agents.chat.post("password=private")).toThrow();
});
it("checks personal and project access independently for discovery and dispatch", async () => {
  const chat = agents.chat;
  const task = await agents.converse(chat.post("Hello"), signal);
  const args = { project: null, id: task.id };
  const allowed = (op: string, workspace: boolean, personal = false) =>
    modelAccessAllowed(
      { op, args: { ...args, personal } },
      chat,
      agents.state.tasks,
      workspace,
    );
  expect(allowed("agentDispatch", true)).toBe(false);
  expect(allowed("agentCatalog", true, true)).toBe(false);
  chat.personalEnabled = true;
  expect(allowed("agentDispatch", false)).toBe(true);
  expect(allowed("agentCatalog", false, true)).toBe(true);
  expect(allowed("agentCatalog", false)).toBe(false);
  expect(allowed("agentPreview", false)).toBe(false);
  expect(allowed("agentRemember", false)).toBe(false);
  agents.disconnect(false, false);
  expect(agents.state.tasks).toContain(task);
  agents.disconnect(true, true);
  expect(agents.state.tasks).toHaveLength(0);
  await expect(agents.dispatch(task.id, task.digest, signal)).rejects.toThrow();
  expect(sent).toHaveLength(0);
});
it("maintains history, preferences and permissions across provider changes", async () => {
  const chat = agents.chat;
  chat.save(settings.parse({ context: "Be concise", primary: local }));
  const a = await agents.converse(chat.post("Hello"), signal);
  expect(a.model.id).toBe("small");
  await agents.dispatch(a.id, a.digest, signal);
  await vi.waitFor(() => expect(a.status).toBe("completed"));
  chat.save({ ...chat.state.settings, primary: remote });
  const b = await agents.converse(chat.post("Follow up"), signal);
  expect(b.wire).toContain("Test response");
  expect(b.wire).toContain("Be concise");
  expect(b.model.id).toBe("large");
  core.authority.block("local", "context", "Compatible");
  await expect(agents.dispatch(b.id, b.digest, signal)).rejects.toThrow();
  expect(sent).toHaveLength(1);
  chat.search = "response";
  expect(chat.state.turns).toHaveLength(1);
});
it("rechecks edited prompts and never retries without new consent", async () => {
  const chat = agents.chat;
  chat.save(settings.parse({ primary: local, fallback: remote }));
  const id = chat.post("Question");
  const a = await agents.converse(id, signal);
  chat.revise(id, "Edited", "Short answer");
  const b = await agents.converse(id, signal);
  await expect(agents.dispatch(a.id, a.digest, signal)).rejects.toThrow();
  expect(b.wire).toContain("Short answer");
  available = false;
  await agents.dispatch(b.id, b.digest, signal);
  expect(agents.state.tasks.at(-1)).toMatchObject({
    status: "preview",
    model: remote,
    turn: id,
  });
  expect(sent).toEqual([]);
});
it("keeps a failed request locally if the only fallback is blocked", async () => {
  agents.chat.save(settings.parse({ primary: local, fallback: remote }));
  core.authority.block("local", "model", "Compatible");
  const t = await agents.converse(agents.chat.post("Help"), signal);
  available = false;
  await agents.dispatch(t.id, t.digest, signal);
  expect(t.status).toBe("failed");
  expect(agents.state.tasks).toHaveLength(1);
  expect(agents.chat.state.turns[0].answer).toBeNull();
  expect(sent).toEqual([]);
});
it("retrieves the relevant worker closure and protects workspace boundaries", async () => {
  const folder = join(home, "project");
  mkdirSync(folder);
  copyFileSync(
    "Relay-Codex-Kit/relay-briefs/playback.og",
    join(folder, "playback.og"),
  );
  agents.chat.post("personal question");
  const project = (await core.handle({ op: "pick", args: {} }, folder))
    .project!;
  const global = await agents.converse(
    agents.chat.post("What is backward seek behavior?"),
    signal,
  );
  expect(global.wire).toContain("personal question");
  expect(global.wire).not.toContain("timing-contract");
  agents.changeChat(project);
  expect(agents.state.tasks).toHaveLength(0);
  const id = agents.chat.post("Explain backward seek behavior");
  const a = await agents.converse(id, signal);
  expect(a.wire).toContain("seek-behavior");
  expect(a.wire).toContain("timing-contract");
  expect(a.wire).not.toMatch(/theme|REVIEWER_ONLY|personal question/);
  agents.chat.save(settings.parse({ memory: false }));
  const next = await agents.converse(id, signal);
  expect(next.wire).not.toContain("timing-contract");
  agents.changeChat(null);
  core.forget(project);
  expect(agents.chat.state.turns.map((t) => t.question)).toEqual([
    "What is backward seek behavior?",
    "personal question",
  ]);
  expect(
    core.rows("SELECT id FROM core_turns WHERE project=?", project),
  ).toHaveLength(0);
});
it("rejects insecure destinations, untrusted model identifiers and tool frames", async () => {
  expect(() => new CompatibleProvider("http://foreign.invalid/v1")).toThrow();
  expect(
    () => new CompatibleProvider("https://user:secret@example.invalid/v1"),
  ).toThrow();
  const provider = new CompatibleProvider(
    "http://127.0.0.1:8080/v1",
    undefined,
    async () =>
      new Response(
        'data: {"choices":[{"delta":{"tool_calls":[{}]},"finish_reason":"tool_calls"}]}\n',
      ),
  );
  const model = agents.state.catalogs[0].models[0];
  expect(agents.state.catalogs[0].models).toHaveLength(1);
  expect(() => provider.create({ ...model, id: "not a model" })).toThrow();
  const run = provider.create(model).runTurn("Example");
  await expect(run[Symbol.asyncIterator]().next()).rejects.toThrow();
});

it("uses one personal history and profile across projects without merging previous chats", async () => {
  const { chat } = agents;
  chat.save(settings.parse({ context: "Short replies", primary: local }));
  const pick = async (name: string) => {
    const path = join(home, name);
    mkdirSync(path);
    agents.clearProject(true);
    return (await core.handle({ op: "pick", args: {} }, path)).project!;
  };
  const first = await pick("first");
  chat.post("First personal message");
  core.run(
    "INSERT INTO settings VALUES(?,?)",
    "conversation:" + first,
    JSON.stringify(settings.parse({ context: "Old private preference" })),
  );
  agents.changeChat(first);
  expect(chat.state.previousSettings?.context).toBe("Old private preference");
  expect(chat.state.settings.context).toBe("Short replies");
  for (let i = 0; i < 9; i++) chat.post("Private project " + i);
  expect(chat.state.summary).toContain("Private project");
  const second = await pick("second");
  expect(chat.state.linked).toBeNull();
  expect(chat.state.previousSettings).toBeUndefined();
  expect(chat.state.settings.primary).toEqual(local);
  const prompt = chat.compile(chat.post("Follow up"));
  expect(JSON.stringify(prompt)).toContain("First personal message");
  expect(JSON.stringify(prompt)).not.toMatch(
    /Private project|Old private preference/,
  );
  expect(() => chat.link(first)).toThrow();
  agents.changeChat(second);
  expect(chat.state.turns).toHaveLength(0);
  agents.clearProject(true);
  core.select(first);
  agents.changeChat(first);
  expect(chat.state.turns).toHaveLength(9);
  agents.changeChat(null);
  await core.handle({ op: "revoke", args: { project: first } });
  expect(chat.state.turns).toHaveLength(2);
  expect(chat.state.settings.context).toBe("Short replies");
});
it("does not lift personal or workspace blocks on a project switch", async () => {
  core.authority.block("local", "context", "Local");
  const path = join(home, "project");
  mkdirSync(path);
  const id = (await core.handle({ op: "pick", args: {} }, path)).project!;
  core.authority.block(id, "model", "Compatible");
  await expect(
    agents.converse(agents.chat.post("Hello"), signal),
  ).rejects.toThrow(/eligible/);
  expect(sent).toEqual([]);
});
it("keeps a local chat until close without persisting it", async () => {
  agents.chat.personalEnabled = true;
  const args = {
    model: local,
    endpoint: "http://127.0.0.1:8080/v1",
    settings: agents.chat.state.settings,
  };
  expect(() => agents.startChat({ ...args, duration: "always" })).toThrow();
  agents.startChat({ ...args, duration: "until-close" });
  const id = agents.chat.session!.id;
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31 * 60000);
  expect(agents.chat.session).toMatchObject({ id, expires: null });
  const restarted = new Delegation(core, []);
  await restarted.restoreChat();
  expect(restarted.chat.session).toBeUndefined();
  expect(restarted.chat.remembered).toBeUndefined();
});
it("preserves legacy hash shape and routes ordered fallback chains", async () => {
  const legacy = settings.parse({});
  expect("fallbacks" in legacy).toBe(false);
  expect(
    fallbackChain(settings.parse({ primary: local, fallback: remote })),
  ).toEqual([remote]);
  expect(
    fallbackChain(
      settings.parse({
        primary: local,
        fallback: remote,
        fallbacks: [local, remote, remote],
      }),
    ),
  ).toEqual([remote]);
  available = false;
  await agents.discover("Local", signal);
  agents.chat.personalEnabled = true;
  agents.chat.save(
    settings.parse({
      primary: local,
      fallback: remote,
      fallbacks: [remote],
    }),
  );
  const turn = await agents.converse(agents.chat.post("Hello backup"), signal);
  expect(turn.model).toMatchObject(remote);
  expect(turn.routeReason).toBe("fallback");
  const chained = new Delegation(core, [
    new CompatibleProvider("http://127.0.0.1:8080/v1", undefined, async () => {
      return new Response(null, { status: 429 });
    }),
    new CompatibleProvider(
      "https://example.invalid/v1",
      undefined,
      async (url) =>
        String(url).endsWith("/models")
          ? Response.json({
              data: [
                { id: "large", context_length: 8192 },
                { id: "second", context_length: 8192 },
              ],
            })
          : new Response(null, { status: 500 }),
    ),
  ]);
  await chained.discover("Compatible", signal);
  chained.chat.personalEnabled = true;
  chained.chat.save(
    settings.parse({
      primary: local,
      fallback: { provider: "Compatible", id: "second" },
      fallbacks: [
        { provider: "Compatible", id: "second" },
        { provider: "Compatible", id: "large" },
      ],
    }),
  );
  const ordered = await chained.converse(
    chained.chat.post("Hello ordered"),
    signal,
  );
  expect(ordered.model).toMatchObject({ provider: "Compatible", id: "second" });
  expect(ordered.routeReason).toBe("fallback");
  chained.clear();
});
