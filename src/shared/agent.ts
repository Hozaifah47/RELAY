import { z } from "zod";
export const brief = z.strictObject({
  original: z.string().trim().min(1).max(2000),
  goal: z.string().trim().min(1).max(2000),
  assumptions: z.array(z.string()),
  locked: z.array(z.string()),
  deliverables: z.array(z.string()),
  dependencies: z.array(z.string()),
  owners: z.array(z.string()),
  budget: z.number().int().max(2000),
  tools: z.array(z.literal("relay_note")),
  checks: z.array(z.string()),
});
export function template(original: string, goal = original) {
  const lyrics = /offline lyrics/i.test(original);
  return {
    original,
    goal,
    assumptions: ["Local fixture only"],
    locked: lyrics ? ["offline", "unchanged layout"] : [],
    deliverables: lyrics
      ? ["Parser and display share integer milliseconds"]
      : ["Two test notes"],
    dependencies: lyrics ? ["Agree on timing before implementation"] : [],
    owners: lyrics ? ["parser", "display"] : ["solo"],
    budget: 2000,
    tools: ["relay_note"] as "relay_note"[],
    checks: lyrics
      ? ["Offline playback", "Layout comparison"]
      : ["Read back approved output"],
  };
}
export const sessionState = z.object({
  id: z.uuid(),
  brief,
  model: z.string().optional(),
  status: z.enum([
    "starting",
    "running",
    "waiting",
    "interrupting",
    "interrupted",
    "completed",
    "failed",
    "uncertain",
  ]),
  thread: z.string().optional(),
  log: z.array(z.string()),
  logTimes: z.array(z.number()).optional(),
  started: z.number().optional(),
  updated: z.number().optional(),
  usage: z.number().optional(),
  directory: z.string(),
  pending: z
    .object({
      request: z.union([z.number(), z.string()]),
      name: z.string(),
      text: z.string(),
      hash: z.string(),
      expires: z.number(),
    })
    .optional(),
});
export type SessionState = z.infer<typeof sessionState>;
