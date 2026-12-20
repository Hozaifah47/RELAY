import { randomUUID } from "node:crypto";
import type { Activity } from "../shared/companion";
import {
  cliName,
  cliState,
  type CliName,
  type CliState,
  type Installation,
} from "../shared/connections";
import { Acp } from "./adapters/acp";
import { Codex } from "./adapters/codex";
import { hash } from "./files";
import type { Authority } from "./authority";

type Slot = { state: CliState; close?: () => void };
export class CliSessions {
  private slots = new Map<CliName, Slot>();
  constructor(
    private authority: Authority,
    private installed: Partial<Record<CliName, Installation>>,
    private activity?: (status: Activity) => void,
  ) {
    this.reset();
  }
  reset() {
    this.stop();
    for (const name of cliName.options) {
      const version = this.installed[name]?.version;
      this.slots.set(name, {
        state: { name, version, status: version ? "idle" : "absent" },
      });
    }
  }
  get state() {
    return [...this.slots.values()].map((s) => cliState.parse(s.state));
  }
  stop(run?: string) {
    for (const slot of this.slots.values()) {
      if (!run || slot.state.run === run) slot.close?.();
    }
  }
  start(name: CliName, project: string, model?: string) {
    const slot = this.slots.get(name)!;
    const binary = this.installed[name];
    if (!binary || slot.close)
      throw Error("CLI unavailable or already running.");
    const run = randomUUID();
    this.authority.reviewed({
      project,
      task: run,
      worker: "owner",
      tool: name,
      action: "session",
      executable: binary.path,
      destination: "isolated",
      revision: hash(JSON.stringify([binary, model, run])),
    });
    const client =
      name === "codex"
        ? new Codex("/tmp", { binary: binary.path })
        : new Acp("OpenCode", "/tmp", binary);
    const state: CliState = (slot.state = {
      name,
      run,
      status: "starting",
      version: binary.version,
      started: Date.now(),
    });
    const finish = (status: "blocked" | "stopped" | "exited") => {
      if (slot.state !== state || !slot.close) return;
      clearTimeout(timer);
      slot.close = undefined;
      state.status = status;
      state.end = Date.now();
      client.close();
      this.activity?.(status === "blocked" ? "blocked" : "offline");
    };
    let timer = setTimeout(() => finish("blocked"), 15000);
    this.activity?.("working");
    slot.close = () => finish("stopped");
    const exit = () =>
      finish(state.status === "starting" ? "blocked" : "exited");
    const opened =
      client instanceof Codex
        ? client.openEmpty(binary.version, exit, model)
        : client.openEmpty(exit);
    return opened
      .then((info) => {
        if (slot.state !== state || !slot.close) return;
        clearTimeout(timer);
        Object.assign(state, info, { status: "ready" });
        // Installed providers currently support only isolated empty sessions.
        timer = setTimeout(() => finish("stopped"), 10 * 60 * 1000);
        timer.unref();
        this.activity?.("idle");
      })
      .catch(() => finish("blocked"));
  }
}
