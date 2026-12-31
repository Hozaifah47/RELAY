import type {
  Candidate,
  Coordination,
  QueueAction,
  TeamScheduling,
} from "../../shared/delegation";
import { agentRecord, taskNode } from "../../shared/orchestrator";
import type { Step } from "../../shared/team";
import { canHandle } from "../routing";
import { AgentRegistry } from "./registry";
import { ResourceGovernor } from "./resources";
import { selectAgentForTask } from "./scheduler";

// Only reviewed models enter the queue. T3 slots bind to distinct instances.
export function managedQueue(
  state: Coordination,
  members: [Candidate, Candidate],
  maximum: 1 | 2,
  settings: TeamScheduling | undefined,
  tokens: number,
  signal: AbortSignal,
  check: () => void,
  save: () => void,
  device?: import("../../shared/devices").Device,
) {
  const registry = new AgentRegistry();
  const governor = new ResourceGovernor();
  if (device) {
    governor.budget.minAvailableMemoryMB = Math.max(
      governor.budget.minAvailableMemoryMB,
      device.policy.reserveMB,
    );
    governor.budget.maxLoadPerCore = device.policy.maxLoad;
  }
  const ids = ["coder", "reviewer"] as const;
  const queue: NonNullable<Coordination["queue"]> = {
    manual: settings?.manual ?? false,
    preference: settings?.preference ?? "balanced",
    limit: maximum === 1 ? 1 : (settings?.limit ?? maximum),
    paused: !!settings?.manual,
    workers: [
      { provider: members[0].provider, id: members[0].id },
      { provider: members[1].provider, id: members[1].id },
    ],
    capacity: 1,
  };
  state.queue = queue;
  const pinned = new Map<string, Candidate>();
  const reserved = new Map<string, Candidate>();
  let wake: (() => void) | undefined;
  for (const [i, m] of members.entries()) {
    const remote = m.provider.startsWith("T3:");
    registry.register(
      agentRecord.parse({
        deviceId: device?.id,
        agentId: ids[i],
        providerId: m.provider,
        accountId: remote ? m.provider.slice(3) : ids[i],
        displayName: m.label || m.id,
        models: [
          {
            id: m.id,
            label: m.label || m.id,
            role: m.role,
            capabilities: ["text"],
            isLocal: !remote,
            relativeSpeed:
              m.latency === undefined
                ? m.role === "light"
                  ? 0.8
                  : 0.6
                : 1 / (1 + m.latency / 1000),
            relativeQuality: m.role === "reasoning" ? 0.85 : 0.6,
          },
        ],
        capabilities: ["text"],
        available: canHandle(m, tokens),
        authStatus: remote ? "authenticated" : "not-required",
        isLocal: !remote,
        usageLimit: {
          state: m.remaining === 0 ? "exhausted" : "ok",
          remainingFraction: m.remaining,
        },
      }),
    );
  }
  const capacity = () => {
    queue.capacity =
      queue.limit === 1 ||
      device?.policy.maxWorkers === 1 ||
      device?.policy.mode === "eco" ||
      queue.preference === "min-resource" ||
      governor.effectiveMaxConcurrency(
        queue.preference === "max-parallel" ? "max-parallel" : "balanced",
      ) < 2
        ? 1
        : 2;
    return queue.capacity;
  };
  capacity();
  function control(action: QueueAction) {
    check();
    if (action === "pause") queue.paused = true;
    else if (action === "resume") {
      queue.paused = false;
      wake?.();
    } else if ("limit" in action) {
      if (action.limit > maximum) throw Error("One worker is enabled.");
      queue.limit = action.limit;
      capacity();
    } else {
      const step = state.steps.find((s) => s.id === action.step);
      const model = members[ids.indexOf(action.worker)];
      if (
        !queue.paused ||
        !step ||
        !["queued", "ready"].includes(step.status) ||
        !canHandle(model, tokens)
      )
        throw Error("Pause the queue and choose a pending assignment.");
      pinned.set(step.id, model);
      step.slot = action.worker;
      step.model = { provider: model.provider, id: model.id };
    }
    save();
  }
  const wait = async () => {
    while (queue.paused) {
      signal.throwIfAborted();
      await new Promise<void>((resolve) => {
        wake = () => {
          signal.removeEventListener("abort", wake!);
          wake = undefined;
          resolve();
        };
        signal.addEventListener("abort", wake, { once: true });
      });
    }
    signal.throwIfAborted();
    check();
  };
  return {
    control,
    wait,
    capacity,
    pinned,
    reserved,
    eligible(step: Step, preferred: Candidate) {
      const pin = pinned.get(step.id);
      const available = members.filter(
        (m) => canHandle(m, tokens) && ![...reserved.values()].includes(m),
      );
      const first =
        pin ?? (available.includes(preferred) ? preferred : available[0]);
      if (!first || !available.includes(first)) return false;
      const selected = selectAgentForTask(
        registry,
        taskNode.parse({
          id: step.id,
          title: step.id,
          objective: step.id,
          preferredAgentId:
            pin || queue.preference === "balanced"
              ? ids[members.indexOf(first)]
              : undefined,
        }),
        queue.preference,
        new Set(ids.filter((_, i) => !available.includes(members[i]))),
      );
      if (!selected) return false;
      const model =
        members[ids.findIndex((id) => id === selected.agent.agentId)];
      reserved.set(step.id, model);
      return true;
    },
    async execute(step: Step, model: Candidate, run: () => Promise<string>) {
      const id = ids[members.indexOf(model)];
      if (!registry.acquire(id, step.id)) throw Error("Worker unavailable.");
      reserved.set(step.id, model);
      const start = Date.now();
      let ok = false;
      try {
        const result = await run();
        ok = true;
        return result;
      } finally {
        registry.release(
          id,
          step.id,
          model.id,
          ok ? "succeeded" : "failed",
          Date.now() - start,
        );
        reserved.delete(step.id);
      }
    },
  };
}
