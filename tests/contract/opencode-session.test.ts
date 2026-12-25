import { expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { sessionSandbox, type SessionMode } from "../fixtures/opencode-sandbox";

function runSession(mode: Exclude<SessionMode, "team">) {
  const sandbox = sessionSandbox(mode);
  const { installed } = sandbox;
  const result = spawnSync(sandbox.command, sandbox.args, {
    cwd: "/tmp",
    env: sandbox.env,
    encoding: "utf8",
    timeout: 50000,
    killSignal: "SIGKILL",
  });
  if (result.error) throw result.error;
  expect(result.stderr).toBe("");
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

it("uses a renewed device credential for one offline delivery", () => {
  expect(runSession("refresh")).toEqual({
    directConnection: false,
    attempts: 1,
    forwarded: 1,
    outcome: "succeeded",
  });
}, 55000);

it("sends nothing when the private Console refuses renewal", () => {
  expect(runSession("expired")).toEqual({
    directConnection: false,
    attempts: 0,
    forwarded: 0,
    outcome: "failed",
  });
}, 55000);

it.each(["rotated", "stale", "checkpointed"] as const)(
  "checks OAuth restart after renewal (%s)",
  (mode) => {
    const saved = mode !== "stale";
    expect(runSession(mode)).toEqual({
      directConnection: false,
      attempts: saved ? 1 : 0,
      forwarded: saved ? 1 : 0,
      outcome: saved ? "succeeded" : "failed",
      credential: saved ? "replacement" : "retired",
    });
  },
  55000,
);

it("withholds the prompt when interrupted renewal leaves the session unready", () => {
  expect(runSession("interrupted")).toEqual({
    directConnection: false,
    attempts: 0,
    forwarded: 0,
    outcome: "agent-unavailable",
  });
}, 55000);
