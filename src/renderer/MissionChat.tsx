import { missionReviews } from "./missionItems";
import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  MessagesSquare,
  ListChecks,
} from "lucide-react";
import type { z } from "zod";
import type { Failure } from "../shared/gateway";
import {
  contextSavingsLabel,
  deliveryNote,
  routeLabel,
  type taskReceipt,
  type MissionChat,
  type Task,
} from "../shared/delegation";
import s from "./style.module.css";

export function missionRequest(raw: string) {
  const text = raw.trim();
  const explicit =
    /^(?:\/mission|(?:please\s+)?(?:start|create) (?:a )?mission(?: to)?)[:\s]+(.+)$/i.exec(
      text,
    );
  if (explicit) return explicit[1].trim();
  if (
    /^(?:please\s+)?(?:build|fix|implement|delegate|assign|refactor)\s+.+/i.test(
      text,
    ) &&
    !text.endsWith("?")
  )
    return text;
}

export function stateOf(chat: MissionChat, tasks: Task[]) {
  const live = tasks.findLast((t) => t.missionId === chat.id);
  const turn = chat.turns.at(-1);
  if (live?.status === "preview") return "Review request";
  if (live?.status === "running") return "Working";
  if (turn?.status === "running") return "Interrupted";
  return turn?.status ?? "Draft";
}

