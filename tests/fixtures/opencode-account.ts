import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, constants, openSync } from "node:fs";
import { join } from "node:path";
import { expect } from "vitest";
import {
  launchSession,
  sessionSandbox,
  type RouteMode,
} from "./opencode-sandbox";

export function renew(
  mode: Exclude<RouteMode, "route-task">,
  profile: string,
  synthetic?: string,
) {
  const box = sessionSandbox(mode, profile);
  expect(box.args).not.toContain("--share-net");
  const result = spawnSync(box.command, box.args, {
    cwd: "/tmp",
    env: box.env,
    input: (synthetic ?? "") + "\n",
    timeout: 40000,
    encoding: "utf8",
    killSignal: "SIGKILL",
  });
  if (result.error) throw result.error;
  if (
    synthetic &&
    (result.stdout.includes(synthetic) || result.stderr.includes(synthetic))
  )
    throw Error("Renewal exposed a credential");
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toBe("");
  const report = JSON.parse(result.stdout);
  expect(report.status).toBe(0);
  if (synthetic)
    expect(report.evidence.issued).toBe(
      createHash("sha256").update(synthetic).digest("hex"),
    );
  return report.evidence;
}

export function launchTask(
  profile: string,
  box: ReturnType<typeof sessionSandbox>,
  delivered?: () => void,
) {
  expect(box.args).not.toContain("--share-net");
  expect(box.args).not.toContain(profile);
  const fd = openSync(
    join(profile, "opencode.db"),
    constants.O_RDONLY | constants.O_NOFOLLOW,
  );
  try {
    return launchSession(box, delivered, fd);
  } finally {
    closeSync(fd);
  }
}
