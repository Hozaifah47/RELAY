import { z } from "zod";
export const mode = z.enum(["Observe", "Supervised", "Autopilot"]);
export const lifetime = z.enum(["once", "task", "hour", "project"]);
export const tools = z.enum([
  "routine",
  "relay_note",
  "agent_file",
  "digest",
  "launch",
  "research",
  "compare",
  "document",
  "script",
  "context",
  "team",
  "codex",
  "opencode",
  "model",
]);
export const permissions = z.strictObject({
  mode,
  project: z.string(),
  rules: z.array(
    z.strictObject({
      id: z.uuid(),
      principal: z.string(),
      tool: tools,
      kind: z.union([lifetime, z.literal("deny"), z.literal("day")]),
      expires: z.number().nullable(),
      scope: z.string(),
    }),
  ),
});
export type Mode = z.infer<typeof mode>;
export type Lifetime = z.infer<typeof lifetime>;
export type Tool = z.infer<typeof tools>;
export const policyCommands = {
  policyWithdraw: z.strictObject({ project: z.string() }),
  policyMode: z.strictObject({ mode }),
  policyBlock: z.strictObject({
    project: z.string(),
    tool: tools,
    principal: z
      .string()
      .regex(/^(?:[A-Za-z0-9_-]{1,60}|T3:[A-Za-z0-9][\w./:-]{0,56})$/)
      .optional(),
  }),
  policyRevoke: z.strictObject({ project: z.string(), id: z.uuid() }),
};
