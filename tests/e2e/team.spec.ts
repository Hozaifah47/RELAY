import { test, expect } from "@playwright/test";
import { mkdtemp, mkdir, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("reviews a local DAG, directs messages, corrects one branch and rolls back after restart", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-team-ui-")),
    folder = join(home, "notes");
  await mkdir(folder);
  let desktop = await launchDesktop(home, folder);
  try {
    const { app, page, errors } = desktop;
    page.setDefaultTimeout(6000);
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const main = page.locator("main");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const click = (name: string) => button(name).click();
    const dialog = async (response: number) =>
      app.evaluate(({ dialog }, response) => {
        dialog.showMessageBox = async (
          _win,
          options?: Electron.MessageBoxOptions,
        ) => {
          if (
            !options?.detail?.includes("Summary.txt") ||
            !options.detail.includes("Opening")
          )
            throw Error("Unreviewed output");
          return { response, checkboxChecked: false };
        };
      }, response);
    await click("New mission");
    await click("Choose folder");
    await click("Team");
    await main.getByRole("combobox", { name: "Mission" }).selectOption("notes");
    await main.getByLabel("Route").selectOption("Council");
    await click("OpenCode + Antigravity");
    await click("OpenCode only");
    await click("Two active workers");
    await click("One active worker");
    await main.getByLabel("Team goal").fill("Assemble the offline test report");
    await main
      .getByLabel(/Tasks · Name/)
      .fill(
        "Summary | | Opening\nChecks | | Layout unchanged\nReport | Summary, Checks | Final review",
      );
    await main.getByLabel("Review destination").selectOption("project");
    await main.getByText("Run limits").press("Enter");
    await main.getByLabel("calls", { exact: true }).fill("0");
    await expect(button("Review team plan")).toBeDisabled();
    await main.getByLabel("calls", { exact: true }).fill("20");
    await main.getByText("Run limits").click();
    await button("Review team plan").press("Enter");
    await expect(main.getByText("Team paused")).toBeVisible();
    await click("Room");
    await main.getByLabel("Recipient").selectOption("Checks");
    await main.getByLabel("Message type").selectOption("question");
    await main.getByLabel("Message to @Checks").fill("Keep the same layout?");
    await click("Queue message");
    await page.getByLabel("Mission goal").fill("@Report Keep it short");
    await page.getByLabel("Mission goal").press("Enter");
    await expect(main).toContainText("mention · queued");
    await click("Run remaining tasks");
    await expect(main.getByText("Team succeeded")).toBeVisible();
    await expect(main).toContainText("question · delivered");
    await expect(main).toContainText("mention · delivered");
    await click("Inspect Summary.txt");
    await expect(main.locator("pre")).toContainText("+ Opening");
    await click("Tasks");
    await main.getByText("Correct Checks").click();
    await main
      .getByLabel("Replacement text")
      .filter({ visible: true })
      .fill("Layout verified");
    await click("Invalidate dependent work");
    await click("Resume with Antigravity");
    await expect(main.getByText("Team succeeded")).toBeVisible();
    await click("Changes");
    await click("Checks.txt");
    await expect(main.locator("pre")).toContainText("Layout verified");
    await click("Summary.txt");
    await click("Refresh review");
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
      await expect(button("Stop")).toBeInViewport();
      await main.evaluate((el) => (el.scrollTop = 0));
      expect(
        await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              "html,main,header,footer,main article,main pre",
            ),
          ]
            .filter((el) => el.clientWidth + 1 < el.scrollWidth)
            .map((el) => el.tagName),
        ),
      ).toEqual([]);
      await page.screenshot({ path: info.outputPath("team-" + w + ".png") });
    }
    await dialog(0);
    await click("Apply file");
    await expect(page.getByText(/Permission denied/).first()).toBeVisible();
    expect(await readdir(folder)).toEqual([]);
    await dialog(1);
    await click("Apply file");
    await expect(button("Roll back file")).toBeVisible();
    expect(await readFile(join(folder, "Summary.txt"), "utf8")).toBe(
      "Opening\n",
    );
    expect(errors).toEqual([]);
    await app.close();
    desktop = await launchDesktop(home, folder);
    const next = desktop.page;
    const press = (name: string) =>
      next.getByRole("button", { name, exact: true }).first().click();
    await press("Team");
    await press("Changes");
    await next.getByText("Integration directory").click();
    await expect(next.locator("main")).toContainText("/integration");
    await press("Summary.txt");
    await desktop.app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({
        response: 1,
        checkboxChecked: false,
      });
    });
    await press("Roll back file");
    await expect(next.locator("main")).toContainText("rolled back");
    expect(await readdir(folder)).toEqual([]);
    await next.getByText("New team mission").click();
    await press("Review team plan");
    await press("Stop after testing");
    await press("Resume with OpenCode");
    await expect(next.locator("main")).toContainText("PASS offline playback");
    await press("Changes");
    await expect(next.getByText("Apply file", { exact: true })).toHaveCount(0);
    await next.getByText("New team mission").click();
    await press("Review team plan");
    await press("Cancel team");
    await expect(next.locator("main")).toContainText("Team cancelled");
    await next.getByText("Previous teams").click();
    await next
      .getByRole("button", { name: /Assemble the offline test report/ })
      .click();
    await expect(
      next.getByRole("heading", { name: "Team succeeded" }),
    ).toBeVisible();
    expect(desktop.errors).toEqual([]);
  } finally {
    await desktop.app.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("pauses and stops a one-slot queue from the keyboard", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-queue-"));
  const { app, page, errors } = await launchDesktop(home, home);
  try {
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const main = page.locator("main");
    await button("Team").click();
    await main.getByRole("combobox", { name: "Mission" }).selectOption("notes");
    await main.getByLabel("Route").selectOption("Solo");
    await main
      .getByLabel(/Tasks · Name/)
      .fill(
        Array.from(
          { length: 12 },
          (_, i) => "Part" + i + " | | Item " + i,
        ).join("\n"),
      );
    await button("Review team plan").click();
    await button("Run remaining tasks").press("Enter");
    await button("Pause team").press("Space");
    await expect(main.getByText("Team paused")).toBeVisible();
    await button("Run remaining tasks").press("Enter");
    await button("Pause at checkpoint").press("Space");
    await expect(main.getByText("Team paused")).toBeVisible();
    await button("Run remaining tasks").press("Enter");
    await expect(button("Pause team")).toBeVisible();
    await button("Stop").press("Enter");
    await expect(main.getByText("Team cancelled")).toBeVisible();
    await expect(button("Run remaining tasks")).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
