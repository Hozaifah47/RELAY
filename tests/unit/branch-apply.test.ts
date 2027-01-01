import { execFileSync } from "node:child_process";
import {
  existsSync,
  linkSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  agentRecord,
  taskGraph,
  taskNode,
  type WorktreeRecord,
} from "../../src/shared/orchestrator";
import {
  AgentRegistry,
  GitWorktreeManager,
  IntegrationAgent,
  ResourceGovernor,
  applyValidatedBranches,
  createSandboxedMultiFileExecutor,
  previewValidatedBranches,
  rollbackAppliedBranches,
  runWorkspaceGraph,
} from "../../src/core/orchestrator";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
  }).trim();
}

function initRepo(): {
  repoRoot: string;
  worktreeRoot: string;
  baseCommit: string;
} {
  const parent = makeTempDir("relay-branch-apply-");
  const repoRoot = join(parent, "repo");
  const worktreeRoot = join(parent, "worktrees");
  execFileSync("git", ["init", "-q", "-b", "main", repoRoot], {
    encoding: "utf8",
  });
  git(repoRoot, "config", "user.name", "Relay Test");
  git(repoRoot, "config", "user.email", "relay-test@example.com");
  git(repoRoot, "config", "commit.gpgsign", "false");
  writeFileSync(join(repoRoot, "a.ts"), "export const a = 1;\n", "utf8");
  writeFileSync(join(repoRoot, "b.ts"), "export const b = 2;\n", "utf8");
  writeFileSync(join(repoRoot, "obsolete.txt"), "remove me\n", "utf8");
  git(repoRoot, "add", ".");
  git(repoRoot, "commit", "-m", "initial commit");
  const baseCommit = git(repoRoot, "rev-parse", "HEAD");
  return { repoRoot, worktreeRoot, baseCommit };
}

