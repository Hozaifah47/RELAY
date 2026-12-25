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
  revision,
  reauthenticate,
  withProfile = (_profile, run) => run(),
  pendingFile = "auth.json",
  onlineHelp,
  preserveFailed = true,
  success = "Isolated " + name + " sign-in verified.",
}) {
  function login(binary, profile, option) {
    const spec = launch(binary, profile, option);
    if (!spec) return false;
    const statusOnly = option !== "login";
    if (statusOnly && verify) return verify(spec, option === "--online");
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
    const online = onlineHelp && args.at(-1) === "--online";
    if (online) args = args.slice(0, -1);
    const check = online ? "--online" : "--status";
    const statusOnly = args.length === 1 && args[0] === "--status";
    const resume = revision && args.length === 1 && args[0] === "--resume";
    const replace =
      reauthenticate && !online && args.length === 1 && args[0] === "--reauth";
    if (args.length && !statusOnly && !resume && !replace)
      return (
        "Usage: npm run login:" +
        name.toLowerCase() +
        (revision
          ? " [-- [--status|--resume" +
            (reauthenticate ? "|--reauth" : "") +
            "]" +
            (onlineHelp ? " [--online]" : "") +
            "]"
          : " [-- --status]")
      );
    if (
      !statusOnly &&
      !resume &&
      ![process.stdin, process.stdout, process.stderr].every(
        (stream) => stream.isTTY,
      )
    )
      return "Open an interactive terminal to sign in.";
    process.umask(0o077);
    const home = homedir();
    const parent = join(home, ".local/share");
    const target = join(parent, folder);
    const pending = target + ".pending";
    const exists = (path = target) =>
      lstatSync(path, { throwIfNoEntry: false }) !== undefined;
    const present = exists();
    if (present && !profileReady(target))
      return "The existing profile must be a private directory you own without symlinks.";
    const retry =
      "The private login is inactive. Retry verification with npm run login:" +
      name.toLowerCase() +
      " -- --resume." +
      (onlineHelp ? " " + onlineHelp : "");
    if (resume && present)
      return "A dedicated profile already exists. Both profiles were left unchanged.";
    if (resume && !exists(pending)) return "No pending profile found.";
    if (revision && !resume && !present && exists(pending)) return retry;
    if (!present && (statusOnly || replace))
      return "No dedicated profile found.";
    const binary = find(home);
    if (!binary) return "No supported " + name + " CLI found.";
    if (present)
      return withProfile(target, async () => {
        if (replace)
          return reauthenticate({
            binary,
            target,
            login,
            hasPending: () => exists(pending),
          });
        if (!(await login(binary, target, check)))
          return (
            "Cannot verify the existing profile. See " +
            help +
            " before signing in again."
          );
      });

    for (const dir of [join(home, ".local"), parent]) {
      if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir);
      if (realpathSync(dir) !== dir)
        return "The profile path must be free of symlinks.";
    }
    async function activate() {
      const before = revision(binary, pending);
      if (!before)
        return (
          "Check the pending login file and its private directory permissions. " +
          retry
        );
      if (!(await login(binary, pending, check))) return retry;
      if (before !== revision(binary, pending))
        return "The login or executable changed. " + retry;
      if (exists())
        return "Another profile appeared. Both profiles were preserved.";
      renameSync(pending, target);
    }
    if (resume) return withProfile(pending, activate);
    const fresh = mkdtempSync(join(parent, folder + ".setup-"));
    let keep = false;
    try {
      console.log(instruction);
      const signedIn = await login(binary, fresh, "login");
      if (
        revision &&
        (signedIn || preserveFailed) &&
        exists(join(fresh, pendingFile))
      ) {
        keep = true;
        if (exists(pending) || exists())
          return "Another login appeared. Existing profiles were preserved.";
        renameSync(fresh, pending);
        if (!signedIn) return "Device login did not finish. " + retry;
        return await withProfile(pending, activate);
      }
      if (!signedIn || revision || !(await login(binary, fresh, "--status")))
        return "Could not verify sign-in in a second isolated session.";
      if (exists())
        return "Another profile appeared. Existing profile preserved.";
      renameSync(fresh, target);
      keep = true;
    } finally {
      if (!keep) rmSync(fresh, { recursive: true, force: true });
    }
  }

  try {
    const error = await run(process.argv.slice(2));
    if (error) {
      console.error(error);
      process.exitCode = 1;
    } else console.log(success);
  } catch {
    console.error(
      "Cannot prepare the isolated profile. Check Bubblewrap and directory permissions.",
    );
    process.exitCode = 1;
  }
}
