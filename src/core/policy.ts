import { randomUUID } from "node:crypto";
import type { Store } from "./store";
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
  remember(tool: string, args: unknown, expires: number) {
    this.db.run(
      "INSERT OR REPLACE INTO grants VALUES(?,?,?)",
      tool,
      hash(JSON.stringify(args)),
      expires,
    );
  }
  revoke(tool: string) {
    this.db.run("DELETE FROM grants WHERE tool=?", tool);
  }
  permits(tool: string, args: unknown) {
    return !!this.db.rows(
      "SELECT 1 FROM grants WHERE tool=? AND revision=? AND expires>?",
      tool,
      hash(JSON.stringify(args)),
      Date.now(),
    ).length;
  }
  async execute<T>(
    tool: string,
    args: unknown,
    signal: AbortSignal,
    action: () => Promise<T>,
  ) {
    signal.throwIfAborted();
    if (!this.permits(tool, args))
      throw Error("Permission required for these exact inputs.");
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
