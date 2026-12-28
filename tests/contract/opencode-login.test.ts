import { expect, it, onTestFinished } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { discover } from "../../src/main/discovery";
import { withOpenCodeProfile } from "../../src/core/adapters/opencode-profile";
import { sessionSandbox } from "../fixtures/opencode-sandbox";

function loginHarness() {
  const cli = discover(undefined, undefined, "opencode");
  if (!cli) throw Error("OpenCode required");
  const cache = resolve(".cache");
  mkdirSync(cache, { recursive: true });
  const home = mkdtempSync(join(cache, "relay-device-"));
  onTestFinished(() => rmSync(home, { recursive: true, force: true }));
  const root = join(home, ".local/lib/node_modules/@opencode/cli");
  const bin = join(home, ".local/bin");
  const active = join(home, ".local/share/relay-opencode");
  const pending = active + ".pending";
  const db = join(active, "opencode.db");
  const env = {
    HOME: home,
    PATH: dirname(process.execPath) + ":" + bin + ":/usr/bin:/bin",
    OPENCODE_API_KEY: "unrelated-host-key",
  };
  const check = (...args: string[]) =>
    spawnSync(process.execPath, ["scripts/login-opencode.mjs", ...args], {
      env,
      timeout: 35000,
      encoding: "utf8",
    });
  async function checkBusy(profile: string, option: string) {
    const error = await withOpenCodeProfile(profile, async () => {
      const blocked = check(option);
      expect(blocked.status).toBe(1);
      expect(blocked.stderr).toContain("OpenCode profile busy");
      return undefined;
    });
    expect(error).toBeUndefined();
  }
  const interactive = (reauth = false, fault = "") =>
    spawnSync(
      "/usr/bin/script",
      [
        "-qec",
        "node tests/fixtures/opencode-login.mjs" + (reauth ? " --reauth" : ""),
        "/dev/null",
      ],
      { env: { ...env, TEST_FAULT: fault }, encoding: "utf8", timeout: 60000 },
    );
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(root, "bin"), { recursive: true });
  const exe = join(root, "bin/opencode.exe");
  copyFileSync(cli.path, exe);
  symlinkSync(exe, join(bin, "opencode"));
  const pkg = join(root, "package.json");
  const version = (v: string) =>
    writeFileSync(pkg, JSON.stringify({ name: "@opencode/cli", version: v }));
  version(cli.version);
  return { cli, version, check, checkBusy, active, db, pending, interactive };
}

it("activates a private OpenCode device login and reopens it without network or host credentials", async () => {
  const { cli, version, check, checkBusy, active, db, pending, interactive } =
    loginHarness();
  expect(check().stderr).toContain("interactive terminal");
  expect(check("--status").stderr).toContain("No dedicated profile");
  expect(check("--online").stderr).toContain("Usage");
  expect(existsSync(active)).toBe(false);
  const login = interactive();
  if (login.status !== 0 && existsSync(pending)) {
    const file = join(pending, "opencode.db");
    const info = statSync(file, { throwIfNoEntry: false });
    const sidecars = ["-wal", "-journal", "-shm"].filter((suffix) =>
      existsSync(file + suffix),
    );
    throw Error(
      "Pending test profile " +
        JSON.stringify({
          privateDir: !(statSync(pending).mode & 0o077),
          privateFile: info && !(info.mode & 0o077),
          links: info?.nlink,
          size: info?.size,
          sidecars,
        }) +
        "\n" +
        login.stdout +
        login.stderr,
    );
  }
  expect(login.status, login.stdout + login.stderr).toBe(0);
  expect(login.stdout).toContain("OAuth profile found offline");
  expect(statSync(active).mode & 0o077).toBe(0);
  const before = statSync(db, { bigint: true });
  expect(before.mode & 0o077n).toBe(0n);
  await checkBusy(active, "--status");
  const status = check("--status");
  expect(status.status, status.stderr).toBe(0);
  expect(status.stdout).toContain(
    "Renewal is unverified. Account tasks remain disabled.",
  );
  expect(status.stdout + status.stderr).not.toMatch(
    /Offline Test|TEST-ONLY|cred_|unrelated-host-key/,
  );
  expect(statSync(db, { bigint: true }).ctimeNs).toBe(before.ctimeNs);
  version("9.9.9");
  expect(check("--status").status).toBe(1);
  version(cli.version);
  chmodSync(db, 0o644);
  expect(check("--status").status).toBe(1);
  chmodSync(db, 0o600);
  linkSync(db, db + ".copy");
  expect(check("--status").status).toBe(1);
  unlinkSync(db + ".copy");
  writeFileSync(db + "-wal", "pending", { mode: 0o600 });
  expect(check("--status").status).toBe(1);
  unlinkSync(db + "-wal");
  renameSync(active, pending);
  symlinkSync(pending, active);
  expect(check("--status").status).toBe(1);
  expect(check("--resume").status).toBe(1);
  unlinkSync(active);
  expect(check("--status").stderr).toContain("--resume");
  await checkBusy(pending, "--resume");
  expect(existsSync(active)).toBe(false);
  expect(check("--resume").status).toBe(0);
  expect(statSync(db, { bigint: true }).ino).toBe(before.ino);
  expect(check("--resume").status).toBe(1);
}, 130000);

