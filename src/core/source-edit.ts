import {
  closeSync,
  constants,
  fstatSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
  fchmodSync,
  fchownSync,
} from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import ignore from "ignore";
import {
  isActiveWorkspace,
  sourceExtensions,
  type Task,
} from "../shared/delegation";
import { containsSecret } from "../shared/privacy";
import type { ToolReview } from "../shared/tools";
import { hash, skip } from "./files";
import { atDirectory } from "./outputs";
import { randomUUID } from "node:crypto";
import {
  prepareDesktopReview,
  type DesktopReview,
} from "./orchestrator/desktop-review";
import { GitWorktreeManager } from "./orchestrator/worktree";
import { Broker } from "./policy";
import type { Relay } from "./relay";

const limit = 8192;
const unsafe =
  /[\x00-\x08\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufffd\ufeff]/;
const conflict = "Source changed. Review a fresh snapshot.";

function read(path: string, rules = false) {
  const fd = openSync(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = fstatSync(fd, { bigint: true });
    const mode = Number(stat.mode & 0o7777n);
    if (
      !stat.isFile() ||
      stat.nlink !== 1n ||
      stat.size > (rules ? 1048576 : limit) ||
      (!rules &&
        (stat.uid !== BigInt(process.getuid!()) ||
          !(mode & 0o200) ||
          mode & 0o7111))
    )
      throw Error(
        "Choose a writable, non-executable source file up to 8 KiB with no links.",
      );
    const bytes = Buffer.alloc(Number(stat.size) + 1);
    const n = readSync(fd, bytes, 0, bytes.length, 0);
    const text = bytes.toString("utf8", 0, n);
    if (
      BigInt(n) !== stat.size ||
      fstatSync(fd, { bigint: true }).ctimeNs !== stat.ctimeNs ||
      unsafe.test(text.replaceAll("\r\n", "\n")) ||
      containsSecret(text)
    )
      throw Error(
        "Source or ignore rules changed, contain sensitive data or are not plain UTF-8.",
      );
    const identity = [
      stat.dev,
      stat.ino,
      stat.mtimeNs,
      mode,
      stat.gid,
      hash(text),
    ].join(":");
    return {
      text,
      mode,
      group: Number(stat.gid),
      identity,
      revision: hash(identity + ":" + stat.ctimeNs),
    };
  } finally {
    closeSync(fd);
  }
}

export type Snapshot = ReturnType<typeof read> & {
  path: string;
  parent: string;
};

// Resolve every component from an open directory and enforce ignore rules at each level.
function inspect<T>(
  core: Relay,
  path: string,
  work: (snapshot: Snapshot, dir: string, name: string, fd: number) => T,
) {
  const project = core.active;
  const parts = path.split("/");
  if (
    !project ||
    parts.length > 32 ||
    !sourceExtensions.includes(extname(path).slice(1)) ||
    parts.some(
      (part) =>
        !part || skip.test(part) || /[\\\x7f]/.test(part) || unsafe.test(part),
    ) ||
    core.exclusions(project.id).includes(hash(project.id + path)) ||
    containsSecret(path)
  )
    throw Error("Choose a supported source inside this project.");
  function walk(level: number, root: string, anchored: string): T {
    return atDirectory(
      root,
      level ? undefined : project!.identity.replace("-", ":"),
      (dir, parent, fd) => {
        for (const file of [".gitignore", ".ignore"]) {
          const rule = join(dir, file);
          if (
            lstatSync(rule, { throwIfNoEntry: false }) &&
            ignore()
              .add(read(rule, true).text)
              .ignores(parts.slice(level).join("/"))
          )
            throw Error("Ignored files cannot be shared.");
        }
        const name = parts[level];
        const location = join(dir, name);
        if (level + 1 < parts.length)
          return walk(level + 1, join(root, name), location);
        return work({ ...read(location), path, parent }, dir, name, fd);
      },
      anchored,
    );
  }
  return walk(0, project.root, project.root);
}

