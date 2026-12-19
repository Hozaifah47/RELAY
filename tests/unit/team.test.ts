import { it, expect } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { TeamRunner } from "../../src/core/team";
import { Store } from "../../src/core/store";
import { tasks, order } from "../../src/shared/team";
it("rejects cycles, missing prerequisites and duplicate writers", () => {
  const steps = tasks(false);
  steps[0].needs = ["Verify"];
  expect(() => order(steps)).toThrow();
  steps[0].needs = ["unknown"];
  expect(() => order(steps)).toThrow();
  steps[0].needs = [];
  steps[0].writes = ["parser.cjs"];
  expect(() => order(steps)).toThrow();
});
it.each(["same", "mixed"] as const)(
  "runs %s profile fixtures with reproducible review evidence",
  async (mode) => {
    const root = mkdtempSync(join(tmpdir(), "relay-team-")),
      fixture = resolve("tests/fixtures/acp.cjs");
    let db = new Store(root, "migrations");
    try {
      let runner = new TeamRunner(db, root, fixture);
      await runner.start(mode, 2);
      expect(runner.state?.status).toBe("succeeded");
      db.db.close();
      db = new Store(root, "migrations");
      runner = new TeamRunner(db, root, fixture);
      const t = runner.state!;
      expect(
        t.messages.find((m) => m.from === "Parser" && m.to === "Display")
          ?.state,
      ).toBe("delivered");
      expect(t.steps[1].session).not.toBe(t.steps[2].session);
      expect(t.steps[2].owner).toBe(
        mode === "same" ? "OpenCode" : "Antigravity",
      );
      expect(t.usage.peak).toBe(2);
      expect(t.usage.repairs).toBe(1);
      expect(runner.state?.steps[3].evidence).toContain("FAIL backward seek");
      expect(runner.state?.steps[5].evidence).toContain(
        "PASS offline playback",
      );
      expect(runner.state?.steps[5].evidence).toContain(
        "layout SHA-256 unchanged",
      );
    } finally {
      db.db.close();
      rmSync(root, { recursive: true, force: true });
    }
  },
);
it("reassigns from a checkpoint and refuses a conflicting integration file", async () => {
  const root = mkdtempSync(join(tmpdir(), "relay-handoff-")),
    fixture = resolve("tests/fixtures/acp.cjs");
  const db = new Store(root, "migrations"),
    runner = new TeamRunner(db, root, fixture);
  try {
    const work = runner.start("same", 1);
    runner.stop();
    await work;
    const t = runner.state!;
    expect(t.status).toBe("paused");
    const path = join(t.directory, "original", "layout.html"),
      before = readFileSync(path);
    await runner.resume(t.id, "Antigravity");
    expect(t.status).toBe("succeeded");
    expect(t.steps[1].owner).toBe("Antigravity");
    expect(
      t.messages.filter((m) => m.from === "Parser" && m.to === "Display"),
    ).toHaveLength(1);
    const conflict = runner.start("mixed", 1);
    const target = join(runner.state!.directory, "integration", "parser.cjs");
    writeFileSync(target, "local edit");
    await conflict;
    expect(runner.state!.status).toBe("failed");
    expect(readFileSync(target, "utf8")).toBe("local edit");
    expect(
      readFileSync(join(runner.state!.directory, "original", "layout.html")),
    ).toEqual(before);
  } finally {
    db.db.close();
    rmSync(root, { recursive: true, force: true });
  }
});
