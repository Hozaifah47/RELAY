import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { taskNode, type TaskNode } from "../../src/shared/orchestrator";
import { IntegrationAgent } from "../../src/core/orchestrator/integrator";
import {
  GitWorktreeManager,
  detectConflicts,
  safeBranchName,
} from "../../src/core/orchestrator/worktree";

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

function initRepo(): { repoRoot: string; worktreeRoot: string } {
  const parent = makeTempDir("relay-wt-test-");
  const repoRoot = join(parent, "repo");
  const worktreeRoot = join(parent, "worktrees");
  execFileSync("git", ["init", "-q", "-b", "main", repoRoot], {
    encoding: "utf8",
  });
  git(repoRoot, "config", "user.name", "Relay Test");
  git(repoRoot, "config", "user.email", "relay-test@example.com");
  git(repoRoot, "config", "commit.gpgsign", "false");
  writeFileSync(join(repoRoot, "shared.txt"), "initial\n", "utf8");
  writeFileSync(join(repoRoot, "a.txt"), "a-initial\n", "utf8");
  writeFileSync(join(repoRoot, "b.txt"), "b-initial\n", "utf8");
  git(repoRoot, "add", ".");
  git(repoRoot, "commit", "-m", "initial commit");
  return { repoRoot, worktreeRoot };
}

