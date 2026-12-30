import type { Task, QueueAction } from "../shared/delegation";
import type { Controls } from "./Permissions";
import s from "./style.module.css";

export function OrchestratorPanel({
  task,
  data,
  run,
}: Controls & { task: Task }) {
  const team = task.coordination;
  const queue = team?.queue;
  if (!team || (!team.steps.length && !team.calls.some((c) => c.threadId)))
    return null;
  const done = team.steps.filter((step) => step.status === "succeeded").length;
  const running = team.steps.filter((step) => step.status === "running").length;
  const pending = team.steps.filter((step) =>
    ["queued", "ready"].includes(step.status),
  );
  const change = (action: QueueAction) =>
    run(
      window.relay.agentQueue({ project: data.project, id: task.id, action }),
    );
  return (
    <section aria-label="Assignment queue">
      {team.steps.length > 0 && (
        <div className={s.row}>
          <strong>
            {done} of {team.steps.length} assignments complete
          </strong>
          <small>
            {running} running · {pending.length} waiting
          </small>
        </div>
      )}
      {team.calls
        .filter((c) => c.status === "running" && (c.threadId || c.sessionId))
        .map((c) => (
          <small key={c.requestId} className={s.row}>
            {c.assignment ?? c.stage} · {c.model.provider} ·{" "}
            {c.threadId ? "Thread " + c.threadId : "Session " + c.sessionId}
            {c.waiting && " · Waiting for T3"}
          </small>
        ))}
      {task.status === "running" && queue && (
        <>
          <div className={s.row}>
            <button onClick={() => change(queue.paused ? "resume" : "pause")}>
              {queue.paused ? "Resume queue" : "Pause queue"}
            </button>
            <label>
              Worker limit
              <select
                value={queue.limit}
                disabled={data.resources?.singleWorker}
                onChange={(e) =>
                  change({ limit: e.target.value === "1" ? 1 : 2 })
                }
              >
                <option value="1">1</option>
                <option value="2">2</option>
              </select>
            </label>
            <small>Current capacity · {queue.capacity}</small>
          </div>
          {queue.paused && (
            <>
              <p role="status">
                {running
                  ? "Active calls will finish. New assignments are on hold."
                  : "Queue paused. Review the assignments before resuming."}{" "}
                The time limit still applies.
              </p>
              {pending.map((step) => (
                <label key={step.id} className={s.editPartner}>
                  Assign {step.id}
                  <select
                    value={
                      step.slot ??
                      (step.model.provider === queue.workers[0].provider &&
                      step.model.id === queue.workers[0].id
                        ? "coder"
                        : "reviewer")
                    }
                    onChange={(e) =>
                      change({
                        step: step.id,
                        worker:
                          e.target.value === "coder" ? "coder" : "reviewer",
                      })
                    }
                  >
                    {queue.workers.map((worker, i) => (
                      <option key={i} value={i ? "reviewer" : "coder"}>
                        {i ? "Reviewer" : "Coder"} · {worker.provider} /{" "}
                        {worker.id}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
