import { exercises } from "../shared/build";
import { useState } from "react";
import {
  prompt,
  provider,
  spaces,
  type ModelReceipt,
  type Provider,
} from "../shared/gateway";
import type { Controls } from "./Permissions";
import s from "./style.module.css";

function Evidence({ receipt: r }: { receipt: ModelReceipt }) {
  const reported = (n?: number) => n ?? "unavailable";
  return (
    <>
      <small>
        {r.model.id} · {r.status} · {r.events.at(-1)?.stage}
      </small>
      <small>
        Estimated {r.estimate} request tokens · Reported input{" "}
        {reported(r.usage.input)} · output {reported(r.usage.output)}
      </small>
      {r.failure && (
        <p role="status">
          {r.failure}
          {r.retryAfter !== undefined
            ? " · Wait " + r.retryAfter + " seconds before a new request."
            : ""}
        </p>
      )}
    </>
  );
}
export function ModelPanel({ data, run }: Controls) {
  const state = data.gateway,
    project = data.project,
    r = state?.current;
  const [selected, select] = useState<Provider>(
    r?.model.provider ?? (exercises ? "fixture" : "chat"),
  );
  const [text, write] = useState("");
  const [expanded, expand] = useState(!!r);
  if (!state) return null;
  const api = window.relay;
  const remote = selected !== "fixture";
  const item = state.models.find((m) => m.provider === selected);
  const active = r?.status === "running";
  const blocked = (remote && state.localOnly) || active;
  const bytes = new TextEncoder().encode(text.trim()).length;
  const limit = item?.inputBytes ?? 1600;
  const retry = data.delegation?.tasks.findLast((t) => t.retryGoal);
  const clear = () => run(api.modelClear({ project }));
  return (
    <details open={expanded} onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>
        Model gateway ·{" "}
        {state.localOnly ? "Local only" : "External requests enabled"}
      </summary>
      <p>
        External access also allows separate CLI account reviews. Public model
        requests use one anonymous message per turn. No tools, memory,
        credentials or paid fallback. Switching models requires a new review.
      </p>
      <div className={s.row}>
        <button
          onClick={async () => {
            if (
              await run(
                api.modelPrivacy({ project, localOnly: !state.localOnly }),
              )
            )
              select(exercises ? "fixture" : "chat");
          }}
        >
          {state.localOnly
            ? "Enable external requests"
            : "Return to local only"}
        </button>
        <small>Public models · Free tier only</small>
      </div>
      {retry?.retryGoal && !state.localOnly && !r && (
        <section>
          <p>
            {retry.model.id} failed. Review a text-only fallback through public
            chat. Only the original goal will be copied. Check the destination
            before sending.
          </p>
          <button
            onClick={() => {
              select("chat");
              write(retry.retryGoal!);
            }}
          >
            Use failed goal in public chat
          </button>
        </section>
      )}
      <label>
        Model destination
        <select
          value={selected}
          disabled={active}
          onChange={async (e) => {
            const next = provider.parse(e.target.value);
            if (!r || (await clear())) select(next);
          }}
        >
          {exercises && <option value="fixture">Local echo fixture</option>}
          <option value="chat">Hugging Face Projects · Llama 2 chat</option>
          <option value="translate">abidlabs · English to French</option>
        </select>
      </label>
      {selected !== "fixture" && (
        <>
          <code>{spaces[selected].host}</code>
          <p>
            Public Space. The operator may store your message. Keep private data
            out. Anonymous quota remaining is unknown.
          </p>
          <button
            disabled={blocked}
            onClick={() =>
              run(api.modelDiscover({ project, provider: selected }))
            }
          >
            Check public model
          </button>
          {item && (
            <small>
              {item.id} · {item.streaming ? "Streaming" : "Single response"} ·{" "}
              {item.outputLimit
                ? item.outputLimit + " output tokens"
                : "Output limit unavailable"}{" "}
              · checked {new Date(item.checked!).toLocaleTimeString()}
            </small>
          )}
        </>
      )}
      <label>
        Model message
        <textarea
          value={text}
          disabled={active}
          onChange={(e) => {
            write(e.target.value);
            if (r?.status === "preview") void clear();
          }}
          maxLength={1600}
        />
      </label>
      <small>
        {bytes}/{limit} input bytes · Request estimate uses four bytes per token
      </small>
      {text.trim() && !prompt.safeParse(text).success && (
        <p role="alert">Remove sensitive text or control characters.</p>
      )}
      <div className={s.row}>
        <button
          disabled={
            blocked ||
            data.permissions?.mode === "Observe" ||
            (remote && !item) ||
            bytes > limit ||
            !prompt.safeParse(text).success
          }
          onClick={() =>
            run(api.modelPreview({ project, provider: selected, prompt: text }))
          }
        >
          Preview model request
        </button>
        {r && (
          <button
            onClick={async () => {
              if (await clear()) write("");
            }}
          >
            {active ? "Cancel model request" : "Clear request"}
          </button>
        )}
      </div>
      {r && (
        <section aria-label="Model turn">
          <Evidence receipt={r} />
          {r.status === "preview" && state.wire && (
            <>
              <p>
                {r.model.destination} · Review by{" "}
                {new Date(r.expires).toLocaleTimeString()}
              </p>
              <pre>{state.wire}</pre>
              <button
                className={s.primary}
                onClick={() =>
                  run(
                    api.modelSend({ project, turn: r.turn, digest: r.digest }),
                  )
                }
              >
                Send once
              </button>
            </>
          )}
          {active && (
            <p role="status">
              Receiving response · {state.chunks} updates. Text appears after
              the final content check.
            </p>
          )}
          {state.output && <pre>{state.output}</pre>}
        </section>
      )}
      <details>
        <summary>Recent model receipts</summary>
        {!state.history.length && <p>No requests in this workspace.</p>}
        {state.history.map((turn) => (
          <article key={turn.turn}>
            <b>
              {turn.turn.slice(0, 8)} · {turn.model.destination}
            </b>
            <Evidence receipt={turn} />
          </article>
        ))}
      </details>
    </details>
  );
}