export function selectSource(
  core: Relay,
  project: string | null,
  review?: ToolReview,
) {
  if (
    !review?.file ||
    !project ||
    review.project !== project ||
    core.active?.id !== project ||
    Date.now() >= review.expires
  )
    throw Error("Choose a source file again.");
  core.authority.guard("agent_file", "edit", project);
  core.authority.guard("context", "send", project);
  const path = relative(core.active.root, review.file);
  if (join(core.active.root, path) !== review.file)
    throw Error("Invalid source path.");
  return inspect(core, path, (s) => s);
}

export function recheckSource(
  core: Relay,
  base: Snapshot,
  checkGitDefaults = false,
) {
  inspect(core, base.path, (current, _dir, _name, fd) => {
    if (base.parent !== current.parent || base.revision !== current.revision)
      throw Error(conflict);
    if (checkGitDefaults) {
      const parent = fstatSync(fd);
      const checkoutGroup =
        parent.mode & 0o2000 ? parent.gid : process.getegid!();
      if (
        current.mode !== (0o666 & ~process.umask()) ||
        current.group !== checkoutGroup
      )
        throw Error("Use file review to preserve custom file permissions.");
    }
  });
}

export async function checkSyntax(path: string, text: string) {
  if (
    Buffer.byteLength(text) > limit ||
    unsafe.test(text.replaceAll("\r\n", "\n")) ||
    /^\s*```/.test(text)
  )
    throw Error("Invalid source.");
  const ext = extname(path);
  if (ext === ".json") {
    JSON.parse(text);
    return;
  }
  const { parse } = await import("@babel/parser");
  return parse(text, {
    sourceType:
      ext === ".mjs" ? "module" : ext === ".cjs" ? "commonjs" : "unambiguous",
    plugins: [
      ...(/\.tsx?$/.test(ext) ? ["typescript" as const] : []),
      ...(ext.endsWith("x") ? ["jsx" as const] : []),
    ],
  });
}

function diff(before: string, after: string) {
  const a = before.split("\n"),
    b = after.split("\n");
  let first = 0,
    tail = 0;
  while (first < a.length && a[first] === b[first]) first++;
  while (
    tail < Math.min(a.length, b.length) - first &&
    a.at(-1 - tail) === b.at(-1 - tail)
  )
    tail++;
  const lines = (side: string[], sign: string) =>
    side
      .slice(first, side.length - tail)
      .map((line) => sign + " " + line.replace(/\r$/, "␍"));
  return [
    "@@ line " + (first + 1) + " @@",
    ...lines(a, "-"),
    ...lines(b, "+"),
  ].join("\n");
}

export function editReview(t: Task, current: Snapshot, next: string) {
  if (current.text === next) throw Error("No change proposed.");
  const changes = diff(current.text, next);
  return {
    diff: changes,
    digest: hash(
      JSON.stringify([
        t.id,
        t.project,
        t.model.provider,
        t.model.id,
        t.digest,
        t.edit?.check,
        t.edit?.results,
        current.path,
        current.parent,
        current.revision,
        hash(next),
        changes,
      ]),
    ),
  };
}

// Keep the original until the replacement has been reopened and verified. Never
// overwrite an entry created by a concurrent writer during the exchange.
function replace(
  core: Relay,
  base: Snapshot,
  text: string,
  task: Task,
  confirm?: (result: Snapshot) => void,
) {
  return inspect(core, base.path, (current, dir, name, fd) => {
    if (current.parent !== base.parent || current.revision !== base.revision)
      throw Error(conflict);
    const target = join(dir, name);
    const batch = task.edit?.batch;
    const prefix = batch
      ? ".relay-edit-" + batch + "-" + task.id.slice(0, 8) + "-"
      : ".relay-edit-";
    const folder = mkdtempSync(join(dir, prefix));
    const absolute = join(
      core.active!.root,
      dirname(base.path),
      folder.slice(dir.length + 1),
    );
    return atDirectory(
      absolute,
      undefined,
      (scratch, _, scratchFd) => {
        const original = join(scratch, "original"),
          staged = join(scratch, "replacement");
        const out = openSync(staged, "wx", 0o600);
        try {
          writeFileSync(out, text);
          if (fstatSync(out).gid !== base.group)
            fchownSync(out, process.getuid!(), base.group);
          fchmodSync(out, base.mode);
          fsyncSync(out);
        } finally {
          closeSync(out);
        }
        const candidate = read(staged);
        if (
          candidate.text !== text ||
          candidate.mode !== base.mode ||
          candidate.group !== base.group ||
          read(target).revision !== base.revision
        )
          throw Error(conflict);
        fsyncSync(scratchFd);
        fsyncSync(fd);
        renameSync(target, original);
        try {
          if (read(original).identity !== base.identity) throw Error(conflict);
          fsyncSync(scratchFd);
          fsyncSync(fd);
          linkSync(staged, target);
        } catch (e) {
          if (!lstatSync(target, { throwIfNoEntry: false })) {
            linkSync(original, target);
            unlinkSync(original);
          }
          throw e;
        }
        unlinkSync(staged);
        fsyncSync(scratchFd);
        fsyncSync(fd);
        const result = read(target);
        const applied = { ...result, path: base.path, parent: base.parent };
        recheckSource(core, applied);
        if (
          result.identity !== candidate.identity ||
          read(original).identity !== base.identity
        )
          throw Error(conflict);
        confirm?.(applied);
        if (read(original).identity !== base.identity) throw Error(conflict);
        unlinkSync(original);
        rmdirSync(folder);
        fsyncSync(fd);
        return applied;
      },
      folder,
    );
  });
}

export type EditJob = {
  workspace?: DesktopReview;
  original: Snapshot;
  applied?: Snapshot;
};

function planEdit(
  core: Relay,
  job: EditJob,
  t: Task,
  digest: string,
  signal: AbortSignal,
) {
  const edit = t.edit,
    project = core.active;
  const current = job.applied ?? job.original;
  const next = job.applied ? job.original.text : t.output;
  const action = job.applied ? "rollback" : "edit";
  if (
    !edit ||
    !project ||
    t.project !== project.id ||
    t.turn ||
    t.file ||
    t.status !== "completed" ||
    edit.state !== (job.applied ? "applied" : "checked") ||
    edit.path !== current.path ||
    edit.checkedHash !== hash(t.output) ||
    (edit.check &&
      (edit.results?.length !== edit.check.cases.length ||
        edit.results.some((item) => item !== "passed"))) ||
    edit.digest !== digest ||
    edit.diff !== diff(current.text, next) ||
    editReview(t, current, next).digest !== digest
  )
    throw Error("Review the current edit first.");
  recheckSource(core, current);
  core.authority.reviewed(
    {
      project: t.project,
      task: t.id,
      worker: "owner",
      delegate: t.model.provider,
      tool: "agent_file",
      action,
      path: join(project.root, current.path),
      destination: current.parent,
      revision: digest,
    },
    signal,
  );
  return { edit, current, next, action };
}

function reserveEdit(
  core: Relay,
  t: Task,
  edit: NonNullable<Task["edit"]>,
  batch?: string,
) {
  if (
    !core.run(
      `UPDATE model_receipts
       SET payload=json_set(payload,'$.edit.state','uncertain'${batch ? ",'$.edit.batch',?" : ""})
       WHERE turn=? AND project=? AND json_extract(payload,'$.edit.state')=?
       AND json_extract(payload,'$.edit.checkedHash')=? AND json_extract(payload,'$.edit.results') IS ?`,
      ...(batch ? [batch] : []),
      t.id,
      t.project,
      edit.state,
      edit.checkedHash ?? null,
      edit.results ? JSON.stringify(edit.results) : null,
    ).changes
  )
    throw Error("Missing edit record. Nothing changed.");
}

function preserveReviewWorkspaces(
  core: Relay,
  ids: Iterable<string>,
  onPreserve?: (id: string) => void,
) {
  const unique = [...new Set(ids)];
  for (const id of unique) {
    core.run(
      `UPDATE model_receipts SET payload=json_set(payload,'$.edit.workspace.state','preserved')
       WHERE json_extract(payload,'$.kind')='agent'
       AND json_extract(payload,'$.edit.workspace.id')=?
       AND json_extract(payload,'$.edit.workspace.state')='review'`,
      id,
    );
    onPreserve?.(id);
  }
}

export async function publishEdit(
  core: Relay,
  job: EditJob,
  t: Task,
  digest: string,
  signal: AbortSignal,
  onPreserveWorkspace?: (id: string) => void,
) {
  const { edit, current, next, action } = planEdit(
    core,
    job,
    t,
    digest,
    signal,
  );
  if (
    edit.workspace?.state === "preparing" ||
    edit.workspace?.state === "integrating"
  )
    throw Error("Workspace review is in progress.");
  reserveEdit(core, t, edit);
  delete edit.gitReview;
  edit.state = "uncertain";
  try {
    await new Broker(core).record("agent_file", digest, async () => {
      const result = replace(core, current, next, t);
      if (job.applied) {
        edit.state = "restored";
        delete edit.digest;
        delete edit.diff;
      } else {
        job.applied = result;
        edit.state = "applied";
        Object.assign(edit, editReview(t, result, job.original.text));
      }
      if (edit.workspace?.state === "review")
        preserveReviewWorkspaces(
          core,
          [edit.workspace.id],
          onPreserveWorkspace,
        );
    });
  } catch {
    edit.state = "uncertain";
    if (edit.workspace?.state === "review")
      preserveReviewWorkspaces(core, [edit.workspace.id], onPreserveWorkspace);
    throw Error(
      "Inspect the target and any .relay-edit- directory before continuing.",
    );
  }
  t.log.push(
    action === "rollback"
      ? "Original restored and verified."
      : "Edit applied and verified.",
  );
}

type Proposal = { job: EditJob; task: Task; digest: string };

export async function publishPair(
  core: Relay,
  proposals: [Proposal, Proposal],
  signal: AbortSignal,
  guard: () => void,
  git?: string,
  onPreserveWorkspace?: (id: string) => void,
) {
  guard();
  const [first, second] = proposals;
  if (
    first.job.applied ||
    second.job.applied ||
    first.job.original.path === second.job.original.path ||
    first.job.original.identity === second.job.original.identity
  )
    throw Error("Choose two different checked sources.");
  const plans = proposals.map(({ job, task, digest }) => ({
    job,
    task,
    ...planEdit(core, job, task, digest, signal),
  }));
  if (
    plans.some(
      (p) =>
        p.edit.workspace?.state === "preparing" ||
        p.edit.workspace?.state === "integrating",
    )
  )
    throw Error("Workspace review is in progress.");

  const repo = core.active!.root;
  const manager = new GitWorktreeManager();
  const drafts = plans.map(({ current, next, edit }) => ({
    path: current.path,
    original: current.text,
    next,
    digest: edit.digest!,
  }));
  const guardGit = () => {
    guard();
    signal.throwIfAborted();
    for (const plan of plans) recheckSource(core, plan.current, true);
  };
  let workspace =
    plans[0].edit.gitReview?.combined && git && git !== "prepare"
      ? first.job.workspace
      : undefined;
  let reviewWorkspaceIds = !git
    ? [
        ...new Set(
          plans
            .map((p) =>
              p.edit.workspace?.state === "review"
                ? p.edit.workspace.id
                : undefined,
            )
            .filter((id): id is string => !!id),
        ),
      ]
    : [];
  function recordWorkspace(
    id: string,
    state: NonNullable<NonNullable<Task["edit"]>["workspace"]>["state"],
  ) {
    const value = { id, state };
    const condition =
      state === "preparing"
        ? "json_extract(payload,'$.edit.workspace') IS NULL"
        : state === "review"
          ? "json_extract(payload,'$.edit.workspace.id')=? AND json_extract(payload,'$.edit.workspace.state')='preparing'"
          : state === "integrating"
            ? "json_extract(payload,'$.edit.workspace.id')=? AND json_extract(payload,'$.edit.workspace.state')='review'"
            : state === "uncertain"
              ? "json_extract(payload,'$.edit.workspace.id')=? AND json_extract(payload,'$.edit.workspace.state') IN ('preparing','integrating')"
              : "json_extract(payload,'$.edit.workspace.id')=? AND json_extract(payload,'$.edit.workspace.state') IN ('preparing','review')";
    core.transaction(() => {
      for (const { task, edit } of plans) {
        if (
          !core.run(
            `UPDATE model_receipts SET payload=json_set(payload,'$.edit.workspace',json(?))
          WHERE turn=? AND project=? AND json_extract(payload,'$.edit.checkedHash')=?
          AND json_extract(payload,'$.edit.state')=? AND (${condition})`,
            JSON.stringify(value),
            task.id,
            task.project,
            edit.checkedHash!,
            edit.state,
            ...(state === "preparing" ? [] : [id]),
          ).changes
        )
          throw Error("Workspace receipt changed. Check Recent tasks.");
      }
    });
    for (const plan of plans) plan.edit.workspace = value;
  }
  if (git) {
    const previous = plans[0].edit.gitReview;
    if (
      git !== "prepare" &&
      (!previous ||
        previous.partner !== second.task.id ||
        (git !== "branches" && previous.digest !== git))
    )
      throw Error("Git review changed. Prepare it again.");
    guardGit();
    const preview = await manager.reviewPair(repo, drafts);
    guardGit();
    if (
      plans.some(
        (p, i) =>
          p.edit.state !== "checked" || p.edit.digest !== proposals[i].digest,
      )
    )
      throw Error("Edit state changed. Review again.");
    const current = plans[0].edit.gitReview;
    if (
      git !== "prepare" &&
      (!current ||
        current.partner !== second.task.id ||
        (git !== "branches" && current.digest !== git))
    )
      throw Error("Git review changed. Prepare it again.");
    workspace =
      current?.combined && git !== "prepare" ? first.job.workspace : undefined;
    if (git === "branches") {
      if (
        !current ||
        current.combined ||
        current.digest !== preview.digest ||
        plans.some((p) => p.edit.workspace)
      )
        throw Error(
          "Review the current Git pair first. Existing workspace runs cannot be repeated.",
        );
      await manager.checkReviewCapacity(
        repo,
        preview.baseCommit,
        core.reviewStorage,
      );
      guardGit();
      if (
        plans.some(
          (p, i) =>
            p.edit.state !== "checked" ||
            p.edit.digest !== proposals[i].digest ||
            p.edit.workspace,
        ) ||
        plans[0].edit.gitReview?.digest !== preview.digest ||
        plans[0].edit.gitReview?.combined
      )
        throw Error("Git review changed. Prepare it again.");
      const id = randomUUID();
      let started = false;
      try {
        const run = await prepareDesktopReview(
          manager,
          repo,
          core.reviewStorage,
          id,
          preview,
          drafts,
          guardGit,
          signal,
          () => {
            started = true;
            recordWorkspace(id, "preparing");
          },
        );
        recordWorkspace(id, "review");
        first.job.workspace = run;
        plans[0].edit.gitReview = {
          ...current,
          digest: run.preview.reviewDigest,
          combined: {
            diff: run.preview.diff,
            heads: run.preview.branches.map(({ branch, head }) => ({
              branch,
              head,
            })),
          },
        };
      } catch (error) {
        if (!started) throw error;
        core.run(
          `UPDATE model_receipts SET payload=json_set(payload,'$.edit.workspace.state','preserved')
           WHERE json_extract(payload,'$.kind')='agent'
           AND json_extract(payload,'$.edit.workspace.id')=?
           AND json_extract(payload,'$.edit.workspace.state')='preparing'`,
          id,
        );
        for (const plan of plans) {
          if (
            plan.edit.workspace?.id === id &&
            plan.edit.workspace.state === "preparing"
          )
            plan.edit.workspace = { id, state: "preserved" };
        }
        throw Error(
          "Workspace review stopped. Inspect git worktree list before continuing.",
        );
      }
      return;
    }
    if (git === "prepare") {
      if (
        (current?.partner === second.task.id && current?.combined) ||
        plans.some((p) => isActiveWorkspace(p.edit.workspace?.state))
      )
        throw Error("This workspace review already exists.");
      plans[0].edit.gitReview = {
        partner: second.task.id,
        ownerRef: preview.ownerRef,
        baseCommit: preview.baseCommit,
        digest: preview.digest,
      };
      return;
    }
    if (current?.combined) {
      if (
        !workspace ||
        workspace.preview.reviewDigest !== git ||
        workspace.preview.graphId !== plans[0].edit.workspace?.id ||
        preview.digest !== workspace.pairDigest
      ) {
        const ids = [
          ...plans
            .map((p) =>
              p.edit.workspace?.state === "review"
                ? p.edit.workspace.id
                : undefined,
            )
            .filter((id): id is string => !!id),
          ...(workspace ? [workspace.preview.graphId] : []),
        ];
        preserveReviewWorkspaces(core, ids, onPreserveWorkspace);
        delete plans[0].edit.gitReview;
        throw Error(
          "Git review changed. Existing review branches are preserved; inspect git worktree list and prepare a new Git review.",
        );
      }
    } else if (plans.some((p) => isActiveWorkspace(p.edit.workspace?.state))) {
      throw Error(
        "Workspace review is active. Use the reviewed branch merge or file-only apply.",
      );
    } else if (preview.digest !== git) {
      throw Error("Git review changed. Prepare it again.");
    }
  }
  if (!git) {
    reviewWorkspaceIds = [
      ...new Set(
        plans
          .map((p) =>
            p.edit.workspace?.state === "review"
              ? p.edit.workspace.id
              : undefined,
          )
          .filter((id): id is string => !!id),
      ),
    ];
  }

  // Commit the two reservations and one intent together, before touching disk.
  const revision = git ?? hash(JSON.stringify(proposals.map((p) => p.digest)));
  const batch = new Broker(core).begin("agent_file", revision, (id) => {
    for (const plan of plans) reserveEdit(core, plan.task, plan.edit, id);
  });
  for (const { edit, task } of plans) {
    task.log = task.log.filter((line) => line !== "Waiting for file review.");
    delete edit.gitReview;
    edit.batch = batch;
    edit.state = "uncertain";
    delete edit.digest;
  }

  // Keep both directory handles and originals until the last receipt commits.
  const results: Snapshot[] = [];
  let committed = false;
  function apply(index: number) {
    guard();
    for (const [i, plan] of plans.entries())
      recheckSource(core, results[i] ?? plan.current);
    if (index < plans.length) {
      const { current, next, task } = plans[index];
      replace(core, current, next, task, (result) => {
        results.push(result);
        apply(index + 1);
      });
      return;
    }
    verifyBatch();
  }
  function verifyBatch(workspaceState?: "integrated" | "preserved") {
    core.transaction(() => {
      for (const { task } of plans) {
        if (
          !core.run(
            `UPDATE model_receipts SET payload=json_set(payload,'$.edit.state','applied')
           WHERE turn=? AND project=? AND json_extract(payload,'$.edit.batch')=?
           AND json_extract(payload,'$.edit.state')='uncertain'`,
            task.id,
            task.project,
            batch,
          ).changes
        )
          throw Error("Lost edit receipt.");
        if (
          workspaceState &&
          workspace &&
          !core.run(
            `UPDATE model_receipts SET payload=json_set(payload,'$.edit.workspace.state',?)
            WHERE turn=? AND project=? AND json_extract(payload,'$.edit.workspace.id')=?
            AND json_extract(payload,'$.edit.workspace.state') IN ('integrating','uncertain')`,
            workspaceState,
            task.id,
            task.project,
            workspace.preview.graphId,
          ).changes
        )
          throw Error("Lost workspace receipt.");
      }
      if (reviewWorkspaceIds.length > 0)
        preserveReviewWorkspaces(core, reviewWorkspaceIds);
      if (
        !core.run(
          "UPDATE tool_runs SET state='verified' WHERE id=? AND state='intent'",
          batch,
        ).changes
      )
        throw Error("Lost edit intent.");
    });
    if (workspaceState && workspace)
      for (const { edit } of plans)
        edit.workspace = {
          id: workspace.preview.graphId,
          state: workspaceState,
        };
    for (const id of reviewWorkspaceIds) onPreserveWorkspace?.(id);
    committed = true;
  }
  try {
    if (git) {
      let workspaceState: "integrated" | "preserved" | undefined;
      let commit: string;
      if (workspace) {
        recordWorkspace(workspace.preview.graphId, "integrating");
        const applied = await workspace.apply(git, guardGit, signal);
        commit = applied.appliedCommit;
        workspaceState =
          applied.cleaned.length === 2 ? "integrated" : "preserved";
        delete first.job.workspace;
      } else commit = await manager.commitPair(repo, drafts, git, guardGit);
      for (const plan of plans) {
        const result = inspect(core, plan.current.path, (s) => s);
        if (
          result.text !== plan.next ||
          result.parent !== plan.current.parent ||
          result.mode !== plan.current.mode ||
          result.group !== plan.current.group
        )
          throw Error("Unexpected Git checkout.");
        results.push(result);
      }
      verifyBatch(workspaceState);
      for (const { task } of plans)
        task.log.push(
          "Local Git commit " +
            commit.slice(0, 12) +
            ". Undo changes files only.",
        );
    } else apply(0);
  } catch {
    if (!committed) {
      core.run("UPDATE tool_runs SET state='uncertain' WHERE id=?", batch);
      if (workspace) {
        const id = workspace.preview.graphId;
        core.run(
          `UPDATE model_receipts SET payload=json_set(payload,'$.edit.workspace.state','uncertain')
           WHERE json_extract(payload,'$.kind')='agent'
           AND json_extract(payload,'$.edit.workspace.id')=?
           AND json_extract(payload,'$.edit.workspace.state') IN ('preparing','integrating','uncertain')`,
          id,
        );
        for (const plan of plans) {
          if (plan.edit.workspace?.id === id)
            plan.edit.workspace = { id, state: "uncertain" };
        }
      } else if (reviewWorkspaceIds.length > 0)
        preserveReviewWorkspaces(core, reviewWorkspaceIds, onPreserveWorkspace);
      throw Error(
        git
          ? "Inspect Git HEAD, the index and both files before continuing."
          : "Inspect both files and their .relay-edit- directories before continuing.",
      );
    }
    for (const { task } of plans)
      task.log.push("Inspect the remaining .relay-edit- directories.");
  }
  for (const [i, { job, task, edit }] of plans.entries()) {
    job.applied = results[i];
    edit.state = "applied";
    Object.assign(edit, editReview(task, results[i], job.original.text));
    task.log.push("Both edits applied and verified.");
  }
}
