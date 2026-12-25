import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { closeSync, constants, mkdtempSync, openSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { stopGroup } from "../../src/core/adapters/isolation";
import { reviewedOpenCodeTurn } from "../../src/core/adapters/opencode-account";
import { withOpenCodeProfile } from "../../src/core/adapters/opencode-profile";
import {
  launchSession,
  sessionSandbox,
  type RouteMode,
} from "../fixtures/opencode-sandbox";

function renew(
  mode: Exclude<RouteMode, "route-task">,
  profile: string,
  synthetic?: string,
) {
  const box = sessionSandbox(mode, profile);
  expect(box.args).not.toContain("--share-net");
  const result = spawnSync(box.command, box.args, {
    cwd: "/tmp",
    env: box.env,
    input: (synthetic ?? "") + "\n",
    timeout: 40000,
    encoding: "utf8",
    killSignal: "SIGKILL",
  });
  if (result.error) throw result.error;
  if (
    synthetic &&
    (result.stdout.includes(synthetic) || result.stderr.includes(synthetic))
  )
    throw Error("Renewal exposed a credential");
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toBe("");
  const report = JSON.parse(result.stdout);
  expect(report.status).toBe(0);
  if (synthetic)
    expect(report.evidence.issued).toBe(
      createHash("sha256").update(synthetic).digest("hex"),
    );
  return report.evidence;
}

function task(profile: string) {
  const box = sessionSandbox("route-task");
  expect(box.args).not.toContain("--share-net");
  expect(box.args).not.toContain(profile);
  const fd = openSync(
    join(profile, "opencode.db"),
    constants.O_RDONLY | constants.O_NOFOLLOW,
  );
  try {
    return launchSession(box, undefined, fd);
  } finally {
    closeSync(fd);
  }
}

const model = "big-pickle";
const prompt = "One synthetic request";
const chunk = JSON.stringify({
  id: "chatcmpl-test",
  object: "chat.completion.chunk",
  created: 1000,
  model,
  choices: [
    {
      index: 0,
      delta: { role: "assistant", content: "ok" },
      finish_reason: "stop",
    },
  ],
});

it.each([
  "issue",
  "refuse",
  "drop",
  "rotate-drop",
  "mismatch",
  "authenticated",
  "unauthorized",
  "redirect",
  "echo",
] as const)(
  "keeps the model outside OpenCode's network and checks renewal (%s)",
  async (scenario) => {
    const requests: unknown[] = [];
    const protectedRoute = [
      "authenticated",
      "unauthorized",
      "redirect",
      "echo",
    ].includes(scenario);
    const synthetic = protectedRoute
      ? randomBytes(32).toString("hex")
      : undefined;
    const delivers = scenario === "issue" || protectedRoute;
    let prompts = 0;
    const server = createServer(async (req, res) => {
      let body = "";
      for await (const part of req) body += part;
      const valid = synthetic
        ? req.headers.authorization === "Bearer " + synthetic
        : req.headers.authorization === undefined;
      requests.push({
        path: req.url,
        method: req.method,
        valid,
        body:
          synthetic && body.includes(synthetic) ? "[credential exposed]" : body,
      });
      if (!valid || scenario === "unauthorized") {
        res.writeHead(401).end();
        return;
      }
      if (scenario === "redirect") {
        res.writeHead(307, { Location: "/unapproved" }).end();
        return;
      }
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        Connection: "close",
      });
      const data =
        scenario === "echo"
          ? chunk.replace('"ok"', JSON.stringify(synthetic))
          : chunk;
      res.end("data: " + data + "\n\ndata: [DONE]\n\n");
    });
    const profile = mkdtempSync(join(tmpdir(), "relay-oc-route-"));
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const addr = server.address();
      if (!addr || typeof addr === "string")
        throw Error("Missing loopback address");
      const endpoint = "http://127.0.0.1:" + addr.port + "/v1/chat/completions";
      const result = await withOpenCodeProfile(profile, async () => {
        let peer: ReturnType<typeof task> | undefined;
        const agent = reviewedOpenCodeTurn(
          {
            async renew() {
              const mode =
                scenario === "refuse" ||
                scenario === "drop" ||
                scenario === "rotate-drop"
                  ? scenario
                  : "issue";
              return renew(mode, profile, synthetic);
            },
            async open() {
              peer = task(profile);
              peer.stdin.write(addr.port + '\n"text"\n');
              const observed = await peer.read();
              const session = await peer.read();
              if (typeof session !== "string") throw Error("Missing session");
              return {
                session,
                presented: scenario === "mismatch" ? "0".repeat(64) : observed,
              };
            },
            async exchange(text, authorize) {
              if (!peer) throw Error("No task");
              prompts++;
              peer.stdin.write(JSON.stringify(text) + "\n");
              const request = await peer.read();
              const body = authorize(request);
              if (synthetic && body.includes(synthetic))
                throw Error("Credential in body");
              const response = await fetch(endpoint, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  ...(synthetic
                    ? { Authorization: "Bearer " + synthetic }
                    : {}),
                },
                body,
                redirect: "manual",
                signal: AbortSignal.timeout(3000),
              });
              if (!response.ok) {
                await response.body?.cancel();
                throw Error("Model refused delivery");
              }
              const stream = await response.text();
              if (synthetic && stream.includes(synthetic))
                throw Error("Credential in response");
              peer.stdin.end(JSON.stringify(stream) + "\n");
              const reply = await peer.read();
              expect(await peer.done, peer.diagnostics()).toBe(0);
              expect((await peer.lines.next()).done).toBe(true);
              return reply;
            },
            close() {
              if (
                peer &&
                peer.child.exitCode === null &&
                peer.child.signalCode === null
              )
                stopGroup(peer.child);
            },
          },
          endpoint,
          model,
          () => {},
        );
        try {
          if (scenario === "issue" || scenario === "authenticated") {
            await agent.open();
            const events = [];
            for await (const event of agent.runTurn(prompt)) events.push(event);
            expect(events).toEqual([
              { kind: "message", text: "ok" },
              { kind: "end", status: "completed" },
            ]);
          } else if (protectedRoute) {
            await agent.open();
            await expect(
              agent.runTurn(prompt)[Symbol.asyncIterator]().next(),
            ).rejects.toThrow(
              scenario === "echo"
                ? "Credential in response"
                : "Model refused delivery",
            );
          } else {
            await expect(agent.open()).rejects.toMatchObject({
              kind: "credentials",
            });
            await expect(agent.open()).rejects.toMatchObject({
              kind: "policy",
            });
            await expect(
              agent.runTurn(prompt)[Symbol.asyncIterator]().next(),
            ).rejects.toMatchObject({ kind: "policy" });
            expect(Boolean(peer)).toBe(scenario === "mismatch");
          }
        } finally {
          agent.close();
          if (peer) await peer.done;
        }
        return undefined;
      });
      expect(result).toBeUndefined();
      expect(prompts).toBe(delivers ? 1 : 0);
      expect(requests).toEqual(
        delivers
          ? [
              {
                method: "POST",
                path: "/v1/chat/completions",
                valid: true,
                body: JSON.stringify({
                  model,
                  stream: true,
                  max_tokens: 1024,
                  messages: [{ role: "user", content: prompt }],
                }),
              },
            ]
          : [],
      );
    } finally {
      server.closeAllConnections();
      server.close();
      rmSync(profile, { recursive: true, force: true });
    }
  },
  75000,
);
