import { create } from "zustand";
import { template } from "../shared/agent";
import type { Snapshot } from "../shared/protocol";
import s from "./style.module.css";
const sample = "Test supervised note creation.";
export const usePrompt = create<{
  original: string;
  goal: string;
  reset: (text?: string) => void;
  edit: (goal: string) => void;
}>((set) => ({
  original: sample,
  goal: sample,
  reset: (text = sample) => set({ original: text, goal: text }),
  edit: (goal) => set({ goal }),
}));
export function Agents({
  data,
  run,
}: {
  data: Snapshot;
  run: (job: Promise<Snapshot>) => Promise<boolean>;
}) {
  const { original, goal, reset, edit } = usePrompt();
  const session = data.agent;
  const active =
    session &&
    ["starting", "running", "waiting", "interrupting"].includes(session.status);
  const pending = session?.pending;

  return (
    <>
      <h1>Agents</h1>
      <h2>Codex App Server</h2>
      <p>{data.runtime || "No reviewed Codex installation detected."}</p>
      <p>
        Authentication unknown. Live access blocked until runtime isolation is
        verified.
      </p>
      <h2>Local protocol exercise</h2>
      <p>
        This fixture proposes two sample files inside a new Relay test
        directory. It sends no data outside this computer and runs no model.
      </p>
      {session && (
        <section>
          <h3>Fixture · {session.status}</h3>
          <code>{session.directory}</code>
          <details>
            <summary>Submitted prompt</summary>
            <pre>{JSON.stringify(session.brief, null, 2)}</pre>
          </details>
          <pre>{session.log.join("\n")}</pre>
          <small>Fixture usage · {session.usage ?? "Unavailable"} tokens</small>
          {pending && (
            <>
              <h3>Create {pending.name}?</h3>
              <pre>{pending.text}</pre>
              <small>
                Once · expires {new Date(pending.expires).toLocaleTimeString()}
              </small>
              <div className={s.row}>
                {[false, true].map((allow) => (
                  <button
                    key={String(allow)}
                    className={allow ? s.approve : s.danger}
                    onClick={() =>
                      run(
                        window.relay.agentDecide({
                          id: session.id,
                          digest: pending.hash,
                          allow,
                        }),
                      )
                    }
                  >
                    {allow ? "Approve file" : "Deny file"}
                  </button>
                ))}
              </div>
            </>
          )}
          {active && (
            <button
              disabled={
                session.status === "starting" ||
                session.status === "interrupting"
              }
              className={s.danger}
              onClick={() =>
                run(window.relay.agentInterrupt({ id: session.id }))
              }
            >
              Interrupt turn
            </button>
          )}
          {session.status === "interrupted" && session.thread && (
            <button
              className={s.primary}
              onClick={() => run(window.relay.agentResume({ id: session.id }))}
            >
              Restore checkpoint
            </button>
          )}
        </section>
      )}
      {!active && (
        <>
          <label>
            Original request
            <input
              value={original}
              maxLength={2000}
              onChange={(e) => reset(e.target.value)}
            />
          </label>
          <label>
            Improved goal · local template
            <input
              value={goal}
              maxLength={2000}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <p>
            Changes ·{" "}
            {goal === original
              ? "Original wording retained"
              : "Edited goal. Original request retained."}
          </p>
          <button onClick={() => edit(original)}>Reset goal</button>
          <details>
            <summary>Solo prompt and context · no folder contents</summary>
            <pre>
              {JSON.stringify(template(original.trim(), goal.trim()), null, 2)}
            </pre>
          </details>
          <button
            className={s.primary}
            disabled={!original.trim() || !goal.trim()}
            onClick={() => run(window.relay.agentStart({ original, goal }))}
          >
            Approve and run fixture
          </button>
        </>
      )}
    </>
  );
}
