import { it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Relay } from "../../src/core/relay";
import {
  DeviceRegistry,
  eligible,
  type Demand,
} from "../../src/core/infrastructure/devices";
import { policy } from "../../src/shared/devices";
const metrics = {
  os: "linux",
  arch: "x64",
  cores: 4,
  totalMB: 8000,
  freeMB: 4000,
  load: 0.2,
  providers: ["test"],
  tools: ["git"],
  idleSeconds: 600,
  onBattery: false,
};
const job: Demand = {
  category: "maintenance",
  project: "alpha",
  memoryMB: 512,
  provider: "test",
  tools: ["git"],
};
let dir: string, db: Relay, r: DeviceRegistry, now: number;
function open() {
  db = new Relay(dir, "migrations");
  r = new DeviceRegistry(
    db,
    () => metrics,
    () => now,
  );
}
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "relay-device-"));
  now = 100000;
  open();
});
afterEach(() => {
  db.db.close();
  rmSync(dir, { recursive: true, force: true });
});
it("persists local policy and fences uncertain work across restart", () => {
  const id = r.localId;
  expect(r.select(job)).toBeUndefined();
  r.configure(id, { policy: policy.parse({ idleSharing: true }) });
  const first = r.acquire("a", job)!;
  db.db.close();
  open();
  now += 61000;
  expect(r.localId).toBe(id);
  expect(r.acquire("a", job)).toBeUndefined();
  expect(r.finish(first)).toBe(false);
  const next = r.acquire("a", job)!;
  expect(r.finish(first)).toBe(false);
  r.configure(id, { state: "draining" });
  expect(r.select(job)).toBeUndefined();
  expect(r.finish(next)).toBe(true);
});
it("requires trusted pairing, project consent, capabilities and a fresh heartbeat", async () => {
  const { id } = r.register("Worker");
  const request = { ...job, deviceId: id, localOnly: false };
  await expect(r.pair(id, async () => false)).rejects.toThrow();
  expect(() => r.heartbeat(id, 0, metrics)).toThrow();
  const old = await r.pair(id, async () => true);
  const epoch = r.configure(id, {
    state: "enabled",
    projects: ["alpha"],
    roles: ["worker"],
    policy: policy.parse({ idleSharing: true }),
  });
  expect(() => r.heartbeat(id, old, metrics)).toThrow();
  r.heartbeat(id, epoch, metrics);
  expect(r.select({ ...request, project: "other" })).toBeUndefined();
  expect(r.select({ ...request, tools: ["other"] })).toBeUndefined();
  expect(r.select({ ...request, localOnly: undefined })).toBeUndefined();
  expect(r.select(request)).toBe(id);
  now += 30001;
  expect(r.select(request)).toBeUndefined();
  r.heartbeat(id, epoch, metrics);
  const attempt = r.acquire("a", request)!;
  r.revoke(id);
  expect(() => r.remove(id)).toThrow();
  expect(r.finish(attempt)).toBe(false);
  r.remove(id);
  expect(r.list().devices).toHaveLength(1);
});
it("stops borrowing on activity, missing metrics, power and resource pressure", () => {
  const d = {
    ...r.local,
    policy: policy.parse({
      idleSharing: true,
      mode: "overnight",
      maxTemperature: 78,
      minimumBattery: 30,
    }),
  };
  const night = new Date(2026, 4, 2, 23).getTime();
  const s = { ...metrics, temperature: 48, battery: 90 };
  expect(eligible(d, s, job, night)).toBe(true);
  expect(eligible(d, s, job, new Date(2026, 4, 2, 6).getTime())).toBe(false);
  for (const change of [
    { idleSeconds: 599 },
    { onBattery: true },
    { battery: 29 },
    { temperature: undefined },
    { temperature: 79 },
    { freeMB: 1500 },
    { load: 2 },
  ])
    expect(eligible(d, { ...s, ...change }, job, night)).toBe(false);
  for (const change of [
    { memoryMB: -1 },
    { durationSeconds: 901 },
    { gpuMB: 1 },
    { diskMB: 1 },
  ])
    expect(eligible(d, s, { ...job, ...change }, night)).toBe(false);
});

it("worker restrictions survive task overrides and policy withdrawals fence results", async () => {
  const { id } = r.register("Worker");
  await r.pair(id, async () => true);
  const request = {
    ...job,
    deviceId: id,
    localOnly: false,
    mode: "balanced" as const,
  };
  now = new Date(2026, 4, 2, 12).getTime();
  let epoch = r.configure(id, {
    state: "enabled",
    projects: ["alpha"],
    roles: ["worker"],
    policy: policy.parse({ mode: "overnight", idleSharing: true }),
  });
  r.heartbeat(id, epoch, metrics);
  expect(r.select(request)).toBeUndefined();
  epoch = r.configure(id, {
    policy: policy.parse({ mode: "eco", idleSharing: true }),
  });
  r.heartbeat(id, epoch, metrics);
  const lease = r.acquire("one", request)!;
  expect(r.acquire("two", request)).toBeUndefined();
  r.configure(id, { policy: policy.parse({ idleSharing: false }) });
  expect(r.finish(lease)).toBe(false);
});

it.runIf(process.platform === "linux")(
  "only recovers host calls with confirmed owner exit",
  () => {
    const local = r.acquireCall("managed", "alpha", 60)!;
    const graph = r.acquire("graph", { ...job, category: "coding" })!;
    expect(local.localCall?.pid).toBe(process.pid);
    db.db.close();
    open();
    r.reconcileLocalCalls();
    expect(r.list().leases).toHaveLength(2);
    r.reconcileLocalCalls(() => true);
    expect(r.list().leases).toEqual([graph]);
    expect(r.finish(local)).toBe(false);
  },
);

it("distinguishes a remote routing candidate from a manual assignment", async () => {
  const { id } = r.register("Manual worker");
  await r.pair(id, async () => true);
  const epoch = r.configure(id, {
    state: "enabled",
    projects: ["alpha"],
    roles: ["worker"],
    policy: policy.parse({ mode: "manual", idleSharing: true }),
  });
  r.heartbeat(id, epoch, metrics);
  const demand: Demand = {
    ...job,
    candidateId: id,
    localOnly: false,
    mode: "balanced",
  };
  expect(r.select(demand)).toBeUndefined();
  expect(r.select({ ...demand, deviceId: id })).toBe(id);
});
