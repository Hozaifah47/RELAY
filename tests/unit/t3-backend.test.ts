import { describe, expect, it, vi } from "vitest";
import { T3CodeBackend } from "../../src/core/adapters/t3-backend";
import type { Cli } from "../../src/core/adapters/t3-cli";
import type { T3Session } from "../../src/core/adapters/t3-mcp";

const endpoint = "http://127.0.0.1:4321/mcp";
const checkedAt = "2026-12-30T10:00:00Z";
const request = {
  requestId: "213c0dd5-03e2-47f4-8b1d-ae232b783bd8",
  provider: "local-codex",
  model: "fixture-model",
  prompt: "Summarize this text.\n  Preserve indentation.",
};
const provider = {
  providerInstanceId: request.provider,
  driverKind: "codex",
  authenticated: true,
  models: [request.model],
};
const modelSelection = { instanceId: request.provider, model: request.model };
const threadId = "thread-1";
const runId = "run-1";
const run = {
  runId,
  status: "completed",
  providerInstanceId: request.provider,
  model: request.model,
};
const reply = { runId, createdBy: "agent", text: "Reviewed." };

function fixture({
  url = endpoint,
  connect = false,
  textOnly = true,
  providers = [provider],
}: {
  url?: string;
  connect?: boolean;
  textOnly?: boolean;
  providers?: unknown[];
} = {}) {
  const signal = new AbortController().signal;
  const cli: Cli = async (args) => {
    switch (args.join(" ")) {
      case "--help":
        return "mcp manage MCP\nusage cached usage";
      case "--version":
        return "t3 1.2.3";
      case "mcp --help":
        return "url show URL";
      case "mcp url --help":
        return "--json";
      case "mcp url --json":
        return JSON.stringify({ url, connect });
      case "usage --help":
        return "limits show limits";
      case "usage limits":
        return JSON.stringify({
          accounts: [
            {
              driver: "codex",
              email: "private@example.invalid",
              limits: {
                checkedAt,
                windows: [{ remainingPercent: 80 }, { remainingPercent: 25 }],
              },
            },
            {
              driver: "opencode",
              limits: { checkedAt, windows: [{ remainingPercent: 101 }] },
            },
          ],
        });
      default:
        throw Error("Unexpected CLI request");
    }
  };
  const call = vi.fn<T3Session["call"]>(async (name) => {
    if (name === "orchestrator_capabilities") return { providers };
    if (name === "t3_thread_launch") return { threadId, runId, modelSelection };
    throw Error("Unexpected MCP call");
  });
  const close = vi.fn(async () => {});
  const session: T3Session = {
    textOnly: textOnly ? true : undefined,
    tools: new Map<string, { properties: Record<string, unknown> }>([
      ["orchestrator_capabilities", { properties: {} }],
      [
        "t3_thread_launch",
        {
          properties: {
            title: {},
            clientRequestId: {},
            scratch: {},
            message: {},
            modelSelection: {},
            runtimeMode: { enum: ["approval-required", "auto"] },
          },
        },
      ],
      ["t3_thread_read", { properties: { threadId: {} } }],
      ["t3_thread_interrupt", { properties: { threadId: {}, runId: {} } }],
    ]),
    call,
    close,
  };
  const open = vi.fn();
  const connectSession = vi.fn(async () => session);
  const backend = new T3CodeBackend("", open, cli, connectSession);
  return { backend, signal, open, connectSession, session, call, close };
}

async function launched() {
  const f = fixture();
  await f.backend.connect(f.signal);
  await f.backend.createThread(request, f.signal);
  return f;
}

