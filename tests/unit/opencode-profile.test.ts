import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { withOpenCodeProfile } from "../../src/core/adapters/opencode-profile";

let profile: string;
beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), "relay-profile-lock-"));
});
afterEach(() => rmSync(profile, { recursive: true, force: true }));

it("refuses concurrent use, allows a different profile and releases on failure", async () => {
  const other = mkdtempSync(join(profile, "other-"));
  const contender = vi.fn(async () => undefined);
  await expect(
    withOpenCodeProfile(profile, async () => {
      expect(await withOpenCodeProfile(profile, contender)).toContain("busy");
      expect(contender).not.toHaveBeenCalled();
      expect(await withOpenCodeProfile(other, contender)).toBeUndefined();
      throw new Error("cancelled");
    }),
  ).rejects.toThrow("cancelled");
  expect(await withOpenCodeProfile(profile, contender)).toBeUndefined();
  expect(contender).toHaveBeenCalledTimes(2);
});

it("releases the directory when a lock owner dies without cleanup", async () => {
  const owner = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import { withOpenCodeProfile } from "./src/core/adapters/opencode-profile.ts";' +
        'await withOpenCodeProfile(process.argv[1], async () => process.kill(process.pid, "SIGKILL"));',
      profile,
    ],
    { timeout: 5000, env: {}, stdio: "ignore" },
  );
  expect(owner.error).toBeUndefined();
  expect(owner.signal).toBe("SIGKILL");
  expect(
    await withOpenCodeProfile(profile, async () => undefined),
  ).toBeUndefined();
  expect(readdirSync(profile)).toEqual([]);
});

it("never runs the operation for a symlink or group-readable directory", async () => {
  const run = vi.fn(async () => undefined);
  const alias = join(profile, "link");
  symlinkSync(profile, alias);
  expect(await withOpenCodeProfile(alias, run)).toContain("Cannot lock");
  chmodSync(profile, 0o750);
  expect(await withOpenCodeProfile(profile, run)).toContain("Cannot lock");
  expect(run).not.toHaveBeenCalled();
});
