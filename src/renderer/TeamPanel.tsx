import { useState } from "react";
import { ReactFlow, Background, Controls } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Snapshot } from "../shared/protocol";
import {
  contract,
  defaults,
  kinds,
  limits,
  note,
  order,
  plan,
  profile,
  routes,
  type Team,
  type Options,
  type Message,
} from "../shared/team";
import s from "./style.module.css";

type Run = (job: Promise<Snapshot>) => Promise<boolean>;
type Props = { t: Team; run: Run };
const api = window.relay;
const sample =
  "Summary | | Summarize the local test.\nChecks | | Verify the results.\nReport | Summary, Checks | Record the outcome.";
function Setup({ data, run }: { data: Snapshot; run: Run }) {
  const capped = !!data.resources?.singleWorker;
  const [mixed, mix] = useState(true),
    [single, one] = useState(false),
    [route, select] = useState<Options["route"]>("Auto"),
    [custom, edit] = useState(false),
    [goal, setGoal] = useState("Prepare a test report"),
    [lines, write] = useState(sample),
    [output, target] = useState(false),
    [budget, setBudget] = useState(defaults);
  const parsed = plan.safeParse({
    goal,
    projectOutput: output,
    tasks: lines
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => {
        const [id, after = "", ...text] = l.split("|");
        return {
          id: id.trim(),
          needs: after
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          text: text.join("|"),
        };
      }),
  });
  const valid = (!custom || parsed.success) && limits.safeParse(budget).success;
  const start = (hold: boolean) =>
    run(
      api.teamStart({
        project: data.project,
        mode: mixed ? "mixed" : "same",
        limit: single || capped ? 1 : 2,
        options: {
          route,
          limits: budget,
          plan: custom ? parsed.data : undefined,
          hold,
        },
      }),
    );
  return (
    <>
      <div className={s.row}>
        <label>
          Mission
          <select
            value={custom ? "notes" : "lyrics"}
            onChange={(e) => edit(e.target.value === "notes")}
          >
            <option value="lyrics">OrpheTune lyrics</option>
            <option value="notes">Text files</option>
          </select>
        </label>
        <label>
          Route
          <select
            value={route}
            onChange={(e) => select(routes.parse(e.target.value))}
          >
            {routes.options.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <button aria-pressed={mixed} onClick={() => mix(!mixed)}>
          {mixed ? "OpenCode + Antigravity" : "OpenCode only"}
        </button>
        <button
          disabled={capped}
          aria-pressed={capped || single}
          onClick={() => one(!single)}
        >
          {capped
            ? "One worker · Settings"
            : single
              ? "One active worker"
              : "Two active workers"}
        </button>
      </div>
      {custom && (
        <>
          <label>
            Team goal
            <input
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              maxLength={500}
            />
          </label>
          <label>
            Tasks · Name | prerequisites | exact file text
            <textarea
              rows={4}
              value={lines}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <small>
            Start each name with a capital letter. Separate prerequisites with
            commas. Each task adds their hashes to its own .txt file.
          </small>
          <label>
            Review destination
            <select
              value={output ? "project" : "copy"}
              onChange={(e) => target(e.target.value === "project")}
            >
              <option value="copy">Disposable copy</option>
              {data.project && <option value="project">Approved folder</option>}
            </select>
          </label>
          {output && <code>{data.root}</code>}
        </>
      )}
      <details>
        <summary>Run limits</summary>
        <div className={s.row}>
          {(Object.keys(defaults) as (keyof typeof defaults)[]).map((key) => (
            <label key={key}>
              {key}
              <input
                type="number"
                min={["retries", "repairs"].includes(key) ? 0 : 1}
                value={budget[key]}
                onChange={(e) =>
                  setBudget({ ...budget, [key]: Number(e.target.value) })
                }
              />
            </label>
          ))}
        </div>
        <small>
          Active seconds and fixture calls include retries. Tokens cover prompt
          and reserved reply using o200k_base.
        </small>
      </details>
      {!valid && (
        <p role="alert">
          Check run limits and task fields. Use up to 12 tasks and 500
          characters per entry. Keep credentials out.
        </p>
      )}
      <div className={s.row}>
        {!custom && (
          <button
            className={s.primary}
            disabled={!valid}
            onClick={() => start(false)}
          >
            Run team fixture
          </button>
        )}
        <button
          className={custom ? s.primary : undefined}
          disabled={!valid}
          onClick={() => start(true)}
        >
          Review team plan
        </button>
      </div>
    </>
  );
}
function Room({
  t,
  run,
  show,
}: {
  t: Team;
  run: Run;
  show: (file: string) => void;
}) {
  const [recipient, pick] = useState(""),
    [text, write] = useState(""),
    [kind, setKind] = useState<Message["kind"]>("message"),
    [file, link] = useState("");
  const pending = t.steps.filter(
    (a) =>
      profile.safeParse(a.owner).success &&
      ["queued", "ready", "paused"].includes(a.status),
  );
  const selected = pending.find((a) => a.id === recipient) ?? pending[0];
  const links = t.steps
    .filter((a) => a.status === "succeeded" && selected?.needs.includes(a.id))
    .flatMap((a) => a.writes);
  const artifact = links.includes(file) ? file : links[0];
  return (
    <>
      {selected && ["paused", "running"].includes(t.status) && (
        <>
          <div className={s.row}>
            <label>
              Recipient
              <select
                value={selected.id}
                onChange={(e) => pick(e.target.value)}
              >
                {pending.map((a) => (
                  <option key={a.id}>{a.id}</option>
                ))}
              </select>
            </label>
            <label>
              Message type
              <select
                value={kind}
                onChange={(e) => setKind(kinds.parse(e.target.value))}
              >
                {kinds.options.map((v) => (
                  <option disabled={v === "artifact" && !links.length} key={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {kind === "artifact" && (
              <label>
                Prerequisite file
                <select
                  value={artifact ?? ""}
                  onChange={(e) => link(e.target.value)}
                >
                  {links.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label>
            Message to @{selected.id}
            <input
              value={text}
              maxLength={500}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <button
            disabled={
              !note.safeParse(text).success ||
              (kind === "artifact" && !artifact)
            }
            onClick={async () => {
              if (
                await run(
                  api.teamPost({
                    id: t.id,
                    message: {
                      to: selected.id,
                      text,
                      kind,
                      artifact: kind === "artifact" ? artifact : undefined,
                    },
                  }),
                )
              )
                write("");
            }}
          >
            Queue message
          </button>
          <small>
            The fixture acknowledges messages on its next turn. It cannot answer
            questions or act on instructions.
          </small>
        </>
      )}
      {!t.messages.length && <p>No messages yet.</p>}
      {t.messages.map((m) => (
        <article key={m.id}>
          <b>
            {m.from} to {m.to}
          </b>
          <small>
            {m.kind} · {m.state} · {new Date(m.stamp).toLocaleTimeString()}
          </small>
          <p>{m.text}</p>
          {m.artifact && m.state !== "cancelled" && (
            <button onClick={() => show(m.artifact!)}>
              Inspect {m.artifact}
            </button>
          )}
        </article>
      ))}
    </>
  );
}
function Changes({
  t,
  run,
  file,
  pick,
}: Props & { file: string; pick: (f: string) => void }) {
  const files = Object.keys(t.patches);
  const name = files.includes(file) ? file : files[0];
  const effect = t.effects[name];
  const superseded = !t.plan && name === "display.cjs";
  const rollback = effect?.state === "applied";
  return (
    <>
      {!name ? (
        <p>No staged files.</p>
      ) : (
        <>
          <div className={s.row}>
            {files.map((f) => (
              <button key={f} aria-pressed={name === f} onClick={() => pick(f)}>
                {f}
              </button>
            ))}
          </div>
          <small>
            {effect?.state ?? "New file"} · {t.target}/{name}
          </small>
          <pre>
            {t.patches[name]
              .trimEnd()
              .split("\n")
              .map((line) => (rollback ? "- " : "+ ") + line)
              .join("\n")}
          </pre>
          {superseded ? (
            <p>
              Failed backward seek. Only the repaired version can be applied.
            </p>
          ) : (
            t.status === "succeeded" &&
            !t.testOnly &&
            t.identity &&
            !t.issue && (
              <>
                <small>
                  Owner review · local only ·{" "}
                  {t.expires
                    ? "expires " + new Date(t.expires).toLocaleTimeString()
                    : "refresh required"}
                </small>
                <div className={s.row}>
                  <button
                    className={rollback ? s.danger : s.primary}
                    disabled={!t.review}
                    onClick={() =>
                      run(
                        api.teamChange({
                          id: t.id,
                          file: name,
                          review: t.review!,
                          action: rollback ? "rollback" : "apply",
                        }),
                      )
                    }
                  >
                    {rollback ? "Roll back file" : "Apply file"}
                  </button>
                  <button onClick={() => run(api.teamReview({ id: t.id }))}>
                    Refresh review
                  </button>
                </div>
              </>
            )
          )}
        </>
      )}
      <details>
        <summary>Integration directory</summary>
        <code>{t.directory}/integration</code>
      </details>
    </>
  );
}
function Correction({
  t,
  run,
  task,
}: {
  t: Team;
  run: Run;
  task: NonNullable<Team["plan"]>["tasks"][number];
}) {
  const [text, write] = useState(task.text);
  return (
    <details>
      <summary>Correct {task.id}</summary>
      <label>
        Replacement text
        <textarea
          value={text}
          maxLength={500}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <button
        disabled={text === task.text || !note.safeParse(text).success}
        onClick={() => run(api.teamCorrect({ id: t.id, task: task.id, text }))}
      >
        Invalidate dependent work
      </button>
    </details>
  );
}
function positions(t: Team) {
  const depth = new Map<string, number>(),
    width = new Map<number, number>();
  for (const id of order(t.steps)) {
    const step = t.steps.find((a) => a.id === id)!;
    const level = 1 + Math.max(-1, ...step.needs.map((n) => depth.get(n)!));
    depth.set(id, level);
    width.set(level, (width.get(level) ?? 0) + 1);
  }
  const cursor = new Map<number, number>();
  return t.steps.map((step) => {
    const row = depth.get(step.id)!,
      col = cursor.get(row) ?? 0;
    cursor.set(row, col + 1);
    return { x: (col - (width.get(row)! - 1) / 2) * 270, y: row * 115 };
  });
}
function Results({ t, run, capped }: Props & { capped: boolean }) {
  const [tab, change] = useState(t.status === "paused" ? "Tasks" : "Team map"),
    [id, choose] = useState(""),
    [file, pick] = useState("");
  const active = ["running", "stopping"].includes(t.status);
  const selected = t.steps.find((a) => a.id === id) ?? t.steps[0];
  const coords = positions(t);
  return (
    <>
      <h1>{t.plan?.goal ?? "Offline lyrics · OrpheTune"}</h1>
      <div className={s.row}>
        <h2 aria-live="polite">
          Team {t.status === "stopping" ? "pause or stop requested" : t.status}
        </h2>
        <small>
          Local ACP fixtures · {t.route} · {capped ? 1 : t.limit} active maximum
        </small>
      </div>
      <small>
        {t.usage.calls}/{t.limits.calls} calls · {t.usage.tokens}/
        {t.limits.tokens} tokens reserved · {t.usage.repairs}/{t.limits.repairs}{" "}
        repairs · {Math.ceil(t.usage.elapsed / 1000)}/{t.limits.seconds} s
      </small>
      {t.issue && <p role="alert">{t.issue}</p>}
      <div className={s.row}>
        {t.status === "paused" && (
          <>
            <button
              className={s.primary}
              onClick={() => run(api.teamResume({ id: t.id }))}
            >
              Run remaining tasks
            </button>
            {profile.options.map((owner) => (
              <button
                key={owner}
                onClick={() => run(api.teamResume({ id: t.id, owner }))}
              >
                Resume with {owner}
              </button>
            ))}
          </>
        )}
        {active && (
          <button onClick={() => run(api.teamStop({ id: t.id }))}>
            Pause at checkpoint
          </button>
        )}
        {(active || t.status === "paused") && (
          <button
            className={s.danger}
            onClick={() => run(api.teamCancel({ id: t.id }))}
          >
            Cancel team
          </button>
        )}
        {t.testOnly ? (
          <small>Testing only · apply disabled</small>
        ) : (
          !Object.keys(t.effects).length &&
          t.status !== "cancelled" &&
          t.status !== "failed" && (
            <button onClick={() => run(api.teamTestOnly({ id: t.id }))}>
              {t.status === "succeeded"
                ? "Disable apply"
                : "Stop after testing"}
            </button>
          )
        )}
      </div>
      <div className={s.row}>
        {["Team map", "Tasks", "Room", "Changes"].map((key) => (
          <button
            key={key}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => change(key)}
          >
            {key}
          </button>
        ))}
      </div>
      {tab === "Team map" && (
        <>
          <div style={{ height: 365, background: "#131311" }}>
            <ReactFlow
              colorMode="dark"
              fitView
              nodesDraggable={false}
              nodesConnectable={false}
              onNodeClick={(_, node) => choose(node.id)}
              nodes={t.steps.map((step, i) => ({
                id: step.id,
                position: coords[i],
                data: {
                  label: step.id + " · " + step.owner + " · " + step.status,
                },
                style: {
                  width: 230,
                  background: step.id === selected.id ? "#472d21" : "#191816",
                  color: "#f2e9d8",
                  borderColor: step.id === selected.id ? "#e88b66" : "#897c69",
                  fontSize: 15,
                },
              }))}
              edges={t.steps.flatMap((a) =>
                a.needs.map((n) => ({
                  id: n + ":" + a.id,
                  source: n,
                  target: a.id,
                })),
              )}
            >
              <Background />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <section>
            <h2>
              {selected.id} · {selected.status}
            </h2>
            <p>
              {t.plan
                ? (t.plan.tasks.find((a) => a.id === selected.id)?.text ??
                  t.plan.goal)
                : contract}
            </p>
            <code>{selected.evidence}</code>
          </section>
        </>
      )}
      {tab === "Tasks" &&
        t.steps.map((step) => {
          const task = t.plan?.tasks.find((a) => a.id === step.id);
          return (
            <article key={step.id}>
              <b>
                {step.id} · {step.status}
              </b>
              <small>
                {step.owner} ·{" "}
                {step.needs.length
                  ? "After " + step.needs.join(", ")
                  : "First step"}{" "}
                · {step.attempts ?? 0} attempts {step.capabilities?.join(", ")}
              </small>
              {task && <p>{task.text}</p>}
              <code>{step.evidence}</code>
              {step.failures?.map((reason, i) => (
                <p key={i}>{reason}</p>
              ))}
              {task &&
                !active &&
                t.status !== "cancelled" &&
                !Object.keys(t.effects).length && (
                  <Correction t={t} task={task} run={run} />
                )}
            </article>
          );
        })}
      {tab === "Room" && (
        <Room
          t={t}
          run={run}
          show={(f) => {
            pick(f);
            change("Changes");
          }}
        />
      )}
      {tab === "Changes" && <Changes t={t} run={run} file={file} pick={pick} />}
    </>
  );
}
export function TeamPanel({ data, run }: { data: Snapshot; run: Run }) {
  const t = data.team;
  return (
    <>
      {!t && (
        <>
          <h1>Team</h1>
          <p>
            Local ACP fixtures · No provider account or network. OrpheTune tests
            offline lyrics and layout. Text missions assemble your own files for
            review.
          </p>
        </>
      )}
      {t ? (
        <>
          <Results
            key={t.id}
            t={t}
            run={run}
            capped={!!data.resources?.singleWorker}
          />
          {!["running", "stopping"].includes(t.status) &&
            data.teamHistory?.some((a) => a.id !== t.id) && (
              <details>
                <summary>Previous teams</summary>
                {data.teamHistory
                  .filter((a) => a.id !== t.id)
                  .map((a) => (
                    <button
                      key={a.id}
                      onClick={() => run(api.teamOpen({ id: a.id }))}
                    >
                      {a.goal} · {new Date(a.stamp).toLocaleString()}
                    </button>
                  ))}
              </details>
            )}
          {!["running", "stopping"].includes(t.status) && (
            <details key={t.id + "-new"}>
              <summary>New team mission</summary>
              <Setup data={data} run={run} />
            </details>
          )}
        </>
      ) : (
        <Setup data={data} run={run} />
      )}
    </>
  );
}
