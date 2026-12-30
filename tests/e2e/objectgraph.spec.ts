import { test, expect } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("shows only authorized nodes and verified local turns, invalidates live views and honors user control", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-memory-")),
    notes = join(home, "notes");
  await mkdir(notes);
  const playback = await readFile(
    "Relay-Codex-Kit/relay-briefs/playback.og",
    "utf8",
  );
  const file = join(notes, "playback.og");
  await writeFile(file, playback);
  const { app, page, errors } = await launchDesktop(home, notes);
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  try {
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const click = (name: string) => button(name).click({ timeout: 3500 });
    const doc = page
      .locator("main")
      .getByRole("button", { name: /playback\.og/ });
    const confirmed = page.locator('[data-confirmed="true"]');
    const body = page.locator("body");
    const hidden = async () =>
      expect(body).not.toContainText(/review-note|Review note|REVIEWER_ONLY/);
    const grant = (response: number) =>
      app.evaluate(({ dialog }, response) => {
        dialog.showMessageBox = async (
          first: Electron.BaseWindow | Electron.MessageBoxOptions,
          second?: Electron.MessageBoxOptions,
        ) => {
          const options = second ?? (first as Electron.MessageBoxOptions);
          if (
            !options.detail?.includes("playback.og") ||
            options.defaultId !== 0
          )
            throw Error("Wrong consent details");
          return { response, checkboxChecked: false };
        };
      }, response);
    await page.emulateMedia({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    await click("New mission");
    await click("Choose folder");
    await expect(
      page.getByText(/0 indexed notes.*1 ObjectGraph/),
    ).toBeVisible();
    await page.keyboard.press("F3");
    await doc.click();
    await click("Relationships");
    const relations = page.getByRole("group", { name: "Relationship graph" });
    await expect(
      relations.getByRole("button", { name: "Inspect timing-contract" }),
    ).toBeVisible();
    await click("Follow audio-clock");
    await expect(
      relations.getByRole("button", { name: "Inspect audio-clock" }),
    ).toBeVisible();
    await expect(relations).not.toContainText("review-note");
    await click("World Tree");
    await expect(body).toContainText("Nothing sent yet");
    await hidden();
    const find = page.getByLabel("Find a node");
    await find.fill("lyrics");
    await find.press("Enter");
    await expect(button("Select timing-contract")).toBeVisible();
    await expect(button("Select theme")).toHaveCount(0);
    await find.clear();
    await click("Search index");
    await expect(button("Select seek-behavior")).toBeEnabled();
    await button("Select seek-behavior").press("Space");
    const detail = page.getByRole("combobox", { name: "Detail" });
    await detail.selectOption("dense");
    await page.getByLabel("Depth").fill("3");
    await click("Preview (1)");
    await expect(body).toContainText("A backwards seek can invalidate");
    await expect(confirmed).toHaveCount(0);
    await page.getByText(/tokens total/).click();
    await expect(page.getByText(/o200k_base/)).toBeVisible();
    await page.getByText(/tokens total/).click();
    await click("Inspect seek-behavior");
    await expect(body).toContainText("playback.og · L15–");
    await page.getByRole("button", { name: /requires → audio-clock/ }).click();
    await expect(body).toContainText("Convert to milliseconds once");
    await click("Back to context");
    await click("Send to local worker");
    await expect(body).toContainText("Delivery confirmed");
    await expect(
      page.locator("fieldset").filter({ hasText: "activity" }),
    ).toContainText("· confirmed");
    await expect(confirmed).toHaveCount(3);
    await expect(confirmed).toHaveText([
      /timing-contract/,
      /audio-clock/,
      /seek-behavior/,
    ]);
    await hidden();
    for (const [w, h] of [
      [1366, 768],
      [1024, 700],
      [780, 600],
      [360, 620],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, [x, y]) =>
          BrowserWindow.getAllWindows()[0].setContentSize(x, y),
        [w, h],
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(w);
      await expect(button("Stop")).toBeInViewport();
      if (w >= 1000) {
        const inspector = page.getByLabel("Memory inspector", { exact: true });
        const rows = inspector.getByRole("group", { name: "Authorized nodes" });
        expect(
          await rows.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        ).toBe(true);
        await expect(
          inspector.getByLabel("Retrieved memory tokens"),
        ).toBeInViewport();
      }
      await page.locator("main").evaluate((el) => {
        el.scrollTop = 0;
      });
      await page
        .locator('aside[aria-label="Memory inspector"]')
        .evaluate((el) => {
          el.scrollTop = 0;
        });
      expect(
        await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              "html,main,header,footer,nav,[role=region],[role=group]",
            ),
          ]
            .filter((el) => el.clientWidth + 1 < el.scrollWidth)
            .map((el) => el.tagName),
        ),
      ).toEqual([]);
      await expect(
        page.getByRole("heading", { name: "Yggdrasil", exact: true }),
      ).toBeVisible();
      await page.screenshot({
        path: info.outputPath("yggdrasil-" + w + ".png"),
      });
    }
    await click("Inspector");
    await click("Close inspector");
    await click("Inspector");
    await button("Dismiss inspector").click({ position: { x: 8, y: 12 } });
    await click("Inspector");
    await click("View source for audio-clock");
    await expect(
      page.getByRole("region", { name: "Context evidence" }),
    ).toBeFocused();
    await expect(
      page.getByRole("heading", { name: "Audio clock", exact: true }),
    ).toBeInViewport();
    await click("Back to context");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(1366, 768),
    );
    await click("Clear selection");
    await click("Select theme");
    await click("Preview (1)");
    await expect(confirmed).toHaveCount(0);
    await page.getByLabel("Context turn").selectOption({ index: 1 });
    await expect(confirmed).toHaveCount(3);
    await page.getByLabel("Context turn").selectOption({ index: 0 });
    await expect(confirmed).toHaveCount(0);
    await click("Send to local worker");
    await expect(confirmed).toHaveText([/theme/]);
    await page.getByText("Folder preferences").click();
    await click("Save preferences");
    await expect(button("Preferences saved")).toBeDisabled();
    await click("All files");
    await doc.click();
    await expect(detail).toHaveValue("dense");
    await page.getByText("Folder preferences").click();
    await click("Remove preferences");
    await expect(button("Remove preferences")).toHaveCount(0);
    await grant(0);
    await click("Request reviewer access");
    await expect(page.getByRole("alert")).toContainText("Permission denied");
    await hidden();
    await click("Dismiss");
    await doc.click();
    await grant(1);
    await click("Request reviewer access");
    await expect(body).toContainText("Local reviewer");
    await expect(confirmed).toHaveCount(0);
    await click("Select review-note");
    await click("Preview (1)");
    await expect(body).toContainText("REVIEWER_ONLY_FIXTURE_7F2");
    await click("Send to local reviewer");
    await expect(confirmed).toHaveCount(1);
    await click("View source for review-note");
    await expect(body).toContainText("REVIEWER_ONLY_FIXTURE_7F2");
    await click("Revoke reviewer access");
    await expect(doc).toBeVisible();
    await hidden();
    await doc.click();
    await hidden();
    await expect(confirmed).toHaveCount(0);
    await click("View source for theme");
    await click("Forget node");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await click("Forget node");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Forget node" })
      .click();
    await expect(button("Select theme")).toHaveCount(0);
    await page.getByRole("button", { name: /Restore exclusion/ }).click();
    await expect(button("Select theme")).toBeVisible();
    expect(await readFile(file, "utf8")).toBe(playback);
    await click("Select seek-behavior");
    await click("Preview (1)");
    await expect(body).toContainText("Use milliseconds");
    await writeFile(
      file,
      playback.replace("Use milliseconds", "Updated prerequisite"),
    );
    await expect(doc).toBeVisible({ timeout: 7000 });
    await expect(body).not.toContainText("Use milliseconds");
    await doc.click();
    await click("View source for timing-contract");
    await expect(body).toContainText("Updated prerequisite");
    await writeFile(join(notes, ".ignore"), "*.og\n");
    await expect(body).not.toContainText("Updated prerequisite", {
      timeout: 7000,
    });
    await expect(doc).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
