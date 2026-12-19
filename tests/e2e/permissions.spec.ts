import { test, expect } from "@playwright/test";
import { mkdtemp, readdir, rm, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("reviews fixture scope, corrects a brief, and revokes an approval mid-turn", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-review-"));
  const { app, page, errors } = await launchDesktop(home, home);
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  try {
    page.setDefaultTimeout(5000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const click = (name: string) => button(name).click();
    const main = page.locator("main");
    await page.keyboard.press("F2");
    const probe = page.getByText(/Codex App Server/).first();
    await probe.press("Enter");
    await click("Test fixture");
    await expect(main).toContainText("Authentication not required");
    await page.getByLabel("Fixture model").selectOption("fixture-compact");
    await expect(main).toContainText("fixture-compact · 2000");
    await probe.click();
    await page
      .getByLabel("Original request")
      .fill("Add offline lyrics and leave the layout alone");
    await expect(main).toContainText("offline · unchanged layout");
    const goal = page.getByLabel(/Improved goal/);
    await goal.fill("password=sampleMarker");
    await expect(button("Save revision")).toBeDisabled();
    await expect(main.locator("pre").last()).not.toContainText("sampleMarker");
    await goal.fill("Review parser timing");
    const perAgent = page.getByText(/Per-agent instructions/);
    await perAgent.click();
    const instructions = page.getByLabel(/Instructions for parser/);
    await instructions.fill("Compare parser timestamps");
    await page.getByLabel(/Checks · one/).fill("Run the timing test");
    await button("Regenerate checks").press("Space");
    await expect(instructions).toHaveValue("Compare parser timestamps");
    await expect(page.getByLabel(/Checks · one/)).toHaveValue(
      /Layout comparison/,
    );
    await perAgent.click();
    await click("Save revision");
    await goal.fill("Compare timestamps");
    const compare = page.getByText(/Compare saved briefs/);
    await compare.click();
    await page.getByLabel("Saved revision").selectOption({ index: 1 });
    await expect(main).toContainText("Changed fields · goal");
    await click("Restore wording");
    await expect(goal).toHaveValue("Review parser timing");
    await compare.click();
    for (const [w, h] of [
      [1366, 768],
      [1024, 700],
      [780, 600],
      [360, 620],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, [width, height]) =>
          BrowserWindow.getAllWindows()[0].setContentSize(width, height),
        [w, h],
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(w);
      await expect(button("Stop")).toBeInViewport();
      await main.evaluate((el) => {
        el.scrollTop = 0;
      });
      expect(
        await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              "html,main,header,footer,nav,main details,main section",
            ),
          ]
            .filter((el) => el.clientWidth + 1 < el.scrollWidth)
            .map((el) => el.tagName),
        ),
      ).toEqual([]);
      await page.screenshot({ path: info.outputPath("brief-" + w + ".png") });
    }
    const start = Date.now();
    await click("Approve and run fixture");
    await expect(main).toContainText("Create draft.md?");
    console.log("Approval visible ms", Date.now() - start);
    await expect(main).toContainText("waiting · fixture-compact");
    await click("Correct brief");
    await expect(page.getByLabel("Original request")).toHaveAttribute(
      "readonly",
      "",
    );
    await goal.fill("Stop after testing");
    await click("Stop and save correction");
    await expect(main).toContainText("superseded");
    await expect(button("Approve file")).toHaveCount(0);
    await expect(button("Restore checkpoint")).toHaveCount(0);
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(1366, 768),
    );
    await click("Approve and run fixture");
    await page.getByLabel("Permission duration").selectOption("hour");
    await click("Approve file");
    await expect(main).toContainText("Create result.md?");
    await expect(page.getByLabel("Permission duration")).toHaveValue("once");
    await click("Settings");
    await click("Revoke Fixture files");
    await expect(main).toContainText("No saved permissions");
    await page.keyboard.press("F2");
    await expect(main).toContainText("interrupted");
    await expect(button("Approve file")).toHaveCount(0);
    const dir = join(home, "profile", "exercises");
    const files = (
      await Promise.all((await readdir(dir)).map((d) => readdir(join(dir, d))))
    ).flat();
    expect(files).toEqual(["draft.md"]);
    await click("Settings");
    await click("Block tool");
    await click("Unblock Fixture files");
    const mode = page.getByLabel(/Execution mode/);
    await mode.selectOption("Observe");
    const indicator = page.getByLabel("Current execution mode");
    await expect(indicator).toHaveText("Observe");
    await page.keyboard.press("F2");
    await expect(button("Approve and run fixture")).toBeDisabled();
    await click("Settings");
    await mode.selectOption("Autopilot");
    await expect(main).toContainText("Reuse exact fixture grants");
    await mode.selectOption("Supervised");
    await expect(indicator).toHaveText("Supervised");
    await page.keyboard.press("F2");
    await click("Approve and run fixture");
    await expect(main).toContainText("Create draft.md?");
    const folder = await page.evaluate(
      async () => (await window.relay.agentStatus({})).agent!.directory,
    );
    const target = join(folder, "draft.md");
    await writeFile(target, "existing", { flag: "wx" });
    await click("Approve file");
    await click("Verify existing file");
    await expect(page.getByRole("alert")).toContainText("No retry performed");
    await click("Dismiss");
    await click("Close as unverified");
    await expect(main).toContainText("Closed without verification");
    await expect(button("Approve and run fixture")).toBeEnabled();
    expect(await readFile(target, "utf8")).toBe("existing");
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
