import { randomUUID as presenceId } from "node:crypto";
import { presenceReply } from "../shared/devices";
import { eligible, localSample } from "./infrastructure/devices";
import { T3CodeBackend } from "./adapters/t3-backend";
import { codexAccounts } from "./adapters/codex-account";
import { cliProviders } from "./adapters/cli-provider";
import { modelAccessAllowed } from "../shared/delegation";
import { exercises } from "../shared/build";
import { watch, type FSWatcher } from "chokidar";
import { companionSettings, defaultCompanion } from "../shared/companion";
import { basename } from "node:path";
import { request, reply, validate } from "../shared/protocol";
import { Relay } from "./relay";
import { skip } from "./files";
import { Session } from "./session";
import { CliSessions } from "./cli";
import { Connections } from "./connections";
import { installation } from "../shared/connections";
import { join } from "node:path";
import { TeamRunner } from "./team";
import { Gateway } from "./gateway";
import { configuredProviders } from "./adapters/compatible";
import { Delegation } from "./delegation";
import { AntigravityProvider } from "./adapters/antigravity";
import { toolCommands, toolEvidence } from "../shared/tools";
import { PersonalTools } from "./personal";
import { WorkflowQueue } from "./workflows";
import { alertReceipt } from "../shared/workflows";

const port = process.parentPort;
function start() {
  let firstSnapshot = true;
  const core = new Relay(process.argv[2], process.argv[3]);
  core.devices.reconcileLocalCalls();
  const saved = core.rows(
    "SELECT value FROM settings WHERE key='companion' AND json_valid(value)",
  )[0]?.value;
  let companion = saved
    ? (companionSettings.safeParse(JSON.parse(String(saved))).data ??
      defaultCompanion)
    : defaultCompanion;
  core.activity = (activity) => port.postMessage({ activity });
  const gateway = new Gateway(core);
  const runtime =
    installation.nullish().parse(JSON.parse(process.argv[4] || "null")) ??
    undefined;
  const installed = {
    codex: runtime,
    opencode:
      installation.nullish().parse(JSON.parse(process.argv[5] ?? "null")) ??
      undefined,
  };
  const cli = new CliSessions(core.authority, installed, core.activity);
  const models = configuredProviders();
  const agents = new Delegation(core, [
    ...(process.argv[6] ? [new AntigravityProvider(process.argv[6])] : []),
    ...models,
    ...cliProviders(installed, models, process.env.RELAY_CLI_API === "1"),
    ...codexAccounts(process.argv[6], runtime),
  ]);
  const backend = new T3CodeBackend(
    process.argv[6],
    (url) => port.postMessage({ t3Authorize: url }),
    undefined,
    undefined,
    core,
  );
  const disabled = process.env.RELAY_DISABLE_T3 === "1";
  if (
    disabled ||
    core.rows("SELECT value FROM settings WHERE key='execution-backend'")[0]
      ?.value === "direct"
  )
    void backend.setPreference("direct");
  const personal = new PersonalTools(core);
  const team = exercises
    ? new TeamRunner(
        core,
        process.argv[2],
        join(process.argv[3], "..", "tests", "fixtures", "acp.cjs"),
      )
    : undefined;
  const fixture = exercises
    ? join(process.argv[3], "..", "tests", "fixtures", "codex.cjs")
    : undefined;
  const session = fixture
    ? new Session(core, process.argv[2], fixture)
    : undefined;
  const connections = {
    installed: new Connections(core, runtime),
    fixture: fixture ? new Connections(core, undefined, fixture) : undefined,
  };
  let chain = Promise.resolve(),
    watcher: FSWatcher | undefined,
    watched = "",
    timer: NodeJS.Timeout | undefined;
  const jobs = new Set<AbortController>();
  const queue = new WorkflowQueue(core, (request) => port.postMessage(request));
  let alarm: NodeJS.Timeout | undefined,
    workflows = queue.view();
  function refreshQueue() {
    workflows = queue.view();
    port.postMessage({ workflows, project: core.active?.id ?? null });
  }
  let probe: { id: string; done: (ok: boolean) => void } | undefined;
  function canRunMemory(cutoff: number) {
    const device = core.devices.local;
    if (!queue.memoryDue(cutoff)) return Promise.resolve(true);
    if (device.state !== "enabled") return Promise.resolve(false);
    if (!device.policy.idleSharing) return Promise.resolve(true);
    if (agents.running || jobs.size) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      const id = presenceId();
      const timer = setTimeout(() => {
        probe = undefined;
        resolve(false);
      }, 1000);
      probe = {
        id,
        done: (ok) => {
          clearTimeout(timer);
          probe = undefined;
          resolve(ok);
        },
      };
      port.postMessage({ presenceRequest: id });
    });
  }
  function arm() {
    clearTimeout(alarm);
    const delay = queue.delay();
    if (delay === null) return;
    alarm = setTimeout(() => {
      chain = chain
        .then(async () => {
          const cutoff = Date.now();
          if (queue.tick(await canRunMemory(cutoff), cutoff)) refreshQueue();
          arm();
        })
        .catch(() => port.postMessage({ fatal: "storage" }));
    }, delay);
  }
  arm();
  const backendJobs = new Set<AbortController>();
  const toolJobs = new Set<AbortController>();
  async function observe() {
    const root = core.active?.root ?? "";
    if (root === watched) return;
    await watcher?.close();
    watched = root;
    if (!root) return;
    watcher = watch(root, {
      ignoreInitial: true,
      followSymlinks: false,
      ignored: (path) =>
        path !== root &&
        ![".ignore", ".gitignore"].includes(basename(path)) &&
        skip.test(basename(path)),
    });
    watcher.on("error", () => {
      watched = "";
      if (core.active?.root === root)
        port.postMessage({ invalidated: core.active.id });
    });
    watcher.on("all", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        chain = chain
          .then(async () => {
            if (core.active?.root !== root) return;
            const project = core.active;
            const versions = () =>
              core
                .rows(
                  "SELECT revision FROM graph_documents WHERE project=? ORDER BY path",
                  project.id,
                )
                .map((r) => r.revision)
                .join();
            const before = versions();
            await core.sync(project, new AbortController().signal);
            if (before !== versions()) {
              agents.clearProject();
              port.postMessage({ invalidated: project.id });
            }
          })
          .catch(() => {
            core.graphs.clear();
            if (core.active?.root === root)
              port.postMessage({ invalidated: core.active.id });
          });
      }, 400);
    });
  }
  port.on("message", ({ data }) => {
    const presence = presenceReply.safeParse(data);
    if (presence.success) {
      if (probe?.id === presence.data.presenceReply) {
        const { idleSeconds, onBattery } = presence.data;
        const device = core.devices.local;
        probe.done(
          eligible(
            device,
            { ...localSample(process.argv[2]), idleSeconds, onBattery },
            {
              project: core.authority.project,
              category: "maintenance",
              memoryMB: 8,
              durationSeconds: 1,
              mode: device.policy.nightChecks ? "overnight" : "idle",
            },
            Date.now(),
          ),
        );
      }
      return;
    }
    const ack = alertReceipt.safeParse(data);
    if (ack.success) {
      chain = chain
        .then(() => {
          queue.receipt(ack.data.receipt, ack.data.outcome);
          refreshQueue();
        })
        .catch(() => port.postMessage({ fatal: "storage" }));
      return;
    }
    const checked = request.safeParse(data);
    if (!checked.success) {
      port.postMessage({ fatal: "protocol" });
      return;
    }
    const r = checked.data,
      controller = new AbortController();
    const cmd = validate(r.op, r.args);
    const disconnectT3 =
      cmd.op === "agentBackend" &&
      cmd.args.project === (core.active?.id ?? null) &&
      (cmd.args.action === "disconnect" || cmd.args.action === "direct");
    if (disconnectT3) {
      for (const pending of backendJobs) pending.abort();
      agents.stopBackend();
    } else if (cmd.op === "agentBackend") backendJobs.add(controller);
    const toolOperation = Object.hasOwn(toolCommands, cmd.op);
    if (cmd.op === "clearTool") for (const job of toolJobs) job.abort();
    const switching = ["revoke", "pick", "select", "localWorkspace"].includes(
      r.op,
    );
    const halt = r.op.startsWith("policy") || r.op === "stop" || switching;
    const resetModel =
      (cmd.op === "modelClear" || cmd.op === "modelPrivacy") &&
      cmd.args.project === (core.active?.id ?? null);
    if (
      halt ||
      (resetModel && !(cmd.op === "modelPrivacy" && cmd.args.personal))
    )
      gateway.clear();
    if (switching) agents.clearProject(true);
    else if (halt) agents.clear();
    else if (resetModel && cmd.op === "modelPrivacy" && cmd.args.localOnly)
      agents.disconnect(!!cmd.args.personal, gateway.state.localOnly);
    else if (
      [
        "forgetNode",
        "revokeReview",
        "grantReview",
        "forget",
        "rebuild",
        "restoreNode",
      ].includes(cmd.op)
    )
      agents.clearProject();
    if (
      cmd.op === "agentDismiss" &&
      cmd.args.project === (core.active?.id ?? null)
    )
      agents.cancel(cmd.args.id);
    if (halt) cli.stop();
    if (cmd.op === "agentCliStop") cli.stop(cmd.args.run);
    if (
      halt ||
      resetModel ||
      [
        "revokeCalculator",
        "agentInterrupt",
        "agentCorrect",
        "teamStop",
        "teamCancel",
        "revokeReview",
        "grantReview",
        "forget",
        "rebuild",
        "restoreNode",
        "forgetNode",
      ].includes(r.op)
    )
      for (const job of jobs) job.abort();
    const stopping =
      halt ||
      ((cmd.op === "teamStop" || cmd.op === "teamCancel") &&
        team?.state?.id === cmd.args.id)
        ? team?.stop(cmd.op === "teamCancel")
        : undefined;
    // Cancellation and revocations must survive a second Stop in the queue.
    const urgent =
      disconnectT3 ||
      halt ||
      resetModel ||
      [
        "revokeCalculator",
        "clearTool",
        "revokeReview",
        "teamStop",
        "teamCancel",
        "agentInterrupt",
        "agentCorrect",
      ].includes(r.op);
    const cancelled = (
      halt
        ? session?.stop()
        : cmd.op === "agentInterrupt"
          ? session?.interrupt(cmd.args.id)
          : undefined
    )?.then(
      () => true,
      () => false,
    );
    if (!urgent) jobs.add(controller);
    if (toolOperation && !urgent) toolJobs.add(controller);
    chain = chain
      .then(async () => {
        try {
          await stopping;
          controller.signal.throwIfAborted();
          if ((await cancelled) === false)
            throw Error("No active turn. Refresh the workspace.");
          const policy = core.authority;
          if (cmd.op === "runtimeBatch") {
            port.postMessage(
              reply.parse({
                id: r.id,
                ok: "batch",
                data: {
                  project: core.active?.id ?? null,
                  agent: session?.state,
                  team: team?.state,
                  gateway: gateway.state,
                  delegation: agents.state,
                  cli: cli.state,
                  permissions: policy.summary(),
                },
              }),
            );
            return;
          }
          const previous = policy.project;
          if (
            halt ||
            (cmd.op === "modelPrivacy" &&
              cmd.args.localOnly &&
              !cmd.args.personal)
          ) {
            await backend.dispose();
            agents.replaceBackend([]);
          }
          if (cmd.op === "agentBackend") {
            if (cmd.args.project !== (core.active?.id ?? null))
              throw Error("Workspace changed.");
            if (disabled) throw Error("T3 disabled by environment.");
            const { action } = cmd.args;
            if (!disconnectT3 && agents.running)
              throw Error(
                "Finish or stop agent work before changing connections.",
              );
            if (action === "connect" || action === "environments") {
              if (gateway.state.localOnly || r.grant !== "once")
                throw Error("Workspace access required.");
              for (const worker of ["owner", "T3"])
                policy.guard("model", "probe", policy.project, worker);
              const timeout = setTimeout(() => controller.abort(), 90000);
              try {
                if (action === "environments")
                  await backend.countEnvironments(controller.signal);
                else await backend.connect(controller.signal);
              } finally {
                clearTimeout(timeout);
              }
            } else if (action === "diagnose")
              await backend.detectInstallation(controller.signal);
            else if (action === "disconnect") await backend.dispose();
            else {
              await backend.setPreference(action);
              core.run(
                "INSERT OR REPLACE INTO settings VALUES('execution-backend',?)",
                action,
              );
            }
            agents.replaceBackend(backend.providers());
          }
          if (
            cmd.op === "agentMission" ||
            cmd.op === "agentForgetMission" ||
            cmd.op === "agentReadMission"
          ) {
            if (cmd.args.project !== (core.active?.id ?? null))
              throw Error("Workspace changed.");
            if (cmd.op === "agentMission")
              agents.missions.create(cmd.args.goal, cmd.args.original);
            else if (cmd.op === "agentReadMission")
              agents.missions.read(cmd.args.id, cmd.args.turn);
            else agents.forgetMission(cmd.args.id);
          }
          if (cmd.op === "chatReconnect") void agents.restoreChat();
          if (cmd.op === "chatStart" && r.grant === "once")
            agents.startChat(cmd.args);
          if (cmd.op === "chatProject") {
            if (cmd.args.project !== core.active?.id)
              throw Error("Workspace changed.");
            agents.changeChat(cmd.args.linked ? cmd.args.project : null);
          }
          if (
            cmd.op === "chatPost" ||
            cmd.op === "chatRetry" ||
            cmd.op === "chatSearch" ||
            cmd.op === "chatSettings"
          ) {
            const chat = agents.chat;
            if (cmd.args.project !== chat.linked)
              throw Error("Chat changed. Review the current conversation.");
            if (cmd.op === "chatSettings") {
              chat.save(cmd.args.settings);
              agents.dismissChatPreviews();
              chat.notice = undefined;
            } else if (cmd.op === "chatSearch") {
              chat.search = cmd.args.query;
              chat.offset = cmd.args.offset ?? 0;
            } else {
              if (
                agents.state.tasks.some((t) => t.turn && t.status === "running")
              )
                throw Error("Interrupt the current reply first.");
              if (chat.checking || (chat.remembered && !chat.session))
                throw Error(
                  "Reconnect Antigravity or turn off automatic connection first.",
                );
              if (cmd.op === "chatRetry") chat.endSession();
              if (cmd.op === "chatRetry" && cmd.args.edit)
                chat.revise(
                  cmd.args.id,
                  cmd.args.edit.question,
                  cmd.args.edit.direction,
                );
              const sessionId =
                cmd.op === "chatPost" ? cmd.args.session : undefined;
              if (sessionId && chat.session?.id !== sessionId) {
                throw Error("Chat ended. Start a new chat before sending.");
              }
              const id =
                cmd.op === "chatPost"
                  ? chat.post(cmd.args.text, sessionId)
                  : cmd.args.id;
              if (chat.linked ? gateway.state.localOnly : !chat.personalEnabled)
                chat.notice =
                  "Saved locally. Connect a model to receive a reply.";
              else
                try {
                  const task = await agents.converse(id, controller.signal);
                  if (sessionId) {
                    if (
                      core.singleWorker &&
                      (gateway.running ||
                        ["running", "stopping"].includes(
                          team?.state?.status ?? "",
                        ) ||
                        [
                          "starting",
                          "running",
                          "waiting",
                          "interrupting",
                        ].includes(session?.state?.status ?? ""))
                    )
                      throw Error(
                        "Worker limit reached. Pause other work first.",
                      );
                    await agents.dispatch(
                      task.id,
                      task.digest,
                      controller.signal,
                      sessionId,
                    );
                    if (task.failure) chat.endSession(true);
                  }
                } catch (e) {
                  controller.signal.throwIfAborted();
                  if (sessionId) {
                    chat.endSession(true);
                    agents.dismissChatPreviews();
                  }
                  chat.notice =
                    e instanceof Error &&
                    /^(No eligible|Review |Context exceeds|Reduce the|Worker limit)/.test(
                      e.message,
                    )
                      ? e.message
                      : sessionId
                        ? "Chat stopped. Your message was saved. Check the model before retrying."
                        : "Check your model and memory permissions before retrying.";
                }
            }
          }
          if (
            cmd.op === "agentCatalog" ||
            cmd.op === "agentQueue" ||
            cmd.op === "agentPreview" ||
            cmd.op === "agentDispatch" ||
            cmd.op === "agentPublish" ||
            cmd.op === "agentRemember"
          ) {
            if (
              !modelAccessAllowed(
                cmd,
                agents.chat,
                agents.state.tasks,
                !gateway.state.localOnly,
              )
            )
              throw Error("Local only is enabled.");
            if (cmd.args.project !== (core.active?.id ?? null))
              throw Error("Workspace changed.");
            if (cmd.op === "agentQueue")
              agents.controlQueue(cmd.args.id, cmd.args.action);
            else if (cmd.op === "agentPreview")
              await agents.preview(
                cmd.args,
                controller.signal,
                undefined,
                r.review,
              );
            else if (r.grant === "once") {
              if (cmd.op === "agentCatalog")
                await agents.discover(
                  cmd.args.provider,
                  controller.signal,
                  cmd.args.personal,
                );
              if (cmd.op === "agentRemember")
                await agents.remember(cmd.args.id, controller.signal);
              if (cmd.op === "agentPublish")
                await agents.publish(
                  cmd.args.id,
                  cmd.args.digest,
                  controller.signal,
                  cmd.args.withEdit,
                  cmd.args.git,
                );
              if (cmd.op === "agentDispatch") {
                if (
                  (!agents.state.tasks.some(
                    (t) => t.id === cmd.args.id && t.turn,
                  ) ||
                    core.singleWorker) &&
                  (gateway.running ||
                    ["running", "stopping"].includes(
                      team?.state?.status ?? "",
                    ) ||
                    ["starting", "running", "waiting", "interrupting"].includes(
                      session?.state?.status ?? "",
                    ))
                )
                  throw Error("Pause other work first.");
                await agents.dispatch(
                  cmd.args.id,
                  cmd.args.digest,
                  controller.signal,
                  undefined,
                  cmd.args.partner,
                  cmd.args.planner,
                  cmd.args.scheduling,
                );
              }
            }
          }
          if (
            agents.running &&
            [
              "teamStart",
              "teamResume",
              "agentStart",
              "agentResume",
              "modelSend",
              "setSingleWorker",
            ].includes(cmd.op)
          )
            throw Error("Stop active provider tasks first.");
          if (halt || cmd.op === "forget") personal.clear();
          controller.signal.throwIfAborted();
          if (cmd.op === "policyWithdraw") {
            policy.withdrawAll(cmd.args.project);
            agents.chat.personalEnabled = false;
            gateway.privacy(true);
          }
          if (cmd.op === "policyMode") policy.setMode(cmd.args.mode);
          if (cmd.op === "policyBlock")
            policy.block(cmd.args.project, cmd.args.tool, cmd.args.principal);
          if (cmd.op === "policyRevoke")
            policy.revoke(cmd.args.project, cmd.args.id);
          const teamBusy =
            team?.state && ["running", "stopping"].includes(team?.state.status);
          if (teamBusy && cmd.op === "setSingleWorker")
            throw Error("Pause the team before changing its worker limit.");
          const agentBusy =
            session?.state &&
            ["starting", "running", "waiting", "interrupting"].includes(
              session?.state.status,
            );
          if (cmd.op === "routineCreate" && r.grant === "once")
            queue.create(cmd.args);
          if (cmd.op === "routineControl") queue.control(cmd.args);
          if (cmd.op === "routineReview") {
            if (
              cmd.args.action === "prepare" &&
              (teamBusy || agentBusy || gateway.running)
            )
              throw Error("Pause active work before preparing a team.");
            queue.review(cmd.args, (setup, id) => {
              if (!team) throw Error("Team exercises unavailable.");
              void team.start(
                setup.mode,
                setup.limit,
                {
                  route: setup.route,
                  limits: setup.limits,
                  plan: setup.plan,
                  hold: true,
                },
                id,
              );
            });
          }
          if (
            cmd.op === "modelPreview" ||
            cmd.op === "modelPrivacy" ||
            cmd.op === "modelDiscover" ||
            cmd.op === "modelSend" ||
            cmd.op === "modelClear"
          ) {
            if (cmd.args.project !== (core.active?.id ?? null))
              throw Error("Workspace changed. Review the request again.");
            if (cmd.op === "modelPrivacy") {
              if (cmd.args.personal)
                agents.chat.personalEnabled = !cmd.args.localOnly;
              else gateway.privacy(cmd.args.localOnly);
            }
            if (cmd.op === "modelClear") gateway.clear();
            if (cmd.op === "modelDiscover" && r.grant === "once")
              await gateway.discover(cmd.args.provider, controller.signal);
            if (cmd.op === "modelPreview")
              await gateway.preview(
                cmd.args.provider,
                cmd.args.prompt,
                controller.signal,
              );
            if (cmd.op === "modelSend" && r.grant === "once") {
              if (agentBusy || teamBusy)
                throw Error("Pause active workers first.");
              void gateway
                .send(cmd.args)
                .catch(() => port.postMessage({ fatal: "storage" }));
            }
          }
          if (
            gateway.running &&
            ["teamStart", "teamResume", "agentStart", "agentResume"].includes(
              cmd.op,
            )
          )
            throw Error("Stop the active model request first.");
          if (
            (teamBusy && cmd.op === "agentStart") ||
            (teamBusy && cmd.op === "agentResume") ||
            (agentBusy && ["teamStart", "teamResume"].includes(cmd.op))
          )
            throw Error("Stop active sessions before switching exercises.");
          if (team) {
            if (cmd.op === "teamStart" || cmd.op === "teamResume")
              policy.guard("team", "exercise");
            if (cmd.op === "teamStart") {
              if (cmd.args.project !== (core.active?.id ?? null))
                throw Error("Workspace changed. Review the team plan again.");
              void team
                .start(cmd.args.mode, cmd.args.limit, cmd.args.options)
                .catch(() => port.postMessage({ fatal: "storage" }));
            }
            if (cmd.op === "teamCancel" && !stopping)
              await team.cancel(cmd.args.id);
            if (cmd.op === "teamPost") team.post(cmd.args.id, cmd.args.message);
            if (cmd.op === "teamCorrect")
              team.correct(cmd.args.id, cmd.args.task, cmd.args.text);
            if (cmd.op === "teamTestOnly") team.testOnly(cmd.args.id);
            if (cmd.op === "teamReview") team.review(cmd.args.id);
            if (cmd.op === "teamOpen") team.select(cmd.args.id);
            if (cmd.op === "teamChange" && r.grant === "once")
              team.change(cmd.args);
            if (cmd.op === "teamResume")
              void team
                .resume(cmd.args.id, cmd.args.owner)
                .catch(() => port.postMessage({ fatal: "storage" }));
          }
          if (cmd.op === "agentCliStart" && r.grant === "once") {
            if (
              cmd.args.project !== (core.active?.id ?? null) ||
              cmd.args.model !==
                (cmd.args.name === "codex"
                  ? connections.installed.state.selected
                  : undefined)
            )
              throw Error(
                "Workspace or model changed. Review the launch again.",
              );
            void cli.start(cmd.args.name, policy.project, cmd.args.model);
          }
          if (cmd.op === "agentProbe") {
            policy.guard("codex", "probe");
            if (cmd.args.target === "installed" && !runtime)
              throw Error("Codex installation unavailable.");
            await connections[cmd.args.target]?.test(controller.signal);
          }
          if (cmd.op === "agentModel")
            connections[cmd.args.target]?.select(cmd.args.model);
          if (session && connections.fixture) {
            if (cmd.op === "agentStart" || cmd.op === "agentSave") {
              if (cmd.args.project !== (core.active?.id ?? null))
                throw Error("Workspace changed. Review the brief again.");
              const { original, goal, model, options } = cmd.args;
              const selected = connections.fixture.state.selected ?? "fixture";
              if ((model ?? "fixture") !== selected)
                throw Error("Model changed. Review the brief again.");
              if (cmd.op === "agentStart")
                session.start(original, goal, selected, options);
              else session.save(original, goal, selected, options);
            }
            if (cmd.op === "agentCorrect")
              await session.correct(
                cmd.args.id,
                cmd.args.goal,
                cmd.args.options,
              );
            if (cmd.op === "agentReconcile")
              session.reconcile(cmd.args.id, cmd.args.closeUnverified);
            if (cmd.op === "agentDecide")
              session.decide(
                cmd.args.id,
                cmd.args.digest,
                cmd.args.allow,
                cmd.args.lifetime,
              );
            if (cmd.op === "agentResume") session.resume(cmd.args.id);
          }
          if (toolOperation)
            await personal.handle(cmd, controller.signal, r.review, r.grant);
          if (cmd.op === "saveCompanion") {
            core.run(
              "INSERT OR REPLACE INTO settings VALUES('companion',?)",
              JSON.stringify(cmd.args),
            );
            companion = cmd.args;
          }
          const result =
            cmd.op === "saveCompanion" ||
            cmd.op.startsWith("chat") ||
            cmd.op.startsWith("agent") ||
            cmd.op.startsWith("model") ||
            cmd.op.startsWith("policy") ||
            cmd.op.startsWith("routine") ||
            cmd.op.startsWith("team") ||
            toolOperation ||
            cmd.op === "toolStatus"
              ? core.view()
              : await core.handle(cmd, r.folder, controller.signal, r.grant);
          if (previous !== policy.project) {
            cli.reset();
            gateway.privacy(true);
            session?.select();
            team?.select();
          }
          if (cmd.op === "configureDevice") queue.resetCapacity();
          if (
            previous !== policy.project ||
            cmd.op.startsWith("routine") ||
            cmd.op === "configureDevice"
          ) {
            workflows = queue.view();
            arm();
          }
          if (firstSnapshot && cmd.op === "snapshot") {
            firstSnapshot = false;
            void agents.restoreChat();
            if (result.layout)
              result.layout = { ...result.layout, view: "Core" };
          }
          result.workflows = workflows;
          result.companion = companion;
          result.execution = disabled
            ? {
                preference: "direct",
                status: "disabled",
                providers: [],
                capabilities: [],
              }
            : backend.getHealth();
          if (
            cmd.op === "plan" ||
            (cmd.op === "decide" && cmd.args.decision !== "reopen")
          ) {
            const state = result.current?.state;
            if (state === "waiting" && result.current?.payload)
              core.activity?.("review");
            else if (state === "verified") core.activity?.("done");
            else if (state === "paused") core.activity?.("paused");
            else if (state === "failed") core.activity?.("failed");
            else if (state === "uncertain" || state === "stale")
              core.activity?.("blocked");
            else if (state === "denied" || state === "cancelled")
              core.activity?.("idle");
          }
          result.agent = session?.state;
          result.versions = session?.versions();
          result.permissions = policy.summary();
          if (
            toolOperation ||
            cmd.op === "toolStatus" ||
            cmd.op === "snapshot" ||
            personal.current?.report?.manual
          )
            result.tool = personal.current;
          result.toolHistory = personal
            .history()
            .map((entry) => toolEvidence.parse(entry));
          if (
            result.permissions.rules.some(
              (rule) => rule.tool === "launch" && rule.kind !== "deny",
            )
          ) {
            result.calculatorAllowed = personal.calculatorAllowed();
          }
          result.team = team?.state;
          result.gateway = gateway.state;
          result.delegation = agents.state;
          if (result.device) {
            result.device.sample = {
              ...result.device.sample,
              tools: Object.keys(installed).filter(
                (key) => installed[key as keyof typeof installed],
              ),
              providers: result.delegation.catalogs
                .filter((c) => c.status === "ready")
                .map((c) => c.provider)
                .slice(0, 128),
            };
          }
          result.conversation = agents.chat.state;
          result.cli = cli.state;
          if (team?.state) result.teamHistory = team.history();
          result.connections = {
            installed: connections.installed.state,
            fixture: connections.fixture?.state,
          };
          result.runtime = runtime
            ? runtime.path + " · " + runtime.version
            : undefined;
          await observe();
          port.postMessage(reply.parse({ id: r.id, ok: true, data: result }));
        } catch (e) {
          if (
            !controller.signal.aborted &&
            !Object.hasOwn(toolCommands, cmd.op)
          )
            core.activity?.("blocked");
          const message = controller.signal.aborted
            ? "Stopped."
            : e instanceof Error && !("code" in e) && e.name === "Error"
              ? e.message
              : "Operation failed. Check file access and refresh.";
          port.postMessage(reply.parse({ id: r.id, ok: false, message }));
        } finally {
          jobs.delete(controller);
          toolJobs.delete(controller);
          backendJobs.delete(controller);
        }
      })
      .catch(() => {
        port.postMessage({ fatal: "protocol" });
      });
  });
}
try {
  start();
} catch {
  port.postMessage({ fatal: "storage" });
}
