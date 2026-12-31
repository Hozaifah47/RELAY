import { DeviceRegistry } from "../../src/core/infrastructure/devices";
const metrics = {
  os: "linux",
  arch: "x64",
  cores: 4,
  totalMB: 8000,
  freeMB: 4000,
  load: 0.2,
  providers: [],
  tools: [],
};
import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { Relay } from "../../src/core/relay";
import { parseObjectGraph } from "../../src/core/memory/parser";
import { AgentRegistry } from "../../src/core/orchestrator/registry";
import { ResourceGovernor } from "../../src/core/orchestrator/resources";
import {
  decomposeRequest,
  validateDag,
} from "../../src/core/orchestrator/decomposer";
import {
  AuthFailureError,
  ParallelScheduler,
  TransientExecutionError,
  UsageLimitError,
  selectAgentForTask,
} from "../../src/core/orchestrator/scheduler";
import {
  exportOrchestrationToObjectGraph,
  loadOrchestratorState,
  saveOrchestratorState,
} from "../../src/core/orchestrator/bridge";
import { executionState } from "../../src/shared/execution";
import {
  taskNode,
  type AgentRecord,
  type TaskNode,
} from "../../src/shared/orchestrator";

function makeAgent(
  providerId: string,
  accountId: string,
  overrides: Partial<AgentRecord> = {},
): AgentRecord {
  return {
    agentId: `${providerId}::${accountId}`,
    providerId,
    accountId,
    displayName: `${providerId} (${accountId})`,
    models: [
      {
        id: `${providerId}-reasoning`,
        label: `${providerId} Reasoning`,
        role: "reasoning",
        capabilities: [
          "text",
          "code",
          "review",
          "test",
          "plan",
          "research",
          "worktree",
        ],
        relativeQuality: 0.85,
        relativeSpeed: 0.65,
        estimatedMemoryMB: 0,
        isLocal: false,
      },
    ],
    capabilities: [
      "text",
      "code",
      "review",
      "test",
      "plan",
      "research",
      "worktree",
    ],
    authStatus: "authenticated",
    available: true,
    activeTaskIds: [],
    concurrencyLimit: 1,
    usageLimit: { state: "ok", remainingFraction: 0.9 },
    history: [],
    estimatedMemoryMB: 0,
    isLocal: false,
    ...overrides,
  };
}

function healthyGovernor(availableMemoryMB = 4096) {
  return new ResourceGovernor(undefined, () => ({
    totalMemoryMB: 8192,
    availableMemoryMB,
    cpuCount: 8,
    loadPerCore: 0.2,
  }));
}

function node(id: string, options: Partial<TaskNode> = {}) {
  return taskNode.parse({ id, title: id, objective: id, ...options });
}

function deferredResult() {
  let resolve!: (result: { summary: string }) => void;
  const promise = new Promise<{ summary: string }>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}

function fixture(...customTasks: TaskNode[]) {
  const registry = new AgentRegistry();
  const first = registry.register(makeAgent("provider", "one"));
  const second = registry.register(makeAgent("provider", "two"));
  const scheduler = new ParallelScheduler(registry, healthyGovernor(), {
    baseBackoffMs: 1,
  });
  const graph = decomposeRequest("Fixture", { customTasks });
  const controller = new AbortController();
  return {
    registry,
    first,
    second,
    graph,
    scheduler,
    controller,
    signal: controller.signal,
  };
}

let tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
  tempDirs = [];
});

describe("AgentRegistry", () => {
  it("supports dynamic registration, removal and distinct provider/account/model identities", () => {
    const registry = new AgentRegistry();
    const state = executionState.parse({
      preference: "prefer-t3",
      status: "connected",
      capabilities: ["providers"],
      providers: [
        {
          id: "codex",
          name: "codex",
          auth: "signed in",
          available: true,
          models: ["m1"],
          verified: true,
          remaining: 0.8,
        },
        {
          id: "codex_afeef",
          name: "codex",
          auth: "signed in",
          available: true,
          models: ["m1"],
          verified: true,
          remaining: 0.6,
        },
        {
          id: "codex_hoz",
          name: "codex",
          auth: "signed in",
          available: true,
          models: ["m1"],
          verified: true,
          remaining: 0.4,
        },
        {
          id: "agy_1",
          name: "antigravity",
          auth: "signed in",
          available: true,
          models: ["hydrogen", "helium"],
          verified: true,
        },
        {
          id: "agy_2",
          name: "antigravity",
          auth: "signed in",
          available: true,
          models: ["hydrogen"],
          verified: true,
        },
        {
          id: "agy_3",
          name: "antigravity",
          auth: "signed out",
          available: false,
          models: [],
          verified: false,
        },
        {
          id: "agy_4",
          name: "antigravity",
          auth: "signed in",
          available: true,
          models: ["helium"],
          verified: true,
        },
      ],
    });
    registry.syncFromExecutionState(state);
    expect(registry.list()).toHaveLength(7);
    expect(registry.availableAgents()).toHaveLength(3); // Three signed-in accounts have no quota reading.
    expect(registry.get("codex::codex")?.accountId).toBe("codex");
    expect(registry.get("codex::codex_afeef")?.accountId).toBe("codex_afeef");
    expect(registry.unregister("codex::codex_hoz")).toBe(true);
    expect(registry.list()).toHaveLength(6);
    // Future arbitrary provider requires zero scheduler changes.
    registry.register(makeAgent("future-provider", "acct-99"));
    expect(
      registry
        .availableAgents()
        .some((a) => a.providerId === "future-provider"),
    ).toBe(true);
  });
});

