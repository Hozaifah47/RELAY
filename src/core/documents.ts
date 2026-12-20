import { open, realpath } from "node:fs/promises";
import { constants } from "node:fs";
import { basename, extname } from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { selectedFile, scripts, type ScriptName } from "../shared/tools";
import { sensitive, skip } from "./files";
import { structured } from "./memory/graph-index";

export async function readSelection(path: string, signal: AbortSignal) {
  const name = basename(path),
    ext = extname(name).toLowerCase();
  if (
    ![".txt", ".md", ".csv", ".png"].includes(ext) ||
    skip.test(name) ||
    sensitive.test(name) ||
    /[\u202a-\u202e\u2066-\u2069]/.test(name) ||
    (await realpath(path)) !== path
  )
    throw Error(
      "Choose a regular Markdown, text, CSV or PNG file without links.",
    );
  signal.throwIfAborted();
  const fd = await open(
    path,
    constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW,
  );
  try {
    const stat = await fd.stat();
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      stat.size > (ext === ".png" ? 2097152 : 1048576) ||
      (await realpath("/proc/self/fd/" + fd.fd)) !== path
    )
      throw Error(
        "Choose a single file up to 1 MiB for text or 2 MiB for PNG.",
      );
    const buffer = Buffer.alloc(stat.size + 1);
    const { bytesRead } = await fd.read(buffer, 0, buffer.length, 0);
    signal.throwIfAborted();
    if (bytesRead !== stat.size || (await fd.stat()).ctimeMs !== stat.ctimeMs)
      throw Error("File changed during review.");
    const bytes = buffer.subarray(0, bytesRead);
    const revision = createHash("sha256").update(bytes).digest("hex");
    const meta = { name, revision, stamp: Date.now(), bytes: bytesRead };
    if (ext === ".png") {
      if (
        bytes.length < 45 ||
        bytes.subarray(0, 16).toString("hex") !==
          "89504e470d0a1a0a0000000d49484452" ||
        bytes.subarray(-12).toString("hex") !== "0000000049454e44ae426082" ||
        bytes.includes("acTL")
      )
        throw Error("Choose a still PNG screenshot.");
      const width = bytes.readUInt32BE(16),
        height = bytes.readUInt32BE(20);
      if (
        !width ||
        !height ||
        width * height > 9000000 ||
        width > 8192 ||
        height > 8192
      )
        throw Error("Choose a smaller screenshot.");
      return {
        file: selectedFile.parse({
          ...meta,
          width,
          height,
          truncated: false,
          png: bytes.toString("base64"),
        }),
      };
    }
    const body = bytes.toString("utf8");
    if (
      /[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd]|\r(?!\n)/.test(body) ||
      sensitive.test(body) ||
      structured(name, body)
    )
      throw Error(
        "Blocked binary, sensitive or scoped document. Use Memory for ObjectGraph files.",
      );
    return {
      body,
      file: selectedFile.parse({
        ...meta,
        truncated: body.length > 8000,
        text: body.slice(0, 8000),
      }),
    };
  } finally {
    await fd.close();
  }
}

// Only fixed, read-only programs receive a byte stream. Never interpolate file contents.
export async function runReviewed(
  script: ScriptName,
  body: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const input = body.replaceAll("\r\n", "\n");
  const lines = input ? input.replace(/\n$/, "").split("\n") : [];
  const expected =
    script === "totals"
      ? [lines.length, (input.match(/[^ \t\n]+/g) ?? []).length].join(" ")
      : String(lines.filter((line) => /^[ \t]*$/.test(line)).length);
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile(
      "/usr/bin/mawk",
      [scripts[script]],
      {
        shell: false,
        env: { LC_ALL: "C" },
        cwd: "/",
        signal,
        timeout: 3000,
        maxBuffer: 1024,
        encoding: "utf8",
      },
      (err, out, stderr) =>
        err || stderr
          ? reject(Error("Script stopped or unavailable."))
          : resolve(out.trim()),
    );
    child.stdin?.on("error", () => reject(Error("Script input failed.")));
    child.stdin?.end(input);
  });
  signal.throwIfAborted();
  if (output !== expected)
    throw Error("Script output failed the independent count.");
  return script === "totals"
    ? lines.length +
        (lines.length === 1 ? " line · " : " lines · ") +
        output.split(" ")[1] +
        (output.endsWith(" 1") ? " word" : " words")
    : output + (output === "1" ? " blank line" : " blank lines");
}
