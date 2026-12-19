import { contextBridge, ipcRenderer } from "electron";
import {
  commands,
  validate,
  snapshot,
  graphInvalidation,
} from "../shared/protocol";
contextBridge.exposeInMainWorld("relay", {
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
        return snapshot.parse(
          await ipcRenderer.invoke("relay:" + op, cmd.args),
        );
      },
    ]),
  ),
});
