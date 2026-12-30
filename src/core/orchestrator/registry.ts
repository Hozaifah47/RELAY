import { randomUUID } from "node:crypto";
import { canSend, type Catalog } from "../../shared/delegation";
import type { ExecutionState } from "../../shared/execution";
import {
  agentCapability,
  agentRecord,
  type AgentRecord,
  type AuthStatus,
  type ExecutionRecord,
  type ModelDescriptor,
  type UsageLimitState,
} from "../../shared/orchestrator";

const DEFAULT_COOLDOWN_MS = 15 * 60 * 1000;
const MAX_HISTORY = 50;

type Reservation = {
  memoryMB: number;
  testRunner: boolean;
  isLocal: boolean;
};

function usageState(remaining: number | undefined): UsageLimitState {
  if (remaining === undefined) return "unknown";
  if (remaining === 0) return "exhausted";
  return remaining < 0.1 ? "limited" : "ok";
}

function mapAuth(
  auth: ExecutionState["providers"][number]["auth"],
): AuthStatus {
  if (auth === "signed in") return "authenticated";
  if (auth === "signed out") return "unauthenticated";
  if (auth === "not required") return "not-required";
  return "unknown";
}

function buildAgentId(providerId: string, accountId: string) {
  return `${providerId}::${accountId}`;
}

export class AgentRegistry {
  private readonly agents = new Map<string, AgentRecord>();
  private readonly providerUnavailable = new Set<string>();

  private readonly executionIds = new Set<string>();
  private readonly catalogIds = new Set<string>();
  private readonly reservations = new Map<string, Map<string, Reservation>>();

  register(input: AgentRecord): AgentRecord {
    const parsed = agentRecord.parse(input);
    const existing = this.agents.get(parsed.agentId);
    if (
      existing &&
      (existing.providerId !== parsed.providerId ||
        existing.accountId !== parsed.accountId)
    )
      throw Error("Agent identity changed.");
    if (existing?.activeTaskIds.length) throw Error("Agent is busy.");
    this.agents.set(parsed.agentId, parsed);
    return parsed;
  }

  unregister(agentId: string): boolean {
    if (this.agents.get(agentId)?.activeTaskIds.length) return false;
    this.catalogIds.delete(agentId);
    this.executionIds.delete(agentId);
    return this.agents.delete(agentId);
  }

  get(agentId: string): AgentRecord | undefined {
    return this.agents.get(agentId);
  }

  list(): AgentRecord[] {
    return [...this.agents.values()];
  }

  private account(agent: AgentRecord) {
    return this.list().filter(
      (a) =>
        a.providerId === agent.providerId && a.accountId === agent.accountId,
    );
  }

  private eligible(agent: AgentRecord, now: number) {
    return (
      agent.available &&
      agent.models.length > 0 &&
      !this.providerUnavailable.has(agent.providerId) &&
      (agent.authStatus === "authenticated" ||
        agent.authStatus === "not-required") &&
      agent.usageLimit.state === "ok" &&
      (agent.usageLimit.remainingFraction ?? 1) >= 0.1 &&
      (agent.usageLimit.cooldownUntil === undefined ||
        agent.usageLimit.cooldownUntil <= now)
    );
  }

  availableAgents(now = Date.now()): AgentRecord[] {
    return this.list().filter((agent) => this.eligible(agent, now));
  }

  canAcquire(agentId: string, taskId: string, now = Date.now()) {
    const agent = this.agents.get(agentId);
    if (!agent || !this.eligible(agent, now)) return false;
    const peers = this.account(agent);
    const active = peers.flatMap((a) => a.activeTaskIds);
    return (
      !active.includes(taskId) &&
      peers.every((a) => active.length < a.concurrencyLimit)
    );
  }

  private sync(ids: Set<string>, records: AgentRecord[]) {
    for (const id of ids) {
      const previous = this.agents.get(id);
      if (previous) previous.available = false;
    }
    ids.clear();
    for (const record of records) {
      this.agents.set(record.agentId, record);
      ids.add(record.agentId);
    }
    return records;
  }

  markProviderUnavailable(providerId: string, unavailable: boolean) {
    if (unavailable) this.providerUnavailable.add(providerId);
    else this.providerUnavailable.delete(providerId);
  }

  isProviderUnavailable(providerId: string): boolean {
    return this.providerUnavailable.has(providerId);
  }

