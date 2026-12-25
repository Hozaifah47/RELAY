import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { expect, it, vi } from "vitest";
import { stopGroup } from "../../src/core/adapters/isolation";
import { reviewedOpenCodeTurn } from "../../src/core/adapters/opencode-account";
import { Delegation } from "../../src/core/delegation";
import { Relay } from "../../src/core/relay";
import type { AgentProvider } from "../../src/core/routing";
import { sessionSandbox } from "../fixtures/opencode-sandbox";

const endpoint = "http://127.0.0.1:9821/v1/chat/completions";
const provider = "OpenCode-OAuth-Test";
const id = "big-pickle";

it.each([
  ["text", "text", "completed", undefined, 1],
  ["tool", "tool", "failed", "policy", 1],
  ["retry", "guarded", "failed", "interrupted", 1],
  ["stop", "text", "cancelled", "cancelled", 0],
  ["stop after delivery", "text", "cancelled", "cancelled", 1],
  ["revoke", "text", "failed", "policy", 0],
] as const)(
  "checks Team dispatch and offline OpenCode OAuth delivery (%s)",
  async (scenario, response, status, failure, count) => {
    const sandbox = sessionSandbox("team");
    const home = mkdtempSync(join(tmpdir(), "relay-oc-team-"));
    const core = new Relay(home, "migrations");
    const signal = new AbortController().signal;
    const pending: unknown[] = [];
    const exits: Promise<number | null>[] = [];
    let permits = 0;
    let deliveries = 0;
    let onRequest: (delivered: boolean) => void;
    const route: AgentProvider = {
      runtime: {
        name: "opencode",
        installation: sandbox.installed,
        backing: provider,
      },
      initial: {
        provider,
        cli: "opencode",
        cliAccount: true,
        profile: true,
        version: sandbox.installed.version,
        endpoint,
        status: "unchecked",
        models: [],
        limits: [],
      },
      async discover() {
        return {
          ...this.initial,
          checked: Date.now(),
          status: "ready",
          models: [
            {
              provider,
              id,
              label: "Offline device fixture",
              role: "light",
              capabilities: ["text"],
            },
          ],
        };
      },
      create(model, recheck) {
        function launch() {
          const child = spawn(sandbox.command, sandbox.args, {
            cwd: "/tmp",
            env: sandbox.env,
            detached: true,
            timeout: 25000,
            killSignal: "SIGKILL",
          });
          const done = new Promise<number | null>((resolve, reject) => {
            child.once("error", reject);
            child.once("close", resolve);
          });
          exits.push(done);
          child.stdin.on("error", () => stopGroup(child));
          let diagnostics = "";
          child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
            diagnostics += chunk;
          });
          const output = createInterface({ input: child.stdout });
          output.on("line", (line) => {
            if (line === "delivered") deliveries++;
          });
          const lines = output[Symbol.asyncIterator]();
          async function read(): Promise<unknown> {
            const line = await lines.next();
            if (line.done) throw Error("Session ended early. " + diagnostics);
            return JSON.parse(line.value);
          }
          return { child, done, lines, read, diagnostics: () => diagnostics };
        }
        let peer: ReturnType<typeof launch> | undefined;
        return reviewedOpenCodeTurn(
          {
            async open() {
              peer = launch();
              const { child, read } = peer;
              child.stdin.write(JSON.stringify(response) + "\n");
              const session = await read();
              if (typeof session !== "string") throw Error("Missing session");
              return session;
            },
            async exchange(prompt, authorize) {
              if (!peer) throw Error("No open session");
              const { child, lines, read, done, diagnostics } = peer;
              child.stdin.write(JSON.stringify(prompt) + "\n");
              const request = await read();
              pending.push(request);
              onRequest(false);
              authorize(request);
              permits++;
              child.stdin.end("allow\n");
              if ((await lines.next()).value !== "delivered")
                throw Error("Missing delivery");
              onRequest(true);
              const result = await read();
              if ((await done) !== 0 || !(await lines.next()).done)
                throw Error("Unexpected session exit. " + diagnostics());
              return result;
            },
            close() {
              if (!peer) return;
              const { child } = peer;
              if (child.exitCode === null && child.signalCode === null)
                stopGroup(child);
            },
          },
          endpoint,
          model.id,
          recheck,
        );
      },
    };
    const agents = new Delegation(core, [route], 25000);
    const input = {
      goal: "Check one offline Team reply",
      role: "auto" as const,
      project: null,
      preferred: { provider, id },
    };
    try {
      await agents.discover(provider, signal);
      await expect(
        agents.preview({ ...input, preferred: undefined }, signal),
      ).rejects.toThrow("No eligible model");
      const task = await agents.preview(input, signal);
      const wire = task.wire;
      const send = () => agents.dispatch(task.id, task.digest, signal);
      await expect(agents.dispatch(task.id, "stale", signal)).rejects.toThrow(
        "Review",
      );
      expect(exits).toHaveLength(0);
      onRequest = (delivered) => {
        if (scenario === (delivered ? "stop after delivery" : "stop"))
          agents.cancel(task.id);
        if (!delivered && scenario === "revoke")
          core.authority.block("local", "opencode");
      };
      const sends = await Promise.allSettled([send(), send()]);
      expect(sends.map((s) => s.status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
      await vi.waitFor(() => expect(task.status).not.toBe("running"), {
        timeout: 26000,
      });
      expect(exits).toHaveLength(1);
      await Promise.all(exits);
      expect(pending).toEqual([
        {
          session: expect.stringMatching(/^ses_/),
          destination: endpoint,
          model: id,
          prompt: wire,
        },
      ]);
      expect(permits).toBe(count);
      expect(deliveries).toBe(count);
      expect(task.status).toBe(status);
      expect(task.output).toBe(status === "completed" ? "ok" : "");
      expect(task.failure).toBe(failure);
      expect(agents.state.history[0]).toMatchObject({
        id: task.id,
        outcome: status,
        provider,
      });
      await expect(send()).rejects.toThrow("Review");
      expect(exits).toHaveLength(1);
    } finally {
      agents.clear();
      core.db.close();
      rmSync(home, { recursive: true, force: true });
    }
  },
  35000,
);
