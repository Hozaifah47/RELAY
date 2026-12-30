import { z } from "zod";
import { deliveryEvent } from "./graph";
import { sensitive } from "./privacy";

export const provider = z.enum(["fixture", "chat", "translate"]);
export type Provider = z.infer<typeof provider>;
export const promptText = z
  .string()
  .refine((text) => !!text.trim())
  .max(1600)
  .refine(
    (text) =>
      !sensitive.test(text) &&
      !/[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]|\bhf_[\w-]{8,}/i.test(
        text,
      ),
  );
export const prompt = z.string().trim().pipe(promptText);
const count = z.number().int().nonnegative();
export const usage = z.strictObject({
  input: count.optional(),
  output: count.optional(),
});
export const model = z.strictObject({
  provider,
  id: z.string().max(120),
  destination: z.string().max(180),
  revision: z.string().max(80),
  streaming: z.boolean(),
  inputBytes: count,
  outputLimit: count.optional(),
  cost: z.enum(["free", "paid", "unknown"]),
  credential: z.enum(["none", "required"]),
  quota: count.optional(),
  checked: count.optional(),
});
export type Model = z.infer<typeof model>;
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const failures = z.enum([
  "credentials",
  "quota",
  "rate limit",
  "timeout",
  "cancelled",
  "unavailable",
  "invalid response",
  "policy",
  "interrupted",
  "sensitive content",
]);
export type Failure = z.infer<typeof failures>;
export const modelReceipt = z.strictObject({
  mission: z.uuid(),
  turn: z.uuid(),
  project: z.string(),
  model,
  digest: hash,
  estimate: count,
  status: z.enum(["preview", "running", "completed", "failed", "cancelled"]),
  events: z.array(deliveryEvent),
  acknowledgment: hash.optional(),
  usage,
  failure: failures.optional(),
  retryAfter: count.optional(),
  expires: count,
  started: count.optional(),
  finished: count.optional(),
});
export type ModelReceipt = z.infer<typeof modelReceipt>;
export const gateway = z.strictObject({
  localOnly: z.boolean(),
  models: z.array(model),
  current: modelReceipt.optional(),
  wire: z.string().max(12000).optional(),
  output: z.string().max(32768).optional(),
  chunks: count,
  history: z.array(modelReceipt),
});
export type GatewayState = z.infer<typeof gateway>;
const workspace = { project: z.uuid().nullable() };
export const gatewayCommands = {
  modelPrivacy: z.strictObject({
    ...workspace,
    localOnly: z.boolean(),
    personal: z.literal(true).optional(),
  }),
  modelDiscover: z.strictObject({
    ...workspace,
    provider: provider.exclude(["fixture"]),
  }),
  modelPreview: z.strictObject({ ...workspace, provider, prompt }),
  modelSend: z.strictObject({ ...workspace, turn: z.uuid(), digest: hash }),
  modelClear: z.strictObject({ ...workspace }),
};

export const spaces = {
  chat: {
    space: "huggingface-projects/llama-2-7b-chat",
    host: "https://huggingface-projects-llama-2-7b-chat.hf.space",
    revision: "09d512a8525706dc849295a2fb26ef9a1a6e0ee3",
    id: "meta-llama/Llama-2-7b-chat-hf",
    endpoint: "generate",
    parameters: [
      "message",
      "system_prompt",
      "max_new_tokens",
      "temperature",
      "top_p",
      "top_k",
      "repetition_penalty",
    ],
  },
  translate: {
    space: "abidlabs/en2fr",
    host: "https://abidlabs-en2fr.hf.space",
    revision: "f614f86f2ae3caa060919932757aff4242fd9b22",
    id: "Helsinki-NLP/opus-mt-en-fr",
    endpoint: "predict",
    parameters: ["text"],
  },
} as const;
