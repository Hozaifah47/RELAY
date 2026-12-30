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
export function route(
  pool: Candidate[],
  request: TaskDraft,
  tokens: number,
  required = ["text"],
  maxCost?: number,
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
  const matches = (m: Candidate) =>
    wanted?.provider === m.provider && wanted.id === m.id;
  const score = (m: Candidate) =>
    (matches(m) ? 100 : 0) +
    (m.role === role ? 20 : 0) +
    (m.remaining ?? 0.5) * 3 -
    Math.min(5, (m.latency ?? 2000) / 1000) -
    Math.min(5, m.cost ?? 1);
  const sorted = pool
    .filter((m) => canHandle(m, tokens, required, maxCost))
    .sort((a, b) => score(b) - score(a));
  const model = sorted[0];
  if (!model)
    throw Error("No eligible model. Refresh providers or reduce context.");
  return { model, role, fallback: !!wanted && !matches(model) };
}
