import type { Controls } from "./Permissions";
import s from "./style.module.css";

export function CliPanel({ data, run }: Controls) {
  if (!data.cli) return null;
  const active = data.cli.filter(
    (c) => c.status === "starting" || c.status === "ready",
  );
  return (
    <details>
      <summary>Installed CLI sessions · {active.length} open</summary>
      <p>
        Start a new session in a temporary workspace. Each CLI has a private
        home and no external network. Empty sessions close after 10 minutes.
      </p>
      <p>
        These sessions stay separate from your terminals. For a text task, check
        the CLI’s local models and choose one in Team. Each task opens a fresh
        session without account access or native tools.
      </p>
      {data.cli.map((c) => {
        const codex = c.name === "codex",
          name = codex ? "Codex" : "OpenCode";
        const model = codex ? data.connections?.installed.selected : undefined;
        return (
          <section key={c.name}>
            <div className={s.row}>
              <b className={s.fill}>
                {name} {c.version} · {codex ? "App Server" : "ACP"}
              </b>
              {active.includes(c) && c.run ? (
                <button
                  className={s.danger}
                  onClick={() =>
                    run(window.relay.agentCliStop({ run: c.run! }))
                  }
                >
                  Stop {name}
                </button>
              ) : (
                <button
                  disabled={!c.version || data.permissions?.mode === "Observe"}
                  onClick={() =>
                    run(
                      window.relay.agentCliStart({
                        name: c.name,
                        project: data.project,
                        model,
                      }),
                    )
                  }
                >
                  Launch {name}
                </button>
              )}
            </div>
            <small role="status">
              {c.status === "absent"
                ? "Supported installation missing from PATH"
                : c.status}
              {c.model ? " · " + c.model : ""}
            </small>
            {c.session && <code>{c.session}</code>}
            {c.status === "blocked" && (
              <p>
                Session failed to open. Check the installed version and
                Bubblewrap support.
              </p>
            )}
          </section>
        );
      })}
    </details>
  );
}
