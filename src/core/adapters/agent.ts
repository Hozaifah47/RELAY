export type AgentRecheck = (stage?: "submit") => void;
export type TeamOutput = {
  schema?: {
    name: "plan" | "review" | "edit";
    schema: Record<string, unknown>;
    strict: true;
  };
};
export type AgentEvent =
  | { kind: "thread" | "waiting"; id: string; runId: string }
  | { kind: "message"; text: string; replace?: boolean }
  | { kind: "usage"; tokens: number }
  | { kind: "approval"; request: string | number; name: string; text: string }
  | { kind: "end"; status: string };
export interface AgentAdapter {
  probe(): { runtime: string; authentication: string; capabilities: string[] };
  open(resume?: string): Promise<string>;
  runTurn(prompt: string, output?: TeamOutput): AsyncIterable<AgentEvent>;
  stageFile?(text: string): Promise<void>;
  respondToApproval(request: string | number, success: boolean): void;
  interrupt(): Promise<void>;
  close(): void;
}
