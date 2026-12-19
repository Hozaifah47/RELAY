import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Store } from "./store";
import { hash } from "./files";
import { Codex } from "./adapters/codex";
import {
  sessionState,
  template,
  brief,
  version,
  type Edits,
  type SessionState,
} from "../shared/agent";
import { redact, containsSecret } from "../shared/privacy";
import type { Lifetime } from "../shared/permissions";
import type { Intent } from "./authority";
import { atDirectory, checkOutput } from "./outputs";
type Pending = NonNullable<SessionState["pending"]>;
function binding(s: SessionState, p: Pending) {
  return hash(
    JSON.stringify([
      s.id,
      s.thread,
      s.model,
      s.project,
      s.directory,
      s.identity,
      s.revision,
      s.brief,
      p.request,
      p.name,
      p.text,
      p.expires,
    ]),
  );
}
function intent(s: SessionState, p: Pending): Intent {
  return {
    project: s.project!,
    task: s.id,
    worker: "solo",
    tool: "relay_note",
    action: "create",
    path: p.name,
    destination: "new local fixture directory",
    revision: hash(JSON.stringify([s.model, s.brief, p.text])),
  };
}
export class Session {
  state?: SessionState;
  private client?: Codex;
  constructor(
    private store: Store,
    private profile: string,
    private fixture: string,
  ) {
    this.select();
  }
  select() {
    const store = this.store;
    this.state = undefined;
    const prev = store.rows(
      "SELECT payload FROM sessions WHERE coalesce(json_extract(payload,'$.project'),'local')=? ORDER BY stamp DESC,rowid DESC LIMIT 1",
      store.authority.project,
    )[0];
    if (prev) {
      const s = (this.state = sessionState.parse(
        JSON.parse(String(prev.payload)),
      ));
      s.log = s.log.map(redact);
      if (containsSecret(s.brief)) {
        this.state = undefined;
        return;
      }
      if (
        ["starting", "running", "waiting", "interrupting"].includes(s.status)
      ) {
        const intent = store.rows(
          "SELECT name FROM session_actions WHERE session=? AND outcome='intent'",
          s.id,
        );
        s.status = intent.length ? "uncertain" : "interrupted";
        s.pending = undefined;
        this.record(
          intent.length
            ? "Check the output directory manually. No retry."
            : "Process stopped. Previous approvals invalidated.",
        );
      }
    }
  }
  private record(message?: string) {
    const s = this.state!;
    s.updated = Date.now();
    if (message) {
      s.log.push(redact(message));
      s.logTimes?.push(s.updated);
    }
    this.store.transaction(() => {
      this.store.run(
        "INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET stamp=excluded.stamp,payload=excluded.payload",
        s.id,
        Date.now(),
        JSON.stringify(sessionState.parse(s)),
      );
      this.store.run(
        "INSERT INTO session_events SELECT ?,?,count(*)+1,?,? FROM session_events WHERE session=?",
        randomUUID(),
        s.id,
        s.status,
        Date.now(),
        s.id,
      );
    });
  }
  versions() {
    return this.store
      .rows(
        "SELECT revision,parent,stamp,payload FROM brief_versions WHERE project=? ORDER BY stamp DESC,rowid DESC LIMIT 20",
        this.store.authority.project,
      )
      .map(({ revision, parent, stamp, payload }) =>
        version.parse({
          revision,
          parent,
          stamp,
          ...JSON.parse(String(payload)),
        }),
      )
      .filter((v) => !containsSecret(v.brief));
  }
  private prepare(
    original: string,
    goal: string,
    model: string,
    options?: Edits,
  ) {
    const plan = brief.parse(template(original, goal, options));
    if (!["fixture", "fixture-compact"].includes(model) || containsSecret(plan))
      throw Error("Remove sensitive data or check the model.");
    return { brief: plan, model };
  }
  save(
    original: string,
    goal: string,
    model = "fixture",
    options?: Edits,
    parent?: string,
  ) {
    const plan = this.prepare(original, goal, model, options);
    const revision = randomUUID();
    this.store.run(
      "INSERT INTO brief_versions VALUES(?,?,?,?,?)",
      this.store.authority.project,
      revision,
      parent ??
        this.versions().find((v) => v.brief.original === plan.brief.original)
          ?.revision ??
        null,
      JSON.stringify(plan),
      Date.now(),
    );
    return { ...plan, revision };
  }
  async correct(id: string, goal: string, options?: Edits) {
    const s = this.state;
    if (!s || s.id !== id || !this.client || s.status === "uncertain")
      throw Error("No active brief.");
    this.prepare(s.brief.original, goal, s.model!, options);
    await this.interrupt(id);
    this.save(s.brief.original, goal, s.model, options, s.revision);
    s.status = "superseded";
    this.record(
      "Correction saved. Pending actions cancelled. Verified files retained.",
    );
  }
  start(original: string, goal: string, model = "fixture", options?: Edits) {
    if (this.client || this.state?.status === "uncertain")
      throw Error("Stop or reconcile the current run first.");
    this.store.authority.guard("codex", "exercise", undefined, "solo");
    const plan = this.save(original, goal, model, options);
    const id = randomUUID(),
      directory = join(this.profile, "exercises", id);
    const root = join(this.profile, "exercises");
    mkdirSync(root, { recursive: true, mode: 0o700 });
    atDirectory(root, undefined, (base) =>
      mkdirSync(join(base, id), { mode: 0o700 }),
    );
    this.state = {
      id,
      directory,
      ...plan,
      project: this.store.authority.project,
      identity: atDirectory(directory, undefined, (_, identity) => identity),
      status: "starting",
      started: Date.now(),
      logTimes: [],
      log: [],
    };
    this.record("Approved local template. No external data transfer.");
    this.store.activity?.("working");
    void this.run();
  }
  resume(id: string) {
    if (
      this.client ||
      !this.state ||
      id !== this.state.id ||
      this.state.status !== "interrupted" ||
      !this.state.identity ||
      !this.state.thread
    )
      throw Error("No restorable checkpoint.");
    this.store.authority.guard("codex", "exercise", this.state.project, "solo");
    atDirectory(this.state.directory, this.state.identity, () => {});
    this.state.status = "starting";
    this.state.started = Date.now();
    this.record("Resuming without replaying file actions.");
    void this.run(this.state.thread);
  }
  private async run(thread?: string) {
    const s = this.state!;
    const client = (this.client = new Codex(s.directory, {
      executable: process.execPath,
      fixture: this.fixture,
    }));
    try {
      s.thread = await client.open(thread, s.model);
      if (s.status === "interrupting") return;
      this.store.authority.guard("codex", "exercise", s.project, "solo");
      s.status = "running";
      this.store.activity?.("working");
      this.record();
      for await (const e of client.runTurn(JSON.stringify(s.brief, null, 2))) {
        if (this.stopping()) break;
        if (e.kind === "message") this.record(e.text);
        if (e.kind === "usage") {
          s.usage = e.tokens;
          this.record();
        }
        if (e.kind === "approval") {
          if (
            s.pending ||
            s.status !== "running" ||
            this.store.rows(
              "SELECT * FROM session_actions WHERE session=? AND name=?",
              s.id,
              e.name,
            ).length
          ) {
            client.respondToApproval(e.request, false);
            continue;
          }
          s.pending = {
            ...e,
            hash: "",
            expires: Date.now() + 120000,
          };
          s.status = "waiting";
          s.pending.hash = binding(s, s.pending);
          const decision = this.store.authority.decision(intent(s, s.pending));
          this.record("Review " + e.name);
          if (decision === "ask") this.store.activity?.("review");
          if (decision !== "ask")
            this.decide(
              s.id,
              s.pending.hash,
              decision === "allow",
              undefined,
              true,
            );
        }
        if (e.kind === "end") {
          s.status =
            e.status === "completed"
              ? "completed"
              : e.status === "interrupted"
                ? "interrupted"
                : "failed";
          s.pending = undefined;
          this.record("Turn " + s.status);
        }
      }
    } catch {
      if (!this.stopping()) {
        s.status = "failed";
        s.pending = undefined;
        this.record(
          "Protocol stopped. Inspect local files before starting over.",
        );
      }
    } finally {
      client.close();
      this.client = undefined;
      this.store.authority.finish(s.id);
      if (s.status === "interrupting") {
        s.status = "interrupted";
        this.record("Turn interrupted.");
      }
      this.store.activity?.(
        s.status === "completed"
          ? "done"
          : s.status === "failed"
            ? "failed"
            : s.status === "uncertain"
              ? "blocked"
              : "paused",
      );
    }
  }
  private stopping() {
    return ["uncertain", "interrupting", "superseded"].includes(
      this.state!.status,
    );
  }
  decide(
    id: string,
    digest: string,
    allow: boolean,
    lifetime: Lifetime = "once",
    automatic = false,
  ) {
    const s = this.state,
      p = s?.pending;
    if (
      !s ||
      !p ||
      s.id !== id ||
      s.status !== "waiting" ||
      p.hash !== digest ||
      binding(s, p) !== digest ||
      this.store.authority.project !== s.project ||
      !this.client ||
      Date.now() >= p.expires
    )
      throw Error("Request changed or expired.");
    const authority = this.store.authority,
      i = intent(s, p);
    this.store.transaction(() => {
      if (allow) {
        authority.guard("codex", "exercise", s.project, "solo");
        if (!automatic) {
          authority.withdraw(i);
          if (lifetime !== "once") authority.grant(i, lifetime);
          authority.grant(i, "once");
        }
        authority.consume(i);
        this.store.run(
          "INSERT INTO session_evidence VALUES(?,?,?)",
          id,
          p.name,
          hash(p.text),
        );
      } else authority.withdraw(i);
      this.store.run(
        "INSERT INTO session_actions VALUES(?,?,?,?)",
        id,
        p.name,
        digest,
        allow ? "intent" : "denied",
      );
    });
    s.pending = undefined;
    if (allow) {
      try {
        checkOutput(s, p.name, hash(p.text), p.text);
        this.store.run(
          "UPDATE session_actions SET outcome='verified' WHERE session=? AND name=?",
          id,
          p.name,
        );
      } catch {
        authority.withdraw(i);
        s.status = "uncertain";
        this.record(
          "Could not verify " +
            p.name +
            ". Check the local file before proceeding.",
        );
        this.client.close();
        return;
      }
    }
    s.status = "running";
    this.record((allow ? "Verified " : "Denied ") + p.name);
    this.store.activity?.("working");
    this.client.respondToApproval(p.request, allow);
  }
  reconcile(id: string, closeUnverified = false) {
    const s = this.state;
    if (
      !s ||
      s.id !== id ||
      (s.project ?? "local") !== this.store.authority.project ||
      s.status !== "uncertain"
    )
      throw Error("No uncertain action.");
    if (closeUnverified) {
      this.store.run(
        "UPDATE session_actions SET outcome='unverified' WHERE session=? AND outcome='intent'",
        id,
      );
      s.status = "failed";
      this.store.activity?.("failed");
      this.record(
        "Closed without verification. Existing files left untouched. No retry.",
      );
      return;
    }
    const rows = this.store.rows(
      "SELECT name,digest FROM session_actions JOIN session_evidence USING(session,name) WHERE session=? AND outcome='intent'",
      id,
    );
    if (rows.length !== 1) throw Error("No verifiable evidence.");
    try {
      checkOutput(s, String(rows[0].name), String(rows[0].digest));
    } catch {
      throw Error("Output missing or changed. No retry performed.");
    }
    this.store.run(
      "UPDATE session_actions SET outcome='verified' WHERE session=? AND name=?",
      id,
      rows[0].name,
    );
    s.status = "interrupted";
    this.record("Existing file verified without retry.");
  }
  async stop() {
    if (this.client && this.state && !this.stopping())
      await this.interrupt(this.state.id);
  }
  async interrupt(id: string) {
    if (!this.client || !this.state || this.state.id !== id || this.stopping())
      throw Error("No active turn.");
    const s = this.state;
    s.status = "interrupting";
    s.pending = undefined;
    this.record("Stop requested.");
    const client = this.client;
    this.store.authority.finish(id);
    const timeout = setTimeout(() => client.close(), 500);
    try {
      await client.interrupt();
    } catch {
      /* Closing a stalled protocol aborts the request. */
    } finally {
      clearTimeout(timeout);
      client.close();
    }
    while (this.client === client)
      await new Promise((resolve) => setImmediate(resolve));
  }
}
