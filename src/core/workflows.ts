import { randomUUID } from "node:crypto";
import type { SQLOutputValue } from "node:sqlite";
import type { Args } from "../shared/protocol";
import {
  template,
  occurrence,
  workflows,
  type Template,
  type AlertRequest,
  type AlertOutcome,
} from "../shared/workflows";
import { hash } from "./files";
import type { Store } from "./store";
import type { Intent } from "./authority";
import { calendar } from "./recurrence";
import { graph } from "./orchestration";

type Row = Record<string, SQLOutputValue>;
function read(row: Row) {
  return template.parse(JSON.parse(String(row.template)));
}
function entry(row: Row) {
  return occurrence.parse({ ...row, unread: !!row.unread });
}
type Setup = Extract<Template["action"], { kind: "team" }>["setup"];
export class WorkflowQueue {
  constructor(
    private db: Store,
    private notify: (request: AlertRequest) => void,
    private now = Date.now,
  ) {
    // Never infer delivery from a persisted intent. A team checkpoint, however,
    // is positive evidence that a reviewed handoff finished.
    this.db.transaction(() => {
      db.run(
        "UPDATE occurrences SET alert='uncertain',stamp=? WHERE alert='intent'",
        now(),
      );
      db.run(
        `UPDATE occurrences SET stamp=?,result=CASE WHEN EXISTS(
 SELECT 1 FROM teams JOIN routines r ON r.id=occurrences.routine
 WHERE teams.id=occurrences.team AND json_extract(payload,'$.project')=r.project
 ) THEN 'prepared' ELSE 'uncertain' END WHERE result='preparing'`,
        now(),
      );
    });
  }
  private get scope() {
    return this.db.authority.project;
  }
  private check(project: string | null) {
    if ((project ?? "local") !== this.scope)
      throw Error("Workspace changed. Review routines again.");
  }
  private intent(id: string, t: Template): Intent {
    return {
      project: this.scope,
      worker: "owner",
      tool: "routine",
      action: "schedule",
      task: id,
      destination: id,
      revision: hash(JSON.stringify(t)),
    };
  }
  create(args: Args<"routineCreate">) {
    this.check(args.project);
    const t = template.parse(args.template),
      id = randomUUID();
    const next = calendar(t).first();
    if (next < this.now() - 59999)
      throw Error("Choose this minute or a future start.");
    if (t.action.kind === "team") {
      const s = t.action.setup;
      if (s.plan?.projectOutput && !args.project)
        throw Error("Choose a workspace for project output.");
      graph(s.mode, s.limit, s, ["OpenCode", "Antigravity"]);
    }
    this.db.transaction(() => {
      if (
        this.db.rows(
          "SELECT 1 FROM routines WHERE project=? LIMIT 1 OFFSET 31",
          this.scope,
        ).length
      )
        throw Error(
          "Remove a routine before adding another. Limit 32 per workspace.",
        );
      this.db.authority.grant(this.intent(id, t), "project");
      this.db.run(
        "INSERT INTO routines VALUES(?,?,?,?,?,'active')",
        id,
        this.scope,
        JSON.stringify(t),
        next,
        t.repeat === "once" ? 1 : t.limit,
      );
    });
    return id;
  }
  private find(id: string) {
    const row = this.db.rows(
      "SELECT * FROM routines WHERE id=? AND project=?",
      id,
      this.scope,
    )[0];
    if (!row) throw Error("Routine unavailable.");
    return row;
  }
  control({ project, id, action }: Args<"routineControl">) {
    this.check(project);
    this.db.transaction(() => {
      const r = this.find(id);
      if (action === "delete") {
        if (
          this.db.rows(
            "SELECT 1 FROM occurrences WHERE routine=? AND (alert IN ('intent','uncertain') OR result IN ('preparing','uncertain'))",
            id,
          ).length
        )
          throw Error("Check unconfirmed actions before removal.");
        this.db.authority.withdraw(this.intent(id, read(r)));
        this.db.run("DELETE FROM routines WHERE id=?", id);
        return;
      }
      if (action === "cancel") {
        this.db.authority.withdraw(this.intent(id, read(r)));
        this.db.run(
          "UPDATE routines SET state='cancelled',next=NULL WHERE id=?",
          id,
        );
        this.db.run(
          "UPDATE occurrences SET result='cancelled',stamp=? WHERE routine=? AND result='review'",
          this.now(),
          id,
        );
        return;
      }
      if (r.state !== (action === "pause" ? "active" : "paused"))
        throw Error("Routine state changed.");
      if (action === "resume")
        this.db.authority.consume(this.intent(id, read(r)));
      this.db.run(
        "UPDATE routines SET state=? WHERE id=?",
        action === "pause" ? "paused" : "active",
        id,
      );
    });
    if (action === "pause") this.db.activity?.("paused");
  }
  private allowed(id: string, t: Template) {
    if (this.db.authority.decision(this.intent(id, t)) !== "allow")
      return false;
    if (t.action.kind === "team") {
      try {
        this.db.authority.guard("team", "exercise");
      } catch {
        return false;
      }
    }
    return true;
  }
  private report() {
    const [r] = this.db.rows(
      `SELECT count(*) total, count(*) FILTER (WHERE summary IS NULL OR trim(summary)='') missing,
 count(*) FILTER (WHERE locked=1) locked FROM sources WHERE project=?`,
      this.scope,
    );
    const [m] = this.db.rows(
      "SELECT count(*) pending FROM missions WHERE project=? AND state IN ('stale','uncertain')",
      this.scope,
    );
    return (
      r.total +
      (r.total === 1 ? " indexed note · " : " indexed notes · ") +
      r.missing +
      (r.missing === 1 ? " without a summary · " : " without summaries · ") +
      r.locked +
      " locked · " +
      m.pending +
      (m.pending === 1 ? " digest to inspect" : " digests to inspect")
    );
  }
  private holdUntil = 0;
  private heldProject?: string;
  resetCapacity() {
    this.holdUntil = 0;
  }
  private filterMemory(hold: boolean) {
    return hold
      ? " AND json_extract(template,'$.action.kind') <> 'memory'"
      : "";
  }
  delay() {
    if (this.heldProject !== this.scope) this.resetCapacity();
    const next = this.db.rows(
      "SELECT next FROM routines WHERE project=? AND state='active'" +
        this.filterMemory(this.holdUntil > this.now()) +
        " ORDER BY next LIMIT 1",
      this.scope,
    )[0]?.next;
    const remaining = this.holdUntil - this.now();
    if (next == null)
      return remaining > 0 &&
        this.db.rows(
          "SELECT 1 FROM routines WHERE project=? AND state='active' LIMIT 1",
          this.scope,
        ).length
        ? remaining
        : null;
    return Math.max(
      0,
      Math.min(remaining > 0 ? remaining : 30000, Number(next) - this.now()),
    );
  }
  memoryDue(cutoff = this.now()) {
    return (
      this.db.rows(
        "SELECT 1 FROM routines WHERE project=? AND state='active' AND next<=? AND json_extract(template,'$.action.kind')='memory' LIMIT 1",
        this.scope,
        cutoff,
      ).length > 0
    );
  }
  tick(allowMemory = true, now = this.now()) {
    this.heldProject = this.scope;
    this.holdUntil = allowMemory ? 0 : now + 30000;
    const due = this.db.rows(
      "SELECT id FROM routines WHERE project=? AND state='active' AND next<=?" +
        this.filterMemory(!allowMemory) +
        " ORDER BY next,id LIMIT 8",
      this.scope,
      now,
    );
    for (const { id } of due) {
      const key = String(id);
      const item = this.db.transaction(() => {
        const row = this.find(key),
          t = read(row);
        if (row.state !== "active" || Number(row.next) > now) return;
        const { latest, next } = calendar(t).advance(now, Number(row.next));
        const missed = now - latest >= 60000;
        const pending = this.db.rows(
          "SELECT 1 FROM occurrences WHERE routine=? AND (result IN ('review','preparing','uncertain') OR alert IN ('intent','uncertain')) LIMIT 1",
          key,
        ).length;
        const result = !this.allowed(key, t)
          ? "blocked"
          : pending || (missed && t.missed === "skip")
            ? "skipped"
            : t.action.kind === "team"
              ? "review"
              : "delivered";
        const evidence =
          result === "blocked"
            ? "Permission missing at run time."
            : pending
              ? "Earlier action still needs review."
              : result === "skipped"
                ? "Missed by at least one minute."
                : result === "review"
                  ? "Review the saved team before preparing a paused plan."
                  : t.action.kind === "memory"
                    ? this.report()
                    : "Reminder delivered to inbox.";
        const remaining = Math.max(0, Number(row.remaining) - 1);
        const future = result === "blocked" || !remaining ? null : next;
        const uuid = randomUUID(),
          alert = t.notify && (result === "delivered" || result === "review");
        this.db.run(
          "UPDATE routines SET next=?,remaining=?,state=? WHERE id=?",
          future,
          remaining,
          future === null ? "finished" : "active",
          key,
        );
        // Keep one unread delivery per routine. Earlier outcomes remain in history.
        if (result !== "skipped")
          this.db.run(
            "UPDATE occurrences SET unread=0 WHERE routine=? AND unread=1 AND result NOT IN ('review','uncertain','preparing') AND alert NOT IN ('uncertain','intent')",
            key,
          );
        const inserted = this.db.run(
          `INSERT INTO occurrences(id,routine,due,stamp,result,evidence,alert,unread)
 VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(routine,due) DO NOTHING`,
          uuid,
          key,
          latest,
          now,
          result,
          evidence,
          alert ? "intent" : "off",
          Number(result !== "skipped"),
        );
        if (!future && !pending && result !== "review")
          this.db.authority.withdraw(this.intent(key, t));
        if (inserted.changes) return { uuid, result, alert };
      });
      if (!item) continue;
      if (item.alert)
        this.notify({ notify: item.uuid, review: item.result === "review" });
      else if (item.result !== "skipped")
        this.db.activity?.(
          item.result === "delivered"
            ? "done"
            : item.result === "review"
              ? "review"
              : "blocked",
        );
    }
    return due.length;
  }
  receipt(id: string, outcome: AlertOutcome) {
    const r = this.db.run(
      "UPDATE occurrences SET stamp=?,alert=? WHERE id=? AND alert='intent'",
      this.now(),
      outcome,
      id,
    );
    if (r.changes && outcome === "failed") {
      const row = this.db.rows(
        "SELECT result FROM occurrences WHERE id=?",
        id,
      )[0];
      if (row.result === "review" || row.result === "delivered")
        this.db.activity?.(row.result === "review" ? "review" : "done");
    }
  }
  review(
    { id, action, project }: Args<"routineReview">,
    prepare?: (s: Setup, teamId: ReturnType<typeof randomUUID>) => void,
  ) {
    this.check(project);
    const row = this.db.rows("SELECT * FROM occurrences WHERE id=?", id)[0];
    if (!row) throw Error("Inbox item unavailable.");
    const o = entry(row),
      r = this.find(o.routine);
    const stale = Error("Check the current inbox item.");
    if (action === "checked" && o.alert === "uncertain") {
      this.db.run(
        "UPDATE occurrences SET alert='checked',stamp=? WHERE id=?",
        this.now(),
        id,
      );
      return;
    }
    if (o.alert === "uncertain" || o.alert === "intent")
      throw Error("Check notification delivery first.");
    if (
      action === "read" &&
      !["review", "preparing", "uncertain"].includes(o.result)
    ) {
      this.db.run("UPDATE occurrences SET unread=0 WHERE id=?", id);
      return;
    }
    if (
      (action === "close" && o.result === "uncertain") ||
      (action === "deny" && o.result === "review")
    ) {
      this.db.run(
        "UPDATE occurrences SET result=?,unread=0,stamp=? WHERE id=?",
        action === "close" ? "closed" : "denied",
        this.now(),
        id,
      );
      return;
    }
    const t = read(r);
    if (
      action !== "prepare" ||
      o.result !== "review" ||
      !prepare ||
      t.action.kind !== "team" ||
      r.state === "paused" ||
      r.state === "cancelled"
    )
      throw stale;
    if (!this.allowed(o.routine, t))
      throw Error("Permission revoked. Deny this request or check Settings.");
    const teamId = randomUUID();
    this.db.run(
      "UPDATE occurrences SET result='preparing',stamp=?,team=? WHERE id=?",
      this.now(),
      teamId,
      id,
    );
    try {
      prepare(t.action.setup, teamId);
      if (
        !this.db.rows(
          "SELECT 1 FROM teams WHERE id=? AND json_extract(payload,'$.project')=? AND json_extract(payload,'$.status')='paused'",
          teamId,
          this.scope,
        ).length
      )
        throw Error("Missing team checkpoint.");
      this.db.run(
        "UPDATE occurrences SET result='prepared',unread=0,stamp=? WHERE id=?",
        this.now(),
        id,
      );
    } catch {
      this.db.run(
        "UPDATE occurrences SET result='uncertain',stamp=? WHERE id=?",
        this.now(),
        id,
      );
      this.db.activity?.("blocked");
    }
  }
  view() {
    const routines = this.db
      .rows(
        "SELECT id,template,next,remaining,state FROM routines WHERE project=? ORDER BY rowid DESC",
        this.scope,
      )
      .map((r) => {
        const last = this.db.rows(
          "SELECT * FROM occurrences WHERE routine=? ORDER BY due DESC LIMIT 1",
          r.id,
        )[0];
        return {
          ...r,
          template: read(r),
          last: last ? entry(last) : undefined,
        };
      });
    const sql =
      "SELECT o.* FROM occurrences o JOIN routines r ON r.id=o.routine WHERE r.project=?";
    return workflows.parse({
      routines,
      inbox: this.db
        .rows(
          sql + " AND unread=1 ORDER BY o.stamp DESC,o.rowid DESC",
          this.scope,
        )
        .map(entry),
      history: this.db
        .rows(sql + " ORDER BY o.stamp DESC,o.rowid DESC LIMIT 50", this.scope)
        .map(entry),
    });
  }
}