describe("TaskDecomposer", () => {
  it("keeps simple requests single-node and decomposes complex requests into a valid DAG", () => {
    const simple = decomposeRequest("Summarize this note");
    expect(simple.tasks).toHaveLength(1);

    const complex = decomposeRequest("Build a complete authentication system.");
    expect(complex.tasks.length).toBeGreaterThanOrEqual(4);
    const ids = complex.tasks.map((t) => t.id);
    expect(ids).toContain("Inspect");
    expect(ids).toContain("Backend");
    expect(ids).toContain("Tests");
    expect(ids).toContain("Review");
    expect(ids).toContain("Integrate");
    validateDag(complex.tasks);

    // Cycle detection rejects invalid graphs.
    expect(() =>
      validateDag([
        taskNode.parse({
          id: "A",
          title: "A",
          objective: "A",
          dependencies: ["B"],
        }),
        taskNode.parse({
          id: "B",
          title: "B",
          objective: "B",
          dependencies: ["A"],
        }),
      ]),
    ).toThrow(/cycle/i);
  });
});

describe("Dynamic agent selection & resource limits", () => {
  it("selects dynamically across providers according to preference without hardcoding roles", () => {
    const registry = new AgentRegistry();
    const fast = makeAgent("antigravity", "acct-fast", {
      models: [
        {
          id: "helium",
          label: "Helium",
          role: "light",
          capabilities: ["text", "code", "review"],
          relativeQuality: 0.65,
          relativeSpeed: 0.98,
          estimatedMemoryMB: 0,
          isLocal: false,
        },
      ],
    });
    const quality = makeAgent("codex", "acct-quality", {
      models: [
        {
          id: "astra",
          label: "Astra",
          role: "reasoning",
          capabilities: ["text", "code", "review"],
          relativeQuality: 0.98,
          relativeSpeed: 0.5,
          estimatedMemoryMB: 0,
          isLocal: false,
        },
      ],
    });
    const local = makeAgent("local", "acct-local", {
      isLocal: true,
      models: [
        {
          id: "qwen",
          label: "Qwen",
          role: "reasoning",
          capabilities: ["text", "code", "review"],
          relativeQuality: 0.7,
          relativeSpeed: 0.6,
          estimatedMemoryMB: 1500,
          isLocal: true,
        },
      ],
    });
    registry.register(fast);
    registry.register(quality);
    registry.register(local);

    const task = taskNode.parse({
      id: "Impl",
      title: "Implement feature",
      objective: "Build something",
      requiredCapabilities: ["code"],
    });
    expect(selectAgentForTask(registry, task, "fastest")?.agent.agentId).toBe(
      fast.agentId,
    );
    expect(selectAgentForTask(registry, task, "quality")?.agent.agentId).toBe(
      quality.agentId,
    );
    expect(
      selectAgentForTask(registry, task, "min-resource")?.agent.isLocal,
    ).toBe(false);
  });

  it("clamps effective concurrency conservatively when RAM is low or CPU load is high", () => {
    const lowMem = new ResourceGovernor(undefined, () => ({
      totalMemoryMB: 8192,
      availableMemoryMB: 600,
      cpuCount: 8,
      loadPerCore: 0.4,
    }));
    expect(lowMem.effectiveMaxConcurrency("max-parallel")).toBe(1);

    const highLoad = new ResourceGovernor(undefined, () => ({
      totalMemoryMB: 8192,
      availableMemoryMB: 5000,
      cpuCount: 8,
      loadPerCore: 2.5,
    }));
    expect(highLoad.effectiveMaxConcurrency("max-parallel")).toBe(1);

    const healthy = new ResourceGovernor(undefined, () => ({
      totalMemoryMB: 8192,
      availableMemoryMB: 4096,
      cpuCount: 8,
      loadPerCore: 0.3,
    }));
    expect(healthy.effectiveMaxConcurrency("max-parallel")).toBe(2);
  });

  it("enforces maxConcurrentLocal within a single scheduler dispatch tick", async () => {
    const registry = new AgentRegistry();
    registry.register(
      makeAgent("local", "l1", { isLocal: true, concurrencyLimit: 2 }),
    );
    registry.register(
      makeAgent("local", "l2", { isLocal: true, concurrencyLimit: 2 }),
    );
    const governor = new ResourceGovernor(
      {
        maxConcurrentLocal: 1,
        maxConcurrentRemote: 4,
        maxConcurrentTotal: 4,
        maxTestRunners: 1,
        maxDevServers: 1,
        minAvailableMemoryMB: 512,
        maxLoadPerCore: 2,
      },
      () => ({
        totalMemoryMB: 8192,
        availableMemoryMB: 4096,
        cpuCount: 8,
        loadPerCore: 0.2,
      }),
    );
    const scheduler = new ParallelScheduler(registry, governor);
    const graph = decomposeRequest("Two local tasks", {
      mode: "max-parallel",
      customTasks: [
        taskNode.parse({ id: "L1", title: "L1", objective: "L1" }),
        taskNode.parse({ id: "L2", title: "L2", objective: "L2" }),
      ],
    });
    let active = 0;
    let peak = 0;
    await scheduler.run(
      graph,
      async () => {
        active += 1;
        peak = Math.max(peak, active);
        await delay(25);
        active -= 1;
        return { summary: "ok" };
      },
      new AbortController().signal,
    );
    expect(peak).toBe(1);
  });
});

