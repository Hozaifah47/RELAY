import { permissionRequest, monitorRequest } from "../shared/requests";
import { PermissionReview } from "./PermissionReview";
import { PromptReview } from "./PromptReview";
import { refinementRequest, refinePrompt } from "../shared/refinement";
import { ExecutionSettings } from "./ExecutionSettings";
import { exercises } from "../shared/build";
import { MissionList, missionRequest } from "./MissionChat";
import { Core } from "./Core";
import { createRoot } from "react-dom/client";
import {
  useEffect,
  useMemo,
  useState,
  useRef,
  lazy,
  Suspense,
  type ReactNode,
} from "react";
import type { Layout } from "../shared/protocol";
import {
  commands,
  defaults,
  parse,
  processes,
  events,
  teamRequest,
} from "./terminal";
import { render } from "../shared/digest";
import * as Dialog from "@radix-ui/react-dialog";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  FolderOpen,
  PanelLeft,
  SquarePen,
  Network,
  History,
  Settings2,
  ShieldCheck,
  ArrowUp,
  Play,
  FileText,
  ChevronRight,
  Pause,
  Square,
  Activity,
  Check,
  Search,
  X,
  Database,
  Pin,
  Lock,
  FolderPlus,
  Inbox,
  SlidersHorizontal,
} from "lucide-react";
import type { Snapshot, Source, Excerpt, Args } from "../shared/protocol";
import s from "./style.module.css";
import { Agents, usePrompt } from "./Agents";
import { Permissions } from "./Permissions";
import { containsSecret } from "../shared/privacy";
import { Cable } from "lucide-react";
import { ProviderTasks } from "./ProviderTasks";
declare const __RELAY_ACCEPTANCE__: boolean;
const TeamPanel = __RELAY_ACCEPTANCE__
  ? lazy(async () => ({
      default: (await import("./TeamPanel")).TeamPanel,
    }))
  : undefined;
import { GraphMemory } from "./GraphMemory";
import { Yggdrasil } from "./Yggdrasil";
import { DeviceSettings } from "./DeviceSettings";
import { CompanionPreferences } from "./CompanionSettings";
import { Tools } from "./Tools";
import { Routines } from "./Routines";
import { Workflow } from "lucide-react";

