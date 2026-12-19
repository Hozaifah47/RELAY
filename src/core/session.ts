import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Store } from "./store";
import { hash, sensitive } from "./files";
import { Codex } from "./adapters/codex";
import { sessionState, template, type SessionState } from "../shared/agent";
export class Session {
  state?: SessionState;
  private client?: Codex;
  constructor(
    private store: Store,
    private profile: string,
    private fixture: string,
  ) {
    const prev = store.rows(
      "SELECT payload FROM sessions ORDER BY stamp DESC,rowid DESC LIMIT 1",
    )[0];
    if (prev) {
      const s = (this.state = sessionState.parse(
        JSON.parse(String(prev.payload)),
      ));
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
      s.log.push(message);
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
  start(original: string, goal: string, model = "fixture") {
    if (this.client || sensitive.test(original + goal))
      throw Error("Stop the current run or remove sensitive data.");
    const id = randomUUID(),
      directory = join(this.profile, "exercises", id);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    this.state = {
      id,
      directory,
      brief: template(original, goal),
      model,
      status: "starting",
      started: Date.now(),
      logTimes: [],
      log: [],
    };
    this.record("Approved local template. No external data transfer.");
    void this.run();
  }
  resume(id: string) {
    if (
      this.client ||
      !this.state ||
      id !== this.state.id ||
      this.state.status !== "interrupted" ||
      !this.state.thread
    )
      throw Error("No restorable checkpoint.");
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
      s.status = "running";
      this.record();
      for await (const e of client.runTurn(JSON.stringify(s.brief, null, 2))) {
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
            hash: hash(JSON.stringify([s.id, s.brief, e])),
            expires: Date.now() + 120000,
          };
          s.status = "waiting";
          this.record("Review " + e.name);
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
      if (s.status !== "uncertain") {
        s.status = "failed";
        s.pending = undefined;
        this.record(
          "Protocol stopped. Inspect local files before starting over.",
        );
      }
    } finally {
      client.close();
      this.client = undefined;
    }
  }
  decide(id: string, digest: string, allow: boolean) {
    const s = this.state,
      p = s?.pending;
    if (
      !s ||
      !p ||
      s.id !== id ||
      s.status !== "waiting" ||
      p.hash !== digest ||
      !this.client ||
      Date.now() > p.expires
    )
      throw Error("Request changed or expired.");
    const path = join(s.directory, p.name);
    this.store.run(
      "INSERT INTO session_actions VALUES(?,?,?,?)",
      id,
      p.name,
      digest,
      allow ? "intent" : "denied",
    );
    s.pending = undefined;
    if (allow) {
      try {
        writeFileSync(path, p.text, { flag: "wx", mode: 0o600, flush: true });
        if (hash(readFileSync(path, "utf8")) !== hash(p.text)) throw Error();
        this.store.run(
          "UPDATE session_actions SET outcome='verified' WHERE session=? AND name=?",
          id,
          p.name,
        );
      } catch {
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
    this.client.respondToApproval(p.request, allow);
  }
  async interrupt(id: string) {
    if (!this.client || !this.state || this.state.id !== id)
      throw Error("No active turn.");
    const s = this.state;
    s.status = "interrupting";
    s.pending = undefined;
    this.record("Stop requested.");
    try {
      await this.client.interrupt();
    } catch {
      this.client?.close();
    }
  }
}
