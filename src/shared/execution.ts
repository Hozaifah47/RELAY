import { z } from "zod";
import { modelName } from "./connections.ts";

export const capability = z.enum([
  "threads",
  "stdin",
  "worktrees",
  "workflows",
  "environments",
  "usage",
  "mcp",
  "providers",
  "projects",
  "launch",
  "read",
  "stop",
  "send",
  "configure",
  "events",
]);
export type Capability = z.infer<typeof capability>;
export const backendPreference = z.enum(["prefer-t3", "direct"]);
export const dispatchBlocker = z.enum([
  "isolation",
  "launch",
  "read",
  "interrupt",
  "lookup",
]);
export type DispatchBlocker = z.infer<typeof dispatchBlocker>;
export const executionState = z.strictObject({
  preference: backendPreference,
  status: z.enum([
    "unchecked",
    "missing",
    "disabled",
    "offline",
    "remote blocked",
    "authorization required",
    "connected",
    "incompatible",
    "connection failed",
  ]),
  version: z.string().max(48).optional(),
  service: z.boolean().optional(),
  limits: z
    .array(
      z.object({
        driver: modelName,
        checked: z.iso.datetime({ offset: true }),
        remaining: z.number().min(0).max(100),
      }),
    )
    .max(32)
    .optional(),
  linkedCount: z.int().nonnegative().optional(),
  environment: z.string().max(80).optional(),
  lastConnected: z.number().optional(),
  capabilities: z.array(capability),
  dispatchBlockers: z.array(dispatchBlocker).max(5).optional(),
  providers: z
    .array(
      z.strictObject({
        id: modelName,
        name: modelName,
        auth: z.enum(["unknown", "signed in", "signed out", "not required"]),
        available: z.boolean(),
        models: z.array(modelName).max(100),
        verified: z.boolean(),
        remaining: z.number().min(0).max(1).optional(),
      }),
    )
    .max(32),
});
export type ExecutionState = z.infer<typeof executionState>;
export const executionCommands = {
  agentBackend: z.strictObject({
    project: z.uuid().nullable(),
    action: z.enum([
      "diagnose",
      "environments",
      "connect",
      "disconnect",
      "direct",
      "prefer-t3",
    ]),
  }),
};
export function localMcp(url: string) {
  const u = new URL(url);
  if (
    u.protocol !== "http:" ||
    !["127.0.0.1", "[::1]"].includes(u.hostname) ||
    !u.port ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== "/mcp"
  )
    throw Error("Local T3 endpoint required.");
  return u;
}
export const t3Authorization = z.strictObject({
  t3Authorize: z
    .string()
    .max(8192)
    .refine((value) => {
      try {
        const u = new URL(value);
        const q = u.searchParams;
        const fields = [
          "response_type",
          "client_id",
          "redirect_uri",
          "state",
          "code_challenge",
          "code_challenge_method",
          "scope",
          "resource",
        ];
        return (
          u.protocol === "http:" &&
          ["127.0.0.1", "[::1]"].includes(u.hostname) &&
          !!u.port &&
          !u.username &&
          !u.password &&
          !u.hash &&
          u.pathname === "/oauth/mcp/authorize" &&
          [...q.keys()].every(
            (key) => fields.includes(key) && q.getAll(key).length === 1,
          ) &&
          q.get("response_type") === "code" &&
          q.get("scope") === "orchestration:read" &&
          (!q.has("resource") || q.get("resource") === u.origin + "/mcp") &&
          z.uuid().safeParse(q.get("state")).success &&
          /^[a-zA-Z0-9._:-]{1,256}$/.test(q.get("client_id") ?? "") &&
          /^[a-zA-Z0-9_-]{43}$/.test(q.get("code_challenge") ?? "") &&
          u.searchParams.get("code_challenge_method") === "S256" &&
          /^http:\/\/127\.0\.0\.1:\d+\/callback$/.test(
            u.searchParams.get("redirect_uri") ?? "",
          )
        );
      } catch {
        return false;
      }
    }),
});
