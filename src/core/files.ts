import { open, realpath, readdir } from "node:fs/promises";
import { constants as flags } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import ignore from "ignore";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const estimate = (s: string) => Math.ceil(Buffer.byteLength(s) / 4);
export const sensitive =
  /(?:-----BEGIN [^\n]*PRIVATE KEY|(?:password|passwd|api[_-]?key|token|secret|authorization)\s*[:=]\s*\S|\b(?:sk-|ghp_|github_pat_)[\w-]{12,})/i;
export const skip =
  /(^\.|^(node_modules|vendor|target|out|dist|release|coverage|build|cache|venv)$|secret|password|credential|private.key|token|^relay-[\da-f-]+\.md$|[\x00-\x1f])/i;
export type Project = { id: string; root: string; identity: string };
export async function directory(
  root: string,
  identity?: string,
  anchored = root,
) {
  const file = await open(
    anchored,
    flags.O_RDONLY | flags.O_DIRECTORY | flags.O_NOFOLLOW,
  );
  try {
    const base = "/proc/self/fd/" + file.fd;
    const s = await file.stat({ bigint: true }),
      key = s.dev + "-" + s.ino;
    if ((await realpath(base)) !== root || (identity && key !== identity))
      throw Error(
        "Folder identity changed. Revoke access and choose it again.",
      );
    return { file, base, key };
  } catch (e) {
    await file.close();
    throw e;
  }
}
export async function readText(base: string, name: string) {
  const handle = await open(
    join(base, name),
    flags.O_RDONLY | flags.O_NOFOLLOW | flags.O_NONBLOCK,
  );
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1048576) return;
    const bytes = Buffer.alloc(stat.size + 1);
    const n = (await handle.read(bytes, 0, bytes.length, 0)).bytesRead;
    if (n !== stat.size) return;
    const body = bytes.subarray(0, n).toString("utf8");
    if (!/[\x00\ufffd]|\r(?!\n)/.test(body) && !sensitive.test(body))
      return { body, revision: hash(body), modified: Math.floor(stat.mtimeMs) };
  } finally {
    await handle.close();
  }
}
export async function scan(
  project: Project,
  excluded: Set<string>,
  signal: AbortSignal,
  allowGraphs = false,
) {
  const results = new Map<
    string,
    { body: string; revision: string; modified: number }
  >();
  let total = 0;
  async function walk(
    root: string,
    prefix: string,
    parents: Array<{ prefix: string; rules: ReturnType<typeof ignore> }>,
    anchored = root,
  ) {
    signal.throwIfAborted();
    const { file, base } = await directory(
      root,
      prefix ? undefined : project.identity,
      anchored,
    );
    try {
      const entries = await readdir(base, { withFileTypes: true });
      const list = parents.slice();
      for (const name of [".gitignore", ".ignore"]) {
        if (entries.some((e) => e.name === name)) {
          const rules = await readText(base, name);
          if (!rules) throw Error("Cannot safely read ignore rules.");
          list.push({ prefix, rules: ignore().add(rules.body) });
        }
      }
      for (const entry of entries) {
        signal.throwIfAborted();
        const name = entry.name,
          path = prefix + name;
        if (
          skip.test(name) ||
          entry.isSymbolicLink() ||
          list.some((l) =>
            l.rules.ignores(
              path.slice(l.prefix.length) + (entry.isDirectory() ? "/" : ""),
            ),
          )
        )
          continue;
        if (entry.isDirectory()) {
          await walk(join(root, name), path + "/", list, join(base, name));
          continue;
        }
        if (
          !entry.isFile() ||
          (!allowGraphs && /[.]og$/i.test(name)) ||
          !/[.](md|markdown|txt|og)$/i.test(name) ||
          excluded.has(hash(project.id + path))
        )
          continue;
        const data = await readText(base, name);
        if (data) {
          total += Buffer.byteLength(data.body);
          if (total > 64 * 1024 * 1024 || results.size >= 10000)
            throw Error(
              "Choose a smaller folder (64 MiB or 10,000 notes maximum).",
            );
          results.set(path, data);
        }
      }
    } finally {
      await file.close();
    }
  }
  await walk(project.root, "", []);
  return results;
}
export function chunks(body: string) {
  const lines = body.split(/\r?\n/),
    out = [];
  let heading = "",
    first = 0;
  for (let i = 0; i <= lines.length; i++) {
    const title = lines[i]?.match(/^#{1,6}\s+(.+)/)?.[1];
    if (title || i === lines.length || i - first >= 20) {
      const text = lines.slice(first, i).join("\n");
      if (text.trim())
        out.push({ first: first + 1, last: i, heading, body: text });
      first = i;
      if (title) heading = title;
    }
  }
  return out;
}
export function terms(goal: string) {
  const words = goal.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [
    ...new Set(
      words.filter(
        (w) =>
          !/^(find|my|the|in|these|notes?|and|save|a|digest|of|for|from|summarize|please|me|create|write|about|show|all|to|an|on|this|make|search|files?|as|markdown|with|into|decisions?)$/.test(
            w,
          ),
      ),
    ),
  ].slice(0, 12);
}