  // Distinct provider/account/model import from T3 orchestrator_capabilities / ExecutionState.
  // Never reads, stores, or logs credentials or tokens.
  syncFromExecutionState(
    state: ExecutionState,
    now = Date.now(),
  ): AgentRecord[] {
    const updated: AgentRecord[] = [];
    for (const p of state.providers) {
      const accountId = p.id;
      const providerId = p.name;
      const agentId = buildAgentId(providerId, accountId);
      const existing = this.agents.get(agentId);
      const models: ModelDescriptor[] = p.models.map((id) => ({
        id,
        label: id,
        role: /light|mini|flash|small|phi/i.test(id) ? "light" : "reasoning",
        capabilities: ["text"],
        relativeQuality: /high|pro|astra|opus|sonnet|hydrogen/i.test(id)
          ? 0.9
          : 0.72,
        relativeSpeed: /flash|mini|light|low|helium/i.test(id) ? 0.85 : 0.6,
        estimatedMemoryMB: 0,
        isLocal: false,
      }));
      const remaining = p.remaining;
      const limitState = usageState(remaining);
      const record: AgentRecord = agentRecord.parse({
        agentId,
        providerId,
        accountId,
        displayName: `${providerId} (${accountId})`.slice(0, 160),
        models,
        capabilities: models.length
          ? [...new Set(models.flatMap((m) => m.capabilities))]
          : [],
        authStatus: mapAuth(p.auth),
        available:
          state.status === "connected" &&
          state.preference === "prefer-t3" &&
          p.available &&
          p.verified &&
          models.length > 0,
        currentTaskId: existing?.currentTaskId,
        activeTaskIds: existing?.activeTaskIds ?? [],
        concurrencyLimit: existing?.concurrencyLimit ?? 1,
        usageLimit: {
          state: limitState,
          remainingFraction: remaining,
          cooldownUntil: existing?.usageLimit.cooldownUntil,
          checkedAt: now,
        },
        lastSuccessAt: existing?.lastSuccessAt,
        lastError: existing?.lastError,
        history: existing?.history ?? [],
        estimatedMemoryMB: 0,
        isLocal: false,
      });
      updated.push(record);
    }
    return this.sync(this.executionIds, updated);
  }

  // Import existing RELAY Catalog[] (Local, Compatible, Codex, OpenCode, Antigravity, T3:*).
  syncFromCatalogs(catalogs: Catalog[], now = Date.now()): AgentRecord[] {
    const updated: AgentRecord[] = [];
    for (const c of catalogs) {
      if (c.status === "absent") continue;
      const isLocal = c.provider === "Local";
      const accountId = c.cliAccount ? `${c.provider}:account` : c.provider;
      const agentId = buildAgentId(c.provider, accountId);
      const existing = this.agents.get(agentId);
      const models: ModelDescriptor[] = c.models
        .filter(
          (m) =>
            m.provider === c.provider &&
            (m.remaining === undefined || m.remaining >= 0.1),
        )
        .map(
          (m) =>
            ({
              id: m.id,
              label: m.label,
              role: m.role,
              capabilities: agentCapability.options.filter((cap) =>
                m.capabilities.includes(cap),
              ),
              contextWindow: m.context,
              relativeQuality: m.role === "reasoning" ? 0.85 : 0.6,
              relativeSpeed: m.latency
                ? Math.max(0.1, Math.min(1, 1 - m.latency / 10000))
                : m.role === "light"
                  ? 0.85
                  : 0.6,
              estimatedMemoryMB: isLocal ? 512 : 0,
              isLocal,
            }) satisfies ModelDescriptor,
        )
        .filter((m) => m.capabilities.length > 0);
      const minFraction = c.limits.length
        ? Math.min(...c.limits.map((l) => l.fraction))
        : c.models.length && c.models.every((m) => m.remaining !== undefined)
          ? Math.max(...c.models.map((m) => m.remaining!))
          : undefined;
      const limitState =
        isLocal && minFraction === undefined ? "ok" : usageState(minFraction);
      const auth: AuthStatus =
        c.status === "signed out"
          ? "unauthenticated"
          : isLocal
            ? "not-required"
            : c.status === "ready"
              ? "authenticated"
              : "unknown";
      const record = agentRecord.parse({
        agentId,
        providerId: c.provider,
        accountId,
        displayName: c.provider,
        models,
        capabilities: [...new Set(models.flatMap((m) => m.capabilities))],
        authStatus: auth,
        available: canSend(c) && models.length > 0,
        currentTaskId: existing?.currentTaskId,
        activeTaskIds: existing?.activeTaskIds ?? [],
        concurrencyLimit: existing?.concurrencyLimit ?? (isLocal ? 1 : 2),
        usageLimit: {
          state: limitState,
          remainingFraction: minFraction,
          cooldownUntil: existing?.usageLimit.cooldownUntil,
          checkedAt: c.checked ?? now,
        },
        lastSuccessAt: existing?.lastSuccessAt,
        lastError: existing?.lastError,
        history: existing?.history ?? [],
        estimatedMemoryMB: isLocal ? 512 : 0,
        isLocal,
      });
      updated.push(record);
    }
    return this.sync(this.catalogIds, updated);
  }

