import { test, expect } from "@playwright/test";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";
import { privateFootprintKiB } from "./renderer-memory";
import { defaultCompanion } from "../../src/shared/companion";

test("X11 title bar maximizes, restores and minimizes to Ember", async ({}, info) => {
  test.skip(process.env.RELAY_TEST_X11 !== "1", "Needs a private X11 display");
  const home = await mkdtemp(join(tmpdir(), "relay-title-"));
  const { app, page } = await launchDesktop(home, home);
  try {
    const state = () =>
      app.evaluate(({ BrowserWindow }) => {
        const windows = BrowserWindow.getAllWindows();
        const main = windows.find((w) => w.getTitle() === "Relay")!;
        return {
          ...main.getBounds(),
          maximized: main.isMaximized(),
          minimized: main.isMinimized(),
          windows: windows.length,
        };
      });
    // Electron draws these buttons outside the renderer on the private desktop.
    const click = async (button: "minimize" | "maximize") => {
      const bounds = await state();
      await expect
        .poll(() => page.evaluate(() => innerWidth))
        .toBe(bounds.width);
      const { right, height } = await page.evaluate(() => {
        const overlay = (
          navigator as Navigator & {
            windowControlsOverlay: { getTitlebarAreaRect(): DOMRect };
          }
        ).windowControlsOverlay;
        const rect = overlay.getTitlebarAreaRect();
        return { right: rect.right, height: rect.height };
      });
      const controls = bounds.width - right;
      expect(controls).toBeGreaterThan(80);
      const x = right + controls * (button === "maximize" ? 0.5 : 1 / 6);
      execFileSync("xdotool", [
        "mousemove",
        String(bounds.x + Math.round(x)),
        String(bounds.y + Math.round(height / 2)),
        "click",
        "1",
      ]);
    };
    const start = await state();
    execFileSync("import", [
      "-window",
      "root",
      "-crop",
      `${start.width}x48+${start.x}+${start.y}`,
      info.outputPath("title-bar.png"),
    ]);
    await click("maximize");
    await expect.poll(state).toMatchObject({ maximized: true });
    await click("maximize");
    await expect
      .poll(state)
      .toMatchObject({ maximized: false, width: start.width });
    await click("minimize");
    await expect.poll(state).toMatchObject({ minimized: true, windows: 2 });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.getTitle() === "Relay")!
        .restore(),
    );
    await expect.poll(state).toMatchObject({ minimized: false, windows: 1 });
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("saves companion settings across relaunch and keeps Wayland disabled", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-ember-"));
  let desktop = await launchDesktop(home, home);
  try {
    const { page } = desktop;
    await page
      .getByRole("button", { name: "Settings", exact: true })
      .first()
      .click();
    const mode = page.getByLabel("Companion mode");
    await expect(mode).toHaveValue("perch");
    await desktop.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(360, 620),
    );
    await mode.selectOption("off");
    await expect(page.getByLabel("Starting corner")).toBeDisabled();
    await expect(page.getByLabel("Reduce motion")).toBeDisabled();
    await mode.selectOption("perch");
    await expect(page.getByLabel("Starting corner")).toBeEnabled();
    expect(
      await page
        .locator("main")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await mode.selectOption("roam");
    await page.getByLabel("Starting corner").selectOption("left");
    for (const label of [
      "Status bubbles",
      "Fire trail during flight",
      "Reduce motion",
    ])
      await page.getByLabel(label).click();
    await expect(page.getByLabel("Reduce motion")).toBeChecked();
    await desktop.app.close();
    desktop = await launchDesktop(home, home);
    const snapshot = await desktop.page.evaluate(() =>
      window.relay.snapshot({}),
    );
    expect(snapshot.companion).toEqual({
      mode: "roam",
      corner: "left",
      trail: false,
      updates: false,
      reduced: true,
    });
    if (process.env.RELAY_TEST_X11 !== "1") {
      expect(snapshot.companionAvailable).toBe(false);
      await desktop.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].minimize(),
      );
      await expect
        .poll(() =>
          desktop.app.evaluate(
            ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
          ),
        )
        .toBe(1);
    }
  } finally {
    await desktop.app.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("X11 desktop passes clicks through Ember and displays real lifecycle events", async ({}, info) => {
  const sustained = process.env.RELAY_TEST_SUSTAINED === "1";
  if (sustained) test.setTimeout(110000);
  test.skip(
    process.env.RELAY_TEST_X11 !== "1",
    "Needs a dedicated composited X11 test desktop",
  );
  const home = await mkdtemp(join(tmpdir(), "relay-ember-x11-"));
  const notes = join(home, "notes");
  await mkdir(notes);
  await writeFile(join(notes, "review.md"), "Playback timing decision");
  const { app, page, errors } = await launchDesktop(home, notes);
  const child = app.process();
  try {
    const { id, receiver } = await app.evaluate(
      async ({ BrowserWindow, app, screen }) => {
        const main = BrowserWindow.getAllWindows()[0];
        const target = new BrowserWindow({
          ...screen.getPrimaryDisplay().workArea,
          frame: false,
          show: false,
          backgroundColor: "#24454a",
          webPreferences: {
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
          },
        });
        await target.loadURL(
          "data:text/html,<style>body{background:%2324454a}</style>",
        );
        await target.webContents.executeJavaScript(
          'document.onclick=()=>document.title="received";void 0',
        );
        target.showInactive();
        const log: (string | null)[] = [];
        Object.assign(globalThis, { emberEvents: log });
        app.on("browser-window-created", (_, win) => {
          const send = win.webContents.send.bind(win.webContents);
          win.webContents.send = (channel, ...args) => {
            if (channel === "ember:state")
              log.push(args[0].event?.kind ?? null);
            send(channel, ...args);
          };
        });
        return { id: main.id, receiver: target.id };
      },
    );
    const toggle = async (minimize: boolean) =>
      app.evaluate(
        ({ BrowserWindow }, { id, minimize }) => {
          const main = BrowserWindow.fromId(id)!;
          if (minimize) main.minimize();
          else main.restore();
        },
        { id, minimize },
      );
    const count = () =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
    const events = () =>
      app.evaluate(
        () => (globalThis as unknown as { emberEvents: string[] }).emberEvents,
      );
    const pixel = () =>
      app.evaluate(
        async ({ BrowserWindow }, { id, receiver }) => {
          const win = BrowserWindow.getAllWindows().find(
            (w) => w.id !== id && w.id !== receiver,
          );
          if (!win?.isVisible()) return null;
          const ink = await win.webContents.executeJavaScript(`(()=>{
        const canvas=document.querySelector("canvas");
        const px=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
        let count=0,x=0,y=0;
        for(let i=3;i<px.length;i+=4)if(px[i]){count++;x+=(i-3)/4%canvas.width;y+=Math.floor(i/4/canvas.width);}
        return {count,x:x/count,y:y/count,alpha:px[3],bridge:typeof window.relay};
      })()`);
          const bounds = win.getBounds();
          return {
            ...ink,
            focused: win.isFocused(),
            x: Math.round(bounds.x + ink.x),
            y: Math.round(bounds.y + ink.y),
            pid: win.webContents.getOSProcessId(),
          };
        },
        { id, receiver },
      );
    await toggle(true);
    await expect.poll(count).toBe(3);
    await toggle(true);
    await expect
      .poll(async () => (await pixel())?.count ?? 0)
      .toBeGreaterThan(100);
    const point = await pixel();
    expect(point).toMatchObject({
      alpha: 0,
      focused: false,
      bridge: "undefined",
    });
    expect(await count()).toBe(3);
    execFileSync("xdotool", [
      "mousemove",
      String(point.x),
      String(point.y),
      "click",
      "1",
    ]);
    await expect
      .poll(() =>
        app.evaluate(
          ({ BrowserWindow }, receiver) =>
            BrowserWindow.fromId(receiver)?.webContents.getTitle(),
          receiver,
        ),
      )
      .toBe("received");
    const prefs = {
      ...defaultCompanion,
      mode: "roam" as const,
      corner: "left" as const,
    };
    await page.evaluate(
      (settings) => window.relay.saveCompanion(settings),
      prefs,
    );
    await expect.poll(async () => (await pixel())?.x).toBeLessThan(180);
    const exercise = process.env.RELAY_TEST_ACCEPTANCE === "1";
    if (exercise) {
      await page.evaluate(() =>
        window.relay.agentStart({
          original: "Private task",
          goal: "Private task",
          project: null,
        }),
      );
      await expect.poll(events).toContain("working");
    } else {
      const state = await page.evaluate(async () => {
        const project = (await window.relay.pick({})).project!;
        const preview = await window.relay.plan({
          project,
          goal: "Playback timing",
          budget: 2000,
        });
        return preview.current?.state;
      });
      expect(state).toBe("waiting");
    }
    await expect.poll(events).toContain("review");
    await expect.poll(async () => (await pixel())?.x).toBeGreaterThan(275);
    execFileSync("import", [
      "-window",
      "root",
      info.outputPath("ember-x11.png"),
    ]);
    const measure = async (mode: string) => {
      const pid = (await pixel()).pid as number;
      const duration = sustained ? 30000 : 1500;
      const privateKiB = () => {
        try {
          const rollup = readFileSync("/proc/" + pid + "/smaps_rollup", "utf8");
          const values = [
            ...rollup.matchAll(/^Private_(?:Clean|Dirty):\s+(\d+)/gm),
          ];
          return values.length === 2
            ? values.reduce((sum, v) => sum + Number(v[1]), 0)
            : null;
        } catch {
          return null;
        }
      };
      const initial = privateKiB();
      const before = sustained
        ? await privateFootprintKiB(page, pid)
        : undefined;
      const sample = await app.evaluate(
        async ({ app }, { pid, duration }) => {
          const read = () => app.getAppMetrics().find((m) => m.pid === pid);
          read();
          await new Promise((resolve) => setTimeout(resolve, duration));
          const { memory, cpu } = read()!;
          return {
            rssKiB: memory.workingSetSize,
            percentCPUUsage: cpu.percentCPUUsage,
          };
        },
        { pid, duration },
      );
      const after = sustained
        ? await privateFootprintKiB(page, pid)
        : undefined;
      expect((await pixel())?.pid).toBe(pid);
      console.log(
        "Ember renderer",
        mode,
        JSON.stringify({
          ...sample,
          duration,
          initialPrivateKiB: initial,
          finalPrivateKiB: privateKiB(),
          initialFootprintKiB: before,
          finalFootprintKiB: after,
        }),
      );
    };
    await measure("roam");
    await toggle(false);
    await expect.poll(count).toBe(2);
    await toggle(true);
    await expect.poll(count).toBe(3);
    if (exercise) {
      for (let i = 0; i < 2; i++) {
        await expect
          .poll(() =>
            page.evaluate(
              async () => (await window.relay.agentStatus({})).agent?.status,
            ),
          )
          .toBe("waiting");
        await page.evaluate(async () => {
          const s = (await window.relay.agentStatus({})).agent!;
          return window.relay.agentDecide({
            id: s.id,
            digest: s.pending!.hash,
            allow: false,
            lifetime: "once",
          });
        });
      }
      await page.evaluate(async () => {
        const s = (await window.relay.agentStatus({})).agent!;
        await window.relay.agentInterrupt({ id: s.id });
        await window.relay.agentResume({ id: s.id });
      });
      await expect.poll(events).toContain("paused");
      await expect.poll(events).toContain("done");
      await page.evaluate(() =>
        window.relay.agentProbe({ target: "installed" }).catch(() => {}),
      );
      await expect.poll(events).toContain("blocked");
    } else {
      const decide = (decision: "pause" | "deny") =>
        page.evaluate(async (decision) => {
          const { project, current } = await window.relay.snapshot({});
          if (!project || !current?.payload)
            throw Error("Missing digest review.");
          const { id, seq, payload } = current;
          const result = await window.relay.decide({
            project,
            id,
            seq,
            digest: payload.digest,
            decision,
          });
          return result.current?.state;
        }, decision);
      expect(await decide("pause")).toBe("paused");
      await expect.poll(events).toContain("paused");
      expect(await decide("deny")).toBe("denied");
      await expect.poll(async () => (await events()).at(-1)).toBe("idle");
      expect(await readdir(notes)).toEqual(["review.md"]);
    }
    await page.evaluate(
      (settings) =>
        window.relay.saveCompanion({
          ...settings,
          updates: false,
          reduced: true,
        }),
      prefs,
    );
    await expect.poll(async () => (await events()).at(-1)).toBeNull();
    await expect.poll(async () => (await pixel())?.x).toBeLessThan(180);
    await measure("reduced");
    await page.evaluate(
      (settings) => window.relay.saveCompanion({ ...settings, mode: "off" }),
      prefs,
    );
    await expect.poll(count).toBe(2);
    await page.evaluate(
      (settings) => window.relay.saveCompanion(settings),
      prefs,
    );
    await expect.poll(count).toBe(3);
    await app.evaluate(
      ({ BrowserWindow }, receiver) =>
        BrowserWindow.fromId(receiver)?.destroy(),
      receiver,
    );
    expect(errors).toEqual([]);
    await app.evaluate(
      ({ BrowserWindow }, id) => BrowserWindow.fromId(id)?.close(),
      id,
    );
    await expect.poll(() => child.exitCode).toBe(0);
  } finally {
    if (child.exitCode === null) await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
