import { categories, deviceMode } from "./devices";
import { z } from "zod";
import { sensitive } from "./privacy";

export const executionPreference = z.enum([
  "fastest",
  "quality",
  "balanced",
  "min-resource",
  "max-parallel",
]);
export type ExecutionPreference = z.infer<typeof executionPreference>;

export const executionMode = z.enum([
  "automatic",
  "manual",
  "balanced",
  "max-parallel",
]);
export type ExecutionMode = z.infer<typeof executionMode>;

export const agentCapability = z.enum([
  "text",
  "code",
  "review",
  "test",
  "research",
  "plan",
  "worktree",
  "tools",
]);
export type AgentCapability = z.infer<typeof agentCapability>;

export const authStatus = z.enum([
  "unknown",
  "authenticated",
  "unauthenticated",
  "not-required",
]);
export type AuthStatus = z.infer<typeof authStatus>;

export const usageLimitState = z.enum([
  "ok",
  "limited",
  "exhausted",
  "unknown",
]);
export type UsageLimitState = z.infer<typeof usageLimitState>;

export const modelDescriptor = z.strictObject({
  id: z.string().min(1).max(121),
  label: z.string().min(1).max(160),
  role: z.enum(["reasoning", "light"]).default("reasoning"),
  capabilities: z.array(agentCapability).min(1),
  contextWindow: z.int().positive().optional(),
  relativeQuality: z.number().min(0).max(1).default(0.7),
  relativeSpeed: z.number().min(0).max(1).default(0.6),
  estimatedMemoryMB: z.int().nonnegative().default(0),
  isLocal: z.boolean().default(false),
});
export type ModelDescriptor = z.infer<typeof modelDescriptor>;

export const executionRecord = z.strictObject({
  taskId: z.string().min(1).max(80),
  sessionId: z.string().min(1).max(80),
  modelId: z.string().min(1).max(121),
  outcome: z.enum(["succeeded", "failed", "cancelled", "timeout", "limited"]),
  durationMs: z.int().nonnegative(),
  finishedAt: z.number(),
  error: z.string().max(240).optional(),
});
export type ExecutionRecord = z.infer<typeof executionRecord>;

// Distinct identity model: provider != account != model != agent instance != session.
export const agentRecord = z.strictObject({
  verifiedAccountId: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,121}$/)
    .optional(),
  deviceId: z.string().min(1).max(121).optional(),
  costClass: z.enum(["local", "included", "metered", "unknown"]).optional(),
  agentId: z.string().min(1).max(260),
  providerId: z.string().min(1).max(121),
  accountId: z.string().min(1).max(121),
  displayName: z.string().min(1).max(260),
  models: z.array(modelDescriptor).max(100),
  capabilities: z.array(agentCapability),
  authStatus,
  available: z.boolean(),
  currentTaskId: z.string().max(80).optional(),
  activeTaskIds: z.array(z.string().max(80)).default([]),
  concurrencyLimit: z.int().min(1).max(8).default(1),
  usageLimit: z.strictObject({
    state: usageLimitState,
    remainingFraction: z.number().min(0).max(1).optional(),
    cooldownUntil: z.number().optional(),
    checkedAt: z.number().optional(),
  }),
  lastSuccessAt: z.number().optional(),
  lastError: z.string().max(240).optional(),
  history: z.array(executionRecord).max(50).default([]),
  estimatedMemoryMB: z.int().nonnegative().default(0),
  isLocal: z.boolean().default(false),
});
export type AgentRecord = z.infer<typeof agentRecord>;

export const executionSession = z.strictObject({
  deviceId: z.uuid().optional(),
  attemptId: z.uuid().optional(),
  deviceEpoch: z.int().nonnegative().optional(),
  sessionId: z.string().min(1).max(80),
  agentId: z.string().min(1).max(260),
  providerId: z.string().min(1).max(121),
  accountId: z.string().min(1).max(121),
  modelId: z.string().min(1).max(121),
  taskId: z.string().min(1).max(80),
  worktreePath: z.string().max(500).optional(),
  branchName: z.string().max(160).optional(),
  startedAt: z.number(),
  finishedAt: z.number().optional(),
  status: z.enum(["running", "succeeded", "failed", "cancelled", "timeout"]),
});
export type ExecutionSession = z.infer<typeof executionSession>;

