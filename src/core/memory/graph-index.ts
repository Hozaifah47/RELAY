import { randomUUID } from "node:crypto";
import type { Store } from "../store";
import { ReadCache } from "./cache";
import { hash, type scan } from "../files";
import { parseObjectGraph } from "./parser";
import { GraphError, type Diagnostic, type Variant } from "./model";
import { viewFor, type View } from "./resolve";
import { fence } from "./grammar";

// Plain notes with actual node declarations also go through scoped indexing.
// Fenced examples in ordinary Markdown stay ordinary Markdown.
export function structured(path: string, body: string) {
  if (/\.og$/i.test(path)) return true;
  if (!/::node\b/i.test(body)) return false;
  let marker: string | undefined;
  for (const line of body.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    marker = fence(line, marker);
    if (!marker && /^ {0,3}::node\b/i.test(line)) return true;
  }
  return false;
}

export class GraphIndex {
  private readonly views = new ReadCache<View>(4);
  get cachedViews() {
    return this.views.size;
  }
  private readonly reviewers = new Set<string>();
  constructor(private store: Store) {}

  clear() {
    this.views.clear();
    this.store.cache.clear();
  }
  purge(project: string) {
    this.clear();
    this.endReview();
    this.store.run("DELETE FROM graph_documents WHERE project=?", project);
    this.store.run("DELETE FROM settings WHERE key=?", "disclosure:" + project);
    this.store.run("DELETE FROM settings WHERE key=?", "graph-root:" + project);
  }
  authorized(project: string) {
    return !!this.store.rows(
      "SELECT 1 FROM settings WHERE key=? AND value='allowed'",
      "graph-root:" + project,
    ).length;
  }
  // A restart cannot resume a native approval. Revoke temporary handles even
  // after a crash, while retaining worker receipts across normal restarts.
  endReview() {
    this.clear();
    this.reviewers.clear();
    for (const { id } of this.store.rows(
      "SELECT id FROM graph_documents WHERE temporary=1",
    ))
      this.rotate(String(id), false);
  }
  private rotate(id: string, review: boolean) {
    this.clear();
    this.store.run(
      "DELETE FROM graph_receipts WHERE revision=(SELECT revision FROM graph_documents WHERE id=?)",
      id,
    );
    this.store.run(
      "UPDATE graph_documents SET revision=?,temporary=? WHERE id=?",
      randomUUID(),
      Number(review),
      id,
    );
    if (review) this.reviewers.add(id);
    else this.reviewers.delete(id);
  }
  role(id: string) {
    return this.reviewers.has(id) ? ("reviewer" as const) : ("worker" as const);
  }
  bind(project: string, id: string, revision: string, review: boolean) {
    this.check(project, id, revision);
    this.store.transaction(() => this.rotate(id, review));
  }
  check(project: string, id: string, revision?: string) {
    if (!this.authorized(project))
      throw Error("Folder permission unavailable.");
    const doc = this.store.rows(
      "SELECT * FROM graph_documents WHERE id=? AND project=?",
      id,
      project,
    )[0];
    if (
      !doc ||
      (revision !== undefined && revision !== doc.revision) ||
      Boolean(doc.temporary) !== this.reviewers.has(id)
    )
      throw Error("Document access or revision changed. Refresh the index.");
    return {
      revision: String(doc.revision),
      path: String(doc.path),
      role: this.role(id),
      modified: Number(doc.modified),
    };
  }
  private markers(project: string, path: string) {
    return this.store
      .rows(
        "SELECT marker FROM graph_exclusions WHERE project=? AND location=?",
        project,
        hash(path),
      )
      .map((r) => String(r.marker));
  }
  documents(project: string) {
    return this.store
      .rows(
        `SELECT id,path,revision,modified,diagnostics,
          (SELECT json_object('turn',turn,'stamp',stamp) FROM graph_receipts
            WHERE graph_receipts.revision=graph_documents.revision
              AND json_extract(evidence,'$.documentId')=graph_documents.id
              AND json_extract(evidence,'$.revision')=graph_documents.revision
              AND json_extract(evidence,'$.role')=CASE temporary WHEN 1 THEN 'reviewer' ELSE 'worker' END
              AND json_extract(evidence,'$.agent')=CASE temporary WHEN 1 THEN 'local-reviewer' ELSE 'local-worker' END
              AND json_extract(evidence,'$.events[#-1].stage')='confirmed'
              AND json_extract(evidence,'$.acknowledgment')=json_extract(evidence,'$.digest')
            ORDER BY stamp DESC,rowid DESC LIMIT 1) AS delivery
          FROM graph_documents WHERE project=? ORDER BY path`,
        project,
      )
      .map((doc) => ({
        documentId: String(doc.id),
        lastDelivery: doc.delivery
          ? JSON.parse(String(doc.delivery))
          : undefined,
        path: String(doc.path),
        modified: Number(doc.modified),
        revision: String(doc.revision),
        role: this.role(String(doc.id)),
        diagnostics: JSON.parse(String(doc.diagnostics)) as Diagnostic[],
      }));
  }
  sync(
    project: string,
    files: Awaited<ReturnType<typeof scan>>,
    rebuild: boolean,
    approved: boolean,
    countTokens?: (text: string) => number,
  ) {
    const old = new Map(
      this.store
        .rows("SELECT * FROM graph_documents WHERE project=?", project)
        .map((r) => [String(r.path), r]),
    );
    for (const [path, file] of files) {
      if (!structured(path, file.body)) continue;
      files.delete(path);
      if (!approved) continue;
      const before = old.get(path);
      old.delete(path);
      if (
        !rebuild &&
        before?.checksum === file.revision &&
        before.modified === file.modified
      )
        continue;
      this.clear();
      const id = String(before?.id ?? randomUUID());
      this.reviewers.delete(id);
      this.store.run("DELETE FROM graph_documents WHERE id=?", id);
      let nodes: Variant[] = [],
        diagnostics: Diagnostic[];
      try {
        const parsed = parseObjectGraph(file.body, countTokens);
        nodes = parsed.nodes;
        diagnostics = parsed.diagnostics;
      } catch (error) {
        if (!(error instanceof GraphError)) throw error;
        diagnostics = [error.detail];
      }
      this.store.run(
        "INSERT INTO graph_documents(id,project,path,checksum,revision,modified,diagnostics) VALUES(?,?,?,?,?,?,?)",
        id,
        project,
        path,
        file.revision,
        randomUUID(),
        file.modified,
        JSON.stringify(diagnostics.slice(0, 16)),
      );
      const markers = new Set(this.markers(project, path));
      const excluded = (name: string) =>
        markers.size > 0 &&
        markers.has(hash(JSON.stringify([project, path, name])));
      const variant = this.store.db.prepare(
        "INSERT INTO graph_variants VALUES(?,?,?,?)",
      );
      const block = this.store.db.prepare(
        "INSERT INTO graph_blocks VALUES(?,?,?,?,?,?,?)",
      );
      const edge = this.store.db.prepare(
        "INSERT INTO graph_edges VALUES(?,?,?,?,?,?,?,?)",
      );
      for (const [i, node] of nodes.entries()) {
        if (node.unavailable || excluded(node.id)) continue;
        const { blocks, edges, ...meta } = node;
        variant.run(id, i, node.id, JSON.stringify(meta));
        for (const [j, b] of blocks.entries()) {
          if (!["edges", "route", "tests"].includes(b.kind))
            block.run(id, i, j, b.kind, b.first, b.last, b.text);
        }
        for (const [j, e] of edges.entries()) {
          if (!excluded(e.from) && !excluded(e.to))
            edge.run(
              id,
              i,
              j,
              e.from,
              e.to,
              e.label,
              e.line,
              e.contains ?? null,
            );
        }
      }
    }
    for (const row of old.values()) {
      this.clear();
      this.reviewers.delete(String(row.id));
      this.store.run("DELETE FROM graph_documents WHERE id=?", row.id);
    }
  }
  open(project: string, id: string, revision?: string) {
    const doc = this.check(project, id, revision);
    const key = JSON.stringify([project, id, doc.revision, doc.role]);
    let view = this.views.get(key);
    if (!view) {
      const nodes = new Map<number, Variant>();
      for (const r of this.store.rows(
        "SELECT ordinal,metadata FROM graph_variants WHERE document=? AND EXISTS (SELECT 1 FROM json_each(metadata,'$.scope') WHERE value IN ('all',?)) ORDER BY ordinal",
        id,
        doc.role,
      )) {
        nodes.set(Number(r.ordinal), {
          ...JSON.parse(String(r.metadata)),
          blocks: [],
          edges: [],
        });
      }
      for (const r of this.store.rows(
        "SELECT * FROM graph_blocks WHERE document=? ORDER BY variant,position",
        id,
      )) {
        nodes.get(Number(r.variant))?.blocks.push({
          kind: r.kind as Variant["blocks"][number]["kind"],
          text: String(r.body),
          first: Number(r.first),
          last: Number(r.last),
          implicit: false,
          attrs: {},
        });
      }
      for (const r of this.store.rows(
        "SELECT * FROM graph_edges WHERE document=? ORDER BY variant,position",
        id,
      )) {
        nodes.get(Number(r.variant))?.edges.push({
          from: String(r.origin),
          to: String(r.target),
          label: String(r.label),
          line: Number(r.line),
          contains: r.contains === null ? undefined : String(r.contains),
        });
      }
      view = viewFor([...nodes.values()], doc.role);
      this.views.set(key, view);
    }
    return { ...doc, view, markers: this.markers(project, doc.path) };
  }
  forget(project: string, id: string, revision: string, name: string) {
    const doc = this.open(project, id, revision);
    if (!doc.view.nodes.has(name)) throw Error("Node unavailable.");
    this.store.transaction(() => {
      this.store.run(
        "INSERT INTO graph_exclusions VALUES(?,?,?)",
        project,
        hash(doc.path),
        hash(JSON.stringify([project, doc.path, name])),
      );
      this.store.run(
        "DELETE FROM graph_variants WHERE document=? AND node_id=?",
        id,
        name,
      );
      this.store.run(
        "DELETE FROM graph_edges WHERE document=? AND (origin=? OR target=?)",
        id,
        name,
        name,
      );
      this.rotate(id, false);
    });
    this.store.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }
  restore(project: string, id: string, revision: string, marker: string) {
    const doc = this.check(project, id, revision);
    this.store.transaction(() => {
      if (
        !this.store.run(
          "DELETE FROM graph_exclusions WHERE project=? AND location=? AND marker=?",
          project,
          hash(doc.path),
          marker,
        ).changes
      )
        throw Error("Exclusion unavailable.");
      this.rotate(id, false);
      this.store.run("UPDATE graph_documents SET checksum='' WHERE id=?", id);
    });
  }
}