function makeTask(overrides: Partial<TaskNode> & { id: string }): TaskNode {
  return taskNode.parse({
    title: `Task ${overrides.id}`,
    objective: `Complete work for ${overrides.id}.`,
    status: "completed",
    ...overrides,
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("safeBranchName", () => {
  it("produces lowercase alphanumeric hyphenated branch names", () => {
    expect(safeBranchName("Task_Alpha1")).toBe("relay/task/task-alpha1");
    expect(safeBranchName("backend-api", "relay/custom")).toBe(
      "relay/custom/backend-api",
    );
  });

  it("bounds overly long task IDs while remaining valid", () => {
    const longA = "a".repeat(200);
    const longB = `${"a".repeat(199)}b`;
    const branchA = safeBranchName(longA);
    const branchB = safeBranchName(longB);
    expect(branchA.length).toBeLessThanOrEqual(120);
    expect(branchB.length).toBeLessThanOrEqual(120);
    expect(branchA).not.toBe(branchB);
    expect(branchA).toMatch(/^relay\/task\/[a-z0-9-]+$/);
  });

  it("rejects traversal and git-unsafe characters", () => {
    for (const bad of [
      "",
      "../escape",
      "foo/bar",
      "foo\\bar",
      "a..b",
      "task.lock",
      "-flag",
      "task name",
      "task:bad",
      "task~1",
      "task^2",
      "task@{0}",
      "task;id",
    ]) {
      expect(() => safeBranchName(bad)).toThrow();
    }
    expect(() => safeBranchName("TaskA", "../bad")).toThrow();
    expect(() => safeBranchName("TaskA", "relay//bad")).toThrow();
  });
});

describe("GitWorktreeManager", () => {
  it("creates isolated worktrees without touching uncommitted repoRoot edits", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();

    // Simulate uncommitted user work in repoRoot.
    writeFileSync(join(repoRoot, "shared.txt"), "user-wip\n", "utf8");
    writeFileSync(join(repoRoot, "user-note.txt"), "keep-me\n", "utf8");

    const wtA = await manager.create(repoRoot, "TaskA", "HEAD", worktreeRoot);
    const wtB = await manager.create(repoRoot, "TaskB", "HEAD", worktreeRoot);

    expect(wtA.path).not.toBe(wtB.path);
    expect(wtA.branch).not.toBe(wtB.branch);
    expect(existsSync(wtA.path)).toBe(true);
    expect(existsSync(wtB.path)).toBe(true);
    expect(readFileSync(join(wtA.path, "shared.txt"), "utf8")).toBe(
      "initial\n",
    );
    expect(readFileSync(join(wtB.path, "shared.txt"), "utf8")).toBe(
      "initial\n",
    );
    expect(readFileSync(join(repoRoot, "shared.txt"), "utf8")).toBe(
      "user-wip\n",
    );
    expect(readFileSync(join(repoRoot, "user-note.txt"), "utf8")).toBe(
      "keep-me\n",
    );
  });

  it("inspects modified and untracked files per task", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wt = await manager.create(
      repoRoot,
      "TaskInspect",
      "HEAD",
      worktreeRoot,
    );
    const before = wt.updatedAt;

    writeFileSync(join(wt.path, "a.txt"), "a-updated\n", "utf8");
    writeFileSync(join(wt.path, "new-file.txt"), "brand-new\n", "utf8");

    const changed = await manager.inspectChanges(wt);
    expect(changed).toEqual(["a.txt", "new-file.txt"]);
    expect(wt.changedFiles).toEqual(["a.txt", "new-file.txt"]);
    expect(wt.updatedAt).toBeGreaterThanOrEqual(before);
  });

  it("detects overlapping modifications and ignores disjoint edits", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const wtA = await manager.create(repoRoot, "TaskOne", "HEAD", worktreeRoot);
    const wtB = await manager.create(repoRoot, "TaskTwo", "HEAD", worktreeRoot);

    writeFileSync(join(wtA.path, "a.txt"), "edit-a\n", "utf8");
    writeFileSync(join(wtB.path, "b.txt"), "edit-b\n", "utf8");
    await manager.inspectChanges(wtA);
    await manager.inspectChanges(wtB);
    expect(detectConflicts([wtA, wtB])).toEqual([]);

    writeFileSync(join(wtA.path, "shared.txt"), "from-a\n", "utf8");
    writeFileSync(join(wtB.path, "shared.txt"), "from-b\n", "utf8");
    await manager.inspectChanges(wtA);
    await manager.inspectChanges(wtB);

    const conflicts = manager.detectConflicts([wtA, wtB]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.file).toBe("shared.txt");
    expect(conflicts[0]?.taskIds).toEqual(["TaskOne", "TaskTwo"]);
  });

  it("preserves unintegrated worktrees and removes integrated worktrees without force-deleting unique branches", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();

    const wtUnintegrated = await manager.create(
      repoRoot,
      "TaskKeep",
      "HEAD",
      worktreeRoot,
    );
    const kept = await manager.cleanup(repoRoot, wtUnintegrated);
    expect(kept.status).toBe("preserved");
    expect(existsSync(wtUnintegrated.path)).toBe(true);
    expect(git(repoRoot, "branch", "--list", wtUnintegrated.branch)).toContain(
      wtUnintegrated.branch,
    );

    const wtIntegrated = await manager.create(
      repoRoot,
      "TaskClean",
      "HEAD",
      worktreeRoot,
    );
    wtIntegrated.status = "integrated";
    const cleaned = await manager.cleanup(repoRoot, wtIntegrated);
    expect(cleaned.status).toBe("cleaned");
    expect(existsSync(wtIntegrated.path)).toBe(false);
    expect(git(repoRoot, "branch", "--list", wtIntegrated.branch)).toBe("");

    // Unique committed work on a branch must never be deleted with -D even when forced.
    const wtUnique = await manager.create(
      repoRoot,
      "TaskUnique",
      "HEAD",
      worktreeRoot,
    );
    writeFileSync(join(wtUnique.path, "unique.txt"), "keep-commit\n", "utf8");
    git(wtUnique.path, "add", "unique.txt");
    git(wtUnique.path, "commit", "-m", "unique commit");
    wtUnique.status = "integrated";
    const uniqueCleaned = await manager.cleanup(repoRoot, wtUnique);
    expect(uniqueCleaned.status).toBe("preserved");
    expect(existsSync(wtUnique.path)).toBe(true);
    expect(git(repoRoot, "branch", "--list", wtUnique.branch)).toContain(
      wtUnique.branch,
    );
  });
});

