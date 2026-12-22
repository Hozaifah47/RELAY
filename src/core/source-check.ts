import { join } from "node:path";
import { Worker } from "node:worker_threads";
import {
  outcomes,
  type Outcomes,
  type SourceCheck,
} from "../shared/source-check";

export async function checkBehavior(
  source: string,
  check: SourceCheck,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const failed = (reason: Outcomes[number]) => check.cases.map(() => reason);
  // The desktop bundles a separate worker entry. Node tests use the same
  // TypeScript source directly with the pinned runtime's type stripping.
  const entry = join(
    __dirname,
    process.versions.electron ? "behavior.js" : "behavior.ts",
  );
  const worker = new Worker(entry, {
    workerData: { source, check },
    env: {},
    execArgv: [],
    stdout: true,
    stderr: true,
    resourceLimits: {
      maxOldGenerationSizeMb: 32,
      maxYoungGenerationSizeMb: 8,
      stackSizeMb: 2,
    },
  });
  let timer: ReturnType<typeof setTimeout>;
  const abort = () => void worker.terminate();
  signal.addEventListener("abort", abort, { once: true });
  try {
    const results = await new Promise<Outcomes>((resolve) => {
      timer = setTimeout(() => resolve(failed("time limit")), 2000);
      worker.once("message", (data) => {
        const result = outcomes.safeParse(data);
        resolve(
          result.success && result.data.length === check.cases.length
            ? result.data
            : failed("unavailable"),
        );
      });
      worker.once("error", () => resolve(failed("unavailable")));
      worker.once("exit", () => resolve(failed("unavailable")));
    });
    signal.throwIfAborted();
    return results;
  } finally {
    clearTimeout(timer!);
    signal.removeEventListener("abort", abort);
    await worker.terminate();
  }
}
