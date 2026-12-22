import { exercises } from "../shared/build";
import { useState } from "react";
import { tools, mode, type Tool } from "../shared/permissions";
import type { Snapshot } from "../shared/protocol";
import s from "./style.module.css";

export type Controls = {
  data: Snapshot;
  run: (job: Promise<Snapshot>) => Promise<boolean>;
};
const names: Record<Tool, string> = {
  routine: "Routines",
  agent_file: "Agent files",
  relay_note: exercises ? "Fixture files" : "Legacy approvals",
  digest: "Digest exports",
  launch: "Calculator",
  research: "Browser reads",
  document: "Selected documents",
  script: "Reviewed scripts",
  compare: "Note comparison",
  context: "Context delivery",
  team: exercises ? "Team fixture" : "Legacy team",
  codex: exercises ? "Codex and its fixture" : "Codex CLI",
  opencode: "OpenCode CLI",
  model: "Model gateway",
};
const descriptions = {
  Observe:
    "Read approved sources and test connections. Writes, launches and agent runs are blocked.",
  Supervised: exercises
    ? "Review each new file. Saved fixture permissions stay inactive."
    : "Review requests before they run.",
  Autopilot: exercises
    ? "Reuse exact fixture grants. Context delivery and digest exports still need fresh approval."
    : "Reuse authorized checks. You can approve one new agent file when sending a task. Other writes still need review.",
};
export function Permissions({ data, run }: Controls) {
  const p = data.permissions;
  const [tool, select] = useState<Tool>(exercises ? "relay_note" : "model");
  const [provider, setProvider] = useState("");
  const principal = tool === "agent_file" && provider ? provider : undefined;
  if (!p) return null;
  return (
    <>
      <h2>Execution permissions</h2>
      <label>
        Execution mode · all workspaces
        <select
          value={p.mode}
          onChange={(e) =>
            run(window.relay.policyMode({ mode: mode.parse(e.target.value) }))
          }
        >
          {mode.options.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <p>{descriptions[p.mode]} Changing permissions stops active runs.</p>
      <h3>{data.root || "Local workspace"}</h3>
      <div className={s.row}>
        <select
          aria-label="Tool to block"
          value={tool}
          onChange={(e) => select(tools.parse(e.target.value))}
        >
          {tools.options
            .filter((t) => exercises || !["team", "relay_note"].includes(t))
            .map((t) => (
              <option value={t} key={t}>
                {names[t]}
              </option>
            ))}
        </select>
        {tool === "agent_file" && (
          <select
            aria-label="File access for"
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
          >
            <option value="">All providers</option>
            {data.delegation?.catalogs.map((c) => (
              <option key={c.provider} value={c.provider}>
                {c.provider}
              </option>
            ))}
          </select>
        )}
        <button
          className={s.danger}
          disabled={p.rules.some(
            (r) =>
              r.kind === "deny" &&
              r.tool === tool &&
              (r.principal === "*" || r.principal === principal),
          )}
          onClick={() =>
            run(
              window.relay.policyBlock({ project: p.project, tool, principal }),
            )
          }
        >
          Block tool
        </button>
      </div>
      <p>Blocking a tool removes its grants for this workspace.</p>
      {!p.rules.length && (
        <small>No saved permissions in this workspace.</small>
      )}
      {p.rules.map((r) => (
        <div className={s.row} key={r.id}>
          <span className={s.fill}>
            {names[r.tool]} ·{" "}
            {r.principal === "*" ? "all workers" : r.principal} ·{" "}
            {r.kind === "deny" ? "blocked" : r.kind + " · " + r.scope}
            {r.expires && " · until " + new Date(r.expires).toLocaleString()}
          </span>
          <button
            className={s.danger}
            onClick={() =>
              run(window.relay.policyRevoke({ project: p.project, id: r.id }))
            }
          >
            {r.kind === "deny" ? "Unblock" : "Revoke"} {names[r.tool]}
          </button>
        </div>
      ))}
    </>
  );
}

export function Connections({ data, run }: Controls) {
  const connections = data.connections;
  if (!connections) return null;
  return (
    <details>
      <summary>
        Codex App Server ·{" "}
        {connections.installed.runtime
          ? "v" + connections.installed.runtime.version
          : "installation unavailable"}
      </summary>
      <p>
        Installed Codex uses an isolated, disposable profile for metadata. Your
        account stays private. Live turns and native tools are blocked.
      </p>
      {(exercises
        ? (["installed", "fixture"] as const)
        : (["installed"] as const)
      ).map((target) => {
        const c = connections[target];
        if (!c) return null;
        const name =
          exercises && target === "fixture" ? "fixture" : "installation";
        return (
          <section key={target}>
            <h3>
              {exercises && target === "fixture"
                ? "Local protocol fixture"
                : "Isolated installation"}
            </h3>
            {c.runtime && <code>{c.runtime.path}</code>}
            <p role="status">
              {c.status} · Authentication {c.authentication} ·{" "}
              {c.lastTest
                ? "Tested " + new Date(c.lastTest).toLocaleString()
                : "No test yet"}
            </p>
            <div className={s.row}>
              <button
                disabled={target === "installed" && !c.runtime}
                onClick={() => run(window.relay.agentProbe({ target }))}
              >
                Test {name}
              </button>
              {c.models.length > 0 && (
                <label>
                  {exercises && target === "fixture"
                    ? "Fixture model"
                    : "Installed model preference"}
                  <select
                    value={c.selected}
                    onChange={(e) =>
                      run(
                        window.relay.agentModel({
                          target,
                          model: e.target.value,
                        }),
                      )
                    }
                  >
                    {c.models.map((m) => (
                      <option key={m.model} value={m.model}>
                        {m.displayName} · {m.model}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {c.status === "blocked" && (
              <p>
                Probe blocked. Check runtime compatibility and Linux isolation
                support.
              </p>
            )}
            {c.status === "failed" && (
              <p>Connection failed. Retry the test before selecting a model.</p>
            )}
          </section>
        );
      })}
    </details>
  );
}