function makeRegistry(): AgentRegistry {
  const registry = new AgentRegistry();
  for (const id of ["agent-1", "agent-2"]) {
    registry.register(
      agentRecord.parse({
        agentId: id,
        providerId: "local",
        accountId: id,
        displayName: id,
        models: [
          {
            id: "local/model",
            label: "Local",
            capabilities: ["code", "text", "worktree"],
            isLocal: true,
          },
        ],
        capabilities: ["code", "text", "worktree"],
        authStatus: "not-required",
        available: true,
        concurrencyLimit: 1,
        usageLimit: { state: "ok" },
        isLocal: true,
      }),
    );
  }
  return registry;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("stageAndCommitEdits sandbox", () => {
  it("applies writes, creations and deletions strictly inside the worktree", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(
      repoRoot,
      "MultiEdit",
      "HEAD",
      worktreeRoot,
    );

    const result = await manager.stageAndCommitEdits(
      wt,
      [
        { path: "a.ts", content: "export const a = 42;\n" },
        { path: "nested/helper.ts", content: "export const h = true;\n" },
        { path: "obsolete.txt", delete: true },
      ],
      {
        allowedPaths: ["a.ts", "nested", "obsolete.txt"],
        message: "Update a, add helper, remove obsolete",
      },
    );

    expect(result.changedFiles).toEqual([
      "a.ts",
      "nested/helper.ts",
      "obsolete.txt",
    ]);
    expect(git(wt.path, "status", "--porcelain")).toBe("");
    expect(readFileSync(join(wt.path, "a.ts"), "utf8")).toBe(
      "export const a = 42;\n",
    );
    expect(readFileSync(join(wt.path, "nested/helper.ts"), "utf8")).toBe(
      "export const h = true;\n",
    );
    expect(existsSync(join(wt.path, "obsolete.txt"))).toBe(false);
    // Owner checkout remains completely untouched.
    expect(readFileSync(join(repoRoot, "a.ts"), "utf8")).toBe(
      "export const a = 1;\n",
    );
    expect(existsSync(join(repoRoot, "obsolete.txt"))).toBe(true);
    expect(existsSync(join(repoRoot, "nested/helper.ts"))).toBe(false);
  });

  it("atomically rejects invalid batches before writing any file", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "Reject", "HEAD", worktreeRoot);

    const invalidBatches = [
      // Empty touchedPaths
      {
        allowedPaths: [],
        edits: [{ path: "a.ts", content: "x\n" }],
      },
      // Traversal outside worktree
      {
        allowedPaths: ["a.ts"],
        edits: [
          { path: "a.ts", content: "changed\n" },
          { path: "../escape.ts", content: "bad\n" },
        ],
      },
      // .git segment
      {
        allowedPaths: [".git"],
        edits: [{ path: ".git/config", content: "bad\n" }],
      },
      // Outside approved touchedPaths
      {
        allowedPaths: ["a.ts"],
        edits: [
          { path: "a.ts", content: "changed\n" },
          { path: "b.ts", content: "disallowed\n" },
        ],
      },
      // Duplicate path
      {
        allowedPaths: ["a.ts"],
        edits: [
          { path: "a.ts", content: "one\n" },
          { path: "a.ts", content: "two\n" },
        ],
      },
      // Binary null byte
      {
        allowedPaths: ["a.ts"],
        edits: [{ path: "a.ts", content: "bad\0bytes" }],
      },
      // Oversized file (>256 KiB)
      {
        allowedPaths: ["a.ts"],
        edits: [{ path: "a.ts", content: "x".repeat(256 * 1024 + 1) }],
      },
      // Secret material
      {
        allowedPaths: ["a.ts"],
        edits: [
          {
            path: "a.ts",
            content: "const k = 'sk-1234567890abcdefghijklmnop';\n",
          },
        ],
      },
    ];

    const before = git(wt.path, "rev-parse", "HEAD");
    for (const malformed of [
      { path: "a.ts", delete: "false" },
      { path: "a.ts", delete: true, content: "ambiguous" },
    ]) {
      await expect(
        manager.stageAndCommitEdits(
          wt,
          [JSON.parse(JSON.stringify(malformed))],
          {
            allowedPaths: ["a.ts"],
            message: "malformed",
          },
        ),
      ).rejects.toThrow(/Invalid edit/);
      expect(git(wt.path, "rev-parse", "HEAD")).toBe(before);
    }
    for (const testCase of invalidBatches) {
      await expect(
        manager.stageAndCommitEdits(wt, testCase.edits, {
          allowedPaths: testCase.allowedPaths,
          message: "should fail",
        }),
      ).rejects.toThrow();
      // Atomic: a.ts must remain untouched across every failed batch.
      expect(readFileSync(join(wt.path, "a.ts"), "utf8")).toBe(
        "export const a = 1;\n",
      );
      expect(git(wt.path, "status", "--porcelain")).toBe("");
    }
  });

  it("rejects symlinks in parent directories and target files", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "Symlink", "HEAD", worktreeRoot);
    const outside = join(worktreeRoot, "outside.txt");
    writeFileSync(outside, "keep\n", "utf8");
    symlinkSync(outside, join(wt.path, "link.txt"));
    symlinkSync(worktreeRoot, join(wt.path, "dirlink"));
    git(wt.path, "add", "link.txt", "dirlink");
    git(wt.path, "commit", "-m", "add symlinks");

    await expect(
      manager.stageAndCommitEdits(
        wt,
        [{ path: "link.txt", content: "overwrite\n" }],
        { allowedPaths: ["link.txt"], message: "nope" },
      ),
    ).rejects.toThrow(/regular file/);
    await expect(
      manager.stageAndCommitEdits(wt, [{ path: "link.txt", delete: true }], {
        allowedPaths: ["link.txt"],
        message: "nope",
      }),
    ).rejects.toThrow(/regular unlinked file/);
    await expect(
      manager.stageAndCommitEdits(
        wt,
        [{ path: "dirlink/outside.txt", content: "overwrite\n" }],
        { allowedPaths: ["dirlink"], message: "nope" },
      ),
    ).rejects.toThrow(/symlink|non-directory/);
    expect(readFileSync(outside, "utf8")).toBe("keep\n");
  });

  it("atomically rejects prefix collisions, ignored paths, hardlinks, and integrated statuses", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "Guards", "HEAD", worktreeRoot);
    writeFileSync(join(wt.path, ".gitignore"), "ignored.ts\n", "utf8");
    git(wt.path, "add", ".gitignore");
    git(wt.path, "commit", "-m", "add gitignore");

    // Prefix collision inside one batch leaves no created dir or file behind.
    await expect(
      manager.stageAndCommitEdits(
        wt,
        [
          { path: "dir/a.ts", content: "export const x = 1;\n" },
          { path: "dir-other", content: "sibling" },
          { path: "dir", content: "file\n" },
        ],
        { allowedPaths: ["dir", "dir-other"], message: "collision" },
      ),
    ).rejects.toThrow(/Conflicting file and directory/);
    expect(existsSync(join(wt.path, "dir"))).toBe(false);
    expect(git(wt.path, "status", "--porcelain")).toBe("");

    // .gitignore'd target rejected before creating files/directories.
    await expect(
      manager.stageAndCommitEdits(
        wt,
        [{ path: "ignored.ts", content: "export const i = 1;\n" }],
        { allowedPaths: ["ignored.ts"], message: "ignored" },
      ),
    ).rejects.toThrow(/ignored/);
    expect(existsSync(join(wt.path, "ignored.ts"))).toBe(false);
    expect(git(wt.path, "status", "--porcelain")).toBe("");

    // Hardlink target rejected for both write and delete.
    const outside = join(worktreeRoot, "hard-target.ts");
    writeFileSync(outside, "shared\n", "utf8");
    linkSync(outside, join(wt.path, "hard.ts"));
    git(wt.path, "add", "hard.ts");
    git(wt.path, "commit", "-m", "add hardlink");
    await expect(
      manager.stageAndCommitEdits(
        wt,
        [{ path: "hard.ts", content: "overwrite\n" }],
        { allowedPaths: ["hard.ts"], message: "nope" },
      ),
    ).rejects.toThrow(/without links/);
    await expect(
      manager.stageAndCommitEdits(wt, [{ path: "hard.ts", delete: true }], {
        allowedPaths: ["hard.ts"],
        message: "nope",
      }),
    ).rejects.toThrow(/unlinked file/);
    expect(readFileSync(outside, "utf8")).toBe("shared\n");

    // Integrated worktree status is rejected.
    wt.status = "integrated";
    await expect(
      manager.stageAndCommitEdits(wt, [{ path: "a.ts", content: "x\n" }], {
        allowedPaths: ["a.ts"],
        message: "nope",
      }),
    ).rejects.toThrow(/status "integrated"/);
  });

  it("restores binary bytes and mode when the task index is locked", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "Bytes", "HEAD", worktreeRoot);
    const file = join(wt.path, "raw");
    const raw = Buffer.from([255, 0, 254, 128]);
    writeFileSync(file, raw, { mode: 0o751 });
    git(wt.path, "add", "raw");
    git(wt.path, "commit", "-m", "binary");
    const mode = statSync(file).mode;
    const lock = join(
      git(wt.path, "rev-parse", "--absolute-git-dir"),
      "index.lock",
    );
    writeFileSync(lock, "busy");
    await expect(
      manager.stageAndCommitEdits(wt, [{ path: "raw", delete: true }], {
        allowedPaths: ["raw"],
        message: "delete",
      }),
    ).rejects.toThrow(/index.lock/);
    expect(readFileSync(file)).toEqual(raw);
    expect(statSync(file).mode).toBe(mode);
    expect(readFileSync(lock, "utf8")).toBe("busy");
  });

  it("handles literal pathspec-special filenames without glob or magic expansion", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "Literal", "HEAD", worktreeRoot);
    const special = "a*.ts";
    const result = await manager.stageAndCommitEdits(
      wt,
      [{ path: special, content: "export const star = true;\n" }],
      { allowedPaths: [special], message: "literal star" },
    );
    expect(result.changedFiles).toEqual([special]);
    expect(readFileSync(join(wt.path, "a.ts"), "utf8")).toBe(
      "export const a = 1;\n",
    );
    expect(readFileSync(join(wt.path, special), "utf8")).toBe(
      "export const star = true;\n",
    );
  });
});

