import * as acp from "@agentclientprotocol/sdk";
import { isDeepStrictEqual } from "node:util";
import { expect, it, vi } from "vitest";
import { z } from "zod";
import { Acp } from "../../src/core/adapters/acp";
import { discover } from "../../src/main/discovery";

const results: unknown[] = [];
vi.mock(import("@agentclientprotocol/sdk"), async (importOriginal) => {
  const sdk = await importOriginal();
  return {
    ...sdk,
    ndJsonStream: (...args: Parameters<typeof sdk.ndJsonStream>) =>
      observeStartup(sdk.ndJsonStream(...args), results),
  };
});

const requests = [
  {
    method: "initialize",
    params: { protocolVersion: acp.PROTOCOL_VERSION, clientCapabilities: {} },
  },
  { method: "session/new", params: { cwd: "/tmp/work", mcpServers: [] } },
];

// Inspect the installed adapter's actual transport. Only the two startup
// requests may reach the CLI, even if the adapter starts sending more.
function observeStartup(stream: acp.Stream, results: unknown[]) {
  const writer = stream.writable.getWriter();
  let sent = 0;
  let pending: acp.JsonRpcId | undefined;
  const guarded: acp.Stream = {
    writable: new WritableStream({
      write(message) {
        if (
          !("method" in message) ||
          !("id" in message) ||
          message.id === null ||
          pending !== undefined ||
          sent >= requests.length ||
          !isDeepStrictEqual(message, {
            jsonrpc: "2.0",
            id: message.id,
            ...requests[sent],
          })
        )
          throw Error("Unexpected request during OpenCode preflight.");
        sent++;
        pending = message.id;
        return writer.write(message);
      },
      close: () => writer.close(),
      abort: () => writer.abort(),
    }),
    readable: stream.readable.pipeThrough(
      new TransformStream({
        transform(message, controller) {
          if (
            "result" in message &&
            pending !== undefined &&
            message.id === pending
          ) {
            results.push(message.result);
            pending = undefined;
          }
          controller.enqueue(message);
        },
      }),
    ),
  };
  return guarded;
}

const empty = z.strictObject({});
const initialized = z.strictObject({
  protocolVersion: z.literal(acp.PROTOCOL_VERSION),
  agentInfo: z.strictObject({ name: z.string(), version: z.string() }),
  authMethods: z.array(z.unknown()),
  agentCapabilities: z.strictObject({
    loadSession: z.boolean(),
    mcpCapabilities: z.strictObject({ http: z.boolean(), sse: z.boolean() }),
    promptCapabilities: z.strictObject({
      embeddedContext: z.boolean(),
      image: z.boolean(),
    }),
    sessionCapabilities: z.strictObject({
      additionalDirectories: empty,
      close: empty,
      delete: empty,
      fork: empty,
      list: empty,
      resume: empty,
    }),
    _meta: z.strictObject({ "opencode/child-session-updates": z.boolean() }),
  }),
  _meta: z.strictObject({
    steering: z.strictObject({ supported: z.boolean() }),
  }),
});
const opened = z.strictObject({
  sessionId: z.string(),
  configOptions: z
    .array(
      z.strictObject({
        id: z.enum(["model", "mode"]),
        name: z.string(),
        category: z.string(),
        type: z.literal("select"),
        currentValue: z.string(),
        options: z.array(z.unknown()),
      }),
    )
    .length(2)
    .refine((options) => new Set(options.map((o) => o.id)).size === 2),
});

it("checks installed OpenCode startup without allowing a prompt or account access", async () => {
  const installed = discover(undefined, undefined, "opencode");
  if (!installed) throw Error("OpenCode is required.");
  results.length = 0;
  const cli = new Acp("OpenCode", "/tmp", installed);
  const timer = setTimeout(() => cli.close(), 15000);
  try {
    const session = await cli.openEmpty(() => {});
    expect(cli.probe().capabilities).toEqual([]);
    expect(results).toHaveLength(2);
    if (!initialized.safeParse(results[0]).success)
      throw Error(
        "OpenCode startup capabilities changed. Review tool restrictions before updating the preflight.",
      );
    const options = opened.safeParse(results[1]);
    if (!options.success || options.data.sessionId !== session.session)
      throw Error(
        "OpenCode session settings changed. Review the new settings before updating the preflight.",
      );
    console.log(
      "OpenCode",
      installed.version,
      "· mode and model only · no prompt sent · effective tool restrictions unconfirmed · native accounts blocked",
    );
  } finally {
    clearTimeout(timer);
    cli.close();
    results.length = 0;
  }
}, 20000);

it("keeps an extra request off the preflight transport", async () => {
  const sent: acp.AnyMessage[] = [];
  const peer = new TransformStream<acp.AnyMessage, acp.AnyMessage>();
  const stream = observeStartup(
    {
      readable: peer.readable,
      writable: new WritableStream({
        write(message) {
          sent.push(message);
        },
      }),
    },
    [],
  );
  const writer = stream.writable.getWriter();
  const replies = peer.writable.getWriter();
  const reader = stream.readable.getReader();
  for (const [id, request] of requests.entries()) {
    await writer.write({ jsonrpc: "2.0", id, ...request });
    await replies.write({ jsonrpc: "2.0", id, result: {} });
    await reader.read();
  }
  await expect(
    writer.write({
      jsonrpc: "2.0",
      id: 2,
      method: "session/prompt",
      params: {},
    }),
  ).rejects.toThrow("Unexpected request");
  expect(sent).toHaveLength(2);
  await replies.close();
});

it("requires distinct model and mode settings and flags new permission metadata", () => {
  const option = (id: string) => ({
    id,
    category: id,
    name: id,
    type: "select",
    currentValue: "example",
    options: [],
  });
  const model = option("model"),
    mode = option("mode");
  const session = { sessionId: "example", configOptions: [model, mode] };
  expect(opened.safeParse(session).success).toBe(true);
  for (const changed of [
    { ...session, permissions: [] },
    { ...session, configOptions: [model] },
    { ...session, configOptions: [model, model] },
    { ...session, configOptions: [model, mode, option("tools")] },
    { ...session, configOptions: [model, { ...mode, _meta: { tools: [] } }] },
  ])
    expect(opened.safeParse(changed).success).toBe(false);
});
