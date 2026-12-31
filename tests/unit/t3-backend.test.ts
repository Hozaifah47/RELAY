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
  store,
}: {
  url?: string;
  connect?: boolean;
  textOnly?: boolean;
  providers?: unknown[];
  store?: import("../../src/core/adapters/t3-leases").LeaseStore;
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
      [
        "t3_thread_read",
        {
          properties: {
            threadId: {},
            view: {},
            maxCharsPerItem: {},
            limit: {},
          },
        },
      ],
      ["t3_thread_list", { properties: { clientRequestId: {} } }],
      ["t3_thread_interrupt", { properties: { threadId: {}, runId: {} } }],
    ]),
    call,
    close,
  };
  const open = vi.fn();
  const connectSession = vi.fn(async () => session);
  const backend = new T3CodeBackend("", open, cli, connectSession, store);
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
      expect(backend.supports("launch")).toBe(false);
      expect(backend.getHealth().capabilities).not.toContain("launch");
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
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      "orchestrator_capabilities",
      "t3_thread_launch",
      "orchestrator_capabilities",
      "t3_thread_list",
    ]);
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

describe("automatic team threads with a controlled T3 transport", () => {
  it.each(["finish", "stop"] as const)(
    "owns concurrent runs and follows dependencies on %s",
    async (action) => {
      const { mkdtempSync, rmSync } = await import("node:fs");
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      const { Relay } = await import("../../src/core/relay");
      const { Delegation } = await import("../../src/core/delegation");
      const { ResourceGovernor } =
        await import("../../src/core/orchestrator/resources");
      const capacity = vi
        .spyOn(ResourceGovernor.prototype, "sample")
        .mockReturnValue({
          totalMemoryMB: 8192,
          availableMemoryMB: 4096,
          cpuCount: 8,
          loadPerCore: 0.2,
        });
      const home = mkdtempSync(join(tmpdir(), "relay-t3-team-"));
      const core = new Relay(home, "migrations");
      const providers = ["account-a", "account-b"].map(
        (providerInstanceId, i) => ({
          ...provider,
          providerInstanceId,
          driverKind: i ? "antigravity" : "codex",
          remaining: 0.75,
          models: ["model-" + i],
        }),
      );
      const { backend, call, signal } = fixture({ providers });
      const threads = new Map<
        string,
        {
          instanceId: string;
          model: string;
          runId: string;
          input: Record<string, unknown>;
        }
      >();
      const requests = new Set<string>();
      const interrupts = new Set<string>();
      const active = new Set<string>();
      let release!: () => void;
      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });
      const completed = new Set<string>();
      let peak = 0;
      call.mockImplementation(async (name, args, control) => {
        if (name === "orchestrator_capabilities") return { providers };
        if (name === "t3_thread_launch") {
          const choice = args.modelSelection as typeof modelSelection;
          expect(args).toMatchObject({
            scratch: true,
            runtimeMode: "approval-required",
          });
          expect(requests.has(String(args.clientRequestId))).toBe(false);
          requests.add(String(args.clientRequestId));
          const threadId = "thread-" + requests.size;
          const runId = "run-" + requests.size;
          const input = JSON.parse(String(args.message));
          threads.set(threadId, { ...choice, runId, input });
          if (input.stage === "work") {
            expect(active.has(choice.instanceId)).toBe(false);
            active.add(choice.instanceId);
            peak = Math.max(peak, active.size);
            if (active.size === 2 && action === "finish") release();
          }
          return { threadId, runId, modelSelection: choice };
        }
        const threadId = String(args.threadId);
        const { instanceId, model, runId, input } = threads.get(threadId)!;
        if (name === "t3_thread_interrupt") {
          expect(args.runId).toBe(runId);
          interrupts.add(threadId);
          return { threadId, runId, status: "interrupted" };
        }
        expect(name).toBe("t3_thread_read");
        let text = "";
        switch (input.stage) {
          case "plan":
            text = JSON.stringify({
              tasks: [
                { id: "A", text: "First", needs: [], role: "reasoning" },
                { id: "B", text: "Second", needs: [], role: "reasoning" },
                {
                  id: "C",
                  text: "Check first",
                  needs: ["A"],
                  role: "reasoning",
                },
              ],
            });
            break;
          case "work":
            await Promise.race([
              barrier,
              new Promise<void>((resolve) =>
                control.addEventListener("abort", () => resolve(), {
                  once: true,
                }),
              ),
            ]);
            control.throwIfAborted();
            if (input.assignment === "Check first") {
              expect(completed.has("First")).toBe(true);
              expect(input.prerequisites).toEqual([
                { id: "A", result: "First done" },
              ]);
            }
            active.delete(instanceId);
            completed.add(String(input.assignment));
            text = input.assignment + " done";
            break;
          case "combine":
            expect(input.contributions).toHaveLength(3);
            text = "Merged answer";
            break;
          case "review":
            expect(input.answer).toBe("Merged answer");
            text = '{"defects":[]}';
            break;
          default:
            throw Error("Unexpected stage");
        }
        return {
          thread: { threadId },
          recentRuns: [
            {
              runId,
              status: "completed",
              providerInstanceId: instanceId,
              model,
            },
          ],
          items: [{ runId, createdBy: "agent", text }],
        };
      });
      const agents = new Delegation(core, []);
      try {
        core.authority.setMode("Autopilot");
        await backend.connect(signal);
        agents.replaceBackend(backend.providers());
        const mission = agents.missions.create("Compare two alternatives");
        const task = await agents.preview(
          {
            goal: mission.goal,
            project: null,
            missionId: mission.id,
            role: "auto",
            teamOnly: true,
          },
          signal,
        );
        expect(threads.size).toBe(0);
        await agents.dispatch(task.id, task.digest, signal, undefined, {
          provider: "T3:account-b",
          id: "model-1",
        });
        await vi.waitFor(() => expect(peak).toBe(2), { timeout: 4000 });
        if (action === "stop") {
          agents.cancel(task.id);
          await vi.waitFor(() =>
            expect([...interrupts].sort()).toEqual(["thread-2", "thread-3"]),
          );
          expect(threads.size).toBe(3);
          expect(task.status).toBe("cancelled");
        } else {
          await vi.waitFor(() => expect(task.status).toBe("completed"));
          expect(task.output).toBe("Merged answer");
          expect(threads.size).toBe(6);
          expect(interrupts.size).toBe(0);
          const calls = agents.state.history[0].coordination!.calls;
          expect(calls.map((c) => c.threadId)).toEqual([...threads.keys()]);
          expect(calls.map((c) => c.model.provider)).toEqual(
            [...threads.values()].map((t) => "T3:" + t.instanceId),
          );
          expect(calls[3].needs).toEqual(["A"]);
          const { teamReceiptGraph } =
            await import("../../src/shared/orchestration-graph");
          const { parseObjectGraph } =
            await import("../../src/core/memory/parser");
          const graph = teamReceiptGraph(
            task.id,
            agents.state.history[0].coordination!,
          );
          expect(parseObjectGraph(graph).diagnostics).toEqual([]);
          expect(graph).toContain("->[:requires] task-Call2");
          expect(graph).not.toMatch(/Merged answer|Check first|Compare two/);
          expect(agents.state.missions[0].turns).toHaveLength(1);
        }
      } finally {
        release();
        capacity.mockRestore();
        agents.clear();
        await backend.dispose();
        core.db.close();
        rmSync(home, { recursive: true, force: true });
      }
    },
  );
});

