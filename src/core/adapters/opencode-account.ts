import { z } from "zod";
import { containsSecret } from "../../shared/privacy";
import type { AgentAdapter, AgentEvent, AgentRecheck } from "./agent";
import { ModelError } from "./model";

// The transport owns the credential. Send only the body returned by authorize.
// No account transport is registered by the desktop.
export type OpenCodeSession = {
  renew(): Promise<unknown>;
  open(): Promise<{ session: string; presented: unknown }>;
  exchange(
    prompt: string,
    authorize: (request: unknown) => string,
  ): Promise<unknown>;
  close(): void;
};

// Evidence belongs to one locked renewal. Only a trusted service observer
// may supply it. Never accept a CLI status code or a model's assertion.
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);
const renewal = z.strictObject({
  issued: fingerprint,
  observed: fingerprint,
  expiresAt: z.int().positive(),
});

export function verifyOpenCodeRenewal(evidence: unknown) {
  const report = renewal.safeParse(evidence);
  if (!report.success || report.data.issued !== report.data.observed)
    throw new ModelError("credentials");
  const { issued, expiresAt } = report.data;
  const deadline = performance.now() + (expiresAt - Date.now());
  let blocked = false;
  function check(presented: unknown) {
    if (
      blocked ||
      presented !== issued ||
      Date.now() >= expiresAt ||
      performance.now() >= deadline
    ) {
      blocked = true;
      throw new ModelError("credentials");
    }
  }
  check(issued);
  return check;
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
  recheck: AgentRecheck,
): AgentAdapter {
  let state: "new" | "opening" | "ready" | "running" | "closed" = "new";
  let session: string;
  let checkRenewal: () => void;
  function check(stage?: "submit") {
    if (state === "closed") throw new ModelError("cancelled");
    recheck(stage);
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
        if (typeof transport.renew !== "function")
          throw new ModelError("credentials");
        const verify = verifyOpenCodeRenewal(await transport.renew());
        check();
        const task = await transport.open();
        session = task.session;
        const presented = task.presented;
        checkRenewal = () => verify(presented);
        checkRenewal();
        check();
        if (
          typeof session !== "string" ||
          !/^ses_[A-Za-z0-9_-]+$/.test(session)
        )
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
        checkRenewal();
        const raw = await transport.exchange(prompt, (request) => {
          try {
            checkRenewal();
            if (spent || !expected.safeParse(request).success)
              throw new ModelError("policy");
            check("submit");
            checkRenewal();
          } catch (error) {
            close();
            throw error;
          }
          spent = true;
          return JSON.stringify({
            model,
            stream: true,
            max_tokens: 1024,
            messages: [{ role: "user", content: prompt }],
          });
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
