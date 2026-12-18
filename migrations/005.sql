CREATE TABLE tool_runs(id TEXT PRIMARY KEY, tool TEXT, revision TEXT, state TEXT, stamp INTEGER);
CREATE TABLE grants(tool TEXT PRIMARY KEY, revision TEXT, expires INTEGER);
