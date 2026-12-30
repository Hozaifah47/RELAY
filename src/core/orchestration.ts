import { randomUUID } from "node:crypto";
import {
  order,
  tasks,
  type Step,
  type Team,
  type Options,
  type Profile,
} from "../shared/team";

export function graph(
  mode: Team["mode"],
  limit: Team["limit"],
  options: Options,
  eligible: Profile[],
) {
  const plan = options.plan;
  const first = eligible[0],
    second = eligible[1] ?? first;
  if (!first) throw Error("No permitted local worker.");
  const independent =
    !plan ||
    plan.tasks.some((task, i) =>
      plan.tasks.slice(0, i).some((other) => {
        const requires = (
          id: string,
          target: string,
          seen = new Set<string>(),
        ): boolean => {
          if (seen.has(id)) return false;
          seen.add(id);
          return (
            plan.tasks
              .find((t) => t.id === id)
              ?.needs.some((n) => n === target || requires(n, target, seen)) ??
            false
          );
        };
        return !requires(task.id, other.id) && !requires(other.id, task.id);
      }),
    );
  let route = options.route ?? "Auto";
  if (route === "Auto")
    route = limit === 2 && independent ? "Parallel" : "Solo";
  const make = (
    id: string,
    kind: Step["kind"],
    owner: string,
    needs: string[] = [],
  ): Step => ({ id, kind, owner, needs, status: "queued", writes: [] });
  const mixed = mode === "mixed" && route !== "Solo";
  const steps = plan
    ? plan.tasks.map(({ id, needs }, i) => {
        if (
          [
            "Lead",
            "Team",
            "Reviewer",
            "Verify",
            "OptionA",
            "OptionB",
            "Decision",
            "Audit",
            "Owner",
            "Codex",
          ].includes(id)
        )
          throw Error("Reserved task name.");
        return {
          ...make(id, "draft", mixed && i % 2 ? second : first, [...needs]),
          writes: [id + ".txt"],
        };
      })
    : tasks(mixed);
  if (!plan)
    for (const s of steps) {
      if (s.id === "Timing") s.owner = first;
      if (s.writes.length)
        s.owner = mixed && s.id !== "Parser" ? second : first;
    }
  if (plan)
    steps.push(
      make(
        "Verify",
        "combined",
        "Reviewer",
        steps.map((s) => s.id),
      ),
    );
  if (route === "Pair") {
    const verify = steps.at(-1)!;
    steps.splice(
      -1,
      0,
      make("Audit", "audit", mixed ? second : first, [...verify.needs]),
    );
    verify.needs = ["Audit"];
  }
  if (route === "Council") {
    for (const s of steps) if (!s.needs.length) s.needs = ["Decision"];
    steps.unshift(
      make("OptionA", "proposal", first),
      make("OptionB", "proposal", mixed ? second : first),
      make("Decision", "decision", "Lead", ["OptionA", "OptionB"]),
    );
  }
  order(steps);
  return {
    steps,
    route,
    limit: route === "Solo" || route === "Pair" ? (1 as const) : limit,
  };
}

export class Transient extends Error {}
export class Repairable extends Error {}
export class Blocked extends Error {}
export function release(t: Team, status: "paused" | "cancelled" | "blocked") {
  for (const s of t.steps) {
    delete s.lease;
    if (!["failed", "succeeded"].includes(s.status)) s.status = status;
  }
  for (const m of t.messages) {
    if (m.state === "sent") m.state = "unconfirmed";
    if (status === "cancelled" && m.state === "queued") m.state = "cancelled";
  }
}
export function invalidate(t: Team, id: string) {
  const affected = new Set([id]);
  for (const key of order(t.steps)) {
    const s = t.steps.find((a) => a.id === key)!;
    if (!affected.has(key) && !s.needs.some((n) => affected.has(n))) continue;
    affected.add(key);
    s.revision = (s.revision ?? 0) + 1;
    s.status = "queued";
    delete s.session;
    delete s.started;
    delete s.finished;
    delete s.evidence;
    delete s.handoff;
    for (const file of s.writes) delete t.patches[file];
  }
  for (const m of t.messages)
    if (affected.has(m.from) || affected.has(m.to)) m.state = "cancelled";
  delete t.review;
  t.status = "paused";
}