describe("IntegrationAgent", () => {
  it("validates both commits together without applying them or touching owner edits", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const agent = new IntegrationAgent();

    const wtA = await manager.create(repoRoot, "Backend", "HEAD", worktreeRoot);
    const wtB = await manager.create(
      repoRoot,
      "Frontend",
      "HEAD",
      worktreeRoot,
    );
    writeFileSync(join(wtA.path, "a.txt"), "backend\n", "utf8");
    writeFileSync(join(wtB.path, "b.txt"), "frontend\n", "utf8");
    git(wtA.path, "commit", "-am", "backend");
    git(wtB.path, "commit", "-am", "frontend");
    writeFileSync(join(repoRoot, "a.txt"), "keep");
    const owner = git(repoRoot, "rev-parse", "HEAD");
    let workspace = "";
    let validatedFiles: string[] = [];
    const report = await agent.integrate({
      graphId: "graph-pass",
      tasks: [
        makeTask({ id: "Backend", changedFiles: wtA.changedFiles }),
        makeTask({ id: "Frontend", changedFiles: wtB.changedFiles }),
      ],
      worktrees: [wtA, wtB],
      markIntegrated: true,
      validate: async (files, _signal, cwd) => {
        if (!cwd) throw Error("Missing validation worktree");
        workspace = cwd;
        expect(readFileSync(join(cwd, "a.txt"), "utf8")).toBe("backend\n");
        expect(readFileSync(join(cwd, "b.txt"), "utf8")).toBe("frontend\n");
        expect(git(cwd, "status", "--porcelain")).toBe("");
        validatedFiles = files;
        return { ok: true, output: "all checks passed" };
      },
    });

    expect(report.status, report.validationOutput).toBe("passed");
    expect(workspace).toBeTruthy();
    expect(existsSync(workspace)).toBe(false);
    expect(git(repoRoot, "rev-parse", "HEAD")).toBe(owner);
    expect(readFileSync(join(repoRoot, "a.txt"), "utf8")).toBe("keep");
    expect(report.conflicts).toEqual([]);
    expect(validatedFiles).toEqual(["a.txt", "b.txt"]);
    expect(report.validationOutput).toBe("all checks passed");
    expect(wtA.status).toBe("validated");
    expect(wtB.status).toBe("validated");
  });

  it("returns conflict with a focused repairTask on overlapping edits", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const manager = new GitWorktreeManager();
    const agent = new IntegrationAgent();

    const wtA = await manager.create(repoRoot, "TaskA", "HEAD", worktreeRoot);
    const wtB = await manager.create(repoRoot, "TaskB", "HEAD", worktreeRoot);
    writeFileSync(join(wtA.path, "shared.txt"), "alpha\n", "utf8");
    writeFileSync(join(wtB.path, "shared.txt"), "beta\n", "utf8");
    await manager.inspectChanges(wtA);
    await manager.inspectChanges(wtB);

    const report = await agent.integrate({
      graphId: "graph-conflict",
      tasks: [
        makeTask({ id: "TaskA", changedFiles: wtA.changedFiles }),
        makeTask({ id: "TaskB", changedFiles: wtB.changedFiles }),
        makeTask({ id: "Unrelated", changedFiles: ["docs.md"] }),
      ],
      worktrees: [wtA, wtB],
    });

    expect(report.status).toBe("conflict");
    expect(report.conflicts).toHaveLength(1);
    expect(report.conflicts[0]?.file).toBe("shared.txt");
    expect(wtA.status).toBe("conflict");
    expect(wtB.status).toBe("conflict");
    expect(report.repairTask).toBeDefined();
    expect(report.repairTask?.kind).toBe("repair");
    expect(report.repairTask?.dependencies).toEqual(["TaskA", "TaskB"]);
    expect(report.repairTask?.requiredCapabilities).toEqual(["code", "review"]);
    expect(report.repairTask?.touchedPaths).toEqual(["shared.txt"]);
  });

  it("returns validation-failed with truncated output and a focused repairTask", async () => {
    const agent = new IntegrationAgent();
    const { repoRoot, worktreeRoot } = initRepo();
    const wt = await new GitWorktreeManager().create(
      repoRoot,
      "Code",
      "HEAD",
      worktreeRoot,
    );
    writeFileSync(join(wt.path, "a.txt"), "code");
    git(wt.path, "commit", "-am", "code");
    const longOutput = `FAIL ${"x".repeat(2500)}`;

    const report = await agent.integrate({
      graphId: "graph-fail",
      worktrees: [wt],
      tasks: [
        makeTask({ id: "Code", changedFiles: ["a.txt"] }),
        makeTask({ id: "Inspect", changedFiles: [] }),
      ],
      validate: async () => ({
        ok: false,
        output: longOutput,
      }),
    });

    expect(report.status).toBe("validation-failed");
    expect(report.validationOutput?.length).toBeLessThanOrEqual(2000);
    expect(report.repairTask).toBeDefined();
    expect(report.repairTask?.kind).toBe("repair");
    expect(report.repairTask?.dependencies).toEqual(["Code"]);
    expect(report.repairTask?.requiredCapabilities).toEqual(["code", "review"]);
    expect(report.repairTask?.touchedPaths).toEqual(["a.txt"]);
  });
});

