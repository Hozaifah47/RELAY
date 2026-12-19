import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { mkdtemp, writeFile, rm, copyFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("reads one reviewed page, hands off the snapshot and rejects without sending", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-read-"));
  const { app, page, errors } = await launchDesktop(home, home);
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(req.method + " " + req.url);
    if (req.url === "/wait") return;
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(
      req.url === "/reference"
        ? "<title>Reference</title>Timing details"
        : '<title>Playback decisions</title><p>Store timestamps in milliseconds.</p><p>On a backward seek, clear the old highlight.</p><a href="/reference">Timing details</a><a target="_blank" href="/tab">New tab</a><form action="/submit" method="POST"><input value="PRIVATE_VALUE"><input type="file"></form><img src="/image"><script>fetch("/background")</script>',
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error();
  const root = "http://127.0.0.1:" + addr.port;
  const consent = (response: number, path: string) =>
    app.evaluate(
      ({ dialog }, { response, url }) => {
        dialog.showMessageBox = async (
          _win,
          opts?: Electron.MessageBoxOptions,
        ) => {
          if (
            opts?.defaultId !== 0 ||
            !opts.detail?.includes("One GET to " + url + "\n")
          )
            throw Error("Wrong page review");
          return { response, checkboxChecked: false };
        };
      },
      { response, url: root + path },
    );
  const click = (name: string) =>
    page
      .getByRole("button", { name, exact: true })
      .first()
      .click({ timeout: 5000 });
  const send = async (value: string) => {
    const input = page.getByLabel("Mission goal");
    await input.fill(value);
    await input.press("Enter");
  };
  const result = page.getByRole("region", { name: "Tool result" });
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  try {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await consent(0, "/");
    await send("/read " + root + "/");
    await expect(page.getByRole("alert")).toContainText("Permission denied");
    expect(hits).toEqual([]);
    await click("Dismiss");
    await page.getByLabel("Page address").fill(root + "/");
    await consent(1, "/");
    const start = Date.now();
    await click("Review page");
    await expect(result).toContainText("Store timestamps in milliseconds.", {
      timeout: 12000,
    });
    console.log("Tool review to snapshot ms", Date.now() - start);
    await expect(result).toContainText("[1] " + root + "/");
    await expect(result).toContainText("POST · " + root + "/submit");
    await expect(result).not.toContainText("PRIVATE_VALUE");
    await click("Take over");
    await page.getByLabel(/Private draft/).fill("DRAFT_ONLY");
    await expect(page.getByLabel("Page address")).toHaveCount(0);
    await send("/read " + root + "/reference");
    await expect(page.getByRole("alert")).toContainText(
      "Return browser control",
    );
    await click("Dismiss");
    await page.getByLabel("Mission goal").clear();
    await click("Return control");
    await expect(page.getByLabel(/Private draft/)).toHaveCount(0);
    await click("Reject submission");
    await expect(result).toContainText("Submission denied.");
    expect(hits).toEqual(["GET /"]);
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
      await page.locator("main").evaluate((el) => {
        el.scrollTop = 0;
      });
      expect(
        await page.evaluate(() =>
          Array.from(
            document.querySelectorAll(
              "html,main,main section,main form,main pre",
            ),
          )
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.tagName),
        ),
      ).toEqual([]);
      await expect(
        page.getByRole("button", { name: "Stop", exact: true }).first(),
      ).toBeInViewport();
      await page.screenshot({ path: info.outputPath("tools-" + w + ".png") });
    }
    await consent(1, "/reference");
    await click("Review " + root + "/reference");
    await expect(result).toContainText("[1] " + root + "/reference", {
      timeout: 12000,
    });
    await click("Clear result");
    await expect(result).toHaveCount(0);
    await consent(1, "/wait");
    await send("/read " + root + "/wait");
    await expect.poll(() => hits).toContain("GET /wait");
    await click("Stop");
    await expect(page.getByText("Working… Use Stop to cancel.")).toHaveCount(0);
    await expect(result).toHaveCount(0);
    expect(hits).toEqual(["GET /", "GET /reference", "GET /wait"]);
    expect(errors).toEqual([]);
  } finally {
    server.closeAllConnections();
    server.close();
    await app.close();
    const db = await readFile(join(home, "profile", "relay.sqlite"));
    for (const marker of [
      "DRAFT_ONLY",
      "PRIVATE_VALUE",
      "Playback decisions",
      root,
    ])
      expect(db.includes(marker)).toBe(false);
    await rm(home, { recursive: true, force: true });
  }
});
test("selects a screenshot, denies a script and checks reviewed counts without a model", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-file-"));
  const { app, page, errors } = await launchDesktop(home, home);
  const path = join(home, "notes.txt"),
    png = join(home, "screen.png");
  await writeFile(path, "Review one\n\nReview two\n");
  await copyFile("docs/screenshots/yggdrasil-1024.png", png);
  const click = (name: string) =>
    page
      .getByRole("button", { name, exact: true })
      .first()
      .click({ timeout: 5000 });
  const picker = (path: string) =>
    app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      });
    }, path);
  const allow = (response: number) =>
    app.evaluate(({ dialog }, response) => {
      dialog.showMessageBox = async (
        _win,
        opts?: Electron.MessageBoxOptions,
      ) => {
        if (
          !opts?.detail?.includes("/usr/bin/mawk") ||
          !opts.detail.includes("notes.txt") ||
          opts.defaultId !== 0
        )
          throw Error("Incorrect script");
        return { response, checkboxChecked: false };
      };
    }, response);
  try {
    await picker(png);
    const input = page.getByLabel("Mission goal");
    await input.fill("/file");
    await input.press("Enter");
    await expect
      .poll(() =>
        page
          .getByRole("img", { name: /Selected screenshot/ })
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBe(1024);
    await expect(page.getByLabel("Read-only script")).toHaveCount(0);
    await picker(path);
    await click("Choose file");
    await expect(page.getByText(/Review one/)).toBeVisible();
    await allow(0);
    await click("Review script");
    await expect(page.getByRole("alert")).toContainText("Permission denied");
    await click("Dismiss");
    const status = () => page.evaluate(() => window.relay.toolStatus({}));
    expect((await status()).toolHistory?.some((e) => e.tool === "script")).toBe(
      false,
    );
    await allow(1);
    await click("Review script");
    await expect(page.getByText(/3 lines · 4 words/)).toBeVisible();
    await page.getByLabel("Read-only script").selectOption("blanks");
    await click("Review script");
    await expect(
      page.getByText(/1 blank line · independently verified/),
    ).toBeVisible();
    await page.getByText("Recent tool checks").click();
    const checks = await status();
    expect(
      checks.toolHistory?.filter((e) => e.state === "verified"),
    ).toHaveLength(2);
    expect(checks.gateway?.history).toEqual([]);
    await click("Clear result");
    await click("Permissions and settings");
    await page.getByLabel("Tool to block").selectOption("document");
    await click("Block tool");
    await expect(
      page.getByRole("button", { name: "Unblock Selected documents" }),
    ).toBeVisible();
    await click("Tools");
    await click("Choose file");
    await expect(page.getByRole("alert")).toContainText("blocked");
    await expect(page.getByText(/Review one/)).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
