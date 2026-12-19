const { createInterface } = require("node:readline");
const { randomUUID } = require("node:crypto");
const name = process.argv[2];
const send = (value) =>
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...value }) + "\n");
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === "initialize")
    send({
      id,
      result: {
        protocolVersion: 1,
        agentInfo: { name, version: "fixture" },
        agentCapabilities: { loadSession: name === "opencode" },
      },
    });
  if (method === "session/load" && name === "opencode")
    send({ id, result: {} });
  if (method === "session/new")
    send({ id, result: { sessionId: randomUUID() } });
  if (method === "session/prompt") {
    const { role, contract, kind, messages, artifacts, format, lines } =
      JSON.parse(params.prompt[0].text);
    if (!contract || messages.some((m) => m.to !== role)) process.exit(2);
    const answer =
      kind === "proposal"
        ? role === "OptionA"
          ? "titled"
          : "plain"
        : kind === "audit"
          ? artifacts.length && artifacts.every((a) => a.hash.length === 64)
            ? "checked"
            : "missing"
          : kind === "draft"
            ? (format === "titled" ? role + "\n" : "") + lines.join("\n") + "\n"
            : {
                Timing: contract,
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
          content: {
            type: "text",
            text: JSON.stringify({
              answer,
              contract,
              received: messages.map((m) => m.id),
            }),
          },
        },
      },
    });
    send({ id, result: { stopReason: "end_turn" } });
  }
});
