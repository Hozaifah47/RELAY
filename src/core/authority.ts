import { randomUUID } from "node:crypto";
import type { Store } from "./store";
import { hash } from "./files";
import {
  mode,
  permissions,
  tools,
  type Mode,
  type Lifetime,
  type Tool,
} from "../shared/permissions";

export type Intent = {
  project: string;
  task: string;
  worker: string;
  delegate?: string;
  tool: Tool;
  action: string;
  path?: string;
  executable?: string;
  domain?: string;
  destination: string;
  revision: string;
};
const actions: Record<Tool, readonly string[]> = {
  routine: ["schedule"],
  relay_note: ["create"],
  agent_file: ["create", "edit", "rollback"],
  digest: ["create"],
  context: ["send"],
  team: ["exercise", "apply", "rollback", "coordinate"],
  launch: ["execute"],
  research: ["read"],
  compare: ["read"],
  document: ["read"],
  script: ["execute"],
  codex: ["exercise", "probe", "session"],
  opencode: ["session"],
  model: ["probe", "send"],
};
function fingerprint(i: Intent) {
  return hash(
    JSON.stringify([
      i.project,
      i.worker,
      i.delegate ?? null,
      i.tool,
      i.action,
      i.path ?? null,
      i.executable ?? null,
      i.domain ?? null,
      i.destination,
      i.revision,
    ]),
  );
}
export class Authority {
  constructor(private db: Store) {}
  get project() {
    return String(
      this.db.rows("SELECT value FROM settings WHERE key='project'")[0]
        ?.value ?? "local",
    );
  }
  get mode() {
    return mode.parse(
      this.db.rows("SELECT value FROM settings WHERE key='mode'")[0]?.value ??
        "Supervised",
    );
  }
  setMode(next: Mode) {
    this.db.transaction(() => {
      this.db.run(
        "INSERT OR REPLACE INTO settings VALUES('mode',?)",
        mode.parse(next),
      );
      this.db.run("DELETE FROM permissions WHERE kind IN ('once','task')");
    });
  }
  summary() {
    return permissions.parse({
      mode: this.mode,
      project: this.project,
      rules: this.db.rows(
        `SELECT p.id,principal,tool,kind,expires,
          coalesce(json_extract(r.template,'$.title') || ' · ', '') || substr(scope,1,10) AS scope
          FROM permissions p LEFT JOIN routines r ON p.tool='routine' AND p.task=r.id AND p.project=r.project
          WHERE p.project=? AND (expires IS NULL OR expires>?) ORDER BY created DESC`,
        this.project,
        Date.now(),
      ),
    });
  }
  private assertScope(project: string) {
    if (this.project !== project)
      throw Error("Workspace changed. Refresh permissions.");
  }
  block(project: string, tool: Tool, principal = "*") {
    this.assertScope(project);
    this.db.transaction(() => {
      this.db.run(
        "DELETE FROM permissions WHERE project=? AND tool=? AND (?='*' OR principal=?)",
        project,
        tool,
        principal,
        principal,
      );
      this.db.run(
        "INSERT INTO permissions VALUES(?,?,?,?,'deny','*',NULL,NULL,?)",
        randomUUID(),
        project,
        principal,
        tool,
        Date.now(),
      );
    });
  }
  withdrawAll(project: string) {
    this.assertScope(project);
    this.db.transaction(() => {
      this.db.run("DELETE FROM permissions WHERE kind!='deny'");
      this.db.run("INSERT OR REPLACE INTO settings VALUES('mode','Observe')");
    });
  }
  revoke(project: string, id: string) {
    this.assertScope(project);
    if (
      !this.db.run(
        "DELETE FROM permissions WHERE id=? AND project=?",
        id,
        project,
      ).changes
    )
      throw Error("Permission no longer available.");
  }
  finish(task: string) {
    this.db.run("DELETE FROM permissions WHERE task=?", task);
  }
  private blocked(i: Intent) {
    if (
      !tools.safeParse(i.tool).success ||
      !i.worker ||
      !i.task ||
      !i.revision ||
      !i.destination ||
      i.delegate === "" ||
      i.project !== this.project
    )
      return true;
    if (this.mode === "Observe" && !["read", "probe"].includes(i.action))
      return true;
    return this.denied(i.project, i.tool, i.worker, i.delegate);
  }
  private denied(
    project: string,
    tool: Tool,
    worker: string,
    delegate = worker,
  ) {
    return !!this.db.rows(
      "SELECT 1 FROM permissions WHERE project=? AND tool=? AND kind='deny' AND principal IN ('*',?,?)",
      project,
      tool,
      worker,
      delegate,
    ).length;
  }
  private principals(i: Intent) {
    return [...new Set([i.worker, i.delegate ?? i.worker])];
  }
  private grantFor(i: Intent, principal: string) {
    return this.db.rows(
      "SELECT id,kind FROM permissions WHERE project=? AND principal=? AND tool=? AND scope=? AND (task IS NULL OR task=?) AND (expires IS NULL OR expires>?) ORDER BY kind='once' DESC",
      i.project,
      principal,
      i.tool,
      fingerprint(i),
      i.task,
      Date.now(),
    )[0];
  }
  decision(i: Intent): "deny" | "ask" | "allow" {
    if (this.blocked(i)) return "deny";
    if (!actions[i.tool].includes(i.action)) return "ask";
    for (const principal of this.principals(i)) {
      const grant = this.grantFor(i, principal);
      if (
        !grant ||
        (grant.kind !== "once" &&
          (i.action === "send" ||
            (this.mode === "Supervised" &&
              i.action !== "read" &&
              i.tool !== "launch" &&
              i.tool !== "routine")))
      )
        return "ask";
    }
    return "allow";
  }
  grant(
    i: Intent,
    kind: Lifetime | "day",
    principal = i.worker,
    until?: number,
  ) {
    if (kind === "day" && i.tool !== "launch")
      throw Error("Invalid grant duration.");
    if (
      this.blocked(i) ||
      !actions[i.tool].includes(i.action) ||
      !this.principals(i).includes(principal)
    )
      throw Error("Action blocked by policy.");
    if (
      (i.action === "send" ||
        i.tool === "digest" ||
        i.tool === "agent_file" ||
        i.tool === "team" ||
        i.tool === "model" ||
        i.tool === "script" ||
        i.action === "session") &&
      kind !== "once"
    )
      throw Error("Fresh review required.");
    const now = Date.now(),
      expires =
        kind === "day"
          ? Math.min(until ?? now, now + 86400000)
          : kind === "hour"
            ? now + 3600000
            : kind === "once"
              ? Math.min(until ?? Infinity, now + 120000)
              : null;
    const scope = fingerprint(i);
    this.db.run(
      "DELETE FROM permissions WHERE project=? AND principal=? AND tool=? AND kind=? AND scope=? AND (task IS NULL OR task=?)",
      i.project,
      principal,
      i.tool,
      kind,
      scope,
      i.task,
    );
    this.db.run(
      "INSERT INTO permissions VALUES(?,?,?,?,?,?,?,?,?)",
      randomUUID(),
      i.project,
      principal,
      i.tool,
      kind,
      scope,
      kind === "once" || kind === "task" || i.tool === "routine"
        ? i.task
        : null,
      expires,
      now,
    );
  }
  withdraw(i: Intent) {
    this.db.run(
      "DELETE FROM permissions WHERE project=? AND scope=? AND kind!='deny'",
      i.project,
      fingerprint(i),
    );
  }
  // Only a trusted user command or a reviewed protocol response can issue a fresh grant.
  consume(i: Intent, signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (this.decision(i) !== "allow")
      throw Error("Action lacks current approval.");
    for (const name of this.principals(i)) {
      const grant = this.grantFor(i, name);
      if (!grant) throw Error("Approval expired.");
      if (grant.kind === "once")
        this.db.run("DELETE FROM permissions WHERE id=?", grant.id);
    }
  }
  reviewed(i: Intent, signal?: AbortSignal) {
    signal?.throwIfAborted();
    this.db.transaction(() => {
      for (const principal of this.principals(i))
        this.grant(i, "once", principal);
      this.consume(i, signal);
    });
  }
  guard(
    tool: Tool,
    action: string,
    project = this.project,
    worker = "owner",
    personal = false,
  ) {
    this.assertScope(project);
    if (
      !actions[tool].includes(action) ||
      (personal && project !== "local" && this.denied("local", tool, worker)) ||
      this.blocked({
        tool,
        action,
        project,
        worker,
        task: "desktop",
        destination: "local",
        revision: "desktop",
      })
    )
      throw Error("Action blocked by execution policy.");
  }
}
