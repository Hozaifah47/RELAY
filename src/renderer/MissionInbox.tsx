import { useLayoutEffect, useRef } from "react";
import type { missionInbox } from "./missionItems";
import s from "./style.module.css";

type Item = ReturnType<typeof missionInbox>[number];

export function MissionInbox({
  items,
  open,
  dismiss,
  close,
}: {
  items: Item[];
  open: (id: string, reviewId?: string) => void;
  dismiss: (id: string, turn: string) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-labelledby="inbox-title"
      className={s.inbox}
      onClose={close}
    >
      <div className={s.row}>
        <h2 id="inbox-title" className={s.fill}>
          Mission inbox
        </h2>
        <button onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {!items.length && <p>No missions need attention.</p>}
      {items.map(({ id, goal, turn, failed, reviews, reviewId }) => (
        <article key={id}>
          <small data-failed={failed}>
            {[
              failed ? "Run failed" : turn ? "Result ready" : "",
              ...reviews.map((label) => label + " awaiting review"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
          <p>{goal}</p>
          <div className={s.row}>
            <button className={s.primary} onClick={() => open(id, reviewId)}>
              {failed || reviews.length ? "Review mission" : "Open mission"}
            </button>
            {turn && (
              <button onClick={() => dismiss(id, turn)}>Dismiss notice</button>
            )}
          </div>
        </article>
      ))}
    </dialog>
  );
}
