import { it, expect } from "vitest";
import {
  readdirSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { TeamRunner } from "../../src/core/team";
import { Store } from "../../src/core/store";
import { tokenizer } from "../../src/core/memory/packet";

const fixture = resolve("tests/fixtures/acp.cjs");
function bytes(dir: string): number {
  return readdirSync(dir, { withFileTypes: true }).reduce((sum, item) => {
    const path = join(dir, item.name);
    return sum + (item.isDirectory() ? bytes(path) : statSync(path).size);
  }, 0);
}
function sample() {
  let count = 0,
    rss = 0;
  for (const thread of readdirSync("/proc/self/task")) {
    try {
      const children = readFileSync(
        "/proc/self/task/" + thread + "/children",
        "utf8",
      );
      for (const pid of children.trim().split(" ").filter(Boolean)) {
        const path = "/proc/" + pid;
        if (
          !readFileSync(path + "/cmdline", "utf8")
            .split("\0")
            .includes(fixture)
        )
          continue;
        const kib = /^VmRSS:\s+(\d+)/m.exec(
          readFileSync(path + "/status", "utf8"),
        );
        if (kib) {
          rss += Number(kib[1]);
          count++;
        }
      }
    } catch {
      /* A sampled child or thread exited. */
    }
  }
  return { count, rss };
}
it.each(["same", "mixed"] as const)(
  "profiles two %s ACP fixture sessions on Linux",
  async (mode) => {
    const root = mkdtempSync(join(tmpdir(), "relay-team-bench-"));
    const db = new Store(root, "migrations");
    let peak = 0,
      children = 0;
    await tokenizer();
    const monitor = setInterval(() => {
      const { rss, count } = sample();
      peak = Math.max(peak, rss);
      children = Math.max(children, count);
    }, 5);
    try {
      const r = new TeamRunner(db, root, fixture);
      const start = performance.now();
      await r.start(mode, 2);
      const ms = Math.round(performance.now() - start);
      expect(r.state?.status).toBe("succeeded");
      expect(r.state?.usage.peak).toBe(2);
      console.log({
        mode,
        ms,
        children,
        peakChildRSSKiB: peak,
        workspaceBytes: bytes(r.state!.directory),
        profileBytes: bytes(root),
        ...r.state!.usage,
      });
    } finally {
      clearInterval(monitor);
      db.db.close();
      rmSync(root, { recursive: true, force: true });
    }
  },
);
