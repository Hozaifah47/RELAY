import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Gateway, eligible } from "../../src/core/gateway";
import {
  type ModelAdapter,
  ModelError,
  fixture,
  spaceAdapter,
} from "../../src/core/adapters/model";
import { type Model, spaces } from "../../src/shared/gateway";
import { request, validate } from "../../src/shared/protocol";
import { Store } from "../../src/core/store";
import { hash } from "../../src/core/files";

const signal = new AbortController().signal;
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
let db: Store, root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "relay-model-"));
  db = new Store(root, "migrations");
});
afterEach(() => {
  vi.restoreAllMocks();
  db.db.close();
  rmSync(root, { recursive: true, force: true });
});
const chat: Model = {
  provider: "chat",
  id: "test",
  destination: "https://chat.invalid",
  revision: "1",
  credential: "none",
  cost: "free",
  inputBytes: 100,
  streaming: true,
};
const transport = (override: Partial<ModelAdapter> = {}): ModelAdapter => ({
  provider: "chat",
  discover: async () => chat,
  encode: (text) => JSON.stringify({ message: text }),
  async *stream() {
    yield { text: "result", final: true };
  },
  ...override,
});
async function prepared(adapter = transport(), timeout = 3000) {
  const g = new Gateway(db, [adapter, fixture], timeout);
  g.privacy(false);
  await g.discover("chat", signal);
  await g.preview("chat", "private message", signal);
  return g;
}
function approval(g: Gateway) {
  const { digest, turn } = g.state.current!;
  return { digest, turn };
}

