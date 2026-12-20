import { z } from "zod";
import { note, team, routes, limits, plan } from "./team";

export const savedTeam = z.strictObject({
  mode: team.shape.mode,
  limit: team.shape.limit,
  route: routes,
  limits,
  plan: plan.optional(),
});
export const repeat = z.enum(["once", "daily", "weekdays", "weekly"]);
export const template = z.strictObject({
  title: note.refine((s) => s.length <= 100 && !/[\r\n]/.test(s)),
  action: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("reminder") }),
    z.strictObject({ kind: z.literal("memory") }),
    z.strictObject({ kind: z.literal("team"), setup: savedTeam }),
  ]),
  zone: z.string().regex(/^[a-zA-Z0-9_+/-]{1,80}$/),
  start: z.string().regex(/^20\d\d-\d\d-\d\dT\d\d:\d\d$/),
  repeat,
  missed: z.enum(["skip", "latest"]),
  notify: z.boolean(),
  limit: z.number().int().min(1).max(365),
});
export type Template = z.infer<typeof template>;
const id = z.uuid();
const project = id.nullable();
export const workflowCommands = {
  routineCreate: z.strictObject({ project, template }),
  routineControl: z.strictObject({
    project,
    id,
    action: z.enum(["pause", "resume", "cancel", "delete"]),
  }),
  routineReview: z.strictObject({
    project,
    id,
    action: z.enum(["read", "prepare", "deny", "checked", "close"]),
  }),
  localWorkspace: z.strictObject({}),
};
export const occurrence = z.strictObject({
  id,
  routine: id,
  due: z.number(),
  stamp: z.number(),
  result: z.enum([
    "delivered",
    "review",
    "preparing",
    "prepared",
    "denied",
    "skipped",
    "blocked",
    "cancelled",
    "uncertain",
    "closed",
  ]),
  evidence: z.string().max(500),
  team: id.nullable(),
  alert: z.enum(["off", "intent", "shown", "failed", "uncertain", "checked"]),
  unread: z.boolean(),
});
export const routine = z.strictObject({
  id,
  template,
  next: z.number().nullable(),
  remaining: z.number(),
  state: z.enum(["active", "paused", "finished", "cancelled"]),
  last: occurrence.optional(),
});
export const workflows = z.strictObject({
  routines: z.array(routine).max(32),
  inbox: z.array(occurrence),
  history: z.array(occurrence).max(50),
});
export type Workflows = z.infer<typeof workflows>;
export type Occurrence = z.infer<typeof occurrence>;
export const alertRequest = z.strictObject({ notify: id, review: z.boolean() });
export const alertReceipt = z.strictObject({
  receipt: id,
  outcome: z.enum(["shown", "failed", "uncertain"]),
});
export type AlertRequest = z.infer<typeof alertRequest>;
export type AlertOutcome = z.infer<typeof alertReceipt>["outcome"];
export const workflowUpdate = z.strictObject({ project, workflows });
