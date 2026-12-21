import { expect, it } from "vitest";
import { checkRequest } from "../../src/core/adapters/cli-bridge";
import { LocalCliProvider } from "../../src/core/adapters/local-cli";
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
        new LocalCliProvider(
          {
            name,
            installation: { version: "1.0.0", path: "/bin/agent" },
            backing: "Local",
          },
          remote,
        ),
    ).toThrow();
});
