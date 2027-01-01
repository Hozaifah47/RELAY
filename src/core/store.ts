import { DeviceRegistry, localSample } from "./infrastructure/devices";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { lstatSync } from "node:fs";
import { join } from "node:path";
import { ReadCache } from "./memory/cache";
import type { Activity } from "../shared/companion";
import { interruptMissionChats } from "./mission-chats";
import { openDatabase } from "./database";
import { Authority } from "./authority";
import { GraphIndex, structured } from "./memory/graph-index";
import { tokenizer } from "./memory/packet";
import { randomUUID } from "node:crypto";
import {
  mission,
  source,
  excerpt,
  type Mission,
  type Packet,
  type Excerpt,
} from "../shared/protocol";
import { scan, chunks, terms, hash, estimate, type Project } from "./files";

export class Store {
  activity?: (status: Activity) => void;
  get reviewStorage() {
    return this.profile;
  }
  readonly devices: DeviceRegistry;
  db: DatabaseSync;
  cache = new ReadCache<Excerpt[]>(32, 2 * 1024 * 1024);
  readonly graphs = new GraphIndex(this);
  readonly authority = new Authority(this);
  constructor(
    private profile: string,
    migrations: string,
  ) {
    this.db = openDatabase(profile, migrations);
    this.devices = new DeviceRegistry(this, () => localSample(profile));
    this.transaction(() => {
      this.graphs.endReview();
      this.run(
        "DELETE FROM permissions WHERE kind IN ('task','once') OR expires<=?",
        Date.now(),
      );
      // An older profile could have treated a scoped .md file as plain text.
      // Reclassify the cached source before any history or offline view opens.
      if (
        !this.rows("SELECT 1 FROM settings WHERE key='graph-classified'").length
      ) {
        const candidates = this.rows(
          "SELECT s.id,s.path,s.project,group_concat(c.body,char(10) ORDER BY c.first) AS body FROM sources s JOIN chunks c ON s.id=c.source WHERE s.id IN (SELECT source FROM chunks WHERE body LIKE '%::node%') GROUP BY s.id",
        );
        for (const row of candidates) {
          if (!structured(String(row.path), String(row.body))) continue;
          this.clearMissions(String(row.project), String(row.id));
          this.run("DELETE FROM sources WHERE id=?", row.id);
        }
        this.run("INSERT INTO settings VALUES('graph-classified','1')");
      }
      this.run(
        "DELETE FROM settings WHERE key='project' AND NOT EXISTS (SELECT 1 FROM projects WHERE id=settings.value AND active=1)",
      );
      for (const { id } of this.rows(
        "SELECT id FROM missions WHERE state='writing'",
      )) {
        this.run(
          "UPDATE actions SET outcome='uncertain' WHERE mission=? AND outcome='intent'",
          id,
        );
        this.event(
          String(id),
          "uncertain",
          "Interrupted during write. Inspect before any further action.",
        );
      }
      interruptMissionChats(this);
      // Worktree ownership and merge authority never survive process exit.
      this
        .run(`UPDATE model_receipts SET payload=json_set(payload,'$.edit.workspace.state',
          CASE json_extract(payload,'$.edit.workspace.state')
            WHEN 'review' THEN 'preserved' ELSE 'uncertain' END)
        WHERE json_extract(payload,'$.kind')='agent' AND
          json_extract(payload,'$.edit.workspace.state') IN ('preparing','review','integrating')`);
      this.run("UPDATE tool_runs SET state='uncertain' WHERE state='intent'");
      this.run(
        `UPDATE model_receipts SET payload=json_set(payload,
          '$.outcome','failed','$.failure','interrupted','$.finished',?)
         WHERE json_extract(payload,'$.kind')='agent'
           AND json_extract(payload,'$.outcome')='running'`,
        Date.now(),
      );
    });
  }
  get singleWorker() {
    return (
      this.rows("SELECT value FROM settings WHERE key='singleWorker'")[0]
        ?.value === "1"
    );
  }
  resources() {
    const wal = lstatSync(join(this.profile, "relay.sqlite-wal"), {
      throwIfNoEntry: false,
    });
    return {
      singleWorker: this.singleWorker,
      walBytes: wal?.isFile() ? wal.size : 0,
      reads: this.cache.size,
      views: this.graphs.cachedViews,
    };
  }
  releaseCaches() {
    this.graphs.clear();
    const [checkpoint] = this.rows("PRAGMA wal_checkpoint(TRUNCATE)");
    this.db.exec("PRAGMA shrink_memory");
    return checkpoint.busy === 0;
  }
  transaction<T>(fn: () => T) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const out = fn();
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  rows(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).all(...args);
  }
  run(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).run(...args);
  }
  sources(id: string) {
    return this.rows(
      "SELECT * FROM sources WHERE project=? ORDER BY pinned DESC,path",
      id,
    ).map((r) =>
      source.parse({ ...r, pinned: !!r.pinned, locked: !!r.locked }),
    );
  }
  exclusions(id: string) {
    return this.rows("SELECT marker FROM excluded WHERE project=?", id).map(
      (r) => String(r.marker),
    );
  }
  async sync(project: Project, signal: AbortSignal, rebuild = false) {
    const approved = this.graphs.authorized(project.id);
    const files = await scan(
      project,
      new Set(this.exclusions(project.id)),
      signal,
      approved,
    );
    const countTokens =
      approved &&
      [...files.values()].some((file) => file.body.includes("::dense"))
        ? await tokenizer()
        : undefined;
    signal.throwIfAborted();
    const old = new Map(
      this.rows(
        "SELECT path,id,revision,modified,summary FROM sources WHERE project=?",
        project.id,
      ).map((s) => [String(s.path), s]),
    );
    this.transaction(() => {
      const reclassified = [...old.keys()].filter((path) => files.has(path));
      this.graphs.sync(project.id, files, rebuild, approved, countTokens);
      for (const path of reclassified)
        if (!files.has(path))
          this.clearMissions(project.id, String(old.get(path)!.id));
      const insertChunk = this.db.prepare(
        "INSERT INTO chunks VALUES(?,?,?,?,?,?)",
      );
      const deleteChunks = this.db.prepare("DELETE FROM chunks WHERE source=?");
      for (const [path, s] of old)
        if (!files.has(path)) {
          this.run("DELETE FROM sources WHERE id=?", s.id);
          this.cache.clear();
        }
      for (const [path, f] of files) {
        const prev = old.get(path);
        if (
          !rebuild &&
          prev?.revision === f.revision &&
          prev.modified === f.modified
        )
          continue;
        this.cache.clear();
        const id = prev?.id ?? randomUUID();
        if (prev) deleteChunks.run(id);
        this.run(
          `INSERT INTO sources(id,project,path,revision,modified,summary) VALUES(?,?,?,?,?,?)
 ON CONFLICT(id) DO UPDATE SET modified=excluded.modified,revision=excluded.revision,summary=CASE WHEN sources.locked=1 THEN sources.summary ELSE excluded.summary END`,
          id,
          project.id,
          path,
          f.revision,
          f.modified,
          prev?.revision === f.revision
            ? prev.summary
            : f.body.trim().split("\n")[0].slice(0, 120),
        );
        for (const c of chunks(f.body))
          insertChunk.run(id, path, c.heading, c.body, c.first, c.last);
      }
    });
  }
  retrieve(project: Project, goal: string, budget: number, only?: string) {
    const key = hash(
      JSON.stringify([project.id, "local", "extractor", goal, budget, only]),
    );
    const cached = this.cache.get(key);
    if (cached)
      return {
        items: cached,
        hits: cached.length,
        used: cached.reduce((n, i) => n + estimate(i.body), 0),
      };
    const words = terms(goal);
    const query = words.map((w) => '"' + w + '"*').join(" OR ");
    const filter = only ? "s.id=?" : query ? "chunks MATCH ?" : "1";
    const sql = `SELECT s.*,c.first,c.last,c.body,c.heading FROM chunks c JOIN sources s ON s.id=c.source
 WHERE s.project=? AND ${filter} AND lower(s.path) NOT LIKE '%/archive/%' AND lower(s.path) NOT LIKE 'archive/%'
 AND lower(s.summary) NOT LIKE 'status: stale%' AND lower(substr(trim(c.body),1,16)) NOT LIKE 'status: stale%' AND lower(s.path) NOT LIKE '%stale%'
 ORDER BY s.pinned DESC,${query && !only ? "bm25(chunks,0,3,4,1)," : ""} s.modified DESC,s.path,c.first LIMIT 500`;
    const rows = this.rows(
      sql,
      project.id,
      ...(only || query ? [only || query] : []),
    );
    const items: Excerpt[] = [],
      seen = new Set<string>();
    let used = 0,
      oversized = false;
    for (const row of rows) {
      const body = String(row.body),
        code = hash(body);
      if (seen.has(code)) continue;
      const size = estimate(body);
      if (size + used > budget) {
        oversized = true;
        continue;
      }
      used += size;
      seen.add(code);
      items.push(
        excerpt.parse({
          ...row,
          pinned: !!row.pinned,
          locked: !!row.locked,
          why: [
            row.pinned ? "Pinned" : "",
            only
              ? "Selected source"
              : words.length
                ? "Matched " +
                  words
                    .filter((w) =>
                      (row.path + " " + row.heading + " " + body)
                        .toLowerCase()
                        .includes(w),
                    )
                    .join(", ")
                : "Folder overview",
            "L" + row.first + "–" + row.last,
          ]
            .filter(Boolean)
            .join(" · "),
        }),
      );
    }
    if (!items.length && oversized)
      throw Error(
        "The matching excerpts exceed your budget. Increase the token limit.",
      );
    this.cache.set(key, items);
    return { items, used, hits: 0 };
  }
  get(project: string, id: string) {
    const row = this.rows(
      "SELECT * FROM missions WHERE project=? AND id=?",
      project,
      id,
    )[0];
    if (!row) throw Error("Mission unavailable in this project.");
    return mission.parse({
      ...row,
      payload: JSON.parse(String(row.payload)),
      events: this.rows(
        "SELECT * FROM events WHERE mission=? ORDER BY seq",
        id,
      ),
    });
  }
  event(id: string, state: Mission["state"], kind: string) {
    const time = Date.now();
    this.run(
      "UPDATE missions SET state=?,seq=seq+1,stamp=? WHERE id=?",
      state,
      time,
      id,
    );
    this.run(
      "INSERT INTO events SELECT ?,id,seq,?,? FROM missions WHERE id=?",
      randomUUID(),
      kind,
      time,
      id,
    );
  }
  transition(id: string, state: Mission["state"], kind: string) {
    this.transaction(() => this.event(id, state, kind));
  }
  create(project: string, id: string, p: Packet) {
    this.transaction(() => {
      this.run(
        "INSERT INTO missions(id,project,payload) VALUES(?,?,?)",
        id,
        project,
        JSON.stringify(p),
      );
      this.run(
        "INSERT INTO actions VALUES(?,?,?,?)",
        id,
        p.digest,
        p.expires,
        "pending",
      );
      this.event(
        id,
        p.items.length ? "waiting" : "empty",
        p.items.length
          ? "Exact excerpts selected. Awaiting permission."
          : "No matching notes.",
      );
    });
  }
  forget(project: string, sourceId?: string) {
    this.transaction(() => {
      if (sourceId) {
        const note = this.sources(project).find((s) => s.id === sourceId);
        if (!note || note.locked)
          throw Error("Unlock the source before forgetting.");
        this.run(
          "INSERT OR IGNORE INTO excluded VALUES(?,?)",
          project,
          hash(project + note.path),
        );
        this.run("DELETE FROM sources WHERE id=?", sourceId);
      } else {
        this.graphs.purge(project);
        this.run("DELETE FROM core_turns WHERE project=?", project);
        this.run(
          "DELETE FROM settings WHERE key IN (?,?)",
          "conversation:" + project,
          "summary:" + project,
        );
        this.run(
          "DELETE FROM tool_runs WHERE id IN (SELECT run FROM tool_scopes WHERE project=?)",
          project,
        );
        this.run("DELETE FROM routines WHERE project=?", project);
        this.run("DELETE FROM permissions WHERE project=?", project);
        this.run("DELETE FROM brief_versions WHERE project=?", project);
        this.run("DELETE FROM model_receipts WHERE project=?", project);
        this.run(
          "DELETE FROM checkpoints WHERE team IN (SELECT id FROM teams WHERE json_extract(payload,'$.project')=?)",
          project,
        );
        this.run(
          "DELETE FROM teams WHERE json_extract(payload,'$.project')=?",
          project,
        );
        for (const { id } of this.rows(
          "SELECT id FROM sessions WHERE json_extract(payload,'$.project')=?",
          project,
        )) {
          this.run("DELETE FROM session_events WHERE session=?", id);
          this.run("DELETE FROM session_actions WHERE session=?", id);
          this.run("DELETE FROM sessions WHERE id=?", id);
        }
        this.run(
          "DELETE FROM settings WHERE key='project' AND value=?",
          project,
        );
        this.run("DELETE FROM settings WHERE key=?", "layout:" + project);
        this.run(
          "DELETE FROM settings WHERE key=?",
          "mission-chats:" + project,
        );
        this.run(
          "DELETE FROM settings WHERE key GLOB ?",
          "mission-ready:" + project + ":*",
        );
        this.run("UPDATE projects SET active=0 WHERE id=?", project);
        this.run("DELETE FROM sources WHERE project=?", project);
      }
      this.clearMissions(project, sourceId);
    });
    this.cache.clear();
    this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }
  private clearMissions(project: string, sourceId?: string) {
    for (const row of this.rows(
      "SELECT id,payload FROM missions WHERE project=?",
      project,
    )) {
      if (sourceId && !String(row.payload).includes(sourceId)) continue;
      const id = String(row.id);
      this.run("UPDATE missions SET payload=NULL WHERE id=?", id);
      this.run("DELETE FROM actions WHERE mission=?", id);
      this.run("DELETE FROM artifacts WHERE mission=?", id);
      this.event(id, "forgotten", "Local content removed.");
    }
  }
}