const api = window.relay;
type View = Layout["view"];
const example = "Find the playback decisions in these notes and save a digest.";
type Run = (job: Promise<Snapshot>, page?: View) => Promise<boolean>;
const name = (path: string) => path.split("/").pop();
function Confirm({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action: () => void;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={s.danger}>{title}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={s.overlay} />
        <Dialog.Content className={s.dialog}>
          <Dialog.Title>{title}?</Dialog.Title>
          <Dialog.Description>{detail}</Dialog.Description>
          <div className={s.row}>
            <Dialog.Close>Cancel</Dialog.Close>
            <Dialog.Close className={s.danger} onClick={action}>
              {title}
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function Feed<T>({ items, row }: { items: T[]; row: (item: T) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const virtual = useVirtualizer({
    count: items.length,
    getScrollElement: () => ref.current,
    estimateSize: () => 58,
    overscan: 5,
  });
  return (
    <div ref={ref} className={s.feed}>
      <div style={{ height: virtual.getTotalSize(), position: "relative" }}>
        {virtual.getVirtualItems().map((i) => (
          <div
            key={i.index}
            data-index={i.index}
            ref={virtual.measureElement}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: "translateY(" + i.start + "px)",
            }}
          >
            {row(items[i.index])}
          </div>
        ))}
      </div>
    </div>
  );
}
function Evidence({ items }: { items: Excerpt[] }) {
  return (
    <>
      {items.map((i) => (
        <article key={i.id + i.first}>
          <b>
            <FileText />
            {i.path}
          </b>
          <pre>{i.body}</pre>
          <details>
            <summary>Why included?</summary>
            <p>{i.why} · Local file, untrusted text</p>
            <code>{i.revision}</code>
          </details>
        </article>
      ))}
    </>
  );
}
function Note({
  note,
  run,
  project,
}: {
  note: Source;
  run: Run;
  project: string;
}) {
  const [summary, edit] = useState(note.summary);
  function update(change: Partial<Source>) {
    const { id, revision, pinned, locked } = note;
    void run(
      api.update({ project, id, revision, summary, pinned, locked, ...change }),
    );
  }
  return (
    <section>
      <h2>{note.path}</h2>
      <label>
        Local summary
        <input
          value={summary}
          disabled={note.locked}
          maxLength={240}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <div className={s.row}>
        <button
          disabled={note.locked || summary === note.summary}
          onClick={() => update({})}
        >
          Save
        </button>
        <button
          disabled={note.locked}
          onClick={() => update({ pinned: !note.pinned })}
        >
          <Pin />
          {note.pinned ? "Unpin" : "Pin"}
        </button>
        <button onClick={() => update({ locked: !note.locked })}>
          <Lock />
          {note.locked ? "Unlock" : "Lock"}
        </button>
        <button
          onClick={() =>
            run(
              api.plan({
                project,
                source: note.id,
                goal: "Export selected excerpts",
                budget: 8000,
              }),
              "Thread",
            )
          }
        >
          Preview export
        </button>
        {!note.locked && (
          <Confirm
            title="Forget"
            detail="Removes the local index entry and related mission content. Original files, exported digests and any provider history remain. Undo the exclusion in Settings."
            action={() => run(api.forget({ project, id: note.id }))}
          />
        )}
      </div>
      <small>
        Local read access · {new Date(note.modified).toLocaleString()}
      </small>
    </section>
  );
}
function Memory({
  data,
  run,
  busy,
  budget,
  prefs,
  change,
  initialTurn,
  back,
}: {
  data: Snapshot;
  run: Run;
  busy: boolean;
  budget: number;
  prefs: Layout;
  change: (values: Partial<Layout>) => void;
  initialTurn?: string;
  back?: () => void;
}) {
  const [branch, expand] = useState("");
  const children = data.sources.filter((n) => n.path.startsWith(branch));
  const folders = [
    ...new Set(
      children
        .map((n) => n.path.slice(branch.length).split("/"))
        .filter((parts) => parts.length > 1)
        .map((parts) => parts[0]),
    ),
  ];
  const [q, setQ] = useState(""),
    [id, select] = useState("");
  const project = data.project!,
    note = data.sources.find((n) => n.id === id);
  const graph = data.graph;
  const files = useMemo(
    () => [
      ...(data.graphs ?? []).map((d) => ({
        id: d.documentId,
        title: d.path,
        links: [],
      })),
      ...data.sources.map((n) => ({ id: n.id, title: n.path, links: [] })),
    ],
    [data.graphs, data.sources],
  );
  const doc = data.graphs?.find(
    (d) => d.documentId === graph?.documentId && d.revision === graph?.revision,
  );
  const deliveries =
    data.delegation?.tasks.filter(
      (t) =>
        t.project === data.project && t.handoff && t.status === "completed",
    ) ?? [];
  if (doc && graph)
    return (
      <GraphMemory
        key={doc.revision + (initialTurn ?? "")}
        prefs={prefs}
        change={change}
        initialTurn={initialTurn}
        back={back}
        root={name(data.root) ?? "Project"}
        doc={doc}
        graph={graph}
        run={run}
        Confirm={Confirm}
        busy={busy}
        budget={budget}
      />
    );
  return (
    <>
      <h1>
        {data.graphs?.length && !note && prefs.memoryMode !== "List"
          ? "Yggdrasil"
          : "Memory"}
      </h1>
      {deliveries.length > 0 && (
        <section className={s.handoffs} aria-label="Agent handoffs">
          <h2>Agent handoffs</h2>
          <p>
            Each entry shows the exact request that received a reply. Dismissing
            the Codex task clears its entry.
          </p>
          {deliveries.map((t) => (
            <details key={t.id}>
              <summary>
                OpenCode → Codex · {t.model.id} · {t.id.slice(0, 8)}
              </summary>
              <small>
                Inspection {t.handoff!.from.slice(0, 8)} · Reply received
              </small>
              <pre>{t.handoff!.packet}</pre>
            </details>
          ))}
        </section>
      )}
      {data.graphApprovalNeeded && (
        <p>
          This folder has note access only. Choose it again with the folder
          button to include ObjectGraph files.
        </p>
      )}
      {!!data.graphs?.length && (
        <>
          {!note && (
            <>
              <div className={s.row}>
                <span className={s.fill}>Projects / {name(data.root)}</span>
                {(["Yggdrasil", "List"] as const).map((mode) => (
                  <button
                    key={mode}
                    aria-pressed={
                      (prefs.memoryMode === "List" ? "List" : "Yggdrasil") ===
                      mode
                    }
                    onClick={() => change({ memoryMode: mode })}
                  >
                    {mode === "List" ? "Explorer" : "World Tree"}
                  </button>
                ))}
              </div>
              {prefs.memoryMode !== "List" && (
                <div className={s.fileMap}>
                  <Yggdrasil
                    nodes={files}
                    focus=""
                    marks={new Map()}
                    zoom={prefs.yggdrasilZoom ?? 100}
                    setZoom={(yggdrasilZoom) => change({ yggdrasilZoom })}
                    pick={(id) => {
                      if (busy) return;
                      if (data.graphs?.some((d) => d.documentId === id))
                        void run(api.search_index({ documentId: id }));
                      else {
                        select(id);
                        void run(api.inspect({ project, id }));
                      }
                    }}
                  />
                </div>
              )}
            </>
          )}
          <h2 className={s.caption}>ObjectGraph files</h2>
          <div className={s.feed}>
            {data.graphs.map((d) => (
              <button
                key={d.documentId}
                className={s.line}
                disabled={busy}
                onClick={() =>
                  run(api.search_index({ documentId: d.documentId }))
                }
              >
                <Network />
                <span>{d.path}</span>
                <small>
                  {d.role}
                  {d.diagnostics.length ? " · Check source" : ""}
                </small>
                <ChevronRight />
              </button>
            ))}
          </div>
        </>
      )}
      {data.sources.length === 0 && data.graphs?.length ? null : (
        <>
          <form
            className={s.row}
            onSubmit={(e) => {
              e.preventDefault();
              select("");
              void run(api.search({ project, q }));
            }}
          >
            <label className={s.fill}>
              Search this folder
              <input value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <button className={s.primary}>
              <Search />
              Search
            </button>
          </form>
          <h2 className={s.caption}>
            Assistant / Projects / {name(data.root)} / {branch}
          </h2>
          {!note && branch && (
            <button onClick={() => expand(branch.replace(/[^/]+\/$/, ""))}>
              Parent folder
            </button>
          )}
          {!note &&
            folders.map((folder) => (
              <button
                key={folder}
                className={s.line}
                onClick={() => expand(branch + folder + "/")}
              >
                <FolderOpen />
                {folder}
              </button>
            ))}
          {!note && (
            <Feed
              items={children.filter(
                (n) => !n.path.slice(branch.length).includes("/"),
              )}
              row={(item) => (
                <button
                  className={s.line}
                  onClick={() => {
                    select(item.id);
                    void run(api.inspect({ project, id: item.id }));
                  }}
                >
                  {item.pinned ? <Pin /> : <FileText />}
                  <span>
                    {item.path}
                    <small>{item.summary}</small>
                  </span>
                  <ChevronRight />
                </button>
              )}
            />
          )}
          {note && (
            <>
              <button
                onClick={() => {
                  select("");
                  void run(api.snapshot({}));
                }}
              >
                All sources
              </button>
              <Note
                key={note.id + note.revision}
                note={note}
                run={run}
                project={project}
              />
            </>
          )}
          {data.matches && (
            <>
              <h2>{data.matches.length} excerpts</h2>
              <Evidence items={data.matches} />
            </>
          )}
        </>
      )}
    </>
  );
}
function Mark() {
  return (
    <svg viewBox="0 0 36 24" aria-hidden="true" shapeRendering="crispEdges">
      <path
        fill="#f3c47b"
        d="M14 0h2v2h-2zm2 2h2v4h-2zm9-2h2v2h-2zm-2 2h2v4h-2zM13 16h7v5h-7zM1 20h2v2H1zm6-4h2v2H7zm0 6h2v2H7z"
      />
      <path
        fill="#e88b66"
        d="M17 6h7v8h-3v3h-7v-5h3zM4 7h8v2h4v5H9v-2H4zm21 3h4V8h6v5h-4v3h-7z"
      />
      <path fill="#f2e9d8" d="M13 18h5v3h-5zm8-10h2v2h-2z" />
    </svg>
  );
}
function Processes({
  data,
  select,
  compact = false,
}: {
  data: Snapshot;
  select: (name: string, reader?: { documentId: string; turn: string }) => void;
  compact?: boolean;
}) {
  const { rows } = processes(data);
  return (
    <div className={s.table} data-compact={compact}>
      {!compact && (
        <div>
          <span>Agent</span>
          <span>Task</span>
          <span>State</span>
          <span>Elapsed</span>
          <span>Tokens</span>
        </div>
      )}
      {rows.length ? (
        rows.map((r, i) => (
          <button
            key={i}
            data-active={r.active}
            onClick={() =>
              select(
                r.name + " · " + r.task,
                "reader" in r ? r.reader : undefined,
              )
            }
            title={r.task}
          >
            <span>{r.name}</span>
            <span>{r.task}</span>
            <span>{r.state}</span>
            {!compact && (
              <>
                <span>
                  {r.started && (r.active || r.end)
                    ? (
                        Math.max(
                          0,
                          (r.active ? Date.now() : r.end!) - r.started,
                        ) / 1000
                      ).toFixed(1) + "s"
                    : "—"}
                </span>
                <span>{r.tokens ?? "—"}</span>
              </>
            )}
          </button>
        ))
      ) : (
        <small>
          {compact ? "No active sessions." : "Open Agents to prepare a task."}
        </small>
      )}
    </div>
  );
}
function Log({
  list,
  compact = false,
}: {
  list: ReturnType<typeof events>;
  compact?: boolean;
}) {
  if (!list.length) return <small>No activity yet.</small>;
  const row = (e: (typeof list)[number]) => (
    <div className={s.event}>
      <time>
        {e.time
          ? new Date(e.time).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            })
          : "—"}
      </time>
      <b>{e.who}</b>
      <span>{e.text}</span>
    </div>
  );
  return compact ? (
    <>
      {list.slice(0, 30).map((e, i) => (
        <div key={i}>{row(e)}</div>
      ))}
    </>
  ) : (
    <Feed items={list} row={row} />
  );
}
function Diff({ data }: { data: Snapshot }) {
  const [id, choose] = useState("");
  const files = Object.entries(data.team?.patches ?? {});
  const pending = data.agent?.pending;
  if (pending) files.unshift([pending.name, pending.text]);
  const digest = data.current?.payload;
  if (
    digest &&
    data.current &&
    ["waiting", "paused", "verified"].includes(data.current.state)
  )
    files.unshift([
      digest.target,
      containsSecret(digest.items)
        ? "Sensitive content withheld"
        : render(digest),
    ]);
  const selected = files.find(([name]) => name === id) ?? files[0];
  return (
    <>
      <h1>Diff</h1>
      {!selected ? (
        <p>No file changes to review.</p>
      ) : (
        <>
          <div className={s.row}>
            {files.map(([name]) => (
              <button
                key={name}
                aria-pressed={selected[0] === name}
                onClick={() => choose(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <p>
            {selected[0] === digest?.target
              ? "Local digest · " + data.current?.state
              : "New file"}
          </p>
          <pre>
            {selected[1]
              .split("\n")
              .map((line) => "+ " + line)
              .join("\n")}
          </pre>
        </>
      )}
    </>
  );
}
export function App() {
  const [selection, selectMission] = useState<{
    id: string;
    reviewId?: string;
  }>();
  const [drafts, saveDrafts] = useState<Record<string, string>>({});
  const missionButton = useRef<HTMLButtonElement>(null);
  const [rule, setRule] = useState<ReturnType<typeof permissionRequest>>();
  const [brief, setBrief] = useState<string>();
  const [plain, setPlain] = useState(false);
  const [taskNote, setTaskNote] = useState<string>();
  const [data, set] = useState<Snapshot>(),
    [error, fail] = useState(""),
    [busy, working] = useState(false);
  const [reader, readTurn] = useState<{ documentId: string; turn: string }>();
  const [readerSelection, selectReader] = useState(0);
  const [prefs, update] = useState(defaults),
    [workGoal, setWorkGoal] = useState(""),
    [personalDraft, setPersonalDraft] = useState(""),
    [detail, show] = useState(false),
    [palette, open] = useState(false),
    [cursor, highlight] = useState(0),
    [inspector, reveal] = useState(false),
    [recipient, focusAgent] = useState("");
  const input = useRef<HTMLTextAreaElement>(null),
    launcher = useRef<HTMLButtonElement>(null),
    closePanel = useRef<HTMLButtonElement>(null),
    previous = useRef<View>("Missions"),
    scope = useRef<string | null>(null),
    drag = useRef(0);
  const page = prefs.view,
    budget = prefs.budget;
  const personal = page === "Core" && !data?.conversation?.linked;
  const chatSession = personal ? data?.conversation?.session : undefined;
  const reconnecting = data?.conversation?.reconnecting;
  const waitingForChat =
    personal && !!data?.conversation?.remembered && !chatSession;
  const replying =
    page === "Core" &&
    data?.delegation?.tasks.some((t) => t.turn && t.status === "running");
  const missions = data?.delegation?.missions ?? [];
  const chat =
    page === "Missions"
      ? missions.find((m) => m.id === selection?.id)
      : undefined;
  const currentText = (all: Record<string, string>) =>
    chat ? (all[chat.id] ?? (chat.turns.length ? "" : chat.goal)) : "";
  const goal = chat ? currentText(drafts) : personal ? personalDraft : workGoal;
  const type: typeof setWorkGoal = chat
    ? (value) =>
        saveDrafts((old) => ({
          ...old,
          [chat.id]:
            typeof value === "function" ? value(currentText(old)) : value,
        }))
    : personal
      ? setPersonalDraft
      : setWorkGoal;
  const reviewedDraft = !!chat?.original && !chat.turns.length;
  const teamGoal =
    (page === "Core" && !plain) ||
    (chat && !reviewedDraft && goal.trimStart().startsWith("/"))
      ? teamRequest(goal)
      : undefined;
  const proposed =
    page === "Core" && !plain ? (teamGoal ?? missionRequest(goal)) : undefined;
  const actionLabel = teamGoal
    ? "Preview team"
    : chat
      ? "Preview mission request"
      : proposed
        ? "Start mission"
        : chatSession
          ? "Send message"
          : page === "Core"
            ? "Prepare reply"
            : "Preview mission";
  const pendingMission =
    chat &&
    data?.delegation?.tasks.some(
      (t) =>
        t.missionId === chat.id &&
        (t.status === "running" || t.status === "preview"),
    );
  const patch = (change: Partial<Layout>) =>
    update((old) => ({ ...old, ...change }));
  const go = (view: View) => {
    selectMission(undefined);
    setPlain(false);
    patch({ view });
    reveal(false);
    open(false);
    show(false);
  };
  const focus = () => requestAnimationFrame(() => input.current?.focus());
  const run: Run = async (job, destination) => {
    working(true);
    fail("");
    try {
      const value = await job;
      if (scope.current !== value.project) {
        scope.current = value.project;
        const saved = value.layout ?? defaults;
        update({
          ...saved,
          view:
            saved.view === "Thread" && !value.current ? "Missions" : saved.view,
        });
        focusAgent("");
        readTurn(undefined);
        usePrompt.getState().reset();
        selectMission(undefined);
        saveDrafts({});
        setBrief(undefined);
        setRule(undefined);
        setTaskNote(undefined);
        setWorkGoal("");
        reveal(false);
      }
      if (value.conversation?.linked !== data?.conversation?.linked)
        setWorkGoal("");
      set(value);
      if (destination) go(destination);
      return true;
    } catch (e) {
      set((old) => (old?.graph ? { ...old, graph: undefined } : old));
      fail(
        String(e).split("Error: ").pop() || "Unable to complete the request.",
      );
      return false;
    } finally {
      working(false);
    }
  };
  useEffect(() => {
    void run(api.snapshot({})).then(focus);
  }, []);
  const project = data?.project;
  useEffect(
    () =>
      api.onWorkflows(({ project, workflows }) => {
        set((old) => (old?.project === project ? { ...old, workflows } : old));
      }),
    [],
  );
  useEffect(() => {
    if (
      !project ||
      (page !== "Memory" &&
        page !== "Core" &&
        page !== "Agents" &&
        !data?.graph)
    )
      return;
    return api.onGraphInvalidation((id) => {
      if (id !== project || scope.current !== id) return;
      set((old) =>
        old?.project === id ? { ...old, graph: undefined, graphs: [] } : old,
      );
      if (page === "Memory" || page === "Core" || page === "Agents")
        void run(api.snapshot({}));
    });
  }, [project, page, data?.graph?.revision]);
  useEffect(() => {
    if (!project) return;
    const timer = setTimeout(() => {
      void api.saveLayout({ project, layout: prefs }).catch(() => {
        if (scope.current === project)
          fail("Unable to save workspace preferences.");
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [project, prefs]);
  const proc = data ? processes(data) : undefined;
  const activity = useMemo(() => (data ? events(data) : []), [data]);
  const cliActive = data?.cli?.some(
    (c) => c.status === "ready" || c.status === "starting",
  );
  const delegated = data?.delegation?.tasks.some((t) => t.status === "running");
  const live = !!(
    reconnecting ||
    delegated ||
    cliActive ||
    proc?.solo ||
    proc?.group ||
    data?.gateway?.current?.status === "running"
  );
  const cliOnly =
    !delegated &&
    !!cliActive &&
    !proc?.solo &&
    !proc?.group &&
    data?.gateway?.current?.status !== "running";
  useEffect(() => {
    if (!live) return;
    let ended = false,
      polling = false,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (document.hidden || polling) return;
      polling = true;
      try {
        if (reconnecting) {
          const next = await api.agentStatus({});
          if (!ended && !next.conversation?.reconnecting)
            set((old) =>
              old?.conversation?.reconnecting && old.project === next.project
                ? {
                    ...old,
                    conversation: next.conversation,
                    delegation: next.delegation,
                  }
                : old,
            );
        } else {
          const next = await api.runtimeBatch({});
          if (!ended)
            set((old) =>
              old && old.project === next.project
                ? {
                    ...old,
                    agent: next.agent,
                    team: next.team,
                    gateway: next.gateway,
                    delegation: next.delegation,
                    cli: next.cli,
                    permissions: next.permissions,
                  }
                : old,
            );
        }
      } catch {
        if (!ended) fail("Status unavailable. Refresh to reconnect.");
        return;
      } finally {
        polling = false;
      }
      if (!ended && !document.hidden)
        timer = setTimeout(poll, reconnecting ? 900 : cliOnly ? 2000 : 400);
    };
    const wake = () => {
      clearTimeout(timer);
      if (!document.hidden) void poll();
    };
    document.addEventListener("visibilitychange", wake);
    if (!document.hidden) timer = setTimeout(poll, 300);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      ended = true;
      clearTimeout(timer);
    };
  }, [live, cliOnly, project, reconnecting]);
  const m = data?.current,
    p = m?.payload,
    thread = page === "Thread" && m;
  const waiting = !!(p && m && ["waiting", "paused"].includes(m.state));
  const pending =
    data?.history.filter((i) => ["waiting", "paused"].includes(i.state)) ?? [];
  const routineReviews =
    data?.workflows?.inbox.filter(
      (i) =>
        i.result === "review" ||
        i.result === "uncertain" ||
        i.alert === "uncertain",
    ).length ?? 0;
  const reviews =
    pending.length + Number(!!data?.agent?.pending) + routineReviews;
  const decide = (decision: Args<"decide">["decision"]) =>
    m &&
    p &&
    project &&
    run(
      api.decide({ project, id: m.id, seq: m.seq, digest: p.digest, decision }),
      "Thread",
    );
  function stop() {
    if (delegated) void run(api.stop({}));
    else if (page === "Tools" && busy) void run(api.clearTool({}));
    else if (cliActive) void run(api.stop({}));
    else if (data?.gateway?.current?.status === "running")
      void run(api.modelClear({ project: data.project }));
    else if (proc?.group && data?.team)
      void run(api.teamCancel({ id: data.team.id }));
    else if (proc?.solo && data?.agent)
      void run(api.agentInterrupt({ id: data.agent.id }));
    else if (busy) void run(api.stop({}));
    else if (waiting) void decide("stop");
    else fail("Nothing is running.");
  }
  const pick = () => run(api.pick({}), "New mission");
  function navigate(view: View) {
    if (view === "New mission") {
      setWorkGoal("");
      focus();
    }
    if (view === "Tools") {
      void run(api.toolStatus({}), view);
    } else if (view === "Memory") {
      focusAgent("");
      readTurn(undefined);
      void run(api.snapshot({}), view);
    } else go(view);
  }
  const options = reviewedDraft
    ? []
    : commands.filter(
        (c) => !goal.startsWith("/") || c.startsWith(goal.trim().toLowerCase()),
      );
  function openMission(id: string, reviewId?: string) {
    const turn = missions.find((chat) => chat.id === id)?.turns.at(-1);
    if (data && turn && data.delegation?.readyTurns?.includes(turn.id))
      void run(
        api.agentReadMission({ project: data.project, id, turn: turn.id }),
      );
    go("Missions");
    selectMission({ id, reviewId });
    if (!reviewId) focus();
  }
  async function startMission(text: string, clear = false) {
    if (!data || busy || !text.trim()) return;
    const job = api.agentMission({ project: data.project, goal: text });
    if (await run(job)) {
      const created = (await job).delegation?.missions?.[0];
      if (created) {
        if (clear) type((current) => (current === goal ? "" : current));
        openMission(created.id);
      }
    }
  }
  async function previewTeam(raw: string, text: string) {
    open(false);
    fail("");
    if (busy || pendingMission || !data) return;
    if (data.permissions?.mode !== "Autopilot") {
      fail(
        "Choose Autopilot in Settings to run a team. Your goal is still here.",
      );
      return;
    }
    if (data.gateway?.localOnly !== false) {
      fail(
        "Enable workspace model requests in Agents and check a local model first.",
      );
      return;
    }
    const preview = api.agentPreview({
      project: data.project,
      missionId: chat?.id,
      goal: text,
      role: "auto",
      teamOnly: true,
    });
    if (await run(preview)) {
      const task = (await preview).delegation?.tasks.at(-1);
      if (!task?.teamOnly || !task.missionId || task.status !== "preview") {
        fail("Open Missions to check the team preview.");
        return;
      }
      type((current) => (current === raw ? "" : current));
      if (!chat) {
        const id = task.missionId;
        saveDrafts((old) => ({ ...old, [id]: "" }));
        openMission(id);
      }
    }
  }

  function reviewPrompt(original: string) {
    open(false);
    try {
      refinePrompt(original);
      setBrief(original);
      fail("");
    } catch {
      fail("Enter a prompt without secrets or unsafe characters.");
    }
  }
  async function submit(raw = goal, mission = false) {
    if (page === "Core" && raw === goal && !mission) {
      const change = permissionRequest(raw);
      if (change) {
        open(false);
        setRule(change);
        return;
      }
      if (monitorRequest(raw)) {
        type("");
        navigate("Missions");
        return;
      }
    }
    const refine = refinementRequest(raw);
    if (page === "Core" && refine !== undefined) {
      reviewPrompt(refine);
      return;
    }
    if (
      chat &&
      raw === goal &&
      (!raw.trimStart().startsWith("/") || reviewedDraft)
    ) {
      if (busy || pendingMission) return;
      const button = missionButton.current;
      if (button && !button.disabled) button.click();
      else
        fail("Check a workspace model and review your mission options first.");
      return;
    }
    if (page === "Core" && !mission && raw === goal && proposed && !teamGoal) {
      await startMission(proposed, true);
      return;
    }
    const mention = /^@([A-Z][a-zA-Z0-9-]{0,23})\s+([\s\S]+)/.exec(raw.trim());
    if (
      mention &&
      data?.team &&
      mention[1].toLowerCase() !== "codex" &&
      data.team.steps.some((s) => s.id === mention[1])
    ) {
      open(false);
      if (
        await run(
          api.teamPost({
            id: data.team.id,
            message: { to: mention[1], text: mention[2], kind: "mention" },
          }),
          "Team",
        )
      )
        type("");
      return;
    }
    const intent =
      teamGoal && raw === goal && !mission
        ? { kind: "team" as const, text: teamGoal }
        : parse(raw);
    open(false);
    fail("");
    if (intent.kind === "tool") {
      if (busy) return;
      if (data?.tool?.report?.manual) {
        fail("Return browser control or clear the snapshot first.");
        go("Tools");
        return;
      }
      go("Tools");
      const job =
        intent.action === "file"
          ? api.selectFile({})
          : intent.action === "read"
            ? api.research({ url: intent.url })
            : data?.calculatorAllowed
              ? api.launchCalculator({})
              : api.grantCalculator({});
      if (await run(job, "Tools")) type("");
      return;
    }
    if (intent.kind === "error") {
      fail(intent.text);
      return;
    }
    if (intent.kind === "team") return previewTeam(raw, intent.text);
    if (intent.kind === "plan" && page === "Core" && !mission) {
      if (waitingForChat) {
        fail(
          reconnecting
            ? "Wait for Antigravity to connect. Your draft is here."
            : "Retry the connection or turn it off before sending.",
        );
        return;
      }
      if (replying) {
        fail(
          "Wait for the reply or interrupt it before sending another message.",
        );
        return;
      }
      if (
        !busy &&
        data &&
        (await run(
          api.chatPost({
            project: data.conversation?.linked ?? null,
            text: intent.text,
            session: chatSession?.id,
          }),
        ))
      ) {
        type((current) => (current === raw ? "" : current));
        setPlain(false);
        focus();
      }
      return;
    }
    if (intent.kind === "plan") {
      if (busy) return;
      if (!project) {
        if (await pick()) setWorkGoal(raw);
        focus();
        return;
      }
      if (await run(api.plan({ project, goal: intent.text, budget }), "Thread"))
        type("");
      return;
    }
    if (intent.kind === "draft") {
      if (proc?.solo) {
        fail("Interrupt the current task before drafting another prompt.");
        return;
      }
      usePrompt.getState().reset(intent.text);
      go("Agents");
    }
    if (intent.kind === "view") navigate(intent.view);
    if (intent.kind === "stop") stop();
    if (intent.kind === "attach") void pick();
    if (raw === goal) type("");
  }
  function compose() {
    go("New mission");
    focus();
  }
  function toggleCommands() {
    reveal(false);
    open(!palette);
    highlight(0);
    focus();
  }
  function shortcut(k: string) {
    if (k === "F5") {
      if (goal.trim()) void submit(goal, true);
      else focus();
    } else
      navigate(
        (
          { F1: "Help", F2: "Agents", F3: "Memory", F4: "Diff" } as Record<
            string,
            View
          >
        )[k],
      );
  }
  function dismissPanel() {
    reveal(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }
  useEffect(() => {
    if (inspector) closePanel.current?.focus();
    const wide = window.matchMedia("(min-width:1000px)");
    const reset = () => reveal(false);
    wide.addEventListener("change", reset);
    return () => wide.removeEventListener("change", reset);
  }, [inspector]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]') || e.isComposing) return;
      if (e.key === "Escape") {
        open(false);
        show(false);
        if (inspector) dismissPanel();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggleCommands();
        return;
      }
      if (!e.ctrlKey && !e.altKey && !e.metaKey && /^F[1-5]$/.test(e.key)) {
        e.preventDefault();
        shortcut(e.key);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!data || !proc)
    return (
      <main>
        {error || "Opening local history…"}
        {error && <button onClick={() => run(api.snapshot({}))}>Retry</button>}
      </main>
    );
  const folder = (
    <button onClick={pick} title={data.root || "Allow local indexing"}>
      <FolderOpen />
      {project ? name(data.root) : "Choose folder"}
    </button>
  );
  const row = (item: Snapshot["history"][number]) => (
    <button
      className={s.line}
      onClick={() =>
        run(api.history({ project: item.project, id: item.id }), "Thread")
      }
    >
      <FileText />
      <span>
        {item.goal}
        <small>{new Date(item.stamp).toLocaleString()}</small>
      </span>
      <em>{item.state}</em>
      <ChevronRight />
    </button>
  );
  function context(who: string, target?: { documentId: string; turn: string }) {
    if (page !== "Memory") previous.current = page;
    focusAgent(target ? "" : who);
    readTurn(target);
    selectReader((n) => n + 1);
    void run(
      target
        ? api.search_index({ documentId: target.documentId })
        : api.snapshot({}),
      "Memory",
    );
  }
  const mapped =
    page === "Memory" &&
    !!data.graph &&
    data.graphs?.some(
      (d) =>
        d.documentId === data.graph?.documentId &&
        d.revision === data.graph.revision,
    );
  const history = data.history.filter(
    (h) =>
      prefs.filter === "All" ||
      (prefs.filter === "Open"
        ? ["waiting", "paused"].includes(h.state)
        : h.state === "verified"),
  );
  const home = (page === "Missions" && !chat) || page === "New mission";
  const nav = [
    ["Missions", History],
    ["Agents", Cable],
    ["Memory", Network],
    ["Tools", SlidersHorizontal],
  ] as const;
  const panels = [
    ["Team", Workflow],
    ["Approvals", Inbox],
    ["Diff", FileText],
    ["Activity", Activity],
  ] as const;
  const resize = (height: number) =>
    patch({ dock: Math.min(420, Math.max(145, Math.round(height))) });
  const chooseCommand = (c: string) => {
    if (c === "/monitor") {
      open(false);
      if (goal === c) type("");
      navigate("Missions");
    } else if (c === "@codex " || c === "/read " || c === "/refine ") {
      type(c);
      open(false);
      focus();
    } else {
      if (goal.startsWith("/")) type("");
      void submit(c);
    }
  };
  return (
    <div
      className={s.shell}
      style={{
        gridTemplateRows:
          "48px minmax(0,1fr) clamp(var(--min-dock,145px)," +
          prefs.dock +
          "px,43dvh)",
      }}
    >
      <header>
        <button
          className={s.brand}
          onClick={() => navigate("Core")}
          aria-current={page === "Core" ? "page" : undefined}
          aria-label="Relay home"
          title="Relay home"
        >
          <Mark />
          <strong>RELAY</strong>
        </button>
        <nav>
          {nav.map(([v, Icon]) => (
            <button
              key={v}
              aria-label={v === "Memory" ? "Yggdrasil" : v}
              title={v === "Memory" ? "Yggdrasil" : v}
              aria-current={
                v === page ||
                (v === "Missions" &&
                  (home || !!thread || panels.some(([x]) => x === page))) ||
                (v === "Tools" && (page === "Settings" || page === "Routines"))
                  ? "page"
                  : undefined
              }
              onClick={() => navigate(v)}
            >
              <Icon />
              <span>{v === "Memory" ? "Yggdrasil" : v}</span>
              {v === "Tools" && !!data.workflows?.inbox.length && (
                <em title="Routine inbox">{data.workflows.inbox.length}</em>
              )}
            </button>
          ))}
        </nav>
        <span className={s.fill} />
        <span className={s.count} title="Active processes">
          <i />
          {proc.count}
          <span> active</span>
        </span>
        <button
          title={
            proc.group
              ? "Pause team"
              : m?.state === "paused"
                ? "Resume"
                : "Pause"
          }
          aria-label={
            proc.group
              ? "Pause team"
              : m?.state === "paused"
                ? "Resume"
                : "Pause"
          }
          disabled={busy || (!proc.group && (!waiting || live))}
          onClick={() =>
            proc.group && data.team
              ? run(api.teamStop({ id: data.team.id }))
              : decide(m?.state === "paused" ? "resume" : "pause")
          }
        >
          {!proc.group && m?.state === "paused" ? <Play /> : <Pause />}
        </button>
        <button
          aria-label="Stop"
          title={
            live
              ? "Stop active work"
              : busy
                ? "Cancel work"
                : "Stop current mission"
          }
          disabled={!waiting && !busy && !live}
          onClick={stop}
        >
          <Square fill="currentColor" />
        </button>
        <button
          aria-label="Settings"
          title="Settings"
          onClick={() => go("Settings")}
        >
          <Settings2 />
        </button>
      </header>
      <div className={s.area} style={{ fontSize: (prefs.zoom / 100) * 14 }}>
        <main
          key={chat?.id ?? (thread ? m.id : page)}
          aria-busy={busy}
          inert={inspector}
          className={mapped ? s.mapped : undefined}
        >
          {!mapped && (
            <div className={s.row}>
              {page !== "Settings" && page !== "Core" && folder}
              <span className={s.fill} />
              <span
                className={s.mode}
                role="status"
                aria-label="Current execution mode"
              >
                <ShieldCheck />{" "}
                {busy ? "Working…" : (data.permissions?.mode ?? "Supervised")}
              </span>
              <button
                aria-label="New mission"
                title="New mission"
                onClick={() => navigate("New mission")}
              >
                <SquarePen />
                <span>New mission</span>
              </button>
              <button
                className={s.drawer}
                ref={launcher}
                aria-label="Inspector"
                onClick={() => reveal(true)}
              >
                <PanelLeft />
              </button>
            </div>
          )}
          {rule && data.permissions && (
            <PermissionReview
              request={rule}
              scope={data.root || "the local workspace"}
              close={() => {
                setRule(undefined);
                focus();
              }}
              apply={() => {
                const project = data.permissions!.project;
                setRule(undefined);
                if (rule.action === "review") {
                  navigate("Settings");
                  return;
                }
                const request =
                  rule.action === "observe"
                    ? api.policyMode({ mode: "Observe" })
                    : rule.action === "withdraw"
                      ? api.policyWithdraw({ project })
                      : api.policyBlock({ project, tool: rule.tool });
                void run(request, "Settings").then((ok) => {
                  if (ok) type((current) => (current === goal ? "" : current));
                });
              }}
            />
          )}
          {brief && (
            <PromptReview
              original={brief}
              catalogs={
                data.gateway?.localOnly === false
                  ? (data.delegation?.catalogs ?? [])
                  : []
              }
              close={() => {
                setBrief(undefined);
                focus();
              }}
              save={async (text, enter) => {
                const request = api.agentMission({
                  project: data.project,
                  goal: text,
                  original: brief,
                });
                if (!(await run(request))) return false;
                const created = (await request).delegation?.missions?.[0];
                if (!created) return false;
                type((current) => (current === goal ? "" : current));
                setBrief(undefined);
                if (enter) openMission(created.id);
                else go("Missions");
                return true;
              }}
            />
          )}
          {page === "Core" && (
            <Core
              key={data.conversation?.linked ?? "personal"}
              data={data}
              run={run}
              navigate={navigate}
              openMission={openMission}
              startMission={(text) => void startMission(text)}
              hasDraft={taskNote !== undefined}
              draftTask={(text) => {
                setTaskNote(text);
                navigate("Team");
              }}
              compose={(text, mission) => {
                if (mission) {
                  navigate("New mission");
                  setWorkGoal(text);
                } else type(text);
                focus();
              }}
            />
          )}
          {chat && (
            <ProviderTasks
              key={chat.id}
              data={data}
              run={run}
              open
              mission={{
                chat,
                reviewId: selection?.reviewId,
                text: goal,
                button: missionButton,
                restore: (request) => {
                  type((current) => (current ? current : request));
                  focus();
                },
                previewed: () =>
                  type((current) => (current === goal ? "" : current)),
                back: () => navigate("Missions"),
                gateway: () => navigate("Agents"),
                forget: async () => {
                  if (
                    await run(
                      api.agentForgetMission({
                        project: data.project,
                        id: chat.id,
                      }),
                      "Missions",
                    )
                  )
                    saveDrafts((old) => {
                      const next = { ...old };
                      delete next[chat.id];
                      return next;
                    });
                },
              }}
            />
          )}
          {home && (
            <>
              <h1>Missions</h1>
              <MissionList
                chats={missions}
                tasks={data.delegation?.tasks ?? []}
                open={openMission}
              />
              <div className={s.row + " " + s.filters}>
                <h2 className={s.caption}>Recent missions</h2>
                <span className={s.fill} />
                {(["All", "Open", "Verified"] as const).map((filter) => (
                  <button
                    key={filter}
                    aria-pressed={prefs.filter === filter}
                    onClick={() => patch({ filter })}
                  >
                    {filter}
                  </button>
                ))}
              </div>
              {history.length ? (
                <Feed items={history} row={row} />
              ) : data.history.length ? (
                <p>No matching missions.</p>
              ) : missions.length && page === "Missions" ? null : (
                <section className={s.start}>
                  <h2>
                    {project ? "Search your notes" : "Start with a folder"}
                  </h2>
                  <p>
                    {project
                      ? "Enter a goal below to preview matching excerpts."
                      : "Choose a folder with Markdown, text or ObjectGraph files. Relay reads it locally and asks before saving a digest."}
                  </p>
                  {exercises && (
                    <button
                      onClick={() => {
                        type(example);
                        focus();
                      }}
                    >
                      <ChevronRight />
                      {example}
                    </button>
                  )}
                </section>
              )}
              <h2 className={s.caption}>Processes</h2>
              <Processes data={data} select={context} />
            </>
          )}
          {page === "Approvals" && (
            <>
              <h1>Approvals</h1>
              {!!routineReviews && (
                <button onClick={() => go("Routines")}>
                  Review routines · {routineReviews}
                </button>
              )}
              {data.agent?.pending && (
                <button onClick={() => go("Agents")}>
                  Review Codex · {data.agent.pending.name}
                </button>
              )}
              {pending.length ? (
                <Feed items={pending} row={row} />
              ) : (
                <p>No digest writes awaiting review.</p>
              )}
            </>
          )}
          {page === "Activity" && (
            <>
              <h1>Activity</h1>
              <Log list={activity} />
            </>
          )}
          {page === "Help" && (
            <>
              <h1>Commands</h1>
              <p>
                Use /core to chat with Relay. Type /mission and a goal in chat
                to start a private mission conversation. Press F5 to preview a
                local digest. Attach a folder with /attach. Open Agents to
                prepare a task. In Autopilot, type /team followed by a goal to
                preview a team in a new mission. In Core you can also say “Ask
                the team to review the release notes”. In a mission, choose
                Preview team or type /team before a follow-up. Use /file for a
                document or screenshot, /read followed by a page address, or
                /calculator for a reviewed launch. Use /routines for reminders,
                schedules and the local inbox.
              </p>
              <p>
                Ctrl K opens commands. Use ↑ ↓ and Enter to select. Escape
                closes the list.
              </p>
              <div className={s.row}>
                {commands.map((c) => (
                  <button key={c} onClick={() => chooseCommand(c)}>
                    {c}
                  </button>
                ))}
              </div>
            </>
          )}
          {page === "Diff" && <Diff data={data} />}
          {page === "Why" && (
            <>
              <h1>Context preview</h1>
              {p?.items.length ? (
                p.items.map((item) => (
                  <article key={item.id + item.first}>
                    {item.path} · L{item.first}–{item.last}
                    <p>{item.why}</p>
                  </article>
                ))
              ) : (
                <p>No retrieved excerpts.</p>
              )}
              <p>Local selection only. No confirmed agent delivery.</p>
            </>
          )}
          {page === "Routines" && (
            <Routines
              key={project}
              data={data}
              run={run}
              busy={busy}
              team={() => go("Team")}
              tools={() => navigate("Tools")}
            />
          )}
          {page === "Tools" && (
            <Tools
              key={project}
              data={data}
              run={run}
              busy={busy}
              settings={() => go("Settings")}
              routines={() => go("Routines")}
            />
          )}
          {thread && (
            <>
              <div className={s.caption}>Thread · {m.state}</div>
              <h1>{p?.goal || "Local content removed"}</h1>
              {p && (
                <>
                  <div className={s.row}>
                    <em data-state={m.state}>{m.state}</em>Deterministic,
                    extractive mode
                  </div>
                  {m.state === "verified" && (
                    <section>
                      <h2>
                        <Check /> {p.target}
                      </h2>
                      <p>
                        File and linked source revisions verified at creation.
                      </p>
                      <button onClick={() => decide("reopen")}>
                        Reopen digest
                      </button>
                      {data.opened && <pre>{data.opened}</pre>}
                    </section>
                  )}
                  <p>{m.events.at(-1)?.kind}</p>
                  {m.state === "uncertain" && (
                    <button onClick={() => decide("reconcile")}>
                      Reconcile file
                    </button>
                  )}
                  <h2>Context · {p.items.length} excerpts</h2>
                  <small>
                    Estimated {p.used} / {p.budget} tokens · {p.hits} cache hits
                    · No model calls
                  </small>
                  <Evidence items={p.items} />
                  {waiting && (
                    <section className={s.review}>
                      <h2>Allow a new Markdown file?</h2>
                      <p>
                        Relay will save these excerpts with source links. Local
                        only. One use, expires at{" "}
                        {new Date(p.expires).toLocaleTimeString()}.
                      </p>
                      <code>
                        {data.root}/{p.target}
                      </code>
                      <div className={s.row}>
                        <button
                          className={s.approve}
                          disabled={busy || m.state !== "waiting"}
                          onClick={() => decide("approve")}
                        >
                          Approve once
                        </button>
                        <button onClick={() => decide("deny")}>Deny</button>
                      </div>
                    </section>
                  )}
                  <button
                    onClick={() => {
                      type(p.goal);
                      compose();
                    }}
                  >
                    Edit goal
                  </button>
                </>
              )}
            </>
          )}
          {page === "Memory" && !mapped && recipient && (
            <div className={s.row}>
              <p>{recipient} · No confirmed context delivery from Yggdrasil.</p>
              <button onClick={() => go(previous.current)}>
                Return to {previous.current}
              </button>
            </div>
          )}
          {page === "Memory" &&
            (project ? (
              <>
                <Memory
                  key={project + readerSelection}
                  prefs={prefs}
                  change={patch}
                  initialTurn={
                    reader && reader.documentId === data.graph?.documentId
                      ? reader.turn
                      : undefined
                  }
                  back={reader ? () => go(previous.current) : undefined}
                  data={data}
                  run={run}
                  busy={busy}
                  budget={budget}
                />
              </>
            ) : (
              <>
                <h1>Memory</h1>
                <p>
                  Choose a folder to index Markdown, text and ObjectGraph files
                  locally.
                </p>
              </>
            ))}
          {page === "Agents" && <Agents data={data} run={run} />}
          {page === "Team" && (
            <Suspense fallback={<p role="status">Opening team…</p>}>
              {TeamPanel && taskNote === undefined ? (
                <TeamPanel key={project} data={data} run={run} />
              ) : (
                <>
                  <h1>Team</h1>
                  {taskNote === undefined &&
                    !data.delegation?.tasks.some((t) => !t.turn) && (
                      <p>
                        Choose a model for one task. In Autopilot, add a
                        reviewer to coordinate a team.
                      </p>
                    )}
                  {data.gateway?.localOnly !== false && (
                    <button
                      className={s.clearReads}
                      onClick={() => navigate("Agents")}
                    >
                      Open model gateway <kbd>F2</kbd>
                    </button>
                  )}
                  <ProviderTasks
                    open
                    key={project}
                    data={data}
                    run={run}
                    draft={
                      taskNote === undefined
                        ? undefined
                        : {
                            text: taskNote,
                            edit: setTaskNote,
                            discard: () => {
                              setTaskNote(undefined);
                              go("Core");
                            },
                            preview: async (job) => {
                              if (await run(job, "Agents"))
                                setTaskNote((current) =>
                                  current === taskNote ? undefined : current,
                                );
                            },
                          }
                    }
                  />
                </>
              )}
            </Suspense>
          )}
          {page === "Settings" && (
            <>
              <h1>Settings</h1>
              <ExecutionSettings data={data} run={run} />
              {data.resources && (
                <>
                  <h2 className={s.caption}>Storage and workers</h2>
                  <div className={s.row}>
                    <div className={s.storage}>
                      <strong>
                        {(data.bytes / 1048576).toFixed(2)} MiB database
                      </strong>
                      <small>
                        {Math.ceil(data.resources.walBytes / 1024)} KiB journal
                        · {data.resources.reads} cached{" "}
                        {data.resources.reads === 1 ? "search" : "searches"} ·{" "}
                        {data.resources.views} graph{" "}
                        {data.resources.views === 1 ? "view" : "views"}
                      </small>
                    </div>
                    <button
                      className={s.clearReads}
                      disabled={busy}
                      onClick={() => run(api.releaseCaches({}))}
                    >
                      Clear read caches
                    </button>
                  </div>
                  <small>
                    Clearing trims the SQLite journal and resets graph previews.
                    Files, history and schedules stay intact.
                  </small>
                  <label className={s.toggle}>
                    <input
                      type="checkbox"
                      checked={data.resources.singleWorker}
                      disabled={busy || proc.group}
                      onChange={(e) =>
                        run(api.setSingleWorker({ enabled: e.target.checked }))
                      }
                    />
                    Limit teams to one active worker
                  </label>
                  <small>
                    {proc.group
                      ? "Pause the team to change this limit."
                      : "Applies to new and resumed teams in every workspace."}
                  </small>
                </>
              )}
              <DeviceSettings data={data} run={run} />
              <CompanionPreferences data={data} run={run} busy={busy} />
              <Permissions data={data} run={run} />
              <h2>Folder permissions</h2>
              <p>
                Approve local indexing of Markdown, text and ObjectGraph files.
                Writes always require review.
              </p>
              {folder}
              {project && (
                <button
                  className={s.line}
                  onClick={() => run(api.localWorkspace({}), "Routines")}
                >
                  Switch to local workspace
                </button>
              )}
              {data.projects.map((i) => (
                <button
                  key={i.id}
                  className={s.line}
                  onClick={() => run(api.select({ project: i.id }))}
                >
                  {project === i.id && <Check />}
                  {i.root}
                </button>
              ))}
              {project && (
                <>
                  <h3>
                    Current folder ·{" "}
                    {data.sources.length + (data.graphs?.length ?? 0)} sources
                  </h3>
                  <p>
                    Project chat uses this project’s history and Yggdrasil
                    context. Personal chat stays separate.
                  </p>
                  <button
                    onClick={() =>
                      run(api.chatProject({ project, linked: true }), "Core")
                    }
                  >
                    Open project chat
                  </button>
                  <div className={s.row}>
                    <button
                      onClick={() => run(api.rebuild({ project }), "Memory")}
                    >
                      Rebuild index
                    </button>
                    <Confirm
                      title="Revoke access"
                      detail="Remove project chat, indexed content, routines, inbox and related mission data for this folder. Personal chat and saved files remain."
                      action={() => run(api.revoke({ project }))}
                    />
                  </div>
                  {data.excluded.map((marker) => (
                    <button
                      key={marker}
                      onClick={() => run(api.restore({ project, marker }))}
                    >
                      Undo exclusion {marker.slice(0, 10)}
                    </button>
                  ))}
                </>
              )}
            </>
          )}
        </main>
        {inspector && (
          <button
            className={s.shade}
            tabIndex={-1}
            aria-label="Dismiss inspector"
            onClick={dismissPanel}
          />
        )}
        {!mapped && (
          <aside data-open={inspector}>
            <div className={s.row}>
              <h2 className={s.caption}>
                {page === "Core" ? "RELAY" : "Workspace"}
              </h2>
              <button
                className={s.drawer}
                ref={closePanel}
                aria-label="Close inspector"
                onClick={dismissPanel}
              >
                <X />
              </button>
            </div>
            <button className={s.drawer} onClick={() => navigate("Core")}>
              RELAY Core
            </button>
            {panels.map(([v, Icon]) => (
              <button
                className={s.line}
                aria-label={v}
                key={v}
                onClick={() => go(v)}
                aria-current={page === v ? "page" : undefined}
              >
                <Icon />
                <span>{v}</span>
                {v === "Approvals" ? reviews : <ChevronRight />}
              </button>
            ))}
            {personal ? (
              <>
                <h3>Personal chat</h3>
                <button onClick={() => navigate("Memory")}>
                  <Database />
                  Yggdrasil
                </button>
              </>
            ) : (
              <>
                <h3>Local memory</h3>
                <button onClick={() => navigate("Memory")}>
                  <Database />
                  {data.sources.length} indexed{" "}
                  {data.sources.length === 1 ? "note" : "notes"}
                  {!!data.graphs?.length &&
                    " · " + data.graphs.length + " ObjectGraph"}
                </button>
                <small>{(data.bytes / 1048576).toFixed(2)} MiB · SQLite</small>
                <h3>Context budget</h3>
                <button onClick={() => show(!detail)} aria-expanded={detail}>
                  {budget.toLocaleString()} tokens <SlidersHorizontal />
                </button>
                {detail && (
                  <label>
                    Retrieved memory budget
                    <input
                      type="range"
                      min="100"
                      max="8000"
                      step="100"
                      value={budget}
                      onChange={(e) =>
                        patch({ budget: Number(e.target.value) })
                      }
                    />
                  </label>
                )}
                {p && (
                  <button onClick={() => go("Why")}>
                    Why included? · ~{p.used} tokens
                  </button>
                )}
              </>
            )}
            <h3>Text size</h3>
            <div className={s.row}>
              <button
                aria-label="Zoom out"
                disabled={prefs.zoom === 90}
                onClick={() => patch({ zoom: prefs.zoom - 10 })}
              >
                [−]
              </button>
              {prefs.zoom}%
              <button
                aria-label="Zoom in"
                disabled={prefs.zoom === 130}
                onClick={() => patch({ zoom: prefs.zoom + 10 })}
              >
                [+]
              </button>
            </div>
          </aside>
        )}
      </div>
      <div className={s.dock} data-tab={prefs.tab}>
        <div
          role="separator"
          aria-label="Resize dock"
          aria-orientation="horizontal"
          aria-valuenow={prefs.dock}
          aria-valuemin={145}
          aria-valuemax={420}
          tabIndex={0}
          className={s.split}
          onPointerDown={(e) => {
            drag.current =
              e.clientY + e.currentTarget.parentElement!.offsetHeight;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              resize(drag.current - e.clientY);
          }}
          onKeyDown={(e) => {
            if (["ArrowUp", "ArrowDown"].includes(e.key)) {
              e.preventDefault();
              resize(prefs.dock + (e.key === "ArrowUp" ? 10 : -10));
            }
          }}
        />
        <div className={s.tabs}>
          {(["agents", "activity"] as const).map((tab) => (
            <button
              key={tab}
              aria-pressed={prefs.tab === tab}
              onClick={() => patch({ tab })}
            >
              {tab} log
            </button>
          ))}
        </div>
        <div className={s.panes}>
          <fieldset>
            <legend>agents</legend>
            <Processes compact data={data} select={context} />
          </fieldset>
          <fieldset>
            <legend>activity</legend>
            <Log compact list={activity} />
          </fieldset>
        </div>
        <div className={s.entry}>
          {(error || data.notice) && (
            <div role="alert" className={s.alert}>
              {error || data.notice}
              <button onClick={() => run(api.snapshot({}))}>Refresh</button>
              <button
                aria-label="Dismiss"
                onClick={() => {
                  fail("");
                  set({ ...data, notice: undefined });
                }}
              >
                <X />
              </button>
            </div>
          )}
          {palette && options.length > 0 && (
            <div className={s.palette} id="commands" role="listbox">
              {options.map((c, i) => (
                <button
                  role="option"
                  aria-selected={i === cursor}
                  id={"opt" + i}
                  key={c}
                  onMouseDown={(e) => e.preventDefault()}
                  tabIndex={-1}
                  onClick={() => chooseCommand(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <label htmlFor="relay-prompt">
            <strong>{chat ? "task" : "relay"} &gt;</strong>
          </label>
          <textarea
            rows={1}
            id="relay-prompt"
            ref={input}
            aria-label={
              chat
                ? "Mission message"
                : page === "Core"
                  ? "Message RELAY or enter a Mission goal"
                  : "Mission goal"
            }
            role="combobox"
            aria-expanded={palette && options.length > 0}
            aria-controls="commands"
            aria-activedescendant={
              palette && options[cursor] ? "opt" + cursor : undefined
            }
            value={goal}
            maxLength={chat || page === "Core" ? 1600 : 3000}
            placeholder={
              chat
                ? pendingMission
                  ? "Draft your next message"
                  : "Message this mission · Enter to preview"
                : chatSession
                  ? "Message RELAY · Enter to send"
                  : page === "Core"
                    ? "Message RELAY · /help"
                    : "Goal or /help"
            }
            onChange={(e) => {
              type(e.target.value);
              if (!e.target.value.trim()) setPlain(false);
              highlight(0);
              open(!reviewedDraft && e.target.value.startsWith("/"));
            }}
            onKeyDown={(e) => {
              if (
                e.nativeEvent.isComposing ||
                (e.shiftKey && e.key === "Enter")
              )
                return;
              if (e.key === "Enter") {
                e.preventDefault();
                if (reviewedDraft) void submit();
                else if (palette && options[cursor])
                  chooseCommand(options[cursor]);
                else void submit();
              }
              if (
                palette &&
                options.length &&
                ["ArrowUp", "ArrowDown"].includes(e.key)
              ) {
                e.preventDefault();
                const i =
                  (cursor + (e.key === "ArrowUp" ? -1 : 1) + options.length) %
                  options.length;
                highlight(i);
                document
                  .getElementById("opt" + i)
                  ?.scrollIntoView({ block: "nearest" });
              }
            }}
          />
          {page === "Core" &&
            !!goal.trim() &&
            !goal.trimStart().startsWith("/") && (
              <button
                className={s.missionAction}
                disabled={busy}
                onClick={() => reviewPrompt(refinementRequest(goal) ?? goal)}
              >
                Refine
              </button>
            )}
          {page === "Core" &&
            !!goal.trim() &&
            !goal.trimStart().startsWith("/") && (
              <button
                className={s.missionAction}
                disabled={busy}
                onClick={() =>
                  proposed ? setPlain(true) : void startMission(goal, true)
                }
              >
                {proposed ? "Chat instead" : "Start mission"}
              </button>
            )}
          {chat && !!goal.trim() && !goal.trimStart().startsWith("/") && (
            <button
              className={s.missionAction}
              disabled={busy || pendingMission}
              onClick={() => previewTeam(goal, goal.trim())}
            >
              Preview team
            </button>
          )}
          {!chat && page !== "Core" && (
            <button
              aria-label="Attach folder"
              title="Attach folder"
              onClick={pick}
            >
              <FolderPlus />
            </button>
          )}
          <button
            aria-label={actionLabel}
            title={actionLabel}
            disabled={
              !goal.trim() ||
              !!(chat && (pendingMission || busy)) ||
              (page === "Core" &&
                !proposed &&
                !goal.trimStart().startsWith("/") &&
                (!!replying || busy || waitingForChat))
            }
            onClick={() => submit()}
          >
            {proposed ? (
              <span className={s.missionAction}>{actionLabel}</span>
            ) : (
              <ArrowUp />
            )}
          </button>
        </div>
        <footer>
          {["Help", "Agents", "Memory", "Diff", "Run"].map((label, i) => (
            <button
              key={label}
              aria-label={"F" + (i + 1) + " " + label}
              title={label}
              onClick={() => shortcut("F" + (i + 1))}
            >
              <kbd>F{i + 1}</kbd>
              <span>{label}</span>
            </button>
          ))}
          <span className={s.fill} />
          <button aria-label="Commands" onClick={toggleCommands}>
            <kbd>Ctrl K</kbd>
            <span>Commands</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
