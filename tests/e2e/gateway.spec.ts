import { test, expect } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("reviews exact model requests, requires consent, cancels and separates usage", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-model-ui-"));
  const { app, page, errors } = await launchDesktop(home, home);
  try {
    page.setDefaultTimeout(6000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const main = page.locator("main");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const click = (name: string) => button(name).click();
    await page.keyboard.press("F2");
    await main.getByText(/Installed CLI sessions/).press("Enter");
    await expect(button("Launch Codex")).toBeDisabled();
    await expect(button("Launch OpenCode")).toBeDisabled();
    await main.getByText(/Installed CLI sessions/).click();
    await main.getByText("Model gateway · Local only").press("Enter");
    const model = main.getByLabel("Model destination");
    await model.selectOption("chat");
    await expect(button("Check public model")).toBeDisabled();
    await click("Enable anonymous requests");
    await model.selectOption("translate");
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({
        response: 0,
        checkboxChecked: false,
      });
    });
    await click("Check public model");
    await expect(page.getByText(/Permission denied/).first()).toBeVisible();
    await click("Return to local only");
    const input = main.getByLabel("Model message");
    await input.fill("api_key=example");
    await expect(button("Preview model request")).toBeDisabled();
    await input.fill("Check the playback summary");
    await expect(input).toHaveValue("Check the playback summary");
    await click("Preview model request");
    const turn = main.getByRole("region", { name: "Model turn" });
    await expect(turn).toContainText('{"text":"Check the playback summary"}');
    await click("Send once");
    await expect(page.getByText(/Permission denied/).first()).toBeVisible();
    await expect(turn).toContainText("preview");
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (
        _win,
        options?: Electron.MessageBoxOptions,
      ) => {
        if (
          !options?.detail?.includes("Local echo only") ||
          !options.detail.includes('{"text":"Check the playback summary"}')
        )
          throw Error("Unexpected destination or body");
        return { response: 1, checkboxChecked: false };
      };
    });
    await click("Send once");
    await expect(button("Cancel model request")).toBeVisible();
    await click("Stop");
    await expect(turn).toHaveCount(0);
    await click("Preview model request");
    await click("Send once");
    await expect(turn).toContainText("completed · confirmed");
    await expect(turn).toContainText("Reported input unavailable");
    await expect(turn).toContainText("Local echo · Check the playback summary");
    await main.getByText("Recent model receipts").click();
    await expect(main.getByText(/local-echo · cancelled/)).toBeVisible();
    for (const [w, h] of [
      [1366, 768],
      [1024, 700],
      [360, 620],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, [w, h]) =>
          BrowserWindow.getAllWindows()[0].setContentSize(w, h),
        [w, h],
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(w);
      await turn.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await expect(button("Stop")).toBeInViewport();
      expect(
        await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              "html,main,header,footer,main article,main pre,main section",
            ),
          ]
            .filter((el) => el.clientWidth + 1 < el.scrollWidth)
            .map((el) => [
              el.tagName,
              el.clientWidth,
              el.scrollWidth,
              el.textContent?.slice(0, 60),
            ]),
        ),
      ).toEqual([]);
      await page.screenshot({ path: info.outputPath("gateway-" + w + ".png") });
    }
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
