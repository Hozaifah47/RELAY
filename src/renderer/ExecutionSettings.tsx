import type { DispatchBlocker } from "../shared/execution";
import { useState } from "react";
import type { Controls } from "./Permissions";
import type { Args } from "../shared/protocol";
import s from "./style.module.css";

const missing: Record<DispatchBlocker, string> = {
  isolation: "enforced text-only access",
  launch: "supervised thread creation",
  read: "scoped result reads",
  interrupt: "run-specific cancellation",
  lookup: "request lookup",
};
export function ExecutionSettings({ data, run }: Controls) {
  const [pending, setPending] = useState<Args<"agentBackend">["action"]>();
  const state = data.execution;
  if (!state) return null;
  const change = async (action: Args<"agentBackend">["action"]) => {
    setPending(action);
    try {
      await run(window.relay.agentBackend({ action, project: data.project }));
    } finally {
      setPending((current) => (current === action ? undefined : current));
    }
  };
  const connected = state.status === "connected";
  const instructions = {
    unchecked:
      "Run diagnostics to check the local CLI. No connection is opened at startup.",
    missing:
      "T3 CLI unavailable. Check its launcher in ~/.local/bin or use the direct adapters.",
    offline: "No local endpoint found. Check whether T3 Code is running.",
    "remote blocked":
      "T3 advertises a remote Connect address. RELAY accepts loopback only. Direct adapters remain available.",
    "authorization required":
      "Choose read access in the browser. RELAY keeps sign-in data in memory for this session.",
    incompatible:
      "Could not verify a local T3 interface. Check the installed version and loopback settings.",
    disabled: "T3 disabled by configuration.",
    "connection failed":
      "Check the running server and approve access in T3. No tasks were retried.",
    connected:
      "Manage agent sign-in and provider approvals in T3. Each new run still needs your workspace permissions.",
  };
  const enabled = data.delegation?.catalogs.some(
    (c) => c.backend === "t3" && c.status === "ready",
  );
  return (
    <details className={s.execution}>
      <summary>
        T3 Code · {state.version ?? state.status}
        {state.version && " · " + state.status}
      </summary>
      <label>
        Execution backend
        <select
          disabled={!!pending || state.status === "disabled"}
          value={state.preference}
          onChange={(e) =>
            void change(
              e.currentTarget.value === "direct" ? "direct" : "prefer-t3",
            )
          }
        >
          <option value="prefer-t3">Prefer T3 when available</option>
          <option value="direct">Direct adapters only</option>
        </select>
      </label>
      <p role="status">
        {pending ? "Checking T3 Code…" : instructions[state.status]}
      </p>
      {state.version && (
        <small>
          CLI {state.version} · {state.environment ?? "No local endpoint"} ·
          Background service{" "}
          {state.service === undefined
            ? "unknown"
            : state.service
              ? "installed"
              : "not installed"}
        </small>
      )}
      {state.limits?.map((l, i) => (
        <small key={i}>
          {l.driver} · {l.remaining}% remaining in the tightest cached window ·{" "}
          {new Date(l.checked).toLocaleString()}
        </small>
      ))}
      {state.lastConnected && (
        <small>
          Last connected {new Date(state.lastConnected).toLocaleString()}
        </small>
      )}
      {state.capabilities.length > 0 && (
        <small>Detected · {state.capabilities.join(" · ")}</small>
      )}
      <div className={s.row}>
        <button
          disabled={!!pending || state.status === "disabled"}
          onClick={() => void change("diagnose")}
        >
          Run diagnostics
        </button>
        {state.capabilities.includes("environments") && (
          <button
            disabled={!!pending || data.gateway?.localOnly !== false}
            onClick={() => void change("environments")}
          >
            Check linked environments
          </button>
        )}
        {state.linkedCount !== undefined && (
          <small>Linked environments at last check · {state.linkedCount}</small>
        )}
        {state.preference === "prefer-t3" &&
          (connected ||
            state.status === "authorization required" ||
            state.status === "connection failed") && (
            <button
              disabled={!!pending || state.status === "disabled"}
              onClick={() => void change("connect")}
            >
              {connected
                ? "Refresh providers"
                : state.lastConnected
                  ? "Reconnect"
                  : "Connect through T3"}
            </button>
          )}
        {(connected || pending === "connect" || pending === "diagnose") && (
          <button
            disabled={pending === "disconnect"}
            onClick={() => void change("disconnect")}
          >
            {connected ? "Disconnect T3" : "Cancel connection"}
          </button>
        )}
      </div>
      {connected && !enabled && (
        <p>
          {state.dispatchBlockers?.length ? (
            <>
              T3 dispatch is blocked. This connection lacks{" "}
              {state.dispatchBlockers.map((k) => missing[k]).join(", ")}.
            </>
          ) : (
            "No eligible T3 agent is available."
          )}{" "}
          Use a checked direct agent in Missions.
        </p>
      )}
      {state.providers.map((p) => (
        <div className={s.backendProvider} key={p.id}>
          <strong>
            {p.name} · {p.id}
          </strong>
          <small>
            {p.available ? "Available" : "Unavailable"} · Authentication{" "}
            {p.auth} · {p.verified ? "Reply received" : "No confirmed reply"}
            {p.remaining !== undefined &&
              " · " + Math.round(p.remaining * 100) + "% remaining"}
          </small>
          {p.auth === "signed out" && (
            <p>
              Open T3 Settings → Providers to sign in, then refresh providers.
            </p>
          )}
          <small>{p.models.join(" · ") || "No models reported"}</small>
        </div>
      ))}
    </details>
  );
}
