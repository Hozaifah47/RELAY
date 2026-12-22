import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import { Acp } from "../../src/core/adapters/acp";
import { CliBridge } from "../../src/core/adapters/cli-bridge";

function reviewed(scenario: string) {
  const bridge = new CliBridge("opencode");
  vi.spyOn(bridge, "start").mockImplementation(() =>
    spawn(
      process.execPath,
      [resolve("tests/fixtures/opencode-review.cjs"), scenario],
      {
        detached: true,
        stdio: "pipe",
        env: {},
        cwd: "/tmp",
      },
    ),
  );
  return new Acp(
    "OpenCode",
    "/tmp",
    { path: "/unused", version: "2.2.7" },
    bridge,
  );
}

it("accepts the reviewed OpenCode text once", async () => {
  const cli = reviewed("text");
  try {
    await cli.open();
    const events = [];
    for await (const event of cli.runTurn("text")) events.push(event);
    expect(events).toEqual([
      { kind: "message", text: "Reviewed" },
      { kind: "end", status: "completed" },
    ]);
    await expect(cli.runTurn("again").next()).rejects.toThrow();
  } finally {
    cli.close();
  }
});

it.each(["missing", "duplicate", "second model", "conflicting mode"])(
  "blocks %s OpenCode settings before dispatch",
  async (scenario) => {
    const cli = reviewed(scenario);
    try {
      await expect(cli.open()).rejects.toThrow();
      await expect(cli.runTurn("text").next()).rejects.toThrow();
    } finally {
      cli.close();
    }
  },
);

it.each([
  "mode",
  "model",
  "permission",
  "other session",
  "tool",
  "terminal",
  "image",
  "invalid",
  "extension",
  "partial",
])(
  "discards the reviewed OpenCode answer after an unexpected event (%s)",
  async (scenario) => {
    const cli = reviewed(scenario);
    try {
      await cli.open();
      await expect(cli.runTurn("text").next()).rejects.toThrow();
    } finally {
      cli.close();
    }
  },
);
