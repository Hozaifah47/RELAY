import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, readlinkSync } from "node:fs";
import { basename, join } from "node:path";
import { supportedDesktop } from "../../src/shared/companion";

export function requirePhysicalSession(env: NodeJS.ProcessEnv) {
  if (
    !supportedDesktop(process.platform, env) ||
    !/^:\d+(?:\.\d+)?$/.test(env.DISPLAY!) ||
    env.RELAY_XVFB_PID ||
    env.RELAY_XORG_PID ||
    env.RELAY_TEST_X11 ||
    env.RELAY_TEST_UNSANDBOXED === "1"
  )
    throw Error(
      "Use a local, composited Xorg login with the Chromium sandbox enabled. Wayland and private test displays cannot verify physical outputs.",
    );
}

export function activeConnectors(root = "/sys/class/drm") {
  return readdirSync(root)
    .filter((name) => {
      if (!/^card\d+-(?:eDP|DP|HDMI-A|DVI-[AID]|VGA|LVDS)-\d/.test(name))
        return false;
      const field = (key: string) =>
        readFileSync(join(root, name, key), "utf8").trim();
      return field("status") === "connected" && field("enabled") === "enabled";
    })
    .sort();
}

export function monitorRemoved(initial: string[], root = "/sys/class/drm") {
  const remaining = activeConnectors(root);
  if (remaining.length !== 1 || !initial.includes(remaining[0])) return false;
  const removed = initial.find((name) => name !== remaining[0]);
  return (
    !!removed &&
    readFileSync(join(root, removed, "status"), "utf8").trim() ===
      "disconnected"
  );
}

export function requirePhysicalOutputs(
  extensions: string,
  monitors: string,
  connectors: string[],
) {
  if (/\bXWAYLAND\b/.test(extensions))
    throw Error("XWayland cannot verify physical Xorg placement.");
  const outputs = monitors.trim().split("\n").slice(1);
  if (
    outputs.length !== 2 ||
    outputs.some(
      (line) =>
        !/\s(?:eDP|DP|DisplayPort|HDMI|DVI|VGA|LVDS)[-\d][\w-]*\s*$/.test(line),
    ) ||
    connectors.length !== 2
  )
    throw Error(
      "Connect two physical displays in extended mode. Both must be active in RandR and Linux DRM.",
    );
}

export function physicalSetup() {
  requirePhysicalSession(process.env);
  const query = (command: string, args: string[]) =>
    execFileSync(command, args, {
      encoding: "utf8",
      timeout: 5000,
      env: {
        DISPLAY: process.env.DISPLAY,
        XAUTHORITY: process.env.XAUTHORITY,
        HOME: process.env.HOME,
        PATH: "/usr/bin:/bin",
        GDK_BACKEND: "x11",
      },
    });
  const connectors = activeConnectors();
  requirePhysicalOutputs(
    query("xdpyinfo", ["-queryExtensions"]),
    query("xrandr", ["--listactivemonitors"]),
    connectors,
  );
  // The Composite extension alone does not establish that a compositor is running.
  const composited = query("/usr/bin/python3", [
    "-I",
    "-c",
    'import gi; gi.require_version("Gdk","3.0"); from gi.repository import Gdk; print(Gdk.Screen.get_default().is_composited())',
  ]);
  if (composited.trim() !== "True")
    throw Error("Enable compositing before checking Ember.");
  const drivers = connectors.map((name) =>
    basename(
      readlinkSync(join("/sys/class/drm", name.split("-")[0], "device/driver")),
    ),
  );
  console.log("Physical Xorg", {
    connectors,
    drivers,
    desktop: process.env.XDG_CURRENT_DESKTOP,
  });
  return connectors;
}
