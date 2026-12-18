import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  utilityProcess,
  session,
  type UtilityProcess,
} from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { realpathSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
function discover() {
  for (const folder of (process.env.PATH ?? "").split(":")) {
    if (
      !["/usr/local/bin", "/usr/bin", join(homedir(), ".local/bin")].includes(
        folder,
      ) &&
      !folder.startsWith(join(homedir(), ".nvm/versions/node/"))
    )
      continue;
    try {
      const file = realpathSync(join(folder, "codex"));
      if (!file.endsWith("/@openai/codex/bin/codex.js")) continue;
      const pkg = JSON.parse(
        readFileSync(join(file, "../../package.json"), "utf8"),
      );
      if (pkg.name === "@openai/codex" && /^\d+\.\d+\.\d+$/.test(pkg.version))
        return file + " · " + pkg.version + " · installation detected only";
    } catch {
      continue;
    }
  }
  return "";
}
import { commands, reply, validate, type Snapshot } from "../shared/protocol";

let worker: UtilityProcess | undefined;
let window: BrowserWindow;
const pending = new Map<
  string,
  { resolve: (s: Snapshot) => void; reject: (e: Error) => void }
>();
const devURL = !app.isPackaged && process.env.ELECTRON_RENDERER_URL;
const url = devURL
  ? new URL(devURL).href
  : pathToFileURL(join(__dirname, "../renderer/index.html")).href;
if (devURL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(url))
  throw Error("Expected a local development server.");
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => {
  window?.restore();
  window?.focus();
});
function launch() {
  const child = utilityProcess.fork(
    join(__dirname, "worker.js"),
    [
      app.getPath("userData"),
      join(
        app.isPackaged ? process.resourcesPath : app.getAppPath(),
        "migrations",
      ),
      discover(),
    ],
    {
      serviceName: "Relay Core",
      env: {
        LANG: "C.UTF-8",
        PATH: "/usr/bin:/bin",
        ...Object.fromEntries(
          ["DISPLAY", "XAUTHORITY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR"]
            .filter((k) => process.env[k])
            .map((k) => [k, process.env[k]!]),
        ),
        PLAYWRIGHT_BROWSERS_PATH: app.isPackaged
          ? join(homedir(), ".cache/ms-playwright")
          : join(app.getAppPath(), ".cache/browsers"),
      },
    },
  );
  child.on("message", (raw) => {
    const answer = reply.safeParse(raw);
    if (!answer.success) {
      child.kill();
      return;
    }
    const data = answer.data,
      listener = pending.get(data.id);
    if (data.ok) listener?.resolve(data.data);
    else listener?.reject(Error(data.message));
    pending.delete(data.id);
  });
  child.on("exit", () => {
    worker = undefined;
    for (const job of pending.values())
      job.reject(
        Error("Core exited. Refresh to reconcile any interrupted action."),
      );
    pending.clear();
  });
  return child;
}
app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler(
    (_wc, _permission, callback) => callback(false),
  );
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.on("will-download", (e) => e.preventDefault());
  window = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 360,
    minHeight: 500,
    backgroundColor: "#0B0E12",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
    },
  });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  for (const op of Object.keys(commands))
    ipcMain.handle("relay:" + op, async (event, args) => {
      if (
        event.sender !== window.webContents ||
        event.senderFrame !== window.webContents.mainFrame ||
        event.senderFrame.url !== url
      )
        throw Error("Invalid caller.");
      const cmd = validate(op, args);
      let grant: string | undefined;
      if (cmd.op === "research" || cmd.op === "grantCalculator") {
        const web = cmd.op === "research";
        const { response } = await dialog.showMessageBox(window, {
          type: "question",
          message: web
            ? "Read this local test page?"
            : "Launch GNOME Calculator?",
          detail: web
            ? "One HTTP GET to " +
              cmd.args.url +
              " with no credentials. Only approve a trusted test server."
            : "Run /usr/bin/gnome-calculator with no arguments. Future launches still require your click.",
          buttons: web
            ? ["Cancel", "Allow once"]
            : ["Cancel", "Once", "Allow for 24 hours"],
          cancelId: 0,
          defaultId: 0,
        });
        if (!response) throw Error("Permission denied.");
        grant = response === 1 ? "once" : "day";
      }
      let folder: string | undefined;
      if (cmd.op === "pick") {
        const choice = await dialog.showOpenDialog(window, {
          title: "Allow Relay to index Markdown and text notes in this folder",
          buttonLabel: "Allow local indexing",
          properties: ["openDirectory"],
        });
        folder = choice.filePaths[0];
      }
      worker ??= launch();
      const id = randomUUID();
      return new Promise<Snapshot>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker!.postMessage({ id, ...cmd, folder, grant });
      });
    });
  await window.loadURL(url);
});
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => worker?.kill());
