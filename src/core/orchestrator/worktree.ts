import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  closeSync,
  constants,
  existsSync,
  fchmodSync,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  rmdirSync,
  statSync,
  statfsSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import { containsSecret } from "../../shared/privacy";
import {
  integrationConflict,
  worktreeRecord,
  type IntegrationConflict,
  type ValidatedSnapshot,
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

const FULL_OID_RE = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const MAX_EDIT_FILES = 32;
const MAX_EDIT_FILE_BYTES = 256 * 1024;
const MAX_EDIT_BATCH_BYTES = 2 * 1024 * 1024;
const MAX_PREVIEW_DIFF_BYTES = 64 * 1024;
const GIT_OP_MARKERS = [
  "MERGE_HEAD",
  "REBASE_HEAD",
  "CHERRY_PICK_HEAD",
  "REVERT_HEAD",
  "BISECT_LOG",
];

function truncateUtf8(
  text: string,
  maxBytes: number,
): {
  text: string;
  truncated: boolean;
} {
  const buf = Buffer.from(text, "utf8");
  if (buf.length <= maxBytes) return { text, truncated: false };
  let end = maxBytes;
  // Back up over UTF-8 continuation bytes so we never split a codepoint.
  while (end > 0 && (buf[end] & 0xc0) === 0x80) end--;
  return { text: buf.subarray(0, end).toString("utf8"), truncated: true };
}

function assertNoPrefixCollision(paths: Set<string>): void {
  for (const file of paths) {
    for (
      let end = file.indexOf("/");
      end >= 0;
      end = file.indexOf("/", end + 1)
    ) {
      const parent = file.slice(0, end);
      if (paths.has(parent))
        throw Error(
          `Conflicting file and directory paths: "${parent}" and "${file}".`,
        );
    }
  }
}

export type WorktreeFileEdit =
  | { path: string; content: string; delete?: false }
  | { path: string; delete: true; content?: undefined };

export type BranchFileChange = {
  path: string;
  status: "added" | "modified" | "deleted" | "changed";
};

export type BranchRefSummary = ValidatedSnapshot["branches"][number];

function snapshotOf(
  baseCommit: string,
  combinedTree: string,
  snapshots: BranchRefSummary[],
): ValidatedSnapshot {
  return {
    baseCommit,
    combinedTree,
    branches: snapshots
      .map(({ taskId, branch, head }) => ({ taskId, branch, head }))
      .sort((a, b) => (a.taskId < b.taskId ? -1 : a.taskId > b.taskId ? 1 : 0)),
  };
}

export type BranchApplyPreview = {
  graphId: string;
  ownerRef: string;
  baseCommit: string;
  combinedTree: string;
  changedFiles: string[];
  files: BranchFileChange[];
  branches: BranchRefSummary[];
  diff: string;
  truncated: boolean;
  reviewDigest: string;
};

export type BranchApplyResult = {
  ownerRef: string;
  graphId: string;
  previousHead: string;
  appliedCommit: string;
  reviewDigest: string;
  changedFiles: string[];
  branches: BranchRefSummary[];
  cleaned: string[];
};

// Receipts belong to this host process. Serialized UI data never grants undo.
const rollbackReceipts = new WeakMap<BranchApplyResult, string>();

export type GitWorktreeManagerOptions = {
  timeoutMs?: number;
  maxBuffer?: number;
};

function assertSafeEditPath(raw: string): string {
  const path = normalizeRelPath(raw);
  if (
    !path ||
    path.length > 260 ||
    isAbsolute(path) ||
    path.startsWith("/") ||
    path.endsWith("/") ||
    /[\0-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(path)
  ) {
    throw Error("Invalid relative edit path.");
  }
  const parts = path.split("/");
  if (
    parts.length > 16 ||
    parts.some(
      (part) =>
        !part || part === "." || part === ".." || part.toLowerCase() === ".git",
    )
  ) {
    throw Error("Edit path escapes allowed workspace directory.");
  }
  return parts.join("/");
}

export function pathAllowed(file: string, allowedPaths: string[]): boolean {
  return allowedPaths.some((raw) => {
    const allowed = assertSafeEditPath(
      raw.replace(/^\.\//, "").replace(/\/$/, ""),
    );
    return file === allowed || file.startsWith(allowed + "/");
  });
}

function assertNoSymlinkPath(
  root: string,
  relPath: string,
  mode: "write" | "delete",
): { target: string; existingMode?: number } {
  const parts = relPath.split("/");
  let current = root;
  for (let i = 0; i < parts.length - 1; i++) {
    current = join(current, parts[i]);
    const st = lstatSync(current, { throwIfNoEntry: false });
    if (st && !st.isDirectory()) {
      throw Error("Edit path traverses a non-directory or symlink.");
    }
  }
  const target = join(current, parts[parts.length - 1]);
  const st = lstatSync(target, { throwIfNoEntry: false });
  if (mode === "delete") {
    if (!st || !st.isFile() || st.nlink !== 1) {
      throw Error("Delete target must be a regular unlinked file.");
    }
    return { target, existingMode: st.mode & 0o777 };
  }
  if (st && (!st.isFile() || st.nlink !== 1)) {
    throw Error("Write target must be a regular file without links.");
  }
  return { target, existingMode: st ? st.mode & 0o777 : undefined };
}

function writeFileAtomically(
  target: string,
  content: string | Buffer,
  mode: number,
): void {
  const dir = dirname(target);
  const temp = join(dir, `.relay-tmp-${randomBytes(6).toString("hex")}`);
  const fd = openSync(
    temp,
    constants.O_WRONLY |
      constants.O_CREAT |
      constants.O_EXCL |
      constants.O_NOFOLLOW,
    mode,
  );
  try {
    const st = fstatSync(fd);
    if (!st.isFile()) throw Error("Temporary write target is invalid.");
    const bytes =
      typeof content === "string" ? Buffer.from(content, "utf8") : content;
    let written = 0;
    while (written < bytes.length) {
      written += writeSync(fd, bytes, written, bytes.length - written);
    }
    if (Buffer.isBuffer(content)) fchmodSync(fd, mode);
    fsyncSync(fd);
  } catch (error) {
    closeSync(fd);
    if (existsSync(temp)) unlinkSync(temp);
    throw error;
  }
  closeSync(fd);
  try {
    renameSync(temp, target);
  } catch (error) {
    if (existsSync(temp)) unlinkSync(temp);
    throw error;
  }
}

function parseNameStatusZ(output: string): BranchFileChange[] {
  const tokens = output.split("\0").filter(Boolean);
  const files: BranchFileChange[] = [];
  for (let i = 0; i + 1 < tokens.length; i += 2) {
    const code = tokens[i];
    const path = normalizeRelPath(tokens[i + 1]);
    const status = code.startsWith("A")
      ? "added"
      : code.startsWith("D")
        ? "deleted"
        : code.startsWith("M")
          ? "modified"
          : "changed";
    files.push({ path, status });
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  return files;
}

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

  // A file in one branch cannot also be a directory in another.
  for (const [file, tasks] of owners) {
    for (
      let end = file.indexOf("/");
      end >= 0;
      end = file.indexOf("/", end + 1)
    ) {
      const parent = owners.get(file.slice(0, end));
      if (parent) for (const id of tasks) parent.add(id);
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

  private gitInvocation(
    args: string[],
    index?: string,
    literalPathspecs = true,
  ) {
    const gitArgs = [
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
    ];
    const execOptions = {
      env: {
        PATH: "/usr/bin:/bin",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_ALLOW_PROTOCOL: "",
        ...(!literalPathspecs ? {} : { GIT_LITERAL_PATHSPECS: "1" }),
        GIT_TERMINAL_PROMPT: "0",
        GIT_AUTHOR_NAME: "RELAY",
        GIT_AUTHOR_EMAIL: "relay@localhost",
        GIT_COMMITTER_NAME: "RELAY",
        GIT_COMMITTER_EMAIL: "relay@localhost",
        ...(index ? { GIT_INDEX_FILE: index } : {}),
      },
      timeout: this.timeoutMs,
      maxBuffer: this.maxBuffer,
      encoding: "utf8" as const,
      windowsHide: true,
    };
    return { gitArgs, execOptions };
  }

  // Prepare a compare-and-swap before touching the index. A busy branch or a
  // stale tip must fail while the owner's files are still untouched.
  private async checkoutTransition(
    repo: string,
    ownerRef: string,
    from: string,
    to: string,
    action: "apply" | "rollback",
    guard?: () => void,
  ) {
    const { gitArgs, execOptions } = this.gitInvocation([
      "-C",
      repo,
      "update-ref",
      "--no-deref",
      "-m",
      "RELAY reviewed " + action,
      "--stdin",
    ]);
    const child = execFile("git", gitArgs, execOptions);
    const input = child.stdin!;
    input.on("error", () => {});
    const exited = new Promise<boolean>((resolve) => {
      child.once("error", () => resolve(false));
      child.once("close", (code) => resolve(code === 0));
    });
    let checkedOut = false;
    try {
      input.write(`start\nupdate ${ownerRef} ${to} ${from}\nprepare\n`);
      let response = "";
      for await (const chunk of child.stdout!) {
        response += chunk;
        if (!checkedOut && response.includes("prepare: ok\n")) {
          if (
            child.killed ||
            (await this.revision(repo)) !== from ||
            (await this.git(["-C", repo, "symbolic-ref", "HEAD"])).trim() !==
              ownerRef
          )
            throw Error("Owner checkout changed before " + action + ".");
          guard?.();
          await this.git(["-C", repo, "read-tree", "-u", "-m", from, to]);
          checkedOut = true;
          input.end("commit\n");
        }
      }
      if (!checkedOut)
        throw Error("Cannot lock the owner branch for " + action + ".");
      if (!(await exited) || !response.includes("commit: ok\n")) {
        throw Error(
          "Interrupted " +
            action +
            ". Inspect HEAD, the index and working files before continuing.",
        );
      }
    } finally {
      if (!input.writableEnded) input.end();
      await exited;
    }
  }

  private async git(
    args: string[],
    index?: string,
    options?: { input?: string; literalPathspecs?: boolean },
  ): Promise<string> {
    const { gitArgs, execOptions } = this.gitInvocation(
      args,
      index,
      options?.literalPathspecs,
    );
    if (options?.input !== undefined) {
      return new Promise<string>((resolve, reject) => {
        const child = execFile("git", gitArgs, execOptions, (error, stdout) =>
          error ? reject(error) : resolve(stdout),
        );
        child.stdin?.on("error", () => {}).end(options.input);
      });
    }
    const result = await execFileAsync("git", gitArgs, execOptions);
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

  private async status(path: string, files: string[] = []) {
    const index = await this.git([
      "-C",
      path,
      "ls-files",
      "-v",
      "-z",
      "--",
      ...files,
    ]);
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
      "--",
      ...files,
    ]);
  }

  private async assertOwnerPathsClean(repo: string, files: string[]) {
    if (!files.length) return;
    for (const file of files)
      assertNoSymlinkPath(repo, assertSafeEditPath(file), "write");
    if (await this.status(repo, files)) {
      throw Error(
        "Owner files were modified or have overlapping uncommitted or ignored changes.",
      );
    }
  }

  async inspectChanges(
    record: WorktreeRecord,
    requireCommitted = false,
  ): Promise<string[]> {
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
    const pending = await this.status(path);
    if (requireCommitted && pending)
      throw Error("Commit task changes before validation.");
    for (const file of parsePorcelainStatusZ(pending)) paths.add(file);
    const sorted = [...paths].sort((a, b) => a.localeCompare(b));
    worktreeRecord.parse({ ...record, changedFiles: sorted });
    inspected.set(record, head);
    if (record.status === "validated") record.status = "active";
    record.changedFiles = sorted;
    record.updatedAt = Date.now();
    return sorted;
  }

  private async assertNoGitOperation(repo: string): Promise<void> {
    const gitDir = (
      await this.git(["-C", repo, "rev-parse", "--absolute-git-dir"])
    ).trimEnd();
    for (const marker of GIT_OP_MARKERS) {
      if (existsSync(join(gitDir, marker))) {
        throw Error(`Repository has an in-progress Git operation (${marker}).`);
      }
    }
  }

  private async verifySnapshots(
    records: WorktreeRecord[],
    requireInspected = true,
  ): Promise<{
    repo: string;
    baseCommit: string;
    snapshots: (Ownership & { head: string })[];
  }> {
    const seenRecords = new Set<WorktreeRecord>();
    const seenTaskIds = new Set<string>();
    const snapshots: (Ownership & { head: string })[] = [];
    for (const record of records) {
      if (seenRecords.has(record) || seenTaskIds.has(record.taskId)) {
        throw Error(`Duplicate worktree record for task "${record.taskId}".`);
      }
      seenRecords.add(record);
      seenTaskIds.add(record.taskId);
      const snapshot = await this.check(record);
      if (requireInspected && inspected.get(record) !== snapshot.head)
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
    return { repo, baseCommit, snapshots };
  }

  private async buildCombinedTree(
    repo: string,
    baseCommit: string,
    snapshots: (Ownership & { head: string })[],
    index: string,
  ): Promise<string> {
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
    return tree;
  }

  // Apply a bounded, pre-validated batch of multi-file edits inside an owned
  // task worktree and commit them without touching the owner checkout.
  async stageAndCommitEdits(
    record: WorktreeRecord,
    edits: WorktreeFileEdit[],
    options: {
      allowedPaths: string[];
      message: string;
    },
  ): Promise<{ head: string; changedFiles: string[] }> {
    if (["integrated", "cleaned", "preserved"].includes(record.status)) {
      throw Error(`Cannot edit worktree in status "${record.status}".`);
    }
    const { path } = await this.check(record);
    if (await this.status(path)) {
      throw Error("Task worktree must be clean before applying edits.");
    }
    if (!options.allowedPaths.length) {
      throw Error("Task must declare approved touchedPaths.");
    }
    if (!edits.length || edits.length > MAX_EDIT_FILES) {
      throw Error(`Edits must contain 1 to ${MAX_EDIT_FILES} files.`);
    }
    const message =
      options.message
        .replace(/[\0\r\n]+/g, " ")
        .trim()
        .slice(0, 160) || "RELAY task edits";
    if (containsSecret(message)) {
      throw Error("Sensitive content blocked in commit message.");
    }
    const seen = new Set<string>();
    let totalBytes = 0;
    const normalized = edits.map((edit) => {
      if (
        !edit ||
        typeof edit.path !== "string" ||
        (edit.delete !== undefined && typeof edit.delete !== "boolean") ||
        (edit.delete === true && edit.content !== undefined)
      )
        throw Error(
          "Invalid edit. Deletion requires an explicit true flag and no content.",
        );
      const relPath = assertSafeEditPath(edit.path);
      if (seen.has(relPath)) throw Error(`Duplicate edit path: "${relPath}".`);
      seen.add(relPath);
      if (!pathAllowed(relPath, options.allowedPaths)) {
        throw Error(`Edit path "${relPath}" exceeds approved touchedPaths.`);
      }
      if (edit.delete) {
        const checked = assertNoSymlinkPath(path, relPath, "delete");
        return { relPath, delete: true as const, ...checked };
      }
      if (typeof edit.content !== "string") {
        throw Error(`Edit content for "${relPath}" must be UTF-8 text.`);
      }
      if (edit.content.includes("\0")) {
        throw Error(`Binary content rejected for "${relPath}".`);
      }
      if (containsSecret(edit.content)) {
        throw Error(`Sensitive content blocked for "${relPath}".`);
      }
      const bytes = Buffer.byteLength(edit.content, "utf8");
      if (bytes > MAX_EDIT_FILE_BYTES) {
        throw Error(`Edit for "${relPath}" exceeds maximum file size.`);
      }
      totalBytes += bytes;
      if (totalBytes > MAX_EDIT_BATCH_BYTES) {
        throw Error("Edit batch exceeds maximum total size.");
      }
      const checked = assertNoSymlinkPath(path, relPath, "write");
      return {
        relPath,
        delete: false as const,
        content: edit.content,
        ...checked,
      };
    });
    assertNoPrefixCollision(seen);

    // Reject .gitignore'd write targets before touching disk.
    const writeTargets = normalized
      .filter((item) => !item.delete)
      .map((item) => item.relPath);
    if (writeTargets.length) {
      let ignored = "";
      try {
        ignored = await this.git(
          ["-C", path, "check-ignore", "--no-index", "-z", "--stdin"],
          undefined,
          { input: writeTargets.join("\0") + "\0", literalPathspecs: false },
        );
      } catch (err) {
        const code = (err as { code?: number }).code;
        // check-ignore exits 1 when no paths are ignored.
        if (code !== 1) throw err;
      }
      if (ignored) {
        const firstIgnored = ignored.split("\0").filter(Boolean)[0];
        throw Error(`Edit target "${firstIgnored}" is ignored by Git.`);
      }
    }

    // A task may propose another batch on the same branch. Reject pre-existing
    // out-of-scope commits before writing or advancing the task branch.
    const previous = await this.inspectChanges(record, true);
    if (previous.some((file) => !pathAllowed(file, options.allowedPaths)))
      throw Error("Existing changes exceed approved touchedPaths.");
    worktreeRecord.parse({
      ...record,
      changedFiles: [...new Set([...previous, ...seen])],
    });

    // Snapshot existing files and created dirs so any failure leaves the
    // worktree clean and unchanged.
    const backups: { target: string; mode: number; content: Buffer }[] = [];
    const createdFiles: string[] = [];
    const createdDirs: string[] = [];
    const writePaths: string[] = [];
    const deletePaths: string[] = [];
    const ensureParentDirs = (target: string) => {
      const missing: string[] = [];
      let cur = dirname(target);
      while (!existsSync(cur) && cur !== path && cur.startsWith(path + "/")) {
        missing.unshift(cur);
        cur = dirname(cur);
      }
      for (const dir of missing) {
        mkdirSync(dir, { mode: 0o755 });
        createdDirs.push(dir);
      }
    };
    const restoreSnapshot = async () => {
      for (const file of createdFiles) {
        try {
          if (existsSync(file)) unlinkSync(file);
        } catch {
          // Best-effort rollback.
        }
      }
      for (const backup of backups) {
        try {
          ensureParentDirs(backup.target);
          writeFileAtomically(backup.target, backup.content, backup.mode);
        } catch {
          // Best-effort rollback.
        }
      }
      for (const dir of createdDirs.reverse()) {
        try {
          rmdirSync(dir);
        } catch {
          // Directory may no longer be empty or already removed.
        }
      }
      try {
        await this.git(["-C", path, "reset", "-q", "HEAD"]);
      } catch {
        // Best-effort index rollback.
      }
    };

    try {
      for (const item of normalized) {
        if (item.delete) {
          backups.push({
            target: item.target,
            mode: item.existingMode ?? 0o644,
            content: readFileSync(item.target),
          });
          unlinkSync(item.target);
          deletePaths.push(item.relPath);
        } else {
          if (item.existingMode !== undefined) {
            backups.push({
              target: item.target,
              mode: item.existingMode,
              content: readFileSync(item.target),
            });
          } else {
            createdFiles.push(item.target);
          }
          ensureParentDirs(item.target);
          const parent = dirname(item.target);
          const realParent = realpathSync(parent);
          assertWithinRoot(
            join(realParent, item.relPath.split("/").pop()!),
            path,
            "Edit target",
          );
          writeFileAtomically(
            item.target,
            item.content,
            item.existingMode ?? 0o644,
          );
          writePaths.push(item.relPath);
        }
      }

      if (writePaths.length) {
        await this.git(["-C", path, "add", "--", ...writePaths]);
      }
      if (deletePaths.length) {
        await this.git([
          "-C",
          path,
          "rm",
          "--cached",
          "--ignore-unmatch",
          "--",
          ...deletePaths,
        ]);
      }

      const dirtyAfterStage = parsePorcelainStatusZ(await this.status(path));
      if (dirtyAfterStage.some((file) => !seen.has(file))) {
        throw Error("Unexpected changes detected outside approved edits.");
      }
      const stagedDiff = (
        await this.git([
          "-C",
          path,
          "diff",
          "--cached",
          "--no-renames",
          "--name-only",
          "-z",
          "--",
        ])
      )
        .split("\0")
        .filter(Boolean);
      if (stagedDiff.length) {
        await this.git([
          "-C",
          path,
          "-c",
          "commit.gpgsign=false",
          "commit",
          "--no-verify",
          "-m",
          message,
        ]);
      }
      const changedFiles = await this.inspectChanges(record);
      if (
        changedFiles.some((file) => !pathAllowed(file, options.allowedPaths))
      ) {
        throw Error("Changes exceed approved touchedPaths.");
      }
      const head = await this.revision(path);
      return { head, changedFiles };
    } catch (error) {
      await restoreSnapshot();
      throw error;
    }
  }

  // Combine disjoint task trees using a private index. Neither the owner's index
  // nor any source branch is a merge target. No merge drivers or hooks are run.
  async withCombinedWorktree<T>(
    records: WorktreeRecord[],
    validate: (cwd: string, snapshot: ValidatedSnapshot) => Promise<T>,
  ): Promise<T> {
    const { repo, baseCommit, snapshots } = await this.verifySnapshots(records);
    const first = snapshots[0];
    const dir = mkdtempSync(join(dirname(first.path), "integration-"));
    const index = join(dir, "index");
    const cwd = join(dir, "combined");
    let commit: string | undefined;
    let workspaceInode: number | undefined;
    try {
      const tree = await this.buildCombinedTree(
        repo,
        baseCommit,
        snapshots,
        index,
      );
      const run = (...args: string[]) => this.git(["-C", repo, ...args], index);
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
      const result = await validate(
        cwd,
        snapshotOf(baseCommit, tree, snapshots),
      );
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

  // Produce a deterministic diff and review digest for validated branches
  // without modifying the owner checkout, index, HEAD or hooks.
  async previewValidated(
    repoRoot: string,
    records: WorktreeRecord[],
    graphId: string,
    validated: ValidatedSnapshot,
  ): Promise<BranchApplyPreview> {
    if (!records.length) throw Error("No validated worktrees to preview.");
    if (records.some((r) => r.status !== "validated")) {
      throw Error("All worktrees must be validated before preview.");
    }
    const realRepo = await this.assertGitRepo(repoRoot);
    await this.assertNoGitOperation(realRepo);
    const { repo, baseCommit, snapshots } = await this.verifySnapshots(records);
    if (repo !== realRepo) throw Error("Repository mismatch.");
    const ownerRef = (
      await this.git(["-C", repo, "rev-parse", "--symbolic-full-name", "HEAD"])
    ).trim();
    if (!ownerRef.startsWith("refs/heads/"))
      throw Error("Review requires a checked-out owner branch.");
    const dir = mkdtempSync(join(dirname(snapshots[0].path), "preview-"));
    const index = join(dir, "index");
    try {
      const combinedTree = await this.buildCombinedTree(
        repo,
        baseCommit,
        snapshots,
        index,
      );
      const { branches } = snapshotOf(baseCommit, combinedTree, snapshots);
      if (
        !validated ||
        validated.baseCommit !== baseCommit ||
        validated.combinedTree !== combinedTree ||
        validated.branches.length !== branches.length ||
        branches.some(({ taskId, branch, head }, i) => {
          const expected = validated.branches[i];
          return (
            expected.taskId !== taskId ||
            expected.branch !== branch ||
            expected.head !== head
          );
        })
      )
        throw Error(
          "Git snapshot does not match the passed integration report.",
        );
      const nameStatus = await this.git([
        "-C",
        repo,
        "diff-tree",
        "--no-commit-id",
        "--no-renames",
        "--name-status",
        "-r",
        "-z",
        baseCommit,
        combinedTree,
      ]);
      const files = parseNameStatusZ(nameStatus);
      const changedFiles = files.map((f) => f.path);
      await this.assertOwnerPathsClean(repo, changedFiles);
      const rawDiff = await this.git([
        "-C",
        repo,
        "diff",
        "--no-ext-diff",
        "--no-textconv",
        "--no-color",
        "--src-prefix=a/",
        "--dst-prefix=b/",
        "--no-renames",
        baseCommit,
        combinedTree,
        "--",
      ]);
      const { text: diff, truncated } = truncateUtf8(
        rawDiff,
        MAX_PREVIEW_DIFF_BYTES,
      );
      const reviewDigest = createHash("sha256")
        .update(
          JSON.stringify({
            graphId,
            repo,
            ownerRef,
            baseCommit,
            combinedTree,
            branches,
            files,
          }),
        )
        .digest("hex");
      return {
        graphId,
        ownerRef,
        baseCommit,
        combinedTree,
        changedFiles,
        files,
        branches,
        diff,
        truncated,
        reviewDigest,
      };
    } finally {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // Avoid masking original preview error.
      }
    }
  }

  async checkReviewCapacity(repo: string, base: string, storage: string) {
    const location = realpathSync(storage);
    if (
      location !== storage ||
      location === repo ||
      location.startsWith(repo + "/")
    )
      throw Error("Use local commit when the project contains RELAY storage.");
    const listing = await this.git(["-C", repo, "ls-tree", "-rlz", base]);
    let bytes = 0;
    const entries = listing.split("\0").filter(Boolean);
    for (const entry of entries) {
      const match = /^100(?:644|755) blob [a-f0-9]+ +([0-9]+)\t/.exec(entry);
      if (!match)
        throw Error(
          "Use local commit for projects with symlinks or submodules.",
        );
      bytes += Math.max(4096, Number(match[1]));
    }
    const fs = statfsSync(storage);
    if (
      entries.length > 20000 ||
      bytes > 256 * 1024 * 1024 ||
      fs.bavail * fs.bsize < 3 * bytes + 1024 ** 3
    )
      throw Error(
        "Insufficient capacity for isolated review. Use local commit.",
      );
  }

  // Desktop drafts already have individual source checks. A private index
  // builds their exact tree without exposing a writable checkout to either model.
  async reviewPair(
    repoRoot: string,
    drafts: { path: string; original: string; next: string; digest: string }[],
  ) {
    const repo = await this.assertGitRepo(repoRoot);
    await this.assertNoGitOperation(repo);
    const gitDir = join(repo, ".git");
    if (
      !lstatSync(gitDir).isDirectory() ||
      realpathSync(join(gitDir, "objects")) !== join(gitDir, "objects") ||
      (
        await this.git(["-C", repo, "rev-parse", "--absolute-git-dir"])
      ).trimEnd() !== gitDir
    )
      throw Error("Use file review for linked Git directories.");
    const paths = drafts.map((d) => assertSafeEditPath(d.path));
    if (paths.length !== 2 || new Set(paths).size !== 2)
      throw Error("Choose two different sources.");
    const run = (...args: string[]) => this.git(["-C", repo, ...args]);
    if (
      /^core\.(autocrlf|eol|sparsecheckout|sharedrepository)$/im.test(
        await run("config", "--name-only", "--list"),
      )
    )
      throw Error(
        "Use file review for repositories with checkout conversions or shared permissions.",
      );
    const ownerRef = (
      await run("rev-parse", "--symbolic-full-name", "HEAD")
    ).trim();
    if (!/^refs\/heads\/[A-Za-z0-9._/-]+$/.test(ownerRef))
      throw Error("Choose a local branch with a plain name.");
    const baseCommit = await this.revision(repo);
    await this.assertOwnerPathsClean(repo, paths);
    const dir = mkdtempSync(join(tmpdir(), "relay-pair-"));
    try {
      const index = join(dir, "index");
      const stage = (...args: string[]) =>
        this.git(["-C", repo, ...args], index);
      await stage("read-tree", baseCommit);
      for (const { path, original, next } of drafts) {
        const entry = await run("ls-tree", "-z", baseCommit, "--", path);
        const blob = async (text: string, write = false) =>
          (
            await this.git(
              ["-C", repo, "hash-object", ...(write ? ["-w"] : []), "--stdin"],
              undefined,
              { input: text },
            )
          ).trim();
        if (
          entry !== `100644 blob ${await blob(original)}\t${path}\0` ||
          original === next ||
          containsSecret(next)
        )
          throw Error("Git review needs two unchanged tracked source files.");
        const attrs = await run(
          "check-attr",
          "-z",
          "filter",
          "ident",
          "working-tree-encoding",
          "eol",
          "text",
          "--",
          path,
        );
        if (
          attrs
            .split("\0")
            .some((v, i) => i % 3 === 2 && v !== "unspecified" && v !== "unset")
        )
          throw Error(
            "Use file review for sources with Git content conversions.",
          );
        await stage(
          "update-index",
          "--cacheinfo",
          "100644",
          await blob(next, true),
          path,
        );
      }
      const tree = (await stage("write-tree")).trim();
      const changed = (
        await run(
          "diff-tree",
          "--no-commit-id",
          "--no-renames",
          "--name-only",
          "-r",
          "-z",
          baseCommit,
          tree,
        )
      )
        .split("\0")
        .filter(Boolean);
      if (changed.length !== 2 || !paths.every((p) => changed.includes(p)))
        throw Error("Unexpected Git tree changes.");
      const digest = createHash("sha256")
        .update(
          JSON.stringify([
            repo,
            ownerRef,
            baseCommit,
            tree,
            drafts.map((d) => d.digest),
          ]),
        )
        .digest("hex");
      return { ownerRef, baseCommit, tree, digest };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async commitPair(
    repo: string,
    drafts: Parameters<GitWorktreeManager["reviewPair"]>[1],
    expected: string,
    guard: () => void,
  ) {
    const fresh = await this.reviewPair(repo, drafts);
    if (fresh.digest !== expected)
      throw Error("Git review changed. Prepare it again.");
    const commit = (
      await this.git([
        "-C",
        repo,
        "commit-tree",
        fresh.tree,
        "-p",
        fresh.baseCommit,
        "-m",
        "Apply two reviewed RELAY edits",
      ])
    ).trim();
    await this.assertNoGitOperation(repo);
    await this.assertOwnerPathsClean(
      repo,
      drafts.map((d) => d.path),
    );
    guard();
    await this.checkoutTransition(
      repo,
      fresh.ownerRef,
      fresh.baseCommit,
      commit,
      "apply",
      guard,
    );
    if ((await this.revision(repo)) !== commit)
      throw Error("Verify the resulting Git revision.");
    return commit;
  }

  // Apply previously previewed and explicitly authorized validated branches
  // as a single fast-forward commit preserving unrelated owner WIP.
  async applyValidated(
    repoRoot: string,
    records: WorktreeRecord[],
    preview: BranchApplyPreview,
    options: {
      validated: ValidatedSnapshot;
      guard?: () => void;
      expectedDigest: string;
      authorized: boolean;
      message?: string;
      cleanup?: boolean;
      signal?: AbortSignal;
    },
  ): Promise<BranchApplyResult> {
    if (options.authorized !== true) {
      throw Error("Explicit authorization is required to apply branches.");
    }
    if (
      !options.expectedDigest ||
      options.expectedDigest !== preview.reviewDigest
    ) {
      throw Error("Review digest mismatch; preview again before applying.");
    }
    const message =
      (options.message ?? `Apply validated RELAY graph ${preview.graphId}`)
        .replace(/[\0\r\n]+/g, " ")
        .trim()
        .slice(0, 160) || "Apply validated RELAY branches";
    if (containsSecret(message)) {
      throw Error("Sensitive content blocked in commit message.");
    }
    options.signal?.throwIfAborted();
    const fresh = await this.previewValidated(
      repoRoot,
      records,
      preview.graphId,
      options.validated,
    );
    if (
      fresh.reviewDigest !== options.expectedDigest ||
      fresh.ownerRef !== preview.ownerRef ||
      fresh.baseCommit !== preview.baseCommit ||
      fresh.combinedTree !== preview.combinedTree
    ) {
      throw Error(
        "Validated branches or owner checkout changed since preview.",
      );
    }
    options.signal?.throwIfAborted();
    const realRepo = await this.assertGitRepo(repoRoot);
    let appliedCommit = fresh.baseCommit;
    if (fresh.changedFiles.length) {
      const parents = [
        ...new Set([fresh.baseCommit, ...fresh.branches.map((b) => b.head)]),
      ];
      const commit = (
        await this.git([
          "-C",
          realRepo,
          "commit-tree",
          fresh.combinedTree,
          ...parents.flatMap((p) => ["-p", p]),
          "-m",
          message,
        ])
      ).trim();
      await this.assertNoGitOperation(realRepo);
      await this.assertOwnerPathsClean(realRepo, fresh.changedFiles);
      const currentRef = (
        await this.git([
          "-C",
          realRepo,
          "rev-parse",
          "--symbolic-full-name",
          "HEAD",
        ])
      ).trim();
      if (
        currentRef !== fresh.ownerRef ||
        (await this.revision(realRepo)) !== fresh.baseCommit
      ) {
        throw Error("Owner checkout changed before applying commit.");
      }
      options.signal?.throwIfAborted();
      await this.checkoutTransition(
        realRepo,
        fresh.ownerRef,
        fresh.baseCommit,
        commit,
        "apply",
        options.guard,
      );
      if ((await this.revision(realRepo)) !== commit) {
        throw Error("Owner HEAD did not advance to the applied commit.");
      }
      appliedCommit = commit;
    }
    const now = Date.now();
    for (const record of records) {
      record.status = "integrated";
      record.updatedAt = now;
    }
    const cleaned: string[] = [];
    if (options.cleanup) {
      for (const record of records) {
        try {
          const updated = await this.cleanup(realRepo, record);
          if (updated.status === "cleaned") cleaned.push(record.taskId);
        } catch {
          // Leave worktree preserved; never drop BranchApplyResult after HEAD moved.
        }
      }
    }
    const receipt: BranchApplyResult = Object.freeze({
      ownerRef: fresh.ownerRef,
      graphId: fresh.graphId,
      previousHead: fresh.baseCommit,
      appliedCommit,
      reviewDigest: fresh.reviewDigest,
      changedFiles: fresh.changedFiles,
      branches: fresh.branches,
      cleaned,
    });
    rollbackReceipts.set(receipt, realRepo);
    return receipt;
  }

  // Safely roll back an applied combined commit only if HEAD still points at it,
  // previousHead is its exact first parent, and none of its files have local edits.
  async rollbackApplied(
    repoRoot: string,
    applied: BranchApplyResult,
  ): Promise<void> {
    if (
      !FULL_OID_RE.test(applied.previousHead) ||
      !FULL_OID_RE.test(applied.appliedCommit)
    ) {
      throw Error("Rollback requires full commit OIDs.");
    }
    const realRepo = await this.assertGitRepo(repoRoot);
    await this.assertNoGitOperation(realRepo);
    if ((await this.revision(realRepo)) !== applied.appliedCommit) {
      throw Error("Owner HEAD moved since apply; refusing rollback.");
    }
    const currentRef = async () =>
      (
        await this.git([
          "-C",
          realRepo,
          "rev-parse",
          "--symbolic-full-name",
          "HEAD",
        ])
      ).trim();
    if (
      !applied.ownerRef.startsWith("refs/heads/") ||
      (await currentRef()) !== applied.ownerRef
    ) {
      throw Error("Owner branch changed since apply; refusing rollback.");
    }
    if (applied.previousHead === applied.appliedCommit) return;
    const firstParent = await this.revision(
      realRepo,
      applied.appliedCommit + "^1",
    );
    if (firstParent !== applied.previousHead) {
      throw Error(
        "previousHead is not the exact first parent of appliedCommit; refusing rollback.",
      );
    }
    if (rollbackReceipts.get(applied) !== realRepo)
      throw Error("An original, unused rollback receipt is required.");
    const actualFiles = (
      await this.git([
        "-C",
        realRepo,
        "diff-tree",
        "--no-commit-id",
        "--no-renames",
        "--name-only",
        "-r",
        "-z",
        applied.previousHead,
        applied.appliedCommit,
      ])
    )
      .split("\0")
      .filter(Boolean)
      .map(normalizeRelPath);
    await this.assertOwnerPathsClean(realRepo, actualFiles);
    try {
      await this.git(["-C", realRepo, "update-index", "-q", "--refresh"]);
    } catch {
      // Unrelated dirty files cause a non-zero exit after clean entries refresh.
    }
    // A two-tree checkout keeps unrelated staged and unstaged changes separate.
    // reset --keep would replace the entire index with the target tree.
    await this.assertNoGitOperation(realRepo);
    if (
      (await currentRef()) !== applied.ownerRef ||
      (await this.revision(realRepo)) !== applied.appliedCommit
    ) {
      throw Error("Owner checkout changed before rollback.");
    }
    await this.checkoutTransition(
      realRepo,
      applied.ownerRef,
      applied.appliedCommit,
      applied.previousHead,
      "rollback",
    );
    rollbackReceipts.delete(applied);
    if ((await this.revision(realRepo)) !== applied.previousHead) {
      throw Error("Rollback did not restore the previous HEAD.");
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