export const highImpactAction = z.enum([
  "destructive-file-op",
  "delete-unique-branch",
  "publish-repo",
  "deploy-app",
  "external-communication",
  "change-permissions",
  "sensitive-access",
  "financial-transaction",
]);
export type HighImpactAction = z.infer<typeof highImpactAction>;

export const taskStatus = z.enum([
  "queued",
  "ready",
  "running",
  "waiting",
  "paused",
  "completed",
  "failed",
  "cancelled",
  "blocked",
]);
export type TaskStatus = z.infer<typeof taskStatus>;

export const safeTaskText = z
  .string()
  .trim()
  .min(1)
  .max(1200)
  .refine((s) => !sensitive.test(s), "Sensitive content blocked.");

export const taskNode = z.strictObject({
  category: categories.optional(),
  deviceId: z.uuid().optional(),
  deviceMode: deviceMode.optional(),
  readySince: z.number().optional(),
  id: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/),
  title: z.string().min(1).max(121),
  objective: safeTaskText,
  kind: z
    .enum([
      "inspect",
      "implement",
      "test",
      "review",
      "integrate",
      "repair",
      "research",
      "general",
    ])
    .default("general"),
  dependencies: z.array(z.string().min(1).max(48)).max(16).default([]),
  requiredCapabilities: z.array(agentCapability).min(1).default(["text"]),
  deliverables: z.array(z.string().max(160)).max(8).default([]),
  validation: z.array(z.string().max(240)).max(8).default([]),
  touchedPaths: z.array(z.string().max(200)).max(32).default([]),
  potentialConflicts: z.array(z.string().max(200)).max(16).default([]),
  complexity: z.enum(["low", "medium", "high"]).default("medium"),
  priority: z.int().min(1).max(10).default(5),
  estimatedMemoryMB: z.int().nonnegative().default(128),
  requiresWorktree: z.boolean().default(false),
  highImpactActions: z.array(highImpactAction).default([]),
  approvedActions: z.array(highImpactAction).default([]),
  preferredAgentId: z.string().max(260).optional(),
  assignedAgentId: z.string().max(260).optional(),
  assignedAccountId: z.string().max(121).optional(),
  assignedProviderId: z.string().max(121).optional(),
  assignedModelId: z.string().max(121).optional(),
  sessionId: z.string().max(80).optional(),
  status: taskStatus.default("queued"),
  attempts: z.int().nonnegative().default(0),
  maxRetries: z.int().min(0).max(5).default(2),
  timeoutMs: z.int().min(100).max(600000).default(120000),
  nextRetryAt: z.number().optional(),
  startedAt: z.number().optional(),
  finishedAt: z.number().optional(),
  summary: z.string().max(2000).optional(),
  changedFiles: z.array(z.string().max(260)).max(200).default([]),
  error: z.string().max(300).optional(),
});
export type TaskNode = z.infer<typeof taskNode>;

export const taskGraph = z.strictObject({
  id: z.string().min(1).max(80),
  objective: safeTaskText,
  projectId: z.string().min(1).max(80).default("local"),
  preference: executionPreference.default("balanced"),
  mode: executionMode.default("balanced"),
  tasks: z.array(taskNode).min(1).max(32),
  createdAt: z.number(),
  updatedAt: z.number(),
  status: z.enum([
    "draft",
    "running",
    "paused",
    "completed",
    "failed",
    "cancelled",
  ]),
});
export type TaskGraph = z.infer<typeof taskGraph>;

