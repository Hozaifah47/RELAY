import type { T3Session } from "./t3-mcp.ts";
import type { DispatchBlocker } from "../../shared/execution.ts";

// Check the exact arguments RELAY sends. Only the host adapter can establish
// text-only isolation, regardless of the tools advertised by the server.
export function dispatchBlockers(session?: T3Session): DispatchBlocker[] {
  const blockers: DispatchBlocker[] = [];
  if (session?.textOnly !== true) blockers.push("isolation");
  function accepts(name: string, fields: string[], optional: string[] = []) {
    const schema = session?.tools.get(name);
    const props = schema?.properties;
    return (
      !!props &&
      fields.every(
        (k) =>
          Object.hasOwn(props, k) &&
          !!props[k] &&
          typeof props[k] === "object" &&
          !Array.isArray(props[k]),
      ) &&
      (schema.required === undefined ||
        (Array.isArray(schema.required) &&
          schema.required.every(
            (k) => fields.includes(k) && !optional.includes(k),
          )))
    );
  }
  const mode = session?.tools.get("t3_thread_launch")?.properties
    ?.runtimeMode as { enum?: unknown } | undefined;
  if (
    !accepts("t3_thread_launch", [
      "title",
      "clientRequestId",
      "scratch",
      "message",
      "modelSelection",
      "runtimeMode",
    ]) ||
    !Array.isArray(mode?.enum) ||
    !mode.enum.includes("approval-required")
  )
    blockers.push("launch");
  if (
    !accepts(
      "t3_thread_read",
      ["threadId", "view", "maxCharsPerItem", "limit"],
      ["limit"],
    )
  )
    blockers.push("read");
  if (!accepts("t3_thread_interrupt", ["threadId", "runId"]))
    blockers.push("interrupt");
  if (!accepts("t3_thread_list", ["clientRequestId"])) blockers.push("lookup");
  return blockers;
}
