import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import { realpathSync, existsSync } from "node:fs";
import type { Duplex } from "node:stream";
import { z } from "zod";
import type { CliName } from "../../shared/connections";
import { cliSandbox } from "./isolation";
import { ModelError } from "./model";
import script from "./cli-bridge.py?raw";

// Only the sandbox has this listener. The private endpoint has no host credentials or user text.
const baseURL = "http://127.0.0.1:9821/v1";
const deny = { resource: "*", effect: "deny" };
const openCodeConfig = {
  default_agent: "relay",
  model: "relay/reviewed",
  update: "disable",
  agents: {
    relay: {
      mode: "primary",
      steps: 1,
      system: "Respond to the reviewed user message in plain text.",
    },
    title: { disabled: true },
    summary: { disabled: true },
  },
  providers: {
    relay: {
      package: "@opencode/ai/providers/openai-compatible",
      settings: { baseURL },
      models: {
        reviewed: { modelID: "reviewed", capabilities: { tools: false } },
      },
    },
  },
  permissions: [{ action: "*", ...deny }],
  policies: [{ action: "tool.use", ...deny }],
};
const libraries = ["libz.so.1", "libexpat.so.1"].map(
  (n) => "/usr/lib/x86_64-linux-gnu/" + n,
);
export function bridgeRuntime() {
  try {
    const python = realpathSync("/usr/bin/python3");
    if (!/^\/usr\/bin\/python3\.\d+$/.test(python)) return;
    const lib = python.replace("/bin/", "/lib/");
    if ([lib, ...libraries, "/usr/bin/bwrap"].every(existsSync))
      return { python, lib };
  } catch {
    /* Optional Ubuntu runtime. */
  }
}
export function checkRequest(name: CliName, body: unknown, prompt: string) {
  const request = z.object({
    model: z.literal("reviewed"),
    stream: z.literal(true),
  });
  const text = z.literal(prompt);
  if (name === "opencode") {
    request
      .extend({
        tool_choice: z.literal("none"),
        messages: z.tuple([
          z.object({ role: z.literal("system") }),
          z.object({ role: z.literal("user"), content: text }),
          z.object({ role: z.literal("assistant") }),
        ]),
      })
      .parse(body);
  } else {
    const { input } = request
      .extend({ input: z.array(z.unknown()).nonempty() })
      .parse(body);
    z.object({
      role: z.literal("user"),
      content: z.tuple([z.object({ type: z.literal("input_text"), text })]),
    }).parse(input.at(-1));
  }
}
export class CliBridge {
  private pipe?: Duplex;
  private readonly response = "resp_" + randomUUID();
  private readonly id = "msg_" + randomUUID();
  private sequence = 0;
  private used = false;
  constructor(readonly name: CliName) {}
  start(binary: string): ChildProcessWithoutNullStreams {
    const runtime = bridgeRuntime();
    if (!runtime || this.pipe) throw new ModelError("unavailable");
    const { python, lib } = runtime;
    const sandbox = cliSandbox(binary, this.name, true);
    const args =
      this.name === "opencode"
        ? ["acp"]
        : [
            "app-server",
            "-c",
            "analytics.enabled=false",
            "-c",
            `model_providers.relay={name="RELAY",base_url="${baseURL}",wire_api="responses",request_max_retries=0,stream_max_retries=0}`,
          ];
    const child = spawn(
      sandbox.command,
      [
        ...sandbox.args,
        ...libraries.flatMap((file) => [
          "--ro-bind",
          file,
          file.replace("/usr/", "/"),
        ]),
        "--ro-bind",
        python,
        python,
        "--ro-bind",
        lib,
        lib,
        python,
        "-I",
        "-B",
        "-S",
        "-c",
        script,
        this.name,
        this.name === "opencode" ? JSON.stringify(openCodeConfig) : "",
        ...args,
      ],
      {
        cwd: "/tmp",
        env: sandbox.env,
        detached: true,
        shell: false,
        stdio: ["pipe", "pipe", "pipe", "pipe"],
      },
    );
    this.pipe = child.stdio[3] as Duplex;
    this.pipe.on("error", () => this.close());
    return child;
  }
  async accept(prompt: string) {
    if (!this.pipe || this.used) throw new ModelError("policy");
    this.used = true;
    let data = "";
    try {
      this.pipe.setEncoding("utf8");
      for await (const chunk of this.pipe.iterator({
        destroyOnReturn: false,
      })) {
        data += chunk;
        if (data.length > 300000) break;
        if (data.endsWith("\n")) {
          checkRequest(this.name, JSON.parse(data), prompt);
          if (this.name === "codex") {
            this.write({
              type: "response.created",
              response: { id: this.response, status: "in_progress" },
            });
            this.write({
              type: "response.output_item.added",
              output_index: 0,
              item: this.item("in_progress", ""),
            });
          }
          return;
        }
      }
    } catch {
      throw new ModelError("policy");
    }
    throw new ModelError("interrupted");
  }
  private item(status: string, text: string) {
    return {
      id: this.id,
      type: "message",
      role: "assistant",
      status,
      content: text ? [{ type: "output_text", text, annotations: [] }] : [],
    };
  }
  private write(data: Record<string, unknown>) {
    if (!this.pipe?.writable) throw new ModelError("interrupted");
    const event =
      this.name === "codex"
        ? { ...data, sequence_number: this.sequence++ }
        : data;
    this.pipe.write("data: " + JSON.stringify(event) + "\n\n");
  }
  delta(text: string) {
    if (this.name === "codex")
      this.write({
        type: "response.output_text.delta",
        item_id: this.id,
        output_index: 0,
        content_index: 0,
        delta: text,
      });
    else
      this.write({
        id: this.response,
        model: "reviewed",
        object: "chat.completion.chunk",
        choices: [
          {
            index: 0,
            delta: { role: "assistant", content: text },
            finish_reason: null,
          },
        ],
      });
  }
  finish(text: string) {
    if (this.name === "codex") {
      const item = this.item("completed", text);
      this.write({ type: "response.output_item.done", output_index: 0, item });
      this.write({
        type: "response.completed",
        response: { id: this.response, status: "completed", output: [item] },
      });
      this.pipe?.end();
    } else {
      this.write({
        id: this.response,
        model: "reviewed",
        object: "chat.completion.chunk",
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      });
      this.pipe?.end("data: [DONE]\n\n");
    }
  }
  close() {
    this.pipe?.destroy();
  }
}
