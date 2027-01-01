import { teamReceiptGraph } from "../shared/orchestration-graph";
import { OrchestratorPanel } from "./OrchestratorPanel";
import {
  executionPreference,
  type ExecutionPreference,
} from "../shared/orchestrator";
import { missionReviews } from "./missionItems";
import { MissionRecovery, MissionTranscript } from "./MissionChat";
import { useLayoutEffect, useRef, useState } from "react";
import { checkLines } from "../shared/source-check";
import { SourceChecks, parseCheck, type CheckForm } from "./SourceChecks";
import {
  roles,
  codexBase,
  codexInstructions,
  deliveryNote,
  isActiveWorkspace,
  teamPartners,
  missionChatModel,
  localCli,
  planningModels,
  planningPrompt,
  teamLimits,
  canSend,
  catalogRestriction,
  contextSavingsLabel,
  routeLabel,
  type Catalog,
  type Coordination,
  type MissionChat,
  type TaskDraft,
  type Task,
} from "../shared/delegation";
import type { Controls } from "./Permissions";
import s from "./style.module.css";

const status = (c: Catalog) =>
  c.status === "ready" && !c.models.length
    ? "no models available"
    : c.status === "ready" && !canSend(c)
      ? planningModels([c]).length
        ? "planning only"
        : "catalog only"
      : c.status;

function DiffBlock({
  text,
  className,
  label,
}: {
  text: string;
  className?: string;
  label?: string;
}) {
  return (
    <pre
      className={className ? `${s.diffBlock} ${className}` : s.diffBlock}
      tabIndex={label ? 0 : undefined}
      aria-label={label}
    >
      {text.split("\n").map((line, i) => {
        const cls = line.startsWith("@@")
          ? `${s.diffLine} ${s.diffHunk}`
          : line.startsWith("+") && !line.startsWith("+++")
            ? `${s.diffLine} ${s.diffAdd}`
            : line.startsWith("-") && !line.startsWith("---")
              ? `${s.diffLine} ${s.diffRem}`
              : s.diffLine;
        return (
          <span key={i} className={cls}>
            {line || " "}
          </span>
        );
      })}
    </pre>
  );
}

