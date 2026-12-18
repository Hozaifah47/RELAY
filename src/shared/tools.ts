import { z } from "zod";
export const localPage = z
  .string()
  .max(1024)
  .regex(/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}\/[a-zA-Z0-9._/-]*$/)
  .refine((s) => {
    try {
      const u = new URL(s);
      return u.href === s && +u.port >= 1024;
    } catch {
      return false;
    }
  }, "Use a local HTTP test URL with a port and path.");
export const report = z.object({
  url: localPage,
  title: z.string(),
  text: z.string(),
  stamp: z.number(),
  forms: z.number(),
  revision: z.string(),
});
export type Report = z.infer<typeof report>;
export const result = z.object({
  report: report.optional(),
  message: z.string().optional(),
  comparison: z.array(z.string()).optional(),
});
export const toolCommands = {
  research: z.object({ url: localPage }),
  compare: z.object({ project: z.uuid(), a: z.uuid(), b: z.uuid() }),
  denyForm: z.object({ revision: z.string() }),
  launchCalculator: z.object({}),
  grantCalculator: z.object({}),
  revokeCalculator: z.object({}),
};
