import type { CliName, Installation } from "../../shared/connections";
import type { Candidate, Catalog } from "../../shared/delegation";
import { containsSecret } from "../../shared/privacy";
import type { AgentProvider } from "../routing";
import { Acp } from "./acp";
import { Codex } from "./codex";
import { bridgeRuntime, CliBridge } from "./cli-bridge";
import type { AgentAdapter, AgentEvent } from "./agent";
import type { CompatibleProvider } from "./compatible";
import { ModelError } from "./model";

export class LocalCliProvider implements AgentProvider {
  readonly initial: Catalog;
  constructor(
    readonly runtime: {
      name: CliName;
      installation: Installation;
      backing: string;
    },
    private local: CompatibleProvider,
  ) {
    if (local.initial.provider !== "Local" || runtime.backing !== "Local")
      throw new ModelError("policy");
    this.initial = {
      ...local.initial,
      provider: runtime.name === "codex" ? "Codex" : "OpenCode",
      version: runtime.installation.version,
      cli: runtime.name,
      status: bridgeRuntime() ? "unchecked" : "absent",
    };
  }
  async discover(signal: AbortSignal) {
    if (!bridgeRuntime()) return { ...this.initial, status: "absent" as const };
    const catalog = await this.local.discover(signal);
    const { provider, cli, version } = this.initial;
    return {
      ...catalog,
      provider,
      cli,
      version,
      models: catalog.models.map((m) => ({ ...m, provider })),
    };
  }
  create(model: Candidate, recheck: () => void): AgentAdapter {
    if (model.provider !== this.initial.provider)
      throw new ModelError("policy");
    const { name, installation } = this.runtime;
    const bridge = new CliBridge(name);
    const cli =
      name === "codex"
        ? new Codex(
            "/tmp",
            { binary: installation.path },
            { bridge, version: installation.version },
          )
        : new Acp("OpenCode", "/tmp", installation, bridge);
    const target = this.local.create({ ...model, provider: "Local" });
    return {
      probe: () => ({
        runtime: model.provider,
        authentication: "not required",
        capabilities: ["text", "stream", "cancel"],
      }),
      async open(resume) {
        if (resume) throw new ModelError("policy");
        try {
          return await cli.open();
        } catch {
          throw new ModelError("unavailable");
        }
      },
      async *runTurn(prompt): AsyncGenerator<AgentEvent> {
        recheck();
        const result = readCli(cli, prompt).catch(() => {
          bridge.close();
          target.close();
          return null;
        });
        await bridge.accept(prompt);
        recheck();
        let text = "";
        for await (const event of target.runTurn(prompt)) {
          if (event.kind === "message") {
            text += event.text;
            if (event.replace || containsSecret(text) || text.length > 8192)
              throw new ModelError("sensitive content");
            bridge.delta(event.text);
          } else if (event.kind === "end") {
            if (event.status !== "completed" || !text.trim())
              throw new ModelError("interrupted");
            bridge.finish(text);
            const answer = await result;
            if (!answer || answer.trim() !== text.trim())
              throw new ModelError("invalid response");
            yield event;
            return;
          } else if (event.kind !== "usage") throw new ModelError("policy");
          yield event;
        }
        throw new ModelError("interrupted");
      },
      async interrupt() {
        target.close();
        await cli.interrupt();
      },
      respondToApproval() {
        throw new ModelError("policy");
      },
      close() {
        bridge.close();
        target.close();
        cli.close();
      },
    };
  }
}
async function readCli(cli: AgentAdapter, prompt: string) {
  let answer = "";
  for await (const event of cli.runTurn(prompt)) {
    if (event.kind === "message") answer += event.text;
    if (event.kind === "approval") throw new ModelError("policy");
    if (event.kind === "end" && event.status === "completed") return answer;
  }
  throw new ModelError("interrupted");
}
