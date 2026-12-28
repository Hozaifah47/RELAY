import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, expect, vi } from "vitest";
import { cliProviders } from "../../src/core/adapters/cli-provider";
import { CompatibleProvider } from "../../src/core/adapters/compatible";
import { Delegation } from "../../src/core/delegation";
import { Relay } from "../../src/core/relay";
import { discover } from "../../src/main/discovery";

it.skipIf(process.env.RELAY_TEST_OLLAMA !== "1")(
  "coordinates local Qwen through installed Codex and OpenCode",
  async () => {
    const endpoint = "http://127.0.0.1:11434/v1";
    const id = "qwen2.5-coder:3b";
    const signal = AbortSignal.timeout(590000);
    const models = (await fetch("http://127.0.0.1:11434/api/tags", {
      redirect: "error",
      signal,
    }).then((r) => r.json())) as {
      models: { name: string; remote_host?: string }[];
    };
    expect(models.models.some((m) => m.name === id && !m.remote_host)).toBe(
      true,
    );
    const calls: string[] = [];
    const provider = new CompatibleProvider(
      endpoint,
      undefined,
      async (url, init) => {
        expect(init?.redirect).toBe("error");
        expect(new Headers(init?.headers).has("authorization")).toBe(false);
        if (init?.method === "GET") expect(url).toBe(endpoint + "/models");
        else {
          expect(url).toBe(endpoint + "/chat/completions");
          const body = JSON.parse(String(init?.body));
          expect(body.model).toBe(id);
          const input = JSON.parse(body.messages[0].content);
          expect(input.tools).toEqual([]);
          if (input.source || input.originalBeforeEdit) {
            const source =
              input.stage === "review"
                ? input.originalBeforeEdit
                : input.source;
            expect(source.text).toBe("export const increment = x => x - 1;");
            expect(JSON.stringify(input)).not.toMatch(/7741|7742/);
          }
          expect(input.context).toBeUndefined();
          calls.push(input.stage);
        }
        return fetch(url, init);
      },
    );
    const runtimes = {
      codex: discover(undefined, undefined, "codex"),
      opencode: discover(undefined, undefined, "opencode"),
    };
    const home = mkdtempSync(join(tmpdir(), "relay-ollama-team-"));
    const core = new Relay(home, "migrations");
    const agents = new Delegation(
      core,
      cliProviders(runtimes, [provider], false),
    );
    try {
      core.authority.setMode("Autopilot");
      core.run("INSERT INTO settings VALUES('singleWorker','1')");
      for (const name of ["Codex", "OpenCode"])
        await agents.discover(name, signal);
      const t = await agents.preview(
        {
          project: null,
          role: "auto",
          preferred: { provider: "Codex", id },
          goal: "Calculate 17 plus 25 and 9 times 7. Assign a separate task to each calculation. The final answer should contain just the two numbers in order, separated by a comma.",
        },
        signal,
      );
      await agents.dispatch(t.id, t.digest, signal, undefined, {
        provider: "OpenCode",
        id,
      });
      await vi.waitFor(() => expect(t.status).not.toBe("running"), {
        timeout: 600000,
        interval: 500,
      });
      console.log("Team calls", calls, t.log, t.coordination?.verdict);
      console.log("Review", t.coordination?.feedback, "Result", t.output);
      expect(t.status).toBe("completed");
      expect(t.coordination?.verdict).toBe("accepted");
      expect(calls.filter((c) => c === "work").length).toBeGreaterThanOrEqual(
        2,
      );
      expect(calls.at(-1)).toBe("review");
      expect(t.output.trim()).toMatch(/^42,\s*63$/);
      const root = join(home, "project"),
        file = join(root, "counter.js");
      const original = "export const increment = x => x - 1;";
      mkdirSync(root);
      writeFileSync(file, original);
      const project = (await core.handle({ op: "pick", args: {} }, root))
        .project!;
      const change = await agents.preview(
        {
          project,
          role: "auto",
          preferred: { provider: "Codex", id },
          file: "edit",
          goal: "Fix increment so it adds one to its argument. Keep the existing export.",
          check: {
            name: "increment",
            cases: [{ args: [7741], expected: 7742 }],
          },
        },
        signal,
        undefined,
        { project, file, expires: Date.now() + 60000 },
      );
      await agents.dispatch(change.id, change.digest, signal, undefined, {
        provider: "OpenCode",
        id,
      });
      await vi.waitFor(() => expect(change.status).not.toBe("running"), {
        timeout: 600000,
        interval: 500,
      });
      console.log("Local edit", change.log, change.coordination?.feedback);
      expect(change.coordination?.verdict).toBe("accepted");
      expect(change.edit?.results).toEqual(["passed"]);
      expect(readFileSync(file, "utf8")).toBe(original);
    } finally {
      agents.clear();
      core.db.close();
      rmSync(home, { recursive: true, force: true });
    }
  },
  620000,
);