describe("Worktree validation boundaries", () => {
  const agent = new IntegrationAgent();
  const manager = new GitWorktreeManager();
  const tasks = [makeTask({ id: "Edit", requiresWorktree: true })];

  it("rejects missing checks, empty or incomplete graphs and unsupported change claims", async () => {
    let calls = 0;
    const validate = async () => {
      calls++;
      return { ok: true, output: "pass" };
    };
    for (const graph of [
      [],
      tasks,
      [makeTask({ id: "Done" }), makeTask({ id: "Pending", status: "paused" })],
      [makeTask({ id: "Claim", changedFiles: ["a.txt"] })],
    ]) {
      expect(
        (await agent.integrate({ graphId: "blocked", tasks: graph, validate }))
          .status,
      ).toBe("validation-failed");
    }
    expect(
      (
        await agent.integrate({
          graphId: "unchecked",
          tasks: [makeTask({ id: "Done" })],
        })
      ).status,
    ).toBe("validation-failed");
    expect(calls).toBe(0);
  });

  it("ignores repository hooks and rejects forged and switched task worktrees", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const marker = join(repoRoot, "hook-ran");
    writeFileSync(
      join(repoRoot, ".git", "hooks", "post-checkout"),
      '#!/bin/sh\ntouch "' + marker + '"\n',
      { mode: 0o700 },
    );
    const wt = await manager.create(repoRoot, "Edit", "HEAD", worktreeRoot);
    await expect(
      manager.cleanup(repoRoot, { ...wt, status: "integrated" }, true),
    ).rejects.toThrow(/Untrusted/);
    await expect(
      manager.inspectChanges({ ...wt, path: repoRoot }),
    ).rejects.toThrow();
    const report = await agent.integrate({
      graphId: "hook",
      tasks,
      worktrees: [wt],
      validate: async () => ({ ok: true, output: "ok" }),
    });
    expect(report.status, report.validationOutput).toBe("passed");
    expect(existsSync(marker)).toBe(false);
    git(wt.path, "-c", "core.hooksPath=/dev/null", "switch", "--detach", "-q");
    await expect(manager.cleanup(repoRoot, wt, true)).rejects.toThrow(
      /identity/,
    );
    expect(existsSync(wt.path)).toBe(true);
  });

  it.each(["dirty", "ignored", "unique"])(
    "preserves %s work even on forced cleanup",
    async (kind) => {
      const { repoRoot, worktreeRoot } = initRepo();
      const wt = await manager.create(repoRoot, "Edit", "HEAD", worktreeRoot);
      const file = kind === "ignored" ? "ignored.txt" : "a.txt";
      if (kind === "ignored")
        writeFileSync(
          join(repoRoot, ".git", "info", "exclude"),
          "ignored.txt\n",
        );
      writeFileSync(join(wt.path, file), "keep");
      if (kind === "unique") git(wt.path, "commit", "-am", "unique");
      wt.status = "integrated";
      expect((await manager.cleanup(repoRoot, wt, true)).status).toBe(
        "preserved",
      );
      expect(readFileSync(join(wt.path, file), "utf8")).toBe("keep");
      expect(git(repoRoot, "branch", "--list", wt.branch)).toContain(wt.branch);
    },
  );

  it("rejects dirty input, stale owner revisions and task changes during checks", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const wt = await manager.create(repoRoot, "Edit", "HEAD", worktreeRoot);
    let calls = 0;
    const check = () =>
      agent.integrate({
        graphId: "drift",
        tasks,
        worktrees: [wt],
        validate: async () => {
          calls++;
          writeFileSync(join(wt.path, "b.txt"), "newer");
          return { ok: true, output: "pass" };
        },
      });
    writeFileSync(join(wt.path, "a.txt"), "pending");
    expect((await check()).status).toBe("validation-failed");
    expect(calls).toBe(0);
    git(wt.path, "commit", "-am", "ready");
    expect((await check()).status).toBe("validation-failed");
    expect(calls).toBe(1);
    git(wt.path, "commit", "-am", "newer");
    git(repoRoot, "commit", "--allow-empty", "-m", "owner moved");
    expect((await check()).status).toBe("validation-failed");
    expect(calls).toBe(1);
    expect(wt.status).not.toBe("validated");
  });

  it("detects a committed rename source despite empty change claims", async () => {
    const { repoRoot, worktreeRoot } = initRepo();
    const a = await manager.create(repoRoot, "Edit", "HEAD", worktreeRoot);
    const b = await manager.create(repoRoot, "Rename", "HEAD", worktreeRoot);
    writeFileSync(join(a.path, "a.txt"), "edit");
    git(a.path, "commit", "-am", "edit");
    git(b.path, "mv", "a.txt", "renamed.txt");
    git(b.path, "commit", "-m", "rename");
    const report = await agent.integrate({
      graphId: "rename",
      tasks: [...tasks, makeTask({ id: "Rename" })],
      worktrees: [a, b],
    });
    expect(report.status).toBe("conflict");
    expect(report.conflicts[0]?.file).toBe("a.txt");
    expect(report.changedFiles).toEqual(["a.txt", "renamed.txt"]);
  });
});

