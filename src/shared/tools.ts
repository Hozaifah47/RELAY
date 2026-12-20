import { z } from "zod";
import { sensitive } from "./privacy";

const revision = z.string().regex(/^[a-f0-9]{64}$/);
export const localPage = z
  .string()
  .max(1024)
  .regex(/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}\/[a-zA-Z0-9._/-]*$/)
  .refine((s) => {
    try {
      const u = new URL(s);
      return u.href === s && +u.port >= 1024 && !sensitive.test(s);
    } catch {
      return false;
    }
  }, "Use a local HTTP test URL with a port and path.");
export const publicPage = z
  .string()
  .max(1024)
  .refine((s) => {
    try {
      const url = new URL(s);
      return (
        s === url.href &&
        /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\/[a-zA-Z0-9._~/-]*$/.test(
          s,
        ) &&
        !/\.(?:local|internal|localhost|home|lan|onion|arpa|test|invalid)$/.test(
          url.hostname,
        ) &&
        !sensitive.test(s)
      );
    } catch {
      return false;
    }
  });
export const webPage = z.union([localPage, publicPage]);
export const report = z.strictObject({
  url: webPage,
  title: z.string().max(160),
  text: z.string().max(8000),
  stamp: z.number(),
  forms: z.number().int().nonnegative(),
  links: z.array(webPage).max(12),
  form: z
    .strictObject({
      method: z.enum(["GET", "POST"]),
      target: z.string().max(1024),
      fields: z.number(),
      uploads: z.number(),
    })
    .optional(),
  rejected: z.boolean(),
  manual: z.boolean(),
  engine: z.enum(["Chromium", "Static parser"]),
  truncated: z.boolean(),
  sourceHash: revision,
  revision,
});
export type Report = z.infer<typeof report>;
export const scripts = {
  totals: "{ words += NF } END { print NR, words + 0 }",
  blanks: "NF == 0 { blanks++ } END { print blanks + 0 }",
} as const;
export const scriptName = z.enum(["totals", "blanks"]);
export type ScriptName = z.infer<typeof scriptName>;
export const selectedFile = z.strictObject({
  name: z.string(),
  bytes: z.number(),
  stamp: z.number(),
  revision,
  text: z.string().max(8000).optional(),
  truncated: z.boolean(),
  png: z.string().max(3000000).optional(),
  width: z.number().optional(),
  height: z.number().optional(),
});
export const result = z.strictObject({
  report: report.optional(),
  file: selectedFile.optional(),
  message: z.string().optional(),
  comparison: z.array(z.string()).optional(),
  sources: z.array(z.strictObject({ path: z.string(), revision })).optional(),
  stamp: z.number().optional(),
});
export type ToolResult = z.infer<typeof result>;
export const toolCommands = {
  selectFile: z.strictObject({}),
  runScript: z.strictObject({ script: scriptName, revision }),
  research: z.strictObject({ url: webPage }),
  browserControl: z.strictObject({ revision, manual: z.boolean() }),
  compare: z.strictObject({
    project: z.uuid(),
    a: z.uuid(),
    b: z.uuid(),
    left: revision,
    right: revision,
  }),
  denyForm: z.strictObject({ revision }),
  clearTool: z.strictObject({}),
  launchCalculator: z.strictObject({}),
  grantCalculator: z.strictObject({}),
  revokeCalculator: z.strictObject({}),
};
export const toolReview = z.strictObject({
  project: z.union([z.uuid(), z.literal("local")]),
  expires: z.number().int(),
  file: z.string().startsWith("/").max(4096).optional(),
  binary: revision.optional(),
});
export type ToolReview = z.infer<typeof toolReview>;
export const reviewedTools = new Set([
  "selectFile",
  "runScript",
  "research",
  "compare",
  "grantCalculator",
]);
export const toolEvidence = z.strictObject({
  tool: z.string(),
  state: z.string(),
  stamp: z.number(),
  revision,
});
