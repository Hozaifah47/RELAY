import { randomUUID } from "node:crypto";
import { basename, dirname, join } from "node:path";
import {
  constants,
  closeSync,
  openSync,
  fstatSync,
  fsyncSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  lstatSync,
  renameSync,
  mkdtempSync,
  rmdirSync,
  unlinkSync,
} from "node:fs";
import type { Team, Step, Change } from "../shared/team";
import { hash } from "./files";
import { atDirectory } from "./outputs";
import type { Store } from "./store";
import { Blocked } from "./orchestration";

export const layout = '<main><output id="lyric"></output></main>';
export function revision(path: string, text: string) {
  const fd = openSync(
    path,
    constants.O_NOFOLLOW | constants.O_NONBLOCK | constants.O_RDONLY,
  );
  try {
    const stat = fstatSync(fd, { bigint: true });
    if (
      !stat.isFile() ||
      stat.nlink !== 1n ||
      stat.size !== BigInt(Buffer.byteLength(text)) ||
      !readFileSync(fd).equals(Buffer.from(text))
    )
      throw new Blocked("File conflict. Inspect the workspace.");
    return [stat.dev, stat.ino, stat.mtimeNs, stat.ctimeNs, hash(text)].join(
      ":",
    );
  } finally {
    closeSync(fd);
  }
}
function absent(path: string) {
  if (lstatSync(path, { throwIfNoEntry: false }))
    throw new Blocked("Output already exists. Original preserved.");
}
export function setup(db: Store, t: Team) {
  for (const name of ["original", "integration", ...t.steps.map((s) => s.id)]) {
    const dir = join(t.directory, name);
    mkdirSync(dir, { mode: 0o700 });
    if (!t.plan)
      writeFileSync(join(dir, "layout.html"), layout, { flag: "wx" });
  }
  const row = t.plan?.projectOutput
    ? db.rows(
        "SELECT root,identity FROM projects WHERE id=? AND active=1",
        t.project,
      )[0]
    : undefined;
  if (t.plan?.projectOutput && !row)
    throw Error("Choose an approved folder first.");
  t.target = row ? String(row.root) : join(t.directory, "original");
  t.identity = atDirectory(
    t.target,
    row ? String(row.identity).replace("-", ":") : undefined,
    (dir, identity) => {
      for (const file of t.steps.flatMap((s) => s.writes))
        absent(join(dir, file));
      return identity;
    },
  );
}
export function restoreLegacyCopy(t: Team) {
  if (t.plan || t.project !== "local" || t.base !== hash(layout))
    throw Error("Missing workspace snapshot.");
  const target = join(t.directory, "original");
  const identity = atDirectory(target, undefined, (dir, key) => {
    revision(join(dir, "layout.html"), layout);
    for (const file of t.steps.flatMap((s) => s.writes))
      absent(join(dir, file));
    return key;
  });
  const timing = t.steps.find((s) => s.id === "Timing");
  if (timing && timing.status !== "succeeded") {
    const dir = join(t.directory, "Timing");
    mkdirSync(dir, { mode: 0o700, recursive: true });
    atDirectory(dir, undefined, () => {});
    timing.owner = "OpenCode";
  }
  t.target = target;
  t.identity = identity;
  t.testOnly = true;
}
export function stagePath(t: Team, s: Step, file: string) {
  return join(
    t.directory,
    "integration",
    s.revision ? s.revision + "-" + file : file,
  );
}
export function stage(t: Team, s: Step, text: string) {
  const file = s.writes[0];
  for (const path of [
    join(t.directory, s.id, s.revision ? s.revision + "-" + file : file),
    stagePath(t, s, file),
  ]) {
    atDirectory(dirname(path), undefined, (dir) => {
      const name = join(dir, basename(path));
      if (!lstatSync(name, { throwIfNoEntry: false }))
        writeFileSync(name, text, { flag: "wx", mode: 0o600, flush: true });
      revision(name, text);
    });
  }
  t.patches[file] = text;
}
export function verify(t: Team) {
  if (!t.target || !t.identity) throw Error("No verified snapshot.");
  atDirectory(t.target, t.identity, (dir) => {
    if (!t.plan) revision(join(dir, "layout.html"), layout);
    for (const s of t.steps)
      for (const file of s.writes) {
        const text = t.patches[file];
        if (text === undefined) throw new Blocked("Missing staged artifact.");
        atDirectory(join(t.directory, "integration"), undefined, (base) =>
          revision(join(base, basename(stagePath(t, s, file))), text),
        );
        const effect = t.effects[file];
        if (effect?.state === "applied") {
          if (effect.fingerprint !== revision(join(dir, file), text))
            throw new Blocked("Applied file changed.");
        } else absent(join(dir, file));
      }
  });
}
export function refreshReview(t: Team) {
  t.review = randomUUID();
  t.expires = Date.now() + 120000;
}
export function effect(db: Store, t: Team, c: Change, save: () => void) {
  const { file, action } = c;
  const text = t.patches[file];
  if (
    !t.identity ||
    !t.target ||
    t.testOnly ||
    c.id !== t.id ||
    c.review !== t.review ||
    !t.expires ||
    Date.now() >= t.expires ||
    typeof text !== "string" ||
    t.status !== "succeeded" ||
    (!t.plan && file === "display.cjs")
  )
    throw Error("Review unavailable or expired.");
  const previous = t.effects[file];
  const apply = action === "apply";
  if (
    apply
      ? previous !== undefined && previous.state !== "rolled back"
      : previous?.state !== "applied"
  )
    throw Error("Invalid file transition.");
  if (apply) verify(t);
  atDirectory(t.target, t.identity, (dir, identity, fd) => {
    const path = join(dir, file);
    if (apply) absent(path);
    else if (revision(path, text) !== previous.fingerprint)
      throw Error("File changed. Rollback blocked.");
    db.authority.reviewed({
      tool: "team",
      action,
      project: t.project,
      task: t.id,
      worker: "owner",
      path: file,
      destination: identity,
      revision: hash(c.review + text),
    });
    t.effects[file] = { state: apply ? "applying" : "rolling back" };
    delete t.review;
    save();
    try {
      if (apply) {
        writeFileSync(path, text, { flag: "wx", mode: 0o600, flush: true });
        t.effects[file] = {
          state: "applied",
          fingerprint: revision(path, text),
        };
      } else {
        // Quarantine the entry first. Never unlink a replacement at the public path.
        const folder = mkdtempSync(join(dir, ".relay-rollback-")),
          held = join(folder, file);
        renameSync(path, held);
        const captured = revision(held, text).split(":");
        if (
          captured.slice(0, 3).join(":") !==
          previous.fingerprint?.split(":").slice(0, 3).join(":")
        )
          throw Error("File replaced.");
        unlinkSync(held);
        rmdirSync(folder);
        t.effects[file] = { state: "rolled back" };
      }
      fsyncSync(fd);
      refreshReview(t);
    } catch {
      t.effects[file] = { state: "uncertain" };
      t.issue =
        "Interrupted file change. Inspect the target and any .relay-rollback- directory. No automatic retry.";
      throw Error(t.issue);
    } finally {
      save();
    }
  });
}
