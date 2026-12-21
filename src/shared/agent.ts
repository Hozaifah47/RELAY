import { exercises } from "./build";
import { z } from "zod";
const instruction = z.string().trim().min(1).max(1000);
export const edits = z.strictObject({
  instructions: instruction.optional(),
  checks: z.array(instruction).min(1).max(12).optional(),
  budget: z.number().int().min(100).max(2000).optional(),
});
export type Edits = z.infer<typeof edits>;
export const brief = z.strictObject({
  original: z.string().trim().min(1).max(2000),
  goal: z.string().trim().min(1).max(2000),
  assumptions: z.array(z.string()),
  locked: z.array(z.string()),
  deliverables: z.array(z.string()),
  dependencies: z.array(z.string()),
  owners: z.array(z.string()),
  instructions: instruction.optional(),
  budget: z.number().int().max(2000),
  tools: z.array(z.literal("relay_note")),
  checks: z.array(z.string()),
});
export function template(
  original: string,
  goal = original,
  options: Edits = {},
) {
  if (!exercises) throw Error("Test templates are disabled.");
  const lyrics = /offline lyrics/i.test(original);
  return {
    original: original.trim(),
    goal: goal.trim(),
    assumptions: ["Local fixture only"],
    locked: lyrics ? ["offline", "unchanged layout"] : [],
    deliverables: lyrics
      ? ["Parser and display share integer milliseconds"]
      : ["Two test notes"],
    dependencies: lyrics ? ["Agree on timing before implementation"] : [],
    owners: lyrics ? ["parser", "display"] : ["solo"],
    instructions:
      options.instructions ??
      (lyrics
        ? "Parser supplies integer milliseconds to Display. Check playback and layout offline."
        : "Solo creates the two reviewed notes and verifies their contents."),
    budget: options.budget ?? 2000,
    tools: ["relay_note"] as "relay_note"[],
    checks:
      options.checks ??
      (lyrics
        ? ["Offline playback", "Layout comparison"]
        : ["Read back approved output"]),
  };
}
export const version = z.strictObject({
  revision: z.uuid(),
  parent: z.uuid().nullable(),
  stamp: z.number(),
  brief,
  model: z.string(),
});
export const draft = z.strictObject({
  original: brief.shape.original,
  goal: brief.shape.goal,
  options: edits.optional(),
  model: z.enum(["fixture", "fixture-compact"]).optional(),
});
export const sessionState = z.object({
  id: z.uuid(),
  project: z.string().optional(),
  revision: z.uuid().optional(),
  identity: z.string().optional(),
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
    "superseded",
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
