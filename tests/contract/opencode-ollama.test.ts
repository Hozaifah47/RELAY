import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { CliModelProvider } from "../../src/core/adapters/cli-provider";
import { CompatibleProvider } from "../../src/core/adapters/compatible";
import { Delegation } from "../../src/core/delegation";
import { Relay } from "../../src/core/relay";
import { discover } from "../../src/main/discovery";

const endpoint = "http://127.0.0.1:11434/v1";
const model = "qwen2.5-coder:3b";
const original = "export const increment = x => x - 1;";
const goal =
  "Replace the minus sign in source.text with a plus sign. Respond as a single line of raw text. Example input: export const add = n => n - 2; Example output: export const add = n => n + 2; Your answer must start with export and end with ;. No markdown. No code blocks.";

it.skipIf(process.env.RELAY_TEST_OLLAMA !== "1")(
  "applies and restores a local OpenCode edit, then blocks the same reply on a private mismatch",
  async () => {
    const installation = discover(undefined, undefined, "opencode");
    if (!installation) throw Error("OpenCode is required.");
    const home = mkdtempSync(join(tmpdir(), "relay-ollama-"));
    const root = join(home, "workspace");
    const file = join(root, "counter.js");
    const core = new Relay(home, "migrations");
    const signal = AbortSignal.timeout(115000);
    let preview = "";
    let requests = 0;
    const chunks: Uint8Array[] = [];
    const local = new CompatibleProvider(
      endpoint,
      undefined,
      async (url, init) => {
        expect(init?.redirect).toBe("error");
        expect(new Headers(init?.headers).has("authorization")).toBe(false);
        if (url === endpoint + "/models" && init?.method === "GET")
          return fetch(url, init);
        expect(url).toBe(endpoint + "/chat/completions");
        expect(init?.method).toBe("POST");
        expect(preview).toBeTruthy();
        expect(JSON.parse(String(init?.body))).toEqual({
          model,
          messages: [{ role: "user", content: preview }],
          stream: true,
          max_tokens: 1024,
        });
        preview = "";
        requests++;
        if (requests === 2) return new Response(Buffer.concat(chunks));
        expect(requests).toBe(1);
        const response = await fetch(url, init);
        if (!response.ok || !response.body) return response;
        // Closing the first session aborts its fetch, including any unread clone.
        return new Response(
          response.body.pipeThrough(
            new TransformStream({
              transform(chunk, controller) {
                chunks.push(chunk.slice());
                controller.enqueue(chunk);
              },
            }),
          ),
        );
      },
    );
    const route = new CliModelProvider(
      { name: "opencode", installation, backing: "Local" },
      local,
    );
    const agents = new Delegation(core, [route]);
    const provider = route.initial.provider;
    try {
      mkdirSync(root);
      writeFileSync(file, original);
      const project = (await core.handle({ op: "pick", args: {} }, root))
        .project!;
      await agents.discover(provider, signal);
      const run = async (expected: number) => {
        const task = await agents.preview(
          {
            goal,
            project,
            role: "auto",
            preferred: { provider, id: model },
            file: "edit",
            check: {
              name: "increment",
              cases: [
                { args: [7741], expected },
                { args: [-1], expected: 0 },
              ],
            },
          },
          signal,
          undefined,
          { file, project, expires: Date.now() + 60000 },
        );
        const wire = task.wire!;
        expect(JSON.parse(wire)).toEqual({
          source: { extension: ".js", text: original },
          goal,
          tools: [],
          instructions: expect.any(String),
        });
        expect(wire).not.toMatch(/counter\.js|7741|7742|9948|relay-ollama-/);
        preview = wire;
        await agents.dispatch(task.id, task.digest, signal);
        await vi.waitFor(() => expect(task.status).not.toBe("running"), {
          timeout: 95000,
          interval: 150,
        });
        expect(readFileSync(file, "utf8")).toBe(original);
        return { task, wire };
      };

      const first = await run(7742);
      expect(requests).toBe(1);
      const edit = first.task.edit!;
      expect(edit.state, first.task.log.join(" ")).toBe("checked");
      expect(edit.results).toEqual(["passed", "passed"]);
      expect(first.task.output).toBe(original.replace("-", "+"));
      await agents.publish(first.task.id, edit.digest!, signal);
      expect(readFileSync(file, "utf8")).toBe(first.task.output);
      await agents.publish(first.task.id, edit.digest!, signal);
      expect(readFileSync(file, "utf8")).toBe(original);
      expect(agents.state.history[0].edit?.state).toBe("restored");

      const second = await run(9948);
      expect(requests).toBe(2);
      expect(second.wire).toBe(first.wire);
      expect(second.task.digest).not.toBe(first.task.digest);
      expect(second.task.edit?.state, second.task.log.join(" ")).toBe(
        "rejected",
      );
      expect(second.task.edit?.checkedHash).toBe(edit.checkedHash);
      expect(second.task.edit?.results).toEqual(["mismatch", "passed"]);
      expect(second.task.edit?.digest).toBeUndefined();
      await expect(
        agents.publish(second.task.id, second.task.digest, signal),
      ).rejects.toThrow("No pending draft");
      expect(readFileSync(file, "utf8")).toBe(original);
      expect(agents.state.history[0].edit?.state).toBe("rejected");
      expect(
        core
          .rows("SELECT payload FROM model_receipts")
          .map((row) => row.payload)
          .join("\n"),
      ).not.toMatch(
        /counter\.js|export const|(?<![\w-])(?:7741|7742|9948)(?![\w-])/,
      );
    } finally {
      agents.clear();
      core.db.close();
      rmSync(home, { recursive: true, force: true });
    }
  },
  120000,
);
