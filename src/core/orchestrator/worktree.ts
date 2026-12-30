import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmdirSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import {
  integrationConflict,
  worktreeRecord,
  type IntegrationConflict,
  type WorktreeRecord,
} from "../../shared/orchestrator";

const execFileAsync = promisify(execFile);

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_BUFFER = 4 * 1024 * 1024;
const MAX_BRANCH_LENGTH = 120;
// Only objects issued in this process confer access. Restored snapshots are evidence,
// never permission to operate on a path or delete a branch.
type Ownership = {
  repo: string;
  path: string;
  taskId: string;
  branch: string;
  baseCommit: string;
  gitDir: string;
  inode: number;
};
const issued = new WeakMap<WorktreeRecord, Ownership>();
const inspected = new WeakMap<WorktreeRecord, string>();

function ownership(record: WorktreeRecord): Ownership {
  const owned = issued.get(record);
  if (
    !owned ||
    record.taskId !== owned.taskId ||
    record.path !== owned.path ||
    record.branch !== owned.branch ||
    record.baseCommit !== owned.baseCommit ||
    realpathSync(owned.path) !== owned.path ||
    statSync(owned.path).ino !== owned.inode
  ) {
    throw Error("Untrusted or stale worktree record.");
  }
  worktreeRecord.parse(record);
  return owned;
}

