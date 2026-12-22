import { expect, it } from "vitest";
import * as acp from "@agentclientprotocol/sdk";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { Readable, Writable } from "node:stream";
import {
  AntigravityAdapter,
  AntigravityProvider,
  findAgy,
  prepareAgyStream,
} from "../../src/core/adapters/antigravity";
import { ModelError } from "../../src/core/adapters/model";
import { isolatedCli, stopGroup } from "../../src/core/adapters/isolation";

it("promotes only verified sign-ins and reuses an existing profile in a terminal", () => {
  const home = mkdtempSync("/tmp/relay-login-");
  const bin = join(home, ".local/bin");
  const parent = join(home, ".local/share");
  const target = join(parent, "relay-agy");
  const launch = () =>
    execFileSync(
      "/usr/bin/script",
      ["-qec", "node scripts/login-antigravity.mjs", "/dev/null"],
      {
        env: { HOME: home, PATH: dirname(process.execPath) + ":/usr/bin:/bin" },
        timeout: 5000,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  try {
    mkdirSync(bin, { recursive: true });
    const build = (verify: number) => {
      execFileSync("cc", [
        "-DVERIFY=" + verify,
        "tests/fixtures/agy-login.c",
        "-o",
        join(bin, "agy"),
      ]);
      chmodSync(join(bin, "agy"), 0o700);
    };
    build(0);
    expect(launch).toThrow();
    expect(readdirSync(parent)).toEqual([]);
    build(1);
    expect(launch()).toContain("sign-in verified");
    expect(statSync(target).mode & 0o777).toBe(0o700);
    const marker = join(target, "marker");
    const inode = statSync(marker).ino;
    expect(launch()).toContain("sign-in verified");
    expect(statSync(marker).ino).toBe(inode);
    expect(readFileSync(marker, "utf8")).toBe("login\nstatus\nstatus\n");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 20000);

it("negotiates installed Antigravity ACP and requires authentication before an empty session", async () => {
  const binary = join(homedir(), ".local/bin/agy");
  const file = statSync(binary);
  expect([0, process.getuid!()]).toContain(file.uid);
  expect(file.mode & 0o022).toBe(0);
  const { command, args, env } = isolatedCli(binary, "agy");
  const child = spawn(command, args, {
    cwd: "/tmp",
    env,
    detached: true,
    timeout: 15000,
    killSignal: "SIGKILL",
  });
  const closed = once(child, "close");
  child.stderr.resume();
  const stream = acp.ndJsonStream(
    Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
    Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
  );
  const connection = acp
    .client()
    .onRequest("session/request_permission", () => ({
      outcome: { outcome: "cancelled" as const },
    }))
    .connect(stream);
  try {
    const init = await connection.agent.request("initialize", {
      protocolVersion: acp.PROTOCOL_VERSION,
      clientCapabilities: {},
    });
    expect(init.protocolVersion).toBe(acp.PROTOCOL_VERSION);
    expect(init.agentInfo?.name).toBe("Antigravity ACP Server");
    expect(init.agentInfo?.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(init.authMethods?.length).toBeGreaterThan(0);
    console.log(
      init.agentInfo?.name,
      init.agentInfo?.version,
      "ACP",
      init.protocolVersion,
    );
    await expect(
      connection.agent.request("session/new", {
        cwd: "/tmp/work",
        mcpServers: [],
      }),
    ).rejects.toMatchObject({ code: -32000 });
  } finally {
    connection.close();
    stopGroup(child);
    await closed;
  }
}, 20000);

it("blocks the headless adapter in a private signed-out profile", async () => {
  const temp = mkdtempSync("/tmp/relay-empty-agy-");
  const agent = new AntigravityAdapter(
    join(homedir(), ".local/bin/agy"),
    temp,
    "gemini-helium-high",
    () => {},
  );
  try {
    await agent.open();
    await expect(
      agent.runTurn("Isolated authentication check").next(),
    ).rejects.toMatchObject({ kind: "credentials" });
  } finally {
    agent.close();
    rmSync(temp, { recursive: true, force: true });
  }
}, 30000);

it("finds RELAY in an isolated home without trusting a workspace or changing the profile", () => {
  const temp = mkdtempSync("/tmp/relay-discovery-");
  const profile = join(temp, "profile");
  mkdirSync(profile, { mode: 0o700 });
  const config = join(profile, ".gemini/config/agents");
  mkdirSync(config, { recursive: true });
  try {
    const binary = findAgy(homedir())!;
    const spec = prepareAgyStream(binary, profile, temp, "unused");
    const args = spec.args
      .slice(0, spec.args.lastIndexOf("/bin/agy") + 1)
      .filter((arg) => arg !== "--share-net");
    const names = execFileSync(spec.command, [...args, "agents"], {
      cwd: temp,
      env: spec.env,
      timeout: 10000,
      encoding: "utf8",
    });
    expect(names.trim().split(/\s+/)).toContain("relay");
    expect(readdirSync(config)).toEqual([]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}, 15000);

it("rechecks the grant after initialization and withholds the prompt on revocation", async () => {
  const home = mkdtempSync("/tmp/relay-grant-");
  const bin = join(home, ".local/bin");
  const profile = join(home, ".local/share/relay-agy");
  try {
    mkdirSync(bin, { recursive: true });
    mkdirSync(profile, { recursive: true, mode: 0o700 });
    execFileSync("cc", ["tests/fixtures/agy.c", "-o", join(bin, "agy")]);
    chmodSync(join(bin, "agy"), 0o700);
    const provider = new AntigravityProvider(home);
    const info = await provider.discover(AbortSignal.timeout(5000));
    let checks = 0;
    const agent = provider.create(info.models[0], () => {
      if (++checks === 2) throw new ModelError("policy");
    });
    try {
      await agent.open();
      await expect(
        agent.runTurn("fixture request").next(),
      ).rejects.toMatchObject({ kind: "policy" });
      expect(checks).toBe(2);
      expect(readdirSync(profile)).not.toContain("received");
    } finally {
      agent.close();
    }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 15000);
