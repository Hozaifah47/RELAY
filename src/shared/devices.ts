import { z } from "zod";
import { sensitive } from "./privacy";
export const categories = z.enum([
  "interactive",
  "background",
  "research",
  "coding",
  "review",
  "build",
  "testing",
  "inference",
  "maintenance",
  "scheduled",
]);
export type Category = z.infer<typeof categories>;
export const deviceMode = z.enum([
  "auto",
  "balanced",
  "parallel",
  "quality",
  "eco",
  "manual",
  "overnight",
  "idle",
]);
const label = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((s) => !sensitive.test(s) && !/[\r\n]/.test(s));
const hour = z.int().min(0).max(23);
export const policy = z.strictObject({
  reserveMB: z.int().min(256).max(65536).default(1024),
  maxWorkers: z.int().min(1).max(3).default(2),
  maxLoad: z.number().positive().max(8).default(1.5),
  nightChecks: z.boolean().default(false),
  idleSharing: z.boolean().default(false),
  idleMinutes: z.int().min(1).max(1440).default(10),
  requireAC: z.boolean().default(true),
  maxTemperature: z.number().min(40).max(110).optional(),
  minimumBattery: z.int().min(0).max(100).optional(),
  start: hour.default(22),
  end: hour.default(6),
  durationSeconds: z.int().min(1).max(86400).default(900),
  allowed: z.array(categories).max(10).default(["maintenance"]),
  mode: deviceMode.default("balanced"),
});
export type Policy = z.infer<typeof policy>;
export const device = z.strictObject({
  id: z.uuid(),
  name: label,
  local: z.boolean(),
  trust: z.enum(["local", "pending", "trusted", "revoked"]),
  roles: z.array(z.enum(["coordinator", "worker", "client"])).max(3),
  state: z.enum(["enabled", "draining", "maintenance", "disabled"]),
  projects: z.array(z.string().min(1).max(80)).max(256),
  policy,
  epoch: z.int().nonnegative(),
});
export type Device = z.infer<typeof device>;
export const sample = z.strictObject({
  os: label,
  arch: label,
  cores: z.int().positive(),
  totalMB: z.int().positive(),
  freeMB: z.int().nonnegative(),
  diskMB: z.int().nonnegative().optional(),
  load: z.number().nonnegative(),
  temperature: z.number().optional(),
  battery: z.number().min(0).max(100).optional(),
  onBattery: z.boolean().optional(),
  idleSeconds: z.int().nonnegative().optional(),
  swapUsedMB: z.int().nonnegative().optional(),
  rssMB: z.int().nonnegative().optional(),
  gpuMB: z.int().nonnegative().optional(),
  latencyMs: z.int().nonnegative().optional(),
  tools: z.array(label).max(128),
  providers: z.array(z.string().min(1).max(121)).max(128),
});
export type Sample = z.infer<typeof sample>;
export const localSettings = z.strictObject({
  name: label,
  policy,
  state: device.shape.state,
});
export const deviceView = z.strictObject({
  device,
  sample,
  heartbeat: z.number(),
  active: z.int().nonnegative(),
});
export const presenceRequest = z.strictObject({ presenceRequest: z.uuid() });
export const presenceReply = z.strictObject({
  presenceReply: z.uuid(),
  idleSeconds: z.int().nonnegative().optional(),
  onBattery: z.boolean().optional(),
});