export const messageKind = z.enum([
  "progress",
  "finding",
  "blocker",
  "dependency_request",
  "deliverable",
  "review_request",
  "test_result",
]);
export type MessageKind = z.infer<typeof messageKind>;

export const agentMessage = z.strictObject({
  id: z.string().min(1).max(80),
  graphId: z.string().min(1).max(80),
  taskId: z.string().min(1).max(48),
  fromAgentId: z.string().min(1).max(260),
  toTaskId: z.string().max(48).optional(),
  kind: messageKind,
  summary: safeTaskText,
  artifacts: z.array(z.string().max(260)).max(32).default([]),
  passed: z.boolean().optional(),
  timestamp: z.number(),
});
export type AgentMessage = z.infer<typeof agentMessage>;

export const worktreeRecord = z.strictObject({
  taskId: z.string().min(1).max(48),
  path: z.string().min(1).max(500),
  branch: z.string().min(1).max(160),
  baseCommit: z.string().min(7).max(64),
  status: z.enum([
    "created",
    "active",
    "validated",
    "integrated",
    "conflict",
    "cleaned",
    "preserved",
  ]),
  changedFiles: z.array(z.string().max(260)).max(500).default([]),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type WorktreeRecord = z.infer<typeof worktreeRecord>;

export const integrationConflict = z.strictObject({
  file: z.string().min(1).max(260),
  taskIds: z.array(z.string().min(1).max(48)).min(2),
  reason: z.string().min(1).max(240),
});
export type IntegrationConflict = z.infer<typeof integrationConflict>;

const gitObjectId = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/);
export const validatedSnapshot = z.strictObject({
  baseCommit: gitObjectId,
  combinedTree: gitObjectId,
  branches: z
    .array(
      z.strictObject({
        taskId: z.string().min(1).max(48),
        branch: z.string().min(1).max(160),
        head: gitObjectId,
      }),
    )
    .min(1),
});
export type ValidatedSnapshot = z.infer<typeof validatedSnapshot>;

export const integrationReport = z.strictObject({
  graphId: z.string().min(1).max(80),
  status: z.enum(["passed", "conflict", "validation-failed"]),
  checkedTasks: z.array(z.string().max(48)),
  changedFiles: z.array(z.string().max(260)),
  conflicts: z.array(integrationConflict),
  // Reports without a Git workspace and older records remain readable.
  snapshot: validatedSnapshot.optional(),
  validationOutput: z.string().max(2000).optional(),
  repairTask: taskNode.optional(),
  timestamp: z.number(),
});
export type IntegrationReport = z.infer<typeof integrationReport>;

export const resourceBudget = z.strictObject({
  maxConcurrentLocal: z.int().min(1).max(8).default(2),
  maxConcurrentRemote: z.int().min(1).max(12).default(4),
  maxConcurrentTotal: z.int().min(1).max(12).default(2),
  maxTestRunners: z.int().min(1).max(4).default(1),
  maxDevServers: z.int().min(1).max(4).default(1),
  minAvailableMemoryMB: z.int().min(256).max(8192).default(1024),
  maxLoadPerCore: z.number().min(0.25).max(8).default(1.5),
});
export type ResourceBudget = z.infer<typeof resourceBudget>;

export const defaultResourceBudget: ResourceBudget = resourceBudget.parse({});

export const orchestratorSnapshot = z.strictObject({
  agents: z.array(agentRecord),
  graph: taskGraph.optional(),
  sessions: z.array(executionSession).max(100),
  messages: z.array(agentMessage).max(200),
  worktrees: z.array(worktreeRecord).max(64),
  integration: integrationReport.optional(),
  budget: resourceBudget,
  effectiveMaxConcurrency: z.int().min(1).max(12),
});
export type OrchestratorSnapshot = z.infer<typeof orchestratorSnapshot>;

export function isHighImpact(
  task: Pick<TaskNode, "highImpactActions" | "approvedActions">,
) {
  return task.highImpactActions.filter(
    (action) => !task.approvedActions.includes(action),
  );
}
