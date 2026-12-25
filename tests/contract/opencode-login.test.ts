import { expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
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

it("activates a private OpenCode device login and reopens it without network or host credentials", async () => {
  const cli = discover(undefined, undefined, "opencode");
  if (!cli) throw Error("OpenCode required");
  const cache = resolve(".cache");
  mkdirSync(cache, { recursive: true });
  const home = mkdtempSync(join(cache, "relay-device-"));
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
  try {
    mkdirSync(bin, { recursive: true });
    mkdirSync(join(root, "bin"), { recursive: true });
    const exe = join(root, "bin/opencode.exe");
    copyFileSync(cli.path, exe);
    symlinkSync(exe, join(bin, "opencode"));
    const pkg = join(root, "package.json");
    const version = (v: string) =>
      writeFileSync(pkg, JSON.stringify({ name: "@opencode/cli", version: v }));
    version(cli.version);
    expect(check().stderr).toContain("interactive terminal");
    expect(check("--status").stderr).toContain("No dedicated profile");
    expect(check("--online").stderr).toContain("Usage");
    expect(existsSync(active)).toBe(false);
    const login = spawnSync(
      "/usr/bin/script",
      ["-qec", "node tests/fixtures/opencode-login.mjs", "/dev/null"],
      {
        env,
        encoding: "utf8",
        timeout: 60000,
      },
    );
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
    expect(status.stdout).toContain("Account tasks remain disabled");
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
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 130000);
