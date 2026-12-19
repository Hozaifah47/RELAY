import { z } from "zod";
import { sensitive } from "./privacy";
export const profile = z.enum(["OpenCode", "Antigravity"]);
export type Profile = z.infer<typeof profile>;
export const routes = z.enum(["Auto", "Solo", "Pair", "Parallel", "Council"]);
const bounded = (max: number, min = 1) => z.number().int().min(min).max(max);
export const limits = z.strictObject({
  calls: bounded(100),
  tokens: bounded(100000),
  seconds: bounded(600),
  retries: bounded(3, 0),
  repairs: bounded(4, 0),
});
export const defaults = {
  calls: 32,
  tokens: 16000,
  seconds: 60,
  retries: 1,
  repairs: 2,
};
export const note = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(
    (s) =>
      !sensitive.test(s) &&
      !/[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(s),
  );
const name = z.string().regex(/^[A-Z][a-zA-Z0-9-]{0,23}$/);
export const plan = z.strictObject({
  goal: note,
  tasks: z
    .array(
      z.strictObject({ id: name, needs: z.array(name).max(12), text: note }),
    )
    .min(1)
    .max(12),
  projectOutput: z.boolean(),
});
export type Plan = z.infer<typeof plan>;
export const kinds = z.enum([
  "message",
  "question",
  "blocker",
  "review",
  "artifact",
  "mention",
]);
export const post = z.strictObject({
  to: name,
  text: note,
  kind: kinds,
  artifact: z.string().max(40).optional(),
});
const delivery = z.object({
  id: z.uuid(),
  from: z.string(),
  to: z.string(),
  task: z.string().optional(),
  text: z.string(),
  stamp: z.number(),
  kind: kinds.default("message"),
  artifact: z.string().optional(),
  state: z
    .enum(["queued", "sent", "delivered", "cancelled", "unconfirmed"])
    .default("unconfirmed"),
});
export type Message = z.infer<typeof delivery>;
export const change = z.strictObject({
  id: z.uuid(),
  file: z.string().regex(/^[A-Za-z0-9-]{1,30}\.(txt|cjs)$/),
  review: z.uuid(),
  action: z.enum(["apply", "rollback"]),
});
export type Change = z.infer<typeof change>;
export const options = z.strictObject({
  route: routes.optional(),
  limits: limits.optional(),
  plan: plan.optional(),
  hold: z.boolean().optional(),
});
export type Options = z.infer<typeof options>;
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
  lease: z.uuid().optional(),
  attempts: z.number().default(0).optional(),
  failures: z.array(z.string()).optional(),
  kind: z
    .enum(["draft", "proposal", "decision", "audit", "combined"])
    .optional(),
  session: z.string().optional(),
  capabilities: z.array(z.string()).optional(),
  revision: z.number().optional(),
  handoff: z.string().optional(),
});
export type Step = z.infer<typeof step>;
export const team = z.object({
  id: z.uuid(),
  directory: z.string(),
  mode: z.enum(["same", "mixed"]),
  limit: z.union([z.literal(1), z.literal(2)]),
  steps: z.array(step),
  messages: z.array(delivery),
  status: z.enum([
    "running",
    "paused",
    "failed",
    "succeeded",
    "stopping",
    "cancelled",
  ]),
  project: z.string().default("local"),
  cancelRequested: z.boolean().optional(),
  route: routes.default("Parallel"),
  plan: plan.optional(),
  limits: limits.default(defaults),
  usage: z
    .object({
      calls: z.number(),
      tokens: z.number(),
      repairs: z.number(),
      elapsed: z.number(),
      peak: z.number(),
    })
    .default({ calls: 0, tokens: 0, repairs: 0, elapsed: 0, peak: 0 }),
  target: z.string().optional(),
  identity: z.string().optional(),
  review: z.uuid().optional(),
  expires: z.number().optional(),
  effects: z
    .record(
      z.string(),
      z.object({
        state: z.enum([
          "applying",
          "applied",
          "rolling back",
          "rolled back",
          "uncertain",
        ]),
        fingerprint: z.string().optional(),
      }),
    )
    .default({}),
  testOnly: z.boolean().default(false),
  issue: z.string().optional(),
  format: z.enum(["plain", "titled"]).optional(),
  seq: z.number().default(0),
  base: z.string(),
  patches: z.record(z.string(), z.string()),
});
export type Team = z.infer<typeof team>;
export function order(steps: Step[]) {
  const writers = new Set<string>(),
    ids = new Set<string>();
  for (const s of steps) {
    if (
      !name.safeParse(s.id).success ||
      new Set(s.needs).size !== s.needs.length
    )
      throw Error("Invalid task or repeated dependency");
    if (ids.has(s.id)) throw Error("Duplicate task");
    ids.add(s.id);
    for (const path of s.writes) {
      if (!/^[a-zA-Z0-9-]+\.(txt|cjs)$/.test(path))
        throw Error("Invalid output");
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