it("requires main-process consent and refuses arbitrary hosts, keys, fallback and unscoped input", () => {
  for (const extra of [
    { url: "http://localhost" },
    { credential: "key" },
    { fallback: "paid" },
    { cap: 1 },
    { tools: [] },
    { memory: ["node"] },
    { prompt: "hf_123456789012" },
    { prompt: "api_key=hidden" },
  ])
    expect(() =>
      validate("modelPreview", {
        project: null,
        prompt: "test",
        provider: "chat",
        ...extra,
      }),
    ).toThrow();
  for (const cmd of [
    { op: "modelDiscover", args: { provider: "chat", project: null } },
    {
      op: "modelSend",
      args: { turn: randomUUID(), project: null, digest: hash("test") },
    },
  ]) {
    const req = { ...cmd, id: randomUUID() };
    expect(request.safeParse(req).success).toBe(false);
    expect(request.safeParse({ ...req, grant: "day" }).success).toBe(false);
    expect(request.safeParse({ ...req, grant: "once" }).success).toBe(true);
  }
});
it("blocks network discovery under local-only and explicit denial", async () => {
  const discover = vi.fn(async () => chat);
  const g = new Gateway(db, [transport({ discover })]);
  await expect(g.discover("chat", signal)).rejects.toThrow(/policy/);
  g.privacy(false);
  db.authority.block("local", "model", "chat");
  await expect(g.discover("chat", signal)).rejects.toThrow(/policy/);
  expect(discover).not.toHaveBeenCalled();
});
it.each(["paid", "unknown"] as const)(
  "rejects %s prices and unsupported caps",
  async (cost) => {
    expect(() => eligible(chat, false, 2)).toThrow(/policy/);
    await expect(
      prepared(transport({ discover: async () => ({ ...chat, cost }) })),
    ).rejects.toThrow(/policy/);
  },
);
it("refuses zero quota before dispatch, without fallback", async () => {
  const stream = vi.fn(transport().stream);
  const discover = vi
    .fn(async () => chat)
    .mockResolvedValueOnce(chat)
    .mockResolvedValue({ ...chat, quota: 0 });
  const g = await prepared(transport({ discover, stream }));
  await g.send(approval(g));
  expect(stream).not.toHaveBeenCalled();
  expect(g.state.current?.failure).toBe("quota");
  expect(g.state.current?.events).toHaveLength(1);
});
it("binds session-only credentials to a single turn and destination and never logs them", async () => {
  const secret = "SYNTHETIC_MARKER";
  const g = await prepared(
    transport({
      discover: async () => ({ ...chat, credential: "required" }),
      async *stream({ credential }) {
        yield { text: credential === secret ? "ok" : "missing", final: true };
      },
    }),
  );
  const a = approval(g);
  const c = { secret, turn: a.turn, destination: chat.destination };
  expect(() => g.send(a)).toThrow(/credentials/);
  expect(() => g.send(a, { ...c, turn: randomUUID() })).toThrow(/credentials/);
  expect(() => g.send(a, { ...c, destination: "other" })).toThrow(
    /credentials/,
  );
  await g.send(a, c);
  expect(g.state.output).toBe("ok");
  expect(() => g.send(a, c)).toThrow();
  expect(JSON.stringify(g.state)).not.toContain(secret);
  expect(JSON.stringify(db.rows("SELECT * FROM model_receipts"))).not.toContain(
    "private message",
  );
});
it("reassigns only from a new scoped preview and rejects stale or altered approvals", async () => {
  const g = await prepared();
  const old = approval(g);
  expect(() => g.send({ ...old, digest: hash("other") })).toThrow();
  await g.preview("fixture", "new packet", signal);
  expect(g.state.wire).not.toContain("private message");
  expect(g.state.current?.turn).not.toBe(old.turn);
  expect(() => g.send(old)).toThrow();
  const a = approval(g);
  await g.send(a);
  expect(g.state.current?.acknowledgment).toBe(a.digest);
  expect(g.state.current?.events.map((e) => e.stage)).toEqual([
    "preview",
    "dispatch",
    "sent, unconfirmed",
    "confirmed",
  ]);
  expect(g.state.chunks).toBe(4);
  expect(g.state.current?.usage).toEqual({});
  expect(g.state.history.find((r) => r.turn === old.turn)?.status).toBe(
    "cancelled",
  );
});
it("distinguishes usage, estimates and mismatched acknowledgments", async () => {
  const g = await prepared(
    transport({
      async *stream({ turn }) {
        yield {
          text: "ok",
          usage: { input: 40, output: 0 },
          ack: { turn, digest: hash("wrong") },
          final: true,
        };
      },
    }),
  );
  await g.send(approval(g));
  expect(g.state.current?.estimate).toBeGreaterThan(0);
  expect(g.state.current?.usage).toEqual({ input: 40, output: 0 });
  expect(g.state.current?.events.at(-1)?.stage).toBe("sent, unconfirmed");
});
it("stops when the deployment changes between review and dispatch", async () => {
  const stream = vi.fn(transport().stream);
  const g = await prepared(
    transport({
      stream,
      discover: vi
        .fn(async () => ({ ...chat, revision: "2" }))
        .mockResolvedValueOnce(chat),
    }),
  );
  await g.send(approval(g));
  expect(stream).not.toHaveBeenCalled();
  expect(g.state.current?.failure).toBe("policy");
});
it("retries a safe catalog read once and never retries a POST", async () => {
  const discover = vi
    .fn(async () => chat)
    .mockRejectedValueOnce(new ModelError("unavailable"));
  const stream = vi.fn(async function* () {
    yield { text: "partial" };
    throw new ModelError("unavailable");
  });
  const g = await prepared(transport({ discover, stream }));
  await g.send(approval(g));
  expect(discover).toHaveBeenCalledTimes(3);
  expect(stream).toHaveBeenCalledTimes(1);
  expect(g.state.output).toBeUndefined();
  expect(g.state.current?.failure).toBe("unavailable");
});
it("times out an unresponsive transport and ignores late output", async () => {
  const pending = deferred();
  const g = await prepared(
    transport({
      async *stream() {
        await pending.promise;
        yield { text: "late", final: true };
      },
    }),
    40,
  );
  await g.send(approval(g));
  pending.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  expect(g.state.current?.failure).toBe("timeout");
  expect(g.state.output).toBeUndefined();
});
it("cancels a stream and rejects a late reply after a privacy change", async () => {
  const gate = deferred(),
    entered = deferred();
  const g = await prepared(
    transport({
      async *stream() {
        entered.resolve();
        await gate.promise;
        yield { text: "late", final: true };
      },
    }),
  );
  const work = g.send(approval(g));
  await entered.promise;
  g.privacy(true);
  gate.resolve();
  await work;
  expect(g.state.history[0].status).toBe("cancelled");
  expect(g.state.output).toBeUndefined();
  expect(g.state.models).toEqual([]);
});
it("rechecks revocation at dispatch and withholds split secrets", async () => {
  const g = await prepared(
    transport({
      async *stream() {
        yield { text: "api_" };
        yield { text: "api_key=marker", final: true };
      },
    }),
  );
  await g.send(approval(g));
  expect(g.state.current?.failure).toBe("sensitive content");
  expect(JSON.stringify(g.state)).not.toContain("marker");
  await g.preview("chat", "safe", signal);
  db.authority.block("local", "model");
  expect(() => g.send(approval(g))).toThrow(/policy/);
});
it("records interrupted dispatch without replaying or retaining prompt text across restart", async () => {
  const g = await prepared();
  const r = g.state.current!;
  db.run(
    "UPDATE model_receipts SET payload=?",
    JSON.stringify({ ...r, status: "running" }),
  );
  db.db.close();
  db = new Store(root, "migrations");
  const restored = new Gateway(db);
  expect(restored.state.history[0].failure).toBe("interrupted");
  expect(restored.state.localOnly).toBe(true);
  expect(JSON.stringify(restored.state)).not.toContain("private message");
  expect(() => restored.send(approval(g))).toThrow();
});

