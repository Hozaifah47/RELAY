import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { z } from "zod";
import { Acp } from "./adapters/acp";
import { hash } from "./files";
import {
  type Team,
  type Step,
  team,
  order,
  tasks,
  contract,
  profile,
} from "../shared/team";
import type { Store } from "./store";

const layout = '<main><output id="lyric"></output></main>';
const patches = {
  "parse-ms": `function parse(input){return input.split('\\n').map(line=>{const m=line.match(/^\\[(\\d+):(\\d+)\\.(\\d{3})\\](.*)$/);if(!m)throw Error('Invalid timing');return {ms:+m[1]*60000 + +m[2]*1000 + +m[3],text:m[4]}})}`,
  "forward-only": `let index=-1;function display(lines,t){while(lines[index+1]?.ms<=t)index++;return lines[index]?.text}`,
  "binary-search": `function display(lines,t){let lo=0,hi=lines.length;while(lo<hi){const mid=(lo+hi)>>1;if(lines[mid].ms<=t)lo=mid+1;else hi=mid}return lines[lo-1]?.text}`,
};
const test = `const lines=parse('[00:01.005]One\\n[00:03.000]Two')
if(lines[0].ms!==1005||display(lines,3100)!=='Two')throw Error('Offline timing')
if(display(lines,1020)!=='One'){console.log('FAIL backward seek at 1020 ms');process.exit(1)}
if(display(lines,1)!==undefined)throw Error('Before first cue')
console.log('PASS offline playback and backward seek')`;
export function checkBase(path: string, expected: string) {
  if (hash(readFileSync(path, "utf8")) !== expected)
    throw Error("Conflict. Original changed.");
}
function runCode(code: string, cwd: string, signal: AbortSignal) {
  return new Promise<{ exit: number | null; output: string }>(
    (resolve, reject) => {
      const child = spawn(process.execPath, ["-e", code], {
        shell: false,
        cwd,
        env: { ELECTRON_RUN_AS_NODE: "1" },
        signal,
        timeout: 5000,
      });
      let output = "";
      child.stdout.on("data", (bytes) => (output += String(bytes)));
      child.stderr.resume();
      child.on("error", reject);
      child.on("close", (exit) => resolve({ exit, output: output.trim() }));
    },
  );
}
export class TeamRunner {
  state?: Team;
  private controller?: AbortController;
  private live = new Set<Acp>();
  constructor(
    private db: Store,
    private root: string,
    private fixture: string,
  ) {
    const row = db.rows(
      "SELECT payload FROM teams ORDER BY stamp DESC,rowid DESC LIMIT 1",
    )[0];
    if (row) {
      const t = (this.state = team.parse(JSON.parse(String(row.payload))));
      if (t.status === "running" || t.status === "stopping") {
        t.status = "paused";
        this.save();
      }
    }
  }
  private save() {
    const t = this.state!,
      payload = JSON.stringify(team.parse(t));
    this.db.transaction(() => {
      this.db.run(
        "INSERT INTO teams VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET stamp=excluded.stamp,payload=excluded.payload",
        t.id,
        Date.now(),
        payload,
      );
      this.db.run(
        "INSERT INTO checkpoints VALUES(?,?,?,?)",
        randomUUID(),
        t.id,
        Date.now(),
        payload,
      );
    });
  }
  private message(from: string, to: string, text: string) {
    this.state!.messages.push({
      id: randomUUID(),
      from,
      to,
      text,
      stamp: Date.now(),
    });
  }
  start(mode: Team["mode"], limit: Team["limit"]) {
    if (this.controller) throw Error("Team already active.");
    const id = randomUUID(),
      directory = join(this.root, "teams", id);
    const steps = tasks(mode === "mixed");
    order(steps);
    for (const folder of [
      "original",
      "Parser",
      "Display",
      "Repair",
      "integration",
    ])
      mkdirSync(join(directory, folder), { recursive: true, mode: 0o700 });
    for (const folder of [
      "original",
      "Parser",
      "Display",
      "Repair",
      "integration",
    ])
      writeFileSync(join(directory, folder, "layout.html"), layout, {
        flag: "wx",
      });
    this.state = {
      id,
      directory,
      steps,
      mode,
      limit,
      base: hash(layout),
      patches: {},
      messages: [],
      status: "running",
    };
    this.save();
    return this.schedule();
  }
  stop() {
    if (!this.controller || !this.state) return;
    this.state.status = "stopping";
    this.save();
    this.controller.abort();
    for (const c of this.live) {
      void c.interrupt().catch(() => {});
      c.close();
    }
  }
  resume(id: string, owner?: string) {
    const t = this.state;
    if (this.controller || !t || id !== t.id || t.status !== "paused")
      throw Error("Checkpoint unavailable.");
    for (const s of t.steps)
      if (s.status !== "succeeded") {
        if (owner && ["Parser", "Display", "Repair"].includes(s.id))
          s.owner = profile.parse(owner);
        s.status = "queued";
      }
    t.status = "running";
    this.message(
      "Lead",
      owner ?? "Team",
      "Resume remaining tasks from checkpoint. " + contract,
    );
    return this.schedule();
  }
  private async schedule() {
    const t = this.state!,
      controller = (this.controller = new AbortController());
    try {
      while (t.steps.some((s) => s.status !== "succeeded")) {
        controller.signal.throwIfAborted();
        const batch = t.steps
          .filter(
            (s) =>
              s.status === "queued" &&
              s.needs.every((n) =>
                t.steps.some((a) => a.id === n && a.status === "succeeded"),
              ),
          )
          .slice(0, t.limit);
        if (!batch.length) throw Error("Blocked dependency");
        const results = await Promise.allSettled(
          batch.map(async (s) => {
            s.status = "running";
            s.started = Date.now();
            s.finished = undefined;
            this.save();
            try {
              await this.execute(s, controller.signal);
              s.status = "succeeded";
            } catch (e) {
              s.status = controller.signal.aborted ? "paused" : "failed";
              throw e;
            } finally {
              s.finished = Date.now();
              this.save();
            }
          }),
        );
        if (results.some((r) => r.status === "rejected"))
          throw Error("Check failed");
      }
      t.status = "succeeded";
    } catch {
      t.status = controller.signal.aborted ? "paused" : "failed";
      this.message(
        "Lead",
        "Team",
        t.status === "paused"
          ? "Checkpoint preserved."
          : "Verification or workspace conflict. Original preserved.",
      );
    } finally {
      this.controller = undefined;
      this.save();
    }
  }
  private async execute(step: Step, signal: AbortSignal) {
    const t = this.state!,
      id = step.id;
    const original = join(t.directory, "original", "layout.html");
    checkBase(original, t.base);
    if (id === "Timing") {
      this.message("Lead", "Parser", contract);
      this.message("Parser", "Display", contract);
      step.evidence = contract;
      return;
    }
    const integration = join(t.directory, "integration");
    if (id === "Review" || id === "Verify") {
      const repaired = id === "Verify";
      const parser = readFileSync(join(integration, "parser.cjs"), "utf8"),
        display = readFileSync(
          join(integration, repaired ? "fixed.cjs" : "display.cjs"),
          "utf8",
        );
      if (
        parser !== patches["parse-ms"] ||
        display !== patches[repaired ? "binary-search" : "forward-only"]
      )
        throw Error("Conflict");
      step.status = "verifying";
      this.save();
      const result = await runCode(
        [parser, display, test].join("\n"),
        integration,
        signal,
      );
      checkBase(join(integration, "layout.html"), t.base);
      checkBase(original, t.base);
      step.evidence =
        result.output +
        " · exit " +
        result.exit +
        " · layout SHA-256 unchanged";
      if (
        repaired
          ? result.exit !== 0
          : result.exit !== 1 || !result.output.includes("FAIL backward seek")
      )
        throw Error("Unexpected test result");
      this.message(
        "Reviewer",
        repaired ? "Lead" : "Repair",
        step.evidence +
          (repaired ? "" : " · Recompute the current line after a seek."),
      );
      return;
    }
    const cwd = join(t.directory, id),
      client = new Acp(profile.parse(step.owner), cwd, this.fixture);
    this.live.add(client);
    const timer = setTimeout(() => client.close(), 10000);
    try {
      const session = await client.open();
      signal.throwIfAborted();
      const prompt = {
        role: id,
        contract,
        review:
          id === "Repair"
            ? t.messages.find((m) => m.to === "Repair")?.text
            : undefined,
      };
      let text = "";
      for await (const e of client.runTurn(JSON.stringify(prompt)))
        if (e.kind === "message") text += e.text;
      signal.throwIfAborted();
      const response = z
        .strictObject({
          answer: z.enum(["parse-ms", "forward-only", "binary-search"]),
          contract: z.literal(contract),
        })
        .parse(JSON.parse(text));
      const expected =
        id === "Parser"
          ? "parse-ms"
          : id === "Display"
            ? "forward-only"
            : "binary-search";
      if (response.answer !== expected) throw Error("Unexpected proposal");
      const file = step.writes[0] ?? "fixed.cjs",
        code = patches[expected];
      for (const path of [join(cwd, file), join(integration, file)]) {
        if (existsSync(path)) checkBase(path, hash(code));
        else writeFileSync(path, code, { flag: "wx" });
      }
      t.patches[file] = code;
      step.evidence = session + " · " + file + " · " + hash(code);
      this.message(id, "Reviewer", "Ready for review · " + file);
    } finally {
      clearTimeout(timer);
      client.close();
      this.live.delete(client);
    }
  }
}
