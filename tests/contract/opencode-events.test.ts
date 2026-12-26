import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";
import { verifyOpenCodeRenewal } from "../../src/core/adapters/opencode-account";
import { sessionSandbox } from "../fixtures/opencode-sandbox";

it.each(["issue", "refuse", "drop", "invalid"] as const)(
  "compares OpenCode credential events with the simulated issuer (%s)",
  (mode) => {
    const spec = sessionSandbox(`events-${mode}`);
    expect(spec.args).not.toContain("--share-net");
    const result = spawnSync(spec.command, spec.args, {
      cwd: "/tmp",
      env: spec.env,
      encoding: "utf8",
      timeout: 45000,
      killSignal: "SIGKILL",
    });
    if (result.error) throw result.error;
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    const report: unknown = JSON.parse(result.stdout);
    expect(report).toEqual({
      attempts: 1,
      presented: mode === "issue" ? [true] : [],
      flagged: mode === "invalid",
      updates: 0,
      labelUpdates: 1,
    });
    expect(() => verifyOpenCodeRenewal(report)).toThrow(/credentials/);
  },
  50000,
);
