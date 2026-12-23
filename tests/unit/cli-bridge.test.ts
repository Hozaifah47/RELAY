import { expect, it } from "vitest";
import { checkRequest } from "../../src/core/adapters/cli-bridge";
import {
  CliModelProvider,
  cliProviders,
} from "../../src/core/adapters/cli-provider";
import { CompatibleProvider } from "../../src/core/adapters/compatible";

it("restricts the private model interface to the reviewed input and model", () => {
  const base = { stream: true, model: "reviewed" };
  const codex = {
    ...base,
    input: [
      { role: "user", content: [{ type: "input_text", text: "approved" }] },
    ],
  };
  const acp = {
    ...base,
    tool_choice: "none",
    messages: [
      { role: "system" },
      { role: "user", content: "approved" },
      { role: "assistant" },
    ],
  };
  for (const [name, body] of [
    ["codex", codex],
    ["opencode", acp],
  ] as const) {
    expect(() => checkRequest(name, body, "approved")).not.toThrow();
    expect(() => checkRequest(name, body, "changed")).toThrow();
    expect(() =>
      checkRequest(name, { ...body, model: "other" }, "approved"),
    ).toThrow();
    expect(() =>
      checkRequest(name, { ...body, stream: false }, "approved"),
    ).toThrow();
  }
  expect(() =>
    checkRequest("opencode", { ...acp, tool_choice: "auto" }, "approved"),
  ).toThrow();
  expect(() =>
    checkRequest("codex", { ...codex, input: [] }, "approved"),
  ).toThrow();
});
it("rejects an external endpoint for either local CLI", () => {
  const remote = new CompatibleProvider("https://example.org/v1");
  for (const name of ["codex", "opencode"] as const)
    expect(
      () =>
        new CliModelProvider(
          {
            name,
            installation: { version: "1.0.0", path: "/bin/agent" },
            backing: "Local",
          },
          remote,
        ),
    ).toThrow();
});

it("requires opt-in, an installed runtime and a keyed HTTPS service for API tasks", () => {
  const installed = {
    codex: { version: "1.0.0", path: "/bin/codex" },
    opencode: { version: "2.2.7", path: "/bin/opencode" },
  };
  const local = new CompatibleProvider("http://127.0.0.1:11434/v1");
  const unkeyed = new CompatibleProvider("https://example.invalid/v1");
  const value = crypto.randomUUID();
  const remote = new CompatibleProvider("https://example.invalid/v1", value);
  const names = (enable: boolean) =>
    cliProviders(installed, [remote, local, unkeyed], enable).map(
      (p) => p.initial.provider,
    );
  expect(names(false)).toEqual(["Codex", "OpenCode"]);
  expect(names(true)).toEqual([
    "Codex-API",
    "Codex",
    "OpenCode-API",
    "OpenCode",
  ]);
  expect(cliProviders(installed, [], true)).toEqual([]);
  expect(cliProviders({}, [remote], true)).toEqual([]);
  expect(JSON.stringify(remote)).not.toContain(value);
  expect(() => remote.checkText("prefix " + value)).toThrow();
  expect(
    () =>
      new CliModelProvider(
        { name: "codex", installation: installed.codex, backing: "Compatible" },
        unkeyed,
      ),
  ).toThrow();
});

it("blocks a reflected API credential split over response fragments", async () => {
  const value = crypto.randomUUID();
  const service = new CompatibleProvider(
    "https://example.invalid/v1",
    value,
    async () => {
      const messages = ["answer " + value.slice(0, 15), value.slice(15)];
      return new Response(
        messages
          .map(
            (content) =>
              "data: " +
              JSON.stringify({ choices: [{ delta: { content } }] }) +
              "\n\n",
          )
          .join(""),
      );
    },
  );
  const agent = service.create({
    provider: "Compatible",
    id: "sample",
    label: "sample",
    role: "light",
    capabilities: ["text", "stream"],
  });
  const turn = agent.runTurn("Hello")[Symbol.asyncIterator]();
  expect((await turn.next()).value).toEqual({
    kind: "message",
    text: "answer ",
  });
  await expect(turn.next()).rejects.toMatchObject({
    kind: "sensitive content",
  });
  agent.close();
});
