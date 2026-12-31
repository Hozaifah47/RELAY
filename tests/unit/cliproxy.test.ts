import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import {
  CompatibleProvider,
  configuredProviders,
} from "../../src/core/adapters/compatible";
import { Delegation } from "../../src/core/delegation";
import { Relay } from "../../src/core/relay";
import { settings } from "../../src/shared/conversation";

const base = "http://127.0.0.1:8317/v1";
const address = "cliproxy+" + base;
const key = "fixture-client-key";
const signal = new AbortController().signal;
const primary = { provider: "Compatible", id: "demo/chat" };
const models = () =>
  Response.json({ data: [primary, primary, { id: key }, { id: "bad id" }] });
afterEach(() => {
  vi.unstubAllEnvs();
});

it("opts in through the desktop allowlist and keeps the local and CLI routes separate", () => {
  vi.stubEnv("RELAY_COMPATIBLE_URL", address);
  vi.stubEnv("RELAY_COMPATIBLE_KEY", key);
  const [proxy, local] = configuredProviders();
  expect(process.env.RELAY_COMPATIBLE_KEY).toBeUndefined();
  expect(proxy.initial).toMatchObject({
    provider: "Compatible",
    endpoint: base,
    status: "unchecked",
  });
  expect(proxy.keyedApi).toBe(false);
  expect(local.initial).toMatchObject({
    provider: "Local",
    endpoint: "http://127.0.0.1:11434/v1",
  });
  expect(configuredProviders()).toEqual([]);
  vi.stubEnv("RELAY_COMPATIBLE_URL", base);
  expect(configuredProviders()[0].initial.provider).toBe("Local");
  expect(
    new CompatibleProvider("cliproxy+https://[::1]:8317/v1", key).initial
      .provider,
  ).toBe("Compatible");
});

it.each([
  "https://example.org:8317/v1",
  "http://localhost:8317/v1",
  "http://127.1:8317/v1",
  "http://127.0.0.1:0/v1",
  "http://127.0.0.1:11434/v1",
  "http://127.0.0.1/v1",
  "http://user@127.0.0.1:8317/v1",
  base + "?key=x",
  base + "#fragment",
  base + "/../v1",
  base + "/management",
  "http://127.0.0.1:8317/v0/management",
])("rejects untrusted or ambiguous proxy address %s", (url) => {
  expect(() => new CompatibleProvider("cliproxy+" + url, key)).toThrow();
});
it.each(["", "bad key", "bad\nkey", "x".repeat(513)])(
  "rejects invalid credentials",
  (value) => {
    expect(() => new CompatibleProvider(address, value)).toThrow();
  },
);

it.each(["complete", "cancel"])(
  "reviews and rechecks one inference request before %s",
  async (scenario) => {
    const calls: string[] = [];
    let active: AbortSignal | undefined;
    const proxy = new CompatibleProvider(address, key, async (url, init) => {
      expect(init?.redirect).toBe("error");
      expect(init?.credentials).toBe("omit");
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        "Bearer " + key,
      );
      calls.push(init?.method + " " + url);
      if (url === base + "/models") return models();
      const body = JSON.parse(String(init?.body));
      expect(body).toEqual({
        model: primary.id,
        messages: [{ role: "user", content: expect.stringContaining("Hello") }],
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: 1024,
      });
      active = init!.signal!;
      if (scenario === "cancel")
        return new Promise<Response>((_, reject) =>
          active!.addEventListener("abort", () => reject(active!.reason), {
            once: true,
          }),
        );
      return new Response(
        'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"total_tokens":19}}\n\ndata: [DONE]\n\n',
      );
    });
    const home = mkdtempSync(join(tmpdir(), "relay-cliproxy-"));
    const core = new Relay(home, "migrations");
    const agents = new Delegation(core, [proxy]);
    try {
      await agents.discover(primary.provider, signal);
      expect(agents.state.catalogs[0].models).toHaveLength(1);
      agents.chat.save(settings.parse({ primary }));
      const task = await agents.converse(agents.chat.post("Hello"), signal);
      await expect(agents.dispatch(task.id, "wrong", signal)).rejects.toThrow();
      expect(calls).toEqual(["GET " + base + "/models"]);
      await agents.dispatch(task.id, task.digest, signal);
      await vi.waitFor(() => expect(active).toBeDefined());
      if (scenario === "cancel") {
        agents.cancel(task.id);
        expect(active!.aborted).toBe(true);
        expect(task.status).toBe("cancelled");
      } else {
        await vi.waitFor(() => expect(task.status).toBe("completed"));
        expect(task).toMatchObject({ output: "Hello", tokens: 19 });
      }
      expect(calls).toEqual([
        "GET " + base + "/models",
        "GET " + base + "/models",
        "POST " + base + "/chat/completions",
      ]);
      expect(JSON.stringify(agents.state)).not.toContain(key);
    } finally {
      agents.clear();
      core.db.close();
      rmSync(home, { recursive: true, force: true });
    }
  },
);

it.each([
  [401, "signed out"],
  [403, "signed out"],
  [402, "quota"],
  [429, "rate limit"],
  [503, "unavailable"],
] as const)(
  "maps HTTP %i without disclosing the body",
  async (status, expected) => {
    const proxy = new CompatibleProvider(
      address,
      key,
      async () => new Response(key, { status }),
    );
    const result = await proxy.discover(signal);
    expect(result.status).toBe(expected);
    expect(JSON.stringify(result)).not.toContain(key);
  },
);

it.each([
  'data: {"choices":[],"error":{"message":"private"}}\n',
  'data: {"choices":[{"delta":{"tool_calls":[{}]}}]}\n',
  'data: {"choices":[{"delta":{"content":"fixture-"}}]}\ndata: {"choices":[{"delta":{"content":"client-key"}}]}\n',
  "data: [DONE]\n",
])("rejects unsafe or incomplete streams", async (frame) => {
  const proxy = new CompatibleProvider(address, key, async (url) =>
    url === base + "/models" ? models() : new Response(frame),
  );
  const model = (await proxy.discover(signal)).models[0];
  const turn = proxy.create(model).runTurn("Hello");
  await expect(turn[Symbol.asyncIterator]().next()).rejects.toThrow();
});

it("never follows an inference redirect to a management endpoint", async () => {
  const paths: string[] = [];
  const server = createServer((req, res) => {
    paths.push(req.url!);
    if (req.url === "/v1/models") {
      res.end(JSON.stringify({ data: [primary] }));
      return;
    }
    res.writeHead(307, { Location: "/v0/management" }).end();
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const bound = server.address();
    if (!bound || typeof bound === "string")
      throw Error("Expected loopback port");
    const proxy = new CompatibleProvider(
      "cliproxy+http://127.0.0.1:" + bound.port + "/v1",
      key,
    );
    const model = (await proxy.discover(signal)).models[0];
    const turn = proxy.create(model).runTurn("Fixture");
    await expect(turn[Symbol.asyncIterator]().next()).rejects.toMatchObject({
      kind: "unavailable",
    });
    expect(paths).toEqual(["/v1/models", "/v1/chat/completions"]);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
