import { spawnSync } from "node:child_process";
import {
  closeSync,
  constants,
  existsSync,
  mkdtempSync,
  openSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { withOpenCodeProfile } from "../../src/core/adapters/opencode-profile";
import { sessionSandbox, type RenewalMode } from "../fixtures/opencode-sandbox";

function run(mode: RenewalMode, profile?: string, fd?: number) {
  const sandbox = sessionSandbox(mode, profile);
  expect(sandbox.args).not.toContain("--share-net");
  const result = spawnSync(sandbox.command, sandbox.args, {
    cwd: "/tmp",
    env: sandbox.env,
    stdio: ["ignore", "pipe", "pipe", fd ?? "ignore"],
    encoding: "utf8",
    timeout: 50000,
    killSignal: "SIGKILL",
  });
  if (result.error) throw result.error;
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout) as unknown;
}

it("reproduces competing refreshes from two copies of an expired login", () => {
  expect(run("renew-copies")).toEqual({
    renewals: ["issued", "refused"],
    busy: false,
  });
}, 55000);

it.each(["valid", "expired"] as const)(
  "locks the login and isolates the task copy (%s)",
  async (state) => {
    const valid = state === "valid";
    const profile = mkdtempSync(join(tmpdir(), "relay-oc-renew-"));
    const db = join(profile, "opencode.db");
    try {
      const error = await withOpenCodeProfile(profile, async () => {
        expect(run(valid ? "renew-locked" : "renew-expiring", profile)).toEqual(
          { renewals: ["issued"], busy: true },
        );
        for (const suffix of ["-wal", "-shm", "-journal"])
          expect(existsSync(db + suffix)).toBe(false);
        const before = statSync(db, { bigint: true });
        const fd = openSync(db, constants.O_RDONLY | constants.O_NOFOLLOW);
        try {
          expect(
            run(valid ? "renew-task" : "renew-expired-task", undefined, fd),
          ).toEqual({
            directConnection: false,
            attempts: valid ? 1 : 0,
            forwarded: valid ? 1 : 0,
            outcome: valid ? "succeeded" : "failed",
          });
        } finally {
          closeSync(fd);
        }
        expect(statSync(db, { bigint: true })).toMatchObject({
          ino: before.ino,
          ctimeNs: before.ctimeNs,
          size: before.size,
        });
        return undefined;
      });
      expect(error).toBeUndefined();
    } finally {
      rmSync(profile, { recursive: true, force: true });
    }
  },
  105000,
);
