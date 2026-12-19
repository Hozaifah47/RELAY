import * as acp from "@agentclientprotocol/sdk";
import { Readable, Writable } from "node:stream";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { stopGroup } from "./isolation";
import type { AgentAdapter, AgentEvent } from "./codex";
import { z } from "zod";
import { Transient } from "../orchestration";
export const profiles = { OpenCode: "opencode", Antigravity: "agy" } as const;
export class Acp implements AgentAdapter {
  private connection?: acp.ClientConnection;
  private child?: ChildProcessWithoutNullStreams;
  private session = "";
  private canLoad = false;
  private text = "";
  private negotiated = false;
  constructor(
    public runtime: keyof typeof profiles,
    private cwd: string,
    private fixture: string,
  ) {}
  probe() {
    return {
      runtime: this.runtime,
      authentication: "unknown",
      capabilities: this.negotiated
        ? ["text", "cancel", ...(this.canLoad ? ["resume"] : [])]
        : [],
    };
  }
  async open(resume?: string) {
    if (this.child) throw Error("Session already open.");
    this.canLoad = false;
    this.negotiated = false;
    this.session = "";
    const processChild = (this.child = spawn(
      process.execPath,
      [this.fixture, profiles[this.runtime]],
      {
        shell: false,
        detached: true,
        stdio: "pipe",
        cwd: this.cwd,
        env: {
          ELECTRON_RUN_AS_NODE: "1",
          HOME: this.cwd,
          PATH: "/usr/bin:/bin",
        },
      },
    ));
    processChild.stderr.resume();
    processChild.on("error", () => this.connection?.close());
    processChild.stdin.on("error", () => this.connection?.close());
    const stream = acp.ndJsonStream(
      Writable.toWeb(processChild.stdin) as WritableStream<Uint8Array>,
      Readable.toWeb(processChild.stdout) as ReadableStream<Uint8Array>,
    );
    const connection = (this.connection = acp
      .client()
      .onRequest("session/request_permission", () => ({
        outcome: { outcome: "cancelled" as const },
      }))
      .onNotification("session/update", ({ params }) => {
        const update = params.update;
        if (
          params.sessionId === this.session &&
          update.sessionUpdate === "agent_message_chunk" &&
          update.content.type === "text"
        ) {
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
      init.agentInfo?.name !== profiles[this.runtime]
    )
      throw Error("Incompatible ACP protocol.");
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
    if (!this.connection || !this.session) throw Error("No ACP session.");
    this.text = "";
    const result = await this.connection.agent
      .request("session/prompt", {
        sessionId: this.session,
        prompt: [{ type: "text", text: prompt }],
      })
      .catch(() => {
        throw new Transient("Turn interrupted.");
      });
    if (result.stopReason !== "end_turn") throw Error("Incomplete response.");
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
    this.connection?.close();
    stopGroup(this.child);
    this.child = undefined;
  }
}
