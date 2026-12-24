import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { bridgeRuntime } from "../../src/core/adapters/cli-bridge";
import { cliSandbox } from "../../src/core/adapters/isolation";
import { discover } from "../../src/main/discovery";

function runSession(mode: "key" | "oauth") {
  const installed = discover(undefined, undefined, "opencode");
  const runtime = bridgeRuntime();
  if (!installed || !runtime)
    throw Error("OpenCode and its Linux bridge runtime are required.");
  if (mode === "oauth") expect(installed.version).toBe("2.2.7");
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
      "--ro-bind",
      resolve("tests/fixtures/opencode-device.py"),
      "/device.py",
      python,
      "-I",
      "-B",
      "-S",
      "-",
      mode,
    ],
    {
      cwd: "/tmp",
      env: sandbox.env,
      input: readFileSync("tests/fixtures/opencode-session.py"),
      encoding: "utf8",
      timeout: 50000,
      killSignal: "SIGKILL",
    },
  );
  if (result.error) throw result.error;
  expect(result.status, result.stderr).toBe(0);
  const report: unknown = JSON.parse(result.stdout);
  console.log("OpenCode", installed.version, mode, JSON.stringify(report));
  return report;
}

const providerCases = {
  unguarded: { attempts: 2, forwarded: 2, outcome: "succeeded" },
  guarded: { attempts: 2, forwarded: 1, outcome: "failed" },
  changed: { attempts: 1, forwarded: 0, outcome: "failed" },
  tool: { attempts: 1, forwarded: 1, outcome: "succeeded" },
  text: { attempts: 1, forwarded: 1, outcome: "succeeded" },
};

it("checks OpenCode v2 session permissions against a tool-capable loopback model", () => {
  const report = runSession("key");
  expect(report).toEqual({
    directConnection: true,
    control: { read: "completed", marker: true, requests: 2 },
    denied: { read: "unavailable", marker: false, requests: 2 },
    single: { read: "unavailable", marker: false, requests: 1 },
    // Characterize the installed retry behavior. A passing check cannot authorize account use.
    busy: { requests: 2 },
    builtIn: {
      methods: {
        opencode: ["env", "key", "oauth/device"],
        "opencode-go": ["env", "key"],
      },
      ...providerCases,
    },
  });
}, 55000);

it("checks delivery after offline OpenCode device OAuth", () => {
  const blocked = { attempts: 1, forwarded: 0, outcome: "failed" };
  expect(runSession("oauth")).toEqual({
    ...providerCases,
    directConnection: false,
    destination: blocked,
    session: blocked,
    model: blocked,
    revoked: blocked,
    redirect: { attempts: 1, forwarded: 1, outcome: "failed" },
  });
}, 55000);
