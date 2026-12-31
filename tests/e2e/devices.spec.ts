import { test, expect } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop } from "./harness";
test("idle work requires opt-in and device settings survive restart", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-device-"));
  try {
    for (const restart of [false, true]) {
      const { app, page, errors } = await launchDesktop(home, home);
      try {
        const prompt = page.getByLabel("Mission goal");
        await prompt.fill("/settings");
        await prompt.press("Enter");
        await page.getByText("Device and idle work", { exact: true }).click();
        const idle = page.getByLabel("Wait for idle time");
        if (!restart) {
          await expect(idle).not.toBeChecked();
          await expect(page.getByLabel("Idle minutes")).toHaveValue("10");
          await page.getByLabel("Device name").fill("Desk");
          await idle.check();
          await page
            .getByRole("button", { name: "Save device settings" })
            .click();
          await expect(page.getByText(/^Desk ·/)).toBeVisible();
        } else {
          await expect(idle).toBeChecked();
          await expect(page.getByLabel("Device name")).toHaveValue("Desk");
        }
        expect(errors).toEqual([]);
      } finally {
        await app.close();
      }
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
