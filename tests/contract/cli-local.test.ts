import { it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { discover } from "../../src/main/discovery";
import { CliSessions } from "../../src/core/cli";
import { Store } from "../../src/core/store";

it("opens both isolated CLI sessions, stops independently, rejects stale stops and closes on global stop", async () => {
  const home = mkdtempSync(join(tmpdir(), "relay-cli-"));
  const db = new Store(home, "migrations");
  const cli = new CliSessions(db.authority, {
    codex: discover(),
    opencode: discover(undefined, undefined, "opencode"),
  });
  try {
    await Promise.all([
      cli.start("codex", "local"),
      cli.start("opencode", "local"),
    ]);
    console.log(
      cli.state.map(({ name, status, version, model }) => ({
        name,
        status,
        version,
        model,
      })),
    );
    expect(cli.state.map((s) => s.status)).toEqual(["ready", "ready"]);
    const first = cli.state[0];
    expect(first.session).toBeTruthy();
    expect(cli.state[1].session).toMatch(/^ses_/);
    expect(() => cli.start("codex", "local")).toThrow();
    cli.stop(first.run);
    expect(cli.state.map((s) => s.status)).toEqual(["stopped", "ready"]);
    await cli.start("codex", "local");
    cli.stop(first.run);
    expect(cli.state[0].session).not.toBe(first.session);
    expect(cli.state[0].status).toBe("ready");
    cli.stop();
    expect(cli.state.map((s) => s.status)).toEqual(["stopped", "stopped"]);
    const launch = cli.start("opencode", "local");
    cli.stop();
    await launch;
    expect(cli.state[1].status).toBe("stopped");
  } finally {
    cli.stop();
    db.db.close();
    rmSync(home, { recursive: true, force: true });
  }
}, 45000);
