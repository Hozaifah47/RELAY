import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { z } from "zod";
import {
  type Team,
  type Step,
  type Message,
  type Options,
  type Change,
  team,
  profile,
  options,
  order,
  contract,
  note,
  post,
} from "../shared/team";
import type { Store } from "./store";
import { hash } from "./files";
import { tokenizer } from "./memory/packet";
import { Acp } from "./adapters/acp";
import {
  Blocked,
  Repairable,
  graph,
  invalidate,
  release,
  schedule,
} from "./orchestration";
import {
  effect,
  refreshReview,
  restoreLegacyCopy,
  setup,
  stage,
  verify,
  layout,
  revision,
} from "./team-workspace";
import { playback, source } from "./orphetune";

const response = z.strictObject({
  answer: z.string(),
  contract: z.string(),
  received: z.array(z.uuid()),
});
const localGoal = "Add offline lyrics without changing layout.";
const isWorker = (s: Step) => profile.safeParse(s.owner).success;
export class TeamRunner {
  state?: Team;
  private controller?: AbortController;
  private live = new Set<Acp>();
  private work?: Promise<void>;
  private stopping: "paused" | "cancelled" | "timeout" = "paused";
  private started = 0;
  constructor(
    private db: Store,
    private root: string,
    private fixture: string,
  ) {
    this.select();
  }
  history() {
    return this.db
      .rows(
        "SELECT id, stamp, json_extract(payload,'$.plan.goal') AS goal FROM teams WHERE coalesce(json_extract(payload,'$.project'),'local')=? ORDER BY stamp DESC,rowid DESC LIMIT 50",
        this.db.authority.project,
      )
      .map((r) => ({
        id: String(r.id),
        goal: String(r.goal ?? localGoal),
        stamp: Number(r.stamp),
      }));
  }
  select(id?: string) {
    if (this.controller) throw Error("Pause the active team first.");
    const row = this.db.rows(
      "SELECT payload FROM teams WHERE coalesce(json_extract(payload,'$.project'),'local')=? AND (? IS NULL OR id=?) ORDER BY stamp DESC,rowid DESC LIMIT 1",
      this.db.authority.project,
      id ?? null,
      id ?? null,
    )[0];
    if (id && !row) throw Error("Team unavailable.");
    const t = (this.state = row
      ? team.parse(JSON.parse(String(row.payload)))
      : undefined);
    if (!t) return;
    if (t.directory !== join(this.root, "teams", t.id))
      throw Error("Invalid team workspace.");
    order(t.steps);
    let changed = false;
    for (const item of Object.values(t.effects))
      if (["applying", "rolling back"].includes(item.state)) {
        item.state = "uncertain";
        delete t.review;
        t.issue =
          "Interrupted file change. Inspect the target before continuing. No automatic retry.";
        changed = true;
      }
    if (["running", "stopping"].includes(t.status)) {
      t.status = t.cancelRequested ? "cancelled" : "paused";
      release(t, t.status);
      changed = true;
    }
    if (id) delete t.review;
    if (changed || id) this.save();
  }
  private save() {
    const t = this.state!;
    if (this.started) {
      const now = Date.now();
      t.usage.elapsed += Math.max(0, now - this.started);
      this.started = now;
    }
    t.seq++;
    const payload = JSON.stringify(team.parse(t));
    this.db.transaction(() => {
      this.db.run(
        "INSERT INTO teams VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET stamp=excluded.stamp,payload=excluded.payload",
        t.id,
        Date.now(),
        payload,
      );
      this.db.run(
        "INSERT INTO checkpoints VALUES(?,?,?,?)",
        randomUUID(),
        t.id,
        Date.now(),
        payload,
      );
    });
  }
  private require(id: string) {
    const t = this.state;
    if (!t || t.id !== id || t.project !== this.db.authority.project)
      throw Error("Checkpoint unavailable.");
    this.guard(t);
    return t;
  }
  private guard(t: Team, s?: Step) {
    const a = this.db.authority;
    for (const name of ["owner", "Lead", ...(s ? [s.owner, s.id] : [])])
      a.guard("team", "exercise", t.project, name);
  }
  start(
    mode: Team["mode"],
    limit: Team["limit"],
    input: Options = {},
    id = randomUUID(),
  ) {
    if (this.controller) throw Error("Team already active.");
    const opts = options.parse(input),
      a = this.db.authority;
    a.guard("team", "exercise");
    const eligible = profile.options.filter((p) => {
      if (mode === "same" && p !== "OpenCode") return false;
      try {
        a.guard("team", "exercise", a.project, p);
        return true;
      } catch {
        return false;
      }
    });
    const directory = join(this.root, "teams", team.shape.id.parse(id));
    const t = team.parse({
      id,
      directory,
      mode,
      project: a.project,
      ...graph(mode, limit, opts, eligible),
      plan: opts.plan,
      limits: opts.limits,
      base: hash(opts.plan ? JSON.stringify(opts.plan) : layout),
      patches: {},
      messages: [],
      status: "paused",
    });
    for (const s of t.steps) this.guard(t, s);
    mkdirSync(join(this.root, "teams"), { recursive: true, mode: 0o700 });
    mkdirSync(directory, { mode: 0o700 });
    setup(this.db, t);
    this.state = t;
    this.save();
    return opts.hold ? Promise.resolve() : this.run(t);
  }
  stop(cancel = false) {
    if (!this.controller || !this.state) return;
    if (cancel) {
      this.stopping = "cancelled";
      this.state.cancelRequested = true;
    }
    this.state.status = "stopping";
    this.save();
    this.controller.abort();
    for (const c of this.live) {
      void c.interrupt().catch(() => {});
      c.close();
    }
    return this.work;
  }
  cancel(id: string) {
    const t = this.require(id);
    if (this.controller) return this.stop(true);
    if (t.status !== "paused") throw Error("Team is not paused.");
    release(t, "cancelled");
    t.status = "cancelled";
    this.save();
  }
  resume(id: string, owner?: string) {
    const t = this.require(id);
    if (this.controller || t.status !== "paused")
      throw Error("Checkpoint unavailable.");
    const replacement = owner ? profile.parse(owner) : undefined;
    if (replacement)
      this.db.authority.guard("team", "exercise", t.project, replacement);
    if (!t.identity) restoreLegacyCopy(t);
    for (const s of t.steps)
      if (s.status !== "succeeded") {
        if (replacement && isWorker(s)) s.owner = replacement;
        s.status = "queued";
        if (isWorker(s))
          s.handoff = JSON.stringify({
            goal: t.plan?.goal ?? localGoal,
            decision: t.plan ? (t.format ?? "plain") : contract,
            evidence: t.steps
              .filter((a) => s.needs.includes(a.id) && a.status === "succeeded")
              .map((a) => [a.id, a.evidence]),
            patches: s.needs
              .flatMap((n) => t.steps.find((a) => a.id === n)!.writes)
              .filter((f) => t.patches[f])
              .map((f) => [f, hash(t.patches[f])]),
            failures: s.failures ?? [],
            attempts: s.attempts ?? 0,
            next: s.id,
          });
      }
    return this.run(t);
  }
  correct(id: string, task: string, text: string) {
    const t = this.require(id);
    const draft = t.plan?.tasks.find((a) => a.id === task);
    if (
      this.controller ||
      !draft ||
      Object.keys(t.effects).length ||
      t.status === "cancelled"
    )
      throw Error("Pause before editing a pending mission.");
    draft.text = note.parse(text);
    delete t.issue;
    invalidate(t, task);
    this.save();
  }
  testOnly(id: string) {
    const t = this.require(id);
    if (Object.keys(t.effects).length)
      throw Error("A file change has already started.");
    t.testOnly = true;
    delete t.review;
    this.save();
  }
  review(id: string) {
    const t = this.require(id);
    if (
      t.testOnly ||
      !t.identity ||
      t.status !== "succeeded" ||
      Object.values(t.effects).some((a) => a.state === "uncertain")
    )
      throw Error("Review unavailable.");
    refreshReview(t);
    this.save();
  }
  change(c: Change) {
    effect(this.db, this.require(c.id), c, () => this.save());
  }
  private send(
    from: string,
    to: string,
    text: string,
    kind: Message["kind"] = "message",
    artifact?: string,
  ) {
    const t = this.state!;
    t.messages.push({
      id: randomUUID(),
      from,
      to,
      task: to,
      kind,
      text,
      artifact,
      stamp: Date.now(),
      state: "queued",
    });
  }
  post(id: string, input: z.infer<typeof post>) {
    const t = this.require(id),
      m = post.parse(input);
    const s = t.steps.find((a) => a.id === m.to);
    if (
      !s ||
      !isWorker(s) ||
      !["queued", "ready", "paused"].includes(s.status) ||
      !["running", "paused"].includes(t.status)
    )
      throw Error("Choose a pending worker.");
    this.guard(t, s);
    if (
      (m.kind === "artifact") !== !!m.artifact ||
      (m.artifact &&
        !s.needs.some((n) =>
          t.steps.some(
            (a) =>
              a.id === n &&
              a.writes.includes(m.artifact!) &&
              a.status === "succeeded",
          ),
        ))
    )
      throw Error("Only completed prerequisite artifacts can be linked.");
    if (
      t.messages.filter((a) => a.from === "Owner").length >= 32 ||
      t.messages.some(
        (a) => a.state === "queued" && a.to === m.to && a.text === m.text,
      )
    )
      throw Error("Repeated message or room limit.");
    this.send("Owner", m.to, m.text, m.kind, m.artifact);
    this.save();
  }
  private run(t: Team) {
    const controller = (this.controller = new AbortController());
    this.stopping = "paused";
    t.status = "running";
    this.db.activity?.("working");
    this.started = Date.now();
    const timer = setTimeout(
      () => {
        this.stop();
        this.stopping = "timeout";
      },
      Math.max(0, t.limits.seconds * 1000 - t.usage.elapsed),
    );
    this.work = schedule(
      t,
      controller.signal,
      () => this.save(),
      (s, lease) => this.execute(t, s, lease, controller.signal),
      this.db.singleWorker ? 1 : 2,
    )
      .then(() => {
        controller.signal.throwIfAborted();
        verify(t);
        t.status = "succeeded";
        if (!t.testOnly) refreshReview(t);
      })
      .catch((error) => {
        if (controller.signal.aborted && this.stopping !== "timeout") {
          t.status = this.stopping;
          release(t, this.stopping);
        } else {
          t.status = "failed";
          t.issue =
            this.stopping === "timeout"
              ? "Time limit reached."
              : error instanceof Blocked
                ? error.message
                : "Verification or workspace conflict. Original preserved.";
          release(t, "blocked");
        }
      })
      .finally(() => {
        clearTimeout(timer);
        this.controller = undefined;
        this.save();
        this.started = 0;
        this.db.activity?.(
          t.status === "succeeded"
            ? "done"
            : t.status === "failed"
              ? "failed"
              : t.status === "paused"
                ? "paused"
                : "idle",
        );
      });
    return this.work;
  }
  private async execute(t: Team, s: Step, lease: string, signal: AbortSignal) {
    const check = () => {
      signal.throwIfAborted();
      if (
        t.usage.elapsed + Date.now() - this.started >=
        t.limits.seconds * 1000
      )
        throw new Blocked("Time limit reached.");
      if (s.lease !== lease || this.state !== t)
        throw new Blocked("Lease expired.");
      this.guard(t, s);
      if (!t.plan)
        revision(join(t.directory, "original", "layout.html"), layout);
    };
    check();
    const inbox = t.messages.filter(
      (m) => m.to === s.id && m.state === "queued",
    );
    if (!isWorker(s)) for (const m of inbox) m.state = "delivered";
    if (s.kind === "decision") {
      const proposals = t.steps
        .filter((a) => a.kind === "proposal")
        .map((a) => z.enum(["plain", "titled"]).parse(a.evidence));
      const addedBytes = (format: string) =>
        format === "plain"
          ? 0
          : t.steps.reduce(
              (n, s) => n + (s.writes.length ? s.id.length + 1 : 0),
              0,
            );
      t.format = proposals.sort((a, b) => addedBytes(a) - addedBytes(b))[0];
      s.evidence =
        "Both retain all lines. Added heading bytes · titled " +
        addedBytes("titled") +
        " · plain 0 · selected " +
        t.format;
    } else if (s.kind === "combined") {
      s.status = "verifying";
      this.save();
      this.db.activity?.("testing");
      verify(t);
      for (const task of t.plan!.tasks) {
        const expected =
          (t.format === "titled" ? task.id + "\n" : "") +
          task.text +
          "\n" +
          task.needs
            .map(
              (n) => "After " + n + " · " + hash(t.patches[n + ".txt"]) + "\n",
            )
            .join("");
        if (t.patches[task.id + ".txt"] !== expected)
          throw Error("Combined check failed.");
      }
      s.evidence =
        "PASS · " +
        t.plan!.tasks.length +
        " files match the brief and prerequisite hashes.";
    } else if (!s.kind && ["Review", "Verify"].includes(s.id)) {
      s.status = "verifying";
      this.save();
      this.db.activity?.("testing");
      s.evidence = await playback(t, s.id === "Verify", signal);
      check();
      if (s.id === "Verify") this.db.activity?.("passed");
      if (s.id === "Review")
        this.send(
          "Reviewer",
          "Repair",
          s.evidence + " · Recompute the line after a seek.",
          "review",
        );
    } else {
      const count = await tokenizer();
      check();
      const task = t.plan?.tasks.find((a) => a.id === s.id);
      const lines = task
        ? [
            task.text,
            ...task.needs.map(
              (n) => "After " + n + " · " + hash(t.patches[n + ".txt"]),
            ),
          ]
        : [];
      const format = t.format ?? "plain";
      const artifacts = Object.entries(t.patches)
        .filter(
          ([file]) =>
            s.kind === "audit" ||
            s.needs.some((id) =>
              t.steps.find((a) => a.id === id)?.writes.includes(file),
            ),
        )
        .map(([file, text]) => ({ file, hash: hash(text) }));
      const expected =
        s.kind === "proposal"
          ? s.id === "OptionA"
            ? "titled"
            : "plain"
          : s.kind === "audit"
            ? "checked"
            : task
              ? (format === "titled" ? s.id + "\n" : "") +
                lines.join("\n") +
                "\n"
              : s.id === "Timing"
                ? contract
                : source(s.id).answer;
      const rule = t.plan
        ? "Preserve each line and dependency hash. Use UTF-8."
        : contract;
      const prompt = JSON.stringify({
        role: s.id,
        kind: s.kind,
        contract: rule,
        goal: t.plan?.goal ?? localGoal,
        format,
        lines,
        messages: inbox,
        artifacts,
        handoff: s.handoff,
      });
      const reply = {
        answer: expected,
        contract: rule,
        received: inbox.map((m) => m.id),
      };
      const tokens = count(prompt) + count(JSON.stringify(reply));
      if (t.usage.calls >= t.limits.calls)
        throw new Blocked("Call limit reached.");
      if (t.usage.tokens + tokens > t.limits.tokens)
        throw new Blocked("Token limit reached.");
      if (!s.kind && s.id === "Repair") {
        if (t.usage.repairs >= t.limits.repairs)
          throw new Blocked("Repair limit reached.");
        t.usage.repairs++;
      }
      t.usage.calls++;
      t.usage.tokens += tokens;
      s.status = "waiting";
      this.save();
      const client = new Acp(
        profile.parse(s.owner),
        join(t.directory, s.id),
        this.fixture,
      );
      this.live.add(client);
      const timer = setTimeout(() => client.close(), 10000);
      try {
        s.session = await client.open();
        check();
        s.capabilities = client.probe().capabilities;
        for (const m of inbox) m.state = "sent";
        s.status = "running";
        this.save();
        let text = "";
        for await (const e of client.runTurn(prompt))
          if (e.kind === "message") text += e.text;
        check();
        const result = response.parse(JSON.parse(text));
        if (
          result.contract !== reply.contract ||
          JSON.stringify(result.received) !== JSON.stringify(reply.received)
        )
          throw Error("Unexpected proposal.");
        for (const m of inbox) m.state = "delivered";
        if (result.answer !== expected) {
          if (!task) throw Error("Unexpected proposal.");
          if (t.usage.repairs < t.limits.repairs)
            this.send(
              "Reviewer",
              s.id,
              "Restore the exact text and all prerequisite hashes.",
              "review",
            );
          throw new Repairable("Draft did not match the approved lines.");
        }
        if (!s.kind && s.id === "Timing") {
          s.evidence = result.answer;
          this.send("Lead", "Parser", result.answer);
          this.send("Parser", "Display", result.answer);
        } else if (s.kind === "proposal") s.evidence = result.answer;
        else if (s.kind === "audit")
          s.evidence =
            "Fixture checked " + artifacts.length + " artifact references.";
        else {
          const content = task ? result.answer : source(s.id).text;
          stage(t, s, content);
          s.evidence = s.session + " · " + s.writes[0] + " · " + hash(content);
          const reviewer =
            t.steps.find(
              (a) =>
                a.kind === "audit" ||
                (!t.plan && a.id === "Review" && a.needs.includes(s.id)),
            ) ?? t.steps.at(-1)!;
          this.send(
            s.id,
            reviewer.id,
            "Ready for review · " + s.writes[0],
            "artifact",
            s.writes[0],
          );
        }
      } finally {
        for (const m of inbox) if (m.state === "sent") m.state = "unconfirmed";
        clearTimeout(timer);
        client.close();
        this.live.delete(client);
      }
    }
  }
}