function WirePreview({ wire }: { wire: string }) {
  let parsed: Record<string, unknown> | null = null;
  try {
    const value: unknown = JSON.parse(wire);
    if (value && typeof value === "object" && !Array.isArray(value))
      parsed = value as Record<string, unknown>;
  } catch {
    parsed = null;
  }
  const entries = parsed
    ? Object.entries(parsed).filter(([, v]) => v !== undefined)
    : [];
  if (!parsed || entries.length === 0) return <pre>{wire}</pre>;
  const format = (v: unknown) =>
    Array.isArray(v)
      ? v.length
        ? v
            .map((item) =>
              typeof item === "string" ? item : JSON.stringify(item),
            )
            .join(", ")
        : "None"
      : typeof v === "string"
        ? v
        : JSON.stringify(v);
  return (
    <>
      <table className={s.wireSummary}>
        <tbody>
          {entries.map(([key, value]) => (
            <tr key={key}>
              <td>{key}</td>
              <td>{format(value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className={s.wireDetails} open>
        <summary>Raw request</summary>
        <pre>{wire}</pre>
      </details>
    </>
  );
}

function teamSummary(
  team: Pick<Coordination, "calls" | "verdict" | "repairs">,
) {
  const count = team.calls.length;
  return `Team · ${count} ${count === 1 ? "call" : "calls"} · ${team.repairs} ${team.repairs === 1 ? "repair" : "repairs"} · Review ${team.verdict}`;
}
function LocalTeam({
  task,
  data,
  run,
  disabled,
}: Controls & { task: Task; disabled: boolean }) {
  const [choice, choose] = useState("");
  const [head, setHead] = useState("");
  const [manual, setManual] = useState(false);
  const [preference, setPreference] = useState<ExecutionPreference>("balanced");
  const team = task.coordination;
  if (team) {
    const current = team.calls.filter((c) => c.status === "running");
    return (
      <>
        <p role="status" className={s.teamStatus}>
          {teamSummary(team)}
          {current
            .map(
              (c) =>
                " · " +
                c.stage +
                " on " +
                c.model.provider +
                " / " +
                c.model.id,
            )
            .join("")}
        </p>
        <OrchestratorPanel task={task} data={data} run={run} />
        {team.steps.map((step) => (
          <details className={s.assignment} key={step.id}>
            <summary>
              {step.id} · {step.model.provider} / {step.model.id}{" "}
              <span>{step.status}</span>
            </summary>
            <p>{step.text}</p>
            {step.needs.length > 0 && (
              <small>Depends on {step.needs.join(", ")}</small>
            )}
            {step.result && <pre>{step.result}</pre>}
          </details>
        ))}
        {team.feedback && (
          <p className={s.feedback}>Review · {team.feedback}</p>
        )}
      </>
    );
  }
  if (task.status !== "preview") return null;
  const choices = teamPartners(task, data.delegation!.catalogs);
  if (!choices.length) return null;
  if (data.permissions?.mode !== "Autopilot")
    return (
      <p>
        For automatic planning and peer review, choose Autopilot in Settings
        before preparing a local task.
      </p>
    );
  const key = (m: Task["model"]) => JSON.stringify([m.provider, m.id]);
  const selected = choice ? choices.find((m) => key(m) === choice) : choices[0];
  const threaded = task.model.provider.startsWith("T3:");
  const planners = threaded ? [] : planningModels(data.delegation!.catalogs);
  const planner = planners.find((m) => key(m) === head);
  return (
    <details open={task.teamOnly}>
      <summary>Coordinate a team</summary>
      <label className={s.editPartner}>
        Team lead
        <select value={head} onChange={(e) => setHead(e.target.value)}>
          <option value="">
            {threaded ? "T3" : "Local"} · {task.model.provider} /{" "}
            {task.model.id}
          </option>
          {planners.map((m) => (
            <option key={key(m)} value={key(m)}>
              External · {m.provider} / {m.id}
            </option>
          ))}
        </select>
      </label>
      {planner && task.wire && (
        <>
          <p>
            One external planning call uses the goal below. The source, memory,
            private checks and worker replies stay with RELAY and the local
            workers.
          </p>
          <pre>{planningPrompt(task.wire)}</pre>
        </>
      )}
      <p>
        Coder · {task.model.provider} / {task.model.id}. The coder combines and
        revises the draft.{" "}
        {data.resources?.singleWorker
          ? "RELAY picks a model for each assignment and runs one at a time."
          : "RELAY can run two assignments in parallel. The next ready task goes to an available model."}
      </p>
      <label className={s.editPartner}>
        Reviewer
        <select value={choice} onChange={(e) => choose(e.target.value)}>
          <option value="">
            Automatic · {choices[0].provider} / {choices[0].id}
          </option>
          {choices.map((m) => (
            <option key={key(m)} value={key(m)}>
              {m.provider} / {m.id}
            </option>
          ))}
        </select>
      </label>
      <div className={s.row}>
        <label>
          Assignment mode
          <select
            value={manual ? "manual" : "automatic"}
            onChange={(e) => setManual(e.target.value === "manual")}
          >
            <option value="automatic">Automatic</option>
            <option value="manual">Manual · review plan first</option>
          </select>
        </label>
        <label>
          Worker selection
          <select
            value={preference}
            onChange={(e) =>
              setPreference(executionPreference.parse(e.target.value))
            }
          >
            <option value="balanced">Balanced</option>
            <option value="fastest">Fastest</option>
            <option value="quality">Highest quality</option>
            <option value="min-resource">Minimum resources · one worker</option>
            <option value="max-parallel">Maximum safe parallelism</option>
          </select>
        </label>
      </div>
      {selected && selected.id === task.model.id && (
        <p>The same model works in separate sessions.</p>
      )}
      <p>
        {threaded
          ? "Each call opens a separate scratch thread on the selected account. No project files are mounted."
          : "If a worker is unavailable before replying, RELAY can switch one assignment to the other local model."}{" "}
        Up to {teamLimits.calls} calls and {teamLimits.repairs} repairs. Stop
        task ends the run. Saving changes needs a separate review.
      </p>
      <button
        disabled={disabled || !selected || (!!head && !planner)}
        onClick={() =>
          selected &&
          run(
            window.relay.agentDispatch({
              project: data.project,
              id: task.id,
              digest: task.digest,
              scheduling: {
                manual,
                preference,
                limit: data.resources?.singleWorker ? 1 : 2,
              },
              partner: { provider: selected.provider, id: selected.id },
              planner: planner && {
                provider: planner.provider,
                id: planner.id,
              },
            }),
          )
        }
      >
        {threaded
          ? "Review T3 team"
          : planner
            ? "Review team run"
            : "Run local team"}
      </button>
    </details>
  );
}
function EditAction({
  task,
  tasks,
  project,
  run,
}: {
  task: Task;
  tasks: Task[];
  project: string;
  run: Controls["run"];
}) {
  const [selected, select] = useState("");
  const edit = task.edit;
  if (!edit?.digest || (edit.state !== "checked" && edit.state !== "applied"))
    return null;
  const others =
    edit.state === "checked"
      ? tasks.filter(
          (item) =>
            item.project === project &&
            item.status === "completed" &&
            !item.turn &&
            item.edit?.state === "checked" &&
            item.edit.digest &&
            item.edit.path !== edit.path,
        )
      : [];
  const other = others.find((item) => item.id === selected);
  const review =
    other && edit.gitReview?.partner === other.id ? edit.gitReview : undefined;
  const workspaceActive =
    isActiveWorkspace(edit.workspace?.state) ||
    isActiveWorkspace(other?.edit?.workspace?.state);
  return (
    <>
      {others.length > 0 && (
        <label className={s.editPartner}>
          Review with
          <select
            value={other?.id ?? ""}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">This file only</option>
            {others.map((item) => (
              <option key={item.id} value={item.id}>
                {item.edit!.path} · {item.model.provider} ·{" "}
                {item.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        className={edit.state === "checked" ? s.primary : undefined}
        onClick={() =>
          run(
            window.relay.agentPublish({
              project,
              id: task.id,
              digest: edit.digest!,
              withEdit: other && { id: other.id, digest: other.edit!.digest! },
            }),
          )
        }
      >
        {other
          ? "Review both edits"
          : edit.state === "checked"
            ? "Review edit"
            : "Review undo"}
      </button>
      {other && (
        <>
          {review && (
            <p role="status">
              Local branch · {review.ownerRef.slice(11)} ·{" "}
              {review.baseCommit.slice(0, 12)}
              <br />
              Undo restores files individually and keeps the commit.
            </p>
          )}
          {review?.combined && (
            <section aria-label="Combined branch review">
              <h3>Both checked drafts verified</h3>
              {review.combined.heads.map((h, i) => (
                <details key={h.branch}>
                  <summary>
                    {i === 0 ? edit.path : other.edit!.path} ·{" "}
                    {h.head.slice(0, 12)}
                  </summary>
                  <p>
                    {h.branch}
                    <br />
                    {h.head}
                  </p>
                </details>
              ))}
              <DiffBlock
                text={review.combined.diff}
                className={s.workspaceDiff}
                label="Combined Git diff"
              />
              <small>
                Merge keeps both task commits. File-only apply leaves the
                branches for recovery.
              </small>
            </section>
          )}
          {!review?.combined && workspaceActive ? (
            <p role="status">
              Workspace review is active. Use the paired card to merge or apply
              files only.
            </p>
          ) : (
            <button
              onClick={() =>
                run(
                  window.relay.agentPublish({
                    project,
                    id: task.id,
                    digest: edit.digest!,
                    withEdit: { id: other.id, digest: other.edit!.digest! },
                    git: review?.digest ?? "prepare",
                  }),
                )
              }
            >
              {review?.combined
                ? "Review branch merge"
                : review
                  ? "Review local commit"
                  : "Prepare Git review"}
            </button>
          )}
          {review &&
            !review.combined &&
            !edit.workspace &&
            !other.edit?.workspace && (
              <button
                onClick={() =>
                  run(
                    window.relay.agentPublish({
                      project,
                      id: task.id,
                      digest: edit.digest!,
                      withEdit: { id: other.id, digest: other.edit!.digest! },
                      git: "branches",
                    }),
                  )
                }
              >
                Validate in separate branches
              </button>
            )}
          {review && !review.combined && !workspaceActive && (
            <button
              onClick={() =>
                run(
                  window.relay.agentPublish({
                    project,
                    id: task.id,
                    digest: edit.digest!,
                    withEdit: { id: other.id, digest: other.edit!.digest! },
                    git: "prepare",
                  }),
                )
              }
            >
              Refresh Git review
            </button>
          )}
        </>
      )}
    </>
  );
}

const milestones = new Set([
  "Ready for review.",
  "Approved. Starting agent.",
  "Dispatch started.",
  "Completed.",
]);
function RunLog({ task }: { task: Task }) {
  const messages = task.log.filter((line) => !milestones.has(line));
  return (
    <>
      {messages.length > 0 && (
        <p className={s.runLog} role="status">
          {messages.join(" ")}
        </p>
      )}
      {task.status !== "preview" && task.log.length > messages.length && (
        <details className={s.milestones}>
          <summary>Run history</summary>
          <p>{task.log.filter((line) => milestones.has(line)).join(" ")}</p>
        </details>
      )}
    </>
  );
}

function Handoff({ task, data, run }: Controls & { task: Task }) {
  const [summary, setSummary] = useState(task.output);
  const [model, setModel] = useState("");
  const project = data.project;
  if (!project || task.project !== project || !task.inspection) return null;
  const codex = data.delegation?.catalogs.find(
    (c) => c.provider === "Codex" && localCli(c, "codex"),
  );
  return (
    <details className={s.transfer}>
      <summary>Hand off to Codex</summary>
      <div className={s.transferForm}>
        <div>
          <label>
            Handoff summary
            <textarea
              rows={5}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </label>
          <small>
            {summary.trim().length} / 1600 characters · Remove anything private.
          </small>
        </div>
        <div>
          <small>Path only</small>
          <code>{task.inspection}</code>
          <small>
            Codex sees the summary and path. Check any suggested code against
            the file.
          </small>
          <label>
            Codex model
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="">
                {codex ? "Choose a local model" : "Check Codex models first"}
              </option>
              {codex?.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id}
                </option>
              ))}
            </select>
          </label>
          <button
            className={s.primary}
            disabled={
              data.gateway?.localOnly !== false ||
              !codex?.models.some((m) => m.id === model) ||
              !summary.trim() ||
              summary.trim().length > 1600
            }
            onClick={() =>
              run(
                window.relay.agentPreview({
                  project,
                  role: "auto",
                  goal: summary,
                  handoffFrom: task.id,
                  preferred: { provider: "Codex", id: model },
                }),
              )
            }
          >
            Preview handoff
          </button>
        </div>
      </div>
    </details>
  );
}

export function ProviderTasks({
  data,
  run,
  draft,
  mission,
  open = false,
}: Controls & {
  open?: boolean;
  mission?: {
    chat: MissionChat;
    reviewId?: string;
    text: string;
    button: React.RefObject<HTMLButtonElement | null>;
    restore: (request: string) => void;
    previewed: () => void;
    back: () => void;
    forget: () => void;
    gateway: () => void;
  };
  draft?: {
    text: string;
    edit: (value: string) => void;
    discard: () => void;
    preview: (job: Parameters<Controls["run"]>[0]) => Promise<void>;
  };
}) {
  const [checking, check] = useState<string>();
  const [inputGoal, write] = useState("");
  const goal = mission?.text ?? draft?.text ?? inputGoal;
  const editor = useRef<HTMLTextAreaElement>(null);
  const [role, chooseRole] = useState<TaskDraft["role"]>("auto");
  const [choice, choose] = useState("");
  const [backup, chooseBackup] = useState("");
  const [output, setOutput] = useState<TaskDraft["file"]>();
  const [form, setForm] = useState<CheckForm>();
  const checkPlan = form && parseCheck(form);
  const [document, select] = useState("");
  const [ids, edit] = useState("");
  const state = data.delegation;
  const [expanded, expand] = useState(
    () => open || !!state?.tasks.some((t) => !t.turn && t.status === "preview"),
  );
  const latest = state?.tasks.findLast(
    (t) => !t.turn && (!mission || mission.chat.id === t.missionId),
  );
  const review = useRef<HTMLElement>(null);
  const pendingReviews = mission
    ? missionReviews(mission.chat, state?.tasks ?? [])
    : [];
  const requestedReview = useRef(mission?.reviewId);
  function jumpToReview(id: string) {
    const heading = window.document.getElementById("mission-review-" + id);
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }
  const preview = latest?.status === "preview" ? latest.id : undefined;
  const fromChat = !!draft;
  const hasModels = !!state?.catalogs.some((c) => c.models.length > 0);
  useLayoutEffect(() => {
    if (requestedReview.current) {
      jumpToReview(requestedReview.current);
      requestedReview.current = undefined;
    } else if (fromChat && expanded) {
      editor.current?.focus({ preventScroll: true });
      editor.current?.parentElement?.scrollIntoView({ block: "nearest" });
    } else if (preview && expanded && review.current) {
      review.current.focus({ preventScroll: true });
      review.current.scrollIntoView({ block: "start" });
    }
  }, [preview, expanded, fromChat, hasModels]);
  if (!state?.catalogs.length) return null;
  const api = window.relay;
  const { project } = data;
  const models = state.catalogs.flatMap((c) =>
    mission && !canSend(c) && !missionChatModel(c) ? [] : c.models,
  );
  const graph = data.graphs?.find((g) => g.documentId === document);
  const selected = ids
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  const active = state.tasks.some((t) => t.status === "running");
  const local = data.gateway?.localOnly !== false;
  const preferred = models.find(
    (m) => JSON.stringify([m.provider, m.id]) === choice,
  );
  const backupModel = models.find(
    (m) => JSON.stringify([m.provider, m.id]) === backup,
  );
  const backupChoices = preferred
    ? models.filter(
        (m) =>
          !(m.provider === preferred.provider && m.id === preferred.id) &&
          !(mission && m.provider === "Antigravity") &&
          !state.catalogs.some(
            (c) => c.provider === m.provider && (c.cliAccount || c.cliApi),
          ),
      )
    : [];
  const inspectable =
    project &&
    preferred?.provider === "OpenCode" &&
    state.catalogs.some(
      (c) => c.provider === preferred.provider && localCli(c, "opencode"),
    );
  const strictMission = !!mission && preferred?.provider === "Antigravity";
  const account =
    strictMission ||
    state.catalogs.some(
      (c) => c.cliAccount && c.provider === preferred?.provider,
    );
  const tasks = state.tasks
    .filter((t) => !t.turn && (!mission || mission.chat.id === t.missionId))
    .reverse();
  function reviewHeading(id: string) {
    const index = pendingReviews.findIndex((item) => item.id === id);
    if (index === -1) return null;
    const next = pendingReviews[(index + 1) % pendingReviews.length];
    return (
      <div className={s.row}>
        <h4
          id={"mission-review-" + id}
          tabIndex={-1}
          className={s.reviewHeading}
        >
          {pendingReviews[index].kind} awaiting review
        </h4>
        {pendingReviews.length > 1 && (
          <button onClick={() => jumpToReview(next.id)}>
            Next review · {index + 1}/{pendingReviews.length}
          </button>
        )}
      </div>
    );
  }
  const renderTask = (t: Task) => (
    <section
      key={t.id}
      ref={t === latest ? review : undefined}
      tabIndex={-1}
      aria-labelledby={"task-" + t.id}
      className={s.taskRun}
      data-state={t.status}
    >
      {t.status === "preview" && reviewHeading(t.id)}
      <h3 id={"task-" + t.id}>
        {state.catalogs.some((c) => c.provider === t.model.provider && c.cli)
          ? t.model.provider + " · "
          : ""}
        {t.model.id} ·{" "}
        {t.edit?.state === "checked"
          ? "edit ready"
          : t.status === "completed" && t.file?.state === "staged"
            ? "draft ready"
            : t.status}
      </h3>
      <small>
        {t.id.slice(0, 8)} · {t.role}
        {t.routeReason && " · " + routeLabel(t.routeReason)} ·{" "}
        {t.coordination
          ? t.coordination.calls.reduce((sum, c) => sum + c.input, 0)
          : t.estimate}{" "}
        estimated input tokens
        {t.tokens !== undefined && " · reported total " + t.tokens}
      </small>
      {t.contextSavings && (
        <small>{contextSavingsLabel(t.contextSavings)}</small>
      )}
      {t.threadId && (
        <small>
          T3 thread · {t.threadId} · Run {t.runId} · Review provider requests in
          T3 Code
        </small>
      )}
      <RunLog task={t} />
      {t.status === "completed" && t.file && reviewHeading(t.id)}
      {t.file && (
        <p>
          {t.file.state === "created"
            ? "Saved"
            : t.file.state === "uncertain"
              ? "Check the destination before retrying"
              : t.status === "failed" || t.status === "cancelled"
                ? "No file created"
                : t.file.mode === "automatic"
                  ? "Create once on approval"
                  : "Review before saving"}
          {" · "}
          {data.root}/{t.file.name}
        </p>
      )}
      {t.wire &&
        state.catalogs
          .filter((c) => c.cliApi && c.provider === t.model.provider)
          .map((c) => (
            <p key={c.provider}>
              External request to {c.endpoint} using the configured API key. The
              service may charge for use.
            </p>
          ))}
      {t.retryGoal && (
        <p>
          Model gateway offers a public chat fallback for the last failed text
          task. Clear any current gateway request to use it.
        </p>
      )}
      {t.wire &&
        state.catalogs.some(
          (c) => c.cliAccount && c.provider === t.model.provider,
        ) && (
          <p>
            OpenAI · Dedicated ChatGPT login · Uses account quota. {codexBase}{" "}
            {codexInstructions}
          </p>
        )}
      {t.inspection && <p>Read-only inspection · {t.inspection}</p>}
      {t.handoff && (
        <p>
          OpenCode → Codex ·{" "}
          {t.status === "completed"
            ? "Open F3 Memory → Agent handoffs to see exactly what was sent."
            : "Summary and relative path only"}
        </p>
      )}
      {t.wire && (
        <>
          {(!mission || t.handoff || t.status !== "preview") && (
            <small className={s.requestLabel}>
              {t.handoff ? "Exact handoff request" : "Request preview"}
            </small>
          )}
          <WirePreview wire={t.wire} />
        </>
      )}
      <LocalTeam
        task={t}
        data={data}
        run={run}
        disabled={local || !!checking || active}
      />
      {t.status === "completed" && !t.file && reviewHeading(t.id)}
      {t.edit && (
        <>
          <p>
            {t.edit.state === "uncertain"
              ? "Inspect the file and any .relay-edit- directory"
              : "Selected source"}{" "}
            · {t.edit.path}
          </p>
          {t.edit.check && (
            <>
              <h3>
                {t.edit.results
                  ? "Draft results · QuickJS"
                  : "Local cases · QuickJS"}
              </h3>
              <pre>{checkLines(t.edit.check, t.edit.results)}</pre>
              {!t.edit.results && (
                <small>
                  {t.status === "preview"
                    ? "Send approval also runs these cases locally on the returned draft."
                    : t.status === "running"
                      ? "Waiting for results."
                      : "No results recorded."}
                </small>
              )}
            </>
          )}
          {t.edit.diff && (
            <>
              <h3>
                {t.edit.state === "applied"
                  ? "Undo preview"
                  : "Proposed changes"}
              </h3>
              <DiffBlock text={t.edit.diff} />
              <small>
                {t.edit.state === "applied"
                  ? "Undo requires an unchanged file and the original snapshot. Closing RELAY or dismissing this task clears the snapshot."
                  : t.edit.state === "rejected"
                    ? "The original file is unchanged."
                    : t.edit.check
                      ? "Review the diff. These cases cover only the listed inputs."
                      : "Review every change. The syntax check does not test behavior."}
              </small>
            </>
          )}
        </>
      )}
      {t.output && (!t.edit || t.status === "running") && <pre>{t.output}</pre>}
      {t.inspection && t.status === "completed" && (
        <Handoff task={t} data={data} run={run} />
      )}
      <div className={s.row}>
        {project && t.edit && (
          <EditAction
            task={t}
            tasks={state.tasks}
            project={project}
            run={run}
          />
        )}
        {project &&
          t.status === "completed" &&
          t.file?.state === "staged" &&
          t.file.mode === "review" && (
            <button
              className={s.primary}
              onClick={() =>
                run(
                  api.agentPublish({
                    project,
                    id: t.id,
                    digest: t.file!.digest!,
                  }),
                )
              }
            >
              Review file
            </button>
          )}
        {t.status === "preview" && !t.teamOnly && (
          <button
            className={s.primary}
            disabled={
              local ||
              !!checking ||
              !state.catalogs.some(
                (c) =>
                  c.provider === t.model.provider &&
                  (canSend(c) || (!!t.missionId && missionChatModel(c))) &&
                  c.models.some((m) => m.id === t.model.id),
              )
            }
            onClick={() =>
              run(
                api.agentDispatch({
                  project,
                  id: t.id,
                  digest: t.digest,
                }),
              )
            }
          >
            {t.file?.mode === "automatic"
              ? "Review send and file"
              : mission?.chat.original
                ? "Approve & run"
                : "Review send"}
          </button>
        )}
        {t.suggestion && (
          <button
            disabled={t.saved}
            onClick={() => run(api.agentRemember({ project, id: t.id }))}
          >
            {t.saved ? "Note saved" : "Review memory note"}
          </button>
        )}
        <button onClick={() => run(api.agentDismiss({ project, id: t.id }))}>
          {t.status === "running" ? "Stop task" : "Dismiss task"}
        </button>
      </div>
    </section>
  );
  const options = (
    <>
      {" "}
      {models.length > 0 && (
        <div className={s.taskForm}>
          <div className={s.taskChoices}>
            <label>
              Routing
              <select
                value={role}
                onChange={(e) => chooseRole(roles.parse(e.target.value))}
              >
                <option value="auto">Automatic</option>
                <option value="reasoning">Reasoning</option>
                <option value="light">Lightweight</option>
              </select>
            </label>
            <label>
              Preferred model
              <select
                value={choice}
                onChange={(e) => {
                  choose(e.target.value);
                  chooseBackup("");
                  if (output === "inspect") setOutput(undefined);
                }}
              >
                <option value="">Let RELAY choose</option>
                {models.map((m) => (
                  <option
                    key={m.provider + m.id}
                    value={JSON.stringify([m.provider, m.id])}
                  >
                    {state.catalogs.some(
                      (c) =>
                        c.provider === m.provider &&
                        (c.cli || (mission && missionChatModel(c))),
                    )
                      ? m.provider + " · "
                      : ""}
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            {preferred &&
              !account &&
              output !== "inspect" &&
              backupChoices.length > 0 && (
                <label>
                  Backup fallback
                  <select
                    value={backup}
                    onChange={(e) => chooseBackup(e.target.value)}
                  >
                    <option value="">Automatic</option>
                    {backupChoices.map((m) => (
                      <option
                        key={JSON.stringify([m.provider, m.id])}
                        value={JSON.stringify([m.provider, m.id])}
                      >
                        {m.provider} · {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            {project && !account && (
              <label>
                Task output
                <select
                  value={output ?? ""}
                  onChange={(e) => {
                    setForm(undefined);
                    if (e.target.value === "inspect") {
                      select("");
                      edit("");
                    }
                    setOutput(
                      e.target.value === "inspect"
                        ? "inspect"
                        : e.target.value === "review"
                          ? "review"
                          : e.target.value === "automatic"
                            ? "automatic"
                            : e.target.value === "edit"
                              ? "edit"
                              : undefined,
                    );
                  }}
                >
                  <option value="">Reply only</option>
                  {!mission && inspectable && (
                    <option value="inspect">Inspect source · OpenCode</option>
                  )}
                  <option value="review">
                    Markdown · review before saving
                  </option>
                  <option value="edit">Source edit · review changes</option>
                  {data.permissions?.mode === "Autopilot" && (
                    <option value="automatic">
                      Markdown · approve one file on send
                    </option>
                  )}
                </select>
              </label>
            )}
          </div>
          {strictMission && (
            <small>
              Antigravity · One text reply with tools denied. Review each
              request before using account quota.
            </small>
          )}
          {account && !strictMission && (
            <small>Codex account · Reply only · No native tools</small>
          )}
          {project && !account && output === "edit" && (
            <>
              <p>
                Choose one JS, TS or JSON file up to 8 KiB. Review its contents
                before sending. Applying an edit always needs separate approval.
              </p>
              <SourceChecks form={form} update={setForm} />
            </>
          )}
          {output === "inspect" && (
            <p>
              Choose one JS, TS or JSON file up to 8 KiB for read-only
              inspection. You can review the findings before sharing a summary
              with Codex.
            </p>
          )}
          {(!mission ||
            (mission.chat.original && !mission.chat.turns.length)) &&
            output !== "inspect" &&
            !!data.graphs?.length && (
              <label>
                World Tree context
                <select
                  value={document}
                  onChange={(e) => {
                    select(e.target.value);
                    edit("");
                  }}
                >
                  <option value="">No context</option>
                  {data.graphs
                    .filter((d) => d.role === "worker")
                    .map((d) => (
                      <option value={d.documentId} key={d.documentId}>
                        {d.path}
                      </option>
                    ))}
                </select>
              </label>
            )}
          {document && (
            <label>
              Node IDs from Yggdrasil, separated by commas
              <input value={ids} onChange={(e) => edit(e.target.value)} />
            </label>
          )}
          <button
            ref={mission?.button}
            className={s.primary}
            disabled={
              local ||
              (!!mission &&
                !choice &&
                models.every((m) => m.provider === "Antigravity")) ||
              (output === "inspect" &&
                (!inspectable || data.permissions?.mode === "Observe")) ||
              (!account &&
                output === "edit" &&
                (!project ||
                  data.permissions?.mode === "Observe" ||
                  (!!form && !checkPlan))) ||
              !!checking ||
              !goal.trim() ||
              (!!document && (!graph || !selected.length)) ||
              (!!choice && !preferred)
            }
            onClick={() => {
              const file =
                !account &&
                project &&
                (output !== "automatic" ||
                  data.permissions?.mode === "Autopilot")
                  ? output
                  : undefined;
              setOutput(undefined);
              setForm(undefined);
              const job = api.agentPreview({
                missionId: mission?.chat.id,
                project,
                file,
                check: file === "edit" ? checkPlan : undefined,
                goal,
                role,
                preferred: preferred && {
                  id: preferred.id,
                  provider: preferred.provider,
                },
                fallbacks:
                  preferred && !account && output !== "inspect" && backupModel
                    ? [{ id: backupModel.id, provider: backupModel.provider }]
                    : undefined,
                graph: graph && {
                  documentId: graph.documentId,
                  revision: graph.revision,
                  ids: selected,
                },
              });
              if (mission)
                void run(job).then((ok) => {
                  if (ok) {
                    mission.previewed();
                    select("");
                    edit("");
                  }
                });
              else void (draft?.preview ?? run)(job);
            }}
          >
            {!account && (output === "edit" || output === "inspect")
              ? "Choose source and preview"
              : "Preview agent task"}
          </button>
        </div>
      )}
    </>
  );
  const connections = (
    <>
      {" "}
      <h3>Connections</h3>
      <p>
        Each request needs approval and can use provider quota. Share files
        through a preview.
      </p>
      {local && (
        <p>
          Local only is on. Enable external requests in Model gateway to check
          an account.
        </p>
      )}
      <div className={s.agentCatalogs}>
        {state.catalogs.map((c) => (
          <section key={c.provider}>
            <div className={s.providerHeader}>
              <b className={s.fill}>
                {c.provider} {c.version} · {status(c)}
                {c.endpoint && (
                  <small>
                    {c.cliApi
                      ? "External API · "
                      : c.cli
                        ? "Local models · "
                        : ""}
                    {c.endpoint}
                  </small>
                )}
              </b>
              <button
                disabled={
                  !!checking || active || local || c.status === "absent"
                }
                onClick={async () => {
                  check(c.provider);
                  try {
                    await run(
                      api.agentCatalog({ project, provider: c.provider }),
                    );
                  } finally {
                    check(undefined);
                  }
                }}
              >
                {checking === c.provider
                  ? "Checking account…"
                  : c.endpoint || c.cliAccount
                    ? "Check " + c.provider + " models"
                    : "Check models and quota"}
              </button>
            </div>
            {c.cliAccount && (
              <small>
                Dedicated ChatGPT login · Select a model below for one text
                reply. Every check and send requires approval.
                {c.status === "unavailable" &&
                  " Check the dedicated login, CLI version and account limits."}
              </small>
            )}
            {c.cliApi && (
              <small>
                Choose this route under Preferred model. Each check and send
                requires approval.
              </small>
            )}
            {c.checked && (
              <small>
                Checked {new Date(c.checked).toLocaleTimeString()} ·{" "}
                {c.limits.length
                  ? c.limits
                      .map(
                        (l) =>
                          l.name + " " + Math.round(l.fraction * 100) + "%",
                      )
                      .join(" · ")
                  : "Quota unavailable"}
              </small>
            )}
            {c.status === "ready" && !canSend(c) && (
              <p>
                {mission && missionChatModel(c)
                  ? "Choose Antigravity under Preferred model for one text reply."
                  : c.provider === "Antigravity" && planningModels([c]).length
                    ? "In Autopilot, preview a local task and choose Antigravity as team lead for one plan. Use Core for chat."
                    : catalogRestriction(c)}
              </p>
            )}
            {c.status === "signed out" && (
              <p>
                {c.cliAccount
                  ? "Check the dedicated login with npm run login:codex -- --status."
                  : "Sign in through the CLI, then check again."}
              </p>
            )}
            {c.status !== "absent" && (
              <button
                disabled={data.permissions?.rules.some(
                  (r) =>
                    r.principal === c.provider &&
                    r.kind === "deny" &&
                    r.tool === "model",
                )}
                onClick={() =>
                  run(
                    api.policyBlock({
                      project: project ?? "local",
                      tool: "model",
                      principal: c.provider,
                    }),
                  )
                }
              >
                Block {c.provider} in this workspace
              </button>
            )}
          </section>
        ))}
      </div>
    </>
  );
  if (mission) {
    const pending = tasks.some(
      (t) => t.status === "preview" || t.status === "running",
    );
    return (
      <>
        {!pending && (
          <MissionRecovery
            chat={mission.chat}
            history={state.history}
            hasDraft={!!mission.text}
            restore={(request) => {
              setOutput(undefined);
              setForm(undefined);
              select("");
              edit("");
              mission.restore(request);
            }}
          />
        )}
        <MissionTranscript
          chat={mission.chat}
          tasks={tasks}
          renderTask={renderTask}
          back={mission.back}
          forget={mission.forget}
        />
        {!pending && (
          <>
            {local ? (
              <button className={s.primary} onClick={mission.gateway}>
                Open model gateway
              </button>
            ) : !models.length ? (
              <p>Check a model below to start working on this mission.</p>
            ) : (
              <>
                <h2 className={s.caption}>
                  {mission.chat.turns.length
                    ? "Follow up"
                    : "Choose how to work"}
                </h2>
                {mission.chat.turns.length > 0 &&
                  data.permissions?.mode === "Autopilot" && (
                    <small>
                      Type /team before a follow-up to review it with a team.
                    </small>
                  )}
                {mission.chat.turns.some((t) => t.answer) && (
                  <small>
                    The preview includes this mission’s goal and last saved text
                    exchange.
                  </small>
                )}
                {models.every((m) => m.provider === "Antigravity") &&
                  !choice && (
                    <p>
                      Choose an Antigravity model under Preferred model to use
                      the dedicated account.
                    </p>
                  )}
                {options}
              </>
            )}
            <details open={!models.length && !local}>
              <summary>Model connections</summary>
              {connections}
            </details>
          </>
        )}
      </>
    );
  }
  return (
    <details
      className={s.taskDesk}
      open={expanded}
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary>
        {state.catalogs.map((c) => c.provider + " · " + status(c)).join(" / ")}
        {active ? " · Working" : ""}
      </summary>
      {latest && renderTask(latest)}
      {state.history.length > 0 && (
        <details>
          <summary>Recent tasks · {state.history.length}</summary>
          {state.history.map((r) => (
            <article className={s.receipt} key={r.id}>
              <h3>
                {r.provider} · {r.model} · {r.failure ?? r.outcome}
              </h3>
              <small>
                {new Date(r.started).toLocaleString()} · {r.role} ·{" "}
                {r.id.slice(0, 8)}
                {r.tokens !== undefined && ` · ${r.tokens} tokens`}
                {r.threadId &&
                  " · T3 thread " + r.threadId + " · Run " + r.runId}
                {r.file &&
                  ` · ${r.file.name} · ${r.file.state === "staged" ? "draft only" : r.file.state}`}
                {r.edit && ` · Source edit · ${r.edit.state}`}
                {r.edit?.batch && ` · Pair ${r.edit.batch.slice(0, 8)}`}
                {r.edit?.results &&
                  ` · Function checks ${r.edit.results.filter((r) => r === "passed").length}/${r.edit.results.length} passed`}
              </small>
              {r.delivery && <p>{deliveryNote(r.delivery)}</p>}
              {r.coordination && (
                <details>
                  <summary>{teamSummary(r.coordination)}</summary>
                  {!!r.coordination.calls.length && (
                    <details>
                      <summary>World Tree · run metadata (.og)</summary>
                      <pre>{teamReceiptGraph(r.id, r.coordination)}</pre>
                    </details>
                  )}
                  {r.coordination.calls.map((call, i) => (
                    <p key={i}>
                      {i + 1}. {call.stage} · {call.model.provider} /{" "}
                      {call.model.id} ·{" "}
                      {call.status === "running" ? "interrupted" : call.status}{" "}
                      · {call.input} estimated input tokens
                      {call.assignment && " · " + call.assignment}
                      {call.threadId
                        ? " · Thread " + call.threadId + " · Run " + call.runId
                        : call.sessionId && " · Session " + call.sessionId}
                    </p>
                  ))}
                </details>
              )}
              {r.edit?.workspace && (
                <p>
                  Workspace · {r.edit.workspace.state} · {r.edit.workspace.id}
                  {r.edit.workspace.state !== "integrated" && (
                    <>
                      {" "}
                      · Inspect <code>git worktree list</code> and branch tips
                      before retrying interrupted work. RELAY won’t replay it.
                    </>
                  )}
                </p>
              )}
              {r.edit?.state === "uncertain" && (
                <p>
                  {r.edit.workspace
                    ? "Inspect Git HEAD, staged changes and both files."
                    : r.edit.batch
                      ? "Inspect both files. Look for .relay-edit-" +
                        r.edit.batch +
                        "-" +
                        r.id.slice(0, 8) +
                        "-* directories."
                      : "Inspect the file and any .relay-edit- directory."}{" "}
                  RELAY will not retry.
                </p>
              )}
            </article>
          ))}
          <small>
            This workspace keeps the last ten task records without prompts or
            replies.
          </small>
        </details>
      )}
      {(draft || models.length > 0) && (
        <div className={s.taskForm}>
          <label>
            {draft ? "Task from chat" : "Task"}
            <textarea
              ref={editor}
              rows={3}
              value={goal}
              maxLength={1600}
              onChange={(e) => (draft?.edit ?? write)(e.target.value)}
            />
          </label>
          {draft && (
            <div className={s.row}>
              <small className={s.fill}>
                Only your selected message was copied. Edit it before
                previewing.
              </small>
              <button onClick={draft.discard}>Discard draft</button>
            </div>
          )}
          {draft && (local || !models.length) && (
            <p role="status">
              {local
                ? "Open the model gateway to enable workspace requests. Your draft stays here."
                : "Check a model below to preview this task."}
            </p>
          )}
        </div>
      )}
      {options}
      {connections}
      {tasks.length > 1 && <h3>Earlier tasks</h3>}
      {tasks.slice(1).map(renderTask)}
    </details>
  );
}
