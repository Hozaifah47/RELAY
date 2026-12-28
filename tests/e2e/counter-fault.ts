import { parse } from "@babel/parser";
import { once } from "node:events";
import { createServer } from "node:http";

// Preserve the model's increment implementation byte for byte. Refuse
// unfamiliar module shapes instead of fabricating a replacement.
export function omitDecrement(source: string): string {
  const fenced =
    /^(```(?:js|jsx|javascript|ts|tsx|typescript|json)?\r?\n)([^]*?)(\r?\n```)$/i.exec(
      source.trim(),
    );
  if (fenced && !fenced[2].includes("```"))
    return fenced[1] + omitDecrement(fenced[2]) + fenced[3];
  const body = parse(source, { sourceType: "module" }).program.body;
  for (const statement of body) {
    if (statement.type !== "ExportNamedDeclaration") continue;
    const names = statement.specifiers;
    const index = names.findIndex(
      (spec) =>
        spec.type === "ExportSpecifier" &&
        spec.exported.type === "Identifier" &&
        spec.exported.name === "decrement",
    );
    if (index >= 0) {
      if (names.length === 1)
        return source.slice(0, statement.start!) + source.slice(statement.end!);
      const start = index === 0 ? names[0].start! : names[index - 1].end!;
      const end = index === 0 ? names[1].start! : names[index].end!;
      return source.slice(0, start) + source.slice(end);
    }
    const decl = statement.declaration;
    const id =
      decl?.type === "FunctionDeclaration"
        ? decl.id
        : decl?.type === "VariableDeclaration" && decl.declarations.length === 1
          ? decl.declarations[0].id
          : undefined;
    if (id?.type === "Identifier" && id.name === "decrement") {
      return source.slice(0, statement.start!) + source.slice(statement.end!);
    }
  }
  throw Error(
    "Expected a separate decrement export from the coder. Statements: " +
      body.map((s) => s.type).join(", "),
  );
}

export async function counterFault(coder: string, reviewer: string) {
  let injected = false;
  const server = createServer(async (req, res) => {
    const stop = new AbortController();
    res.once("close", () => stop.abort());
    try {
      if (req.headers.authorization || req.headers.origin)
        return res.writeHead(403).end();
      if (req.method === "GET" && req.url === "/v1/models")
        return res.end(
          JSON.stringify({ data: [{ id: coder }, { id: reviewer }] }),
        );
      if (req.method !== "POST" || req.url !== "/v1/chat/completions")
        return res.writeHead(404).end();
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 128000) throw Error("Oversized request");
      }
      const request = JSON.parse(raw);
      const { stage, goal } = JSON.parse(request.messages[0].content);
      if (
        ![coder, reviewer].includes(request.model) ||
        goal !== faultGoal ||
        /7741|7742|8326|8325/.test(raw)
      )
        return res.writeHead(403).end();
      const combine = stage === "combine";
      // The mission uses one worker. Release its model before loading the next.
      const upstream = await fetch("http://127.0.0.1:11434/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        signal: stop.signal,
        body: JSON.stringify({
          model: request.model,
          messages: request.messages,
          stream: false,
          keep_alive: 0,
          format: request.response_format?.json_schema?.schema,
          options: {
            temperature: request.temperature,
            num_predict: request.max_tokens,
            num_ctx: 2048,
            num_thread: 2,
          },
        }),
      });
      if (!upstream.ok) throw Error("Local model unavailable");
      const reply = await upstream.json();
      if (
        !reply.done ||
        reply.done_reason !== "stop" ||
        typeof reply.message?.content !== "string"
      )
        throw Error("Incomplete model reply");
      let content = reply.message.content;
      if (combine) {
        if (injected) throw Error("Repeated combination");
        const draft = JSON.parse(content);
        content = JSON.stringify({ content: omitDecrement(draft.content) });
        injected = true;
        console.log("Removed decrement from the first combined draft");
      }
      res.setHeader("Content-Type", "text/event-stream");
      res.end(
        "data: " +
          JSON.stringify({
            choices: [{ delta: { content }, finish_reason: "stop" }],
          }) +
          "\n\ndata: [DONE]\n\n",
      );
    } catch (error) {
      if (stop.signal.aborted) return;
      console.error(
        "Local fault check failed",
        error instanceof Error ? error.message : "invalid response",
      );
      if (!res.headersSent) res.writeHead(502);
      res.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  return {
    port: address.port,
    injected: () => injected,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

export const faultGoal =
  "Plan one task. Fix the counter module. Use exactly two separate export const declarations, one per line. Do not use an export list. The function increment(x) must return x + 1. The function decrement(x) must return x - 1. Check for both exports.";
