import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  copyFileSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../../src/core/database";
import { Relay } from "../../src/core/relay";

let home: string, file: string, dir: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "relay-storage-"));
  file = join(home, "relay.sqlite");
  dir = join(home, "migrations");
  mkdirSync(dir);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

function oldDatabase() {
  const raw = new DatabaseSync(file);
  raw.exec(readFileSync("migrations/001.sql", "utf8"));
  raw.exec("PRAGMA user_version=1");
  raw
    .prepare("INSERT INTO projects(id,root,identity) VALUES(?,?,?)")
    .run(randomUUID(), home, "legacy");
  raw.close();
}

describe("local database foundation", () => {
  it("uses a private WAL database with FTS5, foreign keys and secure deletion", () => {
    const db = openDatabase(home, "migrations");
    try {
      expect(statSync(file).mode & 0o077).toBe(0);
      expect(db.prepare("PRAGMA journal_mode").get()?.journal_mode).toBe("wal");
      expect(db.prepare("PRAGMA foreign_keys").get()?.foreign_keys).toBe(1);
      expect(db.prepare("PRAGMA secure_delete").get()?.secure_delete).toBe(1);
      expect(() =>
        db.exec("INSERT INTO events VALUES('e','missing',1,'test',0)"),
      ).toThrow(/FOREIGN KEY/);
      db.exec(
        "INSERT INTO chunks VALUES('a','note.md','Title','local playback',1,2)",
      );
      expect(
        db
          .prepare("SELECT source FROM chunks WHERE chunks MATCH ?")
          .get("playback")?.source,
      ).toBe("a");
    } finally {
      db.close();
    }
  });
  it("upgrades a legacy version 1 database and reopens without reapplying migrations", () => {
    oldDatabase();
    for (let attempt = 0; attempt < 2; attempt++) {
      const db = openDatabase(home, "migrations");
      try {
        expect(
          db.prepare("SELECT identity FROM projects").get()?.identity,
        ).toBe("legacy");
        expect(
          Number(db.prepare("PRAGMA user_version").get()?.user_version),
        ).toBeGreaterThanOrEqual(5);
        expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
        expect(db.prepare("SELECT * FROM tool_runs").all()).toEqual([]);
      } finally {
        db.close();
      }
    }
  });
  it("refuses a gap and rolls the entire upgrade back on SQL failure", () => {
    oldDatabase();
    copyFileSync("migrations/001.sql", join(dir, "001.sql"));
    writeFileSync(join(dir, "003.sql"), "INVALID SQL");
    expect(() => openDatabase(home, dir)).toThrow(/consecutively/);
    writeFileSync(
      join(dir, "002.sql"),
      "UPDATE projects SET identity='changed'; CREATE TABLE partial(x);",
    );
    expect(() => openDatabase(home, dir)).toThrow(/syntax error/i);
    const db = new DatabaseSync(file);
    try {
      expect(db.prepare("PRAGMA user_version").get()?.user_version).toBe(1);
      expect(db.prepare("SELECT identity FROM projects").get()?.identity).toBe(
        "legacy",
      );
      expect(
        db.prepare("SELECT 1 FROM sqlite_master WHERE name='partial'").get(),
      ).toBeUndefined();
    } finally {
      db.close();
    }
  });
  it("refuses a newer profile without mutating it", () => {
    const db = new DatabaseSync(file);
    db.exec("PRAGMA user_version=202701");
    db.close();
    const before = readFileSync(file);
    expect(() => openDatabase(home, "migrations")).toThrow(/Unsupported/);
    expect(readFileSync(file)).toEqual(before);
  });
  it("refuses to adopt another application database", () => {
    const db = new DatabaseSync(file);
    db.exec("CREATE TABLE something_else(id INTEGER PRIMARY KEY)");
    db.close();
    const before = readFileSync(file);
    expect(() => openDatabase(home, "migrations")).toThrow(/not a Relay/);
    expect(readFileSync(file)).toEqual(before);
  });
  it.each([symlinkSync, linkSync])(
    "rejects linked databases and sidecars",
    (link) => {
      const outside = join(home, "other");
      writeFileSync(outside, "unchanged");
      link(outside, file + "-wal");
      expect(() => openDatabase(home, "migrations")).toThrow(/private files/);
      rmSync(file + "-wal");
      link(outside, file);
      expect(() => openDatabase(home, "migrations")).toThrow(/private files/);
      expect(readFileSync(outside, "utf8")).toBe("unchanged");
    },
  );
  it("rolls back a transition when the corresponding event cannot be recorded", async () => {
    const r = new Relay(home, "migrations");
    try {
      const project = (await r.handle({ op: "pick", args: {} }, "sample"))
        .project!;
      const m = (
        await r.handle({
          op: "plan",
          args: { project, goal: "playback", budget: 1000 },
        })
      ).current!;
      r.db.exec(
        "CREATE TRIGGER fail_event BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'fixture'); END",
      );
      expect(() => r.transition(m.id, "cancelled", "test")).toThrow("fixture");
      expect(r.get(project, m.id)).toEqual(m);
    } finally {
      r.db.close();
    }
  });
  it("recovers once from an interrupted intent and an orphaned folder preference", async () => {
    const r = new Relay(home, "migrations");
    const project = (await r.handle({ op: "pick", args: {} }, "sample"))
      .project!;
    const m = (
      await r.handle({
        op: "plan",
        args: { project, goal: "playback", budget: 1000 },
      })
    ).current!;
    r.transaction(() => {
      r.run("UPDATE actions SET outcome='intent' WHERE mission=?", m.id);
      r.event(m.id, "writing", "Recorded intent");
      r.run("INSERT INTO tool_runs VALUES('t','test','revision','intent',0)");
      r.run("UPDATE settings SET value='missing' WHERE key='project'");
    });
    r.db.close();
    for (let run = 0; run < 2; run++) {
      const next = new Relay(home, "migrations");
      try {
        expect(next.active).toBeNull();
        expect(next.rows("SELECT state FROM tool_runs")[0].state).toBe(
          "uncertain",
        );
        expect(next.rows("SELECT outcome FROM actions")[0].outcome).toBe(
          "uncertain",
        );
        const restored = next.get(project, m.id);
        expect(restored.state).toBe("uncertain");
        expect(restored.events.map((e) => e.seq)).toEqual([1, 2, 3]);
        expect(new Set(restored.events.map((e) => e.id)).size).toBe(3);
      } finally {
        next.db.close();
      }
    }
  });
});
