import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  utilityProcess,
  session,
  protocol,
} from "electron";
import { join } from "node:path";
import {
  allowedRequest,
  rendererFlags,
  rendererURL,
  serveRenderer,
  startURL,
} from "./renderer-policy";
import { commands, validate } from "../shared/protocol";
import { CoreSupervisor } from "./supervisor";
import { discover } from "./discovery";
import { homedir } from "node:os";
const supervisor = new CoreSupervisor(
  launch,
  undefined,
  undefined,
  (invalidated) => {
    if (window && !window.isDestroyed() && window.webContents.getURL() === url)
      window.webContents.send("relay:graph-invalidated", { invalidated });
  },
);
let window: BrowserWindow;
const url = rendererURL(app.isPackaged, process.env.ELECTRON_RENDERER_URL);
protocol.registerSchemesAsPrivileged([
  { scheme: "relay", privileges: { standard: true, secure: true } },
]);
app.on("second-instance", () => {
  window?.restore();
  window?.focus();
});
function launch() {
  return utilityProcess.fork(
    join(__dirname, "worker.js"),
    [
      app.getPath("userData"),
      join(
        app.isPackaged ? process.resourcesPath : app.getAppPath(),
        "migrations",
      ),
      JSON.stringify(discover() ?? null),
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
}
async function openWindow() {
  const ui = session.fromPartition("relay-ui", { cache: false });
  if (url === startURL)
    ui.protocol.handle("relay", serveRenderer(join(__dirname, "../renderer")));
  ui.webRequest.onBeforeRequest((details, callback) =>
    callback({ cancel: !allowedRequest(url, details.url) }),
  );
  ui.setPermissionRequestHandler((_wc, _permission, callback) =>
    callback(false),
  );
  ui.setPermissionCheckHandler(() => false);
  ui.setDisplayMediaRequestHandler((_request, callback) => callback(null));
  ui.on("will-download", (e) => e.preventDefault());
  window = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 360,
    minHeight: 500,
    backgroundColor: "#191816",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      ...rendererFlags,
      session: ui,
    },
  });
  window.removeMenu();
  const contents = window.webContents;
  let navigation = 0;
  contents.on("did-start-navigation", () => {
    navigation++;
  });
  contents.on("will-attach-webview", (e) => e.preventDefault());
  contents.on("will-frame-navigate", (e) => e.preventDefault());
  contents.on("will-redirect", (e) => e.preventDefault());
  contents.on("render-process-gone", () => supervisor.reset());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  for (const op of Object.keys(commands))
    ipcMain.handle("relay:" + op, async (event, args) => {
      const generation = navigation,
        frame = event.senderFrame;
      function checkCaller() {
        if (
          contents.isDestroyed() ||
          event.sender !== contents ||
          !frame ||
          frame !== contents.mainFrame ||
          frame.url !== url ||
          generation !== navigation
        )
          throw Error("Invalid caller.");
      }
      checkCaller();
      const cmd = validate(op, args);
      let grant: "once" | "day" | undefined;
      if (cmd.op === "teamChange") {
        const { id, file, review, action } = cmd.args;
        const { team } = await supervisor.invoke({
          op: "teamStatus",
          args: {},
        });
        if (
          !team?.target ||
          team.id !== id ||
          team.review !== review ||
          !team.expires ||
          Date.now() >= team.expires ||
          !Object.hasOwn(team.patches, file)
        )
          throw Error("Refresh the file review.");
        checkCaller();
        const apply = action === "apply";
        const { response } = await dialog.showMessageBox(window, {
          type: "question",
          message: apply
            ? "Create " + file + "?"
            : "Remove the unchanged Relay file " + file + "?",
          detail:
            "Local team · " +
            JSON.stringify(join(team.target, file)) +
            "\nOnce, until " +
            new Date(team.expires).toLocaleTimeString() +
            " · No network\n\n" +
            team.patches[file],
          buttons: ["Cancel", apply ? "Create file" : "Roll back"],
          cancelId: 0,
          defaultId: 0,
        });
        if (response !== 1) throw Error("Permission denied.");
        grant = "once";
      }
      if (cmd.op === "grantReview") {
        const current = await supervisor.invoke({ op: "snapshot", args: {} });
        const doc = current.graphs?.find(
          (d) =>
            d.documentId === cmd.args.documentId &&
            d.revision === cmd.args.revision,
        );
        if (!doc || current.notice)
          throw Error("Refresh the document before requesting access.");
        checkCaller();
        const { response } = await dialog.showMessageBox(window, {
          type: "question",
          message: "Allow local reviewer access?",
          detail:
            "Show reviewer content from " +
            JSON.stringify(doc.path) +
            " in " +
            JSON.stringify(current.root) +
            ". This clears previous turns and expires on a role change, document update, project switch or restart.",
          buttons: ["Cancel", "Allow reviewer"],
          cancelId: 0,
          defaultId: 0,
        });
        if (response !== 1) throw Error("Permission denied.");
        grant = "once";
      }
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
          title:
            "Allow Relay to index Markdown, text and ObjectGraph files in this folder",
          buttonLabel: "Allow local indexing",
          properties: ["openDirectory"],
        });
        if (!choice.canceled) folder = choice.filePaths[0];
      }
      checkCaller();
      return supervisor.invoke({ ...cmd, folder, grant });
    });
  await window.loadURL(url);
}
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(openWindow)
    .catch(() => {
      dialog.showErrorBox(
        "Relay could not start",
        "Check the local installation and profile permissions.",
      );
      app.quit();
    });
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => supervisor.shutdown());
