import type {
  IntegrationReport,
  WorktreeRecord,
} from "../../shared/orchestrator";
import type { TaskExecutionInput, TaskExecutor } from "./scheduler";
import {
  GitWorktreeManager,
  type BranchApplyPreview,
  type BranchApplyResult,
  type WorktreeFileEdit,
} from "./worktree";

export type MultiFileAgentOutput = {
  summary: string;
  edits: WorktreeFileEdit[];
};

export type MultiFileExecutorOptions = {
  manager: GitWorktreeManager;
  worktrees: () => WorktreeRecord[];
  produce: (input: TaskExecutionInput) => Promise<MultiFileAgentOutput>;
};

// Adapt a text-only agent producing structured multi-file edits into a
// sandboxed worktree executor. Edits are strictly checked against
// task.touchedPaths, symlink-free, size-bounded, secret-checked and committed
// inside the isolated task worktree before returning.
export function createSandboxedMultiFileExecutor(
  options: MultiFileExecutorOptions,
): TaskExecutor {
  return async (input) => {
    const { task, session, signal } = input;
    signal.throwIfAborted();
    if (!task.requiresWorktree || !session.worktreePath) {
      throw Error("Sandboxed multi-file execution requires a task worktree.");
    }
    if (!task.touchedPaths.length) {
      throw Error("Task must declare approved touchedPaths.");
    }
    const record = options
      .worktrees()
      .find(
        (candidate) =>
          candidate.taskId === task.id &&
          candidate.path === session.worktreePath &&
          candidate.branch === session.branchName,
      );
    if (!record) {
      throw Error("No matching owned worktree record for task.");
    }
    const allowedPaths = [...task.touchedPaths];
    const message = `RELAY task ${task.id}`;
    const output = await options.produce(input);
    signal.throwIfAborted();
    if (!output || typeof output !== "object" || !Array.isArray(output.edits)) {
      throw Error("Agent output must include an edits array.");
    }
    const { changedFiles } = await options.manager.stageAndCommitEdits(
      record,
      output.edits,
      {
        allowedPaths,
        message,
      },
    );
    return {
      summary: output.summary,
      changedFiles,
      artifacts: changedFiles,
    };
  };
}

function assertReportMatchesWorktrees(
  report: IntegrationReport,
  records: WorktreeRecord[],
): asserts report is IntegrationReport & {
  snapshot: NonNullable<IntegrationReport["snapshot"]>;
} {
  if (report.status !== "passed") {
    throw Error("Only passed integration reports can be previewed or applied.");
  }
  if (!report.snapshot)
    throw Error("Missing validated Git snapshot. Run integration again.");
  const seenRecords = new Set<WorktreeRecord>();
  const seenTaskIds = new Set<string>();
  const checked = new Set(report.checkedTasks);
  for (const record of records) {
    if (seenRecords.has(record) || seenTaskIds.has(record.taskId)) {
      throw Error(`Duplicate worktree record for task "${record.taskId}".`);
    }
    seenRecords.add(record);
    seenTaskIds.add(record.taskId);
    if (!checked.has(record.taskId)) {
      throw Error(`Worktree "${record.taskId}" is not in the passed report.`);
    }
  }
  const reported = [...new Set(report.changedFiles)].sort();
  const actual = [...new Set(records.flatMap((r) => r.changedFiles))].sort();
  if (
    reported.length !== actual.length ||
    reported.some((file, i) => file !== actual[i])
  ) {
    throw Error("Worktree changedFiles do not match the integration report.");
  }
}

export async function previewValidatedBranches(options: {
  manager: GitWorktreeManager;
  repoRoot: string;
  records: WorktreeRecord[];
  report: IntegrationReport;
}): Promise<BranchApplyPreview> {
  assertReportMatchesWorktrees(options.report, options.records);
  const preview = await options.manager.previewValidated(
    options.repoRoot,
    options.records,
    options.report.graphId,
    options.report.snapshot,
  );
  const reported = [...new Set(options.report.changedFiles)].sort();
  if (
    reported.length !== preview.changedFiles.length ||
    reported.some((file) => !preview.changedFiles.includes(file))
  ) {
    throw Error("Combined branch diff does not match the integration report.");
  }
  return preview;
}

export async function applyValidatedBranches(options: {
  manager: GitWorktreeManager;
  repoRoot: string;
  records: WorktreeRecord[];
  report: IntegrationReport;
  preview: BranchApplyPreview;
  expectedDigest: string;
  authorized: boolean;
  message?: string;
  cleanup?: boolean;
  guard?: () => void;
  signal?: AbortSignal;
}): Promise<BranchApplyResult> {
  assertReportMatchesWorktrees(options.report, options.records);
  if (options.report.graphId !== options.preview.graphId) {
    throw Error("Integration report does not match the preview graph.");
  }
  return options.manager.applyValidated(
    options.repoRoot,
    options.records,
    options.preview,
    {
      validated: options.report.snapshot,
      expectedDigest: options.expectedDigest,
      authorized: options.authorized,
      message: options.message,
      cleanup: options.cleanup,
      guard: options.guard,
      signal: options.signal,
    },
  );
}

export async function rollbackAppliedBranches(options: {
  manager: GitWorktreeManager;
  repoRoot: string;
  applied: BranchApplyResult;
}): Promise<void> {
  return options.manager.rollbackApplied(options.repoRoot, options.applied);
}
