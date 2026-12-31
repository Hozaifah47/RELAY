import { randomUUID } from "node:crypto";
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
  reservationId: z.uuid().optional(),
  threadId: modelName.optional(),
  runId: modelName.optional(),
});

export type T3Lease = z.infer<typeof receipt>;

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
    const entry = receipt.parse({
      origin,
      model,
      requestId,
      reservationId: randomUUID(),
    });
    const value = JSON.stringify(entry);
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
    return entry;
  }

  bind(provider: string, prior: T3Lease, threadId: string, runId: string) {
    if (prior.threadId || prior.runId) throw Error("T3 reservation changed.");
    const entry = receipt.parse({ ...prior, threadId, runId });
    const value = JSON.stringify(entry);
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
    } else {
      if (this.memory.get(provider) !== JSON.stringify(prior))
        throw Error("T3 reservation changed.");
      this.memory.set(provider, value);
    }
    return entry;
  }

  release(provider: string, prior: T3Lease) {
    if (this.store)
      this.store.run(
        "DELETE FROM settings WHERE key=? AND value=?",
        key(provider),
        JSON.stringify(prior),
      );
    else if (this.memory.get(provider) === JSON.stringify(prior))
      this.memory.delete(provider);
  }
}
