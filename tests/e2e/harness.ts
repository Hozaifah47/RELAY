import { _electron as electron, expect } from "@playwright/test";
import { join, resolve } from "node:path";

// Never pass provider credentials or a real app profile to desktop tests.
export async function launchDesktop(
  home: string,
  notes: string,
  localCli = false,
  modelPort?: number | { reviewKey: string },
  display?: 1.25 | "physical",
) {
  const begin = Date.now();
  const app = await electron.launch({
    executablePath: process.env.RELAY_BINARY,
    args: [
      ...(process.env.RELAY_BINARY
        ? []
        : [
            resolve(
              process.env.RELAY_TEST_ACCEPTANCE === "1"
                ? ".cache/acceptance/main/index.js"
                : ".",
            ),
          ]),
      "--user-data-dir=" + join(home, "profile"),
      ...(display === "physical" ? [] : ["--disable-gpu"]),
      ...(typeof display === "number"
        ? ["--force-device-scale-factor=" + display]
        : []),
    ],
    env: {
      HOME: home,
      ...(typeof modelPort === "object"
        ? {
            RELAY_CLI_API: "1",
            RELAY_COMPATIBLE_URL: "https://example.invalid/v1",
            RELAY_COMPATIBLE_KEY: modelPort.reviewKey,
          }
        : modelPort
          ? { RELAY_COMPATIBLE_URL: "http://127.0.0.1:" + modelPort + "/v1" }
          : {}),
      DISPLAY: process.env.DISPLAY!,
      XDG_SESSION_TYPE:
        display === "physical" || process.env.RELAY_TEST_X11 === "1"
          ? "x11"
          : "wayland",
      XAUTHORITY:
        process.env.XAUTHORITY || join(process.env.HOME!, ".Xauthority"),
      PATH: (localCli ? join(home, ".local/bin") + ":" : "") + "/usr/bin:/bin",
      XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR!,
    },
    chromiumSandbox: process.env.RELAY_TEST_UNSANDBOXED !== "1",
    timeout: 15000,
  });
  try {
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await app.evaluate(({ dialog, BrowserWindow }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      });
      BrowserWindow.getAllWindows()[0].setContentSize(1366, 768);
    }, notes);
    await expect(page.getByLabel("Mission goal")).toBeVisible({
      timeout: 10000,
    });
    const readyMs = Date.now() - begin;
    console.log("Ready ms", readyMs);
    expect(await page.evaluate(() => typeof window.require)).toBe("undefined");
    return { app, page, errors, readyMs };
  } catch (error) {
    await app.close();
    throw error;
  }
}
