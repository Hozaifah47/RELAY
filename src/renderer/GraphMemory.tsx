import {
  useMemo,
  useRef,
  useState,
  useEffect,
  type ComponentType,
} from "react";
import {
  ArrowLeft,
  Check,
  FileText,
  FolderOpen,
  Search,
  PanelRight,
  X,
} from "lucide-react";
import type { Snapshot, Layout } from "../shared/protocol";
import { Relationships } from "./Relationships";
import { Yggdrasil, moveFocus } from "./Yggdrasil";
import { delivery, hierarchy } from "./yggdrasil-layout";
import type { GraphDocument, GraphResult, Receipt } from "../shared/graph";
import s from "./style.module.css";
import g from "./graph.module.css";

const api = window.relay;
type Props = {
  doc: GraphDocument;
  graph: GraphResult;
  run: (job: Promise<Snapshot>) => Promise<boolean>;
  Confirm: ComponentType<{ title: string; detail: string; action: () => void }>;
  busy: boolean;
  budget: number;
  prefs: Layout;
  change: (values: Partial<Layout>) => void;
  root: string;
  initialTurn?: string;
  back?: () => void;
};
function status(r: Receipt) {
  return r.events.at(-1)?.stage ?? "retrieved";
}

function TokenMeter({ record }: { record: Receipt }) {
  const m = record.meter,
    used = m.tokens - m.instructions;
  return (
    <>
      <div className={g.measure}>
        <span>
          {used.toLocaleString()} / {m.budget.toLocaleString()} memory tokens
        </span>
        <meter
          min={0}
          max={m.budget}
          value={Math.max(0, Math.min(used, m.budget))}
          aria-label="Retrieved memory tokens"
        />
      </div>
      <details>
        <summary>
          {m.tokens} tokens total ·{" "}
          {record.cacheHit ? "Cache hit" : "Fresh read"}
        </summary>
        <small>
          {m.content} evidence · {m.index} index · {m.overhead} framing ·{" "}
          {m.instructions} instructions
        </small>
        <small>
          {m.method} · estimated {m.estimate} by size · {m.representation}{" "}
          document view
        </small>
        <small>
          Output reserve {m.outputReserve} · local limit{" "}
          {m.limit.toLocaleString()}
        </small>
        <small>
          Mission {record.mission.slice(0, 8)} · Turn {record.turn.slice(0, 8)}{" "}
          · {record.agent}
        </small>
        <small>{record.events.map((e) => e.stage).join(" → ")}</small>
      </details>
      {m.conflict && (
        <p role="alert">
          Over budget. Select fewer nodes or raise the memory budget and preview
          again.
        </p>
      )}
      {record.missing > 0 && (
        <p role="alert">
          Some selections are unavailable. Refresh the index and select again.
        </p>
      )}
      {record.cycle && (
        <p>Dependency cycle detected. Each node appears once.</p>
      )}
    </>
  );
}
export function GraphMemory({
  doc,
  graph,
  run,
  Confirm,
  busy,
  budget,
  prefs,
  change,
  root,
  initialTurn,
  back,
}: Props) {
  const { documentId, revision, role } = doc;
  const scope = { documentId, revision };
  const [ids, choose] = useState<string[]>([]);
  const [query, search] = useState("");
  const [level, setLevel] = useState(graph.preference?.level ?? "full");
  const [depth, setDepth] = useState(graph.preference?.depth ?? 3);
  const [selected, turn] = useState(initialTurn ?? "");
  const [focus, setFocus] = useState("");
  const [drawer, openDrawer] = useState(false);
  const [page, setPage] = useState(0);
  const inspector = useRef<HTMLElement>(null),
    opener = useRef<HTMLButtonElement>(null);
  const list = prefs.memoryMode === "List";
  const [edited, dirty] = useState(false);
  const [showSource, inspect] = useState(false);
  const evidence = useRef<HTMLDivElement>(null);
  function close() {
    openDrawer(false);
    opener.current?.focus();
  }
  useEffect(() => {
    const narrow = window.matchMedia("(max-width:999px)");
    const reset = () => openDrawer(false);
    const escape = (e: KeyboardEvent) => {
      if (
        drawer &&
        e.key === "Escape" &&
        !document.querySelector('[role="dialog"]')
      )
        close();
    };
    narrow.addEventListener("change", reset);
    window.addEventListener("keydown", escape);
    return () => {
      narrow.removeEventListener("change", reset);
      window.removeEventListener("keydown", escape);
    };
  }, [drawer]);
  function reveal() {
    if (window.innerWidth < 1000) openDrawer(true);
    requestAnimationFrame(() => {
      evidence.current?.focus({ preventScroll: true });
      if (inspector.current && evidence.current)
        inspector.current.scrollTop = evidence.current.offsetTop - 8;
    });
  }
  const active = selected
    ? graph.turns.find((r) => r.turn === selected)
    : graph.turns[0];
  const preview =
    graph.preview?.turn === active?.turn ? graph.preview : undefined;
  const source = showSource ? graph.source : undefined;
  const marks = useMemo(() => delivery(graph, active), [graph, active]);
  const confirmed =
    marks.size > 0 && marks.values().next().value === "confirmed";
  const current =
    focus || active?.nodes.find((n) => n.reason === "direct")?.id || "";
  const point = graph.yggdrasil.find((n) => n.id === current);
  const reason = active?.nodes.find((n) => n.id === current);
  const filter = query.trim().toLowerCase();
  const scopeFilter = active ? (prefs.memoryFilter ?? "All") : "All";
  const rows = useMemo(() => {
    if (!filter && scopeFilter === "All") return graph.yggdrasil;
    const keywords = new Map(graph.rows.map((r) => [r.id, r.keywords]));
    const include = new Set(
      active?.nodes
        .filter((n) => scopeFilter !== "Direct" || n.reason === "direct")
        .map((n) => n.id),
    );
    return graph.yggdrasil.filter(
      (r) =>
        (scopeFilter === "All" || include.has(r.id)) &&
        (!filter ||
          [r.id, r.type, r.title, ...(keywords.get(r.id) ?? [])].some((k) =>
            k.toLowerCase().includes(filter),
          )),
    );
  }, [graph, active, filter, scopeFilter]);
  const tree = useMemo(() => hierarchy(rows).ordered, [rows]);
  const step = 64;
  const offset =
    Math.min(page, Math.max(0, Math.ceil(tree.length / step) - 1)) * step;
  function focusPoint(id: string) {
    setFocus(id);
    inspect(false);
    setPage(
      Math.max(0, Math.floor(tree.findIndex((t) => t.node.id === id) / step)),
    );
  }
  function view(id: string) {
    focusPoint(id);
    inspect(true);
    void run(api.inspectNode({ ...scope, id, query })).then((ok) => {
      if (ok) reveal();
    });
  }
  const refresh = () => run(api.search_index({ documentId, query }));
  function resolve() {
    inspect(false);
    dirty(false);
    turn("");
    setFocus(ids[0]);
    void run(api.resolve_context({ ...scope, ids, level, depth, query })).then(
      reveal,
    );
  }
  const saved =
    graph.preference?.depth === depth && graph.preference.level === level;
  const searchBar = (
    <form
      className={g.filter}
      onSubmit={(e) => {
        e.preventDefault();
        inspect(false);
        void refresh();
      }}
    >
      <label htmlFor="node-query">Find</label>
      <input
        id="node-query"
        type="search"
        aria-label="Find a node"
        maxLength={500}
        placeholder="Title, ID or keyword"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          setPage(0);
          dirty(true);
        }}
      />
      <button disabled={busy} aria-label="Search index" title="Search index">
        <Search />
      </button>
    </form>
  );
  const directory = (
    <>
      <div
        className={g.list}
        onKeyDown={moveFocus}
        role="group"
        aria-label="Authorized nodes"
      >
        <b>
          <FolderOpen /> {doc.path}
        </b>
        {tree.slice(offset, offset + step).map(({ node: r, depth }) => (
          <div
            key={r.id}
            className={g.item}
            data-confirmed={marks.get(r.id) === "confirmed"}
            data-state={marks.get(r.id)}
            data-focus={current === r.id}
            style={{ paddingLeft: Math.min(depth, 4) * 12 }}
          >
            <button
              data-point={r.id}
              aria-pressed={ids.includes(r.id)}
              aria-label={"Select " + r.id}
              aria-description={marks.get(r.id)}
              title={r.title + " · " + r.id}
              disabled={busy || (!ids.includes(r.id) && ids.length >= 256)}
              onClick={() => {
                focusPoint(r.id);
                dirty(true);
                choose(
                  ids.includes(r.id)
                    ? ids.filter((n) => n !== r.id)
                    : [...ids, r.id],
                );
              }}
            >
              <span className={g.nodeText}>
                <span>{r.title}</span>
                <small
                  data-repeat={
                    r.title.toLowerCase().replace(/ +/g, "-") === r.id
                  }
                >
                  {r.id}
                </small>
              </span>
              {marks.get(r.id) === "confirmed" && (
                <Check aria-label="Confirmed delivery" />
              )}
              {marks.get(r.id) === "preview" && <small>preview</small>}
              {marks.get(r.id) === "unconfirmed" && <small>?</small>}
            </button>
            <button
              aria-label={"View source for " + r.id}
              title="View source"
              disabled={busy}
              onClick={() => view(r.id)}
            >
              <FileText />
            </button>
          </div>
        ))}
      </div>
      {tree.length > step && (
        <div className={s.row}>
          <button disabled={!offset} onClick={() => setPage(offset / step - 1)}>
            Previous
          </button>
          <small>
            {offset + 1}–{Math.min(offset + step, tree.length)} / {tree.length}
          </small>
          <button
            disabled={offset + step >= tree.length}
            onClick={() => setPage(offset / step + 1)}
          >
            Next
          </button>
        </div>
      )}
      {!rows.length && (
        <p>
          {filter
            ? "No matching nodes."
            : "No nodes available to this recipient."}
        </p>
      )}
    </>
  );
  return (
    <div className={g.columns}>
      <div className={g.map} inert={drawer}>
        <div className={g.top}>
          <h1>{list ? "Memory list" : "Yggdrasil"}</h1>
          <div className={g.modes}>
            {(["Yggdrasil", "Relationships", "List"] as const).map((mode) => (
              <button
                key={mode}
                aria-pressed={(prefs.memoryMode ?? "Yggdrasil") === mode}
                onClick={() => change({ memoryMode: mode })}
              >
                {mode === "List"
                  ? "Explorer"
                  : mode === "Yggdrasil"
                    ? "World Tree"
                    : mode}
              </button>
            ))}
            <button
              ref={opener}
              className={s.drawer}
              aria-label="Inspector"
              onClick={() => {
                openDrawer(true);
                requestAnimationFrame(() => inspector.current?.focus());
              }}
            >
              <PanelRight />
            </button>
          </div>
        </div>
        <div className={g.trail}>
          <button
            aria-label="All files"
            title="All files"
            onClick={() => run(api.snapshot({}))}
          >
            <ArrowLeft />
            {root}
          </button>
          <span>/ {doc.path}</span>
          {back && <button onClick={back}>Return</button>}
        </div>
        <div className={g.bar}>
          {searchBar}
          {!!graph.turns.length && (
            <>
              <select
                aria-label="Context turn"
                value={active?.turn ?? ""}
                onChange={(e) => {
                  turn(e.target.value);
                  inspect(false);
                  setFocus("");
                  setPage(0);
                }}
              >
                {!active && (
                  <option value="" disabled>
                    Turn unavailable
                  </option>
                )}
                {graph.turns.map((r, i) => (
                  <option key={r.turn} value={r.turn}>
                    Turn {r.turn.slice(0, 6)} · {status(r)}
                    {i === 0 ? " · latest" : ""}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter nodes"
                value={scopeFilter}
                onChange={(e) => {
                  const v = e.target.value;
                  change({
                    memoryFilter: v === "Direct" || v === "Turn" ? v : "All",
                  });
                  setPage(0);
                }}
              >
                <option value="All">All nodes</option>
                <option value="Turn">In turn</option>
                <option value="Direct">Direct</option>
              </select>
            </>
          )}
        </div>
        {graph.capped && filter && (
          <small>
            Search ranks keywords across the document. Up to 128 keyword
            results.
          </small>
        )}
        {list ? (
          <div className={g.full}>{directory}</div>
        ) : prefs.memoryMode === "Relationships" ? (
          <Relationships
            key={JSON.stringify([filter, scopeFilter, active?.turn])}
            nodes={rows}
            focus={current}
            marks={marks}
            pick={(id) => {
              focusPoint(id);
              if (window.innerWidth < 1000) openDrawer(true);
            }}
          />
        ) : rows.length ? (
          <Yggdrasil
            key={JSON.stringify([
              filter,
              scopeFilter,
              scopeFilter === "All" ? null : active?.turn,
            ])}
            nodes={rows}
            focus={current}
            marks={marks}
            zoom={prefs.yggdrasilZoom ?? 100}
            setZoom={(yggdrasilZoom) => change({ yggdrasilZoom })}
            pick={(id) => {
              focusPoint(id);
              if (window.innerWidth < 1000) openDrawer(true);
            }}
          />
        ) : (
          <p>
            {filter ? "No matching nodes." : "No nodes available in this view."}
          </p>
        )}
        {!list && (
          <div className={g.legend} aria-live="polite">
            {busy
              ? "Working…"
              : active
                ? confirmed
                  ? "Confirmed · " + marks.size
                  : status(active) === "preview"
                    ? "Dashed · preview"
                    : "Unconfirmed"
                : "Nothing sent yet"}
          </div>
        )}
      </div>
      {drawer && (
        <button
          className={s.shade}
          aria-label="Dismiss inspector"
          onClick={close}
        />
      )}
      <aside
        ref={inspector}
        tabIndex={-1}
        className={g.inspector}
        data-open={drawer}
        aria-label="Memory inspector"
      >
        <div className={s.row}>
          <strong className={s.fill}>memory tree</strong>{" "}
          <small>Local {role}</small>
          <button
            className={s.drawer}
            onClick={close}
            aria-label="Close inspector"
          >
            <X />
          </button>
        </div>
        {doc.diagnostics.map((d, i) => (
          <p role="status" key={i}>
            Line {d.line}, column {d.column} · {d.message}
          </p>
        ))}
        {!list && directory}
        {point && !source && (
          <div className={g.selection}>
            <h3>Selected node</h3>
            <h2>{point.title}</h2>
            <small>
              {point.id} · L{point.first}–{point.last} ·{" "}
              {reason
                ? reason.reason === "direct"
                  ? "Direct"
                  : "Required by " + reason.via
                : "Outside turn"}
            </small>
            <small>
              Revision {revision.slice(0, 8)} ·{" "}
              {new Date(doc.modified).toLocaleString()}
            </small>
            <div className={s.row}>
              <button onClick={() => view(point.id)} disabled={busy}>
                <FileText />
                View source
              </button>
              <button
                disabled={
                  busy || (!ids.includes(point.id) && ids.length >= 256)
                }
                onClick={() => {
                  choose(
                    ids.includes(point.id)
                      ? ids.filter((id) => id !== point.id)
                      : [...ids, point.id],
                  );
                  dirty(true);
                }}
              >
                {ids.includes(point.id)
                  ? "Remove from preview"
                  : "Add to preview"}
              </button>
            </div>
          </div>
        )}
        {active && !source && <TokenMeter record={active} />}
        <div className={g.controls}>
          <div className={s.row}>
            <label>
              Detail
              <select
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value === "dense" ? "dense" : "full");
                  dirty(true);
                }}
              >
                <option value="full">Full</option>
                <option value="dense">Dense</option>
              </select>
            </label>
            <label>
              Depth
              <input
                className={g.depth}
                type="number"
                min={0}
                max={64}
                value={depth}
                onChange={(e) => {
                  setDepth(
                    Math.min(
                      64,
                      Math.max(0, Math.floor(Number(e.target.value))),
                    ),
                  );
                  dirty(true);
                }}
              />
            </label>
            <button
              disabled={!ids.length || busy}
              className={s.primary}
              onClick={resolve}
            >
              Preview{ids.length ? " (" + ids.length + ")" : ""}
            </button>
          </div>
          {!!ids.length && (
            <button
              onClick={() => {
                choose([]);
                dirty(true);
              }}
            >
              Clear selection
            </button>
          )}
          <details>
            <summary>Folder preferences</summary>
            <label>
              Retrieved memory budget · {budget} tokens
              <input
                type="range"
                min={100}
                max={8000}
                step={100}
                value={budget}
                onChange={(e) => change({ budget: Number(e.target.value) })}
              />
            </label>
            <p>
              Save the detail level and depth on this device for this folder.
            </p>
            <button
              disabled={busy || saved}
              onClick={() =>
                run(
                  api.saveDisclosure({
                    ...scope,
                    preference: { depth, level },
                  }),
                )
              }
            >
              {saved ? "Preferences saved" : "Save preferences"}
            </button>
            {graph.preference && (
              <button
                onClick={() =>
                  run(api.saveDisclosure({ ...scope, preference: null }))
                }
              >
                Remove preferences
              </button>
            )}
          </details>
          {graph.markers.map((marker) => (
            <button
              disabled={busy}
              key={marker}
              onClick={() => run(api.restoreNode({ ...scope, marker }))}
            >
              Restore exclusion {marker.slice(0, 8)}
            </button>
          ))}
          {role === "worker" ? (
            <button disabled={busy} onClick={() => run(api.grantReview(scope))}>
              Request reviewer access
            </button>
          ) : (
            <button
              className={s.danger}
              onClick={() => run(api.revokeReview(scope))}
            >
              Revoke reviewer access
            </button>
          )}
        </div>
        <div
          ref={evidence}
          tabIndex={-1}
          className={g.evidence}
          aria-label="Context evidence"
          role="region"
        >
          {source ? (
            <>
              <button onClick={() => inspect(false)}>
                <ArrowLeft /> Back to context
              </button>
              <h2>{source.title}</h2>
              <small>
                {doc.path} · L{source.first}–{source.last} · {source.type}
              </small>
              <small>
                Revision {revision.slice(0, 8)} ·{" "}
                {new Date(doc.modified).toLocaleString()}
              </small>
              <pre>{source.text || "No body text."}</pre>
              {source.links.map((link, i) => (
                <button key={i} onClick={() => view(link.to)} disabled={busy}>
                  {link.label} → {link.to} · L{link.line}
                </button>
              ))}
              <Confirm
                title="Forget node"
                detail={
                  "Remove " +
                  source.id +
                  " across roles, clear turns and exclude it on rebuild. The original file stays on disk."
                }
                action={() => run(api.forgetNode({ ...scope, id: source.id }))}
              />
            </>
          ) : active ? (
            <>
              <div className={s.row}>
                <h2 className={s.fill} role="status">
                  {confirmed
                    ? "Delivery confirmed"
                    : status(active) === "preview"
                      ? "Context preview"
                      : status(active) === "dispatch"
                        ? "Dispatch interrupted"
                        : "Sent, unconfirmed"}
                </h2>
                {preview && !active.meter.conflict && !active.missing && (
                  <button
                    className={s.primary}
                    disabled={busy || edited || budget !== active.meter.budget}
                    onClick={() =>
                      run(api.dispatchContext({ ...scope, turn: active.turn }))
                    }
                  >
                    Send to local {role}
                  </button>
                )}
              </div>
              {preview && (edited || budget !== active.meter.budget) && (
                <p>Selection or budget changed. Preview again to send.</p>
              )}
              {confirmed && (
                <small>The local reader confirmed receipt. No model ran.</small>
              )}
              {active.nodes.map((n, i) => (
                <div className={g.entry} key={n.id}>
                  <button
                    className={s.line}
                    onClick={() => view(n.id)}
                    disabled={busy}
                    aria-label={"Inspect " + n.id}
                  >
                    <span>
                      {n.id}
                      <small>
                        {n.reason === "direct"
                          ? "Selected"
                          : "Required by " + n.via}{" "}
                        · {n.level}
                      </small>
                    </span>
                    <FileText />
                  </button>
                  {preview && <pre>{preview.nodes[i].text}</pre>}
                </div>
              ))}
            </>
          ) : (
            <>
              <h2>Nothing sent yet</h2>
              <p>
                Select nodes and preview their dependencies. The local reader
                receives the packet only when you send it.
              </p>
              <small>Memory budget · {budget.toLocaleString()} tokens</small>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
