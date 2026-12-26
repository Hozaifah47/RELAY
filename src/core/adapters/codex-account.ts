import { join } from "node:path";
import {
  supportsCodexAccount,
  type Installation,
} from "../../shared/connections";
import type { Catalog, Candidate } from "../../shared/delegation";
import type { AgentProvider } from "../routing";
import type { AgentAdapter, AgentRecheck } from "./agent";
import { Codex } from "./codex";
import { codexAccountRevision, profileReady } from "./isolation";
import { ModelError } from "./model";

export function codexAccounts(
  home?: string,
  installation?: Installation,
): AgentProvider[] {
  if (!home || !installation) return [];
  const profile = join(home, ".local/share/relay-codex");
  if (!profileReady(profile)) return [];
  const { path: binary, version } = installation;
  const revision = codexAccountRevision(binary, profile);
  const supported = !!revision && supportsCodexAccount(version);
  const provider = "Codex-Account";
  const initial: Catalog = {
    provider,
    cli: "codex",
    cliAccount: true,
    version,
    profile: !!revision,
    models: [],
    limits: [],
    status: supported ? "unchecked" : "unavailable",
  };
  function client(recheck: AgentRecheck) {
    if (!supported || !revision) throw new ModelError("policy");
    return new Codex("/tmp", {
      binary,
      account: { profile, revision, version, recheck },
    });
  }
  return [
    {
      initial,
      runtime: { name: "codex", installation, backing: "Codex" },
      async discover(signal) {
        signal.throwIfAborted();
        if (!supported) return initial;
        const cli = client(() => signal.throwIfAborted());
        const stop = () => cli.close();
        signal.addEventListener("abort", stop, { once: true });
        try {
          const { models, limits } = await cli.accountCatalog();
          signal.throwIfAborted();
          return {
            ...initial,
            checked: Date.now(),
            status: models.length ? "ready" : "unavailable",
            limits,
            models: models.map((m) => ({
              provider,
              id: m.model,
              label: m.displayName,
              role: "reasoning",
              capabilities: ["text", "stream"],
              remaining: limits.length
                ? Math.min(...limits.map((l) => l.fraction))
                : undefined,
            })),
          };
        } catch (e) {
          signal.throwIfAborted();
          return {
            ...initial,
            checked: Date.now(),
            status:
              e instanceof ModelError && e.kind === "credentials"
                ? "signed out"
                : e instanceof ModelError && e.kind === "quota"
                  ? "quota"
                  : "unavailable",
          };
        } finally {
          signal.removeEventListener("abort", stop);
          cli.close();
        }
      },
      create(model: Candidate, recheck, mode): AgentAdapter {
        if (model.provider !== provider || mode) throw new ModelError("policy");
        const cli = client(recheck);
        let used = false;
        return {
          probe: () => ({
            runtime: provider,
            authentication: "dedicated ChatGPT login",
            capabilities: ["text", "stream", "cancel"],
          }),
          open: async (resume) => {
            if (resume) throw new ModelError("policy");
            return cli.openAccount(model.id);
          },
          async *runTurn(prompt) {
            if (used) throw new ModelError("policy");
            used = true;
            try {
              yield* cli.runTurn(prompt);
            } finally {
              cli.close();
            }
          },
          interrupt: () => cli.interrupt(),
          close: () => cli.close(),
          respondToApproval() {
            throw new ModelError("policy");
          },
        };
      },
    },
  ];
}