it("keeps unexpected validator output for recovery and fails closed", async () => {
  const { repoRoot, worktreeRoot } = initRepo();
  const wt = await new GitWorktreeManager().create(
    repoRoot,
    "Code",
    "HEAD",
    worktreeRoot,
  );
  let output = "";
  const report = await new IntegrationAgent().integrate({
    graphId: "changed",
    tasks: [makeTask({ id: "Code" })],
    worktrees: [wt],
    validate: async (_files, _signal, cwd) => {
      if (!cwd) throw Error("Expected a fresh validation worktree");
      output = join(cwd, "unexpected.txt");
      writeFileSync(output, "preserve");
      return { ok: true, output: "passed" };
    },
  });
  expect(report.status).toBe("validation-failed");
  expect(readFileSync(output, "utf8")).toBe("preserve");
  expect(wt.status).not.toBe("validated");
});

it("reruns a real content check on a fresh tree after repair and honors cancellation", async () => {
  const { repoRoot, worktreeRoot } = initRepo();
  const wt = await new GitWorktreeManager().create(
    repoRoot,
    "Code",
    "HEAD",
    worktreeRoot,
  );
  const workspaces = new Set<string>();
  const controller = new AbortController();
  const check = (cancel = false) =>
    new IntegrationAgent().integrate({
      graphId: "check",
      tasks: [makeTask({ id: "Code" })],
      worktrees: [wt],
      signal: controller.signal,
      validate: async (_files, _signal, cwd) => {
        if (!cwd) throw Error("Missing checkout");
        workspaces.add(cwd);
        const actual = git(cwd, "show", "HEAD:a.txt");
        if (cancel) controller.abort();
        return { ok: actual === "repaired", output: actual };
      },
    });
  writeFileSync(join(wt.path, "a.txt"), "broken");
  git(wt.path, "commit", "-am", "broken");
  expect((await check()).status).toBe("validation-failed");
  writeFileSync(join(wt.path, "a.txt"), "repaired");
  git(wt.path, "commit", "-am", "fixed");
  expect((await check()).status).toBe("passed");
  expect((await check(true)).status).toBe("validation-failed");
  expect(wt.status).not.toBe("validated");
  expect(workspaces.size).toBe(3);
  for (const path of workspaces) expect(existsSync(path)).toBe(false);
});

