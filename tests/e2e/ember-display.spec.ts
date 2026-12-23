import { expect, test, type ElectronApplication } from "@playwright/test";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { launchDesktop } from "./harness";
import { physicalSetup, monitorRemoved } from "./physical-display";

// Never resize the session that started the suite.
function virtualDisplay(...args: string[]) {
  const { DISPLAY, XAUTHORITY, RELAY_XVFB_PID } = process.env;
  if (!RELAY_XVFB_PID || !/^\d+$/.test(RELAY_XVFB_PID))
    throw Error("Missing private Xvfb process");
  const server = readFileSync(
    "/proc/" + RELAY_XVFB_PID + "/cmdline",
    "utf8",
  ).split("\0");
  expect(basename(server[0])).toBe("Xvfb");
  expect(server.slice(1, 4)).toEqual([DISPLAY, "-auth", XAUTHORITY]);
  execFileSync("xrandr", args);
}

function geometry(app: ElectronApplication, id: number) {
  return app.evaluate(({ BrowserWindow, screen }, id) => {
    const windows = BrowserWindow.getAllWindows();
    const main = BrowserWindow.fromId(id)!;
    const overlay = windows.find((w) => w.id !== id);
    const window = main.getBounds();
    const display = screen.getDisplayMatching(window);
    const { x, y, width, height } = display.workArea;
    const bounds = overlay?.getBounds();
    return {
      displays: screen.getAllDisplays().length,
      displayId: display.id,
      workArea: display.workArea,
      overlay: bounds,
      x: display.bounds.x,
      scale: display.scaleFactor,
      width: display.bounds.width,
      minimized: main.isMinimized(),
      reachable:
        main.isVisible() &&
        window.y >= y &&
        window.y + 48 <= y + height &&
        Math.min(window.x + window.width, x + width) - Math.max(window.x, x) >=
          100,
      count: windows.length,
      visible: overlay?.isVisible(),
      focused: overlay?.isFocused(),
      aligned:
        bounds &&
        bounds.x === x &&
        bounds.y + bounds.height === y + height &&
        bounds.width === width &&
        bounds.height === 224,
    };
  }, id);
}

