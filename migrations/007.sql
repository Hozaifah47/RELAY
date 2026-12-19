CREATE TABLE permissions(
 id TEXT PRIMARY KEY,
 project TEXT NOT NULL,
 principal TEXT NOT NULL,
 tool TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('deny','once','task','hour','project','day')),
 scope TEXT NOT NULL,
 task TEXT,
 expires INTEGER,
 created INTEGER NOT NULL,
 UNIQUE(project,principal,tool,kind,scope,task)
);
CREATE INDEX permission_scope ON permissions(project,principal,tool);
CREATE TABLE session_evidence(
 session TEXT NOT NULL REFERENCES sessions ON DELETE CASCADE,
 name TEXT NOT NULL,
 digest TEXT NOT NULL,
 PRIMARY KEY(session,name)
);
CREATE TABLE brief_versions(
 project TEXT NOT NULL,
 revision TEXT NOT NULL,
 parent TEXT,
 payload TEXT NOT NULL,
 stamp INTEGER NOT NULL,
 PRIMARY KEY(project,revision)
);
-- Old calculator approvals did not identify the approving workspace.
DELETE FROM grants;
