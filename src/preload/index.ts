import { contextBridge, ipcRenderer } from "electron";
import { commands, validate, snapshot } from "../shared/protocol";
contextBridge.exposeInMainWorld(
  "relay",
  Object.fromEntries(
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
);
