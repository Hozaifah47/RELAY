import type { AgentAdapter, AgentRecheck } from "./adapters/agent";
import type { Candidate, Catalog, TaskDraft } from "../shared/delegation";

import type { CliName, Installation } from "../shared/connections";
export interface AgentProvider {
  readonly principals?: string[];
  profileIdentity?(): string | undefined;
  readonly runtime?: {
    name: CliName;
    installation: Installation;
    backing: string;
  };
  readonly initial: Catalog;
  discover(signal: AbortSignal, requiredProfile?: string): Promise<Catalog>;
  create(
    model: Candidate,
    recheck: AgentRecheck,
    mode?: "strict-chat",
    requestId?: string,
  ): AgentAdapter;
}
export function canHandle(
  m: Candidate,
  tokens: number,
  required = ["text"],
  maxCost?: number,
) {
  return (
    m.remaining !== 0 &&
    (!m.context || m.context >= tokens + 1024) &&
    (maxCost === undefined || (m.cost !== undefined && m.cost <= maxCost)) &&
    required.every((c) => m.capabilities.includes(c))
  );
}
export type RouteReason = "preferred" | "fallback" | "role";
export function route(
  pool: Candidate[],
  request: TaskDraft,
  tokens: number,
  required = ["text"],
  maxCost?: number,
  fallbacks: NonNullable<TaskDraft["preferred"]>[] = [],
) {
  const role =
    request.role === "auto"
      ? /\b(debug|implement|architect|code|reason|plan|orchestrat\w*|refactor|diagnos\w*)\b/i.test(
          request.goal,
        ) || tokens > 1500
        ? "reasoning"
        : "light"
      : request.role;
  const wanted = request.preferred;
  const matches = (m: Candidate, ref?: NonNullable<TaskDraft["preferred"]>) =>
    !!ref && ref.provider === m.provider && ref.id === m.id;
  const fallbackIndex = (m: Candidate) =>
    fallbacks.findIndex((f) => matches(m, f));
  const tier = (m: Candidate) =>
    matches(m, wanted) ? 0 : fallbackIndex(m) >= 0 ? 1 : 2;
  const score = (m: Candidate) =>
    (m.role === role ? 20 : 0) +
    (m.remaining ?? 0.5) * 3 -
    Math.min(5, (m.latency ?? 2000) / 1000) -
    Math.min(5, m.cost ?? 1);
  const sorted = pool
    .filter((m) => canHandle(m, tokens, required, maxCost))
    .sort((a, b) => {
      const ta = tier(a),
        tb = tier(b);
      if (ta !== tb) return ta - tb;
      if (ta === 1) return fallbackIndex(a) - fallbackIndex(b);
      return score(b) - score(a);
    });
  const model = sorted[0];
  if (!model)
    throw Error("No eligible model. Refresh providers or reduce context.");
  const hitPreferred = matches(model, wanted);
  const hitFallback = !hitPreferred && fallbackIndex(model) >= 0;
  const reason: RouteReason = hitPreferred
    ? "preferred"
    : hitFallback
      ? "fallback"
      : "role";
  return {
    model,
    role,
    fallback: (!!wanted && !hitPreferred) || hitFallback,
    reason,
    candidates: sorted.length,
    alternatives: sorted.slice(1, 4),
  };
}
