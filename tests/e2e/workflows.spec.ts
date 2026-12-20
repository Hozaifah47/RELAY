import { test, expect, type ElectronApplication } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop } from "./harness";
import { Relay } from "../../src/core/relay";
import { WorkflowQueue } from "../../src/core/workflows";

const allow = (app: ElectronApplication, response: number) =>
  app.evaluate(({ dialog }, response) => {
    dialog.showMessageBox = async (
      _window,
      options?: Electron.MessageBoxOptions,
    ) => {
      if (
        options?.defaultId !== 0 ||
        options.buttons?.[1] !== "Allow routine" ||
        !options.detail?.includes("missed runs")
      )
        throw Error("Missing schedule review");
      return { response, checkboxChecked: false };
    };
  }, response);
test("schedules from the keyboard, resumes, reuses a template and reviews a persisted team", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-routines-"));
  let desktop = await launchDesktop(home, home);
  const click = async (name: string) =>
    desktop.page
      .getByRole("button", { name, exact: true })
      .first()
      .click({ timeout: 4000 });
  const open = async () => {
    const input = desktop.page.getByLabel("Mission goal");
    await input.fill("/routines");
    await input.press("Enter");
    await expect(
      desktop.page.getByRole("heading", { name: "Routines", exact: true }),
    ).toBeVisible();
  };
  try {
    const { app, page, errors } = desktop;
    await page.emulateMedia({ reducedMotion: "reduce" });
    await allow(app, 0);
    await open();
    await click("New routine");
    await expect(page.getByLabel("Routine name")).toBeFocused();
    await page.getByLabel("Routine name").fill("Review yesterday’s notes");
    await page.getByLabel("Repeat").selectOption("daily");
    await page.getByLabel("Time zone").fill("UTC");
    await page.getByLabel("Start on save").check();
    await click("Review schedule");
    await expect(page.getByRole("alert")).toContainText("Routine cancelled");
    await click("Dismiss");
    await allow(app, 1);
    await click("Review schedule");
    const item = page.getByRole("article", {
      name: "Review yesterday’s notes",
    });
    await expect(item).toContainText("delivered");
    await click("Pause routine");
    await expect(item).toContainText("paused");
    await click("Resume routine");
    await expect(item).toContainText("Next");
    await click("Reuse");
    await expect(page.getByLabel("Repeat")).toHaveValue("daily");
    await page.getByLabel("Routine name").fill("Prepare playback checks");
    await page
      .getByRole("combobox", { name: "Action" })
      .selectOption("team", { timeout: 4000 });
    await page
      .getByRole("combobox", { name: "Route" })
      .selectOption("Pair", { timeout: 4000 });
    await page.getByLabel("Start on save").check();
    await click("Review schedule");
    await click("Inbox 2");
    await expect(
      page.getByText("Needs approval", { exact: false }),
    ).toBeVisible();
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
      expect(
        await page
          .locator("main h1")
          .evaluate(
            (el) =>
              el.clientHeight <=
              Math.ceil(parseFloat(getComputedStyle(el).lineHeight)),
          ),
      ).toBe(true);
      await page.locator("main").evaluate((el) => (el.scrollTop = 0));
      expect(
        await page
          .locator("main")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await page.screenshot({
        path: info.outputPath("routines-" + w + ".png"),
      });
    }
    await click("Mark read");
    await expect(page.getByRole("button", { name: "Inbox 1" })).toBeVisible();
    expect(errors).toEqual([]);
    await app.close();
    desktop = await launchDesktop(home, home);
    await open();
    await click("Prepare paused team");
    await click("History");
    await click("Open team");
    const state = await desktop.page.evaluate(() =>
      window.relay.teamStatus({}),
    );
    expect(state.team).toMatchObject({
      route: "Pair",
      status: "paused",
      usage: { calls: 0 },
    });
    expect(state.workflows?.history).toHaveLength(2);
    await open();
    await click("Cancel routine");
    await expect(
      desktop.page.getByRole("article", { name: "Prepare playback checks" }),
    ).toContainText("cancelled");
    await click("Remove");
    await click("Delete routine and history");
    await expect(
      desktop.page.getByRole("article", { name: "Prepare playback checks" }),
    ).toHaveCount(0);
    expect(desktop.errors).toEqual([]);
  } finally {
    await desktop.app.close();
    await rm(home, { recursive: true, force: true });
  }
});
test("reopens an overdue profile once, then blocks the next due run after revocation", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-overdue-"));
  const profile = join(home, "profile");
  const day = 86400000,
    start = Date.now() - 3 * day - 120000;
  const seed = new Relay(profile, "migrations");
  const fail = () => {
    throw Error("Unexpected desktop alert");
  };
  try {
    new WorkflowQueue(seed, fail, () => start).create({
      project: null,
      template: {
        title: "Catch up reading",
        action: { kind: "reminder" },
        zone: "UTC",
        repeat: "daily",
        start: new Date(start).toISOString().slice(0, 16),
        missed: "latest",
        limit: 5,
        notify: false,
      },
    });
  } finally {
    seed.db.close();
  }
  const { app, page, errors } = await launchDesktop(home, home);
  try {
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            (await window.relay.agentStatus({})).workflows?.inbox[0]?.result,
        ),
      )
      .toBe("delivered");
    await page
      .getByRole("button", { name: "Settings", exact: true })
      .first()
      .click();
    await expect(page.locator("main")).toContainText("Catch up reading");
    await page.getByRole("button", { name: "Revoke Routines" }).click();
    await expect(
      page.getByRole("button", { name: "Revoke Routines" }),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await app.close();
  }
  const reopened = new Relay(profile, "migrations");
  try {
    const current = new WorkflowQueue(reopened, fail);
    expect(current.tick()).toBe(0);
    const later = new WorkflowQueue(reopened, fail, () => Date.now() + day);
    expect(later.tick()).toBe(1);
    expect(later.view().history.map((o) => o.result)).toEqual([
      "blocked",
      "delivered",
    ]);
    expect(later.delay()).toBeNull();
  } finally {
    reopened.db.close();
    await rm(home, { recursive: true, force: true });
  }
});
test("sends only a generic OS alert and suppresses the second channel", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-alerts-"));
  const { app, page, errors } = await launchDesktop(home, home);
  try {
    await allow(app, 1);
    const privateDisplay = process.env.RELAY_TEST_X11 === "1";
    const id = await app.evaluate(
      ({ Notification, app, BrowserWindow }, minimize) => {
        const alerts: string[] = [],
          events: string[] = [];
        Object.assign(globalThis, { alerts, events });
        Notification.isSupported = () => true;
        Notification.prototype.show = function () {
          alerts.push(this.body);
          this.emit("show");
        };
        const main = BrowserWindow.getAllWindows()[0];
        if (minimize) {
          app.on("browser-window-created", (_, win) => {
            const send = win.webContents.send.bind(win.webContents);
            win.webContents.send = (channel, ...args) => {
              if (channel === "ember:state" && args[0].event)
                events.push(args[0].event.kind);
              send(channel, ...args);
            };
          });
          main.minimize();
        }
        return main.id;
      },
      privateDisplay,
    );
    if (privateDisplay)
      await expect
        .poll(() =>
          app.evaluate(
            ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
          ),
        )
        .toBe(2);
    const schedule = async (notify: boolean) =>
      page.evaluate(
        (notify) =>
          window.relay.routineCreate({
            project: null,
            template: {
              title: "Private plan",
              start: new Date().toISOString().slice(0, 16),
              zone: "UTC",
              action: { kind: "memory" },
              repeat: "once",
              missed: "latest",
              notify,
              limit: 1,
            },
          }),
        notify,
      );
    await schedule(true);
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            (await window.relay.agentStatus({})).workflows?.history[0]?.alert,
        ),
      )
      .toBe("shown");
    const log = () =>
      app.evaluate(() => {
        const { alerts, events } = globalThis as unknown as {
          alerts: string[];
          events: string[];
        };
        return { alerts, events };
      });
    expect((await log()).alerts).toEqual([
      "A routine reached your inbox. Open Routines.",
    ]);
    expect((await log()).events).not.toContain("done");
    if (privateDisplay) {
      await schedule(false);
      await expect.poll(async () => (await log()).events).toContain("done");
      expect((await log()).alerts).toHaveLength(1);
      await app.evaluate(
        ({ BrowserWindow }, id) => BrowserWindow.fromId(id)?.restore(),
        id,
      );
    }
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