describe("ParallelScheduler", () => {
  it("runs independent tasks concurrently, enforces account concurrency and respects dependencies", async () => {
    const registry = new AgentRegistry();
    registry.register(makeAgent("codex", "acct-1", { concurrencyLimit: 1 }));
    registry.register(
      makeAgent("antigravity", "acct-2", { concurrencyLimit: 1 }),
    );
    const governor = new ResourceGovernor(undefined, () => ({
      totalMemoryMB: 8192,
      availableMemoryMB: 4096,
      cpuCount: 8,
      loadPerCore: 0.2,
    }));
    const scheduler = new ParallelScheduler(registry, governor, {
      baseBackoffMs: 5,
    });
    const graph = decomposeRequest("Run parallel tasks", {
      mode: "max-parallel",
      customTasks: [
        taskNode.parse({ id: "A", title: "Inspect", objective: "Inspect" }),
        taskNode.parse({
          id: "B",
          title: "Backend",
          objective: "Backend",
          dependencies: ["A"],
        }),
        taskNode.parse({
          id: "C",
          title: "Frontend",
          objective: "Frontend",
          dependencies: ["A"],
        }),
        taskNode.parse({
          id: "D",
          title: "Integrate",
          objective: "Integrate",
          dependencies: ["B", "C"],
        }),
      ],
    });

    let active = 0;
    let peak = 0;
    const perAccountPeak = new Map<string, number>();
    const perAccountActive = new Map<string, number>();
    const order: string[] = [];

    const result = await scheduler.run(
      graph,
      async ({ task, agent, dependencyMessages }) => {
        active += 1;
        peak = Math.max(peak, active);
        const accCount = (perAccountActive.get(agent.accountId) ?? 0) + 1;
        perAccountActive.set(agent.accountId, accCount);
        perAccountPeak.set(
          agent.accountId,
          Math.max(perAccountPeak.get(agent.accountId) ?? 0, accCount),
        );
        if (task.id === "B" || task.id === "C") {
          expect(dependencyMessages.some((m) => m.taskId === "A")).toBe(true);
          await delay(40);
        } else {
          await delay(5);
        }
        order.push(task.id);
        perAccountActive.set(agent.accountId, accCount - 1);
        active -= 1;
        return { summary: `${task.id} done` };
      },
      new AbortController().signal,
    );

    expect(result.status).toBe("completed");
    expect(peak).toBe(2);
    expect(perAccountPeak.get("acct-1")).toBe(1);
    expect(perAccountPeak.get("acct-2")).toBe(1);
    expect(order[0]).toBe("A");
    expect(order.at(-1)).toBe("D");
    // Scoped context excludes unrelated tasks.
    const msgB = scheduler.scopedContext(
      result.tasks.find((t) => t.id === "B")!,
    );
    expect(msgB.every((m) => m.taskId === "A" || m.taskId === "B")).toBe(true);
  });

  it("handles usage-limit errors without retrying the limited account and recovers via another account", async () => {
    const registry = new AgentRegistry();
    registry.register(makeAgent("codex", "limited-1"));
    registry.register(makeAgent("antigravity", "healthy-2"));
    const governor = new ResourceGovernor(undefined, () => ({
      totalMemoryMB: 8192,
      availableMemoryMB: 4096,
      cpuCount: 8,
      loadPerCore: 0.2,
    }));
    const scheduler = new ParallelScheduler(registry, governor, {
      baseBackoffMs: 5,
    });
    const graph = decomposeRequest("Single task", {
      customTasks: [
        taskNode.parse({
          id: "Work",
          title: "Work",
          objective: "Do work",
          maxRetries: 2,
        }),
      ],
    });
    const attempts: string[] = [];
    const result = await scheduler.run(
      graph,
      async ({ agent }) => {
        attempts.push(agent.agentId);
        if (agent.agentId === "codex::limited-1") {
          throw new UsageLimitError("Rate limit hit");
        }
        return { summary: "Succeeded on backup" };
      },
      new AbortController().signal,
    );
    expect(result.status).toBe("completed");
    expect(attempts).toEqual(["codex::limited-1", "antigravity::healthy-2"]);
    expect(registry.get("codex::limited-1")?.usageLimit.state).toBe(
      "exhausted",
    );
  });

  it("retries transient failures with exponential backoff and handles auth failures cleanly", async () => {
    const registry = new AgentRegistry();
    registry.register(makeAgent("codex", "auth-bad"));
    registry.register(makeAgent("antigravity", "good"));
    const governor = new ResourceGovernor(undefined, () => ({
      totalMemoryMB: 8192,
      availableMemoryMB: 4096,
      cpuCount: 8,
      loadPerCore: 0.2,
    }));
    const scheduler = new ParallelScheduler(registry, governor, {
      baseBackoffMs: 5,
    });
    const graph = decomposeRequest("Retry test", {
      customTasks: [
        taskNode.parse({
          id: "Work",
          title: "Work",
          objective: "Do work",
          maxRetries: 3,
        }),
      ],
    });
    let goodAttempts = 0;
    const result = await scheduler.run(
      graph,
      async ({ agent }) => {
        if (agent.agentId === "codex::auth-bad")
          throw new AuthFailureError("Signed out");
        goodAttempts += 1;
        if (goodAttempts === 1)
          throw new TransientExecutionError("Network blip");
        return { summary: "Recovered" };
      },
      new AbortController().signal,
    );
    expect(result.status).toBe("completed");
    expect(registry.get("codex::auth-bad")?.authStatus).toBe("unauthenticated");
    expect(goodAttempts).toBe(2);
  });

  it("enforces cancellation and blocks unapproved high-impact actions", async () => {
    const registry = new AgentRegistry();
    registry.register(makeAgent("codex", "acct-1"));
    const scheduler = new ParallelScheduler(registry, healthyGovernor());

    const blockedGraph = decomposeRequest("Deploy to production");
    const blockedResult = await scheduler.run(
      blockedGraph,
      async () => ({ summary: "Should never run" }),
      new AbortController().signal,
    );
    expect(blockedResult.status).toBe("failed");
    expect(
      blockedResult.tasks.some((t) =>
        (t.error ?? "").includes("Approval required"),
      ),
    ).toBe(true);

    const controller = new AbortController();
    const cancelGraph = decomposeRequest("Long task", {
      customTasks: [
        taskNode.parse({ id: "Slow", title: "Slow", objective: "Wait" }),
      ],
    });
    const runPromise = scheduler.run(
      cancelGraph,
      async ({ signal }) => {
        await delay(500, undefined, { signal });
        return { summary: "done" };
      },
      controller.signal,
    );
    await delay(20);
    controller.abort();
    const cancelled = await runPromise;
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.tasks[0].status).toBe("cancelled");
  });
});

