import type { Coordination } from "./delegation";
import {
  type TaskGraph,
  type AgentMessage,
  type IntegrationReport,
  taskNode,
} from "./orchestrator";
import { redact } from "./privacy";

function ogText(value: string) {
  return JSON.stringify(redact(value));
}

// Durable World Tree (.og) export for projects, tasks, dependencies, agents, decisions and artifacts.
// Uses raw JSON blocks so arbitrary summaries or ::end literals remain completely inert.
export function exportOrchestrationToObjectGraph(
  graph: TaskGraph,
  messages: AgentMessage[] = [],
  integration?: IntegrationReport,
): string {
  const blocks: string[] = [];
  const ids = new Set(graph.tasks.map((t) => t.id));
  if (
    graph.tasks.some(
      (t) =>
        !/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(t.id) ||
        t.dependencies.some((d) => !ids.has(d)),
    )
  )
    throw Error("Invalid graph identifiers.");
  const agents = new Map<string, string>();
  for (const task of graph.tasks) {
    const agent = task.assignedAgentId;
    if (!agent || agents.has(agent)) continue;
    const id = "worker-" + (agents.size + 1);
    agents.set(agent, id);
    blocks.push(
      [
        `::node[id=${id} type=agent]`,
        "::summary[raw]",
        ogText(agent),
        "::end",
        "::end",
      ].join("\n"),
    );
  }
  const projectId = `project-${graph.projectId.replace(/[^A-Za-z0-9_-]/g, "-")}`;
  blocks.push(
    [
      `::node[id=${projectId} type=project]`,
      "::summary[raw]",
      ogText(graph.objective),
      "::end",
      "::end",
    ].join("\n"),
  );

  for (const t of graph.tasks) {
    const id = `task-${t.id}`;
    const summaryParts = [
      `${t.title} [${t.status}]`,
      t.assignedAgentId ? `agent=${t.assignedAgentId}` : undefined,
      t.assignedModelId ? `model=${t.assignedModelId}` : undefined,
      t.summary,
    ].filter(Boolean);
    const edges = [
      `->[:belongs_to] ${projectId}`,
      ...(t.assignedAgentId
        ? [`->[:assigned_to] ${agents.get(t.assignedAgentId)}`]
        : []),
      ...t.dependencies.map((d) => `->[:requires] task-${d}`),
    ];
    blocks.push(
      [
        `::node[id=${id} type=task]`,
        "::summary[raw]",
        ogText(summaryParts.join(" · ")),
        "::end",
        "::edges",
        ...edges,
        "::end",
        "::end",
      ].join("\n"),
    );
  }

  for (const m of messages.filter(
    (item) =>
      item.graphId === graph.id &&
      ids.has(item.taskId) &&
      (item.kind === "finding" || item.kind === "deliverable"),
  )) {
    const id = `note-${m.id.replace(/[^A-Za-z0-9_-]/g, "")}`;
    blocks.push(
      [
        `::node[id=${id} type=decision]`,
        "::summary[raw]",
        ogText(`${m.kind}: ${m.summary}`),
        "::end",
        "::edges",
        `->[:documents] task-${m.taskId}`,
        "::end",
        "::end",
      ].join("\n"),
    );
  }

  if (integration?.graphId === graph.id) {
    blocks.push(
      [
        `::node[id=integration-${graph.id.replace(/[^A-Za-z0-9_-]/g, "-")} type=result]`,
        "::summary[raw]",
        ogText(
          `Integration ${integration.status}: ${integration.changedFiles.length} file(s), ${integration.conflicts.length} conflict(s)`,
        ),
        "::end",
        "::end",
      ].join("\n"),
    );
  }

  return blocks.join("\n");
}

// Rebuild from the existing scoped receipt. Keep the prompt, sources and replies
// in their original stores so forgetting a mission cannot leave a second copy.
export function teamReceiptGraph(
  id: string,
  team: Pick<Coordination, "calls" | "verdict">,
) {
  const completed = new Map<string, string>();
  const tasks = team.calls.map((call, index) => {
    const key = "Call" + (index + 1);
    const dependencies =
      call.stage === "work"
        ? [
            "Call1",
            ...(call.needs ?? []).flatMap((n) => completed.get(n) ?? []),
          ]
        : call.stage === "combine"
          ? [...completed.values()]
          : index
            ? ["Call" + index]
            : [];
    if (call.assignment && call.status === "completed")
      completed.set(call.assignment, key);
    return taskNode.parse({
      id: key,
      title: call.stage + " " + (index + 1),
      objective: call.stage,
      dependencies,
      status: call.status === "running" ? "paused" : call.status,
      assignedAgentId: call.model.provider,
      assignedModelId: call.model.id,
      summary: call.status === "running" ? "Interrupted" : undefined,
    });
  });
  if (!tasks.length) return "";
  return exportOrchestrationToObjectGraph({
    id,
    projectId: id,
    objective: "Team review · " + team.verdict,
    status: team.verdict === "accepted" ? "completed" : "failed",
    tasks,
    createdAt: team.calls[0].started,
    updatedAt: team.calls.at(-1)?.finished ?? team.calls[0].started,
    preference: "balanced",
    mode: "automatic",
  });
}
