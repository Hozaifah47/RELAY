import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { launchDesktop } from "./harness";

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

test("Ember tracks a private display resize at 125% scale", async () => {
  test.skip(process.env.RELAY_TEST_X11 !== "1", "Needs a private Xvfb server");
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
    const geometry = () =>
      app.evaluate(({ BrowserWindow, screen }, id) => {
        const windows = BrowserWindow.getAllWindows();
        const main = BrowserWindow.fromId(id)!;
        const overlay = windows.find((w) => w.id !== id);
        const display = screen.getDisplayMatching(main.getBounds());
        const { x, y, width, height } = display.workArea;
        const bounds = overlay?.getBounds();
        return {
          scale: display.scaleFactor,
          width: display.bounds.width,
          minimized: main.isMinimized(),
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
    const check = (width: number) =>
      expect.poll(geometry).toMatchObject({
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
    await expect.poll(geometry).toMatchObject({ count: 1, minimized: false });
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
