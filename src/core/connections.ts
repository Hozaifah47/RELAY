import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Codex } from "./adapters/codex";
import {
  connection,
  type Connection,
  type Installation,
} from "../shared/connections";
import type { Store } from "./store";
import { hash } from "./files";
export class Connections {
  private key: string;
  state: Connection;
  constructor(
    private db: Store,
    private runtime: Installation | undefined,
    private fixture?: string,
  ) {
    this.key =
      "connection:" +
      hash(JSON.stringify(runtime ?? (fixture ? "fixture" : "absent")));
    const saved = db.rows("SELECT value FROM settings WHERE key=?", this.key)[0]
      ?.value;
    this.state = saved
      ? connection.parse({ ...JSON.parse(String(saved)), runtime })
      : { runtime, status: "untested", authentication: "unknown", models: [] };
  }
  private persist() {
    this.db.run(
      "INSERT OR REPLACE INTO settings VALUES(?,?)",
      this.key,
      JSON.stringify({ ...this.state, runtime: undefined }),
    );
  }
  async test(signal: AbortSignal) {
    const runtime = this.runtime;
    const dir = mkdtempSync(join(tmpdir(), "relay-probe-"));
    const client = new Codex(
      dir,
      runtime
        ? { binary: runtime.path }
        : { executable: process.execPath, fixture: this.fixture! },
    );
    const stop = () => client.close();
    signal.addEventListener("abort", stop, { once: true });
    try {
      signal.throwIfAborted();
      if (!runtime && !this.fixture) throw Error("Missing installation.");
      const { models, authentication } = await client.inspect(runtime?.version);
      const selected = (
        models.find((m) => m.model === this.state.selected) ??
        models.find((m) => m.isDefault) ??
        models[0]
      )?.model;
      this.state = {
        runtime,
        models,
        authentication,
        status: "ready",
        lastTest: Date.now(),
        selected,
      };
    } catch {
      this.state = {
        runtime,
        models: [],
        authentication: "unknown",
        status: runtime ? "blocked" : "failed",
        lastTest: Date.now(),
      };
    } finally {
      stop();
      signal.removeEventListener("abort", stop);
      rmSync(dir, { recursive: true, force: true });
      this.persist();
    }
  }
  select(model: string) {
    if (
      this.state.status !== "ready" ||
      !this.state.models.some((m) => m.model === model)
    )
      throw Error("Test the connection and choose a listed model.");
    this.state = { ...this.state, selected: model };
    this.persist();
  }
}
