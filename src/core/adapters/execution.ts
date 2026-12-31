import type { Capability, ExecutionState } from "../../shared/execution";
import type { AgentProvider } from "../routing";
export type ProviderInfo = ExecutionState["providers"][number];
export type Launch = {
  requestId: string;
  provider: string;
  model: string;
  prompt: string;
};
export type ThreadResult = {
  id: string;
  status: "running" | "waiting" | "completed" | "failed" | "cancelled";
  answer?: string;
};
export interface AgentExecutionBackend {
  readonly id: string;
  getHealth(): ExecutionState;
  supports(capability: Capability): boolean;
  countEnvironments?(signal: AbortSignal): Promise<void>;
  detectInstallation(signal: AbortSignal): Promise<ExecutionState>;
  discoverProviders(signal: AbortSignal): Promise<ProviderInfo[]>;
  discoverModels(provider: string): string[];
  getAuthenticationStatus(provider: string): ProviderInfo["auth"];
  listProjects?(signal: AbortSignal): Promise<string[]>;
  createThread(request: Launch, signal: AbortSignal): Promise<string>;
  readThread(id: string, signal: AbortSignal): Promise<ThreadResult>;
  monitorExecution(
    id: string,
    signal: AbortSignal,
  ): AsyncIterable<ThreadResult>;
  cancelExecution(id: string): Promise<void>;
  collectResults(id: string, signal: AbortSignal): Promise<string>;
  providers(): AgentProvider[];
  dispose(): Promise<void>;
}
