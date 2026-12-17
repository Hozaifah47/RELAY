import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { create } from "zustand";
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
  BookOpen,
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
import { Agents } from "./Agents";
import { Cable } from "lucide-react";
import { TeamPanel } from "./TeamPanel";
import { Workflow } from "lucide-react";

const api = window.relay;
const views = {
  Missions: History,
  Agents: Cable,
  Team: Workflow,
  Memory: Network,
  Approvals: Inbox,
  Settings: Settings2,
};
type View = keyof typeof views | "Thread" | "New mission";
const useView = create<{
  page: View;
  go: (page: View) => void;
  compact: boolean;
  toggle: () => void;
}>((set) => ({
  page: "New mission",
  go: (page) => set({ page }),
  compact: false,
  toggle: () => set((v) => ({ compact: !v.compact })),
}));
const example = "Find the playback decisions in these notes and save a digest.";
type Run = (job: Promise<Snapshot>, page?: View) => Promise<boolean>;
const name = (path: string) => path.split("/").pop();
function Mark() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2 6h7c6 0 5 10 12 10M2 26h7c6 0 5-10 12-10"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="25" cy="16" r="5" stroke="currentColor" strokeWidth="3.5" />
    </svg>
  );
}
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
function Memory({ data, run }: { data: Snapshot; run: Run }) {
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
  return (
    <>
      <h1>Memory</h1>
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
      <h3>
        Assistant / Projects / {name(data.root)} / {branch}
      </h3>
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
  );
}
export function App() {
  const [data, set] = useState<Snapshot>(),
    [error, fail] = useState(""),
    [busy, working] = useState(false),
    [goal, type] = useState(""),
    [budget, limit] = useState(2000),
    [detail, show] = useState(false),
    [log, drawer] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const { page, go, compact, toggle } = useView();
  const run: Run = async (job, destination) => {
    working(true);
    fail("");
    try {
      const value = await job;
      set(value);
      if (destination) go(destination);
      return true;
    } catch (e) {
      fail(
        String(e).split("Error: ").pop() || "Unable to complete the request.",
      );
      return false;
    } finally {
      working(false);
    }
  };
  function compose() {
    go("New mission");
    requestAnimationFrame(() => input.current?.focus());
  }
  useEffect(() => {
    void run(api.snapshot({})).then(() => {
      if (useView.getState().page === "New mission") input.current?.focus();
    });
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        compose();
      }
      if (e.key === "Escape") {
        drawer(false);
        show(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (!data)
    return (
      <main>
        {error || "Opening local history…"}
        {error && <button onClick={() => run(api.snapshot({}))}>Retry</button>}
      </main>
    );
  const project = data.project!,
    m = data.current,
    p = m?.payload,
    thread = page === "Thread" && m;
  const pending = data.history.filter((i) =>
    ["waiting", "paused"].includes(i.state),
  );
  const waiting = thread && p && ["waiting", "paused"].includes(m.state);
  const pick = () => run(api.pick({}), "New mission");
  const decide = (decision: Args<"decide">["decision"]) =>
    m &&
    p &&
    run(
      api.decide({ project, id: m.id, seq: m.seq, digest: p.digest, decision }),
      "Thread",
    );
  const submit = async () => {
    if (!project) {
      await pick();
      return;
    }
    if (
      goal.trim() &&
      !busy &&
      (await run(api.plan({ project, goal, budget }), "Thread"))
    ) {
      type("");
      show(false);
    }
  };
  const folder = (
    <button onClick={pick} title={data.root || "Allow local indexing"}>
      <FolderOpen />
      {project ? name(data.root) : "Choose folder"}
    </button>
  );
  const row = (item: Snapshot["history"][number]) => (
    <button
      className={s.line}
      onClick={() => run(api.history({ project, id: item.id }), "Thread")}
    >
      <FileText />
      <span>
        {item.goal}
        <small>{new Date(item.stamp).toLocaleString()}</small>
      </span>
      <em data-state={item.state}>{item.state}</em>
      <ChevronRight />
    </button>
  );
  return (
    <div className={s.shell} data-compact={compact}>
      <aside>
        <div className={s.brand}>
          <Mark />
          <strong>Relay</strong>
          <button
            aria-label="Toggle navigation"
            aria-expanded={!compact}
            onClick={toggle}
          >
            <PanelLeft />
          </button>
        </div>
        <button
          className={s.new}
          aria-label="New mission"
          onClick={() => {
            type("");
            compose();
          }}
        >
          <SquarePen />
          <span>New mission</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav>
          {(Object.keys(views) as Array<keyof typeof views>).map((item) => {
            const Icon = views[item];
            return (
              <button
                key={item}
                aria-label={item}
                aria-current={page === item ? "page" : undefined}
                onClick={() => {
                  if (item === "Memory") void run(api.snapshot({}), item);
                  else go(item);
                }}
              >
                <Icon />
                <span>{item}</span>
                {item === "Approvals" && !!pending.length && (
                  <em>{pending.length}</em>
                )}
              </button>
            );
          })}
        </nav>
        <div className={s.recent}>
          <h3>Recent</h3>
          {data.history.length === 0 && (
            <small>Your missions will appear here.</small>
          )}
          {data.history.slice(0, 7).map((item) => (
            <button
              key={item.id}
              title={item.goal}
              onClick={() =>
                run(api.history({ project, id: item.id }), "Thread")
              }
            >
              <span>{item.goal}</span>
            </button>
          ))}
        </div>
        <div className={s.local}>
          <Database />
          <span>
            Local storage
            <small>{(data.bytes / 1048576).toFixed(2)} MB · SQLite</small>
          </span>
        </div>
      </aside>
      <div className={s.workspace}>
        <header>
          {folder}
          <span className={s.crumb}>/　{page}</span>
          <div className={s.fill} />
          <div className={s.mode}>
            <ShieldCheck />
            Supervised
          </div>
          {waiting && !busy && (
            <button
              onClick={() => decide(m.state === "paused" ? "resume" : "pause")}
            >
              <Pause />
              {m.state === "paused" ? "Resume" : "Pause"}
            </button>
          )}
          {(busy || waiting) && (
            <button
              className={s.danger}
              onClick={() => (busy ? run(api.stop({})) : decide("stop"))}
            >
              <Square />
              Stop
            </button>
          )}
        </header>
        {(error || data.notice) && (
          <div role="alert" className={s.alert}>
            {error || data.notice}
            <button onClick={() => run(api.snapshot({}))}>Refresh</button>
          </div>
        )}
        <main key={page}>
          <div className={page === "New mission" ? s.home : s.content}>
            {page === "New mission" && (
              <>
                <div className={s.hero}>
                  <Mark />
                  <h1>What should we work on?</h1>
                </div>
              </>
            )}
            {thread && (
              <>
                <h3>Thread · {m.state}</h3>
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
                      Estimated {p.used} / {p.budget} tokens · {p.hits} cache
                      hits · No model calls
                    </small>
                    <Evidence items={p.items} />
                    {waiting && (
                      <section className={s.review}>
                        <h2>Allow a new Markdown file?</h2>
                        <p>
                          Relay will save these excerpts with source links.
                          Local only. One use, expires at{" "}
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
            {(page === "New mission" || thread) && (
              <>
                <section className={s.composer}>
                  <textarea
                    ref={input}
                    aria-label="Mission goal"
                    maxLength={3000}
                    value={goal}
                    placeholder={
                      thread
                        ? "Start another mission…"
                        : "Describe a goal or ask about your notes…"
                    }
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        void submit();
                      }
                    }}
                  />
                  <div className={s.tools}>
                    <button onClick={pick}>
                      <FolderPlus />
                      {project ? "Change folder" : "Attach folder"}
                    </button>
                    <button
                      aria-expanded={detail}
                      onClick={() => show(!detail)}
                    >
                      <SlidersHorizontal />
                      {budget.toLocaleString()} tokens
                    </button>
                    <div className={s.fill} />
                    <button
                      className={s.primary}
                      aria-label="Preview mission"
                      disabled={!goal.trim() || busy}
                      onClick={submit}
                    >
                      <ArrowUp />
                    </button>
                  </div>
                  {detail && (
                    <label>
                      Retrieved memory budget · {budget} estimated tokens
                      <input
                        type="range"
                        min={100}
                        max={8000}
                        step={100}
                        value={budget}
                        onChange={(e) => limit(+e.target.value)}
                      />
                    </label>
                  )}
                </section>
                <small className={s.caption}>
                  {busy
                    ? "Checking local files…"
                    : "Deterministic, extractive mode · No model calls"}
                </small>
              </>
            )}
            {page === "New mission" && (
              <div className={s.suggestions}>
                <h3>{data.history.length ? "Recent work" : "Try a mission"}</h3>
                {data.history.length
                  ? data.history
                      .slice(0, 3)
                      .map((i) => <div key={i.id}>{row(i)}</div>)
                  : [example, "Create a digest of all my notes."].map(
                      (text, i) => (
                        <button
                          key={text}
                          className={s.line}
                          onClick={() => {
                            type(text);
                            input.current?.focus();
                          }}
                        >
                          {i ? <BookOpen /> : <Search />}
                          <span>{text}</span>
                          <ChevronRight />
                        </button>
                      ),
                    )}
              </div>
            )}
            {(page === "Missions" || page === "Approvals") && (
              <>
                <h1>{page}</h1>
                {!(page === "Missions" ? data.history : pending).length ? (
                  <p>
                    {page === "Missions"
                      ? "Start a mission to build your local history."
                      : "No files waiting for approval."}
                  </p>
                ) : (
                  <Feed
                    items={page === "Missions" ? data.history : pending}
                    row={row}
                  />
                )}
              </>
            )}
            {page === "Memory" &&
              (project ? (
                <Memory key={project} data={data} run={run} />
              ) : (
                <>
                  <h1>Memory</h1>
                  <p>
                    Choose a folder to index Markdown and text files locally.
                  </p>
                  {folder}
                </>
              ))}
            {page === "Agents" && <Agents data={data} run={run} />}
            {page === "Team" && <TeamPanel data={data} run={run} />}
            {page === "Settings" && (
              <>
                <h1>Settings</h1>
                <h2>Folder permissions</h2>
                <p>
                  Approve local indexing of Markdown and text files. Writes
                  always require review.
                </p>
                {folder}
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
                    <h3>Current folder · {data.sources.length} sources</h3>
                    <div className={s.row}>
                      <button
                        onClick={() => run(api.rebuild({ project }), "Memory")}
                      >
                        Rebuild index
                      </button>
                      <Confirm
                        title="Revoke access"
                        detail="Remove indexed content and related mission data for this folder. Saved files remain."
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
          </div>
        </main>
        {log && (
          <div className={s.log}>
            {m
              ? m.events.map((e) => (
                  <p key={e.id}>
                    {e.seq}　{new Date(e.stamp).toLocaleTimeString()}　{e.kind}
                  </p>
                ))
              : "No mission events yet."}
          </div>
        )}
        <footer>
          <button onClick={() => drawer(!log)} aria-expanded={log}>
            <Activity />
            Activity {log && <X />}
          </button>
          <div className={s.fill} />
          <span>{data.sources.length} indexed notes</span>
          <button onClick={() => go("Approvals")}>
            <Inbox />
            {pending.length} pending
          </button>
        </footer>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
