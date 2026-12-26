import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { discover } from "../../src/main/discovery";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, chmodSync, symlinkSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { accountRuntime, accountProfile } from "../fixtures/account-runtime";
import { codexAccounts } from "../../src/core/adapters/codex-account";
import { codexAccountRevision } from "../../src/core/adapters/isolation";
import { Relay } from "../../src/core/relay";
import { Delegation } from "../../src/core/delegation";
import type { Installation } from "../../src/shared/connections";
async function drain(events: AsyncIterable<unknown>) {
  for await (const _ of events) void _;
}
let home: string, installation: Installation;
const provider = "Codex-Account",
  signal = new AbortController().signal;
const request = {
  preferred: { provider, id: "reviewed" },
  role: "auto" as const,
  project: null,
  goal: "approved text",
};
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "relay-codex-contract-"));
  installation = accountRuntime(home);
});
afterEach(() => rmSync(home, { force: true, recursive: true }));
it("requires a supported installation and matching App Server version", async () => {
  accountProfile(home, "legacy");
  const [previous] = codexAccounts(home, {
    ...installation,
    version: "0.179.0",
  });
  expect((await previous.discover(signal)).status).toBe("ready");
  const [mismatch] = codexAccounts(home, installation);
  expect(mismatch.initial.status).toBe("unchecked");
  expect((await mismatch.discover(signal)).status).toBe("unavailable");
  const [unknown] = codexAccounts(home, {
    ...installation,
    version: "0.181.0",
  });
  expect(unknown.initial.status).toBe("unavailable");
  expect((await unknown.discover(signal)).models).toEqual([]);
  const login = spawnSync(
    process.execPath,
    ["scripts/login-codex.mjs", "--status"],
    {
      env: { HOME: home, PATH: join(home, ".local/bin") + ":/usr/bin:/bin" },
      timeout: 6000,
      encoding: "utf8",
    },
  );
  expect(login.status).toBe(1);
  expect(login.stderr).toContain("Cannot verify App Server startup");
});
it("checks an empty JSON login through the installed offline App Server", () => {
  const cli = discover();
  if (!cli) throw Error("Missing Codex");
  copyFileSync(cli.path, installation.path);
  accountProfile(home, "{}");
  const check = spawnSync(
    process.execPath,
    ["scripts/login-codex.mjs", "--status"],
    {
      cwd: process.cwd(),
      env: { HOME: home, PATH: join(home, ".local/bin") + ":/usr/bin:/bin" },
      encoding: "utf8",
      timeout: 17000,
    },
  );
  expect(check.status).toBe(1);
  expect(check.stderr).toContain("Cannot verify the existing profile");
  expect(check.stdout).not.toContain("sign-in verified");
}, 20000);
it("verifies device login and reuses the private profile without reading a host account", () => {
  expect(codexAccounts(home, installation)).toEqual([]);
  const run = () =>
    execFileSync(
      "/usr/bin/script",
      ["-qec", "node scripts/login-codex.mjs", "/dev/null"],
      {
        env: {
          HOME: home,
          PATH:
            dirname(process.execPath) +
            ":" +
            join(home, ".local/bin") +
            ":/usr/bin:/bin",
        },
        timeout: 6000,
        encoding: "utf8",
      },
    );
  expect(run()).toContain("sign-in verified");
  const auth = join(home, ".local/share/relay-codex/auth.json");
  const inode = statSync(auth).ino;
  expect(run()).toContain("sign-in verified");
  expect(statSync(auth).ino).toBe(inode);
});
it("preserves a pending login across verification failure and activates it only after a safe retry", () => {
  const env = {
    HOME: home,
    PATH:
      dirname(process.execPath) +
      ":" +
      join(home, ".local/bin") +
      ":/usr/bin:/bin",
  };
  const script = "scripts/login-codex.mjs";
  const check = (...args: string[]) =>
    spawnSync(process.execPath, [script, ...args], {
      env,
      encoding: "utf8",
      timeout: 6000,
    });
  const pending = join(home, ".local/share/relay-codex.pending/auth.json");
  const active = join(home, ".local/share/relay-codex");
  expect(check("--resume").status).toBe(1);
  const broken = join(home, "refuse");
  execFileSync("cc", [
    "-static",
    "-DREFUSE_STATUS",
    "tests/fixtures/codex-account.c",
    "-o",
    broken,
  ]);
  const saved = join(home, "original");
  copyFileSync(installation.path, saved);
  copyFileSync(broken, installation.path);
  const attempt = spawnSync(
    "/usr/bin/script",
    ["-qec", "node " + script, "/dev/null"],
    { env, encoding: "utf8", timeout: 6000 },
  );
  expect(attempt.status).toBe(1);
  expect(attempt.stdout).toContain("--resume");
  const inode = statSync(pending).ino;
  expect(existsSync(active)).toBe(false);
  expect(codexAccounts(home, installation)).toEqual([]);
  expect(check("--status").status).toBe(1);
  copyFileSync(saved, installation.path);
  chmodSync(pending, 0o644);
  expect(check("--resume").status).toBe(1);
  chmodSync(pending, 0o600);
  mkdirSync(active, { mode: 0o700 });
  expect(check("--resume").status).toBe(1);
  expect(statSync(pending).ino).toBe(inode);
  rmSync(active, { recursive: true });
  expect(check("--resume", "--online").status).toBe(0);
  expect(existsSync(pending)).toBe(false);
  expect(statSync(join(active, "auth.json")).ino).toBe(inode);
  expect(check("--status").status).toBe(0);
  expect(check("--status", "--online").status).toBe(0);
  expect(check("--status", "--invalid").status).toBe(1);
}, 15000);

