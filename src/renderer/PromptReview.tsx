import { useLayoutEffect, useRef, useState } from "react";
import { refinePrompt } from "../shared/refinement";
import { prompt } from "../shared/gateway";
import { canSend, manualCli, type Catalog } from "../shared/delegation";
import s from "./style.module.css";

export function PromptReview({
  original,
  catalogs,
  close,
  save,
}: {
  original: string;
  catalogs: Catalog[];
  close: () => void;
  save: (goal: string, open: boolean) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const [variant, regenerate] = useState(0);
  const plan = refinePrompt(original, variant);
  const [draft, edit] = useState(plan.refined);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    dialog.current?.showModal();
    editor.current?.focus();
  }, []);
  const valid = prompt.safeParse(draft).success;
  const candidates = catalogs
    .filter(
      (c) =>
        canSend(c) &&
        !manualCli(c) &&
        c.checked &&
        Date.now() - c.checked < 300000,
    )
    .flatMap((c) => c.models.filter((m) => m.remaining !== 0 && !m.cost));
  const candidate =
    candidates.find((m) => m.role === plan.role) ?? candidates[0];
  async function commit(open: boolean) {
    if (!valid || saving) return;
    setSaving(true);
    if (!(await save(draft, open))) {
      setFailed(true);
      setSaving(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      role="dialog"
      className={s.reviewDialog}
      aria-labelledby="brief-title"
      onClose={close}
      onCancel={(event) => {
        if (saving) event.preventDefault();
      }}
    >
      <div className={s.row}>
        <h2 id="brief-title" className={s.fill}>
          Review prompt
        </h2>
        <button disabled={saving} onClick={close}>
          Cancel
        </button>
      </div>
      <small>Original request</small>
      <p>{original}</p>
      <label>
        Refined prompt
        <textarea
          ref={editor}
          value={draft}
          rows={5}
          maxLength={1600}
          onChange={(e) => edit(e.target.value)}
          disabled={saving}
        />
      </label>
      <div className={s.row}>
        <button
          disabled={saving}
          onClick={() => {
            regenerate(variant + 1);
            edit(refinePrompt(original, variant + 1).refined);
            editor.current?.focus();
          }}
        >
          Regenerate
        </button>
        <button
          disabled={saving}
          onClick={() => {
            edit(original);
            editor.current?.focus();
          }}
        >
          Use original
        </button>
        <small>
          ~{Math.ceil(new TextEncoder().encode(draft).length / 4)} prompt tokens
        </small>
      </div>
      {!valid && (
        <p role="alert">
          Enter a request without secrets or unsafe characters.
        </p>
      )}
      <p>
        {draft === original
          ? "Direct request."
          : draft === plan.refined
            ? plan.changes[0]
            : "Edited locally."}{" "}
        {plan.assumptions[0]}
      </p>
      <ol>
        {plan.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <small>
        Mode · {plan.mode} · Suggested · One {plan.role} agent
        {candidate
          ? " · " + candidate.provider + " / " + candidate.id
          : " · Check a model in Missions"}
      </small>
      {plan.missing.length > 0 && (
        <details>
          <summary>Check before running ({plan.missing.length})</summary>
          <ol>
            {plan.missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </details>
      )}
      <p>
        No memory attached. Choose context and review the final model and
        message in Missions. Sending and tool access require separate approvals.
      </p>
      <details>
        <summary>Local ObjectGraph plan</summary>
        <pre>
          {
            refinePrompt(
              draft === plan.refined || !valid ? original : draft,
              variant,
            ).graph
          }
        </pre>
      </details>
      {failed && (
        <p role="alert">
          Could not save this draft. Check the mission limit and workspace.
        </p>
      )}
      <div className={s.row}>
        <button
          className={s.primary}
          disabled={!valid || saving}
          onClick={() => void commit(true)}
        >
          Review in Missions
        </button>
        <button disabled={!valid || saving} onClick={() => void commit(false)}>
          Save draft
        </button>
      </div>
    </dialog>
  );
}
