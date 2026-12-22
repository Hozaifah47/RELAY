import { randomUUID } from "node:crypto";
import type { Store } from "./store";
import type { Intent } from "./authority";
import { hash } from "./files";
export type Rights = {
  worker: string;
  tools: string[];
  project: string;
  denied: string[];
  expires: number;
};
export function authorize(
  owner: Rights,
  delegate: Rights,
  project: string,
  tool: string,
) {
  return [owner, delegate].every(
    (r) =>
      r.worker &&
      r.project === project &&
      r.expires > Date.now() &&
      r.tools.includes(tool) &&
      !r.denied.includes(tool),
  );
}
export class Broker {
  constructor(private db: Store) {}
  begin(
    tool: Intent["tool"],
    revision: string,
    reserve?: (id: string) => void,
  ) {
    const id = randomUUID();
    const project = this.db.authority.project;
    this.db.transaction(() => {
      this.db.run(
        "INSERT INTO tool_runs VALUES(?,?,?,?,?)",
        id,
        tool,
        revision,
        "intent",
        Date.now(),
      );
      this.db.run("INSERT INTO tool_scopes VALUES(?,?)", id, project);
      reserve?.(id);
    });
    return id;
  }
  async record<T>(
    tool: Intent["tool"],
    revision: string,
    action: () => Promise<T>,
    state = "verified",
  ) {
    const id = this.begin(tool, revision);
    try {
      const result = await action();
      this.db.run("UPDATE tool_runs SET state=? WHERE id=?", state, id);
      return result;
    } catch (e) {
      this.db.run(
        "UPDATE tool_runs SET state=? WHERE id=?",
        tool === "launch" || tool === "research" || tool === "agent_file"
          ? "uncertain"
          : "failed",
        id,
      );
      throw e;
    }
  }
  private intent(tool: "launch" | "research", args: unknown): Intent {
    const target = args as { path?: string; url?: string };
    return {
      project: this.db.authority.project,
      task: "desktop",
      worker: "owner",
      tool,
      action: tool === "research" ? "read" : "execute",
      executable: target.path,
      domain: target.url ? new URL(target.url).host : undefined,
      destination: target.url ?? target.path ?? "",
      revision: hash(JSON.stringify(args)),
    };
  }
  remember(
    tool: "launch" | "research",
    args: unknown,
    expires: number,
    once = tool === "research",
  ) {
    const intent = this.intent(tool, args);
    this.db.authority.grant(
      intent,
      once ? "once" : "day",
      intent.worker,
      expires,
    );
  }
  revoke(tool: string) {
    this.db.run(
      "DELETE FROM permissions WHERE project=? AND tool=? AND kind!='deny'",
      this.db.authority.project,
      tool,
    );
  }
  permits(tool: "launch" | "research", args: unknown) {
    return this.db.authority.decision(this.intent(tool, args)) === "allow";
  }
  async execute<T>(
    tool: "launch" | "research",
    args: unknown,
    signal: AbortSignal,
    action: () => Promise<T>,
  ) {
    signal.throwIfAborted();
    this.db.authority.consume(this.intent(tool, args), signal);
    return this.record(
      tool,
      hash(JSON.stringify(args)),
      action,
      tool === "launch" ? "spawned" : "read",
    );
  }
}
