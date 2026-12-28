import { test, expect } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("production starts empty with no exercise bridges or sample data", async ({}, info) => {
  test.skip(
    process.env.RELAY_TEST_ACCEPTANCE === "1",
    "Checks the ordinary build",
  );
  const home = await mkdtemp(join(tmpdir(), "relay-empty-"));
  try {
    for (let i = 0; i < 2; i++) {
      const { app, page, errors } = await launchDesktop(home, home);
      try {
        const state = await page.evaluate(() => window.relay.snapshot({}));
        expect(state).toMatchObject({
          project: null,
          current: null,
          projects: [],
          history: [],
          sources: [],
          graphs: [],
          toolHistory: [],
          permissions: { rules: [] },
          conversation: {
            turns: [],
            summary: "",
            settings: { context: "" },
            linked: null,
            personalEnabled: false,
          },
          gateway: { localOnly: true, models: [], history: [] },
          delegation: { tasks: [] },
          workflows: { routines: [], inbox: [], history: [] },
        });
        expect(state.agent).toBeUndefined();
        expect(state.team).toBeUndefined();
        expect(state.connections?.fixture).toBeUndefined();
        expect(
          state.delegation?.catalogs.every(
            (c) => !c.models.length && !c.checked,
          ),
        ).toBe(true);
        const methods = await page.evaluate(() => Object.keys(window.relay));
        expect(methods).not.toContain("teamStart");
        expect(methods).not.toContain("agentStart");
        expect(
          await page.evaluate(() =>
            window.relay
              .modelPreview({
                provider: "fixture",
                project: null,
                prompt: "test",
              })
              .then(
                () => false,
                () => true,
              ),
          ),
        ).toBe(true);
        const main = page.locator("main");
        await expect(main.locator("h1")).toHaveText("RELAY Core");
        await expect(page.getByLabel("Mission goal")).toHaveValue("");
        if (!i) {
          await page.screenshot({ path: info.outputPath("personal-home.png") });
          await main
            .getByRole("button", { name: /Delegate a task/ })
            .press("Enter");
          await expect(main.locator("h1")).toHaveText("Team");
          await main
            .getByRole("button", { name: /Open model gateway/ })
            .click();
          await expect(main.locator("h1")).toHaveText("Agents");
          const prompt = page.locator("#relay-prompt");
          await prompt.fill("/core");
          await prompt.press("Enter");
          await main.getByRole("button", { name: /Explore memory/ }).click();
          await expect(main.locator("h1")).toHaveText("Memory");
        }
        for (const name of ["Agents", "Team", "Missions", "Settings"]) {
          await page.getByRole("button", { name, exact: true }).first().click();
          await expect(main.locator("h1")).toHaveText(name);
          expect(await main.textContent()).not.toMatch(
            /fixture|OrpheTune|sample files|playback decisions|test report/i,
          );
          for (const field of await main.locator("textarea").all())
            await expect(field).toHaveValue("");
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