const SAFE_PREFIX_RE = /^[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*$/;
const SAFE_TASK_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const SAFE_BRANCH_RE = /^[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*$/;

export type GitWorktreeManagerOptions = {
  timeoutMs?: number;
  maxBuffer?: number;
};

function normalizeRelPath(raw: string): string {
  if (
    raw.includes("\\") ||
    raw.includes("\uFFFD") ||
    raw.trim() !== raw ||
    /[\r\n]/.test(raw)
  ) {
    throw Error("Unsupported Git path.");
  }
  return raw;
}

function assertNoControlOrNull(value: string, label: string): void {
  if (!value || /[\0\r\n]/.test(value)) {
    throw new Error(`Invalid ${label}.`);
  }
}

function assertSafeRef(ref: string): void {
  assertNoControlOrNull(ref, "git ref");
  if (
    ref.startsWith("-") ||
    ref.includes("..") ||
    ref.includes("@{") ||
    /\s/.test(ref) ||
    /[~^:?*[\\]/.test(ref)
  ) {
    throw new Error(`Unsafe git ref: "${ref}".`);
  }
}

function assertWithinRoot(
  candidate: string,
  root: string,
  label: string,
): void {
  const resolvedCandidate = resolve(candidate);
  const resolvedRoot = resolve(root);
  const rel = relative(resolvedRoot, resolvedCandidate);
  if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`${label} escapes allowed root directory.`);
  }
}

function slugifyTaskId(taskId: string, maxLen: number): string {
  const rawSlug = taskId
    .toLowerCase()
    .replace(/_/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!rawSlug) {
    throw new Error(`Task ID "${taskId}" produces an empty branch name.`);
  }
  if (rawSlug.length <= maxLen) return rawSlug;
  const digest = createHash("sha256").update(taskId).digest("hex").slice(0, 8);
  const headLen = Math.max(1, maxLen - digest.length - 1);
  const head = rawSlug.slice(0, headLen).replace(/-+$/g, "");
  return head ? `${head}-${digest}` : digest;
}

export function safeBranchName(taskId: string, prefix = "relay/task"): string {
  assertNoControlOrNull(taskId, "task ID");
  assertNoControlOrNull(prefix, "branch prefix");

  if (
    taskId.includes("..") ||
    taskId.includes("/") ||
    taskId.includes("\\") ||
    taskId.includes(".lock") ||
    !SAFE_TASK_ID_RE.test(taskId)
  ) {
    throw new Error(`Unsafe task ID for git branch: "${taskId}".`);
  }

  const normalizedPrefix = prefix.trim().toLowerCase();
  if (
    normalizedPrefix.includes("..") ||
    normalizedPrefix.includes("//") ||
    normalizedPrefix.includes(".lock") ||
    normalizedPrefix.length > 64 ||
    !SAFE_PREFIX_RE.test(normalizedPrefix)
  ) {
    throw new Error(`Unsafe branch prefix: "${prefix}".`);
  }

  const available = MAX_BRANCH_LENGTH - normalizedPrefix.length - 1;
  const slug = slugifyTaskId(taskId, available);
  const branch = `${normalizedPrefix}/${slug}`;
  if (branch.length > MAX_BRANCH_LENGTH || !SAFE_BRANCH_RE.test(branch)) {
    throw new Error(`Generated branch name is unsafe: "${branch}".`);
  }
  return branch;
}

// --no-renames emits separate source and destination entries.
function parsePorcelainStatusZ(output: string): string[] {
  return output
    .split("\0")
    .filter(Boolean)
    .map((entry) => normalizeRelPath(entry.slice(3)));
}

export function detectConflicts(
  records: WorktreeRecord[],
): IntegrationConflict[] {
  const owners = new Map<string, Set<string>>();
  for (const record of records) {
    const taskId = record.taskId;
    for (const rawFile of record.changedFiles) {
      const file = normalizeRelPath(rawFile);
      if (!file) continue;
      let set = owners.get(file);
      if (!set) {
        set = new Set<string>();
        owners.set(file, set);
      }
      set.add(taskId);
    }
  }

  const conflicts: IntegrationConflict[] = [];
  for (const [file, taskSet] of owners) {
    if (taskSet.size < 2) continue;
    const taskIds = [...taskSet].sort();
    const reason =
      `Modified concurrently by ${taskIds.length} tasks (${taskIds.join(", ")})`.slice(
        0,
        240,
      );
    conflicts.push(integrationConflict.parse({ file, taskIds, reason }));
  }

  conflicts.sort((a, b) => a.file.localeCompare(b.file));
  return conflicts;
}

export class GitWorktreeManager {
  private readonly timeoutMs: number;
  private readonly maxBuffer: number;

  constructor(options: GitWorktreeManagerOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxBuffer = options.maxBuffer ?? DEFAULT_MAX_BUFFER;
  }

  private async git(args: string[], index?: string): Promise<string> {
    const result = await execFileAsync(
      "git",
      [
        "--no-replace-objects",
        "--no-optional-locks",
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "core.fsmonitor=false",
        "-c",
        "submodule.recurse=false",
        "-c",
        "gc.auto=0",
        ...args,
      ],
      {
        env: {
          PATH: "/usr/bin:/bin",
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_GLOBAL: "/dev/null",
          GIT_ALLOW_PROTOCOL: "",
          GIT_TERMINAL_PROMPT: "0",
          GIT_AUTHOR_NAME: "RELAY",
          GIT_AUTHOR_EMAIL: "relay@localhost",
          GIT_COMMITTER_NAME: "RELAY",
          GIT_COMMITTER_EMAIL: "relay@localhost",
          ...(index ? { GIT_INDEX_FILE: index } : {}),
        },
        timeout: this.timeoutMs,
        maxBuffer: this.maxBuffer,
        encoding: "utf8",
        windowsHide: true,
      },
    );
    return result.stdout;
  }

  private async revision(path: string, ref = "HEAD"): Promise<string> {
    return (
      await this.git([
        "-C",
        path,
        "rev-parse",
        "--verify",
        "--end-of-options",
        ref + "^{commit}",
      ])
    ).trim();
  }

  private async assertGitRepo(repoRoot: string): Promise<string> {
    assertNoControlOrNull(repoRoot, "repository path");
    const resolved = resolve(repoRoot);
    if (!existsSync(resolved)) {
      throw new Error(`Repository path does not exist: "${resolved}".`);
    }
    const realRepo = realpathSync(resolved);
    const stdout = await this.git([
      "-C",
      realRepo,
      "rev-parse",
      "--show-toplevel",
    ]);
    const topLevel = stdout.trimEnd();
    if (!topLevel) {
      throw new Error(`Not a valid Git repository: "${realRepo}".`);
    }
    const inside = await this.git([
      "-C",
      realRepo,
      "rev-parse",
      "--is-inside-work-tree",
    ]);
    if (inside.trim() !== "true") {
      throw new Error(`Repository is not a Git working tree: "${realRepo}".`);
    }
    if (realRepo !== topLevel) {
      throw Error("Expected a repository root.");
    }
    const config = await this.git([
      "-C",
      realRepo,
      "config",
      "--name-only",
      "--list",
    ]);
    if (/^filter\..*\.(clean|smudge|process)$/im.test(config))
      throw Error("External Git filters are unsupported.");
    return realRepo;
  }

  private async branchExists(
    repoRoot: string,
    branch: string,
  ): Promise<boolean> {
    try {
      await this.git([
        "-C",
        repoRoot,
        "show-ref",
        "--verify",
        "--quiet",
        `refs/heads/${branch}`,
      ]);
      return true;
    } catch {
      return false;
    }
  }

  private async resolveUniqueBranch(
    repoRoot: string,
    taskId: string,
  ): Promise<string> {
    const base = safeBranchName(taskId);
    if (!(await this.branchExists(repoRoot, base))) return base;
    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix = randomBytes(3).toString("hex");
      const candidate = safeBranchName(`${taskId}-${suffix}`);
      if (!(await this.branchExists(repoRoot, candidate))) return candidate;
    }
    throw new Error(`Could not allocate a unique branch name for "${taskId}".`);
  }

  async create(
    repoRoot: string,
    taskId: string,
    baseRef = "HEAD",
    worktreeRoot?: string,
  ): Promise<WorktreeRecord> {
    const verifiedRepo = await this.assertGitRepo(repoRoot);
    assertSafeRef(baseRef);

    // Ensure safeBranchName validates taskId before touching the filesystem.
    const slug = slugifyTaskId(
      safeBranchName(taskId).split("/").pop() ?? taskId,
      32,
    );

    const baseCommit = await this.revision(verifiedRepo, baseRef);

    const rawWtRoot =
      worktreeRoot ?? join(dirname(verifiedRepo), ".relay-worktrees");
    assertNoControlOrNull(rawWtRoot, "worktree root");
    const resolvedWtRoot = resolve(rawWtRoot);
    let ancestor = resolvedWtRoot;
    while (!existsSync(ancestor)) ancestor = dirname(ancestor);
    if (
      realpathSync(ancestor) !== ancestor ||
      resolvedWtRoot === verifiedRepo ||
      resolvedWtRoot.startsWith(verifiedRepo + "/")
    ) {
      throw Error(
        "Expected an independent worktree directory outside the owner checkout.",
      );
    }
    mkdirSync(resolvedWtRoot, { recursive: true, mode: 0o700 });
    const realWtRoot = realpathSync(resolvedWtRoot);

    const wtDir = join(realWtRoot, `${slug}-${randomBytes(4).toString("hex")}`);
    assertWithinRoot(wtDir, realWtRoot, "Worktree path");

    const branch = await this.resolveUniqueBranch(verifiedRepo, taskId);
    const createdAt = Date.now();

    const record = worktreeRecord.parse({
      taskId,
      path: wtDir,
      branch,
      baseCommit,
      status: "created",
      changedFiles: [],
      createdAt,
      updatedAt: createdAt,
    });
    await this.git([
      "-C",
      verifiedRepo,
      "worktree",
      "add",
      "-b",
      branch,
      wtDir,
      baseCommit,
    ]);
    const gitDir = (
      await this.git(["-C", wtDir, "rev-parse", "--absolute-git-dir"])
    ).trimEnd();
    issued.set(record, {
      repo: verifiedRepo,
      path: wtDir,
      taskId,
      branch,
      baseCommit,
      gitDir,
      inode: statSync(wtDir).ino,
    });
    return record;
  }

  private async check(record: WorktreeRecord) {
    const owned = ownership(record);
    const { repo, path, baseCommit, branch, gitDir } = owned;
    await this.assertGitRepo(repo);
    const identity = await this.git([
      "-C",
      path,
      "rev-parse",
      "--show-toplevel",
      "--absolute-git-dir",
      "--symbolic-full-name",
      "HEAD",
    ]);
    if (identity !== [path, gitDir, "refs/heads/" + branch, ""].join("\n")) {
      throw Error("Worktree identity changed.");
    }
    const head = await this.revision(path);
    if (head !== (await this.revision(repo, "refs/heads/" + branch)))
      throw Error("Stale task branch.");
    await this.git([
      "-C",
      repo,
      "merge-base",
      "--is-ancestor",
      baseCommit,
      head,
    ]);
    return { ...owned, head };
  }

  private async status(path: string) {
    const index = await this.git(["-C", path, "ls-files", "-v", "-z"]);
    if (index.split("\0").some((entry) => entry && !entry.startsWith("H "))) {
      throw Error("Cannot verify hidden or unmerged index entries.");
    }
    return this.git([
      "-C",
      path,
      "status",
      "--porcelain=v1",
      "-z",
      "--no-renames",
      "--ignored",
      "--untracked-files=all",
      "--ignore-submodules=none",
    ]);
  }

  async inspectChanges(record: WorktreeRecord): Promise<string[]> {
    const { path, baseCommit, head } = await this.check(record);
    const diff = await this.git([
      "-C",
      path,
      "diff",
      "--no-ext-diff",
      "--no-textconv",
      "--no-renames",
      "--name-only",
      "-z",
      baseCommit,
      head,
      "--",
    ]);
    const paths = new Set(
      diff.split("\0").filter(Boolean).map(normalizeRelPath),
    );
    for (const file of parsePorcelainStatusZ(await this.status(path)))
      paths.add(file);
    const sorted = [...paths].sort((a, b) => a.localeCompare(b));
    worktreeRecord.parse({ ...record, changedFiles: sorted });
    inspected.set(record, head);
    if (record.status === "validated") record.status = "active";
    record.changedFiles = sorted;
    record.updatedAt = Date.now();
    return sorted;
  }

  // Combine disjoint task trees using a private index. Neither the owner's index
  // nor any source branch is a merge target. No merge drivers or hooks are run.
  async withCombinedWorktree<T>(
    records: WorktreeRecord[],
    validate: (cwd: string) => Promise<T>,
  ): Promise<T> {
    const snapshots: (Ownership & { head: string })[] = [];
    for (const record of records) {
      const snapshot = await this.check(record);
      if (inspected.get(record) !== snapshot.head)
        throw Error("Task changed since inspection.");
      if (await this.status(snapshot.path))
        throw Error("Commit task changes before validation.");
      snapshots.push(snapshot);
    }
    const first = snapshots[0];
    if (!first) throw Error("No worktrees to combine.");
    const { repo, baseCommit } = first;
    if (
      snapshots.some((s) => s.repo !== repo || s.baseCommit !== baseCommit) ||
      (await this.revision(repo)) !== baseCommit
    ) {
      throw Error("Worktrees must share the current owner base.");
    }
    const dir = mkdtempSync(join(dirname(first.path), "integration-"));
    const index = join(dir, "index");
    const cwd = join(dir, "combined");
    let commit: string | undefined;
    let workspaceInode: number | undefined;
    try {
      const run = (...args: string[]) => this.git(["-C", repo, ...args], index);
      await run("read-tree", baseCommit);
      let tree = baseCommit;
      for (const { head } of snapshots) {
        await run(
          "read-tree",
          "-i",
          "-m",
          "--aggressive",
          baseCommit,
          tree,
          head,
        );
        tree = (await run("write-tree")).trim();
      }
      commit = (
        await run(
          "commit-tree",
          tree,
          "-p",
          baseCommit,
          "-m",
          "RELAY validation snapshot",
        )
      ).trim();
      unlinkSync(index);
      await this.git(["-C", repo, "worktree", "add", "--detach", cwd, commit]);
      workspaceInode = statSync(cwd).ino;
      const result = await validate(cwd);
      for (const [i, record] of records.entries()) {
        const current = await this.check(record);
        if (
          current.head !== snapshots[i].head ||
          (await this.status(current.path))
        )
          throw Error("Task changed during validation.");
      }
      if ((await this.revision(repo)) !== baseCommit)
        throw Error("Owner revision changed during validation.");
      return result;
    } finally {
      if (workspaceInode !== undefined || existsSync(cwd)) {
        if (
          !commit ||
          realpathSync(cwd) !== cwd ||
          statSync(cwd).ino !== workspaceInode ||
          (
            await this.git([
              "-C",
              cwd,
              "rev-parse",
              "--symbolic-full-name",
              "HEAD",
            ])
          ).trim() !== "HEAD" ||
          (await this.revision(cwd)) !== commit ||
          (await this.status(cwd))
        ) {
          throw Error(
            "Validation workspace changed and was preserved at " + cwd,
          );
        }
        await this.git(["-C", repo, "worktree", "remove", cwd]);
      }
      if (!commit && existsSync(index)) unlinkSync(index);
      rmdirSync(dir);
    }
  }

  async cleanup(
    repoRoot: string,
    record: WorktreeRecord,
    _force = false,
  ): Promise<WorktreeRecord> {
    const { repo, path, branch, head } = await this.check(record);
    if (repo !== realpathSync(repoRoot)) throw Error("Repository mismatch.");
    const finish = (status: "preserved" | "cleaned") => {
      record.status = status;
      record.updatedAt = Date.now();
      return worktreeRecord.parse(record);
    };
    if (record.status !== "integrated") return finish("preserved");
    try {
      await this.git(["-C", repo, "merge-base", "--is-ancestor", head, "HEAD"]);
      if ((await this.status(path)) || (await this.revision(path)) !== head)
        return finish("preserved");
      await this.git(["-C", repo, "worktree", "remove", path]);
    } catch {
      return finish("preserved");
    }
    issued.delete(record);
    if ((await this.revision(repo, "refs/heads/" + branch)) === head) {
      await this.git(["-C", repo, "branch", "-d", "--", branch]).catch(
        () => undefined,
      );
    }
    return finish("cleaned");
  }

  detectConflicts(records: WorktreeRecord[]): IntegrationConflict[] {
    return detectConflicts(records);
  }
}