export async function schedule(
  t: Pick<Team, "steps" | "limit" | "usage" | "limits">,
  signal: AbortSignal,
  save: () => void,
  execute: (s: Step, lease: string) => Promise<void>,
  maximum: Team["limit"] = 2,
  dispatch: "batch" | "continuous" = "batch",
  queue?: {
    wait: () => Promise<void>;
    capacity: () => number;
    eligible: (step: Step) => boolean;
    onFailure: () => void;
  },
) {
  const deadline = Date.now() + t.limits.seconds * 1000 - t.usage.elapsed;
  const capacity = Math.min(t.limit, maximum);
  async function run(s: Step) {
    for (let retries = 0; ; retries++) {
      signal.throwIfAborted();
      if (Date.now() >= deadline) throw new Blocked("Time limit reached.");
      const lease = (s.lease = randomUUID());
      s.attempts = (s.attempts ?? 0) + 1;
      s.status = "running";
      s.started = Date.now();
      delete s.finished;
      save();
      try {
        await execute(s, lease);
        if (s.lease !== lease) throw new Blocked("Lease expired.");
        if (Date.now() >= deadline) throw new Blocked("Time limit reached.");
        s.status = "succeeded";
        return;
      } catch (e) {
        if (signal.aborted) {
          s.status = "paused";
          throw e;
        }
        const repair =
          e instanceof Repairable && t.usage.repairs < t.limits.repairs;
        if (repair) {
          t.usage.repairs++;
          retries = -1;
        }
        const retry =
          repair || (e instanceof Transient && retries < t.limits.retries);
        s.status = retry
          ? "ready"
          : e instanceof Blocked
            ? "blocked"
            : "failed";
        (s.failures ??= []).push(
          e instanceof Blocked || e instanceof Repairable
            ? e.message
            : e instanceof Transient
              ? "Transport interrupted"
              : "Verification or workspace conflict",
        );
        if (!retry) throw e;
      } finally {
        delete s.lease;
        s.finished = Date.now();
        save();
      }
    }
  }
  const running = new Set<Promise<void>>();
  let failure: { reason: unknown } | undefined;
  try {
    while (running.size || t.steps.some((s) => s.status !== "succeeded")) {
      if (failure) throw failure.reason;
      if (queue) await queue.wait();
      signal.throwIfAborted();
      if (Date.now() >= deadline) throw new Blocked("Time limit reached.");
      for (const s of t.steps)
        if (
          s.status === "queued" &&
          s.needs.every((id) =>
            t.steps.some((a) => a.id === id && a.status === "succeeded"),
          )
        )
          s.status = "ready";
      const slots =
        Math.min(capacity, queue?.capacity() ?? capacity) - running.size;
      const ready: Step[] = [];
      for (const step of t.steps) {
        if (ready.length >= slots) break;
        if (step.status === "ready" && (!queue || queue.eligible(step)))
          ready.push(step);
      }
      if (!running.size && !ready.length) {
        // The last active workers can drain while the queue waits for resume.
        if (t.steps.every((step) => step.status === "succeeded")) break;
        throw new Blocked("Blocked dependency.");
      }
      if (ready.length) save();
      for (const step of ready) {
        const job = run(step)
          .catch((reason: unknown) => {
            failure ??= { reason };
            queue?.onFailure();
          })
          .finally(() => running.delete(job));
        running.add(job);
      }
      t.usage.peak = Math.max(t.usage.peak, running.size);
      if (dispatch === "continuous") await Promise.race(running);
      else await Promise.all(running);
    }
    if (failure) throw failure.reason;
  } finally {
    await Promise.all(running);
  }
}
