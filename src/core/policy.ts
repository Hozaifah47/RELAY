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
    const id = randomUUID();
    this.db.run(
      "INSERT INTO tool_runs VALUES(?,?,?,?,?)",
      id,
      tool,
      hash(JSON.stringify(args)),
      "intent",
      Date.now(),
    );
    try {
      const result = await action();
      this.db.run("UPDATE tool_runs SET state='returned' WHERE id=?", id);
      return result;
    } catch (e) {
      this.db.run("UPDATE tool_runs SET state='uncertain' WHERE id=?", id);
      throw e;
    }
  }
}
