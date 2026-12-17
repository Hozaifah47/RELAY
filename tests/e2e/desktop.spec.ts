import {
  test,
  expect,
  _electron as electron,
  type ElectronApplication,
} from "@playwright/test";
import { mkdtemp, cp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
test("offline desktop, authority, verified digest and restart", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-desktop-")),
    notes = join(home, "notes");
  await cp("sample", notes, { recursive: true });
  let app: ElectronApplication | undefined;
  async function start() {
    const begin = Date.now();
    app = await electron.launch({
      executablePath: process.env.RELAY_BINARY,
      args: [
        ...(process.env.RELAY_BINARY ? [] : [resolve(".")]),
        "--user-data-dir=" + join(home, "profile"),
        "--disable-gpu",
      ],
      env: {
        HOME: home,
        DISPLAY: process.env.DISPLAY!,
        XAUTHORITY:
          process.env.XAUTHORITY || join(process.env.HOME!, ".Xauthority"),
        PATH: "/usr/bin:/bin",
        XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR!,
      },
      chromiumSandbox: process.env.RELAY_TEST_UNSANDBOXED !== "1",
      timeout: 15000,
    });
    app
      .process()
      .stderr?.on("data", (d) => console.log(String(d).slice(0, 300)));
    const page = await app.firstWindow();
    page.on("pageerror", (err) => console.log(err.message));
    await app.evaluate(({ dialog, BrowserWindow }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      });
      BrowserWindow.getAllWindows()[0].setContentSize(1366, 768);
    }, notes);
    await expect(page.getByLabel("Mission goal")).toBeVisible({
      timeout: 8000,
    });
    console.log("Ready ms", Date.now() - begin);
    expect(await page.evaluate(() => typeof window.require)).toBe("undefined");
    return page;
  }
  try {
    let page = await start();
    const click = (name: string) =>
      page
        .getByRole("button", { name, exact: true })
        .first()
        .click({ timeout: 4000 });
    const shot = async (name: string) => {
      await page.screenshot({ path: info.outputPath(name + ".png") });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    };
    await shot("home");
    await click("Team");
    await click("Run team fixture");
    await expect(page.getByText("Team succeeded")).toBeVisible();
    await click("Tasks");
    await expect(page.getByText(/FAIL backward seek/)).toBeVisible();
    await expect(page.getByText(/PASS offline playback/)).toBeVisible();
    await click("Team map");
    await shot("team");
    await click("Agents");
    await page
      .getByLabel(/Improved goal/)
      .fill("Create a test note for review.");
    await click("Approve and run fixture");
    await click("Deny file");
    await expect(page.getByText("Create result.md?")).toBeVisible();
    await click("Approve file");
    await expect(page.getByText(/Checkpoint saved/)).toBeVisible();
    const dir = join(home, "profile", "exercises");
    const scratch = join(dir, (await readdir(dir))[0]);
    expect(await readdir(scratch)).toEqual(["result.md"]);
    await click("Interrupt turn");
    await expect(page.getByText("Restore checkpoint")).toBeVisible();
    await app!.close();
    page = await start();
    await click("Agents");
    await click("Restore checkpoint");
    await expect(page.getByText(/Recovered from checkpoint/)).toBeVisible();
    expect(await readdir(scratch)).toEqual(["result.md"]);
    await click("New mission");
    await click("Choose folder");
    await expect(page.getByText("3 indexed notes")).toBeVisible();
    const send = async () => {
      await page.keyboard.press("Control+k");
      await page
        .getByLabel("Mission goal")
        .fill("Find the playback decisions in these notes and save a digest.");
      await page.keyboard.press("Enter");
      await expect(page.getByText("Context · 2 excerpts")).toBeVisible();
    };
    await send();
    await click("Deny");
    await expect(page.getByText("User requested deny")).toBeVisible();
    await send();
    await click("Pause");
    await click("Resume");
    await click("Stop");
    await expect(page.getByText("User requested stop")).toBeVisible();
    expect(await readdir(notes)).toHaveLength(3);
    await send();
    await shot("review");
    await click("Approve once");
    await click("Reopen digest");
    await expect(page.getByText(/# Notes digest/)).toBeVisible();
    const file = (await readdir(notes)).find((s) => s.startsWith("relay-"))!;
    const content = await readFile(join(notes, file), "utf8");
    for (const path of ["Playback.md", "Player%20notes.txt"])
      expect(content).toContain("./" + path + "#L1");
    expect(content).not.toContain("Groceries");
    console.log(
      "App process KiB",
      await app!.evaluate(({ app }) =>
        app.getAppMetrics().map((i) => [i.type, i.memory.workingSetSize]),
      ),
    );
    await app!.close();
    page = await start();
    await click("Missions");
    await page
      .locator("main button")
      .filter({ hasText: "verified" })
      .first()
      .click();
    await click("Reopen digest");
    await expect(page.getByText(/# Notes digest/)).toBeVisible();
    await click("Activity");
    await page.keyboard.press("Escape");
    await click("Memory");
    await page.getByLabel("Search this folder").fill("playback");
    await click("Search");
    await expect(page.getByText("2 excerpts", { exact: true })).toBeVisible();
    await app!.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(390, 720),
    );
    await shot("memory");
    await click("New mission");
    await shot("narrow");
    await click("Approvals");
    await click("Settings");
    await click("Rebuild index");
    await expect(
      page.getByRole("heading", { name: "Memory", exact: true }),
    ).toBeVisible();
  } finally {
    await app?.close();
    await rm(home, { recursive: true, force: true });
  }
});
