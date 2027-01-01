import {
  integrationReport,
  taskNode,
  type IntegrationConflict,
  type IntegrationReport,
  type TaskNode,
  type WorktreeRecord,
} from "../../shared/orchestrator";
import { redact } from "../../shared/privacy";
import { validateDag } from "./decomposer";
import { GitWorktreeManager, detectConflicts, pathAllowed } from "./worktree";

const MAX_VALIDATION_OUTPUT = 2000;
const MAX_OBJECTIVE_LENGTH = 1200;
const MAX_TASK_ID_LENGTH = 48;
const MAX_DEPENDENCIES = 16;
const MAX_TOUCHED_PATHS = 32;
const MAX_CONFLICT_PATHS = 16;
const MAX_PATH_LENGTH = 200;

export type ValidationResult = {
  ok: boolean;
  output: string;
};

export type IntegrationValidator = (
  changedFiles: string[],
  signal: AbortSignal,
  cwd?: string,
) => Promise<ValidationResult>;

export type IntegrationOptions = {
  graphId: string;
  tasks: TaskNode[];
  worktrees?: WorktreeRecord[];
  manager?: GitWorktreeManager;
  validate?: IntegrationValidator;
  signal?: AbortSignal;
  /** @deprecated Validation cannot authorize integration. */
  markIntegrated?: boolean;
  now?: number;
};

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, Math.max(0, maxLen - 3)) + "...";
}

function safeObjective(text: string): string {
  const sanitized = redact(text).trim() || "Resolve integration issue.";
  return truncate(sanitized, MAX_OBJECTIVE_LENGTH);
}

function allocateRepairTaskId(base: string, existingIds: Set<string>): string {
  const cleanBase = base
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, MAX_TASK_ID_LENGTH);
  if (cleanBase && !existingIds.has(cleanBase)) return cleanBase;
  for (let i = 1; i <= 999; i++) {
    const suffix = `-${i}`;
    const candidate = `${cleanBase.slice(0, MAX_TASK_ID_LENGTH - suffix.length)}${suffix}`;
    if (!existingIds.has(candidate)) return candidate;
  }
  return `Repair${Date.now()}`.slice(0, MAX_TASK_ID_LENGTH);
}

function buildConflictRepairTask(
  conflicts: IntegrationConflict[],
  existingIds: Set<string>,
): TaskNode {
  const conflictingTaskIds = [...new Set(conflicts.flatMap((c) => c.taskIds))]
    .sort()
    .slice(0, MAX_DEPENDENCIES);
  const conflictFiles = [...new Set(conflicts.map((c) => c.file))]
    .sort()
    .map((f) => f.slice(0, MAX_PATH_LENGTH));

  return taskNode.parse({
    id: allocateRepairTaskId("RepairConflict", existingIds),
    title: "Resolve overlapping file conflicts",
    objective: safeObjective(
      `Resolve concurrent modifications on ${conflictFiles.join(", ")} across tasks ${conflictingTaskIds.join(", ")} without restarting unrelated tasks.`,
    ),
    kind: "repair",
    dependencies: conflictingTaskIds,
    requiredCapabilities: ["code", "review"],
    deliverables: ["Conflict-free integrated changes for overlapping files"],
    validation: [
      "Zero remaining file conflicts; deterministic validation passes",
    ],
    touchedPaths: conflictFiles.slice(0, MAX_TOUCHED_PATHS),
    potentialConflicts: conflictFiles.slice(0, MAX_CONFLICT_PATHS),
    complexity: "medium",
    priority: 10,
    requiresWorktree: true,
  });
}

function buildValidationRepairTask(
  output: string,
  dependencyTaskIds: string[],
  changedFiles: string[],
  existingIds: Set<string>,
): TaskNode {
  const preview = truncate(
    redact(output).trim() || "Validation returned ok=false.",
    600,
  );
  const deps = [...new Set(dependencyTaskIds)]
    .sort()
    .slice(0, MAX_DEPENDENCIES);
  const paths = [...new Set(changedFiles)]
    .sort()
    .slice(0, MAX_TOUCHED_PATHS)
    .map((f) => f.slice(0, MAX_PATH_LENGTH));

  return taskNode.parse({
    id: allocateRepairTaskId("RepairValidation", existingIds),
    title: "Repair failing integration validation",
    objective: safeObjective(
      `Fix the failing deterministic validation without restarting unrelated tasks. Failure summary: ${preview}`,
    ),
    kind: "repair",
    dependencies: deps,
    requiredCapabilities: ["code", "review"],
    deliverables: ["Minimal fix resolving validation failure"],
    validation: ["Deterministic integration validation passes"],
    touchedPaths: paths,
    complexity: "medium",
    priority: 10,
    requiresWorktree: true,
  });
}