it("replaces a retired login after a lost renewal response without reusing the old profile", async () => {
  const { check, active, db, pending, interactive } = loginHarness();
  expect(check("--reauth").stderr).toContain("interactive terminal");
  expect(check("--status", "--reauth").stderr).toContain("Usage");
  expect(interactive(true).stdout).toContain("No dedicated profile");
  mkdirSync(active, { recursive: true, mode: 0o700 });
  const sandbox = sessionSandbox("rotate-drop", active);
  expect(sandbox.args).not.toContain("--share-net");
  const lost = spawnSync(sandbox.command, sandbox.args, {
    cwd: "/tmp",
    env: sandbox.env,
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
    timeout: 50000,
    killSignal: "SIGKILL",
  });
  expect(lost.status, lost.stderr).toBe(0);
  expect(Object.keys(JSON.parse(lost.stdout).evidence).sort()).toEqual([
    "expiresAt",
    "issued",
  ]);
  chmodSync(db, 0o600);
  writeFileSync(join(active, "old-history"), "local only");
  const oldDir = statSync(active).ino;
  const oldDb = statSync(db, { bigint: true });
  const backups = () =>
    readdirSync(dirname(active)).filter((name) =>
      name.startsWith("relay-opencode.backup."),
    );
  await withOpenCodeProfile(active, async () => {
    expect(interactive(true).stdout).toContain("OpenCode profile busy");
    return undefined;
  });
  mkdirSync(pending, { mode: 0o700 });
  expect(interactive(true).stdout).toContain("pending login");
  rmSync(pending, { recursive: true });
  expect(backups()).toEqual([]);
  for (const fault of ["needs_auth", "pending"]) {
    const refused = interactive(true, fault);
    expect(refused.status, refused.stdout).toBe(1);
    expect(refused.stdout).toContain(
      fault === "needs_auth" ? "Could not verify" : "No switch",
    );
    expect(refused.stdout + refused.stderr).not.toMatch(
      /private provider message|example\.invalid|cred_private/,
    );
    expect(statSync(active).ino).toBe(oldDir);
    expect(statSync(db, { bigint: true }).ctimeNs).toBe(oldDb.ctimeNs);
  }
  rmSync(pending, { recursive: true });
  const prior = backups();
  const result = interactive(true);
  expect(result.status, result.stdout + result.stderr).toBe(0);
  expect(result.stdout).toContain("Account tasks remain disabled");
  expect(result.stdout + result.stderr).not.toMatch(
    /Offline Test|TEST-ONLY|cred_|unrelated-host-key/,
  );
  const added = backups().filter((name) => !prior.includes(name));
  expect(added).toHaveLength(1);
  const backup = join(dirname(active), added[0]!);
  expect(statSync(backup).ino).toBe(oldDir);
  expect(statSync(join(backup, "opencode.db"), { bigint: true })).toMatchObject(
    { ino: oldDb.ino, ctimeNs: oldDb.ctimeNs },
  );
  expect(existsSync(join(backup, "old-history"))).toBe(true);
  expect(existsSync(join(active, "old-history"))).toBe(false);
  expect(statSync(db, { bigint: true }).ino).not.toBe(oldDb.ino);
  expect(check("--status").status).toBe(0);
}, 180000);
