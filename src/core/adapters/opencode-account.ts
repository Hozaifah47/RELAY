import { z } from "zod";
import { containsSecret } from "../../shared/privacy";
import type { AgentAdapter, AgentEvent } from "./agent";
import { ModelError } from "./model";

// The transport owns the credential and may send only after authorize returns.
// No account transport is registered by the desktop.
export interface OpenCodeSession {
  open(): Promise<string>;
  exchange(
    prompt: string,
    authorize: (request: unknown) => void,
  ): Promise<unknown>;
  close(): void;
}

const result = z.strictObject({
  session: z.string(),
  outcome: z.enum(["succeeded", "failed"]),
  tools: z.number().int().nonnegative(),
  replies: z.array(z.string().max(32768)),
});

export function reviewedOpenCodeTurn(
  transport: OpenCodeSession,
  destination: string,
  model: string,
  recheck: () => void,
): AgentAdapter {
  let state: "new" | "opening" | "ready" | "running" | "closed" = "new";
  let session: string;
  function check() {
    if (state === "closed") throw new ModelError("cancelled");
    recheck();
  }
  function close() {
    if (state === "closed") return;
    state = "closed";
    transport.close();
  }
  return {
    probe: () => ({
      runtime: "OpenCode",
      authentication: "device OAuth",
      capabilities: ["text", "cancel"],
    }),
    async open(resume) {
      if (resume !== undefined || state !== "new")
        throw new ModelError("policy");
      state = "opening";
      try {
        check();
        session = await transport.open();
        check();
        if (!/^ses_[A-Za-z0-9_-]+$/.test(session))
          throw new ModelError("invalid response");
        state = "ready";
        return session;
      } catch (error) {
        close();
        throw error;
      }
    },
    async *runTurn(prompt): AsyncGenerator<AgentEvent> {
      if (state !== "ready") throw new ModelError("policy");
      state = "running";
      let spent = false;
      const expected = z.strictObject({
        session: z.literal(session),
        destination: z.literal(destination),
        model: z.literal(model),
        prompt: z.literal(prompt),
      });
      try {
        check();
        const raw = await transport.exchange(prompt, (request) => {
          check();
          if (spent || !expected.safeParse(request).success) {
            close();
            throw new ModelError("policy");
          }
          spent = true;
        });
        check();
        const parsed = result.safeParse(raw);
        if (!spent || !parsed.success || parsed.data.session !== session)
          throw new ModelError("invalid response");
        const { tools, outcome, replies } = parsed.data;
        if (tools) throw new ModelError("policy");
        if (outcome !== "succeeded") throw new ModelError("interrupted");
        if (replies.length !== 1 || !replies[0].trim())
          throw new ModelError("invalid response");
        if (containsSecret(replies[0]))
          throw new ModelError("sensitive content");
        yield { kind: "message", text: replies[0] };
        check();
        yield { kind: "end", status: "completed" };
      } finally {
        close();
      }
    },
    async interrupt() {
      close();
    },
    respondToApproval() {
      throw new ModelError("policy");
    },
    close,
  };
}
