import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Store } from "../../src/core/store";
import { CliSessions } from "../../src/core/cli";
import { request, validate } from "../../src/shared/protocol";
import { Acp } from "../../src/core/adapters/acp";
import { Codex } from "../../src/core/adapters/codex";
const binary = { path: "/nonexistent/cli", version: "1.2.3" };
it("allows only named CLI launches with fresh consent", () => {
  const args = { name: "codex", project: null };
  const req = { id: randomUUID(), op: "agentCliStart", args };
  for (const extra of [
    { cwd: "/tmp" },
    { binary: "codex" },
    { profile: "user" },
    { prompt: "send" },
    { name: "other" },
  ])
    expect(() => validate(req.op, { ...args, ...extra })).toThrow();
  expect(request.safeParse(req).success).toBe(false);
  expect(request.safeParse({ ...req, grant: "day" }).success).toBe(false);
  expect(request.safeParse({ ...req, grant: "once" }).success).toBe(true);
});
it("keeps installed turns and resume unavailable", async () => {
  for (const client of [
    new Codex("/tmp", { binary: binary.path }),
    new Acp("OpenCode", "/tmp", binary),
  ]) {
    await expect(client.open("resume")).rejects.toThrow();
    await expect(client.runTurn("text").next()).rejects.toThrow();
  }
});
it("blocks missing installations, isolation failures, Observe, stale projects and explicit denials", async () => {
  const home = mkdtempSync(join(tmpdir(), "relay-policy-"));
  const db = new Store(home, "migrations");
  try {
    const cli = new CliSessions(db.authority, { opencode: binary });
    expect(() => cli.start("codex", "local")).toThrow();
    expect(() => cli.start("opencode", "wrong")).toThrow();
    await cli.start("opencode", "local");
    expect(cli.state[1].status).toBe("blocked");
    cli.reset();
    expect(cli.state[1].run).toBeUndefined();
    db.authority.setMode("Observe");
    expect(() => cli.start("opencode", "local")).toThrow();
    db.authority.setMode("Autopilot");
    db.authority.block("local", "opencode");
    expect(() => cli.start("opencode", "local")).toThrow();
    expect(cli.state[1].status).toBe("idle");
  } finally {
    db.db.close();
    rmSync(home, { recursive: true, force: true });
  }
});
