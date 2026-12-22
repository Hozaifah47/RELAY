import { spawnSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { profileReady } from "../src/core/adapters/isolation.ts";

export async function setup({
  name,
  folder,
  find,
  launch,
  help,
  instruction,
  verify,
}) {
  function login(binary, profile, option) {
    const spec = launch(binary, profile, option);
    if (!spec) return false;
    const statusOnly = option === "--status";
    if (statusOnly && verify) return verify(spec);
    return (
      spawnSync(spec.command, spec.args, {
        cwd: profile,
        env: spec.env,
        stdio: statusOnly ? "ignore" : "inherit",
        timeout: statusOnly ? 15000 : undefined,
      }).status === 0
    );
  }

  async function run(args) {
    const statusOnly = args.length === 1 && args[0] === "--status";
    if (args.length && !statusOnly)
      return "Usage: npm run login:" + name.toLowerCase() + " [-- --status]";
    if (
      !statusOnly &&
      ![process.stdin, process.stdout, process.stderr].every(
        (stream) => stream.isTTY,
      )
    )
      return "Open an interactive terminal to sign in.";
    process.umask(0o077);
    const home = homedir();
    const parent = join(home, ".local/share");
    const target = join(parent, folder);
    const exists = () =>
      lstatSync(target, { throwIfNoEntry: false }) !== undefined;
    const present = exists();
    if (present && !profileReady(target))
      return "The existing profile must be a private directory you own without symlinks.";
    if (!present && statusOnly) return "No dedicated profile found.";
    const binary = find(home);
    if (!binary) return "No supported " + name + " CLI found.";
    if (present) {
      if (!(await login(binary, target, "--status")))
        return (
          "Cannot verify the existing profile. See " +
          help +
          " before signing in again."
        );
      return;
    }

    for (const dir of [join(home, ".local"), parent]) {
      if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir);
      if (realpathSync(dir) !== dir)
        return "The profile path must be free of symlinks.";
    }
    const fresh = mkdtempSync(join(parent, folder + ".setup-"));
    let installed = false;
    try {
      console.log(instruction);
      if (
        !(await login(binary, fresh, "login")) ||
        !(await login(binary, fresh, "--status"))
      )
        return "Could not verify sign-in in a second isolated session.";
      if (exists())
        return "Another profile appeared. Existing profile preserved.";
      renameSync(fresh, target);
      installed = true;
    } finally {
      if (!installed) rmSync(fresh, { recursive: true, force: true });
    }
  }

  try {
    const error = await run(process.argv.slice(2));
    if (error) {
      console.error(error);
      process.exitCode = 1;
    } else console.log("Isolated " + name + " sign-in verified.");
  } catch {
    console.error(
      "Cannot prepare the isolated profile. Check Bubblewrap and directory permissions.",
    );
    process.exitCode = 1;
  }
}