describe("Dispatch boundaries", () => {
  it("checks the selected model, worktree requirements and account availability before acquiring", () => {
    const { registry, first, second } = fixture(node("A"));
    first.models[0].capabilities = ["text"];
    second.authStatus = "unknown";
    expect(
      selectAgentForTask(
        registry,
        node("A", { requiredCapabilities: ["code"] }),
      ),
    ).toBeUndefined();
    expect(
      selectAgentForTask(registry, node("A", { requiresWorktree: true })),
    ).toBeUndefined();
    expect(registry.acquire(second.agentId, "A")).toBe(false);
    first.usageLimit = { state: "unknown" };
    expect(registry.acquire(first.agentId, "A")).toBe(false);
    first.usageLimit = { state: "ok", remainingFraction: 0 };
    expect(registry.acquire(first.agentId, "A")).toBe(false);
    registry.markUsageLimited(first.agentId, "limited", 10, 0);
    registry.resetUsageCooldowns(20);
    expect(registry.availableAgents(20)).toEqual([]);
  });

  it("uses declared catalog capabilities and invalidates missing providers", () => {
    const registry = new AgentRegistry();
    const [local] = registry.syncFromCatalogs([
      {
        provider: "Local",
        profile: true,
        status: "ready",
        limits: [],
        models: [
          {
            id: "small",
            label: "Small",
            provider: "Local",
            role: "light",
            capabilities: ["text", "stream"],
          },
        ],
      },
    ]);
    expect(local.capabilities).toEqual(["text"]);
    expect(selectAgentForTask(registry, node("A"))?.modelId).toBe("small");
    expect(
      selectAgentForTask(
        registry,
        node("A", { requiredCapabilities: ["code"] }),
      ),
    ).toBeUndefined();
    registry.syncFromCatalogs([]);
    expect(registry.availableAgents()).toEqual([]);
  });

  it("shares capacity and failures across aliases of the same provider account only", () => {
    const { registry, first, second } = fixture(node("A"));
    const alias = registry.register({ ...first, agentId: "worker" });
    const other = registry.register(makeAgent("different", "one"));
    expect(registry.acquire(first.agentId, "A")).toBe(true);
    expect(registry.unregister(first.agentId)).toBe(false);
    expect(registry.acquire(alias.agentId, "B")).toBe(false);
    expect(registry.acquire(other.agentId, "B")).toBe(true);
    registry.markUsageLimited(first.agentId);
    registry.release(first.agentId, "A", "model", "succeeded", 10);
    expect(registry.availableAgents().map((a) => a.agentId)).toEqual([
      second.agentId,
      other.agentId,
    ]);
    registry.markAuthFailed(alias.agentId);
    expect(first.authStatus).toBe("unauthenticated");
    expect(other.authStatus).toBe("authenticated");
  });

  it("waits for manual assignment and never falls back from a busy or limited pin", async () => {
    const { registry, first, second, graph, scheduler, signal } = fixture(
      node("A"),
    );
    graph.mode = "manual";
    const attempts: string[] = [];
    const run = () =>
      scheduler.run(
        graph,
        async ({ agent }) => {
          attempts.push(agent.agentId);
          throw new UsageLimitError("Limited");
        },
        signal,
      );
    expect((await run()).status).toBe("paused");
    expect(scheduler.reassign(graph, "A", first.agentId)).toBe(true);
    registry.acquire(first.agentId, "Busy");
    expect((await run()).status).toBe("paused");
    expect(attempts).toEqual([]);
    registry.release(first.agentId, "Busy", "model", "succeeded", 1);
    expect((await run()).status).toBe("failed");
    expect(attempts).toEqual([first.agentId]);
    graph.mode = "automatic";
    expect(selectAgentForTask(registry, graph.tasks[0])).toBeUndefined();
    expect(second.history).toEqual([]);
  });

  it("rechecks ready nodes in dependency order and requires approval before launch", async () => {
    const { graph, scheduler, signal } = fixture(
      node("C", { status: "ready", dependencies: ["B"] }),
      node("B", { status: "ready", dependencies: ["A"], priority: 10 }),
      node("A", { status: "ready", highImpactActions: ["deploy-app"] }),
      node("D", { status: "ready", objective: "Deploy to production" }),
    );
    await scheduler.run(graph, async () => ({ summary: "unexpected" }), signal);
    expect(scheduler.sessions).toEqual([]);
    expect(graph.tasks.map((t) => t.status)).toEqual(Array(4).fill("blocked"));
    expect(graph.tasks[2].error).toMatch(/Approval required/);
    expect(graph.tasks[3].error).toMatch(/Approval required/);
  });

  it("keeps directed messages private to the intended dependent and isolates reused task IDs", async () => {
    const { graph, scheduler, signal } = fixture(
      node("A"),
      node("B", { dependencies: ["A"] }),
      node("C", { dependencies: ["A"] }),
    );
    await scheduler.run(
      graph,
      async ({ task }) => ({
        summary: task.id,
        messages:
          task.id === "A"
            ? [
                {
                  kind: "finding",
                  summary: "For B",
                  artifacts: [],
                  toTaskId: "B",
                },
              ]
            : [],
      }),
      signal,
    );
    expect(graph.status).toBe("completed");
    const summaries = (index: number) =>
      scheduler.scopedContext(graph.tasks[index]).map((m) => m.summary);
    expect(summaries(1)).toContain("For B");
    expect(summaries(2)).not.toContain("For B");
    const next = decomposeRequest("Another graph", {
      customTasks: [node("A")],
    });
    let seen = -1;
    await scheduler.run(
      next,
      async ({ dependencyMessages }) => {
        seen = dependencyMessages.length;
        return { summary: "fresh" };
      },
      signal,
    );
    expect(seen).toBe(0);
    expect(scheduler.sessions).toHaveLength(1);
    expect(scheduler.messages.map((m) => m.graphId)).toEqual([next.id]);
  });

  it("resumes queued work without replaying completed or interrupted operations", async () => {
    const { graph, scheduler, signal } = fixture(
      node("A"),
      node("B"),
      node("C", {
        status: "paused",
        attempts: 1,
        error: "Interrupted before completion.",
      }),
    );
    const ids: string[] = [];
    const run = () =>
      scheduler.run(
        graph,
        async ({ task }) => {
          ids.push(task.id);
          if (task.id === "A") scheduler.pause();
          return { summary: task.id };
        },
        signal,
      );
    expect((await run()).status).toBe("paused");
    expect(ids).toEqual(["A"]);
    scheduler.resume();
    await run();
    expect(ids).toEqual(["A", "B"]);
    expect(graph.tasks[2].status).toBe("paused");
  });

  it("cancels the rest of a dispatch immediately and keeps an unresponsive worker leased", async () => {
    const { graph, scheduler, controller, signal, first } = fixture(
      node("A"),
      node("B"),
      node("C", { status: "paused" }),
    );
    const pending = deferredResult();
    await scheduler.run(
      graph,
      async () => {
        controller.abort();
        return pending.promise;
      },
      signal,
    );
    expect(graph.tasks.map((t) => t.status)).toEqual([
      "cancelled",
      "cancelled",
      "cancelled",
    ]);
    expect(scheduler.sessions).toHaveLength(1);
    expect(first.activeTaskIds).toEqual(["A"]);
    pending.resolve({ summary: "late" });
    await delay(0);
    expect(first.activeTaskIds).toEqual([]);
    expect(first.history[0].sessionId).toBe(scheduler.sessions[0].sessionId);
    expect(scheduler.messages.some((m) => m.kind === "deliverable")).toBe(
      false,
    );
  });

  it("enforces a deadline even when the executor ignores its abort signal", async () => {
    const { graph, scheduler, signal } = fixture(node("A", { timeoutMs: 100 }));
    const pending = deferredResult();
    await scheduler.run(graph, () => pending.promise, signal);
    pending.resolve({ summary: "late" });
    expect(graph.status).toBe("failed");
    expect(scheduler.sessions.map((s) => s.status)).toEqual(["timeout"]);
  });

  it.each([UsageLimitError, AuthFailureError, TransientExecutionError])(
    "never replays approved effects or exceeds a zero retry budget on %s",
    async (Failure) => {
      const { graph, scheduler, signal } = fixture(
        node("A", { maxRetries: 0 }),
        node("B", {
          highImpactActions: ["deploy-app"],
          approvedActions: ["deploy-app"],
        }),
      );
      await scheduler.run(
        graph,
        async () => {
          throw new Failure("Failure");
        },
        signal,
      );
      expect(graph.tasks.map((t) => [t.status, t.attempts])).toEqual([
        ["failed", 1],
        ["failed", 1],
      ]);
    },
  );

  it("counts pre-existing leases and rejects a first allocation that exceeds memory headroom", async () => {
    const { registry, first, graph, signal } = fixture(
      node("A", { estimatedMemoryMB: 400 }),
    );
    const governor = healthyGovernor(1400);
    const scheduler = new ParallelScheduler(registry, governor);
    await scheduler.run(graph, async () => ({ summary: "unexpected" }), signal);
    expect(scheduler.sessions).toHaveLength(0);
    graph.tasks[0].estimatedMemoryMB = 100;
    registry.acquire(first.agentId, "busy");
    await scheduler.run(graph, async () => ({ summary: "unexpected" }), signal);
    expect(scheduler.sessions).toHaveLength(0);
    registry.release(first.agentId, "busy", "model", "succeeded", 1);
    await scheduler.run(graph, async () => ({ summary: "ok" }), signal);
    expect(graph.status).toBe("completed");
  });

  it("reserves selected model memory and local slots across a dispatch", async () => {
    const { registry, first, second, graph, signal } = fixture(
      node("A"),
      node("B"),
    );
    const governor = healthyGovernor();
    governor.budget.maxConcurrentLocal = 1;
    const scheduler = new ParallelScheduler(registry, governor);
    for (const agent of [first, second]) {
      agent.models[0].isLocal = true;
      agent.models[0].estimatedMemoryMB = 600;
    }
    const reservations: number[] = [];
    await scheduler.run(
      graph,
      async () => {
        reservations.push(registry.activeResources().reservedMemoryMB);
        await delay(5);
        return { summary: "ok" };
      },
      signal,
    );
    expect(graph.status).toBe("completed");
    expect(reservations).toEqual([728, 728]);
  });

  it("stops before dispatch when cancellation arrives during the initial save", async () => {
    const { registry, graph, signal, controller } = fixture(
      node("A"),
      node("B"),
    );
    const scheduler = new ParallelScheduler(registry, healthyGovernor(), {
      onSave: () => controller.abort(),
    });
    let executed = false;
    await scheduler.run(
      graph,
      async () => {
        executed = true;
        return { summary: "unexpected" };
      },
      signal,
    );
    expect(executed).toBe(false);
    expect(graph.tasks.map((t) => t.status)).toEqual([
      "cancelled",
      "cancelled",
    ]);
    expect(registry.activeResources().activeTotal).toBe(0);
  });

  it("serializes test runners while letting unrelated work fill idle capacity", async () => {
    const { graph, scheduler, signal } = fixture(
      node("A", { kind: "test" }),
      node("B", { requiredCapabilities: ["test"] }),
      node("C"),
    );
    const ids: string[] = [];
    let activeTests = 0,
      peak = 0;
    await scheduler.run(
      graph,
      async ({ task }) => {
        ids.push(task.id);
        if (task.id !== "C") {
          peak = Math.max(peak, ++activeTests);
          await delay(5);
          activeTests--;
        }
        return { summary: "ok" };
      },
      signal,
    );
    expect(ids).toEqual(["A", "C", "B"]);
    expect(peak).toBe(1);
  });
});

