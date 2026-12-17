const { createInterface } = require("node:readline");
const { randomUUID } = require("node:crypto");
const send = (value) =>
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...value }) + "\n");
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === "initialize")
    send({
      id,
      result: { protocolVersion: 1, agentCapabilities: { loadSession: false } },
    });
  if (method === "session/new")
    send({ id, result: { sessionId: randomUUID() } });
  if (method === "session/prompt") {
    const { role, contract } = JSON.parse(params.prompt[0].text);
    if (!contract.includes("milliseconds")) process.exit(2);
    const answer = {
      Parser: "parse-ms",
      Display: "forward-only",
      Repair: "binary-search",
    }[role];
    send({
      method: "session/update",
      params: {
        sessionId: params.sessionId,
        update: {
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: JSON.stringify({ answer, contract }) },
        },
      },
    });
    send({ id, result: { stopReason: "end_turn" } });
  }
});
