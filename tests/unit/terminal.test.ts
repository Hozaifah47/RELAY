import { it, expect } from "vitest";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaults, parse, routes } from "../../src/renderer/terminal";
import { validate } from "../../src/shared/protocol";
import { Relay } from "../../src/core/relay";

it("recognizes only the declared commands and treats goal text as data", () => {
  for (const [command, view] of Object.entries(routes))
    expect(parse(command)).toEqual({ kind: "view", view });
  expect(parse("/stop")).toEqual({ kind: "stop" });
  expect(parse("/team Review this goal")).toEqual({
    kind: "team",
    text: "Review this goal",
  });
  expect(parse("/attach")).toEqual({ kind: "attach" });
  expect(parse("@codex check notes")).toEqual({
    kind: "draft",
    text: "check notes",
  });
  for (const line of [
    "@other do it",
    "/bin/sh",
    "/stop ; echo test",
    "/unknown",
    "@codex",
    "",
  ])
    expect(parse(line).kind).toEqual("error");
  expect(parse("echo hello && ls")).toEqual({
    kind: "plan",
    text: "echo hello && ls",
  });
});
it("keeps only validated layout preferences scoped to an authorized folder", async () => {
  const home = mkdtempSync(join(tmpdir(), "relay-layout-"));
  let relay = new Relay(home, "migrations");
  try {
    const pick = async (name: string) => {
      const folder = join(home, name);
      mkdirSync(folder);
      return (await relay.handle({ op: "pick", args: {} }, folder)).project!;
    };
    const project = await pick("first");
    const layout = {
      ...defaults,
      view: "Memory",
      zoom: 120,
      dock: 218,
    } as const;
    for (const change of [
      { dock: 0 },
      { zoom: 350 },
      { filter: "secret" },
      { query: "secret" },
      { view: "shell" },
    ])
      expect(() =>
        validate("saveLayout", { project, layout: { ...layout, ...change } }),
      ).toThrow();
    const command = validate("saveLayout", { project, layout });
    await relay.handle(command);
    await pick("second");
    expect(relay.view().layout).toBeUndefined();
    await expect(relay.handle(command)).rejects.toThrow("scope");
    await relay.handle({ op: "select", args: { project } });
    relay.db.close();
    relay = new Relay(home, "migrations");
    expect(relay.view().layout).toEqual(layout);
    await relay.handle({ op: "revoke", args: { project } });
    expect(
      relay.rows("SELECT * FROM settings WHERE key=?", "layout:" + project),
    ).toEqual([]);
  } finally {
    relay.db.close();
    rmSync(home, { recursive: true, force: true });
  }
});
