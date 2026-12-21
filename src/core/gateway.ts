import { exercises } from "../shared/build";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  model,
  modelReceipt,
  usage,
  prompt,
  type Model,
  type ModelReceipt,
  type GatewayState,
  type Provider,
} from "../shared/gateway";
import {
  fixture,
  spaceAdapter,
  ModelError,
  type ModelAdapter,
} from "./adapters/model";
import { hash, estimate } from "./files";
import { sensitive } from "../shared/privacy";
import type { Store } from "./store";

const frame = z.strictObject({
  text: z.string().max(32768),
  final: z.boolean().optional(),
  usage: usage.optional(),
  ack: z.strictObject({ turn: z.uuid(), digest: z.string() }).optional(),
});
const expired = (m: Model) =>
  m.checked === undefined || Date.now() - m.checked >= 300000;
type Approval = { turn: string; digest: string };
type Credential = { turn: string; destination: string; secret: string };
const failure = (e: unknown) =>
  e instanceof ModelError
    ? e
    : new ModelError(
        e instanceof SyntaxError || e instanceof z.ZodError
          ? "invalid response"
          : "unavailable",
      );

async function bounded<T>(signal: AbortSignal, work: () => Promise<T>) {
  signal.throwIfAborted();
  let rejectAbort: () => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = () => reject(signal.reason);
    signal.addEventListener("abort", rejectAbort, { once: true });
  });
  try {
    return await Promise.race([work(), aborted]);
  } finally {
    signal.removeEventListener("abort", rejectAbort);
  }
}
export function eligible(m: Model, localOnly: boolean, hardCap = 0) {
  if (
    hardCap !== 0 ||
    m.cost !== "free" ||
    (m.destination !== "local" && localOnly)
  )
    throw new ModelError("policy");
  if (m.quota === 0) throw new ModelError("quota");
}
export class Gateway {
  private localOnly = true;
  private catalog = new Map<Provider, Model>();
  private active?: AbortController;
  private receipt?: ModelReceipt;
  private wire?: string;
  private output?: string;
  private chunks = 0;
  private readonly providers: Map<Provider, ModelAdapter>;
  constructor(
    private db: Store,
    adapters: ModelAdapter[] = [
      ...(exercises ? [fixture] : []),
      spaceAdapter("chat"),
      spaceAdapter("translate"),
    ],
    private timeout = 45000,
  ) {
    this.providers = new Map(adapters.map((a) => [a.provider, a]));
    if (this.providers.size !== adapters.length) throw new ModelError("policy");
    for (const row of db.rows(
      "SELECT payload FROM model_receipts WHERE json_extract(payload,'$.status') IN ('running','preview')",
    )) {
      const r = modelReceipt.parse(JSON.parse(String(row.payload)));
      r.status = "failed";
      r.failure = "interrupted";
      r.finished = Date.now();
      this.save(r);
    }
  }
  get running() {
    return !!this.active;
  }
  get state(): GatewayState {
    const history = this.db
      .rows(
        "SELECT payload FROM model_receipts WHERE project=? AND json_extract(payload,'$.kind') IS NULL AND (? OR json_extract(payload,'$.model.provider')!='fixture') ORDER BY stamp DESC,rowid DESC LIMIT 10",
        this.db.authority.project,
        Number(exercises),
      )
      .map((row) => modelReceipt.parse(JSON.parse(String(row.payload))));
    return {
      models: [...this.catalog.values()],
      localOnly: this.localOnly,
      current: this.receipt,
      wire: this.wire,
      output: this.output,
      chunks: this.chunks,
      history,
    };
  }
  private save(r: ModelReceipt) {
    this.db.run(
      "INSERT INTO model_receipts VALUES(?,?,?,?) ON CONFLICT(turn) DO UPDATE SET stamp=excluded.stamp,payload=excluded.payload",
      r.turn,
      r.project,
      Date.now(),
      JSON.stringify(modelReceipt.parse(r)),
    );
  }
  private event(
    r: ModelReceipt,
    stage: ModelReceipt["events"][number]["stage"],
  ) {
    r.events.push({ stage, stamp: Date.now() });
    this.save(r);
  }
  clear() {
    this.active?.abort();
    this.active = undefined;
    const r = this.receipt;
    if (r && ["preview", "running"].includes(r.status)) {
      if (r.status === "running") this.db.activity?.("idle");
      r.status = "cancelled";
      r.failure = "cancelled";
      r.finished = Date.now();
      this.save(r);
    }
    this.receipt = undefined;
    this.wire = undefined;
    this.output = undefined;
    this.chunks = 0;
  }
  privacy(localOnly: boolean) {
    this.clear();
    this.catalog.clear();
    this.localOnly = localOnly;
  }
  private guard(project: string, action: "probe" | "send", principal: string) {
    try {
      this.db.authority.guard("model", action, project, principal);
    } catch {
      throw new ModelError("policy");
    }
  }
  private check(project: string, action: "probe" | "send", m?: Model) {
    this.guard(project, action, "owner");
    if (m) {
      this.guard(project, action, m.provider);
      eligible(m, this.localOnly);
    }
  }
  private adapter(provider: Provider) {
    const adapter = this.providers.get(provider);
    if (!adapter) throw new ModelError("unavailable");
    return adapter;
  }
  private async read(
    adapter: ModelAdapter,
    project: string,
    signal: AbortSignal,
  ) {
    for (let attempt = 0; ; attempt++) {
      this.check(project, "probe");
      this.guard(project, "probe", adapter.provider);
      if (adapter.provider !== "fixture" && this.localOnly)
        throw new ModelError("policy");
      signal.throwIfAborted();
      try {
        const info = model.parse(await adapter.discover(signal));
        signal.throwIfAborted();
        if (
          info.provider !== adapter.provider ||
          (info.provider === "fixture") !== (info.destination === "local")
        )
          throw new ModelError("policy");
        this.check(project, "probe", info);
        return info;
      } catch (e) {
        const error = failure(e);
        if (attempt || error.kind !== "unavailable") throw error;
      }
    }
  }
  async discover(provider: Provider, signal: AbortSignal) {
    if (this.running) throw new ModelError("policy");
    this.clear();
    this.catalog.delete(provider);
    const project = this.db.authority.project;
    this.check(project, "probe");
    if (this.localOnly && provider !== "fixture")
      throw new ModelError("policy");
    this.db.authority.reviewed(
      {
        project,
        worker: "owner",
        task: randomUUID(),
        action: "probe",
        tool: "model",
        destination: provider,
        revision: hash(provider),
      },
      signal,
    );
    const deadline = AbortSignal.any([
      signal,
      AbortSignal.timeout(this.timeout),
    ]);
    try {
      const item = await bounded(deadline, () =>
        this.read(this.adapter(provider), project, deadline),
      );
      deadline.throwIfAborted();
      this.catalog.set(provider, { ...item, checked: Date.now() });
    } catch (e) {
      throw deadline.aborted
        ? new ModelError(signal.aborted ? "cancelled" : "timeout")
        : failure(e);
    }
  }
  async preview(provider: Provider, text: string, signal: AbortSignal) {
    if (this.running) throw new ModelError("policy");
    this.clear();
    const project = this.db.authority.project;
    const clean = prompt.parse(text);
    if (provider === "fixture") await this.discover(provider, signal);
    signal.throwIfAborted();
    const item = this.catalog.get(provider);
    if (!item || expired(item)) throw Error("Check the model catalog again.");
    this.check(project, "send", item);
    if (Buffer.byteLength(clean) > item.inputBytes)
      throw Error("Message exceeds this model’s byte limit.");
    const wire = this.adapter(provider).encode(clean);
    const turn = randomUUID();
    const r = (this.receipt = modelReceipt.parse({
      mission: randomUUID(),
      turn,
      project,
      model: item,
      digest: hash(wire),
      estimate: estimate(wire),
      status: "preview",
      usage: {},
      events: [],
      expires: Date.now() + 120000,
    }));
    this.wire = wire;
    this.event(r, "preview");
  }
  send(approval: Approval, credential?: Credential) {
    const r = this.receipt,
      wire = this.wire;
    if (
      this.running ||
      !r ||
      !wire ||
      r.status !== "preview" ||
      r.turn !== approval.turn ||
      r.digest !== approval.digest ||
      hash(wire) !== r.digest ||
      Date.now() >= r.expires
    )
      throw Error("Review a new request.");
    const m = r.model;
    this.check(r.project, "send", m);
    if (
      m.credential === "required"
        ? !credential?.secret ||
          credential.destination !== m.destination ||
          credential.turn !== r.turn
        : credential !== undefined
    )
      throw new ModelError("credentials");
    const adapter = this.adapter(m.provider);
    const controller = (this.active = new AbortController());
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(this.timeout),
    ]);
    r.status = "running";
    r.started = Date.now();
    this.wire = undefined;
    this.save(r);
    this.db.activity?.("working");
    return bounded(signal, async () => {
      const { checked, ...approved } = m;
      this.db.authority.reviewed(
        {
          project: r.project,
          task: r.turn,
          worker: "owner",
          tool: "model",
          action: "probe",
          destination: m.destination,
          revision: m.revision,
        },
        signal,
      );
      const current = await this.read(adapter, r.project, signal);
      signal.throwIfAborted();
      if (
        !checked ||
        expired(m) ||
        Date.now() >= r.expires ||
        JSON.stringify(current) !== JSON.stringify(approved)
      )
        throw new ModelError("policy");
      this.check(r.project, "send", m);
      this.db.authority.reviewed(
        {
          project: r.project,
          task: r.turn,
          worker: "owner",
          tool: "model",
          action: "send",
          destination: m.destination,
          revision: hash(JSON.stringify([r.turn, r.digest, m])),
        },
        signal,
      );
      this.event(r, "dispatch");
      const stream = adapter.stream({
        wire,
        turn: r.turn,
        signal,
        credential: credential?.secret,
      });
      for await (const raw of stream) {
        signal.throwIfAborted();
        this.check(r.project, "send", m);
        const item = frame.parse(raw);
        if (!this.chunks) this.event(r, "sent, unconfirmed");
        if (++this.chunks > 1024) throw new ModelError("invalid response");
        if (
          sensitive.test(item.text) ||
          /\bhf_[\w-]{8,}/i.test(item.text) ||
          (credential && item.text.includes(credential.secret))
        )
          throw new ModelError("sensitive content");
        // Untrusted streams can split a credential over multiple chunks.
        if (item.final) {
          if (!item.text.trim()) throw new ModelError("invalid response");
          this.output = item.text;
          r.usage = item.usage ?? {};
          if (item.ack?.turn === r.turn && item.ack.digest === r.digest) {
            r.acknowledgment = r.digest;
            this.event(r, "confirmed");
          }
          return;
        }
      }
      throw new ModelError("interrupted");
    })
      .then(() => {
        if (!signal.aborted) r.status = "completed";
      })
      .catch((e) => {
        const error = signal.aborted
          ? new ModelError(controller.signal.aborted ? "cancelled" : "timeout")
          : failure(e);
        r.failure = error.kind;
        r.retryAfter = error.retryAfter;
        r.status = error.kind === "cancelled" ? "cancelled" : "failed";
      })
      .finally(() => {
        if (this.active !== controller) return;
        if (r.status === "running") {
          r.status = "failed";
          r.failure = "timeout";
        }
        r.finished = Date.now();
        this.active = undefined;
        this.save(r);
        this.db.activity?.(
          r.status === "completed"
            ? "done"
            : r.failure === "policy" || r.failure === "quota"
              ? "blocked"
              : "failed",
        );
      });
  }
}
