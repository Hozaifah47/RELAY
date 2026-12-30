import { z } from "zod";
import { canSend, preference, type Catalog } from "./delegation";
import { prompt } from "./gateway";
export const identity =
  "You are RELAY, a warm, concise personal assistant. Converse naturally, ask useful questions and help reason through decisions. Give plans as proposals. Never claim to have used a tool, changed files or completed a mission. Only RELAY can authorize actions.";
export const settings = z.strictObject({
  instructions: prompt.default(identity),
  context: z.union([z.literal(""), prompt]).default(""),
  primary: preference.optional(),
  fallback: preference.optional(),
  fallbacks: z.array(preference).max(4).optional(),
  memory: z.boolean().default(true),
});
export type CoreSettings = z.infer<typeof settings>;
export function fallbackChain(value: CoreSettings) {
  const source = value.fallbacks?.length
    ? value.fallbacks
    : value.fallback
      ? [value.fallback]
      : [];
  const seen = new Set<string>();
  const key = (ref: { provider: string; id: string }) =>
    JSON.stringify([ref.provider, ref.id]);
  if (value.primary) seen.add(key(value.primary));
  return source.filter((ref) => {
    const id = key(ref);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
export function chatModel(c: Catalog | undefined, id: string) {
  if (
    !c ||
    !canSend(c, true) ||
    c.cli ||
    !c.models.some(
      (m) =>
        m.id === id &&
        m.provider === c.provider &&
        !m.cost &&
        m.remaining !== 0,
    )
  )
    return false;
  return c.provider === "Antigravity"
    ? !!c.strictChat
    : (c.provider === "Local" || c.provider === "Compatible") && !!c.endpoint;
}
const duration = z.enum(["timed", "until-close", "always"]);
export type ChatDuration = z.infer<typeof duration>;
const chatStart = z.strictObject({
  duration: duration.optional(),
  model: preference,
  endpoint: z.string().max(300).optional(),
  settings,
});
export type ChatStart = z.infer<typeof chatStart>;
const session = z.strictObject({
  id: z.uuid(),
  model: preference,
  duration,
  expires: z.number().nullable(),
});
export type ChatSession = z.infer<typeof session>;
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
  reconnecting: z.boolean().optional(),
  remembered: preference.optional(),
  session: session.optional(),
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
  chatStart,
  chatReconnect: z.strictObject({}),
  chatPost: z.strictObject({
    ...scope,
    text: prompt,
    session: z.uuid().optional(),
  }),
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
