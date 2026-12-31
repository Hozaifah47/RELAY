import { deviceView, localSettings } from "./devices";
import { executionState, executionCommands } from "./execution";
import { exercises } from "../shared/build";
import { conversation, conversationCommands } from "./conversation";
import { z } from "zod";
import { workflowCommands, workflows, workflowUpdate } from "./workflows";
import { companionSettings } from "./companion";
import { gateway, gatewayCommands } from "./gateway";
import { delegation, delegationCommands } from "./delegation";
import {
  result,
  toolCommands,
  toolReview,
  reviewedTools,
  toolEvidence,
} from "./tools";
import { team, profile, options, post, change, note } from "./team";
import { sessionState, draft, version } from "./agent";
import { policyCommands, permissions, lifetime } from "./permissions";
import { cliName, cliState, connection, modelName } from "./connections";
import { graphCommands, graphDocument, graphResult } from "./graph";
const id = z.uuid();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const budget = z.number().int().min(100).max(8000);
export const source = z.object({
  id,
  path: z.string(),
  revision: hash,
  modified: z.number(),
  summary: z.string(),
  pinned: z.boolean(),
  locked: z.boolean(),
});
export type Source = z.infer<typeof source>;
export const excerpt = source.extend({
  first: z.number(),
  last: z.number(),
  body: z.string(),
  heading: z.string(),
  why: z.string(),
});
export type Excerpt = z.infer<typeof excerpt>;
export const packet = z.object({
  goal: z.string(),
  budget,
  used: z.number(),
  hits: z.number(),
  items: z.array(excerpt),
  target: z.string(),
  digest: hash,
  expires: z.number(),
});
export type Packet = z.infer<typeof packet>;
export const state = z.enum([
  "waiting",
  "paused",
  "denied",
  "cancelled",
  "writing",
  "verified",
  "uncertain",
  "stale",
  "empty",
  "forgotten",
  "failed",
]);
export const mission = z.object({
  id,
  project: id,
  state,
  stamp: z.number(),
  seq: z.number(),
  payload: packet.nullable(),
  events: z.array(
    z.object({ id, kind: z.string(), seq: z.number(), stamp: z.number() }),
  ),
});
export type Mission = z.infer<typeof mission>;
export const layout = z.strictObject({
  view: z.enum([
    "Core",
    "Missions",
    "New mission",
    "Thread",
    "Memory",
    "Agents",
    "Tools",
    "Routines",
    "Settings",
    "Team",
    "Approvals",
    "Diff",
    "Activity",
    "Why",
    "Help",
  ]),
  dock: z.number().int().min(145).max(420),
  tab: z.enum(["agents", "activity"]),
  filter: z.enum(["All", "Open", "Verified"]),
  zoom: z.number().int().min(90).max(130),
  yggdrasilZoom: z.number().int().min(60).max(220).optional(),
  memoryMode: z.enum(["Yggdrasil", "List", "Relationships"]).optional(),
  memoryFilter: z.enum(["All", "Turn", "Direct"]).optional(),
  budget,
});
export type Layout = z.infer<typeof layout>;
export const snapshot = z.object({
  device: deviceView.optional(),
  resources: z
    .strictObject({
      singleWorker: z.boolean(),
      walBytes: z.number().nonnegative(),
      reads: z.number().int().nonnegative(),
      views: z.number().int().nonnegative(),
    })
    .optional(),
  workflows: workflows.optional(),
  gateway: gateway.optional(),
  conversation: conversation.optional(),
  execution: executionState.optional(),
  delegation: delegation.optional(),
  cli: z.array(cliState).optional(),
  graphs: z.array(graphDocument).optional(),
  graphApprovalNeeded: z.boolean().optional(),
  graph: graphResult.optional(),
  layout: layout.optional(),
  companion: companionSettings.optional(),
  companionAvailable: z.boolean().optional(),
  tool: result.optional(),
  toolHistory: z.array(toolEvidence).max(10).optional(),
  calculatorAllowed: z.boolean().optional(),
  team: team.optional(),
  teamHistory: z
    .array(z.object({ id, goal: z.string(), stamp: z.number() }))
    .optional(),
  agent: sessionState.optional(),
  versions: z.array(version).optional(),
  permissions: permissions.optional(),
  runtime: z.string().optional(),
  connections: z
    .object({ installed: connection, fixture: connection.optional() })
    .optional(),
  project: id.nullable(),
  root: z.string(),
  projects: z.array(z.object({ id, root: z.string() })),
  sources: z.array(source),
  excluded: z.array(hash),
  history: z.array(
    mission.omit({ events: true, payload: true }).extend({ goal: z.string() }),
  ),
  current: mission.nullable(),
  opened: z.string().optional(),
  matches: z.array(excerpt).optional(),
  notice: z.string().optional(),
  bytes: z.number(),
});
export type Snapshot = z.infer<typeof snapshot>;
export const runtimeBatch = snapshot
  .pick({
    project: true,
    agent: true,
    cli: true,
    team: true,
    gateway: true,
    delegation: true,
    permissions: true,
  })
  .strict();
