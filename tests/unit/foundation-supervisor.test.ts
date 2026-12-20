import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoreSupervisor } from "../../src/main/supervisor";
import { request, type Snapshot } from "../../src/shared/protocol";

class FakeCore extends EventEmitter {
  sent: Array<{ id: string; op: string }> = [];
  postMessage(data: { id: string; op: string }) {
    this.sent.push(data);
  }
  kill = vi.fn(() => true);
  answer(i = 0, value: unknown = {}) {
    const state: Snapshot = {
      project: null,
      root: "",
      projects: [],
      sources: [],
      excluded: [],
      history: [],
      current: null,
      bytes: 0,
    };
    this.emit("message", {
      id: this.sent[i].id,
      ok: true,
      data: { ...state, ...Object(value) },
    });
  }
}
const read = { op: "snapshot", args: {} } as const;
function setup(capacity = 32) {
  const children: FakeCore[] = [];
  const supervisor = new CoreSupervisor(
    () => {
      const child = new FakeCore();
      children.push(child);
      return child;
    },
    100,
    capacity,
  );
  return { supervisor, children };
}
afterEach(() => vi.useRealTimers());
describe("supervised utility", () => {
  it("accepts a runtime batch only for the matching poll", async () => {
    const { supervisor, children } = setup();
    const first = supervisor.batch();
    const child = children[0];
    child.emit("message", {
      id: child.sent[0].id,
      ok: "batch",
      data: { project: null, cli: [] },
    });
    await expect(first).resolves.toEqual({ project: null, cli: [] });
    const second = supervisor.invoke(read);
    child.emit("message", {
      id: child.sent[1].id,
      ok: "batch",
      data: { project: null },
    });
    await expect(second).rejects.toThrow("Mismatched");
  });
  it("matches concurrent replies and ignores stale and duplicate results", async () => {
    const { supervisor, children } = setup();
    const one = supervisor.invoke(read),
      two = supervisor.invoke(read);
    const child = children[0];
    expect(children).toHaveLength(1);
    child.answer(1, { bytes: 2 });
    child.answer(1, { bytes: 99 });
    child.answer(0, { bytes: 1 });
    expect((await one).bytes).toBe(1);
    expect((await two).bytes).toBe(2);
    supervisor.shutdown();
    expect(child.kill).toHaveBeenCalledTimes(1);
    await expect(supervisor.invoke(read)).rejects.toThrow("shutting down");
  });
  it("rejects interrupted writes and starts fresh only after the previous child exits", async () => {
    const { supervisor, children } = setup();
    const effect = supervisor.invoke({ op: "launchCalculator", args: {} });
    children[0].emit("exit", 1);
    await expect(effect).rejects.toThrow("reconcile");
    expect(children).toHaveLength(1);
    const fresh = supervisor.invoke(read);
    children[0].emit("exit", 1);
    children[0].answer(0, { bytes: 123 });
    children[1].answer(0, { bytes: 10 });
    expect((await fresh).bytes).toBe(10);
    expect(children[1].sent.map((m) => m.op)).toEqual(["snapshot"]);
  });
  it("rejects invalid replies, drains pending work and refuses overlapping restarts", async () => {
    const { supervisor, children } = setup();
    const one = supervisor.invoke(read),
      two = supervisor.invoke(read);
    children[0].answer(0, { history: "invalid" });
    await expect(one).rejects.toThrow("Invalid reply");
    await expect(two).rejects.toThrow("Invalid reply");
    expect(children[0].kill).toHaveBeenCalledOnce();
    await expect(supervisor.invoke(read)).rejects.toThrow("shutting down");
    expect(children).toHaveLength(1);
    children[0].emit("exit");
    const retry = supervisor.invoke(read);
    children[1].emit("message", { fatal: "storage" });
    await expect(retry).rejects.toThrow("profile");
  });
  it("times out a stalled process and clears timers on shutdown", async () => {
    vi.useFakeTimers();
    const { supervisor, children } = setup();
    const one = supervisor.invoke(read);
    vi.advanceTimersByTime(101);
    await expect(one).rejects.toThrow("timed out");
    expect(children[0].kill).toHaveBeenCalledOnce();
    children[0].emit("exit");
    const two = supervisor.invoke(read);
    supervisor.shutdown();
    await expect(two).rejects.toThrow("closing");
    expect(vi.getTimerCount()).toBe(0);
  });
  it("reserves space for cancellation when the queue is full", async () => {
    const { supervisor, children } = setup(1);
    const one = supervisor.invoke(read);
    await expect(supervisor.invoke(read)).rejects.toThrow("busy");
    const stop = supervisor.invoke({ op: "stop", args: {} });
    expect(children[0].sent.map((m) => m.op)).toEqual(["snapshot", "stop"]);
    children[0].answer(0);
    children[0].answer(1);
    await Promise.all([one, stop]);
  });
  it("rejects malformed transport fields before launching the utility", async () => {
    const { supervisor, children } = setup();
    await expect(
      supervisor.invoke({ ...read, folder: "/outside" }),
    ).rejects.toThrow();
    await expect(
      supervisor.invoke({ ...read, grant: "day" }),
    ).rejects.toThrow();
    for (const extra of [
      { op: "exec" },
      { op: "toString" },
      { op: "grantCalculator" },
      { op: "pick", folder: "../x" },
      { op: "plan", args: {} },
      { args: { shell: true } },
      { unexpected: "value" },
    ]) {
      expect(
        request.safeParse({ id: randomUUID(), ...read, ...extra }).success,
      ).toBe(false);
    }
    expect(children).toHaveLength(0);
  });
});
