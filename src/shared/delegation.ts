import { executionPreference } from "./orchestrator";
import { z } from "zod";
import { modelName, cliName } from "./connections";
import { failures, prompt, promptText } from "./gateway";
import { graphCommands } from "./graph";
import { sourceCheck, outcomes } from "./source-check";

export const roles = z.enum(["auto", "reasoning", "light"]);
export const candidate = z.strictObject({
  provider: modelName,
  id: modelName,
  label: z.string().max(150),
  role: roles.exclude(["auto"]),
  capabilities: z.array(z.string()),
  context: z.number().positive().optional(),
  latency: z.number().nonnegative().optional(),
  cost: z.number().nonnegative().optional(),
  remaining: z.number().min(0).max(1).optional(),
});
export type Candidate = z.infer<typeof candidate>;
export const catalog = z.strictObject({
  backend: z.literal("t3").optional(),
  provider: modelName,
  cli: cliName.optional(),
  cliApi: z.literal(true).optional(),
  cliAccount: z.literal(true).optional(),
  strictChat: z.literal(true).optional(),
  endpoint: z.string().max(300).optional(),
  version: z.string().max(40).optional(),
  checked: z.number().optional(),
  status: z.enum([
    "absent",
    "unchecked",
    "signed out",
    "ready",
    "unavailable",
    "rate limit",
    "quota",
  ]),
  models: z.array(candidate).max(100),
  limits: z
    .array(
      z.object({
        name: z.string().max(100),
        fraction: z.number().min(0).max(1),
      }),
    )
    .max(32),
  profile: z.boolean(),
});
export type Catalog = z.infer<typeof catalog>;
export function manualCli(c?: Catalog) {
  return !!(c?.cliApi || c?.cliAccount);
}
export const codexBase = "Answer only the approved request as text.";
export const codexInstructions = "Do not use tools.";
export function supportsStrictChat(version?: string) {
  return version === "1.6.1" || version === "1.6.3" || version === "1.6.6";
}
export function catalogRestriction(c: Catalog, chat = false) {
  if (chat && c.backend) return "Use a direct model for personal chat.";
  if (chat && manualCli(c))
    return "Choose this CLI explicitly for a Team task.";
  if (c.provider === "Antigravity" && supportsStrictChat(c.version)) {
    if (chat && c.profile && c.strictChat) return;
    if (!chat)
      return `Antigravity ${c.version} enabled tools during verification. Use personal chat for text replies.`;
    if (c.profile) return "Check Antigravity again to verify strict chat.";
  }
  if (!c.profile)
    return "Sign in with a dedicated CLI profile to send requests.";
}
export function canSend(c?: Catalog, chat = false) {
  return c?.status === "ready" && !catalogRestriction(c, chat);
}
export function missionChatModel(c?: Catalog) {
  return (
    c?.provider === "Antigravity" &&
    !c.cli &&
    !c.endpoint &&
    supportsStrictChat(c.version) &&
    !!c.strictChat &&
    c.profile &&
    canSend(c, true)
  );
}
export const preference = z.strictObject({
  provider: modelName,
  id: modelName,
});
const scope = { project: z.uuid().nullable() };
const fileMode = z.enum(["review", "automatic"]);
export const sourceExtensions = [
  "js",
  "mjs",
  "cjs",
  "jsx",
  "ts",
  "tsx",
  "json",
];
const editReceipt = z.strictObject({
  workspace: z
    .strictObject({
      id: z.uuid(),
      state: z.enum([
        "preparing",
        "uncertain",
        "review",
        "integrating",
        "integrated",
        "preserved",
      ]),
    })
    .optional(),
  batch: z.uuid().optional(),
  state: z.enum([
    "planned",
    "unchanged",
    "rejected",
    "checked",
    "applied",
    "restored",
    "uncertain",
  ]),
  results: outcomes.optional(),
  checkedHash: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});
