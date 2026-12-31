import { randomUUID } from "node:crypto";
import { z } from "zod";
import { modelName } from "../../shared/connections";
import type { Catalog, Candidate } from "../../shared/delegation";
import type { AgentProvider } from "../routing";
import type { AgentAdapter, AgentEvent } from "./agent";
import { ModelError } from "./model";

async function* lines(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new ModelError("invalid response");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "",
    size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.byteLength) > 2 * 1024 * 1024)
        throw new ModelError("invalid response");
      text += decoder.decode(value, { stream: true });
      const parts = text.split("\n");
      text = parts.pop()!;
      for (const line of parts) yield line.trim();
    }
    text += decoder.decode();
    if (text.trim()) yield text.trim();
  } finally {
    await reader.cancel().catch(() => {});
  }
}
const models = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      context_length: z.number().positive().optional(),
      capabilities: z.array(z.string()).optional(),
    }),
  ),
});
const chunk = z.object({
  choices: z
    .array(
      z.object({
        delta: z.object({
          content: z.string().nullish(),
          tool_calls: z.never().optional(),
          function_call: z.never().optional(),
        }),
        finish_reason: z.string().nullish(),
      }),
    )
    .max(1),
  usage: z.object({ total_tokens: z.number().int().nonnegative() }).nullish(),
});
const proxyPrefix = "cliproxy+";
export class CompatibleProvider implements AgentProvider {
  readonly initial: Catalog;
  readonly #key?: string;
  readonly #proxy: boolean;
  private readonly endpoint: string;
  get keyedApi() {
    return (
      this.initial.provider === "Compatible" &&
      !this.#proxy &&
      !!this.#key &&
      /^[!-~]+$/.test(this.#key)
    );
  }
  checkText(text: string) {
    if (this.#key && text.includes(this.#key))
      throw new ModelError("sensitive content");
  }
  constructor(
    address: string,
    key?: string,
    private http: typeof fetch = fetch,
  ) {
    // A loopback proxy can forward text upstream. Keep it out of local and CLI routes.
    this.#proxy = address.startsWith(proxyPrefix);
    const endpoint = this.#proxy ? address.slice(proxyPrefix.length) : address;
    this.endpoint = endpoint;
    const url = new URL(endpoint);
    const local = url.hostname === "127.0.0.1" || url.hostname === "[::1]";
    if (
      (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/v1" ||
      url.href !== endpoint ||
      (this.#proxy &&
        (!local ||
          !url.port ||
          url.port === "0" ||
          url.port === "11434" ||
          !key ||
          !/^[!-~]{1,512}$/.test(key)))
    )
      throw Error("Invalid compatible model endpoint.");
    this.#key = key;
    this.initial = {
      provider: local && !this.#proxy ? "Local" : "Compatible",
      endpoint,
      status: "unchecked",
      profile: true,
      models: [],
      limits: [],
    };
  }
  private async request(
    path: "/models" | "/chat/completions",
    signal: AbortSignal,
    body?: string,
  ) {
    const r = await this.http(this.endpoint + path, {
      method: body ? "POST" : "GET",
      body,
      signal,
      redirect: "error",
      credentials: "omit",
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(this.#key ? { Authorization: "Bearer " + this.#key } : {}),
      },
    }).catch(() => {
      throw new ModelError("unavailable");
    });
    if (!r.ok) {
      await r.body?.cancel().catch(() => {});
      throw new ModelError(
        [401, 403].includes(r.status)
          ? "credentials"
          : r.status === 429
            ? "rate limit"
            : r.status === 402
              ? "quota"
              : "unavailable",
      );
    }
    return r;
  }
  async discover(signal: AbortSignal): Promise<Catalog> {
    const state = { ...this.initial, checked: Date.now() };
    try {
      const response = await this.request(
        "/models",
        AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      );
      let json = "";
      for await (const line of lines(response)) json += line;
      const found = new Map<string, Candidate>();
      for (const m of models.parse(JSON.parse(json)).data) {
        if (
          !modelName.safeParse(m.id).success ||
          (this.#key && m.id.includes(this.#key)) ||
          (m.capabilities &&
            (!m.capabilities.includes("chat") ||
              !m.capabilities.includes("stream")))
        )
          continue;
        found.set(m.id, {
          provider: state.provider,
          id: m.id,
          label: m.id,
          role: m.capabilities?.includes("reasoning") ? "reasoning" : "light",
          capabilities: ["text", "stream"],
          context: m.context_length,
        });
        if (found.size === 100) break;
      }
      return {
        ...state,
        status: found.size ? "ready" : "unavailable",
        models: [...found.values()],
      };
    } catch (e) {
      signal.throwIfAborted();
      const kind = e instanceof ModelError ? e.kind : "unavailable";
      return {
        ...state,
        status:
          kind === "credentials"
            ? "signed out"
            : kind === "rate limit" || kind === "quota"
              ? kind
              : "unavailable",
      };
    }
  }
  create(model: Candidate): AgentAdapter {
    const control = new AbortController(),
      key = this.#key,
      proxy = this.#proxy,
      request = this.request.bind(this);
    if (
      model.provider !== this.initial.provider ||
      !modelName.safeParse(model.id).success
    )
      throw new ModelError("policy");
    return {
      probe: () => ({
        runtime: model.provider,
        authentication: "unknown",
        capabilities: model.capabilities,
      }),
      async open(resume) {
        if (resume) throw new ModelError("policy");
        return randomUUID();
      },
      async *runTurn(prompt, output): AsyncGenerator<AgentEvent> {
        if (output && model.provider !== "Local")
          throw new ModelError("policy");
        if (proxy && key && prompt.includes(key))
          throw new ModelError("sensitive content");
        const response = await request(
          "/chat/completions",
          control.signal,
          JSON.stringify({
            model: model.id,
            messages: [{ role: "user", content: prompt }],
            stream: true,
            stream_options: proxy ? { include_usage: true } : undefined,
            max_tokens: 1024,
            temperature: output ? 0 : undefined,
            response_format: output?.schema
              ? { type: "json_schema", json_schema: output.schema }
              : undefined,
          }),
        );
        let stopped = false,
          held = "";
        for await (const line of lines(response)) {
          if (!line || line.startsWith(":")) continue;
          if (!line.startsWith("data:"))
            throw new ModelError("invalid response");
          const data = line.slice(5).trim();
          if (data === "[DONE]") {
            if (!stopped) throw new ModelError("interrupted");
            if (held) yield { kind: "message", text: held };
            yield { kind: "end", status: "completed" };
            return;
          }
          const raw = JSON.parse(data);
          if (proxy && raw?.error != null)
            throw new ModelError("invalid response");
          const frame = chunk.parse(raw),
            item = frame.choices[0];
          if (item) {
            if (
              stopped ||
              (item.finish_reason && item.finish_reason !== "stop")
            )
              throw new ModelError("interrupted");
            if (item.delta.content) {
              const text = held + item.delta.content;
              if (key && text.includes(key))
                throw new ModelError("sensitive content");
              // Hold a possible credential prefix until the next stream fragment.
              let keep = key ? Math.min(text.length, key.length - 1) : 0;
              while (keep && !text.endsWith(key!.slice(0, keep))) keep--;
              held = text.slice(text.length - keep);
              if (keep < text.length)
                yield {
                  kind: "message",
                  text: text.slice(0, text.length - keep),
                };
            }
            stopped = item.finish_reason === "stop";
          }
          if (frame.usage)
            yield { kind: "usage", tokens: frame.usage.total_tokens };
        }
        throw new ModelError("interrupted");
      },
      respondToApproval() {
        throw new ModelError("policy");
      },
      async interrupt() {
        control.abort();
      },
      close() {
        control.abort();
      },
    };
  }
}
export function configuredProviders() {
  const providers: CompatibleProvider[] = [];
  const remote = process.env.RELAY_COMPATIBLE_URL,
    key = process.env.RELAY_COMPATIBLE_KEY;
  delete process.env.RELAY_COMPATIBLE_KEY;
  try {
    const model = new CompatibleProvider(
      remote ?? "http://127.0.0.1:11434/v1",
      remote ? key : undefined,
    );
    providers.push(model);
    if (model.initial.provider === "Compatible")
      providers.push(new CompatibleProvider("http://127.0.0.1:11434/v1"));
  } catch {
    /* Invalid configuration disables discovery. Never redirect credentials. */
  }
  return providers;
}
