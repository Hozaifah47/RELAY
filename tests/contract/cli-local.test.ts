import { it, expect, vi } from "vitest";
import { Acp } from "../../src/core/adapters/acp";
import { CliModelProvider } from "../../src/core/adapters/cli-provider";
import { CompatibleProvider } from "../../src/core/adapters/compatible";
import { Relay } from "../../src/core/relay";
import { Delegation } from "../../src/core/delegation";
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { discover } from "../../src/main/discovery";
import { CliSessions } from "../../src/core/cli";
import { Store } from "../../src/core/store";

it("keeps a real empty OpenCode session unavailable for direct turns", async () => {
  const installed = discover(undefined, undefined, "opencode");
  if (!installed) throw Error("OpenCode is required.");
  const cli = new Acp("OpenCode", "/tmp", installed);
  try {
    const session = await cli.openEmpty(() => {});
    expect(session.session).toMatch(/^ses_/);
    expect(cli.probe().capabilities).toEqual([]);
    await expect(cli.runTurn("blocked").next()).rejects.toThrow(
      "No ACP session",
    );
    await expect(cli.open(session.session)).rejects.toThrow(
      "Installed CLI turns blocked",
    );
    expect(() => cli.respondToApproval()).toThrow("disabled");
  } finally {
    cli.close();
  }
}, 20000);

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
  "keeps %s isolated from the credential and forwards only the reviewed text to a simulated API",
  async (name) => {
    const home = mkdtempSync(join(tmpdir(), "relay-cli-api-"));
    const core = new Relay(home, "migrations");
    const value = crypto.randomUUID();
    const endpoint = "https://example.invalid/v1";
    const requests: { url: string; authorized: boolean; body?: string }[] = [];
    const api = new CompatibleProvider(endpoint, value, async (url, init) => {
      requests.push({
        url: String(url),
        authorized:
          new Headers(init?.headers).get("Authorization") ===
            "Bearer " + value && init?.redirect === "error",
        body: init?.body?.toString(),
      });
      if (String(url) === endpoint + "/models")
        return Response.json({ data: [{ id: "sample" }, { id: value }] });
      return new Response(
        'data: {"choices":[{"delta":{"content":"Verified"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
      );
    });
    const route = new CliModelProvider(
      {
        name,
        installation: discover(undefined, undefined, name)!,
        backing: "Compatible",
      },
      api,
    );
    const provider = route.initial.provider;
    const agents = new Delegation(core, [route], 15000);
    const signal = new AbortController().signal;
    const input = {
      goal: "A synthetic task",
      project: null,
      role: "auto" as const,
    };
    try {
      await expect(agents.discover(provider, signal, true)).rejects.toThrow();
      expect(requests).toHaveLength(0);
      await agents.discover(provider, signal);
      expect(agents.state.catalogs[0].models.map((m) => m.id)).toEqual([
        "sample",
      ]);
      await expect(agents.preview(input, signal)).rejects.toThrow();
      await expect(
        agents.preview(
          { ...input, preferred: { provider, id: "missing" } },
          signal,
        ),
      ).rejects.toThrow();
      const draft = { ...input, preferred: { provider, id: "sample" } };
      const job = await agents.preview(draft, signal);
      const wire = job.wire;
      expect(requests).toHaveLength(1);
      await agents.dispatch(job.id, job.digest, signal);
      await vi.waitFor(() => expect(job.status).toBe("completed"), {
        timeout: 17000,
      });
      expect(job.output).toBe("Verified");
      expect(requests.map((r) => r.url)).toEqual(
        ["/models", "/models", "/chat/completions"].map(
          (path) => endpoint + path,
        ),
      );
      expect(requests.every((r) => r.authorized)).toBe(true);
      expect(JSON.parse(requests[2].body!)).toEqual({
        model: "sample",
        messages: [{ role: "user", content: wire }],
        stream: true,
        max_tokens: 1024,
      });
      expect(JSON.stringify([agents.state, requests])).not.toContain(value);
      expect(JSON.stringify(agents.state.history)).not.toContain(input.goal);
      core.authority.block("local", "model", "Compatible");
      await expect(agents.discover(provider, signal)).rejects.toThrow();
      await expect(agents.preview(draft, signal)).rejects.toThrow();
      expect(requests).toHaveLength(3);
    } finally {
      agents.clear();
      core.db.close();
      rmSync(home, { recursive: true, force: true });
    }
  },
  25000,
);

