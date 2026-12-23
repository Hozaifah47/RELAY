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
    if (scenario === "malformed duplicate")
      configOptions.push({ id: "model", currentValue: "other" });
    if (scenario === "extra policy")
      configOptions.push(option("permissions", "allow"));
    if (scenario === "default effort" || scenario === "duplicate effort")
      configOptions.splice(1, 0, option("effort", "default"));
    if (scenario === "duplicate effort")
      configOptions.push(option("effort", "default"));
    if (scenario === "changed effort")
      configOptions.push(option("effort", "high"));
    const modes =
      scenario === "conflicting mode"
        ? {
            currentModeId: "build",
            availableModes: [{ id: "build", name: "Build" }],
          }
        : undefined;
    const result = { sessionId, configOptions, modes };
    if (scenario === "malformed mode")
      result.modes = { currentModeId: "build" };
    if (scenario === "conflicting model")
      result.models = { currentModelId: "other" };
    send({ id, result });
    update({
      sessionUpdate: "available_commands_update",
      availableCommands: [],
    });
  }
  if (method !== "session/prompt") return;
  if (scenario === "invalid JSON") process.stdout.write("{broken\n");
  if (scenario === "batch") process.stdout.write("[]\n");
  if (scenario === "wrong response") send({ id: "unknown", result: {} });
  if (scenario === "oversize")
    send({
      method: "session/update",
      params: {
        sessionId,
        update: {
          sessionUpdate: "available_commands_update",
          availableCommands: ["x".repeat(1048576)],
        },
      },
    });
  if (scenario === "invalid UTF8")
    process.stdout.write(Buffer.from([34, 255, 34, 10]));
  if (scenario === "fragmented") {
    const frame = Buffer.from(
      JSON.stringify({
        jsonrpc: "2.0",
        method: "session/update",
        params: {
          sessionId,
          update: {
            ...message,
            content: { type: "text", text: "café" },
          },
        },
      }) + "\r\n",
    );
    const split = frame.indexOf(0xc3) + 1;
    process.stdout.write(frame.subarray(0, split));
    setTimeout(() => {
      process.stdout.write(frame.subarray(split));
      send({ id, result: { stopReason: "end_turn" } });
    }, 15);
    return;
  }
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
