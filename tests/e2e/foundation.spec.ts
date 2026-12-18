import { test, expect, type ElectronApplication } from "@playwright/test";
import { mkdtemp, cp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop } from "./harness";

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
  await cp("sample", notes, { recursive: true });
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
