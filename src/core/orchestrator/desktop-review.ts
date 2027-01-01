import { mkdirSync, readFileSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { taskNode, type WorktreeRecord } from "../../shared/orchestrator";
import { containsSecret } from "../../shared/privacy";
import { integrateTasks } from "./integrator";
import {
  applyValidatedBranches,
  previewValidatedBranches,
} from "./branch-apply";
import type { GitWorktreeManager } from "./worktree";

export type DesktopReview = Awaited<ReturnType<typeof prepareDesktopReview>>;

// Only already checked local drafts reach this adapter. No worker receives
// repository access, and no model or project command runs during validation.
export async function prepareDesktopReview(
  manager: GitWorktreeManager,
  repoRoot: string,
  storage: string,
  id: string,
  pair: Awaited<ReturnType<GitWorktreeManager["reviewPair"]>>,
  drafts: Parameters<GitWorktreeManager["reviewPair"]>[1],
  guard: () => void,
  signal: AbortSignal,
  onStart?: () => void,
) {
  await manager.checkReviewCapacity(repoRoot, pair.baseCommit, storage);
  guard();
  onStart?.();
  const root = join(storage, "review-" + id);
  mkdirSync(root, { mode: 0o700 });
  const records: WorktreeRecord[] = [];
  const stagedHeads = new Map<string, string>();
  const tasks = drafts.map(({ path }, i) =>
    taskNode.parse({
      id: "Edit" + (i + 1) + "-" + id,
      title: "Checked edit " + (i + 1),
      objective: "Verify the exact reviewed source",
      requiresWorktree: true,
      touchedPaths: [path],
      changedFiles: [path],
      status: "completed",
    }),
  );
  for (const [i, draft] of drafts.entries()) {
    guard();
    const record = await manager.create(
      repoRoot,
      tasks[i].id,
      pair.baseCommit,
      root,
    );
    records.push(record);
    guard();
    const staged = await manager.stageAndCommitEdits(
      record,
      [{ path: draft.path, content: draft.next }],
      { allowedPaths: [draft.path], message: "RELAY checked edit " + (i + 1) },
    );
    stagedHeads.set(record.taskId, staged.head);
  }
  const report = await integrateTasks({
    manager,
    graphId: id,
    tasks,
    worktrees: records,
    signal,
    validate: async (_files, _signal, cwd) => {
      guard();
      const ok =
        !!cwd &&
        drafts.every(({ path, next }) =>
          readFileSync(join(cwd, path)).equals(Buffer.from(next)),
        );
      return {
        ok,
        output: ok
          ? "Both checked drafts match."
          : "Combined checkout changed.",
      };
    },
  });
  const options = { manager, repoRoot, records, report };
  const preview = await previewValidatedBranches(options);
  guard();
  if (
    preview.branches.some((b) => stagedHeads.get(b.taskId) !== b.head) ||
    preview.ownerRef !== pair.ownerRef ||
    preview.combinedTree !== pair.tree ||
    preview.baseCommit !== pair.baseCommit ||
    preview.truncated ||
    containsSecret(preview.diff)
  )
    throw Error("Cannot verify a complete combined diff.");
  return {
    preview,
    pairDigest: pair.digest,
    async apply(
      expectedDigest: string,
      guard: () => void,
      signal: AbortSignal,
    ) {
      guard();
      const result = await applyValidatedBranches({
        ...options,
        preview,
        authorized: true,
        expectedDigest,
        guard,
        signal,
        cleanup: true,
      });
      if (result.cleaned.length === records.length) {
        try {
          rmdirSync(root);
        } catch {
          /* Preserve unexpected files. */
        }
      }
      return result;
    },
  };
}