describe("World Tree integration & SQLite persistence", () => {
  it("exports valid ObjectGraph .og with zero diagnostics and recovers interrupted state safely", () => {
    const dir = mkdtempSync(join(tmpdir(), "relay-orch-"));
    tempDirs.push(dir);
    const core = new Relay(dir, "migrations");
    try {
      const graph = decomposeRequest("Build backend and tests", {
        projectId: "proj-1",
      });
      graph.status = "running";
      graph.tasks[0].status = "running";
      graph.tasks[0].summary = "Done with literal ::end directive";

      saveOrchestratorState(core, {
        graph,
        sessions: [
          {
            sessionId: "s1",
            agentId: "codex::a1",
            providerId: "codex",
            accountId: "a1",
            modelId: "m1",
            taskId: graph.tasks[0].id,
            startedAt: Date.now(),
            status: "running",
          },
        ],
        messages: [
          {
            id: "11111111-1111-1111-1111-111111111111",
            graphId: graph.id,
            taskId: graph.tasks[0].id,
            fromAgentId: "codex::a1",
            kind: "finding",
            summary: "Found auth middleware ::end",
            artifacts: ["src/auth.ts"],
            timestamp: Date.now(),
          },
        ],
        worktrees: [],
      });

      const recovered = loadOrchestratorState(core, "proj-1")!;
      expect(recovered.graph.status).toBe("paused");
      expect(recovered.graph.tasks[0].status).toBe("paused");
      expect(recovered.sessions[0].status).toBe("cancelled");

      const ogText = exportOrchestrationToObjectGraph(
        recovered.graph,
        recovered.messages,
      );
      const parsed = parseObjectGraph(ogText);
      expect(parsed.diagnostics).toEqual([]);
      expect(parsed.nodes.length).toBeGreaterThanOrEqual(3);
    } finally {
      core.db.close();
    }
  });
});

