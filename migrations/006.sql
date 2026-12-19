CREATE TABLE graph_documents(
 id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
 path TEXT NOT NULL, checksum TEXT NOT NULL, revision TEXT NOT NULL UNIQUE,
 modified INTEGER NOT NULL, diagnostics TEXT NOT NULL CHECK(json_valid(diagnostics)),
 temporary INTEGER NOT NULL DEFAULT 0 CHECK(temporary IN (0,1)),
 UNIQUE(project,path)
);
CREATE TABLE graph_variants(
 document TEXT NOT NULL REFERENCES graph_documents ON DELETE CASCADE,
 ordinal INTEGER NOT NULL, node_id TEXT NOT NULL, metadata TEXT NOT NULL CHECK(json_valid(metadata)),
 PRIMARY KEY(document,ordinal)
) WITHOUT ROWID;
CREATE TABLE graph_blocks(
 document TEXT NOT NULL, variant INTEGER NOT NULL, position INTEGER NOT NULL,
 kind TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(document,variant,position),
 FOREIGN KEY(document,variant) REFERENCES graph_variants ON DELETE CASCADE
) WITHOUT ROWID;
-- The declaring variant owns both directions, including reverse arcs.
CREATE TABLE graph_edges(
 document TEXT NOT NULL, variant INTEGER NOT NULL, position INTEGER NOT NULL,
 origin TEXT NOT NULL, target TEXT NOT NULL, label TEXT NOT NULL, line INTEGER NOT NULL, contains TEXT,
 PRIMARY KEY(document,variant,position),
 FOREIGN KEY(document,variant) REFERENCES graph_variants ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE graph_exclusions(
 project TEXT NOT NULL REFERENCES projects, location TEXT NOT NULL, marker TEXT NOT NULL,
 PRIMARY KEY(project,location,marker)
) WITHOUT ROWID;
CREATE TABLE graph_receipts(
 turn TEXT PRIMARY KEY, revision TEXT NOT NULL REFERENCES graph_documents(revision) ON DELETE CASCADE,
 stamp INTEGER NOT NULL, evidence TEXT NOT NULL CHECK(json_valid(evidence))
);
CREATE INDEX graph_history ON graph_receipts(revision, stamp DESC);
