import { parse } from "@babel/parser";
import { once } from "node:events";
import { createServer } from "node:http";

// Preserve the model's increment implementation byte for byte. Refuse
// unfamiliar module shapes instead of fabricating a replacement.
function omitDecrement(source: string) {
  const body = parse(source, { sourceType: "module" }).program.body;
  for (const statement of body) {
    if (statement.type !== "ExportNamedDeclaration") continue;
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
  throw Error("Expected a separate decrement export from the coder");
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
        /7741|7742/.test(raw)
      )
        return res.writeHead(403).end();
      const combine = stage === "combine";
      const upstream = await fetch(
        "http://127.0.0.1:11434/v1/chat/completions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          redirect: "error",
          signal: stop.signal,
          body: combine ? JSON.stringify({ ...request, stream: false }) : raw,
        },
      );
      if (!upstream.ok || !upstream.body)
        throw Error("Local model unavailable");
      res.setHeader("Content-Type", "text/event-stream");
      if (!combine) {
        const reader = upstream.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(value);
        }
        res.end();
        return;
      }
      const { choices } = await upstream.json();
      if (injected || choices[0].finish_reason !== "stop")
        throw Error("Incomplete or repeated combination");
      const draft = JSON.parse(choices[0].message.content);
      const content = JSON.stringify({ content: omitDecrement(draft.content) });
      injected = true;
      console.log("Removed decrement from the first combined draft");
      res.end(
        "data: " +
          JSON.stringify({
            choices: [{ delta: { content }, finish_reason: "stop" }],
          }) +
          "\n\ndata: [DONE]\n\n",
      );
    } catch (error) {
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
  "Plan one task. Fix the counter module. It must have two separate named exports. The function increment(x) must return x + 1. The function decrement(x) must return x - 1. Check for both exports.";
