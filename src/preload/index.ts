import { contextBridge, ipcRenderer } from "electron";
import { workflowUpdate } from "../shared/workflows";
import {
  commands,
  validate,
  snapshot,
  runtimeBatch,
  graphInvalidation,
} from "../shared/protocol";
contextBridge.exposeInMainWorld("relay", {
  onWorkflows: (
    listener: (update: ReturnType<typeof workflowUpdate.parse>) => void,
  ) => {
    const receive = (_: unknown, raw: unknown) =>
      listener(workflowUpdate.parse(raw));
    ipcRenderer.on("relay:workflows", receive);
    return () => {
      ipcRenderer.removeListener("relay:workflows", receive);
    };
  },
  onGraphInvalidation: (listener: (project: string) => void) => {
    const receive = (_: unknown, payload: unknown) =>
      listener(graphInvalidation.parse(payload).invalidated);
    ipcRenderer.on("relay:graph-invalidated", receive);
    return () => {
      ipcRenderer.removeListener("relay:graph-invalidated", receive);
    };
  },
  ...Object.fromEntries(
    Object.keys(commands).map((op) => [
      op,
      async (args: unknown) => {
        const cmd = validate(op, args);
        return (op === "runtimeBatch" ? runtimeBatch : snapshot).parse(
          await ipcRenderer.invoke("relay:" + op, cmd.args),
        );
      },
    ]),
  ),
});