it("forwards one OpenCode-API request on concurrent dispatch and rejects replay after HTTP 503", async () => {
  const home = mkdtempSync(join(tmpdir(), "relay-opencode-retry-"));
  const core = new Relay(home, "migrations");
  const key = crypto.randomUUID();
  const endpoint = "https://example.invalid/v1";
  const posts: string[] = [];
  const api = new CompatibleProvider(endpoint, key, async (url, init) => {
    expect(init?.redirect).toBe("error");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer " + key,
    );
    if (String(url) === endpoint + "/models")
      return Response.json({ data: [{ id: "sample" }] });
    expect(String(url)).toBe(endpoint + "/chat/completions");
    expect(init?.method).toBe("POST");
    posts.push(String(init?.body));
    if (posts.length === 1) return new Response(null, { status: 503 });
    return new Response(
      'data: {"choices":[{"delta":{"content":"Recovered"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
    );
  });
  const route = new CliModelProvider(
    {
      name: "opencode",
      installation: discover(undefined, undefined, "opencode")!,
      backing: "Compatible",
    },
    api,
  );
  const agents = new Delegation(core, [route], 20000);
  const signal = new AbortController().signal;
  const provider = route.initial.provider;
  const input = {
    goal: "Review a synthetic request",
    project: null,
    role: "auto" as const,
    preferred: { provider, id: "sample" },
  };
  try {
    await agents.discover(provider, signal);
    const job = await agents.preview(input, signal);
    const expected = {
      model: "sample",
      messages: [{ role: "user", content: job.wire }],
      stream: true,
      max_tokens: 1024,
    };
    const send = () => agents.dispatch(job.id, job.digest, signal);
    const attempts = await Promise.allSettled([send(), send()]);
    expect(attempts.map((a) => a.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    await vi.waitFor(() => expect(job.status).toBe("failed"), {
      timeout: 21000,
    });
    expect(job.failure).toBe("unavailable");
    expect(job.output).toBe("");
    await expect(send()).rejects.toThrow("Review the current task first");
    expect(posts.map((body) => JSON.parse(body))).toEqual([expected]);

    await agents.discover(provider, signal);
    const fresh = await agents.preview(input, signal);
    expect(fresh.id).not.toBe(job.id);
    expect(posts).toHaveLength(1);
    const reviewed = fresh.wire;
    await agents.dispatch(fresh.id, fresh.digest, signal);
    await vi.waitFor(() => expect(fresh.status).toBe("completed"), {
      timeout: 21000,
    });
    expect(fresh.output).toBe("Recovered");
    expect(posts).toHaveLength(2);
    expect(JSON.parse(posts[1])).toEqual({
      ...expected,
      messages: [{ role: "user", content: reviewed }],
    });
    expect(JSON.stringify(agents.state)).not.toContain(key);
  } finally {
    agents.clear();
    core.db.close();
    rmSync(home, { recursive: true, force: true });
  }
}, 50000);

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
    const provider = new CliModelProvider(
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

it.each(["codex", "opencode"] as const)(
  "verifies the %s draft before creating one new project file",
  async (name) => {
    const home = mkdtempSync(join(tmpdir(), "relay-cli-file-"));
    const core = new Relay(home, "migrations");
    const root = join(home, "approved");
    mkdirSync(root);
    const signal = new AbortController().signal;
    const local = new CompatibleProvider(
      "http://127.0.0.1:11434/v1",
      undefined,
      async (url, opts) => {
        if (String(url).endsWith("/models"))
          return Response.json({ data: [{ id: "local-test" }] });
        const body = String(opts?.body);
        expect(body).toContain("Markdown document");
        expect(body).not.toContain(home);
        return new Response(
          'data: {"choices":[{"delta":{"content":"# Draft ✦"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
        );
      },
    );
    const provider = new CliModelProvider(
      {
        name,
        installation: discover(undefined, undefined, name)!,
        backing: "Local",
      },
      local,
    );
    const agents = new Delegation(core, [provider]);
    try {
      const project = (await core.handle({ op: "pick", args: {} }, root))
        .project!;
      await agents.discover(provider.initial.provider, signal);
      const task = await agents.preview(
        { project, goal: "Prepare a summary", role: "auto", file: "review" },
        signal,
      );
      await agents.dispatch(task.id, task.digest, signal);
      await vi.waitFor(() => expect(task.status).not.toBe("running"), {
        timeout: 18000,
      });
      expect(task.failure).toBeUndefined();
      expect(task.file?.state).toBe("staged");
      expect(task.log.join(" ")).toContain(
        name === "codex" ? "Codex verified" : "RELAY verified",
      );
      expect(readdirSync(root)).toEqual([]);
      await agents.publish(task.id, task.file!.digest!, signal);
      expect(readFileSync(join(root, task.file!.name), "utf8")).toBe(
        "# Draft ✦",
      );
      expect(agents.state.history[0].file?.state).toBe("created");
    } finally {
      agents.clear();
      core.db.close();
      rmSync(home, { recursive: true, force: true });
    }
  },
  25000,
);
