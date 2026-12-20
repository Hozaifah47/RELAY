import type { Command } from "../shared/protocol";
import {
  scripts,
  reviewedTools,
  type ToolReview,
  type ToolResult,
} from "../shared/tools";
import type { Relay } from "./relay";
import { Research } from "./research";
import { Broker } from "./policy";
import { application, launch } from "./apps";
import { readSelection, runReviewed } from "./documents";
import { hash } from "./files";

export class PersonalTools {
  private broker: Broker;
  private path?: string;
  private latest?: ToolResult;
  constructor(
    private core: Relay,
    private browser = new Research(),
  ) {
    this.broker = new Broker(core);
  }
  get current() {
    return this.latest;
  }
  clear() {
    this.latest = undefined;
    this.path = undefined;
    this.browser.clear();
  }
  history() {
    return this.core.rows(
      "SELECT tool,state,stamp,revision FROM tool_runs JOIN tool_scopes ON id=run WHERE project=? ORDER BY stamp DESC,tool_runs.rowid DESC LIMIT 10",
      this.core.authority.project,
    );
  }
  calculatorAllowed() {
    try {
      return this.broker.permits("launch", application());
    } catch {
      return false;
    }
  }
  async handle(
    cmd: Command,
    signal: AbortSignal,
    review?: ToolReview,
    grant?: "once" | "day",
  ) {
    const policy = this.core.authority;
    const check = () => {
      signal.throwIfAborted();
      if (
        reviewedTools.has(cmd.op) &&
        (!review ||
          !grant ||
          review.project !== policy.project ||
          review.expires <= Date.now() ||
          (cmd.op !== "grantCalculator" && grant !== "once"))
      )
        throw Error("Tool approval missing or expired.");
    };
    check();
    if (cmd.op === "clearTool") {
      this.clear();
      return;
    }
    if (cmd.op === "revokeCalculator") {
      this.broker.revoke("launch");
      return;
    }
    if (cmd.op === "browserControl") {
      policy.guard("research", "read");
      this.latest = {
        report: this.browser.control(cmd.args.revision, cmd.args.manual),
      };
      this.core.activity?.(cmd.args.manual ? "paused" : "idle");
      return;
    }
    if (this.browser.manual)
      throw Error("Return browser control or clear the snapshot first.");
    if (cmd.op === "denyForm") {
      policy.guard("research", "read");
      const message = await this.broker.record(
        "research",
        cmd.args.revision,
        async () => this.browser.deny(cmd.args.revision),
        "submission denied",
      );
      this.latest = {
        report: { ...this.latest!.report!, rejected: true },
        message,
      };
      this.core.activity?.("idle");
      return;
    }
    if (cmd.op !== "runScript") this.clear();
    this.core.activity?.("working");
    const task = "desktop",
      worker = "owner",
      project = policy.project;
    try {
      switch (cmd.op) {
        case "research": {
          this.broker.remember("research", cmd.args, review!.expires, true);
          try {
            this.latest = {
              report: await this.broker.execute(
                "research",
                cmd.args,
                signal,
                () =>
                  this.browser.extract(cmd.args.url, signal, () => {
                    check();
                    policy.guard("research", "read", project, worker);
                  }),
              ),
            };
          } finally {
            this.broker.revoke("research");
          }
          break;
        }
        case "selectFile": {
          const path = review!.file;
          if (!path) throw Error("Choose a file first.");
          policy.reviewed(
            {
              worker,
              project,
              task,
              tool: "document",
              action: "read",
              path,
              destination: "local preview",
              revision: hash(path),
            },
            signal,
          );
          const { file } = await this.broker.record(
            "document",
            hash(path),
            () => readSelection(path, signal),
            "read",
          );
          check();
          this.path = path;
          this.latest = { file };
          break;
        }
        case "runScript": {
          const { revision, script } = cmd.args;
          const path = this.path;
          if (
            !path ||
            this.latest?.file?.revision !== revision ||
            this.latest.file.text === undefined
          )
            throw Error("Select a text document first.");
          policy.guard("document", "read");
          policy.guard("script", "execute");
          const { body, file } = await readSelection(path, signal);
          if (body === undefined || file.revision !== revision)
            throw Error("Document changed. Select it again.");
          const program = application("/usr/bin/mawk");
          if (review?.binary !== program.revision)
            throw Error("Script executable changed.");
          const digest = hash(
            JSON.stringify([revision, program, scripts[script]]),
          );
          check();
          policy.reviewed(
            {
              worker,
              project,
              task,
              tool: "script",
              action: "execute",
              executable: program.path,
              path,
              destination: "stdin",
              revision: digest,
            },
            signal,
          );
          const message = await this.broker.record("script", digest, () =>
            runReviewed(script, body, signal),
          );
          this.latest = {
            file,
            message: message + " · independently verified",
            stamp: Date.now(),
          };
          break;
        }
        case "compare": {
          const { compare } = await import("./compare");
          check();
          policy.guard("compare", "read", cmd.args.project);
          const comparison = await this.broker.record(
            "compare",
            hash(JSON.stringify(cmd.args)),
            () => compare(this.core, cmd.args, signal, review!.expires),
            "compared",
          );
          const notes = this.core.sources(project);
          this.latest = {
            comparison,
            stamp: Date.now(),
            sources: [cmd.args.a, cmd.args.b].map((id) => {
              const { path, revision } = notes.find((n) => n.id === id)!;
              return { path, revision };
            }),
          };
          break;
        }
        case "launchCalculator":
        case "grantCalculator": {
          const target = application();
          if (cmd.op === "grantCalculator") {
            if (target.revision !== review?.binary)
              throw Error("Application changed. Review again.");
            this.broker.remember(
              "launch",
              target,
              grant === "day" ? Date.now() + 86400000 : review.expires,
              grant === "once",
            );
          }
          const pid = await launch(this.broker, target, signal);
          this.latest = {
            message:
              "Calculator process started · PID " +
              pid +
              ". Window unverified.",
            stamp: Date.now(),
          };
          break;
        }
        default:
          throw Error("Unknown tool.");
      }
      signal.throwIfAborted();
      this.core.activity?.("done");
    } catch (error) {
      this.clear();
      this.core.activity?.(signal.aborted ? "paused" : "failed");
      throw error;
    }
  }
}