it("confirms a pending interrupt against the owned run before retiring it", async () => {
  const { backend, call } = await launched();
  call.mockResolvedValueOnce({
    threadId,
    runId,
    status: "interrupt_requested",
  });
  call.mockResolvedValueOnce({
    thread: { threadId },
    recentRuns: [{ ...run, status: "interrupted" }],
  });
  await backend.cancelExecution(threadId);
  await expect(backend.cancelExecution(threadId)).rejects.toThrow("Unowned");
});

it("keeps the account reserved through uncertain cancellation and releases it only on confirmation", async () => {
  const { backend, signal, call } = await launched();
  const next = {
    ...request,
    requestId: "86fe0c8b-0bc4-4c95-a5b9-6fafbade22dc",
  };
  call.mockRejectedValueOnce(Error("lost interrupt"));
  await expect(backend.cancelExecution(threadId)).rejects.toThrow(
    "lost interrupt",
  );
  await expect(backend.createThread(next, signal)).rejects.toThrow(
    "Unsupported",
  );
  call.mockResolvedValueOnce({ threadId, runId, status: "interrupted" });
  await backend.cancelExecution(threadId);
  call.mockResolvedValueOnce({
    threadId: "thread-2",
    runId: "run-2",
    modelSelection,
  });
  await expect(backend.createThread(next, signal)).resolves.toBe("thread-2");
});

