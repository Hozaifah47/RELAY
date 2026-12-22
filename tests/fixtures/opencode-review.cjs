// Disposable ACP peer. Keep sending a plausible answer after each invalid event
// to check that the client cannot accidentally accept it.
const { createInterface } = require("node:readline");
const scenario = process.argv[2];
const sessionId = "ses_review";
const send = (body) =>
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...body }) + "\n");
const update = (value, session = sessionId) =>
  send({
    method: "session/update",
    params: { sessionId: session, update: value },
  });
const option = (id, currentValue) => ({
  id,
  name: id,
  type: "select",
  currentValue,
  options: [{ value: currentValue, name: currentValue }],
});
const message = {
  sessionUpdate: "agent_message_chunk",
  content: { type: "text", text: "Reviewed" },
};
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method } = JSON.parse(line);
  if (method === "initialize")
    send({
      id,
      result: {
        protocolVersion: 1,
        agentInfo: { name: "opencode", version: "2.2.7" },
        agentCapabilities: {},
      },
    });
  if (method === "session/new") {
    const configOptions = [
      option("model", "relay/reviewed"),
      option("mode", "relay"),
    ];
    if (scenario === "duplicate") configOptions.push(option("mode", "build"));
    if (scenario === "second model")
      configOptions.push(option("model", "other"));
    if (scenario === "missing") configOptions.pop();
    const modes =
      scenario === "conflicting mode"
        ? {
            currentModeId: "build",
            availableModes: [{ id: "build", name: "Build" }],
          }
        : undefined;
    send({ id, result: { sessionId, configOptions, modes } });
    update({
      sessionUpdate: "available_commands_update",
      availableCommands: [],
    });
  }
  if (method !== "session/prompt") return;
  if (scenario === "partial") {
    update(message);
    update({ sessionUpdate: "tool_call_update", toolCallId: "id" });
  }
  if (scenario === "mode")
    update({ sessionUpdate: "current_mode_update", currentModeId: "build" });
  if (scenario === "model")
    update({
      sessionUpdate: "config_option_update",
      configOptions: [option("model", "other")],
    });
  if (scenario === "permission")
    send({
      id: 42,
      method: "session/request_permission",
      params: {
        sessionId,
        toolCall: { toolCallId: "id", title: "Read" },
        options: [{ optionId: "once", kind: "allow_once", name: "Allow once" }],
      },
    });
  if (scenario === "terminal")
    send({
      id: 43,
      method: "terminal/create",
      params: { sessionId, command: "example" },
    });
  if (scenario === "other session") update(message, "ses_other");
  if (scenario === "tool")
    update({ sessionUpdate: "tool_call", toolCallId: "id", title: "Read" });
  if (scenario === "image")
    update({
      sessionUpdate: "agent_message_chunk",
      content: { type: "image", data: "AA==", mimeType: "image/png" },
    });
  if (scenario === "invalid") update({ sessionUpdate: "agent_message_chunk" });
  if (scenario === "extension") send({ method: "_custom", params: {} });
  update(message);
  send({ id, result: { stopReason: "end_turn" } });
});
