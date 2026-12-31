import type {
  ExecutionSession,
  TaskGraph,
  TaskNode,
  WorktreeRecord,
} from "../../shared/orchestrator";
import { integrateTasks, type IntegrationValidator } from "./integrator";
import { GitWorktreeManager } from "./worktree";
import {
  ParallelScheduler,
  type TaskExecutor,
  type SchedulerCallbacks,
} from "./scheduler";
import type { AgentRegistry } from "./registry";
import type { ResourceGovernor } from "./resources";

type WorkspaceRun = {
  devices?: SchedulerCallbacks["devices"];
  manager?: GitWorktreeManager;
  worktrees?: WorktreeRecord[];
  graph: TaskGraph;
  registry: AgentRegistry;
  governor: ResourceGovernor;
  repository: string;
  baseCommit: string;
  worktreeRoot: string;
  signal: AbortSignal;
  authorize: (
    task: TaskNode,
    session: ExecutionSession,
  ) => boolean | Promise<boolean>;
  execute: TaskExecutor;
  validate: IntegrationValidator;
  checkpoint: NonNullable<SchedulerCallbacks["onSave"]>;
};

// Only the host supplies the repository, reviewed commit, executor and checks.
// A worktree isolates changes. The executor still needs its own tool sandbox.
export async function runWorkspaceGraph(run: WorkspaceRun) {
  const { graph, baseCommit, signal } = run;
  if (
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(baseCommit) ||
    graph.status !== "draft" ||
    graph.tasks.some(
      (t) => t.status !== "queued" || t.attempts || t.approvedActions.length,
    )
  )
    throw Error("Review a fresh plan and commit before starting.");
  if (run.worktrees?.length) {
    throw Error("Expected an empty worktrees array.");
  }
  const manager = run.manager ?? new GitWorktreeManager();
  const worktrees: WorktreeRecord[] = run.worktrees ?? [];
  const scheduler = new ParallelScheduler(run.registry, run.governor, {
    devices: run.devices,
    onSave: (snapshot, sessions, messages) => {
      if (snapshot.status !== "completed")
        run.checkpoint(snapshot, sessions, messages);
    },
    workspace: async (task, session, control) => {
      if ((await run.authorize(task, session)) !== true)
        throw Error("Workspace permission denied.");
      control.throwIfAborted();
      const record = await manager.create(
        run.repository,
        task.id,
        baseCommit,
        run.worktreeRoot,
      );
      worktrees.push(record);
      return {
        path: record.path,
        branch: record.branch,
        inspect: async () => {
          const actual = await manager.inspectChanges(record);
          if (
            actual.some(
              (file) =>
                !task.touchedPaths.some(
                  (path) => file === path || file.startsWith(path + "/"),
                ),
            )
          )
            throw Error("Changes exceed the approved assignment.");
          return actual;
        },
      };
    },
  });
  const execution = await scheduler.run(
    graph,
    async (input) => {
      if ((await run.authorize(input.task, input.session)) !== true)
        throw Error("Execution permission denied.");
      input.signal.throwIfAborted();
      return run.execute(input);
    },
    signal,
  );
  const ready = execution.status === "completed";
  if (ready) execution.status = "running";
  const integration = await integrateTasks({
    graphId: graph.id,
    tasks: graph.tasks,
    worktrees,
    signal,
    validate: run.validate,
  });
  if (ready) {
    execution.status = signal.aborted
      ? "cancelled"
      : integration.status === "passed"
        ? "completed"
        : "failed";
    run.checkpoint(graph, scheduler.sessions, scheduler.messages);
  }
  return {
    graph,
    worktrees,
    integration,
    sessions: scheduler.sessions,
    messages: scheduler.messages,
  };
}