describe("End-to-end multi-file executor and reviewed branch apply", () => {
  it("runs two parallel tasks, previews diff, preserves unrelated WIP, applies once with merge parents, cleans up and supports safe rollback", async () => {
    const { repoRoot, worktreeRoot, baseCommit } = initRepo();
    const hookMarker = join(repoRoot, "hook-ran");
    writeFileSync(
      join(repoRoot, ".git", "hooks", "post-merge"),
      `#!/bin/sh\ntouch "${hookMarker}"\n`,
      { mode: 0o700 },
    );
    // Unrelated uncommitted owner work must survive preview, apply and rollback.
    writeFileSync(join(repoRoot, "user-note.txt"), "keep-my-wip\n", "utf8");

    const manager = new GitWorktreeManager();
    const worktrees: WorktreeRecord[] = [];
    const graph = taskGraph.parse({
      id: "graph-apply",
      objective: "Update a.ts and b.ts in parallel",
      createdAt: 1,
      updatedAt: 1,
      status: "draft",
      tasks: [
        taskNode.parse({
          id: "TaskA",
          title: "Update a.ts",
          objective: "Set a to 10",
          kind: "implement",
          requiredCapabilities: ["code", "worktree"],
          touchedPaths: ["a.ts"],
          requiresWorktree: true,
        }),
        taskNode.parse({
          id: "TaskB",
          title: "Update b.ts",
          objective: "Set b to 20",
          kind: "implement",
          requiredCapabilities: ["code", "worktree"],
          touchedPaths: ["b.ts"],
          requiresWorktree: true,
        }),
      ],
    });

    const execute = createSandboxedMultiFileExecutor({
      manager,
      worktrees: () => worktrees,
      produce: async ({ task }) =>
        task.id === "TaskA"
          ? {
              summary: "Updated a.ts",
              edits: [{ path: "a.ts", content: "export const a = 10;\n" }],
            }
          : {
              summary: "Updated b.ts",
              edits: [{ path: "b.ts", content: "export const b = 20;\n" }],
            },
    });

    const run = await runWorkspaceGraph({
      graph,
      registry: makeRegistry(),
      governor: new ResourceGovernor(
        {
          maxConcurrentLocal: 2,
          maxConcurrentRemote: 2,
          maxConcurrentTotal: 2,
          maxTestRunners: 1,
          maxDevServers: 1,
          minAvailableMemoryMB: 256,
          maxLoadPerCore: 8,
        },
        () => ({
          availableMemoryMB: 2048,
          totalMemoryMB: 4096,
          loadPerCore: 0.2,
          cpuCount: 4,
        }),
      ),
      manager,
      worktrees,
      repository: repoRoot,
      baseCommit,
      worktreeRoot,
      signal: new AbortController().signal,
      authorize: () => true,
      execute,
      validate: async (files, _sig, cwd) => {
        expect(files).toEqual(["a.ts", "b.ts"]);
        expect(readFileSync(join(cwd!, "a.ts"), "utf8")).toBe(
          "export const a = 10;\n",
        );
        expect(readFileSync(join(cwd!, "b.ts"), "utf8")).toBe(
          "export const b = 20;\n",
        );
        return { ok: true, output: "checks ok" };
      },
      checkpoint: () => {},
    });

    expect(run.integration.status).toBe("passed");
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(baseCommit);

    const preview = await previewValidatedBranches({
      manager,
      repoRoot,
      records: worktrees,
      report: run.integration,
    });
    expect(preview.changedFiles).toEqual(["a.ts", "b.ts"]);
    expect(preview.diff).toContain("-export const a = 1;");
    expect(preview.diff).toContain("+export const a = 10;");
    expect(preview.diff).toContain("+export const b = 20;");
    expect(preview.truncated).toBe(false);
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(baseCommit);

    // Reject unauthorized apply and wrong digest.
    await expect(
      applyValidatedBranches({
        manager,
        repoRoot,
        records: worktrees,
        report: run.integration,
        preview,
        expectedDigest: preview.reviewDigest,
        authorized: false,
      }),
    ).rejects.toThrow(/authorization/);
    await expect(
      applyValidatedBranches({
        manager,
        repoRoot,
        records: worktrees,
        report: run.integration,
        preview,
        expectedDigest: "0".repeat(64),
        authorized: true,
      }),
    ).rejects.toThrow(/digest/);

    // Preserve the distinction between the owner's staged content and later edits.
    writeFileSync(join(repoRoot, "obsolete.txt"), "staged");
    git(repoRoot, "add", "obsolete.txt", "user-note.txt");
    writeFileSync(join(repoRoot, "obsolete.txt"), "unstaged");
    const staged = git(repoRoot, "diff", "--cached");
    const unstaged = git(repoRoot, "diff");
    git(repoRoot, "config", "branch.main.mergeOptions", "--squash");
    // Apply with explicit approval and safe cleanup.
    const applied = await applyValidatedBranches({
      manager,
      repoRoot,
      records: worktrees,
      report: run.integration,
      preview,
      expectedDigest: preview.reviewDigest,
      authorized: true,
      message: "Apply validated parallel tasks",
      cleanup: true,
    });

    expect(applied.previousHead).toBe(baseCommit);
    expect(git(repoRoot, "diff", "--cached")).toBe(staged);
    expect(git(repoRoot, "diff")).toBe(unstaged);
    git(repoRoot, "switch", "-q", "-c", "another");
    await expect(
      rollbackAppliedBranches({ manager, repoRoot, applied }),
    ).rejects.toThrow(/branch changed/);
    git(repoRoot, "switch", "-q", "main");
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(applied.appliedCommit);
    expect(applied.cleaned.sort()).toEqual(["TaskA", "TaskB"]);
    expect(readFileSync(join(repoRoot, "a.ts"), "utf8")).toBe(
      "export const a = 10;\n",
    );
    expect(readFileSync(join(repoRoot, "b.ts"), "utf8")).toBe(
      "export const b = 20;\n",
    );
    // Unrelated owner WIP preserved and hooks never ran.
    expect(readFileSync(join(repoRoot, "user-note.txt"), "utf8")).toBe(
      "keep-my-wip\n",
    );
    expect(existsSync(hookMarker)).toBe(false);
    // Both task branch heads are ancestors of appliedCommit.
    for (const branch of preview.branches) {
      execFileSync("git", [
        "-C",
        repoRoot,
        "merge-base",
        "--is-ancestor",
        branch.head,
        applied.appliedCommit,
      ]);
      expect(git(repoRoot, "branch", "--list", branch.branch)).toBe("");
    }

    await expect(
      rollbackAppliedBranches({ manager, repoRoot, applied: { ...applied } }),
    ).rejects.toThrow(/receipt/);
    const refLock = join(repoRoot, ".git", "refs", "heads", "main.lock");
    writeFileSync(refLock, "busy");
    await expect(
      rollbackAppliedBranches({ manager, repoRoot, applied }),
    ).rejects.toThrow(/lock/);
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(applied.appliedCommit);
    expect(git(repoRoot, "diff", "--cached")).toBe(staged);
    expect(git(repoRoot, "diff")).toBe(unstaged);
    rmSync(refLock);

    // Refuse rollback if an affected file has subsequent local changes.
    writeFileSync(join(repoRoot, "a.ts"), "local-edit\n", "utf8");
    await expect(
      rollbackAppliedBranches({ manager, repoRoot, applied }),
    ).rejects.toThrow(/modified/);
    // Restore exact applied content, then verify clean rollback preserves user-note.txt.
    writeFileSync(join(repoRoot, "a.ts"), "export const a = 10;\n", "utf8");
    await rollbackAppliedBranches({ manager, repoRoot, applied });
    expect(git(repoRoot, "diff", "--cached")).toBe(staged);
    expect(git(repoRoot, "diff")).toBe(unstaged);
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(baseCommit);
    expect(readFileSync(join(repoRoot, "a.ts"), "utf8")).toBe(
      "export const a = 1;\n",
    );
    expect(readFileSync(join(repoRoot, "user-note.txt"), "utf8")).toBe(
      "keep-my-wip\n",
    );
  });

  it("requires a current report even for identical paths or a new commit of the same tree", async () => {
    const { repoRoot, worktreeRoot, baseCommit } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "Stale", "HEAD", worktreeRoot);
    const records = [wt];
    const validate = () =>
      new IntegrationAgent().integrate({
        graphId: "same-graph",
        worktrees: records,
        tasks: [
          taskNode.parse({
            id: "Stale",
            title: "Edit",
            objective: "Edit",
            status: "completed",
            requiresWorktree: true,
            touchedPaths: ["a.ts"],
            changedFiles: ["a.ts"],
          }),
        ],
        validate: async () => ({ ok: true, output: "ok" }),
      });
    const edit = async (content: string) =>
      manager.stageAndCommitEdits(wt, [{ path: "a.ts", content }], {
        allowedPaths: ["./a.ts"],
        message: "edit",
      });
    await edit("old");
    const report = await validate();
    const options = { manager, repoRoot, records, report };
    await expect(
      previewValidatedBranches({
        ...options,
        report: { ...report, snapshot: undefined },
      }),
    ).rejects.toThrow(/snapshot/);
    git(wt.path, "commit", "--allow-empty", "-m", "different commit");
    const sameTree = await validate();
    expect(sameTree.snapshot!.combinedTree).toBe(report.snapshot!.combinedTree);
    await expect(previewValidatedBranches(options)).rejects.toThrow(/snapshot/);
    await edit("new");
    const fresh = await validate();
    const preview = await previewValidatedBranches({
      ...options,
      report: fresh,
    });
    await expect(previewValidatedBranches(options)).rejects.toThrow(/snapshot/);
    await expect(
      applyValidatedBranches({
        ...options,
        preview,
        authorized: true,
        expectedDigest: preview.reviewDigest,
      }),
    ).rejects.toThrow(/snapshot/);
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(baseCommit);
  });

  it("routes file versus directory collisions to conflict repair and rejects undeclared edits", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const agent = new IntegrationAgent();
    const tasks = ["First", "Second"].map((id) =>
      taskNode.parse({
        id,
        title: id,
        objective: id,
        status: "completed",
        requiresWorktree: true,
        touchedPaths: ["src/"],
      }),
    );
    const worktrees: WorktreeRecord[] = [];
    for (const [i, path] of ["src/data", "src/data/module.ts"].entries()) {
      const wt = await manager.create(
        repoRoot,
        tasks[i].id,
        "HEAD",
        worktreeRoot,
      );
      await manager.stageAndCommitEdits(wt, [{ path, content: "ok" }], {
        allowedPaths: ["src/"],
        message: "edit",
      });
      worktrees.push(wt);
    }
    const options = {
      graphId: "path-conflict",
      tasks,
      worktrees,
      validate: async () => ({ ok: true, output: "ok" }),
    };
    expect(await agent.integrate(options)).toMatchObject({
      status: "conflict",
      conflicts: [{ file: "src/data", taskIds: ["First", "Second"] }],
      repairTask: { kind: "repair" },
    });
    const first = worktrees[0];
    const scoped = {
      ...options,
      worktrees: [first],
      tasks: [{ ...tasks[0], touchedPaths: ["other"] }],
    };
    expect((await agent.integrate(scoped)).status).toBe("validation-failed");
    const report = await agent.integrate({ ...scoped, tasks: [tasks[0]] });
    writeFileSync(join(repoRoot, "src"), "owner");
    await expect(
      previewValidatedBranches({ manager, repoRoot, records: [first], report }),
    ).rejects.toThrow(/non-directory/);
    expect(readFileSync(join(repoRoot, "src"), "utf8")).toBe("owner");
  });

  it("blocks preview and apply on overlapping owner edits, moved HEAD, forged records and in-progress merges", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "SafeTask", "HEAD", worktreeRoot);
    await manager.stageAndCommitEdits(
      wt,
      [{ path: "a.ts", content: "export const a = 99;\n" }],
      { allowedPaths: ["a.ts"], message: "edit a" },
    );
    const report = await new IntegrationAgent().integrate({
      graphId: "graph-guards",
      tasks: [
        taskNode.parse({
          id: "SafeTask",
          title: "SafeTask",
          objective: "Update a.ts",
          status: "completed",
          changedFiles: wt.changedFiles,
          requiresWorktree: true,
        }),
      ],
      worktrees: [wt],
      validate: async () => ({ ok: true, output: "ok" }),
    });
    expect(report.status).toBe("passed");

    git(repoRoot, "switch", "-q", "--detach");
    await expect(
      previewValidatedBranches({ manager, repoRoot, records: [wt], report }),
    ).rejects.toThrow(/owner branch/);
    git(repoRoot, "switch", "-q", "main");
    for (const flag of ["skip-worktree", "assume-unchanged"]) {
      git(repoRoot, "update-index", "--" + flag, "a.ts");
      await expect(
        previewValidatedBranches({ manager, repoRoot, records: [wt], report }),
      ).rejects.toThrow(/hidden/);
      git(repoRoot, "update-index", "--no-" + flag, "a.ts");
    }
    // Overlapping uncommitted owner edit blocks preview.
    writeFileSync(join(repoRoot, "a.ts"), "owner-wip\n", "utf8");
    await expect(
      previewValidatedBranches({ manager, repoRoot, records: [wt], report }),
    ).rejects.toThrow(/overlapping/);
    writeFileSync(join(repoRoot, "a.ts"), "export const a = 1;\n", "utf8");

    // Forged record rejected.
    await expect(
      previewValidatedBranches({
        manager,
        repoRoot,
        records: [{ ...wt }],
        report,
      }),
    ).rejects.toThrow(/Untrusted/);

    // In-progress MERGE_HEAD blocks preview.
    const mergeHead = join(repoRoot, ".git", "MERGE_HEAD");
    writeFileSync(mergeHead, git(repoRoot, "rev-parse", "HEAD") + "\n", "utf8");
    await expect(
      previewValidatedBranches({ manager, repoRoot, records: [wt], report }),
    ).rejects.toThrow(/MERGE_HEAD/);
    rmSync(mergeHead);

    // Valid preview then owner HEAD advances before apply -> rejected!
    const preview = await previewValidatedBranches({
      manager,
      repoRoot,
      records: [wt],
      report,
    });
    writeFileSync(join(repoRoot, "other.txt"), "new commit\n", "utf8");
    git(repoRoot, "add", "other.txt");
    git(repoRoot, "commit", "-m", "owner moved");
    await expect(
      applyValidatedBranches({
        manager,
        repoRoot,
        records: [wt],
        report,
        preview,
        expectedDigest: preview.reviewDigest,
        authorized: true,
      }),
    ).rejects.toThrow(/owner base/);
  });

  it("rejects duplicate records, branch switches at same commit, ignored overlaps and non-first-parent rollbacks", async () => {
    const { repoRoot, worktreeRoot, baseCommit } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "DupTask", "HEAD", worktreeRoot);
    await manager.stageAndCommitEdits(
      wt,
      [{ path: "new.ts", content: "export const n = 1;\n" }],
      { allowedPaths: ["new.ts"], message: "add new" },
    );
    const report = await new IntegrationAgent().integrate({
      graphId: "graph-review-guards",
      tasks: [
        taskNode.parse({
          id: "DupTask",
          title: "DupTask",
          objective: "Add new.ts",
          status: "completed",
          changedFiles: wt.changedFiles,
          requiresWorktree: true,
        }),
      ],
      worktrees: [wt],
      validate: async () => ({ ok: true, output: "ok" }),
    });
    expect(report.status).toBe("passed");

    // Duplicate worktree record rejected.
    await expect(
      previewValidatedBranches({
        manager,
        repoRoot,
        records: [wt, wt],
        report,
      }),
    ).rejects.toThrow(/Duplicate/);

    // Ignored owner file colliding with a newly added branch file blocks preview.
    writeFileSync(join(repoRoot, ".git", "info", "exclude"), "new.ts\n");
    writeFileSync(join(repoRoot, "new.ts"), "owner-ignored\n", "utf8");
    await expect(
      previewValidatedBranches({ manager, repoRoot, records: [wt], report }),
    ).rejects.toThrow(/ignored/);
    rmSync(join(repoRoot, "new.ts"));
    writeFileSync(join(repoRoot, ".git", "info", "exclude"), "");

    // Switching branches at the same commit SHA invalidates apply.
    const preview = await previewValidatedBranches({
      manager,
      repoRoot,
      records: [wt],
      report,
    });
    git(repoRoot, "checkout", "-q", "-b", "other-branch");
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(baseCommit);
    await expect(
      applyValidatedBranches({
        manager,
        repoRoot,
        records: [wt],
        report,
        preview,
        expectedDigest: preview.reviewDigest,
        authorized: true,
      }),
    ).rejects.toThrow(/changed since preview/);
    git(repoRoot, "checkout", "-q", "main");

    // Apply cleanly, then reject non-OID ref and non-first-parent rollback.
    const applied = await applyValidatedBranches({
      manager,
      repoRoot,
      records: [wt],
      report,
      preview,
      expectedDigest: preview.reviewDigest,
      authorized: true,
      cleanup: true,
    });
    await expect(
      rollbackAppliedBranches({
        manager,
        repoRoot,
        applied: { ...applied, previousHead: "HEAD~1" },
      }),
    ).rejects.toThrow(/full commit OIDs/);
    await expect(
      rollbackAppliedBranches({
        manager,
        repoRoot,
        applied: {
          ...applied,
          previousHead: preview.branches[0].head,
        },
      }),
    ).rejects.toThrow(/exact first parent/);
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(applied.appliedCommit);

    // Ignored file at deleted path would be checked by rollback; clean rollback works.
    await rollbackAppliedBranches({ manager, repoRoot, applied });
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(baseCommit);
  });

  it("handles empty validated changes without creating an empty commit and rejects pre-populated worktrees", async () => {
    const { repoRoot, worktreeRoot, baseCommit } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "NoopTask", "HEAD", worktreeRoot);
    const report = await new IntegrationAgent().integrate({
      graphId: "graph-noop",
      tasks: [
        taskNode.parse({
          id: "NoopTask",
          title: "NoopTask",
          objective: "Check only",
          status: "completed",
          changedFiles: [],
          requiresWorktree: true,
        }),
      ],
      worktrees: [wt],
      validate: async () => ({ ok: true, output: "ok" }),
    });
    expect(report.status).toBe("passed");
    const preview = await previewValidatedBranches({
      manager,
      repoRoot,
      records: [wt],
      report,
    });
    expect(preview.changedFiles).toEqual([]);
    const applied = await applyValidatedBranches({
      manager,
      repoRoot,
      records: [wt],
      report,
      preview,
      expectedDigest: preview.reviewDigest,
      authorized: true,
      cleanup: true,
    });
    expect(applied.appliedCommit).toBe(baseCommit);
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(baseCommit);
    expect(applied.cleaned).toEqual(["NoopTask"]);

    // runWorkspaceGraph rejects pre-populated worktrees array.
    const graph = taskGraph.parse({
      id: "graph-bad-wt",
      objective: "Fail fast",
      createdAt: 1,
      updatedAt: 1,
      status: "draft",
      tasks: [
        taskNode.parse({
          id: "One",
          title: "One",
          objective: "One",
          touchedPaths: ["a.ts"],
          requiresWorktree: true,
        }),
      ],
    });
    await expect(
      runWorkspaceGraph({
        graph,
        registry: makeRegistry(),
        governor: new ResourceGovernor(undefined, () => ({
          availableMemoryMB: 2048,
          totalMemoryMB: 4096,
          loadPerCore: 0.2,
          cpuCount: 4,
        })),
        manager,
        worktrees: [wt],
        repository: repoRoot,
        baseCommit,
        worktreeRoot,
        signal: new AbortController().signal,
        authorize: () => true,
        execute: async () => ({ summary: "ok" }),
        validate: async () => ({ ok: true, output: "ok" }),
        checkpoint: () => {},
      }),
    ).rejects.toThrow(/empty worktrees/);
  });

  it("truncates multi-byte UTF-8 diffs cleanly without replacement characters", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(repoRoot, "Utf8Task", "HEAD", worktreeRoot);
    await manager.stageAndCommitEdits(
      wt,
      [{ path: "big.txt", content: "é".repeat(40_000) + "\n" }],
      { allowedPaths: ["big.txt"], message: "large utf8" },
    );
    const report = await new IntegrationAgent().integrate({
      graphId: "graph-utf8",
      tasks: [
        taskNode.parse({
          id: "Utf8Task",
          title: "Utf8Task",
          objective: "Add big.txt",
          status: "completed",
          changedFiles: wt.changedFiles,
          requiresWorktree: true,
        }),
      ],
      worktrees: [wt],
      validate: async () => ({ ok: true, output: "ok" }),
    });
    const preview = await previewValidatedBranches({
      manager,
      repoRoot,
      records: [wt],
      report,
    });
    expect(preview.truncated).toBe(true);
    expect(preview.diff).not.toContain("\uFFFD");
  });
});
