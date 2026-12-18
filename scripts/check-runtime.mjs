import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openDatabase } from "../src/core/database.ts";

const root = join(import.meta.dirname, "..");
const migrations = join(root, "migrations");
const read = (name) => readFileSync(join(root, name), "utf8");
const pkg = JSON.parse(read("package.json"));
const electron = process.versions.electron;

if (electron) {
  assert.equal(
    electron,
    pkg.devDependencies.electron,
    "Reinstall the locked Electron version.",
  );
} else {
  assert.match(process.versions.node, /^24\./, "Select Node 24 with nvm use.");
}

// Exercise the same upgrade and reopen path as Relay Core in both runtimes.
const profile = mkdtempSync(join(tmpdir(), "relay-runtime-"));
try {
  const legacy = new DatabaseSync(join(profile, "relay.sqlite"));
  try {
    legacy.exec(read("migrations/001.sql"));
    legacy.exec("PRAGMA user_version=1");
    legacy.exec(
      "INSERT INTO chunks VALUES('source','sample.md','Title','local playback',1,1)",
    );
  } finally {
    legacy.close();
  }
  for (let i = 0; i < 2; i++) {
    const db = openDatabase(profile, migrations);
    try {
      assert.equal(db.prepare("PRAGMA journal_mode").get().journal_mode, "wal");
      assert.equal(db.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
      assert.equal(
        db
          .prepare("SELECT source FROM chunks WHERE chunks MATCH ?")
          .get("playback")?.source,
        "source",
      );
      if (i === 1) {
        const version = db
          .prepare("SELECT sqlite_version() AS version")
          .get().version;
        const runtime = electron
          ? "Electron " + electron
          : "Node " + process.versions.node;
        console.log(
          runtime,
          "· SQLite",
          version,
          "· upgrade, WAL, foreign keys, FTS5 and reopen passed",
        );
      }
    } finally {
      db.close();
    }
  }
} finally {
  rmSync(profile, { recursive: true, force: true });
}

if (!electron) {
  const binary = createRequire(import.meta.url)("electron");
  const result = spawnSync(binary, [import.meta.filename], {
    env: { ELECTRON_RUN_AS_NODE: "1", PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
    stdio: "inherit",
    timeout: 15000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, "Electron's SQLite check failed.");
}
