import { useEffect, useState } from "react";
import { ReactFlow, Background, Controls } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Snapshot } from "../shared/protocol";
import { contract } from "../shared/team";
import s from "./style.module.css";
export function TeamPanel({
  data,
  run,
}: {
  data: Snapshot;
  run: (job: Promise<Snapshot>) => Promise<boolean>;
}) {
  const [tab, change] = useState("Team map"),
    [id, choose] = useState("Timing"),
    [mixed, mix] = useState(true),
    [single, one] = useState(false);
  const t = data.team,
    active = t && ["running", "stopping"].includes(t.status);
  useEffect(() => {
    if (active) {
      const timer = setInterval(
        () => void run(window.relay.teamStatus({})),
        300,
      );
      return () => clearInterval(timer);
    }
  }, [active]);
  const selected = t?.steps.find((step) => step.id === id);
  const positions = [
    [150, 0],
    [0, 85],
    [300, 85],
    [150, 170],
    [150, 255],
    [150, 340],
  ];
  return (
    <>
      <h1>Offline lyrics · OrpheTune</h1>
      <p>
        Local ACP exercise. Two workers propose a parser and a display change in
        disposable copies. A reviewer tests the integration, requests a repair
        and checks the layout. Both provider profiles use fixtures.
      </p>
      {!active && (
        <div className={s.row}>
          <button aria-pressed={mixed} onClick={() => mix(!mixed)}>
            {mixed ? "OpenCode + Antigravity" : "Two OpenCode sessions"}
          </button>
          <button aria-pressed={single} onClick={() => one(!single)}>
            {single ? "One active worker" : "Two active workers"}
          </button>
          <button
            className={s.primary}
            onClick={() =>
              run(
                window.relay.teamStart({
                  mode: mixed ? "mixed" : "same",
                  limit: single ? 1 : 2,
                }),
              )
            }
          >
            Run team fixture
          </button>
        </div>
      )}
      {active && (
        <button
          className={s.danger}
          onClick={() => run(window.relay.teamStop({ id: t.id }))}
        >
          Stop team
        </button>
      )}
      {t && (
        <>
          <h2>Team {t.status}</h2>
          {t.status === "paused" && (
            <div className={s.row}>
              {(["OpenCode", "Antigravity"] as const).map((owner) => (
                <button
                  key={owner}
                  onClick={() =>
                    run(window.relay.teamResume({ id: t.id, owner }))
                  }
                >
                  Resume with {owner}
                </button>
              ))}
            </div>
          )}
          <div className={s.row}>
            {["Team map", "Tasks", "Room", "Changes"].map((key) => (
              <button
                key={key}
                aria-current={tab === key ? "page" : undefined}
                onClick={() => change(key)}
              >
                {key}
              </button>
            ))}
          </div>
          {tab === "Team map" && (
            <>
              <div style={{ height: 365, background: "#101419" }}>
                <ReactFlow
                  colorMode="dark"
                  fitView
                  nodesDraggable={false}
                  nodesConnectable={false}
                  onNodeClick={(_, node) => choose(node.id)}
                  nodes={t.steps.map((step, i) => ({
                    id: step.id,
                    position: { x: positions[i][0], y: positions[i][1] },
                    data: { label: step.id + " · " + step.owner },
                    style: {
                      width: 220,
                      background: step.id === id ? "#21473e" : "#141920",
                      color: "#edf2f5",
                      borderColor: step.id === id ? "#63f5c2" : "#475464",
                      fontSize: 15,
                    },
                  }))}
                  edges={t.steps.flatMap((step) =>
                    step.needs.map((n) => ({
                      id: n + step.id,
                      source: n,
                      target: step.id,
                    })),
                  )}
                >
                  <Background />
                  <Controls showInteractive={false} />
                </ReactFlow>
              </div>
              {selected && (
                <section>
                  <h2>
                    {selected.id} · {selected.status}
                  </h2>
                  <p>{contract}</p>
                  <p>
                    Assigned to {selected.owner}. Access limited to the
                    disposable exercise.
                  </p>
                  <code>{selected.evidence}</code>
                </section>
              )}
            </>
          )}
          {tab === "Tasks" &&
            t.steps.map((step) => (
              <article key={step.id}>
                <b>
                  {step.id} · {step.status}
                </b>
                <p>
                  {step.owner} ·{" "}
                  {step.needs.length
                    ? "After " + step.needs.join(", ")
                    : "First step"}
                </p>
                <code>{step.evidence}</code>
              </article>
            ))}
          {tab === "Room" &&
            t.messages.map((m) => (
              <article key={m.id}>
                <b>
                  {m.from} to {m.to}
                </b>
                <p>{m.text}</p>
                <small>{new Date(m.stamp).toLocaleTimeString()}</small>
              </article>
            ))}
          {tab === "Changes" && (
            <>
              <p>Integration directory</p>
              <code>{t.directory}/integration</code>
              {Object.entries(t.patches).map(([name, code]) => (
                <article key={name}>
                  <b>{name}</b>
                  <pre>{code}</pre>
                </article>
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}
