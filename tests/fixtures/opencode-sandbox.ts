import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { bridgeRuntime } from "../../src/core/adapters/cli-bridge";
import { cliSandbox, stopGroup } from "../../src/core/adapters/isolation";
import { discover } from "../../src/main/discovery";

export type SessionMode =
  | "key"
  | "oauth"
  | "team"
  | "refresh"
  | "expired"
  | "rotated"
  | "checkpointed"
  | "stale"
  | "interrupted";
export type RenewalMode =
  | "renew-copies"
  | "renew-locked"
  | "renew-expiring"
  | "renew-task"
  | "renew-expired-task";
export type RouteMode =
  "issue" | "refuse" | "drop" | "rotate-drop" | "route-task";
type EventMode =
  `events-${"" | "offline-"}${"issue" | "refuse" | "drop" | "invalid"}`;
type Mode = SessionMode | RenewalMode | RouteMode | EventMode;

function renewalMounts(mode: Mode, profile?: string) {
  const data = "/tmp/.local/share/opencode";
  if (
    mode === "issue" ||
    mode === "refuse" ||
    mode === "drop" ||
    mode === "rotate-drop"
  ) {
    if (!profile) throw Error("Missing disposable profile");
    return ["--bind", profile, data];
  }
  if (mode === "renew-locked" || mode === "renew-expiring") {
    if (!profile) throw Error("Missing disposable profile");
    return [
      "--bind",
      profile,
      data,
      "--ro-bind",
      "/usr/bin/flock",
      "/bin/flock",
    ];
  }
  if (
    mode === "renew-task" ||
    mode === "renew-expired-task" ||
    mode === "route-task" ||
    mode === "team"
  )
    return [
      "--dir",
      data,
      "--perms",
      "0600",
      "--file",
      "3",
      data + "/opencode.db",
    ];
  return [];
}

export function sessionSandbox(mode: Mode, profile?: string) {
  const installed = discover(undefined, undefined, "opencode");
  const runtime = bridgeRuntime();
  if (!installed || !runtime)
    throw Error("OpenCode and its Linux bridge runtime are required.");
  if (mode !== "key" && installed.version !== "2.2.7")
    throw Error("Expected OpenCode 2.2.7");
  const { python, lib } = runtime;
  const sandbox = cliSandbox(installed.path, "opencode", true);
  return {
    ...sandbox,
    installed,
    args: [
      ...sandbox.args,
      ...renewalMounts(mode, profile),
      ...[
        "libz.so.1",
        "libexpat.so.1",
        "libssl.so.3",
        "libcrypto.so.3",
      ].flatMap((name) => [
        "--ro-bind",
        "/usr/lib/x86_64-linux-gnu/" + name,
        "/lib/x86_64-linux-gnu/" + name,
      ]),
      "--ro-bind",
      python,
      python,
      "--ro-bind",
      lib,
      lib,
      "--ro-bind",
      resolve("tests/fixtures/opencode-device.py"),
      "/device.py",
      "--ro-bind",
      resolve("tests/fixtures/opencode-session.py"),
      "/session.py",
      "--ro-bind",
      resolve("tests/fixtures/opencode-events.py"),
      "/events.py",
      "--ro-bind",
      resolve("tests/fixtures/opencode-renewal.py"),
      "/renewal.py",
      python,
      "-I",
      "-B",
      "-S",
      "/session.py",
      mode,
    ],
  };
}

export function launchSession(
  sandbox: ReturnType<typeof sessionSandbox>,
  delivered?: () => void,
  database?: number,
) {
  const child = spawn(sandbox.command, sandbox.args, {
    cwd: "/tmp",
    env: sandbox.env,
    detached: true,
    stdio: ["pipe", "pipe", "pipe", database ?? "ignore"],
    timeout: 25000,
    killSignal: "SIGKILL",
  });
  const done = new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });

  const { stdin, stdout, stderr } = child;
  if (!stdin || !stdout || !stderr) {
    stopGroup(child);
    throw Error("Missing test session pipes");
  }
  stdin.on("error", () => stopGroup(child));
  let diagnostics = "";
  stderr.setEncoding("utf8").on("data", (chunk: string) => {
    diagnostics += chunk;
  });
  const output = createInterface({ input: stdout });
  output.on("line", (line) => {
    if (line === "delivered") delivered?.();
  });
  const lines = output[Symbol.asyncIterator]();
  async function read(): Promise<unknown> {
    const line = await lines.next();
    if (line.done) throw Error("Session ended early. " + diagnostics);
    return JSON.parse(line.value);
  }
  return { child, stdin, done, lines, read, diagnostics: () => diagnostics };
}
