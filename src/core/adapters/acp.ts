import type { CliBridge } from "./cli-bridge";
import { exercises } from "../../shared/build";
import * as acp from "@agentclientprotocol/sdk";
import { Readable, Writable } from "node:stream";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { isolatedCli, stopGroup } from "./isolation";
import type { AgentAdapter, AgentEvent } from "./agent";
import { modelName, type Installation } from "../../shared/connections";
import { z } from "zod";
import { Transient } from "../orchestration";
// Check the decoded frame before SDK dispatch. Otherwise a malformed notification
// can be logged and skipped, leaving a later answer eligible for completion.
const reviewedUpdate = z.object({
  sessionId: z.string().min(1),
  update: z.discriminatedUnion("sessionUpdate", [
    z.object({
      sessionUpdate: z.literal("available_commands_update"),
      availableCommands: z.array(z.unknown()),
    }),
    z.object({
      sessionUpdate: z.literal("agent_message_chunk"),
      content: z.object({ type: z.literal("text"), text: z.string() }),
    }),
  ]),
});

export const profiles = { OpenCode: "opencode", Antigravity: "agy" } as const;
export class Acp implements AgentAdapter {
  private connection?: acp.ClientConnection;
  private child?: ChildProcessWithoutNullStreams;
  private session = "";
  private canLoad = false;
  private text = "";
  private negotiated = false;
  private turn: "ready" | "running" | "finished" = "ready";
  constructor(
    public runtime: keyof typeof profiles,
    private cwd: string,
    private fixture: string | Installation,
    private bridge?: CliBridge,
  ) {
    if (!exercises && typeof fixture === "string")
      throw Error("Installation required.");
  }
  probe() {
    return {
      runtime: this.runtime,
      authentication: "unknown",
      capabilities: this.negotiated
        ? ["text", "cancel", ...(this.canLoad ? ["resume"] : [])]
        : [],
    };
  }
  private async connect(onExit?: () => void) {
    if (this.child) throw Error("Session already open.");
    this.canLoad = false;
    this.negotiated = false;
    this.session = "";
    const sandbox =
      typeof this.fixture === "string" || this.bridge
        ? undefined
        : isolatedCli(this.fixture.path, "opencode");
    const processChild = (this.child =
      this.bridge && typeof this.fixture !== "string"
        ? this.bridge.start(this.fixture.path)
        : spawn(
            sandbox?.command ?? process.execPath,
            typeof this.fixture === "string"
              ? [this.fixture, profiles[this.runtime]]
              : sandbox!.args,
            {
              shell: false,
              detached: true,
              stdio: "pipe",
              cwd: this.cwd,
              env: sandbox?.env ?? {
                ELECTRON_RUN_AS_NODE: "1",
                HOME: this.cwd,
                PATH: "/usr/bin:/bin",
              },
            },
          ));
    if (onExit) processChild.once("close", onExit);
    processChild.stderr.resume();
    processChild.on("error", () => this.connection?.close());
    processChild.stdin.on("error", () => this.connection?.close());
    const stream = acp.ndJsonStream(
      Writable.toWeb(processChild.stdin) as WritableStream<Uint8Array>,
      Readable.toWeb(processChild.stdout) as ReadableStream<Uint8Array>,
    );
    if (this.bridge) {
      stream.readable = stream.readable.pipeThrough(
        new TransformStream({
          transform: (frame, controller) => {
            if (
              "method" in frame &&
              ("id" in frame ||
                frame.method !== "session/update" ||
                !reviewedUpdate.safeParse(frame.params).success)
            ) {
              this.close();
              return;
            }
            controller.enqueue(frame);
          },
        }),
      );
    }
    const connection = (this.connection = acp
      .client()
      .onRequest("session/request_permission", () => ({
        outcome: { outcome: "cancelled" as const },
      }))
      .onNotification("session/update", ({ params }) => {
        const update = params.update;
        if (params.sessionId !== this.session) {
          if (this.bridge) this.close();
          return;
        }
        if (
          update.sessionUpdate === "agent_message_chunk" &&
          update.content.type === "text"
        ) {
          if (this.bridge && this.turn !== "running") return this.close();
          this.text += update.content.text;
          if (this.text.length > 8192) this.close();
        }
      })
      .connect(stream));
    const init = await connection.agent
      .request("initialize", {
        protocolVersion: acp.PROTOCOL_VERSION,
        clientCapabilities: {},
      })
      .catch(() => {
        throw new Transient("Handshake interrupted.");
      });
    if (
      init.protocolVersion !== acp.PROTOCOL_VERSION ||
      init.agentInfo?.name.toLowerCase() !== profiles[this.runtime] ||
      (typeof this.fixture !== "string" &&
        init.agentInfo?.version !== this.fixture.version)
    )
      throw Error("Incompatible ACP protocol.");
    return { connection, init };
  }
  async openEmpty(onExit: () => void) {
    if (typeof this.fixture === "string" || this.runtime !== "OpenCode")
      throw Error("Installation required.");
    const { connection } = await this.connect(onExit);
    const response = await connection.agent.request("session/new", {
      cwd: "/tmp/work",
      mcpServers: [],
    });
    const session = z
      .string()
      .regex(/^ses_[A-Za-z0-9]{1,80}$/)
      .parse(response.sessionId);
    const options = response.configOptions ?? [];
    const models = options.filter((c) => c.id === "model");
    const model = modelName.safeParse(models[0]?.currentValue);
    if (this.bridge) {
      const modes = options.filter((c) => c.id === "mode");
      if (
        models.length !== 1 ||
        model.data !== "relay/reviewed" ||
        modes.length !== 1 ||
        modes[0].currentValue !== "relay" ||
        (response.modes && response.modes.currentModeId !== "relay")
      ) {
        this.close();
        throw Error("Unexpected agent settings.");
      }
    }
    return { session, model: model.data };
  }
  async open(resume?: string) {
    if (this.bridge && !resume && this.bridge.name === "opencode") {
      const info = await this.openEmpty(() => this.bridge?.close());
      this.session = info.session;
      return this.session;
    }
    if (typeof this.fixture !== "string")
      throw Error("Installed CLI turns blocked.");
    const { connection, init } = await this.connect();
    this.negotiated = true;
    this.canLoad = !!init.agentCapabilities?.loadSession;
    const config = { cwd: this.cwd, mcpServers: [] };
    if (resume) {
      if (!this.canLoad) throw Error("Resume unsupported.");
      await connection.agent.request("session/load", {
        ...config,
        sessionId: resume,
      });
      this.session = resume;
    } else
      this.session = z
        .object({ sessionId: z.uuid() })
        .parse(await connection.agent.request("session/new", config)).sessionId;
    return this.session;
  }
  async *runTurn(prompt: string): AsyncGenerator<AgentEvent> {
    if (
      (!this.bridge && typeof this.fixture !== "string") ||
      (this.bridge && this.turn !== "ready") ||
      !this.connection ||
      !this.session
    )
      throw Error("No ACP session.");
    if (this.bridge) this.turn = "running";
    this.text = "";
    const result = await this.connection.agent
      .request("session/prompt", {
        sessionId: this.session,
        prompt: [{ type: "text", text: prompt }],
      })
      .catch(() => {
        throw new Transient("Turn interrupted.");
      });
    if (this.bridge) this.turn = "finished";
    if (!this.session || result.stopReason !== "end_turn")
      throw Error("Incomplete response.");
    yield { kind: "message", text: this.text };
    yield { kind: "end", status: "completed" };
  }
  respondToApproval() {
    throw Error("Native agent permissions disabled.");
  }
  async interrupt() {
    if (this.session)
      await this.connection?.agent.notify("session/cancel", {
        sessionId: this.session,
      });
  }
  close() {
    this.session = "";
    this.bridge?.close();
    this.connection?.close();
    stopGroup(this.child);
    this.child = undefined;
  }
}
