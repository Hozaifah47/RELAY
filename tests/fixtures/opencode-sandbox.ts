import { resolve } from "node:path";
import { bridgeRuntime } from "../../src/core/adapters/cli-bridge";
import { cliSandbox } from "../../src/core/adapters/isolation";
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
export function sessionSandbox(mode: SessionMode) {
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
      python,
      "-I",
      "-B",
      "-S",
      "/session.py",
      mode,
    ],
  };
}