it("orders interactive assignments, serializes heavy leases and records unique attempts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "relay-device-"));
  tempDirs.push(dir);
  const db = new Relay(dir, "migrations");
  try {
    const devices = new DeviceRegistry(db, () => metrics);
    const { registry, graph, signal } = fixture(
      node("build", { category: "build" }),
      node("suite", { category: "testing" }),
      node("chat", { category: "interactive" }),
    );
    const scheduler = new ParallelScheduler(registry, healthyGovernor(), {
      devices,
    });
    const order: string[] = [];
    let heavy = 0,
      peak = 0;
    await scheduler.run(
      graph,
      async ({ task, session }) => {
        order.push(task.id);
        expect(session.deviceId).toBe(devices.localId);
        if (task.id !== "chat") {
          peak = Math.max(peak, ++heavy);
          await delay(10);
          heavy--;
        }
        return { summary: "validated" };
      },
      signal,
    );
    expect(graph.status).toBe("completed");
    expect(order[0]).toBe("chat");
    expect(peak).toBe(1);
    expect(new Set(scheduler.sessions.map((s) => s.attemptId)).size).toBe(3);
    expect(devices.list().leases).toEqual([]);
  } finally {
    db.db.close();
  }
});

it("requires an explicit manual pin even for a balanced task", async () => {
  const dir = mkdtempSync(join(tmpdir(), "relay-manual-"));
  tempDirs.push(dir);
  const db = new Relay(dir, "migrations");
  try {
    const devices = new DeviceRegistry(db, () => metrics);
    devices.configure(devices.localId, {
      policy: { ...devices.local.policy, mode: "manual" },
    });
    const { registry, graph, signal } = fixture(
      node("automatic", { deviceMode: "balanced" }),
    );
    const scheduler = new ParallelScheduler(registry, healthyGovernor(), {
      devices,
    });
    await scheduler.run(graph, async () => ({ summary: "unexpected" }), signal);
    expect(graph.status).toBe("paused");
    expect(scheduler.sessions).toHaveLength(0);
    expect(devices.acquireCall("automatic", "local", 10)).toBeUndefined();
  } finally {
    db.db.close();
  }
});

