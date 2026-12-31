import { describe, expect, it } from "vitest";
import { AgentRegistry } from "../../src/core/orchestrator/registry";
import type { ExecutionState } from "../../src/shared/execution";

function discovery(model = "small"): ExecutionState {
  return {
    status: "connected",
    preference: "prefer-t3",
    capabilities: ["providers"],
    providers: [
      {
        id: "first",
        name: "provider",
        auth: "signed in",
        verified: true,
        available: true,
        remaining: 0.8,
        models: [model],
      },
    ],
  };
}

function setup() {
  const registry = new AgentRegistry();
  const [profile] = registry.syncFromExecutionState(discovery());
  const first = registry.register({
    ...profile,
    verifiedAccountId: "opaque",
    deviceId: "host",
    costClass: "included",
  });
  const alias = registry.register({
    ...first,
    accountId: "second",
    agentId: "alias",
    deviceId: "other",
    concurrencyLimit: 2,
  });
  return { registry, first, alias };
}

describe("AgentRegistry account identity", () => {
  it("shares the strictest capacity across verified aliases and unverified profile duplicates in both directions", () => {
    const { registry, first, alias } = setup();
    const duplicate = registry.register({
      ...alias,
      agentId: "duplicate",
      verifiedAccountId: undefined,
    });
    expect(registry.acquire(duplicate.agentId, "a")).toBe(true);
    expect(registry.acquire(first.agentId, "b")).toBe(false);
    registry.release(duplicate.agentId, "a", "small", "succeeded", 1);
    expect(registry.acquire(first.agentId, "b")).toBe(true);
    expect(registry.acquire(duplicate.agentId, "c")).toBe(false);
    expect(duplicate.verifiedAccountId).toBeUndefined();
  });

  it("does not split a profile when its records disagree on verified identity", () => {
    const { registry, first } = setup();
    const changed = registry.register({
      ...first,
      agentId: "changed",
      verifiedAccountId: "different",
    });
    expect(registry.acquire(first.agentId, "a")).toBe(true);
    expect(registry.acquire(changed.agentId, "b")).toBe(false);
  });

  it("retains host metadata when a catalog refreshes its models", () => {
    const registry = new AgentRegistry();
    const catalog = {
      provider: "Local" as const,
      profile: true,
      status: "ready" as const,
      limits: [],
      models: [
        {
          id: "one",
          label: "One",
          provider: "Local" as const,
          role: "light" as const,
          capabilities: ["text" as const],
        },
      ],
    };
    const [local] = registry.syncFromCatalogs([catalog]);
    const metadata = {
      verifiedAccountId: "local_id",
      deviceId: "desktop",
      costClass: "local" as const,
    };
    registry.register({ ...local, ...metadata });
    catalog.models[0].id = "two";
    const [updated] = registry.syncFromCatalogs([catalog]);
    expect(updated).toMatchObject({ ...metadata, models: [{ id: "two" }] });
  });

  it("keeps provider namespaces and independent unverified profiles separate", () => {
    const { registry, first } = setup();
    const other = registry.register({
      ...first,
      agentId: "other",
      providerId: "other",
    });
    const unknowns = ["opaque", "unknown"].map((id) =>
      registry.register({
        ...first,
        accountId: id,
        agentId: id,
        verifiedAccountId: undefined,
      }),
    );
    expect(registry.acquire(first.agentId, "a")).toBe(true);
    expect(registry.acquire(other.agentId, "b")).toBe(true);
    for (const agent of unknowns) {
      expect(agent.verifiedAccountId).toBeUndefined();
      expect(registry.acquire(agent.agentId, agent.agentId)).toBe(true);
    }
  });

  it("retains active reservations and host metadata during discovery", () => {
    const { registry, first, alias } = setup();
    expect(
      registry.acquire(first.agentId, "a", 1, {
        memoryMB: 75,
        testRunner: true,
        isLocal: false,
      }),
    ).toBe(true);
    expect(() =>
      registry.register({ ...first, verifiedAccountId: undefined }),
    ).toThrow("busy");
    const [updated] = registry.syncFromExecutionState(discovery("new"));
    expect(updated).toMatchObject({
      verifiedAccountId: "opaque",
      deviceId: "host",
      costClass: "included",
      models: [{ id: "new" }],
    });
    expect(registry.activeResources()).toMatchObject({
      reservedMemoryMB: 75,
      activeTestRunners: 1,
    });
    expect(registry.acquire(alias.agentId, "b")).toBe(false);
    registry.release(first.agentId, "a", "small", "succeeded", 1);
    expect(registry.acquire(alias.agentId, "b")).toBe(true);
  });

  it("honors the longest cooldown through refresh and late alias registration", () => {
    const { registry, first, alias } = setup();
    registry.markUsageLimited(first.agentId, "limited", 50, 10);
    expect(alias.usageLimit.state).toBe("exhausted");
    registry.markUsageLimited(alias.agentId, "limited", 5, 20);
    const [updated] = registry.syncFromExecutionState(discovery(), 30);
    registry.register({ ...updated, usageLimit: { state: "ok" } });
    registry.register({
      ...updated,
      agentId: "late",
      accountId: "third",
      usageLimit: { state: "ok" },
    });
    expect(registry.availableAgents(59)).toEqual([]);
    expect(registry.acquire("late", "a", 59)).toBe(false);
    expect(registry.acquire("late", "a", 60)).toBe(true);
  });

  it("keeps authentication failures within the affected profile", () => {
    const { registry, first, alias } = setup();
    const duplicate = registry.register({
      ...first,
      agentId: "copy",
      verifiedAccountId: undefined,
    });
    registry.markAuthFailed(first.agentId);
    expect(duplicate.authStatus).toBe("unauthenticated");
    expect(registry.acquire(duplicate.agentId, "a")).toBe(false);
    expect(registry.acquire(alias.agentId, "b")).toBe(true);
  });
});

it("cannot detach an idle alias while its peer holds an account", () => {
  const { registry, first, alias } = setup();
  expect(registry.acquire(first.agentId, "a")).toBe(true);
  registry.register({ ...alias, verifiedAccountId: undefined });
  expect(registry.acquire(alias.agentId, "b")).toBe(false);
  expect(() =>
    registry.register({ ...alias, verifiedAccountId: "different" }),
  ).toThrow("Reconcile");
  expect(registry.unregister(alias.agentId)).toBe(false);
});
