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
import { extname, join, relative } from "node:path";
import ignore from "ignore";
import { sourceExtensions, type Task } from "../shared/delegation";
import { containsSecret } from "../shared/privacy";
import type { ToolReview } from "../shared/tools";
import { hash, skip } from "./files";
import { atDirectory } from "./outputs";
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

export function recheckSource(core: Relay, base: Snapshot) {
  inspect(core, base.path, (current) => {
    if (base.parent !== current.parent || base.revision !== current.revision)
      throw Error(conflict);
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
  parse(text, {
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
function replace(core: Relay, base: Snapshot, text: string) {
  return inspect(core, base.path, (current, dir, name, fd) => {
    if (current.parent !== base.parent || current.revision !== base.revision)
      throw Error(conflict);
    const target = join(dir, name);
    const scratch = mkdtempSync(join(dir, ".relay-edit-"));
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
    renameSync(target, original);
    try {
      if (read(original).identity !== base.identity) throw Error(conflict);
      linkSync(staged, target);
    } catch (e) {
      if (!lstatSync(target, { throwIfNoEntry: false })) {
        linkSync(original, target);
        unlinkSync(original);
      }
      throw e;
    }
    unlinkSync(staged);
    fsyncSync(fd);
    const result = read(target);
    const applied = { ...result, path: base.path, parent: base.parent };
    recheckSource(core, applied);
    if (
      result.identity !== candidate.identity ||
      read(original).identity !== base.identity
    )
      throw Error(conflict);
    unlinkSync(original);
    rmdirSync(scratch);
    fsyncSync(fd);
    return applied;
  });
}

export type EditJob = { original: Snapshot; applied?: Snapshot };

export async function publishEdit(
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
  if (
    !core.run(
      "UPDATE model_receipts SET payload=json_set(payload,'$.edit.state','uncertain') WHERE turn=? AND project=? AND json_extract(payload,'$.edit.state')=? AND json_extract(payload,'$.edit.checkedHash')=? AND json_extract(payload,'$.edit.results') IS ?",
      t.id,
      t.project,
      edit.state,
      edit.checkedHash,
      edit.results ? JSON.stringify(edit.results) : null,
    ).changes
  )
    throw Error("Missing edit record. Nothing changed.");
  edit.state = "uncertain";
  try {
    await new Broker(core).record("agent_file", digest, async () => {
      const result = replace(core, current, next);
      if (job.applied) {
        edit.state = "restored";
        delete edit.digest;
        delete edit.diff;
      } else {
        job.applied = result;
        edit.state = "applied";
        Object.assign(edit, editReview(t, result, job.original.text));
      }
    });
  } catch {
    edit.state = "uncertain";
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
