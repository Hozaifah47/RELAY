import type { Stream } from "@agentclientprotocol/sdk";
import { z } from "zod";

const reviewedUpdate = z.object({
  sessionId: z.string().min(1),
  update: z.discriminatedUnion("sessionUpdate", [
    z.object({
      sessionUpdate: z.literal("available_commands_update"),
      availableCommands: z.array(z.unknown()),
    }),
    z.object({
      sessionUpdate: z.literal("agent_message_chunk"),
      content: z.object({ type: z.literal("text"), text: z.string() }),
    }),
  ]),
});

const frameSchema = z.union([
  z.strictObject({
    jsonrpc: z.literal("2.0"),
    id: z.union([z.string(), z.number()]),
    result: z.looseObject({}),
  }),
  z.strictObject({
    jsonrpc: z.literal("2.0"),
    method: z.literal("session/update"),
    params: reviewedUpdate,
  }),
]);

// Check the complete option list before the SDK can omit malformed entries.
// The adapter checks the selected values again on the typed SDK response.
const settings = z.strictObject({
  sessionId: z.string(),
  configOptions: z
    .array(
      z.discriminatedUnion("id", [
        z.object({ id: z.literal("mode"), currentValue: z.literal("relay") }),
        z.object({
          id: z.literal("model"),
          currentValue: z.literal("relay/reviewed"),
        }),
        z.object({
          id: z.literal("effort"),
          currentValue: z.literal("default"),
        }),
      ]),
    )
    .min(2)
    .max(3)
    .refine(
      (options) => new Set(options.map((o) => o.id)).size === options.length,
    ),
  modes: z.object({ currentModeId: z.literal("relay") }).optional(),
});

// The SDK's default NDJSON transport can reply to a parse error and then
// continue. A reviewed turn must stop at the first unexpected frame.
export function reviewedStream(
  output: WritableStream<Uint8Array>,
  input: ReadableStream<Uint8Array>,
  stop: () => void,
): Stream {
  const writer = output.getWriter();
  let pending: { id: string | number; method: string } | undefined;
  const buffer = new Uint8Array(1024 * 1024);
  let size = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  return {
    writable: new WritableStream({
      write(message) {
        if ("id" in message) {
          if (pending || !("method" in message) || message.id === null)
            throw Error("Unexpected ACP request.");
          pending = { id: message.id, method: message.method };
        }
        return writer.write(Buffer.from(JSON.stringify(message) + "\n"));
      },
      close: () => writer.close(),
      abort: () => writer.abort(),
    }),
    readable: input.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          try {
            let start = 0;
            while (start < chunk.length) {
              const end = chunk.indexOf(10, start);
              const part = chunk.subarray(start, end < 0 ? chunk.length : end);
              if (size + part.length > buffer.length) throw Error();
              buffer.set(part, size);
              size += part.length;
              if (end < 0) return;
              const line = decoder.decode(buffer.subarray(0, size));
              size = 0;
              start = end + 1;
              const frame = frameSchema.parse(JSON.parse(line));
              if ("id" in frame) {
                if (frame.id !== pending?.id) throw Error();
                if (pending.method === "session/new")
                  settings.parse(frame.result);
                pending = undefined;
              } else if (
                frame.params.update.sessionUpdate === "agent_message_chunk" &&
                pending?.method !== "session/prompt"
              )
                throw Error();
              controller.enqueue(frame);
            }
          } catch {
            // Never forward decoder errors containing private input.
            controller.error(Error("Invalid reviewed ACP message."));
            stop();
          }
        },
        flush() {
          if (size || pending) stop();
        },
      }),
    ),
  };
}
