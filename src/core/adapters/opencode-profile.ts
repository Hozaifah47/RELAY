import { spawnSync } from "node:child_process";
import { closeSync, constants, fstatSync, lstatSync, openSync } from "node:fs";
import { profileReady } from "./isolation.ts";

function sameDirectory(fd: number, profile: string) {
  const held = fstatSync(fd, { bigint: true });
  const entry = lstatSync(profile, { bigint: true });
  return held.dev === entry.dev && held.ino === entry.ino;
}

// flock on an inherited descriptor locks the same open file description.
// Keep our descriptor through verification and any pending-directory rename.
export async function withOpenCodeProfile(
  profile: string,
  run: () => Promise<string | undefined>,
) {
  const unavailable =
    "Cannot lock the private OpenCode profile. Check permissions and /usr/bin/flock.";
  if (!profileReady(profile)) return unavailable;
  const fd = openSync(
    profile,
    constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW,
  );
  try {
    const lock = spawnSync("/usr/bin/flock", ["-n", "-E", "75", "3"], {
      env: {},
      stdio: ["ignore", "ignore", "ignore", fd],
      timeout: 2000,
    });
    if (lock.status === 75)
      return "OpenCode profile busy. Retry when the other operation finishes.";
    if (
      lock.status !== 0 ||
      !profileReady(profile) ||
      !sameDirectory(fd, profile)
    )
      return unavailable;
    return await run();
  } finally {
    closeSync(fd);
  }
}
