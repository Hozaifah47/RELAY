import { T3Leases, type T3Lease, type LeaseStore } from "./t3-leases.ts";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import type {
  AgentExecutionBackend,
  Launch,
  ProviderInfo,
  ThreadResult,
} from "./execution";
import { connectMcp, type T3Session } from "./t3-mcp.ts";
import { cachedLimits, inspectCli, installedCli, type Cli } from "./t3-cli.ts";
import { modelName } from "../../shared/connections.ts";
import { containsSecret } from "../../shared/privacy.ts";
import {
  executionState,
  type Capability,
  type ExecutionState,
} from "../../shared/execution.ts";
import type { AgentProvider } from "../routing";
import type { AgentAdapter } from "./agent";

const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const items = (v: unknown) => (Array.isArray(v) ? v : []);
const identifier = (v: unknown) =>
  typeof v === "string" && !containsSecret(v)
    ? modelName.safeParse(v).data
    : undefined;
const terminal = new Set([
  "completed",
  "failed",
  "rolled_back",
  "cancelled",
  "interrupted",
]);
function matchingRun(
  raw: Record<string, unknown>,
  id: string,
  owned: { runId: string; provider: string; model: string },
) {
  const thread = obj(raw.thread);
  const matches = items(raw.recentRuns)
    .map(obj)
    .filter((r) => r.runId === owned.runId);
  const [run] = matches;
  if (
    (thread.threadId ?? thread.id) !== id ||
    matches.length !== 1 ||
    thread.movedTo != null ||
    (thread.activeRunId != null &&
      (thread.activeRunId !== owned.runId ||
        terminal.has(String(run?.status)))) ||
    (thread.latestRunId != null && thread.latestRunId !== owned.runId) ||
    (terminal.has(String(run?.status)) &&
      thread.status != null &&
      thread.status !== "idle" &&
      thread.status !== run.status) ||
    !run ||
    typeof run.status !== "string" ||
    run.providerInstanceId !== owned.provider ||
    run.model !== owned.model ||
    (run.executedModel != null && run.executedModel !== owned.model)
  )
    throw Error("Unexpected T3 run.");
  return run;
}
const toolNames = {
  providers: [
    "orchestrator_capabilities",
    "t3_provider_list",
    "t3_providers_list",
  ],
  projects: ["t3_project_list"],
  launch: ["t3_thread_launch"],
  read: ["t3_thread_read"],
  stop: ["t3_thread_interrupt"],
  send: ["t3_thread_send"],
  configure: ["t3_thread_configure"],
};
type Operation = keyof typeof toolNames;
export function providerMetadata(raw: unknown): ProviderInfo[] {
  const result: ProviderInfo[] = [];
  for (const value of items(obj(raw).providers).slice(0, 32)) {
    const p = obj(value);
    const id = identifier(
      p.providerInstanceId ?? p.instanceId ?? p.id ?? p.provider,
    );
    if (!id || id.length > 57 || result.some((v) => v.id === id)) continue;
    const auth = obj(p.auth).status ?? p.authStatus ?? p.authenticated;
    const models = items(p.models)
      .flatMap(
        (m) =>
          identifier(
            typeof m === "string"
              ? m
              : (obj(m).slug ?? obj(m).id ?? obj(m).model),
          ) ?? [],
      )
      .slice(0, 100);
    const signedOut =
      auth === false || auth === "unauthenticated" || auth === "signed-out";
    result.push({
      id,
      name: identifier(p.driverKind ?? p.provider ?? p.kind) ?? id,
      models: [...new Set(models)],
      auth: signedOut
        ? "signed out"
        : auth === true || auth === "authenticated" || auth === "signed-in"
          ? "signed in"
          : auth === "not-required"
            ? "not required"
            : "unknown",
      available:
        p.canRunChildTask !== false &&
        (!p.runtimeModes ||
          items(p.runtimeModes).includes("approval-required")) &&
        !signedOut &&
        p.enabled !== false &&
        p.available !== false &&
        !["error", "unavailable", "disabled"].includes(String(p.status)) &&
        !!models.length,
      verified: false,
      remaining: z.number().min(0).max(1).safeParse(p.remaining).data,
    });
  }
  return result;
}
export class T3CodeBackend implements AgentExecutionBackend {
  readonly id = "t3";
  private state: ExecutionState = {
    preference: "prefer-t3",
    status: "unchecked",
    providers: [],
    capabilities: [],
  };
  private endpoint?: string;
  private session?: T3Session;
  private stopping = new Set<Promise<void>>();
  private issued = new Set<string>();
  private launching = new Set<string>();
  // A lost launch or interrupt response cannot establish that an account is idle.
  private leases: T3Leases;
  private owned = new Map<
    string,
    {
      provider: string;
      model: string;
      runId: string;
      lease: T3Lease;
      uncertain?: boolean;
    }
  >();
  private verified = new Set<string>();
  private verifiedAt?: number;
  private generation = 0;
  constructor(
    private home: string,
    private open: (url: string) => void,
    private cli: Cli | undefined = installedCli(home),
    private connectSession = connectMcp,
    store?: LeaseStore,
  ) {
    this.leases = new T3Leases(store);
  }
  getHealth() {
    return executionState.parse({
      ...this.state,
      providers: this.state.providers.map((p) => ({
        ...p,
        verified: this.verified.has(p.id),
        available: p.available && !this.leases.get(p.id),
      })),
    });
  }
  supports(c: Capability) {
    return this.state.capabilities.includes(c);
  }
  private tool(k: Operation) {
    return toolNames[k].find((name) => this.session?.tools.has(name));
  }
  private async invoke(
    k: Operation,
    args: Record<string, unknown>,
    signal: AbortSignal,
  ) {
    const name = this.tool(k),
      session = this.session;
    if (!session || !name) throw Error("Unavailable T3 operation.");
    signal.throwIfAborted();
    const raw = await session.call(name, args, signal);
    if (this.session !== session) throw Error("T3 disconnected.");
    return raw;
  }
  // Listing linked environments can probe other machines. Diagnostics only read help.
  async countEnvironments(signal: AbortSignal) {
    const generation = this.generation;
    if (!this.cli || !this.state.capabilities.includes("environments"))
      throw Error("Environment listing unavailable.");
    delete this.state.linkedCount;
    try {
      const raw = await this.cli(["environment", "list", "--json"], signal);
      const entries = z
        .array(z.record(z.string(), z.unknown()))
        .max(1024)
        .parse(JSON.parse(raw));
      signal.throwIfAborted();
      if (generation !== this.generation) throw Error();
      this.state.linkedCount = entries.length;
    } catch {
      throw Error("Could not verify linked environments.");
    }
  }
  async detectInstallation(signal: AbortSignal) {
    if (this.state.status === "disabled") return this.getHealth();
    if (!this.cli) this.cli = installedCli(this.home);
    if (!this.cli) {
      this.state.status = "missing";
      return this.getHealth();
    }
    try {
      const { endpoint, version, service, capabilities, remote } =
        await inspectCli(this.cli, signal);
      if (endpoint !== this.endpoint || version !== this.state.version)
        await this.dispose();
      this.endpoint = endpoint;
      const limits = capabilities.includes("usage")
        ? await cachedLimits(this.cli, signal).catch(() => undefined)
        : undefined;
      signal.throwIfAborted();
      this.state = {
        ...this.state,
        service,
        limits,
        version,
        environment: endpoint ? new URL(endpoint).origin : undefined,
        capabilities: this.session ? this.state.capabilities : capabilities,
        status: this.session
          ? "connected"
          : endpoint
            ? "authorization required"
            : remote
              ? "remote blocked"
              : "offline",
      };
    } catch {
      await this.dispose();
      this.cli = undefined;
      signal.throwIfAborted();
      this.state.status = "incompatible";
    }
    return this.getHealth();
  }
  async connect(signal: AbortSignal) {
    await this.detectInstallation(signal);
    if (!this.endpoint || this.state.preference === "direct") return;
    try {
      if (!this.session) {
        this.session = await this.connectSession(
          this.endpoint,
          this.open,
          signal,
        );
        signal.throwIfAborted();
        for (const k of Object.keys(toolNames) as Operation[])
          if (this.tool(k)) this.state.capabilities.push(k);
        this.generation++;
      }
      this.state.status = "connected";
      if (this.tool("providers")) await this.discoverProviders(signal);
      if (this.launchFields()) await this.reconcile(signal);
      this.state.lastConnected = Date.now();
    } catch {
      await this.dispose();
      signal.throwIfAborted();
      this.state.status = "connection failed";
    }
  }
  // The list filter identifies our scratch thread, not necessarily its first run.
  // Never infer ownership from a title, a timestamp, or a missing response.
  private async locate(provider: string, lease: T3Lease, signal: AbortSignal) {
    if (lease.threadId && lease.runId)
      return { threadId: lease.threadId, runId: lease.runId };
    const session = this.session;
    const schema = session?.tools.get("t3_thread_list");
    if (
      lease.threadId ||
      lease.runId ||
      !session?.textOnly ||
      !schema?.properties?.clientRequestId ||
      schema.required?.some((name) => name !== "clientRequestId")
    )
      return;
    signal.throwIfAborted();
    const response = obj(
      await session.call(
        "t3_thread_list",
        { clientRequestId: lease.requestId },
        signal,
      ),
    );
    if (
      this.session !== session ||
      response.total !== 1 ||
      response.nextCursor !== null ||
      items(response.threads).length !== 1
    )
      return;
    const hit = obj(items(response.threads)[0]);
    const threadId = identifier(hit.threadId),
      runId = identifier(hit.latestRunId);
    if (
      !threadId ||
      !runId ||
      hit.movedTo != null ||
      hit.providerInstanceId !== provider ||
      hit.model !== lease.model ||
      hit.runtimeMode !== "approval-required" ||
      (hit.clientRequestId != null && hit.clientRequestId !== lease.requestId)
    )
      return;
    return { threadId, runId };
  }
  private async reconcile(signal: AbortSignal) {
    const generation = this.generation;
    for (const p of this.state.providers) {
      const lease = this.leases.get(p.id);
      if (
        !lease ||
        this.launching.has(lease.requestId) ||
        lease.origin !== this.state.environment ||
        !p.available ||
        p.auth === "unknown" ||
        !p.models.includes(lease.model)
      )
        continue;
      try {
        const match = await this.locate(p.id, lease, signal);
        if (!match || generation !== this.generation) continue;
        const { threadId, runId } = match;
        const owner = this.owned.get(threadId);
        if (
          owner &&
          (!owner.uncertain || owner.runId !== runId || owner.provider !== p.id)
        )
          continue;
        const raw = obj(
          await this.invoke(
            "read",
            { threadId, view: "messages", limit: 1, maxCharsPerItem: 1 },
            signal,
          ),
        );
        signal.throwIfAborted();
        if (generation !== this.generation) return;
        const run = matchingRun(raw, threadId, {
          provider: p.id,
          model: lease.model,
          runId,
        });
        let observed = lease;
        if (!lease.threadId) {
          if (
            run.ordinal !== 1 ||
            items(raw.recentRuns).length !== 1 ||
            (!terminal.has(String(run.status)) &&
              ![
                "preparing",
                "queued",
                "starting",
                "running",
                "waiting",
              ].includes(String(run.status)))
          )
            continue;
          observed = this.leases.bind(p.id, lease, threadId, runId);
        }
        if (terminal.has(String(run.status))) {
          this.leases.release(p.id, observed);
          if (owner && this.owned.get(threadId) === owner)
            this.owned.delete(threadId);
        }
      } catch {
        signal.throwIfAborted();
        // Missing or mismatched run evidence keeps the reservation intact.
      }
    }
  }
  async setPreference(preference: ExecutionState["preference"]) {
    if (preference === "direct") await this.dispose();
    this.state.preference = preference;
  }
  async discoverProviders(signal: AbortSignal) {
    const providers = providerMetadata(
      await this.invoke("providers", {}, signal),
    );
    this.state.providers = providers.map((p) => ({
      ...p,
      verified: this.verified.has(p.id),
    }));
    this.verifiedAt = Date.now();
    return this.getHealth().providers;
  }
  discoverModels(id: string) {
    return this.state.providers.find((p) => p.id === id)?.models.slice() ?? [];
  }
  getAuthenticationStatus(id: string) {
    return this.state.providers.find((p) => p.id === id)?.auth ?? "unknown";
  }
  async listProjects(signal: AbortSignal) {
    return items(
      obj(await this.invoke("projects", {}, signal)).projects,
    ).flatMap((p) => identifier(obj(p).projectId ?? obj(p).id) ?? []);
  }
  private launchFields() {
    // The local MCP transport cannot attest to native tool isolation.
    // A server-supplied schema or a scratch folder alone cannot grant it.
    if (!this.session?.textOnly || this.state.preference === "direct") return;
    const schema = this.session.tools.get("t3_thread_launch");
    const props = schema?.properties;
    const stop = this.session.tools.get("t3_thread_interrupt")?.properties;
    if (
      !props ||
      !stop?.runId ||
      !stop.threadId ||
      !this.tool("read") ||
      !items(obj(props.runtimeMode).enum).includes("approval-required")
    )
      return;
    const names = [
      "title",
      "clientRequestId",
      "scratch",
      "message",
      "modelSelection",
      "runtimeMode",
    ];
    if (
      names.some((n) => !Object.hasOwn(props, n)) ||
      schema.required?.some((n) => !names.includes(n))
    )
      return;
    return props;
  }
  async createThread(r: Launch, signal: AbortSignal) {
    const p = this.state.providers.find((p) => p.id === r.provider);
    if (
      !this.launchFields() ||
      !p?.available ||
      p.remaining === 0 ||
      p.auth === "unknown" ||
      !p.models.includes(r.model) ||
      !z.uuid().safeParse(r.requestId).success ||
      this.issued.has(r.requestId) ||
      !this.state.environment ||
      this.leases.get(r.provider) ||
      this.issued.size >= 512 ||
      !r.prompt.trim() ||
      r.prompt.length > 32000 ||
      containsSecret(r.prompt)
    )
      throw Error("Unsupported or duplicate T3 launch.");
    signal.throwIfAborted();
    this.issued.add(r.requestId);
    const pending = this.leases.reserve(
      r.provider,
      this.state.environment,
      r.model,
      r.requestId,
    );
    this.launching.add(r.requestId);
    try {
      const result = obj(
        await this.invoke(
          "launch",
          {
            clientRequestId: r.requestId,
            title: "RELAY task",
            scratch: true,
            message: r.prompt,
            runtimeMode: "approval-required",
            modelSelection: { instanceId: r.provider, model: r.model },
          },
          signal,
        ),
      );
      const id = identifier(result.threadId),
        runId = identifier(result.runId),
        selection = obj(result.modelSelection);
      if (
        !id ||
        !runId ||
        selection.instanceId !== r.provider ||
        selection.model !== r.model ||
        this.owned.has(id)
      )
        throw Error("Check T3 before retrying.");
      const lease = this.leases.bind(r.provider, pending, id, runId);
      this.owned.set(id, {
        provider: r.provider,
        model: r.model,
        runId,
        lease,
      });
      return id;
    } finally {
      this.launching.delete(r.requestId);
    }
  }
  private check(id: string) {
    const run = this.owned.get(id);
    if (!run) throw Error("Unowned T3 thread.");
    return run;
  }
  private retire(id: string) {
    const run = this.owned.get(id);
    if (run) this.leases.release(run.provider, run.lease);
    this.owned.delete(id);
  }
  async readThread(id: string, signal: AbortSignal): Promise<ThreadResult> {
    const owned = this.check(id);
    const raw = obj(
      await this.invoke(
        "read",
        { threadId: id, view: "messages", maxCharsPerItem: 20000 },
        signal,
      ),
    );
    const { status } = matchingRun(raw, id, owned);
    if (terminal.has(String(status)))
      this.leases.release(owned.provider, owned.lease);
    if (status === "completed") {
      const last = items(raw.items)
        .map(obj)
        .find(
          (v) =>
            v.runId === owned.runId &&
            v.createdBy === "agent" &&
            (!v.status || v.status === "completed") &&
            !v.subagentId &&
            !v.senderThreadId &&
            !v.sourceThreadId &&
            v.visibility !== "inherited" &&
            v.visibility !== "synthetic",
        );
      const answer = z
        .string()
        .trim()
        .min(1)
        .max(20000)
        .safeParse(last?.text).data;
      if (
        !answer ||
        last?.textTruncated ||
        last?.nextTextOffset != null ||
        containsSecret(answer)
      )
        throw Error("Incomplete or sensitive T3 reply.");
      this.verified.add(owned.provider);
      return { id, status, answer };
    }
    if (status === "failed" || status === "rolled_back")
      return { id, status: "failed" };
    if (status === "cancelled" || status === "interrupted")
      return { id, status: "cancelled" };
    if (status === "waiting") return { id, status };
    if (
      !["preparing", "queued", "starting", "running"].includes(String(status))
    )
      throw Error("Unknown T3 status.");
    return { id, status: "running" };
  }
  async *monitorExecution(id: string, signal: AbortSignal) {
    while (!signal.aborted) {
      const result = await this.readThread(id, signal);
      yield result;
      if (!["running", "waiting"].includes(result.status)) return;
      await wait(result.status === "waiting" ? 3000 : 1500, undefined, {
        signal,
      });
    }
  }
  async collectResults(id: string, signal: AbortSignal) {
    const result = await this.readThread(id, signal);
    if (result.status !== "completed" || !result.answer)
      throw Error("No completed reply.");
    return result.answer;
  }
  cancelExecution(id: string) {
    const owner = this.owned.get(id);
    const result = this.interruptRun(id)
      .catch((error: unknown) => {
        if (owner && this.owned.get(id) === owner) owner.uncertain = true;
        throw error;
      })
      .finally(() => this.stopping.delete(result));
    this.stopping.add(result);
    return result;
  }
  private async interruptRun(id: string) {
    const { runId } = this.check(id);
    const cancellation = AbortSignal.timeout(4000);
    const result = obj(
      await this.invoke("stop", { threadId: id, runId }, cancellation),
    );
    if (result.threadId !== id || result.runId !== runId)
      throw Error("Check cancellation in T3.");
    if (result.status === "interrupt_requested") {
      for await (const state of this.monitorExecution(id, cancellation)) {
        if (state.status === "running" || state.status === "waiting") continue;
        this.retire(id);
        return;
      }
      throw Error("Check cancellation in T3.");
    }
    if (typeof result.status !== "string" || !terminal.has(result.status))
      throw Error("Check cancellation in T3.");
    this.retire(id);
  }
  providers(): AgentProvider[] {
    const fields = this.launchFields();
    if (!fields || this.state.preference === "direct") return [];
    const generation = this.generation;
    return this.state.providers
      .filter(
        (p) =>
          p.available &&
          p.auth !== "unknown" &&
          p.remaining !== 0 &&
          !this.leases.get(p.id),
      )
      .map((p) => {
        const provider = "T3:" + p.id;
        const catalog = () => {
          const current = this.state.providers.find((v) => v.id === p.id);
          if (
            !current?.available ||
            current.name !== p.name ||
            current.auth !== p.auth
          )
            throw Error("Refresh T3.");
          return {
            provider,
            backend: "t3" as const,
            version: this.state.version,
            profile: true,
            status: "ready" as const,
            checked: this.verifiedAt,
            limits: [],
            models: this.discoverModels(p.id).map((id) => ({
              id,
              provider,
              label: (p.name + " / " + id).slice(0, 150),
              role: "reasoning" as const,
              capabilities: ["text"],
              remaining: current.remaining,
            })),
          };
        };
        const principal: Record<string, string> = {
          codex: "Codex",
          opencode: "OpenCode",
          antigravity: "Antigravity",
        };
        return {
          principals: [p.name, principal[p.name] ?? p.name],
          initial: catalog(),
          discover: async (signal) => {
            if (
              generation !== this.generation ||
              !(await this.discoverProviders(signal)).some(
                (v) => v.id === p.id && v.available,
              )
            )
              throw Error("Refresh T3.");
            return catalog();
          },
          create: (m, recheck, _mode, requestId) => {
            const control = new AbortController();
            const create = this.createThread.bind(this),
              monitor = this.monitorExecution.bind(this),
              cancel = this.cancelExecution.bind(this),
              check = this.check.bind(this),
              release = (id: string) => this.retire(id),
              current = () => generation === this.generation;
            let thread: string | undefined,
              done = false;
            const agent: AgentAdapter = {
              probe: () => ({
                runtime: "T3",
                authentication: "managed",
                capabilities: ["text", "cancel"],
              }),
              open: async () => randomUUID(),
              async *runTurn(prompt) {
                if (!current()) throw Error("Refresh T3.");
                if (!requestId) throw Error("Missing request id.");
                recheck("submit");
                thread = await create(
                  { requestId, provider: p.id, model: m.id, prompt },
                  control.signal,
                );
                if (control.signal.aborted) {
                  await agent.interrupt();
                  control.signal.throwIfAborted();
                }
                const { runId } = check(thread);
                yield { kind: "thread", id: thread, runId };
                let waiting = false;
                for await (const result of monitor(thread, control.signal)) {
                  recheck();
                  if (result.status === "waiting" && !waiting)
                    yield { kind: "waiting", id: thread, runId };
                  waiting = result.status === "waiting";
                  if (result.status === "completed" && result.answer) {
                    done = true;
                    release(thread);
                    yield { kind: "message", text: result.answer };
                    yield { kind: "end", status: "completed" };
                    return;
                  }
                  if (["failed", "cancelled"].includes(result.status)) {
                    done = true;
                    release(thread);
                    throw Error("T3 stopped.");
                  }
                }
              },
              respondToApproval() {
                throw Error("Review this request in T3.");
              },
              async interrupt() {
                control.abort();
                if (thread && !done) {
                  done = true;
                  await cancel(thread);
                }
              },
              close() {
                control.abort();
                if (thread && !done) void agent.interrupt().catch(() => {});
              },
            };
            return agent;
          },
        };
      });
  }
  async dispose() {
    // Stop events are issued before disposal. Let the bounded interrupt finish
    // while the session can still validate its receipt.
    if (this.stopping.size) await Promise.allSettled(this.stopping);
    const session = this.session;
    this.generation++;
    this.session = undefined;
    this.endpoint = undefined;
    this.state = {
      preference: this.state.preference,
      status: "unchecked",
      capabilities: [],
      providers: [],
      lastConnected: this.state.lastConnected,
    };
    this.owned.clear();
    this.verified.clear();
    // Reconnecting cannot establish whether a prior launch reached T3.
    await session?.close().catch(() => {});
  }
}
