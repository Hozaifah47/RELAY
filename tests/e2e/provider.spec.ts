import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";
import { chmod, mkdir, mkdtemp, writeFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("checks the agent catalog only after approval and previews a scoped route", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-provider-"));
  const bin = join(home, ".local/bin");
  await mkdir(bin, { recursive: true });
  await writeFile(
    join(bin, "agy"),
    `#!/bin/sh
echo check >> "$HOME/calls"
case "$1" in
 --version) echo 1.6.1 ;;
 login) exit 0 ;;
 models) printf 'gemini-helium-high\\tGemini Helium (High)\\ngemini-4-hydrogen-low\\tGemini Hydrogen (Low)\\n' ;;
 usage) echo '{"command":{"name":"usage","data":{"groups":[{"name":"Gemini Models","buckets":[{"name":"Weekly Limit Remaining","remaining_fraction":0.5}]}]}}}' ;;
 *) exit 1 ;;
esac
`,
    { mode: 0o700 },
  );
  const { app, page, errors } = await launchDesktop(home, home);
  page.setDefaultTimeout(6000);
  try {
    await page.keyboard.press("F2");
    const main = page.locator("main");
    const button = (name: string) =>
      main.getByRole("button", { name, exact: true });
    const consent = (response: number) =>
      app.evaluate(({ dialog }, response) => {
        dialog.showMessageBox = async () => ({
          response,
          checkboxChecked: false,
        });
      }, response);
    await main.locator("summary").filter({ hasText: "Antigravity" }).click();
    await expect(button("Check models and quota")).toBeDisabled();
    await main.getByText("Model gateway · Local only").click();
    await button("Enable external requests").click();
    await main.getByText("Model gateway · External requests enabled").click();
    await consent(0);
    await button("Check models and quota").click();
    await expect(page.getByText(/Permission denied/).first()).toBeVisible();
    await expect(stat(join(home, "calls"))).rejects.toThrow();
    await consent(1);
    await button("Check models and quota").click();
    await expect(main.getByText(/Weekly Limit Remaining 50%/)).toBeVisible();
    await expect(main.getByText(/1\.6\.1 enabled tools/)).toBeVisible();
    await main
      .getByRole("textbox", { name: "Task", exact: true })
      .fill("Debug the timing logic");
    await button("Preview agent task").click();
    await expect(main.getByText("gemini-helium-high · preview")).toBeVisible();
    await expect(button("Review send")).toBeDisabled();
    await main
      .getByLabel("Preferred model")
      .selectOption({ label: "Gemini Hydrogen (Low)" });
    await button("Preview agent task").click();
    await expect(
      main.getByText("gemini-4-hydrogen-low · preview"),
    ).toBeVisible();
    for (const width of [1366, 1024, 360]) {
      await app.evaluate(
        ({ BrowserWindow }, w) =>
          BrowserWindow.getAllWindows()[0].setContentSize(w, 720),
        width,
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      await main
        .locator("summary")
        .filter({ hasText: "Antigravity" })
        .evaluate((el) => el.scrollIntoView());
      await page.screenshot({
        path: info.outputPath("providers-" + width + ".png"),
      });
      expect(
        await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
    }
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByLabel(/Execution mode/).selectOption("Autopilot");
    await expect(page.getByLabel("Current execution mode")).toHaveText(
      "Autopilot",
    );
    await page.evaluate(() =>
      window.relay.modelPrivacy({
        project: null,
        personal: true,
        localOnly: false,
      }),
    );
    await page.keyboard.press("F2");
    await main.locator("summary").filter({ hasText: "Antigravity" }).click();
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (...args: unknown[]) => ({
        response: 1,
        checkboxChecked: !!(args.at(-1) as Electron.MessageBoxOptions)
          .checkboxLabel,
      });
    });
    await button("Check models and quota").click();
    await expect(main.getByText(/Weekly Limit Remaining 50%/)).toBeVisible();
    await consent(0);
    const size = (await stat(join(home, "calls"))).size;
    await button("Check models and quota").click();
    await expect
      .poll(async () => (await stat(join(home, "calls"))).size)
      .toBeGreaterThan(size);
    await expect(button("Check models and quota")).toBeEnabled();
    const afterRepeat = (await stat(join(home, "calls"))).size;
    await expect(
      page.evaluate(() =>
        window.relay.agentCatalog({
          project: null,
          personal: true,
          provider: "Antigravity",
        }),
      ),
    ).rejects.toThrow(/Permission denied/);
    expect((await stat(join(home, "calls"))).size).toBe(afterRepeat);
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("reviews a private CLI turn, displays the result and cancels a streaming task", async () => {
  test.skip(process.env.RELAY_TEST_CLI !== "1", "Requires Bubblewrap and cc");
  const home = await mkdtemp(join(tmpdir(), "relay-agent-ui-"));
  try {
    const bin = join(home, ".local/bin");
    const profile = join(home, ".local/share/relay-agy");
    await mkdir(bin, { recursive: true });
    await mkdir(join(profile, ".gemini/config"), {
      recursive: true,
      mode: 0o700,
    });
    await writeFile(join(profile, ".gemini/config/marker"), "hidden");
    execFileSync("cc", ["tests/fixtures/agy.c", "-o", join(bin, "agy")]);
    await chmod(join(bin, "agy"), 0o700);
    const { app, page, errors } = await launchDesktop(home, home);
    page.setDefaultTimeout(6000);
    try {
      await page.keyboard.press("F2");
      const main = page.locator("main");
      const click = (name: string) =>
        main.getByRole("button", { name, exact: true }).click();
      await main.getByText("Model gateway · Local only").click();
      await click("Enable external requests");
      await main.getByText("Model gateway · External requests enabled").click();
      await main.locator("summary").filter({ hasText: "Antigravity" }).click();
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({
          response: 1,
          checkboxChecked: false,
        });
      });
      await click("Check models and quota");
      await expect(main.getByText(/Weekly 70%/)).toBeVisible();
      const turn = async (goal: string) => {
        await main
          .getByRole("textbox", { name: "Task", exact: true })
          .fill(goal);
        await click("Preview agent task");
        await click("Review send");
      };
      await turn("Debug fixture request");
      await expect(
        main.getByText("Fixture complete", { exact: true }),
      ).toBeVisible();
      await expect(main.getByText(/reported total 23/)).toBeVisible();
      await turn("Summarize fixture request and wait");
      await expect(
        main.getByText("Fixture streaming", { exact: true }),
      ).toBeVisible();
      await click("Stop task");
      await expect(
        main.getByRole("heading", {
          name: "gemini-4-hydrogen-low · cancelled",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        main.getByText("Fixture streaming", { exact: true }),
      ).toHaveCount(0);
      await main.getByText("Recent tasks · 2").click();
      await expect(
        main.getByText("Antigravity · gemini-4-hydrogen-low · cancelled"),
      ).toBeVisible();
      const completed = main
        .locator("article")
        .filter({ hasText: "· completed" });
      await expect(completed).toContainText("23 tokens");
      await expect(completed).not.toContainText("Fixture complete");
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("Core connects to strict Antigravity chat and reviews an offline message before sending", async ({}, info) => {
  test.skip(process.env.RELAY_TEST_CLI !== "1", "Requires Bubblewrap and cc");
  const home = await mkdtemp(join(tmpdir(), "relay-chat-ui-"));
  const bin = join(home, ".local/bin");
  const profile = join(home, ".local/share/relay-agy");
  try {
    await mkdir(bin, { recursive: true });
    await mkdir(profile, { recursive: true, mode: 0o700 });
    execFileSync("cc", [
      "-DSTRICT_CHAT",
      "tests/fixtures/agy.c",
      "-o",
      join(bin, "agy"),
    ]);
    await chmod(join(bin, "agy"), 0o700);
    const { app, page, errors } = await launchDesktop(home, home);
    try {
      page.setDefaultTimeout(7000);
      const main = page.locator("main");
      const button = (name: string) =>
        main.getByRole("button", { name, exact: true });
      const consent = (response: number) =>
        app.evaluate(({ dialog }, response) => {
          dialog.showMessageBox = async (...args: unknown[]) => {
            const box = args.at(-1) as Electron.MessageBoxOptions;
            if (
              box.message !== "Check account for personal chat?" &&
              (box.message !== "Send this chat message?" ||
                !box.detail?.includes("strict mode") ||
                !box.detail.includes("fixture request"))
            )
              return { response: 0, checkboxChecked: false };
            return { response, checkboxChecked: false };
          };
        }, response);
      const input = page.getByLabel("Mission goal");
      await input.fill("Summarize fixture request");
      await input.press("Enter");
      await expect(main.getByText(/Saved locally/)).toBeVisible();
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setContentSize(360, 680),
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(360);
      await expect(
        main.getByRole("button", { name: /^Connect / }).first(),
      ).toHaveText("Connect Antigravity");
      await expect(button("Connect Antigravity")).toBeInViewport();
      await page.screenshot({ path: info.outputPath("connect-360.png") });
      expect(
        await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await consent(0);
      await button("Connect Antigravity").click();
      await expect(main.getByText("Local only", { exact: true })).toBeVisible();
      await consent(1);
      await button("Connect Antigravity").click();
      await expect(main.getByText(/strict chat · 2 models/)).toBeVisible();
      await expect(button("Review reply request")).toBeEnabled();
      await expect(stat(join(profile, "received"))).rejects.toThrow();
      await consent(0);
      await button("Review reply request").click();
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      await expect(stat(join(profile, "received"))).rejects.toThrow();
      await consent(1);
      await button("Review reply request").click();
      await expect(
        main.getByText("Fixture complete", { exact: true }),
      ).toBeVisible();
      await expect(
        main.getByText(/gemini-4-hydrogen-low · 23 tokens/),
      ).toBeVisible();
      await app.evaluate(({ dialog }) => {
        let approved = false;
        dialog.showMessageBox = async (...args: unknown[]) => {
          const box = args.at(-1) as Electron.MessageBoxOptions;
          if (
            approved ||
            box.message !== "Start continuous personal chat?" ||
            !box.detail?.includes("Antigravity")
          )
            throw Error("Unexpected chat review");
          approved = true;
          return { response: 1, checkboxChecked: false };
        };
      });
      await button("Start continuous chat").click();
      await expect(button("End chat")).toBeVisible();
      const answers = main.getByText("Fixture complete", { exact: true });
      await input.fill("New fixture request");
      await input.press("Enter");
      await expect(answers).toHaveCount(2);
      // The fake CLI requires the phrase from the preceding turn.
      await input.fill("Could you clarify that?");
      await input.press("Enter");
      await expect(answers).toHaveCount(3);
      await input.fill("/mission A separate fixture request");
      await input.press("Enter");
      await button("Open model gateway").click();
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await page.getByRole("button", { name: "Missions", exact: true }).click();
      await main
        .getByRole("button", { name: /A separate fixture request/ })
        .click();
      await main
        .getByLabel("Preferred model")
        .selectOption(JSON.stringify(["Antigravity", "gemini-4-hydrogen-low"]));
      await button("Preview agent task").click();
      await expect(main.locator("pre")).not.toContainText(
        "New fixture request",
      );
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async (...args: unknown[]) => {
          const box = args.at(-1) as Electron.MessageBoxOptions;
          const valid =
            box.message === "Send this agent task?" &&
            box.detail?.includes("strict mode") &&
            box.detail.includes("A separate fixture request") &&
            !box.detail.includes("New fixture request");
          return { response: valid ? 1 : 0, checkboxChecked: false };
        };
      });
      await button("Review send").click();
      await expect(answers).toHaveCount(1);
      await page.getByRole("button", { name: "Relay home" }).click();
      await expect(answers).toHaveCount(3);
      await button("End chat").click();
      await expect(button("Connect Antigravity")).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("Always connected checks the dedicated profile on launch and End chat revokes it", async ({}, info) => {
  test.skip(process.env.RELAY_TEST_CLI !== "1", "Requires Bubblewrap and cc");
  const home = await mkdtemp(join(tmpdir(), "relay-reconnect-"));
  const bin = join(home, ".local/bin"),
    profile = join(home, ".local/share/relay-agy");
  try {
    await mkdir(bin, { recursive: true });
    await mkdir(profile, { recursive: true, mode: 0o700 });
    execFileSync("cc", [
      "-DSTRICT_CHAT",
      "tests/fixtures/agy.c",
      "-o",
      join(bin, "agy"),
    ]);
    await chmod(join(bin, "agy"), 0o700);
    for (const launch of ["approve", "restore", "offline"]) {
      const { app, page, errors } = await launchDesktop(home, home);
      try {
        const main = page.locator("main");
        const button = (name: string) =>
          main.getByRole("button", { name, exact: true });
        const input = page.getByLabel("Mission goal");
        await app.evaluate(({ dialog, BrowserWindow }, stage) => {
          BrowserWindow.getAllWindows()[0].setContentSize(360, 680);
          dialog.showMessageBox = async (...args: unknown[]) => {
            const box = args.at(-1) as Electron.MessageBoxOptions;
            if (
              stage !== "approve" ||
              (box.message !== "Check account for personal chat?" &&
                (box.message !== "Always connect to Antigravity?" ||
                  !box.detail?.includes("On startup") ||
                  !box.detail?.includes("fresh conversation")))
            )
              throw Error("Unexpected dialog");
            return { response: 1, checkboxChecked: false };
          };
        }, launch);
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(360);
        if (launch === "approve") {
          await button("Connect Antigravity").click();
          await page.getByLabel("Chat duration").selectOption("always");
          await page.screenshot({ path: info.outputPath("duration-360.png") });
          await button("Start continuous chat").click();
          await expect(button("End chat")).toBeVisible();
        } else if (launch === "restore") {
          await input.fill("New fixture request");
          await expect(button("End chat")).toBeVisible({ timeout: 10000 });
          await expect(main.getByText(/Always connected/)).toBeVisible();
          await expect(input).toHaveValue("New fixture request");
          await expect(stat(join(profile, "received"))).rejects.toThrow();
          await page.screenshot({ path: info.outputPath("connected-360.png") });
          await input.press("Enter");
          await expect(
            main.getByText("Fixture complete", { exact: true }),
          ).toBeVisible();
          await button("End chat").click();
          await expect(button("Connect Antigravity")).toBeVisible();
        } else {
          await expect(button("Connect Antigravity")).toBeVisible();
          await expect(
            main.getByText("Fixture complete", { exact: true }),
          ).toBeVisible();
          await expect(button("End chat")).toHaveCount(0);
        }
        expect(
          await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        expect(errors).toEqual([]);
      } finally {
        await app.close();
      }
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