describe("T3 local discovery", () => {
  it.each([
    [true, "https://remote.invalid/mcp", "remote blocked"],
    [true, endpoint, "remote blocked"],
    [false, "http://remote.invalid:4321/mcp", "incompatible"],
    [false, "http://localhost:4321/mcp", "incompatible"],
  ] as const)(
    "rejects connect=%s at %s before OAuth",
    async (connect, url, status) => {
      const { backend, signal, open, connectSession } = fixture({
        connect,
        url,
      });
      await backend.connect(signal);
      expect(backend.getHealth().status).toBe(status);
      expect(connectSession).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
    },
  );

  it("keeps only bounded cached limits and safe catalog fields", async () => {
    const { backend, signal, connectSession } = fixture({
      providers: [
        {
          ...provider,
          email: "private@example.invalid",
          models: [
            request.model,
            { slug: request.model },
            "sk-abcdefghijkl",
            "bad id",
          ],
          remaining: 3,
        },
        { ...provider, providerInstanceId: "sk-abcdefghijkl" },
      ],
    });
    const diagnostics = await backend.detectInstallation(signal);
    expect(diagnostics.status).toBe("authorization required");
    expect(diagnostics.limits).toEqual([
      { driver: "codex", checked: checkedAt, remaining: 25 },
    ]);
    expect(diagnostics.providers).toEqual([]);
    expect(connectSession).not.toHaveBeenCalled();
    await backend.connect(signal);
    expect(backend.getHealth().providers).toEqual([
      {
        id: request.provider,
        name: "codex",
        models: [request.model],
        auth: "signed in",
        available: true,
        verified: false,
        remaining: undefined,
      },
    ]);
    expect(backend.providers()[0].initial.models).toMatchObject([
      { id: request.model, capabilities: ["text"], remaining: undefined },
    ]);
    expect(JSON.stringify(backend.getHealth())).not.toContain(
      "private@example.invalid",
    );
  });

  it.each([
    ["disabled", { enabled: false }],
    ["unknown authentication", { authenticated: undefined }],
    ["exhausted", { remaining: 0 }],
  ] as const)("withholds a provider with %s access", async (_, change) => {
    const { backend, signal, call } = fixture({
      providers: [{ ...provider, ...change }],
    });
    await backend.connect(signal);
    expect(backend.discoverModels(request.provider)).toEqual([request.model]);
    expect(backend.providers()).toEqual([]);
    await expect(backend.createThread(request, signal)).rejects.toThrow(
      /Unsupported/,
    );
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe("T3 supervised execution", () => {
  it.each(["text-only isolation", "run-scoped cancellation", "read"] as const)(
    "refuses to send without %s",
    async (missing) => {
      const { backend, signal, session, call } = fixture({
        textOnly: missing !== "text-only isolation",
      });
      if (missing === "read") session.tools.delete("t3_thread_read");
      if (missing === "run-scoped cancellation")
        session.tools.set("t3_thread_interrupt", {
          properties: { threadId: {} },
        });
      await backend.connect(signal);
      expect(backend.supports("launch")).toBe(true);
      expect(backend.providers()).toEqual([]);
      await expect(backend.createThread(request, signal)).rejects.toThrow(
        /Unsupported/,
      );
      expect(call).toHaveBeenCalledTimes(1);
    },
  );

  it("sends one supervised scratch request and verifies only a matching reply", async () => {
    const { backend, signal, call } = await launched();
    expect(call).toHaveBeenLastCalledWith(
      "t3_thread_launch",
      {
        clientRequestId: request.requestId,
        title: "RELAY task",
        scratch: true,
        message: request.prompt,
        runtimeMode: "approval-required",
        modelSelection,
      },
      signal,
    );
    await expect(backend.createThread(request, signal)).rejects.toThrow(
      /duplicate/,
    );
    expect(call).toHaveBeenCalledTimes(2);
    expect(backend.getHealth().providers[0].verified).toBe(false);
    call.mockResolvedValueOnce({
      thread: { threadId },
      recentRuns: [run],
      items: [{ ...reply, runId: "other", text: "Unrelated" }, reply],
    });
    await expect(backend.collectResults(threadId, signal)).resolves.toBe(
      reply.text,
    );
    expect(call).toHaveBeenLastCalledWith(
      "t3_thread_read",
      {
        threadId,
        view: "messages",
        maxCharsPerItem: 20000,
      },
      signal,
    );
    expect(backend.getHealth().providers[0].verified).toBe(true);
  });

  it("does not replay a launch after an uncertain response", async () => {
    const { backend, signal, call } = fixture();
    await backend.connect(signal);
    call.mockRejectedValueOnce(Error("Lost response"));
    await expect(backend.createThread(request, signal)).rejects.toThrow(
      "Lost response",
    );
    await expect(backend.createThread(request, signal)).rejects.toThrow(
      /duplicate/,
    );
    expect(call).toHaveBeenCalledTimes(2);
    await backend.dispose();
    await backend.connect(signal);
    await expect(backend.createThread(request, signal)).rejects.toThrow(
      /duplicate/,
    );
    expect(call).toHaveBeenCalledTimes(3);
  });

  it.each([
    ["wrong thread", { thread: { threadId: "other" } }],
    ["wrong run", { recentRuns: [{ ...run, runId: "other" }] }],
    ["different model", { recentRuns: [{ ...run, executedModel: "other" }] }],
    ["unrelated reply", { items: [{ ...reply, runId: "other" }] }],
    ["truncated reply", { items: [{ ...reply, textTruncated: true }] }],
    ["partial reply", { items: [{ ...reply, nextTextOffset: 9 }] }],
  ] as const)(
    "rejects a %s without verifying the provider",
    async (_, change) => {
      const { backend, signal, call } = await launched();
      call.mockResolvedValueOnce({
        thread: { threadId },
        recentRuns: [run],
        items: [reply],
        ...change,
      });
      await expect(backend.collectResults(threadId, signal)).rejects.toThrow(
        /Unexpected T3 run|Incomplete/,
      );
      expect(backend.getHealth().providers[0].verified).toBe(false);
    },
  );

  it("requires cancellation confirmation for the owned run", async () => {
    const { backend, call } = await launched();
    call.mockResolvedValueOnce({
      threadId,
      runId: "other",
      status: "cancelled",
    });
    await expect(backend.cancelExecution(threadId)).rejects.toThrow(
      /Check cancellation/,
    );
    expect(call).toHaveBeenLastCalledWith(
      "t3_thread_interrupt",
      { threadId, runId },
      expect.any(AbortSignal),
    );
    call.mockResolvedValueOnce({ threadId, runId, status: "interrupted" });
    await backend.cancelExecution(threadId);
    await expect(backend.cancelExecution(threadId)).rejects.toThrow(/Unowned/);
    expect(call).toHaveBeenCalledTimes(4);
  });

  it("waits for the owned stop receipt before disposing", async () => {
    const { backend, call, close } = await launched();
    let resolveReceipt!: (value: unknown) => void;
    const receipt = new Promise<unknown>((resolve) => {
      resolveReceipt = resolve;
    });
    call.mockReturnValueOnce(receipt);
    const stop = backend.cancelExecution(threadId);
    const closing = backend.dispose();
    expect(close).not.toHaveBeenCalled();
    resolveReceipt({ threadId, runId, status: "interrupted" });
    await Promise.all([stop, closing]);
    expect(close).toHaveBeenCalledOnce();
  });

  it("blocks unsupported operations and forgets owned threads on disconnect", async () => {
    const { backend, signal, call, close } = await launched();
    expect(backend.supports("projects")).toBe(false);
    await expect(backend.listProjects(signal)).rejects.toThrow(/Unavailable/);
    await backend.dispose();
    expect(close).toHaveBeenCalledOnce();
    expect(backend.providers()).toEqual([]);
    await expect(backend.discoverProviders(signal)).rejects.toThrow(
      /Unavailable/,
    );
    await expect(backend.readThread(threadId, signal)).rejects.toThrow(
      /Unowned/,
    );
    await expect(backend.cancelExecution(threadId)).rejects.toThrow(/Unowned/);
    expect(call).toHaveBeenCalledTimes(2);
  });
});