export function isActiveWorkspace(
  state?: NonNullable<z.infer<typeof editReceipt>["workspace"]>["state"],
) {
  return state === "preparing" || state === "review" || state === "integrating";
}
const edit = editReceipt.extend({
  gitReview: z
    .strictObject({
      partner: z.uuid(),
      combined: z
        .strictObject({
          diff: z.string().max(65536),
          heads: z
            .array(
              z.strictObject({
                branch: z.string().max(160),
                head: z.string().max(64),
              }),
            )
            .length(2),
        })
        .optional(),
      ownerRef: z.string(),
      baseCommit: z.string(),
      digest: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .optional(),
  check: sourceCheck.optional(),
  path: z.string().min(1).max(4096),
  diff: z.string().optional(),
  digest: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});
const file = z.strictObject({
  name: z.string().regex(/^relay-[0-9a-f-]{36}\.md$/),
  mode: fileMode,
  state: z.enum(["planned", "staged", "created", "uncertain"]),
  digest: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});
export const taskDraft = z
  .strictObject({
    ...scope,
    missionId: z.uuid().optional(),
    teamOnly: z.literal(true).optional(),
    check: sourceCheck.optional(),
    file: fileMode.or(z.enum(["edit", "inspect"])).optional(),
    handoffFrom: z.uuid().optional(),
    goal: promptText,
    role: roles,
    preferred: preference.optional(),
    fallbacks: z.array(preference).max(4).optional(),
    graph: graphCommands.resolve_context
      .pick({ documentId: true, revision: true, ids: true })
      .optional(),
  })
  .refine((d) => !d.check || d.file === "edit")
  .refine((d) => {
    if (!d.handoffFrom && d.file !== "inspect") return true;
    return (
      !!d.project &&
      !d.graph &&
      !d.teamOnly &&
      (d.handoffFrom
        ? !d.file && d.preferred?.provider === "Codex"
        : d.preferred?.provider === "OpenCode")
    );
  });
export type TaskDraft = z.infer<typeof taskDraft>;
export const suggestion = z.strictObject({
  node: z.string().max(191),
  note: prompt,
});
export const teamLimits = {
  calls: 11,
  repairs: 2,
  seconds: 600,
  tokens: 48000,
};
export const planInstruction =
  'Split the goal into one to four concrete tasks. Use independent tasks where possible. Return only JSON {"tasks":[{"id":"Name","text":"work to perform","needs":[],"role":"reasoning"}]}. Use unique short capitalized names, prerequisite names in needs and role reasoning or light. Keep text under 500 characters.';
export function planningPrompt(wire: string) {
  return JSON.stringify({
    stage: "plan",
    goal: JSON.parse(wire).goal,
    tools: [],
    instructions: planInstruction + " Do not invoke tools.",
  });
}
export function planningModels(catalogs: Catalog[]) {
  return catalogs
    .filter((c) =>
      c.provider === "Antigravity"
        ? c.strictChat &&
          supportsStrictChat(c.version) &&
          canSend(c, true) &&
          !c.cli &&
          !c.endpoint
        : canSend(c) &&
          ((c.provider === "Codex-Account" &&
            c.cliAccount &&
            c.cli === "codex") ||
            (c.cliApi &&
              ["Codex-API", "OpenCode-API"].includes(c.provider) &&
              c.endpoint?.startsWith("https://"))),
    )
    .flatMap((c) =>
      c.models.filter(
        (m) =>
          m.provider === c.provider &&
          m.remaining !== 0 &&
          m.capabilities.includes("text"),
      ),
    );
}
const teamCall = z.strictObject({
  sessionId: modelName.optional(),
  requestId: z.uuid().optional(),
  threadId: modelName.optional(),
  runId: modelName.optional(),
  waiting: z.boolean().optional(),
  assignment: z.string().max(24).optional(),
  needs: z.array(z.string().max(24)).max(3).optional(),
  stage: z.enum(["plan", "work", "combine", "review", "repair"]),
  model: preference,
  status: z.enum(["running", "completed", "failed", "cancelled"]),
  started: z.number(),
  finished: z.number().optional(),
  tokens: z.int().nonnegative().optional(),
  input: z.int().nonnegative(),
});
const teamRecord = z.strictObject({
  calls: z.array(teamCall).max(teamLimits.calls),
  repairs: z.int().min(0).max(teamLimits.repairs),
  verdict: z.enum(["pending", "accepted", "changes requested"]),
});
export const teamScheduling = z.strictObject({
  manual: z.boolean(),
  preference: executionPreference,
  limit: z.union([z.literal(1), z.literal(2)]),
});
export type TeamScheduling = z.infer<typeof teamScheduling>;
export const queueAction = z.union([
  z.enum(["pause", "resume"]),
  z.strictObject({ limit: teamScheduling.shape.limit }),
  z.strictObject({
    step: z.string().max(24),
    worker: z.enum(["coder", "reviewer"]),
  }),
]);
export type QueueAction = z.infer<typeof queueAction>;
const coordination = teamRecord.extend({
  queue: teamScheduling
    .extend({
      paused: z.boolean(),
      workers: z.tuple([preference, preference]),
      capacity: teamScheduling.shape.limit,
    })
    .optional(),
  steps: z
    .array(
      z.strictObject({
        id: z.string().max(24),
        needs: z.array(z.string().max(24)).max(3),
        text: z.string().max(500),
        slot: z.enum(["coder", "reviewer"]).optional(),
        model: preference,
        status: z.string().max(20),
        result: z.string().max(8192).optional(),
      }),
    )
    .max(4),
  feedback: z.string().max(1600).optional(),
});
export type Coordination = z.infer<typeof coordination>;
export type Assignment = z.infer<typeof preference>;
export const task = z.strictObject({
  threadId: modelName.optional(),
  runId: modelName.optional(),
  missionId: z.uuid().optional(),
  id: z.uuid(),
  teamOnly: z.literal(true).optional(),
  coordination: coordination.optional(),
  file: file.optional(),
  edit: edit.optional(),
  project: z.string(),
  model: candidate,
  role: roles,
  routeReason: z.enum(["preferred", "fallback", "role"]).optional(),
  contextSavings: z
    .strictObject({
      whole: z.int().nonnegative(),
      selected: z.int().nonnegative(),
      nodes: z.int().nonnegative(),
      totalNodes: z.int().nonnegative(),
      budget: z.int().positive().optional(),
    })
    .refine(
      (v) => v.nodes <= v.totalNodes,
      "Selected nodes cannot exceed total nodes.",
    )
    .optional(),
  turn: z.uuid().optional(),
  created: z.number(),
  finished: z.number().optional(),
  status: z.enum(["preview", "running", "completed", "cancelled", "failed"]),
  digest: z.string(),
  wire: z.string().optional(),
  inspection: z.string().min(1).max(4096).optional(),
  handoff: z
    .strictObject({ from: z.uuid(), packet: z.string().max(32000) })
    .optional(),
  output: z.string().max(32768),
  tokens: z.number().optional(),
  estimate: z.number(),
  log: z.array(z.string()).max(20),
  failure: z.string().optional(),
  retryGoal: prompt.optional(),
  suggestion: suggestion.optional(),
  saved: z.boolean().optional(),
});
export type Task = z.infer<typeof task>;
const loopback = /^https?:\/\/(127\.0\.0\.1|\[::1\])(:\d+)?\/v1$/;
export function localCli(c: Catalog | undefined, name: "opencode" | "codex") {
  return (
    c?.cli === name &&
    !manualCli(c) &&
    canSend(c) &&
    !!c.endpoint &&
    loopback.test(c.endpoint)
  );
}
export function teamPartners(t: Task, catalogs: Catalog[]) {
  const lead = catalogs.find((c) => c.provider === t.model.provider);
  if (lead?.backend === "t3") {
    if (
      t.turn ||
      t.handoff ||
      t.inspection ||
      t.file ||
      t.edit ||
      !canSend(lead) ||
      !lead.models.some(
        (m) =>
          m.id === t.model.id &&
          m.provider === lead.provider &&
          (m.remaining ?? 0) >= 0.1,
      )
    )
      return [];
    return catalogs
      .filter(
        (c) => c.backend === "t3" && canSend(c) && c.provider !== lead.provider,
      )
      .flatMap((c) =>
        c.models.filter(
          (m) =>
            m.provider === c.provider &&
            (m.remaining ?? 0) >= 0.1 &&
            m.capabilities.includes("text"),
        ),
      );
  }
  if (
    t.turn ||
    t.handoff ||
    t.inspection ||
    t.file?.mode === "automatic" ||
    !lead?.endpoint ||
    !loopback.test(lead.endpoint)
  )
    return [];
  const choices = catalogs
    .filter(
      (c) =>
        canSend(c) &&
        !manualCli(c) &&
        c.endpoint === lead.endpoint &&
        ["Codex", "OpenCode", "Local"].includes(c.provider),
    )
    .flatMap((c) =>
      c.models.filter(
        (m) =>
          m.provider === c.provider &&
          m.remaining !== 0 &&
          m.capabilities.includes("text"),
      ),
    );
  const same = (m: Candidate) =>
    m.provider === t.model.provider && m.id === t.model.id;
  if (!choices.some(same)) return [];
  const rank = (m: Candidate) =>
    Number(same(m)) * 4 +
    Number(m.provider === t.model.provider) * 2 +
    Number(m.provider === "Local");
  return choices.sort((a, b) => rank(a) - rank(b));
}
const accountDelivery = z.enum(["not-sent", "unconfirmed", "replied"]);
export type AccountDelivery = z.infer<typeof accountDelivery>;
export function deliveryNote(delivery: AccountDelivery) {
  switch (delivery) {
    case "not-sent":
      return "The prompt stayed on this computer.";
    case "unconfirmed":
      return "The provider may have received the prompt. Check the account before sending it again.";
    case "replied":
      return "Reply received.";
  }
}
export const taskReceipt = z.strictObject({
  kind: z.literal("agent"),
  threadId: modelName.optional(),
  runId: modelName.optional(),
  coordination: teamRecord.optional(),
  delivery: accountDelivery.optional(),
  edit: editReceipt.optional(),
  file: file.pick({ name: true, state: true }).optional(),
  id: z.uuid(),
  provider: modelName,
  model: modelName,
  role: roles,
  started: z.number(),
  finished: z.number().optional(),
  outcome: z.enum(["running", "completed", "cancelled", "failed"]),
  failure: failures.optional(),
  tokens: z.number().int().nonnegative().optional(),
});
export const missionChats = z
  .array(
    z.strictObject({
      id: z.uuid(),
      goal: promptText,
      original: promptText.optional(),
      turns: z
        .array(
          z.strictObject({
            id: z.uuid(),
            goal: promptText,
            status: z.enum(["running", "completed", "cancelled", "failed"]),
            answer: z.string().max(4096).optional(),
            clipped: z.boolean(),
            provider: modelName,
            model: modelName,
            failure: failures.optional(),
          }),
        )
        .max(24),
    }),
  )
  .max(16);
export type MissionChat = z.infer<typeof missionChats>[number];
export const delegation = z.strictObject({
  missions: missionChats.optional(),
  readyTurns: z.array(z.uuid()).max(16).optional(),
  catalogs: z.array(catalog),
  tasks: z.array(task).max(8),
  history: z.array(taskReceipt).max(10),
});
export const delegationCommands = {
  agentMission: z.strictObject({
    ...scope,
    goal: promptText,
    original: promptText.optional(),
  }),
  agentReadMission: z.strictObject({ ...scope, id: z.uuid(), turn: z.uuid() }),
  agentForgetMission: z.strictObject({ ...scope, id: z.uuid() }),
  agentCatalog: z.strictObject({
    ...scope,
    provider: modelName,
    personal: z.literal(true).optional(),
  }),
  agentPreview: taskDraft,
  agentDispatch: z.strictObject({
    ...scope,
    scheduling: teamScheduling.optional(),
    partner: preference.optional(),
    planner: preference.optional(),
    id: z.uuid(),
    digest: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  agentQueue: z.strictObject({ ...scope, id: z.uuid(), action: queueAction }),
  agentDismiss: z.strictObject({ ...scope, id: z.uuid() }),
  agentRemember: z.strictObject({ ...scope, id: z.uuid() }),
  agentPublish: z.strictObject({
    git: z
      .union([
        z.literal("prepare"),
        z.literal("branches"),
        z.string().regex(/^[a-f0-9]{64}$/),
      ])
      .optional(),
    withEdit: z
      .strictObject({
        id: z.uuid(),
        digest: z.string().regex(/^[0-9a-f]{64}$/),
      })
      .optional(),
    project: z.uuid(),
    id: z.uuid(),
    digest: z.string().regex(/^[0-9a-f]{64}$/),
  }),
};

export function modelAccessAllowed(
  command: {
    op: string;
    args: { personal?: boolean; id?: string; project: string | null };
  },
  chat: { personalEnabled: boolean; linked: string | null } | undefined,
  tasks: Task[] | undefined,
  workspaceEnabled: boolean,
) {
  const personal =
    (command.op === "agentCatalog" && command.args.personal) ||
    (command.op === "agentDispatch" &&
      tasks?.some(
        (t) => t.id === command.args.id && t.turn && t.project === "local",
      ));
  return personal ? !!chat?.personalEnabled && !chat.linked : workspaceEnabled;
}

export function routeLabel(reason: NonNullable<Task["routeReason"]>) {
  return reason === "preferred"
    ? "preferred"
    : reason === "fallback"
      ? "fallback"
      : "role-matched";
}
export function contextSavingsLabel(s: NonNullable<Task["contextSavings"]>) {
  const saved =
    s.whole > s.selected
      ? ", " +
        Math.round(((s.whole - s.selected) / s.whole) * 100) +
        "% smaller"
      : "";
  const budget = s.budget ? " · budget " + s.selected + "/" + s.budget : "";
  return (
    "graph " +
    s.selected +
    "/" +
    s.whole +
    " tokens (" +
    s.nodes +
    "/" +
    s.totalNodes +
    " nodes" +
    saved +
    ")" +
    budget
  );
}
