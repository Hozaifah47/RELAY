import { useRef, useState, type ComponentType } from "react";
import { ArrowLeft, Check, FileText, Search } from "lucide-react";
import type { Snapshot } from "../shared/protocol";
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
};
function status(r: Receipt) {
  return r.events.at(-1)?.stage ?? "retrieved";
}
function delivered(r: Receipt) {
  return status(r) === "confirmed" && r.acknowledgment === r.digest;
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
          value={Math.min(used, m.budget)}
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
export function GraphMemory({ doc, graph, run, Confirm, busy, budget }: Props) {
  const { documentId, revision, role } = doc;
  const scope = { documentId, revision };
  const [ids, choose] = useState<string[]>([]);
  const [query, search] = useState("");
  const [level, setLevel] = useState(graph.preference?.level ?? "full");
  const [depth, setDepth] = useState(graph.preference?.depth ?? 3);
  const [selected, turn] = useState("");
  const [edited, dirty] = useState(false);
  const [showSource, inspect] = useState(false);
  const evidence = useRef<HTMLDivElement>(null);
  function reveal() {
    if (window.matchMedia("(max-width:720px)").matches)
      requestAnimationFrame(() => {
        evidence.current?.focus({ preventScroll: true });
        evidence.current?.scrollIntoView({ block: "start" });
      });
  }
  const active = graph.turns.find((r) => r.turn === selected) ?? graph.turns[0];
  const preview =
    graph.preview?.turn === active?.turn ? graph.preview : undefined;
  const source = showSource ? graph.source : undefined;
  const confirmed = new Set(
    active && delivered(active) ? active.nodes.map((n) => n.id) : [],
  );
  const filter = query.trim().toLowerCase();
  const shown = graph.rows.filter(
    (r) =>
      !filter ||
      [r.id, r.type, ...r.keywords].some((k) =>
        k.toLowerCase().includes(filter),
      ),
  );
  const rows = graph.capped && !shown.length ? graph.rows : shown;
  function view(id: string) {
    inspect(true);
    void run(api.inspectNode({ ...scope, id, query })).then(reveal);
  }
  const refresh = () => run(api.search_index({ documentId, query }));
  function resolve() {
    inspect(false);
    dirty(false);
    turn("");
    void run(api.resolve_context({ ...scope, ids, level, depth, query })).then(
      reveal,
    );
  }
  const saved =
    graph.preference?.depth === depth && graph.preference.level === level;
  return (
    <>
      <div className={s.row}>
        <button onClick={() => run(api.snapshot({}))}>
          <ArrowLeft /> All files
        </button>
        <small className={s.fill}>ObjectGraph / {doc.path}</small>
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
      <div className={s.row}>
        <h1 className={s.fill}>Memory</h1>
        <span>Local {role}</span>
        {!!graph.turns.length && (
          <select
            aria-label="Context turn"
            value={active.turn}
            onChange={(e) => {
              turn(e.target.value);
              inspect(false);
              reveal();
            }}
          >
            {graph.turns.map((r, i) => (
              <option key={r.turn} value={r.turn}>
                Turn {r.turn.slice(0, 6)} · {status(r)}
                {i === 0 ? " · latest" : ""}
              </option>
            ))}
          </select>
        )}
      </div>
      {doc.diagnostics.map((d, i) => (
        <p role="status" key={i}>
          Line {d.line}, column {d.column} · {d.message}
        </p>
      ))}
      <div className={g.columns}>
        <div>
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
              placeholder="ID or keyword"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                dirty(true);
              }}
            />
            <button
              disabled={busy}
              aria-label="Search index"
              title="Search index"
            >
              <Search />
            </button>
          </form>
          {graph.capped && (
            <small>
              Up to 128 results. Submit a query to rank the entire document.
            </small>
          )}
          <div className={g.list} role="group" aria-label="Authorized nodes">
            {rows.map((r) => (
              <div
                key={r.id}
                className={g.item}
                data-confirmed={confirmed.has(r.id)}
              >
                <button
                  aria-pressed={ids.includes(r.id)}
                  aria-label={"Select " + r.id}
                  aria-description={
                    confirmed.has(r.id) ? "Confirmed delivery" : undefined
                  }
                  title={r.keywords.join(", ")}
                  disabled={busy || (!ids.includes(r.id) && ids.length >= 256)}
                  onClick={() => {
                    dirty(true);
                    choose(
                      ids.includes(r.id)
                        ? ids.filter((n) => n !== r.id)
                        : [...ids, r.id],
                    );
                  }}
                >
                  <span>
                    {r.id}
                    <small>
                      {r.type} · {r.keywords.join(", ")}
                    </small>
                  </span>
                  {confirmed.has(r.id) && (
                    <Check aria-label="Confirmed delivery" />
                  )}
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
          {!rows.length && (
            <p>
              {filter
                ? "No matching nodes."
                : "No nodes available to this recipient."}
            </p>
          )}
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
                  {delivered(active)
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
              {delivered(active) && (
                <small>The local reader confirmed receipt. No model ran.</small>
              )}
              <TokenMeter record={active} />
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
      </div>
    </>
  );
}
