import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Relay } from "../../src/core/relay";
import { intent } from "../../src/core/conversation";
import { Delegation } from "../../src/core/delegation";
import { CompatibleProvider } from "../../src/core/adapters/compatible";
import { settings } from "../../src/shared/conversation";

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
  agents.clear();
  core.db.close();
  rmSync(home, { recursive: true, force: true });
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
  const id = agents.chat.post("Explain backward seek behavior");
  const a = await agents.converse(id, signal);
  expect(a.wire).toContain("seek-behavior");
  expect(a.wire).toContain("timing-contract");
  expect(a.wire).not.toMatch(/theme|REVIEWER_ONLY|personal question/);
  agents.chat.save(settings.parse({ memory: false }));
  const next = await agents.converse(id, signal);
  expect(next.wire).not.toContain("timing-contract");
  core.forget(project);
  expect(agents.chat.state.turns.map((t) => t.question)).toEqual([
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
