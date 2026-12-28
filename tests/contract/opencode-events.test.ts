import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";
import {
  reviewedOpenCodeTurn,
  verifyOpenCodeRenewal,
} from "../../src/core/adapters/opencode-account";
import { sessionSandbox } from "../fixtures/opencode-sandbox";

const outcomes = ["issue", "refuse", "drop", "invalid"] as const;
it.each([...outcomes, ...outcomes.map((mode) => `offline-${mode}` as const)])(
  "compares OpenCode credential events with the simulated issuer (%s)",
  async (mode) => {
    const offline = mode.startsWith("offline-");
    const outcome = mode.replace(/^offline-/, "");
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
      presented: outcome === "issue" ? [true] : [],
      flagged: outcome === "invalid",
      updates: 0,
      ...(offline
        ? { offline: { copy: false, original: false } }
        : { labelUpdates: 1 }),
    });
    expect(() => verifyOpenCodeRenewal(report)).toThrow(/credentials/);
    if (offline) {
      let opened = false;
      const turn = reviewedOpenCodeTurn(
        {
          async renew() {
            return report;
          },
          async open() {
            opened = true;
            throw Error("Unexpected session");
          },
          async exchange() {
            throw Error("Unexpected prompt");
          },
          close() {},
        },
        "https://example.invalid",
        "test-model",
        () => {},
      );
      await expect(turn.open()).rejects.toThrow(/credentials/);
      expect(opened).toBe(false);
    }
  },
  50000,
);
