import { z } from "zod";
export const profile = z.enum(["OpenCode", "Antigravity"]);
export const step = z.object({
  id: z.string(),
  owner: z.string(),
  needs: z.array(z.string()),
  writes: z.array(z.string()),
  status: z.enum([
    "queued",
    "ready",
    "running",
    "waiting",
    "paused",
    "verifying",
    "succeeded",
    "failed",
    "cancelled",
    "blocked",
  ]),
  evidence: z.string().optional(),
  started: z.number().optional(),
  finished: z.number().optional(),
});
export type Step = z.infer<typeof step>;
export const team = z.object({
  id: z.uuid(),
  directory: z.string(),
  mode: z.enum(["same", "mixed"]),
  limit: z.union([z.literal(1), z.literal(2)]),
  steps: z.array(step),
  messages: z.array(
    z.object({
      id: z.uuid(),
      from: z.string(),
      to: z.string(),
      text: z.string(),
      stamp: z.number(),
    }),
  ),
  status: z.enum(["running", "paused", "failed", "succeeded", "stopping"]),
  base: z.string(),
  patches: z.record(z.string(), z.string()),
});
export type Team = z.infer<typeof team>;
export function order(steps: Step[]) {
  const writers = new Set<string>(),
    ids = new Set<string>();
  for (const s of steps) {
    if (ids.has(s.id)) throw Error("Duplicate task");
    ids.add(s.id);
    for (const path of s.writes) {
      if (writers.has(path)) throw Error("Conflicting writers");
      writers.add(path);
    }
  }
  const done = new Set<string>();
  while (done.size < steps.length) {
    const ready = steps.filter(
      (s) => !done.has(s.id) && s.needs.every((k) => done.has(k)),
    );
    if (!ready.length) throw Error("Cycle or missing dependency");
    for (const s of ready) done.add(s.id);
  }
  return [...done];
}
export const contract =
  "Timestamp is an integer in milliseconds. Select the last line with time <= position, including after backward seeks.";
export function tasks(mixed: boolean): Step[] {
  const make = (
    id: string,
    owner: string,
    needs: string[] = [],
    writes: string[] = [],
  ): Step => ({ id, owner, needs, writes, status: "queued" });
  return [
    make("Timing", "Lead"),
    make("Parser", "OpenCode", ["Timing"], ["parser.cjs"]),
    make(
      "Display",
      mixed ? "Antigravity" : "OpenCode",
      ["Timing"],
      ["display.cjs"],
    ),
    make("Review", "Reviewer", ["Parser", "Display"]),
    make(
      "Repair",
      mixed ? "Antigravity" : "OpenCode",
      ["Review"],
      ["fixed.cjs"],
    ),
    make("Verify", "Reviewer", ["Repair"]),
  ];
}
