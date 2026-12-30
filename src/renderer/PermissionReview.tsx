import { useLayoutEffect, useRef } from "react";
import type { permissionRequest } from "../shared/requests";
import s from "./style.module.css";

export function PermissionReview({
  request,
  scope,
  close,
  apply,
}: {
  request: NonNullable<ReturnType<typeof permissionRequest>>;
  scope: string;
  close: () => void;
  apply: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      role="dialog"
      ref={dialog}
      className={s.reviewDialog}
      aria-labelledby="permission-title"
      onClose={close}
    >
      <h2 id="permission-title">{request.label}</h2>
      {request.action === "review" ? (
        <p>
          Choose a supported rule in Settings. Actions with side effects still
          need their own review. Nothing has changed.
        </p>
      ) : (
        <>
          <p>
            {request.action === "withdraw"
              ? "Remove tool grants across all workspaces, disable model requests and switch to Observe. Blocks remain. Indexed folders and provider logins stay in place."
              : request.action === "observe"
                ? "Block writes and agent runs across all workspaces. Existing grants remain stored."
                : "Block this tool for all workers in " +
                  scope +
                  " and remove its grants here."}
          </p>
          <p>
            Active runs will stop and continuous chat will disconnect. Already
            submitted requests cannot be recalled.
          </p>
        </>
      )}
      <div className={s.row}>
        <button onClick={close}>Cancel</button>
        <button className={s.primary} onClick={apply}>
          {request.action === "review" ? "Open Settings" : "Apply change"}
        </button>
      </div>
    </dialog>
  );
}
