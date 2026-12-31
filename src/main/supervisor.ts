import { presenceRequest } from "../shared/devices";
import { t3Authorization } from "../shared/execution";
import { randomUUID } from "node:crypto";
import { activity, type Activity } from "../shared/companion";
import type { ToolReview } from "../shared/tools";
import {
  alertRequest,
  workflowUpdate,
  type AlertRequest,
  type AlertOutcome,
} from "../shared/workflows";
import {
  coreFailure,
  graphInvalidation,
  reply,
  request,
  type Command,
  type Snapshot,
  type RuntimeBatch,
} from "../shared/protocol";

export interface CoreProcess {
  on(event: "message", listener: (value: unknown) => void): unknown;
  on(event: "exit" | "error", listener: () => void): unknown;
  postMessage(value: unknown): void;
  kill(): boolean;
}
interface Pending {
  batch: boolean;
  resolve: (value: Snapshot | RuntimeBatch) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}
export type Invocation = Command & {
  folder?: string;
  grant?: "once" | "day";
  review?: ToolReview;
};

const lost = "Relay Core stopped. Refresh to reconcile any interrupted action.";

// Requests belong to exactly one child. A replacement only sees fresh user intents.
export class CoreSupervisor {
  presence?: () => { idleSeconds: number; onBattery: boolean };
  onWorkflows?: (update: ReturnType<typeof workflowUpdate.parse>) => void;
  notify?: (request: AlertRequest) => Promise<AlertOutcome>;
  onAuthorization?: (url: string) => void;
  onActivity?: (status: Activity) => void;
  private current?: CoreProcess;
  private draining = false;
  private closed = false;
  private readonly pending = new Map<string, Pending>();
  constructor(
    private readonly start: () => CoreProcess,
    private readonly timeoutMs = 120_000,
    private readonly capacity = 32,
    private readonly invalidate?: (project: string) => void,
  ) {}

  async invoke(command: Invocation): Promise<Snapshot> {
    if (command.op === "runtimeBatch")
      throw Error("Use the runtime status channel.");
    const result = await this.dispatch(command);
    if (!("sources" in result)) throw Error("Incomplete snapshot.");
    return result;
  }
  batch(): Promise<RuntimeBatch> {
    return this.dispatch({ op: "runtimeBatch", args: {} });
  }
  private async dispatch(
    command: Invocation,
  ): Promise<Snapshot | RuntimeBatch> {
    const data = request.parse({ id: randomUUID(), ...command });
    if (this.closed || this.draining)
      throw Error("Relay Core is shutting down. Refresh after it exits.");
    const priority =
      data.op === "stop" ||
      data.op === "clearTool" ||
      data.op === "revoke" ||
      data.op === "revokeReview" ||
      data.op === "teamStop" ||
      data.op === "teamCancel" ||
      data.op.startsWith("policy") ||
      data.op === "revokeCalculator" ||
      data.op === "agentCorrect" ||
      data.op === "modelClear" ||
      data.op === "modelPrivacy" ||
      data.op === "agentCliStop" ||
      data.op === "agentInterrupt";
    if (this.pending.size >= this.capacity + (priority ? 1 : 0))
      throw Error(
        "Relay Core is busy. Wait for a pending operation or press Stop.",
      );
    const child = this.current ?? this.launch();
    return new Promise<Snapshot | RuntimeBatch>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          this.reset(
            "Relay Core timed out. Check the last action before retrying.",
          ),
        priority ? Math.min(this.timeoutMs, 5000) : this.timeoutMs,
      );
      this.pending.set(data.id, {
        batch: data.op === "runtimeBatch",
        resolve,
        reject,
        timer,
      });
      try {
        child.postMessage(data);
      } catch {
        this.reset(lost);
      }
    });
  }
  private launch() {
    const child = this.start();
    this.current = child;
    child.on("message", (raw) => {
      if (this.current !== child || this.draining) return;
      const presence = presenceRequest.safeParse(raw);
      if (presence.success) {
        let data;
        try {
          data = this.presence?.();
        } catch {
          data = undefined;
        }
        child.postMessage({
          presenceReply: presence.data.presenceRequest,
          ...data,
        });
        return;
      }
      const login = t3Authorization.safeParse(raw);
      if (login.success) {
        this.onAuthorization?.(login.data.t3Authorize);
        return;
      }
      const status = activity.safeParse(raw);
      if (status.success) {
        this.onActivity?.(status.data.activity);
        return;
      }
      const update = workflowUpdate.safeParse(raw);
      if (update.success) {
        this.onWorkflows?.(update.data);
        return;
      }
      const alert = alertRequest.safeParse(raw);
      if (alert.success) {
        const receipt = alert.data.notify;
        void (this.notify?.(alert.data) ?? Promise.resolve("failed"))
          .catch(() => "uncertain")
          .then((outcome) => {
            if (this.current === child && !this.draining)
              child.postMessage({ receipt, outcome });
          })
          .catch(() => {
            if (this.current === child) this.reset(lost);
          });
        return;
      }
      const invalid = graphInvalidation.safeParse(raw);
      if (invalid.success) {
        this.invalidate?.(invalid.data.invalidated);
        return;
      }
      const parsed = reply.safeParse(raw);
      if (!parsed.success) {
        const failure = coreFailure.safeParse(raw);
        this.reset(
          failure.success && failure.data.fatal === "storage"
            ? "Relay could not open the local profile. Check its permissions and Relay version."
            : "Invalid reply from Relay Core. Refresh to reconcile the last action.",
        );
        return;
      }
      const data = parsed.data;
      const entry = this.pending.get(data.id);
      if (!entry) return;
      if (data.ok && entry.batch !== (data.ok === "batch")) {
        this.reset("Mismatched runtime response.");
        return;
      }
      this.pending.delete(data.id);
      clearTimeout(entry.timer);
      if (data.ok) entry.resolve(data.data);
      else entry.reject(Error(data.message));
    });
    child.on("error", () => {
      if (child === this.current) this.reset(lost);
    });
    child.on("exit", () => {
      if (child !== this.current) return;
      if (!this.closed) this.onActivity?.("offline");
      this.current = undefined;
      this.draining = false;
      this.rejectAll(lost);
    });
    return child;
  }
  private rejectAll(message: string) {
    for (const job of this.pending.values()) {
      clearTimeout(job.timer);
      job.reject(Error(message));
    }
    this.pending.clear();
  }
  reset(message = lost) {
    if (!this.current || this.draining) return;
    this.draining = true;
    this.rejectAll(message);
    this.current.kill();
  }
  shutdown() {
    this.closed = true;
    this.reset("Relay is closing.");
  }
}
