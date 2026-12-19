import { test, expect } from "@playwright/test";
import {
  copyFile,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { discover } from "../../src/main/discovery";
import { launchDesktop } from "./harness";

test("manages two installed CLI sessions with no account access", async ({}, info) => {
  test.skip(
    process.env.RELAY_TEST_CLI !== "1",
    "Requires isolated CLI installations",
  );
  const home = await mkdtemp(resolve(".cache/relay-cli-ui-"));
  try {
    // Only the executables and minimal package metadata enter the disposable profile.
    const local = join(home, ".local");
    await mkdir(join(local, "bin"), { recursive: true });
    for (const name of ["codex", "opencode"] as const) {
      const runtime = discover(undefined, undefined, name);
      if (!runtime) throw Error("Missing " + name);
      const pkg = name === "codex" ? "@openai/codex" : "@opencode/cli";
      const root = join(local, "lib/node_modules", pkg);
      const entry = join(
        root,
        "bin",
        name === "codex" ? "codex.js" : "opencode.exe",
      );
      const binary =
        name === "codex"
          ? join(
              root,
              "node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex",
            )
          : entry;
      await mkdir(dirname(entry), { recursive: true });
      await mkdir(dirname(binary), { recursive: true });
      if (entry !== binary) await writeFile(entry, "");
      await copyFile(runtime.path, binary);
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({ name: pkg, version: runtime.version }),
      );
      await symlink(entry, join(local, "bin", name));
    }
    const { app, page, errors } = await launchDesktop(home, home, true);
    try {
      const main = page.locator("main");
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).first().click();
      await page.keyboard.press("F2");
      await main.getByText(/Installed CLI sessions/).press("Enter");
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({
          response: 0,
          checkboxChecked: false,
        });
      });
      await click("Launch Codex");
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      await expect(main.getByText(/idle/)).toHaveCount(2);
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async (
          _win,
          options?: Electron.MessageBoxOptions,
        ) => {
          if (!options?.detail?.includes("disposable session"))
            throw Error("Unexpected approval");
          return { response: 1, checkboxChecked: false };
        };
      });
      await click("Launch Codex");
      await click("Launch OpenCode");
      await expect(main.getByText(/^ready ·/)).toHaveCount(2, {
        timeout: 16000,
      });
      await main.evaluate((el) => (el.scrollTop = 0));
      await page.screenshot({ path: info.outputPath("cli-1366.png") });
      for (const [w, h] of [
        [1024, 700],
        [360, 620],
      ]) {
        await app.evaluate(
          ({ BrowserWindow }, [w, h]) =>
            BrowserWindow.getAllWindows()[0].setContentSize(w, h),
          [w, h],
        );
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(w);
        await main
          .getByRole("button", { name: "Stop OpenCode" })
          .scrollIntoViewIfNeeded();
        expect(
          await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        await page.screenshot({ path: info.outputPath("cli-" + w + ".png") });
      }
      await click("Stop Codex");
      await expect(main.getByText(/^ready ·/)).toHaveCount(1);
      await click("Stop");
      await expect(main.getByText(/^stopped ·/)).toHaveCount(2);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
