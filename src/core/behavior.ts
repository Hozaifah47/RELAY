import { parentPort, workerData } from "node:worker_threads";
import variant from "@jitl/quickjs-singlefile-cjs-release-sync";
import {
  newQuickJSWASMModuleFromVariant,
  Scope,
} from "quickjs-emscripten-core";
import type { Outcomes, SourceCheck } from "../shared/source-check";

// Only QuickJS sees the draft as code. No host functions or module loader
// are installed. Never stringify guest objects, exceptions or return values.
async function run(source: string, check: SourceCheck): Promise<Outcomes> {
  const engine = await newQuickJSWASMModuleFromVariant(variant);
  return check.cases.map(({ name = check.name, args, expected }) => {
    let expired = false;
    try {
      return Scope.withScope((scope): Outcomes[number] => {
        const runtime = scope.manage(engine.newRuntime());
        runtime.setMemoryLimit(8 * 1024 * 1024);
        runtime.setMaxStackSize(256 * 1024);
        const vm = scope.manage(runtime.newContext());
        const deadline = performance.now() + 100;
        runtime.setInterruptHandler(
          () => (expired ||= performance.now() >= deadline),
        );
        function value(item: typeof expected) {
          if (item === null) return vm.null;
          if (typeof item === "boolean") return item ? vm.true : vm.false;
          return scope.manage(
            typeof item === "number" ? vm.newNumber(item) : vm.newString(item),
          );
        }
        const inputs = args.map(value);
        const target = value(expected);
        const module = scope.manage(
          vm.evalCode(source, "draft.mjs", { type: "module" }),
        );
        if (module.error) return expired ? "time limit" : "error";
        const state = vm.getPromiseState(module.value);
        if (state.type !== "fulfilled" || !state.notAPromise) {
          if (state.type === "fulfilled") state.value.dispose();
          if (state.type === "rejected") state.error.dispose();
          return "error";
        }
        const fn = scope.manage(vm.getProp(module.value, name));
        if (vm.typeof(fn) !== "function") return "missing export";
        const call = scope.manage(vm.callFunction(fn, vm.undefined, inputs));
        if (expired || performance.now() >= deadline) return "time limit";
        if (call.error) return "error";
        return vm.eq(call.value, target) ? "passed" : "mismatch";
      });
    } catch {
      return expired ? "time limit" : "error";
    }
  });
}

void run(workerData.source, workerData.check).then((results) =>
  parentPort!.postMessage(results),
);
