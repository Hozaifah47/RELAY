import { codexBase, codexInstructions } from "../../shared/delegation";
import type { CliBridge } from "./cli-bridge";
import { exercises } from "../../shared/build";
import type { AgentAdapter, AgentEvent, AgentRecheck } from "./agent";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { z } from "zod";
import { sensitive } from "../files";
import { ModelError } from "./model";
import {
  codexAccountRevision,
  codexAccountSandbox,
  isolatedCli,
  restrictedArgs,
  stopGroup,
} from "./isolation";
import {
  modelName,
  codexLogin,
  supportsCodexAccount,
  catalogModel,
  type Connection,
} from "../../shared/connections";

const windowUsage = z
  .object({ usedPercent: z.number().min(0).max(100) })
  .nullable();
const quota = z.object({
  ordinaryUsageAllowed: z.boolean().nullable(),
  rateLimits: z.object({
    primary: windowUsage,
    secondary: windowUsage,
    spendControlReached: z.boolean().nullable(),
    rateLimitReachedType: z.string().nullable(),
  }),
});
type Account = {
  profile: string;
  revision: string;
  version: string;
  recheck: AgentRecheck;
};
const rpcId = z.union([z.string(), z.number().int()]);
const frame = z
  .object({
    id: rpcId.optional(),
    method: z.string().optional(),
    params: z.unknown().optional(),
    result: z.unknown().optional(),
    error: z.unknown().optional(),
  })
  .refine(
    (r) =>
      r.method !== undefined ||
      (r.id !== undefined && ("result" in r || "error" in r)),
  );
