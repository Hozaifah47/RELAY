import { spawnSync } from "node:child_process";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  realpathSync,
} from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import { cliSandbox, profileReady } from "../src/core/adapters/isolation.ts";
import { discover } from "../src/main/discovery.ts";
import { withOpenCodeProfile } from "../src/core/adapters/opencode-profile.ts";
import { setup } from "./login-cli.mjs";

const store = "opencode.db";
const data = "/tmp/.local/share/opencode";
export const deviceConnections = z.tuple([
  z.object({
    id: z.literal("opencode"),
    connections: z.tuple([
      z.object({
        type: z.literal("credential"),
        id: z.string().startsWith("cred_").min(6),
        method: z.literal("oauth"),
        // OpenCode can keep a credential listed while requiring sign-in.
        status: z.never().optional(),
      }),
    ]),
  }),
]);

function identity(stat) {
  return [stat.dev, stat.ino, stat.size, stat.ctimeNs].join("/");
}

function executable(binary) {
  if (realpathSync(binary) !== binary) return;
  const exe = lstatSync(binary, { bigint: true });
  if (
    exe.isFile() &&
    exe.mode & 0o111n &&
    !(exe.mode & 0o022n) &&
    [0, process.getuid()].includes(Number(exe.uid))
  )
    return identity(exe);
}

function revision(binary, profile, fd) {
  const exe = executable(binary);
  if (!exe || !profileReady(profile)) return;
  const file = join(profile, store);
  const db = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  if (
    !db?.isFile() ||
    db.nlink !== 1n ||
    Number(db.uid) !== process.getuid() ||
    db.mode & 0o077n ||
    db.size === 0n ||
    db.size > 64n * 1024n * 1024n ||
    (fd !== undefined &&
      identity(db) !== identity(fstatSync(fd, { bigint: true }))) ||
    ["-wal", "-journal", "-shm"].some((suffix) =>
      lstatSync(file + suffix, { throwIfNoEntry: false }),
    )
  )
    return;
  return exe + ":" + identity(db);
}

function launch(binary, profile, option) {
  if (!profileReady(profile) || !executable(binary)) return;
  const spec = cliSandbox(binary, "opencode");
  const login = option === "login";
  if (!login && !revision(binary, profile)) return;
  const mounts = login
    ? [
        "--share-net",
        ...["/etc/ssl/certs", "/etc/resolv.conf", "/etc/hosts"].flatMap(
          (file) => ["--ro-bind", file, file],
        ),
        "--bind",
        profile,
        data,
        "--tmpfs",
        data + "/log",
      ]
    : ["--dir", data, "--perms", "0600", "--file", "3", data + "/" + store];
  return {
    ...spec,
    binary,
    profile,
    args: [
      ...spec.args,
      ...mounts,
      "/bin/opencode",
      "auth",
      ...(login
        ? [
            "login",
            "opencode",
            "--method",
            "device",
            "--answer",
            "server=https://opencode.ai/console",
          ]
        : ["list", "--format", "json"]),
      "--standalone",
    ],
  };
}

// Bubblewrap copies the opaque database into tmpfs. Only the CLI interprets it.
function verify({ binary, profile, command, args, env }) {
  const fd = openSync(
    join(profile, store),
    constants.O_RDONLY | constants.O_NOFOLLOW,
  );
  try {
    const before = revision(binary, profile, fd);
    if (!before) return false;
    const result = spawnSync(command, args, {
      env,
      cwd: "/tmp",
      stdio: ["ignore", "pipe", "ignore", fd],
      encoding: "utf8",
      timeout: 30000,
      maxBuffer: 65536,
    });
    return (
      result.status === 0 &&
      deviceConnections.safeParse(JSON.parse(result.stdout)).success &&
      before === revision(binary, profile, fd)
    );
  } catch {
    return false;
  } finally {
    closeSync(fd);
  }
}

function profileRevision(binary, profile) {
  const db = revision(binary, profile);
  if (!db) return;
  const dir = lstatSync(profile, { bigint: true });
  return [dir.dev, dir.ino, db].join(":");
}

// The caller holds the active directory lock. Keep both locks through the
// exchange so a concurrent status check cannot open the outgoing profile.
async function reauthenticate({ binary, target, login, hasPending }) {
  if (hasPending())
    return "A pending login exists. Both profiles were preserved.";
  const original = profileRevision(binary, target);
  if (!original)
    return "Check the dedicated database and its permissions before signing in again.";
  const mv = "/usr/bin/mv";
  const help = spawnSync(mv, ["--help"], {
    env: { LC_ALL: "C" },
    encoding: "utf8",
    timeout: 2000,
  });
  if (
    help.status !== 0 ||
    !["--exchange", "--no-copy"].every((flag) => help.stdout.includes(flag))
  )
    return "Safe replacement requires /usr/bin/mv with --exchange and --no-copy.";

  const fresh = mkdtempSync(target + ".backup.");
  console.log(
    "Keep the private sibling directory " +
      basename(fresh) +
      " secure. It will hold the previous profile on success or the incomplete login on failure.",
  );
  console.log(openCodeSetup.instruction);
  return withOpenCodeProfile(fresh, async () => {
    if (!(await login(binary, fresh, "login")))
      return "Device login did not finish. The current profile is unchanged.";
    const replacement = profileRevision(binary, fresh);
    if (!replacement || !(await login(binary, fresh, "--status")))
      return "Could not verify the new login offline. The current profile is unchanged.";
    if (
      original !== profileRevision(binary, target) ||
      replacement !== profileRevision(binary, fresh) ||
      hasPending()
    )
      return "A profile or executable changed. No switch was attempted.";

    const swap = spawnSync(
      mv,
      ["--exchange", "--no-copy", "-T", "--", fresh, target],
      {
        env: {},
        cwd: "/tmp",
        stdio: "ignore",
        timeout: 5000,
      },
    );
    if (
      swap.status !== 0 ||
      replacement !== profileRevision(binary, target) ||
      original !== profileRevision(binary, fresh)
    )
      return "Cannot confirm the profile switch. Check both private directories before retrying.";
    console.log("Previous profile preserved in " + basename(fresh) + ".");
  });
}

export const openCodeSetup = {
  name: "OpenCode",
  folder: "relay-opencode",
  pendingFile: store,
  preserveFailed: false,
  help: "docs/RELAY-CORE.md",
  instruction:
    "Complete OpenCode Console device login privately. Never share the code. No model task will run.",
  success:
    "Dedicated OpenCode OAuth profile found offline. Renewal is unverified. Account tasks remain disabled.",
  find: () => {
    const cli = discover(undefined, undefined, "opencode");
    return cli?.version === "2.2.7" ? cli.path : undefined;
  },
  launch,
  withProfile: withOpenCodeProfile,
  reauthenticate,
  revision,
  verify,
};

if (import.meta.main) await setup(openCodeSetup);