export function MissionList({
  chats,
  tasks,
  open,
}: {
  chats: MissionChat[];
  tasks: Task[];
  open: (id: string, reviewId?: string) => void;
}) {
  if (!chats.length) return null;
  return (
    <section aria-label="Mission chats">
      <h2 className={s.caption}>Mission chats</h2>
      {chats.map((chat) => {
        const pending = missionReviews(chat, tasks);
        const title = "mission-title-" + chat.id;
        return (
          <div key={chat.id} className={s.missionRow}>
            <button className={s.missionLink} onClick={() => open(chat.id)}>
              <MessagesSquare />
              <span id={title} title={chat.goal}>
                {chat.goal}
              </span>
              <small>{stateOf(chat, tasks)}</small>
              <ArrowUpRight />
            </button>
            {pending.length > 0 && (
              <button
                className={s.pendingReviews}
                aria-describedby={title}
                onClick={() => open(chat.id, pending[0].id)}
              >
                <ListChecks />
                {pending.length} pending{" "}
                {pending.length === 1 ? "review" : "reviews"}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

const recoveryAdvice: Record<Failure, string> = {
  credentials: "Check the account sign-in in Agents.",
  quota: "Check the remaining quota or choose another approved model.",
  "rate limit": "Wait for the rate limit to reset or choose another model.",
  timeout: "The model timed out. Check whether it finished elsewhere.",
  cancelled: "The run stopped before completion.",
  unavailable:
    "Check the model again under Model connections or choose another available model.",
  "invalid response":
    "RELAY could not verify the response. Clarify the request or choose another model.",
  policy: "Review the workspace permissions and requested actions.",
  interrupted:
    "RELAY lost contact with the run before it could confirm the outcome.",
  "sensitive content":
    "Remove sensitive information before preparing another request.",
};

export function MissionRecovery({
  chat,
  history,
  hasDraft,
  restore,
}: {
  chat: MissionChat;
  history: z.infer<typeof taskReceipt>[];
  hasDraft: boolean;
  restore: (text: string) => void;
}) {
  const [checked, check] = useState<string>();
  const turn = chat.turns.at(-1);
  if (turn?.status !== "failed") return null;
  const receipt = history.find((r) => r.id === turn.id);
  const failed = receipt?.coordination?.calls.findLast(
    (c) => c.status === "failed",
  );
  const uncertain = receipt?.delivery !== "not-sent" || !!receipt.coordination;
  return (
    <section aria-label="Mission recovery">
      <h2 className={s.caption}>
        {turn.failure === "interrupted" ? "Run interrupted" : "Run failed"}
      </h2>
      <small>
        {failed
          ? failed.stage +
            " · " +
            failed.model.provider +
            " · " +
            failed.model.id
          : turn.provider + " · " + turn.model}
      </small>
      <p>
        {turn.failure
          ? recoveryAdvice[turn.failure]
          : "Review the last run before starting another."}
      </p>
      {receipt?.delivery && <p>{deliveryNote(receipt.delivery)}</p>}
      {!receipt?.delivery && (
        <p>
          The provider may have received the request. Check the outcome before
          sending it again.
        </p>
      )}
      {receipt?.coordination && (
        <p>
          Review the team’s earlier calls in Agents before repeating any work.
        </p>
      )}
      {receipt?.file || receipt?.edit ? (
        <p>Check the files and select the source again for a new edit.</p>
      ) : null}
      {hasDraft ? (
        <small>Review the text and model before preparing a new preview.</small>
      ) : turn.goal.startsWith("/") ? (
        <small>
          Write a new request in your own words. The previous one starts with a
          command.
        </small>
      ) : (
        <>
          <small>
            Restore the text only. Choose the model, files and team again before
            approval.
          </small>
          <div className={s.row}>
            {uncertain && (
              <label className={s.toggle}>
                <input
                  type="checkbox"
                  checked={checked === turn.id}
                  onChange={(e) =>
                    check(e.target.checked ? turn.id : undefined)
                  }
                />{" "}
                I checked the previous run
              </label>
            )}
            <button
              className={s.primary}
              disabled={uncertain && checked !== turn.id}
              onClick={() => {
                check(undefined);
                restore(turn.goal);
              }}
            >
              Restore draft
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function MissionTranscript({
  chat,
  tasks,
  renderTask,
  back,
  forget,
}: {
  chat: MissionChat;
  tasks: Task[];
  renderTask: (task: Task) => ReactNode;
  back: () => void;
  forget: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const preview = tasks.find((t) => t.status === "preview");
  const active = tasks.some((t) => t.status === "running");
  return (
    <section className={s.missionChat} aria-label="Mission conversation">
      <div className={s.row}>
        <button onClick={back}>
          <ArrowLeft />
          All missions
        </button>
        <span className={s.fill} />
        <small role="status">{stateOf(chat, tasks)}</small>
        <button disabled={active} onClick={() => setConfirm(!confirm)}>
          {confirm ? "Cancel" : "Forget chat"}
        </button>
      </div>
      {confirm && (
        <div className={s.row}>
          <p>
            Remove this conversation and its open task controls, including undo.
            Files and provider records will remain.
          </p>
          <button disabled={active} onClick={forget}>
            Forget this mission chat
          </button>
        </div>
      )}
      <h1>{chat.original ?? chat.goal}</h1>
      {chat.original && (
        <details open={!chat.turns.length}>
          <summary>Saved prompt</summary>
          <pre>{chat.goal}</pre>
        </details>
      )}
      {!chat.turns.length && !preview && (
        <p>
          Review the request below. Choose a single agent or add a reviewer
          after previewing. Your personal chat stays separate.
        </p>
      )}
      {chat.turns.map((turn, i) => {
        const live = tasks.find((t) => t.id === turn.id);
        return (
          <article key={turn.id} className={s.missionTurn}>
            {(i > 0 || turn.goal !== chat.goal) && (
              <>
                <small>You</small>
                <p>{turn.goal}</p>
              </>
            )}
            {live?.status === "completed" &&
            !live.file &&
            !live.edit &&
            !live.coordination &&
            !live.suggestion ? (
              <>
                <small>
                  {turn.provider} · {turn.model}
                </small>
                <p>{live.output}</p>
                <details>
                  <summary>Run details</summary>
                  <small>
                    {live.role}
                    {live.routeReason &&
                      " · " + routeLabel(live.routeReason)} · {live.estimate}{" "}
                    estimated input tokens
                  </small>
                  {live.contextSavings && (
                    <small>{contextSavingsLabel(live.contextSavings)}</small>
                  )}
                  {live.log.map((line, n) => (
                    <small key={n}>{line}</small>
                  ))}
                </details>
              </>
            ) : live ? (
              renderTask(live)
            ) : (
              <>
                <small>
                  {turn.provider} · {turn.model} ·{" "}
                  {turn.status === "running"
                    ? "Interrupted. Verify the outcome before retrying."
                    : (turn.failure ?? turn.status)}
                </small>
                {turn.answer && (
                  <p>
                    {turn.answer}
                    {turn.clipped && " … [saved excerpt]"}
                  </p>
                )}
              </>
            )}
          </article>
        );
      })}
      {tasks
        .filter(
          (t) =>
            t.status === "failed" &&
            !chat.turns.some((turn) => turn.id === t.id),
        )
        .map(renderTask)}
      {preview && renderTask(preview)}
    </section>
  );
}
