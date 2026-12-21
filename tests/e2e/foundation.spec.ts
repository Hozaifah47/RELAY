import { test, expect, type ElectronApplication } from "@playwright/test";
import { mkdtemp, cp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop } from "./harness";
import { commands } from "../../src/shared/protocol";

test("the renderer stays local and exposes only validated named operations", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-window-"));
  const { app, page, errors } = await launchDesktop(home, home);
  try {
    expect(page.url()).toBe("relay://app/index.html");
    const result = await page.evaluate(async () => {
      const bridge = window.relay;
      let rejected = false;
      try {
        await Reflect.apply(bridge.snapshot, undefined, [{ folder: "/tmp" }]);
      } catch {
        rejected = true;
      }
      const globals = Object.keys(window).filter((k) =>
        ["require", "ipcRenderer", "process", "Buffer", "module"].includes(k),
      );
      const blocked = await Promise.all(
        [
          "https://example.invalid/",
          "file:///etc/hostname",
          "relay://app/index.html",
        ].map((path) =>
          fetch(path).then(
            () => false,
            () => true,
          ),
        ),
      );
      const popup = window.open("relay://app/index.html");
      return {
        globals,
        methods: Object.keys(bridge).sort(),
        blocked,
        popup: popup === null,
        rejected,
        permission: await Notification.requestPermission(),
      };
    });
    expect(result).toEqual({
      globals: [],
      methods: [
        ...Object.keys(commands),
        "onGraphInvalidation",
        "onWorkflows",
      ].sort(),
      blocked: [true, true, true],
      popup: true,
      rejected: true,
      permission: "denied",
    });
    const cancelled = await app.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      return new Promise<boolean>((resolve, reject) => {
        contents.once("will-frame-navigate", (event) =>
          resolve(event.defaultPrevented),
        );
        void contents
          .executeJavaScript(
            'window.location.assign("relay://app/assets/blocked.js")',
          )
          .catch(reject);
      });
    });
    expect(cancelled).toBe(true);
    expect(
      await page.evaluate(async () => ({
        project: (await window.relay.snapshot({})).project,
        url: window.location.href,
      })),
    ).toEqual({ project: null, url: "relay://app/index.html" });
    expect(app.windows()).toHaveLength(1);
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("a native folder result cannot cross a renderer reload", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-dialog-")),
    notes = join(home, "notes");
  await cp("tests/notes", notes, { recursive: true });
  const { app, page } = await launchDesktop(home, notes);
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () =>
        new Promise((resolve) => {
          Reflect.set(dialog, "finishTestPicker", () =>
            resolve({ canceled: false, filePaths: [folder] }),
          );
        });
    }, notes);
    await page.evaluate(() => {
      void window.relay.pick({}).catch(() => {});
    });
    await expect
      .poll(() =>
        app.evaluate(({ dialog }) => Reflect.has(dialog, "finishTestPicker")),
      )
      .toBe(true);
    await page.reload();
    await expect(page.getByLabel("Mission goal")).toBeVisible();
    await app.evaluate(({ dialog }) => {
      Reflect.get(dialog, "finishTestPicker")();
    });
    const snap = await page.evaluate(() => window.relay.snapshot({}));
    expect(snap.project).toBeNull();
    expect(snap.projects).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});

const relayCores = (app: ElectronApplication) =>
  app.evaluate(({ app }) =>
    app
      .getAppMetrics()
      .filter((p) => p.type === "Utility" && p.name === "Relay Core")
      .map((p) => p.pid),
  );

test("the supervised utility restores a pending mission after a crash without writing", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-restart-")),
    notes = join(home, "notes");
  await cp("tests/notes", notes, { recursive: true });
  const { app, page, errors } = await launchDesktop(home, notes);
  try {
    const before = await readdir(notes);
    const project = await page.evaluate(
      async () => (await window.relay.pick({})).project,
    );
    expect(project).toBeTruthy();
    const preview = await page.evaluate(
      async (project) =>
        (
          await window.relay.plan({
            project,
            goal: "Find playback decisions",
            budget: 2000,
          })
        ).current,
      project!,
    );
    expect(preview?.state).toBe("waiting");
    expect(preview?.payload?.items).toHaveLength(2);
    await expect.poll(() => relayCores(app)).toHaveLength(1);
    const [pid] = await relayCores(app);
    await app.evaluate(({ app }, pid) => {
      const owned = app
        .getAppMetrics()
        .find(
          (p) =>
            p.pid === pid && p.name === "Relay Core" && p.type === "Utility",
        );
      if (!owned) throw Error("Expected this test app’s Relay Core");
      process.kill(owned.pid, "SIGKILL");
    }, pid);
    await expect.poll(() => relayCores(app)).toHaveLength(0);
    const next = await page.evaluate(() => window.relay.snapshot({}));
    expect(next.current).toEqual(preview);
    const children = await relayCores(app);
    expect(children).toHaveLength(1);
    expect(children[0]).not.toBe(pid);
    expect(await readdir(notes)).toEqual(before);
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
