import type { Store } from "../store";
import { z } from "zod";
import { modelName } from "../../shared/connections.ts";
import { containsSecret } from "../../shared/privacy.ts";

export type LeaseStore = Pick<Store, "rows" | "run">;
const key = (provider: string) => "execution:t3:lease:" + provider;
const receipt = z.strictObject({
  origin: z.string().max(256),
  model: modelName,
  requestId: z.uuid(),
  threadId: modelName.optional(),
  runId: modelName.optional(),
});

// The unique settings key also serializes two workers sharing a RELAY profile.
// No transport URL, credentials, prompts or replies belong in this record.
export class T3Leases {
  private memory = new Map<string, string>();
  constructor(private readonly store?: LeaseStore) {}

  get(provider: string) {
    const value = this.store
      ? this.store.rows(
          "SELECT value FROM settings WHERE key=?",
          key(provider),
        )[0]?.value
      : this.memory.get(provider);
    if (value === undefined) return;
    const entry = receipt.parse(JSON.parse(String(value)));
    if (containsSecret(entry)) throw Error("Invalid T3 reservation.");
    return entry;
  }

  reserve(provider: string, origin: string, model: string, requestId: string) {
    const value = JSON.stringify(receipt.parse({ origin, model, requestId }));
    if (this.store) {
      if (
        !this.store.run(
          "INSERT OR IGNORE INTO settings VALUES(?,?)",
          key(provider),
          value,
        ).changes
      )
        throw Error("T3 instance is reserved.");
    } else {
      if (this.memory.has(provider)) throw Error("T3 instance is reserved.");
      this.memory.set(provider, value);
    }
  }

  bind(provider: string, requestId: string, threadId: string, runId: string) {
    const prior = this.get(provider);
    if (prior?.requestId !== requestId || prior.threadId)
      throw Error("T3 reservation changed.");
    const value = JSON.stringify(receipt.parse({ ...prior, threadId, runId }));
    if (this.store) {
      if (
        !this.store.run(
          "UPDATE settings SET value=? WHERE key=? AND value=?",
          value,
          key(provider),
          JSON.stringify(prior),
        ).changes
      )
        throw Error("T3 reservation changed.");
    } else this.memory.set(provider, value);
  }

  release(provider: string, requestId: string) {
    const prior = this.get(provider);
    if (prior?.requestId !== requestId) return;
    if (this.store)
      this.store.run(
        "DELETE FROM settings WHERE key=? AND value=?",
        key(provider),
        JSON.stringify(prior),
      );
    else this.memory.delete(provider);
  }
}
