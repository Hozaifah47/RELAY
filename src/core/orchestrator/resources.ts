import { cpus, freemem, loadavg, totalmem } from "node:os";
import {
  defaultResourceBudget,
  resourceBudget,
  type ResourceBudget,
} from "../../shared/orchestrator";

export type ResourceSample = {
  totalMemoryMB: number;
  availableMemoryMB: number;
  cpuCount: number;
  loadPerCore: number;
};

export type ResourceProbe = () => ResourceSample;

export const systemResourceProbe: ResourceProbe = () => {
  const cpuCount = Math.max(1, cpus().length);
  const [oneMin = 0] = loadavg();
  return {
    totalMemoryMB: Math.round(totalmem() / (1024 * 1024)),
    availableMemoryMB: Math.round(freemem() / (1024 * 1024)),
    cpuCount,
    loadPerCore: oneMin / cpuCount,
  };
};

// Conservative defaults tuned for Intel i5-1135G7 / 8 GB RAM / Ubuntu Linux.
export class ResourceGovernor {
  constructor(
    public budget: ResourceBudget = { ...defaultResourceBudget },
    private readonly probe: ResourceProbe = systemResourceProbe,
  ) {
    this.budget = resourceBudget.parse(budget);
  }

  sample(): ResourceSample {
    return this.probe();
  }

  effectiveMaxConcurrency(
    requestedMode?: "max-parallel" | "balanced" | "manual" | "automatic",
    snap = this.sample(),
  ): number {
    if (snap.availableMemoryMB < this.budget.minAvailableMemoryMB) return 1;
    if (snap.loadPerCore > this.budget.maxLoadPerCore) return 1;
    const headroom = snap.availableMemoryMB - this.budget.minAvailableMemoryMB;
    const memCap = Math.max(1, Math.floor(headroom / 512) + 1);
    const modeCap =
      requestedMode === "max-parallel"
        ? this.budget.maxConcurrentTotal
        : Math.min(this.budget.maxConcurrentTotal, 3);
    return Math.max(
      1,
      Math.min(modeCap, memCap, this.budget.maxConcurrentTotal),
    );
  }

  canLaunch(
    opts: {
      activeTotal: number;
      activeLocal: number;
      activeRemote: number;
      isLocal: boolean;
      estimatedMemoryMB: number;
      reservedMemoryMB?: number;
      activeTestRunners?: number;
      testRunner?: boolean;
      activeDevServers?: number;
      devServer?: boolean;
      mode?: "max-parallel" | "balanced" | "manual" | "automatic";
    },
    snap = this.sample(),
  ): boolean {
    const cap = this.effectiveMaxConcurrency(opts.mode, snap);
    if (
      opts.testRunner &&
      (opts.activeTestRunners ?? 0) >= this.budget.maxTestRunners
    )
      return false;
    if (
      opts.devServer &&
      (opts.activeDevServers ?? 0) >= this.budget.maxDevServers
    )
      return false;
    if (opts.activeTotal >= cap) return false;
    if (opts.isLocal && opts.activeLocal >= this.budget.maxConcurrentLocal)
      return false;
    if (!opts.isLocal && opts.activeRemote >= this.budget.maxConcurrentRemote)
      return false;

    return (
      snap.availableMemoryMB -
        (opts.reservedMemoryMB ?? 0) -
        opts.estimatedMemoryMB >=
      this.budget.minAvailableMemoryMB
    );
  }
}