export async function integrateTasks(
  options: IntegrationOptions,
): Promise<IntegrationReport> {
  const now = options.now ?? Date.now();
  const tasks = options.tasks.map((task) => taskNode.parse(task));
  const checkedTasks = tasks
    .filter((task) => task.status === "completed")
    .map((task) => task.id);
  const ids = new Set(checkedTasks);
  const records = [...(options.worktrees ?? [])];
  const signal = options.signal ?? new AbortController().signal;
  const manager = options.manager ?? new GitWorktreeManager();
  const report = {
    graphId: options.graphId,
    checkedTasks,
    timestamp: now,
    changedFiles: [] as string[],
    conflicts: [],
  };
  const failed = (output: string, repair = false) => {
    const validationOutput = truncate(redact(output), MAX_VALIDATION_OUTPUT);
    const deps = repair
      ? records
          .filter((record) => record.changedFiles.length)
          .map((record) => record.taskId)
      : [];
    return integrationReport.parse({
      ...report,
      status: "validation-failed",
      validationOutput,
      repairTask: repair
        ? buildValidationRepairTask(
            validationOutput,
            deps.length ? deps : checkedTasks,
            report.changedFiles,
            ids,
          )
        : undefined,
    });
  };
  if (!tasks.length || checkedTasks.length !== tasks.length)
    return failed("All tasks must be completed before validation.");
  const validate = options.validate;
  let started = false;
  try {
    validateDag(tasks);
    signal.throwIfAborted();
    const covered = new Set(records.map((record) => record.taskId));
    if (
      covered.size !== records.length ||
      records.some(
        (record) =>
          !ids.has(record.taskId) ||
          !["created", "active", "conflict", "validated"].includes(
            record.status,
          ),
      )
    ) {
      return failed("Unexpected, duplicate or inactive task worktree.");
    }
    for (const record of records) {
      await manager.inspectChanges(record);
    }
    report.changedFiles = [
      ...new Set(records.flatMap((record) => record.changedFiles)),
    ].sort();
    const conflicts = detectConflicts(records);
    if (conflicts.length) {
      const conflicting = new Set(
        conflicts.flatMap((conflict) => conflict.taskIds),
      );
      for (const record of records) {
        if (conflicting.has(record.taskId)) {
          record.status = "conflict";
          record.updatedAt = now;
        }
      }
      return integrationReport.parse({
        ...report,
        status: "conflict",
        conflicts,
        repairTask: buildConflictRepairTask(conflicts, ids),
      });
    }
    if (
      tasks.some(
        (task) =>
          (task.requiresWorktree || task.changedFiles.length) &&
          !covered.has(task.id),
      )
    ) {
      return failed("Missing task worktree for reported changes.");
    }
    for (const task of tasks) {
      const actual = records.find((record) => record.taskId === task.id);
      if (
        actual &&
        (task.changedFiles.some(
          (file) => !actual.changedFiles.includes(file),
        ) ||
          (task.changedFiles.length > 0 &&
            actual.changedFiles.some(
              (file) => !task.changedFiles.includes(file),
            )) ||
          (task.touchedPaths.length > 0 &&
            actual.changedFiles.some(
              (file) => !pathAllowed(file, task.touchedPaths),
            )))
      ) {
        return failed("Reported changes do not match the task worktree.");
      }
    }
    if (!validate) return failed("No validation was run.");
    const run = async (cwd?: string) => {
      signal.throwIfAborted();
      started = true;
      return validate([...report.changedFiles], signal, cwd);
    };
    const initialStates = records.map((record) => record.status);
    let snapshot: IntegrationReport["snapshot"];
    const result = records.length
      ? await manager.withCombinedWorktree(records, (cwd, combined) => {
          snapshot = combined;
          return run(cwd);
        })
      : await run();
    signal.throwIfAborted();
    if (
      records.some((record, i) => record.status !== initialStates[i]) ||
      options.tasks.length !== tasks.length ||
      options.tasks.some(
        (task, i) => task.status !== "completed" || task.id !== tasks[i].id,
      )
    ) {
      return failed("Tasks changed during validation.");
    }
    if (result.ok !== true || typeof result.output !== "string")
      return failed(
        typeof result.output === "string"
          ? result.output
          : "Invalid validator result.",
        true,
      );
    const passed = integrationReport.parse({
      ...report,
      status: "passed",
      ...(snapshot && { snapshot }),
      validationOutput: truncate(redact(result.output), MAX_VALIDATION_OUTPUT),
    });
    for (const record of records) {
      record.status = "validated";
      record.updatedAt = now;
    }
    return passed;
  } catch (error) {
    return failed(
      error instanceof Error ? error.message : "Integration validation failed.",
      started && !signal.aborted,
    );
  }
}

export class IntegrationAgent {
  async integrate(options: IntegrationOptions): Promise<IntegrationReport> {
    return integrateTasks(options);
  }
}