it("automatically gives parallel writers separate branches and validates their combined commits", async () => {
  const {
    AgentRegistry,
    ResourceGovernor,
    decomposeRequest,
    runWorkspaceGraph,
  } = await import("../../src/core/orchestrator");
  const { agentRecord } = await import("../../src/shared/orchestrator");
  const { repoRoot, worktreeRoot } = initRepo();
  const baseCommit = git(repoRoot, "rev-parse", "HEAD");
  const registry = new AgentRegistry();
  for (const id of ["East", "West"]) {
    registry.register(
      agentRecord.parse({
        agentId: id,
        providerId: "test",
        accountId: id,
        displayName: id,
        available: true,
        authStatus: "not-required",
        usageLimit: { state: "ok" },
        capabilities: ["code", "worktree"],
        models: [{ id, label: id, capabilities: ["code", "worktree"] }],
      }),
    );
  }
  const graph = decomposeRequest("Update the files", {
    customTasks: ["a.txt", "b.txt"].map((file, i) =>
      makeTask({
        id: i ? "Second" : "First",
        status: "queued",
        kind: "implement",
        requiredCapabilities: ["code"],
        touchedPaths: [file],
      }),
    ),
  });
  const paths = new Set<string>();
  const owners = new Set<string>();
  let notify!: () => void;
  const both = new Promise<void>((resolve) => {
    notify = resolve;
  });
  writeFileSync(join(repoRoot, "shared.txt"), "owner edit");
  const checkpoints: string[] = [];
  const result = await runWorkspaceGraph({
    graph,
    registry,
    baseCommit,
    repository: repoRoot,
    worktreeRoot,
    governor: new ResourceGovernor(undefined, () => ({
      cpuCount: 4,
      availableMemoryMB: 4096,
      totalMemoryMB: 8192,
      loadPerCore: 0.2,
    })),
    signal: AbortSignal.timeout(5000),
    authorize: (_, session) => {
      expect(["East", "West"]).toContain(session.accountId);
      return true;
    },
    checkpoint: (snapshot) => checkpoints.push(snapshot.status),
    execute: async ({ task, session, signal }) => {
      const path = session.worktreePath!;
      owners.add(session.accountId);
      paths.add(path);
      if (paths.size === 2) notify();
      await both;
      signal.throwIfAborted();
      const file = task.touchedPaths[0];
      writeFileSync(join(path, file), task.id);
      git(path, "add", file);
      git(path, "commit", "-m", task.id);
      return { summary: "Committed" };
    },
    validate: async (files, _, cwd) => {
      expect(checkpoints).not.toContain("completed");
      expect(graph.status).toBe("running");
      expect(cwd).toBeTruthy();
      expect(paths.has(cwd!)).toBe(false);
      expect(files).toEqual(["a.txt", "b.txt"]);
      return {
        ok:
          readFileSync(join(cwd!, "a.txt"), "utf8") === "First" &&
          readFileSync(join(cwd!, "b.txt"), "utf8") === "Second",
        output: "Checked both files",
      };
    },
  });
  expect(result.integration).toMatchObject({ status: "passed" });
  expect(checkpoints.at(-1)).toBe("completed");
  expect(new Set(result.sessions.map((s) => s.branchName)).size).toBe(2);
  expect(owners.size).toBe(2);
  expect(git(repoRoot, "rev-parse", "HEAD")).toBe(baseCommit);
  expect(readFileSync(join(repoRoot, "shared.txt"), "utf8")).toBe("owner edit");
});
