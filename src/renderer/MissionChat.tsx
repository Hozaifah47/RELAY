import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowUpRight, MessagesSquare } from "lucide-react";
import type { MissionChat, Task } from "../shared/delegation";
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
  open: (id: string) => void;
}) {
  if (!chats.length) return null;
  return (
    <section aria-label="Mission chats">
      <h2 className={s.caption}>Mission chats</h2>
      {chats.map((chat) => (
        <button
          key={chat.id}
          className={s.missionLink}
          onClick={() => open(chat.id)}
        >
          <MessagesSquare />
          <span>{chat.goal}</span>
          <small>{stateOf(chat, tasks)}</small>
          <ArrowUpRight />
        </button>
      ))}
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
      <h1>{chat.goal}</h1>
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
            !live.coordination ? (
              <>
                <small>
                  {turn.provider} · {turn.model}
                </small>
                <p>{live.output}</p>
                <details>
                  <summary>Run details</summary>
                  <small>
                    {live.role} · {live.estimate} estimated input tokens
                  </small>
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
