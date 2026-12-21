import { it, expect, vi } from "vitest";
import { LocalCliProvider } from "../../src/core/adapters/local-cli";
import { CompatibleProvider } from "../../src/core/adapters/compatible";
import { Relay } from "../../src/core/relay";
import { Delegation } from "../../src/core/delegation";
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

it.each(["codex", "opencode"] as const)(
  "runs an isolated %s text task, checking policy and cancelling pending work",
  async (name) => {
    const home = mkdtempSync(join(tmpdir(), "relay-cli-task-"));
    const core = new Relay(home, "migrations");
    const calls: string[] = [];
    let cancel = false;
    const local = new CompatibleProvider(
      "http://127.0.0.1:11434/v1",
      undefined,
      async (url, opts) => {
        if (String(url).endsWith("/models"))
          return Response.json({ data: [{ id: "local-test" }] });
        calls.push(String(opts!.body));
        if (calls.length === 2)
          return new Promise((_, reject) =>
            opts!.signal!.addEventListener("abort", () => {
              cancel = true;
              reject(Error());
            }),
          );
        return new Response(
          'data: {"choices":[{"delta":{"content":"Reviewed "}}]}\n\ndata: {"choices":[{"delta":{"content":"✦"},"finish_reason":"stop"}],"usage":{"total_tokens":18}}\n\ndata: [DONE]\n\n',
        );
      },
    );
    const provider = new LocalCliProvider(
      {
        name,
        installation: discover(undefined, undefined, name)!,
        backing: "Local",
      },
      local,
    );
    const agents = new Delegation(core, [provider], 12000);
    const signal = new AbortController().signal;
    try {
      await agents.discover(provider.initial.provider, signal);
      const input = {
        project: null,
        goal: "Respond briefly",
        role: "auto" as const,
      };
      const t = await agents.preview(input, signal);
      const wire = t.wire;
      expect(calls).toHaveLength(0);
      await agents.dispatch(t.id, t.digest, signal);
      await vi.waitFor(() => expect(t.status).not.toBe("running"), {
        timeout: 15000,
      });
      expect(t.failure).toBeUndefined();
      expect(t.output).toBe("Reviewed ✦");
      expect(t.tokens).toBe(18);
      expect(calls.map((x) => JSON.parse(x))).toEqual([
        {
          model: "local-test",
          messages: [{ role: "user", content: wire }],
          stream: true,
          max_tokens: 1024,
        },
      ]);
      const next = await agents.preview(input, signal);
      await agents.dispatch(next.id, next.digest, signal);
      await vi.waitFor(() => expect(calls).toHaveLength(2), { timeout: 12000 });
      agents.cancel(next.id);
      expect(next.status).toBe("cancelled");
      expect(cancel).toBe(true);
      const stopped = await agents.preview(input, signal);
      await agents.dispatch(stopped.id, stopped.digest, signal);
      agents.cancel(stopped.id);
      expect(stopped.status).toBe("cancelled");
      const revoked = await agents.preview(input, signal);
      const denied = await agents.preview(input, signal);
      await agents.dispatch(revoked.id, revoked.digest, signal);
      core.authority.block("local", name);
      await vi.waitFor(() => expect(revoked.status).toBe("failed"), {
        timeout: 12000,
      });
      expect(revoked.failure).toBe("policy");
      await expect(
        agents.dispatch(denied.id, denied.digest, signal),
      ).rejects.toThrow();
      expect(calls).toHaveLength(2);
    } finally {
      agents.clear();
      core.db.close();
      rmSync(home, { recursive: true, force: true });
    }
  },
  35000,
);
