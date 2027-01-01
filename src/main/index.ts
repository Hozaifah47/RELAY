import {
  canSend,
  teamPartners,
  planningModels,
  planningPrompt,
  teamLimits,
  manualCli,
  codexBase,
  codexInstructions,
  isActiveWorkspace,
  modelAccessAllowed,
  sourceExtensions,
  type Task,
} from "../shared/delegation";
import { exercises } from "../shared/build";
import { chatModel } from "../shared/conversation";
import { checkLines } from "../shared/source-check";
import {
  app,
  BrowserWindow,
  powerMonitor,
  Notification,
  dialog,
  ipcMain,
  shell,
  utilityProcess,
  session,
  protocol,
} from "electron";
import { join } from "node:path";
import { createRequire } from "node:module";
import { supportedDesktop } from "../shared/companion";
import type { attachPhoenix } from "../../Ember-Terminal-v3/ember-companion/index.cjs";
import {
  allowedRequest,
  rendererFlags,
  rendererURL,
  serveRenderer,
  startURL,
} from "./renderer-policy";
import { operations, validate } from "../shared/protocol";
import { reviewedTools, scripts, type ToolReview } from "../shared/tools";
import { application } from "../core/apps";
import { spaces } from "../shared/gateway";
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
function appRoot() {
  return exercises ? join(__dirname, "../../..") : app.getAppPath();
}
function launch() {
  return utilityProcess.fork(
    join(__dirname, "worker.js"),
    [
      app.getPath("userData"),
      join(app.isPackaged ? process.resourcesPath : appRoot(), "migrations"),
      JSON.stringify(discover() ?? null),
      JSON.stringify(discover(undefined, undefined, "opencode") ?? null),
      homedir(),
    ],
    {
      serviceName: "Relay Core",
      env: {
        LANG: "C.UTF-8",
        PATH: "/usr/bin:/bin",
        ...Object.fromEntries(
          [
            "RELAY_COMPATIBLE_URL",
            "RELAY_COMPATIBLE_KEY",
            "RELAY_CLI_API",
            "RELAY_DISABLE_T3",
            "DISPLAY",
            "XAUTHORITY",
            "WAYLAND_DISPLAY",
            "XDG_RUNTIME_DIR",
          ]
            .filter((k) => process.env[k])
            .map((k) => [k, process.env[k]!]),
        ),
        PLAYWRIGHT_BROWSERS_PATH: app.isPackaged
          ? join(homedir(), ".cache/ms-playwright")
          : join(appRoot(), ".cache/browsers"),
      },
    },
  );
}
// Chromium can still request a dictionary when spellchecking is disabled.
// Route any fallback to a local path outside the renderer asset allowlist.
app.on("session-created", (created) => {
  created.setSpellCheckerDictionaryDownloadURL("relay://app/disabled/");
  created.setSpellCheckerEnabled(false);
});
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
    ...(process.platform === "linux" && {
      titleBarStyle: "hidden" as const,
      titleBarOverlay: {
        color: "#191816",
        symbolColor: "#f2e9d8",
        height: 46,
      },
    }),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      ...rendererFlags,
      session: ui,
    },
  });
  window.removeMenu();
  const location = app.isPackaged
    ? process.resourcesPath
    : join(appRoot(), "Ember-Terminal-v3");
  let ember: ReturnType<typeof attachPhoenix> | undefined,
    configured = false,
    unavailable = false;
  try {
    const runtime: { attachPhoenix: typeof attachPhoenix } = createRequire(
      join(appRoot(), "package.json"),
    )(join(location, "ember-companion", "index.cjs"));
    ember = runtime.attachPhoenix(window, {
      available: supportedDesktop(process.platform, process.env),
      mode: "off",
      onError: () => {
        unavailable = true;
        ember?.dispose();
      },
    });
  } catch {
    unavailable = true;
  }
  supervisor.presence = () => ({
    idleSeconds: powerMonitor.getSystemIdleTime(),
    onBattery: powerMonitor.isOnBatteryPower(),
  });
  supervisor.onActivity = (status) => {
    if (ember?.available) ember.update(status);
  };
  supervisor.onWorkflows = (update) => {
    if (!window.isDestroyed() && window.webContents.getURL() === url)
      window.webContents.send("relay:workflows", update);
  };
  supervisor.notify = async ({ review }) => {
    if (!Notification.isSupported()) return "failed";
    const alert = new Notification({
      title: "Relay",
      body: review
        ? "A routine needs review. Open Routines."
        : "A routine reached your inbox. Open Routines.",
    });
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve("uncertain"), 10000);
      alert.once("show", () => {
        clearTimeout(timer);
        resolve("shown");
      });
      alert.once("failed", () => {
        clearTimeout(timer);
        resolve("failed");
      });
      alert.once("click", () => {
        if (!window.isDestroyed()) {
          window.restore();
          window.show();
        }
      });
      alert.show();
    });
  };
  window.once("closed", () => {
    supervisor.notify = undefined;
    supervisor.onWorkflows = undefined;
    supervisor.onActivity = undefined;
    ember?.dispose();
    for (const op of operations) ipcMain.removeHandler("relay:" + op);
  });
  async function ask(options: Electron.MessageBoxOptions) {
    supervisor.onActivity?.("review");
    try {
      return await dialog.showMessageBox(window, options);
    } finally {
      supervisor.onActivity?.("idle");
    }
  }
  const contents = window.webContents;
  let toolGeneration = 0,
    connecting = false;
  let probeConsent: { key: string; expires: number } | undefined;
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
  for (const op of operations)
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
      if (
        cmd.op === "agentBackend" &&
        (cmd.args.action === "disconnect" || cmd.args.action === "direct")
      ) {
        toolGeneration++;
        supervisor.onAuthorization = undefined;
      }
      if (
        cmd.op === "agentBackend" &&
        (cmd.args.action === "connect" || cmd.args.action === "environments")
      ) {
        const listing = cmd.args.action === "environments";
        if (connecting) throw Error("Sign-in already in progress.");
        connecting = true;
        const revision = toolGeneration;
        try {
          const pending = await supervisor.invoke({
            op: "agentStatus",
            args: {},
          });
          checkCaller();
          if (
            pending.gateway?.localOnly !== false ||
            pending.project !== cmd.args.project
          )
            throw Error("Enable workspace model requests in Agents first.");
          const approval = await ask({
            type: "question",
            message: listing
              ? "Check linked T3 environments?"
              : "Connect RELAY to local T3 Code?",
            detail: listing
              ? "T3 may contact linked machines to check availability. RELAY keeps only the count. No task or project will be sent."
              : "Check the provider catalog. Choose read access in the browser. No task will be sent. RELAY keeps this login in memory until you disconnect or quit.",
            buttons: [
              "Cancel",
              listing ? "Check environments" : "Connect through T3",
            ],
            cancelId: 0,
            defaultId: 0,
          });
          checkCaller();
          if (approval.response !== 1 || revision !== toolGeneration)
            throw Error("Connection cancelled.");
          if (listing)
            return await supervisor.invoke({ ...cmd, grant: "once" });
          supervisor.onAuthorization = (login) => {
            supervisor.onAuthorization = undefined;
            try {
              checkCaller();
            } catch {
              return;
            }
            if (revision === toolGeneration)
              void shell.openExternal(login).catch(() => {});
          };
          return await supervisor.invoke({ ...cmd, grant: "once" });
        } finally {
          supervisor.onAuthorization = undefined;
          connecting = false;
        }
      }
      const pickingSource =
        cmd.op === "agentPreview" &&
        (cmd.args.file === "edit" || cmd.args.file === "inspect");
      if (cmd.op === "runtimeBatch") return supervisor.batch();
      if (
        op.startsWith("policy") ||
        pickingSource ||
        cmd.op === "agentPublish" ||
        reviewedTools.has(op) ||
        [
          "pick",
          "localWorkspace",
          "routineCreate",
          "routineControl",
          "select",
          "revoke",
          "forget",
          "stop",
          "agentDismiss",
          "modelPrivacy",
          "chatProject",
          "chatStart",
          "chatSettings",
          "revokeReview",
          "forgetNode",
          "clearTool",
          "revokeCalculator",
          "browserControl",
        ].includes(op)
      )
        toolGeneration++;
      const reviewGeneration = toolGeneration;
      let grant: "once" | "day" | undefined;
      if (cmd.op === "chatStart") {
        const { model, endpoint, settings, duration = "timed" } = cmd.args;
        const state = await supervisor.invoke({ op: "agentStatus", args: {} });
        const c = state.delegation?.catalogs.find(
          (c) => c.provider === model.provider,
        );
        const chat = state.conversation;
        if (
          !chat?.personalEnabled ||
          chat.reconnecting ||
          (duration === "always" && model.provider !== "Antigravity") ||
          chat.linked ||
          chat.session ||
          !chatModel(c, model.id) ||
          c?.endpoint !== endpoint ||
          JSON.stringify(settings) !== JSON.stringify(chat.settings)
        )
          throw Error("Check the personal chat model again.");
        const deadline = Date.now() + 120000;
        checkCaller();
        const { response } = await ask({
          type: "question",
          message:
            duration === "always"
              ? "Always connect to Antigravity?"
              : "Start continuous personal chat?",
          detail: [
            [model.provider, model.id, endpoint].filter(Boolean).join(" · "),
            duration === "always" &&
              "On startup RELAY will automatically check your dedicated account and model. Each launch starts a fresh conversation with the model. End chat, Stop or changing chat settings turns this off.",
            (duration === "always"
              ? "Until you turn this off"
              : duration === "until-close"
                ? "Until RELAY closes"
                : "For 30 minutes") +
              ", each new personal message you send goes directly to this model without another review. It receives recent replies and topic excerpts from this session only, plus the instructions and preferences below. No previous notes, project files or tools.",
            "The service may retain messages or consume quota. Only use a trusted, unbilled model. End chat stops further sends and cannot recall submitted text.",
            settings.instructions,
            settings.context,
          ]
            .filter(Boolean)
            .join("\n\n"),
          buttons: ["Cancel", "Start chat"],
          defaultId: 0,
          cancelId: 0,
        });
        checkCaller();
        if (
          response !== 1 ||
          reviewGeneration !== toolGeneration ||
          Date.now() >= deadline
        )
          throw Error("Chat approval cancelled or expired.");
        grant = "once";
      }
      if (
        cmd.op === "agentCatalog" ||
        cmd.op === "agentDispatch" ||
        cmd.op === "agentPublish" ||
        cmd.op === "agentRemember"
      ) {
        const state = await supervisor.invoke({ op: "agentStatus", args: {} });
        if (
          !modelAccessAllowed(
            cmd,
            state.conversation,
            state.delegation?.tasks,
            state.gateway?.localOnly === false,
          )
        )
          throw Error("Local only is enabled.");
        if (!state.delegation || state.project !== cmd.args.project)
          throw Error("Workspace changed.");
        let detail: string;
        let automaticFile = false;
        let coordinate = false,
          threaded = false;
        let externalPlan = false;
        let chatRequest = false;
        let editQuestion: string | undefined;
        const deadline = Date.now() + 120000;
        let repeatable = false;
        if (cmd.op === "agentCatalog") {
          const name = cmd.args.provider;
          if (
            !state.delegation.catalogs.some(
              (c) => c.provider === name && c.status !== "absent",
            )
          )
            throw Error("Provider unavailable.");
          const catalog = state.delegation.catalogs.find(
            (c) => c.provider === name,
          );
          const endpoint = catalog?.endpoint;
          repeatable = !manualCli(catalog);
          if (manualCli(catalog) && cmd.args.personal)
            throw Error("This CLI connection is available in Team only.");
          detail =
            catalog?.backend === "t3"
              ? "Refresh provider and model availability through your local T3 connection? No task will be sent."
              : catalog?.cliAccount
                ? `Check models and usage limits with Codex ${catalog.version} and your dedicated ChatGPT login? This contacts OpenAI. No task or project data will be sent.`
                : catalog?.cliApi
                  ? `Read models from ${endpoint} for ${name} ${catalog.version}? RELAY will send the configured API key to this service. No prompt or project data will be sent.`
                  : catalog?.cli
                    ? `Read the local model catalog at ${endpoint} for ${name} ${catalog.version}? No CLI account or task will be sent. Each task needs a separate review.`
                    : endpoint
                      ? "Check the model catalog at " +
                        endpoint +
                        " with its configured credentials? No prompt will be sent."
                      : "Check " +
                        name +
                        " CLI sign-in, models and quota using its configured account. This contacts the provider. No project or task is sent.";
        } else {
          const id = cmd.args.id;
          const t = state.delegation.tasks.find((t) => t.id === id);
          if (!t) throw Error("Task unavailable.");
          if (
            cmd.op === "agentPublish" &&
            cmd.args.git &&
            (!t.edit || !cmd.args.withEdit)
          )
            throw Error("Choose two checked edits.");
          if (cmd.op === "agentPublish" && t.edit) {
            const second = cmd.args.withEdit;
            const undo = t.edit.state === "applied";
            if (second && undo) throw Error("Undo one edit at a time.");
            const describe = (task: Task, digest: string) => {
              const edit = task.edit;
              if (
                task.turn ||
                task.file ||
                task.project !== state.project ||
                !state.root ||
                task.status !== "completed" ||
                !edit?.diff ||
                edit.digest !== digest ||
                edit.state !== (undo ? "applied" : "checked")
              )
                throw Error("Review this edit again.");
              return [
                task.model.provider + " · " + task.model.id,
                JSON.stringify(join(state.root, edit.path)),
                undo
                  ? "Restore the previous contents only if the applied file is unchanged."
                  : edit.check
                    ? "Syntax passed. Local QuickJS results for this draft\n" +
                      checkLines(edit.check, edit.results)
                    : "Syntax passed. No code was executed.",
                "",
                edit.diff,
              ].join("\n");
            };
            detail = describe(t, cmd.args.digest);
            if (second) {
              const other = state.delegation.tasks.find(
                (item) => item.id === second.id,
              );
              if (!other || other.edit?.path === t.edit.path)
                throw Error("Choose two different sources.");
              const git = cmd.args.git;
              const preview = t.edit.gitReview;
              const workspaceActive =
                isActiveWorkspace(t.edit.workspace?.state) ||
                isActiveWorkspace(other.edit?.workspace?.state);
              if (
                git &&
                git !== "prepare" &&
                (!preview ||
                  preview.partner !== second.id ||
                  (git !== "branches" && preview.digest !== git))
              )
                throw Error("Prepare the Git review again.");
              const combined =
                git !== "prepare" && preview?.partner === second.id
                  ? preview.combined
                  : undefined;
              const preparing = git === "branches";
              if (
                (preparing &&
                  (combined || t.edit.workspace || other.edit?.workspace)) ||
                (git === "prepare" &&
                  ((preview?.partner === second.id && preview?.combined) ||
                    workspaceActive))
              )
                throw Error("Workspace review already requested.");
              if (
                git &&
                git !== "prepare" &&
                !preparing &&
                !combined &&
                workspaceActive
              )
                throw Error(
                  "Workspace review is active. Use the reviewed branch merge or file-only apply.",
                );
              editQuestion = preparing
                ? "Create two isolated review branches?"
                : git && combined
                  ? "Merge both reviewed branches locally?"
                  : git === "prepare"
                    ? "Prepare a local Git review?"
                    : git
                      ? "Commit both edits locally?"
                      : "Apply both source edits?";
              detail = [
                preparing
                  ? `Create two task branches from ${preview!.baseCommit} and check out tracked project files in private RELAY worktrees. The combined check uses a third temporary checkout. Cancelling later leaves unmerged work for recovery. No push or model call.`
                  : git && combined
                    ? [
                        `Merge into ${preview!.ownerRef} at ${preview!.baseCommit}. Remove clean integrated task worktrees and branches. No push. Undo restores files individually.`,
                        ...combined.heads.map((h) => h.branch + " · " + h.head),
                        combined.diff,
                      ].join("\n")
                    : git === "prepare"
                      ? "Store both drafts as local Git objects and check the current branch. Files and branch tips stay unchanged. Git objects may remain after cancellation."
                      : git
                        ? `Update ${preview!.ownerRef} from ${preview!.baseCommit} in one local commit. No push. Undo restores files individually and leaves Git history intact.`
                        : "RELAY checks each file separately. An interruption can leave only the first file changed. Undo is per file.",
                "First file\n" + detail,
                "Second file\n" + describe(other, second.digest),
              ].join("\n\n");
            } else {
              editQuestion = undo
                ? "Restore the original file?"
                : "Apply this source edit?";
            }
          } else if (cmd.op === "agentPublish") {
            if (
              cmd.args.withEdit ||
              t.turn ||
              t.project !== state.project ||
              !state.root ||
              t.status !== "completed" ||
              t.file?.mode !== "review" ||
              t.file.state !== "staged" ||
              t.file.digest !== cmd.args.digest
            )
              throw Error("Review the current draft first.");
            detail =
              t.model.provider +
              " · " +
              t.model.id +
              "\nCreate one new file at " +
              JSON.stringify(join(state.root, t.file.name)) +
              "? Existing files are preserved.\n\n" +
              t.output;
          } else if (cmd.op === "agentRemember") {
            if (!t.suggestion || t.saved) throw Error("No pending proposal.");
            detail =
              "Save a local annotation for " +
              t.suggestion.node +
              " until the graph revision changes? Future previews may include it.\n\n" +
              t.suggestion.note;
          } else {
            if (
              t.status !== "preview" ||
              !t.wire ||
              cmd.args.digest !== t.digest ||
              !canSend(
                state.delegation.catalogs.find(
                  (c) => c.provider === t.model.provider,
                ),
                !!t.turn ||
                  (!!t.missionId && t.model.provider === "Antigravity"),
              )
            )
              throw Error("Review the task and isolated profile first.");
            const catalog = state.delegation.catalogs.find(
              (c) => c.provider === t.model.provider,
            );
            chatRequest = !!t.turn;
            const endpoint = catalog?.endpoint;
            const partner = cmd.op === "agentDispatch" && cmd.args.partner;
            const planner = cmd.op === "agentDispatch" && cmd.args.planner;
            if (planner && !partner) throw Error("Review the whole team.");
            if (partner) {
              if (
                state.permissions?.mode !== "Autopilot" ||
                !teamPartners(t, state.delegation.catalogs).some(
                  (m) => m.provider === partner.provider && m.id === partner.id,
                )
              )
                throw Error("Review a local team in Autopilot first.");
              coordinate = true;
              threaded = catalog?.backend === "t3";
              if (threaded && planner)
                throw Error("Use the reviewed T3 pair only.");
              detail = [
                (planner ? "Coder · " : "Lead · ") +
                  t.model.provider +
                  " / " +
                  t.model.id,
                "Reviewer · " + partner.provider + " / " + partner.id,
                threaded
                  ? "T3 scratch threads · Both account instances will receive the reviewed brief, selected context and relevant results. No project mount or tools."
                  : "Local endpoint · " + endpoint,
                cmd.op === "agentDispatch" && cmd.args.scheduling
                  ? `Queue · ${cmd.args.scheduling.manual ? "Review plan before work" : "Automatic"} · ${cmd.args.scheduling.preference} · initial limit ${state.resources?.singleWorker ? 1 : cmd.args.scheduling.limit}. You can pause and reassign queued work within this pair.`
                  : "Automatic queue",
                threaded
                  ? "Allow planning, parallel assignments, combination, review and repairs. Each call starts a new thread. Providers may retain text and use quota. Only proceed with spending disabled."
                  : "Allow these local models to share the brief and results, plan, combine and review. RELAY assigns ready tasks automatically. If a worker is unavailable before replying, RELAY can send one assignment to the other approved local model. Each call starts a fresh session. No CLI login, project mount or agent tools.",
                `Up to ${teamLimits.calls} calls and ${teamLimits.repairs} repairs in ${teamLimits.seconds / 60} minutes. ${threaded ? "" : "Only use a trusted, unbilled local service. It may retain or forward data and receive configured credentials. "}Stop cannot recall text.`,
                t.wire,
              ].join("\n\n");
              if (planner) {
                const head = state.delegation.catalogs.find(
                  (c) => c.provider === planner.provider,
                );
                if (
                  !head ||
                  !planningModels([head]).some((m) => m.id === planner.id)
                )
                  throw Error("Check the planner first.");
                externalPlan = true;
                detail = [
                  "External planner · " + head.provider + " / " + planner.id,
                  head.cliAccount
                    ? "OpenAI · dedicated ChatGPT login · Codex " +
                      head.version +
                      "\n" +
                      codexBase +
                      "\n" +
                      codexInstructions
                    : head.cliApi
                      ? "Configured API key · " + head.endpoint
                      : "Antigravity " +
                        head.version +
                        " · dedicated login · strict text session with tools denied",
                  "Approve one account check and one external planning request. The service may retain data or use quota. Proceed only with billing and paid overages disabled. RELAY cannot cap charges. The resulting plan goes to the local team.",
                  "Only this request goes to the planner",
                  planningPrompt(t.wire),
                  "Local work and review",
                  detail,
                ].join("\n\n");
              }
            } else if (catalog?.backend === "t3") {
              detail = [
                "T3 Code · Supervised · " +
                  t.model.provider +
                  " / " +
                  t.model.id,
                "One fresh scratch thread. The provider may retain the prompt and use paid quota. No RELAY folder is attached. Review any tool requests in T3. Stop cannot recall submitted text.",
                t.wire,
              ].join("\n\n");
            } else
              detail = catalog?.cliAccount
                ? `Send one text task to OpenAI through Codex ${catalog.version} with your dedicated ChatGPT login?
Model · ${t.model.id}

RELAY requires an isolated thread without native tools. The CLI has network access. OpenAI may retain data and count usage. Only proceed with paid overages disabled. Stop cannot recall submitted text.

Instructions
${codexBase}
${codexInstructions}

${t.wire}`
                : catalog?.cliApi
                  ? `Start ${catalog.provider} ${catalog.version} for one task?\nModel · ${t.model.id}\nExternal service · ${endpoint}\n\nRELAY will recheck the catalog and send the text below using the configured API key. The service may retain the text and charge for use. Only proceed with an unbilled service. The isolated CLI sees the text without the key, project files or unrestricted tools. Stop cannot recall a submitted request.\n\n${t.wire}`
                  : catalog?.cli
                    ? `Start ${catalog.provider} ${catalog.version} for one task?\nLocal model · ${t.model.id} at ${endpoint}\n\nThe isolated CLI and the local endpoint receive the prompt below. No project mount, CLI account or unrestricted tools. Only use a trusted, unbilled endpoint. Stop cannot recall a sent prompt.\n\n${t.wire}`
                    : endpoint
                      ? t.model.id +
                        " at " +
                        endpoint +
                        "\nSend this prompt once with the configured credentials? This endpoint can store data and charge for usage. Only use a trusted, unbilled service. No tools.\n\n" +
                        t.wire
                      : t.model.provider +
                        " · " +
                        t.model.id +
                        "\nRecheck quota and send this exact request once with the isolated account. " +
                        ((t.turn || t.missionId) && catalog?.strictChat
                          ? "RELAY requires strict mode for chat. The CLI lists tools, but RELAY denies tool access and never approves tool calls. "
                          : "RELAY will withhold the prompt until the CLI reports zero tools. ") +
                        "The CLI has network access. The provider can retain the request and consume quota. Cost is unknown and Relay cannot enforce a billing cap. Only proceed with a quota-only account. Stop cannot recall submitted text.\n\n" +
                        t.wire;
            if (t.inspection) {
              if (!state.root || t.project !== state.project)
                throw Error("Check the selected project.");
              detail =
                "Share the full contents of " +
                JSON.stringify(join(state.root, t.inspection)) +
                " with OpenCode for inspection only? Nothing goes to Codex until you approve a separate handoff.\n\n" +
                detail;
            }
            if (t.handoff) {
              detail =
                "Send this summary and relative path to Codex? Check the summary for sensitive details. No source file or chat is attached.\n\n" +
                detail;
            }
            if (t.edit) {
              if (!state.root || t.project !== state.project || t.turn)
                throw Error("Check the selected project.");
              detail =
                (coordinate
                  ? "Share with the local workers the full contents of "
                  : "Share the full contents of ") +
                JSON.stringify(join(state.root, t.edit.path)) +
                " for one proposed edit? Applying changes needs a separate review.\n\n" +
                (t.edit.check
                  ? (coordinate
                      ? "Check up to three drafts and recheck the final module locally in QuickJS? The team can learn that a check failed. "
                      : "Also run the returned JavaScript module locally in QuickJS for each case below? ") +
                    "No host files or network. Each case has 8 MiB and 100 ms. These cases stay local. A failed check blocks Apply.\n" +
                    checkLines(t.edit.check) +
                    "\n\n"
                  : "") +
                detail;
            }
            if (t.file) {
              automaticFile = t.file.mode === "automatic";
              if (
                !state.root ||
                t.project !== state.project ||
                t.turn ||
                (automaticFile && state.permissions?.mode !== "Autopilot")
              )
                throw Error("Check the folder and execution mode.");
              const destination = JSON.stringify(join(state.root, t.file.name));
              detail =
                (automaticFile
                  ? "Allow RELAY to create " +
                    destination +
                    " from this reply without another review? Only this new file is authorized."
                  : "Stage a Markdown draft for " +
                    destination +
                    ". Creating it requires a separate review.") +
                (!coordinate && catalog?.cli === "codex"
                  ? " Codex writes and reads a temporary copy in isolation."
                  : "") +
                "\nThe agent has no access to this folder.\n\n" +
                detail;
            }
          }
        }
        checkCaller();
        const key =
          cmd.op === "agentCatalog" &&
          repeatable &&
          state.permissions?.mode === "Autopilot"
            ? JSON.stringify([
                generation,
                reviewGeneration,
                state.project,
                !!cmd.args.personal,
                cmd.args.provider,
              ])
            : undefined;
        if (
          !key ||
          probeConsent?.key !== key ||
          probeConsent.expires <= Date.now()
        ) {
          const { response, checkboxChecked } = await ask({
            ...(key
              ? {
                  checkboxLabel:
                    "Automatically approve repeat account checks here for five minutes",
                  checkboxChecked: false,
                }
              : {}),
            type: "question",
            message: externalPlan
              ? "Send one external plan request and run the local team?"
              : coordinate
                ? threaded
                  ? "Run this T3 team once?"
                  : "Run this local team once?"
                : cmd.op === "agentCatalog"
                  ? cmd.args.personal
                    ? "Check account for personal chat?"
                    : "Check account for workspace tasks?"
                  : cmd.op === "agentRemember"
                    ? "Save this memory note?"
                    : cmd.op === "agentPublish"
                      ? (editQuestion ?? "Create the reviewed file?")
                      : automaticFile
                        ? "Send and create one file automatically?"
                        : chatRequest
                          ? "Send this chat message?"
                          : "Send this agent task?",
            detail,
            buttons: [
              "Cancel",
              automaticFile
                ? "Send and create file"
                : key
                  ? "Allow"
                  : "Allow once",
            ],
            defaultId: 0,
            cancelId: 0,
          });
          if (response !== 1 || reviewGeneration !== toolGeneration)
            throw Error("Permission denied or review cancelled.");
          if (key && checkboxChecked)
            probeConsent = { key, expires: Date.now() + 300000 };
        }
        if (
          reviewGeneration !== toolGeneration ||
          (editQuestion && Date.now() >= deadline)
        )
          throw Error("Review cancelled.");
        grant = "once";
      }
      if (cmd.op === "routineCreate") {
        const t = cmd.args.template;
        const state = await supervisor.invoke({ op: "agentStatus", args: {} });
        if (state.project !== cmd.args.project)
          throw Error("Workspace changed.");
        const deadline = Date.now() + 120000;
        checkCaller();
        const result = await ask({
          message:
            "Allow this routine in " + (state.root || "Local workspace") + "?",
          detail: [
            "Owner · Routines · review expires in two minutes",
            t.title,
            t.action.kind === "team"
              ? "Queue a local team for review each time. No automatic launch.\n" +
                (t.action.setup.plan?.goal ??
                  (exercises ? "OrpheTune lyrics" : "Team")) +
                " · " +
                t.action.setup.route +
                " · " +
                t.action.setup.limit +
                " max active"
              : t.action.kind === "memory"
                ? "Count indexed notes and digests needing attention."
                : "Deliver a reminder to the local inbox.",
            t.start.replace("T", " ") +
              " · " +
              t.zone +
              " · " +
              t.repeat +
              (t.repeat === "once" ? "" : " · up to " + t.limit + " runs"),
            t.missed === "skip"
              ? "Skip missed runs."
              : "Catch up once after missed runs.",
            t.notify
              ? "Show generic desktop notifications."
              : "No desktop notifications.",
          ].join("\n"),
          buttons: ["Cancel", "Allow routine"],
          defaultId: 0,
          cancelId: 0,
        });
        if (
          result.response !== 1 ||
          Date.now() >= deadline ||
          reviewGeneration !== toolGeneration
        )
          throw Error("Routine cancelled or review expired.");
        grant = "once";
      }
      if (cmd.op === "agentCliStart") {
        const state = await supervisor.invoke({ op: "agentStatus", args: {} });
        const runtime = state.cli?.find((s) => s.name === cmd.args.name);
        if (!runtime?.version || state.project !== cmd.args.project)
          throw Error("CLI unavailable. Refresh the workspace.");
        checkCaller();
        const { response } = await ask({
          type: "question",
          message: "Launch " + runtime.name + " " + runtime.version + "?",
          detail:
            "Open a disposable session with a private home and network namespace. No access to your project, accounts or external network. Closing discards the session." +
            (cmd.args.model ? " Model preference " + cmd.args.model : ""),
          buttons: ["Cancel", "Launch once"],
          defaultId: 0,
          cancelId: 0,
        });
        if (response !== 1) throw Error("Permission denied.");
        grant = "once";
      }
      if (cmd.op === "modelSend" || cmd.op === "modelDiscover") {
        const state = await supervisor.invoke({ op: "agentStatus", args: {} });
        if (!state.gateway || state.project !== cmd.args.project)
          throw Error("Workspace changed.");
        let detail: string;
        if (cmd.op === "modelDiscover") {
          if (state.gateway.localOnly) throw Error("Local only is enabled.");
          const cfg = spaces[cmd.args.provider];
          detail =
            "Read public deployment metadata from huggingface.co and " +
            cfg.host +
            ". No prompt, credentials or files. One retry on temporary failure.";
        } else {
          const r = state.gateway.current;
          if (
            !r ||
            r.status !== "preview" ||
            !state.gateway.wire ||
            r.turn !== cmd.args.turn ||
            r.digest !== cmd.args.digest ||
            Date.now() >= r.expires
          )
            throw Error("Review the model request again.");
          detail =
            r.model.id +
            " · " +
            r.model.destination +
            "\n" +
            (r.model.provider === "fixture"
              ? "Local echo only. No network."
              : "Recheck huggingface.co and this Space. Send anonymously once. The host may retain your text. Stop cannot recall it.") +
            "\nReview expires " +
            new Date(r.expires).toLocaleTimeString() +
            "\n\n" +
            state.gateway.wire;
        }
        checkCaller();
        const { response } = await ask({
          type: "question",
          message:
            cmd.op === "modelDiscover"
              ? "Check this public model?"
              : "Send this exact model request?",
          detail,
          buttons: ["Cancel", "Allow once"],
          defaultId: 0,
          cancelId: 0,
        });
        if (response !== 1) throw Error("Permission denied.");
        grant = "once";
      }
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
        const { response } = await ask({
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
        const { response } = await ask({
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
      let review: ToolReview | undefined;
      if (pickingSource) {
        const state = await supervisor.invoke({ op: "agentStatus", args: {} });
        checkCaller();
        if (
          !state.root ||
          !state.project ||
          state.project !== cmd.args.project ||
          state.gateway?.localOnly !== false ||
          state.permissions?.mode === "Observe" ||
          reviewGeneration !== toolGeneration
        )
          throw Error("Check the project, execution mode and gateway.");
        const choice = await dialog.showOpenDialog(window, {
          title: "Choose one project source for local preview",
          defaultPath: state.root,
          buttonLabel: "Preview source",
          filters: [
            {
              name: "JavaScript, TypeScript or JSON",
              extensions: sourceExtensions,
            },
          ],
          properties: ["openFile"],
        });
        if (
          choice.canceled ||
          choice.filePaths.length !== 1 ||
          reviewGeneration !== toolGeneration
        )
          throw Error("Source selection cancelled.");
        review = {
          project: state.project,
          expires: Date.now() + 120000,
          file: choice.filePaths[0],
        };
        grant = "once";
      }
      if (reviewedTools.has(op)) {
        const state = await supervisor.invoke({ op: "toolStatus", args: {} });
        checkCaller();
        if (reviewGeneration !== toolGeneration || !state.permissions)
          throw Error("Review cancelled.");
        if (state.tool?.report?.manual)
          throw Error("Return browser control or clear the snapshot first.");
        review = {
          project: state.permissions.project,
          expires: Date.now() + 120000,
        };
        if (cmd.op === "selectFile") {
          const choice = await dialog.showOpenDialog(window, {
            title: "Read one document or screenshot locally",
            buttonLabel: "Read once",
            filters: [
              {
                name: "Text or screenshot",
                extensions: ["md", "txt", "csv", "png"],
              },
            ],
            properties: ["openFile"],
          });
          if (choice.canceled || choice.filePaths.length !== 1)
            throw Error("No file selected.");
          review.file = choice.filePaths[0];
          grant = "once";
        } else {
          let message: string, detail: string;
          if (cmd.op === "research") {
            message = "Read this page once?";
            detail =
              "One GET to " +
              cmd.args.url +
              "\nOrigin " +
              new URL(cmd.args.url).origin +
              "\nNo cookies, redirects or form submission. Only approve a trusted destination.";
          } else if (cmd.op === "compare") {
            const { a, b, left, right, project } = cmd.args;
            const paths = [a, b].map(
              (id, i) =>
                state.sources.find(
                  (s) => s.id === id && s.revision === [left, right][i],
                )?.path,
            );
            if (!paths.every(Boolean) || project !== state.project || a === b)
              throw Error("Refresh the two selected notes.");
            message = "Register and run compare_lines once?";
            detail =
              "Relay Documents 1.0.0 · in-process MCP\nCompare indexed text from the two notes in " +
              state.root +
              ". No writes or network.\n" +
              paths[0] +
              " · " +
              left +
              "\n" +
              paths[1] +
              " · " +
              right;
          } else if (cmd.op === "runScript" || cmd.op === "grantCalculator") {
            const script = cmd.op === "runScript";
            let target;
            try {
              target = application(script ? "/usr/bin/mawk" : undefined);
            } catch {
              throw Error("Reviewed executable unavailable.");
            }
            review.binary = target.revision;
            message = script
              ? "Run this read-only script?"
              : "Launch GNOME Calculator?";
            if (cmd.op === "runScript") {
              const file = state.tool?.file;
              if (
                file?.revision !== cmd.args.revision ||
                file.text === undefined
              )
                throw Error("Select the document again.");
              detail =
                target.path +
                " · one argument\n" +
                scripts[cmd.args.script] +
                "\nStandard input · " +
                file.name +
                " · " +
                file.bytes +
                " bytes\n" +
                file.revision +
                "\nNo writes or network.";
            } else
              detail =
                target.path +
                " with no arguments. Future launches still require your click.";
            detail += "\nExecutable SHA-256 · " + target.revision;
          } else throw Error("Unknown tool.");
          const { response } = await ask({
            type: "question",
            message,
            detail: "Owner · Tools · review expires in two minutes\n" + detail,
            buttons:
              cmd.op === "grantCalculator"
                ? ["Cancel", "Once", "Allow for 24 hours"]
                : ["Cancel", "Allow once"],
            cancelId: 0,
            defaultId: 0,
          });
          if (
            response !== 1 &&
            !(response === 2 && cmd.op === "grantCalculator")
          )
            throw Error("Permission denied.");
          grant = response === 1 ? "once" : "day";
        }
        if (reviewGeneration !== toolGeneration || review.expires <= Date.now())
          throw Error("Tool review expired or cancelled.");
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
      const result = await supervisor.invoke({ ...cmd, folder, grant, review });
      if (
        ember &&
        result.companion &&
        (!configured || cmd.op === "saveCompanion")
      ) {
        try {
          ember.configure(result.companion);
          configured = true;
        } catch {
          unavailable = true;
          ember.dispose();
        }
      }
      result.companionAvailable = !!ember?.available && !unavailable;
      return result;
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