it("keeps lost remote calls fenced after restart until the exact worker confirms termination", async () => {
  const dir = mkdtempSync(join(tmpdir(), "relay-remote-"));
  tempDirs.push(dir);
  let db = new Relay(dir, "migrations");
  try {
    let devices = new DeviceRegistry(db, () => metrics);
    const { id } = devices.register("Worker");
    await devices.pair(id, async () => true);
    const epoch = devices.configure(id, {
      roles: ["worker"],
      projects: ["local"],
      state: "enabled",
      policy: {
        ...devices.local.policy,
        idleSharing: true,
        allowed: ["interactive"],
      },
    });
    const heartbeat = () =>
      devices.heartbeat(id, epoch, {
        ...metrics,
        providers: ["provider"],
        idleSeconds: 900,
        onBattery: false,
      });
    heartbeat();
    const registry = new AgentRegistry();
    const remote = registry.register(
      makeAgent("provider", "remote", {
        deviceId: id,
        verifiedAccountId: "shared",
      }),
    );
    const local = registry.register(
      makeAgent("provider", "alias", { verifiedAccountId: "shared" }),
    );
    const indirect = registry.register(
      makeAgent("provider", "alias", { agentId: "indirect" }),
    );
    const plan = (agentId: string) =>
      decomposeRequest("Check", {
        customTasks: [node("check", { preferredAgentId: agentId })],
      });
    const run = (
      graph: ReturnType<typeof plan>,
      executor: Parameters<ParallelScheduler["run"]>[1],
    ) =>
      new ParallelScheduler(registry, healthyGovernor(), {
        devices,
        permitRemote: () => true,
      }).run(graph, executor, new AbortController().signal);
    let sent = 0;
    const lost = await run(plan(remote.agentId), async () => {
      sent++;
      throw new TransientExecutionError("offline");
    });
    expect(sent).toBe(1);
    expect(lost.tasks[0].status).toBe("blocked");
    const [attempt] = devices.list().leases;
    expect(attempt.deviceId).toBe(id);
    db.db.close();
    db = new Relay(dir, "migrations");
    devices = new DeviceRegistry(db, () => metrics);
    heartbeat();
    const alias = await run(plan(local.agentId), async () => {
      sent++;
      return { summary: "duplicate" };
    });
    expect(alias.status).toBe("paused");
    expect(registry.unregister(local.agentId)).toBe(true);
    const detached = await run(plan(indirect.agentId), async () => {
      sent++;
      return { summary: "unexpected alias replay" };
    });
    expect(detached.status).toBe("paused");
    expect(sent).toBe(1);
    const receipt = {
      deviceId: id,
      attemptId: attempt.id,
      epoch,
      status: "failed",
    };
    for (const invalid of [
      { epoch: epoch + 1 },
      { deviceId: devices.localId },
      { status: "running" },
      { attemptId: devices.localId },
    ]) {
      expect(
        await devices.reconcileRemote(attempt.id, async () => ({
          ...receipt,
          ...invalid,
        })),
      ).toBe(false);
    }
    expect(
      await devices.reconcileRemote(attempt.id, async () => {
        throw Error("offline");
      }),
    ).toBe(false);
    expect(devices.list().leases).toHaveLength(1);
    expect(await devices.reconcileRemote(attempt.id, async () => receipt)).toBe(
      true,
    );
    expect(await devices.reconcileRemote(attempt.id, async () => receipt)).toBe(
      false,
    );
    expect(lost.tasks[0].status).toBe("blocked");
    const completed = await run(plan(remote.agentId), async ({ session }) => ({
      summary: "reviewed",
      remoteReceipt: {
        deviceId: session.deviceId,
        attemptId: session.attemptId,
        epoch: session.deviceEpoch,
        status: "completed",
      },
    }));
    expect(completed.status).toBe("completed");
    expect(devices.list().leases).toHaveLength(0);
    const missing = await run(plan(remote.agentId), async () => ({
      summary: "unconfirmed",
    }));
    expect(missing.tasks[0].status).toBe("blocked");
    expect(devices.list().leases).toHaveLength(1);
    const localLease = devices.acquireCall("local-only", "local", 10)!;
    expect(
      await devices.reconcileRemote(localLease.id, async () => receipt),
    ).toBe(false);
    expect(devices.finish(localLease)).toBe(true);
    expect(
      await devices.reconcileRemote(devices.list().leases[0].id, async () => ({
        deviceId: id,
        attemptId: devices.list().leases[0].id,
        epoch,
        status: "cancelled",
      })),
    ).toBe(true);
    expect(devices.list().leases).toHaveLength(0);
    const failed = await run(plan(remote.agentId), async ({ session }) => ({
      summary: "stopped remotely",
      remoteReceipt: {
        deviceId: session.deviceId,
        attemptId: session.attemptId,
        epoch: session.deviceEpoch,
        status: "failed",
      },
    }));
    expect(failed.tasks[0].status).toBe("failed");
    expect(devices.list().leases).toHaveLength(0);
    const abort = new AbortController();
    let releaseLate!: () => void;
    const lateReceipt = new Promise<void>((resolve) => {
      releaseLate = resolve;
    });
    const aborted = await new ParallelScheduler(registry, healthyGovernor(), {
      devices,
      permitRemote: () => true,
    }).run(
      plan(remote.agentId),
      async ({ session }) => {
        abort.abort();
        await lateReceipt;
        return {
          summary: "late completion",
          remoteReceipt: {
            deviceId: session.deviceId,
            attemptId: session.attemptId,
            epoch: session.deviceEpoch,
            status: "completed",
          },
        };
      },
      abort.signal,
    );
    releaseLate();
    await delay(10);
    expect(aborted.tasks[0].status).toBe("blocked");
    expect(devices.list().leases).toHaveLength(1);
  } finally {
    db.db.close();
  }
});