it("reconciles only a matching terminal run after reopening the profile and never repeats an uncertain launch", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { Relay } = await import("../../src/core/relay");
  const home = mkdtempSync(join(tmpdir(), "relay-t3-recovery-"));
  let store = new Relay(home, "migrations");
  try {
    const first = fixture({ store });
    await first.backend.connect(first.signal);
    await first.backend.createThread(request, first.signal);
    expect(
      JSON.stringify(
        store.rows(
          "SELECT value FROM settings WHERE key LIKE 'execution:t3:%'",
        ),
      ),
    ).not.toContain("Summarize");
    await first.backend.dispose();
    store.db.close();
    store = new Relay(home, "migrations");
    const second = fixture({ store });
    const next = {
      ...request,
      requestId: "86fe0c8b-0bc4-4c95-a5b9-6fafbade22dc",
    };
    for (const candidate of [
      { ...run, runId: "wrong" },
      { ...run, status: ["completed"] },
      { ...run, status: "running" },
      run,
    ]) {
      second.call
        .mockResolvedValueOnce({ providers: [provider] })
        .mockResolvedValueOnce({
          thread: { threadId },
          recentRuns: [candidate],
        });
      await second.backend.connect(second.signal);
      if (candidate !== run) {
        expect(second.backend.providers()).toHaveLength(0);
        await expect(
          second.backend.createThread(next, second.signal),
        ).rejects.toThrow();
      }
    }
    expect(second.backend.providers()).toHaveLength(1);
    expect(
      second.call.mock.calls.every(([name]) => !name.includes("launch")),
    ).toBe(true);
    second.call.mockRejectedValueOnce(Error("lost reply"));
    await expect(
      second.backend.createThread(next, second.signal),
    ).rejects.toThrow("lost reply");
    await second.backend.dispose();
    const third = fixture({ store });
    third.session.tools.delete("t3_thread_list");
    await third.backend.connect(third.signal);
    expect(third.backend.providers()).toHaveLength(0);
    await expect(
      third.backend.createThread(request, third.signal),
    ).rejects.toThrow();
    expect(third.call).toHaveBeenCalledTimes(1);
    await third.backend.dispose();
    store.db.close();
    store = new Relay(home, "migrations");
    const reopened = fixture({ store });
    reopened.session.tools.set("t3_thread_list", {
      properties: { clientRequestId: {} },
    });
    reopened.call
      .mockResolvedValueOnce({ providers: [provider] })
      .mockResolvedValueOnce({
        total: 1,
        nextCursor: null,
        threads: [
          {
            threadId,
            latestRunId: runId,
            model: next.model,
            providerInstanceId: next.provider,
            runtimeMode: "approval-required",
          },
        ],
      })
      .mockResolvedValueOnce({
        thread: { threadId },
        recentRuns: [{ ...run, ordinal: 1 }],
      });
    await reopened.backend.connect(reopened.signal);
    expect(reopened.call).toHaveBeenNthCalledWith(
      2,
      "t3_thread_list",
      { clientRequestId: next.requestId },
      reopened.signal,
    );
    expect(reopened.backend.providers()).toHaveLength(1);
    expect(reopened.call).toHaveBeenCalledTimes(3);
    await reopened.backend.dispose();
  } finally {
    store.db.close();
    rmSync(home, { recursive: true, force: true });
  }
});

