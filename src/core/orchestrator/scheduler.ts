import type { DeviceRegistry, Demand } from "../infrastructure/devices";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { redact } from "../../shared/privacy";
import {
  isHighImpact,
  agentMessage,
  taskGraph,
  type ModelDescriptor,
  type ExecutionRecord,
  type AgentMessage,
  type AgentRecord,
  type ExecutionPreference,
  type ExecutionSession,
  type TaskGraph,
  type TaskNode,
} from "../../shared/orchestrator";
import { AgentRegistry } from "./registry";
import { ResourceGovernor } from "./resources";
import { detectHighImpactActions, validateDag } from "./decomposer";

export class UsageLimitError extends Error {}
export class AuthFailureError extends Error {}
export class TransientExecutionError extends Error {}

export type SelectedAgent = {
  agent: AgentRecord;
  modelId: string;
  score: number;
};

function needsWorkspace(task: TaskNode) {
  return (
    task.requiresWorktree ||
    task.kind === "implement" ||
    task.kind === "repair" ||
    task.requiredCapabilities.includes("worktree")
  );
}
export function selectAgentForTask(
  registry: AgentRegistry,
  task: TaskNode,
  preference: ExecutionPreference = "balanced",
  excludeAgentIds: Set<string> = new Set(),
  now = Date.now(),
  fits: (agent: AgentRecord, model: ModelDescriptor) => boolean = () => true,
): SelectedAgent | undefined {
  const required = new Set(task.requiredCapabilities);
  if (needsWorkspace(task)) required.add("worktree");
  const scored: SelectedAgent[] = [];
  for (const agent of registry.availableAgents(now)) {
    if (
      task.preferredAgentId !== undefined &&
      task.preferredAgentId !== agent.agentId
    )
      continue;
    if (
      excludeAgentIds.has(agent.agentId) ||
      !registry.canAcquire(agent.agentId, task.id, now)
    )
      continue;
    if (![...required].every((cap) => agent.capabilities.includes(cap)))
      continue;
    const eligibleModels = agent.models.filter(
      (model) =>
        [...required].every((cap) => model.capabilities.includes(cap)) &&
        fits(agent, model),
    );
    const model =
      eligibleModels.find(
        (m) => m.role === (task.complexity === "low" ? "light" : "reasoning"),
      ) ?? eligibleModels[0];
    if (!model) continue;

    const reliability = registry.successRate(agent.agentId);
    const latencyScore = Math.max(
      0,
      1 - Math.min(1, registry.averageLatencyMs(agent.agentId) / 10000),
    );
    const workloadPenalty =
      (agent.activeTaskIds.length / Math.max(1, agent.concurrencyLimit)) * 0.4;
    const isLocal = agent.isLocal || model.isLocal;
    const resourcePenalty = isLocal
      ? Math.min(0.5, model.estimatedMemoryMB / 2048)
      : 0;
    const remainingBonus = (agent.usageLimit.remainingFraction ?? 0.7) * 0.2;

    let score = 0;
    switch (preference) {
      case "fastest":
        score =
          model.relativeSpeed * 0.6 +
          latencyScore * 0.3 +
          reliability * 0.2 -
          workloadPenalty;
        break;
      case "quality":
        score =
          model.relativeQuality * 0.65 +
          reliability * 0.35 +
          remainingBonus -
          workloadPenalty * 0.3;
        break;
      case "min-resource":
        score =
          (isLocal ? 0.1 : 0.7) -
          resourcePenalty * 0.8 +
          reliability * 0.25 -
          workloadPenalty;
        break;
      case "max-parallel":
        score =
          (1 - workloadPenalty) * 0.65 +
          model.relativeSpeed * 0.25 +
          reliability * 0.2;
        break;
      case "balanced":
      default:
        score =
          model.relativeQuality * 0.3 +
          model.relativeSpeed * 0.2 +
          reliability * 0.25 +
          latencyScore * 0.1 +
          remainingBonus -
          workloadPenalty -
          resourcePenalty * 0.25;
        break;
    }

    if (
      agent.costClass === "metered" &&
      (preference === "balanced" || preference === "min-resource")
    )
      score -= preference === "min-resource" ? 0.35 : 0.08;
    scored.push({ agent, modelId: model.id, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored[0];
}

export type TaskExecutionInput = {
  task: TaskNode;
  agent: AgentRecord;
  modelId: string;
  session: ExecutionSession;
  dependencyMessages: AgentMessage[];
  signal: AbortSignal;
};

export type TaskExecutionResult = {
  // Transport metadata, never parsed from model text.
  remoteReceipt?: unknown;
  summary: string;
  changedFiles?: string[];
  artifacts?: string[];
  messages?: Omit<
    AgentMessage,
    "id" | "graphId" | "taskId" | "fromAgentId" | "timestamp"
  >[];
};

export type TaskExecutor = (
  input: TaskExecutionInput,
) => Promise<TaskExecutionResult>;

export type SchedulerCallbacks = {
  devices?: DeviceRegistry;
  permitRemote?: (
    task: TaskNode,
    agent: AgentRecord,
    project: string,
  ) => boolean;
  workspace?: (
    task: TaskNode,
    session: ExecutionSession,
    signal: AbortSignal,
  ) => Promise<{
    path: string;
    branch: string;
    inspect: () => Promise<string[]>;
  }>;
  onSave?: (
    graph: TaskGraph,
    sessions: ExecutionSession[],
    messages: AgentMessage[],
  ) => void;
  onMessage?: (msg: AgentMessage) => void;
  baseBackoffMs?: number;
  now?: () => number;
};

export class ParallelScheduler {
  readonly sessions: ExecutionSession[] = [];
  readonly messages: AgentMessage[] = [];
  private paused = false;
  private running = false;
  private currentGraph?: TaskGraph;
  private wake = new AbortController();

  constructor(
    readonly registry: AgentRegistry,
    readonly governor: ResourceGovernor = new ResourceGovernor(),
    private readonly callbacks: SchedulerCallbacks = {},
  ) {}

  pause() {
    this.paused = true;
    this.wake.abort();
  }

  resume() {
    this.paused = false;
    this.wake = new AbortController();
  }

  private save(graph: TaskGraph) {
    graph.updatedAt = (this.callbacks.now ?? Date.now)();
    this.callbacks.onSave?.(
      graph,
      this.currentGraph?.id === graph.id ? this.sessions : [],
      this.messages.filter((m) => m.graphId === graph.id),
    );
  }

  reassign(graph: TaskGraph, taskId: string, agentId: string): boolean {
    const task = graph.tasks.find((t) => t.id === taskId);
    if (
      !task ||
      !this.registry.get(agentId) ||
      graph.status === "cancelled" ||
      ["running", "completed", "cancelled"].includes(task.status)
    )
      return false;
    if (task.preferredAgentId !== agentId || task.status === "failed")
      task.approvedActions = [];
    task.preferredAgentId = agentId;
    if (task.status === "failed" || task.status === "blocked") {
      task.status = "queued";
      delete task.error;
      delete task.nextRetryAt;
    }
    this.save(graph);
    return true;
  }

  emitMessage(
    graphId: string,
    taskId: string,
    fromAgentId: string,
    msg: Omit<
      AgentMessage,
      "id" | "graphId" | "taskId" | "fromAgentId" | "timestamp"
    >,
  ): AgentMessage {
    const full = agentMessage.parse({
      ...msg,
      id: randomUUID(),
      graphId,
      taskId,
      fromAgentId,
      timestamp: (this.callbacks.now ?? Date.now)(),
    });
    this.messages.push(full);
    if (this.messages.length > 200) this.messages.shift();
    this.callbacks.onMessage?.(full);
    return full;
  }

  scopedContext(task: TaskNode, graphId?: string): AgentMessage[] {
    const scope =
      graphId ??
      (this.currentGraph?.tasks.includes(task)
        ? this.currentGraph.id
        : undefined);
    const allowed = new Set([task.id, ...task.dependencies]);
    return structuredClone(
      this.messages.filter(
        (m) =>
          m.graphId === scope &&
          allowed.has(m.taskId) &&
          (m.toTaskId === undefined || m.toTaskId === task.id),
      ),
    );
  }

  async run(
    graph: TaskGraph,
    executor: TaskExecutor,
    signal: AbortSignal,
  ): Promise<TaskGraph> {
    if (this.running) throw Error("Scheduler already running.");
    taskGraph.parse(graph);
    const order = validateDag(graph.tasks);
    if (graph.status === "cancelled") return graph;
    if (
      this.currentGraph &&
      (this.currentGraph.id !== graph.id ||
        this.currentGraph.projectId !== graph.projectId)
    ) {
      this.sessions.length = 0;
      this.messages.length = 0;
    }
    this.currentGraph = graph;
    this.running = true;
    const now = this.callbacks.now ?? Date.now;
    const backoff = Math.min(
      30000,
      Math.max(1, this.callbacks.baseBackoffMs ?? 100),
    );
    const running = new Set<Promise<void>>();
    const byId = new Map(graph.tasks.map((t) => [t.id, t]));
    graph.status = "running";

    function check(task: TaskNode, time: number) {
      if (!["queued", "waiting", "ready"].includes(task.status)) return;
      const deps = task.dependencies.map((id) => byId.get(id)!);
      const actions = detectHighImpactActions(task.objective);
      task.highImpactActions = [
        ...new Set([...task.highImpactActions, ...actions]),
      ];
      const unapproved = isHighImpact(task);
      if (
        deps.some((d) => ["failed", "cancelled", "blocked"].includes(d.status))
      ) {
        task.status = "blocked";
        task.error = "Blocked by failed or cancelled dependency.";
      } else if (unapproved.length) {
        task.status = "blocked";
        task.error = `Approval required: ${unapproved.join(", ")}`;
      } else if (deps.some((d) => d.status !== "completed")) {
        task.status = "queued";
      } else if (task.nextRetryAt !== undefined && task.nextRetryAt > time) {
        task.status = "waiting";
      } else {
        task.readySince ??= time;
        task.status = "ready";
      }
    }

    const devices = this.callbacks.devices;
    const demand = (
      task: TaskNode,
      agent: AgentRecord,
      memoryMB: number,
    ): Demand | undefined => {
      const id = agent.deviceId ?? devices?.localId;
      if (task.deviceId && task.deviceId !== id) return;
      const remote = id !== devices?.localId;
      if (
        remote &&
        (!devices ||
          needsWorkspace(task) ||
          task.highImpactActions.length ||
          this.callbacks.permitRemote?.(task, agent, graph.projectId) !== true)
      )
        return;
      const coordinatorMode = devices?.local.policy.mode;
      const mode = task.deviceMode ?? coordinatorMode;
      if (
        ((coordinatorMode === "manual" || mode === "manual") &&
          (!task.deviceId || !task.preferredAgentId)) ||
        (!devices && mode)
      )
        return;
      return {
        candidateId: id,
        accountKeys: devices ? this.registry.reservationKeys(agent) : undefined,
        deviceId: task.deviceId,
        project: graph.projectId,
        memoryMB,
        category:
          task.kind === "test" || task.requiredCapabilities.includes("test")
            ? "testing"
            : (task.category ?? "interactive"),
        mode,
        provider: remote ? agent.providerId : undefined,
        localOnly: !remote,
        durationSeconds: Math.ceil(task.timeoutMs / 1000),
      };
    };
    const launch = (
      task: TaskNode,
      selected: SelectedAgent,
      reservation: { memoryMB: number; testRunner: boolean; isLocal: boolean },
    ) => {
      const { agent, modelId } = selected;
      const start = now();
      const request = demand(task, agent, reservation.memoryMB);
      if (!request) return;
      const lease = devices?.acquire(
        JSON.stringify([graph.projectId, graph.id, task.id]),
        request,
      );
      if (devices && !lease) return;
      if (!this.registry.acquire(agent.agentId, task.id, start, reservation)) {
        if (lease) devices?.finish(lease);
        return;
      }
      delete task.readySince;
      let settled = false;
      let uncertain = false;
      const session: ExecutionSession = {
        sessionId: randomUUID(),
        ...(lease && {
          deviceId: lease.deviceId,
          attemptId: lease.id,
          deviceEpoch: lease.epoch,
        }),
        agentId: agent.agentId,
        providerId: agent.providerId,
        accountId: agent.accountId,
        modelId,
        taskId: task.id,
        startedAt: start,
        status: "running",
      };
      this.sessions.push(session);
      if (this.sessions.length > 100) this.sessions.shift();
      task.status = "running";
      task.attempts++;
      task.assignedAgentId = agent.agentId;
      task.assignedAccountId = agent.accountId;
      task.assignedProviderId = agent.providerId;
      task.assignedModelId = modelId;
      task.sessionId = session.sessionId;
      task.startedAt = start;
      delete task.nextRetryAt;
      delete task.finishedAt;
      delete task.error;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), task.timeoutMs);
      const combined = AbortSignal.any([signal, controller.signal]);
      const job = (async () => {
        let outcome: ExecutionRecord["outcome"] = "failed";
        let execution: Promise<TaskExecutionResult> | undefined;
        let abort: () => void = () => {};
        try {
          this.save(graph);
          combined.throwIfAborted();
          const stopped = new Promise<never>((_, reject) => {
            abort = () => reject(combined.reason);
            combined.addEventListener("abort", abort, { once: true });
          });
          execution = (async () => {
            const workspace = needsWorkspace(task)
              ? await this.callbacks.workspace?.(
                  structuredClone(task),
                  { ...session },
                  combined,
                )
              : undefined;
            combined.throwIfAborted();
            if (needsWorkspace(task) && !workspace)
              throw Error("An approved isolated worktree is required.");
            if (workspace) {
              session.worktreePath = workspace.path;
              session.branchName = workspace.branch;
              this.save(graph);
              combined.throwIfAborted();
            }
            uncertain = !!lease && lease.deviceId !== devices?.localId;
            const result = await executor({
              task: structuredClone(task),
              agent: structuredClone({
                ...agent,
                activeTaskIds: [task.id],
                history: [],
                lastError: undefined,
              }),
              modelId,
              session: { ...session },
              dependencyMessages: this.scopedContext(task, graph.id),
              signal: combined,
            });
            if (uncertain && lease) {
              const terminal = devices?.matchesRemote(
                lease,
                result.remoteReceipt,
              );
              if (!terminal)
                throw Error("Missing or conflicting remote receipt.");
              if (combined.aborted) combined.throwIfAborted();
              uncertain = false;
              if (terminal !== "completed")
                throw Error("Worker did not complete the assignment.");
            }
            combined.throwIfAborted();
            if (!workspace) {
              if (result.changedFiles?.length)
                throw Error(
                  "Unexpected changes without an isolated workspace.",
                );
              return result;
            }
            const changedFiles = await workspace.inspect();
            if (
              !changedFiles.length ||
              result.changedFiles?.some((path) => !changedFiles.includes(path))
            )
              throw Error("Assignment changes could not be verified.");
            return { ...result, changedFiles };
          })();
          const result = await Promise.race([execution, stopped]);
          combined.throwIfAborted();
          const summary = redact(result.summary).trim();
          if (!summary) throw Error("Missing task summary.");
          const changedFiles = result.changedFiles ?? [];
          const messages = result.messages ?? [];
          if (
            messages.length > 32 ||
            changedFiles.length > 200 ||
            changedFiles.some(
              (path) => typeof path !== "string" || path.length > 260,
            )
          )
            throw Error("Invalid task result.");
          if (lease) {
            settled = true;
            if (!devices?.finish(lease))
              throw Error(
                "Device attempt expired or lost authorization. Reconcile before retrying.",
              );
          }
          for (const m of messages) {
            if (
              m.toTaskId !== undefined &&
              !byId.get(m.toTaskId)?.dependencies.includes(task.id)
            )
              throw Error("Message outside dependency scope.");
            this.emitMessage(graph.id, task.id, agent.agentId, m);
          }
          this.emitMessage(graph.id, task.id, agent.agentId, {
            kind: "deliverable",
            summary: summary.slice(0, 1200),
            artifacts: (result.artifacts ?? changedFiles).slice(0, 32),
          });
          task.status = "completed";
          task.summary = summary.slice(0, 2000);
          task.changedFiles = [...changedFiles];
          session.status = outcome = "succeeded";
        } catch (error) {
          const message =
            redact(error instanceof Error ? error.message : String(error))
              .trim()
              .slice(0, 300) || "Task execution failed.";
          task.status = "failed";
          task.error = message;
          session.status = "failed";
          if (uncertain) {
            task.error =
              "Remote outcome unconfirmed. Reconcile the attempt before retrying.";
            task.status = "blocked";
            if (error instanceof UsageLimitError) outcome = "limited";
            if (error instanceof AuthFailureError)
              this.registry.markAuthFailed(agent.agentId, message);
          } else if (signal.aborted) {
            task.status = session.status = outcome = "cancelled";
            task.error = "Cancelled by user.";
          } else if (controller.signal.aborted) {
            session.status = outcome = "timeout";
            task.error = "Task timed out.";
          } else {
            const safeRetry =
              task.attempts <= task.maxRetries &&
              !needsWorkspace(task) &&
              task.highImpactActions.length === 0;
            if (
              error instanceof UsageLimitError ||
              error instanceof AuthFailureError
            ) {
              if (error instanceof UsageLimitError) outcome = "limited";
              else this.registry.markAuthFailed(agent.agentId, message);
              if (
                safeRetry &&
                task.preferredAgentId === undefined &&
                graph.mode !== "manual"
              )
                task.status = "ready";
            } else if (safeRetry && error instanceof TransientExecutionError) {
              task.status = "waiting";
              task.nextRetryAt =
                now() + Math.min(30000, backoff * 2 ** (task.attempts - 1));
            }
          }
          this.emitMessage(graph.id, task.id, agent.agentId, {
            kind: "blocker",
            summary: task.error,
            artifacts: [],
            passed: false,
          });
        } finally {
          clearTimeout(timeout);
          combined.removeEventListener("abort", abort);
          const end = now();
          session.finishedAt = task.finishedAt = end;
          const release = () => {
            if (lease && !settled && !uncertain) devices?.finish(lease);
            this.registry.release(
              agent.agentId,
              task.id,
              modelId,
              outcome,
              end - start,
              task.error,
              end,
              undefined,
              session.sessionId,
            );
          };
          // An executor ignoring Stop must not free its account or resource slots prematurely.
          if (execution && combined.aborted)
            void execution.then(release, release);
          else release();
          this.save(graph);
        }
      })().finally(() => running.delete(job));
      running.add(job);
    };

    try {
      for (const t of graph.tasks) {
        // An interrupted run may already have had side effects. Never replay it on Resume.
        if (
          t.status === "paused" &&
          !this.paused &&
          ((!t.attempts && !t.error) || t.nextRetryAt !== undefined)
        ) {
          t.status = "queued";
        }
      }
      while (true) {
        if (signal.aborted) {
          for (const t of graph.tasks) {
            if (["queued", "ready", "waiting", "paused"].includes(t.status))
              t.status = "cancelled";
          }
          graph.status = "cancelled";
          this.save(graph);
          break;
        }
        if (this.paused) {
          if (running.size) {
            await Promise.race(running);
            continue;
          }
          for (const t of graph.tasks) {
            if (
              ["queued", "ready", "waiting"].includes(t.status) &&
              (!t.attempts || t.nextRetryAt !== undefined)
            )
              t.status = "paused";
          }
          graph.status = "paused";
          this.save(graph);
          break;
        }

        const time = now();
        this.registry.resetUsageCooldowns(time);
        for (const id of order) check(byId.get(id)!, time);
        const at = now();
        const rank = (t: TaskNode) =>
          t.priority * 2 +
          (t.category === "interactive"
            ? 1
            : t.category === "background"
              ? -1
              : 0) +
          Math.floor(Math.max(0, at - (t.readySince ?? at)) / 60000);
        const ready = graph.tasks
          .filter((t) => t.status === "ready")
          .sort((a, b) => rank(b) - rank(a));
        for (const task of ready) {
          if (signal.aborted || this.paused) break;
          check(task, now());
          if (
            task.status !== "ready" ||
            (graph.mode === "manual" && !task.preferredAgentId)
          )
            continue;
          const active = this.registry.activeResources();
          const testRunner =
            task.kind === "test" || task.requiredCapabilities.includes("test");
          const memory = (agent: AgentRecord, model: ModelDescriptor) =>
            task.estimatedMemoryMB +
            Math.max(agent.estimatedMemoryMB, model.estimatedMemoryMB);
          const sample = this.governor.sample();
          const deviceMode = task.deviceMode ?? devices?.local.policy.mode;
          const selected = selectAgentForTask(
            this.registry,
            task,
            deviceMode === "quality"
              ? "quality"
              : deviceMode === "eco"
                ? "min-resource"
                : deviceMode === "parallel"
                  ? "max-parallel"
                  : graph.preference,
            new Set(),
            now(),
            (agent, model) => {
              const request = demand(task, agent, memory(agent, model));
              if (!request || (devices && !devices.select(request)))
                return false;
              return this.governor.canLaunch(
                {
                  ...active,
                  isLocal: agent.isLocal || model.isLocal,
                  estimatedMemoryMB: memory(agent, model),
                  testRunner,
                  mode: graph.mode,
                },
                sample,
              );
            },
          );
          if (!selected) continue;
          const model = selected.agent.models.find(
            (m) => m.id === selected.modelId,
          )!;
          if (signal.aborted || this.paused) break;
          launch(task, selected, {
            memoryMB: memory(selected.agent, model),
            isLocal: selected.agent.isLocal || model.isLocal,
            testRunner,
          });
        }

        if (running.size) {
          await Promise.race(running);
          continue;
        }
        if (signal.aborted || this.paused) continue;
        const nextRetry = Math.min(
          ...graph.tasks
            .filter((t) => t.status === "waiting")
            .map((t) => t.nextRetryAt!),
        );
        if (Number.isFinite(nextRetry)) {
          const wake = AbortSignal.any([signal, this.wake.signal]);
          await delay(
            Math.max(1, Math.min(nextRetry - now(), 5000)),
            undefined,
            { signal: wake },
          ).catch((error) => {
            if (!wake.aborted) throw error;
          });
          continue;
        }
        graph.status = graph.tasks.every((t) => t.status === "completed")
          ? "completed"
          : graph.tasks.some((t) => ["failed", "blocked"].includes(t.status))
            ? "failed"
            : graph.tasks.some((t) => t.status === "cancelled")
              ? "cancelled"
              : "paused";
        this.save(graph);
        break;
      }
    } finally {
      await Promise.allSettled(running);
      this.running = false;
    }
    return graph;
  }
}
