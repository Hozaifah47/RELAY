import { DatabaseSync } from "node:sqlite";
import {
  closeSync,
  constants,
  fchmodSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";

// ASCII RLAY. An unmarked database is accepted only if it is new or has Relay's legacy tables.
const applicationId = 0x524c4159;

export class StorageError extends Error {}

function migrationsIn(dir: string) {
  const entries = readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  if (
    !entries.length ||
    entries.some(
      (name, index) => name !== String(index + 1).padStart(3, "0") + ".sql",
    )
  )
    throw new StorageError(
      "Migration files must be numbered consecutively from 001.sql.",
    );
  return entries;
}

function privateFile(path: string, create = false) {
  const file = openSync(
    path,
    constants.O_RDWR |
      (create ? constants.O_CREAT | constants.O_EXCL : 0) |
      constants.O_NOFOLLOW |
      constants.O_NONBLOCK,
    0o600,
  );
  try {
    const stat = fstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid?.())
      throw new StorageError("Use a private, locally owned Relay profile.");
    if (stat.mode & 0o077) fchmodSync(file, 0o600);
  } finally {
    closeSync(file);
  }
}

export function openDatabase(profile: string, dir: string) {
  const migrations = migrationsIn(dir);
  mkdirSync(profile, { recursive: true, mode: 0o700 });
  const path = join(profile, "relay.sqlite");
  const needsPrivacy: string[] = [];
  // Check journals before creating anything in a new profile.
  for (const suffix of ["-shm", "-wal", "-journal", ""]) {
    const stat = lstatSync(path + suffix, { throwIfNoEntry: false });
    if (
      stat &&
      (!stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid?.())
    )
      throw new StorageError(
        "The Relay database and journals must be private files.",
      );
    if (!stat && !suffix) privateFile(path, true);
    if (stat && stat.mode & 0o077) needsPrivacy.push(path + suffix);
  }
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
  try {
    const current = Number(
      db.prepare("PRAGMA user_version").get()?.user_version,
    );
    const app = Number(
      db.prepare("PRAGMA application_id").get()?.application_id,
    );
    if (current < 0 || current > migrations.length)
      throw new StorageError(
        "Unsupported database version. Reopen this profile in a compatible Relay version.",
      );
    if (app !== applicationId) {
      const tables = new Set(
        db
          .prepare("SELECT name FROM sqlite_master WHERE type='table'")
          .all()
          .map((r) => r.name),
      );
      if (
        app !== 0 ||
        (current === 0
          ? tables.size > 0
          : !["projects", "missions", "events", "chunks"].every((name) =>
              tables.has(name),
            ))
      )
        throw new StorageError("This file is not a Relay profile.");
    }
    for (const existing of needsPrivacy) privateFile(existing);
    if (db.prepare("PRAGMA journal_mode=WAL").get()?.journal_mode !== "wal")
      throw new StorageError(
        "SQLite WAL is unavailable. Use a local profile directory.",
      );
    db.exec(
      "PRAGMA secure_delete=ON; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;",
    );
    const checkSearch = () =>
      db
        .prepare("SELECT rowid FROM chunks WHERE chunks MATCH ? LIMIT 1")
        .get("relaystartup");
    if (current !== migrations.length || app !== applicationId) {
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const file of migrations.slice(current)) {
          db.exec(readFileSync(join(dir, file), "utf8"));
        }
        if (db.prepare("PRAGMA foreign_key_check").get())
          throw new StorageError("Migration failed a foreign key check.");
        checkSearch();
        db.exec(
          "PRAGMA application_id=" +
            applicationId +
            "; PRAGMA user_version=" +
            migrations.length +
            "; COMMIT",
        );
      } catch (e) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw e;
      }
    } else checkSearch();
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}
