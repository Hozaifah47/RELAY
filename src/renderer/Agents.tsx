import { exercises } from "../shared/build";
import { create } from "zustand";
import { useState } from "react";
import { edits, template, type SessionState } from "../shared/agent";
import { containsSecret } from "../shared/privacy";
import { lifetime, type Lifetime } from "../shared/permissions";
import { Connections, type Controls } from "./Permissions";
import { CliPanel } from "./CliPanel";
import { ModelPanel } from "./ModelPanel";
import { ProviderTasks } from "./ProviderTasks";
import type { Snapshot } from "../shared/protocol";
import s from "./style.module.css";
const sample = exercises ? "Test supervised note creation." : "";
type Fields = { instructions?: string; checks?: string; budget?: number };
export const usePrompt = create<{
  original: string;
  goal: string;
  fields: Fields;
  revise: (fields: Fields) => void;
  reset: (text?: string) => void;
  edit: (goal: string) => void;
}>((set) => ({
  original: sample,
  goal: sample,
  fields: {},
  revise: (fields) => set({ fields }),
  reset: (text = sample) => set({ original: text, goal: text, fields: {} }),
  edit: (goal) => set({ goal }),
}));
function FileReview({
  session,
  run,
}: {
  session: SessionState;
  run: Controls["run"];
}) {
  const pending = session.pending!;
  const [duration, choose] = useState<Lifetime>("once");
  return (
    <section className={s.review} aria-label="File approval">
      <h3>Create {pending.name}?</h3>
      <p>
        Solo requested a test note with relay_note. Only this new file will be
        created. No outbound data.
      </p>
      <code>
        {session.directory}/{pending.name}
      </code>
      <pre>{pending.text}</pre>
      <small>
        Request {pending.request} · {pending.hash.slice(0, 10)} · review by{" "}
        {new Date(pending.expires).toLocaleTimeString()}
      </small>
      <label>
        Permission duration
        <select
          value={duration}
          onChange={(e) => choose(lifetime.parse(e.target.value))}
        >
          <option value="once">Once</option>
          <option value="task">This task</option>
          <option value="hour">One hour</option>
          <option value="project">Until revoked in this workspace</option>
        </select>
      </label>
      {duration !== "once" && (
        <p>
          Autopilot can reuse this exact brief, model, filename and content in a
          fresh fixture directory{" "}
          {duration === "task"
            ? "during this task"
            : duration === "hour"
              ? "for one hour"
              : "until revoked"}
          .
        </p>
      )}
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
                  lifetime: allow ? duration : "once",
                }),
              )
            }
          >
            {allow ? "Approve file" : "Deny file"}
          </button>
        ))}
      </div>
    </section>
  );
}
function Editor({ data, run, active }: { active?: SessionState } & Controls) {
  const { original, goal, fields, reset, edit, revise } = usePrompt();
  const [revision, choose] = useState("");
  const previous = data.versions?.find((v) => v.revision === revision);
  const model =
    data.connections?.fixture?.selected === "fixture-compact"
      ? "fixture-compact"
      : "fixture";
  const defaults = template(original, goal);
  const options = {
    instructions: fields.instructions?.trim(),
    checks: fields.checks
      ?.split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
    budget: fields.budget,
  };
  const plan = template(original, goal, options);
  const secret = containsSecret(plan);
  const invalid =
    secret ||
    !original.trim() ||
    !goal.trim() ||
    !edits.safeParse(options).success;
  const draft = {
    original,
    goal,
    options,
    model,
    project: data.project,
  } as const;
  const comparison = previous?.brief;
  const changes = comparison
    ? Object.keys(plan).filter(
        (key) =>
          JSON.stringify(plan[key as keyof typeof plan]) !==
          JSON.stringify(comparison[key as keyof typeof comparison]),
      )
    : [];
  return (
    <>
      <label>
        Original request
        <textarea
          rows={1}
          value={original}
          readOnly={!!active}
          maxLength={2000}
          onChange={(e) => reset(e.target.value)}
        />
      </label>
      {plan.locked.length > 0 && (
        <p>Locked constraints · {plan.locked.join(" · ")}</p>
      )}
      <label>
        Improved goal · local template
        <textarea
          rows={1}
          value={goal}
          maxLength={2000}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <div className={s.row}>
        <span className={s.fill}>
          Changes ·{" "}
          {goal === original
            ? "Original wording retained"
            : "Edited goal. Original request retained."}
        </span>
        <button onClick={() => edit(original)}>Reset goal</button>
      </div>
      <details>
        <summary>
          Per-agent instructions and checks · {plan.owners.join(", ")}
        </summary>
        <label>
          Instructions for {plan.owners.join(" and ")}
          <textarea
            value={fields.instructions ?? defaults.instructions}
            maxLength={1000}
            onChange={(e) =>
              revise({ ...fields, instructions: e.target.value })
            }
          />
        </label>
        <button onClick={() => revise({ ...fields, instructions: undefined })}>
          Regenerate instructions
        </button>
        <label>
          Checks · one per line
          <textarea
            value={fields.checks ?? defaults.checks.join("\n")}
            maxLength={2000}
            onChange={(e) => revise({ ...fields, checks: e.target.value })}
          />
        </label>
        <button onClick={() => revise({ ...fields, checks: undefined })}>
          Regenerate checks
        </button>
        <label>
          Planned token budget
          <input
            type="number"
            min={100}
            max={2000}
            value={fields.budget ?? 2000}
            onChange={(e) =>
              revise({ ...fields, budget: Number(e.target.value) })
            }
          />
        </label>
      </details>
      <details>
        <summary>Solo prompt and context · no folder contents</summary>
        <pre>
          {secret
            ? "Sensitive content withheld"
            : JSON.stringify(plan, null, 2)}
        </pre>
      </details>
      {!!data.versions?.length && (
        <details>
          <summary>Compare saved briefs · {data.versions.length}</summary>
          <label>
            Saved revision
            <select value={revision} onChange={(e) => choose(e.target.value)}>
              <option value="">Choose a revision</option>
              {data.versions.map((v) => (
                <option key={v.revision} value={v.revision}>
                  {v.revision.slice(0, 8)} ·{" "}
                  {new Date(v.stamp).toLocaleString()} ·{" "}
                  {v.brief.goal.slice(0, 45)}
                </option>
              ))}
            </select>
          </label>
          {previous && comparison && (
            <>
              <p>
                Changed fields · {changes.join(", ") || "none"} · model{" "}
                {previous.model}
              </p>
              <pre>{JSON.stringify(comparison, null, 2)}</pre>
              {!active && (
                <button
                  onClick={() => {
                    reset(comparison.original);
                    edit(comparison.goal);
                    revise({
                      instructions: comparison.instructions,
                      checks: comparison.checks.join("\n"),
                      budget: comparison.budget,
                    });
                  }}
                >
                  Restore wording
                </button>
              )}
            </>
          )}
        </details>
      )}
      {invalid && (
        <p role="alert">
          {secret
            ? "Remove sensitive data to preview or save this brief."
            : "Enter a request, goal, instructions, 1–12 checks and a budget of 100–2,000."}
        </p>
      )}
      {active ? (
        <button
          disabled={invalid || active.status === "interrupting"}
          className={s.danger}
          onClick={() =>
            run(window.relay.agentCorrect({ id: active.id, goal, options }))
          }
        >
          Stop and save correction
        </button>
      ) : (
        <div className={s.row}>
          <button
            className={s.primary}
            disabled={
              invalid ||
              data.permissions?.mode === "Observe" ||
              data.agent?.status === "uncertain"
            }
            onClick={() => run(window.relay.agentStart(draft))}
          >
            Approve and run fixture
          </button>
          <button
            disabled={invalid}
            onClick={() => run(window.relay.agentSave(draft))}
          >
            Save revision
          </button>
          <small>
            {model} · {plan.budget} planned tokens
          </small>
        </div>
      )}
    </>
  );
}
export function Agents({
  data,
  run,
}: {
  data: Snapshot;
  run: (job: Promise<Snapshot>) => Promise<boolean>;
}) {
  const { reset, edit, revise } = usePrompt();
  const [correcting, correct] = useState("");
  const session = data.agent;
  const active =
    session &&
    ["starting", "running", "waiting", "interrupting"].includes(session.status);
  const pending = session?.pending;

  return (
    <div className={s.brief}>
      <h1>Agents</h1>
      <CliPanel data={data} run={run} />
      <ModelPanel key={data.project} data={data} run={run} />
      <ProviderTasks key={"provider-" + data.project} data={data} run={run} />
      <Connections data={data} run={run} />
      {exercises && (
        <>
          <h2>Local protocol exercise</h2>
          <p>
            This fixture proposes two sample files inside a new Relay test
            directory. It sends no data outside this computer and runs no model.
          </p>
          {session && (
            <section>
              <h3 aria-live="polite">
                Fixture · {session.status} · {session.model} ·{" "}
                {session.revision?.slice(0, 8)}
              </h3>
              <code>{session.directory}</code>
              <details>
                <summary>Submitted prompt</summary>
                <pre>{JSON.stringify(session.brief, null, 2)}</pre>
              </details>
              <pre>{session.log.join("\n")}</pre>
              <small>
                Fixture usage · {session.usage ?? "Unavailable"} tokens
              </small>
              {pending && (
                <FileReview key={pending.hash} session={session} run={run} />
              )}
              {session.status === "uncertain" && (
                <>
                  <p>
                    Check the file in the directory above. Closing this run
                    leaves the file untouched and records an unverified outcome.
                  </p>
                  <button
                    onClick={() =>
                      run(window.relay.agentReconcile({ id: session.id }))
                    }
                  >
                    Verify existing file
                  </button>
                  <button
                    className={s.danger}
                    onClick={() =>
                      run(
                        window.relay.agentReconcile({
                          id: session.id,
                          closeUnverified: true,
                        }),
                      )
                    }
                  >
                    Close as unverified
                  </button>
                </>
              )}
              {active && correcting !== session.id && (
                <button
                  onClick={() => {
                    const b = session.brief;
                    reset(b.original);
                    edit(b.goal);
                    revise({
                      instructions: b.instructions,
                      checks: b.checks.join("\n"),
                      budget: b.budget,
                    });
                    correct(session.id);
                  }}
                >
                  Correct brief
                </button>
              )}
              {active && (
                <button
                  disabled={session.status === "interrupting"}
                  className={s.danger}
                  onClick={() =>
                    run(window.relay.agentInterrupt({ id: session.id }))
                  }
                >
                  Interrupt turn
                </button>
              )}
              {session.status === "interrupted" &&
                session.thread &&
                session.identity && (
                  <button
                    className={s.primary}
                    onClick={() =>
                      run(window.relay.agentResume({ id: session.id }))
                    }
                  >
                    Restore checkpoint
                  </button>
                )}
            </section>
          )}
          {(!active || correcting === session?.id) && (
            <Editor
              data={data}
              run={run}
              active={active ? session : undefined}
            />
          )}
        </>
      )}
    </div>
  );
}
