import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import {
  type Failure,
  type Model,
  type Provider,
  type ModelReceipt,
  spaces,
} from "../../shared/gateway";
import { hash } from "../files";

export class ModelError extends Error {
  constructor(
    readonly kind: Failure,
    readonly retryAfter?: number,
  ) {
    super("Model request blocked or stopped (" + kind + ").");
  }
}
export type Frame = {
  text: string;
  final?: boolean;
  usage?: ModelReceipt["usage"];
  ack?: { turn: string; digest: string };
};
export interface ModelAdapter {
  readonly provider: Provider;
  discover(signal: AbortSignal): Promise<Model>;
  encode(text: string): string;
  stream(request: {
    wire: string;
    turn: string;
    signal: AbortSignal;
    credential?: string;
  }): AsyncIterable<Frame>;
}
export const fixture: ModelAdapter = {
  provider: "fixture",
  async discover() {
    return {
      provider: "fixture",
      id: "local-echo",
      destination: "local",
      revision: "1",
      cost: "free",
      credential: "none",
      streaming: true,
      inputBytes: 1600,
    };
  },
  encode: (text) => JSON.stringify({ text }),
  async *stream({ wire, turn, signal }) {
    const text = z
      .strictObject({ text: z.string() })
      .parse(JSON.parse(wire)).text;
    for (let i = 1; i <= 3; i++) {
      await delay(280, undefined, { signal });
      yield {
        text: "Local echo · " + text.slice(0, Math.ceil((i * text.length) / 3)),
      };
    }
    yield {
      text: "Local echo · " + text,
      final: true,
      ack: { turn, digest: hash(wire) },
    };
  },
};

type Http = (url: string, init: RequestInit) => Promise<Response>;
async function request(
  http: Http,
  url: string,
  signal: AbortSignal,
  body?: string,
) {
  signal.throwIfAborted();
  const response = await http(url, {
    method: body === undefined ? "GET" : "POST",
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal,
    ...(body !== undefined
      ? { body, headers: { "Content-Type": "application/json" } }
      : {}),
  }).catch(() => {
    throw new ModelError("unavailable");
  });
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    const seconds = response.headers.get("retry-after");
    if (response.status === 429)
      throw new ModelError(
        "rate limit",
        seconds && /^\d{1,7}$/.test(seconds) ? Number(seconds) : undefined,
      );
    if (response.status === 402) throw new ModelError("quota");
    if ([401, 403].includes(response.status))
      throw new ModelError("credentials");
    throw new ModelError(
      response.status >= 500 ? "unavailable" : "invalid response",
    );
  }
  if (!response.body) throw new ModelError("invalid response");
  return response.body;
}
async function* decoded(stream: ReadableStream<Uint8Array>, limit: number) {
  const decoder = new TextDecoder("utf-8", { fatal: true }),
    reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      limit -= value.byteLength;
      if (limit < 0) throw new ModelError("invalid response");
      yield decoder.decode(value, { stream: true });
    }
    yield decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
}
async function json(stream: ReadableStream<Uint8Array>) {
  let raw = "";
  for await (const chunk of decoded(stream, 262144)) raw += chunk;
  return JSON.parse(raw) as unknown;
}

function textValue(data: unknown) {
  if (typeof data === "string") return data;
  const part = z.object({ type: z.literal("text"), text: z.string() });
  const msg = z
    .object({
      role: z.literal("assistant"),
      content: z.union([z.string(), z.array(part)]),
    })
    .parse(data);
  return typeof msg.content === "string"
    ? msg.content
    : msg.content.map((c) => c.text).join("");
}
async function* events(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<Frame> {
  let buffer = "",
    frames = 0;
  for await (const chunk of decoded(stream, 2097152)) {
    buffer += chunk;
    for (;;) {
      const end = /\r?\n\r?\n/.exec(buffer);
      if (!end) break;
      const lines = buffer.slice(0, end.index).split(/\r?\n/);
      buffer = buffer.slice(end.index + end[0].length);
      const event = lines
        .find((l) => l.startsWith("event:"))
        ?.slice(6)
        .trim();
      if (event === "heartbeat" || lines.every((l) => !l || l.startsWith(":")))
        continue;
      const raw = lines
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (event === "error")
        throw new ModelError(/quota/i.test(raw) ? "quota" : "unavailable");
      if (!["generating", "complete"].includes(event ?? "") || ++frames > 1024)
        throw new ModelError("invalid response");
      const [item] = z.tuple([z.unknown()]).parse(JSON.parse(raw));
      yield { text: textValue(item), final: event === "complete" };
      if (event === "complete") return;
    }
  }
  throw new ModelError("interrupted");
}

export function spaceAdapter(
  provider: keyof typeof spaces,
  http: Http = fetch,
): ModelAdapter {
  const cfg = spaces[provider],
    api = cfg.host + "/gradio_api";
  return {
    provider,
    async discover(signal) {
      const info = await json(
        await request(
          http,
          "https://huggingface.co/api/spaces/" + cfg.space,
          signal,
        ),
      );
      const deployment = z
        .object({
          id: z.literal(cfg.space),
          sha: z.literal(cfg.revision),
          host: z.literal(cfg.host),
          sdk: z.literal("gradio"),
          private: z.literal(false),
          disabled: z.literal(false),
          gated: z.literal(false),
          models: z.array(z.string()),
          runtime: z.object({
            stage: z.literal("RUNNING"),
            devMode: z.literal(false),
            sha: z.literal(cfg.revision),
          }),
        })
        .safeParse(info);
      if (!deployment.success || !deployment.data.models.includes(cfg.id))
        throw new ModelError("policy");
      const schema = await json(await request(http, api + "/info", signal));
      const endpoint = z
        .object({ named_endpoints: z.record(z.string(), z.unknown()) })
        .parse(schema).named_endpoints["/" + cfg.endpoint];
      const definition = z
        .object({
          api_visibility: z.literal("public"),
          parameters: z.array(z.object({ parameter_name: z.string() })),
        })
        .parse(endpoint);
      if (
        JSON.stringify(definition.parameters.map((p) => p.parameter_name)) !==
        JSON.stringify(cfg.parameters)
      )
        throw new ModelError("policy");
      return {
        provider,
        id: cfg.id,
        destination: cfg.host,
        revision: cfg.revision,
        streaming: provider === "chat",
        inputBytes: provider === "chat" ? 1600 : 400,
        outputLimit: provider === "chat" ? 256 : undefined,
        cost: "free",
        credential: "none",
      };
    },
    encode: (text) =>
      JSON.stringify({
        data: provider === "chat" ? [text, "", 256, 0.6, 0.9, 50, 1.2] : [text],
      }),
    async *stream({ wire, signal, credential }) {
      if (credential !== undefined) throw new ModelError("credentials");
      const url = api + "/call/" + cfg.endpoint;
      const { event_id } = z
        .object({ event_id: z.string().regex(/^[\w-]{1,128}$/) })
        .parse(await json(await request(http, url, signal, wire)));
      yield* events(await request(http, url + "/" + event_id, signal));
    },
  };
}
