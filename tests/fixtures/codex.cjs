const { createInterface } = require("node:readline");
const input = createInterface({ input: process.stdin });
const send = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const scope = { threadId: "fixture-thread", turnId: "fixture-turn" };
let resumed = false;
function propose(id, name) {
  const message = {
    id,
    method: "item/tool/call",
    params: {
      ...scope,
      tool: "relay_note",
      callId: String(id),
      arguments: { name, text: "Local approval exercise · " + name + "\n" },
    },
  };
  send(message);
  send(message);
}
input.on("line", (line) => {
  const { method, id, params, result } = JSON.parse(line);
  if (method === "initialize") {
    process.stdout.write('{"id":');
    setTimeout(
      () =>
        process.stdout.write(id + ',"result":{"userAgent":"Relay fixture"}}\n'),
      5,
    );
  } else if (method === "thread/start" || method === "thread/resume") {
    resumed = method === "thread/resume";
    send({ id, result: { thread: { id: scope.threadId } } });
  } else if (method === "turn/start") {
    if (!params.input[0].text) process.exit(2);
    send({ id, result: { turn: { id: scope.turnId } } });
    send({
      method: "item/agentMessage/delta",
      params: {
        ...scope,
        itemId: "1",
        delta: resumed
          ? "Recovered from checkpoint."
          : "Requesting two local notes.",
      },
    });
    send({
      method: "thread/tokenUsage/updated",
      params: { ...scope, tokenUsage: { total: { totalTokens: 42 } } },
    });
    if (resumed)
      send({
        method: "turn/completed",
        params: {
          threadId: scope.threadId,
          turn: { id: scope.turnId, status: "completed" },
        },
      });
    else propose(501, "draft.md");
  } else if (method === "turn/interrupt") {
    send({ id, result: {} });
    send({
      method: "turn/completed",
      params: {
        threadId: scope.threadId,
        turn: { id: scope.turnId, status: "interrupted" },
      },
    });
  } else if (result && id === 501) propose(502, "result.md");
  else if (result && id === 502)
    send({
      method: "item/agentMessage/delta",
      params: {
        ...scope,
        itemId: "2",
        delta: " Checkpoint saved. Interrupt to exercise recovery.",
      },
    });
});
