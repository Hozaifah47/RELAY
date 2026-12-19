import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { layoutTree, type Branch, type Mark } from "./yggdrasil-layout";
import { drawMarks, drawTree } from "./fibers";
import g from "./graph.module.css";

export function moveFocus(e: KeyboardEvent<HTMLElement>) {
  const keys = [
    "ArrowDown",
    "ArrowRight",
    "ArrowUp",
    "ArrowLeft",
    "Home",
    "End",
  ];
  if (!keys.includes(e.key)) return;
  const buttons = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>(
      "button[data-point]:enabled",
    ),
  );
  const i = buttons.indexOf(e.target as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  const index =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? buttons.length - 1
        : i + (keys.indexOf(e.key) < 2 ? 1 : -1);
  buttons[(index + buttons.length) % buttons.length]?.focus();
}
type Props = {
  nodes: Branch[];
  focus: string;
  marks: Map<string, Mark>;
  zoom: number;
  setZoom: (zoom: number) => void;
  pick: (id: string) => void;
};
function paint(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(3500000 / (w * h)));
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const c = canvas.getContext("2d");
  if (c) {
    c.scale(ratio, ratio);
    draw(c);
  }
}
export function Yggdrasil({ nodes, focus, marks, zoom, setZoom, pick }: Props) {
  const box = useRef<HTMLDivElement>(null),
    base = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
  const [size, resize] = useState([0, 0]);
  const [visible, show] = useState(!document.hidden);
  const [groups, drill] = useState<string[][]>([]);
  const active = groups.at(-1);
  const subset = useMemo(() => {
    if (!active) return nodes;
    const selected = new Set(active);
    return nodes.filter((n) => selected.has(n.id));
  }, [nodes, active]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      resize([Math.round(width), Math.round(height)]);
    });
    observer.observe(box.current!);
    const update = () => show(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const [viewport, height] = size;
  const width = Math.round((viewport * zoom) / 100),
    h = Math.round((height * zoom) / 100);
  const shape = useMemo(() => layoutTree(subset, width, h), [subset, width, h]);
  useLayoutEffect(() => {
    if (!visible) {
      base.current!.width = overlay.current!.width = 0;
      return;
    }
    if (width && h) paint(base.current!, width, h, (c) => drawTree(c, shape));
  }, [visible, width, h, shape]);
  useLayoutEffect(() => {
    if (!visible || !width || !h) return;
    const neighbors = new Set(
      nodes.find((n) => n.id === focus)?.links.map((l) => l.to),
    );
    for (const node of nodes)
      if (node.links.some((l) => l.to === focus)) neighbors.add(node.id);
    paint(overlay.current!, width, h, (c) =>
      drawMarks(c, shape, marks, focus, neighbors),
    );
  }, [visible, width, h, shape, nodes, focus, marks]);
  useLayoutEffect(() => {
    if (!box.current) return;
    box.current.scrollLeft = (width - viewport) / 2;
    box.current.scrollTop = (h - height) / 2;
  }, [width, h, height, viewport]);
  const priorFocus = useRef("");
  useEffect(() => {
    if (!width || !h || priorFocus.current === focus) return;
    priorFocus.current = focus;
    if (!focus || !nodes.some((n) => n.id === focus)) return;
    const next = active?.includes(focus) ? [...groups] : [];
    let level = next.length ? subset : nodes;
    while (level.length > 1) {
      const match = layoutTree(level, width, h).tips.find((t) =>
        t.members.includes(focus),
      );
      if (
        !match ||
        match.members.length < 2 ||
        match.members.length === level.length
      )
        break;
      next.push(match.members);
      const ids = new Set(match.members);
      level = level.filter((n) => ids.has(n.id));
    }
    if (active !== next.at(-1)) drill(next);
  }, [focus, active, nodes, groups, subset, width, h]);
  useEffect(() => {
    if (!focus) return;
    const target = Array.from(
      box.current?.querySelectorAll<HTMLButtonElement>("button[data-point]") ??
        [],
    ).find((b) => b.dataset.point === focus);
    if (target && zoom > 100)
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [focus, zoom, shape]);
  return (
    <>
      <div
        className={g.viewport}
        ref={box}
        onKeyDown={moveFocus}
        role="group"
        aria-label="Yggdrasil memory map"
      >
        <div className={g.scene} style={{ width, height: h }}>
          <canvas aria-hidden="true" ref={base} />
          <canvas aria-hidden="true" ref={overlay} />
          {width > 0 &&
            shape.tips.map((t) => {
              const cluster = t.members.length > 1;
              const mark = cluster ? undefined : marks.get(t.id);
              const included = t.members.filter(
                (id) => marks.get(id) === "confirmed",
              ).length;
              const label = cluster
                ? t.title + (included ? " · " + included + " sent" : "")
                : t.title;
              const x = Math.max(
                2,
                Math.min(
                  width - t.labelWidth - 2,
                  t.x - t.labelWidth * (t.side < 0 ? 0.6 : 0.4),
                ),
              );
              return (
                <button
                  key={t.id}
                  data-point={t.id}
                  data-mark={mark}
                  aria-description={
                    cluster ? label : [label, mark].filter(Boolean).join(" · ")
                  }
                  className={g.tip}
                  aria-current={!cluster && t.id === focus ? true : undefined}
                  aria-label={
                    cluster
                      ? "Expand " + t.title + " from " + t.id
                      : "Focus " + t.id
                  }
                  title={cluster ? "Expand " + label : t.title + " · " + t.id}
                  style={{ left: x, top: t.y - 50, width: t.labelWidth }}
                  onClick={() => {
                    if (cluster) {
                      drill([...groups, t.members]);
                    } else pick(t.id);
                  }}
                >
                  <span>{cluster ? "+ " + label : label}</span>
                  <i style={{ left: t.x - x }} />
                </button>
              );
            })}
        </div>
      </div>
      <div className={g.tools}>
        <button
          aria-label="Zoom out"
          disabled={zoom <= 60}
          onClick={() => setZoom(zoom - 20)}
        >
          [−]
        </button>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 220}
          onClick={() => setZoom(zoom + 20)}
        >
          [+]
        </button>
        <span>{zoom}%</span>
        <button
          disabled={zoom === 100 && !groups.length}
          onClick={() => {
            drill([]);
            setZoom(100);
          }}
        >
          Fit
        </button>
        {!!groups.length && (
          <button onClick={() => drill(groups.slice(0, -1))}>Back</button>
        )}
      </div>
    </>
  );
}
