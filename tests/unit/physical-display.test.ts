import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  activeConnectors,
  monitorRemoved,
  requirePhysicalOutputs,
  requirePhysicalSession,
} from "../e2e/physical-display";

it("rejects Wayland, forwarded displays, private servers and disabled sandboxing", () => {
  const desktop = { DISPLAY: ":1", XDG_SESSION_TYPE: "x11" };
  for (const override of [
    { XDG_SESSION_TYPE: "wayland" },
    { WAYLAND_DISPLAY: "wayland-0" },
    { DISPLAY: "localhost:10.0" },
    { RELAY_XVFB_PID: "123" },
    { RELAY_XORG_PID: "456" },
    { RELAY_TEST_X11: "1" },
    { RELAY_TEST_UNSANDBOXED: "1" },
  ])
    expect(() => requirePhysicalSession({ ...desktop, ...override })).toThrow(
      /local, composited Xorg/,
    );
});

it("requires native extended outputs in both RandR and DRM", () => {
  const outputs =
    "Monitors: 2\n 0: +*eDP-1 1920/340x1080/190+0+0  eDP-1\n 1: +HDMI-1 1280/300x800/185+1920+0  HDMI-1\n";
  const drm = ["card1-eDP-1", "card1-HDMI-A-1"];
  expect(() => requirePhysicalOutputs("Composite", outputs, drm)).not.toThrow();
  expect(() => requirePhysicalOutputs("XWAYLAND", outputs, drm)).toThrow();
  expect(() =>
    requirePhysicalOutputs("", outputs.replaceAll("HDMI-1", "DUMMY1"), drm),
  ).toThrow();
  expect(() => requirePhysicalOutputs("", outputs, drm.slice(0, 1))).toThrow();
  expect(() =>
    requirePhysicalOutputs("", outputs.split(" 1:")[0], drm),
  ).toThrow();
});

it("requires a disconnected connector and the original remaining output", () => {
  const root = mkdtempSync(join(tmpdir(), "relay-drm-"));
  const connector = (name: string, status: string, enabled: string) => {
    const dir = join(root, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "status"), status + "\n");
    writeFileSync(join(dir, "enabled"), enabled + "\n");
  };
  try {
    connector("card1-eDP-1", "connected", "enabled");
    connector("card1-HDMI-A-1", "connected", "enabled");
    connector("card1-Virtual-1", "connected", "enabled");
    const initial = activeConnectors(root);
    expect(initial).toEqual(["card1-HDMI-A-1", "card1-eDP-1"]);
    expect(monitorRemoved(initial, root)).toBe(false);
    connector("card1-HDMI-A-1", "connected", "disabled");
    expect(monitorRemoved(initial, root)).toBe(false);
    connector("card1-HDMI-A-1", "disconnected", "disabled");
    expect(monitorRemoved(initial, root)).toBe(true);
    connector("card1-eDP-1", "disconnected", "disabled");
    connector("card1-DP-2", "connected", "enabled");
    expect(monitorRemoved(initial, root)).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