it.each([
  ["key", "signed out"],
  ["quota", "quota"],
  ["unknown", "unavailable"],
])("blocks %s before a turn", async (mode, status) => {
  accountProfile(home, mode);
  const [p] = codexAccounts(home, installation);
  const c = await p.discover(signal);
  expect(c.status).toBe(status);
  expect(c.models).toHaveLength(0);
});
it("rejects unsafe profiles, credential swaps and changed executables", async () => {
  const file = accountProfile(home),
    profile = dirname(file);
  const [p] = codexAccounts(home, installation);
  chmodSync(file, 0o644);
  expect(codexAccountRevision(installation.path, profile)).toBeUndefined();
  rmSync(file);
  symlinkSync(join(profile, "config.toml"), file);
  expect(codexAccountRevision(installation.path, profile)).toBeUndefined();
  rmSync(file);
  accountProfile(home);
  expect((await p.discover(signal)).status).toBe("unavailable");
  const [next] = codexAccounts(home, installation);
  chmodSync(installation.path, 0o755);
  expect((await next.discover(signal)).status).toBe("unavailable");
});
it.each([
  "tools",
  "switch",
  "approval",
  "tool-step",
  "mismatch",
  "duplicate",
  "malformed",
  "rerouted",
  "wrong-turn",
  "tool-output",
  "partial",
  "moderated",
  "unfinished",
])("rejects an unexpected %s", async (mode) => {
  accountProfile(home, mode);
  const [p] = codexAccounts(home, installation);
  const c = await p.discover(signal);
  const cli = p.create(c.models[0], () => {});
  try {
    if (mode === "tools" || mode === "switch")
      await expect(cli.open()).rejects.toMatchObject({ kind: "policy" });
    else {
      await cli.open();
      await expect(drain(cli.runTurn("approved text"))).rejects.toThrow();
    }
  } finally {
    cli.close();
  }
});
it("rechecks the grant before submitting and prevents a replay", async () => {
  accountProfile(home);
  const [p] = codexAccounts(home, installation);
  const c = await p.discover(signal);
  const recheck = vi.fn();
  const cli = p.create(c.models[0], recheck);
  await cli.open();
  recheck.mockImplementation(() => {
    throw Error("revoked");
  });
  await expect(drain(cli.runTurn("approved text"))).rejects.toThrow("revoked");
  await expect(drain(cli.runTurn("approved text"))).rejects.toMatchObject({
    kind: "policy",
  });
});
it.each(["ok", "hold"])(
  "runs only explicit Team replies and handles %s",
  async (mode) => {
    accountProfile(home, mode);
    const core = new Relay(home, "migrations");
    const agents = new Delegation(core, codexAccounts(home, installation));
    try {
      await expect(agents.discover(provider, signal, true)).rejects.toThrow();
      await agents.discover(provider, signal);
      expect(agents.state.catalogs[0].limits[0].fraction).toBe(0.7);
      expect(JSON.stringify(agents.state)).not.toContain("example.invalid");
      await expect(
        agents.preview({ ...request, preferred: undefined }, signal),
      ).rejects.toThrow("No eligible");
      await expect(
        agents.preview(
          { ...request, preferred: { provider, id: "other" } },
          signal,
        ),
      ).rejects.toThrow("No eligible");
      await expect(
        agents.converse(agents.chat.post("approved text"), signal),
      ).rejects.toThrow("No eligible");
      await expect(
        agents.preview({ ...request, file: "edit" }, signal),
      ).rejects.toThrow("replies only");
      const task = await agents.preview(request, signal);
      await agents.dispatch(task.id, task.digest, signal);
      await vi.waitFor(() => expect(task.output).toBe("Reviewed reply"), {
        timeout: 3000,
      });
      if (mode === "hold") {
        agents.cancel(task.id);
        expect(task.status).toBe("cancelled");
      } else {
        await vi.waitFor(() => expect(task.status).toBe("completed"));
        expect(task.tokens).toBe(41);
      }
      expect(agents.state.history[0]).toMatchObject({
        id: task.id,
        delivery: mode === "hold" ? "unconfirmed" : "replied",
      });
      core.authority.block("local", "codex");
      await expect(agents.discover(provider, signal)).rejects.toThrow();
    } finally {
      agents.clear();
      core.db.close();
    }
  },
);