test("Ember tracks a private display resize at 125% scale", async () => {
  test.skip(!process.env.RELAY_XVFB_PID, "Needs a private Xvfb server");
  const home = await mkdtemp(join(tmpdir(), "relay-display-"));
  const { app, errors } = await launchDesktop(
    home,
    home,
    false,
    undefined,
    1.25,
  );
  try {
    const id = await app.evaluate(({ BrowserWindow }) => {
      const main = BrowserWindow.getAllWindows()[0];
      main.minimize();
      return main.id;
    });
    const check = (width: number) =>
      expect
        .poll(() => geometry(app, id))
        .toMatchObject({
          scale: 1.25,
          width,
          minimized: true,
          count: 2,
          visible: true,
          focused: false,
          aligned: true,
        });
    await check(1280);
    virtualDisplay(
      "--newmode",
      "1280x800",
      "83.50",
      "1280",
      "1352",
      "1480",
      "1680",
      "800",
      "803",
      "809",
      "831",
      "-hsync",
      "+vsync",
    );
    virtualDisplay("--addmode", "screen", "1280x800");
    try {
      virtualDisplay("--output", "screen", "--mode", "1280x800");
      await check(1024);
    } finally {
      virtualDisplay("--output", "screen", "--mode", "1600x950");
      virtualDisplay("--delmode", "screen", "1280x800");
      virtualDisplay("--rmmode", "1280x800");
    }
    await check(1280);
    await app.evaluate(
      ({ BrowserWindow }, id) => BrowserWindow.fromId(id)!.restore(),
      id,
    );
    await expect
      .poll(() => geometry(app, id))
      .toMatchObject({ count: 1, minimized: false, reachable: true });
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});

function checkPrivateXorg() {
  const { RELAY_XORG_PID, DISPLAY, XAUTHORITY } = process.env;
  if (
    !RELAY_XORG_PID ||
    !/^\d+$/.test(RELAY_XORG_PID) ||
    !DISPLAY ||
    !XAUTHORITY
  )
    throw Error("Missing private Xorg server");
  const args = readFileSync(
    "/proc/" + RELAY_XORG_PID + "/cmdline",
    "utf8",
  ).split("\0");
  expect(basename(args[0])).toBe("bwrap");
  const at = args.indexOf(XAUTHORITY);
  expect(args.slice(at - 1, at + 8)).toEqual([
    "--ro-bind",
    XAUTHORITY,
    "/auth",
    "--",
    "/usr/lib/xorg/Xorg",
    DISPLAY,
    "-auth",
    "/auth",
    "-config",
  ]);
  expect(
    execFileSync("xrandr", ["--listmonitors"], { encoding: "utf8" }),
  ).toContain("DUMMY0");
}

test("Ember follows a secondary Xorg monitor, removal and live scaling", async () => {
  test.skip(!process.env.RELAY_XORG_PID, "Needs a private dummy Xorg server");
  checkPrivateXorg();
  const home = await mkdtemp(join(tmpdir(), "relay-monitor-"));
  const settings = join(home, "xsettings");
  const configure = (scale: number) =>
    writeFile(
      settings,
      [
        "Gdk/WindowScalingFactor " + scale,
        "Gdk/UnscaledDPI 98304",
        "Xft/DPI " + scale * 98304,
        "",
      ].join("\n"),
    );
  await configure(1);
  const daemon = spawn("xsettingsd", ["-c", settings], {
    stdio: "ignore",
    env: {
      DISPLAY: process.env.DISPLAY,
      XAUTHORITY: process.env.XAUTHORITY,
      HOME: home,
      PATH: process.env.PATH,
    },
  });
  const expectScale = (factor: number) =>
    expect
      .poll(
        () =>
          spawnSync("dump_xsettings", [], { encoding: "utf8", timeout: 2000 })
            .stdout,
      )
      .toContain("Gdk/WindowScalingFactor " + factor);
  const monitor = (...args: string[]) => {
    checkPrivateXorg();
    execFileSync("xrandr", args);
  };
  try {
    await expectScale(1);
    monitor("--addmode", "DUMMY1", "1280x800");
    monitor(
      "--output",
      "DUMMY0",
      "--primary",
      "--mode",
      "1600x950",
      "--output",
      "DUMMY1",
      "--mode",
      "1280x800",
      "--right-of",
      "DUMMY0",
    );
    await expect
      .poll(() =>
        execFileSync("xrandr", ["--listmonitors"], { encoding: "utf8" }),
      )
      .toMatch(/DUMMY1 1280\/\d+x800\/\d+\+1600\+0/);
    const { app, errors } = await launchDesktop(home, home);
    try {
      await checkMonitorChanges(app, {
        remove: async () => monitor("--output", "DUMMY1", "--off"),
        scale: async (scale) => {
          await configure(scale);
          expect(daemon.kill("SIGHUP")).toBe(true);
          await expectScale(scale);
        },
      });
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    daemon.kill();
    await rm(home, { recursive: true, force: true });
  }
});

async function checkMonitorChanges(
  app: ElectronApplication,
  steps: {
    remove: () => Promise<void>;
    scale: (factor: number) => Promise<void>;
    physical?: boolean;
  },
) {
  const { id, primary, secondary, gpu } = await app.evaluate(
    ({ BrowserWindow, screen, app }) => {
      const win = BrowserWindow.getAllWindows()[0];
      const primary = screen.getPrimaryDisplay();
      const displays = screen.getAllDisplays();
      const secondary = displays.find((d) => d.id !== primary.id);
      if (
        displays.length !== 2 ||
        !secondary ||
        displays.some((d) => d.scaleFactor !== 1)
      )
        throw Error("Start with two extended displays at 100% scale.");
      const { x, y, width, height } = secondary.workArea;
      win.setBounds({
        x: x + 24,
        y: y + 16,
        width: Math.min(width - 48, 1100),
        height: Math.min(height - 32, 720),
      });
      return {
        id: win.id,
        primary: primary.id,
        secondary: secondary.id,
        gpu: app.getGPUFeatureStatus().gpu_compositing,
      };
    },
  );
  console.log("GPU compositing", gpu);
  const view = () => geometry(app, id);
  await expect
    .poll(view)
    .toMatchObject({ displays: 2, displayId: secondary, reachable: true });
  await app.evaluate(
    ({ BrowserWindow }, id) => BrowserWindow.fromId(id)!.minimize(),
    id,
  );
  const check = async (displays: number, scale: number) => {
    await expect
      .poll(view, { timeout: steps.physical ? 90000 : 5000 })
      .toMatchObject({
        displays,
        displayId: displays === 2 ? secondary : primary,
        ...(steps.physical
          ? {}
          : displays === 2
            ? { x: 1600, width: 1280 }
            : { x: 0, width: 1600 / scale }),
        scale,
        count: 2,
        minimized: true,
        visible: true,
        focused: false,
        aligned: true,
      });
    console.log("Ember display", await view());
  };
  await check(2, 1);
  await steps.remove();
  await check(1, 1);
  for (const scale of [2, 1]) {
    await steps.scale(scale);
    await check(1, scale);
  }
  await app.evaluate(
    ({ BrowserWindow }, id) => BrowserWindow.fromId(id)!.restore(),
    id,
  );
  await expect
    .poll(view)
    .toMatchObject({ count: 1, minimized: false, reachable: true });
}

test("Ember on two physical Xorg displays", async () => {
  test.skip(
    process.env.RELAY_TEST_PHYSICAL !== "1",
    "Requires an attended physical monitor check",
  );
  test.setTimeout(420000);
  const connected = physicalSetup();
  const home = await mkdtemp(join(tmpdir(), "relay-physical-"));
  try {
    const { app, errors } = await launchDesktop(
      home,
      home,
      false,
      undefined,
      "physical",
    );
    try {
      await checkMonitorChanges(app, {
        physical: true,
        remove: async () => {
          console.log(
            "Confirm Ember is visible on the secondary monitor. Unplug that monitor now.",
          );
          await expect
            .poll(() => monitorRemoved(connected), { timeout: 90000 })
            .toBe(true);
        },
        scale: async (factor) => {
          expect(monitorRemoved(connected)).toBe(true);
          console.log(
            "Confirm placement on the remaining display. Set desktop scale to " +
              factor * 100 +
              "% and keep the change.",
          );
        },
      });
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
    console.log(
      "Reconnect the monitor and restore your original layout and scale.",
    );
  }
});
