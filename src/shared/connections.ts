import { z } from "zod";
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
