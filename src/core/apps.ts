import { spawn } from "node:child_process";
import { realpathSync, statSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Broker } from "./policy";
export function application(path = "/usr/bin/gnome-calculator") {
  if (
    realpathSync(path) !== path ||
    statSync(path).uid !== 0 ||
    statSync(path).mode & 0o022
  )
    throw Error("Unreviewed application.");
  return {
    path,
    revision: createHash("sha256").update(readFileSync(path)).digest("hex"),
    args: [],
  };
}
export function launch(
  broker: Broker,
  target: ReturnType<typeof application>,
  signal: AbortSignal,
) {
  const current = application(target.path);
  if (current.revision !== target.revision) throw Error("Application changed.");
  return broker.execute(
    "launch",
    current,
    signal,
    () =>
      new Promise<number>((resolve, reject) => {
        const child = spawn(current.path, [], {
          shell: false,
          stdio: "ignore",
          env: {
            PATH: "/usr/bin:/bin",
            LANG: "C.UTF-8",
            DISPLAY: process.env.DISPLAY,
            XAUTHORITY: process.env.XAUTHORITY,
            WAYLAND_DISPLAY: process.env.WAYLAND_DISPLAY,
            XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR,
          },
        });
        child.once("error", reject);
        child.once("spawn", () => {
          child.unref();
          resolve(child.pid!);
        });
      }),
  );
}