const scope = z.object({ threadId: z.string(), turnId: z.string() });
const accountItem = z.object({
  id: z.string().min(1),
  type: z.enum(["userMessage", "agentMessage", "reasoning"]),
});
const accountReply = accountItem.extend({
  type: z.literal("agentMessage"),
  text: z.string().max(8192),
  phase: z.enum(["commentary", "partial_answer", "final_answer"]).nullish(),
  moderation: z.object({ moderated: z.literal(false) }).nullish(),
});
const proposal = scope.extend({
  tool: z.literal("relay_note"),
  callId: z.string(),
  arguments: z.strictObject({
    name: z.enum(["draft.md", "result.md"]),
    text: z.string().min(1).max(4096),
  }),
});
export class Codex implements AgentAdapter {
  private child?: ChildProcessWithoutNullStreams;
  private closed = false;
  private thread = "";
  private turn = "";
  private next = 0;
  private frames: z.infer<typeof frame>[] = [];
  private wake?: () => void;
  private failure?: Error;
  private awaiting = new Set<string | number>();
  private requests = new Set<string | number>();
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (e: Error) => void }
  >();
  constructor(
    private cwd: string,
    private launch:
      | { executable: string; fixture: string }
      | { binary: string; fixture?: never; account?: Account },
    private local?: { bridge: CliBridge; version: string },
  ) {
    if (!exercises && !("binary" in launch))
      throw Error("Installation required.");
  }
  probe() {
    return {
      runtime:
        exercises && this.launch.fixture ? "Codex protocol fixture" : "Codex",
      authentication: "unknown",
      capabilities: this.launch.fixture
        ? ["stream", "interrupt", "resume", "usage"]
        : ["probe", "session"],
    };
  }
  private fail(reason: string) {
    this.local?.bridge.close();
    this.failure = Error(reason);
    for (const p of this.pending.values()) p.reject(this.failure);
    this.pending.clear();
    this.wake?.();
    if (!this.closed) {
      this.closed = true;
      stopGroup(this.child);
    }
  }
  private send(data: unknown) {
    if (!this.child?.stdin.writable || this.failure)
      throw Error("Agent unavailable.");
    this.child.stdin.write(JSON.stringify(data) + "\n");
  }
  private call(method: string, params: unknown) {
    const id = ++this.next;
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(
        () => this.fail("Agent request timed out."),
        10000,
      );
      this.pending.set(id, {
        resolve: (x) => {
          clearTimeout(timer);
          resolve(x);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      try {
        this.send({ method, id, params });
      } catch {
        this.fail("Cannot send request.");
      }
    });
  }
  private get account() {
    return "binary" in this.launch ? this.launch.account : undefined;
  }
  private verifyAccount(stage?: "submit") {
    const account = this.account;
    if (
      !account ||
      !supportsCodexAccount(account.version) ||
      !("binary" in this.launch) ||
      codexAccountRevision(this.launch.binary, account.profile) !==
        account.revision
    )
      throw new ModelError("policy");
    account.recheck(stage);
  }
  private async initialize(onExit?: () => void, experimental = false) {
    if (this.child || this.closed) throw Error("Connection closed.");
    const { fixture } = this.launch;
    let sandbox;
    if (this.account && "binary" in this.launch) {
      this.verifyAccount();
      sandbox = codexAccountSandbox(
        this.launch.binary,
        this.account.profile,
        "app-server",
      );
      if (!sandbox || this.local) throw new ModelError("policy");
    } else if (onExit && "binary" in this.launch)
      sandbox = isolatedCli(this.launch.binary, "codex");
    const child = (this.child =
      this.local && "binary" in this.launch
        ? this.local.bridge.start(this.launch.binary)
        : spawn(
            sandbox?.command ??
              ("binary" in this.launch
                ? "/usr/bin/setpriv"
                : this.launch.executable),
            sandbox?.args ??
              ("binary" in this.launch
                ? restrictedArgs(this.launch.binary, this.cwd)
                : [this.launch.fixture]),
            {
              shell: false,
              detached: true,
              cwd: this.cwd,
              env: sandbox?.env ?? {
                PATH: "/usr/bin:/bin",
                HOME: this.cwd,
                CODEX_HOME: this.cwd,
                TMPDIR: this.cwd,
                LANG: "C.UTF-8",
                ...(fixture ? { ELECTRON_RUN_AS_NODE: "1" } : {}),
              },
              stdio: "pipe",
            },
          ));
    if (onExit) child.once("close", onExit);
    let input = "";
    child.stderr.resume();
    child.stdin.on("error", () => this.fail("Agent input closed."));
    child.on("error", () => this.fail("Unable to start runtime."));
    child.on("exit", () => this.fail("Agent exited."));
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      try {
        input += chunk;
        if (input.length > 1048576) throw Error();
        for (let index; (index = input.indexOf("\n")) >= 0;) {
          const line = input.slice(0, index);
          input = input.slice(index + 1);
          if (!line.trim()) continue;
          const r = frame.parse(JSON.parse(line));
          if (this.account && r.method && r.id !== undefined) {
            this.fail("Native CLI actions unavailable.");
            return;
          }
          if (!r.method) {
            if (typeof r.id !== "number") throw Error();
            const task = this.pending.get(r.id);
            if (r.error)
              task?.reject(
                Error("Runtime rejected request. Check availability or quota."),
              );
            else task?.resolve(r.result);
            this.pending.delete(r.id);
          } else {
            if (this.frames.length > 1000) throw Error();
            this.frames.push(r);
            this.wake?.();
          }
        }
      } catch {
        this.fail("Invalid protocol frame.");
      }
    });
    const hello = await this.call("initialize", {
      clientInfo: { name: "relay", version: "0.1.0" },
      ...(experimental ? { capabilities: { experimentalApi: true } } : {}),
    });
    this.send({ method: "initialized" });
    return z.object({ userAgent: z.string() }).parse(hello).userAgent;
  }
  private async isolatedThread(model?: string) {
    const info = z
      .object({
        isolatedDynamicTools: z.literal(true),
        thread: z.object({
          id: z.uuid(),
          ephemeral: z.literal(true),
          cwd: z.literal("/tmp/work"),
          turns: z.tuple([]),
        }),
        model: modelName,
        modelProvider: z.literal("openai"),
        cwd: z.literal("/tmp/work"),
        runtimeWorkspaceRoots: z.tuple([]),
        instructionSources: z.tuple([]),
        approvalPolicy: z.literal("on-request"),
        approvalsReviewer: z.literal("user"),
        sandbox: z.object({
          type: z.literal("readOnly"),
          networkAccess: z.literal(false),
        }),
      })
      .safeParse(
        await this.call("thread/start", {
          cwd: "/tmp/work",
          model,
          modelProvider: "openai",
          ephemeral: true,
          sandbox: "read-only",
          approvalPolicy: "on-request",
          approvalsReviewer: "user",
          isolatedDynamicTools: true,
          dynamicTools: [],
          environments: [],
          baseInstructions: codexBase,
          developerInstructions: codexInstructions,
        }),
      );
    if (!info.success || (model && info.data.model !== model))
      throw new ModelError("policy");
    return { session: info.data.thread.id, model: info.data.model };
  }
  async accountCatalog() {
    this.verifyAccount();
    const hello = await this.initialize(undefined, true);
    if (!this.account || !hello.includes("/" + this.account.version + " "))
      throw new ModelError("policy");
    const status = codexLogin.safeParse(
      await this.call("account/read", { refreshToken: false }).catch(
        () => null,
      ),
    );
    if (!status.success) throw new ModelError("credentials");
    this.verifyAccount();
    const usage = quota.parse(await this.call("account/rateLimits/read", {}));
    if (usage.ordinaryUsageAllowed === null)
      throw new ModelError("unavailable");
    const { primary, secondary, spendControlReached, rateLimitReachedType } =
      usage.rateLimits;
    if (
      !usage.ordinaryUsageAllowed ||
      spendControlReached ||
      rateLimitReachedType
    )
      throw new ModelError("quota");
    const limits = [primary, secondary].flatMap((w, i) =>
      w
        ? [
            {
              name: i ? "Secondary" : "Primary",
              fraction: (100 - w.usedPercent) / 100,
            },
          ]
        : [],
    );
    if (limits.some((l) => !l.fraction)) throw new ModelError("quota");
    this.verifyAccount();
    return { limits, models: await this.listModels() };
  }
  async openAccount(model: string) {
    const { models } = await this.accountCatalog();
    if (!models.some((m) => m.model === model))
      throw new ModelError("unavailable");
    this.verifyAccount();
    const info = await this.isolatedThread(model);
    this.thread = info.session;
    return this.thread;
  }
  async openEmpty(version: string, onExit: () => void, model?: string) {
    if (!("binary" in this.launch)) throw Error("Installation required.");
    if (this.account) throw new ModelError("policy");
    const isolated = supportsCodexAccount(version);
    const hello = await this.initialize(onExit, isolated);
    if (!hello.includes("/" + version + " "))
      throw Error("Unexpected runtime version.");
    if (isolated) return this.isolatedThread(model);
    const result = await this.call("thread/start", {
      cwd: "/tmp/work",
      model,
      ephemeral: true,
      sandbox: "read-only",
      approvalPolicy: "never",
    });
    // Deliberately keep the turn-capable fixture thread unset.
    const info = z
      .object({
        thread: z.object({ id: z.uuid(), ephemeral: z.literal(true) }),
        model: modelName,
      })
      .parse(result);
    return { session: info.thread.id, model: info.model };
  }
  async inspect(version?: string) {
    const agent = await this.initialize();
    if (version && !agent.includes("/" + version + " "))
      throw Error("Unexpected runtime version.");
    const account = z
      .object({
        requiresOpenaiAuth: z.boolean(),
        account: z.object({ type: z.string() }).nullish(),
      })
      .parse(await this.call("account/read", { refreshToken: false }));
    const authentication: Connection["authentication"] = account.account
      ? "signed in"
      : account.requiresOpenaiAuth
        ? "signed out"
        : "not required";
    return { authentication, models: await this.listModels() };
  }
  private async listModels() {
    const models: Connection["models"] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 10; page++) {
      const result = z
        .object({
          data: z.array(catalogModel.extend({ hidden: z.boolean() })).max(100),
          nextCursor: z.string().nullish(),
        })
        .parse(
          await this.call("model/list", {
            limit: 100,
            includeHidden: false,
            cursor,
          }),
        );
      for (const item of result.data)
        if (
          !item.hidden &&
          !sensitive.test(item.model + " " + item.displayName) &&
          !models.some((m) => m.model === item.model)
        )
          models.push(catalogModel.parse(item));
      if (!result.nextCursor) return models;
      cursor = result.nextCursor;
    }
    throw Error("Model catalog is too large.");
  }
  async open(resume?: string, model?: string) {
    if (
      this.local &&
      "binary" in this.launch &&
      !resume &&
      !model &&
      this.local.bridge.name === "codex"
    ) {
      const hello = await this.initialize();
      if (!hello.includes("/" + this.local.version + " "))
        throw Error("Unexpected runtime version.");
      const info = z
        .object({
          thread: z.object({ id: z.uuid(), ephemeral: z.literal(true) }),
          modelProvider: z.literal("relay"),
          model: z.literal("reviewed"),
          sandbox: z.object({
            type: z.literal("readOnly"),
            networkAccess: z.literal(false),
          }),
          approvalPolicy: z.literal("on-request"),
        })
        .parse(
          await this.call("thread/start", {
            cwd: "/tmp/work",
            modelProvider: "relay",
            model: "reviewed",
            ephemeral: true,
            sandbox: "read-only",
            approvalPolicy: "on-request",
          }),
        );
      this.thread = info.thread.id;
      return this.thread;
    }
    if (!this.launch.fixture)
      throw Error("Installed runtimes support isolated discovery only.");
    await this.initialize();
    const config = {
      model,
      sandbox: "read-only",
      approvalPolicy: "on-request",
      cwd: this.cwd,
    };
    const result = await this.call(
      resume ? "thread/resume" : "thread/start",
      resume ? { ...config, threadId: resume } : config,
    );
    this.thread = z
      .object({ thread: z.object({ id: z.string().min(1) }) })
      .parse(result).thread.id;
    if (resume && resume !== this.thread) throw Error("Session mismatch.");
    return this.thread;
  }
  async *runTurn(prompt: string): AsyncGenerator<AgentEvent> {
    if (
      (!this.launch.fixture && !this.local && !this.account) ||
      !this.thread ||
      this.turn ||
      sensitive.test(prompt)
    )
      throw Error("Turn unavailable.");
    if (this.account) this.verifyAccount("submit");
    const result = await this.call("turn/start", {
      threadId: this.thread,
      input: [{ type: "text", text: prompt, text_elements: [] }],
    });
    this.turn = z
      .object({ turn: z.object({ id: z.string().min(1) }) })
      .parse(result).turn.id;
    const messages = new Map<string, string>();
    const completed = new Set<string>();
    let answered = false;
    while (true) {
      if (this.failure) throw this.failure;
      if (!this.frames.length)
        await new Promise<void>((resolve) => {
          const timer = setTimeout(
            () => this.fail("Stream timed out."),
            120000,
          );
          this.wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
      const r = this.frames.shift();
      if (!r) continue;
      const { method, params, id } = r;
      if (id !== undefined) {
        if (this.local || this.account)
          throw Error("Native CLI actions unavailable.");
        if (this.requests.has(id)) continue;
        this.requests.add(id);
        const parsed = proposal.safeParse(params);
        if (
          method === "item/tool/call" &&
          parsed.success &&
          parsed.data.threadId === this.thread &&
          parsed.data.turnId === this.turn &&
          !sensitive.test(parsed.data.arguments.text)
        ) {
          this.awaiting.add(id);
          yield { kind: "approval", request: id, ...parsed.data.arguments };
        } else if (
          [
            "item/fileChange/requestApproval",
            "item/commandExecution/requestApproval",
          ].includes(method!)
        ) {
          this.send({ id, result: { decision: "decline" } });
        } else
          this.send({
            id,
            error: { code: -32601, message: "Unsupported capability" },
          });
        continue;
      }
      if (method === "turn/completed") {
        const c = z
          .object({
            threadId: z.string(),
            turn: z.object({
              id: z.string(),
              status: z.enum(["completed", "interrupted", "failed"]),
            }),
          })
          .parse(params);
        if (c.threadId !== this.thread || c.turn.id !== this.turn) {
          if (this.account) throw new ModelError("invalid response");
          continue;
        }
        this.turn = "";
        this.awaiting.clear();
        if (
          this.account &&
          (messages.size || (c.turn.status === "completed" && !answered))
        )
          throw new ModelError("invalid response");
        for (const text of messages.values()) yield { kind: "message", text };
        yield { kind: "end", status: c.turn.status };
        return;
      }
      if (this.account && (method === "model/rerouted" || method === "error"))
        throw new ModelError("policy");
      const at = scope.safeParse(params);
      if (
        !at.success ||
        at.data.threadId !== this.thread ||
        at.data.turnId !== this.turn
      ) {
        if (this.account && method?.startsWith("item/"))
          throw new ModelError("invalid response");
        continue;
      }
      if (this.account && method?.startsWith("item/")) {
        if (method === "item/started" || method === "item/completed") {
          const { item } = z.object({ item: accountItem }).parse(params);
          if (completed.has(item.id) || completed.size >= 128)
            throw new ModelError("invalid response");
          if (method === "item/completed") {
            completed.add(item.id);
            if (item.type === "agentMessage") {
              const final = z.object({ item: accountReply }).parse(params).item;
              const streamed = messages.get(final.id);
              if (
                sensitive.test(final.text) ||
                (streamed !== undefined && streamed !== final.text)
              )
                throw new ModelError("invalid response");
              answered =
                (!final.phase || final.phase === "final_answer") &&
                !!final.text.trim();
              if (streamed === undefined && final.text)
                yield { kind: "message", text: final.text };
            }
          }
        } else if (
          method !== "item/agentMessage/delta" &&
          !method.startsWith("item/reasoning/")
        ) {
          throw new ModelError("policy");
        }
      }
      if (method === "item/agentMessage/delta") {
        const { delta, itemId } = scope
          .extend({ delta: z.string(), itemId: z.string() })
          .parse(params);
        if (this.account && (!itemId || completed.has(itemId)))
          throw new ModelError("invalid response");
        const text = (messages.get(itemId) ?? "") + delta;
        if (sensitive.test(text) || text.length > 8192 || messages.size > 64)
          throw Error("Unsafe provider message.");
        messages.set(itemId, text);
        if (this.account && delta) yield { kind: "message", text: delta };
      }
      if (method === "item/completed") {
        const { item } = z
          .object({
            item: z.object({ id: z.string(), type: z.string().optional() }),
          })
          .parse(params);
        const text = messages.get(item.id);
        if (this.account && text !== undefined && item.type !== "agentMessage")
          throw new ModelError("invalid response");
        messages.delete(item.id);
        if (text && !this.account) yield { kind: "message", text };
      }
      if (method === "thread/tokenUsage/updated") {
        const { tokenUsage } = scope
          .extend({
            tokenUsage: z.object({
              total: z.object({ totalTokens: z.number().int().nonnegative() }),
            }),
          })
          .parse(params);
        yield { kind: "usage", tokens: tokenUsage.total.totalTokens };
      }
    }
  }
  async stageFile(text: string) {
    if (!this.local || !this.thread || this.turn || this.closed)
      throw Error("No isolated workspace.");
    const path = "/tmp/work/draft.md";
    const dataBase64 = Buffer.from(text).toString("base64");
    await this.call("fs/writeFile", { path, dataBase64 });
    const saved = z
      .object({ dataBase64: z.string() })
      .parse(await this.call("fs/readFile", { path }));
    if (saved.dataBase64 !== dataBase64) throw Error("Draft mismatch.");
  }
  respondToApproval(request: string | number, success: boolean) {
    if (!this.awaiting.delete(request)) throw Error("Unknown approval.");
    this.send({
      id: request,
      result: {
        success,
        contentItems: [
          { type: "inputText", text: success ? "Verified" : "Denied" },
        ],
      },
    });
  }
  async interrupt() {
    if (this.turn)
      await this.call("turn/interrupt", {
        threadId: this.thread,
        turnId: this.turn,
      });
  }
  close() {
    this.fail("Session closed.");
  }
}
