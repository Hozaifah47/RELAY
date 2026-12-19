import { describe, it, expect, vi } from "vitest";
import { EventEmitter } from "node:events";
import {
  companionSettings,
  defaultCompanion,
  supportedDesktop,
} from "../../src/shared/companion";
import { CoreSupervisor } from "../../src/main/supervisor";
import { validate } from "../../src/shared/protocol";
describe("Ember", () => {
  it("accepts the supplied five settings only", () => {
    expect(validate("saveCompanion", defaultCompanion).args).toEqual(
      defaultCompanion,
    );
    for (const extra of [
      { mode: "demo" },
      { path: "file" },
      { event: "review" },
      { updates: 1 },
      { corner: "other" },
    ])
      expect(() =>
        companionSettings.parse({ ...defaultCompanion, ...extra }),
      ).toThrow();
  });
  it("requires X11 and never assumes XWayland means Xorg", () => {
    const desktop = { DISPLAY: ":90", XDG_SESSION_TYPE: "x11" };
    expect(supportedDesktop("linux", desktop)).toBe(true);
    expect(
      supportedDesktop("linux", { ...desktop, WAYLAND_DISPLAY: "wayland-0" }),
    ).toBe(false);
    expect(
      supportedDesktop("linux", { ...desktop, XDG_SESSION_TYPE: "wayland" }),
    ).toBe(false);
    expect(supportedDesktop("linux", {})).toBe(false);
    expect(supportedDesktop("darwin", desktop)).toBe(false);
  });
  it("routes fixed worker states only and rejects private payloads", async () => {
    const process = Object.assign(new EventEmitter(), {
      kill: vi.fn(() => true),
      postMessage: vi.fn(),
    });
    const host = new CoreSupervisor(() => process);
    const update = (host.onActivity = vi.fn());
    const pending = host.invoke({ op: "snapshot", args: {} });
    process.emit("message", { activity: "working" });
    process.emit("message", { activity: "review", path: "private" });
    await expect(pending).rejects.toThrow("Invalid reply");
    expect(update.mock.calls).toEqual([["working"]]);
  });
});
