import { z } from "zod";
const key = z.uuid();
const name = z.string().regex(/^[\p{L}\p{N}_][\p{L}\p{N}_.:-]{0,190}$/u);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const role = z.enum(["worker", "reviewer"]);
const query = z.string().max(500).optional();
const level = z.enum(["dense", "full"]);
const depth = z.number().int().min(0).max(64);
const location = { documentId: key, revision: key };
export const disclosure = z.strictObject({ level, depth });
export const graphCommands = {
  search_index: z.strictObject({ documentId: key, query }),
  resolve_context: z.strictObject({
    ...location,
    ids: z.array(name).min(1).max(256),
    query,
    level: level.optional(),
    depth: depth.optional(),
    dependencyLevel: level.optional(),
  }),
  dispatchContext: z.strictObject({ ...location, turn: key }),
  inspectNode: z.strictObject({ ...location, id: name, query }),
  grantReview: z.strictObject(location),
  revokeReview: z.strictObject(location),
  forgetNode: z.strictObject({ ...location, id: name }),
  restoreNode: z.strictObject({ ...location, marker: hash }),
  saveDisclosure: z.strictObject({
    ...location,
    preference: disclosure.nullable(),
  }),
};
export type GraphCommand = {
  [K in keyof typeof graphCommands]: {
    op: K;
    args: z.infer<(typeof graphCommands)[K]>;
  };
}[keyof typeof graphCommands];

export const graphDocument = z.strictObject({
  ...location,
  lastDelivery: z
    .strictObject({ turn: key, stamp: z.number().int().nonnegative() })
    .optional(),
  path: z.string(),
  role,
  modified: z.number(),
  diagnostics: z.array(
    z.strictObject({
      code: z.string(),
      line: z.number(),
      column: z.number(),
      message: z.string(),
    }),
  ),
});
const evidence = z.strictObject({
  id: name,
  level,
  reason: z.enum(["direct", "required"]),
  distance: depth,
  via: name.optional(),
});
const contextNode = evidence.extend({
  type: z.string(),
  title: z.string(),
  text: z.string(),
});
const indexRow = z.strictObject({
  id: name,
  type: z.string(),
  keywords: z.array(z.string()),
});
const count = z.number().int().nonnegative();
export const meter = z.strictObject({
  method: z.literal("o200k_base"),
  tokens: count,
  estimate: count,
  index: count,
  overhead: count,
  content: count,
  instructions: count,
  outputReserve: count,
  limit: count,
  budget: count,
  conflict: z.boolean(),
  representation: z.enum(["whole", "selective"]),
});
const stage = z.enum([
  "retrieved",
  "preview",
  "dispatch",
  "sent, unconfirmed",
  "confirmed",
]);
export const deliveryEvent = z.strictObject({ stage, stamp: count });
export const receipt = z.strictObject({
  ...location,
  mission: key,
  turn: key,
  agent: z.enum(["local-worker", "local-reviewer"]),
  role,
  destination: z.literal("local"),
  runtime: z.literal("evidence-reader"),
  task: z.literal("check-evidence"),
  nodes: z.array(evidence),
  meter,
  cycle: z.boolean(),
  missing: count,
  cacheHit: z.boolean(),
  events: z.array(deliveryEvent),
  digest: hash,
  acknowledgment: hash.optional(),
});
export type Receipt = z.infer<typeof receipt>;
export const yggdrasilNode = z.strictObject({
  id: name,
  title: z.string(),
  type: z.string(),
  first: count,
  last: count,
  parent: name.optional(),
  links: z.array(z.strictObject({ label: z.string(), to: name })),
});
export type YggdrasilNode = z.infer<typeof yggdrasilNode>;
export const graphResult = z.strictObject({
  ...location,
  role,
  rows: z.array(indexRow),
  yggdrasil: z.array(yggdrasilNode).max(5000),
  capped: z.boolean(),
  markers: z.array(hash),
  turns: z.array(receipt),
  preference: disclosure.optional(),
  preview: z
    .strictObject({ turn: key, nodes: z.array(contextNode) })
    .optional(),
  source: z
    .strictObject({
      id: name,
      first: count,
      last: count,
      title: z.string(),
      text: z.string(),
      type: z.string(),
      links: z.array(
        z.strictObject({ label: z.string(), to: name, line: count }),
      ),
    })
    .optional(),
});
export type GraphResult = z.infer<typeof graphResult>;
export type GraphDocument = z.infer<typeof graphDocument>;
