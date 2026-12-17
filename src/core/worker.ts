import { watch, type FSWatcher } from "chokidar";
import { basename } from "node:path";
import { request, reply, validate } from "../shared/protocol";
import { Relay } from "./relay";
import { skip } from "./files";

const port = process.parentPort;
const core = new Relay(process.argv[2], process.argv[3]);
let chain = Promise.resolve(),
  watcher: FSWatcher | undefined,
  watched = "",
  timer: NodeJS.Timeout | undefined;
const jobs = new Set<AbortController>();
async function observe() {
  const root = core.active?.root ?? "";
  if (root === watched) return;
  await watcher?.close();
  watched = root;
  if (!root) return;
  watcher = watch(root, {
    ignoreInitial: true,
    followSymlinks: false,
    ignored: (path) => path !== root && skip.test(basename(path)),
  });
  watcher.on("error", () => {
    watched = "";
  });
  watcher.on("all", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      chain = chain
        .then(async () => {
          if (core.active?.root === root)
            await core.sync(core.active, new AbortController().signal);
        })
        .catch(() => {
          core.cache.clear();
        });
    }, 400);
  });
}
port.on("message", ({ data }) => {
  const r = request.parse(data),
    controller = new AbortController();
  if (r.op === "stop" || r.op === "revoke") for (const job of jobs) job.abort();
  jobs.add(controller);
  chain = chain.then(async () => {
    try {
      controller.signal.throwIfAborted();
      const result = await core.handle(
        validate(r.op, r.args),
        r.folder,
        controller.signal,
      );
      await observe();
      port.postMessage(reply.parse({ id: r.id, ok: true, data: result }));
    } catch (e) {
      const message = controller.signal.aborted
        ? "Stopped."
        : e instanceof Error && !("code" in e) && e.name === "Error"
          ? e.message
          : "Operation failed. Check file access and refresh.";
      port.postMessage({ id: r.id, ok: false, message });
    } finally {
      jobs.delete(controller);
    }
  });
});
