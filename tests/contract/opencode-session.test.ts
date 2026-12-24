import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { bridgeRuntime } from "../../src/core/adapters/cli-bridge";
import { cliSandbox } from "../../src/core/adapters/isolation";
import { discover } from "../../src/main/discovery";

it("checks OpenCode v2 session permissions against a tool-capable loopback model", () => {
  const installed = discover(undefined, undefined, "opencode");
  const runtime = bridgeRuntime();
  if (!installed || !runtime)
    throw Error("OpenCode and its Linux bridge runtime are required.");
  const { python, lib } = runtime;
  const sandbox = cliSandbox(installed.path, "opencode", true);
  const result = spawnSync(
    sandbox.command,
    [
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
      python,
      "-I",
      "-B",
      "-S",
      "-",
    ],
    {
      cwd: "/tmp",
      env: sandbox.env,
      input: readFileSync("tests/fixtures/opencode-session.py"),
      encoding: "utf8",
      timeout: 30000,
      killSignal: "SIGKILL",
    },
  );
  if (result.error) throw result.error;
  expect(result.status, result.stderr).toBe(0);
  const report: unknown = JSON.parse(result.stdout);
  expect(report).toEqual({
    control: { read: "completed", marker: true, requests: 2 },
    denied: { read: "unavailable", marker: false, requests: 2 },
    single: { read: "unavailable", marker: false, requests: 1 },
    // Characterize the installed retry behavior. A passing check cannot authorize account use.
    busy: { requests: 2 },
  });
  console.log(
    "OpenCode",
    installed.version,
    "offline v2 session results",
    report,
  );
}, 35000);
