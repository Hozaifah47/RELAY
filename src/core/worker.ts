import { watch, type FSWatcher } from "chokidar";
import { basename } from "node:path";
import { request, reply, validate } from "../shared/protocol";
import { Relay } from "./relay";
import { skip } from "./files";
import { Session } from "./session";
import { Connections } from "./connections";
import { installation } from "../shared/connections";
import { join } from "node:path";
import { TeamRunner } from "./team";
import { toolCommands } from "../shared/tools";
import { Research } from "./research";
import { Broker } from "./policy";
import { application, launch } from "./apps";
import type { Snapshot } from "../shared/protocol";

const port = process.parentPort;
function start() {
  const core = new Relay(process.argv[2], process.argv[3]);
  const browser = new Research(),
    broker = new Broker(core);
  const team = new TeamRunner(
    core,
    process.argv[2],
    join(process.argv[3], "..", "tests", "fixtures", "acp.cjs"),
  );
  const fixture = join(process.argv[3], "..", "tests", "fixtures", "codex.cjs");
  const session = new Session(core, process.argv[2], fixture);
  const runtime =
    installation.nullish().parse(JSON.parse(process.argv[4] || "null")) ??
    undefined;
  const connections = {
    installed: new Connections(core, runtime),
    fixture: new Connections(core, undefined, fixture),
  };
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
            if (before !== versions())
              port.postMessage({ invalidated: project.id });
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
    const checked = request.safeParse(data);
    if (!checked.success) {
      port.postMessage({ fatal: "protocol" });
      return;
    }
    const r = checked.data,
      controller = new AbortController();
    const cmd = validate(r.op, r.args);
    const halt =
      r.op.startsWith("policy") ||
      ["stop", "revoke", "pick", "select"].includes(r.op);
    if (
      halt ||
      [
        "revokeCalculator",
        "agentInterrupt",
        "agentCorrect",
        "teamStop",
        "teamCancel",
        "revokeReview",
        "forgetNode",
      ].includes(r.op)
    )
      for (const job of jobs) job.abort();
    const stopping =
      halt ||
      ((cmd.op === "teamStop" || cmd.op === "teamCancel") &&
        team.state?.id === cmd.args.id)
        ? team.stop(cmd.op === "teamCancel")
        : undefined;
    // Cancellation and revocations must survive a second Stop in the queue.
    const urgent =
      halt ||
      [
        "revokeCalculator",
        "revokeReview",
        "teamStop",
        "teamCancel",
        "agentInterrupt",
        "agentCorrect",
      ].includes(r.op);
    const cancelled = (
      halt
        ? session.stop()
        : cmd.op === "agentInterrupt"
          ? session.interrupt(cmd.args.id)
          : undefined
    )?.then(
      () => true,
      () => false,
    );
    if (!urgent) jobs.add(controller);
    chain = chain
      .then(async () => {
        try {
          await stopping;
          controller.signal.throwIfAborted();
          if ((await cancelled) === false)
            throw Error("No active turn. Refresh the workspace.");
          const policy = core.authority;
          const previous = policy.project;
          controller.signal.throwIfAborted();
          if (cmd.op === "policyMode") policy.setMode(cmd.args.mode);
          if (cmd.op === "policyBlock")
            policy.block(cmd.args.project, cmd.args.tool);
          if (cmd.op === "policyRevoke")
            policy.revoke(cmd.args.project, cmd.args.id);
          const teamBusy =
            team.state && ["running", "stopping"].includes(team.state.status);
          const agentBusy =
            session.state &&
            ["starting", "running", "waiting", "interrupting"].includes(
              session.state.status,
            );
          if (
            (teamBusy && cmd.op === "agentStart") ||
            (teamBusy && cmd.op === "agentResume") ||
            (agentBusy && ["teamStart", "teamResume"].includes(cmd.op))
          )
            throw Error("Stop active sessions before switching exercises.");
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
          if (cmd.op === "agentProbe") {
            policy.guard("codex", "probe");
            if (cmd.args.target === "installed" && !runtime)
              throw Error("Codex installation unavailable.");
            await connections[cmd.args.target].test(controller.signal);
          }
          if (cmd.op === "agentModel")
            connections[cmd.args.target].select(cmd.args.model);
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
            await session.correct(cmd.args.id, cmd.args.goal, cmd.args.options);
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
          let tool: Snapshot["tool"];
          if (cmd.op === "research") {
            if (r.grant !== "once") throw Error("Explicit approval required.");
            broker.remember("research", cmd.args, Date.now() + 10000);
            try {
              tool = {
                report: await broker.execute(
                  "research",
                  cmd.args,
                  controller.signal,
                  () => browser.extract(cmd.args.url, controller.signal),
                ),
              };
            } finally {
              broker.revoke("research");
            }
          }
          if (cmd.op === "denyForm")
            tool = { message: browser.deny(cmd.args.revision) };
          if (cmd.op === "compare") {
            const { compare } = await import("./compare");
            tool = {
              comparison: await compare(core, cmd.args, controller.signal),
            };
          }
          if (cmd.op === "launchCalculator" || cmd.op === "grantCalculator") {
            const target = application();
            if (cmd.op === "grantCalculator" && r.grant)
              broker.remember(
                "launch",
                target,
                Date.now() + (r.grant === "day" ? 86400000 : 10000),
                r.grant === "once",
              );
            try {
              const pid = await launch(broker, target, controller.signal);
              tool = {
                message:
                  "Calculator process started · PID " +
                  pid +
                  ". Window unverified.",
              };
            } finally {
              if (r.grant === "once") broker.revoke("launch");
            }
          }
          if (cmd.op === "revokeCalculator") {
            broker.revoke("launch");
            tool = { message: "Saved app permission removed." };
          }
          const result =
            cmd.op.startsWith("agent") ||
            cmd.op.startsWith("policy") ||
            cmd.op.startsWith("team") ||
            Object.hasOwn(toolCommands, cmd.op)
              ? core.view()
              : await core.handle(cmd, r.folder, controller.signal, r.grant);
          if (previous !== policy.project) {
            session.select();
            team.select();
          }
          result.agent = session.state;
          result.versions = session.versions();
          result.permissions = policy.summary();
          result.tool = tool;
          if (
            result.permissions.rules.some(
              (rule) => rule.tool === "launch" && rule.kind !== "deny",
            )
          ) {
            try {
              result.calculatorAllowed = broker.permits(
                "launch",
                application(),
              );
            } catch {
              broker.revoke("launch");
            }
          }
          result.team = team.state;
          if (team.state) result.teamHistory = team.history();
          result.connections = {
            installed: connections.installed.state,
            fixture: connections.fixture.state,
          };
          result.runtime = runtime
            ? runtime.path + " · " + runtime.version
            : undefined;
          await observe();
          port.postMessage(reply.parse({ id: r.id, ok: true, data: result }));
        } catch (e) {
          const message = controller.signal.aborted
            ? "Stopped."
            : e instanceof Error && !("code" in e) && e.name === "Error"
              ? e.message
              : "Operation failed. Check file access and refresh.";
          port.postMessage(reply.parse({ id: r.id, ok: false, message }));
        } finally {
          jobs.delete(controller);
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
