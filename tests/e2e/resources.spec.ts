import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop } from "./harness";

function bytes(root: string): number {
  return readdirSync(root, { withFileTypes: true }).reduce((total, f) => {
    const path = join(root, f.name);
    return (
      total +
      (f.isFile() ? statSync(path).size : f.isDirectory() ? bytes(path) : 0)
    );
  }, 0);
}
// Only descend through children of the disposable Electron process.
function sample(root: number) {
  let rss = 0,
    workers = 0;
  const seen = new Set<number>();
  function visit(pid: number) {
    if (seen.has(pid)) return;
    seen.add(pid);
    const path = "/proc/" + pid;
    try {
      const kib = Number(
        /^VmRSS:\s+(\d+)/m.exec(readFileSync(path + "/status", "utf8"))?.[1] ??
          0,
      );
      rss += kib;
      if (readFileSync(path + "/cmdline", "utf8").includes("/fixtures/acp.cjs"))
        workers++;
      for (const thread of readdirSync(path + "/task")) {
        try {
          for (const child of readFileSync(
            path + "/task/" + thread + "/children",
            "utf8",
          )
            .trim()
            .split(" ")
            .filter(Boolean))
            visit(Number(child));
        } catch {
          /* thread exited */
        }
      }
    } catch {
      /* process exited */
    }
  }
  visit(root);
  return { rss, workers };
}

test("measures first and repeat launch, indexing and a two-worker offline run", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-profile-")),
    notes = join(home, "notes");
  await mkdir(notes);
  for (let i = 0; i < 102; i++)
    await writeFile(
      join(notes, i + ".md"),
      i < 100
        ? "# Unrelated\nOther entry " + i
        : "# Playback\nTiming decision " + i,
    );
  let desktop = await launchDesktop(home, notes);
  let closed = false;
  try {
    const first = desktop.readyMs;
    await desktop.app.close();
    closed = true;
    desktop = await launchDesktop(home, notes);
    closed = false;
    const { app, page, readyMs, errors } = desktop;
    const root = app.process().pid!;
    const idle = sample(root);
    const start = Date.now();
    const state = await page.evaluate(() => window.relay.pick({}));
    const indexed = Date.now();
    expect(state.sources.length).toBe(102);
    const project = state.project!;
    const result = await page.evaluate(
      (project) => window.relay.search({ project, q: "Playback" }),
      project,
    );
    const search = Date.now() - indexed;
    expect(result.matches).toHaveLength(2);
    const batch = await page.evaluate(() => window.relay.runtimeBatch({}));
    expect(batch.project).toBe(project);
    expect(batch).not.toHaveProperty("sources");
    expect(batch).not.toHaveProperty("history");
    console.log(
      "Status bytes",
      JSON.stringify(result).length,
      JSON.stringify(batch).length,
    );
    let peak = 0,
      observed = 0,
      samples = 0;
    const monitor = setInterval(() => {
      const s = sample(root);
      if (s.workers === 2) {
        peak = Math.max(s.rss, peak);
        samples++;
      }
      observed = Math.max(observed, s.workers);
    }, 8);
    try {
      await page.evaluate(
        (project) =>
          window.relay.teamStart({ project, mode: "mixed", limit: 2 }),
        project,
      );
      await expect
        .poll(() =>
          page.evaluate(
            async () => (await window.relay.teamStatus({})).team?.status,
          ),
        )
        .toBe("succeeded");
    } finally {
      clearInterval(monitor);
    }
    const finished = await page.evaluate(() => window.relay.teamStatus({}));
    expect(finished.team?.usage.peak).toBe(2);
    expect(observed).toBe(2);
    await expect.poll(() => sample(root).workers).toBe(0);
    expect(errors).toEqual([]);
    await app.close();
    closed = true;
    console.log(
      "PROFILE",
      JSON.stringify({
        first,
        repeat: readyMs,
        idleKiB: idle.rss,
        twoWorkerKiB: peak,
        samples,
        indexMs: indexed - start,
        searchMs: search,
        profileBytes: bytes(join(home, "profile")),
      }),
    );
  } finally {
    if (!closed) await desktop.app.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("uses keyboard resource controls in high contrast without losing work", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-keyboard-"));
  const notes = join(home, "notes");
  await mkdir(notes);
  await writeFile(join(notes, "cue.md"), "Playback timing decision");
  const { app, page, errors } = await launchDesktop(home, notes);
  try {
    await page.emulateMedia({ contrast: "more", reducedMotion: "reduce" });
    const prompt = page.getByLabel("Mission goal");
    async function enter(text: string) {
      await prompt.fill(text);
      await prompt.press("Enter");
    }
    await enter("/attach");
    await expect(
      page.getByRole("button", { name: "notes", exact: true }).first(),
    ).toBeVisible();
    await enter("Playback timing");
    await expect(
      page.getByRole("button", { name: "Approve once", exact: true }),
    ).toBeVisible();
    await enter("/settings");
    await expect(
      page.getByText("1 indexed note", { exact: true }),
    ).toBeVisible();
    const clear = page.getByRole("button", { name: "Clear read caches" });
    const limit = page.getByLabel("Limit teams to one active worker");
    await clear.focus();
    await page.keyboard.press("Tab");
    await expect(limit).toBeFocused();
    await page.keyboard.press("Space");
    await expect(limit).toBeChecked();
    await page.keyboard.press("Shift+Tab");
    await expect(clear).toBeFocused();
    await expect(page.locator("main")).toContainText("1 cached search");
    for (const [width, height] of [
      [1366, 768],
      [1024, 700],
      [360, 620],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, [width, height]) =>
          BrowserWindow.getAllWindows()[0].setContentSize(width, height),
        [width, height],
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      await page.locator("main").evaluate((el) => (el.scrollTop = 0));
      expect(
        await page
          .locator("main")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      const path = info.outputPath("resources-" + width + ".png");
      if (process.env.RELAY_TEST_X11 === "1") {
        // Only the private desktop capture includes Electron's title bar buttons.
        const { x, y } = await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].getBounds(),
        );
        await page.screenshot();
        execFileSync("import", [
          "-window",
          "root",
          "-crop",
          `${width}x${height}+${x}+${y}`,
          path,
        ]);
      } else await page.screenshot({ path });
    }
    await page.emulateMedia({
      forcedColors: "active",
      reducedMotion: "reduce",
    });
    await expect(clear).toHaveCSS("outline-width", "3px");
    await clear.press("Enter");
    await expect(page.getByRole("alert")).toContainText("journal trimmed");
    const state = await page.evaluate(() => window.relay.agentStatus({}));
    expect(state.resources).toMatchObject({
      reads: 0,
      views: 0,
      singleWorker: true,
    });
    expect(state.current?.state).toBe("waiting");
    await enter("/team");
    await expect(
      page.getByRole("button", { name: "One worker · Settings" }),
    ).toBeDisabled();
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