describe("T3 launch recovery", () => {
  const hit = {
    threadId,
    latestRunId: runId,
    providerInstanceId: request.provider,
    model: request.model,
    runtimeMode: "approval-required",
  };
  const found = { total: 1, nextCursor: null, threads: [hit] };
  const evidence = {
    thread: { threadId },
    recentRuns: [{ ...run, ordinal: 1 }],
  };

  it("leaves a pending launch to its original caller during reconnect", async () => {
    const { backend, call, signal, session } = fixture();
    session.tools.set("t3_thread_list", {
      properties: { clientRequestId: {} },
    });
    await backend.connect(signal);
    let finish!: (value: unknown) => void;
    const pending = new Promise<unknown>((resolve) => {
      finish = resolve;
    });
    call.mockReturnValueOnce(pending);
    const launch = backend.createThread(request, signal);
    await backend.connect(signal);
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      "orchestrator_capabilities",
      "t3_thread_launch",
      "orchestrator_capabilities",
    ]);
    finish({ threadId, runId, modelSelection });
    await expect(launch).resolves.toBe(threadId);
  });

  async function lost() {
    const f = fixture();
    f.session.tools.set("t3_thread_list", {
      properties: { clientRequestId: {} },
    });
    await f.backend.connect(f.signal);
    f.call.mockRejectedValueOnce(Error("launch reply lost"));
    await expect(f.backend.createThread(request, f.signal)).rejects.toThrow(
      "reply lost",
    );
    f.call.mockClear();
    return f;
  }

  it("finds the first run once, then monitors it without submitting another message", async () => {
    const { backend, call, signal } = await lost();
    call
      .mockResolvedValueOnce({ providers: [provider] })
      .mockResolvedValueOnce(found)
      .mockResolvedValueOnce({
        ...evidence,
        recentRuns: [{ ...run, ordinal: 1, status: "running" }],
      });
    await backend.connect(signal);
    expect(backend.providers()).toHaveLength(0);
    expect(backend.getHealth().providers[0].available).toBe(false);
    expect(call).toHaveBeenNthCalledWith(
      2,
      "t3_thread_list",
      { clientRequestId: request.requestId },
      signal,
    );
    call
      .mockResolvedValueOnce({ providers: [provider] })
      .mockResolvedValueOnce(evidence);
    await backend.connect(signal);
    expect(backend.providers()).toHaveLength(1);
    expect(backend.getHealth().providers[0].verified).toBe(false);
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      "orchestrator_capabilities",
      "t3_thread_list",
      "t3_thread_read",
      "orchestrator_capabilities",
      "t3_thread_read",
    ]);
  });

  it.each([
    { total: 0, nextCursor: null, threads: [] },
    { ...found, threads: [hit, hit] },
    { ...found, nextCursor: 1 },
    { ...found, threads: [{ ...hit, movedTo: { threadId: "elsewhere" } }] },
    { ...found, threads: [{ ...hit, providerInstanceId: "another" }] },
    { ...found, threads: [{ ...hit, clientRequestId: "another" }] },
    { ...found, threads: [{ ...hit, runtimeMode: "full-access" }] },
  ])("keeps missing or ambiguous lookup %j reserved", async (result) => {
    const { backend, call, signal } = await lost();
    call
      .mockResolvedValueOnce({ providers: [provider] })
      .mockResolvedValueOnce(result);
    await backend.connect(signal);
    expect(backend.providers()).toHaveLength(0);
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      "orchestrator_capabilities",
      "t3_thread_list",
    ]);
  });

  it.each([
    { ...evidence, thread: { threadId, movedTo: { threadId: "elsewhere" } } },
    { ...evidence, thread: { threadId, activeRunId: runId } },
    { ...evidence, thread: { threadId, latestRunId: "newer" } },
    { ...evidence, thread: { threadId, status: "running" } },
    { ...evidence, recentRuns: [run, run] },
    { ...evidence, recentRuns: [{ ...run, ordinal: 2 }] },
    { ...evidence, recentRuns: [run] },
  ])("rejects stale or unproven first-run evidence %j", async (result) => {
    const { backend, call, signal } = await lost();
    call
      .mockResolvedValueOnce({ providers: [provider] })
      .mockResolvedValueOnce(found)
      .mockResolvedValueOnce(result);
    await backend.connect(signal);
    expect(backend.providers()).toHaveLength(0);
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      "orchestrator_capabilities",
      "t3_thread_list",
      "t3_thread_read",
    ]);
  });

  it("only reads on reconnect after an interrupt response is lost", async () => {
    const { backend, call, signal } = await launched();
    call.mockRejectedValueOnce(Error("lost"));
    await expect(backend.cancelExecution(threadId)).rejects.toThrow("lost");
    call.mockClear();
    call
      .mockResolvedValueOnce({ providers: [provider] })
      .mockResolvedValueOnce(evidence);
    await backend.connect(signal);
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      "orchestrator_capabilities",
      "t3_thread_read",
    ]);
    expect(backend.providers()).toHaveLength(1);
    await expect(backend.cancelExecution(threadId)).rejects.toThrow("Unowned");
  });

  it("cannot release or bind a replacement reservation reusing the same request ID", async () => {
    const { T3Leases } = await import("../../src/core/adapters/t3-leases");
    const leases = new T3Leases();
    const reserve = () =>
      leases.reserve(
        request.provider,
        new URL(endpoint).origin,
        request.model,
        request.requestId,
      );
    const first = reserve();
    leases.release(request.provider, first);
    const replacement = reserve();
    expect(() =>
      leases.bind(request.provider, first, threadId, runId),
    ).toThrow();
    leases.release(request.provider, first);
    expect(leases.get(request.provider)).toEqual(replacement);
  });
});

