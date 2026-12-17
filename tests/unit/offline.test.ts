import { it, expect, beforeEach, afterEach } from "vitest";
import {
  mkdtemp,
  mkdir,
  writeFile,
  symlink,
  readdir,
  readFile,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Relay } from "../../src/core/relay";
import { estimate } from "../../src/core/files";
import { validate, type Mission, type Args } from "../../src/shared/protocol";
let home: string, notes: string, r: Relay, project: string;
const goal = "Find the playback decisions in these notes and save a digest.";
const plan = async () =>
  (await r.handle({ op: "plan", args: { project, goal, budget: 200 } }))
    .current!;
const decide = (m: Mission, decision: Args<"decide">["decision"]) =>
  r.handle({
    op: "decide",
    args: {
      project,
      id: m.id,
      seq: m.seq,
      digest: m.payload!.digest,
      decision,
    },
  });
const put = (name: string, body: string) => writeFile(join(notes, name), body);
const outputs = async () =>
  (await readdir(notes)).filter((n) => n.startsWith("relay-"));
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "relay-"));
  notes = join(home, "notes");
  await mkdir(notes);
  r = new Relay(home, "migrations");
  await put("player.md", "# Playback\nOffline only");
  project = (await r.handle({ op: "pick", args: {} }, notes)).project!;
});
afterEach(async () => {
  r.db.close();
  await rm(home, { recursive: true, force: true });
});
it("indexes a scoped fixture, reuses exact packets, refreshes and forgets across restart", async () => {
  const unrelated = "Travel checklist. Pack a bag.";
  await Promise.all(
    Array.from({ length: 100 }, (_, n) => put(n + ".txt", unrelated)),
  );
  const texts = [
    "# Playback\nOffline only",
    "Playback seek review",
    "Playback decision in milliseconds",
    "Playback obsolete",
  ];
  await put("review.txt", texts[1]);
  await put("decision.md", texts[2]);
  await put("stale.md", texts[3]);
  await put(".gitignore", "scratch.md");
  await put("scratch.md", "Playback ignored");
  await put("binary.md", "Playback\0");
  await put("keys.md", "Playback password=unsafe");
  const other = join(home, "other");
  await mkdir(other);
  await writeFile(join(other, "private.md"), "Playback FORBIDDEN");
  await symlink(other, join(notes, "link"));
  const foreign = await r.handle({ op: "pick", args: {} }, other);
  await expect(plan()).rejects.toThrow("scope");
  expect(foreign.sources.length).toBe(1);
  await r.handle({ op: "select", args: { project } });
  const m = await plan();
  expect(r.sources(project)).toHaveLength(104);
  expect(m.payload!.items.map((i) => i.body).sort()).toEqual(
    texts.slice(0, 3).sort(),
  );
  expect(m.payload!.used).toBeLessThanOrEqual(200);
  console.log(
    "Estimated memory tokens",
    m.payload!.used,
    "of",
    estimate(unrelated.repeat(100) + texts.join("")),
  );
  await put("player.md", "Playback updated");
  const next = await plan();
  expect(next.payload!.hits).toBe(0);
  expect(next.payload!.items.some((i) => i.body === "Playback updated")).toBe(
    true,
  );
  expect((await plan()).payload!.hits).toBe(3);
  const id = next.payload!.items.find((i) => i.path === "decision.md")!.id;
  await r.handle({ op: "forget", args: { project, id } });
  r.db.close();
  r = new Relay(home, "migrations");
  expect((await plan()).payload!.items).toHaveLength(2);
  expect(JSON.stringify(r.view())).not.toContain("milliseconds");
  expect(r.get(project, m.id).payload).toBeNull();
  expect(
    r.rows("SELECT * FROM chunks WHERE chunks MATCH 'milliseconds'"),
  ).toHaveLength(0);
});
it("keeps denials, Stop, changed grants, revoked access and stale approvals effect-free", async () => {
  const denied = await plan();
  await decide(denied, "deny");
  await expect(decide(denied, "approve")).rejects.toThrow();
  const m = await plan();
  expect(() =>
    validate("plan", { project, goal, budget: 300, target: "rogue" }),
  ).toThrow();
  await expect(
    decide(
      { ...m, payload: { ...m.payload!, digest: "0".repeat(64) } },
      "approve",
    ),
  ).rejects.toThrow();
  const paused = (await decide(m, "pause")).current!;
  await expect(decide(paused, "approve")).rejects.toThrow();
  await decide(paused, "stop");
  const stale = await plan();
  await put("player.md", "Playback differs");
  expect((await decide(stale, "approve")).current!.state).toBe("stale");
  const revoked = await plan();
  await r.handle({ op: "revoke", args: { project } });
  await expect(decide(revoked, "approve")).rejects.toThrow();
  expect(await outputs()).toEqual([]);
});
it("creates once, escapes links and verifies on restart", async () => {
  await put("a (1).txt", "Playback [request](https://example.org)");
  const m = await plan();
  const result = (await decide(m, "approve")).current!;
  expect(result.state).toBe("verified");
  r.db.close();
  r = new Relay(home, "migrations");
  expect(r.view().current?.events.map((e) => e.seq)).toEqual([1, 2, 3]);
  const { opened } = await decide(result, "reopen");
  expect(opened).toContain("a%20%281%29.txt#L1-L1");
  expect(opened).toContain("    Playback [request]");
  await expect(decide(m, "approve")).rejects.toThrow();
  expect(await outputs()).toHaveLength(1);
});
it("preserves existing files and reconciles an interrupted acknowledgment without repeating", async () => {
  const m = await plan();
  await put(m.payload!.target, "original");
  expect((await decide(m, "approve")).current!.state).toBe("failed");
  expect(await readFile(join(notes, m.payload!.target), "utf8")).toBe(
    "original",
  );
  const task = await plan();
  r.transition(task.id, "writing", "intent");
  r.db.close();
  r = new Relay(home, "migrations");
  expect(r.view().current?.state).toBe("uncertain");
  await expect(decide(r.view().current!, "approve")).rejects.toThrow();
  expect(await outputs()).toHaveLength(1);
});
