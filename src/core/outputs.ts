import {
  constants,
  closeSync,
  fstatSync,
  openSync,
  realpathSync,
  writeFileSync,
  readFileSync,
  fsyncSync,
} from "node:fs";
import { join } from "node:path";
import type { SessionState } from "../shared/agent";
import { hash } from "./files";

export function atDirectory<T>(
  directory: string,
  expected: string | undefined,
  fn: (base: string, identity: string, fd: number) => T,
  anchored = directory,
) {
  const fd = openSync(anchored, constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd, { bigint: true }),
      base = "/proc/self/fd/" + fd,
      identity = stat.dev + ":" + stat.ino;
    if (
      realpathSync(base) !== directory ||
      (expected !== undefined && identity !== expected)
    )
      throw Error("Output directory changed.");
    return fn(base, identity, fd);
  } finally {
    closeSync(fd);
  }
}

export function checkOutput(
  s: Pick<SessionState, "directory" | "identity">,
  name: string,
  digest: string,
  text?: string,
) {
  if (!s.identity || !["draft.md", "result.md"].includes(name))
    throw Error("Unverified output location.");
  verifyOutput(s.directory, s.identity, name, digest, text);
}

export function createProjectNote(
  directory: string,
  identity: string,
  task: string,
  digest: string,
  text: string,
) {
  if (!/^[0-9a-f-]{36}$/.test(task)) throw Error("Invalid task.");
  verifyOutput(directory, identity, "relay-" + task + ".md", digest, text);
}

function verifyOutput(
  directory: string,
  identity: string,
  name: string,
  digest: string,
  text?: string,
) {
  atDirectory(directory, identity, (base, _, fd) => {
    const path = join(base, name);
    if (text !== undefined) {
      writeFileSync(path, text, { flag: "wx", mode: 0o600, flush: true });
      fsyncSync(fd);
    }
    const file = openSync(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const stat = fstatSync(file);
      if (
        !stat.isFile() ||
        stat.nlink !== 1 ||
        stat.size > 16384 ||
        hash(readFileSync(file, "utf8")) !== digest
      )
        throw Error("File mismatch.");
    } finally {
      closeSync(file);
    }
  });
}