it("checks environment capability without contacting linked devices, retaining only an approved count", async () => {
  const { request: wire } = await import("../../src/shared/protocol");
  const action = {
    id: request.requestId,
    op: "agentBackend",
    args: { project: null, action: "environments" },
  };
  expect(wire.safeParse(action).success).toBe(false);
  expect(wire.safeParse({ ...action, grant: "day" }).success).toBe(false);
  expect(wire.safeParse({ ...action, grant: "once" }).success).toBe(true);
  let listed = 0;
  const cli: Cli = async (args) => {
    switch (args.join(" ")) {
      case "--help":
        return "environment manage environments";
      case "--version":
        return "t3 0.1.18";
      case "environment --help":
        return "list show linked devices";
      case "environment list --help":
        return "--json";
      case "environment list --json":
        return ++listed === 1
          ? '[{"label":"private-name"},{"address":"private-host"}]'
          : "{}";
      default:
        throw Error("unexpected command");
    }
  };
  const backend = new T3CodeBackend("", () => {}, cli);
  const signal = new AbortController().signal;
  await backend.detectInstallation(signal);
  expect(backend.supports("environments")).toBe(true);
  expect(listed).toBe(0);
  await backend.countEnvironments(signal);
  expect(backend.getHealth().linkedCount).toBe(2);
  expect(JSON.stringify(backend.getHealth())).not.toContain("private-");
  await expect(backend.countEnvironments(signal)).rejects.toThrow(
    "Could not verify",
  );
  expect(backend.getHealth().linkedCount).toBeUndefined();
});

it.each([
  ["t3_thread_read", "read"],
  ["t3_thread_interrupt", "interrupt"],
  ["t3_thread_list", "lookup"],
  ["t3_thread_launch", "launch"],
] as const)(
  "rejects an unsupported required argument on %s before dispatch",
  async (name, reason) => {
    const { session, backend, signal, call } = fixture();
    session.tools.get(name)!.required = ["unexpected"];
    await backend.connect(signal);
    expect(backend.getHealth().dispatchBlockers).toEqual([reason]);
    expect(backend.supports("launch")).toBe(false);
    expect(backend.providers()).toEqual([]);
    await expect(backend.createThread(request, signal)).rejects.toThrow(
      "Unsupported",
    );
    expect(call.mock.calls.map(([tool]) => tool)).toEqual([
      "orchestrator_capabilities",
    ]);
  },
);

it("rechecks the request lookup contract before launching even after discovery", async () => {
  const { session, backend, signal, call } = fixture();
  await backend.connect(signal);
  expect(backend.supports("launch")).toBe(true);
  expect(backend.getHealth().dispatchBlockers).toEqual([]);
  session.tools.set("t3_thread_list", { properties: { projectId: {} } });
  expect(backend.getHealth().dispatchBlockers).toEqual(["lookup"]);
  expect(backend.getHealth().capabilities).not.toContain("launch");
  await expect(backend.createThread(request, signal)).rejects.toThrow(
    "Unsupported",
  );
  expect(call).toHaveBeenCalledTimes(1);
});

it("reconciles known IDs even when the launch tool disappears", async () => {
  const { session, backend, signal, call } = await launched();
  call.mockRejectedValueOnce(Error("lost"));
  await expect(backend.cancelExecution(threadId)).rejects.toThrow("lost");
  session.tools.delete("t3_thread_launch");
  session.tools.delete("t3_thread_list");
  call
    .mockResolvedValueOnce({ providers: [provider] })
    .mockResolvedValueOnce({ thread: { threadId }, recentRuns: [run] });
  await backend.connect(signal);
  expect(backend.getHealth().dispatchBlockers).toEqual(["launch", "lookup"]);
  expect(backend.getHealth().providers[0].available).toBe(true);
  expect(backend.providers()).toEqual([]);
  expect(call.mock.calls.at(-1)?.[0]).toBe("t3_thread_read");
});
