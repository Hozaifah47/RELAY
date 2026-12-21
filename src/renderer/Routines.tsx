import { exercises } from "../shared/build";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import type { Controls } from "./Permissions";
import {
  repeat,
  template,
  type Template,
  type Workflows,
  type Occurrence,
} from "../shared/workflows";
import { defaults, routes } from "../shared/team";
import s from "./style.module.css";
import w from "./routines.module.css";

type Props = Controls & { busy: boolean; team: () => void; tools: () => void };
type Routine = Workflows["routines"][number];
type Setup = Extract<Template["action"], { kind: "team" }>["setup"];
const api = window.relay;
const zones = [
  ...new Set([
    "UTC",
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...Intl.supportedValuesOf("timeZone"),
  ]),
];
function wall(time: number, timeZone: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(time);
}
function blank(): Template {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    title: "",
    zone,
    start: wall(Date.now() + 3600000, zone).replace(" ", "T"),
    repeat: "once",
    missed: "latest",
    limit: 30,
    notify: false,
    action: { kind: "reminder" },
  };
}
const kinds = {
  reminder: "Reminder",
  memory: "Memory check",
  team: "Team review",
};
function Brief({ setup: t }: { setup: Setup }) {
  return (
    <details>
      <summary>
        {t.plan?.goal ?? (exercises ? "OrpheTune lyrics" : "Previous team")} ·{" "}
        {t.route} · {t.limit} max active
      </summary>
      <small>
        {exercises ? "Local fixture" : "Previous plan"} ·{" "}
        {t.mode === "mixed" ? "OpenCode + Antigravity" : "OpenCode"} ·{" "}
        {t.plan?.projectOutput
          ? "Project output requires separate review"
          : "Isolated output"}
      </small>
      <small>
        {t.limits.calls} calls · {t.limits.tokens} tokens · {t.limits.seconds}s
        · {t.limits.retries} retries · {t.limits.repairs} repairs
      </small>
      {t.plan?.tasks.map((task) => (
        <p key={task.id}>
          {task.id} {task.needs.length ? "after " + task.needs.join(", ") : ""}{" "}
          · {task.text}
        </p>
      ))}
    </details>
  );
}
function Editor({
  initial,
  data,
  busy,
  run,
  finish,
}: { initial: Template; finish: (saved: boolean) => void } & Controls & {
    busy: boolean;
  }) {
  const [draft, set] = useState(initial),
    [now, immediate] = useState(false);
  const edit = (delta: Partial<Template>) =>
    set((old) => ({ ...old, ...delta }));
  const setup = draft.action.kind === "team" ? draft.action.setup : undefined;
  const change = (setup: Setup) => edit({ action: { kind: "team", setup } });
  const current = data.team;
  const valid = template.shape.title.safeParse(draft.title).success;
  const zone = zones.includes(draft.zone);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  return (
    <form
      className={w.form}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!zone || !valid || busy) return;
        const start = now
          ? wall(Date.now(), draft.zone).replace(" ", "T")
          : draft.start;
        if (
          await run(
            api.routineCreate({
              project: data.project,
              template: { ...draft, start },
            }),
          )
        )
          finish(true);
      }}
    >
      <div className={w.fields}>
        <label className={w.wide}>
          Routine name
          <input
            required
            ref={input}
            maxLength={100}
            value={draft.title}
            onChange={(e) => edit({ title: e.target.value })}
            autoComplete="off"
          />
        </label>
        <label>
          Action
          <select
            value={draft.action.kind}
            onChange={(e) => {
              const kind = e.target.value;
              if (kind === "team")
                change({
                  mode: "mixed",
                  limit: 2,
                  route: "Auto",
                  limits: defaults,
                });
              else if (kind === "memory" || kind === "reminder")
                edit({ action: { kind } });
            }}
          >
            {Object.entries(kinds)
              .filter(([k]) => exercises || k !== "team")
              .map(([key, title]) => (
                <option key={key} value={key}>
                  {title}
                </option>
              ))}
          </select>
        </label>
      </div>
      {!valid && draft.title && (
        <small>Use a name without secrets or control characters.</small>
      )}
      {draft.action.kind === "memory" && (
        <small>
          Count indexed notes, missing summaries, locks and digests to inspect.
          No files change.
        </small>
      )}
      {setup && (
        <>
          <div className={s.row}>
            <label>
              Route
              <select
                value={setup.route}
                onChange={(e) =>
                  change({ ...setup, route: routes.parse(e.target.value) })
                }
              >
                {routes.options.map((route) => (
                  <option key={route}>{route}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-pressed={setup.mode === "mixed"}
              onClick={() =>
                change({
                  ...setup,
                  mode: setup.mode === "mixed" ? "same" : "mixed",
                })
              }
            >
              {setup.mode === "mixed"
                ? "OpenCode + Antigravity"
                : "OpenCode only"}
            </button>
            <button
              type="button"
              onClick={() =>
                change({ ...setup, limit: setup.limit === 1 ? 2 : 1 })
              }
            >
              {setup.limit === 2 ? "Two active workers" : "One active worker"}
            </button>
            {current && (
              <button
                type="button"
                onClick={() =>
                  change({
                    mode: current.mode,
                    limit: current.limit,
                    plan: current.plan,
                    limits: current.limits,
                    route: current.route,
                  })
                }
              >
                Copy current team
              </button>
            )}
          </div>
          <Brief setup={setup} />
          <small>
            Each run asks you to review a paused local plan. Start workers
            separately in Team.
          </small>
        </>
      )}
      <div className={w.fields}>
        <label>
          First run
          <input
            type="datetime-local"
            required
            disabled={now}
            value={draft.start}
            min="2000-01-01T00:00"
            max="2099-12-31T23:59"
            onChange={(e) => edit({ start: e.target.value })}
          />
        </label>
        <label>
          Time zone
          <input
            required
            list="zones"
            value={draft.zone}
            onChange={(e) => edit({ zone: e.target.value })}
            autoComplete="off"
          />
        </label>
        <datalist id="zones">
          {zones.map((z) => (
            <option value={z} key={z} />
          ))}
        </datalist>
        <label>
          Repeat
          <select
            value={draft.repeat}
            onChange={(e) => edit({ repeat: repeat.parse(e.target.value) })}
          >
            {repeat.options.map((r) => (
              <option key={r} value={r}>
                {r[0].toUpperCase() + r.slice(1)}
              </option>
            ))}
          </select>
        </label>
        {draft.repeat !== "once" && (
          <label>
            Run limit
            <input
              type="number"
              min={1}
              max={365}
              required
              value={draft.limit || ""}
              onChange={(e) => edit({ limit: Number(e.target.value) })}
            />
          </label>
        )}
        <label className={w.wide}>
          If missed by a minute
          <select
            value={draft.missed}
            onChange={(e) =>
              edit({ missed: e.target.value === "skip" ? "skip" : "latest" })
            }
          >
            <option value="latest">Run latest once</option>
            <option value="skip">Skip</option>
          </select>
        </label>
      </div>
      {!zone && <small>Choose a time zone from the list.</small>}
      <div className={s.row}>
        <label className={w.toggle}>
          <input
            type="checkbox"
            checked={now}
            onChange={(e) => immediate(e.target.checked)}
          />
          Start on save
        </label>
        <label className={w.toggle}>
          <input
            type="checkbox"
            checked={draft.notify}
            onChange={(e) => edit({ notify: e.target.checked })}
          />
          Desktop alert without name
        </label>
      </div>
      <div className={s.row}>
        <button className={s.primary} disabled={!valid || !zone || busy}>
          Review schedule
        </button>
        <button type="button" disabled={busy} onClick={() => finish(false)}>
          Discard
        </button>
      </div>
    </form>
  );
}
function Schedule({
  r,
  run,
  data,
  busy,
  reuse,
}: Controls & { r: Routine; busy: boolean; reuse: () => void }) {
  const [confirm, request] = useState(false);
  const control = (action: "pause" | "resume" | "cancel" | "delete") =>
    run(api.routineControl({ project: data.project, id: r.id, action }));
  const t = r.template;
  return (
    <article aria-label={t.title} className={w.record}>
      <div>
        <strong>{t.title}</strong>
        <em> · {r.state}</em>
        <small>
          {kinds[t.action.kind]} · {t.repeat} ·{" "}
          {t.missed === "skip" ? "Skip missed" : "Catch up once"}
          {t.notify ? " · Desktop alert" : ""}
        </small>
        {r.next !== null && (
          <div>
            {r.state === "paused" ? "Paused at" : "Next"} {wall(r.next, t.zone)}{" "}
            · {t.zone} · {r.remaining} left
          </div>
        )}
        {r.last && (
          <small>
            Last · {wall(r.last.due, t.zone)} {t.zone} · {r.last.result}
          </small>
        )}
        {t.action.kind === "team" && <Brief setup={t.action.setup} />}
      </div>
      <div className={s.row}>
        {r.state === "active" && (
          <button disabled={busy} onClick={() => control("pause")}>
            Pause routine
          </button>
        )}
        {r.state === "paused" && (
          <button disabled={busy} onClick={() => control("resume")}>
            Resume routine
          </button>
        )}
        <button disabled={busy} onClick={reuse}>
          Reuse
        </button>
        {r.next !== null || r.last?.result === "review" ? (
          <button
            className={s.danger}
            disabled={busy}
            onClick={() => control("cancel")}
          >
            Cancel routine
          </button>
        ) : confirm ? (
          <>
            <button
              className={s.danger}
              disabled={busy}
              onClick={() => control("delete")}
            >
              Delete routine and history
            </button>
            <button onClick={() => request(false)}>Keep</button>
          </>
        ) : (
          <button onClick={() => request(true)}>Remove</button>
        )}
      </div>
    </article>
  );
}
function Delivery({
  o,
  r,
  inbox,
  run,
  data,
  team,
  busy,
}: Props & { o: Occurrence; r: Routine; inbox: boolean }) {
  const review = (action: "read" | "checked" | "deny" | "prepare" | "close") =>
    run(api.routineReview({ project: data.project, id: o.id, action }));
  const t = r.template;
  return (
    <article className={w.record} aria-label={t.title}>
      <div>
        <strong>{t.title}</strong>
        <em> · {o.result === "review" ? "Needs approval" : o.result}</em>
        <small>
          {wall(o.due, t.zone)} · {t.zone}
          {o.alert !== "off" ? " · Alert " + o.alert : ""}
        </small>
        {o.result === "review" && t.action.kind === "team" ? (
          <Brief setup={t.action.setup} />
        ) : o.result === "uncertain" ? (
          <small>
            Check Team history for {o.team} before closing. Relay won't retry.
          </small>
        ) : (o.result === "delivered" && t.action.kind === "memory") ||
          o.result === "blocked" ||
          o.result === "skipped" ? (
          <div>{o.evidence}</div>
        ) : (
          o.team && <small>Team {o.team}</small>
        )}
        {o.alert === "uncertain" && (
          <small>
            Check system notifications. Relay won't resend this alert.
          </small>
        )}
      </div>
      <div className={s.row}>
        {o.result === "prepared" && o.team && (
          <button
            disabled={busy}
            onClick={async () => {
              if (o.team && (await run(api.teamOpen({ id: o.team })))) team();
            }}
          >
            Open team
          </button>
        )}
        {inbox &&
          (o.alert === "uncertain" ? (
            <button disabled={busy} onClick={() => review("checked")}>
              I checked notifications
            </button>
          ) : o.alert === "intent" ? (
            <small>Waiting for desktop</small>
          ) : o.result === "review" ? (
            <>
              <button
                className={s.approve}
                disabled={busy || r.state === "paused"}
                onClick={() => review("prepare")}
              >
                Prepare paused team
              </button>
              <button
                className={s.danger}
                disabled={busy}
                onClick={() => review("deny")}
              >
                Deny
              </button>
            </>
          ) : o.result === "uncertain" ? (
            <button disabled={busy} onClick={() => review("close")}>
              Close after inspection
            </button>
          ) : (
            <button disabled={busy} onClick={() => review("read")}>
              Mark read
            </button>
          ))}
      </div>
    </article>
  );
}
export function Routines(props: Props) {
  const { data, busy, tools } = props;
  const q = data.workflows;
  const [editor, edit] = useState<Template>();
  const [tab, select] = useState(q?.inbox.length ? "Inbox" : "Schedules");
  const title = useRef<HTMLHeadingElement>(null);
  const blocked =
    data.permissions?.mode === "Observe" ||
    data.permissions?.rules.some(
      (r) => r.tool === "routine" && r.kind === "deny",
    );
  useEffect(() => {
    if (!editor) title.current?.focus();
  }, [editor]);
  if (!q) return <p>Refresh to load routines.</p>;
  return (
    <>
      <div className={s.row + " " + w.heading}>
        <button onClick={tools} aria-label="Back to Tools">
          <ArrowLeft />
          <span>Tools</span>
        </button>
        <h1 className={s.fill} ref={title} tabIndex={-1}>
          {editor ? "New routine" : "Routines"}
        </h1>
        {!editor && (
          <button
            className={s.primary}
            disabled={busy || blocked}
            onClick={() => edit(blank())}
          >
            <Plus />
            New routine
          </button>
        )}
      </div>
      <small>
        Keep Relay open with this workspace selected. Routines run while
        minimized.
      </small>
      {blocked && (
        <p>Routines are blocked. Check execution permissions in Settings.</p>
      )}
      {editor ? (
        <Editor
          {...props}
          initial={editor}
          finish={(saved) => {
            edit(undefined);
            if (saved) select("Schedules");
          }}
        />
      ) : (
        <>
          <div className={w.tabs}>
            {["Inbox", "Schedules", "History"].map((v) => (
              <button
                key={v}
                aria-pressed={tab === v}
                onClick={() => select(v)}
              >
                {v}
                {v === "Inbox"
                  ? " " + q.inbox.length
                  : v === "Schedules"
                    ? " " + q.routines.length
                    : ""}
              </button>
            ))}
          </div>
          {tab === "Schedules" ? (
            q.routines.length ? (
              q.routines.map((r) => (
                <Schedule
                  key={r.id}
                  r={r}
                  {...props}
                  reuse={() =>
                    edit({
                      ...r.template,
                      start: wall(
                        Date.now() + 3600000,
                        r.template.zone,
                      ).replace(" ", "T"),
                    })
                  }
                />
              ))
            ) : (
              <p>Schedule a reminder or a memory check.</p>
            )
          ) : (
            <>
              {tab === "History" && (
                <small>
                  Latest 50 runs · Times use each routine’s time zone.
                </small>
              )}
              {tab === "Inbox" && !q.inbox.length && (
                <p>Your inbox is empty.</p>
              )}
              {tab === "History" && !q.history.length && <p>No runs yet.</p>}
              {(tab === "Inbox" ? q.inbox : q.history).map((o) => (
                <Delivery
                  key={o.id}
                  o={o}
                  {...props}
                  r={q.routines.find((r) => r.id === o.routine)!}
                  inbox={tab === "Inbox"}
                />
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}
