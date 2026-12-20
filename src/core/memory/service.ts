import { randomUUID } from "node:crypto";
import { ReadCache } from "./cache";
import type { Relay } from "../relay";
import { hash, type Project } from "../files";
import {
  disclosure,
  receipt,
  type Receipt,
  type GraphCommand,
  type GraphResult,
} from "../../shared/graph";
import {
  indexRows,
  indexLimit,
  renderNode,
  isActive,
  type View,
} from "./resolve";
import {
  assemble,
  measure,
  tokenizer,
  localReader,
  acknowledgment,
  type Assembly,
  type Transport,
} from "./packet";

type Preview = { record: Receipt; wire: string; nodes: Assembly["nodes"] };
type Session = {
  mission: string;
  cache: ReadCache<Assembly>;
  pending?: Preview;
};
type Stage = Receipt["events"][number]["stage"];
const event = (stage: Stage) => ({ stage, stamp: Date.now() });

export class GraphService {
  // Views are owned by the revision and role cache. An invalidation discards
  // that identity together with any pending preview and authorized reads.
  private sessions = new WeakMap<View, Session>();
  constructor(
    private core: Relay,
    private send: Transport = localReader,
  ) {}
  private session(view: View) {
    let s = this.sessions.get(view);
    if (!s) {
      s = {
        mission: randomUUID(),
        cache: new ReadCache<Assembly>(8, 512 * 1024),
      };
      this.sessions.set(view, s);
    }
    return s;
  }
  private persist(record: Receipt) {
    const saved = receipt.parse(record);
    this.core.run(
      "INSERT INTO graph_receipts VALUES(?,?,?,?) ON CONFLICT(turn) DO UPDATE SET evidence=excluded.evidence",
      saved.turn,
      saved.revision,
      saved.events[0].stamp,
      JSON.stringify(saved),
    );
    this.core.run(
      "DELETE FROM graph_receipts WHERE turn IN (SELECT turn FROM graph_receipts WHERE revision=? ORDER BY stamp DESC,rowid DESC LIMIT -1 OFFSET 50)",
      saved.revision,
    );
  }
  private history(
    documentId: string,
    revision: string,
    view: View,
    role: Receipt["role"],
  ) {
    return this.core
      .rows(
        "SELECT evidence FROM graph_receipts WHERE revision=? ORDER BY stamp DESC,rowid DESC LIMIT 50",
        revision,
      )
      .map((r) => receipt.parse(JSON.parse(String(r.evidence))))
      .filter(
        (r) =>
          r.documentId === documentId &&
          r.revision === revision &&
          r.role === role &&
          r.agent === "local-" + role &&
          r.nodes.every(
            (n) => view.nodes.has(n.id) && (!n.via || view.nodes.has(n.via)),
          ),
      );
  }
  private budget(project: string) {
    const value = this.core.rows(
      "SELECT json_extract(value,'$.budget') AS budget FROM settings WHERE key=? AND json_valid(value)",
      "layout:" + project,
    )[0]?.budget;
    return typeof value === "number" && value >= 100 && value <= 8000
      ? value
      : 2000;
  }
  async handle(
    p: Project,
    cmd: GraphCommand,
    signal: AbortSignal,
    grant?: "once" | "day",
  ): Promise<GraphResult> {
    const { documentId } = cmd.args;
    const { graphs } = this.core;
    const project = p.id;
    const assertActive = () => {
      signal.throwIfAborted();
      if (this.core.active?.id !== project)
        throw Error("Folder permission unavailable.");
    };
    assertActive();
    const preferenceKey = "disclosure:" + project;
    if (cmd.op === "grantReview") {
      if (grant !== "once") throw Error("Explicit reviewer approval required.");
      graphs.bind(project, documentId, cmd.args.revision, true);
    } else if (cmd.op === "forgetNode") {
      graphs.forget(project, documentId, cmd.args.revision, cmd.args.id);
    } else if (cmd.op === "restoreNode") {
      graphs.restore(project, documentId, cmd.args.revision, cmd.args.marker);
      await this.core.sync(p, signal);
    } else if (cmd.op !== "search_index") {
      graphs.check(project, documentId, cmd.args.revision);
    }
    assertActive();
    if (cmd.op === "saveDisclosure") {
      if (cmd.args.preference)
        this.core.run(
          "INSERT OR REPLACE INTO settings VALUES(?,?)",
          preferenceKey,
          JSON.stringify(cmd.args.preference),
        );
      else this.core.run("DELETE FROM settings WHERE key=?", preferenceKey);
    }
    const saved = this.core.rows(
      "SELECT value FROM settings WHERE key=?",
      preferenceKey,
    )[0]?.value;
    const preference = saved
      ? disclosure.parse(JSON.parse(String(saved)))
      : undefined;
    const { view, revision, role, markers } = graphs.open(project, documentId);
    const query = "query" in cmd.args ? cmd.args.query : undefined;
    const result: GraphResult = {
      documentId,
      revision,
      role,
      preference,
      markers,
      rows: indexRows(view, query),
      yggdrasil: Array.from(
        view.nodes.values(),
        ({ id, title, type, first, last, attrs }) => ({
          id,
          title,
          type,
          first,
          last,
          parent:
            typeof attrs.parent === "string" && view.nodes.has(attrs.parent)
              ? attrs.parent
              : undefined,
          links: (view.links.get(id) ?? [])
            .filter((e) => isActive(e, query))
            .map(({ label, to }) => ({ label, to })),
        }),
      ),
      capped: view.nodes.size > indexLimit,
      turns: [],
    };
    const state = this.session(view);
    const recheck = () => {
      assertActive();
      graphs.check(project, documentId, revision);
    };
    if (cmd.op === "inspectNode") {
      const node = view.nodes.get(cmd.args.id);
      if (!node) throw Error("Node unavailable.");
      const { id, title, type, first, last } = node;
      const links = (view.links.get(id) ?? []).filter((e) =>
        isActive(e, query),
      );
      result.source = {
        id,
        type,
        title,
        first,
        last,
        text: renderNode(node, links, "full", query),
        links: links.map(({ label, to, line }) => ({ label, to, line })),
      };
    }
    if (cmd.op === "resolve_context") {
      const count = await tokenizer();
      recheck();
      const budget = this.budget(project);
      const agent = role === "worker" ? "local-worker" : "local-reviewer";
      const key = hash(
        JSON.stringify([
          project,
          agent,
          "local",
          "check-evidence",
          state.mission,
          cmd.args,
          budget,
        ]),
      );
      const cached = state.cache.get(key);
      const packet = cached ?? assemble(view, cmd.args, count);
      if (!cached) {
        state.cache.set(key, packet);
      }
      const turn = randomUUID();
      const { wire, meter } = measure(packet, turn, agent, budget, count);
      const record: Receipt = {
        mission: state.mission,
        turn,
        documentId,
        revision,
        agent,
        role,
        destination: "local",
        runtime: "evidence-reader",
        task: "check-evidence",
        nodes: packet.nodes.map(({ id, level, distance, reason, via }) => ({
          id,
          level,
          distance,
          reason,
          via,
        })),
        missing: packet.missing,
        cycle: packet.cycle,
        cacheHit: !!cached,
        meter,
        events: [event("retrieved"), event("preview")],
        digest: hash(wire),
      };
      state.pending = undefined;
      if (!meter.conflict && packet.nodes.length && !packet.missing)
        state.pending = { record, wire, nodes: packet.nodes };
      this.persist(record);
      result.preview = { turn, nodes: packet.nodes };
    }
    if (cmd.op === "dispatchContext") {
      const pending = state.pending;
      if (
        !pending ||
        pending.record.turn !== cmd.args.turn ||
        pending.record.revision !== revision
      )
        throw Error("Preview this selection again before sending.");
      // Relay.handle has just reconciled files and ignore rules. No await
      // separates the final scope and byte checks from transport submission.
      recheck();
      const { record, wire } = pending;
      state.pending = undefined;
      if (
        record.meter.budget !== this.budget(project) ||
        hash(wire) !== record.digest
      )
        throw Error("Context changed. Preview again.");
      this.core.authority.reviewed(
        {
          project,
          task: record.turn,
          worker: record.agent,
          tool: "context",
          action: "send",
          destination: record.destination,
          revision: record.digest,
        },
        signal,
      );
      record.events.push(event("dispatch"));
      this.persist(record);
      const delivery = this.send(wire).catch(() => undefined);
      recheck();
      record.events.push(event("sent, unconfirmed"));
      this.persist(record);
      const reply = acknowledgment.safeParse(await delivery);
      await this.core.sync(p, signal);
      recheck();
      if (
        reply.success &&
        reply.data.turn === record.turn &&
        reply.data.agent === record.agent &&
        reply.data.digest === record.digest &&
        reply.data.ids.length === record.nodes.length &&
        reply.data.ids.every((id, i) => id === record.nodes[i].id)
      ) {
        record.acknowledgment = reply.data.digest;
        record.events.push(event("confirmed"));
        this.persist(record);
      }
    }
    recheck();
    if (state.pending && cmd.op === "inspectNode")
      result.preview = {
        turn: state.pending.record.turn,
        nodes: state.pending.nodes,
      };
    result.turns = this.history(documentId, revision, view, role);
    return result;
  }
}