export type RuntimeBatch = z.infer<typeof runtimeBatch>;
const project = { project: id };
export const commands = {
  releaseCaches: z.strictObject({}),
  configureDevice: localSettings,
  setSingleWorker: z.strictObject({ enabled: z.boolean() }),
  runtimeBatch: z.strictObject({}),
  ...workflowCommands,
  toolStatus: z.strictObject({}),
  saveCompanion: companionSettings,
  ...gatewayCommands,
  ...conversationCommands,
  ...executionCommands,
  ...delegationCommands,
  agentCliStart: z.strictObject({
    project: id.nullable(),
    name: cliName,
    model: modelName.optional(),
  }),
  agentCliStop: z.strictObject({ run: id }),
  ...policyCommands,
  agentProbe: z.strictObject({ target: z.enum(["installed", "fixture"]) }),
  agentModel: z.strictObject({
    target: z.enum(["installed", "fixture"]),
    model: modelName,
  }),
  ...graphCommands,
  ...toolCommands,
  teamStart: z.strictObject({
    project: id.nullable(),
    mode: team.shape.mode,
    limit: team.shape.limit,
    options: options.optional(),
  }),
  teamCancel: z.strictObject({ id }),
  teamPost: z.strictObject({ id, message: post }),
  teamCorrect: z.strictObject({ id, task: z.string().max(24), text: note }),
  teamTestOnly: z.strictObject({ id }),
  teamReview: z.strictObject({ id }),
  teamChange: change,
  teamStop: z.object({ id }),
  teamResume: z.object({ id, owner: profile.optional() }),
  teamStatus: z.object({}),
  teamOpen: z.strictObject({ id }),
  agentStart: draft.extend({ project: id.nullable() }),
  agentSave: draft.extend({ project: id.nullable() }),
  agentCorrect: draft.omit({ original: true, model: true }).extend({ id }),
  agentReconcile: z.strictObject({
    id,
    closeUnverified: z.boolean().optional(),
  }),
  agentStatus: z.object({}),
  agentDecide: z.object({
    id,
    digest: hash,
    allow: z.boolean(),
    lifetime: lifetime.optional(),
  }),
  agentInterrupt: z.object({ id }),
  agentResume: z.object({ id }),
  snapshot: z.object({}),
  saveLayout: z.object({ ...project, layout }),
  select: z.object(project),
  pick: z.object({}),
  revoke: z.object(project),
  rebuild: z.object(project),
  search: z.object({ ...project, q: z.string().max(500) }),
  inspect: z.object({ ...project, id }),
  update: z.object({
    ...project,
    id,
    revision: hash,
    summary: z.string().max(240),
    pinned: z.boolean(),
    locked: z.boolean(),
  }),
  forget: z.object({ ...project, id }),
  restore: z.object({ ...project, marker: hash }),
  plan: z.object({
    ...project,
    goal: z.string().trim().min(1).max(3000),
    budget,
    source: id.optional(),
  }),
  history: z.object({ ...project, id }),
  decide: z.object({
    ...project,
    id,
    digest: hash,
    seq: z.number().int(),
    decision: z.enum([
      "approve",
      "deny",
      "pause",
      "resume",
      "stop",
      "reopen",
      "reconcile",
    ]),
  }),
  stop: z.object({}),
};
export type Operation = keyof typeof commands;
export type Args<K extends Operation> = z.infer<(typeof commands)[K]>;
export type Command = { [K in Operation]: { op: K; args: Args<K> } }[Operation];
export const operations = Object.keys(commands).filter(
  (op) =>
    exercises ||
    (!op.startsWith("team") &&
      ![
        "agentStart",
        "agentSave",
        "agentCorrect",
        "agentReconcile",
        "agentDecide",
        "agentInterrupt",
        "agentResume",
      ].includes(op)),
);
export function validate(op: string, args: unknown): Command {
  if (!operations.includes(op)) throw Error("Unknown operation");
  const command = {
    op,
    args: commands[op as Operation].strict().parse(args),
  } as Command;
  if (
    !exercises &&
    (((command.op === "agentProbe" || command.op === "agentModel") &&
      command.args.target !== "installed") ||
      (command.op === "modelPreview" && command.args.provider === "fixture") ||
      (command.op === "routineCreate" &&
        command.args.template.action.kind === "team") ||
      (command.op === "routineReview" && command.args.action === "prepare"))
  )
    throw Error("Unsupported provider operation.");
  return command;
}
export const request = z
  .strictObject({
    grant: z.enum(["once", "day"]).optional(),
    review: toolReview.optional(),
    id,
    op: z.enum(Object.keys(commands) as Operation[]),
    args: z.unknown(),
    folder: z.string().startsWith("/").max(4096).optional(),
  })
  .superRefine((data, ctx) => {
    const connecting =
      data.op === "agentBackend" &&
      ["connect", "environments"].includes(
        commands.agentBackend.safeParse(data.args).data?.action ?? "",
      );
    const sourcePick =
      data.op === "agentPreview" &&
      ["edit", "inspect"].includes(
        commands.agentPreview.safeParse(data.args).data?.file ?? "",
      );
    if (
      (data.op === "agentBackend" && connecting !== (data.grant === "once")) ||
      (reviewedTools.has(data.op) || sourcePick) !== !!data.review ||
      (data.review &&
        (!data.grant ||
          (data.op === "selectFile" || sourcePick) !== !!data.review.file ||
          ["grantCalculator", "runScript"].includes(data.op) !==
            !!data.review.binary)) ||
      !commands[data.op].strict().safeParse(data.args).success ||
      (data.folder !== undefined && data.op !== "pick") ||
      (data.grant !== undefined &&
        data.op !== "grantCalculator" &&
        !connecting &&
        !(
          [
            "selectFile",
            "runScript",
            "compare",
            "research",
            "grantReview",
            "teamChange",
            "modelSend",
            "modelDiscover",
            "agentCatalog",
            "chatStart",
            "agentPreview",
            "agentDispatch",
            "agentRemember",
            "agentPublish",
            "agentCliStart",
            "routineCreate",
          ].includes(data.op) && data.grant === "once"
        )) ||
      (data.op === "agentPreview" && !!data.grant !== sourcePick) ||
      ([
        "research",
        "grantReview",
        "grantCalculator",
        "teamChange",
        "modelSend",
        "modelDiscover",
        "agentCatalog",
        "chatStart",
        "agentDispatch",
        "agentRemember",
        "agentPublish",
        "agentCliStart",
        "routineCreate",
      ].includes(data.op) &&
        !data.grant)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Invalid operation or approval envelope.",
      });
    }
  });
export const coreFailure = z.strictObject({
  fatal: z.enum(["storage", "protocol"]),
});
export const reply = z.discriminatedUnion("ok", [
  z.strictObject({ id, ok: z.literal("batch"), data: runtimeBatch }),
  z.strictObject({ id, ok: z.literal(true), data: snapshot }),
  z.strictObject({
    id,
    ok: z.literal(false),
    message: z.string().min(1).max(512),
  }),
]);
export const graphInvalidation = z.strictObject({ invalidated: id });
export type Bridge = {
  [K in Operation]: (
    args: Args<K>,
  ) => Promise<K extends "runtimeBatch" ? RuntimeBatch : Snapshot>;
} & {
  onGraphInvalidation: (listener: (project: string) => void) => () => void;
  onWorkflows: (
    listener: (update: z.infer<typeof workflowUpdate>) => void,
  ) => () => void;
};
declare global {
  interface Window {
    relay: Bridge;
  }
}
