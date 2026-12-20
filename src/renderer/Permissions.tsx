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
  relay_note: "Fixture files",
  digest: "Digest exports",
  launch: "Calculator",
  research: "Browser reads",
  document: "Selected documents",
  script: "Reviewed scripts",
  compare: "Note comparison",
  context: "Context delivery",
  team: "Team fixture",
  codex: "Codex and its fixture",
  opencode: "OpenCode CLI",
  model: "Model gateway",
};
const descriptions = {
  Observe:
    "Read approved sources and test connections. Writes, launches and agent runs are blocked.",
  Supervised: "Review each new file. Saved fixture permissions stay inactive.",
  Autopilot:
    "Reuse exact fixture grants. Context delivery and digest exports still need fresh approval.",
};
export function Permissions({ data, run }: Controls) {
  const p = data.permissions;
  const [tool, select] = useState<Tool>("relay_note");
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
          {tools.options.map((t) => (
            <option value={t} key={t}>
              {names[t]}
            </option>
          ))}
        </select>
        <button
          className={s.danger}
          disabled={p.rules.some(
            (r) => r.kind === "deny" && r.tool === tool && r.principal === "*",
          )}
          onClick={() =>
            run(window.relay.policyBlock({ project: p.project, tool }))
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
      {(["installed", "fixture"] as const).map((target) => {
        const c = connections[target],
          name = target === "fixture" ? "fixture" : "installation";
        return (
          <section key={target}>
            <h3>
              {target === "fixture"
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
                  {target === "fixture"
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
