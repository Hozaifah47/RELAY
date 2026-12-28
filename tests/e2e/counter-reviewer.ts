import { once } from "node:events";
import { createServer } from "node:http";

export async function counterReviewer(
  coder: string,
  reviewer: string,
  failAssignment = false,
) {
  const draft = "export const increment = x => x + 1;";
  const fixed = draft + "\nexport const decrement = x => x - 1;";
  const defect = "Missing decrement export";
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const server = createServer(async (req, res) => {
    if (req.headers.authorization) return res.writeHead(403).end();
    if (req.method === "GET" && req.url === "/v1/models")
      return res.end(
        JSON.stringify({ data: [{ id: coder }, { id: reviewer }] }),
      );
    if (req.method !== "POST" || req.url !== "/v1/chat/completions")
      return res.writeHead(404).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    if (/7741|7742/.test(body)) return res.writeHead(403).end();
    try {
      const { messages, model } = JSON.parse(body);
      const { stage, answer, feedback } = JSON.parse(messages[0].content);
      let content;
      if (stage === "plan")
        content = JSON.stringify({
          tasks: [
            { id: "Counter", needs: [], role: "light", text: "Fix increment" },
          ],
        });
      if (stage === "work" && failAssignment && model === reviewer)
        return res.writeHead(503).end();
      if (stage === "work") content = draft;
      if (stage === "combine") content = JSON.stringify({ content: draft });
      if (
        stage === "review" &&
        model === reviewer &&
        typeof answer === "string"
      )
        content = JSON.stringify({
          defects: answer.includes("decrement") ? [] : [defect],
        });
      if (
        stage === "repair" &&
        model === coder &&
        feedback === defect &&
        typeof answer === "string" &&
        answer.includes("increment") &&
        !answer.includes("decrement")
      ) {
        await hold;
        content = JSON.stringify({ content: fixed });
      }
      if (!content) return res.writeHead(400).end();
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(
        "data: " +
          JSON.stringify({
            choices: [{ delta: { content }, finish_reason: "stop" }],
          }) +
          "\n\ndata: [DONE]\n\n",
      );
    } catch {
      res.writeHead(400).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error();
  return {
    port: addr.port,
    release,
    close() {
      release();
      server.close();
      server.closeAllConnections();
    },
  };
}