function responseFor(
  key: keyof typeof spaces,
  url: string,
  sha = spaces[key].revision as string,
) {
  const c = spaces[key];
  if (url === "https://huggingface.co/api/spaces/" + c.space)
    return Response.json({
      id: c.space,
      sha,
      host: c.host,
      sdk: "gradio",
      models: [c.id],
      private: false,
      gated: false,
      disabled: false,
      runtime: { stage: "RUNNING", sha, devMode: false },
    });
  if (url === c.host + "/gradio_api/info")
    return Response.json({
      named_endpoints: {
        ["/" + c.endpoint]: {
          api_visibility: "public",
          parameters: c.parameters.map((parameter_name) => ({
            parameter_name,
          })),
        },
      },
    });
}
it.each(["chat", "translate"] as const)(
  "parses fragmented %s events and issues exactly one anonymous submission",
  async (key) => {
    const c = spaces[key],
      base = c.host + "/gradio_api/call/" + c.endpoint;
    const http = vi.fn(async (url: string, init: RequestInit) => {
      expect(init.credentials).toBe("omit");
      expect(init.redirect).toBe("error");
      const metadata = responseFor(key, url);
      if (metadata) return metadata;
      if (url === base) {
        expect(init.method).toBe("POST");
        expect(init.headers).toEqual({ "Content-Type": "application/json" });
        expect(JSON.parse(String(init.body)).data).toEqual(
          key === "chat" ? ["hello", "", 256, 0.6, 0.9, 50, 1.2] : ["hello"],
        );
        return Response.json({ event_id: "job" });
      }
      expect(url).toBe(base + "/job");
      const bytes = new TextEncoder().encode(
        'event: heartbeat\ndata: null\n\nevent: generating\ndata: ["part"]\n\nevent: complete\r\ndata: ["café"]\r\n\r\n',
      );
      return new Response(
        new ReadableStream({
          start(controller) {
            for (const b of bytes) controller.enqueue(Uint8Array.of(b));
            controller.close();
          },
        }),
      );
    });
    const g = new Gateway(db, [spaceAdapter(key, http)]);
    g.privacy(false);
    await g.discover(key, signal);
    await g.preview(key, "hello", signal);
    await g.send(approval(g));
    expect(g.state.output).toBe("café");
    expect(g.state.current?.status).toBe("completed");
    expect(http).toHaveBeenCalledTimes(6);
    expect(g.state.current?.acknowledgment).toBeUndefined();
  },
);
it.each([
  [429, "rate limit"],
  [402, "quota"],
  [401, "credentials"],
  [503, "unavailable"],
] as const)(
  "normalizes HTTP %i and does not resubmit",
  async (status, kind) => {
    const http = vi.fn(
      async (url: string) =>
        responseFor("chat", url) ??
        new Response("secret upstream body", {
          status,
          headers: { "retry-after": "19" },
        }),
    );
    const g = await prepared(spaceAdapter("chat", http));
    await g.send(approval(g));
    expect(g.state.current?.failure).toBe(kind);
    if (status === 429) expect(g.state.current?.retryAfter).toBe(19);
    expect(http).toHaveBeenCalledTimes(5);
    expect(JSON.stringify(g.state)).not.toContain("secret upstream body");
  },
);
it("does not follow a substituted event URL or use changed Space code", async () => {
  const bad = spaceAdapter("chat", async (url) =>
    responseFor("chat", url, "other")!,
  );
  await expect(prepared(bad)).rejects.toThrow(/policy/);
  const g = await prepared(
    spaceAdapter(
      "chat",
      async (url) =>
        responseFor("chat", url) ?? Response.json({ event_id: "../other" }),
    ),
  );
  await g.send(approval(g));
  expect(g.state.current?.failure).toBe("invalid response");
});
it("expires preview authority before dispatch and requires fresh model metadata", async () => {
  const g = await prepared();
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now + 120001);
  expect(() => g.send(approval(g))).toThrow(/Review/);
  clock.mockReturnValue(now + 300001);
  await expect(g.preview("chat", "try again", signal)).rejects.toThrow(
    /catalog/,
  );
});