  activeResources() {
    let activeLocal = 0,
      activeRemote = 0,
      activeTestRunners = 0,
      reservedMemoryMB = 0;
    for (const agent of this.agents.values()) {
      for (const taskId of agent.activeTaskIds) {
        const reservation = this.reservations.get(agent.agentId)?.get(taskId);
        if (reservation?.isLocal ?? agent.isLocal) activeLocal++;
        else activeRemote++;
        if (reservation?.testRunner) activeTestRunners++;
        reservedMemoryMB += reservation?.memoryMB ?? agent.estimatedMemoryMB;
      }
    }
    return {
      activeLocal,
      activeRemote,
      activeTotal: activeLocal + activeRemote,
      activeTestRunners,
      reservedMemoryMB,
    };
  }

  acquire(
    agentId: string,
    taskId: string,
    now = Date.now(),
    reservation?: Reservation,
  ): boolean {
    const agent = this.agents.get(agentId);
    if (!agent || !this.canAcquire(agentId, taskId, now)) return false;
    if (reservation) {
      const tasks =
        this.reservations.get(agentId) ?? new Map<string, Reservation>();
      tasks.set(taskId, reservation);
      this.reservations.set(agentId, tasks);
    }
    agent.activeTaskIds = [...agent.activeTaskIds, taskId];
    agent.currentTaskId = taskId;
    return true;
  }

  release(
    agentId: string,
    taskId: string,
    modelId: string,
    outcome: ExecutionRecord["outcome"],
    durationMs: number,
    error?: string,
    now = Date.now(),
    cooldownMs = DEFAULT_COOLDOWN_MS,
    sessionId: string = randomUUID(),
  ) {
    const agent = this.agents.get(agentId);
    if (!agent?.activeTaskIds.includes(taskId)) return;
    const tasks = this.reservations.get(agentId);
    tasks?.delete(taskId);
    if (!tasks?.size) this.reservations.delete(agentId);
    agent.activeTaskIds = agent.activeTaskIds.filter((id) => id !== taskId);
    agent.currentTaskId = agent.activeTaskIds.at(-1);
    const entry: ExecutionRecord = {
      taskId,
      sessionId,
      modelId,
      outcome,
      durationMs: Math.max(0, Math.round(durationMs)),
      finishedAt: now,
      ...(error ? { error: error.slice(0, 240) } : {}),
    };
    agent.history = [...agent.history.slice(-(MAX_HISTORY - 1)), entry];
    if (outcome === "succeeded") {
      agent.lastSuccessAt = now;
    } else if (outcome === "limited") {
      this.markUsageLimited(agentId, error, cooldownMs, now);
    } else if (error) {
      agent.lastError = error.slice(0, 240);
    }
  }

  markUsageLimited(
    agentId: string,
    reason = "Usage limit reached",
    cooldownMs = DEFAULT_COOLDOWN_MS,
    now = Date.now(),
  ) {
    const agent = this.agents.get(agentId);
    if (!agent) return;
    for (const peer of this.account(agent)) {
      peer.usageLimit = {
        state: "exhausted",
        remainingFraction: 0,
        cooldownUntil: now + cooldownMs,
        checkedAt: now,
      };
      peer.lastError = reason.slice(0, 240);
    }
  }

  markAuthFailed(agentId: string, reason = "Authentication required") {
    const agent = this.agents.get(agentId);
    if (!agent) return;
    for (const peer of this.account(agent)) {
      peer.authStatus = "unauthenticated";
      peer.available = false;
      peer.lastError = reason.slice(0, 240);
    }
  }

  successRate(agentId: string): number {
    const agent = this.agents.get(agentId);
    if (!agent || agent.history.length === 0) return 0.75;
    const ok = agent.history.filter((h) => h.outcome === "succeeded").length;
    return ok / agent.history.length;
  }

  averageLatencyMs(agentId: string): number {
    const agent = this.agents.get(agentId);
    if (!agent || agent.history.length === 0) return 2000;
    const total = agent.history.reduce((sum, h) => sum + h.durationMs, 0);
    return total / agent.history.length;
  }

  resetUsageCooldowns(now = Date.now()) {
    for (const agent of this.agents.values()) {
      if (
        (agent.usageLimit.state === "limited" ||
          agent.usageLimit.state === "exhausted") &&
        agent.usageLimit.cooldownUntil !== undefined &&
        agent.usageLimit.cooldownUntil <= now
      ) {
        agent.usageLimit = {
          ...agent.usageLimit,
          state: "unknown",
          cooldownUntil: undefined,
        };
      }
    }
  }
}
