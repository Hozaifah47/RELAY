import { expect, it } from "vitest";
import { deviceConnections } from "../../scripts/login-opencode.mjs";

const saved = { type: "credential", id: "cred_test", method: "oauth" };
const entry = { id: "opencode", connections: [saved] };

it("rejects OAuth connections flagged by the provider or carrying unknown status", () => {
  for (const status of [
    {
      status: "needs_auth",
      message: "Sign in",
      url: "https://example.invalid/private",
    },
    { status: "unknown" },
    "needs_auth",
    null,
  ]) {
    expect(
      deviceConnections.safeParse([
        { ...entry, connections: [{ ...saved, status }] },
      ]).success,
    ).toBe(false);
  }
});

it("requires exactly one saved OpenCode Console OAuth connection", () => {
  expect(deviceConnections.safeParse([entry]).success).toBe(true);
  for (const list of [
    [],
    [entry, entry],
    [{ ...entry, id: "opencode-go" }],
    [{ ...entry, connections: [] }],
    [{ ...entry, connections: [saved, saved] }],
    [{ ...entry, connections: [{ ...saved, method: "key" }] }],
    [{ ...entry, connections: [{ ...saved, type: "env" }] }],
    [{ ...entry, connections: [{ ...saved, id: "" }] }],
  ]) {
    expect(deviceConnections.safeParse(list).success).toBe(false);
  }
});
