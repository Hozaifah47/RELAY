import {
  agentMessage,
  executionSession,
  integrationReport,
  taskGraph,
  worktreeRecord,
} from "../../shared/orchestrator";
import { containsSecret } from "../../shared/privacy";
import type { Relay } from "../relay";
import { z } from "zod";

const persistedState = z.strictObject({
  graph: taskGraph,
  sessions: z.array(executionSession).max(100),
  messages: z.array(agentMessage).max(200),
  worktrees: z.array(worktreeRecord).max(64),
  integration: integrationReport.optional(),
});
export type PersistedOrchestratorState = z.infer<typeof persistedState>;

function stateKey(projectId: string) {
  return `orchestrator:state:${projectId}`;
}

export { exportOrchestrationToObjectGraph } from "../../shared/orchestration-graph";

export function saveOrchestratorState(
  core: Pick<Relay, "run">,
  state: PersistedOrchestratorState,
) {
  const validated = persistedState.parse(state);
  if (
    containsSecret(validated) ||
    validated.messages.some((m) => m.graphId !== validated.graph.id) ||
    (validated.integration &&
      validated.integration.graphId !== validated.graph.id)
  )
    throw Error("Invalid orchestration state.");
  core.run(
    "INSERT OR REPLACE INTO settings VALUES(?,?)",
    stateKey(validated.graph.projectId),
    JSON.stringify(validated),
  );
}

// Recover interrupted runs safely: never auto-replay running tasks with unknown side effects.
export function loadOrchestratorState(
  core: Pick<Relay, "rows" | "run">,
  projectId: string,
): PersistedOrchestratorState | undefined {
  const row = core.rows(
    "SELECT value FROM settings WHERE key=?",
    stateKey(projectId),
  )[0];
  if (!row) return undefined;
  const parsed = persistedState.parse(JSON.parse(String(row.value)));
  if (parsed.graph.projectId !== projectId || containsSecret(parsed))
    throw Error("Invalid orchestration state.");
  let changed = false;
  if (parsed.graph.status === "running") {
    parsed.graph.status = "paused";
    changed = true;
  }
  for (const t of parsed.graph.tasks) {
    if (t.status === "running") {
      t.status = "paused";
      t.error =
        "Interrupted before completion. Verify outcome before resuming.";
      changed = true;
    }
  }
  for (const s of parsed.sessions) {
    if (s.status === "running") {
      s.status = "cancelled";
      s.finishedAt = Date.now();
      changed = true;
    }
  }
  if (changed) saveOrchestratorState(core, parsed);
  return parsed;
}
