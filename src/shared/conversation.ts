import { z } from "zod";
import { preference } from "./delegation";
import { prompt } from "./gateway";
export const identity =
  "You are RELAY, a warm, concise personal assistant. Converse naturally, ask useful questions and help reason through decisions. Give plans as proposals. Never claim to have used a tool, changed files or completed a mission. Only RELAY can authorize actions.";
export const settings = z.strictObject({
  instructions: prompt.default(identity),
  context: z.union([z.literal(""), prompt]).default(""),
  primary: preference.optional(),
  fallback: preference.optional(),
  memory: z.boolean().default(true),
});
export type CoreSettings = z.infer<typeof settings>;
const turn = z.object({
  id: z.uuid(),
  question: prompt,
  direction: z.string().max(1600),
  answer: z.string().nullable(),
  intent: z.enum(["conversation", "planning", "research", "execution"]),
  model: z.string().nullable(),
  tokens: z.number().nullable(),
  stamp: z.number(),
});
export const conversation = z.strictObject({
  settings,
  linked: z.uuid().nullable(),
  personalEnabled: z.boolean(),
  previousSettings: settings.optional(),
  turns: z.array(turn),
  summary: z.string(),
  search: z.string(),
  offset: z.number().int().nonnegative(),
  more: z.boolean(),
  notice: z.string().optional(),
});
export type Conversation = z.infer<typeof conversation>;
const scope = { project: z.uuid().nullable() };
export const conversationCommands = {
  chatProject: z.strictObject({ project: z.uuid(), linked: z.boolean() }),
  chatPost: z.strictObject({ ...scope, text: prompt }),
  chatRetry: z.strictObject({
    ...scope,
    id: z.uuid(),
    edit: z
      .strictObject({
        question: prompt,
        direction: z.union([z.literal(""), prompt]),
      })
      .optional(),
  }),
  chatSearch: z.strictObject({
    ...scope,
    query: z.string().trim().max(160),
    offset: z.number().int().min(0).max(10000000).default(0).optional(),
  }),
  chatSettings: z.strictObject({ ...scope, settings }),
};
