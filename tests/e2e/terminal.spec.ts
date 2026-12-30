import { test, expect } from "@playwright/test";
import { cp, mkdtemp, rm, readdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";
import { Relay } from "../../src/core/relay";
test("terminal navigation, keyboard review, dock, persisted preferences and responsive layouts", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-keys-")),
    notes = join(home, "notes");
  await cp("tests/notes", notes, { recursive: true });
  const { app, page, errors } = await launchDesktop(home, notes);
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  try {
    const key = (k: string) => page.keyboard.press(k);
    const input = page.getByLabel("Mission goal");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const click = (n: string) => button(n).click({ timeout: 3500 });
    const title = async (name: string) =>
      expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    const send = async (text: string) => {
      await input.fill(text);
      await key("Enter");
    };
    await input.fill("Keep this goal");
    await key("Control+k");
    await expect(page.getByRole("listbox")).toBeVisible();
    await key("ArrowDown");
    await key("Enter");
    await title("Agents");
    await expect(input).toHaveValue("");
    await click("Relay home");
    await expect(input).toHaveValue("Keep this goal");
    await input.clear();
    await click("Commands");
    await key("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
    await key("F1");
    await title("Commands");
    await key("F2");
    await title("Agents");
    await key("F3");
    await title("Memory");
    await key("F4");
    await title("Diff");
    await send("@codex Review sample");
    await expect(page.getByLabel("Original request")).toHaveValue(
      "Review sample",
    );
    await expect(page.getByText("Approve and run fixture")).toBeVisible();
    await page.getByLabel(/Improved goal/).fill("Check the evidence");
    await click("F3 Memory");
    await click("F2 Agents");
    await expect(page.getByLabel(/Improved goal/)).toHaveValue(
      "Check the evidence",
    );
    await click("Reset goal");
    await expect(page.getByLabel(/Improved goal/)).toHaveValue("Review sample");
    await page.getByText(/Solo prompt and context/).click();
    await expect(page.locator("details pre")).toContainText("Review sample");
    await send("/bad");
    await expect(page.getByRole("alert")).toContainText("Unknown command");
    await click("Dismiss");
    await send("/attach");
    await expect(page.getByText("3 indexed notes")).toBeVisible();
    await click("Relay home");
    await expect(page.getByText("3 indexed notes")).toHaveCount(0);
    await input.fill("Find playback decisions");
    await key("F5");
    await expect(page.getByText("Context · 2 excerpts")).toBeVisible();
    await send("/why");
    await title("Context preview");
    await send("/stop");
    await expect(page.locator("main")).toContainText("User requested stop");
    expect(await readdir(notes)).toHaveLength(3);
    await click("Tools");
    await page.getByLabel("Left note").selectOption({ index: 1 });
    await page.getByLabel("Right note").selectOption({ index: 2 });
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({
        response: 0,
        checkboxChecked: false,
      });
    });
    await click("Compare");
    await expect(page.getByRole("alert")).toContainText("Permission denied");
    await expect(page.locator("main pre")).toHaveCount(0);
    expect(
      await page.evaluate(
        async () => (await window.relay.toolStatus({})).toolHistory,
      ),
    ).toEqual([]);
    await click("Dismiss");
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async (
        _win,
        options?: Electron.MessageBoxOptions,
      ) => {
        if (
          !options?.message.includes("compare_lines") ||
          options.defaultId !== 0
        )
          throw Error("Unexpected MCP consent");
        return { response: 1, checkboxChecked: false };
      };
    });
    await click("Compare");
    await expect(page.locator("main pre")).toContainText("L1");
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({
        response: 0,
        checkboxChecked: false,
      });
    });
    await click("Review launch permission");
    await expect(page.getByRole("alert")).toContainText("Permission denied");
    await click("Dismiss");
    await click("Yggdrasil");
    await page
      .locator("main [data-index] button")
      .first()
      .click({ timeout: 3500 });
    await page.getByLabel("Local summary").fill("Reviewed locally");
    await click("Save");
    await expect(button("Save")).toBeDisabled();
    await click("Pin");
    await click("Unpin");
    await click("Lock");
    await click("Unlock");
    await click("Forget");
    await key("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await click("Preview export");
    await click("Deny");
    await click("2,000 tokens");
    await page.getByRole("slider").press("ArrowRight");
    await expect(button("2,100 tokens")).toBeVisible();
    await key("Escape");
    await click("Missions");
    await click("Open");
    await click("Zoom in");
    const split = page.getByRole("separator");
    await split.focus();
    await key("ArrowUp");
    await expect(split).toHaveAttribute("aria-valuenow", "198");
    await expect
      .poll(() =>
        page.evaluate(
          async () => (await window.relay.snapshot({})).layout?.dock,
        ),
      )
      .toBe(198);
    await page.reload();
    await expect(button("2,100 tokens")).toBeVisible();
    await expect(split).toHaveAttribute("aria-valuenow", "198");
    await expect(button("Open")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("110%")).toBeVisible();
    await click("Zoom out");
    await click("Verified");
    await click("All");
    for (const [w, h] of [
      [1366, 768],
      [1024, 700],
      [999, 700],
      [780, 600],
      [360, 620],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, [w, h]) =>
          BrowserWindow.getAllWindows()[0].setContentSize(w, h),
        [w, h],
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(w);
      await expect(button("Stop")).toBeInViewport();
      await expect(input).toBeInViewport();
      if (w < 1000) {
        await click("activity log");
        await click("agents log");
        await click("Inspector");
        await expect(button("Approvals")).toBeVisible();
        await expect(button("Close inspector")).toBeFocused();
        await key("Escape");
        await expect(button("Approvals")).toBeHidden();
        await expect(button("Inspector")).toBeFocused();
      }
      await page.screenshot({
        path: info.outputPath("missions-" + w + ".png"),
      });
      expect(
        await page.evaluate(() =>
          [...document.querySelectorAll("html,main,header,footer,nav")]
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((e) => e.tagName),
        ),
      ).toEqual([]);
    }
    await page.emulateMedia({ contrast: "more", reducedMotion: "reduce" });
    await expect
      .poll(() =>
        page.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue("--dim")
            .trim(),
        ),
      )
      .toBe("#f2e9d8");
    await expect(input).toHaveCSS("animation-name", "none");
    await click("Inspector");
    await click("Close inspector");
    await expect(button("Inspector")).toBeFocused();
    await click("Settings");
    await click("Revoke access");
    await click("Cancel");
    await expect(button("Revoke access")).toBeVisible();
    await click("Revoke access");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Revoke access" })
      .click();
    await title("RELAY Core");
    expect(await page.evaluate(() => window.relay.snapshot({}))).toMatchObject({
      project: null,
      sources: [],
      conversation: { linked: null },
    });
    await expect(button("Attach folder")).toHaveCount(0);
    await click("New mission");
    await expect(button("Choose folder")).toBeVisible();
    await key("F3");
    await expect(page.locator("main")).toContainText("Choose a folder");
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
test("large event streams render a window of rows", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-events-")),
    notes = join(home, "notes");
  await cp("tests/notes", notes, { recursive: true });
  const core = new Relay(join(home, "profile"), "migrations");
  try {
    const project = (await core.handle({ op: "pick", args: {} }, notes))
      .project!;
    const m = (
      await core.handle({
        op: "plan",
        args: { project, goal: "Playback", budget: 2000 },
      })
    ).current!;
    core.transaction(() => {
      for (let i = 0; i < 2000; i++) core.event(m.id, "waiting", "Event " + i);
    });
  } finally {
    core.db.close();
  }
  const { app, page } = await launchDesktop(home, notes);
  try {
    const start = Date.now();
    await page.getByRole("button", { name: "Activity", exact: true }).click();
    await expect(
      page.locator("main").getByText("Event 1999", { exact: true }),
    ).toBeVisible();
    const rendered = await page.locator("main time").count();
    console.log(
      "Activity open ms",
      Date.now() - start,
      "mounted of 2001",
      rendered,
    );
    expect(rendered).toBeLessThan(60);
    await page
      .locator("main [data-index]")
      .first()
      .evaluate((el) => {
        const scroller = el.parentElement!.parentElement!;
        scroller.scrollTop = scroller.scrollHeight;
      });
    await expect(
      page.locator("main").getByText("Event 0", { exact: true }),
    ).toBeVisible();
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
