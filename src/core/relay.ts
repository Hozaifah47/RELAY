import { randomUUID } from "node:crypto";
import { realpath, open } from "node:fs/promises";
import { join } from "node:path";
import { Store } from "./store";
import { directory, readText, hash, sensitive, type Project } from "./files";
import {
  type Command,
  type Snapshot,
  type Packet,
  type Args,
  snapshot,
  layout,
} from "../shared/protocol";

import { render } from "../shared/digest";
import { graphCommands, type GraphCommand } from "../shared/graph";
import { GraphService } from "./memory/service";
export class Relay extends Store {
  readonly memory = new GraphService(this);
  active: Project | null = null;
  current: string | null = null;
  constructor(profile: string, migrations: string) {
    super(profile, migrations);
    const last = this.rows("SELECT value FROM settings WHERE key='project'")[0];
    if (last) this.select(String(last.value));
  }
  select(id: string) {
    const p = this.rows(
      "SELECT * FROM projects WHERE active=1 AND id=?",
      id,
    )[0];
    if (!p) throw Error("Folder permission unavailable.");
    this.graphs.endReview();
    this.active = { id, root: String(p.root), identity: String(p.identity) };
    this.run("INSERT OR REPLACE INTO settings VALUES('project',?)", id);
    this.current =
      (this.rows(
        "SELECT id FROM missions WHERE project=? ORDER BY stamp DESC,rowid DESC LIMIT 1",
        id,
      )[0]?.id as string) ?? null;
    this.cache.clear();
  }
  view(extra: Partial<Snapshot> = {}) {
    const id = this.active?.id ?? null;
    const saved =
      id &&
      this.rows(
        "SELECT value FROM settings WHERE key=? AND json_valid(value)",
        "layout:" + id,
      )[0]?.value;
    return snapshot.parse({
      resources: this.resources(),
      device: this.devices.view(),
      layout: saved
        ? layout.safeParse(JSON.parse(String(saved))).data
        : undefined,
      project: id,
      graphApprovalNeeded: !!id && !this.graphs.authorized(id),
      graphs: id ? this.graphs.documents(id) : [],
      root: this.active?.root ?? "",
      projects: this.rows("SELECT id,root FROM projects WHERE active=1"),
      sources: id ? this.sources(id) : [],
      excluded: id ? this.exclusions(id) : [],
      history: this.rows(
        "SELECT id,project,state,seq,stamp,coalesce(json_extract(payload,'$.goal'),'Removed mission') goal FROM missions WHERE project=? ORDER BY stamp DESC,rowid DESC",
        id,
      ),
      current: id && this.current ? this.get(id, this.current) : null,
      bytes: this.rows(
        "SELECT page_count*page_size AS bytes FROM pragma_page_count,pragma_page_size",
      )[0].bytes,
      ...extra,
    });
  }
  async handle(
    cmd: Command,
    folder?: string,
    signal = new AbortController().signal,
    grant?: "once" | "day",
  ): Promise<Snapshot> {
    if (cmd.op === "configureDevice") {
      this.devices.configure(this.devices.localId, cmd.args);
      return this.view();
    }
    if (cmd.op === "setSingleWorker") {
      this.run(
        "INSERT OR REPLACE INTO settings VALUES('singleWorker',?)",
        cmd.args.enabled ? "1" : "0",
      );
      return this.view();
    }
    if (cmd.op === "releaseCaches") {
      const trimmed = this.releaseCaches();
      return this.view({
        notice: trimmed
          ? "Read caches cleared. SQLite journal trimmed."
          : "Read caches cleared. Journal in use. Try again later.",
      });
    }
    if (cmd.op === "localWorkspace") {
      this.graphs.endReview();
      this.run("DELETE FROM settings WHERE key='project'");
      this.active = null;
      this.current = null;
      this.cache.clear();
      return this.view();
    }
    if (cmd.op === "pick" && folder) {
      const root = await realpath(folder);
      if (root === "/") throw Error("Choose a specific notes folder.");
      const dir = await directory(root);
      await dir.file.close();
      const prev = this.rows("SELECT * FROM projects WHERE root=?", root)[0];
      if (prev && prev.identity !== dir.key && prev.active)
        throw Error(
          "Revoke the previous folder before granting access to its replacement.",
        );
      const id = String(prev?.id ?? randomUUID());
      this.run(
        "INSERT INTO projects VALUES(?,?,?,1) ON CONFLICT(root) DO UPDATE SET active=1,identity=excluded.identity",
        id,
        root,
        dir.key,
      );
      this.run(
        "INSERT OR REPLACE INTO settings VALUES(?,'allowed')",
        "graph-root:" + id,
      );
      this.select(id);
    }
    if (cmd.op === "select") this.select(cmd.args.project);
    const p = this.active;
    if ("project" in cmd.args && p?.id !== cmd.args.project)
      throw Error("Wrong project scope.");
    if (!p && Object.hasOwn(graphCommands, cmd.op))
      throw Error("Folder permission unavailable.");
    if (!p || cmd.op === "stop") return this.view();
    if (cmd.op === "revokeReview") {
      this.graphs.bind(p.id, cmd.args.documentId, cmd.args.revision, false);
      return this.view();
    }
    if (cmd.op === "saveLayout") {
      this.run(
        "INSERT OR REPLACE INTO settings VALUES(?,?)",
        "layout:" + p.id,
        JSON.stringify(cmd.args.layout),
      );
      return this.view();
    }
    if (cmd.op === "revoke") {
      this.forget(p.id);
      this.active = null;
      this.current = null;
      return this.view();
    }
    if (cmd.op === "history") {
      this.get(p.id, cmd.args.id);
      this.current = cmd.args.id;
      return this.view();
    }
    if (cmd.op === "decide") return this.decide(p, cmd.args, signal);
    if (cmd.op === "forget") {
      this.forget(p.id, cmd.args.id);
      return this.view();
    }
    if (cmd.op === "restore")
      this.run(
        "DELETE FROM excluded WHERE project=? AND marker=?",
        p.id,
        cmd.args.marker,
      );
    try {
      await this.sync(p, signal, cmd.op === "rebuild");
    } catch (e) {
      if (["snapshot", "pick", "select"].includes(cmd.op) && !signal.aborted)
        return this.view({
          graphs: [],
          notice:
            "Index unavailable. Check folder access or revoke it. Cached history may be out of date.",
        });
      throw e;
    }
    if (Object.hasOwn(graphCommands, cmd.op)) {
      const graph = await this.memory.handle(
        p,
        cmd as GraphCommand,
        signal,
        grant,
      );
      return this.view({ graph });
    }
    switch (cmd.op) {
      case "update": {
        const a = cmd.args;
        if (sensitive.test(a.summary))
          throw Error("Remove sensitive values first.");
        if (
          !this.run(
            "UPDATE sources SET summary=?,pinned=?,locked=? WHERE project=? AND id=? AND revision=? AND (locked=0 OR (summary=? AND pinned=?))",
            a.summary,
            Number(a.pinned),
            Number(a.locked),
            p.id,
            a.id,
            a.revision,
            a.summary,
            Number(a.pinned),
          ).changes
        )
          throw Error("Source locked or changed.");
        this.cache.clear();
        break;
      }
      case "inspect":
        return this.view({
          matches: this.retrieve(p, "", 8000, cmd.args.id).items,
        });
      case "search":
        return this.view({ matches: this.retrieve(p, cmd.args.q, 8000).items });
      case "plan": {
        const { goal, budget, source } = cmd.args;
        if (sensitive.test(goal))
          throw Error("Remove secrets from your goal before saving.");
        const id = randomUUID();
        const found = this.retrieve(p, goal, budget, source);
        const target = "relay-" + id.slice(0, 8) + ".md";
        const packet = {
          ...found,
          goal,
          budget,
          target,
          digest: hash(render(found)),
          expires: Date.now() + 900000,
        };
        this.create(p.id, id, packet);
        this.current = id;
        break;
      }
    }
    return this.view();
  }
  async decide(p: Project, a: Args<"decide">, signal: AbortSignal) {
    const m = this.get(p.id, a.id),
      data = m.payload;
    if (
      !data ||
      m.seq !== a.seq ||
      data.digest !== a.digest ||
      data.target !== "relay-" + a.id.slice(0, 8) + ".md" ||
      hash(render(data)) !== a.digest
    )
      throw Error("Review the current mission before continuing.");
    this.current = m.id;
    const op = a.decision;
    if (
      (op === "reopen" && m.state === "verified") ||
      (op === "reconcile" && m.state === "uncertain")
    ) {
      const opened = await this.verify(p, data, signal);
      if (op === "reconcile") this.finish(m.id, data);
      return this.view({ opened });
    }
    if (!["waiting", "paused"].includes(m.state))
      throw Error("This request is closed.");
    if (
      op === "stop" ||
      op === "deny" ||
      (op === "pause" && m.state === "waiting") ||
      (op === "resume" && m.state === "paused")
    ) {
      this.transaction(() => {
        const next = (
          {
            deny: "denied",
            stop: "cancelled",
            pause: "paused",
            resume: "waiting",
          } as const
        )[op];
        if (op === "stop" || op === "deny")
          this.run("UPDATE actions SET outcome=? WHERE mission=?", next, m.id);
        this.event(m.id, next, "User requested " + op);
      });
      return this.view();
    }
    if (op !== "approve" || m.state !== "waiting")
      throw Error("Approval unavailable.");
    this.authority.guard("digest", "create", p.id);
    await this.sync(p, signal);
    if (!this.valid(p, data) || data.expires <= Date.now()) {
      this.transition(
        m.id,
        "stale",
        "Source or approval expired. Create a fresh preview.",
      );
      return this.view();
    }
    const dir = await directory(p.root, p.identity);
    try {
      signal.throwIfAborted();
      const output = render(data);
      this.authority.reviewed(
        {
          project: p.id,
          task: m.id,
          worker: "owner",
          tool: "digest",
          action: "create",
          path: data.target,
          destination: p.identity,
          revision: data.digest,
        },
        signal,
      );
      this.transaction(() => {
        if (
          !this.run(
            "UPDATE actions SET outcome='intent' WHERE mission=? AND digest=? AND expires>? AND outcome='pending'",
            m.id,
            data.digest,
            Date.now(),
          ).changes
        )
          throw Error("Approval expired.");
        this.event(
          m.id,
          "writing",
          "One-time permission granted. Recorded file creation intent.",
        );
      });
      try {
        const out = await open(join(dir.base, data.target), "wx", 0o600);
        try {
          signal.throwIfAborted();
          await out.writeFile(output);
          await out.sync();
        } finally {
          await out.close();
        }
        await dir.file.sync();
        await this.verify(p, data, signal);
        this.finish(m.id, data);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "EEXIST")
          this.transition(
            m.id,
            "failed",
            "File already exists. No overwrite attempted.",
          );
        else
          this.transition(
            m.id,
            "uncertain",
            "Creation may have occurred. Reconcile the file before proceeding.",
          );
      }
    } finally {
      await dir.file.close();
    }
    return this.view();
  }
  valid(project: Project, data: Packet) {
    const sources = new Map(this.sources(project.id).map((s) => [s.id, s]));
    return (
      data.items.length > 0 &&
      data.items.every(
        (i) =>
          sources.get(i.id)?.revision === i.revision &&
          sources.get(i.id)?.path === i.path,
      )
    );
  }
  async verify(project: Project, data: Packet, signal: AbortSignal) {
    await this.sync(project, signal);
    const dir = await directory(project.root, project.identity);
    try {
      const file = await readText(dir.base, data.target);
      if (!file || file.revision !== data.digest || !this.valid(project, data))
        throw Error("File or linked sources changed. Verification failed.");
      return file.body;
    } finally {
      await dir.file.close();
    }
  }
  finish(id: string, data: Packet) {
    this.transaction(() => {
      this.run(
        "INSERT INTO artifacts VALUES(?,?,?,?)",
        id,
        data.target,
        data.digest,
        Date.now(),
      );
      this.run("UPDATE actions SET outcome='verified' WHERE mission=?", id);
      this.event(
        id,
        "verified",
        "Reopened Markdown, matched SHA-256 and verified source revisions.",
      );
    });
  }
}
