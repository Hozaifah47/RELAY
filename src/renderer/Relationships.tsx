import { useMemo, useState, useRef } from "react";
import { moveFocus } from "./Yggdrasil";
import type { Branch, Mark } from "./yggdrasil-layout";
import g from "./graph.module.css";

const step = 12;
export function Relationships({
  nodes,
  focus,
  pick,
  marks,
}: {
  nodes: Branch[];
  focus: string;
  pick: (id: string) => void;
  marks: Map<string, Mark>;
}) {
  const [page, show] = useState(0);
  const heading = useRef<HTMLButtonElement>(null);
  const visible = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const center = visible.get(focus) ?? nodes[0];
  const edges = useMemo(() => {
    const matches: { node: Branch; label: string; incoming: boolean }[] = [];
    for (const from of nodes) {
      for (const link of from.links) {
        const to = visible.get(link.to);
        if (!to) continue;
        if (from === center)
          matches.push({ node: to, label: link.label, incoming: false });
        else if (to === center)
          matches.push({ node: from, label: link.label, incoming: true });
      }
    }
    return matches;
  }, [center, nodes, visible]);
  if (!center) return <p>No matching nodes.</p>;
  const start = Math.min(
    page * step,
    Math.max(0, Math.floor((edges.length - 1) / step) * step),
  );
  const end = Math.min(start + step, edges.length);
  return (
    <div
      role="group"
      aria-label="Relationship graph"
      className={g.relations}
      onKeyDown={moveFocus}
    >
      <button
        ref={heading}
        data-point={center.id}
        aria-label={"Inspect " + center.id}
        onClick={() => pick(center.id)}
      >
        <strong>{center.title}</strong>
        <small>
          {center.id} {marks.get(center.id)}
        </small>
      </button>
      {!edges.length && <p>No links to other visible nodes.</p>}
      {edges.slice(start, end).map(({ node, label, incoming }, i) => (
        <div key={start + i}>
          <span
            aria-label={incoming ? "Incoming " + label : "Outgoing " + label}
          >
            {incoming ? "← " : ""}
            {label}
            {incoming ? "" : " →"}
          </span>
          <button
            data-point={node.id}
            aria-label={"Follow " + node.id}
            onClick={() => {
              show(0);
              pick(node.id);
              heading.current?.focus();
            }}
          >
            {node.title}
            <small>
              {node.id} {marks.get(node.id)}
            </small>
          </button>
        </div>
      ))}
      {edges.length > step && (
        <div>
          <button disabled={!start} onClick={() => show(start / step - 1)}>
            Previous
          </button>
          <small>
            {start + 1}–{end} of {edges.length} links
          </small>
          <button
            disabled={end === edges.length}
            onClick={() => show(start / step + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
