import { expect, it, vi } from "vitest";
import {
  reviewedOpenCodeTurn,
  type OpenCodeSession,
  verifyOpenCodeRenewal,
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

it("refuses a transport that has no way to prove renewal", async () => {
  const open = vi.fn(async () => request.session);
  const close = vi.fn();
  const agent = reviewedOpenCodeTurn(
    { open, exchange: vi.fn(), close } as unknown as OpenCodeSession,
    request.destination,
    request.model,
    () => {},
  );
  await expect(agent.open()).rejects.toMatchObject({ kind: "credentials" });
  expect(open).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
});

it("requires independent evidence of renewal and matching task credentials", () => {
  const issued = "a".repeat(64);
  const other = "b".repeat(64);
  const valid = { issued, observed: issued, expiresAt: Date.now() + 60000 };
  for (const bad of [
    undefined,
    { status: 0 },
    { ...valid, observed: other },
    { ...valid, observed: undefined },
    { ...valid, expiresAt: Date.now() },
    { ...valid, token: "unexpected" },
  ]) {
    expect(() => verifyOpenCodeRenewal(bad)).toThrow(/credentials/);
  }
  const check = verifyOpenCodeRenewal(valid);
  check(issued);
  expect(() => check(other)).toThrow(/credentials/);
  expect(() => check(issued)).toThrow(/credentials/);
});

it("rechecks expiry after waiting for approval even if the clock moves back", () => {
  vi.useFakeTimers();
  try {
    const issued = "c".repeat(64);
    const check = verifyOpenCodeRenewal({
      issued,
      observed: issued,
      expiresAt: Date.now() + 5000,
    });
    check(issued);
    vi.advanceTimersByTime(5001);
    vi.setSystemTime(Date.now() - 10000);
    expect(() => check(issued)).toThrow(/credentials/);
  } finally {
    vi.useRealTimers();
  }
});

it("builds a single user message from the review", async () => {
  const { turn } = await start(async (_prompt, authorize) => {
    expect(JSON.parse(authorize(request))).toEqual({
      model: request.model,
      stream: true,
      max_tokens: 1024,
      messages: [{ role: "user", content: request.prompt }],
    });
    return reply;
  });
  expect((await turn.next()).value).toEqual({ kind: "message", text: "ok" });
  await turn.next();
});

it("does not open a task when stopped during renewal", async () => {
  const issued = "d".repeat(64);
  const open = vi.fn(async () => ({
    session: request.session,
    presented: issued,
  }));
  const close = vi.fn();
  const agent = reviewedOpenCodeTurn(
    {
      async renew() {
        return { issued, observed: issued, expiresAt: Date.now() + 60000 };
      },
      open,
      exchange: vi.fn(),
      close,
    },
    request.destination,
    request.model,
    () => {},
  );
  const opening = agent.open();
  await agent.interrupt();
  await expect(opening).rejects.toMatchObject({ kind: "cancelled" });
  expect(open).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
});

it.each(["prompt", "delivery", "receipt"])(
  "checks renewal through %s",
  async (stage) => {
    vi.useFakeTimers();
    try {
      const issued = "e".repeat(64);
      const send = vi.fn();
      const exchange = vi.fn<OpenCodeSession["exchange"]>(
        async (_prompt, authorize) => {
          if (stage === "delivery") vi.advanceTimersByTime(1001);
          send(authorize(request));
          return reply;
        },
      );
      const agent = reviewedOpenCodeTurn(
        {
          async renew() {
            return { issued, observed: issued, expiresAt: Date.now() + 1000 };
          },
          async open() {
            return { session: request.session, presented: issued };
          },
          exchange,
          close: vi.fn(),
        },
        request.destination,
        request.model,
        (step) => {
          if (step === "submit" && stage === "receipt")
            vi.advanceTimersByTime(1001);
        },
      );
      await agent.open();
      if (stage === "prompt") vi.advanceTimersByTime(1001);
      const turn = agent.runTurn(request.prompt)[Symbol.asyncIterator]();
      await expect(turn.next()).rejects.toMatchObject({
        kind: "credentials",
      });
      expect(exchange).toHaveBeenCalledTimes(stage === "prompt" ? 0 : 1);
      expect(send).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  },
);

async function start(
  exchange: OpenCodeSession["exchange"],
  recheck: () => void = () => {},
) {
  const issued = "f".repeat(64);
  const close = vi.fn();
  const agent = reviewedOpenCodeTurn(
    {
      renew: async () => ({
        issued,
        observed: issued,
        expiresAt: Date.now() + 60000,
      }),
      open: async () => ({ session: request.session, presented: issued }),
      exchange,
      close,
    },
    request.destination,
    request.model,
    recheck,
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

it("closes a revoked turn even if the transport catches denial and retries", async () => {
  let revoked = false;
  const send = vi.fn();
  const { turn, close } = await start(
    async (_prompt, authorize) => {
      revoked = true;
      expect(() => authorize(request)).toThrow("revoked");
      revoked = false;
      send(authorize(request));
      return reply;
    },
    () => {
      if (revoked) throw Error("revoked");
    },
  );
  await expect(turn.next()).rejects.toMatchObject({ kind: "cancelled" });
  expect(send).not.toHaveBeenCalled();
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
