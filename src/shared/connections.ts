import { z } from "zod";
// Only versions checked against the isolated thread and account contracts.
export function supportsCodexAccount(version: string) {
  return version === "0.179.0" || version === "0.180.0";
}
export const codexLogin = z.object({
  account: z.object({
    type: z.literal("chatgpt"),
    planType: z.string().min(1),
  }),
  requiresOpenaiAuth: z.literal(true),
});
export const modelName = z.string().regex(/^[A-Za-z0-9][\w./:-]{0,120}$/);
export const catalogModel = z.object({
  model: modelName,
  displayName: z.string().max(150),
  isDefault: z.boolean(),
});
export const installation = z.strictObject({
  path: z.string().startsWith("/"),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
});
export const connection = z.strictObject({
  runtime: installation.optional(),
  lastTest: z.number().optional(),
  status: z.enum(["untested", "ready", "blocked", "failed"]),
  authentication: z.enum([
    "unknown",
    "signed out",
    "signed in",
    "not required",
  ]),
  models: z.array(catalogModel),
  selected: modelName.optional(),
});
export type Connection = z.infer<typeof connection>;
export type Installation = z.infer<typeof installation>;

export const cliName = z.enum(["codex", "opencode"]);
export type CliName = z.infer<typeof cliName>;
export const cliState = z.strictObject({
  name: cliName,
  version: installation.shape.version.optional(),
  status: z.enum([
    "absent",
    "idle",
    "starting",
    "ready",
    "blocked",
    "exited",
    "stopped",
  ]),
  run: z.uuid().optional(),
  session: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,100}$/)
    .optional(),
  model: modelName.optional(),
  started: z.number().optional(),
  end: z.number().optional(),
});
export type CliState = z.infer<typeof cliState>;
