import { expect, it, vi } from "vitest";
import {
  reviewedOpenCodeTurn,
  type OpenCodeSession,
} from "../../src/core/adapters/opencode-account";

const request = {
  session: "ses_test",
  model: "chosen",
  destination: "https://example.invalid/v1",
  prompt: "reviewed",
};
const reply = {
  session: request.session,
  outcome: "succeeded",
  tools: 0,
  replies: ["ok"],
};

async function start(exchange: OpenCodeSession["exchange"]) {
  const close = vi.fn();
  const agent = reviewedOpenCodeTurn(
    { open: async () => request.session, exchange, close },
    request.destination,
    request.model,
    () => {},
  );
  await agent.open();
  const turn = agent.runTurn(request.prompt)[Symbol.asyncIterator]();
  return { agent, turn, close };
}

it.each(["destination", "model", "session", "prompt", "extra"])(
  "rejects a changed %s before sending",
  async (field) => {
    const sent = vi.fn();
    const { turn, close } = await start(async (_prompt, authorize) => {
      authorize({ ...request, [field]: "different" });
      sent();
      return reply;
    });
    await expect(turn.next()).rejects.toMatchObject({ kind: "policy" });
    expect(sent).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledOnce();
  },
);

it("consumes approval before transport retries", async () => {
  let sends = 0;
  const { turn, close } = await start(async (_prompt, authorize) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      authorize(request);
      sends++;
    }
    return reply;
  });
  await expect(turn.next()).rejects.toMatchObject({ kind: "policy" });
  expect(sends).toBe(1);
  expect(close).toHaveBeenCalledOnce();
});

it.each([
  [{ session: "ses_other" }, "invalid response"],
  [{ tools: 1 }, "policy"],
  [{ replies: ["ok", "extra"] }, "invalid response"],
  [{ replies: ["  "] }, "invalid response"],
  [{ replies: ["Bearer synthetic-test-token"] }, "sensitive content"],
  [{ unknown: true }, "invalid response"],
] as const)("withholds unexpected replies (%j)", async (change, kind) => {
  const { turn, close } = await start(async (_prompt, authorize) => {
    authorize(request);
    return { ...reply, ...change };
  });
  await expect(turn.next()).rejects.toMatchObject({ kind });
  expect(close).toHaveBeenCalledOnce();
});

it("rejects a success without a delivery check", async () => {
  const { turn } = await start(async () => reply);
  await expect(turn.next()).rejects.toMatchObject({ kind: "invalid response" });
});

it("refuses late completion and closes once on Stop", async () => {
  const { agent, turn, close } = await start(async (_prompt, authorize) => {
    authorize(request);
    return reply;
  });
  const next = turn.next();
  await agent.interrupt();
  agent.close();
  await expect(next).rejects.toMatchObject({ kind: "cancelled" });
  expect(close).toHaveBeenCalledOnce();
});
